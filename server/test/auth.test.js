process.env.SMS_PROVIDER = 'memory';
process.env.IP_LIMIT_REQUEST = '100000';
process.env.IP_LIMIT_VERIFY = '100000';
const { createApp } = await import('../src/app.js');
const { pool } = await import('../src/db.js');
const { testOutbox } = await import('../src/services/sms.js');
const { config } = await import('../src/config.js');
if (!/\/carping_auth[a-z_]*$/.test(config.databaseUrl)) throw new Error('Refusing to TRUNCATE: DATABASE_URL must point at a carping_auth* database');
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const MOBILE = '+919876543210';
let server, base;

const post = (path, body, headers = {}) =>
  fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })
    .then(async (r) => ({ status: r.status, body: await r.json() }));
const wrongOtp = () => (testOutbox.get(MOBILE) === '000000' ? '111111' : '000000');
const ageOtps = (secs) =>
  pool.query(`UPDATE otp_verifications SET created_at = created_at - make_interval(secs => $1)`, [secs]);

before(async () => {
  const { readFileSync } = await import('node:fs');
  const { readdirSync } = await import('node:fs');
  for (const f of readdirSync(new URL('../sql/', import.meta.url)).sort()) {
    await pool.query(readFileSync(new URL('../sql/' + f, import.meta.url), 'utf8'));
  }
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); await pool.end(); });
beforeEach(async () => {
  await pool.query('TRUNCATE otp_verifications, users RESTART IDENTITY CASCADE');
  await pool.query("INSERT INTO users (mobile_number, country_code) VALUES ('9876543210', '+91')");
  testOutbox.clear();
});

test('invalid mobile numbers are rejected', async () => {
  for (const m of ['12345', 'abcdefghij', '+915555555555', '+91987654321a', '', null, 5]) {
    const r = await post('/api/auth/request-otp', { mobile: m });
    assert.equal(r.status, 400, String(m));
    assert.equal(r.body.message, 'Please enter a valid mobile number');
  }
});

test('new number signs up: OTP sent, account created, verify flags profile as incomplete', async () => {
  const NEW = '+919123456780';
  const r = await post('/api/auth/request-otp', { mobile: NEW });
  assert.equal(r.status, 200);
  assert.match(testOutbox.get(NEW), /^\d{6}$/);
  const { rows } = await pool.query("SELECT * FROM users WHERE mobile_number = '9123456780'");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].is_verified, false);
  const v = await post('/api/auth/verify-otp', { mobile: NEW, otp: testOutbox.get(NEW) });
  assert.equal(v.status, 200);
  assert.equal(v.body.profileComplete, false);
  const me = await fetch(base + '/api/auth/me', { headers: { authorization: `Bearer ${v.body.token}` } }).then((x) => x.json());
  assert.equal(me.user.profileComplete, false);
  assert.equal(me.user.isVerified, true);
});

test('requesting again for a new number does not create a duplicate account', async () => {
  await post('/api/auth/request-otp', { mobile: '+919123456780' });
  await ageOtps(60);
  await post('/api/auth/request-otp', { mobile: '+919123456780' });
  const { rows } = await pool.query("SELECT count(*)::int c FROM users WHERE mobile_number = '9123456780'");
  assert.equal(rows[0].c, 1);
});

test('existing user with a name is profile-complete', async () => {
  await pool.query("UPDATE users SET name = 'Asha'");
  await post('/api/auth/request-otp', { mobile: MOBILE });
  const v = await post('/api/auth/verify-otp', { mobile: MOBILE, otp: testOutbox.get(MOBILE) });
  assert.equal(v.body.profileComplete, true);
});

test('request OTP: success, no OTP leaked, hash stored', async () => {
  const r = await post('/api/auth/request-otp', { mobile: MOBILE });
  assert.equal(r.status, 200);
  assert.equal(r.body.message, 'OTP sent successfully');
  assert.ok(!JSON.stringify(r.body).includes(testOutbox.get(MOBILE)));
  const { rows } = await pool.query('SELECT * FROM otp_verifications');
  assert.equal(rows.length, 1);
  assert.match(rows[0].otp_hash, /^[0-9a-f]{64}$/);
  assert.notEqual(rows[0].otp_hash, testOutbox.get(MOBILE));
  assert.match(testOutbox.get(MOBILE), /^\d{6}$/);
});

test('correct OTP logs in, token works, OTP is single use', async () => {
  await post('/api/auth/request-otp', { mobile: MOBILE });
  const otp = testOutbox.get(MOBILE);
  const r = await post('/api/auth/verify-otp', { mobile: MOBILE, otp });
  assert.equal(r.status, 200);
  assert.ok(r.body.token);
  const me = await fetch(base + '/api/auth/me', { headers: { authorization: `Bearer ${r.body.token}` } });
  assert.equal(me.status, 200);
  assert.equal((await me.json()).user.mobile, MOBILE);
  const again = await post('/api/auth/verify-otp', { mobile: MOBILE, otp });
  assert.equal(again.status, 400);
  assert.equal(again.body.message, 'OTP has expired. Please request a new OTP');
});

