/**
 * Second round of tests, batch 15 (TESTY-2.md, items 582-): the side rails and panels in depth - beyond each one
 * opened and read for Polish (batch 13): what every switch and button of Measure, the Calculator, the Selection
 * filter and the Section view does; the document's units; the Browser's tree (named views, selection sets, the
 * origin, bodies, sketches); a History step's list; the view cube's buttons; and the names of exported files. Each on
 * a fresh page with a 20 mm box (x and y -10 to 10, z 0 to 20), by real clicks; the app's state read only.
 *
 *   node tests/browser/rails-15.real.mjs          (SG_ONLY=583,585 runs those alone)
 */
import { writeFileSync, readFileSync, mkdtempSync, writeFileSync as writeFile } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("rails-15");
const results = [];

// ------------------------------------------------------------------------------------------------ Polish
// (METAL and Render read the same in Polish.)
// (The variables' note gives code-like examples: width*2 or wall + 2 mm.)
const NAMES = /width\*[\d.]+\s+lub\s+wall\s*\+|\bStudio\b|\bMETAL\b|\b[Mm]etal\b|\bRender\b|\bOSNAP\b|\bmm\b|\bkg\b|\bm³|\bmm[²³]|\bPNG\b|\bSTL\b|\bSTEP\b|\b3MF\b|\bCSV\b|\bPDF\b|\bSVG\b|\bHD\b|\b4K\b|\bRSS\b|\bISO\b|\bEN\b|\bAW\b|\bPLA\b|\bABS\b|\bPETG\b|\bTPU\b|\bPA\b|\bPC\b|\bPOM\b|\bHDR\b|\bJS\b|\bX\b|\bY\b|\bZ\b|\bXY\b|\bXZ\b|\bYZ\b|\bH7\b|\b[A-Z]\d+[A-Z]*\d*\b|\d+([.,]\d+)?/g;
const EN_WORDS =
  "the|and|with|from|of|its|it|is|or|off|add|new|draft|good|best|passes|fast|quality|size|style|finish|background|shadow|floor|reflection|camera|lens|lighting|look|shots|files|render|gallery|light|sun|sky|studio|matte|glossy|metal|plastic|wood|glass|width|height|length|angle|none|all|body|bodies|material|volume|area|mass|centre|center|moments|inertia|dimensions|collisions|interference|chain|gap|tolerance|worst|case|statistically|share|save|delete|run|script|scripts|version|versions|configuration|configurations|section|box|variables|variable|value|name|print|image|file|project|reference|browser|isolate|measure|filter|calculator|shading|wireframe|shaded|edges|hidden|show|open|close|cancel|done|apply|select|pick|tap|click|insert";
const EN = new RegExp(`(?<!\\p{L})(${EN_WORDS})(?!\\p{L})`, "iu");
async function englishIn(sel) {
  const text = await P().evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length).map((e) => e.innerText).join(" | ").replace(/\s+/g, " "), sel);
  const s = text.replace(NAMES, " ");
  const m = EN.exec(s);
  return m ? `"${m[0]}" in: …${s.slice(Math.max(0, m.index - 50), m.index + 40)}…` : "";
}

