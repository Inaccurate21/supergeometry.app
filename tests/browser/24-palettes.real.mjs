/**
 * Report 24 (and 4, 12): the Layers palette of 2D design - docked and floating - and the other windows that can be
 * moved (Properties, Object snaps, the dialogs). Every button pressed with the real mouse; what it did read off the page.
 *
 *   node tests/browser/24-palettes.real.mjs
 */
import { open, start2D, suite, click, clickAt, drag, sleep, check, d2, cmd, idle, tool, clickW, target } from "./lib.mjs";

const { browser, page, errors } = await open();
const t = suite("24-palettes");
t.use(page);
await start2D(page);

const LAY = '.d2-pal[data-pal="layers"]';
const PRO = '.d2-pal[data-pal="props"]';
const rows = () => page.locator(`${LAY} .d2-layer`);
const menuRows = () => page.locator("#ctx-menu .ctx-row");
const menuOpen = async () => (await page.locator("#ctx-menu").count()) > 0;
const dialogOpen = async () => (await page.locator(".dialog-back .dialog").count()) > 0;
/** A layer's row (by its place in the list) as the page shows it. */
const layer = (i) =>
  page.evaluate(
    ([sel, n]) => {
      const r = document.querySelectorAll(`${sel} .d2-layer`)[n];
      if (!r) return null;
      const b = [...r.querySelectorAll(".d2-lbtn:not(.d2-lren)")].map((x) => x.textContent);
      return { name: r.querySelector(".d2-lname")?.textContent ?? "", current: r.classList.contains("current"), on: b[0], frozen: b[1], locked: b[2], plot: b[3], color: getComputedStyle(r.querySelector(".d2-lcolor .d2-swatch")).backgroundColor, lt: r.querySelectorAll(".d2-lsel")[0]?.textContent, lw: r.querySelectorAll(".d2-lsel")[1]?.textContent };
    },
    [LAY, i],
  );
const nth = (i, sel) => page.locator(`${LAY} .d2-layer`).nth(i).locator(sel);
const isFloat = (pal) => page.evaluate((s) => !!document.querySelector(s)?.classList.contains("float"), pal);

// A line to have something on a layer, and to pick later.
await cmd(page, "L", "0,0", "100,0", "");
await idle(page);

