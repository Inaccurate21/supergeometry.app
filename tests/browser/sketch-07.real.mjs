/**
 * Second round of tests, batch 7 (TESTY-2.md, items 327-376): the sketch's drawing tools in depth - every variant of
 * each (Arc by 3 points, by its centre, a conic; the rectangles, circles, ellipses, slots, polygons and splines) and
 * the values of its card typed as a person types them (Width 40, Height 20, Enter); the text's card (alignment, size,
 * font, letter spacing, along a curve), the windows of Equation curve, Spiral and Points from a List, Project and the
 * sizes. Each is drawn on a sketch on XY by real clicks at points of the sketch (where a point of the sketch is on the
 * screen comes from the camera), and what it made is read back off the sketch: its kind and its sizes must be what
 * was drawn or typed, and its card Polish. The app's state is only read.
 *
 *   node tests/browser/sketch-07.real.mjs          (SG_ONLY=340,343 runs those alone)
 */
import { writeFileSync, mkdtempSync, writeFileSync as writeFile } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";
import { menu } from "./toolkit.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("sketch-07");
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

// Line ------------------------------------------------------------------------------------------
await item(327, "Szkic › Linia – dwa kliknięcia", async () => {
  const m = await draw(["Rysuj", "Linia"], [[0, 0], [20, 10]]);
  const l = m.find((e) => e.kind === "line");
  check(l && dist(l.a, [0, 0]) < 0.05 && dist(l.b, [20, 10]) < 0.05, `line ${JSON.stringify(l)}`);
  return `a line from (0, 0) to (20, 10) where clicked (${kinds(m)})`;
});
await item(328, "Szkic › Linia – długość wpisana", async () => {
  // (Typed while the line follows the pointer: the length in the box by the line, the way the pointer gives its direction.)
  const m = await draw(["Rysuj", "Linia"], [[0, 0], [25, 0, "hover"], async () => {
    await P().keyboard.type("35");
    await sleep(300);
    await P().keyboard.press("Enter");
    await sleep(500);
  }]);
  const l = m.find((e) => e.kind === "line");
  check(l && near(dist(l.a, l.b), 35, 0.01) && near(l.b[1], 0, 0.05), `line ${JSON.stringify(l)}`);
  return `35 typed with the pointer to the right: a line 35 mm long along X (${JSON.stringify(l.b)})`;
});
await item(329, "Szkic › Linia – łańcuch", async () => {
  const m = await draw(["Rysuj", "Linia"], [[0, 0], [20, 0], [20, 15]]);
  const ls = m.filter((e) => e.kind === "line");
  check(ls.length === 2 && dist(ls[0].b, ls[1].a) < 1e-6, `lines ${JSON.stringify(ls)}`);
  return "three clicks: two lines, the second from where the first ends";
});
await item(330, "Szkic › Konstrukcyjne – przełącznik", async () => {
  await wordOf(/^\s*Konstrukcyjne\s*$/);
  const on = await P().locator("button.sn-word:visible", { hasText: /^\s*Konstrukcyjne\s*$/ }).first().evaluate((b) => b.classList.contains("on"));
  const m = await draw(["Rysuj", "Linia"], [[0, 0], [20, 0]]);
  check(on, "Konstrukcyjne not lit after a click");
  check(m.every((e) => e.construction), `not construction: ${JSON.stringify(m)}`);
  await noTool();
  await wordOf(/^\s*Konstrukcyjne\s*$/);
  const m2 = await draw(["Rysuj", "Linia"], [[0, 10], [20, 10]]);
  check(m2.every((e) => !e.construction), `still construction after it was switched off: ${JSON.stringify(m2)}`);
  return "on: the line drawn is a construction line (dashed, no shape); off again: an ordinary one";
});

// Arc -------------------------------------------------------------------------------------------
await item(331, "Szkic › Łuk › 3 punkty", async () => {
  const m = await draw(["Rysuj", "Łuk", "3 punkty"], [[0, 0], [20, 0], [10, 6]]);
  const a = m.find((e) => e.kind === "arc");
  check(a, `no arc: ${kinds(m)}`);
  const { r } = circ3(a.a, a.m, a.b);
  check(dist(a.a, [0, 0]) < 0.05 && dist(a.b, [20, 0]) < 0.05, `ends ${JSON.stringify(a)}`);
  return `ends at the first two clicks, through the third: radius ${r2(r)} mm`;
});
await item(332, "Szkic › Łuk › 3 punkty – promień wpisany", async () => {
  const m = await draw(["Rysuj", "Łuk", "3 punkty"], [[0, 0], [20, 0], [10, 4, "hover"], ["Promień", 15]], { enter: true });
  const a = m.find((e) => e.kind === "arc");
  check(a, `no arc: ${kinds(m)}`);
  const { r } = circ3(a.a, a.m, a.b);
  check(near(r, 15, 0.01), `radius ${r}`);
  return `Promień 15 typed after its ends: radius ${r2(r)} mm`;
});
await item(333, "Szkic › Łuk › Środek", async () => {
  const m = await draw(["Rysuj", "Łuk", "Środek"], [[0, 0], [10, 0], [0, 10]]);
  const a = m.find((e) => e.kind === "arc");
  check(a, `no arc: ${kinds(m)}`);
  const { c, r } = circ3(a.a, a.m, a.b);
  check(dist(c, [0, 0]) < 0.05 && near(r, 10), `centre ${c}, radius ${r}`);
  return `centre (0, 0), from (10, 0) round to (0, 10): radius ${r2(r)} mm`;
});
await item(334, "Szkic › Łuk › Środek – promień i kąty wpisane", async () => {
  const m = await draw(["Rysuj", "Łuk", "Środek"], [[0, 0], [8, 3, "hover"], ["Promień", 12], ["Kąt początkowy", 0], async () => {
    await P().keyboard.press("Enter");
    await sleep(500);
  }, [3, 8, "hover"], ["Kąt końcowy", 90]], { enter: true });
  const a = m.find((e) => e.kind === "arc");
  check(a, `no arc: ${kinds(m)} (card ${await cardText()})`);
  const { c, r } = circ3(a.a, a.m, a.b);
  check(near(r, 12, 0.01) && dist(a.a, [12, 0]) < 0.05 && dist(a.b, [0, 12]) < 0.05, `arc ${JSON.stringify(a)}`);
  return `Promień 12, Kąt początkowy 0°, Kąt końcowy 90°: from (12, 0) to (0, 12) round (${r2(c[0])}, ${r2(c[1])})`;
});
await item(335, "Szkic › Łuk › Krzywa stożkowa – Rho", async () => {
  // (The same ends and corner, Rho 0.2, 0.5 and 0.8: the fuller the conic, the further its middle from the chord.)
  const out = [];
  for (const [i, rho] of [0.2, 0.5, 0.8].entries()) {
    const y = i * 15 - 20;
    const m = await draw(["Rysuj", "Łuk", "Krzywa stożkowa"], [["Rho", rho], [0, y], [20, y], [10, y + 10]]);
    const s = m.find((e) => e.kind === "spline");
    check(s, `no conic: ${kinds(m)}`);
    const peak = Math.max(...along(s).map((p) => p[1] - y));
    out.push({ rho, peak });
    await noTool();
  }
  check(out[0].peak < out[1].peak && out[1].peak < out[2].peak, `not fuller with Rho: ${JSON.stringify(out)}`);
  check(near(out[1].peak, 5, 0.3), `Rho 0.5 (a parabola) should reach half way to the corner: ${out[1].peak}`);
  return `ends (0, 0)-(20, 0), corner 10 mm up: its middle ${out.map((o) => `Rho ${o.rho} → ${r2(o.peak)} mm`).join(", ")}`;
});

