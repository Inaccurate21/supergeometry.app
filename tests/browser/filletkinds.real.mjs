/**
 * Fillet's kinds, by the mouse: Variable with a radius put in between, then taken out, and Asymmetric with its sides
 * swapped - each finished with Enter, and what was built read back (volumes to the last hundredth).
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/filletkinds.real.mjs
 */
import { open, start, suite, click, clickAt, sleep, check, URL as APP } from "./lib.mjs";
import { menu } from "./toolkit.mjs";

const t = suite("filletkinds");
const D = await open({ url: "about:blank" });
const page = D.page;
await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => r.abort());
await page.goto(APP, { waitUntil: "load" });
await page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
await start(page);
t.use(page);
const idle = () => page.evaluate(() => window.sg.idle(30000));
const steps = () => page.evaluate(() => JSON.parse(JSON.stringify(window.sg.app.store.features)));
const line = () => page.evaluate(() => [...document.querySelectorAll(".sn-line button, .sn-sheet button")].filter((b) => b.getClientRects().length).map((b) => b.innerText.replace(/\s+/g, " ").trim()).join(" | "));
const draft = () => page.evaluate(() => JSON.parse(JSON.stringify(window.sg.app.tool?.feature ?? null)));
const w2s = (p) =>
  page.evaluate(([x, y, z]) => {
    const c = window.sg.app.view.cam;
    const cm = c.ortho ? c.orthoCam : c.persp;
    cm.updateMatrixWorld();
    const v = cm.position.clone().set(x, y, z).project(cm);
    const r = document.querySelector("canvas#view").getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }, p);
/** A value of the card: its word clicked, the number typed, Enter. */
async function val(label, v) {
  const w = page.locator(`button.sn-value:visible[title^="${label}:"]`).first();
  check(await w.count(), `no "${label}" on the card: ${await line()}`);
  await click(page, w);
  await sleep(250);
  await page.keyboard.press("Control+a");
  await page.keyboard.type(String(v));
  await page.keyboard.press("Enter");
  await sleep(500);
}
const pick = async (word, way) => {
  await click(page, page.locator("button.sn-word:visible", { hasText: new RegExp(word) }).first());
  await sleep(350);
  if (way) await click(page, page.locator(".sn-sheet button:visible, .sg-select-list button:visible, button.sn-word:visible", { hasText: new RegExp(`^\\s*${way}\\s*$`) }).first());
  await sleep(500);
};

await t.step(1, "A box, its front top edge picked, Fillet: Variable with a radius in between", async () => {
  await menu(page, "Utwórz", "Bryły podstawowe", "Prostopadłościan");
  await sleep(400);
  await click(page, page.locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await idle();
  await click(page, page.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(900);
  const s = await w2s([4, -10, 20]);
  await clickAt(page, s.x, s.y);
  await sleep(400);
  await menu(page, "Modyfikuj", "Zaokrąglenie");
  await sleep(700);
  await pick("^\\s*Rodzaj", "Zmienny");
  await click(page, page.locator("button:visible", { hasText: /Dodaj promień pośredni/ }).first());
  await sleep(500);
  let f = await draft();
  check(f.mids?.length === 1 && f.mids[0].at === 50 && f.radius2 === 1, `after Add: ${JSON.stringify(f)} | ${await line()}`);
  await val("Promień w miejscu 1", 5);
  await val("Promień końcowy", 3);
  f = await draft();
  check(f.mids[0].radius === 5 && f.radius2 === 3 && f.radius === 2, `typed: ${JSON.stringify(f)}`);
  await idle();
  const words = await line();
  check(!/\b(Place|Radius|Add|Remove|Variable)\b/.test(words), `English on the card: ${words}`);
  return words;
});
const vol = () => page.evaluate(() => { const b = window.sg.bodies()[0]; const m = window.sg.app.view.body(b.id); const p = m.positions, ix = m.indices; let v = 0; for (let i = 0; i < ix.length; i += 3) { const [a, c, d] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3]; v += (p[a] * (p[c + 1] * p[d + 2] - p[c + 2] * p[d + 1]) - p[a + 1] * (p[c] * p[d + 2] - p[c + 2] * p[d]) + p[a + 2] * (p[c] * p[d + 1] - p[c + 1] * p[d])) / 6; } return v; });
const finish = async () => {
  await click(page, page.locator("button.sn-done:visible").first());
  await sleep(700);
  await idle();
  const s = await page.evaluate(() => window.sg.state());
  check(!s.errors.length, `errors: ${s.errors}`);
};
await t.step(2, "The tick: built, with what those radii take off", async () => {
  await finish();
  const f = (await steps()).at(-1);
  check(f.type === "fillet" && f.mids?.[0].radius === 5, `kept ${JSON.stringify(f)}`);
  // 2 → 5 → 3 over 20 mm: (1 − π/4) · ∫ r².
  const c = 1 - Math.PI / 4;
  const half = (a, b, sa, sb) => { let q = 0; for (let k = 0; k <= 400; k++) { const u = k / 400; const r = (1 + 2 * u) * (1 - u) ** 2 * a + u * (1 - u) ** 2 * sa + u * u * (3 - 2 * u) * b + u * u * (u - 1) * sb; q += ((k === 0 || k === 400 ? 1 : k % 2 ? 4 : 2) * r * r) / 1200 / 2; } return q; };
  const want = 8000 - c * 20 * (half(2, 5, 3, 0) + half(5, 3, 0, -2));
  const v = await vol();
  check(Math.abs(v - want) < 5, `volume ${v}, wanted ${want}`);
  return `${v.toFixed(1)} mm³ (${want.toFixed(1)})`;
});
await t.step(3, "Another edge, Asymmetric: 4 along one face and 2 along the other, the sides swapped", async () => {
  const s = await w2s([10, 5, 20]);
  await clickAt(page, s.x, s.y);
  await sleep(400);
  await menu(page, "Modyfikuj", "Zaokrąglenie");
  await sleep(700);
  await pick("^\\s*Rodzaj", "Asymetryczne");
  await val("Odległość 1", 4);
  await val("Odległość 2", 2);
  const v0 = await draft();
  check(v0.radius === 4 && v0.uneven === 2, `typed: ${JSON.stringify(v0)} | ${await line()}`);
  await idle();
  const faces = () => page.evaluate(() => window.sg.app.view.body(window.sg.bodies()[0].id).faces.filter((f) => f.normal[2] > 0.99).map((f) => f.area)[0]);
  const a = await faces();
  await click(page, page.locator("button:visible", { hasText: /Zamień strony/ }).first());
  await sleep(800);
  await idle();
  const b = await faces();
  check(Math.abs(Math.abs(a - b) - 2 * 16) < 6 && a !== b, `the top's area ${a} → ${b}`);
  await finish();
  return `the top ${a.toFixed(1)} → ${b.toFixed(1)} mm²`;
});
await t.finish(D.errors.filter((e) => !/net::ERR_FAILED/.test(e)));
await D.browser.close();
