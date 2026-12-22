/**
 * What came of the comparison with other programs (PORÓWNANIE.md, part 2): each new tool tried by hand, as a person
 * does - a fresh page, a sketch on XY, the menus clicked, fields typed, OK. What the tool made is read off the sketch
 * (reading is all: nothing of the app is called to do the work).
 *
 *   node tests/browser/compare-01.real.mjs          (SG_ONLY=35 runs that one alone; the numbers are the list's L…)
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import jsQR from "jsqr";
import { open, start, suite, click, sleep, check, SHOTS, URL } from "./lib.mjs";
import { menu, typeValue } from "./toolkit.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("compare-01");
const results = [];

let D = null;
const blocked = [];
async function desk(o = {}) {
  if (D) await D.browser.close();
  D = await open({ url: "about:blank" });
  await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => (blocked.push(r.request().url()), r.abort()));
  await D.page.goto(URL, { waitUntil: "load" });
  await D.page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
  await start(D.page);
  t.use(D.page);
  if (o.sketch === false) return;
  await menu(P(), "Szkic");
  await sleep(900);
  const xy = P().locator("button.sn-word:visible, button.sn-verb:visible", { hasText: /^\s*XY\s*$/ }).first();
  if (await xy.count()) await click(P(), xy);
  await sleep(1300);
  for (let i = 0; i < 4 && !(await P().locator("button.sn-exit:visible").count()); i++) {
    if (await P().locator("button.sn-done:visible").count()) await click(P(), P().locator("button.sn-done:visible").first());
    else await P().keyboard.press("Escape");
    await sleep(450);
  }
}
const P = () => D.page;
const st = () => P().evaluate(() => { const s = window.sg.state(); return { errors: s.errors }; });
const ents = () => P().evaluate(() => JSON.parse(JSON.stringify(window.sg.app.tool?.entities ?? [])));
const toast = () => P().evaluate(() => document.querySelector("#toast")?.innerText ?? "");
/** English left in an open window or the message (names and numbers aside). */
const EN = /(?<!\p{L})(the|and|with|from|of|its|or|text|size|width|code|squares|outlines|error|correction|low|medium|high|type|too long)(?!\p{L})/iu;
const english = async () => {
  const s = (await P().evaluate(() => [...document.querySelectorAll(".dialog, #toast")].filter((e) => e.getClientRects().length).map((e) => e.innerText).join(" | "))).replace(/\bQR\b|\bX\b|\bY\b|\bmm\b|\d+([.,]\d+)?%?/g, " ");
  const m = EN.exec(s);
  return m ? `"${m[0]}" in: …${s.slice(Math.max(0, m.index - 40), m.index + 40)}…` : "";
};

