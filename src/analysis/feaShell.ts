// Stress analysis of thin walls (sheet metal, a shelled box, a thin pipe): the bricks of fea.ts need a few across a
// wall, which for a 0.5 mm wall on a part half a metre long is millions. Here the wall is a surface of flat shell
// triangles instead: each the plain constant-strain triangle for stretching in its plane, the discrete Kirchhoff
// triangle for bending (thin plates, no shear locking), and a small stiffness for turning about its normal. One side
// of each wall is taken (the larger face of each pair facing each other a wall apart), cut into triangles of about
// even size, and solved directly (sparseChol.ts), polished by conjugate gradients. The stress is the von Mises stress on the wall's two sides (the
// stretching plus or minus the bending), the larger of them. Units: mm, N, MPa.

import type { FeaInput, Vec3 } from "./fea";
import { cholesky, dissect } from "./sparseChol";

export interface ShellPart {
  /** The wall's thickness (mm), the median over the faces. */
  thickness: number;
  /** Faces kept as the wall (of the body's faces). */
  faces: number[];
}

export interface ShellResult {
  thickness: number;
  triangles: number;
  nodes: number;
  /** Per vertex of the body's mesh: its displacement (3 numbers) and the stress there (MPa). */
  vertexU: Float32Array;
  vertexVm: Float32Array;
  /** The pull along the world's z there (MPa, 0 where pressed): across the layers of a print. */
  vertexPull: Float32Array;
  /** The greatest of them, at the nodes (not triangle by triangle), and where. */
  nodeMost: { vm: number; at: Vec3; pull: number; pullAt: Vec3 };
  maxStress: number;
  stress99: number;
  maxDisplacement: number;
  /** What the loads do as it gives (each force times how far its place goes, N·mm): how stiff it is where it is pressed. */
  work: number;
  safety: number;
  fixedNodes: number;
  loadNodes: number;
  iterations: number;
  converged: boolean;
  loose: number;
}

type Mesh = { positions: ArrayLike<number>; indices: ArrayLike<number> };

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

/** A grid of triangles' boxes, for rays and nearest points. */
export class TriGrid {
  private cells = new Map<number, number[]>();
  private s: number;
  private lo: Vec3;
  constructor(private V: (i: number) => Vec3, private T: ArrayLike<number>, size: number) {
    this.s = size;
    this.lo = [Infinity, Infinity, Infinity];
    const n = T.length / 3;
    for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) this.lo[c] = Math.min(this.lo[c], V(T[3 * t + k])[c]);
    for (let t = 0; t < n; t++) {
      const p = [0, 1, 2].map((k) => V(T[3 * t + k]));
      const a = [0, 1, 2].map((c) => Math.floor((Math.min(p[0][c], p[1][c], p[2][c]) - this.lo[c]) / this.s));
      const b = [0, 1, 2].map((c) => Math.floor((Math.max(p[0][c], p[1][c], p[2][c]) - this.lo[c]) / this.s));
      for (let z = a[2]; z <= b[2]; z++) for (let y = a[1]; y <= b[1]; y++) for (let x = a[0]; x <= b[0]; x++) this.at(x, y, z, true)!.push(t);
    }
  }
  private key(x: number, y: number, z: number) {
    return (x + 1024) + 2048 * ((y + 1024) + 2048 * (z + 1024));
  }
  at(x: number, y: number, z: number, make = false): number[] | undefined {
    const k = this.key(x, y, z);
    let c = this.cells.get(k);
    if (!c && make) this.cells.set(k, (c = []));
    return c;
  }
  /** The nearest triangle a ray from `o` along `d` (unit) meets within `far`, passing `ok`: its distance and number. */
  ray(o: Vec3, d: Vec3, far: number, ok: (t: number) => boolean): { t: number; tri: number } | null {
    let best: { t: number; tri: number } | null = null;
    const seen = new Set<number>();
    const steps = Math.ceil(far / (this.s * 0.5)) + 1;
    for (let i = 0; i <= steps; i++) {
      const along = Math.min(far, i * this.s * 0.5);
      if (best && along - this.s > best.t) break;
      const q = [0, 1, 2].map((c) => Math.floor((o[c] + d[c] * along - this.lo[c]) / this.s));
      for (let dz = -1; dz <= 1; dz++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++)
            for (const t of this.at(q[0] + dx, q[1] + dy, q[2] + dz) ?? []) {
              if (seen.has(t)) continue;
              seen.add(t);
              if (!ok(t)) continue;
              const h = rayTri(o, d, this.V(this.T[3 * t]), this.V(this.T[3 * t + 1]), this.V(this.T[3 * t + 2]));
              if (h !== null && h > 1e-9 && h <= far && (!best || h < best.t)) best = { t: h, tri: t };
            }
    }
    return best;
  }
}

function rayTri(o: Vec3, d: Vec3, a: Vec3, b: Vec3, c: Vec3): number | null {
  const e1 = sub(b, a), e2 = sub(c, a);
  const p = cross(d, e2);
  const det = dot(e1, p);
  if (Math.abs(det) < 1e-14) return null;
  const s = sub(o, a);
  const u = dot(s, p) / det;
  if (u < -1e-9 || u > 1 + 1e-9) return null;
  const q = cross(s, e1);
  const v = dot(d, q) / det;
  if (v < -1e-9 || u + v > 1 + 1e-9) return null;
  return dot(e2, q) / det;
}

/**
 * Whether a body is thin walls, and which faces make the wall: each face's thickness found by rays inward from its
 * triangles to the face across (facing the other way). Null when most of it is not thin (bricks then).
 */
