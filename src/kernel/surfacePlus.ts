// More surface tools (doc SurfaceFeature ops boundary, blend, match, fair, untrim): the grids of points they are
// built from are worked out here as plain numbers (testable without the kernel), then one smooth surface is put
// through each grid.

import { cast, getOC, measureArea, type Face, type Shape3D } from "replicad";
import type { Vec3 } from "../doc/types";
import { add, cross, dot, len, norm, scale, sub } from "../geom";

/** A run of points cut into `n` points equally spaced along it (by length). */
export function resample(pts: Vec3[], n: number): Vec3[] {
  if (pts.length < 2) return Array.from({ length: n }, () => pts[0]);
  const lens = pts.slice(1).map((p, i) => len(sub(p, pts[i])));
  const total = lens.reduce((s, x) => s + x, 0);
  const out: Vec3[] = [];
  let i = 0;
  let run = 0;
  for (let k = 0; k < n; k++) {
    const want = (total * k) / (n - 1);
    while (i < lens.length - 1 && run + lens[i] < want) run += lens[i++];
    const f = lens[i] > 0 ? Math.max(0, Math.min(1, (want - run) / lens[i])) : 0;
    out.push(add(pts[i], scale(sub(pts[i + 1], pts[i]), f)));
  }
  return out;
}

/**
 * Three or four curves (point runs, any order and way round) put end to end round a loop: each turned so it starts
 * where the one before ends. null: they don't close a loop (`tol` apart at most at each corner).
 */
export function chainSides(sides: Vec3[][], tol: number): Vec3[][] | null {
  if (sides.length < 3 || sides.length > 4) return null;
  const left = sides.slice(1).map((s) => s);
  const out: Vec3[][] = [sides[0]];
  while (left.length) {
    const end = out[out.length - 1].at(-1)!;
    const k = left.findIndex((s) => len(sub(s[0], end)) <= tol || len(sub(s.at(-1)!, end)) <= tol);
    if (k < 0) return null;
    const s = left.splice(k, 1)[0];
    out.push(len(sub(s[0], end)) <= tol ? s : [...s].reverse());
  }
  return len(sub(out.at(-1)!.at(-1)!, out[0][0])) <= tol ? out : null;
}

/**
 * The Coons patch over a loop of four sides (or three: the fourth a point): rows of `n` points, `n` rows - each
 * side's points exact along the edge of the grid, the inside blended between them.
 */
export function coonsGrid(loop: Vec3[][], n: number): Vec3[][] {
  const s = loop.map((x) => resample(x, n));
  const corner = s[0][0];
  // Three sides: the fourth is the corner where the third ends and the first starts.
  const s3 = s[3] ?? Array.from({ length: n }, () => corner);
  const c0 = (i: number) => s[0][i];
  const d1 = (j: number) => s[1][j];
  const c1 = (i: number) => s[2][n - 1 - i];
  const d0 = (j: number) => s3[n - 1 - j];
  const P00 = c0(0);
  const P10 = c0(n - 1);
  const P01 = c1(0);
  const P11 = c1(n - 1);
  const rows: Vec3[][] = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const row: Vec3[] = [];
    for (let j = 0; j < n; j++) {
      const v = j / (n - 1);
      const ruled = add(add(scale(c0(i), 1 - v), scale(c1(i), v)), add(scale(d0(j), 1 - u), scale(d1(j), u)));
      const bi = add(add(scale(P00, (1 - u) * (1 - v)), scale(P10, u * (1 - v))), add(scale(P01, (1 - u) * v), scale(P11, u * v)));
      row.push(sub(ruled, bi));
    }
    rows.push(row);
  }
  return rows;
}

/**
 * A blend between two edges: for each pair of matching points, a curve leaving the first edge along `ta` (out of
 * its face) and arriving at the second against `tb` (out of that face) - a cubic (G1: the faces' slopes carried on)
 * or a quintic with no bend at its ends (G2 onto flat faces). `tension` scales how far the slopes reach. Rows across
 * the gap, `m` points each.
 */
