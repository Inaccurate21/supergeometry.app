/**
 * Etap 23 (the rest of DO-ZROBIENIA), as a hand does it, each item on a fresh page with a box made by Create › Basic
 * solids › Box:
 * 1. Clone: the clone's distance from the original typed in its window (Y 40): it stands there, and still gets a cut
 *    made to the original.
 * 2. A component edited in place: the rest of the model drawn faint round it (seen, not picked); finished: shown
 *    as before.
 * 3. Assemblies lists the components: a tap makes one rigid, another flexible again.
 * 4. Bend only a stretch: a bar 80 long bent 90° from 40 mm on - its first half stays flat, the rest goes round; the
 *    result an exact solid (flat faces, true cylinders), not a mesh.
 * 5. A component saved as a linked project: its box here replaced by the project's (same place and size), in a folder
 *    linked to it; ⟳ (update from its project) keeps it so.
 * 6. Bend at a picked edge: the bar's long top edge tapped, Along: At the picked edge - it curls across its width,
 *    its length kept.
 * The project is read from the page (read only); taps and typing are real. Nothing leaves the machine.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/rest23.real.mjs   (SG_ONLY=1)
 */
import { open, start, suite, click, clickAt, sleep, check } from "./lib.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("rest23");
let D = null;
const blocked = [];
async function desk(o = {}) {
  if (D) await D.browser.close();
  D = await open({ url: "about:blank", init: () => { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } });
  await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => (blocked.push(r.request().url()), r.abort()));
  // (The app's own look for a newer version on GitHub: answered here with nothing new, so nothing leaves.)
  await D.context.route(/raw\.githubusercontent\.com\/.*latest\.json/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await D.page.goto((await import("./lib.mjs")).URL, { waitUntil: "load" });
  await D.page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
  await start(D.page);
  t.use(D.page);
  if (o.box !== false) await box();
}
const P = () => D.page;
const idle = () => P().evaluate(() => window.sg.idle(30000)).catch(() => false);
const word = (re) => P().locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A box from Create › Basic solids › Box (its sizes, where it stands and its operation typed or picked), the view fitted. */
async function box(o = {}) {
  await click(P(), word(/^\s*Utwórz/));
  await sleep(300);
  await click(P(), word(/^\s*Bryły podstawowe/));
  await sleep(300);
  await click(P(), word(/^\s*Prostopadłościan/));
  await sleep(500);
  for (const [label, v] of Object.entries(o)) {
    const row = P().locator(".dialog:visible label.prim-row", { hasText: label });
    if (typeof v === "string" && !/^[\d.,-]+$/.test(v)) {
      await click(P(), row.locator("button.sg-select").first());
      await sleep(300);
      await click(P(), P().locator(".sg-select-list button:visible", { hasText: new RegExp(esc(v)) }).first());
      await sleep(300);
      continue;
    }
    const f = row.locator("input.prim-num").first();
    await click(P(), f);
    await P().keyboard.press("Control+a");
    await P().keyboard.type(String(v));
  }
  await click(P(), P().locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await idle();
  await click(P(), P().locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(700);
}
/** Create › a tool of its list (by its Polish name). */
async function create(name) {
  await click(P(), word(/^\s*Utwórz/));
  await sleep(300);
  await click(P(), word(new RegExp(`^\\s*${esc(name)}`)));
  await sleep(600);
}
async function more(...path) {
  await click(P(), P().locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first());
  await sleep(300);
  for (const p of path) {
    await click(P(), word(new RegExp(`^\\s*${esc(p)}`)));
    await sleep(400);
  }
  await sleep(500);
}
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
const sw = (re) => P().locator("button.sn-word:visible", { hasText: re }).first();
async function choose(re, option) {
  await click(P(), sw(re));
  await sleep(400);
  await click(P(), P().locator(".sn-sheet button:visible, .sn-choice:visible", { hasText: new RegExp(`^\\s*${option}\\s*$`) }).first());
  await sleep(700);
}
async function typeValue(re, v) {
  await click(P(), sw(re));
  await sleep(300);
  await P().keyboard.press("Control+a");
  await P().keyboard.type(String(v));
  await P().keyboard.press("Enter");
  await sleep(700);
}
const words = () => P().evaluate(() => [...document.querySelectorAll("button.sn-word, button.sn-verb")].filter((b) => b.getClientRects().length).map((b) => b.innerText.replace(/\s+/g, " ").trim()).join(" / "));
const doc = () => P().evaluate(() => JSON.parse(JSON.stringify({ joints: window.sg.app.store.doc.joints ?? [], pose: window.sg.app.store.doc.pose ?? {}, features: window.sg.app.store.doc.features, folders: window.sg.app.store.doc.folders ?? [], infills: window.sg.app.store.doc.infills ?? {} })));
const bodyIds = () => P().evaluate(() => window.sg.app.view.bodyList.map((b) => b.id));
/** A body's box, read off its mesh as shown. */
const boundsOf = (id) =>
  P().evaluate((id) => {
    const b = window.sg.app.view.body(id);
    if (!b) return null;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < b.positions.length; i += 3) for (let k = 0; k < 3; k++) ((lo[k] = Math.min(lo[k], b.positions[i + k])), (hi[k] = Math.max(hi[k], b.positions[i + k])));
    return { lo, hi };
  }, id);
const shownPoses = () => P().evaluate(() => Object.fromEntries([...(window.sg.app.view.poses ?? new Map())].map(([k, m]) => [k, [...m]])));
const toast = () => P().evaluate(() => document.querySelector("#toast")?.innerText ?? "");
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
const r2 = (v) => Math.round(v * 100) / 100;
const bstr = (b) => (b ? `[${b.lo.map(r2)}]–[${b.hi.map(r2)}]` : "none");
/** English words in what shows (the panel, a dialog, the message, a menu, the Browser's rows). */
const EN = /(?<!\p{L})(the|and|with|from|of|its|it|is|or|clone|bend|align|towards|along|rigid|flexible|edit|place|project|chart|speed|bounce|fall|rods|diagonals|time|faces?|body)(?!\p{L})/iu;
async function english(sel = "#panel, .dialog, #toast, #ctx-menu, .motion-chart-win, button.sn-word, .sg-select-list") {
  const text = await P().evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length).map((e) => `${e.innerText} ${e.title ?? ""}`).join(" | ").replace(/\s+/g, " "), sel);
  const s = text.replace(/\bmm\/s\b|\bmm\b|\bX\b|\bY\b|\bZ\b|\d+([.,]\d+)?/g, " ");
  const m = EN.exec(s);
  return m ? `"${m[0]}" in …${s.slice(Math.max(0, m.index - 60), m.index + 40)}…` : "";
}

