/**
 * Airflow through a part that is open somewhere (25.12, after an owner's model: a shelled box with its end left open,
 * the outlet could not be picked - there is no face over an open end, and a sketch's shape drawn over it was not
 * taken). As a hand does it:
 * 1. Wstaw › Projekt takes a box 100 × 60 × 60 shelled to 1 mm with its right end open, a Ø20 hole in its top, and a
 *    sketch with a 50 × 50 square just inside the open end;
 * 2. Przepływ › Przez część: the top face tapped as the inlet; Wyloty, then the square seen through the open end tapped -
 *    it is taken as the outlet (lit), Dmuchnij at 10 m/s: as much out as in, a pressure drop, lines drawn.
 * 3. the same part without the square: a tap into the open end itself takes it, by its 1 mm rim, and it blows the same.
 * The app is read from the page (read only); taps and the file are real. The project file is made here.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/airflow-opening.real.mjs
 */
import { open, start, suite, click, clickAt, sleep, check, SHOTS, URL } from "./lib.mjs";
import { join } from "node:path";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";

const t = suite("airflow-opening");
const errors = [];
let D = null, P = null;
/** A fresh browser with the app started, nothing sent out of the machine. */
const fresh = async () => {
  if (D) (errors.push(...D.errors), await D.browser.close());
  D = await open({ url: "about:blank" });
  P = D.page;
  await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => r.abort());
  await P.goto(URL, { waitUntil: "load" });
  await P.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
  await start(P);
  t.use(P);
};
await fresh();
const word = (re) => P.locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
const btn = (re) => P.locator("button:visible", { hasText: re }).first();
const card = () => P.evaluate(() => [...document.querySelectorAll(".result-line")].filter((e) => e.getClientRects().length).map((e) => e.textContent.trim()).join("\n"));
const num = (s, re) => Number((s.match(re)?.[1] ?? "NaN").replace(",", "."));
const at = (p) => P.evaluate((p) => {
  const cm = window.sg.app.view.cam;
  const cam = cm.ortho ? cm.orthoCam : cm.persp;
  cam.updateMatrixWorld();
  const v = cam.position.clone().set(...p).project(cam);
  const r = document.querySelector("canvas#view").getBoundingClientRect();
  return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
}, p);

