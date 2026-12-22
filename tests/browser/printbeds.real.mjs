/**
 * Print Beds, as a hand does it: our own small .f3d file (three bodies, standing over one another at the origin)
 * brought in by File → Insert file, then More › Print / Share › Print Beds:
 * - "Put all bodies not on a bed on this bed": the three laid out on the 220 mm bed, none over another, all inside it;
 * - the bed made 30 × 30 mm, Arrange: one body a bed, three beds in the project (kept in it);
 * - "Save this bed (3MF)": the first bed's body in the file where the bed puts it, standing on Z 0;
 * - the filament slot typed as 3: the 3MF says extruder 3 for it.
 * What is shown and saved is read off the page (the bed's picture, the project as saved, the file downloaded).
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/printbeds.real.mjs
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import { open, start, suite, click, sleep, check, idle, ROOT, SHOTS, shot } from "./lib.mjs";
import { typeValue } from "./toolkit.mjs";

const FILE = join(ROOT, "tests", "fixtures", "f3d", "shapes.f3d");
const t = suite("printbeds");
// (A browser with no system "Save as" window: the file comes as a download.)
// (The name the page gives each download noted as it goes: headless Chromium reports a name with Polish letters in
// it as "download".)
const { browser, page, errors } = await open({
  init: () => {
    delete window.showSaveFilePicker;
    delete Window.prototype.showSaveFilePicker;
    window.__names = [];
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) window.__names.push(this.download);
      return click.call(this);
    };
  },
});
t.use(page);
await start(page);

await click(page, page.locator("button.text-btn", { hasText: "Plik" }).first());
await sleep(300);
const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), click(page, "#m-import")]);
await chooser.setFiles(FILE);
await page.waitForFunction(async () => (await window.sg.health()).length >= 3, null, { timeout: 90000, polling: 500 });
await idle(page);

const word = (re) => page.locator("button.sn-word:visible", { hasText: re }).first();
/** The bed's picture: the bed's size and each body's box (in the bed's own millimetres, Y up). */
const picture = () =>
  page.evaluate(() => {
    const svg = document.querySelector(".print-bed-preview svg");
    if (!svg) return null;
    const bed = svg.querySelector("rect[data-bed]");
    const W = +bed.getAttribute("width");
    const D = +bed.getAttribute("height");
    const bodies = [...svg.querySelectorAll("polygon[data-body]")].map((p) => {
      const pts = p.getAttribute("points").split(" ").map((s) => s.split(",").map(Number));
      const xs = pts.map((q) => q[0]);
      const ys = pts.map((q) => D - q[1]);
      return { id: p.dataset.body, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    });
    return { W, D, bodies };
  });
const saved = () => page.evaluate(() => JSON.parse(window.sg.save()));
const download = async (btn) => {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), click(page, btn)]);
  const path = join(SHOTS, `_printbeds-${dl.suggestedFilename()}`);
  await dl.saveAs(path);
  return { name: await page.evaluate(() => window.__names.at(-1)), zip: unzipSync(new Uint8Array(readFileSync(path))) };
};

await t.step(1, "More › Print / Share › Print Beds › Put all bodies on this bed: the three laid out on the 220 mm bed, none over another, inside it", async () => {
  await click(page, page.locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first());
  await sleep(400);
  await click(page, page.locator("button.sn-word:visible, button.sn-verb:visible", { hasText: /^\s*Drukuj \/ Udostępnij/ }).first());
  await sleep(800);
  await click(page, page.locator(".dialog:visible button", { hasText: /^\s*Stoły drukarki/ }).first());
  await sleep(1200);
  await click(page, word(/^\s*Połóż na tym stole wszystkie bryły/));
  await sleep(1200);
  const p = await picture();
  const b = p?.bodies ?? [];
  const apart = b.every((a, i) => b.every((c, j) => i === j || a.x1 + 5 - 1e-3 <= c.x0 || c.x1 + 5 - 1e-3 <= a.x0 || a.y1 + 5 - 1e-3 <= c.y0 || c.y1 + 5 - 1e-3 <= a.y0));
  const inside = b.every((a) => a.x0 >= 5 - 1e-3 && a.y0 >= 5 - 1e-3 && a.x1 <= p.W - 5 + 1e-3 && a.y1 <= p.D - 5 + 1e-3);
  const doc = await saved();
  await shot(page, "printbeds-1");
  check(p && p.W === 220 && p.D === 220, `the bed: ${JSON.stringify(p && [p.W, p.D])}`);
  check(b.length === 3, `bodies on it: ${b.length}`);
  check(apart, `overlapping or closer than 5 mm: ${JSON.stringify(b)}`);
  check(inside, `not inside the bed with 5 mm round: ${JSON.stringify(b)}`);
  check(doc.printBeds?.length === 1 && doc.printBeds[0].bodies.length === 3 && Object.keys(doc.printBeds[0].spots).length === 3, `in the project: ${JSON.stringify(doc.printBeds)}`);
  return b.map((a) => `${(a.x1 - a.x0).toFixed(1)}×${(a.y1 - a.y0).toFixed(1)} at ${a.x0.toFixed(1)},${a.y0.toFixed(1)}`).join("; ");
});

