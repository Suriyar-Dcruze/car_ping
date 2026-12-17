// Usage: npm run import:uploads   (run once on every server that has an uploads/ folder, after npm run migrate)
// Copies photos that older versions saved on this server's disk (uploads/chat, uploads/avatars) into the database
// (media_files), so every server can show them. Photos already in the database are left as they are.
import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pool } from '../src/db.js';
import { UPLOAD_ROOT, sniffImage } from '../src/services/avatar.js';

const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
let added = 0, skipped = 0;
for (const folder of ['chat', 'avatars']) {
  const files = await readdir(join(UPLOAD_ROOT, folder)).catch(() => []);
  for (const name of files) {
    if (!/^[\w.-]+$/.test(name)) continue;
    const buf = await readFile(join(UPLOAD_ROOT, folder, name));
    const type = TYPES[sniffImage(buf)];
    if (!type) { skipped++; continue; }
    const { rowCount } = await pool.query(
      'INSERT INTO media_files (path, content_type, bytes) VALUES ($1, $2, $3) ON CONFLICT (path) DO NOTHING',
      [`/uploads/${folder}/${name}`, type, buf]);
    if (rowCount) added++; else skipped++;
  }
}
console.log(`Imported ${added} photo(s) from ${UPLOAD_ROOT} into the database (${skipped} already there or not images).`);
await pool.end();
