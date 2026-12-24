// The sketches of an .f3d file's design, made our own sketches (pure: no app, no kernel).
//
// The reader (wasm/f3d) hands each sketch over as the design's dump has it - in the sketch's own frame, in
// centimetres: its points, its curves (each naming its end and centre points), its constraints and its dimensions
// (each with the parameter that drives it) - with where the sketch stands (its frame in its component, and where the
// component's first occurrence puts that, in mm). Here each becomes a sketch on its plane, its curves ours, the points
// curves share held together, and the constraints and sizes we have the same of put on; the user parameters (and
// the model parameters their formulas or the sizes use) become variables.

import type { PlaneDef, PointRef, SketchConstraint, SketchEntity, SketchRepeat, SketchText, Variable, Vec2, Vec3 } from "../doc/types";
import { pointOf, pointsOf } from "../sketch/constraints";
import { offsetEntity, rotateXf, transformEntity, translateXf, type Xf } from "../sketch/edit";
import { REPEAT_PREFIX, repeatCurves } from "../sketch/repeat";

/** A sketch as the reader gives it (see sg-f3d's `read_design`): JSON, cm and radians. */
export interface F3dSketchJson {
  name?: string;
  on?: boolean;
  index?: number;
  path?: string;
  at?: number[];
  model_frame?: { sketch_to_model?: number[][] };
  points?: { id: string; xyz?: number[]; isFixed?: boolean; connected?: string[] }[];
  curves?: F3dCurve[];
  constraints?: { id?: string; type?: string; refs?: { entities?: string[] }; props?: F3dConstraintProps }[];
  dimensions?: { id?: string; type?: string; parameter?: F3dParam; textPosition?: number[]; refs?: { entities?: string[] }; props?: { orientation?: string } }[];
  /** Its texts: the words, their height (cm), where the text stands in the sketch (cm) and turned how far (radians). */
  texts?: { id?: string; text?: string; height?: number; position?: number[]; angle?: number; definition?: { _type?: string; horizontalAlignment?: string; path?: { id?: string }; isAbovePath?: boolean }; _f3d?: { pathStart?: number; pathClockwise?: boolean } }[];
}

/** A constraint's own values (an offset's; a pattern's - its count and spread, each with its parameter). */
interface F3dConstraintProps {
  parentCurves?: string[];
  childCurves?: string[];
  distance?: number;
  createdEntities?: (string | null)[];
  centerPoint?: string;
  quantity?: F3dParam;
  totalAngle?: F3dParam;
  suppressedInstances?: number[];
  quantityOne?: F3dParam;
  quantityTwo?: F3dParam;
}

interface F3dCurve {
  id: string;
  type?: string;
  isConstruction?: boolean;
  isCenterLine?: boolean;
  isFixed?: boolean;
  isClosed?: boolean;
  startSketchPoint?: string | null;
  endSketchPoint?: string | null;
  centerSketchPoint?: string | null;
  fitPoints?: string[];
  radius?: number;
  geometry?: Record<string, unknown> & { nurbs?: Nurbs };
}

interface Nurbs {
  degree?: number;
  knots?: number[];
  controlPoints?: number[][];
  weights?: number[];
  isPeriodic?: boolean;
}

export interface F3dParam {
  name?: string;
  expression?: string;
  value?: number;
  unit?: string;
}

export interface MadeSketch {
  name: string;
  /** Its place in the file's timeline (the steps made from it name it so). */
  index?: number;
  /** Shown in the file (its light bulb on). */
  on: boolean;
  plane: PlaneDef;
  entities: SketchEntity[];
  constraints: SketchConstraint[];
  /** Its texts, ours (in our font: the file's own is not here) - their curves added by `withF3dTexts`. */
  texts?: SketchText[];
  /** Its texts along a curve: the words, their height, where on the curve, the curve's points, and under it or on it. */
  pathTexts?: { id: string; text: string; size: number; align: "left" | "center" | "right"; path: Vec2[]; under: boolean }[];
  /** Its patterns: copies that follow a count (a variable's, when the file's count is a parameter's). */
  repeats?: SketchRepeat[];
}

export interface MadeSketches {
  sketches: MadeSketch[];
  variables: Variable[];
  /** What had nothing of ours to become: curves, constraints and dimensions left out. */
  left: { curves: number; constraints: number; dimensions: number };
}

const CM = 10;
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const UNITS = new Set(["mm", "cm", "m", "in", "ft", "deg", "rad"]);
const FUNCS = new Set(["sqrt", "sin", "cos", "tan", "asin", "acos", "atan", "abs", "pi", "floor", "ceil", "round", "min", "max", "exp", "ln", "log"]);

