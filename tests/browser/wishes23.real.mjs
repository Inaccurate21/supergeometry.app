/**
 * Wishes of 23.12, as a hand does them:
 * 1. the wheel pressed twice on the view: the view fitted, as F (the Dopasuj button) does - after the view was turned;
 * 2. Settings › Screen › "Number pad with a mouse too" off: a click with the mouse in Extrude's value box opens no
 *    numpad; on again: it opens;
 * 3. the 3D printing and slicer settings (the printer's play, STL, Send to slicer, the computer in this network) in a
 *    tab of their own in App settings and on the gear's first page - no longer in Units & grid;
 * 4. with the ribbon, a newer version waiting: Update on the top bar is lit, not More.
 * The app is read from the page (read only); taps are real. The settings for 4 (the ribbon on) are put in the page's
 * storage before it starts, as a returning user's are; the version file GitHub would give is answered here, on this
 * machine (nothing is sent out).
 *
 *   npm run build && npx vite preview --port 5179 &   node tests/browser/wishes23.real.mjs
 */
import { open, start, suite, click, clickAt, drag, sleep, check, URL as APP } from "./lib.mjs";

const t = suite("wishes23");
const KEY = "supergeometry.settings.v1";
const away = (u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href);

async function page(init) {
  const D = await open({ url: "about:blank", init });
  // The version file: a newer one than this, answered here.
  await D.context.route(/raw\.githubusercontent\.com\/.*latest\.json/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ version: "99.0.0.0", zip: "x.zip", notes: { en: ["test"], pl: ["test"] } }) }));
  await D.context.route((u) => away(u) && !/latest\.json/.test(u.href), (r) => r.abort());
  await D.page.goto(APP, { waitUntil: "load" });
  await D.page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
  await start(D.page);
  t.use(D.page);
  return D;
}
let D = await page();
const P = () => D.page;
const cam = () => P().evaluate(() => { const c = window.sg.app.view.cam; return { d: c.distance, az: c.azimuth, el: c.elevation, t: c.target.toArray() }; });
const same = (a, b) => Math.abs(a.az - b.az) < 1e-3 && Math.abs(a.el - b.el) < 1e-3 && Math.abs(a.d - b.d) < 1e-3 * Math.max(1, b.d) && Math.hypot(...a.t.map((v, i) => v - b.t[i])) < 1e-3;
const dopasuj = async () => {
  await click(P(), P().locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(1200);
};
async function box() {
  await click(P(), P().locator("button.sn-word:visible", { hasText: /^\s*Utwórz/ }).first());
  await sleep(350);
  await click(P(), P().locator("button.sn-word:visible", { hasText: /^\s*Bryły podstawowe/ }).first());
  await sleep(350);
  await click(P(), P().locator("button.sn-word:visible", { hasText: /^\s*Prostopadłościan/ }).first());
  await sleep(500);
  await click(P(), P().locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await P().evaluate(() => window.sg.idle(30000));
  await dopasuj();
}
const w2s = (x, y, z) =>
  P().evaluate(([x, y, z]) => {
    const c = window.sg.app.view.cam;
    const cm = c.ortho ? c.orthoCam : c.persp;
    cm.updateMatrixWorld();
    const v = cm.position.clone().set(x, y, z).project(cm);
    const r = document.querySelector("canvas#view").getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }, [x, y, z]);
/** Where on the screen the middle of the box's face that looks along n is. */
async function faceAt(n) {
  const c = await P().evaluate((n) => {
    const b = window.sg.bodies()[0];
    if (!b) return null;
    const v = (p) => (Array.isArray(p) ? p : [p.x, p.y, p.z]);
    const f = window.sg.faces(b.id).find((f) => f.normal && v(f.normal).every((x, i) => Math.abs(x - n[i]) < 1e-3));
    return f ? v(f.center) : null;
  }, n);
  check(c, `no face facing ${n}`);
  return w2s(c[0], c[1], c[2]);
}
const topBtn = (name) => P().locator("button.text-btn:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first();
async function settingsOn(tab) {
  if (!(await P().locator(".app-settings:visible").count())) {
    await click(P(), topBtn("Więcej"));
    await sleep(350);
    await click(P(), P().locator(".menu button:visible", { hasText: /^\s*Ustawienia aplikacji/ }).first());
    await sleep(500);
  }
  await click(P(), P().locator(".app-settings .aps-tab:visible", { hasText: new RegExp(`^\\s*${tab}\\s*$`) }).first());
  await sleep(300);
}
const closeSettings = async () => {
  const x = P().locator(".app-settings .library-close:visible").first();
  if (await x.count()) await click(P(), x).catch(() => {});
  await sleep(250);
};
const row = (re) => P().locator(".app-settings .pop-row:visible", { hasText: re }).first();
const isOn = (r) => r.evaluate((e) => !!e.querySelector(".on, input:checked") || e.classList.contains("on"));
const shown = (sel) => P().evaluate((s) => [...document.querySelectorAll(s)].some((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" && !e.closest("[hidden]")), sel);

await t.step(1, "The wheel pressed twice on the view: fitted as Dopasuj (F) fits it, after the view was turned", async () => {
  await box();
  const c = await P().locator("canvas#view").boundingBox();
  // Turned (a right drag), moved (a wheel drag) and zoomed (the wheel).
  await drag(P(), c.x + c.width * 0.3, c.y + c.height * 0.5, c.x + c.width * 0.55, c.y + c.height * 0.35, { button: "right" });
  const panAway = async () => {
    await drag(P(), c.x + c.width * 0.6, c.y + c.height * 0.6, c.x + c.width * 0.75, c.y + c.height * 0.72, { button: "middle" });
    await P().mouse.move(c.x + c.width * 0.5, c.y + c.height * 0.5);
    await P().mouse.wheel(0, 600);
    await sleep(600);
  };
  await panAway();
  const away1 = await cam();
  // Twice, quickly, in one place (on empty space, away from the box).
  const x = c.x + c.width * 0.1, y = c.y + c.height * 0.85;
  await clickAt(P(), x, y, { button: "middle" });
  await sleep(120);
  await clickAt(P(), x, y, { button: "middle", steps: 1 });
  await sleep(1400);
  const after = await cam();
  // The same view moved away again, and Dopasuj: where it puts the view.
  await panAway();
  await dopasuj();
  const fitted = await cam();
  // Once only: nothing (a single press of the wheel does not fit).
  await panAway();
  const before1 = await cam();
  await clickAt(P(), x, y, { button: "middle" });
  await sleep(900);
  const once = await cam();
  check(!same(away1, fitted), "the view was not moved away first");
  check(same(after, fitted), `not fitted: ${JSON.stringify(after)} vs ${JSON.stringify(fitted)} (before ${JSON.stringify(away1)})`);
  check(same(once, before1), "a single press moved the view");
  return `turned away, then the wheel pressed twice: as Dopasuj (azimuth ${after.az.toFixed(3)}, distance ${after.d.toFixed(1)}); one press: no change`;
});

await t.step(2, "Settings › Ekran › Klawiatura numeryczna także przy myszy: off - no numpad on a mouse click in Extrude's box; on - it opens", async () => {
  // (A fresh page: the view as it comes, the box's top face in sight.)
  await D.browser.close();
  D = await page();
  await box();
  const extrudeBox = async () => {
    // The box's top face picked; E.
    const top = await faceAt([0, 0, 1]);
    await clickAt(P(), top.x, top.y);
    await sleep(500);
    await P().keyboard.press("e");
    await sleep(700);
    // (It asks for the face when the pick did not stay: tapped once more.)
    if (await P().locator("button:visible", { hasText: /kliknij model/ }).count()) {
      await clickAt(P(), top.x, top.y);
      await sleep(700);
    }
    const input = P().locator(".dim-widget input:visible").first();
    if (!(await input.count())) await P().screenshot({ path: "test-shots/wishes23-extrude.png" });
    check(await input.count(), "no value box on the model after E");
    await click(P(), input);
    await sleep(500);
    const pad = await shown(".numpad");
    await P().keyboard.press("Escape");
    await sleep(200);
    await P().keyboard.press("Escape");
    await sleep(300);
    return pad;
  };
  await settingsOn("Ekran");
  const main = row(/^\s*Klawiatura numeryczna na ekranie/);
  if (!(await isOn(main))) await click(P(), main);
  const r = row(/Klawiatura numeryczna także przy myszy/);
  check(await r.count(), "no 'with a mouse too' row");
  const lit0 = await isOn(r);
  await closeSettings();
  const on0 = await extrudeBox();
  await settingsOn("Ekran");
  await click(P(), row(/Klawiatura numeryczna także przy myszy/));
  const off = !(await isOn(row(/Klawiatura numeryczna także przy myszy/)));
  const kept = await P().evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}").numpadMouse, KEY);
  await closeSettings();
  const off1 = await extrudeBox();
  await settingsOn("Ekran");
  await click(P(), row(/Klawiatura numeryczna także przy myszy/));
  await closeSettings();
  const on1 = await extrudeBox();
  check(lit0 && on0, `as it comes: lit ${lit0}, pad ${on0}`);
  check(off && kept === false && !off1, `off: ${off}, kept ${kept}, pad ${off1}`);
  check(on1, "on again: no pad");
  return "as it comes: on, the pad opens on a mouse click; off (kept): none - the keyboard types; on again: the pad";
});

await t.step(3, "3D printing & slicer: a tab of App settings and a page of the gear; no longer in Units & grid", async () => {
  await settingsOn("Druk 3D");
  const txt = (await P().locator(".app-settings .aps-body").innerText()).replace(/\s+/g, " ");
  await closeSettings();
  await click(P(), P().locator('button.right-btn[data-right="settings"]').first());
  await sleep(400);
  const navs = await P().locator("#popover .pop-nav:visible").allInnerTexts();
  await click(P(), P().locator("#popover .pop-nav:visible", { hasText: /^\s*Druk 3D i slicer/ }).first());
  await sleep(400);
  const page2 = (await P().locator("#popover").innerText()).replace(/\s+/g, " ");
  await click(P(), P().locator("#popover .pop-back:visible").first());
  await sleep(300);
  await click(P(), P().locator("#popover .pop-nav:visible", { hasText: /^\s*Jednostki i siatka/ }).first());
  await sleep(400);
  const units = (await P().locator("#popover").innerText()).replace(/\s+/g, " ");
  await P().keyboard.press("Escape");
  for (const w of [/Luz między/, /STL/, /slicer/i, /Komputer w tej sieci/]) {
    check(w.test(txt), `the tab has no ${w}: ${txt.slice(0, 200)}`);
    check(w.test(page2), `the gear's page has no ${w}`);
    check(!w.test(units), `Units & grid still has ${w}`);
  }
  check(navs.some((n) => /Druk 3D i slicer/.test(n)), `gear: ${navs.join(" | ")}`);
  return `tab "Druk 3D" and the gear's "Druk 3D i slicer": play, STL, slicer, computer in this network; Units & grid: units, grid, degrees only`;
});

await t.step(4, "Ribbon on, a newer version on GitHub: Aktualizuj on the top bar lit, Więcej not", async () => {
  await D.browser.close();
  D = await page(() => {
    const k = "supergeometry.settings.v1";
    if (!localStorage.getItem("sg-test-once")) {
      localStorage.setItem("sg-test-once", "1");
      const s = JSON.parse(localStorage.getItem(k) ?? "{}");
      localStorage.setItem(k, JSON.stringify({ ...s, ribbon: true }));
    }
  });
  // (The app asks GitHub 8 s after it starts.)
  await P().waitForFunction(() => document.body.classList.contains("update-pending"), null, { timeout: 20000 });
  await sleep(500);
  await P().screenshot({ path: "test-shots/wishes23-ribbon.png" });
  const r = await P().evaluate(() => {
    const up = document.querySelector('.rb-x[data-of="m-update"]');
    const more = document.getElementById("more-btn");
    const bg = (e) => (e && e.getClientRects().length && !e.closest("[hidden]") ? getComputedStyle(e).backgroundColor : null);
    const accent = getComputedStyle(document.body).getPropertyValue("--accent").trim();
    return { up: bg(up), more: bg(more), upText: up?.textContent?.trim(), accent, out: document.body.classList.contains("rb-update-out") };
  });
  const lit = (c) => !!c && c !== "rgba(0, 0, 0, 0)" && c !== "transparent";
  check(r.out && lit(r.up), `Aktualizuj not lit: ${JSON.stringify(r)}`);
  check(!lit(r.more) || r.more === null, `Więcej lit as well: ${JSON.stringify(r)}`);
  return `Aktualizuj (${r.upText}) ${r.up}; Więcej ${r.more ?? "not shown"}`;
});

const failed = t.finish([]);
await D.browser.close();
process.exit(failed ? 1 : 0);