async function item(n, name, fn) {
  if (ONLY.length && !ONLY.includes(n)) return;
  await desk();
  await t.step(n, name, fn);
}

await item(1, "Clone: its distance typed in its window (X 0, Y 40) - it stands there and still gets the original's cut", async () => {
  const [a] = await bodyIds();
  await create("Klon");
  await tap3(0, 0, 20);
  await idle();
  await sleep(800);
  const w = await words();
  check(/Jak daleko od oryginału/.test(await P().evaluate(() => document.querySelector("#panel")?.innerText ?? "")) || /X/.test(w), `no window: ${w}`);
  for (const [re, v] of [[/^\s*X/, 0], [/^\s*Y/, 40]]) {
    await click(P(), word(re));
    await sleep(300);
    await P().keyboard.press("Control+a");
    await P().keyboard.type(String(v));
    await P().keyboard.press("Enter");
    await sleep(700);
  }
  await idle();
  const en = await english();
  await P().keyboard.press("Escape");
  await sleep(500);
  const c = (await bodyIds()).find((id) => id !== a);
  const bc = await boundsOf(c);
  check(bc && Math.abs(bc.lo[0] + 10) < 0.01 && Math.abs(bc.lo[1] - 30) < 0.01, `the clone at ${bstr(bc)} (words: ${w})`);
  await box({ "Odsunięcie od płaszczyzny": 15, Operacja: "Wytnij" });
  await sleep(800);
  const bc2 = await boundsOf(c);
  check(bc2 && Math.abs(bc2.hi[2] - 15) < 0.01 && Math.abs(bc2.lo[1] - 30) < 0.01, `the clone after the cut ${bstr(bc2)}`);
  check(!en, `English: ${en}`);
  return `clone at ${bstr(bc)}, after the cut ${bstr(bc2)}`;
});

