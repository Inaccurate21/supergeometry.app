/**
 * Etap 16 (bodies and assemblies 2) as a hand does it, each item on a fresh page with boxes made by Create › Basic solids › Box:
 * 1. Clone: a box tapped, Create › Clone; a box then cut from the original - the clone has the cut too;
 * 2. Align to a Body: two boxes; the first's top tapped, then the second's near side: the first lies against it;
 * 3. Bend: a box tapped, Create › Bend, 90°: a bent mesh in its place;
 * 4. Infill › Rods with diagonals, Apply: kept with the project;
 * 5. Assemblies › Let them fall (bounce): a box 10 mm over another falls, bounces and rests on it;
 * 6. Motion chart: a slide with two key poses, a point traced, Motion chart: a line of the speed, then of X;
 * 8. Infill › Cubic rods › Make it a body: the box replaced by its lattice (a mesh body);
 * 7. A component edited in place (a box made meanwhile goes into it), made rigid: its joint does not move; flexible: it does;
 *    Save as a project of its own.
 * The project is read from the page (read only); taps and typing are real. Nothing leaves the machine.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/bodies16.real.mjs   (SG_ONLY=1,3)
 */
import { join } from "node:path";
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("bodies16");
let D = null;
const blocked = [];
async function desk(o = {}) {
  if (D) await D.browser.close();
  D = await open({ url: "about:blank", init: () => { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } });
  await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => (blocked.push(r.request().url()), r.abort()));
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

async function item(nr, name, fn) {
  if (ONLY.length && !ONLY.includes(nr)) return;
  await t.step(`${nr}`, name, async () => {
    await desk();
    const errs0 = D.errors.length;
    try {
      const note = (await fn()) ?? "";
      const errs = D.errors.slice(errs0).filter((e) => !/net::ERR_FAILED/.test(e));
      check(!errs.length, `page errors: ${errs.join("; ").slice(0, 300)}`);
      return note;
    } catch (e) {
      await P().screenshot({ path: join(SHOTS, `bodies16-fail-${nr}.png`) }).catch(() => {});
      throw e;
    }
  });
}

// Box 1 (made by desk): -10..10 in X and Y, 0..20 in Z.

await item(1, "Clone: a box cut after it was cloned - the clone has the cut too", async () => {
  const [a] = await bodyIds();
  // (The tool first, then the body tapped - as it asks.)
  await create("Klon");
  await tap3(0, 0, 20);
  await idle();
  await sleep(800);
  const ids = await bodyIds();
  const c = ids.find((id) => id !== a);
  const f = (await doc()).features.find((x) => x.type === "transform" && x.clone);
  check(ids.length === 2 && f && f.copy, `bodies ${ids.join()}; ${JSON.stringify(f)}`);
  const bc = await boundsOf(c);
  check(bc && Math.abs(bc.lo[0] - 20) < 0.01, `the clone at ${bstr(bc)}`);
  const said = await toast();
  // A box cut from the original's top: 15 up, so the top 5 mm go.
  await P().keyboard.press("Escape");
  await sleep(300);
  await box({ "Odsunięcie od płaszczyzny": 15, Operacja: "Wytnij" });
  await sleep(800);
  const ba = await boundsOf(a);
  const bc2 = await boundsOf(c);
  check(ba && Math.abs(ba.hi[2] - 15) < 0.01, `the original after the cut ${bstr(ba)}`);
  check(bc2 && Math.abs(bc2.hi[2] - 15) < 0.01 && Math.abs(bc2.lo[0] - 20) < 0.01, `the clone after the cut ${bstr(bc2)}`);
  const en = await english();
  check(!en, `English: ${en}`);
  return `clone at ${bstr(bc)}; the original cut to ${bstr(ba)}, the clone too: ${bstr(bc2)}; „${said.trim()}”`;
});

