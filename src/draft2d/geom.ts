/**
 * The geometry of 2D design: every object as pieces (straight runs and arcs),
 * how far a point is from it, its snap points, where objects cross, and the
 * objects moved, turned, scaled, mirrored.
 */
import type { Block2D, DimStyle2D, Ent2D, V2 } from "./types";
import { degreesFractional, fmtDeg } from "../units";

export const TAU = Math.PI * 2;
export const add = (a: V2, b: V2): V2 => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: V2, b: V2): V2 => [a[0] - b[0], a[1] - b[1]];
export const mul = (a: V2, k: number): V2 => [a[0] * k, a[1] * k];
export const dot = (a: V2, b: V2): number => a[0] * b[0] + a[1] * b[1];
export const cross = (a: V2, b: V2): number => a[0] * b[1] - a[1] * b[0];
export const len = (a: V2): number => Math.hypot(a[0], a[1]);
export const dist = (a: V2, b: V2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const unit = (a: V2): V2 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l];
};
export const perp = (a: V2): V2 => [-a[1], a[0]];
export const lerp = (a: V2, b: V2, t: number): V2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export const polar = (c: V2, r: number, a: number): V2 => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
export const angleOf = (v: V2): number => Math.atan2(v[1], v[0]);
/** An angle put in 0 … 2π. */
export const norm = (a: number): number => ((a % TAU) + TAU) % TAU;
/** How far anticlockwise from a0 to a1 (0 … 2π). */
export const sweepOf = (a0: number, a1: number): number => {
  const s = norm(a1 - a0);
  return s < 1e-12 ? TAU : s;
};
/** Is angle a on the arc anticlockwise from a0 to a1? */
export const onArc = (a: number, a0: number, a1: number, eps = 1e-9): boolean => norm(a - a0) <= sweepOf(a0, a1) + eps || norm(a - a0) >= TAU - eps;
export const near = (a: V2, b: V2, eps = 1e-6): boolean => dist(a, b) <= eps;

/** A piece of an object: a straight run from a to b, or an arc anticlockwise from a0 to a1. */
export type Piece = { k: "l"; a: V2; b: V2 } | { k: "a"; c: V2; r: number; a0: number; a1: number };

export const pieceStart = (p: Piece): V2 => (p.k === "l" ? p.a : polar(p.c, p.r, p.a0));
export const pieceEnd = (p: Piece): V2 => (p.k === "l" ? p.b : polar(p.c, p.r, p.a1));
export const pieceLen = (p: Piece): number => (p.k === "l" ? dist(p.a, p.b) : p.r * sweepOf(p.a0, p.a1));
/** The point s along a piece (0 … its length). */
export const pieceAt = (p: Piece, s: number): V2 => {
  if (p.k === "l") {
    const L = dist(p.a, p.b) || 1;
    return lerp(p.a, p.b, s / L);
  }
  return polar(p.c, p.r, p.a0 + s / p.r);
};
/** How far along a piece the point nearest q is, and that point. */
export const pieceNearest = (p: Piece, q: V2): { s: number; p: V2 } => {
  if (p.k === "l") {
    const d = sub(p.b, p.a);
    const L2 = dot(d, d) || 1e-18;
    const t = Math.max(0, Math.min(1, dot(sub(q, p.a), d) / L2));
    return { s: t * Math.sqrt(L2), p: lerp(p.a, p.b, t) };
  }
  const sw = sweepOf(p.a0, p.a1);
  const a = norm(angleOf(sub(q, p.c)) - p.a0);
  if (a <= sw) return { s: a * p.r, p: polar(p.c, p.r, p.a0 + a) };
  // Past its ends: the nearer end.
  const e0 = polar(p.c, p.r, p.a0);
  const e1 = polar(p.c, p.r, p.a1);
  return dist(q, e0) <= dist(q, e1) ? { s: 0, p: e0 } : { s: sw * p.r, p: e1 };
};
/** The way a piece goes at s (a unit vector). */
export const pieceDir = (p: Piece, s: number): V2 => (p.k === "l" ? unit(sub(p.b, p.a)) : perp(unit(sub(pieceAt(p, s), p.c))));

/** The arc of a polyline's run from a to b with bulge g (≠ 0): centre, radius, angles (anticlockwise). */
export function bulgeArc(a: V2, b: V2, g: number): Piece {
  const th = 4 * Math.atan(g);
  const d = dist(a, b);
  const r = d / (2 * Math.sin(Math.abs(th) / 2));
  const m = lerp(a, b, 0.5);
  const h = Math.sqrt(Math.max(0, r * r - (d * d) / 4));
  const n = perp(unit(sub(b, a)));
  // The centre on the left of a→b for an anticlockwise arc of less than half a turn.
  const side = (g > 0 ? 1 : -1) * (Math.abs(th) < Math.PI ? 1 : -1);
  const c = add(m, mul(n, side * h));
  const aa = angleOf(sub(a, c));
  const ab = angleOf(sub(b, c));
  return g > 0 ? { k: "a", c, r, a0: aa, a1: ab } : { k: "a", c, r, a0: ab, a1: aa };
}
/** The bulge of an arc piece taken from `from` to the other end. */
export function arcBulge(p: Piece & { k: "a" }, reversed: boolean): number {
  const g = Math.tan(sweepOf(p.a0, p.a1) / 4);
  return reversed ? -g : g;
}

