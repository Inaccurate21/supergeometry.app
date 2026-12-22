// An .f3d file's timeline made our own steps (pure: no app, no kernel).
//
// A design whose every step we have the same of - its sketches, extrusions (new body, join, cut, intersect; a
// distance one way or both, or through everything) and constant fillets - comes in as those steps, its sizes driven
// by the file's parameters where their formulas name them. Whether the steps build the file's bodies is checked
// after, by the app (io/insert.ts): built, each body has to come out as the file has it, else the file's exact
// bodies come in instead. Any step we have nothing the same of, and the design comes in as exact bodies: `refused`
// says which.

import type { EdgeRef, Feature, RegionRef, Vec3 } from "../doc/types";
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

export interface MadeSteps {
  /** The steps, sketches first where the timeline has them: ids from `newId`. */
  steps: Feature[];
  /** The sketches hidden in the file (their steps' ids). */
  hidden: string[];
  variables: Variable[];
}

const CM = 10;
/** Steps that change nothing a body is made of: a construction plane (the sketches on it stand where it put them). */
const NOTHING = new Set(["ConstructionPlane", "ConstructionAxis", "ConstructionPoint"]);

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * The design's timeline as our steps, or why not (the first step we have nothing the same of). `sketches`: the
 * design's sketches made ours (io/f3dSketch.ts, each with its timeline index).
 */
export function makeF3dSteps(sketches: MadeSketch[], steps: F3dStepJson[], parameters: F3dParameters | null | undefined, newId: (type: string) => string): MadeSteps | { refused: string } {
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
  const bodies: { id: string; box: number[] }[] = [];
  const overlap = (a: number[], b: number[], e = 0.01) => [0, 1, 2].every((k) => a[k] <= b[k + 3] + e && b[k] <= a[k + 3] + e);
  const param = (p: unknown) => p as F3dParam | undefined;
  for (const st of steps) {
    const type = st.objectType ?? "";
    const name = st.name ?? type;
    const d = st.detail ?? {};
    if (NOTHING.has(type)) continue;
    if (type === "ExtrudeFeature") {
      const ops: Record<string, "new" | "join" | "cut" | "intersect"> = { NewBodyFeatureOperation: "new", JoinFeatureOperation: "join", CutFeatureOperation: "cut", IntersectFeatureOperation: "intersect" };
      const mode = ops[String(d.operation)];
      if (!mode) return { refused: `${name}: ${String(d.operation ?? "its operation")}` };
      if (d.hasTwoExtents || d.isThinExtrude || d.extentType !== "OneSideFeatureExtentType" && d.extentType !== "SymmetricFeatureExtentType") return { refused: `${name}: its extent` };
      if (Math.abs(Number((d.taperAngleOne as F3dParam | undefined)?.value ?? 0)) > 1e-9) return { refused: `${name}: a taper` };
      if ((d.startExtent as { _type?: string } | undefined)?._type !== "ProfilePlaneStartDefinition") return { refused: `${name}: where it starts` };
      // Its shapes: the regions of its sketch outlined by the curves of each of its profiles' loops.
      const profiles = (d.profile as { kind?: string; sketch_timeline_index?: number }[] | undefined) ?? [];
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
      const y = [pl.normal[1] * pl.xDir[2] - pl.normal[2] * pl.xDir[1], pl.normal[2] * pl.xDir[0] - pl.normal[0] * pl.xDir[2], pl.normal[0] * pl.xDir[1] - pl.normal[1] * pl.xDir[0]];
      const reach = through ? 1e6 * Math.sign(distance) : distance;
      const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (const [u, v] of outline)
        for (const t of symmetric ? [-Math.abs(reach), Math.abs(reach)] : [0, reach]) {
          const w = [0, 1, 2].map((k) => pl.origin[k] + pl.xDir[k] * u + y[k] * v + pl.normal[k] * t);
          for (let k = 0; k < 3; k++) ((box[k] = Math.min(box[k], w[k])), (box[k + 3] = Math.max(box[k + 3], w[k])));
        }
      if (mode === "new") bodies.push({ id, box });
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
    return { refused: `${name} (${type.replace(/Feature$/, "")})` };
  }
  out.sort((a, b) => a.at - b.at);
  return { steps: out.map((o) => o.f), hidden, variables: variablesFor(parameters, exprs) };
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
