// ISO metric threads (60° V): sizes, coarse pitches, depths. No kernel deps,
// so the Thread tool's panel can use it too.

/** ISO 261 coarse pitch for each nominal diameter (mm). */
const COARSE: [number, number][] = [
  [1, 0.25], [1.2, 0.25], [1.4, 0.3], [1.6, 0.35], [2, 0.4], [2.5, 0.45], [3, 0.5], [3.5, 0.6], [4, 0.7], [5, 0.8], [6, 1], [7, 1], [8, 1.25], [10, 1.5],
  [12, 1.75], [14, 2], [16, 2], [18, 2.5], [20, 2.5], [22, 2.5], [24, 3], [27, 3], [30, 3.5], [33, 3.5], [36, 4], [39, 4], [42, 4.5], [45, 4.5], [48, 5],
  [52, 5], [56, 5.5], [60, 5.5], [64, 6],
];

/** The standard size nearest a diameter, and its coarse pitch. */
export function isoSize(d: number): { d: number; pitch: number } {
  let best = COARSE[0];
  for (const c of COARSE) if (Math.abs(c[0] - d) < Math.abs(best[0] - d)) best = c;
  return { d: best[0], pitch: best[1] };
}

/** Depth of the groove (ISO basic profile): outside threads 17/24·H, inside 5/8·H, H = 0.866 P. */
export function threadDepth(pitch: number, inside: boolean): number {
  const H = (Math.sqrt(3) / 2) * pitch;
  return inside ? (5 / 8) * H : (17 / 24) * H;
}

/**
 * The nominal size a round face makes: an outside thread is cut into a
 * shank drawn at the nominal diameter; an inside one into a hole drawn at the
 * tap-drill size (nominal − pitch).
 */
export function nominalOf(faceDiameter: number, inside: boolean, pitch: number): number {
  return inside ? faceDiameter + pitch : faceDiameter;
}

/** For the panel: the pitch to start with for a round face. */
export function defaultPitch(faceDiameter: number, inside: boolean): number {
  // A hole: try sizes whose tap drill (nominal − pitch) is nearest the hole.
  if (inside) {
    let best = COARSE[0];
    for (const c of COARSE) if (Math.abs(c[0] - c[1] - faceDiameter) < Math.abs(best[0] - best[1] - faceDiameter)) best = c;
    return best[1];
  }
  return isoSize(faceDiameter).pitch;
}

/** "M10 × 1.5" (or "Ø10.3 × 1.5" when it isn't a standard size). */
export function threadLabel(faceDiameter: number, inside: boolean, pitch: number): string {
  const n = nominalOf(faceDiameter, inside, pitch);
  const std = isoSize(n);
  const fmt = (v: number) => String(Math.round(v * 100) / 100);
  return Math.abs(std.d - n) < 0.05 ? `M${fmt(std.d)} × ${fmt(pitch)}` : `Ø${fmt(n)} × ${fmt(pitch)}`;
}

// ------------------------------------------------------------ thread sizes of other kinds

/**
 * A thread size from a table: metric coarse and fine, unified inch coarse (UNC) and fine (UNF), pipe threads -
 * parallel (G) and tapered (NPT). `d` is the major diameter, `pitch` the crest-to-crest distance, both in mm; `tap`
 * the drill for the hole it is tapped into. (Here every one is made with the 60° profile, straight: G's 55° and
 * NPT's taper are in the name, for the drawing.)
 */
export interface ThreadSize {
  series: "M" | "MF" | "UNC" | "UNF" | "G" | "NPT";
  name: string;
  d: number;
  pitch: number;
  tap: number;
}

const IN = 25.4;
const tpi = (n: number) => Math.round((IN / n) * 1e4) / 1e4;

