import { settings } from "../settings";
import { windowKey } from "./winResize";

/**
 * Every small window moved by its title bar, and kept where it was left: the next time that kind of window opens it
 * comes back there (in the settings, so it outlives closing, a restart and updates). However it is placed, a window is
 * kept on the screen and never under the ribbon or the top bar - a window opening there, or growing into them, moves
 * down out of their way. A double click on the title bar puts it back where it came.
 */

/** The windows moved this way (those with a mover of their own - the calculator, Browser, History, Move / Copy - are left to it). */
const SEL = [".sel-filter", ".dialog", ".radial-pick", ".d2-osnap", ".cut-preview"].join(",");
/** Their title bars: where a window is taken to move it. */
const HEAD = [".sel-filter-head", ".library-head", ".d2-osnap-head", ".radial-pick-head", ".panel-title"].join(",");

function places(): Record<string, [number, number]> {
  return (settings.value.winPos ?? {}) as Record<string, [number, number]>;
}

const offsetOf = (el: HTMLElement): [number, number] => {
  const t = (el.style.translate || "0px 0px").split(/\s+/).map((v) => parseFloat(v) || 0);
  return [t[0] ?? 0, t[1] ?? 0];
};
const setOffset = (el: HTMLElement, x: number, y: number) => (el.style.translate = x || y ? `${Math.round(x)}px ${Math.round(y)}px` : "");

/** How far down the page the bars over the work reach (the ribbon, the top bar): windows stay under it. */
export function barsBottom(): number {
  let b = 0;
  for (const id of ["ribbon", "topbar"]) {
    const e = document.getElementById(id);
    if (!e || e.hidden || !e.getClientRects().length) continue;
    // (2D design covers them: its own windows are not kept under the 3D bars.)
    if (document.body.classList.contains("d2-on")) continue;
    b = Math.max(b, e.getBoundingClientRect().bottom);
  }
  return b;
}

/** The window moved by as little as it takes to be on the screen and under the bars (its height cut to fit, if need be). */
export function keepInView(el: HTMLElement): void {
  if (!el.isConnected || !el.getClientRects().length) return;
  const r = el.getBoundingClientRect();
  const top = barsBottom() + 4;
  const room = innerHeight - top - 4;
  if (r.height > room && room > 120) {
    el.style.maxHeight = `${Math.floor(room)}px`;
    el.style.overflowY = "auto";
  }
  const h = Math.min(r.height, room);
  let [x, y] = offsetOf(el);
  if (r.top < top) y += top - r.top;
  else if (r.top + h > innerHeight - 4) y -= Math.min(r.top - top, r.top + h - (innerHeight - 4));
  if (r.right > innerWidth - 4) x -= Math.min(r.left - 4, r.right - (innerWidth - 4));
  else if (r.left < 4) x += 4 - r.left;
  const [x0, y0] = offsetOf(el);
  if (Math.abs(x - x0) > 0.5 || Math.abs(y - y0) > 0.5) setOffset(el, x, y);
}

export function installWindowMove(): void {
  const seen = new WeakSet<HTMLElement>();
  const ro = new ResizeObserver((es) => {
    for (const e of es) keepInView(e.target as HTMLElement);
  });
  const meet = (el: HTMLElement) => {
    if (seen.has(el) || el.parentElement?.closest(SEL)) return;
    seen.add(el);
    el.classList.add("wm-on");
    const p = places()[windowKey(el)];
    if (p) setOffset(el, p[0], p[1]);
    requestAnimationFrame(() => keepInView(el));
    ro.observe(el);
  };
  const scan = (root: ParentNode) => {
    if (root instanceof HTMLElement && root.matches(SEL)) meet(root);
    for (const el of Array.from(root.querySelectorAll<HTMLElement>(SEL))) meet(el);
  };
  scan(document);
  new MutationObserver((recs) => {
    for (const r of recs) for (const n of Array.from(r.addedNodes)) if (n instanceof HTMLElement) scan(n);
  }).observe(document.body, { childList: true, subtree: true });
  addEventListener("resize", () => {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(".wm-on"))) keepInView(el);
  });

  const headOf = (t: HTMLElement): { win: HTMLElement; head: HTMLElement } | null => {
    // (Only a window's own title bar - the first row of it -, not a heading further down. The title's text is a
    // .panel-title inside that bar: from it, up to the bar.)
    for (let head = t.closest<HTMLElement>(HEAD); head; head = head.parentElement?.closest<HTMLElement>(HEAD) ?? null) {
      const win = head.parentElement;
      if (win?.classList.contains("wm-on")) return { win, head };
    }
    return null;
  };
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0) return;
      const t = e.target as HTMLElement;
      if (t.closest("button, input, textarea, select, a, [contenteditable], .switch")) return;
      const got = headOf(t);
      if (!got) return;
      const { win } = got;
      // (Its edges are for sizing it.)
      if (win.style.cursor && win.style.cursor.endsWith("resize")) return;
      const [ox, oy] = offsetOf(win);
      const x0 = e.clientX;
      const y0 = e.clientY;
      let moved = false;
      const move = (m: PointerEvent) => {
        const dx = m.clientX - x0;
        const dy = m.clientY - y0;
        if (!moved && Math.hypot(dx, dy) < 4) return;
        if (!moved) win.classList.add("wm-moving");
        moved = true;
        setOffset(win, ox + dx, oy + dy);
        keepInView(win);
      };
      const up = () => {
        removeEventListener("pointermove", move, true);
        removeEventListener("pointerup", up, true);
        removeEventListener("pointercancel", up, true);
        win.classList.remove("wm-moving");
        if (moved) settings.set("winPos" as never, { ...places(), [windowKey(win)]: offsetOf(win) } as never);
      };
      addEventListener("pointermove", move, true);
      addEventListener("pointerup", up, true);
      addEventListener("pointercancel", up, true);
    },
    true,
  );
  // Double click on the title bar: back where it came.
  document.addEventListener("dblclick", (e) => {
    const got = headOf(e.target as HTMLElement);
    if (!got || (e.target as HTMLElement).closest("button, input")) return;
    const all = { ...places() };
    delete all[windowKey(got.win)];
    settings.set("winPos" as never, all as never);
    setOffset(got.win, 0, 0);
    keepInView(got.win);
  });
}
