// Bolt & Nut: a screw of any thread size in the tables (metric coarse and fine, UNC, UNF), a head of the kind asked,
// a real (modelled) or plain thread, a nut with or without washers, and the fit: the play a printed pair needs and
// the holes the bolt goes through in the parts it holds together - close, normal or loose (ISO 273's three rows) or
// tapped. Only the sizes here; the shapes are made in the kernel (case "bolt").
//
// Head sizes: the tables of stdParts for metric sizes that have them (ISO 4017, ISO 4762, ISO 4032); otherwise, and
// for the other heads, the usual proportions of the nominal diameter d - a button head (ISO 7380) about 1.75 d across
// and 0.55 d high, a countersunk head (ISO 10642) about 2 d across at 90°, a flange 2.2 d - close enough to draw and
// to fit, not to order by.

import { HEX, SOCKET, WASHER } from "./stdParts";
import { THREAD_SIZES, type ThreadSize } from "../kernel/threads";

export type BoltSeries = "M" | "MF" | "UNC" | "UNF";
export type BoltHead = "hex" | "socket" | "button" | "countersunk" | "flange" | "grub" | "rod";
export type BoltNut = "none" | "hex" | "thin" | "lock" | "square";
export type BoltHole = "none" | "close" | "normal" | "loose" | "tapped";

export const BOLT_SERIES: { id: BoltSeries; label: string }[] = [
  { id: "M", label: "Metric coarse (M)" },
  { id: "MF", label: "Metric fine (M×pitch)" },
  { id: "UNC", label: "Unified coarse (UNC)" },
  { id: "UNF", label: "Unified fine (UNF)" },
];
export const BOLT_HEADS: { id: BoltHead; label: string }[] = [
  { id: "hex", label: "Hex head" },
  { id: "socket", label: "Socket head (Allen)" },
  { id: "button", label: "Button head" },
  { id: "countersunk", label: "Countersunk (flat)" },
  { id: "flange", label: "Hex flange" },
  { id: "grub", label: "Set screw (no head)" },
  { id: "rod", label: "Threaded rod" },
];
export const BOLT_NUTS: { id: BoltNut; label: string }[] = [
  { id: "none", label: "None" },
  { id: "hex", label: "Hex nut" },
  { id: "thin", label: "Thin (jam) nut" },
  { id: "lock", label: "Lock nut (with a collar)" },
  { id: "square", label: "Square nut" },
];
export const BOLT_HOLES: { id: BoltHole; label: string }[] = [
  { id: "none", label: "No holes" },
  { id: "close", label: "Close fit (fine)" },
  { id: "normal", label: "Normal fit (medium)" },
  { id: "loose", label: "Loose fit (coarse)" },
  { id: "tapped", label: "Tapped in the last part (no nut)" },
];

/** The sizes of a series, smallest first (M1.6 and up: smaller ones are no bolts to draw). */
export function boltSizes(series: BoltSeries): ThreadSize[] {
  return THREAD_SIZES.filter((s) => s.series === series && s.d >= 1.6 - 1e-9 && s.d <= 36 + 1e-9).sort((a, b) => a.d - b.d || a.pitch - b.pitch);
}

export const boltSize = (name: string): ThreadSize | undefined => THREAD_SIZES.find((s) => s.name === name && s.series !== "G" && s.series !== "NPT");

const r1 = (v: number) => Math.round(v * 10) / 10;
/** The metric size a diameter is (for the tables): "M8" for 8. */
const metric = (d: number) => `M${+d.toFixed(2)}`;

export interface HeadSizes {
  /** Across: the hex's across-flats (hex, flange), or the round head's diameter. */
  across: number;
  /** Height above the plane (countersunk: depth below it). */
  height: number;
  /** A flange's diameter and thickness (hex flange). */
  flange?: number;
  flangeT?: number;
  /** The hex key socket: across flats and depth (socket, button, countersunk, set screw). */
  key?: number;
  keyDepth?: number;
}

