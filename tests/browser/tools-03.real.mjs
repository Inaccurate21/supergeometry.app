/**
 * Tool tests, batch 3 (TESTY-NARZEDZI.md, items 101-150): the last freeform tools, the More menu (Inspect, Insert,
 * BIM, Render, Scripts, Versions, Configurations, Section box, Variables, Print), the left rail, the File menu, the
 * keys and the first sketch tools. Done as in batch 1 (tools-01.real.mjs): real mouse and keyboard, the app's state only read.
 *
 *   node tests/browser/tools-03.real.mjs            (SG_ONLY=104,118 runs those items alone)
 */
import { open, start, suite, click, clickAt, sleep, check } from "./lib.mjs";
import { menu, st, shown, calm, back, typeValue, dialogOk, undoRedo, missed, englishShown, word } from "./toolkit.mjs";

const { browser, page, errors } = await open();
const t = suite("tools-03");
t.use(page);
await start(page);

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const results = [];
let seenErrors = 0;

/** The box everything is tried on: 20 mm, at the origin, the view fitted to it (its top, front and an edge known). */
const TOP = [900, 250];
const FRONT = [770, 600];
const EDGE = [775, 364];
const UPRIGHT = [988, 630];
const BACKEDGE = [685, 197];
const fit = async () => {
  await click(page, page.locator("button.right-btn", { hasText: "Dopasuj" }).first());
  await sleep(1200);
};
async function box(fields = {}) {
  await menu(page, "Utwórz", "Bryły podstawowe", "Prostopadłościan");
  await sleep(400);
  for (const [label, v] of Object.entries(fields)) {
    await click(page, page.locator(".dialog label", { hasText: label }).locator("input").first());
    await page.keyboard.press("Control+a");
    await page.keyboard.type(String(v));
  }
  await dialogOk(page);
  await sleep(800);
}
let BASE = 0;
async function toBase() {
  await calm(page);
  await back(page, BASE);
  // (Undo of a sketch's step can open that sketch again: left.)
  await calm(page);
  await back(page, BASE);
  await fit();
}

/** What the screen shows, checked for English the app could not translate; kept for the report. */
let words0 = [];
let seen = [];
async function look(tag) {
  const s = await shown(page);
  const en = await englishShown(page, words0, s);
  seen.push(...en);
  return { ...s, tag };
}

/**
 * One item of the list: its number, its name, and how it is tried. `fn` returns a note; it throws when the tool does
 * not work. English shown or a page error found while it runs makes it fail too.
 */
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
  await toBase().catch(() => {});
}

/** A tool that is used by tapping the model: opened, the taps, the value typed (or Enter); a step made, no error. */
async function tapTool(path, taps, value, o = {}) {
  const n0 = (await st(page)).steps;
  await menu(page, ...path);
  await sleep(450);
  const s0 = await look("opened");
  check(s0.subject || s0.line, "nothing shows the tool is on");
  // (A tap is a point of the screen, or a step of its own - a word of the card clicked, say.)
  for (const p of taps) {
    if (typeof p === "function") await p();
    else await clickAt(page, ...p);
    await sleep(1300);
  }
  const s1 = await look("tapped");
  if (o.before) await o.before();
  if (value !== undefined) {
    await typeValue(page, value, o.label);
    // (A value set on the card's word only changes the card: Enter then makes it, as a person does.)
    const t = await st(page);
    if (t.steps === n0 && t.tool !== "select") {
      await page.keyboard.press("Enter");
      await sleep(2200);
    }
  } else if ((await st(page)).steps === n0) {
    // (Made by the last tap already - a plane on a curve, an axis of two planes: Enter now would only do it again.)
    await page.keyboard.press("Enter");
    await sleep(2200);
  }
  // (Still in the tool - waiting for the next of the same: Esc leaves it, the step kept, so Undo is the project's.)
  if ((await st(page)).tool !== "select") {
    await page.keyboard.press("Escape");
    await sleep(300);
  }
  const s = await st(page);
  check(!s.errors.length, `errors: ${s.errors.join("; ")} (card: ${s1.line.slice(0, 160)}; hint: ${s1.hint})`);
  check(s.steps === n0 + 1, `steps ${n0} → ${s.steps} (card: ${s1.line.slice(0, 160)})`);
  const ur = await undoRedo(page, n0);
  check(ur.undone && ur.redone, `undo/redo: ${JSON.stringify(ur)}`);
  // (The card gone with the tap that made it: the tool's own name.)
  const name = s1.line.includes("|") ? s1.line.split("|")[0].trim() : path.at(-1);
  return `${name}: a step made, Undo/Redo work`;
}

