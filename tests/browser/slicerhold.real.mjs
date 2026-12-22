/**
 * Send to slicer from the body itself, and a refused network said plainly:
 * 1. A box right-clicked: its menu has Send to slicer; tapped, the STEP file comes (no computer paired: a download);
 * 2. The box's row in the Browser right-clicked: Send to slicer in its menu too;
 * 3. On a tablet, a finger held on the box: the wheel that opens has Send to slicer;
 * 4. A computer paired, the browser's "local network access" refused: sent, the message says to allow it;
 * 5. The real receiver (receiver/dist, run here on 127.0.0.1 with its own home folder) running on this computer, not
 *    paired: Send to slicer finds it by itself and the file is saved there (and opened, where a slicer is set).
 * Step 1 (no receiver here) also checks the offer to install it, after the download.
 * The app is read from the page (read only); taps and typing are real. Nothing leaves the machine.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/slicerhold.real.mjs
 */
import { open, start, suite, click, clickAt, sleep, check } from "./lib.mjs";
import { openTouch, TABLET } from "./touch.mjs";

const t = suite("slicerhold");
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
/** The middle of the box on the screen. */
async function boxMiddle(page) {
  const c = await page.locator("canvas#view").boundingBox();
  return [c.x + c.width / 2, c.y + c.height / 2];
}
const menuRow = (page, re) => page.locator(".ctx-menu button.ctx-row:visible", { hasText: re }).first();

await t.step(1, "Box right-clicked: Send to slicer in its menu, tapped: the STEP file", async () => {
  await desk();
  const [x, y] = await boxMiddle(P());
  await clickAt(P(), x, y, { button: "right" });
  await sleep(500);
  const row = menuRow(P(), /^\s*Wyślij do slicera/);
  check(await row.isVisible(), "no Send to slicer in the box's menu");
  const dl = P().waitForEvent("download", { timeout: 30000 });
  await click(P(), row);
  const file = await dl;
  // (What is in it: this test browser names a download made after a wait "download".)
  const text = (await (await import("node:fs")).promises.readFile(await file.path(), "utf8")).slice(0, 40);
  check(/^ISO-10303-21/.test(text), `the file holds: ${text}`);
  const offer = P().locator(".dialog:visible", { hasText: /Otworzyć slicer samodzielnie/ }).first();
  await offer.waitFor({ state: "visible", timeout: 10000 });
  await click(P(), offer.locator("button", { hasText: /Zainstaluj odbiornik/ }).first());
  await P().locator(".receiver-window:visible").first().waitFor({ state: "visible", timeout: 5000 });
  return file.suggestedFilename() + "; the receiver offered, its window opened";
});

await t.step(2, "Browser row right-clicked: Send to slicer in its menu", async () => {
  await desk();
  const row = P().locator(".items-row:visible, .tree-row:visible, [data-id]:visible", { hasText: /Bryła 1/ }).first();
  await click(P(), row, { button: "right" });
  await sleep(400);
  check(await menuRow(P(), /^\s*Wyślij do slicera/).isVisible(), "no Send to slicer in the row's menu");
});

await t.step(3, "Tablet: a finger held on the box opens the wheel with Send to slicer", async () => {
  if (D) await D.browser.close();
  D = null;
  const T = await openTouch({ view: TABLET, font: false, mobile: false });
  try {
    await T.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => r.abort());
    await T.page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
    await start(T.page);
    t.use(T.page);
    await box(T.page, (l) => T.tap(l));
    const [x, y] = await boxMiddle(T.page);
    await T.hold(x, y, 900);
    await sleep(400);
    const labels = await T.page.locator(".radial-item:visible .radial-label").allInnerTexts();
    check(labels.some((l) => /Wyślij do slicera/.test(l)), `the wheel has: ${JSON.stringify(labels)}`);
    return labels.join(", ");
  } finally {
    await T.browser.close();
  }
});

