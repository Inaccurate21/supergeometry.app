// DWG drawings (and DXF ones) opened into 2D design. The files are read by GNU LibreDWG - free software of the GNU
// project (GPLv3 or later; see THIRD-PARTY-NOTICES.md) - compiled to WebAssembly and fetched only when such a file is
// opened (readDrawing). What it reads is turned here into this app's own objects (drawingToDraft): lines, polylines
// with their arcs, arcs, circles, ellipses, splines, points, texts, dimensions, hatches, blocks and their inserts, on
// the file's layers with their colours and linetypes, sized in mm. Read only: a drawing is saved as DXF.

import { boxOf, bulgeArc, cross, dist, piecesOf, sub, TAU, pieceAt, pieceLen, splinePoints, textBox, textLines } from "../draft2d/geom";
import { explode, propsOf } from "../draft2d/ops";
import { hatchSegments } from "../draft2d/render";
import { emptyDraft, type Block2D, type Draft2D, type Ent2D, type HatchPattern, type Layer2D, type Linetype2D, type V2 } from "../draft2d/types";

// ---------------------------------------------------------------- what the reader gives (only what is used of it)

interface P3 {
  x: number;
  y: number;
  z?: number;
}
/** An object of the file: its kind, and whatever that kind has. */
export interface DwgEnt {
  type: string;
  layer?: string;
  lineType?: string;
  colorIndex?: number;
  color?: number;
  lineweight?: number;
  isVisible?: boolean;
  isInPaperSpace?: boolean;
  extrusionDirection?: P3;
  [k: string]: unknown;
}
/** A sheet's viewport, as the reader gives it (what of it is read here). */
interface DwgViewport extends DwgEnt {
  status?: number;
  viewDirection?: { x?: number; y?: number; z?: number };
  /** The point the view looks at (the drawing's units). */
  targetPoint?: { x?: number; y?: number; z?: number };
  /** (Bit 1: a perspective view.) */
  statusBitFlags?: number;
  displayCenter?: { x?: number; y?: number };
  viewHeight?: number;
  /** (Radians.) */
  viewTwistAngle?: number;
}
export interface DwgLayer {
  name: string;
  colorIndex?: number;
  color?: number;
  lineType?: string;
  frozen?: boolean;
  off?: boolean;
  locked?: boolean;
  plotFlag?: number;
  lineweight?: number;
  /** The file's own flags of the layer (1: frozen, 4: locked). */
  standardFlag?: number;
}
export interface DwgDb {
  tables: {
    LAYER?: { entries: DwgLayer[] };
    LTYPE?: { entries: { name: string; pattern?: unknown[]; totalPatternLength?: number }[] };
    BLOCK_RECORD?: { entries: { name: string; handle?: string; basePoint?: P3; entities?: DwgEnt[]; layout?: string }[] };
    DIMSTYLE?: { entries: { name: string; DIMTXT?: number; DIMASZ?: number; DIMSCALE?: number }[] };
  };
  header: { INSUNITS?: number; LTSCALE?: number; ACADVER?: string; [k: string]: unknown };
  entities: DwgEnt[];
  /** The file's sheets (their names, by the record their objects are in) and its pictures' files. */
  objects?: {
    LAYOUT?: { layoutName: string; paperSpaceTableId?: string; minLimit?: { x: number; y: number }; maxLimit?: { x: number; y: number }; tabOrder?: number }[];
    IMAGEDEF?: { handle: string; fileName?: string }[];
  };
}

// ---------------------------------------------------------------- what comes of it

export interface DrawingRead {
  layers: Layer2D[];
  ents: Ent2D[];
  blocks: Record<string, Block2D>;
  /** The units the file was drawn in (null: it does not say), and what its numbers were multiplied by to give mm. */
  units: string | null;
  scale: number;
  /** The file's pictures (each a file beside the drawing): where each lies, and the frame and name drawn for it. */
  pictures?: { file: string; p: V2; w: number; hgt: number; turned: boolean; ids: string[] }[];
  /** What was left out, counted by kind (a name to show). */
  left: Record<string, number>;
  /** How many objects of each of our kinds were made (blocks' own objects not counted). */
  made: Record<string, number>;
}

/** $INSUNITS: the unit's name and how many mm it is. */
const UNITS: Record<number, [string, number]> = {
  1: ["inches", 25.4],
  2: ["feet", 304.8],
  3: ["miles", 1609344],
  4: ["mm", 1],
  5: ["cm", 10],
  6: ["m", 1000],
  7: ["km", 1e6],
  8: ["microinches", 2.54e-5],
  9: ["mils", 0.0254],
  10: ["yards", 914.4],
  13: ["microns", 0.001],
  14: ["dm", 100],
};

/** The standard colour of an index (1 to 255) as "#rrggbb": the nine named ones, the wheel of hues, the greys. */
export function indexColor(i: number): string {
  const hex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.floor(Math.max(0, Math.min(255, v)) + 1e-9).toString(16).padStart(2, "0")).join("")}`;
  const named: Record<number, string> = { 1: "#ff0000", 2: "#ffff00", 3: "#00ff00", 4: "#00ffff", 5: "#0000ff", 6: "#ff00ff", 7: "#ffffff", 8: "#808080", 9: "#c0c0c0" };
  if (named[i]) return named[i];
  if (i >= 250) return hex(...(([51, 91, 132, 173, 214, 255].map((v) => [v, v, v])[i - 250] ?? [255, 255, 255]) as [number, number, number]));
  if (i < 10) return "#ffffff";
  // 10 to 249: every ten a hue 15° on (10 red, 50 yellow, 90 green...); the last digit its shade - even full, odd half
  // as strong, and darker by pairs.
  const hue = (Math.floor(i / 10) - 1) * 15;
  const shade = [255, 204, 153, 127, 76][Math.floor((i % 10) / 2)];
  const half = i % 2 === 1;
  const c = (n: number) => {
    const k = (n + hue / 60) % 6;
    const v = 1 - Math.max(0, Math.min(k, 4 - k, 1));
    return shade * (half ? 0.5 + v / 2 : v);
  };
  return hex(c(5), c(3), c(1));
}

const trueColor = (v: number): string => `#${(v & 0xffffff).toString(16).padStart(6, "0")}`;

/** A linetype's name in the file as one of ours (null: the layer's, or the block's). */
export function linetypeOf(name: string | undefined, dashed = false): Linetype2D | null {
  const n = (name ?? "").trim().toUpperCase();
  if (!n || n === "BYLAYER" || n === "BYBLOCK") return null;
  if (n.startsWith("CONTINUOUS")) return "continuous";
  if (n.includes("HIDDEN")) return "hidden";
  if (n.includes("CENTER") || n.includes("CENTRE") || n === "ACAD_ISO04W100" || n === "ACAD_ISO08W100") return "center";
  if (n.includes("PHANTOM") || n === "ACAD_ISO05W100" || n === "ACAD_ISO09W100") return "phantom";
  if (n.includes("DASHDOT") || n === "ACAD_ISO10W100") return "dashdot";
  if (n.includes("BORDER")) return "border";
  if (n.includes("DIVIDE") || n === "ACAD_ISO12W100") return "divide";
  if (n.startsWith("DOT") || n === "ACAD_ISO07W100") return "dot";
  if (n.includes("DASH") || n.startsWith("ACAD_ISO")) return "dashed";
  // (One of the file's own: broken into dashes if it has any, else a plain line.)
  return dashed ? "dashed" : "continuous";
}

/** A line width as the file keeps it (an index into its series; 29 to 31: by layer, by block, the default) in mm, or null. */
const WIDTHS = [0, 0.05, 0.09, 0.13, 0.15, 0.18, 0.2, 0.25, 0.3, 0.35, 0.4, 0.5, 0.53, 0.6, 0.7, 0.8, 0.9, 1, 1.06, 1.2, 1.4, 1.58, 2, 2.11];
const widthOf = (v: number | undefined): number | null => (v !== undefined && v >= 0 && v < WIDTHS.length ? WIDTHS[v] : null);

