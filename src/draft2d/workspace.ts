/**
 * 2D design's workspace: the drawing on a dark field, the tools on a ribbon at the top (a computer's) or at the left
 * (a phone's), what a tool asks at the top of the drawing with its options as buttons, the sizes typed in boxes by
 * the pointer (as the 3D sketch's), the drafting aids (grid, snap, ortho, polar, object snaps, lineweights) at the
 * bottom, and the layers and the picked objects' properties at the right. Turned on and off by the 2D / 3D switch.
 */
import { isPoint } from "./askers";
import { BUILTIN_FONTS, ownFonts, pickFontFile } from "./fonts";
import type { AppContext } from "../tools/tool";
import { el, type MenuRow, type ToolItem } from "../ui/ui";
import { GUIDE_2D } from "./demos";
import { closeRadial, openRadial, radialOpen } from "../ui/radial";
import { settings } from "../settings";
import { wheelRate } from "../view/input";
import { icons, type IconName } from "../ui/icons";
import { scaleWord, tr } from "../i18n";
import { trPrompt } from "./prompt";
import { add, angleOf, apply, boxOf, crossings, dist, distTo, ellipseAt, entCrossings, insertMap, mul, norm, perp, pieceNearest, piecesOf, polar, rotateAbout, snapsOf, sub, unit, type Snap, type SnapKind, type Piece } from "./geom";
import { arc3, areaOf, pathLength } from "./ops";
import { Cancel, COMMANDS, describe, findCommand, parsePoint, suggest, type Ask, type CommandDef, type Ctx, type Fenced, type Picked } from "./commands";
import { drawingBody, draftToDXF, entSVG, extents, HATCH_NAMES, shown, type Look } from "./render";
import { cleanDraft, CONSTRUCTION_LAYER, DEFAULT_LAYER, entId, LINETYPES, LINEWEIGHTS, type Draft2D, type Ent2D, type Layer2D, type Linetype2D, type V2 } from "./types";
import { openPlot, type PlotSource } from "../ui/plot";
import { dynFormat, dynNumber, dynPoint, dynShown, type DynLocks, type DynMode } from "./dyn";
import { RIBBON, STICKY } from "./layout";
import { MORE_ICONS, reorder, shownOrder } from "./more";
import { resizeTarget, type Edge } from "../ui/winResizeMath";
import { typedInto } from "../ui/valueBoxes";
import { closeNumpadOn, numpadInput, openNumpad } from "../ui/numpad";

/** The commands run lately, the latest first, and the lines typed (kept while the page is open: 2D design left and come back to finds them). */
const recentCommands: string[] = [];
const typedLines: string[] = [];

const ICON: Record<string, IconName> = {
  LINE: "line", PLINE: "joinCurves", CIRCLE: "circle", ARC: "arc", RECTANG: "rect", POLYGON: "polygon", ELLIPSE: "ellipse", SPLINE: "spline", POINT: "sketchPoint",
  XLINE: "construction", RAY: "construction", DONUT: "circle", SLOT: "slot", HATCH: "hatch", BLOCK: "component", INSERT: "insert", TEXT: "text", MTEXT: "text",
  MLEADER: "leader", TABLE: "sheet", DIMLINEAR: "dimension", DIMALIGNED: "dimension", DIMANGULAR: "dimension", DIMRADIUS: "dimension", DIMDIAMETER: "dimension",
  DIMARC: "dimension", DIMORDINATE: "dimension", DIMCONTINUE: "dimension", DIMBASELINE: "dimension", REVCLOUD: "cloud", FIND: "search", ERASE: "trash", MOVE: "move",
  COPY: "copy", ROTATE: "rotateAxis", SCALE: "scale", MIRROR: "mirror", OFFSET: "offset", TRIM: "trim", EXTEND: "extend", FILLET: "sketchFillet", CHAMFER: "chamfer",
  ARRAY: "patternLinear", EXPLODE: "ungroup", JOIN: "joinCurves", BREAK: "breakLine", BREAKATPOINT: "breakLine", STRETCH: "moveEdge", LENGTHEN: "extend",
  MATCHPROP: "color", ALIGN: "alignLine", DIVIDE: "sketchPoint", MEASURE: "sketchPoint", OVERKILL: "trash", DIST: "measure", QMEASURE: "measure", MEASURERADIUS: "measure", MEASUREANGLE: "measure", MEASURELENGTH: "measure", AREA: "measure", ID: "sketchPoint",
  LIST: "menu", LAYER: "folder", LAYMCUR: "folder", LAYMCH: "folder", LAYOFF: "eyeOff", LAYFRZ: "folder", LAYLCK: "folder", LAYULK: "folder", LAYISO: "isolate",
  LAYUNISO: "isolate", LAYON: "eye", ZOOM: "fit", ZOOMFACTOR: "fit", PLOT: "share", DXFOUT: "file", DXFIN: "file", PROPERTIES: "options", UNDO: "undo", REDO: "redo", SELECTALL: "selectAll",
  SELECTSIMILAR: "selectAll", UNITS: "ruler",
};

/** Tools with kinds: the family's first tool names the button, the rest are its kinds (chosen by its ▾). */
const FAMILIES: Record<string, string[]> = {
  CIRCLE: ["CIRCLE", "CIRCLE2P", "CIRCLE3P", "CIRCLETTR", "DONUT"],
  ARC: ["ARC", "ARCCEN", "ARCTAN", "ARCSER", "ARCSEA"],
  RECTANG: ["RECTANG", "RECTCEN", "RECT3P", "POLYGON"],
  ELLIPSE: ["ELLIPSE", "CONIC"],
  SLOT: ["SLOT", "SLOTOVERALL", "SLOTCEN", "ARCSLOT"],
  LINE: ["LINE", "XLINE", "RAY", "TANLINE", "CONSTRUCTION"],
  DIMLINEAR: ["DIMLINEAR", "DIMALIGNED", "DIMANGULAR", "DIMRADIUS", "DIMDIAMETER", "DIMARC", "DIMORDINATE", "DIMCONTINUE", "DIMBASELINE"],
  FILLET: ["FILLET", "CHAMFER"],
  TRIM: ["TRIM", "EXTEND"],
  OFFSET: ["OFFSET", "OFFSETBOTH"],
  DIST: ["DIST", "QMEASURE", "MEASURERADIUS", "MEASUREANGLE", "MEASURELENGTH", "AREA"],
};

/** The tools at the left, in groups (the rest are typed). */
const PALETTE: [string, string[]][] = [
  ["Draw", ["LINE", "PLINE", "CIRCLE", "ARC", "RECTANG", "POLYGON", "ELLIPSE", "SPLINE", "SLOT", "XLINE", "POINT", "HATCH", "DONUT", "BLOCK", "INSERT", "RECTCEN", "RECT3P", "CIRCLE2P", "CIRCLE3P", "CIRCLETTR", "ARCCEN", "ARCTAN", "ARCSER", "ARCSEA", "BLEND", "TANLINE", "SLOTOVERALL", "SLOTCEN", "ARCSLOT", "CONIC", "SPIRAL", "EQUATION", "PTLIST"]],
  ["Annotate", ["TEXT", "MTEXT", "MLEADER", "DIMLINEAR", "DIMALIGNED", "DIMANGULAR", "DIMRADIUS", "DIMDIAMETER", "DIMARC", "DIMORDINATE", "DIMCONTINUE", "DIMBASELINE", "TABLE", "REVCLOUD", "FIND", "CENTERMARK", "CENTERLINE"]],
  ["Modify", ["MOVE", "COPY", "ROTATE", "SCALE", "MIRROR", "OFFSET", "TRIM", "EXTEND", "FILLET", "CHAMFER", "ARRAY", "STRETCH", "LENGTHEN", "BREAK", "JOIN", "EXPLODE", "ALIGN", "MATCHPROP", "DIVIDE", "MEASURE", "OVERKILL", "OFFSETBOTH", "CLOSEGAPS", "DRAWORDER", "TEXTTOFRONT", "HATCHTOBACK", "ERASE"]],
  ["Inquiry", ["QMEASURE", "DIST", "MEASURERADIUS", "MEASUREANGLE", "MEASURELENGTH", "AREA", "ID", "LIST"]],
  ["Layers", ["LAYER", "LAYMCUR", "LAYMCH", "LAYOFF", "LAYFRZ", "LAYLCK", "LAYULK", "LAYISO", "LAYUNISO", "LAYON"]],
];

