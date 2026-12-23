/**
 * Etap 17 (production 2) as a hand does it, each item on a fresh page with boxes made by Create › Basic solids:
 * 1. Print Check: a T (a wide bar joined on a post) tapped: the overhangs (the bar's underside less the post), what
 *    stands on the bed, the walls; the marks shown;
 * 2. Turning: a Ø30 × 40 cylinder, Thread and Groove switched on: their passes said, the G-code has G32;
 * 3. A plate with a flange; Flat Pattern › Refold: a new body as big as the sheet; To Sketch, then Refold of the sketch;
 * 4. Face painted another colour, 3MF saved: its triangles painted with the second filament slot;
 * 5. Cabinet with 3 drawers; 6. Log Frame; 7. Slotted Profile 3030; 8. Air Cylinder Ø32 - each a body (or several);
 * 9. Tube Cope Template: the DXF saved, a sketch made, what it says;
 * 10. A frame along a sketch line, Open ends › End cap: two caps more.
 * The project is read from the page (read only); taps and typing are real. Nothing leaves the machine.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/bodies16.real.mjs   (SG_ONLY=1,3)
 */
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("production17");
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
      await P().screenshot({ path: join(SHOTS, `production17-fail-${nr}.png`) }).catch(() => {});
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
  const path = join(SHOTS, `_production17-${dl.suggestedFilename()}`);
  await dl.saveAs(path);
  return { name: dl.suggestedFilename(), path, bytes: new Uint8Array(readFileSync(path)) };
}

// Box 1 (made by desk): -10..10 in X and Y, 0..20 in Z.

await item(1, "Print Check: a T - the bar's underside hangs out, the post stands on the bed", async () => {
  await box({ "Szerokość (X)": 60, "Odsunięcie od płaszczyzny": 20, Wysokość: 5, Operacja: "Połącz" });
  const ids = await bodyIds();
  check(ids.length === 1, `one body (joined): ${ids}`);
  await create("Kontrola druku");
  await tap3(0, 0, 25);
  // (The walls are judged from the layers now, in a worker: wait for them.)
  await P().waitForFunction(() => [...document.querySelectorAll("#panel .panel-note")].some((e) => /^Ścianki: w żadnej|^Cienkie ścianki/.test(e.textContent)), null, { timeout: 30000 }).catch(() => {});
  const text = await panel();
  check(/Nawisy: 800 mm²/.test(text), `overhangs: ${text.slice(0, 400)}`);
  check(/Na stole: 400 mm²/.test(text), `on the bed: ${text.slice(0, 400)}`);
  check(/Mieści się na stole/.test(text), "fits the bed");
  // (Walls judged from the layers now: the line says nothing in any layer is thinner than the wall asked.)
  check(/Ścianki: w żadnej warstwie nic cieńszego niż 0[.,]8/.test(text) && /Nic nie zaczyna się w powietrzu/.test(text), `walls: ${text.slice(0, 600)}`);
  check((await P().evaluate(() => window.sg.app.tool?.id)) === "printCheck", "the tool open");
  const en = await english();
  check(!en, `English: ${en}`);
  await typeValue(/Podpory powyżej/, 89);
  const t2 = await panel();
  check(/Brak nawisów|Nawisy: 800/.test(t2), `at 89°: ${t2.slice(0, 200)}`);
  await P().keyboard.press("Escape");
  await sleep(500);
  return text.split("\n").filter((l) => /Nawisy|Na stole|Ścianki|stole/.test(l)).slice(0, 4).join(" / ");
});

