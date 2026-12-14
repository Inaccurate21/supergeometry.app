/**
 * Reports 25, 29, 32, 33, 34 and 35: 2D design's tools as a hand uses them - Move and the others taking what is
 * picked already, Trim and Extend the quick way (the part lit before the click, the scissors dragged across several),
 * Break with no angle asked, Offset with its distance beside the pointer, and the question line that is only a hint.
 * Real mouse and keyboard only; what happened is read off the drawing on the page.
 *
 *   node tests/browser/2d-tools.real.mjs
 */
import { open, start2D, suite, click, clickAt, sleep, check, shot, d2, cmd, idle, tool, clickW, hoverW, dragW, toScreen, under } from "./lib.mjs";

const { browser, page, errors } = await open();
const t = suite("2d-tools");
t.use(page);
await start2D(page);

// (How often the question line itself was pressed: never, in all of this.)
await page.evaluate(() => {
  window.__askPresses = 0;
  document.addEventListener("pointerdown", (e) => e.target instanceof Element && e.target.closest(".d2-ask") && window.__askPresses++, true);
});

const num = (s) => (s.match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []).map(Number);
const ents = async () => (await d2(page)).ents;
const lines = async () => (await ents()).filter((e) => /^M[^LAC]+L[^LAC]+$/.test(e.d)).map((e) => num(e.d));
const near = (a, b, tol = 0.6) => Math.abs(a - b) <= tol;
/** Is there a line between these two points (either way round)? */
const has = (ls, x1, y1, x2, y2, tol = 0.6) => ls.some((l) => (near(l[0], x1, tol) && near(l[1], y1, tol) && near(l[2], x2, tol) && near(l[3], y2, tol)) || (near(l[0], x2, tol) && near(l[1], y2, tol) && near(l[2], x1, tol) && near(l[3], y1, tol)));
const preview = async (id) => (await d2(page)).preview.filter((p) => p.id === id);
const boxes = () => page.evaluate(() => [...document.querySelectorAll(".d2-dyn")].filter((b) => !b.hidden && b.getClientRects().length).map((b) => ({ label: b.querySelector(".d2-dyn-lab")?.textContent ?? "", value: b.querySelector("input")?.value ?? "" })));
const asking = async () => (await d2(page)).ask;
const clear = async () => {
  await idle(page);
  await page.keyboard.press("Control+a");
  await sleep(80);
  await page.keyboard.press("Delete");
  await sleep(150);
  await idle(page);
};
const line = (x1, y1, x2, y2) => cmd(page, "L", `${x1},${y1}`, `${x2},${y2}`, "");
/** A line across three uprights - what most of this is tried on. */
const grid = async () => {
  await clear();
  await line(0, 0, 120, 0);
  await line(30, -20, 30, 40);
  await line(60, -20, 60, 40);
  await line(90, -20, 90, 40);
  await idle(page);
};