// Spline ----------------------------------------------------------------------------------------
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
await item(336, "Szkic › Splajn › Punkty przejścia", async () => {
  await splineKind("Punkty przejścia");
  const m = await draw([], [[0, 0], [10, 10], [20, 0], [30, 10]], { enter: true });
  const s = m.find((e) => e.kind === "spline");
  check(s && s.mode === "fit" && s.points.length === 4, `spline ${JSON.stringify(s)}`);
  check(dist(s.points[1], [10, 10]) < 0.05, `not through the points: ${JSON.stringify(s.points)}`);
  return "four clicks, Enter: a spline through the four points (fit)";
});
await item(337, "Szkic › Splajn › Punkty kontrolne", async () => {
  await splineKind("Punkty kontrolne");
  const m = await draw([], [[0, 0], [10, 10], [20, 0], [30, 10]], { enter: true });
  const s = m.find((e) => e.kind === "spline");
  check(s && s.mode === "control" && s.points.length === 4, `spline ${JSON.stringify(s)}`);
  return "four clicks, Enter: a spline drawn by its control points (control)";
});
await item(338, "Szkic › Splajn › Rysuj (odręcznie)", async () => {
  await splineKind("Rysuj (odręcznie)");
  const a = await s2s(0, 0);
  await P().mouse.move(a.x, a.y);
  await P().mouse.down();
  for (let i = 1; i <= 30; i++) {
    const p = await s2s(i, 6 * Math.sin(i / 5));
    await P().mouse.move(p.x, p.y);
    await sleep(15);
  }
  await P().mouse.up();
  await sleep(800);
  const m = made([], await ents());
  const s = m.find((e) => e.kind === "spline");
  check(s, `nothing drawn: ${kinds(m)}`);
  const b = bounds([s]);
  check(near(b.w, 30, 1.5) && b.h > 8, `not the stroke: ${bstr(b)}`);
  return `a stroke dragged along a wave 30 mm long: a spline of ${s.points.length} points, ${bstr(b)}`;
});
await item(339, "Szkic › Splajn › Krzywa z równania – okno", async () => {
  await splineKind("Krzywa z równania");
  check(await P().locator(".dialog:visible").count(), "no window");
  const en = await english();
  const field = async (label, v) => {
    const f = P().locator(".dialog:visible label", { hasText: label }).locator('[role="textbox"], input').first();
    await click(P(), f);
    await P().keyboard.press("Control+a");
    await P().keyboard.type(v);
  };
  // (A formula that can't be read first: said, and the window asked again.)
  await field("t do", "2*pi+");
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*Dodaj/ }).first());
  await sleep(700);
  const bad = await P().evaluate(() => document.querySelector("#toast")?.innerText ?? "");
  const again = await P().locator(".dialog:visible").count();
  await field("x(t)", "10*cos(t)");
  await field("y(t)", "5*sin(t)");
  await field("t od", "0");
  await field("t do", "2*pi");
  await field("Punkty", "24");
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*Dodaj/ }).first());
  await sleep(900);
  const m = made([], await ents());
  const s = m.find((e) => e.kind === "spline");
  check(!en, `English: ${en}`);
  check(again && /t do: nie da się/i.test(bad), `a formula that can't be read: "${bad}", window again ${again}`);
  check(s, "no curve");
  const b = bounds([s]);
  check(near(b.w, 20, 0.3) && near(b.h, 10, 0.3), `not the ellipse 20 × 10: ${bstr(b)}`);
  return `"2*pi+" refused ("${bad.trim()}", asked again); x = 10 cos t, y = 5 sin t, t 0..2π, 24 points: a curve of ${s.points.length} points, ${bstr(b)}`;
});

