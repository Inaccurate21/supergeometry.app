/**
 * Report 26: DWG drawings opened in 2D design, as a hand does it - the button on the ribbon (Insert → Reference),
 * the file picked in the browser's own window for it, and what comes of it read off the page: the objects, the
 * layers with their colours, the sizes in mm, the words about what was left out; the drawing saved as DXF and
 * opened again; a damaged file refused in words; a DWG brought in from the 3D side.
 * Real mouse and keyboard only (the file is given to the picker the page itself opened).
 *
 *   node tests/browser/dwg.real.mjs
 */
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { open, start, start2D, suite, click, sleep, check, shot, d2, cmd, idle, tool, clickW, toScreen, ROOT, SHOTS } from "./lib.mjs";

const FIX = join(ROOT, "tests", "fixtures", "dwg");
const TMP = join(SHOTS, "_tmp");
mkdirSync(TMP, { recursive: true });

const { browser, page, errors } = await open();
const t = suite("dwg");
t.use(page);
await start2D(page);

const LAY = '.d2-pal[data-pal="layers"]';
const said = async () => (await d2(page)).msgs.join(" || ");
const count = async () => (await d2(page)).ents.length;
const clear = async () => {
  await idle(page);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await sleep(200);
  await idle(page);
};
/** A file given to the picker that `how` (a real click or a command typed) opens; then the drawing is waited for. */
const pick = async (file, how, { wait = true, n = 1 } = {}) => {
  const before = await count();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), how()]);
  await chooser.setFiles(file);
  if (wait) await page.waitForFunction(([b, k]) => document.querySelectorAll("svg.d2-svg > g:nth-child(2) > g:first-child > g[data-id]").length >= b + k, [before, n], { timeout: 60000 });
  await sleep(600);
};
const byRibbon = () => tool(page, "DXFIN");
/** The layers as the Layers palette lists them: name and colour. */
const layerRows = async () => {
  if ((await page.locator(LAY).count()) === 0) {
    await click(page, ".d2-bar > .text-btn >> nth=0");
    await sleep(300);
  }
  return page.evaluate((sel) => [...document.querySelectorAll(`${sel} .d2-layer`)].map((r) => ({ name: r.querySelector(".d2-lname")?.textContent ?? "", color: getComputedStyle(r.querySelector(".d2-lcolor .d2-swatch")).backgroundColor })), LAY);
};
/** Is every object of the drawing inside the drawing's own area of the screen? */
const allInSight = () =>
  page.evaluate(() => {
    const svg = document.querySelector("svg.d2-svg").getBoundingClientRect();
    const out = [...document.querySelectorAll("svg.d2-svg > g:nth-child(2) > g:first-child > g[data-id]")].map((g) => g.getBoundingClientRect()).filter((r) => r.width + r.height > 0 && (r.left < svg.left - 2 || r.top < svg.top - 2 || r.right > svg.right + 2 || r.bottom > svg.bottom + 2));
    return out.length;
  });
/** The objects' outlines as the page draws them (sorted): two drawings that are the same draw the same. */
const drawn = async () => (await d2(page)).ents.map((e) => `${e.tag}|${e.d.replace(/-?\d+\.\d+/g, (v) => Number(v).toFixed(2))}|${e.cx ?? ""}|${e.r ?? ""}`).sort();

await t.step("26.ribbon", "26: the ribbon has Open DXF / DWG (Insert → Reference); its tip says what it reads", async () => {
  await click(page, page.locator(".d2-rtab", { hasText: "Wstaw" }).first());
  await sleep(200);
  const b = page.locator('.d2-rbtn[data-name="DXFIN"]');
  check((await b.count()) === 1, "no Open DXF / DWG on the Insert tab");
  const label = (await b.innerText()).trim();
  check(label === "Otwórz DXF / DWG", `its name: "${label}"`);
  return label;
});

await t.step("26.open-2018", "26: a DWG of the 2018 format opened by the button - its six objects are there, said in words, all in sight", async () => {
  await pick(join(FIX, "sample_2018.dwg"), byRibbon, { n: 6 });
  check((await count()) === 6, `objects after opening: ${await count()}`);
  const s = await said();
  check(/sample_2018\.dwg: Wczytano obiektów: 6, warstwy: 2/.test(s), `said: ${s}`);
  check(/Pobieram czytnik rysunków/.test(s) && /Wczytuję rysunek/.test(s), `the progress was not said: ${s}`);
  check(!/Pominięto/.test(s), `nothing was to be left out: ${s}`);
  check((await allInSight()) === 0, `${await allInSight()} objects are outside the screen after opening`);
  await shot(page, "dwg-26-sample-2018");
});

