import { settings } from "../settings";
import { tr } from "../i18n";
import { ribbonConfig } from "./ribbon";

/**
 * The bars around the view, set as you like (More › Customize bars, or a right-click / long press on a bar): which
 * buttons the left bar, the right bar and the top bar show and in what order, and how far each side bar is moved up
 * or down. Nothing taken off is gone: every tool stays in the menus, the wheel and Search.
 */

export interface BarEntry {
  id: string;
  label: string;
  /** It cannot be taken off (File and More on the top bar). */
  fixed?: boolean;
}

type Which = "left" | "right" | "top";

const KEYS = {
  left: { order: "leftRailOrder", hide: "leftRailHide", shift: "leftRailShift" },
  right: { order: "rightRailOrder", hide: "rightRailHide", shift: "rightRailShift" },
  top: { order: "topBarOrder", hide: "topBarHide", shift: null },
} as const;

/** The entries of a bar in the order you set (new ones, never ordered, after them, as they come). */
export function ordered<T extends { id: string }>(which: Which, all: T[]): T[] {
  const order = settings.value[KEYS[which].order] as string[];
  const at = (id: string) => {
    const i = order.indexOf(id);
    return i < 0 ? order.length + all.findIndex((x) => x.id === id) : i;
  };
  return [...all].sort((a, b) => at(a.id) - at(b.id));
}

export function hiddenOn(which: Which, id: string): boolean {
  return (settings.value[KEYS[which].hide] as string[]).includes(id);
}

/** What the top bar holds, each child marked with its id (data-top). */
export function topEntries(): BarEntry[] {
  const bar = document.getElementById("topbar");
  if (!bar) return [];
  const names: Record<string, string> = { brand: "Logo", project: "Project name", file: "File", items: "Browser", history: "History", more: "More" };
  const out: BarEntry[] = [];
  for (const c of Array.from(bar.children) as HTMLElement[]) {
    if (!c.dataset.top) {
      const id = c.classList.contains("brand") ? "brand" : c.id === "project-name" ? "project" : c.querySelector("#file-btn") ? "file" : c.id === "items-btn" ? "items" : c.id === "history-btn" ? "history" : c.querySelector("#more-btn") ? "more" : "";
      if (id) c.dataset.top = id;
    }
    const id = c.dataset.top;
    if (id && names[id]) out.push({ id, label: names[id], fixed: id === "file" || id === "more" });
  }
  return out;
}

/**
 * The top bar's parts, each the run of elements that go together: the project's name with the tabs on either side
 * of it (and the phone's tabs button), File with its menu, and so on. Moved as a whole.
 */
function topGroups(bar: HTMLElement): Map<string, HTMLElement[]> {
  topEntries();
  const groups = new Map<string, HTMLElement[]>();
  let current = "";
  for (const c of Array.from(bar.children) as HTMLElement[]) {
    if (c.classList.contains("hole-gap")) continue;
    if (c.dataset.top) current = c.dataset.top;
    // (What has no id of its own - the tabs, Enter VR - goes with the part before it; the tabs before the name, with it.)
    else if (!current || c.classList.contains("tab-pre")) current = c.classList.contains("tab-pre") ? "project" : current || "brand";
    if (!groups.has(current)) groups.set(current, []);
    groups.get(current)!.push(c);
  }
  return groups;
}

/**
 * The top bar as set: its parts in your order (the elements themselves moved, so what reads the bar from left to
 * right - the Android app's gap for the camera, the tabs - sees it as it is shown), and the ones taken off.
 */
export function applyTopBar(): void {
  const bar = document.getElementById("topbar");
  if (!bar) return;
  const entries = topEntries();
  for (const e of entries) bar.querySelector<HTMLElement>(`:scope > [data-top="${e.id}"]`)?.classList.toggle("bar-off", !e.fixed && hiddenOn("top", e.id));
  // (Nothing of yours set: left as the app makes it.)
  if (!(settings.value.topBarOrder as string[]).length) return;
  const want = ordered("top", entries).map((e) => e.id);
  const groups = topGroups(bar);
  const now = [...groups.keys()].filter((k) => want.includes(k));
  if (now.join() === want.filter((k) => groups.has(k)).join()) return;
  // (The camera's gap is worked out again once the bar has changed.)
  bar.querySelector(":scope > .hole-gap")?.remove();
  for (const id of want) for (const el of groups.get(id) ?? []) bar.append(el);
  for (const [id, els] of groups) if (!want.includes(id)) for (const el of els) bar.append(el);
}

/** The right bar as set: order, the ones taken off, moved up or down. */
export function applyRightBar(): void {
  const col = document.getElementById("right-col");
  if (!col) return;
  const btns = Array.from(col.querySelectorAll<HTMLElement>(":scope > [data-right]"));
  const list = ordered("right", btns.map((b) => ({ id: b.dataset.right! })));
  list.forEach((e, i) => {
    const b = btns.find((x) => x.dataset.right === e.id)!;
    b.style.order = String(i);
    b.classList.toggle("bar-off", hiddenOn("right", e.id));
  });
  shiftBar(col, settings.value.rightRailShift);
}

export function shiftBar(bar: HTMLElement, px: number): void {
  // (Kept on the screen: no further than a half of the room there is, less the bar's own half.)
  const room = Math.max(0, window.innerHeight / 2 - 60);
  const v = Math.max(-room, Math.min(room, px));
  bar.style.translate = v ? `0 ${Math.round(v)}px` : "";
}

