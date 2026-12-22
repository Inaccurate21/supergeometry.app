/**
 * Insert Pocket (L53) and Fill Recess (L55), as a hand does it, on a 40 × 40 × 20 mm block made by Create › Basic
 * solids › Box:
 * - Create › Insert Pocket, a tap on the top, Magnet chosen (6 × 3): a round pocket π (3 + room)² · 3 cut;
 * - again, a tap elsewhere on the top, Hex nut, its screw hole 3.4 typed: the hexagon × 2.4 and the hole down to the
 *   bottom cut;
 * - Modify › Fill Recess, a tap on the magnet pocket's far wall: the pocket filled, the block as it was less the nut's.
 * Faces and points are found on the screen from the view (read only); taps and typing are real.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/pocket.real.mjs
 */
import { open, start, suite, click, sleep, check, idle, shot } from "./lib.mjs";
import { menu, typeValue } from "./toolkit.mjs";

const t = suite("pocket");
const { browser, page, errors } = await open();
t.use(page);
await start(page);

const health = () => page.evaluate(async () => await window.sg.health());
const features = () => page.evaluate(() => window.sg.app.store.doc.features);
const tool = () => page.evaluate(() => window.sg.app.tool?.id);
/** A point of the model on the screen (and whether the page has nothing over it there). */
const screenOf = (p) =>
  page.evaluate((p) => {
    const v = window.sg.app.view;
    const cam = v.cam.camera;
    cam.updateMatrixWorld();
    const q = cam.position.clone().set(p[0], p[1], p[2]).project(cam);
    const r = v.canvas.getBoundingClientRect();
    const x = Math.round(r.left + ((q.x + 1) / 2) * r.width);
    const y = Math.round(r.top + ((1 - q.y) / 2) * r.height);
    return { x, y, free: document.elementFromPoint(x, y)?.id === "view" };
  }, p);
const field = async (label, v) => {
  const f = page.locator(".dialog:visible label.prim-row", { hasText: new RegExp(`^\\s*${label.replace(/[()]/g, "\\$&")}`) }).locator("input.prim-num").first();
  await click(page, f);
  await page.keyboard.press("Control+a");
  await page.keyboard.type(String(v));
};
const settle = async () => {
  await page.evaluate(() => window.sg.idle(30000));
  await sleep(700);
};
const toSelect = async () => {
  for (let i = 0; i < 3 && (await tool()) !== "select"; i++) {
    await page.keyboard.press("Escape");
    await sleep(300);
  }
};
const choose = async (now, to) => {
  await click(page, page.locator("button.sn-choice:visible", { hasText: now }).first());
  await sleep(400);
  await click(page, page.locator(".sn-sheet button:visible, .menu button:visible, .sn-choice-list button:visible, .sn-word:visible", { hasText: to }).first());
  await settle();
};
const tapTop = async (x, y) => {
  const s = await screenOf([x, y, 20]);
  check(s.free, `the top at (${x}, ${y}) is not in sight`);
  await page.mouse.click(s.x, s.y);
  await sleep(900);
};

