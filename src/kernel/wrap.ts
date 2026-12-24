// Sketches put onto a body's faces: Project as Edge (the curves drawn onto the
// faces they land on, the faces split along them) and Wrap & Emboss (a sketch's
// shapes wrapped round a round face, raised from it or sunk into it).

import { cast, draw, drawRectangle, getOC, makeCompound, makeLine, makeVertex, type Drawing, type Edge, type Face, type Shape3D } from "replicad";
import type { Vec3 } from "../doc/types";
import { add, cross, dist, dot, norm, scale, sub } from "../geom";
import { cylinderOf } from "./faceEdit";
import { measureVolume, quickVolume } from "./ocFree";
import { pinchedEdges, subShapes, validNow } from "./health";
import { coneFrame, coneUnroll, type ConeFrame } from "./coneUnroll";

const tup = (v: { toTuple(): number[] }) => v.toTuple() as Vec3;

type Src = { face: Face; normal: Vec3 }[];

/** A body's size: its bounding box's diagonal, and its middle. */
function sizeOf(body: Shape3D): { d: number; c: Vec3 } {
  const bb = body.boundingBox;
  const c = bb.center as unknown as number[];
  return { d: Math.hypot(bb.width, bb.height, bb.depth), c: [c[0], c[1], c[2]] };
}

/**
 * Project as Edge: curves (a sketch's outlines, or edges) drawn onto the body
 * along a direction, the faces split along them. Which of the lines found are
 * kept is `keep`'s to say (those seen from the sketch, those on one face).
 * Nothing else changes: the new edges are there to push, pull, fillet or
 * sketch from.
 */
export function imprint(body: Shape3D, curves: Edge[], dir: Vec3, keep: (e: Edge) => boolean, wider: ((e: Edge) => boolean)[] = [], exact = false): Shape3D {
  const oc = getOC();
  const { d: D, c: mid } = sizeOf(body);
  const n = norm(dir);
  const kept: Edge[] = [];
  const found: Edge[] = [];
  const progress = new oc.Message_ProgressRange();
  const sec = new oc.BRepAlgoAPI_Section();
  try {
    // Each curve swept both ways through the whole body: where those walls cross the body's faces.
    const walls = curves.map((e) => {
      const far = D + dist(tup(e.pointAt(0.5)), mid) + 1;
      const v = new oc.gp_Vec(n[0] * 2 * far, n[1] * 2 * far, n[2] * 2 * far);
      const pr = new oc.BRepPrimAPI_MakePrism(e.clone().translate(scale(n, -far)).wrapped, v, false, true);
      try {
        return cast(pr.Shape());
      } finally {
        pr.delete();
        v.delete();
      }
    });
    // (`exact`, in steps made from now on: the lines found fitted closely to the faces. Left rough, a circle drawn onto
    // a curved lid came out up to 0.2 mm off, its patch the wrong size, and Thicken would not take it.)
    if (exact) sec.Approximation(true);
    sec.Init1(body.wrapped);
    sec.Init2(makeCompound(walls as never).wrapped);
    sec.Build(progress);
    const cut = cast(sec.Shape());
    for (const e of "edges" in cut ? (cut.edges as Edge[]) : []) found.push(e);
    for (const e of found) if (keep(e)) kept.push(e);
  } finally {
    sec.delete();
    progress.delete();
  }
  // `wider`: more lines taken, one way after another, where those kept so far close no patch - they end in the middle
  // of a round face, where the body turns out of sight (a shape drawn wider than a round bar: its lines stop at the
  // bar's sides with nothing to join them). The first that leaves every line between two faces is the one.
  let sets = [kept, ...wider.map((w) => found.filter(w))];
  // (A line seen only in part and left out: those kept are not the whole of what is seen. A round face's own seam
  // then closed a patch that stopped at it, half of what the shape covers.)
  if (wider.length && sets[1].length > sets[0].length) sets = sets.slice(1);
  sets = sets.filter((s) => s.length);
  if (!sets.length) throw new Error("Nothing lands on the body's faces seen from there");
  let first: Shape3D | null = null;
  for (const [i, lines] of sets.entries()) {
    if (i && lines.length === sets[i - 1].length) continue;
    let out: Shape3D;
    try {
      out = splitFaces(body, lines.map((e) => e.clone()));
    } catch (err) {
      if (i === 0 && sets.length === 1) throw err;
      continue;
    }
    first ??= out;
    if (sets.length === 1 || (validNow(out.wrapped) && lines.every((e) => bordersTwo(out, e)))) return out;
  }
  if (!first) throw new Error("The faces couldn't be split along the sketch");
  return first;
}

