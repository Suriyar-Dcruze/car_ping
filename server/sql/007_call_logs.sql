CREATE TABLE IF NOT EXISTS call_logs (
  id           BIGSERIAL PRIMARY KEY,
  user_id      BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vehicle_id   BIGINT REFERENCES vehicles(id) ON DELETE SET NULL,
  caller_label VARCHAR(80),                         -- masked/display name of the other party
  direction    VARCHAR(10) NOT NULL DEFAULT 'incoming', -- incoming | outgoing
  status       VARCHAR(10) NOT NULL DEFAULT 'answered', -- answered | missed
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS call_logs_user_idx ON call_logs (user_id, created_at DESC);
