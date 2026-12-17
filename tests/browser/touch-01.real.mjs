/**
 * Second round of tests, batch 1 (TESTY-2.md, items 1-50): the app on a phone (390 x 844, upright and sideways) and a
 * tablet (1280 x 800 and 800 x 1280), used by fingers only - real touch events, one, two and three fingers, held,
 * dragged, pinched (touch.mjs). Each tap is checked to land on what it means to; the app's state is only read.
 *
 *   node tests/browser/touch-01.real.mjs            (SG_ONLY=3,17 runs those items alone)
 */
import { writeFileSync } from "node:fs";
import { suite, check, sleep, SHOTS } from "./lib.mjs";
import { openTouch, outside, cut, PHONE, PHONE_WIDE, TABLET, TABLET_TALL } from "./touch.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("touch-01");
const results = [];

let T = null; // the device now: its page, fingers, errors
let seenErrors = 0;
/** A fresh device of this size, the app started as someone does: the start window closed by a tap. */
async function device(view, o = {}) {
  if (T) await T.browser.close();
  T = await openTouch({ view, ...o });
  seenErrors = 0;
  t.use(T.page);
  if (o.raw) return;
  await T.page.waitForSelector(".library-close", { state: "visible", timeout: 30000 });
  await sleep(700);
  await T.tap(".library-close");
  const ask = T.page.locator(".tutorial-ask button").first();
  try {
    await ask.waitFor({ state: "visible", timeout: 2500 });
    await T.tap(ask);
  } catch {
    // (Asked once only.)
  }
  await sleep(400);
}

/** One item: `fn` does it by touch and returns a note; it fails on a thrown check or on page errors. */
async function item(nr, name, fn) {
  if (ONLY.length && !ONLY.includes(nr)) return;
  let note = "";
  const ok = await t.step(`${nr}`, name, async () => {
    note = (await fn()) ?? "";
    const errs = T.errors.slice(seenErrors);
    check(!errs.length, `page errors: ${errs.join("; ")}`);
    return note;
  });
  seenErrors = T.errors.length;
  results.push({ nr, name, ok, note });
  await calm().catch(() => {});
}

const page = () => T.page;
const st = () => page().evaluate(() => { const s = window.sg.state(); return { tool: s.tool, panel: s.panel, steps: s.steps, errors: s.errors, selection: s.selection, bodies: s.bodies.length, hint: s.hint }; });
const cam = () => page().evaluate(() => { const c = window.sg.app.view.cam; return { d: c.distance, az: c.azimuth, el: c.elevation, roll: c.roll, t: c.target.toArray() }; });
const vis = (sel) => page().locator(`${sel}:visible`).first();
/** The middle of the drawing area (the canvas, clear of the bars). */
const mid = async () => {
  const r = await page().evaluate(() => { const c = document.querySelector("canvas#view").getBoundingClientRect(); return { x: c.left + c.width / 2, y: c.top + c.height * 0.45, w: c.width, h: c.height }; });
  return r;
};
/** A point of the model (mm) where it is on the screen now. */
const w2s = (x, y, z = 0) =>
  page().evaluate(([x, y, z]) => {
    const c = window.sg.app.view.cam;
    const cam = c.ortho ? c.orthoCam : c.persp;
    cam.updateMatrixWorld();
    const v = cam.position.clone().set(x, y, z).project(cam);
    const r = document.querySelector("canvas#view").getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }, [x, y, z]);
/** Windows and menus closed, any tool put away - by taps on their own × / Cancel, as a person does. */
async function calm() {
  for (let i = 0; i < 4; i++) {
    const x = page().locator(".dialog .library-close:visible, .menu-back:visible").first();
    if (await x.count()) {
      try { await T.tap(x); } catch { break; }
      await sleep(250);
      continue;
    }
    break;
  }
}
/** A word of the bottom line, by its text. */
const word = (name) => page().locator("button.sn-word:visible, button.sn-end-btn:visible", { hasText: new RegExp(`^\\s*${name}\\s*(?:▾|BETA)?\\s*$`) }).first();
/** Down the bottom line's menus by taps: Utwórz › Bryły podstawowe › Prostopadłościan. */
async function menu(...path) {
  for (const n of path) {
    await T.tap(word(n));
    await sleep(400);
  }
}
const topBtn = (n) => page().locator("button.text-btn:visible", { hasText: new RegExp(`^\\s*${n}\\s*$`) }).first();
const menuItem = (re) => page().locator(".menu button:visible", { hasText: re }).first();

