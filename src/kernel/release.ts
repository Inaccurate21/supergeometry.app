// A body's box, worked out once (the kernel's exact one takes its time), and
// lists of shapes that keep nothing they don't need.
//
// (This file also told the kernel's objects to let go of what they held just
// before they were deleted, when the kernel's build left them whole on delete.
// The kernel now frees what is deleted itself.)

import { _1DShape, _3DShape, BoundingBox, Curve, Curve2D, EdgeFinder, Face, FaceFinder, getOC, makeBSplineApproximation as fitted, Solid, Transformation, Vector } from "replicad";
import { mendFlatFaces } from "./health";
import { boxByFaces } from "./ocFree";

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * A shape's box, worked out once. The kernel's exact box of a body with curved faces takes its time (a mug with its
 * handle: 0.95 s; a freeform shoe: 0.7 s) and was worked out again each time it was asked for - by every step that
 * touched the body, several times over, and once more to draw it. Kept by the shape's handle: another shape, or
 * the same one moved, is another handle. (Each asker gets a box of its own: some delete theirs.) Worked out from
 * its faces' boxes, the slow ones kept by face: the very same box (see boxByFaces).
 */
const boxes = new WeakMap<object, [number, number, number, number, number, number]>();
let boxed = false;
function useBoxes(): void {
  if (boxed) return;
  boxed = true;
  let proto: any = Solid.prototype;
  while (proto && !Object.getOwnPropertyDescriptor(proto, "boundingBox")) proto = Object.getPrototypeOf(proto);
  const exact = proto && Object.getOwnPropertyDescriptor(proto, "boundingBox")?.get;
  if (!exact) return;
  Object.defineProperty(proto, "boundingBox", {
    configurable: true,
    get(this: any) {
      const key = this.wrapped as object;
      const had = key && boxes.get(key);
      if (had) return BoundingBox.fromBounds([had[0], had[1], had[2]], [had[3], had[4], had[5]]);
      const box = boxByFaces(this) ?? exact.call(this);
      try {
        // (An empty shape's box is no box: asked again each time, as it was.)
        if (key && !box.wrapped.IsVoid()) {
          const [lo, hi] = box.bounds;
          if ([...lo, ...hi].every(Number.isFinite)) boxes.set(key, [lo[0], lo[1], lo[2], hi[0], hi[1], hi[2]]);
        }
      } catch {
        // As it came.
      }
      return box;
    },
  });
}

export function useReleases(): void {
  useBoxes();
  // (Each of these frees sooner what would otherwise stay, or mends what the kernel's copier leaves out: one that
  // cannot be put in place, on some other kernel build, leaves the engine working as it did without it.)
  for (const use of [listsKeepNothing, forgottenShapesFreed, pointsKeepNothing, flatDistancesKeepNothing, findersKeepNothing, copiesMended]) {
    try {
      use();
    } catch {
      // left as the kernel has it
    }
  }
}

/**
 * replicad's moves, turns, mirrors and scales - every Move, Mirror, Scale and pattern step, and many tools - copy the
 * shape through the kernel's copier: each result mended where the copier left a round's point-like edge with no curve
 * at all (see mendFlatFaces). A freeform mouse moved after its rim was rounded could not be shown, and measuring it
 * broke the engine down.
 */
let mendsDone = false;
function copiesMended(): void {
  if (mendsDone) return;
  const T = Transformation.prototype as any;
  const plain = own(T, "transform");
  if (typeof plain !== "function") return;
  mendsDone = true;
  T.transform = function (this: unknown, shape: unknown) {
    const made = plain.call(this, shape);
    try {
      mendFlatFaces(made);
    } catch (err) {
      // (Left as the copier made it; the engine itself breaking down is not.)
      if (typeof WebAssembly !== "undefined" && err instanceof WebAssembly.RuntimeError) throw err;
    }
    return made;
  };
}

/** A function a class or object has as its own plain value (never through a getter: some throw when read). */
function own(holder: any, name: string): any {
  if (!holder) return undefined;
  const d = Object.getOwnPropertyDescriptor(holder, name);
  return d && "value" in d ? d.value : undefined;
}

/**
 * replicad's points and vectors read off the kernel: each left the kernel's own point (or the triple of numbers
 * inside it) behind, never deleted - thousands of them on every rebuild (an edge's ends and middle, a face's
 * centre and normal, a sum of two vectors...). The same numbers, the kernel's objects deleted once read.
 */
