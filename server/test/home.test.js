process.env.SMS_PROVIDER = 'memory';
process.env.CALL_RING_SECONDS = '1';
process.env.CALL_LIMIT_DEFAULT = '2';
process.env.CALL_LIMIT_PER_MIN = '100000';
process.env.IP_LIMIT_REQUEST = '100000';
process.env.IP_LIMIT_VERIFY = '100000';
process.env.SEARCH_LIMIT_PER_MIN = '5';
process.env.UPLOAD_DIR = (await import('node:os')).tmpdir() + '/carping-test-uploads';
const { createApp } = await import('../src/app.js');
const { pool } = await import('../src/db.js');
const { signToken } = await import('../src/middleware/auth.js');
const { config } = await import('../src/config.js');
const { initRealtime, closeRealtime } = await import('../src/realtime.js');
const { io: connectSocket } = await import('socket.io-client');
if (!/\/carping_auth[a-z_]*$/.test(config.databaseUrl)) throw new Error('Refusing to TRUNCATE: DATABASE_URL must point at a carping_auth* database');
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

let server, base, tokenA, tokenB;
const get = async (path, token) => {
  const r = await fetch(base + path, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: r.status, body: await r.json() };
};
const post = async (path, body, token) => {
  const r = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};

before(async () => {
  for (const f of readdirSync(new URL('../sql/', import.meta.url)).sort()) {
    await pool.query(readFileSync(new URL('../sql/' + f, import.meta.url), 'utf8'));
  }
  server = createApp().listen(0);
  initRealtime(server);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { await closeRealtime(); server.close(); await pool.end(); });
beforeEach(async () => {
  await pool.query('TRUNCATE vehicles, etags, call_limits, call_logs, notifications, otp_verifications, users RESTART IDENTITY CASCADE');
  const { rows } = await pool.query(
    `INSERT INTO users (mobile_number, country_code, name) VALUES ('9876543210','+91','John Doe'), ('9123456780','+91',NULL) RETURNING *`);
  tokenA = signToken(rows[0]);
  tokenB = signToken(rows[1]);
  await pool.query(`INSERT INTO vehicles (user_id, registration_number, make, model) VALUES (1,'TN01AB1234','Honda','City')`);
});

test('all home endpoints require auth', async () => {
  for (const p of ['/api/user/profile', '/api/vehicles/my', '/api/vehicles/search?vehicleNumber=TN01AB1234', '/api/calls/limit', '/api/etag', '/api/home/banners']) {
    assert.equal((await get(p)).status, 401, p);
  }
});

test('profile', async () => {
  const r = await get('/api/user/profile', tokenA);
  assert.deepEqual(r.body, { id: '1', name: 'John Doe', mobile: '+919876543210', pincode: null, state: null, city: null, address: null, avatarUrl: null });
  assert.equal((await get('/api/user/profile', tokenB)).body.name, null);
});

test('search normalizes input, masks owner, never leaks mobile', async () => {
  const r = await get('/api/vehicles/search?vehicleNumber=' + encodeURIComponent(' tn 01-ab 1234 '), tokenB);
  assert.equal(r.status, 200);
  assert.equal(r.body.vehicle.registrationNumber, 'TN01AB1234');
  assert.equal(r.body.vehicle.ownerName, 'J*** D**');
  assert.ok(!JSON.stringify(r.body).includes('9876543210'));
});

test('search: not found and invalid', async () => {
  const nf = await get('/api/vehicles/search?vehicleNumber=KA05MN9999', tokenA);
  assert.equal(nf.status, 404);
  assert.equal(nf.body.message, 'No vehicle found with this registration number');
  for (const v of ['', '123', 'hello', "TN01'; DROP TABLE users;--"]) {
    assert.equal((await get('/api/vehicles/search?vehicleNumber=' + encodeURIComponent(v), tokenA)).status, 400, v);
  }
});

test('search is rate limited per user', async () => {
  for (let i = 0; i < 5; i++) await get('/api/vehicles/search?vehicleNumber=KA05MN9999', tokenA);
  assert.equal((await get('/api/vehicles/search?vehicleNumber=KA05MN9999', tokenA)).status, 429);
  assert.equal((await get('/api/vehicles/search?vehicleNumber=KA05MN9999', tokenB)).status, 404); // other user unaffected
});

test('my vehicles only returns own; add vehicle', async () => {
  assert.equal((await get('/api/vehicles/my', tokenA)).body.vehicles.length, 1);
  assert.equal((await get('/api/vehicles/my', tokenB)).body.vehicles.length, 0);
  const add = await post('/api/vehicles', { registrationNumber: 'ka 05 mn 9999', make: 'Tata' }, tokenB);
  assert.equal(add.status, 201);
  assert.equal(add.body.vehicle.registrationNumber, 'KA05MN9999');
  assert.match(add.body.etag.code, /^CRP-[0-9A-F]{8}$/);
  assert.equal(add.body.etag.status, 'active');
  const listed = (await get('/api/etag/by-vehicle', tokenB)).body.vehicles;
  assert.equal(listed[0].etags[0].code, add.body.etag.code);
  assert.equal((await get('/api/etag/lookup?code=' + add.body.etag.code, tokenA)).status, 200); // scannable by others
  assert.equal((await post('/api/vehicles', { registrationNumber: 'KA05MN9999' }, tokenA)).status, 409);
  assert.equal((await post('/api/vehicles', { registrationNumber: 'x' }, tokenA)).status, 400);
});

test('remove vehicle: owner only', async () => {
  const del = (path, token) => fetch(base + path, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } }).then(async (r) => ({ status: r.status, body: await r.json() }));
  assert.equal((await del('/api/vehicles/1', tokenB)).status, 404); // A's vehicle
  assert.equal((await get('/api/vehicles/my', tokenA)).body.vehicles.length, 1);
  assert.equal((await del('/api/vehicles/abc', tokenA)).status, 404);
  const mine = (await post('/api/vehicles', { registrationNumber: 'KA05MN9999' }, tokenB)).body.vehicle;
  assert.equal((await del('/api/vehicles/' + mine.id, tokenB)).status, 200);
  assert.equal((await del('/api/vehicles/' + mine.id, tokenB)).status, 404);
});

