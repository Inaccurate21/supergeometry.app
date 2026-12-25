/**
 * Etap 20: .rvt / .rfa brought in as a hand does it - File → Insert file, our own small files (tests/fixtures/cad,
 * written from the MIT reader's own test writers) given to the picker the page opened; what comes of each read off
 * the page: a building's walls and floor as bodies of their sizes, in their material's colour, in a folder named after
 * the level, what was left out said in Polish; Ctrl+Z takes it back; a family with nothing to show refused in words;
 * the house (a wall more).
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/rvt20.real.mjs
 */
import { join } from "node:path";
import { open, start, suite, click, sleep, check, idle, ROOT } from "./lib.mjs";

const DIR = join(ROOT, "tests", "fixtures", "cad");
const FT3 = 304.8 ** 3;

const { browser, page, errors } = await open();
const t = suite("rvt20");
t.use(page);
await start(page);

const bodies = () => page.evaluate(async () => (await window.sg.health()).map((b) => ({ name: b.name, volume: b.volume })));
const said = () => page.evaluate(() => [...document.querySelectorAll(".toast, #toast, [class*=toast]")].filter((e) => e.getClientRects().length).map((e) => e.innerText.trim()).join(" | "));
const insert = async (file) => {
  await click(page, page.locator("button.text-btn", { hasText: "Plik" }).first());
  await sleep(300);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), click(page, "#m-import")]);
  await chooser.setFiles(file);
};
const waitBodies = (n) => page.waitForFunction(async (n) => (await window.sg.health()).length >= n, n, { timeout: 90000, polling: 500 });
const near = (a, b) => Math.abs(a - b) <= 1e-3 * b;

await t.step(1, "Insert file, building.rvt: two walls and the floor, their sizes, the brick colour, a folder for the level, what was left out said", async () => {
  await insert(join(DIR, "building.rvt"));
  await waitBodies(3);
  await idle(page);
  const b = await bodies();
  const v = (id) => b.find((x) => x.name.endsWith(`:${id}`))?.volume ?? 0;
  check(b.length === 3, `bodies: ${JSON.stringify(b)}`);
  // (26.12, adapted on purpose: the corner joined as the file says - wall 30, listed first, runs on to wall 31's far
  // face, wall 31 stops at wall 30's near face: 101.25 and 58.75 ft³, together the 160 as before.)
  check(near(v(30), 101.25 * FT3) && near(v(31), 58.75 * FT3) && v(32) > 0.9 * 120 * FT3 && v(32) < 120 * FT3, `volumes: ${JSON.stringify(b)}`);
  check(b.some((x) => x.name === "Ground / Basic Wall:Brick 6:30"), `names: ${b.map((x) => x.name).join(", ")}`);
  const doc = await page.evaluate(() => { const d = window.sg.app.store.doc; return { colours: Object.values(d.colors ?? {}), folders: (d.folders ?? []).map((f) => [f.name, f.items.length]) }; });
  check(doc.colours.filter((c) => c === "#c06030").length === 3, `colours: ${doc.colours}`);
  check(doc.folders.some(([n, k]) => n === "building: Ground" && k === 3), `folders: ${JSON.stringify(doc.folders)}`);
  const s = await said();
  check(/elementy budynku: 3/.test(s) && /kondygnacje: 2/.test(s) && /zbudowane z wymiarów: 3/.test(s) && /prostopadłościan obrysu, pominięte: 1/.test(s), `said: ${s}`);
  return `${b.length} bodies | ${JSON.stringify(doc.folders)} | ${s}`;
});

await t.step(2, "Ctrl+Z: the building goes again", async () => {
  await click(page, "canvas");
  for (let i = 0; i < 4 && (await bodies()).length; i++) {
    await page.keyboard.press("Control+z");
    await sleep(1200);
  }
  await idle(page);
  check((await bodies()).length === 0, "still there");
});

await t.step(3, "Insert file, small.rfa (a family with no shape the file keeps): refused in Polish, nothing brought in", async () => {
  await insert(join(DIR, "small.rfa"));
  await sleep(5000);
  const s = await said();
  check(/wstawić small\.rfa/.test(s) && /elementu budynku/.test(s) && !/reader|element whose/.test(s), `said: ${s}`);
  check((await bodies()).length === 0, "something came in");
  return s;
});

// (Changed 25.12, adapting to the deliberate change of 24.12 - the gable wall cut under the roof with its door cut out,
// the roof built: five bodies, the gable wall 58.5 ft³ - which this step had not been brought up to.)
await t.step(4, "Insert file, house.rvt: a wall and the roof more (five bodies), door and window told as left out", async () => {
  await insert(join(DIR, "house.rvt"));
  await waitBodies(5);
  await idle(page);
  const b = await bodies();
  check(b.length === 5 && b.some((x) => x.name.endsWith(":45") && near(x.volume, 58.5 * FT3)) && b.some((x) => x.name.endsWith(":44")), `bodies: ${JSON.stringify(b)}`);
  const s = await said();
  check(/pominięte: 3/.test(s) && /otwory wycięte w ścianach: 1/.test(s), `said: ${s}`);
  return s;
});

