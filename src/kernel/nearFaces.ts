// Which faces of a body a straight segment can come near.
//
// The inside-or-outside checks of a shell (see insideAlong in engine.ts) cut hundreds of short segments with the
// body and count where each one crosses it. The kernel tries every segment against every face whose box its box
// overlaps - and a freeform body's big faces (a guitar's sides, their walls inside) have boxes round the whole body:
// most of the time went on faces a segment comes nowhere near (a shelled guitar's checks, 7 s; on the faces each
// segment does come near, 1.3 s).
//
// So a copy of the body is cut into triangles, fine (every point of them within `deflection` of the face they stand
// for), and each segment is looked for among the triangles: a face whose triangles all stay further from it than a
// few times that can't be crossed by it, and isn't tried. (A copy: the body's own faces keep the triangles they had,
// or had none - what is shown of it stays as it was.) A face that couldn't be cut into triangles is tried by every
// segment.
import { getOC, HASH_CODE_MAX, type Shape3D } from "replicad";
import type { Vec3 } from "../doc/types";
import { hasPointEdgeIn, mendFlatFaces } from "./health";

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** The triangles in a grid of cells: each in every cell its box, grown by `reach`, touches. */
type Grid = { lo: Vec3; cell: number; dims: number[]; cells: Map<number, number[]> };
type Mesh = { verts: Float64Array; tris: Uint32Array; faceOf: Int32Array; faces: number; bare: number[]; grids: Map<number, Grid> };

/** The meshes made, per body and fineness (a shell's checks ask about the same body twice, and again for every way tried). */
const made = new WeakMap<object, Map<number, Mesh | null>>();

function meshOf(s: Shape3D, deflection: number): Mesh | null {
  const key = s.wrapped as object;
  let per = made.get(key);
  if (!per) made.set(key, (per = new Map()));
  if (per.has(deflection)) return per.get(deflection)!;
  const oc = getOC() as Any;
  let out: Mesh | null = null;
  const trsf = new oc.gp_Trsf();
  let mk: Any = null;
  let copy: Any = null;
  let raw: Any = null;
  try {
    mk = new oc.BRepBuilderAPI_Transform(s.wrapped, trsf, true, false);
    copy = mk.Shape();
    // (Mended as every copy the kernel's copier makes is - see mendFlatFaces: a flat face whose outline a round's
    // point-like edge closes was cut as if that outline weren't there, the plate under a rim-rounded freeform as its
    // whole outline, over the body's footprint too. Its faces stay as they were, in the same order.)
    if (hasPointEdgeIn(s)) mendFlatFaces(copy);
    raw = oc.ReplicadMeshExtractor.extract(copy, deflection, 0.5, true);
    // (Views of the engine's memory made after the call: when it grows, its buffer is a new one.)
    const buffer = oc.wasmMemory.buffer;
    const verts = Float64Array.from(new Float32Array(buffer, raw.getVerticesPtr() >>> 0, raw.getVerticesSize()));
    const tris = new Uint32Array(buffer, raw.getTrianglesPtr() >>> 0, raw.getTrianglesSize()).slice();
    const groups = new Int32Array(buffer, raw.getFaceGroupsPtr() >>> 0, raw.getFaceGroupsSize()).slice();
    // (A group a face, in the body's own order of faces: start and count of its corners, and a key.)
    const faces = groups.length / 3;
    const faceOf = new Int32Array(tris.length / 3).fill(-1);
    const bare: number[] = [];
    for (let f = 0; f < faces; f++) {
      const [start, count] = [groups[3 * f], groups[3 * f + 1]];
      if (count <= 0) bare.push(f);
      for (let t = start / 3; t < (start + count) / 3; t++) faceOf[t] = f;
    }
    if (faceOf.every((f) => f >= 0) && sameFaces(s.wrapped, copy, groups)) out = { verts, tris, faceOf, faces, bare, grids: new Map() };
  } catch {
    out = null;
  } finally {
    raw?.delete();
    copy?.delete();
    mk?.delete();
    trsf.delete();
  }
  per.set(deflection, out);
  return out;
}

/**
 * The faces of a shape each once, in the order replicad's `faces` gives them (the explorer's, each the first time it
 * comes), handed to `look` - which must not keep them: they are deleted after.
 */
