import QRCode from 'qrcode';
import { config } from '../config.js';

/**
 * The colourful QR sticker. The app draws the same layout for its live preview (app/src/components/Sticker.tsx);
 * this file draws the print-ready version as SVG (vector, so it prints sharp at any size).
 *
 * Layout (300 x 420, about 50 x 70 mm): customer's background colour, "Carping" + "SCAN TO CONTACT OWNER" at the
 * top, the QR on a white panel (always dark-on-white so every camera reads it), the plate number (or sticker code)
 * in a white plate with an accent border, and a privacy line at the bottom.
 */

// Colours customers can choose from (the app shows these as swatches; anything else is refused).
export const BACKGROUNDS = [
  { hex: '#1B2F5B', name: 'Cobalt' }, { hex: '#0B1120', name: 'Midnight' }, { hex: '#E07A5F', name: 'Terracotta' },
  { hex: '#E11D48', name: 'Rose' }, { hex: '#F97316', name: 'Orange' }, { hex: '#F4B400', name: 'Sunflower' },
  { hex: '#2E8F62', name: 'Emerald' }, { hex: '#0EA5E9', name: 'Sky' }, { hex: '#7C3AED', name: 'Violet' },
  { hex: '#EC4899', name: 'Pink' },
];
export const ACCENTS = [
  { hex: '#FFFFFF', name: 'White' }, { hex: '#FACC15', name: 'Yellow' }, { hex: '#22D3EE', name: 'Cyan' },
  { hex: '#A3E635', name: 'Lime' }, { hex: '#FB7185', name: 'Coral' }, { hex: '#111827', name: 'Black' },
];
const BG_SET = new Set(BACKGROUNDS.map((c) => c.hex));
const ACCENT_SET = new Set(ACCENTS.map((c) => c.hex));
export const isBackground = (hex) => BG_SET.has(String(hex).toUpperCase());
export const isAccent = (hex) => ACCENT_SET.has(String(hex).toUpperCase());

/** White or near-black text, whichever reads better on `hex`. Same rule as the app. */
export function inkOn(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#0B1120' : '#FFFFFF';
}

export const etagLink = (code) => `${config.etagLinkUrl}/t/${encodeURIComponent(code)}`;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** One sticker as a standalone SVG string. `label` is the plate number (vehicle stickers) or the sticker code. */
export function stickerSvg({ code, label, background, accent }) {
  const ink = inkOn(background);
  const qr = QRCode.create(etagLink(code), { errorCorrectionLevel: 'M' });
  const n = qr.modules.size;
  const box = 184; // QR area inside the white panel (20 units of white around it: the quiet zone scanners need)
  const cell = box / n;
  const qx = (300 - box) / 2;
  const qy = 110;
  let modules = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (qr.modules.get(y, x)) modules += `M${(qx + x * cell).toFixed(2)} ${(qy + y * cell).toFixed(2)}h${cell.toFixed(2)}v${cell.toFixed(2)}h-${cell.toFixed(2)}z`;
    }
  }
  const plateInk = '#0B1120';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 420" width="50mm" height="70mm" role="img" aria-label="Carping QR sticker ${esc(label)}">
  <rect x="2" y="2" width="296" height="416" rx="30" fill="${background}"/>
  <rect x="10" y="10" width="280" height="400" rx="24" fill="none" stroke="${accent}" stroke-width="3" opacity="0.9"/>
  <text x="150" y="52" text-anchor="middle" font-family="Plus Jakarta Sans, Segoe UI, Arial, sans-serif" font-size="30" font-weight="800" fill="${ink}">Car<tspan fill="${accent === background ? ink : accent}">ping</tspan></text>
  <text x="150" y="78" text-anchor="middle" font-family="Plus Jakarta Sans, Segoe UI, Arial, sans-serif" font-size="12.5" font-weight="700" letter-spacing="2.2" fill="${ink}" opacity="0.92">SCAN TO CONTACT OWNER</text>
  <rect x="${qx - 20}" y="${qy - 20}" width="${box + 40}" height="${box + 40}" rx="22" fill="#FFFFFF"/>
  <path d="${modules}" fill="#0B1120"/>
  <rect x="62" y="330" width="176" height="40" rx="10" fill="#FFFFFF" stroke="${accent === '#FFFFFF' ? '#0B1120' : accent}" stroke-width="3"/>
  <text x="150" y="357" text-anchor="middle" font-family="IBM Plex Mono, Consolas, monospace" font-size="${label.length > 12 ? 15 : 19}" font-weight="700" letter-spacing="1.5" fill="${plateInk}">${esc(label)}</text>
  <text x="150" y="395" text-anchor="middle" font-family="Plus Jakarta Sans, Segoe UI, Arial, sans-serif" font-size="11" font-weight="600" fill="${ink}" opacity="0.85">Private · No phone numbers shared</text>
</svg>`;
}
