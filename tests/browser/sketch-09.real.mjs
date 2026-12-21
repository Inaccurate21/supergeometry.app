/**
 * Second round of tests, batch 9 (TESTY-2.md, items 426-446): the sketch's object snaps (OSNAP: each of the 11 alone,
 * All on, All off) and its View (bodies as they are, see-through or hidden; picking and snapping to the model;
 * picking closed shapes; sizes, marks and the grid shown; the polar grid snap; the curvature comb; Sketch view). Done
 * as batches 7 and 8: a fresh page each, a sketch on XY, real mouse and keys. Where the pointer is caught is read off
 * the sketch tool (its point and the snap's name) with the pointer a few pixels off the point; the points tried are off
 * the 5 mm grid (a line 7.3 mm long typed, a circle through three points), so that with the snap off the grid's node
 * is what catches it instead. The settings are read as kept (localStorage).
 *
 *   node tests/browser/sketch-09.real.mjs          (SG_ONLY=427,436 runs those alone)
 */
import { writeFileSync, mkdtempSync, writeFileSync as writeFile } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";
import { menu } from "./toolkit.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("sketch-09");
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
      await P().screenshot({ path: join(SHOTS, `sketch9-fail-${nr}.png`) }).catch(() => {});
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

/** A rectangle drawn (0, 0)-(30, 20), and the tool put down. */
async function rect(a = [0, 0], b = [30, 20]) {
  await draw(["Rysuj", "Prostokąt", "Przekątna"], [a, b]);
  await noTool();
}

// ------------------------------------------------------------------------------------------------ batch 9 helpers
/** The settings as kept (localStorage): the object snaps and the sketch's view. */
const kept = () => P().evaluate(() => JSON.parse(localStorage.getItem("supergeometry.settings.v1") ?? "{}"));
/** Where the pointer is caught now, as the sketch tool has it: its point and the snap's name ("Endpoint"…). */
const caught = () => P().evaluate(() => { const c = window.sg.app.tool?.cursor; return { uv: c?.uv ? [c.uv[0], c.uv[1]] : null, label: c?.label ?? "", shown: document.querySelector("#label")?.hidden ? "" : (document.querySelector("#label")?.innerText ?? "") }; });
/** The pointer brought to a point of the sketch from somewhere else, and left a few pixels off it. */
async function over(x, y, dx = 3, dy = -3, direct = false) {
  const p = await s2s(x, y);
  // (From aside, so that what is read is where this pointer is caught - unless the way there matters: a line being
  // drawn takes its direction from the way the pointer comes.)
  if (!direct) {
    await P().mouse.move(p.x + dx + 60, p.y + dy + 40, { steps: 3 });
    await sleep(120);
  }
  await P().mouse.move(p.x + dx, p.y + dy, { steps: 6 });
  await sleep(350);
  return caught();
}
/** A word of a list the bottom line opens (OSNAP ▾, Widok ▾) clicked; whether it is lit after. */
async function listWord(group, re) {
  await menu(P(), group);
  await sleep(250);
  const w = P().locator("button.sn-verb:visible", { hasText: re }).first();
  check(await w.count(), `no "${re.source}" in ${group}`);
  await click(P(), w);
  await sleep(450);
}
const lit = async (group, re) => {
  await menu(P(), group);
  await sleep(250);
  const on = await P().locator("button.sn-verb:visible", { hasText: re }).first().evaluate((b) => b.classList.contains("on"));
  await menu(P(), group);
  await sleep(200);
  return on;
};
/** A line typed from a point along X (off the 5 mm grid): Line, the point, the pointer to the right, its length, Enter. */
async function lineAlongX(from, length) {
  await menu(P(), "Rysuj", "Linia");
  await at(from[0], from[1]);
  await hover(from[0] + 4, from[1]);
  await P().keyboard.type(String(length));
  await P().keyboard.press("Enter");
  await sleep(400);
  await noTool();
}
const near2 = (p, q, tol = 0.01) => !!p && !!q && dist(p, q) <= tol;
const fmt = (c) => `${c.uv ? `(${r2(c.uv[0])}, ${r2(c.uv[1])})` : "-"}${c.label ? ` "${c.shown || c.label}"` : ""}`;

/**
 * One object snap: only it on (Wszystkie wył., then its word), the shapes drawn, Line, the pointer near the point
 * (`start`: a first point tapped before it) - caught on it, with its name; its word again (off): not caught there.
 */
