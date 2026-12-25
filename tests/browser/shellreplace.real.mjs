/**
 * Shell's walls on both sides, and Replace Face onto a curved face, by real input. Our own small project (written
 * here): a block 40 x 30 x 20 beside a second one, under the round of a lying roller.
 * 1. Skorupa: History › Edit, "Ścianki" › Po obu stronach, 2 mm outside (1 inside): its volume by hand;
 * 2. Zastąp ścianę: the block's top picked, the roller's round tapped: the block's top a barrel's back.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/shellreplace.real.mjs
 */
import { join } from "node:path";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { open, start, suite, click, clickAt, sleep, check, idle } from "./lib.mjs";
import { menu, st } from "./toolkit.mjs";

const t = suite("shellreplace");
const { browser, page, errors } = await open();
t.use(page);
await start(page);
const file = join(mkdtempSync(join(tmpdir(), "shellrep-")), "Dwa.super.json");
const XY = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, XZ = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, -1, 0] };
const rect = (n, c) => ({ id: `sketch-${n}`, name: `Szkic ${n}`, type: "sketch", plane: XY, entities: [{ id: "r", kind: "rect", center: c, w: 40, h: 30, rotation: 0 }], hidden: true });
const pull = (n, c) => ({ id: `extrude-${n}`, name: `Klocek ${n}`, type: "extrude", source: { kind: "profile", sketch: `sketch-${n}`, regions: [{ c, a: 1200, k: ["r"], s: [2] }] }, distance: 20, mode: "new" });
writeFileSync(file, JSON.stringify({
  format: "super", version: 2, name: "Dwa",
  features: [
    rect("a", [20, 15]), pull("a", [20, 15]),
    { id: "shell-a", name: "Pudełko", type: "shell", body: "extrude-a", faces: [{ body: "extrude-a", center: [20, 15, 20], normal: [0, 0, 1], area: 1200 }], thickness: 1 },
    rect("b", [120, 15]), pull("b", [120, 15]),
    { id: "sketch-c", name: "Szkic walca", type: "sketch", plane: XZ, entities: [{ id: "c", kind: "circle", center: [120, 0], radius: 40 }], hidden: true },
    { id: "extrude-c", name: "Walec", type: "extrude", source: { kind: "profile", sketch: "sketch-c", regions: [{ c: [120, 0], a: Math.PI * 1600, k: ["c"], s: [0.5] }] }, distance: 10, mode: "new" },
  ],
}));
const bodies = () => page.evaluate(async () => (await window.sg.health()).map((b) => ({ id: b.id, volume: b.volume })));
const w2s = (p) =>
  page.evaluate(([x, y, z]) => {
    const c = window.sg.app.view.cam;
    const cm = c.ortho ? c.orthoCam : c.persp;
    cm.updateMatrixWorld();
    const v = cm.position.clone().set(x, y, z).project(cm);
    const r = document.querySelector("canvas#view").getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }, p);
const words = () => page.evaluate(() => [...document.querySelectorAll(".sn-line button, .sn-sheet button, #panel label")].filter((b) => b.getClientRects().length).map((b) => b.innerText.replace(/\s+/g, " ").trim()).filter(Boolean).join(" | "));
const finish = async () => {
  const ok = page.locator("button:visible", { hasText: /^\s*(OK|Zastosuj|Gotowe)\s*$/ }).first();
  if ((await st(page)).tool !== "select" && (await ok.count())) await click(page, ok);
  else if ((await st(page)).tool !== "select") await page.keyboard.press("Enter");
  await sleep(1200);
  await idle(page);
  const s = await st(page);
  check(!s.errors.length, `errors: ${s.errors.join("; ")}`);
};

await t.step(0, "the project put in", async () => {
  await menu(page, "Więcej", "Wstaw");
  const [ch] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), menu(page, "Projekt")]);
  await ch.setFiles(file);
  await page.waitForFunction(async () => (await window.sg.health()).length >= 3, null, { timeout: 90000, polling: 500 });
  await idle(page);
  return JSON.stringify(await bodies());
});
const [boxId, blockId] = (await bodies()).map((b) => b.id);
const volume = async (id) => (await bodies()).find((b) => b.id === id)?.volume;

await t.step(1, "Skorupa › Ścianki › Po obu stronach, 2 mm outside", async () => {
  const row = () => page.locator(".history-item:visible", { hasText: "Pudełko" }).first();
  if (!(await row().count())) await click(page, page.locator("button.text-btn:visible", { hasText: /^\s*Historia\s*$/ }).first());
  await sleep(500);
  await row().scrollIntoViewIfNeeded();
  const b = await row().boundingBox();
  await clickAt(page, b.x + b.width / 2, b.y + b.height / 2, { button: "right" });
  await sleep(400);
  await click(page, page.locator("#ctx-menu button.ctx-row:visible", { hasText: /^\s*Edytuj/ }).first());
  await sleep(900);
  if (!(await page.locator("button:visible", { hasText: /^\s*Po obu stronach\s*$/ }).count())) (await click(page, page.locator("button.sn-word:visible", { hasText: /^\s*Ścianki\s*(Wewnątrz|Na zewnątrz|Po obu)/i }).first())), await sleep(400);
  await click(page, page.locator("button:visible", { hasText: /^\s*Po obu stronach\s*$/ }).first());
  await sleep(700);
  const w = page.locator('button.sn-value:visible[title^="Na zewnątrz:"]').first();
  check(await w.count(), `no "Na zewnątrz" on the card: ${await words()}`);
  await click(page, w);
  await sleep(250);
  await page.keyboard.press("Control+a");
  await page.keyboard.type("2", { delay: 20 });
  await page.keyboard.press("Enter");
  await sleep(900);
  await finish();
  const [v, want] = [await volume(boxId), 44 * 34 * 22 - 38 * 28 * 19];
  check(Math.abs(v - want) < 0.01, `volume ${v}, by hand ${want}`);
  return `${v.toFixed(2)} mm³ (by hand ${want})`;
});

await t.step(2, "Zastąp ścianę: the block's top onto the roller's round", async () => {
  await click(page, page.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first()).catch(() => {});
  await sleep(900);
  await page.keyboard.press("Escape");
  await sleep(300);
  await menu(page, "Modyfikuj", "Zastąp ścianę");
  await sleep(700);
  const top = await w2s([137, 27, 20]);
  await clickAt(page, top.x, top.y);
  await sleep(900);
  const round = await w2s([120, -5, 40]);
  await clickAt(page, round.x, round.y);
  await sleep(1500);
  if ((await st(page)).tool !== "select") await finish();
  await idle(page);
  const s = await st(page);
  check(!s.errors.length, `errors: ${s.errors.join("; ")}`);
  const seg = (40 * Math.sqrt(1200)) / 2 + 1600 * Math.asin(0.5);
  const v = await volume(blockId);
  check(Math.abs(v / (seg * 30) - 1) < 1e-4, `volume ${v}, by hand ${seg * 30}; tool ${s.tool}`);
  return `${v.toFixed(2)} mm³ (by hand ${(seg * 30).toFixed(2)})`;
});
const failed = t.finish(errors.filter((e) => !/ERR_/.test(e)));
await browser.close();
process.exit(failed ? 1 : 0);
