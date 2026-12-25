/**
 * Etap 14 (files 2) as a hand does it, each item on a fresh page with a box from Create › Basic solids:
 * 1. File › Export › SDF (robot) and MJCF (robot): ZIPs with the model file and the box's mesh; FBX: a binary FBX;
 * 2. File › Sign and save…: a name typed, a signed .super comes; File › Check a signature… with it: "Signature OK";
 *    the same file with one number changed: "does NOT match";
 * 3. File › Import file… a KiCad board (tests/fixtures/plytka14.kicad_pcb): the board 45 × 30 × 1.2 mm with its
 *    holes, and the parts as blocks over and under it;
 * 4. More › Insert › Point cloud: an .e57 scan of the box (written by io/e57.ts's writer, in metres): read in mm,
 *    laid on the box: all within;
 * 6. A KiCad board with an oval drill: its hole is a slot, not a round hole.
 * 7. A KiCad board whose two parts name a 3D model (tests/fixtures/pcb23, written for this test): Modele 3D
 *    elementów… with the model's .wrl picked - the blocks give way to the model, on top turned with its footprint
 *    and moved by its offset, underneath turned over below the board; Warstwy Gerber… with the copper and the
 *    silkscreen of the top: painted on the board's top (the track gold, bare board green).
 * 5. File › Import file… a .3dm made with rhino3dm (a layer in orange, a block put in twice): three bodies, the
 *    layer's colour.
 * The app is read from the page (read only); taps and typing are real. Nothing leaves the machine.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/files14.real.mjs
 */
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";
import { unzipSync, strFromU8 } from "fflate";
import { readFileSync } from "node:fs";
import { tsImport } from "tsx/esm/api";
import rhino3dm from "rhino3dm";
import { join } from "node:path";

const t = suite("files14");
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
  await watchToasts();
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

// (Every message the app shows, kept as it comes - read only - so a short one is not missed.)
const watchToasts = () => P().evaluate(() => {
  window.__said = [];
  const el = document.getElementById("toast");
  new MutationObserver(() => el.textContent && window.__said.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true });
});
// (SG_ONLY=7 runs only those steps.)
const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const step = (n, name, fn) => (ONLY.length && !ONLY.includes(n) ? null : t.step(n, name, fn));
const toasts = () => P().evaluate(() => window.__said.join(" | "));
const waitToast = (re) => P().waitForFunction((s) => window.__said.some((x) => new RegExp(s).test(x)), re.source, { timeout: 30000 });
const bodies = () => P().evaluate(() => window.sg.app.result.bodies.map((b) => { const p = b.positions; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[i + k]); hi[k] = Math.max(hi[k], p[i + k]); } return { id: b.id, size: hi.map((v, k) => +(v - lo[k]).toFixed(2)), lo, hi, colour: window.sg.app.store.doc.colors?.[b.id] }; }));

await step(1, "Export › SDF, MJCF, FBX", async () => {
  await desk();
  const sdfZip = unzipSync(new Uint8Array(await grab(() => fileMenu(/^\s*Eksportuj/, /^\s*SDF/))));
  const sdfName = Object.keys(sdfZip).find((n) => n.endsWith(".sdf"));
  const sdf = strFromU8(sdfZip[sdfName]);
  check(sdfName && /<sdf version="1.7">/.test(sdf) && (sdf.match(/<link /g) ?? []).length === 1 && Object.keys(sdfZip).some((n) => /^meshes\/.+\.stl$/.test(n)), `SDF: ${JSON.stringify(Object.keys(sdfZip))} ${sdf.slice(0, 200)}`);
  const mjZip = unzipSync(new Uint8Array(await grab(() => fileMenu(/^\s*Eksportuj/, /^\s*MJCF/))));
  const mjName = Object.keys(mjZip).find((n) => n.endsWith(".xml"));
  const mj = strFromU8(mjZip[mjName]);
  check(mjName && /<mujoco model=/.test(mj) && /<freejoint\/>/.test(mj) && /<geom type="mesh"/.test(mj), `MJCF: ${mj.slice(0, 300)}`);
  const fbx = await grab(() => fileMenu(/^\s*Eksportuj/, /^\s*FBX/));
  check(fbx.subarray(0, 18).toString("latin1") === "Kaydara FBX Binary" && fbx.readUInt32LE(23) === 7400 && fbx.includes(Buffer.from("PolygonVertexIndex")), `FBX ${fbx.length} bytes`);
  // (Etap 23: its normals in it, by triangle corner.)
  check(fbx.includes(Buffer.from("LayerElementNormal")) && fbx.includes(Buffer.from("ByPolygonVertex")), "FBX without normals");
  return `SDF ${sdf.length} letters, MJCF ${mj.length}, FBX ${fbx.length} bytes`;
});

