// A body that presses on another one, for Strength and Stress Analysis: where the two meet when it goes the way it is
// pushed (its own weight, a force, a drop or a hit), how its push spreads over what they touch with, and how hard a blow
// is. Plain functions, no page: tests/press.test.ts runs them.
//
// Both are seen along the way it goes, on a grid of fine columns: in each, how far the one is from the other. The least
// of it is how far it goes until they touch; the columns no further than a hair more are the touch. The pressing body is
// taken as hard: its push goes over the touch evenly when its middle is over the middle of it, more to the side it leans
// to, and none where it would lift.

import type { Vec3 } from "../doc/types";

export interface Skin {
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
}

export interface Contact {
  /** How far the pressing body goes until they touch (mm; under nothing: they are a little into each other). */
  gap: number;
  /** The touch in patches: triangles on the pressed body (9 numbers each), the share of the push, and the middle. */
  patches: { tris: number[]; share: number; at: Vec3 }[];
  /** The touch: its area (seen along the way, mm²) and its middle. */
  area: number;
  at: Vec3;
  /** Its middle is not over what it stands on: it would tip over. */
  tips: boolean;
  /** How steep the face pressed is against the way (degrees; 0: square to it). */
  slope: number;
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** A closed body's volume (mm³) and the middle of it. */
export function middleOf(m: Skin): { volume: number; at: Vec3 } {
  const { positions: P, indices: X } = m;
  let v = 0;
  const c: Vec3 = [0, 0, 0];
  // (From a corner of its own: far from the origin the sums would lose their figures.)
  const o = [P[0], P[1], P[2]];
  for (let t = 0; t < X.length; t += 3) {
    const [a, b, d] = [0, 1, 2].map((k) => [0, 1, 2].map((q) => P[3 * X[t + k] + q] - o[q]));
    const w = (a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0])) / 6;
    v += w;
    for (let q = 0; q < 3; q++) c[q] += (w * (a[q] + b[q] + d[q])) / 4;
  }
  return { volume: Math.abs(v), at: [0, 1, 2].map((q) => o[q] + (v ? c[q] / v : 0)) as Vec3 };
}

interface Seen {
  /** Corner coordinates across the way (u, v) and along it (w). */
  u: Float64Array;
  v: Float64Array;
  w: Float64Array;
  x: ArrayLike<number>;
}

function seen(m: Skin, e1: Vec3, e2: Vec3, d: Vec3, shift: Vec3): Seen {
  const n = m.positions.length / 3;
  const s: Seen = { u: new Float64Array(n), v: new Float64Array(n), w: new Float64Array(n), x: m.indices };
  for (let i = 0; i < n; i++) {
    const p: Vec3 = [m.positions[3 * i] + shift[0], m.positions[3 * i + 1] + shift[1], m.positions[3 * i + 2] + shift[2]];
    ((s.u[i] = dot(p, e1)), (s.v[i] = dot(p, e2)), (s.w[i] = dot(p, d)));
  }
  return s;
}

/**
 * The faces of a body that look one way, over a window of columns: called with the column, the depth there and the
 * triangle. `front`: those that look against the way (the pressed body's); else those that look along it.
 */
function columns(s: Seen, front: boolean, u0: number, v0: number, cu: number, cv: number, nu: number, nv: number, hit: (i: number, w: number, t: number) => void): void {
  for (let t = 0; t < s.x.length; t += 3) {
    const [a, b, c] = [s.x[t], s.x[t + 1], s.x[t + 2]];
    const [au, av, bu, bv, du, dv] = [s.u[a], s.v[a], s.u[b], s.v[b], s.u[c], s.v[c]];
    // (Twice its area as seen: over nothing, it looks along the way.)
    const det = (bu - au) * (dv - av) - (du - au) * (bv - av);
    if (front ? det >= -1e-12 : det <= 1e-12) continue;
    const i0 = Math.max(0, Math.ceil((Math.min(au, bu, du) - u0) / cu - 0.5 - 1e-6)), i1 = Math.min(nu - 1, Math.floor((Math.max(au, bu, du) - u0) / cu - 0.5 + 1e-6));
    const k0 = Math.max(0, Math.ceil((Math.min(av, bv, dv) - v0) / cv - 0.5 - 1e-6)), k1 = Math.min(nv - 1, Math.floor((Math.max(av, bv, dv) - v0) / cv - 0.5 + 1e-6));
    for (let k = k0; k <= k1; k++)
      for (let i = i0; i <= i1; i++) {
        const [pu, pv] = [u0 + (i + 0.5) * cu - au, v0 + (k + 0.5) * cv - av];
        const p = (pu * (dv - av) - pv * (du - au)) / det;
        const q = (pv * (bu - au) - pu * (bv - av)) / det;
        if (p < -1e-7 || q < -1e-7 || p + q > 1 + 1e-7) continue;
        hit(k * nu + i, s.w[a] + p * (s.w[b] - s.w[a]) + q * (s.w[c] - s.w[a]), t);
      }
  }
}

