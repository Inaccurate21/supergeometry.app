// A loft held by guide curves (rails) along its sides and by connection
// points (which point of each profile joins which).
//
// OpenCascade's loft takes no rails, so the profiles are resampled here on one
// shared parametrisation: each guide's or connection's point on a profile is at
// the same parameter on every profile, so the loft joins them. Between profiles
// that guides run along, extra sections are added: the two profiles blended,
// then moved so each guide's point lands on its guide - the sides follow the
// guides. Profiles become B-splines (within a ten-thousandth of their size).
import { cast, getOC, isShape3D, type Shape3D, type Wire } from "replicad";
import type { Vec3 } from "../doc/types";
import { add, cross, dot, len, norm, scale, sub } from "../geom";

/** Dense points along a curve, with how far along each is (0…1 of its length). */
interface Curve {
  pts: Vec3[];
  s: number[];
  closed: boolean;
  /** Since generation 5: each point's parameter on the curve, and the curve itself (points between read on it). */
  us?: number[];
  ev?: (u: number) => Vec3;
}

function sample(w: Wire, n = 720): Curve {
  const oc = getOC();
  const ad = new oc.BRepAdaptor_CompCurve(w.wrapped, true);
  const pts: Vec3[] = [];
  try {
    const u0 = ad.FirstParameter();
    const u1 = ad.LastParameter();
    for (let i = 0; i <= n; i++) {
      const p = ad.Value(u0 + ((u1 - u0) * i) / n);
      pts.push([p.X(), p.Y(), p.Z()]);
      p.delete();
    }
  } finally {
    ad.delete();
  }
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + len(sub(pts[i], pts[i - 1])));
  const L = s[s.length - 1] || 1;
  return { pts, s: s.map((x) => x / L), closed: len(sub(pts[0], pts[pts.length - 1])) < 1e-6 * L + 1e-9 };
}

const reversed = (c: Curve): Curve => ({ pts: [...c.pts].reverse(), s: [...c.s].reverse().map((x) => 1 - x), closed: c.closed, us: c.us && [...c.us].reverse(), ev: c.ev });

/** The point `f` of the way along (round again past the end of a closed one). */
function at(c: Curve, f: number): Vec3 {
  if (c.closed) f = ((f % 1) + 1) % 1;
  else f = Math.min(1, Math.max(0, f));
  let lo = 0;
  let hi = c.s.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (c.s[m] <= f) lo = m;
    else hi = m;
  }
  const d = c.s[hi] - c.s[lo];
  const t = d > 0 ? (f - c.s[lo]) / d : 0;
  if (c.ev && c.us) return c.ev(c.us[lo] + (c.us[hi] - c.us[lo]) * t);
  return add(c.pts[lo], scale(sub(c.pts[hi], c.pts[lo]), t));
}

/** Where on the curve is nearest p: how far along, and how far off. */
function nearest(c: Curve, p: Vec3): { f: number; d: number } {
  let best = { f: 0, d: Infinity };
  for (let i = 0; i + 1 < c.pts.length; i++) {
    const a = c.pts[i];
    const ab = sub(c.pts[i + 1], a);
    const l2 = dot(ab, ab);
    const t = l2 > 0 ? Math.min(1, Math.max(0, dot(sub(p, a), ab) / l2)) : 0;
    const d = len(sub(p, add(a, scale(ab, t))));
    if (d < best.d) best = { f: c.s[i] + (c.s[i + 1] - c.s[i]) * t, d };
  }
  return best;
}

/** Where a guide meets a profile: how far along each. */
function meet(rail: Curve, sec: Curve): { onRail: number; onSec: number; d: number } {
  let best = { onRail: 0, onSec: 0, d: Infinity };
  // Coarse, then the best few of the guide's points refined.
  const step = Math.max(1, Math.floor(rail.pts.length / 240));
  const tries: { i: number; d: number }[] = [];
  for (let i = 0; i < rail.pts.length; i += step) tries.push({ i, d: nearest(sec, rail.pts[i]).d });
  tries.sort((a, b) => a.d - b.d);
  for (const { i } of tries.slice(0, 3))
    for (let k = Math.max(0, i - step); k <= Math.min(rail.pts.length - 1, i + step); k++) {
      const q = nearest(sec, rail.pts[k]);
      if (q.d < best.d) best = { onRail: rail.s[k], onSec: q.f, d: q.d };
    }
  // And back: the profile's point onto the guide.
  const back = nearest(rail, at(sec, best.onSec));
  return { onRail: back.f, onSec: best.onSec, d: Math.min(best.d, back.d) };
}