await item(2, "Turning: a Ø30 × 40 cylinder, Thread and Groove on: their passes, G32 in the G-code", async () => {
  await P().keyboard.press("Control+z");
  await sleep(800);
  await box({ "Środek: w poprzek": 0, "Środek: wzdłuż płaszczyzny": 0, Średnica: 30, Wysokość: 40 }, "Walec");
  const ids = await bodyIds();
  await create("Toczenie (tokarka)");
  await tap3(0, 0, 40);
  await sleep(1500);
  check((await P().evaluate(() => window.sg.app.tool?.id)) === "lathe", "the lathe open");
  await click(P(), word(/^\s*Gwint\s*$/));
  await sleep(800);
  await click(P(), word(/^\s*Rowek\s*$/));
  await sleep(800);
  const text = await panel();
  check(/Gwint: 6 przejść \(G32\)/.test(text), `thread: ${text.slice(0, 500)}`);
  check(/Rowek: 1 wcięcie/.test(text), `groove: ${text.slice(0, 500)}`);
  const en = await english();
  check(!en, `English: ${en}`);
  const f = await download(() => click(P(), P().locator("button:visible", { hasText: /^\s*Zapisz G-code\s*$/ }).first()));
  const g = new TextDecoder().decode(f.bytes);
  check(/G32 Z-10 F1\.5/.test(g), `G-code: ${g.split("\n").filter((l) => /G32/.test(l)).slice(0, 2)}`);
  check((g.match(/\(groove\)/g) ?? []).length === 1, "one groove plunge");
  await P().keyboard.press("Escape");
  return `${ids.length} bodies; ${text.split("\n").filter((l) => /Gwint:|Rowek:/.test(l)).join(" / ")}; ${f.name}: ${(g.match(/G32/g) ?? []).length} × G32`;
});

await item(3, "Refold: a plate with a flange; Flat Pattern › Refold, then To Sketch and Refold of the sketch", async () => {
  await P().keyboard.press("Control+z");
  await sleep(800);
  await box({ "Szerokość (X)": 100, "Głębokość (Y)": 60, Wysokość: 2 });
  await create("Kołnierz");
  await tap3(0, -30, 2);
  await enter();
  const [sheet] = await bodyIds();
  const b0 = await boundsOf(sheet);
  check(b0 && b0.hi[2] > 10, `the flange made: ${bstr(b0)}`);
  await create("Rozwinięcie");
  await tap3(0, 0, 2);
  await sleep(2500);
  const en = await english(".dialog");
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*Zagnij ponownie\s*$/ }).first());
  for (let i = 0; i < 60 && (await bodyIds()).length < 2; i++) await sleep(1000);
  await idle();
  const ids = await bodyIds();
  const b1 = await boundsOf(ids.find((x) => x !== sheet));
  const s0 = size(b0);
  const s1 = size(b1);
  check(ids.length === 2, `bodies ${ids.join()}; „${await toast()}”`);
  check(ids.length === 2 && s1 && s0.every((v, k) => Math.abs(v - s1[k]) < 1), `refolded ${bstr(b1)} (${s1?.map(r2)}) vs the sheet ${s0.map(r2)}`);
  check(b1.lo[0] > b0.hi[0], "beside the sheet");
  const said = await toast();
  // (Etap 23: the refolded sheet an exact solid - flat faces and the bend's two cylinders.)
  check(/Zagięto: 1 gięcie, jako bryła dokładna \(.*walce: 2/.test(said), `„${said}”`);
  const imp = (await doc()).features.filter((f) => f.type === "import").pop();
  check(imp?.format === "brep", `put in as ${imp?.format}`);
  check(!en, `English: ${en}`);
  // To Sketch, then Refold the sketch (a tap on its outline).
  await create("Rozwinięcie");
  await tap3(0, 0, 2);
  await sleep(2500);
  await click(P(), P().locator(".dialog:visible button", { hasText: /Do szkicu/ }).first());
  await sleep(1500);
  const sk = (await doc()).features.filter((f) => f.type === "sketch").pop();
  check(sk?.flatOf?.bends?.length === 1, `the sketch knows its bends: ${JSON.stringify(sk?.flatOf)}`);
  const ln = sk.entities.find((e) => e.kind === "line" && !e.construction && Math.abs(e.a[1] - e.b[1]) < 1e-6);
  await click(P(), P().locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(700);
  await create("Zagnij ponownie");
  // (Inside the outline, by its edge: the shape.)
  await tap3((ln.a[0] + ln.b[0]) / 2, ln.a[1] + 5, 0);
  for (let i = 0; i < 60 && (await bodyIds()).length < 3; i++) await sleep(1000);
  await idle();
  const ids2 = await bodyIds();
  const b2 = await boundsOf(ids2.find((x) => !ids.includes(x)));
  const s2 = size(b2);
  check(ids2.length === 3 && s2 && s0.every((v, k) => Math.abs(v - s2[k]) < 1), `refolded from the sketch ${bstr(b2)} vs ${s0.map(r2)}`);
  return `sheet ${s0.map(r2).join(" × ")}; refolded ${s1.map(r2).join(" × ")}; from the sketch ${s2?.map(r2).join(" × ")}; „${said.trim()}”`;
});

