/**
 * Surface structure (asked for 26.12: 150+ patterns to put on surfaces and walls, with a preview): a 20 mm box, the
 * tool opened from the menu, a face tapped; the window lists 160 patterns with their pictures, by kind and by a word
 * typed; tapping one shows it on the box (the preview finer than the box), a depth typed changes it; "the faces picked"
 * keeps it to the face tapped; Apply keeps it with the project, undone and redone. Real mouse and keyboard; the app's
 * state only read. Then the 3MF file saved: the honeycomb in it, on the top only.
 *
 *   node tests/browser/texture-01.real.mjs
 */
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";
import { menu, dialogOk } from "./toolkit.mjs";

// (No system "Save as" window: in a browser with no screen it never answers - the file comes down as a download.)
const { browser, page, errors } = await open({ init: () => { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } });
const t = suite("texture-01");
t.use(page);
await start(page);
const TOP = [900, 250];
await menu(page, "Utwórz", "Bryły podstawowe", "Prostopadłościan");
await sleep(400);
await dialogOk(page);
await sleep(800);
await click(page, page.locator("button.right-btn", { hasText: "Dopasuj" }).first());
await sleep(1200);

const W = ".tex-win";
const tris = () => page.evaluate((w) => Number(document.querySelector(w)?.dataset.previewTriangles ?? 0), W);
const kept = () => page.evaluate(() => window.sg?.app?.store?.doc?.textures ?? {});

await t.step("1", "opened on a face: 160 patterns, each with its picture", async () => {
  await menu(page, "Utwórz", "Struktura powierzchni");
  await sleep(500);
  await clickAt(page, ...TOP);
  await sleep(2500);
  check(await page.locator(W).isVisible(), "no window");
  const head = (await page.locator(`${W} .sel-filter-head`).innerText()).trim();
  check(/Struktura powierzchni/.test(head), head);
  await click(page, page.locator(`${W} .tex-group`, { hasText: /Wszystkie \(160\)/ }));
  await sleep(1500);
  const n = await page.locator(`${W} .tex-cell`).count();
  const pics = await page.evaluate((w) => Array.from(document.querySelectorAll(`${w} .tex-pic`)).filter((i) => i.src.startsWith("data:image/png")).length, W);
  check(n === 160 && pics === 160, `${n} cells, ${pics} pictures`);
  const t0 = await tris();
  check(t0 > 1000, `preview ${t0} triangles`);
  return `${n} patterns, ${pics} pictures; preview ${t0} triangles`;
});

await t.step("2", "by kind and by a word typed", async () => {
  await click(page, page.locator(`${W} .tex-group`, { hasText: /^Sploty$/ }));
  await sleep(400);
  const weaves = await page.locator(`${W} .tex-cell`).allInnerTexts();
  check(weaves.length >= 8 && weaves.some((s) => /Włókno węglowe/.test(s)), weaves.join("|"));
  await click(page, page.locator(`${W} .tex-find`));
  await page.keyboard.type("plaster");
  await sleep(400);
  const found = await page.locator(`${W} .tex-cell`).allInnerTexts();
  check(found.length >= 2 && found.every((s) => /plaster/i.test(s)), found.join("|"));
  return `weaves ${weaves.length}; "plaster": ${found.join(", ")}`;
});

await t.step("3", "tapping a pattern shows it on the box; a depth typed changes it", async () => {
  await click(page, page.locator(`${W} .tex-cell`, { hasText: /Gruby plaster miodu/ }));
  await sleep(1500);
  const on = await page.locator(`${W} .tex-cell.on`).innerText();
  check(/Gruby plaster miodu/.test(on), on);
  const note = await page.locator(`${W} .var-empty`).innerText();
  check(/trójkątów/.test(note), note);
  const depth = page.locator(`${W} label`, { hasText: "Głębokość (mm)" }).locator("input");
  await click(page, depth);
  await page.keyboard.press("Control+a");
  await page.keyboard.type("1,5");
  await page.keyboard.press("Tab");
  await sleep(1500);
  check((await depth.inputValue()) === "1.5", await depth.inputValue());
  return note.slice(0, 120);
});

await t.step("4", "only the face tapped, then Apply: kept, undone, redone", async () => {
  await click(page, page.locator(`${W} .seg-btn`, { hasText: /wybrane ściany \(1\)/ }));
  await sleep(1500);
  await click(page, page.locator(`${W} button`, { hasText: /^\s*Zastosuj\s*$/ }));
  await sleep(1500);
  const k = await kept();
  const spec = Object.values(k)[0];
  check(Object.keys(k).length === 1 && spec.kind === "pattern" && spec.pattern === "hex-thick" && spec.depth === 1.5 && spec.faces?.length === 1, JSON.stringify(spec).slice(0, 200));
  check(!(await page.locator(W).isVisible()), "window still open");
  await page.keyboard.press("Control+z");
  await sleep(900);
  const k2 = Object.keys(await kept()).length;
  await page.keyboard.press("Control+y");
  await sleep(900);
  const k3 = Object.keys(await kept()).length;
  check(k2 === 0 && k3 === 1, `undo ${k2}, redo ${k3}`);
  return `${spec.pattern}, ${spec.depth} mm, ${spec.faces.length} face`;
});

await t.step("5", "the 3MF file: far finer than the box, raised on the top only", async () => {
  // (The face tapped let go first: with it picked, the line's words are the face's.)
  await page.keyboard.press("Escape");
  await sleep(500);
  await click(page, page.locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first());
  await sleep(300);
  // (Behind Więcej: its tools as a grid of buttons, or words on the line.)
  await click(page, page.locator("button:visible", { hasText: /^\s*Drukuj \/ Udostępnij\s*$/ }).first());
  await sleep(900);
  const [dl] = await Promise.all([
    page.waitForEvent("download", { timeout: 120000 }),
    click(page, page.locator(".dialog:visible button.print-file", { hasText: /^\s*3MF/ }).first()),
  ]);
  const path = join(SHOTS, `_texture01-${dl.suggestedFilename()}`);
  await dl.saveAs(path);
  const model = strFromU8(unzipSync(new Uint8Array(readFileSync(path)))["3D/3dmodel.model"]);
  const tris = (model.match(/<triangle /g) ?? []).length;
  let zTop = -1e9, xOut = 0;
  // (The box: 20 mm, its middle at the origin in X and Y, 0..20 high - as made; the file may move it onto the bed.)
  const vs = [...model.matchAll(/<vertex x="([-\d.e]+)" y="([-\d.e]+)" z="([-\d.e]+)"/g)].map((m) => [Number(m[1]), Number(m[2]), Number(m[3])]);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const v of vs) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], v[k])), (hi[k] = Math.max(hi[k], v[k]));
  zTop = hi[2] - lo[2];
  xOut = Math.max(hi[0] - lo[0], hi[1] - lo[1]);
  await page.keyboard.press("Escape");
  check(tris > 10000, `${tris} triangles`);
  check(Math.abs(zTop - 21.5) < 0.05 && Math.abs(xOut - 20) < 0.01, `height ${zTop.toFixed(3)} (20 + 1.5), width ${xOut.toFixed(3)} (20: the sides not raised)`);
  return `${dl.suggestedFilename()}: ${tris} triangles, ${zTop.toFixed(2)} mm high, ${xOut.toFixed(2)} wide`;
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
