const API_BASE = import.meta.env.VITE_API_URL || '/api';

export function getToken() {
  return localStorage.getItem('pulsenet_token') || '';
}

export function setToken(token) {
  if (token) localStorage.setItem('pulsenet_token', token);
  else localStorage.removeItem('pulsenet_token');
}

async function request(path, options = {}) {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload.message || `Error HTTP ${res.status}`);
  }
  return payload;
}

export const getHealth = () => request('/health');

// Auth
export const register = (data) => request('/auth/register', { method: 'POST', body: JSON.stringify(data) });
export const login = (data) => request('/auth/login', { method: 'POST', body: JSON.stringify(data) });
export const getMe = () => request('/auth/me');

// Posts
export const getPosts = () => request('/posts').then((r) => r.data);
export const createPost = (data) => request('/posts', { method: 'POST', body: JSON.stringify(data) }).then((r) => r.data);
export const updatePost = (id, data) => request(`/posts/${id}`, { method: 'PUT', body: JSON.stringify(data) }).then((r) => r.data);
export const deletePost = (id) => request(`/posts/${id}`, { method: 'DELETE' });
export const toggleLike = (id) => request(`/posts/${id}/like`, { method: 'POST' }).then((r) => r.data);
export const addComment = (id, texto) =>
  request(`/posts/${id}/comments`, { method: 'POST', body: JSON.stringify({ texto }) }).then((r) => r.data);
export const deleteComment = (postId, commentId) =>
  request(`/posts/${postId}/comments/${commentId}`, { method: 'DELETE' }).then((r) => r.data);

// Profile
export const updateProfile = (data) =>
  request('/profile/me', { method: 'PUT', body: JSON.stringify(data) }).then((r) => r.data);

// Friends
export const getFriendsData = () => request('/friends').then((r) => r.data);
export const sendFriendRequest = (targetId) => request(`/friends/request/${targetId}`, { method: 'POST' });
export const acceptFriendRequest = (requesterId) => request(`/friends/accept/${requesterId}`, { method: 'POST' });
export const rejectFriendRequest = (requesterId) => request(`/friends/reject/${requesterId}`, { method: 'POST' });
export const removeFriend = (friendId) => request(`/friends/${friendId}`, { method: 'DELETE' });

// Messages
export const getGeneralMessages = () => request('/messages/general').then((r) => r.data);
export const getPrivateMessages = (otherId) => request(`/messages/private/${otherId}`).then((r) => r.data);

export function fileToDataUrl(file, maxMb = 2) {
  return new Promise((resolve, reject) => {
    if (!file) return resolve('');
    if (!file.type.startsWith('image/')) return reject(new Error('Solo se permiten imágenes'));
    if (file.size > maxMb * 1024 * 1024) return reject(new Error(`La imagen supera ${maxMb} MB`));
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.readAsDataURL(file);
  });
}
