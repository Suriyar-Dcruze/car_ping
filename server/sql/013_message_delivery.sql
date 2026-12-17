-- Delivery receipts: set when the recipient's app has received the message (one tick = sent, two = delivered, blue = read).
ALTER TABLE messages ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;
-- Messages that were already read count as delivered.
UPDATE messages SET delivered_at = read_at WHERE delivered_at IS NULL AND read_at IS NOT NULL;
-- The sender's own id for a message (random, made by the app). Re-sending the same one (a retry, or a reconnect
-- after the first try actually arrived) returns the stored message instead of posting it twice.
ALTER TABLE messages ADD COLUMN IF NOT EXISTS client_id VARCHAR(64);
CREATE UNIQUE INDEX IF NOT EXISTS messages_sender_client_idx ON messages (sender_id, client_id) WHERE client_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS messages_undelivered_idx ON messages (sender_id) WHERE delivered_at IS NULL;
