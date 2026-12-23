import { settings } from "../settings";
import { tr } from "../i18n";
import { icons, type IconName } from "./icons";
import { toolPaths, toolPicker } from "./radial";
import type { ToolItem } from "./ui";

/**
 * The ribbon: the tools at the top, under the top bar, in tabs and groups - each group a few big buttons and the
 * rest in its list (its name, at the group's foot). Chosen in Customize bars › Top bar; with it on, the bar at the
 * bottom is not there while nothing is being done (the ribbon holds the tools): it comes back, under the ribbon,
 * only for the tool at work - its sizes, its options, its tick.
 *
 * All of it is yours to set: its size, names under the icons or not, how many buttons each group shows and which,
 * the tabs - their names, order and groups - and groups of your own with any tools.
 */

export interface RibbonWord {
  key: string;
  label: string;
  icon?: IconName;
  swatch?: string;
  glyph?: string;
  on?: boolean;
  run?: () => void;
  opens?: () => void;
  kids?: RibbonWord[];
  off?: string;
  soon?: boolean;
  beta?: boolean;
  kbd?: string;
  kind?: string;
}

export interface RibbonPanel {
  id: string;
  label: string;
  icon: IconName;
  words: RibbonWord[];
  /** Every one of its tools a button (the pick's own, Finish Sketch). */
  all?: boolean;
  /** How many of its tools are buttons as it comes (else the ribbon's own number for its size). */
  per?: number;
  finish?: boolean;
}

export interface RibbonView {
  sketch: boolean;
  panels: RibbonPanel[];
  /** A tool at work: its name (the ribbon is dimmed - the tool's bar under it says what it needs). */
  busy: string | null;
}

export interface RibbonHost {
  view(): RibbonView;
  /** A tool as a ribbon button (the bottom bar's own word for it). */
  word(it: ToolItem): RibbonWord;
  /** Every tool there is (for your own groups). */
  all(): ToolItem[];
}

export interface RibbonTab {
  name: string;
  panels: string[];
}

/**
 * The model's groups made of tools by their ids, wherever the menus keep them (Create, More, the view's, the project's):
 * so a tab can be one kind of work - a sketch, a solid, a sheet, an assembly, what is made of it.
 */
export const BANDS: { id: string; label: string; icon: IconName; tools: string[] }[] = [
  { id: "p-file", label: "File", icon: "file", tools: ["save", "saveAs", "printShare", "versionsM", "configsM", "renameBodies", "scripts"] },
  { id: "p-insert", label: "Insert", icon: "insert", tools: ["file", "project", "image", "refImage", "browser"] },
  { id: "p-edit", label: "Edit", icon: "undo", tools: ["undo", "redo", "search", "shortcuts", "fit"] },
  { id: "sk-ref", label: "Reference", icon: "image", tools: ["image", "refImage", "file", "project", "measure"] },
  { id: "s-create", label: "Create", icon: "extrude", tools: ["extrude", "revolve", "sweep", "loft", "pipe", "hole", "threadC", "primitives", "pressPull"] },
  { id: "s-case", label: "Enclosure", icon: "lip", tools: ["lip", "boss", "snap", "rib"] },
  { id: "su-surf", label: "Surface", icon: "fill", tools: ["surfaces", "fix", "thick", "offsetFace", "offsetEdge", "replace", "splitFace", "wrap"] },
  { id: "sm-sheet", label: "Sheet Metal", icon: "sheet", tools: ["flangeC", "hemC", "pathFlange", "flatC", "refoldC", "recognizeSheet", "thick", "shellC", "splitBodyC", "pressPull"] },
  { id: "sm-form", label: "Forming & Hardware", icon: "slot", tools: ["bead", "perforate", "pressIn", "rest", "bendBody"] },
  { id: "sm-frame", label: "Frame", icon: "pipe", tools: ["frame", "cutList", "copeTemplate", "pipe", "sweep"] },
  { id: "sm-mold", label: "Mould", icon: "split", tools: ["mold", "mouldCheck", "draft", "split", "offsetFace"] },
  { id: "as-joints", label: "Joints", icon: "assembly", tools: ["bimAssemblies", "move", "rotate", "mirror", "pattern", "interference", "alignBody", "cloneBody"] },
  { id: "as-parts", label: "Parts", icon: "hole", tools: ["stdPart", "bolt", "fits", "slotProfile", "airCylinder"] },
  { id: "as-drive", label: "Mechanical", icon: "patternCircular", tools: ["gear", "sprocket", "pulley", "spring", "fitting", "knurl", "hinge"] },
  { id: "an-measure", label: "Measure", icon: "measure", tools: ["measure", "section", "sectionBox", "autoSizes", "isolate"] },
  { id: "an-inspect", label: "Inspect", icon: "massProps", tools: ["massProps", "interference", "stackup"] },
  { id: "an-tools", label: "Utilities", icon: "calculator", tools: ["calculator", "variables", "varList", "selFilter", "scripts"] },
  { id: "dr-docs", label: "Documents", icon: "drawing", tools: ["bimDrawings", "drawings", "draft2d", "bimSheet", "section"] },
  { id: "dr-look", label: "Look", icon: "eye", tools: ["bimMaterials", "renderM", "texture", "isolate"] },
  { id: "pr-print", label: "3D Printing", icon: "rotateAxis", tools: ["printOrient", "faceToBed", "printBeds", "printSplit", "supports", "supportMarks", "infill", "texture", "printCheck"] },
  { id: "pr-cut", label: "Cutting & Milling", icon: "sheet", tools: ["cutLayout", "mill", "boxJoint", "livingHinge"] },
  { id: "pr-wood", label: "Wood & CNC", icon: "ffBox", tools: ["cabinet", "logFrame", "routerEdge", "panelize", "slices", "rotaryLaser", "lathe"] },
  { id: "pr-out", label: "Output", icon: "share", tools: ["printShare", "share", "saveAs"] },
];
/** The model's tabs as they come: one kind of work each. */
export const DEFAULT_TABS: RibbonTab[] = [
  { name: "Project", panels: ["p-file", "p-insert", "p-edit", "view", "pick"] },
  { name: "Sketch", panels: ["sketch", "construct", "sk-ref", "pick"] },
  { name: "Solid", panels: ["sketch", "s-create", "modify", "s-case", "combine", "transform", "construct", "pick"] },
  { name: "Surface", panels: ["freeform", "su-surf", "pick"] },
  { name: "Sheet Metal", panels: ["sm-sheet", "sm-form", "sm-frame", "sm-mold", "pick"] },
  { name: "Assembly", panels: ["as-joints", "as-parts", "as-drive", "pick"] },
  { name: "Analysis", panels: ["an-measure", "an-inspect", "an-tools", "pick"] },
  { name: "Drawing", panels: ["dr-docs", "dr-look", "pick"] },
  { name: "Production", panels: ["pr-print", "pr-cut", "pr-wood", "pr-out", "pick"] },
];
/** Which way the tabs came: saved tabs from before the kinds of work are set aside once (they were the old three). */
export const TABS_KIND = 2;
/** A sketch's groups as they come (its own tab while sketching). */
export const SKETCH_PANELS = [
  "sk-where",
  "sk-draw",
  "sk-modify",
  "sk-transform",
  "sk-osnap",
  "sk-skview",
  "sk-more",
  "sk-finish",
];
/** The model's groups by id, with their names (for the window, where the tools themselves may not be at hand). */
export const MODEL_PANELS: Record<string, string> = {
  sketch: "Sketch",
  create: "Create",
  combine: "Combine",
  modify: "Modify",
  construct: "Construct",
  transform: "Transform",
  freeform: "Freeform",
  view: "View",
  pick: "Picked",
  ...Object.fromEntries(BANDS.map((b) => [b.id, b.label])),
};
const SKETCH_NAMES: Record<string, string> = {
  "sk-where": "Where to draw",
  "sk-draw": "Draw",
  "sk-modify": "Modify",
  "sk-transform": "Transform",
  "sk-osnap": "OSNAP",
  "sk-skview": "View",
  "sk-more": "More",
  "sk-finish": "Finish",
};
const PER_SIZE = [0, 4, 3, 2];