/** Two ways across `d`, making a right-handed set with it. */
function across(d: Vec3): [Vec3, Vec3] {
  const k = Math.abs(d[0]) <= Math.abs(d[1]) && Math.abs(d[0]) <= Math.abs(d[2]) ? 0 : Math.abs(d[1]) <= Math.abs(d[2]) ? 1 : 2;
  const a = [0, 1, 2].map((i) => (i === k ? 1 : 0) - d[k] * d[i]);
  const l = Math.hypot(a[0], a[1], a[2]);
  const e1 = a.map((x) => x / l) as Vec3;
  return [e1, [d[1] * e1[2] - d[2] * e1[1], d[2] * e1[0] - d[0] * e1[2], d[0] * e1[1] - d[1] * e1[0]]];
}

/**
 * Where `presser`, moved by `shift` and going along `way`, meets `target` - or null when it goes past it (or is already
 * deep in it).
 */
export function contactOf(target: Skin, presser: Skin, way: Vec3, shift: Vec3 = [0, 0, 0]): Contact | null {
  const l = Math.hypot(way[0], way[1], way[2]);
  if (!(l > 0) || !target.indices.length || !presser.indices.length) return null;
  const d = way.map((x) => x / l) as Vec3;
  const [e1, e2] = across(d);
  const T = seen(target, e1, e2, d, [0, 0, 0]), Q = seen(presser, e1, e2, d, shift);
  const span = (a: Float64Array): [number, number] => a.reduce<[number, number]>((r, x) => [Math.min(r[0], x), Math.max(r[1], x)], [Infinity, -Infinity]);
  const [tu, tv, tw, qu, qv, qw] = [T.u, T.v, T.w, Q.u, Q.v, Q.w].map(span);
  const small = Math.min(tu[1] - tu[0], tv[1] - tv[0], tw[1] - tw[0], qu[1] - qu[0], qv[1] - qv[0], qw[1] - qw[0]);
  // A little into each other counts as touching: a body stood on another by eye.
  const sunk = 0.1 * small + 1e-6;
  const N = 160;
  /** Per column of a window: the least way to go there, and the depth and the triangle it is met at. */
  const look = (a0: number, a1: number, b0: number, b1: number, n: number) => {
    const cu = (a1 - a0) / n, cv = (b1 - b0) / n;
    const under: number[][] = [];
    columns(Q, false, a0, b0, cu, cv, n, n, (i, w) => (under[i] ??= []).push(w));
    const gap = new Float64Array(n * n).fill(Infinity), depth = new Float64Array(n * n), tri = new Int32Array(n * n).fill(-1);
    columns(T, true, a0, b0, cu, cv, n, n, (i, w, t) => {
      for (const q of under[i] ?? []) if (w - q >= -sunk && w - q < gap[i]) ((gap[i] = w - q), (depth[i] = w), (tri[i] = t));
    });
    let best = -1;
    for (let i = 0; i < gap.length; i++) if (tri[i] >= 0 && (best < 0 || gap[i] < gap[best])) best = i;
    return { a0, b0, cu, cv, n, gap, depth, tri, best };
  };
  const [a0, a1, b0, b1] = [Math.max(tu[0], qu[0]), Math.min(tu[1], qu[1]), Math.max(tv[0], qv[0]), Math.min(tv[1], qv[1])];
  if (!(a1 - a0 > 1e-6 * small) || !(b1 - b0 > 1e-6 * small)) return null;
  let r = look(a0, a1, b0, b1, N);
  if (r.best < 0) return null;
  // As good as touching: a two-hundredth of the smaller size at most, a ball's or an edge's touch having some width.
  const hair = Math.min(0.05, Math.max(0.002, 0.001 * small));
  let gap = r.gap[r.best];
  // A ball, a point or an edge between two columns touches before either: looked at closer, round the nearest.
  let close = r;
  for (let k = 0; k < 3; k++) {
    const u = close.a0 + ((close.best % close.n) + 0.5) * close.cu, v = close.b0 + (Math.floor(close.best / close.n) + 0.5) * close.cv;
    const next = look(u - 2 * close.cu, u + 2 * close.cu, v - 2 * close.cv, v + 2 * close.cv, 24);
    if (next.best < 0 || next.gap[next.best] >= gap - 1e-9) break;
    gap = next.gap[next.best];
    close = next;
  }
  /** The columns that touch: a hair more than the least - and, at an edge or a point, as far off it as a column is wide. */
  const touch = (s: typeof r) => {
    let step = 0;
    for (const [i, k] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [x, y] = [(s.best % s.n) + i, Math.floor(s.best / s.n) + k];
      const j = y * s.n + x;
      if (x >= 0 && y >= 0 && x < s.n && y < s.n && s.tri[j] >= 0) step = Math.max(step, s.gap[j] - s.gap[s.best]);
    }
    const most = Math.max(gap, s.gap[s.best]) + hair + 0.75 * Math.min(step, 4 * Math.max(s.cu, s.cv));
    return [...s.gap.keys()].filter((i) => s.tri[i] >= 0 && s.gap[i] <= most);
  };
  let on = touch(r);
  // (A touch of a few columns only: seen closer, so that it has a shape - as wide as those columns and one round them.)
  if (on.length < 40) {
    const [iu, iv] = [on.map((i) => i % N), on.map((i) => Math.floor(i / N))];
    const closer = look(r.a0 + (Math.min(...iu) - 1) * r.cu, r.a0 + (Math.max(...iu) + 2) * r.cu, r.b0 + (Math.min(...iv) - 1) * r.cv, r.b0 + (Math.max(...iv) + 2) * r.cv, 96);
    const more = closer.best >= 0 ? touch(closer) : [];
    if (more.length > on.length) ((r = closer), (on = more));
  }
  const U = (i: number) => r.a0 + ((i % r.n) + 0.5) * r.cu, V = (i: number) => r.b0 + (Math.floor(i / r.n) + 0.5) * r.cv;
  const back = (u: number, v: number, w: number): Vec3 => [0, 1, 2].map((q) => u * e1[q] + v * e2[q] + w * d[q]) as Vec3;

  // The push over them: p = a + b·u + c·v, its sum and its middle those of the body, none where it would pull.
  const mass = middleOf(presser).at.map((x, q) => x + shift[q]) as Vec3;
  const mean = [on.reduce((s, i) => s + U(i), 0) / on.length, on.reduce((s, i) => s + V(i), 0) / on.length];
  const size = Math.max(...on.map((i) => Math.hypot(U(i) - mean[0], V(i) - mean[1])), Math.hypot(r.cu, r.cv));
  const at = on.map((i) => [(U(i) - mean[0]) / size, (V(i) - mean[1]) / size]);
  const aim = [(dot(mass, e1) - mean[0]) / size, (dot(mass, e2) - mean[1]) / size];
  const push = spread(at, aim, Math.max(0.02, Math.max(r.cu, r.cv, 0.01 * small) / size));
  const share = push ?? at.map(() => 1 / at.length);

  // In patches: up to 5 × 5 over the touch, each its own share.
  const G = 5;
  const [lu, hu, lv, hv] = [span(Float64Array.from(at, (p) => p[0])), span(Float64Array.from(at, (p) => p[1]))].flat();
  const cell = (x: number, lo: number, hi: number) => Math.min(G - 1, Math.floor(((x - lo) / (hi - lo || 1)) * G));
  const patches = new Map<number, { tris: number[]; share: number; at: Vec3; n: number }>();
  const middle: Vec3 = [0, 0, 0];
  let steep = 0;
  on.forEach((i, k) => {
    const key = cell(at[k][0], lu, hu) * G + cell(at[k][1], lv, hv);
    const p = patches.get(key) ?? { tris: [], share: 0, at: [0, 0, 0] as Vec3, n: 0 };
    patches.set(key, p);
    // The column's square, on the plane of the triangle it was met at.
    const t = r.tri[i];
    const [a, b, c] = [T.x[t], T.x[t + 1], T.x[t + 2]];
    const det = (T.u[b] - T.u[a]) * (T.v[c] - T.v[a]) - (T.u[c] - T.u[a]) * (T.v[b] - T.v[a]);
    let su = ((T.w[b] - T.w[a]) * (T.v[c] - T.v[a]) - (T.w[c] - T.w[a]) * (T.v[b] - T.v[a])) / det;
    let sv = ((T.w[c] - T.w[a]) * (T.u[b] - T.u[a]) - (T.w[b] - T.w[a]) * (T.u[c] - T.u[a])) / det;
    const tilt = Math.hypot(su, sv);
    steep += share[k] * Math.atan(tilt);
    if (tilt > 5) ((su *= 5 / tilt), (sv *= 5 / tilt));
    const corner = (x: number, y: number) => back(U(i) + x * r.cu, V(i) + y * r.cv, r.depth[i] + su * x * r.cu + sv * y * r.cv);
    const [q0, q1, q2, q3] = [corner(-0.5, -0.5), corner(-0.5, 0.5), corner(0.5, 0.5), corner(0.5, -0.5)];
    p.tris.push(...q0, ...q1, ...q2, ...q0, ...q2, ...q3);
    p.share += share[k];
    p.n++;
    const c0 = corner(0, 0);
    for (let q = 0; q < 3; q++) ((p.at[q] += c0[q]), (middle[q] += c0[q] / on.length));
  });
  return {
    gap,
    patches: [...patches.values()].filter((p) => p.share > 1e-9).map((p) => ({ tris: p.tris, share: p.share, at: p.at.map((x) => x / p.n) as Vec3 })),
    area: on.length * r.cu * r.cv,
    at: middle,
    tips: !push,
    slope: (steep * 180) / Math.PI,
  };
}

