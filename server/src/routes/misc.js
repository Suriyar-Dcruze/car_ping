import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { config } from '../config.js';
import { ApiError } from '../utils/errors.js';
import { publicView, maskName } from './vehicles.js';
import { iceServers, isBusy, isUserOnline, recordCall, ring } from '../services/calls.js';
import { notify } from '../services/notify.js';
import { pool } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

export const calls = Router();
calls.use(requireAuth);
calls.get('/limit', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT used, limit_total FROM call_limits WHERE user_id = $1', [req.user.id]);
    // No row yet = never called: show the allowance they will get on their first call.
    res.json({ used: rows[0]?.used ?? 0, limit: rows[0]?.limit_total ?? config.callLimitDefault });
  } catch (e) { next(e); }
});

calls.get('/', async (req, res, next) => {
  try {
    const missedOnly = req.query.filter === 'missed';
    const { rows } = await pool.query(
      `SELECT c.id, c.caller_label, c.direction, c.status, c.created_at, v.registration_number
       FROM call_logs c LEFT JOIN vehicles v ON v.id = c.vehicle_id
       WHERE c.user_id = $1 ${missedOnly ? "AND c.status = 'missed'" : ''}
       ORDER BY c.created_at DESC, c.id DESC LIMIT 100`,
      [req.user.id],
    );
    res.json({
      calls: rows.map((r) => ({
        id: String(r.id), caller: r.caller_label, direction: r.direction, status: r.status,
        vehicle: r.registration_number, at: r.created_at,
      })),
    });
  } catch (e) { next(e); }
});

const callLimiter = rateLimit({
  windowMs: 60_000,
  limit: config.ipLimits.calls,
  keyGenerator: (req) => `u${req.user.id}`,
  validate: { keyGeneratorIpFallback: false },
  handler: (_req, res) => res.status(429).json({ success: false, message: 'Too many calls. Please wait a minute and try again' }),
});

/**
 * Starts an in-app (WebRTC) call to a vehicle's owner. Nobody's phone number is used or shared: the owner's app
 * rings over socket.io and the two apps talk directly. One call is reserved from the caller's allowance and given
 * back if the owner doesn't answer.
 */
calls.post('/connect', callLimiter, async (req, res, next) => {
  try {
    const vehicleId = String(req.body?.vehicleId ?? '');
    if (!/^\d{1,18}$/.test(vehicleId)) throw new ApiError(400, 'Please choose a vehicle to call about');
    const { rows } = await pool.query(
      `SELECT v.id, v.registration_number, u.id AS owner_id, u.name AS owner_name
       FROM vehicles v JOIN users u ON u.id = v.user_id WHERE v.id = $1 AND u.is_active = TRUE`,
      [vehicleId],
    );
    const v = rows[0];
    if (!v) throw new ApiError(404, "This vehicle's owner can't be reached on Carping");
    if (String(v.owner_id) === String(req.user.id)) throw new ApiError(400, 'This is your own vehicle');
    if (isBusy(req.user.id)) throw new ApiError(409, "You're already on a call");
    if (isBusy(v.owner_id)) throw new ApiError(409, 'The owner is on another call. Please try again shortly');

    // Reserve one call from the allowance atomically (row created with the default allowance on first use).
    await pool.query('INSERT INTO call_limits (user_id, limit_total) VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING', [req.user.id, config.callLimitDefault]);
    const { rows: lim } = await pool.query(
      `UPDATE call_limits SET used = used + 1, updated_at = now() WHERE user_id = $1 AND used < limit_total RETURNING used, limit_total`,
      [req.user.id],
    );
    if (!lim[0]) throw new ApiError(403, "You've used all your calls. Please top up your call limit to call again");

    const call = {
      callerId: req.user.id, ownerId: v.owner_id, vehicleId: v.id, registration: v.registration_number,
      callerLabel: maskName(req.user.name) ?? 'A Carping user', ownerLabel: maskName(v.owner_name) ?? 'Vehicle owner',
    };
    if (!(await isUserOnline(v.owner_id))) {
      // Owner's app isn't open: log it as missed (no call used) and let them know someone tried.
      await recordCall(call, false, true);
      await notify(v.owner_id, 'alert', `Missed call about ${v.registration_number}`, 'Someone tried to reach you through Carping about your vehicle. Keep the app open to receive calls.');
      throw new ApiError(409, "The owner isn't available right now. We've let them know you tried to call");
    }

    const session = ring(call);
    res.json({
      success: true,
      callId: session.id,
      ownerLabel: call.ownerLabel,
      registration: call.registration,
      iceServers: iceServers(),
      used: lim[0].used,
      limit: lim[0].limit_total,
      ringSeconds: config.callRingSeconds,
    });
  } catch (e) { next(e); }
});

