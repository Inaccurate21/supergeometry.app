// What a step being made adds or takes away, outlined: the lines of the body that are new with the step, and the
// lines that were there before it and are gone - found from the two bodies as they are drawn (the one before the
// tool was opened, the one its preview shows), with nothing asked of the kernel. Green where the body gained
// material, red where it lost some.
//
// A straight edge that only grew or shrank (a block's upright corners, with its top pulled up) is told apart along
// its line: only the stretch that is new, or gone, is drawn - not the whole corner.

import type { BodyMesh } from "../kernel/protocol";

export const ADDED = 0x4ade80;
export const REMOVED = 0xff5a5a;

/** The body's volume, from its triangles (0 for one that is not closed). */
export function meshVolume(m: BodyMesh): number {
  if (m.openEdges?.length) return 0;
  const p = m.positions;
  const ix = m.indices;
  let v = 0;
  for (let k = 0; k + 2 < ix.length; k += 3) {
    const [a, b, c] = [3 * ix[k], 3 * ix[k + 1], 3 * ix[k + 2]];
    v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return Math.abs(v) / 6;
}

const Q = (v: number) => Math.round(v * 1000);

/** A straight edge's line, as a key (the same for every edge along it), and where along it the edge runs. */
function lineOf(a: ArrayLike<number>, b: ArrayLike<number>): { key: string; t0: number; t1: number; d: number[]; o: number[] } | null {
  let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const L = Math.hypot(d[0], d[1], d[2]);
  if (!(L > 1e-9)) return null;
  d = d.map((x) => x / L);
  // (One way along it, whichever way the edge runs.)
  const lead = Math.abs(d[0]) > 1e-6 ? d[0] : Math.abs(d[1]) > 1e-6 ? d[1] : d[2];
  if (lead < 0) d = d.map((x) => -x);
  const ta = a[0] * d[0] + a[1] * d[1] + a[2] * d[2];
  const tb = b[0] * d[0] + b[1] * d[1] + b[2] * d[2];
  // The point of the line nearest the origin: the same for every edge on it.
  const o = [a[0] - d[0] * ta, a[1] - d[1] * ta, a[2] - d[2] * ta];
  return { key: `${d.map((x) => Math.round(x * 1e4)).join()}|${o.map(Q).join()}`, t0: Math.min(ta, tb), t1: Math.max(ta, tb), d, o };
}

/** The lines of `now` that `was` does not have, as pairs of points. */
function newLines(now: BodyMesh, was: BodyMesh | undefined): number[] {
  const out: number[] = [];
  const pieces = new Set<string>();
  const lines = new Map<string, [number, number][]>();
  // The round edges the body had: one of them that is there still - the same kind, ends, middle and length - is not
  // new, though it is drawn in other pieces (how finely a round edge is drawn goes by the body's size: a block
  // made longer had its far end's arcs, untouched, shown as new).
  const curved: BodyMesh["edges"] = [];
  const near = (a: ArrayLike<number>, b: ArrayLike<number>, tol: number) => Math.abs(a[0] - b[0]) <= tol && Math.abs(a[1] - b[1]) <= tol && Math.abs(a[2] - b[2]) <= tol;
  const hadCurve = (e: BodyMesh["edges"][number]): boolean => {
    const tol = 1e-4 * (1 + e.length);
    return curved.some((w) => w.type === e.type && Math.abs(w.length - e.length) <= tol && near(w.mid, e.mid, tol) && ((near(w.start, e.start, tol) && near(w.end, e.end, tol)) || (near(w.start, e.end, tol) && near(w.end, e.start, tol))));
  };
  if (was) {
    const e = was.edgePositions;
    for (let k = 0; k + 5 < e.length; k += 6) {
      const [a, b] = [`${Q(e[k])},${Q(e[k + 1])},${Q(e[k + 2])}`, `${Q(e[k + 3])},${Q(e[k + 4])},${Q(e[k + 5])}`];
      pieces.add(a < b ? `${a}|${b}` : `${b}|${a}`);
    }
    for (const edge of was.edges) {
      if (edge.type !== "LINE") {
        curved.push(edge);
        continue;
      }
      const l = lineOf(edge.start, edge.end);
      if (l) lines.set(l.key, [...(lines.get(l.key) ?? []), [l.t0, l.t1]]);
    }
  }
  const e = now.edgePositions;
  for (const g of now.edgeGroups) {
    const edge = now.edges[g.edge];
    const l = edge?.type === "LINE" ? lineOf(edge.start, edge.end) : null;
    if (l) {
      // What is left of it once every stretch the body had before is taken out.
      let left: [number, number][] = [[l.t0, l.t1]];
      for (const [a, b] of lines.get(l.key) ?? []) left = left.flatMap(([x, y]) => (b <= x + 1e-6 || a >= y - 1e-6 ? [[x, y]] : [...(a > x + 1e-6 ? [[x, a]] : []), ...(b < y - 1e-6 ? [[b, y]] : [])]) as [number, number][]);
      for (const [x, y] of left) if (y - x > 1e-4) out.push(l.o[0] + l.d[0] * x, l.o[1] + l.d[1] * x, l.o[2] + l.d[2] * x, l.o[0] + l.d[0] * y, l.o[1] + l.d[1] * y, l.o[2] + l.d[2] * y);
      continue;
    }
    if (edge && curved.length && hadCurve(edge)) continue;
    for (let j = g.start; j + 1 < g.start + g.count; j += 2) {
      const k = j * 3;
      const [a, b] = [`${Q(e[k])},${Q(e[k + 1])},${Q(e[k + 2])}`, `${Q(e[k + 3])},${Q(e[k + 4])},${Q(e[k + 5])}`];
      if (!pieces.has(a < b ? `${a}|${b}` : `${b}|${a}`)) out.push(e[k], e[k + 1], e[k + 2], e[k + 3], e[k + 4], e[k + 5]);
    }
  }
  return out;
}

/**
 * A body's triangles, with two tables that give the few of them a question is about: those a ray from a point can
 * meet (by where they lie, seen along the ray), and those near a point. (Every triangle was looked at for every
 * point asked about: a thread's outline, 2000 lines on a body of 4500 triangles, held the whole page still for
 * seconds each time its preview came - no turning the view, nothing.)
 */
interface Skin {
  tris: Float64Array;
  /** `span`: each triangle's reach seen along the ray (least u, most u, least v, most v), a little widened. */
  ray: { u0: number; v0: number; du: number; dv: number; n: number; cells: number[][]; span: Float64Array };
  /** `span`: each triangle's own box (least x, y, z, most x, y, z), a little widened. */
  box: { lo: number[]; d: number[]; n: number; cells: number[][]; span: Float64Array };
}

// The way every ray goes: one no face of a drawn part is likely to run along.
const RAY = [0.5377, 0.3141, 0.7823];
// Two ways square to it and to each other: where a point lies, seen along the ray.
const RAY_U = (() => {
  const L = Math.hypot(RAY[2], RAY[1]);
  return [0, RAY[2] / L, -RAY[1] / L];
})();
const RAY_V = (() => {
  const v = [RAY[1] * RAY_U[2] - RAY[2] * RAY_U[1], RAY[2] * RAY_U[0] - RAY[0] * RAY_U[2], RAY[0] * RAY_U[1] - RAY[1] * RAY_U[0]];
  const L = Math.hypot(v[0], v[1], v[2]);
  return v.map((x) => x / L);
})();

/** `pad`: how far outside a triangle a point may be and still be asked about it. */
function skinOf(m: BodyMesh | null, pad: number): Skin {
  const tris = m ? trianglesOf(m) : new Float64Array(0);
  const T = tris.length / 9;
  const none: Skin = { tris, ray: { u0: 0, v0: 0, du: 1, dv: 1, n: 0, cells: [], span: new Float64Array(0) }, box: { lo: [0, 0, 0], d: [1, 1, 1], n: 0, cells: [], span: new Float64Array(0) } };
  if (!T) return none;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity];
  const us = new Float64Array(T * 3);
  const vs = new Float64Array(T * 3);
  for (let k = 0, i = 0; k < tris.length; k += 3, i++) {
    const [x, y, z] = [tris[k], tris[k + 1], tris[k + 2]];
    if (x < lo[0]) lo[0] = x;
    if (y < lo[1]) lo[1] = y;
    if (z < lo[2]) lo[2] = z;
    if (x > hi[0]) hi[0] = x;
    if (y > hi[1]) hi[1] = y;
    if (z > hi[2]) hi[2] = z;
    const u = (us[i] = x * RAY_U[0] + y * RAY_U[1] + z * RAY_U[2]);
    const v = (vs[i] = x * RAY_V[0] + y * RAY_V[1] + z * RAY_V[2]);
    if (u < u0) u0 = u;
    if (u > u1) u1 = u;
    if (v < v0) v0 = v;
    if (v > v1) v1 = v;
  }
  if (![...lo, ...hi, u0, u1, v0, v1].every(Number.isFinite)) return none;
  const n2 = Math.max(1, Math.min(128, Math.ceil(Math.sqrt(T))));
  const n3 = Math.max(1, Math.min(24, Math.ceil(Math.cbrt(T))));
  const ray = { u0: u0 - pad, v0: v0 - pad, du: Math.max((u1 - u0 + 2 * pad) / n2, 1e-12), dv: Math.max((v1 - v0 + 2 * pad) / n2, 1e-12), n: n2, cells: Array.from({ length: n2 * n2 }, () => [] as number[]), span: new Float64Array(T * 4) };
  const box = { lo: lo.map((x) => x - pad), d: [0, 1, 2].map((a) => Math.max((hi[a] - lo[a] + 2 * pad) / n3, 1e-12)), n: n3, cells: Array.from({ length: n3 * n3 * n3 }, () => [] as number[]), span: new Float64Array(T * 6) };
  const at = (x: number, x0: number, d: number, n: number) => Math.max(0, Math.min(n - 1, Math.floor((x - x0) / d)));
  // (In the triangles' own order: each cell's list is in that order too, and what is found first is found first.)
  for (let t = 0; t < T; t++) {
    const [i, k] = [3 * t, 9 * t];
    const [ua, ub] = [Math.min(us[i], us[i + 1], us[i + 2]) - pad, Math.max(us[i], us[i + 1], us[i + 2]) + pad];
    const [va, vb] = [Math.min(vs[i], vs[i + 1], vs[i + 2]) - pad, Math.max(vs[i], vs[i + 1], vs[i + 2]) + pad];
    ray.span.set([ua, ub, va, vb], 4 * t);
    const [i0, i1, j0, j1] = [at(ua, ray.u0, ray.du, n2), at(ub, ray.u0, ray.du, n2), at(va, ray.v0, ray.dv, n2), at(vb, ray.v0, ray.dv, n2)];
    for (let a = i0; a <= i1; a++) for (let b = j0; b <= j1; b++) ray.cells[a * n2 + b].push(t);
    const least = [0, 1, 2].map((a) => Math.min(tris[k + a], tris[k + 3 + a], tris[k + 6 + a]) - pad);
    const most = [0, 1, 2].map((a) => Math.max(tris[k + a], tris[k + 3 + a], tris[k + 6 + a]) + pad);
    box.span.set([...least, ...most], 6 * t);
    const c0 = least.map((x, a) => at(x, box.lo[a], box.d[a], n3));
    const c1 = most.map((x, a) => at(x, box.lo[a], box.d[a], n3));
    for (let a = c0[0]; a <= c1[0]; a++) for (let b = c0[1]; b <= c1[1]; b++) for (let c = c0[2]; c <= c1[2]; c++) box.cells[(a * n3 + b) * n3 + c].push(t);
  }
  return { tris, ray, box };
}