async function item(nr, name, fn, o = {}) {
  if (ONLY.length && !ONLY.includes(nr)) return;
  let note = "";
  const ok = await t.step(`L${nr}`, name, async () => {
    await desk(o);
    const errs0 = D.errors.length;
    try {
      note = (await fn()) ?? "";
    } catch (e) {
      await P().screenshot({ path: join(SHOTS, `compare-fail-${nr}.png`) }).catch(() => {});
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

/** A window's field typed, by its label. */
async function field(label, v) {
  const f = P().locator(".dialog:visible label", { hasText: label }).locator('[role="textbox"], input:not([type="checkbox"])').first();
  await click(P(), f);
  await P().keyboard.press("Control+a");
  await P().keyboard.type(String(v));
}

// L35: QR code ---------------------------------------------------------------------------------------------------
/** The closed outlines filled again (even-odd) on a grid of `n` cells across `size` mm from `lo`, and read. */
function readBack(loops, lo, size, n) {
  const inside = (x, y) => {
    let k = 0;
    for (const l of loops)
      for (let i = 0; i < l.length; i++) {
        const a = l[i];
        const b = l[(i + 1) % l.length];
        if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) k++;
      }
    return k % 2 === 1;
  };
  const px = 6;
  const quiet = 4;
  const w = (n + 2 * quiet) * px;
  const img = new Uint8ClampedArray(w * w * 4).fill(255);
  const cell = size / n;
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      if (!inside(lo[0] + (c + 0.5) * cell, lo[1] + size - (r + 0.5) * cell)) continue;
      for (let dy = 0; dy < px; dy++)
        for (let dx = 0; dx < px; dx++) {
          const o = (((r + quiet) * px + dy) * w + (c + quiet) * px + dx) * 4;
          img[o] = img[o + 1] = img[o + 2] = 0;
        }
    }
  return jsQR(img, w, w)?.data ?? null;
}
await item(35, "Szkic › Kod QR – tekst z polskimi literami, rozmiar i środek; obrysy czytelne dla czytnika QR", async () => {
  const e0 = await ents();
  await menu(P(), "Rysuj", "Kod QR");
  await sleep(500);
  check(await P().locator(".dialog:visible").count(), "no window");
  const text = "Zażółć gęślą jaźń – superGeometry";
  await field("Tekst lub link", text);
  await field("Rozmiar", 40);
  await field("Środek X", 10);
  await field("Środek Y", -5);
  const en = await english();
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*OK/ }).first());
  await sleep(1200);
  const msg = await toast();
  const m = (await ents()).filter((e) => !e0.some((b) => b.id === e.id));
  check(!en, `English: ${en}`);
  check(m.length > 10 && m.every((e) => e.kind === "polyline" && e.closed), `made ${m.length}: ${[...new Set(m.map((e) => e.kind))]}`);
  const xs = m.flatMap((e) => e.points.map((p) => p[0]));
  const ys = m.flatMap((e) => e.points.map((p) => p[1]));
  const lo = [Math.min(...xs), Math.min(...ys)];
  const wide = Math.max(...xs) - lo[0];
  const tall = Math.max(...ys) - lo[1];
  // (The code's corners are its finder squares: dark, so the outlines reach the code's own edge.)
  check(Math.abs(wide - 40) < 1e-6 && Math.abs(tall - 40) < 1e-6 && Math.abs(lo[0] + wide / 2 - 10) < 1e-6 && Math.abs(lo[1] + tall / 2 + 5) < 1e-6, `${wide} × ${tall} from (${lo})`);
  const n = Number(/(\d+)\s*×\s*(\d+)/.exec(msg)?.[1] ?? NaN);
  check(Number.isFinite(n), `message: ${msg}`);
  const read = readBack(m.map((e) => e.points), lo, 40, n);
  check(read === text, `read back: ${read}`);
  // Undone in one step.
  await P().keyboard.press("Control+z");
  await sleep(600);
  const left = (await ents()).filter((e) => !e0.some((b) => b.id === e.id)).length;
  check(left === 0, `after Ctrl+Z ${left} left`);
  return `"${text}": ${m.length} closed outlines, ${n} × ${n} squares, 40 × 40 mm round (10, -5); read back by a QR reader as the same text; message „${msg}”; Ctrl+Z takes it all back`;
});

await item(36, "Szkic › Kod QR – pusty tekst i zły rozmiar odrzucone", async () => {
  const e0 = await ents();
  await menu(P(), "Rysuj", "Kod QR");
  await sleep(500);
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*OK/ }).first());
  await sleep(700);
  const m1 = await toast();
  const n1 = (await ents()).length - e0.length;
  await menu(P(), "Rysuj", "Kod QR");
  await sleep(500);
  await field("Tekst lub link", "x");
  await field("Rozmiar", -3);
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*OK/ }).first());
  await sleep(700);
  const m2 = await toast();
  const n2 = (await ents()).length - e0.length;
  check(n1 === 0 && /Wpisz tekst/.test(m1), `empty: ${n1} made, „${m1}”`);
  check(n2 === 0 && m2.length > 0, `size -3: ${n2} made, „${m2}”`);
  return `empty: nothing made („${m1}”); size -3: nothing made („${m2}”)`;
});

