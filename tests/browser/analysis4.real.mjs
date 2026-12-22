/**
 * Stage 4's analyses, as a hand uses them: our own small project (tests/fixtures/analysis4.super - three plates
 * stacked with a hole through them, 6 mm and 8 mm in the top one, a round bar, a block with a 4 mm hole; the top
 * plate's thickness the variable "t") put in with More › Insert › File, then More › Inspect ›
 * 1. Smallest Radius: the plates' hollow radius 3 (the 6 mm hole), the bar has none; cutter radius 3.5 typed - the
 *    plate with the 6 mm hole has faces tighter than it, painted on the model;
 * 2. Edge Continuity: creases counted (each box's 12 edges and the holes' rims), coloured lines drawn on the model;
 * 3. Hole Stacks: one stack, three holes, sizes differ; its axis drawn;
 * 4. Symmetry Check: the bar across X - symmetric; a plate (hole at x = 8) across X - not;
 * 5. Check Geometry: every body sound;
 * 6. Iso Curves: lines on the round faces;
 * 7. Parameter Sweep: t from 5 to 15, 3 values - volumes rise by the plate's growth; Use sets t;
 * 8. Display modes › Analysis: Reflection lines, then Tool access (from +Z) - the view changes; the tops seen from
 *    above are green (reached).
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/analysis4.real.mjs
 */
import { join } from "node:path";
import { open, start, suite, click, sleep, check, idle, ROOT, shot } from "./lib.mjs";
import { menu } from "./toolkit.mjs";
import { pixels, count, isGreen, isRed } from "./png.mjs";

const FILE = join(ROOT, "tests", "fixtures", "analysis4.super");
const t = suite("analysis4");
const { browser, page, errors } = await open();
t.use(page);
await start(page);

await menu(page, "Więcej", "Wstaw");
const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), menu(page, "Plik")]);
await chooser.setFiles(FILE);
await page.waitForFunction(async () => (await window.sg.health()).length >= 5, null, { timeout: 90000, polling: 500 });
await idle(page);
await click(page, page.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first()).catch(() => undefined);
await sleep(500);

const inspect = async (label) => {
  await page.keyboard.press("Escape");
  await sleep(200);
  await menu(page, "Więcej", "Sprawdź", label);
  await page.locator(".analysis-win").waitFor({ state: "visible", timeout: 10000 });
  await page.waitForFunction(() => !/Sprawdzam/.test(document.querySelector(".analysis-win")?.innerText ?? ""), null, { timeout: 60000 });
  await sleep(300);
};
const winText = () => page.locator(".analysis-win").innerText();
const closeWin = async () => {
  await click(page, page.locator(".analysis-win .sel-filter-btn").first());
  await sleep(200);
};
/** What the view draws over the model (read only): Inspect's lines, the painted result. */
const drawn = () => page.evaluate(() => ({ lines: window.sg.app.view?.inspectLineCount?.() ?? -1 }));

await t.step(1, "Smallest Radius: hollow radius 3 on the plates, none on the bar; cutter radius 3.5 - faces tighter than it", async () => {
  await inspect("Najmniejszy promień");
  const text = await winText();
  check(/Najmniejszy promień wklęsły\s*3(,0+)? mm/.test(text), `text: ${text.slice(0, 300)}`);
  const field = page.locator(".analysis-win .analysis-num").first();
  await click(page, field);
  await field.fill("3.5");
  await field.press("Enter");
  await sleep(300);
  const under = await page.locator(".analysis-win .inspect-body").evaluateAll((els) => els.map((e) => Number(e.dataset.under)));
  check(under.filter((n) => n > 0).length >= 3, `tighter per body: ${under}`);
  await shot(page, "analysis4-radius");
  await closeWin();
  return `tighter than 3.5 per body: ${under.join(", ")}`;
});

