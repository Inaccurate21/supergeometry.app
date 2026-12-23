// Sketch regions → exact OpenCascade geometry (worker only).

import {
  addHolesInFace,
  assembleWire,
  deserializeShape,
  Edge,
  getOC,
  makeCircle,
  makeEllipse,
  makeFace,
  type Face,
  type Wire,
} from "replicad";
import type { PlaneDef, SketchEntity, Vec2, Vec3 } from "../doc/types";
import { makeBSplineApproximation } from "./release";
import { toPlane, toWorld } from "../geom";
import { entityPolylines, entityPrims, evalPrim, isClosedPrim, SPLINE_PER_SPAN, splineHeightSamples, splineSpanAt, splineSpans, type Prim } from "../sketch/curves";
import { arrangement, resolveRegion, resolveRegions, type Arrangement, type Loop, type LoopRef, type Piece, type Region, type RegionRef } from "../sketch/regions";

/**
 * Faces for the referenced regions of a sketch: regions that share a stretch of outline are one face - their
 * outline together, the stretches between them gone - and each such face has its holes.
 *
 * It was a face a region, each made a solid, the solids joined. Where two of the sketch's curves pass a hair from
 * each other (a circle that all but touches a line) that join lost parts without a word: a ring and what lay under
 * it were not in the body. Joined here, flat, by which
 * stretches of curve two picked regions share, there is nothing for the kernel to join.
 */
/** What to do when a picked shape whose curves are all deleted is found as another one (steps of generation 4 on). */
let goneWhenDeleted: (() => void) | undefined;
export function picksGoneWhenDeleted(note: (() => void) | undefined): void {
  goneWhenDeleted = note;
}

/**
 * What to do when a picked shape is now cut into pieces by other curves and the step uses only some of them (steps of
 * generation 4 on). (A lid drawn exactly over a box's rim: the box made longer, the rim's outline crossed the lid's
 * rectangle, and the lid came out 5 mm narrower with no word.)
 */
let partlyUsed: (() => void) | undefined;
export function picksPartlyUsed(note: (() => void) | undefined): void {
  partlyUsed = note;
}

/** Whether the curves a pick was outlined by, on their own, still close round a shape outlined by them all. */
function stillMade(entities: SketchEntity[], ref: RegionRef): boolean {
  const own = resolveRegion(arrangement(entities.filter((e) => ref.k!.includes(e.id))), ref);
  return !!own && [...own.curves].sort().join(",") === [...ref.k!].sort().join(",");
}

/** Words for a curve among `ids` whose size has come out at 0 or below (a value worked out from variables), or null. */
function noSize(entities: SketchEntity[], ids: Iterable<string>): string | null {
  const want = new Set(ids);
  for (const e of entities) {
    if (!want.has(e.id)) continue;
    const bad: [string, string, number] | null =
      e.kind === "circle" ? ["circle", "radius", e.radius]
      : e.kind === "polygon" ? ["polygon", "size", e.radius]
      : e.kind === "rect" ? (!(e.w > 0) ? ["rectangle", "width", e.w] : ["rectangle", "height", e.h])
      : e.kind === "ellipse" ? (!(e.rx > 0) ? ["ellipse", "width", e.rx] : ["ellipse", "height", e.ry])
      : null;
    if (bad && !(bad[2] > 0)) return `${bad[0] === "ellipse" ? "An" : "A"} ${bad[0]}'s ${bad[1]} in its sketch has come out at ${Math.round(bad[2] * 1000) / 1000} mm: a size must be more than 0 - check that value, or the variables it is worked out from`;
  }
  return null;
}

export function regionFaces(entities: SketchEntity[], plane: PlaneDef, refs: RegionRef[]): Face[] {
  const arr = arrangement(entities);
  // (A shape now in pieces - a new outline across it - is all its pieces: see resolveRegions.)
  let changed = false;
  const regions = refs.flatMap((ref) => {
    // (A shape deleted and another used in its place is said as that, not as a shape cut into pieces as well.)
    let replaced = false;
    const r = resolveRegions(arr, ref, goneWhenDeleted && (() => ((replaced = true), goneWhenDeleted!())));
    // (A circle or ellipse whose size a variable took below 0, or a shape gone because its size came to 0 or below: said as
    // that, not as a shape gone, or as the engine given something of no size by the step that uses it.)
    const bad = r.length ? noSize(entities.filter((e) => e.kind === "circle" || e.kind === "ellipse"), r.flatMap((x) => [...x.curves])) : noSize(entities, ref.k ?? []);
    if (bad) throw new Error(bad);
    if (!r.length) throw new Error("A profile it used no longer exists in its sketch");
    // (Only where the picked curves on their own still make the shape picked: a corner rounded, bevelled or notched
    // into the outline afterwards changes its curves and makes it a little smaller, and is not a shape cut in pieces.)
    if (!replaced && r.length === 1 && ref.k?.length && [...r[0].curves].sort().join(",") !== [...ref.k].sort().join(",") && stillMade(entities, ref)) changed = true;
    return r;
  });
  // Outlined by other curves now, and less than it was: two picks now found as one piece, or the pieces taken
  // together smaller than the shapes picked.
  if (partlyUsed && changed) {
    const taken = [...new Set(regions)];
    const was = refs.reduce((t, ref) => t + ref.a, 0);
    if (taken.length < refs.length || taken.reduce((t, r) => t + r.area, 0) < was * (1 - 1e-3)) partlyUsed();
  }
  const rings = outlinesOf(arr, [...new Set(regions)]);
  const faceOf = (own: Arrangement, { outer, holes }: { outer: Loop; holes: Loop[] }): Face => {
    const face = makeFace(loopWire(own, outer, plane));
    // addHolesInFace orients hole wires correctly (makeFace's holes arg does not).
    return holes.length ? addHolesInFace(face, holes.map((h) => holeWire(own, h, plane))) : face;
  };
  return withTrueEdges(entities, arr, plane, (own) =>
    rings.map((ring) => {
      const face = faceOf(own, ring);
      if (own === arr || faceSound(face)) return face;
      // Made from a face's own edges, the shape crosses itself: a curve drawn closer to the edge than the copy is off
      // it (an outline offset 0.3 mm in, on a wide blob whose copy is 0.7 mm off) runs across the edge itself. The
      // cut made from it took nothing away, with no word. Made from the copy, as before.
      const keep = trueEdges;
      trueEdges = null;
      try {
        return faceOf(arr, ring);
      } finally {
        trueEdges = keep;
      }
    }),
  );
}