await menu(page, "Utwórz", "Bryły podstawowe", "Prostopadłościan");
await sleep(400);
await field("Szerokość (X)", 40);
await field("Głębokość (Y)", 40).catch(() => {});
await field("Wysokość", 20);
await click(page, page.locator(".dialog:visible button", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
await idle(page);
await click(page, page.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
await sleep(800);
const V0 = (await health())[0].volume;

let magnet;
await t.step(1, "Create › Insert Pocket, the top tapped, Magnet chosen: a round pocket π (3 + room)² · 3", async () => {
  await menu(page, "Utwórz", "Kieszeń na wkładkę");
  await sleep(500);
  await tapTop(-10, 6);
  check((await tool()) === "pocket", `the tool open: ${await tool()}`);
  await choose(/Nakrętka sześciokątna/, /^\s*Magnes\s*$/);
  const n0 = (await features()).length;
  await page.keyboard.press("Enter");
  await settle();
  if ((await features()).length === n0) await click(page, page.locator("button:visible", { hasText: /^\s*(OK|Gotowe)\s*$/ }).first()).catch(() => {});
  await settle();
  await toSelect();
  magnet = (await features()).at(-1);
  const gone = V0 - (await health())[0].volume;
  const want = Math.PI * (3 + magnet.clearance) ** 2 * 3;
  await shot(page, "pocket-1");
  check(magnet.type === "pocket" && magnet.kind === "round" && magnet.size === "6×3" && magnet.width === 6 && magnet.depth === 3, `step ${JSON.stringify(magnet)}`);
  check(Math.abs(gone - want) < want * 1e-4, `${gone.toFixed(4)} gone, want ${want.toFixed(4)}`);
  return `magnet 6×3 at (${magnet.at.map((x) => +x.toFixed(2)).join(", ")}), room ${magnet.clearance}: ${gone.toFixed(3)} mm³`;
});

let nut;
await t.step(2, "again, elsewhere: Hex nut, screw hole 3.4 typed: the hexagon × 2.4 and the hole to the bottom", async () => {
  const v1 = (await health())[0].volume;
  await menu(page, "Utwórz", "Kieszeń na wkładkę");
  await sleep(500);
  await tapTop(10, -6);
  check((await tool()) === "pocket", "the tool open");
  await choose(/Magnes/, /^\s*Nakrętka sześciokątna\s*$/);
  const n0 = (await features()).length;
  await typeValue(page, 3.4, "Otwór na śrubę");
  if ((await features()).length === n0) await page.keyboard.press("Enter");
  await settle();
  await toSelect();
  nut = (await features()).at(-1);
  const W = nut.width + 2 * nut.clearance;
  const want = (Math.sqrt(3) / 2) * W * W * nut.depth + Math.PI * 1.7 * 1.7 * (20 - nut.depth);
  const gone = v1 - (await health())[0].volume;
  await shot(page, "pocket-2");
  check(nut.type === "pocket" && nut.kind === "hex" && nut.size === "M3" && nut.hole === 3.4, `step ${JSON.stringify(nut)}`);
  check(Math.abs(gone - want) < 1e-3, `${gone.toFixed(4)} gone, want ${want.toFixed(4)}`);
  return `M3 nut, hole 3.4: ${gone.toFixed(3)} mm³`;
});

await t.step(3, "Modify › Fill Recess, the magnet pocket's far wall tapped: filled - the block less the nut's pocket only", async () => {
  const v2 = (await health())[0].volume;
  await menu(page, "Modyfikuj", "Wypełnij wnękę");
  await sleep(500);
  // The wall away from the eye (it faces the camera): along the way the camera looks, flat, from the pocket's axis.
  const way = await page.evaluate(() => {
    const cam = window.sg.app.view.cam.camera;
    const d = cam.getWorldDirection(cam.position.clone());
    const l = Math.hypot(d.x, d.y);
    return [d.x / l, d.y / l];
  });
  const R = 3 + magnet.clearance;
  const wall = [magnet.at[0] + way[0] * R * 0.97, magnet.at[1] + way[1] * R * 0.97, 18.5];
  const s = await screenOf(wall);
  check(s.free, "the wall is not in sight");
  await page.mouse.click(s.x, s.y);
  await sleep(900);
  check((await tool()) === "fillCavity", `the tool open: ${await tool()}`);
  const n0 = (await features()).length;
  await page.keyboard.press("Enter");
  await settle();
  await toSelect();
  const f = (await features()).at(-1);
  const v3 = (await health())[0].volume;
  const want = Math.PI * (3 + magnet.clearance) ** 2 * 3;
  await shot(page, "pocket-3");
  check((await features()).length === n0 + 1 && f.type === "fillCavity", `step ${JSON.stringify(f)}`);
  check(Math.abs(v3 - v2 - want) < want * 1e-4, `${(v3 - v2).toFixed(4)} filled, want ${want.toFixed(4)}`);
  return `filled ${(v3 - v2).toFixed(3)} mm³ - the magnet's pocket`;
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
