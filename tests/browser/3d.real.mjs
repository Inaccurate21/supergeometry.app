/**
 * Reports 30, 31 and 36 - the 3D side: Trim in a sketch lighting the piece it would cut, the wheel of shortcuts (S) of
 * a sketch edited and kept, and Move's window following a handle while it is dragged (in a sketch, and for bodies).
 * Real mouse and keyboard only. The 3D view is a picture: what it shows is read off its pixels.
 *
 *   node tests/browser/3d.real.mjs
 */
import { open, start, suite, click, clickAt, sleep, check, shot } from "./lib.mjs";
import { pixels, count, isRed, isLine } from "./png.mjs";

const { browser, page, errors } = await open();
const t = suite("3d");
t.use(page);
await start(page);

const verb = (p, name) => p.locator("button.sn-verb", { hasText: name }).first();
const subject = (p = page) => p.evaluate(() => [...document.querySelectorAll(".sn-subject")].map((n) => n.textContent.trim()).join(" › "));
/** Into a sketch on the floor, the pointer out of the way. */
const sketchXY = async (p = page) => {
  await click(p, verb(p, "Szkic"));
  await sleep(500);
  await click(p, p.locator("button.sn-verb", { hasText: /^XY$/ }).first());
  await sleep(1500);
  await p.mouse.move(1320, 640);
  await sleep(250);
};
/** A line drawn with the Line tool: two clicks and Esc. */
const seg = async (x1, y1, x2, y2) => {
  await clickAt(page, x1, y1);
  await clickAt(page, x2, y2);
  await page.keyboard.press("Escape");
  await sleep(250);
};
/** The row a line across is drawn on (it lands on the grid, not just where it was clicked), and the columns of the uprights. */
const findLines = async () => {
  const img = await pixels(page, { x: 560, y: 150, width: 600, height: 420 });
  const rows = [];
  for (let y = 0; y < img.height; y++) if (count(img, { x: 60, y, width: 120, height: 1 }, isLine) > 100) rows.push(y + 150);
  const cols = [];
  for (let x = 0; x < img.width; x++) if (count(img, { x, y: 40, width: 1, height: 80 }, isLine) > 70) cols.push(x + 560);
  const mid = (a) => (a.length ? Math.round((a[0] + a[a.length - 1]) / 2) : NaN);
  const groups = [];
  for (const c of cols) (groups.length && c - groups[groups.length - 1][groups[groups.length - 1].length - 1] <= 2 ? groups[groups.length - 1] : groups[groups.push([]) - 1]).push(c);
  return { y: mid(rows), xs: groups.map(mid) };
};
/** Red and white along the line across, between two columns. */
const along = async (y, x0, x1) => {
  const img = await pixels(page, { x: x0, y: y - 6, width: x1 - x0, height: 13 });
  let runs = 0;
  let was = false;
  for (let x = 0; x < img.width; x++) {
    const red = count(img, { x, y: 0, width: 1, height: 13 }, isRed) > 0;
    if (red && !was) runs++;
    was = red;
  }
  return { red: count(img, { x: 0, y: 0, width: img.width, height: 13 }, isRed), white: count(img, { x: 0, y: 0, width: img.width, height: 13 }, isLine), runs };
};