/** Where a point is to a body, from its triangles: inside it, outside it, or on its skin (to `tol`). */
function sideOf(skin: Skin, p: number[], tol: number): "in" | "out" | "on" {
  // A ray from the point: in, where it leaves the body an odd number of times. (Only the triangles that lie where
  // the point does, seen along the ray, can be met.)
  const { tris, ray } = skin;
  const [p0, p1, p2] = [p[0], p[1], p[2]];
  const pu = p0 * RAY_U[0] + p1 * RAY_U[1] + p2 * RAY_U[2];
  const pv = p0 * RAY_V[0] + p1 * RAY_V[1] + p2 * RAY_V[2];
  const i = Math.floor((pu - ray.u0) / ray.du);
  const j = Math.floor((pv - ray.v0) / ray.dv);
  if (!(i >= 0 && i < ray.n && j >= 0 && j < ray.n)) return "out";
  const [d0, d1, d2] = [RAY[0], RAY[1], RAY[2]];
  const span = ray.span;
  const cell = ray.cells[i * ray.n + j];
  let hits = 0;
  // (Plain numbers all through: this runs some hundred thousand times for one outline.)
  for (let c = 0; c < cell.length; c++) {
    const t = cell[c];
    const s4 = 4 * t;
    if (pu < span[s4] || pu > span[s4 + 1] || pv < span[s4 + 2] || pv > span[s4 + 3]) continue;
    const k = 9 * t;
    const ax = tris[k];
    const ay = tris[k + 1];
    const az = tris[k + 2];
    const e1x = tris[k + 3] - ax;
    const e1y = tris[k + 4] - ay;
    const e1z = tris[k + 5] - az;
    const e2x = tris[k + 6] - ax;
    const e2y = tris[k + 7] - ay;
    const e2z = tris[k + 8] - az;
    const px = d1 * e2z - d2 * e2y;
    const py = d2 * e2x - d0 * e2z;
    const pz = d0 * e2y - d1 * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-14) continue;
    const tx = p0 - ax;
    const ty = p1 - ay;
    const tz = p2 - az;
    const u = (tx * px + ty * py + tz * pz) / det;
    if (u < -1e-9 || u > 1 + 1e-9) continue;
    const qx = ty * e1z - tz * e1y;
    const qy = tz * e1x - tx * e1z;
    const qz = tx * e1y - ty * e1x;
    const v = (d0 * qx + d1 * qy + d2 * qz) / det;
    if (v < -1e-9 || u + v > 1 + 1e-9) continue;
    const along = (e2x * qx + e2y * qy + e2z * qz) / det;
    if (Math.abs(along) <= tol) return "on";
    if (along > 0) hits++;
  }
  return hits % 2 ? "in" : "out";
}

