/**
 * Real browser tests: what they share. A page as a computer's (1600 x 900, a mouse, no touch), driven only by a real
 * mouse and keyboard - `page.mouse` and `page.keyboard` - never by calling the app's functions or `el.click()`.
 * Before each click the point is checked with `document.elementFromPoint`: the button must really be the thing
 * under the pointer (not covered by a window, a bar or the drawing).
 *
 * Run by hand, with the app served (see README.md here): `node tests/browser/<name>.real.mjs`.
 */
import { chromium, firefox, webkit } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(here, "..", "..");
export const SHOTS = join(ROOT, "test-shots");
export const URL = process.env.SG_URL ?? "http://127.0.0.1:5179/";
export const VIEW = { width: 1600, height: 900 };

/** A browser, a page of the app as a computer shows it, and what went wrong on it (page errors, console errors). */
/** The browser started with a UTF-8 locale: without one (a bare container) a file the app saves as "Bryła 1.stl"
 * comes down named "download" - the browser's doing, not the app's. */
export const LAUNCH = { env: { ...process.env, LANG: process.env.LANG || "C.UTF-8", LC_ALL: process.env.LC_ALL || "C.UTF-8" } };

export async function open(o = {}) {
  mkdirSync(SHOTS, { recursive: true });
  // (SG_BROWSER=firefox or webkit: the same steps in another browser - each has its own ways with clicks and focus.)
  // (SG_FIREFOX=/path/to/firefox: an ordinary Firefox - the one people have -, driven over WebDriver BiDi, its 3D
  // drawn by the processor: needs libEGL of Mesa.)
  const own = process.env.SG_FIREFOX;
  const browser = own
    ? await firefox.launch({
        channel: "moz-firefox",
        executablePath: own,
        env: { ...process.env, LIBGL_ALWAYS_SOFTWARE: "1", MOZ_WEBGL_FORCE_EGL: "1" },
        firefoxUserPrefs: { "webgl.force-enabled": true, "gfx.x11-egl.force-enabled": true, "webgl.out-of-process": false, "services.settings.server": "http://127.0.0.1:9" },
      })
    : await ({ firefox, webkit }[process.env.SG_BROWSER ?? ""] ?? chromium).launch({ ...LAUNCH, ...(o.args ? { args: o.args } : {}) });
  const context = await browser.newContext({ viewport: VIEW, hasTouch: false, isMobile: false, locale: o.locale ?? "pl-PL", deviceScaleFactor: 1 });
  const page = await context.newPage();
  if (own) {
    // (An ordinary Firefox takes whole pixels only: a pointer moved to 12.4 stands at 12, a wheel turned there is an
    // error. So points put by a click are up to half a pixel off - steps that check them to 0.01 mm fail here.)
    const { move, wheel } = page.mouse;
    page.mouse.move = (x, y, o) => move.call(page.mouse, Math.round(x), Math.round(y), o);
    page.mouse.wheel = (x, y) => wheel.call(page.mouse, Math.round(x), Math.round(y));
  }
  const errors = [];
  // (Firefox tells of a request that did not get through as an error of the page: told as Chromium does, ERR_….)
  page.on("pageerror", (e) => errors.push(`pageerror: ${/CORS request did not succeed/.test(e.message) ? "net::ERR_FAILED " : ""}${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console.error: ${m.text()}`);
  });
  // (A script before the app's own: the browser made like another one - say, one with no system "Save as" window.)
  if (o.init) await context.addInitScript(o.init);
  if (o.storage) await context.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, o.storage);
  await page.goto(o.url ?? URL, { waitUntil: "load" });
  return { browser, context, page, errors };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A screenshot into test-shots/ (its path; a run with SG_TAG keeps its pictures beside the others, under that name too). */
export async function shot(page, name, clip) {
  const tag = process.env.SG_TAG ? `-${process.env.SG_TAG}` : "";
  const path = join(SHOTS, `${name.endsWith(tag) ? name : name + tag}.png`);
  await page.screenshot({ path, ...(clip ? { clip } : {}) });
  return path;
}

/**
 * Where a real click on the element would land, checked: its middle (or `at`, as fractions of its box) must be on the
 * screen, and the element (or something inside it) must be what `elementFromPoint` finds there. Throws with what
 * covers it otherwise.
 */
