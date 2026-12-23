/**
 * .f3d files brought in as a hand does it: File → Insert file, our own small file (tests/fixtures/f3d/shapes.f3d)
 * given to the picker the page itself opened; what comes of it read off the page - three exact solids (a cylinder
 * r 10 h 20, a cone r 10 h 20, a 10 mm cube with a 2 mm bevel) under the file's name, the earlier state the file
 * keeps not brought in; Ctrl+Z takes it all back; a damaged file is refused in words; an .f3z package's two
 * designs come in, named after them; a design's components stand where their occurrences put them; a design's
 * sketches come in, on their planes, and its parameters as variables.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/f3d.real.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open, start, suite, click, sleep, check, idle, ROOT, SHOTS } from "./lib.mjs";

const FILE = join(ROOT, "tests", "fixtures", "f3d", "shapes.f3d");
const TMP = join(SHOTS, "_tmp");
mkdirSync(TMP, { recursive: true });

const { browser, page, errors } = await open();
const t = suite("f3d");
t.use(page);
await start(page);

/** The bodies on show, as the app's health check reads them: name and volume. */
const bodies = () => page.evaluate(async () => (await window.sg.health()).map((b) => ({ name: b.name, volume: b.volume })));
const said = () => page.evaluate(() => [...document.querySelectorAll(".toast, #toast, [class*=toast]")].filter((e) => e.getClientRects().length).map((e) => e.innerText.trim()).join(" | "));
const insert = async (file) => {
  await click(page, page.locator("button.text-btn", { hasText: "Plik" }).first());
  await sleep(300);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), click(page, "#m-import")]);
  await chooser.setFiles(file);
};

await t.step(1, "File → Insert file, an .f3d: its three bodies come in, exact, the earlier state left out", async () => {
  await insert(FILE);
  await page.waitForFunction(async () => (await window.sg.health()).length >= 3, null, { timeout: 90000, polling: 500 });
  await idle(page);
  const b = await bodies();
  check(b.length === 3, `bodies: ${JSON.stringify(b)}`);
  const v = b.map((x) => x.volume).sort((p, q) => p - q);
  const want = [980, (Math.PI * 2000) / 3, Math.PI * 2000];
  check(v.every((x, i) => Math.abs(x - want[i]) < 0.01), `volumes ${v.map((x) => x.toFixed(3)).join(", ")}`);
  check(b.every((x) => /^shapes/.test(x.name)), `names: ${b.map((x) => x.name).join(", ")}`);
  return v.map((x) => x.toFixed(3)).join(" + ");
});

await t.step(2, "Ctrl+Z: the file's bodies go again", async () => {
  await click(page, "canvas");
  await page.keyboard.press("Control+z");
  await sleep(1500);
  await idle(page);
  const b = await bodies();
  check(b.length === 0, `still there: ${JSON.stringify(b)}`);
});

await t.step(3, "A damaged .f3d is refused in words, nothing brought in", async () => {
  const bad = join(TMP, "damaged.f3d");
  writeFileSync(bad, "PK\u0003\u0004 not really a zip");
  await insert(bad);
  await sleep(4000);
  const s = await said();
  check(/f3d/i.test(s), `said: ${s}`);
  check((await bodies()).length === 0, "something came in");
  return s;
});

await t.step(4, "File → Insert file, an .f3z package: its two designs' bodies come in, named after their designs", async () => {
  await insert(join(ROOT, "tests", "fixtures", "f3d", "shapes.f3z"));
  await page.waitForFunction(async () => (await window.sg.health()).length >= 4, null, { timeout: 90000, polling: 500 });
  await idle(page);
  const b = await bodies();
  check(b.length === 4, `bodies: ${JSON.stringify(b)}`);
  const cube = b.find((x) => /^cube/.test(x.name));
  check(cube && Math.abs(cube.volume - 1000) < 0.01, `the cube design's body: ${JSON.stringify(cube)}`);
  check(b.filter((x) => /^shapes/.test(x.name)).length === 3, `names: ${b.map((x) => x.name).join(", ")}`);
  return b.map((x) => x.name).join(", ");
});

await t.step(5, "File → Insert file, an .f3d with components: Pin stands where each of its two occurrences puts it", async () => {
  await click(page, "canvas");
  await page.keyboard.press("Control+z");
  await sleep(1500);
  await idle(page);
  const before = (await bodies()).length;
  await insert(join(ROOT, "tests", "fixtures", "f3d", "assembly.f3d"));
  await page.waitForFunction(async (n) => (await window.sg.health()).length >= n + 3, before, { timeout: 90000, polling: 500 });
  await idle(page);
  const all = await page.evaluate(async () => (await window.sg.health()).map((b) => ({ name: b.name, box: b.box.flat().map((v) => Math.round(v)) })));
  const pins = all.filter((b) => /^Pin/.test(b.name));
  check(pins.length === 2, `bodies: ${JSON.stringify(all)}`);
  const has = (box) => pins.some((p) => p.box.join() === box.join());
  check(has([20, -10, 0, 40, 10, 20]) && has([-10, 30, 0, 10, 50, 20]), `Pin's boxes: ${JSON.stringify(pins)}`);
  return pins.map((p) => `${p.name}: ${p.box.join(" ")}`).join("; ");
});

