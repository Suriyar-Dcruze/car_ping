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
  socket = io(API_URL, { auth: { token }, transports: ['websocket'], reconnectionDelay: 500, reconnectionDelayMax: 5000 });
  socket.on('notification', (n: NotificationItem) => listeners.forEach((fn) => fn(n)));
  // Acknowledge every incoming message as soon as this device has it: that is what turns the sender's tick double.
  socket.on('message:new', (_payload: unknown, ack?: () => void) => { if (typeof ack === 'function') ack(); });
  socket.onAny((event: string, payload: unknown) => handlers.get(event)?.forEach((fn) => fn(payload)));
  // 'connect' fires on the first connection and on every reconnect: screens use it to fetch what they missed.
  socket.on('connect', () => handlers.get('connect')?.forEach((fn) => fn(undefined)));
}

/** True while the realtime connection is up. */
export const isRealtimeConnected = () => !!socket?.connected;

/**
 * Sends an event and waits for the server's reply over the open socket. Rejects when not connected or when the
 * server doesn't answer within `timeoutMs`.
 */
export async function emitWithAck<T>(event: string, payload: unknown, timeoutMs = 10_000): Promise<T> {
  if (!socket?.connected) throw new Error('offline');
  return socket.timeout(timeoutMs).emitWithAck(event, payload) as Promise<T>;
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
