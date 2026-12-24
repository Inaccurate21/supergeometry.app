// An .f3d file's timeline made our own steps (pure: no app, no kernel).
//
// A design whose every step we have the same of - its sketches, extrusions (new body, join, cut, intersect; a
// distance one way or both, or through everything) and constant fillets - comes in as those steps, its sizes driven
// by the file's parameters where their formulas name them. Whether the steps build the file's bodies is checked
// after, by the app (io/insert.ts): built, each body has to come out as the file has it, else the file's exact
// bodies come in instead. Any step we have nothing the same of, and the design comes in as exact bodies: `refused`
// says which.

import type { AxisRef, EdgeRef, FaceRef, Feature, HoleFrom, PathRef, PlaneDef, RegionRef, Vec3 } from "../doc/types";
import { distanceFrom } from "../doc/holeSizes";
import { arrangement, regionRef } from "../sketch/regions";
import { evalPrim } from "../sketch/curves";
import { formulaOf, parameterTable, variablesFor, type F3dParam, type F3dParameters, type MadeSketch } from "./f3dSketch";
import type { Variable } from "../doc/types";

/** An edge as the reader names it: its ends, its middle and its length (cm). */
interface F3dEdgeJson {
  kind?: string;
  start_point?: number[];
  end_point?: number[];
  mid_point?: number[];
  length?: number;
}

/** A straight edge of the file as ours on `body` (mm): its ends too. Null: not an edge, or not straight. */
function straightEdge(e: F3dEdgeJson, body: string): { edge: EdgeRef; a: Vec3; b: Vec3 } | null {
  const [a, b, m] = [e.start_point, e.end_point, e.mid_point];
  if (e.kind !== "edge" || a?.length !== 3 || b?.length !== 3 || m?.length !== 3 || typeof e.length !== "number") return null;
  const A = a.map((v) => v * 10) as Vec3, B = b.map((v) => v * 10) as Vec3;
  const l = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
  if (!(l > 1e-6) || Math.abs(l - e.length * 10) > 1e-4 * Math.max(1, l)) return null;
  return { edge: { body, mid: m.map((v) => v * 10) as Vec3, dir: [(B[0] - A[0]) / l, (B[1] - A[1]) / l, (B[2] - A[2]) / l], length: l }, a: A, b: B };
}

/** A timeline step as the reader gives it (the design's dump: cm, radians). */
export interface F3dStepJson {
  index?: number;
  name?: string;
  objectType?: string;
  detail?: Record<string, unknown>;
  _f3d?: { extrude?: { direction?: number; direction_vector?: number[] } };
}

/** The faces of the bodies `features` build that each spot (mm) is on, facing its way: the kernel's "facesAt". */
export type FacesAt = (features: Feature[], spots: { at: Vec3; normal: Vec3 }[]) => Promise<(FaceRef | null)[]>;

/** A body as a step names it: the step that made it (its timeline index) and which of them, or points on it. */
interface F3dBodyRef {
  kind?: string;
  _f3d?: { producer?: number; body_index?: number; edge_points?: number[][] };
}
/** A face as a step names it: a point on it and the way it faces there (cm). */
interface F3dFaceRef {
  kind?: string;
  point_on_face?: number[];
  normal_at_point?: number[];
}

export interface MadeSteps {
  /** The steps, sketches first where the timeline has them: ids from `newId`. */
  steps: Feature[];
  /** The sketches hidden in the file (their steps' ids). */
  hidden: string[];
  variables: Variable[];
  /** Steps after the timeline's marker (rolled back: not in the file's bodies), left out. */
  later: number;
}

const CM = 10;
/** Steps that change nothing a body is made of: a construction plane (the sketches on it stand where it put them). */
const NOTHING = new Set(["ConstructionPlane", "ConstructionAxis", "ConstructionPoint"]);

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** A turn (3×3, rows) as an axis through the origin and degrees about it; null for none. */
export function rotationOf(R: number[][]): { axis: Vec3; angle: number } | null {
  const c = Math.max(-1, Math.min(1, (R[0][0] + R[1][1] + R[2][2] - 1) / 2));
  const t = Math.acos(c);
  if (t < 1e-9) return null;
  let axis: number[];
  if (Math.PI - t < 1e-6) {
    // (Half a turn: the axis from R + I, its longest column.)
    const k = [0, 1, 2].reduce((a, b) => (R[b][b] > R[a][a] ? b : a), 0);
    axis = [0, 1, 2].map((i) => (R[i][k] + (i === k ? 1 : 0)) / 2);
  } else axis = [R[2][1] - R[1][2], R[0][2] - R[2][0], R[1][0] - R[0][1]];
  const l = Math.hypot(axis[0], axis[1], axis[2]);
  return { axis: axis.map((v) => v / l) as Vec3, angle: (t * 180) / Math.PI };
}

/**
 * The design's timeline as our steps, or why not (the first step we have nothing the same of). `sketches`: the
 * design's sketches made ours (io/f3dSketch.ts, each with its timeline index).
 */
