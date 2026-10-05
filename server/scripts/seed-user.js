// Usage: npm run seed:user -- +919876543210 ["Display Name"]
import 'dotenv/config';
import { pool } from '../src/db.js';
import { parseMobile } from '../src/utils/phone.js';

const parsed = parseMobile(process.argv[2]);
if (!parsed) {
  console.error('Usage: npm run seed:user -- +91XXXXXXXXXX');
  process.exit(1);
}
await pool.query(
  `INSERT INTO users (mobile_number, country_code, name) VALUES ($1, $2, $3)
   ON CONFLICT (country_code, mobile_number) DO UPDATE SET is_active = TRUE, name = COALESCE($3, users.name), updated_at = now()`,
  [parsed.national, parsed.countryCode, process.argv[3] ?? null],
);
console.log('registered', parsed.e164);
await pool.end();
