/**
 * Mesh to Solid, smooth faces (to-do item 23, the port of mesh2cad's freeform part): a box whose top is a smooth
 * bump - no plane, cylinder, cone, sphere or torus fits it - put in as an STL file and made a solid. The bump
 * becomes smooth faces, nothing is left as flat triangles, and the solid is closed. Real mouse and keyboard only.
 *
 *   node tests/browser/meshfreeform.real.mjs
 */
import { join } from "node:path";
import { open, start, suite, click, clickAt, sleep, check, shot, ROOT } from "./lib.mjs";

const { browser, page, errors } = await open();
const t = suite("meshfreeform");
t.use(page);
await start(page);

const STL = join(ROOT, "tests", "fixtures", "mesh", "bump-box.stl");
const word = (name) => page.locator("button.sn-word", { hasText: name }).first();
const hint = () => page.evaluate(() => (document.querySelector("#hint")?.hidden ? "" : (document.querySelector("#hint span")?.textContent ?? "")));
const panelButton = (name) => page.locator("button:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first();
const state = () =>
  page.evaluate(async () => {
    const f = window.sg?.app?.store?.doc?.features?.find((x) => x.type === "import") ?? null;
    const h = (await window.sg?.health?.()) ?? [];
    return { format: f?.format ?? null, health: h.map((b) => ({ valid: b.valid, solids: b.solids, open: b.openEdges, faces: b.faces, volume: b.volume, healthy: b.healthy })) };
  });

await t.step("23.ff.import", "the bump box put in by File › Import file…", async () => {
  await click(page, page.locator("button.text-btn", { hasText: "Plik" }).first());
  await sleep(300);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), click(page, "#m-import")]);
  await chooser.setFiles(STL);
  await page.waitForFunction(() => /bump-box\.stl/.test(document.body.textContent ?? "") && !!document.querySelector(".items-name"), null, { timeout: 60000 });
  await sleep(5000);
  const s = await state();
  check(s.format === "stl" && s.health.length === 1 && s.health[0].valid, `the step: ${JSON.stringify(s)}`);
});

await t.step("23.ff.make", "Modify › Fix › Mesh to Solid › Make Solid: smooth faces on the bump, nothing left flat, a closed solid", async () => {
  for (let i = 0; i < 3; i++) await page.keyboard.press("Escape");
  await clickAt(page, 1150, 400);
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
    await clickAt(page, 1150, 400);
    await sleep(900);
  }
  await click(page, panelButton("Utwórz bryłę"));
  const began = Date.now();
  let h = "";
  const stages = new Set();
  while (Date.now() - began < 180000) {
    h = await hint();
    if (/swobodnych do reszty/.test(h)) stages.add("freeform");
    if (/Bryła zamknięta/.test(h)) break;
    await sleep(40);
  }
  check(/\d+ (ściana swobodna|ściany swobodne|ścian swobodnych)/.test(h), `faces said: ${h}`);
  check(!/płaskie trójkąty/.test(h), `left flat said: ${h}`);
  check(/Bryła zamknięta: tak/.test(h), `closed said: ${h}`);
  await sleep(4000);
  const s = await state();
  const b = s.health[0];
  check(s.format === "brep" && s.health.length === 1 && b.valid && b.solids === 1 && b.open === 0, `the body: ${JSON.stringify(s.health)}`);
  await shot(page, "meshfreeform-made");
  return `took ${((Date.now() - began) / 1000).toFixed(1)} s; stage seen: ${[...stages].join(", ") || "-"}; ${h.split(/(?<=\.)\s|\n/)[0]}`;
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
