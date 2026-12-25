// Parts falling as solid bodies (Etap 22, L86/P7): gravity, turning and tipping over, bouncing and sliding with
// friction, on the floor and on each other - each part as its own mesh, hollows and all (not its outer hull).
//
// How: each part's mass, centre and turning inertia from its closed mesh (even density); points spread over its
// surface; at each step, a point of one part inside another (or under the floor) is a contact, pushed out along the
// way to the nearest point of the other's surface. Contacts are solved as impulses (sequential impulses: a push along
// the contact that only pushes, the bounce kept for faster hits, friction across it up to the push times the
// friction), then speeds and turns are stepped on. Short steps (240 a second, shorter when parts move fast), so a
// part does not pass through a thin one. It ends when every part has been still for a little while.
//
// Parts that are in each other where they start (a nut on its bolt, a press fit) are left to each other: they move as
// two, but do not push each other apart.

import type { Vec3 } from "../doc/types";
import type { Mat4 } from "./joints";

export interface RigidPart {
  id: string;
  /** Its mesh where it is now (mm): corners, and their indices three to a triangle. */
  positions: Float32Array | number[];
  indices: Uint32Array | number[];
  /** False: it stands still (held by a joint, the part that stands still) - others land on it. */
  dynamic: boolean;
  /**
   * How heavy its stuff is (any unit, the same for all parts - kg/m³ from its material); missing: 1. Only the ratio
   * between parts counts: a steel part landing on a plastic one pushes it more than the other way round.
   */
  density?: number;
  /**
   * Its own stuff's bounce and grip, over the run's (rubber, TPU: more of both). Where two parts touch, the bouncier
   * of the two counts and the grip of both together (√(μa·μb)); against the floor, its own with the run's.
   */
  bounce?: number;
  friction?: number;
  /** A steady push on it (N, in the world: x, y, z) - on top of gravity. */
  force?: Vec3;
  /**
   * Driven by a motor: turned round the line through `origin` along `axis` at `speed` (degrees a second), whatever
   * pushes it; what it meets is pushed. (It is not one of the falling parts: `dynamic` is not looked at.)
   */
  motor?: { origin: Vec3; axis: Vec3; speed: number };
}

/** A spring between a point of a part and a point of another (or a fixed point in the world). */
export interface RigidSpring {
  a: string;
  /** Where it is fixed on `a` (world, where `a` starts). */
  at: Vec3;
  /** The other part; missing: `to` is a fixed point in the world. */
  b?: string;
  to: Vec3;
  /** N per mm stretched (or squeezed). */
  stiffness: number;
  /** Its length unloaded (mm); missing: as long as it starts. */
  rest?: number;
  /** N per mm/s of its stretching speed (missing: a little, so it settles). */
  damping?: number;
}

/**
 * A joint that holds while the parts fall: a ball (the two keep the point together, turning any way about it) or a
 * hinge (and turn only round `axis`). `b` missing: held to the world there.
 */
export interface RigidJoint {
  a: string;
  b?: string;
  at: Vec3;
  axis?: Vec3;
}

export interface RigidOptions {
  /** How much of its speed a part keeps when it hits (0: none; up to 0.95). */
  bounce?: number;
  /** Friction: the sideways push a contact can give, against how hard it pushes (0: ice; 1: rubber). */
  friction?: number;
  /** mm/s² down (−z). */
  gravity?: number;
  /** The floor's height (mm); missing: the lowest point of all the parts. */
  floor?: number;
  /** Longest time played (s). */
  maxTime?: number;
  /** Frames recorded a second. */
  fps?: number;
  springs?: RigidSpring[];
  joints?: RigidJoint[];
  /** Parts in each other where they start pushed apart first (the least way out) - else left to each other. */
  separate?: boolean;
  /**
   * The table shaken: the floor and the parts that stand still moved to and fro along `axis` by `amplitude` (mm)
   * `frequency` times a second, for `time` seconds (then still). Played in the table's own frame - the loose parts
   * feel it as a push A·ω²·sin(ωt) along the axis - so what is shown is how they move on the table.
   */
  shake?: { axis: Vec3; amplitude: number; frequency: number; time: number };
}

export interface RigidResult {
  /** Per moving part, each frame: its move from where it started (a 4×4, columns first). */
  frames: Map<string, Mat4[]>;
  /** Per moving part, where it ends: turned about its centre as it started, then shifted. */
  moves: Map<string, { origin: Vec3; axis: Vec3; angle: number; translate: Vec3; matrix: Mat4 }>;
  time: number;
  /** All came to rest (else the time ran out). */
  rested: boolean;
  /** Pairs left to each other: in each other where they started (and, with `separate`, could not be got apart). */
  inEachOther: [string, string][];
  /** With `separate`: pairs that were in each other and were pushed apart before the fall. */
  pushedApart: [string, string][];
  /** Each hit as it happened (a part meeting another or the floor faster than a fall of a millimetre): when (s), which part, how hard (mm/s). */
  hits: { time: number; part: string; speed: number }[];
}

/**
 * A part's bounce and grip from its material: rubbery stuff (an elastomer - TPU, rubber, silicone: stiffness under
 * 0.1 GPa) springs back and grips (bounce 0.75, grip 1.0); anything else, or no material: the run's own.
 */
export function stuffOf(m: { youngs?: number } | undefined): { bounce?: number; friction?: number } {
  return m?.youngs !== undefined && m.youngs > 0 && m.youngs < 0.1 ? { bounce: 0.75, friction: 1 } : {};
}

