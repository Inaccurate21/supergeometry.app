// Port of mesh2cad (MIT, © 2026 gregfranco) – see THIRD-PARTY-NOTICES.md
//
// Smooth B-spline surfaces for mesh regions that are not planes, cylinders, cones, spheres or tori (the original's
// freeform.py).
//
// The region (a disk-like patch of triangles) is flattened with a least-squares conformal map, and a bicubic
// B-spline surface is fitted to its vertices by regularised least squares, adding control points until the fit is
// within tolerance.
//
// In place of the original's libraries: the conformal map is solved here by conjugate gradients on its normal
// equations (the original called igl.lscm), the B-spline basis is evaluated directly (Cox-de Boor; the original used
// scipy's design matrices), and the fit's few hundred unknowns are solved densely, as the original does.

import { cloudAxes, cross, dot, norm, sub, unit, type V3 } from "./linalg";
import { fitPlane, Prim } from "./fit";
import { Region, type Segmenter } from "./segment";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type OC = any;

const MARGIN = 0.06;
type UV = [number, number];

// ----------------------------------------------------------------- B-spline basis

/** Clamped uniform knots for n control points of degree deg. */
export function knots(n: number, deg = 3): number[] {
  const out: number[] = [];
  for (let i = 0; i < deg; i++) out.push(0);
  const m = n - deg;
  for (let i = 0; i <= m; i++) out.push(i / m);
  for (let i = 0; i < deg; i++) out.push(1);
  return out;
}

/** The knot span holding t, and the deg+1 basis values (and first derivatives) there. */
function basis(t0: number, k: number[], n: number, deg: number): { span: number; N: number[]; dN: number[] } {
  const t = Math.min(Math.max(t0, 0), 1 - 1e-12);
  let span = deg;
  while (span < n - 1 && t >= k[span + 1]) span++;
  // Cox-de Boor, the triangular table of the basis functions of each degree.
  const ndu: number[][] = Array.from({ length: deg + 1 }, () => new Array(deg + 1).fill(0));
  const left = new Array(deg + 1).fill(0);
  const right = new Array(deg + 1).fill(0);
  ndu[0][0] = 1;
  for (let j = 1; j <= deg; j++) {
    left[j] = t - k[span + 1 - j];
    right[j] = k[span + j] - t;
    let saved = 0;
    for (let r = 0; r < j; r++) {
      ndu[j][r] = right[r + 1] + left[j - r];
      const tmp = ndu[j][r] ? ndu[r][j - 1] / ndu[j][r] : 0;
      ndu[r][j] = saved + right[r + 1] * tmp;
      saved = left[j - r] * tmp;
    }
    ndu[j][j] = saved;
  }
  const N = Array.from({ length: deg + 1 }, (_, j) => ndu[j][deg]);
  // First derivatives from the basis of one degree lower.
  const dN = new Array(deg + 1).fill(0);
  for (let r = 0; r <= deg; r++) {
    let d = 0;
    if (r >= 1) {
      const den = ndu[deg][r - 1];
      if (den) d += ndu[r - 1][deg - 1] / den;
    }
    if (r <= deg - 1) {
      const den = ndu[deg][r];
      if (den) d -= ndu[r][deg - 1] / den;
    }
    dN[r] = deg * d;
  }
  return { span, N, dN };
}

/** One row of the design matrix: the control points a (u, v) depends on, and how much. */
function designRow(u: number, v: number, nu: number, nv: number, ku: number[], kv: number[], deg: number): { idx: number[]; w: number[] } {
  const bu = basis(u, ku, nu, deg);
  const bv = basis(v, kv, nv, deg);
  const idx: number[] = [];
  const w: number[] = [];
  for (let a = 0; a <= deg; a++)
    for (let b = 0; b <= deg; b++) {
      const wt = bu.N[a] * bv.N[b];
      if (!wt) continue;
      idx.push((bu.span - deg + a) * nv + (bv.span - deg + b));
      w.push(wt);
    }
  return { idx, w };
}

// ----------------------------------------------------------------- the surface

/** A fitted bicubic B-spline surface over the unit square. */
export class BSplineSurf extends Prim {
  readonly kind = "bspline" as const;
  readonly nu: number;
  readonly nv: number;
  /** nu × nv control points, row by row (u major). */
  readonly ctrl: V3[];
  readonly ku: number[];
  readonly kv: number[];
  readonly deg: number;
  /** The fit's largest error. */
  readonly err: number;
  /** The (u, v) of each vertex of the region (vids: those vertices, in increasing order). */
  uv: UV[] | null = null;
  vids: Int32Array | null = null;
  /** A coarse grid of the surface's points, to start the search for a point's nearest point on it. */
  private grid: { u: number; v: number; p: V3 }[] | null = null;

