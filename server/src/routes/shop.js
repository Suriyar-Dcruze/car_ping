import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { pool } from '../db.js';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { ApiError } from '../utils/errors.js';
import { assertClean } from '../services/moderation.js';
import { notify } from '../services/notify.js';
import { ACCENTS, BACKGROUNDS, checkScan, isAccent, isBackground, isStyle, renderSticker, STYLES } from '../services/sticker.js';

const styleName = (id) => STYLES.find((s) => s.id === id)?.name ?? 'chosen';

/**
 * Shop: colourful QR stickers, paid cash on delivery.
 * - "vehicle" stickers carry one of the buyer's vehicles' existing eTag (plate printed on it), ready to use.
 * - "blank" stickers each get a fresh code that the buyer (or anyone they give it to) activates with Activate QR.
 * Prices come from config and are copied onto the order, so a later price change never alters an order.
 */
const router = Router();
router.use(requireAuth);
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

export const ORDER_STATUSES = ['placed', 'printed', 'shipped', 'delivered', 'cancelled'];
const MAX_LINES = 10;
const MAX_COPIES = 20; // per order, all lines together
const paise = (rupees) => Math.round(rupees * 100);

export const orderNumber = (id) => `CP${String(id).padStart(6, '0')}`;

/** Order (with its lines) as the app and admin see it. */
export const toOrder = (o, items) => ({
  id: String(o.id),
  number: orderNumber(o.id),
  status: o.status,
  paymentMethod: o.payment_method,
  subtotal: o.subtotal_paise / 100,
  delivery: o.delivery_paise / 100,
  total: o.total_paise / 100,
  address: { name: o.ship_name, phone: o.ship_phone, line1: o.ship_line1, city: o.ship_city, state: o.ship_state, pincode: o.ship_pincode },
  createdAt: o.created_at,
  statusChangedAt: o.status_changed_at,
  items: items.map((i) => ({
    id: String(i.id),
    kind: i.kind,
    vehicleId: i.vehicle_id ? String(i.vehicle_id) : null,
    registration: i.registration,
    code: i.etag_code,
    codes: i.codes ?? [],
    quantity: i.quantity,
    style: i.style ?? 'classic',
    background: i.background,
    accent: i.accent,
    unitPrice: i.unit_paise / 100,
  })),
});

export async function loadOrders(where, params) {
  const { rows: orders } = await pool.query(`SELECT * FROM sticker_orders WHERE ${where} ORDER BY created_at DESC LIMIT 100`, params);
  if (!orders.length) return [];
  const { rows: items } = await pool.query('SELECT * FROM sticker_order_items WHERE order_id = ANY($1) ORDER BY id', [orders.map((o) => o.id)]);
  return orders.map((o) => toOrder(o, items.filter((i) => String(i.order_id) === String(o.id))));
}

const deliveryFor = (subtotalRupees) => (subtotalRupees >= config.shop.freeDeliveryFrom ? 0 : config.shop.deliveryFee);

// Prices, colours and limits for the shop screen.
router.get('/catalog', (_req, res) => {
  res.json({
    products: [
      { kind: 'vehicle', title: 'Vehicle QR sticker', subtitle: 'Your vehicle’s eTag and number plate, ready to stick on', price: config.shop.vehicleSticker },
      { kind: 'blank', title: 'Blank QR stickers', subtitle: 'Fresh stickers to activate later on any vehicle', price: config.shop.blankSticker },
    ],
    styles: STYLES,
    backgrounds: BACKGROUNDS,
    accents: ACCENTS,
    delivery: { fee: config.shop.deliveryFee, freeFrom: config.shop.freeDeliveryFrom },
    maxCopies: MAX_COPIES,
    paymentMethods: ['cod'],
    linkBase: config.etagLinkUrl,
  });
});

const previewLimiter = rateLimit({
  windowMs: 60_000,
  limit: 240,
  keyGenerator: (req) => `stk${req.user.id}`,
  validate: { keyGeneratorIpFallback: false },
  handler: (_req, res) => res.status(429).json({ success: false, message: 'Too many previews. Please wait a moment' }),
});

/**
 * Live preview: the exact SVG that would be printed. ?style&background&accent&code&label (code/label optional:
 * a sample code is shown for blank stickers). The app shows this in the Shop, the cart and My orders.
 */