// L26: airfoil ---------------------------------------------------------------------------------------------------
await item(26, "Szkic › Profil skrzydła – kod 0012, cięciwa 80, kąt 10°, krawędź natarcia w (5, 5)", async () => {
  const e0 = await ents();
  await menu(P(), "Rysuj", "Profil skrzydła");
  await sleep(500);
  check(await P().locator(".dialog:visible").count(), "no window");
  await field("Kod", "0012");
  await field("Długość cięciwy", 80);
  await field("Kąt", 10);
  await field("Krawędź natarcia X", 5);
  await field("Krawędź natarcia Y", 5);
  const en = await english();
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*OK/ }).first());
  await sleep(1000);
  const msg = await toast();
  const m = (await ents()).filter((e) => !e0.some((b) => b.id === e.id));
  check(!en, `English: ${en}`);
  check(m.length === 1 && m[0].kind === "spline", `made ${m.map((e) => e.kind)}`);
  const pts = m[0].points;
  const te = pts[0];
  const le = pts.reduce((a, b) => (Math.hypot(b[0] - te[0], b[1] - te[1]) > Math.hypot(a[0] - te[0], a[1] - te[1]) ? b : a));
  const chord = Math.hypot(te[0] - le[0], te[1] - le[1]);
  const ang = (Math.atan2(te[1] - le[1], te[0] - le[0]) * 180) / Math.PI;
  // The thickest place, square to the chord: 12% of 80.
  const ux = [(te[0] - le[0]) / chord, (te[1] - le[1]) / chord];
  const across = pts.map((p) => -(p[0] - le[0]) * ux[1] + (p[1] - le[1]) * ux[0]);
  const thick = Math.max(...across) - Math.min(...across);
  const closed = te[0] === pts.at(-1)[0] && te[1] === pts.at(-1)[1];
  check(Math.abs(le[0] - 5) < 1e-6 && Math.abs(le[1] - 5) < 1e-6 && Math.abs(chord - 80) < 1e-6 && Math.abs(ang - 10) < 1e-6 && closed, `leading edge ${le}, chord ${chord}, angle ${ang}, closed ${closed}`);
  check(Math.abs(thick - 9.6) < 0.1, `thickness ${thick}`);
  await menu(P(), "Rysuj", "Profil skrzydła");
  await sleep(500);
  await field("Kod", "24x2");
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*OK/ }).first());
  await sleep(700);
  const bad = await toast();
  const n2 = (await ents()).length - e0.length;
  check(n2 === 1 && /cztery cyfry/.test(bad), `a wrong code: ${n2 - 1} more made, „${bad}”`);
  return `0012, 80 mm at 10° from (5, 5): one closed curve, chord ${chord.toFixed(3)} mm at ${ang.toFixed(2)}°, ${thick.toFixed(2)} mm thick (12%); „${msg}”; a wrong code refused („${bad}”)`;
});

