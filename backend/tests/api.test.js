const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { io: ioClient } = require('socket.io-client');
const { createApp } = require('../src/app');
const { attachSocket } = require('../src/chat/socket');
const { MemorySocialStore } = require('../src/repositories/socialStore');

function waitForEvent(socket, eventName, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${eventName}`)), timeoutMs);
    socket.once(eventName, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

function connectSocket(baseUrl, token) {
  return new Promise((resolve, reject) => {
    const sock = ioClient(baseUrl, {
      auth: token ? { token } : {},
      transports: ['websocket'],
      reconnection: false,
      timeout: 3000,
    });
    sock.once('connect', () => resolve(sock));
    sock.once('connect_error', (err) => {
      sock.close();
      reject(err);
    });
  });
}

describe('PulseNet REST + Socket.IO API', () => {
  let server;
  let io;
  let baseUrl;
  let alice;
  let bob;
  let aliceToken;
  let bobToken;
  let postId;
  let commentId;

  before(async () => {
    const store = new MemorySocialStore({ seed: false });
    const app = createApp({ store, storageMode: 'memory' });
    server = http.createServer(app);
    io = attachSocket(server, store);
    app.set('io', io);
    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    io.close();
    await new Promise((resolve) => server.close(resolve));
  });

  async function api(path, { method = 'GET', token, body } = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const json = await res.json().catch(() => ({}));
    return { status: res.status, json };
  }

  test('GET /api/health returns healthy status', async () => {
    const { status, json } = await api('/api/health');
    assert.equal(status, 200);
    assert.equal(json.status, 'healthy');
    assert.equal(json.storage, 'memory');
  });

  test('Protected routes reject requests without JWT (401)', async () => {
    assert.equal((await api('/api/auth/me')).status, 401);
    assert.equal((await api('/api/posts')).status, 401);
    assert.equal((await api('/api/friends')).status, 401);
  });

  test('Register creates users and blocks duplicate email (400)', async () => {
    const r1 = await api('/api/auth/register', {
      method: 'POST',
      body: { nombre: 'Alice', apellido: 'Perez', email: 'alice@test.com', password: 'Password1!' },
    });
    assert.equal(r1.status, 201);
    assert.ok(r1.json.token);
    alice = r1.json.user;
    aliceToken = r1.json.token;

    const dup = await api('/api/auth/register', {
      method: 'POST',
      body: { nombre: 'Alice2', email: 'alice@test.com', password: 'Password1!' },
    });
    assert.equal(dup.status, 400);

    const r2 = await api('/api/auth/register', {
      method: 'POST',
      body: { nombre: 'Bob', apellido: 'Lima', email: 'bob@test.com', password: 'Password1!' },
    });
    assert.equal(r2.status, 201);
    bob = r2.json.user;
    bobToken = r2.json.token;
  });

  test('Login verifies password and rejects wrong credentials (401)', async () => {
    const bad = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'alice@test.com', password: 'wrong' },
    });
    assert.equal(bad.status, 401);

    const ok = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'alice@test.com', password: 'Password1!' },
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.user.email, 'alice@test.com');
  });

  test('Posts CRUD blocks impersonation (403) and supports likes + comments', async () => {
    const createRes = await api('/api/posts', {
      method: 'POST',
      token: aliceToken,
      body: { contenido: 'Hola PulseNet!' },
    });
    assert.equal(createRes.status, 201);
    postId = createRes.json.data.id;

    // Bob cannot edit or delete Alice's post
    const badEdit = await api(`/api/posts/${postId}`, {
      method: 'PUT',
      token: bobToken,
      body: { contenido: 'Hacked!' },
    });
    assert.equal(badEdit.status, 403);

    const badDel = await api(`/api/posts/${postId}`, {
      method: 'DELETE',
      token: bobToken,
    });
    assert.equal(badDel.status, 403);

    // Alice edits her own post
    const okEdit = await api(`/api/posts/${postId}`, {
      method: 'PUT',
      token: aliceToken,
      body: { contenido: 'Hola PulseNet editado!' },
    });
    assert.equal(okEdit.status, 200);
    assert.equal(okEdit.json.data.contenido, 'Hola PulseNet editado!');

    // Bob likes and unlikes
    const like1 = await api(`/api/posts/${postId}/like`, { method: 'POST', token: bobToken });
    assert.equal(like1.status, 200);
    assert.deepEqual(like1.json.data.likes, [bob.id]);

    const like2 = await api(`/api/posts/${postId}/like`, { method: 'POST', token: bobToken });
    assert.equal(like2.status, 200);
    assert.deepEqual(like2.json.data.likes, []);

    // Bob comments on Alice's post
    const cRes = await api(`/api/posts/${postId}/comments`, {
      method: 'POST',
      token: bobToken,
      body: { texto: 'Buen post!' },
    });
    assert.equal(cRes.status, 201);
    assert.equal(cRes.json.data.comments.length, 1);
    commentId = cRes.json.data.comments[0].id;

    // Bob deletes his own comment
    const cDel = await api(`/api/posts/${postId}/comments/${commentId}`, {
      method: 'DELETE',
      token: bobToken,
    });
    assert.equal(cDel.status, 200);
    assert.equal(cDel.json.data.comments.length, 0);
  });

  test('Profile update updates only authenticated user', async () => {
    const res = await api('/api/profile/me', {
      method: 'PUT',
      token: aliceToken,
      body: { nombre: 'Alice', apellido: 'P.', edad: 23, bio: 'Systems Engineer' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.data.bio, 'Systems Engineer');
    assert.equal(res.json.data.edad, 23);
  });

  test('Friends request, duplicate check, accept, and remove flow', async () => {
    const disc = await api('/api/friends', { token: aliceToken });
    assert.equal(disc.status, 200);
    assert.equal(disc.json.data.discover.length, 1);
    assert.equal(disc.json.data.discover[0].id, bob.id);

    const req1 = await api(`/api/friends/request/${bob.id}`, { method: 'POST', token: aliceToken });
    assert.equal(req1.status, 201);

    const reqDup = await api(`/api/friends/request/${bob.id}`, { method: 'POST', token: aliceToken });
    assert.equal(reqDup.status, 400);

    const bobList = await api('/api/friends', { token: bobToken });
    assert.equal(bobList.json.data.pendingRequests.length, 1);

    const acc = await api(`/api/friends/accept/${alice.id}`, { method: 'POST', token: bobToken });
    assert.equal(acc.status, 200);

    const aliceFriends = await api('/api/friends', { token: aliceToken });
    assert.equal(aliceFriends.json.data.friends.length, 1);
    assert.equal(aliceFriends.json.data.friends[0].id, bob.id);

    const rm = await api(`/api/friends/${bob.id}`, { method: 'DELETE', token: aliceToken });
    assert.equal(rm.status, 200);
    const afterRm = await api('/api/friends', { token: aliceToken });
    assert.equal(afterRm.json.data.friends.length, 0);
  });

  test('Socket.IO rejects unauthenticated connection', async () => {
    await assert.rejects(() => connectSocket(baseUrl, ''), /Autenticación requerida/);
  });

  test('Socket.IO persists general chat, validates edit by userId across reconnect, and delivers PMs', async () => {
    const sAlice1 = await connectSocket(baseUrl, aliceToken);
    const sBob = await connectSocket(baseUrl, bobToken);

    try {
      // Alice sends general message
      const msgPromise = waitForEvent(sBob, 'chat:new');
      const sentAck = await new Promise((resolve) => {
        sAlice1.emit('chat:send', { texto: 'Mensaje persistente' }, resolve);
      });
      assert.equal(sentAck.ok, true);
      const received = await msgPromise;
      assert.equal(received.texto, 'Mensaje persistente');

      // Bob cannot edit Alice's message
      const badEditAck = await new Promise((resolve) => {
        sBob.emit('chat:edit', { id: received.id, texto: 'Hack' }, resolve);
      });
      assert.equal(badEditAck.ok, false);

      // Alice disconnects & reconnects (new socket.id!) and can STILL edit her own message
      sAlice1.close();
      const sAlice2 = await connectSocket(baseUrl, aliceToken);
      try {
        const updPromise = waitForEvent(sBob, 'chat:updated');
        const editAck = await new Promise((resolve) => {
          sAlice2.emit('chat:edit', { id: received.id, texto: 'Editado tras reconectar' }, resolve);
        });
        assert.equal(editAck.ok, true);
        const updated = await updPromise;
        assert.equal(updated.texto, 'Editado tras reconectar');
        assert.equal(updated.editado, true);

        // Private 1-on-1 message delivery & REST persistence
        const pmPromise = waitForEvent(sBob, 'pm:new');
        const pmAck = await new Promise((resolve) => {
          sAlice2.emit('pm:send', { recipientId: bob.id, texto: 'Hola Bob en privado!' }, resolve);
        });
        assert.equal(pmAck.ok, true);
        const pmReceived = await pmPromise;
        assert.equal(pmReceived.texto, 'Hola Bob en privado!');

        const hist = await api(`/api/messages/private/${alice.id}`, { token: bobToken });
        assert.equal(hist.status, 200);
        assert.equal(hist.json.data.length, 1);
        assert.equal(hist.json.data[0].texto, 'Hola Bob en privado!');
      } finally {
        sAlice2.close();
      }
    } finally {
      sAlice1.close();
      sBob.close();
    }
  });
});
