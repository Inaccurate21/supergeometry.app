/**
 * Etap 18 (work and big ones) as a hand does it, each item on a fresh page with a box made by Create › Basic solids:
 * 1. History › right-click a fillet › Dependencies: the box it rounds lit as used, the line under it says so in Polish;
 * 2. More › Lessons › From the model to the printer: the card goes on by itself as the box is there and Print Check
 *    is opened, the tool's button lit;
 * 3. Render › Ray tracing ticked, quickest quality: a picture made (not one colour), saved as PNG;
 * 4. Add-ons: the example pack with a WebAssembly importer installed; Insert › File with a .tri file: a body of its
 *    four triangles.
 * The project is read from the page (read only); taps and typing are real. Nothing leaves the machine.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/work18.real.mjs   (SG_ONLY=1,3)
 */
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { zipSync } from "fflate";
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("work18");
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
const word = (re) => P().locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A box from Create › Basic solids › Box (its sizes, where it stands and its operation typed or picked), the view fitted. */
async function box(o = {}, kind = "Prostopadłościan") {
  await click(P(), word(/^\s*Utwórz/));
  await sleep(300);
  await click(P(), word(/^\s*Bryły podstawowe/));
  await sleep(300);
  await click(P(), word(new RegExp(`^\\s*${kind}`)));
  await sleep(500);
  for (const [label, v] of Object.entries(o)) {
    const row = P().locator(".dialog:visible label.prim-row", { hasText: label });
    if (typeof v === "string" && !/^[\d.,-]+$/.test(v)) {
      await click(P(), row.locator("button.sg-select").first());
      await sleep(300);
      await click(P(), P().locator(".sg-select-list button:visible", { hasText: new RegExp(esc(v)) }).first());
      await sleep(300);
      continue;
    }
    const f = row.locator("input.prim-num").first();
    await click(P(), f);
    await P().keyboard.press("Control+a");
    await P().keyboard.type(String(v));
  }
  await click(P(), P().locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await idle();
  await click(P(), P().locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(700);
}
/** Create › a tool of its list (by its Polish name). */
async function create(name) {
  await click(P(), word(/^\s*Utwórz/));
  await sleep(300);
  await click(P(), word(new RegExp(`^\\s*${esc(name)}`)));
  await sleep(600);
}
async function more(...path) {
  await click(P(), P().locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first());
  await sleep(300);
  for (const p of path) {
    await click(P(), word(new RegExp(`^\\s*${esc(p)}`)));
    await sleep(400);
  }
  await sleep(500);
}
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
const sw = (re) => P().locator("button.sn-word:visible", { hasText: re }).first();
async function choose(re, option) {
  await click(P(), sw(re));
  await sleep(400);
  await click(P(), P().locator(".sn-sheet button:visible, .sn-choice:visible, .sg-select-list button:visible", { hasText: new RegExp(`^\\s*${option}\\s*$`) }).first());
  await sleep(700);
}
async function typeValue(re, v) {
  await click(P(), sw(re));
  await sleep(300);
  await P().keyboard.press("Control+a");
  await P().keyboard.type(String(v));
  await P().keyboard.press("Enter");
  await sleep(700);
}
const words = () => P().evaluate(() => [...document.querySelectorAll("button.sn-word, button.sn-verb")].filter((b) => b.getClientRects().length).map((b) => b.innerText.replace(/\s+/g, " ").trim()).join(" / "));
const doc = () => P().evaluate(() => JSON.parse(JSON.stringify({ joints: window.sg.app.store.doc.joints ?? [], pose: window.sg.app.store.doc.pose ?? {}, features: window.sg.app.store.doc.features, folders: window.sg.app.store.doc.folders ?? [], infills: window.sg.app.store.doc.infills ?? {} })));
const bodyIds = () => P().evaluate(() => window.sg.app.view.bodyList.map((b) => b.id));
/** A body's box, read off its mesh as shown. */
const boundsOf = (id) =>
  P().evaluate((id) => {
    const b = window.sg.app.view.body(id);
    if (!b) return null;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < b.positions.length; i += 3) for (let k = 0; k < 3; k++) ((lo[k] = Math.min(lo[k], b.positions[i + k])), (hi[k] = Math.max(hi[k], b.positions[i + k])));
    return { lo, hi };
  }, id);
const shownPoses = () => P().evaluate(() => Object.fromEntries([...(window.sg.app.view.poses ?? new Map())].map(([k, m]) => [k, [...m]])));
const toast = () => P().evaluate(() => document.querySelector("#toast")?.innerText ?? "");
async function assemblies() {
  await more("BIM", "Złożenia");
  await sleep(500);
}
async function addJoint(a, b) {
  await click(P(), word(/Dodaj złącze/));
  await sleep(600);
  await tap3(...a);
  await tap3(...b);
  await sleep(500);
}
const back = async () => {
  await click(P(), P().locator("button.sn-end-btn:visible[title='Gotowe']").first());
  await sleep(700);
};
const r2 = (v) => Math.round(v * 100) / 100;
const bstr = (b) => (b ? `[${b.lo.map(r2)}]–[${b.hi.map(r2)}]` : "none");
/** English words in what shows (the panel, a dialog, the message, a menu, the Browser's rows). */
const EN = /(?<!\p{L})(the|and|with|from|of|its|it|is|or|walls?|overhangs?|bed|thread|groove|passes|refold|drawers?|logs?|courses|profile|cylinder|stroke|rod|cope|tube|cap|plate|support)(?!\p{L})/iu;
async function english(sel = "#panel, .dialog, #toast, #ctx-menu, button.sn-word, .sg-select-list") {
  const text = await P().evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length).map((e) => `${e.innerText} ${e.title ?? ""}`).join(" | ").replace(/\s+/g, " "), sel);
  const s = text.replace(/\bmm\/s\b|\bmm\b|\bX\b|\bY\b|\bZ\b|\d+([.,]\d+)?/g, " ");
  const m = EN.exec(s);
  return m ? `"${m[0]}" in …${s.slice(Math.max(0, m.index - 60), m.index + 40)}…` : "";
}