await t.step("26.layers", "26: its layers are in the Layers palette, the file's own layer yellow as in the file", async () => {
  const rows = await layerRows();
  const own = rows.find((r) => r.name === "Tavolo 1");
  check(!!own, `the file's layer is not listed: ${rows.map((r) => r.name).join(", ")}`);
  check(own.color === "rgb(255, 255, 0)", `its colour: ${own.color}`);
  return rows.map((r) => r.name).join(", ");
});

await t.step("26.mm", "26: sizes are in mm - the circle picked shows its radius 20 in Properties", async () => {
  await idle(page);
  // (The circle of the sample: centre 199.68, 24.70, radius 20 - a point on it.)
  await clickW(page, 219.6813, 24.6958);
  await sleep(400);
  const props = await page.evaluate(() => {
    const p = document.querySelector('.d2-pal[data-pal="props"]');
    if (!p) return null;
    return [...p.querySelectorAll(".d2-prop, .d2-side-row, label, .d2-prow")].map((r) => `${r.textContent?.trim() ?? ""}=${r.querySelector("input")?.value ?? ""}`).join(" ; ") + " ## " + [...p.querySelectorAll("input")].map((i) => i.value).join(",");
  });
  check(props !== null, "the Properties palette is not open");
  check(/(^|,)20(,|$)/.test(props.split("##")[1].trim()), `no radius 20 among the values: ${props.slice(-300)}`);
  const row = (await layerRows()).length;
  await idle(page);
  return `${row} layers; values: ${props.split("##")[1].trim().slice(0, 120)}`;
});

await t.step("26.open-2000", "26: the older format (2000) opened by the command typed (DWGIN) - the same six objects", async () => {
  await clear();
  await pick(join(FIX, "sample_2000.dwg"), () => cmd(page, "DWGIN"), { n: 6 });
  check((await count()) === 6, `objects after opening: ${await count()}`);
  check(/sample_2000\.dwg: Wczytano obiektów: 6/.test(await said()), `said: ${await said()}`);
});

await t.step("26.example", "26: a drawing with every kind of object - what cannot be brought is said by kind; its blocks are in Insert block's list", async () => {
  await clear();
  await pick(join(FIX, "example_2018.dwg"), byRibbon, { n: 40 });
  const n = await count();
  check(n >= 60, `objects after opening: ${n}`);
  const s = await said();
  check(/Pominięto: /.test(s) && /bryły 3D: 1/.test(s) && /regiony: 2/.test(s) && /rzutnie: 2/.test(s), `what was left out is not said: ${s.slice(-400)}`);
  check(!/3D solids|regions|viewports|Left out|Objects read/.test(s), `not in Polish: ${s.slice(-300)}`);
  const rows = await layerRows();
  check(rows.find((r) => r.name === "Tavolo 2")?.color === "rgb(255, 255, 0)" && rows.find((r) => r.name === "Tavolo 3")?.color === "rgb(0, 255, 255)", `layers: ${JSON.stringify(rows.filter((r) => /Tavolo/.test(r.name)))}`);
  // The part of it where the objects are (one far polyline makes "everything" a dot): a window typed.
  await cmd(page, "ZOOM", "W", "-1500,-800", "12500,12500");
  await sleep(500);
  await shot(page, "dwg-26-example");
  await idle(page);
  await tool(page, "INSERT");
  await sleep(400);
  const tiles = await page.locator(".d2-modal .d2-block-tile").count();
  check(tiles >= 2, `blocks listed: ${tiles}`);
  await click(page, ".d2-modal .bim-close");
  await sleep(200);
  check((await page.locator(".d2-modal").count()) === 0, "the block window stayed open after its ×");
  await idle(page);
  return `${n} objects, ${rows.length} layers, ${tiles} blocks`;
});

