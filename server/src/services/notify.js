import { pool } from '../db.js';
import { emitToUser } from '../realtime.js';

/** Stores a notification/alert and pushes it live to the user's connected devices. Never throws into the caller. */
export async function notify(userId, kind, title, body = null) {
  try {
    const { rows } = await pool.query(
      'INSERT INTO notifications (user_id, kind, title, body) VALUES ($1,$2,$3,$4) RETURNING id, kind, title, body, created_at',
      [userId, kind, title, body],
    );
    const r = rows[0];
    emitToUser(userId, 'notification', { id: String(r.id), kind: r.kind, title: r.title, body: r.body, at: r.created_at, read: false });
  } catch (e) {
    console.error('notify failed', e.message);
  }
}
