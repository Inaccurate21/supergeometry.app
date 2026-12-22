import { settings, type OwnBar, type Settings } from "../settings";
import { tr } from "../i18n";
import { icons, type IconName } from "./icons";
import type { ToolItem, UI } from "./ui";
import { toolPaths, toolPicker } from "./radial";
import { dockFor, keepOn, ownPlace, type Dock } from "./barOrder";
import { arrangeable } from "./barArrange";
import { applyRightBar, applyTopBar, ordered, shiftBar, topEntries } from "./barsEdit";

/**
 * The bars made yours: on the side bars and the top bar any tool, setting or menu command of the app (+ while a bar
 * is loose, or Customize bars), each bar as big as you like, with or without names, in one column or two; with the
 * bars unlocked a grip on each to drag it anywhere, or to an edge to dock it there; and bars of your own - new ones,
 * or a copy of a bar to keep only some of its buttons.
 */

type Rail = "left" | "right";

let ui: UI | null = null;
let source: () => ToolItem[] = () => [];
/** The button last pressed on a bar of yours (a right bar's window opens beside it). */
let pressed: HTMLElement | null = null;

/** Settings you can put on a bar: a switch each, lit while on. */
export const BAR_TOGGLES: [keyof Settings, string, IconName][] = [
  ["showGrid", "Show grid", "grid"],
  ["showAxes", "Show axes", "axes"],
  ["showOriginPlanes", "Origin planes", "plane"],
  ["showEdges", "Show edges", "display"],
  ["showHiddenEdges", "Show hidden edges", "hiddenEdges"],
  ["ambientOcclusion", "Shadows in corners (ambient occlusion)", "display"],
  ["ortho", "Orthographic view", "ortho"],
  ["animateCamera", "Animated camera", "camera"],
  ["pickOsnap", "Snap to points when picking", "magnet"],
  ["measureSnap", "Snap when measuring", "measure"],
  ["autoSizesModel", "Sizes on the bodies", "dimension"],
  ["showPinned", "Pinned dimensions", "pin"],
  ["autoConstrain", "Automatic constraints", "constraints"],
  ["showConstraints", "Constraints column", "constraints"],
  ["sketchPolar", "Polar tracking", "rotateAxis"],
  ["gridLocked", "Grid locked", "grid"],
  ["numpad", "On-screen numpad", "numpad"],
  ["showHints", "Video guide", "hint"],
  ["clickReplaces", "A click replaces the pick", "pointer"],
  ["repeatOnRight", "Right button repeats the last command", "redo"],
  ["barsUnlocked", "Move the bars (grips)", "move"],
];

/** Where the bars get every tool the app has (App.allTools). */
export function setBarSource(u: UI, tools: () => ToolItem[]): void {
  ui = u;
  source = tools;
}

const firstText = (b: HTMLElement) => (Array.from(b.childNodes).find((n) => n.nodeType === 3 && n.textContent!.trim())?.textContent ?? b.textContent ?? "").trim();

