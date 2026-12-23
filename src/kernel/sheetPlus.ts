// More for sheets: beads pressed in, press-in hardware, perforation, a flange along a chain of edges (its section),
// and reading a body as a sheet (its thickness, its bends, the bend table). Our own.

import { basicFaceExtrusion, makeBox, makeCylinder, makePolygon, makeSphere, revolution, Vector, type Shape3D } from "replicad";
import type { Vec2, Vec3 } from "../doc/types";
import { add, cross, dot, len, norm, scale, sub } from "../geom";

// ---------------------------------------------------------------------------------------------------------- bead

/** The bead's round: the circle that is `width` across where it leaves the sheet and stands `height` above it. */
export function beadCircle(width: number, height: number): { r: number; drop: number } {
  if (!(width > 0) || !(height > 0)) throw new Error("A bead needs a width and a height");
  if (height > width / 2 + 1e-9) throw new Error("A bead can't stand higher than half its width");
  const r = (width * width) / 4 / (2 * height) + height / 2;
  return { r, drop: r - height };
}

/** A capsule of radius r along a polyline: a cylinder each stretch, a ball at each point (round ends). */
function capsule(pts: Vec3[], r: number, fuse: (a: Shape3D, b: Shape3D) => Shape3D): Shape3D {
  let out: Shape3D | null = null;
  const join = (s: Shape3D) => (out = out ? fuse(out, s) : s);
  for (let i = 0; i + 1 < pts.length; i++) {
    const d = sub(pts[i + 1], pts[i]);
    if (len(d) < 1e-9) continue;
    join(makeCylinder(r, len(d), pts[i], norm(d)) as Shape3D);
  }
  for (const p of pts) join(makeSphere(r).translate(p) as Shape3D);
  if (!out) throw new Error("The bead's line has no length");
  return out;
}

/** A box standing on a plane (point `o`, normal `n` up), wide enough for everything within `reach` of `o`, `h` tall. */
function slab(o: Vec3, n: Vec3, reach: number, from: number, to: number): Shape3D {
  // (Axis-aligned when it can be; else a big box turned to the plane.)
  const lo: Vec3 = [o[0] - reach, o[1] - reach, o[2] - reach];
  const hi: Vec3 = [o[0] + reach, o[1] + reach, o[2] + reach];
  const k = [0, 1, 2].find((i) => Math.abs(Math.abs(n[i]) - 1) < 1e-9);
  if (k !== undefined) {
    const s = Math.sign(n[k]);
    const a = o[k] + s * from;
    const b = o[k] + s * to;
    lo[k] = Math.min(a, b);
    hi[k] = Math.max(a, b);
    return makeBox(lo, hi) as Shape3D;
  }
  const box = makeBox([-reach, -reach, from], [reach, reach, to]) as Shape3D;
  // Turned so its z is n.
  const ax = norm(cross([0, 0, 1], n));
  const ang = (Math.acos(Math.max(-1, Math.min(1, n[2]))) * 180) / Math.PI;
  return (len(cross([0, 0, 1], n)) > 1e-9 ? box.rotate(ang, [0, 0, 0], ax) : box).translate(o) as Shape3D;
}

/**
 * What a bead along `pts` (points on the face, `top` a point of it, `n` its way out) adds to the sheet and cuts out of
 * it: the ridge (the round above the face) and the hollow under it (the same round `t` lower, above the far face).
 */
export function beadParts(pts: Vec3[], top: Vec3, n: Vec3, t: number, width: number, height: number, fuse: (a: Shape3D, b: Shape3D) => Shape3D, common: (a: Shape3D, b: Shape3D) => Shape3D): { add: Shape3D; cut: Shape3D } {
  const { r, drop } = beadCircle(width, height);
  const on = pts.map((p) => sub(p, scale(n, dot(sub(p, top), n))));
  let reach = r * 4;
  for (const p of on) reach = Math.max(reach, len(sub(p, top)) + r * 4);
  const outer = capsule(on.map((p) => sub(p, scale(n, drop))), r, fuse);
  const inner = capsule(on.map((p) => sub(p, scale(n, drop + t))), r, fuse);
  const add_ = common(outer, slab(top, n, reach, 0, height + 1));
  const cut = common(inner, slab(top, n, reach, -t, height + 1));
  return { add: add_, cut };
}

