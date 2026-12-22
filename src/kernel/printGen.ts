// Parts made to print, from a few numbers (doc GeneratorFeature, etap 3):
// - bins and baseplates on a 42 mm grid (the open storage system many printers use): a bin's feet sit in the plate's
//   pockets, bins stack on each other's lip;
// - a fit test: one peg and a bar of holes, each a little looser, to find the clearance this printer needs.
// Sizes of the grid (42 mm cells, 7 mm height units, the foot, pocket and lip profiles) follow the open system's
// published drawings.

import { assembleWire, basicFaceExtrusion, loft, makeFace, makeLine, makeThreePointArc, Vector, type Shape3D, type Wire } from "replicad";
import type { Vec3 } from "../doc/types";

export const GRID = 42;
export const UNIT = 7;
/** A bin's outline is this much smaller than its cells (a gap between bins side by side). */
export const BIN_GAP = 0.5;
/** A bin's corner radius on the outside; a plate's pocket's. */
export const BIN_R = 3.75;
export const PLATE_R = 4;
/** The foot (bin) from the bottom up: [inset from the outline, height]. 45°, straight, 45°. */
export const FOOT: [number, number][] = [
  [2.95, 0],
  [2.15, 0.8],
  [2.15, 2.6],
  [0, 4.75],
];
export const FOOT_H = 4.75;
/** The plate's pocket from its top down: [inset from the 42 mm cell, depth]. */
export const POCKET: [number, number][] = [
  [0, 0],
  [0.7, 0.7],
  [0.7, 2.5],
  [2.85, 4.65],
];
export const POCKET_H = 4.65;
/** The stacking lip above a bin's top: its height, and the inside from its top edge down: [inset, depth below the lip's top]. */
export const LIP_H = 4.4;
export const LIP: [number, number][] = [
  [0.5, 0],
  [2.4, 1.9],
  [2.4, 3.7],
  [3.1, 4.4],
];
/** Magnets under a foot (and in a plate's floor): Ø, depth, how far from the cell's middle each way. */
export const MAGNET = { d: 6.5, depth: 2.4, at: 13 };

/** The area of a rounded rectangle. */
export function roundedArea(w: number, h: number, r: number): number {
  return w * h - (4 - Math.PI) * r * r;
}

/** The volume of a ruled loft between rounded rectangles along a profile (area is quadratic between two levels: Simpson is exact). */
export function profileVolume(w: number, h: number, profile: [number, number][], rOf: (inset: number) => number): number {
  let v = 0;
  for (let i = 1; i < profile.length; i++) {
    const [a, za] = profile[i - 1];
    const [b, zb] = profile[i];
    const A = (s: number) => roundedArea(w - 2 * s, h - 2 * s, rOf(s));
    v += (Math.abs(zb - za) / 6) * (A(a) + 4 * A((a + b) / 2) + A(b));
  }
  return v;
}

export type Place = (u: number, v: number, w: number) => Vec3;

/** A rounded rectangle at height z, its middle at (cu, cv). Corners as true arcs. */
export function roundedWire(P: Place, cu: number, cv: number, w: number, h: number, r: number, z: number): Wire {
  const x = w / 2;
  const y = h / 2;
  const rr = Math.max(1e-3, Math.min(r, x - 1e-3, y - 1e-3));
  const q = (u: number, v: number) => P(cu + u, cv + v, z);
  const s = Math.SQRT1_2 * rr;
  const edges = [
    makeLine(q(-x + rr, -y), q(x - rr, -y)),
    makeThreePointArc(q(x - rr, -y), q(x - rr + s, -y + rr - s), q(x, -y + rr)),
    makeLine(q(x, -y + rr), q(x, y - rr)),
    makeThreePointArc(q(x, y - rr), q(x - rr + s, y - rr + s), q(x - rr, y)),
    makeLine(q(x - rr, y), q(-x + rr, y)),
    makeThreePointArc(q(-x + rr, y), q(-x + rr - s, y - rr + s), q(-x, y - rr)),
    makeLine(q(-x, y - rr), q(-x, -y + rr)),
    makeThreePointArc(q(-x, -y + rr), q(-x + rr - s, -y + rr - s), q(-x + rr, -y)),
  ];
  return assembleWire(edges);
}