export function blendGrid(a: Vec3[], ta: Vec3[], b: Vec3[], tb: Vec3[], m: number, kind: "g1" | "g2", tension = 1): Vec3[][] {
  return a.map((p, i) => {
    const q = b[i];
    const k = tension * len(sub(q, p));
    const d0 = scale(norm(ta[i]), k);
    const d1 = scale(norm(tb[i]), -k);
    const row: Vec3[] = [];
    for (let j = 0; j < m; j++) {
      const s = j / (m - 1);
      let h0: number, h1: number, g0: number, g1: number;
      if (kind === "g1") {
        h0 = 2 * s ** 3 - 3 * s ** 2 + 1;
        h1 = -2 * s ** 3 + 3 * s ** 2;
        g0 = s ** 3 - 2 * s ** 2 + s;
        g1 = s ** 3 - s ** 2;
      } else {
        // Quintic Hermite, second derivatives 0 at both ends.
        h0 = 1 - 10 * s ** 3 + 15 * s ** 4 - 6 * s ** 5;
        h1 = 10 * s ** 3 - 15 * s ** 4 + 6 * s ** 5;
        g0 = s - 6 * s ** 3 + 8 * s ** 4 - 3 * s ** 5;
        g1 = -4 * s ** 3 + 7 * s ** 4 - 3 * s ** 5;
      }
      row.push(add(add(scale(p, h0), scale(q, h1)), add(scale(d0, g0), scale(d1, g1))));
    }
    return row;
  });
}

/**
 * A grid smoothed (faired): each inner point moved toward the middle of its four neighbours, `passes` times, by
 * `amount` (0 – 1) each time; the points round the edge stay where they are.
 */
export function fairGrid(rows: Vec3[][], passes: number, amount = 0.5): Vec3[][] {
  let g = rows.map((r) => r.map((p) => [...p] as Vec3));
  const nu = g.length;
  const nv = g[0].length;
  for (let k = 0; k < passes; k++) {
    const next = g.map((r) => r.map((p) => [...p] as Vec3));
    for (let i = 1; i < nu - 1; i++)
      for (let j = 1; j < nv - 1; j++) {
        const mid = scale(add(add(g[i - 1][j], g[i + 1][j]), add(g[i][j - 1], g[i][j + 1])), 0.25);
        next[i][j] = add(g[i][j], scale(sub(mid, g[i][j]), amount));
      }
    g = next;
  }
  return g;
}

/** How far a grid's inner points stand off a smooth surface through their neighbours (the largest): the bumps' size. */
export function bumpiness(rows: Vec3[][]): number {
  let worst = 0;
  for (let i = 1; i < rows.length - 1; i++)
    for (let j = 1; j < rows[0].length - 1; j++) {
      const mid = scale(add(add(rows[i - 1][j], rows[i + 1][j]), add(rows[i][j - 1], rows[i][j + 1])), 0.25);
      worst = Math.max(worst, len(sub(rows[i][j], mid)));
    }
  return worst;
}

/** Which side of a grid a run of points lies along: 0 the first row, 1 the last row, 2 the first column, 3 the last column; and how far off on average. */
export function nearestSide(rows: Vec3[][], pts: Vec3[]): { side: 0 | 1 | 2 | 3; off: number } {
  const n = rows.length;
  const m = rows[0].length;
  const sides: Vec3[][] = [rows[0], rows[n - 1], rows.map((r) => r[0]), rows.map((r) => r[m - 1])];
  let best = { side: 0 as 0 | 1 | 2 | 3, off: Infinity };
  sides.forEach((s, k) => {
    const near = (q: Vec3) => Math.min(...s.map((p) => len(sub(p, q))));
    const off = pts.reduce((t, q) => t + near(q), 0) / pts.length;
    if (off < best.off) best = { side: k as 0 | 1 | 2 | 3, off };
  });
  return best;
}

/**
 * A grid bent so that one side lies on a run of points (G0), and with `across` (one direction a point, out of the
 * face beyond) also leaving it at that slope (G1): the change fades out toward the opposite side.
 */