/** Whether the kernel finds a face sound (its outline and holes not crossing). */
function faceSound(face: Face): boolean {
  const oc = getOC();
  const check = new oc.BRepCheck_Analyzer(face.wrapped, true, false);
  try {
    return check.IsValid();
  } finally {
    check.delete();
  }
}

/**
 * The body's own edge each curve of a face's outline was copied from (in the kernel's text form, so nothing of the
 * kernel is kept), for sketches of version 5 on: see withTrueEdges.
 */
const fromEdges = new WeakMap<SketchEntity, string>();
export function edgeOfCopy(e: SketchEntity, edge: Edge): void {
  try {
    fromEdges.set(e, edge.serialize());
  } catch {
    // (the copy alone, as before)
  }
}

interface TrueEdge {
  edge: Edge;
  curve: { delete(): void; IsPeriodic(): boolean; Period(): number; D0(u: number, p: unknown): void; D2(u: number, p: unknown, v1: unknown, v2: unknown): void };
  first: number;
  last: number;
  closed: boolean;
}

/** While loops are made into wires: the outline curves' own edges, by the arrangement's curve, and the place along it of each split point moved onto it. */
let trueEdges: { prims: Map<number, TrueEdge>; at: Map<string, number> } | null = null;

/**
 * Builds with the outline curves of a face (a sketch on it, version 5 on) made from the body's own edges. A curved edge
 * is copied into the sketch as a spline through 25 of its points, and between them the copy is off the edge (0.7 mm on
 * a wide blob): a band along the rim pulled up as Join only just overlapped the wall it stood on, and the join was
 * refused or took a minute. The copy is still what is drawn, picked and made into shapes; the face is made from the
 * edge itself (the part of it between two points where a drawn curve cuts it, each moved onto the edge, the curves
 * ending there with it).
 */
