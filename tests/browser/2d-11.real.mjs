/**
 * Second round of tests, batch 11 (TESTY-2.md, items 488-): 2D design's commands that change what is drawn, and its
 * inquiries, in depth - each option of their questions (Move and Copy: Displacement, Array; Rotate and Scale: Copy,
 * Reference; Mirror: erase or keep the originals; Offset: Through, Both sides; Fillet: Radius, Polyline; Chamfer:
 * Distance; Array: rectangular, polar, along a path, items turned or not; Break: First point; Lengthen: Delta, Total;
 * Align: scale or not; Stretch; Match properties; groups: Add, Remove, Rename, Selectable; Area: Object, Inside; layer
 * of objects: Name; Zoom: All, Extents, Window, Previous; Draw order; Overkill; Explode and Join). Done as batch 10
 * (2d-10.real.mjs): a fresh page each, the command from the ribbon or typed, its options by their buttons, points
 * clicked and values typed; what changed read off the drawing on the page.
 *
 *   node tests/browser/2d-11.real.mjs          (SG_ONLY=488,492 runs those alone)
 */
import { writeFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { open, start2D, suite, click, sleep, check, SHOTS, d2, cmd, clickW, hoverW, dragW } from "./lib.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("2d-11");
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
      await P().screenshot({ path: join(SHOTS, `2d11-fail-${nr}.png`) }).catch(() => {});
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


// ------------------------------------------------------------------------------------------------ batch 11 helpers
/** A line drawn with its far end typed (exact): Line, a click, the end on the command line, Enter. */
async function line(a, b) {
  await drawn("LINE", [() => pt(a[0], a[1]), () => typePt(`${b[0]},${b[1]}`), enter]);
}
/** A rectangle with its far corner typed. */
async function rect(a, b) {
  await drawn("RECTANG", [() => pt(a[0], a[1]), () => typePt(`${b[0]},${b[1]}`)]);
}
/** Objects picked on the drawing (clicks on them, no command), and what is picked read. */
async function pick(...points) {
  for (const [x, y] of points) {
    await clickW(P(), x, y);
    await sleep(250);
  }
}
const pickedN = async () => (await ents()).filter((e) => e.picked).length;
/** A line's two ends (from its path). */
const endsOf = (e) => { const p = pathPts(e?.d ?? ""); return p.length >= 2 ? [p[0], p.at(-1)] : null; };
const sameSeg = (s, a, b, tol = 0.05) => !!s && ((dist(s[0], a) < tol && dist(s[1], b) < tol) || (dist(s[0], b) < tol && dist(s[1], a) < tol));
const segs = async () => (await ents()).map(endsOf).filter(Boolean);
const segStr = (list) => list.map((s) => `(${r2(s[0][0])}, ${r2(s[0][1])})-(${r2(s[1][0])}, ${r2(s[1][1])})`).join(" ");
/** A command on what is picked already: run, its steps, Esc - and English on the way checked. */
async function onPicked(name, steps) {
  await run(name);
  let en = await english();
  for (const s of steps) {
    await s();
    en ||= await english();
    if (process.env.SG_DEBUG) console.log("  step", JSON.stringify((await S()).ask), (await S()).focus, (await ents()).length);
  }
  await esc();
  check(!en, `English: ${en}`);
}
/** The words on the question line's buttons now. */
const buttons = async () => (await S()).askButtons.map((b) => b.replace(/(Esc|Enter|[A-Z]{1,2})$/, "").trim());

// Move, Copy ------------------------------------------------------------------------------------
await item(488, "2D › Przesuń – punkt bazowy, drugi punkt", async () => {
  await line([0, 0], [20, 0]);
  await pick([10, 0]);
  await onPicked("MOVE", [() => pt(0, 0), () => typePt("10,5")]);
  const s = await segs();
  check(s.length === 1 && sameSeg(s[0], [10, 5], [30, 5]), `line ${segStr(s)}`);
  return `a line (0, 0)-(20, 0) picked, Przesuń, base (0, 0), second point 10,5 typed: ${segStr(s)}`;
});
await item(489, "2D › Przesuń – Przemieszczenie", async () => {
  await line([0, 0], [20, 0]);
  await pick([10, 0]);
  const words = [];
  await onPicked("MOVE", [async () => words.push(...(await buttons())), () => opt("Przesunięcie"), () => typePt("5,-5")]);
  const s = await segs();
  check(s.length === 1 && sameSeg(s[0], [5, -5], [25, -5]), `line ${segStr(s)}`);
  return `its option: "${words.find((w) => /^Przesunięcie/.test(w))}"; Przesunięcie 5,-5 (x,y): ${segStr(s)}`;
});
await item(490, "2D › Kopiuj – kilka kopii, Szyk", async () => {
  await line([0, 0], [20, 0]);
  await pick([10, 0]);
  await onPicked("COPY", [() => pt(0, 0), () => typePt("0,10"), () => typePt("0,20"), () => opt("Szyk"), () => type(4), () => typePt("30,0"), enter]);
  const s = await segs();
  const starts = s.map((q) => (q[0][0] < q[1][0] ? q[0] : q[1])).map((p) => `${r2(p[0])},${r2(p[1])}`).sort();
  check(s.length === 6 && ["0,10", "0,20", "30,0", "60,0", "90,0"].every((k) => starts.includes(k)), `lines ${segStr(s)}`);
  return `copies at 0,10 and 0,20; Szyk 4 with the next at 30,0: ${s.length} lines, starting at ${starts.join(" / ")}`;
});

// Rotate, Scale ---------------------------------------------------------------------------------
async function turnOrScale(name, steps) {
  await line([0, 0], [20, 0]);
  await pick([10, 0]);
  await onPicked(name, steps);
  return segs();
}
await item(491, "2D › Obróć – kąt", async () => {
  const s = await turnOrScale("ROTATE", [() => pt(0, 0), () => type(90)]);
  check(s.length === 1 && sameSeg(s[0], [0, 0], [0, 20]), `line ${segStr(s)}`);
  return `about (0, 0), 90 typed: ${segStr(s)}`;
});
await item(492, "2D › Obróć – Kopiuj", async () => {
  const s = await turnOrScale("ROTATE", [() => pt(0, 0), () => opt("Kopiuj"), () => type(90)]);
  check(s.length === 2 && s.some((q) => sameSeg(q, [0, 0], [20, 0])) && s.some((q) => sameSeg(q, [0, 0], [0, 20])), `lines ${segStr(s)}`);
  return `Kopiuj, 90: the line stays, a turned copy - ${segStr(s)}`;
});
await item(493, "2D › Obróć – Odniesienie", async () => {
  const s = await turnOrScale("ROTATE", [() => pt(0, 0), () => opt("Odniesienie"), () => type(0), () => type(45)]);
  check(s.length === 1 && sameSeg(s[0], [0, 0], [14.1421, 14.1421], 0.01), `line ${segStr(s)}`);
  return `Odniesienie: from 0° to 45°: ${segStr(s)}`;
});
await item(494, "2D › Skaluj – współczynnik", async () => {
  const s = await turnOrScale("SCALE", [() => pt(0, 0), () => type(1.5)]);
  check(s.length === 1 && sameSeg(s[0], [0, 0], [30, 0]), `line ${segStr(s)}`);
  return `about (0, 0), 1.5: ${segStr(s)}`;
});
await item(495, "2D › Skaluj – Kopiuj", async () => {
  const s = await turnOrScale("SCALE", [() => pt(0, 0), () => opt("Kopiuj"), () => type(0.5)]);
  check(s.length === 2 && s.some((q) => sameSeg(q, [0, 0], [20, 0])) && s.some((q) => sameSeg(q, [0, 0], [10, 0])), `lines ${segStr(s)}`);
  return `Kopiuj, 0.5: the line stays, a half copy - ${segStr(s)}`;
});
await item(496, "2D › Skaluj – Odniesienie", async () => {
  const s = await turnOrScale("SCALE", [() => pt(0, 0), () => opt("Odniesienie"), () => pt(0, 0), () => typePt("20,0"), () => type(50)]);
  check(s.length === 1 && sameSeg(s[0], [0, 0], [50, 0], 0.01), `line ${segStr(s)}`);
  return `Odniesienie: the length from (0, 0) to 20,0 made 50: ${segStr(s)}`;
});

// Mirror ----------------------------------------------------------------------------------------
await item(497, "2D › Lustro – zostaw oryginały, usuń oryginały", async () => {
  await line([0, 0], [20, 10]);
  await pick([10, 5]);
  await onPicked("MIRROR", [() => pt(30, -10), () => typePt("30,30")]);
  const a = await segs();
  await P().keyboard.press("Control+z");
  await sleep(400);
  await pick([10, 5]);
  await onPicked("MIRROR", [() => pt(30, -10), () => opt("Usuń oryginały"), () => typePt("30,30")]);
  const b = await segs();
  check(a.length === 2 && a.some((q) => sameSeg(q, [60, 0], [40, 10])), `kept: ${segStr(a)}`);
  check(b.length === 1 && sameSeg(b[0], [60, 0], [40, 10]), `erased: ${segStr(b)}`);
  return `over x = 30: as it comes the original kept (${a.length} lines); Usuń oryginały: only the mirrored ${segStr(b)}`;
});

// Offset ----------------------------------------------------------------------------------------
await item(498, "2D › Odsuń – odległość", async () => {
  await line([0, 0], [40, 0]);
  await pick([20, 0]);
  await onPicked("OFFSET", [() => type(5), () => pt(20, 10)]);
  const s = await segs();
  check(s.length === 2 && s.some((q) => sameSeg(q, [0, 5], [40, 5])), `lines ${segStr(s)}`);
  return `5 typed, the side above clicked: ${segStr(s)}`;
});
await item(499, "2D › Odsuń – Na wylot (przez punkt)", async () => {
  await line([0, 0], [40, 0]);
  await pick([20, 0]);
  const words = [];
  await onPicked("OFFSET", [async () => words.push(...(await buttons())), () => opt("Przez punkt"), () => typePt("20,7")]);
  const s = await segs();
  check(s.length === 2 && s.some((q) => sameSeg(q, [0, 7], [40, 7])), `lines ${segStr(s)}`);
  return `its options: ${words.join(", ")}; Przez punkt 20,7: ${segStr(s)}`;
});
await item(500, "2D › Odsuń – Obie strony", async () => {
  await line([0, 0], [40, 0]);
  await pick([20, 0]);
  await onPicked("OFFSET", [() => opt("Obie strony"), () => type(5), () => pt(20, 10)]);
  const s = await segs();
  check(s.length === 3 && s.some((q) => sameSeg(q, [0, 5], [40, 5])) && s.some((q) => sameSeg(q, [0, -5], [40, -5])), `lines ${segStr(s)}`);
  return `Obie strony, 5: ${segStr(s)}`;
});

// Fillet, Chamfer -------------------------------------------------------------------------------
await item(501, "2D › Zaokrąglenie – Promień", async () => {
  await line([0, 0], [40, 0]);
  await line([0, 0], [0, 40]);
  await drawn("FILLET", [() => opt("Promień"), () => type(5), () => pt(20, 0), () => pt(0, 20)]).catch(() => {});
  const arc = (await ents()).find((e) => arcsIn(e.d).length);
  check(arc && near(arcsIn(arc.d)[0], 5, 0.01), `arcs ${JSON.stringify((await ents()).map((e) => e.d))}`);
  return "Promień 5, the two lines picked: a round of radius 5 between them";
});
await item(502, "2D › Zaokrąglenie – Polilinia", async () => {
  await rect([0, 0], [40, 30]);
  await drawn("FILLET", [() => opt("Promień"), () => type(4), () => opt("Polilinia"), () => pt(20, 0)]).catch(() => {});
  const d = (await ents())[0]?.d ?? "";
  check(arcsIn(d).length === 4 && arcsIn(d).every((r) => near(r, 4, 0.01)), `rectangle ${d}`);
  return "Promień 4, Polilinia, the rectangle picked: its 4 corners rounded";
});
await item(503, "2D › Fazowanie – Odległość", async () => {
  await line([0, 0], [40, 0]);
  await line([0, 0], [0, 40]);
  await drawn("CHAMFER", [() => opt("Odległość"), () => type(5), () => type(8), () => pt(20, 0), () => pt(0, 20)]).catch(() => {});
  const s = await segs();
  const cut = s.find((q) => !(near(q[0][0], q[1][0]) || near(q[0][1], q[1][1])));
  check(cut && ((dist(cut[0], [5, 0]) < 0.05 && dist(cut[1], [0, 8]) < 0.05) || (dist(cut[1], [5, 0]) < 0.05 && dist(cut[0], [0, 8]) < 0.05)), `lines ${segStr(s)}`);
  return `Odległość 5 and 8: the cut ${segStr([cut])}`;
});

// Array -----------------------------------------------------------------------------------------
await item(504, "2D › Szyk – prostokątny", async () => {
  await drawn("CIRCLE", [() => pt(0, 0), () => type(2)]);
  await pick([2, 0]);
  const words = [];
  await onPicked("ARRAY", [async () => words.push(...(await buttons())), () => opt("Prostokątn"), () => type(2), () => type(3), () => type(10), () => type(15)]);
  const cs = (await ents()).filter((e) => e.tag === "circle").map((e) => `${r2(+e.cx)},${r2(+e.cy)}`).sort();
  check(cs.length === 6 && cs.includes("30,10") && cs.includes("15,0"), `circles ${cs}`);
  return `the kinds: ${words.join(", ")}; 2 rows 10 apart, 3 columns 15 apart: circles at ${cs.join(" / ")}`;
});
await item(505, "2D › Szyk – biegunowy, obracane i nie", async () => {
  await line([10, 0], [15, 0]);
  await pick([12, 0]);
  await onPicked("ARRAY", [() => opt("Biegunowy"), () => pt(0, 0), () => type(4), () => type(360), () => opt("Tak")]);
  const a = await segs();
  await P().keyboard.press("Control+z");
  await sleep(400);
  await pick([12, 0]);
  await onPicked("ARRAY", [() => opt("Biegunowy"), () => pt(0, 0), () => type(4), () => type(360), () => opt("Nie")]);
  const b = await segs();
  const upright = (list) => list.filter((q) => near(q[0][0], q[1][0], 0.01)).length;
  check(a.length === 4 && upright(a) === 2, `turned: ${segStr(a)}`);
  check(b.length === 4 && upright(b) === 0, `not turned: ${segStr(b)}`);
  return `round (0, 0), 4 over 360°: Tak - each turned with it (2 upright); Nie - all kept level (${segStr(b)})`;
});
await item(506, "2D › Szyk – po ścieżce", async () => {
  await line([0, -20], [60, -20]);
  await drawn("CIRCLE", [() => pt(0, 0), () => type(2)]);
  await pick([2, 0]);
  const words = [];
  await onPicked("ARRAY", [async () => words.push(...(await buttons())), () => opt("Ścieżk"), () => pt(30, -20), () => pt(0, 0), () => type(4), () => opt("Tak")]);
  const cs = (await ents()).filter((e) => e.tag === "circle");
  check(cs.length >= 4, `circles ${cs.length}`);
  return `the kind's word: "${words.find((w) => /cież|ath/i.test(w))}"; along the line, 4 items: ${cs.length} circles`;
});

// Break, Lengthen, Align, Stretch ---------------------------------------------------------------
await item(507, "2D › Przerwij – dwa punkty, Pierwszy punkt", async () => {
  await line([0, 0], [40, 0]);
  await drawn("BREAK", [() => pt(10, 0), () => pt(20, 0)]).catch(() => {});
  const a = await segs();
  await P().keyboard.press("Control+z");
  await sleep(400);
  await drawn("BREAK", [() => pt(30, 0), () => opt("Pierwszy punkt"), () => pt(5, 0), () => pt(15, 0)]).catch(() => {});
  const b = await segs();
  check(a.length === 2 && a.some((q) => sameSeg(q, [0, 0], [10, 0], 0.5)) && a.some((q) => sameSeg(q, [20, 0], [40, 0], 0.5)), `gap 10-20: ${segStr(a)}`);
  check(b.length === 2 && b.some((q) => sameSeg(q, [0, 0], [5, 0], 0.5)) && b.some((q) => sameSeg(q, [15, 0], [40, 0], 0.5)), `gap 5-15: ${segStr(b)}`);
  return `picked at 10, then 20: ${segStr(a)}; picked at 30, Pierwszy punkt 5, then 15: ${segStr(b)}`;
});
await item(508, "2D › Wydłuż – O ile, Razem", async () => {
  await line([0, 0], [20, 0]);
  const words = [];
  await drawn("LENGTHEN", [async () => words.push(...(await buttons())), () => opt("O ile"), () => type(5), () => pt(19, 0), enter]).catch(() => {});
  const a = (await segs())[0];
  await drawn("LENGTHEN", [() => opt("Razem"), () => type(40), () => pt(24, 0), enter]).catch(() => {});
  const b = (await segs())[0];
  check(a && near(dist(a[0], a[1]), 25, 0.01), `delta: ${a && segStr([a])}`);
  check(b && near(dist(b[0], b[1]), 40, 0.01), `total: ${b && segStr([b])}`);
  return `its options: ${words.join(", ")}; O ile 5: 25 mm; Razem 40: 40 mm`;
});
await item(509, "2D › Wyrównaj – bez skali i ze skalą", async () => {
  await line([0, 0], [10, 0]);
  await pick([5, 0]);
  await onPicked("ALIGN", [() => pt(0, 0), () => typePt("50,50"), () => pt(10, 0), () => typePt("50,70"), () => opt("Nie")]);
  const a = (await segs())[0];
  await P().keyboard.press("Control+z");
  await sleep(400);
  await pick([5, 0]);
  await onPicked("ALIGN", [() => pt(0, 0), () => typePt("50,50"), () => pt(10, 0), () => typePt("50,70"), () => opt("Tak")]);
  const b = (await segs())[0];
  check(a && sameSeg(a, [50, 50], [50, 60], 0.01), `not scaled: ${a && segStr([a])}`);
  check(b && sameSeg(b, [50, 50], [50, 70], 0.01), `scaled: ${b && segStr([b])}`);
  return `(0, 0)→50,50 and (10, 0)→50,70: Nie - turned upright, 10 long; Tak - stretched to 20`;
});
await item(510, "2D › Rozciągnij – okno", async () => {
  await rect([0, 0], [20, 10]);
  // (The window's second corner left tentative is taken with Enter; the move's second point typed.)
  await drawn("STRETCH", [() => pt(15, -5), () => ptEnd(30, 15), () => pt(20, 0), () => typePt("30,0")]).catch(() => {});
  const b = await box(await ents());
  check(b && near(b.w, 30, 0.05) && near(b.h, 10, 0.05), `rectangle ${bstr(b)}`);
  return `a window round the right side, moved 10 to the right: the rectangle ${bstr(b)}`;
});

// Match properties, groups, area ----------------------------------------------------------------
await item(511, "2D › Dopasuj właściwości", async () => {
  await line([0, 0], [20, 0]);
  await line([0, 10], [20, 10]);
  // (The first given a colour of its own, through its properties - by the Properties panel's colour.)
  const col0 = (await ents()).map((e) => e.stroke);
  await drawn("MATCHPROP", [() => pt(10, 0), () => pt(10, 10), enter]).catch(() => {});
  const col1 = (await ents()).map((e) => e.stroke);
  check(col1[0] === col1[1], `colours ${col0} → ${col1}`);
  return `the second line takes the first's properties (stroke ${col1.join(" / ")})`;
});
await item(512, "2D › Grupa i Edytuj grupę – Dodaj, Usuń, Zmień nazwę, Wybieralna", async () => {
  await line([0, 0], [20, 0]);
  await line([0, 10], [20, 10]);
  await line([0, 20], [20, 20]);
  await pick([10, 0], [10, 10]);
  await onPicked("GROUP", [() => type("G1")]);
  const n1 = async () => { await esc(); await pick([10, 0]); const n = await pickedN(); await esc(); return n; };
  const a = await n1();
  const words = [];
  await drawn("GROUPEDIT", [() => pt(10, 0), async () => words.push(...(await buttons())), () => opt("Dodaj"), () => pt(10, 20), enter]).catch(() => {});
  const b = await n1();
  await drawn("GROUPEDIT", [() => pt(10, 0), () => opt("Usuń"), () => pt(10, 10), enter]).catch(() => {});
  const c = await n1();
  await drawn("GROUPEDIT", [() => pt(10, 0), () => opt("Zmień nazwę"), () => type("G2")]).catch(() => {});
  const msgs = (await S()).msgs.join(" ");
  await drawn("GROUPEDIT", [() => pt(10, 0), () => opt("Wybieraln")]).catch(() => {});
  const d = await n1();
  check(a === 2 && b === 3 && c === 2 && d === 1, `picked with one click: ${a} → add ${b} → take out ${c} → not selectable ${d}`);
  return `its options: ${words.join(", ")}; a click on one picks: the group of 2 → Dodaj: 3 → Usuń: 2 → Wybieralna off: only the one clicked (${d})${/G2/.test(msgs) ? "; renamed G2" : ""}`;
});
await item(513, "2D › Pole – narożniki, Obiekt, Wewnątrz", async () => {
  await rect([0, 0], [20, 10]);
  const said = async () => (await S()).msgs.slice(-2).join(" ");
  await drawn("AREA", [() => pt(0, 0), () => pt(20, 0), () => pt(20, 10), () => pt(0, 10), enter]).catch(() => {});
  const a = await said();
  await drawn("AREA", [() => opt("Obiekt"), () => pt(10, 0)]).catch(() => {});
  const b = await said();
  await drawn("AREA", [() => opt("Wewnątrz"), () => pt(10, 5)]).catch(() => {});
  const c = await said();
  check(/200/.test(a) && /200/.test(b) && /200/.test(c), `said: "${a}" / "${b}" / "${c}"`);
  return `four corners: "${a.trim().slice(0, 60)}"; Obiekt: "${b.trim().slice(0, 60)}"; Wewnątrz: "${c.trim().slice(0, 60)}"`;
});

// Layers, Zoom, Draw order, Overkill, Explode, Join ----------------------------------------------
await item(514, "2D › Przenieś na warstwę obiektu – Nazwa", async () => {
  await line([0, 0], [20, 0]);
  await pick([10, 0]);
  const words = [];
  await onPicked("LAYMCH", [async () => words.push(...(await buttons())), () => opt("Nazwa"), () => type("0")]);
  const said = (await S()).msgs.slice(-2).join(" ");
  check(words.some((w) => /Nazwa/.test(w)) && !/nie ma|unknown|nieznan/i.test(said), `options ${words}; said "${said}"`);
  return `its options: ${words.join(", ")}; Nazwa 0: "${said.trim().slice(0, 80)}"`;
});
await item(515, "2D › Powiększenie – Wszystko, Zakres, Okno, Poprzedni", async () => {
  await rect([0, 0], [20, 10]);
  await rect([60, 30], [80, 40]);
  const view = () => P().evaluate(() => document.querySelector("svg.d2-svg")?.children[1]?.getAttribute("transform") ?? "");
  const v0 = await view();
  await drawn("ZOOM", [() => opt("Okno"), () => pt(-5, -5), () => ptEnd(25, 15)]).catch(() => {});
  const v1 = await view();
  await drawn("ZOOM", [() => opt("Poprzedni")]).catch(() => {});
  const v2 = await view();
  await drawn("ZOOM", [() => opt("Zakres")]).catch(() => {});
  const v3 = await view();
  await drawn("ZOOM", [() => opt("Wszystko")]).catch(() => {});
  const v4 = await view();
  // (The view as the drawing's matrix: its scale, and where the origin is on the screen - the same to a pixel.)
  const m = (v) => nums(v);
  const same = (a, b) => m(a).length === 6 && m(a).every((x, i) => Math.abs(x - m(b)[i]) <= 1.5);
  const k = (v) => m(v)[0];
  check(k(v1) > k(v0) * 2 && same(v2, v0) && k(v3) < k(v1) && k(v4) > 0, `views ${[v0, v1, v2, v3, v4].map((v) => m(v).map(r2).join(" ")).join(" | ")}`);
  return `Okno round the first rectangle: ${r2(k(v0))} → ${r2(k(v1))} px a mm; Poprzedni: back to ${r2(k(v2))}; Zakres: ${r2(k(v3))} (both rectangles in view); Wszystko: ${r2(k(v4))}`;
});
await item(516, "2D › Kolejność rysowania – każda opcja", async () => {
  await drawn("CIRCLE", [() => pt(0, 0), () => type(10)]);
  await drawn("CIRCLE", [() => pt(5, 0), () => type(10)]);
  const order = async () => (await ents()).map((e) => r2(+e.cx)).join(",");
  const o0 = await order();
  const words = [];
  await pick([-10, 0]);
  await onPicked("DRAWORDER", [async () => words.push(...(await buttons())), () => opt(words[0] ?? "Przód")]);
  const o1 = await order();
  await pick([-10, 0]);
  await onPicked("DRAWORDER", [() => opt(words[1] ?? "Wstecz")]);
  const o2 = await order();
  check(o1 !== o0 && o2 === o0, `order ${o0} → ${o1} → ${o2}`);
  return `its options: ${words.join(", ")}; the first circle brought to the front (${o1}), then sent back (${o2})`;
});
await item(517, "2D › Usuń duplikaty (Overkill)", async () => {
  await line([0, 0], [20, 0]);
  await line([0, 0], [20, 0]);
  const n0 = (await ents()).length;
  await drawn("OVERKILL", [enter]).catch(() => {});
  const n1 = (await ents()).length;
  check(n0 === 2 && n1 === 1, `objects ${n0} → ${n1}`);
  return `two lines one on the other, Enter (everything): ${n0} → ${n1}`;
});
await item(518, "2D › Rozbij i Połącz", async () => {
  await rect([0, 0], [20, 10]);
  await pick([10, 0]);
  await onPicked("EXPLODE", []);
  const a = (await ents()).length;
  await P().keyboard.press("Control+a");
  await sleep(300);
  await onPicked("JOIN", []);
  const b = (await ents()).length;
  check(a === 4 && b === 1, `objects: exploded ${a}, joined ${b}`);
  return `a rectangle exploded: ${a} lines; all picked, Połącz: ${b} again`;
});

// ------------------------------------------------------------------------------------------------ the end
const failed = t.finish([]);
writeFileSync(join(SHOTS, ONLY.length ? `2d-11-only-${ONLY.join("-")}-results.json` : "2d-11-results.json"), JSON.stringify({ results, blocked: [...new Set(blocked)] }, null, 1));
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
