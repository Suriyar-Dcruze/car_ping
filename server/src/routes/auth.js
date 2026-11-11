import { Router } from 'express';
import { z } from 'zod';
import { parseMobile } from '../utils/phone.js';
import { ApiError } from '../utils/errors.js';
import { issueOtp, verifyOtp } from '../services/otp.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import { otpRequestLimiter, otpVerifyLimiter } from '../middleware/rateLimit.js';

const router = Router();

const mobileOf = (body) => {
  const parsed = parseMobile(z.object({ mobile: z.string() }).safeParse(body).data?.mobile);
  if (!parsed) throw new ApiError(400, 'Please enter a valid mobile number');
  return parsed;
};

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

router.post('/request-otp', otpRequestLimiter, wrap(async (req, res) => {
  const meta = await issueOtp(mobileOf(req.body));
  res.json({ success: true, message: 'OTP sent successfully', ...meta });
}));

router.post('/resend-otp', otpRequestLimiter, wrap(async (req, res) => {
  const meta = await issueOtp(mobileOf(req.body));
  res.json({ success: true, message: 'OTP resent successfully', ...meta });
}));

router.post('/verify-otp', otpVerifyLimiter, wrap(async (req, res) => {
  const parsed = mobileOf(req.body);
  const otp = req.body?.otp;
  if (typeof otp !== 'string' || !/^\d{6}$/.test(otp)) throw new ApiError(400, 'Incorrect OTP');
  const user = await verifyOtp(parsed, otp);
  // profileComplete=false tells the app to show "Create your account" (new user, or one who never set a name).
  res.json({ success: true, message: 'OTP verified successfully', token: signToken(user), profileComplete: !!user.name });
}));

// Session check for the app on launch (and a template for future authenticated routes)
router.get('/me', requireAuth, (req, res) => {
  const { id, mobile_number, country_code, is_verified, name } = req.user;
  res.json({ success: true, user: { id, mobile: country_code + mobile_number, isVerified: is_verified, name: name ?? null, profileComplete: !!name } });
});

export default router;