/** A trapezoid bead's top: `width` across at the sheet, walls `angle`° up from it, `height` tall. */
export function trapezoidTop(width: number, height: number, angle: number): number {
  if (!(width > 0) || !(height > 0)) throw new Error("A bead needs a width and a height");
  if (!(angle > 0 && angle <= 90)) throw new Error("The wall's angle goes from above 0° to 90°");
  const top = width - (2 * height) / Math.tan((angle * Math.PI) / 180);
  if (!(top > 1e-6)) throw new Error("At this angle the walls meet below that height - lower it, or make the bead wider or its walls steeper");
  return top;
}

/** A solid with the cross-section `sec` ((across, up) pairs, `up` along `n`) carried from `a` to `b`. */
function prismAlong(a: Vec3, b: Vec3, n: Vec3, sec: Vec2[]): Shape3D {
  const d = norm(sub(b, a));
  const u = norm(cross(d, n));
  const pts = sec.map(([x, y]): Vec3 => [a[0] + u[0] * x + n[0] * y, a[1] + u[1] * x + n[1] * y, a[2] + u[2] * x + n[2] * y]);
  return basicFaceExtrusion(makePolygon(pts), new Vector(sub(b, a))) as Shape3D;
}

/** The half-section `half` ((out from the axis, up) pairs, from the axis out and back) turned round `n` at `p`. */
function turned(p: Vec3, n: Vec3, half: Vec2[]): Shape3D {
  const k = [0, 1, 2].reduce((m, i) => (Math.abs(n[i]) < Math.abs(n[m]) ? i : m), 0);
  const e: Vec3 = [0, 0, 0];
  e[k] = 1;
  const u = norm(cross(n, e));
  const pts = half.map(([x, y]): Vec3 => [p[0] + u[0] * x + n[0] * y, p[1] + u[1] * x + n[1] * y, p[2] + u[2] * x + n[2] * y]);
  return revolution(makePolygon(pts), p, n, 360) as Shape3D;
}

/**
 * A trapezoid bead (flat top, straight walls `angle`° up from the sheet) along `pts`: what it adds and cuts, as for
 * the round one - each stretch a prism of the section, each point (the ends too) the section turned round (a cone cut
 * flat), so it bends round corners and ends rounded.
 */
export function trapezoidParts(pts: Vec3[], top: Vec3, n: Vec3, t: number, width: number, height: number, angle: number, fuse: (a: Shape3D, b: Shape3D) => Shape3D, common: (a: Shape3D, b: Shape3D) => Shape3D): { add: Shape3D; cut: Shape3D } {
  const topW = trapezoidTop(width, height, angle);
  const slope = Math.tan((angle * Math.PI) / 180);
  const on = pts.map((p) => sub(p, scale(n, dot(sub(p, top), n))));
  // (The walls carried on below the face, by the sheet's thickness and a bit, so the ridge joins the sheet cleanly.)
  const below = t + 1;
  const wBelow = width / 2 + below / slope;
  const solidAt = (lift: number) => {
    const sec: Vec2[] = [
      [-wBelow, -below + lift],
      [wBelow, -below + lift],
      [topW / 2, height + lift],
      [-topW / 2, height + lift],
    ];
    const half: Vec2[] = [
      [0, -below + lift],
      [wBelow, -below + lift],
      [topW / 2, height + lift],
      [0, height + lift],
    ];
    let out: Shape3D | null = null;
    const join = (x: Shape3D) => (out = out ? fuse(out, x) : x);
    for (let i = 0; i + 1 < on.length; i++) if (len(sub(on[i + 1], on[i])) > 1e-9) join(prismAlong(on[i], on[i + 1], n, sec));
    for (const p of on) join(turned(p, n, half));
    if (!out) throw new Error("The bead's line has no length");
    return out as Shape3D;
  };
  let reach = width * 4;
  for (const p of on) reach = Math.max(reach, len(sub(p, top)) + width * 4);
  const shift = (s: Shape3D, k: number) => s.translate(scale(n, k)) as Shape3D;
  const add_ = common(shift(solidAt(0), 0) as Shape3D, slab(top, n, reach, 0, height + 1));
  const cut = common(shift(solidAt(0), -t), slab(top, n, reach, -t, height + 1));
  return { add: add_, cut };
}

