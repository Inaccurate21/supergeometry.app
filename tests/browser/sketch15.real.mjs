/**
 * Etap 15 (szkic 2), real input: a control-point spline made degree 5, direction handles on a spline through its
 * points (a dot dragged), a block placed twice and its original changed (the copies follow), curves projected onto a
 * cylinder's side, a revolve profile round a cylinder's axis, and components from one sketch (the Browser's menu).
 * Drawn by real clicks at points of the sketch (where a point is on the screen comes from the camera); what was made
 * is read back. The app's state is only read.
 *
 *   node tests/browser/sketch15.real.mjs          (SG_ONLY=2,3 runs those alone)
 */
import { writeFileSync, mkdtempSync, writeFileSync as writeFile } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";
import { menu } from "./toolkit.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("sketch15");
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
      await P().screenshot({ path: join(SHOTS, `sketch15-fail-${nr}.png`) }).catch(() => {});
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

/** A cylinder (Create › Basic solids › Cylinder) Ø 20 × 30, standing on XY, the view fitted. */
async function cylinder() {
  await menu(P(), "Utwórz", "Bryły podstawowe", "Walec");
  await sleep(400);
  for (const [label, v] of [["Średnica", 20], ["Wysokość", 30]]) {
    const f = P().locator(".dialog:visible label", { hasText: label }).locator('[role="textbox"], input:not([type="checkbox"])').first();
    await click(P(), f);
    await P().keyboard.press("Control+a");
    await P().keyboard.type(String(v));
  }
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await P().evaluate(() => window.sg.idle(30000));
  await click(P(), P().locator("button.right-btn:visible", { hasText: "Dopasuj" }).first()).catch(() => {});
  await sleep(900);
}
/** The sketch's plane: which way its y runs in the world (for points given in the world). */
const planeOf = () => P().evaluate(() => JSON.parse(JSON.stringify(window.sg.app.tool?.plane ?? null)));

// L23: degree 5 ------------------------------------------------------------------------------------------------
await item(1, "Szkic › Splajn (punkty kontrolne) › Stopień 5", async () => {
  await splineKind("Punkty kontrolne");
  const pts = [[0, 0], [20, 10], [40, 0], [60, 10], [80, 0]];
  const m = await draw([], pts, { enter: true });
  await noTool();
  const s0 = m.find((e) => e.kind === "spline");
  check(s0 && s0.mode === "control", `spline ${JSON.stringify(s0)}`);
  // On the curve by its middle point (a cubic B-spline passes (P1 + 4 P2 + P3) / 6 there).
  await at(40, 10 / 3, 600);
  await clickText("Stopień 5");
  await sleep(500);
  const s1 = (await ents()).find((e) => e.id === s0.id);
  const t = await toastText();
  const en = await english();
  check(!en, `English: ${en}`);
  check(s1.degree === 5, `degree ${s1.degree}; "${t}"`);
  // Built (the sketch closed, nothing wrong).
  return `a control-point spline of 5 points made degree 5; "${t.trim()}"`;
});
// Etap 23: a degree-5 spline's knots typed ----------------------------------------------------------------------
await item(11, "Szkic › Splajn (punkty kontrolne, 8) › Stopień 5 › Węzły… 0.1 i 0.15", async () => {
  await splineKind("Punkty kontrolne");
  const pts = [[0, 0], [10, 20], [20, 0], [30, 20], [40, 0], [50, 20], [60, 0], [70, 20]];
  const m = await draw([], pts, { enter: true });
  await noTool();
  const s0 = m.find((e) => e.kind === "spline");
  check(s0 && s0.mode === "control" && s0.points.length === 8, `spline ${JSON.stringify(s0)}`);
  // On the cubic curve where it passes by its fourth point: (P2 + 4 P3 + P4) / 6.
  await at(30, 80 / 6, 600);
  await clickText("Stopień 5");
  await sleep(500);
  await clickText("Węzły");
  await sleep(500);
  const fields = P().locator(".dialog:visible .dialog-field .text-field");
  check((await fields.count()) === 2, `knot fields: ${await fields.count()}`);
  for (const [i, v] of [[0, "0.1"], [1, "0.15"]]) {
    await click(P(), fields.nth(i));
    await P().keyboard.press("Control+A");
    await P().keyboard.type(v);
  }
  const en = await english();
  await P().keyboard.press("Enter");
  await sleep(600);
  const s1 = (await ents()).find((e) => e.id === s0.id);
  const t = await toastText();
  check(s1.degree === 5 && JSON.stringify(s1.knots) === "[0.1,0.15]", `knots ${JSON.stringify(s1.knots)}; "${t}"`);
  check(!en, `English: ${en}`);
  return `8 control points, degree 5, knots ${JSON.stringify(s1.knots)}; "${t.trim()}"`;
});
async function splineKind(kind) {
  await menu(P(), "Rysuj", "Splajn");
  await sleep(300);
  const w = P().locator("button.sn-word:visible, button.sn-verb:visible", { hasText: /Punkty (przejścia|kontrolne)|Rysuj \(odręcznie\)/ }).first();
  if (await w.count()) {
    await click(P(), w);
    await sleep(300);
  }
  await click(P(), P().locator("button:visible", { hasText: new RegExp(`^\\s*${kind.replace(/[()]/g, "\\$&")}\\s*$`) }).first());
  await sleep(400);
}