router.get('/sticker', previewLimiter, (req, res) => {
  const style = isStyle(req.query.style) ? req.query.style : 'classic';
  const background = String(req.query.background ?? '').toUpperCase();
  const accent = String(req.query.accent ?? '').toUpperCase();
  if (!isBackground(background) || !isAccent(accent)) throw new ApiError(400, 'Please choose the sticker colours from the list');
  const code = /^CRP-[A-Z0-9]{4,20}$/.test(String(req.query.code ?? '')) ? String(req.query.code) : 'CRP-SAMPLE00';
  const label = /^[A-Z0-9 -]{1,16}$/.test(String(req.query.label ?? '')) ? String(req.query.label) : code;
  res.set('Cache-Control', 'private, max-age=3600').type('image/svg+xml').send(renderSticker({ code, label, background, accent, style }).svg);
});

router.get('/orders', wrap(async (req, res) => {
  res.json({ orders: await loadOrders('user_id = $1', [req.user.id]) });
}));

const orderLimiter = rateLimit({
  windowMs: 60 * 60_000,
  limit: 10,
  keyGenerator: (req) => `shop${req.user.id}`,
  validate: { keyGeneratorIpFallback: false },
  handler: (_req, res) => res.status(429).json({ success: false, message: 'Too many orders in a short time. Please try again later' }),
});

const text = (v, max, label) => {
  const s = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  if (!s || s.length > max) throw new ApiError(400, `Please enter ${label}`);
  assertClean(s, label[0].toUpperCase() + label.slice(1));
  return s;
};

function parseAddress(a = {}) {
  const phone = String(a.phone ?? '').replace(/[\s-]/g, '').replace(/^(\+91|0)/, '');
  if (!/^[6-9]\d{9}$/.test(phone)) throw new ApiError(400, 'Please enter a valid 10-digit mobile number for delivery');
  const pincode = String(a.pincode ?? '').trim();
  if (!/^[1-9]\d{5}$/.test(pincode)) throw new ApiError(400, 'Please enter a valid 6-digit pincode');
  return {
    name: text(a.name, 80, 'the receiver’s name'),
    phone,
    line1: text(a.line1, 250, 'the delivery address'),
    city: text(a.city, 60, 'the city'),
    state: text(a.state, 60, 'the state'),
    pincode,
  };
}