function withTrueEdges<T>(entities: SketchEntity[], arr: Arrangement, plane: PlaneDef, fn: (arr: Arrangement) => T): T {
  if (approxOnly) return fn(arr);
  const byId = new Map<string, SketchEntity>();
  for (const e of entities) if (e.kind === "spline" && fromEdges.has(e)) byId.set(e.id, e);
  if (!byId.size) return fn(arr);
  const oc = getOC();
  const prims = new Map<number, TrueEdge>();
  const at = new Map<string, number>();
  const nodes = new Map<number, Vec2>();
  const p = new oc.gp_Pnt();
  const v1 = new oc.gp_Vec();
  const v2 = new oc.gp_Vec();
  try {
    const own = (i: number): TrueEdge | null => {
      if (prims.has(i)) return prims.get(i)!;
      const e = byId.get(arr.prims[i].src);
      if (arr.prims[i].t !== "spline" || !e) return null;
      let edge: Edge | null = null;
      try {
        edge = deserializeShape(fromEdges.get(e)!) as unknown as Edge;
        const c = oc.BRep_Tool.Curve(edge.wrapped, 0, 0);
        const curve = c.returnValue as unknown as TrueEdge["curve"];
        if (!curve) throw new Error("no curve");
        const q0 = edge.startPoint.toTuple();
        const q1 = edge.endPoint.toTuple();
        const made: TrueEdge = { edge, curve, first: c.First, last: c.Last, closed: Math.hypot(q0[0] - q1[0], q0[1] - q1[1], q0[2] - q1[2]) < 1e-7 };
        prims.set(i, made);
        return made;
      } catch {
        edge?.delete();
        return null;
      }
    };
    const xyz = (u: number, c: TrueEdge): Vec3 => {
      c.curve.D0(u, p);
      return [p.X(), p.Y(), p.Z()];
    };
    // The place on the edge nearest a point: the nearest of points along it, then Newton's steps from there.
    const nearest = (c: TrueEdge, q: Vec3): number => {
      const n = 128;
      let best = c.first;
      let d = Infinity;
      for (let k = 0; k <= n; k++) {
        const u = c.first + ((c.last - c.first) * k) / n;
        const r = xyz(u, c);
        const dd = Math.hypot(r[0] - q[0], r[1] - q[1], r[2] - q[2]);
        if (dd < d) (d = dd), (best = u);
      }
      const step = (c.last - c.first) / n;
      let lo = Math.max(c.first, best - step);
      let hi = Math.min(c.last, best + step);
      let u = best;
      for (let k = 0; k < 30; k++) {
        c.curve.D2(u, p, v1, v2);
        const r: Vec3 = [p.X() - q[0], p.Y() - q[1], p.Z() - q[2]];
        const f = r[0] * v1.X() + r[1] * v1.Y() + r[2] * v1.Z();
        const df = v1.X() ** 2 + v1.Y() ** 2 + v1.Z() ** 2 + r[0] * v2.X() + r[1] * v2.Y() + r[2] * v2.Z();
        if (f > 0) hi = u;
        else lo = u;
        let next = df > 0 ? u - f / df : (lo + hi) / 2;
        if (!(next > lo && next < hi)) next = (lo + hi) / 2;
        if (Math.abs(next - u) < 1e-15 * Math.max(1, Math.abs(u))) break;
        u = next;
      }
      return u;
    };
    // Where a line or a circle drawn across the edge crosses the edge itself: the place along the edge, found from
    // the copy's crossing. (Moved to the nearest point of the edge instead, the line's piece no longer ran along the
    // line: half a face cut off by a line and turned about that line was refused as crossing its axis.) Null for
    // other curves, or where it can't be found close by.
    const onOther = (c: TrueEdge, n: number, prim: number): number | null => {
      const other = arr.pieces.find((q) => q.prim !== prim && (q.n0 === n || q.n1 === n));
      const o = other ? arr.prims[other.prim] : null;
      if (!o || (o.t !== "line" && o.t !== "circle")) return null;
      const side = (u: number): number => {
        const q = toPlane(plane, xyz(u, c));
        if (o.t === "line") {
          const [dx, dy] = [o.b[0] - o.a[0], o.b[1] - o.a[1]];
          return (dx * (q[1] - o.a[1]) - dy * (q[0] - o.a[0])) / Math.hypot(dx, dy);
        }
        return Math.hypot(q[0] - o.c[0], q[1] - o.c[1]) - o.r;
      };
      const q0 = toWorld(plane, arr.nodes[n]);
      let u0 = nearest(c, q0);
      let u1 = Math.min(c.last, u0 + (c.last - c.first) * 1e-4);
      if (u1 === u0) u1 = u0 - (c.last - c.first) * 1e-4;
      let [f0, f1] = [side(u0), side(u1)];
      for (let k = 0; k < 60 && Math.abs(f1) > 1e-12 && f1 !== f0; k++) {
        const u2 = u1 - (f1 * (u1 - u0)) / (f1 - f0);
        if (!Number.isFinite(u2) || u2 < c.first || u2 > c.last) return null;
        [u0, f0, u1, f1] = [u1, f1, u2, side(u2)];
      }
      if (!(Math.abs(f1) <= 1e-9)) return null;
      // (Close to the copy's crossing: the copy is less than a millimetre off the edge.)
      const p = xyz(u1, c);
      return Math.hypot(p[0] - q0[0], p[1] - q0[1], p[2] - q0[2]) < 2 ? u1 : null;
    };
    for (const pc of arr.pieces) {
      const c = own(pc.prim);
      if (!c) continue;
      for (const [n, t] of [[pc.n0, pc.t0], [pc.n1, pc.t1]]) {
        // (The edge's own ends are where the copy's are.)
        if (Math.abs(t - Math.round(t)) < 1e-12) continue;
        const u = onOther(c, n, pc.prim) ?? nearest(c, toWorld(plane, arr.nodes[n]));
        at.set(`${n}:${pc.prim}`, u);
        nodes.set(n, toPlane(plane, xyz(u, c)));
      }
    }
    if (!prims.size) return fn(arr);
    const moved = (pc: Piece): Piece => {
      const a = nodes.get(pc.n0);
      const b = nodes.get(pc.n1);
      return a || b ? { ...pc, poly: [a ?? pc.poly[0], ...pc.poly.slice(1, -1), b ?? pc.poly[pc.poly.length - 1]] } : pc;
    };
    trueEdges = { prims, at };
    return fn({ ...arr, nodes: arr.nodes.map((q, i) => nodes.get(i) ?? q), pieces: arr.pieces.map(moved) });
  } finally {
    trueEdges = null;
    for (const c of prims.values()) {
      c.curve.delete();
      c.edge.delete();
    }
    p.delete();
    v1.delete();
    v2.delete();
  }
}

/** A run of pieces of one outline curve made from the body's own edge (see withTrueEdges), or null for the copy. */
function trueRun(arr: Arrangement, run: LoopRef[], c: TrueEdge): Edge[] | null {
  const fwd = run[0].reversed ? [...run].reverse() : run;
  const first = arr.pieces[fwd[0].piece];
  const last = arr.pieces[fwd[fwd.length - 1].piece];
  const along = fwd.reduce((s, r) => s + arr.pieces[r.piece].t1 - arr.pieces[r.piece].t0, 0);
  const whole = c.closed ? along > 1 - 1e-9 : first.t0 < 1e-12 && last.t1 > 1 - 1e-12;
  if (whole) return [c.edge];
  // Where along the edge: its own ends where the copy's are, else the split point as moved onto it.
  const place = (n: number, t: number, start: boolean, prim: number): number | undefined => {
    if (Math.abs(t - Math.round(t)) < 1e-12) return c.closed ? (start ? c.first : c.last) : Math.round(t) <= 0 ? c.first : c.last;
    return trueEdges?.at.get(`${n}:${prim}`);
  };
  const a = place(first.n0, first.t0, true, first.prim);
  const b = place(last.n1, last.t1, false, last.prim);
  if (a === undefined || b === undefined) return null;
  const tiny = 1e-12 * Math.max(1, Math.abs(c.first), Math.abs(c.last));
  if (b > a + tiny) return [edgeOn(c, a, b)];
  if (!c.closed) return null;
  // Over the closed edge's start.
  if (c.curve.IsPeriodic()) return [edgeOn(c, a, b + c.curve.Period())];
  return [...(c.last - a > tiny ? [edgeOn(c, a, c.last)] : []), ...(b - c.first > tiny ? [edgeOn(c, c.first, b)] : [])];
}

