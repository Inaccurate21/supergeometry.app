/**
 * Reports 28 and 27: 2D design's command line as a hand uses it - ZOOMFACTOR typed there sets how far a notch of the
 * wheel zooms (the slider in Settings shows it, a reload keeps it, 2D and 3D follow it), and what is typed brings a
 * list of the commands that fit, chosen by the arrows, Tab, Enter or a click.
 * Real mouse and keyboard only; what happened is read off the page.
 *
 *   node tests/browser/cmdline.real.mjs
 */
import { open, start, start2D, suite, click, sleep, check, d2, cmd, idle, toScreen } from "./lib.mjs";
import { pixels } from "./png.mjs";

const { browser, page, errors } = await open();
const t = suite("cmdline");
t.use(page);
await start2D(page);

const asking = async () => (await d2(page)).ask;
const said = async () => (await d2(page)).msgs.join(" | ");
/** The command line's own words while a tool asks (the question is its placeholder). */
const lineAsks = () => page.evaluate(() => document.querySelector(".d2-cmd-in")?.getAttribute("placeholder") ?? "");

/** How far one notch of the wheel zooms the drawing: the scale after over the scale before. */
const zoom2D = async () => {
  const k = () => page.evaluate(() => Number(/matrix\(([^ ,)]+)/.exec(document.querySelector("svg.d2-svg").children[1].getAttribute("transform"))[1]));
  const [x, y] = await toScreen(page, 30, 30);
  await page.mouse.move(x, y);
  const a = await k();
  await page.mouse.wheel(0, -100);
  await sleep(300);
  const b = await k();
  await page.mouse.wheel(0, 100);
  await sleep(300);
  return b / a;
};
/** How wide the body shows on the picture: the longest run of its own grey along any row. */
const bodyWidth = async () => {
  const img = await pixels(page, { x: 300, y: 120, width: 1000, height: 660 });
  let width = 0;
  for (let y = 0; y < img.height; y += 2) {
    let run = 0;
    for (let x = 0; x < img.width; x++) {
      const [r, g, b] = img.at(x, y);
      run = r > 105 && r < 215 && Math.abs(r - g) < 14 && b - r > 2 && b - r < 30 ? run + 1 : 0;
      if (run > width) width = run;
    }
  }
  return width;
};
const zoom3D = async () => {
  await page.mouse.move(890, 470);
  const a = await bodyWidth();
  await page.mouse.wheel(0, -100);
  await sleep(900);
  const b = await bodyWidth();
  await page.mouse.wheel(0, 100);
  await sleep(900);
  return b / a;
};
/** What the slider in More → App settings → Controls → Mouse shows (the window opened and closed by real clicks). */
const sliderShows = async () => {
  await click(page, page.locator("button.text-btn", { hasText: "Więcej" }).first());
  await sleep(300);
  await click(page, page.getByText("Ustawienia aplikacji", { exact: false }).first());
  await sleep(400);
  await click(page, page.locator(".app-settings .aps-tab", { hasText: "Sterowanie" }));
  await sleep(200);
  await click(page, page.locator(".app-settings .pop-row.pop-nav", { hasText: "Mysz" }).first());
  await sleep(300);
  const row = page.locator(".app-settings .slider-row").filter({ hasText: "Powiększenie na skok kółka" });
  check((await row.count()) === 1, 'no "zoom per notch" slider in Settings → Controls → Mouse');
  const v = Number(await row.locator("input[type=range]").inputValue());
  const text = (await row.innerText()).replace(/\s+/g, " ");
  await click(page, ".app-settings .library-close");
  await sleep(300);
  return { v, text };
};
const verb = (name) => page.locator("button.sn-verb", { hasText: name }).first();