/** A paragraph's text as plain words: its line breaks kept, its formatting codes dropped. */
export function plainText(s: string): string {
  let t = s;
  // Stacked fractions \S1^2; or \S1/2; as 1/2.
  t = t.replace(/\\S([^;\\^/#]*)[\^/#]([^;]*);/g, "$1/$2");
  // Codes with a value up to a semicolon: font, height, colour, width, tracking, slant, alignment, paragraph.
  t = t.replace(/\\[fFHhCcWwTtQqAap][^;\\]*;/g, "");
  t = t.replace(/\\P/g, "\n").replace(/\\N/g, "\n").replace(/\\~/g, " ");
  // Switches: underline, overline, strike-through on and off.
  t = t.replace(/\\[LlOoKk]/g, "");
  t = t.replace(/\\U\+([0-9A-Fa-f]{4})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));
  t = t.replace(/%%[dD]/g, "°").replace(/%%[cC]/g, "⌀").replace(/%%[pP]/g, "±").replace(/%%[uUoO]/g, "").replace(/%%%/g, "%");
  // The braces that group a run of formatting go; escaped ones are real braces (and an escaped backslash a real one).
  t = t.replace(/\\\{/g, "\u0001").replace(/\\\}/g, "\u0002").replace(/\\\\/g, "\u0003").replace(/[{}]/g, "").replace(/\u0001/g, "{").replace(/\u0002/g, "}").replace(/\u0003/g, "\\");
  return t.replace(/\r/g, "");
}

/** Points along a NURBS curve (its control points, knots and weights), enough of them for a smooth line through them. */
export function nurbsPoints(ctrl: V2[], knots: number[], degree: number, weights?: number[], per = 8): V2[] {
  const n = ctrl.length;
  if (n < 2) return ctrl.slice();
  const p = Math.max(1, Math.min(degree, n - 1));
  // (Knots missing or of the wrong count: a clamped, even set.)
  let u = knots;
  if (u.length !== n + p + 1) {
    u = [];
    for (let i = 0; i < n + p + 1; i++) u.push(i <= p ? 0 : i >= n ? n - p : i - p);
  }
  const lo = u[p];
  const hi = u[n];
  if (!(hi > lo)) return ctrl.slice();
  const at = (t: number): V2 => {
    let k = p;
    while (k < n - 1 && t >= u[k + 1]) k++;
    const d: [number, number, number][] = [];
    for (let j = 0; j <= p; j++) {
      const w = weights?.[k - p + j] ?? 1;
      d.push([ctrl[k - p + j][0] * w, ctrl[k - p + j][1] * w, w]);
    }
    for (let r = 1; r <= p; r++)
      for (let j = p; j >= r; j--) {
        const i = k - p + j;
        const den = u[i + p - r + 1] - u[i];
        const a = den > 1e-14 ? (t - u[i]) / den : 0;
        d[j] = [d[j - 1][0] * (1 - a) + d[j][0] * a, d[j - 1][1] * (1 - a) + d[j][1] * a, d[j - 1][2] * (1 - a) + d[j][2] * a];
      }
    const w = d[p][2] || 1;
    return [d[p][0] / w, d[p][1] / w];
  };
  const count = Math.max(8, Math.min(400, (n - p) * per));
  const out: V2[] = [];
  for (let i = 0; i <= count; i++) out.push(at(lo + ((hi - lo) * i) / count - (i === count ? (hi - lo) * 1e-12 : 0)));
  return out;
}

/** A run from a to b with a bulge, as points (its start, the points between, not its end). */
function bulgePoints(a: V2, b: V2, g: number): V2[] {
  if (Math.abs(g) < 1e-9) return [a];
  const piece = bulgeArc(a, b, g);
  const L = pieceLen(piece);
  const n = Math.max(2, Math.ceil((Math.abs(Math.atan(g)) * 4) / (Math.PI / 12)));
  const out: V2[] = [];
  // (bulgeArc gives the arc anticlockwise: walked backwards for a clockwise bulge.)
  for (let i = 0; i < n; i++) out.push(pieceAt(piece, g > 0 ? (L * i) / n : L - (L * i) / n));
  out[0] = a;
  return out;
}

const HATCHES: [RegExp, HatchPattern][] = [
  [/^SOLID$/, "solid"],
  [/^ANSI32$/, "ansi32"],
  [/^ANSI37$|^ANSI38$/, "ansi37"],
  [/^ANSI3[1-6]$|^LINE$|^ANGLE$|^ISO|^JIS/, "ansi31"],
  [/DOT|SAND|^AR-CONC|^AR-SAND|GRAVEL/, "dots"],
  [/BRICK|^AR-B|BRSTONE|^AR-BRSTD/, "brick"],
  [/HONEY|HEX/, "honey"],
  [/EARTH|GRASS|SWAMP|MUDST/, "earth"],
  [/STEEL|^ANSI33$/, "steel"],
  [/CROSS|NET|SQUARE|GRID|^BOX$|^AR-HBONE|TRIANG/, "cross"],
];
const hatchOf = (name: string): HatchPattern => HATCHES.find(([re]) => re.test(name.toUpperCase()))?.[1] ?? "ansi31";

/** What is not read, by the name it is counted under. */
const LEFT: Record<string, string> = {
  "3DSOLID": "3D solids",
  BODY: "3D solids",
  REGION: "regions",
  SURFACE: "surfaces",
  EXTRUDEDSURFACE: "surfaces",
  LOFTEDSURFACE: "surfaces",
  REVOLVEDSURFACE: "surfaces",
  SWEPTSURFACE: "surfaces",
  PLANESURFACE: "surfaces",
  NURBSURFACE: "surfaces",
  MESH: "meshes",
  "3DFACE": "3D faces",
  POLYFACE: "meshes",
  WIPEOUT: "wipeouts",
  OLE2FRAME: "embedded objects",
  OLEFRAME: "embedded objects",
  VIEWPORT: "viewports",
  TOLERANCE: "geometric tolerances",
  HELIX: "helices",
  LIGHT: "lights",
  CAMERA: "cameras",
  SECTIONOBJECT: "section planes",
  PDFUNDERLAY: "underlays",
  DWFUNDERLAY: "underlays",
  DGNUNDERLAY: "underlays",
  SHAPE: "shapes",
  ARCALIGNEDTEXT: "texts along arcs",
};

/** Points enough to give an object's extent (a circle's or arc's box corners; a text's start). */
/** An outline cut to where f is 0 or more (f straight: one side of a line). */
function cutLoop(l: V2[], f: (p: V2) => number): V2[] {
  const out: V2[] = [];
  l.forEach((q, i) => {
    const p = l[(i + l.length - 1) % l.length];
    const [a, b] = [f(p), f(q)];
    if (a >= 0 !== b >= 0) out.push([p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]);
    if (b >= 0) out.push(q);
  });
  return out;
}
/** Points close along an arc (every 5 degrees or less), from its start to its end. */
function along(p: { c: V2; r: number; a0: number; a1: number }): V2[] {
  let sweep = p.a1 - p.a0;
  while (sweep <= 1e-12) sweep += TAU;
  const n = Math.max(2, Math.ceil((sweep / TAU) * 72));
  return Array.from({ length: n + 1 }, (_, i): V2 => [p.c[0] + p.r * Math.cos(p.a0 + (sweep * i) / n), p.c[1] + p.r * Math.sin(p.a0 + (sweep * i) / n)]);
}

function entPoints(x: Ent2D): V2[] {
  switch (x.t) {
    case "line": return [x.a, x.b];
    case "pline": case "spline": case "leader": case "cloud": return x.pts;
    case "circle": case "arc": return [[x.c[0] - x.r, x.c[1] - x.r], [x.c[0] + x.r, x.c[1] + x.r]];
    case "ellipse": { const r = Math.max(x.rx, x.ry); return [[x.c[0] - r, x.c[1] - r], [x.c[0] + r, x.c[1] + r]]; }
    case "point": return [x.p];
    case "text": case "insert": case "table": return [x.p];
    case "image": return [x.p, [x.p[0] + x.w, x.p[1] + x.hgt]];
    case "hatch": return x.loops.flat();
    case "dim": return [x.a, x.b, x.at];
    default: return [];
  }
}

/** The drawing the reader gave, as this app's layers, objects and blocks - in mm. */
export function drawingToDraft(db: DwgDb, newId: () => string): DrawingRead {
  const unit = UNITS[db.header?.INSUNITS ?? 0];
  const k = unit ? unit[1] : 1;
  const left: Record<string, number> = {};
  const made: Record<string, number> = {};
  const leave = (what: string, n = 1) => (left[what] = (left[what] ?? 0) + n);
  const pictures: NonNullable<DrawingRead["pictures"]> = [];

  // ---- layers
  const dashes = new Map<string, boolean>();
  for (const l of db.tables.LTYPE?.entries ?? []) dashes.set(l.name.toUpperCase(), !!(l.pattern?.length || l.totalPatternLength));
  const ltype = (name: string | undefined) => linetypeOf(name, dashes.get((name ?? "").toUpperCase()) ?? false);
  const layers: Layer2D[] = [];
  const layerNames = new Set<string>();
  for (const l of db.tables.LAYER?.entries ?? []) {
    if (!l.name || layerNames.has(l.name)) continue;
    layerNames.add(l.name);
    const ci = Math.abs(l.colorIndex ?? 7);
    layers.push({
      name: l.name,
      // (Its index, or - where the file keeps a colour of its own beside no index - that very colour.)
      color: ci >= 1 && ci <= 255 ? indexColor(ci) : typeof l.color === "number" ? trueColor(l.color) : "#ffffff",
      linetype: ltype(l.lineType) ?? "continuous",
      lineweight: widthOf(l.lineweight) ?? -1,
      // (A layer switched off is kept in files as a colour below zero too.)
      on: !l.off && (l.colorIndex ?? 7) >= 0,
      frozen: !!l.frozen || !!((l.standardFlag ?? 0) & 1),
      locked: !!l.locked || !!((l.standardFlag ?? 0) & 4),
      plot: l.plotFlag !== 0,
    });
  }
  const layerOf = (e: DwgEnt): string => {
    const name = e.layer || "0";
    if (!layerNames.has(name)) {
      layerNames.add(name);
      layers.push({ name, color: "#ffffff", linetype: "continuous", lineweight: -1, on: true, frozen: false, locked: false, plot: true });
    }
    return name;
  };

  // ---- the parts every object has
  const v2 = (p: P3 | undefined): V2 => [(p?.x ?? 0) * k, (p?.y ?? 0) * k];
  /** Drawn on a plane that looks the other way (its normal down): mirrored left to right. */
  const flipped = (e: DwgEnt) => (e.extrusionDirection?.z ?? 1) < -0.5;
  const pt = (e: DwgEnt, p: P3 | undefined): V2 => {
    const q = v2(p);
    return flipped(e) ? [-q[0], q[1]] : q;
  };
  const base = (e: DwgEnt) => {
    const b: { id: string; layer: string; color?: string; linetype?: Linetype2D; lineweight?: number } = { id: newId(), layer: layerOf(e) };
    const ci = e.colorIndex;
    if (ci !== undefined && ci >= 1 && ci <= 255) b.color = indexColor(ci);
    else if (typeof e.color === "number" && ci !== 0) b.color = trueColor(e.color);
    const lt = ltype(e.lineType);
    if (lt) b.linetype = lt;
    const w = widthOf(e.lineweight);
    if (w !== null) b.lineweight = w;
    return b;
  };
  const num = (v: unknown, d = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : d);
  const str = (v: unknown): string => (typeof v === "string" ? v : "");
  const p3 = (v: unknown): P3 | undefined => (v && typeof v === "object" ? (v as P3) : undefined);
  const list = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

  // ---- dimension styles (the height of the text and the arrows, as the file has them)
  const dimStyles = new Map<string, { text: number; arrow: number }>();
  for (const s of db.tables.DIMSTYLE?.entries ?? []) {
    const sc = s.DIMSCALE && s.DIMSCALE > 0 ? s.DIMSCALE : 1;
    dimStyles.set(s.name, { text: (s.DIMTXT ?? 2.5) * sc * k, arrow: (s.DIMASZ ?? 2.5) * sc * k });
  }

  // ---- blocks: made when first put in (one that puts in itself, or goes too deep, is left out)
  const records = new Map<string, { name: string; basePoint?: P3; entities?: DwgEnt[] }>();
  const byHandle = new Map<string, string>();
  for (const b of db.tables.BLOCK_RECORD?.entries ?? []) {
    records.set(b.name, b);
    if (b.handle) byHandle.set(b.handle, b.name);
  }
  const blocks: Record<string, Block2D> = {};
  const making = new Set<string>();
  // (Pictures' files, by their definitions' handles.)
  const imageFiles = new Map((db.objects?.IMAGEDEF ?? []).map((d) => [d.handle, d.fileName ?? ""] as const));
  const blockName = (name: string) => name.replace(/^\*/, "_");
  const block = (name: string): string | null => {
    const our = blockName(name);
    if (blocks[our]) return our;
    const rec = records.get(name);
    if (!rec || making.has(name) || making.size > 12) return null;
    making.add(name);
    const ents = (rec.entities ?? []).flatMap((e) => one(e, false));
    making.delete(name);
    blocks[our] = { base: v2(rec.basePoint), ents };
    return our;
  };
  /** A block's objects as they are, each moved to where the block is put (dimensions and tables that are kept as their drawing). */
  const drawn = (name: string, e: DwgEnt): Ent2D[] => {
    const rec = records.get(name);
    if (!rec?.entities?.length) return [];
    const lay = layerOf(e);
    return rec.entities.flatMap((x) => one(x, false)).map((x) => (x.layer === "0" ? { ...x, layer: lay } : x));
  };

  /** A hatch's edge as points (its start and what is between, not its end). */
  const edgePoints = (ed: Record<string, unknown>): V2[] => {
    const type = num(ed.type);
    if (type === 1) return [v2(p3(ed.start))];
    if (type === 2) {
      const c = v2(p3(ed.center));
      const r = num(ed.radius) * k;
      // (Radians in the file's own form; some writers leave degrees.)
      const deg = Math.abs(num(ed.startAngle)) > TAU + 1e-6 || Math.abs(num(ed.endAngle)) > TAU + 1e-6;
      let a0 = deg ? (num(ed.startAngle) * Math.PI) / 180 : num(ed.startAngle);
      let a1 = deg ? (num(ed.endAngle) * Math.PI) / 180 : num(ed.endAngle);
      const ccw = ed.isCCW !== false;
      if (!ccw) (a0 = -a0), (a1 = -a1);
      let sweep = ccw ? a1 - a0 : a0 - a1;
      while (sweep <= 1e-12) sweep += TAU;
      const n = Math.max(2, Math.ceil(sweep / (Math.PI / 12)));
      const out: V2[] = [];
      for (let i = 0; i < n; i++) {
        const a = a0 + ((ccw ? 1 : -1) * sweep * i) / n;
        out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
      }
      return out;
    }
    if (type === 3) {
      const c = v2(p3(ed.center));
      const m = v2(p3(ed.end));
      const rx = Math.hypot(m[0], m[1]);
      const ry = rx * num(ed.lengthOfMinorAxis, 1);
      const rot = Math.atan2(m[1], m[0]);
      const deg = Math.abs(num(ed.startAngle)) > TAU + 1e-6 || Math.abs(num(ed.endAngle)) > TAU + 1e-6;
      const a0 = deg ? (num(ed.startAngle) * Math.PI) / 180 : num(ed.startAngle);
      const a1 = deg ? (num(ed.endAngle) * Math.PI) / 180 : num(ed.endAngle);
      const ccw = ed.isCCW !== false;
      let sweep = ccw ? a1 - a0 : a0 - a1;
      while (sweep <= 1e-12) sweep += TAU;
      const n = Math.max(2, Math.ceil(sweep / (Math.PI / 12)));
      const out: V2[] = [];
      for (let i = 0; i < n; i++) {
        const a = a0 + ((ccw ? 1 : -1) * sweep * i) / n;
        const x = rx * Math.cos(a);
        const y = ry * Math.sin(a);
        out.push([c[0] + x * Math.cos(rot) - y * Math.sin(rot), c[1] + x * Math.sin(rot) + y * Math.cos(rot)]);
      }
      return out;
    }
    if (type === 4) {
      const ctrl = list<P3 & { weight?: number }>(ed.controlPoints);
      const fit = list<P3>(ed.fitDatum ?? ed.fitPoints);
      if (ctrl.length >= 2) return nurbsPoints(ctrl.map((c) => v2(c)), list<number>(ed.knots), num(ed.degree, 3), ctrl.some((c) => c.weight !== undefined) ? ctrl.map((c) => c.weight ?? 1) : undefined).slice(0, -1);
      return fit.map((c) => v2(c)).slice(0, -1);
    }
    return [];
  };

  /** One object of the file as ours (none, one, or several). `top`: in the drawing itself, where what is made is counted. */
  function one(e: DwgEnt, top: boolean): Ent2D[] {
    if (e.isVisible === false) return top ? (leave("hidden objects"), []) : [];
    const count = (x: Ent2D[]): Ent2D[] => {
      if (top) for (const y of x) made[y.t] = (made[y.t] ?? 0) + 1;
      return x;
    };
    switch (e.type) {
      case "LINE":
        return count([{ ...base(e), t: "line", a: v2(p3(e.startPoint)), b: v2(p3(e.endPoint)) }]);
      case "CIRCLE":
        return count([{ ...base(e), t: "circle", c: pt(e, p3(e.center)), r: num(e.radius) * k }]);
      case "ARC": {
        let a0 = num(e.startAngle);
        let a1 = num(e.endAngle);
        if (flipped(e)) [a0, a1] = [Math.PI - a1, Math.PI - a0];
        return count([{ ...base(e), t: "arc", c: pt(e, p3(e.center)), r: num(e.radius) * k, a0, a1 }]);
      }
      case "LWPOLYLINE":
      case "POLYLINE2D":
      case "POLYLINE3D": {
        const flag = num(e.flag);
        if (e.type !== "LWPOLYLINE" && flag & (16 | 64)) return top ? (leave("meshes"), []) : [];
        const vs = list<P3 & { bulge?: number; flag?: number }>(e.vertices).filter((v) => !(num(v.flag) & 16));
        if (vs.length < 2) return [];
        const f = flipped(e) ? -1 : 1;
        const pts = vs.map((v): V2 => [v.x * k * f, v.y * k]);
        const bulge = vs.map((v) => num(v.bulge) * f);
        const closed = !!(flag & 1) || !!(flag & 512);
        const width = num(e.constantWidth) * k || (num(e.startWidth) === num(e.endWidth) ? num(e.startWidth) * k : 0);
        return count([{ ...base(e), t: "pline", pts, ...(bulge.some((b) => Math.abs(b) > 1e-12) ? { bulge } : {}), ...(closed ? { closed: true } : {}), ...(width > 0 ? { width } : {}) }]);
      }
      case "ELLIPSE": {
        const m = v2(p3(e.majorAxisEndPoint));
        const rx = Math.hypot(m[0], m[1]);
        if (!(rx > 0)) return [];
        const a0 = num(e.startAngle);
        const a1 = num(e.endAngle, TAU);
        // (All the way round - to the few places a file keeps of 2π - or no part given at all.)
        const whole = Math.abs(Math.abs(a1 - a0) - TAU) < 1e-3 || Math.abs(a1 - a0) < 1e-12;
        const f = flipped(e);
        const c = pt(e, p3(e.center));
        const rot = f ? Math.PI - Math.atan2(m[1], m[0]) : Math.atan2(m[1], m[0]);
        return count([{ ...base(e), t: "ellipse", c, rx, ry: rx * num(e.axisRatio, 1), rot, ...(whole ? {} : f ? { a0: -a1, a1: -a0 } : { a0, a1 }) }]);
      }
      case "SPLINE": {
        const fit = list<P3>(e.fitPoints).map((p) => pt(e, p));
        const ctrl = list<P3>(e.controlPoints).map((p) => pt(e, p));
        const flag = num(e.flag);
        const w = list<number>(e.weights);
        const pts = fit.length >= 2 ? fit : nurbsPoints(ctrl, list<number>(e.knots), num(e.degree, 3), w.length === ctrl.length ? w : undefined);
        if (pts.length < 2) return [];
        const closed = !!(flag & 1) && dist(pts[0], pts[pts.length - 1]) < 1e-9 * (1 + Math.abs(pts[0][0]) + Math.abs(pts[0][1]));
        return count([{ ...base(e), t: "spline", pts: closed ? pts.slice(0, -1) : pts, ...(closed || (flag & 1 && fit.length >= 2) ? { closed: true } : {}) }]);
      }
      case "POINT":
        return count([{ ...base(e), t: "point", p: v2(p3(e.position)) }]);
      case "XLINE":
      case "RAY": {
        const d = p3(e.unitDirection ?? e.direction ?? e.vector);
        if (!d || (!d.x && !d.y)) return [];
        return count([{ ...base(e), t: "xline", p: v2(p3(e.firstPoint ?? e.position ?? e.point ?? e.basePoint)), d: [d.x, d.y], ...(e.type === "RAY" ? { ray: true } : {}) }]);
      }
      case "TEXT":
      case "ATTRIB":
      case "ATTDEF": {
        // (An attribute's definition is its text only inside a block that is not put in with its own values.)
        if (e.type === "ATTDEF" && top) return [];
        const text = plainText(str(typeof e.text === "object" && e.text ? (e.text as { text?: string }).text : e.text));
        if (!text.trim()) return [];
        const h = num(e.textHeight, 2.5) * k;
        const hal = num(e.halign);
        const val = num(e.valign);
        const second = p3(e.endPoint);
        // (Placed by its second point when it is not plain left on the baseline.)
        const anchored = (hal === 1 || hal === 2 || hal === 4 || val > 0) && second && (second.x || second.y);
        let p = pt(e, anchored ? second : p3(e.startPoint));
        const rot = num(e.rotation);
        // Our text stands on its baseline: one set by its middle or its top is moved down to it.
        const down = val === 3 ? h : val === 2 || hal === 4 ? h / 2 : 0;
        if (down) p = [p[0] + down * Math.sin(rot), p[1] - down * Math.cos(rot)];
        const align = hal === 1 || hal === 4 ? "center" : hal === 2 ? "right" : undefined;
        return count([{ ...base(e), t: "text", p, text, h, ...(rot ? { rot } : {}), ...(align ? { align } : {}) }]);
      }
      case "MTEXT": {
        const text = plainText(str(e.text));
        if (!text.trim()) return [];
        const h = num(e.textHeight, 2.5) * k;
        const dir = p3(e.direction);
        const rot = dir && (dir.x || dir.y) ? Math.atan2(dir.y, dir.x) : num(e.rotation);
        const ap = num(e.attachmentPoint, 1);
        const width = num(e.rectWidth) * k;
        const lines = text.split("\n").length;
        // From where it is attached (its top, middle or bottom) down to the first line's baseline.
        const tall = h + (lines - 1) * h * 1.6;
        const row = Math.floor((ap - 1) / 3);
        const down = row === 0 ? h : row === 1 ? h - tall / 2 : h - tall;
        const p0 = v2(p3(e.insertionPoint));
        const p: V2 = [p0[0] + down * Math.sin(rot), p0[1] - down * Math.cos(rot)];
        const col = (ap - 1) % 3;
        return count([{ ...base(e), t: "text", p, text, h, ...(rot ? { rot } : {}), ...(col === 1 ? { align: "center" as const } : col === 2 ? { align: "right" as const } : {}), ...(width > 0 && col === 0 ? { width } : {}) }]);
      }
      case "INSERT": {
        const name = str(e.name);
        const our = block(name);
        if (!our) return top ? (leave("blocks that could not be read"), []) : [];
        const out: Ent2D[] = [];
        const p = pt(e, p3(e.insertionPoint));
        const sx = num(e.xScale, 1) * (flipped(e) ? -1 : 1);
        const sy = num(e.yScale, 1);
        const rot = num(e.rotation);
        const cols = Math.max(1, Math.min(200, num(e.columnCount, 1)));
        const rows = Math.max(1, Math.min(200, num(e.rowCount, 1)));
        for (let r = 0; r < rows; r++)
          for (let c = 0; c < cols; c++) {
            const dx = c * num(e.columnSpacing) * k;
            const dy = r * num(e.rowSpacing) * k;
            out.push({ ...base(e), t: "insert", block: our, p: [p[0] + dx * Math.cos(rot) - dy * Math.sin(rot), p[1] + dx * Math.sin(rot) + dy * Math.cos(rot)], sx, sy, rot });
          }
        // Its own values of the block's attributes: texts where they stand.
        for (const a of list<DwgEnt>(e.attribs)) out.push(...one(a, false));
        return count(out);
      }
      case "DIMENSION": {
        const kind = num(e.dimensionType) & 7;
        const st = dimStyles.get(str(e.styleName));
        const b = { ...base(e), t: "dim" as const, ...(st ? { h: st.text, arrow: st.arrow } : {}) };
        const typed = plainText(str(e.text)).trim();
        const meas = num(e.measurement) * (kind === 2 || kind === 5 ? 1 : k);
        const text = typed && typed !== "<>" ? { text: typed.replace(/<>/g, String(Math.round(meas * 100) / 100)) } : {};
        const def = v2(p3(e.definitionPoint));
        const s1 = v2(p3(e.subDefinitionPoint1));
        const s2 = v2(p3(e.subDefinitionPoint2));
        const c15 = v2(p3(e.centerPoint));
        const has = (...names: string[]) => names.every((n) => p3(e[n]));
        if (kind === 1 && has("subDefinitionPoint1", "subDefinitionPoint2")) return count([{ ...b, kind: "aligned", a: s1, b: s2, at: def, ...text }]);
        if (kind === 0 && has("subDefinitionPoint1", "subDefinitionPoint2")) {
          // Across or up and down as its line runs; one turned to another angle is kept as its drawing.
          const a = ((num(e.rotationAngle) % Math.PI) + Math.PI) % Math.PI;
          const h = a < 1e-6 || Math.PI - a < 1e-6;
          const v = Math.abs(a - Math.PI / 2) < 1e-6;
          if (h || v) return count([{ ...b, kind: "linear", a: s1, b: s2, at: def, dir: h ? "h" : "v", ...text }]);
        }
        if (kind === 4 && has("centerPoint")) return count([{ ...b, kind: "radius", c: def, a: c15, b: c15, at: v2(p3(e.textPoint)), ...text }]);
        if (kind === 3 && has("centerPoint")) return count([{ ...b, kind: "diameter", c: [(def[0] + c15[0]) / 2, (def[1] + c15[1]) / 2], a: c15, b: def, at: v2(p3(e.textPoint)), ...text }]);
        if (kind === 5 && has("subDefinitionPoint1", "subDefinitionPoint2", "centerPoint")) return count([{ ...b, kind: "angular", c: c15, a: s1, b: s2, at: def, ...text }]);
        if (kind === 2 && has("subDefinitionPoint1", "subDefinitionPoint2", "centerPoint", "arcPoint")) {
          // Between two lines (s1-s2 and c15-def): its vertex is where they meet.
          const d1 = sub(s2, s1);
          const d2 = sub(def, c15);
          const den = cross(d1, d2);
          if (Math.abs(den) > 1e-12) {
            const t = cross(sub(c15, s1), d2) / den;
            const c: V2 = [s1[0] + d1[0] * t, s1[1] + d1[1] * t];
            const far = (p: V2, q: V2) => (dist(p, c) >= dist(q, c) ? p : q);
            return count([{ ...b, kind: "angular", c, a: far(s1, s2), b: far(c15, def), at: v2(p3(e.arcPoint)), ...text }]);
          }
        }
        // Any other (ordinate, one turned, one with parts missing): as it was drawn - its lines, arrows and text.
        const as = drawn(str(e.name), e);
        if (!as.length && top) leave("dimensions that could not be read");
        return count(as);
      }
      case "HATCH": {
        const loops: V2[][] = [];
        for (const path of list<Record<string, unknown>>(e.boundaryPaths)) {
          let loop: V2[] = [];
          const vs = list<P3 & { bulge?: number }>(path.vertices);
          if (vs.length) {
            const ps = vs.map((v) => v2(v));
            ps.forEach((p, i) => {
              const last = i === ps.length - 1;
              if (last && path.isClosed === false) return void loop.push(p);
              loop.push(...bulgePoints(p, ps[(i + 1) % ps.length], num(vs[i].bulge)));
            });
          } else for (const ed of list<Record<string, unknown>>(path.edges)) loop.push(...edgePoints(ed));
          loop = loop.filter((p, i) => i === 0 || dist(p, loop[i - 1]) > 1e-9);
          if (loop.length >= 3) loops.push(loop);
        }
        if (!loops.length) return top ? (leave("hatches with no outline"), []) : [];
        const solid = num(e.solidFill) === 1 || str(e.patternName).toUpperCase() === "SOLID";
        return count([{ ...base(e), t: "hatch", loops, pattern: solid ? "solid" : hatchOf(str(e.patternName)), scale: Math.max(1e-6, num(e.patternScale, 1) * k), angle: num(e.patternAngle) }]);
      }
      case "SOLID":
      case "TRACE": {
        // A filled triangle or quadrilateral (its corners are kept in a Z order: 1, 2, 4, 3 goes round it).
        const c = [e.corner1, e.corner2, e.corner4 ?? e.corner3, e.corner3].map((p) => (p3(p) ? v2(p3(p)) : null)).filter((p): p is V2 => !!p);
        const loop = c.filter((p, i) => i === 0 || dist(p, c[i - 1]) > 1e-9);
        if (loop.length < 3) return [];
        return count([{ ...base(e), t: "hatch", loops: [loop], pattern: "solid", scale: 1, angle: 0 }]);
      }
      case "LEADER": {
        const pts = list<P3>(e.vertices).map((p) => v2(p));
        if (pts.length < 2) return [];
        return count([{ ...base(e), t: "leader", pts, text: "" }]);
      }
      case "ACAD_TABLE":
      case "TABLE": {
        // A table is kept in the file as a block of its lines and texts too: that block, put where the table stands.
        const name = str(e.name) || byHandle.get(str(e.blockRecordHandle)) || "";
        const our = name && records.get(name)?.entities?.length ? block(name) : null;
        if (!our) return top ? (leave("tables"), []) : [];
        const dir = p3(e.directionVector);
        return count([{ ...base(e), t: "insert", block: our, p: v2(p3(e.startPoint ?? e.insertionPoint)), sx: 1, sy: 1, rot: dir && (dir.x || dir.y) ? Math.atan2(dir.y, dir.x) : 0 }]);
      }
      case "MULTILEADER":
      case "MLEADER": {
        // Its leaders (each section: its lines from their tips to where they meet, then the landing) and what it
        // points out: its text, or a block.
        const out: Ent2D[] = [];
        const text = e.hasMText !== false ? plainText(str(e.textContent)) : "";
        const h = num(e.textHeight, 2.5) * num(e.contentScale, 1) * k;
        const arrow = num(e.arrowheadSize) > 0 ? num(e.arrowheadSize) * num(e.contentScale, 1) * k : undefined;
        for (const sec of list<Record<string, unknown>>(e.leaderSections)) {
          const meet = p3(sec.lastLeaderLinePoint);
          const arms = list<{ vertices?: P3[] }>(sec.leaderLines).map((l) => [...list<P3>(l.vertices), ...(meet ? [meet] : [])].map((q) => pt(e, q))).filter((a) => a.length >= 2);
          if (!arms.length) continue;
          const dl = num(sec.doglegLength, num(e.doglegLength));
          const dv = p3(sec.doglegVector);
          const last = arms[0][arms[0].length - 1];
          const land: V2[] = e.doglegEnabled !== false && dv && dl > 0 ? [[last[0] + dv.x * dl * k, last[1] + dv.y * dl * k]] : [];
          // (The other arms run to where the first meets the landing: drawn so, from their tips.)
          const more = arms.slice(1).map((a) => a.slice(0, -1)).filter((a) => a.length);
          out.push({ ...base(e), t: "leader", pts: [...arms[0], ...land], text: out.length ? "" : text, h, ...(more.length ? { more } : {}), ...(arrow ? { arrow } : {}) });
        }
        const bc = (e.blockContent ?? null) as { blockContentId?: string; position?: P3; scale?: P3; rotation?: number } | null;
        const bname = e.hasBlock ? byHandle.get(str(bc?.blockContentId ?? e.blockContentId)) : undefined;
        const our = bname ? block(bname) : null;
        if (our) out.push({ ...base(e), t: "insert", block: our, p: pt(e, p3(bc?.position ?? e.contentBasePosition)), sx: num(bc?.scale?.x ?? (e.blockContentScale as P3 | undefined)?.x, 1), sy: num(bc?.scale?.y ?? (e.blockContentScale as P3 | undefined)?.y, 1), rot: num(bc?.rotation ?? e.blockContentRotation) });
        // (No leader line in it: its text where it stands.)
        if (!out.some((x) => x.t === "leader") && text.trim()) out.push({ ...base(e), t: "text", p: pt(e, p3(e.textAnchor ?? e.contentBasePosition)), text, h });
        if (!out.length) return top ? (leave("multileaders that could not be read"), []) : [];
        return count(out);
      }
      case "MLINE": {
        // Each of its lines a polyline: through its vertices, each moved along that vertex's mitre by the line's offset.
        const vs = list<{ vertex?: P3; miterDirection?: P3; lines?: { segmentParams?: number[] }[] }>(e.vertices);
        const n = Math.max(0, ...vs.map((v) => list(v.lines).length));
        const closed = (num(e.flags) & 2) !== 0;
        const out: Ent2D[] = [];
        for (let j = 0; j < n; j++) {
          const pts = vs.map((v) => {
            const off = num(list<number>(v.lines?.[j]?.segmentParams)[0]);
            const m = v.miterDirection ?? { x: 0, y: 0 };
            return pt(e, { x: (v.vertex?.x ?? 0) + m.x * off, y: (v.vertex?.y ?? 0) + m.y * off, z: v.vertex?.z ?? 0 });
          });
          if (pts.length >= 2) out.push({ ...base(e), t: "pline", pts, ...(closed ? { closed: true } : {}) });
        }
        if (!out.length) return top ? (leave("multilines that could not be read"), []) : [];
        return count(out);
      }
      case "IMAGE": {
        // A picture is a file of its own beside the drawing (not in it): where it lies, its frame, with its file's name.
        const o = p3(e.position);
        const u = p3(e.uPixel);
        const v = p3(e.vPixel);
        const size = (e.imageSize ?? null) as { x?: number; y?: number } | null;
        if (!o || !u || !v || !size?.x || !size?.y) return top ? (leave("raster pictures"), []) : [];
        const at = (a: number, b: number): V2 => pt(e, { x: o.x + u.x * a + v.x * b, y: o.y + u.y * a + v.y * b, z: o.z ?? 0 });
        const corners = [at(0, 0), at(size.x, 0), at(size.x, size.y), at(0, size.y)];
        const file = (imageFiles.get(str(e.imageDefHandle)) ?? "").split(/[\\/]/).pop() ?? "";
        const tall = Math.hypot(corners[3][0] - corners[0][0], corners[3][1] - corners[0][1]);
        const out: Ent2D[] = [{ ...base(e), t: "pline", pts: corners, closed: true }];
        if (file) out.push({ ...base(e), t: "text", p: [corners[0][0] + tall * 0.04, corners[0][1] + tall * 0.04], text: file, h: Math.max(tall * 0.06, 1e-3) });
        if (top) {
          leave("raster pictures (their files are not in the drawing: their frames drawn)");
          // (Kept, so the picture's file, given with the drawing, can be put in its frame: see withPictures.)
          const xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1]);
          const turned = Math.abs(corners[1][1] - corners[0][1]) > 1e-9 || Math.abs(corners[3][0] - corners[0][0]) > 1e-9;
          if (file) pictures.push({ file, p: [Math.min(...xs), Math.min(...ys)], w: Math.max(...xs) - Math.min(...xs), hgt: Math.max(...ys) - Math.min(...ys), turned, ids: out.map((x) => x.id) });
        }
        return count(out);
      }
      case "SEQEND":
      case "VERTEX":
      case "ENDBLK":
      case "BLOCK":
        return [];
      default:
        if (top) leave(LEFT[e.type] ?? "other objects");
        return [];
    }
  }

  const ents: Ent2D[] = [];
  const onSheets: DwgEnt[] = [];
  for (const e of db.entities ?? []) {
    if (e.isInPaperSpace) {
      onSheets.push(e);
      continue;
    }
    ents.push(...one(e, true));
  }
  // The file's sheets (paper space): each a block of what is on it - its paper's edge, its viewports' frames, its
  // title block and notes - put to the right of the drawing, side by side, named after the sheet. (What is on them
  // is not in db.entities with every reader: taken from the sheets' own records, else from the objects marked so.)
  const sheetRecs = (db.tables.BLOCK_RECORD?.entries ?? []).filter((b) => /^\*PAPER_SPACE/i.test(b.name));
  const layouts = db.objects?.LAYOUT ?? [];
  const sheets: { name: string; ents: DwgEnt[]; lim?: [V2, V2] }[] = sheetRecs.map((b) => {
    const lay = layouts.find((l) => l.paperSpaceTableId && l.paperSpaceTableId === b.handle);
    const lim: [V2, V2] | undefined = lay?.minLimit && lay?.maxLimit && lay.maxLimit.x > lay.minLimit.x ? [v2({ ...lay.minLimit }), v2({ ...lay.maxLimit })] : undefined;
    return { name: lay?.layoutName || b.name.replace(/^\*/, ""), ents: b.entities ?? [], lim };
  });
  if (onSheets.length && !sheets.some((x) => x.ents.length)) sheets.unshift({ name: "Paper_Space", ents: onSheets });
  const used = new Set<string>();
  let right = -Infinity, low = Infinity;
  const grow = (p: V2) => ((right = Math.max(right, p[0])), (low = Math.min(low, p[1])));
  for (const x of ents) for (const p of entPoints(x)) grow(p);
  if (!Number.isFinite(right)) (right = 0), (low = 0);
  /**
   * A viewport's view of the drawing (looking straight down on it - a plan view; another is left a frame): the
   * drawing's objects in its window, those its edge cuts cut to it, as a block whose base is the view's centre, with
   * the scale and turn it is put in at to fill the frame. (Pictures the edge cuts are left out, said.)
   */
  const STYLE = emptyDraft().dim;
  const propsOnly = (x: Ent2D): object => ({ id: x.id, ...propsOf(x) });
  const corners = (b: [V2, V2] | null): V2[] => (b ? [b[0], [b[1][0], b[0][1]], b[1], [b[0][0], b[1][1]]] : []);
  /** What an object is drawn of (a block's objects, a dimension's lines, arrows and text…). */
  const taken = (x: Ent2D): Ent2D[] => {
    const out = explode(x, blocks, STYLE) ?? [];
    if (x.t === "leader") {
      const J = x.pts[Math.max(0, x.pts.length - 2)];
      for (const arm of x.more ?? []) [...arm, J].slice(1).forEach((b, i) => out.push({ ...propsOnly(x), t: "line", a: arm[i], b } as Ent2D));
      const size = x.arrow ?? STYLE.arrow;
      if (x.arrowKind !== "none" && x.pts.length > 1)
        for (const [tip, next] of [[x.pts[0], x.pts[1]], ...(x.more ?? []).filter((m) => m.length).map((m) => [m[0], m[1] ?? J])]) {
          const l = dist(tip, next) || 1;
          const d: V2 = [((next[0] - tip[0]) / l) * size, ((next[1] - tip[1]) / l) * size];
          const back: V2 = [tip[0] + d[0], tip[1] + d[1]], w: V2 = [-d[1] / 6, d[0] / 6];
          out.push({ ...propsOnly(x), t: "hatch", loops: [[tip, [back[0] + w[0], back[1] + w[1]], [back[0] - w[0], back[1] - w[1]]]], pattern: "solid", scale: 1, angle: 0 } as Ent2D);
        }
    }
    return out;
  };
  const viewOf = (vp: DwgViewport, w: number, hh: number): { ents: Ent2D[]; at: V2; scale: number; rot: number } | null => {
    if ((vp.status ?? 1) <= 0) return null;
    const dir = vp.viewDirection;
    // Looking at the drawing from a slant (a side or isometric view): the drawing, flat, seen that way - each point
    // turned into the view's own frame (its x across, square to the drawing's up and the view's direction; its y up
    // the view), lines staying lines, circles and ellipses becoming ellipses, texts squeezed and leaning with it,
    // hatches, dimensions and blocks as what they are drawn of. In perspective: what is nearer the eye than the point
    // looked at larger, what is further smaller (that point itself at the view's own scale); what is behind the eye
    // is not seen. From the side, edge on: a frame.
    let src = model;
    const persp = (num(vp.statusBitFlags) & 1) !== 0;
    const tilted = !!dir && (Math.abs(dir.x ?? 0) > 1e-6 || Math.abs(dir.y ?? 0) > 1e-6);
    if (dir && (tilted || persp)) {
      const n = [num(dir.x), num(dir.y), num(dir.z)];
      const L = Math.hypot(n[0], n[1], n[2]);
      if (!(L > 0) || Math.abs(n[2] / L) < 1e-6) {
        leave("sheet views looking along the drawing (their frames drawn)");
        return null;
      }
      const [nx, ny, nz] = n.map((v) => v / L);
      // x of the view: Z × n (straight down: the drawing's own); y: n × x.
      const xl = Math.hypot(ny, nx);
      const X = tilted ? [-ny / xl, nx / xl, 0] : [1, 0, 0];
      const Y = [ny * X[2] - nz * X[1], nz * X[0] - nx * X[2], nx * X[1] - ny * X[0]];
      const tg = vp.targetPoint ?? {};
      const t3 = [num(tg.x) * k, num(tg.y) * k, num(tg.z) * k];
      // (The eye: the view's direction long from the point looked at.) How far in front of it a point is, of that.
      const eye = L * k;
      const near = ([x, y]: V2) => (persp ? 1 - ((x - t3[0]) * nx + (y - t3[1]) * ny - t3[2] * nz) / eye : 1);
      const LEAST = 0.02;
      // (The drawing is flat at z 0: a point (x, y) of it to the view.)
      const P = ([x, y]: V2): V2 => {
        const w = near([x, y]);
        return [((x - t3[0]) * X[0] + (y - t3[1]) * X[1] - t3[2] * X[2]) / w, ((x - t3[0]) * Y[0] + (y - t3[1]) * Y[1] - t3[2] * Y[2]) / w];
      };
      const A = (v: V2): V2 => [v[0] * X[0] + v[1] * X[1], v[0] * Y[0] + v[1] * Y[1]];
      let skipped = 0;
      src = [];
      // An ellipse round c' through c' + a cos t + b sin t: its axes, and the shift of its parameter.
      const ellipseOf = (c: V2, a: V2, b: V2, t0: number, t1: number | null, x: Ent2D): Ent2D => {
        const ab = a[0] * b[0] + a[1] * b[1], aa = a[0] ** 2 + a[1] ** 2, bb = b[0] ** 2 + b[1] ** 2;
        const s = 0.5 * Math.atan2(2 * ab, aa - bb);
        let u: V2 = [a[0] * Math.cos(s) + b[0] * Math.sin(s), a[1] * Math.cos(s) + b[1] * Math.sin(s)];
        let v: V2 = [-a[0] * Math.sin(s) + b[0] * Math.cos(s), -a[1] * Math.sin(s) + b[1] * Math.cos(s)];
        let back = false;
        if (u[0] * v[1] - u[1] * v[0] < 0) (v = [-v[0], -v[1]]), (back = true);
        if (Math.hypot(...v) > Math.hypot(...u)) {
          // (The longer one as rx: turned a quarter.)
          [u, v] = [v, [-u[0], -u[1]]];
          return ellipseFrom(c, u, v, back ? -(t0 - s) + Math.PI / 2 : t0 - s - Math.PI / 2, t1 === null ? null : back ? -(t1 - s) + Math.PI / 2 : t1 - s - Math.PI / 2, back, x);
        }
        return ellipseFrom(c, u, v, back ? -(t0 - s) : t0 - s, t1 === null ? null : back ? -(t1 - s) : t1 - s, back, x);
      };
      const ellipseFrom = (c: V2, u: V2, v: V2, p0: number, p1: number | null, back: boolean, x: Ent2D): Ent2D => {
        const e = { ...propsOnly(x), t: "ellipse", c, rx: Math.hypot(...u), ry: Math.hypot(...v), rot: Math.atan2(u[1], u[0]) } as Ent2D & { a0?: number; a1?: number };
        if (p1 !== null) [e.a0, e.a1] = back ? [p1, p0] : [p0, p1];
        return e;
      };
      // A path seen: its stretches in front of the eye, each a polyline.
      const path = (pts: V2[], x: Ent2D) => {
        let run: V2[] = [];
        const flush = () => {
          if (run.length === 2) src.push({ ...propsOnly(x), t: "line", a: run[0], b: run[1] } as Ent2D);
          else if (run.length > 2) src.push({ ...propsOnly(x), t: "pline", pts: run } as Ent2D);
          run = [];
        };
        pts.forEach((q, i) => {
          const w = near(q);
          if (i) {
            const p = pts[i - 1], wp = near(p);
            if (w >= LEAST !== wp >= LEAST) {
              const t = (LEAST - wp) / (w - wp);
              const cut: V2 = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
              run.push(P(cut));
              if (w < LEAST) flush();
            }
          }
          if (w >= LEAST) run.push(P(q));
        });
        flush();
      };
      const see = (x: Ent2D, deep = 0): void => {
        if (x.t === "hatch") {
          if (x.pattern === "solid") {
            const loops = (persp ? x.loops.map((l) => cutLoop(l, (q) => near(q) - LEAST)) : x.loops).filter((l) => l.length > 2);
            if (loops.length) src.push({ ...structuredClone(x), loops: loops.map((l) => l.map(P)) });
            return;
          }
          // (Its lines as they are seen: a pattern's own angles and spaces are not those of the drawing any more. One
          // far too dense for its place: coarser.)
          let segs = hatchSegments(x.loops, x.pattern, x.scale, x.angle);
          for (let c = 2; segs.length > 3000 && c < 1e4; c *= 2) segs = hatchSegments(x.loops, x.pattern, x.scale * c, x.angle);
          for (const [a, b] of segs) path([a, b], x);
          return;
        }
        if (x.t === "text") {
          // Each of its lines: how the drawing's plane is seen where it stands (a step along the line, a step up it).
          const h = x.h, rot = x.rot ?? 0;
          textLines(x).forEach((s, i) => {
            const p: V2 = [x.p[0] + i * h * 1.6 * Math.sin(rot), x.p[1] - i * h * 1.6 * Math.cos(rot)];
            if (!s.trim() || near(p) < LEAST) return;
            const d = persp ? h * 1e-3 : 1;
            const at = P(p);
            const step = (c: number, s: number): V2 => {
              const q = P([p[0] + c * d, p[1] + s * d]);
              return [(q[0] - at[0]) / d, (q[1] - at[1]) / d];
            };
            let U = step(Math.cos(rot), Math.sin(rot));
            const V = step(-Math.sin(rot), Math.cos(rot));
            // (Seen from under the drawing: mirrored.)
            const back = cross(U, V) < 0;
            if (back) U = [-U[0], -U[1]];
            const u = Math.hypot(...U), high = cross(U, V) / u;
            if (!(high > 1e-6) || !(u > 1e-6)) return;
            const wide = ((back ? -1 : 1) * u * (x.wide ?? 1)) / high;
            const lean = Math.atan2(U[0] * V[0] + U[1] * V[1], u * high);
            const { width: _w, ...rest } = structuredClone(x);
            void _w;
            src.push({ ...rest, p: at, text: s, h: h * high, rot: Math.atan2(U[1], U[0]), ...(Math.abs(wide - 1) > 1e-9 ? { wide } : {}), ...(Math.abs(lean) > 1e-9 ? { lean } : {}) });
          });
          return;
        }
        if (x.t === "image") return void skipped++;
        if (x.t === "xline") return path(piecesOf(x).flatMap((q) => (q.k === "l" ? [q.a, q.b] : [])), x);
        if (x.t === "insert" || x.t === "dim" || x.t === "leader" || x.t === "table" || x.t === "cloud") {
          if (deep < 9) for (const y of taken(x)) see(y, deep + 1);
          return;
        }
        if (x.t === "point") {
          if (near(x.p) >= LEAST) src.push({ ...structuredClone(x), p: P(x.p) });
          return;
        }
        if (persp) {
          // (Curves in perspective: through points close along them.)
          const pts: V2[] = [];
          for (const q of piecesOf(x)) {
            const more = q.k === "l" ? [q.a, q.b] : along(q);
            pts.push(...(pts.length && Math.hypot(pts[pts.length - 1][0] - more[0][0], pts[pts.length - 1][1] - more[0][1]) < 1e-9 ? more.slice(1) : more));
          }
          return path(pts, x);
        }
        if (x.t === "line") src.push({ ...structuredClone(x), a: P(x.a), b: P(x.b) });
        else if (x.t === "pline") {
          const k2 = x.pts.length;
          const pts: V2[] = [];
          if (!x.bulge?.some((g) => Math.abs(g) > 1e-12)) pts.push(...x.pts);
          else {
            for (let i = 0; i < (x.closed ? k2 : k2 - 1); i++) pts.push(...bulgePoints(x.pts[i], x.pts[(i + 1) % k2], x.bulge?.[i] ?? 0));
            if (!x.closed) pts.push(x.pts[k2 - 1]);
          }
          src.push({ ...structuredClone(x), pts: pts.map(P), bulge: undefined });
        } else if (x.t === "spline") src.push({ ...structuredClone(x), pts: x.pts.map(P) });
        else if (x.t === "circle") src.push(ellipseOf(P(x.c), A([x.r, 0]), A([0, x.r]), 0, null, x));
        else if (x.t === "arc") src.push(ellipseOf(P(x.c), A([x.r, 0]), A([0, x.r]), x.a0, x.a1, x));
        else if (x.t === "ellipse") {
          const [cs, sn] = [Math.cos(x.rot), Math.sin(x.rot)];
          const whole = x.a0 === undefined || x.a1 === undefined;
          src.push(ellipseOf(P(x.c), A([x.rx * cs, x.rx * sn]), A([-x.ry * sn, x.ry * cs]), x.a0 ?? 0, whole ? null : x.a1!, x));
        }
      };
      for (const x of model) see(x);
      if (skipped) leave("pictures in a sheet's slanted view (left out of it)", skipped);
    }
    const vh = num(vp.viewHeight) * k;
    const dc = vp.displayCenter;
    if (!(vh > 0) || !dc) return null;
    const scale = hh / vh;
    const at: V2 = [num(dc.x) * k, num(dc.y) * k];
    const halfW = w / scale / 2, halfH = vh / 2;
    const rot = num(vp.viewTwistAngle);
    // (The window in the drawing: turned with the view.)
    const inside = (p: V2) => {
      const dx = p[0] - at[0], dy = p[1] - at[1];
      const u = dx * Math.cos(rot) - dy * Math.sin(rot), v = dx * Math.sin(rot) + dy * Math.cos(rot);
      return Math.abs(u) <= halfW * (1 + 1e-9) && Math.abs(v) <= halfH * (1 + 1e-9);
    };
    const picked: Ent2D[] = [];
    let cut = 0;
    // (A straight run cut by the window: the part of it in the window - in the window's own frame, square.)
    const toW = (p: V2): V2 => {
      const dx = p[0] - at[0], dy = p[1] - at[1];
      return [dx * Math.cos(rot) - dy * Math.sin(rot), dx * Math.sin(rot) + dy * Math.cos(rot)];
    };
    const fromW = ([u, v]: V2): V2 => [at[0] + u * Math.cos(rot) + v * Math.sin(rot), at[1] - u * Math.sin(rot) + v * Math.cos(rot)];
    const clip = (a: V2, b: V2): [V2, V2] | null => {
      const [p, q] = [toW(a), toW(b)];
      let t0 = 0, t1 = 1;
      const d = [q[0] - p[0], q[1] - p[1]];
      for (const [k, lim] of [[0, halfW], [1, halfH]] as const)
        for (const sgn of [-1, 1]) {
          // sgn·(p + t d)[k] <= lim
          const num = lim - sgn * p[k], den = sgn * d[k];
          if (Math.abs(den) < 1e-15) {
            if (num < 0) return null;
          } else if (den > 0) t1 = Math.min(t1, num / den);
          else t0 = Math.max(t0, num / den);
        }
      if (t1 - t0 < 1e-12) return null;
      return [fromW([p[0] + d[0] * t0, p[1] + d[1] * t0]), fromW([p[0] + d[0] * t1, p[1] + d[1] * t1])];
    };
    const same = (a: V2, b: V2) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9;
    const pick = (x: Ent2D, deep = 0): void => {
      if (x.t === "xline") {
        const [q] = piecesOf(x);
        const c = q.k === "l" ? clip(q.a, q.b) : null;
        if (c) picked.push({ ...propsOnly(x), id: newId(), t: "line", a: c[0], b: c[1] } as Ent2D);
        return;
      }
      // (What is more than its own points - a block, a text, a dimension: the box round all it draws.)
      const box = x.t === "text" ? textBox(x) : x.t === "insert" || x.t === "dim" || x.t === "leader" || x.t === "table" || x.t === "cloud" ? corners(boxOf(x, blocks, STYLE)) : null;
      const pts = box ?? entPoints(x);
      if (!pts.length) return;
      const n = pts.filter(inside).length;
      if (n === pts.length) picked.push({ ...structuredClone(x), id: newId() });
      else if (x.t === "text") {
        // (Letters are not cut: a text over the window's edge is there when it starts in the window or its middle is.)
        if (inside(x.p) || inside([(pts[0][0] + pts[2][0]) / 2, (pts[0][1] + pts[2][1]) / 2])) picked.push({ ...structuredClone(x), id: newId() });
      } else if (x.t === "hatch") {
        // Its outlines cut to the window, side by side (its pattern's lines stay where they were).
        const loops = x.loops
          .map((l) => {
            let w = l.map(toW);
            for (const f of [(q: V2) => halfW - q[0], (q: V2) => halfW + q[0], (q: V2) => halfH - q[1], (q: V2) => halfH + q[1]]) w = cutLoop(w, f);
            return w.map(fromW);
          })
          .filter((l) => l.length > 2);
        if (loops.length) picked.push({ ...structuredClone(x), id: newId(), loops });
      } else if (x.t === "insert" || x.t === "dim" || x.t === "leader" || x.t === "table" || x.t === "cloud") {
        // Cut by the window's edge: what it is drawn of, each piece of that by itself.
        if (deep < 9) for (const y of taken(x)) pick(y, deep + 1);
      } else if (x.t === "line") {
        const c = clip(x.a, x.b);
        if (c) picked.push({ ...structuredClone(x), id: newId(), a: c[0], b: c[1] });
      } else if (x.t === "pline" || x.t === "spline" || x.t === "ellipse") {
        // Its runs in the window, each unbroken stretch a polyline of its own (a curve: through points close along it).
        let ring: V2[];
        if (x.t === "pline" && !x.bulge?.some((b) => Math.abs(b) > 1e-12)) ring = x.closed ? [...x.pts, x.pts[0]] : x.pts;
        else if (x.t === "pline") {
          const k = x.pts.length;
          ring = [];
          for (let i = 0; i < (x.closed ? k : k - 1); i++) ring.push(...bulgePoints(x.pts[i], x.pts[(i + 1) % k], x.bulge?.[i] ?? 0));
          ring.push(x.closed ? x.pts[0] : x.pts[k - 1]);
        } else if (x.t === "spline") {
          ring = splinePoints(x.pts, !!x.closed);
          if (x.closed && ring.length) ring.push(ring[0]);
        } else {
          const t0 = x.a0 ?? 0;
          let t1 = x.a1 ?? 2 * Math.PI;
          while (t1 <= t0) t1 += 2 * Math.PI;
          const [cs, sn] = [Math.cos(x.rot), Math.sin(x.rot)];
          ring = Array.from({ length: 97 }, (_, i) => {
            const t = t0 + ((t1 - t0) * i) / 96;
            const [u, v] = [x.rx * Math.cos(t), x.ry * Math.sin(t)];
            return [x.c[0] + u * cs - v * sn, x.c[1] + u * sn + v * cs] as V2;
          });
        }
        const like = { ...structuredClone(x) } as Record<string, unknown>;
        for (const key of ["t", "pts", "bulge", "closed", "c", "rx", "ry", "rot", "a0", "a1"]) delete like[key];
        let run: V2[] = [];
        const flush = () => {
          if (run.length >= 2) picked.push({ ...(like as object), id: newId(), t: "pline", pts: run } as Ent2D);
          run = [];
        };
        for (let i = 1; i < ring.length; i++) {
          const c = clip(ring[i - 1], ring[i]);
          if (!c) {
            flush();
            continue;
          }
          if (run.length && same(run[run.length - 1], c[0])) run.push(c[1]);
          else {
            flush();
            run = [c[0], c[1]];
          }
        }
        flush();
      } else if (x.t === "circle" || x.t === "arc") {
        // Its pieces in the window: cut where it crosses the window's sides (in the window's frame a world angle φ
        // is φ + rot), each piece kept whose middle is in the window.
        const cw = toW(x.c);
        const TAU = 2 * Math.PI;
        const a0 = x.t === "arc" ? x.a0 : 0;
        let a1 = x.t === "arc" ? x.a1 : TAU;
        while (a1 <= a0) a1 += TAU;
        const cuts = [a0, a1];
        for (const [k, lim] of [[0, halfW], [1, halfH]] as const)
          for (const sgn of [-1, 1]) {
            const off = (sgn * lim - cw[k]) / x.r;
            if (Math.abs(off) > 1) continue;
            const base = k === 0 ? Math.acos(off) : Math.asin(off);
            for (const th of k === 0 ? [base, -base] : [base, Math.PI - base]) {
              let phi = th - rot;
              while (phi < a0) phi += TAU;
              while (phi >= a0 + TAU) phi -= TAU;
              if (phi > a0 && phi < a1) cuts.push(phi);
            }
          }
        cuts.sort((p, q) => p - q);
        const pieces: [number, number][] = [];
        for (let i = 1; i < cuts.length; i++) {
          const [s0, s1] = [cuts[i - 1], cuts[i]];
          if (s1 - s0 < 1e-9) continue;
          const m = (s0 + s1) / 2;
          if (!inside([x.c[0] + x.r * Math.cos(m), x.c[1] + x.r * Math.sin(m)])) continue;
          const last = pieces[pieces.length - 1];
          if (last && Math.abs(last[1] - s0) < 1e-9) last[1] = s1;
          else pieces.push([s0, s1]);
        }
        // (A whole circle in pieces that meet across its start: one piece.)
        if (x.t === "circle" && pieces.length > 1 && Math.abs(pieces[0][0]) < 1e-9 && Math.abs(pieces[pieces.length - 1][1] - TAU) < 1e-9) pieces[0][0] = pieces.pop()![0] - TAU;
        for (const [s0, s1] of pieces) {
          const { t: _t, ...rest } = structuredClone(x) as Ent2D & { t: "circle" | "arc" };
          void _t;
          if (x.t === "circle" && s1 - s0 >= TAU - 1e-9) picked.push({ ...structuredClone(x), id: newId() });
          else picked.push({ ...(rest as Omit<typeof rest, "a0" | "a1">), id: newId(), t: "arc", c: x.c, r: x.r, a0: s0, a1: s1 } as Ent2D);
        }
      } else if (n) cut++;
    };
    for (const x of src) pick(x);
    if (cut) leave("pictures a sheet's view cuts through (left out of the view)", cut);
    return picked.length ? { ents: picked, at, scale, rot } : null;
  };
  let gap = 0;
  const model = ents.slice();
  for (const sh of sheets) {
    const own: Ent2D[] = [];
    let views = 0;
    for (const e of sh.ents) {
      if (e.type === "VIEWPORT") {
        // (A viewport: its frame on the sheet. The first one, the sheet itself, is not drawn.)
        const c = p3(e.viewportCenter ?? e.center);
        const w = num(e.width) * k, hh = num(e.height) * k;
        if (!c || !(w > 0) || !(hh > 0) || num(e.viewportId ?? e.id, 2) === 1) continue;
        const [cx, cy] = v2(c);
        own.push({ ...base(e), t: "pline", pts: [[cx - w / 2, cy - hh / 2], [cx + w / 2, cy - hh / 2], [cx + w / 2, cy + hh / 2], [cx - w / 2, cy + hh / 2]], closed: true });
        // What it shows of the drawing: the part of it in its window, scaled to the sheet as the file has it.
        const shown = viewOf(e as DwgViewport, w, hh);
        if (shown) {
          let name = blockName(`*${sh.name}_view`);
          while (blocks[name] || used.has(name)) name += "_";
          used.add(name);
          blocks[name] = { base: shown.at, ents: shown.ents, description: `${sh.name}: a view of the drawing` };
          own.push({ id: newId(), layer: base(e).layer, t: "insert", block: name, p: [cx, cy], sx: shown.scale, sy: shown.scale, rot: shown.rot });
          views++;
        }
        continue;
      }
      own.push(...one(e, false));
    }
    // (A sheet with nothing on it - neither of its own nor shown of the drawing - is not brought: nothing to see.)
    if (!views && !sh.ents.some((e) => e.type !== "VIEWPORT")) continue;
    if (sh.lim) {
      const [a, b] = sh.lim;
      own.push({ id: newId(), layer: "0", t: "pline", pts: [a, [b[0], a[1]], b, [a[0], b[1]]], closed: true });
    }
    if (!own.length) continue;
    let name = `${blockName("*" + sh.name)}`;
    while (blocks[name] || used.has(name)) name += "_";
    used.add(name);
    let lo: V2 = [Infinity, Infinity], hi: V2 = [-Infinity, -Infinity];
    for (const x of own) for (const p of entPoints(x)) (lo = [Math.min(lo[0], p[0]), Math.min(lo[1], p[1])]), (hi = [Math.max(hi[0], p[0]), Math.max(hi[1], p[1])]);
    if (!Number.isFinite(lo[0])) continue;
    blocks[name] = { base: lo, ents: own, description: sh.name };
    const space = Math.max(hi[0] - lo[0], hi[1] - lo[1]) * 0.1;
    gap ||= space;
    ents.push({ id: newId(), layer: "0", t: "insert", block: name, p: [right + gap, low], sx: 1, sy: 1, rot: 0 });
    right += gap + (hi[0] - lo[0]);
    made["sheets"] = (made["sheets"] ?? 0) + 1;
  }
  return { layers, ents, blocks, units: unit ? unit[0] : null, scale: k, left, made, ...(pictures.length ? { pictures } : {}) };
}