  constructor(nu: number, nv: number, ctrl: V3[], ku: number[], kv: number[], deg: number, err = 0) {
    super();
    this.nu = nu;
    this.nv = nv;
    this.ctrl = ctrl;
    this.ku = ku;
    this.kv = kv;
    this.deg = deg;
    this.err = err;
  }

  /** The point at (u, v) and its two first derivatives. */
  evalD(u: number, v: number): { p: V3; du: V3; dv: V3 } {
    const bu = basis(u, this.ku, this.nu, this.deg);
    const bv = basis(v, this.kv, this.nv, this.deg);
    const p: V3 = [0, 0, 0];
    const du: V3 = [0, 0, 0];
    const dv: V3 = [0, 0, 0];
    for (let a = 0; a <= this.deg; a++)
      for (let b = 0; b <= this.deg; b++) {
        const c = this.ctrl[(bu.span - this.deg + a) * this.nv + (bv.span - this.deg + b)];
        const w = bu.N[a] * bv.N[b];
        const wu = bu.dN[a] * bv.N[b];
        const wv = bu.N[a] * bv.dN[b];
        for (let k = 0; k < 3; k++) {
          p[k] += w * c[k];
          du[k] += wu * c[k];
          dv[k] += wv * c[k];
        }
      }
    return { p, du, dv };
  }

  eval(u: number, v: number): V3 {
    return this.evalD(u, v).p;
  }

  /** The (u, v) of the surface's point nearest p: the nearest of a coarse grid, then Gauss-Newton. */
  foot(p: V3): { u: number; v: number; s: V3; n: V3 } {
    if (!this.grid) {
      this.grid = [];
      const g = 24;
      for (let i = 0; i <= g; i++) for (let j = 0; j <= g; j++) this.grid.push({ u: i / g, v: j / g, p: this.eval(i / g, j / g) });
    }
    let best = this.grid[0];
    let bd = Infinity;
    for (const q of this.grid) {
      const d = (q.p[0] - p[0]) ** 2 + (q.p[1] - p[1]) ** 2 + (q.p[2] - p[2]) ** 2;
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
    let { u, v } = best;
    let e = this.evalD(u, v);
    for (let it = 0; it < 12; it++) {
      const r = sub(p, e.p);
      const a = dot(e.du, e.du);
      const b = dot(e.du, e.dv);
      const c = dot(e.dv, e.dv);
      const det = a * c - b * b;
      if (!(Math.abs(det) > 1e-30)) break;
      const gu = dot(r, e.du);
      const gv = dot(r, e.dv);
      const su = (c * gu - b * gv) / det;
      const sv = (a * gv - b * gu) / det;
      const nu = Math.min(1, Math.max(0, u + su));
      const nv = Math.min(1, Math.max(0, v + sv));
      const moved = Math.abs(nu - u) + Math.abs(nv - v);
      u = nu;
      v = nv;
      e = this.evalD(u, v);
      if (moved < 1e-12) break;
    }
    return { u, v, s: e.p, n: unit(cross(e.du, e.dv)) };
  }

  dist1(p: V3): number {
    const f = this.foot(p);
    return dot(sub(p, f.s), f.n);
  }

  normal1(p: V3): V3 {
    return this.foot(p).n;
  }

  params(): Record<string, number> {
    return { poles_u: this.nu, poles_v: this.nv, err: this.err };
  }
}

/** The kernel's own B-spline surface of a fitted one. */
export function toOcc(oc: OC, s: BSplineSurf): unknown {
  const poles = new oc.NCollection_Array2_gp_Pnt(1, s.nu, 1, s.nv);
  for (let i = 0; i < s.nu; i++)
    for (let j = 0; j < s.nv; j++) {
      const c = s.ctrl[i * s.nv + j];
      const p = new oc.gp_Pnt(c[0], c[1], c[2]);
      poles.SetValue(i + 1, j + 1, p);
      p.delete();
    }
  const km = (k: number[]) => {
    const vals: number[] = [];
    const mult: number[] = [];
    for (const x0 of k) {
      const x = Math.round(x0 * 1e12) / 1e12;
      if (vals.length && vals[vals.length - 1] === x) mult[mult.length - 1]++;
      else {
        vals.push(x);
        mult.push(1);
      }
    }
    const a = new oc.NCollection_Array1_double(1, vals.length);
    const m = new oc.NCollection_Array1_int(1, vals.length);
    vals.forEach((x, i) => {
      a.SetValue(i + 1, x);
      m.SetValue(i + 1, mult[i]);
    });
    return [a, m];
  };
  const [uk, um] = km(s.ku);
  const [vk, vm] = km(s.kv);
  const surf = new oc.Geom_BSplineSurface(poles, uk, vk, um, vm, s.deg, s.deg, false, false);
  for (const x of [poles, uk, um, vk, vm]) x.delete();
  return surf;
}

// ----------------------------------------------------------------- patches

const edgeKey = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);