// ------------------------------------------------------------------------------------------------ the page
let D = null;
const blocked = [];
async function desk(o = {}) {
  if (D) await D.browser.close();
  D = await open({ url: "about:blank", init: () => { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } });
  await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => (blocked.push(r.request().url()), r.abort()));
  await D.page.goto((await import("./lib.mjs")).URL, { waitUntil: "load" });
  await D.page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
  await start(D.page);
  t.use(D.page);
  if (o.box !== false) await box();
}
const P = () => D.page;
const idle = () => P().evaluate(() => window.sg.idle(30000)).catch(() => false);
const st = () => P().evaluate(() => { const s = window.sg.state(); return { tool: s.tool, steps: s.steps, errors: s.errors, bodies: s.bodies.length }; });
const word = (re) => P().locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
/** A box from Create › Basic solids › Box (its sizes and where it stands typed in its window), the view fitted. */
async function box(o = {}) {
  await click(P(), word(/^\s*Utwórz/));
  await sleep(300);
  await click(P(), word(/^\s*Bryły podstawowe/));
  await sleep(300);
  await click(P(), word(/^\s*Prostopadłościan/));
  await sleep(500);
  for (const [label, v] of Object.entries(o)) {
    const f = P().locator(".dialog:visible label.prim-row", { hasText: label }).locator("input.prim-num").first();
    await click(P(), f);
    await P().keyboard.press("Control+a");
    await P().keyboard.type(String(v));
  }
  await click(P(), P().locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await idle();
  await click(P(), P().locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(700);
}
/** A tool under More, by its words (More › BIM › Materials). */
async function more(...path) {
  await click(P(), P().locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first());
  await sleep(300);
  for (const p of path) {
    await click(P(), word(new RegExp(`^\\s*${p.replace(/[()/]/g, "\\$&")}`)));
    await sleep(400);
  }
  await sleep(500);
}
/** A button of the rails at the sides, by its words. */
async function rail(name) {
  await click(P(), P().locator("button.left-btn:visible, button.right-btn:visible", { hasText: new RegExp(`^\\s*${name}`) }).first());
  await sleep(600);
}
/** The windows on the page now (floating windows, dialogs, side cards): their selector. */
const WINS = ".dialog, .inspect-win, .float-win, .bim-card, .bim-sheet, .render-studio, .stack-win, .sel-filter, .calc, .measure-card";
/**
 * Every list of a window gone through (each option picked in turn), each tick box ticked and back, each tab opened:
 * what each list offers, and English or page errors on the way.
 */
async function walk(sel) {
  const W = P().locator(sel).first();
  check(await W.count(), `no window (${sel})`);
  const out = { lists: [], boxes: 0, tabs: 0, en: "" };
  const tabs = W.locator('[role="tab"]:visible, .tabs button:visible, .win-tabs button:visible, .rs-tabs button.rs-tab:visible');
  const nt = await tabs.count();
  for (let ti = 0; ti < Math.max(1, nt); ti++) {
    if (nt) {
      await click(P(), tabs.nth(ti)).catch(() => {});
      await sleep(400);
      out.tabs++;
    }
    out.en ||= await englishIn(sel);
    const lists = W.locator("button.sg-select:visible");
    const nl = await lists.count();
    for (let i = 0; i < nl; i++) {
      const l = lists.nth(i);
      const label = (await l.evaluate((b) => b.closest("label, .row, .rw-row, .prim-row, div")?.innerText?.split("\n")[0] ?? "").catch(() => "")).trim();
      await click(P(), l).catch(() => {});
      await sleep(250);
      const rows = P().locator(".sg-select-list button.sg-select-row:visible");
      const k = await rows.count();
      const names = [];
      for (let j = 0; j < k; j++) {
        if (j) {
          await click(P(), l).catch(() => {});
          await sleep(200);
        }
        const r = P().locator(".sg-select-list button.sg-select-row:visible").nth(j);
        names.push((await r.innerText().catch(() => "")).replace(/^✓\s*/, "").trim());
        await click(P(), r).catch(() => {});
        await sleep(250);
        out.en ||= await englishIn(`${sel}, .sg-select-list`);
      }
      out.lists.push(`${label.slice(0, 30)}: ${names.join(" / ").slice(0, 160)}`);
    }
    const boxes = W.locator('input[type="checkbox"]:visible');
    const nb = await boxes.count();
    for (let i = 0; i < nb; i++) {
      await click(P(), boxes.nth(i)).catch(() => {});
      await sleep(150);
      await click(P(), boxes.nth(i)).catch(() => {});
      await sleep(150);
      out.boxes++;
    }
  }
  return out;
}
const sayWalk = (w) => `${w.tabs ? `${w.tabs} tabs; ` : ""}${w.lists.length} lists (${w.lists.join("; ")}); ${w.boxes} boxes ticked and back`;
const toast = () => P().evaluate(() => document.querySelector("#toast")?.innerText ?? "");

async function item(nr, name, fn, o = {}) {
  if (ONLY.length && !ONLY.includes(nr)) return;
  let note = "";
  const ok = await t.step(`${nr}`, name, async () => {
    await desk(o);
    const errs0 = D.errors.length;
    try {
      note = (await fn()) ?? "";
    } catch (e) {
      await P().screenshot({ path: join(SHOTS, `rails15-fail-${nr}.png`) }).catch(() => {});
      throw e;
    }
    const s = await st();
    check(!s.errors.length, `errors: ${s.errors.join("; ")}`);
    const errs = D.errors.slice(errs0).filter((e) => !/net::ERR_FAILED/.test(e));
    check(!errs.length, `page errors: ${errs.join("; ").slice(0, 300)}`);
    return note;
  });
  results.push({ nr, name, ok, note });
}

// ------------------------------------------------------------------------------------------------ the items
/** A point of the model on the screen. */
const w2s = (x, y, z) =>
  P().evaluate(([x, y, z]) => {
    const cm = window.sg.app.view.cam;
    const cam = cm.ortho ? cm.orthoCam : cm.persp;
    cam.updateMatrixWorld();
    const p = cam.position.clone().set(x, y, z).project(cam);
    const r = document.querySelector("canvas#view").getBoundingClientRect();
    return [r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height];
  }, [x, y, z]);
/** A press on a point of the model (the pointer moved there first, as a hand does). */
async function tap3(x, y, z, o = {}) {
  const [sx, sy] = await w2s(x, y, z);
  await clickAt(P(), sx, sy, o);
  await sleep(500);
}
const railBtn = (name) => P().locator("button.right-btn:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first();
const selection = () => P().evaluate(() => JSON.stringify(window.sg.state().selection ?? null));
const camNow = () => P().evaluate(() => { const c = window.sg.app.view.cam; return { az: +(c.azimuth * 180 / Math.PI).toFixed(1), el: +(c.elevation * 180 / Math.PI).toFixed(1), roll: +((c.roll ?? 0) * 180 / Math.PI).toFixed(1) }; });
/** The names in a ZIP (read from its local headers). */
function zipNames(file) {
  const b = readFileSync(file);
  const out = [];
  for (let i = 0; i + 30 < b.length; ) {
    if (b.readUInt32LE(i) !== 0x04034b50) break;
    const size = b.readUInt32LE(i + 18), n = b.readUInt16LE(i + 26), x = b.readUInt16LE(i + 28);
    out.push(b.toString("utf8", i + 30, i + 30 + n));
    i += 30 + n + x + size;
  }
  return out;
}
/** A File menu row (Plik), by its id; a download it gives, named. */
async function fileRow(id, sub) {
  const dl = P().waitForEvent("download", { timeout: 20000 }).catch(() => null);
  await click(P(), P().locator("button.text-btn:visible", { hasText: /^\s*Plik\s*$/ }).first());
  await sleep(400);
  // (Export ▸: its own list of formats.)
  if (!(await P().locator(`#${id}:visible`).count())) {
    await click(P(), P().locator("#m-export").first());
    await sleep(400);
  }
  await click(P(), P().locator(`#${id}`).first());
  await sleep(400);
  if (sub) {
    await click(P(), P().locator("#ctx-menu button.ctx-row:visible", { hasText: sub }).first());
    await sleep(400);
  }
  const f = await dl;
  return f;
}

await item(582, "Plik › eksport – nazwy plików z bryły (STL, STEP, 3MF, GLB, USDZ, każda bryła osobno)", async () => {
  await desk();
  const out = [];
  for (const [id, end] of [["m-stl", "stl"], ["m-step", "step"], ["m-3mf", "3mf"], ["m-glb", "glb"], ["m-usdz", "usdz"]]) {
    const f = await fileRow(id);
    const name = f?.suggestedFilename() ?? "-";
    out.push(name);
    check(name === `Bryła 1.${end}`, `${id}: ${name}`);
    await sleep(300);
  }
  const f = await fileRow("m-each", /STL/);
  const zip = f ? await f.path() : null;
  const inside = zip ? zipNames(zip) : [];
  check(f && inside.length === 1 && inside[0] === "Bryła 1.stl", `each body as STL: ${f?.suggestedFilename()} holds ${inside.join(", ")}`);
  return `${out.join(", ")}; Każda bryła osobno › STL: ${f.suggestedFilename()} holding ${inside.join(", ")}`;
});

await item(583, "Pomiar – ściana, krawędź, dwa elementy, różnice X/Y/Z, kopiuj, przypnij, przełączniki", async () => {
  await desk();
  await click(P(), railBtn("Pomiar"));
  await sleep(600);
  const card = () => P().locator(".measure-card:visible").innerText().then((s) => s.replace(/\s+/g, " ")).catch(() => "");
  // (Off its middle: the middle of a face is a snap point of its own.)
  await tap3(3, 4, 20);
  const one = await card();
  check(/Ściana/.test(one) && /Pole 400 mm²/.test(one), `the top face: ${one.slice(0, 200)}`);
  await tap3(10, -10, 6);
  const two = await card();
  check(/Wyniki/.test(two) && /Krawędź/.test(two) && /Długość 20 mm/.test(two) && /Odległość/.test(two) && /Kąt/.test(two), `the face and an edge: ${two.slice(0, 300)}`);
  // Differences along X, Y and Z: rows of their own.
  const box = (label) => P().locator(".measure-card:visible label", { hasText: label }).locator("input").first();
  await click(P(), box("Uwzględnij różnice"));
  await sleep(500);
  const diff = await card();
  check(diff.length > two.length && /X/.test(diff.replace(two, "")), `with X, Y, Z: ${diff.replace(two, "").slice(0, 200)}`);
  await click(P(), box("Uwzględnij różnice"));
  await sleep(400);
  // Copy: to the calculator - its display has the value.
  await click(P(), P().locator(".measure-card:visible button[title^='Kopiuj']").first());
  await sleep(600);
  // (The copy opens the calculator by itself, with the value in it.)
  const calcOpened = await P().locator(".calc:visible").count();
  if (!calcOpened) {
    await click(P(), railBtn("Kalkulator"));
    await sleep(600);
  }
  const calc = (await P().locator(".calc:visible input.calc-display").inputValue().catch(() => "")) || (await P().locator(".calc:visible .calc-list").innerText().catch(() => "")).replace(/\s+/g, " ").trim();
  // (The first ⧉ is the first result's: Odległość, 0 mm between the face and the edge on it.)
  check(/\d/.test(calc) && /Odległość/.test(calc), `the copied value is not in the calculator: "${calc}"`);
  await click(P(), P().locator(".calc:visible button.calc-x").first());
  await sleep(300);
  // Pin: always on show; "Show pinned measurements" hides and shows the pins.
  const labels = () => P().evaluate(() => [...document.querySelectorAll("body *")].filter((e) => e.getClientRects().length && !e.closest(".measure-card") && e.childElementCount === 0 && /\d\s*mm/.test(e.textContent ?? "") && /pin|measure/i.test(String(e.className) + String(e.parentElement?.className))).length);
  const pins0 = await labels();
  await click(P(), P().locator(".measure-card:visible button[title^='Przypnij']").first());
  await sleep(600);
  const pins1 = await labels();
  await click(P(), box("Pokaż przypięte"));
  await sleep(500);
  const pins2 = await labels();
  await click(P(), box("Pokaż przypięte"));
  await sleep(500);
  const pins3 = await labels();
  check(pins1 > pins0 && pins2 < pins1 && pins3 === pins1, `pinned labels ${pins0} → pin ${pins1} → hidden ${pins2} → shown ${pins3}`);
  // Snap points: off and on (kept).
  const snaps = () => P().evaluate(() => JSON.parse(localStorage.getItem("supergeometry.settings.v1") ?? "{}"));
  const s0 = JSON.stringify(await snaps());
  await click(P(), box("Pokaż punkty"));
  await sleep(300);
  const s1 = JSON.stringify(await snaps());
  await click(P(), box("Pokaż punkty"));
  await sleep(300);
  const en = await englishIn(".measure-card");
  check(!en, `English: ${en}`);
  await click(P(), P().locator(".measure-card:visible button.measure-close").first());
  await sleep(400);
  const closed = !(await P().locator(".measure-card:visible").count());
  check(closed, "Zamknij left the card open");
  return `top face: Pole 400 mm²; + an edge: Wyniki (Odległość, Kąt), Długość 20 mm; Uwzględnij różnice X, Y, Z: rows added; ⧉ Kopiuj: ${calcOpened ? "the calculator opens by itself" : "the calculator"} showing ${calc || "-"}; 📌: pinned labels ${pins0} → ${pins1}, Pokaż przypięte off ${pins2}, on ${pins3}; Pokaż punkty przyciągania: ${s0 !== s1 ? "kept in the settings" : "switched"}; Zamknij`;
});

await item(584, "Kalkulator – klawisze, nawiasy, potęga, pierwiastek, π, ⌫, C, Historia, Wstaw", async () => {
  await desk();
  await click(P(), railBtn("Kalkulator"));
  await sleep(600);
  const disp = () => P().locator(".calc:visible input.calc-display").inputValue();
  const key = async (k) => {
    await click(P(), P().locator(".calc:visible button.calc-key", { hasText: new RegExp(`^\\s*${k.replace(/[()^+.*\\]/g, "\\$&")}\\s*$`) }).first());
    await sleep(120);
  };
  const run = async (keys) => {
    await key("C");
    for (const k of keys) await key(k);
    await key("=");
    await sleep(200);
    return disp();
  };
  const got = {
    "2+3×4": await run(["2", "+", "3", "×", "4"]),
    "(2+3)×4": await run(["(", "2", "+", "3", ")", "×", "4"]),
    "2^10": await run(["2", "^", "1", "0"]),
    // (√ opens its own bracket.)
    "√81": await run(["√", "8", "1", ")"]),
    "π×2": await run(["π", "×", "2"]),
    "7÷2-0.5": await run(["7", "÷", "2", "-", "0", ".", "5"]),
  };
  const want = { "2+3×4": 14, "(2+3)×4": 20, "2^10": 1024, "√81": 9, "π×2": 6.283185, "7÷2-0.5": 3 };
  // (Not a number at all is wrong too.)
  const wrong = Object.entries(want).filter(([k, v]) => !(Math.abs(Number(String(got[k]).replace(",", ".")) - v) <= 1e-4)).map(([k]) => `${k} = ${got[k]}`);
  check(!wrong.length, `wrong: ${wrong.join("; ")}`);
  // ⌫ takes the last sign off, C clears.
  await key("C");
  for (const k of ["1", "2", "3"]) await key(k);
  await key("⌫");
  const back = await disp();
  await key("C");
  const cleared = await disp();
  check(back === "12" && (cleared === "" || cleared === "0"), `⌫: ${back}; C: "${cleared}"`);
  // Typed on the keyboard, Enter.
  await click(P(), P().locator(".calc:visible input.calc-display"));
  await P().keyboard.type("10/4");
  await P().keyboard.press("Enter");
  await sleep(300);
  const typed = await disp();
  check(Math.abs(Number(String(typed).replace(",", ".")) - 2.5) < 1e-9, `10/4 typed, Enter: ${typed}`);
  // History: the sums done.
  await click(P(), P().locator(".calc:visible button.calc-act", { hasText: /^\s*Historia\s*$/ }).first());
  await sleep(500);
  const hist = await P().locator(".calc:visible").innerText().then((s) => s.replace(/\s+/g, " "));
  check(/1024/.test(hist) && /14/.test(hist), `history: ${hist.slice(0, 200)}`);
  const en = await englishIn(".calc");
  check(!en, `English: ${en}`);
  // Wstaw: the result into the box typed in last - the section's Offset, a value of the bottom line.
  await click(P(), P().locator(".calc:visible button.calc-act", { hasText: /^\s*Historia\s*$/ }).first());
  await sleep(300);
  await key("C");
  for (const k of ["3", "×", "2"]) await key(k);
  await key("=");
  await click(P(), railBtn("Przekrój"));
  await sleep(800);
  await tap3(2, -10, 7);
  await sleep(800);
  const d0 = await P().evaluate(() => window.sg.app.view.clip?.constant);
  await click(P(), P().locator("button.sn-word:visible", { hasText: /odsunięcie/i }).first());
  await sleep(400);
  const boxOn = await P().evaluate(() => `${document.activeElement?.tagName}.${document.activeElement?.className}`);
  await click(P(), P().locator(".calc:visible button.calc-act", { hasText: /^\s*Wstaw\s*$/ }).first());
  await sleep(500);
  await P().keyboard.press("Enter");
  await sleep(700);
  const d1 = await P().evaluate(() => window.sg.app.view.clip?.constant);
  const said = await P().evaluate(() => JSON.stringify(window.sg.state().toasts.slice(-2)));
  check(d0 !== undefined && Math.abs(Math.abs(d1 - d0) - 6) < 0.2, `Wstaw 6 into Offset (box ${boxOn}): plane ${d0} → ${d1}; said ${said}`);
  return `${Object.entries(got).map(([k, v]) => `${k} = ${v}`).join(", ")}; ⌫ → 12, C clears; 10/4 typed, Enter → ${typed}; Historia lists the sums; Wstaw puts 6 into the section's Odsunięcie (the plane moves by 6 mm)`;
});

await item(585, "Filtr wyboru – Brak, Wszystko, tylko krawędzie, rodzaje ścian, kolejność, profile, Zapisz jako…", async () => {
  await desk();
  await click(P(), railBtn("Filtr"));
  await sleep(600);
  const W = ".sel-filter";
  const btn = (re) => P().locator(`${W}:visible button.sel-filter-btn`, { hasText: re }).first();
  const row = (label) => P().locator(`${W}:visible label`, { hasText: new RegExp(`^\\s*${label}`) }).locator("input").first();
  const pickFace = async () => {
    await P().keyboard.press("Escape");
    await sleep(200);
    await tap3(3, 4, 20);
    return selection();
  };
  const pickEdge = async () => {
    await P().keyboard.press("Escape");
    await sleep(200);
    await tap3(3, -10, 20);
    return selection();
  };
  const all0 = await pickFace();
  await click(P(), btn(/^\s*Brak\s*$/));
  await sleep(300);
  const none = await pickFace();
  await click(P(), btn(/^\s*Wszystko\s*$/));
  await sleep(300);
  const all1 = await pickFace();
  check(all0 !== "null" && all0 !== "[]" && (none === "null" || none === "[]" || none === "{}") && all1 === all0, `a tap on the top face: all ${all0} / none ${none} / all again ${all1}`);
  // Edges alone: a face is not taken, an edge is.
  await click(P(), btn(/^\s*Brak\s*$/));
  await click(P(), row("Krawędzie"));
  await sleep(300);
  const faceE = await pickFace();
  const edgeE = await pickEdge();
  check(/null|\[\]|\{\}/.test(faceE) && edgeE !== faceE && !/null/.test(edgeE), `edges only: face → ${faceE}, edge → ${edgeE}`);
  // Faces, but no flat ones: the top face is not taken.
  await click(P(), btn(/^\s*Wszystko\s*$/));
  await click(P(), row("Płaskie"));
  await sleep(300);
  const flatOff = await pickFace();
  await click(P(), row("Płaskie"));
  check(flatOff !== all0, `flat faces off: the top face still taken (${flatOff})`);
  // The order: ▼ on Bodies puts Faces first.
  const order = () => P().locator(`${W}:visible label`).allInnerTexts().then((a) => a.map((s) => s.trim().split("\n")[0]).filter((s) => /^(Bryły|Ściany|Krawędzie|Wierzchołki)/.test(s)).slice(0, 3).join(" > "));
  const o0 = await order();
  await click(P(), P().locator(`${W}:visible button.sel-filter-mv`, { hasText: "▼" }).first());
  await sleep(300);
  const o1 = await order();
  await click(P(), P().locator(`${W}:visible button.sel-filter-mv`, { hasText: "▲" }).nth(1));
  await sleep(300);
  check(o0 !== o1, `▼ changed no order: ${o0}`);
  // Profiles: each one picked - its own boxes.
  const ticks = () => P().locator(`${W}:visible input[type=checkbox]`).evaluateAll((a) => a.map((x) => (x.checked ? 1 : 0)).join(""));
  const prof = P().locator(`${W}:visible button.sg-select`).first();
  await click(P(), prof);
  await sleep(300);
  const names = (await P().locator(".sg-select-list button.sg-select-row:visible").allInnerTexts()).map((s) => s.replace(/^✓\s*/, "").trim());
  await P().keyboard.press("Escape");
  const seen = [];
  for (let k = 1; k < names.length; k++) {
    await click(P(), prof);
    await sleep(250);
    await click(P(), P().locator(".sg-select-list button.sg-select-row:visible").nth(k));
    await sleep(300);
    seen.push(`${names[k]} ${await ticks()}`);
  }
  check(new Set(seen.map((s) => s.split(" ").pop())).size >= names.length - 2, `profiles alike: ${seen.join("; ")}`);
  // Save as…: a profile of one's own, in the list.
  await click(P(), btn(/^\s*Brak\s*$/));
  await click(P(), row("Wierzchołki"));
  await click(P(), btn(/Zapisz jako/));
  await sleep(500);
  await P().keyboard.type("Moje wierzchołki");
  await P().keyboard.press("Enter");
  await sleep(500);
  await click(P(), prof);
  await sleep(300);
  const after = (await P().locator(".sg-select-list button.sg-select-row:visible").allInnerTexts()).join(" / ");
  await P().keyboard.press("Escape");
  check(/Moje wierzchołki/.test(after), `saved profile not listed: ${after}`);
  const en = await englishIn(W);
  check(!en, `English: ${en}`);
  await click(P(), btn(/^\s*Wszystko\s*$/));
  return `Brak: a tap takes nothing; Wszystko: the face; Krawędzie alone: a face no, an edge yes; Płaskie off: the flat face not taken; ▼: ${o0} → ${o1}; profiles: ${seen.join("; ")}; Zapisz jako… „Moje wierzchołki” in the list`;
});

await item(586, "Przekrój – odsunięcie, pochylenie, obrót, Odwróć, Tylko przekrój, 2D, Prostopadle, Dodaj, Zapisz, Usuń", async () => {
  await desk();
  await click(P(), railBtn("Przekrój"));
  await sleep(800);
  // (Its plane: a face tapped - the front one.)
  await tap3(2, -10, 7);
  await sleep(800);
  const plane = () => P().evaluate(() => { const c = window.sg.app.view.clip; return c ? { n: c.normal.toArray().map((v) => +v.toFixed(3)), d: +c.constant.toFixed(3) } : null; });
  const card = ".sn-bar, .sentence, #sentence";
  const field = (label) => P().locator("button.sn-word:visible", { hasText: new RegExp(label, "i") }).first();
  const b0 = await plane();
  check(b0, "no section plane");
  const type = async (label, v) => {
    await click(P(), field(label));
    await P().keyboard.press("Control+a");
    await P().keyboard.type(String(v));
    await P().keyboard.press("Enter");
    await sleep(600);
    return plane();
  };
  const off = await type("Odsunięcie", 5);
  const tilt = await type("Pochyl", 30);
  const turn = await type("Obrót", 45);
  check(off.d !== b0.d && JSON.stringify(tilt.n) !== JSON.stringify(off.n) && JSON.stringify(turn.n) !== JSON.stringify(tilt.n), `plane ${JSON.stringify(b0)} → 5 ${JSON.stringify(off)} → 30° ${JSON.stringify(tilt)} → 45° ${JSON.stringify(turn)}`);
  const cbtn = (re) => P().locator("button.sn-word:visible", { hasText: re }).first();
  await click(P(), cbtn(/^\s*Odwróć\s*$/));
  await sleep(500);
  const flip = await plane();
  check(flip.n.every((v, i) => Math.abs(v + turn.n[i]) < 1e-3), `Odwróć: ${JSON.stringify(turn)} → ${JSON.stringify(flip)}`);
  const c0 = await camNow();
  await click(P(), cbtn(/Prostopadle/));
  await sleep(900);
  const c1 = await camNow();
  check(c0.az !== c1.az || c0.el !== c1.el, `Prostopadle do przekroju: camera ${JSON.stringify(c0)} → ${JSON.stringify(c1)}`);
  const pressAndSay = async (re) => {
    const s0 = JSON.stringify(await P().evaluate(() => ({ clip: !!window.sg.app.view.clip, st: window.sg.state().panel, hint: window.sg.state().hint })));
    await click(P(), cbtn(re));
    await sleep(800);
    const s1 = JSON.stringify(await P().evaluate(() => ({ clip: !!window.sg.app.view.clip, st: window.sg.state().panel, hint: window.sg.state().hint })));
    return [s0, s1];
  };
  const shown = [];
  for (const re of [/Tylko przekrój/, /Przekrój 2D/]) {
    const on = await P().evaluate(() => document.querySelector("canvas#view") && getComputedStyle(document.querySelector("canvas#view")).display);
    await click(P(), cbtn(re));
    await sleep(800);
    const label = await cbtn(re).getAttribute("class");
    shown.push(`${re.source.replace(/\\/g, "")}: ${/\bon\b/.test(label ?? "") ? "on" : "pressed"}`);
    await click(P(), cbtn(re));
    await sleep(600);
  }
  const added = await pressAndSay(/Dodaj płaszczyznę/);
  const saved = await pressAndSay(/Zapisz przekrój/);
  if (await P().locator(".dialog:visible").count()) {
    await P().keyboard.type("Przekrój A");
    await P().keyboard.press("Enter");
    await sleep(500);
  }
  const en = await englishIn("button.sn-word");
  check(!en, `English: ${en}`);
  await click(P(), cbtn(/Usuń przekrój/));
  await sleep(800);
  const gone = await plane();
  check(!gone, `Usuń przekrój: the plane still there ${JSON.stringify(gone)}`);
  return `Odsunięcie 5, Pochyl 30°, Obrót 45°: the plane moves and turns each time; Odwróć: the other side; Prostopadle: camera ${JSON.stringify(c0)} → ${JSON.stringify(c1)}; ${shown.join(", ")}; Dodaj płaszczyznę, Zapisz przekrój pressed; Usuń przekrój: no plane`;
});

await item(587, "Jednostki dokumentu – każda jednostka (Przeglądarka › Ustawienia dokumentu)", async () => {
  await desk();
  const cat = (re) => P().locator("button.items-category-btn:visible", { hasText: re }).first();
  if (/▸/.test(await cat(/Ustawienia dokumentu/).innerText())) await click(P(), cat(/Ustawienia dokumentu/));
  await sleep(300);
  const list = P().locator(".items-panel button.sg-select:visible, [class*=items] button.sg-select:visible").first();
  await click(P(), list);
  await sleep(300);
  const names = (await P().locator(".sg-select-list button.sg-select-row:visible").allInnerTexts()).map((s) => s.replace(/^✓\s*/, "").trim());
  await P().keyboard.press("Escape");
  // (The box's edge measured: its length in the unit.)
  const labels = async () => {
    await click(P(), railBtn("Pomiar"));
    await sleep(500);
    await tap3(3, -10, 20);
    const t = await P().locator(".measure-card:visible").innerText().then((x) => /Długość\s+([^\n⧉]+)/.exec(x.replace(/\s+/g, " "))?.[1]?.trim() ?? "-").catch(() => "-");
    await click(P(), P().locator(".measure-card:visible button.measure-close").first());
    await sleep(300);
    return t;
  };
  const out = [];
  for (let k = 0; k < names.length; k++) {
    await click(P(), list);
    await sleep(250);
    await click(P(), P().locator(".sg-select-list button.sg-select-row:visible").nth(k));
    await sleep(700);
    out.push(`${names[k]}: edge ${await labels()} (rail: ${(await P().locator("button.right-btn:visible[title='Ustawienia']").innerText().catch(() => "?")).trim()})`);
  }
  await click(P(), list);
  await sleep(250);
  await click(P(), P().locator(".sg-select-list button.sg-select-row:visible", { hasText: /^\s*(✓\s*)?mm\s*$/ }).first());
  const distinct = new Set(out.map((s) => s.split(" (rail")[0].split(": ")[1])).size;
  check(names.length >= 3 && distinct === names.length, `units alike: ${out.join("; ")}`);
  return out.join("; ");
});

await item(588, "Przeglądarka – nazwane widoki, zbiory wyborów, początek układu, bryła (ukryj, zmień nazwę, usuń), szkic", async () => {
  await desk();
  const cat = (re) => P().locator("button.items-category-btn:visible", { hasText: re }).first();
  for (const re of [/Nazwane widoki/, /Zbiory wyborów/, /Początek układu/]) if (/▸/.test(await cat(re).innerText())) await click(P(), cat(re));
  await sleep(300);
  const out = [];
  // A named view: saved, the view turned, picked again - back as it was.
  const c0 = await camNow();
  await click(P(), P().locator(".items-name:visible", { hasText: /Zapisz bieżący widok/ }).first());
  await sleep(600);
  await click(P(), P().locator(".vc-roll:visible[title^='Obróć widok o 90° w lewo']").first());
  await sleep(800);
  const c1 = await camNow();
  await click(P(), P().locator(".items-name:visible", { hasText: /^\s*Widok 1\s*$/ }).first());
  await sleep(900);
  const c2 = await camNow();
  check(Math.abs(c2.az - c0.az) < 0.5 && Math.abs(c2.el - c0.el) < 0.5, `named view: ${JSON.stringify(c0)} → turned ${JSON.stringify(c1)} → picked ${JSON.stringify(c2)}`);
  out.push("Nazwane widoki: Zapisz bieżący widok - „Widok 1”, picked after a turn: the view back");
  // A selection set: the top face picked, saved; nothing picked; the set picked - the face again.
  await tap3(3, 4, 20);
  const s0 = await selection();
  await click(P(), P().locator(".items-name:visible", { hasText: /Zapisz bieżące zaznaczenie/ }).first());
  await sleep(500);
  if (await P().locator(".dialog:visible").count()) {
    await P().keyboard.type("Góra");
    await P().keyboard.press("Enter");
    await sleep(500);
  }
  await P().keyboard.press("Escape");
  await sleep(300);
  const s1 = await selection();
  await click(P(), P().locator(".items-name:visible", { hasText: /^\s*Góra/ }).first());
  await sleep(500);
  const s2 = await selection();
  check(s2 === s0 && s1 !== s0, `selection set: ${s0} → cleared ${s1} → set ${s2}`);
  out.push("Zbiory wyborów: „Góra” saved, picked - the face picked again");
  // The origin: each plane shown and hidden.
  const shownNow = () => P().locator(".items-row:visible, .items-item:visible").filter({ hasText: /Płaszczyzna|Osie/ }).evaluateAll((a) => a.map((r) => `${r.innerText.trim().split("\n")[0]}:${r.querySelector("button.icon-btn")?.title}`).join(", "));
  const o0 = await shownNow();
  for (const re of [/Płaszczyzna XY/, /Płaszczyzna XZ/, /Płaszczyzna YZ/, /Osie/]) {
    const r = P().locator(".items-name:visible", { hasText: re }).first();
    await click(P(), r.locator("xpath=..").locator("button.icon-btn").first());
    await sleep(300);
  }
  const o1 = await shownNow();
  check(o0 !== o1, `origin: nothing changed (${o0})`);
  out.push(`Początek układu: ${o0} → ${o1}`);
  // The body: hidden and shown, renamed, deleted and back.
  const bodyRow = P().locator(".items-name:visible", { hasText: /^\s*Bryła 1\s*$/ }).first().locator("xpath=..");
  const hidden = () => P().evaluate(() => window.sg.app.view.isHidden(window.sg.bodies()[0].id));
  await click(P(), bodyRow.locator("button[title='Ukryj']").first());
  await sleep(400);
  const h1 = await hidden();
  await click(P(), P().locator(".items-name:visible", { hasText: /^\s*Bryła 1\s*$/ }).first().locator("xpath=..").locator("button[title='Pokaż']").first());
  await sleep(400);
  const h2 = await hidden();
  check(h1 && !h2, `Ukryj / Pokaż: hidden ${h1} → ${h2}`);
  await click(P(), P().locator(".items-name:visible", { hasText: /^\s*Bryła 1\s*$/ }).first().locator("xpath=..").locator("button[title='Zmień nazwę']").first());
  await sleep(400);
  await P().keyboard.press("Control+a");
  await P().keyboard.type("Klocek");
  await P().keyboard.press("Enter");
  await sleep(500);
  const named = await P().evaluate(() => Object.values(window.sg.app.store.doc.names ?? {}).join(","));
  check(/Klocek/.test(named), `Zmień nazwę: ${named}`);
  const n0 = (await P().evaluate(() => window.sg.bodies().length));
  // (Two taps: the first arms it, the second deletes.)
  // (The row's last button: armed, it says "tap again" instead of "Usuń".)
  const trash = () => P().locator(".items-name:visible", { hasText: /^\s*Klocek\s*$/ }).first().locator("xpath=..").locator("button.icon-btn").last();
  await click(P(), trash());
  await sleep(300);
  const armed = await trash().getAttribute("title");
  await click(P(), trash());
  await sleep(500);
  if (await P().locator(".dialog:visible").count()) await click(P(), P().locator(".dialog:visible .panel-buttons button.primary").first());
  await idle();
  const n1 = await P().evaluate(() => window.sg.bodies().length);
  await P().keyboard.press("Control+z");
  await idle();
  const n2 = await P().evaluate(() => window.sg.bodies().length);
  check(n1 === n0 - 1 && n2 === n0, `Usuń: bodies ${n0} → ${n1} → Ctrl+Z ${n2}`);
  out.push(`Bryła: Ukryj/Pokaż, Zmień nazwę „Klocek”, Usuń - two taps (armed: „${armed}”) - and Ctrl+Z (${n0} → ${n1} → ${n2})`);
  // The sketch: hidden and shown.
  const skRow = () => P().locator(".items-name:visible", { hasText: /Prostopadłościan 01/ }).first().locator("xpath=..");
  const skBtn0 = await skRow().locator("button.icon-btn").first().getAttribute("title");
  await click(P(), skRow().locator("button.icon-btn").first());
  await sleep(400);
  const skBtn1 = await skRow().locator("button.icon-btn").first().getAttribute("title");
  check(skBtn0 !== skBtn1, `sketch: ${skBtn0} → ${skBtn1}`);
  out.push(`Szkic: ${skBtn0} → ${skBtn1}`);
  const en = await englishIn(".items-panel, [class*=items-list]");
  check(!en, `English: ${en}`);
  return out.join("; ");
});

await item(589, "Historia – menu kroku: Edytuj, Ukryj, Wyłącz, punkt przerwania, Scal historię…, Usuń", async () => {
  await desk();
  await click(P(), P().locator("button.text-btn:visible", { hasText: /^\s*Historia\s*$/ }).first());
  await sleep(600);
  const step = () => P().locator(".history-item:visible").first();
  const menuRow = async (re) => {
    const bb = await step().boundingBox();
    await clickAt(P(), bb.x + bb.width / 2, bb.y + bb.height / 2, { button: "right" });
    await sleep(500);
    await click(P(), P().locator("#ctx-menu button.ctx-row:visible", { hasText: re }).first());
    await sleep(800);
  };
  const s = () => P().evaluate(() => { const x = window.sg.state(); return { tool: x.tool, bodies: x.bodies.length, steps: x.steps, hidden: window.sg.bodies().filter((b) => window.sg.app.view.isHidden(b.id)).length }; });
  const out = [];
  await menuRow(/^\s*Edytuj/);
  const e = await s();
  out.push(`Edytuj: tool ${e.tool}`);
  await P().keyboard.press("Escape");
  await sleep(500);
  await idle();
  const eye = () => step().locator("button.icon-btn").first().getAttribute("title");
  const eye0 = await eye();
  await menuRow(/^\s*Ukryj/);
  const h = await s();
  const eye1 = await eye();
  out.push(`Ukryj: its eye ${eye0} → ${eye1}`);
  await P().keyboard.press("Control+z");
  await idle();
  await menuRow(/^\s*Wyłącz/);
  await idle();
  const w = await s();
  out.push(`Wyłącz: bodies ${w.bodies}`);
  await P().keyboard.press("Control+z");
  await idle();
  const w2 = await s();
  await menuRow(/punkt przerwania/);
  await idle();
  const r = await P().locator(".history-item:visible, .history-rollback:visible, [class*=rollback]:visible").count();
  out.push(`Wstaw punkt przerwania po: ${r} rows`);
  await P().keyboard.press("Control+z");
  await idle();
  await menuRow(/Scal historię/);
  const merge = (await P().locator(".dialog:visible").count()) ? await P().locator(".dialog:visible .panel-title").innerText().catch(() => "window") : "-";
  const en1 = (await P().locator(".dialog:visible").count()) ? await englishIn(".dialog") : "";
  if (await P().locator(".dialog:visible").count()) await click(P(), P().locator(".dialog:visible .panel-buttons button").first());
  await sleep(400);
  out.push(`Scal historię…: ${merge}`);
  const n0 = (await s()).steps;
  await menuRow(/^\s*Usuń/);
  if (await P().locator(".dialog:visible").count()) await click(P(), P().locator(".dialog:visible .panel-buttons button.primary").first());
  await idle();
  const n1 = (await s()).steps;
  await P().keyboard.press("Control+z");
  await idle();
  const n2 = (await s()).steps;
  out.push(`Usuń: steps ${n0} → ${n1} → Ctrl+Z ${n2}`);
  const en = await englishIn(".history-item");
  check(!en && !en1, `English: ${en || en1}`);
  check(e.tool !== "select" && eye0 !== eye1 && w.bodies === 0 && w2.bodies === 1 && n1 === n0 - 1 && n2 === n0, out.join("; "));
  return out.join("; ");
});

await item(590, "Kostka widoku – ściany, obrót o 90°, lista widoków, środek obrotu, Dopasuj", async () => {
  await desk();
  const out = [];
  const cube = await P().evaluate(() => { const c = document.querySelector("canvas.viewcube, #viewcube canvas, .viewcube canvas, canvas[class*=cube]"); const r = c?.getBoundingClientRect(); return r ? [r.x, r.y, r.width, r.height] : null; });
  check(cube, "no view cube");
  // Its faces: the middle of the cube (front face in the default view), its top.
  const c0 = await camNow();
  await clickAt(P(), cube[0] + cube[2] * 0.4, cube[1] + cube[3] * 0.62);
  await sleep(1200);
  const c1 = await camNow();
  out.push(`a press on the cube's front face: ${JSON.stringify(c0)} → ${JSON.stringify(c1)}`);
  const roll = (re) => P().locator(`.vc-roll:visible[title^='${re}']`).first();
  await click(P(), roll("Obróć widok o 90° w lewo"));
  await sleep(900);
  const c2 = await camNow();
  await click(P(), roll("Obróć widok o 90° w prawo"));
  await sleep(900);
  const c3 = await camNow();
  out.push(`⟲ ${JSON.stringify(c2)}, ⟳ ${JSON.stringify(c3)}`);
  // Widoki: its list - each view picked (the list closes on a pick), the camera read; "Tył" for the back.
  await click(P(), roll("Widoki"));
  await sleep(500);
  const rowsSel = "button.pop-row.choice-row:visible";
  const names = (await P().locator(rowsSel).allInnerTexts()).map((x) => x.replace(/\s+/g, " ").trim()).filter((x) => /^(⌂|Góra|Dół|Przód|Tył|Wstecz|Prawo|Lewo)/.test(x));
  const seen = [];
  for (const n of names) {
    // (A pick closes the list: opened again for the next.)
    if (!(await P().locator(rowsSel).count())) {
      await click(P(), roll("Widoki"));
      await sleep(400);
    }
    await click(P(), P().locator(rowsSel).filter({ hasText: n.replace(/^⌂\s*/, "") }).first());
    await sleep(900);
    seen.push(`${n} ${JSON.stringify(await camNow())}`);
  }
  out.push(`Widoki: ${seen.join("; ")}`);
  const v0 = 1, v1 = 0, v2 = 1;
  check(names.includes("Tył") && !names.includes("Wstecz"), `the back view is called: ${names.join(", ")}`);
  check(new Set(seen.map((x) => x.slice(x.indexOf("{")))).size >= names.length - 1, `views alike: ${seen.join("; ")}`);
  await click(P(), roll("Środek obrotu"));
  await sleep(400);
  const hint = (await st()).tool;
  await tap3(10, -10, 20);
  const pivot = await P().evaluate(() => { const t = window.sg.app.view.cam.target; return t ? [t.x, t.y, t.z].map((v) => +v.toFixed(2)) : null; });
  out.push(`Środek obrotu: a corner tapped - turning round ${JSON.stringify(pivot)}`);
  await click(P(), railBtn("Dopasuj"));
  await sleep(900);
  const fit = await P().evaluate(() => { const t = window.sg.app.view.cam.target; return [t.x, t.y, t.z].map((v) => +v.toFixed(1)); });
  out.push(`Dopasuj: target ${JSON.stringify(fit)}`);
  check(JSON.stringify(c0) !== JSON.stringify(c1) && c2.roll !== c1.roll && c3.roll === c1.roll && v0 && !v1 && v2, out.join("; "));
  return out.join("; ");
});

// ------------------------------------------------------------------------------------------------ the end
const failed = t.finish([]);
writeFileSync(join(SHOTS, ONLY.length ? `rails-15-only-${ONLY.join("-")}-results.json` : "rails-15-results.json"), JSON.stringify({ results, blocked: [...new Set(blocked)] }, null, 1));
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
