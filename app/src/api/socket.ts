import { io, Socket } from 'socket.io-client';
import { API_URL } from '../config';
import { tokenStorage } from '../auth/tokenStorage';
import type { NotificationItem } from './home';

let socket: Socket | null = null;
const listeners = new Set<(n: NotificationItem) => void>();
const handlers = new Map<string, Set<(payload: any) => void>>(); // eslint-disable-line @typescript-eslint/no-explicit-any

/** Opens the authenticated realtime connection (idempotent). Called once the user is signed in. */
export async function connectRealtime() {
  if (socket) return;
  const token = await tokenStorage.get();
  if (!token) return;
  socket = io(API_URL, { auth: { token }, transports: ['websocket'], reconnectionDelayMax: 10000 });
  socket.on('notification', (n: NotificationItem) => listeners.forEach((fn) => fn(n)));
  socket.onAny((event: string, payload: unknown) => handlers.get(event)?.forEach((fn) => fn(payload)));
}

export function disconnectRealtime() {
  socket?.close();
  socket = null;
}

/** Subscribe to any realtime event (e.g. `call:incoming`); works before the socket connects. Returns an unsubscribe. */
export function onEvent<T>(event: string, fn: (payload: T) => void) {
  if (!handlers.has(event)) handlers.set(event, new Set());
  handlers.get(event)!.add(fn);
  return () => { handlers.get(event)?.delete(fn); };
}

export const emitEvent = (event: string, payload: unknown) => { socket?.emit(event, payload); };

/** This device's connection id (the server uses it to tell which of the owner's devices picked up). */
export const socketId = () => socket?.id ?? null;

/** Subscribe to live notifications/alerts; returns an unsubscribe function. */
export function onNotification(fn: (n: NotificationItem) => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
