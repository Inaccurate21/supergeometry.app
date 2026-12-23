/**
 * Etap 7 (sheet and plastics) as a hand does it, on plates made by Create › Basic solids › Box, undone after:
 * 1. Perforation: a 100 × 60 × 2 plate's top tapped, Enter: holes cut through, the count said;
 * 2. Press-in Hardware: the plate's top tapped where it goes, Enter: the hole in the sheet, the nut a body;
 * 3. Flange Along Edges: the plate's four top edges tapped, Enter: one flange round the rim, legs up all round;
 * 4. Bead: a line drawn in a sketch on the plate's top, then Bead: the top tapped, the line tapped, Enter: the
 *    sheet raised along it, its volume kept;
 * 5. Rest: a block and a smaller one in it; Rest, the first tapped then the second, Enter: the first cut, the second
 *    kept;
 * 6. Flange (two edges at a corner) with Corners › Closed: the legs meet at the corner;
 * 7. Flange on one edge, then Recognise Sheet tapped on it: a 2 mm sheet with 1 bend said.
 * 8. Bead shapes (etap 23): a line and a circle drawn on the plate's top; Bead › Shape › Louver on the line: a strip
 *    lifted 5 high, each end wall adding its part; then Bead › Shape › Dimple on the circle: a round dome at its centre
 *    there, the volume kept.
 * Faces and points are found on the screen from the view (read only); taps and typing are real.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/sheet7.real.mjs
 */
import { open, start, suite, click, clickAt, sleep, check, idle, shot } from "./lib.mjs";
import { menu, back, st } from "./toolkit.mjs";

const t = suite("sheet7");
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
/** A step that leaves the project as it found it (its own bodies undone), whether it passed or not. */
const step = (n, title, fn) =>
  t.step(n, title, async () => {
    const n0 = (await features()).length;
    try {
      return await fn();
    } finally {
      for (let i = 0; i < 3 && (await page.locator(".dialog:visible").count()); i++) {
        const close = page.locator(".dialog:visible button", { hasText: /^\s*(Zamknij|Anuluj)\s*$/ }).first();
        if (await close.count()) await click(page, close);
        else await page.keyboard.press("Escape");
        await sleep(400);
      }
      await toSelect();
      await back(page, n0);
    }
  });
/** The bodies made since (by id: the steps added after `n` features). */
const made = async (n) => {
  const ids = (await features()).slice(n).map((f) => f.id);
  return (await health()).filter((h) => ids.some((id) => h.id === id || h.id.startsWith(`${id}:`)));
};

const plate = () => box(0, 0, -2, 100, 60, 2);
const askText = () => page.evaluate(() => [...document.querySelectorAll(".dialog")].filter((d) => d.getClientRects().length).map((d) => d.innerText).join("\n"));

await step(1, "Perforation: the plate's top tapped, Enter: holes through it, counted", async () => {
  const n0 = (await features()).length;
  await plate();
  await fit();
  const v0 = (await made(n0))[0].volume;
  await menu(page, "Utwórz", "Perforacja");
  await sleep(600);
  await tap([30, 20, 0], "the plate's top");
  check((await tool()) === "perforate", `the tool open: ${await tool()}`);
  await enter((await features()).length);
  await toSelect();
  const f = (await features()).at(-1);
  const h = (await made(n0))[0];
  await shot(page, "sheet7-1");
  check(f.type === "perforate" && f.shape === "round", `step ${JSON.stringify(f).slice(0, 200)}`);
  const holes = Math.round((v0 - h.volume) / ((Math.PI * f.size * f.size) / 4 * 2));
  check(h.healthy && holes > 20, `volume ${v0} → ${h.volume}, ${holes} holes`);
  return `${holes} holes of ${f.size} on a ${f.pitch} pitch`;
});