export interface BarsHost {
  /** Every button the left bar can show (on it now or not). */
  leftAll(): BarEntry[];
  /** Every button of the right bar. */
  rightAll(): BarEntry[];
  /** Draw the bars again as now set. */
  apply(): void;
}

/** The window: a tab for each bar, its buttons with a switch and ↑ ↓ to move each, and the side bars' place. */
export function editBars(host: BarsHost, first: Which = "left"): void {
  document.querySelector(".bars-cfg-back")?.remove();
  const back = document.createElement("div");
  back.className = "bar-cfg-back bars-cfg-back";
  back.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    if (e.target === back) back.remove();
  });
  const panel = document.createElement("div");
  panel.className = "radial-pick radial-look bars-cfg";
  panel.addEventListener("pointerdown", (e) => e.stopPropagation());
  back.append(panel);
  document.body.append(back);
  let which: Which = first;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) => {
    const e = document.createElement(tag);
    e.className = cls;
    if (text != null) e.textContent = tr(text);
    return e;
  };
  const entries = (): BarEntry[] => (which === "left" ? host.leftAll() : which === "right" ? host.rightAll() : topEntries());
  const set = (k: string, v: unknown) => {
    settings.set(k as never, v as never);
    host.apply();
  };
  const draw = () => {
    panel.replaceChildren();
    const head = el("div", "radial-pick-head");
    head.append(el("div", "radial-look-title", "Customize bars"));
    const done = el("button", "text-btn primary", "Done");
    done.addEventListener("click", () => back.remove());
    head.append(done);
    const tabs = el("div", "seg bars-cfg-tabs");
    for (const [w, name] of [["left", "Left bar"], ["right", "Right bar"], ["top", "Top bar"]] as [Which, string][]) {
      const b = el("button", `seg-btn${w === which ? " on" : ""}`, name);
      b.addEventListener("click", () => ((which = w), draw()));
      tabs.append(b);
    }
    const body = el("div", "radial-pick-list");
    const k = KEYS[which];
    // The ribbon: the tools at the top, under this bar, instead of the bar at the bottom.
    if (which === "top") {
      const row = el("div", "radial-look-row bars-cfg-row");
      const on = !!settings.value.ribbon;
      const sw = el("button", `bars-cfg-sw${on ? " on" : ""}`);
      sw.setAttribute("role", "switch");
      sw.setAttribute("aria-checked", String(on));
      sw.addEventListener("click", () => (set("ribbon", !on), draw()));
      const more = el("button", "text-btn", "Ribbon…");
      more.addEventListener("click", () => (back.remove(), ribbonConfig()));
      row.append(sw, el("span", "radial-look-name", "Ribbon: the tools at the top (instead of the bar at the bottom)"), more);
      body.append(row);
    }
    const list = ordered(which, entries());
    const hide = settings.value[k.hide] as string[];
    list.forEach((e, i) => {
      const row = el("div", "radial-look-row bars-cfg-row");
      const on = !hide.includes(e.id) || !!e.fixed;
      const sw = el("button", `bars-cfg-sw${on ? " on" : ""}${e.fixed ? " fixed" : ""}`);
      sw.setAttribute("role", "switch");
      sw.setAttribute("aria-checked", String(on));
      sw.title = e.fixed ? tr("Always on the bar") : on ? tr("Shown - tap to take it off") : tr("Taken off - tap to show it");
      sw.addEventListener("click", () => {
        if (e.fixed) return;
        set(k.hide, on ? [...hide, e.id] : hide.filter((h) => h !== e.id));
        draw();
      });
      const name = el("span", `radial-look-name${on ? "" : " off"}`, e.label);
      const moves = el("div", "bar-cfg-btns");
      const move = (d: number, label: string, glyph: string) => {
        const b = el("button", "text-btn bars-cfg-mv");
        b.textContent = glyph;
        b.title = tr(label);
        b.disabled = i + d < 0 || i + d >= list.length;
        b.addEventListener("click", () => {
          const ids = list.map((x) => x.id);
          [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
          set(k.order, ids);
          draw();
        });
        moves.append(b);
      };
      move(-1, which === "top" ? "Move left" : "Move up", which === "top" ? "←" : "↑");
      move(1, which === "top" ? "Move right" : "Move down", which === "top" ? "→" : "↓");
      row.append(sw, name, moves);
      body.append(row);
    });
    if (k.shift) {
      const key = k.shift;
      const row = el("div", "radial-look-row bars-cfg-shift");
      row.append(el("span", "radial-look-name", "Place on the edge"));
      const room = Math.round(Math.max(0, window.innerHeight / 2 - 60));
      const range = document.createElement("input");
      range.type = "range";
      range.min = String(-room);
      range.max = String(room);
      range.step = "4";
      range.value = String(settings.value[key]);
      range.addEventListener("input", () => set(key, Number(range.value)));
      const home = el("button", "text-btn", which === "right" ? "Top" : "Middle");
      home.title = tr("Where it was at first");
      home.addEventListener("click", () => ((range.value = "0"), set(key, 0)));
      row.append(range, home);
      body.append(row);
    }
    const reset = el("button", "text-btn", "As at first");
    reset.addEventListener("click", () => {
      set(k.order, []);
      set(k.hide, []);
      if (k.shift) set(k.shift, 0);
      draw();
    });
    const foot = el("div", "radial-look-row");
    foot.append(el("span", "radial-look-name", "Every button as it came"), reset);
    body.append(foot);
    body.append(el("div", "radial-look-note", "A button taken off a bar is still in the menus, on the wheel and in Search. Right-click a bar, or hold it, to open this window."));
    panel.append(head, tabs, body);
  };
  draw();
}
