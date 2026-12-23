// Frames: a profile (tube, angle, channel, I-beam, flat bar, round tube) run along each straight line of a sketch -
// a welded frame, a rack, a table's legs and rails. Where two lines meet end to end the two members are cut to fit:
// mitred (each cut on the line halfway between them), butted (the first runs on past the corner, the second stops at
// its side) or left as they are. The cut list: each member's profile, its length end to end, and its end cuts.

import { basicFaceExtrusion, makeCylinder, makePolygon, Vector, type Shape3D } from "replicad";
import type { FrameFeature, PlaneDef, SketchEntity, Vec2, Vec3 } from "../doc/types";
import { add, cross, dot, len, norm, scale, sub, toWorld } from "../geom";

export type FrameProfile = FrameFeature["profile"];

/** The straight pieces the frame runs along (sketch lines, polylines, rectangles), in the sketch's own space. */
export function frameSegments(entities: SketchEntity[], ids: string[]): [Vec2, Vec2][] {
  const out: [Vec2, Vec2][] = [];
  for (const id of ids) {
    const e = entities.find((x) => x.id === id);
    if (!e) continue;
    if (e.kind === "line") out.push([e.a, e.b]);
    else if (e.kind === "polyline") {
      for (let i = 0; i + 1 < e.points.length; i++) out.push([e.points[i], e.points[i + 1]]);
      if (e.closed && e.points.length > 2) out.push([e.points[e.points.length - 1], e.points[0]]);
    } else if (e.kind === "rect") {
      const c = Math.cos(e.rotation);
      const s = Math.sin(e.rotation);
      const at = (x: number, y: number): Vec2 => [e.center[0] + x * c - y * s, e.center[1] + x * s + y * c];
      const p = [at(-e.w / 2, -e.h / 2), at(e.w / 2, -e.h / 2), at(e.w / 2, e.h / 2), at(-e.w / 2, e.h / 2)];
      for (let i = 0; i < 4; i++) out.push([p[i], p[(i + 1) % 4]]);
    }
  }
  return out.filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-9);
}

/** A cut across a member's end: the side of the plane through `point` that `normal` points away from is kept. */
export interface EndCut {
  point: Vec3;
  normal: Vec3;
  /** Degrees off square (0: a square cut, 45: a mitre of a right-angled corner). */
  angle: number;
}

export interface Member {
  a: Vec3;
  b: Vec3;
  dir: Vec3;
  /** Across the member in the sketch's plane, and up out of it (the profile's width and height go these ways). */
  side: Vec3;
  up: Vec3;
  /** How far past each end the bar is made before it is cut (to reach round a corner). */
  extend: [number, number];
  cuts: [EndCut | null, EndCut | null];
}

/** How far the profile reaches from its middle across (in the sketch's plane) and up. */
export function profileHalf(p: FrameProfile): [number, number] {
  return p.shape === "round" ? [p.w / 2, p.w / 2] : [p.w / 2, p.h / 2];
}

