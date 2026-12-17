/**
 * Second round of tests, batch 2 (TESTY-2.md, items 51-100): the S Pen on a tablet (1280 x 800). The pen is the
 * browser's own pen (CDP mouse events with pointerType "pen": touching, sliding, hovering) and fingers are real
 * touches (touch.mjs) - the palm resting while the pen draws, a finger while "pen only" is on. The side button
 * comes from the Android app, not from the browser (android/ MainActivity: PenWebView and S Pen Remote): it is
 * given the way that app gives it, by calling window.sgPenButton / sgPenRemote / sgNativeHover, with the page made
 * to look like the app's (window.SGAndroid). Settings are changed by pen taps in More › Ustawienia aplikacji.
 *
 *   node tests/browser/pen-02.real.mjs            (SG_ONLY=51,70 runs those items alone)
 */
import { writeFileSync } from "node:fs";
import { suite, check, sleep, SHOTS } from "./lib.mjs";
import { openTouch, outside, TABLET } from "./touch.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("pen-02");
const results = [];

let T = null;
let seenErrors = 0;
/** The app on a tablet, as the Android app shows it (or as a plain browser does: `browser`), the start window closed by the pen. */
async function device(o = {}) {
  if (T) await T.browser.close();
  T = await openTouch({ view: TABLET, init: o.browser ? undefined : () => { window.SGAndroid = {}; } });
  seenErrors = 0;
  t.use(T.page);
  await T.page.waitForSelector(".library-close", { state: "visible", timeout: 30000 });
  await sleep(700);
  await T.penTap(".library-close");
  const ask = T.page.locator(".tutorial-ask button").first();
  try {
    await ask.waitFor({ state: "visible", timeout: 2500 });
    await T.penTap(ask);
  } catch {
    // (Asked once only.)
  }
  await sleep(400);
}

async function item(nr, name, fn) {
  if (ONLY.length && !ONLY.includes(nr)) return;
  let note = "";
  const ok = await t.step(`${nr}`, name, async () => {
    try {
      if (process.env.SG_SHOT == nr) await page().screenshot({ path: `${process.env.SG_SHOT_DIR ?? "/tmp"}/before-${nr}.png` });
      note = (await fn()) ?? "";
    } catch (e) {
      if (process.env.SG_SHOT_DIR) await page().screenshot({ path: `${process.env.SG_SHOT_DIR}/fail-${nr}.png` }).catch(() => {});
      // A failed item must not leave App settings open over the next ones.
      const x = page().locator(".app-settings .library-close:visible").first();
      if (await x.count()) await T.penTap(x).catch(() => {});
      throw e;
    }
    const errs = T.errors.slice(seenErrors);
    check(!errs.length, `page errors: ${errs.join("; ")}`);
    return note;
  });
  seenErrors = T.errors.length;
  results.push({ nr, name, ok, note });
}
const need = (...nrs) => !ONLY.length || nrs.some((n) => ONLY.includes(n));

const page = () => T.page;
const st = () => page().evaluate(() => { const s = window.sg.state(); return { tool: s.tool, steps: s.steps, errors: s.errors, selection: s.selection, bodies: s.bodies.length }; });
const cam = () => page().evaluate(() => { const c = window.sg.app.view.cam; return { d: c.distance, az: c.azimuth, el: c.elevation, t: c.target.toArray() }; });
const turned = (a, b) => Math.abs(a.az - b.az) > 1e-3 || Math.abs(a.el - b.el) > 1e-3;
const moved = (a, b) => Math.hypot(...a.t.map((v, i) => v - b.t[i]));
const w2s = (x, y, z = 0) =>
  page().evaluate(([x, y, z]) => {
    const c = window.sg.app.view.cam;
    const cam = c.ortho ? c.orthoCam : c.persp;
    cam.updateMatrixWorld();
    const v = cam.position.clone().set(x, y, z).project(cam);
    const r = document.querySelector("canvas#view").getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }, [x, y, z]);
const mid = () => page().evaluate(() => { const c = document.querySelector("canvas#view").getBoundingClientRect(); return { x: c.left + c.width / 2, y: c.top + c.height * 0.45 }; });
/** A bit of the drawing with nothing on it (and no bar or window over it). */
const EMPTY = async () => {
  const p = await page().evaluate(() => {
    for (const [fx, fy] of [[0.78, 0.7], [0.3, 0.75], [0.8, 0.3], [0.25, 0.3]]) {
      const x = innerWidth * fx, y = innerHeight * fy;
      if (document.elementFromPoint(x, y)?.id === "view") return { x, y };
    }
    return null;
  });
  check(p, "no empty bit of drawing on the screen");
  return p;
};
const word = (name) => page().locator("button.sn-word:visible, button.sn-end-btn:visible", { hasText: new RegExp(`^\\s*${name}\\s*(?:▾|BETA)?\\s*$`) }).first();
const topBtn = (n) => page().locator("button.text-btn:visible", { hasText: new RegExp(`^\\s*${n}\\s*$`) }).first();
const menuItem = (re) => page().locator(".menu button:visible", { hasText: re }).first();
const banner = () => page().evaluate(() => [...document.querySelectorAll("#sketch-dof")].filter((e) => e.getClientRects().length).map((e) => e.innerText.replace(/\s+/g, " ").trim()).join(" | "));
const radialShown = () => page().evaluate(() => [...document.querySelectorAll(".radial-wheel")].some((e) => e.getClientRects().length));
const ctxShown = () => page().evaluate(() => !!document.querySelector("#ctx-menu")?.getClientRects().length && document.querySelectorAll("#ctx-menu button").length > 0);
const hovered = () => page().evaluate(() => JSON.stringify(window.sg.app.hover ?? null));
const loupeShown = () => page().evaluate(() => { const l = document.querySelector("canvas.loupe"); return !!l && !l.hidden; });
/** A point of the radial menu's back (outside the wheel), tapped by the pen to close it. */
async function closeRadial() {
  if (!(await radialShown())) return;
  const pt = await page().evaluate(() => {
    for (let y = 20; y < innerHeight - 20; y += 20) for (let x = 20; x < innerWidth - 20; x += 20) if (document.elementFromPoint(x, y)?.classList.contains("radial-back")) return { x, y };
    return null;
  });
  check(pt, "no place beside the radial menu to tap");
  await T.penTapAt(pt.x, pt.y);
  await sleep(400);
}
/** The menu a right-click opens, closed by the pen beside it. */
async function closeCtx() {
  if (!(await ctxShown())) return;
  const e = await EMPTY();
  await T.penTapAt(e.x, e.y);
  await sleep(400);
}
/** The top face of the solid, at its middle (read off the solid: a round on its edge makes it smaller). */
const TOP = async () => {
  const c = await page().evaluate(() => {
    const b = window.sg.bodies()[0];
    if (!b) return null;
    const v = (p) => (Array.isArray(p) ? p : [p.x, p.y, p.z]);
    const f = window.sg.faces(b.id).filter((f) => f.normal && v(f.normal)[2] > 0.99).sort((a, b) => v(b.center)[2] - v(a.center)[2])[0];
    return f ? v(f.center) : null;
  });
  check(c, "no top face");
  return w2s(c[0], c[1], c[2]);
};

