// Which way up a part prints best: least hanging in the air, enough of it on the bed, not needlessly tall. Judged from
// its shape alone (its triangles), for its six sides and the flat faces it could lie on. And parts laid out on the bed,
// each that way up, for the print file only - the model stays as it is.

import type { Vec3 } from "./types";

export interface Tris {
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
}

/** Row by row: where a point goes (x, y, z) - a turn. */
export type Turn = [Vec3, Vec3, Vec3];

export interface Pose {
  /** Which way of the model lies on the bed. */
  down: Vec3;
  turn: Turn;
  /** mm2 on the bed. */
  contact: number;
  /** About how much support it takes (mm3): the space under what hangs over further than the printer builds. */
  support: number;
  height: number;
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const DOWN: Vec3 = [0, 0, -1];

/** The shortest turn that brings `d` straight down. */
export function turnDown(d: Vec3): Turn {
  const c = dot(d, DOWN);
  if (c > 1 - 1e-12) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  // (Upside down: half a turn about X.)
  if (c < -1 + 1e-12) return [[1, 0, 0], [0, -1, 0], [0, 0, -1]];
  const v = cross(d, DOWN);
  const k = 1 / (1 + c);
  const [x, y, z] = v;
  return [
    [c + x * x * k, x * y * k - z, x * z * k + y],
    [x * y * k + z, c + y * y * k, y * z * k - x],
    [x * z * k - y, y * z * k + x, c + z * z * k],
  ];
}

export const turned = (t: Turn, p: Vec3): Vec3 => [dot(t[0], p), dot(t[1], p), dot(t[2], p)];

interface Tri {
  n: Vec3;
  area: number;
  mid: Vec3;
  p: [Vec3, Vec3, Vec3];
}

function trisOf(m: Tris): Tri[] {
  const at = (i: number): Vec3 => [m.positions[3 * i], m.positions[3 * i + 1], m.positions[3 * i + 2]];
  const out: Tri[] = [];
  for (let t = 0; t + 2 < m.indices.length; t += 3) {
    const p: [Vec3, Vec3, Vec3] = [at(m.indices[t]), at(m.indices[t + 1]), at(m.indices[t + 2])];
    const c = cross([p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]]);
    const l = Math.hypot(...c);
    if (!(l > 1e-12)) continue;
    out.push({ n: [c[0] / l, c[1] / l, c[2] / l], area: l / 2, mid: [0, 1, 2].map((a) => (p[0][a] + p[1][a] + p[2][a]) / 3) as Vec3, p });
  }
  return out;
}

function poseOf(tris: Tri[], down: Vec3, lean: number): Pose {
  let lo = -Infinity;
  let hi = Infinity;
  for (const t of tris)
    for (const q of t.p) {
      const d = dot(q, down);
      if (d > lo) lo = d;
      if (d < hi) hi = d;
    }
  let contact = 0;
  let support = 0;
  for (const t of tris) {
    const face = dot(t.n, down);
    const above = lo - dot(t.mid, down);
    if (face > 0.999 && above < 0.05) contact += t.area;
    // (A hair past the limit counts: a chamfer at exactly 45 degrees prints.)
    else if (face > lean + 1e-3) support += t.area * face * above;
  }
  return { down, turn: turnDown(down), contact, support, height: lo - hi };
}

/**
 * The part as it stands, and the best way up. `angle`: how far from upright the printer builds without support, in
 * degrees (Display's Overhang check has it). The part as it stands wins unless another way is clearly better.
 */
export function bestPose(m: Tris, angle = 45): { now: Pose; best: Pose; better: boolean } | null {
  const tris = trisOf(m);
  if (!tris.length) return null;
  const lean = Math.sin((Math.min(89, Math.max(0, angle)) * Math.PI) / 180);
  // The ways its flat faces look, the ones with most area first; and the six sides.
  const ways = new Map<string, { n: Vec3; area: number }>();
  for (const t of tris) {
    const key = t.n.map((x) => Math.round(x * 500)).join();
    const w = ways.get(key);
    if (w) w.area += t.area;
    else ways.set(key, { n: t.n, area: t.area });
  }
  const flat = [...ways.values()].sort((a, b) => b.area - a.area).slice(0, 16).map((w) => w.n);
  const sides: Vec3[] = [DOWN, [0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]];
  const tried = [...sides];
  for (const n of flat) if (!tried.some((s) => dot(s, n) > 0.9999)) tried.push(n);
  const poses = tried.map((d) => poseOf(tris, d, lean));
  let volume = 0;
  for (const t of tris) volume += (dot(t.n, t.mid) * t.area) / 3;
  volume = Math.max(Math.abs(volume), 1e-9);
  const tall = Math.max(...poses.map((p) => p.height));
  const most = Math.max(...poses.map((p) => p.contact), 1e-9);
  // Support first; then something to stand on (nothing flat on the bed: it rolls away or comes loose); then height.
  const cost = (p: Pose) => Math.min(3, p.support / volume) + 0.35 * (1 - Math.min(1, p.contact / (0.5 * most))) + (p.contact < 1 ? 0.5 : 0) + 0.15 * (p.height / tall);
  const now = poses[0];
  let best = now;
  for (const p of poses) if (cost(p) < cost(best) - 1e-9) best = p;
  const better = best !== now && cost(now) - cost(best) > 0.12;
  return { now, best: better ? best : now, better };
}

/** Parts turned and set down side by side, `gap` apart: where each goes (its turn, then its move). */
export function laidOut(parts: { mesh: Tris; turn: Turn }[], gap = 5): { turn: Turn; move: Vec3 }[] {
  const boxes = parts.map(({ mesh, turn }) => {
    const lo: Vec3 = [Infinity, Infinity, Infinity];
    const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i + 2 < mesh.positions.length; i += 3) {
      const q = turned(turn, [mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]]);
      for (let a = 0; a < 3; a++) {
        if (q[a] < lo[a]) lo[a] = q[a];
        if (q[a] > hi[a]) hi[a] = q[a];
      }
    }
    return { lo, w: hi[0] - lo[0], d: hi[1] - lo[1] };
  });
  // In rows about as long as the whole is deep, the deepest first.
  const area = boxes.reduce((s, b) => s + (b.w + gap) * (b.d + gap), 0);
  const wide = Math.max(Math.sqrt(area) * 1.1, ...boxes.map((b) => b.w));
  const order = boxes.map((_, i) => i).sort((i, k) => boxes[k].d - boxes[i].d || i - k);
  const out: { turn: Turn; move: Vec3 }[] = [];
  let [x, y, row] = [0, 0, 0];
  for (const i of order) {
    const b = boxes[i];
    if (x > 0 && x + b.w > wide + 1e-9) ((x = 0), (y += row + gap), (row = 0));
    out[i] = { turn: parts[i].turn, move: [x - b.lo[0], y - b.lo[1], -b.lo[2]] };
    x += b.w + gap;
    row = Math.max(row, b.d);
  }
  return out;
}
