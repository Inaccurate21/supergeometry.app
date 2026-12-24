/**
 * Second round of tests, batch 3 (TESTY-2.md, items 101-150): every option of More › App settings. For each: the
 * change does what it says (seen in the app: the view, the bars, the windows - the app's state is only read), it is
 * still set after the page is loaded again, and its words are Polish.
 *
 * A computer's page (1600 x 900, mouse and keyboard) for most; a tablet's (1280 x 800, fingers and a pen - touch.mjs)
 * for the rows of touch and pen and the interface size, which only a touch screen has. Nothing leaves the machine:
 * every request to another host is stopped and counted (the diagnostics report's "Send" among them).
 *
 *   node tests/browser/settings-03.real.mjs            (SG_ONLY=105,118 runs those items alone)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open, start, suite, click, clickAt, drag, sleep, check, SHOTS, URL as APP } from "./lib.mjs";
import { openTouch, TABLET } from "./touch.mjs";

const ONLY = (process.env.SG_ONLY ?? "").split(",").filter(Boolean).map(Number);
const t = suite("settings-03");
const results = [];
const KEY = "supergeometry.settings.v1";

// ------------------------------------------------------------------------------------------------ Polish
// Names that are the same in both languages, or meant to stay as they are: the programs a mouse can work like, the
// pen's and the phone's makers' names, keys, file kinds, the language's own name ("Język (Language)", "English").
const NAMES = /S Pen|Air actions|Air command|superGeometry(\.app)?|Onshape|Tinkercad|Fusion|Inventor|Revit|AutoCAD|SolidWorks|Solid Edge|Creo|Blender|SketchUp|\bNX\b|CATIA|FreeCAD|Rhino|AMOLED|\(Language\)|English|Polski|Android|Bluetooth|Samsung|OSNAP|\bSTL\b|Ctrl|Shift|Alt|Enter|Esc|\bTab\b|\.txt|\.json|GitHub|\bv?\d+(\.\d+)+/g;
// English words a Polish window should not have (whole words; Polish ones that look alike - "to", "on", "menu",
// "log" - are not in the list).
// (Whole words by letters, Polish ones too: "przeglą-darkę" holds no "dark".)
const EN = new RegExp(`(?<!\\p{L})(${"the|and|tap|with|from|of|its|it|is|or|off|show|pen|button|screen|press|while|when|settings|grid|size|lock|wheel|zoom|mouse|touch|hold|drag|undo|redo|none|nothing|search|radial|save|load|file|copy|share|clear|report|update|version|open|close|back|custom|default|changed|keyboard|shortcuts|minute|minutes|every|left|right|middle|moves|turns|picks|draws|once|smaller|bigger|light|dark|black|blue|green|red|theme|language|accent|colour|errors|send|sending|sent"})(?!\\p{L})`, "iu");
const PL_WORDS = new Set(
  Object.values(JSON.parse(readFileSync(new URL("../../src/i18n/pl.json", import.meta.url), "utf8")))
    .flatMap((v) => String(v).split(/[^\p{L}]+/u))
    .filter((w) => w.length > 2),
);
/** The words of what `sel` shows now (texts, titles, placeholders), and the English found in them ("" if none). */
async function polish(page, sel) {
  const r = await page.evaluate((sel) => {
    const vis = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
    const out = [];
    for (const host of document.querySelectorAll(sel)) {
      if (!vis(host)) continue;
      out.push(host.innerText);
      for (const e of host.querySelectorAll("[title], [placeholder], [aria-label]")) if (vis(e)) out.push(e.getAttribute("title") ?? "", e.getAttribute("placeholder") ?? "", e.getAttribute("aria-label") ?? "");
    }
    return { text: out.join(" | ").replace(/\s+/g, " ").trim(), missed: globalThis.sgUntranslated?.() ?? [] };
  }, sel);
  const text = r.text.replace(NAMES, " ");
  const m = EN.exec(text);
  // (Texts the app could not put into Polish, on the screen now - all their words not Polish ones, names left out.)
  const words = (w) => w.replace(NAMES, " ").split(/[^\p{L}]+/u).filter((x) => x.length > 2);
  const left = r.missed.filter((w) => w.length > 3 && r.text.includes(w) && words(w).length && !words(w).every((x) => PL_WORDS.has(x)));
  return { text: r.text, english: m ? `"${m[0]}" in: …${text.slice(Math.max(0, m.index - 40), m.index + 50)}…` : left.length ? `not translated: ${left.join(" / ")}` : "" };
}
const polishOk = async (page, sel, what) => {
  const p = await polish(page, sel);
  check(!p.english, `${what}: English - ${p.english}`);
  return p.text;
};

