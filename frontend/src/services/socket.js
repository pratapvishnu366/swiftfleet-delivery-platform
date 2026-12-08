import { io } from 'socket.io-client';
import { getApiBaseOrigin } from './api';

let socketInstance = null;

export function connectSocket(token) {
  if (!token) return null;
  if (socketInstance?.connected) return socketInstance;

  const origin = getApiBaseOrigin();
  socketInstance = io(origin, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 8,
    reconnectionDelay: 1500,
  });

  return socketInstance;
}

export function getSocket() {
  return socketInstance;
}

export function disconnectSocket() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}
