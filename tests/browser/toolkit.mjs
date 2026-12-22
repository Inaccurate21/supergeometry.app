/**
 * What the batches of tool tests share (tests/browser/tools-NN.real.mjs, TESTY-NARZEDZI.md): the menus of the
 * bottom line opened by real clicks, the state read off the app (steps, errors, the tool at work), the tool's card
 * and dialogs, a check for English left in what the tool shows, Undo/Redo by the keyboard, and the project brought
 * back to where a tool's test began.
 */
import { click, clickAt, sleep } from "./lib.mjs";

const esc = (s) => s.replace(/[()/.*+?[\]^$|\\]/g, "\\$&");

/** A word of the bottom line (or of a menu it opened), by its text (its key, ▾ or BETA after it allowed). */
export const word = (page, name) => page.locator("button.sn-word:visible", { hasText: new RegExp(`^\\s*${esc(name)}\\s*(?:▾|BETA|[A-Z]{1,2})?\\s*$`) }).first();

/** Down the bottom line's menus: Utwórz › Bryły podstawowe › Walec. */
export async function menu(page, ...path) {
  for (const n of path) {
    // (Więcej is the button at the line's end, the rest of the tools behind it.)
    const end = page.locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first();
    // (A tool's ways of drawing, more than three of them or on a narrow line, are behind one word, capped with the
    // tool's name: opened first, as a person does, and the way picked from its list.)
    if (n !== "Więcej" && !(await word(page, n).count())) {
      const ways = page.locator("button.sn-word.sn-choice.capped:visible").first();
      if (await ways.count()) {
        await click(page, ways);
        await sleep(380);
      }
    }
    await click(page, n === "Więcej" && !(await word(page, n).count()) ? end : word(page, n));
    await sleep(380);
  }
}

/** The app's state (read only): the steps, their errors, the tool at work, the hint, the card's title, the messages. */
export const st = (page) =>
  page.evaluate(() => {
    const s = window.sg.state();
    return { tool: s.tool, hint: s.hint, panel: s.panel, steps: s.steps, errors: s.errors, toasts: s.toasts.map((t) => t.text ?? String(t)), bodies: s.bodies?.length ?? 0 };
  });

/** What shows now: the dialog, the tool's card, the hint at the top, the subject on the bottom line (their words). */
export const shown = (page) =>
  page.evaluate(() => {
    const vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
    const d = [...document.querySelectorAll(".dialog")].find(vis);
    const p = document.querySelector("#panel");
    const h = document.querySelector("#hint");
    return {
      dialog: d ? d.innerText.replace(/\s+/g, " ").trim() : "",
      dialogTitle: d ? (d.querySelector(".dialog-title, h2, .panel-title")?.textContent ?? d.innerText.split("\n")[0]).trim() : "",
      panel: vis(p) ? p.innerText.replace(/\s+/g, " ").trim() : "",
      panelTitle: vis(p) ? (p.querySelector(".panel-title")?.textContent ?? "").trim() : "",
      hint: h && !h.hidden ? (h.querySelector("span")?.textContent ?? h.textContent ?? "").replace(/\s+/g, " ").trim() : "",
      subject: [...document.querySelectorAll(".sn-subject")].map((n) => n.textContent.trim()).join(" › "),
      // The tool's card on the bottom line (its title, its values, the menu of a word) and the value box on the model.
      line: [...document.querySelectorAll(".sn-tag, .sn-line, .sn-sheet")].filter(vis).map((n) => n.innerText.replace(/\s+/g, " ").trim()).join(" | "),
      box: [...document.querySelectorAll(".dim-widget")].filter(vis).map((n) => n.innerText.replace(/\s+/g, " ").trim()).join(" | "),
      // A tool's own floating window (Infill, Surface Texture, Print Orientation, Laser / Cut Layout...).
      win: [...document.querySelectorAll(".inspect-win, .sel-filter, .calc, .measure-card")].filter(vis).map((n) => n.innerText.replace(/\s+/g, " ").trim()).join(" | "),
      // A page over the whole screen (the Technical Sheet, 2D drafting, Render...): a layer of the body, fixed, most
      // of the screen.
      page: [...document.body.children]
        .filter((n) => vis(n) && getComputedStyle(n).position === "fixed" && !n.querySelector("canvas#viewport, #panel"))
        .filter((n) => { const r = n.getBoundingClientRect(); return r.width > innerWidth * 0.6 && r.height > innerHeight * 0.6; })
        .map((n) => n.innerText.replace(/\s+/g, " ").trim()).join(" | "),
    };
  });