export function shellOf(m: Mesh, faceOf: ArrayLike<number>, limit: number): ShellPart | null {
  const P = m.positions, I = m.indices;
  const V = (i: number): Vec3 => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
  const n = I.length / 3;
  const grid = new TriGrid(V, I, Math.max(limit * 2, 1e-6));
  const nrm: Vec3[] = [];
  const area: number[] = [];
  for (let t = 0; t < n; t++) {
    const c = cross(sub(V(I[3 * t + 1]), V(I[3 * t])), sub(V(I[3 * t + 2]), V(I[3 * t])));
    const l = len(c);
    area.push(l / 2);
    nrm.push(l > 0 ? [c[0] / l, c[1] / l, c[2] / l] : [0, 0, 0]);
  }
  // Per face: the thicknesses (by area) and the faces across.
  const faces = new Map<number, { area: number; th: { t: number; w: number }[]; across: Map<number, number>; edges: Map<string, number> }>();
  for (let t = 0; t < n; t++) {
    const f = faceOf[t];
    let e = faces.get(f);
    if (!e) faces.set(f, (e = { area: 0, th: [], across: new Map(), edges: new Map() }));
    e.area += area[t];
    for (let k = 0; k < 3; k++) {
      const a = V(I[3 * t + k]), b = V(I[3 * t + ((k + 1) % 3)]);
      const ka = a.map((x) => x.toFixed(4)).join(","), kb = b.map((x) => x.toFixed(4)).join(",");
      const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      e.edges.set(key, (e.edges.get(key) ?? 0) + 1);
    }
    if (!(area[t] > 0)) continue;
    const c: Vec3 = [0, 1, 2].map((q) => (P[3 * I[3 * t] + q] + P[3 * I[3 * t + 1] + q] + P[3 * I[3 * t + 2] + q]) / 3) as Vec3;
    const d: Vec3 = [-nrm[t][0], -nrm[t][1], -nrm[t][2]];
    const h = grid.ray(c, d, limit, (s) => s !== t && dot(nrm[s], nrm[t]) < -0.5);
    if (h) {
      e.th.push({ t: h.t, w: area[t] });
      const g = faceOf[h.tri];
      e.across.set(g, (e.across.get(g) ?? 0) + area[t]);
    }
  }
  const median = (xs: { t: number; w: number }[]) => {
    const s = [...xs].sort((a, b) => a.t - b.t);
    const all = s.reduce((q, x) => q + x.w, 0);
    let acc = 0;
    for (const x of s) if ((acc += x.w) >= all / 2) return x.t;
    return s.length ? s[s.length - 1].t : Infinity;
  };
  let total = 0;
  const thin: { t: number; w: number }[] = [];
  for (const e of faces.values()) {
    total += e.area;
    const hit = e.th.reduce((q, x) => q + x.w, 0);
    if (hit > 0.6 * e.area) thin.push({ t: median(e.th), w: e.area });
  }
  if (!thin.length) return null;
  const T = median(thin);
  const keep: number[] = [];
  let covered = 0;
  for (const [f, e] of faces) {
    const hit = e.th.reduce((q, x) => q + x.w, 0);
    const t = hit > 0.6 * e.area ? median(e.th) : Infinity;
    if (t <= 3 * T) {
      // A wall: the larger of the pair (on a tie the lower number), so each wall once.
      const g = [...e.across].sort((a, b) => b[1] - a[1])[0]?.[0];
      const other = g !== undefined ? faces.get(g) : undefined;
      covered += e.area;
      if (!other || e.area > other.area * (1 + 1e-6) || (Math.abs(e.area - other.area) <= other.area * 1e-6 && f < g!)) keep.push(f);
      continue;
    }
    // A strip as wide as the wall (its rim, a tube's end): not a wall of its own.
    let perim = 0;
    for (const [key, c] of e.edges)
      if (c === 1) {
        const [a, b] = key.split("|").map((s) => s.split(",").map(Number) as Vec3);
        perim += len(sub(a, b));
      }
    const width = perim > 0 ? (2 * e.area) / (perim / 2) : Infinity;
    if (width < 6 * T) covered += e.area;
  }
  // Mostly thin walls (bar a few rims), else not.
  if (covered < 0.97 * total || !keep.length) return null;
  return { thickness: T, faces: keep.sort((a, b) => a - b) };
}

// ------------------------------------------------------------------ the shell mesh

/** The kept faces' triangles welded, the walls' edges where a different side was kept joined. */
function wallMesh(m: Mesh, faceOf: ArrayLike<number>, part: ShellPart): { X: number[]; T: number[] } {
  const P = m.positions, I = m.indices;
  const keep = new Set(part.faces);
  const X: number[] = [];
  const ids = new Map<string, number>();
  const tol = Math.max(1e-6, part.thickness * 1e-3);
  const vid = (i: number) => {
    const k = `${Math.round(P[3 * i] / tol)},${Math.round(P[3 * i + 1] / tol)},${Math.round(P[3 * i + 2] / tol)}`;
    let v = ids.get(k);
    if (v === undefined) {
      v = X.length / 3;
      X.push(P[3 * i], P[3 * i + 1], P[3 * i + 2]);
      ids.set(k, v);
    }
    return v;
  };
  let T: number[] = [];
  const faceT: number[] = [];
  for (let t = 0; t < I.length / 3; t++) {
    if (!keep.has(faceOf[t])) continue;
    const a = vid(I[3 * t]), b = vid(I[3 * t + 1]), c = vid(I[3 * t + 2]);
    if (a === b || b === c || a === c) continue;
    T.push(a, b, c);
    faceT.push(faceOf[t]);
  }
  // Open edges' corners near another face's open edge corners (within the wall's thickness and a bit): one.
  const use = new Map<string, number>();
  for (let t = 0; t < T.length / 3; t++)
    for (let k = 0; k < 3; k++) {
      const a = T[3 * t + k], b = T[3 * t + ((k + 1) % 3)];
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      use.set(key, (use.get(key) ?? 0) + 1);
    }
  const rim = new Map<number, Set<number>>();
  for (let t = 0; t < T.length / 3; t++)
    for (let k = 0; k < 3; k++) {
      const a = T[3 * t + k], b = T[3 * t + ((k + 1) % 3)];
      if (use.get(a < b ? `${a},${b}` : `${b},${a}`) !== 1) continue;
      for (const v of [a, b]) {
        let s = rim.get(v);
        if (!s) rim.set(v, (s = new Set()));
        s.add(faceT[t]);
      }
    }
  const r = part.thickness * 1.6;
  const cell = new Map<string, number[]>();
  const ck = (p: number[]) => p.map((x) => Math.floor(x / r)).join(",");
  for (const v of rim.keys()) {
    const k = ck([X[3 * v], X[3 * v + 1], X[3 * v + 2]]);
    (cell.get(k) ?? cell.set(k, []).get(k)!).push(v);
  }
  const parent = new Map<number, number>();
  const find = (v: number): number => {
    let p = parent.get(v) ?? v;
    while (p !== (parent.get(p) ?? p)) p = parent.get(p) ?? p;
    return p;
  };
  for (const v of rim.keys()) {
    const q = [X[3 * v], X[3 * v + 1], X[3 * v + 2]].map((x) => Math.floor(x / r));
    for (let dz = -1; dz <= 1; dz++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++)
          for (const w of cell.get(`${q[0] + dx},${q[1] + dy},${q[2] + dz}`) ?? []) {
            if (w <= v) continue;
            const fv = rim.get(v)!, fw = rim.get(w)!;
            if ([...fv].some((f) => fw.has(f))) continue;
            if (Math.hypot(X[3 * v] - X[3 * w], X[3 * v + 1] - X[3 * w + 1], X[3 * v + 2] - X[3 * w + 2]) > r) continue;
            const a = find(v), b = find(w);
            if (a !== b) parent.set(Math.max(a, b), Math.min(a, b));
          }
  }
  if (parent.size) {
    const T2: number[] = [];
    for (let t = 0; t < T.length / 3; t++) {
      const a = find(T[3 * t]), b = find(T[3 * t + 1]), c = find(T[3 * t + 2]);
      if (a !== b && b !== c && a !== c) T2.push(a, b, c);
    }
    T = T2;
  }
  return { X, T };
}

