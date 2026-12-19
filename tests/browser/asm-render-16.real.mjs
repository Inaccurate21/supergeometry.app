/**
 * Second round of tests, batch 16 (TESTY-2.md, items 591-): Assemblies and Render in depth - beyond each window opened
 * and read for Polish (batch 13): a joint of each kind with its own values, limits, flip and delete; the Assemblies
 * card (the joints' list, explode, the part that stays put, stop at contact, key poses); Render's shots (added each
 * way, ticked, renamed, deleted), a picture rendered and saved, the gallery, the ticked shots in one ZIP and the
 * turntable's pictures. Each on a fresh page, by real clicks; the app's state read only.
 *
 *   node tests/browser/asm-render-16.real.mjs          (SG_ONLY=592,595 runs those alone)
 */
import { writeFileSync, readFileSync, mkdtempSync, writeFileSync as writeFile } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("asm-render-16");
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
      await P().screenshot({ path: join(SHOTS, `asmrender16-fail-${nr}.png`) }).catch(() => {});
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
async function tap3(x, y, z) {
  const [sx, sy] = await w2s(x, y, z);
  await clickAt(P(), sx, sy);
  await sleep(600);
}
/** A word of the bottom line (its capitals are the style's: matched in any case). */
const sw = (re) => P().locator("button.sn-word:visible", { hasText: re }).first();
const words = () => P().evaluate(() => [...document.querySelectorAll("button.sn-word, button.sn-verb")].filter((b) => b.getClientRects().length).map((b) => b.innerText.replace(/\s+/g, " ").trim()).join(" / "));
/** A value of the bottom line typed: its word pressed, the number typed over it, Enter. */
async function typeValue(re, v) {
  await click(P(), sw(re));
  await sleep(300);
  await P().keyboard.press("Control+a");
  await P().keyboard.type(String(v));
  await P().keyboard.press("Enter");
  await sleep(700);
}
/** A choice of the bottom line: its word pressed, the option picked in its list. */
async function choose(re, option) {
  await click(P(), sw(re));
  await sleep(400);
  await click(P(), P().locator(".sn-sheet button:visible, .sn-choice:visible", { hasText: new RegExp(`^\\s*${option}\\s*$`) }).first());
  await sleep(700);
}
const doc = () => P().evaluate(() => ({ joints: JSON.parse(JSON.stringify(window.sg.app.store.doc.joints ?? [])), pose: JSON.parse(JSON.stringify(window.sg.app.store.doc.pose ?? {})) }));
/** Two boxes (the second 30 mm along x), Assemblies open, a joint between their tops. */
async function jointDesk() {
  await desk();
  await box({ "Środek: w poprzek": 30 });
  await more("BIM", "Złożenia");
  await click(P(), P().locator("button:visible, .sn-word:visible", { hasText: /Dodaj złącze/ }).first());
  await sleep(700);
  await tap3(3, 4, 20);
  await tap3(33, 4, 20);
  const d = await doc();
  check(d.joints.length === 1, `no joint made: ${await words()}`);
  return d.joints[0];
}

await item(591, "Złożenia – Dodaj złącze, jego tytuł, każdy rodzaj z własnymi wartościami", async () => {
  const j = await jointDesk();
  const title = (await words()).split(" / ")[0];
  const toast = await P().evaluate(() => [...document.querySelectorAll(".toast, #toast, [class*=toast]")].filter((e) => e.getClientRects().length).map((e) => e.innerText.trim()).join(" | "));
  check(/^Złącze 1: Bryła 1 i Bryła 2/.test(title), `the card's title: ${title}`);
  const kinds = [["Sztywne", "fixed", []], ["Zawias", "hinge", [/Kąt/i]], ["Suwak", "slide", [/Odległość/i]], ["Śruba", "screw", [/Kąt/i, /Skok/i, /Lewoskrętny/]], ["Walcowe", "cylinder", [/Kąt/i, /Suwak/i]], ["Sworzeń w rowku", "pinSlot", [/Kąt/i, /Wzdłuż rowka/i, /Kierunek rowka/]], ["Płaskie", "planar", [/Kąt/i, /Przesuw X/i, /Przesuw Y/i]], ["Kuliste", "ball", [/Kąt/i, /Pochylenie X/i, /Pochylenie Y/i]]];
  const out = [];
  let en = "";
  for (const [name, type, values] of kinds) {
    await choose(/Rodzaj/i, name);
    const w = await words();
    const kept = (await doc()).joints[0].type;
    const missing = values.filter((re) => !re.test(w));
    check(kept === type && !missing.length, `${name}: kept as ${kept}; missing ${missing.join(", ")} in ${w}`);
    out.push(`${name}: ${w.split(" / ").slice(2).filter((x) => !/Usuń złącze|Odwróć|Granice/.test(x)).join(", ") || "-"}`);
    en ||= await englishIn("button.sn-word");
  }
  check(!en, `English: ${en}`);
  return `the card: „${title}”; the message: „${toast}”; ${out.join("; ")}`;
});

