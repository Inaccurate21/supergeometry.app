/**
 * Second round of tests, batch 1 (TESTY-2.md, items 1-50): the app on a phone (390 x 844, upright and sideways) and a
 * tablet (1280 x 800 and 800 x 1280), used by fingers only - real touch events, one, two and three fingers, held,
 * dragged, pinched (touch.mjs). Each tap is checked to land on what it means to; the app's state is only read.
 *
 *   node tests/browser/touch-01.real.mjs            (SG_ONLY=3,17 runs those items alone)
 */
import { writeFileSync } from "node:fs";
import { suite, check, sleep, SHOTS, d2, toScreen } from "./lib.mjs";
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
/** The top bar's button brought into sight as a person does: the bar pushed by a finger when the button is past its end
 * (the owner's wish of 25.12: whole words, the bar scrolls; it was "every button on the screen at once"). */
async function reach(n) {
  const button = typeof n === "string" ? topBtn(n) : n;
  const at = () => button.evaluate((el) => {
    const b = document.getElementById("topbar").getBoundingClientRect(), r = el.getBoundingClientRect();
    return { l: r.left, r: r.right, w: r.width, bl: b.left, br: Math.min(b.right, innerWidth), y: b.top + b.height / 2 };
  });
  const q = await at();
  const by = q.r > q.br + 1 ? q.br - q.r - 12 : q.l < q.bl - 1 ? q.bl - q.l + 12 : 0;
  if (by) {
    // (The finger put down in the bar's middle: nowhere near its ends.)
    const x = (q.bl + q.br) / 2;
    await T.swipe(x - by / 2, q.y, x + by / 2, q.y);
    await sleep(300);
  }
  const p = await at();
  check(p.l >= p.bl - 1 && p.r <= p.br + 1, `${n} out of the bar after a swipe: ${p.l.toFixed(0)}…${p.r.toFixed(0)} in ${p.bl.toFixed(0)}…${p.br.toFixed(0)}`);
  await T.spot(button);
  return by ? 1 : 0;
}
/** Each of them reached, and how many needed the bar pushed. */
const reachAll = async () => {
  let n = 0;
  for (const w of ["Plik", "Przeglądarka", "Historia", "Więcej"]) n += await reach(w);
  const c = await cut(page(), "#topbar button.text-btn");
  check(!c.length, `words cut short: ${c.join(", ")}`);
  return `Plik, Przeglądarka, Historia, Więcej - whole words, each reached by a finger${n ? ` (the bar pushed ${n} time${n > 1 ? "s" : ""})` : ""}`;
};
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
  return reachAll();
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

/** A face of the solid (its top, at the middle) and an edge (the top's front side) on the screen now. */
const TOP = async () => {
  // (The flat face facing up, at its middle - read off the solid as it is now: a round on its edge makes it smaller.)
  const c = await page().evaluate(() => {
    const b = window.sg.bodies()[0];
    if (!b) return null;
    const v = (p) => (Array.isArray(p) ? p : [p.x, p.y, p.z]);
    const f = window.sg.faces(b.id).filter((f) => f.normal && v(f.normal)[2] > 0.99).sort((a, b) => v(b.center)[2] - v(a.center)[2])[0];
    return f ? v(f.center) : null;
  });
  return c ? w2s(c[0], c[1], c[2]) : w2s(-30, 80, 50);
};
const EDGE = () => w2s(-30, 40, 50);
const radialShown = () => page().evaluate(() => [...document.querySelectorAll(".radial-wheel")].some((e) => e.getClientRects().length));
/** The first of these points that is on the drawing itself (the canvas, not a bar or a window over it). */
const onCanvas = async (pts) => {
  for (const q of pts) if (await page().evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === "view", [q.x, q.y])) return q;
  return null;
};
/** The radial menu closed by a tap on its back (outside the wheel). */
async function closeRadial() {
  if (!(await radialShown())) return;
  // A point of the back (outside the wheel and its buttons), as a person taps beside it.
  const pt = await page().evaluate(() => {
    for (let y = 20; y < innerHeight - 20; y += 20) for (let x = 20; x < innerWidth - 20; x += 20) {
      const n = document.elementFromPoint(x, y);
      if (n && n.classList.contains("radial-back")) return { x, y };
    }
    return null;
  });
  check(pt, "no place beside the radial menu to tap");
  await T.tapAt(pt.x, pt.y);
  await sleep(400);
}

await item(13, "Telefon › dotknięcie ściany bryły zaznacza ją, dotknięcie pustego miejsca odznacza", async () => {
  const f = await TOP();
  await T.tapAt(f.x, f.y);
  await sleep(700);
  const a = await st();
  check(a.selection.length === 1 && a.selection[0].kind === "face", `not a face picked: ${JSON.stringify(a.selection)}`);
  const e = EMPTY();
  await T.tapAt(e.x, e.y);
  await sleep(600);
  const b = await st();
  check(!b.selection.length, `still picked after a tap on nothing: ${JSON.stringify(b.selection)}`);
  return "a tap on the top face: that face picked (its tools beside it); a tap on nothing: nothing picked";
});

await item(14, "Telefon › przytrzymanie palca na pustym miejscu otwiera menu radialne", async () => {
  const e = EMPTY();
  await T.hold(e.x, e.y, 900);
  await sleep(400);
  check(await radialShown(), "no radial menu after a hold");
  const n = await page().locator(".radial-wheel button:visible").count();
  await closeRadial();
  check(!(await radialShown()), "the radial menu did not close by a tap beside it");
  return `held still 0.9 s on nothing: the radial menu, ${n} buttons; a tap beside it closes it`;
});

await item(15, "Telefon › przytrzymanie palca na ścianie: jej narzędzia", async () => {
  const f = await TOP();
  await T.hold(f.x, f.y, 900);
  await sleep(500);
  const a = await st();
  const shown = await radialShown();
  const menuRows = await page().locator("#ctx-menu button:visible").count();
  const words = await page().evaluate(() => [...document.querySelectorAll(".radial-wheel button, #ctx-menu button")].filter((b) => b.getClientRects().length).map((b) => b.innerText.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 8).join(", "));
  await closeRadial();
  await sleep(300);
  check(shown || menuRows, "nothing opened by a hold on the face");
  check(a.selection.some((x) => x.kind === "face"), `the face is not picked: ${JSON.stringify(a.selection)}`);
  const s1 = await st();
  check(s1.steps === n0 + 2, `something was made: steps ${s1.steps}`);
  // (Back to nothing picked.)
  const e = EMPTY();
  await T.tapAt(e.x, e.y);
  await sleep(400);
  return `held on the top face: it is picked and ${shown ? "the radial menu" : "its menu"} shows its tools (${words})`;
});

