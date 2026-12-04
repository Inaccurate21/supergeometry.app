// Health checks for solids, shared by the engine's edit guard and the repair tool.

import { HASH_CODE_MAX, cast, getOC, measureArea, type AnyShape, type Edge, type Shape3D } from "replicad";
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
 * order. Written out and read back. (The kernel's own copier - the shape
 * "moved" nowhere, with copying on - is up to seven times as quick, and lets
 * go of it all when deleted now; but a freeform mouse copied that way and
 * then bevelled came out with an edge that had no outline on its face, and
 * measuring that face broke the engine down. Copied through a file, it
 * doesn't.) The mesh goes out and in with it, and is taken off: a copy has
 * none.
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
    return castOwn(mk.ModifiedShape(s.wrapped)) as Shape3D;
  } finally {
    mk.delete();
    t.delete();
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
