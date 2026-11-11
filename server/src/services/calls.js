import crypto from 'node:crypto';
import { pool } from '../db.js';
import { config } from '../config.js';
import { emitToUser, isUserOnline, onSocketConnection } from '../realtime.js';
import { notify } from './notify.js';

/**
 * In-app WebRTC calls between a caller and a vehicle owner. The server never carries audio: it rings the owner,
 * relays the WebRTC handshake (offer/answer/ICE) between the two apps over socket.io, and keeps the books
 * (call limit, call history, missed-call alerts). Phone numbers are never involved.
 *
 * Session lifecycle: ringing -> active (owner accepted) -> ended. Sessions live in memory, so a server restart
 * drops calls in progress (single-instance deployment; move this to Redis before running several instances).
 */
const sessions = new Map(); // callId -> session
const busy = new Map(); // userId -> callId

export const iceServers = () => {
  const list = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  // A TURN relay is needed when both phones sit behind strict NATs (common on mobile data).
  if (config.turn.url) list.push({ urls: config.turn.url.split(',').map((u) => u.trim()), username: config.turn.username, credential: config.turn.credential });
  return list;
};

export const isBusy = (userId) => busy.has(String(userId));
export { isUserOnline };

/** Writes the call to both people's history (and gives the caller their call back if nobody talked). */
export async function recordCall({ callerId, ownerId, vehicleId, callerLabel, ownerLabel }, answered, refund) {
  const status = answered ? 'answered' : 'missed';
  await pool.query(
    `INSERT INTO call_logs (user_id, vehicle_id, caller_label, direction, status) VALUES
     ($1, $3, $4, 'outgoing', $6), ($2, $3, $5, 'incoming', $6)`,
    [callerId, ownerId, vehicleId, ownerLabel, callerLabel, status],
  );
  if (refund) await pool.query('UPDATE call_limits SET used = GREATEST(used - 1, 0), updated_at = now() WHERE user_id = $1', [callerId]);
}

/** Starts ringing the owner's devices. The caller has already been charged one call. */
export function ring({ callerId, ownerId, vehicleId, registration, callerLabel, ownerLabel }) {
  const s = { id: crypto.randomUUID(), callerId: String(callerId), ownerId: String(ownerId), vehicleId, registration, callerLabel, ownerLabel, state: 'ringing' };
  sessions.set(s.id, s);
  busy.set(s.callerId, s.id);
  busy.set(s.ownerId, s.id);
  s.timer = setTimeout(() => void end(s.id, 'no-answer'), config.callRingSeconds * 1000);
  emitToUser(s.ownerId, 'call:incoming', { callId: s.id, registration, callerLabel, iceServers: iceServers() });
  return s;
}

/**
 * Ends a call once. Reasons: no-answer (ring timeout), declined, cancelled (caller gave up while ringing),
 * hangup (after talking), disconnected (a phone dropped off). Only answered calls use up the caller's allowance.
 */
async function end(callId, reason) {
  const s = sessions.get(callId);
  if (!s) return;
  sessions.delete(callId);
  clearTimeout(s.timer);
  busy.delete(s.callerId);
  busy.delete(s.ownerId);
  const answered = s.state === 'active';
  try {
    await recordCall(s, answered, !answered);
    if (!answered && reason !== 'declined') {
      await notify(s.ownerId, 'alert', `Missed call about ${s.registration}`, 'Someone tried to reach you through Carping about your vehicle.');
    }
  } catch (e) {
    console.error('Recording call failed:', e.message);
  }
  const payload = { callId, reason, durationSec: answered ? Math.round((Date.now() - s.startedAt) / 1000) : 0 };
  emitToUser(s.callerId, 'call:ended', payload);
  emitToUser(s.ownerId, 'call:ended', payload);
}

const MAX_SIGNAL_BYTES = 20_000;

onSocketConnection((socket) => {
  const me = socket.data.userId;
  const mine = (callId) => {
    const s = sessions.get(String(callId ?? ''));
    return s && (s.callerId === me || s.ownerId === me) ? s : null;
  };

  // Owner picks up on one of their devices; the others stop ringing (they see acceptedBy !== their socket).
  socket.on('call:accept', ({ callId } = {}) => {
    const s = mine(callId);
    if (!s || s.ownerId !== me || s.state !== 'ringing') return;
    s.state = 'active';
    s.startedAt = Date.now();
    clearTimeout(s.timer);
    const payload = { callId: s.id, acceptedBy: socket.id };
    emitToUser(s.callerId, 'call:accepted', payload);
    emitToUser(s.ownerId, 'call:accepted', payload);
  });

  socket.on('call:decline', ({ callId } = {}) => {
    const s = mine(callId);
    if (s && s.ownerId === me && s.state === 'ringing') void end(s.id, 'declined');
  });

  socket.on('call:hangup', ({ callId } = {}) => {
    const s = mine(callId);
    if (!s) return;
    void end(s.id, s.state === 'active' ? 'hangup' : s.callerId === me ? 'cancelled' : 'declined');
  });

  // WebRTC handshake relay: forwarded as-is to the other person on an active call.
  socket.on('call:signal', ({ callId, data } = {}) => {
    const s = mine(callId);
    if (!s || s.state !== 'active' || data == null) return;
    if (JSON.stringify(data).length > MAX_SIGNAL_BYTES) return;
    emitToUser(s.callerId === me ? s.ownerId : s.callerId, 'call:signal', { callId: s.id, data });
  });

  // If someone's last connected device drops, their call ends.
  socket.on('disconnect', async () => {
    const callId = busy.get(me);
    if (!callId) return;
    if (await isUserOnline(me)) return;
    void end(callId, 'disconnected');
  });
});