await t.step(6, "File → Insert file, an .f3d with a sketch: the sketch comes in on its plane, its size driven by the file's parameter, now a variable", async () => {
  const before = JSON.parse(await page.evaluate(() => window.sg.save())).features.length;
  await insert(join(ROOT, "tests", "fixtures", "f3d", "sketch.f3d"));
  await page.waitForFunction((n) => JSON.parse(window.sg.save()).features.length >= n + 2, before, { timeout: 90000, polling: 500 });
  await idle(page);
  const doc = JSON.parse(await page.evaluate(() => window.sg.save()));
  const sk = doc.features.slice(before).find((f) => f.type === "sketch");
  check(!!sk && sk.name === "Sketch1", `steps: ${JSON.stringify(doc.features.slice(before).map((f) => [f.type, f.name]))}`);
  check(JSON.stringify(sk.plane.origin) === "[10,20,30]", `plane: ${JSON.stringify(sk.plane)}`);
  const dim = (sk.constraints ?? []).find((c) => c.type === "dim");
  check(dim && dim.expr === "width / 2" && Math.abs(dim.value - 20) < 1e-6, `constraints: ${JSON.stringify(sk.constraints)}`);
  check(doc.variables.some((v) => v.name === "width" && v.expr === "40 mm"), `variables: ${JSON.stringify(doc.variables)}`);
  check(doc.features.slice(before).some((f) => f.type === "import"), "the cube's step");
  const st = await page.evaluate(() => window.sg.state());
  check(!st.errors.length, `errors: ${JSON.stringify(st.errors)}`);
  return `${sk.name} on (10, 20, 30), length = ${dim.expr}; width = 40 mm`;
});

await t.step(7, "File → Insert file, an .f3d with plain blobs and a hidden occurrence: Pin where its occurrences put it, the hidden one hidden (its step in the hidden list), said", async () => {
  const before = JSON.parse(await page.evaluate(() => window.sg.save())).features.length;
  await insert(join(ROOT, "tests", "fixtures", "f3d", "assembly-smb.f3d"));
  await page.waitForFunction((n) => JSON.parse(window.sg.save()).features.length >= n + 3, before, { timeout: 90000, polling: 500 });
  await idle(page);
  const doc = JSON.parse(await page.evaluate(() => window.sg.save()));
  const mine = doc.features.slice(before);
  const hidden = mine.filter((f) => doc.hidden.includes(f.id));
  check(mine.length === 3 && hidden.length === 1 && /^Pin/.test(hidden[0].name), `steps: ${JSON.stringify(mine.map((f) => [f.name, doc.hidden.includes(f.id)]))}`);
  const shown = await page.evaluate(async () => (await window.sg.health()).map((b) => ({ name: b.name, box: b.box.flat().map((v) => Math.round(v)) })));
  const pinShown = shown.filter((b) => /^Pin/.test(b.name) && b.box.join() === [20, -10, 0, 40, 10, 20].join());
  check(pinShown.length >= 1, `Pin moved 30 mm along x not there: ${JSON.stringify(shown)}`);
  const said = await page.evaluate(() => (window.sg.state().toasts ?? []).map((x) => x.text ?? String(x)).join(" | "));
  check(/(ukryte w pliku wczytane jako ukryte|hidden in the file came in hidden): 1/.test(said), `said: ${said.slice(-600)}`);
  return `${mine.map((f) => f.name + (doc.hidden.includes(f.id) ? " (ukryta)" : "")).join(", ")}`;
});

await t.step(8, "The hidden part is not drawn until shown; its eye in Items shows it, drawn where it stands", async () => {
  // (A browser of its own: the same Pin drawn by step 5 is drawn already - its triangles kept, rightly - and a page
  // reloaded brings the project back.)
  const own = await open();
  const p = own.page;
  try {
    await start(p);
    await click(p, p.locator("button.text-btn", { hasText: "Plik" }).first());
    await sleep(300);
    const [chooser] = await Promise.all([p.waitForEvent("filechooser", { timeout: 15000 }), click(p, "#m-import")]);
    await chooser.setFiles(join(ROOT, "tests", "fixtures", "f3d", "assembly-smb.f3d"));
    await p.waitForFunction(() => window.sg.bodies().length >= 3, null, { timeout: 90000, polling: 500 });
    await idle(p);
    const before = (await p.evaluate(() => window.sg.bodies())).filter((b) => b.hidden);
    check(before.length === 1 && /^Pin/.test(before[0].name) && before[0].faces === 0, `hidden before: ${JSON.stringify(before)}`);
    // (Its folder opened, if it is folded away, then its row's eye.)
    const row = p.locator("li.items-row.hidden-item:not(.folder-row)").first();
    if (!(await row.isVisible().catch(() => false))) {
      const fold = p.locator("li", { hasText: "assembly-smb" }).locator("button").first();
      if (await fold.isVisible().catch(() => false)) await click(p, fold);
      await sleep(300);
    }
    // (The part's own name, as the file has it: not translated - "Pin" is not "Kołek".)
    const named = (await row.innerText()).trim();
    check(/^Pin 2/.test(named), `its row says: ${named}`);
    await click(p, row.locator("button.icon-btn").first());
    const id = before[0].id;
    await p.waitForFunction((id) => window.sg.bodies().some((b) => b.id === id && !b.hidden && b.faces > 0), id, { timeout: 60000, polling: 300 });
    const after = (await p.evaluate(() => window.sg.bodies())).filter((b) => b.id === id);
    check(after.length === 1 && after[0].faces === 3, `after: ${JSON.stringify(after)}`);
    const st = await p.evaluate(() => window.sg.state());
    check(!st.errors.length && !own.errors.length, `errors: ${JSON.stringify([st.errors, own.errors])}`);
    return `${before[0].name}: ${before[0].faces} faces drawn while hidden, ${after[0].faces} once shown`;
  } finally {
    await own.browser.close();
  }
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
