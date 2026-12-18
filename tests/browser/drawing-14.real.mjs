/**
 * Second round of tests, batch 14 (TESTY-2.md, items 560-): More › BIM › Drawings in depth - beyond each tool used
 * once (first round, tools-05.real.mjs): the drawing's Properties (orientation, every list with every option - each
 * must be kept in the drawing -, part numbers, the title block's fields shown in it), its sheets (new, copy, delete),
 * its ways out (Print / PDF, SVG, DXF, all of them as one), the sheet's colours on the screen and the panels, and the
 * forms of its symbols, revision clouds, notes and dimensions. Each on a fresh page with a 20 mm box, by real clicks;
 * what the drawing keeps read off the project (read only).
 *
 *   node tests/browser/drawing-14.real.mjs          (SG_ONLY=561,565 runs those alone)
 */
import { writeFileSync, mkdtempSync, writeFileSync as writeFile } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("drawing-14");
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
      await P().screenshot({ path: join(SHOTS, `drawing14-fail-${nr}.png`) }).catch(() => {});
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
/** The drawing opened (More › BIM › Drawings, its first window's OK): the sheet up. */
async function drawing() {
  await more("BIM", "Rysunki");
  if (await P().locator(".dialog:visible").count()) await click(P(), P().locator(".dialog:visible .panel-buttons button.primary").first());
  await sleep(2500);
  check(await P().locator(".bim-sheet:visible").count(), "no drawing sheet");
}
/** The drawing as the project keeps it (read only). */
const dj = () => P().evaluate(() => JSON.stringify((window.sg.app.store.doc.drawings ?? [])[0] ?? window.sg.app.store.doc.drawing ?? null));
const dcount = () => P().evaluate(() => (window.sg.app.store.doc.drawings ?? []).length);
/** The sheet's own words (title block and all), as drawn. */
const sheetText = () => P().evaluate(() => [...document.querySelectorAll(".bim-sheet svg text")].map((t) => t.textContent).join(" | "));
const props = ".bim-sheet .bim-props";