export async function target(page, sel, o = {}) {
  const loc = typeof sel === "string" ? page.locator(sel).first() : sel;
  try {
    await loc.waitFor({ state: "visible", timeout: o.timeout ?? 5000 });
  } catch {
    throw new Error(`not on the screen: ${typeof sel === "string" ? sel : String(loc)}`);
  }
  const box = await loc.boundingBox();
  if (!box) throw new Error(`no box: ${sel}`);
  const x = box.x + box.width * (o.fx ?? 0.5);
  const y = box.y + box.height * (o.fy ?? 0.5);
  if (x < 0 || y < 0 || x > VIEW.width || y > VIEW.height) throw new Error(`off the screen (${x.toFixed(0)}, ${y.toFixed(0)}): ${sel}`);
  const hit = await loc.evaluate((el, [px, py]) => {
    const top = document.elementFromPoint(px, py);
    const say = (n) => (n ? `${n.tagName.toLowerCase()}${n.id ? `#${n.id}` : ""}${typeof n.className === "string" && n.className ? `.${n.className.trim().split(/\s+/).join(".")}` : ""}` : "nothing");
    return { ok: !!top && (top === el || el.contains(top)), top: say(top) };
  }, [x, y]);
  if (!hit.ok) throw new Error(`covered: a click at (${x.toFixed(0)}, ${y.toFixed(0)}) on ${typeof sel === "string" ? sel : "the element"} lands on ${hit.top}`);
  return { x, y, box };
}

/**
 * A thing in a list that scrolls, brought into sight as a hand would: the pointer over the list, the wheel turned.
 */
export async function reveal(page, sel) {
  const loc = typeof sel === "string" ? page.locator(sel).first() : sel;
  for (let i = 0; i < 12; i++) {
    let info = null;
    try {
      info = await loc.evaluate((el) => {
        const r = el.getBoundingClientRect();
        let p = el.parentElement;
        while (p && !(/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1)) p = p.parentElement;
        if (!p) return null;
        const pr = p.getBoundingClientRect();
        const dy = r.bottom > pr.bottom - 2 ? r.bottom - pr.bottom + 14 : r.top < pr.top + 2 ? r.top - pr.top - 14 : 0;
        return { dy, x: pr.left + pr.width / 2, y: pr.top + pr.height / 2 };
      }, undefined, { timeout: 3000 });
    } catch {
      return;
    }
    if (!info || Math.abs(info.dy) < 1) break;
    await page.mouse.move(info.x, info.y);
    await page.mouse.wheel(0, info.dy);
    await sleep(150);
  }
  // Sideways too: a word past the end of a row that scrolls sideways (the line at the bottom, when it holds more than
  // the screen is wide) - the wheel turned over the row, as a person would, until the word is well inside it (clear of
  // the row's arrows at its ends).
  let lastAt = -1;
  for (let i = 0; i < 12; i++) {
    let info = null;
    try {
      info = await loc.evaluate((el) => {
        const r = el.getBoundingClientRect();
        let p = el.parentElement;
        while (p && p !== document.body && !(/(auto|scroll|hidden)/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1)) p = p.parentElement;
        if (!p || p === document.body) return null;
        const pr = p.getBoundingClientRect();
        const dx = r.right > pr.right - 40 ? r.right - pr.right + 56 : r.left < pr.left + 40 ? r.left - pr.left - 56 : 0;
        return { dx, at: p.scrollLeft, x: pr.left + pr.width / 2, y: pr.top + pr.height / 2 };
      }, undefined, { timeout: 3000 });
    } catch {
      return;
    }
    if (!info || Math.abs(info.dx) < 1) return;
    // (A row the wheel does not move - text cut with an ellipsis - is left as it is.)
    if (i > 0 && info.at === lastAt) return;
    lastAt = info.at;
    await page.mouse.move(info.x, info.y);
    await page.mouse.wheel(info.dx, 0);
    await sleep(200);
  }
}

/** A real click: the pointer moved there, the button pressed and let go. */
export async function click(page, sel, o = {}) {
  await reveal(page, sel);
  const t = await target(page, sel, o);
  await page.mouse.move(t.x, t.y, { steps: o.steps ?? 4 });
  await page.mouse.down({ button: o.button ?? "left" });
  await sleep(o.hold ?? 30);
  await page.mouse.up({ button: o.button ?? "left" });
  await sleep(o.after ?? 120);
  return t;
}

/** A real click at a point of the screen. */
export async function clickAt(page, x, y, o = {}) {
  await page.mouse.move(x, y, { steps: o.steps ?? 4 });
  if (o.shift) await page.keyboard.down("Shift");
  await page.mouse.down({ button: o.button ?? "left" });
  await sleep(o.hold ?? 30);
  await page.mouse.up({ button: o.button ?? "left" });
  if (o.shift) await page.keyboard.up("Shift");
  await sleep(o.after ?? 120);
}

/** A real drag from one point of the screen to another. */
export async function drag(page, x0, y0, x1, y1, o = {}) {
  await page.mouse.move(x0, y0, { steps: 3 });
  await page.mouse.down({ button: o.button ?? "left" });
  await sleep(40);
  await page.mouse.move(x1, y1, { steps: o.steps ?? 12 });
  if (o.during) await o.during();
  await sleep(o.hold ?? 60);
  await page.mouse.up({ button: o.button ?? "left" });
  await sleep(o.after ?? 150);
}

/** What is under a point of the screen, as a short name. */
export const under = (page, x, y) =>
  page.evaluate(([px, py]) => {
    const n = document.elementFromPoint(px, py);
    return n ? `${n.tagName.toLowerCase()}${typeof n.className === "string" && n.className ? `.${n.className.trim().split(/\s+/).join(".")}` : ""}` : "nothing";
  }, [x, y]);

/** The steps of a run: each named, done, and kept with how it went - and the report written at the end. */
export function suite(name0) {
  // (SG_TAG: a run kept beside another - the same steps against the code as it was, say.)
  const name = process.env.SG_TAG ? `${name0}-${process.env.SG_TAG}` : name0;
  const rows = [];
  let page = null;
  return {
    use(p) {
      page = p;
    },
    /** One step: `fn` returns nothing (it works) or throws (it does not). A picture is taken either way. */
    async step(id, title, fn) {
      // (SG_SKIP=4,12: steps left out of a run - one that leaves the page in a state the next ones cannot work in.)
      if ((process.env.SG_SKIP ?? "").split(",").includes(String(id))) {
        rows.push({ id, title, ok: true, skipped: true, note: "left out of this run", shot: "" });
        console.log(`SKIP  ${id}  ${title}`);
        return true;
      }
      const row = { id, title, ok: false, note: "", shot: "" };
      try {
        const note = await fn();
        row.ok = true;
        if (typeof note === "string") row.note = note;
      } catch (e) {
        row.note = String(e?.message ?? e).split("\n").find((l) => l.trim()) ?? "";
      }
      if (page) {
        try {
          row.shot = await page.screenshot({ path: join(SHOTS, `${name}-${String(id).replace(/[^\w.-]+/g, "_")}.png`) }).then(() => join(SHOTS, `${name}-${String(id).replace(/[^\w.-]+/g, "_")}.png`));
        } catch {
          // (The page is gone: no picture.)
        }
      }
      rows.push(row);
      console.log(`${row.ok ? "PASS" : "FAIL"}  ${id}  ${title}${row.note ? `  - ${row.note}` : ""}`);
      return row.ok;
    },
    /** The run's end: what the page complained of counts as a failure; the report as JSON beside the pictures. */
    finish(errors = []) {
      for (const e of errors) console.log(`FAIL  page  ${e}`);
      const failed = rows.filter((r) => !r.ok).length + errors.length;
      mkdirSync(SHOTS, { recursive: true });
      writeFileSync(join(SHOTS, `${name}.json`), JSON.stringify({ name, when: new Date().toISOString(), url: URL, failed, rows, errors }, null, 1));
      console.log(`\n${name}: ${rows.length - rows.filter((r) => !r.ok).length} of ${rows.length} steps work, ${errors.length} page errors`);
      // (A set that only calls this ends with it: a step that failed is said in the exit code too.)
      if (failed) process.exitCode = 1;
      return failed;
    },
  };
}

export const check = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

// ------------------------------------------------------------------ the app's start, and 2D design

/** The start window and the tutorial question closed, by real clicks - the app as someone sees it after "Not now". */
export async function start(page) {
  await page.waitForSelector(".library-close", { state: "visible", timeout: 30000 });
  await sleep(600);
  await click(page, ".library-close");
  const ask = page.locator(".tutorial-ask button").first();
  try {
    await ask.waitFor({ state: "visible", timeout: 2500 });
    await click(page, ask);
  } catch {
    // (Asked once only: not there the second time.)
  }
  await sleep(300);
}

/** Into 2D design by its switch by the project's name. */
export async function start2D(page) {
  await start(page);
  await click(page, ".mode-2d");
  await page.waitForSelector("svg.d2-svg", { state: "visible", timeout: 10000 });
  await sleep(400);
}

/** What 2D design shows now, read off the page: the question asked, the objects drawn, the picked ones, the preview. */
export const d2 = (page) =>
  page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const ask = q(".d2-ask");
    const svg = q("svg.d2-svg");
    const gs = svg ? [...svg.children] : [];
    const body = gs[1]?.children[0];
    const prev = gs[1]?.children[1];
    const shape = (n) => {
      const c = n.firstElementChild;
      return { id: n.getAttribute("data-id"), tag: c?.tagName ?? "", d: c?.getAttribute("d") ?? "", cx: c?.getAttribute("cx"), cy: c?.getAttribute("cy"), r: c?.getAttribute("r"), stroke: c?.getAttribute("stroke") ?? "", dash: c?.getAttribute("stroke-dasharray") ?? "", picked: n.classList.contains("d2-picked"), text: (n.textContent ?? "").trim() };
    };
    return {
      asking: !!ask && !ask.hidden,
      ask: ask && !ask.hidden ? (q(".d2-ask-text")?.textContent ?? "") : "",
      askButtons: ask && !ask.hidden ? [...ask.querySelectorAll("button")].map((b) => b.textContent ?? "") : [],
      ents: body ? [...body.querySelectorAll(":scope > g[data-id]")].map(shape) : [],
      preview: prev ? [...prev.querySelectorAll(":scope > g")].map(shape) : [],
      tool: q(".d2-rbtn.on .d2-rlab")?.textContent ?? "",
      msgs: [...document.querySelectorAll(".d2-msg")].map((m) => m.textContent ?? ""),
      coords: q(".d2-coords")?.textContent ?? "",
      focus: document.activeElement ? `${document.activeElement.tagName.toLowerCase()}.${String(document.activeElement.className)}` : "",
    };
  });