// L24: direction handles ------------------------------------------------------------------------------------------
await item(2, "Szkic › Splajn (punkty przejścia) › Uchwyty kierunku, kropka przeciągnięta", async () => {
  await splineKind("Punkty przejścia");
  const pts = [[0, 0], [20, 10], [40, 0], [60, 10]];
  const m = await draw([], pts, { enter: true });
  await noTool();
  const s0 = m.find((e) => e.kind === "spline");
  await at(40, -0.1, 600);
  await clickText("Uchwyty kierunku");
  await sleep(500);
  const s1 = (await ents()).find((e) => e.id === s0.id);
  check(s1.handles?.length === 4 && s1.handles.every((h) => h), `handles ${JSON.stringify(s1.handles)}`);
  // The dot at the tip of point 1's handle dragged to straight above the point, 8 up.
  const tip = [20 + s1.handles[1][0], 10 + s1.handles[1][1]];
  const a = await s2s(tip[0], tip[1]);
  const b = await s2s(20, 18);
  await P().mouse.move(a.x, a.y, { steps: 3 });
  await sleep(200);
  await P().mouse.down();
  await P().mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 6 });
  await P().mouse.move(b.x, b.y, { steps: 6 });
  await sleep(200);
  await P().mouse.up();
  await sleep(600);
  const s2 = (await ents()).find((e) => e.id === s0.id);
  const h = s2.handles[1];
  check(Math.abs(h[0]) < 0.6 && Math.abs(h[1] - 8) < 0.6, `handle after the drag ${JSON.stringify(h)} (was ${JSON.stringify(s1.handles[1])})`);
  check(s2.points.every((p, i) => dist(p, pts[i]) < 1e-6), "the points moved");
  const en = await english();
  check(!en, `English: ${en}`);
  return `handles on (4); point 1's dot dragged straight up: handle (${r2(h[0])}, ${r2(h[1])}), the points stay`;
});

// Etap 23: a handle's angle and length typed --------------------------------------------------------------------
await item(12, "Szkic › Splajn (punkty przejścia) › Uchwyty kierunku › punkt › Kąt uchwytu 90, Długość 5", async () => {
  await splineKind("Punkty przejścia");
  const pts = [[0, 0], [20, 10], [40, 0], [60, 10]];
  const m = await draw([], pts, { enter: true });
  await noTool();
  const s0 = m.find((e) => e.kind === "spline");
  await at(40, -0.1, 600);
  await clickText("Uchwyty kierunku");
  await sleep(500);
  // Point 1 tapped (the spline picked, its points shown): its window has the handle's angle and length.
  await at(20, 10, 600);
  await val("Kąt uchwytu", 90);
  await val("Długość uchwytu", 5);
  await sleep(400);
  const s1 = (await ents()).find((e) => e.id === s0.id);
  const h = s1.handles?.[1];
  check(h && Math.abs(h[0]) < 1e-6 && Math.abs(h[1] - 5) < 1e-6, `handle ${JSON.stringify(h)}`);
  check(s1.points.every((p, i) => dist(p, pts[i]) < 1e-6), "the points moved");
  const en = await english();
  check(!en, `English: ${en}`);
  return `point 1's handle typed: (${r2(h[0])}, ${r2(h[1])})`;
});