const centroidOf = (ps: Vec3[]): Vec3 => scale(ps.reduce((a, p) => add(a, p), [0, 0, 0] as Vec3), 1 / Math.max(1, ps.length));
const centroid = (c: Curve): Vec3 => scale(c.pts.slice(0, -1).reduce((a, p) => add(a, p), [0, 0, 0] as Vec3), 1 / Math.max(1, c.pts.length - 1));
/** Which way round a closed curve runs (Newell's normal, its size the area). */
function winding(c: Curve): Vec3 {
  let n: Vec3 = [0, 0, 0];
  for (let i = 0; i + 1 < c.pts.length; i++) n = add(n, cross(c.pts[i], c.pts[i + 1]));
  return n;
}

interface Anchor {
  /** A guide's index, or -1 for connection points. */
  rail: number;
  /** How far along each profile. */
  a: number[];
  /** How far along the guide, at each profile. */
  r: number[];
}

/** Does a section turn sharply anywhere (more than 20° from one point to the next)? */
function sharp(rows: Vec3[][]): boolean {
  const cos20 = Math.cos((20 * Math.PI) / 180);
  for (const row of rows)
    for (let j = 0; j < row.length; j++) {
      const a = sub(row[j], row[(j - 1 + row.length) % row.length]);
      const b = sub(row[(j + 1) % row.length], row[j]);
      if (len(a) > 0 && len(b) > 0 && dot(norm(a), norm(b)) < cos20) return true;
    }
  return false;
}

/**
 * The loft from its grid of points (a row per section, the same number round
 * each): one smooth side through them, the two ends capped flat with the
 * side's own end curves, sewn into a solid.
 */
function gridSolid(rows: Vec3[][], size: number): Shape3D {
  const oc = getOC();
  const nu = rows.length;
  const nv = rows[0].length + 1;
  const gc: { delete(): void }[] = [];
  const keep = <T extends { delete(): void }>(x: T): T => (gc.push(x), x);
  try {
    const grid = keep(new oc.NCollection_Array2_gp_Pnt(1, nu, 1, nv));
    rows.forEach((row, i) => {
      for (let j = 0; j < nv; j++) {
        const p = keep(new oc.gp_Pnt(...row[j % row.length]));
        grid.SetValue(i + 1, j + 1, p);
      }
    });
    // Through the points exactly (fitted within a tolerance, a square's corners came out rounded).
    // Smooth profiles: through the points, smooth (C2) all round. Profiles with
    // sharp corners (a square): fitted allowing a kink, so the corners stay
    // sharp - interpolated, they rippled 0.3 % of the size out past them.
    const fit = keep(sharp(rows) ? new oc.GeomAPI_PointsToBSplineSurface(grid, 3, 3, oc.GeomAbs_Shape.GeomAbs_C0, size * 1e-5) : new oc.GeomAPI_PointsToBSplineSurface());
    if (!sharp(rows)) fit.Interpolate(grid, false);
    const surf = fit.Surface();
    const sew = keep(new oc.BRepBuilderAPI_Sewing(size * 1e-6, true, true, true, false));
    // The side a face between each two corners (where the fit allows a kink): one face kinked along its corners
    // was a face the kernel can't cut well - intersecting the loft with a block failed.
    const vd = surf.VDegree();
    const kinks: number[] = [];
    for (let k = 1; k <= surf.NbVKnots(); k++) if (k === 1 || k === surf.NbVKnots() || surf.VMultiplicity(k) >= vd) kinks.push(surf.VKnot(k));
    const u0 = surf.UKnot(1);
    const u1 = surf.UKnot(surf.NbUKnots());
    for (let k = 0; k + 1 < kinks.length; k++) {
      if (kinks[k + 1] - kinks[k] < 1e-12) continue;
      const side = keep(new oc.BRepBuilderAPI_MakeFace(surf, u0, u1, kinks[k], kinks[k + 1], 1e-6));
      sew.Add(side.Face());
    }
    for (const [u, row] of [[surf.UKnot(1), rows[0]], [surf.UKnot(surf.NbUKnots()), rows[nu - 1]]] as const) {
      // The end's outline, an edge a side: in one piece round a square's corners, the end's own plane rounded them
      // off (its area read 372 for 400) and cutting the loft by another body failed.
      const iso = surf.UIso(u);
      const cuts = kinks;
      const wire = keep(new oc.BRepBuilderAPI_MakeWire());
      for (let k = 0; k + 1 < cuts.length; k++) {
        if (cuts[k + 1] - cuts[k] < 1e-12) continue;
        const piece = keep(new oc.BRepBuilderAPI_MakeEdge(iso, cuts[k], cuts[k + 1]));
        wire.Add(piece.Edge());
      }
      // On the profile's own plane (from its points).
      const c = centroidOf(row);
      const n = norm(row.reduce((a, p, j) => add(a, cross(sub(p, c), sub(row[(j + 1) % row.length], c))), [0, 0, 0] as Vec3));
      const pln = keep(new oc.gp_Pln(keep(new oc.gp_Pnt(...c)), keep(new oc.gp_Dir(...n))));
      const cap = keep(new oc.BRepBuilderAPI_MakeFace(pln, wire.Wire(), true));
      if (!cap.IsDone()) throw new Error("A profile isn't flat: the loft's end can't be closed");
      sew.Add(cap.Face());
    }
    const progress = keep(new oc.Message_ProgressRange());
    sew.Perform(progress);
    const sewed = sew.SewedShape();
    if (sewed.ShapeType() !== oc.TopAbs_ShapeEnum.TopAbs_SHELL) throw new Error("These profiles can't be lofted along those guides");
    const fix = keep(new oc.ShapeFix_Solid());
    const made = keep(fix.SolidFromShell(oc.TopoDS.Shell(sewed)));
    // (The ends' edges made true to their planes and the side: as built, the ends' outlines were only near them,
    // the volume and areas read 7 % low and cutting the loft by another body failed.)
    oc.BRepLib.SameParameter(made, size * 1e-6, true);
    const solid = cast(made);
    if (!isShape3D(solid)) throw new Error("These profiles can't be lofted along those guides");
    return solid;
  } finally {
    for (const o of gc.reverse()) o.delete();
  }
}

