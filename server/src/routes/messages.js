import express, { Router } from 'express';
import { deleteChatImage, saveChatImage, sniffImage, MAX_BYTES } from '../services/avatar.js';
import rateLimit from 'express-rate-limit';
import { config } from '../config.js';
import { ApiError } from '../utils/errors.js';
import { maskName } from './vehicles.js';
import { emitToUser, emitToUserWithAck, isUserOnline, onSocketConnection } from '../realtime.js';
import { notify } from '../services/notify.js';
import { pool } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { assertClean } from '../services/moderation.js';

/**
 * Private chat with a vehicle's owner. Each side only ever sees the other's masked name and the vehicle number;
 * mobile numbers are never read here. A thread is one person + one vehicle; messages arrive live over socket.io.
 */
const router = Router();
router.use(requireAuth);

const ID = /^\d{1,18}$/;
const PAGE = 50;

// Conversation row (joined with both users' names) as seen by `me`.
const toConversation = (r, me) => {
  const owner = String(r.owner_id) === String(me);
  return {
    id: String(r.id),
    vehicle: { id: r.vehicle_id ? String(r.vehicle_id) : null, registrationNumber: r.registration },
    role: owner ? 'owner' : 'starter',
    peerLabel: owner ? maskName(r.starter_name) ?? 'A Carping user' : maskName(r.owner_name) ?? 'Vehicle owner',
    lastMessage: r.last_body == null ? null : { body: r.last_body || (r.last_image ? '📷 Photo' : ''), fromMe: String(r.last_sender) === String(me), at: r.last_at },
    unread: Number(r.unread ?? 0),
  };
};
// `at` is the server's time (ISO, UTC); the app shows it in the viewer's local time. clientId goes back to the sender
// only, so their app can swap its "sending" copy for this one.
const toMessage = (m, me) => {
  const fromMe = String(m.sender_id) === String(me);
  return {
    id: String(m.id), body: m.body, image: m.image_path ?? null, fromMe, at: m.created_at,
    delivered: !!(m.delivered_at || m.read_at), read: !!m.read_at,
    ...(fromMe && m.client_id ? { clientId: m.client_id } : {}),
  };
};
const CLIENT_ID = /^[A-Za-z0-9-]{8,64}$/;
const parseClientId = (v) => (typeof v === 'string' && CLIENT_ID.test(v) ? v : null);

const CONVERSATION_SQL = `
  SELECT c.*, o.name AS owner_name, st.name AS starter_name,
         lm.body AS last_body, lm.image_path AS last_image, lm.sender_id AS last_sender, lm.created_at AS last_at,
         (SELECT count(*) FROM messages m WHERE m.conversation_id = c.id AND m.sender_id <> $1 AND m.read_at IS NULL) AS unread
  FROM conversations c
  JOIN users o ON o.id = c.owner_id
  JOIN users st ON st.id = c.starter_id
  LEFT JOIN LATERAL (SELECT body, image_path, sender_id, created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) lm ON TRUE`;

/** Loads a conversation the user takes part in; anyone else gets a 404 (no hint that it exists). */
async function participantConversation(id, me) {
  if (!ID.test(String(id))) throw new ApiError(404, 'Conversation not found');
  const { rows } = await pool.query(`${CONVERSATION_SQL} WHERE c.id = $2 AND (c.owner_id = $1 OR c.starter_id = $1)`, [me, id]);
  if (!rows[0]) throw new ApiError(404, 'Conversation not found');
  return rows[0];
}

/** Marks the other side's messages read and tells them (blue ticks). */
async function markRead(c, me) {
  const { rowCount } = await pool.query(
    `UPDATE messages SET read_at = now(), delivered_at = COALESCE(delivered_at, now())
     WHERE conversation_id = $1 AND sender_id <> $2 AND read_at IS NULL`, [c.id, me]);
  if (rowCount) {
    const other = String(c.owner_id) === String(me) ? c.starter_id : c.owner_id;
    emitToUser(other, 'message:read', { conversationId: String(c.id) });
    emitToUser(me, 'message:unread', { conversationId: String(c.id), unread: 0 });
  }
}

// Inbox: threads that have at least one message, most recent first.
router.get('/', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `${CONVERSATION_SQL} WHERE (c.owner_id = $1 OR c.starter_id = $1) AND lm.body IS NOT NULL ORDER BY c.last_message_at DESC, c.id DESC LIMIT 100`,
      [req.user.id],
    );
    res.json({ conversations: rows.map((r) => toConversation(r, req.user.id)) });
  } catch (e) { next(e); }
});