await step(2, "Sign and save; Check a signature: OK, then a changed copy: does NOT match", async () => {
  await desk();
  const dl = P().waitForEvent("download", { timeout: 60000 });
  dl.catch(() => {});
  await fileMenu(/Podpisz i zapisz/);
  const field = P().locator(".dialog .dialog-field:visible").first();
  await field.waitFor({ state: "visible" });
  await click(P(), field);
  await P().keyboard.press("Control+A");
  await P().keyboard.type("Anna Kowalska");
  await click(P(), P().locator(".dialog .panel-buttons button:visible", { hasText: /^\s*OK/ }).first());
  const signed = readFileSync(await (await dl).path(), "utf8");
  const sig = JSON.parse(signed).signature;
  check(sig && sig.by === "Anna Kowalska" && sig.key?.kty === "EC" && sig.sig.length > 40, JSON.stringify(sig).slice(0, 200));
  await give(() => fileMenu(/Sprawdź podpis/), "Podpisany.super", signed);
  await waitToast(/Podpis poprawny/);
  const ok = await toasts();
  check(/Podpis poprawny: podpisał\(a\) Anna Kowalska/.test(ok), ok);
  const doc = JSON.parse(signed);
  doc.name = doc.name + " x";
  await give(() => fileMenu(/Sprawdź podpis/), "Zmieniony.super", JSON.stringify(doc));
  await waitToast(/NIE zgadza/);
  const bad = await toasts();
  check(/plik zmieniono po podpisaniu/.test(bad), bad);
  return "signed by Anna Kowalska; changed copy caught";
});