// ---------------------------------------------------------------------------------------------- small vector math
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
type M3 = [number, number, number, number, number, number, number, number, number]; // rows
const mv = (m: M3, v: Vec3): Vec3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const mtv = (m: M3, v: Vec3): Vec3 => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
type Quat = [number, number, number, number]; // w x y z
const qmul = (a: Quat, b: Quat): Quat => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
const qrot = (q: Quat): M3 => {
  const [w, x, y, z] = q;
  return [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
};
function inv3(m: M3): M3 {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (!(Math.abs(det) > 1e-300)) return [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const s = 1 / det;
  return [A * s, -(b * i - c * h) * s, (b * f - c * e) * s, B * s, (a * i - c * g) * s, -(a * f - c * d) * s, C * s, -(a * h - b * g) * s, (a * e - b * d) * s];
}

// ------------------------------------------------------------------------------------------- a mesh to ask about
/** A mesh in its part's own frame (centred on its mass centre): is a point inside, and where is its surface nearest. */
class Shape {
  readonly lo: Vec3 = [Infinity, Infinity, Infinity];
  readonly hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  /** Triangles, nine numbers each. */
  private T: Float64Array;
  private n: number;
  private order: Uint32Array;
  /** Nodes: box (6), then [first, count] for a leaf or [left, right] with count −1. */
  private box: number[] = [];
  private a: number[] = [];
  private b: number[] = [];
  /** Points over its surface (and its corners), to find contacts by. */
  readonly points: Vec3[];
  /** Its smallest size across (mm). */
  readonly thin: number;
  /** Its farthest point from the centre (mm). */
  readonly reach: number;

  constructor(T: Float64Array, samples: number) {
    this.T = T;
    this.n = T.length / 9;
    this.order = new Uint32Array(this.n);
    const mid = new Float64Array(this.n * 3);
    for (let t = 0; t < this.n; t++) {
      this.order[t] = t;
      for (let k = 0; k < 3; k++) mid[t * 3 + k] = (T[t * 9 + k] + T[t * 9 + 3 + k] + T[t * 9 + 6 + k]) / 3;
    }
    for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) (this.lo[k] = Math.min(this.lo[k], T[i + k])), (this.hi[k] = Math.max(this.hi[k], T[i + k]));
    if (this.n) this.build(0, this.n, mid);
    // (Its thinnest wall, not only its box: a thin-walled box steps as finely as a thin plate.)
    this.thin = Math.max(1e-3, Math.min(this.hi[0] - this.lo[0], this.hi[1] - this.lo[1], this.hi[2] - this.lo[2], this.n ? this.wall() : Infinity));
    let reach = 0;
    for (let i = 0; i < T.length; i += 3) reach = Math.max(reach, Math.hypot(T[i], T[i + 1], T[i + 2]));
    this.reach = reach;
    this.points = this.spread(samples);
  }

  private build(from: number, to: number, mid: Float64Array): number {
    const node = this.a.length;
    const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (let i = from; i < to; i++) {
      const t = this.order[i];
      for (let v = 0; v < 3; v++) for (let k = 0; k < 3; k++) { const x = this.T[t * 9 + v * 3 + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; }
    }
    this.box.push(...lo, ...hi);
    this.a.push(0);
    this.b.push(0);
    if (to - from <= 4) {
      this.a[node] = from;
      this.b[node] = -(to - from) - 1;
      return node;
    }
    const axis = [0, 1, 2].reduce((best, k) => (hi[k] - lo[k] > hi[best] - lo[best] ? k : best), 0);
    const part = this.order.subarray(from, to);
    part.sort((x, y) => mid[x * 3 + axis] - mid[y * 3 + axis]);
    const half = (from + to) >> 1;
    const left = this.build(from, half, mid);
    const right = this.build(half, to, mid);
    this.a[node] = left;
    this.b[node] = right;
    return node;
  }

  /**
   * Its walls' thickness: from the middles of up to 400 of its triangles (the biggest), straight in, how far to the
   * surface on the other side - the thinnest tenth's (one stray ray across a corner is not the wall).
   */
  wall(): number {
    const T = this.T;
    const tris = Array.from({ length: this.n }, (_, t) => t);
    const areaOf = (t: number) => len(cross([T[t * 9 + 3] - T[t * 9], T[t * 9 + 4] - T[t * 9 + 1], T[t * 9 + 5] - T[t * 9 + 2]], [T[t * 9 + 6] - T[t * 9], T[t * 9 + 7] - T[t * 9 + 1], T[t * 9 + 8] - T[t * 9 + 2]]));
    if (tris.length > 400) {
      const by = tris.map((t) => [areaOf(t), t]).sort((a, b) => b[0] - a[0]);
      tris.length = 0;
      for (let i = 0; i < 400; i++) tris.push(by[Math.floor((i * by.length) / 400)][1]);
    }
    const ds: number[] = [];
    for (const t of tris) {
      const n = this.normalOf(t * 9);
      if (!(len(n) > 0.5)) continue;
      const c: Vec3 = [(T[t * 9] + T[t * 9 + 3] + T[t * 9 + 6]) / 3, (T[t * 9 + 1] + T[t * 9 + 4] + T[t * 9 + 7]) / 3, (T[t * 9 + 2] + T[t * 9 + 5] + T[t * 9 + 8]) / 3];
      const d = this.firstHit(add(c, mul(n, -1e-6)), mul(n, -1));
      if (Number.isFinite(d) && d > 1e-6) ds.push(d);
    }
    if (!ds.length) return Infinity;
    ds.sort((a, b) => a - b);
    return ds[Math.floor(ds.length / 10)];
  }

  /** How far along the ray from p the surface is first met (Infinity: never). */
  private firstHit(p: Vec3, d: Vec3): number {
    let best = Infinity;
    const stack = [0];
    const inv: Vec3 = [1 / d[0], 1 / d[1], 1 / d[2]];
    const T = this.T;
    while (stack.length) {
      const node = stack.pop()!;
      const bx = node * 6;
      let t0 = 0, t1 = best;
      for (let k = 0; k < 3; k++) {
        let ta = (this.box[bx + k] - p[k]) * inv[k], tb = (this.box[bx + 3 + k] - p[k]) * inv[k];
        if (ta > tb) [ta, tb] = [tb, ta];
        t0 = Math.max(t0, ta);
        t1 = Math.min(t1, tb);
      }
      if (t0 > t1) continue;
      if (this.b[node] < 0) {
        const first = this.a[node], count = -this.b[node] - 1;
        for (let i = first; i < first + count; i++) {
          const o = this.order[i] * 9;
          const e1: Vec3 = [T[o + 3] - T[o], T[o + 4] - T[o + 1], T[o + 5] - T[o + 2]];
          const e2: Vec3 = [T[o + 6] - T[o], T[o + 7] - T[o + 1], T[o + 8] - T[o + 2]];
          const h = cross(d, e2);
          const a = dot(e1, h);
          if (Math.abs(a) < 1e-14) continue;
          const f = 1 / a;
          const sv: Vec3 = [p[0] - T[o], p[1] - T[o + 1], p[2] - T[o + 2]];
          const u = f * dot(sv, h);
          if (u < 0 || u > 1) continue;
          const q = cross(sv, e1);
          const v = f * dot(d, q);
          if (v < 0 || u + v > 1) continue;
          const t = f * dot(e2, q);
          if (t > 1e-9 && t < best) best = t;
        }
      } else stack.push(this.a[node], this.b[node]);
    }
    return best;
  }

  /**
   * Points over the surface: every corner (once), and more across big faces - about `want` in all, or more on a big
   * part (one every 2 mm or so, up to 3000), so that a thin wall of it is not stepped over.
   */
  private spread(want: number): Vec3[] {
    const T = this.T;
    const out: Vec3[] = [];
    const seen = new Set<string>();
    const put = (p: Vec3) => {
      const key = `${Math.round(p[0] * 100)},${Math.round(p[1] * 100)},${Math.round(p[2] * 100)}`;
      if (!seen.has(key)) (seen.add(key), out.push(p));
    };
    let area = 0;
    for (let t = 0; t < this.n; t++) {
      const a: Vec3 = [T[t * 9], T[t * 9 + 1], T[t * 9 + 2]], b: Vec3 = [T[t * 9 + 3], T[t * 9 + 4], T[t * 9 + 5]], c: Vec3 = [T[t * 9 + 6], T[t * 9 + 7], T[t * 9 + 8]];
      area += len(cross(sub(b, a), sub(c, a))) / 2;
    }
    want = Math.min(3000, Math.max(want, Math.round(area / 4)));
    const each = Math.max(1e-9, area / Math.max(1, want));
    for (let t = 0; t < this.n; t++) {
      const a: Vec3 = [T[t * 9], T[t * 9 + 1], T[t * 9 + 2]], b: Vec3 = [T[t * 9 + 3], T[t * 9 + 4], T[t * 9 + 5]], c: Vec3 = [T[t * 9 + 6], T[t * 9 + 7], T[t * 9 + 8]];
      put(a), put(b), put(c);
      const ar = len(cross(sub(b, a), sub(c, a))) / 2;
      const k = Math.min(12, Math.floor(Math.sqrt(ar / each)));
      // (A grid of points across the triangle: k to a side.)
      for (let i = 1; i < k; i++) for (let j = 1; i + j < k; j++) put(add(a, add(mul(sub(b, a), i / k), mul(sub(c, a), j / k))));
      if (k >= 2) put(mul(add(a, add(b, c)), 1 / 3));
    }
    // (Too many on a fine mesh: every so many.)
    if (out.length > want * 3) {
      const step = out.length / (want * 3);
      return Array.from({ length: Math.floor(out.length / step) }, (_, i) => out[Math.floor(i * step)]);
    }
    return out;
  }

  /** Inside: rays three ways, the most of them deciding (a ray down an edge counts its faces twice). */
  inside(p: Vec3): boolean {
    if (p[0] < this.lo[0] || p[1] < this.lo[1] || p[2] < this.lo[2] || p[0] > this.hi[0] || p[1] > this.hi[1] || p[2] > this.hi[2]) return false;
    let votes = 0;
    for (const d of RAYS) if (this.crossings(p, d) % 2 === 1) votes++;
    return votes >= 2;
  }

  private crossings(p: Vec3, d: Vec3): number {
    let count = 0;
    const stack = [0];
    const inv: Vec3 = [1 / d[0], 1 / d[1], 1 / d[2]];
    while (stack.length) {
      const node = stack.pop()!;
      const bx = node * 6;
      let t0 = 0, t1 = Infinity;
      for (let k = 0; k < 3; k++) {
        let ta = (this.box[bx + k] - p[k]) * inv[k], tb = (this.box[bx + 3 + k] - p[k]) * inv[k];
        if (ta > tb) [ta, tb] = [tb, ta];
        t0 = Math.max(t0, ta);
        t1 = Math.min(t1, tb);
      }
      if (t0 > t1) continue;
      if (this.b[node] < 0) {
        const first = this.a[node], count2 = -this.b[node] - 1;
        for (let i = first; i < first + count2; i++) if (this.hit(this.order[i], p, d)) count++;
      } else stack.push(this.a[node], this.b[node]);
    }
    return count;
  }

  private hit(t: number, p: Vec3, d: Vec3): boolean {
    const T = this.T, o = t * 9;
    const e1: Vec3 = [T[o + 3] - T[o], T[o + 4] - T[o + 1], T[o + 5] - T[o + 2]];
    const e2: Vec3 = [T[o + 6] - T[o], T[o + 7] - T[o + 1], T[o + 8] - T[o + 2]];
    const h = cross(d, e2);
    const a = dot(e1, h);
    if (Math.abs(a) < 1e-14) return false;
    const f = 1 / a;
    const s: Vec3 = [p[0] - T[o], p[1] - T[o + 1], p[2] - T[o + 2]];
    const u = f * dot(s, h);
    if (u < 0 || u > 1) return false;
    const q = cross(s, e1);
    const v = f * dot(d, q);
    if (v < 0 || u + v > 1) return false;
    return f * dot(e2, q) > 1e-9;
  }

  /** The nearest point of the surface to `p`. */
  nearest(p: Vec3): Vec3 {
    return this.nearestOn(p).at;
  }

  /** The nearest point of the surface to `p`, and the triangle it is on (its offset in T). */
  nearestOn(p: Vec3): { at: Vec3; tri: number } {
    let best = Infinity;
    let at: Vec3 = p;
    let tri = -1;
    const stack = [0];
    while (stack.length) {
      const node = stack.pop()!;
      const bx = node * 6;
      let d2 = 0;
      for (let k = 0; k < 3; k++) {
        const v = p[k] < this.box[bx + k] ? this.box[bx + k] - p[k] : p[k] > this.box[bx + 3 + k] ? p[k] - this.box[bx + 3 + k] : 0;
        d2 += v * v;
      }
      if (d2 >= best) continue;
      if (this.b[node] < 0) {
        const first = this.a[node], count = -this.b[node] - 1;
        for (let i = first; i < first + count; i++) {
          const q = closestOnTriangle(this.T, this.order[i] * 9, p);
          const e = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2;
          if (e < best) (best = e), (at = q), (tri = this.order[i] * 9);
        }
      } else stack.push(this.a[node], this.b[node]);
    }
    return { at, tri };
  }

  /** A triangle's normal, of unit length (as wound: outward on a closed mesh). */
  normalOf(tri: number): Vec3 {
    const T = this.T;
    const u: Vec3 = [T[tri + 3] - T[tri], T[tri + 4] - T[tri + 1], T[tri + 5] - T[tri + 2]];
    const v: Vec3 = [T[tri + 6] - T[tri], T[tri + 7] - T[tri + 1], T[tri + 8] - T[tri + 2]];
    const n = cross(u, v);
    const l = len(n);
    return l > 1e-12 ? mul(n, 1 / l) : [0, 0, 0];
  }
}

const RAYS: Vec3[] = [
  [0.8017837257372732, 0.5345224838248488, 0.2672612419124244],
  [-0.2672612419124244, 0.8017837257372732, -0.5345224838248488],
  [0.5345224838248488, -0.2672612419124244, -0.8017837257372732],
];

/** The nearest point of a triangle to p (Ericson, Real-Time Collision Detection 5.1.5). */
function closestOnTriangle(T: Float64Array, o: number, p: Vec3): Vec3 {
  const a: Vec3 = [T[o], T[o + 1], T[o + 2]], b: Vec3 = [T[o + 3], T[o + 4], T[o + 5]], c: Vec3 = [T[o + 6], T[o + 7], T[o + 8]];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b);
  const d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, mul(ab, d1 / (d1 - d3)));
  const cp = sub(p, c);
  const d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, mul(ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(b, mul(sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6))));
  const denom = 1 / (va + vb + vc);
  return add(a, add(mul(ab, vb * denom), mul(ac, vc * denom)));
}

