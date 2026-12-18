/**
 * Second round of tests, batch 10 (TESTY-2.md, items 447-): 2D design's drawing commands in depth - each option of
 * their questions (Circle: radius, Diameter, 2P, 3P, touching two objects; Arc: 3 points, Centre, Angle, from an end;
 * Rectangle: Fillet, Chamfer, Rotation, from the centre, by 3 points; Polygon; Spline: Close, Undo; Construction line:
 * Horizontal, Vertical, Angle, through points; Revision cloud: each kind; Text: Justify, Height, Rotate; Hatch: each
 * pattern, its Scale and Angle, Objects; Block and Insert: Scale, Rotate; Donut, Slot, Spiral, Equation, Conic,
 * Points from a List). Each on a fresh page, in 2D design: the command from the ribbon (or typed, as its name on the
 * command line), its options picked by their buttons on the question line, points clicked on the drawing and values
 * typed, as a person draws; what is drawn read off the drawing on the page (its SVG), and the question line Polish.
 *
 *   node tests/browser/2d-10.real.mjs          (SG_ONLY=447,450 runs those alone)
 */
import { writeFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { open, start2D, suite, click, sleep, check, SHOTS, d2, cmd, clickW, hoverW, dragW } from "./lib.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("2d-10");
const results = [];

// ------------------------------------------------------------------------------------------------ Polish
const NAMES = /\b[23]P\b|\bTTR\b|\bAnsi3[127]\b|\bEsc\b|\bEnter\b|\bTab\b|\bmm\b|\bx\(t\)|\by\(t\)|\bRho\b|\b[A-Z]{1,3}\b(?=\s|$)|\d+(\.\d+)?/g;
const EN_WORDS =
  "the|and|with|from|of|its|it|is|or|point|points|centre|center|radius|diameter|angle|start|end|first|second|third|corner|fillet|chamfer|rotation|sides|close|undo|horizontal|vertical|through|done|pick|object|objects|polygonal|freehand|circle|arc|length|inverted|yes|no|justify|height|rotate|left|right|text|pattern|scale|solid|cross|dots|brick|honey|earth|steel|select|block|name|insertion|inside|outside|width|middle|gap|turns|corner|ends|head|polyline|spline|tap|click|type|enter";
const EN = new RegExp(`(?<!\\p{L})(${EN_WORDS})(?!\\p{L})`, "iu");
/** English in the question line, its buttons and the messages under it. */
async function english() {
  const text = await P().evaluate(() =>
    [...document.querySelectorAll(".d2-ask, .d2-msg, .d2-dyn, .dialog")]
      .filter((e) => e.getClientRects().length)
      .map((e) => e.innerText)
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
async function desk() {
  if (D) await D.browser.close();
  D = await open({ url: "about:blank", init: () => { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } });
  await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => (blocked.push(r.request().url()), r.abort()));
  await D.page.goto((await import("./lib.mjs")).URL, { waitUntil: "load" });
  await D.page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
  await start2D(D.page);
  t.use(D.page);
}
const P = () => D.page;
const S = () => d2(P());

/** A command started: its ribbon button (any tab), else its name typed on the command line. */
async function run(name) {
  const btn = `.d2-rbtn[data-name="${name}"]`;
  let found = (await P().locator(btn).count()) > 0;
  if (!found) {
    const tabs = P().locator(".d2-rtab:not(.d2-rtab-edit)");
    for (let i = 0; i < (await tabs.count()) && !found; i++) {
      await click(P(), tabs.nth(i));
      await sleep(120);
      found = (await P().locator(btn).count()) > 0;
    }
  }
  if (found && (await P().locator(`${btn}:visible`).count())) await click(P(), P().locator(`${btn}:visible`).first(), { fx: 0.3 });
  else await cmd(P(), name);
  await sleep(300);
  // (A ribbon button that opens its group's list rather than the command: the name typed instead.)
  if (!(await S()).asking) {
    await P().keyboard.press("Escape");
    await sleep(150);
    await cmd(P(), name);
    await sleep(300);
  }
  if (process.env.SG_DEBUG) console.log("run", name, found, JSON.stringify((await S()).ask));
  return found;
}
/** An option of the question asked now, by its button. */
async function opt(name) {
  const b = P().locator(".d2-ask button:visible", { hasText: new RegExp(`^\\s*${name}`) }).first();
  check(await b.count(), `no "${name}" on the question line (${(await S()).ask} ${(await S()).askButtons.join(", ")})`);
  await click(P(), b);
  await sleep(300);
}
/** Typed and Enter (the value the question asks for). */
async function type(v) {
  await P().keyboard.type(String(v), { delay: 15 });
  await P().keyboard.press("Enter");
  await sleep(350);
}
const enter = async () => (await P().keyboard.press("Enter"), await sleep(400));
/**
 * A point clicked on the drawing. Not caught on anything, with a point before it, the click is only tentative: the
 * size boxes open by it (Długość, Kąt) to make it exact - Enter takes it as clicked, as a person does.
 */
const pt = async (x, y) => {
  await clickW(P(), x, y);
  await sleep(250);
};
/** The last point of a shape: clicked, and - left tentative - taken with Enter. (A next click takes the one before.) */
const ptEnd = async (x, y) => {
  await pt(x, y);
  if (/d2-dyn/.test((await S()).focus)) {
    await P().keyboard.press("Enter");
    await sleep(300);
  }
};
/** Esc until nothing is at work. */
const esc = async () => {
  for (let i = 0; i < 3; i++) {
    await P().keyboard.press("Escape");
    await sleep(120);
  }
};
const ents = async () => (await S()).ents;
const made = (a, b) => b.filter((e) => !a.some((x) => x.id === e.id));
const nums = (s) => (s.match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []).map(Number);
/** The points of a path (M/L/A ends; arcs' own sizes left out). */
function pathPts(d) {
  const out = [];
  for (const m of d.matchAll(/([MLA])([^MLAZz]*)/g)) {
    const n = nums(m[2]);
    if (m[1] === "A") for (let i = 0; i + 6 < n.length + 1; i += 7) out.push([n[i + 5], n[i + 6]]);
    else for (let i = 0; i + 1 < n.length; i += 2) out.push([n[i], n[i + 1]]);
  }
  return out;
}
const arcsIn = (d) => [...d.matchAll(/A\s*([-\d.e]+)[ ,]+([-\d.e]+)/g)].map((m) => Number(m[1]));
const near = (a, b, tol = 0.05) => Math.abs(a - b) <= tol;
const r2 = (v) => Math.round(v * 100) / 100;
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
/** The drawn objects' own box on the drawing (the SVG's getBBox: arcs' bulges and strokes' paths counted). */
async function box(list) {
  const b = await P().evaluate((ids) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const id of ids) {
      const n = document.querySelector(`svg.d2-svg g[data-id="${id}"]`);
      if (!n) continue;
      const r = n.getBBox();
      x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.width); y1 = Math.max(y1, r.y + r.height);
    }
    return Number.isFinite(x0) ? { x0, y0, x1, y1 } : null;
  }, list.map((e) => e.id));
  return b ? { ...b, w: b.x1 - b.x0, h: b.y1 - b.y0, cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2 } : null;
}
/** A point typed on the command line (x,y), as a person types one. */
const typePt = (xy) => cmd(P(), xy);
function bounds(list) {
  const p = list.flatMap((e) => (e.tag === "circle" ? [[+e.cx - +e.r, +e.cy - +e.r], [+e.cx + +e.r, +e.cy + +e.r]] : pathPts(e.d)));
  if (!p.length) return null;
  const x0 = Math.min(...p.map((q) => q[0])), x1 = Math.max(...p.map((q) => q[0]));
  const y0 = Math.min(...p.map((q) => q[1])), y1 = Math.max(...p.map((q) => q[1]));
  return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}