async function item(nr, name, fn) {
  if (ONLY.length && !ONLY.includes(nr)) return;
  await t.step(`${nr}`, name, async () => {
    await desk();
    const errs0 = D.errors.length;
    try {
      const note = (await fn()) ?? "";
      const errs = D.errors.slice(errs0).filter((e) => !/net::ERR_FAILED/.test(e));
      check(!errs.length, `page errors: ${errs.join("; ").slice(0, 300)}`);
      return note;
    } catch (e) {
      await P().screenshot({ path: join(SHOTS, `work18-fail-${nr}.png`) }).catch(() => {});
      throw e;
    }
  });
}

const panel = () => P().evaluate(() => [...document.querySelectorAll("#panel .panel-head, #panel .panel-note, #panel .chips, button.sn-word")].map((e) => e.textContent.replace(/\s+/g, " ").trim()).join("\n"));
const enter = async () => {
  await P().keyboard.press("Enter");
  await sleep(800);
  await idle();
  await sleep(600);
};
const size = (b) => (b ? b.hi.map((v, k) => v - b.lo[k]) : null);
async function download(fn) {
  const [dl] = await Promise.all([P().waitForEvent("download", { timeout: 60000 }), fn()]);
  const path = join(SHOTS, `_work18-${dl.suggestedFilename()}`);
  await dl.saveAs(path);
  return { name: dl.suggestedFilename(), path, bytes: new Uint8Array(readFileSync(path)) };
}

// Box 1 (made by desk): -10..10 in X and Y, 0..20 in Z.