// Since generation 5: the grid is fitted exactly, and round the profiles without a seam.
// Fitted as one closed surface, the side had a seam where the profiles start (at the first guide) and bulged there:
// 0.19 mm above a vase's top, its rims up to 0.1 mm off the profiles. Now each row of points is joined into a
// closed curve with no seam (or kinked exactly at the profiles' corners, which are kept as points of the grid), and
// those curves joined along the loft through the rows exactly (kinked at a profile where a guide turns sharply).

/** As sample, the curve's corners kept as points (where it turns by more than a degree), and listed; read on the curve itself until free is called. */
function sampleExact(w: Wire, n: number): Curve & { corners: number[]; free: () => void } {
  const oc = getOC();
  const ad = new oc.BRepAdaptor_CompCurve(w.wrapped, true);
  const p = new oc.gp_Pnt();
  const v = new oc.gp_Vec();
  const params: number[] = [];
  const cornerU: number[] = [];
  try {
    const u0 = ad.FirstParameter();
    const u1 = ad.LastParameter();
    const C1 = oc.GeomAbs_Shape.GeomAbs_C1;
    const nb = ad.NbIntervals(C1);
    const arr = new oc.NCollection_Array1_double(1, nb + 1);
    const breaks: number[] = [];
    try {
      ad.Intervals(arr, C1);
      for (let i = 1; i <= nb + 1; i++) breaks.push(arr.Value(i));
    } finally {
      arr.delete();
    }
    const eps = (u1 - u0) * 1e-7;
    const tangent = (u: number): Vec3 | null => {
      ad.D1(u, p, v);
      const t: Vec3 = [v.X(), v.Y(), v.Z()];
      return len(t) > 1e-12 ? norm(t) : null;
    };
    const cos1 = Math.cos(Math.PI / 180);
    for (const b of breaks) {
      if (b >= u1 - eps) continue;
      const before = tangent(b <= u0 + eps ? u1 - eps : b - eps);
      const after = tangent(b + eps);
      if (before && after && dot(before, after) < cos1) cornerU.push(b);
    }
    const all = [...Array.from({ length: n + 1 }, (_, i) => u0 + ((u1 - u0) * i) / n), ...breaks].sort((a, b) => a - b);
    for (const u of all) if (!params.length || u - params[params.length - 1] > eps) params.push(Math.min(u1, Math.max(u0, u)));
    for (const b of cornerU) {
      // The corner exactly one of the points.
      let k = 0;
      for (let i = 1; i < params.length; i++) if (Math.abs(params[i] - b) < Math.abs(params[k] - b)) k = i;
      params[k] = b;
    }
  } finally {
    p.delete();
    v.delete();
  }
  const ev = (u: number): Vec3 => {
    const q = ad.Value(u);
    const r: Vec3 = [q.X(), q.Y(), q.Z()];
    q.delete();
    return r;
  };
  const pts = params.map(ev);
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + len(sub(pts[i], pts[i - 1])));
  const L = s[s.length - 1] || 1;
  const sn = s.map((x) => x / L);
  const corners = cornerU.map((b) => sn[params.indexOf(b)] % 1).sort((a, b) => a - b);
  return { pts, s: sn, closed: len(sub(pts[0], pts[pts.length - 1])) < 1e-6 * L + 1e-9, corners, us: params, ev, free: () => ad.delete() };
}