// L120: Copy Look / Paste Look -------------------------------------------------------------------------------------
/** A box by Create › Basic solids › Box, its middle so far across. */
async function box(across, sizes = {}) {
  await menu(P(), "Utwórz", "Bryły podstawowe", "Prostopadłościan");
  await sleep(400);
  await field("Środek: w poprzek", across);
  for (const [k, v] of Object.entries(sizes)) await field(k, v);
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await P().evaluate(() => window.sg.idle(30000));
  await sleep(600);
}
/** Where each body's middle is on the screen. */
const spots = () => P().evaluate(() => {
  const v = window.sg.app.view;
  const r = v.canvas.getBoundingClientRect();
  return [...v.bodies.entries()].map(([id, b]) => {
    b.mesh.geometry.computeBoundingBox();
    const c = b.mesh.geometry.boundingBox.getCenter(b.mesh.position.clone()).applyMatrix4(b.mesh.matrixWorld).project(v.camera);
    return { id, x: Math.round(r.left + ((c.x + 1) / 2) * r.width), y: Math.round(r.top + ((1 - c.y) / 2) * r.height) };
  });
});
/** A body picked (double click: the whole body), then a row of its right-click menu. */
async function bodyMenu(at, row) {
  await P().keyboard.press("Escape");
  await sleep(300);
  await P().mouse.dblclick(at.x, at.y);
  await sleep(800);
  await P().mouse.click(at.x, at.y, { button: "right" });
  await sleep(800);
  let r = P().locator(".ctx-menu:visible button, .ctx-menu:visible .ctx-item", { hasText: row }).first();
  // (Under More, as a person finds it: More opened, then the row.)
  if (!(await r.count())) {
    const more = P().locator(".ctx-menu:visible button, .ctx-menu:visible .ctx-item", { hasText: /^\s*Więcej/ }).first();
    if (await more.count()) {
      await click(P(), more);
      await sleep(500);
      r = P().locator(".ctx-menu:visible button, .ctx-menu:visible .ctx-item", { hasText: row }).first();
    }
  }
  const txt = await P().locator(".ctx-menu:visible").first().innerText().catch(() => "");
  check(await r.count(), `no "${row}" in the menu: ${txt.replace(/\s+/g, " ").slice(0, 300)}`);
  await click(P(), r);
  await sleep(800);
}
const looks = () => P().evaluate(() => { const d = window.sg.app.store.doc; return { colors: d.colors ?? {}, opacity: d.opacity ?? {} }; });
await item(120, "Bryła › Kopiuj wygląd, Wklej wygląd – kolor i przezroczystość z jednej bryły na drugą", async () => {
  await box(-30);
  await box(30);
  await click(P(), P().locator("button.right-btn:visible", { hasText: "Dopasuj" }).first()).catch(() => {});
  await sleep(900);
  const [a, b] = await spots();
  check(a && b, "two bodies on the screen");
  await bodyMenu(a, /^\s*Kolor/);
  const red = P().locator(".ctx-menu:visible button, .ctx-menu:visible .ctx-item, .sn-sheet:visible button", { hasText: /Czerwony/ }).first();
  if (await red.count()) await click(P(), red);
  await sleep(600);
  await bodyMenu(a, /^\s*Przezroczystość|^\s*Zanikanie/);
  const half = P().locator(".ctx-menu:visible button, .ctx-menu:visible .ctx-item, .sn-sheet:visible button", { hasText: /50/ }).first();
  if (await half.count()) await click(P(), half);
  await sleep(600);
  const l0 = await looks();
  check(l0.colors[a.id] && l0.colors[a.id] !== l0.colors[b.id], `first body not coloured: ${JSON.stringify(l0)}`);
  await bodyMenu(a, /Kopiuj wygląd/);
  const m1 = await toast();
  await bodyMenu(b, /Wklej wygląd/);
  const m2 = await toast();
  const l1 = await looks();
  check(l1.colors[b.id] === l0.colors[a.id] && l1.opacity[b.id] === l0.opacity[a.id], `after Paste Look: ${JSON.stringify(l1)}`);
  await P().keyboard.press("Escape");
  await P().keyboard.press("Control+z");
  await sleep(700);
  const l2 = await looks();
  check(l2.colors[b.id] !== l0.colors[a.id], `Ctrl+Z: ${JSON.stringify(l2)}`);
  return `first body ${l0.colors[a.id]}, fade ${l0.opacity[a.id] ?? "—"}; Kopiuj wygląd („${m1}”), Wklej wygląd on the second („${m2}”): it is ${l1.colors[b.id]}, fade ${l1.opacity[b.id] ?? "—"}; Ctrl+Z: back to ${l2.colors[b.id] ?? "grey"}`;
}, { sketch: false });