// --------------------------------------------------------------------------------------------- mass properties
/**
 * Volume, mass centre and inertia (about the centre, even density 1) of a closed mesh - its triangles each a
 * tetrahedron with the origin. An open or flat mesh: its box's, so it still falls and turns sensibly.
 */
export function massOf(T: Float64Array): { volume: number; centre: Vec3; inertia: M3 } {
  let V = 0;
  const c: Vec3 = [0, 0, 0];
  // (Second moments ∫x x^T.)
  const S = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let o = 0; o < T.length; o += 9) {
    const a: Vec3 = [T[o], T[o + 1], T[o + 2]], b: Vec3 = [T[o + 3], T[o + 4], T[o + 5]], d: Vec3 = [T[o + 6], T[o + 7], T[o + 8]];
    const det = dot(a, cross(b, d));
    V += det / 6;
    for (let k = 0; k < 3; k++) c[k] += (det * (a[k] + b[k] + d[k])) / 24;
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) S[i * 3 + j] += (det / 120) * (a[i] * a[j] + b[i] * b[j] + d[i] * d[j] + (a[i] + b[i] + d[i]) * (a[j] + b[j] + d[j]));
  }
  const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], T[i + k])), (hi[k] = Math.max(hi[k], T[i + k]));
  const size = sub(hi, lo);
  const boxV = Math.max(1e-9, size[0] * size[1] * size[2]);
  if (!(Math.abs(V) > 1e-6 * boxV) || !Number.isFinite(V)) {
    const m = Math.max(1e-9, size[0] * size[1] * size[2]) || 1;
    const [x, y, z] = size.map((s) => Math.max(s, 1e-3));
    return { volume: m, centre: mul(add(lo, hi), 0.5), inertia: [(m * (y * y + z * z)) / 12, 0, 0, 0, (m * (x * x + z * z)) / 12, 0, 0, 0, (m * (x * x + y * y)) / 12] };
  }
  // (Turned inside out: the same with its sign taken off.)
  const s = Math.sign(V);
  V *= s;
  for (let k = 0; k < 9; k++) S[k] *= s;
  const centre = mul(c, s / V);
  // Moved to the centre, then I = tr(S) 1 − S.
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) S[i * 3 + j] -= V * centre[i] * centre[j];
  const tr = S[0] + S[4] + S[8];
  const I: M3 = [tr - S[0], -S[1], -S[2], -S[3], tr - S[4], -S[5], -S[6], -S[7], tr - S[8]];
  return { volume: V, centre, inertia: I };
}