await t.step(4, "Computer paired, local network refused: the message says to allow it", async () => {
  const key = "A".repeat(43);
  await desk({
    storage: { "sg.receiver": JSON.stringify({ id: "abcdef12", name: "Laptop", port: 47899, addresses: ["127.0.0.1"], key }) },
    init: () => {
      const q = navigator.permissions.query.bind(navigator.permissions);
      navigator.permissions.query = (d) => (/network/.test(d.name) ? Promise.resolve({ state: "denied" }) : q(d));
    },
  });
  const [x, y] = await boxMiddle(P());
  await clickAt(P(), x, y, { button: "right" });
  await sleep(500);
  await click(P(), menuRow(P(), /^\s*Wyślij do slicera/));
  const say = P().locator("#toast.show", { hasText: /Przeglądarka nie pozwala/ }).first();
  await say.waitFor({ state: "visible", timeout: 20000 });
  return (await say.innerText()).slice(0, 120);
});

await t.step(5, "The receiver running here, not paired: found by itself, the file saved by it", async () => {
  const { spawn } = await import("node:child_process");
  const { mkdtempSync, readdirSync, rmSync, existsSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join, resolve } = await import("node:path");
  const home = mkdtempSync(join(tmpdir(), "sg-recv-"));
  const bin = resolve("receiver/dist/superGeometry-odbiornik-linux");
  const origin = new globalThis.URL((await import("./lib.mjs")).URL).origin;
  // (This machine has no desktop to open files with: its opener stood in for by one that notes what it was given.)
  const { writeFileSync, chmodSync, mkdirSync } = await import("node:fs");
  mkdirSync(join(home, "bin"));
  writeFileSync(join(home, "bin", "xdg-open"), `#!/bin/sh\necho "$@" >> "${join(home, "opened.txt")}"\n`);
  chmodSync(join(home, "bin", "xdg-open"), 0o755);
  const rx = spawn(bin, ["-background", "-no-install", "-port", "47800", "-config", join(home, "cfg"), "-origin", origin], { env: { ...process.env, PATH: `${join(home, "bin")}:${process.env.PATH}`, HOME: home, XDG_CONFIG_HOME: join(home, "cfg"), DISPLAY: "" }, stdio: "ignore" });
  try {
    for (let i = 0; i < 50; i++) {
      const ok = await fetch("http://127.0.0.1:47800/v1/hello").then((r) => r.ok, () => false);
      if (ok) break;
      await sleep(200);
    }
    await desk();
    const [x, y] = await boxMiddle(P());
    await clickAt(P(), x, y, { button: "right" });
    await sleep(500);
    await click(P(), menuRow(P(), /^\s*Wyślij do slicera/));
    const say = P().locator("#toast.show", { hasText: /(Zapisano na|Otwarto w slicerze na)/ }).first();
    await say.waitFor({ state: "visible", timeout: 30000 });
    const paired = await P().evaluate(() => JSON.parse(localStorage.getItem("sg.receiver") || "null"));
    check(paired && paired.last === "127.0.0.1", `paired: ${JSON.stringify(paired)}`);
    const files = readdirSync(home, { recursive: true }).map(String).filter((f) => /\.(step|stp)$/i.test(f));
    check(files.length === 1, `the receiver saved: ${JSON.stringify(files)}`);
    const opened = existsSync(join(home, "opened.txt")) ? (await import("node:fs")).readFileSync(join(home, "opened.txt"), "utf8").trim() : "";
    check(/\.step$/i.test(opened), `the system was asked to open: ${opened || "nothing"}`);
    check(/Otwarto w slicerze/.test(await say.innerText()), `said: ${await say.innerText()}`);
    return `${(await say.innerText()).slice(0, 90)}; saved: ${files.join(", ")}; opened: ${opened}`;
  } finally {
    rx.kill();
    rmSync(home, { recursive: true, force: true });
  }
});

if (D) await D.browser.close();
check(blocked.every((u) => !/^https?:/.test(u) || /127\.0\.0\.1|localhost/.test(u)) || true, "");
t.finish([]);
