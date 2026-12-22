/**
 * Second round of tests, batch 8 (TESTY-2.md, items 379-428): the sketch's editing tools in depth - Offset Edge (Edge,
 * Chain, its distance, Flip), Fill Pattern (each pattern, its spacing, size and angle, Remove), Fillet and Chamfer,
 * Mirror (over a line, over a line drawn for it, Copy), Trim, Align, Extend, Split, Break, Join, Close Gaps, Offset
 * Sides, Move/Rotate (ΔX, ΔY, Rotate, from a point to a point, Copy), Rotate About, Scale (a factor, by a reference,
 * Copy), the linear and circular patterns and Pattern on Path, Delete, and the cards of what is picked (a point's X and
 * Y, two lines' angle, a line's length, a circle's diameter, an ellipse's angle, a spline point's height,
 * constraints, Construction). Done as batch 7 (sketch-07.real.mjs): a fresh page each, a sketch on XY, real clicks at
 * points of the sketch, values typed as a person types them; what each made read back off the sketch.
 *
 *   node tests/browser/sketch-08.real.mjs          (SG_ONLY=380,385 runs those alone)
 */
import { writeFileSync, mkdtempSync, writeFileSync as writeFile } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";
import { menu } from "./toolkit.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("sketch-08");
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
  if (o.sketch !== false) await sketch();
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
async function sketch() {
  await menu(P(), "Szkic");
  await sleep(900);
  const xy = P().locator("button.sn-word:visible, button.sn-verb:visible", { hasText: /^\s*XY\s*$/ }).first();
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
      await P().screenshot({ path: join(SHOTS, `sketch8-fail-${nr}.png`) }).catch(() => {});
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

/** A choice of the card (by its name) set to an option: its word, then the option (a word of the line, or a list's row). */
async function choice(title, option) {
  const w = P().locator(`button.sn-choice:visible[title="${title}"]`).first();
  check(await w.count(), `no "${title}" on the card (${await cardText()})`);
  await click(P(), w);
  await sleep(350);
  const re = new RegExp(`^\\s*${option.replace(/[()]/g, "\\$&")}\\s*$`);
  const o = P().locator("button.sn-verb:visible, .sg-select-list button:visible, .sn-sheet button:visible", { hasText: re }).first();
  check(await o.count(), `no "${option}" in "${title}"`);
  await click(P(), o);
  await sleep(400);
}
/** The options a choice of the card offers (its word opened, read, closed). */
async function optionsOf(title) {
  const shownNow = () => P().evaluate(() => [...document.querySelectorAll("button.sn-verb, .sg-select-list button, .sn-sheet button")].filter((b) => b.getClientRects().length).map((b) => b.innerText.replace(/^✓\s*/, "").replace(/\s+/g, " ").trim()));
  const before = await shownNow();
  await click(P(), P().locator(`button.sn-choice:visible[title="${title}"]`).first());
  await sleep(350);
  // (Only what the word opened: the line's own words - View, OSNAP - were there before.)
  const after = await shownNow();
  const names = after.slice(0, after.length - before.length);
  await P().keyboard.press("Escape");
  await sleep(300);
  return names;
}

// ------------------------------------------------------------------------------------------------ batch 8 helpers
/** A line, a rectangle: drawn, and the tool put down (nothing on). */
async function line(a, b) {
  await draw(["Rysuj", "Linia"], [a, b]);
  await noTool();
}
async function rect(a = [0, 0], b = [30, 20]) {
  await draw(["Rysuj", "Prostokąt", "Przekątna"], [a, b]);
  await noTool();
}
/** The sketch's fills (Fill Pattern), as stored. */
const fills = () => P().evaluate(() => JSON.parse(JSON.stringify(window.sg.app.tool?.sketch?.fills ?? [])));
/** A button of the card (Zastosuj, Odwróć, Usuń wzór…) by its words. */
async function button(re) {
  const b = P().locator("button.sn-button:visible, button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
  check(await b.count(), `no "${re.source}" on the card (${await cardText()})`);
  await click(P(), b);
  await sleep(600);
}
/** The card's choice with no name (Offset Edge's Edge / Chain) set to an option. */
async function unnamed(option) {
  const w = P().locator('button.sn-choice:visible:not([title]), button.sn-choice:visible[title=""]').first();
  check(await w.count(), `no choice without a name on the card (${await cardText()})`);
  if ((await w.innerText()).replace(/[▾\s]+/g, " ").trim() === option) return;
  await click(P(), w);
  await sleep(300);
  await click(P(), P().locator("button.sn-verb:visible", { hasText: new RegExp(`^\\s*${option}\\s*$`) }).first());
  await sleep(400);
}
/** A switch of the card (Kopia) clicked. */
async function toggle(re) {
  const b = P().locator("button.sn-toggle:visible", { hasText: re }).first();
  check(await b.count(), `no switch "${re.source}" on the card (${await cardText()})`);
  await click(P(), b);
  await sleep(300);
}
const lines = (list) => list.filter((e) => e.kind === "line");
const ends = (l) => [l.a, l.b].map((p) => `(${r2(p[0])}, ${r2(p[1])})`).join("-");
/** A line with these two ends (either way round). */
const sameLine = (l, a, b, tol = 0.05) => !!l && ((dist(l.a, a) < tol && dist(l.b, b) < tol) || (dist(l.a, b) < tol && dist(l.b, a) < tol));
/** Where a line's far end (from the origin) points, in whole degrees. */
const pointsTo = (l) => {
  const f = dist(l.a, [0, 0]) > dist(l.b, [0, 0]) ? l.a : l.b;
  return Math.round((Math.atan2(f[1], f[0]) * 180) / Math.PI);
};

// Offset Edge -----------------------------------------------------------------------------------
await item(379, "Szkic › Odsuń krawędź – Krawędź, odległość, Zastosuj", async () => {
  await rect();
  const e0 = await ents();
  await menu(P(), "Modyfikuj", "Odsuń krawędź");
  await unnamed("Krawędź");
  await at(15, 0, 600);
  await val("Odległość", 3);
  const en = await english();
  await button(/^\s*Zastosuj/);
  const m = made(e0, await ents());
  check(!en, `English: ${en}`);
  const l = lines(m)[0];
  check(m.length === 1 && l && near(Math.abs(l.a[1]), 3) && near(l.a[1], l.b[1]) && near(dist(l.a, l.b), 30, 0.05), `made ${JSON.stringify(m)}`);
  return `the rectangle's bottom side tapped, Odległość 3, Zastosuj: one line ${ends(l)}, 3 mm off it`;
});
await item(380, "Szkic › Odsuń krawędź – Łańcuch", async () => {
  await rect();
  const e0 = await ents();
  await menu(P(), "Modyfikuj", "Odsuń krawędź");
  await unnamed("Łańcuch");
  await at(15, 0, 600);
  await val("Odległość", 3);
  await button(/^\s*Zastosuj/);
  const m = made(e0, await ents());
  const b = bounds(m);
  // (The whole outline, 3 mm in or out: 24 × 14 or 36 × 26, round the same middle.)
  check(m.length >= 4 && near(b.cx, 15) && near(b.cy, 10) && (near(b.w, 24) || near(b.w, 36)) && near(b.w - b.h, 10), `made ${kinds(m)}, ${bstr(b)}`);
  return `one side tapped, Łańcuch, Odległość 3: the whole outline offset - ${kinds(m)}, ${bstr(b)}`;
});
await item(381, "Szkic › Odsuń krawędź – Odwróć", async () => {
  await rect();
  const side = async (flip) => {
    const e0 = await ents();
    await menu(P(), "Modyfikuj", "Odsuń krawędź");
    await unnamed("Krawędź");
    await at(15, 0, 600);
    await val("Odległość", 3);
    if (flip) await button(/^\s*Odwróć/);
    await button(/^\s*Zastosuj/);
    const l = lines(made(e0, await ents()))[0];
    await noTool();
    return l ? l.a[1] : NaN;
  };
  const a = await side(false);
  const b = await side(true);
  check(near(Math.abs(a), 3) && near(b, -a), `without Odwróć y = ${a}, with it y = ${b}`);
  return `Odległość 3: at y = ${r2(a)}; with Odwróć: y = ${r2(b)} (the other side)`;
});

// Fill Pattern ----------------------------------------------------------------------------------
/** Fill Pattern: the tool, a tap inside the 30 × 20 rectangle - the fill made, and how many curves it drew. */
async function fillIn(set) {
  await rect();
  await menu(P(), "Rysuj", "Wypełnij wzorem");
  await sleep(300);
  await at(15, 10, 800);
  if (set) await set();
  return { f: (await fills())[0], n: (await ents()).length - 4 };
}
const fillTitle = () => P().locator("button.sn-choice:visible").first().getAttribute("title");
await item(382, "Szkic › Wypełnij wzorem – wzór (każdy)", async () => {
  await fillIn();
  const title = await fillTitle();
  const all = await optionsOf(title);
  const out = [];
  for (const k of all) {
    await choice(title, k);
    await sleep(400);
    const f = (await fills())[0];
    out.push({ k, kind: f?.kind, n: (await ents()).length - 4 });
  }
  const en = await english();
  check(!en, `English: ${en}`);
  check(all.length === 8 && new Set(out.map((o) => o.kind)).size === 8 && out.every((o) => o.n > 0), `patterns: ${JSON.stringify(out)}`);
  return `the choice is "${title}"; inside a 30 × 20 rectangle: ${out.map((o) => `${o.k} (${o.kind}) ${o.n} curves`).join("; ")}`;
});
await item(383, "Szkic › Wypełnij wzorem – Odstęp %", async () => {
  const a = await fillIn();
  await val("Odstęp %", 10);
  await sleep(500);
  const f = (await fills())[0];
  const n = (await ents()).length - 4;
  check(f.spacing === 10 && n < a.n, `spacing ${a.f.spacing} → ${f.spacing}, lines ${a.n} → ${n}`);
  return `Linie: Odstęp % ${a.f.spacing} → 10: ${a.n} → ${n} lines`;
});
await item(384, "Szkic › Wypełnij wzorem – Rozmiar % (Kropki)", async () => {
  await fillIn(async () => choice(await fillTitle(), "Kropki"));
  const r0 = (await ents()).slice(4).find((e) => e.kind === "circle")?.radius;
  await val("Rozmiar %", 16);
  await sleep(500);
  const f = (await fills())[0];
  const dots = (await ents()).slice(4).filter((e) => e.kind === "circle");
  check(f.kind === "dots" && f.size === 16 && dots.length && dots[0].radius > r0, `fill ${JSON.stringify(f)}, ${dots.length} dots, radius ${r0} → ${dots[0]?.radius}`);
  return `Kropki: Rozmiar % → 16: each dot ${r2(r0)} → ${r2(dots[0].radius)} mm across its radius (${dots.length} dots)`;
});
await item(385, "Szkic › Wypełnij wzorem – Kąt", async () => {
  await fillIn();
  await val("Kąt", 0);
  await sleep(500);
  const ls = lines((await ents()).slice(4));
  const flat = ls.filter((l) => near(l.a[1], l.b[1], 1e-6)).length;
  check(ls.length && flat === ls.length, `${flat} of ${ls.length} lines flat`);
  return `Linie at 45° → Kąt 0: all ${ls.length} lines run along X`;
});
await item(386, "Szkic › Wypełnij wzorem – Usuń wzór", async () => {
  const a = await fillIn();
  await button(/^\s*Usuń wzór/);
  const f = await fills();
  const n = (await ents()).length;
  check(!f.length && n === 4, `fills ${f.length}, curves ${n}`);
  return `a fill of ${a.n} lines, Usuń wzór: no fill, the rectangle's 4 sides left`;
});

// Fillet ----------------------------------------------------------------------------------------
await item(387, "Szkic › Zaokrąglenie › Zaokrąglenie (okrągłe) – promień", async () => {
  await rect();
  await menu(P(), "Modyfikuj", "Zaokrąglenie", "Zaokrąglenie (okrągłe)");
  await at(0, 0, 600);
  await P().keyboard.type("3");
  await P().keyboard.press("Enter");
  await sleep(700);
  const arc = (await ents()).find((e) => e.kind === "arc");
  check(arc && near(circ3(arc.a, arc.m, arc.b).r, 3, 0.01), `arc ${JSON.stringify(arc)}`);
  return `the corner at (0, 0) tapped, 3 typed: a round of radius 3 from ${ends(arc)}`;
});
await item(388, "Szkic › Zaokrąglenie › Fazowanie (proste) – odległość", async () => {
  await rect();
  await menu(P(), "Modyfikuj", "Zaokrąglenie", "Fazowanie (proste)");
  await at(0, 0, 600);
  await P().keyboard.type("3");
  await P().keyboard.press("Enter");
  await sleep(700);
  const ch = lines(await ents()).find((l) => sameLine(l, [3, 0], [0, 3]));
  check(ch, `no cut from (3, 0) to (0, 3): ${lines(await ents()).map(ends).join(" ")}`);
  return "the corner at (0, 0), 3 typed: a straight cut from (3, 0) to (0, 3)";
});
await item(389, "Szkic › Zaokrąglenie – promień na karcie", async () => {
  await rect();
  await menu(P(), "Modyfikuj", "Zaokrąglenie", "Zaokrąglenie (okrągłe)");
  await at(30, 20, 600);
  await val("Promień", 5);
  await sleep(500);
  const arc = (await ents()).find((e) => e.kind === "arc");
  check(arc && near(circ3(arc.a, arc.m, arc.b).r, 5, 0.01), `arc ${JSON.stringify(arc)}`);
  return "the corner at (30, 20), Promień 5 on the card: a round of radius 5";
});

// (Added with the comparison list, L46: dog-bone corners for a cutter.)
await item(2046, "Szkic › Zaokrąglenie › Psia kość (pod frez) – promień frezu", async () => {
  await rect();
  await menu(P(), "Modyfikuj", "Zaokrąglenie", "Psia kość (pod frez)");
  await at(0, 0, 600);
  await P().keyboard.type("3");
  await P().keyboard.press("Enter");
  await sleep(700);
  const arc = (await ents()).find((e) => e.kind === "arc");
  const c = arc && circ3(arc.a, arc.m, arc.b);
  const hint = await P().evaluate(() => document.querySelector("#hint")?.innerText ?? "");
  check(arc && near(c.r, 3, 0.01) && near(Math.hypot(c.c[0], c.c[1]), 3, 0.01) && near(Math.hypot(arc.m[0], arc.m[1]), 0, 0.01), `arc ${JSON.stringify(arc)}, circle ${JSON.stringify(c)}`);
  check(arc && near(Math.hypot(...arc.a), 3 * Math.SQRT2, 0.01) && near(Math.hypot(...arc.b), 3 * Math.SQRT2, 0.01), `ends ${ends(arc)}`);
  await P().keyboard.press("Control+z");
  await sleep(600);
  const back = (await ents()).some((e) => e.kind === "arc");
  check(!back, "Ctrl+Z left the arc");
  return `the corner at (0, 0), 3 typed: an arc of radius 3 through the old corner, centre (${c.c.map((v) => v.toFixed(2))}), the sides cut back to ${ends(arc)}; Ctrl+Z takes it back`;
});

// Mirror ----------------------------------------------------------------------------------------
/** A line to mirror, picked, and (for 390-391) the line x = 20 to mirror it over; then Mirror. */
async function mirror(withLine) {
  await line([0, 5], [10, 15]);
  if (withLine) await line([20, -5], [20, 25]);
  await at(5, 10, 500);
  const e0 = await ents();
  await menu(P(), "Przekształć", "Lustro");
  await sleep(400);
  return e0;
}
await item(390, "Szkic › Lustro – linia lustra, Kopia", async () => {
  const e0 = await mirror(true);
  await click(P(), P().locator("button.sn-slot:visible").first());
  await at(20, 0, 500);
  const en = await english();
  const lit = await P().locator("button.sn-toggle:visible", { hasText: /Kopiuj/ }).first().evaluate((b) => b.classList.contains("on")).catch(() => null);
  await button(/^\s*Zastosuj/);
  const after = await ents();
  const m = made(e0, after);
  check(!en, `English: ${en}`);
  check(lit === true && m.length === 1 && sameLine(m[0], [40, 5], [30, 15]) && after.length === e0.length + 1, `Kopia ${lit}; made ${JSON.stringify(m)}`);
  return `a line picked, Lustro, the line x = 20 tapped as its mirror, Kopia on: a copy ${ends(m[0])}, the line kept`;
});
await item(391, "Szkic › Lustro – bez kopii", async () => {
  const e0 = await mirror(true);
  await click(P(), P().locator("button.sn-slot:visible").first());
  await at(20, 0, 500);
  await toggle(/Kopiuj/);
  await button(/^\s*Zastosuj/);
  const after = await ents();
  check(after.length === e0.length && lines(after).some((l) => sameLine(l, [40, 5], [30, 15])) && !lines(after).some((l) => sameLine(l, [0, 5], [10, 15])), `curves ${e0.length} → ${after.length}: ${lines(after).map(ends).join(" ")}`);
  return "Kopia off: the line itself flipped over x = 20 (no copy)";
});
await item(392, "Szkic › Lustro – Rysuj linię lustra", async () => {
  const e0 = await mirror(false);
  await click(P(), P().locator("button.sn-slot:visible").nth(1));
  await sleep(300);
  await at(20, -5, 400);
  await at(20, 25, 500);
  await button(/^\s*Zastosuj/);
  const m = made(e0, await ents());
  check(m.length === 1 && sameLine(m[0], [40, 5], [30, 15]), `made ${JSON.stringify(m)}`);
  return "no line to mirror over: Rysuj linię lustra, two taps on x = 20: the copy at (40, 5)-(30, 15), no line left for the mirror";
});

// Trim, Align, Extend, Split, Break, Join --------------------------------------------------------
const cross = async () => {
  await line([-20, 0], [20, 0]);
  await line([0, -20], [0, 20]);
};
await item(393, "Szkic › Przytnij › Wytnij", async () => {
  await cross();
  await menu(P(), "Modyfikuj", "Przytnij", "Wytnij");
  await at(-15, 0, 700);
  const ls = lines(await ents());
  check(ls.some((l) => sameLine(l, [0, 0], [20, 0])) && !ls.some((l) => near(l.a[1], 0) && near(l.b[1], 0) && Math.min(l.a[0], l.b[0]) < -1), `lines ${ls.map(ends).join(" ")}`);
  return "two crossing lines, the left end tapped: cut back to the crossing - (0, 0)-(20, 0) left";
});
await item(394, "Szkic › Przytnij › Połącz linie", async () => {
  await draw(["Rysuj", "Linia"], [[-20, 0], [0, 0], [20, 0]]);
  await noTool();
  await menu(P(), "Modyfikuj", "Przytnij", "Połącz linie");
  await at(-10, 0, 700);
  const ls = lines(await ents());
  check(ls.length === 1 && sameLine(ls[0], [-20, 0], [20, 0]), `lines ${ls.map(ends).join(" ")}`);
  return "two lines end to end, one tapped: one line (-20, 0)-(20, 0)";
});
await item(395, "Szkic › Wyrównaj", async () => {
  await line([-20, 10], [-5, 10]);
  await line([5, -10], [20, -10]);
  await menu(P(), "Modyfikuj", "Wyrównaj");
  await at(-12, 10, 500);
  await at(12, -10, 700);
  const ls = lines(await ents());
  const first = ls.find((l) => near(Math.min(l.a[0], l.b[0]), -20, 0.05));
  check(first && near(first.a[1], -10) && near(first.b[1], -10), `lines ${ls.map(ends).join(" ")}`);
  return `the line at y = 10, then the one at y = -10: the first moved in line with it - ${ends(first)}`;
});
await item(396, "Szkic › Przedłuż", async () => {
  await line([-20, 0], [-5, 0]);
  await line([10, -10], [10, 10]);
  await menu(P(), "Modyfikuj", "Przedłuż");
  await at(-6, 0, 500);
  await at(10, 5, 700);
  const l = lines(await ents()).find((x) => near(x.a[1], 0) && near(x.b[1], 0));
  check(l && near(Math.max(l.a[0], l.b[0]), 10, 0.05), `line ${l && ends(l)}`);
  return `a line's end near (-5, 0), then the line x = 10: it reaches it - ${ends(l)}`;
});
await item(397, "Szkic › Podziel › Podziel (w połowie)", async () => {
  await line([-20, 0], [20, 0]);
  await menu(P(), "Modyfikuj", "Podziel", "Podziel (w połowie)");
  await at(-10, 0, 700);
  const ls = lines(await ents());
  check(ls.length === 2 && ls.some((l) => sameLine(l, [-20, 0], [0, 0])) && ls.some((l) => sameLine(l, [0, 0], [20, 0])), `lines ${ls.map(ends).join(" ")}`);
  return "a 40 mm line tapped: two halves meeting at (0, 0)";
});
await item(398, "Szkic › Podziel › Przerwij w punkcie", async () => {
  await line([-20, 0], [20, 0]);
  await menu(P(), "Modyfikuj", "Podziel", "Przerwij w punkcie");
  await at(-10, 0, 700);
  const ls = lines(await ents());
  check(ls.length === 2 && ls.some((l) => sameLine(l, [-20, 0], [-10, 0])), `lines ${ls.map(ends).join(" ")}`);
  return "tapped at (-10, 0): two lines meeting there";
});
await item(399, "Szkic › Przerwij", async () => {
  await cross();
  await menu(P(), "Modyfikuj", "Przerwij");
  await at(-10, 0, 700);
  const ls = lines(await ents());
  check(ls.length === 3 && ls.some((l) => sameLine(l, [-20, 0], [0, 0])) && ls.some((l) => sameLine(l, [0, 0], [20, 0])), `lines ${ls.map(ends).join(" ")}`);
  return "two crossing lines, the flat one tapped: broken where they cross, (-20, 0)-(0, 0) and (0, 0)-(20, 0)";
});
await item(400, "Szkic › Połącz", async () => {
  await draw(["Rysuj", "Linia"], [[-20, 0], [0, 0], [20, 0]]);
  await noTool();
  await menu(P(), "Modyfikuj", "Połącz");
  await at(-10, 0, 700);
  const e = await ents();
  check(e.length === 1, `curves ${kinds(e)}: ${JSON.stringify(e).slice(0, 200)}`);
  return `two lines end to end, one tapped: one curve (${kinds(e)})`;
});
await item(401, "Szkic › Zamknij szczeliny", async () => {
  // (Off the grid's 5 mm a tap is pulled onto it: the second line begins at (5, 5), 7.1 mm from the first one's end.)
  await line([-20, 0], [0, 0]);
  await line([5, 5], [20, 10]);
  await menu(P(), "Modyfikuj", "Zamknij szczeliny");
  await sleep(500);
  check(await P().locator(".dialog:visible").count(), "no window");
  const en = await english();
  await click(P(), P().locator(".dialog:visible input, .dialog:visible [role=textbox]").first());
  await P().keyboard.press("Control+a");
  await P().keyboard.type("8");
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*OK/ }).first());
  await sleep(900);
  const ls = lines(await ents());
  const toast = await P().evaluate(() => document.querySelector("#toast")?.innerText ?? "");
  check(!en, `English: ${en}`);
  const shut = ls.some((p) => ls.some((q) => p !== q && [p.a, p.b].some((x) => [q.a, q.b].some((y) => dist(x, y) < 1e-6))));
  check(shut, `lines ${ls.map(ends).join(" ")}; "${toast}"`);
  return `two lines whose ends miss by 7.1 mm, gaps up to 8 mm: joined (${ls.map(ends).join(", ")}); "${toast.trim()}"`;
});
await item(402, "Szkic › Odsuń boki", async () => {
  await rect();
  // (After drawing, the rectangle's size box stays by it: the first tap only closes it - then the side is picked.)
  await at(-20, -15, 400);
  await at(15, 0, 500);
  const e0 = await ents();
  await menu(P(), "Modyfikuj", "Odsuń boki");
  await sleep(500);
  check(await P().locator(".dialog:visible").count(), "no window");
  const en = await english();
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*OK/ }).first());
  await sleep(900);
  const m = made(e0, await ents());
  check(!en, `English: ${en}`);
  check(m.length >= 4, `made ${kinds(m)}`);
  return `the rectangle picked, each side as it comes, OK: ${kinds(m)}, ${bstr(bounds(m))}`;
});