await item(2, "Edit in place: the other box faint round the component, not picked; finished: back as it was", async () => {
  const [a] = await bodyIds();
  await box({ "Środek: w poprzek": 40 });
  const other = (await bodyIds()).find((x) => x !== a);
  const name = (await P().evaluate((id) => window.sg.app.result?.bodies.find((b) => b.id === id)?.name ?? "", a)).replace(/^Body/, "Bryła");
  let row = P().locator(".items-name:visible", { hasText: new RegExp(`^\\s*${esc(name)}\\s*$`) }).first();
  if (!(await row.count())) {
    await click(P(), P().locator("button:visible", { hasText: /^\s*Przeglądarka\s*$/ }).first()).catch(() => {});
    await sleep(600);
    row = P().locator(".items-name:visible", { hasText: new RegExp(`^\\s*${esc(name)}\\s*$`) }).first();
  }
  check(await row.count(), `no Browser row for ${name}`);
  await click(P(), row, { button: "right" });
  await sleep(500);
  await click(P(), P().locator("#ctx-menu button:visible, .menu-row:visible", { hasText: /Utwórz komponent/ }).first());
  await sleep(700);
  if (await P().locator(".dialog:visible").count()) await P().keyboard.press("Enter");
  await sleep(700);
  const menuOf = async () => {
    await click(P(), P().locator("button.component-more:visible").first());
    await sleep(500);
  };
  await menuOf();
  await click(P(), P().locator("#ctx-menu button:visible, .menu-row:visible", { hasText: /Edytuj w miejscu/ }).first());
  await sleep(800);
  const seen = await P().evaluate(() => ({ faded: [...window.sg.app.view.fadedIds], drawn: window.sg.app.view.fadedGroup.children.length, hidden: [...window.sg.app.view.hiddenIds] }));
  check(seen.faded.includes(other) && seen.drawn === 1 && seen.hidden.includes(other), `faded ${JSON.stringify(seen)}`);
  // A tap on the faint box picks nothing.
  await tap3(40, 0, 20);
  const sel = await P().evaluate(() => window.sg.app.selection.length);
  check(sel === 0, `the faint box was picked (${sel})`);
  await P().keyboard.press("Escape");
  await sleep(300);
  await menuOf();
  await click(P(), P().locator("#ctx-menu button:visible, .menu-row:visible", { hasText: /Zakończ edycję w miejscu/ }).first());
  await sleep(700);
  const after = await P().evaluate(() => ({ drawn: window.sg.app.view.fadedGroup.children.length, hidden: [...window.sg.app.view.hiddenIds] }));
  check(after.drawn === 0 && !after.hidden.includes(other), `after: ${JSON.stringify(after)}`);
  return `while editing: ${seen.drawn} body faint, a tap on it picks nothing; finished: shown again`;
});

await item(3, "Assemblies › Components: a tap makes the component rigid, another flexible again", async () => {
  const [a] = await bodyIds();
  const name = (await P().evaluate((id) => window.sg.app.result?.bodies.find((b) => b.id === id)?.name ?? "", a)).replace(/^Body/, "Bryła");
  let row = P().locator(".items-name:visible", { hasText: new RegExp(`^\\s*${esc(name)}\\s*$`) }).first();
  if (!(await row.count())) {
    await click(P(), P().locator("button:visible", { hasText: /^\s*Przeglądarka\s*$/ }).first()).catch(() => {});
    await sleep(600);
    row = P().locator(".items-name:visible", { hasText: new RegExp(`^\\s*${esc(name)}\\s*$`) }).first();
  }
  await click(P(), row, { button: "right" });
  await sleep(500);
  await click(P(), P().locator("#ctx-menu button:visible, .menu-row:visible", { hasText: /Utwórz komponent/ }).first());
  await sleep(700);
  if (await P().locator(".dialog:visible").count()) await P().keyboard.press("Enter");
  await sleep(700);
  await assemblies();
  const chip = () => P().locator("button:visible", { hasText: /·\s*(sztywny|elastyczny)/ }).first();
  check(await chip().count(), `no component chip: ${await words()}`);
  const t0 = (await chip().innerText()).trim();
  await click(P(), chip());
  await sleep(600);
  const r1 = (await doc()).folders.find((f) => f.component)?.rigid === true;
  const t1 = (await chip().innerText()).trim();
  await click(P(), chip());
  await sleep(600);
  const r2 = (await doc()).folders.find((f) => f.component)?.rigid;
  const en = await english();
  check(/elastyczny/.test(t0) && r1 && /sztywny/.test(t1) && !r2, `chips „${t0}” → „${t1}”, rigid ${r1} → ${r2}`);
  check(!en, `English: ${en}`);
  return `„${t0}” → „${t1}” → flexible again`;
});