export function ribbonTabs(): RibbonTab[] {
  const t = settings.value.ribbonTabs as RibbonTab[];
  return t.length ? t : DEFAULT_TABS;
}
function sketchPanels(): string[] {
  const s = settings.value.ribbonSketch as string[];
  return s.length ? s : SKETCH_PANELS;
}

const h = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  text?: string,
) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

let shown: Ribbon | null = null;

/** More's items brought out onto the top bar while the ribbon is on (by their ids in More). */
const MORE_OUT: [string, string][] = [
  ["m-settings", "App settings"],
  ["m-bars", "Customize bars…"],
  ["m-workspaces", "Workspaces…"],
  ["m-present", "Present"],
  ["m-voice", "Voice commands"],
  ["m-fullscreen", "Fullscreen"],
  ["m-update", "Update"],
  ["m-offline", "Offline mode"],
  ["m-hints", "Video guide"],
  ["m-tutorial", "Tutorial"],
  ["m-courses", "Lessons"],
  ["m-help", "Help"],
  ["m-feedback", "Feedback"],
  ["m-about", "About"],
];

export class Ribbon {
  readonly root = h("div", "");
  private readonly tabs = h("div", "rb-tabs");
  private readonly body = h("div", "rb-body");
  /** The top bar itself, inside the ribbon while it is on (File, the projects' tabs, Browser, History, More): one whole. */
  private readonly head = h("div", "rb-head");
  private topHome: { parent: Node; next: Node | null } | null = null;
  /** What More holds, as buttons of their own on the top bar while the ribbon is on (it has the room). */
  private readonly extra = h("div", "rb-extra");
  private menu: HTMLElement | null = null;
  private sig = "";
  private tab = 0;
  /** Folded: only the tabs - a tab opens its groups over the view, for one tool. */
  private peek = false;
  private last: RibbonView | null = null;
  /** Arranging the tools on the ribbon itself: drag a button along its group (or into Favourites), × takes it off. */
  private arranging = false;