/** Each member, with how its ends are cut where it meets another end to end. */
export function frameLayout(f: Pick<FrameFeature, "profile" | "corner">, plane: PlaneDef, segs: [Vec2, Vec2][]): Member[] {
  const up = norm(plane.normal);
  const members: Member[] = segs.map(([p, q]) => {
    const a = toWorld(plane, p);
    const b = toWorld(plane, q);
    const dir = norm(sub(b, a));
    return { a, b, dir, side: norm(cross(dir, up)), up, extend: [0, 0], cuts: [null, null] };
  });
  const size = Math.max(...members.map((m) => len(sub(m.b, m.a))));
  const tol = Math.max(1e-6, size * 1e-7);
  const [hw] = profileHalf(f.profile);
  const reach = Math.hypot(...profileHalf(f.profile)) * 4;
  // Ends that meet: exactly two at a point.
  const ends: { m: number; end: 0 | 1; at: Vec3 }[] = members.flatMap((m, i) => [
    { m: i, end: 0 as const, at: m.a },
    { m: i, end: 1 as const, at: m.b },
  ]);
  const done = new Set<number>();
  for (let i = 0; i < ends.length; i++) {
    if (done.has(i)) continue;
    const here = ends.map((e, j) => ({ e, j })).filter(({ e }) => len(sub(e.at, ends[i].at)) <= tol);
    for (const { j } of here) done.add(j);
    if (here.length !== 2 || f.corner === "none") continue;
    // A: the one arriving (the first), B: the one leaving - each seen going away from the corner as `out`.
    const [A, B] = here.map(({ e }) => e);
    const P = A.at;
    const outA = A.end === 0 ? members[A.m].dir : scale(members[A.m].dir, -1);
    const outB = B.end === 0 ? members[B.m].dir : scale(members[B.m].dir, -1);
    const cos = dot(outA, outB);
    // In line (no corner) or folded right back: nothing to fit.
    if (cos < -1 + 1e-9 || cos > 1 - 1e-9) continue;
    const between = Math.acos(Math.max(-1, Math.min(1, cos)));
    if (f.corner === "mitre") {
      // The plane halfway between them: each member keeps its own side.
      const m = norm(sub(outA, outB));
      const off = 90 - (between * 180) / Math.PI / 2;
      members[A.m].cuts[A.end] = { point: P, normal: scale(m, -1), angle: off };
      members[A.m].extend[A.end] = reach;
      members[B.m].cuts[B.end] = { point: P, normal: m, angle: off };
      members[B.m].extend[B.end] = reach;
    } else {
      // Butt: A runs on to B's far side, B stops at A's near side (square cuts).
      const s = Math.sin(between) || 1;
      const runOn = hw / s + hw * Math.abs(cos) / s;
      const stop = hw / s - hw * Math.abs(cos) / s;
      members[A.m].extend[A.end] = runOn;
      members[B.m].extend[B.end] = 0;
      // (B made from where it starts: its end moved in.)
      if (B.end === 0) members[B.m].a = add(P, scale(outB, stop));
      else members[B.m].b = add(P, scale(outB, stop));
      // (Both ends square as made: nothing to cut.)
      members[A.m].cuts[A.end] = null;
      members[B.m].cuts[B.end] = null;
    }
  }
  return members;
}

/** The profile's outline (and inner outline, for a tube) in its own x (across) and y (up), mm about its middle. */
export function profileOutline(p: FrameProfile): { outer: Vec2[] | { r: number }; inner?: Vec2[] | { r: number } } {
  const { w, h, t } = p;
  const box = (x: number, y: number): Vec2[] => [
    [-x, -y],
    [x, -y],
    [x, y],
    [-x, y],
  ];
  const hw = w / 2;
  const hh = h / 2;
  switch (p.shape) {
    case "flat":
      return { outer: box(hw, hh) };
    case "rect":
    case "square": {
      const H = p.shape === "square" ? hw : hh;
      return t > 0 && 2 * t < Math.min(w, 2 * H) ? { outer: box(hw, H), inner: box(hw - t, H - t) } : { outer: box(hw, H) };
    }
    case "round":
      return t > 0 && t < hw ? { outer: { r: hw }, inner: { r: hw - t } } : { outer: { r: hw } };
    case "angle":
      return {
        outer: [
          [-hw, -hh],
          [hw, -hh],
          [hw, -hh + t],
          [-hw + t, -hh + t],
          [-hw + t, hh],
          [-hw, hh],
        ],
      };
    case "channel":
      return {
        outer: [
          [-hw, -hh],
          [hw, -hh],
          [hw, -hh + t],
          [-hw + t, -hh + t],
          [-hw + t, hh - t],
          [hw, hh - t],
          [hw, hh],
          [-hw, hh],
        ],
      };
    case "ibeam":
      return {
        outer: [
          [-hw, -hh],
          [hw, -hh],
          [hw, -hh + t],
          [t / 2, -hh + t],
          [t / 2, hh - t],
          [hw, hh - t],
          [hw, hh],
          [-hw, hh],
          [-hw, hh - t],
          [-t / 2, hh - t],
          [-t / 2, -hh + t],
          [-hw, -hh + t],
        ],
      };
  }
}

/** What is wrong with the profile's sizes (null: nothing). */
export function profileFault(p: FrameProfile): string | null {
  if (!(p.w > 0)) return "The profile's width must be more than 0";
  if (p.shape !== "round" && p.shape !== "square" && !(p.h > 0)) return "The profile's height must be more than 0";
  if (p.shape === "angle" && !(p.t > 0 && p.t < p.w && p.t < p.h)) return "The angle's wall must be more than 0 and thinner than its sides";
  if ((p.shape === "channel" || p.shape === "ibeam") && !(p.t > 0 && 2 * p.t < p.h && p.t < p.w)) return "The profile's wall must be more than 0 and fit its size";
  return null;
}