/** Solves A x = b for many b (A square, factored once with row swaps). */
function solver(A: number[][]): (b: number[]) => number[] {
  const n = A.length;
  const M = A.map((r) => [...r]);
  const perm = Array.from({ length: n }, (_, i) => i);
  for (let c = 0; c < n; c++) {
    let best = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[best][c])) best = r;
    if (Math.abs(M[best][c]) < 1e-14) throw new Error("These profiles can't be lofted along those guides");
    [M[c], M[best]] = [M[best], M[c]];
    [perm[c], perm[best]] = [perm[best], perm[c]];
    for (let r = c + 1; r < n; r++) {
      const f = (M[r][c] /= M[c][c]);
      if (f !== 0) for (let k = c + 1; k < n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return (b) => {
    const x = perm.map((i) => b[i]);
    for (let r = 1; r < n; r++) for (let k = 0; k < r; k++) x[r] -= M[r][k] * x[k];
    for (let r = n - 1; r >= 0; r--) {
      for (let k = r + 1; k < n; k++) x[r] -= M[r][k] * x[k];
      x[r] /= M[r][r];
    }
    return x;
  };
}

/** The four cubic B-spline values at t, and the first pole they weigh (knots U, n poles). */
function cubicAt(U: number[], n: number, t: number): { first: number; N: number[] } {
  let s = n - 1;
  if (t < U[n]) {
    let lo = 3;
    let hi = n;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (t < U[m]) hi = m;
      else lo = m;
    }
    s = lo;
  }
  const N = [1, 0, 0, 0];
  const left = [0, 0, 0, 0];
  const right = [0, 0, 0, 0];
  for (let j = 1; j <= 3; j++) {
    left[j] = t - U[s + 1 - j];
    right[j] = U[s + j] - t;
    let saved = 0;
    for (let r = 0; r < j; r++) {
      const d = right[r + 1] + left[j - r];
      const tmp = d !== 0 ? N[r] / d : 0;
      N[r] = saved + right[r + 1] * tmp;
      saved = left[j - r] * tmp;
    }
    N[j] = saved;
  }
  return { first: s - 3, N };
}

/**
 * Cubic curves through points at the given parameters, in pieces kinked at the given points (indices into them):
 * each piece through its points exactly (knots by averaging), the pieces meeting at their shared points.
 * Returns the knots (with repeats) and, for each set of points, its poles.
 */
function throughPoints(par: number[], kinks: number[], data: Vec3[][]): { U: number[]; poles: Vec3[][] } {
  const cuts = [0, ...[...new Set(kinks)].filter((k) => k > 0 && k < par.length - 1).sort((a, b) => a - b), par.length - 1];
  let U: number[] = [];
  const poles: Vec3[][] = data.map(() => []);
  for (let c = 0; c + 1 < cuts.length; c++) {
    const a = cuts[c];
    const b = cuts[c + 1];
    const u = par.slice(a, b + 1);
    const n = u.length;
    if (n < 4) throw new Error("These profiles can't be lofted along those guides");
    const K = [u[0], u[0], u[0], u[0]];
    for (let j = 1; j <= n - 4; j++) K.push((u[j] + u[j + 1] + u[j + 2]) / 3);
    K.push(u[n - 1], u[n - 1], u[n - 1], u[n - 1]);
    const A = u.map((t) => {
      const row = new Array(n).fill(0);
      const { first, N } = cubicAt(K, n, t);
      N.forEach((x, k) => (row[first + k] = x));
      return row;
    });
    const solve = solver(A);
    data.forEach((pts, d) => {
      const seg = pts.slice(a, b + 1);
      const xs = [0, 1, 2].map((k) => solve(seg.map((q) => q[k])));
      const ps = Array.from({ length: n }, (_, i): Vec3 => [xs[0][i], xs[1][i], xs[2][i]]);
      poles[d].push(...(c ? ps.slice(1) : ps));
    });
    U = c ? [...U.slice(0, -1), ...K.slice(4)] : K;
  }
  return { U, poles };
}

