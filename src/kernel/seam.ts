// A round face's seam taken out of the way of a round or a bevel.
//
// A cylinder, a cone or a ball is one face that meets itself along a line: its seam. The kernel's rounds and bevels
// fail on an edge that ends on that line - they throw, or hand back a body with half of it gone - at any size,
// where the same edge on the same shape with the seam a little further round takes them at once. (A boss standing
// half over a plate's side, its seam at the plate's side: the upright edge where it meets the side could not be
// rounded 0.5, nor its foot on the plate, nor the plate's top edge beside it bevelled; the same edges on the boss's
// other side could. A shaft's flat ending at the seam: the same.) Where the seam lies is no part of the shape - it
// is only where the face's own measuring starts - and nothing in the kernel moves it.
//
// So, for the edges about to be rounded: the body is cut in two through the round face's axis, well away from every
// corner of that face, and put together again with the face left in its two halves. Neither half goes all the way
// round, so neither has a seam: the line where the seam was is plain face. Every other face cut on the way is made
// whole again. The same shape, to the kernel's own measure; taken only if it comes out sound and the same volume.
import { plainVolume as measureVolume } from "./ocFree";
import { basicFaceExtrusion, cast, getOC, makePolygon, makeSolid, makeVertex, Vector, type Edge, type Face, type Shape3D } from "replicad";
import { openEdges, shapeValid, subShapes } from "./health";
import { buildersFreed } from "./release";
import { sizeOf } from "./faceEdit";
import type { Vec3 } from "../doc/types";

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const P = (v: { toTuple(): number[] }) => v.toTuple() as Vec3;
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

const ROUND = new Set(["CYLINDRE", "CONE", "SPHERE"]);

/**
 * A cone's frame, from points on its surface: where its axis is at the reference circle, the two ways across it
 * and the way along, the reference radius and the half angle. (This build of the kernel cannot hand a cone's own
 * over - its Cone() throws "unbound type gp_Cone" - so a seam on a countersink or a chamfer's cone failed.)
 * The surface is P(u, v) = O + (R + v sin a)(cos u X + sin u Y) + v cos a Z.
 */
export function coneFrame(ad: Any): { origin: Vec3; x: Vec3; y: Vec3; z: Vec3; r: number; semi: number } {
  const at = (u: number, v: number): Vec3 => {
    const p = ad.Value(u, v);
    try {
      return [p.X(), p.Y(), p.Z()];
    } finally {
      p.delete?.();
    }
  };
  const a = at(0, 0);
  const origin = mul(add(a, at(Math.PI, 0)), 0.5);
  const r = len(sub(a, origin));
  const x = mul(sub(a, origin), 1 / (r || 1));
  const yv = sub(at(Math.PI / 2, 0), origin);
  const y = mul(yv, 1 / (len(yv) || 1));
  const z = cross(x, y);
  const d = sub(at(0, 1), a);
  return { origin, x, y, z, r, semi: Math.atan2(dot(d, x), dot(d, z)) };
}

/** The edges of `now` that lie along one of `olds` (edges of a body it was made from): those edges, or what is left of them. */
export function edgesAlong(now: Shape3D, olds: Edge[], tol: number): Edge[] {
  const oc = getOC() as Any;
  return now.edges.filter((e) => {
    if (e.length <= tol * 100) return false;
    const pts = [0, 0.25, 0.5, 0.75, 1].map((k) => P(e.pointAt(k)));
    return olds.some((m) => pts.every((p) => away(oc, p, m) <= tol));
  });
}

/** How far a point is from an edge. */
function away(oc: Any, p: Vec3, e: Edge): number {
  const v = makeVertex(p);
  const d = new oc.BRepExtrema_DistShapeShape(v.wrapped, e.wrapped);
  try {
    return d.IsDone() ? d.Value() : Infinity;
  } finally {
    d.delete();
  }
}

type Cut = { origin: Vec3; normal: Vec3; x: Vec3; seams: Edge[] };

