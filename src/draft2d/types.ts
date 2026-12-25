/**
 * 2D design: a drawing made of lines, arcs, circles, polylines, text and
 * dimensions on layers - drafted by hand, not projected from the model.
 * Coordinates are drawing units (mm by default), y up.
 */
export type V2 = [number, number];

/** How a line is broken into dashes (as the usual drafting linetypes). */
export type Linetype2D = "continuous" | "dashed" | "hidden" | "center" | "phantom" | "dot" | "dashdot" | "border" | "divide";

export const LINETYPES: [Linetype2D, string, number[]][] = [
  ["continuous", "Continuous", []],
  ["dashed", "Dashed", [12, 6]],
  ["hidden", "Hidden", [6, 3]],
  ["center", "Centre", [24, 4, 4, 4]],
  ["phantom", "Phantom", [24, 4, 4, 4, 4, 4]],
  ["dot", "Dotted", [0.01, 3]],
  ["dashdot", "Dash dot", [12, 3, 0.01, 3]],
  ["border", "Border", [12, 3, 12, 3, 0.01, 3]],
  ["divide", "Divide", [12, 3, 0.01, 3, 0.01, 3]],
];

/** The line widths to pick from (mm), as ISO 128's series. */
export const LINEWEIGHTS = [0, 0.05, 0.09, 0.13, 0.15, 0.18, 0.2, 0.25, 0.3, 0.35, 0.4, 0.5, 0.53, 0.6, 0.7, 0.8, 0.9, 1, 1.2, 1.4, 2];

export interface Layer2D {
  name: string;
  /** "#rrggbb". */
  color: string;
  linetype: Linetype2D;
  /** mm; -1: the default (0.25). */
  lineweight: number;
  /** Shown (off: hidden, still there). */
  on: boolean;
  /** Frozen: hidden and left out of everything (picking, snapping, extents). */
  frozen: boolean;
  /** Locked: shown, snapped to, but not picked or changed. */
  locked: boolean;
  /** Printed. */
  plot: boolean;
  /** 0 (opaque) to 90 %. */
  transparency?: number;
  description?: string;
}

/** What every object has: its layer, and its own colour / linetype / width (missing: the layer's). */
export interface Base2D {
  id: string;
  layer: string;
  color?: string;
  linetype?: Linetype2D;
  lineweight?: number;
  /** The group it belongs to (picking one picks them all, while the group is selectable). */
  group?: string;
}

/** A named group of objects. */
export interface Group2D {
  name: string;
  /** Picking one picks the whole group (off: each on its own). */
  selectable: boolean;
}

export type HatchPattern = "solid" | "ansi31" | "ansi32" | "ansi37" | "cross" | "dots" | "brick" | "honey" | "earth" | "steel";

