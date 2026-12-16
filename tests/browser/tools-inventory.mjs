/**
 * The list of the app's tools for TESTY-NARZEDZI.md (not a test: it reads the app's own lists, by calling into it).
 * The 3D tree (allTools: the main tools, View, Project), the sketch's tools (a sketch open on XY), the ribbon's bands,
 * 2D design's commands by the tabs of its ribbon. Written to test-shots/tools-inventory.json.
 *
 *   node tests/browser/tools-inventory.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open, start, click, sleep, ROOT, SHOTS } from "./lib.mjs";

const pl = JSON.parse(readFileSync(join(ROOT, "src", "i18n", "pl.json"), "utf8"));
const tr = (s) => pl[s] ?? s;
const { browser, page } = await open();
await start(page);

const flat = (fn) =>
  page.evaluate((fn) => {
    const out = [];
    const walk = (items, path) => {
      for (const t of items ?? []) {
        if (!t || !t.label) continue;
        const kids = typeof t.children === "function" ? t.children() : t.children;
        if (kids?.length) walk(kids, [...path, t.label]);
        else out.push({ id: t.id, label: t.label, path: path.join(" › "), shortcut: t.shortcut ?? "" });
      }
    };
    const app = window.sg.app;
    walk(fn === "all" ? app.allTools() : app.ui.currentTools(), []);
    return out;
  }, fn);

const all = await flat("all");
// A sketch on XY: its own tools.
await click(page, page.locator("button:visible", { hasText: /^\s*Szkic\s*(S)?\s*$/ }).first());
await sleep(700);
await click(page, page.locator("button:visible", { hasText: /^\s*XY\s*$/ }).first());
await sleep(1200);
const sketch = await flat("current");
await page.keyboard.press("Escape");
await sleep(500);

const mods = await page.evaluate(async () => {
  const [{ BANDS }, { COMMANDS }, { MORE_COMMANDS }, { RIBBON }] = await Promise.all([import("/src/ui/ribbon.ts"), import("/src/draft2d/commands.ts"), import("/src/draft2d/more.ts"), import("/src/draft2d/layout.ts")]);
  const cmds = [...COMMANDS, ...MORE_COMMANDS].map((c) => ({ name: c.name, label: c.label ?? c.title ?? "", aliases: c.aliases ?? [] }));
  return { bands: BANDS.map((b) => ({ id: b.id, label: b.label, tools: b.tools })), cmds, ribbon: RIBBON };
});

const out = {
  all: all.map((t) => ({ ...t, pl: tr(t.label), plPath: t.path.split(" › ").map(tr).join(" › ") })),
  sketch: sketch.map((t) => ({ ...t, pl: tr(t.label), plPath: t.path.split(" › ").map(tr).join(" › ") })),
  bands: mods.bands,
  commands2d: mods.cmds.map((c) => ({ ...c, pl: tr(c.label) })),
  ribbon2d: mods.ribbon,
};
writeFileSync(join(SHOTS, "tools-inventory.json"), JSON.stringify(out, null, 1));
console.log(`3D tree ${out.all.length}, sketch ${out.sketch.length}, bands ${out.bands.length}, 2D commands ${out.commands2d.length}`);
await browser.close();