// (Changed 26.12, adapting to the deliberate changes of 26.12 - a winder run, two mullions and a wall sweep with returns added to curved.rvt: four bodies more.)
await t.step(5, "Insert file, curved.rvt: the curved wall with its door cut out, the wall standing on the platform, the window cut by its void, the extrusion roof, a mitred corner and a wall ending on another's side, the stairs' runs and landing, a rail, a curtain panel and two mullions, a wall sweep, a slab edge, a spiral run, a winder run and two more mullions and a wall sweep with returns (28 bodies more)", async () => {
  const n0 = (await bodies()).length;
  await insert(join(DIR, "curved.rvt"));
  await waitBodies(n0 + 28);
  await idle(page);
  const b = await bodies();
  const arc = b.filter((x) => x.name.endsWith(":50")).at(-1);
  const want = (50 * Math.PI - Math.atan(1.5 / 10) * 10 * 7) * FT3;
  check(!!arc && Math.abs(arc.volume - want) < want * 5e-3, `curved wall: ${JSON.stringify(arc)} of ${want}`);
  const onIt = b.filter((x) => x.name.endsWith(":53")).at(-1);
  check(!!onIt && near(onIt.volume, 40 * FT3), `the wall on the platform: ${JSON.stringify(onIt)}`);
  const voided = b.filter((x) => x.name.endsWith(":54")).at(-1);
  check(!!voided && near(voided.volume, 45.5 * FT3), `the wall with the void-cut window: ${JSON.stringify(voided)}`);
  const xr = b.filter((x) => x.name.endsWith(":59")).at(-1);
  check(!!xr && near(xr.volume, 0.5 * (2 * Math.sqrt(31.25) - 0.25) * 8 * FT3), `the extrusion roof: ${JSON.stringify(xr)}`);
  const last = (id) => b.filter((x) => x.name.endsWith(`:${id}`)).at(-1);
  check(b.length === n0 + 28, `bodies: ${b.length - n0} more`);
  check([60, 61].every((id) => !!last(id) && near(last(id).volume, 50 * FT3)) && !!last(62) && near(last(62).volume, 28.75 * FT3), `joints: ${JSON.stringify([60, 61, 62].map(last))}`);
  // (The stairs: two monolithic runs of 0.625 · 28 − ½ · (7 − x0) · u(7) ft² × 4 ft, a 32 ft³ landing, 2.484 ft³ of
  // treads and risers - as rvt20.test works them out.)
  const sl = 0.625, u7 = sl * 7 - Math.hypot(1, sl), x0 = Math.hypot(1, sl) / sl, runV = (0.625 * 28 - 0.5 * (7 - x0) * u7) * 4 * FT3;
  check([67, 69].every((id) => !!last(id) && near(last(id).volume, runV)) && !!last(68) && near(last(68).volume, 32 * FT3) && !!last(73) && near(last(73).volume, 2.484 * FT3), `stairs: ${JSON.stringify([67, 68, 69, 73].map(last))}`);
  check(!!last(77) && near(last(77).volume, 0.025 * (Math.hypot(7, 4.375) + 4.5 + 8.5) * FT3), `rail: ${JSON.stringify(last(77))}`);
  check(!!last(78) && near(last(78).volume, 2.4 * FT3) && !!last(80) && near(last(80).volume, 0.48 * FT3) && !!last(82) && near(last(82).volume, 0.32 * FT3), `curtain parts: ${JSON.stringify([78, 80, 82].map(last))}`);
  const s = await said();
  check(/otwory wycięte w ścianach: 3/.test(s) && /elementy zbudowane z wymiarów: 28/.test(s), `said: ${s}`);
  return `${(arc.volume / FT3).toFixed(2)} ft³, on the platform ${(onIt.volume / FT3).toFixed(2)} ft³; ${s}`;
});

await t.step(6, "Insert file, forms.rfa: a family's forms as sketches and steps - seven bodies of the volumes worked out by hand, the void cut, the two that can't be built said", async () => {
  const n0 = (await bodies()).length;
  await insert(join(DIR, "forms.rfa"));
  await waitBodies(n0 + 7);
  await idle(page);
  const b = await page.evaluate(async (n0) => (await window.sg.health()).slice(n0).map((x) => ({ name: window.sg.app.store.doc.names[x.id] ?? x.name, volume: x.volume })), n0);
  const want = { 100: 7.75 - Math.PI / 4, 120: Math.PI * 3, 130: 7, 140: 0.96, 150: 7 / 3, 160: Math.PI * 1.5, 170: 6 };
  for (const [id, v] of Object.entries(want)) {
    const x = b.find((y) => y.name.endsWith(` ${id}`));
    check(!!x && near(x.volume, v * FT3), `form ${id}: ${JSON.stringify(x)} of ${v} ft³`);
  }
  check(b.length === 7, `bodies: ${JSON.stringify(b)}`);
  const doc = await page.evaluate(() => { const d = window.sg.app.store.doc; return { types: d.features.map((f) => f.type), hidden: d.features.filter((f) => f.type === "sketch").every((f) => d.hidden.includes(f.id)), folder: (d.folders ?? []).find((f) => f.name === "forms")?.items.length }; });
  check(["extrude", "revolve", "loft", "sweep", "boolean"].every((k) => doc.types.includes(k)) && doc.hidden && doc.folder === 7, `doc: ${JSON.stringify(doc)}`);
  const s = await said();
  check(/formy rodziny zbudowane jako kroki: 7/.test(s) && /wycięte pustki: 1/.test(s) && /nie dało się zbudować, pominięte: 2/.test(s) && !/elementy budynku/.test(s), `said: ${s}`);
  return `${b.map((x) => x.name).join(", ")}; ${s}`;
});