const mul = (a: number[], b: number[]) => Array.from({ length: 16 }, (_, k) => [0, 1, 2, 3].reduce((s, j) => s + a[Math.floor(k / 4) * 4 + j] * b[j * 4 + (k % 4)], 0));
const norm = (v: Vec3): Vec3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const vec = (v: unknown): number[] | null => (Array.isArray(v) && v.length >= 2 && v.every((x) => typeof x === "number") ? (v as number[]) : null);

/** The plane a sketch is drawn on, in the world (mm): its frame in its component, where the component stands. */
export function sketchPlane(s: F3dSketchJson): PlaneDef {
  const m = s.model_frame?.sketch_to_model;
  const frame = Array.isArray(m) && m.length === 4 ? m.flat().map((x, i) => (i % 4 === 3 && i < 12 ? num(x) * CM : num(x))) : IDENTITY;
  const w = mul(s.at?.length === 16 ? s.at : IDENTITY, frame);
  const x = norm([w[0], w[4], w[8]]);
  const y: Vec3 = [w[1], w[5], w[9]];
  // (Our plane's third way is its normal, the second normal × x: taken from x and y, a mirrored frame keeps its y.)
  return { origin: [w[3], w[7], w[11]], xDir: x, normal: norm(cross(x, y)) };
}

/** A NURBS curve's points, `n` of them along it (the sketch's frame, cm). */
function nurbsPoints(c: Nurbs, n: number): Vec2[] {
  const p = c.degree ?? 3;
  const ctrl = c.controlPoints ?? [];
  const U = c.knots ?? [];
  const w = c.weights?.length === ctrl.length ? c.weights : ctrl.map(() => 1);
  if (ctrl.length < 2 || U.length !== ctrl.length + p + 1) return ctrl.map((q) => [q[0], q[1]] as Vec2);
  const lo = U[p];
  const hi = U[U.length - p - 1];
  const at = (t: number): Vec2 => {
    let k = p;
    while (k < ctrl.length - 1 && t >= U[k + 1]) k++;
    // de Boor, homogeneous.
    const d = Array.from({ length: p + 1 }, (_, j) => {
      const q = ctrl[j + k - p];
      const ww = w[j + k - p];
      return [q[0] * ww, q[1] * ww, ww];
    });
    for (let r = 1; r <= p; r++)
      for (let j = p; j >= r; j--) {
        const den = U[j + 1 + k - r] - U[j + k - p];
        const a = den ? (t - U[j + k - p]) / den : 0;
        d[j] = d[j].map((v, i) => (1 - a) * d[j - 1][i] + a * v);
      }
    return [d[p][0] / d[p][2], d[p][1] / d[p][2]];
  };
  return Array.from({ length: n }, (_, i) => at(lo + ((hi - lo) * i) / (n - 1)));
}