// ============================================================================ the phone, upright
await device(PHONE, { raw: !ONLY.length || ONLY.includes(1) });

await item(1, "Telefon › start aplikacji, okno startowe mieści się", async () => {
  await page().waitForSelector(".library-close", { state: "visible", timeout: 30000 });
  await sleep(700);
  const out = await outside(page(), ".dialog");
  check(!out.length, `the start window sticks out: ${out.join(", ")}`);
  await T.tap(".library-close");
  const ask = page().locator(".tutorial-ask button").first();
  try { await ask.waitFor({ state: "visible", timeout: 2500 }); await T.tap(ask); } catch {}
  await sleep(400);
  check(!(await page().locator(".dialog:visible").count()), "the start window did not close by a tap on ×");
  return "the start window fits the screen and closes by a tap";
});

await item(2, "Telefon › górny pasek: wszystkie przyciski na ekranie", async () => {
  const out = await outside(page(), "#topbar button");
  check(!out.length, `off the screen: ${out.join(", ")}`);
  for (const n of ["Plik", "Przeglądarka", "Historia", "Więcej"]) await T.spot(topBtn(n));
  return "Plik, Przeglądarka, Historia, Więcej - each on the screen, a finger can reach it";
});

await item(3, "Telefon › dolny pasek: podpisy całe", async () => {
  const out = await outside(page(), ".sn-word, .sn-end-btn");
  check(!out.length, `off the screen: ${out.join(", ")}`);
  const c = await cut(page(), "button.sn-word, button.sn-end-btn");
  check(!c.length, `labels cut short: ${c.join(", ")}`);
  return "every word of the bottom line on the screen and readable";
});

await item(4, "Telefon › menu dolnego paska otwierają się dotknięciem i mieszczą się", async () => {
  const names = ["Swobodna forma", "Przekształć", "Konstrukcja", "Modyfikuj", "Połącz", "Utwórz", "Więcej"];
  const bad = [];
  const seen = [];
  for (const n of names) {
    await T.tap(word(n));
    await sleep(450);
    const sheet = await page().evaluate(() => {
      const s = [...document.querySelectorAll(".sn-sheet")].find((e) => e.getClientRects().length);
      if (!s) return null;
      const r = s.getBoundingClientRect();
      const words = [...s.querySelectorAll("button.sn-word")].filter((b) => b.getClientRects().length);
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, n: words.length, first: words[0]?.innerText.replace(/\s+/g, " ").trim() ?? "" };
    });
    if (!sheet || !sheet.n) bad.push(`${n}: nothing opened`);
    else {
      if (sheet.top < 0 || sheet.bottom > T.view.height + 1 || sheet.left < 0 || sheet.right > T.view.width + 1) bad.push(`${n}: its list sticks out`);
      seen.push(`${n} (${sheet.n}: ${sheet.first}…)`);
    }
    // Closed by a tap on its word again.
    await T.tap(word(n)).catch(() => {});
    await sleep(350);
  }
  check(!bad.length, bad.join(" | "));
  return `each opened by a tap, its list on the screen (scrolls inside): ${seen.join(", ")}`;
});