/** The boundary loops of a triangle set (vertex numbers as the triangles have them). */
export function boundaryLoops(F: ArrayLike<number>[]): number[][] {
  const he = new Set<string>();
  for (const f of F) for (let k = 0; k < 3; k++) he.add(`${f[k]},${f[(k + 1) % 3]}`);
  const nxt = new Map<number, number[]>();
  for (const f of F)
    for (let k = 0; k < 3; k++) {
      const u = f[k];
      const v = f[(k + 1) % 3];
      if (!he.has(`${v},${u}`)) {
        const l = nxt.get(u);
        if (l) l.push(v);
        else nxt.set(u, [v]);
      }
    }
  const loops: number[][] = [];
  const seen = new Set<string>();
  for (const [s, ts] of nxt)
    for (const t of ts) {
      if (seen.has(`${s},${t}`)) continue;
      const loop = [s];
      let u = s;
      let v = t;
      let ok = true;
      for (;;) {
        seen.add(`${u},${v}`);
        if (v === s) break;
        loop.push(v);
        const cand = (nxt.get(v) ?? []).filter((w) => !seen.has(`${v},${w}`));
        if (!cand.length || loop.length > F.length * 3) {
          ok = false;
          break;
        }
        u = v;
        v = cand[0];
      }
      if (ok) loops.push(loop);
    }
  return loops;
}

/** A triangle set with one boundary loop and the Euler characteristic of a disk. */
export function isDisk(F: ArrayLike<number>[]): boolean {
  if (!F.length) return false;
  if (boundaryLoops(F).length !== 1) return false;
  const vs = new Set<number>();
  const es = new Set<string>();
  for (const f of F)
    for (let k = 0; k < 3; k++) {
      vs.add(f[k]);
      es.add(edgeKey(f[k], f[(k + 1) % 3]));
    }
  return vs.size - es.size + F.length === 1;
}

/**
 * Least-squares conformal map of a disk-like patch (local vertex numbers 0..V.length-1), the two boundary points
 * farthest apart pinned at (0, 0) and (1, 0), aligned to its principal axes and fitted into the unit square with a
 * margin. Null if the patch is not a disk.
 */
