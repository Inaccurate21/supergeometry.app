/**
 * A thread on part of a round face, by real input: a cylinder from Create › Primitives, Create › Thread on its side,
 * "Threaded length" typed as 4 on the tool's card, then 1 for the offset, made with Enter: the step keeps 4 and 1, the
 * body is cut without an error, and the card shows the end it is measured from.
 */
import { open, start, suite, click, sleep, check, clickAt } from "./lib.mjs";
import { menu, st, dialogOk, typeValue } from "./toolkit.mjs";

const { browser, page, errors } = await open();
const t = suite("thread25");
t.use(page);
await start(page);

await t.step(1, "A cylinder threaded 4 mm of its side, 1 mm in from one end", async () => {
  await menu(page, "Utwórz", "Bryły podstawowe", "Walec");
  await dialogOk(page);
  await click(page, page.locator("button.right-btn", { hasText: "Dopasuj" }).first());
  await sleep(1200);
  const n0 = (await st(page)).steps;
  await menu(page, "Utwórz", "Gwint");
  await sleep(500);
  await clickAt(page, 800, 560);
  await sleep(1300);
  await typeValue(page, 4, "Długość gwintu");
  const card = await page.evaluate(() => document.body.innerText);
  const words = await page.evaluate(() => [...document.querySelectorAll(".sn-word, .sn-value, .field-label")].map((e) => (e.getAttribute("title") ?? "") + "|" + e.textContent.trim()).join(" ; "));
  check(/Odsunięcie gwintu od końca/.test(card + words) && /Gwint od/.test(card + words), `the offset and the end shown once a length is set: ${words.slice(0, 1500)}`);
  await typeValue(page, 1, "Odsunięcie gwintu");
  if ((await st(page)).steps === n0) {
    await page.keyboard.press("Enter");
    await sleep(3000);
  }
  const s = await st(page);
  const f = await page.evaluate(() => {
    const fs = window.sg.app.store.doc.features;
    const th = fs.filter((x) => x.type === "thread").at(-1);
    return th ? { length: th.length, offset: th.offset, from: th.from } : null;
  });
  check(s.steps > n0 && !s.errors.length, `made without an error: ${s.errors.join("; ")}`);
  check(f && f.length === 4 && f.offset === 1, `the thread step: ${JSON.stringify(f)}`);
  return `thread ${JSON.stringify(f)}, ${s.steps - n0} step`;
});

const failed = t.finish(errors);
await browser.close();
process.exit(failed ? 1 : 0);