/** Every tool, and besides them the settings, the menus' commands and the right bar's buttons. */
export function barCatalog(): ToolItem[] {
  const toggles: ToolItem[] = BAR_TOGGLES.filter(([k]) => k in settings.value).map(([k, label, icon]) => ({
    id: `set-${String(k)}`,
    label,
    icon,
    active: !!settings.value[k],
    run: () => settings.set(k, !settings.value[k] as never),
  }));
  const menus: ToolItem[] = Array.from(document.querySelectorAll<HTMLElement>("#file-menu button[id], #more-menu button[id]"))
    .filter((b) => !b.hidden && !b.classList.contains("menu-note") && !/^m-(export|exportsk|donate)$/.test(b.id) && firstText(b))
    .map((b) => ({ id: b.id, label: firstText(b), icon: (b.closest("#file-menu") ? "file" : "menu") as IconName, run: () => b.click() }));
  const right: ToolItem[] = Array.from(document.querySelectorAll<HTMLElement>("#right-col > [data-right]"))
    .filter((b) => !b.dataset.right!.startsWith("+"))
    .map((b) => ({
      id: b.dataset.right!,
      label: (b.querySelector(".right-label")?.textContent?.trim() || b.title.replace(/\s*\(.*$/, "")).trim() || b.dataset.right!,
      icon: "display" as IconName,
      run: () => ui?.openRight(b.dataset.right!, pressed ?? b),
    }));
  return [
    ...source(),
    { id: "settings", label: "Settings", icon: "settings", children: toggles },
    { id: "menus", label: "Menus", icon: "menu", children: menus },
    { id: "rightbar", label: "Right bar", icon: "display", children: right },
  ];
}

/** The tool a path stands for (a path no longer there: nothing). */
export function resolve(path: string, byPath = toolPaths(barCatalog())): ToolItem | undefined {
  return byPath.get(path) ?? [...byPath].find(([p]) => p.endsWith(`/${path.split("/").pop()}`))?.[1];
}

/** A button for a tool on a bar (its id in data-<attr>). */
function barButton(path: string, attr: string, id: string, byPath: Map<string, ToolItem>): HTMLElement {
  const it = resolve(path, byPath);
  const b = document.createElement("button");
  b.className = `right-btn own-btn${it?.active ? " on" : ""}${!it || it.disabled ? " dim" : ""}`;
  b.dataset[attr] = id;
  b.dataset.path = path;
  // (Its picture in the video guide: the tool's own.)
  b.dataset.demo = `v-${path.replace(/\//g, "-")}`;
  const name = it ? tr(it.short ?? it.label) : path.split("/").pop()!;
  b.title = it?.disabled && it.why ? `${name}: ${tr(it.why)}` : name;
  // (The right bar's buttons keep their own pictures.)
  const orig = path.startsWith("rightbar/") ? document.querySelector(`#right-col > [data-right="${path.slice(9)}"] svg`) : null;
  b.innerHTML = orig ? orig.outerHTML : it?.glyph ? `<span class="own-glyph">${it.glyph}</span>` : (icons[(it?.icon ?? "tools") as IconName] ?? icons.tools);
  const l = document.createElement("span");
  l.className = "right-label";
  l.textContent = name.replace(" View", "");
  b.append(l);
  b.addEventListener("click", () => activate(path, b));
  return b;
}

function activate(path: string, b: HTMLElement): void {
  const it = resolve(path);
  if (!it) return ui?.toast(tr("That tool is not there now"));
  if (it.disabled) return ui?.toast(it.why ?? `${tr(it.label)}: ${tr("can't be used now")}`);
  if (it.children?.length && !it.run) {
    const r = b.getBoundingClientRect();
    ui?.menu(
      r.right + 4,
      r.top,
      it.children.filter((c) => !c.id.startsWith("---")).map((c) => ({ label: c.label, checked: c.active, disabled: c.disabled, run: () => (c.run?.(), later()) })),
    );
    return;
  }
  pressed = b;
  it.run?.();
  later();
}

let queued = 0;
/** The bars' buttons lit again as things are now (a tool switched on, a setting changed). */
function later(): void {
  if (queued) return;
  queued = requestAnimationFrame(() => {
    queued = 0;
    const byPath = toolPaths(barCatalog());
    document.querySelectorAll<HTMLElement>(".own-btn[data-path]").forEach((b) => {
      const it = resolve(b.dataset.path!, byPath);
      b.classList.toggle("on", !!it?.active);
      b.classList.toggle("dim", !it || !!it.disabled);
    });
  });
}

// ------------------------------------------------------------------ the side bars

const RK = (w: Rail) =>
  ({
    zoom: `${w}RailZoom`,
    labels: `${w}RailLabels`,
    cols: `${w}RailCols`,
    at: `${w}RailAt`,
    extra: `${w}RailExtra`,
    shift: `${w}RailShift`,
    order: `${w}RailOrder`,
    hide: `${w}RailHide`,
  }) as const;

const railEl = (w: Rail) => document.getElementById(w === "left" ? "left-col" : "right-col");

/** The tools you added to a side bar, as its buttons (id "+path"). */
export function railExtras(w: Rail, byPath = toolPaths(barCatalog())): HTMLElement[] {
  return (settings.value[RK(w).extra] as string[]).map((p) => barButton(p, w, `+${p}`, byPath));
}

/** A side bar as set: your added buttons in their place, its size, names, columns, where it stands, its grip. */
export function layoutRail(w: Rail): void {
  const el = railEl(w);
  if (!el) return;
  if (w === "right") {
    el.querySelectorAll(':scope > [data-right^="+"]').forEach((b) => b.remove());
    el.append(...railExtras("right"));
    applyRightBar();
  } else {
    // (The left bar draws its own and these after them: here put in your order.)
    const ids = Array.from(el.querySelectorAll<HTMLElement>(":scope > [data-left]")).map((b) => ({ id: b.dataset.left! }));
    ordered("left", ids).forEach((e, i) => {
      const b = el.querySelector<HTMLElement>(`:scope > [data-left="${CSS.escape(e.id)}"]`);
      if (b) b.style.order = String(i);
    });
  }
  const k = RK(w);
  look(el, settings.value[k.zoom] as number, settings.value[k.labels] as boolean, settings.value[k.cols] as number);
  const at = settings.value[k.at] as number[];
  if (at.length === 2) {
    el.classList.add("bar-float");
    shiftBar(el, 0);
    const r = el.getBoundingClientRect();
    const [x, y] = keepOn(at[0], at[1], r.width, r.height, innerWidth, innerHeight);
    el.style.setProperty("--fx", `${x}px`);
    el.style.setProperty("--fy", `${y}px`);
  } else {
    el.classList.remove("bar-float");
    shiftBar(el, settings.value[k.shift] as number);
  }
  grip(el, (e, g) => dragRail(w, el, e, g));
}

function look(el: HTMLElement, zoom: number, labels: boolean, cols: number): void {
  el.style.setProperty("--bar-zoom", String(zoom || 1));
  el.classList.toggle("bar-zoomed", (zoom || 1) !== 1);
  el.classList.toggle("bar-nolabels", !labels);
  el.classList.toggle("bar-cols-2", cols === 2);
}

/** The grip at a bar's start while the bars are unlocked. */
function grip(el: HTMLElement, move: (e: PointerEvent, g: HTMLElement) => void): void {
  let g = el.querySelector<HTMLElement>(":scope > .bar-grip");
  if (!settings.value.barsUnlocked) return void g?.remove();
  if (g) return;
  g = document.createElement("div");
  g.className = "bar-grip";
  g.dataset.demo = "ui-bars";
  g.title = tr("Drag to move the bar (to an edge, or anywhere)");
  g.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>';
  g.addEventListener("pointerdown", (e) => move(e, g!));
  el.prepend(g);
}

/** Follows the pointer from a grip; at the end, what it was let go at. */
function follow(el: HTMLElement, e: PointerEvent, g: HTMLElement, done: (r: DOMRect) => void): void {
  e.preventDefault();
  e.stopPropagation();
  g.setPointerCapture(e.pointerId);
  const r0 = el.getBoundingClientRect();
  const x0 = e.clientX;
  const y0 = e.clientY;
  el.classList.add("bar-float", "bar-dragging");
  el.style.setProperty("--fx", `${r0.left}px`);
  el.style.setProperty("--fy", `${r0.top}px`);
  const mv = (m: PointerEvent) => {
    const [x, y] = keepOn(r0.left + m.clientX - x0, r0.top + m.clientY - y0, r0.width, r0.height, innerWidth, innerHeight);
    el.style.setProperty("--fx", `${x}px`);
    el.style.setProperty("--fy", `${y}px`);
    const d = dockFor({ left: x, top: y, right: x + r0.width, bottom: y + r0.height }, innerWidth, innerHeight, ["left", "right", "top", "bottom"]);
    el.dataset.near = d === "float" ? "" : d;
  };
  const up = () => {
    g.removeEventListener("pointermove", mv);
    g.removeEventListener("pointerup", up);
    g.removeEventListener("pointercancel", up);
    // (Where it is now - measured before it lets go of the place it was dragged to.)
    const r = el.getBoundingClientRect();
    el.classList.remove("bar-dragging");
    el.dataset.near = "";
    done(r);
  };
  g.addEventListener("pointermove", mv);
  g.addEventListener("pointerup", up);
  g.addEventListener("pointercancel", up);
}

/** The grip of a side bar dragged (while it is loose to arrange). */
export const railMover = (w: Rail) => (e: PointerEvent, g: HTMLElement) => {
  const el = railEl(w);
  if (el) dragRail(w, el, e, g);
};

function dragRail(w: Rail, el: HTMLElement, e: PointerEvent, g: HTMLElement): void {
  const k = RK(w);
  follow(el, e, g, (r) => {
    // Back at its own edge: docked there, as far up or down as it was let go; else it stays where it is.
    if (dockFor(r, innerWidth, innerHeight, [w]) === w) {
      el.classList.remove("bar-float");
      shiftBar(el, 0);
      const home = el.getBoundingClientRect();
      settings.set(k.at, []);
      settings.set(k.shift, Math.round(r.top - home.top));
    } else settings.set(k.at, [Math.round(r.left), Math.round(r.top)]);
    applyBars();
  });
}

// ------------------------------------------------------------------ the top bar

/** The top bar as set: your added tools on it, its size and logo. */
export function layoutTop(): void {
  const bar = document.getElementById("topbar");
  if (!bar) return;
  const byPath = toolPaths(barCatalog());
  const want = settings.value.topBarExtra;
  const have = Array.from(bar.querySelectorAll<HTMLElement>(':scope > [data-top^="+"]'));
  if (have.map((b) => b.dataset.top).join() !== want.map((p) => `+${p}`).join()) {
    have.forEach((b) => b.remove());
    for (const p of want) {
      const b = barButton(p, "top", `+${p}`, byPath);
      b.className = b.className.replace("right-btn", "text-btn top-own");
      // (Before More: a tool of yours is not after the menu that is always last.)
      const more = bar.querySelector<HTMLElement>(':scope > [data-top="more"]');
      bar.insertBefore(b, more);
    }
  }
  bar.style.setProperty("--top-zoom", String(settings.value.topBarZoom || 1));
  bar.classList.toggle("top-zoomed", (settings.value.topBarZoom || 1) !== 1);
  bar.classList.toggle("top-compact", settings.value.topBarCompact);
  applyTopBar();
}

// ------------------------------------------------------------------ bars of your own

const ownEls = new Map<string, HTMLElement>();
const ownSig = new Map<string, string>();

export function newOwnBar(items: string[] = [], name = tr("My bar")): OwnBar {
  const n = settings.value.ownBars.length;
  return { id: `b${Date.now().toString(36)}${n}`, name, items, dock: "float", x: Math.round(innerWidth / 2 - 30 + n * 24), y: Math.round(innerHeight / 3 + n * 24), vertical: true, zoom: 1, labels: true, cols: 1 };
}

export function setOwnBar(id: string, change: Partial<OwnBar> | null): void {
  const list = settings.value.ownBars;
  settings.set(
    "ownBars",
    change === null ? list.filter((b) => b.id !== id) : list.map((b) => (b.id === id ? { ...b, ...change } : b)),
  );
  applyBars();
}

export function addOwnBar(b: OwnBar): void {
  settings.set("ownBars", [...settings.value.ownBars, b]);
  applyBars();
}

/** A copy of a bar: its buttons as they are shown now, to take off the ones you don't want. */
export function duplicateBar(which: string): OwnBar | null {
  let items: string[] = [];
  let name = tr("Copy");
  if (which === "left") {
    const el = railEl("left");
    items = Array.from(el?.querySelectorAll<HTMLElement>(":scope > [data-left]") ?? [])
      .filter((b) => !b.classList.contains("bar-off"))
      .sort((a, b) => Number(a.style.order || 0) - Number(b.style.order || 0))
      .map((b) => b.dataset.path ?? `view/${b.dataset.left}`);
    name = `${tr("Left bar")} 2`;
  } else if (which === "right") {
    const el = railEl("right");
    items = Array.from(el?.querySelectorAll<HTMLElement>(":scope > [data-right]") ?? [])
      .filter((b) => !b.classList.contains("bar-off"))
      .sort((a, b) => Number(a.style.order || 0) - Number(b.style.order || 0))
      .map((b) => b.dataset.path ?? `rightbar/${b.dataset.right}`);
    name = `${tr("Right bar")} 2`;
  } else if (which === "top") {
    items = settings.value.topBarExtra.slice();
    name = `${tr("Top bar")} 2`;
  } else {
    const src = settings.value.ownBars.find((b) => b.id === which);
    if (!src) return null;
    items = src.items.slice();
    name = `${src.name} 2`;
  }
  const b = newOwnBar(items, name);
  addOwnBar(b);
  return b;
}

function renderOwn(): void {
  const bars = settings.value.ownBars;
  for (const [id, el] of ownEls)
    if (!bars.some((b) => b.id === id)) {
      el.remove();
      ownEls.delete(id);
      ownSig.delete(id);
    }
  let byPath: Map<string, ToolItem> | null = null;
  for (const b of bars) {
    let el = ownEls.get(b.id);
    if (!el) {
      el = document.createElement("nav");
      el.className = "own-bar";
      el.dataset.bar = b.id;
      el.setAttribute("aria-label", b.name);
      document.body.append(el);
      ownEls.set(b.id, el);
      const id = b.id;
      const bar = () => settings.value.ownBars.find((x) => x.id === id)!;
      arrangeable(el, {
        attr: "own",
        all: () => bar().items,
        setOrder: (ids) => setOwnBar(id, { items: ids }),
        remove: (p) => (setOwnBar(id, { items: bar().items.filter((x) => x !== p) }), true),
        add: () => pickInto(() => bar().items, (p) => setOwnBar(id, { items: p }), tr("On the bar")),
        apply: () => applyBars(),
        openWindow: () => ui?.editBars(`own:${id}`),
        moveBar: (e, g) => dragOwn(id, el!, e, g),
      });
      el.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        ui?.editBars(`own:${id}`);
      });
    }
    el.hidden = !!b.hidden;
    const sig = JSON.stringify([b.items, b.name]);
    if (ownSig.get(b.id) !== sig) {
      ownSig.set(b.id, sig);
      byPath ??= toolPaths(barCatalog());
      const m = byPath;
      el.querySelectorAll(":scope > [data-own], :scope > .own-empty").forEach((x) => x.remove());
      el.append(...b.items.map((p) => barButton(p, "own", p, m)));
      if (!b.items.length) {
        const add = document.createElement("button");
        add.className = "right-btn own-empty";
        add.dataset.demo = "ui-bars";
        add.title = tr("Add tools and settings");
        add.innerHTML = icons.plus;
        const l = document.createElement("span");
        l.className = "right-label";
        l.textContent = tr("Add");
        add.append(l);
        const id = b.id;
        add.addEventListener("click", () => pickInto(() => settings.value.ownBars.find((x) => x.id === id)?.items ?? [], (p) => setOwnBar(id, { items: p }), tr("On the bar")));
        el.append(add);
      }
    }
    look(el, b.zoom, b.labels, b.cols);
    const vertical = b.dock === "left" || b.dock === "right" ? true : b.dock === "top" || b.dock === "bottom" ? false : b.vertical;
    el.classList.toggle("own-vert", vertical);
    el.dataset.dock = b.dock;
    grip(el, (e, g) => dragOwn(b.id, el!, e, g));
    placeOwn(el, b);
  }
}