await t.step(2, "Edge Continuity: creases counted, lines drawn in colour on the model", async () => {
  await inspect("Ciągłość krawędzi");
  const g0 = Number(await page.locator(".analysis-win .analysis-G0").getAttribute("data-count"));
  const g1 = Number(await page.locator(".analysis-win .analysis-G1").getAttribute("data-count"));
  // (Four boxes' 12 edges, and the holes' and the bar's round rims.)
  check(g0 >= 4 * 12 + 6, `G0 ${g0}`);
  const d = await drawn();
  check(d.lines > g0, `lines drawn: ${d.lines}`);
  await shot(page, "analysis4-continuity");
  await closeWin();
  const after = await drawn();
  check(after.lines === 0, `lines left after closing: ${after.lines}`);
  return `G0 ${g0}, G1 ${g1}; ${d.lines} segments drawn, gone on closing`;
});

await t.step(3, "Hole Stacks: one stack of three holes, sizes differ; its axis drawn", async () => {
  await inspect("Stosy otworów");
  const stacks = page.locator(".analysis-win .analysis-stack");
  check((await stacks.count()) === 1, `stacks: ${await stacks.count()}`);
  const text = (await stacks.first().innerText()).replace(/\s+/g, " ");
  check(/różne średnice/.test(text) && (text.match(/Ø/g) ?? []).length === 3, `stack: ${text}`);
  check((await drawn()).lines === 1, "no axis drawn");
  await click(page, stacks.first());
  await sleep(300);
  const sel = await page.evaluate(() => window.sg.state().selection?.length ?? -1);
  check(sel >= 3, `picked: ${sel}`);
  await closeWin();
  return text;
});

await t.step(4, "Symmetry Check: a plate (hole at x = 8) across X - not symmetric, both parts drawn; across Y - symmetric", async () => {
  // (A plate picked first: a tap on its top, away from the hole.)
  await page.keyboard.press("Escape");
  await inspect("Sprawdzenie symetrii");
  const pct = async () => Number(await page.locator(".analysis-win .analysis-body").getAttribute("data-symmetric"));
  const first = await pct();
  await click(page, page.locator(".analysis-win .analysis-axes button", { hasText: /^\s*Y\s*$/ }).first());
  await page.waitForFunction(() => !/Sprawdzam/.test(document.querySelector(".analysis-win")?.innerText ?? ""), null, { timeout: 60000 });
  await sleep(300);
  const acrossY = await pct();
  check(first < 0.99 && acrossY > 0.9999, `across X ${first}, across Y ${acrossY}`);
  check(/Symetryczna: odbicie jest takie samo/.test(await winText()), "not said symmetric");
  await closeWin();
  return `across X ${(first * 100).toFixed(2)}%, across Y ${(acrossY * 100).toFixed(2)}%`;
});

await t.step(5, "Check Geometry: every body sound", async () => {
  await inspect("Sprawdź geometrię");
  const oks = await page.locator(".analysis-win .analysis-check").evaluateAll((els) => els.map((e) => e.dataset.ok));
  check(oks.length === 5 && oks.every((x) => x === "true"), `ok: ${oks}`);
  check(/Każda bryła jest poprawna/.test(await winText()), "not said");
  await closeWin();
  return `${oks.length} bodies sound`;
});

await t.step(6, "Iso Curves: lines on the round faces, more with flat faces too", async () => {
  await inspect("Krzywe izoparametryczne");
  const lines = Number(await page.locator(".analysis-win .analysis-body").getAttribute("data-lines"));
  await click(page, page.locator(".analysis-win input[type=checkbox]").first());
  await page.waitForFunction(() => !/Sprawdzam/.test(document.querySelector(".analysis-win")?.innerText ?? ""), null, { timeout: 60000 });
  await sleep(300);
  const more = Number(await page.locator(".analysis-win .analysis-body").getAttribute("data-lines"));
  check(lines > 0 && more > lines && (await drawn()).lines > 0, `${lines} → ${more}`);
  await shot(page, "analysis4-iso");
  await closeWin();
  return `${lines} lines, ${more} with flat faces`;
});