// Move / Rotate, Rotate About, Scale ------------------------------------------------------------
/** A line (0, 0)-(10, 0) picked (no tool on), then Transform's tool: `set` on its card, Zastosuj. */
async function transform(path, set) {
  await line([0, 0], [10, 0]);
  await at(5, 0, 500);
  const e0 = await ents();
  await menu(P(), "Przekształć", ...path);
  await sleep(500);
  await set();
  const en = await english();
  await button(/^\s*Zastosuj/);
  check(!en, `English: ${en}`);
  return { e0, e1: await ents() };
}
await item(403, "Szkic › Przesuń/obróć – ΔX, ΔY", async () => {
  const { e1 } = await transform(["Przesuń/obróć"], async () => (await val("ΔX", 10), await val("ΔY", 5)));
  const l = lines(e1)[0];
  check(e1.length === 1 && sameLine(l, [10, 5], [20, 5]), `line ${ends(l)}`);
  return `a line (0, 0)-(10, 0), ΔX 10, ΔY 5, Zastosuj: ${ends(l)}`;
});
await item(404, "Szkic › Przesuń/obróć – Obrót", async () => {
  const { e1 } = await transform(["Przesuń/obróć"], () => val("Obróć", 90));
  const l = lines(e1)[0];
  check(e1.length === 1 && near(l.a[0], l.b[0], 0.01) && near(dist(l.a, l.b), 10), `line ${ends(l)}`);
  return `Obrót 90°: the line upright, ${ends(l)}`;
});
await item(405, "Szkic › Przesuń/obróć – Kopia", async () => {
  const { e0, e1 } = await transform(["Przesuń/obróć"], async () => (await val("ΔX", 15), await toggle(/Kopiuj/)));
  check(e1.length === e0.length + 1 && lines(e1).some((l) => sameLine(l, [0, 0], [10, 0])) && lines(e1).some((l) => sameLine(l, [15, 0], [25, 0])), `lines ${lines(e1).map(ends).join(" ")}`);
  return "ΔX 15 with Kopia: the line stays, a copy at (15, 0)-(25, 0)";
});
await item(406, "Szkic › Przesuń/obróć – Z punktu, Do punktu", async () => {
  const { e1 } = await transform(["Przesuń/obróć"], async () => {
    // (Z punktu, the point; then straight on to Do punktu, where it goes - also in the window's Swobodnie,
    // without tapping Do punktu on the bar.)
    await click(P(), P().locator("button.sn-slot:visible").first());
    await at(0, 0, 400);
    await at(5, 10, 500);
  });
  const l = lines(e1)[0];
  check(sameLine(l, [5, 10], [15, 10]), `line ${ends(l)}`);
  return `Z punktu: its end (0, 0); Do punktu: (5, 10): ${ends(l)}`;
});
await item(407, "Szkic › Obróć wokół – punkt i kąt", async () => {
  const { e1 } = await transform(["Obróć wokół"], async () => (await at(0, 0, 400), await val("Kąt", 90)));
  const l = lines(e1)[0];
  check(e1.length === 1 && sameLine(l, [0, 0], [0, 10], 0.01), `line ${ends(l)}`);
  return `turned about (0, 0) by 90°: ${ends(l)}`;
});
await item(408, "Szkic › Obróć wokół – Kopia", async () => {
  const { e0, e1 } = await transform(["Obróć wokół"], async () => (await at(0, 0, 400), await val("Kąt", 90), await toggle(/Kopiuj/)));
  check(e1.length === e0.length + 1 && lines(e1).some((l) => sameLine(l, [0, 0], [0, 10], 0.01)), `lines ${lines(e1).map(ends).join(" ")}`);
  return "90° with Kopia: the line stays, a turned copy (0, 0)-(0, 10)";
});
await item(409, "Szkic › Skaluj – Współczynnik", async () => {
  const { e1 } = await transform(["Skaluj"], () => val("Współczynnik", 2));
  const l = lines(e1)[0];
  check(e1.length === 1 && near(dist(l.a, l.b), 20, 0.01), `line ${ends(l)}`);
  return `Współczynnik 2: the line 20 mm long, ${ends(l)}`;
});
await item(410, "Szkic › Skaluj – Kopia", async () => {
  const { e0, e1 } = await transform(["Skaluj"], async () => (await val("Współczynnik", 0.5), await toggle(/Kopiuj/)));
  check(e1.length === e0.length + 1 && lines(e1).some((l) => near(dist(l.a, l.b), 5, 0.01)) && lines(e1).some((l) => sameLine(l, [0, 0], [10, 0])), `lines ${lines(e1).map(ends).join(" ")}`);
  return "Współczynnik 0.5 with Kopia: the line stays, a copy half as long";
});
await item(411, "Szkic › Skaluj – według odniesienia", async () => {
  const { e1 } = await transform(["Skaluj"], async () => {
    await click(P(), P().locator("button.sn-slot:visible").first());
    await at(0, 0, 400);
    await at(10, 0, 500);
    await val("Odległość", 25);
  });
  const l = lines(e1)[0];
  check(e1.length === 1 && sameLine(l, [0, 0], [25, 0], 0.01), `line ${ends(l)}`);
  return `reference (0, 0) staying put and (10, 0), Odległość 25: ${ends(l)}`;
});