await item(16, "Telefon › dotknięcie dwoma palcami cofa, trzema ponawia", async () => {
  const s0 = await st();
  await T.multiTap(EMPTY().x, EMPTY().y - 20, 2);
  await sleep(1200);
  const s1 = await st();
  check(s1.steps === s0.steps - 1, `two fingers: steps ${s0.steps} → ${s1.steps}`);
  await T.multiTap(EMPTY().x, EMPTY().y - 20, 3);
  await sleep(1500);
  const s2 = await st();
  check(s2.steps === s0.steps && !s2.errors.length, `three fingers: steps ${s1.steps} → ${s2.steps} ${s2.errors.join(";")}`);
  return `two fingers' tap: Undo (steps ${s0.steps} → ${s1.steps}); three fingers': Redo (→ ${s2.steps})`;
});

await item(17, "Telefon › podwójne dotknięcie i przeciągnięcie przesuwa widok", async () => {
  const c0 = await cam();
  const s0 = await st();
  const e = EMPTY();
  await T.doubleDrag(e.x, e.y, 40, -60);
  await sleep(500);
  const c1 = await cam();
  const s1 = await st();
  const moved = Math.hypot(...c1.t.map((v, i) => v - c0.t[i]));
  check(moved > 1 && near(c0.az, c1.az, 1e-3), `not a move: target moved ${moved.toFixed(1)}, azimuth ${c0.az} → ${c1.az}`);
  check(s1.steps === s0.steps && !s1.selection.length, `something else happened: steps ${s1.steps}, picked ${JSON.stringify(s1.selection)}`);
  return `double tap, the second held and dragged: the view moved ${moved.toFixed(1)} mm, not turned`;
});

await item(18, "Telefon › przyciski Cofnij i Ponów dotknięciem", async () => {
  const s0 = await st();
  await T.tap("#undo-btn");
  await sleep(1200);
  const s1 = await st();
  await T.tap("#redo-btn");
  await sleep(1500);
  const s2 = await st();
  check(s1.steps === s0.steps - 1 && s2.steps === s0.steps, `steps ${s0.steps} → ${s1.steps} → ${s2.steps}`);
  return `Cofnij: steps ${s0.steps} → ${s1.steps}; Ponów: → ${s2.steps}`;
});

await item(19, "Telefon › zaokrąglenie: dotknięcie krawędzi i pociągnięcie kropki palcem", async () => {
  const s0 = await st();
  const g = await EDGE();
  await T.tapAt(g.x, g.y);
  await sleep(800);
  const a = await st();
  check(a.selection.some((x) => x.kind === "edge"), `not an edge picked: ${JSON.stringify(a.selection)}`);
  const dot = await page().evaluate(() => { const tl = window.sg.app.tool; const g = tl.handle?.grabPoint(); const r = tl.app.view.canvas.getBoundingClientRect(); return g ? { x: r.left + g[0], y: r.top + g[1] } : null; });
  check(dot, "no dot on the picked edge");
  await T.swipe(dot.x, dot.y, dot.x - 10, dot.y - 30, { steps: 12 });
  await sleep(1200);
  let b = await st();
  check(/fillet/i.test(b.tool), `the drag started no Fillet (tool ${b.tool})`);
  await T.tap(page().locator("button.sn-done:visible").first());
  await sleep(2500);
  b = await st();
  check(b.steps === s0.steps + 1 && !b.errors.length && b.tool === "select", `steps ${s0.steps} → ${b.steps}, tool ${b.tool} ${b.errors.join(";")}`);
  const last = await page().evaluate(() => JSON.stringify(window.sg.steps().at(-1)).slice(0, 160));
  check(/fillet/i.test(last) && !/chamfer/i.test(last), `the step made is not a round: ${last}`);
  return "a tap on the top's front edge: it is picked, with its dot; the dot dragged by a finger: Fillet; ✓: a step";
});

await item(20, "Telefon › Przeglądarka: otwiera i zamyka się dotknięciem, mieści się", async () => {
  const open0 = await page().evaluate(() => document.body.classList.contains("items-open"));
  await reach("Przeglądarka"), await T.tap(topBtn("Przeglądarka"));
  await sleep(500);
  const open1 = await page().evaluate(() => document.body.classList.contains("items-open"));
  check(open1 !== open0, "a tap did not change it");
  if (!open1) { await reach("Przeglądarka"), await T.tap(topBtn("Przeglądarka")); await sleep(500); }
  const out = await outside(page(), "#items, .items-panel, #items-panel");
  const rows = await page().evaluate(() => [...document.querySelectorAll("#items *, .items-panel *")].filter((e) => e.getClientRects().length && /Bryły|Szkice|Sketch|Bryła/.test(e.textContent) && !e.children.length).map((e) => e.textContent.trim()).slice(0, 4).join(", "));
  await reach("Przeglądarka"), await T.tap(topBtn("Przeglądarka"));
  await sleep(500);
  const open2 = await page().evaluate(() => document.body.classList.contains("items-open"));
  check(!open2, "a second tap did not close it");
  check(!out.length, `it sticks out: ${out.join(", ")}`);
  return `Przeglądarka opens (${rows}) and closes by a tap; it fits the screen (it is open as the app starts on a phone: covers the top half)`;
});

