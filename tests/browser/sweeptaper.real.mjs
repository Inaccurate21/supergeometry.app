/**
 * A sweep's taper, by real input: our own small project (tests/fixtures/sweeptaper.super - a 10×6 rectangle swept
 * 20 mm up a line) put in with More › Insert › File, then History › the sweep › Edit, "Taper along the path" typed as 5
 * and OK: the body grows to the frustum of rectangles (10 + 2·s·tan 5°)(6 + 2·s·tan 5°) over 20 mm, no error.
 * 2. Edit again: taper back to 0, "Guide rail" tapped, the rail (a line beside the path leaning from 8 to 13 off it)
 *    tapped in the view, OK: the rectangle grows to 13/8 its size by the top - a frustum of 60·20·(1 + q + q²)/3.
 */
import { join } from "node:path";
import { open, start, suite, click, sleep, check, clickAt, ROOT, idle } from "./lib.mjs";
import { menu, st } from "./toolkit.mjs";

const FILE = join(ROOT, "tests", "fixtures", "sweeptaper.super");
const t = suite("sweeptaper");
const { browser, page, errors } = await open();
t.use(page);
await start(page);
const volumes = () => page.evaluate(async () => (await window.sg.health()).map((b) => b.volume));

await t.step(1, "Sweep › Edit › taper 5°: a frustum of rectangles", async () => {
  await menu(page, "Więcej", "Wstaw");
  const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), menu(page, "Plik")]);
  await chooser.setFiles(FILE);
  await page.waitForFunction(async () => (await window.sg.health()).length >= 1, null, { timeout: 90000, polling: 500 });
  await idle(page);
  const v0 = await volumes();
  check(Math.abs(v0[0] - 1200) < 0.01, `straight: ${v0}`);
  await click(page, page.locator("button.text-btn:visible", { hasText: /^\s*Historia\s*$/ }).first()).catch(() => {});
  await sleep(600);
  const row = page.locator(".history-item:visible", { hasText: /Sweep|Przeciągnięcie/ }).first();
  const bb = await row.boundingBox();
  await clickAt(page, bb.x + bb.width / 2, bb.y + bb.height / 2, { button: "right" });
  await sleep(500);
  await click(page, page.locator("#ctx-menu button.ctx-row:visible", { hasText: /^\s*Edytuj/ }).first());
  await sleep(1000);
  // The value on the tool's card, as a person sets it: its word tapped, 5 typed, Enter.
  const word = page.locator("button.sn-word:visible, .sn-word:visible, #panel label:visible", { hasText: /Zbieżność wzdłuż ścieżki/ }).first();
  check(await word.count(), "no 'Zbieżność wzdłuż ścieżki' on the card");
  await click(page, word);
  await sleep(400);
  const inp = page.locator(".sn-type input:visible, .sn-sheet input:visible, #panel label:visible input").first();
  if (await inp.count()) await click(page, inp);
  await page.keyboard.press("Control+a");
  await page.keyboard.type("5", { delay: 20 });
  await page.keyboard.press("Enter");
  await sleep(1500);
  const ok = page.locator("button:visible", { hasText: /^\s*(OK|Zastosuj|Gotowe)\s*$/ }).first();
  if ((await st(page)).tool !== "select" && (await ok.count())) await click(page, ok);
  else if ((await st(page)).tool !== "select") await page.keyboard.press("Enter");
  await sleep(2500);
  await idle(page);
  const s = await st(page);
  const v = await volumes();
  const tn = Math.tan((5 * Math.PI) / 180);
  let want = 0;
  for (let i = 0; i < 4000; i++) {
    const o = ((i + 0.5) / 4000) * 20 * tn;
    want += (10 + 2 * o) * (6 + 2 * o) * (20 / 4000);
  }
  check(!s.errors.length, `errors: ${s.errors.join("; ")}`);
  check(v.length === 1 && Math.abs(v[0] - want) < want * 1e-3, `volume ${v} of ${want.toFixed(2)}`);
  return `${v0[0].toFixed(1)} → ${v[0].toFixed(2)} mm³ (by hand ${want.toFixed(2)})`;
});

