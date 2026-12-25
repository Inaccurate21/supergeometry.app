/**
 * 2D design's wheel (S) edited as the model's is, and Offset both sides asked as Offset is: by real mouse and keys.
 *
 *   node tests/browser/2d-wheel.real.mjs
 */
import { open, start2D, suite, click, sleep, check, d2, cmd, idle, clickW, hoverW, shot } from "./lib.mjs";

const { browser, page, errors } = await open();
const t = suite("2d-wheel");
t.use(page);
await start2D(page);
const wheel = () =>
  page.evaluate(() => {
    const w = document.querySelector(".radial-wheel");
    return w && { editing: w.classList.contains("editing"), items: [...w.querySelectorAll(".radial-item .radial-label")].map((n) => n.textContent.trim()) };
  });
const openWheel = async () => {
  await idle(page);
  await hoverW(page, 60, 30);
  await page.keyboard.press("s");
  await sleep(400);
  return wheel();
};
/** What the wheel has, those under More too (More left open). */
const all = async () => {
  const w = await wheel();
  if (!w.items.includes("Więcej")) return w;
  await click(page, item("Więcej"));
  await sleep(300);
  return { ...w, items: [...w.items, ...(await wheel()).items] };
};
const item = (name) => page.locator(".radial-wheel .radial-item").filter({ has: page.locator(".radial-label", { hasText: new RegExp(`^${name}$`) }) }).first();

await t.step(1, "S: the common tools, with ✎ in the middle", async () => {
  const w = await openWheel();
  check(w && w.items.includes("Linia") && w.items.includes("Przytnij"), JSON.stringify(w));
  check((await page.locator(".radial-wheel .radial-center").textContent()) === "✎", "no ✎ in the middle");
  return w.items.join(", ");
});
await t.step(2, "✎: Line taken off, Offset both sides put on, ✓", async () => {
  await click(page, ".radial-wheel .radial-center");
  await sleep(300);
  await click(page, item("Linia").locator(".radial-x"));
  await sleep(200);
  await click(page, ".radial-wheel .radial-add");
  await sleep(300);
  await click(page, ".radial-pick .radial-pick-search");
  await page.keyboard.type("Odsu");
  await sleep(250);
  const rows = await page.evaluate(() => [...document.querySelectorAll(".radial-pick .radial-pick-name")].map((n) => n.textContent.trim()));
  const both = rows.find((r) => /obie|obu|obydw/i.test(r));
  check(both, `no Offset both sides to add: ${rows.join(", ")}`);
  await click(page, page.locator(".radial-pick .radial-pick-row").filter({ hasText: both }).first());
  await click(page, ".radial-pick .radial-pick-head .text-btn");
  await sleep(200);
  await click(page, ".radial-wheel .radial-done");
  await sleep(300);
  const w = await all();
  check(!w.editing && w.items.includes(both) && !w.items.includes("Linia"), JSON.stringify(w));
  await page.keyboard.press("Escape");
  await sleep(200);
  check(!(await wheel()), "Esc left the wheel open");
  return both;
});
await t.step(3, "opened again: as it was left; Offset both sides run from it - a line picked, 7 typed, a click: a line each side", async () => {
  await cmd(page, "L", "0,0", "100,0", "");
  await openWheel();
  const w = await all();
  const both = w.items.find((r) => /obie|obu|obydw/i.test(r));
  check(both && !w.items.includes("Linia"), `opened again: ${JSON.stringify(w)}`);
  await click(page, item(both));
  await sleep(300);
  await clickW(page, 50, 0);
  await page.keyboard.press("Enter");
  await sleep(200);
  await hoverW(page, 50, 20);
  await page.keyboard.type("7");
  await page.keyboard.press("Enter");
  await sleep(200);
  if ((await d2(page)).ents.length < 3) await clickW(page, 50, 20);
  await sleep(300);
  const ys = (await d2(page)).ents.map((e) => (e.d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number)).map((n) => n[1]).sort((a, b) => a - b);
  check(ys.length === 3 && Math.abs(ys[0] + 7) < 0.01 && Math.abs(ys[2] - 7) < 0.01, `the lines' heights: ${ys} | ${(await d2(page)).ask}`);
  return ys.join(", ");
});
await t.step(4, "the pointer resting on Move: its picture, its words in Polish", async () => {
  await idle(page);
  const b = page.locator('button[data-demo="d2-move"]:visible').first();
  await b.hover();
  const box = page.locator(".tool-demo:visible");
  await box.waitFor({ timeout: 4000 });
  await sleep(900);
  await shot(page, "2d-guide-move");
  const words = (await box.innerText()).replace(/\s+/g, " ");
  check(/Wskaż obiekty|punkt bazowy|ten punkt|razem z nim/.test(words), words);
  return words;
});
const failed = t.finish(errors.filter((e) => !/ERR_/.test(e)));
await browser.close();
process.exit(failed ? 1 : 0);
