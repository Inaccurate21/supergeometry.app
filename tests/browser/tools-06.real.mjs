/**
 * Tool tests, batch 6 (TESTY-NARZEDZI.md, items 251-300): 2D design's tools - the rest of Start (hatch, modify,
 * annotate, blocks) and the Draw and Modify tabs. Done as in batch 1 (tools-01.real.mjs): real mouse and keyboard,
 * the app's state only read. What a tool works on is drawn first on the command line (typed, as a person types it);
 * the tool itself is taken from its ribbon button and used by clicks on the drawing, Enter, the numbers it asks for
 * typed, the words of its question line clicked. Then: the drawing changed as the tool says, no error said; Ctrl+Z
 * takes it back.
 *
 *   node tests/browser/tools-06.real.mjs            (SG_ONLY=259,295 runs those items alone)
 */
import { open, start2D, suite, click, clickAt, sleep, check, d2, cmd, idle, toScreen, under } from "./lib.mjs";
import { shown, missed, englishShown, dialogOk } from "./toolkit.mjs";

const { browser, page, errors } = await open();
const t = suite("tools-06");
t.use(page);
await start2D(page);

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const results = [];
let seenErrors = 0;

/** What the screen shows, checked for English the app could not translate; kept for the report. */
let words0 = [];
let seen = [];
async function look() {
  const s = await shown(page);
  seen.push(...(await englishShown(page, words0, s)));
}
async function item(nr, name, fn) {
  if (ONLY.length && !ONLY.includes(nr)) return;
  words0 = await missed(page);
  seen = [];
  let note = "";
  const ok = await t.step(`${nr}`, name, async () => {
    note = (await fn()) ?? "";
    const pageErr = errors.slice(seenErrors);
    check(!pageErr.length, `page errors: ${pageErr.join("; ")}`);
    check(!seen.length, `English on the screen: ${[...new Set(seen)].join(" | ")}`);
    return note;
  });
  seenErrors = errors.length;
  results.push({ nr, name, ok, note, english: [...new Set(seen)] });
  // (A window a tool left open: its Anuluj.)
  for (let i = 0; i < 2; i++) {
    const c = page.locator(".dialog button:visible, .d2-modal button:visible, .d2-mtext button:visible", { hasText: /^\s*(Anuluj|Cancel)/ }).first();
    if (await c.count()) await click(page, c).catch(() => {});
    const x = page.locator(".d2-modal:visible .bim-close").first();
    if (await x.count()) await click(page, x).catch(() => {});
  }
  await idle(page);
}

// ---------------------------------------------------------------------------------------------------- the drawing
const ents = async () => (await d2(page)).ents;
const print = async () => JSON.stringify((await ents()).map((e) => [e.tag, e.d, e.cx, e.cy, e.r, e.stroke, e.dash, e.text]));
const errSaid = () => page.evaluate(() => [...document.querySelectorAll(".d2-msg.d2-err")].map((m) => m.textContent ?? ""));
const clear = async () => {
  await idle(page);
  await page.keyboard.press("Control+a");
  await sleep(80);
  await page.keyboard.press("Delete");
  await sleep(150);
  await idle(page);
};
const line = (x1, y1, x2, y2) => cmd(page, "L", `${x1},${y1}`, `${x2},${y2}`, "");
const rect = (x1, y1, x2, y2) => cmd(page, "REC", `${x1},${y1}`, `${x2},${y2}`);
const circle = (x, y, r) => cmd(page, "C", `${x},${y}`, `${r}`);