/** An affine map: x' = m0 x + m2 y + m4, y' = m1 x + m3 y + m5. */
export type M2 = [number, number, number, number, number, number];
export const apply = (m: M2, p: V2): V2 => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
export const compose = (a: M2, b: M2): M2 => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
export const moveBy = (d: V2): M2 => [1, 0, 0, 1, d[0], d[1]];
export const rotateAbout = (c: V2, a: number): M2 => {
  const [co, si] = [Math.cos(a), Math.sin(a)];
  return [co, si, -si, co, c[0] - co * c[0] + si * c[1], c[1] - si * c[0] - co * c[1]];
};
export const scaleAbout = (c: V2, k: number, ky = k): M2 => [k, 0, 0, ky, c[0] * (1 - k), c[1] * (1 - ky)];
/** Mirrored in the line through a and b. */
export const mirrorIn = (a: V2, b: V2): M2 => {
  const u = unit(sub(b, a));
  const [xx, xy, yy] = [u[0] * u[0] - u[1] * u[1], 2 * u[0] * u[1], u[1] * u[1] - u[0] * u[0]];
  return [xx, xy, xy, yy, a[0] - xx * a[0] - xy * a[1], a[1] - xy * a[0] - yy * a[1]];
};
const detOf = (m: M2) => m[0] * m[3] - m[1] * m[2];
const scaleOf = (m: M2) => Math.sqrt(Math.abs(detOf(m)));
const turnOf = (m: M2) => Math.atan2(m[1], m[0]);

/** A map for an inserted block: its base to p, scaled, turned. */
export const insertMap = (b: Block2D, e: { p: V2; sx: number; sy: number; rot: number }): M2 => compose(compose(moveBy(e.p), compose(rotateAbout([0, 0], e.rot), scaleAbout([0, 0], e.sx, e.sy))), moveBy([-b.base[0], -b.base[1]]));

/** A piece mapped (an arc stays an arc under turns, moves, even scales, mirrors). */
export function mapPiece(m: M2, p: Piece): Piece {
  if (p.k === "l") return { k: "l", a: apply(m, p.a), b: apply(m, p.b) };
  const c = apply(m, p.c);
  const r = p.r * scaleOf(m);
  const s0 = sub(apply(m, polar(p.c, p.r, p.a0)), c);
  const s1 = sub(apply(m, polar(p.c, p.r, p.a1)), c);
  // A mirror turns it the other way round.
  return detOf(m) < 0 ? { k: "a", c, r, a0: angleOf(s1), a1: angleOf(s0) } : { k: "a", c, r, a0: angleOf(s0), a1: angleOf(s1) };
}

/** Points on an ellipse (parametric angle t). */
export const ellipseAt = (e: { c: V2; rx: number; ry: number; rot: number }, t: number): V2 => {
  const [x, y] = [e.rx * Math.cos(t), e.ry * Math.sin(t)];
  const [co, si] = [Math.cos(e.rot), Math.sin(e.rot)];
  return [e.c[0] + x * co - y * si, e.c[1] + x * si + y * co];
};

