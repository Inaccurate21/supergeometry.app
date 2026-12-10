import { tr } from "../i18n";
import { mergeOrder, moved, slotAt, slotNear } from "./barOrder";

export { mergeOrder, slotAt };

/**
 * A bar arranged on the bar itself, as the bar at the bottom is: hold a button (a press that stays still for a
 * moment, mouse or finger) and the bar comes loose - drag that button to its new place (along a column, a row, or in
 * two columns), drag the grip to move the whole bar (to any edge, or anywhere), × takes a button off, + adds tools
 * and settings. Tap ✓, or anywhere off the bar, when done; ⚙ there opens Customize bars.
 * The same for the side bars, the top bar and bars of your own: what each keeps, the host says.
 */

export interface ArrangeHost {
  /** The data attribute its buttons carry their ids in (data-left, data-right, data-top, data-own). */
  attr: string;
  /** Every button the bar can hold, in the order now set (the ones taken off too). */
  all(): string[];
  /** The new order (every id, as all() gives them). */
  setOrder(ids: string[]): void;
  /** A button taken off (false: it cannot be - the last one, File...). */
  remove(id: string): boolean;
  /** + : tools and settings to put on it. */
  add?(): void;
  /** Draw the bar again from the settings. */
  apply(): void;
  /** Customize bars, at this bar. */
  openWindow(): void;
  /** The grip dragged: the bar moved (else it has no grip). */
  moveBar?(e: PointerEvent, grip: HTMLElement): void;
  /** Buttons a hold does not loosen it at (File's menu open...). */
  holdOk?(btn: HTMLElement, target: HTMLElement): boolean;
}

const HOLD_MS = 420;
const SLOP = 8;

