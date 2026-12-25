/**
 * Tool tests, batch 2 (TESTY-NARZEDZI.md, items 51-100): the rest of Create (laser layout, box joint, living hinge,
 * texture, infill, print orientation), Modify, Combine, Transform, Construct (planes, axes, point) and the first
 * freeform shapes. Done as in batch 1 (tools-01.real.mjs): real mouse and keyboard, the app's state only read.
 *
 *   node tests/browser/tools-02.real.mjs            (SG_ONLY=57,58 runs those items alone)
 */
import { open, start, suite, click, clickAt, sleep, check } from "./lib.mjs";
import { menu, st, shown, calm, back, typeValue, dialogOk, undoRedo, missed, englishShown, word } from "./toolkit.mjs";

const { browser, page, errors } = await open();
const t = suite("tools-02");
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

/** A tool with its own window (opened by tapping the part): the window shows, in Polish; its main button (if given)
 * makes a step, Undo/Redo; else its × closes it and nothing is left. */
async function winTool(path, taps, apply, key) {
  const n0 = (await st(page)).steps;
  // (What it keeps is not a step but a setting of the project - doc.infills, doc.textures: read to see it kept.)
  const kept = () => page.evaluate((k) => Object.keys(window.sg?.app?.store?.doc?.[k] ?? {}).length, key ?? "");
  await menu(page, ...path);
  await sleep(500);
  for (const p of taps) {
    await clickAt(page, ...p);
    await sleep(1500);
  }
  await sleep(1500);
  const s = await look("window");
  check(s.win.length > 10, `no window: ${JSON.stringify(s).slice(0, 200)}`);
  const what = s.win.slice(0, 90);
  if (apply) {
    await click(page, page.locator(".inspect-win:visible button", { hasText: apply }).first());
    await sleep(2500);
    const a = await st(page);
    const k1 = await kept();
    check(!a.errors.length && k1 === 1 && !(await shown(page)).win, `kept ${k1}, ${a.errors.join(";")}`);
    await page.keyboard.press("Control+z");
    await sleep(900);
    const k2 = await kept();
    await page.keyboard.press("Control+y");
    await sleep(1200);
    const k3 = await kept();
    check(k2 === 0 && k3 === 1, `undo ${k2}, redo ${k3}`);
    await page.keyboard.press("Control+z");
    await sleep(900);
    return `window "${what}…"; Zastosuj keeps it on the body (doc.${key}), Undo/Redo`;
  }
  await calm(page);
  const a = await st(page);
  check(a.steps === n0 && !(await shown(page)).win, `after ×: steps ${n0} → ${a.steps}`);
  return `window "${what}…"; × leaves nothing`;
}

/** A word of the tool's card that opens a choice (XY · XZ · YZ), and one of its options. */
async function pickOption(wordRe, option) {
  await click(page, page.locator("button.sn-word:visible", { hasText: wordRe }).first());
  await sleep(400);
  await click(page, page.locator("button:visible", { hasText: new RegExp(`^\\s*${option}\\s*$`) }).first());
  await sleep(1500);
}

/** Two boxes overlapping (the second 15 mm across): tapped one, then the other, Enter. */
async function twoBodies(path, expectBodies, o = {}) {
  await box({ "Środek: w poprzek": 15 });
  await fit();
  const n0 = (await st(page)).steps;
  await menu(page, ...path);
  await sleep(400);
  await clickAt(page, 540, 450);
  await sleep(900);
  // (Union waits for a body: a tap picks a face, "Whole body" on its tag makes it the body.)
  const whole = page.locator("button.sn-word:visible, .sn-word:visible", { hasText: /^\s*Cała bryła\s*$/ }).first();
  if ((await st(page)).tool === "select" && (await whole.count())) {
    await click(page, whole);
    await sleep(1200);
  }
  await clickAt(page, 1050, 620);
  await sleep(1300);
  const s1 = await look("two bodies");
  await page.keyboard.press("Enter");
  await sleep(2500);
  const a = await st(page);
  check(!a.errors.length && a.steps === n0 + 1 && a.bodies === expectBodies, `steps ${n0} → ${a.steps}, bodies ${a.bodies} ${a.errors.join(";")} (${s1.line.slice(0, 150)})`);
  const ur = await undoRedo(page, n0);
  check(ur.undone && ur.redone, JSON.stringify(ur));
  return `${s1.line.split("|")[0].trim()}: two overlapping boxes, ${expectBodies} bod${expectBodies === 1 ? "y" : "ies"} left; Undo/Redo`;
}

