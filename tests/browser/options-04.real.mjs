/**
 * Second round of tests, batches 4 and on (TESTY-2.md, items 169 and on): the options of the tools, in depth. The
 * list comes from test-shots/tool-options-inventory.json (tool-options-inventory.mjs), kept as option-items.json
 * beside this file: for every tool of the 3D menus each choice of its window (every option of it), each switch, its
 * numbers, and the dialogs of the basic solids.
 *
 * Each option is tried as a person would: the tool opened on a box by real clicks (its top face picked, the tool
 * from the bottom line's menus, the face tapped if the tool asks), the option picked on the tool's card on the
 * bottom line, the step finished with ✓ - and then the step must be there, with no error, every body sound (the
 * engine's own check), and the words of the card Polish. What each option made (volume, faces) is noted, so that
 * options that should differ can be seen to. The app's state is only read.
 *
 *   node tests/browser/options-04.real.mjs                 (items 169-218)
 *   SG_FROM=219 SG_TO=268 node tests/browser/options-04.real.mjs     (another batch)
 *   SG_ONLY=205,206 node tests/browser/options-04.real.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";

const FROM = Number(process.env.SG_FROM ?? 169);
const TO = Number(process.env.SG_TO ?? 218);
const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const ITEMS = JSON.parse(readFileSync(new URL("./option-items.json", import.meta.url), "utf8")).filter((it) => (ONLY.length ? ONLY.includes(it.nr) : it.nr >= FROM && it.nr <= TO));
const PL = JSON.parse(readFileSync(new URL("../../src/i18n/pl.json", import.meta.url), "utf8"));
const tr = (s) => PL[s] ?? s;
const t = suite(`options-${FROM}`);
const results = [];

// ------------------------------------------------------------------------------------------------ Polish
const NAMES = /\bM\d+(\.\d+)?\b|\bUNC\b|\bUNF\b|\bISO\b|\bANSI\b|\bG1\b|\bG2\b|\bOSNAP\b|\bmm\b|\bCSV\b|\bSTL\b|\bX\b|\bY\b|\bZ\b|\bXY\b|\bXZ\b|\bYZ\b|\d+(\.\d+)?/g;
const EN_WORDS = "the|and|with|from|of|its|it|is|or|off|add|new|body|cut|join|intersect|keep|tools|width|height|depth|length|radius|angle|thickness|diameter|travel|thin|wall|hole|screw|head|none|through|smooth|free|tangent|straight|sides|start|end|type|size|blend|round|constant|variable|chord|nearest|edges|all|face|tap|lip|groove|inside|outside|hook|slot|ribs|corners|mitre|butt|part|bolt|nut|washer|pitch|teeth|module|kind|plane|split|extend|anything|planes|faces|lines|bodies|clear|operation|distance|equal|two|turn|overhang|mouth|chamfer|tapped|dowel|pin|counterbore|countersink";
const EN = new RegExp(`(?<!\\p{L})(${EN_WORDS})(?!\\p{L})`, "iu");
/** English in what the tool's card shows on the bottom line (its words, their names, an opened list). */
async function cardEnglish(page) {
  const text = await page.evaluate(() =>
    [...document.querySelectorAll("button.sn-word, button.sn-end-btn, .sn-sheet, .dialog")]
      .filter((e) => e.getClientRects().length && !e.closest(".sn-subject"))
      .map((e) => `${e.innerText} ${e.title ?? ""}`)
      .join(" | ")
      .replace(/\s+/g, " "),
  );
  const m = EN.exec(text.replace(NAMES, " "));
  return m ? `"${m[0]}" in: …${text.replace(NAMES, " ").slice(Math.max(0, m.index - 50), m.index + 40)}…` : "";
}

