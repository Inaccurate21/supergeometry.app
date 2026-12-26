// Stress analysis of a part both thick and thin (a plate with a block on it, a housing with a heavy foot, a tube on a
// flange): its thin walls as shell triangles (feaShell.ts), the rest as bricks, joined where one goes over into the
// other. Bricks alone lose a wall thinner than two of them; shells alone know nothing of a block.
//
// Which is which is found triangle by triangle, by rays inward from the body's surface: a face can be the outside of a
// wall here and the bottom of a block there. A wall is its larger side; the bricks fill what is left. A wall's rim that
// ends in thick material goes with the bricks there: moves as the place in the brick does, and turns as it turns. A rim
// that ends in another wall goes with that wall's triangle. The shells are solved directly, the bricks round them by
// conjugate gradients (the shells' part worked out exactly every round). Units: mm, N, MPa.

import type { FeaInput, Vec3 } from "./fea";
import { frameOf, pointTri2, refine, TriGrid, wallStress, worldStiffness, type Frame, type ShellResult } from "./feaShell";
import { cholesky, dissect } from "./sparseChol";
import { blockOf } from "../strength/solve";

export interface MixedResult extends ShellResult {
  bricks: number;
  /** The walls' thinnest and thickest (mm). */
  walls: [number, number];
  /** The greatest stress away from the rims of the held and the loaded faces. */
  away: { vm: number; at: Vec3; pull: number; pullAt: Vec3 };
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const along = (a: Vec3, d: Vec3, k: number): Vec3 => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];

/** What a triangle of the surface is: thick material behind it, a wall (the side kept), a wall's other side. */
const THICK = 0, WALL = 1, OTHER = 2;

/** The surface sorted into walls and thick, null when it is all one or the other (or the walls hardly matter). */
function sortSurface(input: FeaInput, faceOf: ArrayLike<number>, h: number) {
  const P = input.positions, I = input.indices;
  const V = (i: number): Vec3 => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
  const limit = 2 * h;
  const grid = new TriGrid(V, I, limit);
  const nT = I.length / 3;
  const nrm: Vec3[] = [];
  const size = new Map<number, number>();
  let whole = 0;
  for (let t = 0; t < nT; t++) {
    const c = cross(sub(V(I[3 * t + 1]), V(I[3 * t])), sub(V(I[3 * t + 2]), V(I[3 * t])));
    const l = len(c);
    nrm.push(l > 0 ? [c[0] / l, c[1] / l, c[2] / l] : [0, 0, 0]);
    size.set(faceOf[t], (size.get(faceOf[t]) ?? 0) + l / 2);
    whole += l / 2;
  }
  const bigger = (f: number, g: number) => {
    const a = size.get(f)!, b = size.get(g)!;
    return Math.abs(a - b) > 1e-6 * b ? a > b : f < g;
  };
  /** At a place on face f (its normal n): what is behind it. */
  const look = (p: Vec3, n: Vec3, f: number): { state: number; t: number } => {
    const d: Vec3 = [-n[0], -n[1], -n[2]];
    const hit = grid.ray(p, d, limit, (t) => dot(nrm[t], n) < -0.5);
    // (Across is the same face: a pin, not a wall.)
    if (!hit || faceOf[hit.tri] === f) return { state: THICK, t: 0 };
    return { state: bigger(f, faceOf[hit.tri]) ? WALL : OTHER, t: hit.t };
  };
  // The surface welded, cut into even triangles.
  const X: number[] = [];
  const ids = new Map<string, number>();
  const tol = Math.max(1e-6, h * 1e-4);
  const vid = (i: number) => {
    const k = `${Math.round(P[3 * i] / tol)},${Math.round(P[3 * i + 1] / tol)},${Math.round(P[3 * i + 2] / tol)}`;
    let v = ids.get(k);
    if (v === undefined) ((v = X.length / 3), X.push(P[3 * i], P[3 * i + 1], P[3 * i + 2]), ids.set(k, v));
    return v;
  };
  const T0: number[] = [], tag0: number[] = [];
  for (let t = 0; t < nT; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => vid(I[3 * t + k]));
    if (a !== b && b !== c && a !== c) (T0.push(a, b, c), tag0.push(faceOf[t]));
  }
  let L = Math.max(h, Math.sqrt(whole / (0.45 * 6000)));
  let cut = refine([...X], [...T0], L, 400000, [...tag0]);
  for (let k = 0; k < 6 && cut.T.length / 3 > 40000; k++) cut = refine([...X], [...T0], (L *= 1.4), 400000, [...tag0]);

  type Cut = { X: number[]; T: number[]; face: number[]; state: Uint8Array; th: Float64Array };
  const middle = (c: { X: number[]; T: number[] }, e: number): Vec3 => [0, 1, 2].map((q) => (c.X[3 * c.T[3 * e] + q] + c.X[3 * c.T[3 * e + 1] + q] + c.X[3 * c.T[3 * e + 2] + q]) / 3) as Vec3;
  const corner = (c: { X: number[]; T: number[] }, e: number, k: number): Vec3 => {
    const v = 3 * c.T[3 * e + k];
    return [c.X[v], c.X[v + 1], c.X[v + 2]];
  };
  const normal = (c: { X: number[]; T: number[] }, e: number) => {
    const n = cross(sub(corner(c, e, 1), corner(c, e, 0)), sub(corner(c, e, 2), corner(c, e, 0)));
    const l = len(n) || 1;
    return { n: [n[0] / l, n[1] / l, n[2] / l] as Vec3, a: l / 2 };
  };
  let now: Cut = { X: cut.X, T: cut.T, face: cut.tag!, state: new Uint8Array(cut.T.length / 3), th: new Float64Array(cut.T.length / 3) };
  for (let e = 0; e < now.face.length; e++) {
    const s = look(middle(now, e), normal(now, e).n, now.face[e]);
    ((now.state[e] = s.state), (now.th[e] = s.t));
  }

  /** The patches of one state on one face: their triangles, area, rim, and the walls' thickness beside them. */
  const patches = (c: Cut) => {
    const n = c.face.length;
    const by = new Map<string, number[]>();
    const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
    for (let e = 0; e < n; e++) for (let k = 0; k < 3; k++) {
      const q = key(c.T[3 * e + k], c.T[3 * e + ((k + 1) % 3)]);
      (by.get(q) ?? by.set(q, []).get(q)!).push(e);
    }
    const seen = new Uint8Array(n);
    const out: { list: number[]; area: number; rim: number; state: number; beside: number[] }[] = [];
    for (let s = 0; s < n; s++) {
      if (seen[s]) continue;
      seen[s] = 1;
      const list = [s];
      let area = 0, rim = 0;
      const beside: number[] = [];
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        area += normal(c, e).a;
        for (let k = 0; k < 3; k++) {
          let inner = false;
          for (const f of by.get(key(c.T[3 * e + k], c.T[3 * e + ((k + 1) % 3)]))!) {
            if (f === e || c.face[f] !== c.face[e]) continue;
            if (c.state[f] === c.state[e]) {
              inner = true;
              if (!seen[f]) ((seen[f] = 1), list.push(f));
            } else beside.push(f);
          }
          if (!inner) rim += len(sub(corner(c, e, k), corner(c, e, (k + 1) % 3)));
        }
      }
      out.push({ list, area, rim, state: c.state[s], beside });
    }
    return out;
  };
  const mid = (xs: number[]) => xs.sort((a, b) => a - b)[xs.length >> 1];
  // A wall narrower than a few times its thickness is a rib's end or a bar: no wall.
  for (const q of patches(now)) if (q.state === WALL) {
    const t = mid(q.list.map((e) => now.th[e]));
    if ((2 * q.area) / q.rim < 1.5 * t) for (const e of q.list) ((now.state[e] = THICK), (now.th[e] = 0));
  }
  if (!now.state.some((s) => s === WALL)) return null;
  let zone = zones(now.X, now.T, now.state, now.th, h);
  // Behind a wall's edge, and under a rib, there is no wall's far side: the strip there is the wall's still. (Triangle by
  // triangle - it may run on into a block's foot; then what is left of it and is only a strip.)
  for (let round = 0; round < 4; round++) {
   if (round) zone = zones(now.X, now.T, now.state, now.th, h);
   for (const q of patches(now)) {
    if (q.state !== THICK) continue;
    const walls = q.beside.filter((e) => now.state[e] !== THICK);
    if (!walls.length) continue;
    const t = mid(walls.map((e) => now.th[e]));
    const strip = round === 3 && (2 * q.area) / q.rim < 2.5 * t && (q.rim * q.rim) / q.area > 40;
    const to = walls.filter((e) => now.state[e] === WALL).length * 2 >= walls.length ? WALL : OTHER;
    for (const e of q.list) if (strip || zone.at(along(middle(now, e), normal(now, e).n, -1.25 * t))) ((now.state[e] = to), (now.th[e] = t));
   }
  }
  zone = zones(now.X, now.T, now.state, now.th, h);
  let thick = 0, wall = 0;
  for (let e = 0; e < now.face.length; e++) {
    const a = normal(now, e).a;
    if (now.state[e] === WALL) wall += a;
    if (now.state[e] === THICK) thick += a;
  }
  if (wall < 0.04 * whole || thick < 0.01 * whole) return null;
  // Where wall goes over into thick on one face: finer, twice over, so the wall is as long as it is.
  for (let round = 0; round < 2; round++) {
    const L2 = L / 2 ** (round + 1);
    const spots = new Map<string, Vec3[]>();
    const at = (p: Vec3) => p.map((v) => Math.floor(v / L)).join(",");
    for (const q of patches(now)) if (q.state === THICK) for (const e of q.beside) if (now.state[e] === WALL) {
      const m = middle(now, e);
      (spots.get(at(m)) ?? spots.set(at(m), []).get(at(m))!).push(m);
    }
    if (!spots.size) break;
    const close = (p: Vec3) => {
      const g = p.map((v) => Math.floor(v / L));
      for (let z = -1; z <= 1; z++) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++)
        for (const s of spots.get(`${g[0] + x},${g[1] + y},${g[2] + z}`) ?? []) if (len(sub(s, p)) < 1.6 * L2) return true;
      return false;
    };
    const next = refine([...now.X], [...now.T], (a, b) => (close([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]) ? L2 : Infinity), 60000, now.face.map((_, e) => e));
    const c: Cut = { X: next.X, T: next.T, face: next.tag!.map((e) => now.face[e]), state: Uint8Array.from(next.tag!, (e) => now.state[e]), th: Float64Array.from(next.tag!, (e) => now.th[e]) };
    for (let e = 0; e < c.face.length; e++) {
      if (c.state[e] === OTHER) continue;
      const m = middle(c, e);
      if (!close(m)) continue;
      const s = look(m, normal(c, e).n, c.face[e]);
      if (s.state === WALL && c.state[e] === THICK) ((c.state[e] = WALL), (c.th[e] = s.t));
      else if (s.state === THICK && c.state[e] === WALL && !zone.at(along(m, normal(c, e).n, -1.25 * c.th[e]))) ((c.state[e] = THICK), (c.th[e] = 0));
    }
    now = c;
    zone = zones(now.X, now.T, now.state, now.th, h);
  }
  const far = 4 * h + len([0, 1, 2].map((k) => { let a = Infinity, b = -Infinity; for (let i = k; i < P.length; i += 3) ((a = Math.min(a, P[i])), (b = Math.max(b, P[i]))); return b - a; }) as Vec3);
  /** Whether a place is inside the body. */
  const inside = (p: Vec3): boolean => {
    let votes = 0;
    for (const d of [[0.8017, 0.5345, 0.2673], [-0.3714, 0.7428, -0.5571]] as Vec3[]) {
      const l = len(d), u: Vec3 = [d[0] / l, d[1] / l, d[2] / l];
      const hit = grid.ray(p, u, far, (t) => Math.abs(dot(nrm[t], u)) > 1e-6);
      if (hit && dot(nrm[hit.tri], u) > 0) votes++;
    }
    return votes === 2;
  };
  return { ...now, zone, L, inside, normal: (e: number) => normal(now, e).n };
}