export function matchGrid(rows: Vec3[][], side: 0 | 1 | 2 | 3, target: Vec3[], across?: Vec3[]): Vec3[][] {
  // Worked as rows from that side inward: turned so the side is row 0, then turned back.
  const n = rows.length;
  const m = rows[0].length;
  const get = (k: number, t: number): Vec3 => (side === 0 ? rows[k][t] : side === 1 ? rows[n - 1 - k][t] : side === 2 ? rows[t][k] : rows[t][m - 1 - k]);
  const depth = side < 2 ? n : m;
  const width = side < 2 ? m : n;
  const edge = Array.from({ length: width }, (_, t) => get(0, t));
  // The target the same way round as the side, cut to as many points.
  let tgt = resample(target, width);
  if (len(sub(tgt[0], edge[0])) + len(sub(tgt[width - 1], edge[width - 1])) > len(sub(tgt[0], edge[width - 1])) + len(sub(tgt[width - 1], edge[0]))) tgt = tgt.reverse();
  const acr = across && resample(across, width);
  const out: Vec3[][] = Array.from({ length: depth }, (_, k) => Array.from({ length: width }, (_, t) => get(k, t)));
  const fade = (k: number) => {
    const x = 1 - k / (depth - 1);
    return x * x * (3 - 2 * x);
  };
  for (let t = 0; t < width; t++) {
    const d = sub(tgt[t], edge[t]);
    for (let k = 0; k < depth; k++) out[k][t] = add(out[k][t], scale(d, fade(k)));
  }
  if (acr) {
    for (let t = 0; t < width; t++) {
      const step = len(sub(out[1][t], out[0][t]));
      const want = add(out[0][t], scale(norm(acr[t]), step));
      const d = sub(want, out[1][t]);
      // Full at the second row, fading to nothing a third of the way in (the edge itself stays put).
      for (let k = 1; k < depth; k++) out[k][t] = add(out[k][t], scale(d, Math.max(0, 1 - (k - 1) / Math.max(1, (depth - 1) / 3))));
    }
  }
  // Back the way the grid was.
  const back: Vec3[][] = rows.map((r) => r.map((p) => [...p] as Vec3));
  for (let k = 0; k < depth; k++)
    for (let t = 0; t < width; t++) {
      const p = out[k][t];
      if (side === 0) back[k][t] = p;
      else if (side === 1) back[n - 1 - k][t] = p;
      else if (side === 2) back[t][k] = p;
      else back[t][m - 1 - k] = p;
    }
  return back;
}

/** The direction across an edge at a point, along a face and out of it (away from its middle): which way the face would carry on. */
export function outAcross(tangent: Vec3, normal: Vec3, toMiddle: Vec3): Vec3 {
  let d = norm(cross(tangent, normal));
  if (dot(d, toMiddle) > 0) d = scale(d, -1);
  return d;
}

// ------------------------------------------------------------ kernel

/** One smooth face through a grid of points (rows of the same length), within `tol`. */
export function gridFace(rows: Vec3[][], tol: number): Face {
  const oc = getOC();
  const gc: { delete(): void }[] = [];
  const keep = <T extends { delete(): void }>(x: T): T => (gc.push(x), x);
  try {
    const nu = rows.length;
    const nv = rows[0].length;
    const grid = keep(new oc.NCollection_Array2_gp_Pnt(1, nu, 1, nv));
    rows.forEach((row, i) => row.forEach((p, j) => grid.SetValue(i + 1, j + 1, keep(new oc.gp_Pnt(...p)))));
    const fit = keep(new oc.GeomAPI_PointsToBSplineSurface(grid, 3, 8, oc.GeomAbs_Shape.GeomAbs_C2, tol));
    if (!fit.IsDone()) throw new Error("No smooth surface goes through those points");
    const mk = keep(new oc.BRepBuilderAPI_MakeFace(fit.Surface(), Math.max(tol * 1e-2, 1e-7)));
    if (!mk.IsDone()) throw new Error("No smooth surface goes through those points");
    return cast(mk.Face()) as unknown as Face;
  } finally {
    for (const o of gc.reverse()) o.delete();
  }
}

/** A face's points on a grid over its whole (u, v) box, `n` × `n`. */
export function faceGrid(face: Face, n: number): Vec3[][] {
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => face.pointOnSurface(i / (n - 1), j / (n - 1)).toTuple() as Vec3));
}

