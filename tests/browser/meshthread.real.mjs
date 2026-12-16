/**
 * Mesh to Solid, threads (to-do item 23, thread recovery): an M10 × 1.5 screw put in as an STL file (44888
 * triangles, most of them the thread) and made a solid. The thread is found, its shank made a plain round face and a
 * Thread step put after the import that cuts it again: a closed solid of the screw's own volume, in seconds, with
 * nothing left as flat triangles. Undo brings the mesh back, Thread step and all. Real mouse and keyboard only.
 *
 *   node tests/browser/meshthread.real.mjs
 */
import { join } from "node:path";
import { open, start, suite, click, clickAt, sleep, check, shot, ROOT } from "./lib.mjs";

const { browser, page, errors } = await open();
const t = suite("meshthread");
t.use(page);
await start(page);

const STL = join(ROOT, "tests", "fixtures", "mesh", "screw-m10.stl");
const word = (name) => page.locator("button.sn-word", { hasText: name }).first();
const hint = () => page.evaluate(() => (document.querySelector("#hint")?.hidden ? "" : (document.querySelector("#hint span")?.textContent ?? "")));
const panelButton = (name) => page.locator("button:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first();
const state = () =>
  page.evaluate(async () => {
    const fs = window.sg?.app?.store?.doc?.features ?? [];
    const f = fs.find((x) => x.type === "import") ?? null;
    const th = fs.filter((x) => x.type === "thread").map((x) => ({ pitch: x.pitch, left: !!x.left, spec: x.spec, r: x.round?.r, body: x.face?.body === f?.id }));
    const h = (await window.sg?.health?.()) ?? [];
    return { format: f?.format ?? null, threads: th, health: h.map((b) => ({ valid: b.valid, solids: b.solids, open: b.openEdges, faces: b.faces, volume: b.volume, healthy: b.healthy })) };
  });

await t.step("23.th.import", "the screw put in by File › Import file…", async () => {
  await click(page, page.locator("button.text-btn", { hasText: "Plik" }).first());
  await sleep(300);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), click(page, "#m-import")]);
  await chooser.setFiles(STL);
  await page.waitForFunction(() => /screw-m10\.stl/.test(document.body.textContent ?? "") && !!document.querySelector(".items-name"), null, { timeout: 60000 });
  await sleep(5000);
  const s = await state();
  check(s.format === "stl" && s.health.length === 1 && s.health[0].valid, `the step: ${JSON.stringify(s)}`);
});

await t.step("23.th.make", "Modify › Fix › Mesh to Solid › Make Solid: the thread found, the shank plain, a Thread step cuts it again", async () => {
  for (let i = 0; i < 3; i++) await page.keyboard.press("Escape");
  await clickAt(page, 897, 535);
  await sleep(700);
  await click(page, word("Cała bryła"));
  await sleep(500);
  await click(page, word("Modyfikuj"));
  await sleep(500);
  await click(page, page.locator("button:visible", { hasText: /^\s*Napraw\s*[▾·]?\s*$/ }).first());
  await sleep(500);
  await click(page, page.locator("button:visible", { hasText: "Siatka na bryłę" }).first());
  await sleep(700);
  if (/Siatka na bryłę: kliknij model/.test(await page.evaluate(() => document.body.textContent))) {
    await clickAt(page, 897, 535);
    await sleep(900);
  }
  await click(page, panelButton("Utwórz bryłę"));
  const began = Date.now();
  let h = "";
  const stages = new Set();
  while (Date.now() - began < 180000) {
    h = await hint();
    if (/Szukanie gwintów/.test(h)) stages.add("threads");
    if (/Bryła zamknięta/.test(h)) break;
    await sleep(40);
  }
  check(/1 gwint znaleziony, nacięty ponownie krokiem Gwint: M10 × 1\.5/.test(h), `thread said: ${h}`);
  check(/przed nacięciem gwintów/.test(h), `volume note said: ${h}`);
  check(!/płaskie trójkąty/.test(h), `left flat said: ${h}`);
  check(/Bryła zamknięta: tak/.test(h), `closed said: ${h}`);
  await sleep(4000);
  const s = await state();
  const b = s.health[0];
  check(s.format === "brep" && s.health.length === 1 && b.valid && b.solids === 1 && b.open === 0, `the body: ${JSON.stringify(s.health)}`);
  const th = s.threads[0];
  check(s.threads.length === 1 && th.pitch === 1.5 && !th.left && th.spec === "M10" && th.r === 5 && th.body, `the Thread step: ${JSON.stringify(s.threads)}`);
  check(Math.abs(b.volume - 3531.7) < 3531.7 * 0.005, `the volume (the screw's own 3531.7): ${b.volume}`);
  await shot(page, "meshthread-made");
  return `took ${((Date.now() - began) / 1000).toFixed(1)} s; stage seen: ${[...stages].join(", ") || "-"}; ${h.split(/(?<=\.)\s|\n/)[0]}`;
});

await t.step("23.th.undo", "Ctrl+Z: the mesh back, the Thread step gone with it (one undo step)", async () => {
  await page.keyboard.press("Escape");
  await sleep(500);
  await page.keyboard.press("Control+z");
  await sleep(5000);
  const s = await state();
  check(s.format === "stl" && s.threads.length === 0, `after undo: ${JSON.stringify(s)}`);
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