// =============================================================================================== 30
let L = { y: NaN, xs: [] };
await t.step("30.setup", "30: a sketch with a line across two uprights, the Trim tool on (key T)", async () => {
  await sketchXY();
  await seg(600, 300, 1100, 300);
  await seg(800, 180, 800, 520);
  await seg(1000, 180, 1000, 520);
  // (Trim on first: the last line's size box and its number pad go, and the picture shows the lines alone.)
  await page.keyboard.press("t");
  await sleep(400);
  const s = await subject();
  check(/Przytnij/.test(s), `the tool on: ${s}`);
  await page.mouse.move(1320, 640);
  await sleep(300);
  L = await findLines();
  check(Number.isFinite(L.y) && L.xs.length === 2, `lines found on the picture: ${JSON.stringify(L)}`);
  return `the line across at y=${L.y}, the uprights at x=${L.xs.join(" and ")}`;
});
await t.step("30.hover", "30: the pointer over a piece with no button down - that piece shows red and dashed, the rest of the line does not", async () => {
  const [x1, x2] = L.xs;
  const before = await along(L.y, x1 + 6, x2 - 6);
  await page.mouse.move((x1 + x2) / 2, L.y + 30, { steps: 4 });
  await page.mouse.move((x1 + x2) / 2, L.y, { steps: 8 });
  await sleep(450);
  const inside = await along(L.y, x1 + 6, x2 - 6);
  const left = await along(L.y, 610, x1 - 6);
  const right = await along(L.y, x2 + 6, 1090);
  await shot(page, "3d-30-sketch-trim-hover", { x: 560, y: L.y - 120, width: 600, height: 240 });
  check(before.red === 0, `red there before the pointer came: ${before.red}`);
  check(inside.red > 150, `red on the piece under the pointer: ${inside.red} pixels`);
  check(inside.runs >= 5, `not dashed: ${inside.runs} runs of red`);
  check(inside.white === 0, `the line's own white still shows through the piece: ${inside.white} pixels`);
  check(left.red === 0 && right.red === 0, `red outside the piece: ${left.red} left, ${right.red} right`);
  check(left.white > 100 && right.white > 100, `the rest of the line is gone from sight: ${left.white} / ${right.white}`);
  return `${inside.red} red pixels in ${inside.runs} dashes on the piece, none beside it`;
});
await t.step("30.follows", "30: the red follows the pointer - off the line it goes, on the next piece it shows there", async () => {
  const [x1, x2] = L.xs;
  await page.mouse.move((x1 + x2) / 2, L.y + 60, { steps: 6 });
  await sleep(350);
  const off = await along(L.y, x1 + 6, x2 - 6);
  check(off.red === 0, `red left behind with the pointer away: ${off.red}`);
  await page.mouse.move(700, L.y, { steps: 8 });
  await sleep(450);
  const left = await along(L.y, 610, x1 - 6);
  const mid = await along(L.y, x1 + 6, x2 - 6);
  check(left.red > 100 && mid.red === 0, `on the left end piece: ${left.red} red there, ${mid.red} on the middle one`);
});
await t.step("30.click", "30: a click cuts the piece lit; the tool stays on, and the next piece lights and is cut the same way", async () => {
  const [x1, x2] = L.xs;
  await clickAt(page, (x1 + x2) / 2, L.y);
  await page.mouse.move((x1 + x2) / 2, L.y + 70, { steps: 5 });
  await sleep(450);
  const mid = await along(L.y, x1 + 6, x2 - 6);
  const left = await along(L.y, 610, x1 - 6);
  check(mid.white === 0 && mid.red === 0, `the piece is still drawn: ${mid.white} white, ${mid.red} red`);
  check(left.white > 100, "the left piece went with it");
  check(/Przytnij/.test(await subject()), `the tool went away: ${await subject()}`);
  await page.mouse.move(700, L.y, { steps: 8 });
  await sleep(400);
  const lit = await along(L.y, 610, x1 - 6);
  check(lit.red > 100, `the next piece does not light: ${lit.red}`);
  await clickAt(page, 700, L.y);
  await page.mouse.move(700, L.y + 70, { steps: 5 });
  await sleep(450);
  const gone = await along(L.y, 610, x1 - 6);
  check(gone.white === 0, `the second piece is still drawn: ${gone.white}`);
  await shot(page, "3d-30-sketch-trim-after", { x: 560, y: L.y - 120, width: 600, height: 240 });
});

