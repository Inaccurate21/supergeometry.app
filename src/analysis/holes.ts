// The openings of a part a finger points into: a flat face with a hole in it (a tube's end ring, a rim round an open
// end, a plate with a hole). The rim itself may be half a millimetre wide - nobody can tap that - so a tap anywhere in
// the hole takes the face round it.

import type { BodyMesh } from "../kernel/protocol";

type V = [number, number, number];
type Mesh = Pick<BodyMesh, "id" | "positions" | "indices" | "faceGroups">;

interface Holed {
  face: number;
  n: V;
  o: V;
  /** The face's plane: two directions, and the outline of each hole in it. */
  u: V;
  v: V;
  holes: [number, number][][];
}

const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** A mesh's flat faces that have holes. */
export function holedFaces(m: Mesh): Holed[] {
  const P = m.positions, I = m.indices;
  const at = (i: number): V => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
  const out: Holed[] = [];
  const groups = new Map<number, { start: number; count: number }[]>();
  for (const g of m.faceGroups) (groups.get(g.face) ?? groups.set(g.face, []).get(g.face)!).push(g);
  for (const [face, gs] of groups) {
    let n: V | null = null;
    let o: V = [0, 0, 0];
    let flat = true;
    const tris: number[] = [];
    for (const g of gs)
      for (let t = g.start; t < g.start + g.count && flat; t += 3) {
        const [a, b, c] = [at(I[t]), at(I[t + 1]), at(I[t + 2])];
        const w = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
        const l = Math.hypot(...w);
        tris.push(I[t], I[t + 1], I[t + 2]);
        if (l < 1e-9) continue;
        const q: V = [w[0] / l, w[1] / l, w[2] / l];
        if (!n) ((n = q), (o = a));
        else if (dot(n, q) < 0.9999) flat = false;
      }
    if (!flat || !n) continue;
    // Its outline: sides that only one triangle has, chained end to end.
    const key = (i: number) => at(i).map((x) => Math.round(x * 1e4)).join(",");
    const where = new Map<string, V>();
    const sides = new Map<string, [string, string]>();
    for (let t = 0; t < tris.length; t += 3)
      for (let k = 0; k < 3; k++) {
        const a = key(tris[t + k]), b = key(tris[t + ((k + 1) % 3)]);
        if (a === b) continue;
        where.set(a, at(tris[t + k]));
        if (!sides.delete(`${b}|${a}`)) sides.set(`${a}|${b}`, [a, b]);
      }
    const next = new Map<string, string[]>();
    for (const [a, b] of sides.values()) (next.get(a) ?? next.set(a, []).get(a)!).push(b);
    const u: V = Math.abs(n[0]) < 0.9 ? cross(n, [1, 0, 0]) : cross(n, [0, 1, 0]);
    const lu = Math.hypot(...u);
    for (let k = 0; k < 3; k++) u[k] /= lu;
    const v = cross(n, u);
    const holes: [number, number][][] = [];
    for (const first of [...next.keys()]) {
      while (next.get(first)?.length) {
        const loop: [number, number][] = [];
        let p = first;
        for (let k = 0; k <= sides.size; k++) {
          const q = where.get(p)!;
          loop.push([dot(q, u), dot(q, v)]);
          const to = next.get(p)?.pop();
          if (to === undefined || to === first) break;
          p = to;
        }
        // (Round a face the outline goes left; round a hole right.)
        let area = 0;
        for (let i = 0; i < loop.length; i++) {
          const [a, b] = [loop[i], loop[(i + 1) % loop.length]];
          area += a[0] * b[1] - b[0] * a[1];
        }
        if (loop.length >= 3 && area < 0) holes.push(loop);
      }
    }
    if (holes.length) out.push({ face, n, o, u, v, holes });
  }
  return out;
}

const inside = (l: [number, number][], x: number, y: number): boolean => {
  let odd = false;
  for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > y !== l[j][1] > y && x < ((l[j][0] - l[i][0]) * (y - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) odd = !odd;
  return odd;
};

const kept = new WeakMap<object, Holed[]>();

/** A hole pointed into: the face round it; one of several in that face: which, and triangles over it. */
export interface HoleHit {
  body: string;
  face: number;
  hole?: number;
  shape?: { tris: number[]; normal: V };
}

/** The nearest face, turned to the eye, that a look from `o` along `d` goes through a hole of, nearer than `far`. */
export function holeUnder(meshes: readonly Mesh[], o: readonly number[], d: readonly number[], far = Infinity): HoleHit | null {
  let best: HoleHit | null = null;
  let near = far;
  for (const m of meshes) {
    let hs = kept.get(m.positions);
    if (!hs) kept.set(m.positions, (hs = holedFaces(m)));
    for (const h of hs) {
      const down = dot(h.n, d);
      if (down > -1e-3) continue;
      const t = (dot(h.n, h.o) - dot(h.n, o)) / down;
      if (!(t > 0 && t < near)) continue;
      const p = [o[0] + t * d[0], o[1] + t * d[1], o[2] + t * d[2]];
      const x = dot(p, h.u), y = dot(p, h.v);
      const k = h.holes.findIndex((l) => inside(l, x, y));
      if (k < 0) continue;
      near = t;
      best = { body: m.id, face: h.face };
      if (h.holes.length < 2) continue;
      // (Over it and a hair past its edge, turned as the face is.)
      const l = h.holes[k];
      const c = [0, 1].map((a) => l.reduce((q, w) => q + w[a], 0) / l.length);
      const z = dot(h.n, h.o);
      const up = (w: number[], by = 1.01): V => {
        const [a, b] = [c[0] + (w[0] - c[0]) * by, c[1] + (w[1] - c[1]) * by];
        return [0, 1, 2].map((i) => a * h.u[i] + b * h.v[i] + z * h.n[i]) as V;
      };
      const tris: number[] = [];
      for (let i = 0; i < l.length; i++) tris.push(...up(c), ...up(l[(i + 1) % l.length]), ...up(l[i]));
      best.hole = k;
      best.shape = { tris, normal: [...h.n] as V };
    }
  }
  return best;
}
