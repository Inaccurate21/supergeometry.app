/**
 * Etap 11 (files) as a hand does it, each item on a fresh page with a box from Create › Basic solids:
 * 1. File › Export › URDF (robot): a ZIP with the .urdf (a link for the box, its mass) and meshes/<link>.stl;
 * 2. File › Export › VRML: a .wrl with the box's shape;
 * 3. More › Insert › Point cloud: a scan of the box's top, moved 2 mm up and 3 mm aside, picked as a file: the window
 *    says how far it is; Lay on the bodies: all of it within the tolerance;
 * 4. File › STL to STEP…: an STL of a box picked: a STEP file comes, and nothing is put into the project;
 * 5. The box picked, File › Compare with a file…: this project saved as .super picked: Compare opens with its body.
 * The app is read from the page (read only); taps and typing are real. Nothing leaves the machine.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/files11.real.mjs
 */
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";
import { unzipSync, strFromU8 } from "fflate";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const t = suite("files11");
let D = null;
const blocked = [];
async function desk(o = {}) {
  if (D) await D.browser.close();
  // (This test browser offers a share sheet that never opens: none here, as on a computer without one.)
  D = await open({ url: "about:blank", init: o.init, storage: o.storage });
  await D.context.addInitScript(() => { delete Navigator.prototype.share; delete Navigator.prototype.canShare; delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; });
  await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => (blocked.push(r.request().url()), r.abort()));
  await D.page.goto((await import("./lib.mjs")).URL, { waitUntil: "load" });
  await D.page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
  await start(D.page);
  t.use(D.page);
  await box(D.page);
}
const P = () => D.page;
const idle = (p) => p.evaluate(() => window.sg.idle(30000)).catch(() => false);
async function box(page, tap = (l) => click(page, l)) {
  const word = (re) => page.locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
  await tap(word(/^\s*Utwórz/));
  await sleep(300);
  await tap(word(/^\s*Bryły podstawowe/));
  await sleep(300);
  await tap(word(/^\s*Prostopadłościan/));
  await sleep(500);
  await tap(page.locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await idle(page);
  await tap(page.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(700);
}
const topBtn = (name) => P().locator("button.text-btn:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first();
const fileItem = (re) => P().locator(".menu button:visible", { hasText: re }).first();
async function fileMenu(...path) {
  await click(P(), topBtn("Plik"));
  await sleep(400);
  for (const p of path) {
    await click(P(), fileItem(p));
    await sleep(400);
  }
}
/** A download from what `act` does, as bytes. */
async function grab(act) {
  const dl = P().waitForEvent("download", { timeout: 60000 });
  await act();
  const d = await dl;
  return readFileSync(await d.path());
}
/** A file handed to the file window `act` opens. */
async function give(act, name, bytes) {
  const fc = P().waitForEvent("filechooser", { timeout: 15000 });
  await act();
  await (await fc).setFiles({ name, mimeType: "application/octet-stream", buffer: Buffer.from(bytes) });
}
const word = (re) => P().locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
async function more(...path) {
  await click(P(), P().locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first());
  await sleep(300);
  for (const p of path) {
    await click(P(), word(new RegExp(`^\\s*${p}`)));
    await sleep(400);
  }
}
/** The box's size and place, read from the page (the default box). */
const boxOf = () => P().evaluate(() => { const b = window.sg.app.result.bodies[0]; const p = b.positions; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[i + k]); hi[k] = Math.max(hi[k], p[i + k]); } return { lo, hi }; });

await t.step(1, "Export › URDF: a ZIP with the robot and the box's mesh", async () => {
  await desk();
  const bytes = await grab(() => fileMenu(/^\s*Eksportuj/, /URDF/));
  const files = unzipSync(new Uint8Array(bytes));
  const names = Object.keys(files);
  const urdfName = names.find((n) => n.endsWith(".urdf"));
  check(urdfName && names.some((n) => /^meshes\/.+\.stl$/.test(n)), `in the ZIP: ${JSON.stringify(names)}`);
  const x = strFromU8(files[urdfName]);
  check((x.match(/<link /g) ?? []).length === 1 && /<mass value="[0-9.e-]+"\/>/.test(x) && /<robot name=/.test(x), x.slice(0, 300));
  return names.join(", ");
});

await t.step(2, "Export › VRML: the box's shape", async () => {
  await desk();
  const text = (await grab(() => fileMenu(/^\s*Eksportuj/, /^\s*VRML/))).toString("utf8");
  check(text.startsWith("#VRML V2.0 utf8") && /IndexedFaceSet/.test(text), text.slice(0, 120));
  return `${text.length} letters`;
});

await t.step(3, "Insert › Point cloud: how far a moved scan is; laid on the box: all within", async () => {
  await desk();
  const { lo, hi } = await boxOf();
  const rows = [];
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
    const x = lo[0] + ((hi[0] - lo[0]) * i) / 10, y = lo[1] + ((hi[1] - lo[1]) * j) / 10;
    rows.push(`${x + 3} ${y} ${hi[2] + 2}`, `${x + 3} ${y} ${lo[2] + 2}`);
    const z = lo[2] + ((hi[2] - lo[2]) * j) / 10;
    rows.push(`${x + 3} ${lo[1]} ${z + 2}`, `${x + 3} ${hi[1]} ${z + 2}`, `${lo[0] + 3} ${y} ${z + 2}`, `${hi[0] + 3} ${y} ${z + 2}`);
  }
  await give(() => more("Wstaw", "Chmura punktów"), "scan.xyz", rows.join("\n"));
  const win = P().locator(".cloud-win").first();
  await win.waitFor({ state: "visible", timeout: 20000 });
  const within = async () => Number((await win.locator(".inspect-row", { hasText: "W tolerancji" }).locator(".inspect-value").innerText()).replace("%", "").replace(",", "."));
  const before = await within();
  await click(P(), win.locator("button", { hasText: "Dopasuj do brył" }));
  await sleep(1500);
  const after = await within();
  await P().screenshot({ path: join(SHOTS, "files11-cloud.png") });
  check(before < 60 && after > 99, `within the tolerance: before ${before}%, after ${after}%`);
  return `within 0.5 mm: ${before}% → ${after}%`;
});

