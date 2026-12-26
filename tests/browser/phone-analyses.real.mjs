/**
 * An owner's remarks from a phone (25.12), by a finger on an upright phone:
 * 1. the Browser panel stays as it was left: put away and the app opened anew - still away; opened - open again;
 * 2. Strength: before anything is picked a card says what to tap and what "held" means, with all the words in a window;
 *    a kind of material (steel, wood…) and one of its own; worked out in steel, then in pine: pine bends more;
 * 3. Airflow through a part: how far it is stands on the page with no menu open, Stop stops it; then to the end, the
 *    air followed past the outlet (its lines go on a good way out of the part), and a slice through it.
 * 4. the same followed as far as it goes: lines and smoke all the way to the far end (they stopped at the outlet).
 * The app is read from the page (read only). The project file is made here.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/phone-analyses.real.mjs   (SG_ONLY=2,3)
 */
import { suite, check, sleep, SHOTS } from "./lib.mjs";
import { openTouch } from "./touch.mjs";
import { join } from "node:path";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("phone-analyses");
const T = await openTouch({ view: { width: 412, height: 829 }, storage: { "supergeometry.uiScale": "0.72" } });
const P = T.page;
t.use(P);
const finger = async (type, x, y) => T.cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 0, radiusX: 6, radiusY: 6, force: 1 }] });
const tapAt = async (x, y) => (await finger("touchStart", x, y), await sleep(50), await finger("touchEnd"), await sleep(350));
const mid = async (loc) => {
  await loc.waitFor({ state: "visible", timeout: 8000 });
  await loc.scrollIntoViewIfNeeded();
  const [x, y, ok] = await loc.evaluate((e) => {
    const r = e.getBoundingClientRect();
    const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    const h = document.elementFromPoint(x, y);
    return [x, y, !!h && (h === e || e.contains(h))];
  });
  check(ok, `nothing of ${loc} under a finger at ${Math.round(x)}, ${Math.round(y)}`);
  return [x, y];
};
const tap = async (loc) => tapAt(...(await mid(loc)));
const btn = (re) => P.locator("button:visible", { hasText: re }).first();
const step = (n, name, fn) => (ONLY.length && !ONLY.includes(n) ? null : t.step(n, name, fn));
const begin = async () => {
  await P.waitForSelector(".library-close", { state: "visible", timeout: 30000 });
  await sleep(700);
  await tap(P.locator(".library-close").first());
  await P.locator(".tutorial-ask button").first().waitFor({ state: "visible", timeout: 2500 }).then(() => tap(P.locator(".tutorial-ask button").first()), () => {});
};
const at = (p) => P.evaluate((p) => {
  const cm = window.sg.app.view.cam, cam = cm.ortho ? cm.orthoCam : cm.persp;
  cam.updateMatrixWorld();
  const v = cam.position.clone().set(...p).project(cam);
  const r = document.querySelector("canvas#view").getBoundingClientRect();
  return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
}, p);
const more = async (re) => (await tap(P.locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first()), await tap(btn(re)));