await step(2, "Press-in Hardware: the top tapped, Enter: the hole in the sheet, the nut a body", async () => {
  const n0 = (await features()).length;
  await plate();
  await fit();
  const v0 = (await made(n0))[0].volume;
  await menu(page, "Utwórz", "Elementy wciskane");
  await sleep(600);
  await tap([-25, 10, 0], "the plate's top");
  check((await tool()) === "pressIn", `the tool open: ${await tool()}`);
  await enter((await features()).length);
  await toSelect();
  const f = (await features()).at(-1);
  const hs = await made(n0);
  await shot(page, "sheet7-2");
  check(f.type === "pressIn" && f.kind === "nut" && f.size === "M3", `step ${JSON.stringify(f).slice(0, 200)}`);
  check(hs.length === 2 && hs.every((h) => h.healthy) && hs[0].volume < v0 - 20, `bodies ${JSON.stringify(hs.map((h) => [h.id, h.volume]))}`);
  return `hole ${(v0 - hs[0].volume).toFixed(2)} mm³, nut ${hs[1].volume.toFixed(2)} mm³`;
});

await step(3, "Flange Along Edges: the four top edges tapped, Enter: legs up round the rim", async () => {
  const n0 = (await features()).length;
  await plate();
  await fit();
  await menu(page, "Utwórz", "Kołnierz po krawędziach");
  await sleep(600);
  for (const p of [[0, -30, 0], [50, 0, 0], [0, 30, 0], [-50, 0, 0]]) await tap(p, `the edge at ${p}`);
  check((await tool()) === "pathFlange", `the tool open: ${await tool()}`);
  const f0 = await page.evaluate(() => window.sg.app.tool?.feature?.edges?.length ?? 0);
  check(f0 === 4, `edges picked: ${f0}`);
  await enter((await features()).length);
  await toSelect();
  const f = (await features()).at(-1);
  const h = (await made(n0))[0];
  await fit();
  await shot(page, "sheet7-3");
  check(f.type === "pathFlange" && h.healthy && h.box[1][2] > 10 && h.box[0][0] < -51, `step ${JSON.stringify(f).slice(0, 120)} box ${JSON.stringify(h.box)}`);
  return `legs up to ${h.box[1][2].toFixed(1)}, out to ${h.box[0][0].toFixed(1)}`;
});

await step(4, "Bead: a line drawn on the plate's top, then Bead (top, the line, Enter): raised along it", async () => {
  const n0 = (await features()).length;
  await plate();
  await fit();
  const v0 = (await made(n0))[0].volume;
  await menu(page, "Szkic");
  await sleep(900);
  const xy = page.locator("button.sn-word:visible, button.sn-verb:visible", { hasText: /^\s*XY\s*$/ }).first();
  if (await xy.count()) await click(page, xy);
  await sleep(1300);
  await menu(page, "Rysuj", "Linia");
  await sleep(400);
  for (const p of [[-30, 0, 0], [30, 0, 0]]) {
    const s = await screenOf(p);
    await clickAt(page, s.x, s.y);
    await sleep(400);
  }
  await page.keyboard.press("Escape");
  await sleep(400);
  for (let i = 0; i < 4 && (await page.locator("button.sn-exit:visible").count()); i++) {
    await click(page, page.locator("button.sn-exit:visible").first());
    await sleep(800);
  }
  await toSelect();
  await menu(page, "Utwórz", "Przetłoczenie");
  await sleep(600);
  await tap([20, 20, 0], "the plate's top");
  check((await tool()) === "bead", `the tool open: ${await tool()}`);
  await tap([10, 0, 0], "the line");
  const picked = await page.evaluate(() => window.sg.app.tool?.feature?.paths?.length ?? 0);
  check(picked === 1, `lines picked: ${picked}`);
  await enter((await features()).length);
  await toSelect();
  const f = (await features()).at(-1);
  const h = (await made(n0)).find((x) => x.volume > 1000);
  await shot(page, "sheet7-4");
  check(f.type === "bead", `step ${JSON.stringify(f).slice(0, 200)}`);
  check(h.healthy && Math.abs(h.box[1][2] - f.height) < 1e-3 && Math.abs(h.volume - v0) < 1e-2, `box ${JSON.stringify(h.box)} volume ${v0} → ${h.volume}`);
  return `bead ${f.width} × ${f.height}: top at ${h.box[1][2].toFixed(2)}, volume kept`;
});

