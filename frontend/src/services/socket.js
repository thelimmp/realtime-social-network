import { io } from 'socket.io-client';

export function createSocialSocket(token) {
  return io({
    auth: { token },
    transports: ['websocket', 'polling'],
  });
}