/** Whether a line drawn on the body lies between two of its faces (it closes a patch), not inside one. */
function bordersTwo(body: Shape3D, e: Edge): boolean {
  const oc = getOC();
  const eps = Math.max(1e-4, sizeOf(body).d * 1e-5);
  const at = makeVertex(tup(e.pointAt(0.5)));
  let n = 0;
  try {
    for (const F of (body as unknown as { faces: Face[] }).faces) {
      const ds = new oc.BRepExtrema_DistShapeShape(at.wrapped, F.wrapped);
      try {
        if (ds.IsDone() && ds.Value() < eps && ++n >= 2) return true;
      } finally {
        ds.delete();
      }
    }
    return false;
  } finally {
    at.delete();
  }
}

/** The lines seen from a sketch's plane (through o, square to n): not on the far side, nor behind other faces. */
export function seenFrom(body: Shape3D, o: Vec3, n: Vec3, anyPart = false): (e: Edge) => boolean {
  const eps = Math.max(1e-4, sizeOf(body).d * 1e-5);
  // (`anyPart`: a line seen anywhere along it is kept whole. A shape drawn wider than a round bar lands on it as a
  // ring all round, one edge whose middle may be on the far side: by its middle alone nothing landed at all.)
  return (e) => (anyPart ? [0.5, 0.1, 0.3, 0.7, 0.9] : [0.5]).some((t) => seen(e, o, norm(n), body, eps, t));
}

/** The lines on one face. */
export function onFace(body: Shape3D, F: Face): (e: Edge) => boolean {
  const oc = getOC();
  const eps = Math.max(1e-4, sizeOf(body).d * 1e-5);
  return (e) => {
    const ds = new oc.BRepExtrema_DistShapeShape(makeVertex(tup(e.pointAt(0.5))).wrapped, F.wrapped);
    try {
      return ds.IsDone() && ds.Value() < eps;
    } finally {
      ds.delete();
    }
  };
}

/**
 * Whether an edge is seen from the sketch's plane: nothing of the body between
 * them along the normal (a step just off the edge towards the plane is in the
 * open, and so is the way on to the plane).
 */
function seen(e: Edge, o: Vec3, n: Vec3, body: Shape3D, eps: number, t = 0.5): boolean {
  const oc = getOC();
  const pm = tup(e.pointAt(t));
  const h = dot(sub(pm, o), n);
  if (Math.abs(h) < 2 * eps) return true;
  const sg = Math.sign(h);
  const q = sub(pm, scale(n, sg * eps));
  const pp = sub(pm, scale(n, h - sg * eps));
  const seg = makeLine(q, pp);
  const ds = new oc.BRepExtrema_DistShapeShape(seg.wrapped, body.wrapped);
  try {
    if (!(ds.IsDone() && ds.Value() > eps * 0.05)) return false;
  } finally {
    ds.delete();
  }
  // Run all the way inside the body, it's hidden too: the distance measured is
  // to the faces round it, not 0 (a circle drawn on a block's top went through
  // onto its bottom). Its middle inside, then.
  // (Asked of each solid: of the body as a whole - a compound once a hole or a rounding has been made in it - the
  // kernel never says "inside", and a circle drawn on a plate's top went through onto its bottom.)
  const mid = makeVertex(scale(add(q, pp), 0.5));
  try {
    for (const solid of subShapes(body, "SOLID")) {
      const at = new oc.BRepExtrema_DistShapeShape();
      try {
        at.LoadS1(solid);
        at.LoadS2(mid.wrapped);
        at.Perform();
        if (at.IsDone() && at.InnerSolution()) return false;
      } finally {
        at.delete();
      }
    }
    return true;
  } finally {
    mid.delete();
  }
}

