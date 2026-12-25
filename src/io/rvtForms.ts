/**
 * A family's forms (.rfa: wasm/f3d/crates/rvt/src/forms.rs) made our steps: an extrusion, a blend, a sweep, a swept
 * blend or a revolution as a sketch and an Extrude, a Loft, a Sweep or a Revolve of it, a void as a body cut from
 * those it meets.
 *
 * What the file says of a form for certain is its kind, its sketches' curves (where they lie in the family) and the
 * box round it; how its own fields are named is not known from a public source. So how far an extrusion goes comes
 * from its curves and its box, a revolution's angles from its numbers that could be angles - and a form counts as made
 * only if the body our engine builds of it stands in the file's box. One that doesn't is left to the shape the file
 * keeps of it (if it keeps one), or left out and said.
 */
import type { AxisRef, ExtrudeSource, Feature, PlaneDef, SketchEntity, Vec3 } from "../doc/types";
import { arrangement, materialRegions, regionRef } from "../sketch/regions";

export type FormCurve = { k: "line"; a: number[]; b: number[] } | { k: "arc"; c: number[]; x: number[]; y: number[]; rx: number; ry: number; t0: number; t1: number } | { k: "other" };
export interface RvtForm {
  id: number;
  kind: "extrusion" | "blend" | "sweep" | "sweptblend" | "revolution";
  /** Min x, y, z, max x, y, z (mm). */
  box: number[] | null;
  sketches: { field: string | null; curves: FormCurve[] }[];
  flags: [string, boolean][];
  numbers: [string, number][];
  unread: number;
  colour?: string;
}
type Built = { id: string; box: number[]; volume: number | null };
export interface MadeForms {
  steps: Feature[];
  /** The bodies made of each form (a void's: none), by the form's id: shapes apart make one each. */
  bodies: Map<number, string[]>;
  /** Sketches that were only drawn for a step: hidden. */
  hidden: string[];
  /** Forms not made, and why. */
  left: { form: RvtForm; why: string; void: boolean }[];
  /** Voids made and cut; whether some form does not say if it is a solid or a void. */
  cut: number;
  unsaid: number;
}

const add = (a: number[], b: number[], k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: number[], b: number[]) => add(a, b, -1);
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: number[], b: number[]): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: number[]) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: number[]): Vec3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** `v` turned by `t` round the unit direction `n`. */
const turned = (v: number[], n: number[], t: number): Vec3 => add(add([v[0] * Math.cos(t), v[1] * Math.cos(t), v[2] * Math.cos(t)], cross(n, v), Math.sin(t)), n, dot(n, v) * (1 - Math.cos(t)));

/** How near two ends are one (mm), and how near a body's box is the file's. */
const JOIN = 0.05;
const BOX = 0.5;

type Curve = Exclude<FormCurve, { k: "other" }>;
const at = (c: Curve, f: number): Vec3 => {
  if (c.k === "line") return add(c.a, sub(c.b, c.a), f);
  const t = c.t0 + (c.t1 - c.t0) * f;
  return add(add(c.c, c.x, c.rx * Math.cos(t)), c.y, c.ry * Math.sin(t));
};
const whole = (c: Curve) => c.k === "arc" && Math.abs(c.t1 - c.t0) > 2 * Math.PI - 1e-6;
/** Points along a curve, close enough for a plane, a box or an area. */
const along = (c: Curve): Vec3[] => (c.k === "line" ? [at(c, 0), at(c, 1)] : Array.from({ length: 65 }, (_, i) => at(c, i / 64)));

/** A run of curves end to end, each the way it is gone along; closed: its end is its start. */
type Chain = { curves: { c: Curve; back: boolean }[]; closed: boolean };
/** Curves put end to end. Null: more than two meet at a point. */
function chains(curves: Curve[]): Chain[] | null {
  const left = [...curves];
  const near = (a: Vec3, b: Vec3) => len(sub(a, b)) < JOIN;
  const ends = curves.filter((c) => !whole(c)).flatMap((c) => [at(c, 0), at(c, 1)]);
  if (ends.some((p) => ends.filter((q) => near(p, q)).length > 2)) return null;
  const out: Chain[] = [];
  while (left.length) {
    const c = left.shift()!;
    if (whole(c)) {
      out.push({ curves: [{ c, back: false }], closed: true });
      continue;
    }
    const run = [{ c, back: false }];
    let [a, b] = [at(c, 0), at(c, 1)];
    for (let go = true; go && !(run.length > 1 && near(a, b)); ) {
      go = false;
      for (const [i, n] of left.entries()) {
        const [p, q] = [at(n, 0), at(n, 1)];
        if (near(b, p)) (run.push({ c: n, back: false }), (b = q));
        else if (near(b, q)) (run.push({ c: n, back: true }), (b = p));
        else if (near(a, q)) (run.unshift({ c: n, back: false }), (a = p));
        else if (near(a, p)) (run.unshift({ c: n, back: true }), (a = q));
        else continue;
        left.splice(i, 1);
        go = true;
        break;
      }
    }
    out.push({ curves: run, closed: run.length > 1 && near(a, b) });
  }
  return out;
}
const pointsOf = (l: Chain) => l.curves.flatMap(({ c, back }) => (back ? along(c).reverse() : along(c)));