const bstr = (b) => (b ? `${r2(b.w)} × ${r2(b.h)} at (${r2(b.cx)}, ${r2(b.cy)})` : "-");
const what = (list) => list.map((e) => (e.tag === "circle" ? `circle r ${r2(+e.r)} at (${r2(+e.cx)}, ${r2(+e.cy)})` : e.tag === "text" ? `text "${e.text}"` : `${e.tag}${e.d ? ` (${pathPts(e.d).length} points${arcsIn(e.d).length ? `, ${arcsIn(e.d).length} arcs` : ""})` : ""}`)).join("; ");

// ------------------------------------------------------------------------------------------------ the items
async function item(nr, name, fn) {
  if (ONLY.length && !ONLY.includes(nr)) return;
  let note = "";
  const ok = await t.step(`${nr}`, name, async () => {
    await desk();
    const errs0 = D.errors.length;
    try {
      note = (await fn()) ?? "";
    } catch (e) {
      await P().screenshot({ path: join(SHOTS, `2d10-fail-${nr}.png`) }).catch(() => {});
      throw e;
    }
    const errs = D.errors.slice(errs0).filter((e) => !/net::ERR_FAILED/.test(e));
    check(!errs.length, `page errors: ${errs.join("; ").slice(0, 300)}`);
    return note;
  });
  results.push({ nr, name, ok, note });
}
/** A command run through: `steps` (functions), then Esc; what it drew, and English on the way checked. */
async function drawn(name, steps) {
  const e0 = await ents();
  await run(name);
  let en = await english();
  for (const s of steps) {
    await s();
    en ||= await english();
    if (process.env.SG_DEBUG) console.log("  step", JSON.stringify((await S()).ask), (await S()).focus, (await ents()).length);
  }
  await esc();
  const m = made(e0, await ents());
  check(!en, `English: ${en}`);
  check(m.length, `nothing drawn (${(await S()).ask})`);
  return m;
}
const circleOf = (m) => m.find((e) => e.tag === "circle");

// Circle ----------------------------------------------------------------------------------------
await item(447, "2D › Okrąg – środek i promień", async () => {
  const c = circleOf(await drawn("CIRCLE", [() => pt(0, 0), () => type(25)]));
  check(c && near(+c.r, 25) && near(+c.cx, 0) && near(+c.cy, 0), `circle ${JSON.stringify(c)}`);
  return "centre clicked at (0, 0), 25 typed: a circle of radius 25";
});
await item(448, "2D › Okrąg – Średnica", async () => {
  const c = circleOf(await drawn("CIRCLE", [() => pt(0, 0), () => opt("Średnica"), () => type(30)]));
  check(c && near(+c.r, 15), `circle ${JSON.stringify(c)}`);
  return "centre, Średnica, 30: radius 15";
});
await item(449, "2D › Okrąg – 2P", async () => {
  const c = circleOf(await drawn("CIRCLE", [() => opt("2P"), () => pt(0, 0), () => ptEnd(20, 0)]));
  check(c && near(+c.r, 10, 0.3) && near(+c.cx, 10, 0.3) && near(+c.cy, 0, 0.3), `circle ${JSON.stringify(c)}`);
  return `2P, (0, 0) and (20, 0): radius ${r2(+c.r)} round (${r2(+c.cx)}, ${r2(+c.cy)})`;
});
await item(450, "2D › Okrąg – 3P", async () => {
  const c = circleOf(await drawn("CIRCLE", [() => opt("3P"), () => pt(0, 0), () => pt(20, 0), () => ptEnd(10, 10)]));
  check(c && near(+c.r, 10, 0.3) && near(+c.cx, 10, 0.3) && near(+c.cy, 0, 0.3), `circle ${JSON.stringify(c)}`);
  return `3P through (0, 0), (20, 0), (10, 10): radius ${r2(+c.r)} round (${r2(+c.cx)}, ${r2(+c.cy)})`;
});
await item(451, "2D › Okrąg – styczny do dwóch obiektów i promień (TTR)", async () => {
  await drawn("LINE", [() => pt(-20, 0), () => ptEnd(20, 0), enter]);
  await drawn("LINE", [() => pt(0, -20), () => ptEnd(0, 20), enter]);
  const c = circleOf(await drawn("CIRCLETTR", [() => pt(10, 0), () => pt(0, 10), () => type(5)]));
  check(c && near(+c.r, 5, 0.05) && near(Math.abs(+c.cx), 5, 0.05) && near(Math.abs(+c.cy), 5, 0.05), `circle ${JSON.stringify(c)}`);
  return `touching the lines y = 0 and x = 0, radius 5: round (${r2(+c.cx)}, ${r2(+c.cy)})`;
});

