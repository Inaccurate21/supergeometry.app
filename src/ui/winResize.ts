import { settings } from "../settings";
import { resizeTarget, type Edge } from "./winResizeMath";

/**
 * Every window sized by hand: take one by an edge or a corner (with a mouse the pointer says where; on a touch screen
 * by a lower corner) and pull it wider, narrower, taller or shorter. The size is kept for that kind of window (in the
 * settings, so it outlives updates) and it opens at it the next time; a double-click or double-tap on its corner
 * gives back the size it came with. The edge stays where the pointer leaves it, however the window is placed.
 */

/** The windows: dialogs, pickers, the small floating windows, the Browser and History, the calculator, the studio. */
const SEL = [
  ".dialog",
  ".radial-pick",
  ".sel-filter",
  ".sk-move-dlg",
  "#items",
  "#history",
  ".calc",
  ".render-studio",
  ".cut-preview",
  ".d2-osnap",
].join(",");

/** (Classes that say what a window is made of or how it stands now, not which window it is.) */
const GENERIC = new Set(["dialog", "radial-pick", "radial-look", "sel-filter", "floating", "wr-on", "wr-sized", "wr-busy", "open", "on", "hidden", "see-through", "moving", "docked", "min"]);

export function windowKey(el: HTMLElement): string {
  if (el.id) return `#${el.id}`;
  const own = Array.from(el.classList).filter((c) => !GENERIC.has(c));
  const base = Array.from(el.classList).find((c) => GENERIC.has(c) && !c.startsWith("wr-")) ?? el.tagName.toLowerCase();
  return own.length ? `${base}.${own.sort().join(".")}` : base;
}

const MIN_W = 180;
const MIN_H = 110;

function sizes(): Record<string, [number, number]> {
  return (settings.value.winSizes ?? {}) as Record<string, [number, number]>;
}

function applySize(el: HTMLElement): void {
  const s = sizes()[windowKey(el)];
  if (!s) return;
  const w = Math.max(MIN_W, Math.min(window.innerWidth - 8, s[0]));
  const h = Math.max(MIN_H, Math.min(window.innerHeight - 8, s[1]));
  el.style.width = `${w}px`;
  el.style.maxWidth = "none";
  el.style.height = `${h}px`;
  el.style.maxHeight = "none";
  el.classList.add("wr-sized");
}

function forget(el: HTMLElement): void {
  const all = { ...sizes() };
  delete all[windowKey(el)];
  settings.set("winSizes" as never, all as never);
  for (const p of ["width", "maxWidth", "height", "maxHeight", "translate"] as const) el.style[p] = "";
  el.classList.remove("wr-sized");
}

/** Where on the window the pointer is: the edges and corners it would take, or none. */
function edgeAt(el: HTMLElement, x: number, y: number, touch: boolean): Edge | null {
  const r = el.getBoundingClientRect();
  if (x < r.left - 1 || x > r.right + 1 || y < r.top - 1 || y > r.bottom + 1) return null;
  if (touch) {
    // (A finger: only the lower corners, where nothing else is pulled - the top is where windows are moved from.)
    const c = 24;
    if (y > r.bottom - c && x > r.right - c) return "se";
    if (y > r.bottom - c && x < r.left + c) return "sw";
    return null;
  }
  const m = 6;
  const c = 14;
  const n = y < r.top + m;
  const s = y > r.bottom - m;
  const w = x < r.left + m;
  const e = x > r.right - m;
  const cn = y < r.top + c;
  const cs = y > r.bottom - c;
  const cw = x < r.left + c;
  const ce = x > r.right - c;
  if ((s && ce) || (e && cs)) return "se";
  if ((s && cw) || (w && cs)) return "sw";
  if ((n && ce) || (e && cn)) return "ne";
  if ((n && cw) || (w && cn)) return "nw";
  if (s) return "s";
  if (e) return "e";
  if (w) return "w";
  if (n) return "n";
  return null;
}