/** The plane through a round face's axis to cut by, clear of the face's corners - if one of `ends` is on its seam. */
function cutFor(oc: Any, body: Shape3D, fi: number, edgesOf: Edge[][], ends: Vec3[], tol: number): Cut | null {
  const f = body.faces[fi];
  const all = edgesOf[fi];
  // (On no other face: a piece of the seam left as the face's plain border - a boss half off a plate - is still
  // "closed on the face" to the kernel, and is no seam.)
  const seams = all.filter((e) => oc.BRep_Tool.IsClosed(e.wrapped, f.wrapped) && !edgesOf.some((es, i) => i !== fi && es.some((x) => x.isSame(e))));
  if (!seams.length) return null;
  // (Such a left-over piece counts as the seam does for where the edges end: a bevel that ends at its far end fails the same way.)
  const marked = all.filter((e) => oc.BRep_Tool.IsClosed(e.wrapped, f.wrapped));
  if (!ends.some((p) => marked.some((s) => away(oc, p, s) <= tol * 10))) return null;
  const ad = new oc.BRepAdaptor_Surface(f.wrapped, true);
  const cone = f.geomType === "CONE" ? coneFrame(ad) : null;
  const g = cone ? null : f.geomType === "CYLINDRE" ? ad.Cylinder() : ad.Sphere();
  const pos = g?.Position();
  const [loc, xd, yd] = pos ? [pos.Location(), pos.XDirection(), pos.YDirection()] : [null, null, null];
  try {
    const origin: Vec3 = cone ? cone.origin : [loc.X(), loc.Y(), loc.Z()];
    const x: Vec3 = cone ? cone.x : [xd.X(), xd.Y(), xd.Z()];
    const y: Vec3 = cone ? cone.y : [yd.X(), yd.Y(), yd.Z()];
    // Where round the axis the face's corners are, as the cut sees them: it passes both sides, so half a turn on is the same place.
    const at = all
      .filter((e) => !seams.includes(e))
      .flatMap((e) => [P(e.startPoint), P(e.endPoint)])
      .map((p) => sub(p, origin))
      .filter((v) => Math.hypot(dot(v, x), dot(v, y)) > tol)
      .map((v) => (Math.atan2(dot(v, y), dot(v, x)) + 2 * Math.PI) % Math.PI);
    // (The seam's own place too: the cut is not to run along it.)
    at.push(0);
    at.sort((a, b) => a - b);
    let best = { gap: -1, mid: Math.PI / 2 };
    for (let i = 0; i < at.length; i++) {
      const [a, b] = [at[i], i + 1 < at.length ? at[i + 1] : at[0] + Math.PI];
      if (b - a > best.gap) best = { gap: b - a, mid: (a + b) / 2 };
    }
    if (best.gap < 0.02) return null;
    const d = add(mul(x, Math.cos(best.mid)), mul(y, Math.sin(best.mid)));
    const axis = cross(x, y);
    return { origin, normal: cross(axis, d), x: d, seams };
  } finally {
    for (const o of [loc, xd, yd, pos, g, ad]) o?.delete?.();
  }
}

/** The body cut by the plane and put together again, the round faces left in halves along it. Null if it does not come out the same. */
/** The edges in closed rings, each in order (by the ends they share). Null if they do not close up. */
function rings(edges: Edge[], tol: number): Edge[][] | null {
  const near = (a: Vec3, b: Vec3) => len(sub(a, b)) <= tol;
  const left = [...edges];
  const out: Edge[][] = [];
  while (left.length) {
    const first = left.shift()!;
    const ring = [first];
    const from = P(first.startPoint);
    let end = P(first.endPoint);
    while (!near(end, from)) {
      const k = left.findIndex((e) => near(P(e.startPoint), end) || near(P(e.endPoint), end));
      if (k < 0) return null;
      const e = left.splice(k, 1)[0];
      end = near(P(e.startPoint), end) ? P(e.endPoint) : P(e.startPoint);
      ring.push(e);
    }
    out.push(ring);
  }
  return out;
}