/** A face's surface over its whole (u, v) box: the holes in it and its cut-away corners given back (untrimmed). */
export function untrimFace(face: Face, tol: number): Face {
  const oc = getOC();
  const { uMin, uMax, vMin, vMax } = face.UVBounds;
  const mk = new oc.BRepBuilderAPI_MakeFace(oc.BRep_Tool.Surface(face.wrapped), uMin, uMax, vMin, vMax, tol);
  try {
    if (!mk.IsDone()) throw new Error("This face's surface can't be given back whole");
    const made = cast(mk.Face()) as unknown as Face;
    return face.orientation === "backward" ? (cast(made.wrapped.Reversed()) as unknown as Face) : made;
  } finally {
    mk.delete();
  }
}

/** A body with every face turned the other way (its normals flipped). */
export function flipped(body: Shape3D): Shape3D {
  return cast(body.wrapped.Reversed()) as Shape3D;
}

/** Edges two faces of a shape share (where a round can go between them). */
export function sharedEdges(shape: Shape3D): import("replicad").Edge[] {
  const seen: { e: import("replicad").Edge; n: number }[] = [];
  for (const f of shape.faces)
    for (const e of f.edges) {
      const hit = seen.find((x) => x.e.isSame(e));
      if (hit) hit.n++;
      else seen.push({ e, n: 1 });
    }
  return seen.filter((x) => x.n >= 2).map((x) => x.e);
}

/** A round of radius r along the edges two faces of a sewn surface share. */
export function roundShared(shape: Shape3D, r: number): Shape3D {
  const oc = getOC();
  const edges = sharedEdges(shape);
  if (!edges.length) throw new Error("The surfaces don't meet along an edge (stitch them first, or move them to touch)");
  const mk = new oc.BRepFilletAPI_MakeFillet(shape.wrapped, oc.ChFi3d_FilletShape.ChFi3d_Rational);
  try {
    for (const e of edges) mk.Add(r, oc.TopoDS.Edge(e.wrapped));
    mk.Build(new oc.Message_ProgressRange());
    if (!mk.IsDone()) throw new Error("A round that big doesn't fit between those surfaces - try a smaller one");
    return cast(mk.Shape()) as Shape3D;
  } finally {
    mk.delete();
  }
}

/**
 * Whether a face is trimmed: holes in it, or its outline cut in from the whole (u, v) box of its surface (its area
 * less than the box's).
 */
export function isTrimmed(face: Face, tol: number): boolean {
  if (face.clone().innerWires().length) return true;
  try {
    const whole = untrimFace(face, tol);
    return measureArea(face) < measureArea(whole) * (1 - 1e-4);
  } catch {
    return false;
  }
}


/**
 * A smoothed or bent face cut back to the old face's outline: every loop of the old face (its outline and its
 * holes) carried onto the new surface the way the grid's points moved (`from` → `to`, the face's grid over its whole
 * (u, v) box, as faceGrid gives it), and the new surface trimmed by them. Null: the loops would not close on it.
 */
