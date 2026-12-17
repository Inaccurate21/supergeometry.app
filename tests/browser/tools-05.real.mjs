/**
 * Tool tests, batch 5 (TESTY-NARZEDZI.md, items 201-250): the last of the sketch's tools (patterns, Delete, the
 * object snaps and the sketch's View), the drawing's tools (views, dimensions, centrelines, notes and symbols) on a
 * drawing of a cylinder, and the first of 2D design's drawing tools. Done as in batch 1 (tools-01.real.mjs): real
 * mouse and keyboard, the app's state only read.
 *
 *   node tests/browser/tools-05.real.mjs            (SG_ONLY=214,222 runs those items alone)
 */
import { open, start, suite, click, clickAt, sleep, check, shot, d2, toScreen, under } from "./lib.mjs";
import { menu, st, shown, calm, back, dialogOk, missed, englishShown, word } from "./toolkit.mjs";

const { browser, page, errors } = await open();
const t = suite("tools-05");
t.use(page);
await start(page);

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const results = [];
let seenErrors = 0;

let BASE = 0;
const fit = async () => {
  await click(page, page.locator("button.right-btn", { hasText: "Dopasuj" }).first());
  await sleep(1200);
};
async function toBase() {
  // (A dialog over the drawing: its Anuluj - its key beside it, "AnulujEsc".)
  for (let i = 0; i < 2; i++) {
    const c = page.locator(".dialog button:visible", { hasText: /^\s*Anuluj/ }).first();
    if (await c.count()) await click(page, c).catch(() => {});
    await sleep(200);
  }
  await calm(page);
  await back(page, BASE);
  await calm(page);
  await back(page, BASE);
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
 * not work. English shown or a page error found while it runs makes it fail too. `keep`: the screen left as it is
 * (the drawing stays open for the next item - each of its tools takes back what it made).
 */
async function item(nr, name, fn, o = {}) {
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
  if (!o.keep || !ok) await toBase().catch(() => {});
}


// ============================================================================ 201-205: the sketch
// Points on the sketch on XY (seen square, the screen's middle-left), on the grid's nodes where clicks snap.
const A = [353, 410], C = [518, 576], M = [436, 493];

/** A sketch on XY: Szkic on the line, then XY (a word or a verb of its card). */
async function sketchXY() {
  await menu(page, "Szkic");
  await sleep(900);
  const xy = page.locator("button.sn-word:visible, button.sn-verb:visible", { hasText: /^\s*XY\s*$/ }).first();
  if (await xy.count()) await click(page, xy);
  await sleep(1500);
}
/** On the sketch on XY with no tool on (Sketch opens with the tool used last - the tick ends it, Esc a shape). */
async function sketchIdle() {
  await sketchXY();
  for (let i = 0; i < 3 && !(await page.locator("button.sn-exit:visible").count()); i++) {
    if (await page.locator("button.sn-done:visible").count()) await click(page, "button.sn-done");
    else await page.keyboard.press("Escape");
    await sleep(500);
  }
}
/** The sketch being drawn (read only): its curves, sizes, fills and copied edges - and a print of them all. */
const geo = () => page.evaluate(() => {
  const s = window.sg.state();
  const f = s.editing ? window.sg.step(s.editing) : null;
  if (!f) return { n: -1, c: 0, h: "" };
  const all = { e: f.entities ?? [], c: f.constraints ?? [], f: f.fills ?? [], l: f.links ?? [] };
  return { n: all.e.length, c: all.c.length, h: JSON.stringify(all) };
});
/** Esc ends the shape being drawn - only while one is (Esc with none would leave the sketch). */
async function endShape() {
  if (await page.locator("button.sn-exit:visible").count()) return;
  await page.keyboard.press("Escape");
  await sleep(400);
}
/** A line drawn to work on: the tool, two clicks, Esc, the tool ended by the tick. */
async function line(p, q) {
  await menu(page, "Rysuj", "Linia");
  await sleep(400);
  for (const x of [p, q]) {
    await clickAt(page, ...x);
    await sleep(300);
  }
  await endShape();
  if (!(await page.locator("button.sn-exit:visible").count()) && (await page.locator("button.sn-done:visible").count())) {
    await click(page, "button.sn-done");
    await sleep(500);
  }
}
/** One sketch tool, as in batch 4: `prep` draws what it works on, the menu, the clicks, Enter; the sketch changed; Undo puts it back. */
async function sk(path, o = {}) {
  await sketchIdle();
  if (o.prep) await o.prep();
  const g0 = await geo();
  await menu(page, ...path);
  await sleep(500);
  const s0 = await look("opened");
  for (const p of o.clicks ?? []) {
    if (typeof p === "function") await p();
    else await clickAt(page, ...p);
    await sleep(500);
  }
  if (o.enter) {
    await page.keyboard.press("Enter");
    await sleep(700);
  }
  if (o.dialog) {
    await look("dialog");
    await dialogOk(page, /^\s*(OK|Utwórz|Wstaw|Zastosuj)(\s|Enter|$)/);
    await sleep(800);
  }
  if (o.then) await o.then();
  const s = await look("done");
  await endShape();
  const g1 = await geo();
  const card = (s.line || s0.line).slice(0, 150);
  check(g1.h !== g0.h, `the sketch is the same (card: ${card}; hint: ${s.hint || s0.hint})`);
  if (o.grew) check(g1.n > g0.n, `curves ${g0.n} → ${g1.n} (card: ${card})`);
  check(!(await st(page)).errors.length, "errors");
  await page.keyboard.press("Control+z");
  await sleep(800);
  check((await geo()).h !== g1.h, "Undo did not take it back");
  return `${(s0.line.split("|")[0] || path.at(-1)).trim()}: ${o.how} - curves ${g0.n} → ${g1.n}; Undo takes it back`;
}
const settingsNow = () => page.evaluate(() => JSON.parse(localStorage.getItem("supergeometry.settings.v1") ?? "{}"));
/** A word of an open menu of the line, by its whole text. */
const entry = (text) => page.locator(".sn-line button.sn-word:visible, .sn-sheet button.sn-word:visible", { hasText: new RegExp(`^\\s*${text.replace(/[()]/g, "\\$&").replace(/ /g, "\\s+")}\\s*$`) }).first();

await item(201, "Szkic › Szyk › Kołowy", () => sk(["Przekształć", "Szyk", "Kołowy"], {
  prep: () => line([360, 452], [480, 452]),
  clicks: [[420, 452], () => click(page, word(page, "Środek")), [436, 576]],
  then: async () => { if (await word(page, "Zastosuj (1)").count()) await click(page, word(page, "Zastosuj (1)")); await sleep(700); },
  grew: true, how: "a line tapped, Środek, the centre tapped, Zastosuj",
}));
await item(202, "Szkic › Szyk wzdłuż ścieżki", () => sk(["Przekształć", "Szyk wzdłuż ścieżki"], {
  // (The curves to copy picked, the path last - Shift adds it - then the tool: its dialog as it comes, OK.)
  prep: async () => {
    await line([360, 452], [400, 452]);
    await line([353, 535], [518, 535]);
    await clickAt(page, 380, 452);
    await sleep(500);
    await page.keyboard.down("Shift");
    await clickAt(page, 436, 535);
    await page.keyboard.up("Shift");
    await sleep(500);
  },
  dialog: true, grew: true, how: "a short line and then the path picked (Shift), the tool, OK",
}));
await item(203, "Szkic › Usuń", async () => {
  await sketchIdle();
  await line([353, 452], [518, 452]);
  const g0 = await geo();
  await clickAt(page, 436, 452);
  await sleep(600);
  await look("picked");
  await click(page, word(page, "Usuń"));
  await sleep(700);
  const g1 = await geo();
  check(g1.n === g0.n - 1, `curves ${g0.n} → ${g1.n}`);
  await page.keyboard.press("Control+z");
  await sleep(800);
  check((await geo()).n === g0.n, "Undo did not bring it back");
  return `a line tapped, Usuń: curves ${g0.n} → ${g1.n}; Undo brings it back`;
});
await item(204, "Szkic › Przyciąganie (OSNAP): 11 trybów + Wszystkie wł./wył.", async () => {
  await sketchIdle();
  const o0 = (await settingsNow()).osnap ?? {};
  await click(page, word(page, "OSNAP"));
  await sleep(500);
  await look("menu");
  const modes = await page.evaluate(() => [...document.querySelectorAll(".sn-line button.sn-word, .sn-sheet button.sn-word")].filter((b) => b.offsetParent).map((b) => b.innerText.replace(/\s+/g, " ").trim()).filter((t) => /^[^\p{L}\d]\S*\s/u.test(t)));
  check(modes.length === 11, `modes: ${modes.length} (${modes.join(", ")})`);
  const flipped = [];
  // (A word tapped, the menu open again if it closed.)
  const tap = async (m) => {
    if (!(await entry(m).count())) {
      await click(page, word(page, "OSNAP"));
      await sleep(450);
    }
    await click(page, entry(m));
    await sleep(250);
  };
  for (const m of modes) {
    const a = JSON.stringify((await settingsNow()).osnap);
    await tap(m);
    const b = JSON.stringify((await settingsNow()).osnap);
    if (a !== b) flipped.push(m);
    // (Back as it was: the same word again.)
    await tap(m);
    check(JSON.stringify((await settingsNow()).osnap) === a, `${m}: not back`);
  }
  check(flipped.length === 11, `these did nothing: ${modes.filter((m) => !flipped.includes(m)).join(", ")}`);
  await tap("Wszystkie wł.");
  const all = (await settingsNow()).osnap;
  check(Object.values(all).every(Boolean), `Wszystkie wł.: ${JSON.stringify(all)}`);
  await tap("Wszystkie wył.");
  const none = (await settingsNow()).osnap;
  check(Object.values(none).every((v) => !v), `Wszystkie wył.: ${JSON.stringify(none)}`);
  // (Back to how they came, one by one.)
  for (const m of modes) {
    const k = Object.keys(none)[modes.indexOf(m)];
    if (o0[k]) await tap(m);
  }
  check(JSON.stringify((await settingsNow()).osnap) === JSON.stringify(o0), `not back as they came: ${JSON.stringify((await settingsNow()).osnap)}`);
  return `11 modes, each on/off by its word (the setting changes, and back); Wszystkie wł. - all on, Wszystkie wył. - all off; back as they came`;
});
await item(205, "Szkic › Widok szkicu: bryły, zaznaczanie, wymiary, wiązania, grzebień, siatka biegunowa, siatka", async () => {
  await sketchIdle();
  const keys = { "Bryły: normalnie": "sketchBodies", "Bryły: przezroczyste": "sketchBodies", "Bryły: ukryte": "sketchBodies", "Zaznaczaj i przyciągaj do modelu": "sketchModelPick", "Zaznaczaj zamknięte obszary (do wyciągania)": "sketchRegionPick", "Pokaż wymiary": "showConstraintGlyphs", "Pokaż wiązania": "showConstraintMarks", "Pokaż siatkę": "showGrid" };
  const s0 = await settingsNow();
  const did = [];
  for (const [w, k] of Object.entries(keys)) {
    if (!(await entry(w).count())) {
      await click(page, word(page, "Widok"));
      await sleep(450);
    }
    const a = (await settingsNow())[k];
    await click(page, entry(w));
    await sleep(350);
    const b = (await settingsNow())[k];
    if (a !== b || (k === "sketchBodies" && b === w.split(": ")[1].replace("normalnie", "normal").replace("przezroczyste", "ghost").replace("ukryte", "hidden"))) did.push(w);
  }
  await look("view");
  check(did.length === Object.keys(keys).length, `these did nothing: ${Object.keys(keys).filter((w) => !did.includes(w)).join(", ")}`);
  // Polar grid snap: asks its steps first (a dialog) - as it comes, OK.
  if (!(await entry("Przyciąganie do siatki biegunowej").count())) {
    await click(page, word(page, "Widok"));
    await sleep(450);
  }
  const p0 = (await settingsNow()).sketchPolar;
  await click(page, entry("Przyciąganie do siatki biegunowej"));
  await sleep(600);
  const polarAsk = await look("polar");
  if (await page.locator(".dialog:visible").count()) await dialogOk(page, /^\s*(OK|Zastosuj|Włącz)(\s|Enter|$)/);
  await sleep(400);
  const p1 = (await settingsNow()).sketchPolar;
  check(p1 !== p0, `polar grid snap stays ${p0} (${polarAsk.dialog.slice(0, 80)})`);
  // The curvature comb: a button at the line's end - on, off.
  const comb = page.locator("button.sn-end-btn:visible", { hasText: /Grzebień krzywizny/ }).first();
  check(await comb.count(), "no Grzebień krzywizny");
  await click(page, comb);
  await sleep(400);
  await click(page, comb);
  await sleep(400);
  // (Back as they came: the settings each set again by its word.)
  for (const [w, k] of Object.entries(keys)) {
    if (k === "sketchBodies") continue;
    if ((await settingsNow())[k] !== s0[k]) {
      if (!(await entry(w).count())) (await click(page, word(page, "Widok")), await sleep(450));
      await click(page, entry(w));
      await sleep(300);
    }
  }
  const bodies = { normal: "Bryły: normalnie", ghost: "Bryły: przezroczyste", hidden: "Bryły: ukryte" }[s0.sketchBodies ?? "normal"];
  if (!(await entry(bodies).count())) (await click(page, word(page, "Widok")), await sleep(450));
  await click(page, entry(bodies));
  await sleep(300);
  if ((await settingsNow()).sketchPolar !== p0) {
    if (!(await entry("Przyciąganie do siatki biegunowej").count())) (await click(page, word(page, "Widok")), await sleep(450));
    await click(page, entry("Przyciąganie do siatki biegunowej"));
    await sleep(500);
    if (await page.locator(".dialog:visible").count()) await dialogOk(page, /^\s*(OK|Zastosuj|Wyłącz)(\s|Enter|$)/);
  }
  check(!(await st(page)).errors.length, "errors");
  return `the bodies normal/see-through/hidden, picking the model and closed areas, sizes, constraints, the grid - each changes its setting; polar snap ${p0} → ${p1}${polarAsk.dialog ? " (its dialog, OK)" : ""}; the comb on and off; all back as they came`;
});

// ============================================================================ 206-242: the drawing
/** A body made by Utwórz › Bryły podstawowe (as it comes). */
async function primitive(name) {
  await menu(page, "Utwórz", "Bryły podstawowe", name);
  await sleep(400);
  await dialogOk(page);
  await sleep(900);
}
const sheetOpen = () => page.locator(".bim-sheet:visible").count();
/** The drawing of the project: Więcej › BIM › Rysunki, its settings as they come, OK (four views). */
async function drawing() {
  if (await sheetOpen()) return;
  await menu(page, "Więcej", "BIM", "Rysunki");
  await sleep(1200);
  // (Its settings asked the first time only: a drawing the project has opens as it was.)
  if (await page.locator(".dialog:visible").count()) await dialogOk(page, /^\s*OK(\s|Enter|$)/);
  await sleep(3000);
  check(await sheetOpen(), "no drawing");
}
/** The drawing as the project keeps it (read only): its views, sizes, notes, shapes - a print of it all. */
const dh = () => page.evaluate(() => JSON.stringify(window.sg.app.store.doc.drawings ?? window.sg.app.store.doc.drawing ?? null));
/** What the drawing holds, counted by kind (to say what a tool added). */
const dcount = () => page.evaluate(() => {
  const d = (window.sg.app.store.doc.drawings ?? [])[0] ?? {};
  const out = {};
  for (const [k, v] of Object.entries(d)) if (Array.isArray(v)) out[k] = v.length;
  else if (v && typeof v === "object") out[k] = Object.keys(v).length;
  return out;
});
/** The hint the drawing shows (what its tool asks for). */
const dhint = () => page.evaluate(() => [...document.querySelectorAll(".bim-sheet [class*=hint]")].filter((e) => e.offsetParent).map((e) => e.innerText.replace(/\s+/g, " ").trim()).join(" / "));
/** A tool of the drawing's column: its group opened (unless open), the tool clicked. */
async function dtool(group, name) {
  const sub = page.locator("button.bim-dtool.sub:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first();
  if (!(await sub.count())) {
    await click(page, page.locator("button.bim-dtool:not(.sub)", { hasText: new RegExp(`^\\s*${group}\\s*$`) }).first());
    await sleep(400);
  }
  if (group === name) return;
  await click(page, page.locator("button.bim-dtool.sub:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first());
  await sleep(400);
}
/** A press on the sheet - at a point of it that is the sheet (checked), not a window over it. */
async function onSheet(p) {
  const top = await under(page, p[0], p[1]);
  check(/^(svg|g|path|circle|rect|line|ellipse|text|tspan|polyline|polygon|div\.bim-dwork)/.test(top), `the sheet at ${p} is under ${top}`);
  await clickAt(page, ...p);
}
/** The words written where the drawing asks for them (a note's box in focus), or the dialog it opened, OK. */
async function answer(words) {
  if (await page.locator(".dialog:visible").count()) {
    await look("dialog");
    await dialogOk(page, /^\s*OK(\s|Enter|$)/);
    return "dialog OK";
  }
  const f = await page.evaluate(() => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA)$/.test(a.tagName) || a?.isContentEditable ? a.tagName : ""; });
  if (f) {
    await page.keyboard.type(words, { delay: 25 });
    await page.keyboard.press("Enter");
    await sleep(600);
    return `"${words}" written`;
  }
  return "";
}

/**
 * One tool of the drawing: its group and name, the presses on the sheet (a point, or a step of its own), Enter
 * (`enter`), the words or dialog it asks for. Then: the drawing holds more than before, no error; the tool ended by
 * Esc; Ctrl+Z takes it back.
 */
async function dt(group, name, o = {}) {
  if (o.prep) await o.prep();
  await drawing();
  const h0 = await dh();
  const c0 = await dcount();
  await dtool(group, name);
  const s0 = await look("opened");
  // (A tool that asks first - which view, its scale - in a dialog: as it comes, OK.)
  let asked = "";
  if (await page.locator(".dialog:visible").count()) {
    asked = s0.dialogTitle;
    await dialogOk(page, /^\s*OK(\s|Enter|$)/);
  }
  const hint0 = await dhint();
  check(hint0 || s0.page, "nothing says what the tool asks for");
  for (const p of o.picks ?? []) {
    if (typeof p === "function") await p();
    else await onSheet(p);
    await sleep(500);
  }
  if (o.enter) {
    await page.keyboard.press("Enter");
    await sleep(700);
  }
  const said = await answer(o.words ?? "AB");
  await sleep(500);
  if (o.then) await o.then();
  await look("done");
  const hint1 = await dhint();
  // (The tool ended - Esc: the drawing stays open; a second Esc would close it.)
  const toolOn = await page.locator("button.bim-dtool.sub.on:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).count();
  if (toolOn) {
    await page.keyboard.press("Escape");
    await sleep(400);
  }
  const h1 = await dh();
  const c1 = await dcount();
  if (h1 === h0) await shot(page, `tools-05-${name}`);
  check(h1 !== h0, `the drawing is the same (hint: ${hint1 || hint0})`);
  const e = await st(page);
  check(!e.errors.length, `errors: ${e.errors.join("; ")}`);
  check(await sheetOpen(), "the drawing closed");
  // (What was made in two changes - a note's leader, then its words - takes two.)
  let undos = 0;
  for (; undos < 3 && (await dh()) !== h0; undos++) {
    await page.keyboard.press("Control+z");
    await sleep(900);
  }
  check((await dh()) === h0, `Ctrl+Z ×${undos} did not take it back`);
  const grew = Object.keys(c1).filter((k) => (c1[k] ?? 0) !== (c0[k] ?? 0)).map((k) => `${k} ${c0[k] ?? 0} → ${c1[k]}`).join(", ");
  return `${name}: ${asked ? `"${asked}" OK, ` : ""}${o.how ?? "used"}${said ? `, ${said}` : ""} - ${grew || "the drawing changed"}; Ctrl+Z${undos > 1 ? ` ×${undos}` : ""} takes it back`;
}

// The cylinder's drawing (A3, 5:1, first angle): the front view a square at the top left, the top view a circle under
// it, the side view to the right, the isometric one at the right.
const FV = { l: 294, r: 553, t: 152, b: 411 };
const FVc = [(FV.l + FV.r) / 2, (FV.t + FV.b) / 2];
const TOPc = [424, 597], TOPr = 130;
const CIRC = [TOPc[0], TOPc[1] - TOPr];
const EMPTY = [650, 640];
const leftE = [FV.l, 281], rightE = [FV.r, 281], botE = [423, FV.b], topE = [423, FV.t];
const TL = [FV.l, FV.t], TR = [FV.r, FV.t], BL = [FV.l, FV.b], BR = [FV.r, FV.b];

if (!ONLY.length || ONLY.some((n) => n >= 206 && n <= 242)) {
  await primitive("Walec");
  await fit();
  BASE = (await st(page)).steps;
}
const D = { keep: true };
await item(206, "Rysunek › Widok bazowy", () => dt("Widoki", "Widok bazowy", { picks: [EMPTY], how: "a tap on the empty paper" }), D);
await item(207, "Rysunek › Widok rzutowany", () => dt("Widoki", "Widok rzutowany", { picks: [FVc, EMPTY], how: "the front view, then where" }), D);
await item(208, "Rysunek › Widok przekroju", () => dt("Widoki", "Widok przekroju", { picks: [leftE, rightE, EMPTY], how: "the cut line's ends, then where" }), D);
await item(209, "Rysunek › Widok szczegółu", () => dt("Widoki", "Widok szczegółu", { picks: [TR, [600, 200], EMPTY], how: "the middle, the size, then where" }), D);
await item(211, "Rysunek › Przytnij widok", () => dt("Widoki", "Przytnij widok", { picks: [[310, 170], [500, 380]], how: "two corners" }), D);
await item(212, "Rysunek › Przerwij widok", () => dt("Widoki", "Przerwij widok", { picks: [[360, 281], [480, 281]], how: "where the stretch starts and ends" }), D);
await item(213, "Rysunek › Przekrój wyrwany", () => dt("Widoki", "Przekrój wyrwany", { picks: [[340, 200], [470, 200], [470, 340], [340, 340], [340, 200]], how: "four corners round, the first again" }), D);
await item(214, "Rysunek › Długość linii", () => dt("Wymiary", "Długość linii", { picks: [botE, [423, 450]], how: "the bottom edge" }), D);
await item(215, "Rysunek › Punkt-punkt", () => dt("Wymiary", "Punkt-punkt", { picks: [BL, BR, [423, 450]], how: "two corners" }), D);
await item(216, "Rysunek › Punkt-linia", () => dt("Wymiary", "Punkt-linia", { picks: [TL, rightE, [423, 450]], how: "a corner, then the opposite edge" }), D);
await item(217, "Rysunek › Linia-linia", () => dt("Wymiary", "Linia-linia", { picks: [leftE, rightE, [423, 450]], how: "two opposite edges" }), D);
await item(218, "Rysunek › Odległość min-maks", () => dt("Wymiary", "Odległość min-maks", { picks: [leftE, rightE, [423, 450]], how: "two opposite edges" }), D);
await item(219, "Rysunek › Kąt między liniami", () => dt("Wymiary", "Kąt między liniami", { picks: [botE, leftE, [340, 370]], how: "two edges at a corner" }), D);
await item(220, "Rysunek › Kąt z 3 punktów", () => dt("Wymiary", "Kąt z 3 punktów", { picks: [TL, BL, BR, [340, 370]], how: "a corner, the corner, a corner" }), D);
await item(222, "Rysunek › Promień", () => dt("Wymiary", "Promień", { picks: [CIRC, [424, 440]], how: "the circle" }), D);
await item(223, "Rysunek › Średnica", () => dt("Wymiary", "Średnica", { picks: [CIRC, [424, 440]], how: "the circle" }), D);
await item(225, "Rysunek › Od bazy", () => dt("Wymiary", "Od bazy", { picks: [[423, 128], BR, [423, 450]], how: "the overall size, then a point" }), D);
await item(226, "Rysunek › Łańcuch", () => dt("Wymiary", "Łańcuch", { picks: [[423, 128], BR, [423, 450]], how: "the overall size, then a point" }), D);
await item(227, "Rysunek › Rzędne", () => dt("Wymiary", "Rzędne", { picks: [BL, BR, TL], how: "the origin, then two points" }), D);
await item(228, "Rysunek › Opis otworu i gwintu", () => dt("Wymiary", "Opis otworu i gwintu", { picks: [CIRC, [600, 450]], how: "the circle, then where" }), D);
await item(229, "Rysunek › Tabela otworów", () => dt("Wymiary", "Tabela otworów", { picks: [TOPc, EMPTY], how: "the origin, then where" }), D);
await item(230, "Rysunek › Znacznik środka", () => dt("Osie symetrii", "Znacznik środka", { picks: [CIRC], how: "the circle" }), D);
await item(231, "Rysunek › Oś przez 2 punkty", () => dt("Osie symetrii", "Oś przez 2 punkty", { picks: [topE, botE], how: "two points" }), D);
await item(232, "Rysunek › Oś między 2 liniami", () => dt("Osie symetrii", "Oś między 2 liniami", { picks: [leftE, rightE], how: "two opposite edges" }), D);
await item(233, "Rysunek › Znacznik przecięcia", () => dt("Osie symetrii", "Znacznik przecięcia", { picks: [botE, leftE], how: "two edges" }), D);
await item(234, "Rysunek › Notatka", () => dt("Notatka", "Notatka", { picks: [EMPTY], how: "a tap on the paper" }), D);
await item(235, "Rysunek › Odnośnik", () => dt("Opisy", "Odnośnik", { picks: [rightE, [640, 230]], enter: true, how: "where it points, where it ends, Enter" }), D);
await item(236, "Rysunek › Linia", () => dt("Opisy", "Linia", { picks: [[620, 600], [700, 600], [700, 680]], enter: true, how: "three points, Enter" }), D);
await item(237, "Rysunek › Splajn", () => dt("Opisy", "Splajn", { picks: [[620, 600], [680, 560], [740, 640]], enter: true, how: "three points, Enter" }), D);
await item(238, "Rysunek › Chmurka rewizji", () => dt("Opisy", "Chmurka rewizji", { picks: [[610, 560], [760, 680]], how: "two corners" }), D);
await item(239, "Rysunek › Chropowatość", () => dt("Symbole", "Chropowatość", { picks: [botE, [520, 450]], how: "the edge, then where" }), D);
await item(240, "Rysunek › Baza", () => dt("Symbole", "Baza", { picks: [botE, [520, 450]], how: "the edge, then where" }), D);
await item(241, "Rysunek › Ramka tolerancji", () => dt("Symbole", "Ramka tolerancji", { picks: [botE, [520, 450]], how: "the edge, then where" }), D);
await item(242, "Rysunek › Symbol spoiny", () => dt("Symbole", "Symbol spoiny", { picks: [botE, [520, 450]], how: "the joint, then where" }), D);

/** The project made over with one body alone (the drawing shows them all). */
const only = (prim) => async () => {
  await toBase();
  await back(page, 0);
  await primitive(prim);
  await fit();
  BASE = (await st(page)).steps;
};
// A wedge's front view: a right triangle, its slanted side from the top left corner down to the right.
await item(210, "Rysunek › Widok pomocniczy", () => dt("Widoki", "Widok pomocniczy", { prep: only("Klin"), picks: [[488, 249], [1150, 260]], how: "a wedge's slanted edge, then where" }), D);
// A capsule's front view: its round ends seen face on - arcs (the cylinder has whole circles alone).
const ARC = [356, 152];
await item(221, "Rysunek › Kąt łuku", () => dt("Wymiary", "Kąt łuku", { prep: only("Kapsuła"), picks: [ARC, [356, 130]], how: "a capsule's round end (an arc)" }), D);
await item(224, "Rysunek › Długość łuku", () => dt("Wymiary", "Długość łuku", { prep: only("Kapsuła"), picks: [ARC, [356, 130]], how: "a capsule's round end (an arc)" }), D);


// ============================================================================ 243-250: 2D design
/** Into 2D design by its switch by the project's name (once: the next items stay there). */
async function in2D() {
  if (await page.locator("svg.d2-svg:visible").count()) return;
  // (The drawing left open by the items before: closed by its ×, as a person would before going to 2D.)
  if (await sheetOpen()) {
    await click(page, ".bim-sheet:visible .bim-sheet-bar button:last-child");
    await sleep(800);
  }
  await click(page, page.locator(".mode-2d:visible").first());
  await page.waitForSelector("svg.d2-svg", { state: "visible", timeout: 10000 });
  await sleep(500);
}
const ents2 = async () => (await d2(page)).ents;
/** Esc until no tool is at work. */
async function idle2() {
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("Escape");
    await sleep(100);
  }
  await page.mouse.move(700, 520);
}
/** A press on a point of the drawing (its own coordinates), checked to be on the drawing. */
async function atW(x, y) {
  const [sx, sy] = await toScreen(page, x, y);
  const top = await under(page, sx, sy);
  check(/^(svg|g|path|circle|rect|line|ellipse|text|tspan)/.test(top), `the drawing at (${x}, ${y}) is under ${top}`);
  await clickAt(page, sx, sy);
  await sleep(250);
}
/** A tool's button on the ribbon (Start › Rysuj), by its command's name. */
async function rbtn(name) {
  if (!(await page.locator(`.d2-rbtn[data-name="${name}"]:visible`).count())) {
    await click(page, page.locator(".d2-rtab", { hasText: /^\s*Start\s*$/ }).first());
    await sleep(200);
  }
  await click(page, `.d2-rbtn[data-name="${name}"]`, { fx: 0.3 });
  await sleep(300);
}
/**
 * One of 2D design's drawing tools: its button, its points clicked (Enter where it asks for more), Esc; the drawing
 * holds one more object (`tag`: what it is drawn as), no message of an error; Ctrl+Z takes it back.
 */
async function d2tool(name, pts, o = {}) {
  await in2D();
  await idle2();
  const n0 = (await ents2()).length;
  await rbtn(name);
  const a0 = await d2(page);
  check(a0.asking && a0.ask, `${name}: nothing asked (tool ${a0.tool})`);
  const asked = [a0.ask];
  await look("opened");
  for (const p of o.before ?? []) {
    await page.keyboard.press(p);
    await sleep(250);
    asked.push((await d2(page)).ask);
  }
  for (const [x, y] of pts) {
    await atW(x, y);
    const a = (await d2(page)).ask;
    if (a && asked.at(-1) !== a) asked.push(a);
  }
  await look("drawn");
  if (o.enter) {
    await page.keyboard.press("Enter");
    await sleep(300);
  }
  await idle2();
  const e1 = await ents2();
  check(e1.length === n0 + 1, `objects ${n0} → ${e1.length} (asked: ${asked.join(" › ")})`);
  const made = e1.at(-1);
  if (o.tag) check(o.tag.test(`${made.tag} ${made.d}`), `drawn as ${made.tag} ${made.d.slice(0, 60)}`);
  const m = (await d2(page)).msgs.filter((x) => /błąd|nie można|error/i.test(x));
  check(!m.length, `messages: ${m.join("; ")}`);
  await page.keyboard.press("Control+z");
  await sleep(500);
  check((await ents2()).length === n0, `Ctrl+Z: objects ${(await ents2()).length}, not ${n0}`);
  return `${a0.tool || name}: ${asked.join(" › ")} - ${o.how}; one ${made.tag} drawn; Ctrl+Z takes it back`;
}
const K = { keep: true };
await item(243, "2D › Start › Rysuj › Linia", () => d2tool("LINE", [[10, 10], [60, 10]], { how: "two points, Esc", tag: /^path M[^LAC]+L[^LAC]+$/ }), K);
await item(244, "2D › Start › Rysuj › Polilinia", () => d2tool("PLINE", [[10, 10], [60, 10], [60, 40]], { enter: true, how: "three points, Enter", tag: /^path/ }), K);
await item(245, "2D › Start › Rysuj › Okrąg", () => d2tool("CIRCLE", [[40, 30], [60, 30]], { how: "the centre, a point on it", tag: /^circle/ }), K);
await item(246, "2D › Start › Rysuj › Łuk", () => d2tool("ARC", [[10, 10], [35, 30], [60, 10]], { how: "three points on it", tag: /^path.*A/ }), K);
await item(247, "2D › Start › Rysuj › Prostokąt", () => d2tool("RECTANG", [[10, 10], [70, 45]], { how: "two corners", tag: /^path/ }), K);
await item(248, "2D › Start › Rysuj › Wielokąt", () => d2tool("POLYGON", [[40, 30], [60, 30]], { before: ["Enter"], how: "Enter (6 sides), the centre, a corner", tag: /^path/ }), K);
await item(249, "2D › Start › Rysuj › Elipsa", () => d2tool("ELLIPSE", [[40, 30], [70, 30], [40, 40]], { how: "the centre, an axis' end, the other's reach", tag: /^(ellipse|path)/ }), K);
await item(250, "2D › Start › Rysuj › Splajn", () => d2tool("SPLINE", [[10, 10], [30, 30], [50, 10], [70, 30]], { enter: true, how: "four points, Enter", tag: /^path/ }), K);

// ============================================================================ the report
const failed = t.finish(errors);
const { writeFileSync } = await import("node:fs");
writeFileSync(`test-shots/tools-05-results${ONLY.length ? "-part" : ""}.json`, JSON.stringify(results, null, 1));
await browser.close();
process.exit(failed ? 1 : 0);