// Rectangle -------------------------------------------------------------------------------------
await item(340, "Szkic › Prostokąt › Środek – szerokość i wysokość", async () => {
  const m = await draw(["Rysuj", "Prostokąt", "Środek"], [[0, 0], [6, 4, "hover"], ["Szerokość", 40], ["Wysokość", 20]], { enter: true });
  const b = bounds(m);
  check(near(b.w, 40) && near(b.h, 20) && near(b.cx, 0) && near(b.cy, 0), `rect ${bstr(b)}`);
  return `Szerokość 40, Wysokość 20, Enter: ${bstr(b)} (${kinds(m)})`;
});
await item(341, "Szkic › Prostokąt › Przekątna – szerokość i wysokość", async () => {
  const m = await draw(["Rysuj", "Prostokąt", "Przekątna"], [[0, 0], [6, 4, "hover"], () => keys(30, 12)]);
  const b = bounds(m);
  check(near(b.w, 30) && near(b.h, 12) && near(b.x0, 0) && near(b.y0, 0), `rect ${bstr(b)}`);
  await noTool();
  // (Typed on the bottom bar's card instead: the pointer goes down past the first point on its way there - the shape
  // keeps the way it pointed where the pointer rested.)
  const m2 = await draw(["Rysuj", "Prostokąt", "Przekątna"], [[40, 0], [46, 4, "hover"], ["Szerokość", 30], ["Wysokość", 12]], { enter: true });
  const b2 = bounds(m2);
  check(near(b2.w, 30) && near(b2.h, 12) && near(b2.x0, 40) && near(b2.y0, 0), `on the card: rect ${bstr(b2)}`);
  return `corner at the click, 30 Tab 12 Enter typed with the pointer up and right of it: ${bstr(b)}, that way; typed on the card: ${bstr(b2)}, the same way`;
});
await item(342, "Szkic › Prostokąt › 3 punkty – szerokość, kąt, wysokość", async () => {
  const m = await draw(["Rysuj", "Prostokąt", "3 punkty"], [[0, 0], [8, 4, "hover"], ["Szerokość", 30], ["Kąt", 30], async () => {
    await P().keyboard.press("Enter");
    await sleep(500);
  }, [5, 15, "hover"], ["Wysokość", 10]], { enter: true });
  const ls = m.filter((e) => e.kind === "line");
  const sides = ls.map((l) => r2(dist(l.a, l.b))).sort((a, b) => a - b);
  const first = ls.find((l) => (dist(l.a, [0, 0]) < 0.05 || dist(l.b, [0, 0]) < 0.05) && near(dist(l.a, l.b), 30, 0.05));
  const far = first ? (dist(first.a, [0, 0]) < 0.05 ? first.b : first.a) : [NaN, NaN];
  const ang = (Math.atan2(far[1], far[0]) * 180) / Math.PI;
  check(m.length && JSON.stringify(sides) === JSON.stringify([10, 10, 30, 30]), `sides ${sides} (${kinds(m)})`);
  check(near(ang, 30, 0.05), `the first side at ${ang}°, 30 typed`);
  return `Szerokość 30 at Kąt 30°, Enter, Wysokość 10: sides ${sides.join(", ")} mm, the first at ${r2(ang)}°`;
});

// (Added with the comparison list, L21: a rectangle from the middle of a side.)
await item(2021, "Szkic › Prostokąt › Od środka boku – kliknięcia, potem szerokość i wysokość wpisane", async () => {
  const m = await draw(["Rysuj", "Prostokąt", "Od środka boku"], [[10, 0], [25, 10]]);
  const b = bounds(m);
  check(near(b.w, 30) && near(b.h, 10) && near(b.cx, 10) && near(b.y0, 0), `clicked: rect ${bstr(b)}`);
  await noTool();
  const m2 = await draw(["Rysuj", "Prostokąt", "Od środka boku"], [[60, 0], [66, -4, "hover"], () => keys(40, 16)]);
  const b2 = bounds(m2);
  check(near(b2.w, 40) && near(b2.h, 16) && near(b2.cx, 60) && near(b2.y1, 0), `typed: rect ${bstr(b2)}`);
  return `middle of a side at (10, 0), a corner at (25, 10): ${bstr(b)}; at (60, 0) pointing down, 40 Tab 16 Enter: ${bstr(b2)} (the side's middle stays where clicked)`;
});

// Circle ----------------------------------------------------------------------------------------
await item(343, "Szkic › Okrąg › Środek – średnica", async () => {
  const m = await draw(["Rysuj", "Okrąg", "Środek"], [[5, 5], [9, 5, "hover"], ["Średnica", 24]], { enter: true });
  const c = m.find((e) => e.kind === "circle");
  check(c && near(c.radius, 12) && dist(c.center, [5, 5]) < 0.05, `circle ${JSON.stringify(c)}`);
  return "centre (5, 5), Średnica 24: radius 12 mm";
});
await item(344, "Szkic › Okrąg › 2 punkty – długość i kąt", async () => {
  const m = await draw(["Rysuj", "Okrąg", "2 punkty"], [[0, 0], [0, 5, "hover"], () => keys(20)]);
  const c = m.find((e) => e.kind === "circle");
  check(c && near(c.radius, 10) && dist(c.center, [0, 10]) < 0.05, `circle ${JSON.stringify(c)}`);
  return "from (0, 0), the pointer straight up, 20 typed (Średnica): radius 10 round (0, 10)";
});
await item(345, "Szkic › Okrąg › 3 punkty", async () => {
  const m = await draw(["Rysuj", "Okrąg", "3 punkty"], [[0, 0], [20, 0], [10, 10]]);
  const c = m.find((e) => e.kind === "circle");
  check(c && near(c.radius, 10) && dist(c.center, [10, 0]) < 0.05, `circle ${JSON.stringify(c)}`);
  return "through (0, 0), (20, 0), (10, 10): radius 10 round (10, 0)";
});

// Ellipse ---------------------------------------------------------------------------------------
await item(346, "Szkic › Elipsa › Środek – długość i szerokość", async () => {
  // (Długość typed; the axis' way then tapped; Szerokość typed - Enter.)
  // (Both sizes are whole lengths across, as the card's words say: Długość 30 and Szerokość 10, half axes 15 and 5.)
  const m = await draw(["Rysuj", "Elipsa", "Środek"], [[0, 0], [10, 0, "hover"], ["Długość", 30], [10, 0], [0, 4, "hover"], ["Szerokość", 10]], { enter: true });
  const e = m.find((x) => x.kind === "ellipse");
  check(e && near(e.rx, 15) && near(e.ry, 5) && dist(e.center, [0, 0]) < 0.05 && near(e.rotation, 0, 1e-6), `ellipse ${JSON.stringify(e)}`);
  return `centre (0, 0), Długość 30, a tap along X, Szerokość 10: half axes ${r2(e.rx)} and ${r2(e.ry)} mm, along X`;
});
await item(347, "Szkic › Elipsa › Końce osi", async () => {
  // (From the origin: the first click is an end of the axis there, not the centre.)
  const m = await draw(["Rysuj", "Elipsa", "Końce osi"], [[0, 0], [30, 0], [15, 5]]);
  const e = m.find((x) => x.kind === "ellipse");
  check(e && near(e.rx, 15) && near(e.ry, 5) && dist(e.center, [15, 0]) < 0.05, `ellipse ${JSON.stringify(e)}`);
  return "axis from (0, 0) - the origin - to (30, 0), width to (15, 5): half axes 15 and 5 round (15, 0)";
});
await item(348, "Szkic › Elipsa › W prostokącie (2 narożniki)", async () => {
  const m = await draw(["Rysuj", "Elipsa", "W prostokącie (2 narożniki)"], [[0, 0], [30, 10]]);
  const e = m.find((x) => x.kind === "ellipse");
  check(e && near(Math.max(e.rx, e.ry), 15) && near(Math.min(e.rx, e.ry), 5) && dist(e.center, [15, 5]) < 0.05, `ellipse ${JSON.stringify(e)}`);
  return "corners (0, 0) - the origin - and (30, 10): half axes 15 and 5 round (15, 5)";
});