// Arc -------------------------------------------------------------------------------------------
await item(452, "2D › Łuk – 3 punkty", async () => {
  const m = await drawn("ARC", [() => pt(0, 0), () => pt(10, 10), () => ptEnd(20, 0)]);
  const p = m[0] ? pathPts(m[0].d) : [];
  const r = m[0] ? arcsIn(m[0].d)[0] : NaN;
  check(m.length === 1 && near(r, 10, 0.3) && p.some((q) => dist(q, [0, 0]) < 0.3) && p.some((q) => dist(q, [20, 0]) < 0.3), `arc ${m[0]?.d}`);
  return `start (0, 0), through (10, 10), end (20, 0): an arc of radius ${r2(r)} between them`;
});
await item(453, "2D › Łuk – Środek", async () => {
  const m = await drawn("ARC", [() => opt("Środek"), () => pt(0, 0), () => pt(10, 0), () => ptEnd(0, 10)]);
  const b = await box(m);
  check(m.length === 1 && b && near(b.w, 10, 0.3) && near(b.h, 10, 0.3), `arc ${what(m)}, ${bstr(b)}`);
  return `Środek (0, 0), from (10, 0) round to (0, 10): a quarter, ${bstr(b)}`;
});
await item(454, "2D › Łuk – Kąt", async () => {
  const m = await drawn("ARC", [() => opt("Środek"), () => pt(0, 0), () => ptEnd(10, 0), () => opt("Kąt"), () => type(180)]);
  const b = await box(m);
  check(m.length === 1 && b && near(b.w, 20, 0.3) && near(b.h, 10, 0.3), `arc ${what(m)}, ${bstr(b)}`);
  return `Środek (0, 0), from (10, 0), Kąt 180: half round, ${bstr(b)}`;
});
await item(455, "2D › Łuk – od końca linii (styczny)", async () => {
  await drawn("LINE", [() => pt(-20, 0), () => ptEnd(0, 0), enter]);
  const m = await drawn("ARCTAN", [() => pt(-1, 0), () => ptEnd(10, 10)]);
  check(m.length >= 1, `made ${what(m)}`);
  return `the line's end at (0, 0) picked, then (10, 10): ${what(m)}, ${bstr(bounds(m))}`;
});

// Rectangle -------------------------------------------------------------------------------------
await item(456, "2D › Prostokąt – dwa narożniki", async () => {
  const m = await drawn("RECTANG", [() => pt(0, 0), () => ptEnd(30, 20)]);
  const b = bounds(m);
  check(b && near(b.w, 30, 0.05) && near(b.h, 20, 0.05), `rect ${what(m)}, ${bstr(b)}`);
  return `(0, 0) and (30, 20): ${bstr(b)}`;
});
await item(457, "2D › Prostokąt – Zaokrąglij", async () => {
  const m = await drawn("RECTANG", [() => opt("Zaokrąglenie"), () => type(3), () => pt(0, 0), () => ptEnd(30, 20)]);
  const arcs = m.flatMap((e) => arcsIn(e.d));
  check(arcs.length === 4 && arcs.every((r) => near(r, 3, 0.01)), `rect ${what(m)} (arcs ${arcs})`);
  return `Zaokrąglenie 3, then the corners: 4 round corners of radius 3`;
});
await item(458, "2D › Prostokąt – Fazuj", async () => {
  const m = await drawn("RECTANG", [
    () => opt("Fazowanie"),
    () => type(3),
    // (A second distance asked, when it is: 3 as well.)
    async () => /drug|second/i.test((await S()).ask) && (await type(3)),
    () => pt(0, 0),
    () => ptEnd(30, 20),
  ]);
  const p = m.flatMap((e) => pathPts(e.d));
  check(p.length >= 8 && p.some((q) => near(q[0], 3, 0.05) && near(q[1], 0, 0.05)) && p.some((q) => near(q[0], 0, 0.05) && near(q[1], 3, 0.05)), `rect ${what(m)}: ${JSON.stringify(p)}`);
  return `Fazowanie 3 × 3: 8 corners' points, the cut at (3, 0)-(0, 3)`;
});
await item(459, "2D › Prostokąt – Obrót", async () => {
  const m = await drawn("RECTANG", [() => opt("Obrót"), () => type(30), () => pt(0, 0), () => ptEnd(30, 20)]);
  const p = m.flatMap((e) => pathPts(e.d));
  const side = p.length > 1 ? dist(p[0], p[1]) : 0;
  const ang = p.length > 1 ? (Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]) * 180) / Math.PI : NaN;
  check(p.length >= 4 && (near(Math.abs(ang), 30, 0.5) || near(Math.abs(ang), 120, 0.5) || near(Math.abs(ang), 60, 0.5)), `rect ${JSON.stringify(p)}`);
  return `Obrót 30, then the corners (0, 0) and (30, 20): sides turned ${r2(ang)}° (${r2(side)} mm)`;
});
await item(460, "2D › Prostokąt – od środka", async () => {
  // (The corner typed: a click there is caught by the polar tracking's 30°.)
  const m = await drawn("RECTCEN", [() => pt(0, 0), () => typePt("15,10")]);
  const b = bounds(m);
  check(b && near(b.w, 30, 0.05) && near(b.h, 20, 0.05) && near(b.cx, 0, 0.05), `rect ${bstr(b)}`);
  return `centre (0, 0) clicked, corner 15,10 typed on the command line: ${bstr(b)}`;
});
await item(461, "2D › Prostokąt – 3 punkty", async () => {
  const m = await drawn("RECT3P", [() => pt(0, 0), () => pt(20, 0), () => ptEnd(20, 10)]);
  const b = bounds(m);
  check(b && near(b.w, 20, 0.05) && near(b.h, 10, 0.05), `rect ${bstr(b)}`);
  return `(0, 0), (20, 0) one side, (20, 10) the far side: ${bstr(b)}`;
});