export const etag = Router();
etag.use(requireAuth);
etag.get('/', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT e.code, e.status, e.assigned_at, v.registration_number
       FROM etags e LEFT JOIN vehicles v ON v.id = e.vehicle_id
       WHERE e.user_id = $1 ORDER BY e.assigned_at DESC NULLS LAST LIMIT 1`,
      [req.user.id],
    );
    const e = rows[0];
    res.json({
      etag: e ? { code: e.code, status: e.status, vehicle: e.registration_number, assignedAt: e.assigned_at } : null,
    });
  } catch (err) { next(err); }
});

// Per-user limiter so codes can't be guessed by brute force.
const activateLimiter = rateLimit({
  windowMs: 60_000,
  limit: config.ipLimits.activate,
  keyGenerator: (req) => `u${req.user.id}`,
  validate: { keyGeneratorIpFallback: false },
  handler: (_req, res) => res.status(429).json({ success: false, message: 'Too many attempts. Please try again shortly' }),
});

/** Accepts a raw code or a URL ending in the code; returns it uppercased, or null if malformed. */
export const parseEtagCode = (input) => {
  if (typeof input !== 'string') return null;
  let c = input.trim();
  try { const u = new URL(c); c = u.searchParams.get('code') || u.pathname.split('/').filter(Boolean).pop() || ''; } catch { /* not a URL */ }
  c = c.toUpperCase();
  return /^[A-Z0-9-]{6,64}$/.test(c) ? c : null;
};

// Claims an unassigned sticker for one of the caller's vehicles.
etag.post('/activate', activateLimiter, async (req, res, next) => {
  try {
    const code = parseEtagCode(req.body?.code);
    if (!code) throw new ApiError(400, 'Please enter a valid QR code');
    const vehicleId = String(req.body?.vehicleId ?? '');
    if (!/^\d{1,18}$/.test(vehicleId)) throw new ApiError(400, 'Please select a vehicle');
    const v = await pool.query('SELECT registration_number FROM vehicles WHERE id = $1 AND user_id = $2', [vehicleId, req.user.id]);
    if (!v.rows[0]) throw new ApiError(404, 'Vehicle not found');

    // Atomic claim: only an unassigned, inactive sticker can be taken, so two users cannot both win.
    const claimed = await pool.query(
      `UPDATE etags SET user_id = $2, vehicle_id = $3, status = 'active', assigned_at = now()
       WHERE code = $1 AND user_id IS NULL AND status = 'inactive' RETURNING code, status, assigned_at`,
      [code, req.user.id, vehicleId],
    );
    if (!claimed.rows[0]) {
      const exists = await pool.query('SELECT 1 FROM etags WHERE code = $1', [code]);
      throw exists.rows[0]
        ? new ApiError(409, 'This QR code has already been activated')
        : new ApiError(404, 'This QR code was not found. Please check the code and try again');
    }
    const e = claimed.rows[0];
    res.json({ success: true, etag: { code: e.code, status: e.status, vehicle: v.rows[0].registration_number, assignedAt: e.assigned_at } });
  } catch (err) { next(err); }
});

// Scanning a sticker reveals the vehicle (same privacy view as search: masked owner, no mobile number).
etag.get('/lookup', activateLimiter, async (req, res, next) => {
  try {
    const code = parseEtagCode(req.query.code);
    if (!code) throw new ApiError(400, 'This is not a valid Carping QR code');
    const { rows } = await pool.query(
      `SELECT v.*, u.name AS owner_name, e.status FROM etags e
       LEFT JOIN vehicles v ON v.id = e.vehicle_id
       LEFT JOIN users u ON u.id = v.user_id AND u.is_active = TRUE
       WHERE e.code = $1`,
      [code],
    );
    if (!rows[0]) throw new ApiError(404, 'This QR code is not registered with Carping');
    if (rows[0].status !== 'active' || !rows[0].id) throw new ApiError(409, 'This QR code has not been activated yet');
    if (String(rows[0].user_id) !== String(req.user.id)) {
      void notify(rows[0].user_id, 'alert', 'Your eTag was scanned', `Someone scanned the eTag on ${rows[0].registration_number}.`);
    }
    res.json({ success: true, vehicle: publicView(rows[0]) });
  } catch (err) { next(err); }
});

// All of the caller's vehicles, each with the tags registered to it (vehicles without a tag get an empty list).
etag.get('/by-vehicle', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT v.id, v.registration_number, v.make, v.model, e.code, e.status, e.assigned_at
       FROM vehicles v LEFT JOIN etags e ON e.vehicle_id = v.id AND e.user_id = v.user_id
       WHERE v.user_id = $1 ORDER BY v.created_at DESC, v.id DESC, e.assigned_at DESC NULLS LAST`,
      [req.user.id],
    );
    const byId = new Map();
    for (const r of rows) {
      if (!byId.has(r.id)) {
        byId.set(r.id, { vehicle: { id: String(r.id), registrationNumber: r.registration_number, make: r.make, model: r.model }, etags: [] });
      }
      if (r.code) byId.get(r.id).etags.push({ code: r.code, status: r.status, assignedAt: r.assigned_at });
    }
    res.json({ success: true, vehicles: [...byId.values()] });
  } catch (err) { next(err); }
});