await step(3, "Import a KiCad board: 45 × 30 × 1.2 with holes, parts as blocks", async () => {
  await desk();
  const before = (await bodies()).length;
  await give(() => fileMenu(/^\s*Importuj plik/), "plytka14.kicad_pcb", readFileSync(new URL("../fixtures/plytka14.kicad_pcb", import.meta.url)));
  await P().waitForFunction((n) => window.sg.app.result?.bodies.length >= n + 3, before, { timeout: 60000 });
  await idle(P());
  const all = await bodies();
  const board = all.find((b) => Math.abs(b.size[0] - 45) < 0.01 && Math.abs(b.size[1] - 30) < 0.01);
  check(board && Math.abs(board.size[2] - 1.2) < 1e-6, JSON.stringify(all.map((b) => b.size)));
  const vol = await P().evaluate((id) => window.sg.app.result.bodies.find((b) => b.id === id).volume ?? null, board.id);
  const parts = all.filter((b) => b !== board && Math.abs(b.size[2] - 2) < 0.01);
  check(parts.length === 3 && parts.some((p) => p.hi[2] <= 0.01) && parts.some((p) => p.lo[2] >= 1.19), JSON.stringify(parts.map((p) => [p.size, p.lo[2]])));
  // (Etap 23: the board asks for its Gerber layers after it is in - not wanted here: Gotowe.)
  const done = P().locator(".dialog:visible button", { hasText: /^\s*Gotowe\s*$/ }).first();
  if (await done.count()) await click(P(), done);
  await sleep(300);
  await click(P(), P().locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(800);
  await P().screenshot({ path: join(SHOTS, "files14-kicad.png") });
  const said = await toasts();
  check(/Płytka grubości 1\.2 mm, otworów: 4, elementów jako bloki: 3/.test(said), said);
  return `board ${board.size.join(" × ")}${vol ? `, ${vol.toFixed(0)} mm³` : ""}; ${parts.length} parts`;
});

await step(4, "Point cloud from an .e57 scan of the box: in mm; laid on the box: all within", async () => {
  await desk();
  const { writeE57 } = await tsImport("../../src/io/e57.ts", import.meta.url);
  const { lo, hi } = await boxOf();
  const pts = [];
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
    const x = lo[0] + ((hi[0] - lo[0]) * i) / 10, y = lo[1] + ((hi[1] - lo[1]) * j) / 10, z = lo[2] + ((hi[2] - lo[2]) * j) / 10;
    pts.push([x + 3, y, hi[2] + 2], [x + 3, y, lo[2] + 2], [x + 3, lo[1], z + 2], [x + 3, hi[1], z + 2], [lo[0] + 3, y, z + 2], [hi[0] + 3, y, z + 2]);
  }
  // (Etap 23: with a photo of the scanner's in it, shown in the window and saved by a tap.)
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  const file = writeE57(pts.map((p) => p.map((v) => v / 1000)), { bits: 24, scale: 1e-6, images: [{ name: "Zdjęcie skanera", png: new Uint8Array(png), width: 1, height: 1 }] });
  await give(() => more("Wstaw", "Chmura punktów"), "skan.e57", file);
  const win = P().locator(".cloud-win").first();
  await win.waitFor({ state: "visible", timeout: 20000 });
  const within = async () => Number((await win.locator(".inspect-row", { hasText: "W tolerancji" }).locator(".inspect-value").innerText()).replace("%", "").replace(",", "."));
  const count = await win.innerText();
  const before = await within();
  await click(P(), win.locator("button", { hasText: "Dopasuj do brył" }));
  await sleep(1500);
  const after = await within();
  await P().screenshot({ path: join(SHOTS, "files14-e57.png") });
  check(before < 60 && after > 99, `within the tolerance: before ${before}%, after ${after}% (${count.replace(/\s+/g, " ").slice(0, 120)})`);
  const pic = P().locator(".cloud-image:visible", { hasText: "Zdjęcie skanera" }).first();
  check(await pic.count(), "no scanner image in the window");
  const loaded = await pic.locator("img").evaluate((im) => im.complete && im.naturalWidth === 1);
  check(loaded, "the scanner image did not load");
  const saved = await grab(() => click(P(), pic));
  check(saved.equals(png), `saved ${saved.length} bytes, not the picture`);
  return `${pts.length} points from .e57; within: ${before}% → ${after}%; its photo shown and saved (${saved.length} bytes)`;
});