await step(5, "Rest: a block and a part in it; the block tapped, then the part, Enter: cut, the part kept", async () => {
  const n0 = (await features()).length;
  await box(0, 0, 0, 40, 40, 20);
  await box(0, 0, 10, 10, 10, 30);
  await fit();
  const [a0, k0] = await made(n0);
  await menu(page, "Utwórz", "Wybranie pod część");
  await sleep(600);
  await tap([15, 15, 20], "the block's top");
  await tap([0, 0, 40], "the part's top");
  check((await tool()) === "rest", `the tool open: ${await tool()}`);
  await enter((await features()).length);
  await toSelect();
  const f = (await features()).at(-1);
  const [a, k] = await made(n0);
  await shot(page, "sheet7-5");
  check(f.type === "rest" && f.clearance === 0.2, `step ${JSON.stringify(f).slice(0, 200)}`);
  check(a.healthy && a.volume < a0.volume - 1000 && Math.abs(k.volume - k0.volume) < 1e-6, `block ${a0.volume} → ${a.volume}, part ${k0.volume} → ${k.volume}`);
  return `block ${a0.volume.toFixed(0)} → ${a.volume.toFixed(0)} mm³`;
});

await step(6, "Flange on two edges at a corner, Corners › Closed: the legs meet", async () => {
  const n0 = (await features()).length;
  await plate();
  await fit();
  await menu(page, "Utwórz", "Kołnierz");
  await sleep(600);
  for (const p of [[0, -30, 0], [50, 0, 0]]) await tap(p, `the edge at ${p}`);
  check((await tool()) === "flange", `the tool open: ${await tool()}`);
  await click(page, page.locator("button:visible", { hasText: /NAROŻNIKI|Narożniki/ }).first());
  await sleep(400);
  await click(page, page.locator("button:visible", { hasText: /^\s*Zamknięte\s*$/ }).first());
  await settle();
  await enter((await features()).length);
  await toSelect();
  const f = (await features()).at(-1);
  const h = (await made(n0))[0];
  await shot(page, "sheet7-6");
  check(f.type === "flange" && f.corner === "closed" && h.healthy, `step ${JSON.stringify(f).slice(0, 200)}`);
  return `closed corner, gap ${f.cornerGap}`;
});

await step(7, "Flange on one edge, then Recognise Sheet: a 2 mm sheet with 1 bend", async () => {
  await plate();
  await fit();
  await menu(page, "Utwórz", "Kołnierz");
  await sleep(600);
  await tap([0, -30, 0], "the front edge");
  await enter((await features()).length);
  await toSelect();
  await menu(page, "Utwórz", "Rozpoznaj blachę");
  await sleep(600);
  await tap([0, 0, 0], "the plate's top");
  await sleep(2500);
  const said = await askText();
  await shot(page, "sheet7-7");
  check(/Blacha grubości 2 mm, gięć: 1, promień wewnętrzny 1 mm/.test(said), `said: ${said.slice(0, 300)}`);
  check(await page.locator(".dialog:visible button", { hasText: /Tabela gięć \(CSV\)/ }).count(), "the bend table button");
  return said.split("\n").find((l) => /Blacha/.test(l));
});

