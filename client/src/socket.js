import { io } from 'socket.io-client';
import { getToken } from './api';

let socket = null;

export function getSocket() {
  if (!socket) {
    socket = io({
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 800,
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