// =============================================================================================== 25
await t.step("25.window-ribbon", "25: objects picked with a window, Move on the ribbon - the base point asked at once, two clicks move them", async () => {
  await grid();
  await dragW(page, 20, -25, 100, 45);
  const picked = (await ents()).filter((e) => e.picked).length;
  check(picked === 3, `picked with the window: ${picked} (the three uprights wholly inside)`);
  await tool(page, "MOVE");
  const q = await asking();
  check(q === "Punkt bazowy", `Move asked: "${q}"`);
  await clickW(page, 45, 60);
  await clickW(page, 45, 70);
  const ls = await lines();
  check(has(ls, 30, -10, 30, 50) && has(ls, 60, -10, 60, 50) && has(ls, 90, -10, 90, 50), `the uprights after the move: ${JSON.stringify(ls)}`);
  check(!(await d2(page)).asking, `still asking after the second click: "${await asking()}"`);
});
await t.step("25.crossing-typed", "25: picked with a crossing window (right to left), M typed on the command line", async () => {
  await grid();
  await dragW(page, 100, 45, 50, 30);
  const picked = (await ents()).filter((e) => e.picked).length;
  check(picked === 2, `picked with the crossing window: ${picked}`);
  await cmd(page, "M");
  const q = await asking();
  check(q === "Punkt bazowy", `M asked: "${q}"`);
});
for (const [name, label, first] of [
  ["COPY", "Copy", "Punkt bazowy"],
  ["ROTATE", "Rotate", "Punkt bazowy"],
  ["SCALE", "Scale", "Punkt bazowy"],
  ["MIRROR", "Mirror", "Pierwszy punkt osi odbicia"],
]) {
  await t.step(`25.${name.toLowerCase()}`, `25: picked by clicks, then ${label} - no picking again`, async () => {
    await grid();
    await clickW(page, 30, 30);
    await clickW(page, 90, 30);
    const picked = (await ents()).filter((e) => e.picked).length;
    check(picked === 2, `picked by two clicks: ${picked}`);
    await tool(page, name);
    const q = await asking();
    check(q === first, `${label} asked: "${q}"`);
  });
}
await t.step("25.erase", "25: picked, then Erase - gone at once", async () => {
  await grid();
  await clickW(page, 30, 30);
  await clickW(page, 90, 30);
  await tool(page, "ERASE");
  const n = (await ents()).length;
  check(n === 2, `objects left: ${n}`);
  check(!(await d2(page)).asking, "Erase asked something");
});
await t.step("25.key-m", "25: picked, then the key M and Enter (no click into the command line)", async () => {
  await grid();
  await dragW(page, 20, -25, 100, 45);
  await hoverW(page, 110, 60);
  await page.keyboard.press("m");
  await sleep(200);
  await page.keyboard.press("Enter");
  await sleep(200);
  const q = await asking();
  check(q === "Punkt bazowy", `M asked: "${q}"`);
});
await t.step("25.menu", "25: picked, then Move from the right button's menu", async () => {
  await grid();
  await dragW(page, 20, -25, 100, 45);
  const [x, y] = await toScreen(page, 60, 20);
  await clickAt(page, x, y, { button: "right" });
  await sleep(200);
  await click(page, page.locator("#ctx-menu .ctx-row").filter({ hasText: /^Przesuń$/ }).first());
  const q = await asking();
  check(q === "Punkt bazowy", `Move asked: "${q}"`);
});
await t.step("25.after-drawing", "25: straight after drawing with the Line tool (one Esc), a window and Move", async () => {
  await clear();
  await tool(page, "LINE");
  await clickW(page, 10, 10);
  await clickW(page, 60, 10);
  await clickW(page, 60, 50);
  await page.keyboard.press("Escape");
  await sleep(250);
  const n = (await ents()).length;
  check(n === 2, `lines drawn by three clicks and Esc: ${n}`);
  await dragW(page, 0, 0, 80, 60);
  const picked = (await ents()).filter((e) => e.picked).length;
  check(picked === 2, `picked: ${picked}`);
  await tool(page, "MOVE");
  const q = await asking();
  check(q === "Punkt bazowy", `Move asked: "${q}"`);
});