await t.step("30.swipe", "30 (L33): with the button held, a stroke across several lines cuts the piece of each it passes over, the rest stays", async () => {
  const [x1, x2] = L.xs;
  // Two more lines across both uprights, above and below the first.
  await page.keyboard.press("l");
  await sleep(300);
  await seg(600, 230, 1100, 230);
  await seg(600, 450, 1100, 450);
  await page.keyboard.press("t");
  await sleep(400);
  await page.mouse.move(1320, 640);
  await sleep(300);
  /** Rows (near y) where the line across shows to the left of the first upright. */
  const rowNear = async (y) => {
    const img = await pixels(page, { x: 610, y: y - 25, width: x1 - 616, height: 50 });
    const rows = [];
    for (let r = 0; r < img.height; r++) if (count(img, { x: 0, y: r, width: img.width, height: 1 }, isLine) > (x1 - 616) * 0.6) rows.push(r + y - 25);
    return rows.length ? Math.round((rows[0] + rows[rows.length - 1]) / 2) : NaN;
  };
  const yA = await rowNear(230);
  const yB = await rowNear(450);
  check(Number.isFinite(yA) && Number.isFinite(yB), `the two new lines found: ${yA}, ${yB}`);
  const before = [await along(yA, x1 + 6, x2 - 6), await along(yB, x1 + 6, x2 - 6)];
  check(before.every((a) => a.white > 100), `their middle pieces drawn before: ${before.map((a) => a.white).join(", ")}`);
  // One stroke, button held, down between the uprights across both lines (not across the uprights). It starts on the
  // first line: a stroke from empty space draws a selection window instead (as designed - my first try began above it).
  const x = (x1 + x2) / 2;
  await page.mouse.move(x, yA, { steps: 3 });
  await sleep(200);
  await page.mouse.down();
  await page.mouse.move(x, yB + 40, { steps: 16 });
  await page.mouse.up();
  await page.mouse.move(1320, 640, { steps: 4 });
  await sleep(500);
  const mids = [await along(yA, x1 + 6, x2 - 6), await along(yB, x1 + 6, x2 - 6)];
  const ends = [await along(yA, 610, x1 - 6), await along(yA, x2 + 6, 1090), await along(yB, 610, x1 - 6), await along(yB, x2 + 6, 1090)];
  await shot(page, "3d-30-sketch-trim-swipe", { x: 560, y: yA - 60, width: 600, height: yB - yA + 120 });
  check(mids.every((a) => a.white === 0 && a.red === 0), `a middle piece is still drawn: ${mids.map((a) => a.white).join(", ")}`);
  check(ends.every((a) => a.white > 100), `an end piece went too: ${ends.map((a) => a.white).join(", ")}`);
  check(/Przytnij/.test(await subject()), `the tool went away: ${await subject()}`);
  // One undo takes the whole stroke back: both pieces return.
  await page.keyboard.press("Control+z");
  await sleep(600);
  const back = [await along(yA, x1 + 6, x2 - 6), await along(yB, x1 + 6, x2 - 6)];
  check(back.every((a) => a.white > 100), `one undo did not bring both back: ${back.map((a) => a.white).join(", ")}`);
  return `the two middle pieces cut by one stroke, the four end pieces kept; one undo brings both back`;
});