/** A name for the profile, as in a cut list ("Tube 40×40×2", "Angle 30×30×3"…). */
export function profileName(p: FrameProfile): string {
  const r = (v: number) => (Math.round(v * 100) / 100).toString();
  switch (p.shape) {
    case "square":
      return p.t > 0 ? `Tube ${r(p.w)}×${r(p.w)}×${r(p.t)}` : `Square bar ${r(p.w)}`;
    case "rect":
      return p.t > 0 ? `Tube ${r(p.w)}×${r(p.h)}×${r(p.t)}` : `Bar ${r(p.w)}×${r(p.h)}`;
    case "round":
      return p.t > 0 ? `Round tube Ø${r(p.w)}×${r(p.t)}` : `Round bar Ø${r(p.w)}`;
    case "flat":
      return `Flat bar ${r(p.w)}×${r(p.h)}`;
    case "angle":
      return `Angle ${r(p.w)}×${r(p.h)}×${r(p.t)}`;
    case "channel":
      return `Channel ${r(p.h)}×${r(p.w)}×${r(p.t)}`;
    case "ibeam":
      return `I-beam ${r(p.h)}×${r(p.w)}×${r(p.t)}`;
  }
}

export interface CutRow {
  profile: string;
  /** End to end (the longest the bar is, mm). */
  length: number;
  /** Each end's cut, degrees off square. */
  ends: [number, number];
  qty: number;
  /** The bodies it is. */
  bodies: string[];
}

/** Members alike (same profile, length to a tenth, same end cuts) counted together. */
export function cutList(items: { profile: string; length: number; ends: [number, number]; body: string }[]): CutRow[] {
  const rows: CutRow[] = [];
  for (const it of items) {
    const ends = [...it.ends].sort((x, y) => x - y) as [number, number];
    const row = rows.find((r) => r.profile === it.profile && Math.abs(r.length - it.length) < 0.05 && Math.abs(r.ends[0] - ends[0]) < 0.05 && Math.abs(r.ends[1] - ends[1]) < 0.05);
    if (row) row.qty++, row.bodies.push(it.body);
    else rows.push({ profile: it.profile, length: Math.round(it.length * 10) / 10, ends, qty: 1, bodies: [it.body] });
  }
  return rows.sort((a, b) => a.profile.localeCompare(b.profile) || b.length - a.length);
}

/** A member as a solid: its profile run end to end (past corners), then its ends cut. */
export function memberSolid(m: Member, p: FrameProfile, cut: (a: Shape3D, b: Shape3D) => Shape3D): Shape3D {
  const start = sub(m.a, scale(m.dir, m.extend[0]));
  const L = len(sub(m.b, m.a)) + m.extend[0] + m.extend[1];
  const at = (q: Vec2): Vec3 => add(start, add(scale(m.side, q[0]), scale(m.up, q[1])));
  const solid = (o: Vec2[] | { r: number }): Shape3D =>
    Array.isArray(o) ? (basicFaceExtrusion(makePolygon(o.map(at)), new Vector(scale(m.dir, L))) as Shape3D) : (makeCylinder(o.r, L, start, m.dir) as Shape3D);
  const { outer, inner } = profileOutline(p);
  let s = solid(outer);
  if (inner) s = cut(s, solid(inner));
  const big = 2 * (L + 10 * Math.max(p.w, p.h));
  for (const c of m.cuts) {
    if (!c) continue;
    s = cut(s, halfSpace(c.point, c.normal, big));
  }
  return s;
}

/** Everything on the normal's side of the plane through `point` (a slab `big` deep and twice as wide). */
export function halfSpace(point: Vec3, normal: Vec3, big: number): Shape3D {
  const n = norm(normal);
  const u = norm(Math.abs(n[0]) < 0.9 ? cross(n, [1, 0, 0]) : cross(n, [0, 1, 0]));
  const v = cross(n, u);
  const q = (x: number, y: number): Vec3 => add(point, add(scale(u, x), scale(v, y)));
  return basicFaceExtrusion(makePolygon([q(-big, -big), q(big, -big), q(big, big), q(-big, big)]), new Vector(scale(n, big))) as Shape3D;
}