await item(2, "Align to a Body: the first box's top against the second's near side", async () => {
  await box({ "Środek: w poprzek": 40 });
  const [a, b] = await bodyIds();
  await create("Wyrównaj do bryły");
  const en0 = await english();
  // The first box's side facing us (-Y), then the second's top: turned to face down, its middle on the other's top.
  await tap3(0, -10, 10);
  await tap3(40, 0, 20);
  await idle();
  await sleep(800);
  const ba = await boundsOf(a);
  const said = await toast();
  check(ba && Math.abs(ba.lo[2] - 20) < 0.02 && Math.abs(ba.hi[2] - 40) < 0.02 && Math.abs(ba.lo[0] - 30) < 0.02 && Math.abs(ba.hi[0] - 50) < 0.02 && Math.abs(ba.lo[1] + 10) < 0.02, `the first box ${bstr(ba)}`);
  const mv = (await doc()).features.filter((f) => f.type === "transform").pop();
  check(mv?.op?.rotate && Math.abs(mv.op.rotate.angle - 90) < 1e-6, `the step ${JSON.stringify(mv?.op)}`);
  check(!en0, `English: ${en0}`);
  await P().keyboard.press("Escape");
  return `the first box now ${bstr(ba)} (its front side down on the second's top); turned ${mv.op.rotate.angle}°; „${said.trim()}”`;
});

await item(3, "Bend: a box bent 90°", async () => {
  const [a] = await bodyIds();
  await box({ "Środek: wzdłuż": 40, "Szerokość": 80, "Wysokość": 4 });
  await sleep(300);
  const ids0 = await bodyIds();
  const bar = ids0.find((x) => x !== a);
  const b0 = await boundsOf(bar);
  await create("Wygięcie");
  await tap3((b0.lo[0] + b0.hi[0]) / 2, (b0.lo[1] + b0.hi[1]) / 2, b0.hi[2]);
  await sleep(400);
  const en = await english();
  // The dialog: 90°, along X, towards Z (as it comes) - Enter.
  check(await P().locator(".dialog:visible").count(), "no Bend window");
  await P().keyboard.press("Enter");
  // (A mesh of many triangles brought in: up to a minute.)
  for (let i = 0; i < 60 && (await bodyIds()).includes(bar); i++) await sleep(1000);
  await idle();
  const ids = await bodyIds();
  const bent = ids.find((x) => !ids0.includes(x));
  const bb = bent && (await boundsOf(bent));
  const steps = (await doc()).features.slice(-2).map((f) => f.type);
  check(steps.join() === "import,delete" && !ids.includes(bar) && bb, `steps ${steps}; bodies ${ids}; errors ${JSON.stringify(await P().evaluate(() => window.sg.state().errors))}`);
  // Along X it was 80 long and 4 high: bent round 90°, its height grows to about the radius (80 / (π/2) ≈ 51).
  const h = bb.hi[2] - bb.lo[2];
  check(h > 40 && h < 60, `the bent bar ${bstr(bb)}`);
  check(!en, `English: ${en}`);
  return `a bar ${bstr(b0)} bent to ${bstr(bb)}; „${(await toast()).trim()}”`;
});

await item(4, "Infill: Rods with diagonals, Apply", async () => {
  const [a] = await bodyIds();
  await create("Wypełnienie (gyroid");
  await tap3(0, 0, 20);
  await sleep(800);
  await click(P(), P().locator(".tex-win button.seg-btn:visible, .inspect-win button.seg-btn:visible", { hasText: /Pręty z przekątnymi/ }).first());
  await sleep(1500);
  await click(P(), P().locator(".inspect-win button:visible", { hasText: /^\s*Zastosuj\s*$/ }).first());
  await sleep(800);
  const inf = (await doc()).infills[a];
  check(inf?.kind === "bcc", `infills ${JSON.stringify((await doc()).infills)}`);
  return `infill of the box: ${JSON.stringify(inf)}`;
});

await item(5, "Assemblies › Let them fall (bounce): a box 10 mm over another falls and rests on it", async () => {
  await box({ "Odsunięcie od płaszczyzny": 30 });
  const ids = await bodyIds();
  const n0 = (await doc()).features.length;
  await assemblies();
  const en = await english();
  await click(P(), word(/Niech spadną/));
  // (Played out: a bounce or two, about half a second.)
  await sleep(2500);
  await idle();
  const f = (await doc()).features.slice(n0);
  const dz = f[0]?.op?.translate?.[2];
  check(f.length === 1 && f[0].type === "transform" && f[0].bodies[0] === ids[1] && dz < -9.5 && dz > -10.01, `steps ${JSON.stringify(f).slice(0, 300)}`);
  check(!en, `English: ${en}`);
  return `one Move step: the upper box down ${dz} mm after its bounces; „${await toast()}”`;
});

