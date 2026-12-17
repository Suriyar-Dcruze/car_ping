// Usage: npm run seed:demo
// Creates (or resets) a demo account with realistic data for trying the app: three vehicles with eTags in each state,
// call history, notifications, and two private chats with two demo neighbours. Only the demo numbers below are touched.
import 'dotenv/config';
import { pool } from '../src/db.js';
import { maskName } from '../src/routes/vehicles.js';

const DEMO = { mobile: '9000000001', email: 'arjun@example.com', name: 'Arjun Mehta', city: 'Chennai', state: 'Tamil Nadu', pincode: '600017', address: '12, North Usman Road, T. Nagar' };
const RAVI = { mobile: '9000000002', email: 'ravi@example.com', name: 'Ravi Kumar' };
const ANANYA = { mobile: '9000000003', email: 'ananya@example.com', name: 'Ananya Rao' };
const CODES = ['CRP-DEMO8842', 'CRP-DEMO7812', 'CRP-DEMO0001'];

const ago = (mins) => new Date(Date.now() - mins * 60_000);
const H = 60;
const D = 24 * H;

const c = await pool.connect();
try {
  await c.query('BEGIN');
  // Reset: deleting the users cascades to their vehicles, calls, notifications, chats and limits.
  await c.query('DELETE FROM etags WHERE code = ANY($1)', [CODES]);
  await c.query(
    "DELETE FROM users WHERE (country_code = '+91' AND mobile_number = ANY($1)) OR lower(email) = ANY($2)",
    [[DEMO.mobile, RAVI.mobile, ANANYA.mobile], [DEMO.email, RAVI.email, ANANYA.email]],
  );

  const user = async (u) => (await c.query(
    `INSERT INTO users (mobile_number, country_code, email, name, city, state, pincode, address, is_verified)
     VALUES ($1, '+91', $2, $3, $4, $5, $6, $7, TRUE) RETURNING id`,
    [u.mobile, u.email, u.name, u.city ?? null, u.state ?? null, u.pincode ?? null, u.address ?? null],
  )).rows[0].id;
  const demo = await user(DEMO);
  const ravi = await user(RAVI);
  const ananya = await user(ANANYA);

  const vehicle = async (owner, reg, make, model, createdMinsAgo) => (await c.query(
    'INSERT INTO vehicles (user_id, registration_number, make, model, created_at) VALUES ($1, $2, $3, $4, $5) RETURNING id',
    [owner, reg, make, model, ago(createdMinsAgo)],
  )).rows[0].id;
  // Newest first on Home: active eTag, eTag not yet activated, no eTag.
  const city = await vehicle(demo, 'TN01AB1234', 'Honda', 'City ZX', 10 * D);
  const creta = await vehicle(demo, 'KA03MG7812', 'Hyundai', 'Creta SX', 20 * D);
  const nexon = await vehicle(demo, 'MH12DE4490', 'Tata', 'Nexon EV', 30 * D);
  const swift = await vehicle(ravi, 'KA05MN2201', 'Maruti Suzuki', 'Swift', 40 * D);
  const seltos = await vehicle(ananya, 'TN09CD5566', 'Kia', 'Seltos', 40 * D);

  await c.query(
    `INSERT INTO etags (user_id, code, status, vehicle_id, assigned_at) VALUES
       ($1, $2, 'active', $3, $4), ($1, $5, 'inactive', $6, $7), ($1, $8, 'inactive', NULL, NULL)`,
    [demo, CODES[0], city, ago(9 * D), CODES[1], creta, ago(2 * D), CODES[2]],
  );

  await c.query('INSERT INTO call_limits (user_id, used, limit_total) VALUES ($1, 3, 10)', [demo]);
  const call = (vehicleId, label, direction, status, minsAgo) => c.query(
    'INSERT INTO call_logs (user_id, vehicle_id, caller_label, direction, status, created_at) VALUES ($1, $2, $3, $4, $5, $6)',
    [demo, vehicleId, label, direction, status, ago(minsAgo)],
  );
  await call(city, maskName(RAVI.name), 'incoming', 'answered', 14);
  await call(creta, maskName(ANANYA.name), 'incoming', 'missed', 1 * D + 3 * H);
  await call(seltos, maskName(ANANYA.name), 'outgoing', 'answered', 3 * D);
  await call(nexon, 'S**** P****', 'incoming', 'answered', 5 * D);
  await call(city, 'K***** M**', 'incoming', 'missed', 8 * D);

  const note = (kind, title, body, minsAgo) => c.query(
    'INSERT INTO notifications (user_id, kind, title, body, created_at) VALUES ($1, $2, $3, $4, $5)',
    [demo, kind, title, body, ago(minsAgo)],
  );
  await note('alert', 'Someone is trying to reach you about TN01AB1234', 'Your vehicle may be blocking another car. Open Chats to reply.', 20);
  await note('alert', 'Missed call about KA03MG7812', `${maskName(ANANYA.name)} called about your Hyundai Creta SX.`, 1 * D + 3 * H);
  await note('notification', 'eTag activated', 'CRP-DEMO8842 is now linked to TN01AB1234.', 9 * D);
  await note('notification', 'Welcome to Carping', 'Add your vehicles and activate their QR stickers so people can reach you privately.', 30 * D);

  const chat = async (vehicleId, reg, owner, starter, msgs) => {
    const last = msgs[msgs.length - 1][2];
    const id = (await c.query(
      `INSERT INTO conversations (vehicle_id, registration, owner_id, starter_id, created_at, last_message_at)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [vehicleId, reg, owner, starter, ago(msgs[0][2]), ago(last)],
    )).rows[0].id;
    for (const [sender, body, minsAgo, read] of msgs) {
      await c.query(
        'INSERT INTO messages (conversation_id, sender_id, body, created_at, read_at) VALUES ($1, $2, $3, $4, $5)',
        [id, sender, body, ago(minsAgo), read ? ago(minsAgo - 1) : null],
      );
    }
  };
  // Ravi messaged about the demo user's car (2 unread at the end).
  await chat(city, 'TN01AB1234', demo, ravi, [
    [ravi, 'Hi, your car is blocking the exit at Phoenix Mall parking, level P2', 25, true],
    [demo, 'Sorry! Coming in 2 minutes', 23, true],
    [ravi, 'Thanks, waiting near the lift', 22, true],
    [demo, 'Moved it, you should be clear now', 15, true],
    [ravi, 'All good, thank you 🙏', 14, false],
    [ravi, 'Also your rear left tyre looks a bit low', 13, false],
  ]);
  // The demo user messaged Ananya about her car (all read).
  await chat(seltos, 'TN09CD5566', ananya, demo, [
    [demo, 'Your headlights are on', 3 * D + 10, true],
    [ananya, 'Oh no, thanks for telling me! Turning them off now', 3 * D + 6, true],
    [demo, 'No problem 👍', 3 * D + 5, true],
  ]);

  await c.query('COMMIT');
  console.log(`Demo ready. Log in with ${DEMO.email} (${DEMO.name}). Neighbours: ${RAVI.email} (${RAVI.name}), ${ANANYA.email} (${ANANYA.name}).`);
} catch (e) {
  await c.query('ROLLBACK');
  throw e;
} finally {
  c.release();
  await pool.end();
}
