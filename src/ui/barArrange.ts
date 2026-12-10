import { settings } from "../settings";
import { tr } from "../i18n";
import { shiftBar } from "./barsEdit";
import { mergeOrder, slotAt } from "./barOrder";

export { mergeOrder, slotAt };

/**
 * The side bars arranged on the bar itself, as the bar at the bottom is: hold a button (a press that stays still for a
 * moment, mouse or finger) and the bar comes loose - drag that button up or down to its new place, drag the grip at
 * the top to move the whole bar along the edge, × takes a button off (Customize bars brings it back). Tap ✓, or
 * anywhere off the bar, when done; ⚙ there opens Customize bars (and the right mouse button does, as before).
 * The order, what is off and the place are kept in the settings, the same ones Customize bars sets.
 */

export interface ArrangeHost {
  /** Which bar: its buttons carry data-left / data-right with their ids. */
  which: "left" | "right";
  /** Every button the bar can hold, in the order now set (the ones taken off too). */
  all(): string[];
  /** Draw the bar again from the settings. */
  apply(): void;
  /** Customize bars, at this bar's tab. */
  openWindow(): void;
}

const HOLD_MS = 420;
const SLOP = 8;

const keys = (w: "left" | "right") =>
  w === "left" ? ({ order: "leftRailOrder", hide: "leftRailHide", shift: "leftRailShift" } as const) : ({ order: "rightRailOrder", hide: "rightRailHide", shift: "rightRailShift" } as const);

export function arrangeable(bar: HTMLElement, host: ArrangeHost): void {
  const attr = host.which === "left" ? "left" : "right";
  const k = keys(host.which);
  let arranging = false;
  let holdTimer = 0;
  let swallowClick = false;
  let press: { id: number; x: number; y: number; btn: HTMLElement | null; held: boolean; moved: boolean } | null = null;

  const buttons = (): HTMLElement[] =>
    Array.from(bar.querySelectorAll<HTMLElement>(`:scope > [data-${attr}]`))
      .filter((b) => !b.classList.contains("bar-off") && b.offsetParent !== null)
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);

  // The bits only seen while it is loose: the grip, ✓, and × on each button.
  const extras: HTMLElement[] = [];
  const decorate = () => {
    for (const e of extras.splice(0)) e.remove();
    if (!arranging) return;
    const grip = document.createElement("div");
    grip.className = "bar-arr-grip";
    grip.title = tr("Drag to move the bar along the edge");
    grip.textContent = "⋮⋮";
    grip.style.order = "-1";
    grip.addEventListener("pointerdown", (e) => moveBar(e, grip));
    const done = document.createElement("button");
    done.className = "bar-arr-done";
    done.title = tr("Done");
    done.textContent = "✓";
    done.style.order = "9999";
    done.addEventListener("click", (e) => (e.stopPropagation(), stop()));
    const more = document.createElement("button");
    more.className = "bar-arr-done bar-arr-more";
    more.title = tr("Customize bars");
    more.textContent = "⚙";
    more.style.order = "9998";
    more.addEventListener("click", (e) => (e.stopPropagation(), stop(), host.openWindow()));
    bar.prepend(grip);
    bar.append(more, done);
    extras.push(grip, more, done);
    for (const b of buttons()) {
      const x = document.createElement("span");
      x.className = "bar-arr-x";
      x.textContent = "×";
      x.title = tr("Take it off the bar");
      x.addEventListener("pointerdown", (e) => e.stopPropagation());
      x.addEventListener("click", (e) => {
        e.stopPropagation();
        e.preventDefault();
        const id = b.dataset[attr]!;
        const hide = settings.value[k.hide] as string[];
        if (buttons().length <= 1) return;
        settings.set(k.hide, [...hide, id]);
        host.apply();
        decorate();
      });
      b.append(x);
      extras.push(x);
    }
  };

  const outside = (e: PointerEvent) => {
    if (!bar.contains(e.target as Node)) stop();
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

  /** The grip dragged: the whole bar along its edge. */
  const moveBar = (e: PointerEvent, grip: HTMLElement) => {
    e.preventDefault();
    e.stopPropagation();
    grip.setPointerCapture(e.pointerId);
    const y0 = e.clientY;
    const s0 = settings.value[k.shift] as number;
    let v = s0;
    const mv = (m: PointerEvent) => {
      v = s0 + (m.clientY - y0);
      shiftBar(bar, v);
    };
    const up = () => {
      grip.removeEventListener("pointermove", mv);
      grip.removeEventListener("pointerup", up);
      grip.removeEventListener("pointercancel", up);
      const room = Math.max(0, window.innerHeight / 2 - 60);
      settings.set(k.shift, Math.round(Math.max(-room, Math.min(room, v))));
    };
    grip.addEventListener("pointermove", mv);
    grip.addEventListener("pointerup", up);
    grip.addEventListener("pointercancel", up);
  };

  /** A button dragged up or down: the others make room, and it lands where it is let go. */
  let drag: { btn: HTMLElement; list: HTMLElement[]; from: number; to: number; mids: number[]; step: number; y0: number } | null = null;
  const beginDrag = (btn: HTMLElement, y: number) => {
    const list = buttons();
    const from = list.indexOf(btn);
    if (from < 0) return;
    const rects = list.map((b) => b.getBoundingClientRect());
    const gap = list.length > 1 ? rects[1].top - rects[0].bottom : 2;
    drag = { btn, list, from, to: from, mids: rects.map((r) => (r.top + r.bottom) / 2), step: rects[from].height + gap, y0: y };
    btn.classList.add("bar-arr-lift");
  };
  const dragTo = (y: number) => {
    if (!drag) return;
    const d = drag;
    d.btn.style.transform = `translateY(${y - d.y0}px)`;
    d.to = slotAt(d.mids, d.from, y);
    d.list.forEach((b, i) => {
      if (b === d.btn) return;
      const shift = d.from < d.to && i > d.from && i <= d.to ? -d.step : d.from > d.to && i < d.from && i >= d.to ? d.step : 0;
      b.style.transform = shift ? `translateY(${shift}px)` : "";
    });
  };
  const endDrag = () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    for (const b of d.list) b.style.transform = "";
    d.btn.classList.remove("bar-arr-lift");
    if (d.to === d.from) return;
    const ids = d.list.map((b) => b.dataset[attr]!);
    const [m] = ids.splice(d.from, 1);
    ids.splice(d.to, 0, m);
    settings.set(k.order, mergeOrder(host.all(), ids));
    host.apply();
    decorate();
  };

  bar.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0) return;
      const btn = (e.target as HTMLElement).closest<HTMLElement>(`[data-${attr}]`);
      if (!btn || !bar.contains(btn)) return;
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
        beginDrag(press.btn, press.y);
      }
      if (drag) {
        e.preventDefault();
        dragTo(e.clientY);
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
    if (arranging && !drag && !bar.querySelector(".bar-arr-grip")) decorate();
  }).observe(bar, { childList: true });
}

/** (For the tests.) */
export const __test = { HOLD_MS };
