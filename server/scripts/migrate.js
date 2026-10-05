import 'dotenv/config';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { pool } from '../src/db.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../sql');
for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
  await pool.query(readFileSync(join(dir, f), 'utf8'));
  console.log('applied', f);
}
await pool.end();