// Polygon, Spline, Construction line --------------------------------------------------------------
async function polygon(kind) {
  const steps = [() => type(6), () => pt(0, 0)];
  // (Inscribed - to a corner - is what it asks first; Circumscribed is its option.)
  if (kind && kind !== "Wpisany") steps.push(() => opt(kind));
  steps.push(() => type(10));
  const m = await drawn("POLYGON", steps);
  const p = m.flatMap((e) => pathPts(e.d));
  const rs = p.map((q) => dist(q, [0, 0]));
  return { m, n: new Set(p.map((q) => `${r2(q[0])},${r2(q[1])}`)).size, r: Math.max(...rs), rmin: Math.min(...rs) };
}
await item(462, "2D › Wielokąt – Wpisany", async () => {
  const g = await polygon("Wpisany");
  check(g.n === 6 && near(g.r, 10, 0.05) && near(g.rmin, 10, 0.05), `polygon ${g.n} corners, ${g.rmin}..${g.r}`);
  return "6 sides, centre (0, 0), 10 to a corner (wpisany, as it asks first): corners 10 from the centre";
});
await item(463, "2D › Wielokąt – Opisany", async () => {
  const g = await polygon("Opisany");
  check(g.n === 6 && near(g.r, 10 / Math.cos(Math.PI / 6), 0.05), `polygon ${g.n} corners, ${g.rmin}..${g.r}`);
  return `6 sides, Opisany, 10: sides 10 from the centre, corners ${r2(g.r)} out`;
});
await item(464, "2D › Splajn – Zamknij", async () => {
  // (Far apart: the size boxes of a point left tentative stand beside it, over a point close by.)
  const m = await drawn("SPLINE", [() => pt(0, 0), () => pt(0, 40), () => pt(40, 40), () => pt(40, 0), () => opt("Zamknij")]);
  const n = nums(m[0]?.d ?? "");
  check(m.length === 1 && n.length > 4 && near(n[0], n[n.length - 2], 0.01) && near(n[1], n[n.length - 1], 0.01), `spline ${m[0]?.d}`);
  return `four points, Zamknij: a closed spline - back to its start (${what(m)})`;
});
await item(465, "2D › Splajn – Cofnij", async () => {
  const m = await drawn("SPLINE", [() => pt(0, 0), () => pt(0, 40), () => pt(40, 40), () => pt(40, 0), () => opt("Cofnij"), () => pt(80, 40), () => ptEnd(80, 0)]);
  const n = nums(m[0]?.d ?? "");
  const pts = [];
  for (let i = 0; i + 1 < n.length; i += 2) pts.push([n[i], n[i + 1]]);
  check(m.length === 1 && dist(pts.at(-1), [80, 0]) < 0.05 && !pts.some((q) => dist(q, [40, 0]) < 0.05) && pts.some((q) => dist(q, [80, 40]) < 0.05), `spline ${m[0]?.d}`);
  return "(0, 0), (0, 40), (40, 40), (40, 0), Cofnij - (40, 0) taken back -, (80, 40), (80, 0), Enter: on through (80, 40) to (80, 0), not (40, 0)";
});
const xline = async (steps) => {
  const m = await drawn("XLINE", steps);
  return m.map((e) => pathPts(e.d));
};
await item(466, "2D › Linia konstrukcyjna – Poziomo, Pionowo, Kąt, przez punkty", async () => {
  const h = await xline([() => opt("Poziomo"), () => pt(0, 5)]);
  const v = await xline([() => opt("Pionowo"), () => pt(5, 0)]);
  const a = await xline([() => opt("Kąt"), () => type(30), () => pt(0, 0)]);
  const two = await xline([() => pt(0, 0), () => pt(10, 10)]);
  const dir = (p) => (p.length > 1 ? (((Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]) * 180) / Math.PI) + 360) % 180 : NaN);
  check(h.length && near(dir(h[0]), 0, 0.1) && near(h[0][0][1], 5, 0.05), `horizontal ${JSON.stringify(h)}`);
  check(v.length && near(dir(v[0]), 90, 0.1) && near(v[0][0][0], 5, 0.05), `vertical ${JSON.stringify(v)}`);
  check(a.length && near(dir(a[0]), 30, 0.1), `30° ${JSON.stringify(a)}`);
  check(two.length && near(dir(two[0]), 45, 0.1), `through ${JSON.stringify(two)}`);
  return `Poziomo through (0, 5): 0°; Pionowo through (5, 0): 90°; Kąt 30: 30°; through (0, 0) and (10, 10): 45°`;
});

