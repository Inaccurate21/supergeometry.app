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
import { menu } from "./toolkit.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("compare-01");
const results = [];

let D = null;
const blocked = [];
async function desk() {
  if (D) await D.browser.close();
  D = await open({ url: "about:blank" });
  await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => (blocked.push(r.request().url()), r.abort()));
  await D.page.goto(URL, { waitUntil: "load" });
  await D.page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
  await start(D.page);
  t.use(D.page);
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

async function item(nr, name, fn) {
  if (ONLY.length && !ONLY.includes(nr)) return;
  let note = "";
  const ok = await t.step(`L${nr}`, name, async () => {
    await desk();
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

const failed = t.finish([]);
writeFileSync(join(SHOTS, ONLY.length ? `compare-01-only-${ONLY.join("-")}-results.json` : "compare-01-results.json"), JSON.stringify({ results, blocked: [...new Set(blocked)] }, null, 1));
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
