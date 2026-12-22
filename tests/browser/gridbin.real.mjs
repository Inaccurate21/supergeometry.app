/**
 * Etap 3a as a hand does it: Create › Grid Bin, Grid Baseplate and Fit Test, numbers typed on the tool's bottom line,
 * Enter:
 * - a bin 3 cells along X, 4 units tall, 3 compartments: one closed solid, the step holds what was typed;
 * - a 2 × 2 baseplate, open: its volume as the plate less 4 pockets (worked out here from the profile);
 * - a fit test with a Ø 10 peg and 4 holes: two bodies, the peg π · 5² · 12.
 * Reads the step and the bodies' health (read only); taps and typing are real.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/gridbin.real.mjs
 */
import { open, start, suite, sleep, check, shot } from "./lib.mjs";
import { menu, typeValue } from "./toolkit.mjs";

const t = suite("gridbin");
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
// (A ruled loft between rounded rectangles: area quadratic between levels, Simpson exact.)
const area = (w, h, r) => w * h - (4 - Math.PI) * r * r;
const profile = (w, h, prof, rOf) => {
  let v = 0;
  for (let i = 1; i < prof.length; i++) {
    const [a, za] = prof[i - 1];
    const [b, zb] = prof[i];
    const A = (s) => area(w - 2 * s, h - 2 * s, rOf(s));
    v += (Math.abs(zb - za) / 6) * (A(a) + 4 * A((a + b) / 2) + A(b));
  }
  return v;
};

await t.step(1, "Create › Grid Bin: 3 cells along X, 4 units, 3 compartments typed: one closed solid 125.5 wide, 28 + 4.4 tall", async () => {
  const n0 = (await features()).length;
  const b0 = (await health()).length;
  await menu(page, "Utwórz", "Pojemnik w siatce");
  await sleep(800);
  check((await tool()) === "generator", `the tool open: ${await tool()}`);
  await typeValue(page, 3, "Pola wzdłuż X");
  await typeValue(page, 4, "Wysokość");
  await typeValue(page, 3, "Przegródki wzdłuż X");
  await finish(n0);
  const f = (await features()).at(-1);
  const hs = await health();
  const b = hs.find((x) => x.id === f.id) ?? {};
  await shot(page, "gridbin-1");
  check(f.type === "generator" && f.kind === "bin" && f.cellsX === 3 && f.units === 4 && f.divX === 3, `step ${JSON.stringify(f)}`);
  check(hs.length === b0 + 1 && b.healthy && b.openEdges === 0 && b.solids === 1 && Math.abs(b.box[1][0] - b.box[0][0] - 125.5) < 1e-3 && Math.abs(b.box[1][2] - b.box[0][2] - 32.4) < 1e-3, `body ${JSON.stringify(b)}`);
  return `bin 3 × ${f.cellsY}, 4 units, 3 compartments: ${b.volume.toFixed(1)} mm³, ${b.faces} faces`;
});

await t.step(2, "Create › Grid Baseplate: 2 × 2, open: the plate less 4 pockets", async () => {
  const n0 = (await features()).length;
  await menu(page, "Utwórz", "Podstawa siatki");
  await sleep(800);
  await typeValue(page, 2, "Pola wzdłuż X");
  await typeValue(page, 2, "Pola wzdłuż Y");
  await finish(n0);
  const f = (await features()).at(-1);
  const all = await health();
  const b = all.find((x) => x.id === f.id) ?? {};
  const pocket = profile(42, 42, [[0, 0], [0.7, 0.7], [0.7, 2.5], [2.85, 4.65]], (s) => Math.max(0.4, 4 - s));
  const want = area(84, 84, 4) * 4.65 - 4 * pocket;
  await shot(page, "gridbin-2");
  check(f.kind === "baseplate" && f.cellsX === 2 && f.cellsY === 2 && !f.floor, `step ${JSON.stringify(f)}`);
  check(b.healthy && Math.abs(b.volume - want) < want * 1e-5, `${b.volume} vs ${want}`);
  return `84 × 84 plate: ${b.volume.toFixed(2)} mm³ (worked out ${want.toFixed(2)})`;
});

await t.step(3, "Create › Fit Test: peg Ø 10, 4 holes: the bar and the peg π · 5² · 12", async () => {
  const n0 = (await features()).length;
  const b0 = (await health()).length;
  await menu(page, "Utwórz", "Wzorzec pasowań");
  await sleep(800);
  await typeValue(page, 10, "Średnica kołka");
  await typeValue(page, 4, "Otwory");
  await finish(n0);
  const f = (await features()).at(-1);
  const hs = await health();
  const peg = hs.find((x) => x.id === `${f.id}:2`);
  await shot(page, "gridbin-3");
  check(f.kind === "fitTest" && f.diameter === 10 && f.count === 4, `step ${JSON.stringify(f)}`);
  check(hs.length === b0 + 2 && peg && Math.abs(peg.volume - Math.PI * 25 * 12) < 1e-3, `${hs.length - b0} bodies, peg ${peg.volume}`);
  return `bar ${hs.find((x) => x.id === f.id).volume.toFixed(1)} mm³ and the peg ${peg.volume.toFixed(2)} mm³`;
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