// L122: scale bar --------------------------------------------------------------------------------------------------
/** The bar as shown, and how many pixels its length is on the screen at the view's centre (read from the camera). */
const scale = () => P().evaluate(() => {
  const el = document.querySelector('[data-test="scale-bar"]');
  if (!el || el.hidden) return null;
  const v = window.sg.app.view;
  const cam = v.cam.camera;
  const t = v.cam.target.clone();
  const right = t.clone().sub(cam.position).cross(cam.up).normalize();
  const mm = Number(el.dataset.mm);
  const a = t.clone().project(cam);
  const b = t.clone().addScaledVector(right, mm).project(cam);
  const r = v.canvas.getBoundingClientRect();
  const seen = Math.hypot(((b.x - a.x) / 2) * r.width, ((b.y - a.y) / 2) * r.height);
  return { text: el.innerText.replace(/\s+/g, " ").trim(), px: el.querySelector(".scale-bar-line").getBoundingClientRect().width, seen, mm };
});
await item(122, "Ustawienia › Wygląd › Podziałka – długość paska zgadza się z modelem, po zbliżeniu też", async () => {
  await click(P(), P().locator('button.right-btn[data-right="settings"]').first());
  await sleep(400);
  await click(P(), P().locator("#popover .pop-nav:visible", { hasText: /^\s*Wygląd/ }).first());
  await sleep(400);
  const row = P().locator("#popover .pop-row:visible", { hasText: /^\s*Podziałka/ }).first();
  check(await row.count(), "no Podziałka row");
  await click(P(), row);
  await sleep(500);
  await click(P(), P().locator('button.right-btn[data-right="settings"]').first());
  await sleep(500);
  const a = await scale();
  check(a, "no scale bar shown");
  const box = await P().locator("#view").boundingBox();
  await P().mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 6; i++) { await P().mouse.wheel(0, -240); await sleep(120); }
  await sleep(900);
  const b = await scale();
  await P().screenshot({ path: `${SHOTS}/L122-podzialka.png` });
  const ok = (s) => s && /^(1|2|5)0*(\.0*)?\s*mm|^0\.0*(1|2|5)\s*mm/.test(s.text) && Math.abs(s.px - s.seen) <= Math.max(3, s.px * 0.04);
  check(ok(a) && ok(b) && a.mm !== b.mm, `before ${JSON.stringify(a)}, after zooming in ${JSON.stringify(b)}`);
  return `on: „${a.text}”, ${a.px.toFixed(0)} px (that length on the screen: ${a.seen.toFixed(0)} px); zoomed in: „${b.text}”, ${b.px.toFixed(0)} px (${b.seen.toFixed(0)} px)`;
}, { sketch: false });