export function flatten(V: V3[], F: [number, number, number][]): UV[] | null {
  const loops = boundaryLoops(F);
  if (loops.length !== 1) return null;
  const es = new Set<string>();
  for (const f of F) for (let k = 0; k < 3; k++) es.add(edgeKey(f[k], f[(k + 1) % 3]));
  if (V.length - es.size + F.length !== 1) return null;
  const n = V.length;
  // The two boundary points farthest apart (the boundary sampled if long, then refined from the far one).
  const loop = loops[0];
  let i0 = loop[0];
  let i1 = loop[0];
  for (let pass = 0; pass < 3; pass++) {
    let far = i0;
    let fd = -1;
    for (const j of loop) {
      const d = norm(sub(V[j], V[i0]));
      if (d > fd) {
        fd = d;
        far = j;
      }
    }
    i1 = i0;
    i0 = far;
  }
  if (i0 === i1) return null;
  // Per triangle: grad v = R90 grad u, both rows weighted by the root of its area. Unknowns: u then v of each vertex.
  const rows: { idx: number[]; w: number[] }[] = [];
  for (const [a, b, c] of F) {
    const e1 = sub(V[b], V[a]);
    const e2 = sub(V[c], V[a]);
    const l1 = norm(e1);
    if (l1 < 1e-15) continue;
    const ex = [e1[0] / l1, e1[1] / l1, e1[2] / l1] as V3;
    const cr = cross(e1, e2);
    const A2 = norm(cr);
    if (A2 < 1e-18) continue;
    // Local 2D corners: (0,0), (l1,0), (x3,y3) - counter-clockwise about the triangle's own normal.
    const P: UV[] = [
      [0, 0],
      [l1, 0],
      [dot(e2, ex), A2 / l1],
    ];
    const s = Math.sqrt(A2 / 2) / A2; // sqrt(area) / (2 area)
    const g: UV[] = [0, 1, 2].map((j) => {
      const p1 = P[(j + 1) % 3];
      const p2 = P[(j + 2) % 3];
      return [-(p2[1] - p1[1]) * s, (p2[0] - p1[0]) * s];
    });
    const ids = [a, b, c];
    // x row: sum v_j gx_j + u_j gy_j = 0; y row: sum v_j gy_j - u_j gx_j = 0
    rows.push({ idx: [...ids, ...ids.map((x) => x + n)], w: [g[0][1], g[1][1], g[2][1], g[0][0], g[1][0], g[2][0]] });
    rows.push({ idx: [...ids, ...ids.map((x) => x + n)], w: [-g[0][0], -g[1][0], -g[2][0], g[0][1], g[1][1], g[2][1]] });
  }
  // Pinned: u(i0)=0, v(i0)=0, u(i1)=1, v(i1)=0. Free unknowns renumbered.
  const fixed = new Map<number, number>([
    [i0, 0],
    [i0 + n, 0],
    [i1, 1],
    [i1 + n, 0],
  ]);
  const col = new Int32Array(2 * n).fill(-1);
  let nf = 0;
  for (let k = 0; k < 2 * n; k++) if (!fixed.has(k)) col[k] = nf++;
  // Normal equations, kept sparse: M = A^T A (free part), rhs = -A^T (A_fixed x_fixed).
  const M: Map<number, number>[] = Array.from({ length: nf }, () => new Map());
  const rhs = new Float64Array(nf);
  for (const r of rows) {
    let bfix = 0;
    for (let a = 0; a < r.idx.length; a++) {
      const fv = fixed.get(r.idx[a]);
      if (fv !== undefined) bfix += r.w[a] * fv;
    }
    for (let a = 0; a < r.idx.length; a++) {
      const ca = col[r.idx[a]];
      if (ca < 0) continue;
      rhs[ca] -= r.w[a] * bfix;
      for (let b = 0; b < r.idx.length; b++) {
        const cb = col[r.idx[b]];
        if (cb < 0) continue;
        M[ca].set(cb, (M[ca].get(cb) ?? 0) + r.w[a] * r.w[b]);
      }
    }
  }
  const mi: Int32Array[] = M.map((m) => Int32Array.from(m.keys()));
  const mv: Float64Array[] = M.map((m) => Float64Array.from(m.values()));
  const diag = new Float64Array(nf);
  for (let i = 0; i < nf; i++) diag[i] = M[i].get(i) || 1;
  const mul = (x: Float64Array, out: Float64Array) => {
    for (let i = 0; i < nf; i++) {
      let s = 0;
      const ix = mi[i];
      const vx = mv[i];
      for (let k = 0; k < ix.length; k++) s += vx[k] * x[ix[k]];
      out[i] = s;
    }
  };
  // Jacobi-preconditioned conjugate gradients, started from the plain projection onto the pinned direction.
  const x = new Float64Array(nf);
  {
    const d = sub(V[i1], V[i0]);
    const dd = dot(d, d);
    // (The patch's own normal, crossed: the direction across the pinned one, in the patch.)
    const ay = unit(cross(cloudAxes(V).axes[2], d));
    for (let j = 0; j < n; j++) {
      const r = sub(V[j], V[i0]);
      if (col[j] >= 0) x[col[j]] = dot(r, d) / dd;
      if (col[j + n] >= 0) x[col[j + n]] = dot(r, ay) / Math.sqrt(dd);
    }
  }
  const r = new Float64Array(nf);
  const z = new Float64Array(nf);
  const p = new Float64Array(nf);
  const Ap = new Float64Array(nf);
  mul(x, Ap);
  let bn = 0;
  for (let i = 0; i < nf; i++) {
    r[i] = rhs[i] - Ap[i];
    z[i] = r[i] / diag[i];
    p[i] = z[i];
    bn += rhs[i] * rhs[i];
  }
  bn = Math.sqrt(bn) || 1;
  let rz = 0;
  for (let i = 0; i < nf; i++) rz += r[i] * z[i];
  const maxIt = Math.max(200, 20 * Math.ceil(Math.sqrt(nf)) * 10);
  for (let it = 0; it < maxIt; it++) {
    mul(p, Ap);
    let pAp = 0;
    for (let i = 0; i < nf; i++) pAp += p[i] * Ap[i];
    if (!(Math.abs(pAp) > 1e-300)) break;
    const al = rz / pAp;
    let rn = 0;
    for (let i = 0; i < nf; i++) {
      x[i] += al * p[i];
      r[i] -= al * Ap[i];
      rn += r[i] * r[i];
    }
    if (Math.sqrt(rn) < 1e-11 * bn) break;
    let rz2 = 0;
    for (let i = 0; i < nf; i++) {
      z[i] = r[i] / diag[i];
      rz2 += r[i] * z[i];
    }
    const be = rz2 / rz;
    rz = rz2;
    for (let i = 0; i < nf; i++) p[i] = z[i] + be * p[i];
  }
  const uv: UV[] = [];
  for (let j = 0; j < n; j++) uv.push([col[j] >= 0 ? x[col[j]] : fixed.get(j)!, col[j + n] >= 0 ? x[col[j + n]] : fixed.get(j + n)!]);
  if (!uv.every(([a, b]) => Number.isFinite(a) && Number.isFinite(b))) return null;
  // Aligned to principal axes and fitted into the unit square, with a margin: the surface reaches a little past
  // the region, so its outline (and the neighbours' edges) project onto the inside of the surface, not onto its rim.
  let cu = 0;
  let cv = 0;
  for (const [a, b] of uv) {
    cu += a;
    cv += b;
  }
  cu /= n;
  cv /= n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const [a, b] of uv) {
    sxx += (a - cu) ** 2;
    sxy += (a - cu) * (b - cv);
    syy += (b - cv) ** 2;
  }
  const th = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const [c0, s0] = [Math.cos(th), Math.sin(th)];
  const rot = uv.map(([a, b]): UV => [(a - cu) * c0 + (b - cv) * s0, -(a - cu) * s0 + (b - cv) * c0]);
  const lo = [Infinity, Infinity];
  const hi = [-Infinity, -Infinity];
  for (const q of rot)
    for (let k = 0; k < 2; k++) {
      lo[k] = Math.min(lo[k], q[k]);
      hi[k] = Math.max(hi[k], q[k]);
    }
  const span = [Math.max(hi[0] - lo[0], 1e-12), Math.max(hi[1] - lo[1], 1e-12)];
  return rot.map((q): UV => [MARGIN + ((1 - 2 * MARGIN) * (q[0] - lo[0])) / span[0], MARGIN + ((1 - 2 * MARGIN) * (q[1] - lo[1])) / span[1]]);
}

