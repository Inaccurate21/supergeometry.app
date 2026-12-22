// More ways to make a construction plane. Each one does what its name says:
//   Through 3 Points               – three corners / points of the model.
//   On Curve at Point              – across a curve (normal = the curve's direction there).
//   Perpendicular to Edge at Point – same, on a body edge, at the point you pick on it.
//   Through Edge at Angle          – contains a straight edge, turned about it from a face.
//   Parallel to Face at Point      – a face's direction, moved to a point.
//   Tangent to Face at Point       – touching a round face (a cylinder, a ball) where it is tapped.
// The plane is worked out from the picks and kept (it can be redone from History).

import { Vector3 } from "three";
import type { FaceRef, PlaneDef, PlaneFeature, PlaneKind, Vec3 } from "../doc/types";
import { add, cross, dot, len, norm, scale, sub, toWorld, xDirFor } from "../geom";
import { entityWorldPolylines } from "../sketch/curves";
import type { PanelItem } from "../ui/ui";
import type { PickHit } from "../view/viewport";
import { FeatureOp, type Slot } from "./featureOp";
import { surfaceAt } from "../view/surfaceNormal";
import { circleAxis, planeSlot, pointSlot } from "./slots";
import { averagePoint, betweenLines, circleCentre, linePlane, planeLinePoint, planePointNormal, planeThroughLines, pointAlong, threePlanes } from "./constructMath";
import type { ConstructPointFeature } from "../doc/types";
import type { AppContext, Sel } from "./tool";

/** A curve picked at a point: the point on it and its direction there. */
interface CurvePick {
  at: Vec3;
  tangent: Vec3;
  /** Straight (a line / straight edge): its two ends. */
  line?: [Vec3, Vec3];
  /** How long the curve is (a plane across it is drawn that big). */
  length: number;
  sel: Sel;
}

const lengthOf = (pts: Vec3[]): number => pts.reduce((s, p, i) => (i ? s + len(sub(p, pts[i - 1])) : 0), 0);

function nearestOnPolyline(pts: Vec3[], q: Vec3): { at: Vec3; tangent: Vec3 } | null {
  let best: { at: Vec3; tangent: Vec3; d: number } | null = null;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const ab = sub(b, a);
    const L2 = dot(ab, ab);
    if (L2 < 1e-18) continue;
    const t = Math.max(0, Math.min(1, dot(sub(q, a), ab) / L2));
    const p = add(a, scale(ab, t));
    const d = len(sub(q, p));
    if (!best || d < best.d) best = { at: p, tangent: norm(ab), d };
  }
  return best && { at: best.at, tangent: best.tangent };
}

/**
 * The point tapped on a round curve put on the circle itself, with the circle's own direction there. (The
 * drawn lines are short straight pieces: a plane square to a cylinder's rim leaned up to 3 degrees off and stood a
 * little inside the rim.)
 */
function onCircle(c: Vec3, axis: Vec3, r: number, near: { at: Vec3; tangent: Vec3 }, q: Vec3): { at: Vec3; tangent: Vec3 } {
  const n = norm(axis);
  const off = sub(q, c);
  const flat = sub(off, scale(n, dot(off, n)));
  if (!(len(flat) > 1e-12) || !(r > 0)) return near;
  const out = norm(flat);
  const t = norm(cross(n, out));
  return { at: add(c, scale(out, r)), tangent: dot(t, near.tangent) < 0 ? scale(t, -1) : t };
}

