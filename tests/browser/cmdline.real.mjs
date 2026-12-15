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

// ================================================================================ 27: the list of what fits
/** The list over the command line as it shows: its rows (name | short names | name in Polish | lit | has a picture), or null. */
const list = () =>
  page.evaluate(() => {
    const l = document.querySelector(".d2-cmd-sug");
    if (!l || l.hidden || !l.getClientRects().length) return null;
    return [...l.children].map((b) => ({
      name: b.querySelector(".d2-sug-name")?.textContent ?? "",
      short: b.querySelector(".d2-sug-short")?.textContent ?? "",
      label: b.querySelector(".d2-sug-label")?.textContent ?? "",
      on: b.classList.contains("on"),
      icon: !!b.querySelector(".d2-sug-ico svg"),
    }));
  });
const type = async (words) => {
  await click(page, ".d2-cmd-in");
  await page.keyboard.type(words, { delay: 25 });
  await sleep(200);
};
const boxOf = (sel) => page.evaluate((s) => (({ left, top, right, bottom }) => ({ left, top, right, bottom }))(document.querySelector(s).getBoundingClientRect()), sel);
const lines = async () => (await d2(page)).ents.filter((e) => /^M[^LAC]+L[^LAC]+$/.test(e.d)).length;
const clear = async () => {
  await idle(page);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await sleep(150);
  await idle(page);
};