await item(560, "Rysunek › Właściwości – Orientacja", async () => {
  await drawing();
  const a = await dj();
  // (The paper: the biggest rectangle the sheet draws - its frame.)
  const ratio = () => P().evaluate(() => { let best = null; for (const r of document.querySelectorAll(".bim-sheet svg.bim-drawing-svg rect")) { const b = r.getBoundingClientRect(); if (!best || b.width * b.height > best.width * best.height) best = b; } return best ? best.width / best.height : 0; });
  const r0 = await ratio();
  await click(P(), P().locator(`${props} button`, { hasText: /^\s*Pionowo\s*$/ }).first());
  await sleep(1500);
  const b = await dj();
  const r1 = await ratio();
  await click(P(), P().locator(`${props} button`, { hasText: /^\s*Poziomo\s*$/ }).first());
  await sleep(1500);
  const r2 = await ratio();
  check(a !== b && r0 > 1 && r1 < 1 && r2 > 1, `kept ${a !== b}; sheet ${r0.toFixed(2)} → ${r1.toFixed(2)} → ${r2.toFixed(2)}`);
  return `Poziomo (${r0.toFixed(2)} wide to high) → Pionowo (${r1.toFixed(2)}) → Poziomo again; kept in the drawing`;
});
await item(561, "Rysunek › Właściwości – każda lista, każda opcja", async () => {
  await drawing();
  const W = P().locator(props).first();
  const lists = W.locator("button.sg-select:visible");
  const n = await lists.count();
  const out = [];
  let en = "";
  const notKept = [];
  const ownNote = [];
  for (let i = 0; i < n; i++) {
    const l = lists.nth(i);
    const label = (await l.evaluate((b) => b.closest("label")?.innerText?.split("\n")[0] ?? "")).trim();
    await click(P(), l);
    await sleep(250);
    const k = await P().locator(".sg-select-list button.sg-select-row:visible").count();
    const names = [];
    for (let j = 0; j < k; j++) {
      if (j) {
        await click(P(), lists.nth(i));
        await sleep(200);
      }
      const r = P().locator(".sg-select-list button.sg-select-row:visible").nth(j);
      const name = (await r.innerText()).replace(/^✓\s*/, "").trim();
      const before = await dj();
      const was = /^✓/.test((await r.innerText()).trim());
      await click(P(), r);
      await sleep(350);
      // (Its own value - "Other height…": a window asks; 5 typed, Enter, as one would.)
      if (await P().locator(".dialog:visible").count()) {
        await P().keyboard.type("5");
        await P().keyboard.press("Enter");
        await sleep(500);
        const open = await P().locator(".dialog:visible").count();
        if (open) await click(P(), P().locator(".dialog:visible .panel-buttons button.primary").first());
        const got = await dj();
        if (open || !got.includes('5')) notKept.push(`${label}: ${name} (5 typed + Enter: ${open ? "the window stayed open" : "not 5"})`);
        else ownNote.push(`${label}: ${name} 5 typed, Enter - kept`);
        await sleep(300);
        names.push(name);
        continue;
      }
      const after = await dj();
      if (!was && before === after) notKept.push(`${label}: ${name}`);
      names.push(name);
      en ||= await englishIn(`${props}, .sg-select-list`);
    }
    out.push(`${label} (${k}): ${names.join(" / ").slice(0, 120)}`);
  }
  // Esc with a list open: the list closes, the drawing stays.
  await click(P(), lists.first());
  await sleep(300);
  await P().keyboard.press("Escape");
  await sleep(400);
  const listOpen = await P().locator(".sg-select-list:visible").count();
  const sheetOpen = await P().locator(".bim-sheet:visible").count();
  check(!listOpen && sheetOpen, `Esc on an open list: list ${listOpen ? "still open" : "closed"}, the drawing ${sheetOpen ? "open" : "closed"}`);
  check(!en, `English: ${en}`);
  check(n >= 10 && !notKept.length, `${n} lists; not kept: ${notKept.join("; ")}`);
  return `${n} lists, each option picked and kept in the drawing (${ownNote.join("; ")}); Esc on an open list closes it, the drawing stays: ${out.join(" | ")}`;
});
await item(562, "Rysunek › Właściwości – Odnośniki (numery pozycji)", async () => {
  await drawing();
  const balloons = () => P().evaluate(() => [...document.querySelectorAll(".bim-sheet svg circle")].filter((c) => +c.getAttribute("r") > 2 && +c.getAttribute("r") < 12).length);
  const a = await balloons();
  await click(P(), P().locator(`${props} label`, { hasText: /Odnośniki/ }).locator("input").first());
  await sleep(1500);
  const b = await balloons();
  await click(P(), P().locator(`${props} label`, { hasText: /Odnośniki/ }).locator("input").first());
  await sleep(1500);
  const c = await balloons();
  check(a > b && c === a, `balloons ${a} → ${b} → ${c}`);
  return `the part number balloons: ${a} → off ${b} → on ${c}`;
});
await item(563, "Rysunek › Właściwości – pola tabliczki", async () => {
  await drawing();
  const fields = [["Tytuł", "Wspornik"], ["Numer rysunku", "RYS-07"], ["Zmiana", "B"], ["Utworzył", "J. Kowalski"], ["Właściciel", "Firma X"]];
  for (const [label, v] of fields) {
    const f = P().locator(`${props} label`, { hasText: new RegExp(`^\\s*${label}`) }).locator('[role="textbox"], input:not([type="checkbox"])').first();
    check(await f.count(), `no field ${label}`);
    await click(P(), f);
    await P().keyboard.press("Control+a");
    await P().keyboard.type(v);
    await P().keyboard.press("Tab");
    await sleep(500);
  }
  await sleep(800);
  const t = await sheetText();
  const missing = fields.filter(([, v]) => !t.includes(v)).map(([l]) => l);
  check(!missing.length, `not in the title block: ${missing.join(", ")} (${t.slice(0, 200)})`);
  return `Tytuł, Numer rysunku, Zmiana, Utworzył, Właściciel typed: each in the title block`;
});
await item(564, "Rysunek › Arkusze – Nowy, Kopiuj, Usuń", async () => {
  await drawing();
  const act = (title) => P().locator(`.bim-sheet button.bim-dsheets-act:visible[title^="${title}"]`).first();
  const n0 = await dcount();
  await click(P(), act("Nowy rysunek"));
  await sleep(1500);
  if (await P().locator(".dialog:visible").count()) {
    await click(P(), P().locator(".dialog:visible .panel-buttons button.primary").first());
    await sleep(2000);
  }
  const n1 = await dcount();
  await click(P(), act("Kopiuj ten rysunek"));
  await sleep(1500);
  const n2 = await dcount();
  await click(P(), act("Usuń ten rysunek"));
  await sleep(800);
  if (await P().locator(".dialog:visible").count()) {
    await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*(Usuń|OK|Tak)/ }).last());
    await sleep(1200);
  }
  const n3 = await dcount();
  const en = await englishIn(".bim-sheet");
  check(!en, `English: ${en}`);
  check(n1 === n0 + 1 && n2 === n1 + 1 && n3 === n2 - 1, `drawings ${n0} → new ${n1} → copy ${n2} → delete ${n3}`);
  return `drawings ${n0} → Nowy ${n1} → Kopiuj ${n2} → Usuń ${n3}`;
});
await item(565, "Rysunek › SVG, DXF, DXF wszystkich", async () => {
  await drawing();
  const save = async (loc) => {
    const dl = P().waitForEvent("download", { timeout: 15000 }).catch(() => null);
    await click(P(), loc);
    const f = await dl;
    await sleep(500);
    return f?.suggestedFilename() ?? "-";
  };
  const svg = await save(P().locator(".bim-sheet button.text-btn:visible", { hasText: /^\s*SVG\s*$/ }).first());
  const dxf = await save(P().locator(".bim-sheet button.text-btn:visible", { hasText: /^\s*DXF\s*$/ }).first());
  const all = await save(P().locator('.bim-sheet button.bim-dsheets-act:visible[title^="DXF wszystkich"]').first());
  check(/\.svg$/i.test(svg) && /\.dxf$/i.test(dxf) && /\.(zip|dxf)$/i.test(all), `${svg}, ${dxf}, ${all}`);
  return `SVG: ${svg}; DXF: ${dxf}; DXF wszystkich: ${all}`;
});
await item(566, "Rysunek › Drukuj / PDF – okno", async () => {
  await drawing();
  await click(P(), P().locator(".bim-sheet button.text-btn:visible", { hasText: /^\s*Drukuj \/ PDF\s*$/ }).first());
  await sleep(1200);
  const sel = (await P().locator(".plot-win:visible").count()) ? ".plot-win" : ".dialog";
  const w = await walk(sel);
  check(!w.en, `English: ${w.en}`);
  return `its window: ${sayWalk(w)}`;
});
await item(567, "Rysunek › Kolory arkusza, Narzędzia, Właściwości", async () => {
  await drawing();
  // (◐ is a list of looks: each one picked, the sheet's colours read off - its filter's colours, the paper tinted or
  // not; "My own colours…" asks for them in a window.)
  const lookNow = () => P().evaluate(() => `${document.querySelector(".bim-sheet .bim-drawing-paper")?.classList.contains("sheet-tinted") ? "tinted" : "plain"} ${[...document.querySelectorAll("[id^=sg-sheet-look] feFuncR")].map((f) => f.getAttribute("tableValues")).join("")}`);
  const lookBtn = P().locator(".bim-sheet button.text-btn.bim-look-btn:visible").first();
  const seen = [];
  const labels = [];
  for (let k = 0; k < 4; k++) {
    await click(P(), lookBtn);
    await sleep(400);
    const rows = P().locator("#ctx-menu button.ctx-row:visible");
    if (!k) for (const r of await rows.all()) labels.push((await r.innerText()).replace(/^✓\s*/, "").trim());
    await click(P(), rows.nth(k));
    await sleep(500);
    seen.push(await lookNow());
  }
  await click(P(), lookBtn);
  await sleep(400);
  const en0 = await englishIn("#ctx-menu");
  await click(P(), P().locator("#ctx-menu button.ctx-row:visible").nth(4));
  await sleep(700);
  const form = await P().locator(".dialog:visible").innerText().catch(() => "");
  const en1 = await englishIn(".dialog");
  await click(P(), P().locator(".dialog:visible .panel-buttons button.primary").first());
  await sleep(500);
  const own = await P().evaluate(() => JSON.parse(localStorage.getItem("supergeometry.settings.v1") ?? "{}").sheetLook);
  check(!en0 && !en1, `English: ${en0 || en1}`);
  check(new Set(seen).size >= 3 && labels.length === 5 && own === "custom" && /Papier/.test(form), `looks ${seen.join(" / ")}; ${labels.join(", ")}; own ${own}`);
  const a = seen[0], b = seen[1];
  // (The tools' column slides off to the left when hidden.)
  const toolsShown = () => P().evaluate(() => { const c = document.querySelector(".bim-sheet .bim-dtools"); return c ? c.getBoundingClientRect().right > 5 && getComputedStyle(c).transform === "none" ? 1 : 0 : 0; });
  const propsShown = () => P().locator(`${props}:visible`).count();
  const t0 = await toolsShown();
  await click(P(), P().locator(".bim-sheet button.text-btn:visible", { hasText: /^\s*Narzędzia\s*$/ }).first());
  await sleep(500);
  const t1 = await toolsShown();
  const p0 = await propsShown();
  await click(P(), P().locator(".bim-sheet button.text-btn:visible", { hasText: /^\s*Właściwości\s*$/ }).first());
  await sleep(500);
  const p1 = await propsShown();
  await click(P(), P().locator(".bim-sheet button.text-btn:visible", { hasText: /^\s*Narzędzia\s*$/ }).first());
  await sleep(500);
  const t2 = await toolsShown();
  check(a !== b && t0 && !t1 && t2 && p0 !== p1, `looks ${a} → ${b}; tools ${t0} → ${t1} → ${t2}; properties ${p0} → ${p1}`);
  return `◐ (${labels.join(" / ")}): each look a different sheet (${seen.map((x) => x.split(" ")[0]).join(", ")}), „${labels[4]}” asks for the paper and lines colours, kept as own; Narzędzia: the tools hidden, shown again; Właściwości: the panel ${p0 ? "hidden" : "shown"}`;
});

