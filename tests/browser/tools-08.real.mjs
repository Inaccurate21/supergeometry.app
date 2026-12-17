/**
 * Tool tests, batch 8 (TESTY-NARZEDZI.md, items 351-382), the last: the rest of 2D design's View tab (select similar,
 * units, undo and redo, plot, DXF out, the wheel's zoom step) and then the app's windows - settings section by
 * section, the browser, history, variables, the calculator, the S wheel, editing the bars and the ribbon, project
 * tabs, the projects' window, Save, Save as, Open, Import, the exports, printing, sync, updates and About. Done as in
 * batch 1 (tools-01.real.mjs): real mouse and keyboard, the app's state only read. Nothing is sent anywhere: the sync
 * and update windows are only opened. The browser here has no system "Save as" window, so what the app saves comes
 * as a download (as in a browser without one); the files the app asks for are given in its file window as a person
 * picks them.
 *
 *   node tests/browser/tools-08.real.mjs            (SG_ONLY=356,371 runs those items alone)
 */
import { open, start2D, suite, click, clickAt, sleep, check, d2, cmd, idle, toScreen, under } from "./lib.mjs";
import { shown, missed, englishShown, dialogOk, menu, st, calm, back } from "./toolkit.mjs";

const { browser, page, errors } = await open({ init: () => { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } });
/** What the app saved (its downloads): the file's name and where it was put. */
const saved = [];
page.on("download", async (d) => { const path = `test-shots/tools-08-${d.suggestedFilename()}`; await d.saveAs(path).catch(() => {}); saved.push({ name: d.suggestedFilename(), path }); });
const t = suite("tools-08");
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
  [...document.querySelectorAll(".d2-ask, .d2-modal, .dialog, .d2-mtext, .d2-side, .plot-win, [class*=plot]")].filter((e) => e.offsetParent).map((e) => e.innerText).join(" "));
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
  if (o.pre) await o.pre();
  fileToGive = o.file ?? null;
  // (A command the ribbon has no button for: typed on the command line.)
  if (o.typed) await cmd(page, name);
  else await rbtn(name);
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

const L1 = () => line(10, 10, 50, 10);
/** The newest file the app saved since `n` (its downloads), checked to be there with a name ending in `ext`. */
async function savedSince(n, ext) {
  for (let i = 0; i < 20 && saved.length <= n; i++) await sleep(250);
  const f = saved.at(-1);
  check(saved.length > n && f && f.name.toLowerCase().endsWith(ext), `nothing saved as ${ext} (${saved.map((x) => x.name).join(", ")})`);
  const { statSync } = await import("node:fs");
  await sleep(300);
  const size = statSync(f.path).size;
  check(size > 0, `${f.name}: empty`);
  return { ...f, size };
}
/** What the app tells now in 3D: its windows, card, hint (as toolkit's `shown`, joined). */
const told3 = async () => Object.values(await shown(page)).join(" | ");

// ============================================================================ 351-357: 2D design's View tab (and a typed one)
await item(351, "2D › Widok › Zaznacz › Zaznacz podobne", () => t2("SELECTSIMILAR", { setup: async () => { await L1(); await line(10, 30, 50, 30); await circle(30, 50, 5); }, pre: () => atW(30, 10), instant: true, keepOn: true, want: "none", shows: /2 zaznaczono/, how: "a line picked first, the button: both lines picked, the circle not",
  test: async (e) => check(e.filter((x) => x.picked).length === 2 && !e.find((x) => x.tag === "circle").picked, `picked: ${e.map((x) => x.tag + (x.picked ? "*" : "")).join(" ")}`) }));