const dir = mkdtempSync(join(tmpdir(), "phone-analyses-"));
const file = join(dir, "Kanał.super.json");
const S = "sketch-duct0001-aaaa", E = "extrude-duct0002-bbbb", R = "rectduct";
const H = "sketch-duct0003-cccc", C = "circduct", X = "extrude-duct0004-dddd", O = "sketch-duct0005-eeee";
writeFileSync(file, JSON.stringify({
  format: "super", version: 2, name: "Kanał",
  features: [
    { id: S, name: "Sketch 01", type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: [{ id: R, kind: "rect", center: [50, 30], w: 100, h: 60, rotation: 0 }], hidden: true },
    { id: E, name: "Extrude 01", type: "extrude", source: { kind: "profile", sketch: S, regions: [{ c: [50, 30], a: 6000, k: [R], s: [2] }] }, distance: 60, mode: "auto" },
    { id: "shell-duct0006-ffff", name: "Shell 01", type: "shell", body: E, faces: [{ body: E, center: [100, 30, 30], normal: [1, 0, 0], area: 3600, step: E, curve: `${R}:1` }], thickness: 2 },
    { id: H, name: "Sketch 02", type: "sketch", plane: { origin: [0, 0, 60], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: [{ id: C, kind: "circle", center: [30, 30], radius: 10 }], hidden: true },
    { id: X, name: "Extrude 02", type: "extrude", source: { kind: "profile", sketch: H, regions: [{ c: [30, 30], a: Math.PI * 100, k: [C], s: [0.5] }] }, distance: -5, mode: "auto", target: E, byDirection: true },
    { id: O, name: "Sketch 03", type: "sketch", plane: { origin: [98, 0, 0], xDir: [0, 1, 0], normal: [1, 0, 0] }, entities: [{ id: "rectopen", kind: "rect", center: [30, 30], w: 60, h: 60, rotation: 0 }] },
  ],
}));

const shown = () => P.evaluate(() => { const p = document.getElementById("items"); return !!p && p.classList.contains("open"); });
await step(1, "the Browser panel as it was left, after the app is opened anew", async () => {
  await begin();
  const first = await shown();
  const flip = () => tap(P.locator("#items-btn"));
  await flip();
  const now = await shown();
  check(now !== first, `the panel did not change: ${first} → ${now}`);
  await P.reload();
  await begin();
  check((await shown()) === now, `left ${now}, after opening anew ${await shown()}`);
  await flip();
  await P.reload();
  await begin();
  check((await shown()) === !now, `left ${!now}, after opening anew ${await shown()}`);
  // (Away for the rest: a phone's room.)
  if (await shown()) await flip();
  return `${first} → ${now} → ${!now}`;
});
if (ONLY.length && !ONLY.includes(1)) await begin();

await t.step(0, "the part opened", async () => {
  await more(/^\s*Wstaw/);
  const [ch] = await Promise.all([P.waitForEvent("filechooser", { timeout: 15000 }), tap(btn(/^\s*Projekt/))]);
  await ch.setFiles(file);
  await P.waitForFunction(() => window.sg.app.result?.bodies?.length > 0, null, { timeout: 60000 });
  await P.evaluate(() => window.sg.idle(60000));
  await tap(P.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(500);
});

/** Options on the line opened, one of its choices opened, and one of what it offers tapped. */
const options = () => P.locator(".sn-kids:visible, .sn-sheet:visible");
const openOptions = async () => (await options().count()) || (await tap(btn(/^\s*Opcje/)));
const choose = async (what, re) => {
  await openOptions();
  await tap(btn(new RegExp(`^\\s*${what}`)));
  await tap(btn(re));
  await sleep(200);
};
const card = P.locator(".strength-card:not(.guide-card):not(.work-card)");
const going = () => P.evaluate(() => { const e = document.querySelector(".work-card .strength-part"); return e && e.getClientRects().length ? e.textContent : null; });
const menuOpen = () => P.evaluate(() => [...document.querySelectorAll(".sn-sheet, .sn-kids")].some((e) => e.getClientRects().length));

await step(2, "Strength: what to tap and what held means; steel, then pine, which bends more", async () => {
  await more(/^\s*Wytrzymałość/);
  const guide = P.locator(".guide-card");
  check(/nie mogą się ruszyć/.test(await guide.innerText()), await guide.innerText());
  await tap(guide.locator("button", { hasText: "Co to znaczy?" }));
  const words = await P.locator(".explain").innerText();
  await P.screenshot({ path: join(SHOTS, "phone-words.png") });
  check(/Unieruchomione/.test(words) && /przykręcona/.test(words) && /Obciążenie stałe/.test(words), words.slice(0, 300));
  await tap(P.locator(".explain button", { hasText: "Gotowe" }));
  await tapAt(...(await at([20, 0, 20])));
  await tap(btn(/Naciskane/));
  check(/na które działa/.test(await guide.innerText()), `after a face held: ${await guide.innerText()}`);
  await choose("Rodzaj", /^\s*Stal i żeliwo/);
  await tap(btn(/^\s*Opcje/));
  await tapAt(...(await at([70, 30, 60])));
  const bends = async () => {
    await P.waitForFunction(() => { const c = document.querySelector(".strength-card:not(.guide-card)"); return c && !c.querySelector(".strength-busy") && /Szacunek/.test(c.innerText); }, null, { timeout: 60000 });
    return (await card.innerText()).replace(/\s+/g, " ");
  };
  const steel = await bends();
  await P.screenshot({ path: join(SHOTS, "phone-strength-steel.png") });
  check((await guide.count()) === 0, "the guide still there with an answer");
  await choose("Rodzaj", /^\s*Drewno/);
  await P.waitForFunction((w) => document.querySelector(".strength-card")?.innerText.replace(/\s+/g, " ") !== w, steel, { timeout: 8000 });
  const wood = await bends();
  const much = (x) => Number(x.match(/([\d.,]+)\s*(mm|µm)/)?.[1].replace(",", ".")) * (/µm/.test(x) ? 1e-3 : 1);
  check(/włókien/.test(wood) && !/drukuj|wydruk/i.test(steel + wood), `${steel} || ${wood}`);
  check(much(wood) >= much(steel), `steel ${steel} || wood ${wood}`);
  // (The bar's own ✕, its last button.)
  await tap(P.locator("#sentence button.sn-end-btn:visible").last());
  await P.waitForFunction(() => !window.sg.app.activeTool, null, { timeout: 5000 });
  await sleep(300);
  return `${steel} || ${wood}`;
});

await step(3, "Airflow: how far it is with no menu open, Stop, then the jet past the outlet and a slice", async () => {
  await more(/^\s*Przepływ/);
  await sleep(400);
  await choose("Powietrze", /^\s*Przez część/);
  if (await menuOpen()) await tap(btn(/^\s*Opcje/));
  check(/Wloty/.test(await P.locator(".guide-card").innerText()), "no word of the inlets");
  await tapAt(...(await at([75, 30, 60])));
  await tap(btn(/^\s*Wyloty/));
  await tapAt(...(await at([98, 30, 30])));
  await P.screenshot({ path: join(SHOTS, "phone-airflow-picked.png") });
  const blow = async () => {
    if (!(await btn(/^\s*Dmuchnij/).count())) await openOptions();
    await tap(btn(/^\s*Dmuchnij/));
    if (await menuOpen()) await tap(btn(/^\s*Opcje/));
  };
  await blow();
  await P.waitForFunction(() => /[1-9]\d*% · \d+ s/.test(document.querySelector(".work-card .strength-part")?.textContent ?? ""), null, { timeout: 30000, polling: 100 });
  const said = await going();
  check(!(await menuOpen()) && said, `progress ${said}, a menu open: ${await menuOpen()}`);
  await P.screenshot({ path: join(SHOTS, "phone-airflow-busy.png") });
  await tap(P.locator(".work-card .strength-stop"));
  await sleep(300);
  check((await going()) === null, `after Stop: ${await going()}`);
  await blow();
  await P.waitForFunction(() => !document.querySelector(".work-card") && /Spadek ciśnienia/.test(document.body.innerText), null, { timeout: 280000, polling: 250 });
  await sleep(500);
  const far = await P.evaluate(() => {
    const l = window.sg.app.view.overlay.children.find((o) => o.name === "airflow-lines");
    if (!l) return null;
    const p = l.geometry.getAttribute("position");
    let x = -Infinity;
    for (let i = 0; i < p.count; i++) x = Math.max(x, p.getX(i));
    return x;
  });
  // (The part ends at 100; the air is followed two of its lengths on.)
  check(far > 250, `the lines end at x = ${far}`);
  const cardText = await P.evaluate(() => document.body.innerText.match(/Za wylotem[^\n]*/)?.[0] ?? "");
  check(/m\/s/.test(cardText), `the jet's speeds: "${cardText}"`);
  await P.screenshot({ path: join(SHOTS, "phone-airflow-done.png") });
  await choose("Przekrój", /^\s*Pionowy, wzdłuż X/);
  const slice = await P.evaluate(() => window.sg.app.view.overlay.children.find((o) => o.name === "airflow-slice")?.geometry.index?.count ?? 0);
  // (No air over the shut top round the hole, though its whole face was tapped; from x = 70 on it is the room's.)
  const above = await P.evaluate(() => { const p = window.sg.app.view.overlay.children.find((o) => o.name === "airflow-slice").geometry.getAttribute("position"); let n = 0; for (let i = 0; i < p.count; i++) if (p.getZ(i) > 61 && p.getX(i) > 45 && p.getX(i) < 65) n++; return n; });
  await openOptions();
  await tap(btn(/^\s*Dopasuj z powietrzem/));
  if (await menuOpen()) await tap(btn(/^\s*Opcje/));
  // (The view glides there: until it stands still.)
  for (let was = NaN, k = 0; k < 40; k++) {
    await sleep(300);
    const [x] = await at([290, 30, 30]);
    if (Math.abs(x - was) < 0.1) break;
    was = x;
  }
  await P.screenshot({ path: join(SHOTS, "phone-airflow-slice.png") });
  check(slice > 3000 && above === 0, `the slice: ${slice}, over the shut top ${above}`);
  const [ex] = await at([290, 30, 30]);
  const w = await P.evaluate(() => innerWidth);
  check(ex > 0 && ex < w, `the far end of the air at ${ex} px of ${w}`);
  return `${said} · lines to ${Math.round(far)} mm · ${cardText}`;
});

await step(4, "Airflow followed as far as it goes: lines and smoke to the far end, no invisible wall (26.12)", async () => {
  // (On its own: the openings picked here.)
  if (!(await P.evaluate(() => window.sg.state().tool === "airflow"))) {
    await more(/^\s*Przepływ/);
    await sleep(400);
    await choose("Powietrze", /^\s*Przez część/);
    if (await menuOpen()) await tap(btn(/^\s*Opcje/));
    await tapAt(...(await at([75, 30, 60])));
    await tap(btn(/^\s*Wyloty/));
    await tapAt(...(await at([98, 30, 30])));
  }
  await choose("Za wylotami", /^\s*Najdalej/);
  if (!(await btn(/^\s*Dmuchnij/).count())) await openOptions();
  await tap(btn(/^\s*Dmuchnij/));
  if (await menuOpen()) await tap(btn(/^\s*Opcje/));
  await P.waitForFunction(() => !!document.querySelector(".work-card"), null, { timeout: 20000, polling: 50 });
  await P.waitForFunction(() => !document.querySelector(".work-card") && /Spadek ciśnienia/.test(document.body.innerText), null, { timeout: 600000, polling: 250 });
  const text = await P.evaluate(() => document.body.innerText.match(/Za wylotem[^\n]*/)?.[0] ?? "");
  const speeds = [...text.matchAll(/mm: ([\d.e-]+) m\/s/g)].map((m) => Number(m[1]));
  check(speeds.length === 4 && speeds.every((v, k) => v > 0.2 * speeds[0] && (!k || v <= speeds[k - 1] * 1.05)), text);
  await openOptions();
  await tap(btn(/^\s*Dym\s*$/));
  if (await menuOpen()) await tap(btn(/^\s*Opcje/));
  await sleep(2500);
  // (The part ends at 100, and is 100 long: followed 800 on. Specks in each quarter of that; lines nearly all the way.)
  const s = await P.evaluate(() => {
    const o = window.sg.app.view.overlay.children, by = (n) => o.find((c) => c.name === n)?.geometry.getAttribute("position");
    const [l, k] = [by("airflow-lines"), by("airflow-smoke")], quarters = [0, 0, 0, 0];
    let x = -Infinity;
    for (let i = 0; i < (l?.count ?? 0); i++) x = Math.max(x, l.getX(i));
    for (let i = 0; i < (k?.count ?? 0); i++) { const q = Math.floor((k.getX(i) - 100) / 200); if (q >= 0 && q < 4) quarters[q]++; }
    return { x, quarters };
  });
  await openOptions();
  await tap(btn(/^\s*Dopasuj z powietrzem/));
  if (await menuOpen()) await tap(btn(/^\s*Opcje/));
  await sleep(2500);
  await P.screenshot({ path: join(SHOTS, "phone-airflow-far.png") });
  check(s.x > 850 && s.quarters.every((n) => n > 100), JSON.stringify(s));
  return `${text} · ${JSON.stringify(s)}`;
});

const failed = t.finish(T.errors.filter((e) => !/ERR_FAILED|ERR_/.test(e)));
await T.browser.close();
process.exit(failed ? 1 : 0);
