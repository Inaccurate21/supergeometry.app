/**
 * Etap 13 as a hand does it, on a box from Create › Basic solids:
 * 1. Display modes › Views at once › 4: three flat views beside the main one, each with the box drawn in it;
 *    a tap on Front turns the main view to look from the front;
 * 2. 3D printing & slicer › 3D printer: a tap on the "0.4 · PETG" profile sets the play for fits to its 0.25 mm;
 * 3. More › Notes by hand: a stroke drawn with the mouse across the box is kept in the project, on the box;
 *    Wipe all notes takes it away;
 * 4. File › Export › Web page (3D preview): the page it gives, opened on its own, draws the box and asks nothing
 *    of the internet.
 * The app is read from the page (read only); taps, drags and typing are real.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/view13.real.mjs
 */
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const t = suite("view13");
let D = null;
const blocked = [];
async function desk(o = {}) {
  if (D) await D.browser.close();
  // (This test browser offers a share sheet that never opens: none here, as on a computer without one.)
  D = await open({ url: "about:blank", init: o.init, storage: o.storage });
  await D.context.addInitScript(() => { delete Navigator.prototype.share; delete Navigator.prototype.canShare; delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; });
  await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => (blocked.push(r.request().url()), r.abort()));
  await D.page.goto((await import("./lib.mjs")).URL, { waitUntil: "load" });
  await D.page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
  await start(D.page);
  t.use(D.page);
  await box(D.page);
}
const P = () => D.page;
const idle = (p) => p.evaluate(() => window.sg.idle(30000)).catch(() => false);
async function box(page, tap = (l) => click(page, l)) {
  const word = (re) => page.locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
  await tap(word(/^\s*Utwórz/));
  await sleep(300);
  await tap(word(/^\s*Bryły podstawowe/));
  await sleep(300);
  await tap(word(/^\s*Prostopadłościan/));
  await sleep(500);
  await tap(page.locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await idle(page);
  await tap(page.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(700);
}
const topBtn = (name) => P().locator("button.text-btn:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first();
const fileItem = (re) => P().locator(".menu button:visible", { hasText: re }).first();
async function fileMenu(...path) {
  await click(P(), topBtn("Plik"));
  await sleep(400);
  for (const p of path) {
    await click(P(), fileItem(p));
    await sleep(400);
  }
}
/** A download from what `act` does, as bytes. */
async function grab(act) {
  const dl = P().waitForEvent("download", { timeout: 60000 });
  await act();
  const d = await dl;
  return readFileSync(await d.path());
}
/** A file handed to the file window `act` opens. */
async function give(act, name, bytes) {
  const fc = P().waitForEvent("filechooser", { timeout: 15000 });
  await act();
  await (await fc).setFiles({ name, mimeType: "application/octet-stream", buffer: Buffer.from(bytes) });
}
const word = (re) => P().locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
async function more(...path) {
  await click(P(), P().locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first());
  await sleep(300);
  for (const p of path) {
    await click(P(), word(new RegExp(`^\\s*${p}`)));
    await sleep(400);
  }
}
/** The box's size and place, read from the page (the default box). */
const boxOf = () => P().evaluate(() => { const b = window.sg.app.result.bodies[0]; const p = b.positions; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[i + k]); hi[k] = Math.max(hi[k], p[i + k]); } return { lo, hi }; });

const rightBtn = (id) => P().locator(`button.right-btn[data-right="${id}"]`).first();
const paneInk = () => P().evaluate(() => [...document.querySelectorAll(".multi-pane canvas")].map((c) => {
  const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  let lit = 0;
  for (let i = 0; i < d.length; i += 16) if (d[i + 3] > 0 && Math.abs(d[i] - d[i + 4]) + Math.abs(d[i + 1] - d[i + 5]) > -1 && (d[i] > 120 || d[i + 1] > 120)) lit++;
  return lit;
}));

await t.step(1, "Views at once › 4: three views with the box; a tap on Front turns the main view", async () => {
  await desk();
  await click(P(), rightBtn("display"));
  await sleep(400);
  await click(P(), P().locator(".seg-setting", { hasText: "Widoki naraz" }).locator("button", { hasText: /^4$/ }));
  await sleep(1200);
  const panes = await P().locator(".multi-pane:visible").count();
  const lit = await paneInk();
  const before = await P().evaluate(() => window.sg.app.view.cam.viewDir().toArray());
  // (Display modes closed again by its own button.)
  await click(P(), rightBtn("display"));
  await sleep(300);
  await click(P(), P().locator(".multi-pane", { hasText: "Przód" }));
  await sleep(1500);
  const after = await P().evaluate(() => window.sg.app.view.cam.viewDir().toArray());
  await P().screenshot({ path: join(SHOTS, "view13-multi.png") });
  check(panes === 3 && lit.every((n) => n > 50), `panes ${panes}, lit ${JSON.stringify(lit)}`);
  check(after[1] > 0.99 && before[1] < 0.99, `main view looks along ${after.map((x) => x.toFixed(2))} (was ${before.map((x) => x.toFixed(2))})`);
  return `3 views lit ${JSON.stringify(lit)}; front: ${after.map((x) => x.toFixed(2))}`;
});

await t.step(2, "3D printer profile 0.4 · PETG: play for fits 0.25", async () => {
  await desk();
  await click(P(), rightBtn("settings"));
  await sleep(400);
  await click(P(), P().locator("#popover .pop-nav:visible", { hasText: /^\s*Druk 3D i slicer/ }).first());
  await sleep(400);
  await click(P(), P().locator(".print-profile-list .chip", { hasText: "0.4 · PETG" }));
  await sleep(300);
  const s = await P().evaluate(() => { const v = window.sg.app && JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /settings|prefs/i.test(k) && localStorage.getItem(k).includes("printPlay")))); return { play: v.printPlay, moving: v.printPlayMoving, profile: v.printProfile }; });
  check(s.play === 0.25 && s.moving === 0.45 && s.profile === "0.4 · PETG", JSON.stringify(s));
  return JSON.stringify(s);
});