/**
 * The drawing's pictures put in their frames from their files, given with it (by file name, letter case aside; as
 * data URLs): each frame and name drawn for one becomes the picture itself, where it lies and as big. One laid
 * turned stays a frame (a picture here is not turned). Gives how many were put in.
 */
export function withPictures(r: DrawingRead, files: Map<string, string>): number {
  const byName = new Map([...files].map(([n, src]) => [n.toLowerCase(), src] as const));
  let n = 0;
  for (const pic of r.pictures ?? []) {
    const src = byName.get(pic.file.toLowerCase());
    if (!src || pic.turned) continue;
    const at = r.ents.findIndex((e) => e.id === pic.ids[0]);
    if (at < 0) continue;
    const frame = r.ents[at];
    r.ents = r.ents.filter((e) => !pic.ids.includes(e.id));
    r.ents.splice(at, 0, { id: frame.id, layer: frame.layer, ...(frame.color ? { color: frame.color } : {}), t: "image", p: pic.p, w: pic.w, hgt: pic.hgt, src });
    n++;
  }
  const key = "raster pictures (their files are not in the drawing: their frames drawn)";
  if (n && r.left[key]) {
    r.left[key] -= n;
    if (r.left[key] <= 0) delete r.left[key];
  }
  if (n) r.made.image = (r.made.image ?? 0) + n;
  return n;
}