/** One sketch made ours. `taken`: the variables' names, for the sizes' formulas (a formula naming another is left out). */
export function makeSketch(s: F3dSketchJson, known: (name: string) => boolean, left: MadeSketches["left"]): MadeSketch {
  const pts = new Map((s.points ?? []).map((p) => [p.id, p]));
  const xy = (id: string | null | undefined): Vec2 | null => {
    const v = id ? vec(pts.get(id)?.xyz) : null;
    return v ? [v[0] * CM, v[1] * CM] : null;
  };
  const entities: SketchEntity[] = [];
  const constraints: SketchConstraint[] = [];
  // Each point: where it is on our curves (the first is the one constraints name; the others are held to it).
  const refs = new Map<string, PointRef[]>();
  const hold = (id: string | null | undefined, r: PointRef) => {
    if (!id) return;
    if (!refs.has(id)) refs.set(id, []);
    refs.get(id)!.push(r);
  };
  const fixedCurves: string[] = [];
  for (const c of s.curves ?? []) {
    const g = c.geometry ?? {};
    const construction = c.isConstruction || c.isCenterLine ? { construction: true } : {};
    const t = c.type ?? "";
    if (t === "SketchLine") {
      const a = xy(c.startSketchPoint) ?? (vec(g.startPoint)?.map((v) => v * CM) as Vec2 | undefined);
      const b = xy(c.endSketchPoint) ?? (vec(g.endPoint)?.map((v) => v * CM) as Vec2 | undefined);
      if (!a || !b) { left.curves++; continue; }
      entities.push({ id: c.id, kind: "line", a: [a[0], a[1]], b: [b[0], b[1]], ...construction });
      hold(c.startSketchPoint, { e: c.id, p: "a" });
      hold(c.endSketchPoint, { e: c.id, p: "b" });
    } else if (t === "SketchCircle") {
      const ctr = xy(c.centerSketchPoint) ?? (vec(g.center)?.map((v) => v * CM) as Vec2 | undefined);
      const r = num(c.radius ?? g.radius) * CM;
      if (!ctr || !(r > 0)) { left.curves++; continue; }
      entities.push({ id: c.id, kind: "circle", center: [ctr[0], ctr[1]], radius: r, ...construction });
      hold(c.centerSketchPoint, { e: c.id, p: "c" });
    } else if (t === "SketchArc") {
      const ctr = vec(g.center);
      const ref = vec(g.referenceVector) ?? [1, 0];
      const r = num(g.radius ?? c.radius);
      const s0 = num(g.startAngle);
      const s1 = num(g.endAngle);
      if (!ctr || !(r > 0)) { left.curves++; continue; }
      const sign = (vec(g.normal)?.[2] ?? 1) < 0 ? -1 : 1;
      // A point on it at the angle t from its reference way, round its normal.
      const on = (t: number): Vec2 => {
        const u = [ref[0], ref[1]];
        const v = [-sign * ref[1], sign * ref[0]];
        return [(ctr[0] + r * (u[0] * Math.cos(t) + v[0] * Math.sin(t))) * CM, (ctr[1] + r * (u[1] * Math.cos(t) + v[1] * Math.sin(t))) * CM];
      };
      const a = xy(c.startSketchPoint) ?? on(s0);
      const b = xy(c.endSketchPoint) ?? on(s1);
      entities.push({ id: c.id, kind: "arc", a, m: on((s0 + s1) / 2), b, ...construction });
      hold(c.startSketchPoint, { e: c.id, p: "a" });
      hold(c.endSketchPoint, { e: c.id, p: "b" });
      hold(c.centerSketchPoint, { e: c.id, p: "c" });
    } else if (t === "SketchEllipse" || t === "SketchEllipticalArc") {
      const ctr = vec(g.center);
      const major = vec(g.majorAxis ?? g.major_axis) ?? [1, 0];
      const rx = num(g.majorRadius ?? g.major_radius) * CM;
      const ry = num(g.minorRadius ?? g.minor_radius) * CM;
      if (!ctr || !(rx > 0) || !(ry > 0)) { left.curves++; continue; }
      const sign = (vec(g.normal)?.[2] ?? 1) < 0 ? -1 : 1;
      const part = t === "SketchEllipticalArc" ? { a0: sign * num(g.startAngle), sweep: sign * (num(g.endAngle) - num(g.startAngle)) } : {};
      entities.push({ id: c.id, kind: "ellipse", center: [ctr[0] * CM, ctr[1] * CM], rx, ry, rotation: Math.atan2(major[1], major[0]), ...part, ...construction });
      hold(c.centerSketchPoint, { e: c.id, p: "c" });
      if (part.sweep !== undefined) {
        hold(c.startSketchPoint, { e: c.id, p: sign > 0 ? "a" : "b" });
        hold(c.endSketchPoint, { e: c.id, p: sign > 0 ? "b" : "a" });
      }
    } else if (t === "SketchFittedSpline" && (c.fitPoints?.length ?? 0) >= 2 && c.fitPoints!.every((id) => xy(id))) {
      entities.push({ id: c.id, kind: "spline", points: c.fitPoints!.map((id) => xy(id)!), closed: !!c.isClosed, mode: "fit", ...construction });
      c.fitPoints!.forEach((id, i) => hold(id, { e: c.id, p: `k${i}` }));
    } else if (g.nurbs?.controlPoints?.length) {
      // Any other curve with its shape as a NURBS (a spline by its control points, one fixed, a conic): fitted
      // through points along it.
      const n = Math.min(200, Math.max(8, g.nurbs.controlPoints.length * 4));
      const closed = !!(c.isClosed || g.nurbs.isPeriodic);
      let points = nurbsPoints(g.nurbs, n).map(([x, y]) => [x * CM, y * CM] as Vec2);
      if (closed) points = points.slice(0, -1);
      entities.push({ id: c.id, kind: "spline", points, closed, mode: "fit", ...construction });
      if (!closed) {
        hold(c.startSketchPoint, { e: c.id, p: "k0" });
        hold(c.endSketchPoint, { e: c.id, p: `k${points.length - 1}` });
      }
    } else {
      left.curves++;
      continue;
    }
    if (c.isFixed) fixedCurves.push(c.id);
  }
  const isCurve = new Set(entities.map((e) => e.id));
  const used = new Set([...(s.constraints ?? []), ...(s.dimensions ?? [])].flatMap((c) => c.refs?.entities ?? []));
  // Points on no curve: points of their own - but the sketch's origin, unless something is held to it.
  for (const p of s.points ?? []) {
    if (refs.has(p.id)) continue;
    const at = xy(p.id);
    if (!at) continue;
    const origin = !p.connected?.length && Math.hypot(at[0], at[1]) < 1e-9 && p.isFixed;
    if (origin && !used.has(p.id)) continue;
    entities.push({ id: `pt-${p.id}`, kind: "point", at });
    hold(p.id, { e: `pt-${p.id}`, p: "c" });
  }
  let n = 0;
  const add = (c: Omit<SketchConstraint, "id">) => constraints.push({ id: `f3d-${n++}`, ...c } as SketchConstraint);
  // The points curves share: one point there, so held together.
  for (const list of refs.values()) for (const r of list.slice(1)) add({ type: "coincident", pts: [list[0], r] });
  // Points held where they are.
  for (const p of s.points ?? []) if (p.isFixed && refs.has(p.id)) add({ type: "fix", pts: [refs.get(p.id)![0]], at: xy(p.id)! });
  for (const id of fixedCurves) for (const [pid, list] of refs) if (list.some((r) => r.e === id) && !pts.get(pid)?.isFixed) add({ type: "fix", pts: [list[0]], at: xy(pid)! });

  const P = (id: string) => refs.get(id)?.[0];
  const C = (id: string) => (isCurve.has(id) ? id : undefined);
  const kindOf = (id: string) => entities.find((e) => e.id === id)?.kind;
  // The curves another is kept an offset of: the size of that offset is said by the offset itself.
  const offsetSized = new Set<string>();
  const patterns: NonNullable<F3dSketchJson["constraints"]> = [];
  for (const k of s.constraints ?? []) {
    const ids = k.refs?.entities ?? [];
    const ps = ids.filter((id) => !isCurve.has(id)).map(P);
    const cs = ids.map(C).filter((x): x is string => !!x);
    const allFound = ids.every((id) => C(id) || P(id));
    const before = constraints.length;
    if (allFound)
      switch (k.type) {
        case "CoincidentConstraint":
          if (ps.length === 2) add({ type: "coincident", pts: [ps[0]!, ps[1]!] });
          else if (ps.length === 1 && cs.length === 1) add({ type: "coincident", pts: [ps[0]!], curves: cs });
          break;
        case "HorizontalConstraint":
        case "VerticalConstraint":
        case "HorizontalPointsConstraint":
        case "VerticalPointsConstraint": {
          const type = /^Horizontal/.test(k.type) ? "horizontal" : "vertical";
          if (cs.length === 1 && !ps.length && kindOf(cs[0]) === "line") add({ type, curves: cs });
          else if (ps.length === 2) add({ type, pts: [ps[0]!, ps[1]!] });
          break;
        }
        case "ParallelConstraint":
        case "PerpendicularConstraint":
        case "CollinearConstraint":
        case "EqualConstraint":
        case "TangentConstraint":
        case "ConcentricConstraint": {
          const type = ({ ParallelConstraint: "parallel", PerpendicularConstraint: "perpendicular", CollinearConstraint: "collinear", EqualConstraint: "equal", TangentConstraint: "tangent", ConcentricConstraint: "concentric" } as const)[k.type];
          if (cs.length === 2 && !ps.length) add({ type, curves: cs });
          break;
        }
        case "MidPointConstraint":
          if (ps.length === 1 && cs.length === 1 && kindOf(cs[0]) === "line") add({ type: "midpoint", pts: [ps[0]!], curves: cs });
          break;
        case "OffsetConstraint": {
          // Curves made as another's offset: each kept that offset of it (the way out the one it is now).
          const from = k.props?.parentCurves ?? [];
          const to = k.props?.childCurves ?? [];
          const d = num(k.props?.distance) * CM;
          if (!from.length || from.length !== to.length || !(d > 0)) break;
          const pairs = from.map((f, i) => [entities.find((e) => e.id === f), entities.find((e) => e.id === to[i])] as const);
          if (pairs.some(([a, b]) => !a || !b || a.kind !== b.kind)) break;
          const gap = (a: SketchEntity, b: SketchEntity | null) => (b ? pointsOf(b).reduce((m, q, i) => m + Math.hypot(q.at[0] - pointsOf(a)[i]?.at[0], q.at[1] - pointsOf(a)[i]?.at[1]), 0) + (a.kind === "circle" && b.kind === "circle" ? Math.abs(a.radius - b.radius) : 0) : Infinity);
          for (const [a, b] of pairs) {
            const way = gap(b!, offsetEntity(a!, d)) <= gap(b!, offsetEntity(a!, -d)) ? 1 : -1;
            add({ type: "follow", curves: [a!.id, b!.id], how: { offset: way * d } });
          }
          for (const f of from) offsetSized.add(f);
          break;
        }
        case "SymmetryConstraint":
          if (ps.length === 2 && cs.length === 1 && kindOf(cs[0]) === "line") add({ type: "symmetric", pts: [ps[0]!, ps[1]!], curves: cs });
          break;
      }
    // (A pattern: made one of ours below, once every curve is here.)
    if (/^(Circular|Rectangular)PatternConstraint$/.test(k.type ?? "")) {
      patterns.push(k);
      continue;
    }
    if (constraints.length === before) left.constraints++;
  }

  // The sizes: each the parameter's value, its formula kept where what it names is a variable.
  const formula = (p: F3dParam | undefined) => formulaOf(p, known);

  // The patterns: each of ours - its copies the file's own, renamed as ours are, and tied to their originals - so
  // that they follow the count (its variable's, if the file's is a parameter's). One we have nothing the same of
  // (two ways, copies left out, copies not where ours would be) stays its copies, counted as left out.
  const repeats: SketchRepeat[] = [];
  for (const [pk, k] of patterns.entries()) {
    const made = patternOf(k, pk, entities, (id) => C(id) ?? (entities.some((e) => e.id === `pt-${id}`) ? `pt-${id}` : undefined), (id) => (P(id) ? pointAt(entities, P(id)!) : null), formula);
    if (!made) {
      left.constraints++;
      continue;
    }
    // (Renamed everywhere: what was tied to a copy stays tied to it.)
    const to = (id: string) => made.rename.get(id) ?? id;
    for (const e of entities) e.id = to(e.id);
    for (const c of constraints) {
      if (c.curves) c.curves = c.curves.map(to);
      if (c.pts) c.pts = c.pts.map((q) => ({ ...q, e: to(q.e) }));
    }
    constraints.push(...repeatCurves(entities, made.repeat).links);
    repeats.push(made.repeat);
  }
  for (const d of s.dimensions ?? []) {
    const ids = d.refs?.entities ?? [];
    const p = d.parameter;
    const before = constraints.length;
    const len = num(p?.value) * CM;
    const expr = formula(p);
    const tp = vec(d.textPosition);
    const extra = { ...(expr ? { expr } : {}), ...(tp ? { place: [tp[0] * CM, tp[1] * CM] as Vec2 } : {}) };
    const ps = ids.filter((id) => !isCurve.has(id)).map(P);
    const cs = ids.map(C).filter((x): x is string => !!x);
    const allFound = ids.length > 0 && ids.every((id) => C(id) || P(id));
    if (allFound && p?.value !== undefined)
      switch (d.type) {
        case "SketchLinearDimension":
        case "SketchOffsetDimension": {
          const o = d.props?.orientation ?? "";
          // (Between a line's two ends: its length - along x or y only, where the line runs that way.)
          const ends = ps.length === 2 && ps[0]!.e === ps[1]!.e && kindOf(ps[0]!.e) === "line" && new Set([ps[0]!.p, ps[1]!.p]).size === 2 ? (entities.find((e) => e.id === ps[0]!.e) as SketchEntity & { kind: "line" }) : null;
          const along = ends && (/Horizontal/.test(o) ? Math.abs(ends.b[1] - ends.a[1]) : /Vertical/.test(o) ? Math.abs(ends.b[0] - ends.a[0]) : 0) < 1e-6;
          if (cs.length === 1 && !ps.length && kindOf(cs[0]) === "line") add({ type: "dim", curves: cs, prop: "length", value: len, ...extra });
          else if (ends && along) add({ type: "dim", curves: [ends.id], prop: "length", value: len, ...extra });
          else if (ps.length === 2 && !/Horizontal|Vertical/.test(o)) add({ type: "distance", pts: [ps[0]!, ps[1]!], value: len, ...extra });
          else if (ps.length === 2 && len > 1e-9) {
            // Along x or y only: a line of construction from the first point, held square that way, its far end in
            // line with the second point - and its length the size.
            const h = /Horizontal/.test(o);
            const a = pointAt(entities, ps[0]!);
            const b = pointAt(entities, ps[1]!);
            if (!a || !b) break;
            const id = `f3d-dim-${d.id ?? n}`;
            entities.push({ id, kind: "line", a: [a[0], a[1]], b: h ? [b[0], a[1]] : [a[0], b[1]], construction: true });
            add({ type: "coincident", pts: [{ e: id, p: "a" }, ps[0]!] });
            add({ type: h ? "horizontal" : "vertical", curves: [id] });
            add({ type: h ? "vertical" : "horizontal", pts: [{ e: id, p: "b" }, ps[1]!] });
            add({ type: "dim", curves: [id], prop: "length", value: len, ...extra });
          } else if (ps.length === 1 && cs.length === 1 && kindOf(cs[0]) === "line") add({ type: "distance", pts: [ps[0]!], curves: cs, value: len, ...extra });
          else if (cs.length === 2 && !ps.length && kindOf(cs[0]) === "line") add({ type: "distance", curves: cs, value: len, ...extra });
          else if (cs.length === 2 && !ps.length && kindOf(cs[1]) === "line") add({ type: "distance", curves: [cs[1], cs[0]], value: len, ...extra });
          break;
        }
        case "SketchDiameterDimension":
        case "SketchRadialDimension":
          if (cs.length === 1 && /circle|arc/.test(kindOf(cs[0]) ?? "")) add({ type: "dim", curves: cs, prop: d.type === "SketchDiameterDimension" ? "diameter" : "radius", value: len, ...extra });
          break;
        case "SketchEllipseMajorRadiusDimension":
        case "SketchEllipseMinorRadiusDimension":
          if (cs.length === 1 && kindOf(cs[0]) === "ellipse") add({ type: "dim", curves: cs, prop: d.type === "SketchEllipseMajorRadiusDimension" ? "rx" : "ry", value: len, ...extra });
          break;
        case "SketchAngularDimension": {
          if (cs.length !== 2 || kindOf(cs[0]) !== "line" || kindOf(cs[1]) !== "line") break;
          const deg = p.unit === "deg" || p.unit === undefined ? (num(p.value) * 180) / Math.PI : num(p.value);
          const [l1, l2] = cs.map((id) => entities.find((e) => e.id === id) as SketchEntity & { kind: "line" });
          // Which way round each line is measured: the one the drawing has that angle with.
          const angle = (r0: boolean) => {
            const d1 = [l1.b[0] - l1.a[0], l1.b[1] - l1.a[1]].map((v) => (r0 ? -v : v));
            const d2 = [l2.b[0] - l2.a[0], l2.b[1] - l2.a[1]];
            return Math.abs((Math.atan2(d1[0] * d2[1] - d1[1] * d2[0], d1[0] * d2[0] + d1[1] * d2[1]) * 180) / Math.PI);
          };
          const r0 = Math.abs(angle(true) - deg) < Math.abs(angle(false) - deg);
          add({ type: "dim", curves: cs, prop: "angle", value: deg, ...(r0 ? { rev: [true, false] as [boolean, boolean] } : {}), ...extra });
          break;
        }
      }
    if (constraints.length === before && !(d.type === "SketchOffsetCurvesDimension" && ids.some((id) => offsetSized.has(id)))) left.dimensions++;
  }
  return { name: s.name ?? "Sketch", ...(typeof s.index === "number" ? { index: s.index } : {}), on: s.on !== false, plane: sketchPlane(s), entities, constraints, ...(repeats.length ? { repeats } : {}) };
}

