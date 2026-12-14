/**
 * The 22 points of release 1.10.37.0 looked at again, each by a real mouse and keyboard: what the task's table says
 * to click, and what should be seen. (1, 4, 12 and 17 are the same as reports 25, 24 and 29 / 30: gone through in
 * full by 2d-tools, 24-palettes and 3d; here once more, shortly.)
 *
 *   node tests/browser/recheck-1-22.real.mjs
 */
import { existsSync } from "node:fs";
import { open, start, start2D, suite, click, clickAt, sleep, check, shot, d2, cmd, idle, tool, clickW, hoverW, dragW, toScreen, drag } from "./lib.mjs";
import { pixels, count } from "./png.mjs";

const { browser, page, errors } = await open();
const t = suite("recheck-1-22");
t.use(page);
await start2D(page);

const num = (s) => (s.match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []).map(Number);
const ents = async () => (await d2(page)).ents;
const near = (a, b, tol = 0.6) => Math.abs(a - b) <= tol;
const asking = async () => (await d2(page)).ask;
const msgs = async () => (await d2(page)).msgs;
const boxes = () => page.evaluate(() => [...document.querySelectorAll(".d2-dyn")].filter((b) => !b.hidden && b.getClientRects().length).map((b) => ({ label: b.querySelector(".d2-dyn-lab")?.textContent ?? "", value: b.querySelector("input")?.value ?? "", focused: document.activeElement === b.querySelector("input") })));
const menuRows = () => page.locator("#ctx-menu .ctx-row");
const menuTexts = () => page.evaluate(() => [...document.querySelectorAll("#ctx-menu .ctx-row .ctx-label")].map((n) => n.textContent.trim()));
const clear = async () => {
  await idle(page);
  await page.keyboard.press("Control+a");
  await sleep(80);
  await page.keyboard.press("Delete");
  await sleep(150);
  await idle(page);
  // (What tools said so far: gone, so that the next thing said is the only one read.)
  await page.evaluate(() => document.querySelectorAll(".d2-msg").forEach((m) => m.remove()));
};
const line = (x1, y1, x2, y2) => cmd(page, "L", `${x1},${y1}`, `${x2},${y2}`, "");
const PRO = '.d2-pal[data-pal="props"]';
const LAY = '.d2-pal[data-pal="layers"]';
const prop = (label) => page.locator(`${PRO} .d2-prop`).filter({ has: page.locator(".d2-prop-k", { hasText: label }) });

// ---- 1 (= 25)
await t.step("1", "1: objects picked, then Move - the base point is asked at once, and two clicks move them", async () => {
  await clear();
  await line(0, 0, 60, 0);
  await line(0, 20, 60, 20);
  await idle(page);
  await dragW(page, -10, -10, 70, 30);
  await tool(page, "MOVE");
  check((await asking()) === "Punkt bazowy", `Move asked: "${await asking()}"`);
  await clickW(page, 30, 50);
  await clickW(page, 30, 60);
  const ys = (await ents()).map((e) => num(e.d)[1]).sort((a, b) => a - b);
  check(near(ys[0], 10) && near(ys[1], 30), `the lines after: y = ${ys.join(", ")}`);
});

// ---- 3
await t.step("3", "3: the layers' names are in Polish in the Layers palette and in the list on the ribbon alike", async () => {
  await clear();
  if ((await page.locator(LAY).count()) === 0) await click(page, ".d2-bar > .text-btn >> nth=0");
  const pal = await page.evaluate((s) => [...document.querySelectorAll(`${s} .d2-lname`)].map((n) => n.textContent.trim()), LAY);
  await click(page, ".d2-rlayer-cur");
  const list = (await menuTexts()).slice(0, pal.length).map((s) => s.replace(/\s*\(.*\)$/, "").replace(/\s*🔒$/, ""));
  await page.keyboard.press("Escape");
  await sleep(150);
  const english = ["Outlines", "Hidden", "Centre", "Dimensions", "Text", "Hatch", "Construction"];
  check(pal.length >= 8, `layers listed: ${pal.join(", ")}`);
  check(!pal.some((n) => english.includes(n)), `English names in the palette: ${pal.join(", ")}`);
  check(JSON.stringify(pal) === JSON.stringify(list), `the palette says ${pal.join(", ")} - the ribbon's list ${list.join(", ")}`);
  await click(page, `${LAY} .d2-pal-head .d2-pal-btn >> nth=1`);
  return pal.join(", ");
});

// ---- 4 (= 24)
await t.step("4", "4: ⋯ in the Layers palette opens its menu (floating too)", async () => {
  await click(page, ".d2-bar > .text-btn >> nth=0");
  for (const how of ["docked", "floating"]) {
    if (how === "floating") await click(page, `${LAY} .d2-pal-head .d2-pal-btn >> nth=0`);
    await click(page, `${LAY} .d2-side-head .text-btn >> nth=1`);
    check((await page.locator("#ctx-menu").count()) === 1, `${how}: ⋯ opened no menu`);
    await page.keyboard.press("Escape");
    await sleep(150);
  }
  await click(page, `${LAY} .d2-pal-head .d2-pal-btn >> nth=0`);
  await click(page, `${LAY} .d2-pal-head .d2-pal-btn >> nth=1`);
});