await t.step("26.roundtrip", "26: saved as DXF and opened again - the same drawing (the same objects drawn the same, the same layers and colours)", async () => {
  await clear();
  await pick(join(FIX, "sample_2018.dwg"), byRibbon, { n: 6 });
  const before = await drawn();
  const layersBefore = (await layerRows()).filter((r) => /Tavolo|^0$/.test(r.name));
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 20000 }), tool(page, "DXFOUT")]);
  const out = join(TMP, "roundtrip.dxf");
  await download.saveAs(out);
  const text = readFileSync(out, "utf8");
  check(/LAYER/.test(text) && /Tavolo 1/.test(text) && /CIRCLE/.test(text), "the DXF saved has no layers or no circle");
  await clear();
  check((await count()) === 0, "the drawing was not emptied");
  await pick(out, byRibbon, { n: 6 });
  const after = await drawn();
  check(after.length === before.length, `objects: ${before.length} before, ${after.length} after`);
  const differ = before.filter((b, i) => b !== after[i]);
  check(!differ.length, `drawn differently after the round trip: ${JSON.stringify([differ[0], after[before.indexOf(differ[0])]]).slice(0, 300)}`);
  const layersAfter = (await layerRows()).filter((r) => /Tavolo|^0$/.test(r.name));
  check(JSON.stringify(layersAfter) === JSON.stringify(layersBefore), `layers: ${JSON.stringify(layersBefore)} then ${JSON.stringify(layersAfter)}`);
  return `${after.length} objects, ${text.length} letters of DXF`;
});

await t.step("26.broken", "26: a damaged file and a file that is no drawing are refused in words - the drawing is as it was and the program goes on", async () => {
  const n = await count();
  const junk = join(TMP, "damaged.dwg");
  writeFileSync(junk, Buffer.concat([Buffer.from("AC1032"), Buffer.alloc(4000, 7)]));
  await pick(junk, byRibbon, { wait: false });
  await sleep(1500);
  let s = await said();
  check(/damaged\.dwg: Tego pliku DWG nie dało się wczytać/.test(s), `a damaged file: ${s.slice(-300)}`);
  const text = join(TMP, "notes.dwg");
  writeFileSync(text, "these are notes, not a drawing");
  await pick(text, byRibbon, { wait: false });
  await sleep(1200);
  s = await said();
  check(/notes\.dwg: To nie jest plik DWG/.test(s), `a text file named .dwg: ${s.slice(-300)}`);
  check((await count()) === n, `the drawing changed: ${n} objects before, ${await count()} after`);
  // And it still draws.
  await cmd(page, "L", "0,0", "30,30", "");
  await idle(page);
  check((await count()) === n + 1, "a line could not be drawn after the two refusals");
  check((await page.locator("svg.d2-svg").count()) === 1, "2D design is gone");
});

await t.step("26.from-3d", "26: File → Import file… on the 3D side given a DWG - 2D design opens with the drawing in it", async () => {
  await clear();
  await click(page, ".d2-bar .mode-3d");
  await sleep(700);
  check((await page.locator("svg.d2-svg").count()) === 0, "2D design is still open");
  await click(page, page.locator("button.text-btn", { hasText: "Plik" }).first());
  await sleep(300);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), click(page, "#m-import")]);
  await chooser.setFiles(join(FIX, "sample_2018.dwg"));
  await page.waitForSelector("svg.d2-svg", { state: "visible", timeout: 30000 });
  await page.waitForFunction(() => document.querySelectorAll("svg.d2-svg > g:nth-child(2) > g:first-child > g[data-id]").length >= 6, null, { timeout: 60000 });
  await sleep(600);
  check((await count()) === 6, `objects in 2D design after the import: ${await count()}`);
  check((await allInSight()) === 0, "the drawing is not all in sight");
  check(/sample_2018\.dwg: Wczytano obiektów: 6/.test(await said()), `said: ${await said()}`);
  await shot(page, "dwg-26-from-3d");
});

await t.step("26.kept", "26: the drawing read is part of the project - the page loaded again still has it", async () => {
  await sleep(1500);
  await page.reload();
  await start(page);
  await click(page, ".mode-2d");
  await page.waitForSelector("svg.d2-svg", { state: "visible", timeout: 15000 });
  await sleep(800);
  check((await count()) === 6, `objects after the reload: ${await count()}`);
  const [x, y] = await toScreen(page, 199.68, 24.7);
  check(x > 0 && y > 0, "the drawing's place is off the screen");
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
