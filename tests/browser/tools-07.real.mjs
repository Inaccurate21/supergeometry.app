/**
 * Tool tests, batch 7 (TESTY-NARZEDZI.md, items 301-350): 2D design's tools - the rest of Modify (explode, array,
 * divide, groups, draw order), Insert, Annotate (dimensions, text, leaders, centres), Layers, Inquiry and View. Done
 * as in batch 1 (tools-01.real.mjs): real mouse and keyboard, the app's state only read. What a tool works on is drawn
 * first on the command line (typed, as a person types it); the tool itself is taken from its ribbon button and used
 * by clicks on the drawing, Enter, the numbers it asks for typed, the words of its question line clicked. Then: the
 * drawing changed as the tool says (or, for the ones that only tell something, what it told), no error said; Ctrl+Z
 * takes it back.
 *
 *   node tests/browser/tools-07.real.mjs            (SG_ONLY=302,341 runs those items alone)
 */
import { open, start2D, suite, click, clickAt, sleep, check, d2, cmd, idle, toScreen, under } from "./lib.mjs";
import { shown, missed, englishShown, dialogOk } from "./toolkit.mjs";

const { browser, page, errors } = await open();
const t = suite("tools-07");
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
/** The drawing as shown, and as kept (its layers, groups, objects' order - read only). */
const print = async () => JSON.stringify((await ents()).map((e) => [e.tag, e.d, e.cx, e.cy, e.r, e.stroke, e.dash, e.text])) + (await page.evaluate(() => JSON.stringify(window.sg.app.store.doc.draft2d)));
const doc = () => page.evaluate(() => window.sg.app.store.doc.draft2d);
/** A file the app asks for (its file window), given as a person picks it. */
let fileToGive = null;
page.on("filechooser", async (fc) => { if (fileToGive) await fc.setFiles(fileToGive); });
const errSaid = () => page.evaluate(() => [...document.querySelectorAll(".d2-msg.d2-err")].map((m) => m.textContent ?? ""));
/** What the app tells now: its last messages, the question line, the windows open. */
const told = () => page.evaluate(() => [...document.querySelectorAll(".d2-msg")].slice(-3).map((m) => m.textContent).join(" ") + " " +
  [...document.querySelectorAll(".d2-ask, .d2-modal, .dialog, .d2-mtext, .d2-side")].filter((e) => e.offsetParent).map((e) => e.innerText).join(" "));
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
  const hPre = await print();
  if (o.setup) await o.setup();
  await idle(page);
  const h0 = await print();
  const n0 = (await ents()).length;
  const err0 = (await errSaid()).length;
  fileToGive = o.file ?? null;
  await rbtn(name);
  if (o.file) await sleep(800);
  const a0 = await d2(page);
  // (Asked on the question line - or in a window first: which block, which points.)
  const win = await page.locator(".dialog:visible, .d2-modal:visible, .d2-mtext:visible").count();
  if (!o.instant) check((a0.asking && a0.ask) || win, `${name}: nothing asked (tool ${a0.tool})`);
  await look();
  const asked = [a0.ask || (win ? "(okno)" : "(od razu)")];
  let heard = await told();
  for (const s of o.steps ?? []) {
    if (typeof s === "function") await s();
    else await atW(...s);
    const a = (await d2(page)).ask;
    if (a && asked.at(-1) !== a) asked.push(a);
    heard += ` ${await told()}`;
  }
  await look();
  await sleep(300);
  if (!o.keepOn) await idle(page);
  const e1 = await ents();
  const h1 = await print();
  heard += ` ${await told()}`;
  if (o.want === "none") {
    // (A tool that only tells something: the drawing as it was, what it said.)
    check(h1 === h0, `the drawing changed (asked: ${asked.join(" › ")})`);
    const m = o.shows.exec(heard);
    check(m, `not said: ${o.shows} (heard: ${heard.replace(/\s+/g, " ").slice(-300)})`);
    if (o.test) await o.test(e1);
    const said = (await errSaid()).slice(err0);
    check(!said.length, `said: ${said.join("; ")}`);
    return `${a0.tool || name}: ${asked.join(" › ")} - ${o.how}; the drawing as it was, said "${m[0].trim()}"`;
  }
  check(h1 !== h0, `the drawing is the same (asked: ${asked.join(" › ")})`);
  const want = o.want ?? 1;
  if (typeof want === "number") check(e1.length === n0 + want, `objects ${n0} → ${e1.length}, not ${n0 + want} (asked: ${asked.join(" › ")})`);
  if (o.test) await o.test(e1);
  const said = (await errSaid()).slice(err0);
  check(!said.length, `said: ${said.join("; ")}`);
  if (o.undo === false) {
    if (o.after) await o.after();
    return `${a0.tool || name}: ${asked.join(" › ")} - ${o.how}; ${e1.length !== n0 ? `objects ${n0} → ${e1.length}` : "the objects changed"}${o.back ? `; ${o.back}` : ""}`;
  }
  let undos = 0;
  for (; undos < 4 && (await print()) !== h0; undos++) {
    await page.keyboard.press("Control+z");
    await sleep(400);
  }
  check((await print()) === h0, `Ctrl+Z ×${undos}: not back as it was`);
  // (What was set up for it taken back too - the layers as they were, for the next tool.)
  for (let i = 0; o.undoSetup && i < 12 && (await print()) !== hPre; i++) {
    await page.keyboard.press("Control+z");
    await sleep(300);
  }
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

