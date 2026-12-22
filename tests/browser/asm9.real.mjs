/**
 * Etap 9 (assemblies and motion) as a hand does it, each item on a fresh page with boxes made by Create › Basic solids › Box:
 * 1. Find limits: a slide between two boxes facing each other: it stops where the moved box meets the other;
 * 2. Rigid group: two boxes tapped, Make group: a hinge turning the first carries the second;
 * 3. Save pose…, typed away, the pose's chip › Go to this pose: back to what was saved;
 * 4. Contact set…: two boxes tapped: only they are checked;
 * 5. Drop loose parts: a box over another falls onto it (a Move step, the gap closed);
 * 6. More › Inspect › Physical Properties › Give mass…: 2.5 typed: the body's mass is 2.5 kg.
 * The project is read from the page (read only); taps and typing are real. Nothing leaves the machine.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/asm9.real.mjs
 */
import { join } from "node:path";
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";

const t = suite("asm9");
let D = null;
const blocked = [];
async function desk(o = {}) {
  if (D) await D.browser.close();
  D = await open({ url: "about:blank", init: () => { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } });
  await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => (blocked.push(r.request().url()), r.abort()));
  await D.page.goto((await import("./lib.mjs")).URL, { waitUntil: "load" });
  await D.page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
  await start(D.page);
  t.use(D.page);
  if (o.box !== false) await box();
}
const P = () => D.page;
const idle = () => P().evaluate(() => window.sg.idle(30000)).catch(() => false);
const st = () => P().evaluate(() => { const s = window.sg.state(); return { tool: s.tool, steps: s.steps, errors: s.errors, bodies: s.bodies.length }; });
const word = (re) => P().locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
/** A box from Create › Basic solids › Box (its sizes and where it stands typed in its window), the view fitted. */
async function box(o = {}) {
  await click(P(), word(/^\s*Utwórz/));
  await sleep(300);
  await click(P(), word(/^\s*Bryły podstawowe/));
  await sleep(300);
  await click(P(), word(/^\s*Prostopadłościan/));
  await sleep(500);
  for (const [label, v] of Object.entries(o)) {
    const f = P().locator(".dialog:visible label.prim-row", { hasText: label }).locator("input.prim-num").first();
    await click(P(), f);
    await P().keyboard.press("Control+a");
    await P().keyboard.type(String(v));
  }
  await click(P(), P().locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await idle();
  await click(P(), P().locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(700);
}
/** A tool under More, by its words (More › BIM › Materials). */
async function more(...path) {
  await click(P(), P().locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first());
  await sleep(300);
  for (const p of path) {
    await click(P(), word(new RegExp(`^\\s*${p.replace(/[()/]/g, "\\$&")}`)));
    await sleep(400);
  }
  await sleep(500);
}
/** A point of the model on the screen. */
const w2s = (x, y, z) =>
  P().evaluate(([x, y, z]) => {
    const cm = window.sg.app.view.cam;
    const cam = cm.ortho ? cm.orthoCam : cm.persp;
    cam.updateMatrixWorld();
    const p = cam.position.clone().set(x, y, z).project(cam);
    const r = document.querySelector("canvas#view").getBoundingClientRect();
    return [r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height];
  }, [x, y, z]);
async function tap3(x, y, z) {
  const [sx, sy] = await w2s(x, y, z);
  await clickAt(P(), sx, sy);
  await sleep(600);
}
/** A word of the bottom line (its capitals are the style's: matched in any case). */
const sw = (re) => P().locator("button.sn-word:visible", { hasText: re }).first();
const words = () => P().evaluate(() => [...document.querySelectorAll("button.sn-word, button.sn-verb")].filter((b) => b.getClientRects().length).map((b) => b.innerText.replace(/\s+/g, " ").trim()).join(" / "));
/** A value of the bottom line typed: its word pressed, the number typed over it, Enter. */
async function typeValue(re, v) {
  await click(P(), sw(re));
  await sleep(300);
  await P().keyboard.press("Control+a");
  await P().keyboard.type(String(v));
  await P().keyboard.press("Enter");
  await sleep(700);
}
/** A choice of the bottom line: its word pressed, the option picked in its list. */
async function choose(re, option) {
  await click(P(), sw(re));
  await sleep(400);
  await click(P(), P().locator(".sn-sheet button:visible, .sn-choice:visible", { hasText: new RegExp(`^\\s*${option}\\s*$`) }).first());
  await sleep(700);
}
const doc = () => P().evaluate(() => JSON.parse(JSON.stringify({ joints: window.sg.app.store.doc.joints ?? [], pose: window.sg.app.store.doc.pose ?? {}, groups: window.sg.app.store.doc.rigidGroups ?? [], poses: window.sg.app.store.doc.poses ?? [], contactSet: window.sg.app.store.doc.contactSet ?? [], massOverride: window.sg.app.store.doc.massOverride ?? {}, features: window.sg.app.store.doc.features })));
const bodyIds = () => P().evaluate(() => window.sg.app.view.bodyList.map((b) => b.id));
const shownPoses = () => P().evaluate(() => Object.fromEntries([...(window.sg.app.view.poses ?? new Map())].map(([k, m]) => [k, [...m]])));
const toast = () => P().evaluate(() => document.querySelector("#toast")?.innerText ?? "");
/** A one-field dialog: the value typed over what its field holds (it has the focus), Enter. */
async function dialog(value) {
  await sleep(300);
  await P().keyboard.press("Control+a");
  await P().keyboard.type(String(value));
  await P().keyboard.press("Enter");
  await sleep(700);
}
async function assemblies() {
  await more("BIM", "Złożenia");
  await sleep(500);
}
async function addJoint(a, b) {
  await click(P(), word(/Dodaj złącze/));
  await sleep(600);
  await tap3(...a);
  await tap3(...b);
  await sleep(500);
}
const back = async () => {
  await click(P(), P().locator("button.sn-end-btn:visible[title='Gotowe']").first());
  await sleep(700);
};

async function item(nr, name, fn) {
  await t.step(`${nr}`, name, async () => {
    await desk();
    const errs0 = D.errors.length;
    try {
      const note = (await fn()) ?? "";
      const errs = D.errors.slice(errs0).filter((e) => !/net::ERR_FAILED/.test(e));
      check(!errs.length, `page errors: ${errs.join("; ").slice(0, 300)}`);
      return note;
    } catch (e) {
      await P().screenshot({ path: join(SHOTS, `asm9-fail-${nr}.png`) }).catch(() => {});
      throw e;
    }
  });
}

await item(1, "Find limits: a slide between two facing boxes stops at the other box", async () => {
  // Box 1 from -10 to 10 in x, box 2 from 20 to 40: their facing sides 10 mm apart.
  await box({ "Środek: w poprzek": 30 });
  await assemblies();
  await addJoint([10, 3, 12], [20, 3, 12]);
  await choose(/Rodzaj/i, "Suwak");
  await click(P(), word(/^\s*Znajdź granice\s*$/));
  await sleep(1500);
  const j = (await doc()).joints[0];
  const lim = [j.min, j.max];
  // The moved box goes 10 mm towards the other (less a hair: touching is not in), and is free the other way.
  const towards = [j.min, j.max].filter((v) => v !== undefined && v !== null);
  check(towards.length === 1 && Math.abs(Math.abs(towards[0]) - 10) < 0.6, `limits ${JSON.stringify(lim)}; ${await toast()}`);
  return `limits ${JSON.stringify(lim)}; „${await toast()}”`;
});

await item(2, "Rigid group: a hinge turning box 2 carries box 3 grouped with it", async () => {
  await box({ "Środek: w poprzek": 30 });
  await box({ "Środek: w poprzek": 60 });
  const ids = await bodyIds();
  await assemblies();
  await click(P(), word(/Grupa sztywna/));
  await sleep(500);
  await tap3(30, 3, 20);
  await tap3(60, 3, 20);
  await click(P(), word(/Utwórz grupę/));
  await sleep(700);
  const g = (await doc()).groups;
  check(g.length === 1 && g[0].bodies.length === 2, `groups ${JSON.stringify(g)}`);
  await addJoint([3, 4, 20], [33, 4, 20]);
  await choose(/Rodzaj/i, "Zawias");
  await typeValue(/Kąt/i, 90);
  const p = await shownPoses();
  const moved = ids.filter((id) => p[id]);
  check(p[ids[1]] && p[ids[2]] && JSON.stringify(p[ids[1]]) === JSON.stringify(p[ids[2]]), `moved: ${moved.join(", ")} of ${ids.join(", ")}`);
  return `group of ${g[0].bodies.length}; Kąt 90: moved ${moved.length} bodies, box 3 the same way as box 2`;
});

await item(3, "Save pose, typed away, Go to this pose: back where it was saved", async () => {
  await box({ "Środek: w poprzek": 30 });
  await assemblies();
  await addJoint([3, 4, 20], [33, 4, 20]);
  await typeValue(/Odległość/i, 10);
  const j = (await doc()).joints[0];
  await back();
  await click(P(), word(/Zapisz pozę/));
  await sleep(500);
  await dialog("Otwarta");
  const poses = (await doc()).poses;
  check(poses.length === 1 && poses[0].name === "Otwarta" && poses[0].values[j.id] === 10, `poses ${JSON.stringify(poses)}`);
  await click(P(), word(/^\s*Początek\s*$/));
  await sleep(600);
  const v0 = (await doc()).pose.values?.[j.id] ?? 0;
  await click(P(), word(/^\s*Otwarta\s*$/));
  await sleep(500);
  await click(P(), P().locator(".dialog:visible button", { hasText: /Przejdź do tej pozy/ }).first());
  await sleep(700);
  const v1 = (await doc()).pose.values?.[j.id];
  check(v0 === 0 && v1 === 10, `home → ${v0}, the pose → ${v1}`);
  return `pose „Otwarta” saved at 10 mm; home ${v0}; gone back to ${v1}`;
});

await item(4, "Contact set: two boxes tapped of three", async () => {
  await box({ "Środek: w poprzek": 30 });
  await box({ "Środek: w poprzek": 60 });
  const ids = await bodyIds();
  await assemblies();
  await addJoint([3, 4, 20], [33, 4, 20]);
  await back();
  await click(P(), word(/Zestaw kontaktów/));
  await sleep(500);
  await tap3(3, 4, 20);
  await tap3(60, 4, 20);
  const set = (await doc()).contactSet;
  check(set.length === 2 && set.includes(ids[0]) && set.includes(ids[2]), `contact set ${JSON.stringify(set)}`);
  await back();
  const w = await words();
  check(/Zestaw kontaktów \(2\)/.test(w), `the list: ${w}`);
  return `contact set: ${set.length} parts; the card says „Zestaw kontaktów (2)”`;
});

await item(5, "Drop loose parts: a box 10 mm over another falls onto it", async () => {
  await box({ "Odsunięcie od płaszczyzny": 30 });
  const ids = await bodyIds();
  const n0 = (await doc()).features.length;
  await assemblies();
  await click(P(), word(/Upuść luźne części/));
  await idle();
  await sleep(1000);
  const f = (await doc()).features.slice(n0);
  const dz = f[0]?.op?.translate?.[2];
  check(f.length === 1 && f[0].type === "transform" && f[0].bodies[0] === ids[1] && dz < -9.5 && dz > -10.01, `steps ${JSON.stringify(f).slice(0, 300)}`);
  return `one Move step: the upper box down ${dz} mm; „${await toast()}”`;
});

await item(6, "Physical Properties › Give mass…: 2.5 kg", async () => {
  const ids = await bodyIds();
  await more("Sprawdź", "Właściwości fizyczne");
  await sleep(1500);
  await click(P(), P().locator(".inspect-win button", { hasText: /Podaj masę/ }).first());
  await sleep(500);
  await dialog("2,5");
  await sleep(1500);
  const m = (await doc()).massOverride;
  const text = await P().evaluate(() => document.querySelector(".inspect-win")?.innerText ?? "");
  check(m[ids[0]] === 2.5 && /Masa\s*2[.,]5\s*kg/.test(text), `mass ${JSON.stringify(m)}; the window: ${text.replace(/\s+/g, " ").slice(0, 200)}`);
  return `massOverride ${JSON.stringify(m)}; the window: Masa 2,5 kg (podana)`;
});

const failed = t.finish([]);
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
