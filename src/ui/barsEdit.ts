import { settings, type OwnBar } from "../settings";
import { tr } from "../i18n";
import { ribbonConfig } from "./ribbon";
import { addOwnBar, duplicateBar, newOwnBar, pickInto, resolve, setOwnBar } from "./ownBars";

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
    // (A tool of yours put on it: by its name.)
    else if (id?.startsWith("+")) out.push({ id, label: c.title || id.slice(1) });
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
  const h = bar.offsetHeight || 120;
  const room = Math.max(0, Math.min(window.innerHeight / 2 - 60, (window.innerHeight - h) / 2 - 8));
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

// (Esc closes the topmost of the bar windows - customising the bars, workspaces, the ribbon's tools - as it closes the
// app's other windows. Their Done does no more than close them: what they change is set at once.)
if (typeof window !== "undefined")
  window.addEventListener(
    "keydown",
    (e) => {
      const all = document.querySelectorAll(".bar-cfg-back");
      if (e.key !== "Escape" || !all.length) return;
      e.preventDefault();
      e.stopPropagation();
      all[all.length - 1].remove();
    },
    true,
  );

/** The window: a tab for each bar (and each of your own), its buttons with a switch and ↑ ↓ to move each, how it looks and where it stands. */
export function editBars(host: BarsHost, first: string = "left"): void {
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
  let which: string = first;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) => {
    const e = document.createElement(tag);
    e.className = cls;
    if (text != null) e.textContent = tr(text);
    return e;
  };
  const set = (k: string, v: unknown) => {
    settings.set(k as never, v as never);
    host.apply();
  };
  const own = () => (which.startsWith("own:") ? settings.value.ownBars.find((b) => `own:${b.id}` === which) : undefined);
  const sw = (on: boolean, click: () => void, fixed = false) => {
    const b = el("button", `bars-cfg-sw${on ? " on" : ""}${fixed ? " fixed" : ""}`);
    b.setAttribute("role", "switch");
    b.setAttribute("aria-checked", String(on));
    b.addEventListener("click", click);
    return b;
  };
  const seg = <T>(name: string, now: T, opts: [T, string][], pick: (v: T) => void) => {
    const row = el("div", "radial-look-row bars-cfg-row");
    row.append(el("span", "radial-look-name", name));
    const g = el("div", "seg");
    for (const [v, label] of opts) {
      const b = el("button", `seg-btn${v === now ? " on" : ""}`, label);
      b.addEventListener("click", () => (pick(v), draw()));
      g.append(b);
    }
    row.append(g);
    return row;
  };
  const slider = (name: string, now: number, min: number, max: number, step: number, pick: (v: number) => void, show: (v: number) => string) => {
    const row = el("div", "radial-look-row bars-cfg-shift");
    row.append(el("span", "radial-look-name", name));
    const range = document.createElement("input");
    range.type = "range";
    range.min = String(min);
    range.max = String(max);
    range.step = String(step);
    range.value = String(now);
    const out = el("span", "bars-cfg-val");
    out.textContent = show(now);
    range.addEventListener("input", () => {
      out.textContent = show(Number(range.value));
      pick(Number(range.value));
    });
    row.append(range, out);
    return row;
  };
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const draw = () => {
    panel.replaceChildren();
    const head = el("div", "radial-pick-head");
    head.append(el("div", "radial-look-title", "Customize bars"));
    const done = el("button", "text-btn primary", "Done");
    done.addEventListener("click", () => back.remove());
    head.append(done);
    const tabs = el("div", "seg bars-cfg-tabs");
    const tabList: [string, string][] = [
      ["left", tr("Left bar")],
      ["right", tr("Right bar")],
      ["top", tr("Top bar")],
      ...settings.value.ownBars.map((b) => [`own:${b.id}`, b.name] as [string, string]),
    ];
    if (!tabList.some(([w]) => w === which)) which = "left";
    for (const [w, name] of tabList) {
      const b = el("button", `seg-btn${w === which ? " on" : ""}`);
      b.textContent = name;
      b.addEventListener("click", () => ((which = w), draw()));
      tabs.append(b);
    }
    const plus = el("button", "seg-btn bars-cfg-new", "+ New bar");
    plus.title = tr("A bar of your own: any tools and settings, anywhere");
    plus.addEventListener("click", () => {
      const b = newOwnBar();
      addOwnBar(b);
      which = `own:${b.id}`;
      draw();
    });
    tabs.append(plus);
    const body = el("div", "radial-pick-list");
    // Moving the bars: their grips shown, to drag any of them to an edge or anywhere.
    body.append(seg("Moving the bars", settings.value.barsUnlocked, [[false, "Locked"], [true, "Unlocked (grips)"]], (v) => set("barsUnlocked", v)));
    const ob = own();
    if (which === "top") {
      // The ribbon: the tools at the top, under this bar, instead of the bar at the bottom.
      const row = el("div", "radial-look-row bars-cfg-row");
      const on = !!settings.value.ribbon;
      const more = el("button", "text-btn", "Ribbon…");
      more.addEventListener("click", () => (back.remove(), ribbonConfig()));
      row.append(
        sw(on, () => (set("ribbon", !on), draw())),
        el("span", "radial-look-name", "Ribbon: the tools at the top (instead of the bar at the bottom)"),
        more,
      );
      body.append(row);
      body.append(slider("Size", settings.value.topBarZoom, 0.7, 1.4, 0.05, (v) => set("topBarZoom", v), pct));
      const row2 = el("div", "radial-look-row bars-cfg-row");
      row2.append(
        sw(settings.value.topBarCompact, () => (set("topBarCompact", !settings.value.topBarCompact), draw())),
        el("span", "radial-look-name", "Logo as the icon alone (more room)"),
      );
      body.append(row2);
    } else if (ob) {
      const name = document.createElement("input");
      name.className = "bars-cfg-name";
      name.value = ob.name;
      name.placeholder = tr("Name");
      name.addEventListener("change", () => setOwnBar(ob.id, { name: name.value.trim() || ob.name }));
      const row = el("div", "radial-look-row bars-cfg-row");
      row.append(
        sw(!ob.hidden, () => (setOwnBar(ob.id, { hidden: !ob.hidden }), draw())),
        name,
      );
      body.append(row);
      body.append(slider("Size", ob.zoom, 0.6, 1.8, 0.05, (v) => setOwnBar(ob.id, { zoom: v }), pct));
      body.append(seg("Names under the icons", ob.labels, [[true, "Shown"], [false, "Hidden"]], (v) => setOwnBar(ob.id, { labels: v })));
      body.append(seg("Columns", ob.cols, [[1, "One"], [2, "Two"]], (v) => setOwnBar(ob.id, { cols: v })));
      body.append(
        seg<OwnBar["dock"]>(
          "Where",
          ob.dock,
          [
            ["left", "Left edge"],
            ["right", "Right edge"],
            ["top", "Top"],
            ["bottom", "Bottom"],
            ["float", "Anywhere"],
          ],
          (v) => setOwnBar(ob.id, { dock: v }),
        ),
      );
      if (ob.dock === "float") body.append(seg("Shape", ob.vertical, [[true, "Column"], [false, "Row"]], (v) => setOwnBar(ob.id, { vertical: v })));
    } else {
      const w = which as "left" | "right";
      body.append(slider("Size", settings.value[`${w}RailZoom`], 0.6, 1.8, 0.05, (v) => set(`${w}RailZoom`, v), pct));
      body.append(seg("Names under the icons", settings.value[`${w}RailLabels`], [[true, "Shown"], [false, "Hidden"]], (v) => set(`${w}RailLabels`, v)));
      body.append(seg("Columns", settings.value[`${w}RailCols`], [[1, "One"], [2, "Two"]], (v) => set(`${w}RailCols`, v)));
      const at = settings.value[`${w}RailAt`];
      if (at.length === 2) {
        const row = el("div", "radial-look-row");
        const home = el("button", "text-btn", "Back to its edge");
        home.addEventListener("click", () => (set(`${w}RailAt`, []), draw()));
        row.append(el("span", "radial-look-name", "Moved off its edge"), home);
        body.append(row);
      } else {
        const key = `${w}RailShift` as const;
        const room = Math.round(Math.max(0, window.innerHeight / 2 - 60));
        const row = slider("Place on the edge", settings.value[key], -room, room, 4, (v) => set(key, v), (v) => `${Math.round(v)} px`);
        const home = el("button", "text-btn", w === "right" ? "Top" : "Middle");
        home.title = tr("Where it was at first");
        home.addEventListener("click", () => (set(key, 0), draw()));
        row.append(home);
        body.append(row);
      }
    }
    // + Tools and settings of any kind, and a copy of this bar.
    const acts = el("div", "radial-look-row bars-cfg-acts");
    const add = el("button", "text-btn primary", "+ Tools and settings…");
    add.addEventListener("click", () => {
      const key = which === "top" ? "topBarExtra" : which === "left" ? "leftRailExtra" : which === "right" ? "rightRailExtra" : null;
      if (key) pickInto(() => settings.value[key], (p) => settings.set(key, p), tr("On the bar"), draw);
      else if (ob) pickInto(() => settings.value.ownBars.find((b) => b.id === ob.id)?.items ?? [], (p) => setOwnBar(ob.id, { items: p }), tr("On the bar"), draw);
    });
    const dup = el("button", "text-btn", "Duplicate");
    dup.title = tr("A copy of this bar, to keep only some of its buttons");
    dup.addEventListener("click", () => {
      const b = duplicateBar(ob ? ob.id : which);
      if (b) (which = `own:${b.id}`), draw();
    });
    acts.append(add, dup);
    if (ob) {
      const del = el("button", "text-btn danger", "Delete bar");
      del.addEventListener("click", () => (setOwnBar(ob.id, null), (which = "left"), draw()));
      acts.append(del);
    }
    body.append(acts);
    // Its buttons.
    const label = (id: string) => (id.startsWith("+") ? tr(resolve(id.slice(1))?.label ?? id.slice(1)) : id);
    if (ob) {
      ob.items.forEach((p, i) => {
        const row = el("div", "radial-look-row bars-cfg-row");
        const x = el("button", "text-btn bars-cfg-mv", "×");
        x.title = tr("Take it off the bar");
        x.addEventListener("click", () => (setOwnBar(ob.id, { items: ob.items.filter((_, j) => j !== i) }), draw()));
        row.append(x, el("span", "radial-look-name", resolve(p)?.label ?? p), arrows(i, ob.items.length, which, (d) => {
          const items = ob.items.slice();
          [items[i], items[i + d]] = [items[i + d], items[i]];
          setOwnBar(ob.id, { items });
          draw();
        }));
        body.append(row);
      });
    } else {
      const k = KEYS[which as Which];
      const extraKey = which === "top" ? "topBarExtra" : which === "left" ? "leftRailExtra" : "rightRailExtra";
      const base = which === "left" ? host.leftAll() : which === "right" ? host.rightAll() : topEntries();
      const entries: BarEntry[] = [...base.filter((e) => !e.id.startsWith("+")), ...settings.value[extraKey].map((p) => ({ id: `+${p}`, label: label(`+${p}`) }))];
      const list = ordered(which as Which, entries);
      const hide = settings.value[k.hide] as string[];
      list.forEach((e, i) => {
        const row = el("div", "radial-look-row bars-cfg-row");
        const mine = e.id.startsWith("+");
        const on = mine || !hide.includes(e.id) || !!e.fixed;
        const s = mine
          ? el("button", "text-btn bars-cfg-mv", "×")
          : sw(
              on,
              () => {
                if (e.fixed) return;
                set(k.hide, on ? [...hide, e.id] : hide.filter((h) => h !== e.id));
                draw();
              },
              !!e.fixed,
            );
        if (mine) {
          s.title = tr("Take it off the bar");
          s.addEventListener("click", () => (set(extraKey, settings.value[extraKey].filter((p) => `+${p}` !== e.id)), draw()));
        } else s.title = e.fixed ? tr("Always on the bar") : on ? tr("Shown - tap to take it off") : tr("Taken off - tap to show it");
        const name = el("span", `radial-look-name${on ? "" : " off"}`);
        name.textContent = mine ? e.label : tr(e.label);
        row.append(s, name, arrows(i, list.length, which, (d) => {
          const ids = list.map((x) => x.id);
          [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
          set(k.order, ids);
          draw();
        }));
        body.append(row);
      });
      const reset = el("button", "text-btn", "As at first");
      reset.addEventListener("click", () => {
        set(k.order, []);
        set(k.hide, []);
        set(extraKey, []);
        if (k.shift) set(k.shift, 0);
        if (which !== "top") {
          set(`${which}RailAt`, []);
          set(`${which}RailZoom`, 1);
          set(`${which}RailLabels`, true);
          set(`${which}RailCols`, 1);
        } else (set("topBarZoom", 1), set("topBarCompact", false));
        draw();
      });
      const foot = el("div", "radial-look-row");
      foot.append(el("span", "radial-look-name", "Every button as it came"), reset);
      body.append(foot);
    }
    body.append(el("div", "radial-look-note", "A button taken off a bar is still in the menus, on the wheel and in Search. Hold a button of a bar to arrange it there: drag buttons, + adds, × takes off; unlocked, the grip moves the bar to any edge or anywhere."));
    panel.append(head, tabs, body);
  };
  const arrows = (i: number, n: number, w: string, go: (d: number) => void) => {
    const moves = el("div", "bar-cfg-btns");
    const row = w === "top" || (w.startsWith("own:") && own() && !own()!.vertical && own()!.dock !== "left" && own()!.dock !== "right");
    for (const [d, label, glyph] of [
      [-1, row ? "Move left" : "Move up", row ? "←" : "↑"],
      [1, row ? "Move right" : "Move down", row ? "→" : "↓"],
    ] as [number, string, string][]) {
      const b = el("button", "text-btn bars-cfg-mv");
      b.textContent = glyph;
      b.title = tr(label);
      b.disabled = i + d < 0 || i + d >= n;
      b.addEventListener("click", () => go(d));
      moves.append(b);
    }
    return moves;
  };
  draw();
}