/** The Layers palette, every button of it - as it stands now (docked or floating). */
async function layers(mode) {
  const id = (s) => `24.${mode}.${s}`;
  await t.step(id("new"), `Layers (${mode}): New opens its window, OK adds the layer`, async () => {
    const before = await rows().count();
    await click(page, `${LAY} .d2-side-head .text-btn >> nth=0`);
    check(await dialogOpen(), "New: no window opened");
    await click(page, ".dialog .dialog-field .text-field");
    await page.keyboard.press("Control+a");
    await page.keyboard.type(`Test-${mode}`);
    await click(page, ".dialog .panel-buttons button >> nth=1");
    await sleep(200);
    check(!(await dialogOpen()), "the window stayed open after OK");
    const after = await rows().count();
    check(after === before + 1, `layers: ${before} -> ${after}`);
    const last = await layer(after - 1);
    check(last.name === `Test-${mode}` && last.current, `the new layer: ${JSON.stringify(last)}`);
    return `${before} -> ${after} layers`;
  });
  await t.step(id("more"), `Layers (${mode}): ⋯ opens its menu`, async () => {
    await click(page, `${LAY} .d2-side-head .text-btn >> nth=1`);
    check(await menuOpen(), "⋯: no menu opened");
    const n = await menuRows().count();
    check(n >= 4, `menu rows: ${n}`);
    await page.keyboard.press("Escape");
    await sleep(150);
    check(!(await menuOpen()), "Esc left the menu open");
    return `${n} rows`;
  });
  // The switches of a layer that is not the current one (the third: Hidden).
  const R = 2;
  await t.step(id("onoff"), `Layers (${mode}): the bulb turns a layer off and on`, async () => {
    const a = await layer(R);
    await click(page, nth(R, ".d2-lbtn:not(.d2-lren) >> nth=0"));
    const b = await layer(R);
    check(a.on !== b.on, `on/off did not change: ${a.on} -> ${b.on}`);
    return `${a.on} -> ${b.on}`;
  });
  await t.step(id("freeze"), `Layers (${mode}): freeze / thaw`, async () => {
    const a = await layer(R);
    await click(page, nth(R, ".d2-lbtn:not(.d2-lren) >> nth=1"));
    const b = await layer(R);
    check(a.frozen !== b.frozen, `freeze did not change: ${a.frozen} -> ${b.frozen}`);
    return `${a.frozen} -> ${b.frozen}`;
  });
  await t.step(id("lock"), `Layers (${mode}): lock / unlock`, async () => {
    const a = await layer(R);
    await click(page, nth(R, ".d2-lbtn:not(.d2-lren) >> nth=2"));
    const b = await layer(R);
    check(a.locked !== b.locked, `lock did not change: ${a.locked} -> ${b.locked}`);
    return `${a.locked} -> ${b.locked}`;
  });
  await t.step(id("plot"), `Layers (${mode}): printed or not`, async () => {
    const a = await layer(R);
    await click(page, nth(R, ".d2-lbtn:not(.d2-lren) >> nth=3"));
    const b = await layer(R);
    check(a.plot !== b.plot, `plot did not change: ${a.plot} -> ${b.plot}`);
    return `${a.plot} -> ${b.plot}`;
  });
  await t.step(id("colour"), `Layers (${mode}): the colour button opens the colours, a pick changes it`, async () => {
    const a = await layer(R);
    await click(page, nth(R, ".d2-lcolor"));
    check(await menuOpen(), "colour: no menu opened");
    await click(page, menuRows().nth(mode === "docked" ? 0 : 2));
    await sleep(150);
    const b = await layer(R);
    check(a.color !== b.color, `colour did not change: ${a.color} -> ${b.color}`);
    return `${a.color} -> ${b.color}`;
  });
  await t.step(id("linetype"), `Layers (${mode}): the linetype button, a pick changes it`, async () => {
    const a = await layer(R);
    await click(page, nth(R, ".d2-lsel >> nth=0"));
    check(await menuOpen(), "linetype: no menu opened");
    await click(page, menuRows().nth(mode === "docked" ? 3 : 0));
    await sleep(150);
    const b = await layer(R);
    check(a.lt !== b.lt, `linetype did not change: ${a.lt} -> ${b.lt}`);
    return `${a.lt} -> ${b.lt}`;
  });
  await t.step(id("lineweight"), `Layers (${mode}): the lineweight button, a pick changes it`, async () => {
    const a = await layer(R);
    await click(page, nth(R, ".d2-lsel >> nth=1"));
    check(await menuOpen(), "lineweight: no menu opened");
    await click(page, menuRows().nth(mode === "docked" ? 5 : 3));
    await sleep(150);
    const b = await layer(R);
    check(a.lw !== b.lw, `lineweight did not change: ${a.lw} -> ${b.lw}`);
    return `${a.lw} -> ${b.lw}`;
  });
  await t.step(id("current"), `Layers (${mode}): the tick makes a layer current`, async () => {
    await click(page, nth(1, ".d2-lcur"));
    const b = await layer(1);
    check(b.current, "the second layer is not current after its tick was pressed");
  });
  await t.step(id("rename"), `Layers (${mode}): the pencil renames a layer in its place`, async () => {
    const n = (await rows().count()) - 1;
    await click(page, nth(n, ".d2-lren"));
    check((await page.locator(`${LAY} .d2-lname-edit`).count()) === 1, "no field to type the name in");
    await page.keyboard.press("Control+a");
    await page.keyboard.type(`Renamed-${mode}`);
    await page.keyboard.press("Enter");
    await sleep(200);
    const b = await layer(n);
    check(b.name === `Renamed-${mode}`, `the name: ${b.name}`);
  });
  await t.step(id("rename-then-button"), `Layers (${mode}): a name left by pressing another button - that button works at once`, async () => {
    const n = (await rows().count()) - 1;
    await click(page, nth(n, ".d2-lren"));
    check((await page.locator(`${LAY} .d2-lname-edit`).count()) === 1, "no field to type the name in");
    // (Nothing typed: the field only left, by pressing the bulb of another layer.)
    const a = await layer(R);
    await click(page, nth(R, ".d2-lbtn:not(.d2-lren) >> nth=0"));
    const b = await layer(R);
    check(a.on !== b.on, `the first press on the bulb did nothing: ${a.on} -> ${b.on}`);
  });
  await t.step(id("menu-all-on"), `Layers (${mode}): ⋯ → all layers on and thawed`, async () => {
    // (Whatever the steps before left: off and frozen first.)
    if ((await layer(R)).on !== "○") await click(page, nth(R, ".d2-lbtn:not(.d2-lren) >> nth=0"));
    if ((await layer(R)).frozen !== "❄") await click(page, nth(R, ".d2-lbtn:not(.d2-lren) >> nth=1"));
    const a = await layer(R);
    check(a.on === "○" && a.frozen === "❄", `not off and frozen to begin with: ${JSON.stringify(a)}`);
    await click(page, `${LAY} .d2-side-head .text-btn >> nth=1`);
    await click(page, menuRows().nth(0));
    await sleep(200);
    const b = await layer(R);
    check(b.on === "💡" && b.frozen === "☀", `after "all on": ${JSON.stringify(b)}`);
  });
  await t.step(id("menu-unlock"), `Layers (${mode}): ⋯ → unlock all layers`, async () => {
    if ((await layer(R)).locked !== "🔒") await click(page, nth(R, ".d2-lbtn:not(.d2-lren) >> nth=2"));
    check((await layer(R)).locked === "🔒", "not locked to begin with");
    await click(page, `${LAY} .d2-side-head .text-btn >> nth=1`);
    await click(page, menuRows().nth(1));
    await sleep(200);
    check((await layer(R)).locked === "🔓", "still locked");
  });
  await t.step(id("menu-state"), `Layers (${mode}): ⋯ → save a layer state, then restore it`, async () => {
    await click(page, `${LAY} .d2-side-head .text-btn >> nth=1`);
    const n0 = await menuRows().count();
    await click(page, menuRows().nth(3));
    check(await dialogOpen(), "Save layer state: no window opened");
    await click(page, ".dialog .panel-buttons button >> nth=1");
    await sleep(200);
    // Changed after it was saved: the layer off.
    await click(page, nth(R, ".d2-lbtn:not(.d2-lren) >> nth=0"));
    check((await layer(R)).on === "○", "the layer did not go off");
    await click(page, `${LAY} .d2-side-head .text-btn >> nth=1`);
    const n1 = await menuRows().count();
    check(n1 === n0 + 1 || mode !== "docked", `no row to restore the state: ${n0} -> ${n1} rows`);
    await click(page, menuRows().nth(n1 - 1));
    await sleep(200);
    check((await layer(R)).on === "💡", "the state restored did not turn the layer on again");
  });
  await t.step(id("menu-delete-empty"), `Layers (${mode}): ⋯ → delete layers with nothing on them`, async () => {
    const before = await rows().count();
    await click(page, `${LAY} .d2-side-head .text-btn >> nth=1`);
    await click(page, menuRows().nth(2));
    await sleep(200);
    const after = await rows().count();
    check(after < before && after >= 1, `layers: ${before} -> ${after}`);
    return `${before} -> ${after} layers`;
  });
}

