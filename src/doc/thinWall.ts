// The thinnest wall of a part, from its triangles: from places all over its skin, straight in to where the skin is
// met again. Only between two faces that run along each other: towards a sharp edge everything gets thin, and that is
// no wall.

import type { Vec3 } from "./types";
import type { Tris } from "./printPose";

export interface Wall {
  /** mm */
  thick: number;
  /** On the skin, where it is that thin. */
  at: Vec3;
}

/** The thinnest wall found. Null: none (nothing closed, or no two faces across from each other). */
export function thinnestWall(m: Tris, places = 6000): Wall | null {
  const n = Math.floor(m.indices.length / 3);
  if (!n) return null;
  const P = m.positions;
  // Each triangle: a corner, two sides, the way it faces, its area.
  const T = new Float64Array(n * 13);
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  let total = 0;
  for (let t = 0; t < n; t++) {
    const [a, b, c] = [3 * m.indices[3 * t], 3 * m.indices[3 * t + 1], 3 * m.indices[3 * t + 2]];
    const o = 13 * t;
    for (let k = 0; k < 3; k++) {
      T[o + k] = P[a + k];
      T[o + 3 + k] = P[b + k] - P[a + k];
      T[o + 6 + k] = P[c + k] - P[a + k];
      lo[k] = Math.min(lo[k], P[a + k], P[b + k], P[c + k]);
      hi[k] = Math.max(hi[k], P[a + k], P[b + k], P[c + k]);
    }
    const nx = T[o + 4] * T[o + 8] - T[o + 5] * T[o + 7];
    const ny = T[o + 5] * T[o + 6] - T[o + 3] * T[o + 8];
    const nz = T[o + 3] * T[o + 7] - T[o + 4] * T[o + 6];
    const l = Math.hypot(nx, ny, nz);
    if (l > 1e-14) ((T[o + 9] = nx / l), (T[o + 10] = ny / l), (T[o + 11] = nz / l));
    T[o + 12] = l / 2;
    total += l / 2;
  }
  const size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  if (!(size > 0) || !(total > 0)) return null;
  // The triangles by the cells of a grid their boxes touch.
  const cells = Math.max(1, Math.min(48, Math.round(Math.cbrt(n) * 1.5)));
  const step = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / cells + 1e-9;
  const D = [0, 1, 2].map((k) => Math.floor((hi[k] - lo[k]) / step) + 1);
  const cell = (k: number, v: number) => Math.min(D[k] - 1, Math.max(0, Math.floor((v - lo[k]) / step)));
  const grid: number[][] = Array.from({ length: D[0] * D[1] * D[2] }, () => []);
  for (let t = 0; t < n; t++) {
    const o = 13 * t;
    const box = [0, 1, 2].map((k) => {
      const [a, b, c] = [T[o + k], T[o + k] + T[o + 3 + k], T[o + k] + T[o + 6 + k]];
      return [cell(k, Math.min(a, b, c) - 1e-6), cell(k, Math.max(a, b, c) + 1e-6)];
    });
    for (let x = box[0][0]; x <= box[0][1]; x++) for (let y = box[1][0]; y <= box[1][1]; y++) for (let z = box[2][0]; z <= box[2][1]; z++) grid[(z * D[1] + y) * D[0] + x].push(t);
  }
  const seen = new Int32Array(n).fill(-1);
  let ray = 0;
  /** From `p` along `d`, the first triangle met further than a hair: how far, and which. */
  const hit = (p: number[], d: number[], from: number, most: number): { far: number; t: number } | null => {
    ray++;
    const at = [0, 1, 2].map((k) => cell(k, p[k]));
    const go = d.map((v) => (v > 0 ? 1 : -1));
    const next = [0, 1, 2].map((k) => (Math.abs(d[k]) < 1e-12 ? Infinity : (lo[k] + (at[k] + (go[k] > 0 ? 1 : 0)) * step - p[k]) / d[k]));
    const each = d.map((v) => (Math.abs(v) < 1e-12 ? Infinity : step / Math.abs(v)));
    let best = most;
    let which = -1;
    for (;;) {
      for (const t of grid[(at[2] * D[1] + at[1]) * D[0] + at[0]]) {
        if (seen[t] === ray || t === from) continue;
        seen[t] = ray;
        const o = 13 * t;
        const facing = T[o + 9] * d[0] + T[o + 10] * d[1] + T[o + 11] * d[2];
        if (facing <= 1e-9) continue;
        const w = [p[0] - T[o], p[1] - T[o + 1], p[2] - T[o + 2]];
        const far = -(w[0] * T[o + 9] + w[1] * T[o + 10] + w[2] * T[o + 11]) / facing;
        if (!(far > size * 1e-7) || far >= best) continue;
        // Inside the triangle?
        const q = [w[0] + d[0] * far, w[1] + d[1] * far, w[2] + d[2] * far];
        const [ux, uy, uz, vx, vy, vz] = [T[o + 3], T[o + 4], T[o + 5], T[o + 6], T[o + 7], T[o + 8]];
        const uu = ux * ux + uy * uy + uz * uz, vv = vx * vx + vy * vy + vz * vz, uv = ux * vx + uy * vy + uz * vz;
        const qu = q[0] * ux + q[1] * uy + q[2] * uz, qv = q[0] * vx + q[1] * vy + q[2] * vz;
        const det = uu * vv - uv * uv;
        const s = (qu * vv - qv * uv) / det, r = (qv * uu - qu * uv) / det;
        if (s < -1e-6 || r < -1e-6 || s + r > 1 + 1e-6) continue;
        best = far;
        which = t;
      }
      const k = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2;
      if (next[k] >= best || !Number.isFinite(next[k])) break;
      at[k] += go[k];
      if (at[k] < 0 || at[k] >= D[k]) break;
      next[k] += each[k];
    }
    return which < 0 ? null : { far: best, t: which };
  };
  let thin: Wall | null = null;
  // Places spread by area: a few in every big triangle, one in every so many of the small ones.
  const every = total / places;
  let owed = every / 2;
  for (let t = 0; t < n; t++) {
    const o = 13 * t;
    owed += T[o + 12];
    const count = Math.min(200, Math.floor(owed / every));
    if (!count) continue;
    owed -= count * every;
    owed = Math.min(owed, every);
    for (let i = 0; i < count; i++) {
      // (Spread evenly over the triangle, the same each time.)
      let s = (0.5 + (i + 1) * 0.7548776662466927) % 1;
      let r = (0.5 + (i + 1) * 0.5698402909980532) % 1;
      if (s + r > 1) ((s = 1 - s), (r = 1 - r));
      const p = [0, 1, 2].map((k) => T[o + k] + s * T[o + 3 + k] + r * T[o + 6 + k]);
      const d = [-T[o + 9], -T[o + 10], -T[o + 11]];
      const h = hit(p, d, t, thin ? thin.thick : size * 2);
      if (!h) continue;
      const f = 13 * h.t;
      if (T[f + 9] * d[0] + T[f + 10] * d[1] + T[f + 11] * d[2] < 0.966) continue;
      thin = { thick: h.far, at: p as Vec3 };
    }
  }
  return thin;
}