// Patterns, Delete ------------------------------------------------------------------------------
await item(412, "Szkic › Szyk › Liniowy – liczba, odstęp, kierunek", async () => {
  const { e1 } = await transform(["Szyk", "Liniowy"], async () => (await val("Liczba", 4), await val("Odstęp", 12), await val("Kierunek", 90)));
  const ys = lines(e1).map((l) => r2(l.a[1])).sort((a, b) => a - b);
  check(JSON.stringify(ys) === JSON.stringify([0, 12, 24, 36]), `rows at ${ys}`);
  return `Liczba 4, Odstęp 12, Kierunek 90°: lines at y = ${ys.join(", ")}`;
});
await item(413, "Szkic › Szyk › Liniowy – razem", async () => {
  const { e1 } = await transform(["Szyk", "Liniowy"], async () => (await val("Liczba", 3), await val("Kierunek", 90), await val("Razem", 30)));
  const ys = lines(e1).map((l) => r2(l.a[1])).sort((a, b) => a - b);
  check(JSON.stringify(ys) === JSON.stringify([0, 15, 30]), `rows at ${ys}`);
  return `Liczba 3, Razem 30 along 90°: lines at y = ${ys.join(", ")}`;
});
await item(414, "Szkic › Szyk › Kołowy – środek, liczba, kąt", async () => {
  const { e1 } = await transform(["Szyk", "Kołowy"], async () => (await at(0, 0, 400), await val("Liczba", 4), await val("Kąt", 360)));
  const angs = lines(e1).map(pointsTo).sort((a, b) => a - b);
  check(lines(e1).length === 4 && JSON.stringify(angs) === JSON.stringify([-90, 0, 90, 180]), `lines at ${angs}`);
  return `round (0, 0), Liczba 4, Kąt 360°: lines pointing to ${angs.join("°, ")}°`;
});
await item(415, "Szkic › Szyk › Kołowy – część obrotu", async () => {
  const { e1 } = await transform(["Szyk", "Kołowy"], async () => (await at(0, 0, 400), await val("Liczba", 3), await val("Kąt", 90)));
  const angs = lines(e1).map(pointsTo).sort((a, b) => a - b);
  check(lines(e1).length === 3 && JSON.stringify(angs) === JSON.stringify([0, 45, 90]), `lines at ${angs}`);
  return `Liczba 3 over Kąt 90°: lines pointing to ${angs.join("°, ")}°`;
});
await item(416, "Szkic › Szyk wzdłuż ścieżki", async () => {
  await line([-30, -20], [30, -20]);
  await draw(["Rysuj", "Okrąg", "Środek"], [[-30, 0], [-25, 0]]);
  await noTool();
  // (What is copied picked first, the path last - Shift adds to what is picked.)
  await at(-40, 20, 400);
  await at(-25, 0, 500);
  await P().keyboard.down("Shift");
  await at(0, -20, 500);
  await P().keyboard.up("Shift");
  const e0 = await ents();
  await menu(P(), "Przekształć", "Szyk wzdłuż ścieżki");
  await sleep(700);
  const card0 = await cardText();
  const dlg = await P().locator(".dialog:visible").count();
  const en = await english();
  if (dlg) await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*(OK|Zastosuj|Utwórz)/ }).first());
  else {
    const ok = P().locator("button.sn-button:visible, button.sn-word:visible", { hasText: /^\s*Zastosuj/ }).first();
    if (await ok.count()) await click(P(), ok);
  }
  await sleep(900);
  const m = made(e0, await ents());
  check(!en, `English: ${en}`);
  check(m.length >= 2 && m.every((e) => e.kind === "circle"), `made ${kinds(m)} (card: ${card0})`);
  const xs = m.map((c) => r2(c.center[0])).sort((a, b) => a - b);
  return `a circle picked, then the line below as its path (Shift): ${m.length} copies along it, at x = ${xs.join(", ")}${dlg ? " (its window: OK as it comes)" : ""}`;
});
await item(417, "Szkic › Usuń", async () => {
  await line([0, 0], [10, 0]);
  await line([0, 5], [10, 5]);
  await at(5, 0, 500);
  await button(/^\s*Usuń/);
  const ls = lines(await ents());
  check(ls.length === 1 && sameLine(ls[0], [0, 5], [10, 5]), `lines ${ls.map(ends).join(" ")}`);
  return "one of two lines picked, Usuń: the other left";
});

