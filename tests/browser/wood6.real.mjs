/**
 * Etap 6 (wood, CNC, laser) as a hand does it, each on boxes and cylinders made by Create › Basic solids, undone
 * after:
 * 1. Create › Cabinet, Enter: its boards (sides, top, bottom, shelf, back, plinth, doors), all healthy; the cut list
 *    said;
 * 2. Finger / Dovetail Joint › Mortise and tenon: a rail reaching into a stile tapped, then the stile: both cut, the
 *    rail keeps a tenon (smaller), the stile a mortise;
 * 3. Living Hinge › Grooves for a bend: an 18 mm plate's top tapped: grooves cut, the plate thinner by them;
 * 4. Panels: a 3000 × 1500 × 18 panel's top tapped, Enter: 3 pieces, each within a 2440 × 1220 sheet; then
 *    "Done, lay out for cutting" opens the cut layout;
 * 5. Layers: a 60 × 40 × 30 block's top tapped, Enter: 10 layers of 3 mm (the block's volume kept);
 * 6. Router Edge: a 40 × 40 × 20 block's top front edge tapped, Enter: round-over of 6 - (1 - π/4)·36·40 gone;
 * 7. Laser on a Round Face: a Ø30 × 40 cylinder's side tapped: the card says the cylinder, the rotary's Ø and one
 *    turn's mm; Save SVG is there;
 * 8. Turning (Lathe): the same cylinder tapped: round about Z, 40 long, Ø30; Save G-code is there.
 * Faces and points are found on the screen from the view (read only); taps and typing are real.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/wood6.real.mjs
 */
import { open, start, suite, click, sleep, check, idle, shot } from "./lib.mjs";
import { menu, back, st } from "./toolkit.mjs";

const t = suite("wood6");
const { browser, page, errors } = await open();
t.use(page);
await start(page);

const health = () => page.evaluate(async () => await window.sg.health());
const features = () => page.evaluate(() => window.sg.app.store.doc.features);
const tool = () => page.evaluate(() => window.sg.app.tool?.id);
const settle = async () => {
  await page.evaluate(() => window.sg.idle(90000));
  await sleep(700);
};
const toSelect = async () => {
  for (let i = 0; i < 4 && (await tool()) !== "select"; i++) {
    await page.keyboard.press("Escape");
    await sleep(300);
  }
};
const fit = async () => {
  await click(page, page.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first()).catch(() => undefined);
  await sleep(700);
};
/** A point of the model on the screen (and whether the page has nothing over it there). */
const screenOf = (p) =>
  page.evaluate((p) => {
    const v = window.sg.app.view;
    const cam = v.cam.camera;
    cam.updateMatrixWorld();
    const q = cam.position.clone().set(p[0], p[1], p[2]).project(cam);
    const r = v.canvas.getBoundingClientRect();
    const x = Math.round(r.left + ((q.x + 1) / 2) * r.width);
    const y = Math.round(r.top + ((1 - q.y) / 2) * r.height);
    return { x, y, free: document.elementFromPoint(x, y)?.id === "view" };
  }, p);
