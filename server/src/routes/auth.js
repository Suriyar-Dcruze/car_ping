import { Router } from 'express';
import { z } from 'zod';
import { parseMobile } from '../utils/phone.js';
import { parseEmail } from '../utils/email.js';
import { ApiError } from '../utils/errors.js';
import { issueOtp, verifyOtp, emailIdentity, mobileIdentity } from '../services/otp.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import { otpRequestLimiter, otpVerifyLimiter } from '../middleware/rateLimit.js';

const router = Router();

// Sign in with { email } (the app's default) or { mobile }.
const identityOf = (body) => {
  if (body && 'email' in body) {
    const email = parseEmail(body.email);
    if (!email) throw new ApiError(400, 'Please enter a valid email address');
    return emailIdentity(email);
  }
  const parsed = parseMobile(z.object({ mobile: z.string() }).safeParse(body).data?.mobile);
  if (!parsed) throw new ApiError(400, 'Please enter a valid mobile number');
  return mobileIdentity(parsed);
};

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

router.post('/request-otp', otpRequestLimiter, wrap(async (req, res) => {
  const meta = await issueOtp(identityOf(req.body));
  res.json({ success: true, message: 'OTP sent successfully', ...meta });
}));

router.post('/resend-otp', otpRequestLimiter, wrap(async (req, res) => {
  const meta = await issueOtp(identityOf(req.body));
  res.json({ success: true, message: 'OTP resent successfully', ...meta });
}));

router.post('/verify-otp', otpVerifyLimiter, wrap(async (req, res) => {
  const id = identityOf(req.body);
  const otp = req.body?.otp;
  if (typeof otp !== 'string' || !/^\d{6}$/.test(otp)) throw new ApiError(400, 'Incorrect OTP');
  const user = await verifyOtp(id, otp);
  // profileComplete=false tells the app to show "Create your account" (new user, or one who never set a name).
  res.json({ success: true, message: 'OTP verified successfully', token: signToken(user), profileComplete: !!user.name });
}));

// Session check for the app on launch (and a template for future authenticated routes)
router.get('/me', requireAuth, (req, res) => {
  const { id, mobile_number, country_code, email, is_verified, name } = req.user;
  res.json({
    success: true,
    user: { id, email: email ?? null, mobile: mobile_number ? country_code + mobile_number : null, isVerified: is_verified, name: name ?? null, profileComplete: !!name },
  });
});

export default router;
