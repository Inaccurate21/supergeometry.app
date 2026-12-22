/**
 * Etap 5 (szkic), real input: Project › Section (a box cut by the sketch's plane), Project › Face Curves (the curves
 * of a face through the point tapped), Slot › Arc slot (3 points), Explode, keep regular (a polygon), and Check Sketch
 * (free ways, loose curves, ends joined to nothing marked; its buttons). Drawn by real clicks at points of the sketch
 * (where a point is on the screen comes from the camera); what was made is read back off the sketch tool. The app's
 * state is only read.
 *
 *   node tests/browser/sketch5.real.mjs          (SG_ONLY=2,3 runs those alone)
 */
import { writeFileSync, mkdtempSync, writeFileSync as writeFile } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";
import { menu } from "./toolkit.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("sketch5");
const results = [];

// ------------------------------------------------------------------------------------------------ Polish
// (Points from a List's "As" field takes the English words it names - curve, lines, points - and says so.)
const NAMES = /Jako\s*\(curve - krzywa, lines - linie, points - punkty\)\s*(curve|lines|points|linie|punkty)?|\bOSNAP\b|\bmm\b|\bCSV\b|\bRho\b|\bX\b|\bY\b|\bXY\b|\bx\(t\)|\by\(t\)|\bt\b|\d+(\.\d+)?/g;
const EN_WORDS =
  "the|and|with|from|of|its|it|is|or|off|add|new|width|height|length|radius|angle|diameter|start|end|size|sides|side|tap|text|font|left|right|centre|center|spacing|curve|under|along|moved|gap|points|turns|clockwise|closed|clipboard|file|lines|conic|spline|ellipse|polygon|circle|arc|rectangle|line|point|square|triangle|hexagon|octagon|pentagon|inscribed|circumscribed|diagonal|overall|project|silhouette|dimension|equation|edges|import|straight|again|widening|factor";
const EN = new RegExp(`(?<!\\p{L})(${EN_WORDS})(?!\\p{L})`, "iu");
/** English in what shows: the card's words on the bottom line, an open window, the message. */
async function english() {
  const text = await P().evaluate(() =>
    [...document.querySelectorAll("button.sn-word, button.sn-end-btn, .sn-sheet, .dialog, #toast, .sg-select-list")]
      .filter((e) => e.getClientRects().length && !e.closest(".sn-subject"))
      .map((e) => `${e.innerText} ${e.title ?? ""}`)
      .join(" | ")
      .replace(/\s+/g, " "),
  );
  const s = text.replace(NAMES, " ");
  const m = EN.exec(s);
  return m ? `"${m[0]}" in: …${s.slice(Math.max(0, m.index - 50), m.index + 40)}…` : "";
}

// ------------------------------------------------------------------------------------------------ the page
let D = null;
const blocked = [];
/** A fresh page (its own browser profile: the tools' last choices and sizes as they come), a sketch on XY open. */
async function desk(o = {}) {
  if (D) await D.browser.close();
  D = await open({ url: "about:blank", init: () => { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } });
  await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => (blocked.push(r.request().url()), r.abort()));
  await D.page.goto((await import("./lib.mjs")).URL, { waitUntil: "load" });
  await D.page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
  await start(D.page);
  t.use(D.page);
  if (o.box) await box();
  if (o.sketch !== false) await sketch(o.plane ?? "XY");
}
const P = () => D.page;
const st = () => P().evaluate(() => { const s = window.sg.state(); return { tool: s.tool, steps: s.steps, errors: s.errors, editing: s.editing }; });

