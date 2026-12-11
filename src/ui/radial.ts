// A radial menu (a wheel of tools round the pen or the pointer): the S Pen's side button held as the pen touches the
// screen, or the S key with a mouse, opens it there - the tools of what is picked, or your own tools (as set), or the
// groups of the line at the bottom; a group opens its own ring, the middle goes back (or closes).
// Your own tools: hold one (or press ✎ in the middle's ring) to edit the wheel - drag a tool onto another to swap
// them, × takes one off, + adds a tool (from the groups). After the radial menu of the Inpw Pro fork
// (1npw/supergeometry.app), made over for this app's tools. Settings → S Pen: Radial menu.

import { icons, type IconName } from "./icons";
import { purposeTools } from "./purposes";
import type { ToolItem } from "./ui";
import { el } from "./ui";
import { tr } from "../i18n";
import { settings } from "../settings";

let overlay: HTMLElement | null = null;

export function closeRadial(): void {
  overlay?.remove();
  overlay = null;
}

export function radialOpen(): boolean {
  return !!overlay;
}

/** Usable for the wheel: a tool that runs, or a group with tools in it (dividers and disabled ones left out). */
function usable(items: ToolItem[]): ToolItem[] {
  return items.filter((it) => !it.id.startsWith("---") && !it.disabled && (!!it.run || usable(it.children ?? []).length));
}

/** Every tool of a tree by its path ("create/extrude"): a wheel of your own keeps these. */
export function toolPaths(items: ToolItem[], at = ""): Map<string, ToolItem> {
  const out = new Map<string, ToolItem>();
  for (const it of items) {
    if (it.id.startsWith("---")) continue;
    const path = at ? `${at}/${it.id}` : it.id;
    // (A group too: on your wheel it opens its own ring, as on the line at the bottom.)
    if (it.run || it.children?.length) out.set(path, it);
    for (const [k, v] of toolPaths(it.children ?? [], path)) out.set(k, v);
  }
  return out;
}

/**
 * What makes two tools the same on the wheel: one tool can be in two groups (Fillet in Create and in Modify), and is
 * one tool for all that. (A freeform Box is not the Box of Create: kept apart.)
 */
export function toolKey(path: string, it: ToolItem): string {
  return `${it.children?.length && !it.run ? "group:" : ""}${it.label}${path.startsWith("freeform/") ? "#freeform" : ""}`;
}