let pointsDone = false;
function pointsKeepNothing(): void {
  if (pointsDone) return;
  pointsDone = true;
  /** A kernel point or vector's numbers, the kernel's object deleted. */
  const read = (g: any): [number, number, number] => {
    try {
      return [g.X(), g.Y(), g.Z()];
    } finally {
      g.delete();
    }
  };
  const V = Vector.prototype as any;
  V.toPnt = function (this: any) {
    const w = this.wrapped;
    return new (getOC() as any).gp_Pnt(w.X(), w.Y(), w.Z());
  };
  V.toDir = function (this: any) {
    const w = this.wrapped;
    return new (getOC() as any).gp_Dir(w.X(), w.Y(), w.Z());
  };
  V.cross = function (this: any, v: any) {
    return new Vector(read(this.wrapped.Crossed(v.wrapped)));
  };
  V.sub = function (this: any, v: any) {
    return new Vector(read(this.wrapped.Subtracted(v.wrapped)));
  };
  V.add = function (this: any, v: any) {
    return new Vector(read(this.wrapped.Added(v.wrapped)));
  };
  V.multiply = function (this: any, k: number) {
    return new Vector(read(this.wrapped.Multiplied(k)));
  };
  V.normalized = function (this: any) {
    return new Vector(read(this.wrapped.Normalized()));
  };
  // A curve's points: at a place 0..1 along it, as replicad has it.
  const along = (c: any, position: number) => {
    const first = c.FirstParameter();
    return first + (c.LastParameter() - first) * position;
  };
  const pointOf = (c: any, t: number) => new Vector(read(c.Value(t)));
  const tangentOf = (c: any, t: number) => {
    const oc = getOC() as any;
    const p = new oc.gp_Pnt();
    const d = new oc.gp_Vec();
    try {
      c.D1(t, p, d);
      return new Vector([d.X(), d.Y(), d.Z()]);
    } finally {
      p.delete();
      d.delete();
    }
  };
  const C = Curve.prototype as any;
  Object.defineProperty(C, "startPoint", { configurable: true, get(this: any) { return pointOf(this.wrapped, this.wrapped.FirstParameter()); } });
  Object.defineProperty(C, "endPoint", { configurable: true, get(this: any) { return pointOf(this.wrapped, this.wrapped.LastParameter()); } });
  C.pointAt = function (this: any, position = 0.5) {
    return pointOf(this.wrapped, along(this.wrapped, position));
  };
  C.tangentAt = function (this: any, position = 0.5) {
    return tangentOf(this.wrapped, along(this.wrapped, position));
  };
  // An edge's: its curve (the kernel's reader of it) deleted as soon as it is read, not when JS gets round to it.
  const E = _1DShape.prototype as any;
  const withCurve = <T>(shape: any, f: (c: any) => T): T => {
    const curve = shape.curve;
    try {
      return f(curve.wrapped);
    } finally {
      curve.delete();
    }
  };
  Object.defineProperty(E, "startPoint", { configurable: true, get(this: any) { return withCurve(this, (c) => pointOf(c, c.FirstParameter())); } });
  Object.defineProperty(E, "endPoint", { configurable: true, get(this: any) { return withCurve(this, (c) => pointOf(c, c.LastParameter())); } });
  E.pointAt = function (this: any, position = 0) {
    return withCurve(this, (c) => pointOf(c, along(c, position)));
  };
  E.tangentAt = function (this: any, position = 0) {
    return withCurve(this, (c) => tangentOf(c, along(c, position)));
  };
  // An edge's kind (line, circle...), and whether it is closed or periodic: replicad's left the curve reader behind
  // each time, for JS to delete whenever it got round to it - thousands a rebuild (every edge's kind is read when its
  // body is shown). Deleted at once.
  const withReader = <T>(shape: any, f: (c: any) => T): T => {
    const curve = shape.curve;
    try {
      return f(curve);
    } finally {
      curve.delete();
    }
  };
  Object.defineProperty(E, "geomType", { configurable: true, get(this: any) { return withReader(this, (c) => c.curveType); } });
  Object.defineProperty(E, "isClosed", { configurable: true, get(this: any) { return withReader(this, (c) => c.wrapped.IsClosed()); } });
  Object.defineProperty(E, "isPeriodic", { configurable: true, get(this: any) { return withReader(this, (c) => c.wrapped.IsPeriodic()); } });
  Object.defineProperty(E, "period", { configurable: true, get(this: any) { return withReader(this, (c) => c.wrapped.Period()); } });
  // A face's centre, normal and a point on it.
  const F = Face.prototype as any;
  Object.defineProperty(F, "center", {
    configurable: true,
    get(this: any) {
      const oc = getOC() as any;
      const props = new oc.GProp_GProps();
      try {
        oc.BRepGProp.SurfaceProperties(this.wrapped, props, 1e-7, true);
        return new Vector(read(props.CentreOfMass()));
      } finally {
        props.delete();
      }
    },
  });
  // Where a point lies on a face (its u and v), the kernel's surface, point and projection deleted as soon as it is
  // read. replicad's left them to be deleted whenever JS collected its scope: with many asked in a row (a cookie
  // cutter's two curved rims rounded in one step, each piece held to every piece of the other rim), the engine
  // later broke down reading the body's faces ("memory access out of bounds"). Deleted at once, it never did.
  F.uvCoordinates = function (this: any, location: unknown) {
    const oc = getOC() as any;
    // (Any point replicad takes: a Vector, three numbers or two.)
    const at = new Vector(location as never);
    const [x, y, z] = at.toTuple();
    at.delete();
    const surface = oc.BRep_Tool.Surface(this.wrapped);
    const point = new oc.gp_Pnt(x, y, z);
    let projector: any = null;
    try {
      projector = new oc.GeomAPI_ProjectPointOnSurf(point, surface, oc.Extrema_ExtAlgo.Extrema_ExtAlgo_Grad);
      const { U, V } = projector.LowerDistanceParameters(0, 0);
      return [U, V];
    } finally {
      projector?.delete();
      point.delete();
      surface.delete();
    }
  };
  F.normalAt = function (this: any, location?: unknown) {
    const oc = getOC() as any;
    let u: number, v: number;
    if (location) [u, v] = this.uvCoordinates(location);
    else {
      const { uMin, uMax, vMin, vMax } = this.UVBounds;
      u = 0.5 * (uMin + uMax);
      v = 0.5 * (vMin + vMax);
    }
    const point = new oc.gp_Pnt();
    const normal = new oc.gp_Vec();
    const props = new oc.BRepGProp_Face(this.wrapped, false);
    try {
      props.Normal(u, v, point, normal);
      return new Vector([normal.X(), normal.Y(), normal.Z()]);
    } finally {
      props.delete();
      point.delete();
      normal.delete();
    }
  };
  F.pointOnSurface = function (this: any, u: number, v: number) {
    const oc = getOC() as any;
    const { uMin, uMax, vMin, vMax } = this.UVBounds;
    const surface = new oc.BRepAdaptor_Surface(this.wrapped, false);
    const point = new oc.gp_Pnt();
    try {
      surface.D0(u * (uMax - uMin) + uMin, v * (vMax - vMin) + vMin, point);
      return new Vector([point.X(), point.Y(), point.Z()]);
    } finally {
      surface.delete();
      point.delete();
    }
  };
}

