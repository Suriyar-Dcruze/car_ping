import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { config } from '../config.js';

/**
 * The QR stickers sold in the Shop, drawn as SVG (vector: prints sharp at any size). The app shows the very same
 * SVG as its live preview (GET /api/shop/sticker), so what the customer sees is what gets printed.
 *
 * Card: 300 x 420 design units (about 50 x 70 mm). Styles:
 *   classic  QR on a white panel, "Carping" and "SCAN TO CONTACT OWNER" on top, plate below
 *   monster  a pixel monster face painted into the middle of the QR (highest error correction absorbs it)
 *   neon     black card, neon pixel skull and "GAME OVER", QR dark-on-neon so every camera reads it
 *
 * Every style also describes its QR area as a grid of coloured cells (`model`). checkScan() turns that into
 * pixels and decodes it with a QR reader at two sizes; orders are only accepted when it reads back the right link.
 */

export const STYLES = [
  { id: 'classic', name: 'Classic', description: 'Clean QR on a white panel' },
  { id: 'monster', name: 'Monster Face', description: 'A pixel monster in the middle of the code' },
  { id: 'neon', name: 'Game Over Neon', description: 'Neon pixel art on a black sticker' },
];
export const isStyle = (id) => STYLES.some((s) => s.id === id);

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

const DARK = '#0B1120';
const FONT = 'Plus Jakarta Sans, Segoe UI, Arial, sans-serif';
const MONO = 'IBM Plex Mono, Consolas, monospace';

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** White or near-black text, whichever reads better on `hex`. */
export const inkOn = (hex) => (luminance(hex) > 0.4 ? DARK : '#FFFFFF');

export const etagLink = (code) => `${config.etagLinkUrl}/t/${encodeURIComponent(code)}`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---- cell grids ----------------------------------------------------------------------------------------------
const grid = (w, h, v = false) => Array.from({ length: h }, () => Array(w).fill(v));
const fromArt = (lines) => lines.map((l) => [...l].map((c) => c === '#'));
const put = (g, art, ox, oy) => art.forEach((row, y) => row.forEach((on, x) => { if (on) g[oy + y][ox + x] = true; }));
const fill = (w, h) => grid(w, h, true);

function qrMatrix(text, opts) {
  const q = QRCode.create(text, opts);
  const n = q.modules.size;
  const m = grid(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) m[y][x] = !!q.modules.get(y, x);
  return { m, n, version: q.version };
}

/** SVG path for the "on" cells of a grid (runs of cells merged), cell size `s`, top-left at (x0, y0). */
function cellsPath(g, x0, y0, s) {
  const f = (v) => +v.toFixed(2);
  let d = '';
  for (let y = 0; y < g.length; y++) {
    const row = g[y];
    for (let x = 0; x < row.length;) {
      if (!row[x]) { x++; continue; }
      let e = x;
      while (e < row.length && row[e]) e++;
      d += `M${f(x0 + x * s)} ${f(y0 + y * s)}h${f((e - x) * s)}v${f(s)}h${f(-(e - x) * s)}z`;
      x = e;
    }
  }
  return d;
}
const cells = (g, x0, y0, s, color) => `<path d="${cellsPath(g, x0, y0, s)}" fill="${color}"/>`;

// Pixel font for the neon style.
const FONT5 = {
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
};

// ---- shared card parts -----------------------------------------------------------------------------------
// (No aria attributes here: the app labels the preview itself, and React Native's SVG renderer rejects them.)
const svgOpen = () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 420" width="50mm" height="70mm">';
const plate = (label, accent, y = 330) => `
  <rect x="62" y="${y}" width="176" height="40" rx="10" fill="#FFFFFF" stroke="${accent === '#FFFFFF' ? DARK : accent}" stroke-width="3"/>
  <text x="150" y="${y + 27}" text-anchor="middle" font-family="${MONO}" font-size="${label.length > 12 ? 15 : 19}" font-weight="700" letter-spacing="1.5" fill="${DARK}">${esc(label)}</text>`;