await item(6, "Motion chart: a slide's point traced, its speed and X drawn", async () => {
  await box({ "Środek: w poprzek": 30 });
  await assemblies();
  await addJoint([10, 3, 12], [20, 3, 12]);
  await choose(/Rodzaj/i, "Suwak");
  await back();
  await click(P(), sw(/Dodaj pozę kluczową/i));
  await sleep(700);
  await click(P(), sw(/Złącze 1/));
  await sleep(600);
  check(await sw(/Odległość/i).count(), `after Złącze 1: ${await words()}`);
  await typeValue(/Odległość/i, 15);
  await back();
  await click(P(), sw(/Dodaj pozę kluczową/i));
  await sleep(700);
  await click(P(), sw(/Ślad punktu/i));
  await sleep(500);
  // (The slide is at its last key pose: the second box 15 mm on, from 35 to 55.)
  await tap3(45, 3, 20);
  await sleep(1200);
  check(await sw(/Wykres ruchu/i).count(), `after the trace: ${await words()}`);
  await click(P(), sw(/Wykres ruchu/i));
  await sleep(600);
  const read = () =>
    P().evaluate(() => {
      const w = document.querySelector(".motion-chart-win");
      const pl = w?.querySelector("polyline")?.getAttribute("points") ?? "";
      return { n: pl.split(" ").filter(Boolean).length, text: w?.innerText.replace(/\s+/g, " ") ?? "", on: w?.querySelector(".seg-btn.on")?.textContent ?? "" };
    });
  const speed = await read();
  check(speed.n > 10 && speed.on === "Szybkość", `the chart ${JSON.stringify(speed)}`);
  const en = await english();
  await click(P(), P().locator(".motion-chart-win button.seg-btn", { hasText: /^\s*X\s*$/ }).first());
  await sleep(500);
  const x = await read();
  // X runs 15 mm: from about 30 to 45 (or back), written at the chart's ends.
  const nums = (x.text.match(/-?\d+([.,]\d+)?/g) ?? []).map((v) => Number(v.replace(",", ".")));
  check(x.on === "X" && nums.some((v) => Math.abs(v - 30) < 0.6) && nums.some((v) => Math.abs(v - 45) < 0.6), `the X chart: ${JSON.stringify(x)}`);
  check(!en, `English: ${en}`);
  return `speed chart of ${speed.n} points; X chart: ${x.text}`;
});