await t.step(3, "Notes by hand: a stroke across the box kept on it; Wipe all takes it away", async () => {
  await desk();
  await more("Notatki odręczne");
  await sleep(400);
  const c = await P().locator("canvas#view").boundingBox();
  const cx = c.x + c.width / 2, cy = c.y + c.height / 2;
  await P().mouse.move(cx - 80, cy);
  await P().mouse.down();
  for (let i = 0; i <= 20; i++) await P().mouse.move(cx - 80 + i * 8, cy + Math.sin(i / 3) * 15, { steps: 2 });
  await P().mouse.up();
  await sleep(500);
  const ink = await P().evaluate(() => window.sg.app.store.doc.ink ?? []);
  const { lo, hi } = await boxOf();
  const pts = ink[0]?.points ?? [];
  let inside = 0;
  for (let i = 0; i < pts.length; i += 3) if ([0, 1, 2].every((k) => pts[i + k] > lo[k] - 1 && pts[i + k] < hi[k] + 1)) inside++;
  await P().screenshot({ path: join(SHOTS, "view13-ink.png") });
  check(ink.length === 1 && pts.length / 3 > 5 && inside === pts.length / 3, `strokes ${ink.length}, points ${pts.length / 3}, on the box ${inside}`);
  await click(P(), P().locator("button:visible", { hasText: "Usuń wszystkie notatki" }).first());
  await sleep(300);
  const left = await P().evaluate(() => (window.sg.app.store.doc.ink ?? []).length);
  check(left === 0, `left ${left}`);
  return `${pts.length / 3} points on the box, then wiped`;
});

await t.step(4, "Export › Web page: the page draws the box, nothing from the internet", async () => {
  await desk();
  const html = (await grab(() => fileMenu(/^\s*Eksportuj/, /Strona WWW/))).toString("utf8");
  const page = await D.context.newPage();
  const asked = [];
  page.on("request", (r) => asked.push(r.url()));
  await page.setContent(html, { waitUntil: "load" });
  await sleep(500);
  const r = await page.evaluate(() => {
    const c = document.getElementById("c");
    const gl = c.getContext("webgl", { preserveDrawingBuffer: true });
    const px = new Uint8Array(4 * 64 * 64);
    gl.readPixels(Math.floor(c.width / 2) - 32, Math.floor(c.height / 2) - 32, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let model = 0;
    for (let i = 0; i < px.length; i += 4) if (Math.abs(px[i] - 43) + Math.abs(px[i + 1] - 46) + Math.abs(px[i + 2] - 49) > 30) model++;
    return { title: document.title, model, bodies: document.querySelectorAll("#list label").length };
  });
  await page.close();
  check(r.model > 1000 && r.bodies === 1 && !asked.some((u) => /^https?:/.test(u)), `${JSON.stringify(r)} asked ${JSON.stringify(asked)}`);
  return JSON.stringify(r);
});

if (D) await D.browser.close();
t.finish([]);