/**
 * What was read put into a drawing: its layers that the drawing has not (one of the same name stays as the drawing
 * has it), its blocks (one whose name is taken by a different block gets a name of its own) and its objects.
 */
export function mergeDrawing(d: Draft2D, r: DrawingRead): void {
  const have = new Set(d.layers.map((l) => l.name));
  for (const l of r.layers) if (!have.has(l.name)) d.layers.push({ ...l }), have.add(l.name);
  const renamed = new Map<string, string>();
  for (const [name, b] of Object.entries(r.blocks)) {
    let as = name;
    if (d.blocks[as] && JSON.stringify(d.blocks[as].ents.map(({ id: _id, ...x }) => x)) !== JSON.stringify(b.ents.map(({ id: _id, ...x }) => x))) {
      let i = 2;
      while (d.blocks[`${name}_${i}`]) i++;
      as = `${name}_${i}`;
      renamed.set(name, as);
    }
    if (!d.blocks[as]) d.blocks[as] = b;
  }
  const named = (e: Ent2D): Ent2D => (e.t === "insert" && renamed.has(e.block) ? { ...e, block: renamed.get(e.block)! } : e);
  if (renamed.size) for (const as of renamed.values()) d.blocks[as] = { ...d.blocks[as], ents: d.blocks[as].ents.map(named) };
  d.ents.push(...r.ents.map(named));
}

