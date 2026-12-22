// Section: where a sketch's plane cuts a body - a mesh put in from a file (STL, OBJ, 3MF) as well as a solid - made
// the sketch's own curves: lines, arcs, circles and splines (outlineCurves), from the body's triangles. For drawing a
// part again from a print or a scan: its section at a height, then dimensioned and extruded.

import type { PlaneDef, SketchEntity, Vec2, Vec3 } from "../doc/types";
import { dot, toPlane } from "../geom";
import { outlineCurves } from "./silhouette";

/**
 * The runs of points where the plane cuts the triangles, each run in order: a closed one starts and ends on the same
 * point (a closed mesh gives only those); an open mesh's cut can end at its rim.
 */
export function sectionLoops(positions: ArrayLike<number>, indices: ArrayLike<number>, plane: PlaneDef): Vec2[][] {
  const n = plane.normal;
  const o = plane.origin;
  const P = (i: number): Vec3 => [positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]];
  // How far the body reaches, for what counts as "on the plane" and as the same point.
  let span = 0;
  for (let i = 0; i < positions.length; i++) span = Math.max(span, Math.abs(positions[i] - o[i % 3]));
  const eps = Math.max(span, 1) * 1e-9;
  const dist = (p: Vec3) => dot([p[0] - o[0], p[1] - o[1], p[2] - o[2]], n);
  // (A vertex lying exactly on the plane is moved a hair off it: a cut through a vertex or along an edge then still
  // gives each triangle one clean segment, and the neighbours agree on it.)
  const side = (d: number) => (Math.abs(d) <= eps ? eps * 2 : d);
  const segs: [Vec2, Vec2][] = [];
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const v = [P(indices[t]), P(indices[t + 1]), P(indices[t + 2])];
    const d = v.map((p) => side(dist(p)));
    const cut: Vec3[] = [];
    for (let k = 0; k < 3; k++) {
      const a = k;
      const b = (k + 1) % 3;
      if (d[a] > 0 === d[b] > 0) continue;
      const s = d[a] / (d[a] - d[b]);
      cut.push([v[a][0] + (v[b][0] - v[a][0]) * s, v[a][1] + (v[b][1] - v[a][1]) * s, v[a][2] + (v[b][2] - v[a][2]) * s]);
    }
    if (cut.length === 2) segs.push([toPlane(plane, cut[0]), toPlane(plane, cut[1])]);
  }
  if (!segs.length) return [];
  // The segments joined end to end (each end found by its place, rounded).
  const q = Math.max(span, 1) * 1e-7;
  const key = (p: Vec2) => `${Math.round(p[0] / q)},${Math.round(p[1] / q)}`;
  const at = new Map<string, number[]>();
  segs.forEach((s, i) => {
    for (const p of s) {
      const k = key(p);
      const l = at.get(k);
      if (l) l.push(i);
      else at.set(k, [i]);
    }
  });
  const used = new Uint8Array(segs.length);
  const next = (p: Vec2): Vec2 | null => {
    for (const i of at.get(key(p)) ?? []) {
      if (used[i]) continue;
      used[i] = 1;
      return key(segs[i][0]) === key(p) ? segs[i][1] : segs[i][0];
    }
    return null;
  };
  const loops: Vec2[][] = [];
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const run: Vec2[] = [segs[i][0], segs[i][1]];
    // Forward, then (an open run) backward from its start.
    for (let p = next(run[run.length - 1]); p; p = next(run[run.length - 1])) run.push(p);
    if (key(run[0]) !== key(run[run.length - 1])) for (let p = next(run[0]); p; p = next(run[0])) run.unshift(p);
    // (Points closer than the rounding, from tiny slivers, dropped.)
    const clean = run.filter((p, k) => k === 0 || Math.hypot(p[0] - run[k - 1][0], p[1] - run[k - 1][1]) > q);
    if (clean.length >= 2) loops.push(clean);
  }
  return loops;
}

/** Where the plane cuts the body, as the sketch's curves. `tol`: how far a curve may stray from the cut (by default a little more than a mesh's round faces stray from round). */
export function sectionCurves(positions: ArrayLike<number>, indices: ArrayLike<number>, plane: PlaneDef, id: () => string, tol?: number): SketchEntity[] {
  const loops = sectionLoops(positions, indices, plane);
  let lo = [Infinity, Infinity];
  let hi = [-Infinity, -Infinity];
  for (const l of loops)
    for (const p of l) {
      lo = [Math.min(lo[0], p[0]), Math.min(lo[1], p[1])];
      hi = [Math.max(hi[0], p[0]), Math.max(hi[1], p[1])];
    }
  const size = loops.length ? Math.max(hi[0] - lo[0], hi[1] - lo[1]) : 1;
  const t = tol ?? Math.max(size, 1) * 3e-3;
  // (A closed run comes back to its start: made to end exactly on it, so outlineCurves sees it closed.)
  return loops.flatMap((l) => {
    const back = l.length > 3 && Math.hypot(l[0][0] - l[l.length - 1][0], l[0][1] - l[l.length - 1][1]) < Math.max(size, 1) * 1e-6;
    return outlineCurves(back ? [...l.slice(0, -1), l[0]] : l, t, id);
  });
}
