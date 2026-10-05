import crypto from 'node:crypto';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Local-disk storage for development. For production swap these two functions for S3/GCS;
// callers only deal with the returned public path.
export const UPLOAD_ROOT = process.env.UPLOAD_DIR || join(dirname(fileURLToPath(import.meta.url)), '../../uploads');
const DIR = join(UPLOAD_ROOT, 'avatars');

export const MAX_BYTES = 5 * 1024 * 1024;

/** Detect type from magic bytes (never trust the client's Content-Type). */
export function sniffImage(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length > 12 && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'webp';
  return null;
}

export async function saveAvatar(userId, buf, ext) {
  await mkdir(DIR, { recursive: true });
  const file = `${userId}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
  await writeFile(join(DIR, file), buf);
  return `/uploads/avatars/${file}`;
}

export async function deleteAvatar(path) {
  if (!path || !/^\/uploads\/avatars\/[\w.-]+$/.test(path)) return;
  await unlink(join(UPLOAD_ROOT, path.replace('/uploads/', ''))).catch(() => {});
}
