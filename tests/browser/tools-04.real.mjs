/**
 * Tool tests, batch 4 (TESTY-NARZEDZI.md, items 151-200): the sketch's tools - the rest of Draw, Modify and
 * Transform - each on a sketch on XY, with the shapes it needs drawn first by mouse. Done as in batch 1
 * (tools-01.real.mjs): real mouse and keyboard, the app's state only read.
 *
 *   node tests/browser/tools-04.real.mjs            (SG_ONLY=166,184 runs those items alone)
 */
import { open, start, suite, click, clickAt, sleep, check } from "./lib.mjs";
import { menu, st, shown, calm, back, typeValue, dialogOk, undoRedo, missed, englishShown, word } from "./toolkit.mjs";

const { browser, page, errors } = await open();
const t = suite("tools-04");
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

// ============================================================================ the sketch tools
// Points on the sketch on XY (seen square, the screen's middle-left: clear of the Browser and the cards).
// (On the grid's nodes - the origin at 890, 410, a node every 41.3 px - where clicks snap: a corner is where it was clicked.)
const A = [353, 410], B = [518, 410], C = [518, 576], D = [353, 576], M = [436, 493];
const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];

/** The sketch being drawn (read only): its curves, sizes, fills and copied edges - and a print of them all. */
const geo = () => page.evaluate(() => {
  const s = window.sg.state();
  const f = s.editing ? window.sg.step(s.editing) : null;
  if (!f) return { n: -1, c: 0, h: "" };
  const all = { e: f.entities ?? [], c: f.constraints ?? [], f: f.fills ?? [], l: f.links ?? [] };
  return { n: all.e.length, c: all.c.length, fills: all.f.length, links: all.l.length, h: JSON.stringify(all) };
});

/** The tool's own choice on its card (Spline's kind, Polygon's sides): its word opened, the kind clicked. */
async function choose(kind) {
  const w = page.locator(".sn-line button.sn-word:visible", { hasText: /▾/ }).filter({ hasNotText: /^\s*(Rysuj|Widok|OSNAP|Modyfikuj|Przekształć)\b/ }).first();
  await click(page, w);
  await sleep(400);
  await click(page, page.locator("button:visible", { hasText: new RegExp(`^\\s*${kind.replace(/[()]/g, "\\$&")}\\s*$`) }).first());
  await sleep(500);
}

/** A shape drawn to work on: the tool, its clicks, Esc (the tool stays; the shape is kept). */
async function draw(path, clicks) {
  await menu(page, ...path);
  await sleep(400);
  for (const p of clicks) {
    await clickAt(page, ...p);
    await sleep(300);
  }
  await endShape();
  // (Then the tool itself ends - the tick - so the line offers Modify and Transform again.)
  if (!(await page.locator("button.sn-exit:visible").count()) && (await page.locator("button.sn-done:visible").count())) {
    await click(page, "button.sn-done");
    await sleep(500);
  }
}
/** Esc ends the shape being drawn - only while one is (a closed shape ends the tool by itself; Esc then would leave the sketch). */
async function endShape() {
  if (await page.locator("button.sn-exit:visible").count()) return;
  await page.keyboard.press("Escape");
  await sleep(400);
}
const line = (p, q) => draw(["Rysuj", "Linia"], [p, q]);
const rect = (p = A, q = C) => draw(["Rysuj", "Prostokąt", "Przekątna"], [p, q]);

/**
 * One sketch tool: on a sketch on XY, `prep` draws what it works on, the tool is opened from its menu (and its kind
 * chosen), the clicks (a point, or a step of its own), a value typed, its dialog's OK, Enter. Then: the sketch changed
 * (`grew`: more curves; `sized`: more sizes), no error; Undo puts it back.
 */