/**
 * How far a point or another curve is from a curve in a drawing (replicad's flat shapes, cut from one another where
 * a wrap lays its outline round a face): the same numbers, the kernel's point and projection deleted as soon as they
 * are read. replicad's left them for JS to delete whenever it got round to it, a few for every pair of curves the
 * cut compared.
 */
let flatDone = false;
function flatDistancesKeepNothing(): void {
  if (flatDone) return;
  flatDone = true;
  const C = Curve2D.prototype as any;
  const apart = ([x0, y0]: number[], [x1, y1]: number[]) => Math.sqrt((x0 - x1) ** 2 + (y0 - y1) ** 2);
  C.distanceFromPoint = function (this: any, point: number[]) {
    const oc = getOC() as any;
    const p = new oc.gp_Pnt2d(point[0], point[1]);
    let projector: any = null;
    try {
      projector = new oc.Geom2dAPI_ProjectPointOnCurve(p, this.wrapped);
      let d = Infinity;
      try {
        d = projector.LowerDistance();
      } catch {
        d = Infinity;
      }
      return Math.min(d, apart(point, this.firstPoint), apart(point, this.lastPoint));
    } finally {
      projector?.delete();
      p.delete();
    }
  };
  C.distanceFromCurve = function (this: any, curve: any) {
    const oc = getOC() as any;
    const projector = new oc.Geom2dAPI_ExtremaCurveCurve(this.wrapped, curve.wrapped, this.firstParameter, this.lastParameter, curve.firstParameter, curve.lastParameter);
    let d = Infinity;
    try {
      d = projector.LowerDistance();
    } catch {
      d = Infinity;
    } finally {
      projector.delete();
    }
    return Math.min(d, this.distanceFromPoint(curve.firstPoint), this.distanceFromPoint(curve.lastPoint), curve.distanceFromPoint(this.firstPoint), curve.distanceFromPoint(this.lastPoint));
  };
}