/** A press on a point of the drawing (its own coordinates), checked to be on the drawing. */
async function atW(x, y, o = {}) {
  const [sx, sy] = await toScreen(page, x, y);
  const top = await under(page, sx, sy);
  check(/^(svg|g|path|circle|rect|line|ellipse|text|tspan|polyline|polygon)/.test(top), `the drawing at (${x}, ${y}) is under ${top}`);
  await clickAt(page, sx, sy, o);
  await sleep(300);
}
/** A tool's button on the ribbon, by its command's name: the tabs tried in turn until one has it. */
async function rbtn(name) {
  const btn = `.d2-rbtn[data-name="${name}"]`;
  if (!(await page.locator(`${btn}:visible`).count())) {
    const tabs = page.locator(".d2-rtab:not(.d2-rtab-edit)");
    for (let i = 0; i < (await tabs.count()); i++) {
      await click(page, tabs.nth(i));
      await sleep(150);
      if (await page.locator(`${btn}:visible`).count()) break;
    }
  }
  await click(page, btn, { fx: 0.3 });
  await sleep(350);
}
/** A word of the question line (a tool's option: R - its radius...), by its first letters. */
const kw = (w) => async () => {
  const b = page.locator(".d2-ask button:visible", { hasText: new RegExp(`^\\s*${w}`, "i") }).first();
  check(await b.count(), `no "${w}" on the question line (${(await d2(page)).askButtons.join(", ")})`);
  await click(page, b);
  await sleep(300);
};
/** Typed as a person types it (into the box by the pointer, or the window in focus), then Enter. */
const type = (s, enter = true) => async () => {
  await page.keyboard.type(String(s), { delay: 30 });
  if (enter) await page.keyboard.press("Enter");
  await sleep(350);
};
/** The last click settled (its size boxes closed with Enter, as a person does) until the question moves on. */
const settle = async () => {
  const a = (await d2(page)).ask;
  for (let i = 0; i < 3 && (await d2(page)).ask === a; i++) {
    await page.keyboard.press("Enter");
    await sleep(300);
  }
};
const key = (k) => async () => {
  await page.keyboard.press(k);
  await sleep(300);
};
/** The window a tool opened: its OK (after `fill`, if given). */
const ok = (fill) => async () => {
  await sleep(300);
  await look();
  if (fill) await fill();
  // (Its main button: the app's dialogs and 2D design's own windows mark it the same way.)
  const main = page.locator(".dialog:visible button.primary, .d2-modal:visible button.primary").first();
  if (await main.count()) await click(page, main);
  else await dialogOk(page, /^\s*(OK|Utwórz|Wstaw|Zastosuj|Rysuj|Dodaj)(\s|Enter|$)/);
  await sleep(500);
};
/** The name typed into the window's first box (all of it replaced). */
const named = (n) => async () => {
  await click(page, page.locator(".dialog input:visible, .d2-modal input:visible").first());
  await page.keyboard.press("Control+a");
  await page.keyboard.type(n);
};

/**
 * One tool: the drawing cleared, `setup` typed, the tool from its ribbon button, `steps` (a point clicked, or a step
 * of its own), Esc. `want`: how many more (or fewer) objects there are then ("same": as many, changed); `test` checks
 * what was made. Ctrl+Z (as many times as the tool made changes, up to 4) brings the drawing back.
 */
async function t2(name, o) {
  await clear();
  if (o.setup) await o.setup();
  await idle(page);
  const h0 = await print();
  const n0 = (await ents()).length;
  const err0 = (await errSaid()).length;
  await rbtn(name);
  const a0 = await d2(page);
  // (Asked on the question line - or in a window first: which block, which points.)
  const win = await page.locator(".dialog:visible, .d2-modal:visible, .d2-mtext:visible").count();
  check((a0.asking && a0.ask) || win, `${name}: nothing asked (tool ${a0.tool})`);
  await look();
  const asked = [a0.ask || "(okno)"];
  for (const s of o.steps ?? []) {
    if (typeof s === "function") await s();
    else await atW(...s);
    const a = (await d2(page)).ask;
    if (a && asked.at(-1) !== a) asked.push(a);
  }
  await look();
  await sleep(300);
  if (!o.keepOn) await idle(page);
  const e1 = await ents();
  const h1 = await print();
  check(h1 !== h0, `the drawing is the same (asked: ${asked.join(" › ")})`);
  const want = o.want ?? 1;
  if (typeof want === "number") check(e1.length === n0 + want, `objects ${n0} → ${e1.length}, not ${n0 + want} (asked: ${asked.join(" › ")})`);
  if (o.test) await o.test(e1);
  const said = (await errSaid()).slice(err0);
  check(!said.length, `said: ${said.join("; ")}`);
  let undos = 0;
  for (; undos < 4 && (await print()) !== h0; undos++) {
    await page.keyboard.press("Control+z");
    await sleep(400);
  }
  check((await print()) === h0, `Ctrl+Z ×${undos}: not back as it was`);
  const what = e1.length !== n0 ? `objects ${n0} → ${e1.length}` : "the objects changed";
  return `${a0.tool || name}: ${asked.join(" › ")} - ${o.how}; ${what}; Ctrl+Z${undos > 1 ? ` ×${undos}` : ""} takes it back`;
}