/** Dense symmetric positive solve (Cholesky, A overwritten), three right-hand sides; null if not positive definite. */
function cholSolve(A: Float64Array, n: number, B: Float64Array[]): Float64Array[] | null {
  for (let j = 0; j < n; j++) {
    let s = A[j * n + j];
    for (let k = 0; k < j; k++) s -= A[j * n + k] * A[j * n + k];
    if (!(s > 0)) return null;
    const d = Math.sqrt(s);
    A[j * n + j] = d;
    for (let i = j + 1; i < n; i++) {
      let t = A[i * n + j];
      for (let k = 0; k < j; k++) t -= A[i * n + k] * A[j * n + k];
      A[i * n + j] = t / d;
    }
  }
  return B.map((b0) => {
    const y = Float64Array.from(b0);
    for (let i = 0; i < n; i++) {
      let t = y[i];
      for (let k = 0; k < i; k++) t -= A[i * n + k] * y[k];
      y[i] = t / A[i * n + i];
    }
    for (let i = n - 1; i >= 0; i--) {
      let t = y[i];
      for (let k = i + 1; k < n; k++) t -= A[k * n + i] * y[k];
      y[i] = t / A[i * n + i];
    }
    return y;
  });
}

/** Second differences of the control net in both directions (thin-plate-like), as sparse rows. */
function smoother(nu: number, nv: number): { idx: number[]; w: number[] }[] {
  const id = (i: number, j: number) => i * nv + j;
  const rows: { idx: number[]; w: number[] }[] = [];
  for (let i = 0; i < nu; i++) for (let j = 1; j < nv - 1; j++) rows.push({ idx: [id(i, j - 1), id(i, j), id(i, j + 1)], w: [1, -2, 1] });
  for (let j = 0; j < nv; j++) for (let i = 1; i < nu - 1; i++) rows.push({ idx: [id(i - 1, j), id(i, j), id(i + 1, j)], w: [1, -2, 1] });
  return rows;
}

/**
 * A bicubic B-spline fitted to a disk-like patch (triangles of the whole mesh's vertices V). Gives the surface and
 * its largest vertex error, or null when the patch can't be flattened.
 */
