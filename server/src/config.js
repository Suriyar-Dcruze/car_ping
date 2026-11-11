import 'dotenv/config';

const isProd = process.env.NODE_ENV === 'production';

function required(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var ${name}`);
  return v;
}

export const config = {
  isProd,
  port: Number(process.env.PORT || 4100),
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: required('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '30d',
  otpPepper: required('OTP_PEPPER'),
  smsProvider: process.env.SMS_PROVIDER || 'console',
  // In-app WebRTC calls: how long the owner's app rings, and an optional TURN relay for strict mobile networks
  callRingSeconds: Number(process.env.CALL_RING_SECONDS || 30),
  turn: { url: process.env.TURN_URL, username: process.env.TURN_USERNAME, credential: process.env.TURN_CREDENTIAL },
  // Calls a user gets when they first call (each successful call uses one)
  callLimitDefault: Number(process.env.CALL_LIMIT_DEFAULT || 10),
  twilio: {
    sid: process.env.TWILIO_ACCOUNT_SID,
    token: process.env.TWILIO_AUTH_TOKEN,
    from: process.env.TWILIO_FROM,
  },
  corsOrigins: (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
  trustProxy: Number(process.env.TRUST_PROXY || 0),
  otp: {
    length: 6,
    ttlSeconds: 300,
    resendCooldownSeconds: 30,
    maxAttempts: 5,
    maxRequestsPerHour: 5,
  },
  ipLimits: {
    request: Number(process.env.IP_LIMIT_REQUEST || 20),
    verify: Number(process.env.IP_LIMIT_VERIFY || 30),
    search: Number(process.env.SEARCH_LIMIT_PER_MIN || 20),
    activate: Number(process.env.ACTIVATE_LIMIT_PER_MIN || 10),
    calls: Number(process.env.CALL_LIMIT_PER_MIN || 3),
    messages: Number(process.env.MESSAGE_LIMIT_PER_MIN || 20),
  },
};

if (isProd) {
  if (config.jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 chars in production');
  if (config.smsProvider === 'console' || config.smsProvider === 'memory') throw new Error('SMS_PROVIDER console/memory is not allowed in production');
}