/** A body edge or a sketch curve under a tap, as a curve picked at that point. */
function curvePick(app: AppContext, hit: PickHit): CurvePick | null {
  if (hit.kind === "face") {
    // A tap just beside an edge lands on the face: take the edge it was meant for.
    const b = app.view.body(hit.body);
    if (!b) return null;
    let best: { edge: number; at: Vec3; d: number } | null = null;
    for (const g of b.edgeGroups) {
      const pts: Vec3[] = [];
      for (let i = g.start; i < g.start + g.count; i++) pts.push([b.edgePositions[i * 3], b.edgePositions[i * 3 + 1], b.edgePositions[i * 3 + 2]]);
      const near = nearestOnPolyline(pts, hit.point);
      if (!near) continue;
      const d = len(sub(near.at, hit.point));
      if (!best || d < best.d) best = { edge: g.edge, at: near.at, d };
    }
    if (!best) return null;
    const a = app.view.toScreen(new Vector3(...best.at));
    const q = app.view.toScreen(new Vector3(...hit.point));
    if (!a || !q || Math.hypot(a[0] - q[0], a[1] - q[1]) > 28) return null;
    return curvePick(app, { kind: "edge", body: hit.body, edge: best.edge, point: hit.point });
  }
  if (hit.kind === "edge") {
    const b = app.view.body(hit.body);
    const g = b?.edgeGroups.find((x) => x.edge === hit.edge);
    const info = b?.edges[hit.edge];
    if (!b || !g || !info) return null;
    const pts: Vec3[] = [];
    for (let i = g.start; i < g.start + g.count; i++) pts.push([b.edgePositions[i * 3], b.edgePositions[i * 3 + 1], b.edgePositions[i * 3 + 2]]);
    let near = nearestOnPolyline(pts, hit.point);
    if (!near) return null;
    if (info.type === "CIRCLE") {
      const ax = circleAxis(info.start, info.mid, info.end, info.dir);
      if (ax) near = onCircle(ax.origin, ax.dir, len(sub(info.start, ax.origin)), near, hit.point);
    }
    // Straight when the middle lies on the line between the ends.
    const straight = len(sub(info.start, info.end)) > 1e-9 && Math.abs(len(sub(info.start, info.end)) - info.length) < info.length * 1e-4;
    return { ...near, line: straight ? [info.start, info.end] : undefined, length: info.length, sel: { kind: "edge", body: hit.body, edge: hit.edge } };
  }
  if (hit.kind === "curve") {
    const plane = app.sketchPlane(hit.sketch);
    const e = app.sketchCurves(hit.sketch).find((x) => x.id === hit.entity);
    if (!plane || !e) return null;
    // (Where the curve is in space: a spline with points off its plane is picked up there, and the plane put on it
    // is square to it there - it was put on the curve's shadow, off the curve and askew to it.)
    for (const pts of entityWorldPolylines(e, plane)) {
      let near = nearestOnPolyline(pts, hit.point);
      if (near && e.kind === "circle") near = onCircle(toWorld(plane, e.center), plane.normal, e.radius, near, hit.point);
      else if (near && e.kind === "arc") {
        const ax = circleAxis(toWorld(plane, e.a), toWorld(plane, e.m), toWorld(plane, e.b), plane.normal);
        if (ax) near = onCircle(ax.origin, ax.dir, len(sub(toWorld(plane, e.a), ax.origin)), near, near.at);
      }
      if (near) return { ...near, line: e.kind === "line" ? [pts[0], pts[pts.length - 1]] : undefined, length: lengthOf(pts), sel: { kind: "curve", sketch: hit.sketch, entity: hit.entity } };
    }
  }
  return null;
}

function curveSlot(app: AppContext, label: string, get: () => CurvePick | null, set: (c: CurvePick) => void, straightOnly = false): Slot {
  return {
    label,
    describe: () => (get() ? (get()!.line ? "Straight edge" : "Curve") : straightOnly ? "Tap a straight edge or line" : "Tap an edge or curve where the plane goes"),
    filled: () => !!get(),
    pick: { profiles: false, curves: true, planes: false, edges: true, vertices: false },
    rejectHint: straightOnly ? "Tap a straight edge or sketch line" : "Tap an edge or a sketch curve",
    shows: () => (get() ? [get()!.sel] : []),
    accept(hit) {
      let c = curvePick(app, hit);
      // A sketch's curve that won't do (a rectangle's, or a curve where a straight one is wanted) drawn over an edge:
      // the edge there. (A box's own sketch, at its bottom, took the taps on its top edges.)
      if ((!c || (straightOnly && !c.line)) && hit.kind === "curve") {
        const s = app.view.toScreen(new Vector3(...hit.point));
        const under = s && app.view.pick(s[0], s[1], { edgeTolPx: 10, profiles: false, curves: false, planes: false, edges: true, vertices: false });
        if (under) c = curvePick(app, under);
      }
      if (!c || (straightOnly && !c.line)) return false;
      set(c);
      return true;
    },
  };
}

const placeholder = (): PlaneDef => ({ origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] });

