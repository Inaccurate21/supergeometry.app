/**
 * Three remarks of an owner's from a phone (25.12), by a finger on an upright phone (its interface at 72%, as the
 * owner has it; the top bar at 100%):
 * 1. undo and redo stand over the bottom line, not beside it;
 * 2. the top bar is pushed sideways by a finger when it does not fit: whole words, More reached and opened (its menu
 *    whole), the swipe itself opens nothing, and back again;
 * 3. Strength of a thin-walled box (500 × 600 × 300, walls 0.5 mm, which before went on without end): how far it is and
 *    the seconds are shown, Stop stops it, and worked out again it ends with an answer.
 * The app is read from the page (read only). The project file is made here.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/phone-bars-strength.real.mjs   (SG_ONLY=2,3)
 */
import { suite, check, sleep, SHOTS } from "./lib.mjs";
import { openTouch } from "./touch.mjs";
import { join } from "node:path";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("phone-bars-strength");
let T = null, P = null;
const errors = [];
const mid = async (loc) => {
  await loc.waitFor({ state: "visible", timeout: 8000 });
  const [x, y, ok] = await loc.evaluate((e) => {
    const r = e.getBoundingClientRect();
    const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    const h = document.elementFromPoint(x, y);
    return [x, y, !!h && (h === e || e.contains(h))];
  });
  check(ok, `nothing of ${loc} under a finger at ${Math.round(x)}, ${Math.round(y)}`);
  return [x, y];
};
const finger = async (type, x, y) => T.cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 0, radiusX: 6, radiusY: 6, force: 1 }] });
const tapAt = async (x, y) => (await finger("touchStart", x, y), await sleep(50), await finger("touchEnd"), await sleep(350));
const tap = async (loc) => tapAt(...(await mid(loc)));
const swipe = async (x, y, dx) => {
  await finger("touchStart", x, y);
  for (let i = 1; i <= 12; i++) (await finger("touchMove", x + (dx * i) / 12, y), await sleep(16));
  await finger("touchEnd");
  await sleep(400);
};
/** The phone with this interface size, the start window closed. */
const phone = async (scale) => {
  if (T) (errors.push(...T.errors), await T.browser.close());
  T = await openTouch({ view: { width: 412, height: 829 }, storage: { "supergeometry.uiScale": scale } });
  P = T.page;
  t.use(P);
  await P.waitForSelector(".library-close", { state: "visible", timeout: 30000 });
  await sleep(700);
  await tap(P.locator(".library-close").first());
  await P.locator(".tutorial-ask button").first().waitFor({ state: "visible", timeout: 2500 }).then(() => tap(P.locator(".tutorial-ask button").first()), () => {});
};
const btn = (re) => P.locator("button:visible", { hasText: re }).first();
const step = (n, name, fn) => (ONLY.length && !ONLY.includes(n) ? null : t.step(n, name, fn));
const rects = (...ids) => P.evaluate((ids) => ids.map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return { id, l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom) }; }), ids);

const dir = mkdtempSync(join(tmpdir(), "phone-strength-"));
const file = join(dir, "Skrzynia.super.json");
const S = "sketch-thin0001-aaaa", E = "extrude-thin0002-bbbb", R = "rectthin";
writeFileSync(file, JSON.stringify({
  format: "super", version: 2, name: "Skrzynia",
  features: [
    { id: S, name: "Sketch 01", type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: [{ id: R, kind: "rect", center: [250, 300], w: 500, h: 600, rotation: 0 }], hidden: true },
    { id: E, name: "Extrude 01", type: "extrude", source: { kind: "profile", sketch: S, regions: [{ c: [250, 300], a: 300000, k: [R], s: [2] }] }, distance: 300, mode: "auto" },
    { id: "shell-thin0003-cccc", name: "Shell 01", type: "shell", body: E, faces: [{ body: E, center: [500, 300, 150], normal: [1, 0, 0], area: 180000, step: E, curve: `${R}:1` }], thickness: 0.5 },
  ],
}));

await phone("0.72");
await t.step(0, "Więcej › Wstaw › Projekt: the thin box is opened", async () => {
  await tap(btn(/^\s*Wstaw/).or(P.locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ })).first());
  if (await P.locator("button.sn-word:visible", { hasText: /^\s*Wstaw/ }).count()) await tap(P.locator("button.sn-word:visible", { hasText: /^\s*Wstaw/ }).first());
  const [ch] = await Promise.all([P.waitForEvent("filechooser", { timeout: 15000 }), tap(btn(/^\s*Projekt/))]);
  await ch.setFiles(file);
  await P.waitForFunction(() => window.sg.app.result?.bodies?.length > 0, null, { timeout: 60000 });
  await P.evaluate(() => window.sg.idle(60000));
  await tap(P.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(500);
});