await item(352, "2D › Widok › Rysunek › Jednostki i style", () => t2("UNITS", { instant: true, steps: [], want: "none", shows: /Styl wymiarowania[\s\S]*Wysokość tekstu/i, how: "the drawing's settings shown: text height, linetype scale, the dimension style" }));
await item(353, "2D › Widok › Rysunek › Cofnij", () => t2("UNDO", { setup: L1, instant: true, steps: [], want: -1, undo: false, after: async () => { await page.keyboard.press("Control+y"); await sleep(400); }, how: "after a line: the button takes it away", back: "Ctrl+Y brings it back" }));
await item(354, "2D › Widok › Rysunek › Ponów", () => t2("REDO", { setup: async () => { await L1(); await idle(page); await page.keyboard.press("Control+z"); await sleep(400); }, instant: true, steps: [], want: 1, undo: false, how: "a line drawn and taken back (Ctrl+Z): the button brings it again" }));
await item(355, "2D › Widok › Pliki › Drukuj", () => t2("PLOT", { setup: L1, instant: true, steps: [async () => { await look(); await click(page, page.locator(".plot-foot button", { hasText: /^\s*Anuluj\s*$/ })); await sleep(300); }], want: "none", shows: /Papier|Rozmiar/, how: "its window (paper, what to print, scale, preview), Anuluj" }));
let n356 = 0;
await item(356, "2D › Widok › Pliki › Zapisz DXF", () => t2("DXFOUT", { setup: L1, pre: async () => { n356 = saved.length; }, instant: true, steps: [], want: "none", shows: /./, how: "a line, the button",
  test: async () => { const f = await savedSince(n356, ".dxf"); check(/^Bez nazwy\.dxf$/.test(f.name), `named ${f.name}`); const { readFileSync } = await import("node:fs"); check(/LINE/.test(readFileSync(f.path, "utf8")), "no LINE in it"); } }));
await item(357, "2D › Inne (wiersz poleceń) › Powiększenie na skok kółka", () => t2("ZOOMFACTOR", { typed: true, steps: [type(30), async () => { await cmd(page, "ZOOMFACTOR"); await sleep(200); }, async () => { const a = (await d2(page)).ask; check(/<30>/.test(a), `not kept: ${a}`); await type(50)(); }], want: "none", shows: /Powiększenie na skok kółka/, how: "typed ZOOMFACTOR, 30; asked again it offers <30>; 50 put back" }));
// (Arranging the ribbon's tools: the 2D ribbon's ✎ - here, while 2D design is open.)
await item(365, "Okno › Edycja wstążki", async () => {
  await click(page, ".d2-rtab-edit");
  await sleep(400);
  check(await page.locator(".d2-ribbon.arranging").count(), "the ribbon is not being arranged");
  const said = (await d2(page)).msgs.at(-1) ?? "";
  check(/Rozmieszczanie narzędzi/.test(said), `said: ${said}`);
  await look();
  // (Its end: Gotowe, by the tabs.)
  const done = page.locator(".d2-ribbon button:visible", { hasText: /^\s*Gotowe\s*$/ }).first();
  if (await done.count()) await click(page, done);
  else await click(page, ".d2-rtab-edit");
  await sleep(400);
  check(!(await page.locator(".d2-ribbon.arranging").count()), "still arranging");
  return `the ribbon's ✎: "${said.slice(0, 60)}…" - the tools can be dragged, × takes one off, + adds; Gotowe ends it`;
});

// ============================================================================ 358-382: the app's windows (in 3D)
// (Back to 3D by the 3D switch on the 2D page.)
await calm(page);
/** One window: `fn` opens it as a person does, uses it, closes it; a note back. Esc and Cancel tidy up after. */
async function win(nr, name, fn) {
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
  await calm(page).catch(() => {});
}
const topBtn = (n) => page.locator("button.text-btn:visible", { hasText: new RegExp(`^\\s*${n}\\s*$`) }).first();
const menuItem = (re) => page.locator(".menu button:visible", { hasText: re }).first();
/** Down the top bar's menu: Plik › Zapisz jako…. */
async function top(n, ...items) {
  await click(page, topBtn(n));
  await sleep(350);
  for (const re of items) {
    await click(page, menuItem(re));
    await sleep(450);
  }
}
const dialogNow = () => page.locator(".dialog:visible").first();
const closeDialog = async () => {
  const x = page.locator(".dialog:visible .library-close, .dialog:visible .icon-btn[title=Zamknij]").first();
  if (await x.count()) await click(page, x);
  else await page.keyboard.press("Escape");
  await sleep(400);
  check(!(await dialogNow().count()), "the window did not close");
};
/** A 20 mm box (Utwórz › Bryły podstawowe › Prostopadłościan, as it comes). */
async function box() {
  await menu(page, "Utwórz", "Bryły podstawowe", "Prostopadłościan");
  await sleep(400);
  await dialogOk(page);
  await sleep(1200);
}