/** A drawing point as a point of the screen (from the drawing's own transform on the page). */
export async function toScreen(page, x, y) {
  const m = await page.evaluate(() => {
    const svg = document.querySelector("svg.d2-svg");
    const g = svg.children[1];
    const t = /matrix\(([^)]+)\)/.exec(g.getAttribute("transform") ?? "");
    const r = svg.getBoundingClientRect();
    return { m: t ? t[1].split(/[ ,]+/).map(Number) : [1, 0, 0, -1, 0, 0], left: r.left, top: r.top };
  });
  const [a, , , d, e, f] = m.m;
  return [m.left + a * x + e, m.top + d * y + f];
}

/** A real click on a drawing point. */
export async function clickW(page, x, y, o = {}) {
  const [sx, sy] = await toScreen(page, x, y);
  const top = await under(page, sx, sy);
  if (!/^(svg|g|path|circle|rect|line|ellipse|text|tspan)/.test(top)) throw new Error(`covered: the drawing at (${x}, ${y}) is under ${top}`);
  await clickAt(page, sx, sy, o);
}

/** The pointer moved over a drawing point (no button). */
export async function hoverW(page, x, y) {
  const [sx, sy] = await toScreen(page, x, y);
  await page.mouse.move(sx, sy, { steps: 6 });
  await sleep(120);
}