/** English words a Polish screen should not have (whole words; names of standards and units allowed). */
const EN = /\b(the|and|tap|with|from|of|to|its|it|is|on|or|a face|an edge|body|bodies|width|height|depth|length|radius|angle|cancel|done|apply|none|other|shape|teeth|pitch|thread|hole|plane|size|left|right|top|bottom|inside|outside|running|sliding|clearance|press|pull)\b/i;
/** English found in what a tool shows (its dialog, card, hint and subject), or "". */
export function english(s) {
  const all = [s.dialog, s.panel, s.hint, s.subject, s.line, s.box].join(" | ");
  // (Names that are the same in both - ISO, DIN, M8×30, GT2 - and the units do not count.)
  const m = EN.exec(all.replace(/\b(ISO|DIN|GT2|PLA|PETG|ABS|STEP|STL|3MF|DXF|DWG|SVG|PDF|mm|N\/mm)\b/g, ""));
  return m ? `"${m[0]}" in: ${all.slice(Math.max(0, m.index - 40), m.index + 60)}` : "";
}

/** Esc a few times, and a dialog left open closed by its Cancel. */
export async function calm(page) {
  // (A tool's floating window is closed by its ×: Esc leaves it, as it leaves the Filter window.)
  for (let i = 0; i < 3; i++) {
    const x = page.locator(".sel-filter:visible .sel-filter-head .sel-filter-btn, .calc:visible .calc-x", { hasText: /^\s*×?\s*$/ }).first();
    if (!(await x.count())) break;
    await click(page, x).catch(() => {});
    await sleep(200);
  }
  // (The web window by its ×, a page over the whole screen by its Zamknij, 2D drafting left for 3D by the 3D button.)
  for (const sel of [".web-win:visible .web-bar button:last-child", ".bim-sheet:visible .bim-sheet-bar button:last-child", ".dialog:visible .library-close"]) {
    const x = page.locator(sel).first();
    if (await x.count()) await click(page, x).catch(() => {});
  }
  // (Two switches then: the app's, under the 2D page, and the 2D page's own - the one in sight is clicked.)
  // (A sketch left open: Wyjdź - Esc only ends the tool in it.)
  // (Its tool ended by the tick first, when Esc leaves it on.)
  for (let i = 0; i < 3 && (await st(page)).tool === "sketch"; i++) {
    await page.keyboard.press("Escape");
    await sleep(300);
    const out = page.locator("button.sn-exit:visible, button.sn-done:visible").first();
    if (await out.count()) await click(page, out).catch(() => {});
    await sleep(900);
  }
  const d3 = page.locator(".mode-switch.is-2d:visible button.mode-3d");
  for (let i = (await d3.count()) - 1; i >= 0; i--) {
    if (await click(page, d3.nth(i)).then(() => true, () => false)) {
      await sleep(800);
      break;
    }
  }
  for (let i = 0; i < 3; i++) {
    const c = page.locator(".dialog button:visible", { hasText: /^\s*(Anuluj|Zamknij)\s*$/ }).first();
    if (await c.count()) await click(page, c).catch(() => {});
    await page.keyboard.press("Escape");
    await sleep(110);
  }
  await page.mouse.move(1380, 700);
  await sleep(150);
}

/** Ctrl+Z until the project has `n` steps again (at most 12 times). */
export async function back(page, n) {
  for (let i = 0; i < 12 && (await st(page)).steps > n; i++) {
    await page.keyboard.press("Control+z");
    await sleep(700);
  }
  return (await st(page)).steps === n;
}

