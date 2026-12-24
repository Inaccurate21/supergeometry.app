/**
 * Etap 22: parts falling as solid bodies, as a hand does it - two boxes made by Create › Basic solids › Box, the
 * second set on the first's top hanging three quarters past its edge (its centre past the edge); Assemblies ›
 * Let them fall: the upper box tips off, turns a quarter and lies on the floor beside the lower one (kept as one Move
 * step that turns and shifts it); Ctrl+Z takes it back; a box set on the first's top only a quarter over its edge
 * stays there, level. 4 (Etap 23): a box raised high on a spring to a point above it (Push, spring or motor…):
 * it sinks m g / k and hangs there, off the floor; the spring's chip is on the panel. 5 (Etap 23): a second box made
 * 5 mm into the first: Let them fall leaves them in each other (said, with the switch named); Ctrl+Z; the switch
 * "Części w sobie na starcie: rozsuń" on, Let them fall: pushed apart (said), the second lies on the first. The friction slider is there; nothing in English. The project is read from the page (read
 * only); taps and typing are real. Nothing leaves the machine.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/rigid22.real.mjs
 */
import { open, start, suite, click, clickAt, sleep, check } from "./lib.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("rigid22");
let D = null;
const blocked = [];
async function desk(o = {}) {
  if (D) await D.browser.close();
  D = await open({ url: "about:blank", init: () => { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } });
  await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => (blocked.push(r.request().url()), r.abort()));
  // (The app's own look for a newer version on GitHub: answered here with nothing new, so nothing leaves.)
  await D.context.route(/raw\.githubusercontent\.com\/.*latest\.json/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await D.page.goto((await import("./lib.mjs")).URL, { waitUntil: "load" });
  await D.page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
  await start(D.page);
  t.use(D.page);
  if (o.box !== false) await box();
}
const P = () => D.page;
const idle = () => P().evaluate(() => window.sg.idle(30000)).catch(() => false);
const word = (re) => P().locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A box from Create › Basic solids › Box (its sizes, where it stands and its operation typed or picked), the view fitted. */
async function box(o = {}) {
  await click(P(), word(/^\s*Utwórz/));
  await sleep(300);
  await click(P(), word(/^\s*Bryły podstawowe/));
  await sleep(300);
  await click(P(), word(/^\s*Prostopadłościan/));
  await sleep(500);
  for (const [label, v] of Object.entries(o)) {
    const row = P().locator(".dialog:visible label.prim-row", { hasText: label });
    if (typeof v === "string" && !/^[\d.,-]+$/.test(v)) {
      await click(P(), row.locator("button.sg-select").first());
      await sleep(300);
      await click(P(), P().locator(".sg-select-list button:visible", { hasText: new RegExp(esc(v)) }).first());
      await sleep(300);
      continue;
    }
    const f = row.locator("input.prim-num").first();
    await click(P(), f);
    await P().keyboard.press("Control+a");
    await P().keyboard.type(String(v));
  }
  await click(P(), P().locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await idle();
  await click(P(), P().locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(700);
}
/** Create › a tool of its list (by its Polish name). */
async function create(name) {
  await click(P(), word(/^\s*Utwórz/));
  await sleep(300);
  await click(P(), word(new RegExp(`^\\s*${esc(name)}`)));
  await sleep(600);
}
async function more(...path) {
  await click(P(), P().locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first());
  await sleep(300);
  for (const p of path) {
    await click(P(), word(new RegExp(`^\\s*${esc(p)}`)));
    await sleep(400);
  }
  await sleep(500);
}
const w2s = (x, y, z) =>
  P().evaluate(([x, y, z]) => {
    const cm = window.sg.app.view.cam;
    const cam = cm.ortho ? cm.orthoCam : cm.persp;
    cam.updateMatrixWorld();
    const p = cam.position.clone().set(x, y, z).project(cam);
    const r = document.querySelector("canvas#view").getBoundingClientRect();
    return [r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height];
  }, [x, y, z]);
async function tap3(x, y, z) {
  const [sx, sy] = await w2s(x, y, z);
  await clickAt(P(), sx, sy);
  await sleep(600);
}
const sw = (re) => P().locator("button.sn-word:visible", { hasText: re }).first();
async function choose(re, option) {
  await click(P(), sw(re));
  await sleep(400);
  await click(P(), P().locator(".sn-sheet button:visible, .sn-choice:visible", { hasText: new RegExp(`^\\s*${option}\\s*$`) }).first());
  await sleep(700);
}
async function typeValue(re, v) {
  await click(P(), sw(re));
  await sleep(300);
  await P().keyboard.press("Control+a");
  await P().keyboard.type(String(v));
  await P().keyboard.press("Enter");
  await sleep(700);
}
const words = () => P().evaluate(() => [...document.querySelectorAll("button.sn-word, button.sn-verb")].filter((b) => b.getClientRects().length).map((b) => b.innerText.replace(/\s+/g, " ").trim()).join(" / "));
const doc = () => P().evaluate(() => JSON.parse(JSON.stringify({ joints: window.sg.app.store.doc.joints ?? [], pose: window.sg.app.store.doc.pose ?? {}, features: window.sg.app.store.doc.features, folders: window.sg.app.store.doc.folders ?? [], infills: window.sg.app.store.doc.infills ?? {} })));
const bodyIds = () => P().evaluate(() => window.sg.app.view.bodyList.map((b) => b.id));
/** A body's box, read off its mesh as shown. */
const boundsOf = (id) =>
  P().evaluate((id) => {
    const b = window.sg.app.view.body(id);
    if (!b) return null;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < b.positions.length; i += 3) for (let k = 0; k < 3; k++) ((lo[k] = Math.min(lo[k], b.positions[i + k])), (hi[k] = Math.max(hi[k], b.positions[i + k])));
    return { lo, hi };
  }, id);
const shownPoses = () => P().evaluate(() => Object.fromEntries([...(window.sg.app.view.poses ?? new Map())].map(([k, m]) => [k, [...m]])));
const toast = () => P().evaluate(() => document.querySelector("#toast")?.innerText ?? "");
async function assemblies() {
  await more("BIM", "Złożenia");
  await sleep(500);
}
async function addJoint(a, b) {
  await click(P(), word(/Dodaj złącze/));
  await sleep(600);
  await tap3(...a);
  await tap3(...b);
  await sleep(500);
}
const back = async () => {
  await click(P(), P().locator("button.sn-end-btn:visible[title='Gotowe']").first());
  await sleep(700);
};
const r2 = (v) => Math.round(v * 100) / 100;
const bstr = (b) => (b ? `[${b.lo.map(r2)}]–[${b.hi.map(r2)}]` : "none");
/** English words in what shows (the panel, a dialog, the message, a menu, the Browser's rows). */
const EN = /(?<!\p{L})(the|and|with|from|of|its|it|is|or|clone|bend|align|towards|along|rigid|flexible|edit|place|project|chart|speed|bounce|fall|rods|diagonals|time|faces?|body)(?!\p{L})/iu;
async function english(sel = "#panel, .dialog, #toast, #ctx-menu, .motion-chart-win, button.sn-word, .sg-select-list") {
  const text = await P().evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length).map((e) => `${e.innerText} ${e.title ?? ""}`).join(" | ").replace(/\s+/g, " "), sel);
  const s = text.replace(/\bmm\/s\b|\bmm\b|\bX\b|\bY\b|\bZ\b|\d+([.,]\d+)?/g, " ");
  const m = EN.exec(s);
  return m ? `"${m[0]}" in …${s.slice(Math.max(0, m.index - 60), m.index + 40)}…` : "";
}