  constructor(private readonly host: RibbonHost) {
    shown = this;
    this.root.id = "ribbon";
    this.root.hidden = true;
    this.root.append(this.head, this.tabs, this.body);
    document.body.append(this.root);
    for (const type of ["dblclick", "wheel"] as const) this.root.addEventListener(type, (e) => e.stopPropagation());
    this.root.addEventListener("contextmenu", (e) => {
      // (The top bar's own part of it: its own window, Customize bars.)
      if (this.head.contains(e.target as Node)) return;
      e.preventDefault();
      e.stopPropagation();
      this.areaMenu(e.clientX, e.clientY);
    });
    // (A mouse's wheel slides the groups along when they run past the edge.)
    this.body.addEventListener(
      "wheel",
      (e) => {
        if (this.body.scrollWidth <= this.body.clientWidth + 1) return;
        e.preventDefault();
        this.body.scrollLeft +=
          Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      },
      { passive: false },
    );
    document.addEventListener(
      "pointerdown",
      (e) => {
        const t = e.target as Node;
        if (this.menu && !this.menu.contains(t)) this.closeMenu();
        if (this.peek && !this.root.contains(t))
          ((this.peek = false), this.redraw());
      },
      true,
    );
    document.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Escape" && this.menu)
          (this.closeMenu(), e.stopPropagation());
      },
      true,
    );
    const top = document.getElementById("topbar");
    if (top) new ResizeObserver(() => this.place()).observe(top);
    addEventListener("resize", () => this.place());
    // (The window wider or narrower: laid out again, so the groups show as many tools as there is room for.)
    let lastW = innerWidth;
    let again = 0;
    addEventListener("resize", () => {
      if (Math.abs(innerWidth - lastW) < 40) return;
      lastW = innerWidth;
      clearTimeout(again);
      again = window.setTimeout(() => this.redraw(), 150);
    });
    new ResizeObserver(() => this.place()).observe(this.root);
    if ((Number(settings.value.ribbonTabsKind) || 0) < TABS_KIND) {
      settings.set("ribbonTabs", []);
      settings.set("ribbonTabsKind", TABS_KIND);
      try {
        localStorage.setItem("sg.ribbonTab", "2");
      } catch {
        // (Only where you were.)
      }
    }
    try {
      this.tab = Number(localStorage.getItem("sg.ribbonTab")) || 0;
    } catch {
      // (Only where you were.)
    }
  }

  get on(): boolean {
    return !!settings.value.ribbon;
  }

  /** Drawn again from what there is now (only when something in it changed). */
  draw(): void {
    const on = this.on;
    document.body.classList.toggle("ribbon-ui", on);
    this.dock(on);
    if (!on) {
      if (!this.root.hidden) {
        this.root.hidden = true;
        this.closeMenu();
        document.body.style.removeProperty("--rib-h");
        document.body.style.removeProperty("--rib-hb");
        this.sig = "";
      }
      return;
    }
    const v = (this.last = this.host.view());
    const s = settings.value;
    const sig = JSON.stringify([
      v.sketch,
      v.busy,
      this.tab,
      this.peek,
      s.ribbonSize,
      s.ribbonLabels,
      s.ribbonPer,
      s.ribbonFold,
      s.ribbonTabs,
      s.ribbonSketch,
      s.ribbonPins,
      s.ribbonCustom,
      s.ribbonFavs,
      s.ribbonFavsEvery,
      s.ribbonCaps,
      s.ribbonHoverTabs,
      v.panels.map((p) => [
        p.id,
        p.label,
        p.words.map((w) => [
          w.key,
          w.label,
          w.on ? 1 : 0,
          w.off ? 1 : 0,
          w.kids?.length ?? 0,
          w.kids?.some((k) => k.on) ? 1 : 0,
        ]),
      ]),
    ]);
    this.root.hidden = false;
    if (sig === this.sig) return;
    this.sig = sig;
    this.render(v);
  }

  private redraw(): void {
    this.sig = "";
    this.draw();
  }

  /** The tabs there are now: a sketch's one, or the model's as you set them (with your own groups). */
  private tabsNow(v: RibbonView): { name: string; panels: RibbonPanel[] }[] {
    const tabs = this.tabsBare(v);
    // Favourites (tools pinned from any list) first: on every tab, or on the first only.
    const fav = this.favPanel(v);
    if (fav && tabs.length) {
      const every = v.sketch || settings.value.ribbonFavsEvery !== false;
      return tabs.map((t, i) => (every || i === 0 ? { ...t, panels: [fav, ...t.panels] } : t));
    }
    if (fav) return [{ name: "Favourites", panels: [fav] }];
    return tabs;
  }

  /** Every tool there is by its place in the menus. */
  private byPath(): Map<string, ToolItem> {
    return toolPaths(this.host.all());
  }

  /** What a ribbon word is kept as among the favourites: its tool's path, or its key when it is not among every tool (the pick's own, a sketch's). */
  private favOf(key: string): string {
    const id = key.replace(/^rb-/, "");
    for (const [p, it] of this.byPath()) if (it.id === id) return p;
    return `key:${key}`;
  }

  private favs(): string[] {
    return (settings.value.ribbonFavs as string[]) ?? [];
  }

  /** The Favourites group: the pinned tools that can be reached now (a model tool's not while sketching). */
  private favPanel(v: RibbonView): RibbonPanel | null {
    const favs = this.favs();
    if (!favs.length) return null;
    const byPath = this.byPath();
    const find = (k: string, ws: RibbonWord[]): RibbonWord | undefined => {
      for (const w of ws) {
        if (w.key === k) return w;
        const f = w.kids && find(k, w.kids);
        if (f) return f;
      }
      return undefined;
    };
    const words = favs
      .map((p) => {
        if (p.startsWith("key:")) {
          const k = p.slice(4);
          for (const pn of v.panels) {
            const f = find(k, pn.words);
            if (f) return f;
          }
          return undefined;
        }
        if (v.sketch) return undefined;
        const it = byPath.get(p);
        return it ? this.host.word(it) : undefined;
      })
      .filter((w): w is RibbonWord => !!w);
    return words.length ? { id: "favs", label: "Favourites", icon: "pin", all: true, words } : null;
  }

  private tabsBare(v: RibbonView): { name: string; panels: RibbonPanel[] }[] {
    const by = new Map(v.panels.map((p) => [p.id, p]));
    const own = this.ownPanels();
    for (const p of own) by.set(p.id, p);
    if (v.sketch)
      return [
        {
          name: "Sketch",
          panels: [
            ...sketchPanels(),
            ...own
              .filter((p) =>
                (settings.value.ribbonSketch as string[]).includes(p.id),
              )
              .map((p) => p.id),
          ]
            .map((id) => by.get(id))
            .filter((p): p is RibbonPanel => !!p && p.words.length > 0),
        },
      ];
    return ribbonTabs()
      .map((t) => ({
        name: t.name,
        panels: t.panels
          .map((id) => by.get(id))
          .filter((p): p is RibbonPanel => !!p && p.words.length > 0),
      }))
      .filter((t) => t.panels.length);
  }

  /** Your own groups, their tools found among every tool there is. */
  private ownPanels(): RibbonPanel[] {
    const own = settings.value.ribbonCustom as {
      id: string;
      name: string;
      paths: string[];
    }[];
    if (!own.length) return [];
    const byPath = toolPaths(this.host.all());
    return own.map((c) => ({
      id: c.id,
      label: c.name,
      icon: "tools" as IconName,
      all: true,
      words: c.paths
        .map((p) => byPath.get(p))
        .filter((it): it is ToolItem => !!it && !it.disabled)
        .map((it) => this.host.word(it)),
    }));
  }

  private render(v: RibbonView): void {
    const s = settings.value;
    this.closeMenu();
    const size = Math.max(1, Math.min(3, Number(s.ribbonSize) || 2));
    this.root.className = `rb-s${size}${s.ribbonLabels ? " rb-names" : ""}${s.ribbonFold && !this.peek ? " rb-fold" : ""}${this.peek ? " rb-peek" : ""}${v.sketch ? " rb-sketch" : ""}${s.ribbonCaps === false ? " rb-nocaps" : ""}${this.arranging ? " rb-arranging" : ""}`;
    const tabs = this.tabsNow(v);
    if (this.tab >= tabs.length) this.tab = 0;
    this.tabs.replaceChildren();
    tabs.forEach((t, i) => {
      const b = h("button", `rb-tab${i === this.tab ? " on" : ""}`, tr(t.name));
      b.type = "button";
      b.addEventListener("click", () => {
        if (s.ribbonFold) this.peek = !(this.peek && this.tab === i);
        this.tab = i;
        try {
          localStorage.setItem("sg.ribbonTab", String(i));
        } catch {
          // (Only where you were.)
        }
        this.redraw();
      });
      // (With a mouse, and if set so: pointing at a tab a moment opens it.)
      let hover = 0;
      b.addEventListener("pointerenter", (e) => {
        if (e.pointerType !== "mouse" || !s.ribbonHoverTabs || i === this.tab || s.ribbonFold) return;
        hover = window.setTimeout(() => ((this.tab = i), this.redraw()), 260);
      });
      b.addEventListener("pointerleave", () => clearTimeout(hover));
      this.tabs.append(b);
    });
    if (v.busy)
      this.tabs.append(
        h(
          "span",
          "rb-busy-name",
          `${tr(v.busy)} - ${tr("finish it or cancel it below to pick another tool")}`,
        ),
      );
    this.tabs.append(h("span", "rb-fill"));
    const fold = h("button", "rb-tab-btn");
    fold.type = "button";
    fold.innerHTML = s.ribbonFold ? "▾" : "▴";
    fold.title = tr(
      s.ribbonFold
        ? "Show the ribbon's groups"
        : "Only the tabs (a tab opens its groups)",
    );
    fold.addEventListener(
      "click",
      () => (
        (this.peek = false),
        settings.set("ribbonFold", !s.ribbonFold),
        this.redraw()
      ),
    );
    const cfg = h("button", "rb-tab-btn");
    cfg.type = "button";
    cfg.innerHTML = icons.settings ?? "⚙";
    cfg.title = tr("The ribbon: size, tabs, groups, tools");
    cfg.dataset.demo = "ui-ribbon";
    cfg.addEventListener("click", () => ribbonConfig());
    const arr = h("button", `rb-tab-btn rb-arr-btn${this.arranging ? " on" : ""}`, this.arranging ? "✓" : "✎");
    arr.type = "button";
    arr.title = tr(this.arranging ? "Done arranging" : "Arrange the tools…");
    arr.dataset.demo = "ui-ribbon-arrange";
    arr.addEventListener("click", () => this.setArranging(!this.arranging));
    this.tabs.append(arr, fold, cfg);
    this.body.replaceChildren();
    this.body.classList.toggle("rb-busy", !!v.busy);
    this.body.title = v.busy
      ? tr("Finish or cancel the tool at work first")
      : "";
    const tab = tabs[this.tab];
    const per = Math.max(
      1,
      Math.min(12, Number(s.ribbonPer) || PER_SIZE[size]),
    );
    const pins = s.ribbonPins as Record<string, string[]>;
    /** Groups that may show more of their tools when the tab has room to spare (not those pinned by hand). */
    const growing: { p: RibbonPanel; row: HTMLElement; n: number }[] = [];
    for (const p of tab?.panels ?? []) {
      const box = h("div", `rb-panel${p.finish ? " rb-finish" : ""}`);
      box.dataset.panel = p.id;
      const row = h("div", "rb-tools");
      const want =
        p.all || p.finish
          ? p.words
          : pins[p.id]
            ? pins[p.id]
                .map((k) => p.words.find((w) => w.key === k))
                .filter((w): w is RibbonWord => !!w)
            : p.words.slice(0, Math.max(per, p.per ?? 0));
      this.shownKeys.set(p.id, want.map((w) => w.key));
      for (const w of want) row.append(this.button(w, p));
      if (!this.arranging && !p.all && !p.finish && !pins[p.id] && want.length < p.words.length) growing.push({ p, row, n: want.length });
      const cap = h("button", "rb-cap");
      cap.type = "button";
      cap.append(h("span", "", tr(p.label)));
      const rest =
        p.words.length > want.length || p.words.some((w) => w.kids?.length);
      if (rest) cap.append(h("span", "rb-caret", "▾"));
      cap.title = tr("Every tool of the group");
      cap.addEventListener("click", () =>
        rest ? this.openMenu(cap, p.words, p.label, p) : undefined,
      );
      box.append(row, cap);
      this.body.append(box);
    }
    this.grow(growing);
    this.place();
  }

  /**
   * A tab with room to spare (few groups on a wide screen): its groups show more of their tools, one more each in turn,
   * as long as the ribbon has room for them - no empty half of the ribbon while tools wait in the lists.
   */
  private grow(growing: { p: RibbonPanel; row: HTMLElement; n: number }[]): void {
    const body = this.body;
    if (!growing.length || !body.isConnected || !body.clientWidth) return;
    const fits = () => body.scrollWidth <= body.clientWidth + 1;
    if (!fits()) return;
    for (let more = true; more; ) {
      more = false;
      for (const g of growing) {
        if (g.n >= g.p.words.length) continue;
        const b = this.button(g.p.words[g.n], g.p);
        g.row.append(b);
        if (!fits()) {
          b.remove();
          g.n = g.p.words.length;
          continue;
        }
        g.n++;
        more = true;
        this.shownKeys.set(g.p.id, g.p.words.slice(0, g.n).map((w) => w.key));
      }
    }
  }

  /** A tool as a button: its icon (and name under it); one with kinds opens them. */
  /** What each group shows as buttons now (to pin one more, or take one off). */
  private readonly shownKeys = new Map<string, string[]>();

  private button(w: RibbonWord, p?: RibbonPanel): HTMLElement {
    const b = h(
      "button",
      `rb-btn${w.on ? " on" : ""}${w.off || w.soon ? " off" : ""}`,
    );
    b.type = "button";
    const ic = h("span", "rb-icon");
    if (w.swatch) ic.style.background = w.swatch;
    else if (w.glyph) ic.textContent = w.glyph;
    else ic.innerHTML = (w.icon && icons[w.icon]) || icons.more || "";
    b.append(ic, h("span", "rb-name", tr(w.label)));
    if (w.kids?.length) b.append(h("span", "rb-caret", "▾"));
    b.title = [
      tr(w.label),
      w.kbd ? `(${w.kbd})` : "",
      w.off ? `- ${tr(w.off)}` : "",
      w.soon ? `- ${tr("soon")}` : "",
    ]
      .filter(Boolean)
      .join(" ");
    b.dataset.key = w.key;
    // Right-click (a long press on a touch screen): pin it, take it off, move it.
    b.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.pinMenu(b, w, p);
    });
    if (this.arranging && p && !p.finish && (p.id === "favs" || !p.all)) this.arrangeButton(b, w, p);
    b.addEventListener("click", (e) => {
      if (this.arranging) return void e.preventDefault();
      if (w.soon) return;
      if (w.kids?.length && !(w.run && !w.kids.some((k) => k.on)))
        return this.openMenu(
          b,
          w.run ? [{ ...w, kids: undefined }, ...w.kids] : w.kids,
          w.label,
          p,
        );
      if (w.off) return;
      this.act(w);
    });
    return b;
  }

  /** Arranging on or off (Esc or a tap off the ribbon ends it too). */
  setArranging(on: boolean): void {
    if (this.arranging === on) return;
    this.arranging = on;
    if (on) {
      const off = (e: Event) => {
        if (e instanceof KeyboardEvent ? e.key !== "Escape" : this.root.contains(e.target as Node) || (e.target as Element).closest?.(".rb-menu, .dialog")) return;
        document.removeEventListener("pointerdown", off, true);
        document.removeEventListener("keydown", off, true);
        this.setArranging(false);
      };
      setTimeout(() => {
        document.addEventListener("pointerdown", off, true);
        document.addEventListener("keydown", off, true);
      }, 0);
    }
    this.redraw();
  }
  isArranging(): boolean {
    return this.arranging;
  }

  /** Right-click on the ribbon (not on a tool): arrange the tools here, or the ribbon's settings. */
  private areaMenu(x: number, y: number): void {
    document.querySelector(".rb-pinmenu")?.remove();
    const m = h("div", "rb-menu rb-pinmenu");
    const item = (label: string, run: () => void) => {
      const r = h("button", "rb-row");
      r.type = "button";
      r.append(h("span", "rb-row-name", tr(label)));
      r.addEventListener("click", () => (m.remove(), run()));
      m.append(r);
    };
    item(this.arranging ? "Done arranging" : "Arrange the tools…", () => this.setArranging(!this.arranging));
    item("Ribbon settings…", () => ribbonConfig());
    m.addEventListener("pointerdown", (e) => e.stopPropagation());
    document.body.append(m);
    m.style.left = `${Math.max(6, Math.min(innerWidth - m.offsetWidth - 6, x))}px`;
    m.style.top = `${Math.max(6, Math.min(innerHeight - m.offsetHeight - 6, y))}px`;
    const away = (e: PointerEvent) => {
      if (m.contains(e.target as Node)) return;
      m.remove();
      document.removeEventListener("pointerdown", away, true);
    };
    setTimeout(() => document.addEventListener("pointerdown", away, true), 0);
  }

  /** A group's buttons as kept: Favourites' paths, or the group's pinned keys. */
  private setKeys(p: RibbonPanel, keys: string[]): void {
    if (p.id === "favs") settings.set("ribbonFavs", keys.map((k) => this.favOf(k)));
    else settings.set("ribbonPins", { ...(settings.value.ribbonPins as Record<string, string[]>), [p.id]: keys });
    this.redraw();
  }

  /** While arranging: × on the button, and dragged along its group (or dropped on Favourites). */
  private arrangeButton(b: HTMLElement, w: RibbonWord, p: RibbonPanel): void {
    b.classList.add("rb-arr");
    const keysOf = (row: Element) => Array.from(row.querySelectorAll<HTMLElement>(":scope > [data-key]")).map((x) => x.dataset.key!).filter(Boolean);
    const x = h("span", "rb-arr-x", "×");
    x.title = tr("Take off here");
    x.addEventListener("pointerdown", (e) => e.stopPropagation());
    x.addEventListener("click", (e) => {
      e.stopPropagation();
      const row = b.parentElement;
      if (!row) return;
      if (p.id === "favs") return this.toggleFav(w.key);
      this.setKeys(p, keysOf(row).filter((k) => k !== w.key));
    });
    b.append(x);
    b.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      const row = b.parentElement;
      if (!row) return;
      e.preventDefault();
      const x0 = e.clientX;
      const y0 = e.clientY;
      let moving = false;
      const move = (ev: PointerEvent) => {
        if (!moving && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
        moving = true;
        b.classList.add("rb-dragging");
        b.style.translate = `${ev.clientX - x0}px ${ev.clientY - y0}px`;
      };
      const up = (ev: PointerEvent) => {
        window.removeEventListener("pointermove", move, true);
        window.removeEventListener("pointerup", up, true);
        b.style.translate = "";
        b.classList.remove("rb-dragging");
        if (!moving) return;
        const under = document.elementsFromPoint(ev.clientX, ev.clientY).find((n) => n !== b && !b.contains(n) && (n as HTMLElement).closest?.(".rb-panel"));
        const panel = (under as HTMLElement | undefined)?.closest<HTMLElement>(".rb-panel");
        if (!panel) return;
        if (panel.dataset.panel === "favs" && p.id !== "favs") {
          if (!this.favs().includes(this.favOf(w.key))) this.toggleFav(w.key);
          return;
        }
        if (panel.dataset.panel !== p.id) return; // (A tool stays in its own group, or goes to Favourites.)
        const others = Array.from(row.querySelectorAll<HTMLElement>(":scope > [data-key]")).filter((o) => o !== b);
        let at = others.length;
        for (let i = 0; i < others.length; i++) {
          const r = others[i].getBoundingClientRect();
          if (ev.clientX < r.left + r.width / 2) {
            at = i;
            break;
          }
        }
        const keys = others.map((o) => o.dataset.key!);
        keys.splice(at, 0, w.key);
        this.setKeys(p, keys);
      };
      window.addEventListener("pointermove", move, true);
      window.addEventListener("pointerup", up, true);
    });
  }

  private act(w: RibbonWord): void {
    this.closeMenu();
    if (this.peek) ((this.peek = false), this.redraw());
    w.opens?.();
    w.run?.();
  }

  private toggleFav(key: string): void {
    const f = this.favOf(key);
    const favs = this.favs();
    settings.set("ribbonFavs", favs.includes(f) ? favs.filter((x) => x !== f) : [...favs, f]);
    this.sig = "";
    this.draw();
  }

  /** A tool's own small menu: Favourites, a button of its group or only in its list, moved left or right. */
  private pinMenu(anchor: HTMLElement, w: RibbonWord, p?: RibbonPanel): void {
    document.querySelector(".rb-pinmenu")?.remove();
    const m = h("div", "rb-menu rb-pinmenu");
    m.append(h("div", "rb-menu-cap", tr(w.label)));
    const item = (label: string, run: () => void, off = false) => {
      const r = h("button", `rb-row${off ? " off" : ""}`);
      r.type = "button";
      r.append(h("span", "rb-row-name", tr(label)));
      r.addEventListener("click", () => {
        if (off) return;
        m.remove();
        run();
      });
      m.append(r);
    };
    const f = this.favOf(w.key);
    const favs = this.favs();
    const isFav = favs.includes(f);
    item(isFav ? "Take it off the Favourites" : "Pin it to the Favourites (on every tab)", () => this.toggleFav(w.key));
    const pins = { ...(settings.value.ribbonPins as Record<string, string[]>) };
    const setList = (list: string[]) => {
      if (p?.id === "favs") settings.set("ribbonFavs", list);
      else if (p) settings.set("ribbonPins", { ...pins, [p.id]: list });
      this.redraw();
    };
    if (p && p.id !== "favs" && !p.all && !p.finish) {
      const base = pins[p.id] ?? this.shownKeys.get(p.id) ?? [];
      const on = base.includes(w.key);
      item(on ? "Only in the group's list (not a button)" : `A button in ${tr(p.label)}`, () => setList(on ? base.filter((k) => k !== w.key) : [...base, w.key]));
    }
    // Moved along: among the Favourites, or among its group's buttons.
    const list = p?.id === "favs" ? favs : p && !p.all ? (pins[p.id] ?? this.shownKeys.get(p.id) ?? []) : [];
    const me = p?.id === "favs" ? f : w.key;
    const at = list.indexOf(me);
    if (at >= 0 && list.length > 1) {
      const swap = (d: number) => {
        const next = [...list];
        [next[at], next[at + d]] = [next[at + d], next[at]];
        setList(next);
      };
      item("Move left", () => swap(-1), at === 0);
      item("Move right", () => swap(1), at === list.length - 1);
    }
    item(this.arranging ? "Done arranging" : "Arrange the tools…", () => this.setArranging(!this.arranging));
    item("Ribbon settings…", () => ribbonConfig());
    m.addEventListener("pointerdown", (e) => e.stopPropagation());
    document.body.append(m);
    const r = anchor.getBoundingClientRect();
    m.style.left = `${Math.max(6, Math.min(innerWidth - m.offsetWidth - 6, r.left))}px`;
    m.style.top = `${Math.min(innerHeight - m.offsetHeight - 6, r.bottom + 4)}px`;
    const away = (e: PointerEvent) => {
      if (m.contains(e.target as Node)) return;
      m.remove();
      document.removeEventListener("pointerdown", away, true);
    };
    setTimeout(() => document.addEventListener("pointerdown", away, true), 0);
  }

  private closeMenu(): void {
    this.menu?.remove();
    this.menu = null;
    this.root.querySelector(".rb-open")?.classList.remove("rb-open");
  }

  /** A group's list (or a tool's kinds): every one, a tool's kinds under it. */
  private openMenu(
    from: HTMLElement,
    words: RibbonWord[],
    title: string,
    panel?: RibbonPanel,
  ): void {
    const again = this.menu && from.classList.contains("rb-open");
    this.closeMenu();
    if (again) return;
    from.classList.add("rb-open");
    const m = h("div", "rb-menu");
    m.append(h("div", "rb-menu-cap", tr(title)));
    const rows = (ws: RibbonWord[], depth: number) => {
      for (const w of ws) {
        const r = h(
          "button",
          `rb-row${w.on ? " on" : ""}${w.off || w.soon ? " off" : ""}`,
        );
        r.type = "button";
        r.style.paddingLeft = `${10 + depth * 18}px`;
        const ic = h("span", "rb-icon");
        if (w.swatch) ic.style.background = w.swatch;
        else if (w.glyph) ic.textContent = w.glyph;
        else ic.innerHTML = (w.icon && icons[w.icon]) || "";
        r.append(ic, h("span", "rb-row-name", tr(w.label)));
        if (w.kbd) r.append(h("span", "rb-kbd", w.kbd));
        if (w.off) r.title = tr(w.off);
        const kids = w.kids?.length ? w.kids : null;
        if (kids && !w.run) {
          r.classList.add("rb-head");
          m.append(r);
          rows(kids, depth + 1);
          continue;
        }
        r.addEventListener("click", () => {
          if (w.off || w.soon) return;
          this.act(w);
        });
        // A pin on each: tap it to put the tool among the Favourites on the ribbon (again: take it off); right-click for more.
        const fav = this.favs().includes(this.favOf(w.key));
        const pin = h("span", `rb-pin${fav ? " on" : ""}`);
        pin.innerHTML = icons.pin ?? "📌";
        pin.title = tr(fav ? "Take it off the Favourites" : "Pin it to the ribbon (Favourites)");
        pin.addEventListener("click", (e) => {
          e.stopPropagation();
          this.toggleFav(w.key);
          pin.classList.toggle("on", this.favs().includes(this.favOf(w.key)));
        });
        r.append(pin);
        r.addEventListener("contextmenu", (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.pinMenu(r, w, panel);
        });
        m.append(r);
        if (kids) rows(kids, depth + 1);
      }
    };
    rows(words, 0);
    m.addEventListener("pointerdown", (e) => e.stopPropagation());
    document.body.append(m);
    this.menu = m;
    const r = from.getBoundingClientRect();
    const w = m.offsetWidth;
    m.style.left = `${Math.max(6, Math.min(innerWidth - w - 6, r.left))}px`;
    m.style.top = `${r.bottom + 4}px`;
    m.style.maxHeight = `${Math.max(160, innerHeight - r.bottom - 16)}px`;
  }

  /** Under the top bar; what is below it (the view cube, the browser, the bars at the sides) moves down by its height. */
  /** The top bar moved into the ribbon (its first row) while it is on, and back to its place when it is off. */
  private dock(on: boolean): void {
    const bar = document.getElementById("topbar");
    if (!bar) return;
    if (on && bar.parentNode !== this.head) {
      this.topHome = { parent: bar.parentNode!, next: bar.nextSibling };
      this.head.append(bar);
      // (The camera's gap on an Android phone is worked out again for the bar where it is now.)
      dispatchEvent(new Event("resize"));
      this.dockExtra(bar);
    } else if (!on && bar.parentNode === this.head && this.topHome) {
      this.extra.remove();
      this.syncMore(false);
      bar.querySelector<HTMLElement>("#more-btn")?.closest<HTMLElement>(".menu-wrap")?.removeAttribute("hidden");
      this.topHome.parent.insertBefore(bar, this.topHome.next);
      this.topHome = null;
      dispatchEvent(new Event("resize"));
    }
  }

  /** More's own things laid out on the top bar, before More (which keeps them all, and the rest). */
  private dockExtra(bar: HTMLElement): void {
    const wrap = bar.querySelector<HTMLElement>("#more-btn")?.closest<HTMLElement>(".menu-wrap");
    if (!wrap) return;
    if (!this.extra.childElementCount) {
      for (const [id, label] of MORE_OUT) {
        const b = h("button", "text-btn rb-x", tr(label));
        b.type = "button";
        b.dataset.of = id;
        const src = document.getElementById(id);
        const soon = src?.querySelector(".menu-soon")?.textContent?.trim();
        b.title = src?.title || (soon ? `${tr(label)} - ${soon}` : tr(label));
        b.addEventListener("click", () => {
          document.getElementById(id)?.click();
          for (const m of Array.from(document.querySelectorAll<HTMLElement>("#more-menu, #file-menu"))) m.hidden = true;
          setTimeout(() => this.paintExtra(), 50);
        });
        this.extra.append(b);
      }
      new ResizeObserver(() => this.fitExtra()).observe(bar);
      // (A newer version found later: laid out again, Update kept on the bar.)
      let was = document.body.classList.contains("update-pending");
      new MutationObserver(() => {
        const now = document.body.classList.contains("update-pending");
        if (now !== was && this.extra.isConnected) this.fitExtra();
        was = now;
      }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
      bar.querySelector("#more-btn")?.addEventListener("click", () => this.syncMore(this.extra.isConnected));
    }
    wrap.before(this.extra);
    this.paintExtra();
    requestAnimationFrame(() => this.fitExtra());
  }

  /** The switches among them (Offline, Video guide) shown on or off as More's are. */
  private paintExtra(): void {
    for (const b of Array.from(this.extra.children) as HTMLElement[]) {
      const src = document.getElementById(b.dataset.of ?? "");
      if (src?.classList.contains("menu-toggle")) b.classList.toggle("on", src.classList.contains("on"));
    }
  }

  /** As many as the bar has room for, from the first; More is there only when some are left out. */
  private fitExtra(): void {
    const bar = this.extra.parentElement;
    if (!bar) return;
    const kids = Array.from(this.extra.children) as HTMLElement[];
    const wrap = bar.querySelector<HTMLElement>("#more-btn")?.closest<HTMLElement>(".menu-wrap");
    for (const k of kids) k.hidden = false;
    if (wrap) wrap.hidden = true;
    // (Too many also when they squeeze the project's name or its tabs: those keep room to be read.)
    const squeezed = () =>
      Array.from(bar.querySelectorAll<HTMLElement>("#project-name, .tab-strip, .tab-strip .tab, .mode-switch, .text-btn:not(.rb-x)")).some(
        (e) =>
          e.offsetParent !== null &&
          e.clientWidth < (e.id === "project-name" ? Math.min(e.scrollWidth, 150) : e.classList.contains("tab") ? Math.min(e.scrollWidth, 110) : e.scrollWidth) - 1,
      );
    const over = () => bar.scrollWidth > bar.clientWidth + 1 || squeezed();
    // (A newer version waiting: Update is the last to go, so it is there to be seen lit.)
    const pending = document.body.classList.contains("update-pending");
    const order = kids.map((_, i) => i).reverse();
    if (pending) order.sort((a, b) => Number(kids[a].dataset.of === "m-update") - Number(kids[b].dataset.of === "m-update"));
    let cut = 0;
    for (; cut < order.length && over(); cut++) kids[order[cut]].hidden = true;
    // (More keeps what is not here - GitHub, Support, the version - so it stays, at the end, after them.)
    if (wrap) wrap.hidden = false;
    for (let j = cut; j < order.length && over(); j++) kids[order[j]].hidden = true;
    this.syncMore(true);
  }

  /** What stands on the bar is not listed again in More; dividers left with nothing between them go too. */
  private syncMore(docked: boolean): void {
    const shown = new Set(docked ? (Array.from(this.extra.children) as HTMLElement[]).filter((k) => !k.hidden).map((k) => k.dataset.of) : []);
    const menu = document.getElementById("more-menu");
    if (!menu) return;
    for (const [id] of MORE_OUT) document.getElementById(id)?.classList.toggle("rb-out", shown.has(id));
    // (An update waiting: Update itself lit where it stands on the bar, More only when Update is inside it.)
    document.body.classList.toggle("rb-update-out", shown.has("m-update"));
    const seen = (e: Element) => !(e as HTMLElement).hidden && !e.classList.contains("rb-out");
    let before = false;
    let lastHr: Element | null = null;
    for (const e of Array.from(menu.children)) {
      if (e.tagName === "HR") {
        e.classList.toggle("rb-out", !before);
        if (before) lastHr = e;
        before = false;
      } else if (seen(e) && !e.classList.contains("menu-sub")) {
        before = true;
        lastHr = null;
      }
    }
    lastHr?.classList.add("rb-out");
  }

  private place(): void {
    if (this.root.hidden) return;
    const r = this.root.getBoundingClientRect();
    // (Its top is the top bar's place - the stylesheet's; what was under the top bar, at 52, and what was beside it,
    // at 8, both go under the ribbon. Folded and opened: over the view, nothing moves for it.)
    const base = r.top - 8;
    const bottom = this.peek ? this.body.getBoundingClientRect().top - 2 : r.bottom;
    const v = `${Math.max(0, Math.round(bottom + 4 - 52 - base))}px`;
    if (document.body.style.getPropertyValue("--rib-h") !== v) document.body.style.setProperty("--rib-h", v);
    const vb = `${Math.max(0, Math.round(bottom + 4 - 8 - base))}px`;
    if (document.body.style.getPropertyValue("--rib-hb") !== vb) document.body.style.setProperty("--rib-hb", vb);
    if (this.menu) this.closeMenu();
  }

  /** The panels as they are now (the window lists their tools). */
  panelsNow(): RibbonPanel[] {
    return [...(this.last ?? this.host.view()).panels, ...this.ownPanels()];
  }
  sketching(): boolean {
    return !!this.last?.sketch;
  }
  allTools(): ToolItem[] {
    return this.host.all();
  }
  refresh(): void {
    this.redraw();
  }
}