// ------------------------------------------------------------------------------------------------- the bodies
interface Body {
  id: string;
  dynamic: boolean;
  shape: Shape;
  start: Vec3;
  x: Vec3;
  q: Quat;
  v: Vec3;
  w: Vec3;
  invMass: number;
  /** Driven round a line (rad/s): its pose is given, not worked out. */
  motor?: { origin: Vec3; axis: Vec3; speed: number };
  invI: M3; // in its own frame
  R: M3;
  invIw: M3; // in the world, now
  still: number; // seconds still
  /** Its own bounce and grip (see RigidPart). */
  e?: number;
  mu?: number;
}

interface Contact {
  /** Its grip (see RigidPart.friction). */
  mu?: number;
  a: Body;
  b: Body | null; // null: the floor
  p: Vec3;
  n: Vec3; // from b to a: the way a is pushed
  depth: number;
  ra: Vec3;
  rb: Vec3;
  kn: number;
  t1: Vec3;
  t2: Vec3;
  k1: number;
  k2: number;
  jn: number;
  j1: number;
  j2: number;
  target: number;
  /** Which sample point of which part against what: the same contact from one step to the next. */
  key: string;
}

const SAMPLES = 700;
const SLOP = 0.02; // mm: a contact this shallow is not pushed apart
const MARGIN = 0.1; // mm: a point this near the floor is a contact about to be made

function trianglesOf(part: RigidPart): Float64Array {
  const P = part.positions, I = part.indices;
  const T = new Float64Array(I.length * 3);
  for (let i = 0; i < I.length; i++) for (let k = 0; k < 3; k++) T[i * 3 + k] = P[I[i] * 3 + k];
  return T;
}

function updateWorld(b: Body): void {
  b.R = qrot(b.q);
  // R I⁻¹ Rᵀ
  const R = b.R, J = b.invI;
  const RJ: M3 = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) RJ[i * 3 + j] = R[i * 3] * J[j] + R[i * 3 + 1] * J[3 + j] + R[i * 3 + 2] * J[6 + j];
  const out: M3 = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) out[i * 3 + j] = RJ[i * 3] * R[j * 3] + RJ[i * 3 + 1] * R[j * 3 + 1] + RJ[i * 3 + 2] * R[j * 3 + 2];
  b.invIw = out;
}

const toWorld = (b: Body, p: Vec3): Vec3 => add(b.x, mv(b.R, p));
const toLocal = (b: Body, p: Vec3): Vec3 => mtv(b.R, sub(p, b.x));

/** The world box of a body as it now stands (its reach about its centre: cheap, a little large). */
function reachBox(b: Body, margin: number): [Vec3, Vec3] {
  const r = b.shape.reach + margin;
  return [sub(b.x, [r, r, r]), add(b.x, [r, r, r])];
}

/** A's points inside B (or B's inside A), each a contact pushing A out of B. */
function contactsBetween(a: Body, b: Body, out: Contact[], most: number): number {
  let deepest = 0;
  const found: Contact[] = [];
  const one = (from: Body, into: Body, flip: boolean) => {
    const m = MARGIN;
    const lo = into.shape.lo, hi = into.shape.hi;
    const pts = from.shape.points;
    for (let i = 0; i < pts.length; i++) {
      const p = toWorld(from, pts[i]);
      const l = toLocal(into, p);
      if (l[0] < lo[0] - m || l[1] < lo[1] - m || l[2] < lo[2] - m || l[0] > hi[0] + m || l[1] > hi[1] + m || l[2] > hi[2] + m) continue;
      const inside = into.shape.inside(l);
      const { at: q, tri } = into.shape.nearestOn(l);
      const away = sub(q, l);
      const dist = len(away);
      if (dist < 1e-9 || tri < 0) continue;
      // A point inside: pushed out the nearest way, as deep as it is. A point a hair outside: a contact about to be
      // made (negative depth), so parts resting on each other keep their contacts step after step and stay still -
      // only over a face (one beside an edge is not about to touch it, it is going past it).
      if (!inside && dist > m) continue;
      // (The way out: the face's own outward normal, not the slant to an edge or corner, which would push parts
      // resting on each other sideways.)
      let f = into.shape.normalOf(tri);
      if (dot(f, away) * (inside ? 1 : -1) < 0) f = mul(f, -1);
      const square = Math.abs(dot(f, away)) / dist;
      if (!inside && square < 0.999) continue;
      let n = mv(into.R, f);
      const depth = inside ? dist : -dist;
      if (flip) n = mul(n, -1);
      if (inside) deepest = Math.max(deepest, depth);
      found.push(newContact(a, b, p, n, depth, `${from.id}\u0000${into.id}\u0000${i}`));
    }
  };
  one(a, b, false);
  one(b, a, true);
  out.push(...thin(found, most));
  return deepest;
}

