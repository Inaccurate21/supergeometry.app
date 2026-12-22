/**
 * Etap 3b as a hand does it:
 * - Create › Printed Bearing, bore 10 and outside 40 typed, Enter: three bodies (two rings, the balls), healthy;
 * - Create › Spline Shaft, size 8×32×36 chosen from the list, shaft 50 typed, Enter: the shaft's volume as the minor
 *   circle and 8 teeth × 50 (worked out here), and the hub beside it.
 * Reads the step and the bodies' health (read only); taps and typing are real.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/bearing.real.mjs
 */
import { open, start, suite, sleep, check, shot, click } from "./lib.mjs";
import { menu, typeValue } from "./toolkit.mjs";

const t = suite("bearing");
const { browser, page, errors } = await open();
t.use(page);
await start(page);

const health = () => page.evaluate(async () => await window.sg.health());
const features = () => page.evaluate(() => window.sg.app.store.doc.features);
const tool = () => page.evaluate(() => window.sg.app.tool?.id);
const settle = async () => {
  await page.evaluate(() => window.sg.idle(60000));
  await sleep(700);
};
const finish = async (n0) => {
  await page.keyboard.press("Enter");
  await settle();
  if ((await features()).length === n0) {
    await page.keyboard.press("Enter");
    await settle();
  }
  for (let i = 0; i < 3 && (await tool()) !== "select"; i++) {
    await page.keyboard.press("Escape");
    await sleep(300);
  }
};
const strip = (R, h) => (h >= R ? (Math.PI * R * R) / 2 : h * Math.sqrt(R * R - h * h) + R * R * Math.asin(h / R));
const splineArea = (n, d, D, b, c = 0) => Math.PI * (d / 2 + c) ** 2 + n * (strip(D / 2 + c, b / 2 + c) - strip(d / 2 + c, b / 2 + c));

await t.step(1, "Create › Printed Bearing, bore 10, outside 40: two rings and the balls, healthy", async () => {
  const n0 = (await features()).length;
  await menu(page, "Utwórz", "Łożysko do druku");
  await sleep(800);
  check((await tool()) === "generator", `the tool open: ${await tool()}`);
  await typeValue(page, 10, "Otwór");
  await typeValue(page, 40, "Średnica zewnętrzna");
  await finish(n0);
  const f = (await features()).at(-1);
  const hs = await health();
  const mine = [f.id, `${f.id}:2`, `${f.id}:3`].map((id) => hs.find((x) => x.id === id));
  await shot(page, "bearing-1");
  check(f.kind === "bearing" && f.bore === 10 && f.diameter === 40, `step ${JSON.stringify(f)}`);
  check(mine.every((b) => b && b.healthy), `bodies ${JSON.stringify(hs.map((b) => [b.id, b.healthy]))}`);
  check(Math.abs(mine[1].box[1][0] - 20) < 1e-3 && mine[2].solids > 3, `outer ${JSON.stringify(mine[1].box)}, balls ${mine[2].solids}`);
  return `rings ${mine[0].volume.toFixed(1)} + ${mine[1].volume.toFixed(1)} mm³, ${mine[2].solids} balls`;
});

await t.step(2, "Create › Spline Shaft, 8×32×36 from the list, shaft 50: minor circle + 8 teeth × 50, and the hub", async () => {
  const n0 = (await features()).length;
  await menu(page, "Utwórz", "Wałek wielowypustowy");
  await sleep(800);
  await click(page, page.locator("button.sn-choice:visible", { hasText: /6×23×26/ }).first());
  await sleep(400);
  await click(page, page.locator(".sn-sheet button:visible, .menu button:visible, .sn-choice-list button:visible, .sn-word:visible", { hasText: /8×32×36/ }).first());
  await settle();
  await typeValue(page, 50, "Długość wałka");
  await finish(n0);
  const f = (await features()).at(-1);
  const hs = await health();
  const shaft = hs.find((x) => x.id === f.id);
  const hub = hs.find((x) => x.id === `${f.id}:2`);
  const want = splineArea(8, 32, 36, 6) * 50;
  await shot(page, "bearing-2");
  check(f.kind === "spline" && f.splineSize === "8×32×36" && f.length === 50, `step ${JSON.stringify(f)}`);
  check(shaft && Math.abs(shaft.volume - want) < want * 1e-6, `${shaft?.volume} vs ${want}`);
  check(hub && hub.healthy, `hub ${JSON.stringify(hub)}`);
  return `shaft ${shaft.volume.toFixed(2)} mm³ (worked out ${want.toFixed(2)}), hub ${hub.volume.toFixed(1)} mm³`;
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