/** The layer tools' own pictures: a stack of layers, and what each does to it. */
const LAYER_ICONS: Record<string, string> = (() => {
  const svg = (inner: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
  const stack = `<path d="M12 4L21 8.5L12 13L3 8.5Z"/><path d="M3 12.5L12 17L21 12.5" opacity="0.6"/>`;
  return {
    LAYER: svg(`${stack}<path d="M3 16.5L12 21L21 16.5" opacity="0.4"/>`),
    LAYMCUR: svg(`${stack}<path d="M17 15V21M14.5 18.5L17 21L19.5 18.5"/>`),
    LAYMCH: svg(`${stack}<path d="M15 14L20 19M15 14V18M15 14H19"/>`),
    LAYOFF: svg(`${stack}<path d="M4 20L20 4"/>`),
    LAYON: svg(`${stack}<circle cx="18" cy="18" r="2.2"/>`),
    LAYFRZ: svg(`${stack}<path d="M18 14V22M14.5 16L21.5 20M21.5 16L14.5 20"/>`),
    LAYLCK: svg(`${stack}<rect x="14.5" y="17" width="7" height="5" rx="1"/><path d="M16 17V15.5a2 2 0 0 1 4 0V17"/>`),
    LAYULK: svg(`${stack}<rect x="14.5" y="17" width="7" height="5" rx="1"/><path d="M16 17V15.5a2 2 0 0 1 4 0"/>`),
    LAYISO: svg(`<path d="M12 4L21 8.5L12 13L3 8.5Z" fill="currentColor" fill-opacity="0.35"/><path d="M3 12.5L12 17L21 12.5" opacity="0.3" stroke-dasharray="2 2"/>`),
    LAYUNISO: svg(`${stack}<path d="M3 16.5L12 21L21 16.5"/>`),
  };
})();

/** The layer tools' colours, each its own: the bulb yellow, frost blue, the lock amber... (the rest: by their group). */
const TONE: Record<string, string> = {
  LAYER: "layer", LAYMCUR: "layer", LAYMCH: "layer", LAYISO: "lay-iso", LAYUNISO: "lay-iso", LAYOFF: "lay-off", LAYON: "lay-on",
  LAYFRZ: "lay-frz", LAYLCK: "lay-lck", LAYULK: "lay-ulk", ERASE: "erase", DRAWORDER: "order", TEXTTOFRONT: "order", HATCHTOBACK: "order",
};

/** A palette's pin: float it (a window coming off), dock it (into the right side). */
const FLOAT_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="13" height="13" rx="2"/><path d="M10 4H20V14"/><path d="M20 4L12 12"/></svg>`;
const DOCK_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4V20"/><path d="M8 12H12M10 10L12 12L10 14"/></svg>`;

/** What the side panel says while a drawing tool is at work (the rest: as a line). */
const TOOL_NOTE: Record<string, string> = {
  RECTANG: "click one corner, then the other: its width is asked at once (all selected, type over it), Enter, then its height. Esc puts the tool away.",
  CIRCLE: "click the centre, then a point on it: its radius is asked at once - type it, Enter. Esc puts the tool away.",
  POLYGON: "click the centre, then a corner: its size is asked at once - type it, Enter. Esc puts the tool away.",
  BLOCK: "pick the objects (or have them picked before), then the base point: a window asks the block's name.",
  INSERT: "pick the block in its window, then click where it goes (S: its scale, R: its turn). Esc puts the tool away.",
};

/** What each object snap does, in a few words (its window). */
const SNAP_SAYS: Partial<Record<SnapKind, string>> = {
  end: "the nearest end of a line or an arc",
  mid: "the middle of a line or an arc",
  cen: "the centre of a circle, an arc or an ellipse",
  gcen: "the centre of a closed polyline",
  quad: "a circle's top, bottom, left or right",
  int: "where two objects cross",
  perp: "square to the object, from the last point",
  tan: "touching a circle or an arc, from the last point",
  node: "a point object",
  ins: "where a block or a text is put",
  ext: "on along a line past its end",
  near: "the nearest place on any object",
};

const SNAP_NAMES: [SnapKind, string][] = [
  ["end", "Endpoint"],
  ["mid", "Midpoint"],
  ["cen", "Centre"],
  ["gcen", "Geometric centre"],
  ["quad", "Quadrant"],
  ["int", "Intersection"],
  ["perp", "Perpendicular"],
  ["tan", "Tangent"],
  ["node", "Node"],
  ["ins", "Insertion"],
  ["ext", "Extension"],
  ["near", "Nearest"],
];

interface Aids {
  grid: boolean;
  snap: boolean;
  ortho: boolean;
  polar: boolean;
  osnap: boolean;
  lwt: boolean;
  dyn: boolean;
  gridStep: number;
  snapStep: number;
  polarDeg: number;
  modes: SnapKind[];
  palette: boolean;
  /** (Before the palettes: which one the side panel showed.) */
  side?: "props" | "layers" | "none";
  /** The Properties and Layers palettes: each open or not, docked at the right or floating where it was put. */
  pals?: Record<PalName, PalState>;
  /** The tools on a ribbon at the top (unset: on a computer yes, on a phone at the left). */
  ribbon?: boolean;
  ribbonTab?: string;
  /** Tools put on the Favourites panel (right click on a tool). */
  favs?: string[];
  /** The wheel's tools as put on it by hand (unset: the favourites, else a set of the common ones). */
  wheel?: string[];
  /** The ribbon as arranged by hand (unset: as it comes). */
  layout?: [string, [string, string[]][]][];
  /** The tools at the left as arranged by hand (unset: as they come). */
  palLayout?: [string, string[]][];
  /** The drafting crosshair and pick box in place of the plain pointer. */
  cross?: boolean;
  /** A tool with kinds (Circle: centre, 2 points, 3 points...): the kind its button runs, as last chosen. */
  variant?: Record<string, string>;
  /** The command line on the bar at the bottom (unset: shown). */
  noCmd?: boolean;
  /** The docked palettes' width, pulled by their left edge (unset: as it comes). */
  sideW?: number;
  /** Docked one over the other: Properties' share of the height (0.15-0.85; unset: half each). */
  split?: number;
}
type PalName = "props" | "layers";
interface PalState {
  open: boolean;
  float: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
}
/** The least a floating palette is wide: a layer's row with all its switches in sight (it was cut off at the right). */
const PAL_MIN_W: Record<PalName, number> = { props: 260, layers: 360 };
const AIDS_KEY = "sg.draft2d.aids";
const defaultAids = (): Aids => ({ grid: true, snap: false, ortho: false, polar: true, osnap: true, lwt: true, dyn: true, gridStep: 10, snapStep: 1, polarDeg: 15, modes: ["end", "mid", "cen", "quad", "int", "perp", "node", "ins", "ext"], palette: true });
const loadAids = (): Aids => {
  try {
    return { ...defaultAids(), ...JSON.parse(localStorage.getItem(AIDS_KEY) ?? "{}") };
  } catch {
    return defaultAids();
  }
};

const COLORS: [string, string][] = [["#ff0000", "Red"], ["#ffff00", "Yellow"], ["#00ff00", "Green"], ["#00ffff", "Cyan"], ["#0000ff", "Blue"], ["#ff00ff", "Magenta"], ["#ffffff", "White"], ["#808080", "Grey"], ["#c0c0c0", "Light grey"], ["#ff7f00", "Orange"], ["#7f3f00", "Brown"]];

let openNow: { close: () => void; read: (file: File) => Promise<void>; fit: () => void } | null = null;
export const isDraft2DOpen = (): boolean => !!openNow;
export const closeDraft2D = (): void => openNow?.close();

/** Turn 2D design on (or off, when it's on). */
export function toggleDraft2D(app: AppContext): void {
  if (openNow) openNow.close();
  else openDraft2D(app);
}

/** A drawing file (DXF, DWG) opened in 2D design: turned on if it is not, and the file read into its drawing. */
export async function openDrawingFile(app: AppContext, file: File): Promise<void> {
  openDraft2D(app);
  await openNow?.read(file);
}

/** 2D design shown, all of its drawing in sight (a project that came with a drawing and nothing else). */
export function showDrawing(app: AppContext): void {
  openDraft2D(app);
  openNow?.fit();
}

export function openDraft2D(app: AppContext): void {
  if (openNow) return;
  const store = app.store;
  let aids = loadAids();
  // (A phone: the drawing first - the side panel opens from the bar when wanted.)
  const phone = window.matchMedia("(max-width: 700px)").matches;
  // The palettes: from the old one-panel setting the first time.
  if (!aids.pals) {
    const pal = (n: PalName, x: number): PalState => ({ open: (aids.side ?? "props") === n, float: false, x, y: 120, w: Math.max(320, PAL_MIN_W[n] + 40), h: 420 });
    aids = { ...aids, pals: { props: pal("props", 80), layers: pal("layers", 420) } };
  }
  if (phone) aids = { ...aids, pals: { props: { ...aids.pals!.props, open: false }, layers: { ...aids.pals!.layers, open: false } } };
  const useRibbon = () => aids.ribbon ?? !phone;
  const saveAids = () => {
    try {
      localStorage.setItem(AIDS_KEY, JSON.stringify(aids));
    } catch {
      // (Private window: the aids aren't kept.)
    }
  };

  // ---- The drawing: kept in the project (undo is the project's).
  let cache: { raw: unknown; d: Draft2D } | null = null;
  const doc = (): Draft2D => {
    const raw = (store.doc as { draft2d?: unknown }).draft2d;
    if (!cache || cache.raw !== raw) cache = { raw, d: cleanDraft(raw) };
    return cache.d;
  };
  const commit = (fn: (d: Draft2D) => void) =>
    store.commit((pd) => {
      const d = structuredClone(cleanDraft((pd as { draft2d?: unknown }).draft2d));
      fn(d);
      (pd as { draft2d?: Draft2D }).draft2d = d;
    });
  const layerOf = (name: string) => doc().layers.find((l) => l.name === name);
  /** The name the drawing's files and print get: the project's, or "Untitled" in the user's language. */
  const fileName = () => (store.doc.name && store.doc.name !== "Untitled" ? store.doc.name : tr("Untitled"));
  /** A layer's name as shown: the ready-made layers (Outlines, Hidden, Centre...) in the app's language, as in the lists; one's own as typed. */
  const lname = (name: string) => tr(name);

  // ---- The workspace
  const back = el("div", "d2-ws");
  /** 2D design closed: what it listened to on the window is let go of (each one closed was held by it). */
  const closed = new AbortController();
  const bar = el("div", "d2-bar");
  const sw = modeSwitch(true, () => close());
  const title = el("span", "d2-title", "2D design");
  const layerBtn = el("button", "d2-layer-btn");
  layerBtn.title = "The current layer: new objects go on it (tap for the list)";
  // (Colour, linetype and lineweight: filled in below, by lookButton.)
  const propLook = el("div", "d2-look");
  const undoBtn = iconBtn("undo", "Undo (Ctrl+Z)");
  const redoBtn = iconBtn("redo", "Redo (Ctrl+Y)");
  const layersBtn = el("button", "text-btn", "Layers");
  const propsBtn = el("button", "text-btn", "Properties");
  const plotBtn = el("button", "text-btn", "Print / PDF");
  const fileBtn = el("button", "text-btn", "DXF");
  fileBtn.title = "Save as DXF (with layers), or open a DXF file";
  const closeBtn = el("button", "bim-close");
  closeBtn.innerHTML = icons.close;
  closeBtn.title = "Back to 3D";
  bar.append(sw, title, layerBtn, propLook, undoBtn, redoBtn, layersBtn, propsBtn, plotBtn, fileBtn, closeBtn);

  const work = el("div", "d2-work");
  const palette = el("div", "d2-palette");
  const stage = el("div", "d2-stage");
  const side = el("div", "d2-side");
  work.append(palette, stage, side);

  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.classList.add("d2-svg");
  const gGrid = document.createElementNS(NS, "g");
  const gWorld = document.createElementNS(NS, "g");
  const gBody = document.createElementNS(NS, "g");
  const gPrev = document.createElementNS(NS, "g");
  gPrev.classList.add("d2-preview");
  gWorld.append(gBody, gPrev);
  const gUi = document.createElementNS(NS, "g");
  svg.append(gGrid, gWorld, gUi);
  stage.append(svg);
  const tip = el("div", "d2-tip");
  tip.hidden = true;
  stage.append(tip);
  const viewBox = el("div", "d2-viewbtns");
  const zExt = iconBtn("fit", "Zoom to everything (double click the wheel)");
  const zIn = el("button", "d2-zbtn", "+");
  const zOut = el("button", "d2-zbtn", "−");
  viewBox.append(zIn, zOut, zExt);
  stage.append(viewBox);

  // What a tool asks: a light line over the bottom bar - the tool, its question, its options as small buttons (each
  // with the letter that chooses it), and under them how the tool is used. Only a hint: nothing on it has to be
  // pressed for the tool to work (a click on the drawing and typing work at once, Enter or the right button takes
  // what is offered), and a click on the line itself goes to the drawing under it.
  const askBar = el("div", "d2-ask");
  askBar.hidden = true;
  const askTool = el("span", "d2-ask-tool");
  const askText = el("div", "d2-ask-text");
  const askHint = el("div", "d2-ask-hint");
  const askBtns = el("div", "d2-ask-btns");
  askBar.append(askTool, askText, askBtns, askHint);
  // On a phone the hint folds away; a tap on the question shows it.
  askText.addEventListener("click", () => askBar.classList.toggle("open"));
  // What a tool says (a distance, an area, what went wrong): for a while, under it.
  const msgs = el("div", "d2-msgs");
  // A tool found by its name typed (L, C, REC…), and a tool's options by their letters.
  const finder = el("div", "d2-find");
  finder.hidden = true;
  const findIn = el("input", "d2-find-in no-tr");
  findIn.spellcheck = false;
  findIn.autocomplete = "off";
  findIn.setAttribute("autocapitalize", "off");
  const findList = el("div", "d2-find-list");
  finder.append(findIn, findList);
  // The sizes by the pointer - length and angle, or X and Y: typed into while drawing.
  const dynBox = (cls: string) => {
    const w = el("label", `d2-dyn ${cls}`);
    const lab = el("span", "d2-dyn-lab no-tr");
    const i = el("input", "d2-dyn-in no-tr");
    i.inputMode = "decimal";
    i.spellcheck = false;
    i.autocomplete = "off";
    // (The app's own number pad, when it's on: no phone keyboard over half the drawing.)
    numpadInput(i);
    // (Its number pad in a corner - of the side panel, else of the drawing - not over the shape being sized.)
    i.dataset.npDock = ".d2-side, .d2-stage";
    const unit = el("span", "d2-dyn-unit no-tr");
    w.append(lab, i, unit);
    w.hidden = true;
    return { w, lab, i, unit };
  };
  const dynA = dynBox("d2-dyn-a");
  const dynB = dynBox("d2-dyn-b");
  stage.append(askBar, msgs, dynA.w, dynB.w, finder);
  const ribbon = el("div", "d2-ribbon");

  const status = el("div", "d2-status");
  const coords = el("span", "d2-coords no-tr", "0, 0");
  status.append(coords);
  const toggles: [keyof Aids, string, string][] = [
    ["grid", "GRID", "Grid (F7)"],
    ["snap", "SNAP", "Snap to the grid's steps (F9)"],
    ["ortho", "ORTHO", "Only across and up (F8; hold Shift for the other way)"],
    ["polar", "POLAR", "Polar tracking: angles snap to steps (F10)"],
    ["osnap", "OSNAP", "Object snaps: ends, middles, centres... (F3; right click for which)"],
    ["lwt", "LWT", "Show lineweights"],
    ["dyn", "DYN", "Lengths and angles by the pointer"],
  ];
  const toggleEls = new Map<keyof Aids, HTMLButtonElement>();
  for (const [k, label, t] of toggles) {
    const b = el("button", "d2-toggle no-tr", label);
    b.title = tr(t);
    b.addEventListener("click", () => ((aids = { ...aids, [k]: !aids[k] }), saveAids(), refreshStatus(), renderAll()));
    b.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      aidsMenu(k, e.clientX, e.clientY);
    });
    toggleEls.set(k, b);
    status.append(b);
  }
  const aidsSet = el("button", "d2-toggle", "⚙");
  aidsSet.title = "Grid, snap, polar and object snap settings";
  aidsSet.addEventListener("click", (e) => aidsMenu("grid", e.clientX, e.clientY));
  status.append(aidsSet);

  // The command line, on the bar at the bottom: idle until clicked (keys go to the drawing till then); a tool's name,
  // a point, a size or an option typed and Enter - and what was said lately above it while it is in use.
  const cmdWrap = el("label", "d2-cmd");
  const cmdIn = el("input", "d2-cmd-in no-tr");
  cmdIn.spellcheck = false;
  cmdIn.autocomplete = "off";
  cmdIn.setAttribute("autocapitalize", "off");
  cmdWrap.append(el("span", "d2-cmd-mark no-tr", ">_"), cmdIn);
  const cmdLog = el("div", "d2-cmd-log no-tr");
  cmdLog.hidden = true;
  const said: string[] = [];
  const cmdPlace = () => {
    cmdIn.placeholder = pending ? `${trPrompt(pending.prompt)}` : tr("Type a command (click here first)");
  };
  const cmdHistory = () => {
    cmdLog.replaceChildren(...said.slice(-12).map((m) => el("div", "d2-cmd-row", m)));
    // (Above the question's bar when one is asked: its option buttons stay in sight - the list went over them.)
    const all = back.getBoundingClientRect();
    const ask = !askBar.hidden && askBar.getClientRects().length ? askBar.getBoundingClientRect() : null;
    cmdLog.style.bottom = ask && ask.height ? `${Math.max(36, all.bottom - ask.top + 6)}px` : "";
    cmdLog.scrollTop = cmdLog.scrollHeight;
  };
  // What is typed brings a list of what fits, over the line: the options of the question being asked, then the
  // commands - by name and short name, the best first (see suggest). The arrows move in it, Tab or Enter takes the
  // one lit, a click takes any; Esc puts the list away and leaves the tool at work.
  interface Sug {
    /** A command's name, or "" for an option of the question. */
    name: string;
    title: string;
    short: string;
    label: string;
    svg: string;
    run: () => void;
  }
  const cmdSug = el("div", "d2-cmd-sug no-tr");
  cmdSug.hidden = true;
  cmdSug.setAttribute("role", "listbox");
  let sugs: Sug[] = [];
  let sugAt = 0;
  /** An arrow has moved in the list: Enter then takes the one lit, whatever was typed. */
  let sugMoved = false;
  /** Where in what was typed before the arrows are (-1: not looking through it). */
  let typedAt = -1;
  /** A word, not a point or a number (those are never a command's name). */
  const wordy = (t: string) => /^[_.']*\p{L}[\p{L}\p{N}_-]*$/u.test(t);
  const askedWords = (): string[] => (pending && "o" in pending && pending.o && "keywords" in pending.o ? (pending.o.keywords ?? []) : []);
  /** A tool's name is taken where a tool may begin: with none at work, or one that waits for a point or objects. */
  const toolsFit = () => !pending || pending.kind === "point" || pending.kind === "pick" || pending.kind === "select" || pending.kind === "side";
  const sugsFor = (typed: string): Sug[] => {
    const t = typed.trim();
    if (!t || !wordy(t) || pending?.kind === "text") return [];
    const out: Sug[] = [];
    const kws = askedWords();
    const best = keyword(t, kws);
    const lower = t.toLowerCase();
    for (const k of [...(best ? [best] : []), ...kws.filter((x) => x !== best && (x.toLowerCase().startsWith(lower) || kwLabel(x).toLowerCase().startsWith(lower)))])
      out.push({ name: "", title: kwLabel(k), short: kwKey(k, kws), label: tr("option"), svg: "", run: () => answerKeyword(k) });
    const options = out.length;
    if (toolsFit())
      for (const c of suggest(t, 8, { recent: recentCommands, label: (x) => tr(x.label) }))
        out.push({
          name: c.name,
          title: c.name,
          short: c.aliases.join(" "),
          label: tr(c.label),
          svg: LAYER_ICONS[c.name] ?? MORE_ICONS[c.name] ?? icons[ICON[c.name] ?? "pointer"] ?? "",
          run: () => {
            // (One at work gives way first, as when its name is typed whole.)
            if (running) {
              void cancel();
              window.setTimeout(() => void runCommand(c), 0);
            } else void runCommand(c);
          },
        });
    // The first row is what Enter does: where the word is no option as it stands but a tool's very name, that tool
    // comes before the options that only begin with it.
    if (!best && options && out[options]?.name && out[options].name === findCommand(t)?.name) out.unshift(...out.splice(options, 1));
    return out;
  };
  const drawSugs = () => {
    cmdSug.replaceChildren(
      ...sugs.map((x, i) => {
        const b = el("button", `d2-sug-row${i === sugAt ? " on" : ""}${x.name ? "" : " opt"}`);
        b.type = "button";
        b.setAttribute("role", "option");
        b.setAttribute("aria-selected", String(i === sugAt));
        if (x.name) b.dataset.name = x.name;
        const ico = el("span", "d2-sug-ico");
        ico.innerHTML = x.svg;
        b.append(ico, el("span", "d2-sug-name", x.title), el("span", "d2-sug-short", x.short), el("span", "d2-sug-label", x.label));
        // (The line keeps the keys: a press on a row does not take them away.)
        b.addEventListener("pointerdown", (e) => e.preventDefault());
        b.addEventListener("click", () => takeSug(x));
        return b;
      }),
    );
    cmdSug.hidden = !sugs.length;
    if (sugs.length) {
      // Over the line, as wide as it (never narrower than a row needs), and inside the screen.
      const at = cmdWrap.getBoundingClientRect();
      const all = back.getBoundingClientRect();
      const w = Math.min(Math.max(at.width, 320), all.width - 12);
      cmdSug.style.width = `${w}px`;
      cmdSug.style.left = `${Math.max(6, Math.min(at.left - all.left, all.width - w - 6))}px`;
      cmdSug.style.bottom = `${all.bottom - at.top + 6}px`;
      cmdSug.style.maxHeight = `${Math.max(90, Math.min(340, at.top - all.top - 70))}px`;
      cmdSug.children[sugAt]?.scrollIntoView({ block: "nearest" });
    }
    // (What was said lately gives its place to the list, and has it back when the list goes.)
    cmdLog.hidden = !!sugs.length || !said.length || document.activeElement !== cmdIn;
  };
  const showSugs = () => {
    sugs = sugsFor(cmdIn.value);
    sugAt = 0;
    sugMoved = false;
    drawSugs();
  };
  const hideSugs = () => {
    sugs = [];
    sugMoved = false;
    drawSugs();
  };
  const afterLine = () => window.setTimeout(() => (cmdPlace(), cmdHistory(), (cmdLog.hidden = !said.length || !!sugs.length || document.activeElement !== cmdIn)), 0);
  const remember = (t: string) => {
    if (t.trim() && typedLines[typedLines.length - 1] !== t.trim()) typedLines.push(t.trim());
    if (typedLines.length > 60) typedLines.shift();
    typedAt = -1;
  };
  const takeSug = (x: Sug) => {
    const word = x.name || x.title;
    cmdIn.value = "";
    hideSugs();
    said.push(`> ${word}`);
    remember(x.name || "");
    x.run();
    afterLine();
    cmdIn.focus({ preventScroll: true });
  };
  /** Is what was typed understood as it stands (a command's name or short name, an option, "all" while picking)? */
  const asTyped = (t: string): boolean => !!findCommand(t) || !!keyword(t, askedWords()) || (pending?.kind === "select" && t.trim().toLowerCase() === "all");
  cmdIn.addEventListener("input", () => ((typedAt = -1), showSugs()));
  cmdIn.addEventListener("focus", () => (cmdHistory(), cmdPlace(), showSugs()));
  cmdIn.addEventListener("blur", () => window.setTimeout(() => document.activeElement !== cmdIn && ((cmdLog.hidden = true), hideSugs()), 120));
  cmdIn.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      // The list first: it goes, with what was typed - the tool stays at work and the line keeps the keys.
      if (sugs.length) {
        cmdIn.value = "";
        typedAt = -1;
        return hideSugs();
      }
      cmdIn.value = "";
      if (running) void cancel();
      return cmdIn.blur();
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const up = e.key === "ArrowUp";
      // An empty line (or one being looked through): what was typed before, the latest first.
      if ((!cmdIn.value || typedAt >= 0) && typedLines.length) {
        e.preventDefault();
        typedAt = typedAt < 0 ? (up ? typedLines.length - 1 : -1) : typedAt + (up ? -1 : 1);
        if (typedAt >= typedLines.length) typedAt = -1;
        if (typedAt < -1 || (up && typedAt === -1)) typedAt = 0;
        cmdIn.value = typedAt < 0 ? "" : typedLines[typedAt];
        const keep = typedAt;
        showSugs();
        typedAt = keep;
        return;
      }
      if (sugs.length) {
        e.preventDefault();
        sugAt = (sugAt + (up ? sugs.length - 1 : 1)) % sugs.length;
        sugMoved = true;
        drawSugs();
      }
      return;
    }
    if (e.key === "Tab" && sugs.length) {
      e.preventDefault();
      return takeSug(sugs[sugAt]);
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const t = cmdIn.value;
      // The one lit by the arrows; else what was typed, when that is understood as it stands; else the first that fits.
      if (sugs.length && (sugMoved || !asTyped(t))) return takeSug(sugs[sugAt]);
      cmdIn.value = "";
      hideSugs();
      said.push(`> ${t}`);
      remember(t);
      enter(t);
      afterLine();
    }
  });
  const showCmd = () => (cmdWrap.hidden = !!aids.noCmd);
  status.insertBefore(cmdWrap, status.children[1] ?? null);
  showCmd();
  back.append(bar, ribbon, work, status, cmdLog, cmdSug);
  document.body.append(back);
  document.body.classList.add("d2-on");

  // ---- Camera: the middle of the view (drawing units), px per unit.
  const cam = { cx: 0, cy: 0, k: 4 };
  let W = 800;
  let H = 600;
  const toScreen = (p: V2): V2 => [(p[0] - cam.cx) * cam.k + W / 2, H / 2 - (p[1] - cam.cy) * cam.k];
  const toWorld = (x: number, y: number): V2 => [(x - W / 2) / cam.k + cam.cx, (H / 2 - y) / cam.k + cam.cy];
  const local = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = svg.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const prevViews: (typeof cam)[] = [];
  const fitBox = (b: [V2, V2] | null, margin = 0.08) => {
    if (!b) return;
    prevViews.push({ ...cam });
    const w = Math.max(b[1][0] - b[0][0], 1e-6);
    const h = Math.max(b[1][1] - b[0][1], 1e-6);
    cam.cx = (b[0][0] + b[1][0]) / 2;
    cam.cy = (b[0][1] + b[1][1]) / 2;
    cam.k = Math.min(W / (w * (1 + 2 * margin)), H / (h * (1 + 2 * margin)));
    if (!Number.isFinite(cam.k) || cam.k <= 0) cam.k = 4;
    renderAll();
  };
  const zoomExtents = () => fitBox(extents(doc()) ?? [[-50, -30], [150, 100]]);
  const zoomAt = (sx: number, sy: number, f: number) => {
    const p = toWorld(sx, sy);
    cam.k = Math.min(1e6, Math.max(1e-6, cam.k * f));
    const q = toWorld(sx, sy);
    cam.cx += p[0] - q[0];
    cam.cy += p[1] - q[1];
    renderView();
  };

  // ---- State
  let selection = new Set<string>();
  /** The objects picked with these: the rest of each one's group (a group that is selectable). */
  const withGroups = (ids: Iterable<string>): string[] => {
    const d = doc();
    const out = new Set(ids);
    const gs = new Set<string>();
    for (const e of d.ents) if (out.has(e.id) && e.group && d.groups?.[e.group]?.selectable !== false) gs.add(e.group);
    if (gs.size) for (const e of d.ents) if (e.group && gs.has(e.group) && !locked(e)) out.add(e.id);
    return [...out];
  };
  let hover: string | null = null;
  let cursor: V2 = [0, 0];
  let cursorPx: [number, number] = [0, 0];
  let snapNow: Snap | null = null;
  let track: { from: V2; ang: number } | null = null;
  let windowSel: { a: [number, number]; b: [number, number] } | null = null;
  let hotGrip: { id: string; i: number; from: V2 } | null = null;
  let lastCommand: CommandDef | null = null;
  const mem: Record<string, unknown> = {};
  /** Picks of the running command's "select objects". */
  let picking = new Set<string>();
  /** A path being dragged across the drawing for the running command (TRIM's scissors): its points so far. */
  let fence: V2[] | null = null;
  /** Shift held (a pick with Shift does the other thing: TRIM extends, EXTEND trims). */
  let shiftDown = false;
  /** Points tracked for extension snaps (the ends hovered lately). */
  let acquired: V2[] = [];

  /** What a pick may ask for (with or without a path dragged). */
  type PickOpts = NonNullable<Parameters<Ask["pick"]>[1]> & { fence?: (path: V2[], shift: boolean) => Ent2D[] };
  /** What the command is waiting for. */
  type Pending =
    | { kind: "point"; prompt: string; o: Parameters<Ask["point"]>[1]; resolve: (v: V2 | string | null) => void }
    | { kind: "select"; prompt: string; o: Parameters<Ask["select"]>[1]; resolve: (v: Ent2D[]) => void }
    | { kind: "pick"; prompt: string; o: PickOpts | undefined; resolve: (v: Picked | Fenced | string | null) => void }
    | { kind: "side"; prompt: string; o: Parameters<Ask["side"]>[1]; value: number; resolve: (v: { p: V2; value: number } | string | null) => void }
    | { kind: "num"; prompt: string; o: Parameters<Ask["num"]>[1]; resolve: (v: number | string | null) => void }
    | { kind: "text"; prompt: string; o: Parameters<Ask["text"]>[1]; resolve: (v: string | null) => void };
  let pending: Pending | null = null;
  let rejectNow: ((e: Error) => void) | null = null;
  let running: CommandDef | null = null;

  const say = (msg: string, cls = "") => {
    // (What was answered isn't said again: it's on the drawing.)
    said.push(tr(msg));
    if (said.length > 200) said.splice(0, said.length - 200);
    if (!cmdLog.hidden) cmdHistory();
    if (cls === "d2-echo") return;
    const r = el("div", `d2-msg ${cls}`);
    r.textContent = tr(msg);
    r.title = tr("Click to close");
    r.addEventListener("click", () => r.remove());
    msgs.append(r);
    while (msgs.childElementCount > 4) msgs.firstElementChild?.remove();
    const ms = cls === "d2-err" ? 7000 : cls === "d2-muted" ? 3500 : 15000;
    window.setTimeout(() => (r.classList.add("gone"), window.setTimeout(() => r.remove(), 400)), ms);
  };
  /** A keyword answers when typed whole, by its capital letters (pAth: A), or by its first letter when no other has it. */
  const keyword = (typed: string, kws: string[] | undefined): string | null => {
    if (!kws?.length) return null;
    const t = typed.trim().toLowerCase();
    if (!t) return null;
    for (const k of kws) if (k.toLowerCase() === t || kwLabel(k).toLowerCase() === t) return k;
    // (Typed in the app's language: the start of a keyword's own name there.)
    const own = kws.filter((k) => kwLabel(k).toLowerCase().startsWith(t) && kwLabel(k) !== k);
    if (own.length === 1 && t.length >= 2) return own[0];
    for (const k of kws) {
      const caps = k.replace(/[^A-Z0-9]/g, "").toLowerCase();
      if (caps && caps === t && /[a-z]/.test(k.slice(1))) return k;
    }
    const first = kws.filter((k) => k[0].toLowerCase() === t);
    if (first.length === 1 && t.length === 1) return first[0];
    // (One letter in the app's language: the only option whose name there begins with it - where the letter is no
    // other option's own. "z" while Line asks is Zamknij, not the tool whose short name Z is: an option of the tool
    // at work comes before another tool.)
    if (t.length === 1 && own.length === 1 && !kws.some((k) => k !== own[0] && (k[0].toLowerCase() === t || k.replace(/[^A-Z0-9]/g, "").toLowerCase() === t))) return own[0];
    for (const k of kws) if (k.toLowerCase().startsWith(t)) return k;
    return null;
  };
  let hintNow: string | null = null;
  /** What Enter does now, as a button's words (null: nothing to finish). */
  const doneWord = (): string | null => {
    const p = pending;
    if (!p) return null;
    if (p.kind === "point") return p.o?.none ? "Done" : null;
    if (p.kind === "select") return "Done";
    if (p.kind === "pick") return "Done";
    if (p.kind === "side") return "OK";
    if (p.kind === "num") return p.o?.def !== undefined ? `${tr("Keep")} ${dynFormat(p.o.angle ? (p.o.def * 180) / Math.PI : p.o.def)}` : null;
    return null;
  };
  const showPrompt = () => {
    closeFinder();
    cmdPlace();
    resetDyn();
    askBtns.replaceChildren();
    if (!pending) {
      askBar.hidden = true;
      return;
    }
    askBar.hidden = false;
    askText.textContent = trPrompt(pending.prompt);
    // (The tool's name before its question - unless the question begins with it.)
    askTool.textContent = running && !askText.textContent.startsWith(tr(running.label)) ? tr(running.label) : "";
    askHint.textContent = hintNow ? tr(hintNow) : "";
    askHint.hidden = !hintNow;
    const kws = "o" in pending && pending.o && "keywords" in pending.o ? pending.o.keywords : undefined;
    /** A small button with the key that does the same beside its words. */
    const chip = (cls: string, words: string, key: string, run: () => void) => {
      const b = el("button", `d2-kw no-tr ${cls}`);
      b.append(el("span", "d2-kw-t no-tr", words));
      if (key) b.append(el("kbd", "d2-kw-k no-tr", key));
      b.addEventListener("click", run);
      askBtns.append(b);
      return b;
    };
    for (const k of kws ?? []) chip("", kwLabel(k), kwKey(k, kws ?? []), () => answerKeyword(k));
    if (pending.kind === "text" && !pending.o?.multiline) {
      const p = pending;
      const i = el("input", "d2-ask-in no-tr");
      i.value = p.o?.def ?? "";
      i.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Enter") {
          e.preventDefault();
          if (pending !== p) return;
          pending = null;
          p.resolve(i.value.length ? i.value : null);
        }
        if (e.key === "Escape") cancel();
      });
      askBtns.prepend(i);
      window.setTimeout(() => (i.focus(), i.select()), 0);
    }
    const done = doneWord();
    if (done) chip("d2-done", tr(done), "Enter", () => enter("")).title = tr("Enter, a right click or a double click");
    chip("d2-cancel", tr("Cancel"), "Esc", () => cancel());
    if (pending.kind === "text" && pending.o?.multiline) void multiText();
  };
  const answerKeyword = (k: string): void => {
    if (tent) {
      // Undo: the point asked about isn't put down - only it (Undo went on to take the point before it away too, two
      // points for one Undo); anything else (Close, Arc…) comes after it.
      if (/^undo$/i.test(k)) return void (resetDyn(), renderOverlay());
      else {
        settleTent();
        return void window.setTimeout(() => {
          const q = pending;
          const kws = q && "o" in q && q.o && "keywords" in q.o ? q.o.keywords ?? [] : [];
          if (kws.includes(k)) answerKeyword(k);
        }, 0);
      }
    }
    const p = pending;
    if (!p) return;
    pending = null;
    say(`${trPrompt(p.prompt)}: ${kwLabel(k)}`, "d2-echo");
    if (p.kind === "point" || p.kind === "pick" || p.kind === "num" || p.kind === "side") (p.resolve as (v: string) => void)(k);
  };

  const ask: Ask = {
    point: (prompt, o) => new Promise((resolve) => ((pending = { kind: "point", prompt, o, resolve }), showPrompt(), renderOverlay())),
    select: (prompt, o) =>
      new Promise((resolve) => {
        picking = new Set();
        pending = { kind: "select", prompt, o, resolve };
        showPrompt();
        renderBody();
      }),
    pick: ((prompt: string, o?: PickOpts) => new Promise<Picked | Fenced | string | null>((resolve) => ((pending = { kind: "pick", prompt, o, resolve }), (fence = null), showPrompt(), renderOverlay()))) as Ask["pick"],
    side: (prompt, o) =>
      new Promise((resolve) => {
        pending = { kind: "side", prompt, o, value: o.def, resolve };
        showPrompt();
        openSide();
        renderOverlay();
      }),
    num: (prompt, o) => new Promise((resolve) => ((pending = { kind: "num", prompt, o, resolve }), showPrompt(), renderOverlay())),
    text: (prompt, o) => new Promise((resolve) => ((pending = { kind: "text", prompt, o, resolve }), showPrompt(), renderOverlay())),
  };
  // A text of several lines: typed in a box of its own.
  const multiText = async () => {
    const p = pending;
    if (!p || p.kind !== "text") return;
    const box = el("div", "d2-mtext");
    const ta = el("textarea", "d2-mtext-area");
    ta.value = p.o?.def ?? "";
    const ok = el("button", "text-btn primary", "OK");
    const no = el("button", "text-btn", "Cancel");
    const row = el("div", "d2-mtext-row");
    row.append(no, ok);
    box.append(el("div", "d2-mtext-title", p.prompt), ta, row);
    stage.append(box);
    setTimeout(() => ta.focus(), 0);
    const finish = (v: string | null) => {
      box.remove();
      if (pending !== p) return;
      pending = null;
      p.resolve(v);
    };
    ok.addEventListener("click", () => finish(ta.value));
    no.addEventListener("click", () => finish(null));
    ta.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) finish(ta.value);
      if (e.key === "Escape") finish(null);
    });
  };

  const like = (): Pick<Ent2D, "layer" | "color" | "linetype" | "lineweight"> => {
    // Drawing construction lines: on their own layer (made again if it was deleted).
    if (mem.consMode && doc().layers.some((l) => l.name === CONSTRUCTION_LAYER)) return { layer: CONSTRUCTION_LAYER };
    const o: Pick<Ent2D, "layer" | "color" | "linetype" | "lineweight"> = { layer: doc().current };
    const nc = mem.newColor as string | undefined;
    const nl = mem.newLt as Linetype2D | undefined;
    const nw = mem.newLw as number | undefined;
    if (nc) o.color = nc;
    if (nl) o.linetype = nl;
    if (nw !== undefined) o.lineweight = nw;
    return o;
  };

  const ctx: Ctx = {
    ask,
    d: doc,
    commit: (fn) => commit(fn),
    say: (m) => say(m),
    like,
    pxSize: () => 1 / cam.k,
    // (Kept as the slider in Settings keeps it: the same store, so that window shows it and a reload finds it.)
    setting: (key, value) => {
      if (value !== undefined) settings.set(key, value);
      return Number(settings.value[key]);
    },
    preselected: () => {
      const d = doc();
      const out = d.ents.filter((e) => selection.has(e.id));
      selection = new Set();
      renderBody();
      return out;
    },
    setSelection: (ids) => ((selection = new Set(ids)), renderAll()),
    mem,
    view: (what, box) => {
      if (what === "extents" || what === "all") zoomExtents();
      else if (what === "window" && box) fitBox([[Math.min(box[0][0], box[1][0]), Math.min(box[0][1], box[1][1])], [Math.max(box[0][0], box[1][0]), Math.max(box[0][1], box[1][1])]], 0);
      else if (what === "previous") {
        const v = prevViews.pop();
        if (v) Object.assign(cam, v), renderAll();
      } else if (what === "in") zoomAt(W / 2, H / 2, 1.5);
      else if (what === "out") zoomAt(W / 2, H / 2, 1 / 1.5);
    },
    open: (what) => openThing(what),
    blockForm: (o) => blockForm(o),
    pickBlock: (names, now) => pickBlock(names, now),
  };

  // ---- Blocks: the window that makes one, and the one that picks one to put in - each drawn small.
  /** Objects drawn small (an SVG `size` px across), fitted with a margin. */
  const thumb = (ents: Ent2D[], size: number): string => {
    const d = doc();
    const ex = extents({ ...d, ents });
    if (!ex) return `<svg class="d2-thumb" viewBox="0 0 10 10" width="${size}" height="${size}"></svg>`;
    const w = Math.max(ex[1][0] - ex[0][0], 1e-6);
    const h = Math.max(ex[1][1] - ex[0][1], 1e-6);
    const m = Math.max(w, h) * 0.08;
    const k = size / (Math.max(w, h) + 2 * m);
    const body = ents.map((e) => entSVG(e, d, { ...look(), lineweights: false, picked: new Set(), px: k })).join("");
    return `<svg class="d2-thumb" viewBox="${ex[0][0] - m} ${-ex[1][1] - m} ${w + 2 * m} ${h + 2 * m}" width="${size}" height="${size}"><g transform="scale(1 -1)">${body}</g></svg>`;
  };
  /** A window over the drawing: Enter takes it, Esc (or the cross) drops it. */
  const modal = (title: string, fill: (box: HTMLElement, done: (ok: boolean) => void) => void): Promise<boolean> =>
    new Promise((resolve) => {
      const shade = el("div", "d2-modal-back");
      const box = el("div", "d2-modal");
      const head = el("div", "d2-modal-head");
      const x = el("button", "bim-close");
      x.innerHTML = icons.close;
      head.append(el("div", "d2-modal-title", title), x);
      const inner = el("div", "d2-modal-body");
      box.append(head, inner);
      shade.append(box);
      back.append(shade);
      let over = false;
      const done = (ok: boolean) => {
        if (over) return;
        over = true;
        shade.remove();
        resolve(ok);
      };
      x.addEventListener("click", () => done(false));
      shade.addEventListener("pointerdown", (e) => e.target === shade && done(false));
      box.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Escape") done(false);
        if (e.key === "Enter" && !(e.target instanceof HTMLTextAreaElement)) done(true);
      });
      fill(inner, done);
      // (Its keys its own even with no box to type in - Insert's tiles: Esc went past it, and the window stayed.)
      box.tabIndex = -1;
      setTimeout(() => !box.contains(document.activeElement) && box.focus({ preventScroll: true }), 0);
    });
  const blockForm: NonNullable<Ctx["blockForm"]> = async (o) => {
    let after: "block" | "keep" | "delete" = (mem.blockAfter as typeof after) ?? "block";
    const name = el("input", "d2-modal-in no-tr");
    name.value = o.name;
    name.spellcheck = false;
    const ok = await modal(tr("Make a block"), (box, done) => {
      const top = el("div", "d2-block-top");
      const pv = el("div", "d2-block-pv");
      pv.innerHTML = thumb(o.ents, 132);
      const right = el("div", "d2-block-fields");
      const nl = el("label", "d2-modal-row");
      nl.append(el("span", "", "Name"), name);
      const warn = el("div", "d2-modal-warn", "A block by this name is there already: it will be made again, and every copy of it changes.");
      const check = () => (warn.hidden = !o.names.includes(name.value.trim()));
      name.addEventListener("input", check);
      check();
      right.append(nl, warn, el("div", "d2-modal-note no-tr", `${tr(`${o.ents.length} objects`)} · ${tr("Base point")}: ${dynFormat(Math.round(o.base[0] * 100) / 100)}, ${dynFormat(Math.round(o.base[1] * 100) / 100)}`));
      top.append(pv, right);
      const opts = el("div", "d2-block-after");
      opts.append(el("div", "d2-modal-sub", "The objects picked:"));
      for (const [k, label] of [["block", "Turn them into the block"], ["keep", "Leave them as they are"], ["delete", "Delete them"]] as const) {
        const r = el("label", "d2-modal-radio");
        const i = el("input", "");
        i.type = "radio";
        i.name = "d2-block-after";
        i.checked = after === k;
        i.addEventListener("change", () => (after = k));
        r.append(i, el("span", "", label));
        opts.append(r);
      }
      const foot = el("div", "d2-modal-foot");
      const cancelB = el("button", "text-btn", "Cancel");
      cancelB.addEventListener("click", () => done(false));
      const okB = el("button", "text-btn primary", "Make the block");
      okB.addEventListener("click", () => done(true));
      foot.append(cancelB, okB);
      box.append(top, opts, foot);
      window.setTimeout(() => (name.focus(), name.select()), 0);
    });
    if (!ok || !name.value.trim()) return null;
    mem.blockAfter = after;
    return { name: name.value.trim(), after };
  };
  const pickBlock: NonNullable<Ctx["pickBlock"]> = async (names, now) => {
    let got: string | null = null;
    const d = doc();
    const ok = await modal(tr("Insert block"), (box, done) => {
      const grid = el("div", "d2-block-grid");
      for (const n of names) {
        const t = el("button", `d2-block-tile${n === now ? " on" : ""}`);
        t.innerHTML = thumb(d.blocks[n].ents, 88);
        t.append(el("span", "no-tr", n));
        t.title = `${n} (${tr(`${d.blocks[n].ents.length} objects`)})`;
        t.addEventListener("click", () => ((got = n), done(true)));
        grid.append(t);
      }
      box.append(el("div", "d2-modal-sub", "Pick the block to put in (then where it goes: S scale, R turn):"), grid);
    });
    return ok ? (got ?? now ?? names[0]) : null;
  };

  /** A command run: its prompts on the command line until it ends (or Esc). */
  const runCommand = async (def: CommandDef) => {
    if (running) cancel();
    // (A command that only opens something runs beside the one running.)
    running = def;
    lastCommand = ["UNDO", "REDO", "PROPERTIES", "LAYER", "PLOT", "SELECTALL"].includes(def.name) ? lastCommand : def;
    // (The command line's list puts what was used lately first among those that fit alike.)
    recentCommands.splice(0, recentCommands.length, def.name, ...recentCommands.filter((n) => n !== def.name).slice(0, 29));
    showHint(def.hint);
    hotGrip = null;
    // (A window half-dragged before the tool: dropped - the next click is the tool's.)
    windowSel = null;
    tapWindow = null;
    highlightTool(def.name);
    if (palOpen("props") && !selection.size) renderProps();
    let ended = false;
    try {
      await new Promise<void>((resolve, reject) => {
        rejectNow = reject;
        def.run(ctx).then(resolve, reject);
      });
      ended = true;
    } catch (e) {
      if (!(e instanceof Cancel)) {
        console.error(e);
        say(`${tr("Something went wrong:")} ${(e as Error).message}`, "d2-err");
      }
    } finally {
      if (running === def) {
        running = null;
        pending = null;
        rejectNow = null;
        picking = new Set();
        showPrompt();
        highlightTool(null);
        showHint(null);
        if (palOpen("props") && !selection.size) renderProps();
        renderAll();
      }
    }
    // A drawing tool stays on for the next shape (Esc, or Enter at its first point, puts it away).
    if (ended && STICKY.has(def.name) && !running && document.body.contains(back)) void runCommand(def);
  };
  const cancel = () => {
    const r = rejectNow;
    pending = null;
    rejectNow = null;
    running = null;
    picking = new Set();
    showPrompt();
    highlightTool(null);
    showHint(null);
    r?.(new Cancel());
    renderAll();
  };
  /**
   * Esc while drawing: the point clicked kept (the shape it ends is made), what was half typed dropped, and the tool
   * put away - in one press. (The point put down lets the command go on to its next question first; then it is called off.)
   */
  const endTool = () => {
    if (tent) settleTent();
    else resetDyn();
    setTimeout(() => {
      if (running) cancel();
      renderOverlay();
    }, 0);
  };
  /** Enter: the command line's answer, or done, or the last command again. */
  const enter = (typed: string): void => {
    const t = typed.trim();
    // Done while a size is asked: the point first, then Done.
    if (tent && !t) {
      settleTent();
      return void window.setTimeout(() => enter(""), 0);
    }
    if (!pending) {
      if (!t) {
        if (lastCommand && !running) void runCommand(lastCommand);
        return;
      }
      const def = findCommand(t);
      if (!def) return say(`${tr("Unknown command")} "${t}"`, "d2-err");
      return void runCommand(def);
    }
    const p = pending;
    const kws = "o" in p && p.o && "keywords" in p.o ? p.o.keywords : undefined;
    const kw = keyword(t, kws);
    if (kw) return answerKeyword(kw);
    const echo = (v: string) => say(`${trPrompt(p.prompt)}: ${v}`, "d2-echo");
    // Picking objects, and a tool's name typed: that tool instead.
    if ((p.kind === "pick" || p.kind === "select" || p.kind === "side") && t) {
      const other = findCommand(t);
      if (other) {
        void cancel();
        return void window.setTimeout(() => void runCommand(other), 0);
      }
    }
    if (p.kind === "text") {
      pending = null;
      echo(t);
      return p.resolve(typed.length ? typed : null);
    }
    if (p.kind === "point") {
      if (!t) {
        pending = null;
        return p.resolve(null);
      }
      const base = p.o?.base ?? lastPoint;
      const pt = parsePoint(t, base ?? null, cursor);
      // A tool's name instead (a tool that starts again was waiting for its next shape): that tool, then.
      const other = !pt ? findCommand(t) : null;
      if (other) {
        void cancel();
        return void window.setTimeout(() => void runCommand(other), 0);
      }
      if (!pt) return say("Type a point: x,y  @dx,dy  @distance<angle  or a distance", "d2-err");
      pending = null;
      echo(t);
      lastPoint = pt;
      return p.resolve(pt);
    }
    if (p.kind === "num") {
      if (!t) {
        pending = null;
        return p.resolve(null);
      }
      const v = Number(t.replace(",", "."));
      if (!Number.isFinite(v)) return say("Type a number", "d2-err");
      pending = null;
      echo(t);
      return p.resolve(p.o?.angle ? (v * Math.PI) / 180 : v);
    }
    if (p.kind === "select") {
      if (t.toLowerCase() === "all") {
        const filt = p.o?.filter ?? (() => true);
        for (const e of doc().ents) if (shown(e, doc()) && filt(e)) picking.add(e.id);
        renderBody();
        return say(`${picking.size} ${tr("found")}`);
      }
      pending = null;
      const d = doc();
      const out = d.ents.filter((e) => picking.has(e.id));
      picking = new Set();
      echo(`${out.length}`);
      return p.resolve(out);
    }
    if (p.kind === "pick") {
      pending = null;
      return p.resolve(null);
    }
    if (p.kind === "side") {
      // A number typed: the distance (the side still to be shown); a point typed: there; nothing: where the pointer is.
      if (t && p.o.value !== false && !/[,@<#]/.test(t)) {
        const v = dynNumber(t);
        if (v === null) return say("Type a number", "d2-err");
        p.value = v;
        dynA.i.value = dynFormat(v);
        echo(t);
        return renderOverlay();
      }
      const pt = t ? parsePoint(t, lastPoint, cursor) : cursor;
      if (!pt) return say("Type a point: x,y  @dx,dy  @distance<angle  or a distance", "d2-err");
      return resolveSide(pt);
    }
  };
  let lastPoint: V2 | null = null;
  /** A point with a number beside it given: the point, and the number as the box has it. */
  const resolveSide = (pt: V2) => {
    const p = pending;
    if (p?.kind !== "side") return;
    pending = null;
    lastPoint = pt;
    const value = p.value;
    resetDyn();
    p.resolve({ p: pt, value });
  };
  /** Its box: in use from the start, the value in it selected - typed over or left as it is. */
  const openSide = () => {
    const p = pending;
    if (p?.kind !== "side" || p.o.value === false) return;
    dynA.w.hidden = false;
    dynA.w.classList.remove("typing", "bad", "held");
    dynA.i.value = dynFormat(p.value);
    // (After the press that started the tool has had its click: the focus stays in the box.)
    window.setTimeout(() => {
      if (pending !== p) return;
      dynFocus = "a";
      dynA.w.classList.add("on");
      dynA.i.focus({ preventScroll: true });
      dynA.i.select();
      openNumpad(dynA.i);
    }, 0);
  };

  // ---- The sizes by the pointer: what is typed into a box holds, the pointer gives the rest.
  let dynLocks: DynLocks = {};
  let dynFocus: "a" | "b" | null = null;
  const dynMode = (): DynMode | null => {
    if (pending?.kind === "point" && pending.o?.free) return null;
    if (pending?.kind === "point") return pending.o?.base ? (pending.o.size === "wh" || pending.o.size === "wh2" ? "wh" : "polar") : "xy";
    if (pending?.kind === "num") return "num";
    return null;
  };
  const dynBase = (): V2 | null => (pending?.kind === "point" || pending?.kind === "num" ? (pending.o?.base ?? null) : null);
  const dynTurn = (): number => (pending?.kind === "point" ? (pending.o?.turn ?? 0) : 0);
  /** (A rectangle from its centre: its width and height are twice the way to the corner.) */
  const dynK = (): number => (pending?.kind === "point" && pending.o?.size === "wh2" ? 2 : 1);
  const dynOf = (w: "a" | "b") => (w === "a" ? dynA : dynB);
  /**
   * A point clicked with a size to it (a line's end, a rectangle's other corner, a radius): put there for now, and
   * its sizes asked in turn - the length (width) in a box, the value selected and the number pad open; Enter takes
   * it and moves to the angle (height); Enter there puts the point down. A click elsewhere (or Esc) keeps it as it
   * was clicked, and that click goes on as the next one.
   */
  let tent: { at: V2; box: "a" | "b" } | null = null;
  /** The values held, with what is being typed counted at once. */
  const locksNow = (): DynLocks => {
    const l = { ...dynLocks };
    if (dynFocus) {
      const t = dynOf(dynFocus).i.value;
      const v = dynNumber(t);
      if (v !== null) l[dynFocus] = v;
      else if (!t.trim()) delete l[dynFocus];
    }
    return l;
  };
  const dynHeld = () => Object.keys(locksNow()).length > 0;
  /** Where a point goes with the pointer at q: as the boxes hold it. */
  const placed = (q: V2): V2 => {
    const m = dynMode();
    const src = tent?.at ?? q;
    return m && m !== "num" && dynHeld() ? dynPoint(m, src, locksNow(), dynBase(), dynTurn(), dynK()) : src;
  };
  const resetDyn = () => {
    dynLocks = {};
    dynFocus = null;
    tent = null;
    askBtns.querySelectorAll(".d2-kw-tent").forEach((b) => b.remove());
    for (const b of [dynA, dynB]) {
      b.i.value = "";
      b.w.classList.remove("on", "held", "bad", "typing");
      if (document.activeElement === b.i) b.i.blur();
      closeNumpadOn(b.i);
    }
  };
  /** Sizes are asked after a click here: a point with one before it (or a number from one), the boxes on. */
  // (Not where the tool says the point is just where it is clicked - a dimension's second point, a cloud's corners:
  // a size was asked there all the same, in a box that could not be answered, and the tool stood still.)
  const tentOK = (): boolean => !!aids.dyn && ((pending?.kind === "point" && !pending.o?.free) || pending?.kind === "num") && !!pending.o?.base;
  /** The box of the size asked now: its value selected (typed over), the number pad open on it. */
  const openBox = (w: "a" | "b") => {
    if (!tent) return;
    tent.box = w;
    renderOverlay();
    const b = dynOf(w);
    const o = dynOf(w === "a" ? "b" : "a");
    o.w.classList.remove("on");
    b.w.hidden = false;
    b.w.classList.remove("typing", "bad");
    b.w.classList.add("on");
    dynFocus = w;
    b.i.focus({ preventScroll: true });
    b.i.select();
    openNumpad(b.i);
  };
  const startTent = (at: V2) => {
    resetDyn();
    tent = { at, box: "a" };
    openBox("a");
    tentWords();
  };
  /**
   * The words that come once the point just clicked is down, offered while it is still tentative (Close right after
   * a line's third point): a click puts the point down, then answers with the word.
   */
  const tentWords = () => {
    askBtns.querySelectorAll(".d2-kw-tent").forEach((b) => b.remove());
    const p = pending;
    if (!tent || p?.kind !== "point") return;
    const have = p.o?.keywords ?? [];
    const at = askBtns.querySelector(".d2-done, .d2-cancel");
    for (const k of (p.o?.tentKeywords ?? []).filter((w) => !have.includes(w))) {
      const b = el("button", "d2-kw no-tr d2-kw-tent");
      b.append(el("span", "d2-kw-t no-tr", kwLabel(k)));
      b.addEventListener("click", () => answerKeyword(k));
      askBtns.insertBefore(b, at);
    }
  };
  /** The number a click at `at` gives a number prompt (a distance, or an angle in radians, from its base). */
  const numAt = (at: V2): number | null => {
    const p = pending;
    if (p?.kind !== "num" || !p.o?.base) return null;
    return p.o.angle ? angleOf(sub(at, p.o.base)) : dist(at, p.o.base);
  };
  /** The point (or number) asked about put down, with what was typed in its boxes. */
  const settleTent = (): boolean => {
    const t = tent;
    if (!t) return false;
    const p = pending;
    if (p?.kind === "point") {
      const m = dynMode();
      const pt = m && m !== "num" && Object.keys(dynLocks).length ? dynPoint(m, t.at, dynLocks, dynBase(), dynTurn(), dynK()) : t.at;
      resolvePoint(pt);
      return true;
    }
    if (p?.kind === "num") {
      const typed = dynLocks.a;
      const v = typed !== undefined ? (p.o?.angle ? (typed * Math.PI) / 180 : typed) : numAt(t.at);
      resetDyn();
      if (v === null) return true;
      pending = null;
      p.resolve(v);
      return true;
    }
    resetDyn();
    return true;
  };
  const focusDyn = (w: "a" | "b", first: string | null) => {
    const b = dynOf(w);
    b.w.hidden = false;
    dynFocus = w;
    b.i.value = first ?? "";
    b.w.classList.toggle("typing", first !== null);
    b.i.focus({ preventScroll: true });
    if (first !== null) {
      // (The key that opened it is its first one: the next keys add to it, not type over it.)
      typedInto(b.i);
      b.i.setSelectionRange(b.i.value.length, b.i.value.length);
    }
    renderOverlay();
  };
  const holdFrom = (w: "a" | "b") => {
    const t = dynOf(w).i.value;
    const v = dynNumber(t);
    if (v !== null) dynLocks[w] = v;
    else if (!t.trim()) delete dynLocks[w];
  };
  const resolvePoint = (pt: V2) => {
    const p = pending;
    if (p?.kind !== "point") return;
    pending = null;
    lastPoint = pt;
    resetDyn();
    p.resolve(pt);
  };
  /** Enter in a box: the length held and on to the angle (as the 3D sketch), or the point (or number) given. */
  const dynEnter = (w: "a" | "b") => {
    const m = dynMode();
    const b = dynOf(w);
    if (tent) {
      // What was typed holds (left as it was: the size as clicked); the length on to the angle, then put down.
      if (b.w.classList.contains("typing")) {
        const v = dynNumber(b.i.value);
        if (v === null) return void b.w.classList.add("bad");
        dynLocks[w] = v;
      } else if (doneWord()) {
        // Nothing typed where the tool can end (a polyline's, a spline's next point): Enter is its Done - the point
        // put down as clicked, then the tool finished. (It went on to the angle's box, then put the point down, and
        // only a third Enter finished: a polyline clicked and Entered was not drawn.)
        return enter("");
      }
      // (A length's angle only by Tab - Enter puts the point down at the angle clicked. A rectangle's height is
      // asked after its width all the same: both are its size.)
      if (w === "a" && m !== "num" && m !== "polar") return openBox("b");
      return void settleTent();
    }
    const text = b.i.value.trim();
    if (m !== "num" && /[@<#]/.test(text)) {
      const pt = parsePoint(text, dynBase() ?? lastPoint, cursor);
      if (!pt) return say("Type a point: x,y  @dx,dy  @distance<angle", "d2-err");
      return resolvePoint(pt);
    }
    if (text) {
      const v = dynNumber(text);
      if (v === null) return void b.w.classList.add("bad");
      dynLocks[w] = v;
    }
    if (m === "num") {
      const p = pending;
      if (p?.kind !== "num") return;
      const v = dynLocks.a;
      resetDyn();
      if (v === undefined) return enter("");
      pending = null;
      return p.resolve(p.o?.angle ? (v * Math.PI) / 180 : v);
    }
    if (!text && !Object.keys(dynLocks).length) {
      resetDyn();
      return enter("");
    }
    // The first value typed: on to the second (Enter again, or a click, puts the point down) - but a length is put
    // down at once at the angle the pointer gives (the angle only by Tab: asked for by hand, not by itself).
    if (w === "a" && text && dynLocks.b === undefined && m !== "polar") return focusDyn("b", null);
    resolvePoint(placed(cursor));
  };
  for (const w of ["a", "b"] as const) {
    const b = dynOf(w);
    b.i.addEventListener("focus", () => {
      dynFocus = w;
      b.w.classList.add("on");
    });
    b.i.addEventListener("blur", () => {
      // (A size being asked keeps its box lit - the number pad types into it without the focus.)
      if (tent) return;
      // (A number kept beside a point stays in its box as it is.)
      if (pending?.kind === "side") return void ((dynFocus = null), b.w.classList.remove("on"));
      b.w.classList.remove("on", "typing");
      if (dynFocus === w) {
        holdFrom(w);
        dynFocus = null;
      }
      renderOverlay();
    });
    b.i.addEventListener("input", () => {
      if (pending?.kind === "side") {
        const v = dynNumber(b.i.value);
        b.w.classList.toggle("bad", v === null && !!b.i.value.trim());
        if (v !== null) pending.value = v;
        return renderOverlay();
      }
      b.w.classList.add("typing");
      b.w.classList.toggle("bad", !!b.i.value.trim() && dynNumber(b.i.value) === null && !/[@<#]/.test(b.i.value));
      // (Asked after a click: what is typed shows on the drawing at once.)
      if (tent) holdFrom(w);
      renderOverlay();
    });
    b.i.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (pending?.kind === "side") {
        // Enter: the copy goes where the pointer is, at the distance in the box. A letter: an option or another tool.
        if (e.key === "Enter") return void (e.preventDefault(), b.w.classList.contains("bad") || resolveSide(cursor));
        if (e.key === "Escape") return void (e.preventDefault(), cancel());
        if (e.key === "Tab") return void e.preventDefault();
        if (/^[a-zA-Z]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) (e.preventDefault(), openFinder(e.key));
        return;
      }
      if (e.key === "Enter") return void (e.preventDefault(), dynEnter(w));
      if (e.key === "Tab") {
        e.preventDefault();
        if (tent) return void (dynMode() !== "num" && openBox(w === "a" ? "b" : "a"));
        holdFrom(w);
        if (dynMode() !== "num") focusDyn(w === "a" ? "b" : "a", null);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        // (Asked after a click: kept as clicked, and the tool put away - one Esc ends it.)
        if (tent) return endTool();
        if (b.i.value.trim()) {
          b.i.value = "";
          delete dynLocks[w];
        } else resetDyn();
        return renderOverlay();
      }
      // A letter: an option or another tool (Close, Undo, L…), not a size.
      if (/^[a-zA-Z]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        resetDyn();
        openFinder(e.key);
      }
    });
  }

  // ---- Snaps: the object snaps near the pointer, then polar / ortho, then the grid.
  const visibleEnts = () => {
    const d = doc();
    return d.ents.filter((e) => shown(e, d));
  };
  const near = (q: V2, px: number) => {
    const tol = px / cam.k;
    const d = doc();
    return visibleEnts().filter((e) => {
      if (e.t === "xline") return distTo(e, q) <= tol;
      const b = boxOf(e, d.blocks, d.dim);
      return !!b && q[0] >= b[0][0] - tol && q[0] <= b[1][0] + tol && q[1] >= b[0][1] - tol && q[1] <= b[1][1] + tol;
    });
  };
  const baseOf = (): V2 | null => (pending && "o" in pending && pending.o && "base" in pending.o ? (pending.o.base ?? null) : hotGrip ? hotGrip.from : null);
  const findSnap = (q: V2): Snap | null => {
    if (!aids.osnap) return null;
    const ap = 12 / cam.k;
    const modes = new Set(aids.modes);
    const cands: Snap[] = [];
    const ents = near(q, 14);
    const d = doc();
    for (const e of ents) {
      if (e.t === "hatch") continue;
      for (const s of snapsOf(e, d.blocks)) if (modes.has(s.kind) && dist(s.p, q) <= ap) cands.push(s);
    }
    if (modes.has("int")) {
      const close = ents.filter((e) => distTo(e, q, d.blocks) <= ap && e.t !== "text" && e.t !== "hatch");
      for (let i = 0; i < close.length; i++) for (let j = i + 1; j < close.length; j++) for (const p of entCrossings(close[i], close[j], d.blocks)) if (dist(p, q) <= ap) cands.push({ p, kind: "int" });
    }
    const base = baseOf();
    if (base && (modes.has("perp") || modes.has("tan"))) {
      for (const e of ents) {
        for (const pc of piecesOf(e, d.blocks)) {
          if (modes.has("perp")) {
            const foot = perpFoot(pc, base);
            if (foot && dist(foot, q) <= ap) cands.push({ p: foot, kind: "perp" });
          }
          if (modes.has("tan") && pc.k === "a") {
            const L = dist(base, pc.c);
            if (L > pc.r) {
              const a0 = angleOf(sub(base, pc.c));
              const da = Math.acos(pc.r / L);
              for (const a of [a0 + da, a0 - da]) {
                const t = polar(pc.c, pc.r, a);
                if (dist(t, q) <= ap) cands.push({ p: t, kind: "tan" });
              }
            }
          }
        }
      }
    }
    if (modes.has("ext")) {
      // On a line run on past an end hovered over lately.
      for (const e of ents.length ? ents : visibleEnts().slice(0, 0)) void e;
      for (const a of acquired) {
        for (const e of visibleEnts()) {
          if (e.t !== "line") continue;
          const end = dist(e.a, a) < 1e-9 ? e.a : dist(e.b, a) < 1e-9 ? e.b : null;
          if (!end) continue;
          const u = unit(sub(end, dist(e.a, a) < 1e-9 ? e.b : e.a));
          const t = (q[0] - end[0]) * u[0] + (q[1] - end[1]) * u[1];
          if (t <= 0) continue;
          const p = add(end, mul(u, t));
          if (dist(p, q) <= ap * 0.6) cands.push({ p, kind: "ext" });
        }
      }
    }
    if (!cands.length && modes.has("near")) {
      let best: { p: V2; d: number } | null = null;
      for (const e of ents)
        for (const pc of piecesOf(e, d.blocks)) {
          const n = pieceNearest(pc, q);
          const dd = dist(n.p, q);
          if (dd <= ap && (!best || dd < best.d)) best = { p: n.p, d: dd };
        }
      if (best) cands.push({ p: best.p, kind: "near" });
    }
    if (!cands.length) return null;
    // The nearest, an intersection or an end before a middle when they're as near.
    const rank: Partial<Record<SnapKind, number>> = { end: 0, int: 0, cen: 1, quad: 1, mid: 1, node: 0, ins: 0, gcen: 2, perp: 2, tan: 2, ext: 3, near: 4 };
    cands.sort((a, b) => dist(a.p, q) + (rank[a.kind] ?? 2) * ap * 0.15 - (dist(b.p, q) + (rank[b.kind] ?? 2) * ap * 0.15));
    return cands[0];
  };
  const perpFoot = (pc: Piece, b: V2): V2 | null => {
    if (pc.k === "l") {
      const d = sub(pc.b, pc.a);
      const L2 = d[0] * d[0] + d[1] * d[1];
      if (L2 < 1e-18) return null;
      const t = ((b[0] - pc.a[0]) * d[0] + (b[1] - pc.a[1]) * d[1]) / L2;
      if (t < -1e-9 || t > 1 + 1e-9) return null;
      return add(pc.a, mul(d, t));
    }
    const u = unit(sub(b, pc.c));
    return add(pc.c, mul(u, pc.r));
  };
  /** Where the pointer puts a point: snapped to an object, or along a polar angle / across and up, or to the grid. */
  const placePoint = (raw: V2, shift = false): V2 => {
    track = null;
    snapNow = findSnap(raw);
    if (snapNow) return snapNow.p;
    const base = baseOf();
    let p = raw;
    if (base && (aids.ortho !== shift)) {
      const d = sub(raw, base);
      p = Math.abs(d[0]) >= Math.abs(d[1]) ? [raw[0], base[1]] : [base[0], raw[1]];
      track = { from: base, ang: Math.abs(d[0]) >= Math.abs(d[1]) ? (d[0] >= 0 ? 0 : Math.PI) : d[1] >= 0 ? Math.PI / 2 : -Math.PI / 2 };
    } else if (base && aids.polar) {
      const d = sub(raw, base);
      const L = Math.hypot(d[0], d[1]);
      const a = angleOf(d);
      const step = (aids.polarDeg * Math.PI) / 180;
      const snapA = Math.round(a / step) * step;
      if (L > 1e-9 && Math.abs(a - snapA) * L * cam.k < 10) {
        let len = L * Math.cos(a - snapA);
        if (aids.snap) len = Math.round(len / aids.snapStep) * aids.snapStep;
        p = add(base, polar([0, 0], len, snapA));
        track = { from: base, ang: snapA };
        return p;
      }
    }
    if (aids.snap && !track) p = [Math.round(p[0] / aids.snapStep) * aids.snapStep, Math.round(p[1] / aids.snapStep) * aids.snapStep];
    return p;
  };

  // ---- Grips: the picked objects' points, dragged to change them.
  type Grip = { p: V2; move: (q: V2) => Ent2D | null };
  const gripsOf = (e: Ent2D): Grip[] => {
    const mv = (d: V2) => moveEnt(e, d);
    switch (e.t) {
      case "line":
        return [
          { p: e.a, move: (q) => ({ ...e, a: q }) },
          { p: e.b, move: (q) => ({ ...e, b: q }) },
          { p: mul(add(e.a, e.b), 0.5), move: (q) => mv(sub(q, mul(add(e.a, e.b), 0.5))) },
        ];
      case "pline":
        return e.pts.map((p, i): Grip => ({ p, move: (q) => ({ ...e, pts: e.pts.map((x, j) => (j === i ? q : x)) }) }));
      case "spline":
      case "leader":
      case "cloud":
        return e.pts.map((p, i): Grip => ({ p, move: (q) => ({ ...e, pts: e.pts.map((x, j) => (j === i ? q : x)) }) as Ent2D }));
      case "circle":
        return [{ p: e.c, move: (q) => ({ ...e, c: q }) }, ...[0, 1, 2, 3].map((k): Grip => ({ p: polar(e.c, e.r, (k * Math.PI) / 2), move: (q) => ({ ...e, r: Math.max(1e-6, dist(q, e.c)) }) }))];
      case "arc": {
        const s = polar(e.c, e.r, e.a0);
        const t = polar(e.c, e.r, e.a1);
        const m = polar(e.c, e.r, e.a0 + norm(e.a1 - e.a0) / 2);
        const re = (a: V2, b: V2, c: V2) => {
          const x = arc3(a, b, c);
          return x ? { ...e, ...x } : null;
        };
        return [{ p: e.c, move: (q) => ({ ...e, c: q }) }, { p: s, move: (q) => re(q, m, t) }, { p: t, move: (q) => re(s, m, q) }, { p: m, move: (q) => re(s, q, t) }];
      }
      case "ellipse":
        return [
          { p: e.c, move: (q) => ({ ...e, c: q }) },
          { p: ellipseAt(e, 0), move: (q) => ({ ...e, rx: Math.max(1e-6, dist(q, e.c)), rot: angleOf(sub(q, e.c)) }) },
          { p: ellipseAt(e, Math.PI / 2), move: (q) => ({ ...e, ry: Math.max(1e-6, dist(q, e.c)) }) },
        ];
      case "dim":
        return [{ p: e.a, move: (q) => ({ ...e, a: q }) }, { p: e.b, move: (q) => ({ ...e, b: q }) }, { p: e.at, move: (q) => ({ ...e, at: q }) }];
      case "text":
      case "point":
      case "insert":
      case "table":
      case "image":
        return [{ p: e.p, move: (q) => mv(sub(q, e.p)) }];
      case "xline":
        return [{ p: e.p, move: (q) => ({ ...e, p: q }) }];
      default:
        return [];
    }
  };
  const moveEnt = (e: Ent2D, d: V2): Ent2D => {
    const m: [number, number, number, number, number, number] = [1, 0, 0, 1, d[0], d[1]];
    return mapFn(e, m);
  };
  // (mapEnt without importing it twice.)
  const mapFn = (e: Ent2D, m: [number, number, number, number, number, number]): Ent2D => mapEntLocal(e, m);

  // ---- Drawing on the screen
  const look = (): Look => ({ paper: false, style: "color", lineweights: aids.lwt, lwScale: null, picked: new Set([...selection, ...picking]), px: cam.k });
  const f = (v: number) => (Math.round(v * 100) / 100).toString();
  const renderView = () => {
    gWorld.setAttribute("transform", `matrix(${cam.k} 0 0 ${-cam.k} ${W / 2 - cam.cx * cam.k} ${H / 2 + cam.cy * cam.k})`);
    renderGrid();
    renderOverlay();
    // (Dashes and point marks are drawn for the zoom: drawn again when it settles.)
    clearTimeout(bodyTimer);
    bodyTimer = window.setTimeout(renderBody, 120);
  };
  let bodyTimer = 0;
  const renderBody = () => {
    const d = doc();
    gBody.innerHTML = drawingBody(d, look());
    refreshSide();
  };
  const renderGrid = () => {
    if (!aids.grid) return void (gGrid.innerHTML = "");
    let step = aids.gridStep;
    while (step * cam.k < 8) step *= 5;
    while (step * cam.k > 400) step /= 5;
    const [x0, y1] = toWorld(0, 0);
    const [x1, y0] = toWorld(W, H);
    let minor = "";
    let major = "";
    for (let i = Math.ceil(x0 / step); i * step <= x1; i++) {
      const x = f(toScreen([i * step, 0])[0]);
      (i % 5 === 0 ? (s: string) => (major += s) : (s: string) => (minor += s))(`M${x} 0V${H}`);
    }
    for (let j = Math.ceil(y0 / step); j * step <= y1; j++) {
      const y = f(toScreen([0, j * step])[1]);
      (j % 5 === 0 ? (s: string) => (major += s) : (s: string) => (minor += s))(`M0 ${y}H${W}`);
    }
    const o = toScreen([0, 0]);
    gGrid.innerHTML = `<path d="${minor}" class="d2-grid-minor"/><path d="${major}" class="d2-grid-major"/><path d="M${f(o[0])} 0V${H}M0 ${f(o[1])}H${W}" class="d2-axis"/>`;
  };
  const marker = (s: Snap): string => {
    const [x, y] = toScreen(s.p);
    const r = 6;
    const c = `class="d2-snapmark"`;
    switch (s.kind) {
      case "end":
        return `<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" ${c}/>`;
      case "mid":
        return `<path d="M${x} ${y - r}L${x + r} ${y + r}L${x - r} ${y + r}Z" ${c}/>`;
      case "cen":
      case "gcen":
        return `<circle cx="${x}" cy="${y}" r="${r}" ${c}/>${s.kind === "gcen" ? `<path d="M${x - 3} ${y}H${x + 3}M${x} ${y - 3}V${y + 3}" ${c}/>` : ""}`;
      case "quad":
        return `<path d="M${x} ${y - r}L${x + r} ${y}L${x} ${y + r}L${x - r} ${y}Z" ${c}/>`;
      case "int":
        return `<path d="M${x - r} ${y - r}L${x + r} ${y + r}M${x + r} ${y - r}L${x - r} ${y + r}" ${c}/>`;
      case "perp":
        return `<path d="M${x - r} ${y - r}V${y + r}H${x + r}M${x - r} ${y}H${x}V${y + r}" ${c}/>`;
      case "tan":
        return `<circle cx="${x}" cy="${y}" r="${r}" ${c}/><path d="M${x - r} ${y - r}H${x + r}" ${c}/>`;
      case "node":
        return `<circle cx="${x}" cy="${y}" r="${r}" ${c}/><path d="M${x - r} ${y - r}L${x + r} ${y + r}M${x + r} ${y - r}L${x - r} ${y + r}" ${c}/>`;
      case "ins":
        return `<path d="M${x - r} ${y - r}H${x}V${y}H${x + r}V${y + r}H${x - r}Z" ${c}/>`;
      case "ext":
        return `<path d="M${x - 2} ${y}H${x + 2}M${x + 5} ${y}H${x + 7}M${x - 7} ${y}H${x - 5}" ${c}/>`;
      default:
        return `<path d="M${x - r} ${y - r}H${x + r}L${x - r} ${y + r}H${x + r}Z" ${c}/>`;
    }
  };
  const renderOverlay = () => {
    let out = "";
    // Tracking line, the snap mark, the grips, the selection window, the crosshair.
    if (track) {
      const a = toScreen(track.from);
      const far = toScreen(add(track.from, polar([0, 0], 1e5 / cam.k, track.ang)));
      out += `<path d="M${f(a[0])} ${f(a[1])}L${f(far[0])} ${f(far[1])}" class="d2-track"/>`;
    }
    const base = baseOf();
    const at = placed(cursor);
    if (base && (pending?.kind === "point" || pending?.kind === "num" || hotGrip)) {
      const a = toScreen(base);
      const b = toScreen(at);
      out += `<path d="M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}" class="d2-rubber"/>`;
      // The angle from across, as an arc at the start (the 3D sketch's).
      if (dynMode() === "polar" && (aids.dyn || dynHeld()) && Math.hypot(b[0] - a[0], b[1] - a[1]) > 24) {
        const ang = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
        const r = 30;
        const e: [number, number] = [a[0] + r * Math.cos(ang), a[1] - r * Math.sin(ang)];
        const large = Math.abs(ang) > Math.PI ? 1 : 0;
        out += `<path d="M${f(a[0])} ${f(a[1])}H${f(a[0] + r + 12)}" class="d2-angref"/>`;
        out += `<path d="M${f(a[0] + r)} ${f(a[1])}A${r} ${r} 0 ${large} ${ang >= 0 ? 0 : 1} ${f(e[0])} ${f(e[1])}" class="d2-angarc"/>`;
      }
    }
    for (const a of acquired) {
      const [x, y] = toScreen(a);
      out += `<path d="M${x - 4} ${y}H${x + 4}M${x} ${y - 4}V${y + 4}" class="d2-acq"/>`;
    }
    if (!running && selection.size && selection.size <= 60) {
      const d = doc();
      for (const e of d.ents) {
        if (!selection.has(e.id)) continue;
        gripsOf(e).forEach((g, i) => {
          const [x, y] = toScreen(g.p);
          const hot = hotGrip && hotGrip.id === e.id && hotGrip.i === i;
          out += `<rect x="${f(x - 4.5)}" y="${f(y - 4.5)}" width="9" height="9" class="d2-grip${hot ? " hot" : ""}"/>`;
        });
      }
    }
    if (windowSel) {
      const [a, b] = [windowSel.a, windowSel.b];
      const crossing = b[0] < a[0];
      out += `<rect x="${Math.min(a[0], b[0])}" y="${Math.min(a[1], b[1])}" width="${Math.abs(b[0] - a[0])}" height="${Math.abs(b[1] - a[1])}" class="d2-window${crossing ? " crossing" : ""}"/>`;
    }
    if (snapNow) out += marker(snapNow);
    if (fence && fence.length > 1) out += `<path d="M${fence.map((q) => toScreen(q).map(f).join(" ")).join("L")}" class="d2-fence"/>`;
    // The pointer: the plain one, as in the 3D sketch (the drafting crosshair and pick box only when asked for).
    svg.classList.toggle("d2-crossy", !!aids.cross);
    if (aids.cross && inside) {
      const [cx, cy] = cursorPx;
      const big = pending?.kind === "point" || pending?.kind === "num" || !!hotGrip;
      const arm = big ? 2000 : 14;
      const box = pending?.kind === "select" || pending?.kind === "pick" || (!running && !big) ? `<rect x="${cx - 5}" y="${cy - 5}" width="10" height="10" class="d2-pickbox"/>` : "";
      out += `<path d="M${cx - arm} ${cy}H${cx + arm}M${cx} ${cy - arm}V${cy + arm}" class="d2-cross"/>${box}`;
    }
    // A tool running: a dot where the next point lands (as the 3D sketch's tool pointer).
    if (running && !aids.cross && inside && (pending?.kind === "point" || pending?.kind === "num" || pending?.kind === "side")) {
      const [dx, dy] = toScreen(at);
      out += `<circle cx="${f(dx)}" cy="${f(dy)}" r="3" class="d2-tipdot"/>`;
    }
    gUi.innerHTML = out;
    // The preview of what the command would make.
    let prev = "";
    if (pending?.kind === "point" && pending.o?.preview) {
      try {
        prev = pending.o.preview(at).map((e) => entSVG(e, doc(), { ...look(), picked: undefined }, 0, undefined)).join("");
      } catch {
        prev = "";
      }
    } else if (pending?.kind === "pick" && fence && pending.o?.fence) {
      // A path being dragged across the drawing: every part it crosses, as it would go (or grow).
      try {
        prev = pending.o.fence(fence, shiftDown).map((e) => entSVG(e, doc(), { ...look(), picked: undefined }, 0, undefined)).join("");
      } catch {
        prev = "";
      }
    } else if (pending?.kind === "pick" && pending.o?.preview && inside) {
      // What picking the object under the pointer would do (TRIM: the very part cut away).
      const pk = pending;
      const q = toWorld(cursorPx[0], cursorPx[1]);
      const h = hitTest(q, (en) => (pk.o?.any || !locked(en)) && (!pk.o?.filter || pk.o.filter(en)));
      try {
        if (h) prev = pk.o!.preview!(h, q, shiftDown).map((e) => entSVG(e, doc(), { ...look(), picked: undefined }, 0, undefined)).join("");
      } catch {
        prev = "";
      }
    } else if (pending?.kind === "side" && pending.o.preview && inside) {
      try {
        prev = pending.o.preview(at, pending.value).map((e) => entSVG(e, doc(), { ...look(), picked: undefined }, 0, undefined)).join("");
      } catch {
        prev = "";
      }
    } else if (hotGrip) {
      const e = doc().ents.find((x) => x.id === hotGrip!.id);
      const g = e ? gripsOf(e)[hotGrip.i] : null;
      const n = g?.move(cursor);
      if (n) prev = entSVG(n, doc(), look());
    }
    gPrev.innerHTML = prev;
    // The object snap's name by the pointer.
    if (inside && snapNow) {
      tip.hidden = false;
      tip.textContent = tr(SNAP_NAMES.find((x) => x[0] === snapNow!.kind)?.[1] ?? "");
      tip.style.transform = `translate(${cursorPx[0] + 16}px, ${cursorPx[1] - 30}px)`;
    } else tip.hidden = true;
    renderDyn(at);
    coords.textContent = `${f(at[0])}, ${f(at[1])}`;
  };
  /** The boxes by the pointer: where they are, and what they show (what is typed, or the pointer's own). */
  const renderDyn = (at: V2) => {
    if (pending?.kind === "side") {
      // One box, there from the start (by the pointer; before the pointer is over the drawing: at its top).
      const on = pending.o.value !== false;
      dynA.w.hidden = !on;
      dynB.w.hidden = true;
      if (!on) return;
      dynA.lab.textContent = tr(pending.o.label);
      dynA.unit.textContent = "mm";
      if (document.activeElement !== dynA.i) dynA.i.value = dynFormat(pending.value);
      const r0 = stage.getBoundingClientRect();
      const w0 = dynA.w.offsetWidth || 120;
      const h0 = dynA.w.offsetHeight || 26;
      const [x0, y0] = inside ? [cursorPx[0] + 18, cursorPx[1] + 22] : [r0.width / 2 - w0 / 2, 54];
      dynA.w.style.transform = `translate(${f(Math.max(4, Math.min(r0.width - w0 - 4, x0)))}px, ${f(Math.max(4, Math.min(r0.height - h0 - 4, y0)))}px)`;
      return;
    }
    const m = dynMode();
    // The first point is clicked (no X/Y boxes in the way); from it on, the length (mm) and angle (°) follow.
    const show = !!m && (!!tent || dynFocus !== null || dynHeld() || (aids.dyn && inside && (m === "num" || ((m === "polar" || m === "wh") && !!dynBase()))));
    dynA.w.hidden = !show;
    dynB.w.hidden = !show || m === "num";
    if (!show || !m) return;
    const base = dynBase();
    const put = (b: typeof dynA, x: number, y: number) => {
      const r = stage.getBoundingClientRect();
      const w = b.w.offsetWidth || 90;
      const h = b.w.offsetHeight || 26;
      b.w.style.transform = `translate(${f(Math.max(4, Math.min(r.width - w - 4, x - w / 2)))}px, ${f(Math.max(4, Math.min(r.height - h - 4, y - h / 2)))}px)`;
    };
    const value = (b: typeof dynA, w: "a" | "b", v: number) => {
      b.w.classList.toggle("held", dynLocks[w] !== undefined);
      if (document.activeElement !== b.i && !b.w.classList.contains("typing")) b.i.value = dynFormat(dynLocks[w] ?? Math.round(v * 100) / 100);
    };
    const [px, py] = cursorPx;
    // With a finger the boxes would sit under it (and catch the tap): they wait in a row under the question.
    const docked = (n: number, i: number): [number, number] | null => {
      if (!touchy) return null;
      const r = stage.getBoundingClientRect();
      const q = askBar.hidden ? null : askBar.getBoundingClientRect();
      // (Under the question - or over it, where the question is at the bottom of the drawing.)
      const y = q && q.top - r.top > r.height / 2 ? q.top - r.top - 24 : (q ? q.bottom - r.top : 0) + 24;
      // Side by side, centred, by their real widths.
      const ws = [dynA.w.offsetWidth || 120, dynB.w.offsetWidth || 120].slice(0, n);
      const total = ws.reduce((a, b) => a + b, 0) + 8 * (n - 1);
      const left = r.width / 2 - total / 2 + ws.slice(0, i).reduce((a, b) => a + b + 8, 0);
      return [left + ws[i] / 2, y];
    };
    if (m === "num") {
      const p = pending as Extract<Pending, { kind: "num" }>;
      dynA.unit.textContent = p.o?.angle ? "°" : "mm";
      dynA.lab.textContent = trPrompt(p.prompt).replace(/\s*[<(].*$/, "");
      const live = base ? (p.o?.angle ? ((Math.atan2(at[1] - base[1], at[0] - base[0]) * 180) / Math.PI + 360) % 360 : dist(at, base)) : p.o?.def !== undefined ? (p.o.angle ? (p.o.def * 180) / Math.PI : p.o.def) : NaN;
      if (Number.isFinite(live)) value(dynA, "a", live);
      else if (document.activeElement !== dynA.i) dynA.i.value = "";
      put(dynA, ...(docked(1, 0) ?? [px + 70, py + 30]));
      return;
    }
    const [va, vb] = dynShown(m, at, base, dynTurn(), dynK());
    value(dynA, "a", va);
    value(dynB, "b", vb);
    if (m === "xy" || !base) {
      dynA.lab.textContent = "X";
      dynB.lab.textContent = "Y";
      dynA.unit.textContent = dynB.unit.textContent = "mm";
      put(dynA, ...(docked(2, 0) ?? [px + 64, py + 28]));
      put(dynB, ...(docked(2, 1) ?? [px + 64, py + 58]));
      return;
    }
    const wh = m === "wh";
    dynA.lab.textContent = tr(wh ? "Width" : "Length");
    dynB.lab.textContent = tr(wh ? "Height" : "Angle");
    dynA.unit.textContent = "mm";
    dynB.unit.textContent = wh ? "mm" : "°";
    if (touchy) {
      put(dynA, ...docked(2, 0)!);
      put(dynB, ...docked(2, 1)!);
      return;
    }
    if (wh) {
      // The width by the middle of the side across, the height by the side up - each outside the rectangle.
      const t = dynTurn();
      const u: V2 = [Math.cos(t), Math.sin(t)];
      const d = sub(at, base);
      const c1 = add(base, mul(u, d[0] * u[0] + d[1] * u[1]));
      const mid = toScreen(add(base, mul(d, 0.5)));
      const outside = (p: V2, q: V2): [number, number] => {
        const a = toScreen(p);
        const b = toScreen(q);
        const m2: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const away: [number, number] = [m2[0] - mid[0], m2[1] - mid[1]];
        const L = Math.hypot(...away) || 1;
        return [m2[0] + (away[0] / L) * 24, m2[1] + (away[1] / L) * 24];
      };
      put(dynA, ...outside(base, c1));
      put(dynB, ...outside(c1, at));
      return;
    }
    // The length by the middle of the line, off to one side; the angle by its start.
    const a = toScreen(base);
    const b = toScreen(at);
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const side = ny > 0 ? -1 : 1;
    put(dynA, (a[0] + b[0]) / 2 + nx * 26 * side, (a[1] + b[1]) / 2 + ny * 26 * side);
    const half = Math.atan2(-dy, dx) / 2;
    put(dynB, a[0] + Math.cos(half) * 62, a[1] - Math.sin(half) * 62 + (Math.abs(half) < 0.2 ? 18 : 0));
  };
  const renderAll = () => {
    renderView();
    clearTimeout(bodyTimer);
    renderBody();
  };
  let inside = false;
  // The last pointer was a finger or a pen (no hover to follow).
  let touchy = false;

  // ---- Pointer
  const hitTest = (q: V2, filter?: (e: Ent2D) => boolean): Ent2D | null => {
    const d = doc();
    let best: { e: Ent2D; d: number } | null = null;
    const tol = 6 / cam.k;
    for (const e of near(q, 8)) {
      if (filter && !filter(e)) continue;
      const dd = distTo(e, q, d.blocks, d.dim);
      // (A hatch is picked by its inside only when nothing else is there.)
      const v = e.t === "hatch" ? dd + tol * 0.5 : dd;
      if (dd <= tol && (!best || v < best.d)) best = { e, d: v };
    }
    return best?.e ?? null;
  };
  const inWindow = (a: [number, number], b: [number, number], crossing: boolean, filter?: (e: Ent2D) => boolean): Ent2D[] => {
    const w0 = toWorld(Math.min(a[0], b[0]), Math.max(a[1], b[1]));
    const w1 = toWorld(Math.max(a[0], b[0]), Math.min(a[1], b[1]));
    const d = doc();
    const edges: Piece[] = [
      { k: "l", a: w0, b: [w1[0], w0[1]] },
      { k: "l", a: [w1[0], w0[1]], b: w1 },
      { k: "l", a: w1, b: [w0[0], w1[1]] },
      { k: "l", a: [w0[0], w1[1]], b: w0 },
    ];
    const inBox = (p: V2) => p[0] >= w0[0] && p[0] <= w1[0] && p[1] >= w0[1] && p[1] <= w1[1];
    return visibleEnts().filter((e) => {
      if (filter && !filter(e)) return false;
      if (e.t === "xline") return crossing && piecesOf(e).some((pc) => edges.some((ed) => crossings(pc, ed).length));
      const bb = boxOf(e, d.blocks, d.dim);
      if (!bb) return false;
      if (inBox(bb[0]) && inBox(bb[1])) return true;
      if (!crossing) return false;
      if (bb[1][0] < w0[0] || bb[0][0] > w1[0] || bb[1][1] < w0[1] || bb[0][1] > w1[1]) return false;
      const ps = piecesOf(e, d.blocks, d.dim);
      return ps.some((pc) => inBox(pc.k === "l" ? pc.a : polar(pc.c, pc.r, pc.a0)) || edges.some((ed) => crossings(pc, ed).length)) || (e.t === "hatch" && e.loops.some((l) => l.some(inBox)));
    });
  };
  const locked = (e: Ent2D) => !!layerOf(e.layer)?.locked;

  let press: { x: number; y: number; id: number; button: number; moved: boolean; pan: boolean; grip?: { id: string; i: number } } | null = null;
  let pinch: { d: number; mid: [number, number] } | null = null;
  const fingers = new Map<number, [number, number]>();
  svg.addEventListener("pointerdown", (e) => {
    if (!finder.hidden) closeFinder();
    const [x, y] = local(e);
    fingers.set(e.pointerId, [x, y]);
    touchy = e.pointerType !== "mouse";
    if (touchy) {
      // A finger or a pen has no hover: the touch itself is where the cursor is.
      inside = true;
      cursorPx = [x, y];
      cursor = placePoint(toWorld(x, y), false);
    }
    try {
      svg.setPointerCapture(e.pointerId);
    } catch {
      // (Gone already.)
    }
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()];
      pinch = { d: Math.hypot(b[0] - a[0], b[1] - a[1]), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
      press = null;
      windowSel = null;
      return;
    }
    // The middle button moves the view (AutoCAD's pan); a touch on nothing too, when there's no command.
    const pan = e.button === 1;
    let grip: { id: string; i: number } | undefined;
    if (!running && e.button === 0 && !hotGrip && selection.size) {
      const d = doc();
      for (const en of d.ents) {
        if (!selection.has(en.id) || locked(en)) continue;
        const gs = gripsOf(en);
        const i = gs.findIndex((g) => {
          const s = toScreen(g.p);
          return Math.abs(s[0] - x) <= 7 && Math.abs(s[1] - y) <= 7;
        });
        if (i >= 0) {
          grip = { id: en.id, i };
          break;
        }
      }
    }
    press = { x, y, id: e.pointerId, button: e.button, moved: false, pan, grip };
    if (pan) e.preventDefault();
  });
  svg.addEventListener("pointermove", (e) => {
    const [x, y] = local(e);
    inside = true;
    if (e.pointerType === "mouse") touchy = false;
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [x, y]);
    if (pinch && fingers.size === 2) {
      const [a, b] = [...fingers.values()];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      cam.cx -= (mid[0] - pinch.mid[0]) / cam.k;
      cam.cy += (mid[1] - pinch.mid[1]) / cam.k;
      zoomAt(mid[0], mid[1], d / Math.max(1, pinch.d));
      pinch = { d, mid };
      return;
    }
    if (press && press.id === e.pointerId) {
      const moved = Math.hypot(x - press.x, y - press.y) > 4;
      if (moved && !press.moved) {
        press.moved = true;
        // A drag on nothing with no command (or a finger): a window to pick in; the middle button: moving the view.
        if (press.grip) {
          const en = doc().ents.find((v) => v.id === press!.grip!.id)!;
          hotGrip = { id: en.id, i: press.grip.i, from: gripsOf(en)[press.grip.i].p };
        } else if (!press.pan && (pending?.kind === "select" || !running) && press.button === 0 && e.pointerType !== "touch") windowSel = { a: [press.x, press.y], b: [x, y] };
        // A drag while a tool waits for a part to be picked (TRIM, EXTEND): the scissors - a path across the drawing.
        else if (!press.pan && press.button === 0 && pending?.kind === "pick" && pending.o?.fence && e.pointerType !== "touch") fence = [toWorld(press.x, press.y)];
        else if (!press.pan && press.button === 0 && running && pending?.kind === "point") {
          // A drag with a drawing tool draws (as in a sketch): where it started is a point, where it ends the next.
          const raw = toWorld(press.x, press.y);
          click(raw, placePoint(raw, false), e);
        }
        else if (press.button === 0 && e.pointerType === "touch" && !running) press.pan = true;
        else if (press.button === 0 && e.pointerType === "touch") press.pan = true;
      }
      if (press.pan && press.moved) {
        cam.cx -= (x - press.x) / cam.k;
        cam.cy += (y - press.y) / cam.k;
        press.x = x;
        press.y = y;
        renderView();
        return;
      }
      if (windowSel) windowSel.b = [x, y];
      if (fence) {
        // (A point of the path every few pixels: it bends where the hand does.)
        const last = toScreen(fence[fence.length - 1]);
        if (Math.hypot(x - last[0], y - last[1]) >= 5) fence.push(toWorld(x, y));
      }
    }
    shiftDown = e.shiftKey;
    cursorPx = [x, y];
    cursor = placePoint(toWorld(x, y), e.shiftKey);
    if (!hotGrip) {
      // The thing under the pointer lights up while a tool runs too (what it would pick or snap to).
      const h = hitTest(toWorld(x, y));
      if ((h?.id ?? null) !== hover) {
        hover = h?.id ?? null;
        svg.querySelectorAll(".d2-hover").forEach((n) => n.classList.remove("d2-hover"));
        if (hover) svg.querySelector(`[data-id="${CSS.escape(hover)}"]`)?.classList.add("d2-hover");
      }
    }
    // An end hovered for a moment: tracked (extension snaps from it).
    if (snapNow && snapNow.kind === "end" && !acquired.some((a) => dist(a, snapNow!.p) < 1e-9)) {
      clearTimeout(acqTimer);
      const p = snapNow.p;
      acqTimer = window.setTimeout(() => {
        if (snapNow && dist(snapNow.p, p) < 1e-9) acquired = [...acquired.slice(-3), p];
      }, 600);
    }
    renderOverlay();
  });
  let acqTimer = 0;
  svg.addEventListener("pointerleave", (e) => {
    // A finger lifting off counts as leaving: the boxes stay up by the last tap, to type into.
    if (e.pointerType === "touch") return;
    inside = false;
    renderOverlay();
  });
  const up = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    if (fingers.size < 2) pinch = null;
    const p = press;
    if (!p || p.id !== e.pointerId) return;
    press = null;
    if (e.type === "pointercancel") return void ((windowSel = null), (fence = null), renderOverlay());
    const [x, y] = local(e);
    if (p.pan) return;
    if (p.button === 2) return void rightClick(e);
    if (fence) {
      const path = fence;
      fence = null;
      const pk = pending;
      // (Hardly moved: a click with a shaky hand, not a path - it goes on as the click it was.)
      const far = path.reduce((m, q) => Math.max(m, Math.hypot(...(sub(toScreen(q), [p.x, p.y]) as [number, number]))), 0);
      if (pk?.kind === "pick" && pk.o?.fence && far >= 8) {
        pending = null;
        return pk.resolve({ fence: [...path, toWorld(x, y)], shift: e.shiftKey });
      }
      renderOverlay();
    }
    if (windowSel) {
      const crossing = windowSel.b[0] < windowSel.a[0];
      const filt = pending?.kind === "select" ? pending.o?.filter : (en: Ent2D) => !locked(en);
      const got = inWindow(windowSel.a, windowSel.b, crossing, filt);
      windowSel = null;
      if (pending?.kind === "select") {
        for (const id of pending.o?.apart ? got.map((g) => g.id) : withGroups(got.map((g) => g.id))) e.shiftKey ? picking.delete(id) : picking.add(id);
        say(`${got.length} ${tr("found")}, ${picking.size} ${tr("total")}`, "d2-muted");
      } else {
        if (!e.shiftKey) selection = new Set([...selection, ...withGroups(got.map((g) => g.id))]);
        else for (const id of withGroups(got.map((g) => g.id))) selection.delete(id);
      }
      return renderAll();
    }
    if (hotGrip && p.moved) return void placeGrip();
    if (p.grip && !p.moved) {
      // A grip tapped: it follows the pointer, the next tap puts it down.
      const en = doc().ents.find((v) => v.id === p.grip!.id)!;
      hotGrip = { id: en.id, i: p.grip.i, from: gripsOf(en)[p.grip.i].p };
      return renderOverlay();
    }
    if (hotGrip) return void placeGrip();
    const raw = toWorld(x, y);
    click(raw, placePoint(raw, e.shiftKey), e);
  };
  svg.addEventListener("pointerup", up);
  svg.addEventListener("pointercancel", up);
  svg.addEventListener("contextmenu", (e) => e.preventDefault());
  svg.addEventListener("dblclick", (e) => {
    // A double click ends the shape under way (a line's points, a polyline).
    if (tent) {
      settleTent();
      return void window.setTimeout(() => pending?.kind === "point" && pending.o?.none && enter(""), 0);
    }
    if (pending?.kind === "point" && pending.o?.none) return enter("");
    if (running) return;
    const h = hitTest(toWorld(...local(e)));
    if (h) void editObject(h);
  });
  svg.addEventListener("auxclick", (e) => {
    if (e.button === 1 && e.detail === 2) zoomExtents();
  });
  svg.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const [x, y] = local(e);
      const unitPx = e.deltaMode === 1 ? 100 / 3 : e.deltaMode === 2 ? 400 : 1;
      if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        cam.cx += (e.deltaX * unitPx) / cam.k;
        return renderView();
      }
      // (The zoom factor and the wheel's way round: the same settings as the 3D view's.)
      zoomAt(x, y, Math.exp(-e.deltaY * unitPx * (e.ctrlKey ? 0.01 : wheelRate())));
    },
    { passive: false },
  );
  const placeGrip = () => {
    const g = hotGrip!;
    hotGrip = null;
    const en = doc().ents.find((v) => v.id === g.id);
    const n = en ? gripsOf(en)[g.i]?.move(cursor) : null;
    if (n) commit((d) => void (d.ents = d.ents.map((v) => (v.id === g.id ? n : v))));
    renderAll();
  };

  /** A tap on the drawing: the command's point or pick, or picking objects. */
  const click = (raw: V2, at: V2, e: PointerEvent): void => {
    if (tent) {
      // A size being asked: the point is kept (as typed, or as clicked) - and a click elsewhere goes on as the
      // next one (the next line's end, the next rectangle's corner).
      const same = Math.hypot(...(sub(toScreen(tent.at), toScreen(at)) as [number, number])) < 6;
      settleTent();
      if (!same) window.setTimeout(() => click(raw, placePoint(raw, e.shiftKey), e), 0);
      return;
    }
    const p = pending;
    // (A point snapped to something - an end, a centre - is exactly there: no size to ask.)
    const snapped = !!snapNow && snapNow.kind !== "near";
    if (p?.kind === "point") {
      // An object clicked (not a point of it to measure from - an end, a crossing, a centre): the command takes the
      // object. Its middle and a circle's quarter points are the object too - where a line or a circle is most often
      // clicked (the click gave a point, and a dimension of the line never came).
      if (p.o?.objects && (!snapped || snapNow?.kind === "mid" || snapNow?.kind === "quad")) {
        const h = hitTest(raw, (en) => !locked(en) && p.o!.objects!(en));
        if (h) {
          pending = null;
          resetDyn();
          return p.resolve(`#${h.id}@${raw[0]},${raw[1]}`);
        }
      }
      const q = placed(at);
      if (tentOK() && !dynHeld() && !snapped && !p.o?.now) return startTent(q);
      return resolvePoint(q);
    }
    if (p?.kind === "num") {
      const typed = locksNow().a;
      if (typed !== undefined) {
        pending = null;
        resetDyn();
        return p.resolve(p.o?.angle ? (typed * Math.PI) / 180 : typed);
      }
      const base = p.o?.base;
      if (!base) return focusDyn("a", null);
      if (tentOK() && !snapped && !p.o?.now) return startTent(at);
      pending = null;
      const v = p.o?.angle ? angleOf(sub(at, base)) : dist(at, base);
      say(`${trPrompt(p.prompt)}: ${f(p.o?.angle ? (v * 180) / Math.PI : v)}`, "d2-echo");
      return p.resolve(v);
    }
    if (p?.kind === "pick") {
      const h = hitTest(raw, (en) => (p.o?.any || !locked(en)) && (!p.o?.filter || p.o.filter(en)));
      if (!h) return;
      pending = null;
      return p.resolve({ e: h, at: raw, shift: e.shiftKey });
    }
    if (p?.kind === "side") return resolveSide(at);
    if (p?.kind === "select") {
      const h = hitTest(raw, (en) => !locked(en) && (!p.o?.filter || p.o.filter(en)));
      if (!h) {
        // On nothing: with a finger, the first corner of a window (the second tap its other corner); a mouse or a
        // pen drags its window, so a click on nothing is only that (no window left hanging on the cursor).
        return e.pointerType === "touch" || tapWindow ? startTapWindow(raw) : undefined;
      }
      for (const id of p.o?.one || p.o?.apart ? [h.id] : withGroups([h.id])) e.shiftKey ? picking.delete(id) : picking.add(id);
      if (p.o?.one) {
        pending = null;
        const out = [h];
        picking = new Set();
        return p.resolve(out);
      }
      return renderBody();
    }
    if (p) return;
    // No command: picking (Shift: taking out).
    const h = hitTest(raw, (en) => !locked(en));
    if (h) {
      for (const id of withGroups([h.id])) e.shiftKey ? selection.delete(id) : selection.add(id);
      renderAll();
    } else if (e.pointerType === "touch" || tapWindow) startTapWindow(raw);
    else if (selection.size && !e.shiftKey) {
      // (A mouse's click on nothing lets go of what was picked - its window is dragged.)
      selection = new Set();
      renderAll();
    }
  };
  /** A window by two taps (a finger can't drag one without moving the view). */
  let tapWindow: [number, number] | null = null;
  const startTapWindow = (raw: V2) => {
    const s = toScreen(raw);
    if (tapWindow) {
      const a = tapWindow;
      tapWindow = null;
      const crossing = s[0] < a[0];
      const filt = pending?.kind === "select" ? pending.o?.filter : (en: Ent2D) => !locked(en);
      const got = inWindow(a, s, crossing, filt);
      if (pending?.kind === "select") for (const id of pending.o?.apart ? got.map((g) => g.id) : withGroups(got.map((g) => g.id))) picking.add(id);
      else for (const id of withGroups(got.map((g) => g.id))) selection.add(id);
      windowSel = null;
      return renderAll();
    }
    if (!pending && selection.size) {
      selection = new Set();
      renderAll();
    }
    tapWindow = s;
    windowSel = { a: s, b: s };
    const follow = (ev: PointerEvent) => {
      if (!tapWindow) return svg.removeEventListener("pointermove", follow);
      windowSel = { a: tapWindow, b: local(ev) };
    };
    svg.addEventListener("pointermove", follow);
    renderOverlay();
  };

  // ---- The right button: Enter during a command (as AutoCAD), else a menu.
  const rightClick = (e: PointerEvent): void => {
    // (A window begun by a tap: a right click lets go of it, as Esc.)
    if (tapWindow) return void ((tapWindow = null), (windowSel = null), renderOverlay());
    if (tent) {
      settleTent();
      return void window.setTimeout(() => rightClick(e), 0);
    }
    // A right click finishes what is under way (a line's points, the objects picked), as Done.
    if ((pending?.kind === "point" && pending.o?.none) || (pending?.kind === "select" && picking.size)) return enter("");
    // (A tool that goes on part after part - TRIM, OFFSET - is ended, a number left as it is is taken, the same way.)
    if (pending?.kind === "pick" || pending?.kind === "side" || (pending?.kind === "num" && pending.o?.def !== undefined)) return enter("");
    if (pending) {
      const kws = "o" in pending && pending.o && "keywords" in pending.o ? pending.o.keywords ?? [] : [];
      const rows: (MenuRow | "-")[] = [{ label: doneWord() ?? "Enter", shortcut: "Enter", run: () => enter("") }, { label: "Cancel", shortcut: "Esc", run: () => cancel() }];
      if (kws.length) rows.push("-", ...kws.map((k): MenuRow => ({ label: kwLabel(k), run: () => answerKeyword(k) })));
      return app.ui.menu(e.clientX, e.clientY, rows);
    }
    const h = hitTest(toWorld(...local(e)));
    if (h && !selection.has(h.id) && !locked(h)) {
      selection = new Set([h.id]);
      renderAll();
    }
    const rows: (MenuRow | "-")[] = [];
    if (lastCommand) rows.push({ label: `${tr("Repeat")} ${lastCommand.name}`, shortcut: "Enter", run: () => void runCommand(lastCommand!) });
    // The favourite tools, folded under one row (right click a tool on the ribbon to add it).
    const favDefs = (aids.favs ?? []).map((n) => findCommand(n)).filter((d): d is CommandDef => !!d);
    rows.push({ label: "Favourites", run: () => {}, kids: favDefs.length ? favDefs.map((d): MenuRow => ({ label: d.label, run: () => void runCommand(d) })) : [{ label: "Right click a tool: Add to favourites", disabled: true, run: () => {} }] });
    if (selection.size) {
      for (const n of ["ERASE", "MOVE", "COPY", "ROTATE", "SCALE", "MIRROR", "OFFSET", "ARRAY", "EXPLODE", "JOIN"]) {
        const def = findCommand(n)!;
        rows.push({ label: def.label, run: () => void runCommand(def) });
      }
      rows.push("-");
      rows.push({ label: "Move to layer", run: () => layerPicker((l) => commit((d) => void (d.ents = d.ents.map((v) => (selection.has(v.id) ? { ...v, layer: l } : v))))) });
      rows.push({ label: "Make its layer current", run: () => commit((d) => void (d.current = h?.layer ?? d.current)) });
      rows.push({ label: "Select similar", run: () => openThing("selectsimilar") });
      rows.push({ label: "Isolate (hide the others)", run: () => isolate(true) });
      // Which is drawn over which (as Draw order): the picked ones over or under all the rest.
      const order = (how: "front" | "back") => {
        const ids = new Set(selection);
        commit((d) => {
          d.ents = reorder(d.ordered ? d.ents : shownOrder(d.ents), ids, how);
          d.ordered = true;
        });
      };
      rows.push({ label: "Draw order", run: () => {}, kids: [
        { label: "Bring to front", run: () => order("front") },
        { label: "Send to back", run: () => order("back") },
        { label: "Above or under objects…", run: () => void runCommand(findCommand("DRAWORDER")!) },
      ] });
      rows.push({ label: "Copy (Ctrl+C)", run: () => copySel() });
      rows.push({ label: "Properties", run: () => openThing("props") });
      rows.push({ label: "Deselect all", shortcut: "Esc", run: () => ((selection = new Set()), renderAll()) });
    } else {
      rows.push({ label: "Paste (Ctrl+V)", disabled: !clip, run: () => void paste() });
      rows.push({ label: "Zoom to everything", run: () => zoomExtents() });
      rows.push({ label: "Select all", shortcut: "Ctrl+A", run: () => openThing("selectall") });
      if (hiddenIds.size) rows.push({ label: "Show the hidden objects again", run: () => isolate(false) });
    }
    app.ui.menu(e.clientX, e.clientY, rows);
  };

  // ---- Isolating objects (shown alone for a while): the others hidden, not changed.
  const hiddenIds = new Set<string>();
  const isolate = (on: boolean) => {
    hiddenIds.clear();
    if (on) for (const e of doc().ents) if (!selection.has(e.id)) hiddenIds.add(e.id);
    applyHidden();
  };
  const applyHidden = () => {
    const style = document.getElementById("d2-hidden-style") ?? Object.assign(document.createElement("style"), { id: "d2-hidden-style" });
    document.head.append(style);
    style.textContent = [...hiddenIds].map((id) => `.d2-svg [data-id="${CSS.escape(id)}"]{display:none}`).join("\n");
  };

  // ---- Copy and paste (between drawings too, and from a tab to another).
  let clip: Ent2D[] | null = null;
  const CLIP_KEY = "sg.draft2d.clip";
  const copySel = () => {
    const d = doc();
    clip = d.ents.filter((e) => selection.has(e.id)).map((e) => structuredClone(e));
    try {
      localStorage.setItem(CLIP_KEY, JSON.stringify({ ents: clip, blocks: d.blocks }));
    } catch {
      // (Kept here only.)
    }
    say(`${clip.length} ${tr("copied")}`, "d2-muted");
  };
  const paste = async () => {
    let blocks: Draft2D["blocks"] = {};
    try {
      const v = JSON.parse(localStorage.getItem(CLIP_KEY) ?? "null");
      if (v?.ents) ((clip = v.ents), (blocks = v.blocks ?? {}));
    } catch {
      // (The copy here, then.)
    }
    if (!clip?.length) return;
    const src = clip;
    const bb = src.map((e) => boxOf(e)).filter((b): b is [V2, V2] => !!b);
    const base: V2 = bb.length ? [Math.min(...bb.map((b) => b[0][0])), Math.min(...bb.map((b) => b[0][1]))] : [0, 0];
    const def: CommandDef = {
      name: "PASTECLIP",
      aliases: [],
      label: "Paste",
      group: "Modify",
      hint: "Pick where the copied objects go (their lower left corner)",
      run: async (c) => {
        const p = await c.ask.point("Insertion point", { preview: (q) => src.map((e) => ({ ...moveEnt(e, sub(q, base)), id: "_" })) });
        if (typeof p === "string" || !p) return;
        const names = new Set(c.d().layers.map((l) => l.name));
        const made = src.map((e) => ({ ...moveEnt(e, sub(p, base)), id: entId(), layer: names.has(e.layer) ? e.layer : c.d().current }));
        c.commit((d) => {
          for (const [k, b] of Object.entries(blocks)) if (!d.blocks[k]) d.blocks[k] = b;
          d.ents.push(...made);
        });
        c.setSelection(made.map((e) => e.id));
      },
    };
    await runCommand(def);
  };

  // ---- Double click: the object edited in place (its text, a table's cells, a hatch's pattern).
  const editObject = async (e: Ent2D) => {
    if (locked(e)) return say("That object's layer is locked", "d2-err");
    if (e.t === "text" || e.t === "leader") {
      const r = await textDialog(tr("Edit text"), e.text, e.t === "leader" || !!(e.t === "text" && (e.width || e.text.includes("\n"))));
      if (r === null) return;
      commit((d) => void (d.ents = d.ents.map((v) => (v.id === e.id ? ({ ...v, text: r } as Ent2D) : v))));
      return;
    }
    if (e.t === "dim") {
      const r = await textDialog(tr("Dimension text (<> is the measured value; empty: the value)"), e.text ?? "<>", false);
      if (r === null) return;
      commit((d) => void (d.ents = d.ents.map((v) => (v.id === e.id ? ({ ...v, text: r === "<>" || !r ? undefined : r } as Ent2D) : v))));
      return;
    }
    if (e.t === "table") {
      const r = await textDialog(tr("Table cells: one row a line, cells parted by |"), e.cells.map((row) => row.join(" | ")).join("\n"), true);
      if (r === null) return;
      const rows = r.split("\n").map((l) => l.split("|").map((s) => s.trim()));
      const cols = Math.max(...rows.map((x) => x.length));
      const colW = Array.from({ length: cols }, (_, i) => e.colW[i] ?? e.h * 10);
      commit((d) => void (d.ents = d.ents.map((v) => (v.id === e.id ? ({ ...v, cells: rows.map((x) => Array.from({ length: cols }, (_, i) => x[i] ?? "")), colW } as Ent2D) : v))));
      return;
    }
    selection = new Set([e.id]);
    showPal("props");
    renderAll();
  };
  const textDialog = (title: string, value: string, multi: boolean): Promise<string | null> =>
    new Promise((resolve) => {
      const box = el("div", "d2-mtext");
      const ta = multi ? el("textarea", "d2-mtext-area") : el("input", "d2-mtext-input");
      ta.value = value;
      const ok = el("button", "text-btn primary", "OK");
      const no = el("button", "text-btn", "Cancel");
      const row = el("div", "d2-mtext-row");
      row.append(no, ok);
      box.append(el("div", "d2-mtext-title", title), ta, row);
      stage.append(box);
      setTimeout(() => (ta.focus(), ta instanceof HTMLInputElement && ta.select()), 0);
      const finish = (v: string | null) => {
        box.remove();
        resolve(v);
      };
      ok.addEventListener("click", () => finish(ta.value));
      no.addEventListener("click", () => finish(null));
      ta.addEventListener("keydown", (ev) => {
        const k = ev as KeyboardEvent;
        k.stopPropagation();
        if (k.key === "Enter" && (!multi || k.ctrlKey || k.metaKey)) (k.preventDefault(), finish(ta.value));
        if (k.key === "Escape") finish(null);
      });
    });

  // ---- The tools: a ribbon at the top (a computer's), or a column at the left (a phone's).
  const toolBtns = new Map<string, HTMLButtonElement[]>();
  /** Where a tool button stands, for arranging: the ribbon's or the left column's group, and its place in it. */
  type Slot = { where: "ribbon" | "palette"; gi: number; ii: number };
  const toolButton = (head: CommandDef, cls: string, label: boolean, slot?: Slot) => {
    // A tool with kinds: the kind chosen last (its own button keeps the family's place), and ▾ for the others.
    const fam = FAMILIES[head.name];
    const def = (fam && aids.variant?.[head.name] && fam.includes(aids.variant[head.name]) ? findCommand(aids.variant[head.name]) : null) ?? head;
    const b = el("button", cls);
    b.innerHTML = LAYER_ICONS[def.name] ?? MORE_ICONS[def.name] ?? icons[ICON[def.name] ?? "pointer"] ?? "";
    // Its colour by what it does (drawing, changing, notes, layers...), each layer tool its own - told apart at a glance.
    b.dataset.tone = TONE[def.name] ?? def.group.toLowerCase();
    if (label) b.append(el("span", "d2-rlab", def.label));
    else b.append(el("span", "d2-tool-label", def.label));
    b.title = `${tr(def.label)} (${[def.name, ...def.aliases].join(", ")})\n${tr(def.hint)}`;
    if (GUIDE_2D[def.name] && !arranging) ((b.dataset.demo = GUIDE_2D[def.name]), b.setAttribute("aria-label", def.label));
    if (slot) Object.assign(b.dataset, { where: slot.where, gi: String(slot.gi), ii: String(slot.ii), name: head.name });
    if (fam && !arranging) {
      const v = el("span", "d2-variant", "▾");
      v.title = tr("Other kinds");
      const open = (e: Event) => {
        e.stopPropagation();
        e.preventDefault();
        const r = b.getBoundingClientRect();
        app.ui.menu(r.left, r.bottom + 2, fam.map((n) => findCommand(n)).filter((c): c is CommandDef => !!c).map((c) => ({
          label: `${c.name === def.name ? "● " : ""}${tr(c.label)}`,
          run: () => {
            aids.variant = { ...(aids.variant ?? {}), [head.name]: c.name };
            saveAids();
            renderRibbon();
            renderPalette();
            void runCommand(c);
          },
        })));
      };
      v.addEventListener("pointerdown", (e) => e.stopPropagation());
      v.addEventListener("click", open);
      // (A mouse resting on the arrow for a moment opens the kinds too.)
      let hoverT = 0;
      v.addEventListener("pointerenter", (e) => {
        if (e.pointerType !== "mouse") return;
        hoverT = window.setTimeout(() => open(e), 650);
      });
      v.addEventListener("pointerleave", () => clearTimeout(hoverT));
      b.classList.add("d2-has-variants");
      b.append(v);
    }
    b.addEventListener("click", () => {
      // (Arranging: a tap moves nothing and runs nothing.)
      if (arranging) return;
      // (The tool at work, tapped again: put away.)
      if (running === def) return cancel();
      void runCommand(def);
    });
    b.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      toolMenu(def, e.clientX, e.clientY, slot);
    });
    if (slot && arranging) {
      const x = el("span", "d2-rx", "×");
      x.title = tr("Take off");
      x.addEventListener("pointerdown", (e) => e.stopPropagation());
      x.addEventListener("click", (e) => {
        e.stopPropagation();
        editGroups(slot.where, (gs) => void gs[slot.gi][1].splice(slot.ii, 1));
      });
      b.append(x);
      b.addEventListener("pointerdown", (e) => dragTool(e, b, slot));
    }
    toolBtns.set(def.name, [...(toolBtns.get(def.name) ?? []), b]);
    return b;
  };

  // ---- Arranging the tools: drag them to another place or group, take them off, add any tool, groups of your own.
  let arranging = false;
  const ribbonNow = (): [string, [string, string[]][]][] => (aids.layout ? [...aids.layout, ...RIBBON.filter((t) => !aids.layout!.some((u) => u[0] === t[0]))] : RIBBON);
  const paletteNow = (): [string, string[]][] => aids.palLayout ?? PALETTE;
  /** The groups being arranged: the ribbon's open tab, or the left column's. */
  const groupsOf = (where: "ribbon" | "palette"): [string, string[]][] => (where === "ribbon" ? (ribbonNow().find((t) => t[0] === aids.ribbonTab) ?? ribbonNow()[0])[1] : paletteNow());
  const editGroups = (where: "ribbon" | "palette", fn: (gs: [string, string[]][]) => void) => {
    if (where === "ribbon") {
      const layout = structuredClone(ribbonNow());
      const tab = layout.find((t) => t[0] === aids.ribbonTab) ?? layout[0];
      fn(tab[1]);
      aids = { ...aids, layout };
    } else {
      const gs = structuredClone(paletteNow());
      fn(gs);
      aids = { ...aids, palLayout: gs };
    }
    saveAids();
    renderTools();
  };
  const startArranging = (on = true) => {
    arranging = on;
    if (on) cancel();
    renderTools();
    if (on) say("Arranging the tools: drag a tool to another place or group, × takes it off, + adds one. Done when ready.");
  };
  /** Every tool, by its kind, to add to a group (those already in it ticked). */
  const addToolMenu = (where: "ribbon" | "palette", gi: number, x: number, y: number) => {
    const have = new Set(groupsOf(where)[gi]?.[1] ?? []);
    const kinds: CommandDef["group"][] = ["Draw", "Modify", "Annotate", "Layers", "Inquiry", "View", "File"];
    app.ui.menu(x, y, kinds.map((k): MenuRow => ({
      label: k,
      run: () => {},
      kids: COMMANDS.filter((c) => c.group === k).map((c): MenuRow => ({ label: tr(c.label), checked: have.has(c.name), run: () => editGroups(where, (gs) => void (have.has(c.name) ? (gs[gi][1] = gs[gi][1].filter((n) => n !== c.name)) : gs[gi][1].push(c.name))) })),
    })));
  };
  /** A group's own buttons while arranging: move it left or right, rename, add a tool, delete it. */
  const groupTools = (where: "ribbon" | "palette", gi: number, name: string) => {
    const row = el("div", "d2-rgtools");
    const btn = (t: string, tip: string, fn: (e: MouseEvent) => void) => {
      const b = el("button", "d2-rgtool", t);
      b.title = tr(tip);
      b.addEventListener("click", (e) => (e.stopPropagation(), fn(e)));
      row.append(b);
    };
    const n = groupsOf(where).length;
    if (gi > 0) btn(where === "ribbon" ? "◀" : "▲", "Move the group back", () => editGroups(where, (gs) => void gs.splice(gi - 1, 0, ...gs.splice(gi, 1))));
    if (gi < n - 1) btn(where === "ribbon" ? "▶" : "▼", "Move the group on", () => editGroups(where, (gs) => void gs.splice(gi + 1, 0, ...gs.splice(gi, 1))));
    if (!name.startsWith("@")) {
      btn("+", "Add a tool", (e) => addToolMenu(where, gi, e.clientX, e.clientY));
      btn("✎", "Rename the group", () => void textDialog(tr("Group name"), tr(name), false).then((v) => v && v.trim() && editGroups(where, (gs) => void (gs[gi][0] = v.trim()))));
    }
    btn("🗑", "Delete the group", () => editGroups(where, (gs) => void gs.splice(gi, 1)));
    return row;
  };
  /** A tool dragged while arranging: where it is let go (before or after another tool, or into a group) it goes. */
  const dragTool = (e: PointerEvent, b: HTMLElement, from: Slot) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const x0 = e.clientX;
    const y0 = e.clientY;
    let ghostEl: HTMLElement | null = null;
    let mark: HTMLElement | null = null;
    let to: Slot | null = null;
    const clear = () => mark?.classList.remove("drop-before", "drop-after", "drop-into");
    const move = (ev: PointerEvent) => {
      if (!ghostEl && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
      if (!ghostEl) {
        ghostEl = b.cloneNode(true) as HTMLElement;
        ghostEl.className = `${b.className} d2-drag-ghost`;
        document.body.append(ghostEl);
        b.classList.add("dragging");
      }
      ghostEl.style.left = `${ev.clientX + 8}px`;
      ghostEl.style.top = `${ev.clientY + 8}px`;
      clear();
      to = null;
      const under = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
      const over = under?.closest<HTMLElement>("[data-ii]");
      if (over && over.dataset.where === from.where) {
        const r = over.getBoundingClientRect();
        const after = from.where === "ribbon" && !over.classList.contains("big") ? ev.clientY > r.top + r.height / 2 || ev.clientX > r.left + r.width * 0.75 : ev.clientX > r.left + r.width / 2;
        to = { where: from.where, gi: +over.dataset.gi!, ii: +over.dataset.ii! + (after ? 1 : 0) };
        mark = over;
        over.classList.add(after ? "drop-after" : "drop-before");
        return;
      }
      const box = under?.closest<HTMLElement>("[data-drop]");
      if (box && box.dataset.where === from.where) {
        const gi = +box.dataset.drop!;
        to = { where: from.where, gi, ii: groupsOf(from.where)[gi]?.[1].length ?? 0 };
        mark = box;
        box.classList.add("drop-into");
      }
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      ghostEl?.remove();
      clear();
      b.classList.remove("dragging");
      if (!ghostEl || !to) return;
      const t = to;
      editGroups(from.where, (gs) => {
        const [name] = gs[from.gi][1].splice(from.ii, 1);
        let at = t.ii;
        if (t.gi === from.gi && from.ii < at) at--;
        gs[t.gi][1].splice(at, 0, name);
      });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  /** The bar shown while arranging: a new group, back as it came, done. */
  const arrangeBar = (where: "ribbon" | "palette") => {
    const bar = el("div", "d2-arrange");
    const mk = (t: string, cls: string, fn: () => void) => {
      const b = el("button", cls, t);
      b.addEventListener("click", fn);
      bar.append(b);
    };
    mk("New group", "text-btn", () => void textDialog(tr("Group name"), tr("My tools"), false).then((v) => v && v.trim() && editGroups(where, (gs) => void gs.push([v.trim(), []]))));
    mk("As it came", "text-btn", () => {
      aids = where === "ribbon" ? { ...aids, layout: undefined } : { ...aids, palLayout: undefined };
      saveAids();
      renderTools();
    });
    mk("Done", "text-btn primary", () => startArranging(false));
    return bar;
  };
  const renderPalette = () => {
    palette.replaceChildren();
    palette.hidden = useRibbon() || !aids.palette;
    palette.classList.toggle("arranging", arranging);
    if (palette.hidden) return;
    if (arranging) palette.append(arrangeBar("palette"));
    const favs = aids.favs ?? [];
    if (favs.length && !arranging) {
      palette.append(el("div", "d2-pgroup", "Favourites"));
      const grid = el("div", "d2-pgrid");
      for (const n of favs) {
        const def = findCommand(n);
        if (def) grid.append(toolButton(def, "d2-tool", false));
      }
      palette.append(grid);
    }
    paletteNow().forEach(([group, names], gi) => {
      const head = el("div", "d2-pgroup", group);
      if (arranging) head.append(groupTools("palette", gi, group));
      palette.append(head);
      const grid = el("div", "d2-pgrid");
      Object.assign(grid.dataset, { drop: String(gi), where: "palette" });
      names.forEach((n, ii) => {
        const def = findCommand(n);
        if (def) grid.append(toolButton(def, "d2-tool", false, { where: "palette", gi, ii }));
      });
      palette.append(grid);
    });
  };
  /** The ribbon's look panel: colour, linetype, lineweight - each a row with its name, a sample and its value. */
  const lookRows = () => {
    const rows = el("div", "d2-rlook");
    rows.append(lookButton("color", "d2-rlook-btn", true), lookButton("linetype", "d2-rlook-btn", true), lookButton("lineweight", "d2-rlook-btn", true));
    return rows;
  };
  /** The ribbon's layers panel: the current layer to pick, and the layer tools under it. */
  const layersPanel = () => {
    const box = el("div", "d2-rlayers");
    const cur = el("button", "d2-rlayer-cur");
    const paint = () => {
      if (!cur.isConnected && cur.dataset.on) return void lookRefresh.delete(paint);
      cur.dataset.on = "1";
      const d = doc();
      const l = layerOf(d.current);
      cur.innerHTML = `${swatch(l?.color ?? "#fff")}<span class="no-tr">${escapeHtml(lname(d.current))}</span><span class="d2-look-arrow">▾</span>`;
    };
    cur.title = tr("The current layer: new objects go on it (tap for the list)");
    cur.addEventListener("click", () => layerPicker((n) => commit((d) => void (d.current = n)), cur));
    lookRefresh.add(paint);
    paint();
    const tools = el("div", "d2-rlayer-tools");
    for (const n of ["LAYER", "LAYMCUR", "LAYMCH", "LAYISO", "LAYUNISO", "LAYOFF", "LAYON", "LAYFRZ", "LAYLCK", "LAYULK"]) {
      const def = findCommand(n);
      if (def) tools.append(toolButton(def, n === "LAYER" ? "d2-rbtn d2-rbtn-wide" : "d2-rbtn d2-rbtn-icon", n === "LAYER"));
    }
    box.append(cur, tools);
    return box;
  };
  const isFav = (n: string) => (aids.favs ?? []).includes(n);
  const toggleFav = (n: string) => {
    aids = { ...aids, favs: isFav(n) ? (aids.favs ?? []).filter((x) => x !== n) : [...(aids.favs ?? []), n] };
    saveAids();
    renderTools();
  };
  /** A tool's right click: favourite or not, run it. */
  const toolMenu = (def: CommandDef, x: number, y: number, slot?: Slot) =>
    app.ui.menu(x, y, [
      { label: isFav(def.name) ? "Remove from favourites" : "Add to favourites", run: () => toggleFav(def.name) },
      { label: tr(def.label), run: () => void runCommand(def) },
      "-",
      ...(slot ? [{ label: "Take off here", run: () => editGroups(slot.where, (gs) => void gs[slot.gi][1].splice(slot.ii, 1)) } as MenuRow] : []),
      { label: arranging ? "Done arranging" : "Arrange the tools…", run: () => startArranging(!arranging) },
    ]);
  /** Too wide for the screen: group by group (the least used first), the small tools lose their names - icons only. */
  const fitRibbon = () => {
    const body = ribbon.querySelector<HTMLElement>(".d2-rbody");
    if (!body) return;
    const groups = [...body.querySelectorAll<HTMLElement>(".d2-rgroup")];
    groups.forEach((g) => g.classList.remove("icons"));
    const order = ["Annotation", "Block", "@favs", "Modify", "Draw"];
    const rank = (g: HTMLElement) => {
      const i = order.indexOf(g.dataset.group ?? "");
      return i < 0 ? order.length + (groups.length - groups.indexOf(g)) : i;
    };
    for (const g of [...groups].sort((a, b) => rank(a) - rank(b))) {
      if (body.scrollWidth <= body.clientWidth + 1) break;
      g.classList.add("icons");
    }
  };
  window.addEventListener("resize", () => back.isConnected && fitRibbon(), { signal: closed.signal });
  const renderRibbon = () => {
    ribbon.replaceChildren();
    ribbon.hidden = !useRibbon();
    // (The ribbon has the layer and the look on Home: not twice, in the bar too.)
    back.classList.toggle("d2-has-ribbon", !ribbon.hidden);
    if (ribbon.hidden) return;
    const all = ribbonNow();
    const now = all.find((t) => t[0] === aids.ribbonTab) ?? all[0];
    ribbon.classList.toggle("arranging", arranging);
    const tabs = el("div", "d2-rtabs");
    for (const [name] of all) {
      const t = el("button", `d2-rtab${name === now[0] ? " on" : ""}`, name);
      t.addEventListener("click", () => ((aids.ribbonTab = name), saveAids(), renderTools()));
      tabs.append(t);
    }
    if (arranging) tabs.append(arrangeBar("ribbon"));
    else {
      const ed = el("button", "d2-rtab d2-rtab-edit", "✎");
      ed.title = tr("Arrange the tools…");
      ed.addEventListener("click", () => startArranging(true));
      tabs.append(ed);
    }
    const body = el("div", "d2-rbody");
    now[1].forEach(([gname, names], gi) => {
      const g = el("div", "d2-rgroup");
      const items = el("div", "d2-ritems");
      Object.assign(items.dataset, { drop: String(gi), where: "ribbon" });
      // (Modify on Home: many tools, all small - as a row of three-high columns.)
      const big = !(now[0] === "Home" && (gname === "Modify" || gname === "Annotation"));
      names.forEach((n, i) => {
        const def = findCommand(n);
        if (def) items.append(toolButton(def, i === 0 && big ? "d2-rbtn big" : "d2-rbtn", true, { where: "ribbon", gi, ii: i }));
      });
      if (arranging && !names.length && !gname.startsWith("@")) items.append(el("div", "d2-rnote", "Drag tools here, or +"));
      if (arranging) g.append(groupTools("ribbon", gi, gname));
      if (gname === "@layers") {
        g.append(layersPanel(), el("div", "d2-rgname", "Layers"));
      } else if (gname === "@props") {
        const box = el("div", "d2-rpanel");
        box.append(items, lookRows());
        g.append(box, el("div", "d2-rgname", "Properties"));
      } else if (gname === "@favs") {
        const favs = aids.favs ?? [];
        for (const n of favs) {
          const def = findCommand(n);
          if (def) items.append(toolButton(def, "d2-rbtn", true));
        }
        if (!favs.length) items.append(el("div", "d2-rnote", "Right click a tool: Add to favourites"));
        g.append(items, el("div", "d2-rgname", "Favourites"));
      } else g.append(items, el("div", "d2-rgname", gname));
      g.dataset.group = gname;
      body.append(g);
    });
    ribbon.append(tabs, body);
    fitRibbon();
    // (Again once the names are in the user's language - put in after this, and often longer.)
    setTimeout(() => back.isConnected && fitRibbon(), 0);
  };
  const renderTools = () => {
    toolBtns.clear();
    renderPalette();
    renderRibbon();
    highlightTool(running?.name ?? null);
  };
  const highlightTool = (name: string | null) => toolBtns.forEach((bs, n) => bs.forEach((b) => b.classList.toggle("on", n === name)));
  const showHint = (h: string | null) => {
    hintNow = h;
    askHint.textContent = h ? tr(h) : "";
    askHint.hidden = !h;
  };

  // ---- The status bar's settings.
  const refreshStatus = () => {
    for (const [k, b] of toggleEls) b.classList.toggle("on", !!aids[k]);
  };
  const aidsMenu = (k: keyof Aids, x: number, y: number) => {
    const rows: (MenuRow | "-")[] = [];
    // (OSNAP's right click opens its window, and a second one closes it again.)
    if (k === "osnap") return snapWin?.isConnected ? void (snapWin.remove(), (snapWin = null)) : osnapWindow();
    rows.push({ label: "Object snaps…", run: () => osnapWindow() });
    rows.push({ label: `${tr("Grid spacing")}: ${aids.gridStep}`, run: () => void askNum("Grid spacing", aids.gridStep, (v) => ((aids.gridStep = v), saveAids(), renderAll())) });
    rows.push({ label: `${tr("Snap spacing")}: ${aids.snapStep}`, run: () => void askNum("Snap spacing", aids.snapStep, (v) => ((aids.snapStep = v), saveAids())) });
    rows.push({ label: `${tr("Polar angle step")}: ${aids.polarDeg}°`, run: () => {}, kids: [5, 10, 15, 22.5, 30, 45, 90].map((a): MenuRow => ({ label: `${a}°`, checked: aids.polarDeg === a, run: () => ((aids.polarDeg = a), saveAids()) })) });
    rows.push({ label: "Tools on a ribbon at the top", checked: useRibbon(), run: () => ((aids.ribbon = !useRibbon()), saveAids(), renderTools()) });
    rows.push({ label: "Tools at the left", checked: !useRibbon() && aids.palette, run: () => ((aids.palette = useRibbon() || !aids.palette), (aids.ribbon = false), saveAids(), renderTools()) });
    rows.push({ label: "Arrange the tools…", run: () => startArranging(true) });
    rows.push({ label: "Drafting crosshair (instead of the pointer)", checked: !!aids.cross, run: () => ((aids.cross = !aids.cross), saveAids(), renderAll()) });
    rows.push({ label: "Command line on the bottom bar", checked: !aids.noCmd, run: () => ((aids.noCmd = !aids.noCmd), saveAids(), showCmd()) });
    app.ui.menu(x, y, rows);
  };
  /**
   * The object snaps' window: each snap with its mark drawn on a small example (a line's end, a circle's centre…),
   * its name and what it catches; a tap turns it on or off. OSNAP itself, and all on / all off, at the top.
   */
  let snapWin: HTMLElement | null = null;
  const osnapWindow = () => {
    snapWin?.remove();
    const w = el("div", "d2-osnap");
    snapWin = w;
    const head = el("div", "d2-osnap-head");
    const on = el("label", "d2-osnap-on");
    const onBox = el("input", "");
    onBox.type = "checkbox";
    onBox.checked = aids.osnap;
    onBox.addEventListener("change", () => ((aids = { ...aids, osnap: onBox.checked }), saveAids(), refreshStatus()));
    on.append(onBox, el("span", "", "Object snap on (F3)"));
    const x = el("button", "bim-close");
    x.innerHTML = icons.close;
    x.addEventListener("click", () => ((snapWin = null), w.remove()));
    head.append(el("div", "d2-osnap-title", "Object snaps"), x);
    const grid = el("div", "d2-osnap-grid");
    const paint = () => {
      grid.replaceChildren();
      for (const [m, name] of SNAP_NAMES) {
        const t = el("button", `d2-osnap-tile${aids.modes.includes(m) ? " on" : ""}`);
        t.innerHTML = snapIcon(m);
        const txt = el("span", "d2-osnap-txt");
        txt.append(el("b", "", name), el("small", "", SNAP_SAYS[m] ?? ""));
        t.append(txt);
        t.addEventListener("click", () => {
          aids = { ...aids, modes: aids.modes.includes(m) ? aids.modes.filter((v) => v !== m) : [...aids.modes, m] };
          saveAids();
          paint();
        });
        grid.append(t);
      }
    };
    paint();
    const foot = el("div", "d2-osnap-foot");
    const all = el("button", "text-btn", "Select all");
    all.addEventListener("click", () => ((aids = { ...aids, modes: SNAP_NAMES.map((n) => n[0]) }), saveAids(), paint()));
    const none = el("button", "text-btn", "Clear all");
    none.addEventListener("click", () => ((aids = { ...aids, modes: [] }), saveAids(), paint()));
    foot.append(all, none);
    w.append(head, on, grid, foot);
    back.append(w);
  };
  const askNum = async (label: string, now: number, put: (v: number) => void) => {
    const r = await app.ui.dialog(label, [{ key: "v", label, value: String(now) }]);
    const v = Number(String(r?.v ?? "").replace(",", "."));
    if (r && v > 0) put(v);
  };

  // ---- The bar: the current layer, the look of new objects.
  const swatch = (c: string) => `<span class="d2-swatch" style="background:${c}"></span>`;
  const refreshBar = () => {
    const d = doc();
    const cur = layerOf(d.current);
    layerBtn.innerHTML = `${swatch(cur?.color ?? "#fff")}<span class="no-tr">${escapeHtml(lname(d.current))}</span> ▾`;
    for (const r of [...lookRefresh]) r();
    undoBtn.disabled = !store.canUndo;
    redoBtn.disabled = !store.canRedo;
    layersBtn.classList.toggle("on", palOpen("layers"));
    propsBtn.classList.toggle("on", palOpen("props"));
  };
  const layerPicker = (put: (name: string) => void, at?: HTMLElement) => {
    const d = doc();
    const r = (at ?? layerBtn).getBoundingClientRect();
    app.ui.menu(r.left, r.bottom + 4, [
      ...d.layers.map((l): MenuRow => ({ label: `${lname(l.name)}${l.on ? "" : ` (${tr("off")})`}${l.frozen ? ` (${tr("frozen")})` : ""}${l.locked ? " 🔒" : ""}`, checked: l.name === d.current, run: () => put(l.name) })),
      "-",
      { label: "New layer…", run: () => void newLayer() },
      { label: "Layer manager…", run: () => showPal("layers") },
    ]);
  };
  layerBtn.addEventListener("click", () => layerPicker((n) => commit((d) => void (d.current = n))));
  // ---- The look - colour, linetype, lineweight: of the objects picked, or (nothing picked) of the next ones drawn.
  // Each shown with what it is (its name), a sample (the colour, the dashes, the width) and its value.
  type LookKey = "color" | "linetype" | "lineweight";
  const MEM_OF: Record<LookKey, string> = { color: "newColor", linetype: "newLt", lineweight: "newLw" };
  const LOOK_NAME: Record<LookKey, string> = { color: "Colour", linetype: "Linetype", lineweight: "Lineweight" };
  const lookRefresh = new Set<() => void>();
  const lookNow = (k: LookKey): { v: string | number | undefined; several: boolean; picked: boolean } => {
    const sel = doc().ents.filter((e) => selection.has(e.id));
    if (!sel.length) return { v: mem[MEM_OF[k]] as string | number | undefined, several: false, picked: false };
    const v0 = sel[0][k];
    const several = sel.some((e) => e[k] !== v0);
    return { v: several ? undefined : v0, several, picked: true };
  };
  const setLook = (k: LookKey, v: string | number | undefined) => {
    if (selection.size) commit((d) => void (d.ents = d.ents.map((e) => (selection.has(e.id) && !locked(e) ? withProp(e, k, v as never) : e))));
    else {
      if (v === undefined) delete mem[MEM_OF[k]];
      else mem[MEM_OF[k]] = v;
      refreshBar();
    }
  };
  /** The sample: the colour itself, the linetype's dashes, the lineweight's width (ByLayer: the current layer's). */
  const lookSample = (k: LookKey, v: string | number | undefined): string => {
    const ly = layerOf(doc().current);
    if (k === "color") return swatch((v as string | undefined) ?? ly?.color ?? "#fff");
    if (k === "linetype") {
      const pat = LINETYPES.find((x) => x[0] === ((v as string | undefined) ?? ly?.linetype ?? "continuous"))?.[2] ?? [];
      const dash = pat.length ? ` stroke-dasharray="${pat.map((x) => Math.max(1.5, Math.abs(x) * 2.2)).join(" ")}"` : "";
      return `<svg class="d2-lsample" viewBox="0 0 36 10"><path d="M1 5H35" stroke="currentColor" stroke-width="1.4"${dash}/></svg>`;
    }
    const w = (v as number | undefined) ?? ly?.lineweight ?? 0.25;
    return `<svg class="d2-lsample" viewBox="0 0 36 10"><path d="M1 5H35" stroke="currentColor" stroke-width="${Math.min(8, Math.max(0.8, w * 5)).toFixed(2)}"/></svg>`;
  };
  const lookText = (k: LookKey, n: { v: string | number | undefined; several: boolean }): string => {
    if (n.several) return tr("*several*");
    if (n.v === undefined) return tr("ByLayer");
    if (k === "color") return tr(COLORS.find((c) => c[0] === n.v)?.[1] ?? String(n.v));
    if (k === "linetype") return tr(LINETYPES.find((x) => x[0] === n.v)?.[1] ?? String(n.v));
    return `${(n.v as number).toFixed(2)} mm`;
  };
  const lookMenu = (k: LookKey, at: HTMLElement) => {
    const r = at.getBoundingClientRect();
    const now = lookNow(k).v;
    if (k === "color") return colorMenu(r.left, r.bottom + 4, now as string | undefined, (c) => setLook("color", c));
    if (k === "linetype") return app.ui.menu(r.left, r.bottom + 4, [{ label: "ByLayer", checked: now === undefined, run: () => setLook("linetype", undefined) }, ...LINETYPES.map(([lt, name]): MenuRow => ({ label: name, checked: now === lt, run: () => setLook("linetype", lt) }))]);
    app.ui.menu(r.left, r.bottom + 4, [{ label: "ByLayer", checked: now === undefined, run: () => setLook("lineweight", undefined) }, ...LINEWEIGHTS.map((w): MenuRow => ({ label: `${w.toFixed(2)} mm`, checked: now === w, run: () => setLook("lineweight", w) }))]);
  };
  /** A look's button: its name (`named`), the sample and the value ▾. */
  const lookButton = (k: LookKey, cls: string, named: boolean) => {
    const b = el("button", cls);
    const paint = () => {
      if (!b.isConnected && b.dataset.on) return void lookRefresh.delete(paint);
      b.dataset.on = "1";
      const n = lookNow(k);
      b.innerHTML = `${named ? `<span class="d2-look-k">${escapeHtml(tr(LOOK_NAME[k]))}</span>` : ""}${lookSample(k, n.v)}<span class="d2-look-v">${escapeHtml(lookText(k, n))}</span><span class="d2-look-arrow">▾</span>`;
      b.title = `${tr(LOOK_NAME[k])}: ${tr(n.picked ? "of the objects picked" : "of the next objects drawn")} (${tr("ByLayer")}: ${tr("as their layer has it")})`;
    };
    b.addEventListener("click", () => lookMenu(k, b));
    lookRefresh.add(paint);
    paint();
    return b;
  };
  propLook.append(lookButton("color", "text-btn d2-look-btn", false), lookButton("linetype", "text-btn d2-look-btn", false), lookButton("lineweight", "text-btn d2-look-btn", false));
  const colorMenu = (x: number, y: number, now: string | undefined, put: (c: string | undefined) => void, byLayer = true) => {
    const rows: MenuRow[] = [];
    if (byLayer) rows.push({ label: "ByLayer", checked: !now, run: () => put(undefined) });
    for (const [c, name] of COLORS) rows.push({ label: name, checked: now === c, run: () => put(c) });
    rows.push({
      label: "Other colour…",
      run: () => {
        const i = document.createElement("input");
        i.type = "color";
        i.value = now ?? "#ffffff";
        i.addEventListener("change", () => put(i.value));
        i.click();
      },
    });
    app.ui.menu(x, y, rows);
  };
  undoBtn.addEventListener("click", () => openThing("undo"));
  redoBtn.addEventListener("click", () => openThing("redo"));
  layersBtn.addEventListener("click", () => setPal("layers", { open: !palOpen("layers") }));
  propsBtn.addEventListener("click", () => setPal("props", { open: !palOpen("props") }));
  plotBtn.addEventListener("click", () => openThing("plot"));
  fileBtn.addEventListener("click", () => {
    const r = fileBtn.getBoundingClientRect();
    app.ui.menu(r.left, r.bottom + 4, [
      { label: "Save as DXF (with layers)", run: () => openThing("dxfout") },
      { label: "Open a DXF or DWG file into this drawing…", run: () => openThing("dxfin") },
      { label: "Save as SVG", run: () => openThing("svgout") },
    ]);
  });
  closeBtn.addEventListener("click", () => close());

  // ---- The palettes: Properties and Layers, each on its own - docked at the right (one over the other when both
  // are), or floating over the drawing where it was dragged, and sized by its corner. A palette's title bar: drag it
  // off the side to float it, to the right edge to dock it again; double click it, or its pin, to switch; × closes.
  const palOpen = (n: PalName) => !!aids.pals?.[n].open;
  const pals = {} as Record<PalName, { w: HTMLElement; body: HTMLElement; pin: HTMLButtonElement }>;
  const PAL_TITLE: Record<PalName, string> = { props: "Properties", layers: "Layers" };
  const makePal = (n: PalName) => {
    const w = el("div", "d2-pal");
    w.dataset.pal = n;
    const head = el("div", "d2-pal-head");
    const pin = el("button", "d2-pal-btn");
    const x = el("button", "d2-pal-btn");
    x.innerHTML = icons.close;
    x.title = tr("Close");
    head.append(el("span", "d2-pal-title", PAL_TITLE[n]), pin, x);
    const body = el("div", "d2-pal-body");
    const grip = el("div", "d2-pal-grip");
    w.append(head, body, grip);
    pin.addEventListener("click", () => setPal(n, { float: !aids.pals![n].float }));
    x.addEventListener("click", () => setPal(n, { open: false }));
    head.addEventListener("dblclick", (e) => e.target === pin || e.target === x || setPal(n, { float: !aids.pals![n].float }));
    // Dragging the title bar: a floating palette moves; a docked one comes off once pulled a little way.
    head.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest(".d2-pal-btn")) return;
      const st = aids.pals![n];
      const wr = work.getBoundingClientRect();
      const r = w.getBoundingClientRect();
      const from = { x: e.clientX, y: e.clientY, ox: r.left - wr.left, oy: r.top - wr.top };
      let moving = st.float;
      head.setPointerCapture(e.pointerId);
      const move = (ev: PointerEvent) => {
        const dx = ev.clientX - from.x;
        const dy = ev.clientY - from.y;
        if (!moving) {
          if (Math.hypot(dx, dy) < 24) return;
          moving = true;
          setPal(n, { float: true, x: from.ox + dx, y: from.oy + dy, w: Math.max(PAL_MIN_W[n], Math.min(r.width, 420)), h: Math.min(r.height, 460) }, false);
        }
        const p = aids.pals![n];
        p.x = Math.round(Math.max(0, Math.min(wr.width - 80, from.ox + dx)));
        p.y = Math.round(Math.max(0, Math.min(wr.height - 40, from.oy + dy)));
        w.style.left = `${p.x}px`;
        w.style.top = `${p.y}px`;
        // (Near the right edge: shown where it would dock.)
        work.classList.toggle("d2-dock-hint", ev.clientX > wr.right - 48);
      };
      const up = (ev: PointerEvent) => {
        head.removeEventListener("pointermove", move);
        head.removeEventListener("pointerup", up);
        head.removeEventListener("pointercancel", up);
        work.classList.remove("d2-dock-hint");
        if (!moving) return;
        if (ev.clientX > wr.right - 48) setPal(n, { float: false });
        else saveAids();
      };
      head.addEventListener("pointermove", move);
      head.addEventListener("pointerup", up);
      head.addEventListener("pointercancel", up);
    });
    // Sized by any edge or corner (a floating one): the side taken follows the pointer, the opposite one stays. The
    // pointer is followed on the whole page (it may be pulled well past the window, wider and taller as well as in).
    const edgeOf = (ev: PointerEvent): Edge | null => {
      if (!w.classList.contains("float")) return null;
      // (A button or a field by the edge is used as it is - it was taken for the edge, and its click came to nothing.)
      if ((ev.target as HTMLElement).closest?.("button, input, textarea, select, a, [contenteditable]")) return null;
      const r = w.getBoundingClientRect();
      const m = ev.pointerType === "mouse" ? 7 : 16;
      const n = ev.clientY < r.top + m;
      const so = ev.clientY > r.bottom - m - (ev.target === grip ? 10 : 0);
      const we = ev.clientX < r.left + m;
      const ea = ev.clientX > r.right - m - (ev.target === grip ? 10 : 0);
      const e = `${n ? "n" : so ? "s" : ""}${we ? "w" : ea ? "e" : ""}`;
      return (e || null) as Edge | null;
    };
    const CUR: Record<Edge, string> = { n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize", ne: "nesw-resize", sw: "nesw-resize", nw: "nwse-resize", se: "nwse-resize" };
    w.addEventListener("pointermove", (ev) => {
      if (ev.buttons) return;
      const e = edgeOf(ev);
      w.style.cursor = e ? CUR[e] : "";
    });
    w.addEventListener(
      "pointerdown",
      (ev) => {
        if (ev.button !== 0) return;
        const edge = edgeOf(ev);
        if (!edge) return;
        ev.preventDefault();
        ev.stopPropagation();
        const p = aids.pals![n];
        const wr = work.getBoundingClientRect();
        const r0 = { left: w.offsetLeft, top: w.offsetTop, width: w.offsetWidth, height: w.offsetHeight };
        const x0 = ev.clientX;
        const y0 = ev.clientY;
        const move = (m: PointerEvent) => {
          const b = resizeTarget(r0, edge, m.clientX - x0, m.clientY - y0, { minW: Math.min(PAL_MIN_W[n], wr.width - 4), minH: 160, maxW: wr.width - 4, maxH: wr.height - 4 });
          Object.assign(p, { x: Math.round(Math.max(0, b.left)), y: Math.round(Math.max(0, b.top)), w: Math.round(b.width), h: Math.round(b.height) });
          Object.assign(w.style, { left: `${p.x}px`, top: `${p.y}px`, width: `${p.w}px`, height: `${p.h}px` });
        };
        const up = () => {
          removeEventListener("pointermove", move, true);
          removeEventListener("pointerup", up, true);
          removeEventListener("pointercancel", up, true);
          saveAids();
        };
        addEventListener("pointermove", move, true);
        addEventListener("pointerup", up, true);
        addEventListener("pointercancel", up, true);
      },
      true,
    );
    // A floating palette tapped comes to the front - by its place in the stack, never by being put into the page
    // again: a thing taken out and put back between the press and the release is given no click, and every button
    // of a floating palette (New, ⋯, the layer switches, its own ×) did nothing.
    w.addEventListener("pointerdown", () => w.classList.contains("float") && palToFront(n), true);
    pals[n] = { w, body, pin };
  };
  const palToFront = (n: PalName) => {
    for (const k of ["props", "layers"] as PalName[]) if (pals[k]) pals[k].w.style.zIndex = k === n && aids.pals![k].float ? "9" : "";
  };
  makePal("props");
  makePal("layers");
  // The docked palettes made wider or narrower by their left edge, and the line between two docked ones moved.
  const sideEdge = el("div", "d2-side-edge");
  sideEdge.title = tr("Drag: wider or narrower");
  const sideSplit = el("div", "d2-side-split");
  sideSplit.title = tr("Drag: more room for one or the other");
  const dragLine = (h: HTMLElement, onMove: (m: PointerEvent, r: DOMRect) => void) =>
    h.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      const r = side.getBoundingClientRect();
      const move = (m: PointerEvent) => onMove(m, r);
      const up = () => {
        removeEventListener("pointermove", move, true);
        removeEventListener("pointerup", up, true);
        removeEventListener("pointercancel", up, true);
        saveAids();
        renderAll();
      };
      addEventListener("pointermove", move, true);
      addEventListener("pointerup", up, true);
      addEventListener("pointercancel", up, true);
    });
  dragLine(sideEdge, (m, r) => {
    aids.sideW = Math.round(Math.max(240, Math.min(innerWidth * 0.6, r.right - m.clientX)));
    side.style.width = `${aids.sideW}px`;
  });
  dragLine(sideSplit, (m, r) => {
    aids.split = Math.max(0.15, Math.min(0.85, (m.clientY - r.top) / r.height));
    layoutPals();
  });
  sideEdge.addEventListener("dblclick", () => ((aids.sideW = undefined), (side.style.width = ""), saveAids()));
  const lBody = pals.layers.body;
  const pBody = pals.props.body;
  /** A palette changed (opened, closed, floated, docked, moved): kept, and laid out again. */
  const setPal = (n: PalName, patch: Partial<PalState>, save = true) => {
    aids = { ...aids, pals: { ...aids.pals!, [n]: { ...aids.pals![n], ...patch } } };
    if (save) saveAids();
    refreshSide();
  };
  const showPal = (n: PalName) => setPal(n, { open: true });
  const layoutPals = () => {
    const wr = work.getBoundingClientRect();
    for (const n of ["props", "layers"] as PalName[]) {
      const st = aids.pals![n];
      const { w, pin } = pals[n];
      // (Laid out again with every drawing of the page: nothing is touched that is as it should be already - a
      // button whose picture is put in again, or a palette put into the page again, while it is pressed gets no click.)
      if (pin.dataset.float !== String(st.float)) {
        pin.dataset.float = String(st.float);
        pin.innerHTML = st.float ? DOCK_ICON : FLOAT_ICON;
        pin.title = tr(st.float ? "Dock at the right" : "Float (drag the title bar anywhere)");
      }
      w.classList.toggle("float", st.float);
      if (!st.float) w.style.zIndex = "";
      if (!st.open) {
        w.remove();
        continue;
      }
      if (st.float) {
        // (Kept on screen when the window got smaller.)
        const x = Math.max(0, Math.min(Math.max(0, wr.width - 120), st.x));
        const y = Math.max(0, Math.min(Math.max(0, wr.height - 60), st.y));
        // (One kept narrower than its rows - from before - is as wide as they need.)
        Object.assign(w.style, { left: `${x}px`, top: `${y}px`, width: `${Math.max(Math.min(PAL_MIN_W[n], wr.width - 8), st.w)}px`, height: `${st.h}px` });
        if (w.parentElement !== work) work.append(w);
      } else {
        Object.assign(w.style, { left: "", top: "", width: "", height: "" });
        if (w.parentElement !== side) side.append(w);
      }
    }
    // Docked: Properties first, Layers under it (the line between them pulled up or down shares the height).
    const both = pals.props.w.parentElement === side && pals.layers.w.parentElement === side;
    if (both) {
      const order = [...side.children].filter((c) => c !== sideEdge);
      if (order[0] !== pals.props.w || order[1] !== sideSplit || order[2] !== pals.layers.w) side.append(pals.props.w, sideSplit, pals.layers.w);
    } else if (sideSplit.isConnected) sideSplit.remove();
    const k = aids.split ?? 0.5;
    pals.props.w.style.flex = both ? `${k} 1 0` : "";
    pals.layers.w.style.flex = both ? `${1 - k} 1 0` : "";
    if (aids.sideW) side.style.width = `${Math.round(Math.min(aids.sideW, Math.max(240, innerWidth * 0.6)))}px`;
    if (side.firstElementChild !== sideEdge) side.prepend(sideEdge);
    side.hidden = !side.querySelector(".d2-pal");
  };
  window.addEventListener("resize", () => back.isConnected && layoutPals(), { signal: closed.signal });
  /**
   * A button of the workspace held down (in a palette, on the bar, on the ribbon), until its click has been given:
   * what the palettes and the bar show is not built again under it. The drawing is drawn again for many reasons - a
   * value typed in Properties is taken the moment another button is pressed - and a button built again between the
   * press and the release is another button: the click was lost, and the button seemed dead "now and then".
   */
  let uiHeld = false;
  let uiStale = false;
  const uiFlush = () => {
    if (!uiStale || uiHeld) return;
    uiStale = false;
    if (back.isConnected) refreshSide();
  };
  const uiRelease = () => {
    if (!uiHeld) return;
    uiHeld = false;
    uiFlush();
  };
  back.addEventListener(
    "pointerdown",
    (e) => {
      const t = e.target as Element | null;
      uiHeld = e.button === 0 && !!t && !svg.contains(t) && !!t.closest?.("button, .d2-pal, .d2-bar, .d2-ribbon, .d2-status");
    },
    true,
  );
  // (The click itself: its own handlers find the palettes free to build what they change - what was put off comes after them.)
  back.addEventListener(
    "click",
    () => {
      if (!uiHeld) return;
      uiHeld = false;
      if (uiStale) window.setTimeout(uiFlush, 0);
    },
    true,
  );
  const uiUp = () => window.setTimeout(uiRelease, 0);
  window.addEventListener("pointerup", uiUp, true);
  window.addEventListener("pointercancel", uiUp, true);
  // (Let go outside the window: the next move with no button down says so.)
  back.addEventListener("pointermove", (e) => uiHeld && !e.buttons && uiRelease(), true);
  const refreshSide = () => {
    layoutPals();
    if (uiHeld) return void (uiStale = true);
    uiStale = false;
    refreshBar();
    if (palOpen("layers")) renderLayers();
    if (palOpen("props")) renderProps();
  };
  const newLayer = async () => {
    const d = doc();
    let n = 1;
    while (d.layers.some((l) => l.name === `Layer${n}`)) n++;
    const r = await app.ui.dialog("New layer", [{ key: "name", label: "Name", value: `Layer${n}` }]);
    const name = r?.name?.trim();
    if (!name) return;
    if (doc().layers.some((l) => l.name === name)) return void app.ui.toast("There is a layer of that name already", "error");
    commit((dd) => {
      dd.layers.push({ name, color: "#ffffff", linetype: "continuous", lineweight: -1, on: true, frozen: false, locked: false, plot: true });
      dd.current = name;
    });
  };
  const putLayer = (name: string, patch: Partial<Layer2D>) =>
    commit((d) => {
      const l = d.layers.find((x) => x.name === name);
      if (!l) return;
      if (patch.name && patch.name !== name) {
        if (name === DEFAULT_LAYER) return;
        if (d.layers.some((x) => x.name === patch.name)) return;
        for (const e of d.ents) if (e.layer === name) e.layer = patch.name;
        for (const b of Object.values(d.blocks)) for (const e of b.ents) if (e.layer === name) e.layer = patch.name;
        if (d.current === name) d.current = patch.name;
      }
      // The current layer can't be frozen or turned off (as AutoCAD asks).
      if (name === d.current && (patch.frozen === true || patch.on === false)) {
        if (patch.frozen) return void app.ui.toast("The current layer can't be frozen - make another current first", "error");
      }
      Object.assign(l, patch);
    });
  let layerFilter = "";
  /** The layers listed again - after the press, when a button of the workspace is held (see uiHeld). */
  const redrawLayers = () => (uiHeld ? void (uiStale = true) : renderLayers());
  /** Each listed layer's rename in its place (F2: the current one's). */
  const renamers = new Map<string, () => void>();
  const renderLayers = () => {
    renamers.clear();
    const d = doc();
    lBody.replaceChildren();
    const head = el("div", "d2-side-head");
    head.append(el("span", "d2-side-title", ""));
    const add1 = el("button", "text-btn", "New");
    add1.title = "New layer";
    add1.addEventListener("click", () => void newLayer());
    const more = el("button", "text-btn", "⋯");
    more.addEventListener("click", (e) => layerMore(e.clientX, e.clientY));
    head.append(add1, more);
    lBody.append(head);
    const find = el("input", "d2-filter");
    find.placeholder = tr("Filter layers…");
    find.value = layerFilter;
    find.addEventListener("input", () => ((layerFilter = find.value), renderLayers(), lBody.querySelector<HTMLInputElement>(".d2-filter")?.focus()));
    find.addEventListener("keydown", (e) => e.stopPropagation());
    lBody.append(find);
    const table = el("div", "d2-layers");
    const counts = new Map<string, number>();
    for (const e of d.ents) counts.set(e.layer, (counts.get(e.layer) ?? 0) + 1);
    for (const l of d.layers) {
      if (layerFilter && !l.name.toLowerCase().includes(layerFilter.toLowerCase())) continue;
      const row = el("div", `d2-layer${l.name === d.current ? " current" : ""}`);
      const cur = el("button", "d2-lcur", l.name === d.current ? "✔" : "");
      cur.title = tr("Make current");
      cur.addEventListener("click", () => commit((dd) => void (dd.current = l.name)));
      const nm = el("span", "d2-lname no-tr", lname(l.name));
      // (The count's own word: 1 obiekt, 2 obiekty, 5 obiektów - "objects" alone gave "0 obiekty".)
      nm.title = `${lname(l.name)} - ${tr(`${counts.get(l.name) ?? 0} objects`)} (${tr("double click to rename")})`;
      // Renamed in its place: double click (or right click → Rename, or F2 on the current one), Enter keeps it, Esc not.
      const rename = () => {
        if (l.name === DEFAULT_LAYER) return app.ui.toast("Layer 0 can't be renamed");
        const inp = el("input", "d2-lname-edit no-tr");
        inp.value = l.name;
        let done = false;
        const finish = (keep: boolean) => {
          if (done) return;
          done = true;
          const v = inp.value.trim();
          if (keep && v && v !== l.name) {
            if (doc().layers.some((x) => x.name === v)) return void (app.ui.toast(`${tr("There is a layer of that name already")}: ${v}`, "error"), redrawLayers());
            return putLayer(l.name, { name: v });
          }
          // (The name left by pressing another button of the palette: that button is not built again under the press.)
          redrawLayers();
        };
        inp.addEventListener("keydown", (e) => {
          e.stopPropagation();
          if (e.key === "Enter") finish(true);
          if (e.key === "Escape") finish(false);
        });
        inp.addEventListener("blur", () => finish(true));
        nm.replaceWith(inp);
        inp.focus();
        inp.select();
      };
      renamers.set(l.name, rename);
      nm.addEventListener("dblclick", rename);
      const ren = el("button", "d2-lbtn d2-lren", "✎");
      ren.title = tr("Rename layer");
      ren.disabled = l.name === DEFAULT_LAYER;
      ren.addEventListener("click", rename);
      const tg = (on: boolean, icon: string, offIcon: string, t: string, run: () => void) => {
        const b = el("button", `d2-lbtn${on ? " on" : ""}`, on ? icon : offIcon);
        b.title = tr(t);
        b.addEventListener("click", run);
        return b;
      };
      const color = el("button", "d2-lcolor");
      color.innerHTML = swatch(l.color);
      color.title = tr("Colour");
      color.addEventListener("click", (e) => colorMenu(e.clientX, e.clientY, l.color, (c) => putLayer(l.name, { color: c ?? "#ffffff" }), false));
      const lt = el("button", "d2-lsel", LINETYPES.find((x) => x[0] === l.linetype)?.[1] ?? l.linetype);
      lt.title = tr("Linetype");
      lt.addEventListener("click", (e) => app.ui.menu(e.clientX, e.clientY, LINETYPES.map(([k, name]): MenuRow => ({ label: name, checked: l.linetype === k, run: () => putLayer(l.name, { linetype: k }) }))));
      const lw = el("button", "d2-lsel no-tr", l.lineweight < 0 ? tr("Default") : l.lineweight.toFixed(2));
      lw.title = tr("Lineweight");
      lw.addEventListener("click", (e) => app.ui.menu(e.clientX, e.clientY, [{ label: "Default", checked: l.lineweight < 0, run: () => putLayer(l.name, { lineweight: -1 }) }, ...LINEWEIGHTS.map((w): MenuRow => ({ label: `${w.toFixed(2)} mm`, checked: l.lineweight === w, run: () => putLayer(l.name, { lineweight: w }) }))]));
      row.append(
        cur,
        nm,
        ren,
        tg(l.on, "💡", "○", "On / off", () => putLayer(l.name, { on: !l.on })),
        tg(!l.frozen, "☀", "❄", "Freeze / thaw (frozen: hidden and left out of everything)", () => putLayer(l.name, { frozen: !l.frozen })),
        tg(!l.locked, "🔓", "🔒", "Lock / unlock (locked: seen and snapped to, not changed)", () => putLayer(l.name, { locked: !l.locked })),
        color,
        lt,
        lw,
        tg(l.plot, "🖨", "⊘", "Printed or not", () => putLayer(l.name, { plot: !l.plot })),
      );
      row.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        app.ui.menu(e.clientX, e.clientY, [
          { label: "Make current", run: () => commit((dd) => void (dd.current = l.name)) },
          { label: "Rename layer", shortcut: "F2", disabled: l.name === DEFAULT_LAYER, run: rename },
          { label: "Select its objects", run: () => ((selection = new Set(doc().ents.filter((v) => v.layer === l.name).map((v) => v.id))), renderAll()) },
          { label: "Isolate (only this one on)", run: () => commit((dd) => dd.layers.forEach((x) => (x.on = x.name === l.name))) },
          { label: "Transparency…", run: () => void askNum("Transparency (0-90 %)", l.transparency ?? 0, (v) => putLayer(l.name, { transparency: Math.min(90, Math.max(0, v)) })) },
          { label: "Merge into another layer…", disabled: l.name === DEFAULT_LAYER, run: () => layerPicker((to) => mergeLayer(l.name, to), row) },
          { label: "Delete layer", disabled: l.name === DEFAULT_LAYER || l.name === d.current, run: () => deleteLayer(l.name) },
        ]);
      });
      table.append(row);
    }
    lBody.append(table);
    lBody.append(el("div", "d2-side-note", "Right click a layer for more. Off: hidden. Frozen: hidden and left out of picking, snaps and zoom. Locked: shown, not changed."));
  };
  const mergeLayer = (from: string, to: string) =>
    commit((d) => {
      if (from === to) return;
      for (const e of d.ents) if (e.layer === from) e.layer = to;
      d.layers = d.layers.filter((l) => l.name !== from);
      if (d.current === from) d.current = to;
    });
  const deleteLayer = (name: string) => {
    const n = doc().ents.filter((e) => e.layer === name).length;
    if (n) return void app.ui.toast(`${tr("The layer still has objects on it")}: ${n} - ${tr("merge it into another, or erase them first")}`, "error");
    commit((d) => void (d.layers = d.layers.filter((l) => l.name !== name)));
  };
  const layerMore = (x: number, y: number) => {
    const d = doc();
    const states = d.layerStates ?? [];
    app.ui.menu(x, y, [
      { label: "All layers on and thawed", run: () => commit((dd) => dd.layers.forEach((l) => ((l.on = true), (l.frozen = false)))) },
      { label: "Unlock all layers", run: () => commit((dd) => dd.layers.forEach((l) => (l.locked = false))) },
      { label: "Delete layers with nothing on them", run: () => commit((dd) => void (dd.layers = dd.layers.filter((l) => l.name === DEFAULT_LAYER || l.name === dd.current || dd.ents.some((e) => e.layer === l.name)))) },
      "-",
      {
        label: "Save layer state…",
        run: async () => {
          const r = await app.ui.dialog("Save layer state", [{ key: "n", label: "Name", value: `State ${states.length + 1}` }]);
          const n = r?.n?.trim();
          if (!n) return;
          commit((dd) => void (dd.layerStates = [...(dd.layerStates ?? []).filter((s) => s.name !== n), { name: n, layers: dd.layers.map((l) => ({ name: l.name, on: l.on, frozen: l.frozen, locked: l.locked })) }]));
        },
      },
      ...states.map((s): MenuRow => ({
        label: `${tr("Restore")}: ${s.name}`,
        run: () =>
          commit((dd) => {
            for (const l of dd.layers) {
              const k = s.layers.find((v) => v.name === l.name);
              if (k) Object.assign(l, { on: k.on, frozen: k.frozen, locked: k.locked });
            }
          }),
      })),
    ]);
  };

  /** Properties of the picked objects (one: all of its own; several: those they share). */
  const renderProps = () => {
    const d = doc();
    pBody.replaceChildren();
    const sel = d.ents.filter((e) => selection.has(e.id));
    const head = el("div", "d2-side-head");
    // (What is picked, as its heading; nothing picked: the palette's own title says it.)
    head.append(el("span", "d2-side-title", sel.length ? `${sel.length === 1 ? tr(KIND[sel[0].t] ?? sel[0].t) : tr(`${sel.length} objects`)}` : ""));
    if (sel.length) pBody.append(head);
    if (!sel.length) {
      // (A drawing tool: how drawing goes; any other tool: its own few words - not "click or drag to draw".)
      if (running) pBody.append(el("div", "d2-side-note", `${tr(running.label)}: ${tr(TOOL_NOTE[running.name] ?? (running.group === "Draw" ? "click or drag to draw; the length and the angle are typed in mm and degrees in the boxes by the line. Esc puts the tool away." : running.hint))}`));
      if (running?.name === "HATCH") hatchSettings();
      else pBody.append(el("div", "d2-side-note", "Nothing picked. Tap objects (or drag a window: left to right takes what is wholly inside; right to left, what it touches). Their properties show here."));
      drawingSettings();
      return;
    }
    const putAll = (fn: (e: Ent2D) => Ent2D) => commit((dd) => void (dd.ents = dd.ents.map((e) => (selection.has(e.id) && !locked(e) ? fn(e) : e))));
    const same = <T,>(get: (e: Ent2D) => T): T | undefined => {
      const v = get(sel[0]);
      return sel.every((e) => JSON.stringify(get(e)) === JSON.stringify(v)) ? v : undefined;
    };
    const row = (label: string, ctl: HTMLElement) => {
      const r = el("label", "d2-prop");
      r.append(el("span", "d2-prop-k", label), ctl);
      pBody.append(r);
    };
    const btn = (text: string, run: (b: HTMLButtonElement) => void) => {
      const b = el("button", "d2-prop-v");
      b.innerHTML = text;
      b.addEventListener("click", () => run(b));
      return b;
    };
    const lname = same((e) => e.layer);
    row("Layer", btn(lname !== undefined ? `${swatch(layerOf(lname)?.color ?? "#fff")} ${escapeHtml(lname)}` : tr("*several*"), (b) => layerPicker((l) => putAll((e) => ({ ...e, layer: l })), b)));
    const col = same((e) => e.color);
    row("Colour", btn(col ? swatch(col) : tr(sel.every((e) => !e.color) ? "ByLayer" : "*several*"), (b) => {
      const r = b.getBoundingClientRect();
      colorMenu(r.left, r.bottom, col, (c) => putAll((e) => withProp(e, "color", c)));
    }));
    const lt = same((e) => e.linetype);
    row("Linetype", btn(tr(lt ? LINETYPES.find((x) => x[0] === lt)?.[1] ?? lt : sel.every((e) => !e.linetype) ? "ByLayer" : "*several*"), (b) => {
      const r = b.getBoundingClientRect();
      app.ui.menu(r.left, r.bottom, [{ label: "ByLayer", run: () => putAll((e) => withProp(e, "linetype", undefined)) }, ...LINETYPES.map(([k, name]): MenuRow => ({ label: name, checked: lt === k, run: () => putAll((e) => withProp(e, "linetype", k)) }))]);
    }));
    const lw = same((e) => e.lineweight);
    row("Lineweight", btn(lw !== undefined ? `${lw.toFixed(2)} mm` : tr(sel.every((e) => e.lineweight === undefined) ? "ByLayer" : "*several*"), (b) => {
      const r = b.getBoundingClientRect();
      app.ui.menu(r.left, r.bottom, [{ label: "ByLayer", run: () => putAll((e) => withProp(e, "lineweight", undefined)) }, ...LINEWEIGHTS.map((w): MenuRow => ({ label: `${w.toFixed(2)} mm`, checked: lw === w, run: () => putAll((e) => withProp(e, "lineweight", w)) }))]);
    }));
    // Sizes, for one object.
    const numRow = (label: string, v: number, put: (x: number) => Ent2D | null, digits = 4) => {
      const i = el("input", "d2-prop-in no-tr");
      i.value = String(Math.round(v * 10 ** digits) / 10 ** digits);
      i.inputMode = "decimal";
      i.addEventListener("keydown", (e) => e.stopPropagation());
      i.addEventListener("change", () => {
        const x = Number(i.value.replace(",", "."));
        if (!Number.isFinite(x)) return;
        const n = put(x);
        if (n) commit((dd) => void (dd.ents = dd.ents.map((e) => (e.id === n.id ? n : e))));
      });
      row(label, i);
    };
    const textRow = (label: string, v: string, put: (x: string) => Ent2D) => {
      const i = el("input", "d2-prop-in no-tr");
      i.value = v;
      i.addEventListener("keydown", (e) => e.stopPropagation());
      i.addEventListener("change", () => {
        const n = put(i.value);
        commit((dd) => void (dd.ents = dd.ents.map((e) => (e.id === n.id ? n : e))));
      });
      row(label, i);
    };
    const R = 180 / Math.PI;
    // A text's, a dimension's or a leader's face: the drawing faces, one's own, or a font file added.
    const fontRow = (e: Ent2D & { font?: string }) => {
      const now = e.font ?? "";
      const name = BUILTIN_FONTS.find((x) => x[1] === now)?.[0] ?? now;
      row("Font", btn(escapeHtml(tr(name || "Drafting (ISO)")), (b) => {
        const r = b.getBoundingClientRect();
        const set = (fam: string) => commit((dd) => void (dd.ents = dd.ents.map((x) => (x.id === e.id ? ({ ...x, font: fam || undefined } as Ent2D) : x))));
        app.ui.menu(r.left, r.bottom, [
          ...BUILTIN_FONTS.map(([label, fam]): MenuRow => ({ label, checked: now === fam, run: () => set(fam) })),
          ...ownFonts().map((fam): MenuRow => ({ label: fam, checked: now === fam, run: () => set(fam) })),
          "-",
          { label: "Add a font file (.ttf, .otf)…", run: () => void pickFontFile().then((fam) => fam && set(fam)) },
        ]);
      }));
    };
    // A dimension's or a leader's arrows: its own size and kind, or the dimension style's.
    const arrowRows = (e: Ent2D & { t: "dim" | "leader" }) => {
      numRow("Arrow size (0: the style's)", e.arrow ?? 0, (a) => ({ ...e, arrow: a > 0 ? a : undefined }));
      const k = e.arrowKind;
      row("Arrowhead", btn(tr(k ? ARROWS.find((a) => a[0] === k)?.[1] ?? k : "As the style"), (b) => {
        const r = b.getBoundingClientRect();
        app.ui.menu(r.left, r.bottom, [
          { label: "As the style", checked: !k, run: () => commit((dd) => void (dd.ents = dd.ents.map((x) => (x.id === e.id ? ({ ...x, arrowKind: undefined } as Ent2D) : x)))) },
          ...ARROWS.map(([ak, name]): MenuRow => ({ label: name, checked: k === ak, run: () => commit((dd) => void (dd.ents = dd.ents.map((x) => (x.id === e.id ? ({ ...x, arrowKind: ak } as Ent2D) : x)))) })),
        ]);
      }));
    };
    if (sel.length === 1) {
      const e = sel[0];
      pBody.append(el("div", "d2-prop-sep", "Geometry"));
      if (e.t === "line") {
        numRow("Start X", e.a[0], (x) => ({ ...e, a: [x, e.a[1]] }));
        numRow("Start Y", e.a[1], (y) => ({ ...e, a: [e.a[0], y] }));
        numRow("End X", e.b[0], (x) => ({ ...e, b: [x, e.b[1]] }));
        numRow("End Y", e.b[1], (y) => ({ ...e, b: [e.b[0], y] }));
        numRow("Length", dist(e.a, e.b), (L) => (L > 0 ? { ...e, b: add(e.a, mul(unit(sub(e.b, e.a)), L)) } : null));
        numRow("Angle", norm(angleOf(sub(e.b, e.a))) * R, (a) => ({ ...e, b: add(e.a, polar([0, 0], dist(e.a, e.b), a / R)) }));
      } else if (e.t === "circle") {
        numRow("Centre X", e.c[0], (x) => ({ ...e, c: [x, e.c[1]] }));
        numRow("Centre Y", e.c[1], (y) => ({ ...e, c: [e.c[0], y] }));
        numRow("Radius", e.r, (r) => (r > 0 ? { ...e, r } : null));
        numRow("Diameter", 2 * e.r, (D) => (D > 0 ? { ...e, r: D / 2 } : null));
        numRow("Circumference", 2 * Math.PI * e.r, (L) => (L > 0 ? { ...e, r: L / (2 * Math.PI) } : null));
        numRow("Area", Math.PI * e.r * e.r, (A) => (A > 0 ? { ...e, r: Math.sqrt(A / Math.PI) } : null));
      } else if (e.t === "arc") {
        numRow("Centre X", e.c[0], (x) => ({ ...e, c: [x, e.c[1]] }));
        numRow("Centre Y", e.c[1], (y) => ({ ...e, c: [e.c[0], y] }));
        numRow("Radius", e.r, (r) => (r > 0 ? { ...e, r } : null));
        numRow("Start angle", norm(e.a0) * R, (a) => ({ ...e, a0: a / R }));
        numRow("End angle", norm(e.a1) * R, (a) => ({ ...e, a1: a / R }));
        pBody.append(info("Arc length", pathLength(e)));
      } else if (e.t === "pline") {
        const closed = el("input", "");
        closed.type = "checkbox";
        closed.checked = !!e.closed;
        closed.addEventListener("change", () => commit((dd) => void (dd.ents = dd.ents.map((v) => (v.id === e.id ? ({ ...v, closed: closed.checked || undefined } as Ent2D) : v)))));
        row("Closed", closed);
        numRow("Width", e.width ?? 0, (w) => ({ ...e, width: w > 0 ? w : undefined }));
        pBody.append(info("Length", pathLength(e)));
        const a = areaOf(e);
        if (a) pBody.append(info("Area", a.area));
        pBody.append(info("Points", e.pts.length, 0));
      } else if (e.t === "text") {
        textRow("Contents", e.text, (s) => ({ ...e, text: s }));
        numRow("Height", e.h, (h) => (h > 0 ? { ...e, h } : null));
        numRow("Rotation", (e.rot ?? 0) * R, (a) => ({ ...e, rot: a / R || undefined }));
        numRow("Width (paragraph; 0: one line)", e.width ?? 0, (w) => ({ ...e, width: w > 0 ? w : undefined }));
        const al = btn(tr(e.align === "center" ? "Centre" : e.align === "right" ? "Right" : "Left"), (b) => {
          const r = b.getBoundingClientRect();
          app.ui.menu(r.left, r.bottom, (["left", "center", "right"] as const).map((v): MenuRow => ({ label: v === "center" ? "Centre" : v === "right" ? "Right" : "Left", checked: (e.align ?? "left") === v, run: () => commit((dd) => void (dd.ents = dd.ents.map((x) => (x.id === e.id ? ({ ...x, align: v === "left" ? undefined : v } as Ent2D) : x)))) })));
        });
        row("Justify", al);
        const bold = el("input", "");
        bold.type = "checkbox";
        bold.checked = !!e.bold;
        bold.addEventListener("change", () => commit((dd) => void (dd.ents = dd.ents.map((x) => (x.id === e.id ? ({ ...x, bold: bold.checked || undefined } as Ent2D) : x)))));
        row("Bold", bold);
        const ital = el("input", "");
        ital.type = "checkbox";
        ital.checked = !!e.italic;
        ital.addEventListener("change", () => commit((dd) => void (dd.ents = dd.ents.map((x) => (x.id === e.id ? ({ ...x, italic: ital.checked || undefined } as Ent2D) : x)))));
        row("Italic", ital);
        fontRow(e);
      } else if (e.t === "dim") {
        textRow("Text (<>: the value)", e.text ?? "<>", (s) => ({ ...e, text: s === "<>" || !s ? undefined : s }));
        numRow("Text height (0: the style's)", e.h ?? 0, (h) => ({ ...e, h: h > 0 ? h : undefined }));
        arrowRows(e);
        fontRow(e);
      } else if (e.t === "leader") {
        textRow("Text", e.text, (s) => ({ ...e, text: s }));
        numRow("Text height", e.h ?? d.textHeight, (h) => (h > 0 ? { ...e, h } : null));
        arrowRows(e);
        fontRow(e);
        pBody.append(info("Arrows", 1 + (e.more?.length ?? 0), 0));
      } else if (e.t === "hatch") {
        const pat = btn(tr(HATCH_NAMES.find((x) => x[0] === e.pattern)?.[1] ?? e.pattern), (b) => {
          const r = b.getBoundingClientRect();
          app.ui.menu(r.left, r.bottom, HATCH_NAMES.map(([k, name]): MenuRow => ({ label: name, checked: e.pattern === k, run: () => commit((dd) => void (dd.ents = dd.ents.map((x) => (x.id === e.id ? ({ ...x, pattern: k } as Ent2D) : x)))) })));
        });
        // ("Pattern" alone is an array of copies in other languages.)
        row("Hatch pattern", pat);
        numRow("Pattern scale", e.scale, (s) => (s > 0 ? { ...e, scale: s } : null));
        numRow("Pattern angle", e.angle * R, (a) => ({ ...e, angle: a / R }));
        pBody.append(info("Area", areaOf(e)?.area ?? 0));
      } else if (e.t === "insert") {
        pBody.append(info("Block", e.block));
        numRow("X", e.p[0], (x) => ({ ...e, p: [x, e.p[1]] }));
        numRow("Y", e.p[1], (y) => ({ ...e, p: [e.p[0], y] }));
        numRow(scaleWord(), e.sx, (s) => (s ? { ...e, sx: s, sy: s } : null));
        numRow("Rotation", e.rot * R, (a) => ({ ...e, rot: a / R }));
      } else if (e.t === "ellipse") {
        numRow("Major radius", e.rx, (r) => (r > 0 ? { ...e, rx: r } : null));
        numRow("Minor radius", e.ry, (r) => (r > 0 ? { ...e, ry: r } : null));
        numRow("Rotation", e.rot * R, (a) => ({ ...e, rot: a / R }));
      } else if (e.t === "point") {
        numRow("X", e.p[0], (x) => ({ ...e, p: [x, e.p[1]] }));
        numRow("Y", e.p[1], (y) => ({ ...e, p: [e.p[0], y] }));
      } else if (e.t === "cloud") {
        numRow("Arc length", e.arc, (a) => (a > 0 ? { ...e, arc: a } : null));
        const inv = el("input", "");
        inv.type = "checkbox";
        inv.checked = !!e.inv;
        inv.addEventListener("change", () => commit((dd) => void (dd.ents = dd.ents.map((x) => (x.id === e.id ? ({ ...x, inv: inv.checked || undefined } as Ent2D) : x)))));
        row("Arcs turned in", inv);
        pBody.append(info("Corners", e.pts.length, 0));
      } else if (e.t === "table") {
        numRow("Text height", e.h, (h) => (h > 0 ? { ...e, h, rowH: h * 2.2 } : null));
        pBody.append(el("div", "d2-side-note", "Double click the table to type in its cells."));
      }
      pBody.append(el("div", "d2-side-note no-tr", describe(e)));
    } else {
      const L = sel.reduce((s, e) => s + (["line", "arc", "pline", "circle", "spline", "ellipse"].includes(e.t) ? pathLength(e) : 0), 0);
      if (L) pBody.append(info("Total length", L));
      const kinds = new Map<string, number>();
      for (const e of sel) kinds.set(e.t, (kinds.get(e.t) ?? 0) + 1);
      pBody.append(el("div", "d2-side-note", [...kinds].map(([k, n]) => `${n} × ${tr(KIND[k] ?? k)}`).join(", ")));
    }
  };
  /** Hatch at work: its pattern (each drawn small), scale and angle - changed while picking, the preview following. */
  const hatchSettings = () => {
    pBody.append(el("div", "d2-prop-sep", "Hatch"));
    const grid = el("div", "d2-hatch-grid");
    const sq: V2[] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    for (const [k, name] of HATCH_NAMES) {
      const b = el("button", `d2-hatch-sw${mem.hPat === k || (!mem.hPat && k === "ansi31") ? " on" : ""}`);
      b.title = tr(name);
      const body = entSVG({ id: "_", layer: "0", t: "hatch", loops: [sq], pattern: k, scale: 0.5, angle: 0 } as Ent2D, doc(), { ...look(), picked: undefined }, 0, undefined);
      b.innerHTML = `<svg viewBox="-0.5 -10.5 11 11" width="34" height="34"><g transform="scale(1 -1)">${body}<rect x="0" y="0" width="10" height="10" fill="none" stroke="currentColor" stroke-width="0.4"/></g></svg>`;
      b.append(el("span", "d2-hatch-name", name));
      b.addEventListener("click", () => ((mem.hPat = k), renderProps(), renderOverlay()));
      grid.append(b);
    }
    pBody.append(grid);
    const num = (label: string, v: number, set: (x: number) => void) => {
      const r = el("label", "d2-prop");
      const i = el("input", "d2-prop-in no-tr");
      i.value = String(Math.round(v * 1000) / 1000);
      i.inputMode = "decimal";
      i.addEventListener("keydown", (e) => e.stopPropagation());
      i.addEventListener("change", () => {
        const x = Number(i.value.replace(",", "."));
        if (Number.isFinite(x)) set(x), renderOverlay();
      });
      r.append(el("span", "d2-prop-k", label), i);
      pBody.append(r);
    };
    // (Named for what they are: "Scale" alone is the Scale tool's name, and read as that in other languages.)
    num("Pattern scale", (mem.hScale as number) ?? 1, (x) => x > 0 && (mem.hScale = x));
    num("Pattern angle", (((mem.hAng as number) ?? 0) * 180) / Math.PI, (x) => (mem.hAng = (x * Math.PI) / 180));
  };
  const info = (label: string, v: number | string, digits = 4) => {
    const r = el("div", "d2-prop");
    r.append(el("span", "d2-prop-k", label), el("span", "d2-prop-info no-tr", typeof v === "number" ? String(Math.round(v * 10 ** digits) / 10 ** digits) : v));
    return r;
  };
  /** With no objects picked: the drawing's own settings (text height, dimension style, linetype scale, units). */
  const drawingSettings = () => {
    const d = doc();
    pBody.append(el("div", "d2-prop-sep", "Drawing"));
    const put = (fn: (d: Draft2D) => void) => commit(fn);
    const numIn = (label: string, v: number, set: (d: Draft2D, x: number) => void) => {
      const i = el("input", "d2-prop-in no-tr");
      i.value = String(v);
      i.inputMode = "decimal";
      i.addEventListener("keydown", (e) => e.stopPropagation());
      i.addEventListener("change", () => {
        const x = Number(i.value.replace(",", "."));
        if (x > 0 || (x === 0 && label.includes("precision"))) put((dd) => set(dd, x));
      });
      const r = el("label", "d2-prop");
      r.append(el("span", "d2-prop-k", label), i);
      pBody.append(r);
    };
    numIn("Text height", d.textHeight, (dd, x) => (dd.textHeight = x));
    numIn("Linetype scale", d.ltscale, (dd, x) => (dd.ltscale = x));
    pBody.append(el("div", "d2-prop-sep", "Dimension style"));
    // Named styles: this drawing's and the ones kept in this browser (for every drawing) - picked, saved, deleted.
    {
      const lib = dimLibrary();
      const all = { ...lib, ...(d.dimStyles ?? {}) };
      const now = d.dimStyleName && all[d.dimStyleName] && JSON.stringify(all[d.dimStyleName]) === JSON.stringify(d.dim) ? d.dimStyleName : null;
      const r = el("label", "d2-prop");
      const b = el("button", "d2-prop-v no-tr", now ?? tr("(unsaved)"));
      b.addEventListener("click", (e) => {
        e.preventDefault();
        const rr = b.getBoundingClientRect();
        app.ui.menu(rr.left, rr.bottom, [
          ...Object.keys(all).sort().map((n): MenuRow => ({ label: n, checked: n === now, run: () => put((dd) => ((dd.dim = { ...dd.dim, ...all[n] }), (dd.dimStyleName = n))) })),
          ...(Object.keys(all).length ? ["-" as const] : []),
          {
            label: "Save the current style as…",
            run: async () => {
              const name = ((await textDialog(tr("Style name"), now ?? "ISO-25", false)) ?? "").trim();
              if (!name) return;
              saveDimLibrary({ ...dimLibrary(), [name]: { ...doc().dim } });
              put((dd) => ((dd.dimStyles = { ...(dd.dimStyles ?? {}), [name]: { ...dd.dim } }), (dd.dimStyleName = name)));
            },
          },
          ...(now ? [{ label: `${tr("Delete")} "${now}"`, run: () => {
            const l = dimLibrary();
            delete l[now];
            saveDimLibrary(l);
            put((dd) => {
              if (dd.dimStyles) delete dd.dimStyles[now];
              dd.dimStyleName = undefined;
            });
          } } as MenuRow] : []),
        ]);
      });
      r.append(el("span", "d2-prop-k", "Style"), b);
      pBody.append(r);
    }
    numIn("Text height", d.dim.text, (dd, x) => (dd.dim.text = x));
    numIn("Arrow size", d.dim.arrow, (dd, x) => (dd.dim.arrow = x));
    numIn("Decimal places (precision)", d.dim.precision, (dd, x) => (dd.dim.precision = Math.round(x)));
    numIn("Overall scale", d.dim.scale, (dd, x) => (dd.dim.scale = x));
    numIn("Extension line offset", d.dim.gap, (dd, x) => (dd.dim.gap = x));
    numIn("Extension past the line", d.dim.ext, (dd, x) => (dd.dim.ext = x));
    const ak = el("button", "d2-prop-v", tr(ARROWS.find((a) => a[0] === d.dim.arrowKind)?.[1] ?? ""));
    ak.addEventListener("click", (e) => app.ui.menu(e.clientX, e.clientY, ARROWS.map(([k, name]): MenuRow => ({ label: name, checked: d.dim.arrowKind === k, run: () => put((dd) => void (dd.dim.arrowKind = k)) }))));
    const r = el("label", "d2-prop");
    r.append(el("span", "d2-prop-k", "Arrowheads"), ak);
    pBody.append(r);
    const comma = el("input", "");
    comma.type = "checkbox";
    comma.checked = d.dim.comma;
    comma.addEventListener("change", () => put((dd) => void (dd.dim.comma = comma.checked)));
    const r2 = el("label", "d2-prop");
    r2.append(el("span", "d2-prop-k", "Decimal comma"), comma);
    pBody.append(r2);
    const sfx = el("input", "d2-prop-in no-tr");
    sfx.value = d.dim.suffix;
    sfx.placeholder = "mm";
    sfx.addEventListener("keydown", (e) => e.stopPropagation());
    sfx.addEventListener("change", () => put((dd) => void (dd.dim.suffix = sfx.value)));
    const r3 = el("label", "d2-prop");
    r3.append(el("span", "d2-prop-k", "After the value"), sfx);
    pBody.append(r3);
    pBody.append(info("Objects", d.ents.length, 0));
  };

  // ---- Things commands open.
  async function openThing(what: string): Promise<void> {
    if (what === "undo") return void (store.undo(), renderAll());
    if (what === "redo") return void (store.redo(), renderAll());
    if (what === "layers") return void showPal("layers");
    if (what === "props") return void showPal("props");
    if (what === "units") return void ((selection = new Set()), showPal("props"), renderAll());
    if (what === "selectall") {
      selection = new Set(visibleEnts().filter((e) => !locked(e)).map((e) => e.id));
      return renderAll();
    }
    if (what === "selectsimilar") {
      const d = doc();
      const sel = d.ents.filter((e) => selection.has(e.id));
      if (!sel.length) return say("Pick an object first", "d2-err");
      const keys = new Set(sel.map((e) => `${e.t}|${e.layer}`));
      selection = new Set(visibleEnts().filter((e) => keys.has(`${e.t}|${e.layer}`) && !locked(e)).map((e) => e.id));
      say(`${selection.size} ${tr("picked")}`);
      return renderAll();
    }
    if (what === "dxfout") {
      download(new Blob([draftToDXF(doc())], { type: "application/dxf" }), `${fileName()}.dxf`);
      return;
    }
    if (what === "svgout") {
      const ex = extents(doc()) ?? [[0, 0], [100, 100]];
      const m = 5;
      const [w, h] = [ex[1][0] - ex[0][0] + 2 * m, ex[1][1] - ex[0][1] + 2 * m];
      const body = drawingBody(doc(), { paper: true, style: "color", lineweights: true, lwScale: 1, plotOnly: true });
      const s = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#fff"/><g transform="matrix(1 0 0 -1 ${m - ex[0][0]} ${h - m + ex[0][1]})">${body}</g></svg>`;
      download(new Blob([s], { type: "image/svg+xml" }), `${fileName()}.svg`);
      return;
    }
    if (what === "dxfin") return void dxfIn();
    if (what === "image") return void imageIn();
    if (what === "plot") return void plot();
  }
  const download = (blob: Blob, name: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  /** A picture put into the drawing: its corner, then how wide it is (its sides kept in proportion). */
  const imageIn = async () => {
    const i = document.createElement("input");
    i.type = "file";
    i.accept = "image/*";
    i.addEventListener("change", async () => {
      const file = i.files?.[0];
      if (!file) return;
      const src = await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result));
        r.onerror = () => rej(r.error);
        r.readAsDataURL(file);
      });
      const img = new Image();
      await new Promise<void>((res) => ((img.onload = () => res()), (img.onerror = () => res()), (img.src = src)));
      const ratio = img.naturalWidth > 0 ? img.naturalHeight / img.naturalWidth : 0.75;
      const def: CommandDef = {
        name: "IMAGEATTACH",
        aliases: [],
        label: "Picture",
        group: "Draw",
        hint: "Pick the picture's lower left corner, then how wide it is",
        run: async (c) => {
          const p = await c.ask.point("Lower left corner", { free: true });
          if (!isPoint(p)) return;
          const mk = (w: number): Ent2D => ({ id: "_", ...c.like(), t: "image", p, w, hgt: w * ratio, src });
          const q = await c.ask.point("Width (the other corner, or type it)", { base: p, preview: (x) => [mk(Math.max(1e-6, Math.abs(x[0] - p[0])))] });
          const w = isPoint(q) ? Math.abs(q[0] - p[0]) : 100;
          if (!(w > 0)) return;
          const e = { ...mk(w), id: entId() };
          c.commit((d) => void d.ents.push(e));
          c.setSelection([e.id]);
        },
      };
      await runCommand(def);
    });
    i.click();
  };
  /**
   * A DXF or DWG file read into this drawing - its layers, its blocks and its objects, sized in mm - and all of it
   * shown. Read by LibreDWG (see src/io/dwg.ts), fetched the first time; what it says while it works and what was
   * left out are said on the command line. A DXF it cannot read is read the plain way: its curves, onto one layer.
   */
  const readFile = async (file: File, pictures: File[] = []): Promise<void> => {
    const said0 = (m: string, cls?: string) => say(`${file.name}: ${m}`, cls);
    try {
      const { readDrawing, mergeDrawing, readSummary, withPictures } = await import("../io/dwg");
      const r = await readDrawing(await file.arrayBuffer(), file.name, entId, (t) => say(tr(t), "d2-muted"));
      // (Its pictures' files, picked with it: put in their frames.)
      if (pictures.length && r.pictures?.length) {
        const urls = new Map<string, string>();
        for (const f of pictures) urls.set(f.name, await new Promise<string>((ok) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result)); fr.readAsDataURL(f); }));
        withPictures(r, urls);
      }
      if (!r.ents.length) {
        const left = Object.entries(r.left);
        return said0(`${tr("nothing in this file could be read into the drawing")}${left.length ? ` (${left.map(([w, n]) => `${tr(w)}: ${n}`).join(", ")})` : ""}`, "d2-err");
      }
      commit((d) => mergeDrawing(d, r));
      said0(readSummary(r, tr));
      zoomExtents();
    } catch (e) {
      if (/\.dxf$/i.test(file.name)) return plainDxf(file);
      said0(tr((e as Error).message), "d2-err");
    }
  };
  const dxfIn = async () => {
    const i = document.createElement("input");
    i.type = "file";
    // (Its pictures' files can be picked with it: they go into their frames.)
    i.accept = ".dxf,.dwg,image/*";
    i.multiple = true;
    i.addEventListener("change", () => {
      const all = [...(i.files ?? [])];
      const file = all.find((f) => /\.(dxf|dwg)$/i.test(f.name));
      if (file) void readFile(file, all.filter((f) => f !== file && (/^image\//.test(f.type || "") || /\.(png|jpe?g|gif|bmp|webp|tiff?)$/i.test(f.name))));
    });
    i.click();
  };
  const plainDxf = async (file: File): Promise<void> => {
    {
      const { parseDXF } = await import("../io/insert");
      const ents = parseDXF(await file.text());
      const layer = file.name.replace(/\.dxf$/i, "").slice(0, 40) || "DXF";
      const made: Ent2D[] = [];
      for (const s of ents) {
        const base = { id: entId(), layer };
        if (s.kind === "line") made.push({ ...base, t: "line", a: s.a, b: s.b });
        else if (s.kind === "circle") made.push({ ...base, t: "circle", c: s.center, r: s.radius });
        else if (s.kind === "arc") {
          const a = arc3(s.a, s.m, s.b);
          if (a) made.push({ ...base, t: "arc", ...a });
        } else if (s.kind === "polyline") made.push({ ...base, t: "pline", pts: s.points, ...(s.closed ? { closed: true } : {}) });
        else if (s.kind === "spline") made.push({ ...base, t: "spline", pts: s.points, ...(s.closed ? { closed: true } : {}) });
        else if (s.kind === "ellipse") made.push({ ...base, t: "ellipse", c: s.center, rx: s.rx, ry: s.ry, rot: s.rotation, ...(s.sweep !== undefined ? { a0: s.a0 ?? 0, a1: (s.a0 ?? 0) + s.sweep } : {}) });
        else if (s.kind === "point") made.push({ ...base, t: "point", p: s.at });
      }
      commit((d) => {
        if (!d.layers.some((l) => l.name === layer)) d.layers.push({ name: layer, color: "#ffffff", linetype: "continuous", lineweight: -1, on: true, frozen: false, locked: false, plot: true });
        d.ents.push(...made);
      });
      say(`${made.length} ${tr("objects read onto the layer")} ${layer}`);
      zoomExtents();
    }
  };

  // ---- Printing: the plot window (the area, the paper, the scale, the style).
  const plot = () => {
    const d = doc();
    const src: PlotSource = {
      title: fileName(),
      yUp: true,
      units: d.units,
      extents: () => extents(doc(), true),
      display: () => [toWorld(0, H), toWorld(W, 0)],
      limits: () => doc().limits ?? null,
      body: (lk) => drawingBody(doc(), { paper: true, style: lk.style, lineweights: lk.lineweights, lwScale: lk.lwScale, plotOnly: true }),
      settings: d.plot ?? {},
      save: (s) => commit((dd) => void (dd.plot = s)),
      pickWindow: () => pickWindow(),
    };
    void openPlot(app, src);
  };
  /** A window picked on the drawing (two corners), for printing. */
  const pickWindow = (): Promise<[V2, V2] | null> =>
    new Promise((resolve) => {
      const def: CommandDef = {
        name: "PLOTWINDOW",
        aliases: [],
        label: "Print area",
        group: "File",
        hint: "Pick two opposite corners of the area to print",
        run: async (c) => {
          const a = await c.ask.point("First corner of the area to print");
          if (typeof a === "string" || !a) return resolve(null);
          const b = await c.ask.point("Opposite corner", { base: a, preview: (q) => [{ id: "_", layer: DEFAULT_LAYER, color: "#2f8cff", t: "pline", pts: [a, [q[0], a[1]], q, [a[0], q[1]]], closed: true, linetype: "dashed" }] });
          if (typeof b === "string" || !b) return resolve(null);
          resolve([a, b]);
        },
      };
      void runCommand(def).then(() => resolve(null));
    });

  // ---- A tool found by its name typed, or an option by its letters: a little list by the pointer.
  type Found = { label: string; sub: string; run: () => void };
  let found: Found[] = [];
  let foundAt = 0;
  const openFinder = (first: string) => {
    finder.hidden = false;
    findIn.value = first;
    const r = stage.getBoundingClientRect();
    const [x, y] = inside ? cursorPx : [r.width / 2 - 120, 60];
    finder.style.transform = `translate(${f(Math.max(4, Math.min(r.width - 260, x + 14)))}px, ${f(Math.max(4, Math.min(r.height - 220, y + 14)))}px)`;
    renderFind();
    findIn.focus({ preventScroll: true });
  };
  const closeFinder = () => {
    const was = !finder.hidden;
    finder.hidden = true;
    findIn.value = "";
    if (document.activeElement === findIn) findIn.blur();
    // (The box of a number kept beside a point takes the keys again.)
    if (was && pending?.kind === "side" && pending.o.value !== false) window.setTimeout(() => pending?.kind === "side" && (dynA.i.focus({ preventScroll: true }), dynA.i.select()), 0);
  };
  const renderFind = () => {
    const t = findIn.value.trim();
    found = [];
    const kws = pending && "o" in pending && pending.o && "keywords" in pending.o ? (pending.o.keywords ?? []) : [];
    if (t) {
      const best = keyword(t, kws);
      const lower = t.toLowerCase();
      // (The option the letters typed choose comes first - Enter takes it. It stood where the tool lists it: in a
      // language where other options' names begin with the same letter, Enter took one of those instead.)
      const opts = [...(best ? [best] : []), ...kws.filter((k) => k !== best && (k.toLowerCase().startsWith(lower) || kwLabel(k).toLowerCase().startsWith(lower)))];
      for (const k of opts) found.push({ label: kwLabel(k), sub: tr("option"), run: () => answerKeyword(k) });
      for (const c of suggest(t)) found.push({ label: tr(c.label), sub: [c.name, ...c.aliases].join(" "), run: () => void runCommand(c) });
    }
    foundAt = Math.min(foundAt, Math.max(0, found.length - 1));
    findList.replaceChildren();
    found.forEach((x, i) => {
      const b = el("button", `d2-find-row${i === foundAt ? " on" : ""}`);
      b.append(el("span", "d2-find-name no-tr", x.label), el("span", "d2-find-sub no-tr", x.sub));
      b.addEventListener("pointerdown", (e) => e.preventDefault());
      b.addEventListener("click", () => (closeFinder(), x.run()));
      findList.append(b);
    });
    if (t && !found.length) findList.append(el("div", "d2-find-none", "No tool by that name"));
  };
  findIn.addEventListener("input", () => ((foundAt = 0), renderFind()));
  findIn.addEventListener("blur", () => window.setTimeout(() => document.activeElement !== findIn && closeFinder(), 120));
  findIn.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") return void (e.preventDefault(), closeFinder());
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Tab") {
      e.preventDefault();
      if (found.length) foundAt = (foundAt + (e.key === "ArrowUp" ? found.length - 1 : 1)) % found.length;
      return renderFind();
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const x = found[foundAt];
      const t = findIn.value;
      closeFinder();
      if (x) x.run();
      else if (t.trim()) say(`${tr("Unknown command")} "${t.trim()}"`, "d2-err");
    }
  });

  // ---- Keys: a number typed goes to the boxes by the pointer, letters find a tool; Enter and Space finish, Esc calls off.
  const onKey = (e: KeyboardEvent) => {
    if (!document.body.contains(back)) return;
    const t = e.target as HTMLElement;
    if (t.closest?.("input, textarea, select, [contenteditable]")) return;
    // (2D design's own windows - Insert's blocks - take their keys themselves: Esc closes them.)
    if ([...document.querySelectorAll<HTMLElement>(".ctx-menu, .dialog-back, .plot-back, .d2-modal-back")].some((n) => !n.hidden && n.getClientRects().length > 0)) return;
    const k = e.key;
    const mod = e.ctrlKey || e.metaKey;
    // (2D design's keys are its own: the 3D model's - S's wheel of 3D tools, its shortcuts - do not run as well.)
    e.stopPropagation();
    if (k === "Escape") {
      e.preventDefault();
      if (radialOpen()) return closeRadial();
      if (!finder.hidden) return closeFinder();
      // (One Esc ends the tool: a point clicked is kept, a size half typed dropped.)
      if (tent || (running && dynHeld())) return endTool();
      if (running) return cancel();
      if (hotGrip) return void ((hotGrip = null), renderAll());
      if (tapWindow) return void ((tapWindow = null), (windowSel = null), renderOverlay());
      if (running) return cancel();
      selection = new Set();
      return renderAll();
    }
    if (mod && k.toLowerCase() === "z") return void (e.preventDefault(), openThing(e.shiftKey ? "redo" : "undo"));
    if (mod && k.toLowerCase() === "y") return void (e.preventDefault(), openThing("redo"));
    if (mod && k.toLowerCase() === "a") return void (e.preventDefault(), openThing("selectall"));
    if (mod && k.toLowerCase() === "c") return void (e.preventDefault(), copySel());
    if (mod && k.toLowerCase() === "v") return void (e.preventDefault(), paste());
    if (mod && k.toLowerCase() === "p") return void (e.preventDefault(), openThing("plot"));
    if (k === "F2" && renamers.has(doc().current) && lBody.isConnected && lBody.getClientRects().length) return void (e.preventDefault(), renamers.get(doc().current)!());
    if (k === "F3" || k === "F7" || k === "F8" || k === "F9" || k === "F10" || k === "F12") {
      e.preventDefault();
      const key: keyof Aids = k === "F3" ? "osnap" : k === "F7" ? "grid" : k === "F8" ? "ortho" : k === "F9" ? "snap" : k === "F10" ? "polar" : "dyn";
      aids = { ...aids, [key]: !aids[key] };
      if (key === "ortho" && aids.ortho) aids.polar = false;
      if (key === "polar" && aids.polar) aids.ortho = false;
      saveAids();
      refreshStatus();
      say(`${key.toUpperCase()} ${aids[key] ? tr("on") : tr("off")}`, "d2-muted");
      return renderOverlay();
    }
    if ((k === "Delete" || k === "Backspace") && !running && selection.size) {
      e.preventDefault();
      const ids = [...selection].filter((id) => !locked(doc().ents.find((v) => v.id === id)!));
      selection = new Set();
      commit((d) => void (d.ents = d.ents.filter((v) => !ids.includes(v.id))));
      return;
    }
    if (k === "Enter" || k === " ") {
      e.preventDefault();
      if (tent) return dynEnter(tent.box);
      if (pending?.kind === "point" && dynHeld()) return resolvePoint(placed(cursor));
      return enter("");
    }
    if (mod || e.altKey || k.length !== 1) return;
    // S: the wheel of 2D tools at the pointer (the favourites, or the everyday ones); a letter typed on while it is
    // open goes on to the command search ("SC" - Scale), so typed commands still work.
    if (radialOpen() && /\S/.test(k)) {
      e.preventDefault();
      closeRadial();
      return openFinder(`s${k}`);
    }
    if (k.toLowerCase() === "s" && !running && finder.hidden && settings.value.sOpensRadial) {
      e.preventDefault();
      return openWheel2D();
    }
    // A number kept beside a point (OFFSET's distance), its box out of focus: the digit starts it again.
    if (pending?.kind === "side" && pending.o.value !== false && /^[0-9.,\-+(]$/.test(k)) {
      e.preventDefault();
      dynA.i.value = k;
      dynA.i.focus({ preventScroll: true });
      dynA.i.setSelectionRange(1, 1);
      dynA.i.dispatchEvent(new Event("input"));
      return;
    }
    // A size: into the box by the pointer (the length first, then the angle; X then Y).
    const m = dynMode();
    if (m && /^[0-9.,\-+(@#<]$/.test(k)) {
      e.preventDefault();
      if (tent) {
        const b = dynOf(tent.box);
        b.i.value = k;
        b.w.classList.add("typing");
        holdFrom(tent.box);
        b.i.focus({ preventScroll: true });
        b.i.setSelectionRange(1, 1);
        return renderOverlay();
      }
      return focusDyn(m !== "num" && dynLocks.a !== undefined ? "b" : "a", k);
    }
    if (/\S/.test(k)) {
      e.preventDefault();
      openFinder(k);
    }
  };
  window.addEventListener("keydown", onKey, true);
  const onShift = (e: KeyboardEvent) => {
    if (e.key !== "Shift" || shiftDown === (e.type === "keydown")) return;
    shiftDown = e.type === "keydown";
    if (pending?.kind === "pick" && back.isConnected) renderOverlay();
  };
  window.addEventListener("keydown", onShift, true);
  window.addEventListener("keyup", onShift, true);
  /** Where the mouse was last over 2D design (S opens the wheel there). */
  let lastAt: [number, number] = [innerWidth / 2, innerHeight / 2];
  back.addEventListener("pointermove", (e) => (lastAt = [e.clientX, e.clientY]));
  const WHEEL_2D = ["LINE", "PLINE", "CIRCLE", "ARC", "RECTANG", "SPLINE", "MOVE", "COPY", "TRIM", "OFFSET", "MTEXT", "ERASE"];
  const wheelItem = (def: CommandDef): ToolItem => ({
    id: `d2-${def.name}`,
    label: def.label,
    icon: "pointer",
    svg: LAYER_ICONS[def.name] ?? MORE_ICONS[def.name] ?? icons[ICON[def.name] ?? "pointer"] ?? "",
    run: () => void runCommand(def),
  });
  function openWheel2D(): void {
    const names = aids.favs?.length ? aids.favs : WHEEL_2D;
    const extra: ToolItem[] = [
      { id: "d2-undo", label: "Undo", icon: "undo", run: () => void openThing("undo") },
      { id: "d2-fit", label: "Zoom to everything", short: "Fit", icon: "fit", run: () => zoomExtents() },
      { id: "d2-find", label: "Search", icon: "search", run: () => openFinder("") },
    ];
    // Edited as the 3D wheel is (✎, or a tool held): every 2D tool to add, by its group; Undo, Fit and Search among them.
    const groups = [...new Set(COMMANDS.map((d) => d.group))];
    const all: ToolItem[] = [...groups.map((g) => ({ id: `g2-${g}`, label: g, icon: "pointer" as const, children: COMMANDS.filter((d) => d.group === g).map(wheelItem) })), ...extra];
    // (Those brought to the first screen from More before the wheel could be edited: still first.)
    const rank = (path: string) => {
      const k = settings.value.radialFront.indexOf(path.split("/").pop()!);
      return k < 0 ? Infinity : k;
    };
    const comes = [...names.map((n) => findCommand(n)).filter((d): d is CommandDef => !!d).map((d) => `g2-${d.group}/d2-${d.name}`), ...extra.map((it) => it.id)]
      .map((path, i) => ({ path, i, r: rank(path) }))
      .sort((a, b) => (a.r === b.r ? a.i - b.i : a.r - b.r))
      .map((x) => x.path);
    const save = (paths: string[]) => {
      // (Emptied: back to the set it comes with.)
      aids = { ...aids, wheel: paths.length && paths.join() !== comes.join() ? paths : undefined };
      saveAids();
    };
    openRadial(lastAt[0], lastAt[1], [], { paths: aids.wheel?.length ? aids.wheel : comes, all, save, defaults: () => comes });
  }

  // ---- Changes from anywhere (undo, another tab's paste...): drawn again.
  const off = store.onChange(() => {
    const d = doc();
    // Objects gone: no longer picked.
    const ids = new Set(d.ents.map((e) => e.id));
    for (const id of [...selection]) if (!ids.has(id)) selection.delete(id);
    renderAll();
  });

  const resize = new ResizeObserver(() => {
    const r = stage.getBoundingClientRect();
    W = Math.max(50, r.width);
    H = Math.max(50, r.height);
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("width", String(W));
    svg.setAttribute("height", String(H));
    renderAll();
  });
  resize.observe(stage);

  zIn.addEventListener("click", () => zoomAt(W / 2, H / 2, 1.5));
  zOut.addEventListener("click", () => zoomAt(W / 2, H / 2, 1 / 1.5));
  zExt.addEventListener("click", () => zoomExtents());

  function close() {
    if (running) cancel();
    closed.abort();
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("keydown", onShift, true);
    window.removeEventListener("keyup", onShift, true);
    window.removeEventListener("pointerup", uiUp, true);
    window.removeEventListener("pointercancel", uiUp, true);
    off();
    resize.disconnect();
    document.getElementById("d2-hidden-style")?.remove();
    back.remove();
    document.body.classList.remove("d2-on");
    openNow = null;
    document.querySelectorAll(".mode-switch").forEach((n) => n.classList.remove("is-2d"));
  }
  openNow = { close, read: readFile, fit: () => zoomExtents() };
  document.querySelectorAll(".mode-switch").forEach((n) => n.classList.add("is-2d"));

  renderTools();
  refreshStatus();
  showPrompt();
  say("Pick a tool, or type its name (L line, C circle, REC rectangle, TR trim…). While drawing, type a length and Enter; Tab for the angle; Esc puts the tool away.", "d2-muted");
  requestAnimationFrame(() => {
    const r = stage.getBoundingClientRect();
    W = Math.max(50, r.width);
    H = Math.max(50, r.height);
    zoomExtents();
  });
}

/** The letters that choose an option when typed (Close: C, pAth: A, First point: F) - none when another option has the same. */
const kwKey = (k: string, kws: string[]): string => {
  const caps = (x: string) => x.replace(/[^A-Z0-9]/g, "");
  const own = caps(k);
  if (!own || !/[a-z]/.test(k.slice(1))) return "";
  return kws.filter((x) => caps(x) === own).length === 1 ? own : "";
};
/** A keyword as shown: its own translation ("2D Pattern"), else the word's. */
const kwLabel = (k: string): string => {
  const own = tr(`2D ${k}`);
  return own !== `2D ${k}` ? own : tr(k);
};
const ARROWS: [Draft2D["dim"]["arrowKind"], string][] = [["closed", "Closed filled"], ["open", "Open"], ["tick", "Architectural tick"], ["dot", "Dot"], ["none", "None"]];
/** Dimension styles kept in this browser for every drawing (by name). */
const DIMLIB_KEY = "sg.d2.dimstyles";
const dimLibrary = (): Record<string, Draft2D["dim"]> => {
  try {
    const v = JSON.parse(localStorage.getItem(DIMLIB_KEY) ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
};
const saveDimLibrary = (l: Record<string, Draft2D["dim"]>) => {
  try {
    localStorage.setItem(DIMLIB_KEY, JSON.stringify(l));
  } catch {
    // (No room: kept in the drawing only.)
  }
};

const KIND: Record<string, string> = { line: "Line", pline: "Polyline", circle: "Circle", arc: "Arc", ellipse: "Ellipse", spline: "Spline", point: "Point", xline: "Construction line", text: "Text", dim: "Dimension", leader: "Leader", hatch: "Hatch", insert: "Block", table: "Table", cloud: "Revision cloud", image: "Picture" };
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const withProp = <K extends "color" | "linetype" | "lineweight">(e: Ent2D, k: K, v: Ent2D[K] | undefined): Ent2D => {
  const n = { ...e } as Ent2D;
  if (v === undefined) delete (n as Partial<Ent2D>)[k];
  else (n as Ent2D)[k] = v as Ent2D[K];
  return n;
};
function iconBtn(icon: IconName, title: string): HTMLButtonElement {
  const b = el("button", "d2-ibtn");
  b.innerHTML = icons[icon] ?? "";
  b.title = tr(title);
  return b;
}

/** The 2D / 3D switch (in the app's top bar and in 2D design's). */
export function modeSwitch(is2d: boolean, toggle: () => void): HTMLElement {
  const w = el("div", `mode-switch${is2d ? " is-2d" : ""}`);
  w.title = tr("2D design (drafting with layers) or 3D modelling");
  const a = el("button", "mode-3d no-tr", "3D");
  const b = el("button", "mode-2d no-tr", "2D");
  a.addEventListener("click", () => w.classList.contains("is-2d") && toggle());
  b.addEventListener("click", () => !w.classList.contains("is-2d") && toggle());
  w.append(a, b);
  return w;
}

// (A local copy of the map, to keep this file's imports short.)
import { mapEnt as mapEntLocal } from "./geom";
void insertMap;
void apply;
void rotateAbout;
void perp;
void ellipseAt;

/** A snap's mark (as drawn while drawing, in yellow) on a small example of what it catches, 32 px. */
function snapIcon(k: SnapKind): string {
  const g = `fill="none" stroke="currentColor" stroke-width="1.3" opacity="0.55"`;
  const m = `fill="none" stroke="#ffd43b" stroke-width="1.8"`;
  const sq = (x: number, y: number) => `<rect x="${x - 4}" y="${y - 4}" width="8" height="8" ${m}/>`;
  let geo = "";
  let mark = "";
  switch (k) {
    case "end":
      geo = `<path d="M4 26L24 10" ${g}/>`;
      mark = sq(24, 10);
      break;
    case "mid":
      geo = `<path d="M3 24L29 8" ${g}/>`;
      mark = `<path d="M16 11L20.5 19H11.5Z" ${m}/>`;
      break;
    case "cen":
      geo = `<circle cx="16" cy="16" r="11" ${g}/>`;
      mark = `<circle cx="16" cy="16" r="4" ${m}/>`;
      break;
    case "gcen":
      geo = `<path d="M5 25L9 6L27 9L25 26Z" ${g}/>`;
      mark = `<circle cx="16" cy="16" r="4" ${m}/><path d="M13 16H19M16 13V19" ${m}/>`;
      break;
    case "quad":
      geo = `<circle cx="16" cy="18" r="11" ${g}/>`;
      mark = `<path d="M16 3L20 7L16 11L12 7Z" ${m}/>`;
      break;
    case "int":
      geo = `<path d="M4 26L28 6M4 6L28 26" ${g}/>`;
      mark = `<path d="M12 12L20 20M20 12L12 20" ${m}/>`;
      break;
    case "perp":
      geo = `<path d="M3 24H29M16 4V24" ${g}/>`;
      mark = `<path d="M12 16V24M12 20H16" ${m}/>`;
      break;
    case "tan":
      geo = `<circle cx="16" cy="19" r="9" ${g}/><path d="M2 10H30" ${g}/>`;
      mark = `<circle cx="16" cy="10" r="4" ${m}/><path d="M12 6H20" ${m}/>`;
      break;
    case "node":
      geo = `<circle cx="16" cy="16" r="1.5" fill="currentColor" opacity="0.55"/>`;
      mark = `<circle cx="16" cy="16" r="5" ${m}/><path d="M12.5 12.5L19.5 19.5M19.5 12.5L12.5 19.5" ${m}/>`;
      break;
    case "ins":
      geo = `<text x="15" y="26" font-size="13" fill="currentColor" opacity="0.55" font-family="sans-serif">A</text>`;
      mark = `<path d="M9 22H13V18H17V26H9Z" ${m}/>`;
      break;
    case "ext":
      geo = `<path d="M3 24L16 14" ${g}/><path d="M16 14L29 4" ${g} stroke-dasharray="2 2"/>`;
      mark = `<path d="M20 11L22 9.5M24.5 7.6L26.5 6" ${m}/>`;
      break;
    default:
      geo = `<path d="M3 22C10 6 22 26 29 10" ${g}/>`;
      mark = `<path d="M12 12H20L12 20H20Z" ${m}/>`;
  }
  return `<svg class="d2-snapicon" viewBox="0 0 32 32" width="32" height="32">${geo}${mark}</svg>`;
}