// Slot ------------------------------------------------------------------------------------------
await item(349, "Szkic › Szczelina › Środek do środka", async () => {
  const m = await draw(["Rysuj", "Szczelina", "Środek do środka"], [[0, 0], [30, 0], [30, 5]]);
  const b = bounds(m);
  check(near(b.x0, -5, 0.1) && near(b.x1, 35, 0.1) && near(b.h, 10, 0.1), `slot ${bstr(b)} (${kinds(m)})`);
  return `round ends' centres (0, 0) and (30, 0), half its width 5: ${bstr(b)} (${kinds(m)})`;
});
await item(350, "Szkic › Szczelina › Całkowita (od końca do końca)", async () => {
  const m = await draw(["Rysuj", "Szczelina", "Całkowita (od końca do końca)"], [[0, 0], [40, 0], [40, 5]]);
  const b = bounds(m);
  check(near(b.x0, 0, 0.1) && near(b.x1, 40, 0.1) && near(b.h, 10, 0.1), `slot ${bstr(b)} (${kinds(m)})`);
  return `ends at (0, 0) and (40, 0), width 10: ${bstr(b)}`;
});
await item(351, "Szkic › Szczelina › Środek", async () => {
  const m = await draw(["Rysuj", "Szczelina", "Środek"], [[0, 0], [15, 0], [15, 5]]);
  const b = bounds(m);
  check(near(b.cx, 0, 0.1) && near(b.cy, 0, 0.1) && near(b.h, 10, 0.1) && b.w > 30, `slot ${bstr(b)} (${kinds(m)})`);
  return `middle (0, 0), a round end's centre (15, 0), width 10: ${bstr(b)}`;
});
await item(352, "Szkic › Punkt", async () => {
  const m = await draw(["Rysuj", "Punkt"], [[10, 5]]);
  const p = m.find((e) => e.kind === "point");
  check(p && dist(p.at, [10, 5]) < 0.05, `point ${JSON.stringify(m)}`);
  return "a point at (10, 5) where clicked";
});

// Polygon ---------------------------------------------------------------------------------------
/** A polygon's variant picked on its card, its sides and radius typed: what it made, as corners. */
async function polygon(kind, values) {
  await menu(P(), "Rysuj", "Wielokąt");
  await sleep(300);
  // (Its variants behind one word of the card, "Wielokąt  Sześciokąt ▾".)
  const w = P().locator("button.sn-choice:visible", { hasText: /Wielokąt/i }).first();
  check(await w.count(), `no Wielokąt word on the card (${await cardText()})`);
  await click(P(), w);
  await sleep(300);
  await click(P(), P().locator("button.sn-word:visible, button.sn-verb:visible", { hasText: new RegExp(`^\\s*${kind}\\s*$`) }).first());
  await sleep(400);
  const steps = [];
  for (const [label, v] of values.filter(([l]) => l === "Boki")) steps.push([label, v]);
  steps.push([0, 0], [6, 2, "hover"]);
  for (const [label, v] of values.filter(([l]) => l !== "Boki")) steps.push([label, v]);
  const m = await draw([], steps, { enter: true });
  const pts = m.flatMap((e) => (e.kind === "line" ? [e.a] : e.kind === "polygon" ? along(e) : []));
  const c = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
  const r = pts.map((p) => dist(p, [0, 0]));
  const side = pts.length > 1 ? dist(pts[0], pts[1]) : 0;
  return { m, n: pts.length, r: Math.max(...r), rmin: Math.min(...r), side, c };
}
for (const [nr, kind, n] of [[353, "Trójkąt", 3], [354, "Kwadrat", 4], [355, "Pięciokąt", 5], [356, "Sześciokąt", 6], [357, "Ośmiokąt", 8]])
  await item(nr, `Szkic › Wielokąt › ${kind} – promień`, async () => {
    const g = await polygon(kind, [["Promień", 10]]);
    check(g.n === n && near(g.r, 10, 0.05) && near(g.rmin, 10, 0.05), `${g.n} corners, radius ${g.r}..${g.rmin} (${kinds(g.m)})`);
    return `Promień 10: ${g.n} corners, all 10 mm from the centre (${kinds(g.m)})`;
  });
await item(358, "Szkic › Wielokąt › Wpisany – boki i promień", async () => {
  const g = await polygon("Wpisany", [["Boki", 7], ["Promień", 10]]);
  check(g.n === 7 && near(g.r, 10, 0.05), `${g.n} corners, radius ${g.r}`);
  return `Boki 7, Promień 10: 7 corners on a circle of radius ${r2(g.r)}`;
});
await item(359, "Szkic › Wielokąt › Opisany – boki i odległość do boku", async () => {
  const g = await polygon("Opisany", [["Boki", 6], ["Do boku", 10]]);
  const want = 10 / Math.cos(Math.PI / 6);
  check(g.n === 6 && near(g.r, want, 0.05), `${g.n} corners, radius ${g.r} (want ${want})`);
  return `Boki 6, Do boku 10: corners ${r2(g.r)} mm out (10 / cos 30°), sides 10 mm from the centre`;
});
await item(360, "Szkic › Wielokąt › Krawędź – boki i długość boku", async () => {
  const g = await polygon("Krawędź", [["Boki", 5], ["Bok", 10]]);
  check(g.n === 5 && near(g.side, 10, 0.05), `${g.n} corners, side ${g.side}`);
  return `Boki 5, Bok 10: each side ${r2(g.side)} mm`;
});
await item(361, "Szkic › Wielokąt – boki poza zakresem", async () => {
  const lo = await polygon("Wpisany", [["Boki", 2], ["Promień", 10]]);
  await noTool();
  const hi = await polygon("Wpisany", [["Boki", 80], ["Promień", 10]]);
  check(lo.n === 3 && hi.n === 64, `2 → ${lo.n}, 80 → ${hi.n}`);
  return `Boki 2 → ${lo.n} sides, 80 → ${hi.n} (kept between 3 and 64)`;
});

