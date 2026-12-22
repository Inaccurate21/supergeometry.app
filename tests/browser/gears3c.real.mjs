/**
 * Etap 3c as a hand does it: Create › Cycloidal Drive, Lantern Gear and Crown Wheel, numbers typed on the tool's
 * bottom line, Enter:
 * - cycloidal drive with 16 ring pins typed: the disc and the housing, both healthy, the note says 15:1;
 * - lantern gear with 30 teeth typed: the gear and the pinion, healthy, the gear's outside within its tip circle;
 * - crown wheel with 20 pegs typed: the crown and the pinion across it, healthy.
 * Reads the step, the bodies' health and the note (read only); taps and typing are real.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/gears3c.real.mjs
 */
import { open, start, suite, sleep, check, shot } from "./lib.mjs";
import { menu, typeValue } from "./toolkit.mjs";

const t = suite("gears3c");
const { browser, page, errors } = await open();
t.use(page);
await start(page);

const health = () => page.evaluate(async () => await window.sg.health());
const features = () => page.evaluate(() => window.sg.app.store.doc.features);
const tool = () => page.evaluate(() => window.sg.app.tool?.id);
const settle = async () => {
  await page.evaluate(() => window.sg.idle(90000));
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
const two = async (f) => {
  const hs = await health();
  return [hs.find((x) => x.id === f.id), hs.find((x) => x.id === `${f.id}:2`)];
};
const pageText = () => page.evaluate(() => document.body.innerText);

await t.step(1, "Create › Cycloidal Drive, 16 ring pins: the disc and the housing, the note 15:1", async () => {
  const n0 = (await features()).length;
  await menu(page, "Utwórz", "Przekładnia cykloidalna");
  await sleep(800);
  check((await tool()) === "generator", `the tool open: ${await tool()}`);
  await typeValue(page, 16, "Sworznie wieńca");
  await finish(n0);
  const f = (await features()).at(-1);
  const [disc, housing] = await two(f);
  const said = /15 garbów na 16 sworzniach: 15:1/.test(await pageText());
  await shot(page, "gears3c-1");
  check(f.kind === "cycloDrive" && f.count === 16, `step ${JSON.stringify(f)}`);
  check(disc?.healthy && housing?.healthy, `bodies ${JSON.stringify([disc, housing])}`);
  check(said, "the note 15:1 not shown");
  return `disc ${disc.volume.toFixed(1)} mm³, housing ${housing.volume.toFixed(1)} mm³, 15:1 said`;
});

await t.step(2, "Create › Lantern Gear, 30 teeth: the gear (within its tip circle) and the pinion", async () => {
  const n0 = (await features()).length;
  await menu(page, "Utwórz", "Koło latarniowe");
  await sleep(800);
  await typeValue(page, 30, "Zęby");
  await finish(n0);
  const f = (await features()).at(-1);
  const [gear, pin] = await two(f);
  const Rg = (30 * f.pitch) / (2 * Math.PI);
  const Rp = (f.count * f.pitch) / (2 * Math.PI);
  const Ra = Rg + Math.min(0.42 * f.pitch, 0.5 * Rp);
  await shot(page, "gears3c-2");
  check(f.kind === "lantern" && f.teeth === 30, `step ${JSON.stringify(f)}`);
  check(gear?.healthy && pin?.healthy, `bodies ${JSON.stringify([gear, pin])}`);
  check(gear.box[1][0] <= Ra + 1e-3 && gear.box[1][0] > Ra - 0.5, `gear reaches ${gear.box[1][0]}, tip circle ${Ra}`);
  return `gear ${gear.volume.toFixed(1)} mm³ out to ${gear.box[1][0].toFixed(2)} (tip ${Ra.toFixed(2)}), pinion ${pin.volume.toFixed(1)} mm³`;
});

await t.step(3, "Create › Crown Wheel, 20 pegs: the crown and the pinion across it", async () => {
  const n0 = (await features()).length;
  await menu(page, "Utwórz", "Koło koronowe");
  await sleep(800);
  await typeValue(page, 20, "Kołki");
  await finish(n0);
  const f = (await features()).at(-1);
  const [crown, pin] = await two(f);
  await shot(page, "gears3c-3");
  check(f.kind === "crown" && f.teeth === 20, `step ${JSON.stringify(f)}`);
  check(crown?.healthy && pin?.healthy, `bodies ${JSON.stringify([crown, pin])}`);
  return `crown ${crown.volume.toFixed(1)} mm³, pinion ${pin.volume.toFixed(1)} mm³`;
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
