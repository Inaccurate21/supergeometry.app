/**
 * Faces for printing, as a hand does it, on a 40 × 20 × 10 mm box made by Create › Basic solids › Box:
 * - Create › Face to Bed, a tap on an end face (X): the box stands on that end - 40 mm tall, its bottom on Z 0;
 * - Create › Support Marks, a tap on the top face (supports here), "No supports here" chosen, a tap on a side face:
 *   both kept in the project; File › Export › 3MF: the top's triangles painted for supports, the side's against, as slicers
 *   paint them.
 * Faces are found on the screen from the body's faces and the view's camera (read only); the taps are real.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/printfaces.real.mjs
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import { open, start, suite, click, clickAt, sleep, check, idle, SHOTS, shot } from "./lib.mjs";
import { menu } from "./toolkit.mjs";

const t = suite("printfaces");
const { browser, page, errors } = await open({
  init: () => {
    delete window.showSaveFilePicker;
    delete Window.prototype.showSaveFilePicker;
  },
});
t.use(page);
await start(page);

const word = (re) => page.locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
const saved = () => page.evaluate(() => JSON.parse(window.sg.save()));
const box = () => page.evaluate(async () => (await window.sg.health())[0]?.box);
/** The middle of the body's face facing `n` (read off the body) on the screen, if it is in sight there. */
const faceAt = (n, off = [0, 0, 0]) =>
  page.evaluate(([n, off]) => {
    const b = window.sg.bodies()[0];
    const v = (p) => (Array.isArray(p) ? p : [p.x, p.y, p.z]);
    const f = window.sg.faces(b.id).find((f) => f.normal && v(f.normal).every((x, i) => Math.abs(x - n[i]) < 1e-3));
    if (!f) return null;
    // (A little off the middle, if asked: the Z axis is drawn through the middle of the top.)
    const c = v(f.center).map((x, i) => x + off[i]);
    const cm = window.sg.app.view.cam;
    const cam = cm.ortho ? cm.orthoCam : cm.persp;
    cam.updateMatrixWorld();
    const p = cam.position.clone().set(c[0], c[1], c[2]).project(cam);
    const r = document.querySelector("canvas#view").getBoundingClientRect();
    const x = r.left + ((p.x + 1) / 2) * r.width;
    const y = r.top + ((1 - p.y) / 2) * r.height;
    // (In sight: facing the camera - against the way it looks - and nothing of the page over it.)
    const d = cam.getWorldDirection(cam.position.clone());
    const facing = d.x * n[0] + d.y * n[1] + d.z * n[2] < 0;
    return facing && document.elementFromPoint(x, y)?.id === "view" ? { x, y } : null;
  }, [n, off]);
const tapFace = async (n, off) => {
  const p = await faceAt(n, off);
  check(p, `the face facing ${n} is not in sight`);
  await clickAt(page, p.x, p.y);
  await sleep(900);
};