// Text ------------------------------------------------------------------------------------------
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
/** Text: the tool, a click at (x, y), the words typed, the card set (`set`), Done - what it made (its curves). */
async function text(str, x, y, set) {
  const e0 = await ents();
  await menu(P(), "Rysuj", "Tekst");
  await sleep(300);
  await at(x, y, 500);
  await P().keyboard.type(str);
  await sleep(300);
  if (set) await set();
  const en = await english();
  // (Finished already by an Enter in its window, or by the tick now.)
  if ((await P().evaluate(() => window.sg.app.tool?.kind)) === "text" && (await P().locator("button.sn-done:visible").count())) await click(P(), P().locator("button.sn-done:visible").first());
  await sleep(800);
  const m = made(e0, await ents());
  check(!en, `English: ${en}`);
  check(m.length, `no text made (card: ${await cardText()})`);
  return m;
}
await item(362, "Szkic › Tekst – Wyrównaj (Lewo, Środek, Prawo)", async () => {
  const opts = await (async () => {
    await menu(P(), "Rysuj", "Tekst");
    await at(0, 0, 500);
    const o = await optionsOf("Wyrównaj");
    await P().keyboard.press("Escape");
    await noTool();
    return o;
  })();
  const out = {};
  for (const [i, a] of ["Lewo", "Środek", "Prawo"].entries()) {
    const m = await text("AB", 0, i * 15, () => choice("Wyrównaj", a));
    out[a] = bounds(m);
    await noTool();
  }
  check(JSON.stringify(opts) === JSON.stringify(["Lewo", "Środek", "Prawo"]), `options ${opts}`);
  check(out.Lewo.x0 > -0.2 && out.Lewo.x0 < 1, `Lewo starts at ${out.Lewo.x0}`);
  check(Math.abs(out["Środek"].cx) < 0.5, `Środek centred at ${out["Środek"].cx}`);
  check(out.Prawo.x1 < 0.2 && out.Prawo.x1 > -1, `Prawo ends at ${out.Prawo.x1}`);
  return `"AB" at x = 0: Lewo from ${r2(out.Lewo.x0)} to ${r2(out.Lewo.x1)}; Środek ${r2(out["Środek"].x0)}..${r2(out["Środek"].x1)}; Prawo ${r2(out.Prawo.x0)}..${r2(out.Prawo.x1)} mm`;
});
await item(363, "Szkic › Tekst – Rozmiar", async () => {
  const a = bounds(await text("AB", 0, 0, () => val("Rozmiar", 5)));
  await noTool();
  const b = bounds(await text("AB", 0, 20, () => val("Rozmiar", 10)));
  check(near(b.h / a.h, 2, 0.05) && near(b.w / a.w, 2, 0.05), `5 mm: ${bstr(a)}; 10 mm: ${bstr(b)}`);
  return `Rozmiar 5: ${r2(a.w)} × ${r2(a.h)} mm; Rozmiar 10: ${r2(b.w)} × ${r2(b.h)} mm (twice)`;
});
await item(364, "Szkic › Tekst – Czcionka (każda)", async () => {
  await menu(P(), "Rysuj", "Tekst");
  await at(0, 0, 500);
  const fonts = await optionsOf("Czcionka");
  await P().keyboard.press("Escape");
  await noTool();
  check(fonts.length >= 5, `fonts: ${fonts}`);
  const out = [];
  for (const [i, f] of fonts.entries()) {
    const m = await text("Ag", -30 + (i % 3) * 22, -12 + Math.floor(i / 3) * 14, () => choice("Czcionka", f));
    out.push({ f, w: r2(bounds(m).w), n: m.length });
    await noTool();
  }
  check(new Set(out.map((o) => `${o.w}/${o.n}`)).size >= fonts.length - 1, `fonts alike: ${JSON.stringify(out)}`);
  return `"Ag" in each: ${out.map((o) => `${o.f} ${o.w} mm wide (${o.n} curves)`).join("; ")}`;
});
await item(365, "Szkic › Tekst – Odstęp liter", async () => {
  const a = bounds(await text("ABC", 0, 0));
  await noTool();
  const b = bounds(await text("ABC", 0, 15, () => val("Odstęp liter", 2)));
  check(near(b.w - a.w, 4, 0.1), `0 mm: ${r2(a.w)}; 2 mm: ${r2(b.w)}`);
  return `"ABC": ${r2(a.w)} mm wide; Odstęp liter 2: ${r2(b.w)} mm (two gaps, 4 mm more)`;
});
await item(366, "Szkic › Tekst – Wzdłuż krzywej (Na krzywej, Pod krzywą, odstęp, przesunięcie, Znów prosto)", async () => {
  await draw(["Rysuj", "Łuk", "3 punkty"], [[-20, 0], [20, 0], [0, 20]]);
  await noTool();
  const along1 = async (set) =>
    // (Tapped high on the view: the text's window opens below the tap, and lower down it runs over the bottom line.)
    text("ABCD", -10, 38, async () => {
      await click(P(), P().locator("button.sn-button:visible", { hasText: /Wzdłuż krzywej/ }).first());
      await sleep(400);
      // (On the arc, left of where the text's window opens.)
      await at(-14.1421356, 14.1421356, 700);
      // (The window with the curve's rows stays above the bottom bar: its words readable.)
      const [pb, st] = await P().evaluate(() => [document.getElementById("panel").getBoundingClientRect().bottom, document.getElementById("sentence").getBoundingClientRect().top]);
      check(pb <= st + 1, `window top ${Math.round(await P().evaluate(() => document.getElementById("panel").getBoundingClientRect().top))}, bottom ${Math.round(pb)} vs bottom bar's top ${Math.round(st)}`);
      if (set) await set();
    });
  // (Where the letters lie about the arc's centre (0, 0): how far out on average, and round to what angle.)
  const about = (m) => {
    const p = m.flatMap(along);
    return { rad: p.reduce((t, q) => t + len(q), 0) / p.length, ang: (p.reduce((t, q) => t + Math.atan2(q[1], q[0]), 0) / p.length) * (180 / Math.PI) };
  };
  const again = async (set) => {
    const m = await along1(set);
    await noTool();
    await P().keyboard.press("Control+z");
    await sleep(700);
    return m;
  };
  const on = about(await again());
  const under = about(await again(() => choice("Strona krzywej", "Pod krzywą")));
  // (The side is kept for the next text: set back on the curve for these.)
  const gap = about(await again(async () => (await choice("Strona krzywej", "Na krzywej"), await val("Odstęp od krzywej", 3))));
  // (The gap is kept too: moved along with it still 3 mm off - set against that.)
  const moved = about(await again(async () => (await choice("Strona krzywej", "Na krzywej"), await val("Przesunięcie wzdłuż", 8))));
  const straight = bounds(await along1(async () => {
    await click(P(), P().locator("button.sn-button:visible", { hasText: /Znów prosto/ }).first());
    await sleep(400);
  }));
  // (On the arc of radius 20 the letters stand outside it; under it, inside; 3 mm off it, 3 mm further out; moved
  // 8 mm along it, round by about 8 / 20 rad; straight again: on a line at the tap, y = 38.)
  check(on.rad > 20 && on.rad < 25, `on the curve: ${JSON.stringify(on)}`);
  check(under.rad < 20 && under.rad < on.rad - 2, `under: ${JSON.stringify(under)}`);
  check(near(gap.rad - on.rad, 3, 0.6), `gap 3: ${JSON.stringify(gap)} vs ${JSON.stringify(on)}`);
  check(Math.abs(moved.ang - gap.ang) > 15 && near(moved.rad, gap.rad, 0.6), `moved 8: ${JSON.stringify(moved)} vs ${JSON.stringify(gap)}`);
  check(near(straight.y0, 38, 2.5) && straight.h < 6, `straight again: ${bstr(straight)}`);
  const f = (o) => `${r2(o.rad)} mm out at ${r2(o.ang)}°`;
  return `"ABCD" on an arc of radius 20 (centre 0, 0): Na krzywej ${f(on)}; Pod krzywą ${f(under)}; Odstęp od krzywej 3: ${f(gap)}; Przesunięcie wzdłuż 8 (3 mm off): ${f(moved)}; Znów prosto: ${bstr(straight)}`;
});
await item(367, "Szkic › Tekst – Importuj czcionkę…", async () => {
  await menu(P(), "Rysuj", "Tekst");
  await at(0, 0, 500);
  await P().keyboard.type("Ag");
  const before = await optionsOf("Czcionka");
  const asked = P().waitForEvent("filechooser", { timeout: 5000 });
  await click(P(), P().locator("button.sn-button:visible", { hasText: /Importuj czcionkę/ }).first());
  const fc = await asked;
  // (A font of this computer's own, read by the app in the page: nothing goes anywhere. Whichever this machine has -
  // the test only knew the Windows path, as recheck-1-22 already does.)
  const { existsSync } = await import("node:fs");
  const font = ["C:/Windows/Fonts/arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/System/Library/Fonts/Supplemental/Arial.ttf"].find((f) => existsSync(f));
  check(!!font, "no font file on this machine to import");
  await fc.setFiles(font);
  await sleep(1500);
  const after = await optionsOf("Czcionka");
  const added = after.filter((f) => !before.includes(f));
  check(added.length === 1, `fonts before ${before}, after ${after}`);
  await choice("Czcionka", added[0]);
  const en = await english();
  const e0 = await ents();
  await click(P(), P().locator("button.sn-done:visible").first());
  await sleep(800);
  const m = made(e0, await ents());
  check(!en, `English: ${en}`);
  check(m.length, "no text in the imported font");
  return `asks for a font file (.ttf/.otf/.woff); a font given: "${added[0]}" in the list, "Ag" made in it (${m.length} curves, ${r2(bounds(m).w)} mm wide)`;
});

