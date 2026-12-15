/**
 * Mesh to Solid (to-do item 23): an STL file put in, the body picked, Modify › Fix › Mesh to Solid, and the mesh
 * made a solid of true faces in a worker of its own - the page stays alive while it works, the card says how far
 * along it is and what was made; Undo brings the mesh back; Esc (or Cancel) calls the work off.
 * Real mouse and keyboard only.
 *
 *   node tests/browser/meshsolid.real.mjs
 */
import { join } from "node:path";
import { open, start, suite, click, clickAt, sleep, check, shot, ROOT } from "./lib.mjs";

const { browser, page, errors } = await open();
const t = suite("meshsolid");
t.use(page);
await start(page);

const STL = join(ROOT, "tests", "fixtures", "mesh", "plate-hole-rounds.stl");
const word = (name) => page.locator("button.sn-word", { hasText: name }).first();
const hint = () => page.evaluate(() => (document.querySelector("#hint")?.hidden ? "" : (document.querySelector("#hint span")?.textContent ?? "")));
const toast = () => page.evaluate(() => document.querySelector("#toast")?.textContent ?? "");
/** The tool's card (on the bottom line): its buttons that have words on them. */
const CARD = "#panel, #bottom-left, #toolbar, .tool-card, .sn-card, .bottom-card";
const panelButtons = () => page.evaluate(() => [...document.querySelectorAll("button")].filter((b) => b.offsetParent && /^(Utwórz bryłę|Anuluj)$/.test(b.textContent.trim())).map((b) => b.textContent.trim()));
const panelButton = (name) => page.locator("button:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first();
/** What the project holds for the mesh's step, and the body's health as the engine measures it. */
const state = () =>
  page.evaluate(async () => {
    const f = window.sg?.app?.store?.doc?.features?.find((x) => x.type === "import") ?? null;
    const h = (await window.sg?.health?.()) ?? [];
    return { format: f?.format ?? null, health: h.map((b) => ({ valid: b.valid, solids: b.solids, open: b.openEdges, faces: b.faces, volume: b.volume, healthy: b.healthy })) };
  });
/** The whole body picked (a tap on its top face, then "Whole body"), and Modify › Fix › Mesh to Solid. */
const openTool = async () => {
  for (let i = 0; i < 3; i++) await page.keyboard.press("Escape");
  await sleep(300);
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
  // (It asks for the model to be tapped, as the tools of that menu do.)
  if (/Siatka na bryłę: kliknij model/.test(await page.evaluate(() => document.body.textContent))) {
    await clickAt(page, 1150, 400);
    await sleep(900);
  }
};

await t.step("23.import", "an STL file put in by File › Import file…: a body in the view", async () => {
  await click(page, page.locator("button.text-btn", { hasText: "Plik" }).first());
  await sleep(300);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), click(page, "#m-import")]);
  await chooser.setFiles(STL);
  await page.waitForFunction(() => /plate-hole-rounds\.stl/.test(document.querySelector(".items-name:not(:first-child), #items, body")?.textContent ?? "") && !!document.querySelector(".items-name"), null, { timeout: 60000 });
  await sleep(5000);
  const s = await state();
  check(s.format === "stl", `the step holds: ${s.format}`);
  check(s.health.length === 1 && s.health[0].valid, `the body: ${JSON.stringify(s.health)}`);
});

await t.step("23.open", "the body picked, Modify › Fix › Mesh to Solid: its card with a tolerance and Make Solid", async () => {
  await openTool();
  const b = await panelButtons();
  check(b.includes("Utwórz bryłę"), `the card's buttons: ${b.join(" | ")}`);
  const h = await hint();
  check(/Siatka na bryłę: plate-hole-rounds\.stl/.test(h) && /prawdziwymi ścianami okrągłymi/.test(h), `said: ${h}`);
  check(/Tolerancja \(0: automatyczna\)/i.test(await page.evaluate(() => document.body.innerText)), "no box for the tolerance");
  await shot(page, "meshsolid-23-card");
});