/** In words: how much was read, in what units, and what was left out (`t`: each part put into the app's language). */
export function readSummary(r: DrawingRead, t: (s: string) => string = (s) => s): string {
  const out = [`${t("Objects read")}: ${r.ents.length}`];
  out.push(`${t("layers")}: ${r.layers.length}`);
  const blocks = Object.keys(r.blocks).length;
  if (blocks) out.push(`${t("blocks")}: ${blocks}`);
  let s = out.join(", ");
  if (r.units && r.scale !== 1) s += ` (${t("drawn in")} ${t(r.units)}, ${t("sized in mm")})`;
  const left = Object.entries(r.left);
  if (left.length) s += `. ${t("Left out")}: ${left.map(([what, n]) => `${t(what)}: ${n}`).join(", ")}`;
  return s;
}

/**
 * A DXF file's own words about its layers and about each object's colour and width, put into what the reader gave:
 * read from a DXF, a layer switched off comes as a grey one that is on, its lock and its "not printed" are lost, and
 * an object's own true colour and width do not come at all. The file is text: those few numbers are read from it.
 * (Objects are matched one to one, in the file's order - and left as the reader gave them if the two do not agree.)
 */
export function dxfExtras(text: string, db: DwgDb): void {
  if (!/^\s*0\s*\r?\n\s*SECTION/.test(text)) return;
  const rows = text.split(/\r?\n/);
  const pairs: [number, string][] = [];
  for (let i = 0; i + 1 < rows.length; i += 2) pairs.push([parseInt(rows[i].trim(), 10), rows[i + 1].trim()]);
  const name = (s: string) => s.replace(/\\U\+([0-9A-Fa-f]{4})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));
  const section = (what: string): [number, number] | null => {
    const from = pairs.findIndex((p, i) => p[0] === 2 && p[1] === what && pairs[i - 1]?.[0] === 0 && pairs[i - 1][1] === "SECTION");
    if (from < 0) return null;
    const to = pairs.findIndex((p, i) => i > from && p[0] === 0 && p[1] === "ENDSEC");
    return [from + 1, to < 0 ? pairs.length : to];
  };
  /** The records of a run of pairs: each begins at a code 0. */
  const records = (from: number, to: number): { type: string; codes: [number, string][] }[] => {
    const out: { type: string; codes: [number, string][] }[] = [];
    for (let i = from; i < to; i++) {
      if (pairs[i][0] === 0) out.push({ type: pairs[i][1], codes: [] });
      else out[out.length - 1]?.codes.push(pairs[i]);
    }
    return out;
  };
  const code = (r: { codes: [number, string][] }, c: number): string | undefined => r.codes.find((x) => x[0] === c)?.[1];
  const lw = (v: string | undefined): number | undefined => {
    if (v === undefined) return undefined;
    const mm = Number(v) / 100;
    if (!(mm >= 0)) return 31;
    let best = 0;
    WIDTHS.forEach((w, i) => Math.abs(w - mm) < Math.abs(WIDTHS[best] - mm) && (best = i));
    return best;
  };

  const tables = section("TABLES");
  if (tables) {
    const recs = records(tables[0], tables[1]);
    const start = recs.findIndex((r) => r.type === "TABLE" && code(r, 2) === "LAYER");
    for (let i = start + 1; start >= 0 && i < recs.length && recs[i].type === "LAYER"; i++) {
      const r = recs[i];
      const l = db.tables.LAYER?.entries.find((x) => x.name === name(code(r, 2) ?? ""));
      if (!l) continue;
      const c62 = Number(code(r, 62) ?? 7);
      const flags = Number(code(r, 70) ?? 0);
      const own = code(r, 420);
      l.off = c62 < 0;
      l.frozen = !!(flags & 1);
      l.locked = !!(flags & 4);
      l.plotFlag = code(r, 290) === "0" ? 0 : 1;
      l.colorIndex = own !== undefined ? 256 : Math.abs(c62) || 7;
      if (own !== undefined) l.color = Number(own);
      const w = lw(code(r, 370));
      if (w !== undefined) l.lineweight = w;
    }
  }

  const ents = section("ENTITIES");
  if (ents) {
    // (What belongs to the object before it - a polyline's points, a block's attributes - is not an object of its own.)
    const recs = records(ents[0], ents[1]).filter((r) => !["VERTEX", "SEQEND", "ATTRIB"].includes(r.type));
    const same = recs.length === db.entities.length && recs.every((r, i) => db.entities[i].type === r.type || db.entities[i].type.startsWith(r.type) || r.type.startsWith(db.entities[i].type));
    if (same)
      recs.forEach((r, i) => {
        const e = db.entities[i];
        const own = code(r, 420);
        if (own !== undefined) (e.color = Number(own)), (e.colorIndex = 256);
        const w = lw(code(r, 370));
        if (w !== undefined) e.lineweight = Number(code(r, 370)) < 0 ? 29 : w;
      });
  }
}

