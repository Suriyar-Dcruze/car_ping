import { api, ApiError, uploadImage } from './client';
import { emitEvent, emitWithAck, isRealtimeConnected } from './socket';

/** One private thread between a vehicle's owner and someone contacting them. Names are masked; numbers never appear. */
export type Conversation = {
  id: string;
  vehicle: { id: string | null; registrationNumber: string };
  role: 'owner' | 'starter';
  peerLabel: string;
  lastMessage: { body: string; fromMe: boolean; at: string } | null;
  unread: number;
};
/**
 * `image` is a server path (/uploads/chat/…) for a photo; such messages usually have an empty body. `at` is the
 * server's time. `delivered` = reached the other person's app, `read` = they opened the chat. `clientId` comes back
 * on your own messages so the app can match them to what it showed while sending.
 */
export type ChatMessage = {
  id: string; body: string; image?: string | null; fromMe: boolean; at: string; delivered?: boolean; read: boolean; clientId?: string;
};

/** A random id for a message being sent; the server uses it to ignore a repeat of the same send. */
export const newClientId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

const get = <T,>(path: string) => api<T>(path, { method: 'GET', auth: true });
const id = (v: string) => encodeURIComponent(v);

export const startConversation = (vehicleId: string) =>
  api<{ conversation: Conversation }>('/api/messages', { body: { vehicleId }, auth: true }).then((r) => r.conversation);
export const getConversations = () => get<{ conversations: Conversation[] }>('/api/messages').then((r) => r.conversations);
export const getConversation = (cid: string) => get<{ conversation: Conversation }>(`/api/messages/${id(cid)}`).then((r) => r.conversation);
export const getMessages = (cid: string, before?: string) =>
  get<{ messages: ChatMessage[]; hasMore: boolean }>(`/api/messages/${id(cid)}/messages${before ? `?before=${id(before)}` : ''}`);
type SendAck = { ok: true; message: ChatMessage } | { ok: false; status: number; message: string; code?: string };

/** The server refused the text because it uses an abusive word (nothing was sent or saved). */
export const isBlockedWords = (e: unknown) => e instanceof ApiError && e.data?.code === 'BLOCKED_WORDS';

/**
 * Sends over the open socket (one round trip, no new request); falls back to HTTP when the socket is down.
 * Both paths carry the same clientId, so a send that is retried is still stored only once.
 */
export async function sendMessage(cid: string, body: string, clientId: string): Promise<ChatMessage> {
  if (isRealtimeConnected()) {
    let ack: SendAck | null = null;
    try { ack = await emitWithAck<SendAck>('message:send', { conversationId: cid, body, clientId }); } catch { /* timeout: try HTTP */ }
    if (ack?.ok) return ack.message;
    if (ack && !ack.ok) throw new ApiError(ack.status, ack.message, { code: ack.code });
  }
  return api<{ message: ChatMessage }>(`/api/messages/${id(cid)}/messages`, { body: { body, clientId }, auth: true }).then((r) => r.message);
}
export const sendImage = (cid: string, uri: string, clientId: string, mimeType?: string | null) =>
  (uploadImage(`/api/messages/${id(cid)}/images?clientId=${id(clientId)}`, uri, mimeType) as Promise<{ message: ChatMessage }>).then((r) => r.message);
export const markConversationRead = (cid: string) => {
  if (isRealtimeConnected()) { emitEvent('message:read', { conversationId: cid }); return Promise.resolve(); }
  return api(`/api/messages/${id(cid)}/read`, { body: {}, auth: true });
};
export const getUnreadMessages = () => get<{ count: number }>('/api/messages/unread').then((r) => r.count);

/** Realtime payloads (socket.io). */
export type MessageNewEvent = { conversationId: string; message: ChatMessage };
export type MessageReadEvent = { conversationId: string };
export type MessageDeliveredEvent = { conversationId: string; ids: string[] };
