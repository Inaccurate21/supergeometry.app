// More for assemblies (Etap 9): rigid groups, a joint's limits found by running it into what is in its way, rack
// and pinion, a point's path through a motion, parts dropped until they rest. Plain numbers here (testable without
// the view); the assembly tool asks its questions of the meshes.

import type { Vec3 } from "../doc/types";
import type { Joint } from "./joints";

/** Bodies that move as one: held to the first of them by rigid joints (made up here, not kept). */
export interface RigidGroup {
  id: string;
  name: string;
  bodies: string[];
}

/** A named pose: each joint's values (as the assembly keeps them), to go back to. */
export interface NamedPose {
  name: string;
  values: Record<string, number>;
}

/** The rigid joints a group stands for: each body after the first held to the first. */
export function rigidJoints(groups: readonly RigidGroup[] | undefined, bodies: readonly string[]): Joint[] {
  const have = new Set(bodies);
  const out: Joint[] = [];
  for (const g of groups ?? []) {
    const live = g.bodies.filter((b) => have.has(b));
    for (let k = 1; k < live.length; k++) out.push({ id: `${g.id}:${k}`, name: g.name, type: "fixed", a: live[0], b: live[k], origin: [0, 0, 0], axis: [0, 0, 1] });
  }
  return out;
}

/**
 * How far a joint goes each way from `from` before something is in its way: stepped out by `step` up to `reach`
 * each way, the first blocked step then halved down to `fine`. [low, high]: the last free values; a side that is
 * free all the way gives `from ∓ reach`. `blocked(v)`: true where the parts run into each other at value v.
 */
export function findLimits(blocked: (v: number) => boolean, from: number, step: number, reach: number, fine: number): [number, number] {
  const side = (dir: 1 | -1): number => {
    let free = from;
    for (let d = step; d <= reach + 1e-9; d += step) {
      const v = from + dir * d;
      if (blocked(v)) {
        // Between the last free value and this one: halved until fine.
        let lo = free;
        let hi = v;
        while (Math.abs(hi - lo) > fine) {
          const mid = (lo + hi) / 2;
          if (blocked(mid)) hi = mid;
          else lo = mid;
        }
        return lo;
      }
      free = v;
    }
    return from + dir * reach;
  };
  return [side(-1), side(1)];
}

/** Rack and pinion: mm the rack moves for each degree the pinion turns (its pitch circle rolled along). */
export const rackRatio = (pitchDiameter: number): number => (Math.PI * pitchDiameter) / 360;

/** A point's path through a motion: where it is at each moment, how far it went, how fast it went. */
export interface Trace {
  times: number[];
  points: Vec3[];
  /** mm/s, at each moment (from the moments either side). */
  speeds: number[];
  length: number;
  topSpeed: number;
}

/** A point followed through `times` (seconds): `at(t)` where it is then. */
export function tracePath(times: number[], at: (t: number) => Vec3): Trace {
  const points = times.map(at);
  const d = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  let length = 0;
  for (let i = 1; i < points.length; i++) length += d(points[i], points[i - 1]);
  const speeds = points.map((_, i) => {
    const a = Math.max(0, i - 1);
    const b = Math.min(points.length - 1, i + 1);
    const dt = times[b] - times[a];
    return dt > 0 ? d(points[b], points[a]) / dt : 0;
  });
  return { times, points, speeds, length, topSpeed: speeds.length ? Math.max(...speeds) : 0 };
}

/** A trace as CSV: time, X, Y, Z, speed. */
export function traceCsv(t: Trace): string {
  const rows = ["time (s),x (mm),y (mm),z (mm),speed (mm/s)"];
  t.points.forEach((p, i) => rows.push([+t.times[i].toFixed(4), ...p.map((v) => +v.toFixed(4)), +t.speeds[i].toFixed(4)].join(",")));
  return rows.join("\n") + "\n";
}

/** Moments `fps` a second from 0 to `end` (both ends in). */
export function momentsOf(end: number, fps: number): number[] {
  const n = Math.max(1, Math.round(end * fps));
  return Array.from({ length: n + 1 }, (_, i) => (end * i) / n);
}

/**
 * How far a part falls (straight down) before it rests: on what is under it (`hits(d)`: true where, dropped d, it
 * runs into another part) or on the floor `floor` below its lowest point (`low`). Stepped by `step`, then halved
 * down to `fine`. 0 when it rests already.
 */
export function dropDistance(hits: (d: number) => boolean, low: number, floor: number, step: number, fine: number): number {
  const most = Math.max(0, low - floor);
  if (!(most > 0) && !hits(0)) return 0;
  let free = 0;
  for (let d = Math.min(step, most); ; d = Math.min(d + step, most)) {
    if (hits(d)) {
      let lo = free;
      let hi = d;
      while (hi - lo > fine) {
        const mid = (lo + hi) / 2;
        if (hits(mid)) hi = mid;
        else lo = mid;
      }
      return lo;
    }
    free = d;
    if (d >= most) return most;
  }
}
