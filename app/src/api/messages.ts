import { api, uploadImage } from './client';

/** One private thread between a vehicle's owner and someone contacting them. Names are masked; numbers never appear. */
export type Conversation = {
  id: string;
  vehicle: { id: string | null; registrationNumber: string };
  role: 'owner' | 'starter';
  peerLabel: string;
  lastMessage: { body: string; fromMe: boolean; at: string } | null;
  unread: number;
};
/** `image` is a server path (/uploads/chat/…) for a photo; such messages usually have an empty body. */
export type ChatMessage = { id: string; body: string; image?: string | null; fromMe: boolean; at: string; read: boolean };

const get = <T,>(path: string) => api<T>(path, { method: 'GET', auth: true });
const id = (v: string) => encodeURIComponent(v);

export const startConversation = (vehicleId: string) =>
  api<{ conversation: Conversation }>('/api/messages', { body: { vehicleId }, auth: true }).then((r) => r.conversation);
export const getConversations = () => get<{ conversations: Conversation[] }>('/api/messages').then((r) => r.conversations);
export const getConversation = (cid: string) => get<{ conversation: Conversation }>(`/api/messages/${id(cid)}`).then((r) => r.conversation);
export const getMessages = (cid: string, before?: string) =>
  get<{ messages: ChatMessage[]; hasMore: boolean }>(`/api/messages/${id(cid)}/messages${before ? `?before=${id(before)}` : ''}`);
export const sendMessage = (cid: string, body: string) =>
  api<{ message: ChatMessage }>(`/api/messages/${id(cid)}/messages`, { body: { body }, auth: true }).then((r) => r.message);
export const sendImage = (cid: string, uri: string) =>
  (uploadImage(`/api/messages/${id(cid)}/images`, uri) as Promise<{ message: ChatMessage }>).then((r) => r.message);
export const markConversationRead = (cid: string) => api(`/api/messages/${id(cid)}/read`, { body: {}, auth: true });
export const getUnreadMessages = () => get<{ count: number }>('/api/messages/unread').then((r) => r.count);

/** Realtime payloads (socket.io). */
export type MessageNewEvent = { conversationId: string; message: ChatMessage };
export type MessageReadEvent = { conversationId: string };