/** A smooth curve through points (Catmull-Rom, as cubic Béziers): each run's two control points. */
export function splineBeziers(pts: V2[], closed = false): [V2, V2, V2, V2][] {
  const n = pts.length;
  if (n < 2) return [];
  const at = (i: number): V2 => (closed ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  const out: [V2, V2, V2, V2][] = [];
  const runs = closed ? n : n - 1;
  for (let i = 0; i < runs; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push([p1, add(p1, mul(sub(p2, p0), 1 / 6)), sub(p2, mul(sub(p3, p1), 1 / 6)), p2]);
  }
  return out;
}
const bez = (b: [V2, V2, V2, V2], t: number): V2 => {
  const u = 1 - t;
  return [u * u * u * b[0][0] + 3 * u * u * t * b[1][0] + 3 * u * t * t * b[2][0] + t * t * t * b[3][0], u * u * u * b[0][1] + 3 * u * u * t * b[1][1] + 3 * u * t * t * b[2][1] + t * t * t * b[3][1]];
};
/** A spline as a run of points (16 a span). */
export const splinePoints = (pts: V2[], closed = false, per = 16): V2[] => {
  const bs = splineBeziers(pts, closed);
  if (!bs.length) return pts.slice();
  const out: V2[] = [bs[0][0]];
  for (const b of bs) for (let k = 1; k <= per; k++) out.push(bez(b, k / per));
  return out;
};

/** Rough text width (a drafting font is about 0.7 of its height a letter, with gaps). */
export const textWidth = (s: string, h: number): number => Math.max(...s.split("\n").map((l) => l.length), 1) * h * 0.72;

/** A text's lines: its own, and those of a paragraph wrapped at its width. */
export function textLines(e: { text: string; h: number; width?: number }): string[] {
  const out: string[] = [];
  for (const para of e.text.split("\n")) {
    if (!e.width) {
      out.push(para);
      continue;
    }
    let line = "";
    for (const w of para.split(/\s+/)) {
      const next = line ? `${line} ${w}` : w;
      if (line && textWidth(next, e.h) > e.width) {
        out.push(line);
        line = w;
      } else line = next;
    }
    out.push(line);
  }
  return out;
}

/** A text's corners (its box, turned): bottom left, bottom right, top right, top left. */
export function textBox(e: { p: V2; text: string; h: number; rot?: number; align?: "left" | "center" | "right"; width?: number; wide?: number; lean?: number }): V2[] {
  const lines = textLines(e);
  const w = e.width ?? Math.max(...lines.map((l) => textWidth(l, e.h)), e.h * 0.5);
  const H = e.h * (1 + (lines.length - 1) * 1.6);
  const x0 = e.align === "center" ? -w / 2 : e.align === "right" ? -w : 0;
  // (One line: its base on p; a paragraph: its top left at p.)
  const y0 = lines.length > 1 || e.width ? -H + e.h : 0;
  const m = compose(moveBy(e.p), rotateAbout([0, 0], e.rot ?? 0));
  const [wide, lean] = [e.wide ?? 1, Math.tan(e.lean ?? 0)];
  return [[x0, y0 - e.h * 0.25], [x0 + w, y0 - e.h * 0.25], [x0 + w, y0 + H], [x0, y0 + H]].map(([x, y]) => apply(m, [x * wide + y * lean, y]));
}

/** A dimension drawn: its lines, arrowheads (tip and the way they point), and its text. */
export interface DimDrawn {
  lines: [V2, V2][];
  arcs: (Piece & { k: "a" })[];
  arrows: { p: V2; d: V2 }[];
  text: { p: V2; rot: number; s: string; h: number };
  value: number;
}

export const fmtNum = (v: number, precision: number, comma = false): string => {
  let s = v.toFixed(Math.max(0, precision));
  if (s.includes(".")) s = s.replace(/\.?0+$/, "");
  if (s === "-0") s = "0";
  return comma ? s.replace(".", ",") : s;
};

/** Where a dimension's lines go and what it says, at its style. */
/**
 * Which way a linear dimension measures - across ("h") or up ("v") - by where its line is put: over or under the
 * two points (anywhere between them) it measures across; beside them, up. Off a corner of their box: the way the
 * pointer is further out; inside the box: by the way from their middle. (It went by the way from the middle alone:
 * a line 80 long with its dimension put 15 under it and 20 off its middle was measured up - "0".)
 */
export function linearDir(a: V2, b: V2, at: V2): "h" | "v" {
  const outX = Math.max(0, Math.min(a[0], b[0]) - at[0], at[0] - Math.max(a[0], b[0]));
  const outY = Math.max(0, Math.min(a[1], b[1]) - at[1], at[1] - Math.max(a[1], b[1]));
  if (Math.abs(outX - outY) > 1e-12) return outY > outX ? "h" : "v";
  return Math.abs(at[1] - (a[1] + b[1]) / 2) > Math.abs(at[0] - (a[0] + b[0]) / 2) ? "h" : "v";
}

export function dimDrawn(e: Ent2D & { t: "dim" }, st: DimStyle2D): DimDrawn {
  const k = st.scale || 1;
  const h = (e.h ?? st.text) * k;
  const gap = st.gap * k;
  const ext = st.ext * k;
  const lines: [V2, V2][] = [];
  const arcs: (Piece & { k: "a" })[] = [];
  const arrows: { p: V2; d: V2 }[] = [];
  const say = (v: number, pre = "") => (e.text !== undefined && e.text !== "" ? e.text.replace("<>", pre + fmtNum(v, st.precision, st.comma)) : pre + fmtNum(v, st.precision, st.comma) + st.suffix);
  /** An angle: in degrees and minutes where the settings ask for them (27° 15′), else to the style's precision. */
  const sayDeg = (v: number) => {
    if (!degreesFractional()) return say(v) + "°";
    const t = fmtDeg(v);
    return e.text !== undefined && e.text !== "" ? e.text.replace("<>", t) : t;
  };
  const readable = (a: number) => {
    let r = norm(a);
    if (r > Math.PI / 2 + 1e-6 && r <= (3 * Math.PI) / 2 + 1e-6) r -= Math.PI;
    return r;
  };
  if (e.kind === "linear" || e.kind === "aligned") {
    let u: V2;
    if (e.kind === "aligned") u = unit(sub(e.b, e.a));
    else {
      const dir = e.dir ?? linearDir(e.a, e.b, e.at);
      u = dir === "h" ? [1, 0] : [0, 1];
    }
    const n = perp(u);
    const off = dot(sub(e.at, e.a), n);
    const A2 = add(e.a, mul(n, off));
    const B2 = add(e.a, add(mul(n, off), mul(u, dot(sub(e.b, e.a), u))));
    const value = Math.abs(dot(sub(e.b, e.a), u));
    for (const [P, Q] of [
      [e.a, A2],
      [e.b, B2],
    ] as [V2, V2][]) {
      const d = sub(Q, P);
      const L = len(d);
      if (L > gap) {
        const w = unit(d);
        lines.push([add(P, mul(w, gap)), add(Q, mul(w, ext))]);
      }
    }
    lines.push([A2, B2]);
    const w = unit(sub(B2, A2));
    arrows.push({ p: A2, d: mul(w, -1) }, { p: B2, d: w });
    const along = dot(sub(e.at, A2), w);
    const L = dist(A2, B2);
    const mid = add(A2, mul(w, Math.max(-L, Math.min(2 * L, along))));
    const rot = readable(angleOf(w));
    const lift = polar([0, 0], h * 0.5, rot + Math.PI / 2);
    // (Past an end: the line runs on under the text.)
    if (along < 0 || along > L) lines.push([along < 0 ? A2 : B2, mid]);
    return { lines, arcs, arrows, text: { p: add(mid, lift), rot, s: say(value), h }, value };
  }
  if (e.kind === "angular" && e.c) {
    const r = dist(e.at, e.c);
    let a0 = angleOf(sub(e.a, e.c));
    let a1 = angleOf(sub(e.b, e.c));
    const am = angleOf(sub(e.at, e.c));
    // The arc the way round that passes `at`.
    if (!onArc(am, a0, a1)) [a0, a1] = [a1, a0];
    const sw = sweepOf(a0, a1);
    arcs.push({ k: "a", c: e.c, r, a0, a1 });
    for (const [a, P] of [
      [a0, e.a],
      [a1, e.b],
    ] as [number, V2][]) {
      const L = dist(P, e.c);
      if (r > L + gap) lines.push([polar(e.c, L + gap, a), polar(e.c, r + ext, a)]);
    }
    arrows.push({ p: polar(e.c, r, a0), d: perp(polar([0, 0], 1, a0 + Math.PI)) }, { p: polar(e.c, r, a1), d: perp(polar([0, 0], 1, a1)) });
    const mid = a0 + sw / 2;
    return { lines, arcs, arrows, text: { p: polar(e.c, r + h * 0.6, mid), rot: readable(mid - Math.PI / 2), s: sayDeg((sw * 180) / Math.PI), h }, value: (sw * 180) / Math.PI };
  }
  if ((e.kind === "radius" || e.kind === "diameter") && e.c) {
    const r = dist(e.a, e.c);
    const u = unit(sub(e.at, e.c));
    const tip = add(e.c, mul(u, r));
    const out = dist(e.at, e.c) > r ? e.at : tip;
    const start = e.kind === "diameter" ? sub(e.c, mul(u, r)) : e.c;
    lines.push([start, out]);
    arrows.push({ p: tip, d: u });
    if (e.kind === "diameter") arrows.push({ p: start, d: mul(u, -1) });
    const value = e.kind === "diameter" ? 2 * r : r;
    const s = say(value, e.kind === "diameter" ? "Ø" : "R");
    const right = u[0] >= 0;
    const w = textWidth(s, h);
    const land = add(out, [right ? w + h * 0.3 : -w - h * 0.3, 0]);
    lines.push([out, land]);
    return { lines, arcs, arrows, text: { p: [(out[0] + land[0]) / 2 - w / 2, out[1] + h * 0.3], rot: 0, s, h }, value };
  }
  if (e.kind === "ordinate") {
    // The distance of b from the origin a, across (h) or up (v), at the end of a line from b to at.
    const h0 = e.dir !== "v";
    const value = h0 ? e.b[0] - e.a[0] : e.b[1] - e.a[1];
    lines.push([e.b, e.at]);
    return { lines, arcs, arrows, text: { p: add(e.at, h0 ? [h * 0.3, h * 0.2] : [h * 0.3, -h * 0.4]), rot: h0 ? Math.PI / 2 : 0, s: say(Math.abs(value)), h }, value };
  }
  if (e.kind === "arclen" && e.c) {
    const r0 = dist(e.a, e.c);
    const r = dist(e.at, e.c);
    const a0 = angleOf(sub(e.a, e.c));
    const a1 = angleOf(sub(e.b, e.c));
    const sw = sweepOf(a0, a1);
    arcs.push({ k: "a", c: e.c, r, a0, a1 });
    lines.push([polar(e.c, r0 + gap, a0), polar(e.c, r + ext, a0)], [polar(e.c, r0 + gap, a1), polar(e.c, r + ext, a1)]);
    arrows.push({ p: polar(e.c, r, a0), d: perp(polar([0, 0], 1, a0 + Math.PI)) }, { p: polar(e.c, r, a1), d: perp(polar([0, 0], 1, a1)) });
    const mid = a0 + sw / 2;
    return { lines, arcs, arrows, text: { p: polar(e.c, r + h * 0.6, mid), rot: readable(mid - Math.PI / 2), s: "⌒" + say(r0 * sw), h }, value: r0 * sw };
  }
  return { lines, arcs, arrows, text: { p: e.at, rot: 0, s: "", h }, value: 0 };
}

/** The outline of a revision cloud: arcs bulging out between points about `arc` apart. */
export function cloudPieces(pts: V2[], arc: number, inv = false): Piece[] {
  const out: Piece[] = [];
  const n = pts.length;
  if (n < 2) return out;
  // Anticlockwise outline: the arcs bulge out (to the right of each run).
  let area = 0;
  for (let i = 0; i < n; i++) area += cross(pts[i], pts[(i + 1) % n]);
  const g = (area > 0 ? -0.4 : 0.4) * (inv ? -1 : 1);
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const L = dist(a, b);
    const k = Math.max(1, Math.round(L / Math.max(arc, 1e-3)));
    for (let j = 0; j < k; j++) out.push(bulgeArc(lerp(a, b, j / k), lerp(a, b, (j + 1) / k), g));
  }
  return out;
}

