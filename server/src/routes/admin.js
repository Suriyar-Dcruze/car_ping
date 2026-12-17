import { Router } from 'express';
import { pool } from '../db.js';
import { requireAdmin } from '../middleware/auth.js';
import { ApiError } from '../utils/errors.js';
import { deleteAvatar, deleteChatImage } from '../services/avatar.js';

const router = Router();
router.use(requireAdmin);

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const RANGES = new Set([7, 30, 90]);

/** One row per day in the range (oldest first), with a count from `table.column`. Table/column are fixed constants. */
async function daily(days, table, column, where = 'TRUE') {
  const { rows } = await pool.query(
    `SELECT to_char(d, 'YYYY-MM-DD') AS day, COUNT(t.${column})::int AS n
       FROM (SELECT generate_series(current_date - ($1::int - 1), current_date, interval '1 day')::date AS d) days
       LEFT JOIN ${table} t ON t.${column} >= d AND t.${column} < d + 1 AND ${where}
      GROUP BY d ORDER BY d`,
    [days],
  );
  return rows;
}

router.get('/stats', wrap(async (req, res) => {
  const days = RANGES.has(Number(req.query.days)) ? Number(req.query.days) : 30;
  const [{ rows: [totals] }, signups, messages, calls, activations, { rows: cities }] = await Promise.all([
    pool.query(
      `SELECT
         (SELECT COUNT(*) FROM users)::int                                            AS users,
         (SELECT COUNT(*) FROM users WHERE name IS NOT NULL)::int                     AS profiles,
         (SELECT COUNT(*) FROM users WHERE NOT is_active)::int                        AS blocked,
         (SELECT COUNT(*) FROM users WHERE created_at >= current_date - ($1::int - 1))::int AS new_users,
         (SELECT COUNT(*) FROM users WHERE last_login_at >= now() - interval '7 days')::int AS active_7d,
         (SELECT COUNT(*) FROM vehicles)::int                                         AS vehicles,
         (SELECT COUNT(*) FROM etags WHERE status = 'active')::int                    AS etags_active,
         (SELECT COUNT(*) FROM etags WHERE status <> 'active')::int                   AS etags_inactive,
         (SELECT COUNT(*) FROM conversations)::int                                    AS conversations,
         (SELECT COUNT(*) FROM messages)::int                                         AS messages,
         (SELECT COUNT(*) FROM call_logs WHERE direction = 'outgoing')::int           AS calls,
         (SELECT COUNT(*) FROM call_logs WHERE direction = 'outgoing' AND status = 'answered')::int AS calls_answered`,
      [days],
    ),
    daily(days, 'users', 'created_at'),
    daily(days, 'messages', 'created_at'),
    daily(days, 'call_logs', 'created_at', "t.direction = 'outgoing'"),
    daily(days, 'etags', 'assigned_at', "t.status = 'active'"),
    pool.query(
      `SELECT COALESCE(NULLIF(trim(city), ''), 'Not set') AS city, COUNT(*)::int AS n
         FROM users GROUP BY 1 ORDER BY n DESC, city LIMIT 8`,
    ),
  ]);
  res.json({ success: true, days, totals, series: { signups, messages, calls, activations }, cities });
}));

router.get('/users', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 80);
  const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
  const limit = 25;
  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const filter = `WHERE ($1::text IS NULL OR u.name ILIKE $1 OR u.email ILIKE $1 OR u.mobile_number ILIKE $1 OR u.city ILIKE $1
      OR EXISTS (SELECT 1 FROM vehicles v WHERE v.user_id = u.id AND v.registration_number ILIKE $1))`;
  const params = [q ? like : null];
  const [{ rows }, { rows: [{ total }] }] = await Promise.all([
    pool.query(
      `SELECT u.id, u.name, u.email, u.country_code, u.mobile_number, u.city, u.state, u.avatar_path,
              u.is_active, u.created_at, u.last_login_at,
              (SELECT COUNT(*) FROM vehicles v WHERE v.user_id = u.id)::int AS vehicles,
              (SELECT COUNT(*) FROM etags e WHERE e.user_id = u.id AND e.status = 'active')::int AS etags
         FROM users u ${filter}
        ORDER BY u.created_at DESC, u.id DESC
        LIMIT ${limit} OFFSET $2`,
      [...params, (page - 1) * limit],
    ),
    pool.query(`SELECT COUNT(*)::int AS total FROM users u ${filter}`, params),
  ]);
  res.json({ success: true, page, limit, total, users: rows.map(toRow) });
}));

const toRow = (u) => ({
  id: Number(u.id),
  name: u.name,
  email: u.email,
  mobile: u.mobile_number ? `${u.country_code || ''} ${u.mobile_number}`.trim() : null,
  city: u.city,
  state: u.state,
  avatarUrl: u.avatar_path ?? null,
  isActive: u.is_active,
  createdAt: u.created_at,
  lastLoginAt: u.last_login_at,
  vehicles: u.vehicles,
  etags: u.etags,
});