/** A tool that only opens here (it needs a part this test does not make): its card or window shows, in Polish; Esc leaves nothing. */
async function opens(path, taps = [], why = "") {
  await menu(page, ...path);
  await sleep(600);
  for (const p of taps) {
    await clickAt(page, ...p);
    await sleep(1200);
  }
  const s = await look("opened");
  check(s.subject || s.line || s.dialog, "nothing shows the tool is on");
  await escLeavesNothing(path, taps);
  return `opens (${(s.dialog || s.line || s.subject).replace(/\s+/g, " ").slice(0, 70)}…), Esc leaves nothing${why ? "; " + why : ""}`;
}

await box();
await fit();
BASE = (await st(page)).steps;

// ============================================================================ 51-56: the rest of Create
await item(51, "Utwórz › Laser / rozkrój", async () => opens(["Utwórz", "Laser / rozkrój"], [TOP], "its card (copies, sheet, gap); the file (DXF/SVG) not saved here"));
await item(52, "Utwórz › Połączenie na wczepy / jaskółczy ogon", async () => opens(["Utwórz", "Połączenie na wczepy / jaskółczy ogon"], [], "two plates meeting at a corner: to check deeper"));
await item(53, "Utwórz › Zawias giętki", async () => tapTool(["Utwórz", "Zawias giętki"], [TOP]));
// (26.12: the tool is "Struktura powierzchni" now - "Chropowatość" is the drawing's roughness mark, a name it shared.)
await item(54, "Utwórz › Struktura powierzchni", async () => winTool(["Utwórz", "Struktura powierzchni"], [TOP], /^\s*Zastosuj\s*$/, "textures"));
await item(55, "Utwórz › Wypełnienie (gyroid, plaster miodu)", async () => winTool(["Utwórz", "Wypełnienie (gyroid, plaster miodu)"], [TOP], /^\s*Zastosuj\s*$/, "infills"));
await item(56, "Utwórz › Orientacja druku (2. ułożenie, Obróć w ten sposób)", async () => {
  const n0 = (await st(page)).steps;
  await menu(page, "Utwórz", "Orientacja druku");
  await sleep(500);
  await clickAt(page, ...TOP);
  await sleep(2500);
  const s1 = await look("card");
  check(/POŁÓŻ/i.test(s1.line), `card: ${s1.line.slice(0, 160)}`);
  // (A box already lies on its face: the second way it can lie is picked, then turned so.)
  await click(page, page.locator("button.sn-word:visible, .sn-word:visible", { hasText: /Połóż/i }).first());
  await sleep(500);
  await click(page, page.locator("button:visible", { hasText: /^\s*2\.\s/ }).first());
  await sleep(800);
  await click(page, page.locator("button:visible", { hasText: /Obróć w ten sposób/ }).first());
  await sleep(2500);
  const a = await st(page);
  check(!a.errors.length && a.steps === n0 + 1, `steps ${n0} → ${a.steps} ${a.errors.join(";")} ${a.toasts.slice(-2).join(";")}`);
  const ur = await undoRedo(page, n0);
  check(ur.undone && ur.redone, JSON.stringify(ur));
  return `card (${s1.line.slice(0, 80)}…); the 2nd way picked, turned: a Move step, Undo/Redo`;
});