/** The body's faces split along edges lying on them (one solid still). */
function splitFaces(body: Shape3D, edges: Edge[]): Shape3D {
  const oc = getOC();
  const sp = new oc.BRepAlgoAPI_Splitter();
  const args = new oc.NCollection_List_TopoDS_Shape();
  const tools = new oc.NCollection_List_TopoDS_Shape();
  const progress = new oc.Message_ProgressRange();
  try {
    args.Append(body.wrapped);
    tools.Append(makeCompound(edges).wrapped);
    sp.SetArguments(args);
    sp.SetTools(tools);
    sp.Build(progress);
    if (!sp.IsDone()) throw new Error("The faces couldn't be split along the sketch");
    const out = cast(sp.Shape()) as Shape3D;
    const solids = out.constructor.name === "Solid" ? [out] : ((out as unknown as { solids?: Shape3D[] }).solids ?? []);
    if (solids.length !== 1) throw new Error("The faces couldn't be split along the sketch");
    return solids[0];
  } finally {
    sp.delete();
    args.delete();
    tools.delete();
    progress.delete();
  }
}

/**
 * Wrap & Emboss: the sketch's shapes wrapped round a round face, lengths kept
 * (a line along the sketch goes as far round the face), then raised from it
 * (height > 0) or sunk into it (height < 0) square to the face. The sketch is
 * on a plane along the face's axis (touching it, or anywhere beside it): where
 * the plane is nearest the axis is where the wrap starts from.
 */
export function wrapOnto(body: Shape3D, round: Face, src: Src, height: number, band = false, rel = false): Shape3D {
  if (Math.abs(height) < 1e-6) throw new Error("Height is zero");
  if (round.geomType === "CONE") return wrapOntoCone(body, round, src, height);
  const cy = cylinderOf(round);
  if (!cy) throw new Error("Wrap goes on a round face (a cylinder)");
  // (Towards the axis as far as it or past it: the shape squeezed to nothing there - a broken body, or none at all.)
  if (Math.sign(height) * cy.s < 0 && Math.abs(height) >= cy.r * (1 - 1e-6)) throw new Error(`Sunk ${Math.abs(height)} into a round face ${cy.r.toFixed(2).replace(/\.?0+$/, "")} in radius: make it less deep than that`);
  const oc = getOC();
  const ad = new oc.BRepAdaptor_Surface(round.wrapped, true);
  const cyl = ad.Cylinder();
  const pos = cyl.Position();
  const Loc: Vec3 = [pos.Location().X(), pos.Location().Y(), pos.Location().Z()];
  const X = norm([pos.XDirection().X(), pos.XDirection().Y(), pos.XDirection().Z()]);
  const Z = norm([pos.Direction().X(), pos.Direction().Y(), pos.Direction().Z()]);
  const r = cyl.Radius();
  ad.delete();
  // The way the face's U goes round (replicad turns a left-handed one round).
  const Y = cross(Z, X);
  const n = norm(src[0].normal);
  if (Math.abs(dot(n, Z)) > 1e-6) throw new Error("Draw the sketch on a plane along the round face's axis");
  const o = tup(src[0].face.center);
  // The plane's nearest point to the axis: where the wrap starts.
  let R0 = sub(o, Loc);
  R0 = sub(R0, scale(Z, dot(R0, Z)));
  // (Straight out from the axis to the plane, along its normal: not towards
  // the first shape, or a word centred on a mug's far side came out started
  // from its first letter's place, a quarter of the way round.)
  const side = dot(R0, n);
  // (A plane through the axis: out along its normal too. Taken towards the shape's middle, the way round lay along
  // the normal, and every shape not across the axis came to nothing: "This object has been deleted".)
  if (Math.abs(side) > 1e-9) R0 = scale(n, Math.sign(side));
  else R0 = n;
  R0 = norm(R0);
  const T = cross(Z, R0);
  const theta0 = (Math.atan2(dot(R0, Y), dot(R0, X)) + 2 * Math.PI) % (2 * Math.PI);
  // Seen from outside the face, as it can only be read: a sketch facing in
  // towards the axis (drawn on a plane through the far side, looking out from
  // inside) is turned round, or its letters came out back to front.
  const across = dot(n, R0) < 0 ? -1 : 1;
  const map = (p: Vec3): [number, number] => [r * theta0 + across * dot(sub(p, Loc), T), dot(sub(p, Loc), Z)];

  // How far the round face goes along its axis: a shape wholly past either end is refused. (It was raised as a ring
  // standing in the air off the end, a second piece, or sunk to nothing, with no word.)
  const ends = (round.edges as Edge[]).flatMap((e) => [0, 0.5, 1].map((t) => dot(sub(tup(e.pointAt(t)), Loc), Z)));
  const [zLo, zHi] = [Math.min(...ends), Math.max(...ends)];
  const solids: Shape3D[] = [];
  for (const { face } of src) {
    const zs = [face.clone().outerWire()].flatMap((w) => chain(w.edges as Edge[])).flatMap((e) => [0, 0.5, 1].map((t) => map(e.at(t))[1]));
    if (Math.min(...zs) >= zHi - 1e-6 || Math.max(...zs) <= zLo + 1e-6) throw new Error("A shape of the sketch is off the round face, past its end: move it onto the face");
    const loops = [face.clone().outerWire(), ...face.clone().innerWires()].map((w) => chain(w.edges as Edge[]));
    const all = loops.flat().flatMap((e) => [0, 0.5, 1].map((t) => map(e.at(t))[0]));
    const [lo, hi] = [Math.min(...all), Math.max(...all)];
    // (`band`, in steps made from now on: a sketch the way round long, to a thousandth of a mm, closes into a band.
    // It was refused as longer than the way round; a hair shorter, its ends a hair apart, it made an unsound body,
    // or nothing at all with no word.)
    // (`rel`, in steps made from now on: to a hair that goes by the way round too, as a thousandth of a mm does round a
    // face 20 mm across. On a big drum, 2 m across, a sketch short by a hundredth of a mm left a slit down the band.)
    const C = 2 * Math.PI * r;
    const whole = band && Math.abs(hi - lo - C) <= (rel ? Math.max(1e-3, C * 1.6e-5) : 1e-3);
    if (hi - lo > C - 1e-6 && !whole) throw new Error("The sketch is longer than the way round the face");
    const shift = lo < 0 ? C : 0;
    // (A whole band: its length made the way round exactly, so its two ends meet.)
    const k = whole ? C / (hi - lo) : 1;
    const m = (p: Vec3): [number, number] => {
      const q = map(p);
      return [whole ? lo + shift + (q[0] - lo) * k : q[0] + shift, q[1]];
    };
    const drawings = loops.map((loop) => loopDrawing(loop, m));
    let dr = drawings[0];
    for (const h of drawings.slice(1)) dr = dr.cut(h);
    // A whole band in two halves, each half the way round, joined: wrapped in one piece its ends met in slivers.
    const zl = Math.min(...loops.flat().flatMap((e) => [0, 0.5, 1].map((t) => map(e.at(t))[1])));
    const zh = Math.max(...loops.flat().flatMap((e) => [0, 0.5, 1].map((t) => map(e.at(t))[1])));
    const half = (a: number) => drawRectangle(C / 2, zh - zl + 2).translate(a + C / 4, (zl + zh) / 2);
    const parts = whole ? [dr.intersect(half(lo + shift)), dr.intersect(half(lo + shift + C / 2))] : [dr];
    const made = parts.map((d) => {
      const sk = d.sketchOnFace(round, "original") as unknown as { faces?: () => Face; face?: () => Face };
      return thicken(sk.faces ? sk.faces() : sk.face!(), height, cy);
    });
    solids.push(made.length > 1 ? (made[0].fuse(made[1]) as Shape3D) : made[0]);
  }
  return shapesOnto(body, solids, height);
}

