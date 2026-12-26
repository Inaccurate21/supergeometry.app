/**
 * Airflow, the three stages, as a hand does it (a tube from the primitives):
 * 1. Through the part: the tube's top ring tapped as the inlet, the view turned to the bottom and its bottom ring as
 *    the outlet; Dmuchnij at 10 m/s: the pressure drop, the inlet at about 10 m/s, as much out as in, lines drawn;
 * 2. smoke switched on: specks drawn, and they move;
 * 3. a fan on the bottom opening (both rings now open to the room): it runs at a flow under its free flow and a
 *    pressure under its most; with the blades spinning at 3000 rpm, how fast the air goes round past it said; then
 *    the fan given by its blades instead of its curve: it runs;
 * 4. round the bodies again, the wind at a 10° angle of attack: the lift and the side force said (the frame is askew);
 * 5. real air switched on (the eddy model and the law of the wall where the air stays on the surface): said in the
 *    card, the drag coefficient in range and below the thick air's; switched off again;
 * 6. a finer grid: more cubes, the drag coefficient in range, its margin said.
 * The app is read from the page (read only); taps and typing are real.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/airflow24.real.mjs
 */
import { open, start, suite, click, clickAt, drag, sleep, check, SHOTS } from "./lib.mjs";
import { join } from "node:path";

const t = suite("airflow24");
const D = await open({ url: "about:blank" });
const blocked = [];
await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => (blocked.push(r.request().url()), r.abort()));
await D.page.goto((await import("./lib.mjs")).URL, { waitUntil: "load" });
await D.page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
await start(D.page);
t.use(D.page);
const P = D.page;
const word = (re) => P.locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
const btn = (re) => P.locator("button:visible", { hasText: re }).first();
const card = () => P.evaluate(() => [...document.querySelectorAll(".result-line")].filter((e) => e.getClientRects().length).map((e) => e.textContent.trim()).join("\n"));
const at = (p) => P.evaluate((p) => {
  const cm = window.sg.app.view.cam;
  const cam = cm.ortho ? cm.orthoCam : cm.persp;
  cam.updateMatrixWorld();
  const v = cam.position.clone().set(...p).project(cam);
  const r = document.querySelector("canvas#view").getBoundingClientRect();
  return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
}, p);
const typeIn = async (label, value) => {
  // (A value on the bar: its word tapped, the number typed, Enter.)
  const w = P.locator(`button.sn-value:visible[title^="${label}"]`).first();
  await click(P, w);
  await sleep(300);
  await P.keyboard.press("Control+a");
  await P.keyboard.type(String(value));
  await P.keyboard.press("Enter");
  await sleep(400);
};
const num = (s, re) => Number((s.match(re)?.[1] ?? "NaN").replace(",", "."));
let box;
/** Turn the view (right drag in empty space) till the camera looks from below the tube. */
async function turnBelow() {
  const c = await P.locator("canvas#view").boundingBox();
  const below = () => P.evaluate((z) => { const cm = window.sg.app.view.cam; const cam = cm.ortho ? cm.orthoCam : cm.persp; return cam.position.z < z; }, box.lo[2]);
  for (const dy of [-320, 320, -320, 320]) {
    if (await below()) break;
    await drag(P, c.x + c.width * 0.2, c.y + c.height / 2, c.x + c.width * 0.2, c.y + c.height / 2 + dy, { button: "right", steps: 20 });
    await sleep(500);
  }
  await P.screenshot({ path: join(SHOTS, "airflow24-below.png") });
}

