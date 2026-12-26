/**
 * Tool tests, batch 1 (TESTY-NARZEDZI.md, items 1-50): Sketch and the Create menu - extrude, revolve, sweep, pipe,
 * loft, hole, thread, the twelve primitives, press-pull, combine, split, shell, fillet, chamfer, the enclosure tools,
 * sheet metal, frames, the standard parts, fits, the mechanical generators and the production tools.
 *
 * Each tool as a person uses it: opened from the bottom line's menus by real clicks (and by its key where it has one),
 * used on a simple part, a value typed into its box with Enter, Esc leaving nothing behind, Undo and Redo of what it
 * made, no errors on the page, no English on the screen. Real mouse and keyboard only; the app's state is only read.
 *
 *   node tests/browser/tools-01.real.mjs            (SG_ONLY=3,7 runs those items alone)
 */
import { open, start, suite, click, clickAt, sleep, check } from "./lib.mjs";
import { menu, st, shown, calm, back, typeValue, dialogOk, undoRedo, missed, englishShown, word } from "./toolkit.mjs";

const { browser, page, errors } = await open();
const t = suite("tools-01");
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
  // (The part made anew after the Undo, seconds on a busy machine: fitted before, the view was of the part undone.)
  await page.waitForFunction(() => !window.sg.app.regenerating, null, { timeout: 60000 });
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
  for (const p of taps) {
    await clickAt(page, ...p);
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
  } else {
    await page.keyboard.press("Enter");
    await sleep(2200);
  }
  const s = await st(page);
  check(!s.errors.length, `errors: ${s.errors.join("; ")} (card: ${s1.line.slice(0, 160)}; hint: ${s1.hint})`);
  check(s.steps === n0 + 1, `steps ${n0} → ${s.steps} (card: ${s1.line.slice(0, 160)})`);
  const ur = await undoRedo(page, n0);
  check(ur.undone && ur.redone, `undo/redo: ${JSON.stringify(ur)}`);
  return `${s1.line.split("|")[0].trim()}: a step made, Undo/Redo work`;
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
  const s = await st(page);
  check(!s.errors.length && s.steps === n0 + 1, `steps ${n0} → ${s.steps}, errors ${s.errors.join("; ")}`);
  const ur = await undoRedo(page, n0);
  check(ur.undone && ur.redone, `undo/redo: ${JSON.stringify(ur)}`);
  await escLeavesNothing(path);
  return `${s1.line.split("|")[0].trim()}: made with Enter, Undo/Redo, Esc leaves nothing`;
}

// ============================================================================ 1: Sketch (no box yet)
await item(1, "Szkic (S): prostokąt na XY, Zakończ szkic", async () => {
  const n0 = (await st(page)).steps;
  await page.mouse.move(800, 500);
  await page.keyboard.press("s");
  await sleep(600);
  let s = await look("S");
  // (S opens the wheel of shortcuts at the mouse in this fork; Sketch from it, or from the bottom line.)
  if (!/XY/.test(s.line)) {
    await page.keyboard.press("Escape");
    await sleep(300);
    await click(page, word(page, "Szkic"));
    await sleep(500);
  }
  await click(page, page.locator("button.sn-verb", { hasText: /^XY$/ }).first());
  await sleep(1500);
  await page.keyboard.press("r");
  await sleep(400);
  await clickAt(page, 800, 500);
  await clickAt(page, 900, 560);
  await sleep(500);
  await page.keyboard.press("Escape");
  await sleep(300);
  s = await look("drawn");
  // (Esc after the rectangle may close the sketch already; else Finish sketch.)
  const fin = page.locator("button.sn-exit:visible, button.sn-verb:visible, button.sn-word:visible", { hasText: /Zakończ szkic|Wyjdź/ }).first();
  if (await fin.count()) await click(page, fin);
  await sleep(1500);
  const a = await st(page);
  check(a.steps === n0 + 1 && !a.errors.length, `steps ${n0} → ${a.steps} ${a.errors.join(";")}`);
  const ur = await undoRedo(page, n0);
  check(ur.undone && ur.redone, `undo/redo ${JSON.stringify(ur)}`);
  return "S, XY, R (rectangle) two clicks, Finish sketch: a sketch step; Undo/Redo";
});

// The box.
await box();
await fit();
BASE = (await st(page)).steps;