/**
 * A louver along the straight line `a`–`b` on the face (`n` out, the sheet `t` thick under it): a strip `width` wide
 * beside the line lanced along its far side and both ends, then lifted at the far side to `height` - hinged on the line,
 * an opening `height` tall along the far side, a closing wall of the sheet's thickness at each end. `side` -1 puts the
 * strip on the other side of the line. What it adds (the lifted strip, the end walls) and cuts (the strip's place).
 */
export function louverParts(a: Vec3, b: Vec3, top: Vec3, n: Vec3, t: number, width: number, height: number, side: 1 | -1): { add: Shape3D[]; cut: Shape3D } {
  if (!(width > 0) || !(height > 0)) throw new Error("A louver needs a width and a height");
  if (!(height > t)) throw new Error("A louver has to stand higher than the sheet is thick, or nothing opens");
  if (!(height < width * 2)) throw new Error("A louver can't stand higher than twice its width");
  const A = sub(a, scale(n, dot(sub(a, top), n)));
  const B = sub(b, scale(n, dot(sub(b, top), n)));
  const L = len(sub(B, A));
  if (!(L > 2 * t + 1e-6)) throw new Error("The louver's line is too short (it has to be longer than twice the sheet's thickness)");
  const d = norm(sub(B, A));
  // (Across: from the line towards the strip; the prism's own across is d × n.)
  const sec = (pts: Vec2[]): Vec2[] => pts.map(([x, y]) => [x * side, y]);
  const strip = prismAlong(A, B, n, sec([[0, -t], [width, -t], [width, 0], [0, 0]]));
  // The lifted strip: hinged on the line, its far edge `height` up (its top there; the same thickness, upright).
  const hood = prismAlong(A, B, n, sec([[0, -t], [0, 0], [width, height], [width, height - t]]));
  // The ends: walls of the sheet's thickness closing the space under the strip.
  const wall = (p: Vec3) => prismAlong(p, add(p, scale(d, t)), n, sec([[0, -t], [width, -t], [width, height], [0, 0]]));
  const ends = [wall(sub(A, scale(d, t))), wall(B)];
  return { add: [hood, ...ends], cut: strip };
}

// ------------------------------------------------------------------------------------------------- press-in hardware

/** Self-clinching hardware by thread size: the mounting hole, the part's shank/head, the least sheet it takes. */
export interface PressSize {
  name: string;
  /** The hole punched in the sheet. */
  hole: number;
  /** Nut / standoff: across its body above the sheet; stud: its head. */
  body: number;
  /** How tall the nut's body, or a stud's head, stands. */
  height: number;
  /** The thread (stud's shank; nut's and standoff's hole). */
  thread: number;
  minSheet: number;
  /** The thread's pitch (ISO coarse), for its cosmetic thread. */
  pitch: number;
  /** The lengths studs and standoffs come in (mm past the sheet): the usual series, not one maker's. */
  studs: number[];
  standoffs: number[];
}

export const PRESS_SIZES: PressSize[] = [
  { name: "M2.5", hole: 4.2, body: 6.4, height: 2.2, thread: 2.5, minSheet: 0.8, pitch: 0.45, studs: [6, 8, 10, 12, 15, 18, 20], standoffs: [3, 4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 25] },
  { name: "M3", hole: 4.2, body: 6.4, height: 2.2, thread: 3, minSheet: 0.8, pitch: 0.5, studs: [6, 8, 10, 12, 15, 18, 20, 25], standoffs: [3, 4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 25] },
  { name: "M4", hole: 5.4, body: 7.9, height: 2.6, thread: 4, minSheet: 0.8, pitch: 0.7, studs: [8, 10, 12, 15, 18, 20, 25, 30], standoffs: [4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 25] },
  { name: "M5", hole: 6.4, body: 8.7, height: 3.2, thread: 5, minSheet: 0.8, pitch: 0.8, studs: [10, 12, 15, 18, 20, 25, 30], standoffs: [6, 8, 10, 12, 15, 20, 25] },
  { name: "M6", hole: 8.7, body: 11.1, height: 4.1, thread: 6, minSheet: 1.2, pitch: 1, studs: [12, 15, 18, 20, 25, 30, 35], standoffs: [8, 10, 12, 15, 20, 25] },
  { name: "M8", hole: 10.5, body: 12.7, height: 5.5, thread: 8, minSheet: 1.4, pitch: 1.25, studs: [15, 20, 25, 30, 35, 40], standoffs: [10, 12, 15, 20, 25] },
];

export const pressSize = (name: string) => PRESS_SIZES.find((s) => s.name === name) ?? null;

