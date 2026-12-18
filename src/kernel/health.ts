// Health checks for solids, shared by the engine's edit guard and the repair tool.

import { HASH_CODE_MAX, cast, getOC, type AnyShape, type Edge, type Shape3D } from "replicad";
import { plainArea as measureArea } from "./ocFree";
import { meshFaces, meshOff } from "./meshing";

/** OpenCascade's own check (self-crossing faces, bad edges…). */
const validCache = new WeakMap<Shape3D, boolean>();
export function shapeValid(shape: Shape3D): boolean {
  const known = validCache.get(shape);
  if (known !== undefined) return known;
  const ok = checkValid(shape);
  validCache.set(shape, ok);
  return ok;
}

function checkValid(shape: Shape3D): boolean {
  try {
    return validNow(shape.wrapped);
  } catch {
    return true;
  }
}

/**
 * OpenCascade's check of a shape, made now (nothing remembered). Its checker
 * keeps what it found on every face, edge and corner (over half a megabyte
 * for an everyday body) until it is deleted - and every edit checks its
 * result: deleted at once, however the check ends.
 */
export function validNow(wrapped: unknown): boolean {
  const oc = getOC();
  const check = new oc.BRepCheck_Analyzer(wrapped as never, true, false, false);
  try {
    return (check as unknown as { IsValid(): boolean }).IsValid();
  } finally {
    check.delete();
  }
}


/**
 * Edges with a face on one side only (gaps), by index. Worked out once per
 * shape, like the checks below: every edit asks it of the body as it was
 * before, which is the same body on each move of a drag.
 */
const openCache = new WeakMap<Shape3D, { open: number[]; pinched: number }>();
export function openEdges(shape: Shape3D): number[] {
  return edgeUse(shape).open;
}

/**
 * Edges with more than two faces round them: two pieces that only meet
 * along an edge (a slab stood on a block's edge and "joined"), held
 * together by nothing - one body by name, two by any printer or saw.
 */
export function pinchedEdges(shape: Shape3D): number {
  return edgeUse(shape).pinched;
}

function edgeUse(shape: Shape3D): { open: number[]; pinched: number } {
  let known = openCache.get(shape);
  if (!known) openCache.set(shape, (known = findEdgeUse(shape)));
  return known;
}

function findEdgeUse(shape: Shape3D): { open: number[]; pinched: number } {
  const { uses, degenerated } = edgeFaces(shape);
  const open: number[] = [];
  let pinched = 0;
  uses.forEach((list, i) => {
    // A seam (cylinder/torus) belongs to its face twice but is listed once.
    const n = list.reduce((s, u) => s + (u.closed ? 2 : 1), 0);
    // A pole (where a revolved profile touches the axis) is a point-edge, not a gap.
    if (n < 2 && !degenerated[i]) open.push(i);
    if (new Set(list.map((u) => u.face)).size > 2) pinched++;
  });
  return { open, pinched };
}

/** Which faces each edge of a body lies on (by index, in the order of shape.edges and shape.faces). */
export interface EdgeFaces {
  /** For each edge: the faces it is an edge of, and whether it is that face's seam. */
  uses: { face: number; closed: boolean }[][];
  /** For each edge: a point-edge (a pole). */
  degenerated: boolean[];
}
const edgeFacesCache = new WeakMap<Shape3D, EdgeFaces>();

/**
 * Each edge's faces, worked out once for a body. (Four things asked this, each going through every face's edges
 * again - which steps an edge lies between, which sketch curves, whether it is a seam, whether it is open: on a
 * body of two thousand faces that was half of what every rebuild took.)
 */