await t.step(7, "Insert file, walls.rvt: an edited wall profile, three walls at a joint, round walls, mullions and rounded rails - every element one sound body", async () => {
  const n0 = (await bodies()).length;
  await insert(join(DIR, "walls.rvt"));
  await waitBodies(n0 + 32);
  await idle(page);
  const b = await page.evaluate(async (n0) => (await window.sg.health()).slice(n0).map((x) => ({ name: window.sg.app.store.doc.names[x.id] ?? x.name, volume: x.volume, healthy: x.healthy })), n0);
  check(b.length === 32 && b.every((x) => x.healthy && x.volume > 0), `bodies: ${JSON.stringify(b.filter((x) => !x.healthy || !(x.volume > 0)))} of ${b.length}`);
  for (const v of [49, 0.296, 0.24012]) check(b.some((x) => near(x.volume, v * FT3)), `none of ${v} ft³: ${b.map((x) => (x.volume / FT3).toFixed(4)).join(" ")}`);
  const s = await said();
  check(/elementy budynku: 32/.test(s) && /elementy zbudowane z wymiarów: 32/.test(s), `said: ${s}`);
  return `${b.length} bodies; ${s}`;
});

await t.step(8, "Insert file, stairs.rvt: stairs by their treads, risers and nosings, one of them on the storey above again with its rail, joined wall sweeps, a slab edge - every element one sound body", async () => {
  const n0 = (await bodies()).length;
  await insert(join(DIR, "stairs.rvt"));
  await waitBodies(n0 + 21);
  await idle(page);
  const b = await page.evaluate(async (n0) => (await window.sg.health()).slice(n0).map((x) => ({ name: window.sg.app.store.doc.names[x.id] ?? x.name, volume: x.volume, healthy: x.healthy })), n0);
  check(b.length === 21 && b.every((x) => x.healthy && x.volume > 0), `bodies: ${JSON.stringify(b.filter((x) => !x.healthy || !(x.volume > 0)))} of ${b.length}`);
  for (const [id, v, times] of [[304, 2.49344, 2], [305, 2.7815, 2], [313, 9.27749, 1], [334, 2.90625, 1], [341, 0.08, 2], [350, 0.231, 1]]) {
    const x = b.filter((y) => y.name.endsWith(`:${id}`) || y.name.endsWith(`-${id}`));
    check(x.length === times && x.every((y) => near(y.volume, v * FT3)), `${id}: ${JSON.stringify(x)} of ${times} × ${v} ft³`);
  }
  const folders = await page.evaluate(() => (window.sg.app.store.doc.folders ?? []).filter((f) => f.name.startsWith("stairs")).map((f) => [f.name, f.items.length]));
  check(JSON.stringify(folders.map((f) => f[1]).sort((a, c) => a - c)) === "[5,16]", `folders: ${JSON.stringify(folders)}`);
  const s = await said();
  check(/powtórzone na innych kondygnacjach: 5/.test(s), `said: ${s}`);
  return `${b.length} bodies in ${JSON.stringify(folders)}; ${s}`;
});

await t.step(9, "Insert file, linked.zip: a project with the one it links, that one 100 ft along, in a folder of its own; the project alone: said what it links", async () => {
  const n0 = (await bodies()).length;
  await insert(join(DIR, "linked.zip"));
  await waitBodies(n0 + 8);
  await idle(page);
  const s = await said();
  check(/elementy budynku: 8/.test(s) && /dołączone pliki wstawione na miejsce: 1/.test(s), `said: ${s}`);
  const folders = await page.evaluate(() => (window.sg.app.store.doc.folders ?? []).slice(-2).map((f) => [f.name, f.items.length]));
  check(JSON.stringify(folders) === JSON.stringify([["linked: Ground", 3], ["linked: linked", 5]]), `folders: ${JSON.stringify(folders)}`);
  await insert(join(DIR, "building.rvt"));
  await waitBodies(n0 + 11);
  // (Said just after the bodies are in: a busy machine takes a while.)
  for (let k = 0; k < 40 && !(await said()).includes("building.rvt"); k++) await sleep(250);
  const alone = await said();
  check(/ma dołączone inne pliki \.rvt, pominięte: linked\.rvt/.test(alone), `said: ${alone}`);
  return `${JSON.stringify(folders)}; ${s}`;
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