// ================================================================================ 28: ZOOMFACTOR
const z2 = {};
const z3 = {};
await t.step("28.default", "28: as it comes, a notch of the wheel zooms 2D by its usual step; ZOOMFACTOR asks with the value there is as its default", async () => {
  await cmd(page, "L", "0,0", "60,60", "");
  await idle(page);
  z2.def = await zoom2D();
  check(z2.def > 1.12 && z2.def < 1.21, `a notch at 50 zooms by ×${z2.def.toFixed(3)} (about ×1.162 was to be)`);
  await cmd(page, "ZOOMFACTOR");
  const q = await asking();
  const line = await lineAsks();
  check(/Powiększenie na skok kółka/.test(q) && /<50>/.test(q), `the question: "${q}"`);
  check(/<50>/.test(line), `the command line's own words: "${line}"`);
  check(!/Zoom per notch|3 to 100/.test(q), `the question is not in Polish: "${q}"`);
  return `×${z2.def.toFixed(3)} a notch · asks "${q}"`;
});
await t.step("28.set", "28: 20 typed and Enter - said back, and a notch of the wheel zooms 2D less at once", async () => {
  await cmd(page, "20");
  await sleep(200);
  check(!(await d2(page)).asking, `still asking: "${await asking()}"`);
  check(/Powiększenie na skok kółka: 20/.test(await said()), `not said back: ${await said()}`);
  z2.at20 = await zoom2D();
  check(z2.at20 > 1.03 && z2.at20 < 1.09 && z2.at20 < z2.def - 0.05, `a notch at 20 zooms by ×${z2.at20.toFixed(3)} (about ×1.062 was to be; ×${z2.def.toFixed(3)} at 50)`);
  return `×${z2.at20.toFixed(3)} a notch at 20`;
});
await t.step("28.alias", "28: ZF is its short name; Enter alone keeps the value; a number out of 3 to 100 is refused in words and asked again", async () => {
  await cmd(page, "ZF");
  check(/<20>/.test(await asking()), `ZF asks: "${await asking()}"`);
  await cmd(page, "");
  check(!(await d2(page)).asking, "Enter did not end it");
  check(Math.abs((await zoom2D()) - z2.at20) < 0.01, "Enter changed the value");
  await cmd(page, "ZF", "250");
  check((await d2(page)).asking && /musi być od 3 do 100/.test(await said()), `250: asking ${(await d2(page)).asking}, said: ${await said()}`);
  await cmd(page, "20");
  check(!(await d2(page)).asking, "20 after the refusal was not taken");
});
await t.step("28.esc", "28: Esc at the question changes nothing", async () => {
  await cmd(page, "ZOOMFACTOR");
  await click(page, ".d2-cmd-in");
  await page.keyboard.type("77", { delay: 15 });
  await page.keyboard.press("Escape");
  await sleep(150);
  await idle(page);
  check(!(await d2(page)).asking, "still asking after Esc");
  check(Math.abs((await zoom2D()) - z2.at20) < 0.01, `Esc changed the zoom: ×${(await zoom2D()).toFixed(3)}`);
});
await t.step("28.settings", "28: the slider in Settings shows 20", async () => {
  await click(page, ".d2-bar .mode-3d");
  await sleep(600);
  const s = await sliderShows();
  check(s.v === 20, `the slider is at ${s.v}: "${s.text}"`);
  return s.text;
});
await t.step("28.3d", "28: in 3D a notch zooms by the smaller step too", async () => {
  await click(page, verb("Utwórz"));
  await sleep(400);
  await click(page, verb("Bryły podstawowe"));
  await sleep(400);
  await click(page, verb("Prostopadłościan"));
  await sleep(900);
  await click(page, page.locator(".dialog .text-btn.primary").last());
  await sleep(3500);
  check((await bodyWidth()) > 80, `no body on the picture (its widest run: ${await bodyWidth()}px)`);
  z3.at20 = await zoom3D();
  check(z3.at20 > 1.02 && z3.at20 < 1.1, `3D: a notch at 20 zooms by ×${z3.at20.toFixed(3)} (about ×1.06 was to be)`);
  return `×${z3.at20.toFixed(3)} a notch at 20`;
});
await t.step("28.reload", "28: the page loaded again - the value is still 20 (the slider, the question's default, the wheel)", async () => {
  await page.reload();
  await start(page);
  const s = await sliderShows();
  check(s.v === 20, `after the reload the slider is at ${s.v}`);
  await click(page, ".mode-2d");
  await page.waitForSelector("svg.d2-svg", { state: "visible", timeout: 10000 });
  await sleep(500);
  await cmd(page, "ZOOMFACTOR");
  check(/<20>/.test(await asking()), `after the reload it asks: "${await asking()}"`);
  await cmd(page, "50");
  await sleep(200);
  await cmd(page, "L", "0,0", "60,60", "");
  await idle(page);
  const back = await zoom2D();
  check(Math.abs(back - z2.def) < 0.02, `put back to 50, a notch zooms by ×${back.toFixed(3)} (×${z2.def.toFixed(3)} before)`);
  await click(page, ".d2-bar .mode-3d");
  await sleep(500);
  const s2 = await sliderShows();
  check(s2.v === 50, `the slider after ZOOMFACTOR 50: ${s2.v}`);
  await click(page, ".mode-2d");
  await sleep(600);
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