export function edgeFaces(shape: Shape3D): EdgeFaces {
  const known = edgeFacesCache.get(shape);
  if (known) return known;
  const oc = getOC();
  const edges = shape.edges;
  const buckets = new Map<number, { e: Edge; i: number }[]>();
  edges.forEach((e, i) => {
    const h = e.hashCode;
    const list = buckets.get(h);
    if (list) list.push({ e, i });
    else buckets.set(h, [{ e, i }]);
  });
  const uses: EdgeFaces["uses"] = edges.map(() => []);
  shape.faces.forEach((f, k) => {
    for (const fe of f.edges) {
      const m = buckets.get(fe.hashCode)?.find((x) => x.e.isSame(fe));
      if (m) uses[m.i].push({ face: k, closed: oc.BRep_Tool.IsClosed(fe.wrapped, f.wrapped) });
    }
  });
  const out = { uses, degenerated: edges.map((e) => oc.BRep_Tool.Degenerated(e.wrapped)) };
  edgeFacesCache.set(shape, out);
  return out;
}

/**
 * A real copy: its own topology and its own curves and surfaces (replicad's
 * clone() only wraps the same shape again), its faces and edges in the same
 * order. Written out and read back: the same shape, each face's area and
 * centre and each edge's length the same to fourteen digits. (The kernel's own
 * copier - the shape "moved" nowhere, with copying on - is two to six times
 * as quick: a guitar's box 4.4 ms, 0.7 by the copier. Mended by
 * mendFlatFaces, none of its copies breaks the engine down any more. But it
 * is not the same shape: it leaves out every 2D curve an edge keeps on a flat
 * face and works it out again from the edge's 3D curve, and where the two
 * differ a little, so does the face. Of the 194 bodies in the test fixtures,
 * 15 came out changed within those fourteen digits, a guitar top's face by
 * 0.0004 mm², a drill's barrel by 0.00000005: face references and volumes
 * would move with them.) The mesh goes out and in with it, and is taken off:
 * a copy has none.
 */
let copies = 0;
export function deepCopy(s: Shape3D): Shape3D {
  const oc = getOC();
  const name = `/copy-${copies++}.bin`;
  const progress = new oc.Message_ProgressRange();
  const read = new oc.TopoDS_Shape();
  try {
    if (oc.BinTools.Write(s.wrapped, name, progress) && oc.BinTools.Read(read, name, progress) && !read.IsNull()) {
      oc.BRepTools.Clean(read, true);
      return cast(read) as Shape3D;
    }
  } catch (err) {
    // (The engine itself breaking down is not a copy that couldn't be made.)
    if (typeof WebAssembly !== "undefined" && err instanceof WebAssembly.RuntimeError) throw err;
  } finally {
    try {
      oc.FS.unlink(name);
    } catch {
      // never written
    }
    progress.delete();
    read.delete();
  }
  // The kernel's copier, if it can't be written.
  const t = new oc.gp_Trsf();
  const mk = new oc.BRepBuilderAPI_Transform(s.wrapped, t, true, false);
  try {
    const made = mk.ModifiedShape(s.wrapped);
    mendFlatFaces(made);
    return castOwn(made) as Shape3D;
  } finally {
    mk.delete();
    t.delete();
  }
}

/**
 * How many copies mendFlatFaces has changed so far. A step that moves a body and would draw the copy with its
 * body's mesh (its lines in its body's edge order) tells by this whether a copy still has its body's faces and
 * edges in the same order: one mended doesn't, and is meshed for itself.
 */
let mends = 0;
export const shapesMended = (): number => mends;

/**
 * Whether a body has a point-like edge on a flat face, the only kind mendFlatFaces ever takes out: looked for once per
 * body (a body's shape is never changed in place). A move, turn, mirror or even scale keeps every edge point-like or
 * not and every flat face flat, so a copy has one only where its body has. (A dome's or a cone's point-like edges, on
 * curved faces, are never mended: such a body is no longer looked through again for every copy.)
 */
const pointEdged = new WeakMap<object, boolean>();
export function hasPointEdgeIn(body: { wrapped: unknown }): boolean {
  let has = pointEdged.get(body);
  if (has === undefined) pointEdged.set(body, (has = hasPointEdge(body.wrapped) && hasPointEdgeOnFlat(body.wrapped)));
  return has;
}