/**
 * Two pieces of one round face, side by side along `shared`, made one face - on the same surface measured from the
 * far side, so that the line between them is nowhere near where it starts. (The kernel's own merging of faces
 * leaves two pieces apart that lie either side of a seam.)
 */
function oneFace(oc: Any, a: Face, b: Face, shared: Edge[], size: number): Face | null {
  const rest = [...a.edges, ...b.edges].filter((e) => !shared.some((x) => x.isSame(e)));
  const loops = rings(rest, size * 1e-5);
  if (!loops?.length) return null;
  const ad = new oc.BRepAdaptor_Surface(a.wrapped, true);
  const cone = a.geomType === "CONE" ? coneFrame(ad) : null;
  const g = cone ? null : a.geomType === "CYLINDRE" ? ad.Cylinder() : ad.Sphere();
  const pos = g?.Position();
  const ax = pos?.Axis();
  // (The same surface with its seam half a turn round: a cone's built again from its frame, X and Y turned over.)
  const coneAx = cone ? new oc.gp_Ax3(new oc.gp_Pnt(...cone.origin), new oc.gp_Dir(...cone.z), new oc.gp_Dir(...mul(cone.x, -1))) : null;
  try {
    g?.Rotate(ax, Math.PI);
    const surface = cone ? new oc.Geom_ConicalSurface(coneAx, cone.semi, cone.r) : a.geomType === "CYLINDRE" ? new oc.Geom_CylindricalSurface(g) : new oc.Geom_SphericalSurface(g);
    const wires = loops.map((ring) => {
      const mw = new oc.BRepBuilderAPI_MakeWire();
      try {
        for (const e of ring) mw.Add(e.wrapped);
        if (!mw.IsDone()) throw new Error("no wire");
        return mw.Wire();
      } finally {
        mw.delete();
      }
    });
    const maker = new oc.BRepBuilderAPI_MakeFace(surface, wires[0], true);
    try {
      for (const w of wires.slice(1)) maker.Add(w);
      if (!maker.IsDone()) return null;
      const fix = new oc.ShapeFix_Face(maker.Face());
      try {
        fix.SetPrecision(size * 1e-7);
        fix.Perform();
        fix.FixOrientation();
        const made = cast(fix.Face()) as Face;
        return made.geomType === a.geomType ? made : null;
      } finally {
        fix.delete();
      }
    } finally {
      maker.delete();
    }
  } finally {
    for (const o of [ax, pos, g, ad, coneAx]) o?.delete?.();
  }
}

