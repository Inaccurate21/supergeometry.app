// Port of mesh2cad (MIT, © 2026 gregfranco) – see THIRD-PARTY-NOTICES.md
//
// Analytic surfaces and their least-squares fitting (the original's fit.py).
//
// Planes and spheres are fitted directly. Cylinders, cones and tori are all surfaces of revolution: their axis is
// found from the facet normals (every normal line of a surface of revolution meets the axis), the points are then
// mapped to (rho, z) profile coordinates where the profile is a vertical line (cylinder), a slanted line (cone) or a
// circle (torus), and finally everything is refined with Levenberg-Marquardt on true point-to-surface distances.
//
// In place of numpy and scipy: plain arrays, the small solvers of ./linalg, and a Levenberg-Marquardt of our own
// (lm) whose Jacobian is taken by forward differences, as the original's batched one is.

import { add, addScaled, cloudAxes, cross, dot, eighSym, lstsq, mean, norm, perpBasis, pinvSym3, scale, solve, sub, unit, type V3 } from "./linalg";

export type Kind = "plane" | "cylinder" | "sphere" | "cone" | "torus" | "bspline";
/** Which surface is the simpler one, when two explain a region alike. */
export const SIMPLICITY: Record<Kind, number> = { plane: 0, cylinder: 1, sphere: 2, cone: 3, torus: 4, bspline: 5 };

// ----------------------------------------------------------------- primitives

/** A surface: the signed distance of points to it (+ along its natural normal) and its natural unit normal there. */
export abstract class Prim {
  abstract readonly kind: Kind;
  /** Signed distance of one point. */
  abstract dist1(p: V3): number;
  /** Natural unit normal at (the foot of) one point. */
  abstract normal1(p: V3): V3;
  abstract params(): Record<string, number | V3>;

  dist(P: V3[]): Float64Array {
    const out = new Float64Array(P.length);
    for (let i = 0; i < P.length; i++) out[i] = this.dist1(P[i]);
    return out;
  }
  normal(P: V3[]): V3[] {
    return P.map((p) => this.normal1(p));
  }
  /** The largest |distance| of the points. */
  maxDist(P: V3[]): number {
    let m = 0;
    for (const p of P) m = Math.max(m, Math.abs(this.dist1(p)));
    return m;
  }
  toString(): string {
    const p = this.params();
    const r = (v: number) => Math.round(v * 1e4) / 1e4;
    return `${this.kind}{${Object.keys(p)
      .map((k) => `${k}: ${Array.isArray(p[k]) ? `[${(p[k] as V3).map(r).join(", ")}]` : r(p[k] as number)}`)
      .join(", ")}}`;
  }
}

export class Plane extends Prim {
  readonly kind = "plane" as const;
  readonly o: V3;
  readonly n: V3;
  constructor(o: V3, n: V3) {
    super();
    this.o = [o[0], o[1], o[2]];
    this.n = unit(n);
  }
  dist1(p: V3): number {
    return (p[0] - this.o[0]) * this.n[0] + (p[1] - this.o[1]) * this.n[1] + (p[2] - this.o[2]) * this.n[2];
  }
  normal1(): V3 {
    return [this.n[0], this.n[1], this.n[2]];
  }
  params() {
    return { point: this.o, normal: this.n };
  }
}

export class Sphere extends Prim {
  readonly kind = "sphere" as const;
  readonly c: V3;
  readonly r: number;
  constructor(c: V3, r: number) {
    super();
    this.c = [c[0], c[1], c[2]];
    this.r = r;
  }
  dist1(p: V3): number {
    return Math.hypot(p[0] - this.c[0], p[1] - this.c[1], p[2] - this.c[2]) - this.r;
  }
  normal1(p: V3): V3 {
    return unit(sub(p, this.c));
  }
  params() {
    return { center: this.c, radius: this.r };
  }
}

