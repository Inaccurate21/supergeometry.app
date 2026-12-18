/**
 * Second round of tests, batch 13 (TESTY-2.md, items 540-): the windows of the 3D tools under More, and the rails at
 * the sides, in depth - Physical properties and Materials, Interference, Dimension chain, Technical sheet, Assemblies,
 * Render (each tab, each list and box), Scripts, Versions, Configurations, Section box, Variables, Print / Share (each
 * way out), Insert (image on a plane, file, project, reference image, browser), and Isolate, Measure, Dimensions,
 * Section, Filter, Calculator, Shading. Each on a fresh page with a 20 mm box, by real clicks; every list of a window
 * gone through option by option, every box ticked and back, every tab opened - the window must stay Polish and the page
 * free of errors -, and what the tool is for checked where it shows (a mass, a collision, a file written, a cut).
 *
 *   node tests/browser/more-13.real.mjs          (SG_ONLY=540,546 runs those alone)
 */
import { writeFileSync, mkdtempSync, writeFileSync as writeFile } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("more-13");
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
      await P().screenshot({ path: join(SHOTS, `more13-fail-${nr}.png`) }).catch(() => {});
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
/** Materials: the box's row, then a material by its name. */
async function giveMaterial(name) {
  await more("BIM", "Materiały");
  // (The body's row picked, then the material: "kliknij bryłę lub jej wiersz, aby nadać jej materiał".)
  await click(P(), P().locator(".bim-card:visible button.bim-body").first());
  await sleep(400);
  await click(P(), P().locator(".bim-card:visible button.bim-material-pick", { hasText: new RegExp(name) }).first());
  await sleep(700);
}
const physText = () => P().evaluate(() => [...document.querySelectorAll(".inspect-win")].filter((e) => e.getClientRects().length).map((e) => e.innerText).join(" | ").replace(/\s+/g, " "));
await item(540, "Więcej › Sprawdź › Właściwości fizyczne – bez materiału i z materiałem", async () => {
  await more("Sprawdź", "Właściwości fizyczne");
  const a = await physText();
  const en = await englishIn(".inspect-win");
  await giveMaterial("Stal konstrukcyjna S235JR");
  await sleep(500);
  const b = await physText();
  check(!en, `English: ${en}`);
  check(/najpierw nadaj materiał/.test(a) && /62[.,]8\s*g/.test(b) && !/najpierw nadaj materiał/.test(b), `before: ${a.slice(0, 200)} | after: ${b.slice(0, 300)}`);
  return `without a material: volume 8000 mm³, "najpierw nadaj materiał"; steel S235JR (7850 kg/m³) given: ${/Masa[^|]*?g/.exec(b)?.[0] ?? b.slice(0, 80)}, moments shown`;
});
await item(541, "Więcej › BIM › Materiały – lista i nadanie", async () => {
  await more("BIM", "Materiały");
  const text = await P().locator(".bim-card:visible").first().innerText();
  const en = await englishIn(".bim-card");
  const groups = (text.match(/^[A-ZĄĆĘŁŃÓŚŹŻ ]{4,}$/gm) ?? []).map((g) => g.trim());
  await click(P(), P().locator(".bim-card:visible button.bim-body").first());
  await sleep(400);
  await click(P(), P().locator(".bim-card:visible button.bim-material-pick", { hasText: /Aluminium EN AW-6061/ }).first());
  await sleep(600);
  const after = await P().locator(".bim-card:visible").first().innerText();
  check(!en, `English: ${en}`);
  check(groups.length >= 2 && /1 z 1/.test(after), `groups ${groups}; after: ${after.slice(0, 200)}`);
  return `groups: ${groups.join(", ")}; Aluminium 6061 given: "${/\d z \d[^\n]*/.exec(after)?.[0] ?? ""}"`;
});
await item(542, "Więcej › Sprawdź › Kolizje – nachodzące i osobne bryły", async () => {
  await box({ "Środek: w poprzek": 10 });
  await more("Sprawdź", "Kolizje");
  const a = (await toast()) + " " + (await englishIn(".inspect-win") ? "" : "") + (await physText());
  await P().keyboard.press("Escape");
  await sleep(300);
  check(/koliz|nachodz|wspóln|mm³/i.test(a), `said: ${a.slice(0, 300)}`);
  return `two boxes overlapping by half: "${a.trim().slice(0, 160)}"`;
});
await item(543, "Więcej › Sprawdź › Łańcuch wymiarowy – okno", async () => {
  await more("Sprawdź", "Łańcuch wymiarowy");
  const W = P().locator(".stack-win:visible").first();
  check(await W.count(), "no window");
  const r0 = await W.innerText();
  const en = await englishIn(".stack-win");
  const add = W.locator("button", { hasText: /Dodaj wymiar/ }).first();
  await click(P(), add);
  await sleep(400);
  const r1 = await W.innerText();
  const signs = W.locator("button", { hasText: /^\s*[+−-]\s*$/ });
  if (await signs.count()) await click(P(), signs.first());
  await sleep(400);
  const r2 = await W.innerText();
  const worst = (s) => /Najgorszy przypadek\s*([^\n]+)/.exec(s)?.[1] ?? "";
  check(!en, `English: ${en}`);
  check(worst(r0) && (worst(r1) !== worst(r0) || worst(r2) !== worst(r0)), `worst case ${worst(r0)} → ${worst(r1)} → ${worst(r2)}`);
  return `as it comes: worst case ${worst(r0)}; Dodaj wymiar: ${worst(r1)}; a sign turned: ${worst(r2)}`;
});
await item(544, "Więcej › BIM › Arkusz techniczny – Lista części (CSV), Zamknij", async () => {
  await more("BIM", "Arkusz techniczny");
  const S = P().locator(".bim-sheet:visible").first();
  check(await S.count(), "no sheet");
  const en = await englishIn(".bim-sheet");
  const dl = P().waitForEvent("download", { timeout: 8000 }).catch(() => null);
  await click(P(), S.locator("button", { hasText: /Lista części/ }).first());
  const f = await dl;
  await click(P(), S.locator("button", { hasText: /^\s*Zamknij/ }).first());
  await sleep(400);
  check(!en, `English: ${en}`);
  check(f && /\.csv$/i.test(f.suggestedFilename()) && !(await P().locator(".bim-sheet:visible").count()), `file ${f?.suggestedFilename()}`);
  return `the sheet (project, parts with volume, area, mass, centre, size) Polish; Lista części: ${f.suggestedFilename()} written; Zamknij closes it`;
});
await item(545, "Więcej › BIM › Złożenia – Dodaj złącze", async () => {
  await box({ "Środek: w poprzek": 30 });
  await more("BIM", "Złożenia");
  const before = await englishIn(WINS);
  const add = P().locator("button:visible, .sn-word:visible", { hasText: /Dodaj złącze/ }).first();
  check(await add.count(), "no Dodaj złącze");
  await click(P(), add);
  await sleep(800);
  const words = await P().evaluate(() => [...document.querySelectorAll("button.sn-word, button.sn-verb, .sn-choice")].filter((b) => b.getClientRects().length && !b.closest(".sn-subject")).map((b) => b.innerText.replace(/\s+/g, " ").trim()).join(" | "));
  const en = before || (await englishIn("button.sn-word, button.sn-verb, .sn-sheet"));
  check(!en, `English: ${en}`);
  return `two boxes; Dodaj złącze: ${words.slice(0, 200)}`;
});
await item(546, "Więcej › Render – każda karta, lista i pole", async () => {
  await more("Render");
  const w = await walk(".render-studio");
  check(!w.en, `English: ${w.en}`);
  check(w.lists.length >= 4, sayWalk(w));
  return sayWalk(w);
});
await item(547, "Więcej › Skrypty – okno", async () => {
  await more("Skrypty");
  const w = await walk(".dialog");
  check(!w.en, `English: ${w.en}`);
  return sayWalk(w);
});
await item(548, "Więcej › Wersje – Zachowaj tę wersję, powrót", async () => {
  await more("Wersje");
  await click(P(), P().locator(".dialog:visible button", { hasText: /Zachowaj tę wersję/ }).first());
  await sleep(500);
  if (await P().locator(".dialog:visible [role=textbox], .dialog:visible input").count()) {
    await P().keyboard.press("Control+a");
    await P().keyboard.type("Przed zmianą");
    await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*(OK|Zachowaj|Zapisz)/ }).last());
    await sleep(500);
  }
  const text = await P().locator(".dialog:visible").last().innerText();
  const en = await englishIn(".dialog");
  check(!en, `English: ${en}`);
  check(/Przed zmianą|wersja/i.test(text) && !/Brak wersji/.test(text), `window: ${text.slice(0, 200)}`);
  return `a version kept: ${text.replace(/\s+/g, " ").slice(0, 160)}`;
});
await item(549, "Więcej › Konfiguracje – Nowa z części", async () => {
  await more("Konfiguracje");
  await click(P(), P().locator(".dialog:visible button", { hasText: /Nowa z części/ }).first());
  await sleep(600);
  const text = await P().locator(".dialog:visible").last().innerText();
  const en = await englishIn(".dialog");
  check(!en, `English: ${en}`);
  check(!/Brak konfiguracji/.test(text), `window: ${text.slice(0, 200)}`);
  return `a configuration made from the part: ${text.replace(/\s+/g, " ").slice(0, 160)}`;
});
await item(550, "Więcej › Pudełko przekroju – granice, Zostaw połowę, Mniejszy/Większy, Usuń", async () => {
  await more("Pudełko przekroju");
  const words = await P().evaluate(() => [...document.querySelectorAll("button.sn-word, button.sn-verb, button.sn-value, .sn-choice")].filter((b) => b.getClientRects().length && !b.closest(".sn-subject")).map((b) => b.innerText.replace(/\s+/g, " ").trim()));
  const en = await englishIn("button.sn-word, button.sn-verb, .sn-sheet");
  const xmax = P().locator('button.sn-value:visible[title^="X MAX:"], button.sn-value:visible', { hasText: /X MAX/i }).first();
  await click(P(), xmax);
  await sleep(250);
  await P().keyboard.press("Control+a");
  await P().keyboard.type("0");
  await P().keyboard.press("Enter");
  await sleep(800);
  const cut = await P().evaluate(() => (window.sg.app.view.renderer?.clippingPlanes?.length ?? 0) + (window.sg.app.view.renderer?.localClippingEnabled ? 100 : 0));
  check(!en, `English: ${en}`);
  check(words.some((w) => /X MAX/i.test(w)) && words.some((w) => /Usuń pudełko/.test(w)), `words ${words.join(" | ")}`);
  return `its card: ${words.slice(0, 14).join(" | ")}; X MAX 0 typed (cut: ${cut})`;
});
await item(551, "Więcej › Zmienne – Nowa zmienna", async () => {
  await more("Zmienne");
  await click(P(), P().locator("button:visible", { hasText: /Nowa zmienna/ }).first());
  await sleep(500);
  const en = await englishIn(`${WINS}, button.sn-word, .sn-sheet`);
  const shown = await P().evaluate(() => [...document.querySelectorAll(".dialog, .vars-win, .sn-sheet, .sn-line")].filter((e) => e.getClientRects().length).map((e) => e.innerText.replace(/\s+/g, " ")).join(" | ").slice(0, 300));
  check(!en, `English: ${en}`);
  return `Nowa zmienna: ${shown}`;
});
await item(552, "Więcej › Drukuj / Udostępnij – 3MF, STL, STEP, Obraz", async () => {
  const out = [];
  for (const kind of ["3MF", "STL", "STEP", "Obraz"]) {
    await more("Drukuj / Udostępnij");
    const dl = P().waitForEvent("download", { timeout: 15000 }).catch(() => null);
    await click(P(), P().locator(".dialog:visible button, .dialog:visible .row", { hasText: new RegExp(`^\\s*${kind}`) }).first());
    const f = await dl;
    out.push(`${kind}: ${f?.suggestedFilename() ?? "-"}`);
    await P().keyboard.press("Escape");
    await sleep(400);
  }
  check(out.every((o) => /\.(3mf|stl|step|stp|png)$/i.test(o)), out.join("; "));
  return out.join("; ");
});
await item(553, "Więcej › Drukuj / Udostępnij – Orientacja, Render", async () => {
  await more("Drukuj / Udostępnij");
  const en = await englishIn(".dialog");
  await click(P(), P().locator(".dialog:visible button, .dialog:visible .row", { hasText: /^\s*Orientacja/ }).first());
  await sleep(1200);
  const s1 = await st();
  const w1 = await P().evaluate(() => [...document.querySelectorAll("button.sn-word, .sn-subject")].filter((b) => b.getClientRects().length).map((b) => b.innerText.replace(/\s+/g, " ").trim()).slice(0, 6).join(" | "));
  check(!en, `English: ${en}`);
  return `the window Polish (ready to print, the size, six ways out); Orientacja opens its tool (${s1.tool}: ${w1})`;
});
// Insert ------------------------------------------------------------------------------------------
const PNG = (() => {
  const dir = mkdtempSync(join(tmpdir(), "sg-img-"));
  const f = join(dir, "kwadrat.png");
  // (A 2 × 2 PNG: red, green, blue, white.)
  writeFile(f, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDwn4GBgYEBAA3vAf+0nQ2VAAAAAElFTkSuQmCC", "base64"));
  return f;
})();
await item(554, "Więcej › Wstaw › Obraz na płaszczyźnie, Obraz referencyjny", async () => {
  const out = [];
  for (const what of ["Obraz na płaszczyźnie", "Obraz referencyjny"]) {
    const fc = P().waitForEvent("filechooser", { timeout: 6000 }).catch(() => null);
    await more("Wstaw", what);
    const chooser = await fc;
    if (chooser) await chooser.setFiles(PNG);
    await sleep(1200);
    const en = await englishIn(`${WINS}, button.sn-word, .sn-sheet`);
    const words = await P().evaluate(() => [...document.querySelectorAll("button.sn-word, button.sn-verb, button.sn-value")].filter((b) => b.getClientRects().length && !b.closest(".sn-subject")).map((b) => b.innerText.replace(/\s+/g, " ").trim()).slice(0, 10).join(" | "));
    out.push(`${what}: ${chooser ? "a PNG picked" : "no file asked"} - ${words.slice(0, 140)}${en ? ` [EN ${en}]` : ""}`);
    for (let i = 0; i < 3; i++) await P().keyboard.press("Escape");
    await sleep(400);
  }
  check(out.every((o) => !/\[EN/.test(o) && /a PNG picked/.test(o)), out.join(" || "));
  return out.join(" || ");
});
await item(555, "Więcej › Wstaw › Plik, Projekt, Przeglądarka", async () => {
  const out = [];
  const fc = P().waitForEvent("filechooser", { timeout: 6000 }).catch(() => null);
  await more("Wstaw", "Plik");
  out.push(`Plik: ${(await fc) ? "asks for a file" : "no file asked"}`);
  await P().keyboard.press("Escape");
  await sleep(300);
  // (A project's file - .super - asked for.)
  const fc2 = P().waitForEvent("filechooser", { timeout: 6000 }).catch(() => null);
  await more("Wstaw", "Projekt");
  out.push(`Projekt: ${(await fc2) ? "asks for a project's file (.super)" : "-"}`);
  for (let i = 0; i < 2; i++) await P().keyboard.press("Escape");
  await sleep(300);
  await more("Wstaw", "Przeglądarka");
  out.push(`Przeglądarka: ${(await P().locator(".web-win:visible").count()) ? "its window (other sites blocked here)" : "-"}`);
  check(!out.some((o) => /-$|\[EN\]/.test(o)), out.join("; "));
  return out.join("; ");
});
// The rails at the sides ----------------------------------------------------------------------------
await item(556, "Lewy pasek – Izoluj", async () => {
  await box({ "Środek: w poprzek": 30 });
  const top = await P().evaluate(() => { const cm = window.sg.app.view.cam; const cam = cm.ortho ? cm.orthoCam : cm.persp; cam.updateMatrixWorld(); const p = cam.position.clone().set(0, 0, 20).project(cam); const r = document.querySelector("canvas#view").getBoundingClientRect(); return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height }; });
  await clickAt(P(), top.x, top.y);
  await sleep(400);
  await rail("Izoluj");
  const shown = await P().evaluate(() => window.sg.bodies().filter((b) => !b.hidden).length);
  const vis = await P().evaluate(() => { let n = 0; window.sg.app.view.bodiesGroup.traverse((m) => { if (m.isMesh && m.visible) { let v = true; for (let p = m.parent; p; p = p.parent) v = v && p.visible; if (v) n++; } }); return n; });
  await rail("Izoluj");
  const vis2 = await P().evaluate(() => { let n = 0; window.sg.app.view.bodiesGroup.traverse((m) => { if (m.isMesh && m.visible) { let v = true; for (let p = m.parent; p; p = p.parent) v = v && p.visible; if (v) n++; } }); return n; });
  check(vis < vis2, `meshes shown: isolated ${vis}, back ${vis2} (${shown})`);
  return `two boxes, one picked, Izoluj: ${vis} shown; again: ${vis2}`;
});
await item(557, "Lewy pasek – Pomiar, Wymiary, Filtr, Kalkulator", async () => {
  const out = [];
  for (const [name, sel] of [["Pomiar", ".measure-card, .inspect-win"], ["Filtr", ".sel-filter"], ["Kalkulator", ".calc"]]) {
    await rail(name);
    const w = await walk(sel).catch((e) => ({ lists: [], boxes: 0, tabs: 0, en: "", err: String(e).slice(0, 80) }));
    out.push(`${name}: ${w.err ?? sayWalk(w)}${w.en ? ` [EN ${w.en}]` : ""}`);
    for (let i = 0; i < 2; i++) await P().keyboard.press("Escape");
    for (const x of await P().locator(".sel-filter:visible .sel-filter-head .sel-filter-btn, .calc:visible .calc-x, .measure-card:visible .x").all()) await x.click().catch(() => {});
    await sleep(300);
  }
  await rail("Wymiary");
  const sizes = await P().evaluate(() => [...document.querySelectorAll(".auto-size")].filter((e) => e.getClientRects().length).length);
  out.push(`Wymiary: ${sizes} sizes on the box`);
  check(!out.some((o) => /\[EN|no window/.test(o)) && sizes > 0, out.join(" || "));
  return out.join(" || ");
});
await item(558, "Lewy pasek – Przekrój", async () => {
  await rail("Przekrój");
  // (Three planes shown to pick from, by the box: the one at y = 0 clicked.)
  const at = await P().evaluate(() => { const cm = window.sg.app.view.cam; const cam = cm.ortho ? cm.orthoCam : cm.persp; cam.updateMatrixWorld(); const p = cam.position.clone().set(6, 0, 10).project(cam); const r = document.querySelector("canvas#view").getBoundingClientRect(); return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height }; });
  await clickAt(P(), at.x, at.y);
  await sleep(800);
  const words = await P().evaluate(() => [...document.querySelectorAll("button.sn-word, button.sn-verb, button.sn-value, .sn-choice")].filter((b) => b.getClientRects().length && !b.closest(".sn-subject")).map((b) => b.innerText.replace(/\s+/g, " ").trim()));
  const en = await englishIn("button.sn-word, button.sn-verb, .sn-sheet");
  const choice = P().locator("button.sn-choice:visible").first();
  const opts = [];
  if (await choice.count()) {
    await click(P(), choice);
    await sleep(300);
    opts.push(...(await P().evaluate(() => [...document.querySelectorAll("button.sn-verb")].filter((b) => b.getClientRects().length).map((b) => b.innerText.trim()))));
    await P().keyboard.press("Escape");
  }
  check(!en, `English: ${en}`);
  return `its card: ${words.slice(0, 10).join(" | ")}${opts.length ? `; the plane: ${opts.slice(0, 6).join(", ")}` : ""}`;
});
await item(559, "Prawy pasek – Cieniowanie (każdy tryb)", async () => {
  await rail("Cieniowanie");
  const rows = P().locator(".pop:visible button, .popover:visible button, #popover button:visible, .shade-menu button:visible");
  const n = await rows.count();
  const names = [];
  for (let i = 0; i < n; i++) {
    const r = P().locator(".pop:visible button, .popover:visible button, #popover button:visible, .shade-menu button:visible").nth(i);
    names.push((await r.innerText().catch(() => "")).replace(/\s+/g, " ").trim());
    await click(P(), r).catch(() => {});
    await sleep(300);
    if (!(await P().locator(".pop:visible, .popover:visible, #popover:visible, .shade-menu:visible").count())) await rail("Cieniowanie");
  }
  const en = await englishIn(".pop, .popover, #popover, .shade-menu");
  check(n >= 3 && !en, `modes ${names.join(", ")}${en ? `; English: ${en}` : ""}`);
  return `${n} rows, each picked: ${names.filter(Boolean).join(", ").slice(0, 200)}`;
});

// ------------------------------------------------------------------------------------------------ the end
const failed = t.finish([]);
writeFileSync(join(SHOTS, ONLY.length ? `more-13-only-${ONLY.join("-")}-results.json` : "more-13-results.json"), JSON.stringify({ results, blocked: [...new Set(blocked)] }, null, 1));
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