// ---------------------------------------------------------------- the reader itself

/** Is this a DWG file (by how it begins: "AC" and its version's number)? */
export const looksLikeDwg = (bytes: Uint8Array): boolean => bytes.length > 6 && bytes[0] === 0x41 && bytes[1] === 0x43 && bytes[2] >= 0x30 && bytes[2] <= 0x39;

/** A DWG file's version as its first six letters say it ("AC1015": the 2000 format), in words. */
export function dwgVersion(bytes: Uint8Array): string {
  const tag = String.fromCharCode(...bytes.slice(0, 6));
  const known: Record<string, string> = { AC1009: "R12", AC1012: "R13", AC1014: "R14", AC1015: "2000", AC1018: "2004", AC1021: "2007", AC1024: "2010", AC1027: "2013", AC1032: "2018" };
  return known[tag] ?? tag;
}

type Reader = { read(data: ArrayBuffer, dxf: boolean): DwgDb | null };
let reader: Promise<Reader> | null = null;

/**
 * The reader, fetched the first time a drawing is opened (some 8 MB: not part of the app's start). `progress` is told
 * what is going on, in words to show.
 */
function loadReader(progress?: (what: string) => void): Promise<Reader> {
  reader ??= (async () => {
    progress?.("Fetching the drawing reader (once)…");
    const lib = await import("@mlightcad/libredwg-web");
    // In a browser the reader's own file (.wasm) is one of the app's files, fetched now; elsewhere (a test) it is
    // found where the package has it.
    const wasm = typeof window !== "undefined" && typeof document !== "undefined" ? new URL("../../node_modules/@mlightcad/libredwg-web/wasm/libredwg-web.wasm", import.meta.url).href : null;
    const dwg = lib.LibreDwg.createByWasmInstance(wasm ? await lib.createModule({ locateFile: () => wasm }) : await lib.createModule());
    return {
      read(data, dxf) {
        const raw = dwg.dwg_read_data(data, dxf ? lib.Dwg_File_Type.DXF : lib.Dwg_File_Type.DWG);
        if (!raw) return null;
        try {
          return dwg.convert(raw) as unknown as DwgDb;
        } finally {
          dwg.dwg_free(raw);
        }
      },
    };
  })();
  // (A failed fetch is tried again the next time.)
  reader.catch(() => (reader = null));
  return reader;
}

/** A DWG or DXF file's bytes read into this app's objects. Throws with words to show when it cannot be read. */
export async function readDrawing(data: ArrayBuffer, name: string, newId: () => string, progress?: (what: string) => void): Promise<DrawingRead> {
  const bytes = new Uint8Array(data);
  const dwg = looksLikeDwg(bytes);
  if (!dwg && /\.dwg$/i.test(name)) throw new Error("This is not a DWG file (it does not begin as one)");
  const lib = await loadReader(progress);
  progress?.("Reading the drawing…");
  // (A moment for the words to show before the page is busy reading.)
  await new Promise((r) => setTimeout(r, 0));
  let db: DwgDb | null = null;
  try {
    db = lib.read(data, !dwg);
  } catch {
    db = null;
  }
  // (A file that only begins as a drawing comes back as one with nothing in it at all.)
  if (!db || (!(db.entities?.length ?? 0) && !(db.tables?.LAYER?.entries?.length ?? 0))) throw new Error(dwg ? "This DWG file could not be read: it may be damaged, or of a kind not read yet" : "This DXF file could not be read: it may be damaged");
  if (!dwg) dxfExtras(new TextDecoder().decode(bytes), db);
  return drawingToDraft(db, newId);
}