const tap = async (p, what) => {
  const s = await screenOf(p);
  check(s.free, `${what} not in sight`);
  await page.mouse.click(s.x, s.y);
  await sleep(900);
};
const primitive = async (kind, fields) => {
  await menu(page, "Utwórz", "Bryły podstawowe", kind);
  await sleep(500);
  for (const [label, v] of fields) {
    const f = page.locator(".dialog:visible label.prim-row", { hasText: new RegExp(`^\\s*${label.replace(/[()]/g, "\\$&")}`) }).locator("input").first();
    await click(page, f);
    await page.keyboard.press("Control+a");
    await page.keyboard.type(String(v));
  }
  await click(page, page.locator(".dialog:visible button", { hasText: /^\s*Utwórz\s*$/ }).first());
  await settle();
  await idle(page);
};
const box = (x, y, z, w, d, h) => primitive("Prostopadłościan", [["Środek: w poprzek", x], ["Środek: wzdłuż", y], ["Odsunięcie od płaszczyzny", z], ["Szerokość", w], ["Głębokość", d], ["Wysokość", h]]);
const choose = async (now, to) => {
  await click(page, page.locator("button.sn-choice:visible", { hasText: now }).first());
  await sleep(400);
  await click(page, page.locator(".sn-sheet button:visible, .menu button:visible, .sn-choice-list button:visible, .sn-word:visible", { hasText: to }).first());
  await settle();
};
const enter = async (n0) => {
  await page.keyboard.press("Enter");
  await settle();
  if ((await features()).length === n0) {
    await page.keyboard.press("Enter");
    await settle();
  }
};
const panelText = () => page.evaluate(() => document.querySelector("#panel")?.innerText ?? "");
const steps0 = async () => (await st(page)).steps;
/** A step that leaves the project as it found it (its own bodies undone), whether it passed or not. (SG_ONLY=n,m:
 *  only those.) */
const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const step = (n, title, fn) =>
  ONLY.length && !ONLY.includes(n) ? Promise.resolve() : t.step(n, title, async () => {
    const n0 = (await features()).length;
    try {
      return await fn();
    } finally {
      await toSelect();
      await back(page, n0);
    }
  });
/** The bodies made since (by id: the steps added after `n` features). */
const made = async (n) => {
  const ids = (await features()).slice(n).map((f) => f.id);
  return (await health()).filter((h) => ids.some((id) => h.id === id || h.id.startsWith(`${id}:`)));
};

await step(1, "Create › Cabinet, Enter: its boards, all healthy, the cut list said", async () => {
  const n0 = (await features()).length;
  await menu(page, "Utwórz", "Szafka");
  await sleep(800);
  check((await tool()) === "generator", `the tool open: ${await tool()}`);
  await enter((await features()).length);
  await toSelect();
  const f = (await features()).at(-1);
  const hs = (await health()).filter((h) => h.id === f.id || h.id.startsWith(`${f.id}:`));
  await fit();
  await shot(page, "wood6-1");
  check(f.kind === "cabinet", `step ${JSON.stringify(f).slice(0, 200)}`);
  // 2 sides, bottom, top, 1 shelf, back, plinth, 2 doors.
  check(hs.length === 9 && hs.every((h) => h.healthy), `boards ${hs.length}: ${JSON.stringify(hs.map((h) => [h.id, h.healthy]))}`);
  const names = await page.evaluate(() => window.sg.app.view.bodyList.map((b) => b.name).join(" | "));
  check(/Cabinet · Left side/.test(names), `names: ${names.slice(0, 300)}`);
  return `${hs.length} boards: ${names.slice(0, 120)}…`;
});

await step(2, "Joint › Mortise and tenon: the rail tapped, then the stile: tenon on the rail, mortise in the stile", async () => {
  const n0 = (await features()).length;
  // A stile 20 wide (X), 100 long (Y), 40 deep (Z); a rail along X, 30 into it from its side, 30 × 20 in section.
  await box(0, 0, 0, 20, 100, 40);
  await box(-40, 0, 10, 100, 30, 20);
  await fit();
  const before = await made(n0);
  await menu(page, "Utwórz", "Połączenie na wczepy / jaskółczy ogon");
  await sleep(600);
  await choose(/Wczepy proste/, /^\s*Czop i gniazdo\s*$/);
  await tap([-60, 0, 30], "the rail's top");
  await tap([0, 40, 40], "the stile's top");
  check((await tool()) === "boxJoint", `the tool open: ${await tool()}`);
  await enter((await features()).length);
  await toSelect();
  const f = (await features()).at(-1);
  const after = await made(n0);
  await shot(page, "wood6-2");
  const vol = (hs, i) => hs[i]?.volume ?? 0;
  check(f.type === "boxJoint" && f.kind === "tenon", `step ${JSON.stringify(f).slice(0, 200)}`);
  check(after.every((h) => h.healthy) && vol(after, 0) < vol(before, 0) - 1 && vol(after, 1) < vol(before, 1) - 1, `volumes ${before.map((h) => h.volume.toFixed(0))} → ${after.map((h) => h.volume.toFixed(0))}`);
  return `stile ${vol(before, 0).toFixed(0)} → ${vol(after, 0).toFixed(0)}, rail ${vol(before, 1).toFixed(0)} → ${vol(after, 1).toFixed(0)} mm³`;
});

