// An .f3d file's timeline made our own steps (pure: no app, no kernel).
//
// A design whose every step we have the same of - its sketches, extrusions (new body, join, cut, intersect; a
// distance one way or both, or through everything) and constant fillets - comes in as those steps, its sizes driven
// by the file's parameters where their formulas name them. Whether the steps build the file's bodies is checked
// after, by the app (io/insert.ts): built, each body has to come out as the file has it, else the file's exact
// bodies come in instead. Any step we have nothing the same of, and the design comes in as exact bodies: `refused`
// says which.

import type { AxisRef, EdgeRef, FaceRef, Feature, RegionRef, Vec3 } from "../doc/types";
import { arrangement, regionRef } from "../sketch/regions";
import { formulaOf, parameterTable, variablesFor, type F3dParam, type F3dParameters, type MadeSketch } from "./f3dSketch";
import type { Variable } from "../doc/types";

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
    out.push({ at: s.index ?? -1, f: { id, name: s.name, type: "sketch", plane: s.plane, entities: s.entities, ...(s.constraints.length ? { constraints: s.constraints } : {}) } as Feature });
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
    if (NOTHING.has(type)) continue;
    if (!type) return { refused: `${name} (?)` };
    if (type === "ExtrudeFeature") {
      const ops: Record<string, "new" | "join" | "cut" | "intersect"> = { NewBodyFeatureOperation: "new", JoinFeatureOperation: "join", CutFeatureOperation: "cut", IntersectFeatureOperation: "intersect" };
      const mode = ops[String(d.operation)];
      if (!mode) return { refused: `${name}: ${String(d.operation ?? "its operation")}` };
      if (d.hasTwoExtents || d.isThinExtrude || d.extentType !== "OneSideFeatureExtentType" && d.extentType !== "SymmetricFeatureExtentType") return { refused: `${name}: its extent` };
      if (Math.abs(Number((d.taperAngleOne as F3dParam | undefined)?.value ?? 0)) > 1e-9) return { refused: `${name}: a taper` };
      if ((d.startExtent as { _type?: string } | undefined)?._type !== "ProfilePlaneStartDefinition") return { refused: `${name}: where it starts` };
      // Its shapes: the regions of its sketch outlined by the curves of each of its profiles' loops.
      const profiles = (d.profile as { kind?: string; sketch_timeline_index?: number }[] | undefined) ?? [];
      // A body's flat face pulled (its own face, found where the file says it is on the bodies built so far).
      if (profiles.length && profiles.every((p) => p.kind === "face")) {
        if (profiles.length > 1) return { refused: `${name}: more than one face` };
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
      const distance = way * value;
      const expr = !through ? formulaOf(e1.distance, known) : undefined;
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
          // (A formula of the file's against the way: its own sign, ours the other.)
          ...(expr ? { exprs: { distance: way < 0 ? `-(${expr})` : expr } } : {}),
        } as Feature,
      });
      // The box it fills: its shapes carried along the sketch's normal (through everything: as far as there is).
      const pl = sk.sketch.plane;
      const y = cross(pl.normal, pl.xDir);
      const reach = through ? 1e6 * Math.sign(distance) : distance;
      const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (const [u, v] of outline)
        for (const t of symmetric ? [-Math.abs(reach), Math.abs(reach)] : [0, reach]) {
          const w = [0, 1, 2].map((k) => pl.origin[k] + pl.xDir[k] * u + y[k] * v + pl.normal[k] * t);
          for (let k = 0; k < 3; k++) ((box[k] = Math.min(box[k], w[k])), (box[k + 3] = Math.max(box[k + 3], w[k])));
        }
      if (mode === "new") bodies.push({ id, box, at: st.index ?? -1 });
      else if (mode === "join") {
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
      const ext = (d.extentDefinition ?? d.extentOne ?? {}) as { _type?: string; angle?: F3dParam; isSymmetric?: boolean };
      if (ext._type !== "AngleExtentDefinition" || ext.isSymmetric) return { refused: `${name}: its angle` };
      const rad = Number(ext.angle?.value ?? NaN);
      if (!Number.isFinite(rad) || Math.abs(rad) < 1e-9) return { refused: `${name}: its angle` };
      const shapes = shapesOf(d, name);
      if ("refused" in shapes) return shapes;
      const { sk, regions } = shapes;
      // Its axis: a line of a sketch (followed, as one picked), or the X, Y or Z axis.
      const a = (d.axis ?? {}) as { kind?: string; sketch_timeline_index?: number; id?: string; origin?: string };
      let axis: AxisRef | null = null;
      if (a.kind === "sketch_entity" && typeof a.sketch_timeline_index === "number" && a.id) {
        const on = byIndex.get(a.sketch_timeline_index);
        const line = on?.sketch.entities.find((e) => e.id === a.id);
        if (on && line?.kind === "line") {
          const pl = on.sketch.plane;
          const y = cross(pl.normal, pl.xDir);
          const w = (p: number[]) => [0, 1, 2].map((k) => pl.origin[k] + pl.xDir[k] * p[0] + y[k] * p[1]) as Vec3;
          const [p0, p1] = [w(line.a), w(line.b)];
          const dir = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
          const l = Math.hypot(dir[0], dir[1], dir[2]);
          if (l > 1e-9) axis = { origin: p0, dir: dir.map((v) => v / l) as Vec3, ref: { kind: "sketchLine", sketch: on.id, entity: a.id } };
        }
      } else if (a.kind === "construction_axis" && ["X", "Y", "Z"].includes(a.origin ?? "")) {
        axis = { origin: [0, 0, 0], dir: (a.origin === "X" ? [1, 0, 0] : a.origin === "Y" ? [0, 1, 0] : [0, 0, 1]) as Vec3 };
      }
      if (!axis) return { refused: `${name}: its axis` };
      const angle = (rad * 180) / Math.PI;
      const expr = formulaOf(ext.angle, known);
      if (expr) exprs.push(expr);
      const id = newId("revolve");
      out.push({ at: st.index ?? Infinity, f: { id, name, type: "revolve", source: { kind: "profile", sketch: sk.id, regions }, axis, angle, mode, ...(expr ? { exprs: { angle: expr } } : {}) } as Feature });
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
      if ((d.centerLineOrRails as unknown[] | undefined)?.length || d.isClosed || d.isSolid === false) return { refused: `${name}: its rails, ends or surface` };
      const secs = [...((d.loftSections as { endCondition?: { _type?: string }; entity?: { kind?: string; sketch_timeline_index?: number }; index?: number; _f3d_profile_loops?: unknown }[] | undefined) ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
      if (secs.length < 2) return { refused: `${name}: its profiles` };
      // Each profile: its sketch's shape outlined by its loops (as an extrusion's).
      const sections: { kind: "profile"; sketch: string; regions: RegionRef[] }[] = [];
      const outlines: { sketch: MadeSketch; poly: [number, number][] }[] = [];
      for (const sec of secs) {
        if (sec.endCondition?._type && sec.endCondition._type !== "LoftFreeEndCondition") return { refused: `${name}: how it meets a profile` };
        const got = shapesOf({ profile: sec.entity, _f3d_profile_loops: sec._f3d_profile_loops }, name);
        if ("refused" in got) return got;
        if (got.regions.length !== 1) return { refused: `${name}: its profiles` };
        sections.push({ kind: "profile", sketch: got.sk.id, regions: got.regions });
        outlines.push({ sketch: got.sk.sketch, poly: got.outline });
      }
      const id = newId("loft");
      out.push({ at: st.index ?? Infinity, f: { id, name, type: "loft", sections, ruled: false, mode } as Feature });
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
      for (const b of moved) {
        const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [b!.box[c & 1 ? 3 : 0], b!.box[c & 2 ? 4 : 1], b!.box[c & 4 ? 5 : 2]]);
        const w = corners.map((p) => [0, 1, 2].map((i) => R[i][0] * p[0] + R[i][1] * p[1] + R[i][2] * p[2] + t[i]));
        b!.box = [0, 1, 2].map((k) => Math.min(...w.map((p) => p[k]))).concat([0, 1, 2].map((k) => Math.max(...w.map((p) => p[k]))));
      }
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