/** Triangles cut until no side is longer than `L` (each pass halves the marked sides, the longest first: no cracks). */
export function refine(X: number[], T: number[], L: number | ((a: Vec3, b: Vec3) => number), maxTris = 400000, tag?: number[]): { X: number[]; T: number[]; tag?: number[] } {
  const most = typeof L === "number" ? () => L : L;
  const P = (i: number): Vec3 => [X[3 * i], X[3 * i + 1], X[3 * i + 2]];
  const elen = (a: number, b: number) => len(sub(P(a), P(b)));
  const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
  for (let pass = 0; pass < 24 && T.length / 3 < maxTris; pass++) {
    const marked = new Set<string>();
    const longest = (t: number): [number, number] => {
      let best: [number, number] = [T[3 * t], T[3 * t + 1]], bl = -1;
      for (let k = 0; k < 3; k++) {
        const a = T[3 * t + k], b = T[3 * t + ((k + 1) % 3)], l = elen(a, b);
        if (l > bl) ((bl = l), (best = [a, b]));
      }
      return best;
    };
    for (let t = 0; t < T.length / 3; t++) {
      const [a, b] = longest(t);
      if (elen(a, b) > most(P(a), P(b))) marked.add(key(a, b));
    }
    if (!marked.size) break;
    // (A triangle with any side marked has its longest marked too: the halves stay well shaped.)
    for (let changed = true; changed; ) {
      changed = false;
      for (let t = 0; t < T.length / 3; t++) {
        let any = false;
        for (let k = 0; k < 3; k++) if (marked.has(key(T[3 * t + k], T[3 * t + ((k + 1) % 3)]))) any = true;
        if (!any) continue;
        const [a, b] = longest(t);
        if (!marked.has(key(a, b))) ((marked.add(key(a, b))), (changed = true));
      }
    }
    const mid = new Map<string, number>();
    const midOf = (a: number, b: number) => {
      const k = key(a, b);
      let m = mid.get(k);
      if (m === undefined) {
        m = X.length / 3;
        X.push((X[3 * a] + X[3 * b]) / 2, (X[3 * a + 1] + X[3 * b + 1]) / 2, (X[3 * a + 2] + X[3 * b + 2]) / 2);
        mid.set(k, m);
      }
      return m;
    };
    const out: number[] = [];
    const tagged: number[] = [];
    let of = 0;
    const split = (a: number, b: number, c: number) => {
      const sides: [number, number, number][] = [[a, b, c], [b, c, a], [c, a, b]];
      let pick: [number, number, number] | null = null, pl = -1;
      for (const s of sides)
        if (marked.has(key(s[0], s[1]))) {
          const l = elen(s[0], s[1]);
          if (l > pl) ((pl = l), (pick = s));
        }
      if (!pick) return void (out.push(a, b, c), tag && tagged.push(of));
      const [p, q, r] = pick;
      const m = midOf(p, q);
      split(p, m, r);
      split(m, q, r);
    };
    const before = T;
    for (let t = 0; t < before.length / 3; t++) ((of = tag?.[t] ?? 0), split(before[3 * t], before[3 * t + 1], before[3 * t + 2]));
    T = out;
    if (tag) tag = tagged;
  }
  return { X, T, ...(tag ? { tag } : {}) };
}

// ------------------------------------------------------------------ the element