/** The shares of a push over some places, evenly sloped, its middle at `aim`, none under nothing - or null: `aim` is outside them. */
function spread(at: number[][], aim: number[], slack: number): number[] | null {
  const n = at.length;
  // Outside them all, by more than what the columns can tell: it tips. (An edge or a point has next to no width.)
  for (let k = 0; k < 72; k++) {
    const [c, s] = [Math.cos((k * Math.PI) / 36), Math.sin((k * Math.PI) / 36)];
    if (c * aim[0] + s * aim[1] > at.reduce((m, p) => Math.max(m, c * p[0] + s * p[1]), -Infinity) + slack) return null;
  }
  let use = at.map(() => true);
  for (let round = 0; round < 60; round++) {
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    at.forEach((p, i) => {
      if (!use[i]) return;
      const f = [1, p[0], p[1]];
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) A[a][b] += f[a] * f[b];
    });
    // (All in a line, an edge: nothing across it to tell.)
    for (let a = 1; a < 3; a++) A[a][a] += 1e-4 * A[0][0];
    const x = solve3(A, [1, aim[0], aim[1]]);
    if (!x) return null;
    const p = at.map((q) => x[0] + x[1] * q[0] + x[2] * q[1]);
    const next = p.map((v) => v > 0);
    if (next.every((v, i) => v === use[i])) {
      const out = p.map((v) => Math.max(0, v));
      const sum = out.reduce((s, v) => s + v, 0);
      return sum > 0 ? out.map((v) => v / sum) : null;
    }
    use = next;
    if (!use.some(Boolean)) return null;
  }
  // (Going round and round at a corner: all of it on the nearest few.)
  const far = at.map((p) => Math.hypot(p[0] - aim[0], p[1] - aim[1]));
  const edge = [...far].sort((a, b) => a - b)[Math.min(n - 1, Math.max(2, Math.round(n * 0.02)))];
  const close = far.map((v): number => (v <= edge ? 1 : 0));
  const sum = close.reduce((s, v) => s + v, 0);
  return close.map((v) => v / sum);
}

