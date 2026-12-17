import { API_URL } from '../config';

/**
 * Where sticker QR links point. A phone's normal camera opens `${ETAG_LINK_BASE}/t/<code>`, which only says
 * "install the Carping app"; the in-app scanner sends the scanned link to the API, which reads the code out of it.
 * Must be a public https address in production (a phone camera can't open localhost).
 */
export const ETAG_LINK_BASE = (process.env.EXPO_PUBLIC_ETAG_LINK_URL || API_URL).replace(/\/+$/, '');

/** The value encoded in a sticker's QR. */
export const etagLink = (code: string) => `${ETAG_LINK_BASE}/t/${encodeURIComponent(code)}`;
