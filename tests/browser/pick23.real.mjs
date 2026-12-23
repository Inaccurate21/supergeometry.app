/**
 * Etap 23: picking with depth - a sketch's curve behind a body's face (seen through it) doesn't take the tap: the
 * body's edge in front does. Real mouse and keyboard; where things are on the screen is read from the view.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/pick23.real.mjs
 */
import { open, start, suite, click, clickAt, sleep, check, idle, shot } from "./lib.mjs";
import { menu, back, st } from "./toolkit.mjs";

const t = suite("pick23");
const { browser, page, errors } = await open();
t.use(page);
await start(page);

const health = () => page.evaluate(async () => await window.sg.health());
const features = () => page.evaluate(() => window.sg.app.store.doc.features);
const tool = () => page.evaluate(() => window.sg.app.tool?.id);
const settle = async () => {
  await page.evaluate(() => window.sg.idle(90000));
  await sleep(700);
};
const toSelect = async () => {
  for (let i = 0; i < 4 && (await tool()) !== "select"; i++) {
    await page.keyboard.press("Escape");
    await sleep(300);
  }
};
const fit = async () => {
  await click(page, page.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first()).catch(() => undefined);
  await sleep(700);
};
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
const tap = async (p, what) => {
  const s = await screenOf(p);
  check(s.free, `${what} not in sight`);
  await page.mouse.click(s.x, s.y);
  await sleep(900);
};
const primitive = async (kind, fields) => {
  await menu(page, "Utwórz", "Bryły podstawowe", kind);
  await sleep(500);
  for (const [label, v] of fields) {
    const f = page.locator(".dialog:visible label.prim-row", { hasText: new RegExp(`^\\s*${label.replace(/[()]/g, "\\$&")}`) }).locator("input").first();
    await click(page, f);
    await page.keyboard.press("Control+a");
    await page.keyboard.type(String(v));
  }
  await click(page, page.locator(".dialog:visible button", { hasText: /^\s*Utwórz\s*$/ }).first());
  await settle();
  await idle(page);
};
const box = (x, y, z, w, d, h) => primitive("Prostopadłościan", [["Środek: w poprzek", x], ["Środek: wzdłuż", y], ["Odsunięcie od płaszczyzny", z], ["Szerokość", w], ["Głębokość", d], ["Wysokość", h]]);

const sel = () => page.evaluate(() => window.sg.app.selection.map((s) => s.kind));
const roll = (re) => page.locator(`.vc-roll:visible[title^='${re}']`).first();

await t.step(1, "A box with a line drawn in a sketch on its bottom right under its top right edge (seen from above): the edge tapped is the edge, not the line behind the box", async () => {
  await box(0, 0, 0, 40, 40, 20);
  await fit();
  // The sketch on XY: the box's bottom. A line along x = 20, under the top right edge.
  await click(page, page.locator("button.sn-verb", { hasText: /^\s*Szkic/ }).first());
  await sleep(500);
  await click(page, page.locator("button.sn-verb", { hasText: /^XY$/ }).first());
  await sleep(1500);
  await page.keyboard.press("l");
  await sleep(300);
  for (const p of [[20, -15, 0], [20, 15, 0]]) {
    const s = await screenOf(p);
    await page.mouse.click(s.x, s.y);
    await sleep(300);
  }
  await page.keyboard.press("Escape");
  await sleep(400);
  for (let k = 0; k < 3 && (await tool()) === "sketch"; k++) {
    const all = page.locator("button.sn-exit:visible");
    let exit = null;
    for (let i = 0; i < (await all.count()) && !exit; i++) {
      const b = await all.nth(i).boundingBox();
      if (b && b.x >= 0 && b.y >= 0 && b.x + b.width <= 1600 && b.y + b.height <= 900) exit = all.nth(i);
    }
    await click(page, exit ?? page.locator("button.sn-done:visible").first());
    await sleep(1200);
  }
  await settle();
  const sk = (await features()).filter((f) => f.type === "sketch").at(-1);
  check(sk && sk.entities.some((e) => e.kind === "line"), `the line drawn: ${JSON.stringify(sk?.entities)}`);
  // Seen from above (Widoki › Góra): the line and the edge on the same pixels.
  await click(page, roll("Widoki"));
  await sleep(500);
  await click(page, page.locator("button.pop-row.choice-row:visible", { hasText: /^\s*Góra/ }).first());
  await sleep(1200);
  const a = await screenOf([20, 0, 20]);
  const b = await screenOf([20, 0, 0]);
  check(Math.hypot(a.x - b.x, a.y - b.y) <= 2, `the edge over the line on the screen: ${JSON.stringify([a, b])}`);
  await toSelect();
  await page.mouse.click(a.x, a.y);
  await sleep(900);
  const s1 = await sel();
  await shot(page, "pick23-1");
  check(s1.length === 1 && s1[0] === "edge", `picked: ${JSON.stringify(s1)}`);
  return `tapped there: ${s1.join(", ")}`;
});

await t.step(2, "The same, through Środek obrotu (it picks sketch curves too): the turning centre goes on the top edge (z 20), not on the line behind (z 0)", async () => {
  const a = await screenOf([20, 0, 20]);
  await click(page, roll("Środek obrotu"));
  await sleep(400);
  await page.mouse.click(a.x, a.y);
  await sleep(900);
  const pivot = await page.evaluate(() => { const t = window.sg.app.view.cam.pivot; return t ? [t.x, t.y, t.z].map((v) => +v.toFixed(2)) : null; });
  check(!!pivot && Math.abs(pivot[2] - 20) < 0.5 && Math.abs(pivot[0] - 20) < 0.5, `the turning centre: ${JSON.stringify(pivot)}`);
  return `turning round ${JSON.stringify(pivot)}`;
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