// ---- Docked at the right.
await t.step("24.open", "The Layers button on the bar opens the palette", async () => {
  await click(page, ".d2-bar > .text-btn >> nth=0");
  check((await page.locator(LAY).count()) === 1, "no Layers palette");
  check(!(await isFloat(LAY)), "it opened floating");
});
await layers("docked");
await page.keyboard.press("Control+z");

// ---- Floating: its pin, then every button again.
await t.step("24.float", "The palette's pin floats it", async () => {
  await click(page, `${LAY} .d2-pal-head .d2-pal-btn >> nth=0`);
  check(await isFloat(LAY), "the palette did not float");
});
// (The layers the docked run deleted: back, by a fresh drawing's own - undo as far as the first line.)
for (let i = 0; i < 40; i++) await page.keyboard.press("Control+z");
await sleep(200);
await cmd(page, "L", "0,0", "100,0", "");
await idle(page);
await layers("float");
await t.step("24.float.drag", "The floating palette moved by its title bar; its buttons still work where it is put", async () => {
  const a = await page.locator(LAY).boundingBox();
  const h = await target(page, `${LAY} .d2-pal-title`);
  await drag(page, h.x, h.y, h.x - 260, h.y + 90);
  const b = await page.locator(LAY).boundingBox();
  check(Math.abs(b.x - (a.x - 260)) < 6 && Math.abs(b.y - (a.y + 90)) < 6, `moved from ${a.x},${a.y} to ${b.x},${b.y}`);
  await click(page, `${LAY} .d2-side-head .text-btn >> nth=1`);
  check(await menuOpen(), "⋯ after the move: no menu opened");
  await page.keyboard.press("Escape");
  await sleep(120);
});
await t.step("24.float.close", "The floating palette's × closes it", async () => {
  await click(page, `${LAY} .d2-pal-head .d2-pal-btn >> nth=1`);
  check((await page.locator(LAY).count()) === 0, "the palette is still there");
});
await t.step("24.reopen-dock", "Opened again it floats where it was; its pin docks it; × closes it docked", async () => {
  await click(page, ".d2-bar > .text-btn >> nth=0");
  check(await isFloat(LAY), "it did not come back floating");
  await click(page, `${LAY} .d2-pal-head .d2-pal-btn >> nth=0`);
  check(!(await isFloat(LAY)), "the pin did not dock it");
  await click(page, `${LAY} .d2-pal-head .d2-pal-btn >> nth=1`);
  check((await page.locator(LAY).count()) === 0, "docked: × did not close it");
});