// -------------------------------------------------------------------------- what is on the sheet, and its menus
// (The box's drawing - A3, 5:1, first angle: the front view a square at the top left, its width's dimension over
// it, the top view under it, the side view to its right, the isometric one at the right.)
const FV = { l: 294, r: 553, t: 152, b: 411 };
const BOT = [423, FV.b], LEFT = [FV.l, 300], RIGHT = [FV.r, 300], TOPE = [423, FV.t];
/** The drawing's notes, shapes (and dimensions put on) with their ids and kinds - read only. */
const anns = () => P().evaluate(() => { const d = (window.sg.app.store.doc.drawings ?? [])[0] ?? {}; return [...(d.shapes ?? []).map((s) => [s.id, s.kind]), ...(d.notes ?? []).map((n) => [n.id, "note"])]; });
/** One of them as kept (read only). */
const annOf = (id) => P().evaluate((id) => { const d = (window.sg.app.store.doc.drawings ?? [])[0] ?? {}; return [...(d.shapes ?? []), ...(d.notes ?? [])].find((x) => x.id === id) ?? null; }, id);
/** Where an item of the sheet is on the screen: its text's middle (else its box's), by its id. */
const at = (id) => P().evaluate((id) => { const g = document.querySelector(`.bim-sheet svg.bim-drawing-svg [data-ann="${id}"]`); if (!g) return null; const r = (g.querySelector("text") ?? g).getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; }, id);
/** A tool of the sheet's column: its group opened (unless open), the tool pressed. */
async function dtool(group, name) {
  const sub = (n) => P().locator("button.bim-dtool.sub:visible", { hasText: new RegExp(`^\\s*${n}\\s*$`) }).first();
  if (!(await sub(name).count()) && group !== name) {
    await click(P(), P().locator("button.bim-dtool:not(.sub)", { hasText: new RegExp(`^\\s*${group}\\s*$`) }).first());
    await sleep(400);
  }
  await click(P(), group === name ? P().locator("button.bim-dtool:not(.sub)", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first() : sub(name));
  await sleep(400);
}
/** Something put on by a tool: its presses, then the window it asks in OK'd as it is (Enter) or the words typed. */
async function place(group, name, picks, o = {}) {
  const before = new Set((await anns()).map((a) => a[0]));
  await dtool(group, name);
  for (const p of picks) {
    await clickAt(P(), ...p);
    await sleep(500);
  }
  if (o.enter) {
    await P().keyboard.press("Enter");
    await sleep(600);
  }
  if (await P().locator(".dialog:visible").count()) {
    await P().keyboard.press("Enter");
    await sleep(600);
  } else if (await P().evaluate(() => document.activeElement?.isContentEditable || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? ""))) {
    await P().keyboard.type(o.words ?? "AB", { delay: 20 });
    await P().keyboard.press("Enter");
    await sleep(600);
  }
  // (Its tool still on - Esc ends it; off already, an Esc would close the drawing.)
  if (await P().locator("button.bim-dtool.on:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).count()) {
    await P().keyboard.press("Escape");
    await sleep(400);
  }
  check(await P().locator(".bim-sheet:visible").count(), "the drawing closed");
  const made = (await anns()).find((a) => !before.has(a[0]));
  check(made, `${name}: nothing was put on`);
  return made[0];
}
/** The right button on it: its list of properties. */
async function menuOf(id) {
  const p = await at(id);
  check(p, `${id} not on the sheet`);
  await clickAt(P(), ...p, { button: "right" });
  await sleep(500);
  check(await P().locator("#ctx-menu:visible").count(), "no list on the right button");
}
const rowText = (r) => r.innerText().then((s) => s.replace(/\s+/g, " ").replace(/^✓\s*/, "").trim());
/**
 * Every choice of its list: each group (Colour ›, Text height › …) opened and each of its rows picked in turn - each
 * must change the item, but the one it has -; the window "Edit…" opens (Esc); rows that do something at once
 * (Duplicate, Add bend, Flip …) pressed, then Ctrl+Z. All in Polish, no page error.
 */
async function walkMenu(id, o = {}) {
  await menuOf(id);
  const top = [];
  for (const r of await P().locator("#ctx-menu button.ctx-row:visible").all()) top.push({ text: await rowText(r), group: /ctx-group/.test((await r.getAttribute("class")) ?? "") });
  await P().keyboard.press("Escape");
  await sleep(300);
  const groups = [];
  const rows = [];
  const unchanged = [];
  let en = "";
  for (const g of top.filter((x) => x.group && !(o.skipGroups ?? /^$/).test(x.text))) {
    const name = g.text.replace(/\s*\d+\s*›$/, "");
    let k = 0;
    const picked = [];
    for (;;) {
      await menuOf(id);
      await click(P(), P().locator("#ctx-menu button.ctx-row.ctx-group:visible", { hasText: new RegExp(`^\\s*${name}(?!\\p{L})`, "u") }).first());
      await sleep(350);
      const inner = P().locator("#ctx-menu button.ctx-row.ctx-inner:visible");
      const n = await inner.count();
      en ||= await englishIn("#ctx-menu");
      if (k >= n) break;
      const r = inner.nth(k);
      const label = await rowText(r);
      const was = /^\s*✓/.test(await r.innerText()) || /\bon\b/.test((await r.getAttribute("class")) ?? "");
      // (Its own colour: the system's colour picker - not driven here.)
      if (/^Inny kolor/.test(label)) {
        await P().keyboard.press("Escape");
        await sleep(250);
        picked.push(`${label} (not driven)`);
        k++;
        continue;
      }
      const a = JSON.stringify(await annOf(id)) + (await dj());
      await click(P(), r);
      await sleep(400);
      // (Its own value - "Other height…": a window asks; 6 typed over what it shows, Enter.)
      // (Once 6, the list has a 6 mm row of its own, and this is asked again: 9 then.)
      if (await P().locator(".dialog:visible").count()) {
        en ||= await englishIn(".dialog");
        const shown = await P().evaluate(() => document.activeElement?.value ?? document.activeElement?.textContent ?? "");
        await P().keyboard.type(String(shown).trim() === "6" ? "9" : "6");
        await P().keyboard.press("Enter");
        await sleep(400);
      }
      if (await P().locator("#ctx-menu:visible").count()) {
        await P().keyboard.press("Escape");
        await sleep(250);
      }
      const b = JSON.stringify(await annOf(id)) + (await dj());
      if (a === b && !was) unchanged.push(`${name}: ${label}`);
      picked.push(label);
      k++;
    }
    groups.push(`${name} (${picked.length}): ${picked.join(" / ")}`);
  }
  for (const r of top.filter((x) => !x.group && !(o.skip ?? /^$/).test(x.text))) {
    const label = r.text.replace(/\s+(Enter|Del|Ctrl\+\w)$/, "");
    const a = await dj();
    await menuOf(id);
    await click(P(), P().locator("#ctx-menu button.ctx-row:visible", { hasText: label }).first());
    await sleep(600);
    let how = "";
    if (await P().locator(".dialog:visible").count()) {
      en ||= await englishIn(".dialog");
      await P().keyboard.press("Escape");
      await sleep(400);
      how = "window, Esc";
    } else if (await P().evaluate(() => document.activeElement?.isContentEditable)) {
      await P().keyboard.press("Escape");
      await sleep(400);
      how = "its text in a box, Esc";
    } else if (await P().locator("#ctx-menu:visible").count()) {
      await P().keyboard.press("Escape");
      await sleep(250);
    }
    const b = await dj();
    if (a !== b) {
      await P().keyboard.press("Control+z");
      await sleep(700);
      how ||= (await dj()) === a ? "changed, Ctrl+Z back" : "changed, Ctrl+Z NOT back";
      if (/NOT back/.test(how)) unchanged.push(`${label}: Ctrl+Z did not take it back`);
    }
    rows.push(`${label}${how ? ` (${how})` : a === b ? " (no change)" : ""}`);
  }
  const e = await st();
  check(!e.errors.length, `errors: ${e.errors.join("; ")}`);
  check(await P().locator(".bim-sheet:visible").count(), "the drawing closed");
  return { groups, rows, unchanged, en, top: top.map((x) => x.text) };
}
const sayMenu = (m) => `${m.groups.join(" | ")}${m.rows.length ? ` || ${m.rows.join(", ")}` : ""}`;
/** A double press on it (as a hand double-clicks): the window or the box its editing opens. */
async function dbl(id) {
  const p = await at(id);
  check(p, `${id} not on the sheet`);
  await P().mouse.move(p[0], p[1], { steps: 4 });
  await P().mouse.dblclick(p[0], p[1]);
  await sleep(800);
  return P().evaluate(() => (document.querySelector(".dialog:not([hidden])")?.getClientRects().length ? `window "${document.querySelector(".dialog .panel-title")?.innerText}"` : document.activeElement?.isContentEditable ? "its text in a box" : ""));
}

// ------------------------------------------------------------------------------------------------ 568-
await item(568, "Rysunek › Wymiar – pasek: Odległość, ⋯ Wysokość tekstu, Usuń", async () => {
  await drawing();
  const id = "overall-width";
  const p = await at(id);
  await clickAt(P(), ...p);
  await sleep(600);
  const bar = () => P().locator(".bim-dhint:visible").innerText().catch(() => "");
  check(/Odległość/.test(await bar()), `no dimension bar: ${await bar()}`);
  const a = await dj();
  const off = P().locator(".bim-dhint:visible").locator('[role="textbox"], input').first();
  await click(P(), off);
  await P().keyboard.press("Control+a");
  await P().keyboard.type("15");
  await P().keyboard.press("Enter");
  await sleep(700);
  const b = await dj();
  check(a !== b, "Odległość 15 changed nothing");
  // ⋯: the same list as the right button.
  await click(P(), P().locator(".bim-dhint:visible button", { hasText: /^\s*⋯\s*$/ }).first());
  await sleep(400);
  const fromDots = await P().locator("#ctx-menu button.ctx-row:visible").count();
  await P().keyboard.press("Escape");
  await sleep(300);
  const m = await walkMenu(id, { skip: /^Usuń|^Tekst i tolerancja/ });
  check(!m.en, `English: ${m.en}`);
  check(!m.unchanged.length, `no change: ${m.unchanged.join("; ")}`);
  await clickAt(P(), ...(await at(id)));
  await sleep(500);
  const c = await dj();
  await click(P(), P().locator(".bim-dhint:visible button", { hasText: /^\s*Usuń\s*$/ }).first());
  await sleep(700);
  const gone = !(await at(id));
  await P().keyboard.press("Control+z");
  await sleep(800);
  const back = (await dj()) === c;
  check(gone && back, `Usuń: gone ${gone}, Ctrl+Z back ${back}`);
  return `Odległość 15 Enter: moved; ⋯ = the right button's list (${fromDots} rows); ${sayMenu(m)}; Usuń: gone, Ctrl+Z back`;
});
await item(569, "Rysunek › Wymiar – Tekst i tolerancja: każda tolerancja", async () => {
  await drawing();
  const id = "overall-width";
  // (Its words, and the lines round them: a basic dimension is the same words in a frame.)
  const text = () => P().evaluate((id) => { const g = document.querySelector(`.bim-sheet svg [data-ann="${id}"]`); return g ? `${g.textContent.replace(/\s+/g, " ").trim()} [${g.querySelectorAll("rect, polygon, path, line").length} lines]` : ""; }, id);
  const seen = [];
  let en = "";
  let kinds = [];
  for (let k = 0; ; k++) {
    const how = await dbl(id);
    check(/Tekst wymiaru/.test(how), `a double press opened ${how || "nothing"}`);
    en ||= await englishIn(".dialog");
    const tol = P().locator(".dialog:visible label", { hasText: /^\s*Tolerancja/ }).locator("button.sg-select").first();
    await click(P(), tol);
    await sleep(300);
    const rows = P().locator(".sg-select-list button.sg-select-row:visible");
    if (!kinds.length) for (const r of await rows.all()) kinds.push(await rowText(r));
    if (k >= kinds.length) {
      await P().keyboard.press("Escape");
      await sleep(250);
      if (await P().locator(".dialog:visible").count()) await click(P(), P().locator(".dialog:visible .panel-buttons button").first());
      break;
    }
    await click(P(), rows.nth(k));
    await sleep(300);
    // (The values it may need: upper and lower, a fit class - typed in the boxes it has.)
    const fill = async (label, v) => {
      const f = P().locator(".dialog:visible label", { hasText: new RegExp(`^\\s*${label}`) }).locator('[role="textbox"], .text-field, input').first();
      if (!(await f.count()) || !(await f.isVisible())) return;
      await click(P(), f);
      await P().keyboard.press("Control+a");
      await P().keyboard.type(v);
    };
    if (!k) await fill("Przed wartością", "2×");
    await fill("Górna", "0.1");
    await fill("Dolna", "-0.05");
    await fill("Klasa pasowania", "H7");
    await click(P(), P().locator(".dialog:visible .panel-buttons button.primary").first());
    await sleep(700);
    seen.push(`${kinds[k]}: "${await text()}"`);
  }
  check(!en, `English: ${en}`);
  const texts = seen.map((s) => s.split(": ").slice(1).join(": "));
  check(new Set(texts).size === texts.length && /2×/.test(texts[0]), `the same text for two kinds: ${seen.join("; ")}`);
  return `each kind gives its own text: ${seen.join("; ")}`;
});
await item(570, "Rysunek › Notatka – pasek A−/A+, dwuklik, menu (każda opcja)", async () => {
  await drawing();
  const id = await place("Notatka", "Notatka", [[650, 640]]);
  const p0 = await at(id);
  check(p0, `the note ${id} not on the sheet: ${await P().evaluate(() => [...document.querySelectorAll(".bim-sheet svg [data-ann]")].map((g) => g.dataset.ann).join(", "))}`);
  await clickAt(P(), ...p0);
  await sleep(500);
  await click(P(), P().locator(".bim-dhint:visible button", { hasText: /^\s*A\+\s*$/ }).first());
  await sleep(400);
  const h1 = JSON.stringify(await annOf(id));
  await click(P(), P().locator(".bim-dhint:visible button", { hasText: /^\s*A−\s*$/ }).first());
  await sleep(400);
  const h2 = JSON.stringify(await annOf(id));
  check(h1 !== h2, "A+ and A− changed nothing");
  await click(P(), P().locator(".bim-dhint:visible button", { hasText: /^\s*Gotowe\s*$/ }).first());
  await sleep(400);
  const how = await dbl(id);
  check(/box/.test(how), `a double press opened ${how || "nothing"}`);
  await P().keyboard.press("End");
  await P().keyboard.type("CD");
  await P().keyboard.press("Enter");
  await sleep(600);
  const words = (await annOf(id)).text;
  check(/ABCD/.test(words), `its words: ${words}`);
  const m = await walkMenu(id, { skip: /^Usuń/ });
  check(!m.en, `English: ${m.en}`);
  check(!m.unchanged.length, `no change: ${m.unchanged.join("; ")}`);
  return `A+ / A− change its height; a double press: its words in a box, "CD" typed (${words}); ${sayMenu(m)}`;
});
await item(571, "Rysunek › Odnośnik – menu (każda opcja)", async () => {
  await drawing();
  const id = await place("Opisy", "Odnośnik", [[RIGHT[0], 250], [700, 200]], { enter: true });
  const m = await walkMenu(id, { skip: /^Usuń/, skipGroups: /^Wyrównaj/ });
  check(!m.en, `English: ${m.en}`);
  check(!m.unchanged.length, `no change: ${m.unchanged.join("; ")}`);
  // Lined up: a second leader, then "W kolumnie z tym" / "W rzędzie z tym" on the first and a tap on the second -
  // the second's words go under / beside the first's.
  const id2 = await place("Opisy", "Odnośnik", [[RIGHT[0], 350], [760, 420]], { enter: true });
  const ends = async () => [(await annOf(id)).pts.at(-1), (await annOf(id2)).pts.at(-1)];
  const lined = [];
  for (const [how, axis] of [["W kolumnie z tym", 0], ["W rzędzie z tym", 1]]) {
    await menuOf(id);
    await click(P(), P().locator("#ctx-menu button.ctx-row.ctx-group:visible", { hasText: /^\s*Wyrównaj/ }).first());
    await sleep(300);
    await click(P(), P().locator("#ctx-menu button.ctx-row.ctx-inner:visible", { hasText: how }).first());
    await sleep(400);
    await clickAt(P(), ...(await at(id2)));
    await sleep(600);
    const [e1, e2] = await ends();
    check(Math.abs(e1[axis] - e2[axis]) < 0.01, `${how}: ends ${JSON.stringify(e1)} / ${JSON.stringify(e2)}`);
    lined.push(how);
    if (await P().locator(".bim-dhint:visible button", { hasText: /^\s*Gotowe\s*$/ }).count()) await click(P(), P().locator(".bim-dhint:visible button", { hasText: /^\s*Gotowe\s*$/ }).first());
    await sleep(300);
  }
  // Dodaj strzałkę: a tap where the new arrow points - the leader one arrow more.
  const more0 = ((await annOf(id)).more ?? []).length;
  await menuOf(id);
  await click(P(), P().locator("#ctx-menu button.ctx-row:visible", { hasText: /^\s*Dodaj strzałkę/ }).first());
  await sleep(400);
  await clickAt(P(), 620, 330);
  await sleep(600);
  const more1 = ((await annOf(id)).more ?? []).length;
  check(more1 === more0 + 1, `Dodaj strzałkę: arrows ${more0} → ${more1}`);
  return `${sayMenu(m)} | Wyrównaj odnośniki: ${lined.join(", ")} - a second leader's words lined up with the first's | Dodaj strzałkę: a tap - one arrow more`;
});
/** A symbol's window opened by a double press: each choice of one of its lists picked and OK'd - each kept. */
async function symbolChoices(id, listLabel, title) {
  const out = [];
  let en = "";
  let names = [];
  const same = [];
  for (let k = 0; ; k++) {
    const how = await dbl(id);
    check(new RegExp(title).test(how), `a double press opened ${how || "nothing"}`);
    en ||= await englishIn(".dialog");
    await click(P(), P().locator(".dialog:visible label", { hasText: new RegExp(`^\\s*${listLabel}`) }).locator("button.sg-select").first());
    await sleep(300);
    const rows = P().locator(".sg-select-list button.sg-select-row:visible");
    if (!names.length) for (const r of await rows.all()) names.push(await rowText(r));
    if (k >= names.length) {
      await P().keyboard.press("Escape");
      await sleep(250);
      if (await P().locator(".dialog:visible").count()) await click(P(), P().locator(".dialog:visible .panel-buttons button").first());
      await sleep(300);
      break;
    }
    const was = /^\s*✓/.test(await rows.nth(k).innerText());
    const a = JSON.stringify(await annOf(id));
    await click(P(), rows.nth(k));
    await sleep(250);
    en ||= await englishIn(".dialog");
    await click(P(), P().locator(".dialog:visible .panel-buttons button.primary").first());
    await sleep(500);
    if (!was && a === JSON.stringify(await annOf(id))) same.push(names[k]);
    out.push(names[k]);
  }
  check(!en, `English: ${en}`);
  check(!same.length, `not kept: ${same.join(", ")}`);
  check(await P().locator(".bim-sheet:visible").count(), "the drawing closed");
  return `${listLabel} (${out.length}): ${out.join(" / ")}`;
}
await item(572, "Rysunek › Chropowatość – okno (każda obróbka, dookoła) i menu", async () => {
  await drawing();
  const id = await place("Symbole", "Chropowatość", [BOT, [520, 450]]);
  const a = await symbolChoices(id, "Obróbka", "Chropowatość");
  const b = await symbolChoices(id, "Dookoła", "Chropowatość");
  const m = await walkMenu(id, { skip: /^Usuń|^Edytuj/ });
  check(!m.en && !m.unchanged.length, `English: ${m.en}; no change: ${m.unchanged.join("; ")}`);
  return `${a}; ${b}; menu: ${sayMenu(m)}`;
});
await item(573, "Rysunek › Ramka tolerancji – każdy rodzaj tolerancji, pole kołowe", async () => {
  await drawing();
  const id = await place("Symbole", "Ramka tolerancji", [LEFT, [250, 600]]);
  const a = await symbolChoices(id, "Rodzaj tolerancji", "Ramka tolerancji");
  const b = await symbolChoices(id, "Pole kołowe", "Ramka tolerancji");
  return `${a}; ${b}`;
});
await item(574, "Rysunek › Symbol spoiny – każda spoina, strona, dookoła, montażowa", async () => {
  await drawing();
  const id = await place("Symbole", "Symbol spoiny", [RIGHT, [650, 560]]);
  const out = [];
  // (The kind of weld last: some kinds have no side.)
  for (const l of ["Bok", "Dookoła", "Spoina montażowa", "Spoina"]) out.push(await symbolChoices(id, l, "Symbol spoiny"));
  const m = await walkMenu(id, { skip: /^Usuń|^Edytuj/ });
  check(!m.en && !m.unchanged.length, `English: ${m.en}; no change: ${m.unchanged.join("; ")}`);
  return `${out.join("; ")}; menu: ${sayMenu(m)}`;
});
await item(575, "Rysunek › Baza – litera wpisana od razu, Esc", async () => {
  await drawing();
  const before = new Set((await anns()).map((a) => a[0]));
  await dtool("Symbole", "Baza");
  await clickAt(P(), ...TOPE);
  await sleep(500);
  await clickAt(P(), 480, 470);
  await sleep(700);
  check(await P().locator(".dialog:visible").count(), "no window for its letter");
  // (As a hand does: the letter typed at once, Enter.)
  await P().keyboard.type("B");
  await P().keyboard.press("Enter");
  await sleep(600);
  const made = (await anns()).find((a) => !before.has(a[0]));
  const letter = made && (await annOf(made[0])).text;
  check(letter === "B", `its letter: ${letter}`);
  await clickAt(P(), ...TOPE);
  await sleep(500);
  await clickAt(P(), 520, 470);
  await sleep(700);
  const open = await P().locator(".dialog:visible").count();
  await P().keyboard.press("Escape");
  await sleep(500);
  const closed = !(await P().locator(".dialog:visible").count());
  const sheet = await P().locator(".bim-sheet:visible").count();
  if (await P().locator("button.bim-dtool.sub.on:visible").count()) await P().keyboard.press("Escape");
  check(open && closed && sheet, `the next one's window: open ${open}, Esc closed it ${closed}, the drawing ${sheet ? "open" : "closed"}`);
  return `"B" typed at once, Enter: the datum is B; the next one's window: Esc closes it, the drawing stays`;
});
await item(576, "Rysunek › Chmurka rewizji – Prostokątna, Wielokątna, Odręcznie, każdy łuk", async () => {
  await drawing();
  const clouds = () => anns().then((a) => a.filter((x) => x[1] === "cloud").map((x) => x[0]));
  const barList = (title) => P().locator(`.bim-dhint:visible button.sg-select[title^="${title}"]`).first();
  const pick = async (title, k) => {
    await click(P(), barList(title));
    await sleep(300);
    const rows = P().locator(".sg-select-list button.sg-select-row:visible");
    const n = await rows.count();
    const name = await rowText(rows.nth(k));
    await click(P(), rows.nth(k));
    await sleep(300);
    return [name, n];
  };
  await dtool("Opisy", "Chmurka rewizji");
  const done = [];
  let en = await englishIn(".bim-dhint");
  // Each way to draw it, each its own way: two corners; points and Enter; a drag.
  for (let k = 0; k < 3; k++) {
    const [how] = await pick("Jak rysować", k);
    const n0 = (await clouds()).length;
    if (k === 0) {
      await clickAt(P(), 610, 560);
      await sleep(300);
      await clickAt(P(), 760, 680);
    } else if (k === 1) {
      for (const q of [[620, 480], [760, 480], [700, 560]]) {
        await clickAt(P(), ...q);
        await sleep(250);
      }
      await P().keyboard.press("Enter");
    } else {
      await P().mouse.move(330, 760, { steps: 3 });
      await P().mouse.down();
      for (const q of [[380, 740], [430, 770], [420, 810], [350, 800]]) await P().mouse.move(...q, { steps: 6 });
      await P().mouse.up();
    }
    await sleep(700);
    const n1 = (await clouds()).length;
    check(n1 === n0 + 1, `${how}: no cloud (${n0} → ${n1})`);
    done.push(how);
  }
  // Each arc's length: the next cloud drawn with it, its arcs as set.
  const arcs = [];
  await pick("Jak rysować", 0);
  for (let k = 0; ; k++) {
    const [name, n] = await pick("Długość każdego łuku", k);
    const n0 = (await clouds()).length;
    await clickAt(P(), 900 + k * 10, 300 + k * 30);
    await sleep(250);
    await clickAt(P(), 1000 + k * 10, 330 + k * 30);
    await sleep(500);
    const ids = await clouds();
    check(ids.length === n0 + 1, `${name}: no cloud`);
    arcs.push(`${name} → ${JSON.stringify((await annOf(ids[ids.length - 1])).arc ?? "-")}`);
    if (k + 1 >= n) break;
  }
  en ||= await englishIn(".bim-dhint");
  await P().keyboard.press("Escape");
  await sleep(400);
  // A double press on a cloud: its tag (the revision letter) asked.
  const how = await dbl((await clouds())[0]);
  en ||= await englishIn(".dialog");
  if (/window/.test(how)) {
    await P().keyboard.press("Escape");
    await sleep(300);
  }
  check(!en, `English: ${en}`);
  check(/window/.test(how), `a double press on a cloud opened ${how || "nothing"}`);
  return `${done.join(", ")} - each drew a cloud; arcs: ${arcs.join(", ")}; a double press: ${how}`;
});
await item(577, "Rysunek › Widok – zaznaczenie, Usuń, prawy przycisk (Przerwij, Przytnij)", async () => {
  await drawing();
  const views = () => P().evaluate(() => [...document.querySelectorAll(".bim-sheet svg [data-view]")].length);
  await clickAt(P(), 1072, 400);
  await sleep(600);
  const bar = await P().locator(".bim-dhint:visible").innerText();
  check(/Widok izometryczny/.test(bar), `bar: ${bar}`);
  const v0 = await views();
  await click(P(), P().locator(".bim-dhint:visible button", { hasText: /^\s*Usuń\s*$/ }).first());
  await sleep(800);
  const v1 = await views();
  await P().keyboard.press("Control+z");
  await sleep(900);
  const v2 = await views();
  check(v1 === v0 - 1 && v2 === v0, `views ${v0} → Usuń ${v1} → Ctrl+Z ${v2}`);
  const tools = [];
  for (const name of ["Przerwij widok", "Przytnij widok"]) {
    await clickAt(P(), FV.l, 281, { button: "right" });
    await sleep(500);
    await click(P(), P().locator("#ctx-menu button.ctx-row:visible", { hasText: name }).first());
    await sleep(500);
    const hint = await P().locator(".bim-dhint:visible").innerText().catch(() => "");
    // (Its tool on: the bar asks for what it needs, not the sheet's own hint.)
    const on = hint && !/^Przeciągnij wymiar/.test(hint);
    tools.push(`${name}: ${on ? "its tool on" : "?"} („${hint.split("\n")[0].slice(0, 60)}…”)`);
    await P().keyboard.press("Escape");
    await sleep(400);
    check(on, `${name}: its tool not on`);
  }
  check(await P().locator(".bim-sheet:visible").count(), "the drawing closed");
  return `the isometric view picked („Widok izometryczny”, Usuń, Gotowe): Usuń takes it off, Ctrl+Z back; right button on the front view: ${tools.join("; ")}`;
});
await item(578, "Rysunek › Przybliżenie: −, 100%, +, dwuklik na papierze", async () => {
  await drawing();
  const z = () => P().locator(".bim-dzoom .bim-dzoom-fit").innerText().then((s) => s.trim());
  const z0 = await z();
  await click(P(), P().locator(".bim-dzoom button.bim-dzoom-btn").last());
  await sleep(400);
  const z1 = await z();
  await click(P(), P().locator(".bim-dzoom button.bim-dzoom-btn").first());
  await sleep(400);
  await click(P(), P().locator(".bim-dzoom button.bim-dzoom-btn").first());
  await sleep(400);
  const z2 = await z();
  await click(P(), P().locator(".bim-dzoom .bim-dzoom-fit"));
  await sleep(400);
  const z3 = await z();
  await P().mouse.move(700, 700, { steps: 3 });
  await P().mouse.dblclick(700, 700);
  await sleep(600);
  const z4 = await z();
  check(parseInt(z1) > parseInt(z0) && parseInt(z2) < parseInt(z1) && z3 === z0 && parseInt(z4) > parseInt(z3), `${z0} → + ${z1} → −− ${z2} → fit ${z3} → double press ${z4}`);
  return `${z0} → + ${z1} → − − ${z2} → ${z0} (fit) ${z3} → a double press on the paper ${z4}`;
});
await item(579, "Rysunek › Właściwości – Zmiany › Dodaj zmianę", async () => {
  await drawing();
  // (The title block with the changes: each change a row of it.)
  await click(P(), P().locator(`${props} label`, { hasText: /^\s*Tabliczka rysunkowa/ }).locator("button.sg-select").first());
  await sleep(300);
  await click(P(), P().locator(".sg-select-list button.sg-select-row:visible", { hasText: /^\s*Tabliczka ze zmianami/ }).first());
  await sleep(800);
  const revs = () => P().evaluate(() => (((window.sg.app.store.doc.drawings ?? [])[0] ?? {}).revisions ?? []).length);
  const r0 = await revs();
  await click(P(), P().locator(`${props} button:visible`, { hasText: /^\s*Dodaj zmianę\s*$/ }).first());
  await sleep(800);
  let asked = "";
  if (await P().locator(".dialog:visible").count()) {
    asked = await P().locator(".dialog:visible .panel-title").innerText().catch(() => "");
    const en = await englishIn(".dialog");
    check(!en, `English: ${en}`);
    // (Its letter first - A, as offered -, then what changed.)
    await P().keyboard.press("Tab");
    await P().keyboard.type("Nowy otwór");
    await P().keyboard.press("Enter");
    await sleep(700);
  } else {
    const f = P().locator(`${props} [role="textbox"]:visible, ${props} .text-field:visible`).last();
    await click(P(), f);
    await P().keyboard.type("Nowy otwór");
    await P().keyboard.press("Tab");
    await sleep(700);
  }
  const r1 = await revs();
  const t = await sheetText();
  const en = await englishIn(props);
  check(!en, `English: ${en}`);
  check(r1 === r0 + 1 && /Nowy otwór/.test(t), `changes ${r0} → ${r1}; in the title block: ${/Nowy otwór/.test(t)}`);
  return `Tabliczka ze zmianami; Dodaj zmianę${asked ? ` (window „${asked}”)` : ""}: changes ${r0} → ${r1}, „Nowy otwór” in the title block`;
});
const PNG = (() => {
  const dir = mkdtempSync(join(tmpdir(), "sg-img-"));
  const f = join(dir, "kwadrat.png");
  // (A 2 × 2 PNG: red, green, blue, white.)
  writeFile(f, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDwn4GBgYEBAA3vAf+0nQ2VAAAAAElFTkSuQmCC", "base64"));
  return f;
})();
await item(580, "Rysunek › Obraz – wstaw obraz z pliku", async () => {
  await drawing();
  const imgs = () => P().evaluate(() => (((window.sg.app.store.doc.drawings ?? [])[0] ?? {}).images ?? []).length);
  const i0 = await imgs();
  const chooser = P().waitForEvent("filechooser", { timeout: 8000 }).catch(() => null);
  await dtool("Obraz", "Obraz");
  let fc = await chooser;
  if (!fc) {
    const c2 = P().waitForEvent("filechooser", { timeout: 8000 }).catch(() => null);
    await clickAt(P(), 650, 640);
    fc = await c2;
  }
  check(fc, "no file asked for");
  await fc.setFiles(PNG);
  await sleep(1500);
  if (await P().locator(".bim-dhint:visible").count() && (await imgs()) === i0) {
    await clickAt(P(), 650, 640);
    await sleep(1000);
  }
  const i1 = await imgs();
  if (await P().locator("button.bim-dtool.on:visible", { hasText: /^\s*Obraz\s*$/ }).count()) await P().keyboard.press("Escape");
  check(i1 === i0 + 1, `pictures ${i0} → ${i1}`);
  return `a PNG picked in the file window: pictures on the sheet ${i0} → ${i1}`;
});
await item(581, "Rysunek › Usuń (narzędzie) i Drukuj / PDF wszystkich", async () => {
  await drawing();
  const id = await place("Notatka", "Notatka", [[650, 640]]);
  // (Usuń in the column: what is picked taken off - greyed with nothing picked.)
  const off0 = await P().locator("button.bim-dtool:not(.sub)", { hasText: /^\s*Usuń\s*$/ }).first().isDisabled();
  await clickAt(P(), ...(await at(id)));
  await sleep(500);
  await click(P(), P().locator("button.bim-dtool:not(.sub)", { hasText: /^\s*Usuń\s*$/ }).first());
  await sleep(700);
  const gone = !(await annOf(id));
  check(off0 && gone, `Usuń: greyed with nothing picked ${off0}; the picked note gone ${gone}`);
  // Drukuj / PDF wszystkich: the system's print window, with every sheet a page - watched (read only): the pages it
  // puts up for printing, counted. (The system's window itself is not there in a browser without a screen.)
  await click(P(), P().locator('.bim-sheet button.bim-dsheets-act:visible[title^="Nowy rysunek"]').first());
  await sleep(1500);
  if (await P().locator(".dialog:visible").count()) {
    await click(P(), P().locator(".dialog:visible .panel-buttons button.primary").first());
    await sleep(2000);
  }
  const sheets = await dcount();
  await P().evaluate(() => {
    window.__sgPrinted = [];
    new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.classList?.contains("bim-drawing-print")) window.__sgPrinted.push(n.children.length); }).observe(document.body, { childList: true });
  });
  await click(P(), P().locator('.bim-sheet button.bim-dsheets-act:visible[title^="Drukuj / PDF wszystkich"]').first());
  await sleep(2500);
  const printed = await P().evaluate(() => window.__sgPrinted);
  check(printed.length === 1 && printed[0] === sheets, `pages put up for printing: ${JSON.stringify(printed)} (drawings ${sheets})`);
  check(await P().locator(".bim-sheet:visible").count(), "the drawing closed");
  return `Usuń: greyed with nothing picked, the picked note taken off; Drukuj / PDF wszystkich (with ${sheets} drawings): ${printed[0]} pages put up for the print window`;
});

// ------------------------------------------------------------------------------------------------ the end
const failed = t.finish([]);
writeFileSync(join(SHOTS, ONLY.length ? `drawing-14-only-${ONLY.join("-")}-results.json` : "drawing-14-results.json"), JSON.stringify({ results, blocked: [...new Set(blocked)] }, null, 1));
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
