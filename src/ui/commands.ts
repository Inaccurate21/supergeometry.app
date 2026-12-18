// Commands by name: what a shortcut key or the search box runs. Everything
// the app offers is a ToolItem somewhere - the picked thing's tools in the
// left column, the bottom bar, the open window's buttons, the main menus -
// so a command is found by its label there, and run as a tap would run it.

import { icons } from "./icons";
import { caretAtEnd, caretToEnd, textField } from "./textField";
import { el, type ToolItem } from "./ui";
import { tr } from "../i18n";
import { comboOf, KEY_ACTIONS, keyOf, setKey, showKey } from "../keys";
import { shownKey } from "./keymap";
import { purposesFor, purposeTools } from "./purposes";

export interface Listed {
  label: string;
  /** Where it is: "Construct › Plane › Through 3 Points". */
  path: string;
  item: ToolItem;
}

/** Every item, sub-menus included (separators have no label). */
export function flatten(items: ToolItem[], path: string[] = []): Listed[] {
  return items.filter((it) => it.label).flatMap((it) => [{ label: it.label, path: [...path, it.label].join(" › "), item: it }, ...flatten(it.children ?? [], [...path, it.label])]);
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The first of `labels` that can be run now: what the picked thing offers
 * first (so E on a face is its Extrude), then the main menus.
 */
export function findAction(offered: ToolItem[], main: ToolItem[], labels: string[]): Listed | null {
  const lists = [flatten(offered), flatten(main)];
  for (const label of labels)
    for (const list of lists) {
      const hit = list.find((x) => same(x.label, label) && x.item.run && !x.item.disabled);
      if (hit) return hit;
    }
  return null;
}

/**
 * How well the typed letters fit a command, or null if they don't: every
 * letter in order, a letter at the start of a word or straight after the
 * last one counting more ("p3" finds Plane – Through 3 Points, "snu" Scale –
 * Non-uniform).
 */
export function score(query: string, text: string): number | null {
  const q = query.toLowerCase().replace(/\s+/g, "");
  if (!q) return 0;
  const t = text.toLowerCase();
  let at = -1;
  let total = 0;
  for (const ch of q) {
    const i = t.indexOf(ch, at + 1);
    if (i < 0) return null;
    const wordStart = i === 0 || !/[a-z0-9]/.test(t[i - 1]);
    total += (wordStart ? 3 : 1) + (i === at + 1 ? 2 : 0) - Math.min(1, (i - at - 1) * 0.05);
    at = i;
  }
  // A whole word typed, or the start of the name: better still.
  if (t.startsWith(q)) total += 4;
  return total - t.length * 0.01;
}

/** The commands used last (first: the latest), remembered on this device. */
const RECENT = "sg.recentCommands";
export function recent(): string[] {
  try {
    // (A damaged value - not a list, or not of names - is none: read as it was, the search threw each time it opened.)
    const got: unknown = JSON.parse(localStorage.getItem(RECENT) ?? "[]");
    return Array.isArray(got) ? got.filter((p): p is string => typeof p === "string") : [];
  } catch {
    return [];
  }
}
function remember(path: string): void {
  try {
    localStorage.setItem(RECENT, JSON.stringify([path, ...recent().filter((p) => p !== path)].slice(0, 8)));
  } catch {
    // (No storage here: nothing remembered.)
  }
}

/** Favourite commands (the star in the list), first in the S box. */
const FAV = "sg.favCommands";
export function favs(): string[] {
  try {
    return JSON.parse(localStorage.getItem(FAV) ?? "[]") as string[];
  } catch {
    return [];
  }
}
function toggleFav(path: string): void {
  const now = favs();
  try {
    localStorage.setItem(FAV, JSON.stringify(now.includes(path) ? now.filter((p) => p !== path) : [...now, path]));
  } catch {
    // (No storage here.)
  }
}

let openBox: HTMLElement | null = null;

/**
 * The search box (X or Ctrl+F): type part of a command's name, the list
 * narrows; ↑ ↓ pick, Enter (or a click) runs it, → completes the name, Esc
 * closes. What the picked thing offers comes first.
 */
export function openCommandSearch(offered: () => ToolItem[], main: () => ToolItem[], near?: { x: number; y: number }): void {
  if (openBox) return void openBox.querySelector<HTMLElement>(".cmd-input")?.focus();
  const box = el("div", "cmd-search");
  // (The S box: by the pointer, as Fusion's.)
  if (near) {
    box.classList.add("near");
    box.style.left = `${Math.max(8, Math.min(window.innerWidth - 348, near.x - 160))}px`;
    box.style.top = `${Math.max(8, Math.min(window.innerHeight - 440, near.y - 24))}px`;
  }
  const input = textField("cmd-input");
  input.placeholder = "Command, or what it is for…";
  input.setAttribute("aria-label", "Search commands");
  const list = el("div", "cmd-list");
  list.setAttribute("role", "listbox");
  box.append(input, list);
  document.body.append(box);
  openBox = box;

  // Each command once (the left column's copy of a main tool is the same command).
  const all = (): Listed[] => {
    const seen = new Set<string>();
    return [...flatten(offered()), ...flatten(main())].filter((x) => {
      if (!x.item.run || seen.has(x.path)) return false;
      seen.add(x.path);
      return true;
    });
  };
  let shown: Listed[] = [];
  let at = 0;
  // (Found by what they are for: from here on in `shown`, under a heading; each with its note on how.)
  let forFrom = -1;
  let forHead = "";
  const how = new Map<Listed, string>();

  const paint = () => {
    list.innerHTML = "";
    if (!shown.length) list.append(el("div", "cmd-empty", input.value.trim() ? "No command by that name or for that" : "Type a command's name, or what it is for (hole, thread, print…)"));
    shown.forEach((x, i) => {
      if (i === forFrom) {
        const h = el("div", "cmd-purpose");
        h.append(el("span", "cmd-purpose-k", forFrom ? "Also for that" : "Tools for that"), el("span", "cmd-purpose-v", forHead));
        list.append(h);
      }
      const row = el("button", `cmd-row${i === at ? " on" : ""}${x.item.disabled ? " off" : ""}`);
      row.type = "button";
      row.setAttribute("role", "option");
      row.innerHTML = icons[x.item.icon] ?? "";
      const words = el("span", "cmd-words");
      words.append(el("span", "cmd-label", x.label));
      const where = x.path.split(" › ").slice(0, -1).map((w) => tr(w)).join(" › ");
      const note = how.get(x);
      if (where || note || x.item.disabled) words.append(el("span", "cmd-where", x.item.disabled ? (x.item.why ?? "Not now") : note ? `${tr(note)}${where ? ` · ${where}` : ""}` : where));
      row.append(words);
      const key = shownKey(x.label, x.item.shortcut, document.body.classList.contains("sketching"));
      if (key) row.append(el("kbd", "cmd-key", key));
      // The star: a favourite, first in the box when nothing is typed.
      const fav = favs().includes(x.path);
      const star = el("span", `cmd-star${fav ? " on" : ""}`, fav ? "★" : "☆");
      star.title = fav ? "Remove from favourites" : "Add to favourites";
      star.addEventListener("pointerdown", (e) => (e.preventDefault(), e.stopPropagation()));
      star.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleFav(x.path);
        paint();
        input.focus();
      });
      row.append(star);
      row.addEventListener("pointerdown", (e) => e.preventDefault());
      row.addEventListener("click", () => run(i));
      list.append(row);
    });
    list.querySelector(".on")?.scrollIntoView({ block: "nearest" });
  };

  const filter = () => {
    const q = input.value.trim();
    const items = all();
    if (!q) {
      // Nothing typed: the favourites, the ones used last, then what the picked thing offers.
      const byPath = new Map(items.map((x) => [x.path, x]));
      const fav = favs().flatMap((p) => (byPath.has(p) ? [byPath.get(p)!] : []));
      const last = recent().flatMap((p) => (byPath.has(p) && !fav.some((f) => f.path === p) ? [byPath.get(p)!] : []));
      const here = flatten(offered()).filter((x) => x.item.run && !last.some((l) => l.path === x.path) && !fav.some((f) => f.path === x.path));
      shown = [...fav, ...last, ...here].slice(0, 16);
      forFrom = -1;
      how.clear();
    } else {
      const scored = items
        // (By its name as shown - Polish too - or as written in the code.)
        .map((x) => ({ x, s: Math.max(score(q, tr(x.label)) ?? -Infinity, score(q, x.label) ?? -Infinity, (score(q, x.path.split(" › ").map((w) => tr(w)).join(" › ")) ?? -Infinity) - 2, (score(q, x.path) ?? -Infinity) - 2) }))
        .filter((r) => r.s > -Infinity)
        .sort((a, b) => Number(!!a.x.item.disabled) - Number(!!b.x.item.disabled) || b.s - a.s || a.x.path.length - b.x.path.length);
      const named = scored.map((r) => r.x);
      const scoreOf = new Map(scored.map((r) => [r.x, r.s]));
      // By what it is for ("otwór": every tool that makes a hole), each tool once.
      const want = purposeTools(q);
      const seen = new Set<string>();
      const forIt = items
        .filter((x) => want.has(x.label.toLowerCase()))
        .sort((a, b) => want.get(a.label.toLowerCase())!.at - want.get(b.label.toLowerCase())!.at || Number(!!a.item.disabled) - Number(!!b.item.disabled) || a.path.length - b.path.length)
        .filter((x) => !seen.has(x.label.toLowerCase()) && !!seen.add(x.label.toLowerCase()));
      how.clear();
      for (const x of forIt) how.set(x, want.get(x.label.toLowerCase())!.how);
      if (forIt.length) {
        // (The best match by name first even when it is one of the tools for it too - "Szkic" typed: Sketch, not
        // whatever else has those letters; the other names only when they match about as well, not by a few
        // scattered letters.)
        const best = named[0];
        const bestS = best ? scoreOf.get(best)! : 0;
        const first = best && seen.has(best.label.toLowerCase()) ? [best] : [];
        const top = [...first, ...named.filter((x) => !seen.has(x.label.toLowerCase()) && scoreOf.get(x)! >= bestS - 6).slice(0, forIt.length > 8 ? 3 : 5)];
        shown = [...top, ...forIt.filter((x) => !first.includes(x))].slice(0, 24);
        forFrom = top.length;
        forHead = purposesFor(q).map((p) => tr(p.name)).join(" · ");
      } else {
        shown = named.slice(0, 12);
        forFrom = -1;
      }
    }
    at = Math.max(0, shown.findIndex((x) => !x.item.disabled));
    paint();
  };

  const close = () => {
    box.remove();
    openBox = null;
    document.removeEventListener("pointerdown", outside, true);
  };
  const run = (i: number) => {
    const x = shown[i];
    if (!x || x.item.disabled) return;
    close();
    remember(x.path);
    x.item.run!();
  };
  const outside = (e: PointerEvent) => {
    if (!box.contains(e.target as Node)) close();
  };

  input.addEventListener("input", filter);
  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") return void (e.preventDefault(), close());
    if (e.key === "Enter") return void (e.preventDefault(), run(at));
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!shown.length) return;
      at = (at + (e.key === "ArrowDown" ? 1 : shown.length - 1)) % shown.length;
      paint();
    }
    // → at the end of the text: the highlighted command's whole name.
    if (e.key === "ArrowRight" && caretAtEnd(input) && shown[at]) {
      e.preventDefault();
      input.value = shown[at].label;
      caretToEnd(input);
      filter();
    }
  });
  document.addEventListener("pointerdown", outside, true);
  filter();
  input.focus();
}

