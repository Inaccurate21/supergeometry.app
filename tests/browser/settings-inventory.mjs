/**
 * The list of the app's settings for TESTY-2.md (not a test): More › App settings, every section and every page in
 * it (the › rows), and the gear's drawing settings - each row's label, its kind (switch, choice, buttons in a row,
 * slider, page, button) and its choices. Written to test-shots/settings-inventory.json.
 *
 *   node tests/browser/settings-inventory.mjs
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { open, start, click as click0, sleep, SHOTS } from "./lib.mjs";
/** A click that may find the row covered (a page that opens a window of its own): noted, skipped. */
const skipped = [];
const click = async (p, l) => { try { await click0(p, l); return true; } catch (e) { skipped.push(String(e.message).slice(0, 120)); return false; } };

const { browser, page } = await open();
await start(page);

/** The rows in `sel` now, as a person reads them. */
const rows = (sel) =>
  page.evaluate((sel) => {
    const host = document.querySelector(sel);
    if (!host) return [];
    const out = [];
    let head = "";
    for (const e of host.querySelectorAll(".pop-heading, .panel-heading, h3, .pop-row, .seg-setting, .radial-look-row")) {
      if (e.closest(".seg-setting") && e !== e.closest(".seg-setting")) continue;
      const c = e.classList;
      const txt = (n) => (n?.innerText ?? "").replace(/\s+/g, " ").trim();
      if (c.contains("pop-heading") || c.contains("panel-heading") || e.tagName === "H3") { head = txt(e); continue; }
      if (c.contains("pop-back")) continue;
      let kind = "button", label = txt(e), choices = [];
      if (c.contains("toggle-row")) { kind = "switch"; label = txt(e.querySelector("span")); }
      else if (c.contains("slider-row")) { kind = "slider"; label = txt(e.querySelector("span")); }
      else if (c.contains("pop-nav")) { kind = "page"; label = txt(e.querySelector("span")); }
      else if (c.contains("choice-row")) kind = "choice";
      else if (c.contains("scale-row")) { kind = "size"; label = txt(e.querySelector("span")); }
      else if (c.contains("seg-setting") || c.contains("radial-look-row")) {
        kind = "buttons";
        choices = [...e.querySelectorAll(".seg-btn")].map((b) => txt(b));
        label = txt(e).replace(choices.join(" "), "").trim() || txt(e.firstElementChild);
      }
      out.push({ head, kind, label, choices });
    }
    return out;
  }, sel);

const out = { app: [], drawing: [] };
// More › App settings.
await click(page, page.locator("button.text-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first());
await sleep(400);
await click(page, page.locator(".menu button:visible", { hasText: /^Ustawienia aplikacji/ }).first());
await sleep(600);
const tabs = page.locator(".app-settings .aps-tab");
const nTabs = await tabs.count();
for (let i = 0; i < nTabs; i++) {
  await click(page, tabs.nth(i));
  await sleep(300);
  const tab = (await tabs.nth(i).innerText()).trim();
  const top = await rows(".app-settings .aps-body");
  for (const r of top) out.app.push({ section: tab, page: "", ...r });
  // Each page (›) in it, and back.
  const pages = top.filter((r) => r.kind === "page" && !/Skróty klawiszowe/.test(r.label)).map((r) => r.label);
  for (const p of pages) {
    const nav = page.locator(".app-settings .aps-body .pop-nav", { hasText: p }).first();
    if (!(await nav.count())) continue;
    await click(page, nav);
    await sleep(400);
    for (const r of await rows(".app-settings .aps-body")) out.app.push({ section: tab, page: p, ...r });
    // Pages within the page (the S Pen's), one level more.
    const inner = (await rows(".app-settings .aps-body")).filter((r) => r.kind === "page" && !/Skróty klawiszowe/.test(r.head)).map((r) => r.label);
    for (const q of inner) {
      const n2 = page.locator(".app-settings .aps-body .pop-nav", { hasText: q }).first();
      if (!(await n2.count())) continue;
      await click(page, n2);
      await sleep(400);
      for (const r of await rows(".app-settings .aps-body")) out.app.push({ section: tab, page: `${p} › ${q}`, ...r });
      await page.evaluate(() => document.querySelector(".app-settings .aps-body")?.scrollTo(0, 0));
      const b2 = page.locator(".app-settings .aps-body .pop-back").first();
      if (await b2.count()) { await click(page, b2); await sleep(300); }
    }
    await page.evaluate(() => document.querySelector(".app-settings .aps-body")?.scrollTo(0, 0));
    const back = page.locator(".app-settings .aps-body .pop-back").first();
    if (await back.count()) { await click(page, back); await sleep(300); }
    else { await click(page, tabs.nth(i)); await sleep(300); }
  }
}
await page.keyboard.press("Escape");
await sleep(400);
writeFileSync(join(SHOTS, "settings-inventory.json"), JSON.stringify(out, null, 1));
const by = {};
for (const r of out.app) by[r.section] = (by[r.section] ?? 0) + 1;
console.log(`skipped ${skipped.length}:`, skipped.join(" || "));
console.log(`app settings ${out.app.length}:`, JSON.stringify(by));
await browser.close();
