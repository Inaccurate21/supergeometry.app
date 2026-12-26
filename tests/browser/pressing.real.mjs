/**
 * A body that presses on another (the owner's idea of 26.12), on a computer and by a finger on an upright phone. A bar
 * 100 × 20 × 5 held at its right end, a block 20 × 20 × 20 standing 30 mm above its left end.
 * 1. Stress Analysis on the computer: Load from › A body that presses - the block is taken (it is the only other one),
 *    drawn see-through where it meets the bar; a force of 50 N typed: bends as the beam rule says; the animation moves
 *    both; closed, the block is back where it was modelled;
 * 2. the same tool, a drop: the height is the block's own over the bar, and the blow is many times its weight;
 * 3. Strength on the phone: held face, A body that presses, its weight, then a drop (much more), then a place tapped
 *    near the held end (stiff there: the same fall hits much harder) - the block drawn over that place. The tap is
 *    made with an answer on the screen, the bar drawn bent: the place is found on the bar itself.
 * The app is read from the page (read only). The project file is made here.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/pressing.real.mjs   (SG_ONLY=3)
 */
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";
import { openTouch } from "./touch.mjs";
import { join } from "node:path";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("pressing");
const errors = [], browsers = [];
const wants = (...n) => !ONLY.length || n.some((k) => ONLY.includes(k));