/** The keys, as the cheat sheet lists them. */
export const SHORTCUTS: [string, [string, string][]][] = [
  [
    "Sketch",
    [
      ["L", "Line"],
      ["A", "Arc"],
      ["C", "Circle"],
      ["R", "Rectangle"],
      ["G", "Polygon"],
      ["I", "Spline"],
      ["O", "Offset Edge"],
      ["T", "Trim"],
      ["Shift + letter", "A constraint (Shift+A Parallel, P Perpendicular, T Tangent, N Coincident, M Midpoint, C Concentric, V Horizontal/Vertical, E Equal, S Symmetry, L Lock)"],
      ["Enter", "Finish the shape"],
      ["Esc", "Step back"],
    ],
  ],
  [
    "View",
    [
      ["Ctrl (or Alt) + 1", "Default view"],
      ["Ctrl (or Alt) + 2 … 7", "Front, Back, Top, Bottom, Right, Left"],
      ["Space", "Zoom to the face under the pointer"],
      ["Ctrl + U / B / I", "Union / Subtract / Intersect"],
    ],
  ],
  [
    "Edit",
    [
      ["Tab / B / F / E / A", "While box-selecting: what it takes"],
      ["Ctrl + Z / Ctrl + Shift + Z", "Undo / Redo"],
      ["Delete", "Delete what's picked"],
    ],
  ],
];