abstract class PlaneFromPicks extends FeatureOp<PlaneFeature> {
  readonly id = "plane";
  constructor(app: AppContext, label: string, kind: PlaneKind) {
    super(app, { ...app.store.newIdentity("plane", label), type: "plane", kind, plane: placeholder(), offset: 0 });
  }
  /** The plane the picks make (null: not yet / they don't make one). */
  protected abstract make(): PlaneDef | null;
  /** Where its square is drawn and how big, from the picks (see PlaneFeature.shown). */
  protected square(): PlaneFeature["shown"] {
    return undefined;
  }
  protected sync(): void {
    const p = this.make();
    if (p) {
      this.feature.plane = p;
      this.feature.shown = this.square();
    }
  }
  protected ready(): boolean {
    return super.ready() && !!this.make();
  }
  protected items(): PanelItem[] {
    return [];
  }
}

export class ThreePointPlaneOp extends PlaneFromPicks {
  private pts: (Vec3 | null)[] = [null, null, null];
  constructor(app: AppContext) {
    super(app, "Plane 3 Points", "3pt");
    this.undoKeeps = ["pts"];
    this.slots = ["First point", "Second point", "Third point"].map((l, i) => pointSlot(app, l, () => this.pts[i], (p) => ((this.pts[i] = p), this.sync())));
  }
  protected make(): PlaneDef | null {
    const [a, b, c] = this.pts;
    if (!a || !b || !c) return null;
    const n = cross(sub(b, a), sub(c, a));
    // (Held to how far apart the points are: three points a hundred-thousandth of a mm apart, not in a line, were
    // refused as on one line.)
    // (And past what rounding leaves of points far from the middle: three points in a line 0.0001 mm apart, 100 mm out,
    // came out a plane turned any way.)
    const far = Math.max(...[a, b, c].flatMap((p) => p.map(Math.abs)));
    if (len(n) <= 1e-9 * len(sub(b, a)) * len(sub(c, a)) + 1e-14 * far * (len(sub(b, a)) + len(sub(c, a)))) return null;
    return { origin: a, normal: norm(n), xDir: norm(sub(b, a)) };
  }
  /** Round the three points: over their middle, half as big again as they are apart. */
  protected square(): PlaneFeature["shown"] {
    const [a, b, c] = this.pts;
    if (!a || !b || !c) return undefined;
    return { at: scale(add(add(a, b), c), 1 / 3), size: 1.5 * Math.max(len(sub(a, b)), len(sub(b, c)), len(sub(c, a))) };
  }
  protected hint(): string {
    return this.pts.every(Boolean) && !this.make() ? "⚠ The three points are on one line - pick another" : "Tap three points (corners, points on edges or in sketches): the plane goes through all three.";
  }
}

/** On Curve at Point / Perpendicular to Edge at Point: across the curve where it's picked. */
export class CurvePointPlaneOp extends PlaneFromPicks {
  private c: CurvePick | null = null;
  constructor(app: AppContext, private edgesOnly: boolean) {
    super(app, edgesOnly ? "Plane Perp. to Edge" : "Plane on Curve", edgesOnly ? "perp" : "curve");
    this.undoKeeps = ["c"];
    this.slots = [curveSlot(app, edgesOnly ? "Edge (tap where the plane goes)" : "Curve (tap where the plane goes)", () => this.c, (c) => ((this.c = c), this.sync()))];
    this.finishWhenPicked = true;
  }
  protected make(): PlaneDef | null {
    return this.c && { origin: this.c.at, normal: this.c.tangent, xDir: xDirFor(this.c.tangent) };
  }
  /** On the curve where it was tapped, as big as the curve is long. */
  protected square(): PlaneFeature["shown"] {
    return this.c ? { at: this.c.at, ...(this.c.length > 0 ? { size: this.c.length } : {}) } : undefined;
  }
  protected hint(): string {
    return this.edgesOnly ? "Tap an edge where the plane should cross it, square to it." : "Tap a line or edge where the plane should cross it, square to it.";
  }
}