/** A surface of revolution about the axis through `o` along `a`. */
export abstract class Rev extends Prim {
  readonly o: V3;
  a: V3;
  constructor(o: V3, a: V3) {
    super();
    this.o = [o[0], o[1], o[2]];
    this.a = unit(a);
  }
  /** A point as (distance from the axis, height along it, unit direction away from the axis). */
  rz(p: V3): { rho: number; z: number; er: V3 } {
    const rel = sub(p, this.o);
    const z = dot(rel, this.a);
    const rad = addScaled(rel, this.a, -z);
    const rho = norm(rad);
    return { rho, z, er: rho === 0 ? rad : scale(rad, 1 / rho) };
  }
}

export class Cylinder extends Rev {
  readonly kind = "cylinder" as const;
  readonly R: number;
  constructor(o: V3, a: V3, R: number) {
    super(o, a);
    this.R = R;
  }
  dist1(p: V3): number {
    return this.rz(p).rho - this.R;
  }
  normal1(p: V3): V3 {
    return this.rz(p).er;
  }
  params() {
    return { point: this.o, axis: this.a, radius: this.R };
  }
}

/** A cone: its apex at o + z0·a, rho = (z - z0)·tan(alpha). */
export class Cone extends Rev {
  readonly kind = "cone" as const;
  z0: number;
  alpha: number;
  constructor(o: V3, a: V3, z0: number, alpha: number) {
    super(o, a);
    this.z0 = z0;
    // The same surface for alpha and alpha ± π (the normal flips; callers work the side out again).
    const half = Math.PI / 2;
    this.alpha = ((((alpha + half) % Math.PI) + Math.PI) % Math.PI) - half;
    if (this.alpha < 0) {
      // As a rule: it opens toward +a.
      this.a = scale(this.a, -1);
      this.z0 = -this.z0;
      this.alpha = -this.alpha;
    }
  }
  get apex(): V3 {
    return addScaled(this.o, this.a, this.z0);
  }
  dist1(p: V3): number {
    const { rho, z } = this.rz(p);
    return rho * Math.cos(this.alpha) - (z - this.z0) * Math.sin(this.alpha);
  }
  normal1(p: V3): V3 {
    const { er } = this.rz(p);
    return unit(addScaled(scale(er, Math.cos(this.alpha)), this.a, -Math.sin(this.alpha)));
  }
  params() {
    return { apex: this.apex, axis: this.a, semi_angle: this.alpha };
  }
}

export class Torus extends Rev {
  readonly kind = "torus" as const;
  readonly zc: number;
  readonly R: number;
  readonly r: number;
  constructor(o: V3, a: V3, zc: number, R: number, r: number) {
    super(o, a);
    this.zc = zc;
    this.R = R;
    this.r = r;
  }
  get center(): V3 {
    return addScaled(this.o, this.a, this.zc);
  }
  dist1(p: V3): number {
    const { rho, z } = this.rz(p);
    return Math.hypot(rho - this.R, z - this.zc) - this.r;
  }
  normal1(p: V3): V3 {
    const { rho, z, er } = this.rz(p);
    return unit(addScaled(scale(er, rho - this.R), this.a, z - this.zc));
  }
  params() {
    return { center: this.center, axis: this.a, major: this.R, minor: this.r };
  }
}

// ----------------------------------------------------------------- fitting

/** The plane through the middle of the points, square to the direction they spread least along. */
export function fitPlane(P: V3[]): Plane {
  const c = cloudAxes(P);
  return new Plane(c.center, c.axes[2]);
}

export function fitSphere(P: V3[]): Sphere | null {
  // (About the points' middle: the same sphere, and numbers that the normal equations keep their places with.)
  const m = mean(P);
  const A: number[][] = [];
  const b: number[] = [];
  for (const p of P) {
    const q = sub(p, m);
    A.push([2 * q[0], 2 * q[1], 2 * q[2], 1]);
    b.push(dot(q, q));
  }
  const sol = lstsq(A, b);
  if (!sol) return null;
  const c: V3 = [sol[0], sol[1], sol[2]];
  const r2 = sol[3] + dot(c, c);
  if (!Number.isFinite(r2) || r2 <= 0) return null;
  const s = new Sphere(add(c, m), Math.sqrt(r2));
  try {
    return refineSphere(P, s.c, s.r);
  } catch {
    return s;
  }
}