export function fitBspline(V: V3[], F: [number, number, number][], tol: number, maxCtrl = 28, deg = 3, giveUp?: number): [BSplineSurf, number] | null {
  // The patch's own vertices, numbered from 0.
  const vset = new Set<number>();
  for (const f of F) for (const v of f) vset.add(v);
  const vids = Int32Array.from([...vset].sort((a, b) => a - b));
  const loc = new Map<number, number>();
  vids.forEach((v, i) => loc.set(v, i));
  const Vs = Array.from(vids, (v) => V[v]);
  const Fs = F.map((f) => f.map((v) => loc.get(v)!) as [number, number, number]);
  const uv = flatten(Vs, Fs);
  if (!uv) return null;
  const nPts = Vs.length;
  // Besides the (exact) vertices, the surface is held near the facets in between - centroids and edge midpoints,
  // with a lower weight since the true surface bulges off its chords - or it is free to wave between the vertices.
  const es = new Map<string, [number, number]>();
  for (const f of Fs) for (let k = 0; k < 3; k++) es.set(edgeKey(f[k], f[(k + 1) % 3]), [f[k], f[(k + 1) % 3]]);
  const uvM: UV[] = [];
  const XM: V3[] = [];
  for (const [a, b, c] of Fs) {
    uvM.push([(uv[a][0] + uv[b][0] + uv[c][0]) / 3, (uv[a][1] + uv[b][1] + uv[c][1]) / 3]);
    XM.push([(Vs[a][0] + Vs[b][0] + Vs[c][0]) / 3, (Vs[a][1] + Vs[b][1] + Vs[c][1]) / 3, (Vs[a][2] + Vs[b][2] + Vs[c][2]) / 3]);
  }
  for (const [a, b] of es.values()) {
    uvM.push([(uv[a][0] + uv[b][0]) / 2, (uv[a][1] + uv[b][1]) / 2]);
    XM.push([(Vs[a][0] + Vs[b][0]) / 2, (Vs[a][1] + Vs[b][1]) / 2, (Vs[a][2] + Vs[b][2]) / 2]);
  }
  const wM = 0.3;
  let best: [BSplineSurf, number] | null = null;
  let n = 5;
  for (;;) {
    const nu = Math.max(deg + 1, Math.min(maxCtrl, n));
    const nv = Math.max(deg + 1, Math.min(maxCtrl, n));
    if (nu * nv > Math.max(16, 2 * nPts)) break;
    const ku = knots(nu, deg);
    const kv = knots(nv, deg);
    const N = nu * nv;
    const rowsV = uv.map(([u, v]) => designRow(u, v, nu, nv, ku, kv, deg));
    const rowsM = uvM.map(([u, v]) => designRow(u, v, nu, nv, ku, kv, deg));
    const S = smoother(nu, nv);
    let aa = 0;
    for (const r of rowsV) for (const w of r.w) aa += w * w;
    let ss = 0;
    for (const r of S) for (const w of r.w) ss += w * w;
    const lam = (1e-4 * aa) / Math.max(ss, 1);
    // Normal equations: at most a few hundred unknowns, so a dense solve beats iterating.
    const MtM = new Float64Array(N * N);
    const rhs = [new Float64Array(N), new Float64Array(N), new Float64Array(N)];
    const acc = (r: { idx: number[]; w: number[] }, s: number, x: V3 | null) => {
      for (let a = 0; a < r.idx.length; a++) {
        const wa = s * r.w[a];
        if (x) for (let k = 0; k < 3; k++) rhs[k][r.idx[a]] += wa * s * x[k];
        for (let b = 0; b < r.idx.length; b++) MtM[r.idx[a] * N + r.idx[b]] += wa * s * r.w[b];
      }
    };
    rowsV.forEach((r, i) => acc(r, 1, Vs[i]));
    rowsM.forEach((r, i) => acc(r, wM, XM[i]));
    for (const r of S) acc(r, Math.sqrt(lam), null);
    let tr = 0;
    for (let i = 0; i < N; i++) tr += MtM[i * N + i];
    const reg = (1e-12 * tr) / N;
    for (let i = 0; i < N; i++) MtM[i * N + i] += reg;
    const sol = cholSolve(MtM, N, rhs);
    if (!sol) break;
    const ctrl: V3[] = Array.from({ length: N }, (_, i) => [sol[0][i], sol[1][i], sol[2][i]]);
    const at = (r: { idx: number[]; w: number[] }): V3 => {
      const p: V3 = [0, 0, 0];
      for (let a = 0; a < r.idx.length; a++) for (let k = 0; k < 3; k++) p[k] += r.w[a] * ctrl[r.idx[a]][k];
      return p;
    };
    let errV = 0;
    rowsV.forEach((r, i) => (errV = Math.max(errV, norm(sub(at(r), Vs[i])))));
    let errM = 0;
    rowsM.forEach((r, i) => (errM = Math.max(errM, norm(sub(at(r), XM[i])))));
    // A chord point may sit off the true surface by the facet bulge: half of it counts.
    const err = Math.max(errV, 0.5 * errM);
    const surf = new BSplineSurf(nu, nv, ctrl, ku, kv, deg, err);
    if (!best || err < best[1]) best = [surf, err];
    if (err <= tol || (nu >= maxCtrl && nv >= maxCtrl)) break;
    // Hopeless at this size: the caller splits it.
    if (giveUp !== undefined && n >= 9 && err > giveUp) break;
    n += 4;
  }
  if (!best) return null;
  best[0].uv = uv;
  best[0].vids = vids;
  return best;
}

// ----------------------------------------------------------------- regions made smooth faces

/** The patches of a set joined to each other, in groups. */
function components(seg: Segmenter, patches: Iterable<number>): number[][] {
  const S = new Set(patches);
  const out: number[][] = [];
  while (S.size) {
    const s0 = S.values().next().value as number;
    S.delete(s0);
    const comp = [s0];
    const q = [s0];
    while (q.length) {
      const p = q.pop()!;
      for (const nb of seg.padj[p].keys())
        if (S.has(nb)) {
          S.delete(nb);
          comp.push(nb);
          q.push(nb);
        }
    }
    out.push(comp);
  }
  return out;
}

const trisOfPatches = (seg: Segmenter, patches: number[]): [number, number, number][] => {
  const out: [number, number, number][] = [];
  for (const p of patches) for (const t of seg.ptris[p]) out.push(seg.F[t]);
  return out;
};