/** A box (Create › Basic solids › Box, 20 mm), the view fitted: what Project draws from. */
async function box() {
  await menu(P(), "Utwórz", "Bryły podstawowe", "Prostopadłościan");
  await sleep(400);
  await click(P(), P().locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await P().evaluate(() => window.sg.idle(30000));
  await click(P(), P().locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(900);
}

/** Sketch, then XY - the tool it opens with (the one used last) ended by its tick, so none is on. */
async function sketch(plane = "XY") {
  await menu(P(), "Szkic");
  await sleep(900);
  const xy = P().locator("button.sn-word:visible, button.sn-verb:visible", { hasText: new RegExp(`^\\s*${plane}\\s*$`) }).first();
  if (await xy.count()) await click(P(), xy);
  await sleep(1300);
  await noTool();
}
async function noTool() {
  for (let i = 0; i < 4 && !(await P().locator("button.sn-exit:visible").count()); i++) {
    if (await P().locator("button.sn-done:visible").count()) await click(P(), P().locator("button.sn-done:visible").first());
    else await P().keyboard.press("Escape");
    await sleep(450);
  }
}

/** Where a point of the sketch (mm, on its plane) is on the screen. */
const s2s = (x, y) =>
  P().evaluate(([x, y]) => {
    const tl = window.sg.app.tool;
    const p0 = tl?.plane ?? { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] };
    const n = p0.normal, a = p0.xDir;
    const yd = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]];
    const w = [0, 1, 2].map((i) => p0.origin[i] + x * a[i] + y * yd[i]);
    const cm = window.sg.app.view.cam;
    const cam = cm.ortho ? cm.orthoCam : cm.persp;
    cam.updateMatrixWorld();
    const p = cam.position.clone().set(w[0], w[1], w[2]).project(cam);
    const r = document.querySelector("canvas#view").getBoundingClientRect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }, [x, y]);
/** A click at a point of the sketch. */
async function at(x, y, wait = 350) {
  const p = await s2s(x, y);
  await clickAt(P(), p.x, p.y);
  await sleep(wait);
}
/** The pointer moved over a point of the sketch (what a shape being drawn follows). */
async function hover(x, y) {
  const p = await s2s(x, y);
  await P().mouse.move(p.x, p.y, { steps: 5 });
  await sleep(250);
}
/** The sketch's curves as they are (read off the sketch tool). */
const ents = () => P().evaluate(() => JSON.parse(JSON.stringify(window.sg.app.tool?.entities ?? [])));
const made = (before, after) => after.filter((e) => !before.some((b) => b.id === e.id));
/** The card's words now (for the notes). */
const cardText = () => P().evaluate(() => [...document.querySelectorAll("button.sn-word, button.sn-end-btn")].filter((b) => b.getClientRects().length && !b.closest(".sn-subject")).map((b) => b.innerText.replace(/\s+/g, " ").trim()).filter(Boolean).join(" | "));
/** A value of the card typed: its word clicked, the number typed, Enter. */
async function val(label, v) {
  // (Onto the bottom line first, and then the word found: a size that follows the pointer changes as it crosses the
  // view on its way down, and the words beside it move - clicked where it was, the next word got the click.)
  const line = await P().locator(".sn-line:visible").first().boundingBox();
  if (line) {
    await P().mouse.move(line.x + 12, line.y + line.height / 2, { steps: 6 });
    await sleep(250);
  }
  const w = P().locator(`button.sn-value:visible[title^="${label}:"]`).first();
  check(await w.count(), `no value "${label}" on the card (${await cardText()})`);
  // (Under the tool's own window - Text's, grown with its curve's rows, runs over the line: its box there typed instead.)
  const covered = await w.evaluate((b) => {
    const r = b.getBoundingClientRect();
    const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !(e && b.contains(e));
  });
  if (covered) {
    // (The window's row with that label: the label's nearest box, not one on the bottom line.)
    const nth = await P().evaluate((label) => {
      const all = [...document.querySelectorAll("input")].filter((i) => i.getClientRects().length);
      return all.findIndex((inp) => {
        if (inp.closest(".sn-line, .sn-sheet, .sn-type")) return false;
        let n = inp.parentElement;
        for (let k = 0; k < 3 && n; k++, n = n.parentElement) if ([...n.children].some((c) => !c.contains(inp) && c.textContent.trim() === label)) return true;
        return false;
      });
    }, label);
    check(nth >= 0, `"${label}" covered on the line, and no box for it in the window`);
    const box = P().locator("input:visible").nth(nth);
    await click(P(), box);
    await P().keyboard.press("Control+a");
    await P().keyboard.type(String(v));
    // (Enter there is the window's Done too: the tool may finish with it.)
    await P().keyboard.press("Enter");
    await sleep(600);
    return;
  }
  await click(P(), w);
  await sleep(250);
  await P().keyboard.press("Control+a");
  await P().keyboard.type(String(v));
  await P().keyboard.press("Enter");
  await sleep(400);
}
/**
 * Values typed as a mouse user types them while a shape is drawn: on the keyboard, the pointer left where it shows
 * which way the shape goes (the numbers go into the boxes by the shape, Tab to the next), Enter at the end. (Typed on
 * the card instead, the pointer passes under the first point on its way down to the card: the shape turns that way.)
 */