export function arrangeable(bar: HTMLElement, host: ArrangeHost): { start(): void; stop(): void; arranging(): boolean } {
  const attr = host.attr;
  const sel = `:scope > [data-${attr}]`;
  let arranging = false;
  let holdTimer = 0;
  let swallowClick = false;
  let press: { id: number; x: number; y: number; btn: HTMLElement | null; held: boolean; moved: boolean } | null = null;

  const buttons = (): HTMLElement[] => {
    const list = Array.from(bar.querySelectorAll<HTMLElement>(sel)).filter((b) => !b.classList.contains("bar-off") && b.offsetParent !== null);
    // (In the order shown: by row, then along it.)
    return list.sort((a, b) => {
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      return Math.abs(ra.top - rb.top) > 4 ? ra.top - rb.top : ra.left - rb.left;
    });
  };

  // The bits only seen while it is loose: the grip, +, ⚙, ✓, and × on each button.
  const extras: HTMLElement[] = [];
  const decorate = () => {
    for (const e of extras.splice(0)) e.remove();
    if (!arranging) return;
    const tail: HTMLElement[] = [];
    if (host.moveBar) {
      const grip = document.createElement("div");
      grip.className = "bar-arr-grip";
      grip.title = tr("Drag to move the bar (to an edge, or anywhere)");
      grip.textContent = "⋮⋮";
      grip.style.order = "-1";
      grip.addEventListener("pointerdown", (e) => host.moveBar!(e, grip));
      bar.prepend(grip);
      extras.push(grip);
    }
    const button = (cls: string, text: string, title: string, run: () => void) => {
      const b = document.createElement("button");
      b.className = `bar-arr-done ${cls}`;
      b.title = tr(title);
      b.textContent = text;
      b.addEventListener("click", (e) => (e.stopPropagation(), run()));
      tail.push(b);
    };
    if (host.add) button("bar-arr-add", "+", "Add tools and settings", () => host.add!());
    button("bar-arr-more", "⚙", "Customize bars", () => (stop(), host.openWindow()));
    button("bar-arr-ok", "✓", "Done", () => stop());
    tail.forEach((b, i) => (b.style.order = String(9997 + i)));
    bar.append(...tail);
    extras.push(...tail);
    for (const b of buttons()) {
      const x = document.createElement("span");
      x.className = "bar-arr-x";
      x.textContent = "×";
      x.title = tr("Take it off the bar");
      x.addEventListener("pointerdown", (e) => e.stopPropagation());
      x.addEventListener("click", (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (buttons().length <= 1) return;
        if (!host.remove(b.dataset[attr]!)) return;
        host.apply();
        decorate();
      });
      b.append(x);
      extras.push(x);
    }
  };

  const outside = (e: PointerEvent) => {
    const t = e.target as HTMLElement;
    // (The picker + opens, and the menus, are not "off the bar".)
    if (!bar.contains(t) && !t.closest(".bar-cfg-back, .radial-pick, .ctx-menu")) stop();
  };
  const start = () => {
    if (arranging) return;
    arranging = true;
    bar.classList.add("bar-arranging");
    navigator.vibrate?.(15);
    decorate();
    setTimeout(() => document.addEventListener("pointerdown", outside, true), 0);
  };
  const stop = () => {
    if (!arranging) return;
    arranging = false;
    bar.classList.remove("bar-arranging");
    document.removeEventListener("pointerdown", outside, true);
    decorate();
    host.apply();
  };

  /** A button dragged: the others make room, and it lands where it is let go. */
  let drag: { btn: HTMLElement; list: HTMLElement[]; from: number; to: number; rects: DOMRect[]; x0: number; y0: number } | null = null;
  const beginDrag = (btn: HTMLElement, x: number, y: number) => {
    const list = buttons();
    const from = list.indexOf(btn);
    if (from < 0) return;
    drag = { btn, list, from, to: from, rects: list.map((b) => b.getBoundingClientRect()), x0: x, y0: y };
    btn.classList.add("bar-arr-lift");
  };
  const dragTo = (x: number, y: number) => {
    if (!drag) return;
    const d = drag;
    d.btn.style.transform = `translate(${x - d.x0}px, ${y - d.y0}px)`;
    d.to = slotNear(
      d.rects.map((r) => ({ x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 })),
      d.from,
      x,
      y,
    );
    // (Each one between moves into its neighbour's place.)
    d.list.forEach((b, i) => {
      if (b === d.btn) return;
      const j = d.from < d.to && i > d.from && i <= d.to ? i - 1 : d.from > d.to && i < d.from && i >= d.to ? i + 1 : i;
      const dx = d.rects[j].left - d.rects[i].left;
      const dy = d.rects[j].top - d.rects[i].top;
      b.style.transform = dx || dy ? `translate(${dx}px, ${dy}px)` : "";
    });
  };
  const endDrag = () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    for (const b of d.list) b.style.transform = "";
    d.btn.classList.remove("bar-arr-lift");
    if (d.to === d.from) return;
    const ids = moved(
      d.list.map((b) => b.dataset[attr]!),
      d.from,
      d.to,
    );
    host.setOrder(mergeOrder(host.all(), ids));
    host.apply();
    decorate();
  };

  bar.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0) return;
      const btn = (e.target as HTMLElement).closest<HTMLElement>(`[data-${attr}]`);
      if (!btn || btn.parentElement !== bar) return;
      if (host.holdOk && !host.holdOk(btn, e.target as HTMLElement)) return;
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, btn, held: false, moved: false };
      if (arranging) {
        // (Loose already: a drag moves it at once.)
        press.held = true;
        return;
      }
      clearTimeout(holdTimer);
      holdTimer = window.setTimeout(() => {
        if (!press || press.moved) return;
        press.held = true;
        start();
      }, HOLD_MS);
    },
    true,
  );
  window.addEventListener(
    "pointermove",
    (e) => {
      if (!press || e.pointerId !== press.id) return;
      const far = Math.hypot(e.clientX - press.x, e.clientY - press.y) > SLOP;
      if (!press.held) {
        if (far) {
          press.moved = true;
          clearTimeout(holdTimer);
        }
        return;
      }
      if (!drag && far && press.btn) {
        press.moved = true;
        beginDrag(press.btn, press.x, press.y);
      }
      if (drag) {
        e.preventDefault();
        dragTo(e.clientX, e.clientY);
      }
    },
    { passive: false },
  );
  const release = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id) return;
    clearTimeout(holdTimer);
    const p = press;
    press = null;
    if (drag) {
      endDrag();
      swallowClick = true;
      return;
    }
    // Held still and let go (not yet loose before): the bar stays loose to arrange, the click does not run the tool.
    if (p.held) swallowClick = true;
  };
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", (e) => {
    if (press && e.pointerId === press.id) {
      clearTimeout(holdTimer);
      press = null;
      if (drag) endDrag();
    }
  });
  // (The click that ends a hold or a drag is not a tap on the tool.)
  bar.addEventListener(
    "click",
    (e) => {
      if (swallowClick || arranging) {
        swallowClick = false;
        if ((e.target as HTMLElement).closest(".bar-arr-done")) return;
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true,
  );
  // A touch screen's long press makes a context menu too: while arranging it does nothing; with the mouse, the
  // right button opens Customize bars as before.
  bar.addEventListener(
    "contextmenu",
    (e) => {
      if (arranging || (press && press.held)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  // (A bar drawn again while loose - a tool switched on, say - gets its × back.)
  new MutationObserver(() => {
    if (arranging && !drag && !bar.querySelector(":scope > .bar-arr-ok")) decorate();
  }).observe(bar, { childList: true });
  return { start, stop, arranging: () => arranging };
}

/** (For the tests.) */
export const __test = { HOLD_MS };