const num = (s) => (s.match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []).map(Number);
const near = (a, b, tol = 0.6) => Math.abs(a - b) <= tol;
const L1 = () => line(10, 10, 50, 10);
/** Two lines that would meet at a corner (50, 10) but do not reach it. */
const corner = async () => {
  await line(10, 10, 44, 10);
  await line(50, 16, 50, 45);
};

// ============================================================================ 251-266: Start
await item(251, "2D › Start › Rysuj › Kreskowanie", () => t2("HATCH", { setup: () => rect(10, 10, 50, 40), steps: [[30, 25], key("Enter")], how: "a click inside a rectangle, Enter" }));
await item(252, "2D › Start › Modyfikuj › Przesuń", () => t2("MOVE", { setup: L1, steps: [[30, 10], key("Enter"), [30, 10], [30, 40]], want: "same", how: "the line, Enter, the base point, where to",
  test: async (e) => check(e.some((x) => num(x.d)[1] > 35), `not moved: ${e.map((x) => x.d).join(" ")}`) }));
await item(253, "2D › Start › Modyfikuj › Kopiuj", () => t2("COPY", { setup: L1, steps: [[30, 10], key("Enter"), [30, 10], [30, 40]], how: "the line, Enter, the base point, where to" }));
await item(254, "2D › Start › Modyfikuj › Skaluj", () => t2("SCALE", { setup: L1, steps: [[30, 10], key("Enter"), [10, 10], type(2)], want: "same", how: "the line, Enter, the base point, 2 typed" }));
await item(255, "2D › Start › Modyfikuj › Obróć", () => t2("ROTATE", { setup: L1, steps: [[30, 10], key("Enter"), [10, 10], type(90)], want: "same", how: "the line, Enter, the point it turns round, 90 typed" }));
await item(256, "2D › Start › Modyfikuj › Lustro", () => t2("MIRROR", { setup: L1, steps: [[30, 10], key("Enter"), [0, 30], [60, 30]], how: "the line, Enter, two points of the mirror line" }));
await item(257, "2D › Start › Modyfikuj › Odsunięcie", () => t2("OFFSET", { setup: L1, steps: [[30, 10], key("Enter"), [30, 30]], how: "the line, Enter, the side clicked" }));
await item(258, "2D › Start › Modyfikuj › Przytnij", () => t2("TRIM", {
  setup: async () => { await line(0, 0, 90, 0); await line(30, -20, 30, 30); await line(60, -20, 60, 30); },
  steps: [[45, 0]], how: "the part between two uprights clicked",
}));
await item(259, "2D › Start › Modyfikuj › Zaokrąglenie", () => t2("FILLET", { setup: corner, steps: [kw("Promień"), type(5), [30, 10], [50, 30]], how: "R 5, two lines that miss each other's end", want: 1 }));
await item(260, "2D › Start › Modyfikuj › Wymaż", () => t2("ERASE", { setup: L1, steps: [[30, 10], key("Enter")], want: -1, how: "the line, Enter" }));
await item(261, "2D › Start › Opisy › Tekst wielowierszowy", () => t2("MTEXT", { steps: [[10, 40], [70, 20], key("Enter"), type("AB", false), key("Control+Enter")], how: "two corners, Enter (the width as clicked), AB typed, Ctrl+Enter",
  test: async (e) => check(e.some((x) => x.text.includes("AB")), "no AB") }));