/**
 * A pattern of the file's sketch as ours (see makeSketch): its originals, how each copy is moved from them (worked
 * out from the file's copies themselves, and checked on every one), its count and its formula, and its copies'
 * new names. Null: not one we have the same of.
 */
function patternOf(
  k: NonNullable<F3dSketchJson["constraints"]>[number],
  n: number,
  entities: SketchEntity[],
  ours: (id: string) => string | undefined,
  pointAtId: (id: string) => Vec2 | null,
  formula: (p: F3dParam | undefined) => string | null | undefined,
): { repeat: SketchRepeat; rename: Map<string, string> } | null {
  const pr = k.props ?? {};
  const circular = k.type === "CircularPatternConstraint";
  const count = Math.round(num((circular ? pr.quantity : pr.quantityOne)?.value));
  if (!(count >= 2) || pr.suppressedInstances?.length || (!circular && Math.round(num(pr.quantityTwo?.value, 1)) > 1)) return null;
  const created = pr.createdEntities ?? [];
  const center = circular ? pr.centerPoint : undefined;
  const all = (k.refs?.entities ?? []).filter((id) => id !== center);
  const originals = all.filter((id) => !created.includes(id));
  if (!originals.length || created.length !== originals.length * (count - 1)) return null;
  const byId = (id: string | undefined) => (id ? entities.find((e) => e.id === id) : undefined);
  // Its originals that are curves (or points) of ours, by their place in the file's list.
  const src = originals.map((id, j) => ({ j, e: byId(ours(id)) })).filter((x): x is { j: number; e: SketchEntity } => !!x.e);
  if (!src.length) return null;
  const copy = (kk: number, j: number) => byId(ours(created[(kk - 1) * originals.length + j] ?? ""));
  const near = (a: SketchEntity, b: SketchEntity | undefined) => !!b && a.kind === b.kind && pointsOf(a).every((q, i) => { const r = pointsOf(b)[i]; return !!r && Math.hypot(q.at[0] - r.at[0], q.at[1] - r.at[1]) < 1e-4; });
  // How the first copy is moved from its original: a turn round the centre (the way it goes), or a shift.
  const first = copy(1, src[0].j);
  if (!first) return null;
  const at = center ? pointAtId(center) : null;
  if (circular && !at) return null;
  const total = (num(pr.totalAngle?.value) * 180) / Math.PI;
  let step: Vec2 | undefined, angle: number | undefined;
  let move: (kk: number) => Xf;
  if (circular) {
    const full = Math.abs(Math.abs(total) - 360) < 1e-6;
    const turn = Math.abs(total) / (full ? count : count - 1);
    const sign = near(transformEntity(src[0].e, rotateXf(at!, (turn * Math.PI) / 180)), first) ? 1 : near(transformEntity(src[0].e, rotateXf(at!, (-turn * Math.PI) / 180)), first) ? -1 : 0;
    if (!sign) return null;
    angle = sign * Math.abs(total);
    move = (kk) => rotateXf(at!, (sign * turn * kk * Math.PI) / 180);
  } else {
    const a = pointsOf(src[0].e)[0]?.at, b = pointsOf(first)[0]?.at;
    if (!a || !b) return null;
    step = [b[0] - a[0], b[1] - a[1]];
    move = (kk) => translateXf(step![0] * kk, step![1] * kk);
  }
  const id = `f3dp${n + 1}`;
  const rename = new Map<string, string>();
  for (let kk = 1; kk < count; kk++)
    for (const [i, { j, e }] of src.entries()) {
      const c = copy(kk, j);
      if (!c || !near(transformEntity(e, move(kk)), c)) return null;
      rename.set(c.id, `${REPEAT_PREFIX}${id}-${kk}-${i}`);
    }
  const expr = formula(circular ? pr.quantity : pr.quantityOne);
  return {
    repeat: { id, src: src.map((x) => x.e.id), kind: circular ? "circular" : "linear", count, countExpr: expr ?? String(count), ...(circular ? { at: at!, angle } : { step }) },
    rename,
  };
}