// ============================================================================ 57-70: Modify
await item(57, "Modyfikuj › Zaokrąglenie (krawędź, 3 mm)", async () => tapTool(["Modyfikuj", "Zaokrąglenie"], [EDGE], 3));
await item(58, "Modyfikuj › Fazowanie (krawędź, 2 mm)", async () => tapTool(["Modyfikuj", "Fazowanie"], [EDGE], 2));
// (Added with the comparison list, L41: a round switched to a bevel on the card, the edge picked kept.)
await item(2041, "Modyfikuj › Zaokrąglenie › na karcie Fazowanie – ta sama krawędź", async () => {
  const n0 = (await st(page)).steps;
  await menu(page, "Modyfikuj", "Zaokrąglenie");
  await sleep(450);
  await clickAt(page, ...EDGE);
  await sleep(1300);
  const edges0 = await page.evaluate(() => JSON.stringify(window.sg.app.tool?.feature?.edges?.map((e) => e.mid)));
  // (The choice opened on the card as a person does - KRAWĘDŹ, then Fazowanie in its list.)
  await click(page, page.locator("button.sn-word.capped:visible", { hasText: /KRAWĘDŹ/i }).first());
  await sleep(400);
  const w = page.locator("button.sn-word:visible", { hasText: /^\s*Fazowanie\s*$/ }).first();
  check(await w.count(), `no "Fazowanie" on the card: ${(await look("card")).line.slice(0, 200)}`);
  await click(page, w);
  await sleep(900);
  const now = await page.evaluate(() => ({ type: window.sg.app.tool?.feature?.type, edges: JSON.stringify(window.sg.app.tool?.feature?.edges?.map((e) => e.mid)) }));
  check(now.type === "chamfer" && now.edges === edges0, `after the switch: ${JSON.stringify(now)} (before: ${edges0})`);
  await typeValue(page, 2);
  if ((await st(page)).steps === n0) {
    await page.keyboard.press("Enter");
    await sleep(2200);
  }
  if ((await st(page)).tool !== "select") {
    await page.keyboard.press("Escape");
    await sleep(300);
  }
  const f = await page.evaluate(() => window.sg.app.store.doc.features.at(-1));
  const s = await st(page);
  check(!s.errors.length && f.type === "chamfer" && Math.abs(f.radius - 2) < 1e-9, `step ${JSON.stringify({ type: f.type, radius: f.radius })}, errors ${s.errors}`);
  const ur = await undoRedo(page, n0);
  check(ur.undone && ur.redone, JSON.stringify(ur));
  return "Zaokrąglenie on an edge, Fazowanie picked on the card: the same edge, now a bevel; 2 typed: a 2 mm chamfer step, Undo/Redo";
});
await item(59, "Modyfikuj › Skorupa (górna ściana, 2 mm)", async () => tapTool(["Modyfikuj", "Skorupa"], [TOP], 2));
await item(60, "Modyfikuj › Odsuń ścianę (górna, 3 mm)", async () => tapTool(["Modyfikuj", "Odsuń ścianę"], [TOP], 3));
await item(61, "Modyfikuj › Pochylenie (ściana przednia, 5°)", async () => tapTool(["Modyfikuj", "Pochylenie"], [FRONT], 5, { label: "Kąt", before: async () => { await click(page, page.locator("button.sn-word:visible", { hasText: /Płaszczyzna stała/i }).first()); await sleep(400); await clickAt(page, ...TOP); await sleep(1300); } }));
await item(62, "Modyfikuj › Pogrub (ściana górna, 2 mm)", async () => tapTool(["Modyfikuj", "Pogrub"], [TOP], 2, { label: "Grubość" }));
await item(63, "Modyfikuj › Odsuń krawędź (krawędź, 2 mm)", async () => tapTool(["Modyfikuj", "Odsuń krawędź"], [EDGE, () => click(page, 'button.sn-slot[data-key="p-slot-On face"]'), TOP], 2, { label: "Odległość" }));
await item(64, "Modyfikuj › Gwint (walec)", async () => {
  await back(page, 0);
  await menu(page, "Utwórz", "Bryły podstawowe", "Walec");
  await dialogOk(page);
  await fit();
  const r = await tapTool(["Modyfikuj", "Gwint"], [[800, 560]]);
  await back(page, 0);
  await box();
  await fit();
  return r;
});
await item(65, "Modyfikuj › Owiń i wytłocz", async () => opens(["Modyfikuj", "Owiń i wytłocz"], [], "a sketch wrapped onto a round face: to check deeper"));
await item(66, "Modyfikuj › Napraw › Wypełnienie", async () => opens(["Modyfikuj", "Napraw", "Wypełnienie"], [], "a hole of an open surface: to check deeper"));
await item(67, "Modyfikuj › Napraw › Wypełnij do płaszczyzny (pełna bryła: komunikat po polsku)", async () => opens(["Modyfikuj", "Napraw", "Wypełnij do płaszczyzny"], [TOP], "on an open surface: to check deeper"));
await item(68, "Modyfikuj › Napraw › Napraw bryłę", async () => {
  // (It works at the tap: the body checked and mended as a step, said in a message.)
  const n0 = (await st(page)).steps;
  await menu(page, "Modyfikuj", "Napraw", "Napraw bryłę");
  await sleep(500);
  await clickAt(page, ...TOP);
  await sleep(3000);
  const a = await st(page);
  await look("repaired");
  check(!a.errors.length && a.steps === n0 + 1, `steps ${n0} → ${a.steps} ${a.errors.join(";")}`);
  const ur = await undoRedo(page, n0);
  check(ur.undone && ur.redone, JSON.stringify(ur));
  return `a tap on the body: a Repair step (${a.toasts.slice(-1)[0] ?? ""}); Undo/Redo`;
});
await item(69, "Modyfikuj › Napraw › Siatka na bryłę", async () => opens(["Modyfikuj", "Napraw", "Siatka na bryłę"], [], "on a mesh: meshsolid/meshthread.real.mjs"));
await item(70, "Modyfikuj › Zastąp ścianę", async () => opens(["Modyfikuj", "Zastąp ścianę"], [TOP], "with a surface to put in its place: to check deeper"));