/** On the sketch on XY with no tool on (Sketch opens with the tool used last - the tick ends it, Esc a shape). */
async function sketchIdle() {
  await sketchXY();
  for (let i = 0; i < 3 && !(await page.locator("button.sn-exit:visible").count()); i++) {
    if (await page.locator("button.sn-done:visible").count()) await click(page, "button.sn-done");
    else await page.keyboard.press("Escape");
    await sleep(500);
  }
}
async function sk(path, o = {}) {
  await sketchIdle();
  if (o.prep) await o.prep();
  const g0 = await geo();
  await menu(page, ...path);
  await sleep(500);
  if (o.kind) await choose(o.kind);
  const s0 = await look("opened");
  for (const p of o.clicks ?? []) {
    if (typeof p === "function") await p();
    else await clickAt(page, ...p);
    await sleep(400);
  }
  if (o.value !== undefined) {
    await page.keyboard.type(String(o.value), { delay: 30 });
    await page.keyboard.press("Enter");
    await sleep(700);
  }
  if (o.dialog) {
    if (typeof o.dialog === "function") await o.dialog();
    // (Its OK button carries its key, "OK Enter".)
    await dialogOk(page, /^\s*(OK|Utwórz|Wstaw|Zastosuj)(\s|Enter|$)/);
    await sleep(900);
  }
  if (o.then) await o.then();
  if (o.enter) {
    await page.keyboard.press("Enter");
    await sleep(600);
  }
  const s = await look("done");
  await endShape();
  const g1 = await geo();
  const card = (s.line || s0.line).slice(0, 150);
  check(g1.h !== g0.h, `the sketch is the same (card: ${card}; hint: ${s.hint || s0.hint})`);
  if (o.grew) check(g1.n > g0.n, `curves ${g0.n} → ${g1.n} (card: ${card})`);
  if (o.sized) check(g1.c > g0.c, `sizes ${g0.c} → ${g1.c} (card: ${card})`);
  if (o.test) await o.test(g0, g1);
  const e = await st(page);
  check(!e.errors.length, `errors: ${e.errors.join("; ")}`);
  await page.keyboard.press("Control+z");
  await sleep(800);
  const g2 = await geo();
  check(g2.h !== g1.h, "Undo did not take it back");
  const name = (s0.line.split("|")[0] || path.at(-1)).trim();
  const what = g1.n !== g0.n ? `curves ${g0.n} → ${g1.n}` : g1.c !== g0.c ? `sizes ${g0.c} → ${g1.c}` : g1.fills !== g0.fills ? `fills ${g0.fills} → ${g1.fills}` : "the curves changed";
  return `${name}: ${o.how ?? "used"} - ${what}; Undo takes it back`;
}

