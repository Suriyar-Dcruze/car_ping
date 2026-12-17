import express, { Router } from 'express';
import { saveAvatar, deleteAvatar, sniffImage, MAX_BYTES } from '../services/avatar.js';
import { requireAuth } from '../middleware/auth.js';
import { pool } from '../db.js';
import { ApiError } from '../utils/errors.js';
import { assertClean } from '../services/moderation.js';

const router = Router();
router.use(requireAuth);

const toDto = (u) => ({
  id: String(u.id),
  name: u.name ?? null,
  email: u.email ?? null,
  mobile: u.mobile_number ? u.country_code + u.mobile_number : null,
  pincode: u.pincode ?? null,
  state: u.state ?? null,
  city: u.city ?? null,
  address: u.address ?? null,
  avatarUrl: u.avatar_path ?? null,
});

const clean = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');
const TEXT = /^[\p{L}\p{N}][\p{L}\p{N}\p{M} .,'()/#&-]*$/u;

// Editable fields -> validator returning the cleaned value or throwing. The sign-in email and mobile number are never editable here.
const FIELDS = {
  name: (v) => {
    const s = clean(v);
    if (!s || s.length > 50 || !/^[\p{L}][\p{L}\p{M} .'-]*$/u.test(s)) throw new ApiError(400, 'Please enter a valid name');
    assertClean(s, 'Your name');
    return s;
  },
  pincode: (v) => {
    const s = typeof v === 'string' ? v.trim() : '';
    if (!/^[1-9]\d{5}$/.test(s)) throw new ApiError(400, 'Please enter a valid 6-digit pincode');
    return s;
  },
  state: (v) => {
    const s = clean(v);
    if (!s || s.length > 60 || !TEXT.test(s)) throw new ApiError(400, 'Please enter a valid state');
    assertClean(s, 'State');
    return s;
  },
  city: (v) => {
    const s = clean(v);
    if (!s || s.length > 60 || !TEXT.test(s)) throw new ApiError(400, 'Please enter a valid city');
    assertClean(s, 'City');
    return s;
  },
  address: (v) => {
    const s = clean(v);
    if (!s || s.length > 250 || !TEXT.test(s)) throw new ApiError(400, 'Please enter a valid address');
    assertClean(s, 'Address');
    return s;
  },
};

router.get('/profile', (req, res) => res.json(toDto(req.user)));

// Partial update: only the provided fields are validated and changed.
router.patch('/profile', async (req, res, next) => {
  try {
    const body = req.body ?? {};
    const sets = [];
    const vals = [];
    for (const [key, validate] of Object.entries(FIELDS)) {
      if (body[key] === undefined) continue;
      vals.push(validate(body[key]));
      sets.push(`${key} = $${vals.length}`);
    }
    if (!sets.length) throw new ApiError(400, 'Nothing to update');
    vals.push(req.user.id);
    const { rows } = await pool.query(
      `UPDATE users SET ${sets.join(', ')}, updated_at = now() WHERE id = $${vals.length} RETURNING *`,
      vals,
    );
    res.json(toDto(rows[0]));
  } catch (e) { next(e); }
});

// Raw image bytes in the body (Content-Type: image/*). Type is verified from the bytes themselves.
router.put('/avatar', express.raw({ type: () => true, limit: MAX_BYTES }), async (req, res, next) => {
  try {
    const buf = req.body;
    if (!Buffer.isBuffer(buf) || buf.length === 0) throw new ApiError(400, 'Please choose a photo');
    const ext = sniffImage(buf);
    if (!ext) throw new ApiError(400, 'Only JPG, PNG or WebP photos are allowed');
    const path = await saveAvatar(req.user.id, buf, ext);
    await pool.query('UPDATE users SET avatar_path = $1, updated_at = now() WHERE id = $2', [path, req.user.id]);
    await deleteAvatar(req.user.avatar_path);
    res.json({ avatarUrl: path });
  } catch (e) {
    if (e.type === 'entity.too.large') return next(new ApiError(413, 'Photo is too large (max 5 MB)'));
    next(e);
  }
});

router.delete('/avatar', async (req, res, next) => {
  try {
    await pool.query('UPDATE users SET avatar_path = NULL, updated_at = now() WHERE id = $1', [req.user.id]);
    await deleteAvatar(req.user.avatar_path);
    res.json({ avatarUrl: null });
  } catch (e) { next(e); }
});

export default router;