/** A real drag between two drawing points. */
export async function dragW(page, x0, y0, x1, y1, o = {}) {
  const a = await toScreen(page, x0, y0);
  const b = await toScreen(page, x1, y1);
  await drag(page, a[0], a[1], b[0], b[1], o);
}

/** Typed on the command line: a click into it first (it is idle until clicked), the words, Enter. */
export async function cmd(page, ...lines) {
  for (const line of lines) {
    await click(page, ".d2-cmd-in");
    if (line) await page.keyboard.type(line, { delay: 15 });
    await page.keyboard.press("Enter");
    await sleep(140);
  }
}

/** Esc until no tool is at work and nothing is picked. */
export async function idle(page) {
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Escape");
    await sleep(90);
  }
  await page.mouse.move(700, 520);
}

/**
 * A tool's button on the ribbon, by its command name. The tab it is on is opened first: the one named, else - when
 * the tab that is open has no such button - the tabs one after another until one has it.
 */
export async function tool(page, name, tab) {
  const btn = `.d2-rbtn[data-name="${name}"]`;
  if (tab) {
    await click(page, page.locator(".d2-rtab", { hasText: tab }).first());
    await sleep(150);
  } else if ((await page.locator(btn).count()) === 0) {
    const tabs = page.locator(".d2-rtab:not(.d2-rtab-edit)");
    for (let i = 0; i < (await tabs.count()); i++) {
      await click(page, tabs.nth(i));
      await sleep(120);
      if ((await page.locator(btn).count()) > 0) break;
    }
  }
  await click(page, btn, { fx: 0.3 });
}
