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
