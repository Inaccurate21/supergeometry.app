/**
 * The print window's arithmetic: papers, scales, the area to print, where it goes on the paper, the printed SVG.
 * (No page needed: tested on its own.)
 */
type V2 = [number, number];

export interface PlotLook {
  style: "color" | "mono" | "gray";
  lineweights: boolean;
  /** Paper mm per drawing unit the lineweights are drawn for (1: lineweights scaled with the drawing). */
  lwScale: number;
  plotOnly: boolean;
}

export interface PlotSettings {
  paper: string;
  landscape: boolean;
  area: "window" | "extents" | "display" | "limits";
  window?: [V2, V2];
  fit: boolean;
  /** Paper mm per drawing mm (1:50 is 0.02). */
  scale: number;
  scaleLw: boolean;
  center: boolean;
  offset: V2;
  style: "color" | "mono" | "gray";
  lineweights: boolean;
  hideNoPlot: boolean;
  margins: number;
  upsideDown: boolean;
  copies: number;
  stamp: boolean;
}

/** What is printed: a 2D drawing (y up, drawing units) or a drawing sheet (y down, mm). */
export interface PlotSource {
  title: string;
  /** Its y runs up (a 2D drawing) or down (a sheet). */
  yUp: boolean;
  units: "mm" | "cm" | "m" | "in";
  extents(): [V2, V2] | null;
  display(): [V2, V2] | null;
  limits(): [V2, V2] | null;
  /** The drawing in its own coordinates, for the given look. */
  body(look: PlotLook): string;
  /** The body's colours left as drawn: turned black or grey here (a sheet's own SVG). */
  recolor?: boolean;
  settings: Partial<PlotSettings>;
  save(s: PlotSettings): void;
  /** Two corners picked on the drawing (the print window hidden meanwhile). */
  pickWindow?(): Promise<[V2, V2] | null>;
}

/** Paper sizes, mm (portrait: width, height). */
export const PAPERS: [string, number, number][] = [
  ["ISO A4", 210, 297],
  ["ISO A3", 297, 420],
  ["ISO A2", 420, 594],
  ["ISO A1", 594, 841],
  ["ISO A0", 841, 1189],
  ["ISO A5", 148, 210],
  ["ISO B4", 250, 353],
  ["ISO B3", 353, 500],
  ["ANSI A (Letter)", 215.9, 279.4],
  ["ANSI B (Tabloid)", 279.4, 431.8],
  ["ANSI C", 431.8, 558.8],
  ["ANSI D", 558.8, 863.6],
  ["ANSI E", 863.6, 1117.6],
  ["Legal", 215.9, 355.6],
];

/** Scales offered, as [label, paper per drawing]. */
export const SCALES: [string, number][] = [
  ["1:1", 1],
  ["1:2", 1 / 2],
  ["1:5", 1 / 5],
  ["1:10", 1 / 10],
  ["1:20", 1 / 20],
  ["1:25", 1 / 25],
  ["1:50", 1 / 50],
  ["1:100", 1 / 100],
  ["1:200", 1 / 200],
  ["1:500", 1 / 500],
  ["1:1000", 1 / 1000],
  ["2:1", 2],
  ["5:1", 5],
  ["10:1", 10],
];

export const UNIT_MM = { mm: 1, cm: 10, m: 1000, in: 25.4 } as const;

export function plotDefaults(s: Partial<PlotSettings> = {}): PlotSettings {
  return {
    paper: "ISO A4",
    landscape: true,
    area: "extents",
    fit: true,
    scale: 1,
    scaleLw: false,
    center: true,
    offset: [0, 0],
    style: "mono",
    lineweights: true,
    hideNoPlot: true,
    margins: 5,
    upsideDown: false,
    copies: 1,
    stamp: false,
    ...s,
  };
}

export function paperSize(s: Pick<PlotSettings, "paper" | "landscape">): [number, number] {
  const p = PAPERS.find((x) => x[0] === s.paper) ?? PAPERS[0];
  return s.landscape ? [p[2], p[1]] : [p[1], p[2]];
}

/** The area to print, corners ordered (low, high); null when there's none. */
export function plotArea(src: Pick<PlotSource, "extents" | "display" | "limits">, s: Pick<PlotSettings, "area" | "window">): [V2, V2] | null {
  const raw = s.area === "window" ? (s.window ?? null) : s.area === "display" ? src.display() : s.area === "limits" ? (src.limits() ?? src.extents()) : src.extents();
  if (!raw) return null;
  const [a, b] = raw;
  return [
    [Math.min(a[0], b[0]), Math.min(a[1], b[1])],
    [Math.max(a[0], b[0]), Math.max(a[1], b[1])],
  ];
}

export interface Placement {
  /** Paper mm per drawing unit. */
  k: number;
  /** The paper's size, mm. */
  W: number;
  H: number;
  /** The printed area on the paper (left, top, width, height; mm). */
  box: [number, number, number, number];
  /** The SVG transform from the drawing's coordinates to the paper's. */
  transform: string;
  /** Scale as shown ("1:50", or "1:37.2" when fitted). */
  label: string;
  /** Some of the area runs off the paper's printable part. */
  clipped: boolean;
}

const r4 = (v: number) => Math.round(v * 1e4) / 1e4;

