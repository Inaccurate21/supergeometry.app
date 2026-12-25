// An .f3d file's timeline made our own steps (pure: no app, no kernel).
//
// A design whose every step we have the same of - its sketches, extrusions (new body, join, cut, intersect; a
// distance one way or both, or through everything) and constant fillets - comes in as those steps, its sizes driven
// by the file's parameters where their formulas name them. Whether the steps build the file's bodies is checked
// after, by the app (io/insert.ts): built, each body has to come out as the file has it, else the file's exact
// bodies come in instead. Any step we have nothing the same of, and the design comes in as exact bodies: `refused`
// says which.

import type { AxisRef, EdgeRef, FaceRef, Feature, HoleFrom, PathRef, PlaneDef, RegionRef, SketchEntity, Vec3 } from "../doc/types";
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

/** The edges of the bodies `features` build at each spot (mm): the one whose middle is there - or all of a face's. The kernel's "edgesAt". */
export type EdgesAt = (features: Feature[], spots: ({ mid: Vec3; length: number } | { face: FaceRef })[]) => Promise<EdgeRef[][]>;

/** What the steps can be asked for beside their faces, and which way to take what the file leaves open (see `asked`). */
export interface F3dStepsMore {
  edgesAt?: EdgesAt;
  guess?: number[];
}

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
  /**
   * What the file does not say plainly (which corner a box is placed by, which side a bevel's first distance is on):
   * how many ways there are to take each, in the order they came up. `guess` picks one of each (missing: the first);
   * the ways are tried until the bodies come out as the file has them (tryF3dSteps).
   */
  asked: number[];
}

const CM = 10;
/** Steps that change nothing a body is made of: a construction plane (the sketches on it stand where it put them). */
const NOTHING = new Set(["ConstructionPlane", "ConstructionAxis", "ConstructionPoint"]);
/**
 * Steps about where components stand and how they move, how the timeline is set out, and pictures: no body changes its
 * shape by them. (Where a component's bodies end up is checked with everything else: against the file's.)
 */
for (const t of ["Joint", "JointFeature", "JointOrigin", "JointOriginFeature", "AsBuiltJoint", "AsBuiltJointFeature", "Snapshot", "SnapshotFeature", "Group", "Canvas", "GroundOccurrence", "GeometricRelationship", "GeometricRelationshipFeature", "TangentRelationship", "CreateComponent", "ComponentFromBodies", "ComponentFromBodiesFeature", "Occurrence", "CutPasteBodies", "CutPasteBodiesFeature"]) NOTHING.add(t);

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const norm3 = (v: number[]): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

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
export async function makeF3dSteps(sketches: MadeSketch[], steps: F3dStepJson[], parameters: F3dParameters | null | undefined, newId: (type: string) => string, facesAt?: FacesAt, more: F3dStepsMore = {}): Promise<MadeSteps | { refused: string; asked?: number[] }> {
  const asked: number[] = [];
  const r = await makeSteps(sketches, steps, parameters, newId, facesAt, more, asked);
  return { ...r, asked };
}