/** The wrapped shapes made solid, raised from the body (height > 0) or sunk into it - checked to have done just that. */
function shapesOnto(body: Shape3D, solids: Shape3D[], height: number): Shape3D {
  const onto = (from: Shape3D, list: Shape3D[]) => {
    let out = from;
    for (const s of list) {
      const join = (o?: { simplify: false }) => (height > 0 ? out.fuse(s, o) : out.cut(s, o)) as Shape3D;
      let next = join();
      // Tidied, the joined body can come out unsound: two edges on a round face made one across its seam (a band
      // round a hollowed vase). Drawing it then never finished. Left untidied, it is sound.
      if (!validNow(next.wrapped)) {
        const plain = join({ simplify: false });
        if (validNow(plain.wrapped)) next = plain;
      }
      out = next;
    }
    return out;
  };
  const out = onto(body, solids);
  // Raised, the body only grows, by no more than the shapes; sunk, it only shrinks. Shapes that run round onto each
  // other (big letters, longer together than the way round) were joined one by one, and the body came out as the
  // last letter alone, with no word: joined to each other first, then to the body.
  const vb = Math.abs(quickVolume(body));
  const vs = solids.reduce((t, s) => t + Math.abs(quickVolume(s)), 0);
  const fits = (r: Shape3D) => {
    const v = quickVolume(r);
    // (As loose as the quick measure needs: what this catches is off by about the shapes, or the whole body.)
    const tol = Math.min(vb, vs) * 0.6 + (vb + vs) * 0.005;
    return Number.isFinite(v) && (height > 0 ? v >= vb - tol && v <= vb + vs + tol : v <= vb + tol && v >= vb - vs - tol);
  };
  // (A sound body is kept sound: letters of one size, running past the face's rim, made a body of two
  // shells pinched together, or edges where three faces meet, with no word.)
  const pinched0 = pinchedEdges(body);
  const sound = (r: Shape3D) => !validNow(body.wrapped) || (validNow(r.wrapped) && pinchedEdges(r) <= pinched0);
  if (fits(out) && sound(out)) return out;
  if (solids.length > 1) {
    const whole = solids.slice(1).reduce((u, s) => u.fuse(s) as Shape3D, solids[0]);
    const again = onto(body, [whole]);
    if (fits(again) && sound(again)) return again;
  }
  if (!fits(out)) throw new Error(`The shapes could not be ${height > 0 ? "raised from" : "sunk into"} the round face: they run round onto each other - make them smaller, or fewer`);
  throw new Error(`The shapes could not be ${height > 0 ? "raised from" : "sunk into"} the round face cleanly - move them a little, or change their size`);
}