function eachFace<T>(wrapped: unknown, look: (faces: Any[]) => T): T {
  const oc = getOC() as Any;
  const ex = new oc.TopExp_Explorer(wrapped, oc.TopAbs_ShapeEnum.TopAbs_FACE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  const faces: Any[] = [];
  const buckets = new Map<number, Any[]>();
  try {
    for (; ex.More(); ex.Next()) {
      const item = ex.Current();
      const h = oc.ReplicadShapeHasher.HashCode(item, HASH_CODE_MAX);
      const b = buckets.get(h);
      if (b?.some((f) => f.IsSame(item))) {
        item.delete();
        continue;
      }
      if (b) b.push(item);
      else buckets.set(h, [item]);
      faces.push(item);
    }
    return look(faces);
  } finally {
    for (const f of faces) f.delete();
    ex.delete();
  }
}

/**
 * Are the mesh's groups the body's faces, in its own order? Each group is the copy's face in turn (the key of each
 * is that face's), and each of the copy's faces the same kind of surface as the body's in turn.
 */
function sameFaces(wrapped: unknown, copy: unknown, groups: Int32Array): boolean {
  const oc = getOC() as Any;
  const kind = (f: Any) => {
    const face = oc.TopoDS.Face(f);
    const a = new oc.BRepAdaptor_Surface(face, false);
    try {
      return a.GetType();
    } finally {
      a.delete();
      face.delete();
    }
  };
  return eachFace(wrapped, (mine) =>
    eachFace(copy, (theirs) => mine.length === groups.length / 3 && theirs.length === mine.length && theirs.every((f, i) => oc.ReplicadShapeHasher.HashCode(f, HASH_CODE_MAX) === groups[3 * i + 2] && kind(f) === kind(mine[i]))),
  );
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The square of the distance between two segments. */
function segSeg2(p1: Vec3, q1: Vec3, p2: Vec3, q2: Vec3): number {
  const d1 = sub(q1, p1);
  const d2 = sub(q2, p2);
  const r = sub(p1, p2);
  const a = dot(d1, d1);
  const e = dot(d2, d2);
  const f = dot(d2, r);
  let s = 0;
  let t = 0;
  if (a <= 1e-300 && e <= 1e-300) return dot(r, r);
  if (a <= 1e-300) t = Math.min(1, Math.max(0, f / e));
  else {
    const c = dot(d1, r);
    if (e <= 1e-300) s = Math.min(1, Math.max(0, -c / a));
    else {
      const b = dot(d1, d2);
      const den = a * e - b * b;
      s = den > 1e-300 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = Math.min(1, Math.max(0, -c / a));
      } else if (t > 1) {
        t = 1;
        s = Math.min(1, Math.max(0, (b - c) / a));
      }
    }
  }
  const w = sub(add(p1, mul(d1, s)), add(p2, mul(d2, t)));
  return dot(w, w);
}

/** The square of the distance from a point to a triangle. */
function pointTri2(p: Vec3, a: Vec3, b: Vec3, c: Vec3): number {
  const ab = sub(b, a);
  const ac = sub(c, a);
  const ap = sub(p, a);
  const d1 = dot(ab, ap);
  const d2 = dot(ac, ap);
  let q: Vec3;
  if (d1 <= 0 && d2 <= 0) q = a;
  else {
    const bp = sub(p, b);
    const d3 = dot(ab, bp);
    const d4 = dot(ac, bp);
    if (d3 >= 0 && d4 <= d3) q = b;
    else {
      const vc = d1 * d4 - d3 * d2;
      if (vc <= 0 && d1 >= 0 && d3 <= 0) q = add(a, mul(ab, d1 / (d1 - d3)));
      else {
        const cp = sub(p, c);
        const d5 = dot(ab, cp);
        const d6 = dot(ac, cp);
        if (d6 >= 0 && d5 <= d6) q = c;
        else {
          const vb = d5 * d2 - d1 * d6;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) q = add(a, mul(ac, d2 / (d2 - d6)));
          else {
            const va = d3 * d6 - d5 * d4;
            if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) q = add(b, mul(sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6))));
            else {
              const den = 1 / (va + vb + vc);
              q = add(a, add(mul(ab, vb * den), mul(ac, vc * den)));
            }
          }
        }
      }
    }
  }
  const w = sub(p, q);
  return dot(w, w);
}