/** Through a straight edge, turned about it from a face or plane by an angle. */
export class EdgeAnglePlaneOp extends PlaneFromPicks {
  private c: CurvePick | null = null;
  private ref: PlaneDef | null = null;
  private angle = 45;
  /** `edge`: the straight edge picked before (Plane – Through Edge on an edge). */
  constructor(app: AppContext, edge?: { body: string; edge: number; point: Vec3 }) {
    super(app, "Plane at Angle", "angle");
    this.undoKeeps = ["c", "ref", "angle"];
    this.slots = [
      curveSlot(app, "Edge (the plane turns about it)", () => this.c, (c) => ((this.c = c), this.sync()), true),
      planeSlot(app, "From face or plane (0°)", () => this.ref, (p) => ((this.ref = p), this.sync())),
    ];
    if (edge) {
      const c = curvePick(app, { kind: "edge", ...edge });
      if (c?.line) (this.c = c), this.sync();
    }
  }
  protected make(): PlaneDef | null {
    if (!this.c?.line) return null;
    const [a, b] = this.c.line;
    const d = norm(sub(b, a));
    // 0°: the reference's direction (a face the edge lies on); without one, upright-ish.
    let n0 = this.ref ? this.ref.normal : xDirFor(d);
    n0 = sub(n0, scale(d, dot(n0, d)));
    if (len(n0) < 1e-9) return null; // edge across the reference: no turning about it
    n0 = norm(n0);
    const t = (this.angle * Math.PI) / 180;
    const n = norm(add(scale(n0, Math.cos(t)), scale(cross(d, n0), Math.sin(t))));
    // Centred on the edge (that's where it's drawn).
    return { origin: scale(add(a, b), 0.5), normal: n, xDir: d };
  }
  /** On the edge it turns about, half as big again as the edge is long. */
  protected square(): PlaneFeature["shown"] {
    if (!this.c?.line) return undefined;
    const [a, b] = this.c.line;
    return { at: scale(add(a, b), 0.5), size: 1.5 * len(sub(b, a)) };
  }
  protected items(): PanelItem[] {
    return [{ type: "number", label: "Angle", value: this.angle, kind: "angle", onInput: (v) => ((this.angle = v), this.sync(), this.update()) }];
  }
  protected hint(): string {
    // (An edge standing square to the face: no way to turn about it from that face, and nothing said why.)
    if (this.c?.line && this.ref && !this.make()) return "⚠ The edge stands square to that face, so there is no angle to turn from it - pick another face or plane";
    return "Tap a straight edge, then the face to measure the angle from, then type the angle.";
  }
}

/** A face's (or plane's) direction, moved to a point. */
export class FacePointPlaneOp extends PlaneFromPicks {
  private ref: PlaneDef | null = null;
  private face: FaceRef | undefined;
  private at: Vec3 | null = null;
  constructor(app: AppContext) {
    super(app, "Plane Parallel", "parallel");
    this.undoKeeps = ["ref", "face", "at"];
    this.slots = [planeSlot(app, "Parallel to", () => this.ref, (p, f) => ((this.ref = p), (this.face = f), this.sync())), pointSlot(app, "Through point", () => this.at, (p) => ((this.at = p), this.sync()))];
    this.finishWhenPicked = true;
  }
  protected make(): PlaneDef | null {
    return this.ref && this.at ? { ...this.ref, origin: this.at } : null;
  }
  /** At the point it goes through, by the size of the face it copies. */
  protected square(): PlaneFeature["shown"] {
    this.feature.near = this.face ? [this.face] : undefined;
    return this.at ? { at: this.at } : undefined;
  }
  protected hint(): string {
    return "Tap a face or plane to copy its direction, then the point the new plane goes through.";
  }
}

