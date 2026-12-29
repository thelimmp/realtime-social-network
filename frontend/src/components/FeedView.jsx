import React, { useState } from 'react';
import * as api from '../services/api';

function Avatar({ name, src }) {
  if (src) return <img className="avatar" src={src} alt={name} />;
  return <div className="avatar fallback">{(name || 'U').slice(0, 1).toUpperCase()}</div>;
}

function formatDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('es-PE', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function FeedView({ user, posts, showToast }) {
  const [text, setText] = useState('');
  const [image, setImage] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');
  const [openComments, setOpenComments] = useState({});
  const [commentDraft, setCommentDraft] = useState({});

  const onFile = async (e) => {
    try {
      const dataUrl = await api.fileToDataUrl(e.target.files?.[0], 2);
      setImage(dataUrl);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setPublishing(true);
    try {
      await api.createPost({ contenido: text.trim(), imagen: image });
      setText('');
      setImage('');
      showToast('Publicación compartida');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setPublishing(false);
    }
  };

  const handleSaveEdit = async (id) => {
    if (!editText.trim()) return;
    try {
      await api.updatePost(id, { contenido: editText.trim() });
      setEditingId(null);
      showToast('Publicación actualizada');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.deletePost(id);
      showToast('Publicación eliminada');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleLike = async (id) => {
    try {
      await api.toggleLike(id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleComment = async (e, postId) => {
    e.preventDefault();
    const draft = (commentDraft[postId] || '').trim();
    if (!draft) return;
    try {
      await api.addComment(postId, draft);
      setCommentDraft((prev) => ({ ...prev, [postId]: '' }));
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteComment = async (postId, commentId) => {
    try {
      await api.deleteComment(postId, commentId);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="feed-wrap">
      <form className="card composer" onSubmit={handlePublish}>
        <div className="composer-top">
          <Avatar name={user.nombre} src={user.fotoPerfil} />
          <textarea
            rows={3}
            maxLength={1000}
            placeholder={`¿Qué estás pensando, ${user.nombre}?`}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        {image && (
          <div className="preview-box">
            <img src={image} alt="Vista previa" />
            <button type="button" className="btn-danger btn-sm" onClick={() => setImage('')}>
              Quitar imagen
            </button>
          </div>
        )}
        <div className="composer-actions">
          <label className="btn-ghost btn-sm file-btn">
            Adjuntar imagen
            <input type="file" accept="image/*" hidden onChange={onFile} />
          </label>
          <button type="submit" className="btn-primary" disabled={publishing || !text.trim()}>
            {publishing ? 'Publicando...' : 'Publicar'}
          </button>
        </div>
      </form>

      {posts.length === 0 ? (
        <div className="empty-state">Aún no hay publicaciones. ¡Sé el primero en compartir algo!</div>
      ) : (
        posts.map((post) => {
          const isOwner = post.usuario_id === user.id;
          const liked = post.likes.includes(user.id);
          const commentsOpen = Boolean(openComments[post.id]);

          return (
            <article key={post.id} className="card post-card">
              <div className="post-head">
                <div className="author">
                  <Avatar name={post.nombre} src={post.fotoPerfil} />
                  <div>
                    <strong>{post.nombre} {post.apellido}</strong>
                    <div className="muted tiny">{formatDate(post.createdAt)}</div>
                  </div>
                </div>
                {isOwner && editingId !== post.id && (
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      onClick={() => { setEditingId(post.id); setEditText(post.contenido); }}
                    >
                      Editar
                    </button>
                    <button type="button" className="btn-danger btn-sm" onClick={() => handleDelete(post.id)}>
                      Eliminar
                    </button>
                  </div>
                )}
              </div>

              {editingId === post.id ? (
                <div className="edit-box">
                  <textarea rows={3} value={editText} onChange={(e) => setEditText(e.target.value)} />
                  <div className="row-actions">
                    <button type="button" className="btn-ghost btn-sm" onClick={() => setEditingId(null)}>
                      Cancelar
                    </button>
                    <button type="button" className="btn-primary btn-sm" onClick={() => handleSaveEdit(post.id)}>
                      Guardar
                    </button>
                  </div>
                </div>
              ) : (
                <p className="post-body">{post.contenido}</p>
              )}

              {post.imagen && <img className="post-img" src={post.imagen} alt="Adjunto" />}

              <div className="post-bar">
                <button
                  type="button"
                  className={`react-btn ${liked ? 'liked' : ''}`}
                  onClick={() => handleLike(post.id)}
                >
                  {liked ? '♥' : '♡'} {post.likes.length} Me gusta
                </button>
                <button
                  type="button"
                  className="react-btn"
                  onClick={() => setOpenComments((prev) => ({ ...prev, [post.id]: !prev[post.id] }))}
                >
                  💬 {post.comments.length} Comentarios
                </button>
              </div>

              {commentsOpen && (
                <div className="comments-section">
                  {post.comments.map((c) => (
                    <div key={c.id} className="comment-row">
                      <Avatar name={c.nombre} src={c.fotoPerfil} />
                      <div className="comment-bubble">
                        <div className="comment-meta">
                          <strong>{c.nombre} {c.apellido}</strong>
                          <span className="muted tiny">{formatDate(c.createdAt)}</span>
                        </div>
                        <p>{c.texto}</p>
                      </div>
                      {(c.usuario_id === user.id || isOwner) && (
                        <button
                          type="button"
                          className="icon-del"
                          onClick={() => handleDeleteComment(post.id, c.id)}
                          aria-label="Eliminar comentario"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                  <form className="comment-form" onSubmit={(e) => handleComment(e, post.id)}>
                    <input
                      type="text"
                      placeholder="Escribe un comentario..."
                      maxLength={400}
                      value={commentDraft[post.id] || ''}
                      onChange={(e) => setCommentDraft((prev) => ({ ...prev, [post.id]: e.target.value }))}
                    />
                    <button type="submit" className="btn-primary btn-sm">Enviar</button>
                  </form>
                </div>
              )}
            </article>
          );
        })
      )}
    </div>
  );
}