/** The ribbon's window: on or off, size, names, how many buttons a group shows, the tabs and their groups, your own groups. */
export function ribbonConfig(): void {
  document.querySelector(".bars-cfg-back")?.remove();
  const back = h("div", "bar-cfg-back bars-cfg-back");
  back.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    if (e.target === back) back.remove();
  });
  const panel = h("div", "radial-pick radial-look bars-cfg rb-cfg");
  panel.addEventListener("pointerdown", (e) => e.stopPropagation());
  back.append(panel);
  document.body.append(back);
  /** The tab being set (-1: a sketch's), and the group whose tools are being chosen. */
  let tabAt = 0;
  let tools: string | null = null;
  const T = (s: string) => tr(s);
  const set = (k: string, v: unknown) => {
    settings.set(k as never, v as never);
    shown?.refresh();
  };
  const tabsCopy = () =>
    ribbonTabs().map((t) => ({ name: t.name, panels: [...t.panels] }));
  const sw = (on: boolean, click: () => void, title = "") => {
    const b = h("button", `bars-cfg-sw${on ? " on" : ""}`);
    b.type = "button";
    b.setAttribute("role", "switch");
    b.setAttribute("aria-checked", String(on));
    if (title) b.title = T(title);
    b.addEventListener("click", click);
    return b;
  };
  const btn = (text: string, click: () => void, cls = "text-btn") => {
    const b = h("button", cls, T(text));
    b.type = "button";
    b.addEventListener("click", click);
    return b;
  };
  const row = (...kids: HTMLElement[]) => {
    const r = h("div", "radial-look-row bars-cfg-row");
    r.append(...kids);
    return r;
  };
  const name = (s: string, off = false) =>
    h("span", `radial-look-name${off ? " off" : ""}`, T(s));
  const own = () =>
    settings.value.ribbonCustom as {
      id: string;
      name: string;
      paths: string[];
    }[];
  const label = (id: string) =>
    MODEL_PANELS[id] ??
    SKETCH_NAMES[id] ??
    own().find((c) => c.id === id)?.name ??
    id;

  const draw = () => {
    panel.replaceChildren();
    const s = settings.value;
    const head = h("div", "radial-pick-head");
    head.append(
      h(
        "div",
        "radial-look-title",
        tools
          ? `${T(label(tools))}: ${T("buttons on the ribbon")}`
          : T("Ribbon"),
      ),
    );
    head.append(
      btn(
        tools ? "Back" : "Done",
        () => (tools ? ((tools = null), draw()) : back.remove()),
        "text-btn primary",
      ),
    );
    panel.append(head);
    const body = h("div", "radial-pick-list");
    panel.append(body);
    if (tools) return drawTools(body, tools);

    body.append(
      row(
        sw(!!s.ribbon, () => (set("ribbon", !s.ribbon), draw())),
        name("Ribbon at the top - instead of the bar at the bottom"),
      ),
    );
    body.append(
      h(
        "div",
        "radial-look-note",
        T(
          "With the ribbon on, the bar at the bottom shows only while a tool is at work: its sizes, options and tick, under the ribbon.",
        ),
      ),
    );
    const seg = h("div", "seg");
    for (const [n, t] of [
      [1, "Small"],
      [2, "Medium"],
      [3, "Large"],
    ] as [number, string][]) {
      const b = btn(
        t,
        () => (set("ribbonSize", n), draw()),
        `seg-btn${(Number(s.ribbonSize) || 2) === n ? " on" : ""}`,
      );
      seg.append(b);
    }
    body.append(row(name("Size"), seg));
    body.append(
      row(
        sw(
          !!s.ribbonLabels,
          () => (set("ribbonLabels", !s.ribbonLabels), draw()),
        ),
        name("Names under the icons"),
      ),
    );
    body.append(
      row(
        sw(!!s.ribbonFold, () => (set("ribbonFold", !s.ribbonFold), draw())),
        name("Folded: only the tabs (a tab opens its groups over the view)"),
      ),
    );
    body.append(
      row(
        sw(s.ribbonCaps !== false, () => (set("ribbonCaps", s.ribbonCaps === false), draw())),
        name("Group names under the groups (off: a small ▾ opens each group's list)"),
      ),
      row(
        sw(!!s.ribbonHoverTabs, () => (set("ribbonHoverTabs", !s.ribbonHoverTabs), draw())),
        name("With a mouse: pointing at a tab opens it"),
      ),
    );
    // Favourites: tools pinned from any list (the pin by each tool in a group's list, or a right-click on a button).
    const favN = (s.ribbonFavs as string[]).length;
    body.append(
      row(
        name(favN ? `Favourites (${favN})` : "Favourites"),
        btn("Choose…", () => {
          panel.remove();
          toolPicker(
            back,
            shown?.allTools() ?? [],
            () => (settings.value.ribbonFavs as string[]).filter((x) => !x.startsWith("key:")),
            (next) => set("ribbonFavs", [...next, ...(settings.value.ribbonFavs as string[]).filter((x) => x.startsWith("key:"))]),
            () => (back.append(panel), draw()),
            "In Favourites",
          );
        }),
        btn("Clear", () => (set("ribbonFavs", []), draw())),
      ),
      row(
        sw(s.ribbonFavsEvery !== false, () => (set("ribbonFavsEvery", s.ribbonFavsEvery === false), draw())),
        name("Favourites at the start of every tab (off: only the first)"),
      ),
      h("div", "radial-look-note", T("Pin a tool from any group's list with the pin by its name, or right-click (hold) a button on the ribbon: pin it, make it a button of its group or only in its list, move it left or right.")),
    );
    const per = Number(s.ribbonPer) || PER_SIZE[Number(s.ribbonSize) || 2];
    const minus = btn(
      "−",
      () => (set("ribbonPer", Math.max(1, per - 1)), draw()),
      "text-btn bars-cfg-mv",
    );
    const plus = btn(
      "+",
      () => (set("ribbonPer", Math.min(12, per + 1)), draw()),
      "text-btn bars-cfg-mv",
    );
    body.append(
      row(
        name("Buttons in a group (the rest in its list)"),
        minus,
        h("span", "rb-cfg-n", String(per)),
        plus,
      ),
    );

    // The tabs: one chosen at a time - its name, its place, its groups.
    body.append(h("div", "radial-pick-group", T("Tabs")));
    const tabs = tabsCopy();
    const pick = h("div", "seg rb-cfg-tabs");
    tabs.forEach((t, i) =>
      pick.append(
        btn(
          t.name,
          () => ((tabAt = i), draw()),
          `seg-btn${tabAt === i ? " on" : ""}`,
        ),
      ),
    );
    pick.append(
      btn(
        "Sketch",
        () => ((tabAt = -1), draw()),
        `seg-btn${tabAt === -1 ? " on" : ""}`,
      ),
    );
    pick.append(
      btn(
        "+ Tab",
        () => {
          tabs.push({ name: T("New tab"), panels: [] });
          set("ribbonTabs", tabs);
          tabAt = tabs.length - 1;
          draw();
        },
        "seg-btn",
      ),
    );
    body.append(pick);
    if (tabAt >= tabs.length) tabAt = 0;
    if (tabAt >= 0) {
      const t = tabs[tabAt];
      const input = h("input", "rb-cfg-name") as HTMLInputElement;
      input.value = T(t.name);
      input.addEventListener("change", () => {
        t.name = input.value.trim() || t.name;
        set("ribbonTabs", tabs);
        draw();
      });
      const mv = (d: number, g: string) =>
        btn(
          g,
          () => {
            const j = tabAt + d;
            if (j < 0 || j >= tabs.length) return;
            [tabs[tabAt], tabs[j]] = [tabs[j], tabs[tabAt]];
            set("ribbonTabs", tabs);
            tabAt = j;
            draw();
          },
          "text-btn bars-cfg-mv",
        );
      const del = btn(
        "✕",
        () => {
          if (tabs.length < 2) return;
          tabs.splice(tabAt, 1);
          set("ribbonTabs", tabs);
          tabAt = 0;
          draw();
        },
        "text-btn bars-cfg-mv",
      );
      del.title = T("Remove the tab (its groups stay in the others)");
      body.append(row(name("Name"), input, mv(-1, "←"), mv(1, "→"), del));
      const ids = [
        ...t.panels,
        ...[...Object.keys(MODEL_PANELS), ...own().map((c) => c.id)].filter(
          (id) => !t.panels.includes(id),
        ),
      ];
      groupRows(
        body,
        ids,
        t.panels,
        (next) => ((t.panels = next), set("ribbonTabs", tabs)),
      );
    } else {
      const now = sketchPanels();
      const ids = [
        ...now,
        ...[...SKETCH_PANELS, ...own().map((c) => c.id)].filter(
          (id) => !now.includes(id),
        ),
      ];
      groupRows(body, ids, now, (next) => set("ribbonSketch", next));
    }
    body.append(
      row(
        name("A group of your own, with any tools"),
        btn("+ Group", () => {
          const id = `c${Date.now().toString(36)}`;
          set("ribbonCustom", [
            ...own(),
            { id, name: T("My tools"), paths: [] },
          ]);
          if (tabAt >= 0) {
            const ts = tabsCopy();
            ts[tabAt].panels.unshift(id);
            set("ribbonTabs", ts);
          } else set("ribbonSketch", [id, ...sketchPanels()]);
          tools = id;
          draw();
        }),
      ),
    );
    body.append(
      row(
        name("Every setting of the ribbon as it came"),
        btn("As at first", () => {
          for (const [k, v] of [
            ["ribbonTabs", []],
            ["ribbonSketch", []],
            ["ribbonPins", {}],
            ["ribbonCustom", []],
            ["ribbonSize", 2],
            ["ribbonLabels", true],
            ["ribbonPer", 0],
            ["ribbonFold", false],
          ] as [string, unknown][])
            set(k, v);
          tabAt = 0;
          draw();
        }),
      ),
    );
    body.append(
      h(
        "div",
        "radial-look-note",
        T(
          "Right-click the ribbon, or hold it, to open this window. A tool not on the ribbon is still in its group's list, on the wheel and in Search.",
        ),
      ),
    );
  };

  /** A tab's groups: a switch each (on that tab or not), ↑ ↓ for its place, and its tools. */
  const groupRows = (
    body: HTMLElement,
    ids: string[],
    on: string[],
    put: (next: string[]) => void,
  ) => {
    ids.forEach((id) => {
      const shownNow = on.includes(id);
      const i = on.indexOf(id);
      const moves = h("div", "bar-cfg-btns");
      const mv = (d: number, g: string) => {
        const b = btn(
          g,
          () => {
            const next = [...on];
            [next[i], next[i + d]] = [next[i + d], next[i]];
            put(next);
            draw();
          },
          "text-btn bars-cfg-mv",
        );
        b.disabled = !shownNow || i + d < 0 || i + d >= on.length;
        return b;
      };
      moves.append(
        mv(-1, "↑"),
        mv(1, "↓"),
        btn("Tools…", () => ((tools = id), draw()), "text-btn"),
      );
      const custom = own().find((c) => c.id === id);
      if (custom) {
        const del = btn(
          "✕",
          () => {
            set(
              "ribbonCustom",
              own().filter((c) => c.id !== id),
            );
            put(on.filter((x) => x !== id));
            draw();
          },
          "text-btn bars-cfg-mv",
        );
        del.title = T("Remove your group");
        moves.append(del);
      }
      body.append(
        row(
          sw(
            shownNow,
            () => (
              put(shownNow ? on.filter((x) => x !== id) : [...on, id]),
              draw()
            ),
          ),
          name(label(id), !shownNow),
          moves,
        ),
      );
    });
  };

  /** A group's tools: which are buttons on the ribbon (the rest in its list), in what order; your own group's name and tools. */
  const drawTools = (body: HTMLElement, id: string) => {
    const custom = own().find((c) => c.id === id);
    if (custom) {
      const input = h("input", "rb-cfg-name") as HTMLInputElement;
      input.value = custom.name;
      input.addEventListener("change", () => {
        set(
          "ribbonCustom",
          own().map((c) =>
            c.id === id ? { ...c, name: input.value.trim() || c.name } : c,
          ),
        );
      });
      body.append(row(name("Name"), input));
      // Its tools in order: ↑ ↓ to move one, ✕ to take it out; Choose… for the list of every tool.
      const byPath = toolPaths(shown?.allTools() ?? []);
      const paths = custom.paths;
      const put = (next: string[]) => (
        set(
          "ribbonCustom",
          own().map((c) => (c.id === id ? { ...c, paths: next } : c)),
        ),
        draw()
      );
      paths.forEach((path, i) => {
        const it = byPath.get(path);
        const ic = h("span", "rb-icon");
        ic.innerHTML = (it?.icon && icons[it.icon as IconName]) || "";
        const moves = h("div", "bar-cfg-btns");
        for (const [d, g] of [
          [-1, "↑"],
          [1, "↓"],
        ] as [number, string][]) {
          const b = btn(
            g,
            () => {
              const next = [...paths];
              [next[i], next[i + d]] = [next[i + d], next[i]];
              put(next);
            },
            "text-btn bars-cfg-mv",
          );
          b.disabled = i + d < 0 || i + d >= paths.length;
          moves.append(b);
        }
        moves.append(
          btn(
            "✕",
            () => put(paths.filter((_, j) => j !== i)),
            "text-btn bars-cfg-mv",
          ),
        );
        body.append(row(ic, name(it?.label ?? path, !it), moves));
      });
      if (!paths.length)
        body.append(
          h(
            "div",
            "radial-look-note",
            T("No tools in it yet: Choose… adds them."),
          ),
        );
      body.append(
        row(
          name("Its tools"),
          btn("Choose…", () => {
            panel.remove();
            toolPicker(
              back,
              shown?.allTools() ?? [],
              () => own().find((c) => c.id === id)?.paths ?? [],
              (next) =>
                set(
                  "ribbonCustom",
                  own().map((c) => (c.id === id ? { ...c, paths: next } : c)),
                ),
              () => (back.append(panel), draw()),
              "In your group",
            );
          }),
        ),
      );
      return;
    }
    const p = shown?.panelsNow().find((x) => x.id === id);
    if (!p) {
      body.append(
        h(
          "div",
          "radial-look-note",
          T(
            id.startsWith("sk-")
              ? "Open a sketch to choose this group's buttons: its tools are there."
              : "This group has no tools now (Picked: pick something first).",
          ),
        ),
      );
      return;
    }
    const s = settings.value;
    const per = Number(s.ribbonPer) || PER_SIZE[Number(s.ribbonSize) || 2];
    const pins = { ...(s.ribbonPins as Record<string, string[]>) };
    const now = pins[id] ?? p.words.slice(0, per).map((w) => w.key);
    const words = [
      ...now
        .map((k) => p.words.find((w) => w.key === k))
        .filter((w): w is RibbonWord => !!w),
      ...p.words.filter((w) => !now.includes(w.key)),
    ];
    const put = (next: string[]) => {
      pins[id] = next;
      set("ribbonPins", pins);
      draw();
    };
    words.forEach((w) => {
      const on = now.includes(w.key);
      const i = now.indexOf(w.key);
      const moves = h("div", "bar-cfg-btns");
      for (const [d, g] of [
        [-1, "↑"],
        [1, "↓"],
      ] as [number, string][]) {
        const b = btn(
          g,
          () => {
            const next = [...now];
            [next[i], next[i + d]] = [next[i + d], next[i]];
            put(next);
          },
          "text-btn bars-cfg-mv",
        );
        b.disabled = !on || i + d < 0 || i + d >= now.length;
        moves.append(b);
      }
      const ic = h("span", "rb-icon");
      ic.innerHTML = (w.icon && icons[w.icon]) || "";
      body.append(
        row(
          sw(
            on,
            () => put(on ? now.filter((k) => k !== w.key) : [...now, w.key]),
            on ? "A button on the ribbon" : "Only in the group's list",
          ),
          ic,
          name(w.label, !on),
          moves,
        ),
      );
    });
    body.append(
      row(
        name("This group as it came"),
        btn("As at first", () => {
          delete pins[id];
          set("ribbonPins", pins);
          draw();
        }),
      ),
    );
  };
  draw();
}
