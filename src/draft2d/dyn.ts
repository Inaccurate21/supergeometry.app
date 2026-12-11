/**
 * 2D design's sizes typed by the pointer (as the 3D sketch's): while a point is wanted, two boxes follow the pointer -
 * from a point before it, the length and the angle; with none, X and Y. What is typed into one holds it, the pointer
 * gives the rest: a length typed, the direction still follows the pointer; an angle typed, only how far.
 */
import type { V2 } from "./types";

/**
 * Which two values the boxes hold: from a base point, length and angle (degrees); with none, X and Y; a rectangle's
 * width and height from its first corner (`wh`, along its own axes when turned); or one number.
 */
export type DynMode = "polar" | "xy" | "wh" | "num";

/** The way across and the way up for a rectangle turned by `turn` (radians). */
const axes = (turn: number): [V2, V2] => [
  [Math.cos(turn), Math.sin(turn)],
  [-Math.sin(turn), Math.cos(turn)],
];

/** The values typed and held (an angle in degrees). */
export interface DynLocks {
  a?: number;
  b?: number;
}

/**
 * A number as typed: a comma or a point for the decimals, and + - * / and brackets (100/2, 2*(10+5)). Null: not a number.
 */
export function dynNumber(text: string): number | null {
  const t = text.trim().replace(/,/g, ".");
  if (!t || !/^[0-9+\-*/(). ]+$/.test(t) || !/[0-9]/.test(t)) return null;
  // (Only digits, signs and brackets reach here: worked out as arithmetic.)
  try {
    const v = Function(`"use strict"; return (${t});`)() as unknown;
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/** The point the boxes make with the pointer at `cursor` (`base`: the point before it, for length and angle). */
/** (`k`: the sizes typed are k times the way from the base - 2 for a rectangle from its centre.) */
export function dynPoint(mode: DynMode, cursor: V2, locks: DynLocks, base?: V2 | null, turn = 0, k = 1): V2 {
  if (mode === "xy" || !base) return [locks.a ?? cursor[0], locks.b ?? cursor[1]];
  if (mode === "wh") {
    // A size typed: that wide (or high), on the side of the first corner the pointer is.
    const [u, v] = axes(turn);
    const d: V2 = [cursor[0] - base[0], cursor[1] - base[1]];
    const w0 = d[0] * u[0] + d[1] * u[1];
    const h0 = d[0] * v[0] + d[1] * v[1];
    const w = locks.a !== undefined ? ((w0 < 0 ? -1 : 1) * locks.a) / k : w0;
    const h = locks.b !== undefined ? ((h0 < 0 ? -1 : 1) * locks.b) / k : h0;
    return [base[0] + u[0] * w + v[0] * h, base[1] + u[1] * w + v[1] * h];
  }
  const d: V2 = [cursor[0] - base[0], cursor[1] - base[1]];
  const ang = locks.b !== undefined ? (locks.b * Math.PI) / 180 : Math.atan2(d[1], d[0]);
  const dir: V2 = [Math.cos(ang), Math.sin(ang)];
  // An angle held: how far the pointer is along it (behind the base too); a length held: that far.
  const len = locks.a ?? (locks.b !== undefined ? d[0] * dir[0] + d[1] * dir[1] : Math.hypot(d[0], d[1]));
  return [base[0] + dir[0] * len, base[1] + dir[1] * len];
}

/** The values the boxes show for the pointer at `cursor` (what isn't typed follows it). */
export function dynShown(mode: DynMode, cursor: V2, base?: V2 | null, turn = 0, k = 1): [number, number] {
  if (mode === "xy" || !base) return [cursor[0], cursor[1]];
  if (mode === "wh") {
    const [u, v] = axes(turn);
    const d: V2 = [cursor[0] - base[0], cursor[1] - base[1]];
    return [k * Math.abs(d[0] * u[0] + d[1] * u[1]), k * Math.abs(d[0] * v[0] + d[1] * v[1])];
  }
  const d: V2 = [cursor[0] - base[0], cursor[1] - base[1]];
  const deg = (Math.atan2(d[1], d[0]) * 180) / Math.PI;
  return [Math.hypot(d[0], d[1]), ((deg % 360) + 360) % 360];
}

/** A value for a box: at most 4 decimals, no trailing zeros. */
export const dynFormat = (v: number): string => {
  const r = Math.round(v * 1e4) / 1e4;
  return Object.is(r, -0) ? "0" : String(r);
};
