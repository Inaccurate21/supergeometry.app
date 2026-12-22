/**
 * Corner (L40) and Bounding Body (L43), as a hand does it, on a 40 × 20 × 10 mm box made by Create › Basic solids › Box:
 * - Modify › Corner, a tap on the corner nearest the eye, 3 typed: the corner rounded - a piece of a ball, the volume
 *   less by what a round 3 along the edges takes (0.943 mm³, from the kernel test's count);
 * - the next corner tapped (picked), its menu › Corner, Chamfer chosen, one arrow dragged out along its edge, Enter:
 *   that edge's own distance kept with the step, the volume less by the cut's tetrahedron a·b·c/6;
 * - Create › Bounding Body with the box picked, Cylinder, margin 2 typed: a new body, the cylinder round the box
 *   (radius √(20² + 10²) + 2, 14 high).
 * Corners and arrows are found on the screen from the view (read only); taps, drags and typing are real.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/corner.real.mjs
 */
import { open, start, suite, click, sleep, check, idle, shot } from "./lib.mjs";
import { menu, typeValue } from "./toolkit.mjs";

const t = suite("corner");
const { browser, page, errors } = await open();
t.use(page);
await start(page);

const word = (re) => page.locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
const health = () => page.evaluate(async () => await window.sg.health());
const features = () => page.evaluate(() => window.sg.app.store.doc.features);
/** The box's corners on the screen, nearest the eye first (corners of the body as the view has them). */
const corners = () =>
  page.evaluate(() => {
    const v = window.sg.app.view;
    const id = window.sg.bodies()[0].id;
    const cam = v.cam.camera;
    cam.updateMatrixWorld();
    const r = v.canvas.getBoundingClientRect();
    return v
      .verticesOf(id)
      .map((c) => {
        const p = cam.position.clone().set(c[0], c[1], c[2]).project(cam);
        return { at: c, x: Math.round(r.left + ((p.x + 1) / 2) * r.width), y: Math.round(r.top + ((1 - p.y) / 2) * r.height), z: p.z };
      })
      .filter((q) => document.elementFromPoint(q.x, q.y)?.id === "view")
      .sort((a, b) => a.z - b.z);
  });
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
  for (let i = 0; i < 3 && (await page.evaluate(() => window.sg.app.tool?.id)) !== "select"; i++) {
    await page.keyboard.press("Escape");
    await sleep(300);
  }
};