/** The pieces of a polyline, in order from its first point. */
export function plinePieces(e: { pts: V2[]; bulge?: number[]; closed?: boolean }): Piece[] {
  const out: Piece[] = [];
  const n = e.pts.length;
  const runs = e.closed ? n : n - 1;
  for (let i = 0; i < runs; i++) {
    const a = e.pts[i];
    const b = e.pts[(i + 1) % n];
    const g = e.bulge?.[i] ?? 0;
    if (near(a, b, 1e-12)) continue;
    out.push(Math.abs(g) > 1e-9 ? bulgeArc(a, b, g) : { k: "l", a, b });
  }
  return out;
}

/** Does this piece run backwards (an arc piece of a polyline going clockwise)? Its start as the polyline goes. */
export function plineRunStarts(e: { pts: V2[]; bulge?: number[]; closed?: boolean }): { piece: Piece; from: V2; to: V2; rev: boolean }[] {
  const out: { piece: Piece; from: V2; to: V2; rev: boolean }[] = [];
  const n = e.pts.length;
  const runs = e.closed ? n : n - 1;
  for (let i = 0; i < runs; i++) {
    const a = e.pts[i];
    const b = e.pts[(i + 1) % n];
    const g = e.bulge?.[i] ?? 0;
    if (near(a, b, 1e-12)) continue;
    out.push({ piece: Math.abs(g) > 1e-9 ? bulgeArc(a, b, g) : { k: "l", a, b }, from: a, to: b, rev: g < 0 });
  }
  return out;
}