const arc = (cx, cy, r) => cmd(page, "ARC", "C", `${cx},${cy}`, `${cx + r},${cy}`, `${cx},${cy + r}`);
const RECT = () => rect(10, 10, 50, 40);
/** Every default the tool offers taken (Enter while its question has a <value>). */
const defaults = async () => {
  for (let i = 0; i < 6 && /</.test((await d2(page)).ask); i++) {
    await page.keyboard.press("Enter");
    await sleep(300);
  }
};
/** Typed on the command line (a step: a setting made the way a person types it). */
const typed = (...w) => async () => { await cmd(page, ...w); await sleep(300); };

// (The files a person would pick: a small picture, a DXF of one line.)
const { writeFileSync: wf } = await import("node:fs");
const PNG = "test-shots/obrazek.png";
const DXF = "test-shots/linia.dxf";
wf(PNG, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGP4z8AARAwQCgAf7gP9i18U1AAAAABJRU5ErkJggg==", "base64"));
wf(DXF, ["0", "SECTION", "2", "ENTITIES", "0", "LINE", "8", "0", "10", "0", "20", "0", "30", "0", "11", "30", "21", "20", "31", "0", "0", "ENDSEC", "0", "EOF", ""].join("\n"));

// ============================================================================ 301-311: Modify
await item(301, "2D › Modyfikuj › Zmień › Rozbij", () => t2("EXPLODE", { setup: RECT, steps: [[30, 10], key("Enter")], want: 3, how: "a rectangle, Enter: four lines" }));
await item(302, "2D › Modyfikuj › Więcej › Szyk", () => t2("ARRAY", { setup: () => circle(10, 10, 3), steps: [[13, 10], key("Enter"), kw("Prost|Rect"), settle, key("Enter"), key("Enter"), key("Enter"), key("Enter")], want: "any", how: "a circle, Enter, rectangular, the counts and spacing as they come" }));
await item(303, "2D › Modyfikuj › Więcej › Podziel", () => t2("DIVIDE", { setup: L1, steps: [[30, 10], type(4)], want: 3, how: "the line, 4 parts typed: three points" }));
await item(304, "2D › Modyfikuj › Więcej › Odmierz", () => t2("MEASURE", { setup: L1, steps: [[30, 10], type(10)], want: 3, how: "the line (40 long), every 10 typed: three points" }));
await item(305, "2D › Modyfikuj › Więcej › Usuń duplikaty", () => t2("OVERKILL", { setup: async () => { await L1(); await L1(); }, steps: [key("Enter")], want: -1, how: "two same lines, Enter (everything)" }));
await item(306, "2D › Modyfikuj › Kolejność rysowania › Kolejność rysowania", () => t2("DRAWORDER", { setup: async () => { await L1(); await circle(30, 10, 5); }, steps: [[10.5, 10], key("Enter"), kw("Na wierzch|Front")], want: "same", how: "the line, Enter, to the front" }));
await item(307, "2D › Modyfikuj › Kolejność rysowania › Teksty i wymiary na wierzch", () => t2("TEXTTOFRONT", { instant: true, setup: async () => { await rect(15, 15, 40, 30); await cmd(page, "TEXT", "20,20", "AB", ""); await idle(page); await cmd(page, "DRAWORDER"); await atW(15, 22); await page.keyboard.press("Enter"); await kw("Na wierzch")(); await idle(page); }, steps: [], want: "same", how: "a rectangle put over a text (draw order): the text to the front" }));
await item(308, "2D › Modyfikuj › Kolejność rysowania › Kreskowania pod spód", () => t2("HATCHTOBACK", { instant: true, setup: async () => { await RECT(); await cmd(page, "HATCH", "30,25", ""); await idle(page); await line(0, 25, 60, 25); await cmd(page, "DRAWORDER", "30,25", "", "B"); await idle(page); }, steps: [], want: "same", how: "a hatch drawn over a line: under it" }));
await item(309, "2D › Modyfikuj › Grupy › Grupa", () => t2("GROUP", { setup: async () => { await L1(); await circle(30, 30, 5); }, steps: [[30, 10], [35, 30], key("Enter"), type("Para")], want: "same", how: "a line and a circle, Enter, the name Para" }));
const grouped = async () => {
  await L1();
  await circle(30, 30, 5);
  await cmd(page, "GROUP");
  await atW(30, 10);
  await atW(35, 30);
  await page.keyboard.press("Enter");
  await type("Para")();
  await idle(page);
};
await item(310, "2D › Modyfikuj › Grupy › Rozgrupuj", () => t2("UNGROUP", { setup: grouped, steps: [[30, 10], key("Enter")], want: "same", how: "the group, Enter" }));
await item(311, "2D › Modyfikuj › Grupy › Edycja grupy", () => t2("GROUPEDIT", { setup: grouped, steps: [[30, 10], kw("Zmień nazwę|Rename"), type("Dwa"), key("Enter")], want: "same", how: "the group, rename to Dwa, Enter" }));

// ============================================================================ 312-314: Insert
await item(312, "2D › Wstaw › Odniesienie › Obraz", () => t2("IMAGEATTACH", { instant: true, file: PNG, steps: [[10, 10], [40, 10], key("Enter")], want: "any", how: "a picture picked in the file window, where it goes, how wide" }));
await item(313, "2D › Wstaw › Odniesienie › Otwórz DXF / DWG", () => t2("DXFIN", { instant: true, file: DXF, steps: [], want: "any", how: "a DXF file (a line) picked in the file window" }));
// (It shows the whole drawing it read: the view as it was, as a person brings it back.)
await cmd(page, "ZOOM", "P");
await idle(page);
await item(314, "2D › Wstaw › Zawartość › Tabela", () => t2("TABLE", { steps: [defaults, [20, 60]], how: "3 columns, 4 rows as they come, where it goes" }));

// ============================================================================ 315-329: Annotate
await item(315, "2D › Opisy › Wymiary › Wymiar wyrównany", () => t2("DIMALIGNED", { setup: () => line(10, 10, 50, 40), steps: [[10, 10], [50, 40], [20, 40]], how: "a slanted line's ends, where the dimension goes" }));
const V = async () => { await line(10, 10, 50, 10); await line(10, 10, 40, 40); };
await item(316, "2D › Opisy › Wymiary › Wymiar kątowy", () => t2("DIMANGULAR", { setup: V, steps: [[40, 10], [30, 30], [45, 25]], how: "two lines from a corner, where the arc goes" }));
await item(317, "2D › Opisy › Wymiary › Wymiar promienia", () => t2("DIMRADIUS", { setup: () => circle(30, 30, 10), steps: [[40, 30], [50, 40]], how: "the circle, where the text goes" }));
await item(318, "2D › Opisy › Wymiary › Wymiar średnicy", () => t2("DIMDIAMETER", { setup: () => circle(30, 30, 10), steps: [[40, 30], [50, 40]], how: "the circle, where the text goes" }));
await item(319, "2D › Opisy › Wymiary › Wymiar długości łuku", () => t2("DIMARC", { setup: () => arc(30, 20, 15), steps: [[40.6, 30.6], [50, 45]], how: "an arc, where the dimension goes" }));
await item(320, "2D › Opisy › Wymiary › Wymiar współrzędnych", () => t2("DIMORDINATE", { setup: L1, steps: [[10, 10], [50, 10], [50, 25], key("Enter")], how: "the origin, the line's end, where the leader goes, Enter" }));
const dimmed = async () => { await line(10, 10, 70, 10); await cmd(page, "DIMLINEAR", "10,10", "30,10", "20,0"); await idle(page); };
await item(321, "2D › Opisy › Wymiary › Wymiar łańcuchowy", () => t2("DIMCONTINUE", { setup: dimmed, steps: [[50, 10], key("Enter")], how: "after a dimension: the next point, Enter" }));
await item(322, "2D › Opisy › Wymiary › Wymiar od bazy", () => t2("DIMBASELINE", { setup: dimmed, steps: [[50, 10], key("Enter")], how: "after a dimension: the next point, Enter" }));
await item(323, "2D › Opisy › Tekst › Tekst", () => t2("TEXT", { steps: [[20, 20], type("AB"), key("Enter")], how: "where, AB, Enter on an empty line",
  test: async (e) => check(e.some((x) => x.text.includes("AB")), "no AB") }));
await item(324, "2D › Opisy › Tekst › Chmurka rewizji", () => t2("REVCLOUD", { steps: [[10, 10], [50, 40]], how: "two corners" }));
const texted = async () => { await cmd(page, "TEXT", "20,20", "AB", ""); await idle(page); };
await item(325, "2D › Opisy › Tekst › Znajdź i zamień", () => t2("FIND", { setup: texted, steps: [type("AB"), type("CD")], want: "same", how: "AB found, CD typed for it",
  test: async (e) => check(e.some((x) => x.text.includes("CD")), "no CD") }));
const leadered = async () => { await cmd(page, "MLEADER", "50,10", "70,30", "", ""); await sleep(400); await page.keyboard.type("AB"); await page.keyboard.press("Control+Enter"); await sleep(300); await idle(page); };
await item(326, "2D › Opisy › Odnośniki › Dodaj linię odniesienia", () => t2("LEADERADD", { setup: leadered, steps: [[60, 20], [40, 40], key("Enter")], want: "same", how: "the leader, another arrow point, Enter" }));
await item(327, "2D › Opisy › Odnośniki › Usuń linię odniesienia", () => t2("LEADERREMOVE", { setup: async () => { await leadered(); await cmd(page, "LEADERADD"); await atW(60, 20); await atW(40, 40); await page.keyboard.press("Enter"); await idle(page); }, steps: [[60, 20], [45, 35], key("Enter")], want: "same", how: "the leader, the second arrow, Enter" }));
await item(328, "2D › Opisy › Środki › Znacznik środka", () => t2("CENTERMARK", { setup: () => circle(30, 30, 10), steps: [[40, 30], key("Enter")], want: "any", how: "the circle, Enter" }));
await item(329, "2D › Opisy › Środki › Linia środkowa", () => t2("CENTERLINE", { setup: async () => { await line(10, 10, 50, 10); await line(10, 30, 50, 30); }, steps: [[30, 10], [30, 30]], how: "two lines side by side" }));

// ============================================================================ 330-340: Layers
/** A line on layer Środek (its name typed as shown), one on 0. */
const twoLayers = async () => {
  await L1();
  await line(10, 30, 50, 30);
  await cmd(page, "LAYMCH");
  await atW(30, 30);
  await page.keyboard.press("Enter");
  await sleep(300);
  await kw("Nazwa")();
  await type("Środek")();
  await idle(page);
  check((await doc()).ents.some((e) => e.layer === "Centre"), "the line is not on Środek");
};
await item(330, "2D › Warstwy › Warstwy › Warstwy", () => t2("LAYER", { instant: true, steps: [], want: "none", shows: /Kontury/, how: "the layers' list opened" }));
await item(331, "2D › Warstwy › Warstwy › Ustaw warstwę obiektu jako bieżącą", () => t2("LAYMCUR", { undoSetup: true, setup: twoLayers, steps: [[30, 30]], want: "same", how: "the line on Środek: Środek is current", test: async () => check((await doc()).current === "Centre", "Środek is not current") }));
await item(332, "2D › Warstwy › Warstwy › Przenieś na warstwę", () => t2("LAYMCH", { undoSetup: true, setup: twoLayers, steps: [[30, 10], key("Enter"), [30, 30]], want: "same", how: "the line on 0, Enter, the one on Środek" }));
await item(333, "2D › Warstwy › Warstwy › Izoluj warstwy", () => t2("LAYISO", { undoSetup: true, setup: twoLayers, steps: [[30, 30], key("Enter")], want: "any", how: "the line on Środek, Enter: only Środek shown" }));
await item(334, "2D › Warstwy › Warstwy › Cofnij izolację warstw", () => t2("LAYUNISO", { undoSetup: true, setup: async () => { await twoLayers(); await cmd(page, "LAYISO"); await atW(30, 30); await page.keyboard.press("Enter"); await idle(page); }, instant: true, steps: [], want: "any", how: "after Środek was isolated: all back" }));
await item(335, "2D › Warstwy › Warstwy › Wyłącz warstwę", () => t2("LAYOFF", { undoSetup: true, setup: twoLayers, steps: [[30, 30], key("Enter")], want: -1, how: "the line on Środek: Środek off" }));
await item(336, "2D › Warstwy › Warstwy › Wszystkie warstwy włączone", () => t2("LAYON", { undoSetup: true, setup: async () => { await twoLayers(); await cmd(page, "LAYOFF"); await atW(30, 30); await page.keyboard.press("Enter"); await idle(page); }, instant: true, steps: [], want: 1, how: "after Środek was turned off: all on" }));
await item(337, "2D › Warstwy › Warstwy › Zamroź warstwę", () => t2("LAYFRZ", { undoSetup: true, setup: twoLayers, steps: [[30, 30], key("Enter")], want: -1, how: "the line on Środek: Środek frozen" }));
await item(338, "2D › Warstwy › Warstwy › Zablokuj warstwę", () => t2("LAYLCK", { undoSetup: true, setup: twoLayers, steps: [[30, 30], key("Enter")], want: "same", how: "the line on Środek: Środek locked" }));
await item(339, "2D › Warstwy › Warstwy › Odblokuj warstwę", () => t2("LAYULK", { undoSetup: true, setup: async () => { await twoLayers(); await cmd(page, "LAYLCK"); await atW(30, 30); await page.keyboard.press("Enter"); await idle(page); }, steps: [[30, 30], key("Enter")], want: "same", how: "after Środek was locked: its line, Enter" }));
await item(340, "2D › Warstwy › Wygląd › Właściwości", () => t2("PROPERTIES", { instant: true, setup: L1, steps: [[30, 10]], want: "none", shows: /Linia[\s\S]*Warstwa/, how: "its panel, the line clicked: its properties shown" }));

// ============================================================================ 341-350: Inquiry, View
await item(341, "2D › Zapytania › Pomiar › Szybki pomiar", () => t2("QMEASURE", { setup: L1, steps: [[30, 10], key("Enter")], want: "none", shows: /40/, how: "the line clicked: its length 40" }));
await item(342, "2D › Zapytania › Pomiar › Odległość", () => t2("DIST", { steps: [[10, 10], [40, 50]], want: "none", shows: /50/, how: "two points 30 and 40 apart: 50" }));
await item(343, "2D › Zapytania › Pomiar › Zmierz promień", () => t2("MEASURERADIUS", { setup: () => circle(30, 30, 10), steps: [[40, 30]], want: "none", shows: /10/, how: "a circle of radius 10" }));
await item(344, "2D › Zapytania › Pomiar › Zmierz kąt", () => t2("MEASUREANGLE", { setup: async () => { await line(10, 10, 50, 10); await line(10, 10, 10, 50); }, steps: [[30, 10], [10, 30]], want: "none", shows: /90/, how: "two lines at a right angle: 90" }));
await item(345, "2D › Zapytania › Pomiar › Długość razem", () => t2("MEASURELENGTH", { setup: async () => { await L1(); await line(10, 30, 30, 30); }, steps: [[30, 10], [20, 30], key("Enter")], want: "none", shows: /60/, how: "lines 40 and 20 long: 60" }));
await item(346, "2D › Zapytania › Informacje › Pole", () => t2("AREA", { setup: RECT, steps: [kw("Obiekt|Object"), [30, 10]], want: "none", shows: /1200/, how: "a 40×30 rectangle: 1200" }));
await item(347, "2D › Zapytania › Informacje › Współrzędne punktu", () => t2("ID", { steps: [[20, 30]], want: "none", shows: /20[^\d]+30/, how: "a click at (20, 30)" }));
await item(348, "2D › Zapytania › Informacje › Lista", () => t2("LIST", { setup: L1, steps: [[30, 10], key("Enter")], want: "none", shows: /40/, how: "the line, Enter: what it is, 40 long" }));
await item(349, "2D › Widok › Powiększanie › Powiększanie", () => t2("ZOOM", { setup: L1, steps: [kw("Wszystko|All")], want: "none", shows: /./, how: "All: the whole drawing in view" }));
await item(350, "2D › Widok › Zaznacz › Zaznacz wszystko", () => t2("SELECTALL", { instant: true, setup: async () => { await L1(); await circle(30, 30, 5); }, steps: [], keepOn: true, want: "none", shows: /2/, how: "everything picked",
  test: async (e) => check(e.every((x) => x.picked), "not all picked") }));

// ============================================================================ the report
const failed = t.finish(errors);
const { writeFileSync } = await import("node:fs");
writeFileSync(`test-shots/tools-07-results${ONLY.length ? "-part" : ""}.json`, JSON.stringify(results, null, 1));
await browser.close();
process.exit(failed ? 1 : 0);