async function makeSteps(sketches: MadeSketch[], steps: F3dStepJson[], parameters: F3dParameters | null | undefined, newId: (type: string) => string, facesAt: FacesAt | undefined, more: F3dStepsMore, asked: number[]): Promise<Omit<MadeSteps, "asked"> | { refused: string }> {
  // One of `n` ways to take what the file leaves open.
  const pick = (n: number) => {
    asked.push(n);
    return Math.min(more.guess?.[asked.length - 1] ?? 0, n - 1);
  };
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
    if (!got.every((g) => g)) return null;
    return (got as (FaceRef & { made?: string })[]).map(({ made, ...face }) => (made && madeBy.set(face, made), face));
  };
  // (Which of our steps made each of those faces.)
  const madeBy = new Map<FaceRef, string>();
  const sofarSteps = () => [...out].sort((a, b) => a.at - b.at).map((o) => o.f);
  // The faces steps name, by the body each is on.
  const byBody = (faces: FaceRef[]) => {
    const m = new Map<string, FaceRef[]>();
    for (const f of faces) m.set(f.body, [...(m.get(f.body) ?? []), f]);
    return [...m];
  };
  // The edges steps name - and the edges of a face named among them - on the bodies the steps so far build. Edges on
  // the one body there is go by where they are; with more bodies than one it could be, the kernel says whose they are.
  const edgesOf = async (refs: F3dEdgeJson[]): Promise<EdgeRef[] | { refused: string }> => {
    const edges: EdgeRef[] = [];
    for (const e of refs) {
      if (e.kind === "face") {
        const face = (await facesOf([e as F3dFaceRef]))?.[0];
        const got = face && more.edgesAt ? (await more.edgesAt(sofarSteps(), [{ face }]))[0] : undefined;
        if (!got?.length) return { refused: "its edges" };
        edges.push(...got);
        continue;
      }
      const [a, b, m] = [e.start_point, e.end_point, e.mid_point];
      if (e.kind !== "edge" || !a || !b || !m || typeof e.length !== "number") return { refused: "its edges" };
      const dir = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const l = Math.hypot(dir[0], dir[1], dir[2]);
      const mm = m.map((v) => v * CM) as Vec3;
      // (Its body: the one whose box it is in.)
      const on = bodies.filter((x) => overlap(x.box, [...mm, ...mm]));
      if (on.length === 1) {
        // (A closed edge - a circle's - has its ends together: its way is no way.)
        edges.push({ body: on[0].id, mid: mm, dir: (l > 1e-9 ? dir.map((v) => v / l) : [0, 0, 0]) as Vec3, length: e.length * CM });
        continue;
      }
      const got = more.edgesAt ? (await more.edgesAt(sofarSteps(), [{ mid: mm, length: e.length * CM }]))[0] : undefined;
      if (got?.length !== 1) return { refused: "which body it is on" };
      edges.push(got[0]);
    }
    return edges.filter((e, i) => edges.findIndex((o) => o.body === e.body && Math.abs(o.length - e.length) < 1e-6 && Math.hypot(...o.mid.map((v, k) => v - e.mid[k])) < 1e-6) === i);
  };
  // The one body a join or a cut is kept to, where there are more than one and the file names it.
  const targetOf = (d: Record<string, unknown>, mode: string): { target?: string } => {
    const refs = (d.participantBodies as F3dBodyRef[] | undefined) ?? [];
    if (mode === "new" || bodies.length < 2 || refs.length !== 1) return {};
    const b = bodyOf(refs[0]);
    return b ? { target: b.id } : {};
  };
  const OPS: Record<string, "new" | "join" | "cut" | "intersect"> = { NewBodyFeatureOperation: "new", JoinFeatureOperation: "join", CutFeatureOperation: "cut", IntersectFeatureOperation: "intersect" };
  // A body made, or what a join adds to the one it meets.
  const made = (mode: string, id: string, box: number[], at: number) => {
    if (mode === "new") bodies.push({ id, box, at });
    else if (mode === "join") {
      const b = bodies.find((x) => overlap(x.box, box));
      if (b) b.box = b.box.map((v, k) => (k < 3 ? Math.min(v, box[k]) : Math.max(v, box[k])));
    }
  };
  // A point a step names (mm): a construction or sketch point, a corner, the origin.
  const pointsAt = new Map<number, Vec3>();
  const pointOf = (r: { kind?: string; origin?: string | null; point?: number[]; timeline_index?: number | null; sketch_timeline_index?: number; id?: string; geometry?: { origin?: number[]; center?: number[] } } | undefined): Vec3 | null => {
    if (!r) return null;
    if (r.origin === "Origin") return [0, 0, 0];
    const p = r.point ?? r.geometry?.origin ?? (r.kind === "edge" ? r.geometry?.center : undefined);
    if (p?.length === 3 && r.kind !== "sketch_entity") return p.map((v) => v * CM) as Vec3;
    if (typeof r.timeline_index === "number" && pointsAt.has(r.timeline_index)) return pointsAt.get(r.timeline_index)!;
    if (r.kind === "sketch_entity" && typeof r.sketch_timeline_index === "number") {
      const on = byIndex.get(r.sketch_timeline_index);
      const e = on?.sketch.entities.find((x) => x.id === r.id);
      if (on && e?.kind === "point") return onPlane(on.sketch.plane, (e as unknown as { at: number[] }).at);
    }
    return null;
  };
  const onPlane = (pl: PlaneDef, [u, v]: number[], w = 0): Vec3 => {
    const y = cross(pl.normal, pl.xDir);
    return [0, 1, 2].map((k) => pl.origin[k] + pl.xDir[k] * u + y[k] * v + pl.normal[k] * w) as Vec3;
  };
  // The box round shapes of a plane (`pts`, plane-local) carried from `t0` to `t1` along its normal.
  const boxOn = (pl: PlaneDef, pts: number[][], t0 = 0, t1 = 0) => {
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const p of pts)
      for (const t of [t0, t1]) {
        const w = onPlane(pl, p, t);
        for (let k = 0; k < 3; k++) ((box[k] = Math.min(box[k], w[k])), (box[k + 3] = Math.max(box[k + 3], w[k])));
      }
    return box;
  };
  // A sketch of ours the file has none of (a primitive's outline): put in before its step, hidden.
  const drawn = (name: string, plane: PlaneDef, entities: SketchEntity[], at: number): { kind: "profile"; sketch: string; regions: RegionRef[] } => {
    const id = newId("sketch");
    out.push({ at, f: { id, name, type: "sketch", plane, entities } as Feature });
    hidden.push(id);
    return { kind: "profile", sketch: id, regions: arrangement(entities).regions.map(regionRef) };
  };
  // Where a primitive or a coil stands: its placement in the frame of the plane it is on (cm, rows), as a plane of ours.
  const frameOf = (d: Record<string, unknown>): PlaneDef | null => {
    const I = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
    const [A, B] = [(d.frame as number[][] | undefined) ?? I, (d.placement as number[][] | undefined) ?? I];
    if (A.length < 3 || B.length < 3) return null;
    const M = [0, 1, 2].map((i) => [0, 1, 2, 3].map((j) => A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j] + (j === 3 ? A[i][3] : 0)));
    const col = (j: number) => M.map((r) => r[j]);
    if ([0, 1, 2].some((j) => Math.abs(Math.hypot(...col(j)) - 1) > 1e-6) || Math.hypot(...cross(col(0), col(1)).map((v, k) => v - col(2)[k])) > 1e-6) return null;
    return { origin: col(3).map((v) => v * CM) as Vec3, xDir: col(0) as Vec3, normal: col(2) as Vec3 };
  };
  let later = 0;
  const axesAt = new Map<number, AxisRef>();
  type LineJson = { origin?: number[]; direction?: number[]; startPoint?: number[]; endPoint?: number[]; axis?: number[] };
  // An axis a step names: a line of a sketch (followed), the X, Y or Z axis, or the line the file keeps with it (cm).
  const axisOf = (a: { kind?: string; sketch_timeline_index?: number; id?: string; origin?: string | null; timeline_index?: number | null; geometry?: LineJson; start_point?: number[]; end_point?: number[] } | undefined, line3?: { origin?: number[]; direction?: number[] }): AxisRef | null => {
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
    // (A construction axis of the timeline's, a straight edge, a round face's axis: where it lies, not followed.)
    if (a?.kind === "construction_axis" && typeof a.timeline_index === "number" && axesAt.has(a.timeline_index)) return axesAt.get(a.timeline_index)!;
    if (a?.kind === "construction_axis" || a?.kind === "face") {
      const g = lineOf(a.geometry);
      if (g) return g;
    }
    if (a?.kind === "edge") {
      const e = straightEdge(a as F3dEdgeJson, "");
      if (e) return { origin: e.a, dir: e.edge.dir };
    }
    if (line3?.origin?.length === 3 && line3.direction?.length === 3) {
      const l = Math.hypot(line3.direction[0], line3.direction[1], line3.direction[2]);
      if (l > 1e-9) return { origin: line3.origin.map((v) => v * CM) as Vec3, dir: line3.direction.map((v) => v / l) as Vec3 };
    }
    return null;
  };
  const lineOf = (g: LineJson | undefined): AxisRef | null => {
    const o = g?.origin ?? g?.startPoint;
    const v = g?.direction ?? g?.axis ?? (g?.startPoint && g.endPoint ? g.endPoint.map((x, k) => x - g.startPoint![k]) : undefined);
    const l = v?.length === 3 ? Math.hypot(v[0], v[1], v[2]) : 0;
    return o?.length === 3 && l > 1e-9 ? { origin: o.map((x) => x * CM) as Vec3, dir: v!.map((x) => x / l) as Vec3 } : null;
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
  // A path of a sketch's curves, or along edges of the bodies so far.
  const pathAt = async (v: unknown): Promise<PathRef | null> => {
    const sk = pathOf(v);
    if (sk) return sk;
    const items = Array.isArray(v) ? (v as { entity?: F3dEdgeJson }[]) : [];
    if (!items.length || items.some((it) => it.entity?.kind !== "edge")) return null;
    const edges = await edgesOf(items.map((it) => it.entity!));
    return "refused" in edges ? null : { kind: "edges", edges };
  };
  // A flat face or a plane a step names, as a plane: with the face of ours it is, to follow.
  const flatOf = async (r: (F3dFaceRef & Parameters<typeof planeOf>[0]) | undefined): Promise<{ plane: PlaneDef; face?: FaceRef } | null> => {
    if (r?.kind !== "face") {
      const plane = planeOf(r);
      return plane ? { plane } : null;
    }
    const n = r.normal_at_point;
    if (r.point_on_face?.length !== 3 || n?.length !== 3) return null;
    const type = (r as { geometry?: { type?: string } }).geometry?.type;
    if (type && type !== "Plane") return null;
    const x = Math.abs(n[0]) < 0.9 ? cross([1, 0, 0], n) : cross([0, 1, 0], n);
    const xl = Math.hypot(x[0], x[1], x[2]);
    const face = (await facesOf([r]))?.[0];
    return { plane: { origin: r.point_on_face.map((v) => v * CM) as Vec3, normal: n as Vec3, xDir: x.map((v) => v / xl) as Vec3 }, ...(face ? { face } : {}) };
  };
  // A path of a sketch's curves as points along it, end to end (null: they do not meet).
  const pathPoints = (sk: MadeSketch, ids: string[]): Vec3[] | null => {
    const runs = arrangement(sk.entities.filter((e) => ids.includes(e.id))).prims.map((pr) => Array.from({ length: 401 }, (_, i) => onPlane(sk.plane, evalPrim(pr, i / 400))));
    const far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    let line = runs.shift();
    while (line && runs.length) {
      const [s0, s1] = [line[0], line[line.length - 1]];
      const i = runs.findIndex((r) => [r[0], r[400]].some((p) => far(p, s0) < 1e-4 || far(p, s1) < 1e-4));
      if (i < 0) return null;
      const r = runs.splice(i, 1)[0];
      if (far(r[0], s1) < 1e-4) line = [...line, ...r.slice(1)];
      else if (far(r[400], s1) < 1e-4) line = [...line, ...r.reverse().slice(1)];
      else if (far(r[400], s0) < 1e-4) line = [...r, ...line.slice(1)];
      else line = [...r.reverse(), ...line.slice(1)];
    }
    return line ?? null;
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
    if (type === "ConstructionAxis") {
      const g = lineOf(d.geometry as LineJson | undefined);
      if (g && typeof st.index === "number") axesAt.set(st.index, g);
      continue;
    }
    if (type === "ConstructionPoint") {
      const g = d.geometry as number[] | undefined;
      if (Array.isArray(g) && g.length === 3 && typeof st.index === "number") pointsAt.set(st.index, g.map((v) => v * CM) as Vec3);
      continue;
    }
    if (NOTHING.has(type)) continue;
    if (!type) return { refused: `${name} (?)` };
    if (type === "ExtrudeFeature") {
      const mode = OPS[String(d.operation)];
      if (!mode) return { refused: `${name}: ${String(d.operation ?? "its operation")}` };
      const twoSides = !!d.hasTwoExtents || d.extentType === "TwoSidesFeatureExtentType";
      if (!["OneSideFeatureExtentType", "SymmetricFeatureExtentType", "TwoSidesFeatureExtentType"].includes(String(d.extentType))) return { refused: `${name}: its extent` };
      const taperRad = Number((d.taperAngleOne as F3dParam | undefined)?.value ?? 0);
      const taper2 = Number((d.taperAngleTwo as F3dParam | undefined)?.value ?? 0);
      const startDef = (d.startExtent ?? {}) as { _type?: string; offset?: F3dParam; entity?: Parameters<typeof flatOf>[0] };
      let startAt = startDef._type === "OffsetStartDefinition" ? Number(startDef.offset?.value ?? NaN) * CM : 0;
      if (startDef._type === "FromEntityStartDefinition") {
        // From a face or a plane along the sketch's: as far from the sketch as that is, and its offset from there.
        const from = await flatOf(startDef.entity);
        const pl = byIndex.get((d.profile as { sketch_timeline_index?: number }[] | undefined)?.[0]?.sketch_timeline_index ?? -1)?.sketch.plane;
        if (!from || !pl || Math.abs(Math.abs(dot(from.plane.normal, pl.normal)) - 1) > 1e-6) return { refused: `${name}: where it starts` };
        const off = Number(startDef.offset?.value ?? 0) * CM;
        startAt = dot(from.plane.origin.map((v, k) => v - pl.origin[k]), pl.normal) + (Math.abs(off) > 1e-9 ? (pick(2) ? -off : off) : 0);
      } else if (startDef._type !== "ProfilePlaneStartDefinition" && startDef._type !== "OffsetStartDefinition") return { refused: `${name}: where it starts` };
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
      const pl = sk.sketch.plane;
      type Extent = { _type?: string; distance?: F3dParam; offset?: F3dParam; isSymmetric?: boolean; isFullLength?: boolean; isPositiveDirection?: boolean; entity?: Parameters<typeof flatOf>[0] & Parameters<typeof pointOf>[0] };
      const e1 = (d.extentOne ?? {}) as Extent;
      const symmetric = d.extentType === "SymmetricFeatureExtentType" || !!e1.isSymmetric || e1._type === "SymmetricExtentDefinition";
      // The way: the file's, against the sketch's normal.
      const x = st._f3d?.extrude ?? {};
      const way = (x.direction_vector?.length === 3 ? Math.sign(dot(x.direction_vector, pl.normal)) || 1 : 1) * (Math.sign(x.direction ?? 1) || 1);
      // One side of it: how far it goes (`by`, its sign the way), through everything, or up to a face, a plane or a point.
      type Side = { by: number; extent?: "through" | "to"; to?: { face?: FaceRef; plane?: PlaneDef }; p?: F3dParam; half?: boolean };
      const sideOf = async (e: Extent, w: number): Promise<Side | { refused: string }> => {
        if (e._type === "AllExtentDefinition" || e._type === "ThroughAllExtentDefinition") return { by: !twoSides && typeof e.isPositiveDirection === "boolean" ? (e.isPositiveDirection ? 1 : -1) : w, extent: "through" };
        if (e._type === "ToEntityExtentDefinition") {
          const at = e.entity?.kind === "face" || e.entity?.kind === "construction_plane" ? await flatOf(e.entity) : null;
          const round = !at && e.entity?.kind === "face" ? (await facesOf([e.entity as F3dFaceRef]))?.[0] : undefined;
          const spot = !at && !round ? pointOf(e.entity) : null;
          if (!at && !round && !spot) return { refused: `${name}: what it goes up to` };
          const off = Number(e.offset?.value ?? 0) * CM;
          if (round) return Math.abs(off) > 1e-9 ? { refused: `${name}: what it goes up to` } : { by: w, extent: "to", to: { face: round } };
          const plane = at?.plane ?? { origin: spot!, xDir: pl.xDir, normal: pl.normal };
          const ahead = Math.sign(dot(plane.origin.map((v, k) => v - pl.origin[k]), pl.normal) - startAt) || w;
          if (Math.abs(off) < 1e-9) return { by: ahead, extent: "to", to: at?.face ? { face: at.face } : { plane } };
          // (On past it by the offset, or short of it by as much.)
          const by = (pick(2) ? -off : off) * ahead * (Math.sign(dot(plane.normal, pl.normal)) || 1);
          return { by: ahead, extent: "to", to: { plane: { ...plane, origin: plane.origin.map((v, k) => v + plane.normal[k] * by) as Vec3 } } };
        }
        if (e._type !== "DistanceExtentDefinition" && e._type !== "SymmetricExtentDefinition") return { refused: `${name}: its extent` };
        const half = e._type === "SymmetricExtentDefinition" && !!e.isFullLength;
        const value = (Number(e.distance?.value ?? NaN) * CM) / (half ? 2 : 1);
        if (!Number.isFinite(value) || Math.abs(value) < 1e-9) return { refused: `${name}: its distance` };
        return { by: w * value, p: e.distance, half };
      };
      const one = await sideOf(e1, way);
      if ("refused" in one) return one;
      const two = twoSides && !symmetric ? await sideOf((d.extentTwo ?? {}) as Extent, -way) : null;
      if (two && "refused" in two) return two;
      // A taper: the sides lean (the file's angle out is our draft in, negative).
      const draftOf = (t: number) => (Math.abs(t) > 1e-9 ? (-t * 180) / Math.PI : 0);
      // (Shapes apart are a body each: ours `id`, `id:2`...)
      const push = (at: number, label: string, side: Side, start: number, draft: number, as: string, on: { target?: string }, plain = true) => {
        const expr = plain && side.p ? formulaOf(side.p, known) : undefined;
        if (expr) exprs.push(expr);
        const sized = expr && side.half ? `(${expr}) / 2` : expr;
        // (A formula of the file's against the way: its own sign, ours the other.)
        const id = newId("extrude");
        out.push({
          at,
          f: {
            id,
            name: label,
            type: "extrude",
            source: { kind: "profile", sketch: sk.id, regions },
            distance: side.by,
            mode: as,
            ...on,
            ...(symmetric ? { symmetric: true } : {}),
            ...(side.extent ? { extent: side.extent } : {}),
            ...(side.to ? { to: side.to } : {}),
            ...(start ? { start } : {}),
            ...(draft ? { draft } : {}),
            ...(thin ?? {}),
            ...(as === "new" ? { separate: true } : {}),
            ...(sized ? { exprs: { distance: way < 0 ? `-(${sized})` : sized } } : {}),
          } as Feature,
        });
        return id;
      };
      // The box one side fills: its shapes carried along the sketch's normal (through everything: as far as there is).
      const boxOf = (side: Side, start: number, draft: number) => {
        const goal = side.to ? side.to.face?.center ?? side.to.plane!.origin : null;
        const reach = side.extent === "through" ? 1e6 * Math.sign(side.by) : goal ? dot(goal.map((v, k) => v - pl.origin[k]), pl.normal) - start : side.by;
        const lean = draft < 0 ? Math.abs(reach) * Math.tan((-draft * Math.PI) / 180) : 0;
        const pts = lean ? outline.flatMap(([u, v]) => [[u - lean, v - lean], [u + lean, v + lean]]) : outline;
        return symmetric ? boxOn(pl, pts, -Math.abs(reach), Math.abs(reach)) : boxOn(pl, pts, start, start + reach);
      };
      const at = st.index ?? Infinity;
      const on = targetOf(d, mode);
      const plainTwo = !!two && !one.extent && !two.extent && !startAt && Math.abs(taperRad) < 1e-9 && Math.abs(taper2) < 1e-9;
      if (two && !plainTwo) {
        // Both ways, each its own end or lean: two steps from the sketch, the second joined to (cut, too) what the
        // first did.
        if (mode === "intersect" || (mode === "new" && regions.length > 1)) return { refused: `${name}: its second side` };
        const id = push(at, name, one, startAt, draftOf(taperRad), mode, on);
        const b1 = boxOf(one, startAt, draftOf(taperRad));
        made(mode, id, b1, st.index ?? -1);
        push(at + 0.001, `${name} (second side)`, two, startAt, draftOf(taper2), mode === "new" ? "join" : mode, mode === "new" ? { target: id } : on, false);
        if (mode !== "cut") made("join", id, boxOf(two, startAt, draftOf(taper2)), st.index ?? -1);
        continue;
      }
      // Both ways, each its own distance: from the far end of the second side, as far as both.
      const whole: Side = two ? { by: one.by - two.by } : one;
      const start = two ? two.by : startAt;
      const id = push(at, name, whole, start, draftOf(taperRad), mode, on);
      const box = boxOf(whole, start, draftOf(taperRad));
      made(mode, id, box, st.index ?? -1);
      if (mode === "new") for (let k = 2; k <= regions.length; k++) bodies.push({ id: `${id}:${k}`, box: [...box], at: st.index ?? -1 });
      continue;
    }
    if (type === "FilletFeature" || type === "ChamferFeature") {
      const fillet = type === "FilletFeature";
      type EdgeSetJson = { _type?: string; radius?: F3dParam; startRadius?: F3dParam; endRadius?: F3dParam; midRadii?: F3dParam[]; midPositions?: F3dParam[]; offsetOne?: F3dParam; offsetTwo?: F3dParam; chordLength?: F3dParam; distance?: F3dParam; distanceOne?: F3dParam; distanceTwo?: F3dParam; angle?: F3dParam; isFlipped?: boolean; continuity?: string; edges?: F3dEdgeJson[] };
      const sets = (d.edgeSets as EdgeSetJson[] | undefined) ?? [];
      if (!bodies.length) return { refused: `${name}: which body it is on` };
      if (!sets.length) return { refused: `${name}: its edges` };
      for (const [k, set] of sets.entries()) {
        // (A chamfer's kind: said of it whole, its sets by what they hold.)
        const kind = String(set._type ?? (fillet ? "" : d.chamferType) ?? "").replace(/^(TwoDistances|EqualDistance|DistanceAndAngle)Chamfer(Type|EdgeSet)$/, "$1");
        let p: F3dParam | undefined;
        let more2: Record<string, unknown> = {};
        const mm = (v: F3dParam | undefined) => Number(v?.value ?? NaN) * CM;
        const refs = set.edges ?? [];
        if (kind === "ConstantRadiusFilletEdgeSet") p = param(set.radius);
        else if (kind === "ChordLengthFilletEdgeSet") (p = param(set.chordLength)), (more2 = { chord: true });
        else if (kind === "VariableRadiusFilletEdgeSet") {
          // (From one end of the edge to the other: which end the first radius is at, the file's way along the edge.)
          p = param(set.startRadius);
          const r2 = mm(set.endRadius);
          if (!(r2 >= 0)) return { refused: `${name}: its size` };
          // (Radii in between, each at its share of the way.)
          const mids = (set.midRadii ?? []).map((v, i) => ({ at: Number(set.midPositions?.[i]?.value ?? NaN) * 100, radius: mm(v) }));
          if (mids.some((m) => !(m.at > 0 && m.at < 100 && m.radius > 0))) return { refused: `${name}: its size` };
          more2 = { radius2: r2, ...(mids.length ? { mids } : {}), ...(pick(2) ? { flip: true } : {}) };
        } else if (kind === "AsymmetricFilletEdgeSet") {
          // (Which of the two faces the first is along: the file's way of telling them, so both are tried.)
          p = param(set.offsetOne);
          const d2 = mm(set.offsetTwo);
          if (!(d2 > 0)) return { refused: `${name}: its size` };
          more2 = { uneven: d2, ...(!!set.isFlipped !== !!pick(2) ? { flip: true } : {}) };
        } else if (kind === "FullRoundFilletEdgeSet" && refs.length === 1 && refs[0].kind === "face") {
          // The face rounded away whole: between two of its edges across from each other - the longer two, or the others.
          const all = await edgesOf(refs);
          if ("refused" in all || all.length !== 4) return { refused: `${name}: its edges` };
          const by = [...all].sort((a, b) => b.length - a.length);
          const across = by.slice(1).sort((a, b) => Math.abs(dot(b.dir, by[0].dir)) - Math.abs(dot(a.dir, by[0].dir)))[0];
          const longer = [by[0], across];
          const two = pick(2) ? all.filter((e) => !longer.includes(e)) : longer;
          out.push({ at: (st.index ?? Infinity) + k / 100, f: { id: newId("fillet"), name: sets.length > 1 ? `${name} ${k + 1}` : name, type: "fillet", edges: two, radius: 1, full: true } as Feature });
          continue;
        } else if (kind === "EqualDistance") p = param(set.distance);
        else if (kind === "TwoDistances") {
          p = param(set.distanceOne);
          const d2 = mm(set.distanceTwo);
          if (!(d2 > 0)) return { refused: `${name}: its size` };
          more2 = { distance2: d2, ...(!!set.isFlipped !== !!pick(2) ? { flip: true } : {}) };
        } else if (kind === "DistanceAndAngle") {
          p = param(set.distance);
          const angle = (Number(set.angle?.value ?? NaN) * 180) / Math.PI;
          if (!(angle > 0 && angle < 180)) return { refused: `${name}: its size` };
          more2 = { angle, ...(!!set.isFlipped !== !!pick(2) ? { flip: true } : {}) };
        } else return { refused: `${name}: ${set._type ?? "its kind"}` };
        const radius = mm(p);
        if (!(radius > 0)) return { refused: `${name}: its size` };
        if (fillet && set.continuity === "CurvatureSurfaceContinuityType") more2.g2 = true;
        const edges = await edgesOf(refs);
        if ("refused" in edges) return { refused: `${name}: ${edges.refused}` };
        if (!edges.length) return { refused: `${name}: its edges` };
        // (Several edges: the radii run along the whole run of them.)
        if (more2.radius2 !== undefined && edges.length > 1) more2.alongRun = true;
        const expr = formulaOf(p, known);
        if (expr) exprs.push(expr);
        out.push({ at: (st.index ?? Infinity) + k / 100, f: { id: newId(fillet ? "fillet" : "chamfer"), name: sets.length > 1 ? `${name} ${k + 1}` : name, type: fillet ? "fillet" : "chamfer", edges, radius, ...more2, ...(expr ? { exprs: { radius: expr } } : {}) } as Feature });
      }
      continue;
    }
    if (type === "RevolveFeature") {
      const mode = OPS[String(d.operation)];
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
        const target = mode === "new" ? null : bodies.length === 1 ? bodies[0].id : targetOf(d, mode).target;
        if (target === undefined) return { refused: `${name}: which body it is on` };
        out.push({ at: st.index ?? Infinity, f: { id, name, type: "revolve", source: { kind: "profile", sketch: sk.id, regions }, axis, angle: total, mode: "new" } as Feature });
        out.push({ at: (st.index ?? Infinity) + 0.001, f: { id: newId("transform"), name: `${name} (turned)`, type: "transform", bodies: [id], copy: false, op: { kind: "move", translate: [0, 0, 0], rotate: { origin: axis.origin, axis: axis.dir, angle: (-rad2 * 180) / Math.PI } } } as Feature });
        if (target) out.push({ at: (st.index ?? Infinity) + 0.002, f: { id: newId("boolean"), name: `${name} (${mode})`, type: "boolean", op: mode === "join" ? "union" : mode === "cut" ? "subtract" : "intersect", target, tools: [id] } as Feature });
      } else out.push({ at: st.index ?? Infinity, f: { id, name, type: "revolve", source: { kind: "profile", sketch: sk.id, regions }, axis, angle, mode, ...targetOf(d, mode), ...(expr ? { exprs: { angle: expr } } : {}) } as Feature });
      // (Its box: unknown before it is built - as big as the sketch's shapes swung round the axis can be.)
      if (mode === "new") {
        const r = Math.max(...shapes.outline.map(([u, v]) => Math.hypot(u, v))) + Math.hypot(...sk.sketch.plane.origin.map((v, k) => v - axis!.origin[k]));
        bodies.push({ id, box: [...axis.origin.map((v) => v - r), ...axis.origin.map((v) => v + r)], at: st.index ?? -1 });
      }
      continue;
    }
    if (type === "LoftFeature") {
      const mode = OPS[String(d.operation)];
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
    if (type === "MoveFeature" || type === "AlignFeature") {
      const m = (d.transform ?? (d.definition as { transform?: number[][] } | undefined)?.transform) as number[][] | undefined;
      const refs = (d.inputEntities as F3dBodyRef[] | undefined) ?? [];
      if (!m || m.length < 3 || !refs.length || refs.some((r) => r.kind !== "body")) return { refused: `${name}: what it moves` };
      const moved = refs.map(bodyOf);
      if (moved.some((b) => !b)) return { refused: `${name}: which body it is on` };
      const R = [0, 1, 2].map((i) => [0, 1, 2].map((j) => m[i][j]));
      const t = [0, 1, 2].map((i) => m[i][3] * CM) as Vec3;
      const det = R[0][0] * (R[1][1] * R[2][2] - R[1][2] * R[2][1]) - R[0][1] * (R[1][0] * R[2][2] - R[1][2] * R[2][0]) + R[0][2] * (R[1][0] * R[2][1] - R[1][1] * R[2][0]);
      // Turned, mirrored and scaled evenly, a step for each there is, in turn: mirrored, scaled, then turned and moved.
      const s = Math.cbrt(Math.abs(det));
      const Q = R.map((row) => row.map((v) => v / s));
      const square = [0, 1, 2].every((i) => [0, 1, 2].every((j) => Math.abs(dot(Q.map((row) => row[i]), Q.map((row) => row[j])) - (i === j ? 1 : 0)) < 1e-6));
      if (!(s > 1e-9) || !square) return { refused: `${name}: a stretch` };
      const ops: Extract<Feature, { type: "transform" }>["op"][] = [];
      let left: Vec3 = t;
      let turned = Q;
      if (det < 0) {
        // (A mirror alone: in its own plane. With a turn: in the plane XY, the turn then the rest of it.)
        const pure = Math.abs(Q[0][0] + Q[1][1] + Q[2][2] - 1) < 1e-6 && [[0, 1], [0, 2], [1, 2]].every(([i, j]) => Math.abs(Q[i][j] - Q[j][i]) < 1e-6);
        const k = [0, 1, 2].reduce((a, b) => (Q[b][b] < Q[a][a] ? b : a), 0);
        const n = pure ? norm3([0, 1, 2].map((i) => ((i === k ? 1 : 0) - Q[i][k]) / 2)) : ([0, 0, 1] as Vec3);
        const by = pure && Math.abs(s - 1) < 1e-9 ? dot(t, n) : 0;
        ops.push({ kind: "mirror", plane: { origin: n.map((v) => (v * by) / 2) as Vec3, normal: n, xDir: norm3(Math.abs(n[0]) < 0.9 ? cross([1, 0, 0], n) : cross([0, 1, 0], n)) } });
        left = t.map((v, i) => v - n[i] * by) as Vec3;
        turned = pure ? [[1, 0, 0], [0, 1, 0], [0, 0, 1]] : Q.map((row) => [row[0], row[1], -row[2]]);
      }
      if (Math.abs(s - 1) > 1e-9) ops.push({ kind: "scale", center: [0, 0, 0], factor: s });
      const turn = rotationOf(turned);
      if (turn || Math.hypot(...left) > 1e-9 || !ops.length) ops.push({ kind: "move", translate: left, ...(turn ? { rotate: { origin: [0, 0, 0] as Vec3, axis: turn.axis, angle: turn.angle } } : {}) });
      ops.forEach((op, i) => out.push({ at: (st.index ?? Infinity) + i / 1000, f: { id: newId("transform"), name: ops.length > 1 ? `${name} ${i + 1}` : name, type: "transform", bodies: moved.map((b) => b!.id), copy: false, op } as Feature }));
      for (const b of moved) b!.box = movedBox(b!.box, (p) => [0, 1, 2].map((i) => R[i][0] * p[0] + R[i][1] * p[1] + R[i][2] * p[2] + t[i]));
      continue;
    }
    if (type === "ShellFeature") {
      // (A wall outside the body, inside it, or on both sides of it.)
      const thickOf = (v: unknown) => Number((v as F3dParam | undefined)?.value ?? 0) * CM;
      const outside = Math.abs(thickOf(d.outsideThickness)) > 1e-9;
      const both = outside && Math.abs(thickOf(d.insideThickness)) > 1e-9;
      const p = param(outside && !both ? d.outsideThickness : d.insideThickness);
      const thickness = thickOf(p);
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
      out.push({ at: st.index ?? Infinity, f: { id: newId("shell"), name, type: "shell", body, faces, thickness, ...(both ? { outer: thickOf(d.outsideThickness) } : outside ? { outside } : {}), ...(expr ? { exprs: { thickness: expr } } : {}) } as Feature });
      continue;
    }
    if (type === "SweepFeature") {
      const mode = OPS[String(d.operation)];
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
      const path = await pathAt(d.path);
      if (!path) return { refused: `${name}: its path` };
      if (path.kind !== "sketch" && Math.abs(taperRad) > 1e-9) return { refused: `${name}: a taper off the path` };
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
      } else if (Math.abs(taperRad) > 1e-9 && circ?.kind === "circle" && path.kind === "sketch") {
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
        const pathSk = path.kind === "sketch" ? [...byIndex.values()].find((b) => b.id === path.sketch)!.sketch : null;
        if (path.kind === "edges") for (const e of path.edges) for (const q of [-0.5, 0.5]) for (let k = 0; k < 3; k++) ((box[k] = Math.min(box[k], e.mid[k] + e.dir[k] * e.length * q)), (box[k + 3] = Math.max(box[k + 3], e.mid[k] + e.dir[k] * e.length * q)));
        if (pathSk && path.kind === "sketch") grow3(pathSk, arrangement(pathSk.entities.filter((e) => path.entities.includes(e.id))).prims.flatMap((pr) => [0, 0.25, 0.5, 0.75, 1].map((t) => evalPrim(pr, t))));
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
      const ext = (d.extentDefinition ?? {}) as { _type?: string; distance?: F3dParam; toEntity?: Parameters<typeof flatOf>[0] };
      const through = ext._type === "AllExtentDefinition" || ext._type === "ThroughAllExtentDefinition";
      const upTo = ext._type === "OneSideToExtentDefinition" ? await flatOf(ext.toEntity) : null;
      const down = upTo ? dot(dir, upTo.plane.normal) : 0;
      const depth = through ? 0 : upTo ? (Math.abs(down) > 1e-9 ? dot(upTo.plane.origin.map((v, k) => v - pos[k] * CM), upTo.plane.normal) / (down / Math.hypot(...dir)) : NaN) : Number(ext.distance?.value ?? NaN) * CM;
      if (!through && !(depth > 0)) return { refused: `${name}: its extent` };
      // (A countersink's cone, as wide across as the file has it: 90° unless said.)
      const sink = (Number((d.countersinkAngle as F3dParam | undefined)?.value ?? Math.PI / 2) * 180) / Math.PI;
      if (head === "countersink" && !(sink > 1 && sink < 179)) return { refused: `${name}: its head` };
      // (Its thread: named by newer files on the hole itself. One drawn is the hole's own; one modelled a step after it.)
      const th = d.thread as { threadInfo?: unknown; isModeled?: boolean; isFullLength?: boolean; isRightHanded?: boolean; threadLength?: F3dParam; threadOffset?: F3dParam } | undefined;
      const ti = (d.tappedHoleInfo ?? d.threadInfo ?? th?.threadInfo) as { threadPitch?: number; threadDesignation?: string; isRightHanded?: boolean; isTapered?: boolean } | undefined;
      const tapped = (!!d.isTapped || d.holeTapType === "TappedHoleTapType") && !!ti?.threadPitch;
      const modelled = tapped && !!th?.isModeled;
      if (modelled && ti?.isTapered) return { refused: `${name}: a taper thread` };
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
          ...(tapped && !modelled ? { fit: "tap", thread: { name: ti!.threadDesignation ?? "", pitch: ti!.threadPitch! * CM } } : {}),
        } as Feature,
      });
      if (modelled) {
        // Cut into the hole's wall: the wall found just below its head, the thread from the mouth in.
        const past = head === "counterbore" ? headDepth : head === "countersink" ? (headDiameter - diameter) / 2 / Math.tan((sink * Math.PI) / 360) : 0;
        const inside = past + Math.min(diameter, through ? diameter : depth - past) * 0.2;
        const side = norm3(Math.abs(into[0]) < 0.9 ? cross([1, 0, 0], into) : cross([0, 1, 0], into));
        const wall = (await facesOf([{ kind: "face", point_on_face: at.map((v, k) => (v + into[k] * inside + (side[k] * diameter) / 2) / CM), normal_at_point: side.map((v) => -v) }]))?.[0];
        if (!wall) return { refused: `${name}: the face it is on` };
        const long = Number(th?.threadLength?.value ?? NaN) * CM;
        const off = Number(th?.threadOffset?.value ?? 0) * CM;
        const lead = into.find((v) => Math.abs(v) > 1e-6) ?? 1;
        const left = th?.isRightHanded === false || ti?.isRightHanded === false;
        out.push({
          at: (st.index ?? Infinity) + 0.001,
          f: { id: newId("thread"), name: `${name} (thread)`, type: "thread", face: wall, pitch: ti!.threadPitch! * CM, ...(left ? { left } : {}), ...(ti!.threadDesignation ? { spec: ti!.threadDesignation } : {}), ...(th?.isFullLength === false && long > 0 ? { length: long, ...(off > 0 ? { offset: off } : {}), from: lead > 0 ? "low" : "high" } : {}) } as Feature,
        });
      }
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
      const cut = refs.map(bodyOf);
      if (!cut.length || cut.some((b) => !b)) return { refused: `${name}: which body it is on` };
      const tools = ((d.splittingTools as unknown[] | undefined) ?? [d.splittingTool]) as (Parameters<typeof flatOf>[0] & F3dBodyRef)[];
      const planes: PlaneDef[] = [];
      const others: string[] = [];
      const faces: FaceRef[] = [];
      for (const t of tools) {
        const flat = t?.kind === "body" ? null : await flatOf(t);
        if (flat) planes.push(flat.plane);
        else if (t?.kind === "body" && bodyOf(t)) others.push(bodyOf(t)!.id);
        else if (t?.kind === "face") {
          const f = (await facesOf([t]))?.[0];
          if (!f) return { refused: `${name}: what it splits with` };
          faces.push(f);
        } else return { refused: `${name}: what it splits with` };
      }
      cut.forEach((b, i) => {
        const id = newId("split");
        const plane = planes[0] ?? { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] };
        out.push({ at: (st.index ?? Infinity) + i / 1000, f: { id, name: cut.length > 1 ? `${name} ${i + 1}` : name, type: "split", body: b!.id, plane, ...(planes.length > 1 ? { planes: planes.slice(1) } : {}), ...(planes.length ? {} : { noPlane: true }), ...(others.length ? { tools: others } : {}), ...(faces.length ? { faces, extend: d.isSplittingToolExtended !== false } : {}) } as Feature });
        // (Both pieces are the split's now: the body kept the first, the second is new. Each its side of the plane,
        // where the plane is square to an axis.)
        const k = planes.length === 1 && !others.length && !faces.length ? plane.normal.findIndex((v) => Math.abs(Math.abs(v) - 1) < 1e-9) : -1;
        const other = [...b!.box];
        if (k >= 0) {
          const at = plane.origin[k];
          const [lo, hi] = [[...b!.box], [...b!.box]];
          lo[k + 3] = Math.min(lo[k + 3], at);
          hi[k] = Math.max(hi[k], at);
          b!.box = lo;
          other.splice(0, 6, ...hi);
        }
        b!.at = st.index ?? -1;
        bodies.push({ id, box: other, at: st.index ?? -1 });
      });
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
    if (type === "RectangularPatternFeature" || type === "CircularPatternFeature" || type === "MirrorFeature" || type === "PathPatternFeature") {
      const skipped = ((d.suppressedElementsIds as number[] | undefined) ?? []).filter((v) => typeof v === "number");
      if (skipped.length && type === "MirrorFeature") return { refused: `${name}: copies left out` };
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
        if (!feats.length || !bodies.length) return { refused: `${name}: which body it is on` };
        // (On the body one of them names, else on any there is.)
        const named = out.map((o) => o.f).filter((f) => feats!.includes(f.id)).map((f) => (f as { target?: string; body?: string; face?: FaceRef }).target ?? (f as { body?: string }).body ?? (f as { face?: FaceRef }).face?.body).find((b) => bodies.some((x) => x.id === b));
        on = [named ?? bodies[bodies.length > 1 ? pick(bodies.length) : 0].id];
      } else if (kind === "FacesPatternType" && inputs.every((r) => r.kind === "face")) {
        // Faces: the steps that made them, again.
        const fs = await facesOf(inputs as F3dFaceRef[]);
        const made = fs?.map((f) => madeBy.get(f));
        if (!fs || new Set(fs.map((f) => f.body)).size !== 1 || made!.some((m) => !m || !out.some((o) => o.f.id === m))) return { refused: `${name}: Faces` };
        feats = [...new Set(made as string[])];
        on = [fs[0].body];
      } else return { refused: `${name}: ${kind.replace(/PatternType$/, "")}` };
      let op: Extract<Feature, { type: "transform" }>["op"];
      let turnsOf: { axis: AxisRef; turns: number[] } | undefined;
      let maps: ((p: number[]) => number[])[] = [];
      if (type === "MirrorFeature") {
        // (Joined with what it mirrors, for bodies: each joined to its image after, below.)
        const plane = planeOf(d.mirrorPlane as Parameters<typeof planeOf>[0]);
        if (!plane) return { refused: `${name}: its plane` };
        op = { kind: "mirror", plane };
        maps = [(p) => p.map((x, i) => x - 2 * dot(p.map((v, j) => v - plane.origin[j]), plane.normal) * plane.normal[i])];
      } else if (type === "CircularPatternFeature") {
        const axis = axisOf(d.axis as Parameters<typeof axisOf>[0], d._f3d_axis as { origin?: number[]; direction?: number[] } | undefined);
        const count = Math.round(Number((d.quantity as F3dParam | undefined)?.value ?? NaN));
        const angle = d.totalAngle ? (Number((d.totalAngle as F3dParam).value) * 180) / Math.PI : 360;
        if (!axis) return { refused: `${name}: its axis` };
        if (!(count >= 2) || !Number.isFinite(angle)) return { refused: `${name}: how many` };
        op = { kind: "circular", axis, count, angle };
        const full = Math.abs(Math.abs(angle) - 360) < 1e-6;
        const turn = angle / (full ? count : count - 1);
        // (Both ways from the first, over part of a turn: as many on as back, one more back when they do not pair up -
        // numbered the ones on first. A whole turn runs one way.)
        const ahead = d.isSymmetric && !full ? count - 1 - Math.floor(count / 2) : count - 1;
        const turns = Array.from({ length: count - 1 }, (_, k) => ({ n: k + 1, by: turn * (k < ahead ? k + 1 : ahead - k - 1) })).filter((t) => !skipped.includes(t.n)).map((t) => t.by);
        if (!turns.length) return { refused: `${name}: how many` };
        maps = turns.map((t) => (p: number[]) => turnAbout(p, axis.origin, axis.dir, t));
        if (turns.length < count - 1 || ahead < count - 1) {
          // Not every place, or both ways: each run of places evenly on from the first is a pattern of its own, any
          // other place a copy turned there.
          turnsOf = { axis, turns };
        }
      } else if (type === "PathPatternFeature") {
        // Copies put along a path of a sketch: from the path's point nearest what they copy (where the file says that
        // is; else the path's start), as far along it each time - each turned as the first is, or turning with the path.
        const path = pathOf(d.path);
        const count = Math.round(Number((d.quantity as F3dParam | undefined)?.value ?? NaN));
        const dist = Number((d.distance as F3dParam | undefined)?.value ?? NaN) * CM;
        if (!path) return { refused: `${name}: its path` };
        if (!(count >= 2) || !Number.isFinite(dist)) return { refused: `${name}: how many` };
        const pathSk = [...byIndex.values()].find((b) => b.id === path.sketch)!.sketch;
        const run = pathPoints(pathSk, path.entities);
        if (!run) return { refused: `${name}: its path` };
        const pts = !!d.isFlipDirection !== !!pick(2) ? [...run].reverse() : run;
        const far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        const sums = [0];
        for (let i = 1; i < pts.length; i++) sums.push(sums[i - 1] + far(pts[i], pts[i - 1]));
        const whole = sums[sums.length - 1];
        const ring = far(pts[0], pts[pts.length - 1]) < 1e-4;
        const spot = (at: number): { p: Vec3; way: Vec3 } | null => {
          const q = ring ? ((at % whole) + whole) % whole : at;
          // (A path right to its end: its points make it a hair shorter than its curves are.)
          if (q < -1e-5 * whole || q > whole * (1 + 1e-5)) return null;
          let i = 1;
          while (i < pts.length - 1 && sums[i] < q - 1e-9) i++;
          const l = sums[i] - sums[i - 1] || 1;
          const k = Math.max(0, Math.min(1, (q - sums[i - 1]) / l));
          return { p: pts[i].map((v, n) => pts[i - 1][n] + (v - pts[i - 1][n]) * k) as Vec3, way: pts[i].map((v, n) => (v - pts[i - 1][n]) / l) as Vec3 };
        };
        const centre = (d._f3d_objects_center as number[] | undefined)?.map((v) => v * CM);
        let from = 0;
        if (centre?.length === 3) {
          let best = Infinity;
          for (let i = 1; i < pts.length; i++) {
            const v = pts[i].map((x, n) => x - pts[i - 1][n]);
            const l = sums[i] - sums[i - 1];
            const k = l > 0 ? Math.max(0, Math.min(1, dot(centre.map((x, n) => x - pts[i - 1][n]), v) / (l * l))) : 0;
            const off = far(centre, pts[i - 1].map((x, n) => x + v[n] * k));
            if (off < best - 1e-9) (best = off), (from = sums[i - 1] + l * k);
          }
        }
        const step = Math.abs(d.patternDistanceType === "ExtentPatternDistanceType" ? dist / (ring && Math.abs(Math.abs(dist) - whole) < 1e-3 * whole ? count : count - 1) : dist);
        // (Both ways from the first, as a circular pattern is.)
        const ahead = d.isSymmetric ? count - 1 - Math.floor(count / 2) : count - 1;
        const up = pathSk.plane.normal;
        const first = spot(from)!;
        const offsets: Vec3[] = [];
        const turns: { about: Vec3; axis: Vec3; angle: number }[] = [];
        for (let i = 1; i < count; i++) {
          if (skipped.includes(i)) continue;
          const q = spot(from + step * (i <= ahead ? i : ahead - i));
          if (!q) return { refused: `${name}: its path` };
          offsets.push(q.p.map((v, k) => v - first.p[k]) as Vec3);
          turns.push({ about: first.p, axis: up, angle: d.isOrientationAlongPath ? (Math.atan2(dot(cross(first.way, q.way), up), dot(first.way, q.way)) * 180) / Math.PI : 0 });
        }
        if (!offsets.length) return { refused: `${name}: how many` };
        const turning = turns.some((t) => Math.abs(t.angle) > 1e-9);
        op = { kind: "points", offsets, ...(turning ? { turns } : {}) };
        maps = offsets.map((o, k) => (p: number[]) => turnAbout(p, turns[k].about, turns[k].axis, turns[k].angle).map((x, i) => x + o[i]));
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
      if (turnsOf) {
        const { axis, turns } = turnsOf;
        // Two places a step repeated at: a circular pattern of two, the turn between them its angle.
        turns.forEach((angle, i) => {
          const id = newId("transform");
          out.push({ at: (st.index ?? Infinity) + i / 1000, f: { id, name: `${name} ${i + 1}`, type: "transform", bodies: on, copy: true, ...(feats ? { steps: feats } : {}), op: feats ? { kind: "circular", axis, count: 2, angle } : { kind: "move", translate: [0, 0, 0], rotate: { origin: axis.origin, axis: axis.dir, angle } } } as Feature });
          for (const b of on) {
            const was = bodies.find((x) => x.id === b)!;
            if (!feats) bodies.push({ id: `${id}:${b}:0`, box: movedBox(was.box, maps[i]), at: st.index ?? -1 });
            else was.box = was.box.map((v, k) => (k < 3 ? Math.min(v, movedBox(was.box, maps[i])[k]) : Math.max(v, movedBox(was.box, maps[i])[k])));
          }
        });
        continue;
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
      else {
        const b = bodies.find((x) => x.id === on[0]);
        if (b) for (const m of maps) b.box = b.box.map((v, k) => (k < 3 ? Math.min(v, movedBox(b.box, m)[k]) : Math.max(v, movedBox(b.box, m)[k])));
      }
      continue;
    }
    const at = st.index ?? Infinity;
    const size = (v: unknown) => Number((v as F3dParam | undefined)?.value ?? NaN) * CM;
    if (["BoxFeature", "CylinderFeature", "SphereFeature", "TorusFeature", "CoilFeature"].includes(type)) {
      // A primitive: its outline drawn on the plane it stands on (upright through its axis, for a round one) and pulled
      // up or turned - as Create makes ours.
      const mode = OPS[String(d.operation)];
      if (!mode) return { refused: `${name}: ${String(d.operation ?? "its operation")}` };
      const pl = frameOf(d);
      if (!pl) return { refused: `${name}: where it stands` };
      const on = targetOf(d, mode);
      const up: PlaneDef = { origin: pl.origin, xDir: pl.xDir, normal: cross(pl.xDir, pl.normal) as Vec3 };
      const axis: AxisRef = { origin: pl.origin, dir: pl.normal };
      const pull = (entities: SketchEntity[], h: F3dParam | undefined, start = 0) => {
        const source = drawn(`${name} outline`, pl, entities, at);
        const id = newId("extrude");
        const expr = formulaOf(h, known);
        if (expr) exprs.push(expr);
        out.push({ at: at + 0.001, f: { id, name, type: "extrude", source, distance: size(h), mode, ...on, ...(start ? { start } : {}), ...(expr ? { exprs: { distance: expr } } : {}) } as Feature });
        return id;
      };
      const spin = (entities: SketchEntity[], angle = 360, travel?: number, flare?: number) => {
        const source = drawn(`${name} outline`, up, entities, at);
        const id = newId("revolve");
        out.push({ at: at + 0.001, f: { id, name, type: "revolve", source, axis, angle, mode, ...on, ...(travel ? { travel } : {}), ...(flare ? { flare } : {}) } as Feature });
        return id;
      };
      const eid = (k: string) => `${newId("sketch")}-${k}`;
      if (type === "BoxFeature") {
        const [w, l, h] = [size(d.distanceX), size(d.distanceY), size(d.distanceZ)];
        if (!(w > 0 && l > 0) || !(Math.abs(h) > 1e-9)) return { refused: `${name}: its size` };
        // (Placed by its corner, by the middle of its base, or by its own middle: the file does not say.)
        const by = pick(3);
        const c: [number, number] = by ? [0, 0] : [w / 2, l / 2];
        const start = by === 2 ? -h / 2 : 0;
        const id = pull([{ id: eid("r"), kind: "rect", center: c, w, h: l, rotation: 0 } as SketchEntity], param(d.distanceZ), start);
        made(mode, id, boxOn(pl, [[c[0] - w / 2, c[1] - l / 2], [c[0] + w / 2, c[1] + l / 2], [c[0] - w / 2, c[1] + l / 2], [c[0] + w / 2, c[1] - l / 2]], start, start + h), st.index ?? -1);
      } else if (type === "CylinderFeature") {
        const [r, h] = [size(d.diameter) / 2, size(d.height)];
        if (!(r > 0) || !(Math.abs(h) > 1e-9)) return { refused: `${name}: its size` };
        const id = pull([{ id: eid("c"), kind: "circle", center: [0, 0], radius: r } as SketchEntity], param(d.height));
        made(mode, id, boxOn(pl, [[-r, -r], [r, r], [-r, r], [r, -r]], 0, h), st.index ?? -1);
      } else if (type === "SphereFeature") {
        const r = size(d.diameter) / 2;
        if (!(r > 0)) return { refused: `${name}: its size` };
        const id = spin([{ id: eid("a"), kind: "arc", a: [0, -r], m: [r, 0], b: [0, r] } as SketchEntity, { id: eid("ax"), kind: "line", a: [0, -r], b: [0, r] } as SketchEntity]);
        made(mode, id, [...pl.origin.map((v) => v - r), ...pl.origin.map((v) => v + r)], st.index ?? -1);
      } else if (type === "TorusFeature") {
        const [D, t] = [size(d.majorDiameter), size(d.minorDiameter)];
        const where = String(d.torusPosition ?? "CenterTorusPosition");
        const R = D / 2 + (where.startsWith("Inside") ? -t / 2 : where.startsWith("Outside") ? t / 2 : 0);
        if (!(t > 0) || !(R > t / 2)) return { refused: `${name}: its size` };
        const id = spin([{ id: eid("c"), kind: "circle", center: [R, 0], radius: t / 2 } as SketchEntity]);
        const q = R + t / 2;
        made(mode, id, boxOn(pl, [[-q, -q], [q, q], [-q, q], [q, -q]], -t / 2, t / 2), st.index ?? -1);
      } else {
        const kind = String(d.coilType ?? "");
        const [D, wire] = [size(d.diameter), size(d.sectionSize)];
        const lean = Number((d.angle as F3dParam | undefined)?.value ?? 0);
        const flat = kind === "SpiralCoilType";
        if (Math.abs(lean) > 1.5) return { refused: `${name}: its lean` };
        let turns = Number((d.revolutions as F3dParam | undefined)?.value ?? NaN);
        let pitch = size(d.pitch);
        const h = size(d.height);
        if (kind === "RevolutionAndHeightCoilType") pitch = h / turns;
        else if (kind === "PitchAndHeightCoilType") turns = h / pitch;
        const section = String(d.sectionType ?? "CircularCoilSectionType");
        const three = /^Triangular/.test(section);
        if (!/^(Circular|Square|Triangular)/.test(section)) return { refused: `${name}: its section` };
        // (Starting round the plane it stands on, or sitting on it.)
        const onPlane = pick(2);
        // (A triangle of equal sides: the size given is its side, or its height - the file does not say. Its point is
        // away from the axis, or towards it.)
        const side = three && pick(2) ? wire / (Math.sqrt(3) / 2) : wire;
        const deep = three ? (side * Math.sqrt(3)) / 2 : wire;
        const where = String(d.sectionPosition ?? "");
        const R = D / 2 + (where.startsWith("Inside") ? -deep / 2 : where.startsWith("Outside") ? deep / 2 : 0);
        if (!(turns > 0) || !(Math.abs(pitch) > 1e-9) || !(wire > 0) || !(R > deep / 2)) return { refused: `${name}: its size` };
        const v0 = onPlane ? side / 2 : 0;
        const travel = flat ? 0 : pitch * turns;
        // On a cone: wider the higher, or the other way (which of them a lean above nought is, the file does not say).
        const flare = flat ? pitch * turns : Math.abs(lean) > 1e-9 ? travel * Math.tan(lean) * (pick(2) ? -1 : 1) : 0;
        if (!(R + flare > deep / 2)) return { refused: `${name}: it winds in past its axis` };
        const tip = /Internal/.test(section) ? -1 : 1;
        const outline: SketchEntity[] = three
          ? [{ id: eid("t"), kind: "polyline", points: [[R - (tip * deep) / 2, v0 - side / 2], [R + (tip * deep) / 2, v0], [R - (tip * deep) / 2, v0 + side / 2]], closed: true } as SketchEntity]
          : [section.startsWith("Circular") ? ({ id: eid("c"), kind: "circle", center: [R, v0], radius: wire / 2 } as SketchEntity) : ({ id: eid("r"), kind: "rect", center: [R, v0], w: wire, h: wire, rotation: 0 } as SketchEntity)];
        const id = spin(outline, (d.isClockwise ? -1 : 1) * 360 * turns, travel, flare);
        const q = Math.max(R, R + flare) + deep / 2;
        made(mode, id, boxOn(pl, [[-q, -q], [q, q], [-q, q], [q, -q]], v0 - side / 2, v0 + side / 2 + travel), st.index ?? -1);
      }
      continue;
    }
    if (type === "PipeFeature") {
      const mode = OPS[String(d.operation)];
      if (!mode) return { refused: `${name}: ${String(d.operation ?? "its operation")}` };
      const kind = String(d.sectionType ?? "Circular");
      if (!/^(Circular|Square|Triangular)/.test(kind)) return { refused: `${name}: its section` };
      const section = kind.startsWith("Square") ? "square" : kind.startsWith("Triangular") ? "triangle" : undefined;
      const part = (v: unknown, or: number) => Number((v as F3dParam | undefined)?.value ?? or);
      if (Math.abs(part(d.distanceOne, 1) - 1) > 1e-9 || Math.abs(part(d.distanceTwo, 0)) > 1e-9) return { refused: `${name}: its extent` };
      const path = await pathAt(d.path);
      if (!path) return { refused: `${name}: its path` };
      const p = param(d.sectionSize);
      const [diameter, wall] = [size(p), d.isHollow ? size(d.sectionThickness) : undefined];
      if (!(diameter > 0) || (wall !== undefined && !(wall > 0))) return { refused: `${name}: its size` };
      const expr = formulaOf(p, known);
      if (expr) exprs.push(expr);
      const id = newId("pipe");
      out.push({ at, f: { id, name, type: "pipe", path, diameter, ...(section ? { section, ...(section === "triangle" && pick(2) ? { turn: 180 } : {}) } : {}), ...(wall !== undefined ? { wall } : {}), mode, ...targetOf(d, mode), ...(expr ? { exprs: { diameter: expr } } : {}) } as Feature });
      const sk = path.kind === "sketch" ? [...byIndex.values()].find((b) => b.id === path.sketch)!.sketch : null;
      const pts = path.kind === "sketch" ? pathPoints(sk!, path.entities) ?? [] : path.edges.flatMap((e) => [-0.5, 0, 0.5].map((q) => e.mid.map((v, k) => v + e.dir[k] * e.length * q)));
      if (pts.length) made(mode, id, grow([0, 1, 2].map((k) => Math.min(...pts.map((q) => q[k]))).concat([0, 1, 2].map((k) => Math.max(...pts.map((q) => q[k])))), section ? diameter * 0.75 : diameter / 2), st.index ?? -1);
      continue;
    }
    if (type === "DraftFeature") {
      const def = (d.draftDefinition ?? {}) as { angle?: F3dParam; angleOne?: F3dParam; angleTwo?: F3dParam; _type?: string };
      const deg = (v: unknown) => (Number((v as F3dParam | undefined)?.value ?? NaN) * 180) / Math.PI;
      const angle = deg(def.angle ?? def.angleOne);
      const from = await flatOf((d.plane ?? d._f3d_pull_plane) as Parameters<typeof flatOf>[0]);
      if (!from) return { refused: `${name}: its plane` };
      // Leaned both ways from the plane; or from a flat parting tool, square to the same pull.
      const other = deg(d._f3d_angle_two ?? def.angleTwo);
      const back = Number.isFinite(other) && Math.abs(other) > 1e-9 ? other : /Symmetric/.test(String(def._type ?? "")) ? angle : undefined;
      const tools = (d._f3d_parting_tool as Parameters<typeof flatOf>[0][] | undefined) ?? [];
      let plane = from.plane, neutral = from.face;
      if (tools.length) {
        const at2 = tools.length === 1 ? await flatOf(tools[0]) : null;
        if (!at2 || Math.abs(Math.abs(dot(at2.plane.normal, from.plane.normal)) - 1) > 1e-6) return { refused: `${name}: a parting line that is not flat` };
        plane = { ...at2.plane, normal: from.plane.normal, xDir: from.plane.xDir };
        neutral = undefined;
      }
      if (!(Math.abs(angle) > 1e-9)) return { refused: `${name}: its angle` };
      const faces = await facesOf((d.inputFaces as F3dFaceRef[] | undefined) ?? []);
      if (!faces) return { refused: `${name}: the faces it leans` };
      const flip = pick(2);
      byBody(faces).forEach(([body, fs], i) => out.push({ at: at + i / 1000, f: { id: newId("draft"), name, type: "draft", body, faces: fs, plane, ...(neutral ? { neutral } : {}), angle: flip ? -angle : angle, ...(back !== undefined ? { back: flip ? -back : back } : {}) } as Feature }));
      continue;
    }
    if (type === "ScaleFeature") {
      const refs = (d.inputEntities as F3dBodyRef[] | undefined) ?? [];
      const on = refs.map(bodyOf);
      const center = pointOf(d.point as Parameters<typeof pointOf>[0]);
      if (!on.length || on.some((b) => !b)) return { refused: `${name}: which body it is on` };
      if (!center) return { refused: `${name}: where from` };
      const f = [d.scaleFactor, d.xScale, d.yScale, d.zScale].map((v) => Number((v as F3dParam | undefined)?.value ?? NaN));
      const even = d.isUniform !== false;
      const k = even ? [f[0], f[0], f[0]] : f.slice(1);
      if (k.some((v) => !(v > 0))) return { refused: `${name}: how much` };
      out.push({ at, f: { id: newId("transform"), name, type: "transform", bodies: on.map((b) => b!.id), copy: false, op: even ? { kind: "scale", center, factor: k[0] } : { kind: "scaleXYZ", center, factors: k as Vec3 } } as Feature });
      for (const b of on) b!.box = movedBox(b!.box, (p) => p.map((v, i) => center[i] + (v - center[i]) * k[i]));
      continue;
    }
    if (type === "DeleteFaceFeature") {
      const faces = await facesOf((d.deletedFaces as F3dFaceRef[] | undefined) ?? []);
      if (!faces) return { refused: `${name}: the faces it takes away` };
      byBody(faces).forEach(([body, fs], i) => out.push({ at: at + i / 1000, f: { id: newId("deleteGeom"), name, type: "deleteGeom", body, faces: fs, edges: [], vertices: [] } as Feature }));
      continue;
    }
    if (type === "OffsetFacesFeature") {
      const faces = await facesOf((d.inputFaces as F3dFaceRef[] | undefined) ?? []);
      const p = param(d.distance);
      const by = size(p);
      if (!faces) return { refused: `${name}: the faces it moves` };
      if (!(Math.abs(by) > 1e-9)) return { refused: `${name}: its distance` };
      const expr = formulaOf(p, known);
      if (expr) exprs.push(expr);
      // (Each pulled out - or in - of its own body: the faces beside it carried on.)
      faces.forEach((face, i) => out.push({ at: at + i / 1000, f: { id: newId("extrude"), name: faces.length > 1 ? `${name} ${i + 1}` : name, type: "extrude", source: { kind: "face", face }, distance: by, mode: "auto", target: face.body, ...(expr ? { exprs: { distance: expr } } : {}) } as Feature }));
      for (const f of faces) {
        const b = bodies.find((x) => x.id === f.body);
        if (b && by > 0) b.box = grow(b.box, by);
      }
      continue;
    }
    if (type === "MoveFaceFeature") {
      const m = d.transform as number[][] | undefined;
      const faces = await facesOf((d.faces as F3dFaceRef[] | undefined) ?? []);
      if (!faces) return { refused: `${name}: the faces it moves` };
      if (!m || m.length < 3) return { refused: `${name}: how far` };
      const turn = rotationOf([0, 1, 2].map((i) => [0, 1, 2].map((j) => m[i][j])));
      const translate = [0, 1, 2].map((i) => m[i][3] * CM) as Vec3;
      byBody(faces).forEach(([body, fs], i) => {
        out.push({ at: at + i / 1000, f: { id: newId("moveFace"), name, type: "moveFace", ...(fs.length === 1 ? { face: fs[0] } : { faces: fs }), translate, ...(turn ? { rotate: { origin: [0, 0, 0], axis: turn.axis, angle: turn.angle } } : {}) } as Feature });
        const b = bodies.find((x) => x.id === body);
        if (b) b.box = grow(b.box, Math.hypot(...translate));
      });
      continue;
    }
    if (type === "ReplaceFaceFeature") {
      const faces = await facesOf((d.sourceFaces as F3dFaceRef[] | undefined) ?? []);
      const goals = (d.targetFaces as Parameters<typeof flatOf>[0][] | undefined) ?? [];
      if (!faces) return { refused: `${name}: the faces it moves` };
      const goal = goals.length === 1 ? await flatOf(goals[0]) : null;
      const round = goal || goals.length !== 1 || goals[0]?.kind !== "face" ? undefined : (await facesOf([goals[0] as F3dFaceRef]))?.[0];
      if (round) {
        faces.forEach((face, i) => {
          out.push({ at: at + i / 1000, f: { id: newId("replaceFace"), name: faces.length > 1 ? `${name} ${i + 1}` : name, type: "replaceFace", face, plane: { origin: round.center, normal: face.normal, xDir: norm3(Math.abs(face.normal[0]) < 0.9 ? cross([1, 0, 0], face.normal) : cross([0, 1, 0], face.normal)) }, target: round, curved: true } as Feature });
          const b = bodies.find((x) => x.id === face.body);
          const to = bodies.find((x) => x.id === round.body);
          if (b && to) b.box = b.box.map((v, k) => (k < 3 ? Math.min(v, to.box[k]) : Math.max(v, to.box[k])));
        });
        continue;
      }
      if (!goal) return { refused: `${name}: what it goes up to` };
      faces.forEach((face, i) => {
        out.push({ at: at + i / 1000, f: { id: newId("replaceFace"), name: faces.length > 1 ? `${name} ${i + 1}` : name, type: "replaceFace", face, plane: goal.plane, ...(goal.face ? { target: goal.face } : {}) } as Feature });
        const b = bodies.find((x) => x.id === face.body);
        if (b) b.box = grow(b.box, Math.abs(dot(goal.plane.origin.map((v, k) => v - face.center[k]), goal.plane.normal)));
      });
      continue;
    }
    if (type === "CopyPasteBodies" || type === "CopyPasteFeature") {
      const refs = (Array.isArray(d.sourceBody) ? d.sourceBody : d.sourceBody ? [d.sourceBody] : []) as F3dBodyRef[];
      const on = refs.map(bodyOf);
      if (!on.length || on.some((b) => !b)) return { refused: `${name}: which body it copies` };
      const id = newId("transform");
      out.push({ at, f: { id, name, type: "transform", bodies: on.map((b) => b!.id), copy: true, op: { kind: "move", translate: [0, 0, 0] } } as Feature });
      for (const b of on) bodies.push({ id: `${id}:${b!.id}:0`, box: [...b!.box], at: st.index ?? -1 });
      continue;
    }
    if (type === "EmbossFeature") {
      // On a flat face along its sketch, where it was drawn: its shapes from the face out (or, a depth below 0, into it).
      const [across, along, spin] = ["horizontalDistance", "verticalDistance", "rotationAngle"].map((k) => Number((d[k] as F3dParam | undefined)?.value ?? 0));
      const shifted = Math.abs(across) + Math.abs(along) + Math.abs(spin) > 1e-9;
      if (d._f3d_text_profiles) return { refused: `${name}: a text (in the file's own font)` };
      const onto = (d.inputFaces as Parameters<typeof flatOf>[0][] | undefined) ?? [];
      const flat = onto.length === 1 ? await flatOf(onto[0]) : null;
      const shapes = shapesOf(d, name);
      if ("refused" in shapes) return shapes;
      if (!flat && onto.length === 1 && onto[0]?.kind === "face" && !shifted) {
        // A round face: the shapes wrapped round it, raised or sunk.
        const face = (await facesOf([onto[0] as F3dFaceRef]))?.[0];
        const height = size(param(d.depth));
        if (!face) return { refused: `${name}: the face it is on` };
        if (!(Math.abs(height) > 1e-9)) return { refused: `${name}: its depth` };
        out.push({ at, f: { id: newId("wrap"), name, type: "wrap", source: { kind: "profile", sketch: shapes.sk.id, regions: shapes.regions }, face, height } as Feature });
        const b = bodies.find((x) => x.id === face.body);
        if (b && height > 0) b.box = grow(b.box, height);
        continue;
      }
      if (!flat?.face) return { refused: `${name}: the face it is on` };
      const pl = shapes.sk.sketch.plane;
      const facing = dot(pl.normal, flat.plane.normal);
      if (Math.abs(Math.abs(facing) - 1) > 1e-6) return { refused: `${name}: a face across its sketch` };
      const p = param(d.depth);
      const depth = size(p);
      if (!(Math.abs(depth) > 1e-9)) return { refused: `${name}: its depth` };
      const start = dot(flat.plane.origin.map((v, k) => v - pl.origin[k]), pl.normal);
      const id = newId("extrude");
      const source = { kind: "profile", sketch: shapes.sk.id, regions: shapes.regions };
      if (shifted) {
        // Moved on its face, along its sketch's X and Y and turned (about its middle, or the sketch's origin): made on
        // its own, put there, then added to the body or cut from it.
        const [us, vs] = [0, 1].map((k) => shapes.outline.map((q) => q[k]));
        const mid = pick(2) ? [0, 0] : [(Math.min(...us) + Math.max(...us)) / 2, (Math.min(...vs) + Math.max(...vs)) / 2];
        const y = cross(pl.normal, pl.xDir);
        const about = onPlane(pl, mid as [number, number]);
        out.push({ at, f: { id, name, type: "extrude", source, distance: depth * Math.sign(facing), mode: "new", ...(Math.abs(start) > 1e-9 ? { start } : {}) } as Feature });
        out.push({ at: at + 0.001, f: { id: newId("transform"), name: `${name} (move)`, type: "transform", bodies: [id], copy: false, op: { kind: "move", translate: pl.xDir.map((v, k) => v * across * CM + y[k] * along * CM) as Vec3, ...(Math.abs(spin) > 1e-9 ? { rotate: { origin: about, axis: pl.normal, angle: (spin * 180) / Math.PI } } : {}) } } as Feature });
        out.push({ at: at + 0.002, f: { id: newId("boolean"), name: `${name} (join)`, type: "boolean", op: depth > 0 ? "union" : "subtract", target: flat.face.body, tools: [id] } as Feature });
        const b = bodies.find((x) => x.id === flat.face!.body);
        if (b && depth > 0) b.box = grow(b.box, depth);
        continue;
      }
      out.push({ at, f: { id, name, type: "extrude", source, distance: depth * Math.sign(facing), mode: depth > 0 ? "join" : "cut", target: flat.face.body, ...(Math.abs(start) > 1e-9 ? { start } : {}) } as Feature });
      const b = bodies.find((x) => x.id === flat.face!.body);
      if (b && depth > 0) b.box = grow(b.box, depth);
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


/**
 * The timeline's steps, the ones that build the file's bodies: where the file leaves something open (MadeSteps.asked)
 * each way to take it is tried in turn - `make` it that way, `build` it, and see whether the bodies are the file's -
 * at most `most` times.
 */
export async function tryF3dSteps<B extends { volume: number | null; box: number[] }>(
  make: (guess: number[]) => Promise<MadeSteps | { refused: string; asked?: number[] }>,
  build: (steps: Feature[]) => Promise<B[]>,
  exact: { volume: number; box: number[] }[],
  most = 24,
): Promise<{ made: MadeSteps; built: B[] } | { refused?: string; asked?: number[] }> {
  let guess: number[] = [];
  let first: string | undefined;
  let built = false;
  for (let n = 0; n < most; n++) {
    const r = await make(guess);
    if (!("refused" in r)) {
      built = true;
      const b = await build(r.steps);
      if (sameBodies(b, exact)) return { made: r, built: b };
    } else first ??= r.refused;
    // The next way: the last thing asked taken the next way there is, those after it from the first again.
    const asked = r.asked ?? [];
    const next = asked.map((_, i) => guess[i] ?? 0);
    let i = asked.length - 1;
    while (i >= 0 && next[i] + 1 >= asked[i]) i--;
    if (i < 0) break;
    guess = [...next.slice(0, i), next[i] + 1];
  }
  return built ? {} : { refused: first };
}