/** The head of a bolt of nominal diameter d. */
export function headSizes(head: BoltHead, d: number): HeadSizes | null {
  const m = metric(d);
  switch (head) {
    case "hex": {
      const t = HEX.find((x) => x.size === m);
      return t ? { across: t.s, height: t.k } : { across: r1(1.6 * d), height: r1(0.65 * d) };
    }
    case "flange": {
      const t = HEX.find((x) => x.size === m);
      return { across: t ? t.s : r1(1.6 * d), height: t ? t.k : r1(0.65 * d), flange: r1(2.2 * d), flangeT: r1(Math.max(0.6, 0.2 * d)) };
    }
    case "socket": {
      const t = SOCKET.find((x) => x.size === m);
      return t ? { across: t.dk, height: t.k, key: t.s, keyDepth: t.t } : { across: r1(1.6 * d), height: r1(d), key: r1(0.75 * d), keyDepth: r1(0.5 * d) };
    }
    case "button":
      return { across: r1(1.75 * d), height: r1(0.55 * d), key: r1(0.625 * d), keyDepth: r1(0.3 * d) };
    case "countersunk":
      return { across: r1(2 * d), height: (r1(2 * d) - d) / 2, key: r1(0.625 * d), keyDepth: r1(0.4 * d) };
    case "grub":
      return { across: d, height: 0, key: r1(0.5 * d), keyDepth: r1(0.5 * d) };
    case "rod":
      return null;
  }
}

export interface NutSizes {
  across: number;
  height: number;
  /** A lock nut's collar: how high above the hex, and across. */
  collar?: number;
  collarAcross?: number;
}

export function nutSizes(nut: BoltNut, d: number): NutSizes | null {
  if (nut === "none") return null;
  const t = HEX.find((x) => x.size === metric(d));
  const s = t ? t.s : r1(1.6 * d);
  const m = t ? t.m : r1(0.8 * d);
  switch (nut) {
    case "hex":
      return { across: s, height: m };
    case "thin":
      return { across: s, height: r1(Math.max(0.8, 0.5 * d)) };
    case "lock":
      return { across: s, height: m, collar: r1(0.35 * d), collarAcross: r1(0.95 * s) };
    case "square":
      return { across: s, height: m };
  }
}

/** A plain washer under the head or the nut: inside, outside, thickness. */
export function washerSizes(d: number): { inner: number; outer: number; t: number } {
  const t = WASHER.find((x) => x.size === metric(d));
  return t ? { inner: t.d1, outer: t.d2, t: t.h } : { inner: r1(1.07 * d + 0.1), outer: r1(2 * d + 1), t: r1(Math.max(0.5, 0.16 * d)) };
}

// ISO 273 through holes, fine / medium / coarse, for the metric sizes.
const ISO273: Record<string, [number, number, number]> = {
  "M1.6": [1.7, 1.8, 2], "M2": [2.2, 2.4, 2.6], "M2.5": [2.7, 2.9, 3.1], "M3": [3.2, 3.4, 3.6], "M3.5": [3.7, 3.9, 4.2], "M4": [4.3, 4.5, 4.8], "M5": [5.3, 5.5, 5.8],
  "M6": [6.4, 6.6, 7], "M7": [7.4, 7.6, 8], "M8": [8.4, 9, 10], "M10": [10.5, 11, 12], "M12": [13, 13.5, 14.5], "M14": [15, 15.5, 16.5], "M16": [17, 17.5, 18.5],
  "M18": [19, 20, 21], "M20": [21, 22, 24], "M22": [23, 24, 26], "M24": [25, 26, 28], "M27": [28, 30, 32], "M30": [31, 33, 35], "M33": [34, 36, 38], "M36": [37, 39, 42],
};

/** The through hole for a bolt of diameter d: a row of ISO 273 for a metric size, else in proportion. */
export function clearanceHole(d: number, fit: "close" | "normal" | "loose"): number {
  const k = fit === "close" ? 0 : fit === "normal" ? 1 : 2;
  const row = ISO273[metric(d)];
  if (row) return row[k];
  return r1(d * [1.06, 1.1, 1.2][k] + [0.1, 0.2, 0.4][k]);
}

/** What the parts' holes take round the head: one sunk flush (a counterbore round it), a countersunk one's cone. */
export function headRecess(head: BoltHead, d: number, sunk: boolean, play: number): { kind: "bore"; dia: number; depth: number } | { kind: "sink"; dia: number } | null {
  const h = headSizes(head, d);
  if (!h || head === "grub") return null;
  if (head === "countersunk") return { kind: "sink", dia: r1(h.across * 1.05 + play) };
  if (!sunk) return null;
  const across = head === "hex" || head === "flange" ? (h.flange ?? (2 / Math.sqrt(3)) * h.across) : h.across;
  return { kind: "bore", dia: r1(across + Math.max(0.6, 0.06 * across) + play), depth: r1(h.height + (h.flangeT ?? 0) + 0.2) };
}