/**
 * The axis line that meets all the normal lines (Pottmann's linear-complex fit): a point of it and its unit
 * direction, or null.
 */
export function axisFromNormals(C: V3[], N0: V3[], W?: ArrayLike<number>): [V3, V3] | null {
  // Pluecker coordinates (p × n, n) of each normal line; M = Σ w L Lᵀ.
  const M = Array.from({ length: 6 }, () => new Array<number>(6).fill(0));
  for (let i = 0; i < C.length; i++) {
    const n = unit(N0[i]);
    const m = cross(C[i], n);
    const L = [m[0], m[1], m[2], n[0], n[1], n[2]];
    const w = W ? W[i] : 1;
    for (let p = 0; p < 6; p++) for (let q = p; q < 6; q++) M[p][q] += w * L[p] * L[q];
  }
  for (let p = 0; p < 6; p++) for (let q = 0; q < p; q++) M[p][q] = M[q][p];
  // The condition Σ (c̄·n + c·(p × n))² with |c| = 1, x = (c, c̄): c̄ eliminated.
  const blk = (r0: number, c0: number) => [0, 1, 2].map((i) => [0, 1, 2].map((j) => M[r0 + i][c0 + j]));
  const A = blk(0, 0);
  const B = blk(0, 3);
  const Ct = blk(3, 3);
  const CtInv = pinvSym3(Ct, 1e-12);
  const mul = (X: number[][], Y: number[][]) => X.map((row) => [0, 1, 2].map((j) => row[0] * Y[0][j] + row[1] * Y[1][j] + row[2] * Y[2][j]));
  const T = (X: number[][]) => [0, 1, 2].map((i) => [0, 1, 2].map((j) => X[j][i]));
  const BC = mul(B, CtInv);
  const BCB = mul(BC, T(B));
  const S = A.map((row, i) => row.map((v, j) => v - BCB[i][j]));
  const e = eighSym(S.map((row, i) => row.map((v, j) => (v + S[j][i]) / 2)));
  const c: V3 = [e.vectors[0][0], e.vectors[0][1], e.vectors[0][2]];
  const nc = norm(c);
  if (!(nc >= 1e-12)) return null;
  // c̄ = -Ct⁻¹ Bᵀ c
  const Btc = [0, 1, 2].map((i) => B[0][i] * c[0] + B[1][i] * c[1] + B[2][i] * c[2]);
  let cbar: V3 = [0, 1, 2].map((i) => -(CtInv[i][0] * Btc[0] + CtInv[i][1] * Btc[1] + CtInv[i][2] * Btc[2])) as V3;
  const a = scale(c, 1 / nc);
  cbar = scale(cbar, 1 / nc);
  const pitch = dot(a, cbar);
  // The moment of the axis line, and from it the axis's point nearest the origin.
  const m = addScaled(cbar, a, -pitch);
  const o = cross(a, m);
  return o.every(Number.isFinite) ? [o, a] : null;
}

/**
 * A small Levenberg-Marquardt: `resid(x)` gives the residuals for the parameters x; the Jacobian is taken by forward
 * differences. `target`: a fit still far from it and barely moving is given up (it would not be used anyway).
 */