await step(8, "Bead shapes: a louver on a line, a dimple at a circle's centre", async () => {
  const n0 = (await features()).length;
  await plate();
  await fit();
  const v0 = (await made(n0))[0].volume;
  await menu(page, "Szkic");
  await sleep(900);
  const xy = page.locator("button.sn-word:visible, button.sn-verb:visible", { hasText: /^\s*XY\s*$/ }).first();
  if (await xy.count()) await click(page, xy);
  await sleep(1300);
  await menu(page, "Rysuj", "Linia");
  await sleep(400);
  for (const p of [[-30, 0, 0], [10, 0, 0]]) {
    const s = await screenOf(p);
    await clickAt(page, s.x, s.y);
    await sleep(400);
  }
  await page.keyboard.press("Escape");
  await sleep(400);
  await menu(page, "Rysuj", "Okrąg");
  await sleep(400);
  for (const p of [[30, 15, 0], [33, 15, 0]]) {
    const s = await screenOf(p);
    await clickAt(page, s.x, s.y);
    await sleep(400);
  }
  await page.keyboard.press("Escape");
  await sleep(400);
  for (let i = 0; i < 4 && (await page.locator("button.sn-exit:visible").count()); i++) {
    await click(page, page.locator("button.sn-exit:visible").first());
    await sleep(800);
  }
  await toSelect();
  const sk = (await features()).filter((f) => f.type === "sketch").at(-1);
  check(sk?.entities.some((e) => e.kind === "line") && sk?.entities.some((e) => e.kind === "circle"), `drawn: ${sk?.entities.map((e) => e.kind)}`);
  // A louver on the line.
  await menu(page, "Utwórz", "Przetłoczenie");
  await sleep(600);
  await tap([-35, 20, 0], "the plate's top");
  await choose("Zaokrąglone", "Żaluzja");
  await tap([-10, 0, 0], "the line");
  const n1 = (await features()).length;
  await enter(n1);
  await toSelect();
  const f = (await features()).at(-1);
  const h = (await made(n0)).find((x) => x.volume > 1000);
  await shot(page, "sheet7-8a");
  check(f.type === "bead" && f.shape === "louver" && f.height === 5, `step ${f.type} ${f.shape} ${f.width} × ${f.height} ${JSON.stringify(f.paths)}`);
  // (Width 8, height 5, the sheet 2: each end wall stands 8 × 5 / 2 above the sheet, 2 thick - 40; the strip is kept.)
  check(h.healthy && Math.abs(h.box[1][2] - 5) < 1e-3 && Math.abs(h.volume - v0 - 80) < 1e-2, `box ${JSON.stringify(h.box)} volume ${v0} → ${h.volume}`);
  // A dimple at the circle's centre.
  await menu(page, "Utwórz", "Przetłoczenie");
  await sleep(600);
  await tap([-35, 20, 0], "the plate's top");
  await choose("Zaokrąglone", "Wgłębienie punktowe");
  // (On its rim, as drawn: its centre and radius from the sketch.)
  const ci = sk.entities.find((e) => e.kind === "circle");
  await tap([ci.center[0] + ci.radius, ci.center[1], 0], "the circle");
  const n2 = (await features()).length;
  await enter(n2);
  await toSelect();
  const g = (await features()).at(-1);
  const h2 = (await made(n0)).find((x) => x.volume > 1000);
  await shot(page, "sheet7-8b");
  const circleId = sk.entities.find((e) => e.kind === "circle").id;
  check(g.type === "bead" && g.shape === "dimple" && g.paths?.[0]?.entities?.includes(circleId), `step ${g.type} ${g.shape} ${JSON.stringify(g.paths)} (the circle ${circleId})`);
  check(h2.healthy && Math.abs(h2.volume - h.volume) < 1e-2, `volume ${h.volume} → ${h2.volume}`);
  const err = await page.evaluate(() => window.sg.app.result?.errors?.map((e) => e.message) ?? []);
  check(!err.length, `errors: ${err}`);
  return `louver: top at ${h.box[1][2].toFixed(2)}, +${(h.volume - v0).toFixed(2)} mm³; dimple: volume kept`;
});