// Spiral ----------------------------------------------------------------------------------------
/** Spiral's window: its fields typed (by their labels), its checkboxes, OK - the curve it made. */
async function spiral(fields = {}, checks = []) {
  const e0 = await ents();
  await menu(P(), "Rysuj", "Spirala");
  await sleep(500);
  check(await P().locator(".dialog:visible").count(), "no window");
  for (const [label, v] of Object.entries(fields)) {
    const f = P().locator(".dialog:visible label", { hasText: label }).locator('[role="textbox"], input:not([type="checkbox"])').first();
    await click(P(), f);
    await P().keyboard.press("Control+a");
    await P().keyboard.type(String(v));
  }
  for (const label of checks) await click(P(), P().locator(".dialog:visible label", { hasText: label }).locator('input[type="checkbox"]').first());
  const en = await english();
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*OK/ }).first());
  await sleep(900);
  const toast = await P().evaluate(() => document.querySelector("#toast")?.innerText ?? "");
  check(!en, `English: ${en}`);
  return { m: made(e0, await ents()), toast };
}
await item(368, "Szkic › Spirala – środek, promień, odstęp, zwoje, kąt", async () => {
  const a = await spiral();
  const s = a.m.find((e) => e.kind === "spline");
  check(s, "no spiral as it comes");
  const ba = bounds([s]);
  const reach = (sp, c) => ({ from: dist(sp.points[0], c), to: dist(sp.points.at(-1), c), most: Math.max(...sp.points.map((q) => dist(q, c))) });
  // (As it comes: from 5 mm out, 3 mm between turns, 4 turns: out to 17 mm from the centre.)
  const ra = reach(s, [0, 0]);
  check(near(ra.from, 5, 0.05) && near(ra.to, 17, 0.05) && near(ra.most, 17, 0.05), `as it comes ${JSON.stringify(ra)}`);
  await P().keyboard.press("Control+z");
  await sleep(600);
  const b = await spiral({ "Środek X": 10, "Środek Y": -5, "Promień początkowy": 2, "Odstęp między zwojami": 4, "Liczba zwojów": 2, "Kąt początkowy": 90 });
  const s2 = b.m.find((e) => e.kind === "spline");
  check(s2, "no spiral with the values typed");
  const bb = bounds([s2]);
  const p0 = s2.points[0];
  const rb = reach(s2, [10, -5]);
  // (From 2 mm out, 4 mm a turn, 2 turns: out to 10 mm from (10, -5); starting straight up from it, at 90°.)
  check(near(rb.from, 2, 0.05) && near(rb.to, 10, 0.05) && near(rb.most, 10, 0.05), `typed ${JSON.stringify(rb)}`);
  check(dist(p0, [10, -3]) < 0.1, `starts at ${p0}, want (10, -3) (90°, 2 mm out)`);
  return `as it comes (5 mm, 3 mm a turn, 4 turns): 5 → 17 mm from (0, 0), ${bstr(ba)}; centre (10, -5), 2 mm, 4 mm a turn, 2 turns, 90°: 2 → 10 mm from (10, -5), starting at (${r2(p0[0])}, ${r2(p0[1])})`;
});
await item(369, "Szkic › Spirala – zgodnie z ruchem wskazówek, poszerzająca się", async () => {
  const turn = (s) => Math.sign((s.points[1][0] - s.points[0][0]) * (s.points[0][1]) - (s.points[1][1] - s.points[0][1]) * s.points[0][0]);
  const a = (await spiral({ "Liczba zwojów": 2 })).m.find((e) => e.kind === "spline");
  await P().keyboard.press("Control+z");
  await sleep(600);
  const cw = (await spiral({ "Liczba zwojów": 2 }, ["Zgodnie z ruchem"])).m.find((e) => e.kind === "spline");
  await P().keyboard.press("Control+z");
  await sleep(600);
  const wide = (await spiral({ "Liczba zwojów": 2, "Odstęp między zwojami": 2 }, ["Rozszerzająca się"])).m.find((e) => e.kind === "spline");
  check(a && cw && turn(a) !== turn(cw), `turning the same way: ${a && turn(a)} / ${cw && turn(cw)}`);
  check(wide, "no widening spiral");
  // (Widening, the gap a factor: 5 mm, twice each turn - 10, then 20 mm from the centre at its end.)
  const rw = Math.max(...wide.points.map((q) => len(q)));
  const half = wide.points[Math.floor(wide.points.length / 2)];
  check(near(len(wide.points.at(-1)), 20, 0.2) && near(rw, 20, 0.2) && near(len(half), 10, 0.6), `widening: ends ${len(wide.points.at(-1))}, half way ${len(half)}`);
  return `anticlockwise as it comes, Zgodnie z ruchem the other way; Rozszerzająca się (factor 2, 2 turns from 5 mm): 10 mm out after one turn, 20 mm at its end`;
});
await item(370, "Szkic › Spirala – złe wartości", async () => {
  const a = await spiral({ "Liczba zwojów": 0 });
  check(!a.m.length && /zwoj/i.test(a.toast), `0 turns: ${a.m.length} made, "${a.toast}"`);
  const b = await spiral({ "Promień początkowy": "abc" });
  check(!b.m.length && b.toast, `"abc": ${b.m.length} made, "${b.toast}"`);
  return `0 turns: nothing, "${a.toast.trim()}"; start radius "abc": nothing, "${b.toast.trim()}"`;
});