export type Ent2D =
  | (Base2D & { t: "line"; a: V2; b: V2 })
  /** A polyline: straight runs, or arcs where its bulge (tan of a quarter of the arc's angle, + anticlockwise) isn't 0. */
  | (Base2D & { t: "pline"; pts: V2[]; bulge?: number[]; closed?: boolean; width?: number })
  | (Base2D & { t: "circle"; c: V2; r: number })
  /** An arc anticlockwise from angle a0 to a1 (radians). */
  | (Base2D & { t: "arc"; c: V2; r: number; a0: number; a1: number })
  /** An ellipse: its half axes, turned by rot; a part of it from a0 to a1 (parametric, radians) when given. */
  | (Base2D & { t: "ellipse"; c: V2; rx: number; ry: number; rot: number; a0?: number; a1?: number })
  /** A smooth curve through its points. */
  | (Base2D & { t: "spline"; pts: V2[]; closed?: boolean })
  | (Base2D & { t: "point"; p: V2 })
  /** A construction line through p along d, endless both ways (a ray: one way). */
  | (Base2D & { t: "xline"; p: V2; d: V2; ray?: boolean })
  /** Text: one line, or a paragraph wrapped at `width` (mtext). */
  | (Base2D & { t: "text"; p: V2; text: string; h: number; rot?: number; /** Its width over what its height gives (unset: 1; under 0: mirrored), and its lean (radians, to the right) - a text seen from a slant. */ wide?: number; lean?: number; align?: "left" | "center" | "right"; width?: number; bold?: boolean; italic?: boolean; font?: string })
  /** A dimension: linear (h/v), aligned, angular (vertex c, arms to a and b), radius / diameter (centre c, a on the circle); its line through `at`. */
  | (Base2D & { t: "dim"; kind: "linear" | "aligned" | "angular" | "radius" | "diameter" | "arclen" | "ordinate"; a: V2; b: V2; c?: V2; at: V2; dir?: "h" | "v"; text?: string; h?: number; /** Its own arrows (unset: the dimension style's). */ arrow?: number; arrowKind?: DimStyle2D["arrowKind"]; font?: string })
  /** A leader: an arrow from pts[0] along its points, its text at the last. */
  | (Base2D & { t: "leader"; pts: V2[]; text: string; h?: number; /** More arrows, each from its tip to where the first one bends to the text. */ more?: V2[][]; arrow?: number; arrowKind?: DimStyle2D["arrowKind"]; font?: string })
  /** A hatch: its outlines (the first outer, the rest holes) filled with a pattern. */
  | (Base2D & { t: "hatch"; loops: V2[][]; pattern: HatchPattern; scale: number; angle: number; fill?: string })
  /** A block put in: the block's objects moved to p, scaled and turned. */
  | (Base2D & { t: "insert"; block: string; p: V2; sx: number; sy: number; rot: number })
  /** A table: rows and columns of text (as a parts list or a schedule). */
  | (Base2D & { t: "table"; p: V2; cells: string[][]; colW: number[]; rowH: number; h: number })
  /** A revision cloud round its points. */
  | (Base2D & { t: "cloud"; pts: V2[]; arc: number; /** The arcs turned in (bulging inwards). */ inv?: boolean })
  /** A picture under the drawing (a scanned plan to trace). */
  | (Base2D & { t: "image"; p: V2; w: number; hgt: number; src: string; fade?: number });

export type EntKind = Ent2D["t"];

export interface Block2D {
  /** Its insertion point. */
  base: V2;
  ents: Ent2D[];
  description?: string;
}

/** The plot (print) settings, kept with the drawing. */
export interface PlotSettings {
  paper: string;
  landscape: boolean;
  /** Window: the area picked; extents: everything; display: what is on the screen; limits: the drawing limits. */
  area: "window" | "extents" | "display" | "limits";
  window?: [V2, V2];
  /** Fit to the paper, or mm on the paper per drawing unit ("1:50" is 1/50). */
  fit: boolean;
  scale: number;
  /** Lineweights scaled with the plot scale. */
  scaleLw: boolean;
  center: boolean;
  offset: V2;
  /** Monochrome: black; grayscale; colour: as drawn. */
  style: "color" | "mono" | "gray";
  lineweights: boolean;
  /** Objects on non-plotting layers printed all the same. */
  hideNoPlot: boolean;
  /** Print the drawing's border and title block. */
  margins: number;
  /** Upside down (180°). */
  upsideDown: boolean;
  copies: number;
  /** A stamp at the bottom (name, date, scale). */
  stamp: boolean;
}

export interface DimStyle2D {
  /** Text height (drawing units). */
  text: number;
  arrow: number;
  arrowKind: "closed" | "open" | "tick" | "dot" | "none";
  /** Extension line gap from the object and past the dimension line. */
  gap: number;
  ext: number;
  precision: number;
  /** All sizes multiplied by this (the dimension scale). */
  scale: number;
  suffix: string;
  /** Decimal comma. */
  comma: boolean;
}

