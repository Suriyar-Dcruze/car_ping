-- Sticker artwork style per order line: classic | skull | monster | neon (see server/src/services/sticker.js).
ALTER TABLE sticker_order_items ADD COLUMN IF NOT EXISTS style VARCHAR(12) NOT NULL DEFAULT 'classic';