/** A flat shell triangle's stiffness (18 × 18, per corner u v w θx θy θz in the triangle's own frame). */
export function shellStiffness(x: number[], y: number[], E: number, nu: number, t: number, Eb = E): Float64Array {
  const K = new Float64Array(18 * 18);
  const x12 = x[0] - x[1], x23 = x[1] - x[2], x31 = x[2] - x[0];
  const y12 = y[0] - y[1], y23 = y[1] - y[2], y31 = y[2] - y[0];
  const A2 = x31 * y12 - x12 * y31;
  const A = A2 / 2;
  // Stretching: the constant-strain triangle.
  const Dm = (E * t) / (1 - nu * nu);
  const b = [y23, y31, y12], c = [-x23, -x31, -x12];
  const Bm: number[][] = [[], [], []];
  for (let i = 0; i < 3; i++) {
    Bm[0].push(b[i] / A2, 0);
    Bm[1].push(0, c[i] / A2);
    Bm[2].push(c[i] / A2, b[i] / A2);
  }
  const Dmm = [[Dm, Dm * nu, 0], [Dm * nu, Dm, 0], [0, 0, (Dm * (1 - nu)) / 2]];
  const mdof = [0, 1, 6, 7, 12, 13];
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 6; j++) {
      let s = 0;
      for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) s += Bm[p][i] * Dmm[p][q] * Bm[q][j];
      K[mdof[i] * 18 + mdof[j]] += s * A;
    }
  // Bending: the discrete Kirchhoff triangle (three points, exact for it).
  const Db = (Eb * t * t * t) / (12 * (1 - nu * nu));
  const Dbb = [[Db, Db * nu, 0], [Db * nu, Db, 0], [0, 0, (Db * (1 - nu)) / 2]];
  const bdof = [2, 3, 4, 8, 9, 10, 14, 15, 16];
  for (const [xi, eta] of [[0.5, 0], [0.5, 0.5], [0, 0.5]]) {
    const B = dktB(x, y, xi, eta);
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 9; j++) {
        let s = 0;
        for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) s += B[p][i] * Dbb[p][q] * B[q][j];
        K[bdof[i] * 18 + bdof[j]] += (s * A) / 3;
      }
  }
  // Turning about the normal: a small spring, so a flat stretch of triangles is not loose that way.
  const kd = 1e-4 * E * t * A;
  for (const d of [5, 11, 17]) K[d * 18 + d] += kd;
  return K;
}

/** The DKT element's curvatures from (w, θx, θy) at its corners, at (ξ, η): 3 × 9. */
export function dktB(x: number[], y: number[], xi: number, eta: number): number[][] {
  const x23 = x[1] - x[2], x31 = x[2] - x[0], x12 = x[0] - x[1];
  const y23 = y[1] - y[2], y31 = y[2] - y[0], y12 = y[0] - y[1];
  const l2 = [x23 * x23 + y23 * y23, x31 * x31 + y31 * y31, x12 * x12 + y12 * y12];
  const xs = [x23, x31, x12], ys = [y23, y31, y12];
  // Sides 4, 5, 6 = 23, 31, 12.
  const P = xs.map((xx, k) => (-6 * xx) / l2[k]);
  const q = xs.map((xx, k) => (3 * xx * ys[k]) / l2[k]);
  const r = ys.map((yy, k) => (3 * yy * yy) / l2[k]);
  const t = ys.map((yy, k) => (-6 * yy) / l2[k]);
  const [P4, P5, P6] = P, [q4, q5, q6] = q, [r4, r5, r6] = r, [t4, t5, t6] = t;
  const a = 1 - 2 * xi, e = 1 - 2 * eta;
  const Hxx = [P6 * a + (P5 - P6) * eta, q6 * a - (q5 + q6) * eta, -4 + 6 * (xi + eta) + r6 * a - eta * (r5 + r6), -P6 * a + eta * (P4 + P6), q6 * a - eta * (q6 - q4), -2 + 6 * xi + r6 * a + eta * (r4 - r6), -eta * (P5 + P4), eta * (q4 - q5), -eta * (r5 - r4)];
  const Hyx = [t6 * a + eta * (t5 - t6), 1 + r6 * a - eta * (r5 + r6), -q6 * a + eta * (q5 + q6), -t6 * a + eta * (t4 + t6), -1 + r6 * a + eta * (r4 - r6), -q6 * a - eta * (q4 - q6), -eta * (t4 + t5), eta * (r4 - r5), -eta * (q4 - q5)];
  const Hxe = [-P5 * e - xi * (P6 - P5), q5 * e - xi * (q5 + q6), -4 + 6 * (xi + eta) + r5 * e - xi * (r5 + r6), xi * (P4 + P6), xi * (q4 - q6), -xi * (r6 - r4), P5 * e - xi * (P4 + P5), q5 * e + xi * (q4 - q5), -2 + 6 * eta + r5 * e + xi * (r4 - r5)];
  const Hye = [-t5 * e - xi * (t6 - t5), 1 + r5 * e - xi * (r5 + r6), -q5 * e + xi * (q5 + q6), xi * (t4 + t6), xi * (r4 - r6), -xi * (q4 - q6), t5 * e - xi * (t4 + t5), -1 + r5 * e + xi * (r4 - r5), -q5 * e - xi * (q4 - q5)];
  const A2 = x31 * y12 - x12 * y31;
  const B: number[][] = [[], [], []];
  for (let i = 0; i < 9; i++) {
    B[0].push((y31 * Hxx[i] + y12 * Hxe[i]) / A2);
    B[1].push((-x31 * Hyx[i] - x12 * Hye[i]) / A2);
    B[2].push((-x31 * Hxx[i] - x12 * Hxe[i] + y31 * Hyx[i] + y12 * Hye[i]) / A2);
  }
  return B;
}

/** A triangle's own frame: its axes, area and corners in it. */
export interface Frame {
  R: Vec3[];
  area: number;
  x: number[];
  y: number[];
}

export function frameOf(a: Vec3, b: Vec3, c: Vec3): Frame {
  const e1v = sub(b, a);
  const nv = cross(e1v, sub(c, a));
  const ar = len(nv) / 2;
  const ex: Vec3 = [e1v[0] / len(e1v), e1v[1] / len(e1v), e1v[2] / len(e1v)];
  const ez: Vec3 = [nv[0] / (2 * ar), nv[1] / (2 * ar), nv[2] / (2 * ar)];
  const ey = cross(ez, ex);
  const lc = (p: Vec3) => [dot(sub(p, a), ex), dot(sub(p, a), ey)];
  const [pa, pb, pc] = [a, b, c].map(lc);
  return { R: [ex, ey, ez], area: ar, x: [pa[0], pb[0], pc[0]], y: [pa[1], pb[1], pc[1]] };
}