/** Touching a round face (a shaft, a ball, a cone) where it is tapped: square to the surface there. */
export class TangentPlaneOp extends PlaneFromPicks {
  private hit: { body: string; face: number; point: Vec3 } | null = null;
  constructor(app: AppContext) {
    super(app, "Plane Tangent", "tangent");
    this.undoKeeps = ["hit"];
    this.slots = [
      {
        label: "Face (tap where the plane touches it)",
        describe: () => (this.hit ? "Face" : "Tap a round face"),
        filled: () => !!this.hit,
        pick: { profiles: false, curves: false, planes: false, edges: false, vertices: false },
        rejectHint: "Tap a face of a body",
        shows: () => (this.hit ? [{ kind: "face", body: this.hit.body, face: this.hit.face }] : []),
        accept: (hit: PickHit) => {
          if (hit.kind !== "face") return false;
          this.hit = { body: hit.body, face: hit.face, point: hit.point };
          this.sync();
          return true;
        },
      },
    ];
    this.finishWhenPicked = true;
  }
  protected make(): PlaneDef | null {
    const h = this.hit;
    const mesh = h && this.app.view.body(h.body);
    const s = mesh && surfaceAt(mesh, h.face, h.point);
    return s ? { origin: s.at, normal: s.normal, xDir: xDirFor(s.normal) } : null;
  }
  protected square(): PlaneFeature["shown"] {
    const p = this.make();
    const info = this.hit && this.app.view.body(this.hit.body)?.faces[this.hit.face];
    const size = info?.round ? info.round.r * 3 : info?.bend ? info.bend.r * 3 : undefined;
    return p ? { at: p.origin, ...(size ? { size } : {}) } : undefined;
  }
  protected hint(): string {
    return "Tap a round face (a shaft, a hole, a ball) where the plane should touch it.";
  }
}

/** Through two straight edges or lines (parallel, or crossing): the plane that holds both. */
export class TwoLinePlaneOp extends PlaneFromPicks {
  private a: CurvePick | null = null;
  private b: CurvePick | null = null;
  constructor(app: AppContext) {
    super(app, "Plane Through 2 Lines", "2lines");
    this.undoKeeps = ["a", "b"];
    this.slots = [
      curveSlot(app, "First line", () => this.a, (c) => ((this.a = c), this.sync()), true),
      curveSlot(app, "Second line", () => this.b, (c) => ((this.b = c), this.sync()), true),
    ];
    this.finishWhenPicked = true;
  }
  protected make(): PlaneDef | null {
    return this.a?.line && this.b?.line ? planeThroughLines(...this.a.line, ...this.b.line) : null;
  }
  protected square(): PlaneFeature["shown"] {
    if (!this.a?.line || !this.b?.line) return undefined;
    const pts = [...this.a.line, ...this.b.line];
    const c = averagePoint(pts)!;
    return { at: c, size: 1.5 * Math.max(...pts.map((p) => 2 * len(sub(p, c)))) };
  }
  protected hint(): string {
    if (this.a && this.b && !this.make()) return "⚠ No plane holds both lines (they pass each other, or are the same line) - pick another";
    return "Tap two straight edges or lines that are parallel or cross: the plane holds both.";
  }
}

/** Through a straight edge (an axis) and a point off it. */
export class LinePointPlaneOp extends PlaneFromPicks {
  private a: CurvePick | null = null;
  private at: Vec3 | null = null;
  constructor(app: AppContext) {
    super(app, "Plane Through Line and Point", "linePoint");
    this.undoKeeps = ["a", "at"];
    this.slots = [curveSlot(app, "Line (axis)", () => this.a, (c) => ((this.a = c), this.sync()), true), pointSlot(app, "Point", () => this.at, (p) => ((this.at = p), this.sync()))];
    this.finishWhenPicked = true;
  }
  protected make(): PlaneDef | null {
    return this.a?.line && this.at ? planeLinePoint(...this.a.line, this.at) : null;
  }
  protected square(): PlaneFeature["shown"] {
    if (!this.a?.line || !this.at) return undefined;
    const pts = [...this.a.line, this.at];
    const c = averagePoint(pts)!;
    return { at: c, size: 1.5 * Math.max(...pts.map((p) => 2 * len(sub(p, c)))) };
  }
  protected hint(): string {
    if (this.a && this.at && !this.make()) return "⚠ The point is on the line - pick a point off it";
    return "Tap a straight edge or line (the axis), then a point off it: the plane holds both.";
  }
}

/** Through a point, square to a straight edge or line. */
export class PointNormalPlaneOp extends PlaneFromPicks {
  private at: Vec3 | null = null;
  private a: CurvePick | null = null;
  constructor(app: AppContext) {
    super(app, "Plane Through Point Square to Line", "pointNormal");
    this.undoKeeps = ["a", "at"];
    this.slots = [pointSlot(app, "Point", () => this.at, (p) => ((this.at = p), this.sync())), curveSlot(app, "Square to (line)", () => this.a, (c) => ((this.a = c), this.sync()), true)];
    this.finishWhenPicked = true;
  }
  protected make(): PlaneDef | null {
    return this.a?.line && this.at ? planePointNormal(this.at, sub(this.a.line[1], this.a.line[0])) : null;
  }
  protected square(): PlaneFeature["shown"] {
    return this.at && this.a ? { at: this.at, size: Math.max(this.a.length, 10) } : undefined;
  }
  protected hint(): string {
    return "Tap the point the plane goes through, then a straight edge or line it stands square to.";
  }
}