async function give(act, name, bytes) {
  const fc = P().waitForEvent("filechooser", { timeout: 15000 });
  await act();
  await (await fc).setFiles({ name, mimeType: "application/octet-stream", buffer: Buffer.from(bytes) });
}
const topBtn = (name) => P().locator("button.text-btn:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first();

await item(1, "History › Dependencies of a fillet: the box it rounds, what uses it", async () => {
  // A fillet on the box's top edges: the top face right-clicked, Modify › Fillet, confirmed.
  const [sx, sy] = await w2s(0, 0, 20);
  await clickAt(P(), sx, sy, { button: "right" });
  await sleep(600);
  for (const g of ["Modyfikuj", "Więcej"]) {
    if (await P().locator("#ctx-menu button.ctx-row:visible", { hasText: /^\s*Zaokrąglenie/ }).count()) break;
    const row = P().locator("#ctx-menu button.ctx-row:visible", { hasText: new RegExp(`^\\s*${g}`) }).first();
    if (await row.count()) await click(P(), row);
    await sleep(400);
  }
  await click(P(), P().locator("#ctx-menu button.ctx-row:visible", { hasText: /^\s*Zaokrąglenie/ }).first());
  await sleep(900);
  await P().keyboard.press("Enter");
  await idle();
  await sleep(600);
  const fs = (await doc()).features;
  check(fs.some((f) => f.type === "fillet"), `steps: ${fs.map((f) => f.type)}`);
  await click(P(), topBtn("Historia"));
  await sleep(600);
  const row = P().locator(".history-item:visible", { hasText: /Zaokrąglenie/ }).first();
  const bb = await row.boundingBox();
  await clickAt(P(), bb.x + 30, bb.y + bb.height / 2, { button: "right" });
  await sleep(500);
  await click(P(), P().locator("#ctx-menu button.ctx-row:visible", { hasText: /Zależności/ }).first());
  await sleep(600);
  const lit = await P().evaluate(() => [...document.querySelectorAll(".history-item")].map((li) => `${li.querySelector(".history-name")?.textContent?.trim()}:${["dep-self", "dep-uses", "dep-usedby", "dep-later"].filter((c) => li.classList.contains(c)).join("")}`));
  const line = await P().evaluate(() => document.querySelector(".history-deps")?.innerText.replace(/\s+/g, " ") ?? "");
  check(lit.some((x) => /Zaokrąglenie.*:dep-self/.test(x)) && lit.some((x) => /:dep-uses$/.test(x)), `rows: ${lit.join(", ")}`);
  check(/Używa: .+/.test(line) && /Używane przez: nic/.test(line), `the line: ${line}`);
  // Again: off.
  await clickAt(P(), bb.x + 30, bb.y + bb.height / 2, { button: "right" });
  await sleep(500);
  await click(P(), P().locator("#ctx-menu button.ctx-row:visible", { hasText: /Zależności/ }).first());
  await sleep(500);
  check(!(await P().locator(".history-deps").count()), "the line still there after Dependencies again");
  const en = await english("#history, #ctx-menu");
  check(!en, `English: ${en}`);
  return `${lit.join(", ")}; „${line}”`;
});

await item(2, "Lessons › From the model to the printer: the card goes on by itself", async () => {
  await click(P(), topBtn("Więcej"));
  await sleep(400);
  await click(P(), P().locator("#m-courses").first());
  await sleep(600);
  const titles = await P().locator(".course-pick:visible").allInnerTexts();
  check(titles.length === 5, `lessons: ${titles.join(" | ")}`);
  await click(P(), P().locator(".course-pick:visible", { hasText: /Od modelu do drukarki/ }).first());
  await sleep(1200);
  const card = () => P().evaluate(() => document.querySelector(".course-card")?.innerText.replace(/\s+/g, " ") ?? "");
  const c1 = await card();
  // (The box is there already: the first step done at once.)
  check(/2 \/ 5/.test(c1) && /Kontrola druku/.test(c1), `the card: ${c1}`);
  await create("Kontrola druku");
  await tap3(0, 0, 20);
  await sleep(1500);
  const c2 = await card();
  check(/3 \/ 5/.test(c2) && /Ściana na stół/.test(c2), `after Print Check: ${c2}`);
  await P().keyboard.press("Escape");
  await sleep(500);
  await click(P(), P().locator(".course-card button", { hasText: /^\s*Dalej\s*$/ }).first());
  await sleep(500);
  await click(P(), P().locator(".course-card button", { hasText: /^\s*Dalej\s*$/ }).first());
  await sleep(500);
  const c4 = await card();
  check(/5 \/ 5/.test(c4) && /Zakończ/.test(c4), `the last: ${c4}`);
  await click(P(), P().locator(".course-card button", { hasText: /^\s*Zakończ\s*$/ }).first());
  await sleep(400);
  check(!(await P().locator(".course-card").count()), "the card is still there after Finish");
  const en = await english(".course-card, .courses-dialog");
  check(!en, `English: ${en}`);
  return `${c1} → ${c2} → ${c4}`;
});

await item(3, "Render › Ray tracing: a picture made by tracing rays, saved", async () => {
  const R = ".render-studio";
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
  const tick = P().locator(`${R} .rs-row`, { hasText: /Śledzenie promieni/ }).locator("input").first();
  await click(P(), tick);
  await sleep(300);
  const t0 = Date.now();
  await click(P(), P().locator(`${R} button:visible`, { hasText: /Renderuj ten widok/ }).first());
  await sleep(1500);
  for (let i = 0; i < 600 && (await P().locator(`${R} button:visible`, { hasText: /^\s*(Zatrzymaj|Stop)\s*$/ }).count()); i++) await sleep(1000);
  await sleep(800);
  const secs = Math.round((Date.now() - t0) / 1000);
  const save = P().locator(`${R} button:visible`, { hasText: /^\s*Zapisz\s*$/ }).first();
  const f = await download(() => click(P(), save));
  check(/\.png$/i.test(f.name) && f.bytes.length > 10000, `saved ${f.name} ${f.bytes.length} B`);
  // The saved picture read back (decoded by the page): its size, and a spread of colours (not one flat colour).
  const spread = await P().evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const seen = new Set();
    let lo = 255, hi = 0;
    for (let i = 0; i < d.length; i += 4 * 97) {
      seen.add(`${d[i] >> 3},${d[i + 1] >> 3},${d[i + 2] >> 3}`);
      const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
      lo = Math.min(lo, l);
      hi = Math.max(hi, l);
    }
    return { w: c.width, h: c.height, colours: seen.size, darkest: Math.round(lo), lightest: Math.round(hi) };
  }, Buffer.from(f.bytes).toString("base64"));
  check(spread.w === 1280 && spread.h === 720 && spread.colours > 20 && spread.lightest - spread.darkest > 40, `the picture: ${JSON.stringify(spread)}`);
  const en = await english(`${R}`);
  check(!en, `English: ${en}`);
  return `ray traced in ${secs} s: ${JSON.stringify(spread)}; ${f.name}`;
});