await t.step("27.tr", "27: tr typed - TRIM is the first of the list, with its picture, its short name and its Polish name; the list is over the line, inside the screen; Enter starts Trim", async () => {
  await clear();
  await type("tr");
  const l = await list();
  check(l && l.length > 1, "no list after tr was typed");
  check(l[0].name === "TRIM" && l[0].on && l[0].icon && /\bTR\b/.test(l[0].short) && l[0].label === "Przytnij", `the first row: ${JSON.stringify(l[0])}`);
  const a = await boxOf(".d2-cmd-sug");
  const c = await boxOf(".d2-cmd");
  check(a.bottom <= c.top && a.top >= 0 && a.left >= 0 && a.right <= 1600, `the list ${JSON.stringify(a)} against the line ${JSON.stringify(c)}`);
  await page.keyboard.press("Enter");
  await sleep(300);
  check((await list()) === null, "the list stayed after Enter");
  check(/Przytnij/.test(await asking()), `Trim is not at work: "${await asking()}"`);
  return `${l.length} rows: ${l.map((r) => r.name).join(", ")}`;
});
await t.step("27.cir", "27: cir typed, the arrow down to the second row, Tab - that one starts", async () => {
  await idle(page);
  await type("cir");
  const l = await list();
  check(l && l[0].name === "CIRCLE" && l[1]?.name === "CIRCLE2P", `the list: ${JSON.stringify(l?.map((r) => r.name))}`);
  await page.keyboard.press("ArrowDown");
  await sleep(120);
  const m = await list();
  check(m[1].on && !m[0].on, "the arrow did not light the second row");
  await page.keyboard.press("Tab");
  await sleep(300);
  check((await list()) === null, "the list stayed after Tab");
  check(/średnicy/.test(await asking()), `the circle by two points is not at work: "${await asking()}"`);
  check((await d2(page)).focus.includes("d2-cmd-in"), "the line lost the keys");
  await page.keyboard.press("ArrowUp");
  await sleep(100);
  await page.keyboard.press("ArrowUp");
  await sleep(100);
});
await t.step("27.option", "27: with Line asking for its next point, z brings its option Zamknij first; Esc puts the list away and Line stays; z and Enter then closes the shape", async () => {
  await clear();
  await cmd(page, "L", "0,0", "50,0", "50,40");
  await type("z");
  const l = await list();
  check(l && l[0].name === "Zamknij" && l[0].label === "opcja", `the first row: ${JSON.stringify(l?.[0])}`);
  check(l.some((r) => r.name === "ZOOM"), "commands are not offered beside the option");
  await page.keyboard.press("Escape");
  await sleep(200);
  check((await list()) === null, "Esc did not put the list away");
  check((await d2(page)).asking && /Następny punkt/.test(await asking()), `Line is no longer asking: "${await asking()}"`);
  check((await d2(page)).focus.includes("d2-cmd-in"), "the line lost the keys");
  check((await page.locator(".d2-cmd-in").inputValue()) === "", "what was typed stayed after Esc");
  await type("z");
  await page.keyboard.press("Enter");
  await sleep(300);
  await idle(page);
  check((await lines()) === 3, `the shape was to be closed (three lines): ${await lines()}`);
});
await t.step("27.click", "27: a row of the list clicked starts that command; an option clicked answers the question", async () => {
  await clear();
  await type("rec");
  const row = page.locator('.d2-sug-row[data-name="RECTANG"]');
  check((await row.count()) === 1, `no row for the rectangle: ${JSON.stringify((await list())?.map((r) => r.name))}`);
  await click(page, row);
  await sleep(300);
  check((await list()) === null, "the list stayed after the click");
  check(/narożnik/i.test(await asking()), `the rectangle is not at work: "${await asking()}"`);
  await idle(page);
  await cmd(page, "L", "0,0", "50,0", "50,40");
  await type("za");
  await click(page, page.locator(".d2-sug-row.opt").first());
  await sleep(300);
  await idle(page);
  check((await lines()) === 3, `the option clicked was to close the shape: ${await lines()} lines`);
});
await t.step("27.enter", "27: Enter with no arrow moved - a whole short name runs as typed (l: Line, though more is listed); a part of a name runs the first row (lin: Line)", async () => {
  await clear();
  await type("l");
  check((await list()).length > 1, "l lists one command only");
  await page.keyboard.press("Enter");
  await sleep(300);
  check((await d2(page)).tool === "Linia", `l + Enter: the tool is "${(await d2(page)).tool}"`);
  await idle(page);
  await type("offs");
  check((await list())[0].name === "OFFSET", `offs: the first is ${(await list())[0].name}`);
  await page.keyboard.press("Enter");
  await sleep(300);
  check(/odsunięcia|Obiekty do odsunięcia/i.test(await asking()), `offs + Enter: "${await asking()}"`);
  await idle(page);
});
await t.step("27.points", "27: a point or a number typed brings no list and is taken as before", async () => {
  await clear();
  await cmd(page, "L");
  await type("10,20");
  check((await list()) === null, "a list for a point typed");
  await page.keyboard.press("Enter");
  await sleep(150);
  await type("@30<0");
  check((await list()) === null, "a list for a relative point typed");
  await page.keyboard.press("Enter");
  await sleep(150);
  await idle(page);
  const e = (await d2(page)).ents;
  check(e.length === 1 && /M\s*10[ ,]+-?20/.test(e[0].d), `the line typed: ${JSON.stringify(e.map((x) => x.d))}`);
});
await t.step("27.lately", "27: of those that fit alike, the one used lately is higher; on an empty line the arrow up brings back what was typed before", async () => {
  await clear();
  await type("ci");
  const before = (await list()).map((r) => r.name);
  check(before[0] === "CIRCLE2P", `the circle by two points was used a moment ago and is not first: ${before.join(", ")}`);
  await click(page, page.locator('.d2-sug-row[data-name="CIRCLE3P"]'));
  await sleep(300);
  await idle(page);
  await type("ci");
  const after = (await list()).map((r) => r.name);
  check(after[0] === "CIRCLE3P" && after[1] === "CIRCLE2P", `after the circle by three points was used: ${after.join(", ")}`);
  await page.keyboard.press("Escape");
  await sleep(150);
  await page.keyboard.press("ArrowUp");
  await sleep(150);
  const back = await page.locator(".d2-cmd-in").inputValue();
  check(back === "CIRCLE3P", `the arrow up on an empty line gave "${back}"`);
  await page.keyboard.press("ArrowUp");
  await sleep(120);
  const older = await page.locator(".d2-cmd-in").inputValue();
  check(older && older !== back, `the arrow up again gave "${older}"`);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await sleep(120);
  check((await page.locator(".d2-cmd-in").inputValue()) === "", "the arrow down past the latest did not empty the line");
  await page.keyboard.press("Escape");
  await idle(page);
  return `before: ${before.slice(0, 3).join(", ")} · after: ${after.slice(0, 3).join(", ")}`;
});
await t.step("27.narrow", "27: in a narrow window the list still fits the screen and stays over the line", async () => {
  await page.setViewportSize({ width: 760, height: 700 });
  await sleep(500);
  try {
    check(await page.locator(".d2-cmd-in").isVisible(), "no command line in a 760 px window");
    await type("m");
    const l = await list();
    check(l && l.length >= 5, "no list in the narrow window");
    const a = await boxOf(".d2-cmd-sug");
    const c = await boxOf(".d2-cmd");
    check(a.left >= 0 && a.right <= 760 && a.top >= 0 && a.bottom <= c.top, `the list ${JSON.stringify(a)} against the line ${JSON.stringify(c)} in 760 × 700`);
    const lit = await page.evaluate(() => { const r = document.querySelector(".d2-sug-row.on").getBoundingClientRect(), l = document.querySelector(".d2-cmd-sug").getBoundingClientRect(); return r.top >= l.top - 1 && r.bottom <= l.bottom + 1; });
    check(lit, "the row lit is not in sight");
    for (let i = 0; i < 7; i++) await page.keyboard.press("ArrowDown");
    await sleep(150);
    const seen = await page.evaluate(() => { const r = document.querySelector(".d2-sug-row.on").getBoundingClientRect(), l = document.querySelector(".d2-cmd-sug").getBoundingClientRect(); return r.top >= l.top - 1 && r.bottom <= l.bottom + 1; });
    check(seen, "the last row, lit by the arrows, is out of sight");
    await page.keyboard.press("Escape");
  } finally {
    await page.setViewportSize({ width: 1600, height: 900 });
    await sleep(400);
    await idle(page);
  }
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
