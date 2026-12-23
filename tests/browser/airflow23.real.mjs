/**
 * Etap 23: Airflow (a wind tunnel) as a hand does it.
 * 1. A box, picked; the body's Więcej › Przepływ powietrza; Dmuchnij (coarse grid): the drag coefficient said, the box
 *    coloured by pressure (red on the face the air meets), lines the air follows drawn round it;
 * 2. the air from above (Wzdłuż −Z) and again: a result again; Esc: the colours and lines gone;
 * 3. Stress Analysis: its numbers in a window on the screen (they were only in the hint line, which now shows warnings only);
 * 4. Print Orientation and Compare: what they found in a small window at the side (the bottom line drops a tool's
 *    notes; the same goes for every tool's notes - Laser, Milling, Mould check…).
 * The app is read from the page (read only); taps are real.
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/airflow23.real.mjs
 */
import { open, start, suite, click, clickAt, sleep, check, SHOTS } from "./lib.mjs";
import { join } from "node:path";

const t = suite("airflow23");
const D = await open({ url: "about:blank" });
const blocked = [];
await D.context.route((u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href), (r) => (blocked.push(r.request().url()), r.abort()));
await D.page.goto((await import("./lib.mjs")).URL, { waitUntil: "load" });
await D.page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
await start(D.page);
t.use(D.page);
const P = D.page;
const word = (re) => P.locator("button.sn-word:visible, button.sn-verb:visible", { hasText: re }).first();
const hint = () => P.evaluate(() => document.body.innerText.match(/Współczynnik oporu[^\n]*/)?.[0] ?? "");
const drawn = () => P.evaluate(() => {
  const o = window.sg.app.view.overlay.children;
  const lines = o.find((c) => c.name === "airflow-lines");
  const mesh = o.find((c) => c.isMesh && c.geometry.getAttribute("color"));
  // The pressure colours: the reddest and the bluest vertex.
  let red = 0, blue = 0;
  if (mesh) {
    const c = mesh.geometry.getAttribute("color");
    for (let i = 0; i < c.count; i++) {
      red = Math.max(red, c.getX(i) - c.getZ(i));
      blue = Math.max(blue, c.getZ(i) - c.getX(i));
    }
  }
  return { lines: lines ? lines.geometry.getAttribute("position").count / 2 : 0, mesh: !!mesh, red: +red.toFixed(2), blue: +blue.toFixed(2) };
});