export async function makeF3dSteps(sketches: MadeSketch[], steps: F3dStepJson[], parameters: F3dParameters | null | undefined, newId: (type: string) => string, facesAt?: FacesAt): Promise<MadeSteps | { refused: string }> {
  const { names } = parameterTable(parameters);
  const known = (n: string) => names.has(n);
  const out: { at: number; f: Feature }[] = [];
  const hidden: string[] = [];
  const exprs: string[] = [];
  const byIndex = new Map<number, { id: string; sketch: MadeSketch }>();
  for (const s of sketches) {
    const id = newId("sketch");
    if (typeof s.index === "number") byIndex.set(s.index, { id, sketch: s });
    out.push({ at: s.index ?? -1, f: { id, name: s.name, type: "sketch", plane: s.plane, entities: s.entities, ...(s.constraints.length ? { constraints: s.constraints } : {}), ...(s.texts?.length ? { texts: s.texts } : {}), ...(s.repeats?.length ? { repeats: s.repeats } : {}) } as Feature });
    if (!s.on) hidden.push(id);
    for (const c of s.constraints) if (c.expr) exprs.push(c.expr);
  }
  // The bodies made so far (the steps that made them) and the box round each, near enough: a fillet names the body
  // its edges are on.
  const bodies: { id: string; box: number[]; at: number }[] = [];
  const overlap = (a: number[], b: number[], e = 0.01) => [0, 1, 2].every((k) => a[k] <= b[k + 3] + e && b[k] <= a[k + 3] + e);
  const grow = (b: number[], by: number) => b.map((v, k) => (k < 3 ? v - by : v + by));
  // A body a step names: the one the step at its `producer` made (of several, its `body_index`), else the only one
  // its points are in.
  const bodyOf = (r: F3dBodyRef | undefined) => {
    const p = r?._f3d?.producer;
    if (typeof p === "number") {
      const made = bodies.filter((b) => b.at === p);
      const b = made[r?._f3d?.body_index ?? 0];
      if (b && (made.length === 1 || typeof r?._f3d?.body_index === "number")) return b;
    }
    const q = r?._f3d?.edge_points?.[0];
    if (!q) return undefined;
    const mm = q.map((v) => v * CM);
    const on = bodies.filter((b) => overlap(b.box, [...mm, ...mm]));
    return on.length === 1 ? on[0] : undefined;
  };
  // The faces steps name, on the bodies the steps so far build (the kernel asked).
  const facesOf = async (refs: F3dFaceRef[]): Promise<FaceRef[] | null> => {
    if (!facesAt || !refs.length || refs.some((r) => r.kind !== "face" || r.point_on_face?.length !== 3 || r.normal_at_point?.length !== 3)) return null;
    const sofar = [...out].sort((a, b) => a.at - b.at).map((o) => o.f);
    const got = await facesAt(sofar, refs.map((r) => ({ at: r.point_on_face!.map((v) => v * CM) as Vec3, normal: r.normal_at_point as Vec3 })));
    return got.every((g) => g) ? (got as FaceRef[]) : null;
  };
  let later = 0;
  // An axis a step names: a line of a sketch (followed), the X, Y or Z axis, or the line the file keeps with it (cm).
  const axisOf = (a: { kind?: string; sketch_timeline_index?: number; id?: string; origin?: string } | undefined, line3?: { origin?: number[]; direction?: number[] }): AxisRef | null => {
    if (a?.kind === "sketch_entity" && typeof a.sketch_timeline_index === "number" && a.id) {
      const on = byIndex.get(a.sketch_timeline_index);
      const line = on?.sketch.entities.find((e) => e.id === a.id);
      if (on && line?.kind === "line") {
        const pl = on.sketch.plane;
        const y = cross(pl.normal, pl.xDir);
        const w = (p: number[]) => [0, 1, 2].map((k) => pl.origin[k] + pl.xDir[k] * p[0] + y[k] * p[1]) as Vec3;
        const [p0, p1] = [w(line.a), w(line.b)];
        const dir = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
        const l = Math.hypot(dir[0], dir[1], dir[2]);
        if (l > 1e-9) return { origin: p0, dir: dir.map((v) => v / l) as Vec3, ref: { kind: "sketchLine", sketch: on.id, entity: a.id } };
      }
    }
    if (a?.kind === "construction_axis" && ["X", "Y", "Z"].includes(a.origin ?? "")) return { origin: [0, 0, 0], dir: (a.origin === "X" ? [1, 0, 0] : a.origin === "Y" ? [0, 1, 0] : [0, 0, 1]) as Vec3 };
    if (line3?.origin?.length === 3 && line3.direction?.length === 3) {
      const l = Math.hypot(line3.direction[0], line3.direction[1], line3.direction[2]);
      if (l > 1e-9) return { origin: line3.origin.map((v) => v * CM) as Vec3, dir: line3.direction.map((v) => v / l) as Vec3 };
    }
    return null;
  };
  // A plane a step names: an origin plane, one whose geometry the file keeps (cm), or a construction plane of the
  // timeline's.
  const planesAt = new Map<number, PlaneDef>();
  const planeOf = (r: { origin?: string | null; timeline_index?: number | null; geometry?: { type?: string; origin?: number[]; normal?: number[]; uDirection?: number[] } } | undefined): PlaneDef | null => {
    if (!r?.geometry && typeof r?.timeline_index === "number" && planesAt.has(r.timeline_index)) return planesAt.get(r.timeline_index)!;
    const g = r?.geometry;
    if (g?.origin?.length === 3 && g.normal?.length === 3 && (!g.type || g.type === "Plane")) {
      const n = g.normal;
      const x = g.uDirection?.length === 3 ? g.uDirection : Math.abs(n[0]) < 0.9 ? cross([1, 0, 0], n) : cross([0, 1, 0], n);
      const nl = Math.hypot(n[0], n[1], n[2]);
      const xl = Math.hypot(x[0], x[1], x[2]);
      return { origin: g.origin.map((v) => v * CM) as Vec3, normal: n.map((v) => v / nl) as Vec3, xDir: x.map((v) => v / xl) as Vec3 };
    }
    const o = r?.origin;
    if (o === "XY") return { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] };
    if (o === "XZ") return { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 1, 0] };
    if (o === "YZ") return { origin: [0, 0, 0], xDir: [0, 1, 0], normal: [1, 0, 0] };
    return null;
  };
  // A path a step names: lines and curves of one sketch (each as the file names it).
  const pathOf = (v: unknown): Extract<PathRef, { kind: "sketch" }> | null => {
    const items = Array.isArray(v) ? (v as { entity?: { kind?: string; sketch_timeline_index?: number; id?: string } }[]) : [];
    if (!items.length) return null;
    const ti = items[0].entity?.sketch_timeline_index;
    const on = typeof ti === "number" ? byIndex.get(ti) : undefined;
    if (!on || items.some((it) => it.entity?.kind !== "sketch_entity" || it.entity.sketch_timeline_index !== ti || !it.entity.id || !on.sketch.entities.some((e) => e.id === it.entity!.id))) return null;
    return { kind: "sketch", sketch: on.id, entities: items.map((it) => it.entity!.id!) };
  };
  // The box round a body moved by `m` (a point's map).
  const movedBox = (box: number[], m: (p: number[]) => number[]) => {
    const w = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => m([box[c & 1 ? 3 : 0], box[c & 2 ? 4 : 1], box[c & 4 ? 5 : 2]]));
    return [0, 1, 2].map((k) => Math.min(...w.map((p) => p[k]))).concat([0, 1, 2].map((k) => Math.max(...w.map((p) => p[k]))));
  };
  const turnAbout = (p: number[], o: number[], k: number[], deg: number) => {
    const t = (deg * Math.PI) / 180;
    const v = p.map((x, i) => x - o[i]);
    const c = Math.cos(t);
    const sn = Math.sin(t);
    const kv = cross(k, v);
    const kd = dot(k, v);
    return v.map((x, i) => o[i] + x * c + kv[i] * sn + k[i] * kd * (1 - c));
  };
  // The steps a pattern or mirror of features repeats: ours made from the file's at those places on its timeline.
  const stepsAt = (ti: number) => out.filter((o) => Math.floor(o.at) === ti && o.f.type !== "sketch").map((o) => o.f.id);
  // Its shapes: the regions of its sketch outlined by the curves of each of its profiles' loops (and their outlines,
  // sketch-local, for the box it fills).
  const shapesOf = (d: Record<string, unknown>, name: string): { sk: { id: string; sketch: MadeSketch }; regions: RegionRef[]; outline: [number, number][] } | { refused: string } => {
    const profiles = (Array.isArray(d.profile) ? d.profile : d.profile ? [d.profile] : []) as { kind?: string; sketch_timeline_index?: number }[];
    const loops = (d._f3d_profile_loops as { loops?: { outer?: boolean; curves?: { id?: string }[] }[] }[] | undefined) ?? [];
    const sk = profiles.length && profiles.every((p) => p.kind === "profile" && p.sketch_timeline_index === profiles[0].sketch_timeline_index) ? byIndex.get(profiles[0].sketch_timeline_index!) : undefined;
    if (!sk || !loops.length) return { refused: `${name}: what it pulls is not a sketch's shape` };
    const arr = arrangement(sk.sketch.entities);
    const regions: RegionRef[] = [];
    const outline: [number, number][] = [];
    for (const p of loops) {
      const ls = p.loops ?? [];
      const named = ls.every((l) => (l.curves ?? []).every((c) => c.id));
      const want = [...new Set(ls.flatMap((l) => (l.curves ?? []).map((c) => c.id ?? "")))].sort().join();
      // By its curves; where the file does not name them (a sketch on a face), by its outline and holes: how many,
      // each of how many curves - if only one shape of the sketch is like that.
      const shape = (counts: number[]) => [counts[0], ...counts.slice(1).sort((a, b) => a - b)].join();
      const like = shape([...ls].sort((a, b) => Number(!!b.outer) - Number(!!a.outer)).map((l) => (l.curves ?? []).length));
      const hit = named ? arr.regions.filter((r) => r.curves.join() === want) : arr.regions.filter((r) => shape([r.outer, ...r.holes].map((l) => new Set(l.pieces.map((q) => arr.prims[arr.pieces[q.piece].prim].src)).size)) === like);
      if (hit.length !== 1) return { refused: `${name}: its shape is not one of the sketch's` };
      regions.push(regionRef(hit[0]));
      outline.push(...hit[0].outer.poly);
    }
    return { sk, regions, outline };
  };

  const param = (p: unknown) => p as F3dParam | undefined;
  for (const st of steps) {
    const type = st.objectType ?? "";
    const name = st.name ?? type;
    const d = st.detail ?? {};
    // (After the timeline's marker: the file's bodies are as they were before them.)
    if ((st as { isRolledBack?: boolean }).isRolledBack) {
      later++;
      continue;
    }
    if (type === "ConstructionPlane") {
      // (Nothing of a body - but split and mirror steps name it: kept where it is.)
      const g = planeOf({ geometry: d.geometry as { type?: string; origin?: number[]; normal?: number[]; uDirection?: number[] } | undefined });
      if (g && typeof st.index === "number") planesAt.set(st.index, g);
      continue;
    }
    if (NOTHING.has(type)) continue;
    if (!type) return { refused: `${name} (?)` };
    if (type === "ExtrudeFeature") {
      const ops: Record<string, "new" | "join" | "cut" | "intersect"> = { NewBodyFeatureOperation: "new", JoinFeatureOperation: "join", CutFeatureOperation: "cut", IntersectFeatureOperation: "intersect" };
      const mode = ops[String(d.operation)];
      if (!mode) return { refused: `${name}: ${String(d.operation ?? "its operation")}` };
      const twoSides = !!d.hasTwoExtents || d.extentType === "TwoSidesFeatureExtentType";
      if (!["OneSideFeatureExtentType", "SymmetricFeatureExtentType", "TwoSidesFeatureExtentType"].includes(String(d.extentType))) return { refused: `${name}: its extent` };
      const taperRad = Number((d.taperAngleOne as F3dParam | undefined)?.value ?? 0);
      const taper2 = Number((d.taperAngleTwo as F3dParam | undefined)?.value ?? 0);
      const startDef = (d.startExtent ?? {}) as { _type?: string; offset?: F3dParam };
      if (startDef._type !== "ProfilePlaneStartDefinition" && startDef._type !== "OffsetStartDefinition") return { refused: `${name}: where it starts` };
      const startAt = startDef._type === "OffsetStartDefinition" ? Number(startDef.offset?.value ?? NaN) * CM : 0;
      if (!Number.isFinite(startAt)) return { refused: `${name}: where it starts` };
      // Thin: a wall along the outline, on one side of it or across it.
      let thin: { thin: number; thinSide: "in" | "out" | "mid" } | null = null;
      if (d.isThinExtrude) {
        const t = Number((d.thinExtrudeWallThicknessOne as F3dParam | undefined)?.value ?? NaN) * CM;
        if (!(t > 0) || (twoSides && d.thinExtrudeWallLocationTwo && d.thinExtrudeWallLocationTwo !== d.thinExtrudeWallLocationOne)) return { refused: `${name}: its wall` };
        const loc = String(d.thinExtrudeWallLocationOne ?? "Side1");
        thin = { thin: t, thinSide: loc === "Center" ? "mid" : loc === "Side2" ? "out" : "in" };
      }
      // Its shapes: the regions of its sketch outlined by the curves of each of its profiles' loops.
      const profiles = (d.profile as { kind?: string; sketch_timeline_index?: number }[] | undefined) ?? [];
      // A body's flat face pulled (its own face, found where the file says it is on the bodies built so far).
      if (profiles.length && profiles.every((p) => p.kind === "face")) {
        if (profiles.length > 1) return { refused: `${name}: more than one face` };
        if (twoSides || thin || startAt || Math.abs(taperRad) > 1e-9) return { refused: `${name}: its extent` };
        const face = (await facesOf(profiles as F3dFaceRef[]))?.[0];
        if (!face) return { refused: `${name}: the face it pulls` };
        const e1 = (d.extentOne ?? {}) as { _type?: string; distance?: F3dParam; isSymmetric?: boolean };
        if (e1._type !== "DistanceExtentDefinition" || e1.isSymmetric || d.extentType !== "OneSideFeatureExtentType") return { refused: `${name}: its extent` };
        const x = st._f3d?.extrude ?? {};
        const fn = (profiles[0] as F3dFaceRef).normal_at_point!;
        const way = (x.direction_vector?.length === 3 ? Math.sign(dot(x.direction_vector, fn)) || 1 : 1) * (Math.sign(x.direction ?? 1) || 1);
        const value = Number(e1.distance?.value ?? NaN) * CM;
        if (!Number.isFinite(value) || Math.abs(value) < 1e-9) return { refused: `${name}: its distance` };
        const expr = formulaOf(e1.distance, known);
        if (expr) exprs.push(expr);
        const id = newId("extrude");
        out.push({ at: st.index ?? Infinity, f: { id, name, type: "extrude", source: { kind: "face", face }, distance: way * value, mode, ...(expr ? { exprs: { distance: way < 0 ? `-(${expr})` : expr } } : {}) } as Feature });
        // (The box: the face's body's, grown by as far as it goes - near enough to tell bodies apart.)
        const on = bodies.find((b) => b.id === face.body);
        if (mode === "new") bodies.push({ id, box: grow(on?.box ?? [0, 0, 0, 0, 0, 0], Math.abs(value)), at: st.index ?? -1 });
        else if (on && mode === "join") on.box = grow(on.box, Math.abs(value));
        continue;
      }
      const shapes = shapesOf(d, name);
      if ("refused" in shapes) return shapes;
      const { sk, regions, outline } = shapes;
      const e1 = (d.extentOne ?? {}) as { _type?: string; distance?: F3dParam; isSymmetric?: boolean };
      const symmetric = d.extentType === "SymmetricFeatureExtentType" || !!e1.isSymmetric;
      const through = e1._type === "AllExtentDefinition";
      if (!through && e1._type !== "DistanceExtentDefinition") return { refused: `${name}: its extent` };
      // The way: the file's, against the sketch's normal.
      const x = st._f3d?.extrude ?? {};
      const way = (x.direction_vector?.length === 3 ? Math.sign(dot(x.direction_vector, sk.sketch.plane.normal)) || 1 : 1) * (Math.sign(x.direction ?? 1) || 1);
      const value = through ? 1 : Number(e1.distance?.value ?? NaN) * CM;
      if (!Number.isFinite(value) || Math.abs(value) < 1e-9) return { refused: `${name}: its distance` };
      let distance = way * value;
      let start = startAt;
      // Both ways, each its own distance: from the far end of the second side, as far as both (no taper on it).
      if (twoSides && !symmetric) {
        const e2 = (d.extentTwo ?? {}) as { _type?: string; distance?: F3dParam };
        const v2 = Number(e2.distance?.value ?? NaN) * CM;
        if (e2._type !== "DistanceExtentDefinition" || !Number.isFinite(v2) || through || startAt || Math.abs(taperRad) > 1e-9 || Math.abs(taper2) > 1e-9) return { refused: `${name}: its second side` };
        start = -way * v2;
        distance = way * value - start;
      }
      // A taper: the sides lean (the file's angle out is our draft in, negative).
      const draft = (-taperRad * 180) / Math.PI;
      if (Math.abs(draft) > 1e-9 && through) return { refused: `${name}: a taper` };
      const expr = !through && !(twoSides && !symmetric) ? formulaOf(e1.distance, known) : undefined;
      if (expr) exprs.push(expr);
      const id = newId("extrude");
      out.push({
        at: st.index ?? Infinity,
        f: {
          id,
          name,
          type: "extrude",
          source: { kind: "profile", sketch: sk.id, regions },
          distance,
          mode,
          ...(symmetric ? { symmetric: true } : {}),
          ...(through ? { extent: "through" as const } : {}),
          ...(start ? { start } : {}),
          ...(Math.abs(draft) > 1e-9 ? { draft } : {}),
          ...(thin ?? {}),
          ...(mode === "new" ? { separate: true } : {}),
          // (A formula of the file's against the way: its own sign, ours the other.)
          ...(expr ? { exprs: { distance: way < 0 ? `-(${expr})` : expr } } : {}),
        } as Feature,
      });
      // The box it fills: its shapes carried along the sketch's normal (through everything: as far as there is).
      const pl = sk.sketch.plane;
      const y = cross(pl.normal, pl.xDir);
      const reach = through ? 1e6 * Math.sign(distance) : distance;
      const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      const lean = Math.abs(draft) > 1e-9 && draft < 0 ? Math.abs(reach) * Math.tan((-draft * Math.PI) / 180) : 0;
      for (const [u0, v0] of outline)
        for (const [u, v] of lean ? [[u0 - lean, v0 - lean], [u0 + lean, v0 + lean]] : [[u0, v0]])
        for (const t of symmetric ? [-Math.abs(reach), Math.abs(reach)] : [start, start + reach]) {
          const w = [0, 1, 2].map((k) => pl.origin[k] + pl.xDir[k] * u + y[k] * v + pl.normal[k] * t);
          for (let k = 0; k < 3; k++) ((box[k] = Math.min(box[k], w[k])), (box[k + 3] = Math.max(box[k + 3], w[k])));
        }
      if (mode === "new") {
        // (Shapes apart are a body each: ours `id`, `id:2`... - near enough, each with the box round them all.)
        bodies.push({ id, box, at: st.index ?? -1 });
        for (let k = 2; k <= regions.length; k++) bodies.push({ id: `${id}:${k}`, box: [...box], at: st.index ?? -1 });
      } else if (mode === "join") {
        const b = bodies.find((x) => overlap(x.box, box));
        if (b) for (let k = 0; k < 3; k++) ((b.box[k] = Math.min(b.box[k], box[k])), (b.box[k + 3] = Math.max(b.box[k + 3], box[k + 3])));
      }
      continue;
    }
    if (type === "FilletFeature" || type === "ChamferFeature") {
      const sets = (d.edgeSets as { _type?: string; radius?: F3dParam; distance?: F3dParam; edges?: { kind?: string; length?: number; start_point?: number[]; end_point?: number[]; mid_point?: number[] }[] }[] | undefined) ?? [];
      if (!bodies.length) return { refused: `${name}: which body it is on` };
      for (const [k, set] of sets.entries()) {
        const fillet = type === "FilletFeature";
        if ((fillet && set._type !== "ConstantRadiusFilletEdgeSet") || (!fillet && set._type !== "EqualDistanceChamferEdgeSet")) return { refused: `${name}: ${set._type ?? "its kind"}` };
        const p = param(fillet ? set.radius : set.distance);
        const radius = Number(p?.value ?? NaN) * CM;
        if (!(radius > 0)) return { refused: `${name}: its size` };
        const edges: EdgeRef[] = [];
        for (const e of set.edges ?? []) {
          const a = e.start_point;
          const b = e.end_point;
          const m = e.mid_point;
          if (e.kind !== "edge" || !a || !b || !m || typeof e.length !== "number") return { refused: `${name}: its edges` };
          const dir = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
          const l = Math.hypot(dir[0], dir[1], dir[2]);
          // (A closed edge - a circle's - has its ends together: its way is no way.)
          // (Its body: the one whose box it is in - the only one, or else which is not known.)
          const mm = m.map((v) => v * CM);
          const on = bodies.filter((b) => overlap(b.box, [...mm, ...mm]));
          if (on.length !== 1) return { refused: `${name}: which body it is on` };
          edges.push({ body: on[0].id, mid: m.map((v) => v * CM) as Vec3, dir: (l > 1e-9 ? dir.map((v) => v / l) : [0, 0, 0]) as Vec3, length: e.length * CM });
        }
        if (!edges.length) return { refused: `${name}: its edges` };
        const expr = formulaOf(p, known);
        if (expr) exprs.push(expr);
        out.push({ at: (st.index ?? Infinity) + k / 100, f: { id: newId(fillet ? "fillet" : "chamfer"), name: sets.length > 1 ? `${name} ${k + 1}` : name, type: fillet ? "fillet" : "chamfer", edges, radius, ...(expr ? { exprs: { radius: expr } } : {}) } as Feature });
      }
      continue;
    }
    if (type === "RevolveFeature") {
      const ops: Record<string, "new" | "join" | "cut"> = { NewBodyFeatureOperation: "new", JoinFeatureOperation: "join", CutFeatureOperation: "cut" };
      const mode = ops[String(d.operation)];
      if (!mode) return { refused: `${name}: ${String(d.operation ?? "its operation")}` };
      if (d.isSolid === false) return { refused: `${name}: a surface` };
      const ext = (d.extentDefinition ?? d.extentOne ?? {}) as { _type?: string; angle?: F3dParam; angleOne?: F3dParam; angleTwo?: F3dParam; isSymmetric?: boolean };
      // One way; both ways alike (the angle each way); or both ways, each its own angle.
      const two = ext._type === "TwoSidesAngleExtentDefinition";
      if (ext._type !== "AngleExtentDefinition" && !two) return { refused: `${name}: its angle` };
      const rad = Number((two ? ext.angleOne : ext.angle)?.value ?? NaN);
      const rad2 = two ? Number(ext.angleTwo?.value ?? NaN) : ext.isSymmetric ? rad : 0;
      if (!Number.isFinite(rad) || Math.abs(rad) < 1e-9 || !Number.isFinite(rad2)) return { refused: `${name}: its angle` };
      const shapes = shapesOf(d, name);
      if ("refused" in shapes) return shapes;
      const { sk, regions } = shapes;
      // Its axis: a line of a sketch (followed, as one picked), or the X, Y or Z axis.
      const a = (d.axis ?? {}) as { kind?: string; sketch_timeline_index?: number; id?: string; origin?: string };
      const axis = axisOf(a);
      if (!axis) return { refused: `${name}: its axis` };
      const angle = (rad * 180) / Math.PI;
      const expr = formulaOf(two ? ext.angleOne : ext.angle, known);
      if (expr) exprs.push(expr);
      const id = newId("revolve");
      if (Math.abs(rad2) > 1e-9) {
        // Both ways: turned the whole way at once (two turns meeting face to face do not join), then the body turned
        // back by the second way's angle - and, a join or a cut, put into the body after.
        const total = ((rad + rad2) * 180) / Math.PI;
        const target = mode === "new" ? null : bodies.length === 1 ? bodies[0].id : undefined;
        if (target === undefined) return { refused: `${name}: which body it is on` };
        out.push({ at: st.index ?? Infinity, f: { id, name, type: "revolve", source: { kind: "profile", sketch: sk.id, regions }, axis, angle: total, mode: "new" } as Feature });
        out.push({ at: (st.index ?? Infinity) + 0.001, f: { id: newId("transform"), name: `${name} (turned)`, type: "transform", bodies: [id], copy: false, op: { kind: "move", translate: [0, 0, 0], rotate: { origin: axis.origin, axis: axis.dir, angle: (-rad2 * 180) / Math.PI } } } as Feature });
        if (target) out.push({ at: (st.index ?? Infinity) + 0.002, f: { id: newId("boolean"), name: `${name} (${mode})`, type: "boolean", op: mode === "join" ? "union" : "subtract", target, tools: [id] } as Feature });
      } else out.push({ at: st.index ?? Infinity, f: { id, name, type: "revolve", source: { kind: "profile", sketch: sk.id, regions }, axis, angle, mode, ...(expr ? { exprs: { angle: expr } } : {}) } as Feature });
      // (Its box: unknown before it is built - as big as the sketch's shapes swung round the axis can be.)
      if (mode === "new") {
        const r = Math.max(...shapes.outline.map(([u, v]) => Math.hypot(u, v))) + Math.hypot(...sk.sketch.plane.origin.map((v, k) => v - axis!.origin[k]));
        bodies.push({ id, box: [...axis.origin.map((v) => v - r), ...axis.origin.map((v) => v + r)], at: st.index ?? -1 });
      }
      continue;
    }
    if (type === "LoftFeature") {
      const ops: Record<string, "new" | "join" | "cut" | "intersect"> = { NewBodyFeatureOperation: "new", JoinFeatureOperation: "join", CutFeatureOperation: "cut", IntersectFeatureOperation: "intersect" };
      const mode = ops[String(d.operation)];
      if (!mode) return { refused: `${name}: ${String(d.operation ?? "its operation")}` };
      if (d.isSolid === false) return { refused: `${name}: its rails, ends or surface` };
      // A centre line, or rails along its sides: sketch paths.
      const along = ((d.centerLineOrRails as unknown[] | undefined) ?? []).map(pathOf);
      if (along.some((a) => !a)) return { refused: `${name}: its rails, ends or surface` };
      const centre = !!d["centerLineOrRails.isCenterLine"];
      if (centre && along.length > 1) return { refused: `${name}: its rails, ends or surface` };
      const secs = [...((d.loftSections as { endCondition?: { _type?: string }; entity?: { kind?: string; sketch_timeline_index?: number }; index?: number; _f3d_profile_loops?: unknown }[] | undefined) ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
      if (secs.length < 2) return { refused: `${name}: its profiles` };
      // Each profile: its sketch's shape outlined by its loops (as an extrusion's).
      const sections: { kind: "profile"; sketch: string; regions: RegionRef[] }[] = [];
      const outlines: { sketch: MadeSketch; poly: [number, number][] }[] = [];
      for (const sec of secs) {
        const end = sec.endCondition?._type;
        if (end && !["LoftFreeEndCondition", "LoftTangentEndCondition", "LoftSmoothEndCondition"].includes(end)) return { refused: `${name}: how it meets a profile` };
        const got = shapesOf({ profile: sec.entity, _f3d_profile_loops: sec._f3d_profile_loops }, name);
        if ("refused" in got) return got;
        if (got.regions.length !== 1) return { refused: `${name}: its profiles` };
        sections.push({ kind: "profile", sketch: got.sk.id, regions: got.regions });
        outlines.push({ sketch: got.sk.sketch, poly: got.outline });
      }
      const id = newId("loft");
      const cont = (c?: string) => (c === "LoftTangentEndCondition" ? "g1" : c === "LoftSmoothEndCondition" ? "g2" : undefined);
      const startContinuity = cont(secs[0].endCondition?._type);
      const endContinuity = cont(secs[secs.length - 1].endCondition?._type);
      out.push({
        at: st.index ?? Infinity,
        f: {
          id,
          name,
          type: "loft",
          sections,
          ruled: false,
          mode,
          // (The file's loft of rings is solid: its shell opens a face across the middle of what would be the hole -
          // lamp_cone.f3d.)
          filled: true,
          ...(d.isClosed ? { closed: true } : {}),
          ...(centre && along[0] ? { guide: along[0] } : {}),
          ...(!centre && along.length ? { rails: along as PathRef[] } : {}),
          ...(startContinuity ? { startContinuity } : {}),
          ...(endContinuity ? { endContinuity } : {}),
        } as Feature,
      });
      if (mode === "new") {
        // (Its box: round its profiles' sketches' boxes.)
        const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
        for (const o of outlines) {
          const pl = o.sketch.plane;
          const y = cross(pl.normal, pl.xDir);
          for (const [u, v] of o.poly)
            for (let k = 0; k < 3; k++) {
              const w = pl.origin[k] + pl.xDir[k] * u + y[k] * v;
              ((box[k] = Math.min(box[k], w)), (box[k + 3] = Math.max(box[k + 3], w)));
            }
        }
        bodies.push({ id, box, at: st.index ?? -1 });
      }
      continue;
    }
    if (type === "MoveFeature") {
      const m = (d.transform ?? (d.definition as { transform?: number[][] } | undefined)?.transform) as number[][] | undefined;
      const refs = (d.inputEntities as F3dBodyRef[] | undefined) ?? [];
      if (!m || m.length < 3 || !refs.length || refs.some((r) => r.kind !== "body")) return { refused: `${name}: what it moves` };
      const moved = refs.map(bodyOf);
      if (moved.some((b) => !b)) return { refused: `${name}: which body it is on` };
      const R = [0, 1, 2].map((i) => [0, 1, 2].map((j) => m[i][j]));
      const t = [0, 1, 2].map((i) => m[i][3] * CM) as Vec3;
      // (A turn only - no mirror, no scale: a move.)
      const det = R[0][0] * (R[1][1] * R[2][2] - R[1][2] * R[2][1]) - R[0][1] * (R[1][0] * R[2][2] - R[1][2] * R[2][0]) + R[0][2] * (R[1][0] * R[2][1] - R[1][1] * R[2][0]);
      if (Math.abs(det - 1) > 1e-6) return { refused: `${name}: a mirror or a scale` };
      const turn = rotationOf(R);
      out.push({ at: st.index ?? Infinity, f: { id: newId("transform"), name, type: "transform", bodies: moved.map((b) => b!.id), copy: false, op: { kind: "move", translate: t, ...(turn ? { rotate: { origin: [0, 0, 0] as Vec3, axis: turn.axis, angle: turn.angle } } : {}) } } as Feature });
      for (const b of moved) b!.box = movedBox(b!.box, (p) => [0, 1, 2].map((i) => R[i][0] * p[0] + R[i][1] * p[1] + R[i][2] * p[2] + t[i]));
      continue;
    }
    if (type === "ShellFeature") {
      if (d.shellType && d.shellType !== "SharpOffsetShellType") return { refused: `${name}: ${String(d.shellType)}` };
      if (Math.abs(Number((d.outsideThickness as F3dParam | undefined)?.value ?? 0)) > 1e-9) return { refused: `${name}: a wall outside` };
      const p = param(d.insideThickness);
      const thickness = Number(p?.value ?? NaN) * CM;
      if (!(thickness > 0)) return { refused: `${name}: its thickness` };
      const refs = (d.inputEntities as (F3dFaceRef & F3dBodyRef)[] | undefined) ?? [];
      // Faces opened (on one body), or a body hollowed whole.
      let body: string | undefined;
      let faces: FaceRef[] = [];
      if (refs.length && refs.every((r) => r.kind === "face")) {
        const got = await facesOf(refs);
        if (!got || new Set(got.map((g) => g.body)).size !== 1) return { refused: `${name}: the faces it opens` };
        faces = got;
        body = got[0].body;
      } else if (refs.length === 1 && refs[0].kind === "body") body = bodyOf(refs[0])?.id;
      if (!body) return { refused: `${name}: which body it is on` };
      const expr = formulaOf(p, known);
      if (expr) exprs.push(expr);
      out.push({ at: st.index ?? Infinity, f: { id: newId("shell"), name, type: "shell", body, faces, thickness, ...(expr ? { exprs: { thickness: expr } } : {}) } as Feature });
      continue;
    }
    if (type === "SweepFeature") {
      const ops: Record<string, "new" | "join" | "cut" | "intersect"> = { NewBodyFeatureOperation: "new", JoinFeatureOperation: "join", CutFeatureOperation: "cut", IntersectFeatureOperation: "intersect" };
      const mode = ops[String(d.operation)];
      if (!mode) return { refused: `${name}: ${String(d.operation ?? "its operation")}` };
      if (d.isSolid === false) return { refused: `${name}: its rails, ends or surface` };
      // A guide rail: ours where the profile is scaled the same way all round to reach it (the file's "scale"); stretched
      // one way only, or only turned by it, not ours. (No file with a rail to check its words on yet.)
      const hasRail = Array.isArray(d.guideRail) ? d.guideRail.length > 0 : !!d.guideRail;
      const rail = hasRail ? pathOf(d.guideRail) : undefined;
      if (hasRail && (!rail || (d.profileScaling && !/Scale/i.test(String(d.profileScaling))) || /Stretch|NoScal/i.test(String(d.profileScaling ?? "")))) return { refused: `${name}: its rails, ends or surface` };
      const taperRad = Number((d.taperAngle as F3dParam | undefined)?.value ?? 0);
      const reach = Number((d.distanceOne as F3dParam | undefined)?.value ?? 1);
      // (Part of the path, from the profile: ours too; on along it the other way as well, not.)
      if (!(reach > 0) || reach > 1 + 1e-9 || Math.abs(Number((d.distanceTwo as F3dParam | undefined)?.value ?? 0)) > 1e-9) return { refused: `${name}: its extent` };
      const path = pathOf(d.path);
      if (!path) return { refused: `${name}: its path` };
      const shapes = shapesOf(d, name);
      if ("refused" in shapes) return shapes;
      const twist = (Number((d.twistAngle as F3dParam | undefined)?.value ?? 0) * 180) / Math.PI;
      // A taper (the file's angle out): on one circle standing on the path's end, its edge leaning by the angle all
      // the way is the circle growing evenly - our end size. Any other shape: our taper (its outline moved out).
      let scale = 1;
      let taper = 0;
      const circ = Math.abs(taperRad) > 1e-9 && shapes.regions.length === 1 && shapes.regions[0].k?.length === 1 ? shapes.sk.sketch.entities.find((e) => e.id === shapes.regions[0].k![0]) : undefined;
      if (Math.abs(taperRad) > 1e-9 && circ?.kind !== "circle") {
        if (Math.abs(twist) > 1e-9 || d.orientation === "ParallelOrientationType") return { refused: `${name}: a taper with a twist` };
        taper = (taperRad * 180) / Math.PI;
      } else if (Math.abs(taperRad) > 1e-9 && circ?.kind === "circle") {
        const at3 = (sk: MadeSketch, [u, v]: number[]): Vec3 => {
          const pl = sk.plane;
          const y = cross(pl.normal, pl.xDir);
          return [0, 1, 2].map((k) => pl.origin[k] + pl.xDir[k] * u + y[k] * v) as Vec3;
        };
        const pathSk = [...byIndex.values()].find((b) => b.id === path.sketch)!.sketch;
        const prims = arrangement(pathSk.entities.filter((e) => path.entities.includes(e.id))).prims;
        let run = 0;
        const ends: Vec3[] = [];
        for (const pr of prims) {
          let prev = at3(pathSk, evalPrim(pr, 0));
          ends.push(prev);
          for (let i = 1; i <= 400; i++) {
            const q = at3(pathSk, evalPrim(pr, i / 400));
            run += Math.hypot(q[0] - prev[0], q[1] - prev[1], q[2] - prev[2]);
            prev = q;
          }
          ends.push(prev);
        }
        const c = at3(shapes.sk.sketch, circ.center);
        if (!ends.some((e) => Math.hypot(e[0] - c[0], e[1] - c[1], e[2] - c[2]) < 1e-6 * (1 + run))) return { refused: `${name}: a taper off the path` };
        scale = 1 + (run * reach * Math.tan(taperRad)) / circ.radius;
        if (!(scale > 0)) return { refused: `${name}: a taper closing to a point` };
      }
      const id = newId("sweep");
      out.push({ at: st.index ?? Infinity, f: { id, name, type: "sweep", source: { kind: "profile", sketch: shapes.sk.id, regions: shapes.regions }, path, mode, ...(Math.abs(twist) > 1e-9 ? { twist } : {}), ...(reach < 1 - 1e-9 ? { reach } : {}), ...(Math.abs(scale - 1) > 1e-12 ? { scale } : {}), ...(taper ? { taper } : {}), ...(rail ? { rail } : {}), ...(d.orientation === "ParallelOrientationType" ? { orientation: "parallel" } : {}) } as Feature });
      // (Its box: round the path's sketch and the profile's - near enough.)
      if (mode === "new") {
        const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
        const grow3 = (sk: MadeSketch, pts: number[][]) => {
          const pl = sk.plane;
          const y = cross(pl.normal, pl.xDir);
          for (const [u, v] of pts) for (let k = 0; k < 3; k++) ((box[k] = Math.min(box[k], pl.origin[k] + pl.xDir[k] * u + y[k] * v)), (box[k + 3] = Math.max(box[k + 3], pl.origin[k] + pl.xDir[k] * u + y[k] * v)));
        };
        grow3(shapes.sk.sketch, shapes.outline);
        const pathSk = [...byIndex.values()].find((b) => b.id === path.sketch)!.sketch;
        grow3(pathSk, arrangement(pathSk.entities.filter((e) => path.entities.includes(e.id))).prims.flatMap((pr) => [0, 0.25, 0.5, 0.75, 1].map((t) => evalPrim(pr, t))));
        const r = Math.max(...shapes.outline.map(([u, v]) => Math.hypot(u, v)));
        bodies.push({ id, box: grow(box, r), at: st.index ?? -1 });
      }
      continue;
    }
    if (type === "HoleFeature") {
      const pos = d.position as number[] | undefined;
      const dir = d.direction as number[] | undefined;
      if (pos?.length !== 3 || dir?.length !== 3) return { refused: `${name}: where it is` };
      const kinds: Record<string, "none" | "counterbore" | "countersink"> = { SimpleHoleType: "none", CounterboreHoleType: "counterbore", CountersinkHoleType: "countersink" };
      const head = kinds[String(d.holeType ?? "SimpleHoleType")];
      if (!head) return { refused: `${name}: ${String(d.holeType)}` };
      const val = (k: string) => Number((d[k] as F3dParam | undefined)?.value ?? NaN) * CM;
      const diameter = val("holeDiameter");
      if (!(diameter > 0)) return { refused: `${name}: its size` };
      const ext = (d.extentDefinition ?? {}) as { _type?: string; distance?: F3dParam };
      const through = ext._type === "AllExtentDefinition" || ext._type === "ThroughAllExtentDefinition";
      const depth = through ? 0 : Number(ext.distance?.value ?? NaN) * CM;
      if (!through && !(depth > 0)) return { refused: `${name}: its extent` };
      // (A countersink's cone, as wide across as the file has it: 90° unless said.)
      const sink = (Number((d.countersinkAngle as F3dParam | undefined)?.value ?? Math.PI / 2) * 180) / Math.PI;
      if (head === "countersink" && !(sink > 1 && sink < 179)) return { refused: `${name}: its head` };
      // (A thread drawn in it is only drawn; one modelled is not ours.)
      const ti = (d.threadInfo ?? (d.thread as { threadInfo?: unknown } | undefined)?.threadInfo) as { threadPitch?: number; threadDesignation?: string } | undefined;
      if ((d.thread as { isModeled?: boolean } | undefined)?.isModeled) return { refused: `${name}: a modelled thread` };
      const at = pos.map((v) => v * CM) as Vec3;
      const l = Math.hypot(dir[0], dir[1], dir[2]);
      const into = dir.map((v) => v / l);
      const face = (await facesOf([{ kind: "face", point_on_face: pos, normal_at_point: into.map((v) => -v) }]))?.[0];
      if (!face) return { refused: `${name}: the face it goes into` };
      // Held from two straight edges of its face, as the file has it: each its distance (its formula kept).
      const pos2 = d.holePositionDefinition as { edgeOne?: F3dEdgeJson; edgeTwo?: F3dEdgeJson; offsetOne?: F3dParam; offsetTwo?: F3dParam } | undefined;
      let from: [HoleFrom, HoleFrom] | undefined;
      const fromExprs: Record<string, string> = {};
      if (pos2?.edgeOne && pos2.edgeTwo) {
        const two = [pos2.edgeOne, pos2.edgeTwo].map((e, i) => {
          const ref = straightEdge(e, face.body);
          if (!ref) return null;
          const dd = distanceFrom({ a: ref.a, b: ref.b }, pos.map((v) => v * CM) as Vec3, face.center, face.normal);
          if (dd === null) return null;
          const p = param(i ? pos2.offsetTwo : pos2.offsetOne);
          const expr = formulaOf(p, known);
          if (expr) (fromExprs[`from.${i}.d`] = expr), exprs.push(expr);
          return { edge: ref.edge, d: dd };
        });
        if (two[0] && two[1]) from = [two[0], two[1]];
      }
      const tip = (Number((d.tipAngle as F3dParam | undefined)?.value ?? 0) * 180) / Math.PI;
      const headDiameter = head === "counterbore" ? val("counterboreDiameter") : head === "countersink" ? val("countersinkDiameter") : 0;
      const headDepth = head === "counterbore" ? val("counterboreDepth") : 0;
      if (head !== "none" && !(headDiameter > diameter)) return { refused: `${name}: its head` };
      if (head === "counterbore" && !(headDepth > 0)) return { refused: `${name}: its head` };
      out.push({
        at: st.index ?? Infinity,
        f: {
          id: newId("hole"),
          name,
          type: "hole",
          face,
          at,
          diameter,
          through,
          depth: through ? diameter : depth,
          head,
          headDiameter: head === "none" ? diameter * 2 : headDiameter,
          headDepth: head === "counterbore" ? headDepth : 0,
          ...(head === "countersink" && Math.abs(sink - 90) > 1e-6 ? { sinkAngle: sink } : {}),
          ...(from ? { from, ...(Object.keys(fromExprs).length ? { exprs: fromExprs } : {}) } : {}),
          ...(!through && tip > 1e-6 ? { tipAngle: tip } : {}),
          ...(d.isTapped && ti?.threadPitch ? { fit: "tap", thread: { name: ti.threadDesignation ?? "", pitch: ti.threadPitch * CM } } : {}),
        } as Feature,
      });
      continue;
    }
    if (type === "ThreadFeature") {
      const refs = [...((d.inputCylindricalFaces as F3dFaceRef[] | undefined) ?? []), ...(d.inputCylindricalFace ? [d.inputCylindricalFace as F3dFaceRef] : [])];
      if (!refs.length) return { refused: `${name}: the face it is on` };
      // Part of the face: its length and offset (cm) from the end it names. (Which end the file's "high" is - the far
      // end along its cylinder's axis - is taken as ours: along the axis pointed +X, else +Y, else +Z; no file with a
      // partial thread to check it on yet.)
      let span: { length: number; offset?: number; from: "low" | "high" } | undefined;
      if (d.isFullLength === false) {
        const len = Number((d.threadLength as F3dParam | undefined)?.value ?? NaN) * CM;
        const off = Number((d.threadOffset as F3dParam | undefined)?.value ?? 0) * CM;
        if (!(len > 0)) return { refused: `${name}: its extent` };
        span = { length: len, ...(off > 0 ? { offset: off } : {}), from: /low/i.test(String(d.threadLocation ?? "")) ? "low" : "high" };
      }
      const ti = (d.threadInfo ?? {}) as { threadPitch?: number; threadDesignation?: string; isRightHanded?: boolean };
      const pitch = Number(ti.threadPitch ?? NaN) * CM;
      if (!(pitch > 0)) return { refused: `${name}: its size` };
      const faces = await facesOf(refs.slice(0, 1).concat(refs.slice(1)));
      if (!faces) return { refused: `${name}: the face it is on` };
      const left = d.isRightHanded === false || ti.isRightHanded === false;
      faces.forEach((face, k) => out.push({ at: (st.index ?? Infinity) + k / 100, f: { id: newId("thread"), name: faces.length > 1 ? `${name} ${k + 1}` : name, type: "thread", face, pitch, ...(left ? { left: true } : {}), ...(d.isModeled ? {} : { cosmetic: true }), ...(ti.threadDesignation ? { spec: ti.threadDesignation } : {}), ...(span ?? {}) } as Feature }));
      continue;
    }
    if (type === "SplitBodyFeature") {
      const refs = (d.splitBodies as F3dBodyRef[] | undefined) ?? [];
      const b = refs.length === 1 ? bodyOf(refs[0]) : undefined;
      if (!b) return { refused: `${name}: which body it is on` };
      const plane = planeOf(d.splittingTool as Parameters<typeof planeOf>[0]);
      if (!plane) return { refused: `${name}: what it splits with` };
      const id = newId("split");
      out.push({ at: st.index ?? Infinity, f: { id, name, type: "split", body: b.id, plane } as Feature });
      // (Both pieces are the split's now: the body kept the first, the second is new. Each its side of the plane,
      // where the plane is square to an axis.)
      const k = plane.normal.findIndex((v) => Math.abs(Math.abs(v) - 1) < 1e-9);
      const other = [...b.box];
      if (k >= 0) {
        const at = plane.origin[k];
        const [lo, hi] = [[...b.box], [...b.box]];
        lo[k + 3] = Math.min(lo[k + 3], at);
        hi[k] = Math.max(hi[k], at);
        b.box = lo;
        other.splice(0, 6, ...hi);
      }
      b.at = st.index ?? -1;
      bodies.push({ id, box: other, at: st.index ?? -1 });
      continue;
    }
    if (type === "RemoveFeature") {
      const b = bodyOf(d.itemToRemove as F3dBodyRef | undefined);
      if (!b) return { refused: `${name}: what it removes` };
      out.push({ at: st.index ?? Infinity, f: { id: newId("delete"), name, type: "delete", bodies: [b.id] } as Feature });
      bodies.splice(bodies.indexOf(b), 1);
      continue;
    }
    if (type === "CombineFeature") {
      const ops: Record<string, "union" | "subtract" | "intersect"> = { JoinFeatureOperation: "union", CutFeatureOperation: "subtract", IntersectFeatureOperation: "intersect" };
      const op = ops[String(d.operation)];
      const target = bodyOf(d.targetBody as F3dBodyRef | undefined);
      const tools = ((d.toolBodies as F3dBodyRef[] | undefined) ?? []).map(bodyOf);
      if (!op || d.isNewComponent) return { refused: `${name}: ${String(d.operation ?? "its operation")}` };
      if (!target || !tools.length || tools.some((t) => !t)) return { refused: `${name}: which bodies` };
      const keepTools = !!d.isKeepToolBodies;
      out.push({ at: st.index ?? Infinity, f: { id: newId("boolean"), name, type: "boolean", op, target: target.id, tools: tools.map((t) => t!.id), ...(keepTools ? { keepTools } : {}) } as Feature });
      if (op === "union") for (const t of tools) target.box = target.box.map((v, k) => (k < 3 ? Math.min(v, t!.box[k]) : Math.max(v, t!.box[k])));
      if (!keepTools) for (const t of tools) bodies.splice(bodies.indexOf(t!), 1);
      target.at = st.index ?? -1;
      continue;
    }
    if (type === "RectangularPatternFeature" || type === "CircularPatternFeature" || type === "MirrorFeature") {
      const skipped = ((d.suppressedElementsIds as number[] | undefined) ?? []).filter((v) => typeof v === "number");
      if (skipped.length && type !== "RectangularPatternFeature") return { refused: `${name}: copies left out` };
      const kind = String(d.patternEntityType ?? "BodiesPatternType");
      const inputs = (d.inputEntities as (F3dBodyRef & { timeline_index?: number })[] | undefined) ?? [];
      if (!inputs.length) return { refused: `${name}: what it copies` };
      // What it copies: bodies whole, or the steps of features (on the one body they are on).
      let on: string[] = [];
      let feats: string[] | undefined;
      if (kind === "BodiesPatternType" && inputs.every((r) => r.kind === "body")) {
        const bs = inputs.map(bodyOf);
        if (bs.some((b) => !b)) return { refused: `${name}: which body it is on` };
        on = bs.map((b) => b!.id);
      } else if (kind === "FeaturesPatternType" && inputs.every((r) => typeof r.timeline_index === "number")) {
        feats = inputs.flatMap((r) => stepsAt(r.timeline_index!));
        if (!feats.length || bodies.length !== 1) return { refused: `${name}: which body it is on` };
        on = [bodies[0].id];
      } else return { refused: `${name}: ${kind.replace(/PatternType$/, "")}` };
      let op: Extract<Feature, { type: "transform" }>["op"];
      let maps: ((p: number[]) => number[])[] = [];
      if (type === "MirrorFeature") {
        // (Joined with what it mirrors, for bodies: each joined to its image after, below.)
        const plane = planeOf(d.mirrorPlane as Parameters<typeof planeOf>[0]);
        if (!plane) return { refused: `${name}: its plane` };
        op = { kind: "mirror", plane };
        maps = [(p) => p.map((x, i) => x - 2 * dot(p.map((v, j) => v - plane.origin[j]), plane.normal) * plane.normal[i])];
      } else if (type === "CircularPatternFeature") {
        if (d.isSymmetric) return { refused: `${name}: both ways` };
        const axis = axisOf(d.axis as Parameters<typeof axisOf>[0], d._f3d_axis as { origin?: number[]; direction?: number[] } | undefined);
        const count = Math.round(Number((d.quantity as F3dParam | undefined)?.value ?? NaN));
        const angle = d.totalAngle ? (Number((d.totalAngle as F3dParam).value) * 180) / Math.PI : 360;
        if (!axis) return { refused: `${name}: its axis` };
        if (!(count >= 2) || !Number.isFinite(angle)) return { refused: `${name}: how many` };
        op = { kind: "circular", axis, count, angle };
        const full = Math.abs(Math.abs(angle) - 360) < 1e-6;
        const turn = angle / (full ? count : count - 1);
        maps = Array.from({ length: count - 1 }, (_, k) => (p: number[]) => turnAbout(p, axis.origin, axis.dir, turn * (k + 1)));
      } else {
        // Each way: its direction, how many, how far apart (the whole way, or between each), both sides or one.
        const way = (dirKey: string, qKey: string, distKey: string, symKey: string) => {
          const dir = d[dirKey] as number[] | undefined;
          const count = Math.round(Number((d[qKey] as F3dParam | undefined)?.value ?? 1));
          if (count <= 1) return { u: [0, 0, 0] as Vec3, count: 1, spacing: 0, both: false };
          const dist = Number((d[distKey] as F3dParam | undefined)?.value ?? NaN) * CM;
          const l = dir?.length === 3 ? Math.hypot(dir[0], dir[1], dir[2]) : 0;
          if (!(l > 1e-9) || !Number.isFinite(dist)) return null;
          const both = !!d[symKey];
          const spacing = d.patternDistanceType === "ExtentPatternDistanceType" ? dist / (count - 1) : dist;
          return { u: dir!.map((v) => v / l) as Vec3, count, spacing, both };
        };
        const one = way("directionOne", "quantityOne", "distanceOne", "isSymmetricInDirectionOne");
        const two = way("directionTwo", "quantityTwo", "distanceTwo", "isSymmetricInDirectionTwo");
        if (!one || !two) return { refused: `${name}: its direction` };
        if (one.count < 2 && two.count < 2) return { refused: `${name}: how many` };
        if (two.count < 2 && !one.both && !skipped.length) {
          // One way, one side, none left out: our linear pattern.
          op = { kind: "linear", dir: one.u, spacing: one.spacing, count: one.count };
          maps = Array.from({ length: one.count - 1 }, (_, k) => (p: number[]) => p.map((x, i) => x + one.u[i] * one.spacing * (k + 1)));
        } else {
          // Else each copy where it stands: a grid (both sides of the first where it is symmetric), less those the
          // file leaves out (numbered along the first way first, the first copy 0).
          const steps = (w: { count: number; both: boolean }) => Array.from({ length: w.both ? 2 * w.count - 1 : w.count }, (_, k) => (w.both ? k - (w.count - 1) : k));
          const offsets: Vec3[] = [];
          let n = 0;
          for (const j of steps(two))
            for (const i of steps(one)) {
              const at = n++;
              if (i === 0 && j === 0) continue;
              if (skipped.includes(at)) continue;
              offsets.push([0, 1, 2].map((k) => one.u[k] * one.spacing * i + two.u[k] * two.spacing * j) as Vec3);
            }
          if (!offsets.length) return { refused: `${name}: how many` };
          op = { kind: "points", offsets };
          maps = offsets.map((o) => (p: number[]) => p.map((x, i) => x + o[i]));
        }
      }
      const id = newId("transform");
      out.push({ at: st.index ?? Infinity, f: { id, name, type: "transform", bodies: on, copy: true, ...(feats ? { steps: feats } : {}), op } as Feature });
      // (Copies of bodies are bodies of the pattern's, each where it was put.)
      if (!feats && type === "MirrorFeature" && d.isCombine) {
        // Each body joined with its image: one body, the original's, now the mirror's.
        for (const b of on) {
          const was = bodies.find((x) => x.id === b)!;
          out.push({ at: (st.index ?? Infinity) + 0.001, f: { id: newId("boolean"), name: `${name} (join)`, type: "boolean", op: "union", target: b, tools: [`${id}:${b}:0`] } as Feature });
          const mb = movedBox(was.box, maps[0]);
          was.box = was.box.map((v, k) => (k < 3 ? Math.min(v, mb[k]) : Math.max(v, mb[k])));
          was.at = st.index ?? -1;
        }
      } else if (!feats)
        for (const b of on) {
          const was = bodies.find((x) => x.id === b)!;
          maps.forEach((m, k) => bodies.push({ id: `${id}:${b}:${k}`, box: movedBox(was.box, m), at: st.index ?? -1 }));
        }
      else if (bodies[0]) for (const m of maps) bodies[0].box = bodies[0].box.map((v, k) => (k < 3 ? Math.min(v, movedBox(bodies[0].box, m)[k]) : Math.max(v, movedBox(bodies[0].box, m)[k])));
      continue;
    }
    return { refused: `${name} (${type.replace(/Feature$/, "")})` };
  }
  out.sort((a, b) => a.at - b.at);
  return { steps: out.map((o) => o.f), hidden, variables: variablesFor(parameters, exprs), later };
}

/**
 * Whether the bodies the steps built are the file's: as many, and each of the file's matched by one of them of the
 * same volume and box (to a ten-thousandth, and a hundredth of a millimetre at least).
 */
export function sameBodies(built: { volume: number | null; box: number[] }[], exact: { volume: number; box: number[] }[]): boolean {
  if (built.length !== exact.length) return false;
  const used = new Set<number>();
  for (const e of exact) {
    const size = Math.hypot(e.box[3] - e.box[0], e.box[4] - e.box[1], e.box[5] - e.box[2]);
    const tol = Math.max(0.01, size * 1e-4);
    const i = built.findIndex((b, j) => !used.has(j) && b.volume !== null && Math.abs(b.volume - e.volume) <= Math.max(1e-3, Math.abs(e.volume) * 1e-4) && b.box.length === 6 && b.box.every((v, k) => Math.abs(v - e.box[k]) <= tol));
    if (i < 0) return false;
    used.add(i);
  }
  return true;
}