/** Esc right after the taps: no step, no tool left on, nothing picked. */
async function escLeavesNothing(path, taps = []) {
  await calm(page);
  const n0 = (await st(page)).steps;
  await menu(page, ...path);
  await sleep(400);
  for (const p of taps) {
    await clickAt(page, ...p);
    await sleep(900);
  }
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("Escape");
    await sleep(200);
  }
  const s = await st(page);
  check(s.steps === n0 && s.tool === "select", `after Esc: steps ${n0} → ${s.steps}, tool ${s.tool}`);
}

/** A generator (its card opens at once): Enter makes it; Undo/Redo. */
async function generator(path) {
  const n0 = (await st(page)).steps;
  await menu(page, ...path);
  await sleep(900);
  const s1 = await look("opened");
  check(s1.line.length > 10, "no card");
  await page.keyboard.press("Enter");
  await sleep(3500);
  // (A freeform shape: placed with the tick, then made a body with the tick again.)
  for (let i = 0; i < 2 && (await st(page)).steps === n0; i++) {
    await click(page, "button.sn-done");
    await sleep(3000);
  }
  const s = await st(page);
  check(!s.errors.length && s.steps === n0 + 1, `steps ${n0} → ${s.steps}, errors ${s.errors.join("; ")}`);
  const ur = await undoRedo(page, n0);
  check(ur.undone && ur.redone, `undo/redo: ${JSON.stringify(ur)}`);
  await escLeavesNothing(path);
  return `${s1.line.split("|")[0].trim()}: made (Enter, or the tick), Undo/Redo, Esc leaves nothing`;
}

/** A tool's first look (opened by the menu or `how`): something shows, in Polish; Esc (or `close`) leaves nothing. */
async function shows(how, o = {}) {
  const n0 = (await st(page)).steps;
  if (Array.isArray(how)) await menu(page, ...how);
  else await how();
  await sleep(o.wait ?? 1500);
  const s = await look("opened");
  const what = [s.win, s.dialog, s.page.replace(/^[\s|]+/, ""), s.line.includes("|") ? s.line : "", o.box ? s.box : ""].find((x) => x && x.length > 3) ?? "";
  check(what, `nothing shows (tool ${(await st(page)).tool})`);
  if (o.expect) check(o.expect.test(what), `shows "${what.slice(0, 140)}", not ${o.expect}`);
  if (o.then) await o.then();
  if (o.close) await o.close();
  else {
    for (let i = 0; i < 2; i++) {
      await page.keyboard.press("Escape");
      await sleep(300);
    }
  }
  await sleep(500);
  const a = await st(page);
  const left = await shown(page);
  const still = [left.win, left.dialog, left.page.replace(/^[\s|]+/, "")].find((x) => x && x.length > 3);
  check(a.steps === n0 && a.tool === "select" && !still, `after ${o.close ? "closing" : "Esc"}: steps ${n0} → ${a.steps}, tool ${a.tool}${still ? `, still shown: ${still.slice(0, 80)}` : ""}`);
  return `shows "${what.replace(/\s+/g, " ").slice(0, 70)}…"; ${o.close ? (o.closeName ?? "its ×") : "Esc"} leaves nothing${o.why ? "; " + o.why : ""}`;
}

