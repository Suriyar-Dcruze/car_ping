import { Router } from 'express';
import { config } from '../config.js';
import { parseEtagCode } from './misc.js';

/**
 * GET /t/:code — what a phone's normal camera (or any QR app) opens when it scans a Carping sticker.
 * Sticker QRs hold this link; only the Carping app's own scanner turns it into the vehicle's details (after sign-in).
 * This page never looks the code up and shows no vehicle or owner data: it only tells the visitor to install the app.
 */
export const tagPage = Router();

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const storeButton = (href, label, sub) => (href
  ? `<a class="store" href="${esc(href)}" rel="noopener"><small>${sub}</small>${label}</a>`
  : '');

tagPage.get('/t/:code', (req, res) => {
  const code = parseEtagCode(req.params.code);
  const { playStoreUrl, appStoreUrl } = config.appLinks;
  const stores = storeButton(playStoreUrl, 'Google Play', 'Get it on') + storeButton(appStoreUrl, 'App Store', 'Download on the');

  res.status(code ? 200 : 404)
    .set('Cache-Control', 'public, max-age=300')
    .set('X-Robots-Tag', 'noindex, nofollow')
    .type('html')
    .send(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Open with the Carping app</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px;
    font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #141B2D;
    background: linear-gradient(160deg, #EEF1F8 0%, #E3E9F5 100%); }
  .card { width: 100%; max-width: 400px; background: #fff; border-radius: 24px; padding: 32px 24px; text-align: center;
    box-shadow: 0 10px 30px rgba(27, 47, 91, 0.12); }
  .logo { font-size: 26px; font-weight: 800; letter-spacing: -0.5px; color: #1B2F5B; }
  .logo span { color: #D2603A; }
  .lock { width: 64px; height: 64px; margin: 24px auto 16px; border-radius: 18px; background: #1B2F5B;
    display: flex; align-items: center; justify-content: center; }
  h1 { font-size: 21px; margin: 0 0 10px; }
  p { font-size: 15px; line-height: 1.5; color: #5B6478; margin: 0 0 12px; }
  .code { display: inline-block; margin: 4px 0 20px; padding: 6px 12px; border-radius: 10px; background: #F1F3F8;
    font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; font-size: 14px; letter-spacing: 1px; color: #1B2F5B; }
  .stores { display: flex; flex-direction: column; gap: 10px; margin-top: 8px; }
  .store { display: block; padding: 12px 16px; border-radius: 14px; background: #141B2D; color: #fff; text-decoration: none;
    font-weight: 700; font-size: 17px; }
  .store small { display: block; font-weight: 500; font-size: 11px; opacity: 0.75; }
  .soon { padding: 12px; border-radius: 14px; background: #F1F3F8; font-size: 14px; color: #5B6478; }
  ol { text-align: left; font-size: 14px; color: #5B6478; padding-left: 20px; margin: 20px 0 0; line-height: 1.7; }
  .note { margin-top: 18px; font-size: 12px; color: #8A92A6; }
</style>
</head>
<body>
  <main class="card">
    <div class="logo">Car<span>ping</span></div>
    <div class="lock" aria-hidden="true">
      <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
    </div>
    <h1>${code ? 'Install the Carping app to continue' : 'This is not a valid Carping QR code'}</h1>
    <p>${code
      ? 'This vehicle sticker can only be scanned inside the Carping app. The owner’s details stay private, and you can message or call them in-app without sharing phone numbers.'
      : 'Please check the sticker and scan it again using the Carping app.'}</p>
    ${code ? `<div class="code">${esc(code)}</div>` : ''}
    <div class="stores">${stores || '<div class="soon">The Carping app is coming soon to Google Play and the App Store.</div>'}</div>
    ${code ? `<ol>
      <li>Install Carping and sign in.</li>
      <li>Tap <b>Scan QR</b> in the app.</li>
      <li>Point it at this sticker to contact the owner.</li>
    </ol>` : ''}
    <div class="note">Scanning with your phone’s camera or another app will always bring you to this page.</div>
  </main>
</body>
</html>`);
});