// L47: tabs and slots ----------------------------------------------------------------------------------------------
await item(47, "Utwórz › Połączenie na wczepy › Wpust i występ – półka przez podstawę: 3 występy po 12 mm", async () => {
  // A base 100 × 40 × 6, a shelf 80 × 5 × 50 standing through it.
  await box(0, { "Szerokość (X)": 100, "Głębokość (Y)": 40, "Wysokość": 6 });
  await box(0, { "Szerokość (X)": 80, "Głębokość (Y)": 5, "Wysokość": 50 });
  await click(P(), P().locator("button.right-btn:visible", { hasText: "Dopasuj" }).first()).catch(() => {});
  await sleep(900);
  const vols = async () => (await P().evaluate(async () => (await window.sg.health()).map((b) => Math.round(b.volume))));
  const v0 = await vols();
  check(v0.length === 2 && v0.includes(24000) && v0.includes(20000), `bodies ${v0}`);
  const ids = await P().evaluate(() => window.sg.app.store.doc.features.filter((f) => f.type !== "sketch").map((f) => f.id));
  const [B, A] = (await spots()).sort((p, q) => (p.id === ids[0] ? -1 : 1));
  // The shelf picked where it stands up out of the base (up from its middle), then the base at its edge.
  await menu(P(), "Utwórz", "Połączenie na wczepy / jaskółczy ogon");
  await sleep(600);
  // (On the tool's card on the bottom line: its Kind opened, the way picked.)
  await menu(P(), "Wczepy proste (połączenie palcowe)", "Wpust i występ (czopy w szczelinach)");
  await sleep(500);
  const shelf = await P().evaluate(({ id }) => {
    const v = window.sg.app.view;
    const r = v.canvas.getBoundingClientRect();
    const b = v.bodies.get(id);
    b.mesh.geometry.computeBoundingBox();
    const bb = b.mesh.geometry.boundingBox;
    const p = bb.getCenter(b.mesh.position.clone());
    p.z = bb.max.z * 0.7;
    const c = p.applyMatrix4(b.mesh.matrixWorld).project(v.camera);
    return { x: Math.round(r.left + ((c.x + 1) / 2) * r.width), y: Math.round(r.top + ((1 - c.y) / 2) * r.height) };
  }, A);
  await P().mouse.click(shelf.x, shelf.y);
  await sleep(700);
  const corner = await P().evaluate(({ id }) => {
    const v = window.sg.app.view;
    const r = v.canvas.getBoundingClientRect();
    const b = v.bodies.get(id);
    b.mesh.geometry.computeBoundingBox();
    const bb = b.mesh.geometry.boundingBox;
    const p = bb.min.clone().lerp(bb.max, 0.08);
    p.z = bb.max.z;
    const c = p.applyMatrix4(b.mesh.matrixWorld).project(v.camera);
    return { x: Math.round(r.left + ((c.x + 1) / 2) * r.width), y: Math.round(r.top + ((1 - c.y) / 2) * r.height) };
  }, B);
  await P().mouse.click(corner.x, corner.y);
  await sleep(1200);
  const card = async () => (await P().locator(".sn-line:visible").first().innerText().catch(() => "")).replace(/\s+/g, " ");
  const setNum = async (label, v) => {
    const w = P().locator(`button.sn-value:visible[title^="${label}:"]`).first();
    check(await w.count(), `no "${label}" on the card: ${await card()}`);
    await click(P(), w);
    await sleep(300);
    await P().keyboard.press("Control+a");
    await P().keyboard.type(String(v));
    await P().keyboard.press("Enter");
    await P().evaluate(() => window.sg.idle(30000));
    await sleep(900);
  };
  await setNum("Liczba występów", 3);
  await setNum("Szerokość występu", 12);
  const done = P().locator("button.sn-done:visible").first();
  if (await done.count()) await click(P(), done);
  await P().evaluate(() => window.sg.idle(30000));
  await sleep(1200);
  const v1 = await vols();
  const f = await P().evaluate(() => window.sg.app.store.doc.features.find((x) => x.type === "boxJoint"));
  // (The clearance as the card has it, 0.1 to start with: each slot that much longer, each tab that much shorter.)
  const gap = f?.clearance ?? 0;
  const shelfV = Math.round(20000 - 80 * 5 * 6 + 3 * (12 - gap) * 5 * 6);
  const baseV = Math.round(24000 - 3 * (12 + gap) * 5 * 6);
  check(f && f.kind === "tabs" && f.a === A.id && f.b === B.id, `joint ${JSON.stringify(f)}`);
  check(v1.includes(shelfV) && v1.includes(baseV), `volumes ${v1}, want shelf ${shelfV} and base ${baseV}`);
  return `a base 100×40×6 and a shelf 80×5×50 through it; Wpust i występ, 3 występy po 12, luz ${gap}: shelf ${shelfV} mm³ (keeps 3 tabs), base ${baseV} mm³ (3 closed slots) - volumes now ${v1}`;
}, { sketch: false });