/** A triangle's stiffness in world terms (Tᵀ K T, T: each corner's two 3 × 3 turns). */
export function worldStiffness(fr: Frame, E: number, nu: number, t: number, Eb = E): Float64Array {
  const Kl = shellStiffness(fr.x, fr.y, E, nu, t, Eb);
  const R = fr.R;
  const tmp = new Float64Array(18 * 18);
  for (let i = 0; i < 18; i++)
    for (let j = 0; j < 18; j++) {
      // (K_l T)[i][j] = Σ_k K_l[i][k] T[k][j]; T[k][j] nonzero when k, j in the same 3-block.
      const bj = j - (j % 3);
      let s = 0;
      for (let q = 0; q < 3; q++) s += Kl[i * 18 + bj + q] * R[q][j % 3];
      tmp[i * 18 + j] = s;
    }
  const K = new Float64Array(18 * 18);
  for (let i = 0; i < 18; i++)
    for (let j = 0; j < 18; j++) {
      const bi = i - (i % 3);
      let s = 0;
      for (let q = 0; q < 3; q++) s += R[q][i % 3] * tmp[(bi + q) * 18 + j];
      K[i * 18 + j] = s;
    }
  return K;
}

/** The larger von Mises stress of a triangle's two sides, and the larger pull along the world's z. `g`: its corners'
 *  moves and turns, 18 numbers in world terms. */
export function wallStress(fr: Frame, g: ArrayLike<number>, E: number, nu: number, t: number): { vm: number; pull: number } {
  const Dm = E / (1 - nu * nu);
  const R = fr.R;
  const ul: number[] = [];
  for (let a = 0; a < 6; a++) {
    const v: Vec3 = [g[3 * a], g[3 * a + 1], g[3 * a + 2]];
    ul.push(dot(R[0], v), dot(R[1], v), dot(R[2], v));
  }
  const { x, y } = fr;
  const A2 = 2 * fr.area;
  const bb = [y[1] - y[2], y[2] - y[0], y[0] - y[1]], cc = [x[2] - x[1], x[0] - x[2], x[1] - x[0]];
  let ex = 0, ey = 0, gxy = 0;
  for (let a = 0; a < 3; a++) {
    ex += (bb[a] * ul[6 * a]) / A2;
    ey += (cc[a] * ul[6 * a + 1]) / A2;
    gxy += (cc[a] * ul[6 * a] + bb[a] * ul[6 * a + 1]) / A2;
  }
  const B = dktB(x, y, 1 / 3, 1 / 3);
  const wb = [0, 1, 2].flatMap((a) => [ul[6 * a + 2], ul[6 * a + 3], ul[6 * a + 4]]);
  const k = [0, 1, 2].map((row) => B[row].reduce((s, v, j) => s + v * wb[j], 0));
  let vm = 0, pull = 0;
  for (const side of [1, -1]) {
    const zz = (side * t) / 2;
    const e1 = ex + zz * k[0], e2 = ey + zz * k[1], g2 = gxy + zz * k[2];
    const sx = Dm * (e1 + nu * e2), sy = Dm * (e2 + nu * e1), txy = (Dm * (1 - nu) * g2) / 2;
    vm = Math.max(vm, Math.sqrt(sx * sx - sx * sy + sy * sy + 3 * txy * txy));
    pull = Math.max(pull, sx * R[0][2] ** 2 + sy * R[1][2] ** 2 + 2 * txy * R[0][2] * R[1][2]);
  }
  return { vm, pull };
}

// ------------------------------------------------------------------ solving

/** The thin walls solved (see the top). `faceOf`: the body's face per triangle. */
/** `points`: where to say the result (three numbers each) instead of the body's own corners. `core`: hollow walls, a skin
 *  this thick (mm) on each side and the inside this much as stiff. */