/** Whether a shape has a point-like (degenerated) edge in the outline of a flat face. */
function hasPointEdgeOnFlat(shape: unknown): boolean {
  const oc = getOC() as any;
  const TA = oc.TopAbs_ShapeEnum;
  const faces = new oc.TopExp_Explorer(shape, TA.TopAbs_FACE, TA.TopAbs_SHAPE);
  try {
    for (; faces.More(); faces.Next()) {
      const fc = faces.Current();
      const f = oc.TopoDS.Face(fc);
      fc.delete();
      try {
        if (!isFlat(f)) continue;
        const edges = new oc.TopExp_Explorer(f, TA.TopAbs_EDGE, TA.TopAbs_SHAPE);
        try {
          for (; edges.More(); edges.Next()) {
            const ec = edges.Current();
            const e = oc.TopoDS.Edge(ec);
            const point = oc.BRep_Tool.Degenerated(e);
            e.delete();
            ec.delete();
            if (point) return true;
          }
        } finally {
          edges.delete();
        }
      } finally {
        f.delete();
      }
    }
    return false;
  } finally {
    faces.delete();
  }
}

/**
 * What `make` copies of a body that has no point-like edge at all is not looked through by mendFlatFaces: the copier
 * keeps every edge, point-like or not, so a copy has one only where its body has one. (Looking through a big body
 * costs about as much as copying it, the mug's 941 edges: told once per body instead of for every copy of a
 * pattern and every frame of a drag.) Only for copies of that body: anything else made in `make` would not be mended.
 */
let unmended = 0;
export function plainCopies<T>(body: { wrapped: unknown }, make: () => T): T {
  if (hasPointEdgeIn(body)) return make();
  unmended++;
  try {
    return make();
  } finally {
    unmended--;
  }
}

/**
 * A shape the kernel's copier has just made (moved, turned, mirrored or scaled, its curves and surfaces copied):
 * mended where the copier left an edge with no curve at all. The copier leaves out every 2D curve an edge keeps on
 * a flat face, to be worked out again from the edge's 3D curve - and a round's point-like edge, which closes a
 * hair's-breadth gap in a flat face's outline where the round runs out, has no 3D curve. Meshing, measuring or
 * rounding next to that face then failed or broke the engine down: a freeform mouse moved, turned, mirrored or
 * patterned after its rim was rounded could not even be shown. Such an edge is taken out of the outline: it starts
 * and ends at one corner, which the edges either side of it meet already (the corner's tolerance takes in the gap:
 * 0.0007 mm round a 0.00001 mm gap on the mouse). The kernel's own shape fixer takes such an edge out the same way.
 * Only for a shape the copier has just made: every outline in it is its own, used by nothing else. How many went.
 * (A mended copy has fewer edges than its body, and the ones after the gone edge come one place earlier: see
 * shapesMended.)
 */
