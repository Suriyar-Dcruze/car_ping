import { api } from './client';

export type OtpMeta = { expiresAt: string; expiresIn: number; resendIn: number };

export const requestOtp = (mobile: string) => api<OtpMeta>('/api/auth/request-otp', { body: { mobile } });
export const resendOtp = (mobile: string) => api<OtpMeta>('/api/auth/resend-otp', { body: { mobile } });
export const verifyOtp = (mobile: string, otp: string) =>
  api<{ token: string; profileComplete?: boolean }>('/api/auth/verify-otp', { body: { mobile, otp } });
export const getMe = () =>
  api<{ user: { id: number; mobile: string; isVerified: boolean; name?: string | null; profileComplete?: boolean } }>('/api/auth/me', { method: 'GET', auth: true });