await item(21, "Telefon › menu Plik: wszystkie pozycje na ekranie", async () => {
  await reach("Plik"), await T.tap(topBtn("Plik"));
  await sleep(500);
  // (A menu longer than the phone is tall scrolls: the rows below come up under a finger swiped up over it - 26.12,
  // when Plik grew a 15th row, "Eksportuj MP4 timelapse", and it was below the screen with no way to it.)
  const menu = await page().evaluate(() => { const r = [...document.querySelectorAll(".menu")].find((m) => m.offsetParent).getBoundingClientRect(); return { x: r.left + r.width / 2, top: r.top, bottom: r.bottom }; });
  const box = await outside(page(), ".menu");
  let out = await outside(page(), ".menu button");
  let swiped = "";
  if (out.length) {
    const y0 = Math.min(menu.bottom, (await page().evaluate(() => innerHeight))) - 30;
    await T.swipe(menu.x, y0, menu.x, menu.top + 40, { steps: 12 });
    await sleep(500);
    const below = out;
    out = (await outside(page(), ".menu button")).filter((o) => below.some((b) => b.split(" (")[0] === o.split(" (")[0]));
    swiped = `; ${below.length} below the screen came up under a swipe`;
  }
  const n = await page().locator(".menu button:visible").count();
  await T.tapAt(EMPTY().x, EMPTY().y);
  await sleep(400);
  check(n > 8, `only ${n} rows`);
  check(!box.length, `the menu sticks out: ${box.join(", ")}`);
  check(!out.length, `off the screen: ${out.join(", ")}`);
  return `Plik: ${n} rows, each on the screen${swiped}; a tap beside it closes it`;
});

await item(22, "Telefon › zmiana nazwy projektu: dotknięcie nazwy i klawiatura", async () => {
  // (The bar was slid along to Plik: back under a finger.)
  await reach(page().locator("#topbar .project-name").first());
  await T.tap("#topbar .project-name");
  await sleep(500);
  await page().keyboard.press("Control+A");
  await page().keyboard.type("Uchwyt");
  await page().keyboard.press("Enter");
  await sleep(600);
  const name = await page().evaluate(() => window.sg.state().project);
  check(name === "Uchwyt", `the project is called "${name}"`);
  return "the name tapped, typed with the keyboard, Enter: the project is called Uchwyt";
});

await item(23, "Telefon › karty projektów (▤): nowa karta i powrót", async () => {
  const s0 = (await st()).steps;
  const tabsBtn = page().locator(".tabs-wrap button:visible").first();
  await reach(tabsBtn);
  await T.tap(tabsBtn);
  await sleep(500);
  const add = page().locator(".menu button:visible", { hasText: /Nowy projekt w nowej karcie/ }).first();
  await T.tap(add);
  await sleep(2500);
  // A new project may ask with its start window: closed.
  const x = page().locator(".dialog .library-close:visible").first();
  if (await x.count()) { await T.tap(x); await sleep(500); }
  const a = await st();
  check(a.steps === 0, `the new tab is not an empty project (steps ${a.steps})`);
  await T.tap(page().locator(".tabs-wrap button:visible").first());
  await sleep(500);
  const rows = await page().locator(".menu button:visible", { hasText: /Uchwyt|Bez nazwy/ }).count();
  // The new tab closed by its × in the list: back to the first project.
  const xs = page().locator(".menu button:visible", { hasText: /^\s*×\s*$/ });
  const nx = await xs.count();
  await T.tap(xs.nth(nx - 1));
  await sleep(2500);
  const dlg = page().locator(".dialog button:visible", { hasText: /^\s*(Nie zapisuj|Zamknij bez zapisu|Odrzuć)\s*$/ }).first();
  if (await dlg.count()) { await T.tap(dlg); await sleep(1500); }
  const b = await st();
  const name = await page().evaluate(() => window.sg.state().project);
  check(b.steps === s0 && name === "Uchwyt", `back in the first project? steps ${b.steps}, name ${name}`);
  check(!(await page().locator(".tabs-wrap button:visible").count()) || /1/.test(await page().locator(".tabs-wrap button:visible").first().innerText()), "the tab did not close");
  return `▤ › Nowy projekt w nowej karcie: an empty project; ▤ lists ${rows}; × on the new one closes it - back in Uchwyt (steps ${b.steps})`;
});

await item(24, "Telefon › Kalkulator z lewego paska: dotknięcia klawiszy", async () => {
  await T.tap('.left-btn[data-left="calculator"]');
  await sleep(500);
  check(await page().locator(".calc:visible").count(), "no calculator");
  const out = await outside(page(), ".calc");
  const key = (k) => page().locator(".calc .calc-key:visible", { hasText: new RegExp(`^\\s*${k.replace(/[+*]/g, "\\$&")}\\s*$`) }).first();
  for (const k of ["C", "1", "2", "+", "3", "0", "="]) await T.tap(key(k));
  await sleep(300);
  const v = await page().evaluate(() => document.querySelector(".calc .calc-display")?.value);
  await T.tap(".calc .calc-x");
  await sleep(300);
  check(v === "42", `12+30 = "${v}"`);
  check(!out.length, `it sticks out: ${out.join(", ")}`);
  return "Kalkulator: C 1 2 + 3 0 = by taps gives 42; it fits; × closes it";
});

await item(25, "Telefon › Pomiar z lewego paska: dotknięcie krawędzi", async () => {
  await T.tap('.left-btn[data-left="measure"]');
  await sleep(600);
  // (The solid's left bottom edge, else its top's front edge: whichever is on the drawing now, not under a bar.)
  const g = await onCanvas([await w2s(-50, 80, 0), await EDGE()]);
  check(g, "no edge of the solid on the drawing to tap");
  await T.tapAt(g.x, g.y);
  await sleep(800);
  const card = await page().evaluate(() => [...document.querySelectorAll(".measure-card")].filter((e) => e.getClientRects().length).map((e) => e.innerText.replace(/\s+/g, " ")).join(" | "));
  const out = await outside(page(), ".measure-card");
  // Closed: the same button again.
  await T.tap(".measure-close");
  await sleep(500);
  check(/\d/.test(card), `nothing measured: "${card.slice(0, 120)}"`);
  check(!out.length, `the card sticks out: ${out.join(", ")}`);
  return `Pomiar, a tap on an edge of the solid: "${card.slice(0, 90)}…"`;
});