/** Closed cubic curves with no seam through the points (evenly spaced in the parameter: point j at j). */
function roundThrough(data: Vec3[][]): Vec3[][] {
  const n = data[0].length;
  // A periodic cubic's point at knot j is (P[j-1] + 4 P[j] + P[j+1]) / 6 (the kernel numbers its poles from 1).
  const A = Array.from({ length: n }, (_, j) => {
    const row = new Array(n).fill(0);
    row[(j - 1 + n) % n] += 1 / 6;
    row[j] += 4 / 6;
    row[(j + 1) % n] += 1 / 6;
    return row;
  });
  const solve = solver(A);
  return data.map((pts) => {
    const xs = [0, 1, 2].map((k) => solve(pts.map((q) => q[k])));
    return Array.from({ length: n }, (_, i): Vec3 => [xs[0][i], xs[1][i], xs[2][i]]);
  });
}

/** Distinct knots and how many times each comes. */
function knotsOf(U: number[]): { k: number[]; m: number[] } {
  const k: number[] = [];
  const m: number[] = [];
  for (const u of U) {
    if (k.length && Math.abs(u - k[k.length - 1]) < 1e-12) m[m.length - 1]++;
    else (k.push(u), m.push(1));
  }
  return { k, m };
}

/**
 * The loft from its grid (a row per section, the same number of points round each), fitted exactly: round each row
 * with no seam (or kinked at the given columns), along the loft through the rows (kinked at the given rows). The
 * side a face between each two kinks either way, the ends capped flat, sewn into a solid.
 */