let n0 = 0;
const banner = () => page().evaluate(() => [...document.querySelectorAll("#sketch-dof")].filter((e) => e.getClientRects().length).map((e) => e.innerText.replace(/\s+/g, " ").trim()).filter(Boolean).join(" | "));
await item(5, "Telefon › szkic: prostokąt dwoma dotknięciami", async () => {
  n0 = (await st()).steps;
  await T.tap(word("Szkic"));
  await sleep(600);
  await T.tap(page().locator("button.sn-verb:visible", { hasText: /^XY$/ }).first());
  await sleep(1500);
  // The rectangle: Rysuj › Prostokąt, then two taps on the drawing.
  await T.tap(word("Rysuj"));
  await sleep(400);
  await T.tap(page().locator(".sn-sheet button.sn-word:visible", { hasText: /^\s*Prostokąt/ }).first());
  await sleep(400);
  const m = await mid();
  await T.tapAt(m.x - 50, m.y - 40);
  await sleep(300);
  await T.tapAt(m.x + 50, m.y + 40);
  await sleep(700);
  const b = await banner();
  check(/Brakuje 4 wymiar/.test(b), `no rectangle drawn (the sketch says: ${b})`);
  return `Szkic › XY › Rysuj › Prostokąt, two taps: a rectangle (the sketch says "${b}")`;
});

await item(6, "Telefon › klawiatura numeryczna na ekranie: wymiar dotknięciami", async () => {
  const pad = page().locator(".numpad:visible, .num-pad:visible, [class*=numpad]:visible").first();
  check(await pad.count(), "no number pad on the screen after the rectangle");
  const key = (k) => page().locator("[class*=numpad] button:visible", { hasText: new RegExp(`^\\s*${k}\\s*$`) }).first();
  // The box holds the width: cleared with ⌫, then 4, 0, ↵.
  for (let i = 0; i < 4; i++) await T.tap(key("⌫"));
  await T.tap(key("4"));
  await T.tap(key("0"));
  const box = await page().evaluate(() => [...document.querySelectorAll(".dim-widget input, .dim-widget .text-field")].filter((e) => e.getClientRects().length).map((e) => e.value ?? e.textContent).join(","));
  check(/^40\b/.test(box), `the box reads "${box}" after ⌫⌫⌫⌫ 4 0`);
  await T.tap(key("↵"));
  await sleep(700);
  const b = await banner();
  check(/Brakuje 3 wymiar/.test(b), `the width was not set (the sketch says: ${b})`);
  return `⌫ ×4, 4, 0 on the pad: the box reads 40; ↵ sets it (the sketch says "${b}")`;
});

await item(7, "Telefon › szkic: Wyjdź – krok szkicu w Historii", async () => {
  // (The pad away first: a tap beside it, on the drawing's empty part.)
  const exit = page().locator("button.sn-word:visible, button.sn-end-btn:visible, button.sn-exit:visible", { hasText: /^\s*Wyjdź\s*$/ }).first();
  await T.tap(exit);
  await sleep(1500);
  const a = await st();
  check(a.steps === n0 + 1 && !a.errors.length && a.tool !== "sketch", `steps ${n0} → ${a.steps}, tool ${a.tool} ${a.errors.join(";")}`);
  return "Wyjdź: the sketch is a step in History, the sketch closed";
});

await item(8, "Telefon › bryła: strzałka kształtu pociągnięta palcem", async () => {
  // (Leaving the sketch picks its shape, with its arrow: dragged up by a finger it makes the solid.)
  const a0 = await st();
  check(a0.selection.some((x) => x.kind === "profile"), `the shape is not picked after the sketch (${JSON.stringify(a0.selection)})`);
  const c = await w2s(-30, 80);
  // (The arrow's head: where the app draws it now.)
  const tip = await page().evaluate(() => { const tl = window.sg.app.tool; const g = tl.handle?.grabPoint(); const r = tl.app.view.canvas.getBoundingClientRect(); return g ? { x: r.left + g[0], y: r.top + g[1] } : null; });
  check(tip, "no arrow on the picked shape");
  await T.swipe(tip.x, tip.y, tip.x, tip.y - 90, { steps: 16 });
  await sleep(1200);
  // A value box may wait for the size: the drag's own size taken (✓ / Enter on the line).
  let a = await st();
  check(a.tool === "extrude", `the drag started no Extrude (tool ${a.tool})`);
  const size = await page().evaluate(() => [...document.querySelectorAll(".dim-widget input")].filter((e) => e.getClientRects().length).map((e) => e.value).join(","));
  await T.tap(page().locator("button.sn-done:visible").first());
  await sleep(2000);
  a = await st();
  check(a.bodies === 1 && a.steps === n0 + 2 && a.tool === "select" && !a.errors.length, `bodies ${a.bodies}, tool ${a.tool}, steps ${a.steps} ${a.errors.join(";")}`);
  return `the shape picked as the sketch closed; its arrow's head dragged 90 px up by a finger: Extrude ${size} mm, ✓ tapped: a solid, a step`;
});