/** Where the area goes on the paper and how big. */
export function placePlot(area: [V2, V2], s: PlotSettings, units: PlotSource["units"], yUp: boolean): Placement {
  const [W, H] = paperSize(s);
  const m = Math.max(0, s.margins);
  const w = Math.max(area[1][0] - area[0][0], 1e-9);
  const h = Math.max(area[1][1] - area[0][1], 1e-9);
  const pw = Math.max(W - 2 * m, 1);
  const ph = Math.max(H - 2 * m, 1);
  const k = s.fit ? Math.min(pw / w, ph / h) : s.scale * UNIT_MM[units];
  const bw = w * k;
  const bh = h * k;
  const L = s.center ? m + (pw - bw) / 2 : m + s.offset[0];
  const T = s.center ? m + (ph - bh) / 2 : H - m - s.offset[1] - bh;
  const [x0, y0] = area[0];
  const y1 = area[1][1];
  const transform = yUp ? `matrix(${r4(k)} 0 0 ${r4(-k)} ${r4(L - x0 * k)} ${r4(T + y1 * k)})` : `matrix(${r4(k)} 0 0 ${r4(k)} ${r4(L - x0 * k)} ${r4(T - y0 * k)})`;
  const ratio = k / UNIT_MM[units];
  const fmt = (v: number) => String(Math.round(v * 100) / 100);
  const label = ratio >= 1 ? `${fmt(ratio)}:1` : `1:${fmt(1 / ratio)}`;
  const e = 0.01;
  const clipped = L < m - e || T < m - e || L + bw > W - m + e || T + bh > H - m + e;
  return { k, W, H, box: [L, T, bw, bh], transform, label, clipped };
}

/** Colours turned black (mono) or grey (gray), white and none left as they are. */
export function recolor(svg: string, style: PlotSettings["style"]): string {
  if (style === "color") return svg;
  const map = (c: string): string => {
    const hex = c.toLowerCase();
    if (hex === "#fff" || hex === "#ffffff" || hex === "white") return c;
    if (style === "mono") return "#000";
    const n = parseColor(hex);
    if (!n) return c;
    const g = Math.round(0.299 * n[0] + 0.587 * n[1] + 0.114 * n[2]);
    // (Grey kept readable: nothing lighter than 70 %.)
    const v = Math.min(g, 178).toString(16).padStart(2, "0");
    return `#${v}${v}${v}`;
  };
  return svg.replace(/(fill|stroke|color)(="|:\s*)(#[0-9a-fA-F]{3,6}\b|rgb\([^)]*\)|black|red|blue|green)/g, (_all, k: string, sep: string, c: string) => `${k}${sep}${map(c)}`);
}
function parseColor(c: string): [number, number, number] | null {
  let m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(c);
  if (m) return [parseInt(m[1] + m[1], 16), parseInt(m[2] + m[2], 16), parseInt(m[3] + m[3], 16)];
  m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/.exec(c);
  if (m) return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
  m = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(c);
  if (m) return [+m[1], +m[2], +m[3]];
  const named: Record<string, [number, number, number]> = { black: [0, 0, 0], red: [255, 0, 0], blue: [0, 0, 255], green: [0, 128, 0] };
  return named[c] ?? null;
}

/** The printed sheet, an SVG the paper's size in mm. */
export function plotSVG(src: PlotSource, s: PlotSettings, date = new Date()): { svg: string; place: Placement } | null {
  const area = plotArea(src, s);
  if (!area) return null;
  const place = placePlot(area, s, src.units, src.yUp);
  const { W, H, k, box } = place;
  const look: PlotLook = { style: s.style, lineweights: s.lineweights, lwScale: s.scaleLw ? UNIT_MM[src.units] : k, plotOnly: s.hideNoPlot };
  let body = src.body(look);
  if (src.recolor) body = recolor(body, s.style);
  const m = Math.max(0, s.margins);
  const id = `pc${Math.random().toString(36).slice(2, 8)}`;
  // Clipped to the area picked and to the paper's printable part.
  // (Half a thick line's width more, not to halve the lines along the area's edge.)
  const pad = 0.5;
  const cx0 = Math.max(box[0] - pad, m);
  const cy0 = Math.max(box[1] - pad, m);
  const cx1 = Math.min(box[0] + box[2] + pad, W - m);
  const cy1 = Math.min(box[1] + box[3] + pad, H - m);
  const clip = `<clipPath id="${id}"><rect x="${r4(cx0)}" y="${r4(cy0)}" width="${r4(Math.max(0, cx1 - cx0))}" height="${r4(Math.max(0, cy1 - cy0))}"/></clipPath>`;
  let inner = `<g clip-path="url(#${id})"><g transform="${place.transform}">${body}</g></g>`;
  if (s.stamp) {
    const when = date.toISOString().slice(0, 16).replace("T", " ");
    const text = `${escapeXml(src.title)} · ${when} · ${place.label} · ${escapeXml(s.paper)}`;
    inner += `<text x="${r4(m)}" y="${r4(H - Math.max(1.5, m * 0.35))}" font-size="2.5" font-family="sans-serif" fill="#000">${text}</text>`;
  }
  if (s.upsideDown) inner = `<g transform="rotate(180 ${r4(W / 2)} ${r4(H / 2)})">${inner}</g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${r4(W)}mm" height="${r4(H)}mm" viewBox="0 0 ${r4(W)} ${r4(H)}"><defs>${clip}</defs><rect width="${r4(W)}" height="${r4(H)}" fill="#fff"/>${inner}</svg>`;
  return { svg, place };
}
const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