const file = join(mkdtempSync(join(tmpdir(), "pressing-")), "Belka.super.json");
const block = (n, c, w, h, z, d) => [
  { id: `sketch-prs${n}-aaaa`, name: `Sketch 0${n}`, type: "sketch", plane: { origin: [0, 0, z], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: [{ id: `rectprs${n}`, kind: "rect", center: c, w, h, rotation: 0 }], hidden: true },
  { id: `extrude-prs${n}-bbbb`, name: `Extrude 0${n}`, type: "extrude", source: { kind: "profile", sketch: `sketch-prs${n}-aaaa`, regions: [{ c, a: w * h, k: [`rectprs${n}`], s: [2] }] }, distance: d, mode: "new" },
];
writeFileSync(file, JSON.stringify({ format: "super", version: 2, name: "Belka", features: [...block(1, [50, 10], 100, 20, 0, 5), ...block(2, [10, 10], 20, 20, 35, 20)] }));

/** What both pages are read by. */
const reads = (P) => ({
  at: (p) => P.evaluate((p) => {
    const cm = window.sg.app.view.cam, cam = cm.ortho ? cm.orthoCam : cm.persp;
    cam.updateMatrixWorld();
    const v = cam.position.clone().set(...p).project(cam);
    const r = document.querySelector("canvas#view").getBoundingClientRect();
    return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
  }, p),
  /** Where the block is drawn from where it was modelled (null: at home), and which body is see-through. */
  pose: () => P.evaluate(() => { const v = window.sg.app.view; const m = v.poses && [...v.poses.values()][0]; return m ? m.slice(12, 15) : null; }),
  bodies: () => P.evaluate(() => window.sg.app.result.bodies.length),
});
const close = (a, b, tol) => a && a.every((x, i) => Math.abs(x - b[i]) <= tol);
const mm = (x) => Number(x.replace(",", "."));

if (wants(1, 2)) {
  const D = await open({ url: "about:blank" });
  const P = D.page;
  await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => r.abort());
  await P.goto((await import("./lib.mjs")).URL, { waitUntil: "load" });
  await P.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
  await start(P);
  t.use(P);
  const R = reads(P);
  const word = (re) => P.locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
  const said = () => P.evaluate(() => document.querySelector(".fea-card")?.innerText ?? "");
  const choose = async (what, re) => { await click(P, word(what)); await sleep(250); await click(P, P.locator("button:visible", { hasText: re }).last()); await sleep(300); };
  const solve = async () => { await click(P, word(/^\s*Oblicz/)); await P.waitForFunction(() => !document.querySelector(".work-card") && /Współczynnik bezpieczeństwa/.test(document.querySelector(".fea-card")?.innerText ?? ""), null, { timeout: 120000, polling: 200 }); await sleep(300); };
  const moves = async () => mm((await said()).match(/Przemieszczenie do[^\d]*([\d.,e-]+) mm/)?.slice(1).find(Boolean) ?? "NaN");

  await t.step(1, "Stress Analysis: the other body presses with 50 N, as the beam rule says; drawn where it meets the bar", async () => {
    await click(P, P.locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first());
    await sleep(300);
    await click(P, word(/^\s*Wstaw/));
    await sleep(300);
    const [ch] = await Promise.all([P.waitForEvent("filechooser", { timeout: 15000 }), click(P, word(/^\s*Projekt/))]);
    await ch.setFiles(file);
    await P.waitForFunction(() => window.sg.app.result?.bodies?.length === 2, null, { timeout: 60000 });
    await P.evaluate(() => window.sg.idle(60000));
    await click(P, P.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
    await sleep(600);
    await clickAt(P, ...(await R.at([60, 0, 2.5])));
    await sleep(300);
    await click(P, P.locator("button:visible", { hasText: /Cała bryła/ }).first());
    await sleep(300);
    await click(P, P.locator("button:visible", { hasText: /^\s*Więcej\s*$/ }).last());
    await sleep(300);
    await click(P, P.locator("button:visible", { hasText: /^\s*Analiza\s*$/ }).first());
    await sleep(400);
    await clickAt(P, ...(await R.at([100, 10, 2.5])));
    await choose(/^\s*Obciążenie od|Wskazane ściany/, /Bryła, która naciska/);
    check(close(await R.pose(), [0, 0, -30], 0.01), `drawn at ${await R.pose()}`);
    await choose(/^\s*(Jak mocno|Własny ciężar)/, /^\s*Siła\s*$/);
    await P.screenshot({ path: join(SHOTS, "pressing-set.png") });
    const box = P.locator("#sentence input:visible").first();
    if (!(await box.count())) await click(P, word(/^\s*Siła \(N\)/));
    await box.click();
    await P.keyboard.press("Control+a");
    await P.keyboard.type("50");
    await P.keyboard.press("Enter");
    await sleep(300);
    await solve();
    await P.screenshot({ path: join(SHOTS, "pressing-solved.png") });
    const text = await said();
    // F·a²·(3L − a) / (6·E·I), a = 90, its end; steel 210 GPa.
    const want = (50 * 90 ** 2 * (300 - 90)) / (6 * 210000 * ((20 * 125) / 12));
    const got = await moves();
    check(Math.abs(got / want - 1) < 0.06 && /Naciska siłą 50 N/.test(text), `${got} mm, the rule ${want.toFixed(3)}: ${text}`);
    const still = await R.pose();
    check(still && still[2] < -30.5, `the block goes with the bend: ${still}`);
    await click(P, word(/^\s*Animuj obciążenie/));
    const seen = [];
    for (let i = 0; i < 8; i++) (seen.push((await R.pose())[2]), await sleep(170));
    check(Math.max(...seen) - Math.min(...seen) > 1, `the block over the animation: ${seen.map((x) => x.toFixed(1))}`);
    await click(P, word(/^\s*Zatrzymaj animację/));
    return `${got} mm, the rule ${want.toFixed(3)}`;
  });

  await t.step(2, "a drop from where it stands: many times its weight; closed, the block is back", async () => {
    await choose(/^\s*(Jak mocno|Siła\s*$)/, /^\s*Upadek\s*$/);
    await solve();
    const text = await said();
    await P.screenshot({ path: join(SHOTS, "pressing-drop.png") });
    const [n, kg] = text.match(/naciska siłą ([\d.,]+) N, jak ([\d.,]+) kg/)?.slice(1).map(mm) ?? [];
    // (8 cm³ as plastic: 0.0099 kg, falling 30 mm on some 154 N/mm.)
    const w = 8000 * 1.24e-6 * 9.81, k = 50 / (((50 * 90 ** 2 * 2 * 90) / (6 * 210000 * ((20 * 125) / 12))));
    const want = w + Math.sqrt(w * w + 2 * w * 30 * k);
    check(Math.abs(n / want - 1) < 0.06 && Math.abs(kg * 9.81 - n) < 0.05 * n, `${n} N, reckoned ${want.toFixed(1)}: ${text}`);
    await click(P, P.locator("#sentence button.sn-end-btn:visible").last());
    await P.waitForFunction(() => window.sg.app.activeTool?.id !== "fea", null, { timeout: 5000 });
    check((await R.pose()) === null && (await P.evaluate(() => window.sg.app.view.faint)) === null, `still at ${await R.pose()}`);
    return `${n} N, reckoned ${want.toFixed(1)}`;
  });
  errors.push(...D.errors);
  browsers.push(D.browser);
}

if (wants(3)) {
  const T = await openTouch({ view: { width: 412, height: 829 }, storage: { "supergeometry.uiScale": "0.72" } });
  const P = T.page;
  browsers.push(T.browser);
  t.use(P);
  const R = reads(P);
  const finger = (type, x, y) => T.cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 0, radiusX: 6, radiusY: 6, force: 1 }] });
  const tapAt = async (x, y) => (await finger("touchStart", x, y), await sleep(50), await finger("touchEnd"), await sleep(350));
  const tap = async (loc) => {
    await loc.waitFor({ state: "visible", timeout: 8000 });
    await loc.scrollIntoViewIfNeeded();
    const [x, y, ok] = await loc.evaluate((e) => { const r = e.getBoundingClientRect(); const [x, y] = [r.left + r.width / 2, r.top + r.height / 2]; const h = document.elementFromPoint(x, y); return [x, y, !!h && (h === e || e.contains(h))]; });
    check(ok, `nothing of ${loc} under a finger at ${Math.round(x)}, ${Math.round(y)}`);
    await tapAt(x, y);
  };
  const btn = (re) => P.locator("button:visible", { hasText: re }).first();
  const more = async (re) => (await tap(P.locator("button.sn-end-btn:visible", { hasText: /^\s*Więcej\s*$/ }).first()), await tap(btn(re)));
  const options = () => P.locator(".sn-kids:visible, .sn-sheet:visible");
  const choose = async (what, re) => { if (!(await btn(what).count()) && !(await options().count())) await tap(btn(/^\s*Opcje/)); await tap(btn(what)); await tap(btn(re)); await sleep(200); };
  const shut = async () => (await options().count()) && (await tap(btn(/^\s*Opcje/)));
  const card = P.locator(".strength-card:not(.guide-card):not(.work-card)");
  const bends = async (not) => {
    await P.waitForFunction((not) => { const c = document.querySelector(".strength-card:not(.guide-card)"); return c && !c.querySelector(".strength-busy") && /Szacunek/.test(c.innerText) && /naciska siłą/i.test(c.innerText) && c.innerText.replace(/\s+/g, " ") !== not; }, not ?? null, { timeout: 90000 });
    return (await card.innerText()).replace(/\s+/g, " ");
  };
  const much = (x) => mm(x.match(/najwyżej o (?:mniej niż )?([\d.,]+)/)?.[1] ?? "NaN");

  await t.step(3, "Strength on a phone: the block's weight, its drop, and pressing at a place tapped", async () => {
    await P.waitForSelector(".library-close", { state: "visible", timeout: 30000 });
    await sleep(700);
    await tap(P.locator(".library-close").first());
    await P.locator(".tutorial-ask button").first().waitFor({ state: "visible", timeout: 2500 }).then(() => tap(P.locator(".tutorial-ask button").first()), () => {});
    await more(/^\s*Wstaw/);
    const [ch] = await Promise.all([P.waitForEvent("filechooser", { timeout: 15000 }), tap(btn(/^\s*Projekt/))]);
    await ch.setFiles(file);
    await P.waitForFunction(() => window.sg.app.result?.bodies?.length === 2, null, { timeout: 60000 });
    await P.evaluate(() => window.sg.idle(60000));
    if (await P.evaluate(() => document.getElementById("items")?.classList.contains("open"))) await tap(P.locator("#items-btn"));
    await tap(P.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
    await sleep(500);
    await more(/^\s*Wytrzymałość/);
    await tapAt(...(await R.at([100, 10, 2.5])));
    await P.screenshot({ path: join(SHOTS, "pressing-phone-held.png") });
    await choose(/^\s*(Obciążenie od|Wskazane ściany)/, /Bryła, która naciska/);
    const own = await bends();
    check(close(await R.pose(), [0, 0, -37], 8) && /Naciska siłą 0[.,]09\d+ N/.test(own), `its weight: ${own}; drawn at ${await R.pose()}`);
    await P.screenshot({ path: join(SHOTS, "pressing-phone-weight.png") });
    await choose(/^\s*(Jak mocno|Własny ciężar)/, /^\s*Upadek\s*$/);
    await shut();
    const drop = await bends(own);
    await P.screenshot({ path: join(SHOTS, "pressing-phone-drop.png") });
    check(/W najgorszej chwili/.test(drop) && much(drop) > 5 * Math.max(0.01, much(own)), `${own} || ${drop}`);
    // A place near the held end: stiffer there, so the same drop hits harder (its force goes by the root of it).
    await tap(btn(/^\s*(Gdzie|Tak jak stoi)/));
    await tapAt(...(await R.at([70, 10, 5])));
    const near = await bends(drop);
    const pose = await R.pose();
    await P.screenshot({ path: join(SHOTS, "pressing-phone-spot.png") });
    const hard = (x) => mm(x.match(/naciska siłą ([\d.,]+) N/i)?.[1] ?? "NaN");
    check(hard(near) > 3 * hard(drop) && hard(near) < 6.5 * hard(drop) && pose && Math.abs(pose[0] - 60) < 2, `${drop} || ${near}; drawn at ${pose}`);
    return `${own} || ${drop} || ${near}`;
  });
  errors.push(...T.errors);
}
const failed = t.finish(errors.filter((e) => !/ERR_FAILED|ERR_/.test(e)));
for (const b of browsers) await b.close();
process.exit(failed ? 1 : 0);