test('call limit shows the default allowance before the first call, then reflects data', async () => {
  assert.deepEqual((await get('/api/calls/limit', tokenA)).body, { used: 0, limit: 2 });
  await pool.query('INSERT INTO call_limits (user_id, used, limit_total) VALUES (1, 2, 10)');
  assert.deepEqual((await get('/api/calls/limit', tokenA)).body, { used: 2, limit: 10 });
});

test('etag null then present', async () => {
  assert.equal((await get('/api/etag', tokenA)).body.etag, null);
  await pool.query("INSERT INTO etags (user_id, code, status, assigned_at) VALUES (1, 'CRP-ABC123', 'active', now())");
  assert.equal((await get('/api/etag', tokenA)).body.etag.code, 'CRP-ABC123');
  assert.equal((await get('/api/etag', tokenB)).body.etag, null);
});

test('activate etag: claims once, validates ownership and code', async () => {
  await pool.query("INSERT INTO etags (code) VALUES ('CRP-FREE01'), ('CRP-FREE02')");
  await pool.query(`INSERT INTO vehicles (user_id, registration_number) VALUES (2,'KA05MN4321')`);
  assert.equal((await post('/api/etag/activate', { code: 'x', vehicleId: '1' }, tokenA)).status, 400);
  assert.equal((await post('/api/etag/activate', { code: 'CRP-FREE01' }, tokenA)).status, 400);
  assert.equal((await post('/api/etag/activate', { code: 'CRP-NOPE99', vehicleId: '1' }, tokenA)).status, 404);
  assert.equal((await post('/api/etag/activate', { code: 'CRP-FREE01', vehicleId: '2' }, tokenA)).status, 404); // not own vehicle
  const ok = await post('/api/etag/activate', { code: ' https://carping.app/q/crp-free01 ', vehicleId: '1' }, tokenA);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.etag.status, 'active');
  assert.equal(ok.body.etag.vehicle, 'TN01AB1234');
  assert.equal((await post('/api/etag/activate', { code: 'CRP-FREE01', vehicleId: '2' }, tokenB)).status, 409);
  assert.equal((await get('/api/etag', tokenA)).body.etag.code, 'CRP-FREE01');
});