// Revision cloud --------------------------------------------------------------------------------
await item(467, "2D › Chmurka – prostokątna (jak przychodzi)", async () => {
  const m = await drawn("REVCLOUD", [() => pt(0, 0), () => ptEnd(30, 20)]);
  const b = bounds(m);
  check(m.length === 1 && arcsIn(m[0].d).length > 4 && b && near(b.w, 30, 3) && near(b.h, 20, 3), `cloud ${what(m)}, ${bstr(b)}`);
  return `two corners: a cloud of ${arcsIn(m[0].d).length} arcs, ${bstr(b)}`;
});
await item(468, "2D › Chmurka – Wielokątna", async () => {
  const m = await drawn("REVCLOUD", [() => opt("Wielobok"), () => pt(0, 0), () => pt(30, 0), () => pt(15, 20), enter]);
  check(m.length === 1 && arcsIn(m[0].d).length > 4, `cloud ${what(m)}`);
  return `Wielobok, three corners, Enter: a cloud of ${arcsIn(m[0].d).length} arcs, ${bstr(bounds(m))}`;
});
await item(469, "2D › Chmurka – Odręczna", async () => {
  const m = await drawn("REVCLOUD", [
    () => opt("Odręcznie"),
    async () => {
      await pt(0, 0);
      for (const [x, y] of [[10, 2], [20, 8], [25, 18], [15, 25], [5, 20]]) await hoverW(P(), x, y);
      await enter();
    },
  ]);
  check(m.length === 1 && arcsIn(m[0].d).length > 3, `cloud ${what(m)}`);
  return `Odręcznie, the pointer moved round: a cloud of ${arcsIn(m[0].d).length} arcs, ${bstr(bounds(m))}`;
});
await item(470, "2D › Chmurka – Okrąg", async () => {
  const m = await drawn("REVCLOUD", [() => opt("Okrąg"), () => pt(0, 0), () => ptEnd(15, 0)]);
  const b = bounds(m);
  check(m.length === 1 && b && near(b.w, 30, 4) && near(b.cx, 0, 1), `cloud ${what(m)}, ${bstr(b)}`);
  return `Okrąg, centre (0, 0), 15 out: a round cloud, ${bstr(b)}`;
});
await item(471, "2D › Chmurka – Obiekt (zachowaj: Tak, Nie)", async () => {
  await drawn("RECTANG", [() => pt(0, 0), () => ptEnd(30, 20)]);
  const before = (await ents()).length;
  const m1 = await drawn("REVCLOUD", [() => opt("Obiekt"), () => pt(15, 0), () => opt("Tak")]);
  const n1 = (await ents()).length;
  await drawn("RECTANG", [() => pt(40, 0), () => ptEnd(70, 20)]);
  const n2 = (await ents()).length;
  const m2 = await drawn("REVCLOUD", [() => opt("Obiekt"), () => pt(55, 0), () => opt("Nie")]);
  const n3 = (await ents()).length;
  check(m1.length === 1 && n1 === before + 1 && m2.length === 1 && n3 === n2, `kept: ${before} → ${n1}; not kept: ${n2} → ${n3}`);
  return `a rectangle picked, Obiekt: Tak - the cloud beside it (${before} → ${n1} objects); Nie - the rectangle made a cloud (${n2} → ${n3})`;
});
await item(472, "2D › Chmurka – Długość łuku", async () => {
  const a = await drawn("REVCLOUD", [() => pt(0, 0), () => ptEnd(30, 20)]);
  const b = await drawn("REVCLOUD", [() => opt("Długość łuku"), () => type(8), () => pt(40, 0), () => ptEnd(70, 20)]);
  const na = arcsIn(a[0].d).length, nb = arcsIn(b[0].d).length;
  check(nb > 0 && nb < na, `arcs ${na} → ${nb}`);
  return `the same 30 × 20 cloud: ${na} arcs as it comes, ${nb} with Długość łuku 8`;
});
await item(473, "2D › Chmurka – Odwrócona", async () => {
  const a = await drawn("REVCLOUD", [() => pt(0, 0), () => ptEnd(30, 20)]);
  const b = await drawn("REVCLOUD", [() => opt("Odwrócona"), () => pt(40, 0), () => ptEnd(70, 20)]);
  const ba = await box(a), bb = await box(b);
  // (As it comes the arcs bulge in, inside the 30 × 20 corners; turned round, out past them.)
  check(ba && bb && near(ba.w, 30, 0.5) && bb.w > ba.w + 1 && bb.h > ba.h + 1, `box ${bstr(ba)} / inverted ${bstr(bb)}`);
  return `the same corners: as it comes ${bstr(ba)} (the arcs inside); Odwrócona ${bstr(bb)} (the arcs out past the corners)`;
});

