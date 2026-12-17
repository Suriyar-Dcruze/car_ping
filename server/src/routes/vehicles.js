import { notify } from '../services/notify.js';
import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { pool } from '../db.js';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { ApiError } from '../utils/errors.js';
import { normalizeVehicleNumber, isValidVehicleNumber } from '../utils/vehicle.js';
import { assertClean } from '../services/moderation.js';

const router = Router();
router.use(requireAuth);

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

// Prevents scraping of the vehicle registry (per authenticated user).
const searchLimiter = rateLimit({
  windowMs: 60_000,
  limit: config.ipLimits.search,
  keyGenerator: (req) => `u${req.user.id}`,
  validate: { keyGeneratorIpFallback: false },
  handler: (_req, res) => res.status(429).json({ success: false, message: 'Too many searches. Please try again shortly' }),
});

export const maskName = (name) =>
  name ? name.split(/\s+/).map((p) => p[0] + '*'.repeat(Math.min(p.length - 1, 4))).join(' ') : null;

const toDto = (v) => ({
  id: String(v.id),
  registrationNumber: v.registration_number,
  make: v.make,
  model: v.model,
  imageUrl: v.image_url ?? null,
});

/**
 * Privacy policy lives here: results never include the owner's mobile number.
 * Tighten/loosen what a searcher sees by editing `publicView` only.
 */
export const publicView = (v) => ({ ...toDto(v), ownerName: maskName(v.owner_name) });

router.get('/search', searchLimiter, wrap(async (req, res) => {
  const n = normalizeVehicleNumber(req.query.vehicleNumber);
  if (!isValidVehicleNumber(n)) throw new ApiError(400, 'Please enter a valid vehicle registration number');
  const { rows } = await pool.query(
    `SELECT v.*, u.name AS owner_name FROM vehicles v JOIN users u ON u.id = v.user_id
     WHERE v.registration_number = $1 AND u.is_active = TRUE`,
    [n],
  );
  if (!rows[0]) throw new ApiError(404, 'No vehicle found with this registration number');
  res.json({ success: true, vehicle: publicView(rows[0]) });
}));

router.get('/my', wrap(async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM vehicles WHERE user_id = $1 ORDER BY created_at DESC', [req.user.id]);
  res.json({ success: true, vehicles: rows.map(toDto) });
}));

router.post('/', wrap(async (req, res) => {
  const n = normalizeVehicleNumber(req.body?.registrationNumber);
  if (!isValidVehicleNumber(n)) throw new ApiError(400, 'Please enter a valid vehicle registration number');
  const clean = (s) => (typeof s === 'string' && s.trim() ? s.trim().slice(0, 60) : null);
  assertClean(clean(req.body.make) ?? '', 'Vehicle make');
  assertClean(clean(req.body.model) ?? '', 'Vehicle model');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'INSERT INTO vehicles (user_id, registration_number, make, model) VALUES ($1,$2,$3,$4) RETURNING *',
      [req.user.id, n, clean(req.body.make), clean(req.body.model)],
    );
    // Every new vehicle gets its own active eTag; vehicle + tag are created together or not at all.
    let tag = null;
    for (let i = 0; i < 5 && !tag; i++) {
      const code = `CRP-${randomBytes(4).toString('hex').toUpperCase()}`;
      tag = (await client.query(
        `INSERT INTO etags (user_id, vehicle_id, code, status, assigned_at) VALUES ($1,$2,$3,'active', now())
         ON CONFLICT (code) DO NOTHING RETURNING code, status, assigned_at`,
        [req.user.id, rows[0].id, code],
      )).rows[0];
    }
    if (!tag) throw new Error('Could not generate a unique eTag code');
    await client.query('COMMIT');
    void notify(req.user.id, 'notification', 'Vehicle added', `${n} was added and its eTag ${tag.code} is ready.`);
    res.status(201).json({ success: true, vehicle: toDto(rows[0]), etag: { code: tag.code, status: tag.status, assignedAt: tag.assigned_at } });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    if (e.code === '23505') throw new ApiError(409, 'This vehicle is already registered');
    throw e;
  } finally {
    client.release();
  }
}));

router.delete('/:id', wrap(async (req, res) => {
  if (!/^\d{1,18}$/.test(req.params.id)) throw new ApiError(404, 'Vehicle not found');
  // Owner-scoped: someone else's id behaves exactly like a missing one.
  const { rowCount } = await pool.query('DELETE FROM vehicles WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
  if (!rowCount) throw new ApiError(404, 'Vehicle not found');
  res.json({ success: true });
}));

export default router;
