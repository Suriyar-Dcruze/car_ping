import { io, Socket } from 'socket.io-client';
import { API_URL } from '../config';
import { tokenStorage } from '../auth/tokenStorage';
import type { NotificationItem } from './home';

let socket: Socket | null = null;
const listeners = new Set<(n: NotificationItem) => void>();

/** Opens the authenticated realtime connection (idempotent). Called once the user is signed in. */
export async function connectRealtime() {
  if (socket) return;
  const token = await tokenStorage.get();
  if (!token) return;
  socket = io(API_URL, { auth: { token }, transports: ['websocket'], reconnectionDelayMax: 10000 });
  socket.on('notification', (n: NotificationItem) => listeners.forEach((fn) => fn(n)));
}

export function disconnectRealtime() {
  socket?.close();
  socket = null;
}

/** Subscribe to live notifications/alerts; returns an unsubscribe function. */
export function onNotification(fn: (n: NotificationItem) => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