/**
 * Which edges or faces of a body a round, a bevel or a shell is for: replicad asked each edge of the body its
 * direction (each face its normal) whether the pick needed it or not, and left two kernel vectors an edge, one a face,
 * for JS to delete whenever it got round to it - every edge of the body, for every round. The same answers, the
 * vectors deleted as soon as the edge or face is judged (no filter keeps them).
 */
let findersDone = false;
function findersKeepNothing(): void {
  if (findersDone) return;
  findersDone = true;
  const judged = (finder: any, element: unknown, normal: any) => {
    try {
      return finder.filters.every((filter: (e: unknown) => boolean) => filter({ normal, element }));
    } finally {
      normal?.delete();
    }
  };
  (EdgeFinder.prototype as any).shouldKeep = function (this: any, element: any) {
    let normal: any = null;
    try {
      const tangent = element.tangentAt();
      try {
        normal = tangent.normalized();
      } finally {
        tangent.delete();
      }
    } catch (error) {
      console.error("failed to compute a normal", error);
    }
    return judged(this, element, normal);
  };
  (FaceFinder.prototype as any).shouldKeep = function (this: any, element: any) {
    return judged(this, element, element.normalAt());
  };
}

/**
 * The kernel's handles to shapes that JS let go of without deleting them, deleted. Each handle keeps what it holds
 * (a whole body, for a tool's result) for as long as it is there, and replicad drops one on almost every shape it
 * makes: its cast makes a handle of its own and leaves the one it was given as it was. A rounded plate's every
 * rebuild, a twisted gear's every edit kept its whole body for good (a twisted gear: about 0.7 MB an edit).
 *
 * Watched: the calls that hand out a shape a few times a step (a tool's result, a body's solids) - each handle's twin
 * (its own way to the same kernel object) is deleted when the handle is collected, if it wasn't deleted already. The
 * kernel never keeps a handle given out, only its own copy, so nothing still in use goes. (Not the calls made
 * thousands of times a step - an explorer's next item, an edge's or a face's cast: those cost more to watch than
 * they hold, and are deleted where they are used. An explorer's items that replicad's rounds, bevels and shells
 * keep are deleted as each of those ends.)
 */
const forgotten = new FinalizationRegistry<{ isDeleted(): boolean; delete(): void }>((twin) => {
  try {
    if (!twin.isDeleted()) twin.delete();
  } catch {
    // gone already
  }
});
/** The kernel calls that hand back a shape of their own (a copy, not the kernel object's own one), a few times a step. */
const GIVES = new Set(["Shape", "Solid", "Shell", "Face", "Wire", "Edge", "Vertex", "Compound", "ModifiedShape", "SewedShape", "FirstShape", "LastShape", "SolidFromShell", "OneShape", "Reversed", "Oriented", "Located", "Moved", "Complemented", "EmptyCopied"]);
/** While replicad rounds, bevels or shells: the explorer items handed out (deleted as it ends). */
let explored: { isDeleted(): boolean; delete(): void }[] | null = null;
function forgottenShapesFreed(): void {
  const oc = getOC() as any;
  const Shape = oc.TopoDS_Shape;
  const Explorer = oc.TopExp_Explorer;
  if (!Shape || !Explorer || Explorer.prototype.Current?.watched) return;
  const wrap = (holder: any, name: string, after: (h: any) => void) => {
    const f = own(holder, name);
    if (typeof f !== "function" || f.watched) return;
    const w = function (this: unknown, ...args: unknown[]) {
      const h = f.apply(this, args);
      after(h);
      return h;
    };
    // (What the kernel's own function carries - its table of overloads, read through the prototype - goes with it.)
    Object.assign(w, f, { watched: true });
    holder[name] = w;
  };
  const watch = (h: any) => {
    if (h instanceof Shape) forgotten.register(h, Object.create(Object.getPrototypeOf(h), Object.getOwnPropertyDescriptors(h)));
  };
  for (const k of Object.getOwnPropertyNames(oc)) {
    const C = own(oc, k);
    const proto = C?.prototype;
    if (typeof C !== "function" || !proto || typeof proto.delete !== "function") continue;
    for (const m of Object.getOwnPropertyNames(proto)) if (GIVES.has(m)) wrap(proto, m, watch);
  }
  for (const m of ["Wire", "Shell", "Solid", "CompSolid", "Compound"]) wrap(oc.TopoDS, m, watch);
  wrap(oc.ReplicadShapeCaster, "CompSolid", watch);
  for (const m of ["First", "Last"]) wrap(oc.NCollection_List_TopoDS_Shape?.prototype, m, watch);
  wrap(Explorer.prototype, "Current", (h) => explored?.push(h));
  const p = _3DShape.prototype as any;
  for (const m of ["fillet", "chamfer", "shell"]) {
    const f = p[m];
    if (typeof f !== "function" || f.scoped) continue;
    const w = function (this: unknown, ...args: unknown[]) {
      const outer = explored;
      const mine: { isDeleted(): boolean; delete(): void }[] = [];
      explored = mine;
      try {
        return buildersFreed(() => f.apply(this, args));
      } finally {
        explored = outer;
        for (const h of mine) if (!h.isDeleted()) h.delete();
      }
    };
    Object.assign(w, { scoped: true });
    p[m] = w;
  }
}