/** The plane chains lie in (its normal by the first closed one's way round); null: not in one, or on one line. */
function planeOf(list: Chain[]): PlaneDef | null {
  const pts = list.flatMap(pointsOf);
  let n: Vec3 = [0, 0, 0];
  const ring = pointsOf(list.find((l) => l.closed) ?? list[0]);
  for (let i = 0; i < ring.length; i++) n = add(n, cross(sub(ring[i], ring[0]), sub(ring[(i + 1) % ring.length], ring[0])));
  if (len(n) < 1e-6) return null;
  n = unit(n);
  if (pts.some((p) => Math.abs(dot(sub(p, pts[0]), n)) > JOIN)) return null;
  // (Along an axis where it can be: the sketch then opens the way it is looked at.)
  if (n.reduce((s, v) => (Math.abs(s) > 1e-9 ? s : v), 0) < 0) n = [-n[0], -n[1], -n[2]];
  const x = Math.abs(n[2]) > 0.999 ? ([1, 0, 0] as Vec3) : cross([0, 0, 1], n);
  return { origin: pts[0], xDir: unit(sub(x, [n[0] * dot(x, n), n[1] * dot(x, n), n[2] * dot(x, n)])), normal: n };
}

const boxOf = (pts: number[][]) => [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k]))).concat([0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k]))));
const sameBox = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < BOX);
const meet = (a: number[], b: number[]) => [0, 1, 2].every((k) => a[k] < b[k + 3] - 0.01 && b[k] < a[k + 3] - 0.01);

/** Whether a form is a void, by its yes/no fields' names; undefined: none of them says. */
export function isVoid(form: RvtForm): boolean | undefined {
  const said = (re: RegExp) => form.flags.find(([n]) => re.test(n))?.[1];
  const v = said(/^(m_)?(b|is)*_?void(form)?$/i) ?? said(/^(m_)?(b|is)*_?cutting$/i);
  if (v !== undefined) return v;
  const s = said(/^(m_)?(b|is)*_?solid(form)?$/i);
  return s === undefined ? undefined : !s;
}

/** Entities of ours of chains, in a plane. */
function drawn(list: Chain[], pl: PlaneDef): SketchEntity[] {
  const y = cross(pl.normal, pl.xDir);
  const uv = (p: number[]): [number, number] => [dot(sub(p, pl.origin), pl.xDir), dot(sub(p, pl.origin), y)];
  let n = 0;
  return list.flatMap((l) =>
    l.curves.map(({ c, back }): SketchEntity => {
      const id = `f${n++}`;
      const [a, b] = back ? [at(c, 1), at(c, 0)] : [at(c, 0), at(c, 1)];
      if (c.k === "line") return { id, kind: "line", a: uv(a), b: uv(b) };
      if (Math.abs(c.rx - c.ry) < 1e-6) return whole(c) ? { id, kind: "circle", center: uv(c.c), radius: c.rx } : { id, kind: "arc", a: uv(a), m: uv(at(c, 0.5)), b: uv(b) };
      const flip = dot(cross(c.x, c.y), pl.normal) < 0 ? -1 : 1;
      const rotation = Math.atan2(dot(c.x, y), dot(c.x, pl.xDir));
      return { id, kind: "ellipse", center: uv(c.c), rx: c.rx, ry: c.ry, rotation, ...(whole(c) ? {} : { a0: c.t0 * flip, sweep: (c.t1 - c.t0) * flip }) };
    }),
  );
}

/** One way to make a form: its steps, the last one its body. */
type Try = { steps: Feature[]; hidden: string[]; body: string };

