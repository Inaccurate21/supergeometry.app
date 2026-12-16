/**
 * The left rail (Isolate, Measure, Dimensions, Section, Filter, Calculator) with the Browser open: it stands under
 * the Browser's list at the window's left edge, not beside it in the way of the model; with the Browser shut it is
 * back where it was. Real mouse only (the Browser button on the top bar), window 1600 × 900.
 *
 *   node tests/browser/leftrail.real.mjs
 */
import { open, start, suite, click, sleep, check, shot } from "./lib.mjs";

const { browser, page, errors } = await open();
const t = suite("leftrail");
t.use(page);
await start(page);

const where = () =>
  page.evaluate(() => {
    const box = (id) => {
      const r = document.getElementById(id)?.getBoundingClientRect();
      return r ? { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) } : null;
    };
    return { open: document.getElementById("items")?.classList.contains("open") ?? false, items: box("items"), rail: box("left-col") };
  });
const browserButton = () => page.locator("#items-btn").first();

const shut = await where();
if (shut.open) {
  await click(page, browserButton());
  await sleep(600);
}
const before = await where();

await t.step("rail.under", "Browser open: the rail under its list, at the left edge", async () => {
  await click(page, browserButton());
  await sleep(800);
  const w = await where();
  check(w.open && w.items && w.rail, `not open: ${JSON.stringify(w)}`);
  check(w.rail.left <= 20, `the rail is not at the left edge: ${JSON.stringify(w)}`);
  check(w.rail.top >= w.items.bottom, `the rail is not under the list: ${JSON.stringify(w)}`);
  check(w.rail.bottom <= 900, `the rail runs off the window: ${JSON.stringify(w)}`);
  await shot(page, "leftrail-under");
  return `list to y ${w.items.bottom}, rail at x ${w.rail.left}, y ${w.rail.top}–${w.rail.bottom}`;
});

await t.step("rail.back", "Browser shut: the rail back where it was", async () => {
  await click(page, browserButton());
  await sleep(800);
  const w = await where();
  check(!w.open && Math.abs(w.rail.left - before.rail.left) <= 2 && Math.abs(w.rail.top - before.rail.top) <= 2, `before ${JSON.stringify(before.rail)}, now ${JSON.stringify(w.rail)}`);
  return `at x ${w.rail.left}, y ${w.rail.top}`;
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