/** The cone's unrolling for a sketch (coneUnroll.ts), with which way the face's material lies (`s`). */
export function coneMap(round: Face, src: Src): { map: (p: Vec3) => [number, number]; uv: (x: number, y: number) => [number, number]; s: number; zMid: number } {
  const oc = getOC();
  const ad = new oc.BRepAdaptor_Surface(round.wrapped, true);
  let f: ConeFrame;
  try {
    f = coneFrame((u, v) => {
      const p = ad.EvalD0(u, v);
      try {
        return [p.X(), p.Y(), p.Z()];
      } finally {
        p.delete();
      }
    });
  } finally {
    ad.delete();
  }
  const c = coneUnroll(f, src[0].normal, tup(src[0].face.center));
  // The sketch's middle height.
  const zs = src.flatMap(({ face }) => [face.clone().outerWire(), ...face.clone().innerWires()]).flatMap((w) => chain(w.edges as Edge[])).flatMap((e) => [0, 0.5, 1].map((t) => c.map(e.at(t))[1]));
  const zMid = (Math.min(...zs) + Math.max(...zs)) / 2;
  // Normals out from the axis: a raised cone (a boss), else a hollow one.
  const mid = tup(round.pointOnSurface(0.5, 0.5));
  const radial = sub(sub(mid, f.loc), scale(f.z, dot(sub(mid, f.loc), f.z)));
  const s = dot(tup(round.normalAt(mid)), radial) > 0 ? 1 : -1;
  return { map: c.map, uv: c.uvAt(zMid), s, zMid };
}

/** Wrap & Emboss on a cone: the sketch's shapes laid on it as it unrolls (lengths kept), raised or sunk square to it. */
function wrapOntoCone(body: Shape3D, round: Face, src: Src, height: number): Shape3D {
  const cm = coneMap(round, src);
  const b = round.UVBounds;
  const solids: Shape3D[] = [];
  for (const { face } of src) {
    const loops = [face.clone().outerWire(), ...face.clone().innerWires()].map((w) => chain(w.edges as Edge[]));
    const m0 = (p: Vec3): [number, number] => { const q = cm.map(p); return cm.uv(q[0], q[1] - cm.zMid); };
    const us = loops.flat().flatMap((e) => [0, 0.25, 0.5, 0.75, 1].map((t) => m0(e.at(t))[0]));
    const vs = loops.flat().flatMap((e) => [0, 0.25, 0.5, 0.75, 1].map((t) => m0(e.at(t))[1]));
    if (Math.max(...us) - Math.min(...us) > 2 * Math.PI - 1e-6) throw new Error("The sketch is longer than the way round the cone");
    if (Math.min(...vs) >= b.vMax - 1e-6 || Math.max(...vs) <= b.vMin + 1e-6) throw new Error("A shape of the sketch is off the cone, past its end: move it onto the face");
    // (Turned whole turns so it lies in the face's own range round: a shape across the seam stays one piece.)
    const um = (Math.min(...us) + Math.max(...us)) / 2;
    const turn = 2 * Math.PI * Math.floor((um - b.uMin) / (2 * Math.PI));
    const m = (p: Vec3): [number, number] => { const q = m0(p); return [q[0] - turn, q[1]]; };
    const drawings = loops.map((loop) => loopDrawing(loop, m, true));
    let dr = drawings[0];
    for (const h of drawings.slice(1)) dr = dr.cut(h);
    const sk = dr.sketchOnFace(round, "native") as unknown as { faces?: () => Face; face?: () => Face };
    solids.push(thicken(sk.faces ? sk.faces() : sk.face!(), height, { s: cm.s }));
  }
  return shapesOnto(body, solids, height);
}

