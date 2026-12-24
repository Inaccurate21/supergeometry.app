/**
 * A sweep's taper, by real input: our own small project (tests/fixtures/sweeptaper.super - a 10×6 rectangle swept
 * 20 mm up a line) put in with More › Insert › File, then History › the sweep › Edit, "Taper along the path" typed as 5
 * and OK: the body grows to the frustum of rectangles (10 + 2·s·tan 5°)(6 + 2·s·tan 5°) over 20 mm, no error.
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

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
