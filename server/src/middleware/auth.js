import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { pool } from '../db.js';
import { ApiError } from '../utils/errors.js';

export const signToken = (user) =>
  jwt.sign({ sub: String(user.id) }, config.jwtSecret, { expiresIn: config.jwtExpiresIn, algorithm: 'HS256' });

/** Protects routes for any future module: `router.get('/x', requireAuth, handler)`. Sets req.user. */
export async function requireAuth(req, _res, next) {
  try {
    const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
    if (!m) throw new ApiError(401, 'Authentication required');
    let payload;
    try {
      payload = jwt.verify(m[1], config.jwtSecret, { algorithms: ['HS256'] });
    } catch {
      throw new ApiError(401, 'Session expired. Please log in again');
    }
    const { rows } = await pool.query('SELECT * FROM users WHERE id = $1 AND is_active = TRUE', [payload.sub]);
    if (!rows[0]) throw new ApiError(401, 'Session expired. Please log in again');
    req.user = rows[0];
    next();
  } catch (e) {
    next(e);
  }
}

/** Admin-only routes: a signed-in user whose email is listed in ADMIN_EMAILS. */
export function requireAdmin(req, res, next) {
  requireAuth(req, res, (err) => {
    if (err) return next(err);
    const email = (req.user.email || '').toLowerCase();
    if (!email || !config.adminEmails.includes(email)) return next(new ApiError(403, 'This account does not have admin access'));
    next();
  });
}