/**
 * A greedy split of a patch set into disk-shaped pieces: grown from the biggest patch, a neighbour added only if it
 * joins along one run of boundary (shared vertices = shared edges + 1), which keeps the piece a disk.
 */
function diskPieces(seg: Segmenter, patches: number[]): number[][] {
  const left = new Set(patches);
  const pieces: number[][] = [];
  const bcache = new Map<number, Set<string>>();
  const bnd = (p: number): Set<string> => {
    let b = bcache.get(p);
    if (!b) {
      const c = new Map<string, number>();
      for (const t of seg.ptris[p]) {
        const f = seg.F[t];
        for (let k = 0; k < 3; k++) {
          const key = edgeKey(f[k], f[(k + 1) % 3]);
          c.set(key, (c.get(key) ?? 0) + 1);
        }
      }
      b = new Set([...c].filter(([, n]) => n === 1).map(([k]) => k));
      bcache.set(p, b);
    }
    return b;
  };
  const vertsOf = (es: Set<string>): Set<number> => {
    const s = new Set<number>();
    for (const e of es) for (const v of e.split(",")) s.add(+v);
    return s;
  };
  while (left.size) {
    let s0 = -1;
    for (const p of left) if (s0 < 0 || seg.parea[p] > seg.parea[s0]) s0 = p;
    left.delete(s0);
    const piece = [s0];
    let pe = new Set(bnd(s0));
    let pv = vertsOf(pe);
    let grown = true;
    while (grown) {
      grown = false;
      const cands = new Set<number>();
      for (const x of piece) for (const q of seg.padj[x].keys()) if (left.has(q)) cands.add(q);
      for (const p of [...cands].sort((a, b) => seg.parea[b] - seg.parea[a])) {
        if (!left.has(p)) continue;
        const eb = bnd(p);
        let se = 0;
        for (const e of eb) if (pe.has(e)) se++;
        let sv = 0;
        for (const v of vertsOf(eb)) if (pv.has(v)) sv++;
        if (se >= 1 && sv === se + 1) {
          piece.push(p);
          left.delete(p);
          // Shared edges become inside ones.
          const next = new Set(pe);
          for (const e of eb) {
            if (next.has(e)) next.delete(e);
            else next.add(e);
          }
          pe = next;
          pv = vertsOf(pe);
          grown = true;
        }
      }
    }
    pieces.push(piece);
  }
  return pieces;
}

/**
 * One B-spline fitted to a disk-shaped piece; if it can't be fitted within tolerance, the piece is cut in two across
 * its longer direction and the halves are tried (recursively). Gives the smooth pieces and the scrap patches.
 */
function fitPieces(seg: Segmenter, piece: number[], tolFF: number, tolMax: number, depth = 0, maxDepth = 6, cancelled?: () => boolean): { smooth: [number[], BSplineSurf][]; scraps: number[] } {
  let ntri = 0;
  for (const p of piece) ntri += seg.ptris[p].length;
  if (ntri < 8) return { smooth: [], scraps: [...piece] };
  if (cancelled?.()) return { smooth: [], scraps: [...piece] };
  const r = fitBspline(seg.V, trisOfPatches(seg, piece), tolFF, 20, 3, 30 * tolMax);
  if (r && r[1] <= tolMax) return { smooth: [[[...piece], r[0]]], scraps: [] };
  if (depth >= maxDepth || piece.length < 4) return { smooth: [], scraps: [...piece] };
  // Cut across the longer direction of the flattened piece (the 3D principal direction if there is no map).
  let t: number[];
  const s = r?.[0];
  if (s?.uv && s.vids) {
    const pos = new Map<number, number>();
    s.vids.forEach((v, i) => pos.set(v, i));
    const X = piece.map((p): UV => {
      let a = 0;
      let b = 0;
      const vs = seg.pverts[p];
      for (const v of vs) {
        const q = s.uv![pos.get(v)!];
        a += q[0];
        b += q[1];
      }
      return [a / vs.length, b / vs.length];
    });
    const ptp = (k: number) => Math.max(...X.map((x) => x[k])) - Math.min(...X.map((x) => x[k]));
    const axis = ptp(0) >= ptp(1) ? 0 : 1;
    t = X.map((x) => x[axis]);
  } else {
    const C = piece.map((p) => seg.pcent[p]);
    const ax = cloudAxes(C);
    t = C.map((c) => dot(sub(c, ax.center), ax.axes[0]));
  }
  // The weighted median: halves of equal area.
  const order = piece.map((_, i) => i).sort((a, b) => t[a] - t[b]);
  const w: number[] = [];
  let sum = 0;
  for (const i of order) w.push((sum += seg.parea[piece[i]]));
  let k = w.findIndex((x) => x >= 0.5 * sum);
  k = Math.min(Math.max(k, 1), piece.length - 1);
  const halves = [order.slice(0, k).map((i) => piece[i]), order.slice(k).map((i) => piece[i])];
  const smooth: [number[], BSplineSurf][] = [];
  const scraps: number[] = [];
  for (const h of halves)
    for (const comp of components(seg, h))
      for (const sub2 of diskPieces(seg, comp)) {
        const o = fitPieces(seg, sub2, tolFF, tolMax, depth + 1, maxDepth, cancelled);
        smooth.push(...o.smooth);
        scraps.push(...o.scraps);
      }
  return { smooth, scraps };
}