await t.step(7, "Parameter Sweep: t 5, 10, 15 - the volume grows by the plate's growth; Use sets t to 15", async () => {
  await inspect("Przegląd parametru");
  const set = async (label, v) => {
    const f = page.locator(".analysis-win label.inspect-row").filter({ has: page.locator(".inspect-label", { hasText: new RegExp(`^${label}$`) }) }).locator(".analysis-num").first();
    await click(page, f);
    await f.fill(String(v));
    await f.press("Enter");
  };
  await set("Od wartości", 5);
  await set("Do wartości", 15);
  await set("Wartości", 3);
  await click(page, page.locator(".analysis-win .analysis-go").first());
  await page.waitForFunction(() => document.querySelectorAll(".analysis-win .analysis-tr[data-volume]").length === 3, null, { timeout: 120000, polling: 300 });
  const rows = await page.locator(".analysis-win .analysis-tr[data-volume]").evaluateAll((els) => els.map((e) => [Number(e.dataset.value), Number(e.dataset.volume)]));
  // 5 mm more of a 40 × 40 plate with an 8 mm hole each step.
  const step = 40 * 40 * 5 - Math.PI * 16 * 5;
  check(rows.map((r) => r[0]).join() === "5,10,15" && Math.abs(rows[1][1] - rows[0][1] - step) < 1 && Math.abs(rows[2][1] - rows[1][1] - step) < 1, JSON.stringify(rows));
  await click(page, page.locator(".analysis-win .analysis-tr[data-value='15'] button").first());
  await page.waitForFunction(async () => {
    const h = await window.sg.health();
    return h.some((b) => Math.abs(b.box[1][2] - 35) < 1e-3);
  }, null, { timeout: 60000, polling: 300 });
  return rows.map((r) => `t=${r[0]}: ${r[1].toFixed(0)} mm³`).join("; ");
});

await t.step(8, "Display modes › Analysis: Reflection lines, then Tool access from +Z - the view changes, the tops green", async () => {
  // (The view as a person sees it: the window's middle, as pixels.)
  const box = () => {
    const v = page.viewportSize();
    return { x: Math.round(v.width * 0.25), y: Math.round(v.height * 0.25), width: Math.round(v.width * 0.5), height: Math.round(v.height * 0.5) };
  };
  const grab = async () => Array.from((await pixels(page, box())).data);
  const diff = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
  const before = await grab();
  await click(page, page.locator('button.right-btn[data-right="display"]').first());
  await sleep(400);
  await click(page, page.locator("#popover button:visible", { hasText: /^\s*Linie odbicia\s*$/ }).first());
  await sleep(800);
  const reflect = await grab();
  await click(page, page.locator("#popover button:visible", { hasText: /^\s*Dostępność frezu\s*$/ }).first());
  await sleep(1500);
  const shown = await pixels(page, box());
  const access = Array.from(shown.data);
  const all = { x: 0, y: 0, width: shown.width, height: shown.height };
  const green = count(shown, all, isGreen);
  const red = count(shown, all, isRed);
  const offered = await page.locator("#popover button:visible", { hasText: /Dowolnej z sześciu stron/ }).count();
  await shot(page, "analysis4-access");
  await click(page, page.locator("#popover button:visible", { hasText: /^\s*Wył\.\s*$/ }).first());
  await sleep(500);
  check(diff(before, reflect) > 2 && diff(reflect, access) > 2 && offered === 1 && green > 500, `${diff(before, reflect).toFixed(1)} ${diff(reflect, access).toFixed(1)} offered ${offered}, green ${green} red ${red}`);
  return `the view changed: ${diff(before, reflect).toFixed(1)} (reflection), ${diff(reflect, access).toFixed(1)} (access: ${green} green, ${red} red pixels)`;
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