const CURSOR: Record<Edge, string> = { n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize", ne: "nesw-resize", sw: "nesw-resize", nw: "nwse-resize", se: "nwse-resize" };

export function installWindowResize(): void {
  const seen = new WeakSet<HTMLElement>();
  const meet = (el: HTMLElement) => {
    if (seen.has(el) && el.classList.contains("wr-on")) return;
    // (A window inside another is not sized on its own.)
    if (el.parentElement?.closest(SEL)) return;
    seen.add(el);
    el.classList.add("wr-on");
    applySize(el);
  };
  const scan = (root: ParentNode) => {
    if (root instanceof HTMLElement && root.matches(SEL)) meet(root);
    for (const el of Array.from(root.querySelectorAll<HTMLElement>(SEL))) meet(el);
  };
  scan(document);
  new MutationObserver((recs) => {
    for (const r of recs) for (const n of Array.from(r.addedNodes)) if (n instanceof HTMLElement) scan(n);
  }).observe(document.body, { childList: true, subtree: true });

  let hoverEl: HTMLElement | null = null;
  const windowAt = (t: EventTarget | null): HTMLElement | null => {
    const el = (t as HTMLElement | null)?.closest?.<HTMLElement>(".wr-on");
    return el ?? null;
  };
  // The pointer over an edge (a mouse): the cursor says it can be pulled.
  document.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse" || e.buttons || !settings.value.winResize) return;
      const el = windowAt(e.target);
      const edge = el && !(e.target as HTMLElement).closest("button, input, textarea, select, a, [contenteditable]") ? edgeAt(el, e.clientX, e.clientY, false) : null;
      if (hoverEl && hoverEl !== el) hoverEl.style.cursor = "";
      hoverEl = el;
      if (el) el.style.cursor = edge ? CURSOR[edge] : "";
    },
    true,
  );

  // A finger on a lower corner: the page is not panned by it (the browser took the touch over after a few pixels and
  // cancelled the pull - the window grew by a little only).
  document.addEventListener(
    "touchstart",
    (e) => {
      if (!settings.value.winResize || e.touches.length !== 1) return;
      const el = windowAt(e.target);
      if (!el || (e.target as HTMLElement).closest("button, input, textarea, select, a, [contenteditable]")) return;
      if (edgeAt(el, e.touches[0].clientX, e.touches[0].clientY, true)) e.preventDefault();
    },
    { capture: true, passive: false },
  );

  let lastTap = { t: 0, key: "" };
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0 || !settings.value.winResize) return;
      const el = windowAt(e.target);
      if (!el) return;
      const t = e.target as HTMLElement;
      const touch = e.pointerType !== "mouse";
      // (A button, a field or a list's scroll bar by an edge or in a corner is used as it is - with a mouse too: a
      // window's × in its corner was taken for the corner, and the click came to nothing.)
      if (t.closest("button, input, textarea, select, a, [contenteditable]")) return;
      const edge = edgeAt(el, e.clientX, e.clientY, touch);
      if (!edge) return;
      e.preventDefault();
      e.stopPropagation();
      // Twice on the corner: the size it came with.
      const key = windowKey(el);
      const now = performance.now();
      if (now - lastTap.t < 350 && lastTap.key === key) {
        lastTap = { t: 0, key: "" };
        forget(el);
        return;
      }
      lastTap = { t: now, key };
      const r0 = el.getBoundingClientRect();
      const tr0 = (el.style.translate || "0px 0px").split(/\s+/).map((v) => parseFloat(v) || 0);
      let ox = tr0[0];
      let oy = tr0[1] ?? 0;
      const x0 = e.clientX;
      const y0 = e.clientY;
      el.classList.add("wr-busy");
      document.body.style.cursor = CURSOR[edge];
      let size: [number, number] = [r0.width, r0.height];
      const move = (m: PointerEvent) => {
        const want = resizeTarget(r0, edge, m.clientX - x0, m.clientY - y0, { minW: MIN_W, minH: MIN_H, maxW: window.innerWidth - 8, maxH: window.innerHeight - 8 });
        el.style.maxWidth = "none";
        el.style.maxHeight = "none";
        el.style.width = `${want.width}px`;
        el.style.height = `${want.height}px`;
        el.classList.add("wr-sized");
        // (However the window is placed - centred, from an edge, moved by hand - the side not pulled stays put.)
        const r = el.getBoundingClientRect();
        ox += want.left - r.left;
        oy += want.top - r.top;
        el.style.translate = `${Math.round(ox)}px ${Math.round(oy)}px`;
        size = [Math.round(want.width), Math.round(want.height)];
      };
      const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
        el.classList.remove("wr-busy");
        document.body.style.cursor = "";
        if (Math.abs(size[0] - r0.width) < 2 && Math.abs(size[1] - r0.height) < 2) return;
        settings.set("winSizes" as never, { ...sizes(), [key]: size } as never);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    },
    true,
  );
}