function gridSolidExact(rows0: Vec3[][], kinkRows: number[], kinkCols0: number[], size: number): Shape3D {
  const oc = getOC();
  const nu = rows0.length;
  const M = rows0[0].length;
  // Round from a corner, when there is one: the curve's own start is then a kink too.
  const r0 = kinkCols0.length ? kinkCols0[0] : 0;
  const rows = rows0.map((row) => [...row.slice(r0), ...row.slice(0, r0)]);
  const kinkCols = kinkCols0.map((c) => (c - r0 + M) % M).sort((a, b) => a - b);
  const periodic = !kinkCols.length;
  // Round: each row's poles.
  let vKnots: { k: number[]; m: number[] };
  let rowPoles: Vec3[][];
  let vCuts: number[];
  if (periodic) {
    rowPoles = roundThrough(rows);
    vKnots = { k: Array.from({ length: M + 1 }, (_, i) => i), m: new Array(M + 1).fill(1) };
    vCuts = [0, M];
  } else {
    const closedRows = rows.map((row) => [...row, row[0]]);
    const r = throughPoints(Array.from({ length: M + 1 }, (_, i) => i), kinkCols, closedRows);
    rowPoles = r.poles;
    vKnots = knotsOf(r.U);
    vCuts = [...new Set([...kinkCols, M])].sort((a, b) => a - b);
    if (vCuts[0] !== 0) vCuts.unshift(0);
  }
  // Along: through each column of row poles, at the rows' average spacing.
  const upar = [0];
  for (let i = 1; i < nu; i++) upar.push(upar[i - 1] + rows[i].reduce((a, p, j) => a + len(sub(p, rows[i - 1][j])), 0) / M);
  const nvp = rowPoles[0].length;
  const cols = Array.from({ length: nvp }, (_, j) => rowPoles.map((r) => r[j]));
  const along = throughPoints(upar, kinkRows, cols);
  const uKnots = knotsOf(along.U);
  const nup = along.poles[0].length;
  const uCuts = [0, ...[...new Set(kinkRows)].filter((k) => k > 0 && k < nu - 1).sort((a, b) => a - b), nu - 1].map((i) => upar[i]);

  const gc: { delete(): void }[] = [];
  const keep = <T extends { delete(): void }>(x: T): T => (gc.push(x), x);
  try {
    const poles = keep(new oc.NCollection_Array2_gp_Pnt(1, nup, 1, nvp));
    for (let i = 0; i < nup; i++) for (let j = 0; j < nvp; j++) poles.SetValue(i + 1, j + 1, keep(new oc.gp_Pnt(...along.poles[j][i])));
    const arr = (xs: number[], int = false) => {
      const a = keep(int ? new oc.NCollection_Array1_int(1, xs.length) : new oc.NCollection_Array1_double(1, xs.length));
      xs.forEach((x, i) => a.SetValue(i + 1, x));
      return a;
    };
    const geom = new oc.Geom_BSplineSurface(poles, arr(uKnots.k), arr(vKnots.k), arr(uKnots.m, true), arr(vKnots.m, true), 3, 3, false, periodic);
    const surf = geom;
    const sew = keep(new oc.BRepBuilderAPI_Sewing(size * 1e-6, true, true, true, false));
    for (let a = 0; a + 1 < uCuts.length; a++)
      for (let b = 0; b + 1 < vCuts.length; b++) {
        const side = keep(new oc.BRepBuilderAPI_MakeFace(surf, uCuts[a], uCuts[a + 1], vCuts[b], vCuts[b + 1], 1e-6));
        sew.Add(side.Face());
      }
    for (const [u, row] of [[upar[0], rows[0]], [upar[nu - 1], rows[nu - 1]]] as const) {
      const iso = geom.UIso(u);
      const wire = keep(new oc.BRepBuilderAPI_MakeWire());
      for (let b = 0; b + 1 < vCuts.length; b++) {
        const piece = keep(new oc.BRepBuilderAPI_MakeEdge(iso, vCuts[b], vCuts[b + 1]));
        wire.Add(piece.Edge());
      }
      const c = centroidOf(row);
      const n = norm(row.reduce((a, p, j) => add(a, cross(sub(p, c), sub(row[(j + 1) % row.length], c))), [0, 0, 0] as Vec3));
      const pln = keep(new oc.gp_Pln(keep(new oc.gp_Pnt(...c)), keep(new oc.gp_Dir(...n))));
      const cap = keep(new oc.BRepBuilderAPI_MakeFace(pln, wire.Wire(), true));
      if (!cap.IsDone()) throw new Error("A profile isn't flat: the loft's end can't be closed");
      sew.Add(cap.Face());
    }
    const progress = keep(new oc.Message_ProgressRange());
    sew.Perform(progress);
    const sewed = sew.SewedShape();
    if (sewed.ShapeType() !== oc.TopAbs_ShapeEnum.TopAbs_SHELL) throw new Error("These profiles can't be lofted along those guides");
    const fix = keep(new oc.ShapeFix_Solid());
    const made = keep(fix.SolidFromShell(oc.TopoDS.Shell(sewed)));
    oc.BRepLib.SameParameter(made, size * 1e-6, true);
    const solid = cast(made);
    if (!isShape3D(solid)) throw new Error("These profiles can't be lofted along those guides");
    return solid;
  } finally {
    for (const o of gc.reverse()) o.delete();
  }
}

/**
 * Loft through closed profiles (in order), held by guide curves along its
 * sides and by connection points (one point near each profile per connection).
 * (Its sides are always smooth: Straight sides doesn't apply.)
 */
export function railLoft(wires: Wire[], rails: Wire[], connections: Vec3[][], exact = false): Shape3D {
  const frees: (() => void)[] = [];
  try {
    return railLoftOf(wires, rails, connections, exact, frees);
  } finally {
    for (const f of frees) f();
  }
}