// ---- Properties: docked and floating, with a line picked.
const prop = (label) => page.locator(`${PRO} .d2-prop`).filter({ has: page.locator(".d2-prop-k", { hasText: label }) });
async function props(mode) {
  const id = (s) => `24.props.${mode}.${s}`;
  await t.step(id("pick"), `Properties (${mode}): a line picked shows its properties`, async () => {
    await idle(page);
    await clickW(page, 50, 0);
    const n = await page.locator(`${PRO} .d2-prop`).count();
    check(n >= 8, `rows shown: ${n}`);
  });
  await t.step(id("layer"), `Properties (${mode}): the layer button lists the layers, a pick moves the line`, async () => {
    const b = page.locator(`${PRO} .d2-prop .d2-prop-v`).nth(0);
    const a = await b.textContent();
    await click(page, b);
    check(await menuOpen(), "no list of layers");
    await click(page, menuRows().nth(mode === "docked" ? 1 : 0));
    await sleep(200);
    const c = await page.locator(`${PRO} .d2-prop .d2-prop-v`).nth(0).textContent();
    check(a !== c, `the layer did not change: ${a} -> ${c}`);
    return `${a.trim()} -> ${c.trim()}`;
  });
  await t.step(id("value-then-button"), `Properties (${mode}): a length typed, then another button pressed at once - the value is taken and the button answers the first press`, async () => {
    const before = (await d2(page)).ents[0].d;
    const len = page.locator(`${PRO} .d2-prop-in`).nth(4);
    await click(page, len);
    await page.keyboard.press("Control+a");
    await page.keyboard.type(mode === "docked" ? "150" : "175");
    // (No Enter: straight on to the colour button.)
    await click(page, page.locator(`${PRO} .d2-prop .d2-prop-v`).nth(1));
    const opened = await menuOpen();
    const after = (await d2(page)).ents[0].d;
    check(before !== after, `the length typed was not taken: ${before}`);
    check(opened, "the colour button's first press did nothing (the length was taken, the button built again under the press)");
    await click(page, menuRows().nth(mode === "docked" ? 2 : 4));
    await sleep(150);
    return `${before} -> ${after}`;
  });
  await t.step(id("linetype"), `Properties (${mode}): the linetype button, a pick changes the line`, async () => {
    const before = (await d2(page)).ents[0].dash;
    await click(page, page.locator(`${PRO} .d2-prop .d2-prop-v`).nth(2));
    check(await menuOpen(), "no list of linetypes");
    await click(page, menuRows().nth(mode === "docked" ? 2 : 3));
    await sleep(200);
    const after = (await d2(page)).ents[0].dash;
    check(before !== after, `the dashes did not change: "${before}" -> "${after}"`);
  });
}
await t.step("24.props.open", "Properties is open, docked", async () => {
  if ((await page.locator(PRO).count()) === 0) await click(page, ".d2-bar > .text-btn >> nth=1");
  check((await page.locator(PRO).count()) === 1 && !(await isFloat(PRO)), "no docked Properties palette");
});
await props("docked");
await t.step("24.props.float", "Properties' pin floats it", async () => {
  await click(page, `${PRO} .d2-pal-head .d2-pal-btn >> nth=0`);
  check(await isFloat(PRO), "it did not float");
});
await props("float");
await t.step("24.props.both-float", "Both palettes floating, one over the other: the one pressed comes to the front, and its button answers that same press", async () => {
  await click(page, ".d2-bar > .text-btn >> nth=0");
  if (!(await isFloat(LAY))) await click(page, `${LAY} .d2-pal-head .d2-pal-btn >> nth=0`);
  check(await isFloat(LAY) && (await isFloat(PRO)), "not both floating");
  // Each put in its place by its title bar: Layers at the left, Properties over its lower right part.
  const put = async (pal, x, y) => {
    const h = await target(page, `${pal} .d2-pal-title`, { fx: 0.3 });
    const b = await page.locator(pal).boundingBox();
    await drag(page, h.x, h.y, h.x + (x - b.x), h.y + (y - b.y));
  };
  await put(PRO, 900, 420);
  await put(LAY, 300, 240);
  await put(PRO, 480, 400);
  const L = await page.locator(LAY).boundingBox();
  const P = await page.locator(PRO).boundingBox();
  check(P.x < L.x + L.width - 40 && P.y < L.y + L.height - 40, `they do not overlap: ${JSON.stringify(L)} ${JSON.stringify(P)}`);
  const over = [P.x + 30, P.y + 60];
  const topIs = () => page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest(".d2-pal")?.getAttribute("data-pal") ?? "", over);
  check((await topIs()) === "props", `Properties (moved last) is not on top where they overlap: ${await topIs()}`);
  // Layers pressed on its ⋯ (in sight above Properties): the menu opens on that press, and Layers is in front.
  await click(page, `${LAY} .d2-side-head .text-btn >> nth=1`);
  check(await menuOpen(), "Layers (behind): ⋯ opened no menu on the first press");
  await page.keyboard.press("Escape");
  await sleep(120);
  check((await topIs()) === "layers", `Layers pressed did not come to the front: ${await topIs()}`);
  // Properties pressed on its pin (in sight right of Layers): docked by that press.
  await click(page, `${PRO} .d2-pal-head .d2-pal-btn >> nth=0`);
  check(!(await isFloat(PRO)), "Properties' pin (pressed while behind) did not dock it");
});
await t.step("24.props.close", "Properties' × closes it", async () => {
  await click(page, `${PRO} .d2-pal-head .d2-pal-btn >> nth=1`);
  check((await page.locator(PRO).count()) === 0, "Properties is still there");
  await click(page, `${LAY} .d2-pal-head .d2-pal-btn >> nth=1`);
  check((await page.locator(LAY).count()) === 0, "Layers is still there");
});

