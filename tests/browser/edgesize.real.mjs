/**
 * What came with the author's 0.7.27, as a hand does it with the mouse:
 * 1. Line starts with 2 Points in every sketch, whichever way was used last;
 * 2. in a sketch on a box's top: a line picked, then the edge of the face - the distance typed holds, the edge in the
 *    sketch as a dashed line that follows the body;
 * 3. kept in the step when the sketch is left, and the other way round: the edge first, then the line;
 * 4. the edges kept out by the selection filter: a click on one picks nothing;
 * 5. a linear pattern along a line of a sketch.
 * The app's state is only read.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/edgesize.real.mjs
 */
import { open, start, suite, click, clickAt, sleep, check, URL as APP } from "./lib.mjs";
import { menu } from "./toolkit.mjs";

const t = suite("edgesize");
const D = await open({ url: "about:blank" });
const page = D.page;
await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => r.abort());
await page.goto(APP, { waitUntil: "load" });
await page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
await start(page);
t.use(page);

const idle = () => page.evaluate(() => window.sg.idle(30000));
/** Where a point in space is on the screen. */
const w2s = (p) =>
  page.evaluate(([x, y, z]) => {
    const c = window.sg.app.view.cam;
    const cm = c.ortho ? c.orthoCam : c.persp;
    cm.updateMatrixWorld();
    const v = cm.position.clone().set(x, y, z).project(cm);
    const r = document.querySelector("canvas#view").getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }, p);
