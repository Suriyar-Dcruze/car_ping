import rateLimit from 'express-rate-limit';
import { config } from '../config.js';

const make = (windowMs, limit, message) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({ success: false, message }),
  });

// Per-IP limits (per-email/mobile limits live in services/otp.js, backed by the DB)
export const otpRequestLimiter = make(15 * 60_000, config.ipLimits.request, 'Too many OTP requests. Please try again later');
export const otpVerifyLimiter = make(15 * 60_000, config.ipLimits.verify, 'Too many attempts. Please try again later');