/** The lengths a stud or a standoff of a size comes in ([] for a nut or an unknown size). */
export function pressLengths(kind: string, size: string): number[] {
  const s = pressSize(size);
  if (!s || kind === "nut") return [];
  return kind === "stud" ? s.studs : s.standoffs;
}

/** The length of the series nearest to `length` (the length itself when it has none). */
export function nearestPressLength(kind: string, size: string, length: number): number {
  const list = pressLengths(kind, size);
  return list.length ? list.reduce((a, b) => (Math.abs(b - length) < Math.abs(a - length) ? b : a)) : length;
}

export function pressFault(kind: string, size: string, length: number, t: number, fromSeries = false): string | null {
  const s = pressSize(size);
  if (!s) return `No press-in size ${size}`;
  if (t < s.minSheet - 1e-9) return `A ${size} press-in part needs a sheet at least ${s.minSheet} mm thick (this one is ${+t.toFixed(2)})`;
  if (kind !== "nut" && !(length > 0)) return "A stud or a standoff needs a length";
  if (fromSeries && kind !== "nut" && !pressLengths(kind, size).some((l) => Math.abs(l - length) < 1e-6))
    return `A ${size} ${kind === "stud" ? "stud" : "standoff"} does not come ${+length.toFixed(2)} mm long (the series: ${pressLengths(kind, size).join(", ")})`;
  return null;
}

/**
 * One press-in part at `at` on the face (n out of it, the sheet `t` thick under it): the hole it goes in, and the part
 * - its shank through the sheet, the rest standing out of the face.
 */
export function pressParts(kind: "nut" | "stud" | "standoff", size: string, length: number, at: Vec3, n: Vec3, t: number, fuse: (a: Shape3D, b: Shape3D) => Shape3D, cut: (a: Shape3D, b: Shape3D) => Shape3D): { hole: Shape3D; part: Shape3D } {
  const s = pressSize(size);
  if (!s) throw new Error(`No press-in size ${size}`);
  const under = sub(at, scale(n, t));
  const hole = makeCylinder(s.hole / 2, t + 0.02, sub(under, scale(n, 0.01)), n) as Shape3D;
  const shank = makeCylinder(s.hole / 2, t, under, n) as Shape3D;
  let part: Shape3D;
  if (kind === "stud") {
    // The head flush under the far face, the shank through, the thread out of the face.
    const head = makeCylinder(s.body / 2, Math.min(s.height, 1.2), sub(under, scale(n, Math.min(s.height, 1.2))), n) as Shape3D;
    part = fuse(fuse(head, shank), makeCylinder(s.thread / 2, length, at, n) as Shape3D);
  } else {
    const tall = kind === "nut" ? s.height : length;
    const body = makeCylinder(s.body / 2, tall, at, n) as Shape3D;
    part = cut(fuse(body, shank), makeCylinder(s.thread / 2, tall + t + 0.02, sub(under, scale(n, 0.01)), n) as Shape3D);
  }
  return { hole, part };
}

// -------------------------------------------------------------------------------------------------- perforation

export interface PerforateSpec {
  shape: "round" | "square" | "hex" | "slot";
  size: number;
  length?: number;
  pitch: number;
  stagger: boolean;
  margin: number;
  angle?: number;
}

/** How far a hole reaches from its centre (its round about it). */
export function holeReach(s: PerforateSpec): number {
  if (s.shape === "round") return s.size / 2;
  if (s.shape === "square") return (s.size / 2) * Math.SQRT2;
  if (s.shape === "hex") return s.size / Math.sqrt(3);
  return Math.max(s.size, s.length ?? s.size * 2) / 2;
}

export function perforateFault(s: PerforateSpec): string | null {
  if (!(s.size > 0)) return "The holes need a size";
  if (!(s.pitch > 0)) return "The holes need a pitch";
  if (s.shape === "slot" && !((s.length ?? 0) > s.size)) return "A slot must be longer than it is wide";
  const across = s.shape === "slot" ? s.size : s.shape === "square" ? s.size : s.shape === "hex" ? (2 * s.size) / Math.sqrt(3) : s.size;
  if (s.pitch <= across + 1e-9 && s.shape !== "slot") return "The pitch must be more than a hole's size (they would run into each other)";
  if (s.shape === "slot" && s.pitch <= s.size + 1e-9) return "The pitch must be more than a slot's width";
  if (!(s.margin >= 0)) return "The margin can't be less than 0";
  return null;
}