// ============================================================================ 2-8
await item(2, "Utwórz › Wyciągnij (ściana bryły, 5 mm)", async () => {
  const r = await tapTool(["Utwórz", "Wyciągnij"], [TOP], 5);
  await escLeavesNothing(["Utwórz", "Wyciągnij"], [TOP]);
  return r;
});
await item(3, "Utwórz › Obrót (ściana wokół krawędzi)", async () => tapTool(["Utwórz", "Obrót"], [FRONT, UPRIGHT], 90));
await item(4, "Utwórz › Przeciągnięcie (ściana wzdłuż krawędzi)", async () => tapTool(["Utwórz", "Przeciągnięcie"], [FRONT, BACKEDGE]));
await item(5, "Utwórz › Rura (wzdłuż krawędzi, Ø 4)", async () => tapTool(["Utwórz", "Rura"], [EDGE], 4, { label: "Średnica" }));
await item(6, "Utwórz › Przejście (dwie ściany: ostrzeżenie po polsku, Esc)", async () => {
  await menu(page, "Utwórz", "Przejście");
  await clickAt(page, ...TOP);
  await sleep(1000);
  await clickAt(page, ...FRONT);
  await sleep(1500);
  const s = await look("two faces");
  check(/⚠/.test(s.hint), `no warning: ${s.hint}`);
  await escLeavesNothing(["Utwórz", "Przejście"], [TOP]);
  return `two square faces: "${s.hint.slice(0, 70)}…"; the real loft between sketches: to check deeper`;
});
await item(7, "Utwórz › Otwór (ściana górna, Enter)", async () => tapTool(["Utwórz", "Otwór"], [TOP]));
await item(8, "Utwórz › Gwint (walec 10 mm)", async () => {
  await back(page, 0);
  await menu(page, "Utwórz", "Bryły podstawowe", "Walec");
  await dialogOk(page);
  await fit();
  const r = await tapTool(["Utwórz", "Gwint"], [[800, 560]]);
  return r;
});
// (Item 8 took the box away: put back.)
if (!ONLY.length || ONLY.some((n) => n > 8)) {
  await back(page, 0);
  await box();
  await fit();
  BASE = (await st(page)).steps;
}

// ============================================================================ 9-20: the primitives
const PRIMS = ["Prostopadłościan", "Walec", "Stożek", "Kula", "Torus", "Zwój", "Tuleja", "Graniastosłup", "Ostrosłup", "Klin", "Kapsuła", "Elipsoida"];
for (const [i, name] of PRIMS.entries()) {
  await item(9 + i, `Utwórz › Bryły podstawowe › ${name}`, async () => {
    const n0 = (await st(page)).steps;
    await menu(page, "Utwórz", "Bryły podstawowe", name);
    await sleep(500);
    const s = await look("dialog");
    check(s.dialog.length > 5, "no window");
    // (A value typed: the first size box, 12.)
    const box1 = page.locator(".dialog input:visible").nth(3);
    // (A tube's sizes depend on one another: its own are kept.)
    if (name !== "Tuleja" && (await box1.count())) {
      await click(page, box1);
      await page.keyboard.press("Control+a");
      await page.keyboard.type("12");
    }
    await page.keyboard.press("Enter");
    await sleep(2500);
    const a = await st(page);
    check(!a.errors.length && a.steps > n0 && a.bodies >= 2, `steps ${n0} → ${a.steps}, bodies ${a.bodies}, ${a.errors.join(";")}`);
    const made = a.steps - n0;
    // (Its sketch and its body are one step of Undo.)
    await page.keyboard.press("Control+z");
    await sleep(800);
    const u = await st(page);
    await page.keyboard.press("Control+y");
    await sleep(1200);
    const r = await st(page);
    check(u.steps === n0 && r.steps === n0 + made, `undo ${u.steps}, redo ${r.steps}`);
    await back(page, n0);
    // Cancel leaves nothing.
    await menu(page, "Utwórz", "Bryły podstawowe", name);
    await sleep(400);
    await click(page, page.locator(".dialog button:visible", { hasText: /^\s*Anuluj\s*$/ }).first());
    await sleep(500);
    check((await st(page)).steps === n0, "Cancel left a step");
    return `window (${s.dialog.split(" ").slice(0, 3).join(" ")}…), a size typed, Enter: ${made} step(s); Undo/Redo; Cancel leaves nothing`;
  });
}