/** A ruled loft through rounded rectangles along a profile of [inset, z] (z absolute). */
export function roundedLoft(P: Place, cu: number, cv: number, w: number, h: number, profile: [number, number][], rOf: (inset: number) => number): Shape3D {
  const wires = profile.map(([s, z]) => roundedWire(P, cu, cv, w - 2 * s, h - 2 * s, rOf(s), z));
  return loft(wires, { ruled: true }) as Shape3D;
}

/** A rounded rectangle pushed up from z0 to z1. */
export function roundedPrism(P: Place, n: Vec3, cu: number, cv: number, w: number, h: number, r: number, z0: number, z1: number): Shape3D {
  return basicFaceExtrusion(makeFace(roundedWire(P, cu, cv, w, h, r, z0)), new Vector([n[0] * (z1 - z0), n[1] * (z1 - z0), n[2] * (z1 - z0)])) as Shape3D;
}

export interface BinSpec {
  nx: number;
  ny: number;
  units: number;
  wall: number;
  floor: number;
  lip: boolean;
  magnets: boolean;
  divX: number;
  divY: number;
}

/** What is wrong with a bin's numbers (null: nothing). */
export function binFault(s: BinSpec): string | null {
  if (!(s.nx >= 1 && s.ny >= 1) || s.nx > 10 || s.ny > 10) return "A bin is from 1 to 10 cells each way";
  if (!(s.units >= 1) || s.units > 30) return "A bin is from 1 to 30 units tall";
  if (!(s.wall >= 0.4) || s.wall > 3) return "The wall is from 0.4 to 3 mm";
  if (!(s.floor >= 0.4)) return "The floor must be at least 0.4 mm";
  const top = s.units * UNIT;
  const lowest = FOOT_H + s.floor;
  const lipFoot = s.lip ? top - (LIP[LIP.length - 1][0] - s.wall) : top;
  if (lowest >= lipFoot - 0.5) return "The bin is too low for its floor (and lip): make it taller";
  if (s.divX < 1 || s.divY < 1 || s.divX > 20 || s.divY > 20) return "From 1 to 20 compartments each way";
  if (s.lip && s.wall >= LIP[LIP.length - 1][0]) return "The wall is too thick for the stacking lip";
  return null;
}

/** The bin's outside: its width and depth, and where its floor and top are. */
export function binSizes(s: BinSpec): { w: number; h: number; floorTop: number; top: number; height: number } {
  const top = s.units * UNIT;
  return { w: GRID * s.nx - BIN_GAP, h: GRID * s.ny - BIN_GAP, floorTop: FOOT_H + s.floor, top, height: top + (s.lip ? LIP_H : 0) };
}

export interface PlateSpec {
  nx: number;
  ny: number;
  floor: number;
  magnets: boolean;
}

export function plateFault(s: PlateSpec): string | null {
  if (!(s.nx >= 1 && s.ny >= 1) || s.nx > 20 || s.ny > 20) return "A baseplate is from 1 to 20 cells each way";
  if (!(s.floor >= 0)) return "The floor can't be less than 0";
  if (s.magnets && s.floor < MAGNET.depth + 0.4) return `For magnets the floor must be at least ${MAGNET.depth + 0.4} mm`;
  return null;
}

export interface FitSpec {
  d: number;
  count: number;
  from: number;
  step: number;
  thick: number;
  peg: number;
  square: boolean;
}

export function fitFault(s: FitSpec): string | null {
  if (!(s.d > 0.5)) return "The peg must be more than 0.5 mm across";
  if (!(s.count >= 2) || s.count > 15) return "From 2 to 15 holes";
  if (!(s.from >= 0)) return "The first clearance can't be less than 0";
  if (!(s.step > 0)) return "The step must be more than 0";
  if (!(s.thick > 0.4)) return "The bar must be more than 0.4 mm thick";
  if (!(s.peg > 0.4)) return "The peg must be more than 0.4 mm tall";
  return null;
}