export function retrimFace(old: Face, made: Face, from: Vec3[][], to: Vec3[][], tol: number): Face | null {
  const oc = getOC();
  const gc: { delete(): void }[] = [];
  const keep = <T extends { delete(): void }>(x: T): T => (gc.push(x), x);
  try {
    const n = from.length;
    const { uMin, uMax, vMin, vMax } = old.UVBounds;
    const sOld = oc.BRep_Tool.Surface(old.wrapped);
    const sNew = oc.BRep_Tool.Surface(made.wrapped);
    // How far the grid moved at (s, t) in 0 – 1 over the old box: between the four grid points round it.
    const moved = (s: number, t: number): Vec3 => {
      const x = Math.max(0, Math.min(n - 1 - 1e-9, s * (n - 1)));
      const y = Math.max(0, Math.min(n - 1 - 1e-9, t * (n - 1)));
      const i = Math.floor(x);
      const j = Math.floor(y);
      const a = x - i;
      const b = y - j;
      const d = (ii: number, jj: number) => sub(to[ii][jj], from[ii][jj]);
      return add(add(scale(d(i, j), (1 - a) * (1 - b)), scale(d(i + 1, j), a * (1 - b))), add(scale(d(i, j + 1), (1 - a) * b), scale(d(i + 1, j + 1), a * b)));
    };
    // An old (u, v) to the new surface's: the point there, moved as the grid did, then found on the new surface.
    const carry = (u: number, v: number): { uv: [number, number]; p: Vec3 } => {
      const q = keep(sOld.Value(u, v));
      const p = add([q.X(), q.Y(), q.Z()], moved((u - uMin) / (uMax - uMin), (v - vMin) / (vMax - vMin)));
      const pr = keep(new oc.GeomAPI_ProjectPointOnSurf(keep(new oc.gp_Pnt(...p)), sNew, oc.Extrema_ExtAlgo.Extrema_ExtAlgo_Grad));
      if (!pr.NbPoints()) throw new Error("off");
      const { U, V } = pr.LowerDistanceParameters(0, 0);
      const uv: [number, number] = [U, V];
      const at = keep(sNew.Value(uv[0], uv[1]));
      return { uv, p: [at.X(), at.Y(), at.Z()] };
    };
    const builder = keep(new oc.BRep_Builder());
    const face = keep(new oc.TopoDS_Face());
    builder.MakeFace(face, sNew, tol);
    for (const w of [old.clone().outerWire(), ...old.clone().innerWires()]) {
      const wire = keep(new oc.TopoDS_Wire());
      builder.MakeWire(wire);
      for (const e of w.edges) {
        const c2 = keep(new oc.BRepAdaptor_Curve2d(e.wrapped, old.wrapped));
        const t0 = c2.FirstParameter();
        const t1 = c2.LastParameter();
        const N = 64;
        const pts = Array.from({ length: N + 1 }, (_, i) => {
          const q = keep(c2.Value(t0 + ((t1 - t0) * i) / N));
          return carry(q.X(), q.Y());
        });
        // A cubic B-spline with the carried points as its poles (ends held on the first and last): within a few
        // thousandths of a mm of them at this many. (The fitting class's constructors can't be told apart by the binding.)
        // (Each inner pole pushed out by how far a cubic spline's point falls short of it - (a + 4b + c) / 6 - so the
        // curve passes through the points to a ten-thousandth, not inside them: a hole came out small.)
        const poles = keep(new oc.NCollection_Array1_gp_Pnt2d(1, N + 1));
        pts.forEach((x, i) => {
          const [a, b, c] = [pts[Math.max(0, i - 1)].uv, x.uv, pts[Math.min(N, i + 1)].uv];
          const inner = i > 1 && i < N - 1;
          const at = (k: 0 | 1) => (inner ? b[k] + (b[k] - (a[k] + 4 * b[k] + c[k]) / 6) : b[k]);
          poles.SetValue(i + 1, keep(new oc.gp_Pnt2d(at(0), at(1))));
        });
        const deg = 3;
        const nk = N + 1 - deg + 1;
        const knots = keep(new oc.NCollection_Array1_double(1, nk));
        const mults = keep(new oc.NCollection_Array1_int(1, nk));
        for (let i = 0; i < nk; i++) {
          knots.SetValue(i + 1, i / (nk - 1));
          mults.SetValue(i + 1, i === 0 || i === nk - 1 ? deg + 1 : 1);
        }
        const pc = keep(new oc.Geom2d_BSplineCurve(poles, knots, mults, deg, false));
        const mk = keep(new oc.BRepBuilderAPI_MakeEdge(pc as never, sNew));
        if (!mk.IsDone()) return null;
        const edge = mk.Edge();
        builder.Add(wire, e.wrapped.Orientation() === oc.TopAbs_Orientation.TopAbs_REVERSED ? edge.Reversed() : edge);
      }
      builder.Add(face, wire);
    }
    oc.BRepLib.BuildCurves3d(face);
    const fix = keep(new oc.ShapeFix_Face(face));
    fix.SetPrecision(tol);
    fix.Perform();
    const out = cast(fix.Face()) as unknown as Face;
    return old.orientation === "backward" ? (cast(out.wrapped.Reversed()) as unknown as Face) : out;
  } catch {
    return null;
  } finally {
    for (const o of gc.reverse()) o.delete();
  }
}