export function lm(resid: (x: number[]) => Float64Array, x0: number[], o: { iters?: number; xtol?: number; ftol?: number; target?: number } = {}): number[] {
  const iters = o.iters ?? 25;
  const xtol = o.xtol ?? 1e-13;
  const ftol = o.ftol ?? 1e-7;
  let x = x0.slice();
  const k = x.length;
  let r = resid(x);
  const sq = (v: Float64Array) => {
    let s = 0;
    for (let i = 0; i < v.length; i++) s += v[i] * v[i];
    return s;
  };
  let cost = sq(r);
  let lam = 1e-3;
  let gain = 1;
  const hist = [cost];
  for (let it = 0; it < iters; it++) {
    const n = r.length;
    // J[:, j] = (r(x + h_j e_j) - r(x)) / h_j
    const cols: Float64Array[] = [];
    for (let j = 0; j < k; j++) {
      const h = 1e-7 * Math.max(1, Math.abs(x[j]));
      const xj = x.slice();
      xj[j] += h;
      const rj = resid(xj);
      const col = new Float64Array(n);
      for (let i = 0; i < n; i++) col[i] = (rj[i] - r[i]) / h;
      cols.push(col);
    }
    const A = Array.from({ length: k }, () => new Array<number>(k).fill(0));
    const g = new Array<number>(k).fill(0);
    for (let p = 0; p < k; p++) {
      let gp = 0;
      for (let i = 0; i < n; i++) gp += cols[p][i] * r[i];
      g[p] = gp;
      for (let q = p; q < k; q++) {
        let s = 0;
        for (let i = 0; i < n; i++) s += cols[p][i] * cols[q][i];
        A[p][q] = s;
        A[q][p] = s;
      }
    }
    let improved = false;
    let dx: number[] = new Array<number>(k).fill(0);
    for (let tries = 0; tries < 8; tries++) {
      const step = solve(
        A.map((row, i) => row.map((v, j) => (i === j ? v + lam * (A[i][i] + 1e-12) : v))),
        g.map((v) => -v),
      );
      if (!step) {
        lam *= 10;
        continue;
      }
      dx = step;
      const xn = x.map((v, i) => v + dx[i]);
      const rn = resid(xn);
      const cn = sq(rn);
      if (Number.isFinite(cn) && cn < cost) {
        gain = (cost - cn) / Math.max(cost, 1e-300);
        x = xn;
        r = rn;
        cost = cn;
        lam = Math.max(lam * 0.2, 1e-12);
        improved = true;
        break;
      }
      lam *= 10;
    }
    const xmax = Math.max(1, ...x.map(Math.abs));
    if (!improved || Math.max(...dx.map(Math.abs)) < xtol * xmax || cost < 1e-30 || gain < ftol) break;
    hist.push(cost);
    if (o.target !== undefined && it >= 4) {
      let worst = 0;
      for (let i = 0; i < r.length; i++) worst = Math.max(worst, Math.abs(r[i]));
      if (worst > 5 * o.target && hist[hist.length - 1] > 0.5 * hist[hist.length - 3]) break;
    }
  }
  return x;
}

type RevKind = "cylinder" | "cone" | "torus";

/** A surface of revolution refined on true distances. prof: cylinder [R], cone [z0, alpha], torus [zc, R, r]. */
function refineRev(kind: RevKind, P: V3[], o: V3, a: V3, prof: number[], target?: number): Cylinder | Cone | Torus {
  const [e1, e2] = perpBasis(a);
  const n = P.length;
  const resid = (X: number[]): Float64Array => {
    const A = unit([a[0] + X[0] * e1[0] + X[1] * e2[0], a[1] + X[0] * e1[1] + X[1] * e2[1], a[2] + X[0] * e1[2] + X[1] * e2[2]]);
    const O: V3 = [o[0] + X[2] * e1[0] + X[3] * e2[0], o[1] + X[2] * e1[1] + X[3] * e2[1], o[2] + X[2] * e1[2] + X[3] * e2[2]];
    const out = new Float64Array(n);
    const ca = kind === "cone" ? Math.cos(X[5]) : 0;
    const sa = kind === "cone" ? Math.sin(X[5]) : 0;
    for (let i = 0; i < n; i++) {
      const rx = P[i][0] - O[0];
      const ry = P[i][1] - O[1];
      const rz = P[i][2] - O[2];
      const z = rx * A[0] + ry * A[1] + rz * A[2];
      const rho = Math.hypot(rx - z * A[0], ry - z * A[1], rz - z * A[2]);
      out[i] = kind === "cylinder" ? rho - X[4] : kind === "cone" ? rho * ca - (z - X[4]) * sa : Math.hypot(rho - X[5], z - X[4]) - X[6];
    }
    return out;
  };
  const x0 = [0, 0, 0, 0, ...prof];
  let x = x0;
  try {
    x = lm(resid, x0, { target });
  } catch {
    x = x0;
  }
  const aa = unit([a[0] + x[0] * e1[0] + x[1] * e2[0], a[1] + x[0] * e1[1] + x[1] * e2[1], a[2] + x[0] * e1[2] + x[1] * e2[2]]);
  const oo: V3 = [o[0] + x[2] * e1[0] + x[3] * e2[0], o[1] + x[2] * e1[1] + x[3] * e2[1], o[2] + x[2] * e1[2] + x[3] * e2[2]];
  if (kind === "cylinder") return new Cylinder(oo, aa, Math.abs(x[4]));
  if (kind === "cone") return new Cone(oo, aa, x[4], x[5]);
  return new Torus(oo, aa, x[4], Math.abs(x[5]), Math.abs(x[6]));
}