// L36: blocks -----------------------------------------------------------------------------------------------------
await item(3, "Szkic › Utwórz blok, Wstaw kopię ×2, oryginał zmieniony – kopie też", async () => {
  const m = await draw(["Rysuj", "Okrąg"], [[30, 30], [35, 30]]);
  await noTool();
  const c0 = m.find((e) => e.kind === "circle");
  check(c0 && near(c0.radius, 5, 0.01), `circle ${JSON.stringify(c0)}`);
  await at(35, 30, 600);
  await clickText("Utwórz blok");
  await sleep(400);
  const t1 = await toastText();
  await at(50, 30, 1200);
  await at(10, 30, 1200);
  const t2 = await toastText();
  const circles = (await ents()).filter((e) => e.kind === "circle");
  check(circles.length === 3, `circles ${circles.length}; "${t1}" "${t2}"`);
  const copies = circles.filter((e) => e.id !== c0.id);
  check(copies.some((c) => dist(c.center, [50, 30]) < 0.05) && copies.some((c) => dist(c.center, [10, 30]) < 0.05), `copies at ${copies.map((c) => c.center.map(r2)).join(" / ")}`);
  await P().keyboard.press("Escape");
  await sleep(400);
  await noTool();
  // The original's diameter typed: 20 - the copies follow.
  await at(35, 30, 600);
  await val("Średnica", 20);
  await sleep(600);
  const after = (await ents()).filter((e) => e.kind === "circle");
  check(after.length === 3 && after.every((c) => near(c.radius, 10, 0.01)), `radii ${after.map((c) => r2(c.radius)).join(", ")}`);
  const en = await english();
  check(!en, `English: ${en}`);
  return `a circle made a block, two copies placed by taps; the original made Ø 20: all three Ø ${after.map((c) => r2(2 * c.radius)).join("/")}; "${t1.trim()}" "${t2.trim()}"`;
});

// Etap 23: a block's copy twice as big, and mirrored -------------------------------------------------------------------
await item(7, "Szkic › Utwórz blok › Skala kopii 2, Kopia odbita › kopia wstawiona", async () => {
  const m = await draw(["Rysuj", "Okrąg"], [[30, 34], [35, 34]]);
  await noTool();
  const c0 = m.find((e) => e.kind === "circle");
  check(c0 && near(c0.radius, 5, 0.01), `circle ${JSON.stringify(c0)}`);
  await at(35, 34, 600);
  await clickText("Utwórz blok");
  await sleep(400);
  // (The block placed by the middle of its box: the circle's middle, 30,34.)
  await val("Skala kopii", 2);
  await clickText("Kopia odbita");
  await sleep(300);
  await at(80, 10, 1200);
  const circles = (await ents()).filter((e) => e.kind === "circle");
  const copy = circles.find((e) => e.id !== c0.id);
  check(circles.length === 2 && copy && near(copy.radius, 10, 0.02) && dist(copy.center, [80, 10]) < 0.05, `circles ${JSON.stringify(circles)}`);
  await P().keyboard.press("Escape");
  await sleep(400);
  await noTool();
  // The original made Ø 8: the copy, twice as big, Ø 16.
  await at(35, 34, 600);
  await val("Średnica", 8);
  await sleep(600);
  const after = (await ents()).filter((e) => e.kind === "circle");
  const c2 = after.find((e) => e.id !== c0.id);
  check(c2 && near(c2.radius, 8, 0.02), `radii ${after.map((c) => r2(c.radius)).join(", ")}`);
  const en = await english();
  check(!en, `English: ${en}`);
  return `copy Ø ${r2(2 * copy.radius)} at ${copy.center.map(r2)}; the original Ø 8 → the copy Ø ${r2(2 * c2.radius)}`;
});

