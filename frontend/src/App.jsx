import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as api from './services/api';
import { createSocialSocket } from './services/socket';
import AuthView from './components/AuthView';
import FeedView from './components/FeedView';
import GeneralChatView from './components/GeneralChatView';
import FriendsAndPmView from './components/FriendsAndPmView';
import ProfileView from './components/ProfileView';

export default function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem('pulsenet_theme') || 'dark');
  const [storageMode, setStorageMode] = useState('');
  const [demoAccounts, setDemoAccounts] = useState(false);
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [tab, setTab] = useState('feed');
  const [socketConnected, setSocketConnected] = useState(false);

  const [posts, setPosts] = useState([]);
  const [generalMsgs, setGeneralMsgs] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [typingMap, setTypingMap] = useState({});
  const [friendsData, setFriendsData] = useState({ friends: [], pendingRequests: [], discover: [] });
  const [selectedFriend, setSelectedFriend] = useState(null);
  const [pmMessages, setPmMessages] = useState([]);
  const [pmTyping, setPmTyping] = useState(false);
  const [unreadByFriend, setUnreadByFriend] = useState({});
  const [toast, setToast] = useState(null);

  const socketRef = useRef(null);
  const selectedFriendRef = useRef(null);
  const tabRef = useRef(tab);
  selectedFriendRef.current = selectedFriend;
  tabRef.current = tab;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('pulsenet_theme', theme);
  }, [theme]);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  // Initial health check + session restore
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const h = await api.getHealth();
        if (active) {
          setStorageMode(h.storage || '');
          setDemoAccounts(Boolean(h.demoAccounts));
        }
      } catch {
        // ignore
      }
      const token = api.getToken();
      if (token) {
        try {
          const res = await api.getMe();
          if (active) setUser(res.user);
        } catch {
          api.setToken('');
        }
      }
      if (active) setBooting(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const refreshFriends = useCallback(async () => {
    try {
      const data = await api.getFriendsData();
      setFriendsData(data);
    } catch {
      // ignore
    }
  }, []);

  // Load data & attach authenticated Socket.IO when signed in
  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;

    (async () => {
      try {
        const [p, m, f] = await Promise.all([api.getPosts(), api.getGeneralMessages(), api.getFriendsData()]);
        if (!cancelled) {
          setPosts(p);
          setGeneralMsgs(m);
          setFriendsData(f);
        }
      } catch (err) {
        if (!cancelled) showToast(err.message, 'error');
      }
    })();

    const sock = createSocialSocket(api.getToken());
    socketRef.current = sock;

    sock.on('connect', () => setSocketConnected(true));
    sock.on('disconnect', () => setSocketConnected(false));
    sock.on('presence:update', (list) => setOnlineUsers(list));

    sock.on('posts:nuevo', (post) => {
      setPosts((prev) => (prev.some((x) => x.id === post.id) ? prev : [post, ...prev]));
    });
    sock.on('posts:actualizado', (post) => {
      setPosts((prev) => prev.map((x) => (x.id === post.id ? post : x)));
    });
    sock.on('posts:eliminado', (id) => {
      setPosts((prev) => prev.filter((x) => x.id !== id));
    });
    sock.on('posts:liked', ({ id, likes }) => {
      setPosts((prev) => prev.map((x) => (x.id === id ? { ...x, likes } : x)));
    });
    sock.on('posts:commented', (post) => {
      setPosts((prev) => prev.map((x) => (x.id === post.id ? post : x)));
    });

    sock.on('chat:history', (list) => setGeneralMsgs(list));
    sock.on('chat:new', (msg) => {
      setGeneralMsgs((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    });
    sock.on('chat:updated', (msg) => {
      setGeneralMsgs((prev) => prev.map((m) => (m.id === msg.id ? msg : m)));
    });
    sock.on('chat:deleted', (id) => {
      setGeneralMsgs((prev) => prev.filter((m) => m.id !== id));
    });
    sock.on('chat:typing', ({ userId, nombre, isTyping }) => {
      setTypingMap((prev) => {
        const next = { ...prev };
        if (isTyping) next[userId] = nombre;
        else delete next[userId];
        return next;
      });
    });

    sock.on('friends:updated', () => {
      refreshFriends();
    });

    sock.on('pm:new', (msg) => {
      const other = msg.senderId === user.id ? msg.recipientId : msg.senderId;
      const curFriend = selectedFriendRef.current;
      const viewingThisChat = tabRef.current === 'friends' && curFriend?.id === other;
      if (viewingThisChat) {
        setPmMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      } else if (msg.senderId !== user.id) {
        setUnreadByFriend((prev) => ({ ...prev, [msg.senderId]: (prev[msg.senderId] || 0) + 1 }));
        showToast(`Nuevo mensaje de ${msg.senderName}`);
      }
    });
    sock.on('pm:updated', (msg) => {
      setPmMessages((prev) => prev.map((m) => (m.id === msg.id ? msg : m)));
    });
    sock.on('pm:deleted', ({ id }) => {
      setPmMessages((prev) => prev.filter((m) => m.id !== id));
    });
    sock.on('pm:typing', ({ senderId, isTyping }) => {
      if (selectedFriendRef.current?.id === senderId) {
        setPmTyping(isTyping);
      }
    });

    return () => {
      cancelled = true;
      sock.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
    };
  }, [user, refreshFriends, showToast]);

  const handleSelectFriend = async (friend) => {
    setSelectedFriend(friend);
    setPmTyping(false);
    setUnreadByFriend((prev) => {
      const next = { ...prev };
      delete next[friend.id];
      return next;
    });
    try {
      const hist = await api.getPrivateMessages(friend.id);
      setPmMessages(hist);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleAuth = (token, userData) => {
    api.setToken(token);
    setUser(userData);
    setTab('feed');
  };

  const handleLogout = () => {
    api.setToken('');
    setUser(null);
    setPosts([]);
    setGeneralMsgs([]);
    setSelectedFriend(null);
    setPmMessages([]);
    setUnreadByFriend({});
  };

  if (booting) {
    return <div className="auth-shell"><div className="empty-state">Cargando PulseNet...</div></div>;
  }

  if (!user) {
    return <AuthView storageMode={storageMode} demoAccounts={demoAccounts} onAuth={handleAuth} />;
  }

  const totalUnread = Object.values(unreadByFriend).reduce((a, b) => a + b, 0);
  const reqCount = friendsData.pendingRequests.length;
  const typingUsers = Object.values(typingMap);

  return (
    <div className="page">
      <header className="topbar">
        <div className="brand">
          <div className="brand-logo">PN</div>
          <div>
            <h1>PulseNet</h1>
            <span className="muted tiny">Hola, {user.nombre} · {storageMode === 'mongo' ? 'MongoDB' : 'Memoria demo'}</span>
          </div>
        </div>

        <nav className="nav-tabs">
          <button type="button" className={tab === 'feed' ? 'active' : ''} onClick={() => setTab('feed')}>
            Feed
          </button>
          <button type="button" className={tab === 'chat' ? 'active' : ''} onClick={() => setTab('chat')}>
            Chat general
          </button>
          <button type="button" className={tab === 'friends' ? 'active' : ''} onClick={() => setTab('friends')}>
            Amigos y PM
            {(totalUnread + reqCount) > 0 && <span className="badge-pill">{totalUnread + reqCount}</span>}
          </button>
          <button type="button" className={tab === 'profile' ? 'active' : ''} onClick={() => setTab('profile')}>
            Perfil
          </button>
        </nav>

        <div className="topbar-actions">
          <span className={`status-pill ${socketConnected ? 'online' : 'offline'}`}>
            <span className="dot" />
            {socketConnected ? 'En vivo' : 'Reconectando'}
          </span>
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          >
            {theme === 'dark' ? 'Claro' : 'Oscuro'}
          </button>
          <button type="button" className="btn-danger btn-sm" onClick={handleLogout}>
            Salir
          </button>
        </div>
      </header>

      <main className="container">
        {tab === 'feed' && <FeedView user={user} posts={posts} showToast={showToast} />}
        {tab === 'chat' && (
          <GeneralChatView
            socket={socketRef.current}
            user={user}
            messages={generalMsgs}
            onlineUsers={onlineUsers}
            typingUsers={typingUsers}
            showToast={showToast}
          />
        )}
        {tab === 'friends' && (
          <FriendsAndPmView
            socket={socketRef.current}
            user={user}
            friendsData={friendsData}
            onlineUsers={onlineUsers}
            selectedFriend={selectedFriend}
            onSelectFriend={handleSelectFriend}
            pmMessages={pmMessages}
            pmTyping={pmTyping}
            unreadByFriend={unreadByFriend}
            onRefreshFriends={refreshFriends}
            showToast={showToast}
          />
        )}
        {tab === 'profile' && <ProfileView user={user} onUpdated={setUser} showToast={showToast} />}
      </main>

      {toast && <div className={`toast ${toast.type}`}>{toast.message}</div>}
    </div>
  );
}