await t.step(1, "Airflow round a box: drag said, pressure coloured, lines drawn", async () => {
  await click(P, word(/^\s*Utwórz/));
  await sleep(300);
  await click(P, word(/^\s*Bryły podstawowe/));
  await sleep(300);
  await click(P, word(/^\s*Prostopadłościan/));
  await sleep(500);
  await click(P, P.locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await P.evaluate(() => window.sg.idle(30000));
  await click(P, P.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(600);
  const c = await P.locator("canvas#view").boundingBox();
  await clickAt(P, c.x + c.width / 2, c.y + c.height / 2);
  await sleep(300);
  await click(P, P.locator("button:visible", { hasText: /Cała bryła/ }).first());
  await sleep(400);
  await click(P, P.locator("button:visible", { hasText: /^\s*Więcej\s*$/ }).last());
  await sleep(500);
  await P.screenshot({ path: join(SHOTS, "airflow23-more.png") });
  await click(P, P.locator("button:visible", { hasText: /^\s*Przepływ\s*$/ }).first());
  await sleep(600);
  await click(P, P.locator("button:visible", { hasText: /^\s*Dmuchnij\s*$/ }).first());
  await P.waitForFunction(() => /Współczynnik oporu/.test(document.body.innerText), null, { timeout: 180000 });
  await sleep(800);
  const h = await hint();
  const d = await drawn();
  await P.screenshot({ path: join(SHOTS, "airflow23.png") });
  const cd = Number(h.match(/Cd ([\d.]+)/)?.[1]);
  check(cd > 0.9 && cd < 2.4, `drag coefficient: ${h}`);
  check(d.mesh && d.red > 0.5 && d.blue > 0.3, `pressure colours: ${JSON.stringify(d)}`);
  check(d.lines > 200, `lines the air follows: ${d.lines} segments`);
  return `${h}; ${JSON.stringify(d)}`;
});

await t.step(2, "The air from above, blown again; Esc takes the result away", async () => {
  await click(P, P.locator("button:visible", { hasText: /Wzdłuż \+X/ }).first());
  await sleep(400);
  await click(P, P.locator("button:visible", { hasText: /Wzdłuż −Z/ }).first());
  await sleep(400);
  // (A cube is the same from every side: the drag line may read the same; the line across names other axes.)
  const before = await P.evaluate(() => document.body.innerText.match(/W poprzek[^\n]*/)?.[0] ?? "");
  await click(P, P.locator("button:visible", { hasText: /^\s*Dmuchnij ponownie\s*$/ }).first());
  await P.waitForFunction((b) => { const m = document.body.innerText.match(/W poprzek[^\n]*/)?.[0]; return m && m !== b && !/Liczenie/.test(document.body.innerText); }, before, { timeout: 180000 });
  await sleep(800);
  const h = await hint();
  const across = await P.evaluate(() => document.body.innerText.match(/W poprzek[^\n]*/)?.[0] ?? "");
  const d1 = await drawn();
  await P.keyboard.press("Escape");
  await sleep(600);
  const d2 = await drawn();
  check(d1.mesh && d1.lines > 100 && /\+X|−X|\+Y|−Y/.test(across), `from above: ${h}; ${across}; ${JSON.stringify(d1)}`);
  check(!d2.mesh && !d2.lines, `after Esc: ${JSON.stringify(d2)}`);
  return `${h}; ${across}`;
});

await t.step(3, "Stress Analysis's numbers on the screen too (the hint line shows only warnings): front face held, top pushed, Oblicz", async () => {
  const c = await P.locator("canvas#view").boundingBox();
  // (The box is still picked after the airflow: its menu is there already; else picked again.)
  if (!(await P.locator("button:visible", { hasText: /^\s*Analiza\s*$/ }).count())) {
    if (!(await P.evaluate(() => (window.sg.state().selection ?? []).length))) {
      await clickAt(P, c.x + c.width / 2, c.y + c.height / 2);
      await sleep(300);
      await click(P, P.locator("button:visible", { hasText: /Cała bryła/ }).first());
      await sleep(400);
    }
    await click(P, P.locator("button:visible", { hasText: /^\s*Więcej\s*$/ }).last());
    await sleep(500);
  }
  await click(P, P.locator("button:visible", { hasText: /^\s*Analiza\s*$/ }).first());
  await sleep(600);
  // The box's faces on the screen: the middle of its front (−Y) face and of its top.
  const at = (p) => P.evaluate((p) => {
    const cm = window.sg.app.view.cam;
    const cam = cm.ortho ? cm.orthoCam : cm.persp;
    cam.updateMatrixWorld();
    const v = cam.position.clone().set(...p).project(cam);
    const r = document.querySelector("canvas#view").getBoundingClientRect();
    return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
  }, p);
  const box = await P.evaluate(() => { const b = window.sg.app.result.bodies[0]; const q = b.positions; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < q.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[i + k]); hi[k] = Math.max(hi[k], q[i + k]); } return { lo, hi }; });
  const mid = (k) => (box.lo[k] + box.hi[k]) / 2;
  const [fx, fy] = await at([mid(0), box.lo[1], mid(2)]);
  await clickAt(P, fx, fy);
  await sleep(400);
  await click(P, P.locator("button:visible", { hasText: /Siła na/ }).first());
  await sleep(300);
  const [tx, ty] = await at([mid(0), mid(1), box.hi[2]]);
  await clickAt(P, tx, ty);
  await sleep(400);
  await click(P, P.locator("button:visible", { hasText: /^\s*Oblicz\s*$/ }).first());
  await P.waitForFunction(() => [...document.querySelectorAll(".fea-card")].some((e) => /Współczynnik bezpieczeństwa/.test(e.innerText) && e.getClientRects().length), null, { timeout: 180000 });
  const text = await P.evaluate(() => document.querySelector(".fea-card").innerText.replace(/\s+/g, " "));
  await P.screenshot({ path: join(SHOTS, "airflow23-fea.png") });
  await P.keyboard.press("Escape");
  await sleep(500);
  const gone = await P.evaluate(() => !document.querySelector(".fea-card"));
  check(/Naprężenie zredukowane/.test(text) && gone, `on the screen: ${text}; gone after Esc: ${gone}`);
  return text.slice(0, 200);
});

