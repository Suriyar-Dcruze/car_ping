process.env.SMS_PROVIDER = 'memory';
process.env.IP_LIMIT_REQUEST = '100000';
process.env.IP_LIMIT_VERIFY = '100000';
process.env.MESSAGE_LIMIT_PER_MIN = '30';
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

// A = vehicle owner, B = someone who found the vehicle, C = a stranger
let server, base, tokenA, tokenB, tokenC;
const req = async (method, path, token, body) => {
  const r = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, body: await r.json() };
};
const get = (p, t) => req('GET', p, t);
const post = (p, b, t) => req('POST', p, t, b);
const sock = (token) => connectSocket(base, { auth: { token }, transports: ['websocket'], reconnection: false });
const connected = (...ss) => Promise.all(ss.map((x) => new Promise((r) => x.on('connect', r))));
const next = (x, ev) => new Promise((r) => x.once(ev, r));
const notificationsOf = async (token) => (await get('/api/notifications', token)).body.items;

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
    `INSERT INTO users (mobile_number, country_code, name) VALUES ('9876543210','+91','John Doe'), ('9123456780','+91','Priya Kumar'), ('9000000001','+91',NULL) RETURNING *`);
  [tokenA, tokenB, tokenC] = rows.map(signToken);
  await pool.query(`INSERT INTO vehicles (user_id, registration_number, make, model) VALUES (1,'TN01AB1234','Honda','City'), (2,'KA05MN9999','Tata','Nexon')`);
});

test('messages endpoints require auth', async () => {
  for (const p of ['/api/messages', '/api/messages/unread', '/api/messages/1', '/api/messages/1/messages']) {
    assert.equal((await get(p)).status, 401, p);
  }
});

test('start a thread: reused per vehicle+person, masked names, no numbers; own vehicle and bad ids rejected', async () => {
  const r = await post('/api/messages', { vehicleId: '1' }, tokenB);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.conversation, {
    id: '1', vehicle: { id: '1', registrationNumber: 'TN01AB1234' }, role: 'starter', peerLabel: 'J*** D**', lastMessage: null, unread: 0,
  });
  assert.equal((await post('/api/messages', { vehicleId: '1' }, tokenB)).body.conversation.id, '1'); // same thread again
  assert.notEqual((await post('/api/messages', { vehicleId: '1' }, tokenC)).body.conversation.id, '1'); // different person, own thread
  assert.equal((await post('/api/messages', { vehicleId: '1' }, tokenA)).status, 400);
  assert.equal((await post('/api/messages', { vehicleId: '999' }, tokenB)).status, 404);
  assert.equal((await post('/api/messages', { vehicleId: 'x' }, tokenB)).status, 400);
  // Empty threads don't clutter the inbox.
  assert.deepEqual((await get('/api/messages', tokenA)).body.conversations, []);
  assert.ok(!JSON.stringify(r.body).match(/9876543210|9123456780/));
});

test('chat: live delivery both ways, unread counts, read receipts, inbox order, no numbers leaked', async () => {
  const a = sock(tokenA), b = sock(tokenB);
  await connected(a, b);
  const conv = (await post('/api/messages', { vehicleId: '1' }, tokenB)).body.conversation;

  const aGot = next(a, 'message:new');
  const sent = await post(`/api/messages/${conv.id}/messages`, { body: '  Please move your car, it is blocking my gate  ' }, tokenB);
  assert.equal(sent.status, 200);
  assert.equal(sent.body.message.body, 'Please move your car, it is blocking my gate');
  assert.equal(sent.body.message.fromMe, true);
  const live = await aGot;
  assert.equal(live.conversationId, conv.id);
  assert.equal(live.message.fromMe, false);
  assert.equal(live.message.body, 'Please move your car, it is blocking my gate');

  assert.equal((await get('/api/messages/unread', tokenA)).body.count, 1);
  const inbox = (await get('/api/messages', tokenA)).body.conversations;
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].role, 'owner');
  assert.equal(inbox[0].peerLabel, 'P**** K****');
  assert.equal(inbox[0].unread, 1);
  assert.equal(inbox[0].lastMessage.fromMe, false);

  // Owner opens the thread -> it's read, and the sender is told.
  const bRead = next(b, 'message:read');
  const thread = await get(`/api/messages/${conv.id}/messages`, tokenA);
  assert.equal(thread.body.messages.length, 1);
  assert.equal(thread.body.hasMore, false);
  assert.equal((await bRead).conversationId, conv.id);
  assert.equal((await get('/api/messages/unread', tokenA)).body.count, 0);
  assert.equal((await get(`/api/messages/${conv.id}/messages`, tokenB)).body.messages[0].read, true);

  const bGot = next(b, 'message:new');
  await post(`/api/messages/${conv.id}/messages`, { body: 'On my way, 2 minutes' }, tokenA);
  assert.equal((await bGot).message.body, 'On my way, 2 minutes');
  const all = (await get(`/api/messages/${conv.id}/messages`, tokenB)).body.messages;
  assert.deepEqual(all.map((m) => [m.body, m.fromMe]), [['Please move your car, it is blocking my gate', true], ['On my way, 2 minutes', false]]);
  // Both sides online: no bell notifications.
  assert.equal((await notificationsOf(tokenA)).length, 0);
  assert.ok(!JSON.stringify(all).match(/9876543210|9123456780/));
  a.close(); b.close();
});

