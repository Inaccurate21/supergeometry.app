/**
 * The list of the tools' options for TESTY-2.md, batches 4 and on (not a test: like tools-inventory.mjs it reads the
 * app's own lists, by calling into it). Every tool of the 3D menus is opened on a box (its top face picked, or the
 * box, as the tool asks) and what its window offers is written down: each choice with its options, each switch,
 * each number and slot, and a dialog's fields. Written to test-shots/tool-options-inventory.json.
 *
 *   node tests/browser/tool-options-inventory.mjs
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { open, start, click, sleep, SHOTS } from "./lib.mjs";

const { browser, page } = await open({ init: () => { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } });
await page.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => r.abort());
await page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
await start(page);

/** The tools of the 3D menus (their leaves), by path. */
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
  walk(window.sg.app.mainTools(), []);
  return out;
});

/** The box everything is opened on (Create › Basic solids › Box, its dialog's OK). */
await page.evaluate(() => window.sg.run("Box"));
await sleep(800);
await click(page, page.locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
await page.evaluate(() => window.sg.idle());
await sleep(500);
const base = await page.evaluate(() => window.sg.state().steps);
const body = await page.evaluate(() => window.sg.bodies()[0].id);
const topFace = await page.evaluate((id) => {
  const v = (p) => (Array.isArray(p) ? p : [p.x, p.y, p.z]);
  return window.sg.faces(id).findIndex((f) => f.normal && v(f.normal)[2] > 0.99);
}, body);

const what = () =>
  page.evaluate(() => {
    const vis = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
    const panel = window.sg.panel();
    const dialogs = [...document.querySelectorAll(".dialog")].filter(vis).map((d) => ({
      title: (d.querySelector(".panel-title, .dialog-title, h2")?.textContent ?? d.innerText.split("\n")[0]).trim(),
      fields: [...d.querySelectorAll("label, .field, .dialog-row")].filter(vis).map((l) => {
        const sel = l.querySelector("select");
        const inp = l.querySelector("input");
        const kind = sel ? "select" : inp ? inp.type || "text" : "";
        return { label: l.innerText.split("\n")[0].trim().slice(0, 60), kind, options: sel ? [...sel.options].map((o) => o.textContent.trim()) : [] };
      }).filter((f) => f.kind),
      seg: [...d.querySelectorAll(".seg, .seg-setting")].filter(vis).map((s) => [...s.querySelectorAll("button")].map((b) => b.innerText.trim())),
    }));
    const s = window.sg.state();
    return { tool: s.tool, panel, dialogs, hint: s.hint ?? "", line: [...document.querySelectorAll(".sn-line")].filter(vis).map((n) => n.innerText.replace(/\s+/g, " ").trim()).join(" | ").slice(0, 300) };
  });

const out = [];
for (const [i, t] of tools.entries()) {
  // As the tool asks: the top face picked (most of them start from a face, or take its body).
  await page.evaluate(([id, f]) => window.sg.select(window.sg.sel.face(id, f)), [body, topFace]);
  await sleep(150);
  const said = await page.evaluate((p) => window.sg.run(p), t.path);
  await sleep(900);
  // (A tool that waits for a tap - "Extrude (tap a face)": the top face tapped, as a person would.)
  if ((await page.evaluate(() => window.sg.state().tool)) === "select" && !(await page.locator(".dialog:visible").count())) {
    const at = await page.evaluate(([id, f]) => {
      const v = (p) => (Array.isArray(p) ? p : [p.x, p.y, p.z]);
      const c = v(window.sg.faces(id)[f].center);
      const cm = window.sg.app.view.cam;
      const cam = cm.ortho ? cm.orthoCam : cm.persp;
      cam.updateMatrixWorld();
      const p = cam.position.clone().set(c[0], c[1], c[2]).project(cam);
      const r = document.querySelector("canvas#view").getBoundingClientRect();
      return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
    }, [body, topFace]);
    await page.mouse.click(at.x, at.y);
    await sleep(1000);
  }
  let w = null;
  try {
    w = await what();
  } catch (e) {
    w = { error: String(e.message ?? e).slice(0, 200) };
  }
  out.push({ n: i + 1, ...t, said: typeof said === "string" ? said.slice(0, 120) : "", ...w });
  // Back as it was: the tool left, windows closed, steps taken back.
  await page.evaluate(() => window.sg.cancel()).catch(() => {});
  for (let k = 0; k < 3; k++) {
    await page.keyboard.press("Escape");
    await sleep(80);
  }
  for (const sel of [".dialog:visible .library-close", ".dialog:visible button:has-text('Anuluj')", ".dialog:visible button:has-text('Zamknij')"]) {
    const x = page.locator(sel).first();
    if (await x.count()) await x.click({ timeout: 1000 }).catch(() => {});
  }
  // (A page over the whole screen - 2D design, a drawing sheet - left by reloading.)
  const steps = await page.evaluate(() => window.sg.state().steps).catch(() => -1);
  if (steps < 0 || (await page.locator("svg.d2-svg:visible, .bim-sheet:visible").count())) {
    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
    await start(page);
  }
  for (let k = 0; k < 10 && (await page.evaluate(() => window.sg.state().steps)) > base; k++) {
    await page.keyboard.press("Control+z");
    await sleep(400);
  }
  await page.evaluate(() => window.sg.select());
  if ((i + 1) % 20 === 0) console.log(`${i + 1} of ${tools.length}`);
}
writeFileSync(join(SHOTS, "tool-options-inventory.json"), JSON.stringify(out, null, 1));
const withOptions = out.filter((x) => (x.panel?.rows ?? []).some((r) => ["choice", "toggle", "number", "slider", "chips"].includes(r.type)) || (x.dialogs ?? []).some((d) => d.fields.length || d.seg.length));
console.log(`tools ${out.length}, with options ${withOptions.length}`);
await browser.close();