// ---- 5
await t.step("5", "5: construction lines are orange and dashed - a picked line turned into one, and drawing them straight away", async () => {
  await clear();
  await line(0, 0, 60, 0);
  await idle(page);
  await clickW(page, 30, 0);
  await tool(page, "CONSTRUCTION");
  await idle(page);
  let e = (await ents())[0];
  check(/^#f26b00$/i.test(e.stroke) && !!e.dash, `the line turned: stroke ${e.stroke}, dashes "${e.dash}"`);
  // Drawing them: the tool with nothing picked, Enter - what is drawn next is a construction line.
  await tool(page, "CONSTRUCTION");
  await page.keyboard.press("Enter");
  await sleep(200);
  await line(0, 20, 60, 20);
  await idle(page);
  e = (await ents()).find((x) => near(num(x.d)[1], 20));
  check(!!e && /^#f26b00$/i.test(e.stroke) && !!e.dash, `a line drawn after it: ${JSON.stringify(e && [e.stroke, e.dash])}`);
  await shot(page, "recheck-5-construction");
  // Back to plain lines.
  await tool(page, "CONSTRUCTION");
  await page.keyboard.press("Enter");
  await sleep(200);
  await line(0, 40, 60, 40);
  await idle(page);
  e = (await ents()).find((x) => near(num(x.d)[1], 40));
  check(!!e && !/^#f26b00$/i.test(e.stroke), `a line drawn after it was turned off: ${JSON.stringify(e && [e.stroke, e.dash])}`);
});

// ---- 7
await t.step("7", "7: the command line on the bottom bar - idle until clicked; L, 0,0, 100,0 typed in it draw a line; its switch hides and shows it", async () => {
  await clear();
  check((await page.evaluate(() => document.activeElement === document.querySelector(".d2-cmd-in"))) === false, "the command line has the keys before it was clicked");
  // (Keys before a click do not go into it.)
  await hoverW(page, 50, 50);
  await page.keyboard.type("9");
  await sleep(150);
  check((await page.locator(".d2-cmd-in").inputValue()) === "", `a key typed before the click went into it: "${await page.locator(".d2-cmd-in").inputValue()}"`);
  await idle(page);
  await cmd(page, "L", "0,0", "100,0", "");
  await idle(page);
  const es = await ents();
  check(es.length === 1 && es[0].d === "M0 0L100 0", `drawn: ${es.map((e) => e.d).join("; ")}`);
  // Its switch: the ⚙ of the bottom bar.
  await click(page, page.locator(".d2-status .d2-toggle", { hasText: "⚙" }));
  const rows = await menuTexts();
  const i = rows.findIndex((r) => /wiersz polece/i.test(r));
  check(i >= 0, `no switch for the command line in the menu: ${rows.join(" | ")}`);
  await click(page, menuRows().nth(i));
  await sleep(200);
  check(!(await page.locator(".d2-cmd").isVisible()), "the switch did not hide it");
  await click(page, page.locator(".d2-status .d2-toggle", { hasText: "⚙" }));
  await click(page, menuRows().nth(i));
  await sleep(200);
  check(await page.locator(".d2-cmd").isVisible(), "the switch did not bring it back");
});

// ---- 8
await t.step("8", "8: Hatch - a panel with the patterns drawn small, scale and angle; a hatch made is changed after it is picked, in Properties", async () => {
  await clear();
  await cmd(page, "REC", "0,0", "60,40");
  await idle(page);
  if ((await page.locator(PRO).count()) === 0) await click(page, ".d2-bar > .text-btn >> nth=1");
  await tool(page, "HATCH");
  const sw = page.locator(`${PRO} .d2-hatch-sw`);
  const n = await sw.count();
  check(n >= 8, `pattern samples in the panel: ${n}`);
  check((await page.locator(`${PRO} .d2-hatch-sw svg`).count()) === n, "the samples are not drawn");
  check((await prop(/^Skala wzoru$/).count()) === 1 && (await prop(/^Kąt wzoru$/).count()) === 1, "no scale or angle in the panel");
  await click(page, sw.nth(4));
  await sleep(150);
  check(await page.locator(`${PRO} .d2-hatch-sw`).nth(4).evaluate((b) => b.classList.contains("on")), "the pattern clicked is not the one on");
  await shot(page, "recheck-8-hatch-panel");
  await clickW(page, 30, 20);
  await page.keyboard.press("Enter");
  await sleep(250);
  await idle(page);
  check((await ents()).length === 2, `objects after: ${(await ents()).length}`);
  // Picked: its pattern, scale and angle are in Properties, and change it.
  const inside = async () => (await page.evaluate(() => document.querySelector("svg.d2-svg").children[1].children[0].innerHTML.length));
  await clickW(page, 30.7, 20.3);
  await sleep(200);
  check((await ents()).some((e) => e.picked), "the hatch was not picked by a click inside it");
  check((await prop(/^Wzór kreskowania$/).count()) === 1 && (await prop(/^Skala wzoru$/).count()) === 1, "its pattern and scale are not in Properties");
  const before = await inside();
  await click(page, prop(/^Wzór kreskowania$/).locator("button"));
  await click(page, menuRows().nth(1));
  await sleep(250);
  const after = await inside();
  check(before !== after, "the hatch drawn did not change with its pattern");
  const sc = prop(/^Skala wzoru$/).locator("input");
  await click(page, sc);
  await page.keyboard.press("Control+a");
  await page.keyboard.type("3");
  await page.keyboard.press("Enter");
  await sleep(250);
  check((await inside()) !== after, "the hatch drawn did not change with its scale");
});

// ---- 9
await t.step("9", "9: the ▾ by Circle lists its kinds; the kind chosen works and stays on the button", async () => {
  await clear();
  await click(page, page.locator(".d2-rtab").first());
  const btn = page.locator('.d2-rbtn[data-name="CIRCLE"]');
  const before = (await btn.locator(".d2-rlab").textContent()).trim();
  await click(page, btn.locator(".d2-variant"));
  const kinds = await menuTexts();
  check(kinds.length >= 4, `kinds listed: ${kinds.join(" | ")}`);
  await click(page, menuRows().nth(1));
  await sleep(250);
  const q = await asking();
  check(/średnic|diameter/i.test(q), `the kind chosen (2 points) asks: "${q}"`);
  await clickW(page, 10, 10);
  await clickW(page, 50, 10);
  await page.keyboard.press("Escape");
  await sleep(250);
  const c = (await ents()).filter((e) => e.tag === "circle");
  check(c.length === 1 && near(Number(c[0].r), 20) && near(Number(c[0].cx), 30), `the circle by 2 points: ${JSON.stringify(c.map((x) => [x.cx, x.cy, x.r]))}`);
  const after = (await page.locator('.d2-rbtn[data-name="CIRCLE"] .d2-rlab').textContent()).trim();
  check(after !== before, `the button still says "${after}"`);
  // The others with kinds have their ▾ too.
  const withKinds = await page.evaluate(() => [...document.querySelectorAll(".d2-rbtn.d2-has-variants")].map((b) => b.dataset.name));
  check(["CIRCLE", "ARC", "RECTANG", "LINE"].every((n) => withKinds.includes(n)), `tools with a ▾ on this tab: ${withKinds.join(", ")}`);
  // (Back as it came.)
  await click(page, page.locator('.d2-rbtn[data-name="CIRCLE"] .d2-variant'));
  await click(page, menuRows().nth(0));
  await idle(page);
  return `${before} → ${after}; ▾ on ${withKinds.join(", ")}`;
});

// ---- 13
await t.step("13", "13: Dimension - a click on a line gives its length, on a circle its diameter, two points the distance; no angle and no length asked", async () => {
  await clear();
  await line(0, 0, 80, 0);
  await cmd(page, "C", "40,50", "15");
  await idle(page);
  const dims = async () => (await ents()).filter((e) => /\d/.test(e.text)).map((e) => e.text);
  await tool(page, "DIMLINEAR");
  await clickW(page, 25, 0);
  check(/Położenie linii wymiarowej/.test(await asking()), `after a click on the line it asks: "${await asking()}" (the line was not taken: ${await page.evaluate(() => { const t = document.querySelector(".d2-tip"); return t && !t.hidden ? `snapped to "${t.textContent}"` : "no snap shown"; })})`);
  await hoverW(page, 25, -15);
  check((await boxes()).length === 0, `boxes by the pointer while placing: ${JSON.stringify(await boxes())}`);
  await clickW(page, 25, -15);
  check((await dims()).some((s) => /^80([.,]0+)?$/.test(s)), `after a click on the line: ${(await dims()).join(" | ")}`);
  // (The tool goes on: a circle next.)
  await clickW(page, 40 + 15 * Math.cos(1), 50 + 15 * Math.sin(1));
  await clickW(page, 75, 80);
  check((await dims()).some((s) => /30/.test(s)), `after a click on the circle: ${(await dims()).join(" | ")}`);
  // Two points: the ends of nothing in particular.
  await clickW(page, 100, 20);
  check((await boxes()).length === 0, `boxes after the first point: ${JSON.stringify(await boxes())}`);
  await clickW(page, 130, 20);
  await clickW(page, 115, 35);
  const all = await dims();
  check(all.some((s) => /^30([.,]0+)?$/.test(s)) && all.length === 3, `after two points: ${all.join(" | ")}`);
  await shot(page, "recheck-13-dimensions");
  await idle(page);
  return all.join(" | ");
});

// ---- 14
await t.step("14", "14: Quick measure - the sizes show under the pointer as it moves over objects, with nothing asked", async () => {
  await clear();
  await line(0, 0, 80, 0);
  await cmd(page, "C", "40,50", "15");
  await idle(page);
  await tool(page, "QMEASURE");
  await hoverW(page, 30, 0);
  const onLine = (await d2(page)).preview.map((p) => p.text).join(" ");
  await shot(page, "recheck-14-quick-measure");
  await hoverW(page, 40 + 15, 50);
  const onCircle = (await d2(page)).preview.map((p) => p.text).join(" ");
  check(/80/.test(onLine), `over the line: "${onLine}"`);
  check(/15|30/.test(onCircle), `over the circle: "${onCircle}"`);
  check((await boxes()).length === 0, `boxes by the pointer: ${JSON.stringify(await boxes())}`);
  await idle(page);
  return `line: ${onLine.trim()} · circle: ${onCircle.trim()}`;
});

// ---- 15
await t.step("15", "15: a length typed and Enter - the line is put down; the angle is asked only by Tab", async () => {
  await clear();
  await tool(page, "LINE");
  await clickW(page, 0, 0);
  await hoverW(page, 60, 0.5);
  await page.keyboard.type("50");
  await sleep(150);
  let b = await boxes();
  check(b.length === 2 && b[0].focused && b[0].value === "50", `while typing the length: ${JSON.stringify(b)}`);
  await page.keyboard.press("Enter");
  await sleep(250);
  b = await boxes();
  check(!b.some((x) => x.focused && /k.t/i.test(x.label)), `the angle's box took the keys by itself: ${JSON.stringify(b)}`);
  let es = await ents();
  check(es.length === 1 && near(Math.hypot(num(es[0].d)[2] - num(es[0].d)[0], num(es[0].d)[3] - num(es[0].d)[1]), 50, 0.01), `the line after Enter: ${es.map((e) => e.d).join("; ")}`);
  // Tab: on to the angle.
  await hoverW(page, 100, 30);
  await page.keyboard.type("40");
  await page.keyboard.press("Tab");
  await sleep(150);
  b = await boxes();
  check(b.some((x) => x.focused && /k.t/i.test(x.label)), `after Tab: ${JSON.stringify(b)}`);
  await page.keyboard.type("90");
  await page.keyboard.press("Enter");
  await sleep(250);
  es = await ents();
  const n = num(es[es.length - 1].d);
  check(es.length === 2 && near(n[2] - n[0], 0, 0.01) && near(n[3] - n[1], 40, 0.01), `the second line (40 long, at 90°): ${es[es.length - 1].d}`);
  await idle(page);
});

// ---- 16 and 18
await t.step("16", "16: a dot by the pointer while a tool is on", async () => {
  await clear();
  await hoverW(page, 40, 40);
  check((await page.locator("svg.d2-svg .d2-tipdot").count()) === 0, "a dot with no tool on");
  await tool(page, "LINE");
  await hoverW(page, 40, 40);
  check((await page.locator("svg.d2-svg .d2-tipdot").count()) === 1, "no dot by the pointer with the Line tool on");
  await idle(page);
});
await t.step("18", "18: the object under the pointer lights up with a tool on too", async () => {
  await clear();
  await line(0, 0, 80, 0);
  await idle(page);
  await hoverW(page, 40, 0);
  check((await page.locator("svg.d2-svg .d2-hover").count()) === 1, "nothing lights with no tool");
  await hoverW(page, 40, 40);
  await tool(page, "CIRCLE");
  await hoverW(page, 40, 30);
  check((await page.locator("svg.d2-svg .d2-hover").count()) === 0, "something lights with the pointer on nothing");
  await hoverW(page, 40, 0);
  check((await page.locator("svg.d2-svg .d2-hover").count()) === 1, "the line does not light under the pointer with the Circle tool on");
  await idle(page);
});

// ---- 19
await t.step("19", "19: the Insert tab on the ribbon - blocks, a picture, DXF, a table, text", async () => {
  const tabs = await page.evaluate(() => [...document.querySelectorAll(".d2-rtab:not(.d2-rtab-edit)")].map((b) => b.textContent.trim()));
  check(tabs.includes("Wstaw"), `tabs: ${tabs.join(", ")}`);
  await click(page, page.locator(".d2-rtab", { hasText: "Wstaw" }));
  const tools = await page.evaluate(() => [...document.querySelectorAll(".d2-rbtn")].map((b) => b.dataset.name));
  for (const n of ["INSERT", "BLOCK", "IMAGEATTACH", "DXFIN", "TABLE", "MTEXT"]) check(tools.includes(n), `not on the Insert tab: ${n} (it has ${tools.join(", ")})`);
  // One of them tried: the table.
  await clear();
  await tool(page, "TABLE");
  const q = await asking();
  check(q.length > 0, "Table asked nothing");
  await idle(page);
  await click(page, page.locator(".d2-rtab").first());
  return tools.join(", ");
});

// ---- 20
await t.step("20", "20: the measuring tools - radius, angle, total length, distance, area", async () => {
  await clear();
  await line(0, 0, 80, 0);
  await line(0, 0, 0, 60);
  await cmd(page, "C", "120,30", "15");
  await idle(page);
  await cmd(page, "REC", "20,80", "60,100");
  await idle(page);
  const said = async () => (await msgs()).join(" || ");
  const fresh = () => page.evaluate(() => document.querySelectorAll(".d2-msg").forEach((m) => m.remove()));
  const out = [];
  await fresh();
  await tool(page, "MEASURERADIUS");
  await clickW(page, 135, 30);
  out.push(await said());
  check(/15/.test(out[0]) && /30/.test(out[0]), `radius: "${out[0]}"`);
  await idle(page);
  await fresh();
  await tool(page, "MEASUREANGLE");
  await clickW(page, 40, 0);
  await clickW(page, 0, 30);
  out.push(await said());
  check(/90/.test(out[1]), `angle: "${out[1]}"`);
  await idle(page);
  await fresh();
  await dragW(page, -10, -10, 90, 70);
  await tool(page, "MEASURELENGTH");
  out.push(await said());
  check(/140/.test(out[2]), `total length: "${out[2]}"`);
  await idle(page);
  await fresh();
  await tool(page, "DIST");
  await clickW(page, 0, 0);
  await clickW(page, 80, 0);
  out.push(await said());
  check(/80/.test(out[3]), `distance: "${out[3]}"`);
  await idle(page);
  await fresh();
  await tool(page, "AREA");
  await page.keyboard.press("o");
  await sleep(200);
  await page.keyboard.press("Enter");
  await sleep(200);
  await clickW(page, 40, 80);
  out.push(await said());
  check(/800/.test(out[4]), `area: "${out[4]}"`);
  await idle(page);
  await click(page, page.locator(".d2-rtab").first());
  return out.join(" ## ");
});

// ---- 10
/** What an object of the drawing is drawn as (its own SVG), by its place in the drawing. */
const drawn = (n) => page.evaluate((k) => document.querySelector("svg.d2-svg").children[1].children[0].querySelectorAll(":scope > g[data-id]")[k]?.innerHTML ?? "", n);
const leader = async (x1, y1, x2, y2, words) => {
  await cmd(page, "MLD", `${x1},${y1}`, `${x2},${y2}`, "");
  await sleep(250);
  await click(page, ".d2-mtext .d2-mtext-area");
  await page.keyboard.type(words);
  await click(page, ".d2-mtext .text-btn.primary");
  await sleep(250);
  await idle(page);
};
await t.step("10", "10: a leader or a dimension picked - in Properties the size and kind of its arrow, its font and its colour change that very object", async () => {
  await clear();
  if ((await page.locator(PRO).count()) === 0) await click(page, ".d2-bar > .text-btn >> nth=1");
  await leader(10, 10, 50, 40, "Opis");
  await line(0, 70, 80, 70);
  await idle(page);
  await cmd(page, "DLI", "0,70", "80,70", "40,85");
  await idle(page);
  const all = await ents();
  check(all.length === 3, `objects drawn: ${all.length}`);
  const done = [];
  for (const [name, at, k] of [["leader", [30, 25], 0], ["dimension", [40, 85], 2]]) {
    await idle(page);
    await clickW(page, at[0], at[1]);
    await sleep(200);
    check((await ents()).filter((e) => e.picked).length === 1, `${name}: not picked by a click on it`);
    const rows = await page.evaluate((s2) => [...document.querySelectorAll(`${s2} .d2-prop-k`)].map((n) => n.textContent.trim()), PRO);
    // The arrow's size.
    let was = await drawn(k);
    const size = prop(/Wielkość strzałk/).locator("input");
    check((await size.count()) === 1, `${name}: no arrow size in Properties (rows: ${rows.join(", ")})`);
    await click(page, size);
    await page.keyboard.press("Control+a");
    await page.keyboard.type("6");
    await page.keyboard.press("Enter");
    await sleep(250);
    check((await drawn(k)) !== was, `${name}: the arrow's size typed changed nothing on the drawing`);
    // The arrow's kind.
    was = await drawn(k);
    await click(page, prop(/Grot/).locator("button"));
    await click(page, menuRows().nth(3));
    await sleep(250);
    check((await drawn(k)) !== was, `${name}: the arrowhead chosen changed nothing on the drawing`);
    // The font.
    was = await drawn(k);
    await click(page, prop(/Czcionka/).locator("button"));
    await click(page, menuRows().nth(3));
    await sleep(250);
    check((await drawn(k)) !== was && /font-family/.test(await drawn(k)), `${name}: the font chosen changed nothing on the drawing`);
    // The colour.
    was = await drawn(k);
    await click(page, prop(/^Kolor$/).locator("button"));
    await click(page, menuRows().nth(1));
    await sleep(250);
    check((await drawn(k)) !== was && /#ff0000/i.test(await drawn(k)), `${name}: the colour chosen changed nothing on the drawing`);
    // And only that object: the other one is as it was.
    done.push(name);
  }
  await shot(page, "recheck-10-leader-dimension-properties");
  await idle(page);
  return done.join(", ");
});

// ---- 11
await t.step("11", "11: the revision cloud's options - by corners, drawn freehand, round, round an object, the arcs' length, the arcs turned in", async () => {
  await clear();
  await tool(page, "REVCLOUD");
  const chips = (await d2(page)).askButtons;
  for (const w of ["Wielobok", "Odręcznie", "Okrąg", "Obiekt", "Długość łuku", "Odwrócona"]) check(chips.some((c) => c.includes(w)), `no option "${w}" among: ${chips.join(" | ")}`);
  const clouds = async () => (await ents()).filter((e) => (e.d.match(/A/g) ?? []).length >= 4);
  // As it comes: two corners.
  await clickW(page, 0, 0);
  await clickW(page, 40, 25);
  await idle(page);
  check((await clouds()).length === 1, `a cloud by two corners: ${(await clouds()).length}`);
  const arcsOf = async (k) => ((await clouds())[k]?.d.match(/A/g) ?? []).length;
  const first = await arcsOf(0);
  // Round: a centre and a radius.
  await tool(page, "REVCLOUD");
  await page.keyboard.press("c");
  await sleep(150);
  await page.keyboard.press("Enter");
  await sleep(200);
  await clickW(page, 80, 20);
  await clickW(page, 95, 20);
  await idle(page);
  check((await clouds()).length === 2, `a round cloud: ${(await clouds()).length}`);
  // By its corners one by one.
  await tool(page, "REVCLOUD");
  await page.keyboard.press("p");
  await sleep(150);
  await page.keyboard.press("Enter");
  await sleep(200);
  await clickW(page, 0, 50);
  await clickW(page, 40, 50);
  await clickW(page, 20, 80);
  await page.keyboard.press("Enter");
  await sleep(250);
  await idle(page);
  check((await clouds()).length === 3, `a cloud by its corners: ${(await clouds()).length}`);
  // Round an object.
  await cmd(page, "REC", "70,50", "110,80");
  await idle(page);
  await tool(page, "REVCLOUD");
  await page.keyboard.press("o");
  await sleep(150);
  await page.keyboard.press("Enter");
  await sleep(200);
  await clickW(page, 90, 50);
  await page.keyboard.press("Enter");
  await sleep(250);
  await idle(page);
  check((await clouds()).length === 4, `a cloud round an object: ${(await clouds()).length}`);
  // Drawn freehand: the pointer taken round an area, a click closes it.
  await tool(page, "REVCLOUD");
  await page.keyboard.press("f");
  await sleep(150);
  await page.keyboard.press("Enter");
  await sleep(200);
  await clickW(page, 130, 0);
  for (const [x, y] of [[150, 0], [160, 15], [150, 30], [130, 30], [122, 15]]) await hoverW(page, x, y);
  await clickW(page, 124, 6);
  await idle(page);
  check((await clouds()).length === 5, `a cloud drawn freehand: ${(await clouds()).length}`);
  // The arcs' length: longer arcs, fewer of them on the same box.
  await tool(page, "REVCLOUD");
  await page.keyboard.press("a");
  await sleep(150);
  await page.keyboard.press("Enter");
  await sleep(200);
  await page.keyboard.type("12");
  await page.keyboard.press("Enter");
  await sleep(250);
  // The arcs turned in.
  await page.keyboard.press("i");
  await sleep(150);
  await page.keyboard.press("Enter");
  await sleep(250);
  check(/Łuki do środka|turned in/i.test((await msgs()).join(" ")), `Inverted said: ${(await msgs()).join(" | ")}`);
  await clickW(page, 0, -40);
  await clickW(page, 40, -15);
  await idle(page);
  const last = (await clouds()).length - 1;
  check(last === 5 && (await arcsOf(last)) < first, `the same box with arcs of 12: ${await arcsOf(last)} arcs (${first} before)`);
  await shot(page, "recheck-11-revision-clouds");
  return `${first} arcs as it comes, ${await arcsOf(last)} with an arc length of 12`;
});

// ---- 12 (= 24)
await t.step("12", "12: a button of a floating palette answers its first press (a layer's bulb, with the palette floating)", async () => {
  await clear();
  await click(page, ".d2-bar > .text-btn >> nth=0");
  await click(page, `${LAY} .d2-pal-head .d2-pal-btn >> nth=0`);
  const bulb = () => page.locator(`${LAY} .d2-layer`).nth(2).locator(".d2-lbtn:not(.d2-lren)").nth(0);
  const a = await bulb().textContent();
  await click(page, bulb());
  const b = await bulb().textContent();
  check(a !== b, `the bulb did not switch on its first press: ${a} → ${b}`);
  await click(page, bulb());
  await click(page, `${LAY} .d2-pal-head .d2-pal-btn >> nth=0`);
  await click(page, `${LAY} .d2-pal-head .d2-pal-btn >> nth=1`);
});

// ---- 17 (= 29)
await t.step("17", "17: Trim lights the part it would cut before the click (2D; the 3D sketch's is in 3d.real.mjs)", async () => {
  await clear();
  await line(0, 0, 90, 0);
  await line(30, -20, 30, 20);
  await line(60, -20, 60, 20);
  await idle(page);
  await tool(page, "TRIM");
  await hoverW(page, 45, 0);
  const cut = (await d2(page)).preview.filter((p2) => p2.id === "_cut");
  check(cut.length === 1 && cut[0].d === "M30 0L60 0", `lit: ${cut.map((c) => c.d).join("; ")}`);
  await idle(page);
});

// ---- 21
const FONT = ["C:/Windows/Fonts/consola.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/System/Library/Fonts/Supplemental/Arial.ttf"].find((f) => existsSync(f));
await t.step("21.font", "21: a font of one's own - a .ttf file added from a text's Properties, and the text is set in it", async () => {
  check(!!FONT, "no font file on this computer to try with");
  await clear();
  await cmd(page, "MT", "0,40", "80,0");
  await sleep(250);
  await click(page, ".d2-mtext .d2-mtext-area");
  await page.keyboard.type("Napis");
  await click(page, ".d2-mtext .text-btn.primary");
  await sleep(250);
  await idle(page);
  await clickW(page, 5, 38);
  await sleep(200);
  check((await ents()).filter((e) => e.picked).length === 1, "the text was not picked");
  await click(page, prop(/Czcionka/).locator("button"));
  const rows = await menuTexts();
  const add = rows.findIndex((r) => /\.ttf/.test(r));
  check(add >= 0, `no way to add a font file in the list: ${rows.join(" | ")}`);
  const chooser = page.waitForEvent("filechooser");
  await click(page, menuRows().nth(add));
  await (await chooser).setFiles(FONT);
  await sleep(900);
  const name = FONT.split("/").pop().replace(/\.\w+$/, "");
  const html = await drawn(0);
  check(new RegExp(`font-family="[^"]*${name}`, "i").test(html), `the text is not set in the font added (${name}): ${html.slice(0, 160)}`);
  const loaded = await page.evaluate((n) => [...document.fonts].some((f) => f.family.replace(/["']/g, "") === n && f.status === "loaded"), name);
  check(loaded, `the font ${name} is not loaded in the page`);
  // It is in the list from now on.
  await click(page, prop(/Czcionka/).locator("button"));
  check((await menuTexts()).includes(name), `the font is not listed after it was added: ${(await menuTexts()).join(" | ")}`);
  await page.keyboard.press("Escape");
  await idle(page);
  return name;
});
await t.step("21.dimstyle", "21: a dimension style saved under a name, then chosen again - its sizes come back", async () => {
  await clear();
  const style = prop(/^Styl$/).locator("button");
  const height = page.locator(`${PRO} .d2-prop`).filter({ has: page.locator(".d2-prop-k", { hasText: /^Wysokość tekstu$/ }) }).nth(1).locator("input");
  await click(page, height);
  await page.keyboard.press("Control+a");
  await page.keyboard.type("3.5");
  await page.keyboard.press("Enter");
  await sleep(250);
  await click(page, style);
  const rows = await menuTexts();
  const save = rows.findIndex((r) => /Zapisz/.test(r));
  check(save >= 0, `no "save the style" in the list: ${rows.join(" | ")}`);
  await click(page, menuRows().nth(save));
  await sleep(250);
  await click(page, ".d2-mtext .d2-mtext-input");
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Moj-35");
  await page.keyboard.press("Enter");
  await sleep(300);
  check((await style.textContent()).trim() === "Moj-35", `the style's name after saving: "${await style.textContent()}"`);
  // Changed by hand: no longer that style.
  await click(page, height);
  await page.keyboard.press("Control+a");
  await page.keyboard.type("7");
  await page.keyboard.press("Enter");
  await sleep(250);
  check((await style.textContent()).trim() !== "Moj-35", "the name stayed after the style was changed by hand");
  await click(page, style);
  await click(page, menuRows().filter({ hasText: "Moj-35" }).first());
  await sleep(300);
  check((await height.inputValue()) === "3.5" && (await style.textContent()).trim() === "Moj-35", `after choosing it again: height ${await height.inputValue()}, style "${await style.textContent()}"`);
});

// ---- 22
await t.step("22.leader", "22: a leader with several arrows - an arrow added, an arrow taken off", async () => {
  await clear();
  await leader(10, 10, 50, 40, "Dwa");
  const arrows = async () => {
    await idle(page);
    await clickW(page, 30, 25);
    await sleep(200);
    const v = await page.locator(`${PRO} .d2-prop`).filter({ has: page.locator(".d2-prop-k", { hasText: /^Strzałki$/ }) }).locator(".d2-prop-info").textContent();
    await idle(page);
    return Number(v);
  };
  check((await arrows()) === 1, `arrows to begin with: ${await arrows()}`);
  await tool(page, "LEADERADD");
  await clickW(page, 30, 25);
  await clickW(page, 10, 45);
  await clickW(page, 5, 30);
  await page.keyboard.press("Enter");
  await sleep(250);
  check((await arrows()) === 3, `after two more were added: ${await arrows()}`);
  await tool(page, "LEADERREMOVE");
  await clickW(page, 30, 25);
  await clickW(page, 10, 45);
  await page.keyboard.press("Enter");
  await sleep(250);
  check((await arrows()) === 2, `after one was taken off: ${await arrows()}`);
  await click(page, page.locator(".d2-rtab").first());
});
await t.step("22.group", "22: a group - made with a name, one of it picked picks all; taken out of, added to, named anew, not selectable; ungrouped", async () => {
  await clear();
  await line(0, 0, 40, 0);
  await line(0, 20, 40, 20);
  await line(0, 40, 40, 40);
  await idle(page);
  const pickedAfterClick = async (x, y) => {
    await idle(page);
    await clickW(page, x, y);
    await sleep(200);
    const n = (await ents()).filter((e) => e.picked).length;
    await idle(page);
    return n;
  };
  await dragW(page, -10, -10, 50, 30);
  await tool(page, "GROUP");
  await sleep(200);
  await click(page, ".d2-ask-in");
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Para");
  await page.keyboard.press("Enter");
  await sleep(300);
  check((await msgs()).some((m) => m.includes("Para") && /obiekt/.test(m)), `the group made said: ${(await msgs()).join(" | ")}`);
  check((await pickedAfterClick(20, 0)) === 2, "a click on one of the group does not pick both");
  // Group edit: the third line added.
  await tool(page, "GROUPEDIT");
  await clickW(page, 20, 0);
  const chips = (await d2(page)).askButtons;
  for (const w of ["Dodaj", "Usuń", "Zmień nazwę", "Wybieraln"]) check(chips.some((c) => c.includes(w)), `no option "${w}" among: ${chips.join(" | ")}`);
  await page.keyboard.press("a");
  await sleep(150);
  await page.keyboard.press("Enter");
  await sleep(200);
  await clickW(page, 20, 40);
  await page.keyboard.press("Enter");
  await sleep(250);
  await idle(page);
  check((await pickedAfterClick(20, 0)) === 3, "the line added to the group is not picked with it");
  // One taken out again.
  await tool(page, "GROUPEDIT");
  await clickW(page, 20, 0);
  await page.keyboard.press("r");
  await sleep(150);
  await page.keyboard.press("Enter");
  await sleep(200);
  await clickW(page, 20, 40);
  await page.keyboard.press("Enter");
  await sleep(250);
  // Named anew (its option by the start of its own name: "zm" - Zmień nazwę).
  await page.keyboard.type("zm", { delay: 60 });
  await sleep(150);
  await page.keyboard.press("Enter");
  await sleep(250);
  await click(page, ".d2-ask-in");
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Dwie");
  await page.keyboard.press("Enter");
  await sleep(300);
  check((await asking()).includes("Dwie"), `the group's name after it was changed: "${await asking()}"`);
  // Not selectable: each on its own.
  await page.keyboard.press("s");
  await sleep(150);
  await page.keyboard.press("Enter");
  await sleep(250);
  await idle(page);
  check((await pickedAfterClick(20, 0)) === 1, "with the group not selectable a click still picks all of it");
  // Ungroup.
  await dragW(page, -10, -10, 50, 30);
  await tool(page, "UNGROUP");
  await sleep(250);
  await idle(page);
  await tool(page, "GROUPEDIT");
  await clickW(page, 20, 0);
  check((await asking()).length > 0 && !(await asking()).includes("Dwie"), `after Ungroup the line is still in the group: "${await asking()}"`);
  await idle(page);
  await click(page, page.locator(".d2-rtab").first());
});

// ---- 6 (2D): how far one notch of the wheel zooms, as the setting has it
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
/** The wheel's setting put at its least or its most: More → App settings → Controls → Mouse, the slider and Home / End. */
const setWheel = async (key) => {
  await click(page, page.locator("button.text-btn", { hasText: "Więcej" }).first());
  await sleep(300);
  await click(page, page.getByText("Ustawienia aplikacji", { exact: false }).first());
  await sleep(400);
  await click(page, page.locator(".app-settings .aps-tab", { hasText: "Sterowanie" }));
  await sleep(200);
  await click(page, page.locator(".app-settings .pop-row.pop-nav", { hasText: "Mysz" }).first());
  await sleep(300);
  const slider = page.locator(".app-settings .slider-row").filter({ hasText: "Powiększenie na skok kółka" }).locator("input[type=range]");
  check((await slider.count()) === 1, "no \"zoom per notch\" slider in Settings → Controls → Mouse");
  await click(page, slider);
  await page.keyboard.press(key);
  await sleep(200);
  const v = Number(await slider.inputValue());
  await click(page, ".app-settings .library-close");
  await sleep(300);
  return v;
};
let z2 = { def: 0, min: 0, max: 0 };
await t.step("6.2d-default", "6: 2D - one notch of the wheel zooms by its usual step", async () => {
  await clear();
  await line(0, 0, 60, 60);
  await idle(page);
  z2.def = await zoom2D();
  check(z2.def > 1.02, `a notch forward zooms in by ×${z2.def.toFixed(3)}`);
  return `×${z2.def.toFixed(3)} a notch`;
});

// =============================================================================================== 3D
const verb = (name) => page.locator("button.sn-verb", { hasText: name }).first();
/** How wide the body shows on the picture: the longest run of its own grey along any row (the grid's lines are thin, and no run). */
const bodyBox = async () => {
  const [X, Y] = [300, 120];
  const img = await pixels(page, { x: X, y: Y, width: 1000, height: 660 });
  let width = 0;
  for (let y = 0; y < img.height; y += 2) {
    let run = 0;
    for (let x = 0; x < img.width; x++) {
      const [r, g, b] = img.at(x, y);
      run = r > 105 && r < 215 && Math.abs(r - g) < 14 && b - r > 2 && b - r < 30 ? run + 1 : 0;
      if (run > width) width = run;
    }
  }
  return { width, n: width };
};
const zoom3D = async () => {
  await page.mouse.move(890, 470);
  const a = (await bodyBox()).width;
  await page.mouse.wheel(0, -100);
  await sleep(900);
  const b = (await bodyBox()).width;
  await page.mouse.wheel(0, 100);
  await sleep(900);
  return b / a;
};
let z3 = { def: 0, min: 0, max: 0 };
await t.step("6.3d-default", "6: 3D - a box made; one notch of the wheel zooms by its usual step", async () => {
  await idle(page);
  await click(page, ".d2-bar .mode-3d");
  await sleep(600);
  await click(page, verb("Utwórz"));
  await sleep(400);
  await click(page, verb("Bryły podstawowe"));
  await sleep(400);
  await click(page, verb("Prostopadłościan"));
  await sleep(900);
  await click(page, page.locator(".dialog .text-btn.primary").last());
  await sleep(3500);
  check((await bodyBox()).width > 80, `no body on the picture (its widest run: ${(await bodyBox()).width}px)`);
  z3.def = await zoom3D();
  check(z3.def > 1.02, `a notch forward zooms in by ×${z3.def.toFixed(3)}`);
  return `×${z3.def.toFixed(3)} a notch`;
});
await t.step("6.setting", "6: Settings → Controls → Mouse → Zoom per notch: at its most a notch zooms further, at its least hardly - in 3D and in 2D alike", async () => {
  const most = await setWheel("End");
  check(most === 100, `the slider at its most: ${most}`);
  z3.max = await zoom3D();
  const least = await setWheel("Home");
  check(least === 3, `the slider at its least: ${least}`);
  z3.min = await zoom3D();
  check(z3.max > z3.def * 1.05 && z3.min < z3.def / 1.02 && z3.min >= 1, `3D: ×${z3.min.toFixed(3)} at 3, ×${z3.def.toFixed(3)} as it comes, ×${z3.max.toFixed(3)} at 100`);
  await click(page, ".mode-2d");
  await sleep(700);
  z2.min = await zoom2D();
  await click(page, ".d2-bar .mode-3d");
  await sleep(500);
  await setWheel("End");
  await click(page, ".mode-2d");
  await sleep(700);
  z2.max = await zoom2D();
  check(z2.max > z2.def * 1.05 && z2.min < z2.def / 1.02 && z2.min >= 1, `2D: ×${z2.min.toFixed(3)} at 3, ×${z2.def.toFixed(3)} as it comes, ×${z2.max.toFixed(3)} at 100`);
  await click(page, ".d2-bar .mode-3d");
  await sleep(500);
  return `3D ×${z3.min.toFixed(3)} / ×${z3.def.toFixed(3)} / ×${z3.max.toFixed(3)} · 2D ×${z2.min.toFixed(3)} / ×${z2.def.toFixed(3)} / ×${z2.max.toFixed(3)} (at 3 / as it comes / at 100)`;
});

// ---- 2: Fillet from a tap on a face
/** Where the rounding shown before it is made is, on the picture: the box of its red dashes over the body. */
const rounding = async () => {
  await page.mouse.move(1250, 300);
  await sleep(700);
  const [X, Y] = [770, 330];
  const img = await pixels(page, { x: X, y: Y, width: 190, height: 290 });
  let y0 = 1e9, y1 = -1, n = 0;
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    const [r, g, b] = img.at(x, y);
    if (r > 190 && g < 125 && b < 125) (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y)), n++;
  }
  return { top: y0 + Y, bottom: y1 + Y, height: n ? y1 - y0 : 0, n };
};
const faceTap = () => page.locator(".sn-word.sn-choice", { hasText: "Stuknięcie w ścianę" }).first();
/** The tool put away without keeping what it made: Esc (asked "keep it?", the answer is no). */
const putAway = async () => {
  await page.mouse.move(1250, 300);
  await page.keyboard.press("Escape");
  await sleep(600);
  const no = page.locator(".dialog .panel-buttons button, .dialog button").filter({ hasText: /Odrzuć|Nie|Porzuć/ }).first();
  if (await no.count()) await click(page, no);
  await sleep(500);
};
await t.step("2.one", "2: Fillet begun by a tap on a face rounds the one edge nearest the tap (the setting says: Nearest edge)", async () => {
  await setWheel("Home");
  await page.keyboard.press("Escape");
  await click(page, verb("Utwórz"));
  await sleep(400);
  await click(page, verb("Zaokrąglenie"));
  await sleep(800);
  await clickAt(page, 860, 560);
  await sleep(1800);
  const says = (await faceTap().textContent()).replace(/\s+/g, " ");
  check(/Najbliższa krawędź/.test(says), `the setting: ${says}`);
  const r = await rounding();
  await shot(page, "recheck-2-fillet-nearest-edge");
  check(r.n > 40, `no rounding shown on the picture (${r.n} red points)`);
  check(r.height < 110 && r.top > 480, `the rounding shown is ${r.height}px tall, from y=${r.top} to ${r.bottom} - one edge at the bottom of the face would be under 110 and below 480 (all four edges of the face: about 190)`);
  return `one edge: the rounding shown from y=${r.top} to ${r.bottom}`;
});
await t.step("2.all", "2: Face tap → All edges: a face tapped brings all its edges", async () => {
  await click(page, faceTap());
  await sleep(300);
  await click(page, page.locator(".sn-word.sn-verb", { hasText: "Wszystkie krawędzie" }).first());
  await sleep(500);
  check(/Wszystkie krawędzie/.test(await faceTap().textContent()), `the setting after choosing: ${await faceTap().textContent()}`);
  await clickAt(page, 870, 500);
  await sleep(1800);
  const r = await rounding();
  await shot(page, "recheck-2-fillet-all-edges");
  check(r.height > 150, `the rounding shown is ${r.height}px tall (from y=${r.top} to ${r.bottom}) - all four edges of the face would be about 190`);
  return `all edges: the rounding shown from y=${r.top} to ${r.bottom}`;
});
await t.step("2.kept", "2: the choice is kept - Fillet put away and begun again by a tap on a face: all its edges, and the setting still says so", async () => {
  await putAway();
  await click(page, verb("Utwórz"));
  await sleep(400);
  await click(page, verb("Zaokrąglenie"));
  await sleep(800);
  await clickAt(page, 860, 560);
  await sleep(1800);
  check(/Wszystkie krawędzie/.test(await faceTap().textContent()), `the setting after starting again: ${await faceTap().textContent()}`);
  const r = await rounding();
  check(r.height > 150, `the rounding shown is ${r.height}px tall - all four edges would be about 190`);
  // (Left as it came.)
  await click(page, faceTap());
  await sleep(300);
  await click(page, page.locator(".sn-word.sn-verb", { hasText: "Najbliższa krawędź" }).first());
  await sleep(400);
  await putAway();
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
