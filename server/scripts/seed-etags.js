// Usage: npm run seed:etags -- [count]   (dev only: creates unassigned, inactive QR stickers)
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { pool } from '../src/db.js';

const count = Math.min(Number(process.argv[2]) || 5, 100);
const codes = [];
for (let i = 0; i < count; i++) {
  const code = `CRP-${randomBytes(4).toString('hex').toUpperCase()}`;
  await pool.query('INSERT INTO etags (code) VALUES ($1) ON CONFLICT DO NOTHING', [code]);
  codes.push(code);
}
console.log(codes.join('\n'));
await pool.end();
