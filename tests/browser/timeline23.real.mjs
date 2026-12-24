/**
 * The timeline (the owner's wish of 23.12): an option - Settings › Ekran › Oś czasu u dołu - that puts the project's
 * steps in a row along the bottom of the view, oldest first, with a marker after the last step on.
 *
 * 1. off at first: no timeline; switched on in Settings › Ekran: there, empty of steps;
 * 2. two boxes made (a box is two steps: its sketch and its extrusion): four steps in it, the marker at the end;
 * 3. the marker dragged back between the boxes: the second box's steps are off (History's breakpoint), one body is
 *    left; dragged to the end again: all on, two bodies;
 * 4. a step's icon clicked: that step is opened, as from History;
 * 5. switched off again: the timeline goes.
 *
 * Taps and drags are real; the app is read from the page (read only). Nothing is sent out of this machine.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/timeline23.real.mjs
 */
import { open, start, suite, click, sleep, check, idle } from "./lib.mjs";

const t = suite("timeline23");
const { browser, page: P, errors } = await open();
t.use(P);
await start(P);

const topBtn = (name) => P.locator("button.text-btn:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first();
async function settingsOn(tab) {
  if (!(await P.locator(".app-settings:visible").count())) {
    await click(P, topBtn("Więcej"));
    await sleep(350);
    await click(P, P.locator(".menu button:visible", { hasText: /^\s*Ustawienia aplikacji/ }).first());
    await sleep(500);
  }
  await click(P, P.locator(".app-settings .aps-tab:visible", { hasText: new RegExp(`^\\s*${tab}\\s*$`) }).first());
  await sleep(300);
}
const closeSettings = async () => {
  const x = P.locator(".app-settings .library-close:visible").first();
  if (await x.count()) await click(P, x).catch(() => {});
  await sleep(250);
};
const row = (re) => P.locator(".app-settings .pop-row:visible", { hasText: re }).first();
const bar = () => P.locator("#timeline-bar:visible");
const steps = () => P.evaluate(() => JSON.parse(window.sg.save()).features.map((f) => ({ id: f.id, name: f.name, back: !!f.rolledBack })));
async function box() {
  await click(P, P.locator("button.sn-word:visible", { hasText: /^\s*Utwórz/ }).first());
  await sleep(350);
  await click(P, P.locator("button.sn-word:visible", { hasText: /^\s*Bryły podstawowe/ }).first());
  await sleep(350);
  await click(P, P.locator("button.sn-word:visible", { hasText: /^\s*Prostopadłościan/ }).first());
  await sleep(500);
  await click(P, P.locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await P.evaluate(() => window.sg.idle(30000));
  await idle(P);
}
/** The marker dragged with the mouse to x (screen), in small moves as a hand does. */
async function dragMarker(x) {
  const m = await P.locator("#timeline-bar .tl-marker").boundingBox();
  await P.mouse.move(m.x + m.width / 2, m.y + m.height / 2);
  await P.mouse.down();
  await P.mouse.move(x, m.y + m.height / 2, { steps: 10 });
  await P.mouse.up();
  await P.evaluate(() => window.sg.idle(30000));
  await sleep(500);
}

await t.step(1, "Off at first; Settings › Ekran › Oś czasu u dołu switches it on", async () => {
  check(!(await bar().count()), "a timeline before it was asked for");
  await settingsOn("Ekran");
  const r = row(/Oś czasu u dołu/);
  check(await r.count(), "no Oś czasu u dołu row in Ekran");
  await click(P, r);
  await closeSettings();
  check(await bar().count(), "no timeline after switching it on");
  return `on; steps in it: ${await P.locator("#timeline-bar .tl-step").count()}`;
});

await t.step(2, "Two boxes made: their four steps in the timeline, the marker after them", async () => {
  await box();
  await box();
  const s = await steps();
  const icons = await P.locator("#timeline-bar .tl-step").evaluateAll((l) => l.map((e) => e.dataset.step));
  check(s.length === 4 && JSON.stringify(icons) === JSON.stringify(s.map((x) => x.id)), `steps ${JSON.stringify(s)}, icons ${JSON.stringify(icons)}`);
  const last = await P.locator("#timeline-bar .tl-row > *").last().getAttribute("class");
  check(/tl-marker/.test(last ?? ""), `last in the row: ${last}`);
  return s.map((x) => x.name).join(", ");
});

await t.step(3, "The marker dragged back between the boxes: the second box's steps off, one body; to the end again: all on", async () => {
  const [, a, b] = await P.locator("#timeline-bar .tl-step").all().then((l) => Promise.all(l.map((x) => x.boundingBox())));
  await dragMarker((a.x + a.width + b.x) / 2);
  let s = await steps();
  let bodies = (await P.evaluate(() => window.sg.bodies())).length;
  check(!s[0].back && !s[1].back && s[2].back && s[3].back && bodies === 1, `after dragging back: ${JSON.stringify(s)}, bodies ${bodies}`);
  const faded = await P.locator("#timeline-bar .tl-step.later").count();
  check(faded === 2, `faded steps: ${faded}`);
  const end = await P.locator("#timeline-bar").boundingBox();
  await dragMarker(end.x + end.width - 4);
  s = await steps();
  bodies = (await P.evaluate(() => window.sg.bodies())).length;
  check(s.every((x) => !x.back) && bodies === 2, `after dragging to the end: ${JSON.stringify(s)}, bodies ${bodies}`);
  return "back: 1 body, the second box's 2 steps faded; end: 2 bodies";
});

await t.step(4, "A step's icon clicked: that step opened, as from History", async () => {
  const s = await steps();
  await click(P, P.locator(`#timeline-bar .tl-step[data-step="${s[0].id}"]`));
  await sleep(800);
  const st = await P.evaluate(() => window.sg.state());
  check(st.editing === s[0].id, `editing ${st.editing}, wanted ${s[0].id}`);
  await idle(P);
  return `${s[0].name} opened`;
});

await t.step(5, "Switched off again: the timeline goes", async () => {
  await settingsOn("Ekran");
  await click(P, row(/Oś czasu u dołu/));
  await closeSettings();
  check(!(await bar().count()), "the timeline still there");
  check(!errors.length, `page errors: ${errors.join(" | ")}`);
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