// =============================================================================================== 31
const wheel = (p = page) => p.evaluate(() => {
  const w = document.querySelector(".radial-wheel");
  if (!w) return null;
  return { editing: w.classList.contains("editing"), centre: w.querySelector(".radial-center")?.textContent ?? "", items: [...w.querySelectorAll(".radial-item .radial-label")].map((n) => n.textContent.trim()) };
});
const openWheel = async (p = page) => {
  await p.mouse.move(900, 430, { steps: 4 });
  await sleep(150);
  await p.keyboard.press("s");
  await sleep(450);
};
await t.step("31.opens", "31: in a sketch S opens the wheel of the sketch's tools, with ✎ in its middle (it can be edited)", async () => {
  await page.keyboard.press("l");
  await sleep(300);
  await openWheel();
  const w = await wheel();
  check(!!w, "no wheel opened");
  check(w.centre === "✎", `the middle of the wheel: "${w.centre}" (× closes it, ✎ edits it)`);
  check(w.items.includes("Linia"), `the sketch's tools on it: ${w.items.join(", ")}`);
  check(!w.items.includes("Przytnij"), "Trim is on the first screen already - nothing to add in this test");
  return w.items.join(", ");
});
await t.step("31.edit-add", "31: ✎ - the wheel is edited: + lists the sketch's tools, Trim is put on, ✓ keeps it", async () => {
  await click(page, ".radial-wheel .radial-center");
  await sleep(300);
  let w = await wheel();
  check(w.editing, "the wheel is not being edited after ✎");
  check((await page.locator(".radial-wheel .radial-item .radial-x").count()) > 3, "its tools have no × to take them off");
  await click(page, ".radial-wheel .radial-add");
  await sleep(300);
  check((await page.locator(".radial-pick").count()) === 1, "+ opened no list of tools");
  // Every tool of a sketch asked for is there to add.
  const names = await page.evaluate(() => [...document.querySelectorAll(".radial-pick .radial-pick-name")].map((n) => n.textContent.trim()));
  const want = ["Przytnij", "Przedłuż", "Odsuń krawędź", "Zaokrąglenie", "Linia", "Okrąg", "Prostokąt", "Wymiar"];
  const missing = want.filter((n) => !names.includes(n));
  check(!missing.length, `not in the list to add: ${missing.join(", ")} (it has: ${names.slice(0, 40).join(", ")})`);
  await click(page, ".radial-pick .radial-pick-search");
  await page.keyboard.type("Przytnij");
  await sleep(250);
  await click(page, page.locator(".radial-pick .radial-pick-row").filter({ has: page.locator(".radial-pick-name", { hasText: /^Przytnij$/ }) }).first());
  await sleep(200);
  await shot(page, "3d-31-wheel-adding-trim");
  await click(page, ".radial-pick .radial-pick-head .text-btn");
  await sleep(300);
  w = await wheel();
  check(w.editing && w.items.includes("Przytnij"), `Trim on the wheel being edited: ${w.items.join(", ")}`);
  await click(page, ".radial-wheel .radial-done");
  await sleep(300);
  w = await wheel();
  check(!w.editing && w.items.includes("Przytnij"), `after ✓: ${JSON.stringify(w)}`);
  await shot(page, "3d-31-wheel-with-trim");
  await page.keyboard.press("Escape");
  await sleep(250);
  check(!(await wheel()), "Esc did not close the wheel");
});
await t.step("31.reopen-run", "31: closed and opened again - Trim is on the wheel, and a click on it turns the Trim tool on", async () => {
  await openWheel();
  const w = await wheel();
  check(!!w && w.items.includes("Przytnij"), `the wheel opened again: ${JSON.stringify(w)}`);
  await click(page, page.locator(".radial-wheel .radial-item").filter({ has: page.locator(".radial-label", { hasText: /^Przytnij$/ }) }).first());
  await sleep(400);
  check(!(await wheel()), "the wheel stayed open");
  const s = await subject();
  check(/Przytnij/.test(s), `the tool on after the click: ${s}`);
});
// =============================================================================================== 36
/** The numbers a Move window shows, by its rows' names. */
const moveVals = (sel) => page.evaluate((s) => {
  const w = document.querySelector(s);
  if (!w) return null;
  const out = {};
  for (const r of w.querySelectorAll(".sk-move-row")) {
    const i = r.querySelector("input.sk-move-num");
    if (i) out[r.querySelector(".sk-move-label").textContent.trim()] = Number(i.value.replace(",", "."));
  }
  return out;
}, sel);
const SK = ".sk-move-dlg:not(.body-move-dlg)";
const BD = ".body-move-dlg";
/** A drag of a handle, the window read on the way with the button still down. */
const dragRead = async (sel, x0, y0, dx, dy, n = 5) => {
  await page.mouse.move(x0, y0, { steps: 5 });
  await sleep(200);
  await page.mouse.down();
  const seen = [];
  for (let k = 1; k <= n; k++) {
    await page.mouse.move(x0 + k * dx, y0 + k * dy, { steps: 4 });
    await sleep(110);
    seen.push(await moveVals(sel));
  }
  await page.mouse.up();
  await sleep(400);
  return { seen, after: await moveVals(sel) };
};
const rising = (a) => a.every((v, i) => i === 0 || Math.abs(v) >= Math.abs(a[i - 1]) - 1e-9) && Math.abs(a[a.length - 1]) > Math.abs(a[0]) && new Set(a).size >= 3;