function halved(oc: Any, body: Shape3D, plane: Cut, size: number): Shape3D | null {
  const L = size * 4 + len(sub(body.boundingBox.center as Vec3, plane.origin)) * 2 + 10;
  const y = cross(plane.normal, plane.x);
  const corner = (u: number, v: number): Vec3 => add(plane.origin, add(mul(plane.x, u * L), mul(y, v * L)));
  const sheet = makePolygon([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)]);
  // (Each side taken as what the body has in common with that half of space: a round face comes out of that with no
  // seam where it does not go all the way round. Cut in place by the kernel's splitter, the seam stayed, an edge.)
  const side = (way: number) => body.clone().intersect(basicFaceExtrusion(sheet.clone(), new Vector(mul(plane.normal, way * L))) as Shape3D, { simplify: false } as never) as Shape3D;
  const pieces = [side(1), side(-1)].filter((p) => subShapes(p, "SOLID").length > 0);
  if (pieces.length < 2) return null;
  let whole = pieces[0];
  for (const p of pieces.slice(1)) whole = whole.fuse(p, { simplify: false } as never) as Shape3D;
  // The seam is still there in the half it was in, a line between two pieces of the round face: made one.
  {
    const fs = whole.faces;
    const es = fs.map((f) => f.edges);
    const onSeam = (e: Edge) => plane.seams.some((s) => [P(e.startPoint), P(e.pointAt(0.5)), P(e.endPoint)].every((p) => away(oc, p, s) <= size * 1e-5));
    const gone = new Set<number>();
    const made: Face[] = [];
    for (let i = 0; i < fs.length; i++)
      for (let j = i + 1; j < fs.length; j++) {
        if (gone.has(i) || gone.has(j) || !ROUND.has(fs[i].geomType) || fs[i].geomType !== fs[j].geomType) continue;
        const shared = es[i].filter((e) => es[j].some((x) => x.isSame(e)) && onSeam(e));
        if (!shared.length) continue;
        const one = oneFace(oc, fs[i], fs[j], shared, size);
        if (!one) return null;
        gone.add(i).add(j);
        made.push(one);
      }
    // (Still a seam of one face - the cut did not part it: nothing gained.)
    if (!made.length) return null;
    whole = buildersFreed(() => makeSolid([...fs.filter((_, i) => !gone.has(i)).map((f) => f.clone()), ...made])) as unknown as Shape3D;
  }
  // Every face the cut went through made one again - but for the round ones: the lines it left on those stay.
  const inPlane = (p: Vec3) => Math.abs(dot(sub(p, plane.origin), plane.normal)) <= size * 1e-6;
  const faces = whole.faces;
  const edgesOf = faces.map((f) => f.edges);
  const keepers = whole.edges.filter((e) => {
    if (![P(e.startPoint), P(e.pointAt(0.5)), P(e.endPoint)].every(inPlane)) return false;
    const beside = faces.filter((_, i) => edgesOf[i].some((x) => x.isSame(e)));
    return beside.length === 2 && beside.every((f) => ROUND.has(f.geomType)) && beside[0].geomType === beside[1].geomType;
  });
  if (!keepers.length) return null;
  const u = new oc.ShapeUpgrade_UnifySameDomain(whole.wrapped, true, true, false);
  try {
    u.SetLinearTolerance(size * 1e-6);
    u.SetAngularTolerance(1e-6);
    for (const e of keepers) u.KeepShape(e.wrapped);
    u.Build();
    const made = cast(u.Shape()) as Shape3D;
    if (!shapeValid(made) || subShapes(made, "SOLID").length !== 1 || openEdges(made).length > 0) return null;
    const [v0, v1] = [measureVolume(body), measureVolume(made)];
    return Math.abs(v1 - v0) <= 1e-7 * Math.abs(v0) ? made : null;
  } finally {
    u.delete();
  }
}

/**
 * The body with no seam at the ends of `picked` (edges of the body), and the picked edges as they are on it - one
 * that the cut crossed, in its two pieces. Null where no seam is there, or it could not be done soundly.
 */
export function seamsAway(body: Shape3D, picked: Edge[]): { body: Shape3D; edges: Edge[] } | null {
  const oc = getOC() as Any;
  try {
    const size = sizeOf(body);
    const tol = size * 1e-6;
    // (An edge that closes on itself - a boss's whole rim - starts and ends on the seam by its nature, and the
    // kernel rounds it as it is: only edges with two ends count.)
    const ends = picked.flatMap((e) => [P(e.startPoint), P(e.endPoint)]).filter((_, i, all) => len(sub(all[i - (i % 2)], all[i - (i % 2) + 1])) > tol);
    let now = body;
    let done = 0;
    // (A face at a time, the body as it then is: at most a few - a round between two bosses.)
    for (let pass = 0; pass < 4; pass++) {
      const faces = now.faces;
      const edgesOf = faces.map((f) => f.edges);
      let cut: ReturnType<typeof cutFor> = null;
      for (let fi = 0; fi < faces.length && !cut; fi++) if (ROUND.has(faces[fi].geomType)) cut = cutFor(oc, now, fi, edgesOf, ends, tol);
      if (!cut) break;
      const next = halved(oc, now, cut, size);
      if (!next) break;
      now = next;
      done++;
    }
    if (!done) return null;
    // Each picked edge found again, whole or in its pieces: every edge that lies along one.
    const edges: Edge[] = [];
    for (const e of now.edges) {
      const pts = [P(e.startPoint), P(e.pointAt(0.5)), P(e.endPoint)];
      if (picked.some((m) => pts.every((p) => away(oc, p, m) <= tol * 10))) edges.push(e);
    }
    // (All of them still there: their lengths add up.)
    const total = (list: Edge[]) => list.reduce((s, e) => s + e.length, 0);
    if (Math.abs(total(edges) - total(picked)) > tol * 100 * Math.max(1, picked.length)) return null;
    return { body: now, edges };
  } catch {
    return null;
  }
}