function edgeOn(c: TrueEdge, a: number, b: number): Edge {
  const oc = getOC();
  const mk = new oc.BRepBuilderAPI_MakeEdge(c.curve as never, a, b);
  try {
    return new Edge(mk.Edge());
  } finally {
    mk.delete();
  }
}

/**
 * The outlines of some regions taken together: every stretch of curve that only one of them has (one that two of
 * them have, each from its own side, is inside the whole), followed round into rings - those that go round the
 * regions' way are outlines, the others holes, each in the smallest outline that holds it.
 *
 * Where rings touch at a point (a circle touching a line), the way on is the sharpest turn to the right: each ring
 * stays simple, a hole that touches its outline is still a ring of its own. (A single region whose hole touched
 * its outline was one ring that met itself, and no wire could be made of it.)
 */
function outlinesOf(arr: Arrangement, regions: Region[]): { outer: Loop; holes: Loop[] }[] {
  const key = (r: LoopRef) => `${r.piece}:${r.reversed ? 1 : 0}`;
  const have = new Map<string, LoopRef>();
  for (const region of regions)
    for (const loop of [region.outer, ...region.holes])
      for (const ref of loop.pieces) {
        const other = `${ref.piece}:${ref.reversed ? 0 : 1}`;
        if (have.has(other)) have.delete(other);
        else have.set(key(ref), ref);
      }
  const from = (r: LoopRef) => (r.reversed ? arr.pieces[r.piece].n1 : arr.pieces[r.piece].n0);
  const to = (r: LoopRef) => (r.reversed ? arr.pieces[r.piece].n0 : arr.pieces[r.piece].n1);
  const polyOf = (r: LoopRef): Vec2[] => (r.reversed ? [...arr.pieces[r.piece].poly].reverse() : arr.pieces[r.piece].poly);
  const leaving = new Map<number, LoopRef[]>();
  for (const ref of have.values()) {
    const list = leaving.get(from(ref));
    if (list) list.push(ref);
    else leaving.set(from(ref), [ref]);
  }
  const used = new Set<string>();
  const rings: Loop[] = [];
  for (const first of have.values()) {
    if (used.has(key(first))) continue;
    const pieces: LoopRef[] = [];
    let cur = first;
    for (let guard = 0; guard <= have.size; guard++) {
      used.add(key(cur));
      pieces.push(cur);
      const here = polyOf(cur);
      const inDir: Vec2 = [here[here.length - 1][0] - here[here.length - 2][0], here[here.length - 1][1] - here[here.length - 2][1]];
      // The ways on from here (the ring's own first stretch among them: back to it, the ring is closed).
      const ways = (leaving.get(to(cur)) ?? []).filter((r) => r === first || !used.has(key(r)));
      if (!ways.length) throw new Error("A profile's outline does not close - redraw that part of the sketch");
      let next = ways[0];
      let best = Infinity;
      for (const w of ways) {
        const q = polyOf(w);
        const outDir: Vec2 = [q[1][0] - q[0][0], q[1][1] - q[0][1]];
        const turn = Math.atan2(inDir[0] * outDir[1] - inDir[1] * outDir[0], inDir[0] * outDir[0] + inDir[1] * outDir[1]);
        if (turn < best) (best = turn), (next = w);
      }
      if (next === first) break;
      cur = next;
    }
    // A ring that comes back to a point it passed (two shapes that touch at a corner, two circles that touch) is two
    // rings there, each its own outline: as one ring it crossed itself, and no face could be made of it.
    const runs: LoopRef[][] = [];
    const stack: LoopRef[] = [];
    for (const r of pieces) {
      stack.push(r);
      const k = stack.findIndex((q) => from(q) === to(r));
      if (k >= 0) runs.push(stack.splice(k));
    }
    if (stack.length) runs.push(stack);
    for (const run of runs) {
      const poly: Vec2[] = [];
      for (const r of run) poly.push(...polyOf(r).slice(0, -1));
      rings.push({ pieces: run, poly });
    }
  }
  const area = (poly: Vec2[]) => {
    let s = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) s += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
    return s / 2;
  };
  const inside = (poly: Vec2[], q: Vec2) => {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      if (yi > q[1] !== yj > q[1] && q[0] < ((xj - xi) * (q[1] - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  // Which way round an outline goes: the way the regions' own do.
  const sign = Math.sign(area(regions[0]?.outer.poly ?? [])) || 1;
  const sized = rings.map((ring) => ({ ring, area: area(ring.poly) * sign }));
  const outers = sized.filter((x) => x.area > 0).map((x) => ({ outer: x.ring, holes: [] as Loop[], area: x.area }));
  for (const h of sized.filter((x) => x.area < 0)) {
    // (A point of the hole a little along its first stretch: not the corner it may share with its outline.)
    const p0 = h.ring.poly[0];
    const p1 = h.ring.poly[1] ?? p0;
    const probe: Vec2 = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
    const home = outers.filter((o) => inside(o.outer.poly, probe)).sort((x, y) => x.area - y.area)[0];
    if (home) home.holes.push(h.ring);
  }
  return outers;
}

/** Outer wire of a region (for sweeps/lofts that need a wire). */
export function regionWire(entities: SketchEntity[], plane: PlaneDef, ref: RegionRef): Wire {
  const arr = arrangement(entities);
  const r = resolveRegion(arr, ref, goneWhenDeleted);
  if (!r) throw new Error("A profile it used no longer exists in its sketch");
  return withTrueEdges(entities, arr, plane, (own) => loopWire(own, r.outer, plane));
}

/** The outlines of a region's holes (for sweeps that make the outer wire's body and cut these out). */
export function regionHoleWires(entities: SketchEntity[], plane: PlaneDef, ref: RegionRef): Wire[] {
  const arr = arrangement(entities);
  const r = resolveRegion(arr, ref, goneWhenDeleted);
  if (!r) throw new Error("A profile it used no longer exists in its sketch");
  return withTrueEdges(entities, arr, plane, (own) => r.holes.map((h) => loopWire(own, h, plane)));
}

/** A wire along sketch entities (open or closed), used as a sweep path. */
export function entitiesWire(entities: SketchEntity[], ids: string[], plane: PlaneDef): Wire {
  const edges: Edge[] = [];
  for (const id of ids) {
    const e = entities.find((x) => x.id === id);
    if (!e) throw new Error("A curve of its path was deleted - open this step and pick its path again, or Undo");
    // A spline with points off the plane: through space, as it is drawn.
    const high = splineHeightSamples(e);
    if (high) {
      const flat = entityPolylines(e)[0] ?? [];
      const pts = flat.map((q, i): Vec3 => {
        const at = toWorld(plane, q);
        const h = high[Math.min(i, high.length - 1)];
        return [at[0] + plane.normal[0] * h, at[1] + plane.normal[1] * h, at[2] + plane.normal[2] * h];
      });
      let run = 0;
      for (let i = 1; i < pts.length; i++) run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
      if (pts.length >= 3 && run > 1e-9) {
        edges.push(makeBSplineApproximation(pts, { tolerance: Math.max(1e-6, run * 1e-6), degMax: 5, degMin: 3 }));
        continue;
      }
      // (A spline of two points: a straight line through space - it fell through to the flat curve, heights lost.)
      if (pts.length === 2 && run > 1e-9) {
        edges.push(lineEdge(pts[0], pts[1]));
        continue;
      }
    }
    // A curve whose points are all in one place has no length: a spline like that sent the kernel round for ever.
    {
      let run = 0;
      for (const pl of entityPolylines(e)) for (let i = 1; i < pl.length; i++) run += Math.hypot(pl[i][0] - pl[i - 1][0], pl[i][1] - pl[i - 1][1]);
      if (!(run > 1e-7)) throw new Error("A path curve has no length (its points are all in one place) - move one of its points");
    }
    for (const p of entityPrims(e)) {
      if (p.t === "line") edges.push(lineEdge(toWorld(plane, p.a), toWorld(plane, p.b)));
      else if (p.t === "circle" && isClosedPrim(p)) edges.push(makeCircle(p.r, toWorld(plane, p.c), plane.normal));
      else if (p.t === "circle") edges.push(arcEdge(w(plane, evalPrim(p, 0)), w(plane, evalPrim(p, 0.5)), w(plane, evalPrim(p, 1))));
      else edges.push(exactSpline(p, 0, 1, plane) ?? bspline(Array.from({ length: 65 }, (_, i) => evalPrim(p, i / 64)), plane));
    }
  }
  return pathOf(endToEnd(edges));
}

/** A path's curves as one wire - a gap in it said "Failed to build the wire, disconnected wire". */
export function pathOf(edges: Edge[]): Wire {
  try {
    return assembleWire(edges);
  } catch (e) {
    if (/disconnected/i.test(String((e as Error)?.message ?? e))) throw new Error(PATH_GAP);
    throw e;
  }
}

export const PATH_GAP = "The path's curves don't join end to end - tap a curve again to leave it out, or pick ones that meet";

/**
 * Path curves in the order they run, whatever order they were picked or drawn
 * in: a fillet's arc is added after the two lines it joins, and the wire was
 * built in list order - it stopped at the first gap, so a string swept over a
 * rounded saddle ended there (10 mm of a 650 mm path), with no error.
 */
export function endToEnd(edges: Edge[]): Edge[] {
  if (edges.length < 3) return edges;
  const ends = edges.map((e) => [e.startPoint.toTuple(), e.endPoint.toTuple()] as Vec3[]);
  const size = Math.max(1, ...ends.flat().map((q) => Math.hypot(q[0], q[1], q[2])));
  const tol = size * 1e-7;
  const same = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < tol;
  const touching = (q: Vec3, skip: number) => ends.some((pair, j) => j !== skip && pair.some((x) => same(x, q)));
  // Start at a loose end (an open path), else anywhere (a closed one).
  let first = ends.findIndex((pair, i) => pair.some((q) => !touching(q, i)));
  if (first < 0) first = 0;
  const order = [first];
  const used = new Set(order);
  let tip = touching(ends[first][1], first) ? ends[first][1] : ends[first][0];
  while (order.length < edges.length) {
    const next = ends.findIndex((pair, j) => !used.has(j) && pair.some((q) => same(q, tip)));
    if (next < 0) return edges; // not one chain: as it was
    order.push(next);
    used.add(next);
    tip = same(ends[next][0], tip) ? ends[next][1] : ends[next][0];
  }
  return order.map((i) => edges[i]);
}

function loopWire(arr: Arrangement, loop: Loop, plane: PlaneDef): Wire {
  // A loop that is a whole circle/ellipse on its own: use the exact closed curve.
  const prims = new Set(loop.pieces.map((r) => arr.pieces[r.piece].prim));
  if (prims.size === 1) {
    const p = arr.prims[[...prims][0]];
    if (p.t === "circle" && isClosedPrim(p)) return assembleWire([makeCircle(p.r, toWorld(plane, p.c), plane.normal)]);
    if (p.t === "ellipse" && isClosedPrim(p)) {
      const major = p.rx >= p.ry;
      const rot = p.rot + (major ? 0 : Math.PI / 2);
      const xDir = toWorld({ ...plane, origin: [0, 0, 0] }, [Math.cos(rot), Math.sin(rot)]);
      return assembleWire([makeEllipse(Math.max(p.rx, p.ry), Math.min(p.rx, p.ry), toWorld(plane, p.c), plane.normal, xDir)]);
    }
  }
  return assembleWire(
    roundRuns(arr, loop).flatMap((run) => {
      // (An outline curve of the face the sketch is on: the body's own edge, see withTrueEdges.)
      const own = trueEdges?.prims.get(arr.pieces[run[0].piece].prim);
      const edges = own ? trueRun(arr, run, own) : null;
      if (edges) return edges;
      return [
        run.length === 1
          ? pieceEdge(arr, arr.pieces[run[0].piece], plane)
          : arr.prims[arr.pieces[run[0].piece].prim].t === "line"
            ? lineEdge(w(plane, ends(arr, run[0])[0]), w(plane, ends(arr, run[run.length - 1])[1]))
            : circleOf(arr, run[0])
              ? arcThrough(arr, run, plane)
              : splineThrough(arr, run, plane),
      ];
    }),
  );
}

/** The circle a piece lies on (an arc or a circle of the sketch), if any. */
function circleOf(arr: Arrangement, r: LoopRef): { c: Vec2; r: number } | null {
  const p = arr.prims[arr.pieces[r.piece].prim];
  return p.t === "circle" ? { c: p.c, r: p.r } : null;
}

/** Where a piece of a loop starts and ends, the way the loop goes along it. */
function ends(arr: Arrangement, r: LoopRef): [Vec2, Vec2] {
  const poly = arr.pieces[r.piece].poly;
  return r.reversed ? [poly[poly.length - 1], poly[0]] : [poly[0], poly[poly.length - 1]];
}

/**
 * The loop's pieces in runs: pieces next to each other on the same circle
 * (one circle split by a line ending on it, or an arc drawn as two arcs) are
 * one run - one edge, so the side extruded from it is one round face. Each
 * piece its own edge left a line down the round side: later unions and
 * threads failed on it.
 */
function roundRuns(arr: Arrangement, loop: Loop): LoopRef[][] {
  const refs = loop.pieces;
  const n = refs.length;
  const size = Math.max(1, ...arr.prims.map((p) => (p.t === "circle" ? p.r : 0)));
  const same = (i: number, j: number) => {
    const a = circleOf(arr, refs[i]);
    const b = circleOf(arr, refs[j]);
    if (a && b) return Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1]) < size * 1e-9 && Math.abs(a.r - b.r) < size * 1e-9;
    const pi = arr.pieces[refs[i].piece];
    const pj = arr.pieces[refs[j].piece];
    // Straight on along one line (two shapes' sides end to end, the outline of both taken together): one edge, so
    // one flat side - not a line down the wall where one shape's side stopped and the next one's began.
    if (arr.prims[pi.prim].t === "line" && arr.prims[pj.prim].t === "line") {
      const [a0, a1] = ends(arr, refs[i]);
      const [b0, b1] = ends(arr, refs[j]);
      const u: Vec2 = [a1[0] - a0[0], a1[1] - a0[1]];
      const v: Vec2 = [b1[0] - b0[0], b1[1] - b0[1]];
      const lu = Math.hypot(u[0], u[1]);
      const lv = Math.hypot(v[0], v[1]);
      return lu > 0 && lv > 0 && Math.abs(u[0] * v[1] - u[1] * v[0]) < lu * lv * 1e-9 && u[0] * v[0] + u[1] * v[1] > 0;
    }
    // One spline, on from where the last piece of it stopped.
    if (pi.prim !== pj.prim || arr.prims[pi.prim].t !== "spline" || refs[i].reversed !== refs[j].reversed) return false;
    const gap = refs[i].reversed ? pi.t0 - pj.t1 : pj.t0 - pi.t1;
    return Math.abs(gap - Math.round(gap)) < 1e-9;
  };
  if (n < 2) return refs.map((r) => [r]);
  // Start where a run starts (not halfway round one).
  let s = 0;
  while (s < n && same((s + n - 1) % n, s)) s++;
  if (s === n) return [refs]; // the whole loop is one circle
  const runs: LoopRef[][] = [];
  for (let k = 0; k < n; k++) {
    const i = (s + k) % n;
    if (k > 0 && same((i + n - 1) % n, i)) runs[runs.length - 1].push(refs[i]);
    else runs.push([refs[i]]);
  }
  return runs;
}

/** One edge along a run of pieces of the same spline (its exact cubic spans). */
function splineThrough(arr: Arrangement, run: LoopRef[], plane: PlaneDef): Edge {
  const fwd = run[0].reversed ? [...run].reverse() : run;
  const first = arr.pieces[fwd[0].piece];
  const last = arr.pieces[fwd[fwd.length - 1].piece];
  const p = arr.prims[first.prim];
  let t1 = last.t1;
  while (t1 <= first.t0 + 1e-12) t1 += 1;
  const a = first.poly[0];
  const b = last.poly[last.poly.length - 1];
  const poly = fwd.flatMap((r, k) => (k ? arr.pieces[r.piece].poly.slice(1) : arr.pieces[r.piece].poly));
  return exactSpline(p, first.t0, t1, plane, a, b) ?? bspline(poly, plane);
}

/** One arc along a run of pieces on the same circle (a whole circle if it closes). */
function arcThrough(arr: Arrangement, run: LoopRef[], plane: PlaneDef): Edge {
  const pts: Vec2[] = [];
  for (const r of run) {
    const poly = arr.pieces[r.piece].poly;
    const seq = r.reversed ? [...poly].reverse() : poly;
    pts.push(...(pts.length ? seq.slice(1) : seq));
  }
  const a = pts[0];
  const b = pts[pts.length - 1];
  const c = circleOf(arr, run[0])!;
  if (Math.hypot(a[0] - b[0], a[1] - b[1]) < c.r * 1e-9) return makeCircle(c.r, toWorld(plane, c.c), plane.normal);
  // Through the ends (shared with the neighbours) and the point halfway along.
  const lens = [0];
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const half = lens[lens.length - 1] / 2;
  const i = Math.max(1, lens.findIndex((l) => l >= half));
  const t = (half - lens[i - 1]) / Math.max(1e-300, lens[i] - lens[i - 1]);
  const q: Vec2 = [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
  // Onto the circle (the polyline's chord sags inside it).
  const d = Math.hypot(q[0] - c.c[0], q[1] - c.c[1]) || 1;
  const m: Vec2 = [c.c[0] + ((q[0] - c.c[0]) * c.r) / d, c.c[1] + ((q[1] - c.c[1]) * c.r) / d];
  return arcEdge(w(plane, a), w(plane, m), w(plane, b));
}

function pieceEdge(arr: Arrangement, pc: Piece, plane: PlaneDef): Edge {
  const p = arr.prims[pc.prim];
  const a = pc.poly[0];
  const b = pc.poly[pc.poly.length - 1];
  switch (p.t) {
    case "line":
      return lineEdge(w(plane, a), w(plane, b));
    case "circle":
      // Through the (shared) end nodes, so neighbouring pieces meet exactly.
      return arcEdge(w(plane, a), w(plane, evalPrim(p, (pc.t0 + pc.t1) / 2)), w(plane, b));
    default:
      return exactSpline(p, pc.t0, pc.t1, plane, a, b) ?? bspline(pc.poly, plane);
  }
}

/**
 * The spline exactly as drawn, from parameter t0 to t1: each span of the
 * sketch spline is a cubic, so it becomes one Bezier piece of a C1 B-spline -
 * no fitting, so no ripples (in revolves and lofts especially).
 * `a`/`b` pin the ends onto the arrangement's nodes so neighbours meet.
 */
function exactSpline(p: Prim, t0: number, t1: number, plane: PlaneDef, a?: Vec2, b?: Vec2): Edge | null {
  if (p.t !== "spline" || !p.ctrl || approxOnly) return null;
  // (A quintic is not cubic piece by piece: made from its samples, as a fitted curve.)
  if (p.ctrl.degree === 5 || p.ctrl.handles) return null;
  const spans = splineSpans(p.ctrl);
  const n = p.pts.length - 1;
  if (n !== spans * SPLINE_PER_SPAN) return null;
  // Closed pieces can run past the seam (t1 > 1).
  const f0 = t0 * spans;
  const f1 = t1 * spans;
  if (f1 - f0 < 1e-9) return null;
  // Span s (wrapping round a closed spline) at local parameter u.
  const spanAt = (s: number, u: number): Vec2 => splineSpanAt(p.ctrl!, ((s % spans) + spans) % spans, u);
  // Break at the span joints inside [f0, f1].
  const cuts = [f0];
  for (let k = Math.floor(f0) + 1; k < f1 - 1e-9; k++) if (k > f0 + 1e-9) cuts.push(k);
  cuts.push(f1);
  const poles: Vec2[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const [u0, u1] = [cuts[i], cuts[i + 1]];
    // A cubic through four of its own points is that cubic: solve for its Bezier.
    // (Sampled inside the span, so a joint isn't read from the next span's formula.)
    const s = Math.min(Math.floor(u0 + 1e-9), Math.ceil(u1 - 1e-9) - 1);
    const q = [0, 1 / 3, 2 / 3, 1].map((x) => spanAt(s, u0 + (u1 - u0) * x - s));
    const P0 = q[0];
    const P3 = q[3];
    const A: Vec2 = [27 * q[1][0] - 8 * P0[0] - P3[0], 27 * q[1][1] - 8 * P0[1] - P3[1]];
    const B: Vec2 = [27 * q[2][0] - P0[0] - 8 * P3[0], 27 * q[2][1] - P0[1] - 8 * P3[1]];
    const P1: Vec2 = [(2 * A[0] - B[0]) / 18, (2 * A[1] - B[1]) / 18];
    const P2: Vec2 = [(2 * B[0] - A[0]) / 18, (2 * B[1] - A[1]) / 18];
    if (i === 0) poles.push(P0);
    poles.push(P1, P2, P3);
  }
  if (a) poles[0] = a;
  if (b) poles[poles.length - 1] = b;
  const oc = getOC();
  const m = cuts.length - 1;
  const arr = new oc.NCollection_Array1_gp_Pnt(1, poles.length);
  const knots = new oc.NCollection_Array1_double(1, m + 1);
  const mults = new oc.NCollection_Array1_int(1, m + 1);
  try {
    poles.forEach((q, i) => {
      const w3 = w(plane, q);
      const pt = new oc.gp_Pnt(w3[0], w3[1], w3[2]);
      arr.SetValue(i + 1, pt);
      pt.delete();
    });
    // Knots spaced like the spline's own parameter (centripetal for fit
    // points): then the pieces join smoothly in parameter too, and the
    // repeated joins can be thinned to C1 - revolves need a smooth profile.
    const ctrl = p.ctrl;
    const n = ctrl.points.length;
    const at = (i: number) => ctrl.points[ctrl.closed ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i))];
    const spanLen = (sIdx: number) => {
      if (ctrl.mode !== "fit") return 1;
      const s0 = ((sIdx % spans) + spans) % spans;
      const a0 = at(s0);
      const a1 = at(s0 + 1);
      return Math.max(1e-9, Math.sqrt(Math.hypot(a1[0] - a0[0], a1[1] - a0[1])));
    };
    let t = 0;
    for (let i = 0; i <= m; i++) {
      if (i > 0) {
        const [u0, u1] = [cuts[i - 1], cuts[i]];
        t += (u1 - u0) * spanLen(Math.floor(u0 + 1e-9));
      }
      knots.SetValue(i + 1, t);
      mults.SetValue(i + 1, i === 0 || i === m ? 4 : 3);
    }
    const curve = new oc.Geom_BSplineCurve(arr, knots, mults, 3, false);
    const tol = 1e-6 * Math.max(1, ...poles.map((q) => Math.hypot(q[0], q[1])));
    for (let i = 2; i <= m; i++) curve.RemoveKnot(i, 2, tol);
    // A whole closed spline: one periodic curve, smooth where it starts too.
    // Left as an open curve whose ends meet, its start was a seam - a fillet
    // round the bottom of a guitar body pulled up from it failed there.
    if (ctrl.closed && Math.abs(f1 - f0 - spans) < 1e-9 && Math.hypot(poles[0][0] - poles[poles.length - 1][0], poles[0][1] - poles[poles.length - 1][1]) < tol) {
      try {
        curve.SetPeriodic();
        curve.RemoveKnot(curve.FirstUKnotIndex(), 2, tol);
        const k0 = curve.FirstUKnotIndex();
        curve.SetOrigin((curve.Knot(k0) + curve.Knot(k0 + 1)) / 2, 1e-9);
        // Then an open curve again, its ends meeting there, for the outline of a hole: kept periodic, the kernel's cut
        // through a letter's holes broke the engine down now and then (an 8 in Oswald at 1 mm beside a G). From
        // version 4. (Only holes: an outline made an open curve could not be tapered, drafted or swept as before.)
        if (!periodicSeams && inHole) curve.SetNotPeriodic();
      } catch {
        // (stays as it was)
      }
    }
    const mk = new oc.BRepBuilderAPI_MakeEdge(curve);
    try {
      return new Edge(mk.Edge());
    } finally {
      mk.delete();
      curve.delete();
    }
  } catch {
    return null;
  } finally {
    arr.delete();
    knots.delete();
    mults.delete();
  }
}