// L67: tangent plane -----------------------------------------------------------------------------------------------
await item(67, "Konstrukcja › Płaszczyzna › Styczna – dotyka walca ⌀20 tam, gdzie kliknięto", async () => {
  await menu(P(), "Utwórz", "Bryły podstawowe", "Walec");
  await sleep(400);
  await field("Średnica", 20);
  await field("Wysokość", 30);
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await P().evaluate(() => window.sg.idle(30000));
  await click(P(), P().locator("button.right-btn:visible", { hasText: "Dopasuj" }).first()).catch(() => {});
  await sleep(900);
  await menu(P(), "Konstrukcja", "Płaszczyzna", "Styczna");
  await sleep(600);
  // The side of the shaft facing the eye, halfway up.
  const at = await P().evaluate(() => {
    const v = window.sg.app.view;
    const cam = v.cam.camera;
    const a = Math.atan2(cam.position.y, cam.position.x);
    const p = cam.position.clone().set(10 * Math.cos(a), 10 * Math.sin(a), 15).project(cam);
    const r = v.canvas.getBoundingClientRect();
    return { x: Math.round(r.left + ((p.x + 1) / 2) * r.width), y: Math.round(r.top + ((1 - p.y) / 2) * r.height), a };
  });
  await P().mouse.click(at.x, at.y);
  await sleep(900);
  const done = P().locator("button.sn-done:visible").first();
  if (await done.count()) await click(P(), done);
  await P().evaluate(() => window.sg.idle(30000));
  await sleep(700);
  const f = await P().evaluate(() => window.sg.app.store.doc.features.filter((x) => x.type === "plane").at(-1));
  check(f && f.kind === "tangent", `plane ${JSON.stringify(f)}`);
  const o = f.plane.origin, n = f.plane.normal;
  const r = Math.hypot(o[0], o[1]);
  const radial = (n[0] * o[0] + n[1] * o[1]) / r;
  check(Math.abs(r - 10) < 1e-6 && Math.abs(n[2]) < 1e-6 && Math.abs(radial - 1) < 1e-6 && o[2] > 5 && o[2] < 25, `origin ${o}, normal ${n}`);
  return `a shaft ⌀20 × 30, Styczna tapped on its side: a plane through (${o.map((v) => v.toFixed(2))}), ${r.toFixed(6)} from the axis, square to the radius (normal ${n.map((v) => v.toFixed(3))})`;
}, { sketch: false });

// L89: identical bodies --------------------------------------------------------------------------------------------
await item(89, "Więcej › Sprawdź › Identyczne bryły – dwie takie same kostki znalezione, trzecia inna nie", async () => {
  await box(-40, { "Szerokość (X)": 20, "Głębokość (Y)": 10, "Wysokość": 5 });
  await box(0, { "Szerokość (X)": 10, "Głębokość (Y)": 20, "Wysokość": 5 }); // the same part, turned
  await box(40, { "Szerokość (X)": 20, "Głębokość (Y)": 10, "Wysokość": 6 }); // a millimetre higher
  await menu(P(), "Więcej", "Sprawdź", "Identyczne bryły");
  await P().evaluate(() => window.sg.idle(30000));
  await sleep(1500);
  const groups = await P().evaluate(() => [...document.querySelectorAll("button.inspect-pair")].filter((b) => b.getClientRects().length).map((b) => ({ ids: b.dataset.ids, text: b.innerText.replace(/\s+/g, " ") })));
  const ids = await P().evaluate(() => window.sg.app.store.doc.features.filter((f) => f.type !== "sketch").map((f) => f.id));
  const en = await P().evaluate(() => [...document.querySelectorAll(".inspect-win, .var-win, [class*=inspect]")].filter((e) => e.getClientRects().length).map((e) => e.innerText).join(" "));
  check(groups.length === 1 && groups[0].ids.split(",").length === 2, `groups ${JSON.stringify(groups)} (bodies ${ids})`);
  check(!/\b(the|same|copies|pick|no two)\b/i.test(en), `English: ${en.slice(0, 200)}`);
  await click(P(), P().locator("button.inspect-pair:visible").first());
  await sleep(600);
  const sel = await P().evaluate(() => window.sg.app.selection.map((s) => s.body));
  check(sel.length === 2 && groups[0].ids.split(",").every((id) => sel.includes(id)), `picked ${sel}`);
  return `boxes 20×10×5, 10×20×5 (the same, turned) and 20×10×6: one group „${groups[0]?.text}”; tapped: both picked`;
}, { sketch: false });