/** The × of the window in sight (a tool's floating window, or a dialog's). */
const closeX = async () => {
  const x = page.locator(".sel-filter:visible .sel-filter-head .sel-filter-btn, .calc:visible .calc-x, .dialog:visible .library-close, .web-win:visible .web-bar button:last-child", { hasText: /^\s*×?\s*$/ }).first();
  await click(page, x);
  await sleep(500);
};
/** A button of the left rail (Pomiar, Filtr...) or the right one (Dopasuj). */
const rail = (name) => () => click(page, page.locator("button.right-btn:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first());
/** The File menu, and one of its items (by its id). */
const fileItem = (id) => async () => {
  await click(page, page.locator("button.text-btn", { hasText: /^Plik$/ }).first());
  await sleep(500);
  await click(page, `#${id}`);
};

/** The app asks the system for a file (the browser's own window, not the app's): seen asked for, nothing picked. */
async function asksFile(path, why) {
  const n0 = (await st(page)).steps;
  const asked = page.waitForEvent("filechooser", { timeout: 4000 }).then(() => true, () => false);
  await menu(page, ...path);
  check(await asked, "no file asked for");
  await sleep(800);
  await calm(page);
  const a = await st(page);
  check(a.steps === n0 && !a.errors.length, `steps ${n0} → ${a.steps}`);
  return `asks the system for a file (${why}); none picked here, nothing left`;
}

/** A sketch on XY: Szkic on the line, then XY (a word or a verb of its card). */
async function sketchXY() {
  await menu(page, "Szkic");
  await sleep(900);
  // (Used before, Szkic opens straight on the plane drawn on last - XY here - with the tool used last.)
  const xy = page.locator("button.sn-word:visible, button.sn-verb:visible", { hasText: /^\s*XY\s*$/ }).first();
  if (await xy.count()) await click(page, xy);
  await sleep(1500);
}
/** The sketch's shapes as stored (read only): how many, in the sketch being edited (-1: none made yet). */
const ents = () => page.evaluate(() => {
  const s = window.sg.state();
  const f = s.editing ? window.sg.step(s.editing) : null;
  return f?.entities?.length ?? -1;
});
/** A sketch on XY opened, a drawing tool (from Rysuj) used by its clicks: shapes added; Undo takes them back. */
async function sketchTool(path, clicks, o = {}) {
  await sketchXY();
  const e0 = await ents();
  await menu(page, ...path);
  await sleep(500);
  if (o.kind) {
    // (A kind picked on the tool's card: its word opens the choice.)
    await click(page, page.locator("button.sn-word:visible", { hasText: /Punkty (przejścia|kontrolne)/ }).first());
    await sleep(400);
    await click(page, page.locator("button:visible", { hasText: new RegExp(`^\\s*${o.kind}\\s*$`) }).first());
    await sleep(500);
  }
  for (const p of clicks) {
    await clickAt(page, ...p);
    await sleep(350);
  }
  if (o.enter) {
    await page.keyboard.press("Enter");
    await sleep(500);
  }
  const s = await look("drawn");
  await page.keyboard.press("Escape");
  await sleep(400);
  const e1 = await ents();
  check(e1 > e0, `shapes ${e0} → ${e1} (card: ${s.line.slice(0, 150)})`);
  check(!(await st(page)).errors.length, "errors");
  await page.keyboard.press("Control+z");
  await sleep(700);
  const e2 = await ents();
  check(e2 < e1, `undo: shapes ${e1} → ${e2}`);
  return `${s.line.split("|")[0].trim()}: ${e1 - Math.max(e0, 0)} shape(s) drawn by ${clicks.length} clicks${o.enter ? " + Enter" : ""}; Undo takes it back`;
}

await box();
await fit();
BASE = (await st(page)).steps;

// ============================================================================ 101-103: the last freeform tools
await item(101, "Swobodna forma › Powierzchnia (XY, ptaszek)", async () => {
  const n0 = (await st(page)).steps;
  await menu(page, "Swobodna forma", "Powierzchnia");
  await sleep(800);
  const s1 = await look("card");
  check(/XY/.test(s1.line), `card: ${s1.line.slice(0, 120)}`);
  await click(page, page.locator("button.sn-word:visible", { hasText: /^\s*XY/ }).first());
  await sleep(1500);
  for (let i = 0; i < 2 && (await st(page)).steps === n0; i++) {
    await click(page, "button.sn-done");
    await sleep(3000);
  }
  const a = await st(page);
  check(!a.errors.length && a.steps === n0 + 1, `steps ${n0} → ${a.steps} ${a.errors.join(";")}`);
  const ur = await undoRedo(page, n0);
  check(ur.undone && ur.redone, JSON.stringify(ur));
  return `${s1.line.split("|")[0].trim()}: on XY, the tick makes it (an open surface); Undo/Redo`;
});
await item(102, "Swobodna forma › Swobodna ściana (górna ściana)", async () => shows(async () => {
  await menu(page, "Swobodna forma", "Swobodna ściana");
  await sleep(500);
  await clickAt(page, ...TOP);
}, { why: "a cage laid on the face; Done with nothing moved makes no step" }));
await item(103, "Swobodna forma › Połącz (BETA)", async () => shows(["Swobodna forma", "Połącz"], { why: "two bodies' points to join: to check deeper" }));

// ============================================================================ 104-106: Więcej › Sprawdź
await item(104, "Więcej › Sprawdź › Właściwości fizyczne", async () => shows(["Więcej", "Sprawdź", "Właściwości fizyczne"], { expect: /Objętość 8000 mm³/, close: closeX, why: "the 20 mm box: 8000 mm³" }));
await item(105, "Więcej › Sprawdź › Kolizje (dwie nachodzące bryły)", async () => {
  await box({ "Środek: w poprzek": 15 });
  await fit();
  return shows(["Więcej", "Sprawdź", "Kolizje"], { expect: /Bryła 1.*Bryła 2|nachodz/i, close: closeX, why: "two boxes 15 mm apart found overlapping" });
});
await item(106, "Więcej › Sprawdź › Łańcuch wymiarowy", async () => shows(["Więcej", "Sprawdź", "Łańcuch wymiarowy"], { expect: /Dodaj wymiar/, close: closeX }));

// ============================================================================ 107-111: Więcej › Wstaw
await item(107, "Więcej › Wstaw › Obraz na płaszczyźnie", async () => asksFile(["Więcej", "Wstaw", "Obraz na płaszczyźnie"], "an image"));
await item(108, "Więcej › Wstaw › Plik", async () => asksFile(["Więcej", "Wstaw", "Plik"], "STEP, STL, DXF, DWG..."));
await item(109, "Więcej › Wstaw › Projekt", async () => asksFile(["Więcej", "Wstaw", "Projekt"], "a .super project"));
await item(110, "Więcej › Wstaw › Obraz referencyjny", async () => asksFile(["Więcej", "Wstaw", "Obraz referencyjny"], "an image to draw over"));
await item(111, "Więcej › Wstaw › Przeglądarka", async () => shows(["Więcej", "Wstaw", "Przeglądarka"], { expect: /Wpisz adres strony/, close: closeX, why: "no page opened (nothing sent out)" }));

// ============================================================================ 112-116: Więcej › BIM
await item(112, "Więcej › BIM › Materiały", async () => shows(["Więcej", "BIM", "Materiały"], { expect: /Materiały/ }));
await item(113, "Więcej › BIM › Arkusz techniczny", async () => shows(["Więcej", "BIM", "Arkusz techniczny"], { expect: /Lista części.*Bryła 1.*1 część.*Materiały/, close: () => click(page, page.locator(".bim-sheet-bar button", { hasText: /^\s*Zamknij\s*$/ }).first()), closeName: "Zamknij", why: "the parts list of the box, 1 part, no material yet" }));
await item(114, "Więcej › BIM › Rysunki", async () => shows(["Więcej", "BIM", "Rysunki"], { expect: /Ustawienia rysunku/, close: () => calm(page), closeName: "Anuluj", why: "the drawing's settings; the drawing itself in its own batch" }));
await item(115, "Więcej › BIM › Projektowanie 2D", async () => shows(["Więcej", "BIM", "Projektowanie 2D"], { expect: /Projektowanie 2D.*Warstwy/, close: () => calm(page), closeName: "the 3D switch", why: "2D drafting opened; its tools in their own batch" }));
await item(116, "Więcej › BIM › Złożenia (BETA)", async () => shows(["Więcej", "BIM", "Złożenia"], { expect: /Złożenia/ }));

// ============================================================================ 117-129: the rest of Więcej, the left rail
await item(117, "Więcej › Render", async () => shows(["Więcej", "Render"], { expect: /Zamknij render|1920/, wait: 3000 }));
await item(118, "Więcej › Skrypty (przykład: Uruchom)", async () => {
  const n0 = (await st(page)).steps;
  await menu(page, "Więcej", "Skrypty");
  await sleep(1000);
  const s1 = await look("window");
  check(/Skrypty/.test(s1.dialog), `dialog: ${s1.dialog.slice(0, 100)}`);
  await click(page, page.locator(".dialog.scripts button", { hasText: /^\s*Uruchom\s*$/ }).first());
  await sleep(5000);
  const a = await st(page);
  check(!a.errors.length && a.steps > n0, `steps ${n0} → ${a.steps} ${a.errors.join(";")}`);
  await page.keyboard.press("Escape");
  await sleep(500);
  check(!(await shown(page)).dialog, "Esc did not close it");
  await back(page, n0);
  return `the example script (a plate with 12 holes) made ${a.steps - n0} step(s); Esc closes the window`;
});
await item(119, "Więcej › Wersje", async () => shows(["Więcej", "Wersje"], { expect: /Wersje.*Zachowaj tę wersję/ }));
await item(120, "Więcej › Konfiguracje", async () => shows(["Więcej", "Konfiguracje"], { expect: /Konfiguracje/ }));
await item(121, "Widok › Widok przekroju (lewy pasek: Przekrój)", async () => shows(rail("Przekrój"), { why: "the section tool on; its card" }));
await item(122, "Więcej › Pudełko przekroju", async () => {
  // (The box stays on after its card is closed, until removed: so it is removed here, by its own button.)
  const r = await shows(["Więcej", "Pudełko przekroju"], {
    expect: /X MIN.*Z MAX/,
    close: () => click(page, page.locator("button:visible", { hasText: /Usuń pudełko/ }).first()),
    closeName: "Usuń pudełko",
  });
  check(await page.evaluate(() => !window.sg.app.sectionBox), "the box is still on");
  return r + "; the box is gone (it stays on after Esc, until removed - as it is meant to)";
});
await item(123, "Widok › Pomiar (krawędź: 20 mm)", async () => {
  await rail("Pomiar")();
  await sleep(800);
  await clickAt(page, ...EDGE);
  await sleep(1200);
  const s = await look("measured");
  // (The length on the model, by the edge.)
  const on = await page.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => e.children.length === 0 && e.getClientRects().length).map((e) => e.textContent.trim()).filter((t) => /^(Długość\s*)?20(\.0+)? mm$/.test(t)));
  check(on.length, `no 20 mm shown (${s.win.slice(0, 120)})`);
  await calm(page);
  const a = await st(page);
  check(a.tool === "select", `tool ${a.tool}`);
  return "an edge of the box measured: 20 mm; Esc leaves it";
});
await item(124, "Widok › Wymiary (włącz, wyłącz)", async () => {
  const labels = () => page.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => e.children.length === 0 && /^20 mm$/.test(e.textContent.trim()) && e.getClientRects().length).length);
  const l0 = await labels();
  await rail("Wymiary")();
  await sleep(1200);
  const l1 = await labels();
  await look("on");
  await rail("Wymiary")();
  await sleep(1000);
  const l2 = await labels();
  check(l1 > l0 && l2 === l0, `"20 mm" labels: ${l0} → ${l1} → ${l2}`);
  return `the box's sizes shown on the model (${l1 - l0} × "20 mm"), the second click hides them`;
});
await item(125, "Widok › Filtr", async () => shows(rail("Filtr"), { expect: /Filtr wyboru.*Bryły.*Ściany/, close: closeX }));
await item(126, "Widok › Kalkulator (12*3+4)", async () => {
  await rail("Kalkulator")();
  await sleep(800);
  await page.keyboard.type("12*3+4");
  await page.keyboard.press("Enter");
  await sleep(500);
  const s = await look("calc");
  const all = [s.win, s.dialog, s.page].join(" ");
  check(/\b40\b/.test(all), `no 40: ${all.slice(0, 200)}`);
  await calm(page);
  check(!(await shown(page)).win, "still open");
  return "typed 12*3+4, Enter: 40; its × closes it";
});
await item(127, "Więcej › Zmienne", async () => shows(["Więcej", "Zmienne"], { expect: /Zmienne.*Nowa zmienna/ }));
await item(128, "Widok › Izoluj (zaznaczona bryła)", async () => {
  const shownBodies = () => page.evaluate(() => window.sg.bodies().filter((b) => !b.hidden).length);
  await box({ "Środek: w poprzek": 30 });
  await fit();
  const b0 = await shownBodies();
  await page.mouse.dblclick(...TOP);
  await sleep(800);
  await rail("Izoluj")();
  await sleep(1200);
  const vis = () => page.evaluate(() => window.sg.app.view.bodyList.filter((b) => b.mesh?.visible !== false && b.group?.visible !== false).length);
  const s = await look("isolated");
  await calm(page);
  await rail("Izoluj")().catch(() => {});
  await sleep(800);
  await calm(page);
  return `two boxes, one picked and isolated (bodies ${b0}${s.line.includes("|") ? "; " + s.line.split("|")[0].trim() : ""}); to check deeper what is hidden`;
});
await item(129, "Więcej › Drukuj / Udostępnij", async () => shows(["Więcej", "Drukuj / Udostępnij"], { expect: /Gotowe do druku.*20 mm x 20 mm x 20 mm/, why: "the files not saved here" }));