router.get('/unread', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT count(*) AS n FROM messages m JOIN conversations c ON c.id = m.conversation_id
       WHERE (c.owner_id = $1 OR c.starter_id = $1) AND m.sender_id <> $1 AND m.read_at IS NULL`,
      [req.user.id],
    );
    res.json({ count: Number(rows[0].n) });
  } catch (e) { next(e); }
});

// Opens (or reuses) the thread with a vehicle's owner.
router.post('/', async (req, res, next) => {
  try {
    const vehicleId = String(req.body?.vehicleId ?? '');
    if (!ID.test(vehicleId)) throw new ApiError(400, 'Please choose a vehicle to message about');
    const { rows: vs } = await pool.query(
      'SELECT v.id, v.registration_number, v.user_id FROM vehicles v JOIN users u ON u.id = v.user_id WHERE v.id = $1 AND u.is_active = TRUE',
      [vehicleId],
    );
    const v = vs[0];
    if (!v) throw new ApiError(404, "This vehicle's owner can't be reached on Carping");
    if (String(v.user_id) === String(req.user.id)) throw new ApiError(400, 'This is your own vehicle');
    const { rows } = await pool.query(
      `INSERT INTO conversations (vehicle_id, registration, owner_id, starter_id) VALUES ($1, $2, $3, $4)
       ON CONFLICT (vehicle_id, starter_id) DO UPDATE SET registration = EXCLUDED.registration
       RETURNING id`,
      [v.id, v.registration_number, v.user_id, req.user.id],
    );
    const c = await participantConversation(rows[0].id, req.user.id);
    res.json({ success: true, conversation: toConversation(c, req.user.id) });
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const c = await participantConversation(req.params.id, req.user.id);
    res.json({ conversation: toConversation(c, req.user.id) });
  } catch (e) { next(e); }
});

// Newest page of messages (or the page before `before`), returned oldest first. Opening the thread reads it.
router.get('/:id/messages', async (req, res, next) => {
  try {
    const c = await participantConversation(req.params.id, req.user.id);
    const before = ID.test(String(req.query.before ?? '')) ? String(req.query.before) : null;
    const { rows } = await pool.query(
      `SELECT * FROM messages WHERE conversation_id = $1 ${before ? 'AND id < $3' : ''} ORDER BY id DESC LIMIT $2`,
      before ? [c.id, PAGE + 1, before] : [c.id, PAGE + 1],
    );
    const hasMore = rows.length > PAGE;
    await markRead(c, req.user.id);
    res.json({ messages: rows.slice(0, PAGE).reverse().map((m) => toMessage(m, req.user.id)), hasMore });
  } catch (e) { next(e); }
});

router.post('/:id/read', async (req, res, next) => {
  try {
    await markRead(await participantConversation(req.params.id, req.user.id), req.user.id);
    res.json({ success: true });
  } catch (e) { next(e); }
});

const sendLimiter = rateLimit({
  windowMs: 60_000,
  limit: config.ipLimits.messages,
  keyGenerator: (req) => `u${req.user.id}`,
  validate: { keyGeneratorIpFallback: false },
  handler: (_req, res) => res.status(429).json({ success: false, message: 'You are sending messages too quickly. Please wait a moment' }),
});

/** Tells a sender that some of their messages reached the other person's app (double tick). */
const emitDelivered = (senderId, conversationId, ids) =>
  emitToUser(senderId, 'message:delivered', { conversationId: String(conversationId), ids: ids.map(String) });

/**
 * Stores a message (text and/or photo), pushes it live to both sides and leaves a notification if the other is away.
 * The same clientId sent twice (retry / reconnect) returns the first copy and is not delivered again.
 */
async function deliver(c, me, body, imagePath, clientId = null) {
  const other = String(c.owner_id) === String(me) ? c.starter_id : c.owner_id;
  const { rows } = await pool.query(
    `INSERT INTO messages (conversation_id, sender_id, body, image_path, client_id) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (sender_id, client_id) WHERE client_id IS NOT NULL DO NOTHING RETURNING *`,
    [c.id, me, body, imagePath, clientId]);
  if (!rows[0]) {
    const { rows: dup } = await pool.query('SELECT * FROM messages WHERE sender_id = $1 AND client_id = $2', [me, clientId]);
    if (String(dup[0].conversation_id) !== String(c.id)) throw new ApiError(409, 'Please try sending again');
    return toMessage(dup[0], me);
  }
  await pool.query('UPDATE conversations SET last_message_at = now() WHERE id = $1', [c.id]);
  const m = rows[0];
  const conversationId = String(c.id);

  // Live to both sides (the sender's other devices too); each gets fromMe from their own point of view.
  emitToUser(me, 'message:new', { conversationId, message: toMessage(m, me) });
  // The recipient's app acknowledges on arrival: that is the "delivered" receipt. Not awaited, so the sender's
  // reply doesn't wait on the other phone.
  void emitToUserWithAck(other, 'message:new', { conversationId, message: toMessage(m, other) }).then(async (acks) => {
    if (!acks.length) return;
    const { rowCount } = await pool.query('UPDATE messages SET delivered_at = now() WHERE id = $1 AND delivered_at IS NULL', [m.id]);
    if (rowCount) emitDelivered(me, conversationId, [m.id]);
  }).catch(() => {});

  // App closed: leave one notification per unread streak so a chatty sender can't flood the bell.
  // Done after replying, so the sender's tick doesn't wait on it.
  void (async () => {
    if (await isUserOnline(other)) return;
    const { rows: un } = await pool.query(
      'SELECT count(*) AS n FROM messages WHERE conversation_id = $1 AND sender_id = $2 AND read_at IS NULL', [c.id, me]);
    if (Number(un[0].n) === 1) {
      const from = String(c.owner_id) === String(me) ? 'The vehicle owner' : 'Someone';
      await notify(other, 'notification', `New message about ${c.registration}`, `${from} sent you ${imagePath ? 'a photo' : 'a message'} on Carping.`);
    }
  })().catch(() => {});
  return toMessage(m, me);
}

router.post('/:id/messages', sendLimiter, async (req, res, next) => {
  try {
    const body = parseBody(req.body?.body);
    const c = await participantConversation(req.params.id, req.user.id);
    res.json({ success: true, message: await deliver(c, req.user.id, body, null, parseClientId(req.body?.clientId)) });
  } catch (e) { next(e); }
});

// A photo: raw image bytes in the body (type checked from the bytes), max 5 MB.
router.put('/:id/images', sendLimiter, express.raw({ type: () => true, limit: MAX_BYTES }), async (req, res, next) => {
  try {
    const c = await participantConversation(req.params.id, req.user.id);
    const buf = req.body;
    if (!Buffer.isBuffer(buf) || buf.length === 0) throw new ApiError(400, 'Please choose a photo');
    const ext = sniffImage(buf);
    if (!ext) throw new ApiError(400, 'Only JPG, PNG or WebP photos can be sent');
    const path = await saveChatImage(buf, ext);
    const message = await deliver(c, req.user.id, '', path, parseClientId(req.query.clientId));
    if (message.image !== path) await deleteChatImage(path); // a retry of a photo that already arrived
    res.json({ success: true, message });
  } catch (e) {
    if (e.type === 'entity.too.large') return next(new ApiError(413, 'Photo is too large (max 5 MB)'));
    next(e);
  }
});

const parseBody = (raw) => {
  const body = typeof raw === 'string' ? raw.replace(/\r\n/g, '\n').trim() : '';
  if (!body) throw new ApiError(400, 'Please type a message');
  if (body.length > 1000) throw new ApiError(400, 'Messages can be up to 1000 characters');
  assertClean(body, 'Your message');
  return body;
};

// Same per-user limit as the HTTP send route, for messages sent over the socket.
const socketSends = new Map(); // userId -> timestamps in the last minute
function allowSocketSend(userId) {
  const now = Date.now();
  const recent = (socketSends.get(userId) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= config.ipLimits.messages) { socketSends.set(userId, recent); return false; }
  recent.push(now);
  socketSends.set(userId, recent);
  return true;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of socketSends) if (!v.some((t) => now - t < 60_000)) socketSends.delete(k);
}, 60_000).unref();

/**
 * Chat over the socket: sending is one round trip on the open connection (no new HTTP request), the reply is the
 * stored message. Connecting also counts as "delivered" for everything waiting for this user, since the app
 * syncs its open chats on (re)connect.
 */
onSocketConnection((socket) => {
  const me = socket.data.userId;

  void (async () => {
    const { rows } = await pool.query(
      `UPDATE messages m SET delivered_at = now() FROM conversations c
       WHERE m.conversation_id = c.id AND m.delivered_at IS NULL AND m.sender_id <> $1 AND (c.owner_id = $1 OR c.starter_id = $1)
       RETURNING m.id, m.conversation_id, m.sender_id`, [me]);
    const groups = new Map();
    for (const r of rows) {
      const k = `${r.sender_id}:${r.conversation_id}`;
      if (!groups.has(k)) groups.set(k, { sender: r.sender_id, conversation: r.conversation_id, ids: [] });
      groups.get(k).ids.push(r.id);
    }
    for (const g of groups.values()) emitDelivered(g.sender, g.conversation, g.ids);
  })().catch(() => {});

  socket.on('message:send', async (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      if (!allowSocketSend(me)) throw new ApiError(429, 'You are sending messages too quickly. Please wait a moment');
      const body = parseBody(payload?.body);
      const c = await participantConversation(payload?.conversationId, me);
      reply({ ok: true, message: await deliver(c, me, body, null, parseClientId(payload?.clientId)) });
    } catch (e) {
      reply({ ok: false, status: e instanceof ApiError ? e.status : 500, message: e instanceof ApiError ? e.message : 'Message not sent. Please try again', ...(e instanceof ApiError ? e.extra : {}) });
    }
  });

  socket.on('message:read', async (payload) => {
    try { await markRead(await participantConversation(payload?.conversationId, me), me); } catch { /* not theirs / gone */ }
  });
});

export default router;
