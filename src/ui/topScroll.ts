// The top bar pushed sideways by a finger (or the wheel) when its buttons do not all fit: the projects' tabs, File,
// Browser, History, More - every word whole, the ones past the edge a swipe away. The buttons are moved inside the bar
// (--tb-x) rather than the bar made a scrolling box: a scrolling box would cut off the menus that open under it.

const SLOP = 8;
/** Kept free at the screen's edges. */
const EDGE = 6;

export function topScroll(bar: HTMLElement): void {
  let x = 0;
  // (Of a button with its menu, the button alone is moved: on a phone the menus open at the bar's left end.)
  const kids = () => ([...bar.children] as HTMLElement[]).map((c) => (c.classList.contains("menu-wrap") ? (c.querySelector<HTMLElement>(":scope > button") ?? c) : c)).filter((c) => !c.classList.contains("wide") && c.getBoundingClientRect().width > 0);
  /** How far it can go: to the left (its end in sight) and to the right (its start in sight), from unmoved. */
  const range = (): [number, number] => {
    // (In the ribbon it is part of the ribbon's own row.)
    if (bar.closest("#ribbon") || document.body.classList.contains("presenting")) return [0, 0];
    const r = kids().map((c) => c.getBoundingClientRect());
    if (!r.length) return [0, 0];
    const b = bar.getBoundingClientRect();
    // (As drawn now: the Android app's fitting puts them back unmoved.)
    const now = bar.classList.contains("tb-scrolls") ? parseFloat(bar.style.getPropertyValue("--tb-x")) || 0 : 0;
    const left = Math.min(...r.map((q) => q.left)) - now;
    const right = Math.max(...r.map((q) => q.right)) - now;
    const over = right - Math.min(b.right, innerWidth - EDGE);
    const under = Math.max(b.left, EDGE) - left;
    return [over > 1 ? -over : 0, under > 1 ? under : 0];
  };
  /** A menu open under a button pushed near an edge: kept on the screen. */
  const menusIn = () => {
    for (const m of bar.querySelectorAll<HTMLElement>(".menu-wrap > .menu")) {
      m.style.translate = "";
      if (m.hidden || !bar.classList.contains("tb-scrolls")) continue;
      const q = m.getBoundingClientRect();
      if (!q.width) continue;
      // (Opening under its own button it goes along with it.)
      const by = getComputedStyle(m.parentElement!).position === "static" ? 0 : x;
      const d = by + Math.max(EDGE - q.left - by, Math.min(0, innerWidth - EDGE - q.right - by));
      // (Its own pixels are the page's times the bar's size.)
      if (d) m.style.translate = `${Math.round((d * m.offsetWidth) / q.width)}px 0`;
    }
  };
  const put = (to: number) => {
    const [lo, hi] = range();
    x = Math.max(lo, Math.min(hi, to));
    const on = lo < 0 || hi > 0;
    if (bar.classList.contains("tb-scrolls") !== on) bar.classList.toggle("tb-scrolls", on);
    const v = `${Math.round(x * 10) / 10}px`;
    if (bar.style.getPropertyValue("--tb-x") !== v) bar.style.setProperty("--tb-x", v);
    menusIn();
  };
  let queued = false;
  const again = () => {
    if (queued) return;
    queued = true;
    // (After the Android app's own fitting round the camera's hole, a frame or two later.)
    setTimeout(() => ((queued = false), put(x)), 80);
  };
  new ResizeObserver(again).observe(bar);
  new MutationObserver(again).observe(bar, { childList: true, subtree: true, characterData: true });
  new MutationObserver(menusIn).observe(bar, { attributes: true, attributeFilter: ["hidden"], subtree: true });
  window.addEventListener("resize", again);

  let press: { id: number; x: number; from: number; moving: boolean } | null = null;
  bar.addEventListener("pointerdown", (e) => {
    const t = e.target as HTMLElement;
    press = null;
    // (A mouse has the wheel; a tab dragged is put elsewhere; an open menu scrolls itself; the name being typed.)
    if (e.pointerType === "mouse" || t.closest(".menu, .tab, .bar-arr-grip, [contenteditable='true']:focus") || !bar.classList.contains("tb-scrolls")) return;
    press = { id: e.pointerId, x: e.clientX, from: x, moving: false };
  });
  window.addEventListener(
    "pointermove",
    (e) => {
      if (!press || e.pointerId !== press.id) return;
      const d = e.clientX - press.x;
      if (!press.moving) {
        if (Math.abs(d) < SLOP) return;
        // (Its buttons being arranged by hand: the finger moves a button, not the bar.)
        if (bar.querySelector(".bar-arr-lift")) return void (press = null);
        press.moving = true;
      }
      put(press.from + d);
    },
    true,
  );
  const end = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id) return;
    const moved = press.moving;
    press = null;
    if (!moved) return;
    // The tap that would end the swipe opens nothing.
    const stop = (c: Event) => (c.stopPropagation(), c.preventDefault());
    bar.addEventListener("click", stop, { capture: true, once: true });
    setTimeout(() => bar.removeEventListener("click", stop, true), 60);
  };
  window.addEventListener("pointerup", end, true);
  window.addEventListener("pointercancel", end, true);
  bar.addEventListener(
    "wheel",
    (e) => {
      if (!bar.classList.contains("tb-scrolls") || (e.target as HTMLElement).closest(".menu, .tab-strip")) return;
      e.preventDefault();
      put(x - (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY));
    },
    { passive: false },
  );
  // A button reached by the Tab key is brought into sight.
  bar.addEventListener("focusin", (e) => {
    const c = kids().find((q) => q.contains(e.target as Node));
    if (!c || press || (e.target as HTMLElement).closest(".menu") || !(e.target as HTMLElement).matches(":focus-visible")) return;
    const r = c.getBoundingClientRect();
    const b = bar.getBoundingClientRect();
    if (r.right > b.right) put(x - (r.right - b.right));
    else if (r.left < b.left) put(x + (b.left - r.left));
  });
  again();
}