/** Does the segment go through the triangle? (Edge-on and along it are near by the other tests.) */
function through(p: Vec3, q: Vec3, a: Vec3, b: Vec3, c: Vec3): boolean {
  const n = cross(sub(b, a), sub(c, a));
  const dp = dot(sub(p, a), n);
  const dq = dot(sub(q, a), n);
  if ((dp > 0 && dq > 0) || (dp < 0 && dq < 0) || dp === dq) return false;
  const x = add(p, mul(sub(q, p), dp / (dp - dq)));
  // (Inside when on the same side of all three sides.)
  const s1 = dot(cross(sub(b, a), sub(x, a)), n);
  const s2 = dot(cross(sub(c, b), sub(x, b)), n);
  const s3 = dot(cross(sub(a, c), sub(x, c)), n);
  return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
}

/** Does the segment come within `r` (its square `r2`) of the triangle? */
function nearTri(p: Vec3, q: Vec3, a: Vec3, b: Vec3, c: Vec3, r2: number): boolean {
  return pointTri2(p, a, b, c) <= r2 || pointTri2(q, a, b, c) <= r2 || segSeg2(p, q, a, b) <= r2 || segSeg2(p, q, b, c) <= r2 || segSeg2(p, q, c, a) <= r2 || through(p, q, a, b, c);
}

function gridOf(m: Mesh, reach: number): Grid {
  const had = m.grids.get(reach);
  if (had) return had;
  const nt = m.tris.length / 3;
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.verts.length; i += 3)
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], m.verts[i + k] - reach);
      hi[k] = Math.max(hi[k], m.verts[i + k] + reach);
    }
  const volume = (hi[0] - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2]);
  const cell = Math.max(reach * 2, Math.cbrt(volume / Math.max(1, nt)) * 2);
  const dims = [0, 1, 2].map((k) => Math.max(1, Math.ceil((hi[k] - lo[k]) / cell)));
  const grid: Grid = { lo, cell, dims, cells: new Map() };
  for (let t = 0; t < nt; t++) {
    const [a, b, c] = [corner(m, t, 0), corner(m, t, 1), corner(m, t, 2)];
    const r = [0, 1, 2].map((k) => span(grid, Math.min(a[k], b[k], c[k]) - reach, Math.max(a[k], b[k], c[k]) + reach, k));
    for (let i = r[0][0]; i <= r[0][1]; i++)
      for (let j = r[1][0]; j <= r[1][1]; j++)
        for (let k = r[2][0]; k <= r[2][1]; k++) {
          const key = cellAt(grid, i, j, k);
          const list = grid.cells.get(key);
          if (list) list.push(t);
          else grid.cells.set(key, [t]);
        }
  }
  m.grids.set(reach, grid);
  return grid;
}
const corner = (m: Mesh, t: number, k: number): Vec3 => {
  const i = 3 * m.tris[3 * t + k];
  return [m.verts[i], m.verts[i + 1], m.verts[i + 2]];
};
const span = (g: Grid, a: number, b: number, k: number): [number, number] => [Math.max(0, Math.floor((a - g.lo[k]) / g.cell)), Math.min(g.dims[k] - 1, Math.floor((b - g.lo[k]) / g.cell))];
const cellAt = (g: Grid, i: number, j: number, k: number) => (i * g.dims[1] + j) * g.dims[2] + k;

/** (A segment whose box spans more cells than this is taken to be near every face: looking would cost more.) */
const MOST_CELLS = 200000;

/**
 * For each segment, the faces of the body (their places in its own order of faces) it may cross: those whose
 * triangles come within `reach` of it, and those with none. `deflection`: how far from its face a triangle may
 * be (`reach` must be well over it). Null: the body couldn't be cut into triangles (or not one face to a group).
 */
