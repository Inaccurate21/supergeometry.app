// Curves made by a rule rather than by hand: a conic between two ends, and a curve from an equation x(t), y(t).
// Both come out as splines through their points, so every sketch tool (trim, offset, constraints, Extrude) takes them.

import type { SketchEntity, Vec2 } from "../doc/types";
import { endFrame } from "./constraints";

/**
 * A conic from `a` to `b`, leaving each towards `apex` (where the two end tangents meet). `rho` (0..1) says how full
 * it is: 0.5 a parabola, under it an ellipse's piece (flatter), over it a hyperbola's (sharper into the corner).
 * As a rational Bezier: weight w = rho / (1 - rho) on the apex.
 */
export function conicPoint(a: Vec2, apex: Vec2, b: Vec2, rho: number, t: number): Vec2 {
  const w = rho / (1 - rho);
  const [p, q, r] = [(1 - t) * (1 - t), 2 * w * t * (1 - t), t * t];
  const d = p + q + r;
  return [(p * a[0] + q * apex[0] + r * b[0]) / d, (p * a[1] + q * apex[1] + r * b[1]) / d];
}

/** How many points a conic is drawn through: enough that the spline through them stays on it (well under 0.1%). */
export const CONIC_POINTS = 17;

/**
 * The conic as a spline through its points, its two ends heading straight at the apex (lead points set, as Smooth
 * would). Null when the three points lie on one line or rho is out of range.
 */
export function conicSpline(id: string, a: Vec2, apex: Vec2, b: Vec2, rho: number): SketchEntity | null {
  if (!(rho > 0 && rho < 1)) return null;
  const cross = (apex[0] - a[0]) * (b[1] - a[1]) - (apex[1] - a[1]) * (b[0] - a[0]);
  const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (size < 1e-9 || Math.abs(cross) < 1e-9 * size * size) return null;
  // Spaced so the points are about even along the curve: t eased towards the middle for a sharp one.
  const pts: Vec2[] = [];
  for (let i = 0; i < CONIC_POINTS; i++) pts.push(conicPoint(a, apex, b, rho, i / (CONIC_POINTS - 1)));
  const lead = (end: Vec2, next: Vec2, to: Vec2): Vec2 => {
    const l = Math.hypot(to[0] - end[0], to[1] - end[1]) || 1;
    const s = Math.hypot(next[0] - end[0], next[1] - end[1]);
    return [end[0] - ((to[0] - end[0]) / l) * s, end[1] - ((to[1] - end[1]) / l) * s];
  };
  const n = pts.length;
  const e: Extract<SketchEntity, { kind: "spline" }> = { id, kind: "spline", points: pts, closed: false, mode: "fit", ends: [lead(a, pts[1], apex), lead(b, pts[n - 2], apex)] };
  // The lead points turned about their ends till each end heads exactly at the apex (the spline's own way out
  // leans a little towards its next point).
  for (const [k, end, p] of [[0, a, "k0"], [1, b, `k${n - 1}`]] as const) {
    const want = Math.atan2(apex[1] - end[1], apex[0] - end[0]);
    for (let it = 0; it < 30; it++) {
      const f = endFrame(e, p);
      const l = e.ends![k]!;
      if (!f) break;
      const err = Math.atan2(Math.sin(Math.atan2(f.t[1], f.t[0]) - want), Math.cos(Math.atan2(f.t[1], f.t[0]) - want));
      if (Math.abs(err) < 1e-10) break;
      const [dx, dy] = [l[0] - end[0], l[1] - end[1]];
      const [c, sn] = [Math.cos(-err), Math.sin(-err)];
      e.ends![k] = [end[0] + dx * c - dy * sn, end[1] + dx * sn + dy * c];
    }
  }
  return e;
}

// ------------------------------------------------------------- equations

/**
 * Reads a formula in t: numbers, + - * / ^, brackets, pi, e, and sin cos tan asin acos atan sinh cosh tanh sqrt abs
 * exp ln log (base 10) floor ceil round sign, min/max/pow/atan2 with two values. Angles in radians (t from 0 to
 * 2*pi goes round once). Returns a function of t, or throws with what is wrong.
 */
