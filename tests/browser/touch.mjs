/**
 * Real browser tests by touch and pen (TESTY-2.md): a page of the app as a phone or a tablet shows it, worked by
 * fingers and a pen as the browser gets them from a touch screen - real touch events (CDP Input.dispatchTouchEvent:
 * one, two, three fingers, held, dragged, pinched) and a pen's (CDP Input.dispatchMouseEvent with pointerType "pen":
 * touching, dragging, hovering). Never the app's functions, never `el.click()`. Before each tap the point is checked
 * with `document.elementFromPoint`: the button must really be what is under the finger.
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { LAUNCH, SHOTS, URL, sleep } from "./lib.mjs";

export const PHONE = { width: 390, height: 844 };
export const PHONE_WIDE = { width: 844, height: 390 };
export const TABLET = { width: 1280, height: 800 };
export const TABLET_TALL = { width: 800, height: 1280 };

/** A browser and a page of the app as a touch device shows it; `cdp` sends its fingers and pen. */
export async function openTouch(o = {}) {
  mkdirSync(SHOTS, { recursive: true });
  const view = o.view ?? PHONE;
  const browser = await chromium.launch(LAUNCH);
  const context = await browser.newContext({ viewport: view, hasTouch: true, isMobile: o.mobile ?? true, locale: "pl-PL", deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console.error: ${m.text()}`);
  });
  // The phone's own letters: system-ui is Roboto on Android; here it would be the test machine's (Inter, much wider),
  // and labels that fit on the phone were found cut (o.font: false keeps the machine's).
  if (o.font !== false)
    await context.addInitScript(() => {
      const put = () => {
        const l = document.createElement("link");
        l.rel = "stylesheet";
        l.href = "https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=block";
        const st = document.createElement("style");
        st.textContent = "body { font-family: Roboto, sans-serif !important; }";
        document.head.append(l, st);
      };
      if (document.head) put();
      else document.addEventListener("DOMContentLoaded", put);
    });
  if (o.init) await context.addInitScript(o.init);
  if (o.storage) await context.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, o.storage);
  const cdp = await context.newCDPSession(page);
  await page.goto(o.url ?? URL, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready).catch(() => {});
  const t = makeTouch(page, cdp);
  return { browser, context, page, cdp, errors, view, ...t };
}

/** The fingers and the pen of one page. */
export function makeTouch(page, cdp) {
  const pts = (list) => list.map(([x, y], i) => ({ x: Math.round(x), y: Math.round(y), id: i, radiusX: 6, radiusY: 6, force: 1 }));
  const send = (type, list) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" || type === "touchCancel" ? [] : pts(list) });
  const view = () => page.viewportSize();

  /** Where a tap on the element lands, checked: on the screen, and the element is what is found there. */
  async function spot(sel, o = {}) {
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
    const v = view();
    if (x < 0 || y < 0 || x > v.width || y > v.height) throw new Error(`off the screen (${x.toFixed(0)}, ${y.toFixed(0)}): ${typeof sel === "string" ? sel : String(loc).slice(0, 90)}`);
    const hit = await loc.evaluate((el, [px, py]) => {
      const top = document.elementFromPoint(px, py);
      const say = (n) => (n ? `${n.tagName.toLowerCase()}${n.id ? `#${n.id}` : ""}${typeof n.className === "string" && n.className ? `.${n.className.trim().split(/\s+/).join(".")}` : ""}` : "nothing");
      return { ok: !!top && (top === el || el.contains(top)), top: say(top) };
    }, [x, y]);
    if (!hit.ok) throw new Error(`covered: a tap at (${x.toFixed(0)}, ${y.toFixed(0)}) lands on ${hit.top}`);
    return { x, y, box };
  }

  const T = {
    spot,
    /** One finger down and up at a point. */
    async tapAt(x, y, o = {}) {
      await send("touchStart", [[x, y]]);
      await sleep(o.hold ?? 50);
      await send("touchEnd", []);
      await sleep(o.after ?? 220);
    },
    /** A tap on an element (checked to be what is under the finger). */
    async tap(sel, o = {}) {
      const s = await spot(sel, o);
      await T.tapAt(s.x, s.y, o);
      return s;
    },
    /** A finger held still (a long press). */
    async hold(x, y, ms = 800, o = {}) {
      await send("touchStart", [[x, y]]);
      await sleep(ms);
      if (o.keep) return;
      await send("touchEnd", []);
      await sleep(o.after ?? 250);
    },
    /** One finger dragged from a point to another. */
    async swipe(x0, y0, x1, y1, o = {}) {
      const n = o.steps ?? 12;
      await send("touchStart", [[x0, y0]]);
      await sleep(o.wait ?? 40);
      for (let i = 1; i <= n; i++) {
        await send("touchMove", [[x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]]);
        await sleep(16);
      }
      if (o.during) await o.during();
      await sleep(o.rest ?? 40);
      await send("touchEnd", []);
      await sleep(o.after ?? 250);
    },
    /** Two fingers: from a distance d0 apart to d1 apart about a point (a pinch, or a spread). */
    async pinch(cx, cy, d0, d1, o = {}) {
      const n = o.steps ?? 12;
      const at = (d) => [[cx - d / 2, cy], [cx + d / 2, cy]];
      await send("touchStart", at(d0));
      await sleep(40);
      for (let i = 1; i <= n; i++) {
        await send("touchMove", at(d0 + ((d1 - d0) * i) / n));
        await sleep(16);
      }
      await sleep(40);
      await send("touchEnd", []);
      await sleep(o.after ?? 300);
    },
    /** Two fingers moved together by (dx, dy). */
    async twoPan(cx, cy, dx, dy, o = {}) {
      const n = o.steps ?? 12;
      const g = o.gap ?? 80;
      const at = (k) => [[cx - g / 2 + dx * k, cy + dy * k], [cx + g / 2 + dx * k, cy + dy * k]];
      await send("touchStart", at(0));
      await sleep(40);
      for (let i = 1; i <= n; i++) {
        await send("touchMove", at(i / n));
        await sleep(16);
      }
      await sleep(40);
      await send("touchEnd", []);
      await sleep(o.after ?? 300);
    },
    /** Two fingers turned about their middle by `deg`. */
    async twist(cx, cy, deg, o = {}) {
      const n = o.steps ?? 12;
      const r = (o.gap ?? 120) / 2;
      const at = (a) => [[cx - r * Math.cos(a), cy - r * Math.sin(a)], [cx + r * Math.cos(a), cy + r * Math.sin(a)]];
      await send("touchStart", at(0));
      await sleep(40);
      for (let i = 1; i <= n; i++) {
        await send("touchMove", at(((deg * Math.PI) / 180) * (i / n)));
        await sleep(16);
      }
      await sleep(40);
      await send("touchEnd", []);
      await sleep(o.after ?? 300);
    },
    /** A tap of two (or three) fingers at once. */
    async multiTap(cx, cy, k = 2, o = {}) {
      const list = Array.from({ length: k }, (_, i) => [cx + (i - (k - 1) / 2) * 60, cy]);
      await send("touchStart", list);
      await sleep(o.hold ?? 80);
      await send("touchEnd", []);
      await sleep(o.after ?? 350);
    },
    /** Double tap, the second one held and dragged by (dx, dy). */
    async doubleDrag(x, y, dx, dy, o = {}) {
      await send("touchStart", [[x, y]]);
      await sleep(50);
      await send("touchEnd", []);
      await sleep(o.gap ?? 120);
      await T.swipe(x, y, x + dx, y + dy, { steps: o.steps ?? 12, wait: 60 });
    },
    /** Raw fingers (for a palm resting while the pen draws, say). */
    touchStart: (list) => send("touchStart", list),
    touchMove: (list) => send("touchMove", list),
    touchEnd: () => send("touchEnd", []),

    // ------------------------------------------------------------ the pen
    /** The pen hovering over a point (no touch). */
    async penHover(x, y) {
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "none", buttons: 0, pointerType: "pen" });
      await sleep(30);
    },
    async penDown(x, y, o = {}) {
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "none", buttons: 0, pointerType: "pen" });
      await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: o.button ?? "left", buttons: o.button === "right" ? 2 : 1, clickCount: 1, pointerType: "pen", force: 0.5 });
    },
    async penMove(x, y, o = {}) {
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: o.button ?? "left", buttons: o.button === "right" ? 2 : 1, pointerType: "pen", force: 0.5 });
    },
    async penUp(x, y, o = {}) {
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: o.button ?? "left", buttons: 0, clickCount: 1, pointerType: "pen" });
      await sleep(o.after ?? 200);
    },
    /** A pen's tap on a point. */
    async penTapAt(x, y, o = {}) {
      await T.penDown(x, y, o);
      await sleep(o.hold ?? 50);
      await T.penUp(x, y, o);
    },
    async penTap(sel, o = {}) {
      const s = await spot(sel, o);
      await T.penTapAt(s.x, s.y, o);
      return s;
    },
    /** A pen's stroke from a point to another. */
    async penDrag(x0, y0, x1, y1, o = {}) {
      const n = o.steps ?? 12;
      await T.penDown(x0, y0, o);
      await sleep(40);
      for (let i = 1; i <= n; i++) {
        await T.penMove(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, o);
        await sleep(16);
      }
      if (o.during) await o.during();
      await T.penUp(x1, y1, o);
    },
  };
  return T;
}

/** Elements of `sel` that stick out of the screen (their text and how far), or are cut (text wider than the box). */
export const outside = (page, sel) =>
  page.evaluate((sel) => {
    const out = [];
    for (const e of document.querySelectorAll(sel)) {
      if (!e.getClientRects().length || getComputedStyle(e).visibility === "hidden") continue;
      const r = e.getBoundingClientRect();
      const name = (e.innerText || e.title || e.getAttribute("aria-label") || e.className || "").toString().replace(/\s+/g, " ").trim().slice(0, 40);
      if (r.right > innerWidth + 1 || r.left < -1 || r.bottom > innerHeight + 1 || r.top < -1) out.push(`${name} (${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)})`);
    }
    return out;
  }, sel);

/** Labels whose text is cut (wider than the box that shows it, with no wrap): their text. */
export const cut = (page, sel) =>
  page.evaluate((sel) => {
    const out = [];
    for (const e of document.querySelectorAll(sel)) {
      if (!e.getClientRects().length) continue;
      for (const n of [e, ...e.querySelectorAll("*")]) {
        if (!n.childNodes.length || ![...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) continue;
        if (n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).overflow !== "visible") out.push(n.textContent.trim());
      }
    }
    return [...new Set(out)];
  }, sel);