// ============================================================================ 71-74: Combine
await item(71, "Połącz › Suma (dwie bryły: dwuklik, Shift + dwuklik)", async () => {
  // (Union joins the bodies picked: each picked whole by a double-tap, the second with Shift held.)
  await box({ "Środek: w poprzek": 15 });
  await fit();
  const n0 = (await st(page)).steps;
  await calm(page);
  await page.mouse.dblclick(540, 450);
  await sleep(900);
  await page.keyboard.down("Shift");
  await page.mouse.dblclick(1050, 620);
  await page.keyboard.up("Shift");
  await sleep(900);
  const s1 = await look("picked");
  await menu(page, "Połącz", "Suma");
  await sleep(2500);
  const a = await st(page);
  check(!a.errors.length && a.steps === n0 + 1 && a.bodies === 1, `steps ${n0} → ${a.steps}, bodies ${a.bodies} ${a.errors.join(";")} (${s1.subject})`);
  const ur = await undoRedo(page, n0);
  check(ur.undone && ur.redone, JSON.stringify(ur));
  return `two bodies picked (${s1.subject}), Union: one body; Undo/Redo`;
});
await item(72, "Połącz › Odejmij", async () => twoBodies(["Połącz", "Odejmij"], 1));
await item(73, "Połącz › Część wspólna", async () => twoBodies(["Połącz", "Część wspólna"], 1));
await item(74, "Połącz › Podziel bryłę (płaszczyzną XZ)", async () => {
  const n0 = (await st(page)).steps;
  await menu(page, "Połącz", "Podziel bryłę");
  await clickAt(page, 900, 450);
  await sleep(900);
  await click(page, page.locator("button.sn-word:visible", { hasText: /XY · XZ · YZ/ }).first());
  await sleep(400);
  await click(page, page.locator("button:visible", { hasText: /^\s*XZ\s*$/ }).first());
  await sleep(1500);
  await page.keyboard.press("Enter");
  await sleep(2500);
  const a = await st(page);
  check(!a.errors.length && a.steps === n0 + 1 && a.bodies === 2, `steps ${n0} → ${a.steps}, bodies ${a.bodies} ${a.errors.join(";")}`);
  const ur = await undoRedo(page, n0);
  check(ur.undone && ur.redone, JSON.stringify(ur));
  return "split by XZ: two bodies; Undo/Redo";
});

// ============================================================================ 75-83: Transform
await item(75, "Przekształć › Przesuń › Przesuń/obróć (bryła, 10 mm)", async () => {
  // (Its window Move / Copy: Distance X typed, OK.)
  const n0 = (await st(page)).steps;
  await menu(page, "Przekształć", "Przesuń/obróć");
  await sleep(500);
  await clickAt(page, ...TOP);
  await sleep(1500);
  const s1 = await look("window");
  const row = page.locator("label, div", { hasText: /^\s*Odległość X/ }).last();
  await click(page, row.locator("input").first());
  await page.keyboard.press("Control+a");
  await page.keyboard.type("10", { delay: 20 });
  await click(page, page.locator("button:visible", { hasText: /^\s*OK\s*$/ }).last());
  await sleep(2500);
  const a = await st(page);
  check(!a.errors.length && a.steps === n0 + 1, `steps ${n0} → ${a.steps} ${a.errors.join(";")} (${s1.line.slice(0, 100)})`);
  const ur = await undoRedo(page, n0);
  check(ur.undone && ur.redone, JSON.stringify(ur));
  return "the body tapped, Move / Copy window: Distance X 10, OK: a Move step; Undo/Redo";
});
await item(76, "Przekształć › Przesuń › Przesuń o wektor", async () => tapTool(["Przekształć", "Przesuń o wektor"], [TOP, EDGE, UPRIGHT]));
await item(77, "Przekształć › Przesuń › Obróć wokół osi", async () => tapTool(["Przekształć", "Obróć wokół osi"], [TOP, EDGE], 30, { label: "Kąt" }));
await item(78, "Przekształć › Skaluj (×2)", async () => tapTool(["Przekształć", "Skaluj"], [TOP], 2, { label: "Współczynnik" }));
await item(79, "Przekształć › Skaluj krawędź", async () => tapTool(["Przekształć", "Skaluj krawędź"], [EDGE], 30, { label: "Długość" }));
await item(80, "Przekształć › Lustro", async () => tapTool(["Przekształć", "Lustro"], [TOP], undefined, { before: () => pickOption(/XY · XZ · YZ/, "YZ") }));
await item(81, "Przekształć › Szyk › Liniowy", async () => tapTool(["Przekształć", "Szyk", "Liniowy"], [TOP], undefined, { before: () => pickOption(/X · Y · Z/, "X") }));
await item(82, "Przekształć › Szyk › Kołowy", async () => tapTool(["Przekształć", "Szyk", "Kołowy"], [TOP], undefined, { before: () => pickOption(/X · Y · Z/, "Z") }));
await item(83, "Przekształć › Szyk › Z listy (CSV)", async () => opens(["Przekształć", "Szyk", "Z listy (CSV)"], [TOP], "a CSV of positions: to check deeper"));

