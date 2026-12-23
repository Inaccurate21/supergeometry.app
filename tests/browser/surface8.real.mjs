/**
 * Etap 8 (surfaces and construction) as a hand does it, on boxes made by Create › Basic solids › Box, undone after:
 * 1. Construct › Point › Where 3 Planes Meet: a box's top, front and right faces tapped: the point at their corner;
 * 2. Construct › Plane › Through 2 Lines: a box's two long top edges tapped: a level plane at the top;
 * 3. Modify › Surfaces › Boundary Surface: a box's four top edges tapped, Enter: a surface the size of the top;
 * 4. Modify › Surfaces › Midsurface: a 4 mm plate's top tapped, Enter: the surface halfway through it;
 * 5. Modify › Surfaces › Blend Surface: two plates' facing top edges tapped, Enter: a surface bridging them; then
 *    Flip Normals: the bridge tapped, Enter: its face turned the other way.
 * Faces and points are found on the screen from the view (read only); taps and typing are real.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/surface8.real.mjs
 */
import { open, start, suite, click, clickAt, sleep, check, idle, shot } from "./lib.mjs";
import { menu, back, st } from "./toolkit.mjs";

const t = suite("surface8");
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
const choose = async (now, to) => {
  await click(page, page.locator("button.sn-choice:visible", { hasText: now }).first());
  await sleep(400);
  await click(page, page.locator(".sn-sheet button:visible, .menu button:visible, .sn-choice-list button:visible, .sn-word:visible", { hasText: to }).first());
  await settle();
};
const enter = async (n0) => {
  await page.keyboard.press("Enter");
  await settle();
  if ((await features()).length === n0) {
    await page.keyboard.press("Enter");
    await settle();
  }
};
const panelText = () => page.evaluate(() => document.querySelector("#panel")?.innerText ?? "");
const steps0 = async () => (await st(page)).steps;
/** A step that leaves the project as it found it (its own bodies undone), whether it passed or not. */
const step = (n, title, fn) =>
  t.step(n, title, async () => {
    const n0 = (await features()).length;
    try {
      return await fn();
    } finally {
      for (let i = 0; i < 3 && (await page.locator(".dialog:visible").count()); i++) {
        const close = page.locator(".dialog:visible button", { hasText: /^\s*(Zamknij|Anuluj)\s*$/ }).first();
        if (await close.count()) await click(page, close);
        else await page.keyboard.press("Escape");
        await sleep(400);
      }
      await toSelect();
      await back(page, n0);
    }
  });
/** The bodies made since (by id: the steps added after `n` features). */
const made = async (n) => {
  const ids = (await features()).slice(n).map((f) => f.id);
  return (await health()).filter((h) => ids.some((id) => h.id === id || h.id.startsWith(`${id}:`)));
};

const axes = () => page.evaluate(() => window.sg.app.view.construction);
const surfaceMenu = (what) => menu(page, "Modyfikuj", "Powierzchnie", what);

await step(1, "Point where 3 planes meet: top, front, right of a box tapped", async () => {
  await box(0, 0, 0, 40, 30, 20);
  await fit();
  await menu(page, "Konstrukcja", "Punkt", "3 płaszczyzny");
  await sleep(600);
  await tap([5, 5, 20], "the top");
  await tap([5, -15, 10], "the front");
  await tap([20, 5, 10], "the right");
  await settle();
  await toSelect();
  const f = (await features()).at(-1);
  await shot(page, "surface8-1");
  check(f.type === "cpoint" && f.kind === "planes3", `step ${JSON.stringify(f).slice(0, 200)}`);
  check(Math.abs(f.at[0] - 20) < 1e-6 && Math.abs(f.at[1] + 15) < 1e-6 && Math.abs(f.at[2] - 20) < 1e-6, `at ${f.at}`);
  return `the point at ${f.at.join(", ")}`;
});

await step(2, "Plane through 2 lines: the box's two long top edges tapped: level at the top", async () => {
  await box(0, 0, 0, 40, 30, 20);
  await fit();
  await menu(page, "Konstrukcja", "Płaszczyzna", "2 linie");
  await sleep(600);
  await tap([0, -15, 20], "the front top edge");
  await tap([0, 15, 20], "the back top edge");
  await settle();
  await toSelect();
  const f = (await features()).at(-1);
  await shot(page, "surface8-2");
  check(f.type === "plane" && f.kind === "2lines" && Math.abs(Math.abs(f.plane.normal[2]) - 1) < 1e-9 && Math.abs(f.plane.origin[2] - 20) < 1e-6, `step ${JSON.stringify(f).slice(0, 240)}`);
  return `normal ${f.plane.normal}, at z ${f.plane.origin[2]}`;
});

