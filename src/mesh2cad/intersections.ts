// Port of mesh2cad (MIT, © 2026 gregfranco) – see THIRD-PARTY-NOTICES.md
//
// The curve two cylinders meet in, taken from the kernel itself with the curve's place on each surface (the
// original's intersections.py). It does not fit surfaces or stand in for building the topology: it only supplies
// one shared edge for a closed boundary that one branch of the intersection covers whole, and beyond doubt.

import { cross, norm, sub, type V3 } from "./linalg";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type OC = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Shape = any;

/** How far the points are from the polyline through `boundary`, at most. */
function polylineDistance(points: V3[], boundary: V3[]): number {
  let worst = 0;
  for (const p of points) {
    let best = Infinity;
    for (let i = 0; i + 1 < boundary.length; i++) {
      const a = boundary[i];
      const d = sub(boundary[i + 1], a);
      const l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
      if (l2 <= 1e-30) return Infinity;
      const r = sub(p, a);
      const t = Math.min(1, Math.max(0, (r[0] * d[0] + r[1] * d[1] + r[2] * d[2]) / l2));
      best = Math.min(best, norm([r[0] - t * d[0], r[1] - t * d[1], r[2] - t * d[2]]));
    }
    worst = Math.max(worst, best);
  }
  return worst;
}

/**
 * The shared edge of two cylinders along a closed boundary of the mesh, or null with the reason why not. The
 * vertices of the source must match one branch of the intersection within the fit budget; curve and polygon may
 * stand apart by the builder's own chord allowance, both ways; no tolerance carried is ever made larger.
 */
