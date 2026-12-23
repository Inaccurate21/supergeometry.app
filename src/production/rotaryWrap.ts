// A sketch wrapped round a laser rotary's cylinder: its curves where Wrap would lay them, as the rotary sees them.
// Pure (no kernel): the face's axis comes with the rotary query. Our own.
import type { Vec2, Vec3 } from "../doc/types";
import type { RotaryFace } from "../kernel/unroll";

/**
 * A sketch's curves wrapped round a cylinder as Wrap lays them (wrap.ts wrapOnto: the arc length round the face is
 * the sketch's length across, from the plane's nearest point to the axis; along the axis as it is), as the rotary
 * sees them: [x along the side, the angle round]. The plane must lie along the axis. Null: it doesn't, or no cylinder.
 */
export function wrappedRuns(face: RotaryFace, plane: { origin: Vec3; xDir: Vec3; normal: Vec3 }, runs: Vec2[][]): Vec2[][] | null {
  const ax = face.axis;
  if (!ax) return null;
  const nl = Math.hypot(...plane.normal);
  const n: Vec3 = [plane.normal[0] / nl, plane.normal[1] / nl, plane.normal[2] / nl];
  const dotv = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const crossv = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const subv = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  if (Math.abs(dotv(n, ax.z)) > 1e-6) return null;
  const Y = crossv(ax.z, ax.x);
  const side = dotv(subv(plane.origin, ax.loc), n);
  const R0: Vec3 = Math.abs(side) > 1e-9 && side < 0 ? [-n[0], -n[1], -n[2]] : n;
  const T = crossv(ax.z, R0);
  const theta0 = (Math.atan2(dotv(R0, Y), dotv(R0, ax.x)) + 2 * Math.PI) % (2 * Math.PI);
  const across = dotv(n, R0) < 0 ? -1 : 1;
  const xl = Math.hypot(...plane.xDir);
  const X: Vec3 = [plane.xDir[0] / xl, plane.xDir[1] / xl, plane.xDir[2] / xl];
  const V = crossv(n, X);
  const at = ([u, v]: Vec2): Vec3 => [plane.origin[0] + X[0] * u + V[0] * v, plane.origin[1] + X[1] * u + V[1] * v, plane.origin[2] + X[2] * u + V[2] * v];
  const C = 2 * Math.PI * ax.r;
  const mapped = runs.map((l) => l.map((q) => {
    const p = subv(at(q), ax.loc);
    return [dotv(p, ax.z), ax.r * theta0 + across * dotv(p, T)] as Vec2;
  }));
  // (As Wrap does: a sketch starting before U = 0 carried once round, so it reads in one piece.)
  const least = Math.min(...mapped.flat().map((p) => p[1]));
  const shift = least < 0 ? C : 0;
  // Wrap goes round with Y = Z × X; the face's U with the surface's own Y (the other way, a left-handed one): the
  // angle read as U from where the point is round the axis, kept in one piece along each run.
  const turn = Math.sign(dotv(crossv(ax.z, ax.x), ax.y)) || 1;
  let first: number | null = null;
  return mapped.map((l) => {
    let prev: number | null = null;
    return l.map(([z, arc]) => {
      let u = (turn * (arc + shift)) / ax.r;
      if (first === null) {
        // The first point into the face's range of U, the rest following it.
        while (u < ax.u0 - 1e-9) u += 2 * Math.PI;
        while (u >= ax.u0 + 2 * Math.PI - 1e-9) u -= 2 * Math.PI;
        first = u - (turn * (arc + shift)) / ax.r;
      } else u += first;
      if (prev !== null) while (Math.abs(u - prev) > Math.PI) u += u < prev ? 2 * Math.PI : -2 * Math.PI;
      prev = u;
      return [z - ax.lo, u - ax.u0] as Vec2;
    });
  });
}