test('me rejects missing/garbage token', async () => {
  assert.equal((await fetch(base + '/api/auth/me')).status, 401);
  assert.equal((await fetch(base + '/api/auth/me', { headers: { authorization: 'Bearer nope' } })).status, 401);
});

test('incorrect OTP, then 5 failures lock the OTP even for the right code', async () => {
  await post('/api/auth/request-otp', { mobile: MOBILE });
  const good = testOutbox.get(MOBILE);
  const bad = wrongOtp();
  for (let i = 1; i <= 4; i++) {
    const r = await post('/api/auth/verify-otp', { mobile: MOBILE, otp: bad });
    assert.equal(r.status, 400);
    assert.equal(r.body.message, 'Incorrect OTP');
    assert.equal(r.body.attemptsRemaining, 5 - i);
  }
  const fifth = await post('/api/auth/verify-otp', { mobile: MOBILE, otp: bad });
  assert.equal(fifth.status, 429);
  assert.equal(fifth.body.message, 'Too many attempts. Please request a new OTP');
  const right = await post('/api/auth/verify-otp', { mobile: MOBILE, otp: good });
  assert.notEqual(right.status, 200);
});

test('expired OTP is rejected', async () => {
  await post('/api/auth/request-otp', { mobile: MOBILE });
  const otp = testOutbox.get(MOBILE);
  await pool.query("UPDATE otp_verifications SET expires_at = now() - interval '1 second'");
  const r = await post('/api/auth/verify-otp', { mobile: MOBILE, otp });
  assert.equal(r.status, 400);
  assert.equal(r.body.message, 'OTP has expired. Please request a new OTP');
});

test('expiry is 5 minutes', async () => {
  const r = await post('/api/auth/request-otp', { mobile: MOBILE });
  assert.equal(r.body.expiresIn, 300);
  const { rows } = await pool.query('SELECT EXTRACT(EPOCH FROM (expires_at - created_at)) AS s FROM otp_verifications');
  assert.equal(Math.round(rows[0].s), 300);
});

test('resend: cooldown enforced, then new OTP invalidates old one', async () => {
  await post('/api/auth/request-otp', { mobile: MOBILE });
  const old = testOutbox.get(MOBILE);
  const early = await post('/api/auth/resend-otp', { mobile: MOBILE });
  assert.equal(early.status, 429);
  assert.ok(early.body.retryAfter > 0 && early.body.retryAfter <= 30);

  await ageOtps(31);
  const r = await post('/api/auth/resend-otp', { mobile: MOBILE });
  assert.equal(r.status, 200);
  assert.equal(r.body.message, 'OTP resent successfully');
  const fresh = testOutbox.get(MOBILE);
  if (fresh !== old) {
    const o = await post('/api/auth/verify-otp', { mobile: MOBILE, otp: old });
    assert.equal(o.status, 400);
  }
  assert.equal((await post('/api/auth/verify-otp', { mobile: MOBILE, otp: fresh })).status, 200);
});

test('hourly cap: 6th OTP request is blocked', async () => {
  for (let i = 0; i < 5; i++) {
    const r = await post('/api/auth/request-otp', { mobile: MOBILE });
    assert.equal(r.status, 200, `request ${i + 1}`);
    await ageOtps(31);
  }
  const r = await post('/api/auth/request-otp', { mobile: MOBILE });
  assert.equal(r.status, 429);
  assert.equal(r.body.message, 'Too many OTP requests. Please try again later');
});

test('concurrent requests produce only one active OTP', async () => {
  const rs = await Promise.all(Array.from({ length: 5 }, () => post('/api/auth/request-otp', { mobile: MOBILE })));
  assert.equal(rs.filter((r) => r.status === 200).length, 1);
  const { rows } = await pool.query('SELECT count(*)::int c FROM otp_verifications WHERE expires_at > now()');
  assert.equal(rows[0].c, 1);
});

test('concurrent verify with the right OTP succeeds once', async () => {
  await post('/api/auth/request-otp', { mobile: MOBILE });
  const otp = testOutbox.get(MOBILE);
  const rs = await Promise.all(Array.from({ length: 5 }, () => post('/api/auth/verify-otp', { mobile: MOBILE, otp })));
  assert.equal(rs.filter((r) => r.status === 200).length, 1);
});

test('deactivated account is refused and not re-opened', async () => {
  await pool.query('UPDATE users SET is_active = FALSE');
  const r = await post('/api/auth/request-otp', { mobile: MOBILE });
  assert.equal(r.status, 403);
  assert.equal(testOutbox.size, 0);
  const { rows } = await pool.query('SELECT is_active FROM users');
  assert.equal(rows[0].is_active, false);
});

test('malformed JSON and non-6-digit OTP', async () => {
  const bad = await fetch(base + '/api/auth/request-otp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{oops' });
  assert.equal(bad.status, 400);
  const r = await post('/api/auth/verify-otp', { mobile: MOBILE, otp: '12ab' });
  assert.equal(r.status, 400);
});