async function osnap(nr, mark, key, label, build, point, want, o = {}) {
  await item(nr, `Szkic › OSNAP › ${mark} – ${o.name}`, async () => {
    await build();
    await listWord("OSNAP", /Wszystkie wył/);
    await listWord("OSNAP", new RegExp(`^\\s*${mark}`));
    // (Tracking goes straight across from the points the other snaps catch: Endpoint on with it.)
    if (o.with) await listWord("OSNAP", new RegExp(`^\\s*${o.with[0]}`));
    const s = (await kept()).osnap ?? {};
    const others = Object.entries(s).filter(([k, v]) => k !== key && v && k !== o.with?.[1]).map(([k]) => k);
    check(s[key] === true && !others.length, `osnap kept: ${JSON.stringify(s)}`);
    await menu(P(), "Rysuj", "Linia");
    if (o.start) await at(...o.start, 400);
    if (o.first) await over(...o.first);
    const on = await over(...point, 3, -3, !!o.direct);
    const en = await english();
    await listWord("OSNAP", new RegExp(`^\\s*${mark}`));
    const s2 = (await kept()).osnap ?? {};
    if (o.first) await over(...o.first);
    const off = await over(...point, 3, -3, !!o.direct);
    check(!en, `English: ${en}`);
    const named = (c) => (label instanceof RegExp ? label.test(c.label) : c.label === label);
    check(named(on) && (typeof want === "function" ? want(on.uv) : near2(on.uv, want, 0.02)), `on: ${fmt(on)}`);
    check(s2[key] === false && !named(off) && !near2(off.uv, on.uv, 1e-6), `off: ${fmt(off)} (kept ${s2[key]})`);
    return `only it on: ${fmt(on)}; its word again (off): ${fmt(off)}`;
  });
}

// OSNAP -----------------------------------------------------------------------------------------
await item(426, "Szkic › OSNAP – Wszystkie wył., Wszystkie wł.", async () => {
  await menu(P(), "OSNAP");
  await sleep(250);
  const names = await P().evaluate(() => [...document.querySelectorAll("button.sn-verb")].filter((b) => b.getClientRects().length).map((b) => b.innerText.replace(/\s+/g, " ").trim()));
  const en = await english();
  await menu(P(), "OSNAP");
  const s0 = (await kept()).osnap;
  await listWord("OSNAP", /Wszystkie wył/);
  const off = (await kept()).osnap;
  const litOff = await lit("OSNAP", /Punkt końcowy/);
  await listWord("OSNAP", /Wszystkie wł/);
  const on = (await kept()).osnap;
  const litOn = await lit("OSNAP", /Kwadrant/);
  check(!en, `English: ${en}`);
  check(Object.values(off).every((v) => !v) && Object.values(on).every((v) => v) && Object.keys(on).length === 11 && !litOff && litOn, `off ${JSON.stringify(off)}, on ${JSON.stringify(on)}`);
  return `the list: ${names.slice(0, 13).join(", ")}; Wszystkie wył.: all 11 off (unlit); Wszystkie wł.: all 11 on (lit)${s0 ? "" : " (none kept before: as they come)"}`;
});
const line73 = () => lineAlongX([0, 0], 7.3);
const slant = () => draw(["Rysuj", "Linia"], [[0, 0], [15, 5]]).then(noTool);
const circle3 = () => draw(["Rysuj", "Okrąg", "3 punkty"], [[0, 0], [15, 0], [5, 5]]).then(noTool);
const R = Math.hypot(7.5, 2.5);
await osnap(427, "□", "endpoint", "Endpoint", line73, [7.3, 0], [7.3, 0], { name: "Punkt końcowy" });
await osnap(428, "△", "midpoint", "Midpoint", line73, [3.65, 0], [3.65, 0], { name: "Punkt środkowy" });
await osnap(429, "○", "center", "Center", circle3, [7.5, -2.5], [7.5, -2.5], { name: "Środek" });
await osnap(430, "◇", "quadrant", "Quadrant", circle3, [7.5, -2.5 + R], [7.5, -2.5 + R], { name: "Kwadrant" });
await osnap(431, "✕", "intersection", "Intersection", async () => (await slant(), await draw(["Rysuj", "Linia"], [[0, 5], [15, 0]]), await noTool()), [7.5, 2.5], [7.5, 2.5], { name: "Przecięcie" });
await osnap(432, "⧖", "nearest", /^(Nearest|On line)$/, slant, [6, 2], (p) => !!p && near(p[1], p[0] / 3, 0.02) && p[0] > 4 && p[0] < 8, { name: "Najbliższy (na krzywej)" });
await osnap(433, "⋯", "extension", "Extension", slant, [21, 7], (p) => !!p && near(p[1], p[0] / 3, 0.02) && p[0] > 16, { name: "Przedłużenie" });
// (From (5, 10), square to the slanting line: its foot at (7.5, 2.5).)
await osnap(434, "⟂", "perpendicular", /^Perpendicular/, slant, [7.5, 2.5], [7.5, 2.5], { name: "Prostopadle", start: [5, 10] });
// (From (0, 10), along the slanting line: y = 10 + x / 3.)
await osnap(435, "∥", "parallel", "Parallel", slant, [12, 14], (p) => !!p && near(p[1], 10 + p[0] / 3, 0.02), { name: "Równolegle", start: [0, 10], direct: true });
// (From (-10, 10), touching the circle round (7.5, -2.5): where a line from there meets it square to its radius.)
const tangentFrom = (P0) => {
  const C = [7.5, -2.5];
  const d = dist(P0, C);
  const a = Math.atan2(P0[1] - C[1], P0[0] - C[0]);
  const b = Math.acos(R / d);
  return [C[0] + R * Math.cos(a + b), C[1] + R * Math.sin(a + b)];
};
const T = tangentFrom([-10, 10]);
await osnap(436, "◯", "tangent", "Tangent", circle3, T, (p) => !!p && near(dist(p, [7.5, -2.5]), R, 0.02) && near(Math.abs((p[0] - 7.5) * (p[0] + 10) + (p[1] + 2.5) * (p[1] - 10)), 0, 0.05), { name: "Stycznie", start: [-10, 10] });
// (The end at (7.3, 0) passed over first: then straight up from it, x stays 7.3.)
await osnap(437, "┼", "tracking", "Vertical", line73, [7.4, 12], (p) => !!p && near(p[0], 7.3, 0.02), { name: "Śledzenie (w linii z punktami)", first: [7.3, 0], with: ["□", "endpoint"] });