/** A point of the model on the screen. */
const screenOf = (p) =>
  page.evaluate((p) => {
    const v = window.sg.app.view;
    const cam = v.cam.camera;
    cam.updateMatrixWorld();
    const q = cam.position.clone().set(p[0], p[1], p[2]).project(cam);
    const r = v.canvas.getBoundingClientRect();
    return { x: Math.round(r.left + ((q.x + 1) / 2) * r.width), y: Math.round(r.top + ((1 - q.y) / 2) * r.height) };
  }, p);
const cardValue = async (label, value) => {
  const word = page.locator("button.sn-word:visible, .sn-word:visible, #panel label:visible", { hasText: label }).first();
  check(await word.count(), `no '${label}' on the card`);
  await click(page, word);
  await sleep(400);
  const inp = page.locator(".sn-type input:visible, .sn-sheet input:visible, #panel label:visible input").first();
  if (await inp.count()) await click(page, inp);
  await page.keyboard.press("Control+a");
  await page.keyboard.type(String(value), { delay: 20 });
  await page.keyboard.press("Enter");
  await sleep(1500);
};
const editSweep = async () => {
  const row = page.locator(".history-item:visible", { hasText: /Sweep|Przeciągnięcie/ }).first();
  if (!(await row.count())) await click(page, page.locator("button.text-btn:visible", { hasText: /^\s*Historia\s*$/ }).first());
  await sleep(500);
  const bb = await page.locator(".history-item:visible", { hasText: /Sweep|Przeciągnięcie/ }).first().boundingBox();
  await clickAt(page, bb.x + bb.width / 2, bb.y + bb.height / 2, { button: "right" });
  await sleep(500);
  await click(page, page.locator("#ctx-menu button.ctx-row:visible", { hasText: /^\s*Edytuj/ }).first());
  await sleep(1000);
};
const finish = async () => {
  const ok = page.locator("button:visible", { hasText: /^\s*(OK|Zastosuj|Gotowe)\s*$/ }).first();
  if ((await st(page)).tool !== "select" && (await ok.count())) await click(page, ok);
  else if ((await st(page)).tool !== "select") await page.keyboard.press("Enter");
  await sleep(2500);
  await idle(page);
};

await t.step(2, "Sweep › Edit › Guide rail tapped in the view: the rectangle grows to reach it", async () => {
  await editSweep();
  await cardValue(/Zbieżność wzdłuż ścieżki/, 0);
  await click(page, page.locator("button:visible", { hasText: /^\s*Szyna prowadząca\s*$/ }).first());
  await sleep(800);
  // The rail in the path's sketch (on XZ): from (8, 0, 0) to (13, 0, 20) - tapped at its middle.
  await click(page, page.locator("button.right-btn", { hasText: "Dopasuj" }).first()).catch(() => {});
  await sleep(1000);
  const p = await screenOf([10.5, 0, 10]);
  await clickAt(page, p.x, p.y);
  await sleep(2000);
  const f = await page.evaluate(() => window.sg.app.store.doc.features.find((x) => x.type === "sweep")?.rail ?? window.sg.app.tool?.feature?.rail ?? null);
  await finish();
  const s = await st(page);
  const v = await volumes();
  const q = 13 / 8;
  const want = (60 * 20 * (1 + q + q * q)) / 3;
  check(!s.errors.length, `errors: ${s.errors.join("; ")}`);
  check(v.length === 1 && Math.abs(v[0] - want) < want * 3e-3, `volume ${v} of ${want.toFixed(2)} (rail picked: ${JSON.stringify(f)})`);
  return `${v[0].toFixed(2)} mm³ (by hand ${want.toFixed(2)})`;
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