const dir = mkdtempSync(join(tmpdir(), "airflow-opening-"));
const file = join(dir, "Kanał.super.json");
const S = "sketch-duct0001-aaaa", E = "extrude-duct0002-bbbb", R = "rectduct";
const H = "sketch-duct0003-cccc", C = "circduct", X = "extrude-duct0004-dddd";
const O = "sketch-duct0005-eeee", Q = "rectopen";
const project = {
  format: "super", version: 2, name: "Kanał",
  features: [
    { id: S, name: "Sketch 01", type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: [{ id: R, kind: "rect", center: [50, 30], w: 100, h: 60, rotation: 0 }], hidden: true },
    { id: E, name: "Extrude 01", type: "extrude", source: { kind: "profile", sketch: S, regions: [{ c: [50, 30], a: 6000, k: [R], s: [2] }] }, distance: 60, mode: "auto" },
    { id: "shell-duct0006-ffff", name: "Shell 01", type: "shell", body: E, faces: [{ body: E, center: [100, 30, 30], normal: [1, 0, 0], area: 3600, step: E, curve: `${R}:1` }], thickness: 1 },
    { id: H, name: "Sketch 02", type: "sketch", plane: { origin: [0, 0, 60], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: [{ id: C, kind: "circle", center: [30, 30], radius: 10 }], hidden: true },
    { id: X, name: "Extrude 02", type: "extrude", source: { kind: "profile", sketch: H, regions: [{ c: [30, 30], a: Math.PI * 100, k: [C], s: [0.5] }] }, distance: -5, mode: "auto", target: E, byDirection: true },
    { id: O, name: "Sketch 03", type: "sketch", plane: { origin: [99, 0, 0], xDir: [0, 1, 0], normal: [1, 0, 0] }, entities: [{ id: Q, kind: "rect", center: [30, 30], w: 60, h: 60, rotation: 0 }] },
  ],
};
writeFileSync(file, JSON.stringify(project));
const bare = join(dir, "Kanał bez szkicu.super.json");
writeFileSync(bare, JSON.stringify({ ...project, features: project.features.filter((f) => f.id !== O) }));

const insert = async (file) => {
  await click(P, P.locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first());
  await sleep(300);
  await click(P, word(/^\s*Wstaw/));
  await sleep(300);
  const [ch] = await Promise.all([P.waitForEvent("filechooser", { timeout: 15000 }), click(P, word(/^\s*Projekt/))]);
  await ch.setFiles(file);
  await P.waitForFunction(() => window.sg.app.result?.bodies?.length > 0, null, { timeout: 60000 });
  await P.evaluate(() => window.sg.idle(60000));
  await click(P, P.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(600);
};
/** Airflow through the part, its top face the inlet, Outlets being picked. */
const through = async () => {
  const [wx, wy] = await at([50, 0, 30]);
  await clickAt(P, wx, wy);
  await sleep(300);
  await click(P, btn(/Cała bryła/));
  await sleep(400);
  await click(P, P.locator("button:visible", { hasText: /^\s*Więcej\s*$/ }).last());
  await sleep(500);
  await click(P, btn(/^\s*Przepływ\s*$/));
  await sleep(600);
  await click(P, btn(/Opływ brył/));
  await sleep(300);
  await click(P, btn(/^\s*Przez część\s*$/));
  await sleep(400);
  // The top face, away from its hole.
  const [tx, ty] = await at([75, 30, 60]);
  await clickAt(P, tx, ty);
  await sleep(400);
  await click(P, btn(/Wyloty/));
  await sleep(300);
};

await t.step(1, "Wstaw › Projekt: the open-ended box with a hole on top and a square inside its open end", async () => {
  await insert(file);
  const r = await P.evaluate(() => ({ bodies: window.sg.app.result.bodies.length, open: window.sg.app.result.bodies[0].openEdges?.length ?? 0, shapes: window.sg.app.view.profileList().length }));
  check(r.bodies === 1 && !r.open && r.shapes >= 1, JSON.stringify(r));
  return JSON.stringify(r);
});

await t.step(2, "Przez część: top face the inlet, the square over the open end the outlet; Dmuchnij: as much out as in", async () => {
  await through();
  // The square, seen through the open end (its middle, 1 mm inside).
  const [ox, oy] = await at([99, 30, 30]);
  await clickAt(P, ox, oy);
  await sleep(400);
  const slots = await P.evaluate(() => [...document.querySelectorAll("button.slot")].map((b) => b.textContent.trim()));
  const lit = await P.evaluate(() => JSON.stringify(window.sg.state().highlight ?? window.sg.state().lit ?? null));
  await P.screenshot({ path: join(SHOTS, "airflow-opening-picked.png") });
  check(slots.some((s) => /Wloty\s*1 ściana/.test(s)) && slots.some((s) => /Wyloty\s*1 ściana/.test(s)), `slots: ${JSON.stringify(slots)}`);
  await click(P, btn(/^\s*Dmuchnij\s*$/));
  await P.waitForFunction(() => (/Spadek ciśnienia/.test(document.body.innerText) || /Nie udało się/.test(document.body.innerText)) && !/Liczenie/.test(document.body.innerText), null, { timeout: 300000 });
  await sleep(800);
  const c = await card();

  await P.screenshot({ path: join(SHOTS, "airflow-opening-done.png") });
  const qin = num(c, /Wlot 1: [\d.,]+ m\/s [^·]*· ([\d.,]+) m³\/h/), qout = num(c, /Wylot 1: [\d.,]+ m\/s [^·]*· ([\d.,]+) m³\/h/);
  const drop = num(c, /Spadek ciśnienia wlot → wylot ([-\d.,e+]+)(?: ± [\d.,e+]+)? Pa/);
  const lines = await P.evaluate(() => { const l = window.sg.app.view.overlay.children.find((o) => o.name === "airflow-lines"); return l ? l.geometry.getAttribute("position").count / 2 : 0; });
  check(qin > 0 && Math.abs(qin - qout) < 0.08 * qin, `in ${qin} m³/h, out ${qout} m³/h`);
  check(drop > 0, `pressure drop ${drop} Pa`);
  check(lines > 20, `lines: ${lines} segments`);
  return `${lit} | ${c.replace(/\n/g, " | ")}`;
});

await t.step(3, "the same with no sketch: a tap into the open end takes the outlet by its 1 mm rim", async () => {
  await fresh();
  await insert(bare);
  await through();
  const [ox, oy] = await at([100, 30, 30]);
  await clickAt(P, ox, oy);
  await sleep(400);
  const slots = await P.evaluate(() => [...document.querySelectorAll("button.slot")].map((b) => b.textContent.trim()));
  check(slots.some((q) => /Wyloty\s*1 ściana/.test(q)), `after a tap into the opening: ${JSON.stringify(slots)}`);
  await click(P, btn(/^\s*Dmuchnij/));
  await sleep(500);
  await P.waitForFunction(() => /Spadek ciśnienia|Nie udało się/.test(document.body.innerText) && !/Liczenie/.test(document.body.innerText), null, { timeout: 60000 });
  await sleep(600);
  const c = await card();
  const qin = num(c, /Wlot 1: [\d.,]+ m\/s [^·]*· ([\d.,]+) m³\/h/), qout = num(c, /Wylot 1: [\d.,]+ m\/s [^·]*· ([\d.,]+) m³\/h/);
  check(qin > 0 && Math.abs(qin - qout) < 0.08 * qin, `in ${qin} m³/h, out ${qout} m³/h: ${c}`);
  return `in ${qin}, out ${qout} m³/h`;
});

// (Requests out of the machine are cut off here: the browser says so in the console - not the app's error.)
const failed = t.finish([...errors, ...D.errors].filter((e) => !/ERR_FAILED/.test(e)));
await D.browser.close();
process.exit(failed ? 1 : 0);