export function formula(text: string): (t: number) => number {
  const src = text.replace(/\s+/g, "").replace(/(\d),(\d)/g, "$1.$2").replace(/π/g, "pi").toLowerCase();
  let i = 0;
  type Node = (t: number) => number;
  const F1: Record<string, (x: number) => number> = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
    sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp, ln: Math.log, log: Math.log10, floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign,
  };
  const F2: Record<string, (x: number, y: number) => number> = { min: Math.min, max: Math.max, pow: Math.pow, atan2: Math.atan2 };
  const fail = (what: string): never => {
    throw new Error(`${what}, at character ${i + 1}: "${src.slice(Math.max(0, i - 6), i + 6)}"`);
  };
  const eat = (c: string) => (src[i] === c ? (i++, true) : false);
  const sum = (): Node => {
    let l = product();
    for (;;) {
      if (eat("+")) {
        const [x, r] = [l, product()];
        l = (t) => x(t) + r(t);
      } else if (eat("-")) {
        const [x, r] = [l, product()];
        l = (t) => x(t) - r(t);
      } else return l;
    }
  };
  const product = (): Node => {
    let l = unary();
    for (;;) {
      if (eat("*")) {
        const [x, r] = [l, unary()];
        l = (t) => x(t) * r(t);
      } else if (eat("/")) {
        const [x, r] = [l, unary()];
        l = (t) => x(t) / r(t);
      } else if (i < src.length && /[a-z(0-9.]/.test(src[i]) && !/[+\-*/^),]/.test(src[i])) {
        // Written side by side: 2t, 3sin(t), (t+1)(t-1).
        const [x, r] = [l, unary()];
        l = (t) => x(t) * r(t);
      } else return l;
    }
  };
  const unary = (): Node => {
    if (eat("-")) {
      const x = unary();
      return (t) => -x(t);
    }
    if (eat("+")) return unary();
    return power();
  };
  const power = (): Node => {
    const base = atom();
    if (eat("^")) {
      const ex = unary();
      return (t) => Math.pow(base(t), ex(t));
    }
    return base;
  };
  const atom = (): Node => {
    if (eat("(")) {
      const x = sum();
      if (!eat(")")) fail("A bracket is not closed");
      return x;
    }
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/.exec(src.slice(i));
    if (num) {
      i += num[0].length;
      const v = parseFloat(num[0]);
      return () => v;
    }
    const name = /^[a-z][a-z0-9]*/.exec(src.slice(i));
    if (!name) return fail(i >= src.length ? "Something is missing" : "Not understood");
    const w = name[0];
    i += w.length;
    if (w === "t") return (t) => t;
    if (w === "pi") return () => Math.PI;
    if (w === "e") return () => Math.E;
    if (F1[w] || F2[w]) {
      if (!eat("(")) fail(`${w} needs brackets`);
      const a = sum();
      if (F2[w]) {
        if (!eat(",")) fail(`${w} takes two values`);
        const b = sum();
        if (!eat(")")) fail("A bracket is not closed");
        const f = F2[w];
        return (t) => f(a(t), b(t));
      }
      if (!eat(")")) fail("A bracket is not closed");
      const f = F1[w];
      return (t) => f(a(t));
    }
    return fail(`Unknown name "${w}"`);
  };
  if (!src) throw new Error("Empty");
  const f = sum();
  if (i < src.length) fail("Not understood");
  return f;
}

/**
 * The curve x(t), y(t) for t from t0 to t1, as a spline through `count` points (closed when it comes back to where it
 * began). Throws when a formula can't be read or gives no number somewhere on the way.
 */
export function equationSpline(id: string, xs: string, ys: string, t0: number, t1: number, count: number): SketchEntity {
  const fx = formula(xs);
  const fy = formula(ys);
  const n = Math.max(3, Math.min(400, Math.round(count)));
  if (!(Number.isFinite(t0) && Number.isFinite(t1)) || t0 === t1) throw new Error("t from and t to must differ");
  const pts: Vec2[] = [];
  for (let k = 0; k < n; k++) {
    const t = t0 + ((t1 - t0) * k) / (n - 1);
    const p: Vec2 = [fx(t), fy(t)];
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) throw new Error(`No value at t = ${Math.round(t * 1e4) / 1e4}`);
    pts.push(p);
  }
  // Points on top of each other (a rose's centre, a pause): only one kept.
  const span = Math.max(...pts.map((p) => Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1])), 1e-9);
  const kept = pts.filter((p, k) => k === 0 || Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]) > span * 1e-9);
  const last = kept[kept.length - 1];
  const closed = kept.length > 3 && Math.hypot(last[0] - kept[0][0], last[1] - kept[0][1]) < span * 1e-6;
  if (closed) kept.pop();
  if (kept.length < 2) throw new Error("The curve doesn't move");
  return { id, kind: "spline", points: kept, closed, mode: "fit" };
}