// Points from a List ----------------------------------------------------------------------------
const CSV = join(mkdtempSync(join(tmpdir(), "sg-points-")), "points.csv");
writeFile(CSV, "X;Y\n0;0\n10;5\n20;0\n30;5\n");
/** Points from a List: its window (as what, closed, the clipboard), the list given - what it made. */
async function pointsList(as, closed, clip) {
  const e0 = await ents();
  await menu(P(), "Rysuj", "Punkty z listy");
  await sleep(500);
  check(await P().locator(".dialog:visible").count(), "no window");
  // (Changed 21.12, approved: "Jako" is a row of buttons - Krzywa / Linie / Punkty - not a box to type the word in.
  // The test typed "curve", "linie"…; now it presses the button.)
  const word = { curve: "Krzywa", lines: "Linie", points: "Punkty" }[as];
  await click(P(), P().locator(".dialog:visible .dialog-field", { hasText: /Jako/ }).locator(".choice button", { hasText: new RegExp(`^\\s*${word}\\s*$`) }).first());
  if (closed) await click(P(), P().locator(".dialog:visible label", { hasText: /Zamknięta/ }).locator('input[type="checkbox"]').first());
  if (clip) await click(P(), P().locator(".dialog:visible label", { hasText: /Ze schowka/ }).locator('input[type="checkbox"]').first());
  const en = await english();
  const asked = clip ? null : P().waitForEvent("filechooser", { timeout: 5000 });
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*OK/ }).first());
  if (asked) await (await asked).setFiles(CSV);
  await sleep(1000);
  check(!en, `English: ${en}`);
  return made(e0, await ents());
}
await item(371, "Szkic › Punkty z listy – krzywa, linie, punkty, zamknięta (z pliku)", async () => {
  const out = [];
  for (const [as, closed, want] of [["curve", false, "spline"], ["curve", true, "spline"], ["lines", false, "polyline"], ["lines", true, "polyline"], ["points", false, "point"]]) {
    const m = await pointsList(as, closed, false);
    const k = kinds(m);
    const ok = m.length && m.every((e) => e.kind === want) && (want !== "point" ? m[0].points.length === 4 && !!m[0].closed === closed : m.length === 4);
    out.push({ as, closed, k, ok });
    await P().keyboard.press("Control+z");
    await sleep(600);
  }
  const bad = out.filter((o) => !o.ok);
  check(!bad.length, `not as asked: ${JSON.stringify(bad)}`);
  return `a CSV of 4 points (X;Y, a heading line): ${out.map((o) => `${o.as}${o.closed ? " zamknięta" : ""} → ${o.k}`).join("; ")}`;
}, { perms: true });
await item(372, "Szkic › Punkty z listy – ze schowka", async () => {
  await P().context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await P().evaluate(() => navigator.clipboard.writeText("0,0\n5,10\n10,0"));
  const m = await pointsList("curve", false, true);
  const s = m.find((e) => e.kind === "spline");
  check(s && s.points.length === 3 && dist(s.points[1], [5, 10]) < 0.01, `made ${JSON.stringify(m)}`);
  return "3 points copied (0,0 / 5,10 / 10,0), Ze schowka: a curve through them";
});