// Etap 23: the sketch's blocks listed - a tap on one picks it ---------------------------------------------------------
await item(9, "Szkic › dwa bloki › lista „Bloki w tym szkicu” – dotknięcie wybiera drugi blok", async () => {
  const m1 = await draw(["Rysuj", "Okrąg"], [[30, 30], [35, 30]]);
  await noTool();
  const c1 = m1.find((e) => e.kind === "circle");
  await at(35, 30, 600);
  await clickText("Utwórz blok");
  await sleep(400);
  await P().keyboard.press("Escape");
  await sleep(400);
  await noTool();
  const m2 = await draw(["Rysuj", "Okrąg"], [[-10, 30], [-6, 30]]);
  await noTool();
  const c2 = m2.find((e) => e.kind === "circle");
  // (The first block's circle let go: a tap adds to what is picked.)
  await P().keyboard.press("Escape");
  await sleep(400);
  await at(-6, 30, 600);
  await clickText("Utwórz blok");
  await sleep(400);
  await P().keyboard.press("Escape");
  await sleep(400);
  await noTool();
  // The first block's circle picked: its panel lists both blocks.
  await at(35, 30, 600);
  const chips = P().locator("button:visible", { hasText: /^\s*Blok \d+ · \d+/ });
  const names = await chips.allInnerTexts();
  check(names.length === 2, `blocks listed: ${JSON.stringify(names)} (${await cardText()})`);
  await click(P(), chips.filter({ hasText: /Blok 2/ }).first());
  await sleep(500);
  const picked = await P().evaluate(() => [...(window.sg.app.tool?.selected ?? [])]);
  check(picked.length === 1 && picked[0] === c2.id, `picked ${JSON.stringify(picked)}, the second circle is ${c2.id} (first ${c1.id})`);
  const en = await english();
  check(!en, `English: ${en}`);
  return `listed ${names.map((n) => n.trim()).join(", ")}; a tap on Blok 2 picked its circle`;
});

// L34: projected onto a cylinder ------------------------------------------------------------------------------------
await item(4, "Szkic na XZ › linia › Rzuć na bryłę (bok walca)", async () => {
  await cylinder();
  await sketch("XZ");
  const pl = await planeOf();
  // The sketch's y along world Z (up or down): the line at height 15, across the cylinder.
  const up = pl && Math.abs(pl.normal[1]) > 0.9 ? Math.sign(pl.normal[1] * pl.xDir[0]) * -1 : 1;
  const v = 15 * up;
  const m = await draw(["Rysuj", "Linia"], [[-8, v], [8, v]]);
  await noTool();
  const ln = m.find((e) => e.kind === "line");
  check(ln, `no line: ${JSON.stringify(m)}`);
  await at(0, v, 600);
  await clickText("Rzuć na bryłę");
  await sleep(700);
  const t = await toastText();
  const all = await ents();
  const sp = all.filter((e) => e.kind === "spline" && e.z);
  check(sp.length === 1, `splines ${sp.length}; "${t}"`);
  const s = sp[0];
  // Off the plane as far as the cylinder's side is: √(100 − x²) (either way along the normal).
  const worst = Math.max(...s.points.map((p, i) => Math.abs(Math.abs(s.z[i]) - Math.sqrt(100 - p[0] * p[0]))));
  check(worst < 0.1, `heights off by ${worst}: ${s.z.map(r2).join(" ")}`);
  check(all.find((e) => e.id === ln.id)?.construction, "the line not made construction");
  const en = await english();
  check(!en, `English: ${en}`);
  return `a line across the cylinder on XZ projected: a spline of ${s.points.length} points on its side (heights within ${r2(worst)} mm of √(100 − x²)); "${t.trim()}"`;
}, { sketch: false });

