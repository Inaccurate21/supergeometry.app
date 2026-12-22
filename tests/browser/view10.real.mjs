/**
 * Etap 10 (view and work) as a hand does it, each item on a fresh page with a box from Create › Basic solids:
 * 1. Display modes › Shadows in corners: the picture changes (shadows where faces meet), no page errors;
 * 2. More › Inspect › Step Times: the window lists the box's steps and their times;
 * 3. App settings › Project › Save settings as a profile…: kept; the profile tapped › Load profile: the app starts
 *    again, the profile still there;
 * 4. Autosave every minute, the box made: File › Recover an earlier copy… lists it; the copy picked opens in a new tab.
 * The app is read from the page (read only); taps and typing are real. Nothing leaves the machine.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/view10.real.mjs
 */
import { join } from "node:path";
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";

const t = suite("view10");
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


const topBtn = (name) => P().locator("button.text-btn:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first();
async function settingsOn(tab) {
  if (!(await P().locator(".app-settings:visible").count())) {
    await click(P(), topBtn("Więcej"));
    await sleep(350);
    await click(P(), P().locator(".menu button:visible", { hasText: /^\s*Ustawienia aplikacji/ }).first());
    await sleep(500);
  }
  await click(P(), P().locator(".app-settings .aps-tab:visible", { hasText: new RegExp(`^\\s*${tab}\\s*$`) }).first());
  await sleep(300);
}
const closeSettings = async () => {
  const x = P().locator(".app-settings .library-close:visible").first();
  if (await x.count()) await click(P(), x).catch(() => {});
  await sleep(250);
};
const row = (label) => P().locator(".app-settings .aps-body .pop-row:visible", { hasText: new RegExp(`^\\s*${label}`) }).first();
const askButton = (re) => P().locator(".dialog-back button:visible, .dialog button:visible", { hasText: re }).first();
const shotOfView = () => P().locator("canvas#view").screenshot();

await item(1, "Shadows in corners: the picture changes, no page errors", async () => {
  await box({ "Środek: w poprzek": 15, "Wysokość": 10 });
  await sleep(800);
  const before = await shotOfView();
  await click(P(), P().locator("button.right-btn:visible", { hasText: /Cieniowanie/ }).first());
  await sleep(500);
  await click(P(), P().locator("button:visible, label:visible, .pop-row:visible", { hasText: /^\s*Cienie w narożnikach/ }).first());
  await sleep(1500);
  const on = await P().evaluate(() => JSON.parse(localStorage.getItem("supergeometry.settings.v1") ?? "{}").ambientOcclusion);
  await P().keyboard.press("Escape");
  await sleep(800);
  const after = await shotOfView();
  await P().screenshot({ path: join(SHOTS, "view10-ao.png") });
  check(on === true && !before.equals(after), `setting kept ${on}; picture changed ${!before.equals(after)}`);
  return `the setting on (${on}), the picture changed (${before.length} → ${after.length} bytes of PNG)`;
});

await item(2, "Step Times: the box's steps listed with their times", async () => {
  await more("Sprawdź", "Czas kroków");
  await sleep(800);
  const text = await P().evaluate(() => document.querySelector(".inspect-win")?.innerText ?? "");
  check(/Czas kroków/.test(text) && /Wszystkie kroki\s*[\d.,]+\s*(ms|s)/.test(text) && /\d+\s*%/.test(text), `the window: ${text.replace(/\s+/g, " ").slice(0, 300)}`);
  return text.replace(/\s+/g, " ").slice(0, 160);
});

await item(3, "Settings profile: saved, loaded (the app starts again), still there", async () => {
  await settingsOn("Projekt");
  await click(P(), row("Zapisz ustawienia jako profil"));
  await dialog("Pióro");
  const kept = await P().evaluate(() => Object.keys(JSON.parse(localStorage.getItem("sg.settingsProfiles") ?? "{}")));
  check(JSON.stringify(kept) === JSON.stringify(["Pióro"]), `profiles ${JSON.stringify(kept)}`);
  await click(P(), row("Pióro"));
  await sleep(500);
  const reloaded = P().waitForEvent("load", { timeout: 20000 });
  await click(P(), askButton(/Wczytaj profil/));
  await reloaded;
  await P().waitForFunction(() => !!window.sg?.app, null, { timeout: 30000 });
  await sleep(1500);
  const still = await P().evaluate(() => Object.keys(JSON.parse(localStorage.getItem("sg.settingsProfiles") ?? "{}")));
  check(JSON.stringify(still) === JSON.stringify(["Pióro"]), `after loading: ${JSON.stringify(still)}`);
  return `profile „Pióro” saved; loaded: the app started again, the profile kept`;
});

await item(4, "Recover an earlier copy: the autosaved copy listed, opened in a new tab", async () => {
  await settingsOn("Projekt");
  await click(P(), row("Co minutę"));
  await closeSettings();
  await box({ "Środek: w poprzek": 30 });
  // The autosave looks every 15 s.
  let n = 0;
  for (let i = 0; i < 12 && !n; i++) {
    await sleep(5000);
    n = await P().evaluate(
      () =>
        new Promise((resolve) => {
          const req = indexedDB.open("supergeometry");
          req.onsuccess = () => {
            try {
              const st = req.result.transaction("kv").objectStore("kv");
              const keys = st.getAllKeys();
              keys.onsuccess = () => resolve(keys.result.filter((k) => /^recover:.+:/.test(String(k))).length);
              keys.onerror = () => resolve(0);
            } catch {
              resolve(0);
            }
          };
          req.onerror = () => resolve(0);
        }),
    );
  }
  check(n > 0, `no recovery copy after 60 s`);
  const tabs0 = await P().evaluate(() => document.querySelectorAll(".tab, .tabs-tab, .doc-tab").length);
  const name0 = await P().evaluate(() => window.sg.app.store.doc.name);
  await click(P(), topBtn("Plik"));
  await sleep(400);
  await click(P(), P().locator(".menu button:visible", { hasText: /Przywróć wcześniejszą kopię/ }).first());
  await sleep(800);
  const options = await P().evaluate(() => [...document.querySelectorAll(".dialog button")].filter((b) => b.getClientRects().length).map((b) => b.innerText.trim()));
  await click(P(), askButton(/KB/));
  await sleep(3000);
  const name1 = await P().evaluate(() => window.sg.app.store.doc.name);
  const bodies = await P().evaluate(() => window.sg.app.view.bodyList.length);
  check(name1 !== name0 && name1.startsWith(name0) && bodies === 2, `options ${JSON.stringify(options)}; the project now „${name1}” (was „${name0}”), ${bodies} bodies; tabs ${tabs0}`);
  return `${n} copy(ies); offered ${JSON.stringify(options)}; opened „${name1}” with ${bodies} bodies`;
});

const failed = t.finish([]);
if (D) await D.browser.close();
process.exit(failed ? 1 : 0);