/**
 * The value typed as a person types it: into the box on the model (the tool's value box), else the first number box
 * of the tool's card or window - all of it replaced, then Enter.
 */
export async function typeValue(page, value, label) {
  if (label) {
    // (A value of the tool's card on the bottom line: its word tapped, the number typed into the box it opens.)
    await click(page, page.locator("button.sn-word:visible, .sn-word:visible", { hasText: new RegExp(label, "i") }).first());
    await sleep(400);
    const inp = page.locator(".sn-type input:visible, .dim-widget input:visible, .sn-sheet input:visible").first();
    if (await inp.count()) await click(page, inp);
  } else await click(page, page.locator(".dim-widget input:visible, #panel input:visible, .sn-type input:visible").first());
  await page.keyboard.press("Control+a");
  await page.keyboard.type(String(value), { delay: 20 });
  await page.keyboard.press("Enter");
  await sleep(1500);
}

/** The dialog's main button (Utwórz, OK, …) by a real click. */
export async function dialogOk(page, name = /^\s*(Utwórz|OK|Zastosuj|Wstaw)\s*$/) {
  await click(page, page.locator(".dialog button:visible", { hasText: name }).first());
  await sleep(1500);
}

/** Waits until the rebuild is over (no "working" state), up to `ms`. */
export async function settle(page, ms = 15000) {
  const t0 = Date.now();
  await sleep(300);
  while (Date.now() - t0 < ms) {
    const busy = await page.evaluate(() => !!document.querySelector(".busy:not([hidden]), .working:not([hidden])"));
    if (!busy) break;
    await sleep(200);
  }
  await sleep(300);
}

/** Undo then Redo of the tool's step: back to `n` steps, then forward to `n + 1` again; the step left done or not. */
export async function undoRedo(page, n, keep = false) {
  await page.keyboard.press("Control+z");
  await sleep(900);
  const a = (await st(page)).steps;
  await page.keyboard.press("Control+y");
  await sleep(1200);
  const b = (await st(page)).steps;
  if (!keep) await back(page, n);
  return { undone: a === n, redone: b === n + 1, a, b };
}

export { clickAt };

/** The words the app could not put into Polish so far (its own list), as a set. */
export const missed = (page) => page.evaluate(() => (globalThis.sgUntranslated?.() ?? []));

/** Of the words not put into Polish since `before`, those on the screen now (in what `shown` read). */
// (The Polish of the app, as words: a piece of a Polish label shown alone - "Swobodna" of "Swobodna forma" on two lines -
// is not English left in.)
import { readFileSync } from "node:fs";
const PL_WORDS = new Set(
  Object.values(JSON.parse(readFileSync(new URL("../../src/i18n/pl.json", import.meta.url), "utf8")))
    .flatMap((v) => String(v).split(/[^\p{L}]+/u))
    .filter((w) => w.length > 2),
);
// (Most of its words the app's Polish - "1 para nachodzi na siebie..." put together from Polish pieces - is not English
// left in; "Obrót Around Axis: kliknij model" is.)
// (Words of one or two letters - Polish "i", "w", "z" - are left out of the count: the list's words are longer.)
const polish = (w) => {
  const ws = w.split(/[^\p{L}]+/u).filter((x) => x.length > 2);
  const pl = ws.filter((x) => PL_WORDS.has(x) && !/^(the|and|of|to|with|from)$/i.test(x)).length;
  return ws.length > 0 && (pl === ws.length || (ws.length >= 5 && pl / ws.length >= 0.8));
};
export async function englishShown(page, before, s) {
  const was = new Set(before);
  const all = [s.dialog, s.panel, s.hint, s.subject, s.line, s.box, s.win, s.page].join(" | ");
  // (A formula - 20*cos(t), a value of a field - is no English: no spaces, signs of arithmetic.)
  const formula = (w) => !/\s/.test(w) && /[*()+/^]/.test(w);
  return (await missed(page)).filter((w) => !was.has(w) && w.length > 3 && all.includes(w) && !polish(w) && !formula(w));
}