/** The kept walls' insides: which wall triangle a place is behind. */
function zones(X: number[], T: number[], state: Uint8Array, th: Float64Array, h: number) {
  const s = 2 * h;
  const cells = new Map<number, number[]>();
  const key = (x: number, y: number, z: number) => x + 65536 + 131072 * (y + 65536) + 131072 * 131072 * (z + 65536);
  const V = (e: number, k: number): Vec3 => [X[3 * T[3 * e + k]], X[3 * T[3 * e + k] + 1], X[3 * T[3 * e + k] + 2]];
  const n: (Vec3 | null)[] = [];
  for (let e = 0; e < state.length; e++) {
    if (state[e] !== WALL) {
      n.push(null);
      continue;
    }
    const p = [V(e, 0), V(e, 1), V(e, 2)];
    const c = cross(sub(p[1], p[0]), sub(p[2], p[0]));
    const l = len(c) || 1;
    const q: Vec3 = [c[0] / l, c[1] / l, c[2] / l];
    n.push(q);
    // (Its box, and as far inward as the wall is thick.)
    const lo = [0, 1, 2].map((a) => Math.floor((Math.min(p[0][a], p[1][a], p[2][a]) - Math.max(0, q[a]) * th[e] * 1.1 - 0.15 * th[e]) / s));
    const hi = [0, 1, 2].map((a) => Math.floor((Math.max(p[0][a], p[1][a], p[2][a]) + Math.max(0, -q[a]) * th[e] * 1.1 + 0.15 * th[e]) / s));
    for (let z = lo[2]; z <= hi[2]; z++) for (let y = lo[1]; y <= hi[1]; y++) for (let x = lo[0]; x <= hi[0]; x++) {
      const k = key(x, y, z);
      (cells.get(k) ?? cells.set(k, []).get(k)!).push(e);
    }
  }
  return {
    /** The wall triangle a place is behind (within the wall's thickness), null: none. `but`: not these. */
    at(p: Vec3, but?: (e: number) => boolean): { e: number; q: Vec3 } | null {
      let best: { e: number; q: Vec3 } | null = null, near = Infinity;
      for (const e of cells.get(key(Math.floor(p[0] / s), Math.floor(p[1] / s), Math.floor(p[2] / s))) ?? []) {
        if (but?.(e)) continue;
        const a = V(e, 0), m = n[e]!;
        const deep = -dot(sub(p, a), m);
        if (deep < -0.05 * th[e] || deep > 1.06 * th[e]) continue;
        const q = along(p, m, deep);
        const off = Math.sqrt(pointTri2(q, [a, V(e, 1), V(e, 2)]));
        if (off > 0.12 * th[e] || off + 1e-3 * deep >= near) continue;
        ((near = off + 1e-3 * deep), (best = { e, q }));
      }
      return best;
    },
  };
}

/** The walls' corners moved half a wall inward: to where each plane that meets there has its middle. */
function middles(X: number[], T: number[], state: Uint8Array, th: Float64Array): Float64Array {
  const out = Float64Array.from(X);
  const planes = new Map<number, { n: Vec3; t: number }[]>();
  for (let e = 0; e < state.length; e++) {
    if (state[e] !== WALL) continue;
    const p = [0, 1, 2].map((k) => [X[3 * T[3 * e + k]], X[3 * T[3 * e + k] + 1], X[3 * T[3 * e + k] + 2]] as Vec3);
    const c = cross(sub(p[1], p[0]), sub(p[2], p[0]));
    const l = len(c);
    if (!(l > 0)) continue;
    const n: Vec3 = [c[0] / l, c[1] / l, c[2] / l];
    for (let k = 0; k < 3; k++) {
      const list = planes.get(T[3 * e + k]) ?? planes.set(T[3 * e + k], []).get(T[3 * e + k])!;
      const same = list.find((q) => dot(q.n, n) > 0.999);
      if (same) same.t = Math.min(same.t, th[e]);
      else list.push({ n, t: th[e] });
    }
  }
  for (const [v, list] of planes) {
    // The shortest move that takes it t/2 behind each of them (least squares, a round or two of projections).
    const x: Vec3 = [0, 0, 0];
    for (let round = 0; round < 40; round++) for (const { n, t } of list) {
      const k = -t / 2 - dot(x, n);
      for (let a = 0; a < 3; a++) x[a] += k * n[a];
    }
    const l = len(x), most = Math.max(...list.map((q) => q.t));
    if (!(l <= 1.2 * most)) continue;
    for (let a = 0; a < 3; a++) out[3 * v + a] += x[a];
  }
  return out;
}