router.get('/users/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) throw new ApiError(400, 'Invalid user id');
  const { rows: [u] } = await pool.query(
    `SELECT u.*,
            (SELECT COUNT(*) FROM vehicles v WHERE v.user_id = u.id)::int AS vehicles,
            (SELECT COUNT(*) FROM etags e WHERE e.user_id = u.id AND e.status = 'active')::int AS etags
       FROM users u WHERE u.id = $1`,
    [id],
  );
  if (!u) throw new ApiError(404, 'User not found');

  const [{ rows: vehicles }, { rows: [usage] }, { rows: recentCalls }] = await Promise.all([
    pool.query(
      `SELECT v.id, v.registration_number, v.make, v.model, v.created_at,
              COALESCE(json_agg(json_build_object('code', e.code, 'status', e.status, 'assignedAt', e.assigned_at)
                       ORDER BY e.assigned_at) FILTER (WHERE e.id IS NOT NULL), '[]') AS etags
         FROM vehicles v LEFT JOIN etags e ON e.vehicle_id = v.id
        WHERE v.user_id = $1 GROUP BY v.id ORDER BY v.created_at`,
      [id],
    ),
    pool.query(
      `SELECT
         (SELECT COUNT(*) FROM call_logs WHERE user_id = $1 AND direction = 'outgoing')::int AS calls_made,
         (SELECT COUNT(*) FROM call_logs WHERE user_id = $1 AND direction = 'incoming')::int AS calls_received,
         (SELECT COUNT(*) FROM call_logs WHERE user_id = $1 AND status = 'missed')::int        AS calls_missed,
         (SELECT COUNT(*) FROM messages WHERE sender_id = $1)::int                            AS messages_sent,
         (SELECT COUNT(*) FROM conversations WHERE owner_id = $1 OR starter_id = $1)::int     AS conversations,
         (SELECT used FROM call_limits WHERE user_id = $1)                                    AS call_used,
         (SELECT limit_total FROM call_limits WHERE user_id = $1)                             AS call_limit`,
      [id],
    ),
    pool.query(
      `SELECT c.direction, c.status, c.created_at, v.registration_number
         FROM call_logs c LEFT JOIN vehicles v ON v.id = c.vehicle_id
        WHERE c.user_id = $1 ORDER BY c.created_at DESC LIMIT 10`,
      [id],
    ),
  ]);

  res.json({
    success: true,
    user: { ...toRow(u), pincode: u.pincode, address: u.address, isVerified: u.is_verified },
    vehicles: vehicles.map((v) => ({
      id: Number(v.id), registration: v.registration_number, make: v.make, model: v.model, createdAt: v.created_at, etags: v.etags,
    })),
    usage,
    recentCalls: recentCalls.map((c) => ({ direction: c.direction, status: c.status, at: c.created_at, registration: c.registration_number })),
  });
}));

/** Block or unblock an account. Blocked users are signed out on their next request and can't sign in. */
router.patch('/users/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) throw new ApiError(400, 'Invalid user id');
  if (typeof req.body?.isActive !== 'boolean') throw new ApiError(400, 'isActive must be true or false');
  if (String(id) === String(req.user.id)) throw new ApiError(400, 'You cannot block your own account');
  const { rowCount } = await pool.query('UPDATE users SET is_active = $1, updated_at = now() WHERE id = $2', [req.body.isActive, id]);
  if (!rowCount) throw new ApiError(404, 'User not found');
  res.json({ success: true, isActive: req.body.isActive });
}));

/**
 * Permanently removes an account and everything tied to it: vehicles, chats (both sides), calls, notifications, codes.
 * Their QR stickers are released (back to "not activated") so they can be activated again.
 */
router.delete('/users/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) throw new ApiError(400, 'Invalid user id');
  if (String(id) === String(req.user.id)) throw new ApiError(400, 'You cannot remove your own account');
  const client = await pool.connect();
  let avatar, images;
  try {
    await client.query('BEGIN');
    const { rows: [u] } = await client.query('SELECT avatar_path FROM users WHERE id = $1 FOR UPDATE', [id]);
    if (!u) throw new ApiError(404, 'User not found');
    avatar = u.avatar_path;
    ({ rows: images } = await client.query(
      `SELECT m.image_path FROM messages m JOIN conversations c ON c.id = m.conversation_id
        WHERE (c.owner_id = $1 OR c.starter_id = $1) AND m.image_path IS NOT NULL`,
      [id],
    ));
    await client.query(
      `UPDATE etags SET status = 'inactive', user_id = NULL, vehicle_id = NULL, assigned_at = NULL
        WHERE user_id = $1 OR vehicle_id IN (SELECT id FROM vehicles WHERE user_id = $1)`,
      [id],
    );
    await client.query('DELETE FROM users WHERE id = $1', [id]); // cascades to vehicles, chats, calls, notifications
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
  await deleteAvatar(avatar);
  await Promise.all(images.map((m) => deleteChatImage(m.image_path)));
  res.json({ success: true });
}));

export default router;