/** Each hole's clearance (to each side) and its size across, loosest last. */
export function fitHoles(s: FitSpec): { c: number; across: number }[] {
  return Array.from({ length: s.count }, (_, i) => {
    const c = +(s.from + i * s.step).toFixed(4);
    return { c, across: +(s.d + 2 * c).toFixed(4) };
  });
}

/** The bar's layout: hole spacing, its length and width. */
export function fitBar(s: FitSpec): { pitch: number; length: number; width: number } {
  const big = fitHoles(s).at(-1)!.across;
  const pitch = big + Math.max(2, 0.3 * s.d);
  return { pitch, length: pitch * s.count + 2, width: big + Math.max(4, 0.6 * s.d) };
}

export interface BearingSpec {
  d: number;
  D: number;
  B: number;
  c: number;
  balls: number;
}

/** A printed ball bearing's layout: ball size and count, the pitch circle, the gap between the rings (half). */
export function bearingPlan(s: BearingSpec): { db: number; n: number; rp: number; g: number; groove: number } {
  const space = (s.D - s.d) / 2;
  const rp = (s.d + s.D) / 4;
  const db = +Math.min(0.5 * space, 0.8 * s.B).toFixed(3);
  const most = Math.floor((2 * Math.PI * rp) / (db + Math.max(1, 0.25 * db)));
  const n = s.balls > 0 ? Math.min(Math.round(s.balls), most) : most;
  return { db, n, rp, g: 0.3 * db, groove: db / 2 + s.c };
}

export function bearingFault(s: BearingSpec): string | null {
  if (!(s.d > 0) || !(s.D > s.d)) return "The outside must be bigger than the bore";
  if (!(s.B > 1)) return "The width must be more than 1 mm";
  if (!(s.c > 0)) return "The clearance must be more than 0";
  const p = bearingPlan(s);
  if (p.db < 2) return "Too little room for balls: make the outside bigger or the bore smaller";
  if (p.groove >= s.B / 2 - 0.4) return "The bearing is too narrow for its balls";
  if (p.rp - p.groove - s.d / 2 < 0.8 || s.D / 2 - (p.rp + p.groove) < 0.8) return "The rings would be too thin: make the outside bigger";
  if (p.n < 3) return "Fewer than 3 balls fit";
  if (s.balls > p.n) return `At most ${p.n} balls fit`;
  return null;
}

/** ISO 14 straight-sided splines, light series: teeth × minor Ø × major Ø, and the teeth's width. */
export const SPLINES: { id: string; n: number; d: number; D: number; b: number }[] = [
  { id: "6×23×26", n: 6, d: 23, D: 26, b: 6 },
  { id: "6×26×30", n: 6, d: 26, D: 30, b: 6 },
  { id: "6×28×32", n: 6, d: 28, D: 32, b: 7 },
  { id: "8×32×36", n: 8, d: 32, D: 36, b: 6 },
  { id: "8×36×40", n: 8, d: 36, D: 40, b: 7 },
  { id: "8×42×46", n: 8, d: 42, D: 46, b: 8 },
  { id: "8×46×50", n: 8, d: 46, D: 50, b: 9 },
  { id: "8×52×58", n: 8, d: 52, D: 58, b: 10 },
  { id: "8×56×62", n: 8, d: 56, D: 62, b: 10 },
  { id: "8×62×68", n: 8, d: 62, D: 68, b: 12 },
];

export interface SplineSpec {
  n: number;
  d: number;
  D: number;
  b: number;
  c: number;
  length: number;
  hubD: number;
  hubL: number;
}