// ------------------------------------------------------------------------------------------------ the computer
let D = null;
const blocked = [];
/** Another host than the app's (the font the touch pages use, Roboto, is fetched as in batches 1-2: a font, nothing sent). */
const away = (u) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u.href) && !/^(data|blob|about):/.test(u.href) && !/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u.href);
const stop = (r) => (blocked.push(r.request().url()), r.abort());
/** The page's errors, less those of the requests stopped here (the app asks GitHub for a newer version). */
const own = (list) => list.filter((e) => !/net::ERR_FAILED/.test(e));
/** A computer's page of the app, its start window closed; requests to other hosts stopped (and noted). */
async function desk() {
  if (D) await D.browser.close();
  D = await open({ url: "about:blank" });
  await D.context.route(away, stop);
  await D.context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(APP).origin });
  await D.page.goto(APP, { waitUntil: "load" });
  await begin(D.page);
  t.use(D.page);
  seen = 0;
}
let seen = 0;
const P = () => D.page;
/** The start window closed (after the animated start has gone: a click on that only ends it). */
async function begin(page = P()) {
  await page.waitForSelector(".library-close", { state: "visible", timeout: 30000 });
  await page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
  await sleep(300);
  await start(page);
}
/** The settings as kept on this device (read, never written). */
const kept = (page = P()) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}"), KEY);
const st = (page = P()) => page.evaluate(() => { const s = window.sg.state(); return { tool: s.tool, steps: s.steps, selection: s.selection, toasts: (s.toasts ?? []).map((x) => x.text ?? String(x)), bodies: s.bodies.length }; });
const cam = (page = P()) => page.evaluate(() => { const c = window.sg.app.view.cam; return { d: c.distance, az: c.azimuth, el: c.elevation, t: c.target.toArray() }; });
const turned = (a, b) => Math.abs(a.az - b.az) > 1e-3 || Math.abs(a.el - b.el) > 1e-3;
const moved = (a, b) => Math.hypot(...a.t.map((v, i) => v - b.t[i]));
/** The message shown at the bottom now (as it reads on the screen, in Polish). */
const toastText = (page = P()) => page.evaluate(() => { const t = document.querySelector("#toast"); return t && !t.hidden && t.getClientRects().length ? t.innerText.replace(/\s+/g, " ").trim() : ""; });
/** The page loaded again (as the app is started again), its start window closed. */
async function reload(page = P()) {
  await page.reload({ waitUntil: "load" });
  await begin(page);
  await sleep(600);
}
const topBtn = (name, page = P()) => page.locator("button.text-btn:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first();
/** More › App settings, on the tab named. */
async function settingsOn(tab, page = P()) {
  if (!(await page.locator(".app-settings:visible").count())) {
    await click(page, topBtn("Więcej", page));
    await sleep(350);
    await click(page, page.locator(".menu button:visible", { hasText: /^\s*Ustawienia aplikacji/ }).first());
    await sleep(500);
  }
  if (tab) {
    await click(page, page.locator(".app-settings .aps-tab:visible", { hasText: new RegExp(`^\\s*${tab}\\s*$`) }).first());
    await sleep(300);
  }
}
const closeSettings = async (page = P()) => {
  const x = page.locator(".app-settings .library-close:visible").first();
  if (await x.count()) await click(page, x).catch(() => {});
  await sleep(250);
};
const BODY = ".app-settings .aps-body";
/** A row of the settings window by the words it starts with. */
const row = (label, page = P()) => page.locator(`${BODY} .pop-row:visible, ${BODY} .seg-setting:visible`, { hasText: new RegExp(`^\\s*${label}`) }).first();
const nav = (label, page = P()) => page.locator(`${BODY} .pop-nav:visible`, { hasText: new RegExp(`^\\s*${label}`) }).first();
const backRow = (page = P()) => page.locator(`${BODY} .pop-back:visible`).first();
const isOn = (loc) => loc.evaluate((e) => e.classList.contains("on") || e.classList.contains("active"));
/** A choice of a row of buttons side by side (its label, the button's words). */
const seg = (label, choice, page = P()) => row(label, page).locator(".seg-btn", { hasText: new RegExp(`^\\s*${choice}\\s*$`) }).first();
const segNow = (label, page = P()) => row(label, page).locator(".seg-btn.on").first().innerText().then((s) => s.trim());

/** The body everything is tried on: a box from Create › Basic solids, the view fitted to it. */
async function box(page = P()) {
  if ((await st(page)).bodies) return fit(page);
  await click(page, page.locator("button.sn-word:visible", { hasText: /^\s*Utwórz/ }).first());
  await sleep(350);
  await click(page, page.locator("button.sn-word:visible", { hasText: /^\s*Bryły podstawowe/ }).first());
  await sleep(350);
  await click(page, page.locator("button.sn-word:visible", { hasText: /^\s*Prostopadłościan/ }).first());
  await sleep(500);
  await click(page, page.locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await sleep(1800);
  await fit(page);
}
const fit = async (page = P()) => {
  await click(page, page.locator("button.right-btn:visible", { hasText: "Dopasuj" }).first());
  await sleep(1100);
};
const w2s = (x, y, z, page = P()) =>
  page.evaluate(([x, y, z]) => {
    const c = window.sg.app.view.cam;
    const cm = c.ortho ? c.orthoCam : c.persp;
    cm.updateMatrixWorld();
    const v = cm.position.clone().set(x, y, z).project(cm);
    const r = document.querySelector("canvas#view").getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }, [x, y, z]);
/** The middle of a face of the first body whose normal is `n` (read off the body), on the screen. */
async function faceAt(n, page = P()) {
  const c = await page.evaluate((n) => {
    const b = window.sg.bodies()[0];
    if (!b) return null;
    const v = (p) => (Array.isArray(p) ? p : [p.x, p.y, p.z]);
    const f = window.sg.faces(b.id).find((f) => f.normal && v(f.normal).every((x, i) => Math.abs(x - n[i]) < 1e-3));
    return f ? v(f.center) : null;
  }, n);
  check(c, `no face facing ${n}`);
  return w2s(c[0], c[1], c[2], page);
}
/** A point of the view with nothing on it. */
const EMPTY = async (page = P()) => {
  const p = await page.evaluate(() => {
    for (const [fx, fy] of [[0.8, 0.72], [0.25, 0.72], [0.8, 0.3], [0.3, 0.3], [0.6, 0.8]]) {
      const x = innerWidth * fx, y = innerHeight * fy;
      if (document.elementFromPoint(x, y)?.id === "view") return { x, y };
    }
    return null;
  });
  check(p, "no empty bit of the view");
  return p;
};
const shown = (sel, page = P()) => page.evaluate((sel) => [...document.querySelectorAll(sel)].some((e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden"), sel);
const calm = async (page = P()) => {
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("Escape");
    await sleep(120);
  }
  await page.mouse.move(1380, 760);
  await sleep(150);
};

// ------------------------------------------------------------------------------------------------ the tablet
let T = null;
/** A tablet's page of the app (fingers and pen), its start window closed by a finger. */
async function tablet() {
  if (T) return T;
  T = await openTouch({ view: TABLET, url: "about:blank" });
  await T.context.route(away, stop);
  await T.page.goto(APP, { waitUntil: "load" });
  await tStart();
  return T;
}
async function tStart() {
  // (Roboto, as on the owner's tablet, in place before anything is measured or tapped.)
  await T.page.evaluate(() => document.fonts.ready).catch(() => {});
  await T.page.waitForSelector(".library-close", { state: "visible", timeout: 30000 });
  await sleep(700);
  await tTapAny(T.page.locator(".library-close").first());
  const ask = T.page.locator(".tutorial-ask button").first();
  try {
    await ask.waitFor({ state: "visible", timeout: 2500 });
    await tTapAny(ask);
  } catch {
    // (Asked once only.)
  }
  await sleep(400);
}
const tReload = async () => {
  await T.page.reload({ waitUntil: "load" });
  await tStart();
  await sleep(500);
};
/** A row of the settings window brought into sight by a finger's swipe in its list (as pen-02's reach). */
async function reach(loc) {
  for (let i = 0; i < 10; i++) {
    const r = await loc.evaluate((el) => {
      let s = el.parentElement;
      while (s && !(s.scrollHeight > s.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement;
      const b = el.getBoundingClientRect();
      const v = (s ?? el.closest(".app-settings") ?? document.body).getBoundingClientRect();
      return { top: b.top, bottom: b.bottom, vt: Math.max(0, v.top), vb: Math.min(innerHeight, v.bottom), x: v.left + v.width / 2 };
    });
    if (r.top >= r.vt && r.bottom <= r.vb - 2) return;
    const up = r.bottom > r.vb - 2;
    const a = r.vt + (r.vb - r.vt) * 0.75, b = r.vt + (r.vb - r.vt) * 0.25;
    await T.swipe(r.x, up ? a : b, r.x, up ? b : a, { steps: 10, wait: 30 });
    await sleep(500);
  }
}
/**
 * A finger's tap on an element of a page drawn bigger or smaller (Interface size): touch.mjs checks against the
 * screen at 100%; here against the page's own visible width. Checked to be what is under the finger first.
 */
async function tTapAny(loc) {
  await loc.waitFor({ state: "visible", timeout: 5000 });
  const b = await loc.boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  const hit = await loc.evaluate((el, [px, py]) => {
    const top = document.elementFromPoint(px, py);
    return { ok: !!top && (top === el || el.contains(top)), w: visualViewport.width, top: top ? top.className : "nothing" };
  }, [x, y]);
  if (x > hit.w || !hit.ok) throw new Error(`a tap at (${x.toFixed(0)}, ${y.toFixed(0)}) on a page ${Math.round(hit.w)} px wide lands on ${hit.top}`);
  await T.tapAt(x, y);
}
const tTap = async (loc) => {
  await reach(loc);
  await T.tap(loc);
};
async function tSettings(tab) {
  const p = T.page;
  if (!(await p.locator(".app-settings:visible").count())) {
    await tTapAny(topBtn("Więcej", p));
    await sleep(400);
    await tTapAny(p.locator(".menu button:visible", { hasText: /^\s*Ustawienia aplikacji/ }).first());
    await sleep(600);
  }
  if (tab) {
    await tTapAny(p.locator(".app-settings .aps-tab:visible", { hasText: new RegExp(`^\\s*${tab}\\s*$`) }).first());
    await sleep(350);
  }
}
const tClose = async () => {
  const x = T.page.locator(".app-settings .library-close:visible").first();
  if (await x.count()) await tTapAny(x).catch(() => {});
  await sleep(300);
};
/** A setting of a row of buttons, tapped by a finger; what is lit read back. */
async function tSeg(tab, label, choice) {
  await tSettings(tab);
  const b = seg(label, choice, T.page);
  await tTap(b);
  await sleep(250);
  check(await isOn(b), `${label}: ${choice} is not lit`);
}

// ------------------------------------------------------------------------------------------------ items
let tabletItem = false;
async function item(nr, name, fn, o = {}) {
  // (o.allow: page errors this item makes on purpose in the test's surroundings - the report posted to a server that is not there.)
  if (ONLY.length && !ONLY.includes(nr)) return;
  tabletItem = !!o.tablet;
  if (o.tablet) {
    await tablet();
    t.use(T.page);
  } else {
    if (!D) await desk();
    t.use(D.page);
  }
  const pg = () => (o.tablet ? T?.page : D?.page);
  const errs0 = (o.tablet ? T.errors : D.errors).length;
  let note = "";
  const ok = await t.step(`${nr}`, name, async () => {
    try {
      note = (await fn()) ?? "";
    } catch (e) {
      await pg()?.screenshot({ path: join(SHOTS, `settings-03-fail-${nr}.png`) }).catch(() => {});
      throw e;
    } finally {
      // (A failed item must not leave the window open over the next ones.)
      if (o.tablet) await (T ? tClose() : Promise.resolve()).catch(() => {});
      else await closeSettings().catch(() => {});
    }
    const errs = own((o.tablet ? T.errors : D.errors).slice(errs0)).filter((e) => !(o.allow && o.allow.test(e)));
    check(!errs.length, `page errors: ${errs.join("; ").slice(0, 300)}`);
    return note;
  });
  results.push({ nr, name, ok, note });
  // (After a failure the page may be anything - in English, a window open: the next items start on a fresh one, its
  // settings as the app comes.)
  if (!ok && !o.tablet) await desk();
  if (!ok && o.tablet && T) {
    await T.browser.close();
    T = null;
  }
  t.use(D?.page ?? T?.page);
}

// =============================================================================================== Ekran
await item(101, "Ekran › Rozmiar interfejsu: − i + zmieniają skalę, 100% wraca; zostaje po ponownym uruchomieniu; pasek górny przy powiększeniu", async () => {
  await tSettings("Ekran");
  const p = T.page;
  const scale = () => p.evaluate(() => /initial-scale=([\d.]+)/.exec(document.querySelector('meta[name="viewport"]').content)?.[1] ?? null);
  const val = async () => {
    const r = row("Rozmiar interfejsu", p);
    await reach(r);
    return (await r.locator(".scale-value").innerText()).trim();
  };
  const press = async (sign) => {
    const r = row("Rozmiar interfejsu", p);
    await reach(r);
    await tTapAny(r.locator(".scale-btn", { hasText: sign }));
    await sleep(500);
  };
  check((await val()) === "100%" && (await scale()) === "1", `as the app comes: ${await val()}, the page's scale ${await scale()}`);
  await press("−");
  await press("−");
  const small = await val();
  check(small === "80%" && (await scale()) === "0.8", `after − twice: ${small}, the scale ${await scale()}`);
  await tClose();
  await tReload();
  check((await scale()) === "0.8", `after a reload the page's scale is ${await scale()}`);
  await tSettings("Ekran");
  check((await val()) === "80%", `after a reload the row reads ${await val()}`);
  const titles = await row("Rozmiar interfejsu", p).evaluate((e) => [...e.querySelectorAll("[title]")].map((b) => b.title).join(" / "));
  await polishOk(p, BODY, "Ekran");
  // The value tapped: as the app came.
  const r = row("Rozmiar interfejsu", p);
  await reach(r);
  await tTapAny(r.locator(".scale-value"));
  await sleep(500);
  check((await val()) === "100%" && (await scale()) === "1", `the value tapped: ${await val()}, the scale ${await scale()}`);
  // (Changed 21.12, approved: + is turned back when the top bar would no longer fit - More, the only way back to this
  // setting, would be off the screen. On this tablet's screen it does not fit at 110%, so + says so and stays at
  // 100%. Before, the test wanted 110% and then checked the bar.)
  const said = () => p.evaluate(() => document.body.innerText.includes("Większy rozmiar nie mieści się na tym ekranie"));
  await press("+");
  // (Turned back 0.4 s after the press.)
  await sleep(600);
  const big = await val();
  const told = await said();
  const bar = await p.evaluate(() => {
    const w = visualViewport.width;
    return [...document.querySelectorAll("button.text-btn")].filter((b) => b.getClientRects().length && b.closest("#topbar")).map((b) => ({ t: b.innerText.trim(), off: b.getBoundingClientRect().right > w + 1 })).filter((b) => b.off).map((b) => b.t);
  });
  const w = await p.evaluate(() => Math.round(visualViewport.width));
  check(big === "100%" && told, `after + on a screen the bar does not fit at 110%: ${big}, told so: ${told}`);
  check(!bar.length, `the page is ${w} px wide and the top bar's ${bar.join(", ")} are off the screen: More cannot be tapped, so this setting cannot be reached to undo it`);
  // (The page is left at 100% - + was turned back - so the next tablet items go on with it. Closing it here, as when
  // it ended at 110%, left the item's own check of page errors nothing to read.)
  return `−: 90%, 80% (the page's scale 0.8), kept after a reload; the value tapped: 100%; +: turned back with a word (the top bar would not fit), the bar all on the screen. Titles: ${titles}`;
}, { tablet: true });

await item(102, "Ekran › Motyw › Jasny: jasny wygląd po ponownym starcie, zostaje", async () => {
  await settingsOn("Ekran");
  await click(P(), nav("Motyw"));
  await sleep(300);
  await polishOk(P(), BODY, "Motyw");
  const bg0 = await P().evaluate(() => getComputedStyle(document.body).backgroundColor);
  await Promise.all([P().waitForEvent("load", { timeout: 20000 }), click(P(), row("Jasny"))]);
  await begin(P());
  const th = await P().evaluate(() => document.documentElement.dataset.theme);
  const view = await P().evaluate(() => "#" + window.sg.app.view.scene.background.getHexString());
  check(th === "light" && view === "#eef0f3", `theme ${th}, the view's background ${view}`);
  await reload();
  const th2 = await P().evaluate(() => document.documentElement.dataset.theme);
  check(th2 === "light", `after a reload: ${th2}`);
  await settingsOn("Ekran");
  await click(P(), nav("Motyw"));
  check(await isOn(row("Jasny")), "Jasny is not lit after a reload");
  return `the app started again in it: data-theme light, the view's background #eef0f3 (was a dark page, ${bg0}); kept after another reload, lit in the list`;
});

await item(103, "Ekran › Motyw › Czarny (AMOLED) i powrót do Ciemny", async () => {
  await settingsOn("Ekran");
  await click(P(), nav("Motyw"));
  await Promise.all([P().waitForEvent("load", { timeout: 20000 }), click(P(), row("Czarny"))]);
  await begin(P());
  const th = await P().evaluate(() => document.documentElement.dataset.theme);
  const view = await P().evaluate(() => "#" + window.sg.app.view.scene.background.getHexString());
  check(th === "amoled" && view === "#000000", `theme ${th}, background ${view}`);
  await reload();
  check((await P().evaluate(() => document.documentElement.dataset.theme)) === "amoled", "not kept after a reload");
  await settingsOn("Ekran");
  await click(P(), nav("Motyw"));
  await Promise.all([P().waitForEvent("load", { timeout: 20000 }), click(P(), row("Ciemny"))]);
  await begin(P());
  const th3 = await P().evaluate(() => document.documentElement.dataset.theme);
  const v3 = await P().evaluate(() => "#" + window.sg.app.view.scene.background.getHexString());
  check(th3 === "dark" && v3 === "#2b2d31", `back to Ciemny: ${th3}, ${v3}`);
  return "Czarny: data-theme amoled, the view's background #000000, kept after a reload; Ciemny again: #2b2d31";
});

await item(104, "Ekran › Motyw › Kolor akcentu: od razu, bez przeładowania; zostaje", async () => {
  await settingsOn("Ekran");
  await click(P(), nav("Motyw"));
  const sw = P().locator(`${BODY} .accent-sw`);
  const n = await sw.count();
  const labels = await sw.evaluateAll((l) => l.map((b) => b.title));
  await click(P(), sw.nth(2));
  await sleep(300);
  const acc = await P().evaluate(() => document.documentElement.style.getPropertyValue("--accent"));
  check(acc === "#27b46e", `--accent after the third swatch: "${acc}"`);
  check(await sw.nth(2).evaluate((e) => e.classList.contains("on")), "the swatch is not marked");
  const lit = await P().evaluate(() => getComputedStyle(document.querySelector(".aps-tab.on")).color);
  await polishOk(P(), BODY, "Kolor akcentu");
  await closeSettings();
  await reload();
  const acc2 = await P().evaluate(() => document.documentElement.style.getPropertyValue("--accent"));
  check(acc2 === "#27b46e", `after a reload: "${acc2}"`);
  await settingsOn("Ekran");
  await click(P(), nav("Motyw"));
  await click(P(), P().locator(`${BODY} .accent-sw`).nth(0));
  const acc3 = await P().evaluate(() => document.documentElement.style.getPropertyValue("--accent"));
  check(acc3 === "", `back to blue: "${acc3}"`);
  return `${n} colours (${labels.join(", ")}); Zielony: --accent #27b46e at once, the lit tab's text ${lit}; kept after a reload; Niebieski: back as the app came`;
});

await item(105, "Ekran › Język › English: aplikacja po angielsku, zostaje; powrót do Polski", async () => {
  await settingsOn("Ekran");
  await click(P(), nav("Język"));
  const pl = await P().locator(`${BODY}`).innerText();
  await Promise.all([P().waitForEvent("load", { timeout: 20000 }), click(P(), row("English"))]);
  await begin(P());
  await sleep(500);
  const top = await P().evaluate(() => [...document.querySelectorAll("button.text-btn")].filter((b) => b.getClientRects().length).map((b) => b.innerText.trim()).join(" "));
  check(/\bFile\b/.test(top) && /\bMore\b/.test(top), `the top bar: ${top}`);
  await reload();
  const top2 = await P().evaluate(() => [...document.querySelectorAll("button.text-btn")].filter((b) => b.getClientRects().length).map((b) => b.innerText.trim()).join(" "));
  check(/\bFile\b/.test(top2), `after a reload: ${top2}`);
  // Back by the English window's words.
  await click(P(), topBtn("More"));
  await sleep(350);
  await click(P(), P().locator(".menu button:visible", { hasText: /^\s*App settings/ }).first());
  await sleep(500);
  await click(P(), P().locator(".app-settings .aps-tab:visible", { hasText: /^\s*Screen\s*$/ }).first());
  await click(P(), nav("Language"));
  await Promise.all([P().waitForEvent("load", { timeout: 20000 }), click(P(), row("Polski"))]);
  await begin(P());
  const top3 = await P().evaluate(() => [...document.querySelectorAll("button.text-btn")].filter((b) => b.getClientRects().length).map((b) => b.innerText.trim()).join(" "));
  check(/\bPlik\b/.test(top3) && /Więcej/.test(top3), `back in Polish: ${top3}`);
  return `English: the app started again in it (top bar: ${top.replace(/\s+/g, " ")}), kept after a reload; Polski: ${top3.replace(/\s+/g, " ")}. The page says: ${pl.replace(/\s+/g, " ").slice(0, 60)}`;
});

/** The Extrude tool on the box's top face, its distance box clicked: what shows. */
async function extrudeBox() {
  const top = await faceAt([0, 0, 1]);
  await clickAt(P(), top.x, top.y);
  await sleep(500);
  await P().keyboard.press("e");
  await sleep(900);
  const input = P().locator(".dim-widget input:visible").first();
  check(await input.count(), "no value box on the model after E");
  await click(P(), input);
  await sleep(500);
}
await item(106, "Ekran › Klawiatura numeryczna na ekranie: włączona otwiera się przy polu wartości, wyłączona nie; zostaje", async () => {
  await box();
  const k0 = (await kept()).numpad;
  await extrudeBox();
  const on0 = await shown(".numpad");
  const keys = await P().evaluate(() => [...document.querySelectorAll(".numpad button")].map((b) => b.innerText.trim()).filter(Boolean).join(" "));
  await calm();
  await settingsOn("Ekran");
  const r = row("Klawiatura numeryczna");
  const lit0 = await isOn(r);
  await click(P(), r);
  check(!(await isOn(r)) && (await kept()).numpad === false, "not switched off");
  await closeSettings();
  await reload();
  await settingsOn("Ekran");
  check(!(await isOn(row("Klawiatura numeryczna"))), "on again after a reload");
  await closeSettings();
  await extrudeBox();
  const off = await shown(".numpad");
  await calm();
  await settingsOn("Ekran");
  await click(P(), row("Klawiatura numeryczna"));
  check(await isOn(row("Klawiatura numeryczna")), "not switched on again");
  await closeSettings();
  check(k0 && lit0 && on0 && !off, `as the app comes: ${k0 ? "on" : "off"} (lit ${lit0}), the pad by Extrude's box ${on0 ? "shown" : "none"}; off, after a reload: ${off ? "shown" : "none"}`);
  return `on as the app comes (also on a computer, as set in version 6 of the settings): the pad by Extrude's value box (${keys.slice(0, 40)}…); off, after a reload still off: no pad, the system keyboard; on again`;
});

await item(107, "Ekran › Szybkie przyciski: wyłączone – przy zaznaczonej ścianie ich nie ma; zostaje", async () => {
  await calm();
  await box();
  const top = await faceAt([0, 0, 1]);
  await clickAt(P(), top.x, top.y);
  await sleep(600);
  const n0 = await P().locator(".quick-action:visible").count();
  await calm();
  await settingsOn("Ekran");
  await click(P(), row("Szybkie przyciski"));
  check(!(await isOn(row("Szybkie przyciski"))), "not switched off");
  await closeSettings();
  await reload();
  const top2 = await faceAt([0, 0, 1]);
  await clickAt(P(), top2.x, top2.y);
  await sleep(600);
  const n1 = await P().locator(".quick-action:visible").count();
  const picked = (await st()).selection.length;
  await calm();
  await settingsOn("Ekran");
  check(!(await isOn(row("Szybkie przyciski"))), "on again after a reload");
  await click(P(), row("Szybkie przyciski"));
  await closeSettings();
  const top3 = await faceAt([0, 0, 1]);
  await clickAt(P(), top3.x, top3.y);
  await sleep(600);
  const n2 = await P().locator(".quick-action:visible").count();
  await calm();
  check(n0 > 0 && n1 === 0 && picked === 1 && n2 > 0, `quick buttons: on ${n0}, off (after a reload) ${n1} (picked ${picked}), on again ${n2}`);
  return `on: ${n0} quick buttons by the picked face; off, after a reload: the face picked, no quick buttons; on again: ${n2}`;
});

await item(108, "Ekran › Animowany start: wyłączony – przy starcie bez animacji; zostaje", async () => {
  const splash = async () => {
    await P().reload({ waitUntil: "commit" });
    let seenIt = false;
    for (let i = 0; i < 30; i++) {
      if (await P().evaluate(() => !!document.getElementById("sg-splash")).catch(() => false)) {
        seenIt = true;
        break;
      }
      await sleep(100);
    }
    await begin(P());
    return seenIt;
  };
  const on = await splash();
  await settingsOn("Ekran");
  await click(P(), row("Animowany start"));
  check(!(await isOn(row("Animowany start"))), "not switched off");
  await closeSettings();
  const off = await splash();
  await settingsOn("Ekran");
  const still = !(await isOn(row("Animowany start")));
  await click(P(), row("Animowany start"));
  await closeSettings();
  check(on && !off && still, `the animation at the start: on ${on}, off ${off}; off kept ${still}`);
  return "on: the animated start shows as the page loads; off: none (and the switch still off after it); on again";
});

await item(109, "Ekran › Pokaż zmienne: znaczniki zmiennych na modelu; czy zostaje po ponownym uruchomieniu", async () => {
  await settingsOn("Ekran");
  const r = row("Pokaż zmienne");
  const before = await isOn(r);
  await click(P(), r);
  await sleep(400);
  const on = await P().evaluate(() => window.sg.app.varsOn);
  const lit = await isOn(row("Pokaż zmienne"));
  await closeSettings();
  await reload();
  const after = await P().evaluate(() => window.sg.app.varsOn);
  await settingsOn("Ekran");
  const rowAfter = await isOn(row("Pokaż zmienne"));
  if (rowAfter) await click(P(), row("Pokaż zmienne"));
  check(!before && on && lit, `switched on: was ${before}, the app's tags ${on}, the row lit ${lit}`);
  check(after && rowAfter, `NOT KEPT: after a reload the tags are ${after ? "on" : "off"} and the switch ${rowAfter ? "on" : "off"}`);
  return "on: the variables' tags on; kept after a reload";
});

// =============================================================================================== Sterowanie: mysz
// (Changed 24.12, approved by the owner: the rows are "Układ 1…7" with what the buttons do - no other program's name.)
const PRESETS = [
  ["Układ 1", "default"],
  ["Układ 2", "fusion"],
  ["Układ 3", "solidworks"],
  ["Układ 4", "creo"],
  ["Układ 5", "nx"],
  ["Układ 6", "catia"],
  ["Układ 7", "rhino"],
];
async function preset(name) {
  await settingsOn("Sterowanie");
  await click(P(), nav("Mysz"));
  await sleep(300);
  await click(P(), P().locator(`${BODY} .choice-row`, { hasText: new RegExp(`^\\s*${name}`) }).first());
  await sleep(300);
}
await item(110, "Sterowanie › Mysz › Przyciski myszy: siedem układów, każdy zaznaczony i opisany po polsku; wybrany zostaje", async () => {
  const notes = [];
  for (const [name, id] of PRESETS) {
    await preset(name);
    const lit = await P().locator(`${BODY} .choice-row.active`).innerText();
    const note = await P().locator(`${BODY} .pop-note`).first().innerText();
    check(lit.startsWith(name) && (await kept()).mouse === id, `${name}: lit "${lit}", kept ${(await kept()).mouse}`);
    await polishOk(P(), BODY, `Mysz: ${name}`);
    notes.push(`${name}: ${note.replace(/\s+/g, " ").slice(0, 50)}`);
    await closeSettings();
  }
  await reload();
  await settingsOn("Sterowanie");
  const now = await P().locator(`${BODY} .pop-nav`, { hasText: /^\s*Mysz/ }).innerText();
  await click(P(), nav("Mysz"));
  const lit = await P().locator(`${BODY} .choice-row.active`).innerText();
  check(lit.startsWith("Układ 7"), `after a reload: ${lit}`);
  return `each lit and kept as picked, its note Polish; Układ 7 after a reload (the row says "${now.replace(/\s+/g, " ")}"). ${notes.join("; ")}`;
});

/** A drag on empty view with a button (and keys held): turned, moved or zoomed. */
async function navDrag(button, keys = []) {
  await calm();
  const e = await EMPTY();
  const a = await cam();
  for (const k of keys) await P().keyboard.down(k);
  await drag(P(), e.x, e.y, e.x - 90, e.y - 70, { button, steps: 14 });
  for (const k of keys.reverse()) await P().keyboard.up(k);
  await sleep(400);
  const b = await cam();
  await calm();
  if (turned(a, b)) return "turns";
  if (Math.abs(a.d - b.d) / a.d > 0.02) return "zooms";
  if (moved(a, b) > 0.01) return "moves";
  return "nothing";
}
const NAV = { turns: "obraca", moves: "przesuwa", zooms: "przybliża" };
/** One preset: each drag it names, tried. */
async function tryPreset(name, expect) {
  await preset(name);
  await closeSettings();
  const got = [];
  for (const [what, button, keys, want] of expect) {
    const r = await navDrag(button, [...keys]);
    got.push(`${what}: ${NAV[r] ?? r}`);
    check(r === want, `${name}, ${what}: ${r}, should ${want}`);
  }
  return got.join(", ");
}
await item(111, "Mysz, układ 1: prawy obraca, środkowy przesuwa, Shift/Ctrl + prawy przesuwa", async () =>
  tryPreset("Układ 1", [["prawy", "right", [], "turns"], ["środkowy", "middle", [], "moves"], ["Shift + prawy", "right", ["Shift"], "moves"], ["Ctrl + prawy", "right", ["Control"], "moves"]]));
await item(112, "Mysz, układ 2: Shift + środkowy obraca, środkowy przesuwa, Ctrl + Shift + środkowy przybliża", async () =>
  tryPreset("Układ 2", [["Shift + środkowy", "middle", ["Shift"], "turns"], ["środkowy", "middle", [], "moves"], ["Ctrl + Shift + środkowy", "middle", ["Control", "Shift"], "zooms"]]));
await item(113, "Mysz, układ 3: środkowy obraca, Ctrl + środkowy przesuwa, Shift + środkowy przybliża", async () =>
  tryPreset("Układ 3", [["środkowy", "middle", [], "turns"], ["Ctrl + środkowy", "middle", ["Control"], "moves"], ["Shift + środkowy", "middle", ["Shift"], "zooms"]]));
await item(114, "Mysz, układ 4: środkowy obraca, Shift + środkowy przesuwa, Ctrl + środkowy przybliża", async () =>
  tryPreset("Układ 4", [["środkowy", "middle", [], "turns"], ["Shift + środkowy", "middle", ["Shift"], "moves"], ["Ctrl + środkowy", "middle", ["Control"], "zooms"]]));
await item(115, "Mysz, układ 5: środkowy obraca, Shift + środkowy przesuwa, Ctrl + środkowy przybliża", async () =>
  tryPreset("Układ 5", [["środkowy", "middle", [], "turns"], ["Shift + środkowy", "middle", ["Shift"], "moves"], ["Ctrl + środkowy", "middle", ["Control"], "zooms"]]));
await item(116, "Mysz, układ 6: środkowy przesuwa, Ctrl + środkowy przybliża", async () =>
  tryPreset("Układ 6", [["środkowy", "middle", [], "moves"], ["Ctrl + środkowy", "middle", ["Control"], "zooms"]]));
await item(117, "Mysz, układ 7: prawy obraca, Shift + prawy przesuwa, Ctrl + prawy przybliża; potem z powrotem układ 1", async () => {
  const r = await tryPreset("Układ 7", [["prawy", "right", [], "turns"], ["Shift + prawy", "right", ["Shift"], "moves"], ["Ctrl + prawy", "right", ["Control"], "zooms"], ["środkowy", "middle", [], "moves"]]);
  await preset("Układ 1");
  await closeSettings();
  return r;
});

/** One notch of the wheel over empty view, forward (away from the hand): how far the camera went (ratio of its distance). */
async function notch(dy = -100) {
  await calm();
  const e = await EMPTY();
  await P().mouse.move(e.x, e.y);
  const a = await cam();
  await P().mouse.wheel(0, dy);
  await sleep(700);
  return (await cam()).d / a.d;
}
await item(118, "Sterowanie › Mysz › Kółko do przodu oddala: odwraca kierunek kółka; zostaje", async () => {
  const fwd0 = await notch();
  await settingsOn("Sterowanie");
  await click(P(), nav("Mysz"));
  await click(P(), row("Kółko do przodu oddala"));
  check(await isOn(row("Kółko do przodu oddala")), "not switched on");
  await closeSettings();
  await reload();
  const fwd1 = await notch();
  await settingsOn("Sterowanie");
  await click(P(), nav("Mysz"));
  const keptOn = await isOn(row("Kółko do przodu oddala"));
  await click(P(), row("Kółko do przodu oddala"));
  await closeSettings();
  const fwd2 = await notch();
  check(fwd0 < 1 && fwd1 > 1 && fwd2 < 1 && keptOn, `the wheel forward: off ×${fwd0.toFixed(3)}, on (after a reload, kept ${keptOn}) ×${fwd1.toFixed(3)}, off again ×${fwd2.toFixed(3)}`);
  return `forward: off - nearer (distance ×${fwd0.toFixed(2)}); on, after a reload - farther (×${fwd1.toFixed(2)}); off again ×${fwd2.toFixed(2)}`;
});

/** The slider of a row set by the mouse: a click at the place on its track for `v`. */
async function slideTo(loc, v, page = P()) {
  const s = loc.locator('input[type="range"]');
  // Scrolled into sight first, with the mouse wheel over the list, as a person does: a slider low in the list lies
  // below the window's bottom edge, and the click landed on the shade behind the window, which closes it (poz. 119
  // timed out on that - the test's fault, not the app's).
  for (let i = 0; i < 12; i++) {
    const r = await s.evaluate((el) => {
      let p = el.parentElement;
      while (p && !(p.scrollHeight > p.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
      const b = el.getBoundingClientRect();
      const w = (p ?? el.closest(".app-settings") ?? document.body).getBoundingClientRect();
      return { top: b.top, bottom: b.bottom, vt: Math.max(0, w.top), vb: Math.min(innerHeight, w.bottom), x: w.left + w.width / 2, y: (w.top + w.bottom) / 2 };
    });
    if (r.top >= r.vt && r.bottom <= r.vb - 2) break;
    await page.mouse.move(r.x, r.y);
    await page.mouse.wheel(0, r.bottom > r.vb - 2 ? 120 : -120);
    await sleep(250);
  }
  const [min, max] = await s.evaluate((e) => [Number(e.min), Number(e.max)]);
  const b = await s.boundingBox();
  // (The thumb's half width at each end: the track runs between.)
  const pad = 8;
  const x = b.x + pad + ((v - min) / (max - min)) * (b.width - 2 * pad);
  await clickAt(page, x, b.y + b.height / 2);
  await sleep(300);
  return Number(await s.inputValue());
}
await item(119, "Sterowanie › Mysz › Powiększenie na skok kółka: mały i duży skok; zostaje", async () => {
  await settingsOn("Sterowanie");
  await click(P(), nav("Mysz"));
  const r = row("Powiększenie na skok");
  const lo = await slideTo(r, 10);
  await closeSettings();
  const small = await notch();
  await settingsOn("Sterowanie");
  await click(P(), nav("Mysz"));
  const hi = await slideTo(row("Powiększenie na skok"), 95);
  const shownV = await row("Powiększenie na skok").locator(".slider-value").innerText();
  await closeSettings();
  const big = await notch();
  await reload();
  const big2 = await notch();
  await settingsOn("Sterowanie");
  await click(P(), nav("Mysz"));
  const keptV = Number(await row("Powiększenie na skok").locator('input[type="range"]').inputValue());
  await slideTo(row("Powiększenie na skok"), 50);
  await closeSettings();
  check(small < 1 && big < small - 0.05 && Math.abs(big2 - big) < 0.03 && keptV === hi, `one notch: at ${lo} ×${small.toFixed(3)}; at ${hi} ×${big.toFixed(3)}; after a reload ×${big2.toFixed(3)} (the slider ${keptV})`);
  return `slider at ${lo}: one notch ×${small.toFixed(2)}; at ${hi} (shows ${shownV}): ×${big.toFixed(2)}; after a reload the same (×${big2.toFixed(2)}), the slider at ${keptV}; back to 50`;
});

await item(120, "Sterowanie › Skróty klawiszowe: okno ze skrótami, po polsku, zamyka się", async () => {
  await settingsOn("Sterowanie");
  await click(P(), nav("Skróty klawiszowe"));
  await sleep(700);
  check(await shown(".dialog.shortcuts"), "no window of shortcuts");
  const txt = await polishOk(P(), ".dialog.shortcuts", "Skróty klawiszowe");
  const or = await P().evaluate(() => [...document.querySelectorAll(".dialog.shortcuts kbd")].map((k) => k.textContent).filter((t) => /\(/.test(t)).join(" / "));
  await P().keyboard.press("Escape");
  await sleep(400);
  check(!(await shown(".dialog.shortcuts")), "Esc did not close it");
  return `the window: "${txt.replace(/\s+/g, " ").slice(0, 110)}…" (keys with words: ${or}); Esc closes it`;
});

await item(121, "Sterowanie › Mysz › Skróty klawiszowe › Własny: własny klawisz polecenia działa i zostaje; z powrotem domyślny", async () => {
  await settingsOn("Sterowanie");
  await click(P(), nav("Mysz"));
  const before = (await nav("Własny").innerText()).replace(/\s+/g, " ").trim();
  await click(P(), nav("Własny"));
  await sleep(700);
  const W = ".dialog.keys";
  check(await shown(W), "no window of custom shortcuts");
  await click(P(), `${W} .keys-find`);
  await P().keyboard.type("Skrypt");
  await sleep(400);
  const r = P().locator(`${W} .keys-row`, { hasText: /Skrypty/ }).first();
  check(await r.count(), "the search in Polish finds no Skrypty");
  await click(P(), r.locator(".keys-key"));
  await sleep(200);
  await P().keyboard.press("Alt+k");
  await sleep(1600);
  const said = await P().locator(`${W} .keys-note`).innerText();
  const keyNow = (await r.locator(".keys-key").innerText()).trim();
  const txt = await polishOk(P(), W, "Własne skróty");
  await P().keyboard.press("Escape");
  await sleep(400);
  await closeSettings();
  await calm();
  const scripts = () => P().evaluate(() => [...document.querySelectorAll(".dialog")].some((d) => d.getClientRects().length && /Skrypty/.test(d.innerText.slice(0, 60))));
  check(!(await scripts()), "the Scripts window is open already");
  await P().mouse.move(1100, 500);
  await P().keyboard.press("Alt+k");
  await sleep(700);
  const opened = await scripts();
  await calm();
  await reload();
  await P().mouse.move(1100, 500);
  await P().keyboard.press("Alt+k");
  await sleep(700);
  const opened2 = await scripts();
  await calm();
  // Back to the app's own: ↺ by the row.
  await settingsOn("Sterowanie");
  await click(P(), nav("Mysz"));
  const after = (await nav("Własny").innerText()).replace(/\s+/g, " ").trim();
  await polishOk(P(), BODY, "Mysz (a shortcut changed)");
  await click(P(), nav("Własny"));
  await sleep(600);
  await click(P(), `${W} .keys-find`);
  await P().keyboard.type("Skrypt");
  await sleep(400);
  await click(P(), P().locator(`${W} .keys-row`, { hasText: /Skrypty/ }).first().locator(".keys-reset"));
  await sleep(300);
  const keyBack = (await P().locator(`${W} .keys-row`, { hasText: /Skrypty/ }).first().locator(".keys-key").innerText()).trim();
  await P().keyboard.press("Escape");
  await sleep(300);
  check(/Alt\s*\+?\s*K/i.test(keyNow) && opened && opened2, `the key: "${keyNow}" (${said}); Alt+K opened Skrypty: ${opened}, after a reload ${opened2}`);
  return `the row read "${before}", then "${after}"; Skrypty (found by typing "Skrypt") given Alt+K ("${said.trim()}"): Alt+K opens the Scripts window, after a reload too; ↺: back to "${keyBack}". The window: "${txt.replace(/\s+/g, " ").slice(0, 80)}…"`;
});

// =============================================================================================== Sterowanie: S Pen
await item(122, "Sterowanie › S Pen › Menu radialne: wyłączone zostaje po ponownym uruchomieniu; strona po polsku", async () => {
  await settingsOn("Sterowanie");
  await click(P(), nav("S Pen"));
  await sleep(300);
  const txt = await polishOk(P(), BODY, "S Pen");
  const r = row("Menu radialne");
  check(await isOn(r), "off as the app comes");
  await click(P(), r);
  check(!(await isOn(row("Menu radialne"))) && (await kept()).penRadial === false, "not switched off");
  await closeSettings();
  await reload();
  await settingsOn("Sterowanie");
  await click(P(), nav("S Pen"));
  const keptOff = !(await isOn(row("Menu radialne")));
  await click(P(), row("Menu radialne"));
  check(keptOff && (await kept()).penRadial === true, `off kept after a reload: ${keptOff}; on again: ${(await kept()).penRadial}`);
  return `off, kept after a reload; on again (what it does: batch 2, item 74). The page: "${txt.replace(/\s+/g, " ").slice(0, 120)}…"`;
});

/** On a page of the S Pen's settings: each row (›) set to another action, kept after a reload, set back. */
async function penRows(group, picks) {
  const open = async () => {
    await settingsOn("Sterowanie");
    await click(P(), nav("S Pen"));
    await click(P(), nav(group));
    await sleep(250);
  };
  await open();
  const txt = await polishOk(P(), BODY, group);
  const was = {};
  for (const [gesture, action] of picks) {
    was[gesture] = (await nav(gesture).locator(".pop-value").innerText()).trim();
    await click(P(), nav(gesture));
    await sleep(250);
    await polishOk(P(), BODY, `${group} › ${gesture}`);
    await click(P(), P().locator(`${BODY} .choice-row`, { hasText: new RegExp(`^\\s*${action}`) }).first());
    await sleep(250);
    const now = (await nav(gesture).locator(".pop-value").innerText()).trim();
    check(now.startsWith(action), `${gesture}: "${now}" after picking ${action}`);
  }
  await closeSettings();
  await reload();
  await open();
  const after = [];
  for (const [gesture, action] of picks) {
    const now = (await nav(gesture).locator(".pop-value").innerText()).trim();
    after.push(`${gesture}: ${now}`);
    check(now.startsWith(action), `after a reload ${gesture} reads "${now}", not ${action}`);
  }
  // Back as it was.
  for (const [gesture] of picks) {
    await click(P(), nav(gesture));
    await sleep(200);
    await click(P(), P().locator(`${BODY} .choice-row`, { hasText: new RegExp(`^\\s*${was[gesture].replace(/[()]/g, "\\$&")}\\s*$`) }).first());
    await sleep(200);
  }
  return { txt, was, after };
}
await item(123, "Sterowanie › S Pen › Przy ekranie: każdy gest ustawiony inaczej zostaje po ponownym uruchomieniu; po polsku", async () => {
  const r = await penRows("Przy ekranie", [["Dotknięcie z wciśniętym przyciskiem", "Cofnij"], ["Przeciąganie z wciśniętym przyciskiem", "Przesuwaj widok"], ["Naciśnięcie przycisku nad ekranem", "Ponów"]]);
  return `set and kept after a reload - ${r.after.join("; ")}; set back (${Object.values(r.was).join(", ")}). What each does: batch 2, items 73-89`;
});

await item(124, "Sterowanie › S Pen › Przy ekranie › Zależnie od miejsca: wybór i polecenie z wyszukiwarki zostają", async () => {
  const open = async () => {
    await settingsOn("Sterowanie");
    await click(P(), nav("S Pen"));
    await click(P(), nav("Przy ekranie"));
    await click(P(), nav("Zależnie od miejsca"));
    await sleep(250);
  };
  await open();
  const txt = await polishOk(P(), BODY, "Zależnie od miejsca");
  const place = "Nic nie zaznaczone";
  const was = (await nav(place).locator(".pop-value").innerText()).trim();
  await click(P(), nav(place));
  await sleep(250);
  await click(P(), P().locator(`${BODY} input.pop-input`).first());
  await P().keyboard.type("Skrypt");
  await sleep(400);
  const hit = P().locator(`${BODY} .choice-row`, { hasText: /Skrypty/ }).first();
  check(await hit.count(), "the search finds no Skrypty");
  const shownName = (await hit.innerText()).replace(/\s+/g, " ").trim();
  await polishOk(P(), BODY, "Zależnie od miejsca › wyszukiwanie");
  await click(P(), hit);
  await sleep(250);
  const now = (await nav(place).locator(".pop-value").innerText()).trim();
  check(/Skrypty/.test(now), `the row reads "${now}"`);
  await closeSettings();
  await reload();
  await open();
  const after = (await nav(place).locator(".pop-value").innerText()).trim();
  check(/Skrypty/.test(after), `after a reload: "${after}"`);
  await click(P(), nav(place));
  await click(P(), P().locator(`${BODY} .choice-row`, { hasText: new RegExp(`^\\s*${was.replace(/[()]/g, "\\$&")}\\s*$`) }).first());
  return `${place}: "${shownName}" picked from the search - the row reads "${now}", kept after a reload; set back to ${was} (what it does: batch 2, items 82-85). The page: "${txt.replace(/\s+/g, " ").slice(0, 100)}…"`;
});

await item(125, "Sterowanie › S Pen › Z daleka (Air actions): gesty i szybkość machnięcia zostają; po polsku", async () => {
  const r = await penRows("Z daleka", [["Jedno naciśnięcie", "Dopasuj widok"], ["Dwa naciśnięcia", "Menu radialne"], ["Trzy naciśnięcia", "Nic"], ["Przytrzymanie", "Cofnij"], ["Przytrzymaj i machnij", "Przesuwaj widok"]]);
  // The wave's speed.
  await settingsOn("Sterowanie");
  await click(P(), nav("S Pen"));
  await click(P(), nav("Z daleka"));
  const sl = row("Szybkość machnięcia");
  const v = await slideTo(sl, 2.5);
  const shownV = (await sl.locator(".slider-value").innerText()).trim();
  await closeSettings();
  await reload();
  await settingsOn("Sterowanie");
  await click(P(), nav("S Pen"));
  await click(P(), nav("Z daleka"));
  const kv = Number(await row("Szybkość machnięcia").locator('input[type="range"]').inputValue());
  await slideTo(row("Szybkość machnięcia"), 1);
  check(Math.abs(kv - v) < 1e-9 && v > 2, `the wave's speed set ${v} (${shownV}), after a reload ${kv}`);
  return `set and kept after a reload - ${r.after.join("; ")}; the wave's speed ${shownV}, kept; set back. What each does: batch 2, items 91-96`;
});

// =============================================================================================== Sterowanie: menu radialne
const wheel = () => shown(".radial-wheel");
const wheelWords = () => P().evaluate(() => [...document.querySelectorAll(".radial-wheel button")].map((b) => (b.title || b.innerText).trim()).filter((x) => x && !/^[×✎←✓⚙]$/.test(x)));
const closeWheel = async () => {
  if (await wheel()) await P().keyboard.press("Escape");
  await sleep(300);
};
/** S pressed with the pointer over a point. */
async function pressS(at) {
  await P().mouse.move(at.x, at.y);
  await sleep(150);
  await P().keyboard.press("s");
  await sleep(500);
}
await item(126, "Sterowanie › Menu radialne › S otwiera menu radialne przy kursorze: wyłączone – S go nie otwiera; zostaje", async () => {
  await calm();
  const e = await EMPTY();
  await pressS(e);
  const on = await wheel();
  const at = await P().evaluate(() => { const r = document.querySelector(".radial-wheel")?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; });
  await closeWheel();
  await settingsOn("Sterowanie");
  await click(P(), row("S otwiera menu radialne"));
  check(!(await isOn(row("S otwiera menu radialne"))), "not switched off");
  await closeSettings();
  await reload();
  const e2 = await EMPTY();
  await pressS(e2);
  const off = await wheel();
  await closeWheel();
  await calm();
  await settingsOn("Sterowanie");
  const keptOff = !(await isOn(row("S otwiera menu radialne")));
  await click(P(), row("S otwiera menu radialne"));
  await closeSettings();
  const near = at && Math.hypot(at.x - e.x, at.y - e.y) < 30;
  check(on && near && !off && keptOff, `S over the view: on - ${on ? "the wheel" : "nothing"} (at the pointer: ${near}); off, after a reload - ${off ? "the wheel" : "nothing"} (kept ${keptOff})`);
  return "on: S opens the wheel round the pointer; off, after a reload still off: S opens nothing; on again";
});

await item(127, "Sterowanie › Menu radialne › Najpierw narzędzia zaznaczonego: wł. – narzędzia ściany, wył. – grupy; zostaje", async () => {
  await box();
  const pickTop = async () => {
    await calm();
    const top = await faceAt([0, 0, 1]);
    await clickAt(P(), top.x, top.y);
    await sleep(500);
    return top;
  };
  const top = await pickTop();
  const e = await EMPTY();
  await pressS(e);
  const own = await wheelWords();
  await closeWheel();
  await settingsOn("Sterowanie");
  await click(P(), row("Najpierw narzędzia zaznaczonego"));
  check(!(await isOn(row("Najpierw narzędzia zaznaczonego"))), "not switched off");
  await closeSettings();
  await reload();
  await pickTop();
  await pressS(await EMPTY());
  const groups = await wheelWords();
  await closeWheel();
  await settingsOn("Sterowanie");
  const keptOff = !(await isOn(row("Najpierw narzędzia zaznaczonego")));
  await click(P(), row("Najpierw narzędzia zaznaczonego"));
  await closeSettings();
  await calm();
  const faceTools = own.some((w) => /Otwór|Wyciągnij|Przesuń\/obróć ścianę/.test(w));
  const groupTools = groups.some((w) => /Swobodna forma|Przekształć/.test(w)) && !groups.some((w) => /Przesuń\/obróć ścianę/.test(w));
  check(faceTools && groupTools && keptOff, `on: ${own.join(", ")} | off (after a reload, kept ${keptOff}): ${groups.join(", ")}; the face at ${Math.round(top.x)},${Math.round(top.y)}`);
  return `on, the top face picked: ${own.slice(0, 6).join(", ")}…; off (kept after a reload): the groups - ${groups.slice(0, 6).join(", ")}…; on again`;
});

await item(128, "Sterowanie › Menu radialne › Edytuj moje narzędzia na kole…: własne narzędzie na kole, zostaje", async () => {
  await calm();
  await settingsOn("Sterowanie");
  const b0 = (await row("Edytuj moje narzędzia").innerText()).trim();
  await click(P(), row("Edytuj moje narzędzia"));
  await sleep(700);
  check(await wheel(), "the wheel did not open");
  const editing = await P().evaluate(() => document.querySelector(".radial-wheel")?.classList.contains("editing"));
  const tip = await P().evaluate(() => document.querySelector(".radial-tip")?.textContent ?? "");
  await polishOk(P(), ".radial-wheel", "Koło (edycja)");
  // + : the list of tools; Wyciągnij added by its +, Gotowe; ✓ on the wheel.
  await click(P(), P().locator(".radial-wheel .radial-add").first());
  await sleep(500);
  check(await shown(".radial-pick"), "no list of tools after +");
  const txt = await polishOk(P(), ".radial-pick", "Lista narzędzi koła");
  const rowW = P().locator(".radial-pick .radial-pick-row").filter({ has: P().locator(".radial-pick-name", { hasText: /^\s*Wyciągnij\s*$/ }) }).first();
  await click(P(), rowW);
  await sleep(250);
  const tick = (await rowW.locator(".radial-pick-tick").innerText()).trim();
  await click(P(), P().locator(".radial-pick button", { hasText: /^\s*Gotowe\s*$/ }).first());
  await sleep(500);
  await click(P(), P().locator(".radial-wheel .radial-done").first());
  await sleep(400);
  await closeWheel();
  await closeSettings();
  const k = (await kept()).radialTools ?? [];
  await reload();
  await settingsOn("Sterowanie");
  const b1 = (await row("Edytuj moje narzędzia").innerText()).trim();
  await closeSettings();
  await pressS(await EMPTY());
  const words = await wheelWords();
  await closeWheel();
  check(editing && tick === "✓" && k.some((p) => /extrude/i.test(p)) && new RegExp(`\\(${k.length}\\)`).test(b1) && words.includes("Wyciągnij"), `editing ${editing}; ticked "${tick}"; kept ${JSON.stringify(k)}; the row "${b1}"; the wheel: ${words.join(", ")}`);
  return `the row "${b0}" opens the wheel to edit ("${tip}"); + › the list ("${txt.replace(/\s+/g, " ").slice(0, 60)}…") › Wyciągnij ✓, Gotowe, ✓: ${k.length} tools of my own (the ${k.length - 1} it starts with - the groups, Cofnij, Dopasuj, Szukaj - and Wyciągnij); after a reload the row reads "${b1}" and S shows Wyciągnij on the wheel`;
});

await item(129, "Sterowanie › Menu radialne › Wróć do grup: własne narzędzia zdjęte, przycisk wyłączony; zostaje", async () => {
  await settingsOn("Sterowanie");
  const r = row("Wróć do grup");
  const enabled = await r.isEnabled();
  await click(P(), r);
  await sleep(300);
  const n = (await kept()).radialTools?.length ?? -1;
  const disabled = !(await row("Wróć do grup").isEnabled());
  const label = (await row("Edytuj moje narzędzia").innerText()).trim();
  await closeSettings();
  await reload();
  await pressS(await EMPTY());
  const words = await wheelWords();
  await closeWheel();
  check(enabled && n === 0 && disabled && /grup/.test(label) && words.some((w) => /Swobodna forma|Przekształć/.test(w)), `enabled before ${enabled}; kept ${n}; disabled after ${disabled}; "${label}"; the wheel after a reload: ${words.join(", ")}`);
  return `on while there is a tool of my own; tapped: none kept, the button greyed, "${label}"; after a reload S shows the groups (${words.slice(0, 4).join(", ")}…)`;
});

await item(130, "Sterowanie › Prawy przycisk myszy › Nad pustym miejscem: Powtórz ostatnie polecenie; Menu; zostaje", async () => {
  await calm();
  const rightAt = async () => {
    const e = await EMPTY();
    await clickAt(P(), e.x, e.y, { button: "right" });
    await sleep(700);
    const menu = await shown("#ctx-menu");
    const dialog = await P().evaluate(() => [...document.querySelectorAll(".dialog")].filter((d) => d.getClientRects().length).map((d) => d.innerText.split("\n")[0].trim()).join(" | "));
    const tool = (await st()).tool;
    await calm();
    for (const c of ["Anuluj", "Zamknij"]) {
      const b = P().locator(".dialog button:visible", { hasText: new RegExp(`^\\s*${c}\\s*$`) }).first();
      if (await b.count()) await click(P(), b).catch(() => {});
    }
    return { menu, dialog, tool };
  };
  const a = await rightAt();
  await settingsOn("Sterowanie");
  await click(P(), seg("Nad pustym miejscem", "Powtórz ostatnie polecenie"));
  check(await isOn(seg("Nad pustym miejscem", "Powtórz ostatnie polecenie")), "not lit");
  await closeSettings();
  await reload();
  // A command first (Create › Basic solids › Box, cancelled), then the right button over nothing.
  await click(P(), P().locator("button.sn-word:visible", { hasText: /^\s*Utwórz/ }).first());
  await click(P(), P().locator("button.sn-word:visible", { hasText: /^\s*Bryły podstawowe/ }).first());
  await click(P(), P().locator("button.sn-word:visible", { hasText: /^\s*Prostopadłościan/ }).first());
  await sleep(500);
  await click(P(), P().locator(".dialog button:visible", { hasText: /^\s*Anuluj\s*$/ }).first());
  await sleep(400);
  const b = await rightAt();
  await settingsOn("Sterowanie");
  const keptNow = await segNow("Nad pustym miejscem");
  await click(P(), seg("Nad pustym miejscem", "Menu"));
  await closeSettings();
  const c = await rightAt();
  check(a.menu && !a.dialog && !b.menu && /Prostopadłościan/.test(b.dialog) && keptNow === "Powtórz ostatnie polecenie" && c.menu, `Menu: ${JSON.stringify(a)}; Powtórz (after a reload, lit "${keptNow}"): ${JSON.stringify(b)}; Menu again: ${JSON.stringify(c)}`);
  return `Menu: the right button over nothing opens the menu; Powtórz ostatnie polecenie (kept after a reload): after Box, the right button over nothing opens Box again ("${b.dialog}"); Menu again`;
});

// =============================================================================================== Sterowanie: dotyk (tablet)
const tPage = () => T.page;
const tWheel = () => tPage().evaluate(() => [...document.querySelectorAll(".radial-wheel")].some((e) => e.getClientRects().length));
const tCtx = () => tPage().evaluate(() => !!document.querySelector("#ctx-menu")?.getClientRects().length);
const tSearch = () => tPage().evaluate(() => [...document.querySelectorAll(".cmd-search")].some((e) => e.getClientRects().length));
const tCam = () => cam(tPage());
/**
 * A point of the view with nothing under it - also clear of the box (its corners seen on the screen, and a margin):
 * a tap meant for nothing that lands on the box's edge picks it (and on a sketch's rectangle, turns it into lines).
 */
async function tEmpty() {
  const corners = [];
  for (const x of [-10, 10]) for (const y of [-10, 10]) for (const z of [0, 20]) corners.push(await w2s(x, y, z, tPage()));
  const lo = { x: Math.min(...corners.map((c) => c.x)) - 60, y: Math.min(...corners.map((c) => c.y)) - 60 };
  const hi = { x: Math.max(...corners.map((c) => c.x)) + 60, y: Math.max(...corners.map((c) => c.y)) + 60 };
  const p = await tPage().evaluate(([lo, hi]) => {
    for (let fy = 0.2; fy <= 0.8; fy += 0.05)
      for (const fx of [0.75, 0.25, 0.85, 0.15, 0.65, 0.35]) {
        const x = innerWidth * fx, y = innerHeight * fy;
        if (x > lo.x && x < hi.x && y > lo.y && y < hi.y) continue;
        // (Room for the fingers either side: a three-finger tap is 120 px across.)
        if ([-70, 0, 70].every((d) => document.elementFromPoint(x + d, y)?.id === "view")) return { x, y };
      }
    return null;
  }, [lo, hi]);
  check(p, "no empty bit of the view clear of the box");
  return p;
}
/** What is open closed: Esc is no finger's, so a tap beside it (the wheel's back, the menu's, the view). */
async function tCalm() {
  for (let i = 0; i < 3; i++) {
    const pt = await tPage().evaluate(() => {
      for (let y = 40; y < innerHeight - 40; y += 30) for (let x = 40; x < innerWidth - 40; x += 30) {
        const n = document.elementFromPoint(x, y);
        if (n?.classList.contains("radial-back") || n?.classList.contains("dialog-back")) return { x, y };
      }
      return null;
    });
    if (pt) await T.tapAt(pt.x, pt.y);
    else if ((await tCtx()) || (await tSearch())) {
      const e = await tEmpty();
      await T.tapAt(e.x, e.y);
    } else break;
    await sleep(350);
  }
}
async function tSegReload(label, choice) {
  await tSettings("Sterowanie");
  const now = await segNow(label, tPage());
  await tClose();
  check(now === choice, `after a reload "${label}" reads ${now}, not ${choice}`);
}
await item(131, "Sterowanie › Dotyk › Przytrzymanie palca: Menu i wyszukiwanie zamiast menu radialnego; zostaje", async () => {
  const hold = async () => {
    const e = await tEmpty();
    await T.hold(e.x, e.y, 900);
    await sleep(400);
    const r = { wheel: await tWheel(), menu: await tCtx(), search: await tPage().evaluate(() => !!document.querySelector("#ctx-menu input")) };
    await tCalm();
    return r;
  };
  const a = await hold();
  await tSeg("Sterowanie", "Przytrzymanie palca", "Menu i wyszukiwanie");
  await polishOk(tPage(), BODY, "Sterowanie (tablet)");
  await tClose();
  await tReload();
  const b = await hold();
  await tSegReload("Przytrzymanie palca", "Menu i wyszukiwanie");
  await tSeg("Sterowanie", "Przytrzymanie palca", "Menu radialne");
  await tClose();
  check(a.wheel && !a.menu && !b.wheel && b.menu, `Menu radialne: ${JSON.stringify(a)}; Menu i wyszukiwanie (after a reload): ${JSON.stringify(b)}`);
  return `Menu radialne: a finger held on nothing opens the wheel; Menu i wyszukiwanie, kept after a reload: the menu${b.search ? " with its search box" : ""}, no wheel; back to Menu radialne`;
}, { tablet: true });

await item(132, "Sterowanie › Dotyk › Podwójne dotknięcie i przeciągnięcie: Powiększanie, Wył.; zostaje", async () => {
  const dd = async () => {
    const e = await tEmpty();
    const a = await tCam();
    await T.doubleDrag(e.x, e.y, 0, -90);
    await sleep(400);
    const b = await tCam();
    await tCalm();
    return turned(a, b) ? "turns" : Math.abs(a.d - b.d) / a.d > 0.02 ? "zooms" : moved(a, b) > 0.01 ? "moves" : "nothing";
  };
  const pan = await dd();
  await tSeg("Sterowanie", "Podwójne dotknięcie", "Powiększanie");
  await tClose();
  await tReload();
  const zoom = await dd();
  await tSegReload("Podwójne dotknięcie", "Powiększanie");
  await tSeg("Sterowanie", "Podwójne dotknięcie", "Wył.");
  await tClose();
  const off = await dd();
  await tSeg("Sterowanie", "Podwójne dotknięcie", "Przesuń");
  await tClose();
  check(pan === "moves" && zoom === "zooms" && off === "turns", `the double tap dragged: Przesuń ${pan}, Powiększanie (after a reload) ${zoom}, Wył. ${off}`);
  return "double tap and drag: Przesuń - the view moves; Powiększanie (kept after a reload) - it zooms; Wył. - the drag only turns the view, as any drag of one finger; back to Przesuń";
}, { tablet: true });

/** A tap of k fingers on nothing: what came of it. */
async function fingers(k) {
  const e = await tEmpty();
  const s0 = (await st(tPage())).steps;
  await T.multiTap(e.x, e.y, k);
  await sleep(1500);
  const r = { wheel: await tWheel(), search: await tSearch(), steps: (await st(tPage())).steps - s0, toast: await toastText(tPage()) };
  await tCalm();
  return r;
}
/** A box made by a finger (Create › Basic solids › Box), for Undo and Redo to have a step. */
async function tBox() {
  if ((await st(tPage())).bodies) return;
  const w = (re) => tPage().locator("button.sn-word:visible", { hasText: re }).first();
  await T.tap(w(/^\s*Utwórz/));
  await sleep(400);
  await T.tap(w(/^\s*Bryły podstawowe/));
  await sleep(400);
  await T.tap(w(/^\s*Prostopadłościan/));
  await sleep(600);
  await T.tap(tPage().locator(".dialog button:visible", { hasText: /^\s*(Utwórz|OK)\s*$/ }).first());
  await sleep(1800);
  const s = await st(tPage());
  check(s.bodies === 1 && s.steps >= 1, `no box made by the finger: ${JSON.stringify(s)}`);
}
async function fingerRow(k, label, deflt) {
  await tBox();
  const out = {};
  for (const choice of ["Koło", "Szukaj", "Wył."]) {
    await tSeg("Sterowanie", label, choice);
    await tClose();
    if (choice === "Szukaj") {
      await tReload();
      await tSegReload(label, "Szukaj");
    }
    out[choice] = await fingers(k);
  }
  await tSeg("Sterowanie", label, deflt);
  await tClose();
  out[deflt] = await fingers(k);
  return out;
}
await item(133, "Sterowanie › Dotyk › Dotknięcie dwoma palcami: Koło, Szukaj, Wył., Cofnij; zostaje", async () => {
  const o = await fingerRow(2, "Dotknięcie dwoma palcami", "Cofnij");
  check(o["Koło"].wheel && o["Szukaj"].search && !o["Wył."].wheel && !o["Wył."].search && o["Wył."].steps === 0 && o["Cofnij"].steps < 0, JSON.stringify(o));
  // (The step taken back made again: three fingers' Redo, as the app comes.)
  await fingers(3);
  return `two fingers' tap: Koło - the wheel; Szukaj (kept after a reload) - the command search; Wył. - nothing; Cofnij - the box taken back (${-o["Cofnij"].steps} steps: its sketch and the solid)`;
}, { tablet: true });

await item(134, "Sterowanie › Dotyk › Dotknięcie trzema palcami: Koło, Szukaj, Wył., Ponów; zostaje", async () => {
  // (Something to redo: one step taken back by two fingers' Undo first.)
  await tBox();
  const o = {};
  for (const choice of ["Koło", "Szukaj", "Wył."]) {
    await tSeg("Sterowanie", "Dotknięcie trzema palcami", choice);
    await tClose();
    if (choice === "Szukaj") {
      await tReload();
      await tSegReload("Dotknięcie trzema palcami", "Szukaj");
    }
    o[choice] = await fingers(3);
  }
  await tSeg("Sterowanie", "Dotknięcie trzema palcami", "Ponów");
  await tClose();
  await fingers(2);
  o["Ponów"] = await fingers(3);
  check(o["Koło"].wheel && o["Szukaj"].search && !o["Wył."].wheel && !o["Wył."].search && o["Wył."].steps === 0 && o["Ponów"].steps > 0, JSON.stringify(o));
  return `three fingers' tap: Koło - the wheel; Szukaj (kept after a reload) - the command search; Wył. - nothing; Ponów - the step taken back by two fingers made again`;
}, { tablet: true });

// =============================================================================================== Sterowanie: rysik i palec (tablet)
await item(135, "Sterowanie › Rysik i palec › Rysuje tylko rysik: Wł. i Wył. zostają po ponownym uruchomieniu; po polsku", async () => {
  const out = [];
  for (const choice of ["Wł.", "Wył.", "Gdy użyjesz rysika"]) {
    await tSeg("Sterowanie", "Rysuje tylko rysik", choice);
    await tClose();
    await tReload();
    await tSegReload("Rysuje tylko rysik", choice);
    out.push(`${choice}: kept (${(await kept(tPage())).penOnly})`);
  }
  return `${out.join("; ")}. What each does: batch 2, items 64-69`;
}, { tablet: true });

await item(136, "Sterowanie › Rysik i palec › Przeciągnięcie palcem i Stuknięcie palcem (tylko rysik): zostają", async () => {
  await tSeg("Sterowanie", "Przeciągnięcie palcem", "Przesuwa widok");
  await tSeg("Sterowanie", "Stuknięcie palcem", "Nic");
  await tClose();
  await tReload();
  await tSegReload("Przeciągnięcie palcem", "Przesuwa widok");
  await tSegReload("Stuknięcie palcem", "Nic");
  const k = await kept(tPage());
  await tSeg("Sterowanie", "Przeciągnięcie palcem", "Obraca widok");
  await tSeg("Sterowanie", "Stuknięcie palcem", "Zaznacza");
  return `Przesuwa widok and Nic kept after a reload (${k.penOnlyDrag}, ${k.penOnlyTap}); set back. What they do: batch 2, items 66-67`;
}, { tablet: true });

await item(137, "Sterowanie › Rysik i palec › Lupa: Też nad ekranem i Wył. zostają", async () => {
  const out = [];
  for (const choice of ["Też nad ekranem", "Wył.", "Podczas rysowania"]) {
    await tSeg("Sterowanie", "Lupa", choice);
    await tClose();
    await tReload();
    await tSegReload("Lupa", choice);
    out.push(`${choice} (${(await kept(tPage())).loupe})`);
  }
  return `each kept after a reload: ${out.join(", ")}. What each does: batch 2, items 70-72`;
}, { tablet: true });

await item(138, "Sterowanie › Rysik i palec › Powiększenie lupy: lupa powiększa bardziej; zostaje", async () => {
  // (On a fresh page: the box of the items before stands on the origin, over the axis the loupe is read by.)
  await T.browser.close();
  T = null;
  await tablet();
  t.use(T.page);
  await tSeg("Sterowanie", "Lupa", "Też nad ekranem");
  const slide = async (v) => {
    const r = row("Powiększenie lupy", tPage());
    await reach(r);
    const s = r.locator('input[type="range"]');
    const [min, max] = await s.evaluate((e) => [Number(e.min), Number(e.max)]);
    const b = await s.boundingBox();
    // (A finger's tap at the place on the track: the pen cannot drag a range through the browser's tools.)
    await T.tapAt(b.x + 8 + ((v - min) / (max - min)) * (b.width - 16), b.y + b.height / 2);
    await sleep(300);
    return Number(await s.inputValue());
  };
  /** The pen hovering over the world's origin: how many of the loupe's pixels are the X axis' red. */
  const red = async () => {
    const o = await w2s(0, 0, 0, tPage());
    await T.penHover(o.x + 1, o.y + 1);
    await T.penHover(o.x, o.y);
    await sleep(500);
    const n = await tPage().evaluate(() => {
      const c = document.querySelector("canvas.loupe");
      if (!c || c.hidden) return -1;
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let k = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 1] < 110 && d[i + 2] < 110) k++;
      return k;
    });
    await T.penHover(5, 400);
    return n;
  };
  await tSettings("Sterowanie");
  const lo = await slide(1.5);
  await tClose();
  const a = await red();
  await tSettings("Sterowanie");
  const hi = await slide(6);
  const shownV = (await row("Powiększenie lupy", tPage()).locator(".slider-value").innerText()).trim();
  await tClose();
  const b = await red();
  await tReload();
  const c = await red();
  await tSettings("Sterowanie");
  const kv = Number(await row("Powiększenie lupy", tPage()).locator('input[type="range"]').inputValue());
  await slide(3);
  await tSeg("Sterowanie", "Lupa", "Podczas rysowania");
  check(a > 0 && b > a * 2 && Math.abs(c - b) < b * 0.3 && kv === hi, `the red axis in the loupe: at ${lo}× ${a} px, at ${hi}× ${b} px, after a reload ${c} px (the slider ${kv})`);
  return `the pen over the origin: the X axis in the loupe ${a} px of red at ${lo}×, ${b} px at ${hi}× (shows ${shownV}); after a reload the same (${c} px, the slider at ${kv}); back to 3×`;
}, { tablet: true });

// =============================================================================================== Sterowanie: zaznaczanie, kształty (komputer)
await item(139, "Sterowanie › Kliknięcie zaznacza jeden element, Shift dodaje: wł. – drugi klik zastępuje, wył. – dodaje; zostaje", async () => {
  await box();
  const two = async (shift = false) => {
    await calm();
    const a = await faceAt([0, 0, 1]);
    const b = await faceAt([0, -1, 0]);
    await clickAt(P(), a.x, a.y);
    await sleep(350);
    await clickAt(P(), b.x, b.y, { shift });
    await sleep(350);
    const n = (await st()).selection.length;
    await calm();
    return n;
  };
  const on = await two();
  const onShift = await two(true);
  await settingsOn("Sterowanie");
  await click(P(), row("Kliknięcie zaznacza jeden"));
  check(!(await isOn(row("Kliknięcie zaznacza jeden"))), "not switched off");
  await closeSettings();
  await reload();
  const off = await two();
  await settingsOn("Sterowanie");
  const keptOff = !(await isOn(row("Kliknięcie zaznacza jeden")));
  await click(P(), row("Kliknięcie zaznacza jeden"));
  await closeSettings();
  check(on === 1 && onShift === 2 && off === 2 && keptOff, `two faces clicked: on ${on} picked, with Shift ${onShift}; off (after a reload, kept ${keptOff}) ${off}`);
  return "on: the top face clicked, then the front - only the front picked; with Shift - both; off, after a reload still off: both picked by plain clicks; on again";
});

/** A rectangle drawn in a sketch on XY by two clicks, the sketch closed: the kinds of curves it made. */
async function rectKinds() {
  await calm();
  const w = (re) => P().locator("button.sn-word:visible", { hasText: re }).first();
  await click(P(), w(/^\s*Szkic/));
  await sleep(500);
  const xy = P().locator("button.sn-word:visible", { hasText: /^\s*XY\s*$/ }).first();
  if (await xy.count()) await click(P(), xy);
  await sleep(1300);
  await click(P(), w(/^\s*Rysuj/));
  await sleep(300);
  await click(P(), w(/^\s*Prostokąt/));
  await sleep(300);
  const a = await w2s(-30, -20, 0);
  const b = await w2s(30, 20, 0);
  await clickAt(P(), a.x, a.y);
  await sleep(250);
  await clickAt(P(), b.x, b.y);
  await sleep(500);
  const kinds = await P().evaluate(() => {
    const t = window.sg.app.tool;
    const ents = t?.sketch?.entities ?? t?.entities ?? [];
    return ents.map((e) => e.kind);
  });
  // (Esc ends the tool; with nothing more to end, the sketch closes - or its ✓ at the line's end closes it.)
  for (let i = 0; i < 4 && (await st()).tool === "sketch"; i++) {
    const done = P().locator("button.sn-done:visible").first();
    if (await done.count()) await click(P(), done);
    else await P().keyboard.press("Escape");
    await sleep(500);
  }
  check((await st()).tool !== "sketch", "the sketch did not close");
  const steps = (await st()).steps;
  const fromDoc = await P().evaluate(() => {
    const fs = window.sg.app.store.doc.features.filter((f) => f.type === "sketch");
    return (fs[fs.length - 1]?.entities ?? []).map((e) => e.kind);
  });
  // (The sketch taken back: it would lie over the next one.)
  await P().keyboard.press("Control+z");
  await sleep(700);
  return { kinds: fromDoc.length ? fromDoc : kinds, steps };
}
await item(140, "Sterowanie › Prostokąty i wielokąty jako linie: wł. – cztery linie, wył. – jeden prostokąt; zostaje", async () => {
  // (On a page with nothing on it: a sketch then starts on XY.)
  await desk();
  const on = await rectKinds();
  await settingsOn("Sterowanie");
  await click(P(), row("Prostokąty i wielokąty jako linie"));
  check(!(await isOn(row("Prostokąty i wielokąty jako linie"))), "not switched off");
  await closeSettings();
  await reload();
  const off = await rectKinds();
  await settingsOn("Sterowanie");
  const keptOff = !(await isOn(row("Prostokąty i wielokąty jako linie")));
  await click(P(), row("Prostokąty i wielokąty jako linie"));
  await closeSettings();
  const lines = on.kinds.filter((k) => k === "line").length;
  check(lines === 4 && off.kinds.length === 1 && off.kinds[0] !== "line" && keptOff, `on: ${on.kinds.join(", ")}; off (after a reload, kept ${keptOff}): ${off.kinds.join(", ")}`);
  return `on: a rectangle drawn is ${on.kinds.length} curves (${on.kinds.join(", ")}); off, after a reload still off: one ${off.kinds[0]}; on again`;
});

await item(151, "Sterowanie › Prostokąty i wielokąty jako linie: zaznaczenie boku nie zmienia szkicu (poz. 133 kolejki 2)", async () => {
  await desk();
  // (A rectangle that is one shape: drawn with the setting off; then on again, and one of its sides picked.)
  await settingsOn("Sterowanie");
  await click(P(), row("Prostokąty i wielokąty jako linie"));
  await closeSettings();
  await calm();
  const w = (re) => P().locator("button.sn-word:visible", { hasText: re }).first();
  await click(P(), w(/^\s*Szkic/));
  await sleep(500);
  const xy = P().locator("button.sn-word:visible", { hasText: /^\s*XY\s*$/ }).first();
  if (await xy.count()) await click(P(), xy);
  await sleep(1300);
  await click(P(), w(/^\s*Rysuj/));
  await sleep(300);
  await click(P(), w(/^\s*Prostokąt/));
  await sleep(300);
  for (const [x, y] of [[-30, -20], [30, 20]]) {
    const q = await w2s(x, y, 0);
    await clickAt(P(), q.x, q.y);
    await sleep(300);
  }
  await sleep(400);
  await settingsOn("Sterowanie");
  await click(P(), row("Prostokąty i wielokąty jako linie"));
  await closeSettings();
  const ents = () => P().evaluate(() => (window.sg.app.tool?.sketch?.entities ?? []).map((e) => ({ kind: e.kind, center: e.center, w: e.w, h: e.h })));
  // (How many steps Undo can take back.)
  const undos = () => P().evaluate(() => window.sg.app.store.undoStack.length);
  const kinds = async () => (await ents()).map((e) => e.kind).sort().join(", ");
  const [r] = await ents();
  check(r?.kind === "rect", `drawn: ${await kinds()}`);
  // (A point of its top side, near the middle of the screen.)
  const side = await w2s(r.center[0] + r.w / 4, r.center[1] + r.h / 2, 0);
  const s0 = await undos();
  await clickAt(P(), side.x, side.y);
  await sleep(500);
  const picked = await kinds();
  const s1 = await undos();
  await P().keyboard.press("Escape");
  await sleep(500);
  const after = await kinds();
  const s2 = await undos();
  // (Picked again and deleted: now the sketch changes - one step, and Undo gives the rectangle back.)
  await clickAt(P(), side.x, side.y);
  await sleep(500);
  await P().keyboard.press("Delete");
  await sleep(600);
  const deleted = await kinds();
  const s3 = await undos();
  await P().keyboard.press("Control+z");
  await sleep(700);
  const undone = await kinds();
  check(s1 === s0 && s2 === s0 && after === "rect", `a side picked: ${picked}, steps ${s0} → ${s1}; let go of: ${after}, steps ${s2}`);
  check(deleted === "line, line, line" && s3 === s0 + 1 && undone === "rect", `deleted: ${deleted}, steps ${s3}; undone: ${undone}`);
  return `a rectangle; a side picked: no step to undo (${s0} → ${s1}), let go of: still a rectangle; picked and deleted: ${deleted}, one step; Undo: ${undone}`;
});

// =============================================================================================== Projekt
/** What File › Open's window lists (its words). */
async function listed() {
  await calm();
  await click(P(), topBtn("Plik"));
  await sleep(350);
  await click(P(), P().locator(".menu button:visible", { hasText: /^\s*Otwórz/ }).first());
  await sleep(1200);
  const text = await P().evaluate(() => [...document.querySelectorAll(".dialog")].filter((d) => d.getClientRects().length).map((d) => d.innerText.replace(/\s+/g, " ")).join(" | "));
  const x = P().locator(".dialog:visible .library-close").first();
  if (await x.count()) await click(P(), x).catch(() => {});
  await sleep(300);
  await calm();
  return text;
}
async function renameProject(name) {
  await click(P(), "#project-name");
  await sleep(200);
  await P().keyboard.press("Control+a");
  await P().keyboard.type(name);
  await P().keyboard.press("Enter");
  await sleep(500);
  const now = await P().evaluate(() => (document.querySelector("#project-name")?.value ?? document.querySelector("#project-name")?.textContent ?? "").trim());
  check(now === name, `the project is called "${now}"`);
}
/** The copy of a project in File › Open's list, read from the browser's store (not by opening the list: that keeps a copy itself). */
const libEntry = (name) =>
  P().evaluate(
    (name) =>
      new Promise((resolve) => {
        const req = indexedDB.open("supergeometry", 1);
        req.onsuccess = () => {
          const g = req.result.transaction("kv").objectStore("kv").get("library");
          g.onsuccess = () => resolve((JSON.parse(g.result ?? "[]").find((e) => e.name === name) ?? null));
          g.onerror = () => resolve(null);
        };
        req.onerror = () => resolve(null);
      }),
    name,
  );
await item(141, "Projekt › Autozapis: Przy wyjściu z aplikacji – bez kopii na liście; Co minutę – kopia co minutę; zostaje", async () => {
  await settingsOn("Projekt");
  const txt = await polishOk(P(), BODY, "Projekt");
  await click(P(), row("Przy wyjściu z aplikacji"));
  check(await isOn(row("Przy wyjściu z aplikacji")), "not lit");
  await closeSettings();
  await reload();
  await settingsOn("Projekt");
  const keptA = await isOn(row("Przy wyjściu z aplikacji"));
  await closeSettings();
  await renameProject("Autozapis A");
  const t0 = await P().evaluate(() => Date.now());
  await box();
  await sleep(40000);
  const a = await libEntry("Autozapis A");
  // Every minute: a copy at the next look (every 15 s), then one a minute after it, with the change made since.
  await settingsOn("Projekt");
  await click(P(), row("Co minutę"));
  await closeSettings();
  await sleep(30000);
  const b = await libEntry("Autozapis A");
  await calm();
  await P().keyboard.press("Control+z");
  const t1 = await P().evaluate(() => Date.now());
  await sleep(2500);
  const steps1 = (await st()).steps;
  let c = b;
  for (let i = 0; i < 20 && (!c || c.modified < t1); i++) {
    await sleep(5000);
    c = await libEntry("Autozapis A");
  }
  await reload();
  await settingsOn("Projekt");
  const keptB = await isOn(row("Co minutę"));
  await click(P(), row("Co 2 minuty"));
  await closeSettings();
  const gap = b && c ? Math.round((c.modified - b.modified) / 1000) : NaN;
  check(keptA && !a && b && b.modified > t0 && c && c.modified > t1 && gap >= 55 && gap <= 90 && keptB, `Przy wyjściu (kept ${keptA}): a copy after 40 s ${JSON.stringify(a)}; Co minutę: ${JSON.stringify(b)}, after the change ${JSON.stringify(c)} (${gap} s later; steps ${steps1}); kept ${keptB}`);
  return `Przy wyjściu z aplikacji (kept after a reload): the project changed, no copy in File › Open's list for 40 s; Co minutę: a copy within 30 s, and the change made after it copied ${gap} s after that one; kept after a reload; back to Co 2 minuty. The page: "${txt.replace(/\s+/g, " ").slice(0, 80)}…"`;
});

let savedFile = "";
await item(142, "Projekt › Kopia ustawień › Zapisz ustawienia do pliku: plik ze wszystkimi ustawieniami", async () => {
  await settingsOn("Projekt");
  const [dl] = await Promise.all([P().waitForEvent("download", { timeout: 10000 }), click(P(), row("Zapisz ustawienia do pliku"))]);
  savedFile = join(SHOTS, "settings-03-backup.json");
  await dl.saveAs(savedFile);
  const text = readFileSync(savedFile, "utf8");
  const j = JSON.parse(text);
  const keys = Object.keys(j);
  const has = JSON.stringify(j).includes("zoomFactor") && JSON.stringify(j).includes("touchTwoTap");
  check(dl.suggestedFilename() === "supergeometry-settings.json" && has, `the file ${dl.suggestedFilename()}, ${text.length} bytes, keys ${keys.slice(0, 6).join(", ")}`);
  return `downloaded "${dl.suggestedFilename()}" (${text.length} bytes, JSON: ${keys.slice(0, 5).join(", ")}…), the settings in it`;
});

await item(143, "Projekt › Kopia ustawień › Wczytaj ustawienia z pliku…: ustawienia z pliku po ponownym starcie", async () => {
  check(savedFile, "no file saved by item 142");
  // The file as another device would give it: one setting other (the wheel turned the other way).
  const j = JSON.parse(readFileSync(savedFile, "utf8"));
  const text = JSON.stringify(j).replace(/\\?"wheelReverse\\?":false/, (m) => m.replace("false", "true"));
  check(text !== JSON.stringify(j), "no wheelReverse in the file");
  const other = join(SHOTS, "settings-03-other.json");
  writeFileSync(other, text);
  await settingsOn("Projekt");
  const [fc] = await Promise.all([P().waitForEvent("filechooser", { timeout: 10000 }), click(P(), row("Wczytaj ustawienia z pliku"))]);
  await Promise.all([P().waitForEvent("load", { timeout: 20000 }), fc.setFiles(other)]);
  await begin(P());
  const k = await kept();
  await settingsOn("Sterowanie");
  await click(P(), nav("Mysz"));
  const lit = await isOn(row("Kółko do przodu oddala"));
  await click(P(), row("Kółko do przodu oddala"));
  check(k.wheelReverse === true && lit, `after loading: kept ${k.wheelReverse}, the switch ${lit}`);
  // A file of something else: said, nothing changed.
  const bad = join(SHOTS, "settings-03-bad.json");
  writeFileSync(bad, JSON.stringify({ hello: 1 }));
  await closeSettings();
  await settingsOn("Projekt");
  const [fc2] = await Promise.all([P().waitForEvent("filechooser", { timeout: 10000 }), click(P(), row("Wczytaj ustawienia z pliku"))]);
  await fc2.setFiles(bad);
  await sleep(800);
  const said = await toastText();
  check(/ustawie/i.test(said) && !/[a-z]{3,} holds/i.test(said), `a file of something else: "${said}"`);
  return `a file with the wheel the other way: the app started again with it - Kółko do przodu oddala on (switched off again after); a file of something else: "${said}"`;
});

// =============================================================================================== Aplikacja
await item(144, "Aplikacja › Aktualizacje: wersja, przycisk otwiera okno aktualizacji; po polsku", async () => {
  await settingsOn("Aplikacja");
  const v = (await nav("Aktualizacje").innerText()).replace(/\s+/g, " ").trim();
  await click(P(), nav("Aktualizacje"));
  const txt = await polishOk(P(), BODY, "Aktualizacje");
  await click(P(), row("Otwórz okno aktualizacji"));
  await sleep(900);
  const win = await P().evaluate(() => [...document.querySelectorAll(".dialog")].filter((d) => d.getClientRects().length && !d.classList.contains("app-settings")).map((d) => d.innerText.replace(/\s+/g, " ").trim()).join(" | "));
  check(win, "no update window");
  await polishOk(P(), ".dialog:not(.app-settings)", "Okno aktualizacji");
  await calm();
  const x = P().locator(".dialog:visible .library-close, .dialog:visible button", { hasText: /^\s*(×|Zamknij|Anuluj)?\s*$/ }).first();
  if (await shown(".dialog:not(.app-settings)")) await click(P(), x).catch(() => {});
  check(/1\.10\.\d+\.\d+/.test(v) && /1\.10\.\d+\.\d+/.test(txt), `the row: ${v}; the page: ${txt}`);
  return `the row: "${v}"; the page: "${txt.replace(/\s+/g, " ").slice(0, 120)}…"; Otwórz okno aktualizacji: "${win.slice(0, 90)}…"`;
});

const diag = async () => {
  await settingsOn("Aplikacja");
  await click(P(), nav("Diagnostyka"));
  await sleep(300);
  // (The note "what happened": typed once, kept while the page is open.)
  const box = P().locator(`${BODY} textarea`).first();
  if (!(await box.inputValue())) {
    await click(P(), box);
    await P().keyboard.type("Test partii 3");
  }
};
await item(145, "Aplikacja › Diagnostyka: opis dziennika, pole na opis; po polsku", async () => {
  await diag();
  const txt = await polishOk(P(), BODY, "Diagnostyka");
  const ph = await P().locator(`${BODY} textarea`).getAttribute("placeholder");
  const counts = /(\d+)[^\d]+(\d+)/.exec(await P().locator(`${BODY} .pop-note`).first().innerText());
  check(counts && ph && !/[a-z]{3,} happened/i.test(ph), `the note: ${txt.slice(0, 200)}; placeholder ${ph}`);
  return `"${txt.replace(/\s+/g, " ").slice(0, 160)}…"; the box: "${ph}"`;
});

await item(146, "Aplikacja › Diagnostyka › Wyślij raport do analizy: bez sieci mówi, że się nie udało (nic nie wyszło)", async () => {
  await diag();
  const n0 = blocked.length;
  const posted = [];
  const watch = (r) => r.method() === "POST" && posted.push(r.url());
  P().on("request", watch);
  await click(P(), row("Wyślij raport"));
  await sleep(2500);
  const said = await toastText();
  P().off("request", watch);
  const tried = blocked.slice(n0).map((u) => new URL(u).host);
  check(posted.every((u) => u.startsWith(APP)), `posted elsewhere: ${posted.join(", ")}`);
  check(/nie udało się wysłać|nie można wysłać|nie został wysłany/i.test(said), `said "${said}"; stopped: ${tried.join(", ")}`);
  return `the report goes to the app's own server (./.netlify/functions/diag); here that is the test's local server, which has no such function: "${said}" - nothing left the machine (requests to other hosts stopped: ${tried.length ? [...new Set(tried)].join(", ") : "none"})`;
}, { allow: /status of 404/ });

await item(147, "Aplikacja › Diagnostyka › Kopiuj raport: raport w schowku z wersją i opisem", async () => {
  await diag();
  await click(P(), row("Kopiuj raport"));
  await sleep(1000);
  const said = await toastText();
  const clip = await P().evaluate(() => navigator.clipboard.readText());
  check(/skopiowan/i.test(said) && /1\.10\.\d+\.\d+/.test(clip) && clip.includes("Test partii 3"), `said "${said}"; the clipboard: ${clip.slice(0, 200)}`);
  return `"${said}"; the clipboard: ${clip.length} characters, the version and the note in it ("${clip.replace(/\s+/g, " ").slice(0, 70)}…")`;
});

await item(148, "Aplikacja › Diagnostyka › Zapisz raport (.txt): plik z raportem", async () => {
  await diag();
  const [dl] = await Promise.all([P().waitForEvent("download", { timeout: 10000 }), click(P(), row("Zapisz raport"))]);
  const f = join(SHOTS, "settings-03-report.txt");
  await dl.saveAs(f);
  const text = readFileSync(f, "utf8");
  check(/^supergeometry-report-\d{4}-\d\d-\d\d-\d\d-\d\d-\d\d\.txt$/.test(dl.suggestedFilename()) && text.includes("Test partii 3"), `${dl.suggestedFilename()}: ${text.slice(0, 120)}`);
  return `"${dl.suggestedFilename()}", ${text.length} characters, the note in it`;
});

await item(149, "Aplikacja › Diagnostyka › Udostępnij raport: w aplikacji Android przekazany do udostępnienia; w przeglądarce bez tego – komunikat", async () => {
  // As the Android app gives it: its share (window.SGAndroid.shareText), here noting what it was given.
  const A = await openTouch({ view: TABLET, url: "about:blank", init: () => { window.SGAndroid = { shareText: (t) => (window.__shared = t) }; } });
  await A.context.route(away, stop);
  await A.page.goto(APP, { waitUntil: "load" });
  await A.page.waitForSelector(".library-close", { state: "visible", timeout: 30000 });
  await A.page.waitForFunction(() => !document.getElementById("sg-splash"), null, { timeout: 15000 });
  await A.page.evaluate(() => document.fonts.ready);
  await A.tap(".library-close");
  try {
    await A.page.locator(".tutorial-ask button").first().waitFor({ state: "visible", timeout: 2500 });
    await A.tap(A.page.locator(".tutorial-ask button").first());
  } catch {}
  await A.tap(topBtn("Więcej", A.page));
  await sleep(400);
  await A.tap(A.page.locator(".menu button:visible", { hasText: /^\s*Ustawienia aplikacji/ }).first());
  await sleep(500);
  await A.tap(A.page.locator(".app-settings .aps-tab:visible", { hasText: /^\s*Aplikacja\s*$/ }).first());
  await sleep(300);
  await A.tap(nav("Diagnostyka", A.page));
  await sleep(300);
  await A.tap(row("Udostępnij raport", A.page));
  await sleep(1200);
  const shared = await A.page.evaluate(() => window.__shared ?? "");
  await A.browser.close();
  // A browser with no way to share (this one's is switched off): said.
  await diag();
  const can = await P().evaluate(() => typeof navigator.share);
  let said = "";
  if (can === "undefined") {
    await click(P(), row("Udostępnij raport"));
    await sleep(800);
    said = await toastText();
  }
  check(/1\.10\.\d+\.\d+/.test(shared) && (can !== "undefined" || /udostępni/i.test(said)), `given to the app: ${shared.slice(0, 100)}; in the browser (share: ${can}): "${said}"`);
  return `as the Android app: the report (${shared.length} characters, the version in it) handed to its share; in this browser (navigator.share ${can}): ${said ? `"${said}"` : "the system's own share (not tried: nothing is sent from here)"}`;
});

await item(150, "Aplikacja › Diagnostyka › Wyczyść log: dziennik pusty; okno ustawień: zakładki po polsku, Esc i × zamykają", async () => {
  await diag();
  const before = await P().locator(`${BODY} .pop-note`).first().innerText();
  await click(P(), row("Wyczyść log"));
  await sleep(400);
  const after = await P().locator(`${BODY} .pop-note`).first().innerText();
  const n = (s) => Number(/\((?:\D*?)(\d+)/.exec(s)?.[1] ?? NaN);
  check(n(after) <= 1 && n(before) > n(after), `before: ${before.slice(0, 150)} | after: ${after.slice(0, 150)}`);
  // Every tab of the window: Polish; Esc closes it; so does ×.
  const tabs = [];
  for (const tab of ["Ekran", "Sterowanie", "Projekt", "Aplikacja"]) {
    await settingsOn(tab);
    await polishOk(P(), ".app-settings", tab);
    tabs.push(`${tab} (${await P().locator(`${BODY} .pop-row:visible, ${BODY} .seg-setting:visible`).count()} rows)`);
  }
  await P().keyboard.press("Escape");
  await sleep(300);
  const esc = !(await shown(".app-settings"));
  await settingsOn("Ekran");
  await click(P(), ".app-settings .library-close");
  await sleep(300);
  const x = !(await shown(".app-settings"));
  check(esc && x, `Esc closed it: ${esc}; × closed it: ${x}`);
  return `the log: ${n(before)} lines → ${n(after)}; tabs in Polish: ${tabs.join(", ")}; Esc and × close the window`;
});

const failed = t.finish([]);
writeFileSync(join(SHOTS, "settings-03-results.json"), JSON.stringify({ results, blocked: [...new Set(blocked)] }, null, 1));
console.log(`requests to other hosts stopped: ${blocked.length} (${[...new Set(blocked.map((u) => new URL(u).host))].join(", ")})`);
if (D) await D.browser.close();
if (T) await T.browser.close();
process.exit(failed ? 1 : 0);
