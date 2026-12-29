import React, { useEffect, useRef, useState } from 'react';
import * as api from '../services/api';

function formatTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
}

export default function GeneralChatView({ socket, user, messages, onlineUsers, typingUsers, showToast }) {
  const [text, setText] = useState('');
  const [image, setImage] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');
  const endRef = useRef(null);
  const typingTimer = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const emitTyping = (value) => {
    setText(value);
    if (!socket) return;
    socket.emit('chat:typing', { isTyping: value.trim().length > 0 });
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      socket.emit('chat:typing', { isTyping: false });
    }, 1500);
  };

  const handleFile = async (e) => {
    try {
      const url = await api.fileToDataUrl(e.target.files?.[0], 2);
      setImage(url);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const send = (e) => {
    e.preventDefault();
    if (!socket || (!text.trim() && !image)) return;
    socket.emit('chat:send', { texto: text.trim(), imagen: image }, (ack) => {
      if (ack && !ack.ok) showToast(ack.message, 'error');
    });
    socket.emit('chat:typing', { isTyping: false });
    setText('');
    setImage('');
  };

  const saveEdit = (id) => {
    if (!socket || !editText.trim()) return;
    socket.emit('chat:edit', { id, texto: editText.trim() }, (ack) => {
      if (ack && !ack.ok) showToast(ack.message, 'error');
    });
    setEditingId(null);
  };

  const del = (id) => {
    if (!socket) return;
    socket.emit('chat:delete', { id }, (ack) => {
      if (ack && !ack.ok) showToast(ack.message, 'error');
    });
  };

  return (
    <div className="chat-layout">
      <aside className="card online-panel">
        <h3>En línea ({onlineUsers.length})</h3>
        <ul className="online-list">
          {onlineUsers.map((u) => (
            <li key={u.userId}>
              <span className="dot online" />
              <span>{u.nombre}{u.userId === user.id ? ' (tú)' : ''}</span>
            </li>
          ))}
        </ul>
      </aside>

      <section className="card chat-panel">
        <div className="chat-header">
          <h2>Chat general (persistente)</h2>
          {typingUsers.length > 0 && (
            <span className="typing-pill">{typingUsers.join(', ')} escribiendo...</span>
          )}
        </div>

        <div className="chat-messages">
          {messages.map((m) => {
            const mine = m.senderId === user.id;
            return (
              <div key={m.id} className={`bubble-row ${mine ? 'mine' : ''}`}>
                <div className="bubble">
                  <div className="bubble-meta">
                    <strong>{mine ? 'Tú' : m.senderName}</strong>
                    <span className="tiny muted">
                      {formatTime(m.createdAt)}{m.editado ? ' · editado' : ''}
                    </span>
                  </div>
                  {editingId === m.id ? (
                    <div className="edit-inline">
                      <input
                        type="text"
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                      />
                      <button type="button" className="btn-primary btn-sm" onClick={() => saveEdit(m.id)}>OK</button>
                      <button type="button" className="btn-ghost btn-sm" onClick={() => setEditingId(null)}>×</button>
                    </div>
                  ) : (
                    <>
                      {m.texto && <p>{m.texto}</p>}
                      {m.imagen && <img className="msg-img" src={m.imagen} alt="Adjunto" />}
                    </>
                  )}
                  {mine && editingId !== m.id && (
                    <div className="bubble-actions">
                      <button type="button" onClick={() => { setEditingId(m.id); setEditText(m.texto); }}>
                        Editar
                      </button>
                      <button type="button" onClick={() => del(m.id)}>Eliminar</button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        {image && (
          <div className="preview-box compact">
            <img src={image} alt="Vista previa" />
            <button type="button" className="btn-danger btn-sm" onClick={() => setImage('')}>Quitar</button>
          </div>
        )}

        <form className="chat-input-bar" onSubmit={send}>
          <label className="btn-ghost btn-sm file-btn" title="Adjuntar imagen">
            📎
            <input type="file" accept="image/*" hidden onChange={handleFile} />
          </label>
          <input
            type="text"
            placeholder="Escribe un mensaje en el chat general..."
            value={text}
            onChange={(e) => emitTyping(e.target.value)}
          />
          <button type="submit" className="btn-primary">Enviar</button>
        </form>
      </section>
    </div>
  );
}