let mid = [0, 0];
await t.step("36.sketch.setup", "36: in a sketch, a line picked for Move / Rotate - its window shows 0, 0, 0", async () => {
  // (A sketch of its own: the one above is left as it is.)
  await page.keyboard.press("Escape");
  await sleep(200);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await sleep(300);
  await page.keyboard.press("l");
  await sleep(250);
  await seg(600, 300, 1100, 300);
  await page.keyboard.press("v");
  await sleep(300);
  await page.mouse.move(1320, 640);
  await sleep(300);
  const img = await pixels(page, { x: 560, y: 240, width: 600, height: 120 });
  const rows = [];
  for (let y = 0; y < img.height; y++) if (count(img, { x: 60, y, width: 400, height: 1 }, isLine) > 300) rows.push(y + 240);
  const xs = [];
  for (let x = 0; x < img.width; x++) if (rows.length && count(img, { x, y: rows[0] - 240, width: 1, height: rows.length }, isLine) > 0) xs.push(x + 560);
  check(rows.length > 0 && xs.length > 300, `the line on the picture: rows ${rows.join()} cols ${xs.length}`);
  mid = [Math.round((xs[0] + xs[xs.length - 1]) / 2), Math.round((rows[0] + rows[rows.length - 1]) / 2)];
  await page.keyboard.press("m");
  await sleep(500);
  await clickAt(page, mid[0] - 90, mid[1]);
  await sleep(600);
  await page.mouse.move(1000, 620);
  await sleep(250);
  const v = await moveVals(SK);
  check(!!v, "no Move window");
  check(v["Odległość X"] === 0 && v["Odległość Y"] === 0 && v["Kąt"] === 0, `its numbers to begin with: ${JSON.stringify(v)}`);
  return `the line's middle at ${mid.join(", ")}`;
});
await t.step("36.sketch.arrow", "36: the arrow dragged - the X distance in the window changes as it goes, and stays at where it was let go", async () => {
  const r = await dragRead(SK, mid[0] + 55, mid[1], 20, 0);
  const xs = r.seen.map((v) => v["Odległość X"]);
  await shot(page, "3d-36-sketch-move-window");
  check(rising(xs), `X while dragging: ${xs.join(" → ")}`);
  check(r.after["Odległość X"] === xs[xs.length - 1] && r.after["Odległość X"] !== 0, `X after letting go: ${r.after["Odległość X"]} (it was ${xs[xs.length - 1]} at the end of the drag)`);
  check(r.seen.every((v) => v["Odległość Y"] === 0 && v["Kąt"] === 0), `the others moved too: ${JSON.stringify(r.seen[r.seen.length - 1])}`);
  // The line at the bottom says the same.
  const bar = await page.evaluate(() => [...document.querySelectorAll("#panel input[data-index]")].map((i) => Number(i.value.replace(",", "."))));
  check(bar[0] === r.after["Odległość X"], `the line at the bottom: ${bar.join(" | ")}`);
  mid = [mid[0] + 100, mid[1]];
  return `X: ${xs.join(" → ")}, then ${r.after["Odległość X"]}`;
});
await t.step("36.sketch.second", "36: the other arrow dragged next - Y goes on, X stays where it was", async () => {
  const x0 = (await moveVals(SK))["Odległość X"];
  const r = await dragRead(SK, mid[0], mid[1] - 55, 0, -18, 4);
  const ys = r.seen.map((v) => v["Odległość Y"]);
  check(rising(ys), `Y while dragging: ${ys.join(" → ")}`);
  check(r.seen.every((v) => v["Odległość X"] === x0) && r.after["Odległość X"] === x0, `X did not stay at ${x0}: ${JSON.stringify(r.after)}`);
  check(r.after["Odległość Y"] === ys[ys.length - 1], `Y after: ${r.after["Odległość Y"]}`);
  mid = [mid[0], mid[1] - 72];
  return `Y: ${ys.join(" → ")}`;
});
await t.step("36.sketch.ring", "36: the ring dragged - the angle in the window changes as it goes", async () => {
  const r = await dragRead(SK, mid[0] + 66, mid[1] - 66, -9, -9, 5);
  const as = r.seen.map((v) => v["Kąt"]);
  check(rising(as), `the angle while dragging: ${as.join(" → ")}`);
  check(r.after["Kąt"] === as[as.length - 1], `the angle after: ${r.after["Kąt"]}`);
  return `angle: ${as.join(" → ")}`;
});
await t.step("36.sketch.undo", "36: Undo, twice, then Redo, twice - the numbers go back with the line and come again with it", async () => {
  const now = await moveVals(SK);
  const back = [];
  for (const k of ["Control+z", "Control+z", "Control+y", "Control+y"]) {
    await page.keyboard.press(k);
    await sleep(500);
    back.push(await moveVals(SK));
  }
  const say = JSON.stringify(back);
  check(back[0]["Kąt"] === 0 && back[0]["Odległość X"] === now["Odległość X"] && back[0]["Odległość Y"] === now["Odległość Y"], `after one Undo (the turn): ${say}`);
  check(back[1]["Odległość Y"] === 0 && back[1]["Odległość X"] === now["Odległość X"], `after two (the way up): ${say}`);
  check(JSON.stringify(back[3]) === JSON.stringify(now), `done again: ${say}, before: ${JSON.stringify(now)}`);
  return say;
});
await t.step("36.sketch.typing", "36: the box being typed in is not written over - and the number typed is where the line goes, in all", async () => {
  const before = await moveVals(SK);
  const box = page.locator(`${SK} .sk-move-row`).filter({ has: page.locator(".sk-move-label", { hasText: "Odległość X" }) }).locator("input");
  await click(page, box);
  await page.keyboard.press("Control+a");
  await page.keyboard.type("77");
  // (Still in the box: nothing about it changes what is typed.)
  await sleep(300);
  check((await box.inputValue()) === "77", `the box while typed in: "${await box.inputValue()}"`);
  await page.keyboard.press("Enter");
  await sleep(400);
  const after = await moveVals(SK);
  check(after["Odległość X"] === 77 && after["Odległość Y"] === before["Odległość Y"], `after Enter: ${JSON.stringify(after)}`);
});
await t.step("36.sketch.leave", "(the sketch left)", async () => {
  await page.keyboard.press("Escape");
  await sleep(300);
  // (Out of the sketch by its own button on the line: Done while a tool is on, Exit when none is.)
  for (let i = 0; i < 4 && (await page.locator("button.sn-end-btn.sn-done, button.sn-end-btn.sn-exit").count()); i++) {
    await click(page, page.locator("button.sn-end-btn.sn-done, button.sn-end-btn.sn-exit").first());
    await sleep(800);
  }
  check((await page.locator(SK).count()) === 0, "the sketch's Move window is still open");
  check((await verb(page, "Utwórz").count()) === 1, "still in the sketch");
});