await item(26, "Telefon › Dopasuj (prawy pasek)", async () => {
  // Zoomed far in first (spread), then Dopasuj brings the whole solid back.
  const e = EMPTY();
  await T.pinch(e.x, e.y - 20, 60, 260, { steps: 14 });
  await sleep(400);
  const c0 = await cam();
  await T.tap(page().locator(".right-btn:visible", { hasText: /Dopasuj/ }).first());
  await sleep(1200);
  const c1 = await cam();
  check(Math.abs(c1.d - c0.d) > 5, `Dopasuj changed nothing (${c0.d.toFixed(0)} → ${c1.d.toFixed(0)})`);
  return `zoomed in to ${c0.d.toFixed(0)} mm, Dopasuj: ${c1.d.toFixed(0)} mm, the solid in view`;
});

await item(27, "Telefon › Cieniowanie (prawy pasek): wybór dotknięciem", async () => {
  await T.tap(page().locator(".right-btn:visible", { hasText: /Cieniowanie/ }).first());
  await sleep(500);
  const pop = page().locator("#popover:visible").first();
  check(await pop.count(), "nothing opened");
  const out = await outside(page(), "#popover");
  const opts = await page().evaluate(() => [...document.querySelectorAll("#popover button")].filter((b) => b.getClientRects().length).map((b) => b.innerText.replace(/\s+/g, " ").trim()).filter(Boolean));
  // A choice by a tap (Rentgen), then back (Cieniowanie): the tapped row is the one lit.
  const row = (n) => page().locator("#popover button:visible", { hasText: new RegExp(`^\\s*${n}\\s*$`) }).first();
  const lit = () => page().evaluate(() => [...document.querySelectorAll("#popover .choice-row")].filter((b) => b.classList.contains("active")).map((b) => b.innerText.trim()).join(","));
  await T.tap(row("Rentgen"));
  await sleep(500);
  const l1 = await lit();
  await T.tap(row("Cieniowanie"));
  await sleep(500);
  const l2 = await lit();
  // (Open till its button is tapped again - as it is made to.)
  await T.tap(page().locator(".right-btn:visible", { hasText: /Cieniowanie/ }).first());
  await sleep(400);
  const still = await page().evaluate(() => !!document.querySelector("#popover")?.getClientRects().length);
  check(!out.length, `it sticks out: ${out.join(", ")}`);
  check(/Rentgen/.test(l1) && /Cieniowanie/.test(l2), `the lit row: after Rentgen "${l1}", after Cieniowanie "${l2}"`);
  check(!still, "its button tapped again did not close it");
  return `Cieniowanie opens: ${opts.slice(0, 6).join(", ")}…; fits the screen; Rentgen, then Cieniowanie by taps (each lit); its button again closes it`;
});

await item(28, "Telefon › ustawienia rysunku (koło zębate): mieszczą się, strony się otwierają", async () => {
  await T.tap(page().locator('.right-btn:visible[data-right="settings"], .right-btn:visible', { hasText: /mm|cm|in/ }).first());
  await sleep(500);
  const out1 = await outside(page(), "#popover");
  const nav = page().locator(".pop-nav:visible").first();
  await T.tap(nav);
  await sleep(400);
  const out2 = await outside(page(), "#popover");
  const txt = await page().evaluate(() => [...document.querySelectorAll("#popover")].filter((e) => e.getClientRects().length).map((e) => e.innerText.replace(/\s+/g, " ").slice(0, 80)).join(" | "));
  // Closed by its button again (open till then, as it is made to).
  await T.tap(page().locator('.right-btn:visible[data-right="settings"], .right-btn:visible', { hasText: /mm|cm|in/ }).first());
  await sleep(400);
  const still = await page().evaluate(() => !!document.querySelector("#popover")?.getClientRects().length);
  check(!out1.length && !out2.length, `it sticks out: ${[...out1, ...out2].join(", ")}`);
  check(!still, "its button tapped again did not close it");
  return `the gear's settings, then its first page by a tap: "${txt}"; its button again closes it`;
});

await item(29, "Telefon › Przekrój: uchwyt przeciągnięty palcem", async () => {
  await T.tap('.left-btn[data-left="section"]');
  await sleep(1200);
  const a = await st();
  check(/section/i.test(a.tool), `no section tool (${a.tool})`);
  // A face tapped first: the cut goes on it, with its arrow.
  const tp = await onCanvas([await TOP(), await w2s(-30, 80, 25)]);
  check(tp, "no face of the solid on the drawing to tap");
  await T.tapAt(tp.x, tp.y);
  await sleep(800);
  const dot = await page().evaluate(() => { const tl = window.sg.app.tool; const h = tl.handle ?? tl.arrow ?? tl.handles?.[0]; const g = h?.grabPoint?.(); const r = window.sg.app.view.canvas.getBoundingClientRect(); return g ? { x: r.left + g[0], y: r.top + g[1] } : null; });
  let moved = "no handle found to drag";
  if (dot) {
    const before = await page().evaluate(() => JSON.stringify(window.sg.app.section?.offset ?? null));
    const whole0 = await page().evaluate(() => JSON.stringify(window.sg.app.section?.tilt ?? null));
    const c0 = await cam();
    const inp = await page().evaluate(() => { const i = window.sg.app.input; return `pointers ${i.pointers?.size ?? JSON.stringify(i.pointers)}, mode ${JSON.stringify(i.mode)}`; });
    await T.swipe(dot.x, dot.y, dot.x, dot.y - 40, { steps: 10 });
    await sleep(800);
    const after = await page().evaluate(() => JSON.stringify(window.sg.app.section?.offset ?? null));
    const whole1 = await page().evaluate(() => JSON.stringify(window.sg.app.section?.tilt ?? null));
    const c1 = await cam();
    const what = whole0 !== whole1 ? `it turned instead (tilt ${whole0} → ${whole1}): a turning arrow was taken` : !near(c0.az, c1.az, 1e-3) || !near(c0.el, c1.el, 1e-3) ? "the view turned instead" : "nothing moved";
    const under = await page().evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return `${e?.tagName}#${e?.id}.${e?.className}`; }, [dot.x, dot.y]);
    moved = before !== after ? "the cut moved" : `the cut did not move (the arrow's head at ${Math.round(dot.x)},${Math.round(dot.y)} on ${under}; offset ${before} → ${after}; tool ${(await st()).tool}; input before: ${inp}; ${what})`;
  }
  // The cut taken off again (it stays on otherwise, and the faces after it would be cut): Opcje › Usuń przekrój.
  await T.tap(word("Opcje"));
  await sleep(400);
  const del = page().locator("button:visible", { hasText: /^\s*Usuń przekrój\s*$/ }).first();
  const hadDel = !!(await del.count());
  if (hadDel) { await T.tap(del); await sleep(800); }
  const end = page().locator('button.sn-end-btn:visible[title="Zakończ przekrój"]').first();
  if (await end.count()) { await T.tap(end); await sleep(600); }
  const left = await page().evaluate(() => !!window.sg.app.section);
  check(hadDel && !left, `the cut is still on (Opcje › Usuń przekrój ${hadDel ? "tapped" : "not found"})`);
  check(dot && moved === "the cut moved", moved);
  return `Przekrój: a tap on the top face, ${moved} by a finger on its arrow; Opcje › Usuń przekrój takes it off`;
});