await step(3, "Living Hinge › Grooves for a bend: the plate's top tapped: grooves cut", async () => {
  const n0 = (await features()).length;
  await box(0, 0, 0, 200, 100, 18);
  await fit();
  const v0 = (await made(n0))[0].volume;
  await menu(page, "Utwórz", "Zawias giętki");
  await sleep(600);
  await choose(/Szczeliny na wylot/, /^\s*Nacięcia do gięcia\s*$/);
  await tap([20, 10, 18], "the plate's top");
  check((await tool()) === "livingHinge", `the tool open: ${await tool()}`);
  await enter((await features()).length);
  await toSelect();
  const f = (await features()).at(-1);
  const h = (await made(n0))[0];
  await shot(page, "wood6-3");
  check(f.type === "livingHinge" && f.mode === "kerfs" && Math.abs(f.thick - 18) < 1e-6, `step ${JSON.stringify(f).slice(0, 240)}`);
  check(h.healthy && h.volume < v0 - 100, `volume ${v0} → ${h.volume}`);
  return `plate 18 mm, ${(v0 - h.volume).toFixed(0)} mm³ grooved`;
});

await step(4, "Panels: a 3000 × 1500 panel tapped, Enter: 3 pieces within a sheet; lay out for cutting", async () => {
  const n0 = (await features()).length;
  await box(0, 0, 0, 3000, 1500, 18);
  await fit();
  const v0 = (await made(n0))[0].volume;
  await menu(page, "Utwórz", "Panele");
  await sleep(600);
  await tap([300, 200, 18], "the panel's top");
  check((await tool()) === "bodyCut", `the tool open: ${await tool()}`);
  const nf = (await features()).length;
  await click(page, page.locator("button:visible", { hasText: /Gotowe, rozłóż do cięcia/ }).first());
  await settle();
  const layout = await tool();
  await shot(page, "wood6-4");
  await toSelect();
  const hs = await made(n0);
  const size = (h) => [h.box[1][0] - h.box[0][0], h.box[1][1] - h.box[0][1]].sort((a, b) => b - a);
  check((await features()).length === nf + 1, "the step added");
  check(hs.length === 3 && hs.every((h) => h.healthy && size(h)[0] <= 2440 + 1e-6 && size(h)[1] <= 1220 + 1e-6), `pieces ${JSON.stringify(hs.map(size))}`);
  check(Math.abs(hs.reduce((s, h) => s + h.volume, 0) - v0) < v0 * 1e-6, "the panel's volume kept");
  check(layout === "cutLayout", `then: ${layout}`);
  return `pieces ${hs.map((h) => size(h).map((x) => x.toFixed(0)).join("×")).join(", ")}; the layout opened`;
});

await step(5, "Layers: a 60 × 40 × 30 block tapped, Enter: 10 layers of 3 mm", async () => {
  const n0 = (await features()).length;
  await box(0, 0, 0, 60, 40, 30);
  await fit();
  const v0 = (await made(n0))[0].volume;
  await menu(page, "Utwórz", "Warstwy");
  await sleep(600);
  await tap([10, 5, 30], "the block's top");
  check((await tool()) === "bodyCut", `the tool open: ${await tool()}`);
  await enter((await features()).length);
  await toSelect();
  const f = (await features()).at(-1);
  const hs = await made(n0);
  await shot(page, "wood6-5");
  const want = Math.ceil(30 / f.thick - 1e-9);
  check(f.type === "bodyCut" && f.mode === "slices", `step ${JSON.stringify(f).slice(0, 200)}`);
  check(hs.length === want && hs.every((h) => h.healthy), `layers ${hs.length}, want ${want}`);
  check(Math.abs(hs.reduce((s, h) => s + h.volume, 0) - v0) < v0 * 1e-3, `volume ${v0} → ${hs.reduce((s, h) => s + h.volume, 0)}`);
  return `${hs.length} layers of ${f.thick} mm`;
});