/**
 * Whether two bodies lie over each other where neither's surface points reach deep into the other - the same part
 * twice in one place, face on face: most of A's surface points, moved a little inwards, are inside B.
 */
function overlaid(a: Body, b: Body): boolean {
  if (!boxesMeet(a, b, 0)) return false;
  const pts = a.shape.points;
  const every = Math.max(1, Math.floor(pts.length / 64));
  const eps = Math.max(0.01, 0.05 * a.shape.thin);
  let tried = 0, inB = 0;
  for (let i = 0; i < pts.length; i += every) {
    const { tri } = a.shape.nearestOn(pts[i]);
    if (tri < 0) continue;
    let n = a.shape.normalOf(tri);
    let q = sub(pts[i], mul(n, eps));
    if (!a.shape.inside(q)) { n = mul(n, -1); q = sub(pts[i], mul(n, eps)); if (!a.shape.inside(q)) continue; }
    tried++;
    if (b.shape.inside(toLocal(b, toWorld(a, q)))) inB++;
  }
  return tried >= 8 && inB > 0.6 * tried;
}

function newContact(a: Body, b: Body | null, p: Vec3, n: Vec3, depth: number, key: string): Contact {
  return { a, b, p, n, depth, ra: [0, 0, 0], rb: [0, 0, 0], kn: 0, t1: [0, 0, 0], t2: [0, 0, 0], k1: 0, k2: 0, jn: 0, j1: 0, j2: 0, target: 0, key };
}

/**
 * At most `most` contacts: the deepest (or, where nothing is in deeper than a hair, the first sample point), then
 * each the farthest from those kept (so they span what touches) - chosen the same way step after step while the
 * parts rest, so the impulses carried over from the last step still fit.
 */
function thin(cs: Contact[], most: number): Contact[] {
  if (cs.length <= most) return cs;
  let first = 0;
  for (let i = 1; i < cs.length; i++) if (cs[i].depth > cs[first].depth) first = i;
  if (cs[first].depth < 3 * SLOP) first = 0;
  [cs[0], cs[first]] = [cs[first], cs[0]];
  const kept = [cs[0]];
  const far = cs.map((c) => len(sub(c.p, cs[0].p)));
  while (kept.length < most) {
    let k = -1, best = -1;
    for (let i = 0; i < cs.length; i++) if (far[i] > best) (best = far[i]), (k = i);
    if (k < 0 || best <= 1e-9) break;
    kept.push(cs[k]);
    for (let i = 0; i < cs.length; i++) far[i] = Math.min(far[i], len(sub(cs[i].p, cs[k].p)));
  }
  return kept;
}

function floorContacts(a: Body, floor: number, out: Contact[], most: number): void {
  if (a.x[2] - a.shape.reach > floor) return;
  const found: Contact[] = [];
  const pts = a.shape.points;
  for (let i = 0; i < pts.length; i++) {
    const p = toWorld(a, pts[i]);
    // (A point a hair over the floor counts too, as a contact not yet made: it lets the part come down onto it but
    // no further, so a part resting on the floor holds the same contacts step after step and stays still.)
    if (p[2] < floor + MARGIN) found.push(newContact(a, null, p, [0, 0, 1], floor - p[2], `${a.id}\u0000\u0000${i}`));
  }
  out.push(...thin(found, most));
}

function tangents(n: Vec3): [Vec3, Vec3] {
  const t = Math.abs(n[0]) < 0.9 ? cross(n, [1, 0, 0]) : cross(n, [0, 1, 0]);
  const t1 = mul(t, 1 / len(t));
  return [t1, cross(n, t1)];
}

const pointSpeed = (b: Body | null, r: Vec3): Vec3 => (b ? add(b.v, cross(b.w, r)) : [0, 0, 0]);

function applyImpulse(b: Body | null, r: Vec3, j: Vec3): void {
  if (!b || !b.dynamic) return;
  b.v = add(b.v, mul(j, b.invMass));
  b.w = add(b.w, mv(b.invIw, cross(r, j)));
}

/** How a push at a point of each of two bodies moves those points apart (3×3; its inverse gives the push). */
function pointMass(a: Body, ra: Vec3, b: Body | null, rb: Vec3): M3 {
  const K: M3 = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const basis: Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let c = 0; c < 3; c++) {
    const d = basis[c];
    let col: Vec3 = [0, 0, 0];
    if (a.dynamic) col = add(col, add(mul(d, a.invMass), cross(mv(a.invIw, cross(ra, d)), ra)));
    if (b && b.dynamic) col = add(col, add(mul(d, b.invMass), cross(mv(b.invIw, cross(rb, d)), rb)));
    for (let r = 0; r < 3; r++) K[r * 3 + c] = col[r];
  }
  // (Neither moves: nothing to solve - left so it inverts to no push.)
  if (Math.abs(K[0]) + Math.abs(K[4]) + Math.abs(K[8]) < 1e-15) return [1e15, 0, 0, 0, 1e15, 0, 0, 0, 1e15];
  return K;
}

function effMass(c: Contact, d: Vec3): number {
  const a = c.a, b = c.b;
  let k = a.dynamic ? a.invMass + dot(d, cross(mv(a.invIw, cross(c.ra, d)), c.ra)) : 0;
  if (b && b.dynamic) k += b.invMass + dot(d, cross(mv(b.invIw, cross(c.rb, d)), c.rb));
  return k > 1e-12 ? 1 / k : 0;
}