await item(262, "2D › Start › Opisy › Wymiar liniowy", () => t2("DIMLINEAR", { setup: L1, steps: [[10, 10], [50, 10], [30, 0]], how: "two ends, where the line goes" }));
await item(263, "2D › Start › Opisy › Odnośnik", () => t2("MLEADER", { setup: L1, steps: [[50, 10], [70, 30], key("Enter"), key("Enter"), type("AB", false), key("Control+Enter")], how: "the end it points at, where its text goes, Enter (the point as clicked), Enter (no more bends), AB typed, Ctrl+Enter",
  test: async (e) => check(e.some((x) => x.text.includes("AB")), "no AB") }));

/** A line turned into a construction line (typed: CONSTRUCTION, the line, Enter). */
const consLine = async (x1, y1, x2, y2) => {
  await line(x1, y1, x2, y2);
  await cmd(page, "CONSTRUCTION");
  await atW((x1 + x2) / 2, (y1 + y2) / 2);
  await page.keyboard.press("Enter");
  await sleep(300);
  await idle(page);
};
await item(264, "2D › Start › props › Dopasuj właściwości", () => t2("MATCHPROP", {
  setup: async () => { await consLine(10, 10, 50, 10); await line(10, 30, 50, 30); },
  steps: [[30, 10], [30, 30], key("Enter")], want: "same", how: "a construction line, then a plain one, Enter: it takes its line",
}));
await item(265, "2D › Start › Blok › Utwórz blok", () => t2("BLOCK", { setup: L1, steps: [[30, 10], key("Enter"), [10, 10], ok(named("Kostka"))], want: "same", how: "the line, Enter, the base point, its name, OK" }));
await item(266, "2D › Start › Blok › Wstaw blok", () => t2("INSERT", {
  setup: async () => {
    await L1();
    await cmd(page, "BLOCK");
    await atW(30, 10);
    await page.keyboard.press("Enter");
    await sleep(200);
    await atW(10, 10);
    await ok(named("Kostka"))();
  },
  steps: [async () => { await look(); await click(page, page.locator(".d2-modal:visible .d2-block-tile", { hasText: "Kostka" }).first()); await sleep(400); }, [60, 30]],
  how: "the block's tile in its window, where it goes",
}));

// ============================================================================ 267-290: Draw
await item(267, "2D › Rysuj › Linie › Przełącz linie konstrukcyjne", () => t2("CONSTRUCTION", { setup: L1, steps: [[30, 10], key("Enter")], want: "same", how: "the line, Enter: a construction line",
  test: async (e) => check(e[0].dash, `not dashed: ${JSON.stringify(e[0])}`) }));