// Etap 23: projected to the nearest point - a line beside the cylinder (it misses it square to the sketch) --------
await item(10, "Szkic na XZ › linia obok walca › Rzut: Do najbliższego punktu › Rzuć na bryłę", async () => {
  await cylinder();
  await sketch("XZ");
  const pl = await planeOf();
  const up = pl && Math.abs(pl.normal[1]) > 0.9 ? Math.sign(pl.normal[1] * pl.xDir[0]) * -1 : 1;
  const m = await draw(["Rysuj", "Linia"], [[15, 5 * up], [15, 25 * up]]);
  await noTool();
  const ln = m.find((e) => e.kind === "line");
  check(ln, `no line: ${JSON.stringify(m)}`);
  await at(15, 15 * up, 600);
  await click(P(), P().locator("button:visible", { hasText: /Prostopadle do szkicu/ }).first());
  await sleep(400);
  await click(P(), P().locator("button:visible, .menu-row:visible", { hasText: /^\s*Do najbliższego punktu\s*$/ }).last());
  await sleep(400);
  await clickText("Rzuć na bryłę");
  await sleep(700);
  const t = await toastText();
  const sp = (await ents()).filter((e) => e.kind === "spline" && e.z);
  check(sp.length === 1, `splines ${sp.length}; "${t}"`);
  const s = sp[0];
  // Onto the cylinder's side, where it faces the line: 10 from the axis, on the plane.
  const worst = Math.max(...s.points.map((p, i) => Math.abs(Math.hypot(p[0], s.z[i]) - 10)));
  check(worst < 0.1 && s.points.every((p) => p[0] > 9.5), `points ${JSON.stringify(s.points.map((p, i) => [r2(p[0]), r2(p[1]), r2(s.z[i])]))}`);
  const en = await english();
  check(!en, `English: ${en}`);
  return `a line 15 from the axis, beside the cylinder: a spline of ${s.points.length} points on its side (within ${r2(worst)} mm of r 10); "${t.trim()}"`;
}, { sketch: false });

// Projected curves follow the body ----------------------------------------------------------------------------
await item(13, "Rzut na bryłę › walec Ø 20 → Ø 30 (Historia › Edytuj) › szkic otwarty znów: krzywa idzie za bryłą", async () => {
  await cylinder();
  await sketch("XZ");
  const pl = await planeOf();
  const up = pl && Math.abs(pl.normal[1]) > 0.9 ? Math.sign(pl.normal[1] * pl.xDir[0]) * -1 : 1;
  await draw(["Rysuj", "Linia"], [[25, 5 * up], [25, 25 * up]]);
  await noTool();
  await at(25, 15 * up, 600);
  await click(P(), P().locator("button:visible", { hasText: /Prostopadle do szkicu/ }).first());
  await sleep(400);
  await click(P(), P().locator("button:visible, .menu-row:visible", { hasText: /^\s*Do najbliższego punktu\s*$/ }).last());
  await sleep(400);
  await clickText("Rzuć na bryłę");
  await sleep(700);
  const s0 = (await ents()).find((e) => e.kind === "spline" && e.z);
  check(s0?.proj, `no projected spline that remembers where from: ${JSON.stringify(s0)?.slice(0, 200)}`);
  const r0 = Math.max(...s0.points.map((p, i) => Math.hypot(p[0], s0.z[i])));
  await click(P(), P().locator("button.sn-exit:visible").first());
  await sleep(1200);
  // The cylinder made wider: History › its step › Edytuj › the circle › Średnica 30.
  await click(P(), P().locator("button.text-btn:visible", { hasText: /^\s*Historia\s*$/ }).first()).catch(() => {});
  await sleep(600);
  const cyl = P().locator(".history-item:visible", { hasText: /Walec/ }).first();
  const bb = await cyl.boundingBox();
  await clickAt(P(), bb.x + bb.width / 2, bb.y + bb.height / 2, { button: "right" });
  await sleep(500);
  await click(P(), P().locator("#ctx-menu button.ctx-row:visible", { hasText: /^\s*Edytuj/ }).first());
  await sleep(800);
  const dlg = P().locator(".dialog:visible label", { hasText: "Średnica" }).locator('[role="textbox"], input:not([type="checkbox"])').first();
  if (await dlg.count()) {
    await click(P(), dlg);
    await P().keyboard.press("Control+a");
    await P().keyboard.type("30");
    await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*(Utwórz|OK|Zapisz|Gotowe)\s*$/ }).first());
  } else {
    // (The cylinder is its sketch's circle extruded: its sketch opens, the circle tapped, its size typed.)
    await at(10, 0, 600);
    await val("Średnica", 30);
  }
  await P().evaluate(() => window.sg.idle(30000));
  await sleep(800);
  if (await P().locator("button.sn-exit:visible").count()) await click(P(), P().locator("button.sn-exit:visible").first());
  await sleep(800);
  const d = await P().evaluate(() => window.sg.app.store.doc.features.find((f) => f.type === "primitive" || /cyl/i.test(f.type))?.diameter ?? null);
  // The sketch opened again (its History row › Edytuj): the curve on the wider cylinder.
  const sk = P().locator(".history-item:visible", { hasText: /Szkic/ }).first();
  const sb = await sk.boundingBox();
  await clickAt(P(), sb.x + sb.width / 2, sb.y + sb.height / 2, { button: "right" });
  await sleep(500);
  await click(P(), P().locator("#ctx-menu button.ctx-row:visible", { hasText: /^\s*Edytuj/ }).first());
  await sleep(1500);
  const t = await toastText();
  const s1 = (await ents()).find((e) => e.id === s0.id);
  const r1 = s1 ? Math.max(...s1.points.map((p, i) => Math.hypot(p[0], s1.z[i]))) : 0;
  const worst = s1 ? Math.max(...s1.points.map((p, i) => Math.abs(Math.hypot(p[0], s1.z[i]) - 15))) : 99;
  check(s1 && worst < 0.1, `diameter ${d}; r ${r2(r0)} → ${r2(r1)} (worst off 15: ${r2(worst)}); "${t}"`);
  check(/ponownie|znów|zmieni/i.test(t), `toast: "${t}"`);
  const en = await english();
  check(!en, `English: ${en}`);
  return `on Ø 20 it lay at r ${r2(r0)}; Ø 30 made, the sketch opened again: at r ${r2(r1)} (same id); "${t.trim()}"`;
}, { sketch: false });

