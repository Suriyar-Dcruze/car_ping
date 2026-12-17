import { api } from './client';

export type OtpMeta = { expiresAt: string; expiresIn: number; resendIn: number };

// Sign-in codes are sent by email.
export const requestOtp = (email: string) => api<OtpMeta>('/api/auth/request-otp', { body: { email } });
export const resendOtp = (email: string) => api<OtpMeta>('/api/auth/resend-otp', { body: { email } });
export const verifyOtp = (email: string, otp: string) =>
  api<{ token: string; profileComplete?: boolean }>('/api/auth/verify-otp', { body: { email, otp } });
export const getMe = () =>
  api<{ user: { id: number; email: string | null; mobile: string | null; isVerified: boolean; name?: string | null; profileComplete?: boolean } }>('/api/auth/me', { method: 'GET', auth: true });