await item(268, "2D › Rysuj › Linie › Linia konstrukcyjna", () => t2("XLINE", { steps: [[20, 20], [50, 40]], how: "a point and one it goes through" }));
await item(269, "2D › Rysuj › Linie › Półprosta", () => t2("RAY", { steps: [[20, 20], [50, 40]], how: "where it starts, the way it goes" }));
await item(270, "2D › Rysuj › Linie › Linia styczna", () => t2("TANLINE", { setup: async () => { await circle(20, 30, 10); await circle(80, 30, 10); }, steps: [[20, 40], [80, 40]], how: "two circles near their tops" }));
await item(271, "2D › Rysuj › Linie › Punkt", () => t2("POINT", { steps: [[30, 30], key("Enter")], how: "a click, Enter" }));
await item(272, "2D › Rysuj › Linie › Punkty z listy", () => t2("PTLIST", { steps: [async () => {
  await look();
  await click(page, page.locator(".d2-mtext textarea:visible").first());
  await page.keyboard.type("0,0\n10,5\n20,0\n30,8");
  await click(page, ".d2-mtext button.primary");
  await sleep(500);
}, kw("Polilinia|Polyline")], want: "any", how: "four points typed in its window, OK, as a polyline" }));
await item(273, "2D › Rysuj › Prostokąty i okręgi › Prostokąt ze środka", () => t2("RECTCEN", { steps: [[40, 30], [60, 40]], how: "the centre, a corner" }));
await item(274, "2D › Rysuj › Prostokąty i okręgi › Prostokąt z 3 punktów", () => t2("RECT3P", { steps: [[10, 10], [50, 20], [45, 40]], how: "a side's ends, how high" }));
await item(275, "2D › Rysuj › Prostokąty i okręgi › Okrąg z 2 punktów", () => t2("CIRCLE2P", { steps: [[20, 30], [60, 30]], how: "a diameter's ends", test: async (e) => check(e.some((x) => x.tag === "circle" && near(Number(x.r), 20)), "no circle of radius 20") }));
await item(276, "2D › Rysuj › Prostokąty i okręgi › Okrąg z 3 punktów", () => t2("CIRCLE3P", { steps: [[20, 30], [40, 50], [60, 30]], how: "three points", test: async (e) => check(e.some((x) => x.tag === "circle" && near(Number(x.r), 20)), "no circle of radius 20") }));
await item(277, "2D › Rysuj › Prostokąty i okręgi › Okrąg styczny", () => t2("CIRCLETTR", { setup: async () => { await line(10, 10, 70, 10); await line(10, 10, 10, 60); }, steps: [[40, 10], [10, 35], type(8)], how: "two lines, radius 8 typed" }));
await item(278, "2D › Rysuj › Prostokąty i okręgi › Pierścień", () => t2("DONUT", { steps: [key("Enter"), key("Enter"), [40, 30]], how: "the diameters as they come (Enter, Enter), where it goes" }));
await item(279, "2D › Rysuj › Łuki › Łuk ze środka", () => t2("ARCCEN", { steps: [[40, 30], [60, 30], [40, 50]], how: "the centre, the start, the end" }));
await item(280, "2D › Rysuj › Łuki › Łuk styczny", () => t2("ARCTAN", { setup: L1, steps: [[48, 10], [70, 30]], how: "near the line's end, where the arc goes" }));
await item(281, "2D › Rysuj › Łuki › Łuk: początek, koniec, promień", () => t2("ARCSER", { steps: [[20, 20], [60, 20], settle, type(30)], how: "two ends, radius 30 typed" }));
await item(282, "2D › Rysuj › Łuki › Łuk: początek, koniec, kąt", () => t2("ARCSEA", { steps: [[20, 20], [60, 20], settle, type(90)], how: "two ends, 90° typed" }));
await item(283, "2D › Rysuj › Krzywe › Krzywa przejściowa", () => t2("BLEND", { setup: async () => { await line(10, 10, 40, 10); await line(60, 30, 90, 30); }, steps: [[38, 10], [62, 30]], how: "near two lines' ends" }));
await item(284, "2D › Rysuj › Krzywe › Krzywa stożkowa", () => t2("CONIC", { steps: [[10, 10], [60, 10], [35, 40], settle, key("Enter")], how: "start, end, the corner, rho as it comes" }));
await item(285, "2D › Rysuj › Krzywe › Spirala", () => t2("SPIRAL", { steps: [[40, 30], key("Enter"), key("Enter"), key("Enter")], how: "the centre, its sizes as they come" }));
await item(286, "2D › Rysuj › Krzywe › Krzywa z równania", () => t2("EQUATION", { steps: [key("Enter"), key("Enter"), key("Enter"), key("Enter"), [40, 30]], how: "x(t), y(t) and t's range as they come, where 0,0 goes" }));
await item(287, "2D › Rysuj › Kształty › Szczelina", () => t2("SLOT", { steps: [[20, 30], [60, 30], settle, type(10)], how: "the ends' centres, width 10 typed" }));
await item(288, "2D › Rysuj › Kształty › Rowek całkowity", () => t2("SLOTOVERALL", { steps: [[20, 30], [70, 30], settle, type(10)], how: "the far ends, width 10 typed" }));
await item(289, "2D › Rysuj › Kształty › Rowek ze środka", () => t2("SLOTCEN", { steps: [[40, 30], [60, 30], settle, type(10)], how: "the middle, an end's centre, width 10 typed" }));
await item(290, "2D › Rysuj › Kształty › Rowek łukowy", () => t2("ARCSLOT", { steps: [[40, 20], [60, 20], [40, 40], settle, type(6)], how: "the arc's centre, the two ends, width 6 typed" }));