test('scan lookup: vehicle details only for activated stickers, no mobile leaked', async () => {
  await pool.query("INSERT INTO etags (code) VALUES ('CRP-SCAN01'), ('CRP-SCAN02')");
  assert.equal((await get('/api/etag/lookup?code=bad', tokenB)).status, 400);
  assert.equal((await get('/api/etag/lookup?code=CRP-NOPE99', tokenB)).status, 404);
  assert.equal((await get('/api/etag/lookup?code=CRP-SCAN01', tokenB)).status, 409);
  await post('/api/etag/activate', { code: 'CRP-SCAN01', vehicleId: '1' }, tokenA);
  const r = await get('/api/etag/lookup?code=CRP-SCAN01', tokenB);
  assert.equal(r.status, 200);
  assert.equal(r.body.vehicle.registrationNumber, 'TN01AB1234');
  assert.equal(r.body.vehicle.ownerName, 'J*** D**');
  assert.ok(!JSON.stringify(r.body).includes('9876543210'));
  assert.equal((await get('/api/etag/lookup?code=CRP-SCAN01')).status, 401);
});

test('etags listed by vehicle, only own tags', async () => {
  await pool.query(`INSERT INTO vehicles (user_id, registration_number, make) VALUES (1,'TN70AA2345','Kia'), (2,'KA05MN4321',NULL)`);
  await pool.query("INSERT INTO etags (code) VALUES ('CRP-LIST01'), ('CRP-LIST02'), ('CRP-LIST03')");
  await post('/api/etag/activate', { code: 'CRP-LIST01', vehicleId: '1' }, tokenA);
  await post('/api/etag/activate', { code: 'CRP-LIST02', vehicleId: '1' }, tokenA);
  await post('/api/etag/activate', { code: 'CRP-LIST03', vehicleId: '3' }, tokenB);
  const r = await get('/api/etag/by-vehicle', tokenA);
  assert.equal(r.status, 200);
  assert.equal(r.body.vehicles.length, 2);
  const byReg = Object.fromEntries(r.body.vehicles.map((x) => [x.vehicle.registrationNumber, x.etags.map((e) => e.code).sort()]));
  assert.deepEqual(byReg, { TN01AB1234: ['CRP-LIST01', 'CRP-LIST02'], TN70AA2345: [] });
  assert.equal((await get('/api/etag/by-vehicle')).status, 401);
});

test('banners seeded and ordered', async () => {
  const r = await get('/api/home/banners', tokenA);
  assert.equal(r.body.banners.length, 3);
  assert.match(r.body.banners[0].title, /Instant Alerts/);
});

test('update profile name', async () => {
  const r = await fetch(base + '/api/user/profile', { method: 'PATCH', headers: { 'content-type': 'application/json', authorization: `Bearer ${tokenB}` }, body: JSON.stringify({ name: '  james   bond ' }) });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).name, 'james bond');
  assert.equal((await get('/api/user/profile', tokenB)).body.name, 'james bond');
  for (const bad of ['', '   ', '<script>', 'x'.repeat(51), 123]) {
    const b = await fetch(base + '/api/user/profile', { method: 'PATCH', headers: { 'content-type': 'application/json', authorization: `Bearer ${tokenB}` }, body: JSON.stringify({ name: bad }) });
    assert.equal(b.status, 400, String(bad));
  }
});

