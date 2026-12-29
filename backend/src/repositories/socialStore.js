const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Post = require('../models/Post');
const Message = require('../models/Message');

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function privateRoomKey(userA, userB) {
  return [String(userA), String(userB)].sort().join('-');
}

function sanitizeUser(u) {
  if (!u) return null;
  return {
    id: String(u._id || u.id),
    nombre: u.nombre,
    apellido: u.apellido || '',
    edad: u.edad ?? null,
    bio: u.bio || '',
    email: u.email,
    fotoPerfil: u.fotoPerfil || '',
    createdAt: u.createdAt,
  };
}

function sanitizePublicUser(u) {
  if (!u) return null;
  return {
    id: String(u._id || u.id),
    nombre: u.nombre,
    apellido: u.apellido || '',
    edad: u.edad ?? null,
    bio: u.bio || '',
    fotoPerfil: u.fotoPerfil || '',
  };
}

function formatPostDoc(p) {
  const author = p.usuario || {};
  return {
    id: String(p._id),
    contenido: p.contenido,
    imagen: p.imagen || '',
    usuario_id: String(author._id || author),
    nombre: author.nombre || 'Usuario',
    apellido: author.apellido || '',
    fotoPerfil: author.fotoPerfil || '',
    likes: (p.likes || []).map((id) => String(id)),
    comments: (p.comments || []).map((c) => {
      const cu = c.usuario || {};
      return {
        id: String(c._id),
        usuario_id: String(cu._id || cu),
        nombre: cu.nombre || 'Usuario',
        apellido: cu.apellido || '',
        fotoPerfil: cu.fotoPerfil || '',
        texto: c.texto,
        createdAt: c.createdAt,
      };
    }),
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

function formatMessageDoc(m) {
  const sender = m.sender || {};
  return {
    id: String(m._id),
    roomType: m.roomType,
    roomKey: m.roomKey,
    senderId: String(sender._id || sender),
    senderName: sender.nombre || 'Usuario',
    senderAvatar: sender.fotoPerfil || '',
    recipientId: m.recipient ? String(m.recipient) : null,
    texto: m.texto || '',
    imagen: m.imagen || '',
    editado: Boolean(m.editado),
    createdAt: m.createdAt,
  };
}

class MongoSocialStore {
  assertValidId(id, label = 'ID') {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new HttpError(400, `${label} inválido`);
    }
  }

  async findUserByEmail(email) {
    const doc = await User.findOne({ email: String(email).toLowerCase().trim() }).lean();
    if (!doc) return null;
    return { ...sanitizeUser(doc), password: doc.password };
  }

  async findUserById(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const doc = await User.findById(id).lean();
    return sanitizeUser(doc);
  }

  async createUser({ nombre, apellido = '', email, passwordHash }) {
    const doc = await User.create({
      nombre,
      apellido,
      email: email.toLowerCase().trim(),
      password: passwordHash,
    });
    return sanitizeUser(doc);
  }

  async updateProfile(userId, updates) {
    this.assertValidId(userId, 'ID de usuario');
    const updated = await User.findByIdAndUpdate(
      userId,
      { $set: updates },
      { new: true, runValidators: true }
    ).lean();
    if (!updated) throw new HttpError(404, 'Usuario no encontrado');
    return sanitizeUser(updated);
  }

  async getFriendsAndRequests(userId) {
    this.assertValidId(userId, 'ID de usuario');
    const me = await User.findById(userId)
      .populate('amigos', 'nombre apellido edad bio fotoPerfil')
      .populate('solicitudesPendientes', 'nombre apellido edad bio fotoPerfil')
      .lean();
    if (!me) throw new HttpError(404, 'Usuario no encontrado');

    const friendIds = new Set((me.amigos || []).map((u) => String(u._id)));
    const pendingIds = new Set((me.solicitudesPendientes || []).map((u) => String(u._id)));
    const allUsers = await User.find({}, 'nombre apellido edad bio fotoPerfil solicitudesPendientes').lean();

    const discover = allUsers
      .filter((u) => {
        const uid = String(u._id);
        return uid !== String(userId) && !friendIds.has(uid) && !pendingIds.has(uid);
      })
      .map((u) => ({
        ...sanitizePublicUser(u),
        requestSent: (u.solicitudesPendientes || []).some((sid) => String(sid) === String(userId)),
      }));

    return {
      friends: (me.amigos || []).map(sanitizePublicUser),
      pendingRequests: (me.solicitudesPendientes || []).map(sanitizePublicUser),
      discover,
    };
  }

  async sendFriendRequest(senderId, targetId) {
    this.assertValidId(targetId, 'ID de destinatario');
    if (String(senderId) === String(targetId)) {
      throw new HttpError(400, 'No puedes enviarte una solicitud a ti mismo');
    }
    const [sender, target] = await Promise.all([User.findById(senderId), User.findById(targetId)]);
    if (!sender || !target) throw new HttpError(404, 'Usuario no encontrado');

    if (sender.amigos.some((id) => String(id) === String(targetId))) {
      throw new HttpError(400, 'Ya son amigos');
    }
    if (target.solicitudesPendientes.some((id) => String(id) === String(senderId))) {
      throw new HttpError(400, 'Solicitud ya enviada');
    }
    target.solicitudesPendientes.push(senderId);
    await target.save();
    return { ok: true };
  }

  async acceptFriendRequest(userId, requesterId) {
    this.assertValidId(requesterId, 'ID de solicitante');
    const [me, requester] = await Promise.all([User.findById(userId), User.findById(requesterId)]);
    if (!me || !requester) throw new HttpError(404, 'Usuario no encontrado');

    const exists = me.solicitudesPendientes.some((id) => String(id) === String(requesterId));
    if (!exists) throw new HttpError(404, 'Solicitud no encontrada');

    me.solicitudesPendientes = me.solicitudesPendientes.filter((id) => String(id) !== String(requesterId));
    requester.solicitudesPendientes = requester.solicitudesPendientes.filter((id) => String(id) !== String(userId));
    if (!me.amigos.some((id) => String(id) === String(requesterId))) me.amigos.push(requesterId);
    if (!requester.amigos.some((id) => String(id) === String(userId))) requester.amigos.push(userId);

    await Promise.all([me.save(), requester.save()]);
    return { ok: true };
  }

  async rejectFriendRequest(userId, requesterId) {
    this.assertValidId(requesterId, 'ID de solicitante');
    const me = await User.findById(userId);
    if (!me) throw new HttpError(404, 'Usuario no encontrado');
    me.solicitudesPendientes = me.solicitudesPendientes.filter((id) => String(id) !== String(requesterId));
    await me.save();
    return { ok: true };
  }

  async removeFriend(userId, friendId) {
    this.assertValidId(friendId, 'ID de amigo');
    const [me, other] = await Promise.all([User.findById(userId), User.findById(friendId)]);
    if (!me) throw new HttpError(404, 'Usuario no encontrado');
    me.amigos = me.amigos.filter((id) => String(id) !== String(friendId));
    await me.save();
    if (other) {
      other.amigos = other.amigos.filter((id) => String(id) !== String(userId));
      await other.save();
    }
    return { ok: true };
  }

  async listPosts() {
    const docs = await Post.find()
      .populate('usuario', 'nombre apellido fotoPerfil')
      .populate('comments.usuario', 'nombre apellido fotoPerfil')
      .sort({ createdAt: -1 })
      .lean();
    return docs.map(formatPostDoc);
  }

  async createPost({ userId, contenido, imagen = '' }) {
    const created = await Post.create({ usuario: userId, contenido, imagen });
    const full = await Post.findById(created._id)
      .populate('usuario', 'nombre apellido fotoPerfil')
      .populate('comments.usuario', 'nombre apellido fotoPerfil')
      .lean();
    return formatPostDoc(full);
  }

  async updatePost({ postId, userId, contenido, imagen }) {
    this.assertValidId(postId, 'ID de publicación');
    const post = await Post.findById(postId);
    if (!post) throw new HttpError(404, 'Publicación no encontrada');
    if (String(post.usuario) !== String(userId)) {
      throw new HttpError(403, 'No tienes permiso para editar esta publicación');
    }
    post.contenido = contenido;
    if (imagen !== undefined) post.imagen = imagen;
    await post.save();
    const full = await Post.findById(postId)
      .populate('usuario', 'nombre apellido fotoPerfil')
      .populate('comments.usuario', 'nombre apellido fotoPerfil')
      .lean();
    return formatPostDoc(full);
  }

  async deletePost({ postId, userId }) {
    this.assertValidId(postId, 'ID de publicación');
    const post = await Post.findById(postId);
    if (!post) throw new HttpError(404, 'Publicación no encontrada');
    if (String(post.usuario) !== String(userId)) {
      throw new HttpError(403, 'No tienes permiso para eliminar esta publicación');
    }
    await Post.findByIdAndDelete(postId);
    return { ok: true, id: String(postId) };
  }

  async toggleLike({ postId, userId }) {
    this.assertValidId(postId, 'ID de publicación');
    const post = await Post.findById(postId);
    if (!post) throw new HttpError(404, 'Publicación no encontrada');
    const exists = post.likes.some((id) => String(id) === String(userId));
    if (exists) {
      post.likes = post.likes.filter((id) => String(id) !== String(userId));
    } else {
      post.likes.push(userId);
    }
    await post.save();
    return { id: String(post._id), likes: post.likes.map((id) => String(id)) };
  }

  async addComment({ postId, userId, texto }) {
    this.assertValidId(postId, 'ID de publicación');
    const post = await Post.findById(postId);
    if (!post) throw new HttpError(404, 'Publicación no encontrada');
    post.comments.push({ usuario: userId, texto });
    await post.save();
    const full = await Post.findById(postId)
      .populate('usuario', 'nombre apellido fotoPerfil')
      .populate('comments.usuario', 'nombre apellido fotoPerfil')
      .lean();
    return formatPostDoc(full);
  }

  async deleteComment({ postId, commentId, userId }) {
    this.assertValidId(postId, 'ID de publicación');
    const post = await Post.findById(postId);
    if (!post) throw new HttpError(404, 'Publicación no encontrada');
    const comment = post.comments.id(commentId);
    if (!comment) throw new HttpError(404, 'Comentario no encontrado');
    if (String(comment.usuario) !== String(userId) && String(post.usuario) !== String(userId)) {
      throw new HttpError(403, 'No tienes permiso para eliminar este comentario');
    }
    comment.deleteOne();
    await post.save();
    const full = await Post.findById(postId)
      .populate('usuario', 'nombre apellido fotoPerfil')
      .populate('comments.usuario', 'nombre apellido fotoPerfil')
      .lean();
    return formatPostDoc(full);
  }

  async getMessages(roomKey, limit = 100) {
    const docs = await Message.find({ roomKey })
      .populate('sender', 'nombre fotoPerfil')
      .sort({ createdAt: 1 })
      .limit(limit)
      .lean();
    return docs.map(formatMessageDoc);
  }

  async createMessage({ roomType, roomKey, senderId, recipientId = null, texto = '', imagen = '' }) {
    const created = await Message.create({
      roomType,
      roomKey,
      sender: senderId,
      recipient: recipientId,
      texto,
      imagen,
    });
    const full = await Message.findById(created._id).populate('sender', 'nombre fotoPerfil').lean();
    return formatMessageDoc(full);
  }

  async editMessage({ msgId, userId, newText }) {
    this.assertValidId(msgId, 'ID de mensaje');
    const msg = await Message.findById(msgId);
    if (!msg) throw new HttpError(404, 'Mensaje no encontrado');
    if (String(msg.sender) !== String(userId)) {
      throw new HttpError(403, 'No tienes permiso para editar este mensaje');
    }
    msg.texto = newText;
    msg.editado = true;
    await msg.save();
    const full = await Message.findById(msgId).populate('sender', 'nombre fotoPerfil').lean();
    return formatMessageDoc(full);
  }

  async deleteMessage({ msgId, userId }) {
    this.assertValidId(msgId, 'ID de mensaje');
    const msg = await Message.findById(msgId);
    if (!msg) throw new HttpError(404, 'Mensaje no encontrado');
    if (String(msg.sender) !== String(userId)) {
      throw new HttpError(403, 'No tienes permiso para eliminar este mensaje');
    }
    const info = { id: String(msg._id), roomType: msg.roomType, roomKey: msg.roomKey, recipientId: msg.recipient ? String(msg.recipient) : null, senderId: String(msg.sender) };
    await Message.findByIdAndDelete(msgId);
    return info;
  }

  isHealthy() {
    return mongoose.connection.readyState === 1;
  }

  async seedDemoIfEmpty() {
    const existingAndersson = await User.findOne({ email: 'andersson@demo.com' });
    const existingSofia = await User.findOne({ email: 'sofia@demo.com' });
    if (existingAndersson && existingSofia) return false;

    const demoHash = await bcrypt.hash('Demo123!', 10);
    const u1 =
      existingAndersson ||
      (await User.create({
        nombre: 'Andersson',
        apellido: 'Cutisaca',
        edad: 22,
        bio: 'Ingeniería de Sistemas · IA, Ciberseguridad & Full-Stack',
        email: 'andersson@demo.com',
        password: demoHash,
      }));
    const u2 =
      existingSofia ||
      (await User.create({
        nombre: 'Sofia',
        apellido: 'Quispe',
        edad: 21,
        bio: 'Diseño UX/UI y Frontend React',
        email: 'sofia@demo.com',
        password: demoHash,
      }));

    if (!u1.amigos.some((id) => String(id) === String(u2._id))) u1.amigos.push(u2._id);
    if (!u2.amigos.some((id) => String(id) === String(u1._id))) u2.amigos.push(u1._id);
    await Promise.all([u1.save(), u2.save()]);

    const postCount = await Post.countDocuments();
    if (postCount === 0) {
      await Post.create([
        {
          contenido:
            '¡Bienvenidos a PulseNet v2! Ahora con JWT real, Socket.IO autenticado, chat persistente en MongoDB, likes y comentarios en tiempo real.',
          usuario: u1._id,
          likes: [u2._id],
          comments: [
            {
              usuario: u2._id,
              texto: '¡Quedó súper fluido el modo en tiempo real!',
            },
          ],
        },
        {
          contenido:
            'Tip: abre otra ventana en incógnito e inicia sesión con sofia@demo.com / Demo123! para probar el chat privado 1-a-1 en vivo.',
          usuario: u2._id,
          likes: [u1._id],
          comments: [],
        },
      ]);
    }

    const msgCount = await Message.countDocuments();
    if (msgCount === 0) {
      await Message.create([
        {
          roomType: 'general',
          roomKey: 'general',
          sender: u1._id,
          texto: 'Hola a todos 👋 este chat se guarda en MongoDB y persiste aunque recargues la pestaña.',
        },
        {
          roomType: 'private',
          roomKey: privateRoomKey(u1._id, u2._id),
          sender: u2._id,
          recipient: u1._id,
          texto: '¡Hola Andersson! Probando los mensajes privados con Socket.IO.',
        },
      ]);
    }

    console.log('Seed demo cargado en MongoDB (andersson@demo.com / sofia@demo.com | clave: Demo123!)');
    return true;
  }
}

class MemorySocialStore {
  constructor({ seed = false } = {}) {
    this.seq = 1;
    this.users = [];
    this.posts = [];
    this.messages = [];

    if (seed) {
      const demoHash = bcrypt.hashSync('Demo123!', 10);
      const u1 = {
        id: this.nextId('u'),
        nombre: 'Andersson',
        apellido: 'Cutisaca',
        edad: 22,
        bio: 'Ingeniería de Sistemas · IA, Ciberseguridad & Full-Stack',
        email: 'andersson@demo.com',
        password: demoHash,
        fotoPerfil: '',
        amigos: [],
        solicitudesPendientes: [],
        createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
      };
      const u2 = {
        id: this.nextId('u'),
        nombre: 'Sofia',
        apellido: 'Quispe',
        edad: 21,
        bio: 'Diseño UX/UI y Frontend React',
        email: 'sofia@demo.com',
        password: demoHash,
        fotoPerfil: '',
        amigos: [],
        solicitudesPendientes: [],
        createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
      };
      u1.amigos.push(u2.id);
      u2.amigos.push(u1.id);
      this.users.push(u1, u2);

      this.posts.push(
        {
          id: this.nextId('p'),
          contenido: '¡Bienvenidos a PulseNet v2! Ahora con JWT real, Socket.IO autenticado, chat persistente, likes y comentarios en tiempo real.',
          imagen: '',
          usuario_id: u1.id,
          likes: [u2.id],
          comments: [
            {
              id: this.nextId('c'),
              usuario_id: u2.id,
              texto: '¡Quedó súper fluido el modo en tiempo real!',
              createdAt: new Date(Date.now() - 1800000).toISOString(),
            },
          ],
          createdAt: new Date(Date.now() - 3600000).toISOString(),
          updatedAt: new Date(Date.now() - 3600000).toISOString(),
        },
        {
          id: this.nextId('p'),
          contenido: 'Tip: abre otra ventana en incógnito e inicia sesión con sofia@demo.com / Demo123! para probar el chat privado 1-a-1 en vivo.',
          imagen: '',
          usuario_id: u2.id,
          likes: [u1.id],
          comments: [],
          createdAt: new Date(Date.now() - 7200000).toISOString(),
          updatedAt: new Date(Date.now() - 7200000).toISOString(),
        }
      );

      this.messages.push(
        {
          id: this.nextId('m'),
          roomType: 'general',
          roomKey: 'general',
          senderId: u1.id,
          recipientId: null,
          texto: 'Hola a todos 👋 este chat persiste aunque recargues la pestaña.',
          imagen: '',
          editado: false,
          createdAt: new Date(Date.now() - 5400000).toISOString(),
        },
        {
          id: this.nextId('m'),
          roomType: 'private',
          roomKey: privateRoomKey(u1.id, u2.id),
          senderId: u2.id,
          recipientId: u1.id,
          texto: '¡Hola Andersson! Probando los mensajes privados con Socket.IO.',
          imagen: '',
          editado: false,
          createdAt: new Date(Date.now() - 2400000).toISOString(),
        }
      );
    }
  }

  nextId(prefix) {
    return `${prefix}-${this.seq++}`;
  }

  _user(id) {
    return this.users.find((u) => u.id === String(id)) || null;
  }

  _formatPost(p) {
    const author = this._user(p.usuario_id) || {};
    return {
      id: p.id,
      contenido: p.contenido,
      imagen: p.imagen || '',
      usuario_id: p.usuario_id,
      nombre: author.nombre || 'Usuario',
      apellido: author.apellido || '',
      fotoPerfil: author.fotoPerfil || '',
      likes: [...p.likes],
      comments: p.comments.map((c) => {
        const cu = this._user(c.usuario_id) || {};
        return {
          id: c.id,
          usuario_id: c.usuario_id,
          nombre: cu.nombre || 'Usuario',
          apellido: cu.apellido || '',
          fotoPerfil: cu.fotoPerfil || '',
          texto: c.texto,
          createdAt: c.createdAt,
        };
      }),
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    };
  }

  _formatMsg(m) {
    const sender = this._user(m.senderId) || {};
    return {
      id: m.id,
      roomType: m.roomType,
      roomKey: m.roomKey,
      senderId: m.senderId,
      senderName: sender.nombre || 'Usuario',
      senderAvatar: sender.fotoPerfil || '',
      recipientId: m.recipientId,
      texto: m.texto,
      imagen: m.imagen || '',
      editado: Boolean(m.editado),
      createdAt: m.createdAt,
    };
  }

  async findUserByEmail(email) {
    const norm = String(email).toLowerCase().trim();
    const u = this.users.find((x) => x.email === norm);
    return u ? { ...sanitizeUser(u), password: u.password } : null;
  }

  async findUserById(id) {
    return sanitizeUser(this._user(id));
  }

  async createUser({ nombre, apellido = '', email, passwordHash }) {
    const u = {
      id: this.nextId('u'),
      nombre,
      apellido,
      edad: null,
      bio: '',
      email: email.toLowerCase().trim(),
      password: passwordHash,
      fotoPerfil: '',
      amigos: [],
      solicitudesPendientes: [],
      createdAt: new Date().toISOString(),
    };
    this.users.push(u);
    return sanitizeUser(u);
  }

  async updateProfile(userId, updates) {
    const u = this._user(userId);
    if (!u) throw new HttpError(404, 'Usuario no encontrado');
    Object.assign(u, updates);
    return sanitizeUser(u);
  }

  async getFriendsAndRequests(userId) {
    const me = this._user(userId);
    if (!me) throw new HttpError(404, 'Usuario no encontrado');
    const friendSet = new Set(me.amigos);
    const pendingSet = new Set(me.solicitudesPendientes);
    return {
      friends: me.amigos.map((id) => sanitizePublicUser(this._user(id))).filter(Boolean),
      pendingRequests: me.solicitudesPendientes.map((id) => sanitizePublicUser(this._user(id))).filter(Boolean),
      discover: this.users
        .filter((u) => u.id !== me.id && !friendSet.has(u.id) && !pendingSet.has(u.id))
        .map((u) => ({
          ...sanitizePublicUser(u),
          requestSent: u.solicitudesPendientes.includes(me.id),
        })),
    };
  }

  async sendFriendRequest(senderId, targetId) {
    if (String(senderId) === String(targetId)) {
      throw new HttpError(400, 'No puedes enviarte una solicitud a ti mismo');
    }
    const sender = this._user(senderId);
    const target = this._user(targetId);
    if (!sender || !target) throw new HttpError(404, 'Usuario no encontrado');
    if (sender.amigos.includes(target.id)) throw new HttpError(400, 'Ya son amigos');
    if (target.solicitudesPendientes.includes(sender.id)) throw new HttpError(400, 'Solicitud ya enviada');
    target.solicitudesPendientes.push(sender.id);
    return { ok: true };
  }

  async acceptFriendRequest(userId, requesterId) {
    const me = this._user(userId);
    const reqUser = this._user(requesterId);
    if (!me || !reqUser) throw new HttpError(404, 'Usuario no encontrado');
    if (!me.solicitudesPendientes.includes(reqUser.id)) throw new HttpError(404, 'Solicitud no encontrada');
    me.solicitudesPendientes = me.solicitudesPendientes.filter((id) => id !== reqUser.id);
    reqUser.solicitudesPendientes = reqUser.solicitudesPendientes.filter((id) => id !== me.id);
    if (!me.amigos.includes(reqUser.id)) me.amigos.push(reqUser.id);
    if (!reqUser.amigos.includes(me.id)) reqUser.amigos.push(me.id);
    return { ok: true };
  }

  async rejectFriendRequest(userId, requesterId) {
    const me = this._user(userId);
    if (!me) throw new HttpError(404, 'Usuario no encontrado');
    me.solicitudesPendientes = me.solicitudesPendientes.filter((id) => id !== String(requesterId));
    return { ok: true };
  }

  async removeFriend(userId, friendId) {
    const me = this._user(userId);
    const other = this._user(friendId);
    if (!me) throw new HttpError(404, 'Usuario no encontrado');
    me.amigos = me.amigos.filter((id) => id !== String(friendId));
    if (other) other.amigos = other.amigos.filter((id) => id !== me.id);
    return { ok: true };
  }

  async listPosts() {
    return [...this.posts]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((p) => this._formatPost(p));
  }

  async createPost({ userId, contenido, imagen = '' }) {
    const ts = new Date().toISOString();
    const post = {
      id: this.nextId('p'),
      contenido,
      imagen,
      usuario_id: String(userId),
      likes: [],
      comments: [],
      createdAt: ts,
      updatedAt: ts,
    };
    this.posts.push(post);
    return this._formatPost(post);
  }

  async updatePost({ postId, userId, contenido, imagen }) {
    const post = this.posts.find((p) => p.id === String(postId));
    if (!post) throw new HttpError(404, 'Publicación no encontrada');
    if (post.usuario_id !== String(userId)) {
      throw new HttpError(403, 'No tienes permiso para editar esta publicación');
    }
    post.contenido = contenido;
    if (imagen !== undefined) post.imagen = imagen;
    post.updatedAt = new Date().toISOString();
    return this._formatPost(post);
  }

  async deletePost({ postId, userId }) {
    const idx = this.posts.findIndex((p) => p.id === String(postId));
    if (idx === -1) throw new HttpError(404, 'Publicación no encontrada');
    if (this.posts[idx].usuario_id !== String(userId)) {
      throw new HttpError(403, 'No tienes permiso para eliminar esta publicación');
    }
    this.posts.splice(idx, 1);
    return { ok: true, id: String(postId) };
  }

  async toggleLike({ postId, userId }) {
    const post = this.posts.find((p) => p.id === String(postId));
    if (!post) throw new HttpError(404, 'Publicación no encontrada');
    const uid = String(userId);
    if (post.likes.includes(uid)) {
      post.likes = post.likes.filter((id) => id !== uid);
    } else {
      post.likes.push(uid);
    }
    return { id: post.id, likes: [...post.likes] };
  }

  async addComment({ postId, userId, texto }) {
    const post = this.posts.find((p) => p.id === String(postId));
    if (!post) throw new HttpError(404, 'Publicación no encontrada');
    post.comments.push({
      id: this.nextId('c'),
      usuario_id: String(userId),
      texto,
      createdAt: new Date().toISOString(),
    });
    return this._formatPost(post);
  }

  async deleteComment({ postId, commentId, userId }) {
    const post = this.posts.find((p) => p.id === String(postId));
    if (!post) throw new HttpError(404, 'Publicación no encontrada');
    const idx = post.comments.findIndex((c) => c.id === String(commentId));
    if (idx === -1) throw new HttpError(404, 'Comentario no encontrado');
    if (post.comments[idx].usuario_id !== String(userId) && post.usuario_id !== String(userId)) {
      throw new HttpError(403, 'No tienes permiso para eliminar este comentario');
    }
    post.comments.splice(idx, 1);
    return this._formatPost(post);
  }

  async getMessages(roomKey, limit = 100) {
    return this.messages
      .filter((m) => m.roomKey === roomKey)
      .slice(-limit)
      .map((m) => this._formatMsg(m));
  }

  async createMessage({ roomType, roomKey, senderId, recipientId = null, texto = '', imagen = '' }) {
    const msg = {
      id: this.nextId('m'),
      roomType,
      roomKey,
      senderId: String(senderId),
      recipientId: recipientId ? String(recipientId) : null,
      texto,
      imagen,
      editado: false,
      createdAt: new Date().toISOString(),
    };
    this.messages.push(msg);
    return this._formatMsg(msg);
  }

  async editMessage({ msgId, userId, newText }) {
    const msg = this.messages.find((m) => m.id === String(msgId));
    if (!msg) throw new HttpError(404, 'Mensaje no encontrado');
    if (msg.senderId !== String(userId)) {
      throw new HttpError(403, 'No tienes permiso para editar este mensaje');
    }
    msg.texto = newText;
    msg.editado = true;
    return this._formatMsg(msg);
  }

  async deleteMessage({ msgId, userId }) {
    const idx = this.messages.findIndex((m) => m.id === String(msgId));
    if (idx === -1) throw new HttpError(404, 'Mensaje no encontrado');
    const msg = this.messages[idx];
    if (msg.senderId !== String(userId)) {
      throw new HttpError(403, 'No tienes permiso para eliminar este mensaje');
    }
    this.messages.splice(idx, 1);
    return {
      id: msg.id,
      roomType: msg.roomType,
      roomKey: msg.roomKey,
      recipientId: msg.recipientId,
      senderId: msg.senderId,
    };
  }

  isHealthy() {
    return true;
  }
}

module.exports = {
  MongoSocialStore,
  MemorySocialStore,
  HttpError,
  privateRoomKey,
};
