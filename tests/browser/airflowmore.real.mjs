/**
 * Airflow from More (26.12: on a phone a body's own menu was the only way in, and it was missed): a box from Create,
 * nothing picked, More › Airflow - the airflow window opens on the bodies shown; Dmuchnij round them: the drag
 * coefficient said. The app is read from the page (read only); taps are real.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/airflowmore.real.mjs
 */
import { open, start, suite, click, sleep, check } from "./lib.mjs";

const t = suite("airflowmore");
const D = await open({ url: "about:blank" });
const blocked = [];
await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => (blocked.push(r.request().url()), r.abort()));
await D.page.goto((await import("./lib.mjs")).URL, { waitUntil: "load" });
await D.page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
await start(D.page);
t.use(D.page);
const P = D.page;
const word = (re) => P.locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
const btn = (re) => P.locator("button:visible", { hasText: re }).first();

await t.step(1, "A box, nothing picked, More › Airflow: the airflow window opens", async () => {
  await click(P, word(/^\s*Utwórz/));
  await sleep(300);
  await click(P, word(/^\s*Bryły podstawowe/));
  await sleep(300);
  await click(P, word(/^\s*Prostopadłościan/));
  await sleep(500);
  await click(P, P.locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await P.evaluate(() => window.sg.idle(30000));
  await P.keyboard.press("Escape");
  await sleep(300);
  await click(P, P.locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first());
  await sleep(400);
  await click(P, word(/^\s*Przepływ powietrza/));
  await sleep(600);
  const s = await P.evaluate(() => ({ tool: window.sg.state().tool, picked: window.sg.app.selection.length }));
  check(s.tool === "airflow" && s.picked === 0, `tool ${s.tool}, picked ${s.picked}`);
  check(await btn(/^\s*Dmuchnij\s*$/).isVisible(), "Dmuchnij on show");
  return s.tool;
});

await t.step(2, "Dmuchnij round the bodies shown: the drag coefficient said", async () => {
  await click(P, btn(/^\s*Dmuchnij\s*$/));
  await P.waitForFunction(() => /Współczynnik oporu/.test(document.body.innerText) && !/Liczenie/.test(document.body.innerText), null, { timeout: 240000 });
  await sleep(500);
  const c = await P.evaluate(() => [...document.querySelectorAll(".result-line")].filter((e) => e.getClientRects().length).map((e) => e.textContent.trim()).join(" | "));
  const cd = Number((c.match(/Cd ([\d.]+)/)?.[1] ?? "NaN"));
  check(cd > 0.3 && cd < 3, `Cd ${cd}: ${c}`);
  return `${c}; stopped on the way out: ${blocked.length}`;
});

const failed = t.finish([]);
await D.browser.close();
process.exit(failed ? 1 : 0);