// --------------------------------------------------------------------------------------------- the simulation
export function simulate(parts: RigidPart[], o: RigidOptions = {}): RigidResult {
  // Densities scaled so the heaviest stuff is 1 (only their ratio matters). A part with none among parts with one:
  // their average (one left at 1 against thousands would weigh nothing, and fly off at the first touch).
  const had = parts.map((p) => p.density).filter((d): d is number => !!d && d > 0);
  const avg = had.length ? had.reduce((a, b) => a + b, 0) / had.length : 1;
  const top = Math.max(1e-12, avg, ...had);
  const rho = (p: RigidPart) => (p.density && p.density > 0 ? p.density : avg) / top;
  const e = Math.max(0, Math.min(0.95, o.bounce ?? 0.4));
  const mu = Math.max(0, Math.min(1.5, o.friction ?? 0.5));
  const g = o.gravity ?? 9810;
  const shake = o.shake && o.shake.amplitude > 0 && o.shake.frequency > 0 && o.shake.time > 0 && len(o.shake.axis) > 0 ? { ...o.shake, axis: mul(o.shake.axis, 1 / len(o.shake.axis)) } : null;
  const fps = o.fps ?? 120;
  const maxTime = o.maxTime ?? 8;
  const bodies: Body[] = [];
  let floor = o.floor ?? Infinity;
  for (const part of parts) {
    const T = trianglesOf(part);
    if (!T.length) continue;
    const m = massOf(T);
    for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) T[i + k] -= m.centre[k];
    const shape = new Shape(T, SAMPLES);
    if (o.floor === undefined) floor = Math.min(floor, m.centre[2] + shape.lo[2]);
    const dyn = part.dynamic && !part.motor;
    const b: Body = { id: part.id, dynamic: dyn, ...(part.motor ? { motor: { origin: part.motor.origin, axis: mul(part.motor.axis, 1 / Math.max(1e-12, len(part.motor.axis))), speed: (part.motor.speed * Math.PI) / 180 } } : {}), shape, start: m.centre, x: [...m.centre], q: [1, 0, 0, 0], v: [0, 0, 0], w: [0, 0, 0], invMass: dyn ? 1 / (m.volume * rho(part)) : 0, invI: dyn ? inv3(m.inertia.map((v) => v * rho(part)) as M3) : [0, 0, 0, 0, 0, 0, 0, 0, 0], R: [1, 0, 0, 0, 1, 0, 0, 0, 1], invIw: [0, 0, 0, 0, 0, 0, 0, 0, 0], still: 0, ...(typeof part.bounce === "number" ? { e: Math.max(0, Math.min(0.95, part.bounce)) } : {}), ...(typeof part.friction === "number" ? { mu: Math.max(0, Math.min(1.5, part.friction)) } : {}) };
    updateWorld(b);
    bodies.push(b);
  }
  if (!Number.isFinite(floor)) floor = 0;
  const moving = bodies.filter((b) => b.dynamic);
  const driven = bodies.filter((b) => b.motor);
  const frames = new Map<string, Mat4[]>([...moving, ...driven].map((b) => [b.id, [poseOf(b)]]));
  const byId = new Map(bodies.map((b) => [b.id, b]));
  // Forces in N against masses known only as ratios: kg for each unit of mass (densities in kg/m³ and mm³; none
  // given: water's).
  const kgPer = (had.length ? top : 1000) * 1e-9;
  const pushes = parts.flatMap((p) => {
    const b = byId.get(p.id);
    return b && b.dynamic && p.force && len(p.force) > 0 ? [{ b, f: p.force }] : [];
  });
  const springs = (o.springs ?? []).flatMap((sp) => {
    const a = byId.get(sp.a);
    const b = sp.b ? byId.get(sp.b) : undefined;
    if (!a || (sp.b && !b)) return [];
    return [{ a, la: sub(sp.at, a.start), b: b ?? null, lb: b ? sub(sp.to, b.start) : sp.to, k: sp.stiffness, rest: sp.rest ?? len(sub(sp.at, sp.to)), c: sp.damping ?? 0.02 * sp.stiffness }];
  });
  const joints = (o.joints ?? []).flatMap((j) => {
    const a = byId.get(j.a);
    const b = j.b ? byId.get(j.b) : undefined;
    if (!a || (j.b && !b)) return [];
    const ax = j.axis && len(j.axis) > 1e-12 ? mul(j.axis, 1 / len(j.axis)) : undefined;
    return [{ a, b: b ?? null, la: sub(j.at, a.start), lb: b ? sub(j.at, b.start) : j.at, axis: ax }];
  });

  // Pairs in each other where they start: pushed apart (if asked), else left to each other.
  const ignored = new Set<string>();
  const inEachOther: [string, string][] = [];
  const pushedApart: [string, string][] = [];
  /**
   * A (moving) out of B: each round moved the least way out of its deepest point in B (B too, if it moves, each by
   * its share of their masses), until nothing is in deeper than a hair. Whether they came apart.
   */
  const apart = (a: Body, b: Body): boolean => {
    const wa = a.invMass / (a.invMass + (b.dynamic ? b.invMass : 0));
    for (let round = 0; round < 200; round++) {
      const cs: Contact[] = [];
      contactsBetween(a, b, cs, 64);
      let worst: Contact | null = null;
      for (const c of cs) if (c.depth > (worst?.depth ?? 2 * SLOP)) worst = c;
      if (!worst && overlaid(a, b)) {
        // (Face on face - no point of either deeper in the other than a hair: out along the axis they overlap least
        // in, away from the other's centre.)
        const ov = [0, 1, 2].map((k) => Math.min(a.x[k] + a.shape.hi[k], b.x[k] + b.shape.hi[k]) - Math.max(a.x[k] + a.shape.lo[k], b.x[k] + b.shape.lo[k]));
        const k = [2, 0, 1].reduce((best, k) => (ov[k] < ov[best] - 1e-9 ? k : best), 2);
        const n: Vec3 = [0, 0, 0];
        n[k] = a.x[k] - b.x[k] < -1e-9 ? -1 : 1;
        const step = ov[k] + SLOP;
        a.x = add(a.x, mul(n, step * wa));
        if (b.dynamic) b.x = add(b.x, mul(n, -step * (1 - wa)));
        continue;
      }
      if (!worst) return true;
      const step = worst.depth + SLOP;
      a.x = add(a.x, mul(worst.n, step * wa));
      if (b.dynamic) b.x = add(b.x, mul(worst.n, -step * (1 - wa)));
    }
    return false;
  };
  const pairKey = (a: Body, b: Body) => (a.id < b.id ? `${a.id}\u0000${b.id}` : `${b.id}\u0000${a.id}`);
  for (let i = 0; i < bodies.length; i++)
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j];
      if (!a.dynamic && !b.dynamic) continue;
      // (Joined: they meet at the joint, by design.)
      if (joints.some((j) => (j.a === a && j.b === b) || (j.a === b && j.b === a))) {
        ignored.add(pairKey(a, b));
        continue;
      }
      if (!boxesMeet(a, b, 0)) continue;
      const deep = Math.max(0.3, 0.05 * Math.min(a.shape.thin, b.shape.thin));
      const tmp: Contact[] = [];
      if (contactsBetween(a.dynamic ? a : b, a.dynamic ? b : a, tmp, 64) <= deep && !overlaid(a, b)) continue;
      if (o.separate && apart(a.dynamic ? a : b, a.dynamic ? b : a)) {
        pushedApart.push([a.id, b.id]);
        continue;
      }
      ignored.add(pairKey(a, b));
      inEachOther.push([a.id, b.id]);
    }
    // (Pushed apart: where they start is where they were moved to - their first frame shows them there.)
    for (const b of [...moving, ...driven]) frames.set(b.id, [poseOf(b)]);

  const base = 1 / 240;
  const thinnest = Math.min(Infinity, ...bodies.map((b) => b.shape.thin));
  let time = 0;
  let nextFrame = 1 / fps;
  let rested = false;
  const STILL_V = 4; // mm/s
  const STILL_W = 0.06; // rad/s
  // The impulses each contact needed the step before (and that step's length): a resting stack starts each step
  // from them rather than from nothing, and settles instead of jittering.
  let carried = new Map<string, [number, number, number]>();
  const hits: { time: number; part: string; speed: number }[] = [];
  const lastHit = new Map<string, number>();
  let lastDt = base;
  while (time < maxTime) {
    // A shorter step when anything moves fast against its own thinness.
    // (Against the thinnest wall of anything it could hit too - a wall a step jumps over is not felt.)
    let dt = base;
    for (const b of moving) {
      const speed = len(b.v) + len(b.w) * b.shape.reach;
      const room = Math.max(0.05, Math.min(b.shape.thin, thinnest) / 4);
      if (speed * dt > room) dt = Math.max(base / 64, room / speed);
    }
    // Gravity.
    for (const b of moving) b.v = add(b.v, [0, 0, -g * dt]);
    // The table shaken: in its frame, a push the other way to its own speeding up (its move A sin ωt).
    if (shake && time < shake.time) {
      const w = 2 * Math.PI * shake.frequency;
      // (The push over the step taken exactly: ∫ A ω² sin ωt dt.)
      const dv = shake.amplitude * w * (Math.cos(w * time) - Math.cos(w * (time + dt)));
      for (const b of moving) b.v = add(b.v, mul(shake.axis, dv));
    }
    // A part driven by a motor: its speed is the motor's (round its line).
    for (const b of driven) {
      const m = b.motor!;
      b.w = mul(m.axis, m.speed);
      b.v = cross(b.w, sub(b.x, m.origin));
    }
    // Steady pushes and springs, as impulses for this step (N·s → mass units · mm/s).
    const toJ = (n: number) => (n * dt * 1000) / kgPer;
    for (const { b, f } of pushes) applyImpulse(b, [0, 0, 0], mul(f, toJ(1)));
    for (const sp of springs) {
      const ra = mv(sp.a.R, sp.la);
      const rb = sp.b ? mv(sp.b.R, sp.lb) : [0, 0, 0] as Vec3;
      const pa = add(sp.a.x, ra);
      const pb = sp.b ? add(sp.b.x, rb) : sp.lb;
      const d = sub(pa, pb);
      const L = len(d);
      if (L < 1e-9) continue;
      const u = mul(d, 1 / L);
      const vrel = dot(sub(pointSpeed(sp.a, ra), pointSpeed(sp.b, rb)), u);
      // (Worked out against the speed it will have, not the one it had: a stiff or well damped spring on a light
      // part, pushed by the speed of the step before, overshot more each step.)
      const K = dot(u, mv(pointMass(sp.a, ra, sp.b, rb), u));
      const C = toJ(sp.c) + toJ(sp.k) * dt;
      const j = mul(u, -(toJ(sp.k * (L - sp.rest)) + C * vrel) / (1 + C * K));
      applyImpulse(sp.a, ra, j);
      applyImpulse(sp.b, rb, mul(j, -1));
    }
    // Joints: the anchors' points, and a hinge's line, for this step.
    const js = joints.map((j) => {
      const ra = mv(j.a.R, j.la);
      const rb = j.b ? mv(j.b.R, j.lb) : [0, 0, 0] as Vec3;
      const err = sub(add(j.a.x, ra), j.b ? add(j.b.x, rb) : j.lb);
      const K = pointMass(j.a, ra, j.b, rb);
      const na = j.axis ? mv(j.a.R, j.axis) : null;
      const nb = j.axis ? (j.b ? mv(j.b.R, j.axis) : j.axis) : null;
      return { ...j, ra, rb, err, Kinv: inv3(K), na, nb, ts: na ? tangents(na) : null };
    });
    // Contacts.
    const cs: Contact[] = [];
    for (const a of moving) floorContacts(a, floor, cs, 12);
    for (let i = 0; i < bodies.length; i++)
      for (let j = i + 1; j < bodies.length; j++) {
        let a = bodies[i], b = bodies[j];
        if (!a.dynamic && !b.dynamic) continue;
        if (ignored.has(pairKey(a, b))) continue;
        if (!a.dynamic) [a, b] = [b, a];
        if (!boxesMeet(a, b, 1)) continue;
        contactsBetween(a, b, cs, 16);
      }
    for (const c of cs) {
      c.ra = sub(c.p, c.a.x);
      c.rb = c.b ? sub(c.p, c.b.x) : [0, 0, 0];
      c.kn = effMass(c, c.n);
      [c.t1, c.t2] = tangents(c.n);
      c.k1 = effMass(c, c.t1);
      c.k2 = effMass(c, c.t2);
      const vn = dot(sub(pointSpeed(c.a, c.ra), pointSpeed(c.b, c.rb)), c.n);
      // (A hit faster than a fall of about a millimetre bounces; slower ones settle.)
      const bounceFrom = Math.sqrt(2 * g * 1);
      // (Still apart: it may close the gap this step, no more.)
      const bias = c.depth < 0 ? c.depth / dt : Math.min(300, (0.2 / dt) * Math.max(0, c.depth - SLOP));
      // (The bounce and grip of this touch: of the two parts - the floor's being the run's.)
      const ec = Math.max(c.a.e ?? e, c.b ? (c.b.e ?? e) : e);
      c.mu = Math.sqrt((c.a.mu ?? mu) * (c.b ? (c.b.mu ?? mu) : mu));
      c.target = c.depth < 0 ? bias : Math.max(vn < -bounceFrom ? -ec * vn : 0, bias);
      const was = carried.get(c.key);
      // (A hit: a new touch, coming in fast. One a part every 30 ms at most - a face lands on many points at once.)
      if (!was && vn < -bounceFrom && c.depth > -1e-6) {
        const last = lastHit.get(c.a.id) ?? -1;
        if (time - last > 0.03) (hits.push({ time, part: c.a.id, speed: -vn }), lastHit.set(c.a.id, time));
      }
      if (was && vn >= -bounceFrom) {
        const k = dt / lastDt;
        (c.jn = was[0] * k), (c.j1 = was[1] * k), (c.j2 = was[2] * k);
        const j = add(mul(c.n, c.jn), add(mul(c.t1, c.j1), mul(c.t2, c.j2)));
        applyImpulse(c.a, c.ra, j);
        applyImpulse(c.b, c.rb, mul(j, -1));
      }
    }
    for (let it = 0; it < 16; it++) {
      for (const j of js) {
        // The two points kept together (what has drifted apart taken back a fifth a step).
        const rel = sub(pointSpeed(j.a, j.ra), pointSpeed(j.b, j.rb));
        const want = mul(j.err, -0.2 / dt);
        const imp = mv(j.Kinv, sub(want, rel));
        applyImpulse(j.a, j.ra, imp);
        applyImpulse(j.b, j.rb, mul(imp, -1));
        // A hinge: no turning but round its line (and its lines kept in one).
        if (j.na && j.nb && j.ts) {
          const lean = cross(j.na, j.nb);
          for (const t of j.ts) {
            const wr = dot(sub(j.a.w, j.b ? j.b.w : [0, 0, 0]), t);
            const k = (j.a.dynamic ? dot(t, mv(j.a.invIw, t)) : 0) + (j.b && j.b.dynamic ? dot(t, mv(j.b.invIw, t)) : 0);
            if (k < 1e-15) continue;
            const lam = ((0.2 / dt) * dot(lean, t) - wr) / k;
            if (j.a.dynamic) j.a.w = add(j.a.w, mv(j.a.invIw, mul(t, lam)));
            if (j.b && j.b.dynamic) j.b.w = sub(j.b.w, mv(j.b.invIw, mul(t, lam)));
          }
        }
      }
      for (const c of cs) {
        const rel = sub(pointSpeed(c.a, c.ra), pointSpeed(c.b, c.rb));
        // Along the contact: only pushes.
        const vn = dot(rel, c.n);
        let dj = c.kn * (c.target - vn);
        const jn = Math.max(0, c.jn + dj);
        dj = jn - c.jn;
        c.jn = jn;
        if (dj) (applyImpulse(c.a, c.ra, mul(c.n, dj)), applyImpulse(c.b, c.rb, mul(c.n, -dj)));
        // Across it: friction, up to the push times the friction.
        const lim = (c.mu ?? mu) * c.jn;
        for (const [t, k, which] of [[c.t1, c.k1, 1], [c.t2, c.k2, 2]] as [Vec3, number, 1 | 2][]) {
          const r2 = sub(pointSpeed(c.a, c.ra), pointSpeed(c.b, c.rb));
          const vt = dot(r2, t);
          const was = which === 1 ? c.j1 : c.j2;
          const now = Math.max(-lim, Math.min(lim, was - k * vt));
          const d = now - was;
          if (which === 1) c.j1 = now;
          else c.j2 = now;
          if (d) (applyImpulse(c.a, c.ra, mul(t, d)), applyImpulse(c.b, c.rb, mul(t, -d)));
        }
      }
    }
    carried = new Map(cs.map((c) => [c.key, [c.jn, c.j1, c.j2]]));
    lastDt = dt;
    // Step on.
    for (const b of moving) {
      // (A little air and rolling drag, so a part rocking on a point comes to rest.)
      b.w = mul(b.w, Math.max(0, 1 - 0.4 * dt));
      b.x = add(b.x, mul(b.v, dt));
      const wq: Quat = [0, b.w[0], b.w[1], b.w[2]];
      const dq = qmul(wq, b.q);
      const q: Quat = [b.q[0] + 0.5 * dt * dq[0], b.q[1] + 0.5 * dt * dq[1], b.q[2] + 0.5 * dt * dq[2], b.q[3] + 0.5 * dt * dq[3]];
      const ql = Math.hypot(...q);
      b.q = [q[0] / ql, q[1] / ql, q[2] / ql, q[3] / ql];
      updateWorld(b);
      // (Hanging on a spring or a joint counts as held, as resting on something does.)
      const touching = cs.some((c) => c.a === b || c.b === b) || springs.some((q) => q.a === b || q.b === b) || joints.some((q) => q.a === b || q.b === b);
      b.still = touching && len(b.v) < STILL_V && len(b.w) < STILL_W ? b.still + dt : 0;
    }
    // A motor's part turned on round its line.
    for (const b of driven) {
      const m = b.motor!;
      const ang = m.speed * dt;
      const h = ang / 2;
      const dq: Quat = [Math.cos(h), m.axis[0] * Math.sin(h), m.axis[1] * Math.sin(h), m.axis[2] * Math.sin(h)];
      const q = qmul(dq, b.q);
      const ql = Math.hypot(...q);
      b.q = [q[0] / ql, q[1] / ql, q[2] / ql, q[3] / ql];
      b.x = add(m.origin, mv(qrot(dq), sub(b.x, m.origin)));
      updateWorld(b);
    }
    time += dt;
    if (time >= nextFrame) {
      for (const b of [...moving, ...driven]) frames.get(b.id)!.push(poseOf(b));
      nextFrame += 1 / fps;
    }
    // (A motor never rests: it runs the whole time; nor does anything while the table is shaken.)
    if (!driven.length && !(shake && time < shake.time) && moving.every((b) => b.still > 0.35)) {
      rested = true;
      break;
    }
  }
  for (const b of [...moving, ...driven]) {
    const last = frames.get(b.id)!;
    last.push(poseOf(b));
  }
  const moves = new Map<string, { origin: Vec3; axis: Vec3; angle: number; translate: Vec3; matrix: Mat4 }>();
  for (const b of [...moving, ...driven]) {
    const [w, x, y, z] = b.q[0] < 0 ? b.q.map((v) => -v) : b.q;
    const half = Math.acos(Math.max(-1, Math.min(1, w)));
    const s = Math.sin(half);
    const axis: Vec3 = s > 1e-9 ? [x / s, y / s, z / s] : [0, 0, 1];
    moves.set(b.id, { origin: b.start, axis, angle: (2 * half * 180) / Math.PI, translate: sub(b.x, b.start), matrix: poseOf(b) });
  }
  return { frames, moves, time, rested, inEachOther, pushedApart, hits };
}

function boxesMeet(a: Body, b: Body, margin: number): boolean {
  const [alo, ahi] = reachBox(a, margin), [blo, bhi] = reachBox(b, margin);
  return alo[0] <= bhi[0] && blo[0] <= ahi[0] && alo[1] <= bhi[1] && blo[1] <= ahi[1] && alo[2] <= bhi[2] && blo[2] <= ahi[2];
}

/** Where a body has gone from where it started: p ↦ R (p − start) + x, as a 4×4 (columns first). */
function poseOf(b: Body): Mat4 {
  const R = b.R;
  const t = sub(b.x, mv(R, b.start));
  return [R[0], R[3], R[6], 0, R[1], R[4], R[7], 0, R[2], R[5], R[8], 0, t[0], t[1], t[2], 1];
}
