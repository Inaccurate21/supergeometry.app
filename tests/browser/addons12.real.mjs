/**
 * Etap 12: More › Add-ons as a hand does it.
 * 1. Install a pack… with a ZIP (pack.json, a command, a part): the window lists it, its command and its part;
 * 2. its command run: the steps it describes come into History, and one Undo takes them all back;
 * 3. its part inserted: the part's body comes into the model;
 * 4. after the page is opened again the pack is still there; Remove the pack: gone;
 * 5. Sign a pack… writes it with a pack.sig; installed, who signed it is shown; changed afterwards, it is refused;
 * 6. Packs from a catalogue…: a list at an address (served by this machine), a pack picked, agreed to, installed.
 * The app is read from the page (read only); taps are real. The pack is a file given to the file window.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/addons12.real.mjs
 */
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";
import { zipSync, unzipSync, strToU8 } from "fflate";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const t = suite("addons12");
let D = null;
const blocked = [];
async function desk(o = {}) {
  if (D) await D.browser.close();
  // (This test browser offers a share sheet that never opens: none here, as on a computer without one.)
  D = await open({ url: "about:blank", init: o.init, storage: o.storage });
  await D.context.addInitScript(() => { delete Navigator.prototype.share; delete Navigator.prototype.canShare; delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; });
  await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => (blocked.push(r.request().url()), r.abort()));
  await D.page.goto((await import("./lib.mjs")).URL, { waitUntil: "load" });
  await D.page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
  await start(D.page);
  t.use(D.page);
  await box(D.page);
}
const P = () => D.page;
const idle = (p) => p.evaluate(() => window.sg.idle(30000)).catch(() => false);
async function box(page, tap = (l) => click(page, l)) {
  const word = (re) => page.locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
  await tap(word(/^\s*Utwórz/));
  await sleep(300);
  await tap(word(/^\s*Bryły podstawowe/));
  await sleep(300);
  await tap(word(/^\s*Prostopadłościan/));
  await sleep(500);
  await tap(page.locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await idle(page);
  await tap(page.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(700);
}
const topBtn = (name) => P().locator("button.text-btn:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first();
const fileItem = (re) => P().locator(".menu button:visible", { hasText: re }).first();
async function fileMenu(...path) {
  await click(P(), topBtn("Plik"));
  await sleep(400);
  for (const p of path) {
    await click(P(), fileItem(p));
    await sleep(400);
  }
}
/** A download from what `act` does, as bytes. */
async function grab(act) {
  const dl = P().waitForEvent("download", { timeout: 60000 });
  await act();
  const d = await dl;
  return readFileSync(await d.path());
}
/** A file handed to the file window `act` opens. */
async function give(act, name, bytes) {
  const fc = P().waitForEvent("filechooser", { timeout: 15000 });
  await act();
  await (await fc).setFiles({ name, mimeType: "application/octet-stream", buffer: Buffer.from(bytes) });
}
const word = (re) => P().locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
async function more(...path) {
  await click(P(), P().locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first());
  await sleep(300);
  for (const p of path) {
    await click(P(), word(new RegExp(`^\\s*${p}`)));
    await sleep(400);
  }
}
/** The box's size and place, read from the page (the default box). */
const boxOf = () => P().evaluate(() => { const b = window.sg.app.result.bodies[0]; const p = b.positions; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[i + k]); hi[k] = Math.max(hi[k], p[i + k]); } return { lo, hi }; });

const win = () => P().locator(".addons-win").first();
const rows = () => P().evaluate(() => [...document.querySelectorAll(".addons-win .addons-row, .addons-win .addons-pack-head .inspect-name")].map((b) => b.innerText.trim()));
const bracket = `const s = sketch("XY"); s.rect(0, 0, 40, 20); extrude(s, 3);`;
let pin = "";
let signedPack = null;

await t.step(1, "Install a pack: listed with its command and part", async () => {
  await desk();
  // The part: this very box, as a project.
  pin = await P().evaluate(() => window.sg.save());
  const zip = zipSync({
    "pack.json": strToU8(JSON.stringify({ name: "Okucia", version: "1.0", commands: [{ name: "Wspornik", script: "wspornik.js" }], parts: [{ name: "Kostka", project: "kostka.super" }] })),
    "wspornik.js": strToU8(bracket),
    "kostka.super": strToU8(pin),
  });
  await more("Dodatki");
  await win().waitFor({ state: "visible", timeout: 15000 });
  await give(() => click(P(), win().locator("button", { hasText: "Zainstaluj paczkę" })), "okucia.zip", zip);
  await P().waitForFunction(() => document.querySelectorAll(".addons-win .addons-row").length >= 2, null, { timeout: 15000 });
  const r = await rows();
  check(r.some((x) => /Okucia 1\.0/.test(x)) && r.some((x) => /Wspornik/.test(x)) && r.some((x) => /Kostka/.test(x)), JSON.stringify(r));
  return JSON.stringify(r);
});

await t.step(2, "Its command: steps added, one Undo takes them back", async () => {
  const n0 = await P().evaluate(() => window.sg.app.store.doc.features.length);
  await click(P(), win().locator(".addons-cmd", { hasText: "Wspornik" }));
  await P().waitForFunction((n) => window.sg.app.store.doc.features.length > n, n0, { timeout: 20000 });
  const n1 = await P().evaluate(() => window.sg.app.store.doc.features.length);
  await P().evaluate(() => window.sg.idle());
  const bodies = await P().evaluate(() => window.sg.app.view.bodyList.length);
  await P().keyboard.press("Control+z");
  await sleep(800);
  const n2 = await P().evaluate(() => window.sg.app.store.doc.features.length);
  check(n1 === n0 + 2 && bodies === 2 && n2 === n0, `steps ${n0} → ${n1} → undo ${n2}; bodies ${bodies}`);
  return `steps ${n0} → ${n1}, undo → ${n2}`;
});

await t.step(3, "Its part: the body comes in", async () => {
  const b0 = await P().evaluate(() => window.sg.app.view.bodyList.length);
  await click(P(), win().locator(".addons-part", { hasText: "Kostka" }));
  await P().waitForFunction((n) => window.sg.app.view.bodyList.length > n, b0, { timeout: 30000 });
  const b1 = await P().evaluate(() => window.sg.app.view.bodyList.length);
  await P().screenshot({ path: join(SHOTS, "addons12.png") });
  return `bodies ${b0} → ${b1}`;
});

await t.step(4, "Kept after the page is opened again; Remove: gone", async () => {
  // (The same browser opened on the app again: what is kept on this device stays.)
  await P().goto((await import("./lib.mjs")).URL, { waitUntil: "load" });
  await P().waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
  await start(P());
  await more("Dodatki");
  await win().waitFor({ state: "visible", timeout: 15000 });
  await P().waitForFunction(() => document.querySelectorAll(".addons-win .addons-row").length >= 2, null, { timeout: 15000 });
  await click(P(), win().locator(".addons-remove").first());
  await P().waitForFunction(() => !document.querySelector(".addons-win .addons-row"), null, { timeout: 15000 });
  const r = await rows();
  check(!r.length, JSON.stringify(r));
  return "kept, then removed";
});

await t.step(5, "Sign a pack: written with this device's signature; installed - who signed it shown; changed after signing - refused", async () => {
  const zip = zipSync({
    "pack.json": strToU8(JSON.stringify({ name: "Podpisane", version: "2.0", commands: [{ name: "Wspornik", script: "wspornik.js" }] })),
    "wspornik.js": strToU8(bracket),
  });
  const signed = await grab(async () => {
    await give(() => click(P(), win().locator("button", { hasText: "Podpisz paczkę" })), "podpisane.zip", zip);
    // (Its window asks who signs, the field taking the keys.)
    await P().locator("form.dialog", { hasText: "Podpisz paczkę" }).waitFor({ state: "visible", timeout: 10000 });
    await sleep(400);
    await P().keyboard.press("Control+a");
    await P().keyboard.type("Tester");
    await P().keyboard.press("Enter");
  });
  const names = Object.keys(unzipSync(new Uint8Array(signed)));
  check(names.includes("pack.sig") && names.includes("wspornik.js"), `the signed pack holds ${names.join(", ")}`);
  await give(() => click(P(), win().locator("button", { hasText: "Zainstaluj paczkę" })), "podpisane.signed.zip", signed);
  await P().waitForFunction(() => [...document.querySelectorAll(".addons-win .addons-signed.on")].some((e) => /Tester/.test(e.textContent)), null, { timeout: 15000 });
  const line = await P().evaluate(() => [...document.querySelectorAll(".addons-win .addons-signed.on")].map((e) => e.textContent.trim()).find((t) => /Tester/.test(t)));
  // The same signed pack with its script changed: refused, said.
  const files = unzipSync(new Uint8Array(signed));
  files["wspornik.js"] = strToU8(bracket + "\nextrude(sketch(\"XZ\"), 1);");
  files["pack.json"] = strToU8(JSON.stringify({ name: "Zmienione", commands: [{ name: "Wspornik", script: "wspornik.js" }] }));
  await give(() => click(P(), win().locator("button", { hasText: "Zainstaluj paczkę" })), "zmienione.zip", zipSync(files));
  await sleep(1500);
  const toasts = await P().evaluate(() => JSON.stringify(window.sg.state().toasts.slice(-3)));
  const listed = await rows();
  check(/zmieniona po podpisaniu/.test(toasts) && !listed.some((x) => /Zmienione/.test(x)), `changed pack: ${toasts}; listed ${JSON.stringify(listed)}`);
  await P().screenshot({ path: join(SHOTS, "addons12-signed.png") });
  signedPack = signed;
  return `${line}; changed pack refused`;
});

await t.step(6, "Packs from a catalogue: the address typed, the list read, a pack picked, agreed to, downloaded and installed", async () => {
  // The catalogue and its pack are served by this machine itself (the app's own address): nothing goes out.
  const base = new URL((await import("./lib.mjs")).URL);
  const served = [];
  await P().route(`${base.origin}/katalog-test/**`, (r) => {
    const u = new URL(r.request().url());
    served.push(u.pathname);
    if (u.pathname.endsWith("katalog.json"))
      return r.fulfill({ contentType: "application/json", body: JSON.stringify({ name: "Katalog próbny", packs: [{ name: "Podpisane z katalogu", version: "2.0", author: "Tester", file: "paczki/podpisane.signed.zip" }] }) });
    if (u.pathname.endsWith("podpisane.signed.zip")) return r.fulfill({ contentType: "application/zip", body: Buffer.from(signedPack) });
    return r.fulfill({ status: 404, body: "" });
  });
  await click(P(), win().locator(".addons-catalog-pack, button", { hasText: "Paczki z katalogu" }).first());
  await P().locator("form.dialog", { hasText: "Adres katalogu" }).waitFor({ state: "visible", timeout: 10000 });
  await sleep(300);
  await P().keyboard.press("Control+a");
  await P().keyboard.type(`${base.origin}/katalog-test/katalog.json`);
  await P().keyboard.press("Enter");
  await win().locator(".addons-catalog-row").first().waitFor({ state: "visible", timeout: 15000 });
  const listed = await win().locator(".addons-catalog-row").allInnerTexts();
  const before = served.length;
  await click(P(), win().locator(".addons-catalog-get").first());
  // Asked first: nothing is downloaded until agreed.
  await P().locator(".dialog:visible", { hasText: "Instalacja z katalogu" }).waitFor({ state: "visible", timeout: 10000 });
  const askedBefore = served.length === before;
  await click(P(), P().locator(".dialog:visible button", { hasText: "Pobierz i zainstaluj" }).first());
  await P().waitForFunction(() => [...document.querySelectorAll(".addons-win .addons-pack-head .inspect-name")].some((e) => /Podpisane/.test(e.textContent)), null, { timeout: 15000 });
  const signedLine = await P().evaluate(() => [...document.querySelectorAll(".addons-win .addons-signed.on")].map((e) => e.textContent.trim()).join(" | "));
  const kept = await P().evaluate(() => JSON.parse(localStorage.getItem("supergeometry.settings.v1") ?? "{}").addonCatalogs);
  await P().screenshot({ path: join(SHOTS, "addons12-catalog.png") });
  check(listed.some((x) => /Podpisane z katalogu 2\.0 · Tester/.test(x)), `listed ${JSON.stringify(listed)}`);
  check(askedBefore && served.filter((x) => x.endsWith(".zip")).length === 1, `served ${JSON.stringify(served)}; asked before downloading: ${askedBefore}`);
  check(/Tester/.test(signedLine), `installed, signed: ${signedLine}`);
  check(Array.isArray(kept) && kept[0].endsWith("/katalog-test/katalog.json"), `the address kept: ${JSON.stringify(kept)}`);
  return `listed ${listed.length}; served ${served.join(", ")}; ${signedLine}`;
});

if (D) await D.browser.close();
t.finish([]);
