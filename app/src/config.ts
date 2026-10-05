// Set EXPO_PUBLIC_API_URL in .env (must be https:// in production builds).
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4100';
export const VIDEO_DEMO_URL: string | null = process.env.EXPO_PUBLIC_DEMO_VIDEO_URL ?? null;