async function item(n, name, fn) {
  if (ONLY.length && !ONLY.includes(n)) return;
  await desk();
  await t.step(n, name, fn);
}
const falls = async () => {
  await assemblies();
  await click(P(), word(/Niech spadną/));
  await sleep(4000);
  await idle();
};

await item(1, "A box hanging three quarters past the edge of another: tips off and lies on the floor beside it", async () => {
  const lower = await bodyIds();
  const b0 = await boundsOf(lower[0]);
  const w = b0.hi[0] - b0.lo[0], h = b0.hi[2] - b0.lo[2];
  const cx = (b0.lo[0] + b0.hi[0]) / 2;
  await box({ "Odsunięcie od płaszczyzny": b0.hi[2] + 0.01, "Środek: w poprzek": cx + 0.75 * w });
  const ids = await bodyIds();
  const up = ids.find((x) => !lower.includes(x));
  const u0 = await boundsOf(up);
  const n0 = (await doc()).features.length;
  await falls();
  const en = await english();
  check(/TARCIE \d+%/i.test(await words()), `no friction slider: ${await words()}`);
  // (The lower box may be nudged by the one falling off it: the step that moves the upper one.)
  const f = (await doc()).features.slice(n0).filter((x) => x.bodies?.[0] === up);
  const u1 = await boundsOf(up);
  const turn = f[0]?.op?.rotate;
  check(f.length === 1 && f[0].type === "transform", `steps ${JSON.stringify(f).slice(0, 400)}`);
  check(turn && Math.abs(turn.angle - 90) < 5, `turned: ${JSON.stringify(turn)}`);
  check(Math.abs(u1.lo[2] - b0.lo[2]) < 0.3 && u1.lo[0] > b0.hi[0] - 0.3, `lies on the floor beside it: ${bstr(u1)} (lower ${bstr(b0)}, was ${bstr(u0)})`);
  check(Math.abs((u1.hi[2] - u1.lo[2]) - h) < 0.3, `a quarter turn of a cube is a cube: ${bstr(u1)}`);
  check(/przewróconych: 1/.test(await toast()), `said: ${await toast()}`);
  check(!en, `English: ${en}`);
  return `${JSON.stringify(turn)} | ${bstr(u1)} | „${await toast()}”`;
});