export interface Draft2D {
  layers: Layer2D[];
  /** The layer new objects go on. */
  current: string;
  ents: Ent2D[];
  blocks: Record<string, Block2D>;
  /** The height of new text. */
  textHeight: number;
  dim: DimStyle2D;
  /** The linetypes' dash scale. */
  ltscale: number;
  /** The drawing limits (the sheet it is drawn for). */
  limits?: [V2, V2];
  units: "mm" | "cm" | "m" | "in";
  plot?: Partial<PlotSettings>;
  /** Named views (a zoom kept under a name). */
  views?: { name: string; c: V2; h: number }[];
  /** Layer states: which layers were on, frozen, locked - kept under a name. */
  layerStates?: { name: string; layers: Pick<Layer2D, "name" | "on" | "frozen" | "locked">[] }[];
  /** Drawn exactly in the objects' order (set once the draw order is changed by hand); unset: hatches and pictures under the rest. */
  ordered?: boolean;
  /** Groups by id (their objects carry the id). */
  groups?: Record<string, Group2D>;
  /** Dimension styles kept by name, and the one in use. */
  dimStyles?: Record<string, DimStyle2D>;
  dimStyleName?: string;
}

export const DEFAULT_LAYER = "0";
/** The layer construction lines go on (orange, dashed, not plotted). */
export const CONSTRUCTION_LAYER = "Construction";

export function emptyDraft(): Draft2D {
  return {
    layers: [
      { name: DEFAULT_LAYER, color: "#ffffff", linetype: "continuous", lineweight: -1, on: true, frozen: false, locked: false, plot: true },
      { name: "Outlines", color: "#ffffff", linetype: "continuous", lineweight: 0.5, on: true, frozen: false, locked: false, plot: true },
      { name: "Hidden", color: "#00c8ff", linetype: "hidden", lineweight: 0.25, on: true, frozen: false, locked: false, plot: true },
      { name: "Centre", color: "#ff4040", linetype: "center", lineweight: 0.18, on: true, frozen: false, locked: false, plot: true },
      { name: "Dimensions", color: "#40e040", linetype: "continuous", lineweight: 0.18, on: true, frozen: false, locked: false, plot: true },
      { name: "Text", color: "#ffff40", linetype: "continuous", lineweight: 0.25, on: true, frozen: false, locked: false, plot: true },
      { name: "Hatch", color: "#a0a0a0", linetype: "continuous", lineweight: 0.13, on: true, frozen: false, locked: false, plot: true },
      { name: "Construction", color: "#f26b00", linetype: "dashed", lineweight: -1, on: true, frozen: false, locked: false, plot: false },
    ],
    current: DEFAULT_LAYER,
    ents: [],
    blocks: {},
    textHeight: 2.5,
    dim: { text: 2.5, arrow: 2.5, arrowKind: "closed", gap: 0.6, ext: 1.25, precision: 2, scale: 1, suffix: "", comma: false },
    ltscale: 1,
    units: "mm",
  };
}

/** A drawing read from a file: anything missing filled in, anything odd dropped. */
export function cleanDraft(raw: unknown): Draft2D {
  const base = emptyDraft();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<Draft2D>;
  const layers = Array.isArray(r.layers) && r.layers.length ? r.layers.filter((l) => l && typeof l.name === "string").map((l) => ({ ...base.layers[0], ...l })) : base.layers;
  // (Construction lines are orange and dashed, as the 3D sketch's - the old magenta default brought in line.)
  for (const l of layers) if (l.name === CONSTRUCTION_LAYER && l.color === "#ff40ff" && l.linetype === "continuous") Object.assign(l, { color: "#f26b00", linetype: "dashed" });
  if (!layers.some((l) => l.name === DEFAULT_LAYER)) layers.unshift(base.layers[0]);
  const names = new Set(layers.map((l) => l.name));
  const ents = Array.isArray(r.ents) ? r.ents.filter((e) => e && typeof e.t === "string" && typeof e.id === "string").map((e) => (names.has(e.layer) ? e : { ...e, layer: DEFAULT_LAYER })) : [];
  return {
    ...base,
    ...r,
    layers,
    current: names.has(r.current ?? "") ? r.current! : DEFAULT_LAYER,
    ents,
    blocks: r.blocks && typeof r.blocks === "object" ? r.blocks : {},
    dim: { ...base.dim, ...(r.dim ?? {}) },
    textHeight: Number(r.textHeight) > 0 ? Number(r.textHeight) : base.textHeight,
    ltscale: Number(r.ltscale) > 0 ? Number(r.ltscale) : 1,
  };
}

let seq = 0;
export const entId = (): string => `e${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