await item(4, "A face painted another colour; the 3MF paints its triangles with the second slot", async () => {
  const [sx, sy] = await w2s(0, 0, 20);
  await clickAt(P(), sx, sy, { button: "right" });
  await sleep(700);
  // (Under one of the menu's groups: each opened in turn till it shows.)
  const menuText = async () => P().evaluate(() => document.querySelector("#ctx-menu")?.innerText.replace(/\s+/g, " ") ?? "(no menu)");
  for (const g of ["Więcej", "Modyfikuj", "Utwórz", "Przekształć"]) {
    if (/Wygląd ściany/.test(await menuText())) break;
    const row = P().locator("#ctx-menu button.ctx-row:visible", { hasText: new RegExp(`^\\s*${g}`) }).first();
    if (await row.count()) {
      await click(P(), row);
      await sleep(400);
    }
  }
  check(/Wygląd ściany/.test(await menuText()), `the menu: ${(await menuText()).slice(0, 400)}`);
  await click(P(), P().locator("#ctx-menu button:visible, .ctx-menu button:visible", { hasText: /Wygląd ściany/ }).first());
  await sleep(500);
  // (From the right-click menu, a tool of variants gives its first: the first colour.)
  const looks = await P().evaluate(() => window.sg.app.store.doc.faceLooks ?? []);
  check(looks.length === 1 && looks[0].color, `the face's look: ${JSON.stringify(looks)}`);
  await more("Drukuj / Udostępnij");
  const f = await download(() => click(P(), P().locator(".dialog:visible button, .dialog:visible .row", { hasText: /^\s*3MF/ }).first()));
  const zip = unzipSync(f.bytes);
  const model = strFromU8(zip["3D/3dmodel.model"]);
  const painted = (model.match(/paint_color="8"/g) ?? []).length;
  check(painted >= 2, `painted triangles: ${painted}`);
  check(/slic3rpe:mmu_segmentation="8"/.test(model) && /xmlns:slic3rpe=/.test(model), "both names, the namespace");
  const cfg = strFromU8(zip["Metadata/Slic3r_PE_model.config"] ?? new Uint8Array());
  check(/key="extruder" value="1"/.test(cfg), `the body on slot 1: ${cfg.slice(0, 200)}`);
  await P().keyboard.press("Escape");
  return `${f.name}: ${painted} triangles painted with slot 2 (the face's ${looks[0].color})`;
});

await item(5, "Cabinet with 3 drawers: a body each board", async () => {
  await P().keyboard.press("Control+z");
  await sleep(800);
  await create("Szafka");
  await typeValue(/Szuflady/, 3);
  const text = await panel();
  const en = await english();
  await enter();
  const ids = await bodyIds();
  const names = await P().evaluate(() => window.sg.app.view.bodyList.map((b) => b.name));
  check(ids.length === 24, `bodies: ${ids.length}`);
  check(names.some((n) => /Szuflada 3 front/.test(n)) || names.some((n) => /Drawer 3 front/.test(n)), `names: ${names.slice(-6)}`);
  check(!en, `English: ${en}`);
  return `${ids.length} boards; ${(text.match(/\d+ × [\d ×.,]+/g) ?? []).slice(0, 4).join(" · ")}`;
});