/** Where a point of the sketch's curves is (before anything is solved). */
function pointAt(entities: SketchEntity[], r: PointRef): Vec2 | null {
  const e = entities.find((x) => x.id === r.e);
  return e ? pointOf(e, r.p) : null;
}

/**
 * The sketches and parameters of an .f3d file, made ours. `parameters`: the root design's ({user, model}); the user
 * ones become variables, and so do the model ones (a dimension's d1) that their formulas or the sizes name.
 */
export function makeF3dSketches(sketches: F3dSketchJson[], parameters: F3dParameters | null | undefined): MadeSketches {
  const { names } = parameterTable(parameters);
  const left = { curves: 0, constraints: 0, dimensions: 0 };
  // (A sketch with nothing in it - the timeline's empty ones - is left out.)
  const made = sketches.filter((s) => s && typeof s === "object").map((s) => {
    const m = makeSketch(s, (n) => names.has(n), left);
    const path = (s.path ?? "").split("/").filter(Boolean);
    const { texts, pathTexts } = textsOf(s, left, m.entities);
    return { ...m, name: [...path, m.name].join(" / "), ...(texts.length ? { texts } : {}), ...(pathTexts.length ? { pathTexts } : {}) };
  }).filter((s) => s.entities.length || s.texts?.length || s.pathTexts?.length);
  const variables = variablesFor(parameters, made.flatMap((s) => [...s.constraints.flatMap((c) => (c.expr ? [c.expr] : [])), ...(s.repeats ?? []).map((r) => r.countExpr)]));
  return { sketches: made, variables, left };
}