// ============================================================================ 21-31
await item(21, "Utwórz › Pchnij/ciągnij (ściana, 3 mm)", async () => tapTool(["Utwórz", "Pchnij/ciągnij"], [TOP], 3));
await item(22, "Utwórz › Połącz (dwie bryły)", async () => {
  await box({ "Środek: w poprzek": 15 });
  await fit();
  const n0 = (await st(page)).steps;
  await menu(page, "Utwórz", "Połącz");
  await sleep(400);
  await clickAt(page, 540, 450);
  await sleep(900);
  await clickAt(page, 1050, 620);
  await sleep(1300);
  const s1 = await look("two bodies");
  await page.keyboard.press("Enter");
  await sleep(2500);
  const a = await st(page);
  check(!a.errors.length && a.steps === n0 + 1 && a.bodies === 1, `steps ${n0} → ${a.steps}, bodies ${a.bodies} ${a.errors.join(";")} (${s1.line.slice(0, 150)})`);
  const ur = await undoRedo(page, n0);
  check(ur.undone && ur.redone, JSON.stringify(ur));
  return "two overlapping boxes joined into one body; Undo/Redo";
});
await item(23, "Utwórz › Podziel bryłę (płaszczyzną XZ)", async () => {
  const n0 = (await st(page)).steps;
  await menu(page, "Utwórz", "Podziel bryłę");
  await clickAt(page, 900, 450);
  await sleep(900);
  await click(page, page.locator("button.sn-word:visible", { hasText: /XY · XZ · YZ/ }).first());
  await sleep(400);
  await click(page, page.locator("button:visible", { hasText: /^\s*XZ\s*$/ }).first());
  await sleep(1500);
  const s1 = await look("plane");
  await page.keyboard.press("Enter");
  await sleep(2500);
  const a = await st(page);
  check(!a.errors.length && a.steps === n0 + 1 && a.bodies === 2, `steps ${n0} → ${a.steps}, bodies ${a.bodies} ${a.errors.join(";")} (${s1.line.slice(0, 150)})`);
  const ur = await undoRedo(page, n0);
  check(ur.undone && ur.redone, JSON.stringify(ur));
  return "the box split by XZ: two bodies; Undo/Redo";
});
await item(24, "Utwórz › Podziel powierzchnię (bez kształtu: narzędzie czeka)", async () => {
  await menu(page, "Utwórz", "Podziel powierzchnię");
  await sleep(500);
  const s = await look("opened");
  check(/Podziel powierzchnię/.test(s.subject + s.line), `not on: ${s.subject}`);
  await escLeavesNothing(["Utwórz", "Podziel powierzchnię"]);
  return "opens and asks for a sketch's shape or edges; with a sketch on the face: to check deeper";
});
await item(25, "Utwórz › Skorupa (górna ściana otwarta, 2 mm)", async () => tapTool(["Utwórz", "Skorupa"], [TOP], 2));
await item(26, "Utwórz › Zaokrąglenie (krawędź, 3 mm)", async () => tapTool(["Utwórz", "Zaokrąglenie"], [EDGE], 3));
await item(27, "Utwórz › Fazowanie (krawędź, 2 mm)", async () => tapTool(["Utwórz", "Fazowanie"], [EDGE], 2));
await item(28, "Utwórz › Wręg (na pełnej bryle: ostrzeżenie po polsku; na obrzeżu skorupy)", async () => {
  await menu(page, "Utwórz", "Wręg");
  await clickAt(page, ...TOP);
  await sleep(1500);
  const s = await look("solid");
  check(/⚠/.test(s.hint), `no warning: ${s.hint}`);
  await calm(page);
  return `solid box: "${s.hint.slice(2, 60)}…"; on a shelled box's rim: to check deeper (the rim is a thin face)`;
});
await item(29, "Utwórz › Słupek (ściana górna)", async () => tapTool(["Utwórz", "Słupek"], [TOP]));
await item(30, "Utwórz › Zatrzask (ściana górna)", async () => tapTool(["Utwórz", "Zatrzask"], [TOP]));
await item(31, "Utwórz › Żebro (linie: krawędź bryły)", async () => {
  await menu(page, "Utwórz", "Żebro");
  await sleep(500);
  const s = await look("opened");
  check(/Żebro/.test(s.line), `no card: ${s.line}`);
  await escLeavesNothing(["Utwórz", "Żebro"]);
  return "opens with its card (lines, thickness, height); ribs inside a shelled box: to check deeper";
});