function placeOwn(el: HTMLElement, b: OwnBar): void {
  const r = el.getBoundingClientRect();
  const [x, y] = ownPlace(b, r.width, r.height, innerWidth, innerHeight);
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
}

function dragOwn(id: string, el: HTMLElement, e: PointerEvent, g: HTMLElement): void {
  follow(el, e, g, (r) => {
    el.classList.remove("bar-float");
    const dock: Dock = dockFor(r, innerWidth, innerHeight, ["left", "right", "top", "bottom"]);
    setOwnBar(id, { dock, x: Math.round(r.left), y: Math.round(r.top) });
  });
}

// ------------------------------------------------------------------ together

/** Tools and settings to put on a bar: every one there is, by group, with a search box. */
export function pickInto(get: () => string[], set: (paths: string[]) => void, onName: string, after?: () => void): void {
  document.querySelector(".bar-cfg-back.own-pick")?.remove();
  const back = document.createElement("div");
  back.className = "bar-cfg-back own-pick";
  back.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    if (e.target === back) (back.remove(), after?.());
  });
  document.body.append(back);
  toolPicker(back, barCatalog(), get, (p) => (set(p), applyBars()), () => (back.remove(), after?.()), onName);
}

/** Every bar drawn again as now set. */
export function applyBars(): void {
  if (ui) ui.applyBars();
  else applyOwn();
}