await step(9, "Flange Along Edges, Corners › Corner reliefs: the four top edges, Enter; Recognise Sheet: 4 bends (it lays flat)", async () => {
  const n0 = (await features()).length;
  await plate();
  await fit();
  await menu(page, "Utwórz", "Kołnierz po krawędziach");
  await sleep(600);
  for (const p of [[0, -30, 0], [50, 0, 0], [0, 30, 0], [-50, 0, 0]]) await tap(p, `the edge at ${p}`);
  check((await tool()) === "pathFlange", `the tool open: ${await tool()}`);
  await click(page, page.locator("button:visible", { hasText: /NAROŻNIKI|Narożniki/ }).first());
  await sleep(400);
  await click(page, page.locator("button:visible", { hasText: /^\s*Podcięcia narożne \(da się rozwinąć\)\s*$/ }).first());
  await settle();
  const hint = await panelText();
  check(/Podcięcie \(0: grubość blachy\)/.test(hint), `the relief's field: ${hint.slice(0, 300)}`);
  await enter((await features()).length);
  await toSelect();
  const f = (await features()).at(-1);
  const h = (await made(n0))[0];
  check(f.type === "pathFlange" && f.corners === "relief" && h.healthy && h.box[1][2] > 10, `step ${JSON.stringify(f).slice(0, 160)} box ${JSON.stringify(h.box)}`);
  await menu(page, "Utwórz", "Rozpoznaj blachę");
  await sleep(600);
  await tap([0, 0, 0], "the plate's top");
  await sleep(2500);
  const said = await askText();
  await shot(page, "sheet7-9");
  check(/Blacha grubości 2 mm, gięć: 4/.test(said), `said: ${said.slice(0, 300)}`);
  return said.split("\n").find((l) => /Blacha/.test(l));
});

await step(10, "Press-in Hardware: Stud, its length picked from the series (15 mm), Enter: a stud 15 long, its thread drawn wound round it", async () => {
  const n0 = (await features()).length;
  await plate();
  await fit();
  await menu(page, "Utwórz", "Elementy wciskane");
  await sleep(600);
  await tap([-25, 10, 0], "the plate's top");
  check((await tool()) === "pressIn", `the tool open: ${await tool()}`);
  await choose("Nakrętka", "Kołek");
  const row = page.locator("button.sn-choice:visible, button.sn-word:visible, label.choice-list:visible", { hasText: /Długość \(z szeregu\)/ }).first();
  check((await row.count()) === 1, `the series' list: ${await page.evaluate(() => [...document.querySelectorAll("button.sn-word, button.sn-choice")].filter((b) => b.getClientRects().length).map((b) => b.innerText.replace(/\s+/g, " ")).join(" / "))}`);
  await click(page, row);
  await sleep(500);
  const opts = await page.locator(".sn-sheet button:visible, .sn-choice-list button:visible, .sg-select-list button:visible, .menu button:visible").allInnerTexts();
  check(opts.some((o) => /^\s*15 mm\s*$/.test(o)) && opts.some((o) => /Własna długość/.test(o)), `options: ${opts.join(" | ")}`);
  await click(page, page.locator(".sn-sheet button:visible, .sn-choice-list button:visible, .sg-select-list button:visible, .menu button:visible", { hasText: /^\s*15 mm\s*$/ }).first());
  await settle();
  await enter((await features()).length);
  await toSelect();
  const f = (await features()).at(-1);
  const hs = await made(n0);
  // (The wound lines the view holds for that body - read only.)
  const wound = await page.evaluate((id) => (window.sg.app.view.markLines ?? []).filter((m) => m.body === id && m.line.visible).reduce((n, m) => n + m.line.geometry.attributes.position.count, 0), f.id);
  await shot(page, "sheet7-10");
  check(f.type === "pressIn" && f.kind === "stud" && f.length === 15 && f.fromSeries === true, `step ${JSON.stringify(f).slice(0, 200)}`);
  check(hs.length === 2 && hs.every((h) => h.healthy) && Math.abs(hs[1].box[1][2] - 15) < 0.01, `bodies ${JSON.stringify(hs.map((h) => [h.id, h.box]))}`);
  check(wound > 100, `the thread wound round the stud: ${wound} points`);
  return `stud ${f.size} × ${f.length} from the series; cosmetic line points ${wound}`;
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