/** Each line's ends that meet no other line (open ends: a cap or a mounting plate goes there) - not at another's end, nor on it. */
export function freeEnds(segs: [Vec2, Vec2][]): [boolean, boolean][] {
  const size = Math.max(1, ...segs.map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1])));
  const tol = size * 1e-6 + 1e-6;
  const on = (p: Vec2, self: number) =>
    segs.some(([a, b], i) => {
      if (i === self) return false;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
      return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]) <= tol;
    });
  return segs.map(([a, b], i) => [!on(a, i), !on(b, i)]);
}

/**
 * A member's open end closed: a cap (the profile's outline, `thick` thick, on the end) or a mounting plate (a square
 * `margin` bigger than the profile all round, with four holes `hole` across in its corners), laid on the end.
 */
export function endPiece(m: Member, end: 0 | 1, p: FrameProfile, kind: "cap" | "plate", thick: number, margin: number, hole: number): { outline: Vec2[] | { r: number }; holes: { at: Vec2; r: number }[]; start: Vec3; dir: Vec3; side: Vec3; up: Vec3; thick: number } {
  const dir = end === 1 ? m.dir : scale(m.dir, -1);
  const start = end === 1 ? m.b : m.a;
  if (kind === "cap") return { outline: profileOutline(p).outer, holes: [], start, dir, side: m.side, up: m.up, thick };
  const [hw, hh] = profileHalf(p);
  const X = hw + margin;
  const Y = hh + margin;
  const r = hole / 2;
  const ix = X - Math.max(margin / 2, r + 1);
  const iy = Y - Math.max(margin / 2, r + 1);
  return {
    outline: [
      [-X, -Y],
      [X, -Y],
      [X, Y],
      [-X, Y],
    ],
    holes: hole > 0 ? [[-ix, -iy], [ix, -iy], [ix, iy], [-ix, iy]].map((at) => ({ at: at as Vec2, r })) : [],
    start,
    dir,
    side: m.side,
    up: m.up,
    thick,
  };
}

/**
 * The cope of a round tube (outside radius `r`) where it meets another (outside radius `R`) at `angle` degrees
 * between their axes: how much longer the tube is (from the point nearest the other's axis) all round it - the
 * template wrapped on the tube, `n` points over its whole round (2πr long).
 */
export function copeTemplate(r: number, R: number, angle: number, n = 180): Vec2[] {
  if (!(r > 0 && R >= r)) throw new Error("The tube must be no bigger than the one it meets");
  const a = (angle * Math.PI) / 180;
  if (!(a > 0.05 && a <= Math.PI / 2 + 1e-9)) throw new Error("The angle goes from 3° to 90°");
  const out: Vec2[] = [];
  for (let i = 0; i <= n; i++) {
    const th = (2 * Math.PI * i) / n;
    const z = Math.sqrt(R * R - r * r * Math.sin(th) ** 2) / Math.sin(a) + (r * Math.cos(th)) / Math.tan(a);
    out.push([r * th, z]);
  }
  const lo = Math.min(...out.map((p) => p[1]));
  return out.map(([x, y]) => [x, y - lo]);
}

/** The cope template as a DXF: the cut curve and the tube's length marks (a line along its bottom), to print and wrap. */
export function copeDXF(pts: Vec2[], r: number, R: number, angle: number): string {
  const n = (v: number) => (Math.round(v * 1e4) / 1e4).toString();
  const out: string[] = ["0", "SECTION", "2", "ENTITIES"];
  out.push("0", "LWPOLYLINE", "8", "CUT", "90", String(pts.length), "70", "0");
  for (const p of pts) out.push("10", n(p[0]), "20", n(p[1]));
  const W = 2 * Math.PI * r;
  const base = -10;
  out.push("0", "LINE", "8", "EDGE", "10", "0", "20", n(base), "30", "0", "11", n(W), "21", n(base), "31", "0");
  for (const x of [0, W / 4, W / 2, (3 * W) / 4, W]) out.push("0", "LINE", "8", "MARKS", "10", n(x), "20", n(base), "30", "0", "11", n(x), "21", n(Math.max(...pts.map((p) => p[1]))), "31", "0");
  out.push("0", "TEXT", "8", "NOTES", "10", "0", "20", n(base - 6), "30", "0", "40", "3.5", "1", `TUBE OD ${n(2 * r)} TO OD ${n(2 * R)} AT ${n(angle)} DEG - WRAP ${n(W)} MM ROUND`);
  out.push("0", "ENDSEC", "0", "EOF");
  return out.join("\n");
}