async function keys(...vals) {
  for (const [i, v] of vals.entries()) {
    if (i) await P().keyboard.press("Tab");
    await P().keyboard.type(String(v));
    await sleep(150);
  }
  await P().keyboard.press("Enter");
  await sleep(500);
}
/** A word of the card (a variant, a switch) clicked. */
async function wordOf(re) {
  const w = P().locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
  check(await w.count(), `no "${re.source}" on the card (${await cardText()})`);
  await click(P(), w);
  await sleep(400);
}

/** A visible button (card word, panel button) whose text starts with `text`, clicked. */
async function clickText(text) {
  const w = P().locator("button:visible", { hasText: new RegExp("^\\s*" + text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first();
  check(await w.count(), `no "${text}" button (${await cardText()})`);
  await click(P(), w);
  await sleep(400);
}

// ------------------------------------------------------------------------------------------------ geometry
const sub = (p, q) => [p[0] - q[0], p[1] - q[1]];
const len = (p) => Math.hypot(p[0], p[1]);
const dist = (p, q) => len(sub(p, q));
const r2 = (v) => Math.round(v * 100) / 100;
/** The circle through three points: its centre and radius. */
function circ3(a, b, c) {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  const sq = (p) => p[0] ** 2 + p[1] ** 2;
  const ux = (sq(a) * (b[1] - c[1]) + sq(b) * (c[1] - a[1]) + sq(c) * (a[1] - b[1])) / d;
  const uy = (sq(a) * (c[0] - b[0]) + sq(b) * (a[0] - c[0]) + sq(c) * (b[0] - a[0])) / d;
  return { c: [ux, uy], r: dist([ux, uy], a) };
}
/** Points along a curve, enough for its bounds. */
function along(e) {
  const rot = (p, a, c) => [c[0] + p[0] * Math.cos(a) - p[1] * Math.sin(a), c[1] + p[0] * Math.sin(a) + p[1] * Math.cos(a)];
  switch (e.kind) {
    case "line":
      return [e.a, e.b];
    case "arc": {
      const { c, r } = circ3(e.a, e.m, e.b);
      const ang = (p) => Math.atan2(p[1] - c[1], p[0] - c[0]);
      const a0 = ang(e.a);
      const norm = (x) => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      let sw = norm(ang(e.b) - a0);
      if (norm(ang(e.m) - a0) > sw) sw -= 2 * Math.PI;
      return Array.from({ length: 49 }, (_, i) => [c[0] + r * Math.cos(a0 + (sw * i) / 48), c[1] + r * Math.sin(a0 + (sw * i) / 48)]);
    }
    case "circle":
      return Array.from({ length: 64 }, (_, i) => [e.center[0] + e.radius * Math.cos((i * Math.PI) / 32), e.center[1] + e.radius * Math.sin((i * Math.PI) / 32)]);
    case "ellipse":
      return Array.from({ length: 64 }, (_, i) => rot([e.rx * Math.cos((i * Math.PI) / 32), e.ry * Math.sin((i * Math.PI) / 32)], e.rotation ?? 0, e.center));
    case "spline":
    case "polyline":
      return e.points;
    case "rect":
      return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => rot([(sx * e.w) / 2, (sy * e.h) / 2], e.rotation ?? 0, e.center));
    case "polygon":
      return Array.from({ length: e.sides }, (_, i) => rot([e.radius * Math.cos((i * 2 * Math.PI) / e.sides), e.radius * Math.sin((i * 2 * Math.PI) / e.sides)], e.angle ?? 0, e.center));
    case "point":
      return [e.at];
  }
  return [];
}
/** The bounds of curves: corners, size, middle. */
function bounds(list) {
  const p = list.flatMap(along);
  const x0 = Math.min(...p.map((q) => q[0])), x1 = Math.max(...p.map((q) => q[0]));
  const y0 = Math.min(...p.map((q) => q[1])), y1 = Math.max(...p.map((q) => q[1]));
  return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}
const near = (a, b, tol = 0.05) => Math.abs(a - b) <= tol;
const kinds = (list) => {
  const n = {};
  for (const e of list) n[e.kind] = (n[e.kind] ?? 0) + 1;
  return Object.entries(n).map(([k, v]) => `${v} ${k}`).join(", ");
};
const bstr = (b) => `${r2(b.w)} × ${r2(b.h)} mm at (${r2(b.cx)}, ${r2(b.cy)})`;

// ------------------------------------------------------------------------------------------------ the items
async function item(nr, name, fn, o = {}) {
  if (ONLY.length && !ONLY.includes(nr)) return;
  let note = "";
  const ok = await t.step(`${nr}`, name, async () => {
    await desk(o);
    const errs0 = D.errors.length;
    try {
      note = (await fn()) ?? "";
    } catch (e) {
      await P().screenshot({ path: join(SHOTS, `sketch-fail-${nr}.png`) }).catch(() => {});
      throw e;
    }
    const s = await st();
    check(!s.errors.length, `errors: ${s.errors.join("; ")}`);
    const errs = D.errors.slice(errs0).filter((e) => !/net::ERR_FAILED/.test(e));
    check(!errs.length, `page errors: ${errs.join("; ").slice(0, 300)}`);
    return note;
  });
  results.push({ nr, name, ok, note });
}

/**
 * A shape drawn: the tool by its menu words, the clicks (points of the sketch: [x, y]; a function for a step of its
 * own), values typed on its card ([label, value], each with Enter, and Enter at the end to place it) - what it made.
 */
async function draw(path, steps, o = {}) {
  await menu(P(), ...path);
  await sleep(400);
  const e0 = await ents();
  let en = "";
  for (const s of steps) {
    if (typeof s === "function") await s();
    else if (typeof s[0] === "string") await val(s[0], s[1]);
    else if (s.length === 3 && s[2] === "hover") await hover(s[0], s[1]);
    else await at(s[0], s[1]);
    en ||= await english();
  }
  if (o.enter) {
    await P().keyboard.press("Enter");
    await sleep(600);
  }
  en ||= await english();
  const e1 = await ents();
  const m = made(e0, e1);
  check(!en, `English: ${en}`);
  check(m.length, `nothing drawn (card: ${await cardText()})`);
  return m;
}

/** Where a point of the world is on the screen. */
const w2s = (w) =>
  P().evaluate((w) => {
    const cm = window.sg.app.view.cam;
    const cam = cm.ortho ? cm.orthoCam : cm.persp;
    cam.updateMatrixWorld();
    const p = cam.position.clone().set(w[0], w[1], w[2]).project(cam);
    const r = document.querySelector("canvas#view").getBoundingClientRect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }, w);
const toastText = () => P().evaluate(() => document.querySelector("#toast")?.innerText ?? "");

// Project › Section ------------------------------------------------------------------------------
await item(1, "Szkic › Rzutuj › Przekrój (bryła przecięta płaszczyzną szkicu)", async () => {
  await menu(P(), "Rysuj", "Projekt", "Przekrój");
  await sleep(400);
  const e0 = await ents();
  // (The box's middle, on the screen: the sketch on XZ runs through it.)
  const p = await w2s([0, 0, 5]);
  await clickAt(P(), p.x, p.y);
  await sleep(1200);
  const en = await english();
  const toast = await toastText();
  await noTool();
  const m = made(e0, await ents()).filter((e) => !e.construction);
  check(!en, `English: ${en}`);
  const b = m.length ? bounds(m) : null;
  check(m.length === 4 && m.every((e) => e.kind === "line") && b && near(b.w, 20, 0.05) && near(b.h, 20, 0.05), `made ${kinds(m)} ${b ? bstr(b) : ""}; "${toast}"`);
  return `the box tapped on a sketch on XZ: its section, ${kinds(m)}, ${bstr(b)}; "${toast.trim()}"`;
}, { box: true, plane: "XZ" });

// Project › Face Curves --------------------------------------------------------------------------
await item(2, "Szkic › Rzutuj › Krzywe ściany (przez kliknięty punkt)", async () => {
  await menu(P(), "Rysuj", "Projekt", "Krzywe ściany");
  await sleep(400);
  const e0 = await ents();
  await at(3, 3, 1500);
  const en = await english();
  const toast = await toastText();
  await noTool();
  const m = made(e0, await ents()).filter((e) => !e.construction);
  check(!en, `English: ${en}`);
  const ls = m.filter((e) => e.kind === "line");
  const h = ls.find((l) => near(l.a[1], l.b[1], 0.01) && near(dist(l.a, l.b), 20, 0.05));
  const v = ls.find((l) => near(l.a[0], l.b[0], 0.01) && near(dist(l.a, l.b), 20, 0.05));
  check(m.length === 2 && h && v, `made ${kinds(m)}: ${JSON.stringify(m).slice(0, 300)}; "${toast}"`);
  return `the box's top face tapped at (3, 3): a line across it each way (y = ${r2(h.a[1])}, x = ${r2(v.a[0])}), 20 mm each; "${toast.trim()}"`;
}, { box: true });

// Slot › Arc slot (3 points) ---------------------------------------------------------------------
await item(3, "Szkic › Szczelina › Łukowa (3 punkty)", async () => {
  // (On the 5 mm grid: ends' centres (40, 0) and (0, 40), the middle line through (30, 30) - a circle round (0, 0)?
  // no: through those three, its centre found below - and the side through 5 mm out.)
  const m = await draw(["Rysuj", "Szczelina", "Łukowa (3 punkty)"], [[40, 0], [30, 30], [0, 40], [45, 0]]);
  const arcs = m.filter((e) => e.kind === "arc" && !e.construction);
  const mid = m.find((e) => e.kind === "arc" && e.construction);
  check(arcs.length === 4 && mid, `made ${kinds(m)}`);
  const k = circ3(mid.a, mid.m, mid.b);
  const rs = arcs.map((a) => circ3(a.a, a.m, a.b).r).sort((x, y) => x - y);
  const w = Math.abs(dist([45, 0], k.c) - k.r);
  check(near(rs[0], w, 0.05) && near(rs[1], w, 0.05) && near(rs[2], k.r - w, 0.05) && near(rs[3], k.r + w, 0.05), `radii ${rs.map(r2).join(", ")}, middle ${r2(k.r)}, half width ${r2(w)}`);
  const cons = await P().evaluate(() => (window.sg.app.tool?.constraints ?? []).length);
  check(cons >= 13, `constraints ${cons}`);
  return `three taps and the width: ${kinds(m)}; sides r ${r2(rs[2])} and ${r2(rs[3])} round the middle line (r ${r2(k.r)}), ends r ${r2(rs[0])}; ${cons} constraints`;
});

// Explode, keep regular --------------------------------------------------------------------------
await item(4, "Szkic › Wielokąt › Zachowaj foremność (rysowany liniami)", async () => {
  await menu(P(), "Rysuj", "Wielokąt");
  await sleep(300);
  await wordOf(/^\s*Zachowaj foremność\s*$/);
  const kept = await P().evaluate(() => localStorage.getItem("sg.polygonRegular"));
  const m = await draw([], [[0, 0], [10, 0]]);
  await noTool();
  const en = await english();
  const es = await ents();
  const cs = await P().evaluate(() => JSON.parse(JSON.stringify(window.sg.app.tool?.constraints ?? [])));
  const lines = es.filter((e) => e.kind === "line" && !e.construction);
  const ring = es.find((e) => e.kind === "circle" && e.construction);
  const eq = cs.filter((x) => x.type === "equal").length;
  check(!en, `English: ${en}`);
  check(kept === "1", `kept ${kept}`);
  check(lines.length === 6 && ring && near(ring.radius, 10, 0.05) && eq >= 5, `${kinds(m)}, equal ${eq}`);
  // (A corner dragged: the polygon stays regular - every side as long as the others, every corner on the circle.)
  const q = lines[0].a;
  const p0 = await s2s(q[0], q[1]);
  const p1 = await s2s(q[0] * 1.5, q[1] * 1.5);
  await P().mouse.move(p0.x, p0.y, { steps: 4 });
  await P().mouse.down();
  await P().mouse.move(p1.x, p1.y, { steps: 12 });
  await P().mouse.up();
  await sleep(800);
  const after = (await ents()).filter((e) => e.kind === "line" && !e.construction);
  const lens = after.map((l) => dist(l.a, l.b));
  const spread = Math.max(...lens) - Math.min(...lens);
  check(after.length === 6 && spread < 0.05 && Math.max(...lens) > 10.5, `sides after the drag ${lens.map(r2).join(", ")}`);
  return `Zachowaj foremność on, a hexagon r 10 drawn: 6 lines, a construction circle, ${eq} Equal; a corner dragged out: sides ${r2(Math.min(...lens))}..${r2(Math.max(...lens))}`;
});

// Check Sketch -----------------------------------------------------------------------------------
await item(5, "Szkic › Modyfikuj › Sprawdź szkic", async () => {
  await draw(["Rysuj", "Linia"], [[0, 0], [20, 0]]);
  await noTool();
  await menu(P(), "Modyfikuj", "Sprawdź szkic");
  await sleep(600);
  const w = P().locator(".sketch-check:visible");
  check(await w.count(), "no Sprawdź szkic window");
  const en = await english();
  const d = await w.evaluate((x) => ({ ...x.dataset, text: x.innerText }));
  check(!en, `English: ${en}`);
  // (Its start caught on the origin and Horizontal put on as drawn: its length is what is left free.)
  check(d.open === "2" && d.loose === "1" && Number(d.free) >= 1, `window says ${JSON.stringify(d)}`);
  const dots = await P().evaluate(() => (window.sg.app.tool?.overlays ?? []).filter((o) => o.userData?.openEnds).map((o) => o.userData.openEnds));
  check(dots.length === 1 && dots[0] === 2, `red marks ${JSON.stringify(dots)}`);
  await click(P(), w.locator("button", { hasText: /Zaznacz krzywe z otwartymi końcami/ }));
  await sleep(500);
  const sel = await P().evaluate(() => [...(window.sg.app.tool?.selected ?? [])].length);
  check(sel === 1, `picked ${sel}`);
  await click(P(), w.locator("button", { hasText: "×" }));
  await sleep(500);
  const gone = !(await P().locator(".sketch-check:visible").count());
  const dots2 = await P().evaluate(() => (window.sg.app.tool?.overlays ?? []).filter((o) => o.userData?.openEnds).length);
  check(gone && !dots2, `window ${gone ? "closed" : "still open"}, marks ${dots2}`);
  return `a lone line: free ${d.free}, loose ${d.loose}, open ends ${d.open} (marked red); its button picked the line; closed, the marks gone`;
});

// Circle › Touching 2 / Touching 3 -------------------------------------------------------------------
await item(6, "Szkic › Okrąg › Styczny do 2 (promień) i Styczny do 3", async () => {
  // (A triangle of three lines: along y = 0 and x = 0 from the origin, and x + y = 40 - its corners on the grid.)
  await draw(["Rysuj", "Linia"], [[0, 0], [40, 0]]);
  await noTool();
  await draw(["Rysuj", "Linia"], [[0, 0], [0, 40]]);
  await noTool();
  await draw(["Rysuj", "Linia"], [[40, 0], [0, 40]]);
  await noTool();
  await menu(P(), "Rysuj", "Okrąg", "Styczny do 2 (promień)");
  await sleep(400);
  await val("Promień", 5);
  const e0 = await ents();
  await at(12, 0, 500);
  await at(0, 12, 900);
  const en1 = await english();
  const c2 = made(e0, await ents()).find((e) => e.kind === "circle");
  const why = c2 ? "" : `${await toastText()} | card: ${await cardText()} | ${JSON.stringify(await P().evaluate(() => ({ kind: window.sg.app.tool?.kind, picks: window.sg.app.tool?.tanPicks })))}`;
  check(!en1, `English: ${en1}`);
  check(c2 && near(c2.radius, 5, 0.01) && near(c2.center[0], 5, 0.05) && near(c2.center[1], 5, 0.05), `circle ${JSON.stringify(c2)} ${why}`);
  await noTool();
  await menu(P(), "Rysuj", "Okrąg", "Styczny do 3");
  await sleep(400);
  const e1 = await ents();
  await at(20, 0, 500);
  await at(0, 20, 500);
  await at(20, 20, 1000);
  const en2 = await english();
  const c3 = made(e1, await ents()).find((e) => e.kind === "circle");
  const why3 = c3 ? "" : `${await toastText()} | card: ${await cardText()} | ${JSON.stringify(await P().evaluate(() => ({ kind: window.sg.app.tool?.kind, picks: window.sg.app.tool?.tanPicks })))}`;
  const ri = 40 - 20 * Math.SQRT2;
  check(!en2, `English: ${en2}`);
  check(c3 && near(c3.radius, ri, 0.05) && near(c3.center[0], ri, 0.05) && near(c3.center[1], ri, 0.05), `circle ${JSON.stringify(c3)} (want r ${r2(ri)}) ${why3}`);
  const tg = await P().evaluate(() => (window.sg.app.tool?.constraints ?? []).filter((c) => c.type === "tangent").length);
  check(tg >= 5, `tangent constraints ${tg}`);
  return `a corner and Promień 5: centre (${r2(c2.center[0])}, ${r2(c2.center[1])}); a triangle's three sides: its incircle r ${r2(c3.radius)}; ${tg} Tangent`;
});

// Line › construction lines ------------------------------------------------------------------------
await item(7, "Szkic › Linia › Dwusieczna, Prostopadła przez punkt, Styczna do dwóch okręgów", async () => {
  await draw(["Rysuj", "Linia"], [[0, 0], [40, 0]]);
  await noTool();
  await draw(["Rysuj", "Linia"], [[0, 0], [20, 35]]);
  await noTool();
  // Bisector: the two lines from the origin, each tapped along its length.
  await menu(P(), "Rysuj", "Linia", "Dwusieczna dwóch linii");
  await sleep(400);
  let e0 = await ents();
  await at(30, 0, 500);
  await at(10, 17.5, 900);
  const en1 = await english();
  const b = made(e0, await ents()).find((e) => e.kind === "line");
  const want = (Math.atan2(35, 20) * 180) / Math.PI / 2;
  const got = b ? (Math.atan2(b.b[1] - b.a[1], b.b[0] - b.a[0]) * 180) / Math.PI : NaN;
  check(!en1, `English: ${en1}`);
  check(b && near(got, want, 0.05) && dist(b.a, [0, 0]) < 0.01, `bisector ${JSON.stringify(b)}, ${r2(got)}° (want ${r2(want)}°)`);
  await noTool();
  // Perpendicular through a point: the x axis, then (10, 10).
  await menu(P(), "Rysuj", "Linia", "Prostopadła przez punkt");
  await sleep(400);
  e0 = await ents();
  await at(30, 0, 500);
  await at(10, 10, 900);
  const pp = made(e0, await ents()).find((e) => e.kind === "line");
  check(pp && dist(pp.a, [10, 10]) < 0.01 && Math.abs(pp.a[0] - pp.b[0]) < 0.01 && near(dist(pp.a, pp.b), 40, 0.05), `perpendicular ${JSON.stringify(pp)}`);
  await noTool();
  // Tangent to two circles r 5 round (0, -30) and (30, -30), both tapped on top: y = -25.
  await draw(["Rysuj", "Okrąg"], [[0, -30], [5, -30]]);
  await noTool();
  await draw(["Rysuj", "Okrąg"], [[30, -30], [35, -30]]);
  await noTool();
  await menu(P(), "Rysuj", "Linia", "Styczna do dwóch okręgów");
  await sleep(400);
  e0 = await ents();
  await at(0, -25, 500);
  await at(30, -25, 900);
  const en3 = await english();
  const tl = made(e0, await ents()).find((e) => e.kind === "line");
  check(!en3, `English: ${en3}`);
  check(tl && near(tl.a[1], -25, 0.01) && near(tl.b[1], -25, 0.01) && near(Math.abs(tl.b[0] - tl.a[0]), 30, 0.01), `tangent ${JSON.stringify(tl)}`);
  const cs = await P().evaluate(() => (window.sg.app.tool?.constraints ?? []).map((c) => c.type));
  check(cs.filter((t) => t === "tangent").length >= 2 && cs.includes("perpendicular"), `constraints ${cs.join(",")}`);
  return `bisector at ${r2(got)}° from the corner; perpendicular through (10, 10), 40 long; tangent to two circles along y = -25 (Tangent ×2, Perpendicular kept)`;
});

// Spline: add / remove a point, reverse -----------------------------------------------------------
await item(8, "Szkic › splajn › Dodaj punkt, Usuń punkt, Odwróć kierunek", async () => {
  await draw(["Rysuj", "Splajn"], [[0, 0], [10, 8], [20, 0], [30, 8]], { enter: true });
  await noTool();
  let sp = (await ents()).find((e) => e.kind === "spline");
  const n0 = sp?.points.length;
  // Select it: a tap on it between its 2nd and 3rd point.
  await at(sp.points[1][0] + 0.2, sp.points[1][1] - 0.15, 600);
  await clickText("Dodaj punkt");
  await sleep(300);
  // Tap on the curve between points 2 and 3 (its middle there is on it: sample the curve).
  const onCurve = await P().evaluate(() => {
    const t = window.sg.app.tool;
    const e = t.entities.find((x) => x.kind === "spline");
    return [(e.points[1][0] + e.points[2][0]) / 2, (e.points[1][1] + e.points[2][1]) / 2];
  });
  await at(onCurve[0], onCurve[1], 700);
  sp = (await ents()).find((e) => e.kind === "spline");
  const en1 = await english();
  check(sp.points.length === n0 + 1, `points ${n0} -> ${sp.points.length}; tapped ${JSON.stringify(onCurve)}; toast "${await toastText()}"; kind ${await P().evaluate(() => window.sg.app.tool?.kind)}; edit ${await P().evaluate(() => JSON.stringify(window.sg.app.tool?.splineEdit))}`);
  check(!en1, `English: ${en1}`);
  // Remove the point just added.
  await clickText("Usuń punkt");
  await sleep(300);
  await at(sp.points[2][0], sp.points[2][1], 700);
  const sp2 = (await ents()).find((e) => e.kind === "spline");
  check(sp2.points.length === n0, `after remove ${sp2.points.length}`);
  // Reverse.
  await clickText("Odwróć kierunek");
  await sleep(500);
  const sp3 = (await ents()).find((e) => e.kind === "spline");
  check(near(sp3.points[0][0], sp2.points[sp2.points.length - 1][0], 1e-6) && near(sp3.points[sp3.points.length - 1][0], sp2.points[0][0], 1e-6), `reversed ${JSON.stringify(sp3.points)}`);
  return `${n0} → ${n0 + 1} → ${n0} points; reversed: starts at (${r2(sp3.points[0][0])}, ${r2(sp3.points[0][1])})`;
});

// Print 1:1 -----------------------------------------------------------------------------------------
await item(9, "Szkic › Modyfikuj › Drukuj 1:1 (szablon w prawdziwej wielkości)", async () => {
  await draw(["Rysuj", "Okrąg"], [[0, 0], [20, 0]]);
  await noTool();
  await menu(P(), "Modyfikuj", "Drukuj 1:1");
  await sleep(900);
  const w = P().locator(".plot-win:visible");
  check(await w.count(), "no print window");
  const en = await english();
  check(!en, `English: ${en}`);
  // On the preview (an SVG the paper's size in mm): the circle's width, in paper mm.
  const m = await P().evaluate(() => {
    const svg = document.querySelector(".plot-win .plot-preview svg");
    if (!svg) return null;
    const vb = svg.viewBox.baseVal;
    const r = svg.getBoundingClientRect();
    const paths = [...svg.querySelectorAll("path")].filter((p) => p.getAttribute("fill") === "none");
    if (!paths.length) return { n: 0 };
    const b = paths[0].getBoundingClientRect();
    const k = vb.width / r.width;
    return { n: paths.length, w: b.width * k, h: b.height * k, paper: [vb.width, vb.height] };
  });
  check(m && m.n >= 1 && Math.abs(m.w - 40) < 0.6 && Math.abs(m.h - 40) < 0.6, `preview ${JSON.stringify(m)}`);
  await click(P(), P().locator(".plot-x"));
  await sleep(300);
  return `a circle Ø 40 on the print window's preview: ${r2(m.w)} × ${r2(m.h)} mm on paper ${m.paper.join(" × ")} mm`;
});

// Spline: fewer points within a tolerance --------------------------------------------------------------
await item(10, "Szkic › splajn › Mniej punktów (w tolerancji)", async () => {
  // 9 points on a gentle arc (r 40 round (0, -30)).
  const pts = Array.from({ length: 9 }, (_, i) => {
    const a = Math.PI / 2 + ((i - 4) / 4) * 0.6;
    return [Math.round(40 * Math.cos(a) * 10) / 10, Math.round((40 * Math.sin(a) - 30) * 10) / 10];
  });
  await draw(["Rysuj", "Splajn"], pts, { enter: true });
  await noTool();
  const sp0 = (await ents()).find((e) => e.kind === "spline");
  await at(sp0.points[2][0], sp0.points[2][1] - 0.1, 600);
  await val("Tolerancja", 0.5);
  await clickText("Mniej punktów");
  await sleep(500);
  const sp1 = (await ents()).find((e) => e.kind === "spline");
  const en = await english();
  const t = await toastText();
  check(!en, `English: ${en}`);
  check(sp1.points.length < sp0.points.length && sp1.points.length >= 2, `points ${sp0.points.length} -> ${sp1.points.length}; "${t}"`);
  check(dist(sp1.points[0], sp0.points[0]) < 1e-6 && dist(sp1.points.at(-1), sp0.points.at(-1)) < 1e-6, "ends moved");
  return `${sp0.points.length} → ${sp1.points.length} points within 0.5 mm, ends kept; "${t.trim()}"`;
});

// ------------------------------------------------------------------------------------------------ the end
const failed = t.finish([]);
writeFileSync(join(SHOTS, "sketch5-results.json"), JSON.stringify({ results, blocked: [...new Set(blocked)] }, null, 1));
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