await item(6, "Log Frame: 8 courses, 16 logs, notched", async () => {
  await P().keyboard.press("Control+z");
  await sleep(800);
  await create("Rama z bali");
  const text = await panel();
  const en = await english();
  await enter();
  const ids = await bodyIds();
  check(ids.length === 16, `logs: ${ids.length}`);
  const b = await boundsOf(ids[0]);
  check(b && Math.abs(size(b)[0] - 3500) < 1 && Math.abs(size(b)[2] - 200) < 1, `the first log ${bstr(b)}`);
  check(/8 × Ø200 × 3500/.test(text), `cut list: ${text.slice(0, 300)}`);
  check(!en, `English: ${en}`);
  return `${ids.length} logs; first ${size(b).map(r2).join(" × ")}`;
});

await item(7, "Slotted Profile 3030 × 500", async () => {
  await P().keyboard.press("Control+z");
  await sleep(800);
  await create("Profil rowkowy");
  await choose(/Profil\s*2020/, "3030");
  const en = await english();
  await enter();
  const ids = await bodyIds();
  const b = await boundsOf(ids[0]);
  check(ids.length === 1 && Math.abs(size(b)[0] - 30) < 0.01 && Math.abs(size(b)[2] - 500) < 0.01, `${ids.length}: ${bstr(b)}`);
  check(!en, `English: ${en}`);
  return `3030: ${size(b).map(r2).join(" × ")}`;
});

await item(8, "Air Cylinder Ø32 × 100: the tube and the rod, its forces", async () => {
  await P().keyboard.press("Control+z");
  await sleep(800);
  await create("Siłownik pneumatyczny");
  const text = await panel();
  check(/483 N przy wysuwaniu, 415 N przy chowaniu/.test(text), `forces: ${text.slice(0, 400)}`);
  const en = await english();
  await enter();
  const ids = await bodyIds();
  const tube = await boundsOf(ids[0]);
  check(ids.length === 2 && Math.abs(size(tube)[0] - 45) < 0.01 && Math.abs(tube.hi[2] - 194) < 0.01, `${ids.length}: ${bstr(tube)}`);
  check(!en, `English: ${en}`);
  return `tube ${size(tube).map(r2).join(" × ")}; ${(text.match(/Tłoczysko[^\n]*/) ?? [""])[0]}`;
});

await item(9, "Tube Cope Template Ø25 on Ø40 at 90°: the DXF, a sketch, what it says", async () => {
  await create("Szablon cięcia rury pod rurę");
  const en = await english(".dialog");
  const n0 = (await doc()).features.length;
  const f = await download(() => P().keyboard.press("Enter"));
  await sleep(800);
  const dxf = new TextDecoder().decode(f.bytes);
  const said = await toast();
  check(/LWPOLYLINE/.test(dxf) && /WRAP 78\.5398 MM ROUND/.test(dxf), `DXF: ${dxf.slice(0, 120)}`);
  check(/78[,.]5 mm obwodu, 4[,.]4 mm głębokości/.test(said), `„${said}”`);
  const fs = (await doc()).features;
  check(fs.length === n0 + 1 && fs.at(-1).type === "sketch", "a sketch made");
  check(!en, `English: ${en}`);
  return `${f.name}; „${said.trim()}”`;
});