// Heights along the plane's normal: + above the plane (the side it faces), - below, into the parts.
export interface BoltPlan {
  size: ThreadSize;
  head: HeadSizes | null;
  nut: NutSizes | null;
  washer: { inner: number; outer: number; t: number } | null;
  /** The head's underside (a washer under it, below that); a countersunk head's top; a set screw's or rod's top end. */
  headBase: number;
  /** The shank: from `shankTop` down to `bottom`; the thread from `bottom` up to `threadTop`. */
  shankTop: number;
  bottom: number;
  threadTop: number;
  /** The nut's top (its washer above it, the parts' underside above that). */
  nutTop: number;
  /** The bolt's diameter and the nut's hole, the print play shared between them. */
  boltD: number;
  nutD: number;
  /** The holes in the parts: through, down to the grip; then (tapped) the tapping drill on down to the bolt's end. */
  hole: number | null;
  tap: number | null;
  /** Round the head in the first part: a counterbore or a countersink (with holes). */
  recess: ReturnType<typeof headRecess>;
  /** What is wrong (it isn't made), or worth saying (it is). */
  fault: string | null;
  notes: string[];
}

export interface BoltSpec {
  size: string;
  head: BoltHead;
  length: number;
  threadLength: number;
  nut: BoltNut;
  washers: boolean;
  grip: number;
  hole: BoltHole;
  play: number;
  /** The head sunk flush in the part, in a counterbore (with holes). */
  sunk?: boolean;
}

/** Everything about it measured out, and checked. */
export function planBolt(f: BoltSpec): BoltPlan {
  const size = boltSize(f.size);
  const notes: string[] = [];
  const bad = (fault: string): BoltPlan => ({ size: size!, head: null, nut: null, washer: null, headBase: 0, shankTop: 0, bottom: 0, threadTop: 0, nutTop: 0, boltD: 0, nutD: 0, hole: null, tap: null, recess: null, fault, notes });
  if (!size) return bad(`There is no thread ${f.size}`);
  const d = size.d;
  if (!(f.length > 0)) return bad("The length must be more than 0");
  if (!(f.play >= 0) || f.play > d / 4) return bad(`The play must be from 0 to ${r1(d / 4)} mm`);
  const head = headSizes(f.head, d);
  const tapped = f.hole === "tapped";
  const nut = tapped ? null : nutSizes(f.nut, d);
  const washer = f.washers ? washerSizes(d) : null;
  const grip = f.grip > 0 ? f.grip : 0;
  if (tapped && !(grip > 0)) return bad("Tapped: say how thick the part it goes through is (the grip): below that, the hole is tapped");
  const headed = f.head !== "countersunk" && f.head !== "grub" && f.head !== "rod";
  const underHead = washer && headed ? washer.t : 0;
  const hole = f.hole === "none" ? null : clearanceHole(d, f.hole === "tapped" ? "normal" : f.hole) + f.play / 2;
  const sunkIn = hole ? headRecess(f.head, d, !!f.sunk, f.play / 2) : null;
  // (Sunk flush: the head's top on the plane, the bolt down by the head and the washer under it.)
  const headTall = (head?.height ?? 0) + (head?.flangeT ?? 0);
  const drop = sunkIn?.kind === "bore" ? headTall + underHead : 0;
  const recess = sunkIn?.kind === "bore" ? { ...sunkIn, depth: r1(drop + 0.2) } : sunkIn;
  const headBase = headed ? underHead - drop : 0;
  // (A countersunk screw is measured with its head, from the top; the others under the head.)
  if (f.head === "countersunk" && f.length <= headTall) return bad("A countersunk screw is measured with its head: make it longer than the head");
  const shankTop = f.head === "countersunk" ? -headTall : headBase;
  const bottom = headBase - f.length;
  const threadTop = f.threadLength > 0 ? Math.min(shankTop, bottom + f.threadLength) : shankTop;
  const nutTop = -grip - (washer && nut ? washer.t : 0);
  if (nut && grip > 0 && nutTop - nut.height < bottom - 1e-9) notes.push(`Too short for the nut: ${r1(headBase - (nutTop - nut.height))} mm at least`);
  if (nut && grip > 0 && nutTop > threadTop + 1e-9) notes.push("The nut sits past the thread: a longer thread, or a shorter grip");
  if (grip > 0 && -grip < bottom) notes.push("The bolt is shorter than the grip: it doesn't come through");
  return { size, head, nut, washer, headBase, shankTop, bottom, threadTop, nutTop, boltD: d - f.play / 2, nutD: d + f.play / 2, hole, tap: tapped ? Math.round((size.tap + f.play / 2) * 100) / 100 : null, recess, fault: null, notes };
}

/** "Hex head M8×30", "Set screw 1/4-20 UNC×10". */
export function boltName(f: Pick<BoltSpec, "head" | "size" | "length">): string {
  const h = BOLT_HEADS.find((x) => x.id === f.head)?.label ?? "Bolt";
  return `${h} ${f.size}×${+f.length.toFixed(2)}`;
}