test('update full profile; mobile cannot be changed; bad fields rejected', async () => {
  const patch = async (body) => {
    const r = await fetch(base + '/api/user/profile', { method: 'PATCH', headers: { 'content-type': 'application/json', authorization: `Bearer ${tokenA}` }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const ok = await patch({ name: 'james', pincode: '560128', state: 'Karnataka', city: 'Bangalore Urban', address: 'Jp nagar banglore', mobile: '+910000000000' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.mobile, '+919876543210');
  assert.equal(ok.body.pincode, '560128');
  assert.equal(ok.body.city, 'Bangalore Urban');
  assert.equal((await get('/api/user/profile', tokenA)).body.address, 'Jp nagar banglore');
  assert.equal((await patch({ city: 'Chennai' })).body.state, 'Karnataka'); // partial update keeps the rest
  for (const bad of [{ pincode: '5600128' }, { pincode: '056012' }, { pincode: 'abcdef' }, { state: '' }, { city: '<b>' }, { address: 'x'.repeat(251) }, {}]) {
    assert.equal((await patch(bad)).status, 400, JSON.stringify(bad));
  }
});

test('avatar upload, serve, replace, reject non-images, remove', async () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
  const put = (body, token = tokenA) => fetch(base + '/api/user/avatar', { method: 'PUT', headers: { 'content-type': 'image/png', authorization: `Bearer ${token}` }, body });
  assert.equal((await fetch(base + '/api/user/avatar', { method: 'PUT', body: png })).status, 401);
  const r = await put(png);
  assert.equal(r.status, 200);
  const { avatarUrl } = await r.json();
  assert.match(avatarUrl, /^\/uploads\/avatars\/1-[0-9a-f]{16}\.png$/);
  const img = await fetch(base + avatarUrl);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('cross-origin-resource-policy'), 'cross-origin');
  assert.equal((await get('/api/user/profile', tokenA)).body.avatarUrl, avatarUrl);

  const second = await (await put(png)).json();
  assert.notEqual(second.avatarUrl, avatarUrl);
  assert.equal((await fetch(base + avatarUrl)).status, 404); // old file removed

  assert.equal((await put(Buffer.from('<?php echo 1; ?>'))).status, 400);
  assert.equal((await put(Buffer.alloc(0))).status, 400);
  assert.equal((await put(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(5 * 1024 * 1024)]))).status, 413);

  const del = await fetch(base + '/api/user/avatar', { method: 'DELETE', headers: { authorization: `Bearer ${tokenA}` } });
  assert.equal(del.status, 200);
  assert.equal((await get('/api/user/profile', tokenA)).body.avatarUrl, null);
  assert.equal((await fetch(base + second.avatarUrl)).status, 404);
});

test('call history: all vs missed, own only', async () => {
  await pool.query(`INSERT INTO call_logs (user_id, vehicle_id, caller_label, direction, status) VALUES
    (1,1,'Visitor','incoming','answered'), (1,1,'Visitor','incoming','missed'), (2,NULL,'Other','incoming','missed')`);
  const all = await get('/api/calls', tokenA);
  assert.equal(all.status, 200);
  assert.equal(all.body.calls.length, 2);
  const missed = await get('/api/calls?filter=missed', tokenA);
  assert.equal(missed.body.calls.length, 1);
  assert.equal(missed.body.calls[0].status, 'missed');
  assert.equal(missed.body.calls[0].vehicle, 'TN01AB1234');
  assert.equal((await get('/api/calls', tokenB)).body.calls.length, 1);
  assert.equal((await get('/api/calls')).status, 401);
});