await item(10, "A frame along a sketch line with end caps: two caps more", async () => {
  await P().keyboard.press("Control+z");
  await sleep(800);
  await click(P(), word(/^\s*Szkic/));
  await sleep(500);
  await click(P(), P().locator("button.sn-verb", { hasText: /^XY$/ }).first());
  await sleep(1500);
  await P().keyboard.press("l");
  await sleep(300);
  await clickAt(P(), 600, 600);
  await clickAt(P(), 1000, 600);
  await P().keyboard.press("Escape");
  await sleep(300);
  await P().keyboard.press("Escape");
  await sleep(300);
  const fin = P().locator("button.sn-exit:visible, button.sn-verb:visible, button.sn-word:visible", { hasText: /Zakończ szkic|Wyjdź/ }).first();
  if (await fin.count()) await click(P(), fin);
  await sleep(1500);
  await create("Ramka");
  let hit = 0;
  for (const y of [595, 600, 606, 612, 617, 624, 590]) {
    await clickAt(P(), 800, y);
    await sleep(900);
    if ((await bodyIds()).length >= 1) {
      hit = y;
      break;
    }
  }
  check(hit > 0, "the line could not be tapped for the frame");
  await choose(/Końce otwarte/, "Zaślepka");
  const en = await english();
  await enter();
  const ids = await bodyIds();
  const f = (await doc()).features.filter((x) => x.type === "frame").pop();
  check(ids.length === 3 && f?.ends === "cap" && f.endThick === 3, `bodies ${ids.length}; ${JSON.stringify(f && { ends: f.ends, t: f.endThick })}`);
  check(!en, `English: ${en}`);
  return `${ids.length} bodies: the member and two caps (${f.endThick} mm)`;
});

await item(11, "Moulding Check: the box tapped - its nominal wall, its upright faces short of draft, marked on it; no draft asked: none", async () => {
  await create("Kontrola formowania");
  await tap3(0, 0, 20);
  await sleep(2000);
  const text = await panel();
  check((await P().evaluate(() => window.sg.app.tool?.id)) === "mouldCheck", "the tool open");
  check(/Ścianka nominalna: 20/.test(text), `nominal: ${text.slice(0, 400)}`);
  // (Its four sides, 20 × 20 each, stand straight along Z.)
  check(/Pochylenie mniejsze niż 1° wzdłuż kierunku wyjmowania: 1600 mm²/.test(text), `draft: ${text.slice(0, 500)}`);
  const marked = await P().evaluate(() => {
    let blue = 0;
    window.sg.app.view.scene.traverse((o) => {
      const c = o.geometry?.attributes?.color;
      if (!c || !o.visible) return;
      for (let i = 0; i < c.count; i++) if (c.getZ(i) > 0.8 && c.getX(i) < 0.4) blue++;
    });
    return blue;
  });
  check(marked > 0, `blue (no draft) marked on the part: ${marked}`);
  const en = await english();
  check(!en, `English: ${en}`);
  await typeValue(/Najmniejsze pochylenie/, 0);
  const t2 = await panel();
  check(/Każda ściana wzdłuż kierunku wyjmowania jest pochylona co najmniej o 0°/.test(t2), `no draft asked: ${t2.slice(0, 400)}`);
  await choose(/Wyjmowana z formy wzdłuż/, "\\+X");
  await P().keyboard.press("Escape");
  await sleep(500);
  return text.split("\n").filter((l) => /nominalna|Pochylenie|Żebra|Grubsze|Cieńsze|Nic/.test(l)).slice(0, 5).join(" / ");
});

await item(12, "Turning: a nose radius 0.8 typed - the finishing pass written for its imaginary tip; a thread in the bore of a solid part refused", async () => {
  await P().keyboard.press("Control+z");
  await sleep(800);
  await box({ "Środek: w poprzek": 0, "Środek: wzdłuż płaszczyzny": 0, Średnica: 30, Wysokość: 40 }, "Walec");
  await create("Toczenie (tokarka)");
  await tap3(0, 0, 40);
  await sleep(1500);
  await typeValue(/Promień naroża płytki/, 0.8);
  const text = await panel();
  check(/Wykańczanie liczone dla promienia naroża 0[.,]8 mm/.test(text), `nose: ${text.slice(0, 500)}`);
  const f = await download(() => click(P(), P().locator("button:visible", { hasText: /^\s*Zapisz G-code\s*$/ }).first()));
  const g = new TextDecoder().decode(f.bytes);
  // (A cylinder: its contact point R behind the imaginary tip - the pass from Z-0.8 at Ø30.)
  const fin = g.split("(finish)\n")[1]?.split("\n").slice(0, 3) ?? [];
  check(fin.some((l) => /^G1 X30 Z-0\.8 F/.test(l)), `finish: ${fin}`);
  await click(P(), word(/^\s*Gwint\s*$/));
  await sleep(800);
  await choose(/Rodzaj gwintu/, "W otworze");
  const t2 = await panel();
  check(/W tym miejscu nie ma otworu, w którym można naciąć gwint/.test(t2), `inside on a solid: ${t2.slice(0, 300)}`);
  const en = await english();
  check(!en, `English: ${en}`);
  await P().keyboard.press("Escape");
  return `${fin[1] ?? fin[0]}; ${t2.split("\n")[0]}`;
});

