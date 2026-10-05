CREATE TABLE IF NOT EXISTS users (
  id             BIGSERIAL PRIMARY KEY,
  mobile_number  VARCHAR(15) NOT NULL,
  country_code   VARCHAR(5)  NOT NULL,
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  is_verified    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at  TIMESTAMPTZ,
  CONSTRAINT users_mobile_unique UNIQUE (country_code, mobile_number)
);

CREATE TABLE IF NOT EXISTS otp_verifications (
  id             BIGSERIAL PRIMARY KEY,
  user_id        BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mobile_number  VARCHAR(20) NOT NULL,           -- full E.164, e.g. +919876543210
  otp_hash       CHAR(64) NOT NULL,              -- HMAC-SHA256 hex, never plaintext
  expires_at     TIMESTAMPTZ NOT NULL,
  attempt_count  INTEGER NOT NULL DEFAULT 0,
  is_verified    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  verified_at    TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS otp_mobile_created_idx ON otp_verifications (mobile_number, created_at DESC);
CREATE INDEX IF NOT EXISTS otp_user_idx ON otp_verifications (user_id);