const FINE: [number, number][] = [
  [3, 0.35], [4, 0.5], [5, 0.5], [6, 0.75], [8, 1], [10, 1], [10, 1.25], [12, 1.25], [12, 1.5], [14, 1.5], [16, 1.5], [18, 1.5],
  [20, 1.5], [22, 1.5], [24, 2], [27, 2], [30, 2], [33, 2], [36, 3],
];
/** [name, major diameter in inches, threads per inch, tap drill in mm]. */
const UNC: [string, number, number, number][] = [
  ["#4-40", 0.112, 40, 2.26], ["#6-32", 0.138, 32, 2.71], ["#8-32", 0.164, 32, 3.45], ["#10-24", 0.19, 24, 3.8], ["1/4-20", 0.25, 20, 5.1],
  ["5/16-18", 0.3125, 18, 6.6], ["3/8-16", 0.375, 16, 8], ["7/16-14", 0.4375, 14, 9.4], ["1/2-13", 0.5, 13, 10.8], ["5/8-11", 0.625, 11, 13.5],
  ["3/4-10", 0.75, 10, 16.5], ["7/8-9", 0.875, 9, 19.5], ["1-8", 1, 8, 22.25],
];
const UNF: [string, number, number, number][] = [
  ["#10-32", 0.19, 32, 4.1], ["1/4-28", 0.25, 28, 5.5], ["5/16-24", 0.3125, 24, 6.9], ["3/8-24", 0.375, 24, 8.5], ["7/16-20", 0.4375, 20, 9.9],
  ["1/2-20", 0.5, 20, 11.5], ["5/8-18", 0.625, 18, 14.5], ["3/4-16", 0.75, 16, 17.5],
];
/** [name, major diameter mm, threads per inch, tap drill mm]. */
const G: [string, number, number, number][] = [
  ["G1/8", 9.728, 28, 8.8], ["G1/4", 13.157, 19, 11.8], ["G3/8", 16.662, 19, 15.25], ["G1/2", 20.955, 14, 19], ["G3/4", 26.441, 14, 24.5], ["G1", 33.249, 11, 30.75],
];
const NPT: [string, number, number, number][] = [
  ["1/8 NPT", 10.287, 27, 8.7], ["1/4 NPT", 13.716, 18, 11.1], ["3/8 NPT", 17.145, 18, 14.5], ["1/2 NPT", 21.336, 14, 18.25], ["3/4 NPT", 26.67, 14, 23.5], ["1 NPT", 33.401, 11.5, 29.5],
];

const fmtN = (v: number) => String(Math.round(v * 100) / 100);

export const THREAD_SIZES: ThreadSize[] = [
  ...COARSE.map(([d, p]): ThreadSize => ({ series: "M", name: `M${fmtN(d)}`, d, pitch: p, tap: Math.round((d - p) * 100) / 100 })),
  ...FINE.map(([d, p]): ThreadSize => ({ series: "MF", name: `M${fmtN(d)}×${fmtN(p)}`, d, pitch: p, tap: Math.round((d - p) * 100) / 100 })),
  ...UNC.map(([n, d, t, tap]): ThreadSize => ({ series: "UNC", name: `${n} UNC`, d: Math.round(d * IN * 1000) / 1000, pitch: tpi(t), tap })),
  ...UNF.map(([n, d, t, tap]): ThreadSize => ({ series: "UNF", name: `${n} UNF`, d: Math.round(d * IN * 1000) / 1000, pitch: tpi(t), tap })),
  ...G.map(([n, d, t, tap]): ThreadSize => ({ series: "G", name: n, d, pitch: tpi(t), tap })),
  ...NPT.map(([n, d, t, tap]): ThreadSize => ({ series: "NPT", name: n, d, pitch: tpi(t), tap })),
];

export const threadSize = (name: string | undefined): ThreadSize | undefined => THREAD_SIZES.find((s) => s.name === name);

/** The sizes a round face could take: a shank at about the major diameter, a hole at about the tap drill. */
export function sizesFor(faceDiameter: number, inside: boolean): ThreadSize[] {
  const of = (s: ThreadSize) => (inside ? s.tap : s.d);
  return THREAD_SIZES.filter((s) => Math.abs(of(s) - faceDiameter) <= Math.max(0.12 * faceDiameter, 0.2)).sort((a, b) => Math.abs(of(a) - faceDiameter) - Math.abs(of(b) - faceDiameter));
}

/** A dowel pin's hole: the pin's own diameter, reamed to H7 (a light press fit for the pin, m6). */
export const DOWEL_SIZES = [1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20];