const EMPTY = () => ({ x: Math.round(T.view.width * 0.55), y: Math.round(T.view.height * 0.74) });
const near = (a, b, e = 1e-4) => Math.abs(a - b) < e;
await item(9, "Telefon › jeden palec po pustym miejscu obraca widok", async () => {
  const c0 = await cam();
  const e = EMPTY();
  await T.swipe(e.x, e.y, e.x + 80, e.y - 40, { steps: 14 });
  await sleep(500);
  const c1 = await cam();
  check(!near(c0.az, c1.az) || !near(c0.el, c1.el), `the view did not turn (${JSON.stringify(c0)} → ${JSON.stringify(c1)})`);
  const s1 = await st();
  check(s1.steps === n0 + 2 && s1.tool === "select", `something else happened: tool ${s1.tool}, steps ${s1.steps}`);
  return `a finger dragged over nothing: the view turned (azimuth ${(c0.az * 57.3).toFixed(0)}° → ${(c1.az * 57.3).toFixed(0)}°, elevation ${(c0.el * 57.3).toFixed(0)}° → ${(c1.el * 57.3).toFixed(0)}°)`;
});

await item(10, "Telefon › dwa palce przesuwają widok", async () => {
  const c0 = await cam();
  const e = EMPTY();
  await T.twoPan(e.x, e.y - 100, 60, -50, { steps: 14 });
  await sleep(500);
  const c1 = await cam();
  const moved = Math.hypot(...c1.t.map((v, i) => v - c0.t[i]));
  check(moved > 1, `the view did not move (target ${c0.t.map((v) => v.toFixed(1))} → ${c1.t.map((v) => v.toFixed(1))})`);
  return `two fingers moved together: the view moved ${moved.toFixed(1)} mm`;
});

await item(11, "Telefon › rozsunięcie i zsunięcie palców przybliża i oddala", async () => {
  const e = EMPTY();
  const c0 = await cam();
  await T.pinch(e.x, e.y - 20, 80, 220, { steps: 14 });
  await sleep(500);
  const c1 = await cam();
  check(c1.d < c0.d * 0.9, `spread: no closer (${c0.d.toFixed(0)} → ${c1.d.toFixed(0)})`);
  await T.pinch(e.x, e.y - 20, 220, 80, { steps: 14 });
  await sleep(500);
  const c2 = await cam();
  check(c2.d > c1.d * 1.1, `pinch: no further (${c1.d.toFixed(0)} → ${c2.d.toFixed(0)})`);
  return `spread: ${c0.d.toFixed(0)} → ${c1.d.toFixed(0)} mm away; pinched: → ${c2.d.toFixed(0)} mm`;
});

await item(12, "Telefon › obrót dwoma palcami obraca widok", async () => {
  const e = EMPTY();
  const c0 = await cam();
  await T.twist(e.x, e.y - 20, 40, { steps: 16, gap: 160 });
  await sleep(500);
  const c1 = await cam();
  check(!near(c0.az, c1.az, 1e-3) || !near(c0.roll, c1.roll, 1e-3), `the view did not turn (${JSON.stringify(c0)} → ${JSON.stringify(c1)})`);
  return `two fingers turned 40°: the view turned (azimuth ${(c0.az * 57.3).toFixed(0)}° → ${(c1.az * 57.3).toFixed(0)}°, roll ${(c0.roll * 57.3).toFixed(0)}° → ${(c1.roll * 57.3).toFixed(0)}°)`;
});

// ============================================================================ the report
const failed = t.finish(T.errors.slice(seenErrors));
writeFileSync(`${SHOTS}/touch-01-results${ONLY.length ? "-part" : ""}.json`, JSON.stringify(results, null, 1));
await T.browser.close();
process.exit(failed ? 1 : 0);
