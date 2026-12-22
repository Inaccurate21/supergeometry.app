// How the bodies of a model stand to one another: the ones that run into each other, how near the others come, and
// how much room there is where one goes into another - a peg in its hole, a lid's lip between a box's walls. Measured
// on the solids. What that means on a printer is said by the page (doc/fitWords.ts).

import type { Face, Shape3D } from "replicad";
import type { Vec3 } from "../doc/types";
import type { BodyFits, BodyPair, Fit } from "./protocol";
import { cylinderOf, type Cyl } from "./faceEdit";

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

/** Room beyond this (mm, both sides together) is no fit: one part only passes by the other. */
const LOOSEST = 1.2;
/** ...and running further into each other than this is no tight fit: they overlap. */
const TIGHTEST = -0.6;
/** Bodies further apart than this (mm) are not measured. */
export const NEAR = 2;

interface Walls {
  round: { cy: Cyl; face: Face }[];
  flat: { o: Vec3; n: Vec3; face: Face }[];
}

/** A body's round and flat faces, as walls a fit can be between. */
function wallsOf(s: Shape3D): Walls {
  const out: Walls = { round: [], flat: [] };
  for (const face of s.faces) {
    try {
      if (face.geomType === "CYLINDRE") {
        const cy = cylinderOf(face);
        if (cy) out.round.push({ cy, face });
      } else if (face.geomType === "PLANE") {
        const p = face.pointOnSurface(0.5, 0.5);
        const o = p.toTuple() as Vec3;
        const n = face.normalAt(o).toTuple() as Vec3;
        const l = len(n) || 1;
        out.flat.push({ o, n: [n[0] / l, n[1] / l, n[2] / l], face });
      }
    } catch {
      // (A face that can't be read is no wall to measure from.)
    }
  }
  return out;
}

export interface FitTools {
  /** How near two shapes come (0: they touch or overlap). */
  distance(a: unknown, b: unknown): number;
  /** How much two solids have in common. Null: it can't be worked out. */
  shared(a: Shape3D, b: Shape3D): number | null;
  now(): number;
}