export function closedCylinderEdge(oc: OC, first: Shape, second: Shape, axes: [V3, V3], points: V3[], o: { closed: boolean; fitBudget: number; chordBudget: number }): { edge: Shape | null; reason?: string } {
  const decline = (reason: string) => ({ edge: null, reason });
  if (!o.closed) return decline("open boundary");
  if (points.length < 9 || !points.every((p) => p.every(Number.isFinite)) || !(o.fitBudget > 0) || !(o.chordBudget > 0)) return decline("insufficient boundary or invalid budget");
  const boundary = norm(sub(points[0], points[points.length - 1])) <= 1e-12 ? points : [...points, points[0]];
  if (norm(cross(axes[0], axes[1])) <= 1e-3) return decline("parallel or near-tangent axes");
  const made: Shape[] = [];
  const g = <T>(x: T): T => (made.push(x), x);
  const P = (p: V3) => g(new oc.gp_Pnt(p[0], p[1], p[2]));
  try {
    const ff = g(new oc.IntTools_FaceFace());
    ff.SetParameters(true, true, true, 1e-9);
    ff.Perform(g(new oc.BRepBuilderAPI_MakeFace(first, 1e-7)).Face(), g(new oc.BRepBuilderAPI_MakeFace(second, 1e-7)).Face());
    if (!ff.IsDone()) return decline("no intersection");
    const lines = ff.Lines();
    const matches: { branch: Shape; parameters: number[] }[] = [];
    for (let i = 1; i <= lines.Length(); i++) {
      const branch = lines.Value(i);
      const curve = branch.Curve();
      if (!curve || curve.IsNull?.() || !curve.IsClosed()) continue;
      const lo = curve.FirstParameter();
      const hi = curve.LastParameter();
      if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) continue;
      let residual = 0;
      const parameters: number[] = [];
      let all = true;
      for (const p of boundary) {
        const pr = g(new oc.GeomAPI_ProjectPointOnCurve(P(p), curve));
        if (!pr.NbPoints()) {
          all = false;
          break;
        }
        residual = Math.max(residual, pr.LowerDistance());
        parameters.push(pr.LowerDistanceParameter());
      }
      if (all && residual <= o.fitBudget) matches.push({ branch, parameters });
    }
    if (matches.length !== 1) return decline("no unique branch within source fit budget");
    const { branch, parameters } = matches[0];
    const curve = branch.Curve();
    const lo = curve.FirstParameter();
    const hi = curve.LastParameter();
    const period = hi - lo;
    const increments: number[] = [];
    for (let i = 0; i + 1 < parameters.length; i++) {
      const d = parameters[i + 1] - parameters[i] + period / 2;
      increments.push((((d % period) + period) % period) - period / 2);
    }
    const turn = increments.reduce((s, v) => s + v, 0) / period;
    if (Math.abs(Math.abs(turn) - 1) > 1e-6 || Math.max(...increments.map(Math.abs)) >= period / 4) return decline("boundary does not cover one complete branch");
    if (Math.min(...increments.map((v) => v * Math.sign(turn))) < -1e-9 * period) return decline("boundary reverses along branch");
    const samples = Array.from({ length: 257 }, (_, i) => lo + ((hi - lo) * i) / 256);
    const positions = samples.map((t): V3 => {
      const p = g(curve.Value(t));
      return [p.X(), p.Y(), p.Z()];
    });
    const reverse = polylineDistance(positions, boundary);
    let forward = 0;
    for (let i = 0; i + 1 < boundary.length; i++)
      for (const f of [0, 0.25, 0.5, 0.75]) {
        const a = boundary[i];
        const b = boundary[i + 1];
        const pr = g(new oc.GeomAPI_ProjectPointOnCurve(P([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]), a[2] + f * (b[2] - a[2])]), curve));
        forward = Math.max(forward, pr.NbPoints() ? pr.LowerDistance() : Infinity);
      }
    if (Math.max(forward, reverse) > o.chordBudget) return decline("bidirectional boundary chord budget exceeded");
    const pcurves = [branch.FirstCurve2d(), branch.SecondCurve2d()];
    if (pcurves.some((c) => !c || c.IsNull?.())) return decline("no curve on a surface");
    const surfaces = [first, second];
    let physical = 0;
    let gap = 0;
    let minCross = 1;
    for (let k = 0; k < samples.length; k++) {
      const xyz = positions[k];
      const point = P(xyz);
      const normals: V3[] = [];
      for (let s = 0; s < 2; s++) {
        const uv = g(pcurves[s].Value(samples[k]));
        gap = Math.max(gap, point.Distance(g(surfaces[s].Value(uv.X(), uv.Y()))));
        const pr = g(new oc.GeomAPI_ProjectPointOnSurf(point, surfaces[s]));
        physical = Math.max(physical, pr.NbPoints() ? pr.LowerDistance() : Infinity);
        const loc = g(surfaces[s].Location());
        const axis = axes[s];
        let radial = sub(xyz, [loc.X(), loc.Y(), loc.Z()]);
        const h = radial[0] * axis[0] + radial[1] * axis[1] + radial[2] * axis[2];
        radial = [radial[0] - h * axis[0], radial[1] - h * axis[1], radial[2] - h * axis[2]];
        const l = norm(radial);
        normals.push([radial[0] / l, radial[1] / l, radial[2] / l]);
      }
      minCross = Math.min(minCross, norm(cross(normals[0], normals[1])));
    }
    if (minCross <= 1e-3) return decline("tangent or near-tangent intersection");
    if (Math.max(physical, gap) > 1e-7) return decline("shared representation exceeds unchanged edge tolerance");
    const maker = g(new oc.BRepBuilderAPI_MakeEdge(curve));
    if (!maker.IsDone()) return decline("kernel edge construction failed");
    const edge = maker.Edge();
    const builder = g(new oc.BRep_Builder());
    const tolerance = oc.BRep_Tool.Tolerance(edge);
    if (tolerance > 1e-7) return decline("kernel edge tolerance exceeds limit");
    for (let s = 0; s < 2; s++) builder.UpdateEdge(edge, pcurves[s], surfaces[s], g(new oc.TopLoc_Location()), tolerance);
    if (oc.BRep_Tool.Tolerance(edge) !== tolerance) return decline("pcurve attachment changed edge tolerance");
    return { edge: turn < 0 ? oc.TopoDS.Edge(edge.Reversed()) : edge };
  } catch (e) {
    return decline(`kernel intersection declined: ${(e as Error).name}`);
  } finally {
    for (const x of made) {
      try {
        x.delete();
      } catch {
        // (Gone with its owner.)
      }
    }
  }
}