// The box: Create › Basic solids › Box, 40 × 20 × 10.
await click(page, word(/^\s*Utwórz/));
await sleep(300);
await click(page, word(/^\s*Bryły podstawowe/));
await sleep(300);
await click(page, word(/^\s*Prostopadłościan/));
await sleep(500);
for (const [label, v] of [["Szerokość (X)", 40], ["Wysokość", 10]]) {
  const f = page.locator(".dialog:visible label.prim-row", { hasText: new RegExp(`^\\s*${label.replace(/[()]/g, "\\$&")}`) }).locator("input.prim-num").first();
  await click(page, f);
  await page.keyboard.press("Control+a");
  await page.keyboard.type(String(v));
}
await click(page, page.locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
await idle(page);
await click(page, page.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
await sleep(800);

await t.step(1, "Create › Face to Bed, a tap on an end face: the box stands on that end, 40 mm tall, on Z 0", async () => {
  const b0 = await box();
  await menu(page, "Utwórz", "Ściana na stół");
  await sleep(500);
  // (Whichever end is in sight.)
  const end = (await faceAt([1, 0, 0])) ? [1, 0, 0] : [-1, 0, 0];
  await tapFace(end);
  await idle(page);
  await sleep(800);
  const b1 = await box();
  const size = [0, 1, 2].map((k) => b1[1][k] - b1[0][k]);
  await shot(page, "printfaces-1");
  check(Math.abs(size[2] - 40) < 1e-3, `size now ${size.map((x) => x.toFixed(2))} (was ${JSON.stringify(b0)})`);
  check(Math.abs(b1[0][2]) < 1e-3, `bottom at Z ${b1[0][2]}`);
  return `the ${end[0] > 0 ? "+X" : "−X"} end down: ${size.map((x) => x.toFixed(1)).join(" × ")} mm, bottom at Z ${b1[0][2].toFixed(3)}`;
});

await t.step(2, "Create › Support Marks: top tapped (supports here), 'No supports here' chosen, a side tapped - both kept; File › Export › 3MF paints them", async () => {
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await sleep(400);
  // (The box stands tall now: the view fitted to it again.)
  await click(page, page.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(800);
  await menu(page, "Utwórz", "Znaczniki podpór");
  await sleep(700);
  await click(page, page.locator("canvas#view"), { position: { x: 5, y: 5 } }).catch(() => {});
  await tapFace([0, 0, 1], [3, 2, 0]);
  // (The way a tap marks: chosen from the tool's words on the line.)
  await click(page, word(/Podpory tu|Stuknięcie ściany/));
  await sleep(400);
  const opt = page.locator(".sn-sheet button:visible, .menu button:visible, .sn-word:visible, .sn-choice-list button:visible", { hasText: /^\s*Bez podpór tu\s*$/ }).first();
  await click(page, opt);
  await sleep(500);
  const side = (await faceAt([0, 1, 0])) ? [0, 1, 0] : (await faceAt([0, -1, 0])) ? [0, -1, 0] : (await faceAt([1, 0, 0])) ? [1, 0, 0] : [-1, 0, 0];
  await tapFace(side);
  await shot(page, "printfaces-2");
  const doc = await saved();
  const marks = (doc.supportMarks ?? []).map((m) => `${m.mark}:${m.face.normal.map((x) => Math.round(x)).join(",")}`);
  check(marks.length === 2 && marks.includes("enforce:0,0,1") && marks.includes(`block:${side.join(",")}`), `marks: ${JSON.stringify(marks)}`);
  await page.keyboard.press("Escape");
  await sleep(500);
  // File › Export › 3MF.
  await click(page, page.locator("button.text-btn", { hasText: "Plik" }).first());
  await sleep(300);
  await click(page, "#m-export");
  await sleep(300);
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), click(page, "#m-3mf")]);
  const path = join(SHOTS, "_printfaces.3mf");
  await dl.saveAs(path);
  const model = strFromU8(unzipSync(new Uint8Array(readFileSync(path)))["3D/3dmodel.model"]);
  const verts = [...model.matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"/g)].map((m) => [+m[1], +m[2], +m[3]]);
  const tris = [...model.matchAll(/<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"([^>]*)>/g)].map((m) => ({ v: [+m[1], +m[2], +m[3]].map((i) => verts[i]), paint: /custom_supports="(\d)"/.exec(m[4])?.[1] ?? "" }));
  const top = Math.max(...verts.map((p) => p[2]));
  const on = tris.filter((x) => x.paint === "4");
  const off = tris.filter((x) => x.paint === "8");
  const k = side.findIndex((x) => x !== 0);
  const edge = side[k] > 0 ? Math.max(...verts.map((p) => p[k])) : Math.min(...verts.map((p) => p[k]));
  check(on.length >= 2 && on.every((x) => x.v.every((p) => Math.abs(p[2] - top) < 1e-3)), `supports-here triangles: ${on.length}, all on the top: ${on.every((x) => x.v.every((p) => Math.abs(p[2] - top) < 1e-3))}`);
  check(off.length >= 2 && off.every((x) => x.v.every((p) => Math.abs(p[k] - edge) < 1e-3)), `no-supports triangles: ${off.length}`);
  check(/xmlns:slic3rpe=/.test(model), "the painting's namespace");
  return `${marks.join(", ")}; 3MF: ${on.length} triangles painted for supports (the top), ${off.length} against (the side), of ${tris.length}`;
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