// ============================================================================ 84-96: Construct
await item(84, "Konstrukcja › Płaszczyzna › Płaszczyzna odsunięta (górna, 10 mm)", async () => tapTool(["Konstrukcja", "Płaszczyzna", "Odsunięcie"], [TOP], 10));
await item(85, "Konstrukcja › Płaszczyzna › Płaszczyzna środkowa", async () => tapTool(["Konstrukcja", "Płaszczyzna", "Płaszczyzna środkowa"], [FRONT, UPRIGHT]));
await item(86, "Konstrukcja › Płaszczyzna › Przez 3 punkty", async () => tapTool(["Konstrukcja", "Płaszczyzna", "3 punkty"], [EDGE, BACKEDGE, UPRIGHT]));
await item(87, "Konstrukcja › Płaszczyzna › Na krzywej w punkcie", async () => tapTool(["Konstrukcja", "Płaszczyzna", "Na krzywej"], [EDGE]));
await item(88, "Konstrukcja › Płaszczyzna › Prostopadła do krawędzi w punkcie", async () => tapTool(["Konstrukcja", "Płaszczyzna", "Prostopadłe"], [EDGE]));
await item(89, "Konstrukcja › Płaszczyzna › Przez krawędź pod kątem", async () => tapTool(["Konstrukcja", "Płaszczyzna", "Pod kątem"], [EDGE, TOP], 30, { label: "Kąt" }));
await item(90, "Konstrukcja › Płaszczyzna › Równoległa do ściany w punkcie", async () => tapTool(["Konstrukcja", "Płaszczyzna", "Równoległe"], [TOP, EDGE]));
await item(91, "Konstrukcja › Oś › Prostopadła do ściany", async () => tapTool(["Konstrukcja", "Oś", "Ściana"], [TOP]));
await item(92, "Konstrukcja › Oś › Wzdłuż krawędzi", async () => tapTool(["Konstrukcja", "Oś", "Krawędź"], [EDGE]));
await item(93, "Konstrukcja › Oś › Walec / stożek", async () => {
  await back(page, 0);
  await menu(page, "Utwórz", "Bryły podstawowe", "Walec");
  await dialogOk(page);
  await fit();
  const r = await tapTool(["Konstrukcja", "Oś", "Walec / stożek"], [[800, 560]]);
  await back(page, 0);
  await box();
  await fit();
  return r;
});
await item(94, "Konstrukcja › Oś › Od punktu do punktu", async () => tapTool(["Konstrukcja", "Oś", "Od punktu do punktu"], [EDGE, UPRIGHT]));
await item(95, "Konstrukcja › Oś › Przecięcie 2 płaszczyzn", async () => tapTool(["Konstrukcja", "Oś", "2 płaszczyzny"], [TOP, FRONT]));
// (Punkt became a list of its kinds - Wzdłuż, Środek, 3 płaszczyzny…; the plain point is its first.)
await item(96, "Konstrukcja › Punkt", async () => tapTool(["Konstrukcja", "Punkt", "Punkt"], [TOP]));

// ============================================================================ 97-100: freeform shapes
for (const [i, name] of ["Prostopadłościan", "Kula", "Walec", "Torus"].entries()) {
  await item(97 + i, `Swobodna forma › ${name}`, async () => generator(["Swobodna forma", name]));
}

const failed = t.finish(errors);
const { writeFileSync } = await import("node:fs");
writeFileSync("test-shots/tools-02-results.json", JSON.stringify(results, null, 1));
await browser.close();
process.exit(failed ? 1 : 0);