// ------------------------------------------------------------------------------------------------ the page
let D = null;
const blocked = [];
async function desk() {
  if (D) await D.browser.close();
  D = await open({ url: "about:blank", init: () => { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } });
  await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => (blocked.push(r.request().url()), r.abort()));
  await D.page.goto((await import("./lib.mjs")).URL, { waitUntil: "load" });
  await D.page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
  await start(D.page);
  t.use(D.page);
  await makeBox();
}
const P = () => D.page;
const st = () => P().evaluate(() => { const s = window.sg.state(); return { tool: s.tool, steps: s.steps, errors: s.errors, notes: s.notes, bodies: s.bodies.length, selection: s.selection.length }; });
const idle = () => P().evaluate(() => window.sg.idle(30000)).catch(() => false);
const word = (re) => P().locator("button.sn-word:visible", { hasText: re }).first();
let BASE = 0;
/** The box's body (the one everything is tried on), whatever order the bodies are listed in. */
let BOX_ID = "";
/** The box everything is tried on (Create › Basic solids › Box: 20 mm), the view fitted to it. */
async function makeBox() {
  await click(P(), word(/^\s*Utwórz/));
  await sleep(300);
  await click(P(), word(/^\s*Bryły podstawowe/));
  await sleep(300);
  await click(P(), word(/^\s*Prostopadłościan/));
  await sleep(500);
  await click(P(), P().locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await idle();
  await click(P(), P().locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(1000);
  BASE = (await st()).steps;
  BOX_ID = await P().evaluate(() => window.sg.bodies()[0].id);
}
/** The middle of the box's face whose normal is n, on the screen. */
/** The middle of a face whose normal is n: of the box (bi 0), or of another body (bi 1, 2: the others in the order made). */
const faceAt = (n, bi = 0) =>
  P().evaluate(([n, bi, boxId]) => {
    const all = window.sg.bodies();
    const box = all.find((b) => b.id === boxId) ?? all[0];
    const b = bi === 0 ? box : all.filter((x) => x !== box)[bi - 1];
    const v = (p) => (Array.isArray(p) ? p : [p.x, p.y, p.z]);
    const f = window.sg.faces(b.id).find((f) => f.normal && v(f.normal).every((x, i) => Math.abs(x - n[i]) < 1e-3));
    const c = v(f.center);
    const cm = window.sg.app.view.cam;
    const cam = cm.ortho ? cm.orthoCam : cm.persp;
    cam.updateMatrixWorld();
    const p = cam.position.clone().set(c[0], c[1], c[2]).project(cam);
    const r = document.querySelector("canvas#view").getBoundingClientRect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }, [n, bi, BOX_ID]);
/** A point of space on the screen. */
const w2s = (x, y, z) =>
  P().evaluate(([x, y, z]) => {
    const cm = window.sg.app.view.cam;
    const cam = cm.ortho ? cm.orthoCam : cm.persp;
    cam.updateMatrixWorld();
    const p = cam.position.clone().set(x, y, z).project(cam);
    const r = document.querySelector("canvas#view").getBoundingClientRect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }, [x, y, z]);
/** The box's extent (read off its faces' middles). */
const boxSize = () =>
  P().evaluate((boxId) => {
    const b = window.sg.bodies().find((x) => x.id === boxId) ?? window.sg.bodies()[0];
    const v = (p) => (Array.isArray(p) ? p : [p.x, p.y, p.z]);
    const cs = window.sg.faces(b.id).map((f) => v(f.center));
    const lo = [0, 1, 2].map((k) => Math.min(...cs.map((c) => c[k])));
    const hi = [0, 1, 2].map((k) => Math.max(...cs.map((c) => c[k])));
    return { lo, hi };
  }, BOX_ID);
/**
 * A point of the box's top face that is seen - not hidden behind another body: points over the face tried in turn,
 * the pointer moved there and what the app finds under it read (its hover), the first one on the box's top taken.
 */
async function boxTopSeen() {
  const { lo, hi } = await boxSize();
  for (const [fx, fy] of [[0.5, 0.5], [0.2, 0.2], [0.2, 0.8], [0.8, 0.2], [0.8, 0.8], [0.5, 0.15], [0.15, 0.5], [0.5, 0.85], [0.85, 0.5]]) {
    const p = await w2s(lo[0] + (hi[0] - lo[0]) * fx, lo[1] + (hi[1] - lo[1]) * fy, hi[2]);
    await P().mouse.move(p.x, p.y, { steps: 3 });
    await sleep(120);
    const h = await P().evaluate(() => window.sg.app.hover ?? null);
    if (h && h.kind === "face" && h.body === BOX_ID) {
      const n = await P().evaluate(([b, f]) => { const x = window.sg.faces(b)[f]?.normal; return Array.isArray(x) ? x : x ? [x.x, x.y, x.z] : null; }, [h.body, h.face]);
      if (n && n[2] > 0.99) return p;
    }
  }
  return faceAt([0, 0, 1]);
}
/** Freeform Face: Select all, then the gizmo's blue arrow (over the face's middle) dragged up; the grid's size said. */
async function liftFace() {
  const n = await P().evaluate(() => window.sg.app.tool?.cage?.verts?.length ?? 0);
  await click(P(), word(/^\s*Zaznacz wszystko/));
  await sleep(500);
  const c = await w2s(0, 0, (await boxSize()).hi[2]);
  await P().mouse.move(c.x, c.y - 45);
  await sleep(150);
  await P().mouse.down();
  for (let i = 1; i <= 10; i++) {
    await P().mouse.move(c.x, c.y - 45 - i * 6);
    await sleep(30);
  }
  await P().mouse.up();
  await sleep(500);
  return `${n} points, lifted`;
}
/** A cylinder made by Create › Basic solids › Cylinder's dialog (on XY, nothing picked): offset up, Ø, height. */
async function cylinder(offset, dia, height, across = 0, along = 0, cut = false) {
  await click(P(), word(/^\s*Utwórz/));
  await sleep(300);
  await click(P(), word(/^\s*Bryły podstawowe/));
  await sleep(300);
  await click(P(), word(/^\s*Walec/));
  await sleep(500);
  for (const [label, v] of [["Środek: w poprzek", across], ["Środek: wzdłuż", along], ["Odsunięcie od płaszczyzny", offset], ["Średnica", dia], ["Wysokość", height]]) {
    const f = P().locator(".dialog:visible label.prim-row", { hasText: new RegExp(`^\\s*${label}`) }).locator("input").first();
    await click(P(), f);
    await P().keyboard.press("Control+a");
    await P().keyboard.type(String(v));
  }
  if (cut) {
    await click(P(), P().locator(".dialog:visible label.prim-row", { hasText: "Operacja" }).locator("button.sg-select").first());
    await sleep(250);
    await click(P(), P().locator(".sg-select-list button.sg-select-row", { hasText: /^\s*Wytnij/ }).first());
  }
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*Utwórz\s*$/ }).first());
  await idle();
  await sleep(300);
}
/** A box made by Create › Basic solids › Box's dialog (on XY, nothing picked): its middle, offset up and sizes. */
async function boxAt(across, along, offset, w, d, h) {
  await click(P(), word(/^\s*Utwórz/));
  await sleep(300);
  await click(P(), word(/^\s*Bryły podstawowe/));
  await sleep(300);
  await click(P(), word(/^\s*Prostopadłościan/));
  await sleep(500);
  for (const [label, v] of [["Środek: w poprzek", across], ["Środek: wzdłuż", along], ["Odsunięcie od płaszczyzny", offset], ["Szerokość", w], ["Głębokość", d], ["Wysokość", h]]) {
    const f = P().locator(".dialog:visible label.prim-row", { hasText: new RegExp(`^\\s*${label}`) }).locator("input").first();
    await click(P(), f);
    await P().keyboard.press("Control+a");
    await P().keyboard.type(String(v));
  }
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*Utwórz\s*$/ }).first());
  await idle();
  await sleep(300);
}
/** A cylinder lying along X (Cylinder's dialog on YZ), beside the box: it overhangs all round. */
async function lyingCylinder() {
  await click(P(), word(/^\s*Utwórz/));
  await sleep(300);
  await click(P(), word(/^\s*Bryły podstawowe/));
  await sleep(300);
  await click(P(), word(/^\s*Walec/));
  await sleep(500);
  await click(P(), P().locator(".dialog:visible label.prim-row", { hasText: "Płaszczyzna" }).locator("button.sg-select").first());
  await sleep(250);
  await click(P(), P().locator(".sg-select-list button.sg-select-row", { hasText: /YZ/ }).first());
  for (const [label, v] of [["Środek: w poprzek", 40], ["Środek: wzdłuż", 15], ["Średnica", 12], ["Wysokość", 30]]) {
    const f = P().locator(".dialog:visible label.prim-row", { hasText: new RegExp(`^\\s*${label}`) }).locator("input").first();
    await click(P(), f);
    await P().keyboard.press("Control+a");
    await P().keyboard.type(String(v));
  }
  await click(P(), P().locator(".dialog:visible button", { hasText: /^\s*Utwórz\s*$/ }).first());
  await idle();
  await sleep(300);
}
/** A sketch on the box's top face (its face tapped, Sketch): a line across it, or a rectangle on it; closed by ✓. */
function sketchOnTop(kind) {
  return async () => {
    const top = await faceAt([0, 0, 1]);
    await clickAt(P(), top.x, top.y);
    await sleep(400);
    // (A sketch on the picked face: its quick button "Szkic".)
    await click(P(), P().locator(".quick-action:visible", { hasText: /^\s*Szkic/ }).first());
    await sleep(1300);
    await P().keyboard.press(kind === "rect" ? "r" : "l");
    await sleep(300);
    const { hi } = await boxSize();
    const [a, b] = kind === "rect" ? [[-6, -6], [6, 6]] : [[-7, 0], [7, 0]];
    for (const [x, y] of [a, b]) {
      const p = await w2s(x, y, hi[2]);
      await clickAt(P(), p.x, p.y);
      await sleep(300);
    }
    for (let i = 0; i < 4 && (await st()).tool === "sketch"; i++) {
      const ok = P().locator("button.sn-done:visible").first();
      if (await ok.count()) await click(P(), ok);
      else await P().keyboard.press("Escape");
      await sleep(500);
    }
    await idle();
    await P().keyboard.press("Escape");
    await sleep(200);
  };
}
/** The top of the n-th body (read off its box as the engine measures it). */
const bodyTop = (bi) => async () => {
  const h = await P().evaluate(() => window.sg.health());
  const [lo, hi] = h[bi].box;
  return w2s((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, hi[2]);
};

/**
 * What some tools need besides the box (a second body; an edge or a face tapped for a slot; an axis or plane picked
 * where the tool waits for one) - each as a person would give it.
 */
const SETUP = {
  "Create › Revolve": { picks: ["topFrontEdge"], picksFillUnnamed: true, numbers: { Angle: 180, Travel: 30 } },
  "Create › Extrude": { values: { "Odległość": 5 } },
  "Create › Press Pull": { values: { "Odległość": 5 } },
  "Modify › Offset Face": { values: { "Odległość": 5 } },
  "Create › Pipe": { picks: ["topFrontEdge"] },
  "Create › Loft": { prep: () => cylinder(30, 12, 10, 0, 25), picks: ["cylTop"], topAt: [-5, -5] },
  "Create › Combine": { prep: () => cylinder(-10, 10, 40, 9, 0), picks: ["cylTop"] },
  "Create › Split Body": { fill: "XZ" },
  "Create › Lip": { prep: shellTop, noTopClick: true, picks: ["rimPoint"] },
  // (Lines of a sketch: drawn on the box's top face; the tool's slot given them by a tap on them.)
  "Create › Rib": { prep: sketchOnTop("line"), noTopClick: true, picks: ["lineMid"] },
  // (A frame runs along lines of a sketch - one line here: a rectangle's inside is picked as a shape, not its sides.)
  "Create › Frame": { prep: sketchOnTop("line"), noTopClick: true, picks: ["lineMid"] },
  // (Something that overhangs: a cylinder lying beside the box.)
  "Create › Print Supports": { prep: lyingCylinder, noTopClick: true, picks: ["body2Side"] },
  // (Two plates meeting at a corner, away from the box; a plate for the hinge.)
  "Create › Finger / Dovetail Joint": { prep: async () => { await boxAt(50, 0, 0, 40, 4, 20); await boxAt(68, 18, 0, 4, 40, 20); }, noTopClick: true, picks: ["body2Top", "body3Top"] },
  "Create › Living Hinge": { prep: () => boxAt(60, 0, 0, 60, 30, 3), noTopClick: true, picks: ["body2Top"] },
  "Create › Laser / Cut Layout": { prep: () => boxAt(60, 0, 0, 40, 30, 3), noTopClick: true, picks: ["body2Top"], output: /^\s*Zapisz G-code\s*$/ },
  // (A pocket to mill: a round one cut 8 mm into the top.)
  // (Batch 6: Modify, Combine, Transform, Construct, Freeform.)
  "Modify › Draft": { fill: "XZ" },
  // (On a solid there is nothing to fill: the app says so - right; tried on the box all the same.)
  "Modify › Offset Edge": { noTopClick: true, picks: ["topFrontEdge", "slot2", "topFace"], values: { "Odległość": 2 } },
  // (These ask for the body first, then the others: the box tapped, then the cylinder.)
  "Combine › Subtract": { prep: () => cylinder(-10, 10, 40, 9, 0), noTopClick: true, picks: ["boxTop", "cylTop"] },
  "Combine › Intersect": { prep: () => cylinder(-10, 10, 40, 9, 0), noTopClick: true, picks: ["boxTop", "cylTop"] },
  "Transform › Move › Translate": { noTopClick: true, tapAfter: true, picks: ["cornerA", "cornerB"] },
  "Transform › Move › Rotate Around Axis": { noTopClick: true, tapAfter: true, fill: "Z" },
  "Transform › Mirror": { noTopClick: true, tapAfter: true, fill: "YZ" },
  "Transform › Pattern › Linear": { noTopClick: true, tapAfter: true, fill: "X" },
  "Transform › Pattern › Circular": { noTopClick: true, tapAfter: true, fill: "Z" },
  "Construct › Plane › Offset Plane": { menu: ["Konstrukcja", "Płaszczyzna", "Odsunięcie"], noTopClick: true, tapAfter: true, fill: "XY" },
  "Construct › Plane › Midplane": { menu: ["Konstrukcja", "Płaszczyzna", "Płaszczyzna środkowa"], noTopClick: true, tapAfter: true, fill: "XY", picks: ["topFace"] },
  // (Its list of planes shows while the first slot waits: tried with the point picked after it, which finishes the plane.)
  "Construct › Plane › Parallel to Face at Point": { menu: ["Konstrukcja", "Płaszczyzna", "Równoległe"], noTopClick: true, tapAfter: true, fill: "XY", picks: ["cornerA"], picksFillUnnamed: true, afterChoice: ["cornerA"] },
  "Transform › Move › Move/Rotate": { noTopClick: true, tapAfter: true, values: { "Rotate Z": 30 } },
  "Transform › Scale": { noTopClick: true, tapAfter: true, values: { Factor: 1.5 }, optionValues: { "X / Y / Z": { X: 1.5 } } },
  "Construct › Plane › Through Edge at Angle": { menu: ["Konstrukcja", "Płaszczyzna", "Pod kątem"], noTopClick: true, tapAfter: true, picks: ["topFrontEdge", "topFace"] },
  "Construct › Axis › Square to Face": { menu: ["Konstrukcja", "Oś", "Ściana"], noTopClick: true, tapAfter: true },
  "Freeform › Box": { noTopClick: true },
  "Freeform › Sphere": { noTopClick: true },
  "Freeform › Cylinder": { noTopClick: true },
  "Freeform › Torus": { noTopClick: true },
  // (A face made freeform changes nothing until it is shaped: all its points picked and lifted by the blue arrow, the
  // grid's points counted - what the option sets.)
  "Freeform › Freeform Face": { noTopClick: true, tapAfter: true, shape: liftFace },
  // (Its Size shows as a share - "100%" - but its box takes the number itself: 0.5 for half.)
  "Freeform › Connect": { prep: () => cylinder(0, 10, 20, 30, 0), picks: ["cylTop"], numbers: { Size: 0.5 } },
  "Construct › Point": { menu: ["Konstrukcja", "Punkt"], noTopClick: true, picks: ["cornerA"] },
  "Construct › Axis › Intersection of 2 Planes": { menu: ["Konstrukcja", "Oś", "2 płaszczyzny"], noTopClick: true, tapAfter: true, fill: "XY", picks: ["frontFace"] },
  // (A tapped hole needs the grip - how thick the part is: the tick says so until it is given.)
  "Create › Bolt & Nut": { optionValues: { "Gwint w ostatniej części (bez nakrętki)": { "Grip (the parts' thickness)": 10 } } },
  "Create › Mill 2.5D": { prep: () => cylinder(12, 10, 10, 0, 0, true), output: /^\s*Zapisz G-code\s*$/ },
  "Combine › Split Body": { fill: "XZ" },
};
/** The box hollowed from its top (Create › Shell on the top face, as it comes: 2 mm walls). */
async function shellTop() {
  const top = await faceAt([0, 0, 1]);
  await clickAt(P(), top.x, top.y);
  await sleep(300);
  await click(P(), word(/^\s*Utwórz/));
  await sleep(300);
  await click(P(), word(/^\s*Skorupa/));
  await sleep(800);
  // (It asks for the face to be tapped: tapped.)
  if ((await st()).tool === "select") {
    const again = await faceAt([0, 0, 1]);
    await clickAt(P(), again.x, again.y);
    await sleep(900);
  }
  await click(P(), P().locator("button.sn-done:visible").first());
  await idle();
  await P().keyboard.press("Escape");
  await sleep(200);
}
const PICK = {
  boxTop: () => boxTopSeen(),
  topFace: () => faceAt([0, 0, 1]),
  frontFace: () => faceAt([0, -1, 0]),
  // (Two corners of the top's front edge.)
  cornerA: async () => {
    const { lo, hi } = await boxSize();
    return w2s(lo[0], lo[1], hi[2]);
  },
  cornerB: async () => {
    const { lo, hi } = await boxSize();
    return w2s(hi[0], lo[1], hi[2]);
  },
  lineMid: async () => w2s(3, 0, (await boxSize()).hi[2]),
  rectEdge: async () => w2s(0, -6, (await boxSize()).hi[2]),
  body2Top: bodyTop(1),
  // (The lying cylinder's side, a little toward the eye from its top line: a face, not its seam.)
  body2Side: async () => {
    const h = await P().evaluate(() => window.sg.health());
    const [lo, hi] = h[1].box;
    const c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    const r = (hi[2] - lo[2]) / 2;
    return w2s(c[0], c[1] - r * 0.6, c[2] + r * 0.8);
  },
  body3Top: bodyTop(2),
  // A point on the hollow box's rim (its left wall, 1 mm in from the outside).
  // (The view zoomed in on it first: the rim is 2 mm wide, and a tap near an edge picks the edge.)
  rimPoint: async () => {
    const { lo, hi } = await boxSize();
    // (The wall's thickness: how far in the inside face of the left wall stands.)
    const inner = await P().evaluate((x0) => {
      const b = window.sg.bodies()[0];
      const v = (p) => (Array.isArray(p) ? p : [p.x, p.y, p.z]);
      const xs = window.sg.faces(b.id).filter((f) => f.normal && v(f.normal)[0] > 0.99).map((f) => v(f.center)[0]).filter((x) => x > x0 + 1e-6);
      return Math.min(...xs);
    }, lo[0]);
    const at = () => w2s((lo[0] + inner) / 2, (lo[1] + hi[1]) / 2, hi[2]);
    const a = await at();
    await P().mouse.move(a.x, a.y);
    for (let i = 0; i < 5; i++) {
      await P().mouse.wheel(0, -120);
      await sleep(120);
    }
    await sleep(500);
    return at();
  },
  topFrontEdge: async () => {
    const { lo, hi } = await boxSize();
    return w2s((lo[0] + hi[0]) / 2, lo[1], hi[2]);
  },
  cylTop: () => faceAt([0, 0, 1], 1),
};
let MARK = 0;
/**
 * Options that are right to refuse on a 20 mm box, with what they say: Revolve's axes X, Y, Z for the box's top face
 * (the X and Y axes cross it, Z stands square to it); Split Body's XY plane (the box stands on it - nothing to cut).
 */
/** Numbers right to refuse here, with what they say: a fillet's corner setback with no corner of three rounded edges. */
const EXPECTN = {
  209: { "Cofnięcie narożnika": /three or more rounded edges/ },
  // (No overhang on the box's own faces: the supports go under the lying cylinder only.)
  // (The top face turned round its own front edge while moving along it: the edge stays on the axis the whole way,
  // and the solid it sweeps is pinched there - the app says it would damage the body, or, caught by the check
  // before that one, that it would leave hair-thin faces: either is the same refusal, 26.12.)
  172: { Przesuw: /would damage the body|would leave hair-thin faces/ },
};
/** Options after which nothing is made, rightly - and the app says why (what it shows must match). */
const NOTHING = {
  // (By reference: two points of the body to measure from, picked on it - not given here.)
  291: { "Według odniesienia": /./ },
  // (A midplane between XZ or YZ and the top face, which stands across them: no plane halfway.)
  305: { XZ: /./, YZ: /./ },
  // (Two planes that do not cross - XZ and the box's front face, parallel to it: no axis.)
  309: { XZ: /./ },
};
const EXPECT = {
  170: { X: /crosses the axis/, Y: /crosses the axis/, Z: /square to the shape's plane/ },
  201: { XY: /cuts through the body/ },
  179: { "Część wspólna": /overlaps no body/ },
  // (The box's top face lies flat in XY: nothing to tilt it about.)
  267: { XY: /can't be tilted about that plane/ },
  // (Fill to Plane is for an open surface: the box is a solid - said, rightly.)
  274: { "*": /fills an open surface/ },
  // (The top face moved onto a base plane: XY is the box's bottom, XZ and YZ stand across it - refused, rightly.)
  282: { XY: /cuts through the body/ },
  275: { "*": /pass the other side|This change can|can't|cannot/ },
  // (M27 and bigger: the hole would be as wide as the 20 mm face.)
  181: { "*": /as wide as the face it is drilled into/ },
};
/** Starting values a tool needs before its other options mean anything (a distance for Offset Face). */
async function startValues(path) {
  for (const [label, v] of Object.entries(SETUP[path]?.values ?? {})) {
    const w = P().locator(`button.sn-value:visible[title^="${tr(label)}:"]`).first();
    if (!(await w.count())) continue;
    await click(P(), w);
    await sleep(300);
    await P().keyboard.press("Control+a");
    await P().keyboard.type(String(v));
    await P().keyboard.press("Enter");
    await idle();
  }
}
/** Back to the box alone: the tool closed, windows closed, steps after it taken back, nothing picked. */
async function toBase() {
  for (let i = 0; i < 3; i++) {
    await P().keyboard.press("Escape");
    await sleep(90);
  }
  for (const re of [/^\s*Anuluj\s*$/, /^\s*Zamknij\s*$/]) {
    const b = P().locator(".dialog button:visible", { hasText: re }).first();
    if (await b.count()) await click(P(), b).catch(() => {});
  }
  const cancel = P().locator('button.sn-end-btn:visible[title="Anuluj"]').first();
  if (await cancel.count()) await click(P(), cancel).catch(() => {});
  for (let i = 0; i < 12 && (await st()).steps > BASE; i++) {
    await P().keyboard.press("Control+z");
    await sleep(500);
  }
  await idle();
  if ((await st()).steps !== BASE || (await st()).bodies !== 1) await desk();
  await P().mouse.move(1380, 760);
}
/** A tool opened as the inventory found it: the top face picked, its menus clicked, the face tapped if it waits. */
async function openTool(path, except) {
  await toBase();
  const setup = SETUP[path] ?? {};
  if (setup.prep) {
    await setup.prep();
    await click(P(), P().locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
    await sleep(900);
  }
  MARK = (await st()).steps;
  if (!setup.noTopClick) {
    // (The box's top tapped - off its middle when another body stands by it, which may hide the middle.)
    const top = setup.prep ? await boxTopSeen() : await faceAt([0, 0, 1]);
    await clickAt(P(), top.x, top.y);
    await sleep(400);
  }
  // (The words on the bottom line: the menu's own, where its short ones differ from the tool's name - Construct's.)
  const parts = setup.menu ?? path.split(" › ").map(tr);
  for (const [i, p] of parts.entries()) {
    const re = new RegExp(`^\\s*${p.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}\\s*(▾|BETA|[A-Z]{1,2})?\\s*$`);
    const end = P().locator("button.sn-end-btn:visible", { hasText: re }).first();
    // (A group the bottom line shows opened out - Transform's Move - has no word of its own: on to its tool.)
    if (i > 0 && i < parts.length - 1 && !(await word(re).count())) continue;
    await click(P(), i === 0 && !(await word(re).count()) && (await end.count()) ? end : word(re));
    await sleep(380);
  }
  await sleep(700);
  if ((!setup.noTopClick || setup.tapAfter) && (await st()).tool === "select" && !(await P().locator(".dialog:visible").count())) {
    const again = await faceAt([0, 0, 1]);
    await clickAt(P(), again.x, again.y);
    await sleep(900);
  }
  for (const k of except === "unnamed" && setup.picksFillUnnamed ? [] : setup.picks ?? []) {
    // ("slotN": the card's N-th slot word tapped - how one moves on to the next thing to pick while the one before
    // still takes more, as Offset Edge's edges do.)
    const slot = /^slot(\d)$/.exec(k);
    if (slot) {
      // (Not there in a mode with one thing to pick - Offset Edge's Chain: on.)
      const sw = P().locator("button.sn-slot:visible").nth(Number(slot[1]) - 1);
      if (await sw.count()) await click(P(), sw);
      await sleep(400);
      continue;
    }
    const at = await PICK[k]();
    await clickAt(P(), at.x, at.y);
    await sleep(700);
  }
  await startValues(path);
  // (A plane or an axis the tool waits for: picked from the card's own list, unless that list is what is tried.)
  if (setup.fill && except !== "unnamed") {
    const w = P().locator('button.sn-choice:visible:not([title]), button.sn-choice:visible[title=""]').first();
    if (await w.count()) {
      await click(P(), w);
      await sleep(250);
      await click(P(), P().locator("button.sn-verb:visible", { hasText: new RegExp(`^\\s*${setup.fill}\\s*$`) }).first());
    }
  }
  await idle();
  return (await st()).tool;
}
/**
 * A tool that makes a file, not a step (Mill 2.5D, Laser / Cut Layout): its save button (G-code) clicked - what is
 * written, and what the tool says (its passes, its time), instead of a step and a body.
 */
async function output(re) {
  const s = await st();
  const hint = await P().evaluate(() => { const h = document.querySelector("#hint"); return h && !h.hidden ? (h.querySelector("span")?.textContent ?? h.textContent ?? "") : window.sg.state().hint ?? ""; });
  const b = P().locator("button.sn-word:visible, button.sn-button:visible", { hasText: re }).first();
  if (!(await b.count())) return { steps: 0, errors: s.errors, valid: true, volume: 0, faces: 0, hint, why: "no save button" };
  const [dl] = await Promise.all([P().waitForEvent("download", { timeout: 15000 }).catch(() => null), click(P(), b)]);
  let size = 0;
  if (dl) {
    const f = join(SHOTS, `options-out-${Date.now()}.txt`);
    await dl.saveAs(f);
    size = readFileSync(f).length;
  }
  return { steps: dl ? 1 : 0, errors: s.errors, valid: true, volume: size, faces: 0, hint: hint.split("\n").slice(0, 2).join(" / "), file: dl?.suggestedFilename() };
}
/** What a finish made, in a few words: the volume and faces, or the file written and what the tool said. */
const said = (m) => (m.file !== undefined ? `${m.file ?? "no file"} ${m.volume} B ("${m.hint}")` : `${m.volume} mm³, ${m.faces} faces`);
const finish = async (path) => {
  const re = SETUP[path]?.output;
  if (re) return output(re);
  await done();
  return made();
};
const done = async () => {
  // (A tool that finished itself with its last pick - nothing left to tick.)
  if ((await st()).tool === "select" && !(await P().locator("button.sn-done:visible, .dialog:visible").count())) return;
  await click(P(), P().locator("button.sn-done:visible, .dialog button:visible:has-text('Utwórz'), .dialog button:visible:has-text('OK')").first());
  await idle();
  await sleep(300);
  // (A freeform: the first ✓ makes the new shape and opens it to shape; the second one finishes.)
  if ((await st()).tool === "freeform" && (await P().locator("button.sn-done:visible").count())) {
    await click(P(), P().locator("button.sn-done:visible").first());
    await idle();
    await sleep(300);
  }
};
/** What the last finish made: a step more, no error, every body sound; their volume and faces. */
async function made() {
  const s = await st();
  // (What the app said, as shown - when nothing was made, the reason is often there.)
  const toast = await P().evaluate(() => { const t = document.querySelector("#toast"); return t && t.getClientRects().length ? t.innerText.replace(/\s+/g, " ").trim() : ""; });
  const h = await P().evaluate(() => window.sg.health());
  return {
    steps: s.steps - MARK,
    errors: s.errors,
    tool: s.tool,
    healthy: h.length > 0 && h.every((b) => b.valid && b.openEdges === 0 || b.solids === 0),
    valid: h.every((b) => b.valid),
    volume: +h.reduce((a, b) => a + (b.volume ?? 0), 0).toFixed(2),
    faces: h.reduce((a, b) => a + (b.faces ?? 0), 0),
    bodies: h.length,
    toast,
    // (What the engine's check says of a body that is not sound.)
    unsound: h.filter((b) => !b.valid || (b.solids > 0 && b.openEdges > 0)).map((b) => `${b.name}: valid ${b.valid}, solids ${b.solids}, open edges ${b.openEdges}, pinched ${b.pinched}, thin ${b.thin}`),
  };
}
const panelRow = async (label, kind) => (await P().evaluate(() => window.sg.panel()))?.rows?.filter((r) => r.type === kind) ?? [];

/**
 * The choice word of the card for a row of the tool's window (by its English name, as the app keeps it; "" - a choice
 * with no name): the card shows the window's choices in its order, so it is the same place among the card's choices.
 */
async function choiceWord(label, nth = 0) {
  const rows = (await P().evaluate(() => window.sg.panel()))?.rows ?? [];
  const choices = rows.filter((r) => r.type === "choice" && r.options.length && !(r.options.length === 1 && !r.label));
  // (Of several with no name - a freeform's Move/Turn and Points/Edges - the nth.)
  const k = choices.map((r, i) => [r, i]).filter(([r]) => (r.label ?? "") === (label ?? ""))[nth]?.[1] ?? -1;
  return P().locator("button.sn-choice:visible").nth(Math.max(0, k));
}
/** The switch word of the card for a row (its place among the card's switches). */
async function toggleWord(label) {
  const rows = (await P().evaluate(() => window.sg.panel()))?.rows ?? [];
  const k = rows.filter((r) => r.type === "toggle").findIndex((r) => r.label === label);
  return P().locator("button.sn-toggle:visible").nth(Math.max(0, k));
}

// ------------------------------------------------------------------------------------------------ one item
async function item(it, fn) {
  const nr = it.nr;
  const name = `${it.tool.split(" › ").map(tr).join(" › ")} – ${it.kind === "numbers" ? "wartości" : it.kind === "dialog" ? "okno" : it.kind === "toggle" ? "przełącznik" : "wybór"}${it.label ? `: ${it.kind === "numbers" ? it.label.split(" / ").map(tr).join(" / ") : tr(it.label)}` : ""}`;
  if (!D) await desk();
  const errs0 = D.errors.length;
  let note = "";
  const ok = await t.step(`${nr}`, name, async () => {
    try {
      note = (await fn()) ?? "";
    } catch (e) {
      await P().screenshot({ path: join(SHOTS, `options-fail-${nr}.png`) }).catch(() => {});
      throw e;
    } finally {
      await toBase().catch(() => {});
    }
    const errs = D.errors.slice(errs0).filter((e) => !/net::ERR_FAILED/.test(e));
    check(!errs.length, `page errors: ${errs.join("; ").slice(0, 300)}`);
    return note;
  });
  results.push({ nr, name, ok, note });
}

/** Every option of a choice: picked, the step finished; all must build. */
async function tryChoice(it) {
  const out = [];
  let english = "";
  // The options as the card lists them now (a choice before may have changed them: Bolt's sizes follow its thread),
  // and which is on - put back at the end, as the tool keeps the last one used for the next time.
  let count = it.options.length;
  let first = 0;
  for (let j = 0; j < count; j++) {
    const tool = await openTool(it.tool, it.label ? "" : "unnamed");
    check(tool !== "select", `the tool did not open (${tool})`);
    const hasChoice = async () => ((await P().evaluate(() => window.sg.panel()))?.rows ?? []).some((r) => r.type === "choice" && (r.label ?? "") === (it.label ?? ""));
    // (A list of planes with no name shows while its slot waits: a slot filled by a tap is tapped again to bring it back.)
    if (!(await hasChoice()) && !it.label && (await P().locator("button.sn-slot:visible").count())) {
      await click(P(), P().locator("button.sn-slot:visible").first());
      await sleep(400);
    }
    check(await hasChoice(), `no choice "${tr(it.label) || "(no name)"}" in the tool's window`);
    const w = await choiceWord(it.label, it.k ?? 0);
    // (The card's own words that are verbs - Freeform Face's Select all - are not the list's: only those it opens.)
    const before = await P().locator("button.sn-verb:visible").count();
    await click(P(), w);
    await sleep(300);
    const verbs = P().locator("button.sn-verb:visible");
    if (j === 0) {
      // (The list's options come first, the card's own verbs after them: the list is what the click added.)
      count = (await verbs.count()) - before;
      first = Math.max(0, await verbs.evaluateAll((l) => l.findIndex((b) => b.classList.contains("on"))));
    }
    const shownName = (await verbs.nth(j).innerText()).trim();
    english ||= await cardEnglish(P());
    await click(P(), verbs.nth(j));
    await idle();
    await sleep(200);
    const nowWord = (await (await choiceWord(it.label, it.k ?? 0)).innerText().catch(() => "")).replace(/\s+/g, " ").trim();
    english ||= await cardEnglish(P());
    // (What is picked only after the option: Parallel to Face at Point's point, which finishes the plane.)
    for (const k of SETUP[it.tool]?.afterChoice ?? []) {
      const at = await PICK[k]();
      await clickAt(P(), at.x, at.y);
      await sleep(700);
      await idle();
    }
    // (A tool that makes nothing until something is shaped - Freeform Face: its points lifted by their arrow.)
    const shaped = SETUP[it.tool]?.shape ? await SETUP[it.tool].shape() : "";
    const s = await st();
    if (s.errors.length) {
      const msg = s.errors.join("; ");
      const want = EXPECT[it.nr]?.[shownName] ?? EXPECT[it.nr]?.["*"];
      // (Right to refuse here - and said in Polish: the message is in the dictionary.)
      const plain = msg.replace(/^[\w-]+: /, "");
      if (want && want.test(msg)) out.push({ o: shownName, ok: !!PL[plain], why: PL[plain] ? "" : `not in Polish: ${plain}`, refused: PL[plain] ?? plain });
      else out.push({ o: shownName, ok: false, why: `error while picked: ${msg}` });
      continue;
    }
    // (Values an option needs before it can make anything: Scale's X / Y / Z factors, one at 1.5.)
    for (const [label, v] of Object.entries(SETUP[it.tool]?.optionValues?.[shownName] ?? {})) {
      const vw = P().locator(`button.sn-value:visible[title^="${tr(label)}:"]`).first();
      if (!(await vw.count())) continue;
      await click(P(), vw);
      await sleep(300);
      await P().keyboard.press("Control+a");
      await P().keyboard.type(String(v));
      await P().keyboard.press("Enter");
      await idle();
    }
    const m = await finish(it.tool);
    const none = NOTHING[it.nr]?.[shownName] ?? NOTHING[it.nr]?.["*"];
    if (m.steps <= 0 && !m.errors.length && none) out.push({ o: shownName, ok: none.test(m.toast ?? ""), refused: `nothing made, and it says so: "${m.toast}"`, why: `nothing made, said: "${m.toast}"` });
    else out.push({ o: shownName + (shaped ? ` (${shaped})` : ""), ok: m.steps > 0 && !m.errors.length && m.valid, word: nowWord, ...m });
  }
  // (The option it had put back - built, then taken back - so that the next item finds the tool as it came.)
  if (first !== count - 1) {
    await openTool(it.tool, it.label ? "" : "unnamed");
    await click(P(), await choiceWord(it.label, it.k ?? 0));
    await sleep(300);
    await click(P(), P().locator("button.sn-verb:visible").nth(first));
    await idle();
    if (!(await st()).errors.length) await finish(it.tool);
  }
  check(!english, `English on the card: ${english}`);
  const bad = out.filter((o) => !o.ok);
  check(!bad.length, `options that do not build: ${bad.map((o) => `${o.o}: ${o.why ?? (o.errors?.join("; ") || (o.steps <= 0 ? "no step" : `not a sound body (${o.unsound?.join("; ")})`))}`).join(" | ")}`);
  const vols = new Set(out.map((o) => o.volume));
  return `${out.map((o) => (o.refused ? `${o.o}: refused, rightly - "${o.refused}"` : `${o.o}: ${said(o)}`)).join("; ")} (${vols.size} different)`;
}

/** A switch: the step finished as it comes, and with the switch the other way; both must build. */
async function tryToggle(it) {
  const tool = await openTool(it.tool);
  check(tool !== "select", `the tool did not open (${tool})`);
  const sw = await toggleWord(it.label);
  check(await sw.count(), `no switch "${tr(it.label)}" on the card`);
  const was = await sw.evaluate((e) => e.classList.contains("on"));
  const english = await cardEnglish(P());
  const a = await finish(it.tool);
  await openTool(it.tool);
  const sw2 = await toggleWord(it.label);
  await click(P(), sw2);
  await idle();
  const now = await sw2.evaluate((e) => e.classList.contains("on"));
  const s = await st();
  let b = { steps: 0, errors: s.errors };
  if (!s.errors.length) b = await finish(it.tool);
  check(!english, `English on the card: ${english}`);
  check(now !== was, "the switch did not change");
  check(a.steps > 0 && a.valid && !a.errors.length, `as it comes: ${JSON.stringify(a)}`);
  check(b.steps > 0 && b.valid && !b.errors.length, `switched ${now ? "on" : "off"}: ${JSON.stringify(b)}`);
  return `${was ? "wł." : "wył."}: ${said(a)}; ${now ? "wł." : "wył."}: ${said(b)}`;
}

/** The numbers of the card, one at a time: each typed anew (a count one more, 100% half, 0 one, else half as much again), the step finished. */
async function tryNumbers(it) {
  const tool = await openTool(it.tool);
  check(tool !== "select", `the tool did not open (${tool})`);
  const english = await cardEnglish(P());
  const words = P().locator("button.sn-value:visible");
  const n = await words.count();
  const list = [];
  for (let i = 0; i < n; i++) list.push({ title: ((await words.nth(i).getAttribute("title")) ?? "").split(":")[0], text: (await words.nth(i).innerText()).replace(/\s+/g, " ").trim() });
  const a = await finish(it.tool);
  const typed = [];
  for (const [i, f] of list.entries()) {
    const v = Number(/(-?\d+(?:[.,]\d+)?)\s*(mm|°|%|)?\s*$/.exec(f.text)?.[1]?.replace(",", ".") ?? NaN);
    if (!Number.isFinite(v)) continue;
    const pct = /%/.test(f.text) || /%/.test(f.title);
    const isCount = Number.isInteger(v) && !/mm|°/.test(f.text) && !pct;
    const own = SETUP[it.tool]?.numbers ?? {};
    const key = Object.keys(own).find((k) => tr(k) === f.title || k === f.title);
    const nv = key ? own[key] : pct && v >= 100 ? 50 : isCount ? v + 1 : v === 0 ? 1 : +(v * 1.5).toFixed(2);
    await openTool(it.tool);
    const w = P().locator("button.sn-value:visible").nth(i);
    await click(P(), w);
    await sleep(350);
    await P().keyboard.press("Control+a");
    await P().keyboard.type(String(nv), { delay: 15 });
    await P().keyboard.press("Enter");
    await idle();
    await sleep(250);
    const after = (await P().locator("button.sn-value:visible").nth(i).innerText().catch(() => "")).replace(/\s+/g, " ").trim();
    const s1 = await st();
    let b = { steps: 0, errors: s1.errors };
    if (!s1.errors.length) b = await finish(it.tool);
    const want = EXPECTN[it.nr]?.[f.title];
    const plain = (b.errors ?? []).join("; ").replace(/^[\w-]+: /, "");
    if (want && want.test(plain)) typed.push({ name: f.title, from: f.text, to: after, typed: nv, ok: after !== f.text && !!PL[plain], refused: PL[plain] ?? plain, b });
    else typed.push({ name: f.title, from: f.text, to: after, typed: nv, ok: after !== f.text && b.steps > 0 && b.valid && !b.errors.length, b });
  }
  check(!english, `English on the card: ${english}`);
  check(a.valid && !a.errors.length, `as it comes: ${JSON.stringify(a)}`);
  check(typed.length > 0, "no value on the card");
  const bad = typed.filter((x) => !x.ok);
  check(!bad.length, `values that do not take or build: ${bad.map((x) => `${x.name} ${x.typed}: ${x.from === x.to ? "not taken" : x.b.errors?.join("; ") || (x.b.steps <= 0 ? "no step" : "not a sound body")}`).join(" | ")}`);
  const cut = (x) => /(-?\d+(?:[.,]\d+)?\s*(mm|°|%)?)\s*$/.exec(x)?.[1] ?? x;
  return `${typed.map((x) => (x.refused ? `${x.name} ${cut(x.from)} → ${cut(x.to)}: refused, rightly - "${x.refused}"` : `${x.name} ${cut(x.from)} → ${cut(x.to)}: ${said(x.b)}`)).join("; ")} (as it comes ${a.steps > 0 ? said(a) : "no step - nothing to make yet"})`;
}

/** A basic solid's dialog: each plane and each operation, and its sizes half as much again; each must build. */
async function tryDialog(it) {
  const out = [];
  const D0 = ".dialog:visible";
  const setup = async () => {
    const tool = await openTool(it.tool);
    void tool;
    check(await P().locator(D0).count(), "no dialog");
  };
  const selects = async () => P().evaluate(() => [...document.querySelectorAll(".dialog label")].filter((l) => l.getClientRects().length && l.querySelector("select")).map((l) => ({ label: l.querySelector("span")?.textContent.trim() ?? "", options: [...l.querySelector("select").options].map((o) => o.textContent.trim()) })));
  await setup();
  const english = await cardEnglish(P());
  const sel = await selects();
  await toBase();
  for (const s of sel)
    for (let j = 0; j < s.options.length; j++) {
      await setup();
      // (The app's own dropdown: its button, then the row of the list it opens.)
      await click(P(), P().locator(`${D0} label.prim-row`, { hasText: s.label }).locator("button.sg-select").first());
      await sleep(250);
      await click(P(), P().locator(".sg-select-list button.sg-select-row").nth(j));
      await sleep(250);
      const why = await P().locator(".dialog:visible .prim-err").innerText().catch(() => "");
      const picked = (await P().locator(`${D0} label.prim-row`, { hasText: s.label }).locator("button.sg-select").first().innerText().catch(() => "")).trim();
      await click(P(), P().locator(`${D0} button`, { hasText: /^\s*Utwórz\s*$/ }).first());
      await idle();
      const left = await P().locator(".dialog:visible .prim-err").innerText().catch(() => "");
      const m = await made();
      out.push({ o: `${s.label}: ${s.options[j]}`, ok: m.steps > 0 && m.valid && !m.errors.length, said: (left || why).trim(), picked, ...m });
      await toBase();
    }
  // The sizes: every text box half as much again.
  await setup();
  const boxes = P().locator(`${D0} label.prim-row input`);
  const nb = await boxes.count();
  const sizes = [];
  for (let i = 0; i < nb; i++) {
    const b = boxes.nth(i);
    const v = Number((await b.inputValue()).replace(",", "."));
    if (!Number.isFinite(v) || v === 0) continue;
    const nv = Number.isInteger(v) && v < 20 ? v + 1 : +(v * 1.5).toFixed(2);
    await click(P(), b);
    await P().keyboard.press("Control+a");
    await P().keyboard.type(String(nv));
    sizes.push(`${v}→${nv}`);
  }
  await click(P(), P().locator(`${D0} button`, { hasText: /^\s*Utwórz\s*$/ }).first());
  await idle();
  const m = await made();
  out.push({ o: `sizes ${sizes.join(", ")}`, ok: m.steps > 0 && m.valid && !m.errors.length, ...m });
  check(!english, `English in the dialog: ${english}`);
  const bad = out.filter((o) => !o.ok);
  check(!bad.length, `not built: ${bad.map((o) => `${o.o}: ${o.errors?.join("; ") || (o.steps <= 0 ? `no step${o.said ? ` ("${o.said}")` : ""} (the list read "${o.picked}", steps ${o.steps})` : "not a sound body")}`).join(" | ")}`);
  return out.map((o) => `${o.o}: ${o.volume} mm³`).join("; ");
}

/**
 * More › BIM › Drawings: its settings window - each orientation, sheet size and scale, and the four views' box -
 * each taken with OK must open the drawing sheet (not a step: a drawing of the model). The sheet closed after.
 */
async function tryDrawing(it) {
  // (The window comes only for a project's first drawing: each try on a fresh page, with its box.)
  const open1 = async () => {
    await desk();
    await click(P(), P().locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first());
    await sleep(350);
    await click(P(), word(/^\s*BIM/));
    await sleep(350);
    await click(P(), word(/^\s*Rysunki/));
    await sleep(900);
    check(await P().locator(".dialog:visible label.dialog-field").count(), "no window of the drawing's settings");
  };
  /** The drawing's own Properties as the sheet shows them: orientation lit, sheet size, scale; and the views drawn. */
  const sheet = () =>
    P().evaluate(() => {
      const vis = (e) => e && e.getClientRects().length > 0;
      const open = [...document.querySelectorAll("button")].some((b) => vis(b) && /Zakończ rysunek/.test(b.textContent));
      const text = document.body.innerText;
      const size = /Rozmiar arkusza\s*\n\s*([^\n]+)/.exec(text)?.[1]?.trim() ?? "";
      const scale = /Skala widoku\s*\n\s*([^\n]+)/.exec(text)?.[1]?.trim() ?? "";
      const lit = [...document.querySelectorAll("button")].filter((b) => vis(b) && /^(Pionowo|Poziomo)$/.test(b.textContent.trim()) && /on|active|primary/.test(b.className)).map((b) => b.textContent.trim()).join("");
      return { open, size, scale, lit };
    });
  await open1();
  const english = await cardEnglish(P());
  const fields = await P().evaluate(() => [...document.querySelectorAll(".dialog label.dialog-field")].filter((l) => l.getClientRects().length && l.querySelector("select")).map((l) => ({ label: l.querySelector(".field-label").textContent.trim(), n: l.querySelector("select").options.length })));
  const out = [];
  let first = true;
  const tryOne = async (what, set, want) => {
    if (!first) await open1();
    first = false;
    const said = await set();
    await click(P(), P().locator(".dialog:visible .panel-buttons button.primary").first());
    await sleep(2500);
    const s1 = await sheet();
    const right = !want || want(said, s1);
    out.push({ o: `${what}: ${said}`, ok: s1.open && right, s1 });
  };
  for (const f of fields)
    for (let j = 0; j < f.n; j++)
      await tryOne(
        f.label,
        async () => {
          await click(P(), P().locator(".dialog:visible label.dialog-field", { hasText: f.label }).locator("button.sg-select").first());
          await sleep(250);
          const row = P().locator(".sg-select-list button.sg-select-row").nth(j);
          const name = (await row.innerText()).replace(/^✓\s*/, "").trim();
          await click(P(), row);
          await sleep(250);
          return name;
        },
        // (What was picked is what the sheet has: its orientation, its size, its scale.)
        (said, s1) => (/Orientacja/.test(f.label) ? s1.lit === said || !s1.lit : /Rozmiar/.test(f.label) ? s1.size === said : /Skala/.test(f.label) ? (/Największa/.test(said) ? /^Auto/.test(s1.scale) : s1.scale.includes(said)) : true),
      );
  await tryOne("4 widoki", async () => {
    await click(P(), P().locator(".dialog:visible label.dialog-field", { hasText: /4 widoki/ }).locator('input[type="checkbox"]').first());
    return "zaznaczone";
  });
  check(!english, `English in the window: ${english}`);
  const bad = out.filter((o) => !o.ok);
  check(!bad.length, `not as picked: ${bad.map((o) => `${o.o} → ${JSON.stringify(o.s1)}`).join(" | ")}`);
  return `${fields.map((f) => `${f.label} (${f.n})`).join(", ")} and the four views' box: each opens the drawing sheet, the sheet's Properties as picked (${out.length} tries; e.g. ${out.slice(0, 3).map((o) => `${o.o} → ${o.s1.size}, ${o.s1.scale}`).join("; ")})`;
}

// ------------------------------------------------------------------------------------------------ the batch
for (const it of ITEMS)
  await item(it, () => (it.tool === "More › BIM › Drawings" ? tryDrawing(it) : it.kind === "choice" ? tryChoice(it) : it.kind === "toggle" ? tryToggle(it) : it.kind === "numbers" ? tryNumbers(it) : tryDialog(it)));

const failed = t.finish([]);
// (A run of a few items - SG_ONLY - keeps its own file: the whole batch's is not written over.)
writeFileSync(join(SHOTS, ONLY.length ? `options-only-${ONLY.join("-")}-results.json` : `options-${FROM}-results.json`), JSON.stringify({ results, blocked: [...new Set(blocked)] }, null, 1));
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