await t.step(1, "Through a tube: top ring the inlet, bottom ring the outlet, 10 m/s: drop, speeds, as much out as in, lines", async () => {
  await click(P, word(/^\s*Utwórz/));
  await sleep(300);
  await click(P, word(/^\s*Bryły podstawowe/));
  await sleep(300);
  await click(P, word(/^\s*Tuleja/));
  await sleep(500);
  await click(P, P.locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await P.evaluate(() => window.sg.idle(30000));
  await click(P, P.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(600);
  box = await P.evaluate(() => { const b = window.sg.app.result.bodies[0]; const q = b.positions; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < q.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[i + k]); hi[k] = Math.max(hi[k], q[i + k]); } return { lo, hi }; });
  const cx = (box.lo[0] + box.hi[0]) / 2, cy = (box.lo[1] + box.hi[1]) / 2;
  // The body picked (its wall), then Więcej › Przepływ.
  const [wx, wy] = await at([cx, box.lo[1], (box.lo[2] + box.hi[2]) / 2]);
  await clickAt(P, wx, wy);
  await sleep(300);
  await click(P, btn(/Cała bryła/));
  await sleep(400);
  await click(P, P.locator("button:visible", { hasText: /^\s*Więcej\s*$/ }).last());
  await sleep(500);
  await click(P, btn(/^\s*Przepływ\s*$/));
  await sleep(600);
  // (The kind of flow: a drop-down - its value tapped, then the other.)
  await click(P, btn(/Opływ brył/));
  await sleep(300);
  await click(P, btn(/^\s*Przez część\s*$/));
  await sleep(400);
  // The top ring (between Ø14 and Ø20: radius 8.5), the slot for inlets being the one picked.
  const [tx, ty] = await at([cx, cy - 8.5, box.hi[2]]);
  await clickAt(P, tx, ty);
  await sleep(400);
  await click(P, btn(/Wyloty/));
  await sleep(300);
  // The view turned to see the tube from below: a right drag on empty space (the default mouse buttons turn with it).
  await turnBelow();
  const [bx, by] = await at([cx, cy - 8.5, box.lo[2]]);
  await clickAt(P, bx, by);
  await sleep(400);
  const slots = await P.evaluate(() => [...document.querySelectorAll("button.slot")].map((b) => b.textContent.trim()));
  await click(P, btn(/^\s*Dmuchnij\s*$/));
  await P.waitForFunction(() => /Spadek ciśnienia/.test(document.body.innerText) && !/Liczenie/.test(document.body.innerText), null, { timeout: 240000 });
  await sleep(800);
  const c = await card();
  await P.screenshot({ path: join(SHOTS, "airflow24-duct.png") });
  const vin = num(c, /Wlot 1: ([\d.,]+) m\/s/), qin = num(c, /Wlot 1: [\d.,]+ m\/s [^·]*· ([\d.,]+) m³\/h/), qout = num(c, /Wylot 1: [\d.,]+ m\/s [^·]*· ([\d.,]+) m³\/h/);
  const drop = num(c, /Spadek ciśnienia wlot → wylot ([-\d.,e+]+)(?: ± [\d.,e+]+)? Pa/);
  const lines = await P.evaluate(() => { const l = window.sg.app.view.overlay.children.find((o) => o.name === "airflow-lines"); return l ? l.geometry.getAttribute("position").count / 2 : 0; });
  check(slots.some((s) => /Wloty\s*1 ściana/.test(s)) && slots.some((s) => /Wyloty\s*1 ściana/.test(s)), `slots: ${JSON.stringify(slots)}`);
  check(Math.abs(vin - 10) < 1.5, `inlet speed ${vin} m/s (10 asked)`);
  check(qin > 0 && Math.abs(qin - qout) < 0.06 * qin, `in ${qin} m³/h, out ${qout} m³/h`);
  check(drop > 0, `pressure drop ${drop} Pa`);
  check(lines > 50, `lines: ${lines} segments`);
  return c.replace(/\n/g, " | ");
});

await t.step(2, "Smoke: specks drawn, and they drift", async () => {
  await click(P, btn(/^\s*Dym\s*$/));
  await sleep(500);
  const read = () => P.evaluate(() => { const s = window.sg.app.view.overlay.children.find((o) => o.name === "airflow-smoke"); if (!s) return null; const a = s.geometry.getAttribute("position"); return { n: a.count, first: [a.getX(0), a.getY(0), a.getZ(0), a.getX(7), a.getY(7), a.getZ(7)] }; });
  const a = await read();
  await sleep(700);
  const b = await read();
  await P.screenshot({ path: join(SHOTS, "airflow24-smoke.png") });
  const moved = a && b ? Math.hypot(a.first[0] - b.first[0], a.first[1] - b.first[1], a.first[2] - b.first[2]) + Math.hypot(a.first[3] - b.first[3], a.first[4] - b.first[4], a.first[5] - b.first[5]) : 0;
  check(!!a && a.n > 100, `specks: ${a?.n}`);
  check(moved > 0.05, `they moved ${moved.toFixed(2)} mm in 0.7 s`);
  return `${a?.n} specks, moved ${moved.toFixed(2)} mm`;
});

