/**
 * Thin walls (26.12, after an owner's model: a box shelled to 0.5 mm, half a metre across) as a hand does it.
 * 1. More › Wstaw › Projekt takes a project saved as "….super.json" (the phone saves them so; it said "the app does
 *    not read this kind of file"): a box 300 × 200 × 150 shelled to 0.5 mm, open at the top;
 * 2. Stress Analysis on it: front face held, right face pushed, Oblicz - it solves (the bricks found no room in walls
 *    so thin: "Hold at least one face fixed"), as a shell, and says so;
 * 3. Animuj obciążenie: the bent body moves back and forth; stopped, it stays bent as solved;
 * 4. Airflow round it, Płynące linie: the lines' colours run along them (pulses), and the smoke specks are coloured.
 * The app is read from the page (read only); taps and the file are real. The project file is made here.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/thinwalls.real.mjs
 */
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";
import { join } from "node:path";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";

const t = suite("thinwalls");
const D = await open({ url: "about:blank" });
await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => r.abort());
await D.page.goto((await import("./lib.mjs")).URL, { waitUntil: "load" });
await D.page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
await start(D.page);
t.use(D.page);
const P = D.page;
const word = (re) => P.locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();

const dir = mkdtempSync(join(tmpdir(), "thinwalls-"));
const file = join(dir, "Skrzynka (1).super.json");
const S = "sketch-thin0001-aaaa", E = "extrude-thin0002-bbbb", R = "rectthin";
writeFileSync(file, JSON.stringify({
  format: "super", version: 2, name: "Skrzynka",
  features: [
    { id: S, name: "Sketch 01", type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: [{ id: R, kind: "rect", center: [0, 0], w: 300, h: 200, rotation: 0 }] },
    { id: E, name: "Extrude 01", type: "extrude", source: { kind: "profile", sketch: S, regions: [{ c: [0, 0], a: 60000, k: [R], s: [2] }] }, distance: 150, mode: "auto" },
    { id: "shell-thin0003-cccc", name: "Shell 01", type: "shell", body: E, faces: [{ body: E, center: [0, 0, 150], normal: [0, 0, 1], area: 60000, step: E, curve: `cap:1@${R}:0` }], thickness: 0.5 },
  ],
}));

const box = () => P.evaluate(() => { const b = window.sg.app.result.bodies[0]; if (!b) return null; const q = b.positions; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < q.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[i + k]); hi[k] = Math.max(hi[k], q[i + k]); } return { lo, hi, faces: b.faces.length }; });