test('owner offline: one notification per unread streak', async () => {
  const conv = (await post('/api/messages', { vehicleId: '1' }, tokenB)).body.conversation;
  await post(`/api/messages/${conv.id}/messages`, { body: 'Hi' }, tokenB);
  await post(`/api/messages/${conv.id}/messages`, { body: 'Your lights are on' }, tokenB);
  let n = await notificationsOf(tokenA);
  assert.equal(n.length, 1);
  assert.equal(n[0].title, 'New message about TN01AB1234');
  assert.ok(!n[0].body.includes('Priya'));
  await get(`/api/messages/${conv.id}/messages`, tokenA); // read
  await post(`/api/messages/${conv.id}/messages`, { body: 'Still there?' }, tokenB);
  n = await notificationsOf(tokenA);
  assert.equal(n.length, 2);
});

test('strangers cannot read, post to or mark a thread they are not in', async () => {
  const conv = (await post('/api/messages', { vehicleId: '1' }, tokenB)).body.conversation;
  await post(`/api/messages/${conv.id}/messages`, { body: 'Hello' }, tokenB);
  assert.equal((await get(`/api/messages/${conv.id}`, tokenC)).status, 404);
  assert.equal((await get(`/api/messages/${conv.id}/messages`, tokenC)).status, 404);
  assert.equal((await post(`/api/messages/${conv.id}/messages`, { body: 'hijack' }, tokenC)).status, 404);
  assert.equal((await post(`/api/messages/${conv.id}/read`, {}, tokenC)).status, 404);
  assert.equal((await get('/api/messages/unread', tokenA)).body.count, 1); // still unread
  assert.deepEqual((await get('/api/messages', tokenC)).body.conversations, []);
});

test('message validation, paging and rate limit', async () => {
  const conv = (await post('/api/messages', { vehicleId: '1' }, tokenB)).body.conversation;
  for (const body of ['', '   ', 'x'.repeat(1001), 42, null]) {
    assert.equal((await post(`/api/messages/${conv.id}/messages`, { body }, tokenB)).status, 400, String(body));
  }
  assert.equal((await post(`/api/messages/${conv.id}/messages`, { body: 'x'.repeat(1000) }, tokenB)).status, 200);
  // Paging: seed 60 messages directly, read back newest 50 then the rest.
  await pool.query(`INSERT INTO messages (conversation_id, sender_id, body) SELECT $1, 1, 'm' || g FROM generate_series(1, 60) g`, [conv.id]);
  const p1 = (await get(`/api/messages/${conv.id}/messages`, tokenB)).body;
  assert.equal(p1.messages.length, 50);
  assert.equal(p1.hasMore, true);
  assert.equal(p1.messages.at(-1).body, 'm60');
  const p2 = (await get(`/api/messages/${conv.id}/messages?before=${p1.messages[0].id}`, tokenB)).body;
  assert.equal(p2.messages.length, 11);
  assert.equal(p2.hasMore, false);
  // Rate limit (30/min in tests), keyed per user: a fresh user so earlier tests' sends don't count.
  const { rows } = await pool.query(`INSERT INTO users (id, mobile_number, country_code, name) VALUES (900, '9000000900', '+91', 'Rate Test') RETURNING *`);
  const tokenR = signToken(rows[0]);
  const rc = (await post('/api/messages', { vehicleId: '1' }, tokenR)).body.conversation;
  let last;
  for (let i = 0; i < 31; i++) last = await post(`/api/messages/${rc.id}/messages`, { body: 'spam ' + i }, tokenR);
  assert.equal(last.status, 429);
});