/**
 * A sketch's texts as ours: on a line, left, middle or right; along one of its curves (a line, an arc, a circle - from
 * where the file starts it, the way it goes - or a spline), on it or under it. One along a curve we have not is left
 * out, counted.
 */
function textsOf(s: F3dSketchJson, left: { curves: number }, entities: SketchEntity[]): { texts: SketchText[]; pathTexts: NonNullable<MadeSketch["pathTexts"]> } {
  const out: SketchText[] = [];
  const along: NonNullable<MadeSketch["pathTexts"]> = [];
  for (const [k, t] of (s.texts ?? []).entries()) {
    const at = t.position;
    const h = t.definition?.horizontalAlignment ?? "";
    const align = /Center/.test(h) ? "center" : /Right/.test(h) ? "right" : "left";
    if (t.text?.trim() && Number(t.height) > 0 && t.definition?._type === "AlongPathTextDefinition") {
      const e = entities.find((x) => x.id === t.definition?.path?.id);
      const path = e ? pathOf(e, t._f3d?.pathStart, !!t._f3d?.pathClockwise) : null;
      if (!path) {
        left.curves++;
        continue;
      }
      along.push({ id: `f3dtp${k + 1}`, text: t.text, size: Number(t.height) * CM, align, path, under: t.definition.isAbovePath === false });
      continue;
    }
    if (!t.text?.trim() || !(Number(t.height) > 0) || at?.length !== 3) {
      left.curves++;
      continue;
    }
    out.push({ id: `f3dtx${k + 1}`, text: t.text, font: "roboto", size: Number(t.height) * CM, align, at: [at[0] * CM, at[1] * CM], angle: ((t.angle ?? 0) * 180) / Math.PI });
  }
  return { texts: out, pathTexts: along };
}