// ------------------------------------------------------------ construction points from picks

/** A body edge's or a sketch curve's points in space, by the curve picked. */
function curvePoints(app: AppContext, c: CurvePick): Vec3[] {
  const sel = c.sel;
  if (sel.kind === "edge") {
    const b = app.view.body(sel.body);
    const g = b?.edgeGroups.find((x) => x.edge === sel.edge);
    if (!b || !g) return c.line ?? [];
    const pts: Vec3[] = [];
    for (let i = g.start; i < g.start + g.count; i++) pts.push([b.edgePositions[i * 3], b.edgePositions[i * 3 + 1], b.edgePositions[i * 3 + 2]]);
    // (Drawn as pairs of points, a piece each: the repeats taken out.)
    return pts.filter((p, i) => i === 0 || len(sub(p, pts[i - 1])) > 1e-9);
  }
  if (sel.kind === "curve") {
    const plane = app.sketchPlane(sel.sketch);
    const e = app.sketchCurves(sel.sketch).find((x) => x.id === sel.entity);
    if (plane && e) return entityWorldPolylines(e, plane)[0] ?? [];
  }
  return c.line ?? [];
}

type PointKind = NonNullable<ConstructPointFeature["kind"]>;

/** A construction point worked out from picks (the kinds below): its place kept, made again from History. */
abstract class PointFromPicks extends FeatureOp<ConstructPointFeature> {
  readonly id = "cpoint";
  constructor(app: AppContext, label: string, kind: PointKind) {
    super(app, { ...app.store.newIdentity("cpoint", label), type: "cpoint", at: [0, 0, 0], kind });
  }
  protected abstract make(): Vec3 | null;
  protected sync(): void {
    const p = this.make();
    if (p) this.feature.at = p;
  }
  protected ready(): boolean {
    return super.ready() && !!this.make();
  }
  protected items(): PanelItem[] {
    return [];
  }
}

/** On an edge or curve, a fraction of the way along it (from the end nearer the tap). */
export class PointAlongOp extends PointFromPicks {
  private c: CurvePick | null = null;
  private pts: Vec3[] = [];
  private t = 0.5;
  constructor(app: AppContext) {
    super(app, "Point Along Curve", "along");
    this.undoKeeps = ["c", "pts", "t"];
    this.slots = [
      curveSlot(app, "Edge or curve", () => this.c, (c) => {
        this.c = c;
        const pts = curvePoints(app, c);
        // From the end nearer where it was tapped.
        this.pts = pts.length > 1 && len(sub(pts[pts.length - 1], c.at)) < len(sub(pts[0], c.at)) ? [...pts].reverse() : pts;
        this.sync();
      }),
    ];
  }
  protected make(): Vec3 | null {
    return this.pts.length ? pointAlong(this.pts, this.t) : null;
  }
  protected items(): PanelItem[] {
    return [{ type: "number", label: "Along (0 – 1)", value: this.t, kind: "number", onInput: (v) => ((this.t = Math.max(0, Math.min(1, v))), this.sync(), this.update()) }];
  }
  protected hint(): string {
    return "Tap an edge or curve near the end to measure from, then type how far along it (0: that end, 0.5: halfway, 1: the other end).";
  }
}

/** At the middle (average) of several points. */
export class PointAverageOp extends PointFromPicks {
  private pts: Vec3[] = [];
  constructor(app: AppContext) {
    super(app, "Point at Average", "average");
    this.undoKeeps = ["pts"];
    const slot = pointSlot(app, "Points", () => this.pts.at(-1) ?? null, (p) => ((this.pts = [...this.pts, p]), this.sync()));
    this.slots = [{ ...slot, multi: true, describe: () => (this.pts.length ? `${this.pts.length} points` : "Tap the points (two or more)"), filled: () => this.pts.length >= 2 }];
  }
  protected make(): Vec3 | null {
    return this.pts.length >= 2 ? averagePoint(this.pts) : null;
  }
  protected hint(): string {
    return "Tap two or more points (corners, centres, points on edges): the new point goes at their middle.";
  }
}

