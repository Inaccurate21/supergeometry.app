/**
 * Drawings and 2D design opened and closed again and again: nothing of them is left behind. (Each one closed was kept
 * whole by listeners it had put on the window: 38 more for every drawing, 245 for every visit to 2D design.)
 *
 *   node tests/browser/leftover.real.mjs
 */
import { open, start, suite, click, sleep, check } from "./lib.mjs";

const { browser, page, context, errors } = await open();
const t = suite("leftover");
t.use(page);
await start(page);
const word = (re) => page.locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
await click(page, word(/^\s*Utwórz/));
await sleep(250);
await click(page, word(/^\s*Bryły podstawowe/));
await sleep(250);
await click(page, word(/^\s*Prostopadłościan/));
await sleep(400);
await click(page, page.locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
await page.evaluate(() => window.sg.idle(30000));

const cdp = await context.newCDPSession(page);
await cdp.send("Performance.enable");
const count = async () => {
  for (let i = 0; i < 2; i++) (await cdp.send("HeapProfiler.collectGarbage"), await sleep(150));
  const m = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
  return { listeners: m.JSEventListeners, nodes: m.Nodes };
};
const drawing = async () => {
  await click(page, page.locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first());
  await sleep(150);
  await click(page, word(/^\s*BIM/));
  await sleep(150);
  await click(page, word(/^\s*Rysunki/));
  // (Waited for by a locator, not waitForSelector: the handle that gives back would itself keep the page's elements.)
  await page.locator(".bim-sheet svg").first().waitFor({ timeout: 15000 });
  await sleep(300);
  // (The first time it asks what to draw: as it stands.)
  const ask = page.locator(".dialog-back.over-sheet button:visible", { hasText: /^\s*OK/ }).first();
  if (await ask.count()) (await click(page, ask), await sleep(1200));
  await click(page, ".bim-sheet .bim-close");
  await sleep(200);
};
const flat = async () => {
  await click(page, ".mode-2d");
  await page.locator("svg.d2-svg").waitFor({ state: "visible" });
  await sleep(250);
  await click(page, ".d2-ws .mode-3d");
  await sleep(250);
};
for (const [name, run] of [["Drawings", drawing], ["2D design", flat]])
  await t.step(name, `${name}: opened and closed 8 times`, async () => {
    // (The first ones make what is made once.)
    for (let i = 0; i < 2; i++) await run();
    const a = await count();
    for (let i = 0; i < 8; i++) await run();
    const b = await count();
    // (The last one closed may still be held by the last click: one of them, never eight - that was 304 and 1960.)
    check(b.listeners - a.listeners < 290 && b.nodes - a.nodes < 1000, `left behind: ${JSON.stringify(a)} → ${JSON.stringify(b)}`);
    return `${JSON.stringify(a)} → ${JSON.stringify(b)}`;
  });
const failed = t.finish(errors.filter((e) => !/ERR_/.test(e)));
await browser.close();
process.exit(failed ? 1 : 0);
