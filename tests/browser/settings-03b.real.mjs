/**
 * Second round of tests, batch 3b (TESTY-2.md, items 151-170): the drawing's settings under the gear at the right
 * (Units & grid, Snapping, Appearance). For each: the change does what it says (seen in the app - the view, the
 * grid, a sketch, a file written; the app's state is only read), it is still set after the page is loaded again, and
 * its words are Polish. A computer's page (1600 x 900, mouse and keyboard); requests to other hosts are stopped.
 *
 *   node tests/browser/settings-03b.real.mjs            (SG_ONLY=151,160 runs those items alone)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open, start, suite, click, clickAt, drag, sleep, check, SHOTS, URL as APP } from "./lib.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("settings-03b");
const results = [];
const KEY = "supergeometry.settings.v1";

// ------------------------------------------------------------------------------------------------ Polish
// Names that are the same in both languages, or meant to stay as they are: the programs a mouse can work like, the
// pen's and the phone's makers' names, keys, file kinds, the language's own name ("Język (Language)", "English").
const NAMES = /S Pen|Air actions|Air command|superGeometry(\.app)?|Onshape|Tinkercad|Fusion|Inventor|Revit|AutoCAD|SolidWorks|Solid Edge|Creo|Blender|SketchUp|\bNX\b|CATIA|FreeCAD|Rhino|AMOLED|\(Language\)|English|Polski|Android|Bluetooth|Samsung|OSNAP|\bSTL\b|Ctrl|Shift|Alt|Enter|Esc|\bTab\b|\.txt|\.json|GitHub|\bv?\d+(\.\d+)+/g;
// English words a Polish window should not have (whole words; Polish ones that look alike - "to", "on", "menu",
// "log" - are not in the list).
// (Whole words by letters, Polish ones too: "przeglą-darkę" holds no "dark".)
const EN = new RegExp(`(?<!\\p{L})(${"the|and|tap|with|from|of|its|it|is|or|off|show|pen|button|screen|press|while|when|settings|grid|size|lock|wheel|zoom|mouse|touch|hold|drag|undo|redo|none|nothing|search|radial|save|load|file|copy|share|clear|report|update|version|open|close|back|custom|default|changed|keyboard|shortcuts|minute|minutes|every|left|right|middle|moves|turns|picks|draws|once|smaller|bigger|light|dark|black|blue|green|red|theme|language|accent|colour|errors|send|sending|sent"})(?!\\p{L})`, "iu");
const PL_WORDS = new Set(
  Object.values(JSON.parse(readFileSync(new URL("../../src/i18n/pl.json", import.meta.url), "utf8")))
    .flatMap((v) => String(v).split(/[^\p{L}]+/u))
    .filter((w) => w.length > 2),
);
/** The words of what `sel` shows now (texts, titles, placeholders), and the English found in them ("" if none). */
async function polish(page, sel) {
  const r = await page.evaluate((sel) => {
    const vis = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
    const out = [];
    for (const host of document.querySelectorAll(sel)) {
      if (!vis(host)) continue;
      out.push(host.innerText);
      for (const e of host.querySelectorAll("[title], [placeholder], [aria-label]")) if (vis(e)) out.push(e.getAttribute("title") ?? "", e.getAttribute("placeholder") ?? "", e.getAttribute("aria-label") ?? "");
    }
    return { text: out.join(" | ").replace(/\s+/g, " ").trim(), missed: globalThis.sgUntranslated?.() ?? [] };
  }, sel);
  const text = r.text.replace(NAMES, " ");
  const m = EN.exec(text);
  // (Texts the app could not put into Polish, on the screen now - all their words not Polish ones, names left out.)
  const words = (w) => w.replace(NAMES, " ").split(/[^\p{L}]+/u).filter((x) => x.length > 2);
  const left = r.missed.filter((w) => w.length > 3 && r.text.includes(w) && words(w).length && !words(w).every((x) => PL_WORDS.has(x)));
  return { text: r.text, english: m ? `"${m[0]}" in: …${text.slice(Math.max(0, m.index - 40), m.index + 50)}…` : left.length ? `not translated: ${left.join(" / ")}` : "" };
}
const polishOk = async (page, sel, what) => {
  const p = await polish(page, sel);
  check(!p.english, `${what}: English - ${p.english}`);
  return p.text;
};