// ============================================================================ 291-300: Modify
await item(291, "2D › Modyfikuj › Przesuń › Wyrównaj", () => t2("ALIGN", { setup: async () => { await L1(); await line(60, 20, 60, 50); },
  steps: [[30, 10], key("Enter"), [10, 10], [60, 20], [50, 10], [60, 50], key("Enter")], want: "same", how: "the line, Enter, two pairs of points, Enter" }));
await item(292, "2D › Modyfikuj › Przesuń › Rozciągnij", () => t2("STRETCH", { setup: () => rect(10, 10, 50, 40), steps: [[40, 50], [60, 0], [30, 45], [50, 45]], want: "same", how: "a window round the right side, base point, where to" }));
await item(293, "2D › Modyfikuj › Zmień › Przedłuż", () => t2("EXTEND", { setup: async () => { await line(10, 10, 40, 10); await line(60, -10, 60, 40); }, steps: [[38, 10]], want: "same", how: "near the line's end (the upright ahead)",
  test: async (e) => check(e.some((x) => num(x.d).some((v) => near(v, 60))), "not extended to 60") }));
await item(294, "2D › Modyfikuj › Zmień › Odsuń na obie strony", () => t2("OFFSETBOTH", { setup: L1, steps: [[30, 10], key("Enter"), type(5, false), [30, 30]], want: 2, how: "the line, Enter, 5 typed over the distance, a click" }));
await item(295, "2D › Modyfikuj › Zmień › Fazowanie", () => t2("CHAMFER", { setup: async () => { await line(10, 10, 50, 10); await line(50, 10, 50, 45); }, steps: [kw("Odl"), type(5), type(5), [30, 10], [50, 30]], how: "D 5 and 5, two lines at a corner" }));
await item(296, "2D › Modyfikuj › Zmień › Wydłuż", () => t2("LENGTHEN", { setup: L1, steps: [kw("O ile|DE"), type(10), [48, 10]], want: "same", how: "by 10, the line's end" }));
await item(297, "2D › Modyfikuj › Zmień › Przerwij", () => t2("BREAK", { setup: L1, steps: [[20, 10], [40, 10]], how: "where the gap starts and ends" }));
await item(298, "2D › Modyfikuj › Zmień › Przerwij w punkcie", () => t2("BREAKATPOINT", { setup: L1, steps: [[20, 10], [30, 10]], how: "the line, where to split it" }));
await item(299, "2D › Modyfikuj › Zmień › Połącz", () => t2("JOIN", { setup: async () => { await line(10, 10, 40, 10); await line(40, 10, 40, 40); }, steps: [[25, 10], [40, 25], key("Enter")], want: -1, how: "two lines end to end, Enter" }));
await item(300, "2D › Modyfikuj › Zmień › Zamknij szczeliny", () => t2("CLOSEGAPS", { setup: async () => { await line(10, 10, 40, 10); await line(41, 11, 41, 40); }, steps: [[25, 10], [41, 25], settle, type(2)], want: "same", how: "two lines missing by 1, Enter, gaps up to 2 typed" }));

// ============================================================================ the report
const failed = t.finish(errors);
const { writeFileSync } = await import("node:fs");
writeFileSync(`test-shots/tools-06-results${ONLY.length ? "-part" : ""}.json`, JSON.stringify(results, null, 1));
await browser.close();
process.exit(failed ? 1 : 0);
