-- Email sign-in: users can sign in with an email address (OTP sent by email). Mobile stays supported but optional.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(254);
ALTER TABLE users ALTER COLUMN mobile_number DROP NOT NULL;
ALTER TABLE users ALTER COLUMN country_code DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users (lower(email)) WHERE email IS NOT NULL;
DO $$ BEGIN
  ALTER TABLE users ADD CONSTRAINT users_has_identity CHECK (email IS NOT NULL OR mobile_number IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- An OTP is sent to either an email or a mobile number.
ALTER TABLE otp_verifications ADD COLUMN IF NOT EXISTS email VARCHAR(254);
ALTER TABLE otp_verifications ALTER COLUMN mobile_number DROP NOT NULL;
CREATE INDEX IF NOT EXISTS otp_email_created_idx ON otp_verifications (email, created_at DESC) WHERE email IS NOT NULL;