await menu(page, "Utwórz", "Bryły podstawowe", "Prostopadłościan");
await sleep(400);
await field("Szerokość (X)", 40);
await field("Wysokość", 10);
await click(page, page.locator(".dialog:visible button", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
await idle(page);
await click(page, page.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
await sleep(800);
const V0 = (await health())[0].volume;

let first;
await t.step(1, "Modify › Corner, the nearest corner tapped, 3 typed: rounded - a piece of a ball, 0.943 mm³ less", async () => {
  const n0 = (await features()).length;
  await menu(page, "Modyfikuj", "Narożnik");
  await sleep(500);
  [first] = await corners();
  check(first, "no corner in sight");
  await page.mouse.click(first.x, first.y);
  await sleep(900);
  check((await page.evaluate(() => window.sg.app.tool?.id)) === "corner", `the tool open: ${await page.evaluate(() => window.sg.app.tool?.id)}`);
  await typeValue(page, 3, "Wzdłuż krawędzi");
  if ((await features()).length === n0) await page.keyboard.press("Enter");
  await settle();
  await toSelect();
  const f = (await features()).at(-1);
  const h = (await health())[0];
  const gone = V0 - h.volume;
  const want = (4.3664 / 125) * 27;
  await shot(page, "corner-1");
  const types = await page.evaluate(() => window.sg.faces(window.sg.bodies()[0].id).map((x) => x.type));
  check(f.type === "corner" && f.kind === "round" && f.size === 3, `step ${JSON.stringify(f)}`);
  check(Math.abs(gone - want) < want * 0.01, `${gone.toFixed(4)} mm³ gone, want ${want.toFixed(4)}`);
  check(types.includes("SPHERE"), `faces: ${types}`);
  return `corner (${first.at.join(", ")}) rounded 3: ${gone.toFixed(3)} mm³ gone; faces ${types.length}, one a ball's`;
});

await t.step(2, "another corner picked › its menu › Corner, Chamfer, one arrow dragged out, Enter: a·b·c/6 gone, that edge's distance with the step", async () => {
  const v1 = (await health())[0].volume;
  const n0 = (await features()).length;
  // (One of the box's own top corners - not the corners the round left at its arcs' ends, and not one on the
  // box's sketch at the bottom, where a tap takes the sketch's shape.)
  const ownCorner = (c) => Math.abs(Math.abs(c.at[0]) - 20) < 1e-6 && Math.abs(Math.abs(c.at[1]) - 10) < 1e-6 && Math.abs(c.at[2] - 10) < 1e-6;
  const next = (await corners()).find((c) => ownCorner(c) && Math.hypot(...c.at.map((x, i) => x - first.at[i])) > 1);
  check(next, "no other corner in sight");
  await page.mouse.click(next.x, next.y);
  await sleep(500);
  await page.mouse.click(next.x, next.y, { button: "right" });
  await sleep(300);
  await sleep(500);
  let row = page.locator(".ctx-menu:visible button, .ctx-menu:visible .ctx-item", { hasText: /^\s*Narożnik\s*$/ }).first();
  if (!(await row.count())) {
    const more = page.locator(".ctx-menu:visible button, .ctx-menu:visible .ctx-item", { hasText: /^\s*Więcej/ }).first();
    if (await more.count()) {
      await click(page, more);
      await sleep(500);
      row = page.locator(".ctx-menu:visible button, .ctx-menu:visible .ctx-item", { hasText: /^\s*Narożnik\s*$/ }).first();
    }
  }
  const txt = await page.locator(".ctx-menu:visible").first().innerText().catch(() => "");
  check(await row.count(), `no Corner in the menu: ${txt.replace(/\s+/g, " ").slice(0, 300)}`);
  await click(page, row);
  await sleep(900);
  check((await page.evaluate(() => window.sg.app.tool?.id)) === "corner", "the tool open");
  // Chamfer, from the corner's own choice on the line.
  await click(page, page.locator("button.sn-choice:visible", { hasText: /Zaokrąglenie/ }).first());
  await sleep(400);
  await click(page, page.locator(".sn-sheet button:visible, .menu button:visible, .sn-choice-list button:visible, .sn-word:visible", { hasText: /^\s*Fazowanie\s*$/ }).first());
  await settle();
  // The arrows (read off the tool): the one farthest from the others, dragged on out the way it points.
  const arrows = await page.evaluate(() => {
    const tool = window.sg.app.tool;
    return tool.handles.map((h) => {
      const g = h.grabPoint();
      const b = window.sg.app.view.toScreen(h.base.clone());
      return { g, b };
    });
  });
  check(arrows.length === 3, `${arrows.length} arrows`);
  const far = arrows
    .map((a, i) => ({ ...a, i, d: Math.min(...arrows.filter((_, j) => j !== i).map((o) => Math.hypot(o.g[0] - a.g[0], o.g[1] - a.g[1]))) }))
    .sort((a, b) => b.d - a.d)[0];
  const way = [far.g[0] - far.b[0], far.g[1] - far.b[1]];
  const L = Math.hypot(...way);
  await page.mouse.move(far.g[0], far.g[1]);
  await page.mouse.down();
  for (let k = 1; k <= 8; k++) {
    await page.mouse.move(far.g[0] + (way[0] / L) * 7 * k, far.g[1] + (way[1] / L) * 7 * k);
    await sleep(40);
  }
  await page.mouse.up();
  await sleep(300);
  await page.keyboard.press("Enter");
  await settle();
  await toSelect();
  const fs = await features();
  const f = fs.at(-1);
  check(fs.length === n0 + 1 && f.type === "corner" && f.kind === "chamfer", `step ${JSON.stringify(f)}`);
  const ds = [0, 1, 2].map((k) => f.sizes?.[k]?.d);
  const own = (f.sizes ?? []).map((x) => x.d);
  check(own.length === 1 && own[0] > f.size, `own distances ${JSON.stringify(f.sizes)}, size ${f.size}`);
  const want = (f.size * f.size * own[0]) / 6;
  const gone = v1 - (await health())[0].volume;
  await shot(page, "corner-2");
  check(Math.abs(gone - want) < 1e-3, `${gone.toFixed(4)} gone, want ${want.toFixed(4)} (${ds})`);
  return `chamfer ${f.size} / ${f.size} / ${own[0]}: ${gone.toFixed(3)} mm³ gone`;
});

await t.step(3, "Create › Bounding Body, the box picked, Cylinder, margin 2: a cylinder round it, radius √500 + 2, 14 high", async () => {
  const bodyId = await page.evaluate(() => window.sg.bodies()[0].id);
  // (The box picked by a tap on it.)
  const c = (await corners())[0];
  const mid = await page.evaluate((id) => {
    const v = window.sg.app.view;
    const b = window.sg.faces(id).find((f) => f.normal && f.normal[2] > 0.99);
    const cam = v.cam.camera;
    const p = cam.position.clone().set(b.center[0] + 5, b.center[1] + 3, b.center[2]).project(cam);
    const r = v.canvas.getBoundingClientRect();
    return { x: Math.round(r.left + ((p.x + 1) / 2) * r.width), y: Math.round(r.top + ((1 - p.y) / 2) * r.height) };
  }, bodyId);
  check(c, "box not in sight");
  await page.mouse.click(mid.x, mid.y);
  await sleep(500);
  await menu(page, "Utwórz", "Bryła otaczająca");
  await sleep(800);
  check((await page.evaluate(() => window.sg.app.tool?.id)) === "boundBody", "the tool open");
  await click(page, page.locator("button.sn-choice:visible", { hasText: /Prostopadłościan/ }).first());
  await sleep(400);
  await click(page, page.locator(".sn-sheet button:visible, .menu button:visible, .sn-choice-list button:visible, .sn-word:visible", { hasText: /^\s*Walec\s*$/ }).first());
  await sleep(500);
  await typeValue(page, 2, "Margines");
  const n0 = (await features()).length;
  await sleep(300);
  if ((await features()).length === n0) await page.keyboard.press("Enter");
  await settle();
  await toSelect();
  const f = (await features()).at(-1);
  const hs = await health();
  const cyl = hs.find((b) => b.id === f.id);
  const want = Math.PI * (Math.sqrt(500) + 2) ** 2 * 14;
  await shot(page, "corner-3");
  check(f.type === "boundBody" && f.shape === "cylinder" && f.margin === 2 && JSON.stringify(f.bodies) === JSON.stringify([bodyId]), `step ${JSON.stringify(f)}`);
  check(cyl && Math.abs(cyl.volume - want) < want * 2e-3, `cylinder ${cyl?.volume} vs ${want}`);
  return `${hs.length} bodies; the cylinder ${cyl?.volume.toFixed(1)} mm³ (want ${want.toFixed(1)})`;
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