export function facesNear(s: Shape3D, faceCount: number, segs: { a: Vec3; b: Vec3 }[], deflection: number, reach: number): number[][] | null {
  const m = meshOf(s, deflection);
  if (!m || (faceCount >= 0 && m.faces !== faceCount)) return null;
  const nt = m.tris.length / 3;
  const out: number[][] = segs.map(() => [...m.bare]);
  if (!nt) return out;
  const grid = gridOf(m, reach);
  const r2 = reach * reach;
  const every = Array.from({ length: m.faces }, (_, f) => f);
  const tried = new Uint32Array(nt);
  segs.forEach((g, n) => {
    const stamp = n + 1;
    const r = [0, 1, 2].map((k) => span(grid, Math.min(g.a[k], g.b[k]), Math.max(g.a[k], g.b[k]), k));
    if ((r[0][1] - r[0][0] + 1) * (r[1][1] - r[1][0] + 1) * (r[2][1] - r[2][0] + 1) > MOST_CELLS) {
      out[n] = every;
      return;
    }
    const found = new Set<number>(m.bare);
    for (let i = r[0][0]; i <= r[0][1]; i++)
      for (let j = r[1][0]; j <= r[1][1]; j++)
        for (let k = r[2][0]; k <= r[2][1]; k++)
          for (const t of grid.cells.get(cellAt(grid, i, j, k)) ?? []) {
            const f = m.faceOf[t];
            if (tried[t] === stamp || found.has(f)) continue;
            tried[t] = stamp;
            if (nearTri(g.a, g.b, corner(m, t, 0), corner(m, t, 1), corner(m, t, 2), r2)) found.add(f);
          }
    out[n] = [...found].sort((x, y) => x - y);
  });
  return out;
}

/** Each face's area by its triangles, the body cut `deflection` fine as the checks cut it (for the tests). Null: it couldn't be. */
export function meshFaceAreas(s: Shape3D, deflection: number): number[] | null {
  const m = meshOf(s, deflection);
  if (!m) return null;
  const areas = new Array<number>(m.faces).fill(0);
  for (let t = 0; t < m.tris.length / 3; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => corner(m, t, k));
    const [u, v] = [sub(b, a), sub(c, a)];
    areas[m.faceOf[t]] += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
  }
  return areas;
}

/** Has the body been cut into triangles this fine already (or tried, and couldn't be)? */
export function meshMade(s: Shape3D, deflection: number): boolean {
  return made.get(s.wrapped as object)?.has(deflection) ?? false;
}

/**
 * Which of the points are further than `d` from every face of the body, told by its triangles (cut `deflection` fine
 * before - see meshMade): true where they all stay more than `d + margin` away, false where one comes within
 * `d - margin`, null where that can't be told so (`margin` must be well over `deflection`). Null: not cut so.
 */
export function farFrom(s: Shape3D, deflection: number, points: Vec3[], d: number, margin: number): (boolean | null)[] | null {
  const m = made.get(s.wrapped as object)?.get(deflection);
  if (!m) return null;
  const nt = m.tris.length / 3;
  if (!nt || m.bare.length) return points.map(() => null);
  // (Any grid finds every triangle near a point: each is in every cell its box touches. The one facesNear made.)
  const grid = gridOf(m, margin);
  const [lo2, hi2] = [Math.max(0, d - margin) ** 2, (d + margin) ** 2];
  return points.map((q) => {
    const r = [0, 1, 2].map((k) => span(grid, q[k] - d - margin, q[k] + d + margin, k));
    if ((r[0][1] - r[0][0] + 1) * (r[1][1] - r[1][0] + 1) * (r[2][1] - r[2][0] + 1) > MOST_CELLS) return null;
    let least = Infinity;
    const seen = new Set<number>();
    for (let i = r[0][0]; i <= r[0][1]; i++)
      for (let j = r[1][0]; j <= r[1][1]; j++)
        for (let k = r[2][0]; k <= r[2][1]; k++)
          for (const t of grid.cells.get(cellAt(grid, i, j, k)) ?? []) {
            if (seen.has(t)) continue;
            seen.add(t);
            least = Math.min(least, pointTri2(q, corner(m, t, 0), corner(m, t, 1), corner(m, t, 2)));
            if (least < lo2) return false;
          }
    // (The cells looked at hold every triangle that comes within `d + margin`: past the grid's sides there are none.)
    return least > hi2 ? true : null;
  });
}

/** Which of the points are further than `reach` from every face of the body (by its triangles, as facesNear). Null: not cut into triangles. */
export function clearOf(s: Shape3D, deflection: number, points: Vec3[], reach: number): boolean[] | null {
  const near = facesNear(s, -1, points.map((p) => ({ a: p, b: p })), deflection, reach);
  return near && near.map((fs) => !fs.length);
}