await step(6, "Router Edge: the block's top front edge tapped, Enter: a round-over", async () => {
  const n0 = (await features()).length;
  await box(0, 0, 0, 40, 40, 20);
  await fit();
  const v0 = (await made(n0))[0].volume;
  await menu(page, "Utwórz", "Frez krawędzi");
  await sleep(600);
  // The top edge nearest the eye.
  const way = await page.evaluate(() => {
    const cam = window.sg.app.view.cam.camera;
    const d = cam.getWorldDirection(cam.position.clone());
    return [d.x, d.y];
  });
  const edge = Math.abs(way[0]) > Math.abs(way[1]) ? [way[0] > 0 ? -20 : 20, 4, 20] : [4, way[1] > 0 ? -20 : 20, 20];
  await tap(edge, "the top front edge");
  check((await tool()) === "routerEdge", `the tool open: ${await tool()}`);
  await enter((await features()).length);
  await toSelect();
  const f = (await features()).at(-1);
  const h = (await made(n0))[0];
  await shot(page, "wood6-6");
  const want = (1 - Math.PI / 4) * f.size * f.size * 40;
  check(f.type === "routerEdge" && f.edges.length === 1 && f.kind === "roundover", `step ${JSON.stringify(f).slice(0, 200)}`);
  check(h.healthy && Math.abs(v0 - h.volume - want) < want * 1e-3, `${(v0 - h.volume).toFixed(3)} gone, want ${want.toFixed(3)}`);
  return `round-over ${f.size}: ${(v0 - h.volume).toFixed(2)} mm³`;
});

await step(7, "Laser on a Round Face: a Ø30 cylinder's side tapped: the cylinder, the rotary's Ø, a turn's mm", async () => {
  await primitive("Walec", [["Środek: w poprzek", 0], ["Środek: wzdłuż", 0], ["Odsunięcie od płaszczyzny", 0], ["Średnica", 30], ["Wysokość", 40]]);
  await fit();
  await menu(page, "Utwórz", "Laser na okrągłej ścianie");
  await sleep(600);
  const way = await page.evaluate(() => {
    const cam = window.sg.app.view.cam.camera;
    const d = cam.getWorldDirection(cam.position.clone());
    const l = Math.hypot(d.x, d.y);
    return [d.x / l, d.y / l];
  });
  await tap([-way[0] * 15, -way[1] * 15, 20], "the side");
  await sleep(1500);
  check((await tool()) === "rotaryLaser", `the tool open: ${await tool()}`);
  const text = await panelText();
  await shot(page, "wood6-7");
  check(/Walec Ø30 mm, długość 40 mm/.test(text), `card: ${text.slice(0, 300)}`);
  check(/Ustaw obrotnicę na Ø30 mm: jeden obrót to 94,25 mm w Y|Ustaw obrotnicę na Ø30 mm: jeden obrót to 94.25 mm w Y/.test(text), `card: ${text.slice(0, 300)}`);
  check(await page.locator("button:visible", { hasText: /^\s*Zapisz SVG\s*$/ }).count(), "Save SVG");
  check(await page.locator(".cut-preview svg path").count(), "the preview drawn");
  await toSelect();
  return text.split("\n").slice(0, 2).join(" / ");
});