export function splineFault(s: SplineSpec): string | null {
  if (!(s.n >= 3) || s.n > 40) return "From 3 to 40 teeth";
  if (!(s.d > 0) || !(s.D > s.d)) return "The major Ø must be bigger than the minor";
  if (!(s.b > 0) || s.b >= s.d * Math.sin(Math.PI / s.n)) return "The teeth are too wide for their number: they run into each other";
  if (!(s.c >= 0)) return "The clearance can't be less than 0";
  if (!(s.length > 0)) return "The shaft's length must be more than 0";
  if (s.hubL > 0 && !(s.hubD > s.D + 2 * s.c + 1.6)) return "The hub must be bigger than the spline (by more than 1.6 mm)";
  return null;
}

/** The area of a circle of radius R inside a strip |y| < h, x > 0. */
export function stripArea(R: number, h: number): number {
  if (h >= R) return (Math.PI * R * R) / 2;
  return h * Math.sqrt(R * R - h * h) + R * R * Math.asin(h / R);
}

/** A spline's cross-section: the minor circle and its teeth out to the major one (grown by c for a hub's hole). */
export function splineArea(s: SplineSpec, c = 0): number {
  const r = s.d / 2 + c;
  const R = s.D / 2 + c;
  const h = s.b / 2 + c;
  return Math.PI * r * r + s.n * (stripArea(R, h) - stripArea(r, h));
}

type P2 = [number, number];

/** The shoelace area of a closed polygon (positive: anticlockwise). */
export function polyArea(pts: P2[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
}

/** Whether a closed polygon crosses itself (segments that are not neighbours meeting). */
export function selfCrossing(pts: P2[]): boolean {
  const n = pts.length;
  const cross = (a: P2, b: P2, c: P2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = pts[j];
      const d = pts[(j + 1) % n];
      if (Math.max(a[0], b[0]) < Math.min(c[0], d[0]) || Math.max(c[0], d[0]) < Math.min(a[0], b[0]) || Math.max(a[1], b[1]) < Math.min(c[1], d[1]) || Math.max(c[1], d[1]) < Math.min(a[1], b[1])) continue;
      const d1 = cross(a, b, c);
      const d2 = cross(a, b, d);
      const d3 = cross(c, d, a);
      const d4 = cross(c, d, b);
      if (d1 * d2 < 0 && d3 * d4 < 0) return true;
    }
  }
  return false;
}

export interface CycloSpec {
  /** Ring pins, their circle's radius, a pin's radius, the eccentricity. The disc has pins - 1 lobes. */
  N: number;
  R: number;
  rp: number;
  e: number;
}

/** The cycloidal disc's outline (centred on its own middle), `per` points a lobe. */
export function cycloidOutline(s: CycloSpec, per = 36): P2[] {
  const { N, R, rp, e } = s;
  const count = (N - 1) * per;
  return Array.from({ length: count }, (_, i) => {
    const t = (2 * Math.PI * i) / count;
    const psi = Math.atan2(Math.sin((1 - N) * t), R / (e * N) - Math.cos((1 - N) * t));
    const x = R * Math.cos(t) - rp * Math.cos(t + psi) - e * Math.cos(N * t);
    const y = -R * Math.sin(t) + rp * Math.sin(t + psi) + e * Math.sin(N * t);
    return [x, -y] as P2;
  });
}

export function cycloFault(s: CycloSpec & { thick: number; bore: number; holes: number; outPin: number; outR: number; wall: number }): string | null {
  if (!(s.N >= 4) || s.N > 60) return "From 4 to 60 ring pins";
  if (!(s.rp > 0) || !(s.R > 0) || !(s.e > 0)) return "The sizes must be more than 0";
  if (s.e * s.N >= s.R) return "The eccentricity is too big for the pin circle";
  if (2 * s.rp >= 2 * s.R * Math.sin(Math.PI / s.N)) return "The ring pins are too thick: they run into each other";
  if (!(s.thick > 0) || !(s.wall > 0)) return "The thickness and the wall must be more than 0";
  const out = cycloidOutline(s, 24);
  if (selfCrossing(out)) return "The pins are too thick for this eccentricity: the disc's outline crosses itself - make them thinner or the eccentricity smaller";
  const inner = Math.min(...out.map(([x, y]) => Math.hypot(x, y)));
  if (s.bore > 0 && s.bore / 2 > inner - 1) return "The bore is too big for the disc";
  if (s.holes > 0) {
    const hr = s.outPin / 2 + s.e;
    if (s.outR - hr < s.bore / 2 + 0.8 || s.outR + hr > inner - 0.8) return "The output holes don't fit between the bore and the lobes";
    if (s.holes > 1 && 2 * hr >= 2 * s.outR * Math.sin(Math.PI / s.holes) - 0.8) return "Too many output holes for their size";
  }
  return null;
}