await t.step(1, "Wstaw › Projekt takes \"Skrzynka (1).super.json\": the shelled box is there", async () => {
  await click(P, P.locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first());
  await sleep(300);
  await click(P, word(/^\s*Wstaw/));
  await sleep(300);
  const [ch] = await Promise.all([P.waitForEvent("filechooser", { timeout: 15000 }), click(P, word(/^\s*Projekt/))]);
  await ch.setFiles(file);
  await P.waitForFunction(() => window.sg.app.result?.bodies?.length > 0, null, { timeout: 60000 });
  await P.evaluate(() => window.sg.idle(60000));
  const b = await box();
  const toast = await P.evaluate(() => document.body.innerText.match(/Nie można wstawić[^\n]*/)?.[0] ?? "");
  check(b && Math.abs(b.hi[0] - b.lo[0] - 300) < 0.01 && Math.abs(b.hi[2] - b.lo[2] - 150) < 0.01 && b.faces >= 10 && !toast, `body: ${JSON.stringify(b)}; ${toast}`);
  await click(P, P.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(600);
  return JSON.stringify(b);
});

const at = (p) => P.evaluate((p) => {
  const cm = window.sg.app.view.cam;
  const cam = cm.ortho ? cm.orthoCam : cm.persp;
  cam.updateMatrixWorld();
  const v = cam.position.clone().set(...p).project(cam);
  const r = document.querySelector("canvas#view").getBoundingClientRect();
  return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
}, p);
const resultPos = () => P.evaluate(() => { const m = window.sg.app.view.overlay.children.find((c) => c.isMesh && c.geometry.getAttribute("color")); if (!m) return null; const a = m.geometry.getAttribute("position"); let s = 0; for (let i = 0; i < a.count; i++) s += a.getX(i) + a.getY(i) * 1.3 + a.getZ(i) * 1.7; return s; });

await t.step(2, "Stress Analysis on the 0.5 mm walls: front held, right pushed, Oblicz - solved as a shell", async () => {
  const b = await box();
  const mid = (k) => (b.lo[k] + b.hi[k]) / 2;
  const [x0, y0] = await at([mid(0), b.lo[1], mid(2)]);
  await clickAt(P, x0, y0);
  await sleep(300);
  await click(P, P.locator("button:visible", { hasText: /Cała bryła/ }).first());
  await sleep(400);
  await click(P, P.locator("button:visible", { hasText: /^\s*Więcej\s*$/ }).last());
  await sleep(500);
  await click(P, P.locator("button:visible", { hasText: /^\s*Analiza\s*$/ }).first());
  await sleep(600);
  await clickAt(P, x0, y0);
  await sleep(400);
  await click(P, P.locator("button:visible", { hasText: /Siła na/ }).first());
  await sleep(300);
  const [x1, y1] = await at([b.hi[0], mid(1), mid(2)]);
  await clickAt(P, x1, y1);
  await sleep(400);
  await click(P, P.locator("button:visible", { hasText: /^\s*Oblicz\s*$/ }).first());
  await P.waitForFunction(() => [...document.querySelectorAll(".fea-card")].some((e) => /Współczynnik bezpieczeństwa/.test(e.innerText) && e.getClientRects().length) || /Nie udało się obliczyć[^\n]*/.test(document.body.innerText), null, { timeout: 240000 });
  const text = await P.evaluate(() => (document.querySelector(".fea-card")?.innerText ?? document.body.innerText.match(/Nie udało się obliczyć[^\n]*/)?.[0] ?? "").replace(/\s+/g, " "));
  await P.screenshot({ path: join(SHOTS, "thinwalls-fea.png") });
  check(/cienkie ścianki jako powłoka 0[.,]50 mm/.test(text) && /Współczynnik bezpieczeństwa/.test(text), `result: ${text}`);
  return text.slice(0, 260);
});

await t.step(3, "Animuj obciążenie: the bent body moves; Zatrzymaj: it stays as solved", async () => {
  const still = await resultPos();
  await click(P, P.locator("button:visible", { hasText: /^\s*Animuj obciążenie\s*$/ }).first());
  const seen = [];
  for (let i = 0; i < 8; i++) {
    await sleep(300);
    seen.push(await resultPos());
  }
  await click(P, P.locator("button:visible", { hasText: /^\s*Zatrzymaj animację\s*$/ }).first());
  await sleep(400);
  const after = await resultPos();
  const spread = Math.max(...seen) - Math.min(...seen);
  check(spread > 1 && Math.abs(after - still) < 1e-3 * Math.abs(still) + 1e-6, `moving: ${spread.toFixed(1)} across 8 frames; stopped: ${after?.toFixed(1)} vs solved ${still?.toFixed(1)}`);
  await P.keyboard.press("Escape");
  await sleep(500);
  return `spread ${spread.toFixed(1)}`;
});

await t.step(4, "Airflow round it, Płynące linie: pulses run along the lines; the smoke specks are coloured", async () => {
  const bx = await box();
  const [x0, y0] = await at([(bx.lo[0] + bx.hi[0]) / 2, bx.lo[1], (bx.lo[2] + bx.hi[2]) / 2]);
  if (!(await P.evaluate(() => (window.sg.state().selection ?? []).length))) {
    await clickAt(P, x0, y0);
    await sleep(300);
    await click(P, P.locator("button:visible", { hasText: /Cała bryła/ }).first());
    await sleep(400);
  }
  await click(P, P.locator("button:visible", { hasText: /^\s*Więcej\s*$/ }).last());
  await sleep(500);
  await click(P, P.locator("button:visible", { hasText: /^\s*Przepływ\s*$/ }).first());
  await sleep(600);
  await click(P, P.locator("button:visible", { hasText: /^\s*Dmuchnij\s*$/ }).first());
  await P.waitForFunction(() => /Współczynnik oporu/.test(document.body.innerText), null, { timeout: 240000 });
  await sleep(600);
  const colours = () => P.evaluate(() => { const l = window.sg.app.view.overlay.children.find((c) => c.name === "airflow-lines"); if (!l) return null; return +l.material.uniforms.t.value.toFixed(2); });
  // (The light along the lines is drawn by the graphics card since 26.12.2026: how far it has run, and the picture itself.)
  const look = async () => (await P.locator("canvas#view").screenshot()).toString("base64");
  const before = await colours();
  await click(P, P.locator("button:visible", { hasText: /^\s*Płynące linie\s*$/ }).first());
  await sleep(500);
  const a = await colours(), pa = await look();
  await sleep(700);
  const b = await colours(), pb = await look();
  const moved = b - a;
  await click(P, P.locator("button:visible", { hasText: /^\s*Dym\s*$/ }).first());
  await sleep(800);
  const specks = await P.evaluate(() => { const s = window.sg.app.view.overlay.children.find((o) => o.name === "airflow-smoke"); if (!s) return null; const c = s.geometry.getAttribute("color"); const set = new Set(); for (let i = 0; i < c.count; i++) set.add(`${c.getX(i).toFixed(2)},${c.getZ(i).toFixed(2)}`); return { n: c.count, kinds: set.size }; });
  await P.screenshot({ path: join(SHOTS, "thinwalls-flow.png") });
  await click(P, P.locator("button:visible", { hasText: /^\s*Płynące linie\s*$/ }).first());
  await sleep(300);
  await click(P, P.locator("button:visible", { hasText: /^\s*Dym\s*$/ }).first());
  await sleep(400);
  const back = await colours();
  const state = await P.evaluate(() => { const t = window.sg.app.tool; return { flowing: t?.flowing, smoke: t?.smoke }; });
  check(before === -1 && a > 0 && moved > 5 && pa !== pb && specks && specks.kinds > 5 && JSON.stringify(back) === JSON.stringify(before), `pulses: run on by ${moved} in 0.7 s, the picture changed ${pa !== pb}; specks ${JSON.stringify(specks)}; off again: as before ${JSON.stringify(back) === JSON.stringify(before)} (${JSON.stringify(state)}; ${before} → ${back})`);
  return `light run on by ${moved}; ${JSON.stringify(specks)}`;
});

const failed = t.finish([]);
await D.browser.close();
process.exit(failed ? 1 : 0);