await item(13, "Air Cylinder to ISO 6432: the standard switched, Ø16 picked - a round tube Ø18 and the rod, its forces", async () => {
  await P().keyboard.press("Control+z");
  await sleep(800);
  await create("Siłownik pneumatyczny");
  await choose(/Norma/, "ISO 6432 \\(okrągły, mini\\)");
  await choose(/^\s*Otwór/, "Ø16");
  const text = await panel();
  check(/Tłoczysko Ø6 M6, rura Ø18, czop M16×1[.,]5/.test(text), `sizes: ${text.slice(0, 500)}`);
  check(/121 N przy wysuwaniu, 104 N przy chowaniu/.test(text), `forces: ${text.slice(0, 500)}`);
  const en = await english();
  await enter();
  const ids = await bodyIds();
  const tube = await boundsOf(ids[0]);
  check(ids.length === 2 && Math.abs(size(tube)[0] - 18) < 0.05 && Math.abs(size(tube)[1] - 18) < 0.05, `${ids.length}: ${bstr(tube)}`);
  check(!en, `English: ${en}`);
  return `tube ${size(tube).map(r2).join(" × ")}; ${(text.match(/Tłoczysko[^\n]*/) ?? [""])[0]}`;
});

await item(14, "Layers: dowel holes 1 × Ø4 typed and numbers turned on, Enter - four layers, each with the hole at the same spot and its number engraved", async () => {
  await P().keyboard.press("Control+z");
  await sleep(800);
  await P().keyboard.press("Control+z");
  await sleep(800);
  await box();
  await create("Warstwy");
  await tap3(0, 0, 20);
  await sleep(1200);
  await typeValue(/Grubość warstwy/, 5);
  await typeValue(/Otwory na kołki/, 1);
  await typeValue(/Średnica kołka/, 4);
  await click(P(), sw(/Numer na każdej warstwie/));
  await sleep(1500);
  const en = await english();
  await enter();
  await sleep(1500);
  const f = (await doc()).features.find((x) => x.type === "bodyCut");
  check(f && f.mode === "slices" && f.dowels === 1 && f.dowelDiameter === 4 && f.numbers === true, `the step: ${JSON.stringify(f)}`);
  const ids = await bodyIds();
  check(ids.length === 4, `layers: ${ids.join(", ")}`);
  // The hole: the mesh's points 2 from the middle (the dowel goes where the layers have the most room - the middle,
  // to the step of the search, 1/60 of the side).
  const holes = await P().evaluate((ids) => ids.map((id) => {
    const b = window.sg.app.view.body(id);
    let n = 0;
    for (let i = 0; i < b.positions.length; i += 3) if (Math.abs(Math.hypot(b.positions[i], b.positions[i + 1]) - 2) < 0.3) n++;
    return n;
  }), ids);
  check(holes.every((n) => n > 8), `the hole's wall round the middle in every layer: ${holes}`);
  check(!en, `English: ${en}`);
  return `${ids.length} layers; hole points ${holes.join("/")}`;
});