// L28: revolve profile -------------------------------------------------------------------------------------------
await item(5, "Szkic na XZ › linia na osi walca › Profil obrotowy wokół tej linii", async () => {
  await cylinder();
  await sketch("XZ");
  const pl = await planeOf();
  const up = pl && Math.abs(pl.normal[1]) > 0.9 ? Math.sign(pl.normal[1] * pl.xDir[0]) * -1 : 1;
  const m = await draw(["Rysuj", "Linia"], [[0, -3 * up], [0, 33 * up]]);
  await noTool();
  const ln = m.find((e) => e.kind === "line");
  check(ln, "no line");
  await at(0, 20 * up, 600);
  await clickText("Profil obrotowy");
  await sleep(700);
  const t = await toastText();
  const pr = (await ents()).filter((e) => e.kind === "polyline" && e.closed);
  check(pr.length === 1, `profiles ${pr.length}; "${t}"`);
  const b = bounds([{ kind: "line", a: [0, 0], b: [0, 0] }].slice(0, 0).concat(pr[0].points.map((p) => ({ kind: "point", at: p }))));
  const dims = [b.w, b.h].sort((x, y) => x - y);
  check(near(dims[0], 10, 0.05) && near(dims[1], 30, 0.05) && pr[0].points.length === 4, `profile ${bstr(b)} ${JSON.stringify(pr[0].points)}`);
  const en = await english();
  check(!en, `English: ${en}`);
  return `the cylinder Ø 20 × 30 round its axis: a closed profile ${r2(dims[0])} × ${r2(dims[1])} (4 corners); "${t.trim()}"`;
}, { sketch: false });

// L37: components from one sketch --------------------------------------------------------------------------------
await item(6, "Przeglądarka › szkic › Komponenty z tego szkicu…", async () => {
  await draw(["Rysuj", "Prostokąt"], [[0, 0], [30, 20]]);
  await noTool();
  await draw(["Rysuj", "Okrąg"], [[60, 0], [65, 0]]);
  await noTool();
  await click(P(), P().locator("button.sn-exit:visible").first());
  await sleep(1200);
  const sk = (await P().evaluate(() => window.sg.app.store.doc.features.find((f) => f.type === "sketch")?.name)).replace(/^Sketch/, "Szkic");
  let row = P().locator(".items-name:visible", { hasText: new RegExp(`^\\s*${sk}\\s*$`) }).first();
  if (!(await row.count())) {
    await click(P(), P().locator("button:visible", { hasText: /^\s*Przeglądarka\s*$/ }).first()).catch(() => {});
    await sleep(600);
    row = P().locator(".items-name:visible", { hasText: new RegExp(`^\\s*${sk}\\s*$`) }).first();
  }
  check(await row.count(), `no Browser row for ${sk}`);
  await click(P(), row, { button: "right" });
  await sleep(500);
  await click(P(), P().locator("button:visible, .menu-row:visible", { hasText: /Komponenty z tego szkicu/ }).first());
  await sleep(500);
  const f = P().locator(".dialog:visible label", { hasText: "Grubość" }).locator('[role="textbox"], input:not([type="checkbox"])').first();
  await click(P(), f);
  await P().keyboard.press("Control+a");
  await P().keyboard.type("4");
  await click(P(), P().locator(".dialog:visible button", { hasText: /OK/ }).first());
  await P().evaluate(() => window.sg.idle(30000));
  await sleep(800);
  const t = await toastText();
  const out = await P().evaluate(() => {
    const d = window.sg.app.store.doc;
    return { folders: (d.folders ?? []).filter((f) => f.component).map((f) => ({ name: f.name, items: f.items })), bodies: window.sg.state().bodies ?? null, extrudes: d.features.filter((f) => f.type === "extrude").length };
  });
  check(out.folders.length === 2 && out.extrudes === 2, `${JSON.stringify(out)}; "${t}"`);
  const en = await english();
  check(!en, `English: ${en}`);
  return `a sketch of a rectangle and a circle: 2 components (${out.folders.map((f) => f.name).join(", ")}), 2 extrudes; "${t.trim()}"`;
});

