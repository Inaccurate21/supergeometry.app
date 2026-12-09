// Scripts (macros): a few lines of JavaScript that make steps - a sketch, extrudes, copies, patterns, unions,
// variables - with loops and sums where clicking would take long (forty holes on a curve, a staircase, a series of
// sizes). The script only describes steps; they are added to History together (one Undo takes them all back) and
// stay editable as any step.
//
// It runs in a worker of its own (scriptWorker.ts): it cannot touch the page, and one that runs too long is stopped.

import type { BooleanFeature, Feature, PlaneDef, ProjectDoc, SketchEntity, TransformFeature, Variable, Vec2, Vec3 } from "../doc/types";
import { arrangement, regionRef } from "../sketch/regions";

export interface ScriptResult {
  features: Feature[];
  variables: Variable[];
  log: string[];
}

/** What a script knows of the project: its bodies (id, name) and variables. */
export interface ScriptContext {
  bodies: { id: string; name: string }[];
  variables: Variable[];
  /** Variable values worked out (name → number). */
  values: Record<string, number>;
}

export function scriptContext(doc: ProjectDoc, bodies: { id: string; name: string }[], values: Record<string, number>): ScriptContext {
  return { bodies, variables: doc.variables ?? [], values };
}

const PLANES: Record<string, PlaneDef> = {
  XY: { origin: [0, 0, 0], normal: [0, 0, 1], xDir: [1, 0, 0] },
  XZ: { origin: [0, 0, 0], normal: [0, -1, 0], xDir: [1, 0, 0] },
  YZ: { origin: [0, 0, 0], normal: [1, 0, 0], xDir: [0, 1, 0] },
};
const AXES: Record<string, Vec3> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };

const num = (v: unknown, what: string): number => {
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(`${what} must be a number (got ${String(v)})`);
  return n;
};