await step(8, "Turning (Lathe): the cylinder tapped: round about Z, 40 long, Ø30; Save G-code", async () => {
  await primitive("Walec", [["Środek: w poprzek", 0], ["Środek: wzdłuż", 0], ["Odsunięcie od płaszczyzny", 0], ["Średnica", 30], ["Wysokość", 40]]);
  await fit();
  await menu(page, "Utwórz", "Toczenie (tokarka)");
  await sleep(600);
  await tap([0, 0, 40], "the cylinder's top");
  await sleep(1500);
  check((await tool()) === "lathe", `the tool open: ${await tool()}`);
  const text = await panelText();
  await shot(page, "wood6-8");
  check(/Obrotowa wokół Z: długość 40 mm, maks\. Ø30; pręt Ø32/.test(text), `card: ${text.slice(0, 300)}`);
  check(await page.locator("button:visible", { hasText: /^\s*Zapisz G-code\s*$/ }).count(), "Save G-code");
  check(await page.locator(".cut-preview svg path").count() > 2, "the passes drawn");
  await toSelect();
  return text.split("\n").slice(0, 2).join(" / ");
});

await step(9, "Router Edge round the whole outline: the block's top front edge tapped, the toggle turned on, Enter: all four top edges rounded", async () => {
  const n0 = (await features()).length;
  await box(0, 0, 0, 40, 40, 20);
  await fit();
  const v0 = (await made(n0))[0].volume;
  await menu(page, "Utwórz", "Frez krawędzi");
  await sleep(600);
  const way = await page.evaluate(() => {
    const cam = window.sg.app.view.cam.camera;
    const d = cam.getWorldDirection(cam.position.clone());
    return [d.x, d.y];
  });
  const edge = Math.abs(way[0]) > Math.abs(way[1]) ? [way[0] > 0 ? -20 : 20, 4, 20] : [4, way[1] > 0 ? -20 : 20, 20];
  await tap(edge, "the top front edge");
  check((await tool()) === "routerEdge", `the tool open: ${await tool()}`);
  const tg = page.locator("button.sn-word:visible, #panel label:visible", { hasText: /Dookoła całego obrysu/ }).first();
  check((await tg.count()) === 1, "the toggle shown");
  await click(page, tg);
  await sleep(1500);
  await enter((await features()).length);
  await toSelect();
  const f = (await features()).at(-1);
  const h = (await made(n0))[0];
  await shot(page, "wood6-9");
  // Four edges of 40, less where two meet at a corner (both take the same bit of it): 0.0959 r³ a corner.
  const r = f.size;
  const want = 4 * (1 - Math.PI / 4) * r * r * 40 - 4 * (2 - Math.PI / 2 - 1 / 3) * r ** 3;
  check(f.type === "routerEdge" && f.around === true && f.edges.length === 1, `step ${JSON.stringify(f).slice(0, 200)}`);
  check(h.healthy && Math.abs(v0 - h.volume - want) < want * 1e-3, `${(v0 - h.volume).toFixed(3)} gone, want ${want.toFixed(3)}`);
  return `round the outline, r ${r}: ${(v0 - h.volume).toFixed(2)} mm³`;
});

