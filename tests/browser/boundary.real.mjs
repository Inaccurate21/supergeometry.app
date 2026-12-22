/**
 * Rib Grid (L45) and Boundary Fill (L42), as a hand does it:
 * - a 40 × 40 × 20 mm box (Create › Basic solids › Box), Modify › Shell with its top tapped, 2 typed: an open box;
 * - Create › Rib Grid, its floor tapped, spacing 10 typed: 3 ribs each way across the 36 mm floor, wall to wall (what is
 *   added: the ribs less the crossings counted twice, by the step's own thickness and height);
 * - its rim tapped, Create › Basic solids › Box 40 × 40 × 2 on it: a lid, a body of its own;
 * - Create › Boundary Fill, the box and the lid tapped: a new body, the space inside - 36 × 36 × 18 less the ribs.
 * Faces and points are found on the screen from the view (read only); taps and typing are real.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/boundary.real.mjs
 */
import { open, start, suite, click, sleep, check, idle, shot } from "./lib.mjs";
import { menu, typeValue } from "./toolkit.mjs";

const t = suite("boundary");
const { browser, page, errors } = await open();
t.use(page);
await start(page);

const health = () => page.evaluate(async () => await window.sg.health());
const features = () => page.evaluate(() => window.sg.app.store.doc.features);
const tool = () => page.evaluate(() => window.sg.app.tool?.id);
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
const tap = async (p, what) => {
  const s = await screenOf(p);
  check(s.free, `${what} is not in sight`);
  await page.mouse.click(s.x, s.y);
  await sleep(900);
};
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
const finish = async (n0) => {
  if ((await features()).length === n0) await page.keyboard.press("Enter");
  await settle();
  await toSelect();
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

let added = 0;
await t.step(1, "Modify › Shell (top, 2), then Create › Rib Grid on the floor, spacing 10: 3 ribs each way, wall to wall", async () => {
  await menu(page, "Modyfikuj", "Skorupa");
  await sleep(500);
  await tap([6, 4, 20], "the top");
  let n0 = (await features()).length;
  await typeValue(page, 2, "Grubość");
  await finish(n0);
  const shell = (await features()).at(-1);
  check(shell.type === "shell" && shell.thickness === 2, `shell ${JSON.stringify(shell)}`);
  const v0 = (await health())[0].volume;
  await menu(page, "Utwórz", "Żebra siatką");
  await sleep(500);
  // (The floor, at the far side inside - in sight over the near wall.)
  const way = await page.evaluate(() => {
    const cam = window.sg.app.view.cam.camera;
    const d = cam.getWorldDirection(cam.position.clone());
    const l = Math.hypot(d.x, d.y);
    return [d.x / l, d.y / l];
  });
  await tap([way[0] * 14 + 3, way[1] * 14 + 2, 2], "the floor");
  check((await tool()) === "ribGrid", `the tool open: ${await tool()}`);
  n0 = (await features()).length;
  await typeValue(page, 10, "Odstęp");
  await finish(n0);
  const g = (await features()).at(-1);
  added = (await health())[0].volume - v0;
  const want = 2 * 3 * 36 * g.thickness * g.height - 9 * g.thickness * g.thickness * g.height;
  await shot(page, "boundary-1");
  check(g.type === "ribGrid" && g.spacing === 10 && Math.abs(g.face.center[2] - 2) < 1e-6, `step ${JSON.stringify(g)}`);
  check(Math.abs(added - want) < 1e-3, `${added.toFixed(4)} added, want ${want.toFixed(4)}`);
  return `ribs ${g.thickness} thick, ${g.height} tall, 10 apart: ${added.toFixed(3)} mm³`;
});

await t.step(2, "the rim tapped, a 40 × 40 × 2 box on it (a lid); Create › Boundary Fill, box and lid tapped: the space inside as a body", async () => {
  await tap([19, -8, 20], "the rim");
  await menu(page, "Utwórz", "Bryły podstawowe", "Prostopadłościan");
  await sleep(400);
  await field("Szerokość (X)", 40);
  await field("Głębokość (Y)", 40).catch(() => {});
  await field("Wysokość", 2);
  await click(page, page.locator(".dialog:visible button", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await settle();
  await toSelect();
  const hs = await health();
  check(hs.length === 2, `${hs.length} bodies after the lid`);
  await click(page, page.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(800);
  await page.keyboard.press("Escape");
  await sleep(300);
  await menu(page, "Utwórz", "Wypełnienie przestrzeni");
  await sleep(500);
  check((await tool()) === "boundaryFill", `the tool open: ${await tool()}`);
  // The lid's top, and the box's side below it (whichever side is in sight).
  await tap([5, 3, 22], "the lid");
  const side = (await screenOf([20, 0, 10])).free ? [20, 0, 10] : [0, -20, 10];
  await tap(side, "the box's side");
  const n0 = (await features()).length;
  await page.keyboard.press("Enter");
  await settle();
  await toSelect();
  const f = (await features()).at(-1);
  const made = (await health()).find((b) => b.id === f.id);
  const want = 36 * 36 * 18 - added;
  await shot(page, "boundary-2");
  check((await features()).length === n0 + 1 && f.type === "boundaryFill" && f.bodies.length === 2, `step ${JSON.stringify(f)}`);
  check(made && Math.abs(made.volume - want) < 1e-2, `the space: ${made?.volume} vs ${want}`);
  return `the space inside: ${made?.volume.toFixed(2)} mm³ (36 × 36 × 18 less the ribs)`;
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
