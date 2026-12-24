/**
 * XT export (25.12), as a hand does it: a body brought in from our own small XT file (File → Import file,
 * tests/fixtures/cad/cylinder.x_b), coloured nothing; File → Export → XT and XT (binary) download files; each is the
 * format's own (the text form's header and 80-column lines; the binary form's header), and, brought in again the
 * same way after the first is taken back with Ctrl+Z, gives the same exact solid (π·25·20 mm³). A surface-only body
 * is not tried here (the unit test checks the refusal).
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/xt-export.real.mjs
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open, start, suite, click, sleep, check, idle, ROOT, SHOTS } from "./lib.mjs";

const TMP = join(SHOTS, "_tmp");
mkdirSync(TMP, { recursive: true });
// (No system "Save as" window in a test run: the file goes the plain way, as a download - as in the other export tests.)
const { browser, page, errors } = await open({ init: () => { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } });
const t = suite("xt-export");
t.use(page);
await start(page);

const bodies = () => page.evaluate(async () => (await window.sg.health()).map((b) => ({ name: b.name, volume: b.volume })));
const fileMenu = async () => {
  await click(page, page.locator("button.text-btn", { hasText: "Plik" }).first());
  await sleep(300);
};
const insert = async (file) => {
  await fileMenu();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), click(page, "#m-import")]);
  await chooser.setFiles(file);
};
const waitBodies = (n) => page.waitForFunction(async (n) => (await window.sg.health()).length === n, n, { timeout: 90000, polling: 500 });
const exportAs = async (id) => {
  await fileMenu();
  await click(page, "#m-export");
  await sleep(300);
  const dl = page.waitForEvent("download", { timeout: 90000 });
  await click(page, id);
  const d = await Promise.race([dl, (async () => {
    // (A failure said in a message ends the wait with it.)
    for (;;) {
      await sleep(500);
      const s = await page.evaluate(() => [...document.querySelectorAll(".toast, #toast, [class*=toast]")].filter((e) => e.getClientRects().length).map((e) => e.innerText.trim()).join(" | "));
      if (/nie powiódł|failed/i.test(s)) throw new Error(s);
    }
  })()]);
  return { name: d.suggestedFilename(), bytes: readFileSync(await d.path()) };
};
const clear = async () => {
  await click(page, "canvas");
  for (let i = 0; i < 4 && (await bodies()).length; i++) {
    await page.keyboard.press("Control+z");
    await sleep(1200);
  }
  await idle(page);
};
const WANT = Math.PI * 25 * 20;
let text, binary;

await t.step(1, "Import cylinder.x_b: one exact solid, r 5 h 20", async () => {
  await insert(join(ROOT, "tests", "fixtures", "cad", "cylinder.x_b"));
  await waitBodies(1);
  await idle(page);
  const b = await bodies();
  check(b.length === 1 && Math.abs(b[0].volume - WANT) < 0.01, JSON.stringify(b));
  return b[0].name;
});

await t.step(2, "File → Export → XT: a .x_t file in the text form", async () => {
  text = await exportAs("#m-xt");
  const s = text.bytes.toString("latin1");
  check(/\.x_t$/.test(text.name), text.name);
  check(s.startsWith("**ABCDEFGHIJ") && s.includes("**END_OF_HEADER") && s.split("\n").filter(Boolean).every((l) => l.length <= 80), s.slice(0, 160));
  return `${text.name}, ${text.bytes.length} B`;
});

await t.step(3, "File → Export → XT (binary): a .x_b file, smaller", async () => {
  binary = await exportAs("#m-xb");
  check(/\.x_b$/.test(binary.name), binary.name);
  check(binary.bytes.length > 100 && binary.bytes.length < text.bytes.length, `${binary.bytes.length} vs ${text.bytes.length}`);
  check(!binary.bytes.toString("latin1").includes("**END_OF_HEADER"), "a text header in the binary file");
  return `${binary.name}, ${binary.bytes.length} B`;
});

for (const [n, which] of [[4, "text"], [5, "binary"]]) {
  await t.step(n, `Ctrl+Z, then the ${which} file imported again: the same solid`, async () => {
    await clear();
    check((await bodies()).length === 0, "still there");
    const f = which === "text" ? text : binary;
    const p = join(TMP, `again.${which === "text" ? "x_t" : "x_b"}`);
    writeFileSync(p, f.bytes);
    await insert(p);
    await waitBodies(1);
    await idle(page);
    const b = await bodies();
    check(b.length === 1 && Math.abs(b[0].volume - WANT) < 0.01, JSON.stringify(b));
    return JSON.stringify(b);
  });
}

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
