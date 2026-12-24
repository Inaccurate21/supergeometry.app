// A cone unrolled flat (our own, no kernel): a cone's face unrolls to a slice of a disc with no stretching, so a flat
// sketch laid on it keeps its lengths and angles, as a label wraps round a cone. Used by Wrap (wrap.ts) and by the
// laser's rotary (production/rotaryWrap.ts), so both lay a sketch in the same place.
import type { Vec3 } from "../doc/types";

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec3): Vec3 => scale(a, 1 / Math.hypot(...a));
const dist = (a: Vec3, b: Vec3) => Math.hypot(...sub(a, b));

/** A cone as its face's parameters run: S(u, v) = loc + (r0 + v·sin)(cos u·x + sin u·y) + v·cos·z. */
export interface ConeFrame { loc: Vec3; x: Vec3; y: Vec3; z: Vec3; r0: number; sin: number; cos: number }

/** The frame read off points of the surface (`at(u, v)`): the kernel build has no cone description to ask for. */
export function coneFrame(at: (u: number, v: number) => Vec3): ConeFrame {
  // (At v = 0 the circle can be the tip itself: then the circle one along the slope.)
  let v0 = 0;
  let [P0, Pp, Pq] = [at(0, 0), at(Math.PI, 0), at(Math.PI / 2, 0)];
  if (dist(P0, Pp) < 1e-9) {
    v0 = 1;
    [P0, Pp, Pq] = [at(0, 1), at(Math.PI, 1), at(Math.PI / 2, 1)];
  }
  const C0 = scale(add(P0, Pp), 0.5);
  const x = norm(sub(P0, C0));
  const y = norm(sub(Pq, C0));
  const step = sub(at(0, v0 + 1), P0);
  const sin = dot(step, x);
  const z = norm(sub(step, scale(x, sin)));
  const cos = dot(step, z);
  return { loc: sub(C0, scale(z, v0 * cos)), x, y, z, r0: dist(P0, C0) - v0 * sin, sin, cos };
}

/**
 * A sketch on a plane along the cone's axis (normal `n`, through `o`) laid on the cone as it unrolls: its middle height
 * `zMid` (along the axis from `loc`) lands at that height, its up running up the slope (so many mm along it), its across
 * round the cone from where the plane is nearest the axis. `map`: a point of the plane to (across, up); `uv`: (across,
 * up from the middle) to the face's (u, v) - throws past the tip; `vApex`: v at the tip, `k`: +1 when v runs away from it.
 */
export function coneUnroll(f: ConeFrame, n: Vec3, o: Vec3) {
  if (Math.abs(f.sin) < 1e-9) throw new Error("Wrap goes on a straight round face or a cone");
  n = norm(n);
  if (Math.abs(dot(n, f.z)) > 1e-6) throw new Error("Draw the sketch on a plane along the cone's axis");
  let Rd = sub(o, f.loc);
  Rd = sub(Rd, scale(f.z, dot(Rd, f.z)));
  const side = dot(Rd, n);
  Rd = norm(Math.abs(side) > 1e-9 ? scale(n, Math.sign(side)) : n);
  const T = cross(f.z, Rd);
  const across = dot(n, Rd) < 0 ? -1 : 1;
  // (u runs from the cone's x towards its y: the way T goes round, or the other way on a left-handed frame.)
  const sgnU = dot(cross(f.z, f.x), f.y) > 0 ? 1 : -1;
  const theta0 = Math.atan2(dot(Rd, f.y), dot(Rd, f.x));
  const map = (p: Vec3): [number, number] => [across * dot(sub(p, f.loc), T), dot(sub(p, f.loc), f.z)];
  const vApex = -f.r0 / f.sin;
  const k = Math.sign(f.sin);
  const at = (zMid: number) => {
    const vMid = zMid / f.cos;
    const Rm = Math.abs(vMid - vApex);
    if (k * (vMid - vApex) <= 0) throw new Error("The sketch's middle is past the cone's tip: move it onto the cone");
    return (x: number, y: number): [number, number] => {
      const fy = Rm + k * y;
      if (fy <= 1e-9 * Rm) throw new Error("A shape of the sketch runs over the cone's tip: move it or make it smaller");
      return [theta0 + (sgnU * Math.atan2(x, fy)) / Math.abs(f.sin), vApex + k * Math.hypot(x, fy)];
    };
  };
  return { map, uvAt: at, vApex, k };
}