await item(7, "A component edited in place, rigid (its joint held) and flexible; saved as a project", async () => {
  const [a] = await bodyIds();
  // The box made a component from its Browser row.
  const name = (await P().evaluate((id) => window.sg.app.result?.bodies.find((b) => b.id === id)?.name ?? "", a)).replace(/^Body/, "Bryła");
  let row = P().locator(".items-name:visible", { hasText: new RegExp(`^\\s*${esc(name)}\\s*$`) }).first();
  if (!(await row.count())) {
    await click(P(), P().locator("button:visible", { hasText: /^\s*Przeglądarka\s*$/ }).first()).catch(() => {});
    await sleep(600);
    row = P().locator(".items-name:visible", { hasText: new RegExp(`^\\s*${esc(name)}\\s*$`) }).first();
  }
  check(await row.count(), `no Browser row for ${name}`);
  await click(P(), row, { button: "right" });
  await sleep(500);
  await click(P(), P().locator("#ctx-menu button:visible, .menu-row:visible", { hasText: /Utwórz komponent/ }).first());
  await sleep(700);
  // Its name as it comes: Enter.
  if (await P().locator(".dialog:visible").count()) await P().keyboard.press("Enter");
  await sleep(700);
  let comp = (await doc()).folders.find((f) => f.component);
  check(comp, `no component: ${JSON.stringify((await doc()).folders)}`);
  // Its menu (⋯) › Edit in place; a second box made: it goes into the component.
  const menuOf = async () => {
    await click(P(), P().locator("button.component-more:visible").first());
    await sleep(500);
  };
  await menuOf();
  const en0 = await english();
  await click(P(), P().locator("#ctx-menu button:visible, .menu-row:visible", { hasText: /Edytuj w miejscu/ }).first());
  await sleep(600);
  await box({ "Środek: w poprzek": 30 });
  const ids = await bodyIds();
  const b = ids.find((x) => x !== a);
  comp = (await doc()).folders.find((f) => f.id === comp.id);
  check(comp.items.includes(b), `the new box ${b} not in the component: ${JSON.stringify(comp)}`);
  await menuOf();
  await click(P(), P().locator("#ctx-menu button:visible, .menu-row:visible", { hasText: /Zakończ edycję w miejscu/ }).first());
  await sleep(600);
  // Made rigid: a slide between its boxes typed to 10 stays put.
  await menuOf();
  await click(P(), P().locator("#ctx-menu button:visible, .menu-row:visible", { hasText: /Ustaw jako sztywny/ }).first());
  await sleep(500);
  check((await doc()).folders.find((f) => f.id === comp.id).rigid === true, "not rigid");
  await assemblies();
  await addJoint([10, 3, 12], [20, 3, 12]);
  await choose(/Rodzaj/i, "Suwak");
  await typeValue(/Odległość/i, 10);
  const held = await shownPoses();
  const movedRigid = held[b] ? Math.abs(held[b][12]) + Math.abs(held[b][13]) + Math.abs(held[b][14]) : 0;
  check(movedRigid < 1e-6, `rigid, yet the box moved: ${JSON.stringify(held[b])}`);
  await back();
  await back();
  await P().keyboard.press("Escape");
  await sleep(400);
  // Flexible again: the same typed 10 moves it.
  await menuOf();
  await click(P(), P().locator("#ctx-menu button:visible, .menu-row:visible", { hasText: /Ustaw jako elastyczny/ }).first());
  await sleep(500);
  await assemblies();
  await click(P(), sw(/Złącze 1/));
  await sleep(600);
  await typeValue(/Odległość/i, 10);
  const free = await shownPoses();
  const movedFlex = free[b] ? Math.hypot(free[b][12], free[b][13], free[b][14]) : 0;
  check(Math.abs(movedFlex - 10) < 0.01, `flexible, the box moved ${movedFlex}`);
  await back();
  await back();
  await P().keyboard.press("Escape");
  await sleep(400);
  // Saved as a project of its own.
  await menuOf();
  await click(P(), P().locator("#ctx-menu button:visible, .menu-row:visible", { hasText: /Zapisz jako osobny projekt/ }).first());
  await sleep(2500);
  const said = await toast();
  check(/osobnym projektem/.test(said) && /bryły: 2/.test(said), `„${said}”`);
  check(!en0, `English: ${en0}`);
  return `component of ${comp.items.length} (the box made while editing in place joined it); rigid: moved ${movedRigid}; flexible: moved ${r2(movedFlex)} mm; „${said.trim()}”`;
});

await item(8, "Infill › Cubic rods › Make it a body: the box becomes its lattice", async () => {
  const [a] = await bodyIds();
  await create("Wypełnienie (gyroid");
  await tap3(0, 0, 20);
  await sleep(800);
  await click(P(), P().locator(".inspect-win button.seg-btn:visible", { hasText: /Pręty sześcienne/ }).first());
  await sleep(1500);
  const en = await english(".inspect-win");
  await click(P(), P().locator(".inspect-win button:visible", { hasText: /Zrób z tego bryłę/ }).first());
  for (let i = 0; i < 60 && (await bodyIds()).includes(a); i++) await sleep(1000);
  await idle();
  const ids = await bodyIds();
  const steps = (await doc()).features.slice(-2).map((f) => f.type);
  // (Its volume read off its mesh as shown.)
  const vol = await P().evaluate((id) => {
    const b = window.sg.app.view.body(id);
    const P = b.positions, F = b.indices;
    let v = 0;
    for (let t = 0; t < F.length; t += 3) {
      const [a, c, d] = [F[t] * 3, F[t + 1] * 3, F[t + 2] * 3];
      v += (P[a] * (P[c + 1] * P[d + 2] - P[c + 2] * P[d + 1]) - P[a + 1] * (P[c] * P[d + 2] - P[c + 2] * P[d]) + P[a + 2] * (P[c] * P[d + 1] - P[c + 1] * P[d])) / 6;
    }
    return Math.abs(v);
  }, (await bodyIds())[0]);
  check(steps.join() === "import,delete" && !ids.includes(a) && ids.length === 1, `steps ${steps}; bodies ${ids}`);
  // A 20 mm box: 8000 mm³ solid; the lattice inside a 2 mm skin leaves much less.
  check(vol > 1500 && vol < 7000, `volume ${vol}`);
  check(!en, `English: ${en}`);
  return `the box (8000 mm³) is its lattice now: ${Math.round(vol)} mm³; „${(await toast()).trim()}”`;
});

const failed = t.finish([]);
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