await step(5, "Import a .3dm: the layer's colour, the block put in twice", async () => {
  await desk();
  const rhino = await rhino3dm();
  const doc = new rhino.File3dm();
  const first = new rhino.Layer();
  first.name = "Domyślna";
  doc.layers.add(first);
  const layer = new rhino.Layer();
  layer.name = "Obudowa";
  layer.color = { r: 255, g: 128, b: 0, a: 255 };
  doc.layers.add(layer);
  const box = (x, s) => {
    const m = new rhino.Mesh();
    for (const p of [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]) m.vertices.add(p[0] * s + x, p[1] * s, p[2] * s);
    for (const f of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) m.faces.addFace(f[0], f[1], f[2], f[3]);
    return m;
  };
  const attrs = new rhino.ObjectAttributes();
  attrs.layerIndex = 1;
  doc.objects.addMesh(box(100, 30), attrs);
  const idef = doc.instanceDefinitions.add("Śruba", "", { X: 0, Y: 0, Z: 0 }, [box(0, 8)], [new rhino.ObjectAttributes()]);
  doc.objects.addInstanceObject(idef, rhino.Transform.translation(0, 100, 0));
  doc.objects.addInstanceObject(idef, rhino.Transform.translation(40, 100, 0));
  const before = (await bodies()).length;
  await give(() => fileMenu(/^\s*Importuj plik/), "Obudowa.3dm", doc.toByteArray(null));
  await P().waitForFunction((n) => window.sg.app.result?.bodies.length >= n + 3, before, { timeout: 60000 });
  await idle(P());
  const all = (await bodies()).slice(before);
  const big = all.find((b) => Math.abs(b.size[0] - 30) < 0.01);
  const small = all.filter((b) => Math.abs(b.size[0] - 8) < 0.01);
  await click(P(), P().locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(800);
  await P().screenshot({ path: join(SHOTS, "files14-3dm.png") });
  check(big && big.colour === "#ff8000" && small.length === 2 && small.some((b) => Math.abs(b.lo[0] - 40) < 0.01 && Math.abs(b.lo[1] - 100) < 0.01), JSON.stringify(all.map((b) => [b.size, b.lo, b.colour])));
  const said = await toasts();
  check(/warstw: 2, trójkątów: 36/.test(said) && /wstawień bloków: 2/.test(said), said);
  return `3 bodies: ${all.map((b) => b.size.join("×")).join(", ")}; colour ${big.colour}`;
});

await step(6, "Import a KiCad board with an oval drill: the hole is a slot (Etap 23)", async () => {
  await desk();
  const before = (await bodies()).length;
  const pcb = `(kicad_pcb (version 20221018) (general (thickness 1.6))
    (gr_rect (start 0 0) (end 40 20) (layer "Edge.Cuts"))
    (footprint "A" (layer "F.Cu") (at 10 10) (pad "1" thru_hole oval (at 0 0) (size 2 4) (drill oval 1 3) (layers "*.Cu"))))`;
  await give(() => fileMenu(/^\s*Importuj plik/), "owal.kicad_pcb", Buffer.from(pcb));
  await P().waitForFunction((n) => window.sg.app.result?.bodies.length >= n + 1, before, { timeout: 60000 });
  await idle(P());
  const all = await bodies();
  const board = all.find((b) => Math.abs(b.size[0] - 40) < 0.01 && Math.abs(b.size[1] - 20) < 0.01);
  check(board, JSON.stringify(all.map((b) => b.size)));
  // (Its volume read off its mesh as shown.)
  const vol = await P().evaluate((id) => {
    const b = window.sg.app.view.body(id);
    const p = b.positions, ix = b.indices;
    let v = 0;
    for (let i = 0; i < ix.length; i += 3) {
      const [a, c, d] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3];
      v += p[a] * (p[c + 1] * p[d + 2] - p[c + 2] * p[d + 1]) - p[a + 1] * (p[c] * p[d + 2] - p[c + 2] * p[d]) + p[a + 2] * (p[c] * p[d + 1] - p[c + 1] * p[d]);
    }
    return Math.abs(v / 6);
  }, board.id);
  const want = (40 * 20 - (Math.PI * 0.25 + 2)) * 1.6;
  check(vol !== null && Math.abs(vol - want) < 0.05, `volume ${vol}, a slot hole gives ${want} (a round one ${(800 - Math.PI * 0.25) * 1.6})`);
  const said = await P().evaluate(() => document.querySelector("#toast")?.innerText ?? "");
  check(!/owal|okrąg/i.test(said), `said: ${said}`);
  return `board 40 × 20 × 1.6, volume ${Math.round(vol * 100) / 100} mm³ (with a slot 1 × 3); „${said.trim()}”`;
});