await t.step(3, "A fan on the bottom opening: its working point under its free flow and its most pressure", async () => {
  await click(P, btn(/^\s*Wentylator/));
  await sleep(300);
  const cx = (box.lo[0] + box.hi[0]) / 2, cy = (box.lo[1] + box.hi[1]) / 2;
  const [bx, by] = await at([cx, cy - 8.5, box.lo[2]]);
  await clickAt(P, bx, by);
  await sleep(400);
  const fields = await P.evaluate(() => [...document.querySelectorAll(".field-label")].map((e) => e.textContent.trim()));
  await click(P, btn(/^\s*Dmuchnij ponownie\s*$/));
  await P.waitForFunction(() => /Wentylator pracuje przy/.test(document.body.innerText) && !/Liczenie/.test(document.body.innerText), null, { timeout: 240000 });
  await sleep(800);
  const c = await card();
  await P.screenshot({ path: join(SHOTS, "airflow24-fan.png") });
  const q = num(c, /Wentylator pracuje przy ([\d.,e+-]+)(?: ± [\d.,e+-]+)? m³\/h/), p = num(c, /m³\/h · ([\d.,e+-]+) Pa/);
  check(fields.some((f) => /Średnica wentylatora/.test(f)), `fan fields: ${JSON.stringify(fields)}`);
  check(q > 0 && q < 20 && p > 0 && p < 30, `fan runs at ${q} m³/h, ${p} Pa (free 20 m³/h, most 30 Pa)`);
  check(!/wiruje/.test(c), "no swirl said while the blades do not spin");
  // Spinning blades: 3000 rpm typed in, blown again - how fast the air goes round past the fan said.
  await typeIn("Wentylator: obroty łopatek", 3000);
  await click(P, btn(/^\s*Dmuchnij ponownie\s*$/));
  await P.waitForFunction(() => /wiruje z prędkością/.test(document.body.innerText) && !/Liczenie/.test(document.body.innerText), null, { timeout: 240000 });
  await sleep(800);
  const c2 = await card();
  const sw = num(c2, /wiruje z prędkością ([\d.,e+-]+) m\/s/);
  check(sw > 0 && sw < 20, `the air goes round past the fan at ${sw} m/s`);
  // A fan from its blades: picked, 5 blades at 25° by default, the 3000 rpm kept - blown again.
  // (A choice on the bar shows what it is set to; tapped, its options open.)
  if (!(await P.locator("button:visible").filter({ hasText: /^\s*Łopatki\s*$/ }).count())) await click(P, btn(/Charakterystykę/));
  await sleep(300);
  await click(P, btn(/^\s*Łopatki\s*$/));
  await sleep(400);
  const bf = await P.evaluate(() => [...document.querySelectorAll(".field-label")].map((e) => e.textContent.trim()));
  check(bf.some((f) => /Łopatki: liczba/.test(f)) && !bf.some((f) => /wydajność bez oporu/.test(f)), `blade fields instead of the curve's: ${JSON.stringify(bf)}`);
  await click(P, btn(/^\s*Dmuchnij ponownie\s*$/));
  await P.waitForFunction(() => /Liczenie/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
  await P.waitForFunction(() => /Wentylator pracuje przy/.test(document.body.innerText) && !/Liczenie/.test(document.body.innerText), null, { timeout: 240000 });
  await sleep(800);
  const c3 = await card();
  const q3 = num(c3, /Wentylator pracuje przy ([\d.,e+-]+)(?: ± [\d.,e+-]+)? m³\/h/);
  check(q3 > 0 && c3 !== c2, `the fan from its blades runs at ${q3} m³/h`);
  return c.replace(/\n/g, " | ") + " || " + c2.replace(/\n/g, " | ") + " || " + c3.replace(/\n/g, " | ");
});

await t.step(4, "Round the bodies, the wind at 10° angle of attack: lift and side force said", async () => {
  await click(P, btn(/Przez część/));
  await sleep(300);
  await click(P, btn(/^\s*Opływ brył\s*$/));
  await sleep(400);
  await typeIn("Kąt natarcia", 10);
  await click(P, btn(/^\s*Dmuchnij\s*$/));
  await P.waitForFunction(() => /Współczynnik oporu/.test(document.body.innerText) && !/Liczenie/.test(document.body.innerText), null, { timeout: 240000 });
  await sleep(800);
  const c = await card();
  await P.screenshot({ path: join(SHOTS, "airflow24-angle.png") });
  check(/Siła nośna C -?[\d.]+/.test(c) && /siła boczna C -?[\d.]+/.test(c), `card: ${c}`);
  const cd = num(c, /Cd ([\d.]+)/);
  check(cd > 0.3 && cd < 3, `Cd ${cd}`);
  return c.replace(/\n/g, " | ");
});

// (Real air is on from the start since 26.12.2026, its margin said with it: here it is switched off and on again.)
await t.step(5, "Real air: how far off it may be said, the drag coefficient in range and below the thick air's", async () => {
  const c = await card(), cd = num(c, /Cd ([\d.]+)/), pm = num(c, /Cd [\d.]+ ± ([\d.]+)/);
  await P.screenshot({ path: join(SHOTS, "airflow24-real.png") });
  await click(P, btn(/Prawdziwe powietrze/));
  await sleep(300);
  await click(P, btn(/^\s*Dmuchnij ponownie\s*$/));
  await P.waitForFunction(() => /Cd [\d.]+ ·/.test(document.body.innerText) && !/Liczenie/.test(document.body.innerText), null, { timeout: 240000 });
  await sleep(800);
  const thick = num(await card(), /Cd ([\d.]+)/);
  check(cd > 0.3 && pm > 0 && pm < cd && cd < thick, `real air: Cd ${cd} ± ${pm} (thick air ${thick}) - ${c}`);
  await click(P, btn(/Prawdziwe powietrze/));
  await sleep(300);
  return `Cd ${cd} ± ${pm} (thick air ${thick})`;
});

await t.step(6, "A finer grid: more cubes, the drag coefficient in range, its margin said", async () => {
  const cubes = (s) => (s.match(/siatka (\d+)×(\d+)×(\d+)/) ?? []).slice(1).reduce((a, b) => a * Number(b), 1), was = cubes(await card());
  await click(P, P.locator('button:visible[title="Siatka"]').first());
  await sleep(300);
  await click(P, btn(/^\s*Normalna\s*$/));
  await sleep(300);
  await click(P, btn(/^\s*Dmuchnij ponownie\s*$/));
  await P.waitForFunction(() => /Cd [\d.]+ ±/.test(document.body.innerText) && !/Liczenie/.test(document.body.innerText), null, { timeout: 400000 });
  await sleep(800);
  const c = await card();
  await P.screenshot({ path: join(SHOTS, "airflow24-finer.png") });
  const cd = num(c, /Cd ([\d.]+)/);
  check(cd > 0.3 && cd < 3 && cubes(c) > 2 * was, `finer: ${c} (${was} cubes before)`);
  await P.keyboard.press("Escape");
  await sleep(500);
  const left = await P.evaluate(() => window.sg.app.view.overlay.children.filter((o) => /^airflow-/.test(o.name)).length);
  check(left === 0, `after Esc: ${left} airflow objects left`);
  // (Everything bound off this machine is stopped by the route above - the app's own update check among it.)
  return `${c.replace(/\n/g, " | ")}; stopped on the way out: ${blocked.length}`;
});

const failed = t.finish([]);
await D.browser.close();
process.exit(failed ? 1 : 0);
