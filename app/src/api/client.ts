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

/** Absolute URL for a server-relative path such as /uploads/avatars/x.jpg */
export const assetUrl = (path: string | null | undefined) => (path ? (/^https?:/.test(path) ? path : API_URL + path) : null);

/** Uploads a local image (file/blob URI from the picker) as raw bytes. */
export async function uploadImage(path: string, uri: string): Promise<any> {
  let res: Response;
  try {
    const blob = await (await fetch(uri)).blob();
    const token = await tokenStorage.get();
    res = await fetch(API_URL + path, {
      method: 'PUT',
      headers: { 'Content-Type': blob.type || 'image/jpeg', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: blob,
    });
  } catch {
    throw new ApiError(0, NETWORK_ERROR);
  }
  let data: any = {};
  try { data = await res.json(); } catch { /* ignore */ }
  if (!res.ok) {
    if (res.status === 401) onUnauthorized?.();
    throw new ApiError(res.status, data.message ?? 'Something went wrong. Please try again.', data);
  }
  return data;
}