/** Run a script's text: the steps it makes (not yet added), the variables it sets, what it printed. */
export function runScript(code: string, ctx: ScriptContext, stamp = Date.now().toString(36)): ScriptResult {
  const features: Feature[] = [];
  const variables: Variable[] = [];
  const log: string[] = [];
  let n = 0;
  const id = (kind: string) => `${kind}-s${stamp}-${++n}`;
  const named = new Map<string, number>();
  const name = (label: string) => {
    const k = (named.get(label) ?? 0) + 1;
    named.set(label, k);
    return `${label} (script) ${String(k).padStart(2, "0")}`;
  };
  const known = new Set(ctx.bodies.map((b) => b.id));
  /** A body by its id or its name. */
  const body = (b: unknown): string => {
    const s = typeof b === "string" ? b : (b as { id?: string })?.id;
    if (!s) throw new Error("Give a body (what extrude() returned, or a body's name)");
    if (known.has(s)) return s;
    const byName = ctx.bodies.find((x) => x.name === s);
    if (byName) return byName.id;
    throw new Error(`No body "${s}"`);
  };
  const madeBody = (bid: string) => (known.add(bid), bid);

  class Sketch {
    readonly id: string;
    readonly entities: SketchEntity[] = [];
    constructor(readonly plane: PlaneDef) {
      this.id = id("sketch");
      features.push({ id: this.id, name: name("Sketch"), type: "sketch", plane, entities: this.entities } as Feature);
    }
    private add(e: Record<string, unknown>) {
      this.entities.push({ id: `e${this.entities.length + 1}`, ...e } as SketchEntity);
      return this;
    }
    line(ax: number, ay: number, bx: number, by: number) {
      return this.add({ kind: "line", a: [num(ax, "x"), num(ay, "y")], b: [num(bx, "x"), num(by, "y")] });
    }
    rect(x0: number, y0: number, x1: number, y1: number) {
      const [a, b, c, d] = [num(x0, "x"), num(y0, "y"), num(x1, "x"), num(y1, "y")];
      return this.add({ kind: "polyline", points: [[a, b], [c, b], [c, d], [a, d]], closed: true });
    }
    centerRect(cx: number, cy: number, w: number, h: number) {
      return this.rect(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2);
    }
    circle(cx: number, cy: number, r: number) {
      if (!(num(r, "radius") > 0)) throw new Error("A circle's radius must be more than 0");
      return this.add({ kind: "circle", center: [num(cx, "x"), num(cy, "y")], radius: r });
    }
    polyline(points: Vec2[], closed = false) {
      if (!Array.isArray(points) || points.length < 2) throw new Error("polyline() needs two points or more: [[x, y], ...]");
      return this.add({ kind: "polyline", points: points.map((p) => [num(p[0], "x"), num(p[1], "y")]), closed: !!closed });
    }
    /** A regular polygon: n sides round (cx, cy), its corners r from the middle. */
    polygon(cx: number, cy: number, r: number, sides: number) {
      const k = Math.max(3, Math.round(num(sides, "sides")));
      const pts: Vec2[] = [];
      for (let i = 0; i < k; i++) pts.push([cx + r * Math.cos((2 * Math.PI * i) / k + Math.PI / 2), cy + r * Math.sin((2 * Math.PI * i) / k + Math.PI / 2)]);
      return this.polyline(pts, true);
    }
  }

  const source = (s: unknown) => {
    if (!(s instanceof Sketch)) throw new Error("Give a sketch (what sketch() returned)");
    // The shapes as drawn: a circle inside a rectangle is a hole in it, a shape inside that hole solid again
    // (each region's depth: how many regions it is a hole of, one inside another).
    const all = arrangement(s.entities).regions;
    const key = (l: { pieces: { piece: number }[] }) => l.pieces.map((q) => q.piece).sort((a, b) => a - b).join(",");
    const parent = new Map<number, number>();
    all.forEach((r, i) => all.forEach((o, j) => i !== j && o.holes.some((h) => key(h) === key(r.outer)) && parent.set(i, j)));
    const depth = (i: number, seen = 0): number => (parent.has(i) && seen < all.length ? 1 + depth(parent.get(i)!, seen + 1) : 0);
    const regions = all.filter((_, i) => depth(i) % 2 === 0).map(regionRef);
    if (!regions.length) throw new Error("The sketch has no closed shape to extrude");
    return { kind: "profile" as const, sketch: s.id, regions };
  };
  const plane = (p: unknown = "XY", offset = 0): PlaneDef => {
    if (typeof p === "string") {
      const base = PLANES[p.toUpperCase()];
      if (!base) throw new Error(`No plane "${p}" (XY, XZ or YZ)`);
      return { ...base, origin: base.normal.map((v) => v * num(offset, "offset")) as Vec3 };
    }
    const q = p as { origin: Vec3; normal: Vec3; xDir?: Vec3 };
    if (!q?.origin || !q?.normal) throw new Error("A plane is \"XY\", \"XZ\", \"YZ\" or {origin, normal}");
    return { origin: q.origin, normal: q.normal, xDir: q.xDir ?? (Math.abs(q.normal[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]) };
  };
  const transform = (bodies: string[], op: TransformFeature["op"], copy: boolean, label: string) => {
    const f = { id: id("transform"), name: name(label), type: "transform", bodies, copy, op } as TransformFeature;
    features.push(f);
    return f;
  };

  const api = {
    /** A sketch on a plane ("XY", "XZ", "YZ", raised by `offset`; or {origin, normal}). */
    sketch: (p?: unknown, offset?: number) => new Sketch(plane(p, offset ?? 0)),
    /** The sketch's shapes pulled `distance` (negative: the other way): a new body, or joined to / cut from `target`. */
    extrude(s: unknown, distance: number, mode: "new" | "join" | "cut" | "intersect" = "new", target?: unknown) {
      const fid = id("extrude");
      const d = num(distance, "distance");
      if (Math.abs(d) < 1e-9) throw new Error("Extrude by 0 makes nothing");
      if (!["new", "join", "cut", "intersect"].includes(mode)) throw new Error(`No mode "${mode}" (new, join, cut, intersect)`);
      if (mode !== "new" && target === undefined) throw new Error(`extrude(..., "${mode}", body): which body to ${mode}`);
      features.push({ id: fid, name: name("Extrude"), type: "extrude", source: source(s), distance: d, mode, ...(target !== undefined ? { target: body(target) } : {}) } as Feature);
      return mode === "new" ? madeBody(fid) : body(target);
    },
    /** Moved by (dx, dy, dz). */
    move(b: unknown, dx = 0, dy = 0, dz = 0) {
      transform([body(b)], { kind: "move", translate: [num(dx, "dx"), num(dy, "dy"), num(dz, "dz")] }, false, "Move");
      return body(b);
    },
    /** Turned `angle` degrees about an axis ("X", "Y", "Z") through `origin`. */
    rotate(b: unknown, angle: number, axis: "X" | "Y" | "Z" = "Z", origin: Vec3 = [0, 0, 0]) {
      const ax = AXES[String(axis).toUpperCase()];
      if (!ax) throw new Error(`No axis "${axis}" (X, Y or Z)`);
      transform([body(b)], { kind: "move", translate: [0, 0, 0], rotate: { origin, axis: ax, angle: num(angle, "angle") } }, false, "Rotate");
      return body(b);
    },
    /** A copy moved by (dx, dy, dz): the copy's body. */
    copy(b: unknown, dx = 0, dy = 0, dz = 0) {
      const src = body(b);
      const f = transform([src], { kind: "move", translate: [num(dx, "dx"), num(dy, "dy"), num(dz, "dz")] }, true, "Copy");
      return madeBody(`${f.id}:${src}:0`);
    },
    /** `count` in a row (the first is the body itself), `spacing` apart along (dx, dy, dz): the copies' bodies. */
    pattern(b: unknown, count: number, spacing: number, dir: Vec3 = [1, 0, 0]) {
      const src = body(b);
      const c = Math.max(2, Math.round(num(count, "count")));
      const f = transform([src], { kind: "linear", dir, spacing: num(spacing, "spacing"), count: c }, true, "Pattern");
      return Array.from({ length: c - 1 }, (_, k) => madeBody(`${f.id}:${src}:${k}`));
    },
    /** `count` round an axis ("Z" through `origin`) over `angle` degrees (360: all round): the copies' bodies. */
    circular(b: unknown, count: number, angle = 360, axis: "X" | "Y" | "Z" = "Z", origin: Vec3 = [0, 0, 0]) {
      const src = body(b);
      const c = Math.max(2, Math.round(num(count, "count")));
      const ax = AXES[String(axis).toUpperCase()];
      if (!ax) throw new Error(`No axis "${axis}" (X, Y or Z)`);
      const f = transform([src], { kind: "circular", axis: { origin, dir: ax }, count: c, angle: num(angle, "angle") }, true, "Circular Pattern");
      return Array.from({ length: c - 1 }, (_, k) => madeBody(`${f.id}:${src}:${k}`));
    },
    /** The bodies joined into the first. */
    union(target: unknown, ...tools: unknown[]) {
      return boolean("union", target, tools);
    },
    /** The others cut from the first (they are used up). */
    subtract(target: unknown, ...tools: unknown[]) {
      return boolean("subtract", target, tools);
    },
    intersect(target: unknown, ...tools: unknown[]) {
      return boolean("intersect", target, tools);
    },
    /** A variable set (made if it is not there): its expression, as in the Variables window. */
    variable(nm: string, expr: string | number) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(String(nm))) throw new Error(`"${nm}" is not a name a variable can have`);
      const v = { name: String(nm), expr: String(expr) };
      const at = variables.findIndex((x) => x.name === v.name);
      if (at >= 0) variables[at] = v;
      else variables.push(v);
      if (typeof expr === "number") ctx.values[v.name] = expr;
      return v.name;
    },
    /** A variable's value now (a number). */
    value(nm: string) {
      const v = ctx.values[nm];
      if (v === undefined) throw new Error(`No variable "${nm}"`);
      return v;
    },
    /** The project's bodies: [{id, name}]. */
    bodies: () => [...ctx.bodies],
    print: (...a: unknown[]) => void log.push(a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" ")),
    PI: Math.PI,
  };
  const boolean = (op: BooleanFeature["op"], target: unknown, tools: unknown[]) => {
    if (!tools.length) throw new Error(`${op}() needs two bodies or more`);
    const f: BooleanFeature = { id: id("boolean"), name: name(op[0].toUpperCase() + op.slice(1)), type: "boolean", op, target: body(target), tools: tools.flat().map(body) } as BooleanFeature;
    features.push(f);
    return f.target;
  };

  const names = Object.keys(api);
  // (Strict: no stray globals; the worker has no page to reach anyway.)
  const fn = new Function(...names, "Math", `"use strict";\n${code}`);
  fn(...names.map((k) => (api as Record<string, unknown>)[k]), Math);
  if (features.length > 2000) throw new Error(`The script made ${features.length} steps: 2000 at most`);
  return { features, variables, log };
}