/** A curve of ours as a run of points along it, for a text to follow (a circle: from `start` radians, the way it goes). */
function pathOf(e: SketchEntity, start = 0, clockwise = false): Vec2[] | null {
  if (e.kind === "line") return [e.a, e.b];
  if (e.kind === "spline") return e.points.length >= 2 ? e.points : null;
  if (e.kind === "circle") {
    const dir = clockwise ? -1 : 1;
    return Array.from({ length: 97 }, (_, i) => [e.center[0] + e.radius * Math.cos(start + (dir * 2 * Math.PI * i) / 96), e.center[1] + e.radius * Math.sin(start + (dir * 2 * Math.PI * i) / 96)] as Vec2);
  }
  if (e.kind === "arc") {
    // (Its circle through its three points; from its start, through its middle, to its end.)
    const [a, m, b] = [e.a, e.m, e.b];
    const d = 2 * (a[0] * (m[1] - b[1]) + m[0] * (b[1] - a[1]) + b[0] * (a[1] - m[1]));
    if (Math.abs(d) < 1e-12) return [a, b];
    const sq = (p: Vec2) => p[0] * p[0] + p[1] * p[1];
    const c: Vec2 = [(sq(a) * (m[1] - b[1]) + sq(m) * (b[1] - a[1]) + sq(b) * (a[1] - m[1])) / d, (sq(a) * (b[0] - m[0]) + sq(m) * (a[0] - b[0]) + sq(b) * (m[0] - a[0])) / d];
    const r = Math.hypot(a[0] - c[0], a[1] - c[1]);
    const ang = (p: Vec2) => Math.atan2(p[1] - c[1], p[0] - c[0]);
    const t0 = ang(a);
    const wrap = (x: number) => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const ccw = wrap(ang(m) - t0) < wrap(ang(b) - t0);
    const sweep = ccw ? wrap(ang(b) - t0) : -wrap(t0 - ang(b));
    return Array.from({ length: 49 }, (_, i) => [c[0] + r * Math.cos(t0 + (sweep * i) / 48), c[1] + r * Math.sin(t0 + (sweep * i) / 48)] as Vec2);
  }
  return null;
}