await item(592, "Złącze – wartość, granice, Odwróć, skok i lewoskrętny, Usuń złącze", async () => {
  const j = await jointDesk();
  const val = async () => (await doc()).pose.values?.[j.id];
  await choose(/Rodzaj/i, "Suwak");
  await typeValue(/Odległość/i, 10);
  const v1 = await val();
  await click(P(), sw(/^\s*Granice\s*$/i));
  await sleep(500);
  const lim = await words();
  await typeValue(/Do punktu/i, 5);
  const v2 = await val();
  const jj = (await doc()).joints[0];
  // (The value kept is the one typed; the part stands within the limits - read off the card.)
  const shownV = (await words()).match(/Odległość ([^/]+)/i)?.[1]?.trim() ?? "?";
  check(v1 === 10 && /Z punktu/i.test(lim) && jj.max === 5, `Odległość 10 → ${v1}; limits ${JSON.stringify({ min: jj.min, max: jj.max })}, the card then ${shownV}`);
  const ax0 = JSON.stringify((await doc()).joints[0].axis);
  await click(P(), sw(/^\s*Odwróć\s*$/i));
  await sleep(600);
  const ax1 = JSON.stringify((await doc()).joints[0].axis);
  check(ax0 !== ax1, `Odwróć: axis ${ax0} → ${ax1}`);
  await choose(/Rodzaj/i, "Zawias");
  await typeValue(/Kąt/i, 90);
  const a90 = await val();
  await choose(/Rodzaj/i, "Śruba");
  await typeValue(/Skok/i, 2);
  const pitch = (await doc()).joints[0].pitch;
  const l0 = JSON.stringify((await doc()).joints[0]);
  await click(P(), sw(/Lewoskrętny/i));
  await sleep(500);
  const l1 = JSON.stringify((await doc()).joints[0]);
  check(a90 === 90 && pitch === 2 && l0 !== l1, `Kąt 90 → ${a90}; Skok 2 → ${pitch}; Lewoskrętny changed ${l0 !== l1}`);
  await click(P(), sw(/Usuń złącze/i));
  await sleep(700);
  const n1 = (await doc()).joints.length;
  await P().keyboard.press("Control+z");
  await sleep(800);
  const n2 = (await doc()).joints.length;
  check(n1 === 0 && n2 === 1, `Usuń złącze: joints ${n1}, Ctrl+Z ${n2}`);
  return `Suwak: Odległość 10 → pose ${v1}; Granice (Z punktu / Do punktu): Do punktu 5 → ${JSON.stringify({ min: jj.min, max: jj.max })}, the card shows Odległość ${shownV}; Odwróć: the axis turned; Zawias: Kąt 90 → ${a90}; Śruba: Skok 2, Lewoskrętny; Usuń złącze, Ctrl+Z back`;
});