await step(10, "Cabinet with a partition and cup hinges: 1 typed, the hinges turned on, Enter - 11 boards, the doors bored, the hinges listed", async () => {
  const n0 = (await features()).length;
  await menu(page, "Utwórz", "Szafka");
  await sleep(800);
  const w = page.locator("button.sn-word:visible", { hasText: /Przegrody pionowe/ }).first();
  check((await w.count()) === 1, "the partitions' field");
  await click(page, w);
  await sleep(300);
  await page.keyboard.press("Control+a");
  await page.keyboard.type("1");
  await page.keyboard.press("Enter");
  await settle();
  const tg = page.locator("button.sn-word:visible, #panel label:visible", { hasText: /Zawiasy puszkowe/ }).first();
  check((await tg.count()) === 1, "the hinges' toggle");
  await click(page, tg);
  await settle();
  const said = await page.evaluate(() => document.body.innerText);
  check(/4 zawiasy puszkowe Ø35/.test(said), `the hardware listed: ${(said.match(/Okucia[^\n]*\n?[^\n]*/) ?? [""])[0]}`);
  await enter((await features()).length);
  await toSelect();
  const f = (await features()).at(-1);
  const hs = (await health()).filter((h) => h.id === f.id || h.id.startsWith(`${f.id}:`));
  await fit();
  await shot(page, "wood6-10");
  check(f.kind === "cabinet" && f.partitions === 1 && f.hinges === true, `step ${JSON.stringify(f).slice(0, 300)}`);
  // 2 sides, bottom, top, a partition, a shelf in each of the 2 bays, back, plinth, 2 doors.
  check(hs.length === 11 && hs.every((h) => h.healthy), `boards ${hs.length}`);
  const names = await page.evaluate(() => window.sg.app.view.bodyList.map((b) => b.name));
  const door = hs[names.findIndex((n) => /Left door$/.test(n))];
  const full = ((600 - 6) / 2) * 616 * 18;
  check(door && Math.abs(full - door.volume - 2 * Math.PI * 17.5 ** 2 * 12.5) < 1, `the left door bored: ${door && full - door.volume}`);
  check(names.some((n) => /Partition 1$/.test(n)) && names.some((n) => /Shelf 1, bay 2$/.test(n)), `names: ${names.join(" | ").slice(0, 300)}`);
  void n0;
  return `${hs.length} boards; ${(said.match(/4 zawiasy[^;\n]*/) ?? [""])[0]}`;
});