test('notifications: alert vs notification filter, own only', async () => {
  await pool.query(`INSERT INTO notifications (user_id, kind, title) VALUES (1,'alert','Tag scanned'), (1,'notification','Welcome'), (2,'alert','Other')`);
  const all = await get('/api/notifications', tokenA);
  assert.equal(all.body.items.length, 2);
  const alerts = await get('/api/notifications?kind=alert', tokenA);
  assert.deepEqual(alerts.body.items.map((i) => i.title), ['Tag scanned']);
  assert.equal((await get('/api/notifications?kind=notification', tokenA)).body.items.length, 1);
  assert.equal((await get('/api/notifications')).status, 401);
});

test('socket.io: authenticated live notification delivery, per-user only', async () => {
  const sock = (token) => connectSocket(base, { auth: { token }, transports: ['websocket'], reconnection: false });
  const bad = sock('nope');
  await new Promise((res, rej) => { bad.on('connect_error', (e) => { assert.equal(e.message, 'unauthorized'); res(); }); bad.on('connect', () => rej(new Error('connected'))); });
  bad.close();

  const a = sock(tokenA), b = sock(tokenB);
  await Promise.all([a, b].map((s) => new Promise((r) => s.on('connect', r))));
  const gotA = new Promise((r) => a.on('notification', r));
  let bGot = false; b.on('notification', () => { bGot = true; });
  // B scans A's vehicle tag -> A receives an alert, B does not.
  await pool.query(`INSERT INTO etags (code, status, user_id, vehicle_id) VALUES ('CRP-AAAA1111','active',1,1)`);
  assert.equal((await get('/api/etag/lookup?code=CRP-AAAA1111', tokenB)).status, 200);
  const n = await gotA;
  assert.equal(n.kind, 'alert');
  assert.match(n.body, /TN01AB1234/);
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(bGot, false);
  a.close(); b.close();
});

const sock = (token) => connectSocket(base, { auth: { token }, transports: ['websocket'], reconnection: false });
const connected = (...ss) => Promise.all(ss.map((x) => new Promise((r) => x.on('connect', r))));
const next = (x, ev) => new Promise((r) => x.once(ev, r));
const callsOf = async (token) => (await get('/api/calls', token)).body.calls;

test('webrtc call: rings owner, relays the handshake, logs answered for both, uses one call, no numbers shared', async () => {
  const owner = sock(tokenA), caller = sock(tokenB);
  await connected(owner, caller);
  const incoming = next(owner, 'call:incoming');
  const r = await post('/api/calls/connect', { vehicleId: '1' }, tokenB);
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.used, r.body.limit, r.body.registration], [1, 2, 'TN01AB1234']);
  assert.ok(r.body.iceServers.length >= 1);
  assert.ok(!JSON.stringify(r.body).match(/9876543210|9123456780/), 'no phone numbers in the call');
  const inc = await incoming;
  assert.equal(inc.callId, r.body.callId);
  assert.equal(inc.callerLabel, 'A Carping user'); // caller has no name yet
  assert.ok(!JSON.stringify(inc).match(/9876543210|9123456780/));

  const accepted = next(caller, 'call:accepted');
  owner.emit('call:accept', { callId: inc.callId });
  assert.equal((await accepted).callId, inc.callId);

  const gotOffer = next(owner, 'call:signal');
  caller.emit('call:signal', { callId: inc.callId, data: { type: 'offer', sdp: 'v=0' } });
  assert.deepEqual((await gotOffer).data, { type: 'offer', sdp: 'v=0' });
  const gotAnswer = next(caller, 'call:signal');
  owner.emit('call:signal', { callId: inc.callId, data: { type: 'answer', sdp: 'v=0' } });
  assert.equal((await gotAnswer).data.type, 'answer');

  const ended = next(owner, 'call:ended');
  caller.emit('call:hangup', { callId: inc.callId });
  assert.equal((await ended).reason, 'hangup');
  const out = await callsOf(tokenB);
  assert.deepEqual([out[0].direction, out[0].status, out[0].caller], ['outgoing', 'answered', 'J*** D**']);
  const ownerLog = await callsOf(tokenA);
  assert.deepEqual([ownerLog[0].direction, ownerLog[0].status, ownerLog[0].vehicle], ['incoming', 'answered', 'TN01AB1234']);
  assert.deepEqual((await get('/api/calls/limit', tokenB)).body, { used: 1, limit: 2 });
  owner.close(); caller.close();
});