await item(593, "Złożenia – karta: lista złączy, Rozbij, Stoi w miejscu, Zatrzymaj przy kontakcie, pozy kluczowe", async () => {
  const j = await jointDesk();
  await click(P(), P().locator("button.sn-end-btn:visible[title='Gotowe']").first());
  await sleep(700);
  const main = await words();
  check(/Złącze 1 · Suwak/.test(main), `the joints' list: ${main}`);
  const out = [`list: „Złącze 1 · Suwak”`];
  const d0 = JSON.stringify(await P().evaluate(() => window.sg.app.store.doc.pose ?? {}));
  await typeValue(/Rozbij/i, 50);
  const d1 = JSON.stringify(await P().evaluate(() => window.sg.app.store.doc.pose ?? {}));
  const ex = await words();
  out.push(`Rozbij 50%: ${/50\s*%/.test(ex) ? "50%" : ex}`);
  await typeValue(/Rozbij/i, 0);
  // The part that stays put: each one picked.
  await click(P(), sw(/Stoi w miejscu/i));
  await sleep(400);
  const opts = (await P().locator(".sn-sheet button:visible, .sn-choice:visible").allInnerTexts()).map((x) => x.replace(/\s+/g, " ").trim()).filter((x) => /Bryła/.test(x) && !/Stoi w miejscu/i.test(x));
  await P().keyboard.press("Escape");
  await sleep(300);
  const grounds = [];
  for (const o of opts) {
    await choose(/Stoi w miejscu/i, o);
    grounds.push(`${o}: ${(await words()).match(/STOI W MIEJSCU ([^/]+)/i)?.[1]?.trim() ?? "?"}`);
  }
  check(opts.length >= 2, `Stoi w miejscu offers ${opts.join(", ")}`);
  out.push(`Stoi w miejscu: ${grounds.join(", ")}`);
  const c0 = JSON.stringify(await P().evaluate(() => window.sg.app.store.doc.pose ?? {}));
  await click(P(), sw(/Zatrzymaj przy kontakcie/i));
  await sleep(500);
  const c1 = JSON.stringify(await P().evaluate(() => window.sg.app.store.doc.pose ?? {}));
  const stopOn = await sw(/Zatrzymaj przy kontakcie/i).getAttribute("class");
  out.push(`Zatrzymaj przy kontakcie: ${c0 !== c1 || /\bon\b/.test(stopOn ?? "") ? "switched" : "pressed"}`);
  // Key poses: one, the joint moved, another - and what the card then offers.
  await click(P(), sw(/Dodaj pozę kluczową/i));
  await sleep(700);
  const k1 = await words();
  await click(P(), sw(/Złącze 1 · Suwak/));
  await sleep(600);
  await typeValue(/Odległość/i, 15);
  await click(P(), P().locator("button.sn-end-btn:visible[title='Gotowe']").first());
  await sleep(600);
  await click(P(), sw(/Dodaj pozę kluczową/i));
  await sleep(700);
  const k2 = await words();
  const en = await englishIn("button.sn-word");
  check(!en, `English: ${en}`);
  check(k2 !== main && k2 !== k1, `key poses changed nothing on the card: ${k2}`);
  out.push(`Dodaj pozę kluczową ×2: ${k2.replace(main, "").slice(0, 200)}`);
  return out.join("; ");
});

// ------------------------------------------------------------------------------------------------ Render
const R = ".render-studio";
const rtab = (re) => P().locator(".rs-tabs button.rs-tab", { hasText: re }).first();
const shots = () => P().evaluate(() => (window.sg.app.store.doc.render?.shots ?? []).map((s) => `${s.name}${s.on ? "" : " (off)"}`));
/** Render open, on its Picture tab: the size HD and the quality the quickest (a picture in a minute or so). */
async function renderDesk() {
  await desk();
  await more("Render");
  await sleep(800);
  const lists = P().locator(`${R} button.sg-select:visible`);
  await click(P(), lists.nth(0));
  await sleep(300);
  await click(P(), P().locator(".sg-select-list button.sg-select-row:visible", { hasText: /HD 1280/ }).first());
  await sleep(300);
  await click(P(), lists.nth(1));
  await sleep(300);
  await click(P(), P().locator(".sg-select-list button.sg-select-row:visible", { hasText: /Szybki podgląd/ }).first());
  await sleep(300);
}
/** A render started by its button, waited for (Stop gone again). */
async function rendered(re) {
  await click(P(), P().locator(`${R} button:visible`, { hasText: re }).first());
  await sleep(1500);
  for (let i = 0; i < 300 && (await P().locator(`${R} button:visible`, { hasText: /^\s*Zatrzymaj\s*$/ }).count()); i++) await sleep(1000);
  await sleep(800);
}