export const home = Router();
home.use(requireAuth);
home.get('/banners', async (_req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, title, subtitle, icon, image_url, bg_color FROM home_banners WHERE is_active ORDER BY sort_order, id',
    );
    res.json({
      banners: rows.map((b) => ({
        id: String(b.id), title: b.title, subtitle: b.subtitle, icon: b.icon, imageUrl: b.image_url, bgColor: b.bg_color,
      })),
    });
  } catch (e) { next(e); }
});

export const notifications = Router();
notifications.use(requireAuth);
notifications.get('/', async (req, res, next) => {
  try {
    const kind = ['alert', 'notification'].includes(req.query.kind) ? req.query.kind : null;
    const { rows } = await pool.query(
      `SELECT id, kind, title, body, created_at, read_at FROM notifications
       WHERE user_id = $1 ${kind ? 'AND kind = $2' : ''}
       ORDER BY created_at DESC, id DESC LIMIT 100`,
      kind ? [req.user.id, kind] : [req.user.id],
    );
    res.json({ items: rows.map((r) => ({ id: String(r.id), kind: r.kind, title: r.title, body: r.body, at: r.created_at, read: !!r.read_at })) });
  } catch (e) { next(e); }
});

// Unread counts per tab (and the total for the bell on Home).
notifications.get('/unread', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT kind, count(*) AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL GROUP BY kind', [req.user.id]);
    const by = Object.fromEntries(rows.map((r) => [r.kind, Number(r.n)]));
    const alert = by.alert ?? 0;
    const notification = by.notification ?? 0;
    res.json({ alert, notification, total: alert + notification });
  } catch (e) { next(e); }
});

// "Mark all as read".
notifications.post('/read', async (req, res, next) => {
  try {
    await pool.query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [req.user.id]);
    res.json({ success: true });
  } catch (e) { next(e); }
});

// One item, when it's opened. Only the owner's own notifications can be touched.
notifications.post('/:id/read', async (req, res, next) => {
  try {
    if (!/^\d{1,18}$/.test(String(req.params.id))) throw new ApiError(404, 'Notification not found');
    await pool.query('UPDATE notifications SET read_at = now() WHERE id = $1 AND user_id = $2 AND read_at IS NULL', [req.params.id, req.user.id]);
    res.json({ success: true });
  } catch (e) { next(e); }
});