const HUGE = 1e6;

/**
 * An object as pieces, in drawing units. Curves that are neither straight nor
 * round (ellipses, splines) come as short straight runs; text as its box.
 */
export function piecesOf(e: Ent2D, blocks: Record<string, Block2D> = {}, st?: DimStyle2D, depth = 0): Piece[] {
  switch (e.t) {
    case "line":
      return [{ k: "l", a: e.a, b: e.b }];
    case "pline":
      return plinePieces(e);
    case "circle":
      return [{ k: "a", c: e.c, r: e.r, a0: 0, a1: TAU }];
    case "arc":
      return [{ k: "a", c: e.c, r: e.r, a0: e.a0, a1: e.a1 }];
    case "ellipse": {
      const t0 = e.a0 ?? 0;
      const sw = e.a0 !== undefined && e.a1 !== undefined ? sweepOf(e.a0, e.a1) : TAU;
      const n = Math.max(8, Math.ceil((sw / TAU) * 72));
      const pts = Array.from({ length: n + 1 }, (_, i) => ellipseAt(e, t0 + (sw * i) / n));
      return pts.slice(1).map((b, i) => ({ k: "l", a: pts[i], b }));
    }
    case "spline": {
      const pts = splinePoints(e.pts, e.closed);
      return pts.slice(1).map((b, i) => ({ k: "l", a: pts[i], b }));
    }
    case "point":
      return [{ k: "l", a: e.p, b: e.p }];
    case "xline": {
      const d = unit(e.d);
      return [{ k: "l", a: e.ray ? e.p : sub(e.p, mul(d, HUGE)), b: add(e.p, mul(d, HUGE)) }];
    }
    case "text": {
      const b = textBox(e);
      return b.map((a, i) => ({ k: "l", a, b: b[(i + 1) % 4] }));
    }
    case "dim": {
      if (!st) return [{ k: "l", a: e.a, b: e.b }];
      const d = dimDrawn(e, st);
      const tb = textBox({ p: d.text.p, text: d.text.s, h: d.text.h, rot: d.text.rot, align: "center" });
      return [...d.lines.map(([a, b]): Piece => ({ k: "l", a, b })), ...d.arcs, ...tb.map((a, i): Piece => ({ k: "l", a, b: tb[(i + 1) % 4] }))];
    }
    case "leader": {
      const out: Piece[] = e.pts.slice(1).map((b, i) => ({ k: "l", a: e.pts[i], b }));
      const J = e.pts[Math.max(0, e.pts.length - 2)];
      for (const arm of e.more ?? []) [...arm, J].slice(1).forEach((b, i) => out.push({ k: "l", a: arm[i] ?? J, b }));
      const E = e.pts[e.pts.length - 1];
      const h = e.h ?? 2.5;
      const right = e.pts.length < 2 || E[0] >= e.pts[e.pts.length - 2][0];
      const tb = textBox({ p: add(E, [right ? h * 0.5 : -h * 0.5, -h * 0.35]), text: e.text, h, align: right ? "left" : "right" });
      return [...out, ...tb.map((a, i): Piece => ({ k: "l", a, b: tb[(i + 1) % 4] }))];
    }
    case "hatch":
      return e.loops.flatMap((l) => l.map((a, i): Piece => ({ k: "l", a, b: l[(i + 1) % l.length] })));
    case "insert": {
      const b = blocks[e.block];
      if (!b || depth > 8) return [{ k: "l", a: e.p, b: e.p }];
      const m = insertMap(b, e);
      return b.ents.flatMap((x) => piecesOf(x, blocks, st, depth + 1).map((p) => mapPiece(m, p)));
    }
    case "table": {
      const W = e.colW.reduce((s, w) => s + w, 0);
      const H = e.cells.length * e.rowH;
      const out: Piece[] = [];
      for (let r = 0; r <= e.cells.length; r++) out.push({ k: "l", a: [e.p[0], e.p[1] - r * e.rowH], b: [e.p[0] + W, e.p[1] - r * e.rowH] });
      let x = e.p[0];
      for (let c = 0; c <= e.colW.length; c++) {
        out.push({ k: "l", a: [x, e.p[1]], b: [x, e.p[1] - H] });
        x += e.colW[c] ?? 0;
      }
      return out;
    }
    case "cloud":
      return cloudPieces(e.pts, e.arc, e.inv);
    case "image":
      return [
        { k: "l", a: e.p, b: [e.p[0] + e.w, e.p[1]] },
        { k: "l", a: [e.p[0] + e.w, e.p[1]], b: [e.p[0] + e.w, e.p[1] + e.hgt] },
        { k: "l", a: [e.p[0] + e.w, e.p[1] + e.hgt], b: [e.p[0], e.p[1] + e.hgt] },
        { k: "l", a: [e.p[0], e.p[1] + e.hgt], b: e.p },
      ];
  }
}

