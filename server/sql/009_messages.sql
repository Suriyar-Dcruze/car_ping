-- Private in-app chat between someone who found a vehicle and its owner. Phone numbers are never involved.
CREATE TABLE IF NOT EXISTS conversations (
  id              BIGSERIAL PRIMARY KEY,
  vehicle_id      BIGINT REFERENCES vehicles(id) ON DELETE SET NULL,
  registration    VARCHAR(15) NOT NULL,               -- kept so the thread still reads right if the vehicle is removed
  owner_id        BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  starter_id      BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- One thread per (vehicle, person contacting its owner)
CREATE UNIQUE INDEX IF NOT EXISTS conversations_vehicle_starter_idx ON conversations (vehicle_id, starter_id);
CREATE INDEX IF NOT EXISTS conversations_owner_idx ON conversations (owner_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS conversations_starter_idx ON conversations (starter_id, last_message_at DESC);

CREATE TABLE IF NOT EXISTS messages (
  id              BIGSERIAL PRIMARY KEY,
  conversation_id BIGINT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body            VARCHAR(1000) NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at         TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS messages_conversation_idx ON messages (conversation_id, id DESC);
CREATE INDEX IF NOT EXISTS messages_unread_idx ON messages (conversation_id, sender_id) WHERE read_at IS NULL;
