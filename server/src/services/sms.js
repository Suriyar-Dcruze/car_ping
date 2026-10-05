import { config } from '../config.js';

async function sendTwilio(to, body) {
  const { sid, token, from } = config.twilio;
  if (!sid || !token || !from) throw new Error('Twilio is not configured');
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: to, From: from, Body: body }),
  });
  if (!res.ok) throw new Error(`SMS provider error ${res.status}`);
}

// Test-only sink so automated tests can read the OTP without logging it.
export const testOutbox = new Map();

export async function sendOtpSms(mobile, otp) {
  const body = `${otp} is your Carping verification code. It expires in 5 minutes. Do not share it.`;
  if (config.smsProvider === 'twilio') return sendTwilio(mobile, body);
  if (config.isProd) throw new Error('No SMS provider configured');
  if (config.smsProvider === 'memory') return void testOutbox.set(mobile, otp);
  // Dev only: never reachable in production (config.js rejects it).
  console.log(`[DEV SMS] to ${mobile}: ${body}`);
}
