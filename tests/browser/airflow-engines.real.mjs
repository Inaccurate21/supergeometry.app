/**
 * The airflow on one core, on several and on the graphics card, picked by hand (26.12.2026): the same result, what it was
 * worked out on said in the card; then the smoke drawn as soft smoke, streaks and specks, each of them moving; the
 * choices still there after the app is opened again.
 * (The graphics card here is Chromium's own, worked by the processor: it tells right from wrong, not how fast.)
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/airflow-engines.real.mjs
 */
import { open, start, suite, click, clickAt, sleep, check, SHOTS, URL } from "./lib.mjs";
import { join } from "node:path";

const t = suite("airflow-engines");
const D = await open({ url: "about:blank", args: ["--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader", "--enable-features=Vulkan"] });
await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => r.abort());
const P = D.page;
t.use(P);
const enter = async () => {
  await P.goto(URL, { waitUntil: "load" });
  await P.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
  await start(P);
};
await enter();
const word = (re) => P.locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
const btn = (re) => P.locator("button:visible", { hasText: re }).first();
/** A list on the bar, by its name: its button says the name and what is chosen. */
const list = (name) => P.locator(`button:visible[title="${name}"]`).first();
const card = () => P.evaluate(() => [...document.querySelectorAll(".result-line")].filter((e) => e.getClientRects().length).map((e) => e.textContent.trim()).join("\n"));
const num = (s, re) => Number(s.match(re)?.[1] ?? "NaN");
const box = async () => {
  await click(P, word(/^\s*Utwórz/));
  await sleep(300);
  await click(P, word(/^\s*Bryły podstawowe/));
  await sleep(300);
  await click(P, word(/^\s*Prostopadłościan/));
  await sleep(500);
  await click(P, P.locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await P.evaluate(() => window.sg.idle(30000));
};
const inAir = async () => {
  await click(P, P.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(600);
  const c = await P.locator("canvas#view").boundingBox();
  await clickAt(P, c.x + c.width / 2, c.y + c.height / 2);
  await sleep(300);
  await click(P, btn(/Cała bryła/));
  await sleep(400);
  await click(P, P.locator("button:visible", { hasText: /^\s*Więcej\s*$/ }).last());
  await sleep(500);
  await click(P, btn(/^\s*Przepływ\s*$/));
  await sleep(600);
};
const ENGINES = [/^\s*Najszybciej, jak się da/, /^\s*Procesor, jeden rdzeń/, /^\s*Procesor, kilka rdzeni/, /^\s*Karta graficzna\s*$/];
const got = [];
const blow = async (on, says) => {
  // (The list: what is chosen now tapped, then the other.)
  await click(P, list("Obliczane na"));
  await sleep(300);
  await click(P, P.locator("button:visible", { hasText: on }).last());
  await sleep(300);
  await click(P, btn(/^\s*Dmuchnij( ponownie)?\s*$/));
  await P.waitForFunction((s) => new RegExp(`Obliczane na: ${s}`).test([...document.querySelectorAll(".result-line")].map((e) => e.textContent).join("\n")) && !document.querySelector(".work-card"), says, { timeout: 400000, polling: 250 });
  const c = await card();
  got.push({ cd: num(c, /Cd ([\d.]+)/), pm: num(c, /Cd [\d.]+ ± ([\d.]+)/), n: num(c, /opór ([\d.e-]+)/) });
  return c.split("\n").filter((l) => /Cd|Obliczane/.test(l)).join(" | ");
};

await t.step(1, "Worked out on one core of the processor", async () => {
  await box();
  await inAir();
  const said = await blow(ENGINES[1], "jeden rdzeń procesora");
  check(got[0].cd > 0.5 && got[0].cd < 2 && got[0].pm > 0, said);
  return said;
});
await t.step(2, "On several cores: to the last digit the same", async () => {
  const said = await blow(ENGINES[2], "rdzenie procesora: [2-9]");
  check(JSON.stringify(got[1]) === JSON.stringify(got[0]), `${said} - on one core ${JSON.stringify(got[0])}`);
  return said;
});
await t.step(3, "On the graphics card: the same within its margin's tenth", async () => {
  const said = await blow(ENGINES[3], "karta graficzna");
  check(Math.abs(got[2].cd - got[0].cd) < Math.max(0.02, got[0].pm / 10), `${said} - on one core ${JSON.stringify(got[0])}`);
  await P.screenshot({ path: join(SHOTS, "airflow-engines.png") });
  return said;
});

const smoke = () => P.evaluate(() => { const o = window.sg.app.view.overlay.children.find((c) => c.name === "airflow-smoke"); if (!o) return null; const p = o.geometry.getAttribute("position"); return { kind: o.material.name, n: p.count, at: [0, 3, 6, 9, 12].map((i) => +p.getX(i).toFixed(3)), drawn: window.sg.app.view.renderer.info.programs.some((q) => q.name === o.material.name) }; });
const look = async () => (await P.locator("canvas#view").screenshot()).toString("base64");
const STYLES = [[/^\s*Miękki dym\s*$/, "airflow-puffs", "smoke"], [/^\s*Smugi z ogonem\s*$/, "airflow-streaks", "streaks"], [/^\s*Drobinki\s*$/, "airflow-puffs", "specks"]];
await t.step(4, "Smoke: soft, as streaks, as specks - each drawn, each moving", async () => {
  await click(P, btn(/^\s*Dym\s*$/));
  await sleep(600);
  const out = [];
  for (const [re, kind, name] of STYLES) {
    await click(P, list("Dym rysowany jako"));
    await sleep(300);
    await click(P, P.locator("button:visible", { hasText: re }).last());
    await sleep(900);
    const a = await smoke(), pa = await look();
    await sleep(500);
    const b = await smoke(), pb = await look();
    await P.screenshot({ path: join(SHOTS, `airflow-${name}.png`) });
    check(a && a.kind === kind && a.drawn && a.n > 400 && a.at.filter((x, i) => x !== b.at[i]).length >= 4 && pa !== pb, `${name}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`);
    out.push(`${name} ${a.n}`);
  }
  return out.join(", ");
});
await t.step(5, "Opened again: what it is worked out on and how the smoke is drawn are as they were", async () => {
  await enter();
  // (The box is there again: the project is kept too.)
  await P.evaluate(() => window.sg.idle(30000));
  await inAir();
  const on = await list("Obliczane na").textContent();
  check(/Karta graficzna/.test(on), `the graphics card still chosen: ${on}`);
  await click(P, btn(/^\s*Dmuchnij\s*$/));
  await P.waitForFunction(() => /Obliczane na/.test(document.body.innerText) && !document.querySelector(".work-card"), null, { timeout: 400000, polling: 250 });
  await sleep(800);
  const s = await smoke();
  check(s && s.n > 400 && /Drobinki/.test(await list("Dym rysowany jako").textContent()), `smoke on, drawn as specks: ${JSON.stringify(s)}`);
});

const failed = t.finish(D.errors?.filter((e) => !/ERR_/.test(e)) ?? []);
await D.browser.close();
process.exit(failed ? 1 : 0);