/** The ways a form could be made, likeliest first; in words why none. */
function waysOf(form: RvtForm, name: string, newId: (type: string) => string, tr: (s: string) => string): Try[] | string {
  if (!form.box) return "the file gives no box for it";
  if (form.unread) return "its sketch has curves that can't be read";
  const all = form.sketches.flatMap((s) => s.curves);
  if (all.some((c) => c.k === "other")) return "its sketch has curves that can't be read";
  const curves = all as Curve[];
  if (!curves.length) return "its sketch wasn't found";
  const box = form.box;
  const sketch = (list: Chain[], pl: PlaneDef, what = "") => {
    const id = newId("sketch");
    const entities = drawn(list, pl);
    const f = { id, name: what ? `${name} – ${what}` : name, type: "sketch", plane: pl, entities } as Feature;
    const source: ExtrudeSource = { kind: "profile", sketch: id, regions: materialRegions(arrangement(entities)).map(regionRef) };
    return { id, f, source, entities };
  };
  const done = (steps: Feature[], hidden: string[]): Try => ({ steps, hidden, body: steps[steps.length - 1].id });
  const list = chains(curves);

  if (form.kind === "extrusion") {
    if (!list) return "its sketch's curves cross or branch";
    const loops = list.filter((l) => l.closed);
    const pl = loops.length ? planeOf(loops) : null;
    if (!pl) return "its sketch has no closed shape in one plane";
    // How far it goes each way, from its box: along each axis the shape's own reach, moved by the start and the end.
    const own = boxOf(loops.flatMap(pointsOf));
    const spans: [number, number][] = [];
    for (let k = 0; k < 3; k++) {
      const n = pl.normal[k];
      if (Math.abs(n) < 0.02) continue;
      const [lo, hi] = [(box[k] - own[k]) / n, (box[k + 3] - own[k + 3]) / n];
      spans.push([Math.min(lo, hi), Math.max(lo, hi)]);
    }
    // (The steepest axis gives them best.)
    const k = [0, 1, 2].filter((i) => Math.abs(pl.normal[i]) >= 0.02).map((i, j) => [Math.abs(pl.normal[i]), j]).sort((a, b) => b[0] - a[0])[0][1];
    const [from, to] = spans[k];
    if (to - from < 0.01) return "its box gives it no height";
    const s = sketch(loops, pl);
    return [done([s.f, { id: newId("extrude"), name, type: "extrude", source: s.source, distance: to - from, mode: "new", ...(Math.abs(from) > 1e-6 ? { start: from } : {}) } as Feature], [s.id])];
  }

  if (form.kind === "revolution") {
    // Its axis: the line without which the rest are closed shapes.
    const ways: Try[] = [];
    const lines = curves.filter((c) => c.k === "line") as Extract<Curve, { k: "line" }>[];
    const angles = [...new Set(form.numbers.filter(([n]) => /angle|start|end/i.test(n)).map(([, v]) => v).filter((v) => Math.abs(v) <= 4 * Math.PI))];
    const turns: [number, number][] = [[0, 2 * Math.PI]];
    for (const a of angles) for (const b of angles) if (b - a > 1e-3 && b - a < 2 * Math.PI - 1e-6) turns.push([a, b]);
    for (const axis of lines) {
      const loops = chains(curves.filter((c) => c !== axis));
      if (!loops?.length || loops.some((l) => !l.closed)) continue;
      const pl = planeOf(loops);
      if (!pl || [axis.a, axis.b].some((p) => Math.abs(dot(sub(p, pl.origin), pl.normal)) > JOIN)) continue;
      const dir = unit(sub(axis.b, axis.a));
      for (const [from, to] of turns)
        for (const way of to - from > 2 * Math.PI - 1e-6 ? [1] : [1, -1]) {
          const d = dir.map((v) => v * way) as Vec3;
          // (Starting off its sketch: the sketch turned there.)
          const on = Math.abs(from) < 1e-9 ? pl : { origin: add(axis.a, turned(sub(pl.origin, axis.a), d, from)), xDir: turned(pl.xDir, d, from), normal: turned(pl.normal, d, from) };
          const s = sketch(loops, pl);
          const ref: AxisRef = { origin: axis.a as Vec3, dir: d };
          ways.push(done([{ ...s.f, plane: on } as Feature, { id: newId("revolve"), name, type: "revolve", source: s.source, axis: ref, angle: ((to - from) * 180) / Math.PI, mode: "new" } as Feature], [s.id]));
          if (ways.length >= 24) return ways;
        }
    }
    return ways.length ? ways : "its axis wasn't found";
  }

  // (The rest are of several sketches, which may cross one another: each one's curves by themselves.)
  const each = form.sketches.map((s) => ({ field: s.field ?? "", list: chains(s.curves as Curve[]) }));
  if (each.some((e) => !e.list)) return "its sketch's curves cross or branch";
  const parts = each.flatMap((e) => e.list!.map((l) => ({ field: e.field, l })));
  const loops = parts.filter((p) => p.l.closed);
  const loft = (a: ReturnType<typeof sketch>, b: ReturnType<typeof sketch>, more: object = {}) => ({ id: newId("loft"), name, type: "loft", sections: [a.source, b.source], ruled: true, mode: "new", ...more }) as unknown as Feature;

  if (form.kind === "blend") {
    if (loops.length !== 2) return "it isn't between two closed shapes";
    const [p, q] = loops.map((x) => planeOf([x.l]));
    if (!p || !q || len(cross(p.normal, q.normal)) > 1e-4) return "its two shapes aren't in planes side by side";
    const gap = dot(sub(q.origin, p.origin), p.normal);
    if (Math.abs(gap) > JOIN) {
      const [a, b] = [sketch([loops[0].l], p, "1"), sketch([loops[1].l], q, "2")];
      return [done([a.f, b.f, loft(a, b)], [a.id, b.id])];
    }
    // Both drawn in one plane: how far apart comes from the box; which is on top, only from the names they go by.
    const topAt = loops.findIndex((x) => /top|upper/i.test(x.field));
    if (topAt < 0) return "the file doesn't say which of its two shapes is on top";
    const k = [0, 1, 2].reduce((m, i) => (Math.abs(p.normal[i]) > Math.abs(p.normal[m]) ? i : m), 0);
    if (Math.abs(p.normal[k]) < 1 - 1e-6) return "its two shapes aren't in planes side by side";
    const up = (z: number): PlaneDef => ({ ...p, origin: add(p.origin, p.normal, (z - p.origin[k]) * p.normal[k]) });
    const [lo, hi] = [up(box[k]), up(box[k + 3])];
    const [a, b] = [sketch([loops[1 - topAt].l], lo, "1"), sketch([loops[topAt].l], hi, "2")];
    return [done([a.f, b.f, loft(a, b)], [a.id, b.id])];
  }

  // A sweep: a path, and a profile standing square to it somewhere along it (or one at each end).
  const pathNamed = parts.filter((p) => /path/i.test(p.field));
  const open = parts.filter((p) => !p.l.closed);
  const paths = open.length ? open : pathNamed.length ? pathNamed : loops;
  const ways: Try[] = [];
  for (const path of paths) {
    const rest = parts.filter((p) => p !== path);
    if (!rest.length || rest.some((p) => !p.l.closed)) continue;
    const run = path.l.curves;
    // The path's own plane: with a straight one, any it lies in.
    const straight = run.length === 1 && run[0].c.k === "line";
    const d0 = unit(sub(at(run[0].c, 1), at(run[0].c, 0)));
    const side = unit(cross(d0, Math.abs(d0[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
    const flat = straight ? { origin: at(run[0].c, 0), xDir: d0, normal: side } : planeOf([path.l]);
    if (!flat) continue;
    if (form.kind === "sweptblend") {
      const pls = rest.map((r) => planeOf([r.l]));
      if (rest.length !== 2 || pls.some((p) => !p)) continue;
      const line = sketch([path.l], flat, tr("Path"));
      const s = rest.map((r, i) => sketch([r.l], pls[i]!, `${i + 1}`));
      const guide = { kind: "sketch", sketch: line.id, entities: line.entities.map((e) => e.id) };
      ways.push(done([line.f, s[0].f, s[1].f, loft(s[0], s[1], straight ? {} : { guide, ruled: false })], [line.id, s[0].id, s[1].id]));
      continue;
    }
    const profile = rest.map((r) => r.l);
    const pl = planeOf(profile);
    if (!pl) continue;
    // Where along the path the profile stands: the curve that goes through its plane, square to it.
    const tangent = (g: { c: Curve; back: boolean }, f: number) => {
      const e = g.back ? 1 - f : f;
      const t = unit(sub(at(g.c, Math.min(1, e + 1e-4)), at(g.c, Math.max(0, e - 1e-4))));
      return g.back ? (t.map((v) => -v) as Vec3) : t;
    };
    const point = (g: { c: Curve; back: boolean }, f: number) => at(g.c, g.back ? 1 - f : f);
    let stand: { i: number; f: number } | null = null;
    run.forEach((g, i) => {
      for (let j = 0; j <= 200 && !stand; j++) {
        const f = j / 200;
        if (Math.abs(dot(sub(point(g, f), pl.origin), pl.normal)) < (g.c.k === "line" ? len(sub(g.c.b, g.c.a)) : Math.max(g.c.rx, g.c.ry) * Math.abs(g.c.t1 - g.c.t0)) / 390 + JOIN && Math.abs(dot(tangent(g, f), pl.normal)) > 0.9995) stand = { i, f };
      }
    });
    if (!stand) continue;
    // The profile carried back to the path's start: along each curve with its direction, over each corner by the
    // corner's turn.
    let { i, f } = stand as { i: number; f: number };
    let frame = pl;
    const move = (p: number[], q: number[], from: number[], to: number[]) => {
      const n = cross(from, to);
      const s = len(n);
      const w = (v: number[]) => (s < 1e-9 ? ([...v] as Vec3) : turned(v, unit(n), Math.atan2(s, dot(from, to))));
      frame = { origin: add(q, w(sub(frame.origin, p))), xDir: w(frame.xDir), normal: w(frame.normal) };
    };
    for (; i >= 0; i--, f = 1) {
      const g = run[i];
      if (g.c.k === "line") {
        const t = tangent(g, 0);
        const by = dot(sub(frame.origin, point(g, 0)), t);
        frame = { ...frame, origin: add(frame.origin, t, -by) };
      } else {
        const n = 64;
        for (let j = n; j > 0; j--) move(point(g, (f * j) / n), point(g, (f * (j - 1)) / n), tangent(g, (f * j) / n), tangent(g, (f * (j - 1)) / n));
      }
      if (i > 0) move(point(g, 0), point(g, 0), tangent(g, 0), tangent(run[i - 1], 1));
    }
    const line = sketch([path.l], flat, tr("Path"));
    const s = sketch(profile, pl, tr("Profile"));
    const corner = run.length > 1 ? { corner: "mitre" } : {};
    ways.push(done([line.f, { ...s.f, plane: frame } as Feature, { id: newId("sweep"), name, type: "sweep", source: s.source, path: { kind: "sketch", sketch: line.id, entities: line.entities.map((e) => e.id) }, mode: "new", ...corner } as Feature], [line.id, s.id]));
  }
  return ways.length ? ways : "its path wasn't found";
}

const KIND = { extrusion: "Extrusion", blend: "Blend", sweep: "Sweep", sweptblend: "Swept blend", revolution: "Revolution" } as const;

/** A family's forms as steps of ours. `build`: the bodies steps build (each with its box). */
export async function makeRvtForms(forms: RvtForm[], newId: (type: string) => string, build: (steps: Feature[]) => Promise<Built[]>, tr: (s: string) => string = (s) => s): Promise<MadeForms> {
  const out: MadeForms = { steps: [], bodies: new Map(), hidden: [], left: [], cut: 0, unsaid: 0 };
  const voids: { step: string; bodies: Built[] }[] = [];
  const solids: Built[] = [];
  for (const form of forms) {
    const v = isVoid(form);
    if (v === undefined) out.unsaid++;
    const name = `${tr(v ? "Void" : KIND[form.kind])} ${form.id}`;
    const ways = waysOf(form, name, newId, tr);
    let why = typeof ways === "string" ? ways : "built from its sketch, it doesn't stand in the box the file gives";
    let made: Try | undefined;
    let bodies: Built[] = [];
    if (typeof ways !== "string")
      for (const w of ways) {
        const got = await build(w.steps).catch(() => []);
        // (Shapes apart make a body each: together they stand in the box.)
        if (got.length && got.every((b) => (b.volume ?? 0) > 1e-6) && sameBox(boxOf(got.flatMap((b) => [b.box.slice(0, 3), b.box.slice(3)])), form.box!)) {
          made = w;
          bodies = got;
          break;
        }
        if (!got.length) why = "our engine couldn't build it";
      }
    if (!made) {
      out.left.push({ form, why, void: v === true });
      continue;
    }
    out.steps.push(...made.steps);
    out.hidden.push(...made.hidden);
    if (v) voids.push({ step: made.body, bodies });
    else {
      out.bodies.set(form.id, bodies.map((b) => b.id));
      solids.push(...bodies);
    }
  }
  for (const v of voids) {
    const hit = solids.filter((s) => v.bodies.some((b) => meet(s.box, b.box)));
    if (!hit.length) {
      // (A void that meets no solid here cuts what the family is put into: nothing to show of it.)
      out.steps = out.steps.filter((s) => s.id !== v.step);
      continue;
    }
    out.cut++;
    hit.forEach((s, i) => out.steps.push({ id: newId("boolean"), name: tr("Void cut"), type: "boolean", op: "subtract", target: s.id, tools: v.bodies.map((b) => b.id), ...(i < hit.length - 1 ? { keepTools: true } : {}) } as Feature));
  }
  return out;
}