await item(594, "Render – Ujęcia: Dodaj ten widok, typowe cztery, z zapisanych, standardowe, zaznacz, nazwa, usuń", async () => {
  await desk();
  // A saved view first (the Browser), for From saved views.
  const cat = P().locator("button.items-category-btn:visible", { hasText: /Nazwane widoki/ }).first();
  if (/▸/.test(await cat.innerText())) await click(P(), cat);
  const saveView = async () => {
    await click(P(), P().locator(".items-name:visible", { hasText: /Zapisz bieżący widok/ }).first());
    await sleep(500);
  };
  const viewNames = () => P().evaluate(() => window.sg.app.store.doc.views.map((v) => v.name));
  // Two saved, the first deleted (its ✕ - one tap), one more: no name twice.
  await saveView();
  await saveView();
  await click(P(), P().locator(".items-name:visible", { hasText: /^\s*Widok 1\s*$/ }).first().locator("xpath=..").locator("button.icon-btn").last());
  await sleep(500);
  await saveView();
  const vn = await viewNames();
  check(new Set(vn).size === vn.length && vn.length === 2, `saved views after a delete: ${vn.join(", ")}`);
  await more("Render");
  await sleep(800);
  await click(P(), rtab(/Ujęcia/));
  await sleep(400);
  const b = (re) => P().locator(`${R} button:visible`, { hasText: re }).first();
  const out = [];
  await click(P(), b(/Dodaj ten widok/));
  await sleep(400);
  out.push(`Dodaj ten widok: ${(await shots()).join(", ")}`);
  await click(P(), b(/Dodaj typowe cztery/));
  await sleep(400);
  out.push(`typowe cztery: ${(await shots()).slice(1).join(", ")}`);
  await click(P(), b(/Z zapisanych widoków/));
  await sleep(400);
  const s3 = await shots();
  out.push(`Z zapisanych widoków: ${s3.slice(5).join(", ")}`);
  check(s3.slice(5).every((n) => /^Widok \d/.test(n)), `from saved views: ${s3.slice(5).join(", ")}`);
  // Each standard view of its list.
  // (The list of standard views - not a shot's lens list. The panel scrolled down to the shots added: the wheel up
  // over it first, as a hand does.)
  const std = P().locator(`${R} button.sg-select:visible`, { hasText: /widok standardowy/i }).first();
  const panel = await P().locator(R).boundingBox();
  await P().mouse.move(panel.x + panel.width / 2, panel.y + panel.height / 2, { steps: 3 });
  for (let k = 0; k < 6; k++) {
    await P().mouse.wheel(0, -600);
    await sleep(120);
  }
  await click(P(), std);
  await sleep(300);
  const names = (await P().locator(".sg-select-list button.sg-select-row:visible").allInnerTexts()).map((x) => x.replace(/^✓\s*/, "").trim());
  await P().keyboard.press("Escape");
  for (let k = 0; k < names.length; k++) {
    if (/…$/.test(names[k])) continue;
    for (let w = 0; w < 6; w++) await P().mouse.wheel(0, -600);
    await sleep(200);
    await click(P(), std);
    await sleep(250);
    await click(P(), P().locator(".sg-select-list button.sg-select-row:visible").nth(k));
    await sleep(300);
  }
  const s4 = await shots();
  const back = (await std.innerText()).replace(/\s+/g, " ").trim();
  check(s4.length - s3.length >= 5 && /Dodaj widok standardowy/.test(back), `standard views added: ${s4.slice(s3.length).join(", ")}; the list then shows „${back}”`);
  out.push(`Dodaj widok standardowy (${names.length - 1}): ${s4.slice(s3.length).join(", ")} added (the usual four there already), the list back to „${back}”`);
  check(s4.every((n) => !/\b(Shot|Back|Front|Top|Right|Left|Bottom|Isometric|View)\b/.test(n)), `English names: ${s4.join(", ")}`);
  // (A shot's own tick: the first of its row - "rendered with the others"; Fitted and Flat are its own settings.)
  const ticks = () => P().locator(`${R} .rs-shot`).evaluateAll((a) => a.filter((r) => r.querySelector("input.rs-check")?.checked).length);
  await click(P(), b(/Zaznacz wszystkie|Wszystkie/));
  await sleep(300);
  const all = await ticks();
  await click(P(), b(/Zaznacz żadne|Żadne|Odznacz/));
  await sleep(300);
  const none = await ticks();
  check(all === s4.length && none === 0, `ticked: all ${all} of ${s4.length}, none ${none}`);
  out.push(`ticks: all ${all}, none ${none}`);
  // A shot's own buttons: rename, delete.
  const row = P().locator(`${R} .rs-shot`).first();
  await click(P(), row.locator("button[title='Zmień nazwę']").first());
  await sleep(400);
  await P().keyboard.press("Control+a");
  await P().keyboard.type("Moje ujęcie");
  await P().keyboard.press("Enter");
  await sleep(500);
  const renamed = (await shots())[0];
  const n0 = (await shots()).length;
  const del = () => P().locator(`${R} .rs-shot`).first().locator("button.icon-btn").last();
  await click(P(), del());
  await sleep(300);
  if ((await shots()).length === n0) {
    await click(P(), del());
    await sleep(400);
  }
  const n1 = (await shots()).length;
  check(/Moje ujęcie/.test(renamed) && n1 === n0 - 1, `rename → ${renamed}; delete: ${n0} → ${n1}`);
  out.push(`Zmień nazwę → „${renamed}”, Usuń: ${n0} → ${n1}`);
  const en = await englishIn(R);
  check(!en, `English: ${en}`);
  return `saved views (Przeglądarka): two, the first deleted, one more - ${vn.join(", ")}; ${out.join("; ")}`;
});