await step(1, "undo and redo over the bottom line, at 72%", async () => {
  const [u, l] = await rects("undo-dock", "sentence");
  await P.screenshot({ path: join(SHOTS, "phone-bars.png") });
  check(u.b <= l.t + 2, `undo ${JSON.stringify(u)}, the line ${JSON.stringify(l)}`);
  return `undo ends at ${u.b}, the line starts at ${l.t}`;
});

await step(3, "Strength of a 0.5 mm box: the part done shown, Stop, then an answer", async () => {
  await tap(P.locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first());
  await tap(btn(/^\s*Wytrzymałość/));
  const at = (p) => P.evaluate((p) => {
    const cm = window.sg.app.view.cam, cam = cm.ortho ? cm.orthoCam : cm.persp;
    cam.updateMatrixWorld();
    const v = cam.position.clone().set(...p).project(cam);
    const r = document.querySelector("canvas#view").getBoundingClientRect();
    return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
  }, p);
  await tapAt(...(await at([250, 0, 150])));
  await tap(btn(/Naciskane/));
  await tapAt(...(await at([250, 300, 300])));
  const card = P.locator(".strength-card");
  await P.waitForFunction(() => /\d+% · \d+ s/.test(document.querySelector(".strength-part")?.textContent ?? ""), null, { timeout: 8000, polling: 50 });
  const going = (await card.innerText()).replace(/\s+/g, " ");
  await P.screenshot({ path: join(SHOTS, "phone-strength-busy.png") });
  await tap(P.locator(".strength-stop"));
  await sleep(300);
  check(/Przerwano/.test(await card.innerText()), `after Stop: ${await card.innerText()}`);
  // A face more held (the far side): worked out again, to the end.
  await tap(btn(/Unieruchomione/));
  await tapAt(...(await at([250, 300, 300])));
  await tap(btn(/Naciskane/));
  await tapAt(...(await at([250, 300, 300])));
  const t0 = Date.now();
  await P.waitForSelector(".strength-bar", { timeout: 60000 });
  const s = (Date.now() - t0) / 1000;
  await sleep(300);
  await P.screenshot({ path: join(SHOTS, "phone-strength-done.png") });
  const said = (await card.innerText()).replace(/\s+/g, " ");
  check(/Szacunek/.test(said) && /%/.test(said), said);
  return `"${going}" → Stop → an answer in ${s.toFixed(1)} s: ${said.slice(0, 160)}`;
});

// (At its usual size the bar is wider than this phone.)
if (!ONLY.length || ONLY.includes(2)) await phone("1");
await step(2, "the top bar pushed by a finger: whole words, More reached and opened, and back", async () => {
  const words = await P.evaluate(() => ["file-btn", "items-btn", "history-btn", "more-btn"].map((id) => { const b = document.getElementById(id); return [b.innerText.trim(), [b, ...b.querySelectorAll("*")].some((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow === "hidden")]; }));
  check(words.every(([w, cut]) => w.length >= 3 && !cut), `cut words: ${JSON.stringify(words)}`);
  const w = await P.evaluate(() => innerWidth);
  const [m0] = await rects("more-btn");
  const [hx, hy] = await mid(P.locator("#history-btn").or(P.locator("#items-btn")).first());
  check(m0.r > w, `the bar fits already, nothing to swipe: ${JSON.stringify(m0)} of ${w}`);
  await swipe(hx, hy, -220);
  const [m1] = await rects("more-btn");
  const menus = await P.locator(".menu:visible").count();
  await P.screenshot({ path: join(SHOTS, "phone-topbar-swiped.png") });
  check(m1.r <= w + 1 && m1.r < m0.r, `More at ${m0.l}…${m0.r}, after the swipe ${m1.l}…${m1.r} of ${w}`);
  check(!menus, "the swipe opened a menu");
  await tap(P.locator("#more-btn"));
  const menu = await P.evaluate(() => { const e = [...document.querySelectorAll(".menu")].find((q) => q.getClientRects().length); if (!e) return null; const r = e.getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(60, r.height / 2)); return { l: r.left, r: r.right, seen: e.contains(h) }; });
  await P.screenshot({ path: join(SHOTS, "phone-topbar-more.png") });
  check(menu && menu.seen && menu.l >= -1 && menu.r <= w + 1, `More's menu: ${JSON.stringify(menu)}`);
  await tap(P.locator("#more-btn"));
  const [sx, sy] = await mid(P.locator("#history-btn"));
  await swipe(sx, sy, 300);
  const [m2] = await rects("more-btn");
  check(Math.abs(m2.l - m0.l) <= 2, `swiped back: More at ${m2.l}, was ${m0.l}`);
  return `More ${m0.r} → ${m1.r} of ${w} px, its menu whole; back at ${m2.r}`;
});

const failed = t.finish([...errors, ...T.errors].filter((e) => !/ERR_FAILED|ERR_/.test(e)));
await T.browser.close();
process.exit(failed ? 1 : 0);