/** Where a straight edge or line (carried on past its ends) meets a face or plane. */
export class PointLinePlaneOp extends PointFromPicks {
  private c: CurvePick | null = null;
  private p: PlaneDef | null = null;
  constructor(app: AppContext) {
    super(app, "Point Line × Plane", "linePlane");
    this.undoKeeps = ["c", "p"];
    this.slots = [curveSlot(app, "Line", () => this.c, (c) => ((this.c = c), this.sync()), true), planeSlot(app, "Face or plane", () => this.p, (p) => ((this.p = p), this.sync()))];
    this.finishWhenPicked = true;
  }
  protected make(): Vec3 | null {
    return this.c?.line && this.p ? linePlane(...this.c.line, this.p) : null;
  }
  protected hint(): string {
    if (this.c && this.p && !this.make()) return "⚠ The line runs along the plane: they don't meet at one point";
    return "Tap a straight edge or line, then a flat face or plane: the point goes where the line (carried on) meets it.";
  }
}

/** Where three faces or planes meet. */
export class PointThreePlanesOp extends PointFromPicks {
  private ps: (PlaneDef | null)[] = [null, null, null];
  constructor(app: AppContext) {
    super(app, "Point at 3 Planes", "planes3");
    this.undoKeeps = ["ps"];
    this.slots = ["First plane", "Second plane", "Third plane"].map((l, i) => planeSlot(app, l, () => this.ps[i], (p) => ((this.ps[i] = p), this.sync())));
    this.finishWhenPicked = true;
  }
  protected make(): Vec3 | null {
    const [a, b, c] = this.ps;
    return a && b && c ? threePlanes(a, b, c) : null;
  }
  protected hint(): string {
    if (this.ps.every(Boolean) && !this.make()) return "⚠ Two of the planes are parallel (or all three share a line): no single point";
    return "Tap three flat faces or planes: the point goes where all three meet.";
  }
}

/** Between two straight edges or lines: halfway along the shortest link (where they cross, if they do). */
export class PointTwoLinesOp extends PointFromPicks {
  private a: CurvePick | null = null;
  private b: CurvePick | null = null;
  constructor(app: AppContext) {
    super(app, "Point Between 2 Lines", "lines2");
    this.undoKeeps = ["a", "b"];
    this.slots = [curveSlot(app, "First line", () => this.a, (c) => ((this.a = c), this.sync()), true), curveSlot(app, "Second line", () => this.b, (c) => ((this.b = c), this.sync()), true)];
    this.finishWhenPicked = true;
  }
  protected make(): Vec3 | null {
    return this.a?.line && this.b?.line ? (betweenLines(...this.a.line, ...this.b.line)?.at ?? null) : null;
  }
  protected hint(): string {
    if (this.a && this.b && !this.make()) return "⚠ The lines are parallel: no nearest point";
    const m = this.a?.line && this.b?.line ? betweenLines(...this.a.line, ...this.b.line) : null;
    if (m && m.gap > 1e-6) return `The lines pass ${m.gap.toFixed(3)} mm apart: the point is halfway between them.`;
    return "Tap two straight edges or lines: the point goes where they cross (or halfway across where they pass nearest).";
  }
}

/** At the centre of a round edge or a circle or arc. */
export class PointCircleCentreOp extends PointFromPicks {
  private c: CurvePick | null = null;
  private pts: Vec3[] = [];
  constructor(app: AppContext) {
    super(app, "Point at Centre", "circle");
    this.undoKeeps = ["c", "pts"];
    this.slots = [curveSlot(app, "Round edge or arc", () => this.c, (c) => ((this.c = c), (this.pts = curvePoints(app, c)), this.sync()))];
    this.finishWhenPicked = true;
  }
  protected make(): Vec3 | null {
    const p = this.pts;
    if (p.length < 3 || this.c?.line) return null;
    const n = p.length;
    return circleCentre(p[0], p[Math.floor(n / 3)], p[Math.floor((2 * n) / 3)]);
  }
  protected hint(): string {
    if (this.c && !this.make()) return "⚠ That one is straight: tap a round edge, a circle or an arc";
    return "Tap a round edge, a circle or an arc: the point goes at its centre.";
  }
}