/**
 * The picked edges and every edge that runs on smoothly from them: joined end to end with no turn between them (to
 * about 3 degrees), on a face the one before it is on, with a corner of its own (`cornered`). The kernel carries a
 * round or a bevel on along such edges itself only where the faces beside them meet smoothly as well; where they do
 * not, a round on one piece of the run has to stop at a corner that comes to nothing (a loft's top rim, where each
 * side meets the next in a corner that closes up at the top): it was refused at any size, or came out broken, where
 * the whole rim at once is made. Null: nothing runs on from them, or more than `most` edges would.
 */
export function smoothRun(body: Shape3D, picked: Edge[], cornered: (e: Edge) => boolean, most = 64): Edge[] | null {
  try {
    const tol = Math.max(1, sizeOf(body)) * 1e-6;
    const all = body.edges;
    // (Each edge's ends looked up once, the faces only once an edge is found to run on: most refusals have none.)
    const ends = all.map((x) => [P(x.startPoint), P(x.endPoint)] as const);
    let faceEdges: Edge[][] | null = null;
    // (Which faces an edge is on: found by the edge's hash - the same edge has the same hash - and then checked edge by
    // edge, the same faces in the same order as going through every face's edges. Going through them all took 5 of
    // the 13 ms of a look along a 16-sided tray's two rims, 64 edges.)
    let byHash: Map<number, number[]> | null = null;
    const facesOf = new Map<Edge, number[]>();
    const sides = (e: Edge) => {
      let got = facesOf.get(e);
      if (!got) {
        const fe = (faceEdges ??= body.faces.map((f) => f.edges));
        if (!byHash) {
          const index = (byHash = new Map<number, number[]>());
          fe.forEach((es, i) => {
            for (const x of es) {
              const h = x.hashCode;
              const at = index.get(h);
              if (!at) index.set(h, [i]);
              else if (at[at.length - 1] !== i) at.push(i);
            }
          });
        }
        facesOf.set(e, (got = (byHash.get(e.hashCode) ?? []).filter((i) => fe[i].some((x) => x.isSame(e)))));
      }
      return got;
    };
    const dir = (e: Edge, at: 0 | 1): Vec3 => {
      const t = P(e.tangentAt(at));
      const l = len(t);
      return l > 0 ? mul(t, 1 / l) : [0, 0, 0];
    };
    const run: number[] = [];
    all.forEach((e, i) => {
      if (picked.some((p) => p.isSame(e))) run.push(i);
    });
    if (run.length !== picked.length) return null;
    const inRun = new Set(run);
    let added = 0;
    for (let k = 0; k < run.length; k++) {
      const e = all[run[k]];
      for (const at of [0, 1] as const) {
        const p = ends[run[k]][at];
        let t: Vec3 | null = null;
        for (let j = 0; j < all.length; j++) {
          if (inRun.has(j)) continue;
          const end = len(sub(ends[j][0], p)) <= tol ? 0 : len(sub(ends[j][1], p)) <= tol ? 1 : -1;
          if (end < 0) continue;
          const x = all[j];
          if (x.length <= tol * 100 || Math.abs(dot((t ??= dir(e, at)), dir(x, end ? 1 : 0))) < 0.9986) continue;
          if (!sides(x).some((i) => sides(e).includes(i)) || !cornered(x)) continue;
          run.push(j);
          inRun.add(j);
          if (++added > most) return null;
        }
      }
    }
    return added ? run.map((i) => all[i]) : null;
  } catch {
    return null;
  }
}
