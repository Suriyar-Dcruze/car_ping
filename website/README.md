# Carping website

Static landing page for the Carping app. Plain HTML, CSS and JavaScript: no build step, no frameworks, no tracking.

```
index.html          the page (hero, why, how it works, app screens, features, privacy, FAQ, download)
css/site.css        styles: the app's "Cobalt & Terracotta" colours, fonts and lighting
js/site.js          the welcome animation (port of the app's ScanStory), header and scroll effects
assets/fonts/       Plus Jakarta Sans, IBM Plex Mono, app icon fonts (+ OFL licence files)
assets/img/         logo (svg + 512px png) and app screenshots
```

## Preview

```bash
cd website
python3 -m http.server 5500
# open http://localhost:5500
```

## Publish

Upload the whole folder to any static host (Netlify, Vercel, GitHub Pages, Cloudflare Pages, S3).

## Updating

This folder is a copy and does not read from the app. If the app's design changes, update the matching parts here:
colours and fonts in `css/site.css`, the animation in `js/site.js`, and screenshots in `assets/img/`.
When the app is on the stores, replace the two "Coming soon" buttons in the Download section with store links.
