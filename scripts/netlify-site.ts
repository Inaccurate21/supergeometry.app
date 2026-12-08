// The Netlify site (exquisite-eclair-ef47bf): only a start page that takes the app from GitHub (src/boot/boot.ts),
// the service worker that then serves it from the device, the icons for installing it, and the sync function
// (netlify/functions). Written to netlify-site/ - `npx tsx scripts/netlify-site.ts`; netlify.toml publishes it.

import { build } from "esbuild";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";

const OUT = "netlify-site";
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);

await build({ entryPoints: ["src/boot/boot.ts"], bundle: true, minify: true, format: "esm", target: "es2020", outfile: `${OUT}/boot.js` });

for (const f of ["sw.js", "manifest.webmanifest", "favicon.ico", "icon.svg", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png"]) cpSync(`public/${f}`, `${OUT}/${f}`);

writeFileSync(
  `${OUT}/index.html`,
  `<!doctype html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#16181d">
<title>superGeometry</title>
<link rel="manifest" href="./manifest.webmanifest">
<link rel="icon" href="./favicon.ico">
<link rel="apple-touch-icon" href="./apple-touch-icon.png">
<style>
  html, body { margin: 0; height: 100%; background: #16181d; color: #e8eaf0; font: 16px/1.45 system-ui, sans-serif; }
  main { min-height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px; padding: 24px; box-sizing: border-box; text-align: center; }
  img { width: 88px; height: 88px; }
  #boot-status { max-width: 420px; }
  .track { width: min(320px, 80vw); height: 6px; border-radius: 3px; background: #2a2e37; overflow: hidden; }
  #boot-bar { height: 100%; width: 2%; background: #4c8dff; transition: width .2s; }
  #boot-actions { display: flex; gap: 14px; align-items: center; }
  button { font: inherit; padding: 10px 18px; border-radius: 8px; border: 0; background: #4c8dff; color: #fff; }
  a { color: #8fb6ff; }
</style>
<script type="module" src="./boot.js"></script>
</head>
<body>
<main>
  <img src="./icon.svg" alt="">
  <div id="boot-status">…</div>
  <div class="track"><div id="boot-bar"></div></div>
  <div id="boot-actions"></div>
</main>
</body>
</html>
`,
);

writeFileSync(
  `${OUT}/_headers`,
  `/*
  Cache-Control: no-cache
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://raw.githubusercontent.com; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin

/icon*
  Cache-Control: public, max-age=604800
`,
);
console.log("netlify-site/ written");