await item(2, "Ctrl+Z: the fallen box is back on top, hanging over", async () => {
  const lower = await bodyIds();
  const b0 = await boundsOf(lower[0]);
  const w = b0.hi[0] - b0.lo[0];
  await box({ "Odsunięcie od płaszczyzny": b0.hi[2] + 0.01, "Środek: w poprzek": (b0.lo[0] + b0.hi[0]) / 2 + 0.75 * w });
  const up = (await bodyIds()).find((x) => !lower.includes(x));
  const u0 = await boundsOf(up);
  await falls();
  await click(P(), "canvas");
  await P().keyboard.press("Control+z");
  await sleep(1500);
  await idle();
  const u1 = await boundsOf(up);
  check(u0.lo.every((v, k) => Math.abs(v - u1.lo[k]) < 0.01), `back: ${bstr(u1)} (was ${bstr(u0)})`);
  return bstr(u1);
});

await item(3, "A box a quarter over the edge (centre over the lower one): stays on top, level", async () => {
  const lower = await bodyIds();
  const b0 = await boundsOf(lower[0]);
  const w = b0.hi[0] - b0.lo[0];
  await box({ "Odsunięcie od płaszczyzny": b0.hi[2] + 0.5, "Środek: w poprzek": (b0.lo[0] + b0.hi[0]) / 2 + 0.25 * w });
  const up = (await bodyIds()).find((x) => !lower.includes(x));
  const n0 = (await doc()).features.length;
  await falls();
  const f = (await doc()).features.slice(n0);
  const u1 = await boundsOf(up);
  check(Math.abs(u1.lo[2] - b0.hi[2]) < 0.2 && Math.abs(u1.lo[0] - (b0.lo[0] + 0.25 * (b0.hi[0] - b0.lo[0]))) < 0.2, `on top, where it was set: ${bstr(u1)} (lower ${bstr(b0)})`);
  check(!f[0]?.op?.rotate || f[0].op.rotate.angle < 1, `level: ${JSON.stringify(f[0]?.op)}`);
  return `${bstr(u1)} | ${JSON.stringify(f[0]?.op)}`;
});