// ============================================================================ 32-36: sheet metal, frames
await item(32, "Utwórz › Kołnierz (krawędź płyty 1 mm)", async () => {
  await back(page, 0);
  await box({ Wysokość: 1, "Szerokość (X)": 40, "Głębokość (Y)": 30 });
  await fit();
  return tapTool(["Utwórz", "Kołnierz"], [[728, 608]]);
});
await item(33, "Utwórz › Zawinięcie (krawędź płyty)", async () => tapTool(["Utwórz", "Zawinięcie"], [[728, 608]]));
await item(34, "Utwórz › Rozwinięcie (płyta z kołnierzem)", async () => {
  const n0 = (await st(page)).steps;
  await menu(page, "Utwórz", "Kołnierz");
  await clickAt(page, 728, 608);
  await sleep(1000);
  await page.keyboard.press("Enter");
  await sleep(2500);
  check((await st(page)).steps === n0 + 1, "the flange for it was not made");
  await fit();
  // (Its window: the flat with its size and bends, Save DXF (a file: not here), To Sketch (a step).)
  const n1 = (await st(page)).steps;
  await menu(page, "Utwórz", "Rozwinięcie");
  await sleep(450);
  await clickAt(page, 800, 520);
  await sleep(2500);
  const d = await look("flat window");
  check(/Zapisz DXF/.test(d.dialog) && /Do szkicu/.test(d.dialog), `no flat window: ${d.dialog.slice(0, 120)} | ${d.line.slice(0, 120)}`);
  const info = d.dialog.replace(/\s+/g, " ").slice(0, 90);
  await click(page, page.locator(".dialog button:visible", { hasText: /Do szkicu/ }).first());
  await sleep(1500);
  const s = await st(page);
  check(!s.errors.length && s.steps === n1 + 1, `steps ${n1} → ${s.steps} ${s.errors.join(";")}`);
  const ur = await undoRedo(page, n1);
  check(ur.undone && ur.redone, JSON.stringify(ur));
  return `window: "${info}…"; To Sketch makes a sketch, Undo/Redo; Save DXF not pressed here (a file)`;
});
await item(35, "Utwórz › Ramka (linia szkicu)", async () => {
  await back(page, 0);
  await click(page, word(page, "Szkic"));
  await sleep(500);
  await click(page, page.locator("button.sn-verb", { hasText: /^XY$/ }).first());
  await sleep(1500);
  await page.keyboard.press("l");
  await sleep(300);
  await clickAt(page, 600, 600);
  await clickAt(page, 1000, 600);
  await page.keyboard.press("Escape");
  await sleep(300);
  await page.keyboard.press("Escape");
  await sleep(300);
  const fin = page.locator("button.sn-exit:visible, button.sn-verb:visible, button.sn-word:visible", { hasText: /Zakończ szkic|Wyjdź/ }).first();
  if (await fin.count()) await click(page, fin);
  await sleep(1500);
  // (Out of the sketch the view comes back a little lower, by how much depends on what came before: the line is
  // tapped down the screen till the frame's preview shows, as a person moves to it.)
  const n0 = (await st(page)).steps;
  await menu(page, "Utwórz", "Ramka");
  await sleep(450);
  let hitY = 0;
  for (const y of [595, 600, 606, 612, 617, 624, 590]) {
    await clickAt(page, 800, y);
    await sleep(900);
    if ((await st(page)).bodies >= 1) { hitY = y; break; }
  }
  check(hitY > 0, "the line could not be tapped for the frame");
  await page.keyboard.press("Enter");
  await sleep(2500);
  const a = await st(page);
  check(!a.errors.length && a.steps === n0 + 1 && a.bodies >= 1, `steps ${n0} → ${a.steps}, bodies ${a.bodies} ${a.errors.join(";")}`);
  const ur = await undoRedo(page, n0, true); // (kept for the Cut List next)
  check(ur.undone && ur.redone, JSON.stringify(ur));
  return `Ramka 01: a frame body along the line (tapped at y ${hitY}), Enter; Undo/Redo`;
});
await item(36, "Utwórz › Lista cięcia (po ramce)", async () => {
  // (The frame item 35 made, kept after its Redo: the list is of it.)
  await calm(page);
  const b = await st(page);
  check(b.bodies >= 1, `no frame body to list (bodies ${b.bodies})`);
  await menu(page, "Utwórz", "Lista cięcia");
  await sleep(1200);
  const s = await look("list");
  check(s.dialog.length > 10 || s.panel.length > 10, `no list shown: ${JSON.stringify(s).slice(0, 200)}`);
  return `the list: ${(s.dialog || s.panel).slice(0, 100)}`;
});