// ------------------------------------------------------------------------------------------------ the computer
let D = null;
const blocked = [];
/** Another host than the app's (the font the touch pages use, Roboto, is fetched as in batches 1-2: a font, nothing sent). */
const away = (u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href) && !/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u.href);
const stop = (r) => (blocked.push(r.request().url()), r.abort());
/** The page's errors, less those of the requests stopped here (the app asks GitHub for a newer version). */
const own = (list) => list.filter((e) => !/net::ERR_FAILED/.test(e));
/** A computer's page of the app, its start window closed; requests to other hosts stopped (and noted). */
async function desk() {
  if (D) await D.browser.close();
  // (No system "Save as" window: a file written is a download - as in a browser without one.)
  D = await open({ url: "about:blank", init: () => { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } });
  await D.context.route(away, stop);
  await D.context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(APP).origin });
  await D.page.goto(APP, { waitUntil: "load" });
  await begin(D.page);
  t.use(D.page);
  seen = 0;
}
let seen = 0;
const P = () => D.page;
/** The start window closed (after the animated start has gone: a click on that only ends it). */
async function begin(page = P()) {
  await page.waitForSelector(".library-close", { state: "visible", timeout: 30000 });
  await page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
  await sleep(300);
  await start(page);
}
/** The settings as kept on this device (read, never written). */
const kept = (page = P()) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}"), KEY);
const st = (page = P()) => page.evaluate(() => { const s = window.sg.state(); return { tool: s.tool, steps: s.steps, selection: s.selection, toasts: (s.toasts ?? []).map((x) => x.text ?? String(x)), bodies: s.bodies.length }; });
const cam = (page = P()) => page.evaluate(() => { const c = window.sg.app.view.cam; return { d: c.distance, az: c.azimuth, el: c.elevation, t: c.target.toArray() }; });
const turned = (a, b) => Math.abs(a.az - b.az) > 1e-3 || Math.abs(a.el - b.el) > 1e-3;
const moved = (a, b) => Math.hypot(...a.t.map((v, i) => v - b.t[i]));
/** The message shown at the bottom now (as it reads on the screen, in Polish). */
const toastText = (page = P()) => page.evaluate(() => { const t = document.querySelector("#toast"); return t && !t.hidden && t.getClientRects().length ? t.innerText.replace(/\s+/g, " ").trim() : ""; });
/** The page loaded again (as the app is started again), its start window closed. */
async function reload(page = P()) {
  await page.reload({ waitUntil: "load" });
  await begin(page);
  await sleep(600);
}
const topBtn = (name, page = P()) => page.locator("button.text-btn:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first();
/** More › App settings, on the tab named. */
async function settingsOn(tab, page = P()) {
  if (!(await page.locator(".app-settings:visible").count())) {
    await click(page, topBtn("Więcej", page));
    await sleep(350);
    await click(page, page.locator(".menu button:visible", { hasText: /^\s*Ustawienia aplikacji/ }).first());
    await sleep(500);
  }
  if (tab) {
    await click(page, page.locator(".app-settings .aps-tab:visible", { hasText: new RegExp(`^\\s*${tab}\\s*$`) }).first());
    await sleep(300);
  }
}
const closeSettings = async (page = P()) => {
  const x = page.locator(".app-settings .library-close:visible").first();
  if (await x.count()) await click(page, x).catch(() => {});
  await sleep(250);
};
const BODY = ".app-settings .aps-body";
/** A row of the settings window by the words it starts with. */
const row = (label, page = P()) => page.locator(`${BODY} .pop-row:visible, ${BODY} .seg-setting:visible`, { hasText: new RegExp(`^\\s*${label}`) }).first();
const nav = (label, page = P()) => page.locator(`${BODY} .pop-nav:visible`, { hasText: new RegExp(`^\\s*${label}`) }).first();
const backRow = (page = P()) => page.locator(`${BODY} .pop-back:visible`).first();
const isOn = (loc) => loc.evaluate((e) => e.classList.contains("on") || e.classList.contains("active"));
/** A choice of a row of buttons side by side (its label, the button's words). */
const seg = (label, choice, page = P()) => row(label, page).locator(".seg-btn", { hasText: new RegExp(`^\\s*${choice}\\s*$`) }).first();
const segNow = (label, page = P()) => row(label, page).locator(".seg-btn.on").first().innerText().then((s) => s.trim());

/** The body everything is tried on: a box from Create › Basic solids, the view fitted to it. */
async function box(page = P()) {
  if ((await st(page)).bodies) return fit(page);
  await click(page, page.locator("button.sn-word:visible", { hasText: /^\s*Utwórz/ }).first());
  await sleep(350);
  await click(page, page.locator("button.sn-word:visible", { hasText: /^\s*Bryły podstawowe/ }).first());
  await sleep(350);
  await click(page, page.locator("button.sn-word:visible", { hasText: /^\s*Prostopadłościan/ }).first());
  await sleep(500);
  await click(page, page.locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await sleep(1800);
  await fit(page);
}
const fit = async (page = P()) => {
  await click(page, page.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(1100);
};
const w2s = (x, y, z, page = P()) =>
  page.evaluate(([x, y, z]) => {
    const c = window.sg.app.view.cam;
    const cm = c.ortho ? c.orthoCam : c.persp;
    cm.updateMatrixWorld();
    const v = cm.position.clone().set(x, y, z).project(cm);
    const r = document.querySelector("canvas#view").getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }, [x, y, z]);
/** The middle of a face of the first body whose normal is `n` (read off the body), on the screen. */
async function faceAt(n, page = P()) {
  const c = await page.evaluate((n) => {
    const b = window.sg.bodies()[0];
    if (!b) return null;
    const v = (p) => (Array.isArray(p) ? p : [p.x, p.y, p.z]);
    const f = window.sg.faces(b.id).find((f) => f.normal && v(f.normal).every((x, i) => Math.abs(x - n[i]) < 1e-3));
    return f ? v(f.center) : null;
  }, n);
  check(c, `no face facing ${n}`);
  return w2s(c[0], c[1], c[2], page);
}
/** A point of the view with nothing on it. */
const EMPTY = async (page = P()) => {
  const p = await page.evaluate(() => {
    for (const [fx, fy] of [[0.8, 0.72], [0.25, 0.72], [0.8, 0.3], [0.3, 0.3], [0.6, 0.8]]) {
      const x = innerWidth * fx, y = innerHeight * fy;
      if (document.elementFromPoint(x, y)?.id === "view") return { x, y };
    }
    return null;
  });
  check(p, "no empty bit of the view");
  return p;
};
const shown = (sel, page = P()) => page.evaluate((sel) => [...document.querySelectorAll(sel)].some((e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden"), sel);
const calm = async (page = P()) => {
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("Escape");
    await sleep(120);
  }
  await page.mouse.move(1380, 760);
  await sleep(150);
};

// ------------------------------------------------------------------------------------------------ items
async function item(nr, name, fn, o = {}) {
  if (ONLY.length && !ONLY.includes(nr)) return;
  if (!D) await desk();
  const errs0 = D.errors.length;
  let note = "";
  const ok = await t.step(`${nr}`, name, async () => {
    try {
      note = (await fn()) ?? "";
    } catch (e) {
      await D?.page.screenshot({ path: join(SHOTS, `settings-03b-fail-${nr}.png`) }).catch(() => {});
      throw e;
    } finally {
      await gearClose().catch(() => {});
      await closeSettings().catch(() => {});
    }
    const errs = own(D.errors.slice(errs0)).filter((e) => !(o.allow && o.allow.test(e)));
    check(!errs.length, `page errors: ${errs.join("; ").slice(0, 300)}`);
    return note;
  });
  results.push({ nr, name, ok, note });
  // (After a failure: the next items start on a fresh page, its settings as the app comes.)
  if (!ok) await desk();
}

// ------------------------------------------------------------------------------------------------ the gear
const GEAR = "#popover";
const gearBtn = () => P().locator('button.right-btn[data-right="settings"]').first();
/** The gear's list of the drawing's settings, open on its page `page` (its first page if none). */
async function gear(page) {
  if (!(await shown(GEAR))) {
    await click(P(), gearBtn());
    await sleep(350);
  }
  // (Back to the first page: its ‹ row, if a page is open.)
  for (let i = 0; i < 2; i++) {
    const b = P().locator(`${GEAR} .pop-back:visible`).first();
    if (!(await b.count())) break;
    await click(P(), b);
    await sleep(250);
  }
  if (page) {
    await click(P(), P().locator(`${GEAR} .pop-nav:visible`, { hasText: new RegExp(`^\\s*${page}`) }).first());
    await sleep(300);
  }
}
async function gearClose() {
  if (await shown(GEAR)) {
    await click(P(), gearBtn());
    await sleep(300);
  }
}
const grow = (label) => P().locator(`${GEAR} .pop-row:visible, ${GEAR} .seg-setting:visible`, { hasText: new RegExp(`^\\s*${label}`) }).first();
const gnav = (label) => P().locator(`${GEAR} .pop-nav:visible`, { hasText: new RegExp(`^\\s*${label}`) }).first();
/** A box of a row (its label), a value typed into it and given (Enter). */
async function typeIn(label, v) {
  // (The app's own text box: an editable span, not an <input>.)
  const f = grow(label).locator('[role="textbox"]').first();
  await click(P(), f);
  await P().keyboard.press("Control+a");
  await P().keyboard.type(String(v));
  await P().keyboard.press("Enter");
  await sleep(300);
  // (A box's change is taken as it loses the focus too.)
  await P().keyboard.press("Tab");
  await sleep(200);
}
const gridStep = () => P().evaluate(() => window.sg.app.view.grid.step);
/** A switch of the gear's lists flipped, then the page loaded again: is it still as set? Back as it was after. */
async function keptToggle(page, label, key) {
  await gear(page);
  const was = await isOn(grow(label));
  await click(P(), grow(label));
  await sleep(250);
  const now = await isOn(grow(label));
  check(now === !was, `${label}: not switched`);
  const stored = key ? key(await kept()) : undefined;
  await gearClose();
  await reload();
  await gear(page);
  const after = await isOn(grow(label));
  await click(P(), grow(label));
  await sleep(200);
  await gearClose();
  check(after === now, `${label}: ${now ? "on" : "off"} not kept after a reload`);
  return { was, now, stored };
}

// =============================================================================================== Jednostki i siatka
await item(151, "Koło zębate › Jednostki i siatka › Jednostki: pięć jednostek, przycisk i opis siatki w wybranej; zostaje", async () => {
  await gear("Jednostki i siatka");
  const txt = await polishOk(P(), GEAR, "Jednostki i siatka");
  const out = [];
  for (const [name, short] of [["Centymetr", "cm"], ["Metr", "m"], ["Cal", "in"], ["Stopa", "ft"], ["Milimetr", "mm"]]) {
    await click(P(), P().locator(`${GEAR} .choice-row`, { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first());
    await sleep(300);
    const lit = await isOn(P().locator(`${GEAR} .choice-row`, { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first());
    const label = (await gearBtn().innerText()).trim();
    const note = (await P().locator(`${GEAR} .pop-note`).first().innerText()).replace(/\s+/g, " ");
    check(lit && label === short && note.includes(short === "mm" ? "mm" : ` ${short}`), `${name}: lit ${lit}, the gear says "${label}", the grid's note "${note.slice(0, 90)}"`);
    out.push(`${name}: "${label}"`);
    if (name === "Cal") {
      await gearClose();
      await reload();
      const after = (await gearBtn().innerText()).trim();
      check(after === "in", `after a reload the gear says "${after}"`);
      await gear("Jednostki i siatka");
    }
  }
  return `each lit, the gear's button and the grid's note in it (${out.join(", ")}); Cal kept after a reload (with the project); back to mm. The page: "${txt.replace(/\s+/g, " ").slice(0, 90)}…"`;
});

await item(152, "Koło zębate › Jednostki i siatka › Zablokuj rozmiar siatki: siatka nie zmienia się przy przybliżaniu; zostaje", async () => {
  const wheelAt = async (dy) => {
    const e = await EMPTY();
    await P().mouse.move(e.x, e.y);
    for (let i = 0; i < 4; i++) {
      await P().mouse.wheel(0, dy);
      await sleep(250);
    }
    await sleep(400);
  };
  const s0 = await gridStep();
  await wheelAt(-120);
  const s1 = await gridStep();
  await gear("Jednostki i siatka");
  await click(P(), grow("Zablokuj rozmiar siatki"));
  await sleep(300);
  const label = (await grow("Zablokuj rozmiar siatki").innerText()).trim();
  const locked = await gridStep();
  await gearClose();
  await wheelAt(120);
  const s2 = await gridStep();
  await reload();
  await wheelAt(-120);
  const s3 = await gridStep();
  await gear("Jednostki i siatka");
  const keptOn = await isOn(grow("Zablokuj rozmiar siatki"));
  await click(P(), grow("Zablokuj rozmiar siatki"));
  await gearClose();
  await wheelAt(120);
  const s4 = await gridStep();
  check(s1 !== s0 && s2 === locked && s3 === locked && keptOn && s4 !== locked, `the grid's square: ${s0} → zoomed ${s1}; locked "${label}" ${locked}: zoomed out ${s2}; after a reload, zoomed ${s3} (kept ${keptOn}); unlocked, zoomed out ${s4}`);
  return `unlocked the squares follow the zoom (${s0} → ${s1} mm); locked ("${label}"): ${locked} mm whatever the zoom, after a reload too; unlocked again: ${s4} mm`;
});

await item(153, "Koło zębate › Jednostki i siatka › Rozmiar zablokowany (mm): wpisany rozmiar; zła wartość odrzucona; zostaje", async () => {
  await gear("Jednostki i siatka");
  await click(P(), grow("Zablokuj rozmiar siatki"));
  await typeIn("Zablokowany rozmiar", 5);
  await gearClose();
  const a = await gridStep();
  await gear("Jednostki i siatka");
  await typeIn("Zablokowany rozmiar", "1e999");
  await gearClose();
  const b = await gridStep();
  await reload();
  const c = await gridStep();
  await gear("Jednostki i siatka");
  const field = await grow("Zablokowany rozmiar").locator('[role="textbox"]').innerText();
  const label = (await grow("Zablokuj rozmiar siatki").innerText()).trim();
  await click(P(), grow("Zablokuj rozmiar siatki"));
  await gearClose();
  check(a === 5 && b === 5 && c === 5 && field === "5", `typed 5: ${a}; "1e999": ${b}; after a reload ${c} (the box "${field}")`);
  return `5 typed: the squares 5 mm ("${label}"); "1e999" refused, still 5; after a reload 5; unlocked again`;
});

await item(154, "Koło zębate › Jednostki i siatka › Siatka szkicu: izometryczna w szkicu; zostaje", async () => {
  await desk();
  const a = await lineEnds();
  await gear("Jednostki i siatka");
  await click(P(), grow("Siatka szkicu: izometryczna"));
  await sleep(250);
  const lit = await isOn(grow("Siatka szkicu: izometryczna"));
  await gearClose();
  await reload();
  const b = await lineEnds();
  await gear("Jednostki i siatka");
  const keptIso = await isOn(grow("Siatka szkicu: izometryczna"));
  await click(P(), grow("Siatka szkicu: kwadraty"));
  await gearClose();
  check(!a.iso && a.onGrid && lit && b.iso && !b.onGrid && keptIso, `squares: ${JSON.stringify(a)}; isometric (lit ${lit}, kept ${keptIso}): ${JSON.stringify(b)}`);
  return `squares: a sketch's grid of squares, a line's ends snap to it (${a.ends.join(", ")}); isometric, kept after a reload: the sketch's grid is isometric and the ends snap to its lattice (${b.ends.join(", ")}), not to squares; squares again`;
});

await item(155, "Koło zębate › Druk 3D i slicer › Drukarka 3D: luz między częściami; nowa śruba bierze ten luz; zła wartość odrzucona; zostaje", async () => {
  await gear("Druk 3D i slicer");
  await typeIn("Luz między pasowanymi", "0,3");
  await typeIn("Luz między ruchomymi", "0.5");
  await typeIn("Luz między pasowanymi", 7);
  const k = await kept();
  await gearClose();
  await reload();
  await gear("Druk 3D i slicer");
  const a = await grow("Luz między pasowanymi").locator('[role="textbox"]').innerText();
  const b = await grow("Luz między ruchomymi").locator('[role="textbox"]').innerText();
  await gearClose();
  // A new Bolt & Nut (Utwórz › Mechaniczne): its play box.
  await calm();
  await click(P(), P().locator("button.sn-word:visible", { hasText: /^\s*Utwórz/ }).first());
  await sleep(350);
  const mech = P().locator("button.sn-word:visible", { hasText: /^\s*Mechaniczne/ }).first();
  if (await mech.count()) await click(P(), mech);
  await sleep(350);
  await click(P(), P().locator("button.sn-word:visible", { hasText: /^\s*Śruba i nakrętka/ }).first());
  await sleep(1200);
  // (Its window: "Luz do druku (na średnicy) 0.3 mm" - the row's words as shown, its box a text field.)
  const play = await P().evaluate(() => {
    const t = [...document.querySelectorAll("#panel, .sn-line, .sn-sheet")].filter((e) => e.getClientRects().length).map((e) => e.innerText.replace(/\s+/g, " ")).join(" ");
    return /Luz do druku[^\d]*([\d.,]+)/i.exec(t)?.[1] ?? null;
  });
  await calm();
  const c = P().locator(".dialog button:visible", { hasText: /^\s*Anuluj\s*$/ }).first();
  if (await c.count()) await click(P(), c);
  await gear("Druk 3D i slicer");
  await typeIn("Luz między pasowanymi", "0.2");
  await typeIn("Luz między ruchomymi", "0.4");
  await gearClose();
  check(k.printPlay === 0.3 && k.printPlayMoving === 0.5 && a === "0.3" && b === "0.5", `kept ${k.printPlay}/${k.printPlayMoving} (7 refused); after a reload the boxes ${a}/${b}`);
  check(play !== null && Number(String(play).replace(",", ".")) === 0.3, `Bolt & Nut's play box: ${play}`);
  return `0,3 (a comma taken) and 0.5 kept, 7 refused; after a reload the boxes read ${a} and ${b}; a new Bolt & Nut starts with play ${play}; back to 0.2 and 0.4`;
});

/** The first body exported as STL (File › Export › STL): the file's size and its triangles. */
async function stlOf() {
  await calm();
  await click(P(), topBtn("Plik"));
  await sleep(350);
  const exp = P().locator(".menu button:visible", { hasText: /^\s*Eksportuj\s*▸/ }).first();
  await click(P(), exp);
  await sleep(500);
  const stl = P().locator(".menu button:visible, .dialog button:visible", { hasText: /^\s*STL/ }).first();
  const [dl] = await Promise.all([P().waitForEvent("download", { timeout: 30000 }), click(P(), stl)]);
  const f = join(SHOTS, `settings-03b-${Date.now()}.stl`);
  await dl.saveAs(f);
  const bytes = readFileSync(f);
  await calm();
  return { size: bytes.length, tris: bytes.readUInt32LE(80) };
}
async function sphere() {
  if ((await st()).bodies) return fit();
  await click(P(), P().locator("button.sn-word:visible", { hasText: /^\s*Utwórz/ }).first());
  await sleep(350);
  await click(P(), P().locator("button.sn-word:visible", { hasText: /^\s*Bryły podstawowe/ }).first());
  await sleep(350);
  await click(P(), P().locator("button.sn-word:visible", { hasText: /^\s*Kula/ }).first());
  await sleep(500);
  await click(P(), P().locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await sleep(2000);
  await fit();
}
await item(156, "Koło zębate › Druk 3D i slicer › STL: zachowane trójkąty – plik STL ma mniej trójkątów; zostaje", async () => {
  await desk();
  await sphere();
  const all = await stlOf();
  await gear("Druk 3D i slicer");
  await click(P(), grow("STL: zachowane trójkąty").locator(".seg-btn", { hasText: /^\s*25%\s*$/ }).first());
  await sleep(250);
  await gearClose();
  await reload();
  await gear("Druk 3D i slicer");
  const lit = (await grow("STL: zachowane trójkąty").locator(".seg-btn.on").innerText()).trim();
  await gearClose();
  const quarter = await stlOf();
  await gear("Druk 3D i slicer");
  await click(P(), grow("STL: zachowane trójkąty").locator(".seg-btn", { hasText: /^\s*Wszystko\s*$/ }).first());
  await gearClose();
  check(lit === "25%" && quarter.tris < all.tris * 0.5 && quarter.tris > 0, `a ball's STL: all ${all.tris} triangles (${all.size} B); 25% (lit "${lit}" after a reload): ${quarter.tris} (${quarter.size} B)`);
  return `a ball written as STL: ${all.tris} triangles with Wszystkie; 25%, kept after a reload: ${quarter.tris} triangles (${Math.round((100 * quarter.size) / all.size)}% of the file); back to Wszystkie`;
});

await item(157, "Koło zębate › Druk 3D i slicer › STL: punkt przesunięty najwyżej – wartość; zła odrzucona; zostaje", async () => {
  await gear("Druk 3D i slicer");
  await typeIn("STL: przesunięcie punktu", "0.2");
  await typeIn("STL: przesunięcie punktu", "20");
  const k = (await kept()).stlMost;
  await gearClose();
  await reload();
  await gear("Druk 3D i slicer");
  const v = await grow("STL: przesunięcie punktu").locator('[role="textbox"]').innerText();
  await typeIn("STL: przesunięcie punktu", "0.05");
  await gearClose();
  check(k === 0.2 && v === "0.2", `kept ${k} (20 refused); after a reload the box ${v}`);
  return "0.2 kept, 20 (more than 10 mm) refused; after a reload the box reads 0.2; back to 0.05";
});

/** An angle the app shows: Display modes › Draft analysis, its least draft set to 1.5° on its slider - as it reads. */
async function shownAngle() {
  await calm();
  const disp = P().locator('button.right-btn[data-right="display"]').first();
  await click(P(), disp);
  await sleep(400);
  await click(P(), P().locator("#popover .choice-row", { hasText: /^\s*Analiza pochylenia\s*$/ }).first());
  await sleep(400);
  const sl = P().locator("#popover .slider-row").first();
  const r = sl.locator('input[type="range"]');
  const [min, max] = await r.evaluate((e) => [Number(e.min), Number(e.max)]);
  // (A click on the track where 1.5 is - brought into sight in the window first, checked to be what is clicked.)
  await click(P(), r, { fx: Math.min(0.95, 0.04 + (0.92 * (1.5 - min)) / (max - min)) });
  await sleep(300);
  // (Then the arrow keys, a step at a time, to 1.5 exactly.)
  for (let i = 0; i < 6; i++) {
    const now = Number(await r.inputValue());
    if (now === 1.5) break;
    await P().keyboard.press(now < 1.5 ? "ArrowRight" : "ArrowLeft");
    await sleep(150);
  }
  const v = (await sl.locator(".slider-value").innerText()).trim();
  const label = (await sl.locator(".slider-label").innerText()).trim();
  await click(P(), P().locator("#popover .choice-row", { hasText: /^\s*Wył\.\s*$/ }).first());
  await sleep(300);
  await click(P(), disp);
  await sleep(300);
  return `${label}: ${v}`;
}
await item(158, "Koło zębate › Jednostki i siatka › Format stopni: minuty (27° 15′) – kąty tak pokazane; zostaje", async () => {
  await desk();
  const dec = await shownAngle();
  await gear("Jednostki i siatka");
  await click(P(), grow("Minuty"));
  await sleep(250);
  const lit = await isOn(grow("Minuty"));
  await gearClose();
  await reload();
  await gear("Jednostki i siatka");
  const keptF = await isOn(grow("Minuty"));
  await gearClose();
  const frac = await shownAngle();
  await gear("Jednostki i siatka");
  await click(P(), grow("Dziesiętny"));
  await gearClose();
  check(lit && keptF, `Minuty lit ${lit}, kept after a reload ${keptF}`);
  check(/\d+°\s*\d+′/.test(frac), `kept, but angles are not shown that way: with Minuty the draft analysis says "${frac}" (with Dziesiętny "${dec}") - the setting is read nowhere in the app`);
  return `Dziesiętny: "${dec}"; Minuty (kept after a reload): "${frac}"`;
});

// =============================================================================================== Przyciąganie
/** A line drawn by two clicks in a sketch on XY, off the grid's lines: its ends (mm). */
async function lineEnds() {
  await calm();
  await click(P(), P().locator("button.sn-word:visible", { hasText: /^\s*Szkic/ }).first());
  await sleep(500);
  const xy = P().locator("button.sn-word:visible", { hasText: /^\s*XY\s*$/ }).first();
  if (await xy.count()) await click(P(), xy);
  await sleep(1200);
  await P().keyboard.press("l");
  await sleep(300);
  const step = await gridStep();
  // (A third of a square off the lines, and far from the axes and the origin.)
  const a = await w2s(step * 3.33, step * 2.31, 0);
  const b = await w2s(step * 7.37, step * 5.29, 0);
  await clickAt(P(), a.x, a.y);
  await sleep(250);
  await clickAt(P(), b.x, b.y);
  await sleep(300);
  const iso = await P().evaluate(() => window.sg.app.view.grid.iso);
  for (let i = 0; i < 5 && (await st()).tool === "sketch"; i++) {
    const done = P().locator("button.sn-done:visible").first();
    if (await done.count()) await click(P(), done);
    else await P().keyboard.press("Escape");
    await sleep(450);
  }
  const ends = await P().evaluate(() => {
    const fs = window.sg.app.store.doc.features.filter((f) => f.type === "sketch");
    const l = (fs[fs.length - 1]?.entities ?? []).find((e) => e.kind === "line");
    return l ? [...l.a, ...l.b] : null;
  });
  await P().keyboard.press("Control+z");
  await sleep(600);
  check(ends, "no line drawn");
  const onGrid = ends.every((v) => Math.abs(v / step - Math.round(v / step)) < 1e-6);
  return { ends: ends.map((v) => +v.toFixed(3)), step, onGrid, iso };
}
await item(159, "Koło zębate › Przyciąganie › Siatka: wyłączona – punkty nie trafiają w siatkę; zostaje", async () => {
  await desk();
  const on = await lineEnds();
  const r = await keptToggle("Przyciąganie", "Siatka", (k) => k.snap?.grid);
  // (keptToggle put it back on: off once more for the line, then on.)
  await gear("Przyciąganie");
  await click(P(), grow("Siatka"));
  await gearClose();
  const off = await lineEnds();
  await gear("Przyciąganie");
  const txt = await polishOk(P(), GEAR, "Przyciąganie");
  await click(P(), grow("Siatka"));
  await gearClose();
  check(on.onGrid && !off.onGrid && r.stored === false, `on: ${on.ends} (step ${on.step}, on the grid ${on.onGrid}); off (kept: ${r.stored}): ${off.ends} (on the grid ${off.onGrid})`);
  return `on: a line clicked off the grid's lines ends on them (${on.ends.join(", ")}, squares of ${on.step} mm); off, kept after a reload: where clicked (${off.ends.join(", ")}); on again. The page: "${txt.replace(/\s+/g, " ").slice(0, 80)}…"`;
});

await item(160, "Koło zębate › Przyciąganie › Linie i punkty pomocnicze szkicu, punkty 3D, odległe krawędzie: zostają; licznik na pierwszej stronie", async () => {
  const out = [];
  for (const [label, key] of [["Linie prowadzące szkicu", "guideLines"], ["Punkty prowadzące szkicu", "guidePoints"], ["Punkty prowadzące 3D", "points3d"], ["Odległe krawędzie", "distantEdges"]]) {
    await gear();
    const before = (await gnav("Przyciąganie").locator(".pop-value").innerText()).trim();
    const r = await keptToggle("Przyciąganie", label, (k) => k.snap?.[key]);
    out.push(`${label}: ${r.was ? "wł." : "wył."} → ${r.now ? "wł." : "wył."} kept (the first page said "${before}")`);
  }
  return out.join("; ");
});

await item(161, "Koło zębate › Przyciąganie › OSNAP na bryłach: cztery wybory; zostaje", async () => {
  await gear("Przyciąganie");
  const names = await P().evaluate((G) => {
    const rows = [...document.querySelectorAll(`${G} .pop-heading, ${G} .pop-row`)];
    const i = rows.findIndex((e) => /OSNAP/.test(e.textContent) && e.classList.contains("pop-heading"));
    const out = [];
    for (const e of rows.slice(i + 1)) {
      if (!e.classList.contains("choice-row")) break;
      out.push(e.textContent.trim());
    }
    return out;
  }, GEAR);
  for (const n of names) {
    await click(P(), P().locator(`${GEAR} .choice-row`, { hasText: new RegExp(`^\\s*${n}\\s*$`) }).first());
    await sleep(200);
    check(await isOn(P().locator(`${GEAR} .choice-row`, { hasText: new RegExp(`^\\s*${n}\\s*$`) }).first()), `${n} not lit`);
  }
  const last = (await kept()).modelOsnap;
  await gearClose();
  await reload();
  await gear("Przyciąganie");
  const lit = (await P().locator(`${GEAR} .choice-row.active`).first().innerText()).trim();
  await click(P(), P().locator(`${GEAR} .choice-row`, { hasText: new RegExp(`^\\s*${names[0]}\\s*$`) }).first());
  check(names.length === 4 && last === "off" && lit === names[3], `the choices: ${names.join(", ")}; kept ${last}; lit after a reload "${lit}"`);
  return `${names.join(", ")}: each lit as picked; the last (${names[3]}) kept after a reload; back to ${names[0]}`;
});

await item(162, "Koło zębate › Przyciąganie › Przyciągaj punkty przy wybieraniu; Przezroczystość przy wybieraniu: zostają", async () => {
  const a = await keptToggle("Przyciąganie", "Punkty przyciągania przy zaznaczaniu", (k) => k.pickOsnap);
  const b = await keptToggle("Przyciąganie", "Prześwitujący model", (k) => k.clarifySeeThrough);
  return `each switched off and kept after a reload (${a.stored}, ${b.stored}); on again`;
});

await item(163, "Koło zębate › Przyciąganie › Pokaż: punkty pomocnicze, podpowiedzi przyciągania: zostają", async () => {
  const a = await keptToggle("Przyciąganie", "Punkty prowadzące\\s*$", (k) => k.showGuidePoints);
  const b = await keptToggle("Przyciąganie", "Podpowiedzi przyciągania", (k) => k.showSnapHints);
  return `each switched off and kept after a reload (${a.stored}, ${b.stored}); on again`;
});

await item(164, "Koło zębate › Przyciąganie › Test pióra: okienko ze zdarzeniami; zostaje", async () => {
  const box = () => P().evaluate(() => [...document.querySelectorAll("body > div")].some((d) => d.getClientRects().length && /pointer|pen|mouse|touch/i.test(d.textContent ?? "") && getComputedStyle(d).position === "fixed" && d.getBoundingClientRect().top < 200 && d.getBoundingClientRect().left < 400));
  const before = await box();
  const r = await keptToggle("Przyciąganie", "Test rysika", () => undefined);
  // keptToggle flipped it back off at its end: on once more to see the box, then off.
  await gear("Przyciąganie");
  await click(P(), grow("Test rysika"));
  await gearClose();
  const e = await EMPTY();
  await P().mouse.move(e.x, e.y, { steps: 4 });
  await sleep(300);
  const on = await box();
  await gear("Przyciąganie");
  await click(P(), grow("Test rysika"));
  await gearClose();
  await sleep(300);
  const off = await box();
  check(!before && r.now && on && !off, `the box: before ${before}, on ${on}, off ${off}`);
  return "on: a box at the top left shows the pointer's events; kept after a reload; off: gone";
});

// =============================================================================================== Wygląd
await item(165, "Koło zębate › Wygląd › Animuj kamerę: wyłączona – widok od razu na miejscu; zostaje", async () => {
  await box();
  const jump = async () => {
    // Zoomed in, then Dopasuj: how far along the camera is 60 ms after the click.
    const e = await EMPTY();
    await P().mouse.move(e.x, e.y);
    for (let i = 0; i < 4; i++) await P().mouse.wheel(0, -150);
    await sleep(900);
    const d0 = (await cam()).d;
    const b = await gearBtn().evaluate(() => 0);
    void b;
    const fitBtn = P().locator("button.right-btn:visible", { hasText: "Dopasuj" }).first();
    const t = await fitBtn.boundingBox();
    await P().mouse.move(t.x + t.width / 2, t.y + t.height / 2);
    await P().mouse.down();
    await P().mouse.up();
    await sleep(60);
    const d1 = (await cam()).d;
    await sleep(1200);
    const d2 = (await cam()).d;
    return (d1 - d0) / (d2 - d0);
  };
  const anim = await jump();
  const r = await keptToggle("Wygląd", "Animuj kamerę", (k) => k.animateCamera);
  await gear("Wygląd");
  await click(P(), grow("Animuj kamerę"));
  await gearClose();
  const still = await jump();
  await gear("Wygląd");
  await click(P(), grow("Animuj kamerę"));
  await gearClose();
  check(anim < 0.8 && still > 0.98 && r.stored === false, `60 ms after Dopasuj the camera was ${Math.round(anim * 100)}% of the way (animated), ${Math.round(still * 100)}% (off); kept ${r.stored}`);
  return `on: 60 ms after Dopasuj the camera is ${Math.round(anim * 100)}% of the way there (it moves); off, kept after a reload: ${Math.round(still * 100)}% - there at once; on again`;
});

await item(166, "Koło zębate › Wygląd › Ortogonalny: wyłączony – perspektywa; zostaje; pierwsza strona to mówi", async () => {
  const ortho = () => P().evaluate(() => window.sg.app.view.cam.ortho);
  const a = await ortho();
  await gear();
  const v0 = (await gnav("Wygląd").locator(".pop-value").innerText()).trim();
  await gear("Wygląd");
  await click(P(), grow("Ortogonalny"));
  await gearClose();
  const b = await ortho();
  await reload();
  const c = await ortho();
  await gear();
  const v1 = (await gnav("Wygląd").locator(".pop-value").innerText()).trim();
  await gear("Wygląd");
  await click(P(), grow("Ortogonalny"));
  await gearClose();
  check(a && !b && !c && v0 !== v1, `orthographic: ${a} → ${b}, after a reload ${c}; the first page "${v0}" → "${v1}"`);
  return `on: the view orthographic ("${v0}"); off: perspective, kept after a reload ("${v1}"); on again`;
});

await item(167, "Koło zębate › Wygląd › Pokaż siatkę i Pokaż osie: wyłączone – nie ma ich w widoku; zostają", async () => {
  const vis = () => P().evaluate(() => ({ grid: window.sg.app.view.grid.mesh.visible, axes: window.sg.app.view.axesGroup.visible }));
  const a = await vis();
  await gear("Wygląd");
  await click(P(), grow("Pokaż siatkę"));
  await click(P(), grow("Pokaż osie"));
  await gearClose();
  const b = await vis();
  await reload();
  const c = await vis();
  await gear();
  const v = (await gnav("Wygląd").locator(".pop-value").innerText()).trim();
  await gear("Wygląd");
  await click(P(), grow("Pokaż siatkę"));
  await click(P(), grow("Pokaż osie"));
  await gearClose();
  const d = await vis();
  check(a.grid && a.axes && !b.grid && !b.axes && !c.grid && !c.axes && d.grid && d.axes, `on ${JSON.stringify(a)}; off ${JSON.stringify(b)}; after a reload ${JSON.stringify(c)} ("${v}"); on again ${JSON.stringify(d)}`);
  return `off: no grid and no axes in the view, kept after a reload (the first page: "${v}"); on again: both back`;
});

await item(168, "Koło zębate: pierwsza strona – wiersze z bieżącymi wartościami, po polsku; otwiera i zamyka się", async () => {
  await gear();
  const txt = await polishOk(P(), GEAR, "Ustawienia rysunku");
  const rows = await P().locator(`${GEAR} .pop-nav:visible`).allInnerTexts();
  // (Four rows since 23.12: "3D printing & slicer" got a page of its own here, as asked for.)
  for (const p of ["Jednostki i siatka", "Przyciąganie", "Druk 3D i slicer", "Wygląd"]) {
    await gear(p);
    await polishOk(P(), GEAR, p);
    const back = P().locator(`${GEAR} .pop-back:visible`).first();
    check(await back.count(), `${p}: no way back`);
  }
  await gearClose();
  const closed = !(await shown(GEAR));
  check(rows.length === 4 && closed, `rows ${rows.length}; closed by its button ${closed}`);
  return `"${txt.replace(/\s+/g, " ").slice(0, 120)}"; each page opens, has ‹ Ustawienia, is Polish; the gear's button again closes it`;
});

const failed = t.finish([]);
writeFileSync(join(SHOTS, "settings-03b-results.json"), JSON.stringify({ results, blocked: [...new Set(blocked)] }, null, 1));
console.log(`requests to other hosts stopped: ${blocked.length} (${[...new Set(blocked.map((u) => new URL(u).host))].join(", ")})`);
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
