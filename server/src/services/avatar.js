import crypto from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../db.js';

/**
 * Photo storage (profile pictures and chat photos). Photos are kept in the database (table media_files), so every
 * API server can serve every photo: before, each server wrote to its own disk, and a photo saved by one server
 * showed blank to people whose app talked to another (or after a redeploy wiped the disk).
 * Callers only deal with the public path (/uploads/...). Files written to disk by older versions are still served
 * from UPLOAD_ROOT as a fallback (see serveUpload).
 */
export const UPLOAD_ROOT = process.env.UPLOAD_DIR || join(dirname(fileURLToPath(import.meta.url)), '../../uploads');

export const MAX_BYTES = 5 * 1024 * 1024;

const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const SAFE_PATH = /^\/uploads\/(avatars|chat)\/[\w.-]+$/;

/** Detect type from magic bytes (never trust the client's Content-Type). */
export function sniffImage(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length > 12 && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'webp';
  return null;
}

// Postgres "table does not exist": the database hasn't been migrated yet (npm run migrate adds media_files).
const NO_TABLE = '42P01';

async function store(path, buf, ext) {
  try {
    await pool.query('INSERT INTO media_files (path, content_type, bytes) VALUES ($1, $2, $3)', [path, TYPES[ext], buf]);
  } catch (e) {
    if (e.code !== NO_TABLE) throw e;
    // Not migrated yet: keep the old behaviour (this server's disk) so uploads still work until it is.
    const file = join(UPLOAD_ROOT, path.replace('/uploads/', ''));
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, buf);
  }
  return path;
}

async function remove(path) {
  if (!path || !SAFE_PATH.test(path)) return;
  await pool.query('DELETE FROM media_files WHERE path = $1', [path]).catch(() => {});
  await unlink(join(UPLOAD_ROOT, path.replace('/uploads/', ''))).catch(() => {}); // older, disk-stored copy
}

export const saveAvatar = (userId, buf, ext) => store(`/uploads/avatars/${userId}-${crypto.randomBytes(8).toString('hex')}.${ext}`, buf, ext);
export const deleteAvatar = (path) => remove(path);

// Chat photos: 128-bit random names, so a file can only be opened by someone the link was sent to.
export const saveChatImage = (buf, ext) => store(`/uploads/chat/${crypto.randomBytes(16).toString('hex')}.${ext}`, buf, ext);
export const deleteChatImage = (path) => remove(path);

/**
 * GET /uploads/(avatars|chat)/<file>: from the database, or from this server's disk for files saved before photos
 * moved to the database. Names are random and never reused, so browsers and phones may cache them for good.
 */
export async function serveUpload(req, res, next) {
  try {
    const path = `/uploads${req.path}`;
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (!SAFE_PATH.test(path)) return res.status(404).end();
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const { rows: [f] } = await pool.query('SELECT content_type, bytes FROM media_files WHERE path = $1', [path])
      .catch((e) => { if (e.code === NO_TABLE) return { rows: [] }; throw e; });
    let body = f?.bytes;
    let type = f?.content_type;
    if (!body) {
      body = await readFile(join(UPLOAD_ROOT, path.replace('/uploads/', ''))).catch(() => null);
      type = body ? TYPES[sniffImage(body)] : null;
    }
    if (!body || !type) return res.status(404).set('Cache-Control', 'no-store').end();
    res.set('Cache-Control', 'public, max-age=31536000, immutable').type(type).send(body);
  } catch (e) {
    next(e);
  }
}