/**
 * Clusters of leftover facets (and tiny analytic fragments stuck to them) replaced by B-spline faces.
 *
 * A cluster grows from unresolved facets (and regions the solid builder could not make faces of) across gently
 * bending boundaries, taking along tiny curved fragments - made-up local fits on a blend. It is cut into
 * disk-shaped pieces; each piece a B-spline fits within tolerance becomes one smooth face, scraps become flat
 * facets. A cluster is only replaced when most of its area ends up on smooth faces. Gives the same array back when
 * nothing changed.
 */
export function makeFreeform(seg: Segmenter, regions: Region[], extraSeeds: Iterable<number> = [], cancelled?: () => boolean): Region[] {
  const rop = seg.regionOfPatch(regions);
  let total = 0;
  for (const a of seg.parea) total += a;
  const tolFF = Math.max(20 * seg.tol, 0.002);
  const tolMax = Math.max(5 * tolFF, 0.01);
  const nbr = new Map<number, Set<number>>();
  regions.forEach((r, i) => {
    for (const p of r.patches)
      for (const [q, [ang]] of seg.padj[p]) {
        const j = rop[q];
        if (j !== i && j >= 0 && ang <= seg.aBend) {
          let s = nbr.get(i);
          if (!s) nbr.set(i, (s = new Set()));
          s.add(j);
        }
      }
  });
  const area = regions.map((r) => {
    let a = 0;
    for (const p of r.patches) a += seg.parea[p];
    return a;
  });
  const tiny = new Set(regions.map((_, i) => i).filter((i) => regions[i].kind !== "plane" && regions[i].patches.size < 60 && area[i] < 0.003 * total));
  const extra = new Set(extraSeeds);
  const member = (j: number) => regions[j].unresolved || tiny.has(j) || extra.has(j);
  const seeds = regions.map((_, i) => i).filter((i) => regions[i].unresolved || extra.has(i));
  const taken = new Set<number>();
  const tried = new Set<number>();
  const newRegions: Region[] = [];
  for (const s0 of seeds) {
    if (taken.has(s0) || tried.has(s0)) continue;
    if (cancelled?.()) break;
    const cl = new Set([s0]);
    const q = [s0];
    while (q.length) {
      const i = q.pop()!;
      for (const j of nbr.get(i) ?? [])
        if (!cl.has(j) && !taken.has(j) && member(j)) {
          cl.add(j);
          q.push(j);
        }
    }
    if (cl.size < 2 && !extra.has(s0)) continue;
    const patSet = new Set<number>();
    for (const i of cl) for (const p of regions[i].patches) patSet.add(p);
    const pats = [...patSet].sort((a, b) => a - b);
    const smooth: [number[], BSplineSurf][] = [];
    for (const piece of diskPieces(seg, pats)) smooth.push(...fitPieces(seg, piece, tolFF, tolMax, 0, 6, cancelled).smooth);
    let smoothArea = 0;
    for (const [pc] of smooth) for (const p of pc) smoothArea += seg.parea[p];
    let clArea = 0;
    for (const p of pats) clArea += seg.parea[p];
    if (!smooth.length || smoothArea < 0.3 * clArea) {
      for (const i of cl) tried.add(i);
      continue;
    }
    // Smooth pieces replace what they cover; a region they don't touch stays as it was, the uncovered rest of a
    // region they cut through becomes flat facets.
    const covered = new Set<number>();
    for (const [pc] of smooth) for (const p of pc) covered.add(p);
    const cut = [...cl].filter((i) => [...regions[i].patches].some((p) => covered.has(p)));
    for (const i of cut) taken.add(i);
    for (const i of cl) if (!cut.includes(i)) tried.add(i);
    for (const [piece, surf] of smooth) newRegions.push(new Region("bspline", surf, piece, 1));
    for (const i of cut)
      for (const p of regions[i].patches) {
        if (covered.has(p)) continue;
        const pr = fitPlane(Array.from(seg.pverts[p], (v) => seg.V[v]));
        newRegions.push(new Region("plane", pr, [p], Math.sign(dot(pr.n, seg.pnormal[p])) || 1));
      }
  }
  if (!newRegions.length) return regions;
  const out = [...regions.filter((_, i) => !taken.has(i)), ...newRegions];
  for (const r of out) r.tris ??= seg.trisOf(r.patches);
  return out;
}