// L44: dome on a face ------------------------------------------------------------------------------------------------
await item(44, "Modyfikuj › Kopuła – na górze walca ⌀20 wysokość 10: pół kuli; −4: wgłębienie", async () => {
  await menu(P(), "Utwórz", "Bryły podstawowe", "Walec");
  await sleep(400);
  await field("Średnica", 20);
  await field("Wysokość", 10);
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await P().evaluate(() => window.sg.idle(30000));
  await click(P(), P().locator("button.right-btn:visible", { hasText: "Dopasuj" }).first()).catch(() => {});
  await sleep(900);
  const volNow = () => P().evaluate(async () => (await window.sg.health())[0]?.volume);
  const v0 = await volNow();
  const topAt = () => P().evaluate(() => {
    const v = window.sg.app.view;
    const p = v.cam.camera.position.clone().set(0, 0, 10).project(v.cam.camera);
    const r = v.canvas.getBoundingClientRect();
    return { x: Math.round(r.left + ((p.x + 1) / 2) * r.width), y: Math.round(r.top + ((1 - p.y) / 2) * r.height) };
  });
  const make = async (h) => {
    const n0 = (await P().evaluate(() => window.sg.app.store.doc.features.length));
    await menu(P(), "Modyfikuj", "Kopuła");
    await sleep(500);
    const at = await topAt();
    await P().mouse.click(at.x, at.y);
    await sleep(900);
    // (The height typed as a person does: the box under the card, then Enter to make it.)
    await typeValue(P(), h, "Wysokość");
    if ((await P().evaluate(() => window.sg.app.store.doc.features.length)) === n0) await P().keyboard.press("Enter");
    await P().evaluate(() => window.sg.idle(30000));
    await sleep(900);
    if ((await P().evaluate(() => window.sg.app.tool?.id)) !== "select") await P().keyboard.press("Escape");
    await sleep(300);
    const f = await P().evaluate(() => window.sg.app.store.doc.features.at(-1));
    const errors = await P().evaluate(() => window.sg.app.engineErrors?.map?.((e) => e.message) ?? []);
    return { f, made: (await P().evaluate(() => window.sg.app.store.doc.features.length)) === n0 + 1, v: await volNow(), errors };
  };
  const a = await make(10);
  const half = (2 / 3) * Math.PI * 1000;
  check(a.made && a.f.type === "dome" && a.f.height === 10 && Math.abs(a.v - v0 - half) < half * 0.01, `step ${JSON.stringify(a.f)}; added ${(a.v - v0).toFixed(1)} of ${half.toFixed(1)}; errors ${JSON.stringify(a.errors)}`);
  await P().keyboard.press("Control+z");
  await P().evaluate(() => window.sg.idle(30000));
  await sleep(800);
  const back = await volNow();
  check(Math.abs(back - v0) < 0.5, `undo: ${back} (was ${v0})`);
  const b = await make(-4);
  const dish = (2 / 3) * Math.PI * 100 * 4;
  check(b.made && b.f.height === -4 && Math.abs(v0 - b.v - dish) < dish * 0.01, `dish: ${JSON.stringify(b.f)}; taken ${(v0 - b.v).toFixed(1)} of ${dish.toFixed(1)}`);
  return `shaft ⌀20 × 10; Kopuła, top tapped, 10 typed: +${(a.v - v0).toFixed(1)} mm³ (half a ball ${half.toFixed(1)}); Ctrl+Z back; −4: ${(v0 - b.v).toFixed(1)} mm³ taken (${dish.toFixed(1)})`;
}, { sketch: false });

const failed = t.finish([]);
writeFileSync(join(SHOTS, ONLY.length ? `compare-01-only-${ONLY.join("-")}-results.json` : "compare-01-results.json"), JSON.stringify({ results, blocked: [...new Set(blocked)] }, null, 1));
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