await t.step(4, "File › STL to STEP: a STEP comes, the project untouched", async () => {
  await desk();
  const steps0 = await P().evaluate(() => window.sg.state().steps);
  // A 20 mm cube as a binary STL (12 triangles).
  const v = [[0,0,0],[20,0,0],[20,20,0],[0,20,0],[0,0,20],[20,0,20],[20,20,20],[0,20,20]];
  const f = [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
  const buf = Buffer.alloc(84 + f.length * 50);
  buf.writeUInt32LE(f.length, 80);
  f.forEach((t, i) => t.forEach((k, c) => v[k].forEach((x, a) => buf.writeFloatLE(x, 84 + i * 50 + 12 + c * 12 + a * 4))));
  let bytes;
  const dl = P().waitForEvent("download", { timeout: 120000 });
  await give(() => fileMenu(/STL na STEP/), "cube.stl", buf);
  bytes = readFileSync(await (await dl).path());
  const text = bytes.toString("utf8");
  const steps1 = await P().evaluate(() => window.sg.state().steps);
  check(/^ISO-10303-21/.test(text) && /ADVANCED_FACE|FACE_SURFACE/.test(text), text.slice(0, 80));
  check(JSON.stringify(steps0) === JSON.stringify(steps1), `the project's steps changed: ${JSON.stringify([steps0, steps1])}`);
  return `${(text.match(/ADVANCED_FACE/g) ?? []).length} faces in the STEP`;
});

await t.step(5, "Box picked, File › Compare with a file: Compare opens with the other file's body", async () => {
  await desk();
  const saved = await P().evaluate(() => window.sg.save());
  const c = await P().locator("canvas#view").boundingBox();
  await clickAt(P(), c.x + c.width / 2, c.y + c.height / 2);
  await sleep(300);
  await click(P(), P().locator("button:visible", { hasText: /Cała bryła/ }).first());
  await sleep(300);
  await give(() => fileMenu(/Porównaj z plikiem/), "Other.super", saved);
  await P().waitForFunction(() => window.sg.state().tool === "compare", null, { timeout: 60000 });
  await sleep(2500);
  const bodies = await P().evaluate(() => window.sg.app.view.bodyList.length);
  check(bodies === 2, `bodies now: ${bodies}`);
  await P().screenshot({ path: join(SHOTS, "files11-compare.png") });
  return `Compare open, ${bodies} bodies`;
});

if (D) await D.browser.close();
t.finish([]);