function solve3(A: number[][], b: number[]): number[] | null {
  const m = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < 3; i++) {
    let p = i;
    for (let r = i + 1; r < 3; r++) if (Math.abs(m[r][i]) > Math.abs(m[p][i])) p = r;
    [m[i], m[p]] = [m[p], m[i]];
    if (!(Math.abs(m[i][i]) > 1e-14)) return null;
    for (let r = 0; r < 3; r++) if (r !== i) for (let f = m[r][i] / m[i][i], k = i; k < 4; k++) m[r][k] -= f * m[i][k];
  }
  return m.map((r, i) => r[3] / r[i]);
}

/** What pulls things down (m/s²). */
export const GRAVITY = { earth: 9.81, moon: 1.62, mars: 3.71 } as const;

/** The speed (m/s) a body has after falling so far (mm). */
export const speedOf = (mm: number, g: number) => Math.sqrt(2 * g * Math.max(0, mm) * 1e-3);

export interface Blow {
  /** The most it presses with (N), and about how long the blow lasts (s). */
  force: number;
  time: number;
}

/**
 * How hard a body hits: what it brings (½mv², and its weight along the way) goes into bending the part, which gives as
 * a spring - and the pressing body a little too, as a bar of its own stuff struck at its end.
 * `stiff`: newtons for each mm the part gives where it is hit. Nothing is taken off for what is lost, so it is the most.
 */
export function blowOf(o: { mass: number; speed: number; pull: number; stiff: number; own?: number }): Blow {
  const k = 1e3 / (1 / o.stiff + (o.own && o.own > 0 ? 1 / o.own : 0));
  const w = o.mass * Math.max(0, o.pull);
  return { force: w + Math.sqrt(w * w + k * o.mass * o.speed * o.speed), time: Math.PI * Math.sqrt(o.mass / k) };
}

/** How stiff a body is, struck at its end (N/mm): a bar as long as it is that way, a third of its length giving. */
export function ownStiffness(m: Skin, way: Vec3, young: number): number {
  const l = Math.hypot(way[0], way[1], way[2]) || 1;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < m.positions.length; i += 3) {
    const w = (m.positions[i] * way[0] + m.positions[i + 1] * way[1] + m.positions[i + 2] * way[2]) / l;
    ((lo = Math.min(lo, w)), (hi = Math.max(hi, w)));
  }
  const long = hi - lo;
  return long > 0 ? (3 * young * (middleOf(m).volume / long)) / long : 0;
}