await item(4, "Add-ons: a WebAssembly importer; Insert › File reads a .tri file", async () => {
  const zip = zipSync({ "pack.json": new Uint8Array(readFileSync("examples/addons/tri-importer/pack.json")), "tri.wasm": new Uint8Array(readFileSync("examples/addons/tri-importer/tri.wasm")) });
  await more("Dodatki");
  const win = P().locator(".addons-win").first();
  await win.waitFor({ state: "visible", timeout: 15000 });
  await give(() => click(P(), win.locator("button", { hasText: "Zainstaluj paczkę" })), "trojkaty.zip", zip);
  await P().waitForFunction(() => document.querySelector(".addons-win .addons-imp"), null, { timeout: 15000 });
  const row = await win.locator(".addons-imp").first().innerText();
  check(/\.tri → STL/.test(row), `the importer's row: ${row}`);
  const said = await toast();
  check(/Czyta: \.tri/.test(said), `toast: ${said}`);
  await P().keyboard.press("Escape");
  await sleep(300);
  await win.locator("button", { hasText: /✕|Zamknij/ }).first().click().catch(() => {});
  await sleep(300);
  // A tetrahedron 10 mm as raw float triangles.
  const Pt = [[0, 0, 0], [10, 0, 0], [0, 10, 0], [0, 0, 10]];
  const tri = new Float32Array([[0, 2, 1], [0, 1, 3], [0, 3, 2], [1, 2, 3]].flatMap((f) => f.flatMap((i) => Pt[i])).map((v) => v + 0));
  for (let i = 0; i < tri.length; i += 3) tri[i] += 50;
  const ids0 = await bodyIds();
  await give(() => more("Wstaw", "Plik"), "czworoscian.tri", new Uint8Array(tri.buffer));
  await P().waitForFunction((n) => window.sg.app.view.bodyList.length > n, ids0.length, { timeout: 30000 }).catch(() => {});
  await idle();
  const ids = await bodyIds();
  const fresh = ids.find((x) => !ids0.includes(x));
  const b = fresh ? await boundsOf(fresh) : null;
  const f = (await doc()).features.filter((x) => x.type === "import").pop();
  check(!!b && Math.abs(b.lo[0] - 50) < 0.01 && Math.abs(b.hi[0] - 60) < 0.01 && Math.abs(b.hi[2] - 10) < 0.01, `the new body: ${bstr(b)}`);
  check(f?.fileName === "czworoscian.stl" && f.format === "stl", `the step: ${JSON.stringify(f && { name: f.fileName, format: f.format })}`);
  // (The pack's own words - its about line - are its author's; the app's rows and messages are checked.)
  const en = await english(".addons-win .addons-imp, #toast");
  check(!en, `English: ${en}`);
  return `${row}; body ${bstr(b)}; step ${f?.fileName}`;
});