// Etap 23: components from one sketch, each shape its own thickness --------------------------------------------------------------------------------
await item(8, "Przeglądarka › szkic › Komponenty z tego szkicu… › kształt 2 innej grubości", async () => {
  await draw(["Rysuj", "Prostokąt"], [[0, 0], [30, 20]]);
  await noTool();
  await draw(["Rysuj", "Okrąg"], [[60, 0], [65, 0]]);
  await noTool();
  await click(P(), P().locator("button.sn-exit:visible").first());
  await sleep(1200);
  const sk = (await P().evaluate(() => window.sg.app.store.doc.features.find((f) => f.type === "sketch")?.name)).replace(/^Sketch/, "Szkic");
  let row = P().locator(".items-name:visible", { hasText: new RegExp(`^\\s*${sk}\\s*$`) }).first();
  if (!(await row.count())) {
    await click(P(), P().locator("button:visible", { hasText: /^\s*Przeglądarka\s*$/ }).first()).catch(() => {});
    await sleep(600);
    row = P().locator(".items-name:visible", { hasText: new RegExp(`^\\s*${sk}\\s*$`) }).first();
  }
  check(await row.count(), `no Browser row for ${sk}`);
  await click(P(), row, { button: "right" });
  await sleep(500);
  await click(P(), P().locator("button:visible, .menu-row:visible", { hasText: /Komponenty z tego szkicu/ }).first());
  await sleep(500);
  const f = P().locator(".dialog:visible label", { hasText: "Grubość" }).locator('[role="textbox"], input:not([type="checkbox"])').first();
  await click(P(), f);
  await P().keyboard.press("Control+a");
  await P().keyboard.type("4");
  // The smaller shape (the circle, shape 2) its own thickness: 10.
  const f2 = P().locator(".dialog:visible label", { hasText: "Grubość, kształt 2" }).locator('[role="textbox"], input:not([type="checkbox"])').first();
  check(await f2.count(), "no thickness field for shape 2");
  await click(P(), f2);
  await P().keyboard.press("Control+a");
  await P().keyboard.type("10");
  await click(P(), P().locator(".dialog:visible button", { hasText: /OK/ }).first());
  await P().evaluate(() => window.sg.idle(30000));
  await sleep(800);
  const t = await toastText();
  const out = await P().evaluate(() => {
    const d = window.sg.app.store.doc;
    return { folders: (d.folders ?? []).filter((f) => f.component).map((f) => ({ name: f.name, items: f.items })), distances: d.features.filter((f) => f.type === "extrude").map((f) => f.distance) };
  });
  check(out.folders.length === 2 && JSON.stringify(out.distances) === "[4,10]", `${JSON.stringify(out)}; "${t}"`);
  const en = await english();
  check(!en, `English: ${en}`);
  return `the rectangle 4 thick, the circle 10: ${JSON.stringify(out.distances)}; "${t.trim()}"`;
});

// ------------------------------------------------------------------------------------------------ the end
const failed = t.finish([]);
writeFileSync(join(SHOTS, "sketch15-results.json"), JSON.stringify({ results, blocked: [...new Set(blocked)] }, null, 1));
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