function refineSphere(P: V3[], c: V3, r: number): Sphere {
  const resid = (X: number[]): Float64Array => {
    const out = new Float64Array(P.length);
    for (let i = 0; i < P.length; i++) out[i] = Math.hypot(P[i][0] - X[0], P[i][1] - X[1], P[i][2] - X[2]) - X[3];
    return out;
  };
  const x = lm(resid, [c[0], c[1], c[2], r]);
  return new Sphere([x[0], x[1], x[2]], Math.abs(x[3]));
}

function makeRev(kind: RevKind, o: V3, a: V3, prof: number[]): Cylinder | Cone | Torus {
  if (kind === "cylinder") return new Cylinder(o, a, Math.abs(prof[0]));
  if (kind === "cone") return new Cone(o, a, prof[0], prof[1]);
  return new Torus(o, a, prof[0], Math.abs(prof[1]), Math.abs(prof[2]));
}

/** A point of an axis whose direction `a` is known: where the normal lines, seen along it, meet best. */
export function axisPoint(C: V3[], N: V3[], a: V3): V3 | null {
  const [e1, e2] = perpBasis(a);
  const n = C.length;
  // A = n·I - Σ n2 n2ᵀ, b = Σ c2 - Σ n2 (n2·c2)
  let a00 = n;
  let a01 = 0;
  let a11 = n;
  let b0 = 0;
  let b1 = 0;
  for (let i = 0; i < n; i++) {
    const nn = unit(N[i]);
    let nx = dot(nn, e1);
    let ny = dot(nn, e2);
    const l = Math.hypot(nx, ny);
    if (l > 0) (nx /= l), (ny /= l);
    const cx = dot(C[i], e1);
    const cy = dot(C[i], e2);
    const along = nx * cx + ny * cy;
    a00 -= nx * nx;
    a01 -= nx * ny;
    a11 -= ny * ny;
    b0 += cx - nx * along;
    b1 += cy - ny * along;
  }
  const q = solve(
    [
      [a00, a01],
      [a01, a11],
    ],
    [b0, b1],
  );
  if (!q) return null;
  return add(scale(e1, q[0]), scale(e2, q[1]));
}

/** axisPoint for many candidate directions: (point, unit direction) for each that gives one. */
function axisPoints(C: V3[], N: V3[], Ds: V3[]): [V3, V3][] {
  const out: [V3, V3][] = [];
  const n = C.length;
  for (const d0 of Ds) {
    const d = unit(d0);
    const [e1, e2] = perpBasis(d);
    let a00 = n;
    let a01 = 0;
    let a11 = n;
    let b0 = 0;
    let b1 = 0;
    for (let i = 0; i < n; i++) {
      const nn = unit(N[i]);
      let nx = dot(nn, e1);
      let ny = dot(nn, e2);
      const l = Math.hypot(nx, ny);
      if (l > 0) (nx /= l), (ny /= l);
      const cx = dot(C[i], e1);
      const cy = dot(C[i], e2);
      const along = nx * cx + ny * cy;
      a00 -= nx * nx;
      a01 -= nx * ny;
      a11 -= ny * ny;
      b0 += cx - nx * along;
      b1 += cy - ny * along;
    }
    const det = a00 * a11 - a01 * a01;
    if (!(Math.abs(det) > 1e-12 * Math.max(1, n * n))) continue;
    const q = solve(
      [
        [a00, a01],
        [a01, a11],
      ],
      [b0, b1],
    );
    if (q) out.push([add(scale(e1, q[0]), scale(e2, q[1])), d]);
  }
  return out;
}