export function mendFlatFaces(made: unknown): number {
  const oc = getOC() as any;
  const TA = oc.TopAbs_ShapeEnum;
  const shape = made as any;
  if (!shape || shape.IsNull?.()) return 0;
  const kind = shape.ShapeType();
  if (kind === TA.TopAbs_EDGE || kind === TA.TopAbs_WIRE || kind === TA.TopAbs_VERTEX || kind === TA.TopAbs_SHAPE) return 0;
  // (A copy of a body with no point-like edge: see plainCopies.)
  if (unmended > 0) return 0;
  // (Most shapes have no point-like edge at all: told first, from the edges alone.)
  if (!hasPointEdge(shape)) return 0;
  // Each flat face's outlines, for point-like edges with no curve there.
  const gone: { w: any; e: any }[] = [];
  const kept: { delete(): void }[] = [];
  const explore = (s: unknown, what: unknown, each: (item: any) => void) => {
    const ex = new oc.TopExp_Explorer(s, what, TA.TopAbs_SHAPE);
    try {
      for (; ex.More(); ex.Next()) each(ex.Current());
    } finally {
      ex.delete();
    }
  };
  try {
    explore(shape, TA.TopAbs_FACE, (fc) => {
      const f = oc.TopoDS.Face(fc);
      fc.delete();
      let flat: boolean | undefined;
      try {
        explore(f, TA.TopAbs_WIRE, (wc) => {
          const w = oc.TopoDS.Wire(wc);
          wc.delete();
          let used = false;
          explore(w, TA.TopAbs_EDGE, (ec) => {
            const e = oc.TopoDS.Edge(ec);
            ec.delete();
            if (oc.BRep_Tool.Degenerated(e) && (flat ??= isFlat(f)) && !hasCurveOn(e, f) && oneCorner(e)) {
              gone.push({ w, e });
              kept.push(e);
              used = true;
            } else e.delete();
          });
          if (used) kept.push(w);
          else w.delete();
        });
      } finally {
        f.delete();
      }
    });
    if (!gone.length) return 0;
    mends++;
    const builder = new oc.TopoDS_Builder();
    try {
      for (const { w, e } of gone) {
        const free = w.Free();
        w.Free(true);
        try {
          builder.Remove(w, e);
        } finally {
          w.Free(free);
        }
      }
    } finally {
      builder.delete();
    }
    return gone.length;
  } finally {
    for (const h of kept) h.delete();
  }
}

function isFlat(face: unknown): boolean {
  const oc = getOC() as any;
  const surface = new oc.BRepAdaptor_Surface(face, false);
  try {
    return surface.GetType() === oc.GeomAbs_SurfaceType.GeomAbs_Plane;
  } finally {
    surface.delete();
  }
}