function inside(p: Vec2, loop: Vec2[]): boolean {
  let c = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [xi, yi] = loop[i];
    const [xj, yj] = loop[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

function distToLoop(p: Vec2, loop: Vec2[]): number {
  let d = Infinity;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i];
    const b = loop[(i + 1) % loop.length];
    const ab: Vec2 = [b[0] - a[0], b[1] - a[1]];
    const l2 = ab[0] * ab[0] + ab[1] * ab[1];
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1]) / l2)) : 0;
    d = Math.min(d, Math.hypot(p[0] - a[0] - t * ab[0], p[1] - a[1] - t * ab[1]));
  }
  return d;
}

/**
 * The holes' centres on a face (its outline the first loop, holes in it the rest, in its own flat coordinates): a grid
 * of the pitch (staggered rows: every other one moved half a pitch, the rows pitch·√3/2 apart), centred on the face,
 * keeping the holes whose round stays `margin` clear of every edge.
 */
export function perforateCentres(loops: Vec2[][], s: PerforateSpec): Vec2[] {
  const fault = perforateFault(s);
  if (fault) throw new Error(fault);
  const [outer, ...holes] = loops;
  const xs = outer.map((p) => p[0]);
  const ys = outer.map((p) => p[1]);
  const c: Vec2 = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const big = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 + s.pitch;
  const a = ((s.angle ?? 0) * Math.PI) / 180;
  const [ca, sa] = [Math.cos(a), Math.sin(a)];
  const dy = s.stagger ? (s.pitch * Math.sqrt(3)) / 2 : s.pitch;
  const keep = holeReach(s) + s.margin;
  const out: Vec2[] = [];
  const nRows = Math.ceil(big / dy);
  const nCols = Math.ceil(big / s.pitch) + 1;
  for (let j = -nRows; j <= nRows; j++)
    for (let i = -nCols; i <= nCols; i++) {
      const u = (i + (s.stagger && j % 2 !== 0 ? 0.5 : 0)) * s.pitch;
      const v = j * dy;
      const p: Vec2 = [c[0] + u * ca - v * sa, c[1] + u * sa + v * ca];
      if (!inside(p, outer) || holes.some((h) => inside(p, h))) continue;
      if (distToLoop(p, outer) < keep - 1e-9 || holes.some((h) => distToLoop(p, h) < keep - 1e-9)) continue;
      out.push(p);
    }
  return out;
}

/** A hole's outline at a centre (in the face's flat coordinates), its corners in turn; null: a circle (round). */
export function holeOutline(s: PerforateSpec, c: Vec2): Vec2[] | null {
  const a = ((s.angle ?? 0) * Math.PI) / 180;
  const rot = (x: number, y: number): Vec2 => [c[0] + x * Math.cos(a) - y * Math.sin(a), c[1] + x * Math.sin(a) + y * Math.cos(a)];
  if (s.shape === "round") return null;
  if (s.shape === "square") {
    const h = s.size / 2;
    return [rot(-h, -h), rot(h, -h), rot(h, h), rot(-h, h)];
  }
  if (s.shape === "hex") {
    const r = s.size / Math.sqrt(3);
    return [0, 1, 2, 3, 4, 5].map((k) => rot(r * Math.cos((k * Math.PI) / 3), r * Math.sin((k * Math.PI) / 3)));
  }
  // A slot: its straight sides, its round ends in 8 steps each.
  const w = s.size / 2;
  const half = (s.length ?? 2 * s.size) / 2 - w;
  const pts: Vec2[] = [];
  for (let k = 0; k <= 8; k++) {
    const th = -Math.PI / 2 + (k * Math.PI) / 8;
    pts.push(rot(half + w * Math.cos(th), w * Math.sin(th)));
  }
  for (let k = 0; k <= 8; k++) {
    const th = Math.PI / 2 + (k * Math.PI) / 8;
    pts.push(rot(-half + w * Math.cos(th), w * Math.sin(th)));
  }
  return pts;
}

/** The area a hole takes (for the open area a perforation gives). */
export function holeArea(s: PerforateSpec): number {
  if (s.shape === "round") return (Math.PI * s.size * s.size) / 4;
  if (s.shape === "square") return s.size * s.size;
  if (s.shape === "hex") return ((Math.sqrt(3) / 2) * s.size * s.size);
  const l = s.length ?? 2 * s.size;
  return (l - s.size) * s.size + (Math.PI * s.size * s.size) / 4;
}