/** The box round an object (endless lines: round their point only). */
export function boxOf(e: Ent2D, blocks: Record<string, Block2D> = {}, st?: DimStyle2D): [V2, V2] | null {
  if (e.t === "xline") return [e.p, e.p];
  const ps = piecesOf(e, blocks, st);
  if (!ps.length) return null;
  let lo: V2 = [Infinity, Infinity];
  let hi: V2 = [-Infinity, -Infinity];
  const put = (p: V2) => {
    lo = [Math.min(lo[0], p[0]), Math.min(lo[1], p[1])];
    hi = [Math.max(hi[0], p[0]), Math.max(hi[1], p[1])];
  };
  for (const p of ps) {
    if (p.k === "l") (put(p.a), put(p.b));
    else {
      put(pieceStart(p));
      put(pieceEnd(p));
      for (let q = 0; q < 4; q++) if (onArc((q * Math.PI) / 2, p.a0, p.a1)) put(polar(p.c, p.r, (q * Math.PI) / 2));
    }
  }
  return Number.isFinite(lo[0]) ? [lo, hi] : null;
}

/** How far a point is from an object (inside a text's box, a table, a picture, a hatch: 0). */
export function distTo(e: Ent2D, q: V2, blocks: Record<string, Block2D> = {}, st?: DimStyle2D): number {
  // A hatch of any pattern is where it is drawn - inside its outline, outside its islands. (Only a solid one was:
  // a hatch of lines could be taken by its outline alone, which is the outline of the shape it fills - that shape
  // was picked instead, and the hatch could not be picked at all to change it.)
  if (e.t === "hatch") {
    if (e.loops.filter((l) => inPoly(q, l)).length % 2 === 1) return 0;
  } else if (e.t === "text" || e.t === "table" || e.t === "image") {
    const poly = e.t === "text" ? textBox(e) : (() => {
      const b = boxOf(e, blocks, st)!;
      return [b[0], [b[1][0], b[0][1]], b[1], [b[0][0], b[1][1]]] as V2[];
    })();
    if (poly && inPoly(q, poly)) return 0;
  }
  let best = Infinity;
  for (const p of piecesOf(e, blocks, st)) best = Math.min(best, dist(q, pieceNearest(p, q).p));
  return best;
}