await item(595, "Render – Renderuj ten widok, Zapisz, Galeria (podgląd, zapis, usuwanie)", async () => {
  await renderDesk();
  await rendered(/Renderuj ten widok/);
  const save = P().locator(`${R} button:visible`, { hasText: /^\s*Zapisz\s*$/ }).first();
  check(await save.count(), "no picture made (no Zapisz)");
  const dl = P().waitForEvent("download", { timeout: 15000 }).catch(() => null);
  await click(P(), save);
  const f = await dl;
  const name = f?.suggestedFilename() ?? "-";
  check(/\.png$/i.test(name) && !/Untitled|Render\b|Shot/.test(name), `saved as ${name}`);
  await click(P(), P().locator(`${R} button:visible`, { hasText: /Galeria/ }).first());
  await sleep(1000);
  const gal = ".library, [class*=gallery], .rg-win";
  const items = await P().locator(".rg-name:visible").count();
  const en = await englishIn(gal);
  check(items >= 1 && !en, `gallery: ${items} pictures; English: ${en}`);
  return `rendered (HD, Szybki podgląd); Zapisz: ${name}; Galeria: ${items} picture(s), Polish`;
});

await item(596, "Render – Renderuj zaznaczone ujęcia (2), Zapisz wszystkie (ZIP)", async () => {
  await renderDesk();
  await click(P(), rtab(/Ujęcia/));
  await sleep(300);
  const b = (re) => P().locator(`${R} button:visible`, { hasText: re }).first();
  await click(P(), b(/Dodaj ten widok/));
  await sleep(300);
  await click(P(), b(/Dodaj ten widok/));
  await sleep(300);
  await rendered(/Renderuj zaznaczone ujęcia \(2\)/);
  const all = P().locator(`${R} button:visible`, { hasText: /Zapisz wszystkie/ }).first();
  check(await all.count(), "no Zapisz wszystkie");
  const dl = P().waitForEvent("download", { timeout: 20000 }).catch(() => null);
  await click(P(), all);
  const f = await dl;
  const zip = f ? await f.path() : null;
  const inside = zip ? zipNames(zip) : [];
  check(inside.length === 2 && inside.every((n) => /\.png$/i.test(n) && !/Shot|Untitled/.test(n)), `${f?.suggestedFilename()}: ${inside.join(", ")}`);
  return `2 shots ticked and rendered; Zapisz wszystkie 2 (ZIP): ${f.suggestedFilename()} with ${inside.join(", ")}`;
});

await item(597, "Render – Obrotnica: 4 zdjęcia, 360°, zdjęcia w ZIP", async () => {
  await renderDesk();
  await click(P(), rtab(/Pliki/));
  await sleep(400);
  const num = (label) => P().locator(`${R} .rs-row`, { hasText: new RegExp(`^\\s*${label}`) }).locator("input").first();
  await click(P(), num("Obrazy"));
  await P().keyboard.press("Control+a");
  await P().keyboard.type("4");
  await P().keyboard.press("Tab");
  await sleep(300);
  const video = P().locator(`${R} .rs-row`, { hasText: /^\s*Film/ }).locator("input").first();
  if ((await video.count()) && (await video.isChecked()) && !(await video.isDisabled())) await click(P(), video);
  const zipBox = P().locator(`${R} .rs-row`, { hasText: /Obrazy w ZIP/ }).locator("input").first();
  if (!(await zipBox.isChecked())) await click(P(), zipBox);
  const note = await P().locator(`${R} .rs-note:visible, ${R} [class*=note]:visible`).allInnerTexts().then((a) => a.find((x) => /^4 /.test(x.trim())) ?? "");
  const dl = P().waitForEvent("download", { timeout: 400000 }).catch(() => null);
  await click(P(), P().locator(`${R} button:visible`, { hasText: /Renderuj obrotnicę/ }).first());
  const f = await dl;
  const inside = f ? zipNames(await f.path()) : [];
  check(inside.length === 4 && inside.every((n) => /^klatka \d{3}\./.test(n)), `${f?.suggestedFilename()}: ${inside.join(", ")}`);
  check(/obrotnica/.test(f.suggestedFilename()), `named ${f.suggestedFilename()}`);
  return `Obrazy 4, Obróć 360°, Film off, Obrazy w ZIP (${note.replace(/\s+/g, " ")}): ${f.suggestedFilename()} with ${inside.join(", ")}`;
});

// ------------------------------------------------------------------------------------------------ the end
const failed = t.finish([]);
writeFileSync(join(SHOTS, ONLY.length ? `asm-render-16-only-${ONLY.join("-")}-results.json` : "asm-render-16-results.json"), JSON.stringify({ results, blocked: [...new Set(blocked)] }, null, 1));
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