/** The fits between two bodies: round ones, and flat ones held from both sides. */
export function fitsBetween(a: Walls, b: Walls, overlap: boolean, distance: FitTools["distance"]): Fit[] {
  const out: Fit[] = [];
  // (Faces that really look at each other: as near as the room between them says. Coaxial ones further along a shaft,
  // or on its other side, are not.)
  const facing = (x: Face, y: Face, room: number) => {
    try {
      return distance(x, y) <= Math.abs(room) + 1e-3 + Math.abs(room) * 0.02;
    } catch {
      return false;
    }
  };
  for (const x of a.round)
    for (const y of b.round) {
      if (x.cy.s === y.cy.s) continue;
      const [hole, peg] = x.cy.s < 0 ? [x, y] : [y, x];
      const clearance = 2 * (hole.cy.r - peg.cy.r);
      if (clearance > LOOSEST || clearance < TIGHTEST || (clearance < -1e-4 && !overlap)) continue;
      if (Math.abs(dot(hole.cy.a, peg.cy.a)) < 1 - 1e-6) continue;
      // How far the peg stands off the hole's middle.
      const d = sub(peg.cy.c, hole.cy.c);
      const along = dot(d, hole.cy.a);
      const off = len(sub(d, [hole.cy.a[0] * along, hole.cy.a[1] * along, hole.cy.a[2] * along]));
      if (off > Math.max(0.01, Math.abs(clearance) / 2 + 1e-3)) continue;
      if (!facing(hole.face, peg.face, Math.abs(clearance) / 2 + off)) continue;
      out.push({ kind: "round", clearance, size: 2 * peg.cy.r, at: peg.cy.c, dir: peg.cy.a });
    }
  // Flat walls that look at each other, `room` apart; then the ones with another such pair the other way round.
  const pairs: { n: Vec3; room: number; x: Walls["flat"][number]; y: Walls["flat"][number] }[] = [];
  for (const x of a.flat)
    for (const y of b.flat) {
      if (dot(x.n, y.n) > -1 + 1e-9) continue;
      const room = dot(sub(y.o, x.o), x.n);
      if (room > LOOSEST || room < TIGHTEST || (room < -1e-4 && !overlap)) continue;
      pairs.push({ n: x.n, room, x, y });
    }
  for (const [i, p] of pairs.entries())
    for (const q of pairs.slice(i + 1)) {
      if (dot(p.n, q.n) > -1 + 1e-9) continue;
      const clearance = p.room + q.room;
      if (clearance > LOOSEST || clearance < TIGHTEST) continue;
      // One of the two is inside the other: its two walls look away from each other.
      const wide = (u: Walls["flat"][number], v: Walls["flat"][number]) => dot(sub(v.o, u.o), v.n);
      const size = Math.max(wide(p.x, q.x), wide(p.y, q.y));
      if (!(size > 0.2)) continue;
      const inner = wide(p.x, q.x) > wide(p.y, q.y) ? p.x : p.y;
      if (!facing(p.x.face, p.y.face, p.room) || !facing(q.x.face, q.y.face, q.room)) continue;
      out.push({ kind: "flat", clearance, size, at: inner.o, dir: p.n });
    }
  // The same fit found on every tooth of a joint, or on both halves of a hole: once, with how many.
  const seen = new Map<string, Fit>();
  for (const f of out) {
    const key = `${f.kind}|${f.size.toFixed(3)}|${f.clearance.toFixed(3)}`;
    const was = seen.get(key);
    if (was) was.count = (was.count ?? 1) + 1;
    else seen.set(key, { ...f });
  }
  return [...seen.values()].sort((u, v) => u.clearance - v.clearance);
}

/**
 * Every two bodies near each other. `budget`: how long it may take (ms) - what is left then is counted, not measured
 * (a gearbox has hundreds of pairs, and threads take seconds each).
 */
export function pairsOf(bodies: [string, Shape3D][], tools: FitTools, budget = 12000): BodyFits {
  const t0 = tools.now();
  const boxes = bodies.map(([id, s]) => ({ id, s, box: s.boundingBox.bounds as [Vec3, Vec3] }));
  const out: BodyPair[] = [];
  const walls = new Map<string, Walls>();
  const of = (id: string, s: Shape3D) => walls.get(id) ?? (walls.set(id, wallsOf(s)), walls.get(id)!);
  let left = 0;
  for (let i = 0; i < boxes.length; i++)
    for (let k = i + 1; k < boxes.length; k++) {
      const [p, q] = [boxes[i], boxes[k]];
      const apart = Math.hypot(...[0, 1, 2].map((a) => Math.max(0, q.box[0][a] - p.box[1][a], p.box[0][a] - q.box[1][a])));
      if (apart > NEAR) continue;
      if (tools.now() - t0 > budget) {
        left++;
        continue;
      }
      // (Two boxes that only touch have nothing in common: the engine isn't asked.)
      const cross = [0, 1, 2].every((a) => Math.min(p.box[1][a], q.box[1][a]) - Math.max(p.box[0][a], q.box[0][a]) > 1e-6);
      const shared = cross ? tools.shared(p.s, q.s) : 0;
      let gap: number | null = null;
      if (shared !== null && shared > 1e-6) gap = 0;
      else
        try {
          gap = tools.distance(p.s, q.s);
        } catch {
          gap = null;
        }
      if (gap !== null && gap > NEAR) continue;
      out.push({ a: p.id, b: q.id, shared, gap, fits: fitsBetween(of(p.id, p.s), of(q.id, q.s), !!shared && shared > 1e-6, tools.distance) });
    }
  return { pairs: out, left, boxes: boxes.map(({ id, box }) => ({ id, box })) };
}