/**
 * The kernel's builders replicad makes for a round, a bevel, a shell or a solid of faces: each kept everything it
 * worked out (for a round along many edges, a great deal) until JS deleted it whenever it got round to it - and a
 * step that tries several sizes, one after another, made one a try. Deleted as `work` ends; what they made is the
 * shape's own and stays. (replicad's own delete of one, later, then finds nothing to do.)
 */
const BUILDERS = ["BRepFilletAPI_MakeFillet", "BRepFilletAPI_MakeChamfer", "BRepOffsetAPI_MakeThickSolid", "BRepBuilderAPI_Sewing", "ShapeFix_Solid"];
export function buildersFreed<T>(work: () => T, kinds = BUILDERS): T {
  const oc = getOC() as any;
  const made: { isDeleted(): boolean; delete(): void }[] = [];
  const was: [string, any][] = [];
  for (const k of kinds) {
    const C = own(oc, k);
    if (typeof C !== "function") continue;
    const kept = function (...args: unknown[]) {
      const b = new C(...args);
      made.push(b);
      return b;
    };
    Object.setPrototypeOf(kept, C);
    kept.prototype = C.prototype;
    was.push([k, C]);
    oc[k] = kept;
  }
  try {
    return work();
  } finally {
    for (const [k, C] of was) oc[k] = C;
    for (const b of made) {
      try {
        if (!b.isDeleted()) b.delete();
      } catch {
        // gone already
      }
      b.delete = () => {};
    }
  }
}

/**
 * replicad's curve fitted through points (a spline in a sketch, a path through space, a round's rim): the same edge,
 * the kernel's edge maker deleted once it has made it. replicad's was never deleted - not even by JS's collector -
 * and kept its curve and edge for as long as the engine ran: one more each time a sketch with a spline was rebuilt.
 */
export const makeBSplineApproximation: typeof fitted = (...args) => buildersFreed(() => fitted(...args), ["BRepBuilderAPI_MakeEdge"]);

/**
 * A list of shapes (a boolean's inputs, a shell's open faces...) hands back, from each Append, a handle of its own to
 * what it was given - which no one reads, and which, never deleted, held that shape (a whole body, for a boolean's)
 * for as long as the engine ran. Deleted at once. (For each kernel: a fresh one after a breakdown has its own.)
 */
function listsKeepNothing(): void {
  const proto = (getOC() as any).NCollection_List_TopoDS_Shape?.prototype;
  const append = own(proto, "Append");
  if (typeof append !== "function" || append.keepsNothing) return;
  const plain = function (this: unknown, ...args: unknown[]): void {
    const got = append.apply(this, args);
    if (got && typeof got.delete === "function") got.delete();
  };
  // (What the kernel's own function carries - its table of overloads, read through the prototype - goes with it.)
  Object.assign(plain, append, { keepsNothing: true });
  proto.Append = plain;
}