// ------------------------------------------------------------------------------------------------- the bend table

export interface BendRow {
  n: number;
  angle: number;
  radius: number;
  length: number;
  allowance: number;
  /** Bend deduction: what the flat is shorter than the two flanges' outside lengths together. */
  deduction: number;
  up: boolean;
}

/** A bend's numbers: allowance = θ(R + K t); outside setback = (R + t) tan(θ/2); deduction = 2·setback − allowance. */
export function bendNumbers(angleDeg: number, radius: number, t: number, k: number): { allowance: number; deduction: number } {
  const th = (angleDeg * Math.PI) / 180;
  const allowance = th * (radius + k * t);
  const setback = angleDeg < 179.999 ? (radius + t) * Math.tan(th / 2) : radius + t;
  return { allowance, deduction: 2 * setback - allowance };
}

export function bendTableCSV(rows: BendRow[], t: number, k: number): string {
  const r = (v: number) => (Math.round(v * 1000) / 1000).toString();
  const out = [`# thickness ${r(t)} mm; K-factor ${r(k)}`, "bend,direction,angle (deg),inside radius (mm),length (mm),allowance (mm),deduction (mm)"];
  for (const b of rows) out.push([b.n, b.up ? "up" : "down", r(b.angle), r(b.radius), r(b.length), r(b.allowance), r(b.deduction)].join(","));
  return out.join("\n") + "\n";
}

/** Sheet rules: a material and its thickness, the bend radius it takes and its K-factor. */
export interface SheetRule {
  name: string;
  thickness: number;
  radius: number;
  k: number;
}

export const SHEET_RULES: SheetRule[] = [
  { name: "Steel 1 mm", thickness: 1, radius: 1, k: 0.44 },
  { name: "Steel 1.5 mm", thickness: 1.5, radius: 1.5, k: 0.44 },
  { name: "Steel 2 mm", thickness: 2, radius: 2, k: 0.44 },
  { name: "Stainless 1 mm", thickness: 1, radius: 1.5, k: 0.45 },
  { name: "Stainless 1.5 mm", thickness: 1.5, radius: 2, k: 0.45 },
  { name: "Aluminium 1 mm", thickness: 1, radius: 1, k: 0.4 },
  { name: "Aluminium 2 mm", thickness: 2, radius: 2, k: 0.4 },
  { name: "Aluminium 3 mm", thickness: 3, radius: 4.5, k: 0.42 },
  { name: "Copper 1 mm", thickness: 1, radius: 0.8, k: 0.35 },
];

/** The flange's section (in its own plane: u out past the edge, v up off the face): the bend's band, then the leg. */
export function flangeSection(t: number, radius: number, angleDeg: number, length: number): { arcs: { r: number; a0: number; a1: number }[]; outline: Vec2[] } {
  const th = (angleDeg * Math.PI) / 180;
  // The bend's centre: R above the face, over the edge (u 0).
  const pts: Vec2[] = [];
  const steps = Math.max(4, Math.ceil(angleDeg / 6));
  // Outer arc (radius R + t, round from straight down) then the leg's far end, back along the inner arc.
  const at = (r: number, a: number): Vec2 => [r * Math.sin(a), radius - r * Math.cos(a)];
  for (let i = 0; i <= steps; i++) pts.push(at(radius + t, (th * i) / steps));
  const out: Vec2 = [Math.cos(th), Math.sin(th)];
  const lastO = pts[pts.length - 1];
  const tipO: Vec2 = [lastO[0] + out[0] * length, lastO[1] + out[1] * length];
  const lastI = at(radius, th);
  const tipI: Vec2 = [lastI[0] + out[0] * length, lastI[1] + out[1] * length];
  if (length > 1e-9) pts.push(tipO, tipI);
  for (let i = steps; i >= 0; i--) pts.push(at(radius, (th * i) / steps));
  return { arcs: [{ r: radius, a0: 0, a1: th }, { r: radius + t, a0: 0, a1: th }], outline: pts };
}

/** Its area: the band θ((R+t)² − R²)/2 and the leg t·length. */
export const flangeSectionArea = (t: number, radius: number, angleDeg: number, length: number) => ((angleDeg * Math.PI) / 180) * (((radius + t) ** 2 - radius ** 2) / 2) + t * length;
