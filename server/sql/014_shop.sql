-- Shop: colourful QR sticker orders, paid cash on delivery. Prices are stored per order (in paise) so later
-- price changes never alter an existing order.
CREATE TABLE IF NOT EXISTS sticker_orders (
  id              BIGSERIAL PRIMARY KEY,
  user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status          VARCHAR(20) NOT NULL DEFAULT 'placed',   -- placed | printed | shipped | delivered | cancelled
  payment_method  VARCHAR(10) NOT NULL DEFAULT 'cod',
  subtotal_paise  INTEGER NOT NULL,
  delivery_paise  INTEGER NOT NULL DEFAULT 0,
  total_paise     INTEGER NOT NULL,
  ship_name       VARCHAR(80) NOT NULL,
  ship_phone      VARCHAR(15) NOT NULL,
  ship_line1      VARCHAR(250) NOT NULL,
  ship_city       VARCHAR(60) NOT NULL,
  ship_state      VARCHAR(60) NOT NULL,
  ship_pincode    VARCHAR(6) NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  status_changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sticker_orders_user_idx ON sticker_orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS sticker_orders_status_idx ON sticker_orders (status, created_at DESC);

-- One line per design. kind 'vehicle': copies of that vehicle's eTag. kind 'blank': `codes` holds one fresh,
-- not-yet-activated sticker code per copy (activated later with Activate QR).
CREATE TABLE IF NOT EXISTS sticker_order_items (
  id            BIGSERIAL PRIMARY KEY,
  order_id      BIGINT NOT NULL REFERENCES sticker_orders(id) ON DELETE CASCADE,
  kind          VARCHAR(10) NOT NULL,                       -- vehicle | blank
  vehicle_id    BIGINT REFERENCES vehicles(id) ON DELETE SET NULL,
  registration  VARCHAR(15),                                -- printed on the sticker; kept if the vehicle is removed
  etag_code     VARCHAR(64),                                -- vehicle stickers: the QR's code
  codes         TEXT[] NOT NULL DEFAULT '{}',               -- blank stickers: one code per copy
  quantity      INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  background    VARCHAR(7) NOT NULL,
  accent        VARCHAR(7) NOT NULL,
  unit_paise    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sticker_order_items_order_idx ON sticker_order_items (order_id);