/** Whether a shape has a point-like (degenerated) edge. */
function hasPointEdge(shape: unknown): boolean {
  const oc = getOC() as any;
  const ex = new oc.TopExp_Explorer(shape, oc.TopAbs_ShapeEnum.TopAbs_EDGE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  try {
    for (; ex.More(); ex.Next()) {
      const c = ex.Current();
      const e = oc.TopoDS.Edge(c);
      const point = oc.BRep_Tool.Degenerated(e);
      e.delete();
      c.delete();
      if (point) return true;
    }
    return false;
  } finally {
    ex.delete();
  }
}

/**
 * Whether an edge has a curve on a face to be read (its own 2D curve there, or one the kernel works out from its 3D
 * curve on a flat face). Read without one, the kernel reads nothing as a curve, and that breaks the engine down.
 */
export function hasCurveOn(edge: unknown, face: unknown): boolean {
  const oc = getOC() as any;
  let c: { Curve(): { delete(): void } | null; delete(): void } | null = null;
  try {
    c = new oc.BRepAdaptor_Curve2d(edge, face);
    const curve = c!.Curve();
    if (curve == null) return false;
    curve.delete();
    return true;
  } catch {
    return false;
  } finally {
    c?.delete();
  }
}

/** Whether an edge starts and ends at one corner. */
function oneCorner(edge: unknown): boolean {
  const oc = getOC() as any;
  const ex = new oc.TopExp_Explorer(edge, oc.TopAbs_ShapeEnum.TopAbs_VERTEX, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  const corners: { IsSame(o: unknown): boolean; delete(): void }[] = [];
  try {
    for (; ex.More(); ex.Next()) corners.push(ex.Current());
    return corners.length > 0 && corners.every((v) => v.IsSame(corners[0]));
  } finally {
    for (const v of corners) v.delete();
    ex.delete();
  }
}

/**
 * A shape the kernel made for us (a tool's result, an explorer's item, one of a body's solids) as replicad's: cast
 * makes a handle of its own and leaves the one it was given as it was, and a handle left undeleted keeps all it
 * holds (a whole body, for a tool's result) for as long as the engine runs. That one is deleted here.
 */
export function castOwn(made: unknown): AnyShape {
  try {
    return cast(made as never);
  } finally {
    (made as { delete(): void }).delete();
  }
}

/** How many solids (or shells) a shape holds: subShapes(...).length, without keeping any of them. */
export function solidCount(s: Shape3D | { wrapped: unknown }): number {
  return countOf(s.wrapped, "SOLID");
}
export function shellCount(s: Shape3D | { wrapped: unknown }): number {
  return countOf(s.wrapped, "SHELL");
}
function countOf(wrapped: unknown, kind: "SOLID" | "SHELL"): number {
  const oc = getOC();
  const ex = new oc.TopExp_Explorer(wrapped as never, kind === "SOLID" ? oc.TopAbs_ShapeEnum.TopAbs_SOLID : oc.TopAbs_ShapeEnum.TopAbs_SHELL, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  let n = 0;
  try {
    for (; ex.More(); ex.Next()) {
      ex.Current().delete();
      n++;
    }
  } finally {
    ex.delete();
  }
  return n;
}

/**
 * How many different faces (or solids) a shape holds, each once, as replicad's iterTopo finds them - without
 * keeping them (iterTopo keeps a handle to every one it found, each holding its face or solid for good).
 */
export function distinctCount(wrapped: unknown, kind: "FACE" | "SOLID"): number {
  const oc = getOC();
  const ex = new oc.TopExp_Explorer(wrapped as never, kind === "FACE" ? oc.TopAbs_ShapeEnum.TopAbs_FACE : oc.TopAbs_ShapeEnum.TopAbs_SOLID, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  const buckets = new Map<number, any[]>();
  let n = 0;
  try {
    for (; ex.More(); ex.Next()) {
      const item = ex.Current();
      const h = oc.ReplicadShapeHasher.HashCode(item, HASH_CODE_MAX);
      const b = buckets.get(h);
      if (b?.some((x) => x.IsSame(item))) {
        item.delete();
        continue;
      }
      if (b) b.push(item);
      else buckets.set(h, [item]);
      n++;
    }
  } finally {
    for (const b of buckets.values()) for (const item of b) item.delete();
    ex.delete();
  }
  return n;
}

export function subShapes(s: Shape3D, kind: "SOLID" | "SHELL"): any[] {
  const oc = getOC();
  const ex = new oc.TopExp_Explorer(s.wrapped, kind === "SOLID" ? oc.TopAbs_ShapeEnum.TopAbs_SOLID : oc.TopAbs_ShapeEnum.TopAbs_SHELL, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  const out: any[] = [];
  for (; ex.More(); ex.Next()) {
    const item = ex.Current();
    out.push(kind === "SOLID" ? oc.TopoDS.Solid(item) : oc.TopoDS.Shell(item));
    item.delete();
  }
  ex.delete();
  return out;
}

/** How many faces are next to nothing in area (once per shape: every face's area is slow on curved faces). */
const thinCache = new WeakMap<Shape3D, number>();
export function hairThin(s: Shape3D): number {
  let known = thinCache.get(s);
  if (known === undefined) thinCache.set(s, (known = countHairThin(s)));
  return known;
}

function countHairThin(s: Shape3D): number {
  const areas = s.faces.map((f) => measureArea(f));
  const total = areas.reduce((a, b) => a + b, 0);
  return areas.filter((a) => a < total * 1e-7).length;
}

/** A solid's volume counted from a mesh of it (coarse, so the view's own finer mesh still gets made). */
export function meshVolume(s: Shape3D, size: number): number {
  const m = meshFaces(s, size * 1e-3, 0.3);
  meshOff(s);
  const p = m.vertices;
  const t = m.triangles;
  let v = 0;
  for (let k = 0; k < t.length; k += 3) {
    const [i, j, l] = [3 * t[k], 3 * t[k + 1], 3 * t[k + 2]];
    v += p[i] * (p[j + 1] * p[l + 2] - p[j + 2] * p[l + 1]) - p[i + 1] * (p[j] * p[l + 2] - p[j + 2] * p[l]) + p[i + 2] * (p[j] * p[l + 1] - p[j + 1] * p[l]);
  }
  return v / 6;
}
