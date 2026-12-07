// A radial menu (a wheel of tools round the pen or the pointer): the S Pen's side button held as the pen touches the
// screen, or the S key with a mouse, opens it there - the tools of what is picked, or your own tools (as set), or the
// groups of the line at the bottom; a group opens its own ring, the middle goes back (or closes).
// Your own tools: hold one (or press ✎ in the middle's ring) to edit the wheel - drag a tool onto another to swap
// them, × takes one off, + adds a tool (from the groups). After the radial menu of the Inpw Pro fork
// (1npw/supergeometry.app), made over for this app's tools. Settings → S Pen: Radial menu.

import { icons, type IconName } from "./icons";
import type { ToolItem } from "./ui";
import { el } from "./ui";
import { tr } from "../i18n";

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
  let paths = uniquePaths([...(own?.paths ?? [])], byPath);

  const size = Math.min(400, innerWidth - 24, innerHeight - 24);
  const place = () =>
    Object.assign(wheel.style, { width: `${size}px`, height: `${size}px`, left: `${Math.max(size / 2 + 12, Math.min(x, innerWidth - size / 2 - 12))}px`, top: `${Math.max(size / 2 + 12, Math.min(y, innerHeight - size / 2 - 12))}px` });
  const button = (it: ToolItem, a: number, r: number) => {
    const b = el("button", "radial-item");
    b.type = "button";
    b.style.left = `${size / 2 + Math.cos(a) * r}px`;
    b.style.top = `${size / 2 + Math.sin(a) * r}px`;
    const ic = el("span", "radial-icon");
    ic.innerHTML = icons[it.icon as IconName] ?? "";
    b.append(ic, el("span", "radial-label", it.label));
    if (it.children?.length && !it.run) b.append(el("span", "radial-kids", "›"));
    return b;
  };
  /** The wheel's tools as paths, to edit: every one shown on it (those under More too - Undo, Fit, Search with them). */
  const seed = (ring: ToolItem[]): string[] => own?.defaults?.() ?? ring.flatMap((s) => [...byPath].filter(([, v]) => v === s).map(([k]) => k).slice(0, 1));
  const ringOf = (n: number, i: number) => (i * Math.PI * 2) / Math.max(1, n) - Math.PI / 2;

  const draw = (entries: ToolItem[]) => {
    wheel.replaceChildren();
    wheel.classList.toggle("editing", editing);
    place();
    const r = size * 0.37;
    // ---- Editing your own: each tool with its ×, dragged onto another to swap; + to add; ✓ in the middle.
    if (editing && !adding) {
      const list = paths.map((p) => byPath.get(p)).filter((it): it is ToolItem => !!it);
      const shown = [...list, { id: "radial-add", label: "Add", icon: "plus" as IconName }];
      // (Many: an outer ring and an inner one, so every tool is there to move or take off - none under More.)
      const outer = shown.length > 12 ? Math.ceil(shown.length * 0.6) : shown.length;
      shown.forEach((it, i) => {
        const b = i < outer ? button(it, ringOf(outer, i), r) : button(it, ringOf(shown.length - outer, i - outer) + 0.3, r * 0.6);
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
      wheel.append(el("div", "radial-tip", paths.length ? "Drag a tool onto another to swap them" : "Add your tools with +"));
      return;
    }
    // ---- A ring of tools (or groups); in Add, a tool tapped goes onto the wheel.
    const usableEntries = usable(entries);
    const ring = adding || levels.length || own ? usableEntries : [...usableEntries, ...extra];
    const shown: ToolItem[] = ring.length > 12 ? [...ring.slice(0, 11), { id: "radial-more", label: "More", icon: "more" as IconName, children: ring.slice(11) }] : ring;
    shown.forEach((it, i) => {
      const b = button(it, ringOf(shown.length, i), r);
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
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        if (wasHeld) return;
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
  };

  /**
   * Add (+): a list of every tool there is, by group, with a search box - a tap puts a tool on the wheel or takes it
   * off (✓: on it already); a whole group can go on too (it opens its own ring). A tool that is in two groups is in both
   * here too, and goes on the wheel once.
   */
  const pickList = () => {
    wheel.replaceChildren();
    wheel.classList.remove("editing");
    const panel = el("div", "radial-pick");
    panel.addEventListener("pointerdown", (e) => e.stopPropagation());
    const head = el("div", "radial-pick-head");
    const search = el("input", "radial-pick-search") as HTMLInputElement;
    search.type = "search";
    search.placeholder = "Search tools";
    const done = el("button", "text-btn primary", "Done");
    head.append(search, done);
    const list = el("div", "radial-pick-list");
    panel.append(head, list);
    back.append(panel);
    const keyOf = (p: string) => {
      const it = byPath.get(p);
      return it ? toolKey(p, it) : p;
    };
    const onWheel = () => new Set(paths.map(keyOf));
    const fill = () => {
      const q = search.value.trim().toLowerCase();
      const on = onWheel();
      list.replaceChildren();
      const row = (path: string, it: ToolItem, label: string) => {
        const k = toolKey(path, it);
        const r = el("button", `radial-pick-row${on.has(k) ? " on" : ""}`);
        r.type = "button";
        const ic = el("span", "radial-icon");
        ic.innerHTML = icons[it.icon as IconName] ?? "";
        r.append(ic, el("span", "radial-pick-name", label), el("span", "radial-pick-tick", on.has(k) ? "✓" : "+"));
        r.addEventListener("click", () => {
          if (on.has(k)) paths = paths.filter((p) => keyOf(p) !== k);
          else paths.push(path);
          fill();
        });
        return r;
      };
      const section = (items: ToolItem[], at: string, title: string) => {
        const rows: HTMLElement[] = [];
        const groups: [ToolItem[], string, string][] = [];
        for (const it of usable(items)) {
          const path = at ? `${at}/${it.id}` : it.id;
          if (it.children?.length && !it.run) groups.push([it.children, path, title ? `${title} › ${it.label}` : it.label]);
          else {
            // (A tool in two groups is listed in both, as in the menus; ✓ on both once it is on the wheel - it goes on once.)
            // (Found by its name as shown - Polish too - or in English.)
            const words = [it.label, tr(it.label), it.sub ?? "", it.sub ? tr(it.sub) : ""].join(" ").toLowerCase();
            if (q && !words.includes(q)) continue;
            rows.push(row(path, it, it.label));
          }
        }
        if (rows.length) {
          const h = el("div", "radial-pick-group");
          h.append(el("span", "", title || "Main tools"));
          // (The whole group onto the wheel: it opens its own ring there.)
          const grp = at ? byPath.get(at) : undefined;
          if (grp && !q) {
            const k = toolKey(at, grp);
            const g = el("button", `radial-pick-all${on.has(k) ? " on" : ""}`, on.has(k) ? "✓ Group on the wheel" : "+ Whole group");
            g.type = "button";
            g.addEventListener("click", () => {
              if (on.has(k)) paths = paths.filter((p) => keyOf(p) !== k);
              else paths.push(at);
              fill();
            });
            h.append(g);
          }
          list.append(h, ...rows);
        }
        for (const [kids, path, t2] of groups) section(kids, path, t2);
      };
      section(own!.all, "", "");
      if (!list.childElementCount) list.append(el("div", "radial-pick-none", "No tool by that name"));
    };
    search.addEventListener("input", fill);
    done.addEventListener("click", () => {
      panel.remove();
      draw([]);
    });
    fill();
    if (matchMedia("(pointer: fine)").matches) search.focus();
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
