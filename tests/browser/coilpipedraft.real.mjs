/**
 * New choices of three tools, by real input. Our own small project (written here): a coil (a disc r 1 turned three times
 * round Z, 18 mm up), a round pipe along a line 40 long, a block 40 x 30 x 20 with one side drafted about a plane 8 up.
 * Each step opened from History › Edit, as a person does:
 * 1. Obrót › "Rozszerza się o" 6: a coil on a cone (its volume by Pappus);
 * 2. Rura › Przekrój › Kwadrat: 6 x 6 x 40;
 * 3. Pochylenie › "W obie strony od płaszczyzny", 3° behind it: two wedges off the side.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/coilpipedraft.real.mjs
 */
import { join } from "node:path";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { open, start, suite, click, clickAt, sleep, check, idle } from "./lib.mjs";
import { menu, st } from "./toolkit.mjs";

const t = suite("coilpipedraft");
const { browser, page, errors } = await open();
t.use(page);
await start(page);
const file = join(mkdtempSync(join(tmpdir(), "coilpipe-")), "Trzy.super.json");
const XZ = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, -1, 0] }, XY = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] };
writeFileSync(file, JSON.stringify({
  format: "super", version: 2, name: "Trzy",
  features: [
    { id: "sketch-c1", name: "Szkic zwoju", type: "sketch", plane: XZ, entities: [{ id: "c", kind: "circle", center: [15, 0], radius: 1 }], hidden: true },
    { id: "revolve-c2", name: "Zwój", type: "revolve", source: { kind: "profile", sketch: "sketch-c1", regions: [{ c: [15, 0], a: Math.PI, k: ["c"], s: [0.5] }] }, axis: { origin: [0, 0, 0], dir: [0, 0, 1] }, angle: 1080, travel: 18, mode: "new" },
    { id: "sketch-p1", name: "Szkic rury", type: "sketch", plane: XY, entities: [{ id: "l", kind: "line", a: [60, 0], b: [100, 0] }], hidden: true },
    { id: "pipe-p2", name: "Rurka", type: "pipe", path: { kind: "sketch", sketch: "sketch-p1", entities: ["l"] }, diameter: 6, mode: "new" },
    { id: "sketch-b1", name: "Szkic klocka", type: "sketch", plane: XY, entities: [{ id: "r", kind: "rect", center: [80, 60], w: 40, h: 30, rotation: 0 }], hidden: true },
    { id: "extrude-b2", name: "Klocek", type: "extrude", source: { kind: "profile", sketch: "sketch-b1", regions: [{ c: [80, 60], a: 1200, k: ["r"], s: [2] }] }, distance: 20, mode: "new" },
    { id: "draft-b3", name: "Skos", type: "draft", body: "extrude-b2", faces: [{ body: "extrude-b2", center: [100, 60, 10], normal: [1, 0, 0], area: 600 }], plane: { origin: [0, 0, 8], xDir: [1, 0, 0], normal: [0, 0, 1] }, angle: 5 },
  ],
}));
const volume = (id) => page.evaluate(async (id) => (await window.sg.health()).find((b) => b.id === id)?.volume, id);
const edit = async (name) => {
  const row = () => page.locator(".history-item:visible", { hasText: name }).first();
  if (!(await row().count())) await click(page, page.locator("button.text-btn:visible", { hasText: /^\s*Historia\s*$/ }).first());
  await sleep(500);
  await row().scrollIntoViewIfNeeded();
  const b = await row().boundingBox();
  await clickAt(page, b.x + b.width / 2, b.y + b.height / 2, { button: "right" });
  await sleep(400);
  await click(page, page.locator("#ctx-menu button.ctx-row:visible", { hasText: /^\s*Edytuj/ }).first());
  await sleep(900);
};
const words = () => page.evaluate(() => [...document.querySelectorAll(".sn-line button, .sn-sheet button, #panel label")].filter((b) => b.getClientRects().length).map((b) => b.innerText.replace(/\s+/g, " ").trim()).filter(Boolean).join(" | "));
const value = async (label, v) => {
  const w = page.locator(`button.sn-value:visible[title^="${label}:"]`).first();
  check(await w.count(), `no "${label}" on the card: ${await words()}`);
  await click(page, w);
  await sleep(250);
  await page.keyboard.press("Control+a");
  await page.keyboard.type(String(v), { delay: 20 });
  await page.keyboard.press("Enter");
  await sleep(900);
};
const finish = async () => {
  const ok = page.locator("button:visible", { hasText: /^\s*(OK|Zastosuj|Gotowe)\s*$/ }).first();
  if ((await st(page)).tool !== "select" && (await ok.count())) await click(page, ok);
  else if ((await st(page)).tool !== "select") await page.keyboard.press("Enter");
  await sleep(1200);
  await idle(page);
  const s = await st(page);
  check(!s.errors.length, `errors: ${s.errors.join("; ")}`);
};
const near = async (id, want, tol = 1e-3) => {
  const v = await volume(id);
  check(Math.abs(v / want - 1) < tol, `volume ${v}, by hand ${want}`);
  return `${v.toFixed(2)} mm³ (by hand ${want.toFixed(2)})`;
};

await t.step(0, "the project put in: a coil, a pipe, a drafted block", async () => {
  await menu(page, "Więcej", "Wstaw");
  const [ch] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), menu(page, "Projekt")]);
  await ch.setFiles(file);
  await page.waitForFunction(async () => (await window.sg.health()).length >= 3, null, { timeout: 90000, polling: 500 });
  await idle(page);
  return JSON.stringify(await page.evaluate(async () => (await window.sg.health()).map((b) => [b.id, Math.round(b.volume)])));
});
const ids = await page.evaluate(() => window.sg.app.store.features.filter((f) => ["revolve", "pipe", "extrude"].includes(f.type)).map((f) => [f.type, f.id]));
const idOf = (type) => ids.find(([x]) => x === type)[1];

await t.step(1, "Obrót › Rozszerza się o 6: a coil on a cone", async () => {
  await edit("Zwój");
  await value("Rozszerza się o", 6);
  await finish();
  return near(idOf("revolve"), Math.PI * 2 * Math.PI * 3 * 18, 3e-3);
});
await t.step(2, "Rura › Przekrój › Kwadrat: a square pipe", async () => {
  await edit("Rurka");
  const direct = page.locator("button.sn-word:visible", { hasText: /^\s*Kwadrat\s*$/ }).first();
  if (!(await direct.count())) (await click(page, page.locator("button.sn-word:visible", { hasText: /Przekrój/ }).first()), await sleep(400));
  await click(page, page.locator("button:visible", { hasText: /^\s*Kwadrat\s*$/ }).first());
  await sleep(700);
  const said = await words();
  check(/Bok/i.test(said) && !/\b(Side|Turned|Section)\b/i.test(said), said);
  await finish();
  return near(idOf("pipe"), 36 * 40);
});
await t.step(3, "Pochylenie › W obie strony od płaszczyzny, 3° behind it", async () => {
  await edit("Skos");
  await click(page, page.locator("button:visible, label:visible", { hasText: /W obie strony od płaszczyzny/ }).first());
  await sleep(600);
  await value("Kąt z drugiej strony", 3);
  await finish();
  const wedge = (h, a) => (h * h * Math.tan((a * Math.PI) / 180) * 30) / 2;
  return near(idOf("extrude"), 24000 - wedge(12, 5) - wedge(8, 3), 1e-5);
});
const failed = t.finish(errors.filter((e) => !/ERR_/.test(e)));
await browser.close();
process.exit(failed ? 1 : 0);