function railLoftOf(wires: Wire[], rails: Wire[], connections: Vec3[][], exact: boolean, frees: (() => void)[]): Shape3D {
  const exactly = (w: Wire, n: number) => {
    const c = sampleExact(w, n);
    frees.push(c.free);
    return c;
  };
  let secs = wires.map((w) => (exact ? exactly(w, 720) : { ...sample(w), corners: [] as number[] }));
  if (secs.some((c) => !c.closed)) throw new Error("Guide curves and connection points need closed profiles");
  const size = Math.max(...secs.map((c) => Math.max(...c.pts.map((p) => len(sub(p, centroid(c)))))), 1e-6);
  // All one way round, seen down the loft.
  const axis = norm(sub(centroid(secs[secs.length - 1]), centroid(secs[0])));
  secs = secs.map((c) => (dot(winding(c), axis) < 0 ? { ...reversed(c), corners: c.corners.map((x) => (1 - x) % 1).sort((a, b) => a - b) } : c));

  const anchors: Anchor[] = [];
  const railCurves = rails.map((w) => (exact ? exactly(w, 1200) : sample(w, 1200)));
  const tol = Math.max(size * 0.03, 0.05);
  railCurves.forEach((rc, k) => {
    const m = secs.map((sec) => meet(rc, sec));
    const off = m.findIndex((x) => x.d > tol);
    if (off >= 0) throw new Error(`Guide curve ${k + 1} doesn't touch profile ${off + 1}: each guide must run through every profile`);
    anchors.push({ rail: k, a: m.map((x) => x.onSec), r: m.map((x) => x.onRail) });
  });
  for (const [k, pts] of connections.entries()) {
    if (pts.length !== secs.length) throw new Error(`Connection ${k + 1} needs a point on every profile`);
    anchors.push({ rail: -1, a: secs.map((sec, i) => nearest(sec, pts[i]).f), r: [] });
  }
  if (!anchors.length) throw new Error("Add a guide curve or a connection");

  // Round each profile from the first anchor; the anchors must come in the same order on all.
  anchors.sort((x, y) => x.a[0] - y.a[0]);
  const rel = (i: number, k: number) => (((anchors[k].a[i] - anchors[0].a[i]) % 1) + 1) % 1;
  for (let i = 1; i < secs.length; i++)
    for (let k = 1; k < anchors.length; k++)
      if (rel(i, k) <= rel(i, k - 1)) throw new Error("The guides or connections cross over between profiles: they must go round each profile in the same order");

  // The same number of points between each two anchors on every profile.
  const N = 160;
  let start: number[];
  let total: number;
  let resampled: Vec3[][];
  const kinkCols: number[] = [];
  if (!exact) {
    const counts = anchors.map((_, k) => Math.max(3, Math.round(N * ((k + 1 < anchors.length ? rel(0, k + 1) : 1) - rel(0, k)))));
    start = counts.map((_, k) => counts.slice(0, k).reduce((a, b) => a + b, 0));
    total = counts.reduce((a, b) => a + b, 0);
    resampled = secs.map((sec, i) => {
      const out: Vec3[] = [];
      anchors.forEach((an, k) => {
        const from = an.a[i];
        const to = from + ((k + 1 < anchors.length ? rel(i, k + 1) : 1) - rel(i, k));
        for (let m = 0; m < counts[k]; m++) out.push(at(sec, from + ((to - from) * m) / counts[k]));
      });
      return out;
    });
  } else {
    // Each profile's corners points of the grid, a column (kinked) on every profile: sampled past them, a star's
    // points were cut off.
    start = [];
    const rs: Vec3[][] = secs.map(() => []);
    anchors.forEach((an, k) => {
      const width = secs.map((_, i) => (k + 1 < anchors.length ? rel(i, k + 1) : 1) - rel(i, k));
      const marks: number[] = [];
      let atAnchor = false;
      secs.forEach((sec, i) => {
        for (const c of sec.corners) {
          const d = (((c - an.a[i]) % 1) + 1) % 1;
          if (d < 1e-9 || d > 1 - 1e-9) atAnchor = true;
          else if (d < width[i] - 1e-9) marks.push(d / width[i]);
        }
      });
      marks.sort((x, y) => x - y);
      const cuts = [0];
      for (const m of marks) if (m - cuts[cuts.length - 1] > 1e-6 && 1 - m > 1e-6) cuts.push(m);
      cuts.push(1);
      start.push(rs[0].length);
      if (atAnchor) kinkCols.push(rs[0].length);
      const Nk = Math.max(3, Math.round(N * width[0]));
      for (let c = 0; c + 1 < cuts.length; c++) {
        if (c) kinkCols.push(rs[0].length);
        const cnt = Math.max(3, Math.round(Nk * (cuts[c + 1] - cuts[c])));
        for (let m = 0; m < cnt; m++) {
          const f = cuts[c] + ((cuts[c + 1] - cuts[c]) * m) / cnt;
          secs.forEach((sec, i) => rs[i].push(at(sec, an.a[i] + width[i] * f)));
        }
      }
    });
    resampled = rs;
    total = rs[0].length;
  }

  // Between profiles: sections that follow the guides.
  const railAnchors = anchors.map((an, k) => ({ an, idx: start[k] })).filter((x) => x.an.rail >= 0);
  const sections: Vec3[][] = [resampled[0]];
  // (Since generation 5, more of them where a guide bends: a section a degree of its turn. With six, the side
  // between them strayed up to 0.02 mm off a guide bowing out 3 mm.)
  const bend = (c: Curve, r0: number, r1: number) => {
    let turn = 0;
    const steps = 200;
    let prev: Vec3 | null = null;
    for (let k = 0; k < steps; k++) {
      const d = sub(at(c, r0 + ((r1 - r0) * (k + 1)) / steps), at(c, r0 + ((r1 - r0) * k) / steps));
      if (len(d) === 0) continue;
      const u = norm(d);
      const a = prev ? Math.acos(Math.min(1, Math.max(-1, dot(prev, u)))) : 0;
      // (A guide's corner gets a section of its own, below.)
      if (a < (5 * Math.PI) / 180) turn += a;
      prev = u;
    }
    return (turn * 180) / Math.PI;
  };
  const rowOf = [0];
  const kinkRows: number[] = [];
  for (let i = 0; i + 1 < resampled.length; i++) {
    {
      const M = !railAnchors.length ? 3 : !exact ? 6 : Math.min(40, Math.max(6, Math.ceil(Math.max(...railAnchors.map(({ an }) => bend(railCurves[an.rail], an.r[i], an.r[i + 1]))))));
      let ts = Array.from({ length: M }, (_, m) => (m + 1) / (M + 1));
      const kinkAt: number[] = [];
      if (exact) {
        // A section at each corner of a guide between the profiles, the side kinked there: smooth, it ran off the corner.
        for (const { an } of railAnchors)
          for (const c of (railCurves[an.rail] as { corners?: number[] }).corners ?? []) {
            const t = (c - an.r[i]) / (an.r[i + 1] - an.r[i]);
            if (t > 1e-6 && t < 1 - 1e-6 && !kinkAt.some((k) => Math.abs(k - t) < 1e-6)) kinkAt.push(t);
          }
        ts = [...ts.filter((t) => kinkAt.every((k) => Math.abs(k - t) > 0.25 / (M + 1))), ...kinkAt].sort((a, b) => a - b);
        // At least two sections between each two kinks (a smooth piece needs four rows).
        const hard = [0, ...[...kinkAt].sort((a, b) => a - b), 1];
        for (let h = 0; h + 1 < hard.length; h++) {
          const [a, b] = [hard[h], hard[h + 1]];
          if (ts.filter((t) => t > a && t < b).length < 2) ts = [...ts.filter((t) => !(t > a && t < b)), a + (b - a) / 3, a + (2 * (b - a)) / 3].sort((x, y) => x - y);
        }
      }
      for (const t of ts) {
        if (kinkAt.includes(t)) kinkRows.push(sections.length);
        const P = resampled[i].map((p, j) => add(p, scale(sub(resampled[i + 1][j], p), t)));
        if (!railAnchors.length) {
          sections.push(P);
          continue;
        }
        const moves = railAnchors.map(({ an, idx }) => ({ idx, d: sub(at(railCurves[an.rail], an.r[i] + (an.r[i + 1] - an.r[i]) * t), P[idx]) }));
        // Each point moved as the guides either side of it are, by how near it is to each.
        sections.push(
          P.map((p, j) => {
            if (moves.length === 1) return add(p, moves[0].d);
            let q = moves.length - 1;
            for (let k = 0; k < moves.length; k++) if (moves[k].idx <= j) q = k;
            const a = moves[q];
            const b = moves[(q + 1) % moves.length];
            const span = (b.idx - a.idx + total) % total || total;
            const w = ((j - a.idx + total) % total) / span;
            return add(p, add(scale(a.d, 1 - w), scale(b.d, w)));
          }),
        );
      }
    }
    sections.push(resampled[i + 1]);
    rowOf.push(sections.length - 1);
  }

  if (!exact) return gridSolid(sections, size);
  // Where a guide turns sharply at a profile (a guide of straight pieces), the side kinks there too: carried on
  // smoothly, it ran off the guide.
  const turns = (c: Curve, r: number) => {
    const d = 1e-4;
    if (r - d < 0 || r + d > 1) return false;
    const a = sub(at(c, r), at(c, r - d));
    const b = sub(at(c, r + d), at(c, r));
    return len(a) > 0 && len(b) > 0 && dot(norm(a), norm(b)) < Math.cos(Math.PI / 180);
  };
  for (let i = 1; i + 1 < secs.length; i++) if (railAnchors.some(({ an }) => turns(railCurves[an.rail], an.r[i]))) kinkRows.push(rowOf[i]);
  return gridSolidExact(sections, kinkRows, kinkCols, size);
}