// Places an order. Body: { items: [{ kind, vehicleId?, quantity, background, accent }], address: {...}, paymentMethod: 'cod' }
router.post('/orders', orderLimiter, wrap(async (req, res) => {
  const raw = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!raw.length) throw new ApiError(400, 'Your cart is empty');
  if (raw.length > MAX_LINES) throw new ApiError(400, `You can order up to ${MAX_LINES} designs at a time`);
  if ((req.body?.paymentMethod ?? 'cod') !== 'cod') throw new ApiError(400, 'Only cash on delivery is available right now');
  const address = parseAddress(req.body?.address);

  const lines = raw.map((it) => {
    const kind = it?.kind === 'vehicle' || it?.kind === 'blank' ? it.kind : null;
    if (!kind) throw new ApiError(400, 'Please choose a sticker type');
    const quantity = Number(it.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) throw new ApiError(400, 'Please choose how many stickers you need');
    const background = String(it.background ?? '').toUpperCase();
    const accent = String(it.accent ?? '').toUpperCase();
    if (!isBackground(background) || !isAccent(accent)) throw new ApiError(400, 'Please choose the sticker colours from the list');
    const vehicleId = kind === 'vehicle' ? String(it.vehicleId ?? '') : null;
    if (kind === 'vehicle' && !/^\d{1,18}$/.test(vehicleId)) throw new ApiError(400, 'Please choose the vehicle for the sticker');
    const style = it.style ?? 'classic';
    if (!isStyle(style)) throw new ApiError(400, 'Please choose a sticker style from the list');
    return { kind, quantity, background, accent, vehicleId, style };
  });
  const copies = lines.reduce((n, l) => n + l.quantity, 0);
  if (copies > MAX_COPIES) throw new ApiError(400, `You can order up to ${MAX_COPIES} stickers at a time`);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Vehicle stickers: the vehicle must be the buyer's and have an active eTag.
    for (const l of lines.filter((x) => x.kind === 'vehicle')) {
      const { rows } = await client.query(
        `SELECT v.registration_number, e.code FROM vehicles v
           LEFT JOIN etags e ON e.vehicle_id = v.id AND e.status = 'active'
          WHERE v.id = $1 AND v.user_id = $2 ORDER BY e.assigned_at DESC NULLS LAST LIMIT 1`,
        [l.vehicleId, req.user.id]);
      if (!rows[0]) throw new ApiError(404, 'That vehicle was not found in your account');
      if (!rows[0].code) throw new ApiError(400, `${rows[0].registration_number} has no active eTag yet. Activate a QR for it first`);
      l.registration = rows[0].registration_number;
      l.code = rows[0].code;
      l.unit = config.shop.vehicleSticker;
      // Never sell a sticker a phone can't read: decode the artwork before accepting it.
      if (!checkScan({ code: l.code, label: l.registration, background: l.background, accent: l.accent, style: l.style })) {
        throw new ApiError(422, `The ${styleName(l.style)} style doesn't scan reliably for ${l.registration} with these colours. Please pick another style or colour`);
      }
    }
    // Blank stickers: one fresh, unassigned code per copy (a code whose artwork wouldn't scan is skipped).
    for (const l of lines.filter((x) => x.kind === 'blank')) {
      l.codes = [];
      l.unit = config.shop.blankSticker;
      for (let tries = 0; l.codes.length < l.quantity; tries++) {
        if (tries > l.quantity * 5) throw new ApiError(422, `The ${styleName(l.style)} style doesn't scan reliably with these colours. Please pick another style or colour`);
        const code = `CRP-${randomBytes(4).toString('hex').toUpperCase()}`;
        if (!checkScan({ code, label: code, background: l.background, accent: l.accent, style: l.style })) continue;
        const { rowCount } = await client.query('INSERT INTO etags (code) VALUES ($1) ON CONFLICT DO NOTHING', [code]);
        if (rowCount) l.codes.push(code);
      }
    }
    const subtotal = lines.reduce((n, l) => n + l.unit * l.quantity, 0);
    const delivery = deliveryFor(subtotal);
    const { rows: [order] } = await client.query(
      `INSERT INTO sticker_orders (user_id, subtotal_paise, delivery_paise, total_paise, ship_name, ship_phone, ship_line1, ship_city, ship_state, ship_pincode)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [req.user.id, paise(subtotal), paise(delivery), paise(subtotal + delivery), address.name, address.phone, address.line1, address.city, address.state, address.pincode]);
    const items = [];
    for (const l of lines) {
      const { rows } = await client.query(
        `INSERT INTO sticker_order_items (order_id, kind, vehicle_id, registration, etag_code, codes, quantity, background, accent, unit_paise, style)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
        [order.id, l.kind, l.vehicleId, l.registration ?? null, l.code ?? null, l.codes ?? [], l.quantity, l.background, l.accent, paise(l.unit), l.style]);
      items.push(rows[0]);
    }
    await client.query('COMMIT');
    await notify(req.user.id, 'notification', `Order ${orderNumber(order.id)} placed`,
      `${copies} QR sticker${copies === 1 ? '' : 's'} · ₹${subtotal + delivery} cash on delivery. We'll let you know when it ships.`);
    res.json({ success: true, order: toOrder(order, items) });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}));

/** Cancels an order and frees its blank sticker codes (only codes nobody has activated). */
export async function cancelOrder(orderId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [o] } = await client.query(
      `UPDATE sticker_orders SET status = 'cancelled', updated_at = now(), status_changed_at = now()
        WHERE id = $1 AND status IN ('placed', 'printed') RETURNING *`, [orderId]);
    if (o) {
      await client.query(
        `DELETE FROM etags WHERE user_id IS NULL AND status = 'inactive'
            AND code IN (SELECT unnest(codes) FROM sticker_order_items WHERE order_id = $1)`, [orderId]);
    }
    await client.query('COMMIT');
    return o ?? null;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

// The buyer can cancel until the order has been printed.
router.post('/orders/:id/cancel', wrap(async (req, res) => {
  if (!/^\d{1,18}$/.test(req.params.id)) throw new ApiError(404, 'Order not found');
  const { rows: [o] } = await pool.query('SELECT status FROM sticker_orders WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
  if (!o) throw new ApiError(404, 'Order not found');
  if (o.status !== 'placed') throw new ApiError(409, 'This order is already being printed or shipped, so it can’t be cancelled here. Please contact support');
  await cancelOrder(req.params.id);
  const [order] = await loadOrders('id = $1', [req.params.id]);
  res.json({ success: true, order });
}));

export default router;