/** Whole closed splines kept periodic, as steps made before version 4 had them (see exactSpline). */
let periodicSeams = false;
export function closedSplinesAsBefore(on: boolean): void {
  periodicSeams = on;
}
/** While the outline of a shape's hole is made (see regionFaces). */
let inHole = false;
function holeWire(arr: Arrangement, loop: Loop, plane: PlaneDef): Wire {
  inHole = true;
  try {
    return loopWire(arr, loop, plane);
  } finally {
    inHole = false;
  }
}

/** Splines as close fits instead of their exact curves (a fallback when an exact one won't build). */
let approxOnly = false;

export function withFittedSplines<T>(fn: () => T): T {
  approxOnly = true;
  try {
    return fn();
  } finally {
    approxOnly = false;
  }
}

function bspline(pts: Vec2[], plane: PlaneDef): Edge {
  // Thin out dense samples; the approximation is smooth anyway.
  const step = Math.max(1, Math.floor(pts.length / 48));
  const kept = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
  if (kept.length < 3) return lineEdge(w(plane, kept[0]), w(plane, kept[kept.length - 1]));
  return makeBSplineApproximation(kept.map((q) => w(plane, q)), { tolerance: 1e-4, degMax: 5, degMin: 2 });
}

const w = (plane: PlaneDef, q: Vec2) => toWorld(plane, q);

