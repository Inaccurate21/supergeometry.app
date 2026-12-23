/**
 * Send to slicer, as a hand does it: our own small .f3d file (three bodies) brought in by File → Insert file, then
 * - File → Send to slicer: STEP as set at first (the exact model - asked for 22.12: STEP, or 3MF, never STL); in a
 *   browser with no share sheet the file is downloaded - a STEP named after the project, its three solids in it -
 *   and the message says to open it in the slicer;
 * - the gear › Units & grid › Send to slicer: file - STEP and 3MF offered, no STL; 3MF chosen, then More › Print /
 *   Share › Send to slicer: a 3MF with the three bodies;
 * - in the Android app (its bridge stood in for by a script before the page's own, recording what it is handed -
 *   the app's own part is android/…/MainActivity.java): the file goes to the list of apps first, then, the app
 *   picked remembered, straight to it.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/slicer.real.mjs
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import { open, start, suite, click, sleep, check, idle, ROOT, SHOTS } from "./lib.mjs";

const FILE = join(ROOT, "tests", "fixtures", "f3d", "shapes.f3d");
const t = suite("slicer");

const said = (page) => page.evaluate(() => [...document.querySelectorAll("#toast")].filter((e) => e.getClientRects().length).map((e) => e.innerText.trim()).join(" | "));
const insert = async (page) => {
  await click(page, page.locator("button.text-btn", { hasText: "Plik" }).first());
  await sleep(300);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), click(page, "#m-import")]);
  await chooser.setFiles(FILE);
  await page.waitForFunction(async () => (await window.sg.health()).length >= 3, null, { timeout: 90000, polling: 500 });
  await idle(page);
};
const fileMenuSend = async (page) => {
  await click(page, page.locator("button.text-btn", { hasText: "Plik" }).first());
  await sleep(300);
  await click(page, "#m-slicer");
};

// (A browser with no system "Save as" window: the file comes as a download.)
const noPicker = () => {
  delete window.showSaveFilePicker;
  delete Window.prototype.showSaveFilePicker;
};
let { browser, page, errors } = await open({ init: noPicker });
t.use(page);
await start(page);
await insert(page);

await t.step(1, "File → Send to slicer (no share sheet): a STEP downloaded, named after the project, its three solids in it; said to open it in the slicer", async () => {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), fileMenuSend(page)]);
  const name = dl.suggestedFilename();
  const path = join(SHOTS, `_slicer-${name}`);
  await dl.saveAs(path);
  const text = readFileSync(path, "latin1");
  const solids = (text.match(/MANIFOLD_SOLID_BREP/g) ?? []).length;
  check(/\.step$/.test(name), `name ${name}`);
  check(/^ISO-10303-21;/.test(text), "not a STEP file");
  check(solids === 3, `solids in the STEP: ${solids}`);
  await sleep(500);
  // (Since the receiver: on a computer, the first time in a session, it is said in a question that offers the
  // receiver - which opens the slicer by itself - instead of the line at the bottom. "Nie teraz".)
  const ask = page.locator(".dialog:visible", { hasText: /Otworzyć slicer samodzielnie/ }).first();
  let s;
  if (await ask.count()) {
    s = (await ask.innerText()).replace(/\s+/g, " ").trim();
    check(/slicer/.test(s) && /\.step/.test(s), `asked: ${s}`);
    await click(page, ask.locator("button", { hasText: /Nie teraz/ }).first());
    await sleep(300);
  } else {
    s = await said(page);
    check(/otwórz go w slicerze/.test(s), `said: ${s}`);
  }
  return `${name}: ${solids} solids; "${s}"`;
});

await t.step(2, "Gear › 3D printing & slicer › Send to slicer: file - STEP and 3MF, no STL; 3MF; More › Print / Share › Send to slicer: a 3MF", async () => {
  await click(page, page.locator('button.right-btn[data-right="settings"]').first());
  await sleep(400);
  await click(page, page.locator("#popover .pop-nav:visible", { hasText: /^\s*Druk 3D i slicer/ }).first());
  await sleep(400);
  const row = page.locator("#popover .seg-setting:visible", { hasText: /^\s*Wyślij do slicera: plik/ }).first();
  const offered = (await row.locator("button.seg-btn").allInnerTexts()).map((x) => x.trim());
  check(offered.join() === "STEP,3MF", `offered: ${offered}`);
  await click(page, row.locator("button.seg-btn", { hasText: /^\s*3MF\s*$/ }).first());
  await sleep(300);
  await click(page, page.locator('button.right-btn[data-right="settings"]').first());
  await sleep(300);
  await click(page, page.locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first());
  await sleep(400);
  await click(page, page.locator("button.sn-word:visible, button.sn-verb:visible", { hasText: /^\s*Drukuj \/ Udostępnij/ }).first());
  await sleep(600);
  const btn = page.locator("button.print-file:visible", { hasText: /^\s*Wyślij do slicera/ }).first();
  const label = (await btn.innerText()).replace(/\s+/g, " ");
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), click(page, btn)]);
  const name = dl.suggestedFilename();
  const path = join(SHOTS, `_slicer-${name}`);
  await dl.saveAs(path);
  const model = strFromU8(unzipSync(new Uint8Array(readFileSync(path)))["3D/3dmodel.model"] ?? new Uint8Array());
  const objects = (model.match(/<object /g) ?? []).length;
  check(/\.3mf$/.test(name), `name ${name}`);
  check(objects === 3, `objects in the 3MF: ${objects}`);
  check(/3MF/.test(label), `the button says: ${label}`);
  return `offered ${offered.join(" / ")}; ${name}: ${objects} bodies; button "${label}"`;
});
const errors1 = errors;
await browser.close();

// The Android app: its bridge stood in for (what the app adds to the page), recording the files handed to it.
({ browser, page, errors } = await open({
  init: () => {
    delete window.showSaveFilePicker;
    delete Window.prototype.showSaveFilePicker;
    const sent = [];
    let chosen = "";
    window.__sent = sent;
    window.SGAndroid = {
      saveFile: () => {},
      savePrefs: () => {},
      loadPrefs: () => "",
      info: () => "{}",
      shareFile: (name, mime, b64, pkg) => {
        sent.push({ name, mime, size: atob(b64).length, pkg });
        // (Picked from the list: remembered, as the app's receiver does.)
        if (!pkg) chosen = "com.example.slicer";
        return true;
      },
      shareTarget: () => (chosen ? JSON.stringify({ pkg: chosen, label: "Przykładowy slicer" }) : "{}"),
      forgetShareTarget: () => (chosen = ""),
    };
  },
}));
t.use(page);
await start(page);
await insert(page);

await t.step(3, "Android app: File → Send to slicer → a STEP to the list of apps; again → straight to the app picked, said by name", async () => {
  await fileMenuSend(page);
  await page.waitForFunction(() => window.__sent.length >= 1, null, { timeout: 60000 });
  await sleep(500);
  await fileMenuSend(page);
  await page.waitForFunction(() => window.__sent.length >= 2, null, { timeout: 60000 });
  await sleep(500);
  const sent = await page.evaluate(() => window.__sent);
  const s = await said(page);
  check(sent[0].pkg === "" && sent[0].mime === "model/step" && /\.step$/.test(sent[0].name) && sent[0].size > 1000, `first: ${JSON.stringify(sent[0])}`);
  check(sent[1].pkg === "com.example.slicer", `second: ${JSON.stringify(sent[1])}`);
  check(/Wysłano do aplikacji Przykładowy slicer/.test(s), `said: ${s}`);
  return `${JSON.stringify(sent)}; "${s}"`;
});
const errors2 = errors;
await browser.close();

// Settings kept from before, with STL chosen for sending: STEP now (STL is not offered any more).
({ browser, page, errors } = await open({ storage: { "supergeometry.settings.v1": JSON.stringify({ slicerFormat: "stl" }) } }));
t.use(page);
await start(page);
await t.step(4, "Settings kept with STL for sending: the gear shows STEP chosen", async () => {
  await click(page, page.locator('button.right-btn[data-right="settings"]').first());
  await sleep(400);
  await click(page, page.locator("#popover .pop-nav:visible", { hasText: /^\s*Druk 3D i slicer/ }).first());
  await sleep(400);
  const row = page.locator("#popover .seg-setting:visible", { hasText: /^\s*Wyślij do slicera: plik/ }).first();
  const lit = (await row.locator("button.seg-btn.on").allInnerTexts()).map((x) => x.trim());
  check(lit.join() === "STEP", `lit: ${lit}`);
  return `lit: ${lit}`;
});
// (The app looks for the receiver on this computer - 127.0.0.1 - before it downloads: none runs here, refused.)
const notReceiver = (e) => !/ERR_CONNECTION_REFUSED/.test(String(e));
const failed = t.finish([...errors1, ...errors2, ...errors].filter(notReceiver));
await browser.close();
process.exit(failed ? 1 : 0);