/**
 * The profile fitted in closed form for one candidate axis: how far the points are from it to begin with (Infinity:
 * the axis is of no use) and the profile's parameters.
 */
function screenStart(kind: RevKind, P: V3[], o: V3, a: V3): { e0: number; prof: number[] } {
  const n = P.length;
  const rho = new Float64Array(n);
  const z = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const rx = P[i][0] - o[0];
    const ry = P[i][1] - o[1];
    const rz = P[i][2] - o[2];
    z[i] = rx * a[0] + ry * a[1] + rz * a[2];
    rho[i] = Math.hypot(rx - z[i] * a[0], ry - z[i] * a[1], rz - z[i] * a[2]);
  }
  const avg = (v: Float64Array) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += v[i];
    return s / n;
  };
  if (kind === "cylinder") {
    const R = avg(rho);
    let e0 = 0;
    for (let i = 0; i < n; i++) e0 = Math.max(e0, Math.abs(rho[i] - R));
    return { e0: Number.isFinite(e0) ? e0 : Infinity, prof: [R] };
  }
  if (kind === "cone") {
    const zm = avg(z);
    const rm = avg(rho);
    let szz = 0;
    let szr = 0;
    let zmin = Infinity;
    let zmax = -Infinity;
    for (let i = 0; i < n; i++) {
      const dz = z[i] - zm;
      szz += dz * dz;
      szr += dz * (rho[i] - rm);
      zmin = Math.min(zmin, z[i]);
      zmax = Math.max(zmax, z[i]);
    }
    let k = szr / (szz > 0 ? szz : 1);
    const b = rm - k * zm;
    const valid = zmax - zmin >= 1e-9 && Math.abs(k) >= 1e-6;
    if (!valid) k = 1;
    const z0 = -b / k;
    const al = Math.atan(k);
    let e0 = 0;
    for (let i = 0; i < n; i++) e0 = Math.max(e0, Math.abs(rho[i] * Math.cos(al) - (z[i] - z0) * Math.sin(al)));
    return { e0: valid && Number.isFinite(e0) ? e0 : Infinity, prof: [z0, al] };
  }
  // Torus: the circle through the (rho, z) profile points, about their middle (for the numbers' sake).
  const rm = avg(rho);
  const zm = avg(z);
  const MtM = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const rhs = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const x = rho[i] - rm;
    const y = z[i] - zm;
    const row = [2 * x, 2 * y, 1];
    const t = x * x + y * y;
    for (let p = 0; p < 3; p++) {
      rhs[p] += row[p] * t;
      for (let q = 0; q < 3; q++) MtM[p][q] += row[p] * row[q];
    }
  }
  const tr = MtM[0][0] + MtM[1][1] + MtM[2][2];
  for (let p = 0; p < 3; p++) MtM[p][p] += 1e-14 * tr;
  const sol = solve(MtM, rhs);
  if (!sol) return { e0: Infinity, prof: [0, 0, 0] };
  const [cx, cy] = sol;
  const r = Math.sqrt(Math.max(sol[2] + cx * cx + cy * cy, 1e-30));
  const rc = cx + rm;
  const zc = cy + zm;
  let e0 = 0;
  for (let i = 0; i < n; i++) e0 = Math.max(e0, Math.abs(Math.hypot(rho[i] - rc, z[i] - zc) - r));
  const bad = !Number.isFinite(e0) || !Number.isFinite(rc) || rc > 1e4 || r > 1e4;
  return { e0: bad ? Infinity : e0, prof: [zc, rc, r] };
}

/** The axes to start from: [for tori, for cylinders and cones]. */
export type AxisStarts = [[V3, V3][], [V3, V3][]];