// The box again for the rest.
if (!ONLY.length || ONLY.some((n) => n > 36)) {
  await back(page, 0);
  await box();
  await fit();
  BASE = (await st(page)).steps;
}

// ============================================================================ 37-46
await item(37, "Utwórz › Część znormalizowana (na ścianie górnej)", async () => tapTool(["Utwórz", "Część znormalizowana"], [TOP]));
await item(38, "Utwórz › Śruba i nakrętka (na ścianie górnej)", async () => tapTool(["Utwórz", "Śruba i nakrętka"], [TOP]));
await item(39, "Utwórz › Pasowania (ISO 286): 25 H7/g6", async () => {
  await menu(page, "Utwórz", "Pasowania (ISO 286)");
  await sleep(600);
  const s = await look("fits");
  check(!/running|sliding|locational/i.test(s.dialog), `English uses: ${s.dialog.slice(0, 200)}`);
  await dialogOk(page, /^\s*OK/);
  const r = await look("result");
  check(r.dialog.length > 10, "no result shown");
  return `note in Polish; result: ${r.dialog.slice(0, 90)}`;
});
await item(40, "Utwórz › Koło zębate", async () => generator(["Utwórz", "Koło zębate"]));
await item(41, "Utwórz › Kształtka rurowa", async () => generator(["Utwórz", "Kształtka rurowa"]));
await item(42, "Utwórz › Sprężyna", async () => generator(["Utwórz", "Sprężyna"]));
await item(43, "Utwórz › Koło łańcuchowe i łańcuch", async () => generator(["Utwórz", "Koło łańcuchowe i łańcuch"]));
await item(44, "Utwórz › Koła pasowe i pasek", async () => generator(["Utwórz", "Koła pasowe i pasek"]));
await item(45, "Utwórz › Radełkowanie", async () => generator(["Utwórz", "Radełkowanie"]));
await item(46, "Utwórz › Zawias drukowany w całości", async () => generator(["Utwórz", "Zawias drukowany w całości"]));

// ============================================================================ 47-50
await item(47, "Utwórz › Podpory do druku (kostka: nic nie wisi - komunikat po polsku)", async () => {
  await menu(page, "Utwórz", "Podpory do druku");
  await clickAt(page, ...TOP);
  await sleep(2000);
  const s = await look("box");
  const e = (await st(page)).errors.join(";");
  check(/Nic na niej nie wisi/.test(s.hint) || /overhangs/.test(e), `warning: ${s.hint} / ${e}`);
  await escLeavesNothing(["Utwórz", "Podpory do druku"], [TOP]);
  return "a box needs none: said in Polish; Esc leaves nothing; supports under an overhang: to check deeper";
});
await item(48, "Utwórz › Forma", async () => tapTool(["Utwórz", "Forma"], [TOP]));
await item(49, "Utwórz › Podział do druku", async () => tapTool(["Utwórz", "Podział do druku"], [TOP]));
await item(50, "Utwórz › Frezowanie 2.5D (karta; bez zapisu G-code)", async () => {
  await menu(page, "Utwórz", "Frezowanie 2.5D");
  await clickAt(page, ...TOP);
  await sleep(1500);
  const s = await look("card");
  check(/NARZĘDZIA|narzędzia/i.test(s.line), `card: ${s.line.slice(0, 120)}`);
  await escLeavesNothing(["Utwórz", "Frezowanie 2.5D"], [TOP]);
  return "its card (tool Ø, steps, feeds, spindle) in Polish; Esc leaves nothing; the G-code file not saved here";
});

const failed = t.finish(errors);
const { writeFileSync } = await import("node:fs");
writeFileSync("test-shots/tools-01-results.json", JSON.stringify(results, null, 1));
await browser.close();
process.exit(failed ? 1 : 0);