await item(4, "Pchnięcie, sprężyna lub silnik… › Sprężyna do punktu nad częścią: the raised box hangs m g / k lower", async () => {
  const lower = await bodyIds();
  const b0 = await boundsOf(lower[0]);
  const w = b0.hi[0] - b0.lo[0];
  await box({ "Odsunięcie od płaszczyzny": b0.hi[2] + 100, "Środek: w poprzek": (b0.lo[0] + b0.hi[0]) / 2 + 3 * w });
  const up = (await bodyIds()).find((x) => !lower.includes(x));
  const u0 = await boundsOf(up);
  await assemblies();
  await click(P(), word(/Pchnięcie, sprężyna lub silnik/));
  await sleep(600);
  const dlg = P().locator(".dialog:visible").first();
  check(await dlg.count(), "no window");
  // What: Sprężyna; On the part: the raised box (its name as the list shows it); stiffness 0.01 N/mm.
  const pick = async (label, re) => {
    const f = P().locator(".dialog-field:visible", { hasText: label }).first();
    const opt = f.locator("button", { hasText: re }).first();
    if (await opt.count()) await click(P(), opt);
    else {
      await click(P(), f.locator("button.sg-select").first());
      await sleep(300);
      await click(P(), P().locator(".sg-select-list button:visible", { hasText: re }).first());
    }
    await sleep(300);
  };
  await pick("Co", /^\s*Sprężyna\s*$/);
  const upName = (await P().evaluate((id) => window.sg.app.result?.bodies.find((b) => b.id === id)?.name ?? "", up)).replace(/^Body/, "Bryła");
  await pick("Na części", new RegExp(`^\\s*${esc(upName)}\\s*$`));
  const k = P().locator(".dialog-field:visible", { hasText: /Sztywność/ }).locator(".text-field").first();
  await click(P(), k);
  await P().keyboard.press("Control+a");
  await P().keyboard.type("0.01");
  const en0 = await english();
  await P().keyboard.press("Enter");
  await sleep(600);
  const chip = await P().locator("#panel button:visible, .sn-sheet button:visible, button.sn-word:visible", { hasText: /Sprężyna ·/ }).count();
  await click(P(), word(/Niech spadną/));
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    if (/spadł|spadło|spadły|nadal/.test(await toast())) break;
  }
  await idle();
  await sleep(500);
  const u1 = await boundsOf(up);
  // 8 cm³ of water's weight against 0.01 N/mm: m g / k.
  const vol = (u0.hi[0] - u0.lo[0]) * (u0.hi[1] - u0.lo[1]) * (u0.hi[2] - u0.lo[2]);
  const sag = (vol * 1e-6 * 9.81) / 0.01;
  const dz = u0.lo[2] - u1.lo[2];
  check(chip > 0, `no "Sprężyna ·" chip: ${await words()}`);
  check(Math.abs(dz - sag) < Math.max(0.6, sag * 0.12) && u1.lo[2] > b0.hi[2] + 50, `sank ${dz.toFixed(2)} mm (m g / k = ${sag.toFixed(2)}): ${bstr(u1)}; „${await toast()}”`);
  check(!en0, `English: ${en0}`);
  return `the box ${bstr(u0)} on a 0.01 N/mm spring: ${bstr(u1)}, ${dz.toFixed(2)} mm lower (m g / k ${sag.toFixed(2)}); „${(await toast()).trim()}”`;
});