await step(3, "Boundary surface: the box's four top edges tapped, Enter: a surface the size of the top", async () => {
  const n0 = (await features()).length;
  await box(0, 0, 0, 40, 40, 20);
  await fit();
  await surfaceMenu("Powierzchnia brzegowa");
  await sleep(600);
  // (A box as deep as it is wide: shallower, its own sketch at its bottom lay right under the front top edge on the
  // screen, and a sketch's curve is taken before an edge.)
  for (const p of [[12, -20, 20], [20, 6, 20], [-6, 20, 20], [-20, -6, 20]]) await tap(p, `the edge at ${p}`);
  check((await tool()) === "surface", `the tool open: ${await tool()}`);
  await enter((await features()).length);
  await toSelect();
  const f = (await features()).at(-1);
  const h = (await made(n0)).find((x) => x.id === f.id);
  await shot(page, "surface8-3");
  check(f.type === "surface" && f.op === "boundary" && !!h && Math.abs(h.box[0][2] - 20) < 1e-3 && Math.abs(h.box[1][0] - h.box[0][0] - 40) < 1e-2, `step ${JSON.stringify(f).slice(0, 160)} body ${JSON.stringify(h)}`);
  return `a surface ${(h.box[1][0] - h.box[0][0]).toFixed(2)} × ${(h.box[1][1] - h.box[0][1]).toFixed(2)} at z ${h.box[0][2].toFixed(2)}`;
});

await step(4, "Midsurface of a 4 mm plate: its top tapped, Enter: halfway through", async () => {
  const n0 = (await features()).length;
  await box(0, 0, 0, 60, 40, 4);
  await fit();
  await surfaceMenu("Powierzchnia środkowa");
  await sleep(600);
  await tap([10, 10, 4], "the plate's top");
  await enter((await features()).length);
  await toSelect();
  const f = (await features()).at(-1);
  const h = (await made(n0)).find((x) => x.id === f.id);
  check(f.op === "midsurface" && !!h && Math.abs(h.box[0][2] - 2) < 1e-6 && Math.abs(h.box[1][2] - 2) < 1e-6, `body ${JSON.stringify(h)}`);
  await shot(page, "surface8-4");
  return `midsurface at z ${h.box[0][2]}`;
});

await step(5, "Blend surface: two plates' facing top edges tapped, Enter: bridged; then Flip Normals on it", async () => {
  const n0 = (await features()).length;
  await box(0, 0, 0, 20, 20, 2);
  await box(50, 0, 10, 20, 20, 2);
  await fit();
  await surfaceMenu("Przejście");
  await sleep(600);
  await tap([10, 0, 2], "the first plate's right top edge");
  await tap([40, 0, 12], "the second plate's left top edge");
  check((await tool()) === "surface", `the tool open: ${await tool()}`);
  await enter((await features()).length);
  await toSelect();
  const f = (await features()).at(-1);
  const h = (await made(n0)).find((x) => x.id === f.id);
  await shot(page, "surface8-5");
  check(f.op === "blend" && !!h && Math.abs(h.box[0][0] - 10) < 0.05 && Math.abs(h.box[1][0] - 40) < 0.05, `step ${JSON.stringify(f).slice(0, 160)} body ${JSON.stringify(h)}`);
  await surfaceMenu("Odwróć");
  await sleep(600);
  await tap([25, 10, (h.box[0][2] + h.box[1][2]) / 2], "the bridge's middle");
  check((await tool()) === "surface", `flip open: ${await tool()}`);
  await enter((await features()).length);
  await toSelect();
  const fl = (await features()).at(-1);
  check(fl.op === "flip" && fl.body === f.id, `flip step ${JSON.stringify(fl).slice(0, 160)}`);
  return `bridge from x ${h.box[0][0].toFixed(2)} to ${h.box[1][0].toFixed(2)}, z ${h.box[0][2].toFixed(2)}–${h.box[1][2].toFixed(2)}`;
});

await step(6, "Smooth Surface on a plate's top: \"Keep the trimmed outline and holes\" on from the start, kept in the step; off when tapped", async () => {
  const n0 = (await features()).length;
  await box(0, 0, 0, 60, 40, 4);
  await fit();
  await surfaceMenu("Wygładź");
  await sleep(600);
  await tap([10, 10, 4], "the plate's top");
  await settle();
  const w = page.locator("button.sn-word:visible", { hasText: /Zachowaj przycięty obrys i otwory/ }).first();
  check((await w.count()) === 1, "the toggle on the line");
  const on0 = await w.evaluate((b) => b.classList.contains("on"));
  check(on0, "on from the start");
  await click(page, w);
  await sleep(400);
  const on1 = await w.evaluate((b) => b.classList.contains("on"));
  check(!on1, "off when tapped");
  await click(page, w);
  await sleep(400);
  await enter((await features()).length);
  await toSelect();
  const f = (await features()).at(-1);
  const h = (await made(n0)).find((x) => x.id === f.id || x.id === f.faces?.[0]?.body);
  await shot(page, "surface8-6");
  check(f.type === "surface" && f.op === "fair" && f.keepTrim === true, `step ${JSON.stringify(f).slice(0, 200)}`);
  return `on → off → on; the step keeps it (${f.keepTrim}); body ${h ? "made" : "?"}`;
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