function trianglesOf(m: BodyMesh): Float64Array {
  const out = new Float64Array(m.indices.length * 3);
  for (let k = 0; k < m.indices.length; k++) {
    const v = 3 * m.indices[k];
    out[3 * k] = m.positions[v];
    out[3 * k + 1] = m.positions[v + 1];
    out[3 * k + 2] = m.positions[v + 2];
  }
  return out;
}

/**
 * A point on a body's skin, stepped a little way into each of the body's own triangles it lies on: where those
 * steps come to, to another body. (A line that lies on the other body's skin is neither in it nor out of it - the
 * faces beside the line say which: a boss's foot on a plate's top has the boss's wall beside it, outside the
 * plate; a pocket's rim has the pocket's wall, inside it.)
 */
function besideOf(mine: Skin, other: Skin, p: number[], tol: number): "in" | "out" | "on" {
  let found: "in" | "out" | "on" = "on";
  // (Only the triangles near the point can have it on them.)
  const { tris: own, box } = mine;
  const c = [0, 1, 2].map((a) => Math.floor((p[a] - box.lo[a]) / box.d[a]));
  if (!c.every((x) => x >= 0 && x < box.n)) return found;
  const span = box.span;
  for (const t of box.cells[(c[0] * box.n + c[1]) * box.n + c[2]]) {
    const s6 = 6 * t;
    if (p[0] < span[s6] || p[1] < span[s6 + 1] || p[2] < span[s6 + 2] || p[0] > span[s6 + 3] || p[1] > span[s6 + 4] || p[2] > span[s6 + 5]) continue;
    const k = 9 * t;
    const a = [own[k], own[k + 1], own[k + 2]];
    const e1 = [own[k + 3] - a[0], own[k + 4] - a[1], own[k + 5] - a[2]];
    const e2 = [own[k + 6] - a[0], own[k + 7] - a[1], own[k + 8] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const nn = Math.hypot(n[0], n[1], n[2]);
    if (nn < 1e-14) continue;
    const w = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    if (Math.abs(w[0] * n[0] + w[1] * n[1] + w[2] * n[2]) / nn > tol) continue;
    // (Where in the triangle: its two sides' shares.)
    const [d11, d12, d22] = [e1[0] * e1[0] + e1[1] * e1[1] + e1[2] * e1[2], e1[0] * e2[0] + e1[1] * e2[1] + e1[2] * e2[2], e2[0] * e2[0] + e2[1] * e2[1] + e2[2] * e2[2]];
    const [w1, w2] = [w[0] * e1[0] + w[1] * e1[1] + w[2] * e1[2], w[0] * e2[0] + w[1] * e2[1] + w[2] * e2[2]];
    const det = d11 * d22 - d12 * d12;
    const [u, v] = [(d22 * w1 - d12 * w2) / det, (d11 * w2 - d12 * w1) / det];
    if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
    // A step from the point towards the triangle's middle: far enough to be off the line, near enough to be beside it.
    const mid = [a[0] + (e1[0] + e2[0]) / 3, a[1] + (e1[1] + e2[1]) / 3, a[2] + (e1[2] + e2[2]) / 3];
    const to = [mid[0] - p[0], mid[1] - p[1], mid[2] - p[2]];
    const L = Math.hypot(to[0], to[1], to[2]);
    if (L < tol * 4) continue;
    const step = Math.min(L * 0.5, tol * 200);
    const side = sideOf(other, [p[0] + (to[0] / L) * step, p[1] + (to[1] / L) * step, p[2] + (to[2] / L) * step], tol);
    if (side !== "on") {
      // (Both sides found, one each way: a line where the two skins cross - by the first.)
      if (found === "on") found = side;
    }
  }
  return found;
}

/**
 * The change from `was` (the body before the step; none: the step made the body) to `now`: the lines to draw where
 * material was added, and those where it was taken away - or null where nothing of the kind changed. `old`: those
 * of them that are the body's lines as it was (gone with the step), for a tool that draws the shape before it in a
 * colour of its own.
 *
 * Each line is told by where it lies: one the body has now, outside the body as it was, is at material added -
 * inside it, at material taken away; one the body had and has no more, inside the body as it is now, was covered
 * by material added - outside it, was taken away. So a step that does both at once (a face tilted about its
 * middle: one half out of the body, the other into it) is drawn in both colours, parted where the face turns. A
 * straight line that crosses from the one into the other is cut there. A line on the other body's skin goes by the
 * faces beside it (see besideOf).
 */
export function bodyChange(was: BodyMesh | undefined, now: BodyMesh): { added: number[]; removed: number[]; old: { added: number[]; removed: number[] } } | null {
  if (now.edgePositions.length / 6 > 120_000 || (was && was.edgePositions.length / 6 > 120_000)) return null;
  const [v0, v1] = [was ? meshVolume(was) : 0, meshVolume(now)];
  const fresh = newLines(now, was);
  const gone = was ? newLines(was, now) : [];
  if (!fresh.length && !gone.length) return null;
  const same = Math.abs(v1 - v0) <= 1e-6 * Math.max(v0, v1, 1e-9);
  // (The same volume, and not a line of it where it was: a body moved - nothing added, nothing taken away.)
  if (same && was && gone.length >= was.edgePositions.length) return null;
  const [added, removed, oldAdded, oldRemoved]: number[][] = [[], [], [], []];
  if (!was) return { added: fresh, removed, old: { added: oldAdded, removed: oldRemoved } };
  const grew = v1 >= v0;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const m of [was, now]) for (let k = 0; k < m.positions.length; k++) [lo[k % 3], hi[k % 3]] = [Math.min(lo[k % 3], m.positions[k]), Math.max(hi[k % 3], m.positions[k])];
  const tol = 1e-5 * (Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1);
  // (Too much to tell line by line - a body of very many triangles: by the whole, as one colour.)
  const work = (fresh.length + gone.length) / 6;
  const cheap = work * (was.indices.length + now.indices.length) > 6e7;
  // (A point a few `tol` off a triangle is still asked about it: on it to `tol`, or a hair past its sides.)
  const [trisWas, trisNow] = cheap ? [skinOf(null, 0), skinOf(null, 0)] : [skinOf(was, 4 * tol), skinOf(now, 4 * tol)];
  const sort = (segs: number[], own: Skin, other: Skin, inIs: number[], outIs: number[], whole: number[]) => {
    if (cheap) return void whole.push(...segs);
    const N = work * other.tris.length > 4e7 ? 1 : 12;
    const at = (k: number, t: number) => [segs[k] + (segs[k + 3] - segs[k]) * t, segs[k + 1] + (segs[k + 4] - segs[k + 1]) * t, segs[k + 2] + (segs[k + 5] - segs[k + 2]) * t];
    const where = (k: number, t: number): "in" | "out" | "on" => {
      const p = at(k, t);
      const side = sideOf(other, p, tol);
      return side === "on" ? besideOf(own, other, p, tol) : side;
    };
    const put = (k: number, a: number, b: number, side: "in" | "out" | "on") => {
      if (b - a < 1e-9) return;
      (side === "in" ? inIs : side === "out" ? outIs : whole).push(...at(k, a), ...at(k, b));
    };
    for (let k = 0; k + 5 < segs.length; k += 6) {
      // The line in pieces, each told at its middle; where two pieces next to each other differ, the place between
      // them where it changes is found (halving) and the line cut there.
      let from = 0;
      let last = where(k, 0.5 / N);
      for (let i = 1; i <= N; i++) {
        const next = i < N ? where(k, (i + 0.5) / N) : null;
        if (next === last) continue;
        let cut = i / N;
        if (next && next !== "on" && last !== "on") {
          let [a, b] = [(i - 0.5) / N, (i + 0.5) / N];
          for (let n = 0; n < 12; n++) {
            const mid = (a + b) / 2;
            if (where(k, mid) === last) a = mid;
            else b = mid;
          }
          cut = (a + b) / 2;
        }
        put(k, from, next ? cut : 1, last);
        from = cut;
        if (next) last = next;
      }
    }
  };
  // What the body has now: outside the old one, added; inside it, taken away.
  sort(fresh, trisNow, trisWas, removed, added, grew ? added : removed);
  // What it had: inside the new one, covered by what was added; outside it, taken away.
  sort(gone, trisWas, trisNow, oldAdded, oldRemoved, grew ? oldAdded : oldRemoved);
  return added.length || removed.length || oldAdded.length || oldRemoved.length ? { added, removed, old: { added: oldAdded, removed: oldRemoved } } : null;
}

