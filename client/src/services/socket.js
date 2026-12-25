import { io } from 'socket.io-client';
import { API_BASE, getToken } from '@/services/api';

let socket = null;

export function getSocket() {
  if (!socket) {
    socket = io(API_BASE || undefined, {
      autoConnect: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      auth: () => ({ token: getToken() }),
    });
  }
  return socket;
}

export function reconnectSocketWithAuth() {
  if (socket) {
    socket.auth = { token: getToken() };
    if (socket.connected) {
      socket.disconnect();
    }
    socket.connect();
  }
}