/** Is q inside the polygon (even-odd)? */
export function inPoly(q: V2, poly: V2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i], poly[j]];
    if (a[1] > q[1] !== b[1] > q[1] && q[0] < ((b[0] - a[0]) * (q[1] - a[1])) / (b[1] - a[1] + 1e-300) + a[0]) inside = !inside;
  }
  return inside;
}
export const polyArea = (poly: V2[]): number => {
  let s = 0;
  for (let i = 0; i < poly.length; i++) s += cross(poly[i], poly[(i + 1) % poly.length]);
  return s / 2;
};

/** Where two pieces cross. */
export function crossings(p: Piece, q: Piece, extend = false): V2[] {
  if (p.k === "l" && q.k === "l") {
    const d1 = sub(p.b, p.a);
    const d2 = sub(q.b, q.a);
    const den = cross(d1, d2);
    if (Math.abs(den) < 1e-12) return [];
    const w = sub(q.a, p.a);
    const t = cross(w, d2) / den;
    const u = cross(w, d1) / den;
    const e = 1e-9;
    if (!extend && (t < -e || t > 1 + e || u < -e || u > 1 + e)) return [];
    return [add(p.a, mul(d1, t))];
  }
  if (p.k === "a" && q.k === "l") return crossings(q, p, extend);
  if (p.k === "l" && q.k === "a") {
    const d = sub(p.b, p.a);
    const f = sub(p.a, q.c);
    const A = dot(d, d);
    const B = 2 * dot(f, d);
    const C = dot(f, f) - q.r * q.r;
    const disc = B * B - 4 * A * C;
    if (disc < -1e-9 || A < 1e-18) return [];
    const s = Math.sqrt(Math.max(0, disc));
    const ts = disc < 1e-12 ? [-B / (2 * A)] : [(-B - s) / (2 * A), (B * -1 + s) / (2 * A)];
    return ts.filter((t) => extend || (t >= -1e-9 && t <= 1 + 1e-9)).map((t) => add(p.a, mul(d, t))).filter((x) => extend || onArc(angleOf(sub(x, q.c)), q.a0, q.a1));
  }
  if (p.k === "a" && q.k === "a") {
    const d = dist(p.c, q.c);
    if (d < 1e-12 || d > p.r + q.r + 1e-9 || d < Math.abs(p.r - q.r) - 1e-9) return [];
    const a = (p.r * p.r - q.r * q.r + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, p.r * p.r - a * a));
    const u = unit(sub(q.c, p.c));
    const m = add(p.c, mul(u, a));
    const pts = h < 1e-9 ? [m] : [add(m, mul(perp(u), h)), sub(m, mul(perp(u), h))];
    return pts.filter((x) => extend || (onArc(angleOf(sub(x, p.c)), p.a0, p.a1) && onArc(angleOf(sub(x, q.c)), q.a0, q.a1)));
  }
  return [];
}

/** Where two objects cross. */
export function entCrossings(a: Ent2D, b: Ent2D, blocks: Record<string, Block2D> = {}): V2[] {
  const out: V2[] = [];
  const pa = piecesOf(a, blocks);
  const pb = piecesOf(b, blocks);
  for (const p of pa) for (const q of pb) for (const x of crossings(p, q)) if (!out.some((y) => near(x, y, 1e-7))) out.push(x);
  return out;
}

export type SnapKind = "end" | "mid" | "cen" | "quad" | "int" | "perp" | "tan" | "near" | "node" | "ins" | "ext" | "gcen";
export interface Snap {
  p: V2;
  kind: SnapKind;
}

/** An object's own snap points: ends, middles, centres, quadrants, nodes, insertion points. */
export function snapsOf(e: Ent2D, blocks: Record<string, Block2D> = {}): Snap[] {
  const out: Snap[] = [];
  const P = (p: V2, kind: SnapKind) => out.push({ p, kind });
  switch (e.t) {
    case "line":
      P(e.a, "end"), P(e.b, "end"), P(lerp(e.a, e.b, 0.5), "mid");
      break;
    case "pline": {
      e.pts.forEach((p) => P(p, "end"));
      for (const p of plinePieces(e)) P(p.k === "l" ? lerp(p.a, p.b, 0.5) : polar(p.c, p.r, p.a0 + sweepOf(p.a0, p.a1) / 2), "mid");
      if (e.closed && e.pts.length >= 3) {
        // The middle of a closed outline (its centroid).
        let A = 0;
        let cx = 0;
        let cy = 0;
        for (let i = 0; i < e.pts.length; i++) {
          const [a, b] = [e.pts[i], e.pts[(i + 1) % e.pts.length]];
          const k = cross(a, b);
          A += k;
          cx += (a[0] + b[0]) * k;
          cy += (a[1] + b[1]) * k;
        }
        if (Math.abs(A) > 1e-12) P([cx / (3 * A), cy / (3 * A)], "gcen");
      }
      break;
    }
    case "circle":
      P(e.c, "cen");
      for (let q = 0; q < 4; q++) P(polar(e.c, e.r, (q * Math.PI) / 2), "quad");
      break;
    case "arc":
      P(e.c, "cen"), P(polar(e.c, e.r, e.a0), "end"), P(polar(e.c, e.r, e.a1), "end"), P(polar(e.c, e.r, e.a0 + sweepOf(e.a0, e.a1) / 2), "mid");
      for (let q = 0; q < 4; q++) if (onArc((q * Math.PI) / 2, e.a0, e.a1)) P(polar(e.c, e.r, (q * Math.PI) / 2), "quad");
      break;
    case "ellipse":
      P(e.c, "cen");
      if (e.a0 === undefined) for (let q = 0; q < 4; q++) P(ellipseAt(e, (q * Math.PI) / 2), "quad");
      else P(ellipseAt(e, e.a0), "end"), P(ellipseAt(e, e.a1 ?? e.a0), "end");
      break;
    case "spline":
      e.pts.forEach((p) => P(p, "node"));
      break;
    case "point":
      P(e.p, "node");
      break;
    case "xline":
      P(e.p, "node");
      break;
    case "text":
      P(e.p, "ins");
      break;
    case "leader":
      P(e.pts[0], "end");
      P(e.pts[e.pts.length - 1], "end");
      break;
    case "dim":
      P(e.a, "node"), P(e.b, "node");
      if (e.c) P(e.c, "cen");
      break;
    case "insert": {
      P(e.p, "ins");
      const b = blocks[e.block];
      if (b) {
        const m = insertMap(b, e);
        for (const x of b.ents) for (const s of snapsOf(x, blocks)) out.push({ p: apply(m, s.p), kind: s.kind });
      }
      break;
    }
    case "table":
    case "image":
      P(e.p, "ins");
      break;
    case "cloud":
      e.pts.forEach((p) => P(p, "end"));
      break;
    case "hatch":
      break;
  }
  return out;
}