// =============================================================================================== 29
await t.step("29.1-no-edges", "29.1: Trim asks for no cutting edges and nothing to confirm - a part can be pointed at straight away", async () => {
  await grid();
  await tool(page, "TRIM");
  const s = await d2(page);
  check(s.ask.startsWith("Przytnij: kliknij fragment"), `Trim asked: "${s.ask}"`);
  check(!/kraw|edges|Wybierz/i.test(s.ask), `it asks about edges: "${s.ask}"`);
});
await t.step("29.2-hover", "29.2: pointing at a part lights it red and dashed, between the nearest crossings", async () => {
  await hoverW(page, 45, 0);
  const cut = await preview("_cut");
  check(cut.length === 1, `parts lit: ${cut.length}`);
  const [x1, , x2] = num(cut[0].d);
  check(near(Math.min(x1, x2), 30, 0.01) && near(Math.max(x1, x2), 60, 0.01), `the part lit: ${cut[0].d}`);
  const look = await page.evaluate(() => {
    const n = document.querySelector('svg.d2-svg .d2-preview [data-id="_cut"] > *');
    const c = getComputedStyle(n);
    return { stroke: c.stroke, dash: c.strokeDasharray, width: c.strokeWidth, opacity: getComputedStyle(n.closest(".d2-preview")).opacity };
  });
  check(look.stroke === "rgb(255, 77, 79)", `its colour: ${look.stroke}`);
  check(look.dash !== "none" && parseFloat(look.width) >= 2 && look.opacity === "1", `dashed and plain to see: ${JSON.stringify(look)}`);
  await shot(page, "2d-tools-29.2-hover-red-dashed");
  return `${cut[0].d}, ${look.stroke}, dash ${look.dash}`;
});
await t.step("29.3-click", "29.3: a click takes the part away; the tool stays on for the next", async () => {
  await clickW(page, 45, 0);
  const ls = await lines();
  check(has(ls, 0, 0, 30, 0) && has(ls, 60, 0, 120, 0) && !has(ls, 0, 0, 120, 0), `after the cut: ${JSON.stringify(ls)}`);
  const s = await d2(page);
  check(s.ask.startsWith("Przytnij"), `the tool went away: "${s.ask}"`);
  await clickW(page, 60, 30);
  const l2 = await lines();
  check(has(l2, 60, -20, 60, 0) && !has(l2, 60, -20, 60, 40), `the second cut: ${JSON.stringify(l2)}`);
});
await t.step("29.undo", "29: Ctrl+Z takes back each cut on its own", async () => {
  await page.keyboard.press("Control+z");
  await sleep(200);
  let ls = await lines();
  check(has(ls, 60, -20, 60, 40) && !has(ls, 0, 0, 120, 0), `after one undo (the second cut back, the first not): ${JSON.stringify(ls)}`);
  await page.keyboard.press("Control+z");
  await sleep(200);
  ls = await lines();
  check(has(ls, 0, 0, 120, 0) && ls.length === 4, `after two: ${JSON.stringify(ls)}`);
});
await t.step("29.4-scissors", "29.4: the scissors - a drag from an empty place across several parts lights them all, letting go cuts them all", async () => {
  const a = await toScreen(page, 15, 25);
  const b = await toScreen(page, 105, 25);
  check((await under(page, a[0], a[1])).startsWith("svg"), "the press is not on the drawing");
  await page.mouse.move(a[0], a[1], { steps: 4 });
  await page.mouse.down();
  await page.mouse.move(b[0], b[1], { steps: 16 });
  await sleep(150);
  const cut = await preview("_cut");
  const path = await page.locator("svg.d2-svg .d2-fence").count();
  await shot(page, "2d-tools-29.4-scissors-dragging");
  check(path === 1, "no cutting line drawn while dragging");
  check(cut.length === 3, `parts lit while dragging: ${cut.length} (${cut.map((c) => c.d).join("; ")})`);
  check(cut.every((c) => { const n = num(c.d); return near(Math.min(n[1], n[3]), 0, 0.01) && near(Math.max(n[1], n[3]), 40, 0.01); }), `the parts lit: ${cut.map((c) => c.d).join("; ")}`);
  await page.mouse.up();
  await sleep(250);
  const ls = await lines();
  check(has(ls, 30, -20, 30, 0) && has(ls, 60, -20, 60, 0) && has(ls, 90, -20, 90, 0) && ls.length === 4, `after letting go: ${JSON.stringify(ls)}`);
  check((await asking()).startsWith("Przytnij"), "the tool went away after the scissors");
  check((await page.locator("svg.d2-svg .d2-fence").count()) === 0, "the cutting line stayed on the drawing");
});
await t.step("29.6-whole", "29.6: a part nothing crosses - the whole line lights up, and a click takes all of it", async () => {
  await page.keyboard.press("Enter");
  await sleep(150);
  await line(0, 70, 60, 70);
  await idle(page);
  await tool(page, "TRIM");
  await hoverW(page, 20, 70);
  const cut = await preview("_cut");
  check(cut.length === 1 && near(Math.abs(num(cut[0].d)[2] - num(cut[0].d)[0]), 60, 0.01), `lit: ${cut.map((c) => c.d).join("; ")}`);
  const before = (await ents()).length;
  await clickW(page, 20, 70);
  check((await ents()).length === before - 1 && !has(await lines(), 0, 70, 60, 70), "the line is still there");
});
await t.step("29.5-shift", "29.5: Shift held - Trim extends instead (the run shown green), and a Shift click adds it", async () => {
  await page.keyboard.press("Enter");
  await sleep(150);
  await line(0, 80, 20, 80);
  await line(50, 60, 50, 95);
  await idle(page);
  await tool(page, "TRIM");
  await hoverW(page, 17, 80);
  await page.keyboard.down("Shift");
  await sleep(200);
  const add = await preview("_add");
  const look = add.length ? await page.evaluate(() => getComputedStyle(document.querySelector('svg.d2-svg .d2-preview [data-id="_add"] > *')).stroke) : "";
  await shot(page, "2d-tools-29.5-shift-extends-green");
  const [sx, sy] = await toScreen(page, 17, 80);
  await page.mouse.down();
  await sleep(30);
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await sleep(200);
  void sx, sy;
  check(add.length === 1 && near(num(add[0].d)[0], 20, 0.01) && near(num(add[0].d)[2], 50, 0.01), `the run shown with Shift: ${add.map((c) => c.d).join("; ")}`);
  check(look === "rgb(47, 191, 113)", `its colour: ${look}`);
  check(has(await lines(), 0, 80, 50, 80), `after the Shift click: ${JSON.stringify(await lines())}`);
});
await t.step("29.5-option", "29.5: the option on the line (or the letter E) turns Trim into Extend and back", async () => {
  await page.keyboard.press("e");
  await sleep(200);
  await page.keyboard.press("Enter");
  await sleep(200);
  const q = await asking();
  check(q.startsWith("Przedłuż: kliknij koniec"), `after E: "${q}"`);
  await page.keyboard.press("t");
  await sleep(200);
  await page.keyboard.press("Enter");
  await sleep(200);
  check((await asking()).startsWith("Przytnij"), `after T: "${await asking()}"`);
});
await t.step("29.7-edges-option", "29.7: cutting edges of one's own are still there, as an option - not asked by default", async () => {
  const chips = (await d2(page)).askButtons;
  check(chips.some((c) => c.startsWith("Krawędzie tnące")), `options offered: ${chips.join(" | ")}`);
  await page.keyboard.press("c");
  await sleep(200);
  await page.keyboard.press("Enter");
  await sleep(200);
  const q = await asking();
  check(/kraw.dzie tn.ce/i.test(q), `after C: "${q}"`);
  await page.keyboard.press("Escape");
  await sleep(150);
});
await t.step("29.all-kinds", "29.1: every kind of object cuts - a dashed line, a construction line, an arc, a circle, a polyline", async () => {
  await clear();
  await line(0, 0, 140, 0);
  // A line on the Hidden layer (dashed) and one on the Construction layer, by the layer list on the ribbon.
  const layerTo = async (i) => {
    await click(page, ".d2-rlayer-cur");
    await click(page, page.locator("#ctx-menu .ctx-row").nth(i));
    await sleep(150);
  };
  await layerTo(2);
  await line(20, -15, 20, 15);
  await layerTo(7);
  await line(40, -15, 40, 15);
  await layerTo(0);
  await cmd(page, "A", "60,-12", "66,0", "60,12");
  await idle(page);
  await cmd(page, "C", "90,0", "8");
  await idle(page);
  await cmd(page, "PL", "115,-15", "115,15", "125,15", "");
  await idle(page);
  const all = await ents();
  check(all.length === 6, `objects drawn: ${all.length}`);
  check(all.some((e) => e.dash) && all.some((e) => /^#f26b00$/i.test(e.stroke)), `no dashed or no construction line among them: ${JSON.stringify(all.map((e) => [e.stroke, e.dash]))}`);
  await tool(page, "TRIM");
  const want = [[10, 0, 20], [30, 20, 40], [50, 40, 66], [75, 66, 82], [90, 82, 98], [105, 98, 115], [130, 115, 140]];
  const got = [];
  for (const [x, lo, hi] of want) {
    await hoverW(page, x, 0);
    const cut = (await preview("_cut")).map((c) => num(c.d));
    const ok = cut.length === 1 && near(Math.min(cut[0][0], cut[0][2]), lo, 0.05) && near(Math.max(cut[0][0], cut[0][2]), hi, 0.05);
    got.push(`${x}: ${cut.length ? `${Math.min(cut[0][0], cut[0][2])}…${Math.max(cut[0][0], cut[0][2])}` : "nothing"}${ok ? "" : ` (wanted ${lo}…${hi})`}`);
    if (x === 50) await shot(page, "2d-tools-29-all-kinds-cut");
    check(ok, `pointing at x=${x}: ${got[got.length - 1]}`);
  }
  await page.keyboard.press("Escape");
  return got.join(", ");
});
await t.step("29.end", "29.3: Esc, Enter and the right button each put Trim away", async () => {
  await grid();
  for (const how of ["Escape", "Enter", "right"]) {
    await tool(page, "TRIM");
    check((await asking()).startsWith("Przytnij"), "Trim did not start");
    if (how === "right") {
      const [x, y] = await toScreen(page, 110, 60);
      await clickAt(page, x, y, { button: "right" });
    } else await page.keyboard.press(how);
    await sleep(200);
    check(!(await d2(page)).asking && (await page.locator("#ctx-menu").count()) === 0, `${how}: still asking "${await asking()}" (or a menu opened)`);
  }
});

// =============================================================================================== 32
const stub = async (extra) => {
  await clear();
  await extra();
  await idle(page);
};
await t.step("32.line-line", "32: Extend, a line to a line - nothing to choose first, the run shown green, a click adds it", async () => {
  await stub(async () => {
    await line(0, 0, 30, 0);
    await line(80, -30, 80, 30);
  });
  await tool(page, "EXTEND", "Modyfikuj");
  const q = await asking();
  check(q.startsWith("Przedłuż: kliknij koniec"), `Extend asked: "${q}"`);
  await hoverW(page, 27, 0);
  const add = await preview("_add");
  await shot(page, "2d-tools-32-extend-green");
  check(add.length === 1 && near(num(add[0].d)[0], 30, 0.01) && near(num(add[0].d)[2], 80, 0.01), `the run shown: ${add.map((a) => a.d).join("; ")}`);
  await clickW(page, 27, 0);
  check(has(await lines(), 0, 0, 80, 0), `after the click: ${JSON.stringify(await lines())}`);
  check((await asking()).startsWith("Przedłuż"), "the tool went away");
  await page.keyboard.press("Escape");
});
await t.step("32.line-arc", "32: Extend, a line to an arc", async () => {
  await stub(async () => {
    await line(0, 0, 30, 0);
    await cmd(page, "A", "70,-20", "60,0", "70,20");
  });
  await cmd(page, "EX");
  await hoverW(page, 27, 0);
  const add = await preview("_add");
  check(add.length === 1 && near(num(add[0].d)[2], 60, 0.05), `the run shown: ${add.map((a) => a.d).join("; ")}`);
  await clickW(page, 27, 0);
  check(has(await lines(), 0, 0, 60, 0, 0.05), `after the click: ${JSON.stringify(await lines())}`);
  await page.keyboard.press("Escape");
});
await t.step("32.arc-line", "32: Extend, an arc to a line", async () => {
  await stub(async () => {
    await cmd(page, "A", "40,0", "28.28,28.28", "0,40");
    await idle(page);
    await line(-60, -10, 60, -10);
  });
  const before = (await ents()).find((e) => e.d.includes("A")).d;
  await cmd(page, "EX");
  await hoverW(page, 39.4, 7);
  const add = await preview("_add");
  check(add.length === 1, `the run shown: ${add.length}`);
  await clickW(page, 39.4, 7);
  const after = (await ents()).find((e) => e.d.includes("A")).d;
  check(before !== after, `the arc did not change: ${after}`);
  // (Its end now on the line y = -10.)
  const n = num(after);
  check(near(n[1], -10, 0.05) || near(n[n.length - 1], -10, 0.05), `the arc's end is not on the line: ${after}`);
  await page.keyboard.press("Escape");
  return `${before} -> ${after}`;
});
await t.step("32.scissors", "32: Extend with the scissors - every line the drag crosses runs on", async () => {
  await stub(async () => {
    await line(0, 0, 30, 0);
    await line(0, 20, 30, 20);
    await line(0, 40, 30, 40);
    await line(80, -30, 80, 60);
  });
  await cmd(page, "EX");
  const a = await toScreen(page, 25, -10);
  const b = await toScreen(page, 25, 50);
  await page.mouse.move(a[0], a[1], { steps: 4 });
  await page.mouse.down();
  await page.mouse.move(b[0], b[1], { steps: 14 });
  await sleep(150);
  const add = await preview("_add");
  await shot(page, "2d-tools-32-extend-scissors");
  await page.mouse.up();
  await sleep(250);
  check(add.length === 3, `runs shown while dragging: ${add.length}`);
  const ls = await lines();
  check(has(ls, 0, 0, 80, 0) && has(ls, 0, 20, 80, 20) && has(ls, 0, 40, 80, 40), `after letting go: ${JSON.stringify(ls)}`);
  await page.keyboard.press("Escape");
});

// =============================================================================================== 33
await t.step("33.break", "33: Break asks for the object and where the gap ends - no length and no angle by the pointer", async () => {
  await stub(async () => line(0, 0, 100, 0));
  await tool(page, "BREAK", "Modyfikuj");
  await clickW(page, 30, 0);
  const q = await asking();
  check(q.startsWith("Drugi punkt przerwania"), `after the object: "${q}"`);
  await hoverW(page, 60, 6);
  const bx = await boxes();
  const cut = await preview("_cut");
  await shot(page, "2d-tools-33-break-no-angle");
  check(bx.length === 0, `boxes by the pointer: ${JSON.stringify(bx)}`);
  check(cut.length === 1 && near(num(cut[0].d)[0], 30, 0.5) && near(num(cut[0].d)[2], 60, 0.5), `the gap shown: ${cut.map((c) => c.d).join("; ")}`);
  await clickW(page, 60, 6);
  const s = await d2(page);
  check(!s.asking && (await boxes()).length === 0, `after the second click it still asks "${s.ask}" ${JSON.stringify(await boxes())}`);
  const ls = await lines();
  check(has(ls, 0, 0, 30, 0, 0.8) && has(ls, 60, 0, 100, 0, 0.8) && ls.length === 2, `the line after: ${JSON.stringify(ls)}`);
});
await t.step("33.break-at-point", "33: Break at point asks for the object and one point", async () => {
  await stub(async () => line(0, 0, 100, 0));
  await tool(page, "BREAKATPOINT", "Modyfikuj");
  await clickW(page, 30, 0);
  await hoverW(page, 50, 5);
  check((await boxes()).length === 0, `boxes by the pointer: ${JSON.stringify(await boxes())}`);
  await clickW(page, 50, 5);
  const ls = await lines();
  check(!(await d2(page)).asking, `still asking "${await asking()}"`);
  check(has(ls, 0, 0, 50, 0, 0.8) && has(ls, 50, 0, 100, 0, 0.8), `the line after: ${JSON.stringify(ls)}`);
});

// =============================================================================================== 34
const box = () => page.evaluate(() => {
  const i = document.querySelector(".d2-dyn-a input");
  const w = i.closest(".d2-dyn");
  return { shown: !w.hidden && w.getClientRects().length > 0, value: i.value, focused: document.activeElement === i, selected: i.selectionStart === 0 && i.selectionEnd === i.value.length && i.value.length > 0, label: w.querySelector(".d2-dyn-lab").textContent };
});
await t.step("34.1-picked-before", "34.1-2: a line picked, then Offset - no distance question with buttons; the distance box is in use at once, its last value selected", async () => {
  await stub(async () => {
    await line(0, 0, 100, 0);
    await line(0, 40, 100, 40);
  });
  await clickW(page, 50, 0);
  await tool(page, "OFFSET");
  await sleep(200);
  const s = await d2(page);
  check(s.ask === "Strona odsunięcia", `Offset asked: "${s.ask}"`);
  const b = await box();
  check(b.shown && b.focused && b.selected && b.value === "5", `the distance box: ${JSON.stringify(b)}`);
  return JSON.stringify(b);
});
await t.step("34.3-side-live", "34.3: the side follows the pointer, shown as it would be", async () => {
  await hoverW(page, 50, 12);
  const up = (await d2(page)).preview.map((p) => num(p.d));
  await hoverW(page, 50, -12);
  const down = (await d2(page)).preview.map((p) => num(p.d));
  await shot(page, "2d-tools-34-offset-live");
  check(up.length === 1 && near(up[0][1], 5, 0.01) && down.length === 1 && near(down[0][1], -5, 0.01), `above: ${JSON.stringify(up)} below: ${JSON.stringify(down)}`);
});
await t.step("34.2-typed", "34.2-4: a distance typed straight away (the box was never clicked) changes the copy shown; a click puts it down", async () => {
  await page.keyboard.type("12");
  await sleep(150);
  const p = (await d2(page)).preview.map((x) => num(x.d));
  check(p.length === 1 && near(p[0][1], -12, 0.01), `shown after typing 12: ${JSON.stringify(p)}`);
  await clickW(page, 50, -12);
  check(has(await lines(), 0, -12, 100, -12, 0.01), `after the click: ${JSON.stringify(await lines())}`);
});
await t.step("34.5-stays", "34.5 and 34.1: the tool stays on - the next line clicked, Enter ends the picking, the same distance is offered; Enter puts the copy on the pointer's side", async () => {
  const s = await d2(page);
  check(s.ask.startsWith("Obiekty do odsunięcia"), `after the first copy: "${s.ask}"`);
  await clickW(page, 50, 40);
  await page.keyboard.press("Enter");
  await sleep(200);
  const b = await box();
  check((await asking()) === "Strona odsunięcia" && b.value === "12" && b.selected && b.focused, `the box the second time: ${JSON.stringify(b)} asking "${await asking()}"`);
  await hoverW(page, 50, 60);
  await page.keyboard.press("Enter");
  await sleep(200);
  check(has(await lines(), 0, 52, 100, 52, 0.01), `after Enter: ${JSON.stringify(await lines())}`);
});
await t.step("34.6-options", "34.6: Through a point and Both sides are options (letters T and B, small buttons, the ▾ of the tool) - not asked each time", async () => {
  const chips = (await d2(page)).askButtons;
  await clickW(page, 50, 0);
  await page.keyboard.press("Enter");
  await sleep(200);
  const side = (await d2(page)).askButtons;
  check(side.some((c) => c.startsWith("Przez punkt")) && side.some((c) => c.startsWith("Obie strony")), `options offered: ${side.join(" | ")} (while picking: ${chips.join(" | ")})`);
  await page.keyboard.press("b");
  await sleep(200);
  await page.keyboard.press("Enter");
  await sleep(250);
  await hoverW(page, 50, 20);
  const p = (await d2(page)).preview.map((x) => num(x.d)[1]).sort((a, b) => a - b);
  check(p.length === 2 && near(p[0], -12, 0.01) && near(p[1], 12, 0.01), `both sides shown: ${JSON.stringify(p)}`);
  await page.keyboard.press("Escape");
  await sleep(150);
});

// =============================================================================================== 35
await t.step("35.look", "35: the question is a light line over the bottom bar - small, see-through, and a click on it goes to the drawing", async () => {
  await clear();
  await tool(page, "LINE");
  const m = await page.evaluate(() => {
    const a = document.querySelector(".d2-ask");
    const st = document.querySelector(".d2-stage").getBoundingClientRect();
    const r = a.getBoundingClientRect();
    const c = getComputedStyle(a);
    const alpha = Number((/rgba\([^)]*,\s*([\d.]+)\)/.exec(c.backgroundColor) ?? [0, 1])[1]);
    const txt = document.querySelector(".d2-ask-text").getBoundingClientRect();
    return { fromBottom: st.bottom - r.bottom, height: r.height, width: r.width, stage: st.width, alpha, pointer: c.pointerEvents, chip: getComputedStyle(a.querySelector(".d2-kw")).pointerEvents, chipH: a.querySelector(".d2-kw").getBoundingClientRect().height, tx: txt.left + txt.width / 2, ty: txt.top + txt.height / 2 };
  });
  check(m.fromBottom >= 0 && m.fromBottom < 30, `not at the bottom of the drawing: ${m.fromBottom}px above it`);
  check(m.height <= 64, `tall: ${m.height}px`);
  check(m.alpha < 0.8, `not see-through: alpha ${m.alpha}`);
  check(m.pointer === "none" && m.chip === "auto", `it takes clicks: ${m.pointer} / its buttons ${m.chip}`);
  check(m.chipH <= 24, `its buttons are big: ${m.chipH}px`);
  const top = await under(page, m.tx, m.ty);
  check(top.startsWith("svg"), `under a point of its text: ${top}`);
  // A click on its words is a click on the drawing: the line's first point lands there.
  await clickAt(page, m.tx, m.ty);
  const q = await asking();
  check(q === "Następny punkt", `after a click on the question's words: "${q}"`);
  await page.keyboard.press("Escape");
  await sleep(150);
  return `${Math.round(m.width)}×${Math.round(m.height)} px, ${Math.round(m.fromBottom)} px over the bottom, alpha ${m.alpha}`;
});

/** Each tool through, by the drawing and the keys alone. */
const through = async (id, title, fn) =>
  t.step(`35.${id}`, `35: ${title} - without one press on the question line`, async () => {
    const before = await page.evaluate(() => window.__askPresses);
    const note = await fn();
    await idle(page);
    const after = await page.evaluate(() => window.__askPresses);
    check(after === before, `the question line was pressed ${after - before} times`);
    return note;
  });
await through("line", "Line: three clicks and Esc", async () => {
  await clear();
  await tool(page, "LINE");
  await clickW(page, 10, 10);
  await clickW(page, 60, 10);
  await clickW(page, 60, 50);
  await page.keyboard.press("Escape");
  await sleep(250);
  const ls = await lines();
  check(ls.length === 2 && has(ls, 10, 10, 60, 10) && has(ls, 60, 10, 60, 50), `lines: ${JSON.stringify(ls)}`);
});
await through("circle", "Circle: the centre, a point on it, Esc", async () => {
  await clear();
  await tool(page, "CIRCLE");
  await clickW(page, 50, 30);
  await clickW(page, 70, 30);
  await page.keyboard.press("Escape");
  await sleep(250);
  const c = (await ents()).filter((e) => e.tag === "circle");
  check(c.length === 1 && near(Number(c[0].r), 20), `circles: ${JSON.stringify(c.map((x) => [x.cx, x.cy, x.r]))}`);
});
await through("rectangle", "Rectangle: two corners, Esc", async () => {
  await clear();
  await tool(page, "RECTANG");
  await clickW(page, 10, 10);
  await clickW(page, 70, 45);
  await page.keyboard.press("Escape");
  await sleep(250);
  const all = await ents();
  check(all.length === 1 && num(all[0].d).length >= 8, `objects: ${JSON.stringify(all.map((e) => e.d))}`);
});
await through("trim", "Trim: a click on the part", async () => {
  await grid();
  await tool(page, "TRIM");
  await clickW(page, 45, 0);
  check(has(await lines(), 0, 0, 30, 0) && has(await lines(), 60, 0, 120, 0), `lines: ${JSON.stringify(await lines())}`);
});
await through("offset", "Offset: the line clicked, Enter, the side clicked", async () => {
  await grid();
  await tool(page, "OFFSET");
  await clickW(page, 110, 0);
  await page.keyboard.press("Enter");
  await sleep(200);
  await clickW(page, 110, 30);
  const ls = await lines();
  check(ls.length === 5 && ls.some((l) => near(l[1], l[3], 0.01) && l[1] > 1), `lines: ${JSON.stringify(ls)}`);
});
await through("move", "Move: the object clicked, Enter, the base point, where to", async () => {
  await grid();
  await tool(page, "MOVE");
  await clickW(page, 30, 30);
  await page.keyboard.press("Enter");
  await sleep(200);
  await clickW(page, 45, 60);
  await clickW(page, 45, 75);
  check(has(await lines(), 30, -5, 30, 55), `lines: ${JSON.stringify(await lines())}`);
  check(!(await d2(page)).asking, `still asking "${await asking()}"`);
});
await through("copy", "Copy: the object clicked, the right button, the base point, where to, Enter", async () => {
  await grid();
  await tool(page, "COPY");
  await clickW(page, 30, 30);
  const [x, y] = await toScreen(page, 110, 60);
  await clickAt(page, x, y, { button: "right" });
  await sleep(200);
  await clickW(page, 45, 60);
  await clickW(page, 45, 75);
  await page.keyboard.press("Enter");
  await sleep(200);
  const ls = await lines();
  check(ls.length === 5 && has(ls, 30, -5, 30, 55) && has(ls, 30, -20, 30, 40), `lines: ${JSON.stringify(ls)}`);
});
await through("rotate", "Rotate: the object clicked, Enter, the point it turns round, the angle clicked", async () => {
  await stub(async () => line(0, 0, 50, 0));
  await tool(page, "ROTATE");
  await clickW(page, 25, 0);
  await page.keyboard.press("Enter");
  await sleep(200);
  await clickW(page, 0, 0);
  await clickW(page, 0, 40);
  const ls = await lines();
  check(!(await d2(page)).asking, `still asking "${await asking()}"`);
  check(has(ls, 0, 0, 0, 50, 1), `the line after: ${JSON.stringify(ls)}`);
});
await through("scale", "Scale: the object clicked, Enter, the base point, the factor typed and Enter", async () => {
  await stub(async () => line(0, 0, 50, 0));
  await tool(page, "SCALE");
  await clickW(page, 25, 0);
  await page.keyboard.press("Enter");
  await sleep(200);
  await clickW(page, 0, 0);
  await page.keyboard.type("2");
  await page.keyboard.press("Enter");
  await sleep(200);
  check(has(await lines(), 0, 0, 100, 0, 0.01), `the line after: ${JSON.stringify(await lines())}`);
});
await through("mirror", "Mirror: the object clicked, Enter, two points - done, the original kept, nothing asked after", async () => {
  await stub(async () => line(0, 10, 50, 10));
  await tool(page, "MIRROR");
  await clickW(page, 25, 10);
  await page.keyboard.press("Enter");
  await sleep(200);
  await clickW(page, 0, 30);
  await clickW(page, 60, 30);
  const s = await d2(page);
  check(!s.asking, `still asking "${s.ask}"`);
  const ls = await lines();
  check(ls.length === 2 && has(ls, 0, 10, 50, 10) && has(ls, 0, 50, 50, 50, 1), `lines: ${JSON.stringify(ls)}`);
});
await through("fillet", "Fillet: two lines clicked", async () => {
  await stub(async () => {
    await line(0, 0, 40, 0);
    await line(60, 20, 60, 60);
  });
  await tool(page, "FILLET");
  await clickW(page, 20, 0);
  await clickW(page, 60, 40);
  const ls = await lines();
  check(has(ls, 0, 0, 60, 0, 0.01) && has(ls, 60, 0, 60, 60, 0.01), `the corner after: ${JSON.stringify(ls)}`);
});
await through("chamfer", "Chamfer: two lines clicked", async () => {
  await stub(async () => {
    await line(0, 0, 60, 0);
    await line(60, 0, 60, 60);
  });
  await tool(page, "CHAMFER", "Modyfikuj");
  await clickW(page, 20, 0);
  await clickW(page, 60, 40);
  const ls = await lines();
  check(ls.length === 3, `lines after: ${JSON.stringify(ls)}`);
  await click(page, page.locator(".d2-rtab").first());
});
await through("hatch", "Hatch: a click inside the shape, Enter", async () => {
  await stub(async () => cmd(page, "REC", "0,0", "60,40"));
  await tool(page, "HATCH");
  await clickW(page, 30, 20);
  await page.keyboard.press("Enter");
  await sleep(300);
  const n = (await ents()).length;
  check(n === 2, `objects after: ${n}`);
});
await through("dimension", "Dimension: a click on the line, a click where the dimension goes", async () => {
  await stub(async () => line(0, 0, 80, 0));
  await tool(page, "DIMLINEAR");
  await clickW(page, 40, 0);
  await hoverW(page, 40, 20);
  check((await boxes()).length === 0, `boxes by the pointer: ${JSON.stringify(await boxes())}`);
  await clickW(page, 40, 20);
  const all = await ents();
  check(all.length === 2 && all.some((e) => /80/.test(e.text)), `objects after: ${JSON.stringify(all.map((e) => e.text))}`);
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