await item(15, "Panels: a 3000 × 1000 × 18 board, Dovetail tabs picked, Enter - two pieces joined by three tabs, the first reaching past the cut", async () => {
  await P().keyboard.press("Control+z");
  await sleep(800);
  await P().keyboard.press("Control+z");
  await sleep(800);
  await box({ "Szerokość (X)": 3000, "Głębokość (Y)": 1000, Wysokość: 18 });
  await create("Panele");
  const ids0 = await bodyIds();
  const b0 = await boundsOf(ids0[ids0.length - 1]);
  await tap3((b0.lo[0] + b0.hi[0]) / 2, (b0.lo[1] + b0.hi[1]) / 2, b0.hi[2]);
  await sleep(1200);
  await choose(/Złącza na cięciach/, "Jaskółcze ogony \\(puzzle\\)");
  const text = await panel();
  check(/Szerokość szyjki ogona/.test(text + (await words())), `the neck's field: ${(await words()).slice(0, 300)}`);
  const en = await english();
  await enter();
  await sleep(1500);
  const f = (await doc()).features.find((x) => x.type === "bodyCut" && x.mode === "panels");
  check(f && f.joint === "dovetail" && f.jointSize === 40, `the step: ${JSON.stringify(f)}`);
  const ids = await bodyIds();
  const bs = await Promise.all(ids.map(boundsOf));
  // (The board from x lo: the first piece 1500 long and the tabs 32 more.)
  const xs = bs.map((b) => r2(size(b)[0])).sort((a, b) => a - b);
  check(ids.length === 2 && Math.abs(xs[0] - 1500) < 0.1 && Math.abs(xs[1] - 1532) < 0.1, `pieces: ${xs.join(", ")}`);
  check(!en, `English: ${en}`);
  return `${ids.length} pieces, ${xs.join(" and ")} long`;
});


await item(16, "Print Check from the layers: a 0.5 mm fin on the box, an arm with a tab hanging under its end - the fin thin, the tab's foot in mid-air", async () => {
  await box({ "Szerokość (X)": 10, "Głębokość (Y)": 0.5, Wysokość: 8, "Odsunięcie od płaszczyzny": 20, Operacja: "Połącz" });
  await box({ "Środek: w poprzek": 15, "Szerokość (X)": 10, "Głębokość (Y)": 6, Wysokość: 4, "Odsunięcie od płaszczyzny": 16, Operacja: "Połącz" });
  await box({ "Środek: w poprzek": 18, "Szerokość (X)": 4, "Głębokość (Y)": 6, Wysokość: 6, "Odsunięcie od płaszczyzny": 10, Operacja: "Połącz" });
  const ids = await bodyIds();
  check(ids.length === 1, `one body (joined): ${ids}`);
  await create("Kontrola druku");
  await tap3(-5, -5, 20);
  await P().waitForFunction(() => [...document.querySelectorAll("#panel .panel-note")].some((e) => /^Cienkie ścianki|^Ścianki: w żadnej/.test(e.textContent)), null, { timeout: 30000 });
  const text = await panel();
  const thin = text.match(/Cienkie ścianki: (\d+) mm²[^\n]*najcieńsza ([\d.,]+)/);
  const air = text.match(/Zaczyna się w powietrzu: jedno miejsce, ([\d.,]+) mm nad stołem/);
  // The colours on the part: orange (thin) among them.
  const orange = await P().evaluate(() => {
    const m = window.sg.app.view.overlay.children.find((c) => c.isMesh && c.geometry.getAttribute("color"));
    const c = m?.geometry.getAttribute("color");
    let n = 0;
    for (let i = 0; c && i < c.count; i++) if (c.getX(i) > 0.9 && c.getY(i) > 0.5 && c.getY(i) < 0.7) n++;
    return n;
  });
  check(thin && Number(thin[2].replace(",", ".")) < 0.7 && Number(thin[1]) > 50, `thin walls: ${text.slice(0, 600)}`);
  check(air && Math.abs(Number(air[1].replace(",", ".")) - 10) < 0.5, `in mid-air: ${text.slice(0, 600)}`);
  check(orange > 0, `orange on the part: ${orange} corners`);
  const en = await english();
  check(!en, `English: ${en}`);
  await P().keyboard.press("Escape");
  await sleep(500);
  return `${thin?.[0]}; ${air?.[0]}; ${orange} orange corners`;
});

const failed = t.finish([]);
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