await step(7, "KiCad board: 3D models of the parts from a .wrl; Gerber copper and silkscreen on its top (Etap 23)", async () => {
  await desk();
  const fx = (n) => readFileSync(new URL(`../fixtures/pcb23/${n}`, import.meta.url));
  const before = (await bodies()).length;
  await give(() => fileMenu(/^\s*Importuj plik/), "plytka23.kicad_pcb", fx("plytka23.kicad_pcb"));
  await P().waitForFunction((n) => window.sg.app.result?.bodies.length >= n + 3, before, { timeout: 60000 });
  await idle(P());
  const modelsBtn = P().locator("button:visible", { hasText: /Modele 3D elementów \(2\)/ }).first();
  await modelsBtn.waitFor({ timeout: 10000 });
  const en0 = await P().evaluate(() => [...document.querySelectorAll(".dialog, .ask, #ctx-menu")].filter((e) => e.getClientRects().length).map((e) => e.innerText).join(" "));
  let fc = P().waitForEvent("filechooser", { timeout: 15000 });
  await click(P(), modelsBtn);
  await (await fc).setFiles([{ name: "Kostka.wrl", mimeType: "model/vrml", buffer: fx("Kostka.wrl") }]);
  await waitToast(/Modele 3D wstawione na elementach: 2/);
  await sleep(800);
  await idle(P());
  const all = await bodies();
  const board = all.find((b) => Math.abs(b.size[0] - 40) < 0.01 && Math.abs(b.size[1] - 20) < 0.01);
  const u1 = all.find((b) => Math.abs(b.lo[2] - 1.6) < 0.01 && Math.abs(b.hi[2] - 2.6) < 0.01);
  const u2 = all.find((b) => Math.abs(b.lo[2] + 1) < 0.01 && Math.abs(b.hi[2]) < 0.01);
  check(board && all.length === before + 3, `bodies ${JSON.stringify(all.map((b) => [b.size, b.lo.map((v) => +v.toFixed(2))]))}`);
  const mid = (b) => [0, 1].map((k) => +((b.lo[k] + b.hi[k]) / 2).toFixed(3));
  // U1: 4 × 2 turned a quarter (2 along X, 4 along Y), at (110, -110) moved 1 along its turned X (+Y here).
  check(u1 && Math.abs(u1.size[0] - 2) < 0.01 && Math.abs(u1.size[1] - 4) < 0.01 && Math.abs(mid(u1)[0] - 110) < 0.01 && Math.abs(mid(u1)[1] + 109) < 0.01, `U1 ${JSON.stringify(u1)}`);
  check(u2 && Math.abs(u2.size[0] - 4) < 0.01 && Math.abs(u2.size[1] - 2) < 0.01 && Math.abs(mid(u2)[0] - 130) < 0.01 && Math.abs(mid(u2)[1] + 110) < 0.01, `U2 ${JSON.stringify(u2)}`);
  // Then the Gerber files: copper and silkscreen of the top.
  const gbtn = P().locator("button:visible", { hasText: /Warstwy Gerber/ }).first();
  await gbtn.waitFor({ timeout: 10000 });
  fc = P().waitForEvent("filechooser", { timeout: 15000 });
  await click(P(), gbtn);
  await (await fc).setFiles([{ name: "plytka23-F_Cu.gbr", mimeType: "application/octet-stream", buffer: fx("plytka23-F_Cu.gbr") }, { name: "plytka23-F_Silkscreen.gbr", mimeType: "application/octet-stream", buffer: fx("plytka23-F_Silkscreen.gbr") }]);
  await waitToast(/Warstwy Gerber nałożone na płytkę: 2/);
  await sleep(500);
  const looks = await P().evaluate(() => JSON.parse(JSON.stringify(window.sg.app.store.doc.faceLooks ?? [])));
  const top = looks.find((l) => l.face.body === board.id && l.face.normal[2] > 0.999 && l.decal);
  check(top && Math.abs(top.decal.width - 40) < 1e-6 && Math.abs(top.decal.height - 20) < 1e-6 && Math.abs(top.face.center[2] - 1.6) < 1e-6, `looks ${JSON.stringify(looks.map((l) => [l.face.body, l.face.normal, l.decal && [l.decal.width, l.decal.height, l.decal.offset, l.decal.angle]]))}`);
  // The image itself: gold on the track (115, -105), green on bare board (120, -112), white on the silkscreen line (120, -118).
  const px = await P().evaluate(async (src) => {
    const im = new Image();
    im.src = src;
    await im.decode();
    const c = document.createElement("canvas");
    c.width = im.width;
    c.height = im.height;
    const g = c.getContext("2d");
    g.drawImage(im, 0, 0);
    const k = im.width / 40;
    const at = (x, y) => [...g.getImageData(Math.round((x - 100) * k), Math.round((-100 - y) * k), 1, 1).data];
    return { size: [im.width, im.height], track: at(115, -105), bare: at(120, -112), silk: at(120, -118) };
  }, top.decal.src);
  const gold = ([r, g, b]) => r > 170 && g > 130 && b < 120;
  const green = ([r, g, b]) => g > r + 30 && g > b + 20;
  const white = ([r, g, b]) => r > 220 && g > 220 && b > 220;
  check(gold(px.track) && green(px.bare) && white(px.silk), `pixels ${JSON.stringify(px)}`);
  // Shown on the board: the face's look drawn over it (the decal's mesh in the scene).
  const shown = await P().evaluate(() => {
    let n = 0;
    window.sg.app.view.scene.traverse((o) => o.material?.map && o.visible && n++);
    return n;
  });
  check(shown > 0, "no decal drawn in the view");
  await click(P(), P().locator("button.right-btn:visible", { hasText: "Dopasuj" }).first()).catch(() => {});
  await sleep(800);
  await P().screenshot({ path: join(SHOTS, "files14-pcb23.png") });
  const said = await toasts();
  check(!/\b(the|and|models?|layers?|board|parts?)\b/i.test(en0), `English in the window: ${en0}`);
  return `U1 ${u1.size.join("×")} at (${mid(u1)}), U2 ${u2.size.join("×")} at (${mid(u2)}) below; decal ${px.size.join("×")} px: track ${px.track}, bare ${px.bare}, silk ${px.silk}; „${said.split(" | ").slice(-2).join(" | ")}”`;
});