await item(30, "Telefon › szybkie przyciski przy zaznaczonej ścianie mieszczą się", async () => {
  const f = await TOP();
  await T.tapAt(f.x, f.y);
  await sleep(800);
  const names = await page().evaluate(() => [...document.querySelectorAll(".quick-actions button")].filter((b) => b.getClientRects().length).map((b) => b.innerText.replace(/\s+/g, " ").trim()).filter(Boolean));
  const out = await outside(page(), ".quick-actions button");
  const c = await cut(page(), ".quick-actions button");
  check(names.length, "no quick buttons beside the picked face");
  check(!out.length, `off the screen: ${out.join(", ")}`);
  check(!c.length, `labels cut short: ${c.join(", ")}`);
  return `the top face tapped: ${names.length} quick buttons (${names.slice(0, 6).join(", ")}…), each on the screen, readable`;
});

await item(31, "Telefon › szybki przycisk uruchamia narzędzie, Anuluj je zamyka bez kroku", async () => {
  const s0 = await st();
  if (!s0.selection.some((x) => x.kind === "face")) { const f = await TOP(); await T.tapAt(f.x, f.y); await sleep(800); }
  const b = page().locator(".quick-actions button:visible", { hasText: /^\s*Przesuń\s*$/ }).first();
  const name = (await b.innerText()).replace(/\s+/g, " ").trim();
  await T.tap(b);
  await sleep(1200);
  const a = await st();
  check(a.tool !== "select", `"${name}" started no tool (${a.tool})`);
  const words = await page().evaluate(() => [...document.querySelectorAll("button.sn-end-btn")].filter((b) => b.getClientRects().length).map((b) => b.title));
  // (The bottom line's ✕ beside ✓: its name is in its title.)
  const cancel = page().locator("button.sn-end-btn:visible:not(.sn-done):not(.sn-exit):not(.sn-all):not(.sn-cfg)").filter({ has: page().locator("svg") }).last();
  check(await cancel.count(), `no Cancel on the screen while ${a.tool} is on (${words.join(", ")})`);
  await T.tap(cancel);
  await sleep(1200);
  const z = await st();
  check(z.tool === "select" && z.steps === s0.steps, `after Cancel: tool ${z.tool}, steps ${s0.steps} → ${z.steps}  (the end buttons: ${words.join(", ")})`);
  await T.tapAt(EMPTY().x, EMPTY().y);
  await sleep(400);
  return `"${name}" tapped: ${a.tool}; Anuluj: back to picking, no step made`;
});