await step(11, "Cabinet straight to the cut layout: the button tapped - its 18 mm boards on a full board (2800 × 2070), the 3 mm back picked: on its own", async () => {
  await menu(page, "Utwórz", "Szafka");
  await sleep(800);
  const b = page.locator("#panel button:visible, button.sn-word:visible, button.sn-verb:visible", { hasText: /Gotowe, rozłóż formatki na arkuszach/ }).first();
  check((await b.count()) === 1, "the button");
  await click(page, b);
  await settle();
  await sleep(1500);
  check((await tool()) === "cutLayout", `the cut layout open: ${await tool()}`);
  const f = (await features()).at(-1);
  check(f?.kind === "cabinet", `the cabinet made first: ${f?.kind}`);
  const t1 = await panelText();
  // (The cabinet as last set - its boards, less the 3 mm back, on the 18 mm sheets.)
  const boards = (await health()).filter((h) => h.id === f.id || h.id.startsWith(`${f.id}:`)).length;
  const m1 = /(\d+) części na (\d+) arkusz/.exec(t1);
  check(m1 && Number(m1[1]) === boards - 1 && m1[2] === "1", `18 mm (${boards - 1} boards): ${t1.slice(0, 300)}`);
  check(/Materiał 18 mm grub/.test(t1) || /18 mm/.test(t1), `its material: ${t1.slice(0, 300)}`);
  const words = await page.evaluate(() => [...document.querySelectorAll("button.sn-word, button.sn-choice, #panel input")].filter((x) => x.getClientRects().length).map((x) => (x.innerText ?? x.value ?? "").replace(/\s+/g, " ")).join(" / "));
  check(/2800/.test(words) && /2070/.test(words), `the sheet a full board: ${words.slice(0, 300)}`);
  const mat = page.locator("button.sn-word:visible, button.sn-choice:visible, #panel label:visible", { hasText: /Materiał \(każdy/ }).first();
  check((await mat.count()) === 1, "the material's choice");
  await click(page, mat);
  await sleep(400);
  await click(page, page.locator(".sn-sheet button:visible, .menu button:visible, .sn-choice-list button:visible, .sg-select-list button:visible, .sg-select-list .sg-select-row:visible", { hasText: /^\s*3 mm\s*$/ }).first());
  await sleep(1000);
  const t2 = await panelText();
  const m2 = /(\d+) częś\S* na (\d+) arkusz/.exec(t2);
  check(m2 && m2[1] === "1", `3 mm: ${t2.slice(0, 300)}`);
  await page.keyboard.press("Escape");
  await sleep(500);
  return `${m1?.[0]}; then ${m2?.[0]}`;
});

await step(12, "Laser on a Round Face with a sketch wrapped round: a line drawn on XZ, the cylinder's side tapped, the sketch picked - its line goes to the laser too", async () => {
  await primitive("Walec", [["Środek: w poprzek", 0], ["Środek: wzdłuż", 0], ["Odsunięcie od płaszczyzny", 0], ["Średnica", 30], ["Wysokość", 40]]);
  await fit();
  // A sketch on XZ (along the cylinder's axis): one line.
  await click(page, page.locator("button.sn-verb", { hasText: /^\s*Szkic/ }).first());
  await sleep(500);
  await click(page, page.locator("button.sn-verb", { hasText: /^XZ$/ }).first());
  await sleep(1500);
  const r = await page.evaluate(() => window.sg.app.view.canvas.getBoundingClientRect());
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  await page.mouse.click(cx - 60, cy - 30);
  await sleep(300);
  await page.mouse.click(cx + 60, cy - 30);
  await sleep(300);
  await page.keyboard.press("Escape");
  await sleep(400);
  // Wyjdź on the bottom line - the copy on the screen (another may sit off it, in a sheet that is shut). With the line
  // tool still on the line has only its ✓ in Wyjdź's place: that first.
  for (let k = 0; k < 3 && (await tool()) === "sketch"; k++) {
    const all = page.locator("button.sn-exit:visible");
    let exit = null;
    for (let i = 0; i < (await all.count()) && !exit; i++) {
      const b = await all.nth(i).boundingBox();
      if (b && b.x >= 0 && b.y >= 0 && b.x + b.width <= 1600 && b.y + b.height <= 900) exit = all.nth(i);
    }
    await click(page, exit ?? page.locator("button.sn-done:visible").first());
    await sleep(1200);
  }
  check((await tool()) !== "sketch", `out of the sketch: ${await tool()}`);
  await settle();
  const sk = (await features()).filter((f) => f.type === "sketch").at(-1);
  check(sk && sk.entities.length >= 1 && Math.abs(sk.plane.normal[2]) < 1e-9, `the sketch: ${JSON.stringify(sk?.plane)} ${sk?.entities.length}`);
  await fit();
  await menu(page, "Utwórz", "Laser na okrągłej ścianie");
  await sleep(600);
  const way = await page.evaluate(() => {
    const cam = window.sg.app.view.cam.camera;
    const d = cam.getWorldDirection(cam.position.clone());
    const l = Math.hypot(d.x, d.y);
    return [d.x / l, d.y / l];
  });
  await tap([-way[0] * 15, -way[1] * 15, 10], "the side");
  await sleep(1500);
  check((await tool()) === "rotaryLaser", `the tool open: ${await tool()}`);
  const segs = () => page.evaluate(() => (document.querySelector(".cut-preview svg path")?.getAttribute("d") ?? "").split("M").length - 1);
  const before = await segs();
  const row = page.locator("button.sn-word:visible, button.sn-choice:visible, #panel label:visible", { hasText: /Również narysowane dookoła/ }).first();
  check((await row.count()) === 1, "the sketch's choice");
  await click(page, row);
  await sleep(400);
  const opt = page.locator(".sn-sheet button:visible, .menu button:visible, .sn-choice-list button:visible, .sg-select-list button:visible, .sg-select-list .sg-select-row:visible", { hasText: /Szkic/ }).first();
  check((await opt.count()) === 1, "the sketch listed");
  await click(page, opt);
  await sleep(1000);
  const after = await segs();
  await shot(page, "wood6-12");
  check(after > before, `the drawn line in the preview too: ${before} → ${after} runs`);
  return `${before} → ${after} runs to the laser`;
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