await item(151, "Szkic › Splajn › Rysuj (odręcznie)", async () => sk(["Rysuj", "Splajn"], {
  kind: "Rysuj (odręcznie)",
  clicks: [async () => {
    await page.mouse.move(...A);
    await page.mouse.down();
    for (let i = 1; i <= 20; i++) await page.mouse.move(A[0] + i * 9, A[1] + Math.sin(i / 3) * 40, { steps: 2 });
    await page.mouse.up();
  }],
  grew: true, how: "a stroke dragged with the mouse",
}));
await item(152, "Szkic › Splajn › Krzywa z równania", async () => sk(["Rysuj", "Splajn"], { kind: "Krzywa z równania", dialog: true, grew: true, how: "x(t), y(t) as given, OK" }));
await item(153, "Szkic › Prostokąt › Środek", async () => sk(["Rysuj", "Prostokąt", "Środek"], { clicks: [M, C], grew: true, how: "centre, corner" }));
await item(154, "Szkic › Prostokąt › Przekątna", async () => sk(["Rysuj", "Prostokąt", "Przekątna"], { clicks: [A, C], grew: true, how: "two corners" }));
await item(155, "Szkic › Prostokąt › 3 punkty", async () => sk(["Rysuj", "Prostokąt", "3 punkty"], { clicks: [A, B, C], grew: true, how: "a side, then the width" }));
await item(156, "Szkic › Okrąg › Środek", async () => sk(["Rysuj", "Okrąg", "Środek"], { clicks: [M, [490, 490]], grew: true, how: "centre, size" }));
await item(157, "Szkic › Okrąg › 2 punkty", async () => sk(["Rysuj", "Okrąg", "2 punkty"], { clicks: [A, [460, 420]], grew: true, how: "two opposite points" }));
await item(158, "Szkic › Okrąg › 3 punkty", async () => sk(["Rysuj", "Okrąg", "3 punkty"], { clicks: [A, B, [430, 520]], grew: true, how: "three points" }));
await item(159, "Szkic › Elipsa › Środek", async () => sk(["Rysuj", "Elipsa", "Środek"], { clicks: [M, [510, 490], [430, 450]], grew: true, how: "centre, long side, width" }));
await item(160, "Szkic › Elipsa › Końce osi", async () => sk(["Rysuj", "Elipsa", "Końce osi"], { clicks: [A, B, [430, 470]], grew: true, how: "the axis' ends, width" }));
await item(161, "Szkic › Elipsa › W prostokącie (2 narożniki)", async () => sk(["Rysuj", "Elipsa", "W prostokącie (2 narożniki)"], { clicks: [A, C], grew: true, how: "two corners" }));
await item(162, "Szkic › Szczelina › Środek do środka", async () => sk(["Rysuj", "Szczelina", "Środek do środka"], { clicks: [[380, 490], [480, 490], [480, 460]], grew: true, how: "two centres, width" }));
await item(163, "Szkic › Szczelina › Całkowita", async () => sk(["Rysuj", "Szczelina", "Całkowita (od końca do końca)"], { clicks: [[360, 490], [500, 490], [500, 460]], grew: true, how: "two ends, width" }));
await item(164, "Szkic › Szczelina › Środek", async () => sk(["Rysuj", "Szczelina", "Środek"], { clicks: [M, [490, 490], [490, 460]], grew: true, how: "centre, end, width" }));
await item(165, "Szkic › Punkt", async () => sk(["Rysuj", "Punkt"], { clicks: [M], grew: true, how: "a click" }));
await item(166, "Szkic › Wymiar", async () => sk(["Rysuj", "Wymiar"], { prep: () => line(A, B), clicks: [mid(A, B), [430, 380]], value: 60, sized: true, how: "a line tapped, the size placed, 60 typed" }));
await item(167, "Szkic › Wymiaruj automatycznie › Pokaż wymiary", async () => {
  await sketchIdle();
  await rect();
  const on = () => page.evaluate(() => JSON.parse(localStorage.getItem("supergeometry.settings.v1") ?? "{}").autoSizesSketch ?? false);
  const v0 = await on();
  await menu(page, "Rysuj", "Wymiaruj automatycznie", "Pokaż wymiary");
  await sleep(700);
  const s = await look("shown");
  const v1 = await on();
  check(v1 !== v0, `the setting stays ${v0}`);
  await menu(page, "Rysuj", "Wymiaruj automatycznie", "Pokaż wymiary");
  await sleep(700);
  check((await on()) === v0, "not back");
  check(!(await st(page)).errors.length, "errors");
  return `the sizes no dimension holds shown in grey (${v0} → ${v1}), and hidden again`;
});
await item(168, "Szkic › Wymiaruj automatycznie › Zwymiaruj wszystko", async () => sk(["Rysuj", "Wymiaruj automatycznie", "Zwymiaruj wszystko"], { prep: () => rect(), sized: true, how: "a rectangle, every size given a dimension" }));
for (const [nr, kind] of [[169, "Trójkąt"], [170, "Kwadrat"], [171, "Pięciokąt"], [172, "Sześciokąt"], [173, "Ośmiokąt"], [174, "Wpisany"], [175, "Opisany"], [176, "Krawędź"]])
  await item(nr, `Szkic › Wielokąt › ${kind}`, async () => sk(["Rysuj", "Wielokąt"], { kind, clicks: [M, [490, 490]], grew: true, how: "two clicks" }));