type Run = { at: (t: number) => Vec3; kind: string };

/** A wire's edges one after another, each the way the loop goes. */
function chain(edges: Edge[]): Run[] {
  const left = edges.map((e) => ({ e, a: tup(e.startPoint), b: tup(e.endPoint) }));
  const out: Run[] = [];
  let end: Vec3 | null = null;
  while (left.length) {
    let i = 0;
    let flip = false;
    if (end) {
      let best = Infinity;
      left.forEach((x, k) => {
        const [da, db] = [dist(x.a, end!), dist(x.b, end!)];
        if (da < best) [best, i, flip] = [da, k, false];
        if (db < best) [best, i, flip] = [db, k, true];
      });
    }
    const { e, a, b } = left.splice(i, 1)[0];
    const at = (t: number) => tup(e.pointAt(flip ? 1 - t : t));
    out.push({ at, kind: e.geomType });
    end = flip ? a : b;
  }
  return out;
}

/** A loop in the unrolled face (lengths round it, heights along it): lines stay lines. */
function loopDrawing(loop: Run[], m: (p: Vec3) => [number, number], bent = false): Drawing {
  let pen = draw(m(loop[0].at(0)));
  for (const run of loop) {
    // (`bent`: lines too come out curved - on a cone's unrolled face a straight line is no straight line round it.)
    if (run.kind === "LINE" && !bent) pen = pen.lineTo(m(run.at(1)));
    else {
      // Any curve (a circle, an ellipse, a spline, a letter's outline): smooth pieces through its points, each
      // leaving and arriving the way the curve goes there. (Straight pieces between 32 of its points made an ellipse a
      // 32-sided shape, 0.6% smaller than it is. A circle drawn as arcs came out 0.2% too big, and across the round
      // face's seam on a big cylinder 15% too big raised, 29% too small sunk.)
      const n = 16;
      const way = (t: number): [number, number] => {
        const [a, b] = [Math.max(0, t - 1e-4), Math.min(1, t + 1e-4)];
        const [p, q] = [m(run.at(a)), m(run.at(b))];
        return [(q[0] - p[0]) / (b - a), (q[1] - p[1]) / (b - a)];
      };
      for (let k = 0; k < n; k++) {
        const [t0, t1] = [k / n, (k + 1) / n];
        const [p0, p1, w0, w1] = [m(run.at(t0)), m(run.at(t1)), way(t0), way(t1)];
        const h = (t1 - t0) / 3;
        pen = pen.cubicBezierCurveTo(p1, [p0[0] + w0[0] * h, p0[1] + w0[1] * h], [p1[0] - w1[0] * h, p1[1] - w1[1] * h]);
      }
    }
  }
  return pen.close();
}

/** A face on the round face made solid: `height` out from it (away from the material) or into it. */
function thicken(face: Face, height: number, cy: { s: number }): Shape3D {
  const oc = getOC();
  // Away from the axis on a boss raised, or a hole sunk; towards it otherwise.
  const want = Math.sign(height) * cy.s;
  const make = (k: number): Shape3D | null => {
    const th = new oc.BRepOffsetAPI_MakeThickSolid();
    try {
      th.MakeThickSolidBySimple(face.wrapped, k);
      if (!th.IsDone()) return null;
      let s = cast(th.Shape()) as Shape3D;
      if (quickVolume(s) < 0) s = cast(s.wrapped.Reversed()) as Shape3D;
      return s;
    } catch {
      return null;
    } finally {
      th.delete();
    }
  };
  // Made both ways: the one away from the axis is the bigger (it lies further out). (Not
  // told by its centre of mass: a slab bent round an arc has that nearer the axis than it is.)
  const both = [make(Math.abs(height)), make(-Math.abs(height))];
  if (both[0] && both[1]) {
    const [a, b] = both.map((s) => measureVolume(s!));
    const outer = a > b ? both[0] : both[1];
    const inner = a > b ? both[1] : both[0];
    return want > 0 ? outer! : inner!;
  }
  throw new Error("The wrapped shape couldn't be made solid");
}
