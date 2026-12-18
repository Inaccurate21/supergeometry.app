/**
 * The list of the sketch tools' options for TESTY-2.md (not a test: like tool-options-inventory.mjs it reads the
 * app's own lists, by calling into it). A sketch opened on XY, each of its tools run in turn, and what its window
 * offers written down: each choice with its options, each switch, each number. Written to
 * test-shots/sketch-options-inventory.json.
 *
 *   node tests/browser/sketch-options-inventory.mjs
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { open, start, click, sleep, SHOTS } from "./lib.mjs";

const { browser, page } = await open({ init: () => { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } });
await page.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => r.abort());
await page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
await start(page);

await click(page, page.locator("button.sn-word:visible", { hasText: /^\s*Szkic/ }).first());
await sleep(600);
await click(page, page.locator("button.sn-word:visible", { hasText: /^\s*XY\s*$/ }).first());
await sleep(1300);

/** The sketch's tools (their leaves), by path, as the sketch offers them. */
const tools = await page.evaluate(() => {
  const out = [];
  const walk = (items, path) => {
    for (const t of items ?? []) {
      if (!t || !t.label) continue;
      const kids = typeof t.children === "function" ? t.children() : t.children;
      if (kids?.length) walk(kids, [...path, t.label]);
      else if (t.run) out.push({ id: t.id, label: t.label, path: [...path, t.label].join(" › ") });
    }
  };
  walk(window.sg.app.ui.currentTools(), []);
  return out;
});

const out = [];
for (const [i, t] of tools.entries()) {
  if (/^(Exit|Finish|Done|Leave)/i.test(t.label)) continue;
  const said = await page.evaluate((p) => window.sg.run(p), t.path);
  await sleep(700);
  const w = await page.evaluate(() => {
    const s = window.sg.state();
    return { tool: s.tool, panel: window.sg.panel(), words: [...document.querySelectorAll("button.sn-word, button.sn-end-btn")].filter((b) => b.getClientRects().length && !b.closest(".sn-subject")).map((b) => b.innerText.replace(/\s+/g, " ").trim()).join(" | ").slice(0, 400) };
  });
  out.push({ n: i + 1, ...t, said: typeof said === "string" ? said.slice(0, 100) : "", ...w });
  for (let k = 0; k < 2; k++) {
    await page.keyboard.press("Escape");
    await sleep(120);
  }
  // (Still in the sketch: Esc twice ends the tool, not the sketch - if it did, opened again.)
  if ((await page.evaluate(() => window.sg.state().tool)) !== "sketch") {
    await click(page, page.locator("button.sn-word:visible", { hasText: /^\s*Szkic/ }).first()).catch(() => {});
    await sleep(500);
    const xy = page.locator("button.sn-word:visible", { hasText: /^\s*XY\s*$/ }).first();
    if (await xy.count()) await click(page, xy);
    await sleep(1000);
  }
}
writeFileSync(join(SHOTS, "sketch-options-inventory.json"), JSON.stringify(out, null, 1));
const withOptions = out.filter((x) => (x.panel?.rows ?? []).some((r) => ["choice", "toggle", "number", "slider"].includes(r.type)));
console.log(`sketch tools ${out.length}, with options ${withOptions.length}`);
await browser.close();