/**
 * A straight edge from a to b. (replicad's own kept the kernel's edge maker and both points for as long as the
 * engine ran: a sketch of a gear's teeth left hundreds of them behind at every rebuild. Here they go once the
 * edge is made; the edge is the same.)
 */
function lineEdge(a: Vec3, b: Vec3): Edge {
  const oc = getOC();
  const p = new oc.gp_Pnt(a[0], a[1], a[2]);
  const q = new oc.gp_Pnt(b[0], b[1], b[2]);
  const mk = new oc.BRepBuilderAPI_MakeEdge(p, q);
  try {
    return new Edge(mk.Edge());
  } finally {
    mk.delete();
    p.delete();
    q.delete();
  }
}

/** An arc from a through m to b, what it was made with deleted once it is made (as for lineEdge). */
function arcEdge(a: Vec3, m: Vec3, b: Vec3): Edge {
  const oc = getOC();
  const p = new oc.gp_Pnt(a[0], a[1], a[2]);
  const q = new oc.gp_Pnt(m[0], m[1], m[2]);
  const r = new oc.gp_Pnt(b[0], b[1], b[2]);
  const arc = new oc.GC_MakeArcOfCircle(p, q, r);
  let curve: { delete(): void } | null = null;
  let mk: { delete(): void } | null = null;
  try {
    const c = arc.Value();
    curve = c;
    const made = new oc.BRepBuilderAPI_MakeEdge(c);
    mk = made;
    return new Edge(made.Edge());
  } finally {
    mk?.delete();
    curve?.delete();
    arc.delete();
    p.delete();
    q.delete();
    r.delete();
  }
}