// Project ---------------------------------------------------------------------------------------
await item(373, "Szkic › Projekt › Rzutuj krawędzie", async () => {
  await menu(P(), "Rysuj", "Projekt", "Rzutuj krawędzie");
  await sleep(400);
  const e0 = await ents();
  await at(0, 10, 700);
  await at(10, 0, 700);
  const en = await english();
  await noTool();
  const m = made(e0, await ents());
  check(!en, `English: ${en}`);
  check(m.length >= 2 && m.every((e) => e.kind === "line"), `made ${kinds(m)}`);
  const b = bounds(m);
  check(near(b.x1, 10, 0.05) && near(b.y1, 10, 0.05), `not the box's edges: ${bstr(b)}`);
  return `the box's edges at y = 10 and x = 10 tapped: ${kinds(m)}, ${bstr(b)}`;
}, { box: true });
await item(374, "Szkic › Projekt › Sylwetka", async () => {
  await menu(P(), "Rysuj", "Projekt", "Sylwetka");
  await sleep(400);
  const e0 = await ents();
  await at(3, 3, 1200);
  const en = await english();
  await noTool();
  const m = made(e0, await ents());
  check(!en, `English: ${en}`);
  const b = m.length ? bounds(m) : null;
  check(b && near(b.w, 20, 0.05) && near(b.h, 20, 0.05), `outline ${b ? bstr(b) : "none"} (${kinds(m)})`);
  return `the box tapped: its outline seen from above, ${kinds(m)}, ${bstr(b)}`;
}, { box: true });

// Dimension -------------------------------------------------------------------------------------
await item(375, "Szkic › Wymiar – linia (długość wpisana)", async () => {
  await draw(["Rysuj", "Linia"], [[0, 0], [20, 0]]);
  await noTool();
  await menu(P(), "Rysuj", "Wymiar");
  await sleep(400);
  await at(10, 0, 500);
  await at(10, 6, 600);
  await P().keyboard.type("25");
  await P().keyboard.press("Enter");
  await sleep(800);
  const en = await english();
  await noTool();
  const l = (await ents()).find((e) => e.kind === "line");
  const cons = await P().evaluate(() => (window.sg.app.tool?.constraints ?? []).filter((c) => c.type === "dim").length);
  check(!en, `English: ${en}`);
  check(l && near(dist(l.a, l.b), 25, 0.01) && cons >= 1, `line ${JSON.stringify(l)}, sizes ${cons}`);
  return "a 20 mm line tapped, the size placed, 25 typed: the line 25 mm long, held by its size";
});
await item(376, "Szkic › Wymiar – okrąg (średnica wpisana)", async () => {
  await draw(["Rysuj", "Okrąg", "Środek"], [[0, 0], [10, 0]]);
  await noTool();
  await menu(P(), "Rysuj", "Wymiar");
  await sleep(400);
  await at(0, 10, 500);
  await at(14, 14, 600);
  await P().keyboard.type("30");
  await P().keyboard.press("Enter");
  await sleep(800);
  await noTool();
  const c = (await ents()).find((e) => e.kind === "circle");
  check(c && (near(c.radius, 15, 0.01) || near(c.radius, 30, 0.01)), `circle ${JSON.stringify(c)}`);
  return `a circle tapped, the size placed, 30 typed: radius ${r2(c.radius)} mm (${near(c.radius, 15, 0.01) ? "the diameter" : "the radius"} is what is typed)`;
});
await item(377, "Szkic › Wymiaruj automatycznie › Zwymiaruj wszystko", async () => {
  await draw(["Rysuj", "Prostokąt", "Przekątna"], [[0, 0], [30, 20]]);
  await noTool();
  const c0 = await P().evaluate(() => (window.sg.app.tool?.constraints ?? []).filter((c) => c.type === "dim").length);
  await menu(P(), "Rysuj", "Wymiaruj automatycznie", "Zwymiaruj wszystko");
  await sleep(1000);
  const en = await english();
  const c1 = await P().evaluate(() => (window.sg.app.tool?.constraints ?? []).filter((c) => c.type === "dim").length);
  check(!en, `English: ${en}`);
  check(c1 > c0, `sizes ${c0} → ${c1}`);
  return `a rectangle: sizes ${c0} → ${c1}`;
});
await item(378, "Szkic › Wymiaruj automatycznie › Pokaż wymiary", async () => {
  await draw(["Rysuj", "Prostokąt", "Przekątna"], [[0, 0], [30, 20]]);
  await noTool();
  // (The grey sizes nothing holds yet, on the drawing; and the setting kept.)
  const shown = () => P().evaluate(() => [...document.querySelectorAll(".auto-size")].filter((e) => e.getClientRects().length).map((e) => e.textContent.trim()));
  const kept = () => P().evaluate(() => JSON.parse(localStorage.getItem("supergeometry.settings.v1") ?? "{}").autoSizesSketch ?? false);
  const s0 = await shown();
  await menu(P(), "Rysuj", "Wymiaruj automatycznie", "Pokaż wymiary");
  await sleep(900);
  const s1 = await shown();
  const k1 = await kept();
  const en = await english();
  await menu(P(), "Rysuj", "Wymiaruj automatycznie", "Pokaż wymiary");
  await sleep(900);
  const s2 = await shown();
  check(!en, `English: ${en}`);
  check(!s0.length && s1.length >= 2 && !s2.length && k1, `grey sizes ${s0.length} → ${s1.length} → ${s2.length}, kept ${k1}`);
  return `a 30 × 20 rectangle: grey sizes 0 → ${s1.length} (${s1.join(", ")}) → 0 again; the setting kept`;
});

// ------------------------------------------------------------------------------------------------ the end
const failed = t.finish([]);
writeFileSync(join(SHOTS, ONLY.length ? `sketch-07-only-${ONLY.join("-")}-results.json` : "sketch-07-results.json"), JSON.stringify({ results, blocked: [...new Set(blocked)] }, null, 1));
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