/** Example scripts for the window's list. */
export const EXAMPLES: { name: string; code: string }[] = [
  {
    name: "Plate with a grid of holes",
    code: `// A 120 × 80 × 5 plate with 4 × 3 holes Ø6, 25 apart
const s = sketch("XY");
s.rect(0, 0, 120, 80);
for (let i = 0; i < 4; i++)
  for (let j = 0; j < 3; j++) s.circle(22.5 + i * 25, 15 + j * 25, 3);
const plate = extrude(s, 5);
print("made", plate);`,
  },
  {
    name: "Staircase",
    code: `// 8 steps, 250 deep, 175 high, 900 wide (each a block from the floor up)
const steps = 8, run = 250, rise = 175, width = 900;
let stairs = null;
for (let i = 0; i < steps; i++) {
  const s = sketch("XY");
  s.rect(i * run, 0, (i + 1) * run, width);
  const b = extrude(s, (i + 1) * rise);
  stairs = stairs ? union(stairs, b) : b;
}`,
  },
  {
    name: "Gear-like ring of teeth",
    code: `// A disc Ø60 with 24 teeth
const d = sketch("XY");
d.circle(0, 0, 30);
const disc = extrude(d, 8);
const t = sketch("XY");
t.centerRect(0, 31.5, 3, 4);
const tooth = extrude(t, 8);
const teeth = circular(tooth, 24);
union(disc, tooth, ...teeth);`,
  },
];