await item(32, "Telefon › długa lista (Utwórz) przewija się palcem", async () => {
  await T.tap(word("Utwórz"));
  await sleep(500);
  const box = await page().evaluate(() => { const s = [...document.querySelectorAll(".sn-sheet")].find((e) => e.getClientRects().length); if (!s) return null; let e = s.querySelector("button.sn-word"); while (e && e !== document.body && !(e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; const r = (e ?? s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height, top0: e?.scrollTop ?? -1, can: !!e && e !== document.body }; });
  check(box, "Utwórz opened no list");
  check(box.can, "the list does not scroll (all fits, or nothing scrolls)");
  await T.swipe(box.x, box.y + box.h * 0.3, box.x, box.y - box.h * 0.3, { steps: 12 });
  await sleep(500);
  const top1 = await page().evaluate(() => { const s = [...document.querySelectorAll(".sn-sheet")].find((e) => e.getClientRects().length); let e = s?.querySelector("button.sn-word"); while (e && e !== document.body && !(e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; return e?.scrollTop ?? -1; });
  const a = await st();
  await T.tap(word("Utwórz")).catch(() => {});
  await sleep(400);
  check(top1 > box.top0 + 20, `the swipe did not scroll it (${box.top0} → ${top1})`);
  check(a.tool === "select" && a.steps === (await st()).steps, `the swipe started something: ${a.tool}`);
  return `Utwórz's list, a finger swiped up in it: scrolled ${Math.round(top1 - box.top0)} px, nothing started`;
});

await item(33, "Telefon › Historia: otwiera się dotknięciem, kroki widać, zamyka się", async () => {
  await reach("Historia"), await T.tap(topBtn("Historia"));
  await sleep(600);
  const h = await page().evaluate(() => { const e = document.getElementById("history"); return e && e.getClientRects().length ? e.innerText.replace(/\s+/g, " ").slice(0, 120) : null; });
  const out = await outside(page(), "#history");
  await reach("Historia"), await T.tap(topBtn("Historia")).catch(() => {});
  await sleep(500);
  const shut = await page().evaluate(() => !document.getElementById("history")?.getClientRects().length || !document.body.classList.contains("history-open"));
  check(h, "History did not open");
  check(!out.length, `it sticks out: ${out.join(", ")}`);
  check(shut, "a second tap did not close it");
  return `Historia: "${h.slice(0, 80)}…", on the screen; a second tap closes it`;
});

await item(34, "Telefon › dolne Więcej: wszystkie narzędzia, lista mieści się", async () => {
  await T.tap(page().locator("button.sn-end-btn.sn-all:visible").first());
  await sleep(600);
  const shown = await page().evaluate(() => [...document.querySelectorAll(".sn-sheet, .dialog")].filter((e) => e.getClientRects().length).map((e) => e.className).join(", "));
  const out = await outside(page(), ".sn-sheet, .dialog");
  const n = await page().evaluate(() => [...document.querySelectorAll(".sn-sheet button, .dialog button")].filter((b) => b.getClientRects().length).length);
  await T.tap(page().locator("button.sn-end-btn.sn-all:visible").first()).catch(() => {});
  await sleep(400);
  await calm();
  check(n > 5, `nothing listed (${shown})`);
  check(!out.length, `it sticks out: ${out.join(", ")}`);
  return `Więcej at the bottom: ${n} buttons (${shown}), on the screen`;
});

// ============================================================================ the phone, sideways
/** The number pad and the value box: both on the screen, the pad not over the box. */
const padAndBox = () =>
  page().evaluate(() => {
    const r = (e) => e && e.getClientRects().length ? e.getBoundingClientRect() : null;
    const pad = r([...document.querySelectorAll("[class*=numpad]")].find((e) => e.getClientRects().length));
    const box = r([...document.querySelectorAll(".dim-widget input")].find((e) => e.getClientRects().length));
    const over = pad && box && !(pad.right <= box.left || pad.left >= box.right || pad.bottom <= box.top || pad.top >= box.bottom);
    const on = (q) => q && q.left >= 0 && q.top >= 0 && q.right <= innerWidth + 1 && q.bottom <= innerHeight + 1;
    return { pad: !!pad, box: !!box, over: !!over, padOn: on(pad), boxOn: on(box), padR: pad && [pad.left, pad.top, pad.right, pad.bottom].map(Math.round), boxR: box && [box.left, box.top, box.right, box.bottom].map(Math.round) };
  });
/** A rectangle in a new XY sketch by taps (the bottom line's words), leaving its value box up. */
async function rectangle() {
  await T.tap(word("Szkic"));
  await sleep(600);
  await T.tap(page().locator("button.sn-verb:visible", { hasText: /^XY$/ }).first());
  await sleep(1500);
  await T.tap(word("Rysuj"));
  await sleep(400);
  await T.tap(page().locator(".sn-sheet button.sn-word:visible", { hasText: /^\s*Prostokąt/ }).first());
  await sleep(400);
  const m = await mid();
  await T.tapAt(m.x - 50, m.y - 30);
  await sleep(300);
  await T.tapAt(m.x + 50, m.y + 30);
  await sleep(800);
}
async function leaveSketch() {
  await T.tap(page().locator("button.sn-word:visible, button.sn-end-btn:visible", { hasText: /^\s*Wyjdź\s*$/ }).first());
  await sleep(1200);
}
/** More (top) › App settings. */
async function appSettings() {
  await reach("Więcej");
  await T.tap(topBtn("Więcej"));
  await sleep(500);
  await T.tap(menuItem(/^Ustawienia aplikacji/));
  await sleep(700);
}

if (!ONLY.length || ONLY.some((n) => n >= 35 && n <= 39)) await device(PHONE_WIDE, { raw: !ONLY.length || ONLY.includes(35) });

await item(35, "Telefon bokiem › okno startowe mieści się i zamyka", async () => {
  await page().waitForSelector(".library-close", { state: "visible", timeout: 30000 });
  await sleep(700);
  const out = await outside(page(), ".dialog");
  const close = await outside(page(), ".library-close");
  await T.tap(".library-close");
  const ask = page().locator(".tutorial-ask button").first();
  try { await ask.waitFor({ state: "visible", timeout: 2500 }); await T.tap(ask); } catch {}
  await sleep(400);
  check(!close.length, "its × is off the screen");
  check(!(await page().locator(".dialog:visible").count()), "it did not close by a tap on ×");
  return out.length ? `the window is taller than the screen (${out.join(", ")}), scrolls inside; × on the screen, closes it` : "it fits the screen; × closes it";
});

await item(36, "Telefon bokiem › górny pasek: wszystkie przyciski na ekranie", async () => {
  return reachAll();
});

await item(37, "Telefon bokiem › dolny pasek i paski boczne na ekranie, podpisy całe", async () => {
  const out = await outside(page(), ".sn-word, .sn-end-btn, .right-btn");
  const c = await cut(page(), "button.sn-word, button.sn-end-btn");
  check(!out.length, `off the screen: ${out.join(", ")}`);
  check(!c.length, `labels cut short: ${c.join(", ")}`);
  return "the bottom line and the side rails on the screen, every label whole";
});

await item(38, "Telefon bokiem › szkic: prostokąt, klawiatura nie zasłania pola", async () => {
  await rectangle();
  const pb = await padAndBox();
  const b = await banner();
  await leaveSketch();
  check(/Brakuje 4 wymiar/.test(b), `no rectangle drawn (${b})`);
  check(pb.pad && pb.box, `pad ${pb.pad}, box ${pb.box}`);
  check(pb.padOn && pb.boxOn, `off the screen: pad ${pb.padR}, box ${pb.boxR}`);
  check(!pb.over, `the pad covers the box: pad ${pb.padR}, box ${pb.boxR}`);
  return `a rectangle by taps; the pad (${pb.padR}) and its box (${pb.boxR}) both on the screen, apart`;
});

await item(39, "Telefon bokiem › Ustawienia aplikacji dotknięciem: mieszczą się", async () => {
  await appSettings();
  const tabs = page().locator(".app-settings .aps-tab:visible");
  const n = await tabs.count();
  const bad = [];
  for (let i = 0; i < n; i++) {
    await T.tap(tabs.nth(i));
    await sleep(300);
    const o = await outside(page(), ".app-settings .aps-tab, .app-settings .library-close");
    if (o.length) bad.push(o.join(", "));
  }
  const win = await outside(page(), ".app-settings");
  await T.tap(".app-settings .library-close");
  await sleep(400);
  check(n === 5, `${n} tabs`);
  check(!bad.length, `off the screen: ${bad.join(" | ")}`);
  check(!win.length, `the window sticks out: ${win.join(", ")}`);
  return `More › Ustawienia aplikacji: the window, its ${n} tabs (each tapped) and × on the screen`;
});

// ============================================================================ the tablet, sideways
if (!ONLY.length || ONLY.some((n) => n >= 40 && n <= 47)) await device(TABLET);

await item(40, "Tablet › paski na ekranie, podpisy całe", async () => {
  const out = await outside(page(), "#topbar button, .sn-word, .sn-end-btn, .right-btn, .left-btn");
  const c = await cut(page(), "button.sn-word, button.sn-end-btn, #topbar button");
  check(!out.length, `off the screen: ${out.join(", ")}`);
  check(!c.length, `labels cut short: ${c.join(", ")}`);
  return "the top bar, the bottom line and the side rails on the screen, every label whole";
});

let apsBox = null;
const apsRect = () => page().evaluate(() => { const r = document.querySelector(".app-settings").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
await item(41, "Tablet › Ustawienia aplikacji: zakładki dotknięciem", async () => {
  await appSettings();
  const tabs = page().locator(".app-settings .aps-tab:visible");
  const n = await tabs.count();
  const seen = [];
  for (let i = 0; i < n; i++) {
    await T.tap(tabs.nth(i));
    await sleep(300);
    const on = await page().evaluate(() => [...document.querySelectorAll(".app-settings .aps-tab")].filter((t) => t.classList.contains("on")).map((t) => t.innerText.trim()).join(""));
    const rows = await page().locator(".app-settings .aps-body .pop-row:visible").count();
    seen.push(`${on} (${rows})`);
  }
  check(n === 5 && new Set(seen).size === 5, `tabs: ${seen.join(", ")}`);
  await T.tap(tabs.first());
  await sleep(300);
  apsBox = await apsRect();
  return `each tab by a tap: ${seen.join(", ")} rows`;
});

await item(42, "Tablet › Rozmiar interfejsu przyciskami + i − palcem", async () => {
  await appSettings();
  const row = page().locator(".app-settings .scale-row:visible").first();
  const val = async () => (await row.innerText()).match(/(\d+)\s*%/)?.[1];
  // (The page's viewport is scaled: a phone's or tablet's browser draws it all bigger - the page is narrower in CSS px.)
  const fs = () => page().evaluate(() => `${innerWidth} px wide, ${/initial-scale=([\d.]+)/.exec(document.querySelector('meta[name="viewport"]').content)?.[1]}×`);
  const v0 = await val();
  const f0 = await fs();
  await T.tap(row.locator(".scale-btn", { hasText: "+" }));
  await sleep(600);
  const v1 = await val();
  const f1 = await fs();
  // (25.12, asked for: the words are never cut short - what does not fit is a finger's swipe away.)
  const bar = await page().evaluate(() => {
    const words = ["file-btn", "items-btn", "history-btn", "more-btn"].map((id) => {
      const b = document.getElementById(id);
      const r = b?.getBoundingClientRect();
      const cut = b ? [b, ...b.querySelectorAll("*")].some((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow === "hidden") : true;
      return { id, text: (b?.innerText ?? "").trim(), w: Math.round(r?.width ?? 0), right: Math.round(r?.right ?? 0), cut };
    });
    const name = document.getElementById("project-name")?.getBoundingClientRect();
    return { words, name: Math.round(name?.width ?? 0), width: innerWidth, scrolls: document.getElementById("topbar").classList.contains("tb-scrolls") };
  });
  check(bar.words.every((b) => b.text.length >= 3 && b.w >= 30 && !b.cut && (bar.scrolls || b.right <= bar.width + 1)), `the top bar at ${v1}%: ${JSON.stringify(bar)}`);
  check(bar.name >= 80, `the project's name squeezed to ${bar.name} px`);
  await T.tap(page().locator(".app-settings .scale-row:visible .scale-btn", { hasText: "−" }).first());
  await sleep(600);
  const v2 = await val();
  check(Number(v1) > Number(v0), `+ did not grow it (${v0}% → ${v1}%)`);
  check(/1\.1×/.test(f1), `the page was not scaled: ${f1}`);
  check(v2 === v0, `− did not give it back (${v1}% → ${v2}%)`);
  await T.tap(".app-settings .library-close");
  await sleep(400);
  return `Rozmiar interfejsu: ${v0}% → + ${v1}% (the page: ${f0} → ${f1}; the top bar's words ${bar.words.map((b) => `"${b.text}" ${b.w} px`).join(", ")}, the name ${bar.name} px) → − ${v2}%`;
});

await item(43, "Tablet › okno przesunięte palcem za pasek tytułu, zapamiętane", async () => {
  await appSettings();
  const a = await apsRect();
  const hx = a.x + 60, hy = a.y + 34;
  await T.spot(page().locator(".app-settings > .library-head"));
  await T.swipe(hx, hy, hx - 150, hy + 90, { steps: 14 });
  await sleep(500);
  const b = await apsRect();
  check(Math.abs(b.x - a.x + 150) < 6 && Math.abs(b.y - a.y - 90) < 6, `moved by ${Math.round(b.x - a.x)}, ${Math.round(b.y - a.y)} (not -150, 90)`);
  await T.tap(".app-settings .library-close");
  await sleep(400);
  await appSettings();
  const c = await apsRect();
  check(Math.abs(c.x - b.x) < 3 && Math.abs(c.y - b.y) < 3, `opened again at ${Math.round(c.x)},${Math.round(c.y)}, not where it was left (${Math.round(b.x)},${Math.round(b.y)})`);
  await T.tap(".app-settings .library-close");
  await sleep(400);
  return `its title bar dragged by a finger: moved -150, +90 px; closed and opened again - in the same place`;
});

await item(44, "Tablet › okno powiększone palcem za dolny róg", async () => {
  await appSettings();
  const a = await apsRect();
  const cx = a.x + a.w - 8, cy = a.y + a.h - 8;
  await T.swipe(cx, cy, cx + 90, cy + 70, { steps: 14 });
  await sleep(500);
  const b = await apsRect();
  check(b.w > a.w + 40 && b.h > a.h + 30, `size ${Math.round(a.w)}x${Math.round(a.h)} → ${Math.round(b.w)}x${Math.round(b.h)}`);
  await T.tap(".app-settings .library-close");
  await sleep(400);
  return `the lower right corner dragged by a finger: ${Math.round(a.w)}x${Math.round(a.h)} → ${Math.round(b.w)}x${Math.round(b.h)}`;
});

await item(45, "Tablet › Historia otwiera się dotknięciem i mieści się", async () => {
  await reach("Historia"), await T.tap(topBtn("Historia"));
  await sleep(600);
  const on = await page().evaluate(() => !!document.getElementById("history")?.getClientRects().length);
  const out = await outside(page(), "#history");
  await reach("Historia"), await T.tap(topBtn("Historia"));
  await sleep(500);
  check(on, "History did not open");
  check(!out.length, `it sticks out: ${out.join(", ")}`);
  return "Historia opens and closes by taps, on the screen";
});

const zoom2D = () => page().evaluate(() => { const m = /matrix\(([^)]+)\)/.exec(document.querySelector("svg.d2-svg").children[1].getAttribute("transform")); return m[1].split(/[ ,]+/).map(Number); });
await item(46, "Tablet › tryb 2D: linia dwoma dotknięciami", async () => {
  await T.tap(".mode-2d");
  await page().waitForSelector("svg.d2-svg", { state: "visible", timeout: 10000 });
  await sleep(600);
  const n0 = (await d2(page())).ents.length;
  await T.tap(page().locator("button.d2-rbtn.big:visible", { hasText: /Linia/ }).first());
  await sleep(400);
  const svg = await page().evaluate(() => { const r = document.querySelector("svg.d2-svg").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await T.tapAt(svg.x - 120, svg.y);
  await sleep(300);
  await T.tapAt(svg.x + 120, svg.y - 60);
  await sleep(500);
  const a = await d2(page());
  // Ended by the question's own button, or the tool again.
  const end = page().locator(".d2-ask button:visible", { hasText: /Zakończ|Enter|Koniec/ }).first();
  if (await end.count()) await T.tap(end);
  else await T.tap(page().locator("button.d2-rbtn.big:visible", { hasText: /Linia/ }).first());
  await sleep(400);
  const b = await d2(page());
  check(b.ents.length === n0 + 1, `objects ${n0} → ${b.ents.length} (asking "${a.ask}")`);
  return `2D › Linia, two taps on the drawing: a line (objects ${n0} → ${b.ents.length}); the question said "${a.ask}"`;
});

await item(47, "Tablet › tryb 2D: palce przybliżają i przesuwają rysunek", async () => {
  const svg = await page().evaluate(() => { const r = document.querySelector("svg.d2-svg").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.6 }; });
  const m0 = await zoom2D();
  await T.pinch(svg.x, svg.y, 80, 240, { steps: 14 });
  await sleep(500);
  const m1 = await zoom2D();
  await T.twoPan(svg.x, svg.y, 100, 50, { steps: 14 });
  await sleep(500);
  const m2 = await zoom2D();
  const n = (await d2(page())).ents.length;
  await T.tap(page().locator(".mode-3d:visible").last());
  await sleep(1500);
  check(Math.abs(m1[0]) > Math.abs(m0[0]) * 1.3, `spread: scale ${m0[0].toFixed(3)} → ${m1[0].toFixed(3)}`);
  check(Math.hypot(m2[4] - m1[4], m2[5] - m1[5]) > 40, `two fingers moved it ${Math.round(m2[4] - m1[4])}, ${Math.round(m2[5] - m1[5])} px`);
  check(n === 1, `the fingers drew or changed something: ${n} objects`);
  return `spread: scale ×${(m1[0] / m0[0]).toFixed(2)}; two fingers: moved ${Math.round(m2[4] - m1[4])}, ${Math.round(m2[5] - m1[5])} px; nothing drawn; back to 3D`;
});

// ============================================================================ the tablet, upright
if (!ONLY.length || ONLY.some((n) => n >= 48)) await device(TABLET_TALL);

await item(48, "Tablet pionowo › paski na ekranie, podpisy całe", async () => {
  const out = await outside(page(), ".sn-word, .sn-end-btn, .right-btn, .left-btn");
  const c = await cut(page(), "button.sn-word, button.sn-end-btn");
  check(!out.length, `off the screen: ${out.join(", ")}`);
  check(!c.length, `labels cut short: ${c.join(", ")}`);
  return `${await reachAll()}; the bottom line and the side rails on the screen, every label whole`;
});

await item(49, "Tablet pionowo › szkic: klawiatura numeryczna nie zasłania pola", async () => {
  await rectangle();
  const pb = await padAndBox();
  const b = await banner();
  check(/Brakuje 4 wymiar/.test(b), `no rectangle drawn (${b})`);
  check(pb.box, "no value box");
  check(!pb.pad || (pb.padOn && !pb.over), `pad ${pb.padR}, box ${pb.boxR}`);
  return pb.pad ? `the pad (${pb.padR}) and its box (${pb.boxR}) both on the screen, apart` : `no pad on a tablet (the box at ${pb.boxR}: the screen keyboard types into it)`;
});

await item(50, "Tablet pionowo › wymiar wpisany, Wyjdź, bryła strzałką", async () => {
  const s0 = await st();
  const key = (k) => page().locator("[class*=numpad] button:visible", { hasText: new RegExp(`^\\s*${k}\\s*$`) }).first();
  if (await key("↵").count()) {
    for (let i = 0; i < 4; i++) await T.tap(key("⌫"));
    await T.tap(key("3"));
    await T.tap(key("0"));
    await T.tap(key("↵"));
  }
  await sleep(700);
  const b = await banner();
  await leaveSketch();
  const tip = await page().evaluate(() => { const tl = window.sg.app.tool; const g = tl.handle?.grabPoint(); const r = tl.app.view.canvas.getBoundingClientRect(); return g ? { x: r.left + g[0], y: r.top + g[1] } : null; });
  check(tip, "no arrow on the shape after Wyjdź");
  await T.swipe(tip.x, tip.y, tip.x, tip.y - 100, { steps: 16 });
  await sleep(1200);
  await T.tap(page().locator("button.sn-done:visible").first());
  await sleep(2000);
  const a = await st();
  check(/Brakuje 3 wymiar/.test(b), `the width was not set (${b})`);
  check(a.bodies === 1 && !a.errors.length, `bodies ${a.bodies} ${a.errors.join(";")}`);
  return `30 on the pad: "${b}"; Wyjdź; the arrow dragged by a finger, ✓: a solid (steps ${s0.steps} → ${a.steps})`;
});

// ============================================================================ the report
const failed = t.finish(T.errors.slice(seenErrors));
writeFileSync(`${SHOTS}/touch-01-results${ONLY.length ? "-part" : ""}.json`, JSON.stringify(results, null, 1));
await T.browser.close();
process.exit(failed ? 1 : 0);