/**
 * A step that changes about the whole body (a body that is new, copied, threaded, made another size): its outline
 * marks no place on it, and only hides the shape under its dashes - a tool leaves it undrawn. About all of the new
 * body's lines are new with the step, and about all of the old body's lines are gone with it: both. (The old body's
 * lines were added to the new one's and held against the new body's alone: a cube's top pulled up past twice its
 * height, a block cut down by a third or a plate cut in half lost their outline in the middle of the drag, though
 * the rest of the body stood as it was.)
 */
export function coversAll(c: { added: number[]; removed: number[]; old: { added: number[]; removed: number[] } }, now: BodyMesh, was?: BodyMesh): boolean {
  const long = (s: ArrayLike<number>) => {
    let L = 0;
    for (let k = 0; k + 5 < s.length; k += 6) L += Math.hypot(s[k + 3] - s[k], s[k + 4] - s[k + 1], s[k + 5] - s[k + 2]);
    return L;
  };
  if (long(c.added) + long(c.removed) < 0.8 * long(now.edgePositions)) return false;
  return !was || long(c.old.added) + long(c.old.removed) >= 0.8 * long(was.edgePositions);
}

/** The colour a tool draws the shape as it was in, where it tells it apart from what is added and taken away. */
export const BEFORE = 0xf2f4f8;