/** Where a place lies in a triangle: its corners' shares. */
function shares(p: Vec3, a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const u = sub(b, a), v = sub(c, a), w = sub(p, a);
  const uu = dot(u, u), uv = dot(u, v), vv = dot(v, v), wu = dot(w, u), wv = dot(w, v);
  const d = uu * vv - uv * uv || 1;
  const s = (vv * wu - uv * wv) / d, t = (uu * wv - uv * wu) / d;
  return [1 - s - t, s, t];
}

/**
 * The body solved as walls and bricks together; null when it is not such a part, or the walls and the bricks do not
 * come together (bricks alone then). `points`: where to say the result; `core`: hollow, as in solveShell.
 */
export function solveMixed(input: FeaInput, faceOf: ArrayLike<number>, more: { points?: ArrayLike<number>; core?: { wall: number; soft: number } } = {}): MixedResult | null {
  const { positions: P, indices: I, material: mat } = input;
  const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) ((lo[i % 3] = Math.min(lo[i % 3], P[i])), (hi[i % 3] = Math.max(hi[i % 3], P[i])));
  let volume = 0;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [3 * I[t], 3 * I[t + 1], 3 * I[t + 2]];
    volume += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6;
  }
  volume = Math.abs(volume);
  if (!(volume > 1e-9)) return null;
  const h0 = Math.cbrt(volume / Math.max(200, input.cells ?? 12000));
  const surf = sortSurface(input, faceOf, h0);
  if (!surf) return null;
  input.progress?.(0.05);
  const { X, T, state, th, zone, inside } = surf;
  const V = (v: number): Vec3 => [X[3 * v], X[3 * v + 1], X[3 * v + 2]];

  // ---- the bricks: each block of the grid by how much of it is inside the body and in no wall (3 × 3 × 3 looks)
  const N = [0, 1, 2].map((k) => Math.max(1, Math.round((hi[k] - lo[k]) / h0)));
  const h = [0, 1, 2].map((k) => (hi[k] - lo[k]) / N[k]) as Vec3;
  const SUB = 3;
  const rows = new Map<number, number[]>();
  const [my, mz] = [N[1] * SUB, N[2] * SUB];
  const [dy, dz] = [h[1] / SUB, h[2] / SUB];
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [3 * I[t], 3 * I[t + 1], 3 * I[t + 2]];
    const [oy, oz] = [lo[1] + dy * 0.4987, lo[2] + dz * 0.5019];
    const det = (P[b + 1] - P[a + 1]) * (P[c + 2] - P[a + 2]) - (P[c + 1] - P[a + 1]) * (P[b + 2] - P[a + 2]);
    if (Math.abs(det) < 1e-14) continue;
    const j0 = Math.max(0, Math.ceil((Math.min(P[a + 1], P[b + 1], P[c + 1]) - oy) / dy)), j1 = Math.min(my - 1, Math.floor((Math.max(P[a + 1], P[b + 1], P[c + 1]) - oy) / dy));
    const k0 = Math.max(0, Math.ceil((Math.min(P[a + 2], P[b + 2], P[c + 2]) - oz) / dz)), k1 = Math.min(mz - 1, Math.floor((Math.max(P[a + 2], P[b + 2], P[c + 2]) - oz) / dz));
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) {
      const [py, pz] = [oy + j * dy - P[a + 1], oz + k * dz - P[a + 2]];
      const u = (py * (P[c + 2] - P[a + 2]) - pz * (P[c + 1] - P[a + 1])) / det;
      const v = (pz * (P[b + 1] - P[a + 1]) - py * (P[b + 2] - P[a + 2])) / det;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const r = k * my + j;
      (rows.get(r) ?? rows.set(r, []).get(r)!).push(P[a] + u * (P[b] - P[a]) + v * (P[c] - P[a]));
    }
  }
  const fill = new Map<number, number>();
  const at = (i: number, j: number, k: number) => (k * N[1] + j) * N[0] + i;
  for (const [r, list] of rows) {
    const j = r % my, k = Math.floor(r / my);
    const [y, z] = [lo[1] + (j + 0.4987) * dy, lo[2] + (k + 0.5019) * dz];
    list.sort((a, b) => a - b);
    for (let q = 0; q + 1 < list.length; q += 2) {
      const i0 = Math.max(0, Math.ceil(((list[q] - lo[0]) / h[0]) * SUB - 0.5)), i1 = Math.min(N[0] * SUB - 1, Math.floor(((list[q + 1] - lo[0]) / h[0]) * SUB - 0.5));
      for (let i = i0; i <= i1; i++) {
        if (zone.at([lo[0] + ((i + 0.5) * h[0]) / SUB, y, z])) continue;
        const e = at(Math.floor(i / SUB), Math.floor(j / SUB), Math.floor(k / SUB));
        fill.set(e, (fill.get(e) ?? 0) + 1 / 27);
      }
    }
  }
  input.progress?.(0.1);
  // Lumps of bricks: crumbs (a fillet's rest between two walls) left out.
  let blocks = [...fill].filter(([, f]) => f >= 0.1).map(([e]) => e).sort((a, b) => a - b);
  const lumpOf = new Map<number, number>();
  const lumps: number[] = [];
  {
    const has = new Set(blocks);
    for (const e of blocks) {
      if (lumpOf.has(e)) continue;
      const id = lumps.length, list = [e];
      lumpOf.set(e, id);
      let vol = 0;
      for (let q = 0; q < list.length; q++) {
        vol += fill.get(list[q])!;
        const [i, j, k] = [list[q] % N[0], Math.floor(list[q] / N[0]) % N[1], Math.floor(list[q] / (N[0] * N[1]))];
        for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
          if (i + a < 0 || j + b < 0 || k + c < 0 || i + a >= N[0] || j + b >= N[1] || k + c >= N[2]) continue;
          const f = at(i + a, j + b, k + c);
          if (has.has(f) && !lumpOf.has(f)) (lumpOf.set(f, id), list.push(f));
        }
      }
      lumps.push(vol);
    }
    blocks = blocks.filter((e) => lumps[lumpOf.get(e)!] >= 6);
  }
  if (!blocks.length) return null;
  const node = new Map<number, number>();
  const spot: number[] = [];
  const C = new Int32Array(8 * blocks.length);
  const ofBlock = new Map<number, number>();
  blocks.forEach((e, n) => {
    ofBlock.set(e, n);
    const [i, j, k] = [e % N[0], Math.floor(e / N[0]) % N[1], Math.floor(e / (N[0] * N[1]))];
    for (let q = 0; q < 8; q++) {
      const [a, b, c] = [i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2)];
      const id = (c * (N[1] + 1) + b) * (N[0] + 1) + a;
      let v = node.get(id);
      if (v === undefined) (node.set(id, (v = spot.length / 3)), spot.push(lo[0] + a * h[0], lo[1] + b * h[1], lo[2] + c * h[2]));
      C[8 * n + q] = v;
    }
  });
  const nb = spot.length / 3;
  const stiff = Float64Array.from(blocks, (e) => mat.E * Math.min(1, fill.get(e)!));
  if (more.core) {
    // How deep each brick lies under the skin, layer by layer (as in ../strength/solve.ts).
    const step = Math.cbrt(h[0] * h[1] * h[2]);
    const deep = new Map<number, number>();
    const near = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    const beside = (e: number) => {
      const [i, j, k] = [e % N[0], Math.floor(e / N[0]) % N[1], Math.floor(e / (N[0] * N[1]))];
      return near.map(([a, b, c]) => (i + a < 0 || j + b < 0 || k + c < 0 || i + a >= N[0] || j + b >= N[1] || k + c >= N[2] ? -1 : at(i + a, j + b, k + c)));
    };
    let front = blocks.filter((e) => fill.get(e)! < 0.99 || beside(e).some((f) => (fill.get(f) ?? 0) < 0.5));
    for (const e of front) deep.set(e, 0);
    for (let d = 1; front.length; d++) {
      const next: number[] = [];
      for (const e of front) for (const f of beside(e)) if (ofBlock.has(f) && !deep.has(f)) (deep.set(f, d), next.push(f));
      front = next;
    }
    blocks.forEach((e, n) => {
      const wall = Math.min(1, Math.max(0, (more.core!.wall - (deep.get(e) ?? 99) * step) / step));
      stiff[n] *= wall + (1 - wall) * more.core!.soft;
    });
  }
  /** The nearest brick to a place, looked for up to two away. */
  const brickAt = (p: Vec3): { n: number; d: number } | null => {
    const c = [0, 1, 2].map((a) => Math.min(N[a] - 1, Math.max(0, Math.floor((p[a] - lo[a]) / h[a]))));
    let best: { n: number; d: number } | null = null;
    for (let r = 0; r <= 2 && !best; r++)
      for (let k = c[2] - r; k <= c[2] + r; k++) for (let j = c[1] - r; j <= c[1] + r; j++) for (let i = c[0] - r; i <= c[0] + r; i++) {
        if (i < 0 || j < 0 || k < 0 || i >= N[0] || j >= N[1] || k >= N[2]) continue;
        const n = ofBlock.get(at(i, j, k));
        if (n === undefined) continue;
        const d = Math.hypot(...[i, j, k].map((v, a) => Math.max(0, lo[a] + v * h[a] - p[a], p[a] - lo[a] - (v + 1) * h[a]))) + 1e-3 * (1 - fill.get(blocks[n])!) * h[0];
        if (!best || d < best.d) best = { n, d };
      }
    return best;
  };
  /** A place in a brick, 0 to 1 each way (past that too: straight on). */
  const within = (n: number, p: Vec3): Vec3 => [0, 1, 2].map((a) => (p[a] - spot[3 * C[8 * n] + a]) / h[a]) as Vec3;
  const share = (s: Vec3, q: number) => (q & 1 ? s[0] : 1 - s[0]) * (q & 2 ? s[1] : 1 - s[1]) * (q & 4 ? s[2] : 1 - s[2]);
  /** How the bricks move at a place, straight on past their edge: each corner's share. */
  const moves = (n: number, p: Vec3, k: number, to: Map<number, number>) => {
    const s = within(n, p);
    for (let q = 0; q < 8; q++) to.set(C[8 * n + q], (to.get(C[8 * n + q]) ?? 0) + k * share(s, q));
  };
  /** The slope of the bricks' moves along an axis at a place: from a brick before it to a brick past it (a pull on one
   *  spot makes a dent there, alike to both sides: no turn), or one way where there are none. */
  const slopeAt = (n: number, p: Vec3, a: number): Map<number, number> => {
    const out = new Map<number, number>();
    const ends = [-1, 1].map((sign) => {
      const e = along(p, [0, 1, 2].map((k) => (k === a ? sign : 0)) as Vec3, h[a]);
      const c = e.map((x, k) => Math.floor((x - lo[k]) / h[k]));
      const m = c.every((x, k) => x >= 0 && x < N[k]) ? ofBlock.get(at(c[0], c[1], c[2])) : undefined;
      return m === undefined ? { n, p, on: 0 } : { n: m, p: e, on: 1 };
    });
    // (Neither side: the brick's own slope.)
    if (!ends[0].on && !ends[1].on) ends[1] = { n, p: along(p, [0, 1, 2].map((k) => (k === a ? 1 : 0)) as Vec3, h[a]), on: 1 };
    const d = h[a] * (ends[0].on + ends[1].on);
    moves(ends[1].n, ends[1].p, 1 / d, out);
    moves(ends[0].n, ends[0].p, -1 / d, out);
    return out;
  };

  // ---- the walls: their triangles and corners, each moved to the middle of the wall
  const nn = X.length / 3;
  const mids3 = middles(X, T, state, th);
  const Mid = (v: number): Vec3 => [mids3[3 * v], mids3[3 * v + 1], mids3[3 * v + 2]];
  const elems: number[] = [];
  const frames: Frame[] = [];
  for (let e = 0; e < state.length; e++) {
    if (state[e] !== WALL) continue;
    const fr = frameOf(Mid(T[3 * e]), Mid(T[3 * e + 1]), Mid(T[3 * e + 2]));
    if (fr.area > 1e-14) (elems.push(e), frames.push(fr));
  }
  const used = new Uint8Array(nn);
  for (const e of elems) for (let k = 0; k < 3; k++) used[T[3 * e + k]] = 1;
  // The rims, and what each goes over into.
  const sides = new Map<string, { e: number; k: number; n: number }>();
  for (const e of elems) for (let k = 0; k < 3; k++) {
    const a = T[3 * e + k], b = T[3 * e + ((k + 1) % 3)];
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    const s = sides.get(key);
    if (s) s.n++;
    else sides.set(key, { e, k, n: 1 });
  }
  type Tie = { brick: number } | { wall: number; q: Vec3 };
  const tie = new Map<number, Tie>();
  let bare = 0;
  for (const { e, k, n } of sides.values()) {
    if (n !== 1) continue;
    const a = V(T[3 * e + k]), b = V(T[3 * e + ((k + 1) % 3)]);
    const m = surf.normal(e);
    const ab = sub(b, a), l = len(ab) || 1;
    // (Out of the triangle, in its plane.)
    const out = cross([ab[0] / l, ab[1] / l, ab[2] / l], m);
    const step = along(along([0, 0, 0], m, -th[e] / 2), out, 0.35 * th[e]);
    const c: Vec3 = [(a[0] + b[0]) / 2 + step[0], (a[1] + b[1]) / 2 + step[1], (a[2] + b[2]) / 2 + step[2]];
    const mine = (f: number) => [0, 1, 2].some((i) => [0, 1, 2].some((j) => T[3 * f + i] === T[3 * e + j]));
    const other = zone.at(c, mine);
    if (!other && !inside(c)) continue;
    for (const v of [T[3 * e + k], T[3 * e + ((k + 1) % 3)]]) {
      const had = tie.get(v);
      if (had && "brick" in had) continue;
      const p = V(v);
      if (!other) {
        const near = brickAt(p);
        if (near && near.d <= 1.5 * h0) {
          tie.set(v, { brick: near.n });
          continue;
        }
      }
      if (had) continue;
      const wall = zone.at(along(p, step, 1), (f) => [0, 1, 2].some((i) => T[3 * f + i] === v)) ?? (other && { e: other.e, q: other.q });
      if (wall) tie.set(v, { wall: wall.e, q: wall.q });
      else bare++;
    }
  }
  if (bare > 0.2 * tie.size + 4) return null;

  // Each number of a wall's corner by the free ones: its own, or a brick's corners', or another wall's.
  // (Bricks' numbers first, 3 a corner; then the walls', 6 a corner.)
  const B = 3 * nb;
  type Sum = { d: number; w: number }[];
  const sums = new Map<number, Sum[]>();
  const open = new Set<number>();
  const by = (v: number): Sum[] => {
    const had = sums.get(v);
    if (had) return had;
    const t = open.has(v) ? undefined : tie.get(v);
    let out: Sum[];
    if (!t) {
      out = [0, 1, 2, 3, 4, 5].map((c) => [{ d: B + 6 * v + c, w: 1 }]);
      if (open.has(v)) return out;
    } else if ("brick" in t) {
      const p = Mid(v);
      const u = new Map<number, number>();
      moves(t.brick, p, 1, u);
      out = [0, 1, 2].map((a) => [...u].map(([c, w]) => ({ d: 3 * c + a, w })));
      // Turned by half the curl.
      const g = [0, 1, 2].map((a) => slopeAt(t.brick, p, a));
      for (let a = 0; a < 3; a++) {
        const [i, j] = [(a + 1) % 3, (a + 2) % 3];
        out.push([...[...g[i]].map(([c, w]) => ({ d: 3 * c + j, w: w / 2 })), ...[...g[j]].map(([c, w]) => ({ d: 3 * c + i, w: -w / 2 }))]);
      }
    } else {
      open.add(v);
      const c = [0, 1, 2].map((k) => T[3 * t.wall + k]);
      const w = shares(t.q, V(c[0]), V(c[1]), V(c[2]));
      const to = c.reduce((m, q, k) => along(m, Mid(q), w[k]), [0, 0, 0] as Vec3);
      const r = sub(Mid(v), to);
      const S = c.map(by);
      const add = (to: Sum, from: Sum, k: number) => from.forEach((x) => to.push({ d: x.d, w: x.w * k }));
      out = [[], [], [], [], [], []];
      for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) {
        const [i, j] = [(a + 1) % 3, (a + 2) % 3];
        add(out[a], S[k][a], w[k]);
        // u + θ × r
        add(out[a], S[k][3 + i], w[k] * r[j]);
        add(out[a], S[k][3 + j], -w[k] * r[i]);
        add(out[3 + a], S[k][3 + a], w[k]);
      }
      open.delete(v);
      out = out.map((s) => {
        const m = new Map<number, number>();
        for (const x of s) m.set(x.d, (m.get(x.d) ?? 0) + x.w);
        return [...m].map(([d, w]) => ({ d, w }));
      });
    }
    sums.set(v, out);
    return out;
  };

  // ---- held and loaded: places spread over the faces, each to the wall or the brick behind it
  const fixedB = new Uint8Array(nb), fixedW = new Uint8Array(nn);
  const touchB = new Uint8Array(nb), touchW = new Uint8Array(nn);
  const over = (tris: ArrayLike<number>, fn: (p: Vec3, n: Vec3, area: number) => void) => {
    const fine = (Math.min(...h) * 0.7) ** 2;
    for (let o = 0; o + 8 < tris.length; o += 9) {
      const a: Vec3 = [tris[o], tris[o + 1], tris[o + 2]], u = sub([tris[o + 3], tris[o + 4], tris[o + 5]], a), v = sub([tris[o + 6], tris[o + 7], tris[o + 8]], a);
      const c = cross(u, v), l = len(c);
      if (!(l > 0)) continue;
      const m = Math.max(1, Math.min(160, Math.ceil(Math.sqrt(l / 2 / fine))));
      const n: Vec3 = [c[0] / l, c[1] / l, c[2] / l];
      for (let i = 0; i < m; i++) for (let k = 0; k < m - i; k++) {
        const put = (s: number, r: number) => fn(along(along(a, u, s), v, r), n, l / 2 / (m * m));
        put((i + 1 / 3) / m, (k + 1 / 3) / m);
        if (k < m - i - 1) put((i + 2 / 3) / m, (k + 2 / 3) / m);
      }
    }
  };
  const hair = 1e-3 * h0;
  let held = 0;
  over(input.fixed, (p, n) => {
    if (zone.at(along(p, n, -hair))) return;
    const b = brickAt(p);
    if (!b || b.d > 0.6 * h0) return;
    for (let q = 0; q < 8; q++) {
      const v = C[8 * b.n + q];
      if ([0, 1, 2].every((a) => Math.abs(spot[3 * v + a] - p[a]) <= 0.75 * h[a])) ((fixedB[v] = 1), (touchB[v] = 1), held++);
    }
  });
  {
    // A wall's corners within its thickness of the held face.
    const tn = new Float64Array(nn);
    for (const e of elems) for (let k = 0; k < 3; k++) tn[T[3 * e + k]] = Math.max(tn[T[3 * e + k]], th[e]);
    const cells = new Map<string, number[]>();
    const s = Math.max(surf.L, 2 * h0);
    for (let v = 0; v < nn; v++) if (used[v]) {
      const k = V(v).map((x) => Math.floor(x / s)).join(",");
      (cells.get(k) ?? cells.set(k, []).get(k)!).push(v);
    }
    const F = input.fixed;
    for (let o = 0; o + 8 < F.length; o += 9) {
      const p = [0, 1, 2].map((k) => [F[o + 3 * k], F[o + 3 * k + 1], F[o + 3 * k + 2]] as Vec3);
      const a = [0, 1, 2].map((c) => Math.floor((Math.min(p[0][c], p[1][c], p[2][c]) - 2 * h0) / s)), b = [0, 1, 2].map((c) => Math.floor((Math.max(p[0][c], p[1][c], p[2][c]) + 2 * h0) / s));
      for (let z = a[2]; z <= b[2]; z++) for (let y = a[1]; y <= b[1]; y++) for (let x = a[0]; x <= b[0]; x++)
        for (const v of cells.get(`${x},${y},${z}`) ?? []) if (!fixedW[v] && !tie.has(v) && pointTri2(V(v), p) <= (1.05 * tn[v]) ** 2) ((fixedW[v] = 1), (touchW[v] = 1), held++);
    }
  }
  if (!held) throw new Error("Hold at least one face fixed");
  const All = B + 6 * nn;
  const f = new Float64Array(All);
  const loadedB = new Set<number>(), loadedW = new Set<number>();
  for (const load of input.loads) {
    let put = 0;
    const part = new Map<number, number>();
    const give = (s: Sum, w: number) => s.forEach((x) => part.set(x.d, (part.get(x.d) ?? 0) + x.w * w));
    const pushes: { sums: Sum[]; w: number }[] = [];
    over(load.tris, (p, n, area) => {
      const wall = zone.at(along(p, n, -hair));
      if (wall) {
        const c = [0, 1, 2].map((k) => T[3 * wall.e + k]);
        const w = shares(wall.q, V(c[0]), V(c[1]), V(c[2]));
        c.forEach((v, k) => (pushes.push({ sums: by(v), w: w[k] * area }), loadedW.add(v), (touchW[v] = 1)));
      } else {
        const b = brickAt(p);
        if (!b || b.d > 1.5 * h0) return;
        const s = within(b.n, p).map((x) => Math.min(1, Math.max(0, x))) as Vec3;
        for (let q = 0; q < 8; q++) {
          const v = C[8 * b.n + q], w = share(s, q) * area;
          if (!(w > 0)) continue;
          pushes.push({ sums: [0, 1, 2].map((a) => [{ d: 3 * v + a, w: 1 }]), w });
          (loadedB.add(v), (touchB[v] = 1));
        }
      }
      put += area;
    });
    if (!(put > 0)) throw new Error("A loaded face is not part of the body held");
    for (const { sums: s, w } of pushes) for (let a = 0; a < 3; a++) give(s[a], (load.force[a] * w) / put);
    for (const [d, w] of part) f[d] += w;
  }

  // ---- what hangs together with something held: walls and bricks alike
  const root = new Int32Array(nb + nn).map((_, i) => i);
  const find = (i: number) => {
    while (root[i] !== i) ((root[i] = root[root[i]]), (i = root[i]));
    return i;
  };
  const join = (a: number, b: number) => (root[find(a)] = find(b));
  for (let n = 0; n < blocks.length; n++) for (let q = 1; q < 8; q++) join(C[8 * n + q], C[8 * n]);
  for (const e of elems) for (let k = 1; k < 3; k++) join(nb + T[3 * e + k], nb + T[3 * e]);
  for (const [v, t] of tie) join(nb + v, "brick" in t ? C[8 * t.brick] : nb + T[3 * t.wall]);
  const good = new Set<number>();
  for (let v = 0; v < nb; v++) if (fixedB[v]) good.add(find(v));
  for (let v = 0; v < nn; v++) if (fixedW[v]) good.add(find(nb + v));
  const heldB = (v: number) => good.has(find(v)), heldW = (v: number) => good.has(find(nb + v));
  // (A lump of bricks that nothing joins, though it stands on a wall: not understood here.)
  let lost = 0;
  blocks.forEach((_, n) => !heldB(C[8 * n]) && lost++);
  let lostWalls = 0;
  elems.forEach((e, i) => !heldW(T[3 * e]) && (lostWalls += frames[i].area));
  const wallArea = frames.reduce((s, x) => s + x.area, 0);
  if ([...loadedB].some((v) => !heldB(v)) || [...loadedW].some((v) => !heldW(v)) || lost > 0.01 * blocks.length || lostWalls > 0.01 * wallArea) return null;
  const live: number[] = [];
  elems.forEach((e, i) => heldW(T[3 * e]) && live.push(i));

  // ---- the walls' numbers worked out directly
  const freeW = new Uint8Array(nn);
  for (const i of live) for (let k = 0; k < 3; k++) {
    const v = T[3 * elems[i] + k];
    if (!fixedW[v] && !tie.has(v)) freeW[v] = 1;
  }
  // (Through a tie to another wall a triangle also touches corners not its own.)
  const nbr: Set<number>[] = Array.from({ length: nn }, () => new Set<number>());
  for (const i of live) {
    const s = new Set<number>();
    for (let k = 0; k < 3; k++) {
      const v = T[3 * elems[i] + k];
      if (!tie.has(v)) s.add(v);
      else for (const x of by(v).flat()) if (x.d >= B) s.add(Math.floor((x.d - B) / 6));
    }
    const list = [...s].filter((v) => freeW[v]);
    for (const a of list) for (const b of list) nbr[a].add(b);
  }
  const free: number[] = [];
  for (let v = 0; v < nn; v++) if (freeW[v]) free.push(v);
  const { order, fronts } = dissect(X, nbr, free);
  const M = 6 * order.length;
  const id = new Int32Array(6 * nn).fill(-1);
  order.forEach((v, i) => { for (let c = 0; c < 6; c++) id[6 * v + c] = 6 * i + c; });
  const ss: Map<number, number>[] = Array.from({ length: M }, () => new Map());
  const sb: (Map<number, number> | undefined)[] = Array.from({ length: M }, () => undefined);
  const bb = new Map<number, Map<number, number>>();
  const maskB = new Uint8Array(B);
  for (let v = 0; v < nb; v++) if (!fixedB[v] && heldB(v)) maskB[3 * v] = maskB[3 * v + 1] = maskB[3 * v + 2] = 1;
  // Hollow walls: a skin each side and the inside so much softer.
  const parts = (t: number) => {
    const hollow = more.core ? Math.max(0, 1 - (2 * more.core.wall) / t) : 0;
    const thin = hollow > 0 ? 1 - more.core!.soft : 0;
    return { stretch: 1 - thin * hollow, bend: 1 - thin * hollow ** 3 };
  };
  for (const i of live) {
    const e = elems[i], t = th[e], { stretch, bend } = parts(t);
    const K = worldStiffness(frames[i], mat.E * stretch, mat.nu, t, mat.E * bend);
    const S = [0, 1, 2].flatMap((k) => by(T[3 * e + k]));
    // Each of the 18 by free walls' numbers and free bricks' ones.
    const W: { r: number; w: number }[][] = [], Q: { r: number; w: number }[][] = [];
    for (const s of S) {
      const w: { r: number; w: number }[] = [], q: { r: number; w: number }[] = [];
      for (const x of s) {
        if (x.d >= B) (id[x.d - B] >= 0) && w.push({ r: id[x.d - B], w: x.w });
        else if (maskB[x.d]) q.push({ r: x.d, w: x.w });
      }
      (W.push(w), Q.push(q));
    }
    for (let a = 0; a < 18; a++) for (let b = 0; b < 18; b++) {
      const k = K[18 * a + b];
      if (!k) continue;
      for (const p of W[a]) {
        for (const q of W[b]) if (q.r <= p.r) ss[p.r].set(q.r, (ss[p.r].get(q.r) ?? 0) + k * p.w * q.w);
        for (const q of Q[b]) {
          const m = (sb[p.r] ??= new Map());
          m.set(q.r, (m.get(q.r) ?? 0) + k * p.w * q.w);
        }
      }
      for (const p of Q[a]) for (const q of Q[b]) {
        const m = bb.get(p.r) ?? bb.set(p.r, new Map()).get(p.r)!;
        m.set(q.r, (m.get(q.r) ?? 0) + k * p.w * q.w);
      }
    }
  }
  const sparse = (list: (Map<number, number> | undefined)[], sorted: boolean) => {
    const start = new Int32Array(list.length + 1);
    list.forEach((m, r) => (start[r + 1] = start[r] + (m?.size ?? 0)));
    const col = new Int32Array(start[list.length]), val = new Float64Array(col.length);
    list.forEach((m, r) => {
      if (!m) return;
      const c = [...m.keys()];
      if (sorted) c.sort((x, y) => x - y);
      c.forEach((k, i) => ((col[start[r] + i] = k), (val[start[r] + i] = m.get(k)!)));
    });
    return { start, col, val };
  };
  const Kss = sparse(ss, true);
  const Ksb = sparse(sb, false);
  const bbRows = [...bb.keys()];
  const Kbb = sparse(bbRows.map((r) => bb.get(r)), false);
  const sc = new Float64Array(M);
  for (let r = 0; r < M; r++) {
    const d = Kss.val[Kss.start[r + 1] - 1];
    sc[r] = d > 0 ? 1 / Math.sqrt(d) : 1;
  }
  for (let r = 0; r < M; r++) for (let q = Kss.start[r]; q < Kss.start[r + 1]; q++) Kss.val[q] *= sc[r] * sc[Kss.col[q]];
  const direct = M ? cholesky(M, Kss.start, Kss.col, Kss.val, fronts.map((x) => ({ ...x, from: 6 * x.from, to: 6 * x.to })), (q) => input.progress?.(0.1 + 0.3 * q)) : () => {};
  if (!direct) return null;
  const t1 = new Float64Array(M), t2 = new Float64Array(M);
  /** y = Kss⁻¹ (Ksb x) */
  const solveW = (r: Float64Array, y: Float64Array) => {
    for (let i = 0; i < M; i++) t1[i] = r[i] * sc[i];
    direct(t1, t2);
    for (let i = 0; i < M; i++) y[i] = t2[i] * sc[i];
  };

  // ---- the bricks, with the walls folded in
  const { K: Kb, S: Sb } = blockOf(h, mat.nu);
  const ue = new Float64Array(24), fe = new Float64Array(24);
  const wr = new Float64Array(M), wy = new Float64Array(M);
  const times = (x: Float64Array, out: Float64Array) => {
    out.fill(0);
    for (let n = 0; n < blocks.length; n++) {
      for (let q = 0; q < 8; q++) {
        const v = 3 * C[8 * n + q];
        ((ue[3 * q] = x[v]), (ue[3 * q + 1] = x[v + 1]), (ue[3 * q + 2] = x[v + 2]));
      }
      fe.fill(0);
      for (let k = 0; k < 24; k++) {
        const w = ue[k];
        if (w) for (let i = 0; i < 24; i++) fe[i] += Kb[24 * k + i] * w;
      }
      const E = stiff[n];
      for (let q = 0; q < 8; q++) {
        const v = 3 * C[8 * n + q];
        ((out[v] += E * fe[3 * q]), (out[v + 1] += E * fe[3 * q + 1]), (out[v + 2] += E * fe[3 * q + 2]));
      }
    }
    bbRows.forEach((r, i) => { for (let q = Kbb.start[i]; q < Kbb.start[i + 1]; q++) out[r] += Kbb.val[q] * x[Kbb.col[q]]; });
    if (Ksb.col.length) {
      for (let r = 0; r < M; r++) {
        let s = 0;
        for (let q = Ksb.start[r]; q < Ksb.start[r + 1]; q++) s += Ksb.val[q] * x[Ksb.col[q]];
        wr[r] = s;
      }
      solveW(wr, wy);
      for (let r = 0; r < M; r++) for (let q = Ksb.start[r]; q < Ksb.start[r + 1]; q++) out[Ksb.col[q]] -= Ksb.val[q] * wy[r];
    }
    for (let d = 0; d < B; d++) if (!maskB[d]) out[d] = 0;
  };
  const diag = new Float64Array(B);
  for (let n = 0; n < blocks.length; n++) for (let i = 0; i < 24; i++) diag[3 * C[8 * n + ((i / 3) | 0)] + (i % 3)] += stiff[n] * Kb[25 * i];
  // (What bricks bring only: the walls' own hold on a corner is mostly given back through the walls.)
  // A coarse picture beside it: the bricks' corners in lumps, each moving and turning as one.
  const lump = new Int32Array(nb).fill(-1);
  const mids: number[] = [];
  {
    let side = Math.max(2, Math.cbrt(nb / 30));
    for (;;) {
      const names = new Map<number, number>();
      const sum: number[] = [];
      lump.fill(-1);
      for (let v = 0; v < nb; v++) {
        if (!maskB[3 * v]) continue;
        const g = [0, 1, 2].map((a) => Math.floor((spot[3 * v + a] - lo[a]) / (h[a] * side) + 1e-9));
        const k = (g[2] * 1024 + g[1]) * 1024 + g[0];
        let i = names.get(k);
        if (i === undefined) (names.set(k, (i = names.size)), sum.push(0, 0, 0, 0));
        lump[v] = i;
        for (let a = 0; a < 3; a++) sum[4 * i + a] += spot[3 * v + a];
        sum[4 * i + 3]++;
      }
      if (names.size <= 40) {
        for (let i = 0; i < names.size; i++) for (let a = 0; a < 3; a++) mids.push(sum[4 * i + a] / sum[4 * i + 3]);
        break;
      }
      side *= 1.15;
    }
  }
  const m6 = 2 * mids.length;
  const reach = Math.max(...[0, 1, 2].map((k) => hi[k] - lo[k])) / 4;
  const spread = (c: Float64Array, out: Float64Array, add: boolean) => {
    for (let v = 0; v < nb; v++) {
      const l = lump[v];
      if (l < 0) continue;
      const r = [0, 1, 2].map((a) => (spot[3 * v + a] - mids[3 * l + a]) / reach);
      for (let a = 0; a < 3; a++) {
        const [i, j] = [(a + 1) % 3, (a + 2) % 3];
        const x = c[6 * l + a] + c[6 * l + 3 + i] * r[j] - c[6 * l + 3 + j] * r[i];
        out[3 * v + a] = add ? out[3 * v + a] + x : x;
      }
    }
  };
  const gather = (x: Float64Array, c: Float64Array) => {
    c.fill(0);
    for (let v = 0; v < nb; v++) {
      const l = lump[v];
      if (l < 0) continue;
      const r = [0, 1, 2].map((a) => (spot[3 * v + a] - mids[3 * l + a]) / reach);
      for (let a = 0; a < 3; a++) {
        const [i, j] = [(a + 1) % 3, (a + 2) % 3], y = x[3 * v + a];
        c[6 * l + a] += y;
        c[6 * l + 3 + i] += r[j] * y;
        c[6 * l + 3 + j] -= r[i] * y;
      }
    }
  };
  // The lumps' own stiffness, the walls between them included: one go of the whole per number.
  const A = new Float64Array(m6 * m6);
  {
    const c = new Float64Array(m6), x = new Float64Array(B), y = new Float64Array(B), g = new Float64Array(m6);
    for (let i = 0; i < m6; i++) {
      (c.fill(0), (c[i] = 1), x.fill(0));
      spread(c, x, false);
      times(x, y);
      gather(y, g);
      for (let j = 0; j < m6; j++) A[j * m6 + i] = g[j];
      if (i % 40 === 0) input.progress?.(0.4 + (0.15 * i) / m6);
    }
    let top = 0;
    for (let i = 0; i < m6; i++) top = Math.max(top, A[i * m6 + i]);
    for (let k = 0; k < m6; k++) {
      let d = A[k * m6 + k] * (1 + 1e-9) + top * 1e-13;
      for (let j = 0; j < k; j++) d -= A[k * m6 + j] ** 2;
      d = Math.sqrt(Math.max(d, top * 1e-13));
      A[k * m6 + k] = d;
      for (let i = k + 1; i < m6; i++) {
        let s = (A[i * m6 + k] + A[k * m6 + i]) / 2;
        for (let j = 0; j < k; j++) s -= A[i * m6 + j] * A[k * m6 + j];
        A[i * m6 + k] = s / d;
      }
    }
  }
  const cg = new Float64Array(m6);
  const eased = (r: Float64Array, z: Float64Array) => {
    gather(r, cg);
    for (let i = 0; i < m6; i++) {
      let s = cg[i];
      for (let j = 0; j < i; j++) s -= A[i * m6 + j] * cg[j];
      cg[i] = s / A[i * m6 + i];
    }
    for (let i = m6 - 1; i >= 0; i--) {
      let s = cg[i];
      for (let j = i + 1; j < m6; j++) s -= A[j * m6 + i] * cg[j];
      cg[i] = s / A[i * m6 + i];
    }
    for (let d = 0; d < B; d++) z[d] = maskB[d] && diag[d] > 0 ? r[d] / diag[d] : 0;
    spread(cg, z, true);
  };
  // f_b − Kbs Kss⁻¹ f_s
  const fw = new Float64Array(M), yw = new Float64Array(M);
  for (let v = 0; v < nn; v++) for (let c = 0; c < 6; c++) if (id[6 * v + c] >= 0) fw[id[6 * v + c]] = f[B + 6 * v + c];
  solveW(fw, yw);
  const r = new Float64Array(B);
  for (let d = 0; d < B; d++) if (maskB[d]) r[d] = f[d];
  for (let i = 0; i < M; i++) for (let q = Ksb.start[i]; q < Ksb.start[i + 1]; q++) r[Ksb.col[q]] -= Ksb.val[q] * yw[i];
  const x = new Float64Array(B), z = new Float64Array(B), Kp = new Float64Array(B);
  const vdot = (a: Float64Array, b: Float64Array) => {
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[i] * b[i];
    return s;
  };
  const start = Math.sqrt(vdot(r, r));
  let it = 0, converged = !(start > 1e-12 * Math.sqrt(vdot(f, f)));
  eased(r, z);
  const p = Float64Array.from(z);
  let rz = vdot(r, z);
  for (; it < 1500 && !converged; it++) {
    times(p, Kp);
    const pKp = vdot(p, Kp);
    if (!(pKp > 0)) break;
    const alpha = rz / pKp;
    for (let i = 0; i < B; i++) ((x[i] += alpha * p[i]), (r[i] -= alpha * Kp[i]));
    const left = Math.sqrt(vdot(r, r)) / start;
    if (left < 1e-6) {
      ((converged = true), it++);
      break;
    }
    if (it % 10 === 0) input.progress?.(0.55 + 0.44 * Math.min(1, Math.log10(left) / -6));
    eased(r, z);
    const next = vdot(r, z);
    const beta = next / rz;
    rz = next;
    for (let i = 0; i < B; i++) p[i] = z[i] + beta * p[i];
  }
  if (!converged) return null;
  // The walls after the bricks.
  for (let i = 0; i < M; i++) {
    let s = fw[i];
    for (let q = Ksb.start[i]; q < Ksb.start[i + 1]; q++) s -= Ksb.val[q] * x[Ksb.col[q]];
    wr[i] = s;
  }
  solveW(wr, wy);
  const uw = new Float64Array(6 * nn);
  const value = (d: number) => (d < B ? x[d] : id[d - B] >= 0 ? wy[id[d - B]] : 0);
  for (let v = 0; v < nn; v++) if (used[v] && heldW(v)) for (let c = 0; c < 6; c++) uw[6 * v + c] = by(v)[c].reduce((s, q) => s + q.w * value(q.d), 0);

  // ---- the stresses
  const nodeVm = new Float64Array(nn), nodePull = new Float64Array(nn), nodeW = new Float64Array(nn);
  const all: number[] = [];
  const g = new Float64Array(18);
  for (const i of live) {
    const e = elems[i];
    for (let k = 0; k < 3; k++) for (let c = 0; c < 6; c++) g[6 * k + c] = uw[6 * T[3 * e + k] + c];
    const s = wallStress(frames[i], g, mat.E, mat.nu, th[e]);
    all.push(s.vm);
    for (let k = 0; k < 3; k++) {
      const v = T[3 * e + k];
      ((nodeVm[v] += s.vm * frames[i].area), (nodePull[v] += s.pull * frames[i].area), (nodeW[v] += frames[i].area));
    }
  }
  const sum = new Float64Array(6 * nb), weight = new Float64Array(nb);
  for (let n = 0; n < blocks.length; n++) {
    const w = Math.min(1, fill.get(blocks[n])!), say = w < 0.3 ? w * 1e-3 : w;
    for (let q = 0; q < 8; q++) for (let a = 0; a < 3; a++) ue[3 * q + a] = x[3 * C[8 * n + q] + a];
    const E = stiff[n] / w;
    const m = [0, 0, 0, 0, 0, 0];
    for (let q = 0; q < 8; q++) {
      const v = C[8 * n + q];
      weight[v] += say;
      for (let j = 0; j < 6; j++) {
        let s = 0;
        for (let k = 0; k < 24; k++) s += Sb[(q * 6 + j) * 24 + k] * ue[k];
        sum[6 * v + j] += say * E * s;
        m[j] += (E * s) / 8;
      }
    }
    if (w >= 0.3) all.push(Math.sqrt(0.5 * ((m[0] - m[1]) ** 2 + (m[1] - m[2]) ** 2 + (m[2] - m[0]) ** 2) + 3 * (m[3] ** 2 + m[4] ** 2 + m[5] ** 2)));
  }
  const vmB = new Float64Array(nb), pullB = new Float64Array(nb);
  for (let v = 0; v < nb; v++) {
    const [a, b, c, d, e, k] = [0, 1, 2, 3, 4, 5].map((j) => sum[6 * v + j] / (weight[v] || 1));
    vmB[v] = Math.sqrt(0.5 * ((a - b) ** 2 + (b - c) ** 2 + (c - a) ** 2) + 3 * (d * d + e * e + k * k));
    pullB[v] = Math.max(0, c);
  }
  // Round the rims of what is held or loaded the figures run away with the bricks' size: two bricks there not gone by.
  let edge: Uint8Array = touchB;
  for (let ring = 0; ring < 2; ring++) {
    const next = Uint8Array.from(edge);
    for (let n = 0; n < blocks.length; n++) if ([0, 1, 2, 3, 4, 5, 6, 7].some((q) => edge[C[8 * n + q]])) for (let q = 0; q < 8; q++) next[C[8 * n + q]] = 1;
    edge = next;
  }
  const nodeMost: ShellResult["nodeMost"] = { vm: 0, at: [0, 0, 0], pull: 0, pullAt: [0, 0, 0] };
  const away: ShellResult["nodeMost"] = { vm: 0, at: [0, 0, 0], pull: 0, pullAt: [0, 0, 0] };
  const see = (m: typeof nodeMost, vm: number, pull: number, at: Vec3) => {
    if (vm > m.vm) ((m.vm = vm), (m.at = at));
    if (pull > m.pull) ((m.pull = pull), (m.pullAt = at));
  };
  let maxDisplacement = 0, wallNodes = 0;
  for (let v = 0; v < nn; v++) {
    if (!(nodeW[v] > 0)) continue;
    ((nodeVm[v] /= nodeW[v]), (nodePull[v] /= nodeW[v]), wallNodes++);
    see(nodeMost, nodeVm[v], nodePull[v], V(v));
    see(away, nodeVm[v], nodePull[v], V(v));
    maxDisplacement = Math.max(maxDisplacement, Math.hypot(uw[6 * v], uw[6 * v + 1], uw[6 * v + 2]));
  }
  for (let v = 0; v < nb; v++) {
    const at: Vec3 = [spot[3 * v], spot[3 * v + 1], spot[3 * v + 2]];
    see(nodeMost, vmB[v], pullB[v], at);
    if (!edge[v]) see(away, vmB[v], pullB[v], at);
    maxDisplacement = Math.max(maxDisplacement, Math.hypot(x[3 * v], x[3 * v + 1], x[3 * v + 2]));
  }
  if (!Number.isFinite(maxDisplacement)) return null;
  const sorted = Float64Array.from(all).sort();
  const maxStress = sorted[sorted.length - 1] ?? 0;

  // ---- on the body's own corners (or the places asked for)
  const At = more.points ?? P;
  const count = At.length / 3;
  const vertexU = new Float32Array(3 * count), vertexVm = new Float32Array(count), vertexPull = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const q: Vec3 = [At[3 * i], At[3 * i + 1], At[3 * i + 2]];
    const wall = zone.at(q);
    if (wall && heldW(T[3 * wall.e])) {
      const c = [0, 1, 2].map((k) => T[3 * wall.e + k]);
      const w = shares(wall.q, V(c[0]), V(c[1]), V(c[2]));
      const d = sub(q, c.reduce((m, v, k) => along(m, Mid(v), w[k]), [0, 0, 0] as Vec3));
      c.forEach((v, k) => {
        const o = [uw[6 * v + 3], uw[6 * v + 4], uw[6 * v + 5]] as Vec3, m = cross(o, d);
        for (let a = 0; a < 3; a++) vertexU[3 * i + a] += w[k] * (uw[6 * v + a] + m[a]);
        vertexVm[i] += w[k] * nodeVm[v];
        vertexPull[i] += w[k] * nodePull[v];
      });
      continue;
    }
    const b = brickAt(q);
    if (!b) continue;
    const s = within(b.n, q).map((k) => Math.min(1, Math.max(0, k))) as Vec3;
    for (let k = 0; k < 8; k++) {
      const v = C[8 * b.n + k], w = share(s, k);
      for (let a = 0; a < 3; a++) vertexU[3 * i + a] += w * x[3 * v + a];
      vertexVm[i] += w * vmB[v];
      vertexPull[i] += w * pullB[v];
    }
  }
  const ths = live.map((i) => th[elems[i]]).sort((a, b) => a - b);
  return {
    thickness: ths[ths.length >> 1],
    walls: [ths[Math.floor(ths.length * 0.02)], ths[Math.floor((ths.length - 1) * 0.98)]],
    triangles: live.length,
    bricks: blocks.length,
    nodes: wallNodes + nb,
    vertexU,
    vertexVm,
    vertexPull,
    nodeMost,
    away: away.vm > 0 ? away : nodeMost,
    maxStress,
    stress99: sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))] : 0,
    maxDisplacement,
    work: f.reduce((s, q, d) => s + (q ? q * value(d) : 0), 0),
    safety: maxStress > 0 ? mat.yield / maxStress : Infinity,
    fixedNodes: held,
    loadNodes: loadedB.size + loadedW.size,
    iterations: it,
    converged,
    loose: elems.length - live.length,
  };
}