/** (What UI.applyBars does past its own.) */
export function applyOwn(): void {
  layoutRail("left");
  layoutRail("right");
  layoutTop();
  renderOwn();
  later();
}

let installed = false;
/** Once: the bars follow the settings, the screen's size and the app's state. */
export function installOwnBars(): void {
  if (installed) return;
  installed = true;
  let last = "";
  settings.onChange((s) => {
    const sig = JSON.stringify([s.ownBars, s.barsUnlocked, s.leftRailExtra, s.rightRailExtra, s.topBarExtra, s.leftRailZoom, s.rightRailZoom, s.topBarZoom, s.topBarCompact, s.leftRailLabels, s.rightRailLabels, s.leftRailCols, s.rightRailCols, s.leftRailAt, s.rightRailAt]);
    if (sig !== last) {
      last = sig;
      applyBars();
    } else later();
  });
  addEventListener("resize", () => applyOwn());
  // (The left bar drawn again - a tool on, a tool off - keeps your buttons and its grip.)
  const left = railEl("left");
  if (left)
    new MutationObserver(() => {
      if (settings.value.barsUnlocked && !left.querySelector(":scope > .bar-grip")) grip(left, (e, g) => dragRail("left", left, e, g));
    }).observe(left, { childList: true });
  document.addEventListener("click", () => later(), true);
  // The top bar arranged on itself too: hold File, Browser... and drag; + puts tools of yours on it.
  const top = document.getElementById("topbar");
  if (top)
    arrangeable(top, {
      attr: "top",
      all: () => ordered("top", topEntries()).map((e) => e.id),
      setOrder: (ids) => settings.set("topBarOrder", ids),
      remove: (id) => {
        if (id.startsWith("+")) return (settings.set("topBarExtra", settings.value.topBarExtra.filter((p) => `+${p}` !== id)), true);
        const e = topEntries().find((x) => x.id === id);
        if (!e || e.fixed) return false;
        settings.set("topBarHide", [...settings.value.topBarHide, id]);
        return true;
      },
      add: () => pickInto(() => settings.value.topBarExtra, (p) => settings.set("topBarExtra", p), tr("On the bar")),
      apply: () => applyBars(),
      openWindow: () => ui?.editBars("top"),
      holdOk: (_b, t) => !t.closest(".menu, #project-name, .tab, .tabs"),
    });
  applyOwn();
}

/** (For the tests.) */
export const __test = { topEntries };