// The sketch's View ------------------------------------------------------------------------------
/** The box's mesh as drawn now: shown, and how solid (1) or see-through. */
const boxLook = () =>
  P().evaluate(() => {
    const g = window.sg.app.view.bodiesGroup;
    let out = null;
    g?.traverse((m) => {
      if (out || !m.isMesh || !(m.geometry?.attributes?.position?.count > 20)) return;
      let vis = m.visible;
      for (let p = m.parent; p; p = p.parent) vis = vis && p.visible;
      out = { shown: vis, opacity: Math.round((m.material?.opacity ?? 1) * 100) / 100 };
    });
    return out;
  });
await item(438, "Szkic › Widok – Bryły: normalnie, przezroczyste, ukryte", async () => {
  const out = [];
  for (const [name, v] of [["Bryły: przezroczyste", "ghost"], ["Bryły: ukryte", "hidden"], ["Bryły: normalnie", "normal"]]) {
    await listWord("Widok", new RegExp(name));
    out.push({ name, v, kept: (await kept()).sketchBodies, look: await boxLook() });
  }
  const [g, h, n] = out;
  check(g.kept === "ghost" && g.look?.shown && g.look.opacity < 1, `see-through: ${JSON.stringify(g)}`);
  check(h.kept === "hidden" && !h.look?.shown, `hidden: ${JSON.stringify(h)}`);
  check(n.kept === "normal" && n.look?.shown && n.look.opacity === 1, `as they are: ${JSON.stringify(n)}`);
  return `the box under the sketch: przezroczyste - shown at ${g.look.opacity}; ukryte - not shown; normalnie - shown, solid (each kept)`;
}, { box: true });
await item(439, "Szkic › Widok – Zaznaczaj i przyciągaj do modelu", async () => {
  // (The box's corners on the sketch's plane at (±10, ±10) - on the grid too: its edge's middle (10, 0) is not
  // caught by the grid's 5 mm... it is: so the box's corner is tried with only Endpoint on, and its name read.)
  await listWord("OSNAP", /Wszystkie wył/);
  await listWord("OSNAP", /^\s*□/);
  await menu(P(), "Rysuj", "Linia");
  const on = await over(10, 10);
  await listWord("Widok", /Zaznaczaj i przyciągaj do modelu/);
  const k = (await kept()).sketchModelPick;
  const off = await over(10, 10);
  // (On the grid too: told apart by the name - a point of the model, "3D point" - and with it off, none.)
  check(/3D point|Endpoint|Edge point/.test(on.label) && near2(on.uv, [10, 10]) && k === false && !off.label, `on ${fmt(on)}, off ${fmt(off)} (kept ${k})`);
  return `the box's corner (10, 10): on - ${fmt(on)}; off - ${fmt(off)}, only the grid`;
}, { box: true });
await item(440, "Szkic › Widok – Zaznaczaj zamknięte obszary", async () => {
  await rect();
  await at(-20, -15, 400);
  await at(15, 10, 600);
  const a = await P().evaluate(() => window.sg.state().selection);
  await at(-20, -15, 400);
  await listWord("Widok", /Zaznaczaj zamknięte obszary/);
  const k = (await kept()).sketchRegionPick;
  await at(15, 10, 600);
  const b = await P().evaluate(() => window.sg.state().selection);
  check(a.length === 1 && a[0].kind === "profile" && k === false && !b.some((x) => x.kind === "profile"), `on ${JSON.stringify(a)}, off ${JSON.stringify(b)}`);
  return "a tap inside a rectangle: on - its closed shape picked (to extrude); off - nothing picked";
});
/** The sketch's marks and sizes on the drawing: visible ones, and the switches' classes on their layer. */
const glyphs = () => P().evaluate(() => {
  const host = document.querySelector(".cglyphs");
  return { n: [...document.querySelectorAll(".cglyph")].filter((e) => e.getClientRects().length).length, cls: host?.className ?? "", hidden: !!host?.hidden };
});
await item(441, "Szkic › Widok – Pokaż wymiary", async () => {
  await rect();
  await menu(P(), "Rysuj", "Wymiaruj automatycznie", "Zwymiaruj wszystko");
  await sleep(800);
  const a = await glyphs();
  await listWord("Widok", /Pokaż wymiary/);
  const b = await glyphs();
  const k = (await kept()).showConstraintGlyphs;
  await listWord("Widok", /Pokaż wymiary/);
  const c = await glyphs();
  check(k === false && /no-dims/.test(b.cls) && b.n < a.n && c.n === a.n, `on ${JSON.stringify(a)}, off ${JSON.stringify(b)}, on again ${JSON.stringify(c)}`);
  return `a dimensioned rectangle: ${a.n} marks and sizes shown; off - ${b.n} (the sizes hidden); on again - ${c.n}`;
});
await item(442, "Szkic › Widok – Pokaż wiązania", async () => {
  await rect();
  const a = await glyphs();
  await listWord("Widok", /Pokaż wiązania/);
  const b = await glyphs();
  const k = (await kept()).showConstraintMarks;
  await listWord("Widok", /Pokaż wiązania/);
  const c = await glyphs();
  check(k === false && b.n < a.n && c.n === a.n, `on ${JSON.stringify(a)}, off ${JSON.stringify(b)}, on again ${JSON.stringify(c)}`);
  return `a rectangle's marks (horizontal, vertical…): ${a.n} shown; off - ${b.n}; on again - ${c.n}`;
});
await item(443, "Szkic › Widok – Pokaż siatkę", async () => {
  const shown = () => P().evaluate(() => window.sg.app.view.grid?.mesh?.visible ?? null);
  const a = await shown();
  await listWord("Widok", /Pokaż siatkę/);
  const b = await shown();
  const k = (await kept()).showGrid;
  await listWord("Widok", /Pokaż siatkę/);
  const c = await shown();
  check(a === true && b === false && k === false && c === true, `grid ${a} → ${b} → ${c} (kept ${k})`);
  return "the grid shown → hidden (kept) → shown again";
});
await item(444, "Szkic › Widok – Przyciąganie do siatki biegunowej", async () => {
  await listWord("Widok", /siatki biegunowej/);
  check(await P().locator(".dialog:visible").count(), "no window");
  const en = await english();
  const f = P().locator(".dialog:visible input, .dialog:visible [role=textbox]");
  await click(P(), f.nth(0));
  await P().keyboard.press("Control+a");
  await P().keyboard.type("10");
  await click(P(), f.nth(1));
  await P().keyboard.press("Control+a");
  await P().keyboard.type("30");
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*OK/ }).first());
  await sleep(500);
  const k = await kept();
  await menu(P(), "Rysuj", "Linia");
  const on = await over(-8.66, 5);
  const ring = await over(0, 19.6);
  await noTool();
  await listWord("Widok", /siatki biegunowej/);
  await menu(P(), "Rysuj", "Linia");
  const off = await over(-8.66, 5);
  check(!en, `English: ${en}`);
  check(k.sketchPolar === true && k.polarRing === 10 && k.polarSpokes === 30, `kept ${JSON.stringify({ p: k.sketchPolar, r: k.polarRing, s: k.polarSpokes })}`);
  check(on.label === "Polar grid" && near2(on.uv, [-8.6603, 5], 0.01) && near2(ring.uv, [0, 20], 0.01), `on ${fmt(on)}, ring ${fmt(ring)}`);
  check(off.label !== "Polar grid" && !near2(off.uv, on.uv, 1e-6), `off ${fmt(off)}`);
  return `rings 10 mm apart, spokes every 30°: near (-8.66, 5) - ${fmt(on)}; near (0, 19.6) - ${fmt(ring)}; off again - ${fmt(off)}`;
});
await item(445, "Szkic › Grzebień krzywizny", async () => {
  await draw(["Rysuj", "Splajn"], [[0, 0], [10, 10], [20, 0], [30, 10]], { enter: true });
  await noTool();
  // (The comb: lines drawn in the view - all lines shown counted, with it and without.)
  const combs = () => P().evaluate(() => { let n = 0; window.sg.app.view.scene.traverse((o) => { let vis = o.visible; for (let q = o.parent; q; q = q.parent) vis = vis && q.visible; if (vis && (o.isLine || o.isLineSegments)) n += o.geometry?.attributes?.position?.count ?? 0; }); return { on: !!window.sg.app.tool?.combOn, n }; });
  const a = await combs();
  await click(P(), P().locator("button.sn-end-btn:visible", { hasText: /Grzebień krzywizny/ }).first());
  await sleep(600);
  const b = await combs();
  const litB = await P().locator("button.sn-end-btn:visible", { hasText: /Grzebień krzywizny/ }).first().evaluate((x) => /\b(on|active|lit)\b/.test(x.className) || x.getAttribute("aria-pressed") === "true");
  await click(P(), P().locator("button.sn-end-btn:visible", { hasText: /Grzebień krzywizny/ }).first());
  await sleep(600);
  const c = await combs();
  check(!a.on && b.on && litB && b.n > a.n && !c.on && c.n === a.n, `comb ${JSON.stringify(a)} → ${JSON.stringify(b)} (lit ${litB}) → ${JSON.stringify(c)}`);
  return `a spline: the curvature comb drawn (${b.n - a.n} more points of lines in the view) → gone again; the button ${litB ? "lit while on" : "not lit while on (only the comb shows it is on)"}`;
});
await item(446, "Szkic › Widok szkicu", async () => {
  const cam = () => P().evaluate(() => { const c = window.sg.app.view.cam; return { az: c.azimuth, el: c.elevation }; });
  const a = await cam();
  const { drag } = await import("./lib.mjs");
  await drag(P(), 1250, 650, 1160, 580, { button: "right", steps: 14 });
  await sleep(500);
  const b = await cam();
  await click(P(), P().locator("button.sn-end-btn:visible", { hasText: /Widok szkicu/ }).first());
  await sleep(1500);
  const c = await cam();
  const turned = Math.abs(a.az - b.az) > 0.05 || Math.abs(a.el - b.el) > 0.05;
  check(turned && Math.abs(c.el - a.el) < 0.01 && Math.abs(Math.sin(c.az - a.az)) < 0.01, `view ${JSON.stringify(a)} → turned ${JSON.stringify(b)} → ${JSON.stringify(c)}`);
  return `the view turned by a right-button drag (elevation ${r2((b.el * 180) / Math.PI)}°), Widok szkicu: square to the sketch again (${r2((c.el * 180) / Math.PI)}°)`;
});

// ------------------------------------------------------------------------------------------------ the end
const failed = t.finish([]);
writeFileSync(join(SHOTS, ONLY.length ? `sketch-09-only-${ONLY.join("-")}-results.json` : "sketch-09-results.json"), JSON.stringify({ results, blocked: [...new Set(blocked)] }, null, 1));
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