test('webrtc call: no answer times out as missed, call given back, owner alerted; decline too', async () => {
  const owner = sock(tokenA), caller = sock(tokenB);
  await connected(owner, caller);
  const r = await post('/api/calls/connect', { vehicleId: '1' }, tokenB);
  assert.equal(r.status, 200);
  assert.equal((await post('/api/calls/connect', { vehicleId: '1' }, tokenB)).status, 409); // already on a call
  const ended = await next(caller, 'call:ended');
  assert.equal(ended.reason, 'no-answer');
  assert.equal((await callsOf(tokenB))[0].status, 'missed');
  assert.deepEqual((await get('/api/calls/limit', tokenB)).body, { used: 0, limit: 2 });
  const { rows } = await pool.query("SELECT title FROM notifications WHERE user_id = 1 AND kind = 'alert'");
  assert.equal(rows[0].title, 'Missed call about TN01AB1234');

  const inc = next(owner, 'call:incoming');
  await post('/api/calls/connect', { vehicleId: '1' }, tokenB);
  const declined = next(caller, 'call:ended');
  owner.emit('call:decline', { callId: (await inc).callId });
  assert.equal((await declined).reason, 'declined');
  owner.close(); caller.close();
});

test('webrtc call: owner offline is missed without using a call; own vehicle, bad ids and limit enforced', async () => {
  const r = await post('/api/calls/connect', { vehicleId: '1' }, tokenB);
  assert.equal(r.status, 409);
  assert.match(r.body.message, /isn't available/);
  assert.equal((await callsOf(tokenA))[0].status, 'missed');
  assert.deepEqual((await get('/api/calls/limit', tokenB)).body, { used: 0, limit: 2 });

  assert.equal((await post('/api/calls/connect', { vehicleId: '1' }, tokenA)).status, 400); // own vehicle
  assert.equal((await post('/api/calls/connect', { vehicleId: 'abc' }, tokenB)).status, 400);
  assert.equal((await post('/api/calls/connect', { vehicleId: '999' }, tokenB)).status, 404);
  await pool.query('UPDATE call_limits SET used = limit_total WHERE user_id = 2');
  assert.equal((await post('/api/calls/connect', { vehicleId: '1' }, tokenB)).status, 403);
  const anon = await fetch(base + '/api/calls/connect', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"vehicleId":"1"}' });
  assert.equal(anon.status, 401);
});

test('webrtc call: strangers cannot accept, signal into or hang up someone else\'s call', async () => {
  await pool.query("INSERT INTO users (mobile_number, country_code, name) VALUES ('9000000001','+91','Eve')");
  const { rows } = await pool.query('SELECT * FROM users WHERE id = 3');
  const eve = sock(signToken(rows[0])), owner = sock(tokenA), caller = sock(tokenB);
  await connected(eve, owner, caller);
  const inc = next(owner, 'call:incoming');
  await post('/api/calls/connect', { vehicleId: '1' }, tokenB);
  const { callId } = await inc;
  let leaked = false;
  caller.on('call:accepted', () => { leaked = true; });
  owner.on('call:signal', () => { leaked = true; });
  eve.emit('call:accept', { callId });
  eve.emit('call:signal', { callId, data: { type: 'offer', sdp: 'x' } });
  eve.emit('call:hangup', { callId });
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(leaked, false);
  const ended = next(caller, 'call:ended');
  owner.emit('call:decline', { callId });
  assert.equal((await ended).reason, 'declined'); // the call was still alive until the real owner declined
  eve.close(); owner.close(); caller.close();
});