// Text ------------------------------------------------------------------------------------------
async function text(steps) {
  const m = await drawn("TEXT", steps);
  return m.find((e) => e.tag === "text") ?? m[0];
}
await item(474, "2D › Tekst – Wyrównaj, Wysokość, Obrót", async () => {
  const out = {};
  for (const j of ["Do lewej", "Środek", "Do prawej"]) {
    const e = await text([() => opt("Wyrównaj"), () => opt(j), () => pt(0, 0), () => type("AB"), enter]);
    out[j] = await P().evaluate((id) => { const n = document.querySelector(`svg.d2-svg g[data-id="${id}"] text`); return n ? { anchor: n.getAttribute("text-anchor") ?? getComputedStyle(n).textAnchor, x: n.getAttribute("x"), font: n.getAttribute("font-size"), transform: n.getAttribute("transform") ?? n.parentElement?.getAttribute("transform") ?? "" } : null; }, e?.id);
  }
  const h = await text([() => opt("Wysokość"), () => type(7), () => pt(0, 20), () => type("CD"), enter]);
  const hh = await P().evaluate((id) => document.querySelector(`svg.d2-svg g[data-id="${id}"] text`)?.getAttribute("font-size"), h?.id);
  const r = await text([() => opt("Obrót"), () => type(90), () => pt(0, 40), () => type("EF"), enter]);
  const rr = await P().evaluate((id) => { const n = document.querySelector(`svg.d2-svg g[data-id="${id}"] text`); return (n?.getAttribute("transform") ?? "") + " " + (n?.parentElement?.getAttribute("transform") ?? ""); }, r?.id);
  const anchors = ["Do lewej", "Środek", "Do prawej"].map((j) => out[j]?.anchor);
  check(new Set(anchors).size === 3, `anchors ${JSON.stringify(out)}`);
  check(near(Number(hh), 7, 0.01), `height ${hh}`);
  check(/rotate\(\s*-?90/.test(rr) || /matrix\(\s*-?0(\.0+)?[ ,]+-?1/.test(rr), `rotated: ${rr}`);
  return `Wyrównaj Do lewej / Środek / Do prawej: anchored ${anchors.join(" / ")}; Wysokość 7: font ${hh}; Obrót 90: ${rr.trim().slice(0, 40)}`;
});

// Hatch -----------------------------------------------------------------------------------------
async function hatchIn(steps) {
  await drawn("RECTANG", [() => pt(0, 0), () => ptEnd(30, 20)]);
  const m = await drawn("HATCH", steps);
  return m;
}
await item(475, "2D › Kreskowanie – Wzór (każdy)", async () => {
  await drawn("RECTANG", [() => pt(0, 0), () => ptEnd(30, 20)]);
  const out = [];
  for (const p of ["Pełne", "Ansi31", "Ansi32", "Ansi37", "Krzyżowe", "Kropki", "Cegła", "Plaster miodu", "Ziemia", "Stal"]) {
    const m = await drawn("HATCH", [() => opt("Wzór"), () => opt(p), () => pt(15, 10), enter]);
    out.push({ p, n: m.length, d: m.map((e) => e.d.length).join("+"), fill: await P().evaluate((id) => document.querySelector(`svg.d2-svg g[data-id="${id}"] > *`)?.getAttribute("fill") ?? "", m[0]?.id) });
    await P().keyboard.press("Control+z");
    await sleep(400);
  }
  check(out.every((o) => o.n >= 1) && new Set(out.map((o) => o.d)).size >= 8, `patterns ${JSON.stringify(out)}`);
  return `inside a 30 × 20 rectangle: ${out.map((o) => `${o.p} (${o.d} chars of path${o.fill && o.fill !== "none" ? ", filled" : ""})`).join("; ")}`;
});
await item(476, "2D › Kreskowanie – Skala, Kąt", async () => {
  const a = await hatchIn([() => opt("Wzór"), () => opt("Ansi31"), () => pt(15, 10), enter]);
  await P().keyboard.press("Control+z");
  await sleep(400);
  const s = await drawn("HATCH", [() => opt("Wzór"), () => opt("Ansi31"), () => opt("Skala"), () => type(2), () => pt(15, 10), enter]);
  await P().keyboard.press("Control+z");
  await sleep(400);
  const g = await drawn("HATCH", [() => opt("Wzór"), () => opt("Ansi31"), () => opt("Kąt"), () => type(45), () => pt(15, 10), enter]);
  const segs = (m) => (m[0]?.d.match(/M/g) ?? []).length;
  check(segs(s) < segs(a) && segs(g) && m2(a) !== m2(g), `lines ${segs(a)} → scale 2: ${segs(s)}; angle 45: ${segs(g)}`);
  return `Ansi31 in a 30 × 20 rectangle: ${segs(a)} lines; Skala 2: ${segs(s)}; Kąt 45: ${segs(g)} at another slope`;
  function m2(m) { return m[0]?.d.slice(0, 40); }
});
await item(477, "2D › Kreskowanie – Obiekty", async () => {
  await drawn("CIRCLE", [() => pt(0, 0), () => type(10)]);
  const m = await drawn("HATCH", [() => opt("Obiekty"), () => pt(10, 0), enter, enter]);
  const b = bounds(m);
  check(m.length >= 1 && b && near(b.w, 20, 1.5), `hatch ${what(m)}, ${bstr(b)}`);
  return `Obiekty, the circle picked: hatched inside it, ${bstr(b)}`;
});

// Block, Insert ---------------------------------------------------------------------------------
await item(478, "2D › Blok i Wstaw – Skala, Obrót", async () => {
  // (Its far corner typed: a click lands where the pointer is, a few tenths off 10, 5.)
  await drawn("RECTANG", [() => pt(0, 0), () => typePt("10,5")]);
  await P().keyboard.press("Control+a");
  await sleep(300);
  await run("BLOCK");
  await pt(0, 0);
  // (Its window: the name, and what becomes of the objects picked.)
  const win = P().locator(".d2-modal:visible, .dialog:visible").first();
  check(await win.count(), "no window for the block");
  const en = await english();
  const nameIn = P().locator(".d2-modal-in:visible").first();
  await click(P(), nameIn);
  await P().keyboard.press("Control+a");
  await P().keyboard.type("B1");
  await click(P(), P().locator(".d2-modal:visible .d2-modal-foot button.primary").first());
  await sleep(500);
  check(!en, `English: ${en}`);
  const e0 = await ents();
  const m = await drawn("INSERT", [
    // (A window with the drawing's blocks, each a tile - or, with none such, its name asked.)
    async () => {
      const tile = P().locator(".d2-modal:visible .d2-block-tile", { hasText: "B1" }).first();
      if (await tile.count()) await click(P(), tile);
      else await type("B1");
      await sleep(400);
    },
    () => opt("Skala"),
    () => type(2),
    () => opt("Obrót"),
    () => type(90),
    () => ptEnd(50, 50),
  ]);
  const b = await box(m.length ? m : made(e0, await ents()));
  check(m.length >= 1 && b && near(Math.max(b.w, b.h), 20, 0.5) && near(Math.min(b.w, b.h), 10, 0.5) && b.h > b.w, `insert ${what(m)}, ${bstr(b)}`);
  return `a 10 × 5 rectangle made block B1; Wstaw B1, Skala 2, Obrót 90, at (50, 50): ${bstr(b)}`;
});

await item(483, "2D › Blok – co z wybranymi obiektami (zamień w blok, zostaw, usuń)", async () => {
  const out = [];
  for (const [label, want] of [["Zamień je w blok", "insert"], ["Zostaw je", "keep"], ["Usuń je", "gone"]]) {
    await drawn("RECTANG", [() => pt(0, 0), () => ptEnd(10, 5)]);
    await P().keyboard.press("Control+a");
    await sleep(300);
    const before = (await ents()).map((e) => e.tag + e.d.slice(0, 20));
    await run("BLOCK");
    await pt(0, 0);
    const radio = P().locator(".d2-modal:visible .d2-modal-radio", { hasText: new RegExp(label.split(" ")[0]) }).first();
    check(await radio.count(), `no "${label}" in the window (${await P().locator(".d2-modal:visible").innerText().catch(() => "")})`);
    await click(P(), radio);
    await click(P(), P().locator(".d2-modal:visible .d2-modal-input, .d2-modal:visible .d2-modal-in").first());
    await P().keyboard.press("Control+a");
    await P().keyboard.type(`K${out.length}`);
    await click(P(), P().locator(".d2-modal:visible .d2-modal-foot button.primary").first());
    await sleep(500);
    await esc();
    const after = await ents();
    out.push({ label, n0: before.length, n1: after.length, kinds: after.map((e) => e.tag).join(",") });
    await P().keyboard.press("Control+z");
    await sleep(400);
    await P().keyboard.press("Control+z");
    await sleep(400);
  }
  const [blk, keep, del] = out;
  check(blk.n1 === blk.n0 && keep.n1 === keep.n0 && del.n1 === del.n0 - 1, `objects: ${JSON.stringify(out)}`);
  return out.map((o) => `${o.label}: ${o.n0} → ${o.n1} objects`).join("; ");
});

// Line, Polyline, ordinate dimension ------------------------------------------------------------
await item(484, "2D › Linia – Zamknij, Cofnij", async () => {
  // (Zamknij is offered once two lines are down - the point last clicked is tentative till the next one: four points.)
  const m = await drawn("LINE", [() => pt(0, 0), () => pt(40, 0), () => pt(40, 40), () => pt(0, 40), () => opt("Zamknij")]);
  // (Cofnij right after a click: the point just clicked, still tentative, is what it takes back.)
  const u = await drawn("LINE", [() => pt(60, 0), () => pt(100, 0), () => pt(100, 40), () => opt("Cofnij"), () => ptEnd(60, 40), enter]);
  const segs = (list) => list.map((e) => pathPts(e.d)).filter((q) => q.length >= 2).map((q) => [q[0], q.at(-1)]);
  const closes = segs(m).some(([a, b]) => (dist(a, [0, 40]) < 0.3 && dist(b, [0, 0]) < 0.3) || (dist(b, [0, 40]) < 0.3 && dist(a, [0, 0]) < 0.3));
  const undone = !segs(u).some(([a, b]) => dist(b, [100, 40]) < 0.3 || dist(a, [100, 40]) < 0.3) && segs(u).some(([a, b]) => dist(b, [60, 40]) < 0.3 || dist(a, [60, 40]) < 0.3);
  check(m.length === 4 && closes, `closed: ${m.length} lines ${JSON.stringify(segs(m))}`);
  check(undone && segs(u).some(([a, b]) => (dist(a, [60, 0]) < 0.3 && dist(b, [100, 0]) < 0.3) || (dist(b, [60, 0]) < 0.3 && dist(a, [100, 0]) < 0.3)), `undo: ${JSON.stringify(segs(u))}`);
  return `four points, Zamknij: ${m.length} lines, the last back to (0, 0) (right after the third point it is not offered yet - see DO-ZROBIENIA); (60, 0), (100, 0), (100, 40), Cofnij: only (100, 40) taken back - (60, 0)-(100, 0) kept -, on to (60, 40) instead`;
});
await item(485, "2D › Polilinia – Łuk, Linia, Szerokość, Zamknij", async () => {
  const m = await drawn("PLINE", [() => pt(0, 0), () => pt(40, 0), () => opt("Łuk"), () => pt(40, 40), () => opt("Linia"), () => pt(0, 40), () => opt("Szerokość"), () => type(2), () => opt("Zamknij")]);
  const d = m[0]?.d ?? "";
  const w = await P().evaluate((id) => document.querySelector(`svg.d2-svg g[data-id="${id}"] > *`)?.getAttribute("stroke-width"), m[0]?.id);
  const b = await box(m);
  check(m.length === 1 && arcsIn(d).length >= 1 && /[Zz]\s*$/.test(d.trim()) || (m.length === 1 && arcsIn(d).length >= 1 && near(pathPts(d).at(-1)?.[0] ?? NaN, 0, 0.3)), `pline ${d}`);
  check(Number(w) > 0 && b && b.w > 45, `width ${w}, ${bstr(b)}`);
  return `(0, 0), (40, 0), Łuk to (40, 40) - a half round out to x ${r2(b.x1)} -, Linia to (0, 40), Szerokość 2, Zamknij: one closed polyline, ${arcsIn(d).length} arc, drawn ${w} wide`;
});
await item(486, "2D › Polilinia – Cofnij", async () => {
  const m = await drawn("PLINE", [() => pt(0, 0), () => pt(40, 0), () => pt(40, 40), () => opt("Cofnij"), () => ptEnd(0, 40), enter]);
  const p = pathPts(m[0]?.d ?? "");
  check(m.length === 1 && p.length === 3 && !p.some((q) => dist(q, [40, 40]) < 0.3) && p.some((q) => dist(q, [40, 0]) < 0.3), `pline ${JSON.stringify(p)}`);
  return "(0, 0), (40, 0), (40, 40), Cofnij, (0, 40): only (40, 40) taken back - (0, 0), (40, 0), (0, 40)";
});
await item(487, "2D › Wymiar rzędnych – Początek układu", async () => {
  const read = async () => (await ents()).filter((e) => e.text).map((e) => e.text);
  // (The point that is 0,0 picked first - once: kept for the next time -, then the point, then where its leader ends.)
  const a = await drawn("DIMORDINATE", [() => pt(0, 0), () => pt(30, 20), () => ptEnd(50, 30), enter]);
  const ta = a.map((e) => e.text).join(" ");
  const b = await drawn("DIMORDINATE", [() => opt("Początek"), () => pt(10, 10), () => pt(30, 20), () => ptEnd(50, 30), enter]);
  const tb = b.map((e) => e.text).join(" ");
  // (The leader drawn across: the point's height read - 20 from (0, 0), 10 from (10, 10).)
  check(near(Number(ta), 20, 0.01) && near(Number(tb), 10, 0.01), `as it comes "${ta}"; from (10, 10) "${tb}" (${(await read()).join(" | ")})`);
  return `the point (30, 20): as it comes "${ta}"; Początek układu moved to (10, 10): "${tb}"`;
});

// Donut, Slots, Spiral, Equation, Conic, Points from a List ---------------------------------------
await item(479, "2D › Pierścień – średnice", async () => {
  const m = await drawn("DONUT", [() => type(10), () => type(20), () => pt(0, 0), enter]);
  // (Drawn as a ring of its middle - radius 7.5 - as wide as the wall, 5.)
  const r = m[0] ? arcsIn(m[0].d)[0] : NaN;
  const w = await P().evaluate((id) => document.querySelector(`svg.d2-svg g[data-id="${id}"] > *`)?.getAttribute("stroke-width"), m[0]?.id);
  check(m.length >= 1 && near(r, 7.5, 0.05), `donut ${m[0]?.d} width ${w}`);
  return `inside 10, outside 20, at (0, 0): a ring through radius ${r2(r)} (its wall 5 wide; stroke ${w})`;
});
await item(480, "2D › Rowek – środki i szerokość, całkowity, od środka, łukowy", async () => {
  // (Each point clicked; the second, left tentative, taken by Enter before the width is typed.)
  const a = await box(await drawn("SLOT", [() => pt(0, 0), () => ptEnd(30, 0), () => type(10)]));
  const b = await box(await drawn("SLOTOVERALL", [() => pt(0, 20), () => ptEnd(40, 20), () => type(10)]));
  const c = await box(await drawn("SLOTCEN", [() => pt(0, 40), () => ptEnd(15, 40), () => type(10)]));
  const d = await box(await drawn("ARCSLOT", [() => pt(0, -40), () => pt(20, -40), () => ptEnd(0, -20), () => type(6)]));
  check(a && near(a.w, 40, 0.3) && near(a.h, 10, 0.3), `slot ${bstr(a)}`);
  check(b && near(b.w, 40, 0.3) && near(b.h, 10, 0.3), `overall ${bstr(b)}`);
  check(c && near(c.w, 40, 0.3) && near(c.cx, 0, 0.3), `centre ${bstr(c)}`);
  check(d && d.w > 20 && d.h > 20, `arc slot ${bstr(d)}`);
  return `centres 30 apart, 10 wide: ${bstr(a)}; overall 40: ${bstr(b)}; from the middle: ${bstr(c)}; along an arc of radius 20, 6 wide: ${bstr(d)}`;
});
await item(481, "2D › Spirala, Równanie, Stożkowa", async () => {
  const s = await box(await drawn("SPIRAL", [() => pt(0, 0), () => type(2), () => type(3), () => type(3)]));
  const e = await drawn("EQUATION", [() => type("10*cos(t)"), () => type("5*sin(t)"), enter, enter, () => ptEnd(40, 0)]);
  const eb = await box(e);
  // (Away from the spiral, whose start (2, 0) a click at the origin is caught on.)
  const c = await box(await drawn("CONIC", [() => pt(0, -40), () => pt(20, -40), () => ptEnd(10, -30), () => type(0.5)]));
  check(s && near(s.w, 2 * 11, 2.5), `spiral ${bstr(s)}`);
  check(eb && near(eb.w, 20, 0.6) && near(eb.h, 10, 0.6) && near(eb.cx, 40, 0.6), `equation ${bstr(eb)}`);
  check(c && near(c.w, 20, 0.3) && near(c.h, 5, 0.3), `conic ${bstr(c)}`);
  return `spiral from 2 mm, 3 mm a turn, 3 turns: ${bstr(s)}; x = 10 cos t, y = 5 sin t, its 0,0 put at (40, 0): ${bstr(eb)}; conic, Rho 0.5: ${bstr(c)}`;
});
await item(482, "2D › Punkty z listy – Punkty, Polilinia, Splajn", async () => {
  const out = [];
  for (const as of ["Punkty", "Polilinia", "Splajn"]) {
    const m = await drawn("PTLIST", [
      async () => {
        // (Its own window: a box for many lines, OK.)
        await P().keyboard.type("0,0");
        await P().keyboard.press("Enter");
        await P().keyboard.type("10,5");
        await P().keyboard.press("Enter");
        await P().keyboard.type("20,0");
        await click(P(), P().locator(".d2-mtext button.primary").first());
        await sleep(400);
      },
      () => opt(as),
    ]);
    out.push({ as, m: what(m), n: m.length });
    await P().keyboard.press("Control+z");
    await sleep(400);
  }
  check(out[0].n === 3 && out[1].n === 1 && out[2].n === 1 && out[1].m !== out[2].m, `made ${JSON.stringify(out)}`);
  return out.map((o) => `${o.as}: ${o.m}`).join("; ");
});

// ------------------------------------------------------------------------------------------------ the end
const failed = t.finish([]);
writeFileSync(join(SHOTS, ONLY.length ? `2d-10-only-${ONLY.join("-")}-results.json` : "2d-10-results.json"), JSON.stringify({ results, blocked: [...new Set(blocked)] }, null, 1));
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
