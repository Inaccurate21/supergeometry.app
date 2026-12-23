// Refold (L78): a flat pattern, cut on while flat, bent up again along its bend lines - each bend round its own line
// by its angle, its strip (the bend allowance) going round the arc and what is past it carried on straight. The
// flat lies on the ground (Z 0 to its thickness), its bends as the flat pattern gave them. Our own.

import { ShapeUtils, Vector2 } from "three";
import type { Vec2, Vec3 } from "../doc/types";

export interface RefoldBend {
  a: Vec2;
  b: Vec2;
  /** Degrees. */
  angle: number;
  /** Bent towards +Z (up) or -Z. */
  up: boolean;
  /** The strip's length (the bend allowance). */
  allowance: number;
}

interface Frame {
  /** On the neutral layer where the strip starts. */
  o: Vec3;
  /** Across the line, towards the side that moves. */
  d: Vec3;
  /** The way it bends to. */
  u: Vec3;
  L: number;
  theta: number;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** A point bent by a frame: before the strip it stays; on it, round the arc; past it, straight on from the arc's end. */
function bendPoint(p: Vec3, f: Frame): Vec3 {
  const q = sub(p, f.o);
  const t = dot(q, f.d);
  if (t <= 0 || Math.abs(f.theta) < 1e-12) return p;
  const h = dot(q, f.u);
  const rest = sub(q, add(mul(f.d, t), mul(f.u, h)));
  const R = f.L / f.theta;
  const s1 = Math.min(t, f.L);
  const phi = s1 / R;
  let nt = (R - h) * Math.sin(phi);
  let nh = R - (R - h) * Math.cos(phi);
  if (t > f.L) {
    nt += (t - f.L) * Math.cos(phi);
    nh += (t - f.L) * Math.sin(phi);
  }
  return add(f.o, add(rest, add(mul(f.d, nt), mul(f.u, nh))));
}

/**
 * The flat mesh bent up: `thickness` and `k` (the neutral layer `k × thickness` in from the inside of each bend).
 * The side of each bend that moves is the one away from the flat's middle; bends are made from the middle out, so a
 * bend on a flange that moved moves with it.
 */
export function refold(m: { positions: ArrayLike<number>; indices: ArrayLike<number> }, bends: RefoldBend[], thickness: number, k: number): { positions: number[]; indices: number[] } {
  const P = Array.from(m.positions);
  const n = P.length / 3;
  // The middle: of the skin's area (not of the corners: a mesh cut finer by the bends would pull it to them).
  let cx = 0;
  let cy = 0;
  let total = 0;
  const F0 = m.indices;
  for (let t = 0; t < F0.length; t += 3) {
    const [a, b, c] = [3 * F0[t], 3 * F0[t + 1], 3 * F0[t + 2]];
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const ar = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    cx += (ar * (P[a] + P[b] + P[c])) / 3;
    cy += (ar * (P[a + 1] + P[b + 1] + P[c + 1])) / 3;
    total += ar;
  }
  cx /= total || 1;
  cy /= total || 1;
  // Each bend's frame, on the flat.
  const frames: Frame[] = bends.map((b) => {
    const dx = b.b[0] - b.a[0];
    const dy = b.b[1] - b.a[1];
    const L = Math.hypot(dx, dy) || 1;
    let d: Vec3 = [-dy / L, dx / L, 0];
    // (Away from the middle.)
    if ((cx - b.a[0]) * d[0] + (cy - b.a[1]) * d[1] > 0) d = mul(d, -1);
    const u: Vec3 = b.up ? [0, 0, 1] : [0, 0, -1];
    // The neutral layer: k × thickness in from the inside (the top when bent up).
    const z = b.up ? thickness * (1 - k) : thickness * k;
    const o: Vec3 = [b.a[0] - d[0] * (b.allowance / 2), b.a[1] - d[1] * (b.allowance / 2), z];
    return { o, d, u, L: b.allowance, theta: (Math.abs(b.angle) * Math.PI) / 180 };
  });
  // From the middle out.
  const order = frames.map((f, i) => ({ i, far: Math.abs((cx - f.o[0]) * f.d[0] + (cy - f.o[1]) * f.d[1]) })).sort((a, b) => a.far - b.far).map((x) => x.i);
  const live = frames.map((f) => ({ ...f }));
  for (let oi = 0; oi < order.length; oi++) {
    const f = live[order[oi]];
    for (let i = 0; i < n; i++) {
      const q = bendPoint([P[3 * i], P[3 * i + 1], P[3 * i + 2]], f);
      ((P[3 * i] = q[0]), (P[3 * i + 1] = q[1]), (P[3 * i + 2] = q[2]));
    }
    // The bends still to make, moved with what they are on.
    for (const j of order.slice(oi + 1)) {
      const g = live[j];
      const o2 = bendPoint(g.o, f);
      const d2 = sub(bendPoint(add(g.o, g.d), f), o2);
      const u2 = sub(bendPoint(add(g.o, g.u), f), o2);
      live[j] = { ...g, o: o2, d: d2, u: u2 };
    }
  }
  return { positions: P, indices: Array.from(m.indices) };
}

/** The flat as a slab: its outline and holes (each closed, the first point not repeated) from Z 0 up to `thickness`. */
export function flatSlab(outer: Vec2[], holes: Vec2[][], thickness: number): { positions: number[]; indices: number[] } {
  const area = (l: Vec2[]) => l.reduce((s, p, i) => s + p[0] * l[(i + 1) % l.length][1] - l[(i + 1) % l.length][0] * p[1], 0) / 2;
  // (The outline anticlockwise, the holes clockwise: the sides then face out.)
  const o = area(outer) < 0 ? [...outer].reverse() : outer;
  const hs = holes.map((h) => (area(h) > 0 ? [...h].reverse() : h));
  const loops = [o, ...hs];
  const flat = loops.flat();
  const tri = ShapeUtils.triangulateShape(
    o.map((p) => new Vector2(p[0], p[1])),
    hs.map((h) => h.map((p) => new Vector2(p[0], p[1]))),
  );
  const positions: number[] = [];
  const indices: number[] = [];
  for (const p of flat) positions.push(p[0], p[1], 0);
  for (const p of flat) positions.push(p[0], p[1], thickness);
  const N = flat.length;
  for (const [a, b, c] of tri) indices.push(a, c, b, N + a, N + b, N + c);
  let start = 0;
  for (const l of loops) {
    for (let i = 0; i < l.length; i++) {
      const a = start + i;
      const b = start + ((i + 1) % l.length);
      indices.push(a, b, N + b, a, N + b, N + a);
    }
    start += l.length;
  }
  return { positions, indices };
}

/**
 * The flat's triangles cut finer only where a bend goes round: an edge reaching across a bend's strip (its allowance
 * either side of the line's middle) more than `most` is halved, the triangles on it split to match (no cracks), again
 * until none is - long triangles elsewhere left as they are.
 */
export function refineForBends(m: { positions: number[]; indices: number[] }, bends: RefoldBend[], most: number, cap = 300_000): { positions: number[]; indices: number[] } {
  const P = m.positions.slice();
  let F = m.indices.slice();
  const lines = bends.map((b) => {
    const dx = b.b[0] - b.a[0];
    const dy = b.b[1] - b.a[1];
    const L = Math.hypot(dx, dy) || 1;
    return { n: [-dy / L, dx / L], a: b.a, w: b.allowance / 2 + most };
  });
  const across = (a: number, b: number) => {
    let worst = 0;
    for (const l of lines) {
      const ta = (P[3 * a] - l.a[0]) * l.n[0] + (P[3 * a + 1] - l.a[1]) * l.n[1];
      const tb = (P[3 * b] - l.a[0]) * l.n[0] + (P[3 * b + 1] - l.a[1]) * l.n[1];
      if (Math.max(ta, tb) < -l.w || Math.min(ta, tb) > l.w) continue;
      worst = Math.max(worst, Math.abs(ta - tb));
    }
    return worst;
  };
  for (let pass = 0; pass < 40 && F.length / 3 < cap; pass++) {
    const mid = new Map<string, number>();
    const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
    for (let t = 0; t < F.length; t += 3)
      for (let e = 0; e < 3; e++) {
        const a = F[t + e];
        const b = F[t + ((e + 1) % 3)];
        const k = key(a, b);
        if (mid.has(k) || across(a, b) <= most) continue;
        mid.set(k, P.length / 3);
        P.push((P[3 * a] + P[3 * b]) / 2, (P[3 * a + 1] + P[3 * b + 1]) / 2, (P[3 * a + 2] + P[3 * b + 2]) / 2);
      }
    if (!mid.size) break;
    const next: number[] = [];
    for (let t = 0; t < F.length; t += 3) {
      const v = [F[t], F[t + 1], F[t + 2]];
      const m3 = [0, 1, 2].map((e) => mid.get(key(v[e], v[(e + 1) % 3])));
      const n = m3.filter((x) => x !== undefined).length;
      if (!n) next.push(...v);
      else if (n === 3) {
        const [ab, bc, ca] = m3 as number[];
        next.push(v[0], ab, ca, ab, v[1], bc, ca, bc, v[2], ab, bc, ca);
      } else if (n === 1) {
        const e = m3.findIndex((x) => x !== undefined);
        const [a, b, c] = [v[e], v[(e + 1) % 3], v[(e + 2) % 3]];
        const mm = m3[e]!;
        next.push(a, mm, c, mm, b, c);
      } else {
        // Two: turned so the edge not halved is c-a (a-b and b-c halved).
        const e = m3.findIndex((x) => x === undefined);
        const [a, b, c] = [v[(e + 1) % 3], v[(e + 2) % 3], v[e]];
        const m1 = m3[(e + 1) % 3]!;
        const m2 = m3[(e + 2) % 3]!;
        next.push(m1, b, m2, a, m1, m2, a, m2, c);
      }
    }
    F = next;
  }
  return { positions: P, indices: F };
}

/**
 * The flat's triangles cut along lines parallel to each bend: the strip's two edges and lines across it no more than
 * `most` apart. Each edge crossing a line is split where it crosses (the triangles on it split to match: no cracks),
 * so every triangle lies wholly before, on or past a strip and, on a strip, between two of its lines: bent, the flat
 * parts stay flat and the strip a true row of facets round the bend (its faces then found exactly as planes and
 * cylinders). Points within `eps` of a line are taken as on it.
 */
export function sliceForBends(m: { positions: number[]; indices: number[] }, bends: RefoldBend[], most: number, eps = 1e-7, cap = 400_000): { positions: number[]; indices: number[] } {
  const P = m.positions.slice();
  let F = m.indices.slice();
  const lines: { n: Vec2; c: number }[] = [];
  for (const b of bends) {
    const dx = b.b[0] - b.a[0];
    const dy = b.b[1] - b.a[1];
    const L = Math.hypot(dx, dy) || 1;
    const n: Vec2 = [-dy / L, dx / L];
    const c0 = b.a[0] * n[0] + b.a[1] * n[1];
    const steps = Math.max(1, Math.ceil(b.allowance / Math.max(1e-6, most)));
    for (let i = 0; i <= steps; i++) lines.push({ n, c: c0 - b.allowance / 2 + (b.allowance * i) / steps });
  }
  for (const l of lines) {
    if (F.length / 3 > cap) break;
    const side = (v: number) => {
      const s = P[3 * v] * l.n[0] + P[3 * v + 1] * l.n[1] - l.c;
      return Math.abs(s) <= eps ? 0 : s;
    };
    const cut = new Map<string, number>();
    const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
    const at = (a: number, b: number) => {
      const k = key(a, b);
      let v = cut.get(k);
      if (v === undefined) {
        const sa = side(a);
        const sb = side(b);
        const t = sa / (sa - sb);
        v = P.length / 3;
        P.push(P[3 * a] + (P[3 * b] - P[3 * a]) * t, P[3 * a + 1] + (P[3 * b + 1] - P[3 * a + 1]) * t, P[3 * a + 2] + (P[3 * b + 2] - P[3 * a + 2]) * t);
        cut.set(k, v);
      }
      return v;
    };
    const crosses = (a: number, b: number) => side(a) * side(b) < 0;
    const next: number[] = [];
    for (let t = 0; t < F.length; t += 3) {
      const v = [F[t], F[t + 1], F[t + 2]];
      const x = [0, 1, 2].map((e) => crosses(v[e], v[(e + 1) % 3]));
      const nx = x.filter(Boolean).length;
      if (nx === 0) next.push(...v);
      else if (nx === 1) {
        // One corner on the line, the edge facing it crossing: two triangles.
        const e = x.indexOf(true);
        const [a, b, c] = [v[e], v[(e + 1) % 3], v[(e + 2) % 3]];
        const mm = at(a, b);
        next.push(a, mm, c, mm, b, c);
      } else {
        // Two edges crossed: the corner they share alone on its side (a triangle), the other two a quad (two).
        const e = x.indexOf(false);
        const [a, b, c] = [v[(e + 1) % 3], v[(e + 2) % 3], v[e]];
        // (c-a not crossed: b alone; a-b and b-c crossed.)
        const m1 = at(a, b);
        const m2 = at(b, c);
        next.push(m1, b, m2, a, m1, m2, a, m2, c);
      }
    }
    F = next;
  }
  return { positions: P, indices: F };
}