/** The cheat sheet (the ? key, or Shortcuts in the search). */
export function showShortcuts(): void {
  const back = el("div", "dialog-back");
  const box = el("div", "dialog shortcuts");
  const head = el("div", "library-head");
  head.append(el("div", "panel-title", "Keyboard shortcuts"));
  const closeBtn = el("button", "icon-btn library-close");
  closeBtn.type = "button";
  closeBtn.title = "Close";
  closeBtn.innerHTML = icons.close;
  head.append(closeBtn);
  const body = el("div", "shortcuts-body");
  // The keys that can be changed: click one, press the new key (Backspace: none; the ↺: back to its own).
  body.append(el("div", "shortcuts-note", "Click a key to change it, then press the new one (Backspace: no key, Esc: leave it)."));
  const own = (k: string) => KEY_ACTIONS.find((a) => a.id === k)?.key ?? "";
  for (const group of ["General", "View", "Model", "Draw"] as const) {
    body.append(el("div", "shortcuts-group", group));
    for (const a of KEY_ACTIONS.filter((x) => x.group === group)) {
      const row = el("div", "shortcuts-row");
      const kb = el("button", "cmd-key shortcut-edit no-tr", showKey(keyOf(a.id)));
      const clash = () => KEY_ACTIONS.filter((x) => x.id !== a.id && keyOf(x.id) && keyOf(x.id) === keyOf(a.id) && !((x.id === "fit" && a.id === "fillet") || (x.id === "fillet" && a.id === "fit")));
      kb.title = "Click, then press the new key";
      kb.addEventListener("click", () => {
        kb.textContent = "…";
        kb.classList.add("waiting");
        const take = (e: KeyboardEvent) => {
          e.preventDefault();
          e.stopPropagation();
          if (e.key === "Escape") return done();
          if (e.key === "Backspace" || e.key === "Delete") return (setKey(a.id, ""), done());
          const c = comboOf(e);
          if (!c) return;
          setKey(a.id, c);
          done();
        };
        const done = () => {
          window.removeEventListener("keydown", take, true);
          kb.classList.remove("waiting");
          kb.textContent = showKey(keyOf(a.id));
          warn.textContent = clash().length ? `Also: ${clash().map((x) => tr(x.label)).join(", ")}` : "";
          reset.style.visibility = keyOf(a.id) === own(a.id) ? "hidden" : "";
        };
        window.addEventListener("keydown", take, true);
      });
      const reset = el("button", "icon-btn small", "↺");
      reset.title = "Its own key again";
      reset.style.visibility = keyOf(a.id) === own(a.id) ? "hidden" : "";
      reset.addEventListener("click", () => (setKey(a.id, null), (kb.textContent = showKey(keyOf(a.id))), (reset.style.visibility = "hidden")));
      const warn = el("span", "shortcuts-warn", clash().length ? `Also: ${clash().map((x) => tr(x.label)).join(", ")}` : "");
      const label = el("span", "", a.label);
      row.append(kb, label, warn, reset);
      body.append(row);
    }
  }
  body.append(el("div", "shortcuts-group", "Fixed keys"));
  for (const [group, rows] of SHORTCUTS) {
    body.append(el("div", "shortcuts-group", group));
    for (const [key, what] of rows) {
      const row = el("div", "shortcuts-row");
      // (A key is never put into Polish - the app leaves <kbd> alone - but words beside the keys are: "Ctrl (or Alt) + 1".)
      row.append(el("kbd", "cmd-key", /\b[a-z]{2,}\b/.test(key) ? tr(key) : key), el("span", "", what));
      body.append(row);
    }
  }
  box.append(head, body);
  back.append(box);
  const close = () => {
    back.remove();
    window.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") (e.preventDefault(), close());
    e.stopPropagation();
  };
  closeBtn.addEventListener("click", close);
  back.addEventListener("pointerdown", (ev) => ev.target === back && close());
  window.addEventListener("keydown", onKey, true);
  document.body.append(back);
}