/** The axis starts shared by the cylinder, cone and torus candidates of one group of patches. */
export function revolutionAxes(C: V3[] | null, N: V3[] | null, W?: ArrayLike<number>, axis?: [V3, V3] | null, extraAxes: [V3, V3][] = [], extraDirs: V3[] = []): AxisStarts {
  const cands: [V3, V3][] = [...extraAxes];
  if (C && N && extraDirs.length) cands.push(...axisPoints(C, N, extraDirs));
  if (axis) cands.push(axis);
  else if (C && N) {
    const ax = axisFromNormals(C, N, W);
    if (ax) cands.push(ax);
  }
  const ruled = [...cands];
  if (!axis && C && N && N.length >= 2) {
    // The directions of the cloud of normals: those of a cylinder or a cone make one angle with the axis, so the
    // axis is the direction the cloud is thinnest along.
    const Nn = N.map(unit);
    const a = cloudAxes(Nn).axes[2];
    const q = axisPoint(C, Nn, a);
    if (q) ruled.push([q, a]);
  }
  return [cands, ruled];
}

/**
 * A surface of revolution fitted to the points P; C, N, W are the patches' middles, normals and areas the axis is
 * looked for with. `screen`: starts further off than this are not tried; `exact`: a start this close needs no
 * refining; `good`: close enough to stop at.
 */
export function fitRevolution(
  kind: RevKind,
  P: V3[],
  C: V3[] | null = null,
  N: V3[] | null = null,
  W?: ArrayLike<number>,
  o: { axis?: [V3, V3] | null; screen?: number; extraAxes?: [V3, V3][]; extraDirs?: V3[]; exact?: number; good?: number; preparedAxes?: AxisStarts } = {},
): Cylinder | Cone | Torus | null {
  const exact = o.exact ?? 1e-9;
  const prepared = o.preparedAxes ?? revolutionAxes(C, N, W, o.axis, o.extraAxes, o.extraDirs);
  const cands = prepared[kind === "torus" ? 0 : 1];
  if (!cands.length || (kind === "torus" && P.length < 6)) return null;
  const starts = cands.map(([co, ca]) => {
    const a = unit(ca);
    return { o: co, a, ...screenStart(kind, P, co, a) };
  });
  let idx = starts.map((_, i) => i).filter((i) => Number.isFinite(starts[i].e0) && (o.screen === undefined || starts[i].e0 <= o.screen));
  if (!idx.length) return null;
  // Only the most promising starts get the (costly) refinement.
  idx = idx.sort((i, j) => starts[i].e0 - starts[j].e0 || i - j).slice(0, 2);
  let best: { prim: Cylinder | Cone | Torus; err: number } | null = null;
  for (const i of idx) {
    const s = starts[i];
    let prim: Cylinder | Cone | Torus;
    let err: number;
    if (s.e0 < exact) {
      prim = makeRev(kind, s.o, s.a, s.prof);
      err = s.e0;
    } else {
      try {
        prim = refineRev(kind, P, s.o, s.a, s.prof, o.good ? 2 * o.good : undefined);
        err = prim.maxDist(P);
      } catch {
        continue;
      }
      if (!Number.isFinite(err)) continue;
    }
    if (!best || err < best.err) best = { prim, err };
    // Good enough: the runner-up start is not tried.
    if (best.err < Math.max(exact, o.good ?? 0)) break;
  }
  return best ? best.prim : null;
}

/** A surface of the same kind fitted again, starting from what it is now. */
export function refit(prim: Prim, P: V3[]): Prim | null {
  if (prim instanceof Plane) return fitPlane(P);
  if (prim instanceof Sphere) {
    try {
      return refineSphere(P, prim.c, prim.r);
    } catch {
      return prim;
    }
  }
  if (prim instanceof Cylinder) return refineRev("cylinder", P, prim.o, prim.a, [prim.R]);
  if (prim instanceof Cone) return refineRev("cone", P, prim.o, prim.a, [prim.z0, prim.alpha]);
  if (prim instanceof Torus) return refineRev("torus", P, prim.o, prim.a, [prim.zc, prim.R, prim.r]);
  return prim;
}
