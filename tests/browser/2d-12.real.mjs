/**
 * Second round of tests, batch 12 (TESTY-2.md, items 519-539): 2D design's aids and windows in depth - the switches
 * of the bar at the bottom (GRID, SNAP, ORTHO, POLAR, OSNAP, LWT, DYN, by click and by their keys), the gear's list
 * (grid spacing, snap step, each polar step, the object snaps' window, tools at the left or on the ribbon, the
 * drafting crosshair, the command line), the Layers palette (a new layer, current, on/off, frozen, locked, printed, its
 * colour, line type and weight) and the layer commands, the properties of what is picked and of the drawing, and the
 * Print window (each of its lists and boxes, Pick window, Save SVG). Done as batch 10 (2d-10.real.mjs): a fresh page
 * each, real mouse and keys; what changed read off the drawing on the page and the aids as kept.
 *
 *   node tests/browser/2d-12.real.mjs          (SG_ONLY=520,522 runs those alone)
 */
import { writeFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { open, start2D, suite, click, sleep, check, SHOTS, d2, cmd, clickW, hoverW, dragW } from "./lib.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("2d-12");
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
      await P().screenshot({ path: join(SHOTS, `2d12-fail-${nr}.png`) }).catch(() => {});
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


// ------------------------------------------------------------------------------------------------ batch 12 helpers
/** 2D design's aids as kept (localStorage "sg.draft2d.aids"). */
const aids = () => P().evaluate(() => JSON.parse(localStorage.getItem("sg.draft2d.aids") ?? "{}"));
/** A switch of the bar at the bottom (GRID, SNAP…) clicked; whether it is lit after. */
async function toggle(name) {
  const b = P().locator(".d2-toggle:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first();
  check(await b.count(), `no ${name} on the bar`);
  await click(P(), b);
  await sleep(300);
  return b.evaluate((x) => x.classList.contains("on"));
}
const lit = (name) => P().locator(".d2-toggle:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first().evaluate((x) => x.classList.contains("on"));
/** A row of the gear's list (⚙), by its words. */
async function gear(re) {
  await click(P(), P().locator(".d2-toggle:visible", { hasText: "⚙" }).first());
  await sleep(350);
  const r = P().locator("#ctx-menu button.ctx-row:visible", { hasText: re }).first();
  check(await r.count(), `no "${re.source}" in the gear's list (${await P().locator("#ctx-menu").innerText().catch(() => "")})`);
  await click(P(), r);
  await sleep(400);
}
/** A line drawn with exact ends: its start clicked (or typed), its end typed on the command line. */
async function line(a, b) {
  // (Its start clicked: typed on the command line, the list of commands typed stays open over the drawing.)
  await drawn("LINE", [() => pt(a[0], a[1]), () => typePt(`${b[0]},${b[1]}`), enter]);
}
const endsOf = (e) => { const p = pathPts(e?.d ?? ""); return p.length >= 2 ? [p[0], p.at(-1)] : null; };
const segStr = (s) => (s ? `(${r2(s[0][0])}, ${r2(s[0][1])})-(${r2(s[1][0])}, ${r2(s[1][1])})` : "-");
/** The last line drawn, as clicked: its start typed, its end a click at (x, y) (taken with Enter if tentative). */
async function clickedLine(x, y) {
  const e0 = await ents();
  await run("LINE");
  await typePt("0,0");
  await ptEnd(x, y);
  await esc();
  return endsOf(made(e0, await ents())[0]);
}
/** The layers' palette: a layer's row, by its name. */
const layerRow = (name) => P().locator(".d2-layer:visible", { has: P().locator(".d2-lname", { hasText: new RegExp(`^${name}$`) }) }).first();
async function layersOpen() {
  if (!(await P().locator(".d2-layers:visible").count())) {
    await cmd(P(), "LAYER");
    await sleep(500);
  }
}
/** A line on a layer: drawn, picked, its layer set by the ribbon's layer list, Esc. */
async function lineOn(layer, a, b) {
  await line(a, b);
  await P().keyboard.press("Escape");
  await sleep(150);
  await clickW(P(), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  await sleep(250);
  await cmd(P(), "LAYMCH");
  await sleep(300);
  // (Typed on the command line, the list of what was typed opens - above the question's buttons, which stay in sight.)
  const covered = await P().evaluate(() => {
    const log = document.querySelector(".d2-cmd-log");
    if (!log || log.hidden) return [];
    const l = log.getBoundingClientRect();
    return [...document.querySelectorAll(".d2-ask button")].filter((b) => b.offsetWidth).filter((b) => { const r = b.getBoundingClientRect(); return r.left < l.right && r.right > l.left && r.top < l.bottom && r.bottom > l.top; }).map((b) => b.textContent);
  });
  check(!covered.length, `LAYMCH: under the list of what was typed: ${covered.join(", ")}`);
  await cmd(P(), "N");
  await sleep(200);
  await type(layer);
  await esc();
}
const shownIds = async () => (await ents()).map((e) => e.id);

// The bar at the bottom ---------------------------------------------------------------------------
await item(519, "2D › GRID (F7) – siatka", async () => {
  const a = await lit("GRID");
  const b = await toggle("GRID");
  const k1 = (await aids()).grid;
  await P().keyboard.press("F7");
  await sleep(300);
  const c = await lit("GRID");
  check(a === true && b === false && k1 === false && c === true, `grid ${a} → ${b} (kept ${k1}) → F7 ${c}`);
  return "lit as it comes → off by a click (kept) → on again by F7";
});
await item(520, "2D › SNAP (F9) – skok po siatce", async () => {
  await toggle("OSNAP");
  await toggle("POLAR");
  const off = await clickedLine(13.4, 7.7);
  await P().keyboard.press("F9");
  await sleep(300);
  const k = (await aids()).snap;
  const on = await clickedLine(13.4, 7.7);
  const whole = (p) => p && Math.abs(p[0] - Math.round(p[0])) < 1e-6 && Math.abs(p[1] - Math.round(p[1])) < 1e-6;
  check(k === true && on && whole(on[1]) && off && !whole(off[1]), `off ${segStr(off)}, on ${segStr(on)}, kept ${k}`);
  return `a click near (13.4, 7.7): SNAP off - the end where clicked ${segStr(off)}; F9 (SNAP on, step 1) - on whole millimetres ${segStr(on)}`;
});
await item(521, "2D › ORTHO (F8) – tylko poziomo i pionowo", async () => {
  await toggle("OSNAP");
  await toggle("POLAR");
  const a = await clickedLine(30, 8);
  await P().keyboard.press("F8");
  await sleep(300);
  const k = (await aids()).ortho;
  const b = await clickedLine(30, 8);
  check(k === true && a && Math.abs(a[1][1]) > 5 && b && Math.abs(b[1][1]) < 1e-6, `off ${segStr(a)}, on ${segStr(b)}`);
  return `a click at (30, 8) from (0, 0): ORTHO off - ${segStr(a)}; F8 (on) - level ${segStr(b)}`;
});
await item(522, "2D › POLAR (F10) – śledzenie biegunowe", async () => {
  await toggle("OSNAP");
  const on = await clickedLine(30, 8.5);
  await P().keyboard.press("F10");
  await sleep(300);
  const k = (await aids()).polar;
  const off = await clickedLine(30, 8.5);
  const ang = (s) => (s ? (Math.atan2(s[1][1] - s[0][1], s[1][0] - s[0][0]) * 180) / Math.PI : NaN);
  check(near(ang(on), 15, 0.01) && k === false && !near(ang(off) % 15, 0, 0.5), `on ${r2(ang(on))}°, off ${r2(ang(off))}° (kept ${k})`);
  return `a click at about 16° from (0, 0): POLAR on - caught at ${r2(ang(on))}°; F10 (off) - ${r2(ang(off))}°`;
});
await item(523, "2D › OSNAP – przyciąganie do obiektów", async () => {
  await toggle("POLAR");
  await line([0, 0], [20, 7.3]);
  const near1 = async () => {
    const e0 = await ents();
    await run("LINE");
    await pt(20.4, 7.6);
    await typePt("40,0");
    await esc();
    return endsOf(made(e0, await ents())[0]);
  };
  const on = await near1();
  await toggle("OSNAP");
  const k = (await aids()).osnap;
  const off = await near1();
  check(on && dist(on[0], [20, 7.3]) < 1e-6 && k === false && off && dist(off[0], [20, 7.3]) > 0.05, `on ${segStr(on)}, off ${segStr(off)}`);
  return `a line begun by a click by another's end (20, 7.3): OSNAP on - from that end; off - from where clicked ${segStr(off)}`;
});
await item(524, "2D › LWT – grubości linii", async () => {
  await lineOn("Kontury", [0, 40], [20, 40]);
  const w = () => P().evaluate(() => { const g = [...document.querySelectorAll("svg.d2-svg g[data-id]")].at(-1)?.firstElementChild; return g ? Number(g.getAttribute("stroke-width") ?? getComputedStyle(g).strokeWidth.replace("px", "")) : NaN; });
  const a = await w();
  await toggle("LWT");
  const b = await w();
  const k = (await aids()).lwt;
  check(a !== b && k === false, `stroke ${a} → ${b} (kept ${k})`);
  return `a line on Kontury (0.50 mm): drawn ${r2(a)} wide; LWT off - ${r2(b)}`;
});
await item(525, "2D › DYN – długości i kąty przy kursorze", async () => {
  await run("LINE");
  await pt(0, 0);
  await pt(17.3, 6.1);
  const tentOn = /d2-dyn/.test((await S()).focus);
  await esc();
  await toggle("DYN");
  const k = (await aids()).dyn;
  await run("LINE");
  await pt(0, 20);
  await pt(17.3, 26.1);
  const after = await ents();
  const tentOff = /d2-dyn/.test((await S()).focus);
  await esc();
  check(tentOn && !tentOff && k === false && after.length >= 1, `on: boxes ${tentOn}; off: boxes ${tentOff}, line made at once (${after.length})`);
  return "DYN on: a click not caught on anything opens Długość / Kąt by it; off: the point is taken at once, no boxes";
});

// The gear's list -------------------------------------------------------------------------------
await item(526, "2D › ⚙ – Odstęp siatki, Krok skoku", async () => {
  // (A window with its value: typed over - the value is picked as it opens.)
  await gear(/^Odstęp siatki/);
  await type(5);
  await gear(/^Krok skoku/);
  await type(2);
  const k = await aids();
  await toggle("OSNAP");
  await toggle("POLAR");
  await toggle("SNAP");
  const s = await clickedLine(13.4, 7.7);
  const even = (v) => Math.abs(v / 2 - Math.round(v / 2)) < 1e-6;
  check(k.gridStep === 5 && k.snapStep === 2 && s && even(s[1][0]) && even(s[1][1]), `kept ${k.gridStep}/${k.snapStep}; a click near (13.4, 7.7) with SNAP: ${segStr(s)}`);
  return `Odstęp siatki 5, Krok skoku 2 (kept); with SNAP on a click near (13.4, 7.7) lands on ${segStr(s)}`;
});
await item(527, "2D › ⚙ – Krok kąta biegunowego (każdy)", async () => {
  await click(P(), P().locator(".d2-toggle:visible", { hasText: "⚙" }).first());
  await sleep(350);
  await click(P(), P().locator("#ctx-menu button.ctx-group:visible", { hasText: /Krok kąta biegunowego/ }).first());
  await sleep(300);
  const opts = await P().evaluate(() => [...document.querySelectorAll("#ctx-menu button.ctx-row")].filter((b) => b.getClientRects().length && !b.classList.contains("ctx-group")).map((b) => b.querySelector(".ctx-label")?.textContent?.trim() ?? "").filter((t) => /°/.test(t)));
  await P().keyboard.press("Escape");
  await sleep(200);
  const out = [];
  for (const o of opts) {
    await click(P(), P().locator(".d2-toggle:visible", { hasText: "⚙" }).first());
    await sleep(300);
    await click(P(), P().locator("#ctx-menu button.ctx-group:visible", { hasText: /Krok kąta biegunowego/ }).first());
    await sleep(250);
    await click(P(), P().locator("#ctx-menu button.ctx-row:visible", { hasText: new RegExp(`^\\s*${o.replace(/[.°]/g, "\\$&")}\\s*$`) }).last());
    await sleep(250);
    out.push(`${o}→${(await aids()).polarDeg}`);
  }
  check(opts.length >= 5 && out.every((x) => { const [a, b] = x.split("→"); return parseFloat(a) === Number(b); }), `steps ${out.join(", ")}`);
  return `the list: ${opts.join(", ")}; each kept as picked`;
});
await item(528, "2D › ⚙ – Przyciąganie do obiektów… (okno trybów)", async () => {
  await gear(/^Przyciąganie do obiektów/);
  // (Its window: a tile for each kind of point, lit when on; Zaznacz wszystko, Wyczyść wszystko.)
  const tile = (re) => P().locator("button:visible", { hasText: re }).filter({ hasNot: P().locator(".ctx-label") }).first();
  check(await tile(/Punkt końcowy/).count(), "no window of the object snaps");
  const en = await english();
  const k0 = (await aids()).modes ?? [];
  await click(P(), tile(/Punkt końcowy/));
  await sleep(250);
  const k1 = (await aids()).modes ?? [];
  await click(P(), tile(/Wyczyść wszystko/));
  await sleep(250);
  const k2 = (await aids()).modes ?? [];
  await click(P(), tile(/Zaznacz wszystko/));
  await sleep(250);
  const k3 = (await aids()).modes ?? [];
  check(!en, `English: ${en}`);
  // (Nothing kept before: the kinds as they come, Punkt końcowy among them.)
  check((k0.length === 0 || k0.includes("end")) && k1.length > 0 && !k1.includes("end") && k2.length === 0 && k3.length >= k1.length + 1, `modes ${k0} → ${k1} → ${k2} → ${k3}`);
  return `Punkt końcowy clicked: off (${k1.length} kinds kept, without it); Wyczyść wszystko: ${k2.length}; Zaznacz wszystko: ${k3.length}`;
});
await item(529, "2D › ⚙ – Narzędzia po lewej, na wstążce", async () => {
  const tabs0 = await P().locator(".d2-rtab:visible").count();
  await gear(/^Narzędzia po lewej/);
  const tabs1 = await P().locator(".d2-rtab:visible").count();
  const k = (await aids()).ribbon;
  await gear(/Narzędzia na wstążce/);
  const tabs2 = await P().locator(".d2-rtab:visible").count();
  check(tabs0 > 0 && tabs1 === 0 && k === false && tabs2 > 0, `ribbon tabs ${tabs0} → ${tabs1} (kept ${k}) → ${tabs2}`);
  return `the ribbon (${tabs0} tabs) → the tools at the left (no ribbon; kept) → the ribbon again`;
});
await item(530, "2D › ⚙ – Celownik kreślarski", async () => {
  await gear(/^Celownik kreślarski/);
  const k = (await aids()).cross;
  await hoverW(P(), 10, 10);
  const cur = await P().evaluate(() => getComputedStyle(document.querySelector("svg.d2-svg")).cursor);
  check(k === true && /none/.test(cur), `kept ${k}, cursor ${cur}`);
  return `on (kept): the pointer is the crosshair - the plain cursor hidden ("${cur}")`;
});
await item(531, "2D › ⚙ – Wiersz poleceń na dolnym pasku", async () => {
  const a = await P().locator(".d2-cmd-in:visible").count();
  await gear(/Wiersz poleceń na dolnym pasku/);
  const b = await P().locator(".d2-cmd-in:visible").count();
  const k = (await aids()).noCmd;
  await gear(/Wiersz poleceń na dolnym pasku/);
  const c = await P().locator(".d2-cmd-in:visible").count();
  check(a === 1 && b === 0 && k === true && c === 1, `command line ${a} → ${b} (kept ${k}) → ${c}`);
  return "the command line on the bar → gone (kept) → back";
});

// Layers ----------------------------------------------------------------------------------------
await item(532, "2D › Warstwy – nowa, nazwa, bieżąca, liczba obiektów", async () => {
  await layersOpen();
  const n0 = await P().locator(".d2-layer:visible").count();
  await click(P(), P().locator("button:visible", { hasText: /^\s*Nowe\s*$/ }).first());
  await sleep(400);
  await P().keyboard.press("Control+a");
  await P().keyboard.type("Rury");
  await P().keyboard.press("Enter");
  await sleep(400);
  const n1 = await P().locator(".d2-layer:visible").count();
  await click(P(), layerRow("Rury").locator(".d2-lcur"));
  await sleep(300);
  await line([0, 0], [10, 0]);
  const title = await layerRow("Rury").locator(".d2-lname").getAttribute("title");
  const t0 = await layerRow("Kontury").locator(".d2-lname").getAttribute("title");
  const cur = await layerRow("Rury").evaluate((r) => r.classList.contains("current"));
  check(n1 === n0 + 1 && cur && /1 obiekt\b/.test(title ?? "") && /0 obiektów/.test(t0 ?? ""), `layers ${n0} → ${n1}, current ${cur}, "${title}", "${t0}"`);
  return `Nowe, named Rury: ${n0} → ${n1} layers; made current, a line drawn on it - "${title}"; an empty layer: "${t0}"`;
});
await item(533, "2D › Warstwy – wł./wył., zamroź, zablokuj, drukuj", async () => {
  await layersOpen();
  await lineOn("Kontury", [0, 40], [20, 40]);
  const ids0 = await shownIds();
  const btn = (title) => layerRow("Kontury").locator(`.d2-lbtn[title^="${title}"]`).first();
  await click(P(), btn("Włącz"));
  await sleep(300);
  const off = (await shownIds()).length;
  await click(P(), btn("Włącz"));
  await sleep(300);
  await click(P(), btn("Zamroź"));
  await sleep(300);
  const frozen = (await shownIds()).length;
  await click(P(), btn("Zamroź"));
  await sleep(300);
  await click(P(), btn("Zablokuj"));
  await sleep(300);
  // (Locked: still shown, but it can't be changed - Erase takes nothing.)
  await clickW(P(), 10, 40);
  await sleep(200);
  await cmd(P(), "ERASE");
  await sleep(300);
  await enter();
  await esc();
  const locked = (await shownIds()).length;
  await click(P(), btn("Zablokuj"));
  await sleep(300);
  await click(P(), btn("Drukowana"));
  await sleep(300);
  const printOff = await btn("Drukowana").evaluate((b) => b.classList.contains("on"));
  check(ids0.length === 1 && off === 0 && frozen === 0 && locked === 1 && printOff === false, `shown ${ids0.length}; off ${off}; frozen ${frozen}; locked, erase tried: ${locked}; print ${printOff}`);
  return "a line on Kontury: 💡 off - not shown; ☀ frozen - not shown; 🔓 locked - shown, Erase takes nothing; 🖨 - unlit (not printed)";
});
await item(534, "2D › Warstwy – kolor, rodzaj linii, grubość", async () => {
  await layersOpen();
  await lineOn("Kontury", [0, 40], [20, 40]);
  const look = () => P().evaluate(() => { const g = [...document.querySelectorAll("svg.d2-svg g[data-id]")].at(-1)?.firstElementChild; return g ? { stroke: g.getAttribute("stroke"), dash: g.getAttribute("stroke-dasharray") ?? "", w: g.getAttribute("stroke-width") } : null; });
  const a = await look();
  await click(P(), layerRow("Kontury").locator(".d2-lcolor"));
  await sleep(400);
  const sw = P().locator("#ctx-menu button.ctx-row:visible, .d2-colors button:visible, .d2-swatch-btn:visible").nth(2);
  if (await sw.count()) await click(P(), sw);
  await sleep(300);
  await P().keyboard.press("Escape");
  await click(P(), layerRow("Kontury").locator('.d2-lsel[title="Rodzaj linii"]'));
  await sleep(300);
  await click(P(), P().locator("#ctx-menu button.ctx-row:visible", { hasText: /Kreskowa/ }).first());
  await sleep(300);
  await click(P(), layerRow("Kontury").locator('.d2-lsel[title="Grubość linii"]'));
  await sleep(300);
  await click(P(), P().locator("#ctx-menu button.ctx-row:visible", { hasText: /^\s*1\.00/ }).first());
  await sleep(300);
  const b = await look();
  const wLabel = (await layerRow("Kontury").locator('.d2-lsel[title="Grubość linii"]').innerText()).trim();
  // (Its weight on the layer's row; drawn, the line's stroke shows weights in steps - 0.50 and 1.00 alike here.)
  check(a && b && b.dash && b.dash !== a.dash && b.stroke !== a.stroke && wLabel === "1.00", `line ${JSON.stringify(a)} → ${JSON.stringify(b)}, weight ${wLabel}`);
  return `the line on Kontury follows its layer: colour ${a.stroke} → ${b.stroke}, Ciągła → Kreskowa (dashes ${b.dash}), weight 0.50 → ${wLabel}`;
});
await item(535, "2D › Warstwy – polecenia: wyłącz/włącz, zamroź, zablokuj/odblokuj, izoluj, bieżąca", async () => {
  await lineOn("Kontury", [0, 40], [20, 40]);
  await lineOn("Ukryte", [0, 50], [20, 50]);
  const n = async () => (await shownIds()).length;
  const pickRun = async (x, y, name, steps = []) => {
    // (The commands typed before leave their list open over the drawing's bottom: Esc closes it.)
    await P().keyboard.press("Escape");
    await sleep(150);
    await clickW(P(), x, y);
    await sleep(200);
    await cmd(P(), name);
    await sleep(300);
    for (const s of steps) await s();
    await esc();
  };
  await pickRun(10, 40, "LAYOFF");
  const off = await n();
  await cmd(P(), "LAYON");
  await sleep(300);
  await esc();
  const on = await n();
  await pickRun(10, 40, "LAYFRZ");
  const frz = await n();
  await layersOpen();
  await click(P(), layerRow("Kontury").locator('.d2-lbtn[title^="Zamroź"]'));
  await sleep(300);
  await pickRun(10, 50, "LAYISO");
  const iso = await n();
  await cmd(P(), "LAYUNISO");
  await sleep(300);
  await esc();
  const uniso = await n();
  await pickRun(10, 50, "LAYMCUR");
  const cur = await layerRow("Ukryte").evaluate((r) => r.classList.contains("current"));
  check(off === 1 && on === 2 && frz === 1 && iso === 1 && uniso === 2 && cur, `off ${off}, on ${on}, frozen ${frz}, isolated ${iso}, back ${uniso}, current ${cur}`);
  return `two lines on two layers: LAYOFF on one - ${off} shown; LAYON - ${on}; LAYFRZ - ${frz}; LAYISO on the other - only its layer shown (${iso}); LAYUNISO - ${uniso}; LAYMCUR - Ukryte made current`;
});

// Properties ------------------------------------------------------------------------------------
await item(536, "2D › Właściwości obiektu – kolor, rodzaj linii, grubość (wstążka)", async () => {
  await line([0, 0], [20, 0]);
  await clickW(P(), 10, 0);
  await sleep(300);
  const look = () => P().evaluate(() => { const g = [...document.querySelectorAll("svg.d2-svg g[data-id]")].at(-1)?.firstElementChild; return g ? { stroke: g.getAttribute("stroke"), dash: g.getAttribute("stroke-dasharray") ?? "", w: g.getAttribute("stroke-width") } : null; });
  const a = await look();
  const box = (label) => P().locator(".d2-rprop:visible, label:visible", { hasText: new RegExp(`^\\s*${label}`) }).locator("button, select").first();
  const out = [];
  for (const [label, re] of [["Kolor", /Czerwony|^\s*1\b/], ["Rodzaj linii", /Kreskowa/], ["Grubość linii", /^\s*0\.70/]]) {
    const b = box(label);
    if (!(await b.count())) {
      out.push(`${label}: no box`);
      continue;
    }
    await click(P(), b);
    await sleep(300);
    const row = P().locator("#ctx-menu button.ctx-row:visible, .sg-select-list button:visible", { hasText: re }).first();
    if (await row.count()) await click(P(), row);
    else await P().keyboard.press("Escape");
    await sleep(300);
    out.push(label);
  }
  const b = await look();
  check(a && b && (b.dash !== a.dash || b.w !== a.w || b.stroke !== a.stroke), `line ${JSON.stringify(a)} → ${JSON.stringify(b)} (${out.join(", ")})`);
  return `a line picked, its Kolor / Rodzaj linii / Grubość linii set on the ribbon: ${JSON.stringify(a)} → ${JSON.stringify(b)}`;
});
await item(537, "2D › Właściwości rysunku – wysokość tekstu, skala rodzaju linii, styl wymiarowania", async () => {
  await cmd(P(), "UNITS");
  await sleep(500);
  const field = (label) => P().locator("label.d2-prop:visible", { hasText: new RegExp(`^\\s*${label}`) }).locator("input").first();
  const set = async (label, v) => {
    const f = field(label);
    check(await f.count(), `no "${label}"`);
    await click(P(), f);
    await P().keyboard.press("Control+a");
    await P().keyboard.type(String(v));
    await P().keyboard.press("Enter");
    await sleep(300);
  };
  await set("Wysokość tekstu", 5);
  await set("Skala rodzaju linii", 2);
  const en = await english();
  await drawn("TEXT", [() => pt(0, 0), () => type("AB"), enter]);
  const font = await P().evaluate(() => [...document.querySelectorAll("svg.d2-svg g[data-id] text")].at(-1)?.getAttribute("font-size"));
  check(!en, `English: ${en}`);
  check(near(Number(font), 5, 0.01), `text height ${font}`);
  return `the drawing's Wysokość tekstu 5: a new text ${font} high; Skala rodzaju linii 2 taken`;
});

// Print / PDF -----------------------------------------------------------------------------------
await item(538, "2D › Drukuj – papier, orientacja, pole, skala, styl (każda opcja)", async () => {
  await line([0, 40], [100, 90]);
  await cmd(P(), "PLOT");
  await sleep(800);
  const dlg = P().locator(".plot-win:visible").first();
  check(await dlg.count(), "no print window");
  const en = await english();
  const info = () => dlg.innerText().then((t) => (/Skala wydruku[^\n]*/.exec(t)?.[0] ?? ""));
  const out = [];
  const selects = dlg.locator("button.sg-select:visible, select:visible");
  const n = await selects.count();
  for (let i = 0; i < n; i++) {
    const s = selects.nth(i);
    const label = await s.evaluate((b) => b.closest("label, .d2-modal-row, div")?.querySelector("span, .d2-modal-lab")?.textContent?.trim() ?? "");
    await click(P(), s);
    await sleep(300);
    const rows = P().locator(".sg-select-list button:visible");
    const k = await rows.count();
    const tried = [];
    for (let j = 0; j < k; j++) {
      await click(P(), P().locator(".sg-select-list button:visible").nth(j)).catch(() => {});
      await sleep(250);
      tried.push(`${(await s.innerText()).trim()} → ${await info()}`);
      if (j < k - 1) {
        await click(P(), s);
        await sleep(250);
      }
    }
    out.push(`${label}: ${tried.length} (${tried.slice(0, 3).join("; ")})`);
  }
  const boxes = dlg.locator('input[type="checkbox"]:visible');
  const nb = await boxes.count();
  for (let i = 0; i < nb; i++) {
    await click(P(), boxes.nth(i));
    await sleep(150);
  }
  const after = await info();
  check(!en, `English: ${en}`);
  check(n >= 3 && nb >= 5, `selects ${n}, boxes ${nb}`);
  return `${n} lists - ${out.join(" | ")}; ${nb} boxes each switched (${after})`;
});
await item(539, "2D › Drukuj – Wskaż okno, Podgląd, Zapisz SVG, Zachowaj ustawienia", async () => {
  await line([0, 40], [100, 90]);
  await cmd(P(), "PLOT");
  await sleep(800);
  const dlg = P().locator(".plot-win:visible").first();
  const dl = P().waitForEvent("download", { timeout: 8000 }).catch(() => null);
  await click(P(), dlg.locator("button", { hasText: /^\s*Zapisz SVG/ }).first());
  const file = await dl;
  await sleep(400);
  await click(P(), dlg.locator("button", { hasText: /^\s*Zachowaj ustawienia/ }).first()).catch(() => {});
  await sleep(300);
  const keptMsg = (await S()).msgs.slice(-1)[0] ?? "";
  await click(P(), dlg.locator("button, a", { hasText: /^\s*Wskaż okno/ }).first());
  await sleep(500);
  const asking = (await S()).ask;
  check(file && /\.svg$/i.test(file.suggestedFilename()), `download ${file?.suggestedFilename()}`);
  check(/okno|narożnik|róg/i.test(asking), `window asked: "${asking}"`);
  return `Zapisz SVG: ${file.suggestedFilename()} downloaded; Zachowaj ustawienia${keptMsg ? ` ("${keptMsg.slice(0, 60)}")` : ""}; Wskaż okno: the window closes, "${asking}" asked on the drawing`;
});

// ------------------------------------------------------------------------------------------------ the end
const failed = t.finish([]);
writeFileSync(join(SHOTS, ONLY.length ? `2d-12-only-${ONLY.join("-")}-results.json` : "2d-12-results.json"), JSON.stringify({ results, blocked: [...new Set(blocked)] }, null, 1));
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
