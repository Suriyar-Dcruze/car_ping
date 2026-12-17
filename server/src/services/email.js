import nodemailer from 'nodemailer';
import { config } from '../config.js';

let transport = null;
const smtp = () => {
  const { host, port, user, pass, useSsl, useTls, timeoutMs } = config.smtp;
  if (!host || !user || !pass) throw new Error('SMTP is not configured');
  const secure = useSsl ?? port === 465;
  transport ??= nodemailer.createTransport({
    host,
    port,
    secure,
    requireTLS: !secure && useTls,
    auth: { user, pass },
    connectionTimeout: timeoutMs,
    greetingTimeout: timeoutMs,
    socketTimeout: timeoutMs,
  });
  return transport;
};

// Test-only sink so automated tests can read the OTP without logging it.
export const testEmailOutbox = new Map();

export async function sendOtpEmail(to, otp) {
  const subject = `${otp} is your Carping code`;
  const text = `${otp} is your Carping verification code. It expires in 5 minutes. Do not share it with anyone.\n\nIf you didn't try to sign in to Carping, you can ignore this email.`;
  if (config.emailProvider === 'smtp') {
    const html = `<div style="font-family:system-ui,sans-serif;max-width:420px;margin:auto;padding:24px;color:#141B2D">
      <p style="font-size:15px">Your Carping verification code is</p>
      <p style="font-size:34px;font-weight:700;letter-spacing:8px;margin:12px 0;color:#1B2F5B">${otp}</p>
      <p style="font-size:13px;color:#6b7280">It expires in 5 minutes. Do not share it with anyone.<br>If you didn't try to sign in to Carping, you can ignore this email.</p>
    </div>`;
    await smtp().sendMail({ from: config.smtp.from, to, subject, text, html });
    return;
  }
  if (config.isProd) throw new Error('No email provider configured');
  if (config.emailProvider === 'memory') return void testEmailOutbox.set(to, otp);
  // Dev only: never reachable in production (config.js rejects it).
  console.log(`[DEV EMAIL] to ${to}: ${text.split('\n')[0]}`);
}
