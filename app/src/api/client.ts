import { Platform } from 'react-native';
import { fetch as expoFetch } from 'expo/fetch';
import { File } from 'expo-file-system';
import { API_URL } from '../config';
import { tokenStorage } from '../auth/tokenStorage';

export class ApiError extends Error {
  constructor(public status: number, message: string, public data: Record<string, any> = {}) {
    super(message);
  }
}

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: (() => void) | null) => { onUnauthorized = fn; };

export const NETWORK_ERROR = 'Unable to connect. Please check your internet connection and try again.';

/** All API calls go through here; the auth token is attached automatically. */
export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.auth) {
    const token = await tokenStorage.get();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  let res: Response;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 15000);
    try {
      res = await fetch(API_URL + path, {
        method: opts.method ?? 'POST',
        headers,
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
        signal: ctrl.signal,
      });
    } finally {
      clearTimeout(t);
    }
  } catch {
    throw new ApiError(0, NETWORK_ERROR);
  }
  let data: any = {};
  try { data = await res.json(); } catch { /* non-JSON */ }
  if (!res.ok) {
    if (res.status === 401 && opts.auth) onUnauthorized?.();
    throw new ApiError(res.status, data.message ?? 'Something went wrong. Please try again.', data);
  }
  return data as T;
}

/** GET a non-JSON response (e.g. an SVG) as text, signed in. */
export async function apiText(path: string): Promise<string> {
  const token = await tokenStorage.get();
  let res: Response;
  try {
    res = await fetch(API_URL + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  } catch {
    throw new ApiError(0, NETWORK_ERROR);
  }
  if (!res.ok) {
    if (res.status === 401) onUnauthorized?.();
    let data: any = {};
    try { data = await res.json(); } catch { /* not JSON */ }
    throw new ApiError(res.status, data.message ?? 'Something went wrong. Please try again.', data);
  }
  return res.text();
}

/** Absolute URL for a server-relative path such as /uploads/avatars/x.jpg */
export const assetUrl = (path: string | null | undefined) => (path ? (/^https?:/.test(path) ? path : API_URL + path) : null);

const typeFromUri = (uri: string) => {
  const ext = uri.split('?')[0].split('.').pop()?.toLowerCase();
  return ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
};

/**
 * Uploads a local image (file URI on a phone, blob URI on web) as raw bytes. On phones the bytes are read with
 * expo-file-system and sent with Expo's fetch: React Native's built-in fetch can't reliably send a Blob body
 * (on Android it often uploads nothing), which made photo sending fail.
 */
export async function uploadImage(path: string, uri: string, mimeType?: string | null): Promise<any> {
  let res: { ok: boolean; status: number; json(): Promise<any> };
  const token = await tokenStorage.get();
  const auth: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 60_000);
  try {
    if (Platform.OS === 'web') {
      const blob = await (await fetch(uri)).blob();
      res = await fetch(API_URL + path, {
        method: 'PUT', headers: { 'Content-Type': blob.type || mimeType || 'image/jpeg', ...auth }, body: blob, signal: ctrl.signal,
      });
    } else {
      const bytes = new Uint8Array(await new File(uri).arrayBuffer());
      if (!bytes.length) throw new Error('empty file');
      res = await expoFetch(API_URL + path, {
        method: 'PUT', headers: { 'Content-Type': mimeType || typeFromUri(uri), ...auth }, body: bytes, signal: ctrl.signal,
      });
    }
  } catch {
    throw new ApiError(0, NETWORK_ERROR);
  } finally {
    clearTimeout(t);
  }
  let data: any = {};
  try { data = await res.json(); } catch { /* ignore */ }
  if (!res.ok) {
    if (res.status === 401) onUnauthorized?.();
    throw new ApiError(res.status, data.message ?? 'Something went wrong. Please try again.', data);
  }
  return data;
}
