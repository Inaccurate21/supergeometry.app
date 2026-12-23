/**
 * The slicer on a laptop in this Wi-Fi, as a hand does it on the laptop: the real receiver (receiver/, built with Go)
 * runs on this machine at its own port 47800, its files kept in a folder of this test, nothing opened, nothing sent
 * anywhere but 127.0.0.1.
 * 1. Gear › 3D printing & slicer › Computer in this network: Set up… - the window says the receiver runs here, shows its QR
 *    code and offers to send from this app too; taken: it sends to this computer; Send a test file - it is in the
 *    receiver's folder and the message says so;
 * 2. a box, File → Send to slicer (STEP): the file is in the receiver's folder (one solid), the message says where;
 *    nothing downloaded;
 * 3. the receiver stopped: File → Send to slicer says it did not answer and downloads the file instead.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/receiver.real.mjs
 */
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { open, start, suite, click, sleep, check, idle, ROOT } from "./lib.mjs";
import { menu } from "./toolkit.mjs";

const t = suite("receiver");
const dir = mkdtempSync(join(tmpdir(), "sg-receiver-ui-"));
const bin = join(dir, "odbiornik");
execFileSync("go", ["build", "-o", bin, "."], { cwd: join(ROOT, "receiver"), stdio: "inherit" });
const folder = join(dir, "files");
let proc = spawn(bin, ["--background", "--no-install", "--config", join(dir, "cfg"), "--port", "47800"], { stdio: "ignore" });
for (let i = 0; i < 50; i++) {
  await sleep(100);
  try {
    if ((await fetch("http://127.0.0.1:47800/v1/hello")).ok) break;
  } catch {
    /* not yet */
  }
}
await fetch("http://127.0.0.1:47800/v1/settings", { method: "POST", body: JSON.stringify({ folder, open: false }) });
const files = () => (existsSync(folder) ? readdirSync(folder).sort() : []);

const said = (page) => page.evaluate(() => [...document.querySelectorAll("#toast")].filter((e) => e.getClientRects().length).map((e) => e.innerText.trim()).join(" | "));
const fileMenuSend = async (page) => {
  await click(page, page.locator("button.text-btn", { hasText: "Plik" }).first());
  await sleep(300);
  await click(page, "#m-slicer");
};
const noPicker = () => {
  delete window.showSaveFilePicker;
  delete Window.prototype.showSaveFilePicker;
};

let errorsBefore = 0;
const { browser, page, errors } = await open({ init: noPicker });
t.use(page);
await start(page);

try {
  await t.step(1, "Gear › 3D printing & slicer › Computer in this network › Set up…: running here, its QR code; send from this app too; a test file arrives", async () => {
    await click(page, page.locator('button.right-btn[data-right="settings"]').first());
    await sleep(400);
    await click(page, page.locator("#popover .pop-nav:visible", { hasText: /^\s*Druk 3D i slicer/ }).first());
    await sleep(400);
    const row = page.locator("#popover .pop-row:visible", { hasText: /Komputer w tej sieci/ }).first();
    const before = (await row.innerText()).replace(/\s+/g, " ");
    check(/żaden nie sparowany/.test(before), `row: ${before}`);
    await click(page, "#receiver-setup");
    const win = page.locator(".receiver-window");
    await win.locator(".receiver-ok").waitFor({ state: "visible", timeout: 10000 });
    const ok = await win.locator(".receiver-ok").innerText();
    check(/^Działa na /.test(ok), `state: ${ok}`);
    check((await win.locator(".qr-code svg").count()) === 1, "no QR code");
    check(!(await win.locator(".receiver-files").isVisible()), "download offered while it runs");
    await click(page, win.locator("button.text-btn", { hasText: "Wysyłaj też z tej aplikacji na ten komputer" }).first());
    await sleep(300);
    const head = (await win.locator(".sync-heading", { hasText: "To urządzenie wysyła do" }).innerText()).trim();
    check(/^To urządzenie wysyła do: (?!jeszcze)/.test(head), `heading: ${head}`);
    await click(page, win.locator("button.text-btn", { hasText: "Wyślij plik próbny" }).first());
    await page.waitForFunction(() => /superGeometry-test|nie /.test(document.querySelector("#toast")?.innerText ?? ""), null, { timeout: 10000 }).catch(() => undefined);
    const told = await said(page);
    check(/zapisano superGeometry-test\.step/.test(told), `said: ${told}`);
    check(files().includes("superGeometry-test.step"), `files: ${files()}`);
    await page.keyboard.press("Escape");
    await sleep(300);
    return `${ok}; ${head}; files: ${files().join(", ")}`;
  });

  await t.step(2, "A box, File → Send to slicer: the STEP is in the receiver's folder, one solid; nothing downloaded", async () => {
    await menu(page, "Utwórz", "Bryły podstawowe", "Prostopadłościan");
    await sleep(400);
    await click(page, page.locator(".dialog:visible button", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
    await page.waitForFunction(async () => (await window.sg.health()).length >= 1, null, { timeout: 30000, polling: 300 });
    await idle(page);
    const had = files().length;
    let downloaded = false;
    page.once("download", () => (downloaded = true));
    await fileMenuSend(page);
    await page.waitForFunction(() => /Zapisano na |nie /.test(document.querySelector("#toast")?.innerText ?? ""), null, { timeout: 60000 }).catch(() => undefined);
    const s = await said(page);
    const now = files();
    check(/^Zapisano na .+: .+\.step$/.test(s), `said: ${s}`);
    const made = now.find((f) => f.endsWith(".step") && f !== "superGeometry-test.step");
    check(now.length === had + 1 && !!made, `files: ${now}`);
    const text = readFileSync(join(folder, made), "latin1");
    const solids = (text.match(/MANIFOLD_SOLID_BREP/g) ?? []).length;
    check(solids === 1, `solids: ${solids}`);
    await sleep(500);
    check(!downloaded, "downloaded too");
    return `${made}: ${solids} solid; "${s}"`;
  });

  await t.step(3, "The receiver stopped: Send to slicer says it did not answer, the file downloaded instead", async () => {
    proc.kill();
    await new Promise((r) => proc.once("exit", r));
    errorsBefore = errors.length;
    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), fileMenuSend(page)]);
    await sleep(300);
    const s = await said(page);
    check(/nie odpowiada.* - zamiast tego pobrano /.test(s), `said: ${s}`);
    // (The browser notes each refused connection to the stopped receiver in the console: that is this step's point.)
    errors.splice(errorsBefore, errors.length - errorsBefore, ...errors.slice(errorsBefore).filter((e) => !/ERR_CONNECTION_REFUSED/.test(e)));
    return `"${s}"`;
  });
} finally {
  proc.kill();
}

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