await item(177, "Szkic › Tekst", async () => sk(["Rysuj", "Tekst"], { clicks: [M], value: "AB", grew: true, how: "a click, AB typed, Enter" }));
await item(178, "Szkic › Spirala", async () => sk(["Rysuj", "Spirala"], { dialog: true, grew: true, how: "as given, OK" }));
await item(179, "Szkic › Punkty z listy", async () => {
  const { writeFileSync } = await import("node:fs");
  writeFileSync("test-shots/points.csv", "x,y\n0,0\n10,5\n20,0\n30,8\n");
  return sk(["Rysuj", "Punkty z listy"], {
    dialog: true,
    clicks: [],
    how: "OK, a CSV file of 4 points picked in the file window",
    grew: true,
    prep: () => {
      page.once("filechooser", (fc) => fc.setFiles("test-shots/points.csv"));
    },
  });
});

/** Where a point of the model is on the screen (read from the camera). */
const onScreen = (p) => page.evaluate((p) => {
  const v = window.sg.app.view;
  const r = v.canvas.getBoundingClientRect();
  const c = v.camera.position.clone().set(...p).project(v.camera);
  return [Math.round(r.left + ((c.x + 1) / 2) * r.width), Math.round(r.top + ((1 - c.y) / 2) * r.height)];
}, p);
await item(180, "Szkic › Projekt › Rzutuj krawędzie", async () => {
  await box();
  // (18.12: the variants on the bottom line show their names, not their descriptions.)
  return sk(["Rysuj", "Projekt", "Rzutuj krawędzie"], {
    clicks: [async () => clickAt(page, ...(await onScreen([10, 0, 20])))],
    then: async () => { if (await page.locator("button.sn-done:visible").count()) await click(page, "button.sn-done"); await sleep(600); },
    how: "an edge of the box tapped",
  });
});
await item(181, "Szkic › Projekt › Sylwetka", async () => {
  await box();
  return sk(["Rysuj", "Projekt", "Sylwetka"], {
    clicks: [async () => clickAt(page, ...(await onScreen([3, 3, 20])))],
    how: "the box tapped",
  });
});
await item(182, "Szkic › Odsuń krawędź", async () => sk(["Modyfikuj", "Odsuń krawędź"], { prep: () => rect(), clicks: [mid(A, B)], enter: true, grew: true, how: "a rectangle's side tapped, Enter" }));
await item(183, "Szkic › Wypełnij wzorem", async () => sk(["Rysuj", "Wypełnij wzorem"], { prep: () => rect(), clicks: [M], how: "inside a rectangle tapped" }));
await item(184, "Szkic › Zaokrąglenie › Zaokrąglenie (okrągłe)", async () => sk(["Modyfikuj", "Zaokrąglenie", "Zaokrąglenie (okrągłe)"], { prep: () => rect(), clicks: [A], value: 1, grew: true, how: "a rectangle's corner tapped, 1 typed, Enter" }));
await item(185, "Szkic › Zaokrąglenie › Fazowanie (proste)", async () => sk(["Modyfikuj", "Zaokrąglenie", "Fazowanie (proste)"], { prep: () => rect(), clicks: [A], value: 1, grew: true, how: "a rectangle's corner tapped, 1 typed, Enter" }));
await item(186, "Szkic › Lustro", async () => sk(["Przekształć", "Lustro"], { prep: async () => { await line([360, 440], [400, 530]); await line([460, 400], [460, 600]); }, clicks: [[380, 485], [460, 500]], grew: true, how: "a line, then the line to flip it across" }));
const cross = async () => { await line([340, 490], [520, 490]); await line([430, 400], [430, 580]); };
await item(187, "Szkic › Przytnij › Wytnij", async () => sk(["Modyfikuj", "Przytnij", "Wytnij"], { prep: cross, clicks: [[370, 490]], how: "two crossing lines, one's end tapped" }));
const twoInLine = () => draw(["Rysuj", "Linia"], [[340, 490], [430, 490], [520, 490]]);
await item(188, "Szkic › Przytnij › Połącz linie", async () => sk(["Modyfikuj", "Przytnij", "Połącz linie"], { prep: twoInLine, clicks: [[380, 490]], how: "two lines in line, one tapped" }));
await item(189, "Szkic › Wyrównaj", async () => sk(["Modyfikuj", "Wyrównaj"], { prep: async () => { await line([340, 440], [420, 440]); await line([440, 520], [520, 520]); }, clicks: [[380, 440], [480, 520]], how: "the line to move, then the one to line up with" }));
await item(190, "Szkic › Przedłuż", async () => sk(["Modyfikuj", "Przedłuż"], { prep: async () => { await line([340, 490], [420, 490]); await line([500, 400], [500, 580]); }, clicks: [[412, 490], [500, 450]], how: "a line's end, then the line to reach" }));
await item(191, "Szkic › Podziel › Podziel (w połowie)", async () => sk(["Modyfikuj", "Podziel", "Podziel (w połowie)"], { prep: () => line([340, 490], [520, 490]), clicks: [[400, 490]], grew: true, how: "a line tapped" }));
await item(192, "Szkic › Podziel › Przerwij w punkcie", async () => sk(["Modyfikuj", "Podziel", "Przerwij w punkcie"], { prep: () => line([340, 490], [520, 490]), clicks: [[380, 490]], grew: true, how: "a line tapped where to break it" }));
await item(193, "Szkic › Przerwij", async () => sk(["Modyfikuj", "Przerwij"], { prep: cross, clicks: [[400, 490]], grew: true, how: "two crossing lines, one tapped" }));
await item(194, "Szkic › Połącz", async () => sk(["Modyfikuj", "Połącz"], { prep: twoInLine, clicks: [[380, 490]], how: "two lines in line, one tapped" }));
await item(195, "Szkic › Zamknij szczeliny", async () => sk(["Modyfikuj", "Zamknij szczeliny"], {
  // (The second line begins a little off the first one's end - about 2 mm, off its line too, or it would be put on
  // it - closed with gaps up to 3 mm.)
  prep: async () => { await line([353, 493], [436, 493]); await line([470, 465], [518, 576]); },
  dialog: async () => {
    await click(page, page.locator(".dialog input:visible, .dialog [contenteditable]:visible").first());
    await page.keyboard.press("Control+a");
    await page.keyboard.type("3");
  },
  how: "two lines whose ends miss by about 2 mm, gaps up to 3 mm, OK",
}));
await item(196, "Szkic › Odsuń boki", async () => sk(["Modyfikuj", "Odsuń boki"], {
  prep: async () => { await rect(); await clickAt(page, ...mid(A, B)); await sleep(500); },
  dialog: true, grew: true, how: "a rectangle's side picked, each side 2 mm, OK",
}));
await item(197, "Szkic › Przesuń/obróć", async () => sk(["Przekształć", "Przesuń/obróć"], {
  prep: () => line([353, 452], [518, 452]),
  clicks: [[436, 452]],
  then: async () => {
    await typeValue(page, 10, "ΔX");
    const ok = page.locator("button.sn-word:visible, button:visible", { hasText: /^\s*Zastosuj/ }).first();
    if (await ok.count()) await click(page, ok);
    await sleep(800);
  },
  how: "a line tapped, ΔX 10, Zastosuj",
}));
await item(198, "Szkic › Obróć wokół", async () => sk(["Przekształć", "Obróć wokół"], { prep: () => line([360, 460], [480, 460]), clicks: [[420, 460], [360, 460]], value: 30, how: "a line, the point to turn it about, 30 typed" }));
await item(199, "Szkic › Skaluj", async () => sk(["Przekształć", "Skaluj"], { prep: () => line([360, 460], [480, 460]), clicks: [[420, 460]], value: 2, how: "a line tapped, factor 2" }));
await item(200, "Szkic › Szyk › Liniowy", async () => sk(["Przekształć", "Szyk", "Liniowy"], { prep: () => line([360, 460], [480, 460]), clicks: [[420, 460]], enter: true, grew: true, how: "a line tapped, Enter" }));

// ============================================================================ the report
const failed = t.finish(errors);
const { writeFileSync } = await import("node:fs");
writeFileSync("test-shots/tools-04-results.json", JSON.stringify(results, null, 1));
await browser.close();
process.exit(failed ? 1 : 0);