await item(5, "Render › Ray tracing in the Technical illustration style: the edges drawn over the traced picture (clay has none)", async () => {
  const R = ".render-studio";
  await more("Render");
  await sleep(800);
  const pick = async (row, re) => {
    await click(P(), P().locator(`${R} .rs-row`, { hasText: row }).locator("button.sg-select").first());
    await sleep(300);
    await click(P(), P().locator(".sg-select-list button.sg-select-row:visible", { hasText: re }).first());
    await sleep(300);
  };
  await pick(/Rozmiar/, /HD 1280/);
  await pick(/Jakość/, /Szybki podgląd/);
  const tick = P().locator(`${R} .rs-row`, { hasText: /Śledzenie promieni/ }).locator("input").first();
  if (!(await tick.isChecked())) await click(P(), tick);
  await sleep(300);
  /** Rendered and saved; how many pixels are near black (the edges' colour is #1b1d21). */
  const shot = async () => {
    await click(P(), P().locator(`${R} button:visible`, { hasText: /Renderuj ten widok/ }).first());
    await sleep(1500);
    for (let i = 0; i < 600 && (await P().locator(`${R} button:visible`, { hasText: /^\s*(Zatrzymaj|Stop)\s*$/ }).count()); i++) await sleep(1000);
    await sleep(800);
    const f = await download(() => click(P(), P().locator(`${R} button:visible`, { hasText: /^\s*Zapisz\s*$/ }).first()));
    return P().evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let black = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] < 60 && d[i + 1] < 60 && d[i + 2] < 60) black++;
      return { w: c.width, black };
    }, Buffer.from(f.bytes).toString("base64"));
  };
  await pick(/^\s*Styl/, /Glina/);
  const clay = await shot();
  await pick(/^\s*Styl/, /Ilustracja techniczna/);
  const tech = await shot();
  check(clay.w === 1280 && tech.w === 1280, `sizes: ${clay.w}, ${tech.w}`);
  // (Lines a pixel wide: a 20 mm box's dozen edges come to several hundred near-black pixels.)
  check(tech.black > 300 && tech.black > clay.black * 5 + 300, `near-black pixels: clay ${clay.black}, technical ${tech.black}`);
  return `near-black pixels: clay ${clay.black}, technical ${tech.black}`;
});