// ---- The Object snaps window (moved by its title, sized by its edges).
await t.step("24.osnap", "Object snaps window: opens from OSNAP's right click, a tile switches, moved by its title, × closes", async () => {
  await idle(page);
  const os = page.locator(".d2-status .d2-toggle", { hasText: "OSNAP" });
  await click(page, os, { button: "right" });
  check((await page.locator(".d2-osnap").count()) === 1, "no window");
  const tile = page.locator(".d2-osnap .d2-osnap-tile").nth(0);
  const a = await tile.evaluate((n) => n.classList.contains("on"));
  await click(page, tile);
  const b = await page.locator(".d2-osnap .d2-osnap-tile").nth(0).evaluate((n) => n.classList.contains("on"));
  check(a !== b, "the first tile did not switch");
  await click(page, page.locator(".d2-osnap .d2-osnap-tile").nth(0));
  const r0 = await page.locator(".d2-osnap").boundingBox();
  const h = await target(page, ".d2-osnap .d2-osnap-title");
  await drag(page, h.x, h.y, h.x - 200, h.y - 120);
  const r1 = await page.locator(".d2-osnap").boundingBox();
  check(Math.abs(r1.x - (r0.x - 200)) < 8, `not moved: ${r0.x} -> ${r1.x}`);
  await click(page, page.locator(".d2-osnap .d2-osnap-foot .text-btn").nth(1));
  check((await page.locator(".d2-osnap .d2-osnap-tile.on").count()) === 0, "Clear all left some on");
  await click(page, page.locator(".d2-osnap .d2-osnap-foot .text-btn").nth(0));
  check((await page.locator(".d2-osnap .d2-osnap-tile:not(.on)").count()) === 0, "Select all left some off");
  await click(page, ".d2-osnap .bim-close");
  check((await page.locator(".d2-osnap").count()) === 0, "× did not close it");
});