export interface LanternSpec {
  /** Pins of the lantern pinion, teeth of the gear, the circular pitch, a pin's diameter, clearance. */
  n: number;
  z: number;
  p: number;
  dp: number;
  c: number;
}

export function lanternSizes(s: LanternSpec): { Rp: number; Rg: number; C: number; Ra: number } {
  const Rp = (s.n * s.p) / (2 * Math.PI);
  const Rg = (s.z * s.p) / (2 * Math.PI);
  return { Rp, Rg, C: Rp + Rg, Ra: Rg + Math.min(0.42 * s.p, 0.5 * Rp) };
}

export function lanternFault(s: LanternSpec): string | null {
  if (!(s.n >= 5) || s.n > 40) return "A lantern pinion has from 5 to 40 pins";
  if (!(s.z >= 8) || s.z > 150) return "The gear has from 8 to 150 teeth";
  if (!(s.p > 0)) return "The pitch must be more than 0";
  if (!(s.dp > 0) || s.dp >= 0.7 * s.p) return "The pins must be thinner than 0.7 of the pitch";
  if (!(s.c >= 0)) return "The clearance can't be less than 0";
  return null;
}

/**
 * The gear that meshes with a lantern pinion: its blank (out to Ra) less everywhere a pin (grown by the clearance)
 * passes as the two turn - for each direction from the gear's middle, the nearest point a pin reaches. In the gear's
 * frame, the pinion's middle at (C, 0); at rest a gap between pins faces the gear.
 */
export function lanternGearOutline(s: LanternSpec, per = 0): P2[] {
  const { Rp, C, Ra } = lanternSizes(s);
  const rho = s.dp / 2 + s.c;
  const k = per || (s.z > 40 ? 48 : 90);
  const steps = 2400;
  const span = Math.min(Math.PI / 2, 3 * ((2 * Math.PI) / s.z) + Math.asin(Math.min(1, (Rp + rho) / C)));
  const pitchAngle = (2 * Math.PI) / s.z;
  const one: number[] = [];
  for (let i = 0; i < k; i++) {
    const th = (pitchAngle * i) / k - pitchAngle / 2;
    let r = Ra;
    for (let q = 0; q <= steps; q++) {
      const beta = -span + (2 * span * q) / steps;
      const phi = beta - th;
      const psi = Math.PI + Math.PI / s.n - (s.z / s.n) * phi;
      const ux = Math.cos(beta);
      const uy = Math.sin(beta);
      for (let j = 0; j < s.n; j++) {
        const a = psi + (2 * Math.PI * j) / s.n;
        const cx = C + Rp * Math.cos(a);
        const cy = Rp * Math.sin(a);
        const along = cx * ux + cy * uy;
        if (along <= 0) continue;
        const off2 = cx * cx + cy * cy - along * along;
        if (off2 >= rho * rho) continue;
        const entry = along - Math.sqrt(rho * rho - off2);
        if (entry < r) r = Math.max(0, entry);
      }
    }
    one.push(r);
  }
  const pts: P2[] = [];
  for (let t = 0; t < s.z; t++)
    for (let i = 0; i < k; i++) {
      const th = pitchAngle * t + (pitchAngle * i) / k - pitchAngle / 2;
      pts.push([one[i] * Math.cos(th), one[i] * Math.sin(th)]);
    }
  return pts;
}