const at = async (p, wait = 400) => {
  const s = await w2s(p);
  await page.mouse.move(s.x - 3, s.y - 2);
  await page.mouse.move(s.x, s.y, { steps: 3 });
  await sleep(120);
  await clickAt(page, s.x, s.y);
  await sleep(wait);
};
const sk = () => page.evaluate(() => { const T = window.sg.app.tool; return JSON.parse(JSON.stringify({ kind: T?.kind, ents: T?.entities ?? [], cons: T?.constraints ?? [], sel: [...(T?.selected ?? [])], links: T?.sketch?.links ?? [], pool: (T?.pool ?? []).map((e) => e.id) })); });
const words = () => page.evaluate(() => [...document.querySelectorAll("button.sn-word, button.sn-end-btn")].filter((b) => b.getClientRects().length).map((b) => b.innerText.replace(/\s+/g, " ").trim()).join(" | "));
const steps = () => page.evaluate(() => JSON.parse(JSON.stringify(window.sg.app.store.features)));
const toSelect = async () => {
  for (let i = 0; i < 4 && !(await page.locator("button.sn-exit:visible").count()); i++) {
    if (await page.locator("button.sn-done:visible").count()) await click(page, page.locator("button.sn-done:visible").first());
    else await page.keyboard.press("Escape");
    await sleep(400);
  }
};
const box = (await (async () => {
  await menu(page, "Utwórz", "Bryły podstawowe", "Prostopadłościan");
  await sleep(400);
  await click(page, page.locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await idle();
  await click(page, page.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(900);
  return page.evaluate(() => { const b = window.sg.bodies()[0]; const m = window.sg.app.view.body(b.id); let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; const q = m.edgePositions; for (let i = 0; i < q.length; i++) { lo[i % 3] = Math.min(lo[i % 3], q[i]); hi[i % 3] = Math.max(hi[i % 3], q[i]); } return { lo, hi }; });
})());
const { lo, hi } = box;
const X = (k) => lo[0] + k * (hi[0] - lo[0]);
const Y = (k) => lo[1] + k * (hi[1] - lo[1]);
const top = hi[2];
let line = null;

await t.step(1, "Line: 2 Points in every sketch, whichever way was used last", async () => {
  await at([X(0.5), Y(0.5), top]);
  await menu(page, "Szkic", "Szkic");
  await sleep(1300);
  // (Line is on as the sketch opens.)
  const way = async () => (await page.locator("button.sn-word.sn-choice.capped:visible").first().innerText()).replace(/\s+/g, " ").trim();
  const w = await way();
  check(/^LINIA 2 punkty/i.test(w), `the button: ${w}`);
  // Midpoint picked, the sketch left and opened anew: 2 Points again.
  await menu(page, "Punkt środkowy");
  check(/Punkt środkowy/.test(await way()), `after picking Midpoint: ${await way()}`);
  await toSelect();
  await click(page, page.locator("button.sn-exit:visible").first());
  await sleep(900);
  await at([X(0.5), Y(0.5), top]);
  await menu(page, "Szkic", "Szkic");
  await sleep(1300);
  check(/^LINIA 2 punkty/i.test(await way()), `in the next sketch: ${await way()}`);
  await at([X(0.6), Y(0.25), top]);
  await at([X(0.6), Y(0.7), top]);
  await page.keyboard.press("Escape");
  await sleep(300);
  await toSelect();
  const s = await sk();
  line = s.ents.find((e) => e.kind === "line" && !e.construction)?.id;
  check(line, `no line: ${JSON.stringify(s.ents)}`);
  return w;
});

/** The distance of the line from the edge at x = hi: its two ends. */
const dists = async () => page.evaluate((id) => {
  const T = window.sg.app.tool, e = T.entities.find((x) => x.id === id), k = T.entities.filter((x) => x.construction && x.id !== id && x.kind === "line").at(-1);
  if (!k) return null;
  const d = [k.b[0] - k.a[0], k.b[1] - k.a[1]], n = Math.hypot(...d);
  const f = (p) => Math.abs((p[0] - k.a[0]) * d[1] - (p[1] - k.a[1]) * d[0]) / n;
  return [f(e.a), f(e.b)];
}, line);
const type = async (v) => {
  await page.keyboard.press("Control+a");
  await page.keyboard.type(String(v));
  await page.keyboard.press("Enter");
  await sleep(500);
  await idle();
};

await t.step(2, "The line picked, then the face's edge: the distance typed holds", async () => {
  await at([X(0.6), Y(0.475), top]);
  let s = await sk();
  check(s.sel.length === 1 && s.sel[0] === line, `picked: ${s.sel}`);
  await at([X(1), Y(0.5), top]);
  s = await sk();
  check(s.sel.length === 2 && s.sel.includes(line), `picked after the edge: ${s.sel} | ${await words()}`);
  const n = s.cons.length;
  // The box between them, clicked and typed in.
  await click(page, page.locator(".dim-widget input:visible").first());
  await type(5);
  s = await sk();
  const d = await dists();
  check(d && d.every((x) => Math.abs(x - 5) < 1e-6), `distances ${d}, constraints ${n} → ${s.cons.length}`);
  check(s.links.length === 1, `edges followed: ${JSON.stringify(s.links).slice(0, 200)}`);
  return `${d.map((x) => x.toFixed(3))} mm, ${s.cons.length} constraints`;
});
await t.step(3, "The sketch left: the edge followed and the distance are in its step", async () => {
  const s = await sk();
  check(s.links[0]?.edge?.steps?.length, `the edge followed names its step: ${JSON.stringify(s.links)}`);
  await toSelect();
  await click(page, page.locator("button.sn-exit:visible").first());
  await sleep(900);
  await idle();
  const f = (await steps()).at(-1);
  check(f.type === "sketch" && f.links?.length === 1 && f.constraints.some((c) => c.type === "distance" && Math.abs(c.value - 5) < 1e-9), `kept in the step: ${JSON.stringify(f).slice(0, 400)}`);
  return `${f.links.length} edge followed`;
});

await t.step(4, "Another line, the edge first and then a line: tied too; the edge alone leaves nothing", async () => {
  await at([X(0.25), Y(0.5), top]);
  await menu(page, "Szkic", "Szkic");
  await sleep(1300);
  await at([X(0.3), Y(0.25), top]);
  await at([X(0.3), Y(0.7), top]);
  await page.keyboard.press("Escape");
  await sleep(300);
  await toSelect();
  // (The face has a sketch already: Sketch goes on in that one, so what it holds is counted from here.)
  let s = await sk();
  const links0 = s.links.length;
  line = s.ents.filter((e) => e.kind === "line" && !e.construction).at(-1)?.id;
  await at([X(0), Y(0.4), top]);
  s = await sk();
  check(s.sel.length === 1 && s.sel[0] !== line && s.pool.length === s.ents.length + 1, `the edge picked: ${s.sel}`);
  const hint = await page.evaluate(() => window.sg.state().hint);
  check(/krawędź bryły/i.test(hint) || /edge of the body/i.test(hint), `the hint: ${hint}`);
  await at([X(0), Y(0.4), top]);
  s = await sk();
  check(!s.sel.length && s.links.length === links0 && s.ents.length === s.pool.length, `let go: ${s.sel} ${s.links.length}`);
  await at([X(0), Y(0.4), top]);
  await at([X(0.3), Y(0.475), top]);
  s = await sk();
  check(s.sel.length === 2, `both: ${s.sel}`);
  await click(page, page.locator(".dim-widget input:visible").first());
  await type(7);
  const d = await dists();
  check(d && d.every((x) => Math.abs(x - 7) < 1e-6), `distances ${d}`);
  return `${d.map((x) => x.toFixed(3))} mm`;
});

await t.step(5, "Edges kept out by the filter: a click on one picks nothing", async () => {
  await page.keyboard.press("Escape");
  await sleep(300);
  await at([X(0.8), Y(0.2) - 100, top]).catch(() => {});
  await click(page, page.locator("button.rail-btn:visible, button:visible", { hasText: /^\s*Filtr\s*$/ }).first());
  await sleep(500);
  const row = page.locator(".sel-filter button:visible, .sel-filter label:visible", { hasText: /^\s*Krawędzie\s*$/ }).first();
  check(await row.count(), `the filter's words: ${await page.evaluate(() => document.querySelector(".sel-filter")?.innerText)}`);
  await click(page, row);
  await sleep(300);
  check(!(await page.evaluate(() => JSON.parse(localStorage.getItem("supergeometry.settings.v1") ?? "{}").selFilter?.edges ?? true)), "Edges still on in the filter");
  const before = (await sk()).sel.length;
  await at([X(0.8), Y(0), top]);
  const n = (await sk()).sel;
  await click(page, row);
  await sleep(300);
  await at([X(0.8), Y(0), top]);
  const m = (await sk()).sel;
  check(!n.length && m.length === 1, `kept out ${n}, let in ${m} (before ${before})`);
});

await t.step(6, "A linear pattern of the body along a line of the sketch", async () => {
  await click(page, page.locator(".sel-filter button:visible", { hasText: /^\s*×\s*$/ }).first());
  await toSelect();
  await click(page, page.locator("button.sn-exit:visible").first());
  await sleep(900);
  await idle();
  await click(page, page.getByText(/^\s*Bryła 1\s*$/).first());
  await sleep(500);
  await menu(page, "Przekształć");
  // (The heading over the group's other tools named the group in English.)
  const caps = await page.evaluate(() => document.querySelector(".sn-sheet").textContent);
  check(/Inne narzędzia: przekształć/i.test(caps) && !/transform/i.test(caps), `the list's headings: ${caps}`);
  await menu(page, "Szyk – liniowy");
  await sleep(900);
  await at([X(0.75), Y(0.45), top], 900);
  const f = await page.evaluate(() => JSON.parse(JSON.stringify(window.sg.app.tool?.feature?.op ?? null)));
  check(f?.kind === "linear" && f.ref?.kind === "sketchLine" && Math.abs(Math.abs(f.dir[1]) - 1) < 1e-9, `the step: ${JSON.stringify(f)} | ${await words()}`);
  const n = (await steps()).length;
  await page.keyboard.press("Enter");
  await sleep(800);
  await idle();
  const last = (await steps()).at(-1);
  check((await steps()).length === n || last.op?.ref, `kept: ${JSON.stringify(last.op)}`);
  check(last.op?.ref?.kind === "sketchLine", `the last step: ${JSON.stringify(last).slice(0, 300)}`);
  const s = await page.evaluate(() => window.sg.state());
  check(!s.errors.length, `errors ${s.errors}`);
  return JSON.stringify(last.op);
});

await t.finish(D.errors.filter((e) => !/net::ERR_FAILED/.test(e)));
if (process.env.SG_KEEP) await sleep(1e6);
await D.browser.close();