await item(6, "A face painted red from its menu, then a half-clear decal on it: both in the rendered picture, ray traced and plain alike", async () => {
  const R = ".render-studio";
  const pick = async (row, re) => {
    await click(P(), P().locator(`${R} .rs-row`, { hasText: row }).locator("button.sg-select").first());
    await sleep(300);
    await click(P(), P().locator(".sg-select-list button.sg-select-row:visible", { hasText: re }).first());
    await sleep(300);
  };
  /** Rendered (traced or not) and saved; how many pixels are clearly red. */
  const shot = async (traced) => {
    await more("Render");
    await sleep(800);
    await pick(/Rozmiar/, /HD 1280/);
    await pick(/Jakość/, /Szybki podgląd/);
    await pick(/^\s*Styl/, /Zdjęcie(?! z)/);
    const tick = P().locator(`${R} .rs-row`, { hasText: /Śledzenie promieni/ }).locator("input").first();
    if ((await tick.isChecked()) !== traced) await click(P(), tick);
    await sleep(300);
    await click(P(), P().locator(`${R} button:visible`, { hasText: /Renderuj ten widok/ }).first());
    await sleep(1500);
    for (let i = 0; i < 600 && (await P().locator(`${R} button:visible`, { hasText: /^\s*(Zatrzymaj|Stop)\s*$/ }).count()); i++) await sleep(1000);
    await sleep(800);
    const f = await download(() => click(P(), P().locator(`${R} button:visible`, { hasText: /^\s*Zapisz\s*$/ }).first()));
    await P().keyboard.press("Escape");
    await sleep(600);
    return P().evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let red = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > d[i + 1] + 30 && d[i] > d[i + 2] + 30) red++;
      return red;
    }, Buffer.from(f.bytes).toString("base64"));
  };
  const before = await shot(true);
  // The box's top face, from its right-click menu: Face Appearance › its first colour (red).
  const [sx, sy] = await w2s(0, 0, 20);
  await clickAt(P(), sx, sy, { button: "right" });
  await sleep(700);
  const menuText = async () => P().evaluate(() => document.querySelector("#ctx-menu")?.innerText.replace(/\s+/g, " ") ?? "(no menu)");
  for (const g of ["Więcej", "Modyfikuj", "Utwórz", "Przekształć"]) {
    if (/Wygląd ściany/.test(await menuText())) break;
    const row = P().locator("#ctx-menu button.ctx-row:visible", { hasText: new RegExp(`^\\s*${g}`) }).first();
    if (await row.count()) {
      await click(P(), row);
      await sleep(400);
    }
  }
  await click(P(), P().locator("#ctx-menu button:visible", { hasText: /Wygląd ściany/ }).first());
  await sleep(800);
  const looks = await P().evaluate(() => JSON.parse(JSON.stringify(window.sg.app.store.doc.faceLooks ?? [])));
  check(looks.length === 1 && looks[0].color, `the face's look: ${JSON.stringify(looks)}`);
  await P().keyboard.press("Escape");
  await sleep(400);
  const traced = await shot(true);
  const plain = await shot(false);
  check(before < 200 && traced > 20000 && plain > 20000, `red pixels: before ${before}, ray traced ${traced}, plain ${plain}`);
  // A decal on the same face: a picture, red all over, its right half clear (the body under it shows there).
  const png = await P().evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const g = c.getContext("2d");
    g.fillStyle = "#e01010";
    g.fillRect(0, 0, 32, 64);
    return c.toDataURL("image/png").split(",")[1];
  });
  // (Its tools as the line at the bottom has them, the face picked: Face Appearance opens its list - the colours,
  // the decal, as the body.)
  const faceLook = async () => {
    await P().keyboard.press("Escape");
    await sleep(300);
    await clickAt(P(), sx, sy);
    await sleep(700);
    // (The pick's own tools - Delete, Colour, its look - are under More, the button at the line's end.)
    await click(P(), P().locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first());
    await sleep(500);
    const btn = P().locator("button:visible", { hasText: /^\s*Wygląd ściany/ }).first();
    check(await btn.count(), `Face Appearance among: ${(await words()).slice(-900)}`);
    await click(P(), btn);
    await sleep(500);
  };
  const flyRow = (re) => P().locator("button:visible", { hasText: re }).last();
  await faceLook();
  // (Back to the body's own colour first: only the decal then makes red.)
  await click(P(), flyRow(/Jak bryła/));
  await sleep(600);
  await faceLook();
  const fc = P().waitForEvent("filechooser", { timeout: 15000 });
  await click(P(), flyRow(/Naklejka/));
  await (await fc).setFiles([{ name: "pol.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") }]);
  await sleep(800);
  await P().locator(".dialog:visible .text-field").first().waitFor({ timeout: 10000 });
  // As wide as the face (20), its middle at the face's middle.
  const wf = P().locator(".dialog:visible .text-field").first();
  await click(P(), wf);
  await P().keyboard.press("Control+a");
  await P().keyboard.type("20");
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*OK/ }).first());
  await sleep(1500);
  const decals = await P().evaluate(() => (window.sg.app.store.doc.faceLooks ?? []).filter((l) => l.decal && !l.color).length);
  check(decals === 1, `decals on the face: ${decals}`);
  await P().keyboard.press("Escape");
  await sleep(300);
  await P().keyboard.press("Escape");
  await sleep(400);
  const half = await shot(true);
  // Half the face red now (the clear half: the body's own colour, not black or a hole).
  const halfPlain = await shot(false);
  check(half > traced * 0.3 && half < traced * 0.7 && halfPlain > plain * 0.3 && halfPlain < plain * 0.7, `red pixels with the half-clear decal: ray traced ${half}, plain ${halfPlain} (the whole face ${traced}, ${plain})`);
  return `red pixels: before ${before}, ray traced ${traced}, plain ${plain} (the face ${looks[0]?.color}); the half-clear decal ${half}, ${halfPlain}`;
});

const failed = t.finish([]);
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