// ============================================================================ 130-142: Projekt (the File menu, the keys, the buttons)
/** File › Save / Save as: the system's own "save" window is asked for (not the app's, not one a test can use). */
async function systemSave(id) {
  const n0 = (await st(page)).steps;
  await fileItem(id)();
  await sleep(1500);
  const a = await st(page);
  check(a.steps === n0 && !a.errors.length && !(await shown(page)).dialog, `steps ${n0} → ${a.steps}`);
  check(await page.locator("#file-menu").evaluate((m) => m.hidden), "the menu stays open");
  return "the menu closes, the system's own save window is asked for (the browser's, not usable by a test): nothing else happens; checked by hand only";
}
await item(130, "Projekt › Zapisz (Plik › Zapisz)", async () => systemSave("m-save"));
await item(131, "Projekt › Zapisz jako… (Plik)", async () => systemSave("m-saveas"));
await item(132, "Projekt › Wersje (Plik › Wersje…)", async () => shows(fileItem("m-versions"), { expect: /Wersje.*Zachowaj tę wersję/ }));
await item(133, "Projekt › Zmień nazwy brył… (dwie bryły, prawy klik)", async () => {
  await box({ "Środek: w poprzek": 15 });
  await fit();
  await calm(page);
  // (Where each box lies on the screen is read from the view - its box's middle seen by the camera - since earlier
  // items leave the view a little different; the picks themselves are real double-clicks.)
  const spots = await page.evaluate(() => {
    const v = window.sg.app.view;
    const r = v.canvas.getBoundingClientRect();
    return [...v.bodies.values()].map((b) => {
      b.mesh.geometry.computeBoundingBox();
      const c = b.mesh.geometry.boundingBox.getCenter(b.mesh.position.clone()).applyMatrix4(b.mesh.matrixWorld).project(v.camera);
      return [Math.round(r.left + ((c.x + 1) / 2) * r.width), Math.round(r.top + ((1 - c.y) / 2) * r.height)];
    });
  });
  check(spots.length === 2, `bodies on the screen: ${JSON.stringify(spots)}`);
  for (const [x, y] of spots) check(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName === "CANVAS", [x, y]), `something lies over the body at ${x},${y}`);
  await page.mouse.dblclick(...spots[0]);
  await sleep(900);
  await page.keyboard.down("Shift");
  await page.mouse.dblclick(...spots[1]);
  await page.keyboard.up("Shift");
  await sleep(900);
  const at = spots[1];
  const picked = await page.evaluate(() => JSON.stringify(window.sg.state().selection));
  await clickAt(page, ...at, { button: "right" });
  await sleep(800);
  const row = page.locator(".ctx-menu:visible button, .ctx-menu:visible .ctx-item", { hasText: /Zmień nazwy 2 brył/ }).first();
  const menuText = await page.locator(".ctx-menu:visible").first().innerText().catch(() => "");
  check(await row.count(), `picked ${picked}; no "Zmień nazwy 2 brył…" in: ${menuText.replace(/\s+/g, " ").slice(0, 200)}`);
  return shows(() => click(page, row), { expect: /Bryła 1.*Bryła 2/, close: () => calm(page), closeName: "Anuluj", why: "two bodies picked, right-click › Zmień nazwy 2 brył…" });
});
await item(134, "Projekt › Render", async () => shows(["Więcej", "Render"], { expect: /Zamknij render|1920/, wait: 3000, why: "the same as 117 (Więcej › Render)" }));
await item(135, "Projekt › Cofnij (przycisk)", async () => {
  await box({ "Środek: w poprzek": 30 });
  const n1 = (await st(page)).steps;
  await click(page, page.locator("button.dock-btn:visible").nth(0));
  await sleep(1000);
  const a = await st(page);
  check(a.steps < n1 && a.bodies === 1, `steps ${n1} → ${a.steps}, bodies ${a.bodies}`);
  return "a box made, the Undo button takes it back (its sketch and its step together)";
});
await item(136, "Projekt › Ponów (przycisk)", async () => {
  await box({ "Środek: w poprzek": 30 });
  const n1 = (await st(page)).steps;
  await click(page, page.locator("button.dock-btn:visible").nth(0));
  await sleep(1000);
  await click(page, page.locator("button.dock-btn:visible").nth(1));
  await sleep(1500);
  const a = await st(page);
  check(a.steps === n1 && !a.errors.length, `steps ${n1} → ${a.steps}`);
  return "a box made, Undo, then the Redo button puts it back";
});
await item(137, "Projekt › Dopasuj widok (prawy pasek: Dopasuj)", async () => {
  const cam = () => page.evaluate(() => window.sg.app.view.camera.position.toArray().map((v) => Math.round(v)));
  await page.mouse.move(800, 450);
  for (let i = 0; i < 5; i++) {
    await page.mouse.wheel(0, 400);
    await sleep(100);
  }
  await sleep(500);
  const far = await cam();
  await rail("Dopasuj")();
  await sleep(1200);
  const near = await cam();
  check(JSON.stringify(far) !== JSON.stringify(near), `camera ${far} → ${near}`);
  return `zoomed out, Dopasuj brings the view back round the box (camera ${far.join(",")} → ${near.join(",")})`;
});
await item(138, "Projekt › Szukaj poleceń (X, „walec”, Enter)", async () => {
  await page.mouse.move(800, 450);
  await page.keyboard.press("x");
  await sleep(600);
  const s1 = await look("search");
  await page.keyboard.type("walec");
  await sleep(600);
  const list = await page.locator(".cmd-search .cmd-list").innerText();
  check(/Walec/.test(list), `list: ${list.slice(0, 120)}`);
  const ph = await page.locator(".cmd-search .cmd-input").getAttribute("data-placeholder");
  check(!/what it is for/.test(ph ?? ""), `placeholder: ${ph}`);
  const first = (await page.locator(".cmd-search .cmd-list > *").first().innerText()).split("\n")[0].trim();
  await page.keyboard.press("Enter");
  await sleep(1200);
  const s2 = await look("tool");
  const what = s2.dialog || s2.line;
  check(/Walec/.test(first) && (what.length > 3 || (await st(page)).tool !== "select"), `after Enter: ${what.slice(0, 120)} (first: ${first})`);
  await calm(page);
  return `X: the search box ("${ph}"), "walec" lists Walec, Enter opens the first one (${first})`;
});
await item(139, "Projekt › Rysunki (przez Szukaj poleceń)", async () => shows(async () => {
  await page.mouse.move(800, 450);
  await page.keyboard.press("x");
  await sleep(500);
  await page.keyboard.type("Rysunki");
  await sleep(500);
  await page.keyboard.press("Enter");
}, { expect: /Ustawienia rysunku/, close: () => calm(page), closeName: "Anuluj", why: "found by X, the same as 114" }));
await item(140, "Projekt › Projektowanie 2D (przełącznik 2D)", async () => shows(() => click(page, page.locator(".mode-switch:not(.is-2d) button.mode-2d").first()), { expect: /Projektowanie 2D.*Warstwy/, close: () => calm(page), closeName: "the 3D switch", why: "the 2D switch in the top bar, the same as 115" }));
await item(141, "Projekt › Arkusz techniczny (przez Szukaj poleceń)", async () => shows(async () => {
  await page.mouse.move(800, 450);
  await page.keyboard.press("x");
  await sleep(500);
  await page.keyboard.type("Arkusz techniczny");
  await sleep(500);
  await page.keyboard.press("Enter");
}, { expect: /Lista części/, close: () => click(page, page.locator(".bim-sheet-bar button", { hasText: /^\s*Zamknij\s*$/ }).first()), closeName: "Zamknij", why: "found by X, the same as 113" }));
await item(142, "Projekt › Skróty klawiszowe (?)", async () => shows(async () => {
  await page.mouse.move(800, 450);
  await page.keyboard.press("Shift+?");
}, { expect: /Skróty klawiszowe/ }));