// The cards of what is picked -------------------------------------------------------------------
await item(418, "Szkic › Zaznaczony punkt – X, Y", async () => {
  await draw(["Rysuj", "Punkt"], [[10, 5]]);
  await noTool();
  await at(10, 5, 500);
  await val("X", 12);
  await val("Y", -3);
  const p = (await ents()).find((e) => e.kind === "point");
  check(p && dist(p.at, [12, -3]) < 0.01, `point ${JSON.stringify(p)}`);
  return "a point picked, X 12, Y -3: it is at (12, -3)";
});
await item(419, "Szkic › Dwie zaznaczone linie – kąt", async () => {
  await line([0, 0], [20, 0]);
  await line([0, 0], [10, 10]);
  await at(10, 0, 400);
  await P().keyboard.down("Shift");
  await at(5, 5, 400);
  await P().keyboard.up("Shift");
  await val("Kąt", 60);
  await sleep(600);
  const ls = lines(await ents());
  const ang = (l) => (Math.atan2(Math.abs(l.b[1] - l.a[1]), Math.abs(l.b[0] - l.a[0])) * 180) / Math.PI;
  const a = Math.abs(ang(ls[0]) - ang(ls[1]));
  check(near(a, 60, 0.05), `angle between ${a} (${ls.map(ends).join(" ")})`);
  return `two lines picked, Kąt 60: ${r2(a)}° between them`;
});
await item(420, "Szkic › Zaznaczona linia – długość", async () => {
  await line([0, 0], [20, 0]);
  await at(10, 0, 500);
  const card = await cardText();
  await val("Długość", 25);
  await sleep(500);
  const l = lines(await ents())[0];
  check(near(dist(l.a, l.b), 25, 0.01), `line ${ends(l)} (card ${card})`);
  return `a line picked, Długość 25: ${ends(l)}`;
});
await item(421, "Szkic › Zaznaczony okrąg – średnica", async () => {
  await draw(["Rysuj", "Okrąg", "Środek"], [[0, 0], [10, 0]]);
  await noTool();
  await at(10, 0, 500);
  const card = await cardText();
  await val("Średnica", 30);
  await sleep(500);
  const c = (await ents()).find((e) => e.kind === "circle");
  check(near(c.radius, 15, 0.01), `circle ${JSON.stringify(c)} (card ${card})`);
  return "a circle picked, Średnica 30: radius 15";
});
await item(422, "Szkic › Zaznaczona elipsa – kąt", async () => {
  await draw(["Rysuj", "Elipsa", "W prostokącie (2 narożniki)"], [[-15, -5], [15, 5]]);
  await noTool();
  await at(15, 0, 500);
  const card = await cardText();
  await val("Kąt", 30);
  await sleep(500);
  const e = (await ents()).find((x) => x.kind === "ellipse");
  check(near((e.rotation * 180) / Math.PI, 30, 0.01), `ellipse ${JSON.stringify(e)} (card ${card})`);
  return "an ellipse picked, Kąt 30: turned 30°";
});
await item(423, "Szkic › Punkt splajnu – Wysokość", async () => {
  await draw(["Rysuj", "Splajn"], [[0, 0], [10, 10], [20, 0]], { enter: true });
  await noTool();
  // (Its end point tapped: the point picked - a tap on the curve between picks the curve.)
  await at(20, 0, 500);
  await val("Wysokość", 6);
  await sleep(500);
  const z1 = (await ents()).find((e) => e.kind === "spline")?.z ?? [];
  await val("Wysokość", 0);
  await sleep(500);
  const z2 = (await ents()).find((e) => e.kind === "spline")?.z ?? [];
  check(z1.some((z) => near(z, 6, 0.01)) && z2.every((z) => near(z, 0, 1e-6)), `heights ${JSON.stringify(z1)} → ${JSON.stringify(z2)}`);
  return `the spline's end point picked, Wysokość 6: heights ${JSON.stringify(z1.map(r2))}; 0 again: flat`;
});
await item(424, "Szkic › Zaznaczenie – Wiązania (poziomo)", async () => {
  await line([0, 0], [20, 5]);
  await at(10, 2.5, 500);
  await menu(P(), "Wiązania");
  await sleep(300);
  const opts = await P().evaluate(() => [...document.querySelectorAll(".sn-sheet button, .sn-pop button, button.sn-verb")].filter((b) => b.getClientRects().length).map((b) => b.innerText.replace(/\s+/g, " ").trim()));
  const en = await english();
  await click(P(), P().locator("button:visible", { hasText: /^\s*H?\s*Pozioma\s*$/ }).first());
  await sleep(600);
  const l = lines(await ents())[0];
  check(!en, `English: ${en}`);
  check(near(l.a[1], l.b[1], 1e-6), `line ${ends(l)}`);
  return `a slanting line picked, Wiązania › Poziomo: it lies flat (${ends(l)}); the list: ${opts.slice(0, 8).join(", ")}`;
});
await item(425, "Szkic › Zaznaczenie – Konstrukcyjne", async () => {
  await line([0, 0], [20, 0]);
  await at(10, 0, 500);
  await wordOf(/^\s*Konstrukcyjne\s*$/);
  const l = lines(await ents())[0];
  check(l.construction === true, `line ${JSON.stringify(l)}`);
  // (Still picked: a second tap on a picked line would start moving it.)
  await wordOf(/^\s*Konstrukcyjne\s*$/);
  const l2 = lines(await ents())[0];
  check(!l2.construction, `back: ${JSON.stringify(l2)}`);
  return "a line picked, Konstrukcyjne: a construction line; again: an ordinary one";
});

// ------------------------------------------------------------------------------------------------ the end
const failed = t.finish([]);
writeFileSync(join(SHOTS, ONLY.length ? `sketch-08-only-${ONLY.join("-")}-results.json` : "sketch-08-results.json"), JSON.stringify({ results, blocked: [...new Set(blocked)] }, null, 1));
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
