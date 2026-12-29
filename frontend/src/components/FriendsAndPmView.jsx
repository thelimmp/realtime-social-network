import React, { useEffect, useRef, useState } from 'react';
import * as api from '../services/api';

function formatTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
}

export default function FriendsAndPmView({
  socket,
  user,
  friendsData,
  onlineUsers,
  selectedFriend,
  onSelectFriend,
  pmMessages,
  pmTyping,
  unreadByFriend,
  onRefreshFriends,
  showToast,
}) {
  const [subTab, setSubTab] = useState('friends');
  const [text, setText] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');
  const endRef = useRef(null);
  const timerRef = useRef(null);

  const onlineSet = new Set(onlineUsers.map((u) => u.userId));

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [pmMessages.length, selectedFriend?.id]);

  const handleAction = async (fn, okMsg) => {
    try {
      await fn();
      await onRefreshFriends();
      showToast(okMsg);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const emitTyping = (value) => {
    setText(value);
    if (!socket || !selectedFriend) return;
    socket.emit('pm:typing', { recipientId: selectedFriend.id, isTyping: value.trim().length > 0 });
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      socket.emit('pm:typing', { recipientId: selectedFriend.id, isTyping: false });
    }, 1500);
  };

  const sendPm = (e) => {
    e.preventDefault();
    if (!socket || !selectedFriend || !text.trim()) return;
    socket.emit('pm:send', { recipientId: selectedFriend.id, texto: text.trim() }, (ack) => {
      if (ack && !ack.ok) showToast(ack.message, 'error');
    });
    socket.emit('pm:typing', { recipientId: selectedFriend.id, isTyping: false });
    setText('');
  };

  const saveEdit = (id) => {
    if (!socket || !editText.trim()) return;
    socket.emit('pm:edit', { id, texto: editText.trim() }, (ack) => {
      if (ack && !ack.ok) showToast(ack.message, 'error');
    });
    setEditingId(null);
  };

  const delPm = (id) => {
    if (!socket) return;
    socket.emit('pm:delete', { id }, (ack) => {
      if (ack && !ack.ok) showToast(ack.message, 'error');
    });
  };

  return (
    <div className="friends-layout">
      <aside className="card friends-sidebar">
        <div className="sub-tabs">
          <button type="button" className={subTab === 'friends' ? 'active' : ''} onClick={() => setSubTab('friends')}>
            Amigos ({friendsData.friends.length})
          </button>
          <button type="button" className={subTab === 'requests' ? 'active' : ''} onClick={() => setSubTab('requests')}>
            Solicitudes ({friendsData.pendingRequests.length})
          </button>
          <button type="button" className={subTab === 'discover' ? 'active' : ''} onClick={() => setSubTab('discover')}>
            Descubrir
          </button>
        </div>

        {subTab === 'friends' && (
          <div className="user-list">
            {friendsData.friends.length === 0 ? (
              <p className="muted tiny">Aún no tienes amigos. Usa la pestaña Descubrir.</p>
            ) : (
              friendsData.friends.map((f) => {
                const unread = unreadByFriend[f.id] || 0;
                return (
                  <div
                    key={f.id}
                    className={`user-row selectable ${selectedFriend?.id === f.id ? 'active' : ''}`}
                    onClick={() => onSelectFriend(f)}
                  >
                    <div className="user-info">
                      <span className={`dot ${onlineSet.has(f.id) ? 'online' : ''}`} />
                      <div>
                        <strong>{f.nombre} {f.apellido}</strong>
                        {unread > 0 && <span className="badge-pill">{unread}</span>}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="icon-del"
                      title="Eliminar amigo"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAction(() => api.removeFriend(f.id), 'Amigo eliminado');
                      }}
                    >
                      ×
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}

        {subTab === 'requests' && (
          <div className="user-list">
            {friendsData.pendingRequests.length === 0 ? (
              <p className="muted tiny">Sin solicitudes pendientes.</p>
            ) : (
              friendsData.pendingRequests.map((r) => (
                <div key={r.id} className="user-row">
                  <strong>{r.nombre} {r.apellido}</strong>
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn-primary btn-sm"
                      onClick={() => handleAction(() => api.acceptFriendRequest(r.id), 'Solicitud aceptada')}
                    >
                      Aceptar
                    </button>
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      onClick={() => handleAction(() => api.rejectFriendRequest(r.id), 'Solicitud rechazada')}
                    >
                      No
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {subTab === 'discover' && (
          <div className="user-list">
            {friendsData.discover.length === 0 ? (
              <p className="muted tiny">No hay más usuarios por descubrir.</p>
            ) : (
              friendsData.discover.map((u) => (
                <div key={u.id} className="user-row">
                  <div>
                    <strong>{u.nombre} {u.apellido}</strong>
                    {u.bio && <div className="muted tiny">{u.bio}</div>}
                  </div>
                  {u.requestSent ? (
                    <span className="muted tiny">Enviada</span>
                  ) : (
                    <button
                      type="button"
                      className="btn-primary btn-sm"
                      onClick={() => handleAction(() => api.sendFriendRequest(u.id), 'Solicitud enviada')}
                    >
                      Agregar
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </aside>

      <section className="card chat-panel">
        {!selectedFriend ? (
          <div className="empty-state full-center">
            Selecciona un amigo de la lista para abrir el chat privado 1-a-1.
          </div>
        ) : (
          <>
            <div className="chat-header">
              <div>
                <h2>Chat con {selectedFriend.nombre} {selectedFriend.apellido}</h2>
                <span className="muted tiny">
                  {onlineSet.has(selectedFriend.id) ? 'En línea' : 'Desconectado'}
                </span>
              </div>
              {pmTyping && <span className="typing-pill">escribiendo...</span>}
            </div>

            <div className="chat-messages">
              {pmMessages.map((m) => {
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
                          <input type="text" value={editText} onChange={(e) => setEditText(e.target.value)} />
                          <button type="button" className="btn-primary btn-sm" onClick={() => saveEdit(m.id)}>OK</button>
                          <button type="button" className="btn-ghost btn-sm" onClick={() => setEditingId(null)}>×</button>
                        </div>
                      ) : (
                        <p>{m.texto}</p>
                      )}
                      {mine && editingId !== m.id && (
                        <div className="bubble-actions">
                          <button type="button" onClick={() => { setEditingId(m.id); setEditText(m.texto); }}>
                            Editar
                          </button>
                          <button type="button" onClick={() => delPm(m.id)}>Eliminar</button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>

            <form className="chat-input-bar" onSubmit={sendPm}>
              <input
                type="text"
                placeholder={`Mensaje para ${selectedFriend.nombre}...`}
                value={text}
                onChange={(e) => emitTyping(e.target.value)}
              />
              <button type="submit" className="btn-primary">Enviar</button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
