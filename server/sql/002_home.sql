ALTER TABLE users ADD COLUMN IF NOT EXISTS name VARCHAR(100);

CREATE TABLE IF NOT EXISTS vehicles (
  id                  BIGSERIAL PRIMARY KEY,
  user_id             BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  registration_number VARCHAR(15) NOT NULL UNIQUE,   -- normalized: uppercase, no spaces
  make                VARCHAR(60),
  model               VARCHAR(60),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vehicles_user_idx ON vehicles (user_id);

CREATE TABLE IF NOT EXISTS call_limits (
  user_id     BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  used        INTEGER NOT NULL DEFAULT 0,
  limit_total INTEGER NOT NULL DEFAULT 0,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS etags (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT REFERENCES users(id) ON DELETE SET NULL,
  code        VARCHAR(64) NOT NULL UNIQUE,           -- value encoded in the QR
  status      VARCHAR(20) NOT NULL DEFAULT 'inactive', -- inactive | active
  vehicle_id  BIGINT REFERENCES vehicles(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS etags_user_idx ON etags (user_id);

CREATE TABLE IF NOT EXISTS home_banners (
  id         BIGSERIAL PRIMARY KEY,
  title      VARCHAR(120) NOT NULL,
  subtitle   VARCHAR(200),
  icon       VARCHAR(40) NOT NULL DEFAULT 'shield-checkmark',  -- placeholder illustration key
  image_url  TEXT,                                             -- real artwork when available
  bg_color   VARCHAR(9) NOT NULL DEFAULT '#E0F2FE',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active  BOOLEAN NOT NULL DEFAULT TRUE
);

INSERT INTO home_banners (title, subtitle, icon, bg_color, sort_order)
SELECT * FROM (VALUES
  ('Stay Safe with' || E'\n' || 'Instant Alerts', 'Get notified the moment someone scans your Carping QR.', 'notifications', '#E0F2FE', 1),
  ('Protect Your Vehicle' || E'\n' || 'with Carping', 'Be reachable without sharing your number.', 'shield-checkmark', '#E8F1FF', 2),
  ('Connect with Vehicle Owners' || E'\n' || 'Instantly', 'Reach the owner in seconds, privately.', 'chatbubbles', '#EAF7EE', 3)
) AS v(title, subtitle, icon, bg_color, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM home_banners);