await step(8, "A large point cloud (.xyz, 300 000 points, all round the box): 200 000 shown at first, All shows every one, laid on the box it stays laid (Etap 23)", async () => {
  await desk();
  const { lo, hi } = await boxOf();
  // Points all over the box's faces, moved 3 mm along X and 2 mm up: 300 000 of them in a plain text file.
  const n = 300000;
  const lines = [];
  const at = (x, y, z) => lines.push(`${(x + 3).toFixed(3)} ${y.toFixed(3)} ${(z + 2).toFixed(3)}`);
  for (let i = 0; lines.length < n; i++) {
    const u = (i % 250) / 249, v = Math.floor(i / 250) % 200 / 199, face = Math.floor(i / 50000) % 6;
    const x = lo[0] + (hi[0] - lo[0]) * u, y = lo[1] + (hi[1] - lo[1]) * v, z = lo[2] + (hi[2] - lo[2]) * v, y2 = lo[1] + (hi[1] - lo[1]) * u;
    if (face === 0) at(x, y, hi[2]);
    else if (face === 1) at(x, y, lo[2]);
    else if (face === 2) at(x, lo[1], z);
    else if (face === 3) at(x, hi[1], z);
    else if (face === 4) at(lo[0], y2, z);
    else at(hi[0], y2, z);
  }
  await give(() => more("Wstaw", "Chmura punktów"), "duzy.xyz", Buffer.from(lines.join("\n")));
  const win = P().locator(".cloud-win").first();
  await win.waitFor({ state: "visible", timeout: 30000 });
  const points = async () => Number((await win.locator(".inspect-row", { hasText: /^\s*Punkty\s*\d/ }).first().locator(".inspect-value").innerText()).replace(/\D/g, ""));
  const within = async () => Number((await win.locator(".inspect-row", { hasText: "W tolerancji" }).locator(".inspect-value").innerText()).replace("%", "").replace(",", "."));
  const first = await points();
  const opts = await win.locator(".cloud-count-opt").allInnerTexts();
  await click(P(), win.locator("button", { hasText: "Dopasuj do brył" }));
  await sleep(2500);
  const laid = await within();
  await click(P(), win.locator(".cloud-count-opt", { hasText: /Wszystkie/ }));
  await sleep(3000);
  const all = await points();
  const stillLaid = await within();
  const drawn = await P().evaluate(() => window.sg.app.view.overlay.children.filter((o) => o.isPoints).map((o) => o.geometry.getAttribute("position").count));
  await P().screenshot({ path: join(SHOTS, "files14-bigcloud.png") });
  check(first === 200000 && all === n && drawn.includes(n), `points shown ${first} → ${all}; drawn ${JSON.stringify(drawn)}; choices ${JSON.stringify(opts)}`);
  check(laid > 99 && stillLaid > 99, `within the tolerance: laid ${laid}%, all shown ${stillLaid}%`);
  return `${first} → ${all} points; within ${laid}% → ${stillLaid}%; choices ${opts.join(" / ")}`;
});

if (D) await D.browser.close();
// (The update check asks for latest.json and is turned away like everything else; nothing else may be asked for.)
check(!blocked.some((u) => !/\/updates\/latest\.json/.test(u)), `asked the internet: ${JSON.stringify(blocked)}`);
// (Closed and left, as the other tests: 7 and 8, put after the end once, kept the browser open and the run waiting.)
const failed = t.finish([]);
process.exit(failed ? 1 : 0);