// ---- A dialog moved, then used.
await t.step("24.dialog", "A dialog (New layer) moved by its title: its field and buttons still answer", async () => {
  await click(page, ".d2-bar > .text-btn >> nth=0");
  await click(page, `${LAY} .d2-side-head .text-btn >> nth=0`);
  check(await dialogOpen(), "no window");
  const h = await target(page, ".dialog .panel-title");
  await drag(page, h.x, h.y, h.x + 180, h.y + 100);
  await click(page, ".dialog .dialog-field .text-field");
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Moved");
  const before = await rows().count();
  await click(page, ".dialog .panel-buttons button >> nth=1");
  await sleep(200);
  check((await rows().count()) === before + 1, "OK after the move added no layer");
  await click(page, `${LAY} .d2-pal-head .d2-pal-btn >> nth=1`);
});

// ---- The other windows of 2D design: printing, and the two of blocks.
await t.step("24.print", "The print window: its × and its Cancel each close it at the first press", async () => {
  await idle(page);
  for (const how of [".plot-win .plot-x", ".plot-win .plot-foot .text-btn >> nth=3"]) {
    await click(page, ".d2-bar > .text-btn >> nth=2");
    check((await page.locator(".plot-win").count()) === 1, "the print window did not open");
    await click(page, how);
    check((await page.locator(".plot-win").count()) === 0, `still open after ${how}`);
  }
});
await t.step("24.block", "The block windows: what becomes of the objects is chosen, Make the block makes it; Insert's window lists it, and a click on it puts it in", async () => {
  await idle(page);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await sleep(200);
  await cmd(page, "L", "0,0", "40,0", "");
  await cmd(page, "L", "0,0", "0,30", "");
  await idle(page);
  await page.keyboard.press("Control+a");
  await sleep(150);
  await tool(page, "BLOCK");
  await clickW(page, 0, 0);
  check((await page.locator(".d2-modal").count()) === 1, "no window to name the block");
  // "Leave them as they are" (the second of the three), then Make the block.
  const keep = page.locator(".d2-modal .d2-modal-radio input").nth(1);
  await click(page, keep);
  check(await keep.isChecked(), "the choice did not take the first press");
  await click(page, ".d2-modal .d2-modal-foot .text-btn.primary");
  await sleep(250);
  check((await page.locator(".d2-modal").count()) === 0, "the window stayed open after Make the block");
  check((await d2(page)).ents.length === 2, `the two lines were to stay as they are: ${(await d2(page)).ents.length} objects`);
  await idle(page);
  await tool(page, "INSERT");
  check((await page.locator(".d2-modal .d2-block-tile").count()) === 1, "Insert's window does not list the block");
  await click(page, ".d2-modal .d2-block-tile");
  await sleep(250);
  check((await page.locator(".d2-modal").count()) === 0, "the window stayed open after the block was clicked");
  await clickW(page, 80, 20);
  await idle(page);
  check((await d2(page)).ents.length === 3, `the block put in: ${(await d2(page)).ents.length} objects`);
  await click(page, page.locator(".d2-rtab").first());
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
