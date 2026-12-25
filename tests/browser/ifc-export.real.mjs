/**
 * IFC export (25.12), as a hand does it: our own .f3d with several bodies brought in (File → Import file), then
 * File → Export → IFC (Revit) downloads one .ifc file: IFC4, an element for each body under its name. Brought in
 * again the same way after the first is taken back with Ctrl+Z, it is as big as the bodies were together (within the facets).
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/ifc-export.real.mjs
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { open, start, suite, click, sleep, check, idle, ROOT, SHOTS } from "./lib.mjs";

const TMP = join(SHOTS, "_tmp");
mkdirSync(TMP, { recursive: true });
// (No system "Save as" window in a test run: the file goes the plain way, as a download - as in the other export tests.)
const { browser, page, errors } = await open({ init: () => { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } });
const t = suite("ifc-export");
t.use(page);
await start(page);

const bodies = () => page.evaluate(async () => (await window.sg.health()).map((b) => ({ name: b.name, volume: b.volume })));
const fileMenu = async () => {
  await click(page, page.locator("button.text-btn", { hasText: "Plik" }).first());
  await sleep(300);
};
const insert = async (file) => {
  await fileMenu();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), click(page, "#m-import")]);
  await chooser.setFiles(file);
};
const exportAs = async (id) => {
  await fileMenu();
  await click(page, "#m-export");
  await sleep(300);
  const dl = page.waitForEvent("download", { timeout: 90000 });
  await click(page, id);
  const d = await Promise.race([dl, (async () => {
    // (A failure said in a message ends the wait with it.)
    for (;;) {
      await sleep(500);
      const s = await page.evaluate(() => [...document.querySelectorAll(".toast, #toast, [class*=toast]")].filter((e) => e.getClientRects().length).map((e) => e.innerText.trim()).join(" | "));
      if (/nie powiódł|failed/i.test(s)) throw new Error(s);
    }
  })()]);
  return { name: d.suggestedFilename(), bytes: readFileSync(await d.path()) };
};
const clear = async () => {
  await click(page, "canvas");
  for (let i = 0; i < 4 && (await bodies()).length; i++) {
    await page.keyboard.press("Control+z");
    await sleep(1200);
  }
  await idle(page);
};
// (How big it all is together, as the 3D view has it: the sum of the volumes, and each body's.)
const total = (list) => list.reduce((a, b) => a + b.volume, 0);
let before, file;

await t.step(1, "Import shapes.f3d: several exact bodies", async () => {
  await insert(join(ROOT, "tests", "fixtures", "f3d", "shapes.f3d"));
  await page.waitForFunction(async () => (await window.sg.health()).length > 1, null, { timeout: 90000, polling: 500 });
  await idle(page);
  before = await bodies();
  check(before.length > 1 && before.every((b) => b.volume > 0), JSON.stringify(before));
  return JSON.stringify(before);
});

await t.step(2, "File → Export → IFC (Revit): one IFC4 file, an element for each body", async () => {
  file = await exportAs("#m-ifc");
  const s = file.bytes.toString("latin1");
  check(/\.ifc$/.test(file.name), file.name);
  check(s.startsWith("ISO-10303-21;") && s.includes("FILE_SCHEMA(('IFC4'))"), s.slice(0, 160));
  const n = (s.match(/=IFCBUILDINGELEMENTPROXY\(/g) ?? []).length;
  check(n === before.length, `${n} elements for ${before.length} bodies`);
  // (Few facets: Revit takes no edges under 0.8 mm. A print mesh of these made 234 kB.)
  check(file.bytes.length < 100_000, `${file.bytes.length} B`);
  return `${file.name}, ${file.bytes.length} B, ${n} elements`;
});

await t.step(3, "Ctrl+Z, then the .ifc brought in again: as big as the bodies were", async () => {
  await clear();
  check((await bodies()).length === 0, "still there");
  const p = join(TMP, "again.ifc");
  writeFileSync(p, file.bytes);
  await insert(p);
  // (Asked again until they are there: waitForFunction took the first answer, "none yet", for a yes.)
  for (let i = 0; i < 180 && !(await bodies()).length; i++) await sleep(500);
  await idle(page);
  const now = await bodies();
  // (Facets lie inside a round body: up to 2 % less than the exact solids.)
  check(total(now) > 0.97 * total(before) && total(now) < 1.001 * total(before), `${total(before)} vs ${JSON.stringify(now)}`);
  return JSON.stringify(now);
});

await t.step(4, "A building of 700 elements: a solid for each, under its name", async () => {
  await clear();
  const p = join(TMP, "many.ifc");
  const make = `import { ifcFile } from ${JSON.stringify(join(ROOT, "src/io/ifcWrite.ts"))}; import { writeFileSync } from "node:fs";
const cube = (x, y) => [0,1,2,3,4,5,6,7].flatMap((i) => [x + (i & 1 ? 100 : 0), y + (i & 2 ? 100 : 0), i & 4 ? 100 : 0]);
const faces = [0,2,3,0,3,1,4,5,7,4,7,6,0,1,5,0,5,4,2,6,7,2,7,3,0,4,6,0,6,2,1,3,7,1,7,5];
writeFileSync(${JSON.stringify(p)}, ifcFile("Many", Array.from({ length: 700 }, (_, i) => ({ id: "b" + i, name: "Box " + i, positions: cube((i % 30) * 200, Math.floor(i / 30) * 200), indices: faces, color: i % 2 ? "#ff0000" : "#00ff00" }))));`;
  execFileSync("npx", ["tsx", "--input-type=module", "-e", make], { cwd: ROOT });
  const t0 = Date.now();
  await insert(p);
  await page.waitForFunction(async () => (await window.sg.health()).length > 0, null, { timeout: 90000, polling: 500 });
  await idle(page);
  const took = Date.now() - t0;
  const now = await bodies();
  check(now.length === 700 && now.every((b, i) => b.name === `0 / Box ${i}` && Math.abs(b.volume - 1e6) < 1), `${now.length}: ${JSON.stringify(now.slice(0, 3))}`);
  return `${now.length} bodies in ${took} ms`;
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