await item(5, "Two boxes in each other: left so (said); Części w sobie na starcie: rozsuń - pushed apart, one on the other", async () => {
  const lower = await bodyIds();
  const b0 = await boundsOf(lower[0]);
  await box({ "Odsunięcie od płaszczyzny": b0.hi[2] - 5, Operacja: "Nowa bryła" });
  const up = (await bodyIds()).find((x) => !lower.includes(x));
  const u0 = await boundsOf(up);
  check(Math.abs(u0.lo[2] - (b0.hi[2] - 5)) < 0.01, `the second box ${bstr(u0)}`);
  await assemblies();
  await click(P(), word(/Niech spadną/));
  for (let i = 0; i < 40 && !/zostawione sobie/.test(await toast()); i++) await sleep(500);
  const first = await toast();
  check(/Części, które na starcie są w sobie, zostawione sobie \(przełącznik/.test(first), `said: „${first}”`);
  await idle();
  // (That fall taken back: the second box in the first again, as made.)
  await P().keyboard.press("Control+z");
  await idle();
  await sleep(500);
  const u0b = await boundsOf(up);
  check(Math.abs(u0b.lo[2] - u0.lo[2]) < 0.01, `after Ctrl+Z: ${bstr(u0b)}`);
  if (!(await word(/Niech spadną/).count())) await assemblies();
  const sw = word(/Części w sobie na starcie: rozsuń/);
  check(await sw.count(), `no switch: ${await words()}`);
  await click(P(), sw);
  await sleep(500);
  const en0 = await english();
  await click(P(), word(/Niech spadną/));
  for (let i = 0; i < 40 && !/Rozsunięte przed spadaniem/.test(await toast()); i++) await sleep(500);
  for (let i = 0; i < 20 && !/spadł|spadło|spadły|nadal/.test(await toast()); i++) await sleep(500);
  await idle();
  await sleep(800);
  const said = await toast();
  const l1 = await boundsOf(lower[0]), u1 = await boundsOf(up);
  check(/Rozsunięte przed spadaniem/.test(said) || /Rozsunięte przed spadaniem/.test(first), `said: „${said}”`);
  check(Math.abs(u1.lo[2] - l1.hi[2]) < 0.3 && Math.abs(l1.lo[2] - b0.lo[2]) < 0.3, `after: lower ${bstr(l1)}, upper ${bstr(u1)}`);
  check(!en0, `English: ${en0}`);
  return `in each other 5 mm: „${first.trim()}”; pushed apart: lower ${bstr(l1)}, upper ${bstr(u1)}`;
});

await item(6, "Potrząśnij stołem (30 mm, 4 razy na sekundę, wzdłuż X): a box on the floor slides on it - kept as a Move step; Polish all through", async () => {
  const ids0 = await bodyIds();
  const b0 = await boundsOf(ids0[0]);
  const n0 = (await doc()).features.length;
  await assemblies();
  check(/POTRZĄŚNIJ STOŁEM/i.test(await words()), `no shake button: ${await words()}`);
  check(/DŹWIĘK UDERZEŃ/i.test(await words()), `no hit sound switch: ${await words()}`);
  await typeValue(/Potrząsanie: jak daleko/, 30);
  await click(P(), word(/Potrząśnij stołem/));
  await sleep(6000);
  await idle();
  const en = await english();
  const f = (await doc()).features.slice(n0).filter((x) => x.type === "transform");
  const b1 = await boundsOf(ids0[0]);
  // (A·ω² = 30 · (2π·4)² ≈ 18 950 mm/s², far over what friction holds: it slides.)
  check(f.length >= 1, `no Move step: ${JSON.stringify((await doc()).features.slice(n0)).slice(0, 300)}`);
  check(Math.abs(b1.lo[0] - b0.lo[0]) > 1 || Math.abs(b1.lo[1] - b0.lo[1]) > 1, `did not slide: ${bstr(b1)} (was ${bstr(b0)})`);
  check(/spadł|spoczęł|spoczy/i.test(await toast()), `said: ${await toast()}`);
  check(!en, `English: ${en}`);
  return `${bstr(b0)} → ${bstr(b1)} | „${await toast()}”`;
});

const failed = t.finish([...(D?.errors ?? [])]);
if (blocked.length) console.log("blocked:", blocked);
await D?.browser.close();
process.exit(failed || blocked.length ? 1 : 0);
