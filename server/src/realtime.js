import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { pool } from './db.js';

let io = null;
const room = (userId) => `user:${userId}`;
const connectionHandlers = [];

/** Lets features (e.g. calls) add their own socket event handlers to every authenticated connection. */
export const onSocketConnection = (fn) => { connectionHandlers.push(fn); };

/** Attaches socket.io to the HTTP server. Clients authenticate with their JWT and join a private per-user room. */
export function initRealtime(httpServer) {
  io = new Server(httpServer, { cors: config.corsOrigins.length ? { origin: config.corsOrigins } : undefined });
  io.use(async (socket, next) => {
    try {
      const payload = jwt.verify(String(socket.handshake.auth?.token || ''), config.jwtSecret, { algorithms: ['HS256'] });
      const { rows } = await pool.query('SELECT id FROM users WHERE id = $1 AND is_active = TRUE', [payload.sub]);
      if (!rows[0]) throw new Error('inactive');
      socket.data.userId = String(rows[0].id);
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });
  io.on('connection', (socket) => {
    socket.join(room(socket.data.userId));
    connectionHandlers.forEach((fn) => fn(socket));
  });
  return io;
}

/** True when the user has at least one app connected right now (so they can be rung). */
export const isUserOnline = async (userId) => !!io && (await io.in(room(userId)).fetchSockets()).length > 0;

export const emitToUser = (userId, event, payload) => { io?.to(room(userId)).emit(event, payload); };
export const closeRealtime = () => new Promise((r) => (io ? io.close(() => r()) : r()));