// The side button, as the Android app passes it on (its coordinates are the app's pixels: the page's here, width 1280).
const W = TABLET.width;
const btn = (kind, x, y, w = W) => page().evaluate(([k, x, y, w]) => window.sgPenButton(k, x, y, w), [kind, x, y, w]);
const remote = (kind, dx = 0, dy = 0) => page().evaluate(([k, dx, dy]) => window.sgPenRemote(k, dx, dy), [kind, dx, dy]);
async function buttonTap(x, y) {
  await btn("touch-down", x, y);
  await sleep(60);
  await btn("touch-up", x, y);
  await sleep(500);
}
async function buttonDrag(x, y, dx, dy) {
  await btn("touch-down", x, y);
  for (let i = 1; i <= 10; i++) {
    await btn("touch-move", x + (dx * i) / 10, y + (dy * i) / 10);
    await sleep(16);
  }
  await btn("touch-up", x + dx, y + dy);
  await sleep(400);
}

// Settings, by pen taps: More › Ustawienia aplikacji › Sterowanie.
async function appSettings() {
  await T.penTap(topBtn("Więcej"));
  await sleep(400);
  await T.penTap(menuItem(/^Ustawienia aplikacji/));
  await sleep(600);
  await T.penTap(page().locator(".app-settings .aps-tab:visible", { hasText: /^\s*Sterowanie\s*$/ }).first());
  await sleep(300);
}
async function closeSettings() {
  await T.penTap(".app-settings .library-close");
  await sleep(400);
}
/** Scrolls the settings window with a finger until the thing is wholly on the screen. */
async function reach(loc) {
  for (let i = 0; i < 10; i++) {
    // Where the thing is against what its scrolling box shows (else the window's own edge, then the screen).
    const r = await loc.evaluate((el) => {
      let s = el.parentElement;
      while (s && !(s.scrollHeight > s.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement;
      const b = el.getBoundingClientRect();
      const v = (s ?? el.closest(".app-settings") ?? document.body).getBoundingClientRect();
      return { top: b.top, bottom: b.bottom, vt: Math.max(0, v.top), vb: Math.min(innerHeight, v.bottom), x: v.left + v.width / 2 };
    });
    if (r.top >= r.vt && r.bottom <= r.vb - 2) return;
    const up = r.bottom > r.vb - 2;
    const a = r.vt + (r.vb - r.vt) * 0.75, b = r.vt + (r.vb - r.vt) * 0.25;
    await T.swipe(r.x, up ? a : b, r.x, up ? b : a, { steps: 10, wait: 30 });
    await sleep(500);
  }
}
const tapIn = async (loc) => { await reach(loc); await T.penTap(loc); };
const nav = (label) => page().locator(".app-settings .pop-nav:visible", { hasText: label }).first();
/** One of the S Pen button's gestures set to a choice: S Pen › At the screen / From afar › the gesture › the choice. */
async function penSet(group, gesture, choice) {
  await appSettings();
  await tapIn(nav(/^S Pen/));
  await sleep(300);
  await tapIn(nav(group));
  await sleep(300);
  await tapIn(nav(gesture));
  await sleep(300);
  await tapIn(page().locator(".app-settings .choice-row:visible", { hasText: new RegExp(`^\\s*${choice.replace(/[()]/g, "\\$&")}\\s*$`) }).first());
  await sleep(300);
  await closeSettings();
  return page().evaluate(() => localStorage.getItem("supergeometry.penButton"));
}
/** A row of buttons on Sterowanie (Rysuje tylko rysik, Lupa…) set by a pen tap. */
async function segSet(label, choice) {
  await appSettings();
  const row = page().locator(".app-settings .seg-setting:visible", { hasText: label }).first();
  await reach(row);
  await T.penTap(row.locator(".seg-btn", { hasText: new RegExp(`^\\s*${choice}\\s*$`) }).first());
  await sleep(300);
  await closeSettings();
}
const KEYS = { tap: "Dotknięcie z wciśniętym przyciskiem", drag: "Przeciąganie z wciśniętym przyciskiem", hover: "Naciśnięcie przycisku nad ekranem", click1: "Jedno naciśnięcie", click2: "Dwa naciśnięcia", click3: "Trzy naciśnięcia", hold: /^Przytrzymanie/, wave: "Przytrzymaj i machnij" };
const NEAR = "Przy ekranie";
const AFAR = "Z daleka";

/** Into a new XY sketch with the rectangle tool, all by pen. */
let opened = null;
async function sketchRect() {
  opened = (await st()).steps;
  await T.penTap(word("Szkic"));
  await sleep(600);
  // (Seen from the top with the solid in front, Szkic goes straight onto its face - no planes to choose from.)
  const xy = page().locator("button.sn-verb:visible", { hasText: /^XY$/ }).first();
  if (await xy.count()) await T.penTap(xy);
  await sleep(1500);
  check((await st()).tool === "sketch", "Szkic did not open a sketch");
  await T.penTap(word("Rysuj"));
  await sleep(400);
  await T.penTap(page().locator(".sn-sheet button.sn-word:visible", { hasText: /^\s*Prostokąt/ }).first());
  await sleep(400);
}
const leave = async () => {
  // Wyjdź on the bottom line - the one on the screen (a copy may sit off it, in a sheet that is shut). With a drawing
  // tool on and nothing drawn the line has only its ✓ in Wyjdź's place: that first.
  for (let k = 0; k < 3 && (await st()).tool === "sketch"; k++) {
    const all = page().locator("button.sn-word:visible, button.sn-end-btn:visible", { hasText: /^\s*Wyjdź\s*$/ });
    let exit = null;
    for (let i = 0; i < (await all.count()); i++) {
      const b = await all.nth(i).boundingBox();
      if (b && b.x >= 0 && b.y >= 0 && b.x + b.width <= W && b.y + b.height <= TABLET.height) { exit = all.nth(i); break; }
    }
    await T.penTap(exit ?? page().locator("button.sn-done:visible").first());
    await sleep(exit ? 1200 : 500);
  }
  // A sketch only for trying the pen out is taken back by Undo (a pen tap): its shapes would lie on the solid's top face
  // and be picked in its place later on.
  if (opened !== null && (await st()).steps > opened) {
    await T.penTap("#undo-btn");
    await sleep(600);
  }
  opened = null;
};

// ============================================================================ the pen itself (the Android app's page)
await device();

await item(51, "Rysik › dotknięcie przycisków paska (Szkic › XY)", async () => {
  await T.penTap(word("Szkic"));
  await sleep(600);
  // (Seen from the top with the solid in front, Szkic goes straight onto its face - no planes to choose from.)
  const xy = page().locator("button.sn-verb:visible", { hasText: /^XY$/ }).first();
  if (await xy.count()) await T.penTap(xy);
  await sleep(1500);
  check((await st()).tool === "sketch", "Szkic did not open a sketch");
  const a = await st();
  check(a.tool === "sketch", `no sketch (tool ${a.tool})`);
  return "the pen's taps on Szkic and XY: a sketch on XY";
});

await item(52, "Rysik › prostokąt dwoma dotknięciami rysika", async () => {
  await T.penTap(word("Rysuj"));
  await sleep(400);
  await T.penTap(page().locator(".sn-sheet button.sn-word:visible", { hasText: /^\s*Prostokąt/ }).first());
  await sleep(400);
  const m = await mid();
  await T.penTapAt(m.x - 80, m.y - 60);
  await sleep(250);
  await T.penTapAt(m.x + 80, m.y + 60);
  await sleep(700);
  const b = await banner();
  check(/Brakuje 4 wymiar/.test(b), `no rectangle (${b})`);
  return `Rysuj › Prostokąt, two pen taps: a rectangle ("${b}")`;
});

await item(53, "Rysik › wymiar wpisany rysikiem na klawiaturze ekranowej", async () => {
  const key = (k) => page().locator("[class*=numpad] button:visible", { hasText: new RegExp(`^\\s*${k}\\s*$`) }).first();
  check(await key("↵").count(), "no number pad");
  for (let i = 0; i < 4; i++) await T.penTap(key("⌫"));
  await T.penTap(key("6"));
  await T.penTap(key("0"));
  await T.penTap(key("↵"));
  await sleep(700);
  const b = await banner();
  check(/Brakuje 3 wymiar/.test(b), `the width was not set (${b})`);
  return `⌫ ×4, 6, 0, ↵ by pen taps: "${b}"`;
});

await item(56, "Rysik › Wyjdź, strzałka kształtu pociągnięta rysikiem: bryła", async () => {
  // (The line drawn above may close no shape: the rectangle is the shape, picked as the sketch closes.)
  await leave();
  const a0 = await st();
  check(a0.tool !== "sketch", `still in the sketch (${a0.tool})`);
  const tip = await page().evaluate(() => { const tl = window.sg.app.tool; const g = tl.handle?.grabPoint(); const r = window.sg.app.view.canvas.getBoundingClientRect(); return g ? { x: r.left + g[0], y: r.top + g[1] } : null; });
  check(tip, `no arrow on the shape (picked: ${JSON.stringify(a0.selection)})`);
  await T.penDrag(tip.x, tip.y, tip.x, tip.y - 100, { steps: 16 });
  await sleep(1200);
  await T.penTap(page().locator("button.sn-done:visible").first());
  await sleep(2000);
  const a = await st();
  check(a.bodies === 1 && !a.errors.length, `bodies ${a.bodies} ${a.errors.join(";")}`);
  return `Wyjdź; the arrow's head dragged 100 px up by the pen; ✓: a solid (steps ${a0.steps} → ${a.steps})`;
});

await item(57, "Rysik › unoszenie nad ścianą podświetla ją (bez dotknięcia)", async () => {
  const e = await EMPTY();
  await T.penHover(e.x, e.y);
  await sleep(300);
  const h0 = await hovered();
  const f = await TOP();
  await T.penHover(f.x, f.y);
  await sleep(400);
  const h1 = await hovered();
  const s = await st();
  check(/face/.test(h1), `nothing lit under the hovering pen (${h0} → ${h1})`);
  check(!s.selection.length, "the hover picked something");
  return `the pen hovering over the top face lights it (${h1.slice(0, 60)}), nothing picked`;
});

await item(58, "Rysik › dotknięcie ściany zaznacza ją, pustego miejsca odznacza", async () => {
  const f = await TOP();
  await T.penTapAt(f.x, f.y);
  await sleep(700);
  const a = await st();
  const e = await EMPTY();
  await T.penTapAt(e.x, e.y);
  await sleep(500);
  const b = await st();
  check(a.selection.some((x) => x.kind === "face"), `not a face: ${JSON.stringify(a.selection)}`);
  check(!b.selection.length, `still picked: ${JSON.stringify(b.selection)}`);
  return "a pen tap on the top face picks it; on nothing: nothing picked";
});

await item(59, "Rysik › przeciągnięcie po pustym miejscu: zaznaczenie ramką (nie obrót)", async () => {
  const c0 = await cam();
  const f = await TOP();
  // A box round the whole solid: from well left and above it to well right and below.
  const a = { x: f.x - 230, y: f.y - 140 };
  const b = { x: f.x + 230, y: f.y + 200 };
  const ok = await page().evaluate(([a, b]) => document.elementFromPoint(a.x, a.y)?.id === "view" && document.elementFromPoint(b.x, b.y)?.id === "view", [a, b]);
  check(ok, "the box's corners are not on the drawing");
  let shown = false;
  await T.penDrag(a.x, a.y, b.x, b.y, { steps: 14, during: async () => (shown = await page().evaluate(() => [...document.querySelectorAll("div")].some((d) => d.style.border && d.style.width && d.getClientRects().length && /marquee|box/i.test(d.className)))) });
  await sleep(600);
  const c1 = await cam();
  const s = await st();
  const e = await EMPTY();
  await T.penTapAt(e.x, e.y);
  await sleep(400);
  check(!turned(c0, c1), "the pen's drag turned the view");
  check(s.selection.length > 0, "the box picked nothing");
  return `the pen dragged over nothing: a box (${shown ? "drawn" : "not seen while dragging"}), ${s.selection.length} picked (${[...new Set(s.selection.map((x) => x.kind))].join(", ")}); the view still`;
});

await item(60, "Rysik › odrzucanie dłoni: palec przesuwany w czasie pociągnięcia rysikiem nic nie robi", async () => {
  const c0 = await cam();
  const s0 = await st();
  const e = await EMPTY();
  // The pen down, then the palm lands and slides while the pen draws a box.
  await T.penDown(e.x - 200, e.y - 150);
  await sleep(40);
  await T.touchStart([[e.x + 120, e.y + 60]]);
  for (let i = 1; i <= 10; i++) {
    await T.penMove(e.x - 200 + i * 10, e.y - 150 + i * 6);
    await T.touchMove([[e.x + 120 + i * 12, e.y + 60 - i * 8]]);
    await sleep(16);
  }
  await T.touchEnd();
  await T.penUp(e.x - 100, e.y - 90);
  await sleep(500);
  const c1 = await cam();
  const s1 = await st();
  check(!turned(c0, c1) && moved(c0, c1) < 0.01 && Math.abs(c0.d - c1.d) < 1e-3, "the palm moved the view");
  check(s1.steps === s0.steps, "something was made");
  return "pen down, a palm landing and sliding 120 px meanwhile: the view did not move, the pen's box went on";
});

await item(61, "Rysik › dłoń oparta przed rysikiem: rysik działa, dłoń puszczona", async () => {
  const e = await EMPTY();
  const c0 = await cam();
  await T.touchStart([[e.x + 100, e.y + 40]]);
  await sleep(150);
  const f = await TOP();
  await T.penTapAt(f.x, f.y);
  await sleep(300);
  // The palm slides a little and lifts: no turn, no tap of its own.
  for (let i = 1; i <= 6; i++) { await T.touchMove([[e.x + 100 + i * 10, e.y + 40]]); await sleep(16); }
  await T.touchEnd();
  await sleep(500);
  const c1 = await cam();
  const s = await st();
  check(s.selection.some((x) => x.kind === "face"), `the pen's tap did not pick the face: ${JSON.stringify(s.selection)}`);
  check(!turned(c0, c1), "the palm turned the view after the pen");
  await T.penTapAt(e.x, e.y);
  await sleep(400);
  return "a palm resting, then the pen taps the face: the face picked; the palm sliding and lifting did nothing";
});

await item(62, "Rysik › dłoń oparta, rysik unosi się nad ekranem: dłoń nie obraca widoku", async () => {
  const e = await EMPTY();
  const c0 = await cam();
  await T.touchStart([[e.x + 60, e.y + 40]]);
  await sleep(100);
  await T.penHover(e.x - 200, e.y - 100);
  await T.penHover(e.x - 190, e.y - 95);
  for (let i = 1; i <= 8; i++) { await T.touchMove([[e.x + 60 + i * 12, e.y + 40 - i * 6]]); await sleep(16); }
  await T.touchEnd();
  await sleep(400);
  const c1 = await cam();
  check(!turned(c0, c1), "the resting palm turned the view while the pen hovered");
  return "a palm on the screen while the pen hovers: let go of, its sliding turns nothing";
});

await item(63, "Rysik › przytrzymanie rysika na ścianie: jej menu", async () => {
  const f = await TOP();
  await T.penDown(f.x, f.y);
  await sleep(900);
  await T.penUp(f.x, f.y);
  await sleep(500);
  const r = await radialShown();
  const c = await ctxShown();
  const s = await st();
  await closeRadial();
  await closeCtx();
  check(r || c, "nothing opened by holding the pen on the face");
  check(s.selection.some((x) => x.kind === "face"), "the face is not picked");
  const e = await EMPTY();
  await T.penTapAt(e.x, e.y);
  await sleep(300);
  return `the pen held still 0.9 s on the face: it is picked, ${r ? "the radial menu" : "its menu"} opens`;
});

await item(54, "Rysik › linia: dotknięcie z poślizgiem końcówki (10 px) to wciąż dotknięcie", async () => {
  // (In a sketch of its own, after the solid: lines that close no shape.)
  await sketchRect();
  await T.penTap(word("Rysuj"));
  await sleep(400);
  await T.penTap(page().locator(".sn-sheet button.sn-word:visible", { hasText: /^\s*Linia/ }).first());
  await sleep(400);
  const m = await mid();
  const c0 = await cam();
  const n0 = +((await banner()).match(/\d+/)?.[0] ?? 0);
  // First point: the tip lands and slides 10 px before it lifts (a hard tip on glass).
  await T.penDrag(m.x - 200, m.y + 120, m.x - 190, m.y + 120, { steps: 4 });
  await sleep(250);
  await T.penTapAt(m.x - 60, m.y + 160);
  await sleep(500);
  const b = await banner();
  const c1 = await cam();
  check(!turned(c0, c1), "the view turned");
  check(+(b.match(/\d+/)?.[0] ?? 0) >= n0 + 4, `no line drawn (${n0} → ${b})`);
  return `Linia: a tap slid 10 px, then a tap: a line ("${b}"), the view still`;
});

await item(55, "Rysik › szybkie krótkie pociągnięcie (30 px w 0,2 s) liczy się jako dotknięcie", async () => {
  const m = await mid();
  const b0 = await banner();
  await T.penDrag(m.x + 140, m.y + 160, m.x + 170, m.y + 165, { steps: 5 });
  await sleep(500);
  const b = await banner();
  // (The line ended by its ✓ on the bottom line.)
  await T.penTap(page().locator("button.sn-done:visible").first());
  await sleep(400);
  await leave();
  check(b !== b0, `the slip did not count as the line's next point (${b0} → ${b})`);
  return `a 30 px slip of the tip, quick: taken as a tap - the line went on (${b0} → ${b})`;
});

// ---------------------------------------------------------------- pen only, loupe (settings by pen taps)
await item(64, "Tylko rysik: Wł. – palec nie rysuje w szkicu, przeciągnięcie palcem obraca", async () => {
  await segSet("Rysuje tylko rysik", "Wł.");
  await sketchRect();
  const m = await mid();
  await T.tapAt(m.x - 60, m.y - 40);
  await sleep(250);
  await T.tapAt(m.x + 60, m.y + 40);
  await sleep(600);
  const b = await banner();
  const c0 = await cam();
  await T.swipe(m.x + 150, m.y + 150, m.x + 230, m.y + 110, { steps: 12 });
  await sleep(400);
  const c1 = await cam();
  check(!/Brakuje 4 wymiar/.test(b), `the finger drew a rectangle (${b})`);
  check(turned(c0, c1), "the finger's drag did not turn the view");
  return `Rysuje tylko rysik: Wł. - two finger taps with Prostokąt on: nothing drawn ("${b || "no shape"}"); a finger's drag turns the view`;
});

await item(65, "Tylko rysik: Wł. – rysik nadal rysuje", async () => {
  const m = await mid();
  await T.penTapAt(m.x - 60, m.y - 40);
  await sleep(250);
  await T.penTapAt(m.x + 60, m.y + 40);
  await sleep(600);
  const b = await banner();
  check(/Brakuje 4 wymiar/.test(b), `the pen did not draw (${b})`);
  return `the pen's two taps: a rectangle ("${b}")`;
});

await item(66, "Tylko rysik: przeciągnięcie palcem – Przesuwa widok", async () => {
  await leave();
  await segSet("Przeciągnięcie palcem", "Przesuwa widok");
  const e = await EMPTY();
  const c0 = await cam();
  await T.swipe(e.x, e.y, e.x - 80, e.y - 40, { steps: 12 });
  await sleep(400);
  const c1 = await cam();
  check(moved(c0, c1) > 1 && !turned(c0, c1), `not a move: moved ${moved(c0, c1).toFixed(1)}, turned ${turned(c0, c1)}`);
  await segSet("Przeciągnięcie palcem", "Obraca widok");
  return `a finger's drag moves the view ${moved(c0, c1).toFixed(1)} mm, not turning it (back to Obraca widok)`;
});

await item(67, "Tylko rysik: stuknięcie palcem – Nic", async () => {
  await segSet("Stuknięcie palcem", "Nic");
  const f = await TOP();
  await T.tapAt(f.x, f.y);
  await sleep(600);
  const a = await st();
  await segSet("Stuknięcie palcem", "Zaznacza");
  await T.tapAt(f.x, f.y);
  await sleep(600);
  const b = await st();
  const e = await EMPTY();
  await T.penTapAt(e.x, e.y);
  await sleep(300);
  check(!a.selection.length, `Nic: a finger's tap picked ${JSON.stringify(a.selection)}`);
  check(b.selection.length, "Zaznacza: a finger's tap picked nothing");
  return "Stuknięcie palcem: Nic - a finger's tap on the face picks nothing; Zaznacza - it picks the face";
});

await item(68, "Tylko rysik: Wył. – palec znów rysuje", async () => {
  await segSet("Rysuje tylko rysik", "Wył.");
  await sketchRect();
  const m = await mid();
  await T.tapAt(m.x - 60, m.y + 30);
  await sleep(250);
  await T.tapAt(m.x + 60, m.y + 90);
  await sleep(600);
  const b = await banner();
  check(/Brakuje (4|8) wymiar/.test(b), `the finger did not draw (${b})`);
  return `Rysuje tylko rysik: Wył. - two finger taps draw a rectangle ("${b}")`;
});

await item(69, "Tylko rysik: Gdy użyjesz rysika – po dotknięciu rysikiem palec przestaje rysować", async () => {
  await leave();
  await segSet("Rysuje tylko rysik", "Gdy użyjesz rysika");
  // (The pen has touched already in this page: it counts as used.)
  await sketchRect();
  const m = await mid();
  await T.tapAt(m.x - 60, m.y + 30);
  await sleep(250);
  await T.tapAt(m.x + 60, m.y + 90);
  await sleep(600);
  const b = await banner();
  const on = await page().evaluate(() => window.sg.app.input.penOnly());
  await leave();
  check(on, "pen only is not on after the pen was used");
  check(!/Brakuje 4 wymiar/.test(b), `the finger drew (${b})`);
  return `Gdy użyjesz rysika: the pen touched earlier, so fingers don't draw (${b || "nothing drawn"})`;
});

await item(70, "Lupa: Podczas rysowania – widać ją, gdy rysik dotyka, nie przy unoszeniu", async () => {
  // (While drawing: a rectangle dragged out by the pen in a sketch - a box drawn over nothing in the model is no drawing.)
  await segSet("Lupa", "Podczas rysowania");
  await sketchRect();
  const m = await mid();
  await T.penHover(m.x - 80, m.y + 120);
  await sleep(300);
  const hov = await loupeShown();
  let down = false;
  await T.penDrag(m.x - 80, m.y + 120, m.x + 40, m.y + 180, { steps: 10, during: async () => (down = await loupeShown()) });
  await sleep(300);
  const after = await loupeShown();
  await leave();
  check(down, "no loupe while the pen drew");
  check(!hov && !after, `the loupe showed while hovering (${hov}) or after (${after})`);
  return "Lupa: Podczas rysowania - shown while the pen draws a rectangle, gone while it hovers and after";
});

await item(71, "Lupa: Też nad ekranem – widać ją przy unoszeniu rysika", async () => {
  await segSet("Lupa", "Też nad ekranem");
  const e = await EMPTY();
  await T.penHover(e.x, e.y);
  await T.penHover(e.x + 5, e.y + 3);
  await sleep(300);
  const hov = await loupeShown();
  const box = await page().evaluate(() => { const l = document.querySelector("canvas.loupe").getBoundingClientRect(); return [l.left, l.top, l.width].map(Math.round); });
  check(hov, "no loupe while the pen hovers");
  check(box[1] + box[2] < e.y, `the loupe is not above the tip (${box}, tip at ${Math.round(e.y)})`);
  return `Lupa: Też nad ekranem - shown by the hovering pen, above its tip (${box})`;
});

await item(72, "Lupa: Wył. – nie ma jej wcale", async () => {
  await segSet("Lupa", "Wył.");
  const e = await EMPTY();
  let down = false;
  await T.penDrag(e.x, e.y, e.x - 60, e.y - 30, { steps: 8, during: async () => (down = await loupeShown()) });
  await T.penHover(e.x, e.y);
  await sleep(300);
  const hov = await loupeShown();
  await segSet("Lupa", "Podczas rysowania");
  check(!down && !hov, `the loupe showed (touching ${down}, hovering ${hov})`);
  return "Lupa: Wył. - none while touching or hovering (back to Podczas rysowania)";
});

// ---------------------------------------------------------------- the side button at the screen (sgPenButton)
await item(73, "Przycisk S Pen › dotknięcie z przyciskiem (domyślnie): menu radialne w miejscu rysika", async () => {
  const e = await EMPTY();
  await buttonTap(e.x, e.y);
  const shown = await radialShown();
  const at = await page().evaluate(() => { const w = [...document.querySelectorAll(".radial-wheel")].find((x) => x.getClientRects().length); const r = w?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; });
  await closeRadial();
  check(shown, "no radial menu");
  check(at && Math.hypot(at.x - e.x, at.y - e.y) < 60, `the wheel is not at the pen (${JSON.stringify(at)} vs ${Math.round(e.x)},${Math.round(e.y)})`);
  return `touch with the button held, at (${Math.round(e.x)}, ${Math.round(e.y)}): the radial menu centred there`;
});

await item(74, "Przycisk S Pen › Menu radialne wyłączone: zamiast niego menu jak prawy klik", async () => {
  await appSettings();
  await tapIn(nav(/^S Pen/));
  await sleep(300);
  const sw = page().locator(".app-settings .toggle-row:visible", { hasText: /^\s*Menu radialne/ }).first();
  await reach(sw);
  await T.penTap(sw);
  await sleep(300);
  await closeSettings();
  const off = await page().evaluate(() => window.sg.app && JSON.parse(localStorage.getItem("supergeometry.settings") ?? "{}").penRadial);
  const e = await EMPTY();
  await buttonTap(e.x, e.y);
  const r = await radialShown();
  const c = await ctxShown();
  await closeRadial();
  await closeCtx();
  // Back on.
  await appSettings();
  await tapIn(nav(/^S Pen/));
  await sleep(300);
  await tapIn(page().locator(".app-settings .toggle-row:visible", { hasText: /^\s*Menu radialne/ }).first());
  await sleep(300);
  await closeSettings();
  check(!r && c, `radial ${r}, menu ${c} (penRadial kept as ${off})`);
  return "S Pen › Menu radialne off: the button's touch opens the right-click menu instead; switched on again";
});

/** Each tap choice for "touch with the button held", set by pen taps, then the button's touch. */
const TAPS = [
  [75, "Menu (jak prawy klik)", async (x, y) => { await buttonTap(x, y); const c = await ctxShown(); await closeCtx(); check(c, "no menu"); return "the right-click menu"; }],
  [76, "Cofnij", async (x, y) => { const s0 = (await st()).steps; await buttonTap(x, y); await sleep(800); const s1 = (await st()).steps; check(s1 === s0 - 1, `steps ${s0} → ${s1}`); return `Undo (steps ${s0} → ${s1})`; }],
  [77, "Ponów", async (x, y) => { const s0 = (await st()).steps; await buttonTap(x, y); await sleep(1200); const s1 = (await st()).steps; check(s1 === s0 + 1, `steps ${s0} → ${s1}`); return `Redo (steps ${s0} → ${s1})`; }],
  [78, "Dopasuj widok", async (x, y) => {
    // (Zoomed in first by the pen's... fingers: two fingers spread.)
    const e = await EMPTY();
    await T.pinch(e.x - 200, e.y - 100, 80, 260, { steps: 10 });
    await sleep(400);
    const c0 = await cam();
    await buttonTap(x, y);
    await sleep(800);
    const c1 = await cam();
    check(c1.d > c0.d * 1.2, `distance ${c0.d.toFixed(0)} → ${c1.d.toFixed(0)}`);
    return `Fit (${c0.d.toFixed(0)} → ${c1.d.toFixed(0)} mm away)`;
  }],
  [79, "Nic", async (x, y) => { const s0 = await st(); const c0 = await cam(); await buttonTap(x, y); const s1 = await st(); const c1 = await cam(); check(s1.steps === s0.steps && !turned(c0, c1) && !(await radialShown()) && !(await ctxShown()), "something happened"); return "nothing at all"; }],
];
for (const [nr, choice, run] of TAPS) {
  await item(nr, `Przycisk S Pen › dotknięcie z przyciskiem: ${choice}`, async () => {
    const kept = await penSet(NEAR, KEYS.tap, choice);
    const e = await EMPTY();
    const note = await run(e.x, e.y);
    return `set by pen taps (kept: ${kept}); the button's touch: ${note}`;
  });
}

await item(80, "Przycisk S Pen › dotknięcie z przyciskiem: Krok wstecz (Esc) zamyka narzędzie", async () => {
  await penSet(NEAR, KEYS.tap, "Krok wstecz (Esc)");
  await sketchRect();
  const e = await EMPTY();
  const a = await st();
  await buttonTap(e.x, e.y);
  await sleep(500);
  const b = await page().evaluate(() => window.sg.app.tool?.sketchTool?.id ?? window.sg.app.tool?.current?.id ?? null);
  const banner1 = await page().evaluate(() => document.querySelector(".sn-word.sn-subject")?.innerText?.trim() ?? "");
  check(a.tool === "sketch", `not in the sketch (${a.tool})`);
  check(!/Prostokąt/.test(banner1), `the rectangle tool is still on (${banner1})`);
  return `in a sketch with Prostokąt on, the button's touch = Esc: the rectangle tool put away (the line says "${banner1}")`;
});

await item(81, "Przycisk S Pen › dotknięcie z przyciskiem: Gotowe (Enter) kończy rysowaną linię", async () => {
  // (Still in the sketch of 80.) Enter in a sketch ends what is being drawn - the sketch itself is left by Wyjdź.
  await penSet(NEAR, KEYS.tap, "Gotowe (Enter)");
  if ((await st()).tool !== "sketch") await sketchRect();
  await T.penTap(word("Rysuj"));
  await sleep(400);
  await T.penTap(page().locator(".sn-sheet button.sn-word:visible", { hasText: /^\s*Linia/ }).first());
  await sleep(400);
  const m = await mid();
  await T.penTapAt(m.x - 150, m.y + 150);
  await sleep(300);
  await T.penTapAt(m.x - 20, m.y + 170);
  await sleep(400);
  const a = await page().evaluate(() => window.sg.app.tool.pts?.length ?? -1);
  const e = await EMPTY();
  await buttonTap(e.x, e.y);
  await sleep(600);
  const b = await page().evaluate(() => window.sg.app.tool.pts?.length ?? -1);
  const tool = (await st()).tool;
  await leave();
  check(a > 0, `the line was not being drawn (${a} points)`);
  check(b === 0 && tool === "sketch", `the line went on (${a} → ${b} points, tool ${tool})`);
  return `a line being drawn (${a} point held), the button's touch = Enter: the line ended, the sketch still open`;
});

await item(82, "Przycisk S Pen › Zależnie od miejsca: nic nie zaznaczone – menu radialne", async () => {
  await penSet(NEAR, KEYS.tap, "Zależnie od miejsca (szkic, zaznaczenie, nic nie zaznaczone)");
  const e = await EMPTY();
  await buttonTap(e.x, e.y);
  const r = await radialShown();
  await closeRadial();
  check(r, "no radial menu");
  return "Depends on where, nothing picked: the radial menu";
});

await item(83, "Przycisk S Pen › Zależnie od miejsca: ściana zaznaczona – Wyciągnij", async () => {
  const f = await TOP();
  await T.penTapAt(f.x, f.y);
  await sleep(600);
  await buttonTap(f.x + 10, f.y + 10);
  await sleep(1000);
  const a = await st();
  // Put away by Esc on the keyboard (twice: the tool, then the pick).
  await page().keyboard.press("Escape");
  await sleep(400);
  await page().keyboard.press("Escape");
  await sleep(600);
  check(/extrude|pushpull|press/i.test(a.tool), `not Extrude (tool ${a.tool})`);
  return `the top face picked, the button's touch: ${a.tool}`;
});

await item(84, "Przycisk S Pen › Zależnie od miejsca: w szkicu – Wymiar", async () => {
  await sketchRect();
  const e = await EMPTY();
  await buttonTap(e.x, e.y);
  await sleep(600);
  // (The line at the bottom names the sketch; the tool on is read from the sketch tool.)
  const what = await page().evaluate(() => window.sg.app.tool?.kind ?? "");
  await leave();
  check(what === "dimension", `not Dimension (the sketch's tool: "${what}")`);
  return `in a sketch, the button's touch: the Dimension tool on (${what})`;
});

await item(85, "Przycisk S Pen › Zależnie od miejsca: otwarte narzędzie – Gotowe", async () => {
  const s0 = await st();
  const f = await TOP();
  await T.penTapAt(f.x, f.y);
  await sleep(600);
  // A tool's window open: Przesuń from the quick buttons.
  await T.penTap(page().locator(".quick-actions button:visible", { hasText: /^\s*Przesuń\s*$/ }).first());
  await sleep(1000);
  const a = await st();
  const e = await EMPTY();
  await buttonTap(e.x, e.y);
  await sleep(1200);
  const b = await st();
  check(a.tool !== "select", `no tool open (${a.tool})`);
  check(b.tool === "select", `the tool did not finish (${b.tool})`);
  return `Przesuń open (${a.tool}), the button's touch: Done - back to picking (steps ${s0.steps} → ${b.steps})`;
});

await item(86, "Przycisk S Pen › przeciąganie z przyciskiem: Obracaj widok (domyślnie)", async () => {
  await penSet(NEAR, KEYS.tap, "Menu radialne (narzędzia wokół rysika)");
  const e = await EMPTY();
  const c0 = await cam();
  await buttonDrag(e.x, e.y, -120, -50);
  const c1 = await cam();
  check(turned(c0, c1), "the view did not turn");
  check(!(await radialShown()), "a radial menu opened on the drag's end");
  return `dragged with the button: the view turned (azimuth ${(c0.az * 57.3).toFixed(0)}° → ${(c1.az * 57.3).toFixed(0)}°), no menu after`;
});

await item(87, "Przycisk S Pen › przeciąganie z przyciskiem: Przesuwaj widok", async () => {
  await penSet(NEAR, KEYS.drag, "Przesuwaj widok");
  const e = await EMPTY();
  const c0 = await cam();
  await buttonDrag(e.x, e.y, -120, -50);
  const c1 = await cam();
  check(moved(c0, c1) > 1 && !turned(c0, c1), `moved ${moved(c0, c1).toFixed(1)}, turned ${turned(c0, c1)}`);
  return `dragged with the button: the view moved ${moved(c0, c1).toFixed(1)} mm, not turned`;
});

await item(88, "Przycisk S Pen › przeciąganie z przyciskiem: Nic", async () => {
  await penSet(NEAR, KEYS.drag, "Nic");
  const e = await EMPTY();
  const c0 = await cam();
  await buttonDrag(e.x, e.y, -120, -50);
  const c1 = await cam();
  const r = await radialShown();
  await closeRadial();
  await penSet(NEAR, KEYS.drag, "Obracaj widok");
  check(!turned(c0, c1) && moved(c0, c1) < 0.01, "the view moved");
  return `dragged with the button set to Nic: the view still${r ? " (the radial menu opened at its end, as a touch)" : ""}`;
});

await item(89, "Przycisk S Pen › naciśnięcie nad ekranem (domyślnie Cofnij)", async () => {
  const s0 = (await st()).steps;
  const e = await EMPTY();
  await btn("hover-down", e.x, e.y);
  await sleep(1000);
  await btn("hover-up", e.x, e.y);
  const s1 = (await st()).steps;
  // (Redo by the button again, set to Ponów.)
  await penSet(NEAR, KEYS.hover, "Ponów");
  await btn("hover-down", e.x, e.y);
  await sleep(1200);
  await btn("hover-up", e.x, e.y);
  const s2 = (await st()).steps;
  await penSet(NEAR, KEYS.hover, "Cofnij");
  check(s1 === s0 - 1 && s2 === s0, `steps ${s0} → ${s1} → ${s2}`);
  return `pressed while hovering: Undo (steps ${s0} → ${s1}); set to Ponów: Redo (→ ${s2})`;
});

await item(90, "Przycisk S Pen › współrzędne aplikacji w pikselach ekranu (gęstość 2×) trafiają w miejsce rysika", async () => {
  const e = await EMPTY();
  // The app gives the pen's place in the screen's pixels and the view's width in them: twice the page's here.
  await btn("touch-down", e.x * 2, e.y * 2, W * 2);
  await sleep(60);
  await btn("touch-up", e.x * 2, e.y * 2, W * 2);
  await sleep(500);
  const at = await page().evaluate(() => { const w = [...document.querySelectorAll(".radial-wheel")].find((x) => x.getClientRects().length); const r = w?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; });
  await closeRadial();
  check(at && Math.hypot(at.x - e.x, at.y - e.y) < 60, `the wheel is at ${JSON.stringify(at)}, the pen at ${Math.round(e.x)},${Math.round(e.y)}`);
  return `(${Math.round(e.x * 2)}, ${Math.round(e.y * 2)}) of a 2560 px wide view: the wheel at the pen (${Math.round(at.x)}, ${Math.round(at.y)})`;
});

// ---------------------------------------------------------------- from afar (sgPenRemote)
await item(91, "S Pen z daleka › jedno naciśnięcie (Cofnij), dwa (Ponów)", async () => {
  const s0 = (await st()).steps;
  await remote("click1");
  await sleep(1000);
  const s1 = (await st()).steps;
  await remote("click2");
  await sleep(1200);
  const s2 = (await st()).steps;
  check(s1 === s0 - 1 && s2 === s0, `steps ${s0} → ${s1} → ${s2}`);
  return `one press: Undo (${s0} → ${s1}); two: Redo (→ ${s2})`;
});

await item(92, "S Pen z daleka › trzy naciśnięcia: Dopasuj widok", async () => {
  const e = await EMPTY();
  await T.pinch(e.x - 200, e.y - 100, 80, 260, { steps: 10 });
  await sleep(400);
  const c0 = await cam();
  await remote("click3");
  await sleep(800);
  const c1 = await cam();
  check(c1.d > c0.d * 1.2, `distance ${c0.d.toFixed(0)} → ${c1.d.toFixed(0)}`);
  return `three presses: Fit (${c0.d.toFixed(0)} → ${c1.d.toFixed(0)} mm)`;
});

await item(93, "S Pen z daleka › przytrzymanie: Krok wstecz (Esc) zamyka narzędzie", async () => {
  const f = await TOP();
  await T.penTapAt(f.x, f.y);
  await sleep(600);
  await T.penTap(page().locator(".quick-actions button:visible", { hasText: /^\s*Przesuń\s*$/ }).first());
  await sleep(1000);
  const a = await st();
  await remote("hold");
  await sleep(800);
  const b = await st();
  check(a.tool !== "select" && b.tool === "select" && b.steps === a.steps, `tool ${a.tool} → ${b.tool}, steps ${a.steps} → ${b.steps}`);
  return `Przesuń open, the button held from afar: Esc - the tool put away, nothing made`;
});

const wave = async (dx, dy) => {
  await remote("drag-start");
  for (let i = 0; i < 10; i++) { await remote("move", dx / 10, dy / 10); await sleep(16); }
  await remote("drag-end");
  await sleep(400);
};
await item(94, "S Pen z daleka › przytrzymaj i machnij: obraca widok; szybkość 2× obraca dwa razy dalej", async () => {
  const c0 = await cam();
  await wave(0.1, 0);
  const c1 = await cam();
  await appSettings();
  await tapIn(nav(/^S Pen/));
  await sleep(300);
  await tapIn(nav(AFAR));
  await sleep(300);
  // Wave speed by the slider: a pen tap on its track at about 2× (the value jumps there). (The pen's drag along the
  // track sent by the test tool moved nothing past the press - see TESTY-2, 94.)
  const slider = page().locator(".app-settings .slider-row:visible input[type=range]").first();
  await reach(slider);
  const box = await slider.boundingBox();
  await T.penTapAt(box.x + box.width * ((2 - 0.3) / 2.7), box.y + box.height / 2);
  await sleep(300);
  await closeSettings();
  const speed = await page().evaluate(() => JSON.parse(localStorage.getItem("supergeometry.penButton") ?? "{}").waveSpeed);
  const c2 = await cam();
  await wave(0.1, 0);
  const c3 = await cam();
  const a1 = Math.abs(c1.az - c0.az), a2 = Math.abs(c3.az - c2.az);
  check(a1 > 0.01, "the wave did not turn the view");
  check(speed > 1.2 && Math.abs(a2 / a1 - speed) < 0.35 * speed, `speed ${speed}: turned ${(a1 * 57.3).toFixed(1)}° then ${(a2 * 57.3).toFixed(1)}°`);
  return `a wave turns the view ${(a1 * 57.3).toFixed(1)}°; Szybkość machnięcia set by a pen tap on its track to ${speed.toFixed(1)}×: the same wave ${(a2 * 57.3).toFixed(1)}°`;
});

await item(95, "S Pen z daleka › machnięcie ustawione na Przesuwaj widok, potem Nic", async () => {
  await penSet(AFAR, KEYS.wave, "Przesuwaj widok");
  const c0 = await cam();
  await wave(0.1, 0.05);
  const c1 = await cam();
  await penSet(AFAR, KEYS.wave, "Nic");
  await wave(0.1, 0.05);
  const c2 = await cam();
  await penSet(AFAR, KEYS.wave, "Obracaj widok");
  check(moved(c0, c1) > 1 && !turned(c0, c1), `Przesuwaj: moved ${moved(c0, c1).toFixed(1)}, turned ${turned(c0, c1)}`);
  check(moved(c1, c2) < 0.01 && !turned(c1, c2), "Nic: the view moved");
  return `Przesuwaj widok: moved ${moved(c0, c1).toFixed(1)} mm; Nic: still`;
});

await item(96, "S Pen z daleka › jedno naciśnięcie ustawione na Menu radialne: koło na środku", async () => {
  await penSet(AFAR, KEYS.click1, "Menu radialne (narzędzia wokół rysika)");
  await remote("click1");
  await sleep(500);
  const r = await radialShown();
  await closeRadial();
  await penSet(AFAR, KEYS.click1, "Cofnij");
  check(r, "no radial menu");
  return "one press from afar set to the radial menu: the wheel opens in the middle of the view";
});

// ---------------------------------------------------------------- the app's hover (sgNativeHover)
await item(97, "Unoszenie przekazane przez aplikację (sgNativeHover) podświetla ścianę", async () => {
  // (Nothing picked first: a picked face has its little window over it, and the hover would land on that.)
  await page().keyboard.press("Escape");
  await sleep(300);
  await page().keyboard.press("Escape");
  await sleep(400);
  const f = await TOP();
  const free = await page().evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === "view", [f.x, f.y]);
  check(free, "the top face's middle is covered");
  await page().evaluate(([x, y, w]) => window.sgNativeHover(x, y, w), [f.x * 2, f.y * 2, W * 2]);
  await sleep(500);
  const h = await hovered();
  await page().evaluate(() => window.sgNativeHover(null));
  await sleep(300);
  check(/face/.test(h), `nothing lit (${h})`);
  return `the app's hover at the top face (in screen pixels, 2×): the face lit (${h.slice(0, 50)})`;
});

await item(98, "Ustawienia S Pen › strony mieszczą się i mają opis po polsku", async () => {
  await appSettings();
  await tapIn(nav(/^S Pen/));
  await sleep(300);
  const txt1 = await page().evaluate(() => document.querySelector(".app-settings .aps-body").innerText.replace(/\s+/g, " "));
  await tapIn(nav(NEAR));
  await sleep(300);
  const txt2 = await page().evaluate(() => document.querySelector(".app-settings .aps-body").innerText.replace(/\s+/g, " "));
  const out = await outside(page(), ".app-settings .pop-row");
  // (‹ S Pen: one page up. The ‹ above it goes back to all of Sterowanie.)
  await tapIn(page().locator(".app-settings .pop-back:visible", { hasText: /S Pen/ }).first());
  await sleep(300);
  await tapIn(nav(AFAR));
  await sleep(300);
  const txt3 = await page().evaluate(() => document.querySelector(".app-settings .aps-body").innerText.replace(/\s+/g, " "));
  await closeSettings();
  const english = [txt1, txt2, txt3].join(" ").replace(/S Pen/g, "").match(/\b(the|button|pen|screen|press|while)\b/gi) ?? [];
  check(!out.length, `off the screen: ${out.join(", ")}`);
  check(!english.length, `English words: ${[...new Set(english)].join(", ")}`);
  check(!/nie przekazuje/.test(txt1), "the browser's note shows in the Android app");
  return `S Pen: "${txt1.slice(0, 90)}…"; Przy ekranie and Z daleka open, all in Polish`;
});

// ============================================================================ a plain browser (no Android app)
if (need(99, 100)) await device({ browser: true });

await item(99, "Przeglądarka bez aplikacji: przycisk boczny niedostępny, strona S Pen to mówi", async () => {
  const fns = await page().evaluate(() => [typeof window.sgPenButton, typeof window.sgPenRemote, typeof window.sgNativeHover]);
  await appSettings();
  await tapIn(nav(/^S Pen/));
  await sleep(300);
  const txt = await page().evaluate(() => document.querySelector(".app-settings .aps-body").innerText.replace(/\s+/g, " "));
  await closeSettings();
  check(fns.every((f) => f === "undefined"), `the Android hooks are there: ${fns}`);
  check(/aplikacji (na )?Android/i.test(txt), `no note that the button needs the Android app: "${txt.slice(0, 160)}"`);
  return `no sgPenButton / sgPenRemote / sgNativeHover; the page says: "${txt.match(/[^.]*Android[^.]*\./)?.[0] ?? ""}"`;
});

await item(100, "Przeglądarka bez aplikacji: rysik rysuje i zaznacza tak samo", async () => {
  await sketchRect();
  const m = await mid();
  await T.penTapAt(m.x - 80, m.y - 60);
  await sleep(250);
  await T.penTapAt(m.x + 80, m.y + 60);
  await sleep(600);
  const b = await banner();
  const c0 = await cam();
  // A finger's drag (pen only is on by itself once the pen is used): turns the view.
  await T.swipe(m.x + 200, m.y + 150, m.x + 280, m.y + 110, { steps: 12 });
  await sleep(400);
  const c1 = await cam();
  check(/Brakuje 4 wymiar/.test(b), `the pen did not draw (${b})`);
  check(turned(c0, c1), "a finger's drag did not turn the view");
  return `in a plain browser: two pen taps draw a rectangle ("${b}"); a finger's drag turns the view`;
});

// ============================================================================ the report
const failed = t.finish(T.errors.slice(seenErrors));
writeFileSync(`${SHOTS}/pen-02-results${ONLY.length ? "-part" : ""}.json`, JSON.stringify(results, null, 1));
await T.browser.close();
process.exit(failed ? 1 : 0);