await item(4, "Bend from 40 mm: the bar's first half flat, the rest round 90°", async () => {
  const [a] = await bodyIds();
  await box({ "Środek: wzdłuż": 40, "Szerokość": 80, "Wysokość": 4 });
  await sleep(300);
  const ids0 = await bodyIds();
  const bar = ids0.find((x) => x !== a);
  const b0 = await boundsOf(bar);
  await create("Wygięcie");
  await tap3((b0.lo[0] + b0.hi[0]) / 2, (b0.lo[1] + b0.hi[1]) / 2, b0.hi[2]);
  await sleep(400);
  check(await P().locator(".dialog:visible").count(), "no Bend window");
  const from = P().locator(".dialog-field:visible", { hasText: /Gięte od/ }).locator(".text-field").first();
  await from.waitFor({ timeout: 5000 }).catch(() => {});
  check(await from.count(), `no "Gięte od" field: ${await P().locator(".dialog:visible").first().innerText()}`);
  await click(P(), from);
  await P().keyboard.type("40");
  const en = await english();
  await P().keyboard.press("Enter");
  for (let i = 0; i < 60 && (await bodyIds()).includes(bar); i++) await sleep(1000);
  await sleep(800);
  const ids = await bodyIds();
  const bent = ids.find((x) => !ids0.includes(x));
  const bb = bent && (await boundsOf(bent));
  check(bb, `nothing bent: ${ids}; „${await toast()}”`);
  // 40 flat, then 40 round a quarter: radius 40 / (π/2) ≈ 25.5 - it reaches about 40 + 25.5 along X and 25.5 up.
  const len = bb.hi[0] - bb.lo[0];
  const h = bb.hi[2] - bb.lo[2];
  check(Math.abs(bb.lo[0] - b0.lo[0]) < 0.05 && len > 60 && len < 72 && h > 22 && h < 32, `bent ${bstr(bb)} (was ${bstr(b0)})`);
  // (Etap 23: Result "Exact solid" as it comes - a solid of true faces, not a mesh: the step is a "brep" import,
  // the body has round faces.)
  const last = (await doc()).features.filter((f) => f.type === "import").pop();
  const round = await P().evaluate((id) => window.sg.app.view.body(id)?.faces.filter((f) => f.surface === "cylinder" || f.type === "CYLINDER" || f.kind === "cylinder").length ?? -1, bent);
  const said = (await toast()).trim();
  check(last?.format === "brep" && /bryłę dokładną \(.*walce: 2/.test(said), `step ${last?.format}; round faces ${round}; „${said}”`);
  check(!en, `English: ${en}`);
  return `${bstr(b0)} bent from 40 mm: ${bstr(bb)}, a ${last?.format} step; „${said}”`;
});

await item(5, "Component › Save as a linked project: the box replaced by the linked project's, same size; ⟳ updates", async () => {
  const [a] = await bodyIds();
  const b0 = await boundsOf(a);
  const name = (await P().evaluate((id) => window.sg.app.result?.bodies.find((b) => b.id === id)?.name ?? "", a)).replace(/^Body/, "Bryła");
  let row = P().locator(".items-name:visible", { hasText: new RegExp(`^\\s*${esc(name)}\\s*$`) }).first();
  if (!(await row.count())) {
    await click(P(), P().locator("button:visible", { hasText: /^\s*Przeglądarka\s*$/ }).first()).catch(() => {});
    await sleep(600);
    row = P().locator(".items-name:visible", { hasText: new RegExp(`^\\s*${esc(name)}\\s*$`) }).first();
  }
  await click(P(), row, { button: "right" });
  await sleep(500);
  await click(P(), P().locator("#ctx-menu button:visible, .menu-row:visible", { hasText: /Utwórz komponent/ }).first());
  await sleep(700);
  if (await P().locator(".dialog:visible").count()) await P().keyboard.press("Enter");
  await sleep(700);
  await click(P(), P().locator("button.component-more:visible").first());
  await sleep(500);
  const en = await english();
  await click(P(), P().locator("#ctx-menu button:visible, .menu-row:visible", { hasText: /Zapisz jako projekt połączony/ }).first());
  for (let i = 0; i < 30 && (await bodyIds()).includes(a); i++) await sleep(500);
  await sleep(800);
  const d = await doc();
  const linked = d.folders.find((f) => f.link);
  const ids = await bodyIds();
  check(linked && !ids.includes(a) && ids.length >= 1, `folders ${JSON.stringify(d.folders)}; bodies ${ids}; „${await toast()}”`);
  const nb = ids.find((x) => x !== a);
  const b1 = await boundsOf(nb);
  const same = b0.lo.every((v, k) => Math.abs(v - b1.lo[k]) < 0.01) && b0.hi.every((v, k) => Math.abs(v - b1.hi[k]) < 0.01);
  check(same, `the linked box ${bstr(b1)} vs the box ${bstr(b0)}`);
  check(d.features.some((f) => f.type === "delete" && f.bodies?.includes(a)), "no Delete step for the box");
  // ⟳ by its folder (Update from its project): still the one box, where it was.
  await click(P(), P().locator("button.link-btn:visible").first());
  await sleep(1500);
  const ids2 = await bodyIds();
  const b2 = ids2.length && (await boundsOf(ids2.find((x) => x !== a)));
  check(b2 && b0.hi.every((v, k) => Math.abs(v - b2.hi[k]) < 0.01), `after the update: ${ids2} ${bstr(b2)}; „${await toast()}”`);
  check(!en, `English: ${en}`);
  return `the box ${bstr(b0)} now the linked project's ${bstr(b1)}; updated: ${bstr(b2)}`;
});

await item(6, "Bend › tap a long top edge › Along: At the picked edge: the bar curls across its width", async () => {
  const [a] = await bodyIds();
  await box({ "Środek: wzdłuż": 40, "Szerokość": 80, "Wysokość": 4 });
  await sleep(300);
  const ids0 = await bodyIds();
  const bar = ids0.find((x) => x !== a);
  const b0 = await boundsOf(bar);
  await create("Wygięcie");
  // Its long top edge on the +Y side, a third of the way along.
  await tap3(b0.lo[0] + (b0.hi[0] - b0.lo[0]) / 3, b0.hi[1], b0.hi[2]);
  await sleep(500);
  check(await P().locator(".dialog:visible").count(), `no Bend window; „${await toast()}”`);
  const txt = await P().locator(".dialog:visible").first().innerText();
  check(/Przy zaznaczonej krawędzi/.test(txt), `no "Przy zaznaczonej krawędzi" in the window: ${txt.replace(/\s+/g, " ")}`);
  const en = await english();
  await P().keyboard.press("Enter");
  for (let i = 0; i < 60 && (await bodyIds()).includes(bar); i++) await sleep(1000);
  await sleep(800);
  const ids = await bodyIds();
  const bent = ids.find((x) => !ids0.includes(x));
  const bb = bent && (await boundsOf(bent));
  check(bb, `nothing bent: ${ids}; „${await toast()}”`);
  const w = b0.hi[1] - b0.lo[1];
  const R = w / (Math.PI / 2);
  // Its length along X as it was; across: a quarter round R - about R wide and R + its thickness high.
  const lx = bb.hi[0] - bb.lo[0];
  const ly = bb.hi[1] - bb.lo[1];
  const lz = bb.hi[2] - bb.lo[2];
  check(Math.abs(lx - (b0.hi[0] - b0.lo[0])) < 0.05 && Math.abs(ly - R) < R * 0.2 && lz > R * 0.8 && lz < R + 6, `bent ${bstr(bb)} (was ${bstr(b0)}, R ${R.toFixed(2)})`);
  check(!en, `English: ${en}`);
  return `${bstr(b0)} bent at its long edge: ${bstr(bb)} (a quarter round R ${R.toFixed(2)}); „${(await toast()).trim()}”`;
});

const failed = t.finish([...(D?.errors ?? [])]);
if (blocked.length) console.log("blocked:", blocked);
await D?.browser.close();
process.exit(failed || blocked.length ? 1 : 0);