await t.step("36.body.setup", "36: a box made, Move / Rotate on it - the window shows 0, 0, 0, 0", async () => {
  await click(page, verb(page, "Utwórz"));
  await sleep(400);
  await click(page, verb(page, "Bryły podstawowe"));
  await sleep(400);
  await click(page, verb(page, "Prostopadłościan"));
  await sleep(900);
  await click(page, page.locator(".dialog .text-btn.primary").last());
  await sleep(3500);
  await click(page, verb(page, "Przekształć"));
  await sleep(400);
  await click(page, verb(page, "Przesuń/obróć"));
  await sleep(800);
  // The body is where the picture is not the view's own grey: found, then clicked.
  const img = await pixels(page, { x: 500, y: 200, width: 700, height: 500 });
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let y = 0; y < img.height; y += 4) for (let x = 0; x < img.width; x += 4) {
    const [r, g, b] = img.at(x, y);
    if (r > 110 && r < 215 && Math.abs(r - g) < 14 && b - r > 2 && b - r < 30) (sx += x), (sy += y), n++;
  }
  check(n > 200, `no body found on the picture (${n} points of its colour)`);
  await clickAt(page, 500 + sx / n, 200 + sy / n);
  await sleep(1200);
  const v = await moveVals(BD);
  check(!!v, "no Move window for the body");
  check(Object.values(v).every((x) => x === 0), `its numbers to begin with: ${JSON.stringify(v)}`);
});
/** The handle's parts, found on the picture by their colours (the dot white, the arrows red, green and blue). */
const handle = async () => {
  // (Round the body only: the sketch's white line further up is not the handle's dot.)
  const [X, Y] = [700, 300];
  const img = await pixels(page, { x: X, y: Y, width: 420, height: 260 });
  const pts = { red: [], blue: [], dot: [] };
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    const [r, g, b] = img.at(x, y);
    if (r > 215 && g < 95 && b < 95) pts.red.push([x + X, y + Y]);
    else if (b > 200 && r < 110 && g < 160 && g > 90) pts.blue.push([x + X, y + Y]);
    else if (r > 250 && g > 250 && b > 250) pts.dot.push([x + X, y + Y]);
  }
  const mean = (a) => (a.length ? [a.reduce((s, p) => s + p[0], 0) / a.length, a.reduce((s, p) => s + p[1], 0) / a.length] : null);
  return { dot: mean(pts.dot), red: pts.red, blue: pts.blue };
};
await t.step("36.body.arrow", "36: a body's arrow dragged - its distance in the window changes as it goes, and stays", async () => {
  const h = await handle();
  check(!!h.dot && h.red.length > 40, `the handle on the picture: dot ${JSON.stringify(h.dot)}, ${h.red.length} red points`);
  // The red arrow: the red points by the dot (further out the same red is the view's own X axis). It is taken by its
  // shaft, a little way from the dot, and pulled along its own way.
  const close = h.red.filter((p) => { const d = Math.hypot(p[0] - h.dot[0], p[1] - h.dot[1]); return d > 14 && d < 80; });
  check(close.length > 30, `the red arrow by the dot: ${close.length} points`);
  const u = [close.reduce((s2, p) => s2 + p[0] - h.dot[0], 0) / close.length, close.reduce((s2, p) => s2 + p[1] - h.dot[1], 0) / close.length];
  const len = Math.hypot(...u);
  const grab = [h.dot[0] + (u[0] / len) * 52, h.dot[1] + (u[1] / len) * 52];
  const r = await dragRead(BD, grab[0], grab[1], (u[0] / len) * 22, (u[1] / len) * 22, 5);
  const xs = r.seen.map((v) => v["Odległość X"]);
  await shot(page, "3d-36-body-move-window");
  check(rising(xs), `X while dragging: ${xs.join(" → ")}`);
  check(r.after["Odległość X"] === xs[xs.length - 1], `X after letting go: ${r.after["Odległość X"]}`);
  return `X: ${xs.join(" → ")}, then ${r.after["Odległość X"]}`;
});
await t.step("36.body.typing-then-button", "36: a number typed in the body's window, then another of its buttons pressed at once - the number is taken and the button answers that first press", async () => {
  const box = page.locator(`${BD} .sk-move-row`).filter({ has: page.locator(".sk-move-label", { hasText: "Odległość Y" }) }).locator("input");
  await click(page, box);
  await page.keyboard.press("Control+a");
  await page.keyboard.type("15");
  // (No Enter: straight on to the X button of "turn about".)
  const axis = page.locator(`${BD} .sk-move-row`).filter({ has: page.locator(".sk-move-label", { hasText: "Obrót wokół" }) }).locator("button").nth(0);
  await click(page, axis);
  await sleep(400);
  const v = await moveVals(BD);
  const on = await page.locator(`${BD} .sk-move-row`).filter({ has: page.locator(".sk-move-label", { hasText: "Obrót wokół" }) }).locator("button").nth(0).evaluate((b) => b.classList.contains("on"));
  check(v["Odległość Y"] === 15, `the number typed was not taken: ${JSON.stringify(v)}`);
  check(on, "the X button's first press did nothing (the number was taken, and the button was built again under the press)");
});
await t.step("36.body.ok", "36: OK in the window keeps the move", async () => {
  await click(page, `${BD} .sk-move-ok`);
  await sleep(1500);
  check((await page.locator(BD).count()) === 0, "the window is still open after OK");
});

await t.step("31.kept", "31: kept on this device - the page loaded again: the model's own wheel has none of the sketch's tools, and in a new sketch S still has Trim on its wheel", async () => {
  await page.reload({ waitUntil: "load" });
  await start(page);
  await openWheel();
  const model = await wheel();
  check(!!model && !model.items.includes("Przytnij") && !model.items.includes("Linia"), `the model's wheel: ${JSON.stringify(model)}`);
  await page.keyboard.press("Escape");
  await sleep(250);
  await sketchXY();
  await openWheel();
  const w = await wheel();
  check(!!w && w.items.includes("Przytnij") && w.centre === "✎", `the sketch's wheel after loading again: ${JSON.stringify(w)}`);
  await page.keyboard.press("Escape");
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