/** Card with header, white QR panel and plate (classic and monster). `panel` draws inside the 184-unit box at (58, 110). */
function framedCard({ label, background, accent }, panel) {
  const ink = inkOn(background);
  return `${svgOpen(label)}
  <rect x="2" y="2" width="296" height="416" rx="30" fill="${background}"/>
  <rect x="10" y="10" width="280" height="400" rx="24" fill="none" stroke="${accent}" stroke-width="3" opacity="0.9"/>
  <text x="150" y="52" text-anchor="middle" font-family="${FONT}" font-size="30" font-weight="800" fill="${ink}">Car<tspan fill="${accent === background ? ink : accent}">ping</tspan></text>
  <text x="150" y="78" text-anchor="middle" font-family="${FONT}" font-size="12.5" font-weight="700" letter-spacing="2.2" fill="${ink}" opacity="0.92">SCAN TO CONTACT OWNER</text>
  <rect x="38" y="90" width="224" height="224" rx="22" fill="#FFFFFF"/>
  ${panel}
  ${plate(label, accent)}
  <text x="150" y="395" text-anchor="middle" font-family="${FONT}" font-size="11" font-weight="600" fill="${ink}" opacity="0.85">Private · No phone numbers shared</text>
</svg>`;
}

/** Scan-check model of a white panel on the card: QR at `cell` size with the panel's white margin around it. */
function panelModel(layers, n, cell, background) {
  const q = Math.max(2, Math.floor(20 / cell)); // white margin of the panel, in cells
  const pad = 6; // card colour around the panel
  const w = n + 2 * q + 2 * pad;
  return { w, h: w, base: background, layers: [{ g: fill(n + 2 * q, n + 2 * q), color: '#FFFFFF', ox: pad, oy: pad }, ...layers.map((l) => ({ ...l, ox: pad + q, oy: pad + q }))] };
}

// ---- styles ------------------------------------------------------------------------------------------------
function classic(p) {
  const { m, n } = qrMatrix(etagLink(p.code), { errorCorrectionLevel: 'M' });
  const cell = 184 / n;
  return {
    svg: framedCard(p, cells(m, 58, 110, cell, DARK)),
    model: panelModel([{ g: m, color: DARK }], n, cell, p.background),
  };
}

const MONSTER = fromArt([
  '.#########.',
  '###########',
  '##..###..##',
  '##..###..##',
  '###########',
  '#####.#####',
  '###########',
  '#.#.#.#.#.#',
  '#.........#',
  '##.#.#.#.##',
  '.#########.',
]);
function monster(p) {
  // Version 6 is the largest size without an alignment mark in the middle; error correction H restores the
  // modules the face covers.
  const { m, n } = qrMatrix(etagLink(p.code), { errorCorrectionLevel: 'H', version: 6 });
  const art = grid(n, n);
  const o = Math.floor((n - MONSTER.length) / 2);
  for (let y = -1; y <= MONSTER.length; y++) for (let x = -1; x <= MONSTER.length; x++) {
    const ring = y === -1 || x === -1 || y === MONSTER.length || x === MONSTER.length; // light ring around the face
    if (!ring && (x === 0 || x === 10) && (y === 0 || y === 10)) continue; // rounded corners keep the code's own cells
    m[o + y][o + x] = false;
    art[o + y][o + x] = !ring && MONSTER[y][x];
  }
  // The face takes the sticker colour when it is dark enough to scan as "black", otherwise a deep red.
  const face = luminance(p.background) < 0.12 ? p.background : '#7A1420';
  const cell = 184 / n;
  return {
    svg: framedCard(p, cells(m, 58, 110, cell, DARK) + cells(art, 58, 110, cell, face)),
    model: panelModel([{ g: m, color: DARK }, { g: art, color: face }], n, cell, p.background),
  };
}

