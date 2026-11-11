import crypto from 'node:crypto';
import { pool } from '../db.js';
import { config } from '../config.js';
import { ApiError } from '../utils/errors.js';
import { sendOtpSms } from './sms.js';

const hashOtp = (mobile, otp) =>
  crypto.createHmac('sha256', config.otpPepper).update(`${mobile}:${otp}`).digest('hex');

const generateOtp = () => String(crypto.randomInt(0, 1_000_000)).padStart(config.otp.length, '0');

const safeEqualHex = (a, b) => crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));

export async function findActiveUser(parsed) {
  const { rows } = await pool.query(
    'SELECT * FROM users WHERE country_code = $1 AND mobile_number = $2 AND is_active = TRUE',
    [parsed.countryCode, parsed.national],
  );
  return rows[0] || null;
}

/**
 * Sign-up and sign-in share one flow: a number we have never seen gets an account created here (unverified,
 * no name yet); it becomes a real account once the OTP is verified and the user completes their profile.
 * Deactivated accounts are refused and never re-opened.
 */
async function findOrCreateUser(parsed) {
  const { rows } = await pool.query(
    `INSERT INTO users (mobile_number, country_code) VALUES ($1, $2)
     ON CONFLICT (country_code, mobile_number) DO UPDATE SET updated_at = users.updated_at
     RETURNING *`,
    [parsed.national, parsed.countryCode],
  );
  const user = rows[0];
  if (!user.is_active) throw new ApiError(403, 'This account has been deactivated. Please contact Carping support');
  return user;
}

/** Issues a fresh OTP, invalidating any previous one. Enforces cooldown + hourly cap. */
export async function issueOtp(parsed) {
  const user = await findOrCreateUser(parsed);

  const client = await pool.connect();
  let row;
  const otp = generateOtp();
  try {
    await client.query('BEGIN');
    // Serialize concurrent requests for the same user (prevents duplicate/parallel OTPs)
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [user.id]);

    const { rows: stats } = await client.query(
      `SELECT count(*) FILTER (WHERE created_at > now() - interval '1 hour')::int AS last_hour,
              EXTRACT(EPOCH FROM (now() - max(created_at)))::float AS since_last
       FROM otp_verifications WHERE mobile_number = $1`,
      [parsed.e164],
    );
    const { last_hour, since_last } = stats[0];
    if (last_hour >= config.otp.maxRequestsPerHour) {
      throw new ApiError(429, 'Too many OTP requests. Please try again later');
    }
    if (since_last !== null && since_last < config.otp.resendCooldownSeconds) {
      const retryAfter = Math.ceil(config.otp.resendCooldownSeconds - since_last);
      throw new ApiError(429, `Please wait ${retryAfter} seconds before requesting another OTP`, { retryAfter });
    }

    await client.query(
      `UPDATE otp_verifications SET expires_at = now()
       WHERE mobile_number = $1 AND is_verified = FALSE AND expires_at > now()`,
      [parsed.e164],
    );
    const { rows } = await client.query(
      `INSERT INTO otp_verifications (user_id, mobile_number, otp_hash, expires_at)
       VALUES ($1, $2, $3, now() + make_interval(secs => $4))
       RETURNING id, expires_at`,
      [user.id, parsed.e164, hashOtp(parsed.e164, otp), config.otp.ttlSeconds],
    );
    row = rows[0];
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }

  try {
    await sendOtpSms(parsed.e164, otp);
  } catch (e) {
    // Delivery failed: kill the OTP so the user isn't left with an unreachable code.
    await pool.query('UPDATE otp_verifications SET expires_at = now() WHERE id = $1', [row.id]);
    console.error('SMS delivery failed:', e.message);
    throw new ApiError(502, 'Unable to send OTP right now. Please try again');
  }

  return {
    expiresAt: row.expires_at.toISOString(),
    expiresIn: config.otp.ttlSeconds,
    resendIn: config.otp.resendCooldownSeconds,
  };
}

/** Verifies an OTP. Returns the user on success. */
export async function verifyOtp(parsed, otp) {
  const user = await findActiveUser(parsed);
  // Same response as an expired OTP so verify can't be used to enumerate users.
  if (!user) throw new ApiError(400, 'OTP has expired. Please request a new OTP');

  const { rows } = await pool.query(
    `SELECT * FROM otp_verifications
     WHERE mobile_number = $1 AND is_verified = FALSE
     ORDER BY created_at DESC LIMIT 1`,
    [parsed.e164],
  );
  const rec = rows[0];
  if (!rec || rec.expires_at <= new Date()) {
    throw new ApiError(400, 'OTP has expired. Please request a new OTP');
  }
  if (rec.attempt_count >= config.otp.maxAttempts) {
    throw new ApiError(429, 'Too many attempts. Please request a new OTP');
  }

  if (!safeEqualHex(rec.otp_hash, hashOtp(parsed.e164, otp))) {
    // Atomic increment; invalidate the OTP when the limit is reached.
    const { rows: upd } = await pool.query(
      `UPDATE otp_verifications
       SET attempt_count = attempt_count + 1,
           expires_at = CASE WHEN attempt_count + 1 >= $2 THEN now() ELSE expires_at END
       WHERE id = $1 AND is_verified = FALSE RETURNING attempt_count`,
      [rec.id, config.otp.maxAttempts],
    );
    if (upd[0] && upd[0].attempt_count >= config.otp.maxAttempts) {
      throw new ApiError(429, 'Too many attempts. Please request a new OTP');
    }
    throw new ApiError(400, 'Incorrect OTP', {
      attemptsRemaining: upd[0] ? config.otp.maxAttempts - upd[0].attempt_count : 0,
    });
  }

  // Single-use: only one concurrent request can flip is_verified.
  const { rowCount } = await pool.query(
    `UPDATE otp_verifications SET is_verified = TRUE, verified_at = now()
     WHERE id = $1 AND is_verified = FALSE AND expires_at > now() AND attempt_count < $2`,
    [rec.id, config.otp.maxAttempts],
  );
  if (!rowCount) throw new ApiError(400, 'OTP has expired. Please request a new OTP');

  const { rows: u } = await pool.query(
    `UPDATE users SET is_verified = TRUE, last_login_at = now(), updated_at = now()
     WHERE id = $1 RETURNING *`,
    [user.id],
  );
  return u[0];
}