await t.step(4, "Print Orientation and Compare say what they found on the screen (a small window at the side), not only in the hidden hint line", async () => {
  const c = await P.locator("canvas#view").boundingBox();
  const menu = async (re) => {
    if (!(await P.locator("button:visible", { hasText: re }).count())) {
      if (!(await P.evaluate(() => (window.sg.state().selection ?? []).length))) {
        await clickAt(P, c.x + c.width / 2, c.y + c.height / 2);
        await sleep(300);
        await click(P, P.locator("button:visible", { hasText: /Cała bryła/ }).first());
        await sleep(400);
      }
      await click(P, P.locator("button:visible", { hasText: /^\s*Więcej\s*$/ }).last());
      await sleep(500);
    }
    await click(P, P.locator("button:visible", { hasText: re }).first());
    await sleep(1500);
  };
  // (The bar at the bottom says a tool's settings as words; what it found stands in the small window at the side.)
  const notes = () => P.evaluate(() => [...document.querySelectorAll(".tool-notes-card .result-line")].filter((e) => e.getClientRects().length).map((e) => e.textContent.trim()));
  await menu(/^\s*Orientacja\s*$/);
  await P.waitForFunction(() => [...document.querySelectorAll(".tool-notes-card .result-line")].some((e) => /Na dół/.test(e.textContent)), null, { timeout: 30000 }).catch(() => {});
  const orient = await notes();
  const tool = await P.evaluate(() => window.sg.state().tool);
  await P.screenshot({ path: join(SHOTS, "airflow23-orient.png") });
  await P.keyboard.press("Escape");
  await sleep(600);
  await menu(/^\s*Porównaj\s*$/);
  await P.waitForFunction(() => [...document.querySelectorAll(".tool-notes-card .result-line")].some((e) => /porówna|Tylko w|objęto|mm³/i.test(e.textContent)), null, { timeout: 30000 }).catch(() => {});
  const compare = await notes();
  await P.keyboard.press("Escape");
  await sleep(600);
  const left = await P.evaluate(() => !!document.querySelector(".tool-notes-card"));
  check(orient.some((n) => /^Na dół/.test(n)) && orient.some((n) => /Podpory pod/.test(n)), `Orientation notes (${tool}): ${JSON.stringify(orient)}`);
  check(!left, "the small window stays after the tool is closed");
  check(compare.length > 0 && !compare.some((n) => /[A-Z][a-z]+ [a-z]+ [a-z]+ [a-z]+/.test(n) && !/[ąćęłńóśźż]/.test(n)), `Compare notes: ${JSON.stringify(compare)}`);
  return `orientation: ${orient.slice(0, 2).join(" | ")}; compare: ${compare.join(" | ")}`;
});


await t.step(5, "Laser / nesting and 2.5D Milling say their summary (parts on sheets, cut length; pockets, passes, time) in the small window at the side", async () => {
  const c = await P.locator("canvas#view").boundingBox();
  const notes = () => P.evaluate(() => [...document.querySelectorAll(".tool-notes-card .result-line")].filter((e) => e.getClientRects().length).map((e) => e.textContent.trim()));
  const open = async (name) => {
    if (!(await P.evaluate(() => (window.sg.state().selection ?? []).length))) {
      await clickAt(P, c.x + c.width / 2, c.y + c.height / 2);
      await sleep(300);
      await click(P, P.locator("button:visible", { hasText: /Cała bryła/ }).first());
      await sleep(400);
    }
    await click(P, P.locator("button.sn-word:visible, button.sn-verb:visible", { hasText: /^\s*Utwórz/ }).first());
    await sleep(400);
    await click(P, P.locator("button:visible", { hasText: new RegExp(`^\\s*${name}`) }).first());
    await sleep(800);
    // (Started with nothing picked: it asks for the model to be tapped.)
    if (await P.locator("button:visible", { hasText: /kliknij model/ }).count()) {
      await clickAt(P, c.x + c.width / 2, c.y + c.height / 2);
      await sleep(400);
    }
    await sleep(2000);
  };
  await open("Laser");
  await P.waitForFunction(() => document.querySelectorAll(".tool-notes-card .result-line").length > 0, null, { timeout: 30000 }).catch(() => {});
  const laser = await notes();
  const laserTool = await P.evaluate(() => window.sg.state().tool);
  await P.screenshot({ path: join(SHOTS, "airflow23-laser.png") });
  await P.keyboard.press("Escape");
  await sleep(600);
  await open("Frezowanie 2.5D");
  await P.waitForFunction(() => document.querySelectorAll(".tool-notes-card .result-line").length > 0, null, { timeout: 30000 }).catch(() => {});
  const mill = await notes();
  await P.keyboard.press("Escape");
  await sleep(600);
  check(laser.length > 0 && laser.some((n) => /\d/.test(n)), `Laser notes (${laserTool}): ${JSON.stringify(laser)}`);
  check(mill.length > 0 && mill.some((n) => /\d/.test(n)), `Milling notes: ${JSON.stringify(mill)}`);
  return `laser: ${laser.join(" | ")}; milling: ${mill.join(" | ")}`;
});

const failed = t.finish([]);
await D.browser.close();
process.exit(failed ? 1 : 0);