await win(358, "Okno › Ustawienia (każda sekcja)", async () => {
  await top("Więcej", /^Ustawienia aplikacji/);
  const tabs = page.locator(".app-settings .aps-tab");
  const n = await tabs.count();
  check(n >= 4, `${n} sections`);
  const seenText = [];
  for (let i = 0; i < n; i++) {
    await click(page, tabs.nth(i));
    await sleep(300);
    await look();
    const txt = await page.evaluate(() => document.querySelector(".app-settings")?.innerText.replace(/\s+/g, " ") ?? "");
    check(!seenText.includes(txt), `section ${i + 1}: the same as another`);
    seenText.push(txt);
  }
  const names = await tabs.allInnerTexts();
  await page.keyboard.press("Escape");
  await sleep(300);
  check(!(await page.locator(".app-settings:visible").count()), "Esc did not close it");
  return `Więcej › Ustawienia aplikacji: ${names.map((x) => x.trim()).join(", ")} - each opened, its own settings shown, no English; Esc closes it`;
});
await win(359, "Okno › Przeglądarka", async () => {
  const panel = () => page.locator(".items-category-btn:visible").count();
  const was = (await panel()) > 0;
  await click(page, topBtn("Przeglądarka"));
  await sleep(400);
  check(((await panel()) > 0) !== was, "the browser did not change");
  await click(page, topBtn("Przeglądarka"));
  await sleep(400);
  check(((await panel()) > 0) === was, "not back");
  await box();
  if (!(await panel())) (await click(page, topBtn("Przeglądarka")), await sleep(400));
  const rows = await page.evaluate(() => document.body.innerText.match(/Bryły \(\d+\)/)?.[0] ?? "");
  check(rows === "Bryły (1)", `after a box: ${rows}`);
  await look();
  await back(page, 0);
  return `Przeglądarka on the top bar: ${was ? "hides it and shows it again" : "shows it and hides it again"}; after a box it lists "Bryły (1)"`;
});
await win(360, "Okno › Historia", async () => {
  await box();
  await click(page, topBtn("Historia"));
  await sleep(500);
  const txt = (await page.locator(".history-item .history-name:visible").allInnerTexts()).join(", ");
  check(/Prostopadłościan/.test(txt), `the box is not in it: ${txt.slice(0, 120)}`);
  await look();
  await click(page, topBtn("Historia"));
  await sleep(400);
  await back(page, 0);
  return `Historia on the top bar: after a box it lists "${txt.match(/Prostopadłościan[^ ]*( \d+)?/)?.[0]}"; the button again closes it`;
});
await win(361, "Okno › Zmienne (okno listy)", async () => {
  await menu(page, "Więcej", "Zmienne");
  await sleep(400);
  await click(page, page.locator("button.sn-word:visible", { hasText: /Nowa zmienna/ }).first());
  await sleep(500);
  // (Its window: the name, the value, OK.)
  const field = (l) => page.locator(".dialog:visible label", { hasText: l }).locator("input, .text-field").first();
  await click(page, field("Nazwa"));
  await page.keyboard.press("Control+a");
  await page.keyboard.type("grubosc");
  await click(page, field("Wartość"));
  await page.keyboard.press("Control+a");
  await page.keyboard.type("5");
  await look();
  await dialogOk(page, /^\s*OK(\s|Enter|$)/);
  await calm(page);
  const left = page.locator('[data-left="varList"]:visible').first();
  check(await left.count(), "no Zmienne at the left once there is one");
  await click(page, left);
  await sleep(500);
  const txt = await page.evaluate(() => [...document.querySelectorAll(".sel-filter, .vars-win, [class*=var]")].filter((e) => e.offsetParent).map((e) => e.innerText.replace(/\s+/g, " ")).join(" | "));
  // (Its name in a box of its own, to be changed there.)
  const names = await page.evaluate(() => [...document.querySelectorAll("input, .text-field")].filter((e) => e.offsetParent && !e.closest(".dialog")).map((e) => e.value ?? e.textContent));
  check(names.includes("grubosc") && /= 5 mm/.test(txt), `the variable is not in the list: ${names.join(",")} / ${txt.slice(0, 80)}`);
  await look();
  await click(page, left);
  await sleep(300);
  await back(page, 0);
  return `Więcej › Zmienne, Nowa zmienna, grubosc = 5, OK; then Zmienne at the left opens the list (${txt.replace(/\s+/g, " ").slice(0, 60)}…), again closes it`;
});
await win(362, "Okno › Kalkulator", async () => {
  await click(page, page.locator("button.left-btn", { hasText: "Kalkulator" }));
  await sleep(400);
  await page.keyboard.type("2+3*4");
  await page.keyboard.press("Enter");
  await sleep(300);
  const v = await page.locator(".calc .calc-display").inputValue();
  check(v.trim() === "14", `2+3*4 = ${v}`);
  await look();
  await click(page, ".calc .calc-x");
  await sleep(300);
  check(!(await page.locator(".calc:visible").count()), "not closed");
  return "Kalkulator at the left: 2+3*4 typed, Enter: 14; × closes it";
});
await win(363, "Okno › Koło skrótów (S)", async () => {
  await page.mouse.move(800, 450);
  await sleep(200);
  await page.keyboard.press("s");
  await sleep(500);
  check(await page.locator(".radial-wheel:visible").count(), "no wheel");
  const txt = await page.locator(".radial-wheel").innerText();
  await look();
  await page.keyboard.press("Escape");
  await sleep(300);
  check(!(await page.locator(".radial-wheel:visible").count()), "Esc did not close it");
  return `S over the model: the wheel (${txt.replace(/\s+/g, " ").slice(0, 70)}…); Esc closes it`;
});
await win(364, "Okno › Edycja pasków bocznych i górnego", async () => {
  await top("Więcej", /^Dostosuj paski/);
  const tabs = await page.evaluate(() => document.querySelector(".bars-cfg")?.innerText.replace(/\s+/g, " ") ?? "");
  check(/Lewy pasek/.test(tabs) && /Prawy pasek/.test(tabs) && /Górny pasek/.test(tabs), `not the bars: ${tabs.slice(0, 100)}`);
  await look();
  await page.keyboard.press("Escape");
  await sleep(300);
  check(!(await page.locator(".bars-cfg:visible").count()), "Esc did not close it");
  await top("Więcej", /^Dostosuj paski/);
  await click(page, page.locator(".bars-cfg button:visible", { hasText: /^\s*Gotowe\s*$/ }).first());
  await sleep(300);
  check(!(await page.locator(".bars-cfg:visible").count()), "Gotowe did not close it");
  return "Więcej › Dostosuj paski: the left, right and top bars, a bar of your own, how they move and look; Esc and Gotowe close it";
});
await win(366, "Okno › Karty projektów", async () => {
  const tabs = () => page.locator(".tab-strip .tab:visible").count();
  await box();
  await click(page, "button.tab-new");
  await sleep(1800);
  await calm(page);
  check((await st(page)).bodies === 0, "the new project is not empty");
  check((await tabs()) === 1, `${await tabs()} tabs after +`);
  await look();
  // (Back to the first by its tab: its box; the new one then has a tab of its own, closed by its ×.)
  await click(page, page.locator(".tab-strip .tab .tab-name").first());
  await sleep(1800);
  check((await st(page)).bodies === 1, "not back on the project with the box");
  await click(page, page.locator(".tab-strip .tab .tab-close").first());
  await sleep(1200);
  if (await page.locator(".dialog:visible").count()) (await look(), await dialogOk(page, /^\s*(Zamknij|Nie zapisuj|OK|Tak)/));
  check((await tabs()) === 0, `${await tabs()} tabs after its ×`);
  await back(page, 0);
  return "a box, + by the 3D/2D switch: a new empty project, the first one's tab beside it; its tab brings the box back; the other tab's × closes it";
});
let super368 = null;
await win(368, "Okno › Zapisz", async () => {
  await box();
  const n = saved.length;
  await page.keyboard.press("Control+s");
  const f = await savedSince(n, ".super");
  check(/^Bez nazwy\.super$/.test(f.name), `named ${f.name}`);
  super368 = f.path;
  await back(page, 0);
  return `Ctrl+S: the project saved, ${f.name} (${f.size} B)`;
});
await win(369, "Okno › Zapisz jako", async () => {
  const n = saved.length;
  await top("Plik", /^Zapisz jako/);
  const f = await savedSince(n, ".super");
  await look();
  return `Plik › Zapisz jako…: ${f.name} (${f.size} B)`;
});
await win(367, "Okno › Okno projektów", async () => {
  await top("Plik", /^Otwórz/);
  const d = await dialogNow().innerText();
  check(/Projekty/.test(d) && /Nowy projekt/.test(d), `not the projects: ${d.slice(0, 80)}`);
  await look();
  await closeDialog();
  return `Plik › Otwórz…: the Projekty window (${d.replace(/\s+/g, " ").slice(0, 70)}…); × closes it`;
});
await win(370, "Okno › Otwórz", async () => {
  check(super368, "no project saved by 368");
  fileToGive = super368;
  await top("Plik", /^Otwórz/);
  await click(page, page.locator(".dialog:visible button", { hasText: /^\s*Otwórz plik/ }).first());
  await sleep(2500);
  fileToGive = null;
  await calm(page);
  const s = await st(page);
  check(s.bodies === 1, `bodies ${s.bodies} after opening the saved box`);
  return `Plik › Otwórz…, Otwórz plik…: the project saved by Ctrl+S picked - its box is back (1 body)`;
});
await win(371, "Okno › Importuj plik", async () => {
  const { writeFileSync } = await import("node:fs");
  const stl = "test-shots/czworoscian.stl";
  const f = (a, b, c) => `facet normal 0 0 0\nouter loop\nvertex ${a}\nvertex ${b}\nvertex ${c}\nendloop\nendfacet\n`;
  writeFileSync(stl, `solid t\n${f("0 0 0", "10 0 0", "0 10 0")}${f("0 0 0", "0 0 10", "10 0 0")}${f("0 0 0", "0 10 0", "0 0 10")}${f("10 0 0", "0 0 10", "0 10 0")}endsolid t\n`);
  const b0 = (await st(page)).bodies;
  fileToGive = stl;
  await top("Plik", /^Importuj plik/);
  await sleep(2500);
  fileToGive = null;
  if (await page.locator(".dialog:visible").count()) (await look(), await dialogOk(page, /^\s*(OK|Importuj|Wstaw|Zastosuj)(\s|$)/));
  await sleep(1500);
  const b1 = (await st(page)).bodies;
  check(b1 === b0 + 1, `bodies ${b0} → ${b1}`);
  return `Plik › Importuj plik…: an STL (a tetrahedron) picked - bodies ${b0} → ${b1}`;
});
/** An export from Plik › Eksportuj: its file saved (a window it opens, OK as it comes). */
async function exportAs(re, ext) {
  if (!(await st(page)).bodies) await box();
  const n = saved.length;
  await top("Plik", /^Eksportuj\s*▸/, re);
  await sleep(800);
  if (await page.locator(".dialog:visible").count()) (await look(), await dialogOk(page, /^\s*(OK|Eksportuj|Zapisz|Pobierz)(\s|$)/));
  const f = await savedSince(n, ext);
  check(!/Untitled/i.test(f.name), `named ${f.name}`);
  return f;
}
await win(372, "Okno › Eksport STEP", async () => { const f = await exportAs(/^STEP/, ".step"); const { readFileSync } = await import("node:fs"); check(/ISO-10303-21/.test(readFileSync(f.path, "utf8").slice(0, 200)), "not a STEP file"); return `Plik › Eksportuj › STEP: ${f.name} (${f.size} B, ISO-10303-21)`; });
await win(373, "Okno › Eksport STL", async () => { const f = await exportAs(/^STL/, ".stl"); return `Plik › Eksportuj › STL: ${f.name} (${f.size} B)`; });
await win(374, "Okno › Eksport 3MF", async () => { const f = await exportAs(/^3MF/, ".3mf"); const { readFileSync } = await import("node:fs"); check(readFileSync(f.path).subarray(0, 2).toString() === "PK", "not a zip"); return `Plik › Eksportuj › 3MF: ${f.name} (${f.size} B, a zip)`; });
/** The project's drawing: Więcej › BIM › Rysunki, its settings as they come, OK. */
async function drawing() {
  if (await page.locator(".bim-sheet:visible").count()) return;
  if (!(await st(page)).bodies) await box();
  await menu(page, "Więcej", "BIM", "Rysunki");
  await sleep(1200);
  if (await page.locator(".dialog:visible").count()) await dialogOk(page, /^\s*OK(\s|Enter|$)/);
  await sleep(3000);
  check(await page.locator(".bim-sheet:visible").count(), "no drawing");
}
const sheetBtn = (n) => page.locator(".bim-sheet:visible .bim-sheet-bar button", { hasText: new RegExp(`^\\s*${n}\\s*$`) }).first();
await win(375, "Okno › Eksport DXF", async () => {
  await drawing();
  const n = saved.length;
  await click(page, sheetBtn("DXF"));
  const f = await savedSince(n, ".dxf");
  check(!/Untitled|Drawing/i.test(f.name), `named ${f.name}`);
  return `the drawing (Więcej › BIM › Rysunki), DXF on its bar: ${f.name} (${f.size} B)`;
});
await win(376, "Okno › Eksport DWG", async () => {
  await top("Plik", /^Eksportuj\s*▸/);
  const items = await page.evaluate(() => [...document.querySelectorAll(".menu button")].filter((b) => b.offsetParent).map((b) => b.innerText.replace(/\s+/g, " ")).join(" | "));
  check(!/DWG/.test(items), `DWG offered: ${items}`);
  return `nie dotyczy: DWG is read only (opened through the open LibreDWG reader); drawings are saved as DXF - Eksportuj has ${items.replace(/^Eksportuj \| /, "")}, no DWG`;
});
await win(377, "Okno › Eksport SVG", async () => {
  await drawing();
  const n = saved.length;
  await click(page, sheetBtn("SVG"));
  const f = await savedSince(n, ".svg");
  check(!/Untitled|Drawing/i.test(f.name), `named ${f.name}`);
  const { readFileSync } = await import("node:fs");
  check(/<svg/.test(readFileSync(f.path, "utf8")), "not an SVG");
  return `the drawing, SVG on its bar: ${f.name} (${f.size} B)`;
});
await win(378, "Okno › Eksport PDF", async () => {
  await drawing();
  await click(page, sheetBtn("Drukuj / PDF"));
  await sleep(1200);
  const w = page.locator(".plot-win:visible, [class*=plot]:visible").first();
  check(await w.count(), "no print window");
  await look();
  const txt = (await w.innerText()).replace(/\s+/g, " ");
  await click(page, page.locator(".plot-foot button:visible", { hasText: /^\s*Drukuj \/ PDF\s*$/ }).first());
  await sleep(1500);
  check(!(await page.locator(".plot-foot:visible").count()), "the window stayed");
  return `the drawing, Drukuj / PDF: its window (${txt.slice(0, 50)}…), Drukuj / PDF hands it to the system's print (Save as PDF there)`;
});
await win(379, "Okno › Wydruk", async () => {
  if (!(await st(page)).bodies) await box();
  await menu(page, "Więcej", "Drukuj / Udostępnij");
  await sleep(600);
  const d = (await dialogNow().innerText()).replace(/\s+/g, " ");
  check(/3MF/.test(d) && /STL/.test(d), `not the print window: ${d.slice(0, 80)}`);
  await look();
  await closeDialog();
  return `Więcej › Drukuj / Udostępnij: ${d.slice(0, 90)}…; × closes it`;
});
await win(380, "Okno › Synchronizacja (tylko otwarcie okna)", async () => {
  await top("Plik", /^Synchronizacja/);
  const d = (await dialogNow().innerText()).replace(/\s+/g, " ");
  check(/Synchronizacja/.test(d), `not sync: ${d.slice(0, 80)}`);
  await look();
  await closeDialog();
  return `Plik › Synchronizacja i wysyłanie…: ${d.slice(0, 80)}…; closed, nothing sent`;
});
await win(381, "Okno › Aktualizacje (tylko okno)", async () => {
  await top("Więcej", /^Aktualizuj/);
  const d = (await dialogNow().innerText()).replace(/\s+/g, " ");
  check(/Aktualizacje/.test(d), `not updates: ${d.slice(0, 80)}`);
  await look();
  await closeDialog();
  return `Więcej › Aktualizuj: ${d.slice(0, 80)}…; closed, nothing installed`;
});
await win(382, "Okno › O programie", async () => {
  await top("Więcej", /^O aplikacji/);
  const d = (await dialogNow().innerText()).replace(/\s+/g, " ");
  check(/O aplikacji/.test(d) && /superGeometry/.test(d), `not About: ${d.slice(0, 80)}`);
  // Its text: the README's Polish copy, and the other authors' code in Polish too (the licence texts stay as written).
  check(/Darmowy program CAD 3D/.test(d) && /Informacje prawne/.test(d) && /Kod innych autorów/.test(d), `About not in Polish: ${d.slice(0, 120)}`);
  check(!/Free 3D CAD in your browser|Why try it|Legal notices|Other authors' code/.test(d), "English README in About");
  await look();
  await page.keyboard.press("Escape");
  await sleep(300);
  check(!(await dialogNow().count()), "Esc did not close it");
  return `Więcej › O aplikacji: ${d.slice(0, 60)}…; its text (README, other authors' code) in Polish; Esc closes it`;
});

// ============================================================================ the report
const failed = t.finish(errors);
const { writeFileSync } = await import("node:fs");
writeFileSync(`test-shots/tools-08-results${ONLY.length ? "-part" : ""}.json`, JSON.stringify(results, null, 1));
await browser.close();
process.exit(failed ? 1 : 0);