await t.step("23.make", "Make Solid: flat faces, the hole and the rounds true cylinders; a closed solid - and the page stays alive while it works", async () => {
  // How long the page went without drawing a frame while the work was done.
  await page.evaluate(() => {
    window.__gap = 0;
    window.__on = true;
    let last = performance.now();
    const tick = (now) => {
      window.__gap = Math.max(window.__gap, now - last);
      last = now;
      if (window.__on) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const seen = new Set();
  await click(page, panelButton("Utwórz bryłę"));
  const began = Date.now();
  let h = "";
  while (Date.now() - began < 120000) {
    h = await hint();
    const m = /Tworzenie bryły z siatki… (\d+) %/.exec(h);
    if (m) seen.add(Number(m[1]));
    if (/Bryła zamknięta/.test(h)) break;
    await sleep(40);
  }
  const gap = await page.evaluate(() => ((window.__on = false), window.__gap));
  check(/Ściany: 6 ścian płaskich, 5 walców/.test(h), `faces said: ${h}`);
  check(/Bryła zamknięta: tak/.test(h), `closed said: ${h}`);
  check(/Największe odchylenie od siatki: [\d.e-]+ mm \(tolerancja [\d.e-]+ mm\)/.test(h), `deviation said: ${h}`);
  check(/Objętość: 27185 mm³ \(siatki: 27185 mm³, taka sama\)/.test(h), `volume said: ${h}`);
  check(/Cofnij przywraca siatkę/.test(h), `undo said: ${h}`);
  check(seen.size >= 1, "it never said how far along it was");
  check(gap < 500, `the page did not draw for ${Math.round(gap)} ms while the solid was made`);
  await sleep(4000);
  const s = await state();
  check(s.format === "brep", `the step holds: ${s.format}`);
  const b = s.health[0];
  check(s.health.length === 1 && b.healthy && b.valid && b.solids === 1 && b.open === 0 && b.faces === 11, `the body: ${JSON.stringify(s.health)}`);
  const V = (60 * 40 - (4 - Math.PI) * 25 - Math.PI * 36) * 12;
  check(Math.abs(b.volume - V) / V < 5e-3, `its volume ${b.volume}, the part's ${V}`);
  check(/Siatka jest teraz bryłą z prawdziwymi ścianami/.test(await toast()), `toast: ${await toast()}`);
  await shot(page, "meshsolid-23-made");
  return `took ${((Date.now() - began) / 1000).toFixed(1)} s; longest the page went without a frame: ${Math.round(gap)} ms; progress seen: ${[...seen].sort((x, y) => x - y).join(", ")} %`;
});

await t.step("23.done", "the card closed: the solid stays, and the tool is not for it any more (it is no mesh now)", async () => {
  await page.keyboard.press("Escape");
  await sleep(500);
  check((await panelButtons()).length === 0, "the card is still open");
  await openTool();
  check(/wymaga bryły wstawionej z pliku siatki/.test(await toast()), `toast: ${await toast()}`);
  check(!(await panelButtons()).includes("Utwórz bryłę"), "the tool opened on a body that is no mesh");
});

await t.step("23.undo", "Ctrl+Z brings the mesh back", async () => {
  for (let i = 0; i < 3; i++) await page.keyboard.press("Escape");
  await sleep(300);
  await page.keyboard.press("Control+z");
  await sleep(5000);
  const s = await state();
  check(s.format === "stl", `the step holds: ${s.format}`);
});

await t.step("23.cancel", "Make Solid, then Esc at once: the work is called off, the mesh stays a mesh, the card is back at its start", async () => {
  await openTool();
  check((await panelButtons()).includes("Utwórz bryłę"), `the card's buttons: ${(await panelButtons()).join(" | ")}`);
  await click(page, panelButton("Utwórz bryłę"));
  // (Straight away: the second time the kernel is loaded from the browser's own store, and the work on this small
  // mesh is done within a second. The card has a Cancel button meanwhile; Esc is the same, and quicker to give.)
  const cancelShown = (await panelButtons()).includes("Anuluj");
  await page.keyboard.press("Escape");
  await sleep(2500);
  const b = await panelButtons();
  check(cancelShown, "no Cancel button on the card while it worked");
  check(b.includes("Utwórz bryłę") && !b.includes("Anuluj"), `the card's buttons after Esc: ${b.join(" | ")}`);
  check(!/Bryła zamknięta/.test(await hint()), `said after Esc: ${await hint()}`);
  check((await state()).format === "stl", "the mesh was made a solid though the work was called off");
  await shot(page, "meshsolid-23-cancelled");
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