export function solveShell(input: FeaInput, faceOf: ArrayLike<number>, part: ShellPart, more: { points?: ArrayLike<number>; core?: { wall: number; soft: number } } = {}): ShellResult {
  const { material: mat } = input;
  const t = part.thickness;
  // How much of a solid wall's stiffness a hollow one has: stretched, and bent (its middle says little).
  const hollow = more.core ? Math.max(0, 1 - (2 * more.core.wall) / t) : 0;
  const thinned = hollow > 0 ? 1 - more.core!.soft : 0;
  const stretch = 1 - thinned * hollow, bend = 1 - thinned * hollow ** 3;
  // About as many triangles as bricks asked for (a corner has six numbers to a brick corner's three).
  const keep = new Set(part.faces);
  let A = 0;
  const I = input.indices, Pp = input.positions;
  for (let k = 0; k < I.length / 3; k++) {
    if (!keep.has(faceOf[k])) continue;
    const a: Vec3 = [Pp[3 * I[3 * k]], Pp[3 * I[3 * k] + 1], Pp[3 * I[3 * k] + 2]];
    const v1: Vec3 = [Pp[3 * I[3 * k + 1]] - a[0], Pp[3 * I[3 * k + 1] + 1] - a[1], Pp[3 * I[3 * k + 1] + 2] - a[2]];
    const v2: Vec3 = [Pp[3 * I[3 * k + 2]] - a[0], Pp[3 * I[3 * k + 2] + 1] - a[1], Pp[3 * I[3 * k + 2] + 2] - a[2]];
    A += len(cross(v1, v2)) / 2;
  }
  const want = Math.max(400, (input.cells ?? 12000) / 3);
  let L = Math.sqrt((4 * A) / (Math.sqrt(3) * want)) * 1.2;
  const welded = wallMesh(input, faceOf, part);
  // (Narrow triangles from the body's own mesh - round faces - cut along make many more: then longer sides allowed.)
  let cut = refine([...welded.X], [...welded.T], L);
  for (let k = 0; k < 8 && cut.T.length / 3 > 2 * want; k++) cut = refine([...welded.X], [...welded.T], (L *= 1.4));
  const { X, T } = cut;
  const nn = X.length / 3, ne = T.length / 3;
  if (ne < 2) throw new Error("The body is too thin for the cubes: make the mesh finer");
  const node = (i: number): Vec3 => [X[3 * i], X[3 * i + 1], X[3 * i + 2]];

  // Nodes near given triangles (within the wall's thickness and a bit: a face across the wall finds this side).
  const near = (tris: ArrayLike<number>): number[] => {
    const tol = Math.max(t * 1.05, 1e-6);
    const s = Math.max(L, tol);
    const cells = new Map<string, number[]>();
    for (let i = 0; i < nn; i++) {
      const k = node(i).map((v) => Math.floor(v / s)).join(",");
      (cells.get(k) ?? cells.set(k, []).get(k)!).push(i);
    }
    const hit = new Set<number>();
    for (let o = 0; o + 8 < tris.length; o += 9) {
      const p = [0, 1, 2].map((k) => [tris[o + 3 * k], tris[o + 3 * k + 1], tris[o + 3 * k + 2]] as Vec3);
      const lo = [0, 1, 2].map((c) => Math.floor((Math.min(p[0][c], p[1][c], p[2][c]) - tol) / s));
      const hi = [0, 1, 2].map((c) => Math.floor((Math.max(p[0][c], p[1][c], p[2][c]) + tol) / s));
      for (let z = lo[2]; z <= hi[2]; z++)
        for (let y = lo[1]; y <= hi[1]; y++)
          for (let x = lo[0]; x <= hi[0]; x++)
            for (const i of cells.get(`${x},${y},${z}`) ?? []) if (!hit.has(i) && pointTri2(node(i), p) <= tol * tol) hit.add(i);
    }
    return [...hit];
  };
  const fixedList = near(input.fixed);
  if (!fixedList.length) throw new Error("Hold at least one face fixed");
  const fixed = new Uint8Array(nn);
  for (const i of fixedList) fixed[i] = 1;
  // Only the triangles joined to something held.
  const adj: number[][] = Array.from({ length: nn }, () => []);
  for (let e = 0; e < ne; e++) for (let k = 0; k < 3; k++) adj[T[3 * e + k]].push(e);
  const reach = new Uint8Array(ne);
  const stack: number[] = [];
  for (const i of fixedList) for (const e of adj[i]) if (!reach[e]) ((reach[e] = 1), stack.push(e));
  while (stack.length) {
    const e = stack.pop()!;
    for (let k = 0; k < 3; k++) for (const f of adj[T[3 * e + k]]) if (!reach[f]) ((reach[f] = 1), stack.push(f));
  }
  const elems: number[] = [];
  for (let e = 0; e < ne; e++) if (reach[e]) elems.push(e);
  const used = new Uint8Array(nn);
  for (const e of elems) for (let k = 0; k < 3; k++) used[T[3 * e + k]] = 1;
  const loose = ne - elems.length;

  // Loads: each shared over its nodes by the area round them.
  const nodeArea = new Float64Array(nn);
  const frames: Frame[] = [];
  for (let e = 0; e < ne; e++) {
    const fr = frameOf(node(T[3 * e]), node(T[3 * e + 1]), node(T[3 * e + 2]));
    frames.push(fr);
    for (let k = 0; k < 3; k++) nodeArea[T[3 * e + k]] += fr.area / 3;
  }
  const N = nn * 6;
  const f = new Float64Array(N);
  let loadNodes = 0;
  for (const load of input.loads) {
    const ns = near(load.tris).filter((i) => used[i]);
    if (load.at && ns.length < 4) {
      // (A patch no bigger than the triangles: on the corners of the one it is in, by how near it is to each.)
      const at = load.at;
      let best = -1, d0 = Infinity;
      for (const e of elems) {
        const d = pointTri2(at, [node(T[3 * e]), node(T[3 * e + 1]), node(T[3 * e + 2])]);
        if (d < d0) ((d0 = d), (best = e));
      }
      if (best >= 0 && d0 <= (2 * Math.max(t, L)) ** 2) {
        const c = [0, 1, 2].map((k) => node(T[3 * best + k]));
        const [a, b] = [sub(c[1], c[0]), sub(c[2], c[0])], q = sub(at, c[0]), n = cross(a, b), nn2 = dot(n, n) || 1;
        const w1 = Math.max(0, dot(cross(q, b), n) / nn2), w2 = Math.max(0, dot(cross(a, q), n) / nn2), w0 = Math.max(0, 1 - w1 - w2), all = w0 + w1 + w2;
        [w0, w1, w2].forEach((w, k) => { for (let x = 0; x < 3; x++) f[6 * T[3 * best + k] + x] += (load.force[x] * w) / all; });
        loadNodes += 3;
        continue;
      }
    }
    if (!ns.length) throw new Error("A loaded face is not part of the body held");
    loadNodes += ns.length;
    const w = ns.reduce((s, i) => s + (nodeArea[i] || 1e-12), 0);
    for (const i of ns) for (let c = 0; c < 3; c++) f[6 * i + c] += (load.force[c] * (nodeArea[i] || 1e-12)) / w;
  }

  const Kg = elems.map((e) => (frames[e].area > 1e-14 ? worldStiffness(frames[e], mat.E * stretch, mat.nu, t, mat.E * bend) : new Float64Array(0)));
  const nbr: Set<number>[] = Array.from({ length: nn }, () => new Set<number>());
  for (const e of elems) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) nbr[T[3 * e + a]].add(T[3 * e + b]);
  // The free numbers in the order they are worked out, and K over them as sparse rows (lower half and diagonal,
  // columns sorted).
  const free: number[] = [];
  for (let i = 0; i < nn; i++) if (used[i] && !fixed[i]) free.push(i);
  const { order, fronts } = dissect(X, nbr, free);
  const id = new Int32Array(N).fill(-1);
  let M = 0;
  for (const i of order) for (let c = 0; c < 6; c++) id[6 * i + c] = M++;
  const rowStart = new Int32Array(M + 1);
  const colsTmp: number[][] = new Array(M);
  for (let i = 0; i < nn; i++)
    for (let c = 0; c < 6; c++) {
      const r = id[6 * i + c];
      if (r < 0) continue;
      const cs: number[] = [];
      for (const j of nbr[i]) for (let q = 0; q < 6; q++) {
        const k = id[6 * j + q];
        if (k >= 0 && k <= r) cs.push(k);
      }
      cs.sort((x, y) => x - y);
      colsTmp[r] = cs;
    }
  for (let r = 0; r < M; r++) rowStart[r + 1] = rowStart[r] + colsTmp[r].length;
  const col = new Int32Array(rowStart[M]);
  for (let r = 0; r < M; r++) col.set(colsTmp[r], rowStart[r]);
  const val = new Float64Array(rowStart[M]);
  const find = (r: number, k: number) => {
    let lo = rowStart[r], hi = rowStart[r + 1] - 1;
    while (lo <= hi) {
      const m = (lo + hi) >> 1;
      if (col[m] === k) return m;
      if (col[m] < k) lo = m + 1;
      else hi = m - 1;
    }
    return -1;
  };
  elems.forEach((e, k) => {
    const K = Kg[k];
    if (!K.length) return;
    for (let a = 0; a < 18; a++) {
      const r = id[6 * T[3 * e + Math.floor(a / 6)] + (a % 6)];
      if (r < 0) continue;
      for (let b = 0; b < 18; b++) {
        const c = id[6 * T[3 * e + Math.floor(b / 6)] + (b % 6)];
        if (c < 0 || c > r) continue;
        val[find(r, c)] += K[a * 18 + b];
      }
    }
  });
  const diagAt = new Int32Array(M);
  for (let r = 0; r < M; r++) diagAt[r] = rowStart[r + 1] - 1;
  // Each row and column scaled by its diagonal (the turns and the moves alike), then its Cholesky
  // factor to precondition conjugate gradients: a round or two of them. (Too big for that, or it breaks down: an
  // incomplete one on the same pattern, shifted up a little if need be.)
  const sc = new Float64Array(M);
  for (let r = 0; r < M; r++) sc[r] = val[diagAt[r]] > 0 ? 1 / Math.sqrt(val[diagAt[r]]) : 1;
  for (let r = 0; r < M; r++) for (let q = rowStart[r]; q < rowStart[r + 1]; q++) val[q] *= sc[r] * sc[col[q]];
  const whole = cholesky(M, rowStart, col, val, fronts.map((f) => ({ ...f, from: 6 * f.from, to: 6 * f.to })), (q) => input.progress?.(0.05 + 0.85 * q));
  const Lv = new Float64Array(whole ? 0 : val.length);
  const mark = new Int32Array(M).fill(-1);
  const factor = (shift: number): boolean => {
    for (let r = 0; r < M; r++) {
      for (let q = rowStart[r]; q < rowStart[r + 1]; q++) mark[col[q]] = q;
      for (let q = rowStart[r]; q < rowStart[r + 1]; q++) {
        const k = col[q];
        let s2 = val[q] + (k === r ? shift : 0);
        // Σ L[r][j] L[k][j] over j < k in both rows.
        for (let p = rowStart[k]; p < rowStart[k + 1] - 1; p++) {
          const m = mark[col[p]];
          if (m >= 0 && m < q) s2 -= Lv[m] * Lv[p];
        }
        if (k === r) {
          if (!(s2 > 1e-12)) {
            for (let p = rowStart[r]; p < rowStart[r + 1]; p++) mark[col[p]] = -1;
            return false;
          }
          Lv[q] = Math.sqrt(s2);
        } else Lv[q] = s2 / Lv[diagAt[k]];
      }
      for (let q = rowStart[r]; q < rowStart[r + 1]; q++) mark[col[q]] = -1;
    }
    return true;
  };
  if (!whole) for (const shift of [0, 1e-4, 1e-3, 1e-2, 0.1, 1]) if (factor(shift)) break;
  // Lower-half sparse matrix times a vector, both halves.
  const mul = (x: Float64Array, out: Float64Array) => {
    out.fill(0);
    for (let r = 0; r < M; r++) {
      let s2 = 0;
      for (let q = rowStart[r]; q < rowStart[r + 1]; q++) {
        const c = col[q];
        s2 += val[q] * x[c];
        if (c !== r) out[c] += val[q] * x[r];
      }
      out[r] += s2;
    }
  };
  const pre = whole ?? ((src: Float64Array, dst: Float64Array) => {
    // L y = src, then Lᵀ dst = y.
    for (let r = 0; r < M; r++) {
      let s2 = src[r];
      for (let q = rowStart[r]; q < rowStart[r + 1] - 1; q++) s2 -= Lv[q] * dst[col[q]];
      dst[r] = s2 / Lv[diagAt[r]];
    }
    for (let r = M - 1; r >= 0; r--) {
      dst[r] /= Lv[diagAt[r]];
      const v = dst[r];
      for (let q = rowStart[r]; q < rowStart[r + 1] - 1; q++) dst[col[q]] -= Lv[q] * v;
    }
  });
  const x = new Float64Array(M);
  const r = new Float64Array(M);
  for (let d = 0; d < N; d++) if (id[d] >= 0) r[id[d]] = f[d] * sc[id[d]];
  const z = new Float64Array(M), p = new Float64Array(M), Ap = new Float64Array(M);
  pre(r, z);
  p.set(z);
  let rz = 0, r0 = 0;
  for (let d = 0; d < M; d++) ((rz += r[d] * z[d]), (r0 += r[d] * r[d]));
  r0 = Math.sqrt(r0);
  const maxIt = Math.min(input.maxIterations ?? 20000, whole ? 60 : Infinity);
  let it = 0;
  let converged = r0 === 0;
  for (; it < maxIt && !converged; it++) {
    mul(p, Ap);
    let pAp = 0;
    for (let d = 0; d < M; d++) pAp += p[d] * Ap[d];
    if (!(pAp > 0)) break;
    const alpha = rz / pAp;
    let rr = 0;
    for (let d = 0; d < M; d++) {
      x[d] += alpha * p[d];
      r[d] -= alpha * Ap[d];
      rr += r[d] * r[d];
    }
    if (Math.sqrt(rr) <= 1e-8 * r0) {
      converged = true;
      it++;
      break;
    }
    pre(r, z);
    let rz2 = 0;
    for (let d = 0; d < M; d++) rz2 += r[d] * z[d];
    const beta = rz2 / rz;
    rz = rz2;
    for (let d = 0; d < M; d++) p[d] = z[d] + beta * p[d];
    if (input.progress && !whole && it % 20 === 0) input.progress(Math.min(0.99, Math.log(r0 / Math.sqrt(rr)) / Math.log(1e8)));
  }
  // (Rounding is all that is left to better on a very thin wall: near enough.)
  if (!converged && whole) {
    let rr = 0;
    for (let d = 0; d < M; d++) rr += r[d] * r[d];
    converged = Math.sqrt(rr) <= 1e-5 * r0;
  }
  const u = new Float64Array(N);
  for (let d = 0; d < N; d++) if (id[d] >= 0) u[d] = x[id[d]] * sc[id[d]];

  // The stress per triangle (its two sides), then per node (by area).
  const vmE = new Float64Array(ne);
  const nodeVm = new Float64Array(nn), nodePull = new Float64Array(nn), nodeW = new Float64Array(nn);
  const vms: number[] = [];
  const g = new Float64Array(18);
  for (const e of elems) {
    const fr = frames[e];
    if (!(fr.area > 1e-14)) continue;
    for (let a = 0; a < 3; a++) for (let c = 0; c < 6; c++) g[6 * a + c] = u[6 * T[3 * e + a] + c];
    const { vm: worst, pull } = wallStress(fr, g, mat.E, mat.nu, t);
    vmE[e] = worst;
    vms.push(worst);
    for (let a = 0; a < 3; a++) ((nodeVm[T[3 * e + a]] += worst * fr.area), (nodePull[T[3 * e + a]] += pull * fr.area), (nodeW[T[3 * e + a]] += fr.area));
  }
  const nodeMost: ShellResult["nodeMost"] = { vm: 0, at: [0, 0, 0], pull: 0, pullAt: [0, 0, 0] };
  for (let i = 0; i < nn; i++) {
    nodeVm[i] = nodeW[i] > 0 ? nodeVm[i] / nodeW[i] : 0;
    nodePull[i] = nodeW[i] > 0 ? nodePull[i] / nodeW[i] : 0;
    if (nodeVm[i] > nodeMost.vm) ((nodeMost.vm = nodeVm[i]), (nodeMost.at = node(i)));
    if (nodePull[i] > nodeMost.pull) ((nodeMost.pull = nodePull[i]), (nodeMost.pullAt = node(i)));
  }
  let maxDisplacement = 0;
  for (let i = 0; i < nn; i++) if (used[i]) maxDisplacement = Math.max(maxDisplacement, Math.hypot(u[6 * i], u[6 * i + 1], u[6 * i + 2]));
  const maxStress = vms.reduce((a, b) => Math.max(a, b), 0);
  const sorted = Float64Array.from(vms).sort();
  const stress99 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))] : 0;

  // On the body's own corners: the nearest node's (a face across the wall takes this side's).
  const At = more.points ?? Pp;
  const nv = At.length / 3;
  const vertexU = new Float32Array(nv * 3), vertexVm = new Float32Array(nv), vertexPull = new Float32Array(nv);
  const s = Math.max(L, t * 2);
  const cells = new Map<string, number[]>();
  for (let i = 0; i < nn; i++)
    if (used[i]) {
      const k = node(i).map((v) => Math.floor(v / s)).join(",");
      (cells.get(k) ?? cells.set(k, []).get(k)!).push(i);
    }
  for (let v = 0; v < nv; v++) {
    const q: Vec3 = [At[3 * v], At[3 * v + 1], At[3 * v + 2]];
    const c = q.map((x) => Math.floor(x / s));
    let best = -1, bd = Infinity;
    for (let ring = 1; ring <= 3 && best < 0; ring++)
      for (let dz = -ring; dz <= ring; dz++)
        for (let dy = -ring; dy <= ring; dy++)
          for (let dx = -ring; dx <= ring; dx++)
            for (const i of cells.get(`${c[0] + dx},${c[1] + dy},${c[2] + dz}`) ?? []) {
              const d = len(sub(node(i), q));
              if (d < bd) ((bd = d), (best = i));
            }
    if (best < 0) continue;
    vertexU[3 * v] = u[6 * best];
    vertexU[3 * v + 1] = u[6 * best + 1];
    vertexU[3 * v + 2] = u[6 * best + 2];
    vertexVm[v] = nodeVm[best];
    vertexPull[v] = nodePull[best];
  }
  return {
    thickness: t,
    triangles: elems.length,
    nodes: nn,
    vertexU,
    vertexVm,
    vertexPull,
    nodeMost,
    maxStress,
    stress99,
    maxDisplacement,
    work: f.reduce((s, x, d) => s + x * u[d], 0),
    safety: maxStress > 0 ? mat.yield / maxStress : Infinity,
    fixedNodes: fixedList.length,
    loadNodes,
    iterations: it,
    converged,
    loose,
  };
}

export function pointTri2(p: Vec3, t: Vec3[]): number {
  const [a, b, c] = t;
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return dot(ap, ap);
  const bp = sub(p, b);
  const d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return dot(bp, bp);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    const q = sub(ap, [ab[0] * v, ab[1] * v, ab[2] * v]);
    return dot(q, q);
  }
  const cp = sub(p, c);
  const d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return dot(cp, cp);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    const q = sub(ap, [ac[0] * w, ac[1] * w, ac[2] * w]);
    return dot(q, q);
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    const q = sub(bp, [(c[0] - b[0]) * w, (c[1] - b[1]) * w, (c[2] - b[2]) * w]);
    return dot(q, q);
  }
  const den = 1 / (va + vb + vc);
  const v = vb * den, w = vc * den;
  const q = sub(ap, [ab[0] * v + ac[0] * w, ab[1] * v + ac[1] * w, ab[2] * v + ac[2] * w]);
  return dot(q, q);
}