const NEON_SKULL = fromArt(['...#######...', '..#########..', '.###########.', '.##...#...##.', '.##...#...##.', '.###########.', '..####.####..', '...#.#.#.#...', '...#######...']);
function neon(p) {
  const { m, n } = qrMatrix(etagLink(p.code), { errorCorrectionLevel: 'M' });
  // Neon colour: the chosen accent when it is bright enough to sit behind dark QR modules, otherwise neon green.
  const glow = luminance(p.accent) > 0.45 ? p.accent : '#39FF14';
  const bg = '#0B0F0A';
  const W = n + 6, top = 11, qrTop = top + 3, textTop = top + n + 7, H = textTop + 16;
  const art = grid(W, H);
  put(art, NEON_SKULL, Math.floor((W - 13) / 2), 0);
  const word = (str, oy) => { const w = str.length * 6 - 1; [...str].forEach((c, i) => put(art, fromArt(FONT5[c]), Math.floor((W - w) / 2) + i * 6, oy)); };
  word('GAME', textTop);
  word('OVER', textTop + 9);
  const panel = grid(W, H);
  for (let y = top; y < top + n + 6; y++) for (let x = 0; x < W; x++) panel[y][x] = true; // neon panel behind the QR
  const s = Math.min(240 / W, 318 / H);
  const x0 = (300 - W * s) / 2, y0 = 18;
  const svg = `${svgOpen(p.label)}
  <rect x="2" y="2" width="296" height="416" rx="30" fill="${bg}"/>
  <rect x="10" y="10" width="280" height="400" rx="24" fill="none" stroke="${glow}" stroke-width="2" opacity="0.7"/>
  ${cells(art, x0, y0, s, glow)}
  <rect x="${x0.toFixed(2)}" y="${(y0 + top * s).toFixed(2)}" width="${(W * s).toFixed(2)}" height="${((n + 6) * s).toFixed(2)}" rx="10" fill="${glow}"/>
  ${cells(m, x0 + 3 * s, y0 + qrTop * s, s, '#06140A')}
  <rect x="62" y="350" width="176" height="40" rx="10" fill="${glow}"/>
  <text x="150" y="377" text-anchor="middle" font-family="${MONO}" font-size="${p.label.length > 12 ? 15 : 19}" font-weight="700" letter-spacing="1.5" fill="#06140A">${esc(p.label)}</text>
  <text x="150" y="404" text-anchor="middle" font-family="${FONT}" font-size="9.5" font-weight="700" letter-spacing="1.5" fill="${glow}" opacity="0.9">SCAN TO CONTACT OWNER · CARPING</text>
</svg>`;
  return {
    svg,
    model: { w: W + 8, h: n + 14, base: bg, layers: [{ g: fill(W, n + 6), color: glow, ox: 4, oy: 4 }, { g: m, color: '#06140A', ox: 7, oy: 7 }] },
  };
}

const RENDER = { classic, monster, neon };

/** One sticker: { svg, model }. `label` is the plate number (vehicle stickers) or the sticker code. */
export function renderSticker({ code, label, background, accent, style = 'classic' }) {
  return (RENDER[style] ?? classic)({ code, label, background, accent });
}
export const stickerSvg = (p) => renderSticker(p).svg;

// ---- scan check ----------------------------------------------------------------------------------------------
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
function rasterize(model, px) {
  const W = model.w * px, H = model.h * px;
  const data = new Uint8ClampedArray(W * H * 4);
  const paint = (cx, cy, [r, g, b]) => {
    for (let y = cy * px; y < (cy + 1) * px; y++) for (let x = cx * px; x < (cx + 1) * px; x++) {
      const i = (y * W + x) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
    }
  };
  const base = rgb(model.base);
  for (let y = 0; y < model.h; y++) for (let x = 0; x < model.w; x++) paint(x, y, base);
  for (const l of model.layers) {
    const c = rgb(l.color);
    l.g.forEach((row, y) => row.forEach((on, x) => { if (on && l.oy + y < model.h && l.ox + x < model.w) paint(l.ox + x, l.oy + y, c); }));
  }
  return { data, W, H };
}

/**
 * True when a QR reader gets the sticker's link back from its artwork (tried small and large, and without
 * colour inversion, as strict phone scanners do).
 */
export function checkScan({ code, label, background, accent, style }) {
  const { model } = renderSticker({ code, label, background, accent, style });
  const want = etagLink(code);
  return [3, 5].every((px) => {
    const { data, W, H } = rasterize(model, px);
    const r = jsQR(data, W, H, { inversionAttempts: 'dontInvert' });
    return r?.data === want;
  });
}
