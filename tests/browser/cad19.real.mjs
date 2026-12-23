/**
 * Etap 19: other CAD files brought in as a hand does it - File → Insert file, our own small files
 * (tests/fixtures/cad, written from the MIT readers' own test writers) given to the picker the page opened; what
 * comes of each read off the page: an assembly in a .zip (.sldasm with its part) placed, its hidden component left
 * out and said so; XT in the text form; an .iam project with a part missing on purpose (named in a message); a .3dm
 * now exact (solids, a block twice, its mesh as a mesh) in its colours; junk refused in words; Ctrl+Z takes it back.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/cad19.real.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open, start, suite, click, sleep, check, idle, ROOT, SHOTS } from "./lib.mjs";

const DIR = join(ROOT, "tests", "fixtures", "cad");
const TMP = join(SHOTS, "_tmp");
mkdirSync(TMP, { recursive: true });

const { browser, page, errors } = await open();
const t = suite("cad19");
t.use(page);
await start(page);

const bodies = () => page.evaluate(async () => (await window.sg.health()).map((b) => ({ name: b.name, volume: b.volume })));
const said = () => page.evaluate(() => [...document.querySelectorAll(".toast, #toast, [class*=toast]")].filter((e) => e.getClientRects().length).map((e) => e.innerText.trim()).join(" | "));
const insert = async (file) => {
  await click(page, page.locator("button.text-btn", { hasText: "Plik" }).first());
  await sleep(300);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), click(page, "#m-import")]);
  await chooser.setFiles(file);
};
const waitBodies = (n) => page.waitForFunction(async (n) => (await window.sg.health()).length >= n, n, { timeout: 90000, polling: 500 });
const clear = async () => {
  await click(page, "canvas");
  for (let i = 0; i < 4 && (await bodies()).length; i++) {
    await page.keyboard.press("Control+z");
    await sleep(1200);
  }
  await idle(page);
};

await t.step(1, "Insert file, bracket.zip (an assembly with its part): two blocks placed, the hidden one left out and said so", async () => {
  await insert(join(DIR, "bracket.zip"));
  await waitBodies(2);
  await idle(page);
  const b = await bodies();
  check(b.length === 2 && b.every((x) => Math.abs(x.volume - 1000) < 0.01), `bodies: ${JSON.stringify(b)}`);
  check(b.some((x) => /Block-2/.test(x.name)), `names: ${b.map((x) => x.name).join(", ")}`);
  const s = await said();
  check(/ukryte pominięte: 1/.test(s) && /rozmieszczone komponenty: 2/.test(s), `said: ${s}`);
  return `${b.map((x) => x.name).join(", ")} | ${s}`;
});

await t.step(2, "Ctrl+Z: the assembly goes again", async () => {
  await clear();
  check((await bodies()).length === 0, "still there");
});

await t.step(3, "Insert file, cube.x_t (XT in the text form): the 10 mm cube, exact", async () => {
  await insert(join(DIR, "cube.x_t"));
  await waitBodies(1);
  await idle(page);
  const b = await bodies();
  check(b.length === 1 && Math.abs(b[0].volume - 1000) < 0.01, `bodies: ${JSON.stringify(b)}`);
  await clear();
  return b[0].name;
});

await t.step(4, "Insert file, project.zip (.iam): its components come in; the missing part is named", async () => {
  await insert(join(DIR, "project.zip"));
  await waitBodies(7);
  await idle(page);
  const b = await bodies();
  check(b.length === 7, `bodies: ${b.length}`);
  const s = await said();
  check(/missing\.ipt/.test(s) && /pominięte/.test(s), `said: ${s}`);
  await clear();
  return s;
});

await t.step(5, "Insert file, sample.3dm: exact solids (6) and its mesh, in their colours", async () => {
  await insert(join(DIR, "sample.3dm"));
  await waitBodies(7);
  await idle(page);
  const b = await bodies();
  check(b.length === 7, `bodies: ${JSON.stringify(b)}`);
  const box = b.find((x) => /^box\b/.test(x.name));
  check(box && Math.abs(box.volume - 24000) < 0.1, `the box (2×3×4 cm): ${JSON.stringify(box)}`);
  const colours = await page.evaluate(() => Object.values(window.sg.app.store.doc.colors ?? {}));
  check(colours.includes("#ff0000") && colours.includes("#ffff00") && colours.includes("#00ff00"), `colours: ${colours.join(", ")}`);
  const s = await said();
  check(/bryły dokładne: 6/.test(s) && /siatki: 1/.test(s), `said: ${s}`);
  await clear();
  return s;
});

await t.step(6, "Junk named .x_b is refused in Polish, nothing brought in", async () => {
  const bad = join(TMP, "junk.x_b");
  writeFileSync(bad, "not a model at all");
  await insert(bad);
  await sleep(4000);
  const s = await said();
  check(/wstawić junk\.x_b/.test(s) && /XT/.test(s) && !/damaged|reader/.test(s), `said: ${s}`);
  check((await bodies()).length === 0, "something came in");
  return s;
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