/** The curves of the sketches' texts, made in our font and added to each sketch's (an .f3d file's - see textsOf). */
export async function withF3dTexts(made: MadeSketches): Promise<void> {
  const { textItemEntities, textEntities } = await import("../sketch/text");
  for (const s of made.sketches) {
    for (const t of s.texts ?? []) s.entities.push(...(await textItemEntities(t)));
    for (const t of s.pathTexts ?? []) s.entities.push(...(await textEntities(t.text, [0, 0], t.size, 0, "roboto", t.align, t.path, { under: t.under }, t.id)));
  }
}

export interface F3dParameters {
  user?: F3dParam[];
  model?: F3dParam[];
}

/** The parameters that can be variables: the user ones, the model ones by name, and every name. */
export function parameterTable(parameters: F3dParameters | null | undefined) {
  const valid = (n: string | undefined): n is string => !!n && /^[A-Za-z_][A-Za-z0-9_]*$/.test(n) && !UNITS.has(n.toLowerCase()) && !FUNCS.has(n.toLowerCase());
  const user = (parameters?.user ?? []).filter((p) => valid(p.name) && p.expression);
  const model = new Map((parameters?.model ?? []).filter((p) => valid(p.name) && p.expression).map((p) => [p.name!, p]));
  return { user, model, names: new Set([...user.map((p) => p.name!), ...model.keys()]) };
}

/** A parameter's formula, where what it names are all parameters that can be variables (a plain size: none). */
export function formulaOf(p: F3dParam | undefined, known: (name: string) => boolean): string | undefined {
  const e = p?.expression?.trim();
  if (!e) return undefined;
  const names = e.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
  const named = names.filter((w) => !UNITS.has(w.toLowerCase()) && !FUNCS.has(w.toLowerCase()));
  return named.length && named.every(known) ? e : undefined;
}

/** The variables: the user parameters, and each model parameter a formula (theirs, or one of `exprs`) names. */
export function variablesFor(parameters: F3dParameters | null | undefined, exprs: string[]): Variable[] {
  const { user, model } = parameterTable(parameters);
  const want = new Set<string>();
  const visit = (expr: string) => {
    for (const w of expr.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? []) {
      if (!model.has(w) || want.has(w) || user.some((u) => u.name === w)) continue;
      want.add(w);
      visit(model.get(w)!.expression!);
    }
  };
  for (const u of user) visit(u.expression!);
  for (const e of exprs) visit(e);
  return [...user.map((p) => ({ name: p.name!, expr: p.expression!.trim() })), ...[...want].map((w) => ({ name: w, expr: model.get(w)!.expression!.trim() }))];
}
