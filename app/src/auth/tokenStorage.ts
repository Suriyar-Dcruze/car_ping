import { Platform } from 'react-native';
import * as NativeStore from 'expo-secure-store';

// Native: Keychain/Keystore. Web: SecureStore is unavailable, so fall back to localStorage
// (less secure than native storage - fine for development, review before shipping web to production).
const SecureStore = Platform.OS === 'web'
  ? {
      getItemAsync: async (k: string) => globalThis.localStorage?.getItem(k) ?? null,
      setItemAsync: async (k: string, v: string) => { globalThis.localStorage?.setItem(k, v); },
      deleteItemAsync: async (k: string) => { globalThis.localStorage?.removeItem(k); },
    }
  : NativeStore;

const KEY = 'carping.auth.token';
const PENDING_KEY = 'carping.auth.pendingOtp';

// Keychain (iOS) / Keystore (Android) backed storage.
export const tokenStorage = {
  get: () => SecureStore.getItemAsync(KEY).catch(() => null),
  set: (t: string) => SecureStore.setItemAsync(KEY, t),
  clear: () => SecureStore.deleteItemAsync(KEY).catch(() => {}),
};

/** Small device preferences (e.g. the appearance setting). */
export const prefStorage = {
  get: (k: string) => SecureStore.getItemAsync(k).catch(() => null),
  set: (k: string, v: string) => SecureStore.setItemAsync(k, v).catch(() => {}),
};

/** OTP step state, so closing/reopening the app mid-verification resumes at the OTP screen. */
export type PendingOtp = { email: string; expiresAt: number; resendAt: number };

export const pendingOtpStorage = {
  async get(): Promise<PendingOtp | null> {
    try {
      const raw = await SecureStore.getItemAsync(PENDING_KEY);
      const p = raw ? (JSON.parse(raw) as PendingOtp) : null;
      return p && p.email && p.expiresAt > Date.now() ? p : null; // older (mobile) entries are ignored
    } catch {
      return null;
    }
  },
  set: (p: PendingOtp) => SecureStore.setItemAsync(PENDING_KEY, JSON.stringify(p)).catch(() => {}),
  clear: () => SecureStore.deleteItemAsync(PENDING_KEY).catch(() => {}),
};