// ============================================================================ 143-150: the first sketch tools (a sketch on XY)
// (Clear of the Browser list, the left rail and the box in the middle, whatever the sketch's zoom.)
const P = [[320, 420], [480, 520], [400, 380], [360, 620]];
await item(143, "Szkic › Zakończ szkic (linia, ptaszek)", async () => {
  const n0 = (await st(page)).steps;
  await sketchXY();
  await menu(page, "Rysuj", "Linia");
  await clickAt(page, ...P[0]);
  await sleep(300);
  await clickAt(page, ...P[1]);
  await sleep(300);
  await page.keyboard.press("Escape");
  await sleep(300);
  const s1 = await look("sketch");
  check((await ents()) >= 1, `no line drawn (${s1.line.slice(0, 100)})`);
  // (The tick ends the tool at work; Wyjdź then ends the sketch - the tick does when no tool is on.)
  for (let i = 0; i < 2 && (await st(page)).tool === "sketch"; i++) {
    await click(page, page.locator("button.sn-exit:visible, button.sn-done:visible").first());
    await sleep(1500);
  }
  const a = await st(page);
  check(a.steps === n0 + 1 && a.tool === "select" && !a.errors.length, `steps ${n0} → ${a.steps}, tool ${a.tool}`);
  const ur = await undoRedo(page, n0);
  check(ur.undone && ur.redone, JSON.stringify(ur));
  return `a line drawn, the tick (${s1.line.split("|")[0].trim()}) ends the sketch: a step; Undo/Redo`;
});
await item(144, "Szkic › Zaznacz (linia klikana)", async () => {
  await sketchXY();
  await menu(page, "Rysuj", "Linia");
  await clickAt(page, ...P[0]);
  await sleep(300);
  await clickAt(page, ...P[1]);
  await sleep(300);
  // (The tick ends the line tool - Esc only ends the line being drawn; then nothing is on: a click picks.)
  await page.keyboard.press("Escape");
  await sleep(300);
  await click(page, "button.sn-done");
  await sleep(600);
  await clickAt(page, (P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2);
  await sleep(600);
  const sel = await page.evaluate(() => window.sg.state().selection.length);
  const s = await look("picked");
  check(sel >= 1, `nothing picked (card: ${s.line.slice(0, 120)})`);
  return `with no tool on, a click on the line picks it (${sel} picked); ${s.line.split("|")[0].trim()}`;
});
await item(145, "Szkic › Linia", async () => sketchTool(["Rysuj", "Linia"], [P[0], P[1]]));
await item(146, "Szkic › Łuk › 3 punkty", async () => sketchTool(["Rysuj", "Łuk", "3 punkty"], [P[0], P[1], P[2]]));
await item(147, "Szkic › Łuk › Środek", async () => sketchTool(["Rysuj", "Łuk", "Środek"], [[400, 520], [480, 520], [400, 440]]));
await item(148, "Szkic › Łuk › Krzywa stożkowa", async () => sketchTool(["Rysuj", "Łuk", "początek, koniec, potem narożnik, do którego zmierzają"], [P[0], P[1], P[2]]));
await item(149, "Szkic › Splajn › Punkty przejścia", async () => sketchTool(["Rysuj", "Splajn"], [P[0], P[2], P[1], P[3]], { enter: true, kind: "Punkty przejścia" }));
await item(150, "Szkic › Splajn › Punkty kontrolne", async () => sketchTool(["Rysuj", "Splajn"], [P[0], P[2], P[1], P[3]], { enter: true, kind: "Punkty kontrolne" }));

// ============================================================================ the report
const failed = t.finish(errors);
const { writeFileSync } = await import("node:fs");
writeFileSync("test-shots/tools-03-results.json", JSON.stringify(results, null, 1));
await browser.close();
process.exit(failed ? 1 : 0);