/** The object mapped (moved, turned, scaled, mirrored); a circle scaled unevenly becomes an ellipse. */
export function mapEnt(e: Ent2D, m: M2): Ent2D {
  const s = scaleOf(m);
  const turn = turnOf(m);
  const flips = detOf(m) < 0;
  const T = (p: V2) => apply(m, p);
  switch (e.t) {
    case "line":
      return { ...e, a: T(e.a), b: T(e.b) };
    case "pline":
      return { ...e, pts: e.pts.map(T), ...(e.bulge ? { bulge: flips ? e.bulge.map((g) => -g) : e.bulge.slice() } : {}), ...(e.width ? { width: e.width * s } : {}) };
    case "circle":
      return { ...e, c: T(e.c), r: e.r * s };
    case "arc": {
      const p = mapPiece(m, { k: "a", c: e.c, r: e.r, a0: e.a0, a1: e.a1 }) as Piece & { k: "a" };
      return { ...e, c: p.c, r: p.r, a0: p.a0, a1: p.a1 };
    }
    case "ellipse": {
      // Its axes' ends mapped: the new half axes and turn (exact for turns, moves, even scales, mirrors).
      const c = T(e.c);
      const ax = sub(T(ellipseAt(e, 0)), c);
      const ay = sub(T(ellipseAt(e, Math.PI / 2)), c);
      const out = { ...e, c, rx: len(ax), ry: len(ay), rot: angleOf(ax) };
      if (flips && e.a0 !== undefined && e.a1 !== undefined) return { ...out, a0: -e.a1, a1: -e.a0 };
      return out;
    }
    case "spline":
      return { ...e, pts: e.pts.map(T) };
    case "point":
      return { ...e, p: T(e.p) };
    case "xline":
      return { ...e, p: T(e.p), d: sub(T(add(e.p, e.d)), T(e.p)) };
    case "text":
      return { ...e, p: T(e.p), h: e.h * s, rot: flips ? e.rot ?? 0 : (e.rot ?? 0) + turn, ...(e.width ? { width: e.width * s } : {}) };
    case "dim":
      return { ...e, a: T(e.a), b: T(e.b), at: T(e.at), ...(e.c ? { c: T(e.c) } : {}), ...(e.h ? { h: e.h * s } : {}), ...(e.kind === "linear" && Math.abs(Math.sin(turn)) > 1e-6 ? { kind: "aligned" as const } : {}) };
    case "leader":
      return { ...e, pts: e.pts.map(T), ...(e.more ? { more: e.more.map((a) => a.map(T)) } : {}), ...(e.h ? { h: e.h * s } : {}) };
    case "hatch":
      return { ...e, loops: e.loops.map((l) => l.map(T)), scale: e.scale * s, angle: e.angle + (flips ? 0 : turn) };
    case "insert":
      return { ...e, p: T(e.p), sx: e.sx * s * (flips ? -1 : 1), sy: e.sy * s, rot: flips ? -turn + e.rot : e.rot + turn };
    case "table":
      return { ...e, p: T(e.p), colW: e.colW.map((w) => w * s), rowH: e.rowH * s, h: e.h * s };
    case "cloud":
      return { ...e, pts: e.pts.map(T), arc: e.arc * s };
    case "image":
      return { ...e, p: T(e.p), w: e.w * s, hgt: e.hgt * s };
  }
}