/** Paths with each tool once (the first kept): the same tool from another group, or a path twice, left out. */
export function uniquePaths(paths: string[], byPath: Map<string, ToolItem>): string[] {
  const seen = new Set<string>();
  return paths.filter((p) => {
    const it = byPath.get(p);
    const k = it ? toolKey(p, it) : p;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** The paths of a tree's top tools and groups as the wheel shows them (your wheel before it is set). */
export function usableIds(items: ToolItem[]): string[] {
  return usable(items).map((it) => it.id);
}

/** How the wheel looks: 1, 2 or 3 rings of buttons on its first screen, their size, and their names shown or not. */
export interface RadialLook {
  rings: 1 | 2 | 3;
  size: "s" | "m" | "l";
  labels: boolean;
}

export function radialLook(): RadialLook {
  const v = settings.value;
  return { rings: v.radialRings, size: v.radialSize, labels: v.radialLabels };
}

/** A small window over the wheel: how it looks, changed at once. */
function lookPanel(host: HTMLElement, changed: () => void): void {
  host.querySelector(".radial-look")?.remove();
  const panel = el("div", "radial-pick radial-look");
  panel.addEventListener("pointerdown", (e) => e.stopPropagation());
  const head = el("div", "radial-pick-head");
  head.append(el("div", "radial-look-title", "Radial menu"));
  const done = el("button", "text-btn primary", "Done");
  done.addEventListener("click", () => (panel.remove(), changed()));
  head.append(done);
  const body = el("div", "radial-pick-list");
  const seg = <T extends string | number | boolean>(label: string, now: () => T, opts: [T, string][], set: (v: T) => void) => {
    const row = el("div", "radial-look-row");
    row.append(el("span", "radial-look-name", label));
    const g = el("div", "seg");
    const paint = () => g.querySelectorAll("button").forEach((b, i) => b.classList.toggle("on", opts[i][0] === now()));
    for (const [v, name] of opts) {
      const b = el("button", "seg-btn", name);
      b.type = "button";
      b.addEventListener("click", () => (set(v), paint(), changed()));
      g.append(b);
    }
    paint();
    row.append(g);
    body.append(row);
  };
  seg("Rings of buttons", () => settings.value.radialRings, [[1, "1"], [2, "2"], [3, "3"]], (v) => settings.set("radialRings", v));
  seg("Button size", () => settings.value.radialSize, [["s", "Small"], ["m", "Medium"], ["l", "Large"]], (v) => settings.set("radialSize", v));
  seg("Names under the icons", () => settings.value.radialLabels, [[true, "On"], [false, "Off"]], (v) => settings.set("radialLabels", v));
  body.append(el("div", "radial-look-note", "More rings show more of your tools at once, before More. In More, drag a tool onto ← to bring it to the first screen."));
  panel.append(head, body);
  host.append(panel);
}

/**
 * A list of every tool there is, by group, with a search box - a tap puts a tool in `paths` or takes it out (✓: in
 * it already); a whole group can go in too. A tool that is in two groups is in both here too, and goes in once.
 * Used by the radial menu's Add and by the bottom bar's own tools.
 */
export function toolPicker(host: HTMLElement, all: ToolItem[], get: () => string[], set: (paths: string[]) => void, done: () => void, onName = "On the wheel"): HTMLElement {
  host.querySelector(".radial-pick")?.remove();
  const byPath = toolPaths(all);
  const panel = el("div", "radial-pick");
  panel.addEventListener("pointerdown", (e) => e.stopPropagation());
  const head = el("div", "radial-pick-head");
  const search = el("input", "radial-pick-search") as HTMLInputElement;
  search.type = "search";
  search.placeholder = "Search tools";
  const ok = el("button", "text-btn primary", "Done");
  head.append(search, ok);
  const list = el("div", "radial-pick-list");
  panel.append(head, list);
  host.append(panel);
  const keyOf = (p: string) => {
    const it = byPath.get(p);
    return it ? toolKey(p, it) : p;
  };
  const fill = () => {
    const q = search.value.trim().toLowerCase();
    // (Or by what it is for: "otwór" lists every tool that makes a hole.)
    const forIt = purposeTools(q);
    const on = new Set(get().map(keyOf));
    list.replaceChildren();
    const toggle = (k: string, path: string) => {
      if (on.has(k)) set(get().filter((p) => keyOf(p) !== k));
      else set([...get(), path]);
      fill();
    };
    const row = (path: string, it: ToolItem) => {
      const k = toolKey(path, it);
      const r = el("button", `radial-pick-row${on.has(k) ? " on" : ""}`);
      r.type = "button";
      const ic = el("span", "radial-icon");
      ic.innerHTML = it.svg ?? icons[it.icon as IconName] ?? "";
      r.append(ic, el("span", "radial-pick-name", it.label), el("span", "radial-pick-tick", on.has(k) ? "✓" : "+"));
      r.title = on.has(k) ? onName : it.label;
      r.addEventListener("click", () => toggle(k, path));
      return r;
    };
    const section = (items: ToolItem[], at: string, title: string) => {
      const rows: HTMLElement[] = [];
      const groups: [ToolItem[], string, string][] = [];
      for (const it of usable(items)) {
        const path = at ? `${at}/${it.id}` : it.id;
        if (it.children?.length && !it.run) groups.push([it.children, path, title ? `${title} › ${tr(it.label)}` : tr(it.label)]);
        else {
          // (A tool in two groups is listed in both, as in the menus; found by its name as shown - Polish too - or in English.)
          const words = [it.label, tr(it.label), it.sub ?? "", it.sub ? tr(it.sub) : ""].join(" ").toLowerCase();
          if (q && !words.includes(q) && !forIt.has(it.label.toLowerCase())) continue;
          rows.push(row(path, it));
        }
      }
      if (rows.length) {
        const h = el("div", "radial-pick-group");
        h.append(el("span", "", title || "Main tools"));
        // (The whole group: it opens its own list or ring there.)
        const grp = at ? byPath.get(at) : undefined;
        if (grp && !q) {
          const k = toolKey(at, grp);
          const g = el("button", `radial-pick-all${on.has(k) ? " on" : ""}`, on.has(k) ? "✓ Whole group" : "+ Whole group");
          g.type = "button";
          g.addEventListener("click", () => toggle(k, at));
          h.append(g);
        }
        list.append(h, ...rows);
      }
      for (const [kids, path, t2] of groups) section(kids, path, t2);
    };
    section(all, "", "");
    if (!list.childElementCount) list.append(el("div", "radial-pick-none", "No tool by that name"));
  };
  search.addEventListener("input", fill);
  ok.addEventListener("click", () => (panel.remove(), done()));
  fill();
  if (matchMedia("(pointer: fine)").matches) search.focus();
  return panel;
}

export interface RadialOwn {
  /** Your tools, by path - [] for the groups as they are. */
  paths: string[];
  /** Every tool there is (the groups of the line at the bottom): what + adds from, and what a path names. */
  all: ToolItem[];
  save(paths: string[]): void;
  /** What the wheel has before it is set: every one of these is on it to edit (Undo, Fit, Search too). */
  defaults?(): string[];
}

/**
 * The wheel at (x, y). `own`: the wheel of your own tools (editable); without it the items are shown as they are
 * (a pick's tools). `extra`: buttons always on the ring (Undo, Fit, Search).
 */
export function openRadial(x: number, y: number, items: ToolItem[], own?: RadialOwn, extra: ToolItem[] = []): void {
  closeRadial();
  const back = el("div", "radial-back");
  const wheel = el("div", "radial-wheel");
  back.append(wheel);
  document.body.append(back);
  overlay = back;
  back.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    if (e.target === back) closeRadial();
  });
  back.addEventListener("contextmenu", (e) => e.preventDefault());
  const byPath = own ? toolPaths(own.all) : new Map<string, ToolItem>();
  const mine = () => (own?.paths ?? []).map((p) => byPath.get(p)).filter((it): it is ToolItem => !!it && !it.disabled);
  const levels: ToolItem[][] = [];
  let editing = false;
  /** Adding (+): the groups shown, a tool tapped goes onto the wheel. */
  let adding = false;
  /** What is shown now (drawn again after a drag let go elsewhere). */
  let current: ToolItem[] = [];
  let paths = uniquePaths([...(own?.paths ?? [])], byPath);

  // How it looks (Settings, or ⚙ while editing it): rings of buttons, their size, their names.
  let size = 400;
  /** The rings' radii, outer first: a button's width apart, so none runs into the next ring. */
  let radiiFor: (rings: number) => number[] = () => [148];
  const look = (rings?: number) => {
    const l = radialLook();
    const n = rings ?? l.rings;
    // (A button's size: small, medium, large - and with no names, a round one.)
    let item = l.size === "s" ? 64 : l.size === "l" ? 88 : 76;
    if (!l.labels) item = 56;
    const step = item + 6;
    // The innermost ring clear of the middle button (and, one ring only, roomy); each further one a button further out.
    const inner = n === 1 ? 148 * (item / 76) : n === 2 ? Math.max(108 * (item / 76), 27 + item / 2 + 10) : 27 + item / 2 + 12;
    const want = (inner + step * (n - 1) + item / 2 + 10) * 2;
    const room = Math.min(innerWidth - 24, innerHeight - 24);
    const f = Math.min(1, room / want);
    size = Math.round(want * f);
    radiiFor = (k: number) => {
      const rs: number[] = [];
      for (let i = k - 1; i >= 0; i--) rs.push((inner + step * i) * f);
      return rs;
    };
    // (Too little room for them at their size: smaller buttons, rather than buttons on top of each other.)
    wheel.classList.toggle("radial-small", l.size === "s" || (f < 0.9 && l.size !== "l"));
    wheel.classList.toggle("radial-large", l.size === "l" && f >= 0.9);
    wheel.classList.toggle("radial-nolabels", !l.labels);
    return l;
  };
  const place = () =>
    Object.assign(wheel.style, { width: `${size}px`, height: `${size}px`, left: `${Math.max(size / 2 + 12, Math.min(x, innerWidth - size / 2 - 12))}px`, top: `${Math.max(size / 2 + 12, Math.min(y, innerHeight - size / 2 - 12))}px` });
  const button = (it: ToolItem, a: number, r: number) => {
    const b = el("button", "radial-item");
    b.type = "button";
    b.style.left = `${size / 2 + Math.cos(a) * r}px`;
    b.style.top = `${size / 2 + Math.sin(a) * r}px`;
    const ic = el("span", "radial-icon");
    ic.innerHTML = it.svg ?? icons[it.icon as IconName] ?? "";
    b.append(ic, el("span", "radial-label", it.label));
    b.title = it.label;
    if (it.children?.length && !it.run) b.append(el("span", "radial-kids", "›"));
    return b;
  };
  /** The wheel's tools as paths, to edit: every one shown on it (those under More too - Undo, Fit, Search with them). */
  const seed = (ring: ToolItem[]): string[] => own?.defaults?.() ?? ring.flatMap((s) => [...byPath].filter(([, v]) => v === s).map(([k]) => k).slice(0, 1));
  const ringOf = (n: number, i: number) => (i * Math.PI * 2) / Math.max(1, n) - Math.PI / 2;
  /** How many buttons each ring holds (outer first), for 1, 2 or 3 rings. */
  const caps = (rings: number) => [12, 8, 5].slice(0, rings);
  /** How many rings `n` buttons need. */
  const ringsFor = (n: number) => (n <= 12 ? 1 : n <= 20 ? 2 : 3);
  /** Buttons laid on the rings, outer first; the last ring used takes what is left (editing: every tool shown). */
  const lay = (shown: ToolItem[], rings: number, make: (it: ToolItem, i: number, a: number, r: number) => void) => {
    // (The wheel sized for these rings: fewer tools take fewer rings, and a smaller wheel.)
    look(rings);
    place();
    const radii = radiiFor(rings);
    const cap = caps(rings);
    let at = 0;
    for (let k = 0; k < rings && at < shown.length; k++) {
      const n = k === rings - 1 ? shown.length - at : Math.min(cap[k], shown.length - at);
      for (let j = 0; j < n; j++) make(shown[at + j], at + j, ringOf(n, j) + (k % 2 ? Math.PI / Math.max(1, n) : 0), radii[k]);
      at += n;
    }
  };
  /** The path of a tool: the one it has on the wheel, else where it is among the groups. */
  const pathOf = (it: ToolItem) => paths.find((p) => byPath.get(p) === it) ?? [...byPath].find(([, v]) => v === it)?.[0];

  const draw = (entries: ToolItem[]) => {
    current = entries;
    wheel.replaceChildren();
    wheel.classList.toggle("editing", editing);
    const l = look();
    place();
    // ---- Editing your own: each tool with its ×, dragged onto another to swap; + to add; ⚙ how it looks; ✓ in the middle.
    if (editing && !adding) {
      const list = paths.map((p) => byPath.get(p)).filter((it): it is ToolItem => !!it);
      const shown = [...list, { id: "radial-add", label: "Add", icon: "plus" as IconName }];
      // (Every tool there to move or take off - none under More: as many rings as they need.)
      lay(shown, Math.max(Math.min(l.rings, ringsFor(shown.length)), ringsFor(shown.length)), (it, i, a, r) => {
        const b = button(it, a, r);
        if (it.id === "radial-add") {
          b.classList.add("radial-add");
          b.addEventListener("click", (e) => (e.stopPropagation(), pickList()));
        } else {
          const x0 = el("span", "radial-x", "×");
          x0.title = "Take it off the wheel";
          x0.addEventListener("pointerdown", (e) => e.stopPropagation());
          x0.addEventListener("click", (e) => (e.stopPropagation(), paths.splice(i, 1), draw([])));
          b.append(x0);
          dragToSwap(b, i);
        }
        wheel.append(b);
      });
      const done = el("button", "radial-center radial-done", "✓");
      done.title = "Done";
      done.addEventListener("click", (e) => (e.stopPropagation(), own!.save([...paths]), (own!.paths = [...paths]), (editing = false), draw(mine().length ? mine() : [])));
      wheel.append(done);
      const cfg = el("button", "radial-cfg", "⚙");
      cfg.type = "button";
      cfg.title = "How the wheel looks: rings, size, names";
      cfg.addEventListener("pointerdown", (e) => e.stopPropagation());
      cfg.addEventListener("click", (e) => (e.stopPropagation(), lookPanel(back, () => draw([]))));
      wheel.append(cfg);
      wheel.append(el("div", "radial-tip", paths.length ? "Drag a tool onto another to swap them" : "Add your tools with +"));
      return;
    }
    // ---- Rings of tools (or groups); in Add, a tool tapped goes onto the wheel. Past what the rings hold: More.
    // (Tools brought to the first screen from More - a sketch's, a tool's own: first, in the order they were brought.)
    const front = settings.value.radialFront;
    const rank = (it: ToolItem) => {
      const k = front.indexOf(it.id);
      return k < 0 ? front.length : k;
    };
    const usableEntries = own || levels.length || adding ? usable(entries) : [...usable(entries)].sort((a, b) => rank(a) - rank(b));
    const ring = adding || levels.length || own ? usableEntries : [...usableEntries, ...extra];
    const rings = levels.length || adding ? 1 : l.rings;
    const cap = caps(rings).reduce((s, n) => s + n, 0);
    const shown: ToolItem[] = ring.length > cap ? [...ring.slice(0, cap - 1), { id: "radial-more", label: "More", icon: "more" as IconName, children: ring.slice(cap - 1) }] : ring;
    // (A group or More opened: its tools can be dragged onto ← to go on the first screen.)
    const ownMore = !adding && levels.length > 0;
    lay(shown, Math.min(rings, ringsFor(shown.length)), (it, _i, a, r) => {
      const b = button(it, a, r);
      let held = 0;
      let wasHeld = false;
      // A tool held (your own wheel): edit the wheel.
      if (own && !adding && !levels.length) {
        b.addEventListener("pointerdown", () => {
          wasHeld = false;
          held = window.setTimeout(() => {
            wasHeld = true;
            if (!paths.length) paths = seed(ring);
            editing = true;
            navigator.vibrate?.(15);
            draw([]);
          }, 550);
        });
        for (const t of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(t, () => clearTimeout(held));
      }
      // (On your own wheel a whole group can be brought too: it opens its own ring there.)
      if (ownMore && (own ? pathOf(it) : it.run)) dragToFront(b, it, caps(l.rings).reduce((s, n) => s + n, 0));
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        if (wasHeld || b.dataset.dragged) return;
        const kids = usable(it.children ?? []);
        if (kids.length && !it.run) {
          levels.push(entries);
          return draw(kids);
        }
        if (adding) {
          const path = [...byPath].find(([, v]) => v === it)?.[0];
          if (path && !paths.includes(path)) paths.push(path);
          adding = false;
          levels.length = 0;
          return draw([]);
        }
        closeRadial();
        it.run?.();
      });
      wheel.append(b);
    });
    const mid = el("button", "radial-center", levels.length ? "←" : adding ? "←" : own ? "✎" : "×");
    mid.type = "button";
    mid.title = levels.length || adding ? "Back" : own ? "Edit your wheel (or hold a tool)" : "Close";
    mid.addEventListener("click", (e) => {
      e.stopPropagation();
      const prev = levels.pop();
      if (prev) return draw(prev);
      if (adding) return ((adding = false), draw([]));
      if (own) {
        if (!paths.length) paths = seed(ring);
        editing = true;
        return draw([]);
      }
      closeRadial();
    });
    wheel.append(mid);
    if (ownMore) wheel.append(el("div", "radial-tip", "Drag a tool onto ← to put it on the first screen"));
  };

  /**
   * A tool in More, or in a group opened on the wheel, dragged onto ← (the middle): it goes onto the first screen, in
   * the last place before More (the tool that was there moves into More), and the first screen is shown. On a wheel
   * not your own (a sketch's tools, a tool's) it is remembered by the tool.
   */
  const dragToFront = (b: HTMLElement, it: ToolItem, cap: number) => {
    const overMid = (ev: PointerEvent) => {
      const c = wheel.querySelector(".radial-center")?.getBoundingClientRect();
      return !!c && Math.hypot(ev.clientX - (c.left + c.width / 2), ev.clientY - (c.top + c.height / 2)) < Math.max(40, c.width);
    };
    b.addEventListener("pointerdown", (e) => {
      const x0 = e.clientX;
      const y0 = e.clientY;
      const left0 = parseFloat(b.style.left);
      const top0 = parseFloat(b.style.top);
      let moved = false;
      delete b.dataset.dragged;
      try {
        b.setPointerCapture(e.pointerId);
      } catch {
        // (a synthetic pointer)
      }
      const move = (ev: PointerEvent) => {
        if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return;
        moved = true;
        b.classList.add("dragging");
        b.style.left = `${left0 + ev.clientX - x0}px`;
        b.style.top = `${top0 + ev.clientY - y0}px`;
        wheel.querySelector(".radial-center")?.classList.toggle("drop", overMid(ev));
      };
      const up = (ev: PointerEvent) => {
        b.removeEventListener("pointermove", move);
        b.removeEventListener("pointerup", up);
        b.removeEventListener("pointercancel", up);
        if (!moved) return;
        b.dataset.dragged = "1";
        const over = overMid(ev);
        if (over && !own) {
          settings.set("radialFront", [it.id, ...settings.value.radialFront.filter((f) => f !== it.id)].slice(0, 40));
          navigator.vibrate?.(15);
          const root = levels[0] ?? current;
          levels.length = 0;
          return draw(root);
        }
        const p = pathOf(it);
        if (over && p) {
          // (A wheel not set yet: the groups it shows are its tools now, then this one with them.)
          if (!paths.length) paths = seed(usable(own!.all));
          const k = toolKey(p, it);
          const rest = paths.filter((q) => {
            const v = byPath.get(q);
            return !(v && toolKey(q, v) === k);
          });
          rest.splice(Math.min(rest.length, Math.max(0, cap - 2)), 0, p);
          paths = rest;
          own!.save([...paths]);
          own!.paths = [...paths];
          navigator.vibrate?.(15);
          levels.length = 0;
          return draw(mine());
        }
        draw(current);
      };
      b.addEventListener("pointermove", move);
      b.addEventListener("pointerup", up);
      b.addEventListener("pointercancel", up);
    });
  };

  /** Add (+): every tool there is, to put on the wheel or take off it (see toolPicker). */
  const pickList = () => {
    wheel.replaceChildren();
    wheel.classList.remove("editing");
    toolPicker(back, own!.all, () => paths, (p) => (paths = p), () => draw([]), "On the wheel");
  };

  /** A tool of your wheel dragged onto another: the two swap places. */
  const dragToSwap = (b: HTMLElement, i: number) => {
    b.addEventListener("pointerdown", (e) => {
      if ((e.target as HTMLElement).classList.contains("radial-x")) return;
      e.preventDefault();
      const x0 = e.clientX;
      const y0 = e.clientY;
      const left0 = parseFloat(b.style.left);
      const top0 = parseFloat(b.style.top);
      let moved = false;
      try {
        b.setPointerCapture(e.pointerId);
      } catch {
        // (a synthetic pointer)
      }
      const move = (ev: PointerEvent) => {
        if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
        moved = true;
        b.classList.add("dragging");
        b.style.left = `${left0 + ev.clientX - x0}px`;
        b.style.top = `${top0 + ev.clientY - y0}px`;
      };
      const up = (ev: PointerEvent) => {
        b.removeEventListener("pointermove", move);
        b.removeEventListener("pointerup", up);
        b.removeEventListener("pointercancel", up);
        if (!moved) return;
        b.style.pointerEvents = "none";
        const under = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>(".radial-item");
        b.style.pointerEvents = "";
        const j = under ? [...wheel.querySelectorAll(".radial-item")].indexOf(under) : -1;
        if (j >= 0 && j < paths.length && j !== i) [paths[i], paths[j]] = [paths[j], paths[i]];
        draw([]);
      };
      b.addEventListener("pointermove", move);
      b.addEventListener("pointerup", up);
      b.addEventListener("pointercancel", up);
    });
  };

  draw(own ? (own.paths.length ? mine() : usable(own.all)) : items);
}

/** The wheel opened straight into editing (Settings → Edit the radial menu). */
export function editRadial(own: RadialOwn): void {
  openRadial(innerWidth / 2, innerHeight / 2, [], own);
  (overlay?.querySelector(".radial-center") as HTMLButtonElement | null)?.click();
}

if (typeof window !== "undefined") {
  window.addEventListener("resize", closeRadial);
  window.addEventListener("keydown", (e) => e.key === "Escape" && overlay && (e.stopPropagation(), closeRadial()), true);
}