await t.step(2, "The bed made 30 × 30 mm, Arrange: one body a bed, three beds in the project", async () => {
  await typeValue(page, 30, "Stół X");
  await typeValue(page, 30, "Stół Y");
  await click(page, word(/^\s*Uporządkuj\s*$/));
  await sleep(1500);
  const doc = await saved();
  const beds = doc.printBeds ?? [];
  const choice = (await page.locator("button.sn-choice:visible").first().innerText()).replace(/\s+/g, " ");
  const p = await picture();
  check(beds.length === 3, `beds: ${JSON.stringify(beds.map((b) => [b.name, b.size, b.bodies.length]))}`);
  check(beds.every((b) => b.bodies.length === 1 && Object.keys(b.spots).length === 1 && b.size[0] === 30 && b.size[1] === 30), JSON.stringify(beds));
  check(p?.W === 30 && p.bodies.length === 1, `picture: ${JSON.stringify(p)}`);
  return `${beds.map((b) => `${b.name}: ${b.bodies.length}`).join(", ")}; the bed word: "${choice}"`;
});

let first = null;
await t.step(3, "Save this bed (3MF): its body where the bed puts it - inside 30 × 30 with 5 mm round, standing on Z 0", async () => {
  first = await download(word(/^\s*Zapisz ten stół/));
  const model = strFromU8(first.zip["3D/3dmodel.model"]);
  const v = [...model.matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"/g)].map((m) => [+m[1], +m[2], +m[3]]);
  const lo = [0, 1, 2].map((k) => Math.min(...v.map((p) => p[k])));
  const hi = [0, 1, 2].map((k) => Math.max(...v.map((p) => p[k])));
  check((model.match(/<object /g) ?? []).length === 1, "objects in the file");
  check(lo[0] >= 5 - 1e-3 && lo[1] >= 5 - 1e-3 && hi[0] <= 25 + 1e-3 && hi[1] <= 25 + 1e-3, `box ${lo} – ${hi}`);
  check(Math.abs(lo[2]) < 1e-3, `lowest Z ${lo[2]}`);
  check(/Stół 1\.3mf$/.test(first.name), `name ${first.name}`);
  return `${first.name}: from ${lo.map((x) => x.toFixed(2))} to ${hi.map((x) => x.toFixed(2))}`;
});

await t.step(4, "Filament slot typed as 3: kept in the project, and the bed's 3MF says extruder 3", async () => {
  await typeValue(page, 3, "Slot filamentu");
  const doc = await saved();
  const f = await download(word(/^\s*Zapisz ten stół/));
  const a = strFromU8(f.zip["Metadata/Slic3r_PE_model.config"] ?? new Uint8Array());
  const b = strFromU8(f.zip["Metadata/model_settings.config"] ?? new Uint8Array());
  check(doc.filamentSlots?.none === 3, `slots in the project: ${JSON.stringify(doc.filamentSlots)}`);
  check(/key="extruder" value="3"/.test(a) && /key="extruder" value="3"/.test(b), `${a}\n${b}`);
  return "extruder 3 in both settings files";
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
