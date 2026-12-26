// How a part bends under a load, and where it is strained most: an estimate. The part is cut into a grid of small
// blocks (a block only partly inside counts for that part of it), each bends as elastic material does, and the balance
// of them all is solved. The blocks are the eight-cornered ones of the textbooks with the extra bending modes of
// Wilson and Taylor, which bend right even one block thick. Nothing here knows of screws, glue, heat, knocks or years.

import type { Vec3 } from "../doc/types";

export interface StrengthInput {
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
  /** Triangles (their numbers) of the faces that are held still. */
  held: number[];
  /** Triangles of the faces that are pushed, and the whole force on them (N). */
  pushed: number[];
  force: Vec3;
  /** Instead of the faces pushed: patches (triangles, 9 numbers each), each with a force of its own (a body pressing: press.ts). */
  loads?: { tris: ArrayLike<number>; force: Vec3; at?: Vec3 }[];
  /** Stiffness (MPa) and how much it narrows when stretched. */
  young: number;
  poisson?: number;
  /** Printed hollow: walls this thick (mm) and the inside filled this much (0 to 1). Missing: solid. */
  shell?: { wall: number; infill: number };
  /** About how many blocks to cut it into. */
  blocks?: number;
}

export interface StrengthResult {
  /** For each vertex of the mesh: how far it moves (mm), three numbers. */
  moved: Float32Array;
  /** For each vertex: the strain on the material there (von Mises, MPa), and the pull across the layers (MPa, 0 where pressed). */
  stress: Float32Array;
  layers: Float32Array;
  most: { moved: number; stress: number; at: Vec3; layers: number; layersAt: Vec3 };
  blocks: number;
  /** Blocks across the thinnest way: fewer than two, and the answer is rough. */
  rounds: number;
  /** What the loads do as it gives (each force times how far its place goes, N·mm): how stiff it is where it is pressed. */
  work: number;
  /** Worked out as thin walls this thick (thin.ts), not as blocks. */
  wall?: number;
}

const DOF = 24;

/** A block's stiffness for a material of stiffness 1, and what gives the stress at its corners. */
export function blockOf(h: Vec3, nu: number): { K: Float64Array; S: Float64Array } {
  const c = 1 / ((1 + nu) * (1 - 2 * nu));
  const D = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, k) => (i < 3 && k < 3 ? (i === k ? 1 - nu : nu) * c : i === k ? ((1 - 2 * nu) / 2) * c : 0)));
  const corner = Array.from({ length: 8 }, (_, i) => [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]);
  /** Strain (xx yy zz xy yz zx) from the 24 corner moves and the 9 bending modes, at a place in the block. */
  const B = (p: number[]): number[][] => {
    const b = Array.from({ length: 6 }, () => new Array(33).fill(0));
    const put = (col: number, d: number[]) => {
      b[0][col] = d[0];
      b[1][col + 1] = d[1];
      b[2][col + 2] = d[2];
      ((b[3][col] = d[1]), (b[3][col + 1] = d[0]));
      ((b[4][col + 1] = d[2]), (b[4][col + 2] = d[1]));
      ((b[5][col] = d[2]), (b[5][col + 2] = d[0]));
    };
    corner.forEach((s, i) => put(3 * i, [0, 1, 2].map((a) => (s[a] * [0, 1, 2].reduce((m, k) => (k === a ? m : m * (1 + s[k] * p[k])), 1)) / 8 / (h[a] / 2))));
    // 1 - x^2 and its like: zero at every corner.
    for (let a = 0; a < 3; a++) put(24 + 3 * a, [0, 1, 2].map((k) => (k === a ? (-2 * p[a]) / (h[a] / 2) : 0)));
    return b;
  };
  const full = Array.from({ length: 33 }, () => new Float64Array(33));
  const g = 1 / Math.sqrt(3);
  const vol = (h[0] * h[1] * h[2]) / 8;
  for (const s of corner) {
    const b = B(s.map((x) => x * g));
    const db = D.map((row) => Array.from({ length: 33 }, (_, k) => row.reduce((m, d, j) => m + d * b[j][k], 0)));
    for (let i = 0; i < 33; i++) for (let k = 0; k < 33; k++) for (let j = 0; j < 6; j++) full[i][k] += b[j][i] * db[j][k] * vol;
  }
  // The bending modes are the block's own: solved for within it.
  const A = Array.from({ length: 9 }, (_, i) => Array.from({ length: 9 + 24 }, (_, k) => (k < 9 ? full[24 + i][24 + k] : full[24 + i][k - 9])));
  for (let i = 0; i < 9; i++) {
    let p = i;
    for (let r = i + 1; r < 9; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]];
    const d = A[i][i];
    for (let k = i; k < 33; k++) A[i][k] /= d;
    for (let r = 0; r < 9; r++) if (r !== i && A[r][i]) for (let f = A[r][i], k = i; k < 33; k++) A[r][k] -= f * A[i][k];
  }
  const K = new Float64Array(DOF * DOF);
  for (let i = 0; i < DOF; i++)
    for (let k = 0; k < DOF; k++) {
      let v = full[i][k];
      for (let m = 0; m < 9; m++) v -= full[i][24 + m] * A[m][9 + k];
      K[i * DOF + k] = v;
    }
  // Stress at each corner from the corner moves: 8 x 6 x 24.
  const S = new Float64Array(8 * 6 * DOF);
  corner.forEach((s, q) => {
    const b = B(s);
    for (let k = 0; k < DOF; k++) {
      const e = [0, 1, 2, 3, 4, 5].map((j) => {
        let v = b[j][k];
        for (let m = 0; m < 9; m++) v -= b[j][24 + m] * A[m][9 + k];
        return v;
      });
      for (let j = 0; j < 6; j++) S[(q * 6 + j) * DOF + k] = D[j].reduce((m, d, i) => m + d * e[i], 0);
    }
  });
  return { K, S };
}

export class StrengthError extends Error {}

export function solveStrength(o: StrengthInput, tick?: (part: number) => void): StrengthResult {
  const { positions: P, indices: X } = o;
  const nu = o.poisson ?? 0.35;
  const tris = X.length / 3;
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let a = 0; a < 3; a++) ((lo[a] = Math.min(lo[a], P[i + a])), (hi[a] = Math.max(hi[a], P[i + a])));
  const size = [0, 1, 2].map((a) => hi[a] - lo[a]);
  if (!size.every((s) => s > 1e-6)) throw new StrengthError("There is no solid body to work on");
  let volume = 0;
  for (let t = 0; t < tris; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => 3 * X[3 * t + k]);
    volume += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6;
  }
  volume = Math.abs(volume);
  if (!(volume > 1e-9)) throw new StrengthError("There is no solid body to work on");
  // The grid: whole blocks along each side of the body's box, so flat sides fall on it.
  const want = Math.cbrt(volume / (o.blocks ?? 24000));
  const N = size.map((s) => Math.max(1, Math.min(400, Math.round(s / want))));
  const h = size.map((s, a) => s / N[a]) as Vec3;
  const [nx, ny, nz] = N;
  // How much of each block is inside: upright lines through it, 3 x 3 of them, and how far each runs inside.
  const fill = new Float32Array(nx * ny * nz);
  {
    const SUB = 3;
    const [mx, my] = [nx * SUB, ny * SUB];
    const lines: number[][] = Array.from({ length: mx * my }, () => []);
    const [dx, dy] = [size[0] / mx, size[1] / my];
    // (A hair off the middle: a line right along an edge of two triangles would count twice or not at all.)
    const [ox, oy] = [lo[0] + dx * 0.4987, lo[1] + dy * 0.5019];
    for (let t = 0; t < tris; t++) {
      const [a, b, c] = [0, 1, 2].map((k) => 3 * X[3 * t + k]);
      const [ax, ay, bx, by, cx, cy] = [P[a], P[a + 1], P[b], P[b + 1], P[c], P[c + 1]];
      const det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (Math.abs(det) < 1e-14) continue;
      const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - ox) / dx)), i1 = Math.min(mx - 1, Math.floor((Math.max(ax, bx, cx) - ox) / dx));
      const k0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - oy) / dy)), k1 = Math.min(my - 1, Math.floor((Math.max(ay, by, cy) - oy) / dy));
      for (let k = k0; k <= k1; k++)
        for (let i = i0; i <= i1; i++) {
          const [px, py] = [ox + i * dx - ax, oy + k * dy - ay];
          const s = (px * (cy - ay) - py * (cx - ax)) / det;
          const r = (py * (bx - ax) - px * (by - ay)) / det;
          if (s < 0 || r < 0 || s + r > 1) continue;
          lines[k * mx + i].push(P[a + 2] + s * (P[b + 2] - P[a + 2]) + r * (P[c + 2] - P[a + 2]));
        }
    }
    for (let k = 0; k < my; k++)
      for (let i = 0; i < mx; i++) {
        const z = lines[k * mx + i].sort((u, v) => u - v);
        for (let q = 0; q + 1 < z.length; q += 2) {
          const [z0, z1] = [(z[q] - lo[2]) / h[2], (z[q + 1] - lo[2]) / h[2]];
          for (let b = Math.max(0, Math.floor(z0)); b < Math.min(nz, Math.ceil(z1)); b++) {
            const part = Math.min(z1, b + 1) - Math.max(z0, b);
            if (part > 0) fill[(b * ny + Math.floor(k / SUB)) * nx + Math.floor(i / SUB)] += part / (SUB * SUB);
          }
        }
      }
  }
  const at = (i: number, k: number, z: number) => (z * ny + k) * nx + i;
  // The blocks that count, their corners, and how stiff each is.
  const LEAST = 0.08;
  const blocks: number[] = [];
  for (let e = 0; e < fill.length; e++) if (fill[e] >= LEAST) blocks.push(e);
  if (!blocks.length) throw new StrengthError("The part is too thin to work out");
  const stiff = new Float64Array(blocks.length);
  if (o.shell) {
    // How deep each block lies under the skin, in blocks, layer by layer.
    const deep = new Int16Array(fill.length).fill(-1);
    let front: number[] = [];
    const inside = (i: number, k: number, z: number) => i >= 0 && k >= 0 && z >= 0 && i < nx && k < ny && z < nz && fill[at(i, k, z)] >= 0.5;
    const near = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    for (const e of blocks) {
      const [i, k, z] = [e % nx, Math.floor(e / nx) % ny, Math.floor(e / (nx * ny))];
      if (fill[e] < 0.999 || near.some(([a, b, c]) => !inside(i + a, k + b, z + c))) ((deep[e] = 0), front.push(e));
    }
    for (let d = 1; front.length; d++) {
      const next: number[] = [];
      for (const e of front) {
        const [i, k, z] = [e % nx, Math.floor(e / nx) % ny, Math.floor(e / (nx * ny))];
        for (const [a, b, c] of near) if (inside(i + a, k + b, z + c) && deep[at(i + a, k + b, z + c)] < 0) ((deep[at(i + a, k + b, z + c)] = d), next.push(at(i + a, k + b, z + c)));
      }
      front = next;
    }
    const step = Math.cbrt(h[0] * h[1] * h[2]);
    // (Infill of a density p is about p to the 1.5 as stiff as solid.)
    const soft = Math.max(0.01, Math.min(1, o.shell.infill)) ** 1.5;
    blocks.forEach((e, n) => {
      const wall = Math.min(1, Math.max(0, (o.shell!.wall - Math.max(0, deep[e]) * step) / step));
      stiff[n] = o.young * fill[e] * (wall + (1 - wall) * soft);
    });
  } else blocks.forEach((e, n) => (stiff[n] = o.young * fill[e]));
  const node = new Int32Array((nx + 1) * (ny + 1) * (nz + 1)).fill(-1);
  const spot: number[] = [];
  let nodes = 0;
  const C = new Int32Array(blocks.length * 8);
  const ofBlock = new Map<number, number>();
  blocks.forEach((e, n) => {
    ofBlock.set(e, n);
    const [i, k, z] = [e % nx, Math.floor(e / nx) % ny, Math.floor(e / (nx * ny))];
    for (let q = 0; q < 8; q++) {
      const [a, b, c] = [i + (q & 1), k + ((q >> 1) & 1), z + (q >> 2)];
      const id = (c * (ny + 1) + b) * (nx + 1) + a;
      if (node[id] < 0) ((node[id] = nodes++), spot.push(lo[0] + a * h[0], lo[1] + b * h[1], lo[2] + c * h[2]));
      C[8 * n + q] = node[id];
    }
  });
  /** The block a place on the skin belongs to: the nearest one that counts, looked for a little way round. */
  const blockAt = (p: number[]): number => {
    const c = [0, 1, 2].map((a) => Math.min(N[a] - 1, Math.max(0, Math.floor((p[a] - lo[a]) / h[a]))));
    let best = -1;
    let near = Infinity;
    for (let r = 0; r <= 2 && best < 0; r++)
      for (let z = c[2] - r; z <= c[2] + r; z++) for (let k = c[1] - r; k <= c[1] + r; k++) for (let i = c[0] - r; i <= c[0] + r; i++) {
        if (i < 0 || k < 0 || z < 0 || i >= nx || k >= ny || z >= nz) continue;
        const n = ofBlock.get(at(i, k, z));
        if (n === undefined) continue;
        const d = Math.hypot(...[i, k, z].map((v, a) => Math.max(0, lo[a] + v * h[a] - p[a], p[a] - lo[a] - (v + 1) * h[a]))) - 1e-3 * fill[at(i, k, z)] * h[0];
        if (d < near) ((near = d), (best = n));
      }
    return best;
  };
  /** Places spread over some triangles, each with its share of their area. */
  const over = (list: number[], fn: (p: number[], area: number) => void) => spread(P, list.map((t) => [3 * X[3 * t], 3 * X[3 * t + 1], 3 * X[3 * t + 2]]), fn);
  const spread = (P: ArrayLike<number>, list: number[][], fn: (p: number[], area: number) => void) => {
    const fine = (Math.min(...h) * 0.7) ** 2;
    for (const [a, b, c] of list) {
      const u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), v = [0, 1, 2].map((k) => P[c + k] - P[a + k]);
      const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
      if (!(area > 0)) continue;
      const m = Math.max(1, Math.min(120, Math.ceil(Math.sqrt(area / fine))));
      for (let i = 0; i < m; i++)
        for (let k = 0; k < m - i; k++) {
          const put = (s: number, r: number) => fn([0, 1, 2].map((q) => P[a + q] + s * u[q] + r * v[q]), area / (m * m));
          put((i + 1 / 3) / m, (k + 1 / 3) / m);
          if (k < m - i - 1) put((i + 2 / 3) / m, (k + 2 / 3) / m);
        }
    }
  };
  const fixed = new Uint8Array(nodes);
  const touched = new Uint8Array(nodes);
  let any = false;
  over(o.held, (p) => {
    const n = blockAt(p);
    if (n < 0) return;
    for (let q = 0; q < 8; q++) {
      const v = C[8 * n + q];
      if ([0, 1, 2].every((a) => Math.abs(spot[3 * v + a] - p[a]) <= 0.75 * h[a])) ((fixed[v] = 1), (touched[v] = 1), (any = true));
    }
  });
  if (!any) throw new StrengthError("Pick a face that is held still");
  const F = new Float64Array(3 * nodes);
  let put = 0;
  let force = o.force;
  const push = (p: number[], area: number) => {
    const n = blockAt(p);
    if (n < 0) return;
    const v0 = C[8 * n];
    const s = [0, 1, 2].map((a) => Math.min(1, Math.max(0, (p[a] - spot[3 * v0 + a]) / h[a])));
    for (let q = 0; q < 8; q++) {
      const w = [0, 1, 2].reduce((m, a) => m * ((q >> a) & 1 ? s[a] : 1 - s[a]), 1) * area;
      const v = C[8 * n + q];
      if (w > 0) touched[v] = 1;
      for (let a = 0; a < 3; a++) F[3 * v + a] += w * force[a];
    }
    put += area;
  };
  if (o.loads) {
    for (const load of o.loads) {
      const list = Array.from({ length: load.tris.length / 9 }, (_, t) => [9 * t, 9 * t + 3, 9 * t + 6]);
      let all = 0;
      spread(load.tris, list, (_, area) => (all += area));
      if (!(all > 0)) continue;
      // (Each its own force over its own area; the sum over them all is taken as one below.)
      force = load.force.map((f) => f / all) as Vec3;
      spread(load.tris, list, push);
    }
    if (put > 0) put = 1;
  } else over(o.pushed, push);
  if (!(put > 0)) throw new StrengthError("Pick a face that is pushed");
  for (let i = 0; i < F.length; i++) F[i] /= put;
  // Pieces of the grid that no held block reaches would fly off.
  {
    const root = new Int32Array(nodes).map((_, i) => i);
    const find = (i: number) => {
      while (root[i] !== i) ((root[i] = root[root[i]]), (i = root[i]));
      return i;
    };
    for (let n = 0; n < blocks.length; n++) for (let q = 1; q < 8; q++) root[find(C[8 * n + q])] = find(C[8 * n]);
    const ok = new Set<number>();
    for (let v = 0; v < nodes; v++) if (fixed[v]) ok.add(find(v));
    for (let v = 0; v < nodes; v++)
      if (!ok.has(find(v))) {
        if (F[3 * v] || F[3 * v + 1] || F[3 * v + 2]) throw new StrengthError("The part that is pushed is not joined to the part that is held");
        fixed[v] = 1;
      }
  }
  for (let v = 0; v < nodes; v++) if (fixed[v]) F[3 * v] = F[3 * v + 1] = F[3 * v + 2] = 0;

  const { K, S } = blockOf(h, nu);
  const ue = new Float64Array(DOF);
  const times = (u: Float64Array, out: Float64Array) => {
    out.fill(0);
    for (let n = 0; n < blocks.length; n++) {
      for (let q = 0; q < 8; q++) {
        const v = 3 * C[8 * n + q];
        ((ue[3 * q] = u[v]), (ue[3 * q + 1] = u[v + 1]), (ue[3 * q + 2] = u[v + 2]));
      }
      const E = stiff[n];
      for (let i = 0; i < DOF; i++) {
        let s = 0;
        const row = i * DOF;
        for (let k = 0; k < DOF; k++) s += K[row + k] * ue[k];
        out[3 * C[8 * n + ((i / 3) | 0)] + (i % 3)] += E * s;
      }
    }
    for (let v = 0; v < nodes; v++) if (fixed[v]) out[3 * v] = out[3 * v + 1] = out[3 * v + 2] = 0;
  };
  const diag = new Float64Array(3 * nodes);
  for (let n = 0; n < blocks.length; n++) for (let i = 0; i < DOF; i++) diag[3 * C[8 * n + ((i / 3) | 0)] + (i % 3)] += stiff[n] * K[i * DOF + i];
  // A coarse picture of it all: the nodes in lumps of a few blocks, each lump free to move and turn as one. A long thin
  // part bends as a whole, which block by block takes thousands of rounds to find out.
  const lumpOf = new Int32Array(nodes);
  let lumps = 0;
  const middle: number[] = [];
  let side = Math.max(2, Math.cbrt(nodes / 220));
  for (;;) {
    const ids = new Map<number, number>();
    const G = N.map((n) => Math.max(1, Math.round((n + 1) / side)));
    for (let v = 0; v < nodes; v++) {
      const g = [0, 1, 2].map((a) => Math.min(G[a] - 1, Math.floor(((spot[3 * v + a] - lo[a]) / size[a]) * G[a])));
      const key = (g[2] * G[1] + g[1]) * G[0] + g[0];
      let id = ids.get(key);
      if (id === undefined) ids.set(key, (id = ids.size));
      lumpOf[v] = id;
    }
    lumps = ids.size;
    if (lumps <= 260) break;
    side *= 1.15;
  }
  {
    const sum = new Float64Array(4 * lumps);
    for (let v = 0; v < nodes; v++) {
      const l = 4 * lumpOf[v];
      for (let a = 0; a < 3; a++) sum[l + a] += spot[3 * v + a];
      sum[l + 3]++;
    }
    for (let l = 0; l < lumps; l++) for (let a = 0; a < 3; a++) middle.push(sum[4 * l + a] / sum[4 * l + 3]);
  }
  const M = 6 * lumps;
  const reach = Math.max(...size) / 4;
  /** How node v moves with its lump: three moves, then three turns (rows: x, y, z; columns: the six). */
  const mode = (v: number, a: number, m: number): number => {
    if (fixed[v]) return 0;
    if (m < 3) return m === a ? 1 : 0;
    const l = 3 * lumpOf[v];
    const r = [spot[3 * v] - middle[l], spot[3 * v + 1] - middle[l + 1], spot[3 * v + 2] - middle[l + 2]];
    const t = m - 3;
    // turn t x r
    if (a === (t + 1) % 3) return -r[(t + 2) % 3] / reach;
    if (a === (t + 2) % 3) return r[(t + 1) % 3] / reach;
    return 0;
  };
  const A = new Float64Array(M * M);
  {
    const z = new Float64Array(DOF * 6);
    for (let n = 0; n < blocks.length; n++) {
      for (let i = 0; i < DOF; i++) for (let m = 0; m < 6; m++) z[i * 6 + m] = mode(C[8 * n + ((i / 3) | 0)], i % 3, m);
      const E = stiff[n];
      const L = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => lumpOf[C[8 * n + q]]);
      // K z, corner lump by corner lump.
      const kinds = [...new Set(L)];
      for (const l of kinds) {
        for (let m = 0; m < 6; m++) {
          for (let i = 0; i < DOF; i++) {
            let s = 0;
            for (let q = 0; q < 8; q++) if (L[q] === l) for (let a = 0; a < 3; a++) s += K[i * DOF + 3 * q + a] * z[(3 * q + a) * 6 + m];
            if (!s) continue;
            const row = 6 * L[(i / 3) | 0];
            for (let k = 0; k < 6; k++) A[(row + k) * M + 6 * l + m] += E * s * z[i * 6 + k];
          }
        }
      }
    }
    // Cholesky, in place (a lump that is all held has nothing: its own small weight).
    let top = 0;
    for (let i = 0; i < M; i++) top = Math.max(top, A[i * M + i]);
    for (let i = 0; i < M; i++) A[i * M + i] += top * 1e-10;
    for (let k = 0; k < M; k++) {
      const kk = k * M;
      let d = A[kk + k];
      for (let j = 0; j < k; j++) d -= A[kk + j] * A[kk + j];
      d = Math.sqrt(Math.max(d, top * 1e-14));
      A[kk + k] = d;
      for (let i = k + 1; i < M; i++) {
        const ii = i * M;
        let s = A[ii + k];
        for (let j = 0; j < k; j++) s -= A[ii + j] * A[kk + j];
        A[ii + k] = s / d;
      }
    }
  }
  const small = new Float64Array(M);
  const eased = (r: Float64Array, out: Float64Array) => {
    small.fill(0);
    for (let v = 0; v < nodes; v++) if (!fixed[v]) for (let m = 0; m < 6; m++) for (let a = 0; a < 3; a++) small[6 * lumpOf[v] + m] += mode(v, a, m) * r[3 * v + a];
    for (let i = 0; i < M; i++) {
      let s = small[i];
      for (let j = 0; j < i; j++) s -= A[i * M + j] * small[j];
      small[i] = s / A[i * M + i];
    }
    for (let i = M - 1; i >= 0; i--) {
      let s = small[i];
      for (let j = i + 1; j < M; j++) s -= A[j * M + i] * small[j];
      small[i] = s / A[i * M + i];
    }
    for (let v = 0; v < nodes; v++)
      for (let a = 0; a < 3; a++) {
        const i = 3 * v + a;
        if (fixed[v]) {
          out[i] = 0;
          continue;
        }
        let s = r[i] / diag[i];
        for (let m = 0; m < 6; m++) s += mode(v, a, m) * small[6 * lumpOf[v] + m];
        out[i] = s;
      }
  };
  const u = new Float64Array(3 * nodes);
  const r = Float64Array.from(F);
  const z = new Float64Array(3 * nodes);
  const Kp = new Float64Array(3 * nodes);
  const dot = (a: Float64Array, b: Float64Array) => {
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[i] * b[i];
    return s;
  };
  const start = Math.sqrt(dot(r, r));
  if (!(start > 0)) throw new StrengthError("The face that is pushed is held too: pick another");
  eased(r, z);
  const p = Float64Array.from(z);
  let rz = dot(r, z);
  let rounds = 0;
  for (; rounds < 3000; rounds++) {
    times(p, Kp);
    const alpha = rz / dot(p, Kp);
    if (!Number.isFinite(alpha)) throw new StrengthError("This could not be worked out");
    for (let i = 0; i < u.length; i++) ((u[i] += alpha * p[i]), (r[i] -= alpha * Kp[i]));
    const left = Math.sqrt(dot(r, r)) / start;
    if (rounds % 10 === 0) tick?.(Math.min(0.99, Math.log10(Math.max(left, 1e-6)) / -6));
    if (left < 1e-6) break;
    eased(r, z);
    const next = dot(r, z);
    const beta = next / rz;
    rz = next;
    for (let i = 0; i < p.length; i++) p[i] = z[i] + beta * p[i];
  }
  if (rounds >= 3000) throw new StrengthError("This could not be worked out");

  // Stress at the nodes: what the blocks round each say, by how much of each there is.
  const sum = new Float64Array(6 * nodes);
  const weight = new Float64Array(nodes);
  for (let n = 0; n < blocks.length; n++) {
    const w = fill[blocks[n]];
    // (A sliver of a block says little of the material: its neighbours tell.)
    const say = w < 0.3 ? w * 1e-3 : w;
    for (let q = 0; q < 8; q++) for (let a = 0; a < 3; a++) ue[3 * q + a] = u[3 * C[8 * n + q] + a];
    const E = stiff[n] / w;
    for (let q = 0; q < 8; q++) {
      const v = C[8 * n + q];
      weight[v] += say;
      for (let j = 0; j < 6; j++) {
        let s = 0;
        const row = (q * 6 + j) * DOF;
        for (let k = 0; k < DOF; k++) s += S[row + k] * ue[k];
        sum[6 * v + j] += say * E * s;
      }
    }
  }
  const mises = new Float64Array(nodes);
  const pull = new Float64Array(nodes);
  for (let v = 0; v < nodes; v++) {
    const [a, b, c, d, e, f] = [0, 1, 2, 3, 4, 5].map((j) => sum[6 * v + j] / weight[v]);
    mises[v] = Math.sqrt(0.5 * ((a - b) ** 2 + (b - c) ** 2 + (c - a) ** 2) + 3 * (d * d + e * e + f * f));
    pull[v] = Math.max(0, c);
  }
  // At the rim of a held or a pushed face the figures run away with the size of the blocks (a real clamp gives a
  // little): two blocks round it are not gone by for the most.
  let edge = touched;
  for (let ring = 0; ring < 2; ring++) {
    const next = Uint8Array.from(edge);
    for (let n = 0; n < blocks.length; n++) {
      let any = 0;
      for (let q = 0; q < 8; q++) any |= edge[C[8 * n + q]];
      if (any) for (let q = 0; q < 8; q++) next[C[8 * n + q]] = 1;
    }
    edge = next;
  }
  // (All of it so near: a stub between two faces. Gone by as it is.)
  if (edge.every((x) => x)) edge = new Uint8Array(nodes);
  const most: StrengthResult["most"] = { moved: 0, stress: 0, at: [0, 0, 0], layers: 0, layersAt: [0, 0, 0] };
  const where = (v: number): Vec3 => [spot[3 * v], spot[3 * v + 1], spot[3 * v + 2]];
  for (let v = 0; v < nodes; v++) {
    most.moved = Math.max(most.moved, Math.hypot(u[3 * v], u[3 * v + 1], u[3 * v + 2]));
    if (edge[v]) continue;
    if (mises[v] > most.stress) ((most.stress = mises[v]), (most.at = where(v)));
    if (pull[v] > most.layers) ((most.layers = pull[v]), (most.layersAt = where(v)));
  }
  // At the mesh's own vertices.
  const count = P.length / 3;
  const out: StrengthResult = { moved: new Float32Array(3 * count), stress: new Float32Array(count), layers: new Float32Array(count), most, blocks: blocks.length, rounds, work: dot(F, u) };
  for (let i = 0; i < count; i++) {
    const q0 = [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
    const n = blockAt(q0);
    if (n < 0) continue;
    const v0 = C[8 * n];
    const s = [0, 1, 2].map((a) => Math.min(1, Math.max(0, (q0[a] - spot[3 * v0 + a]) / h[a])));
    for (let q = 0; q < 8; q++) {
      const w = [0, 1, 2].reduce((m, a) => m * ((q >> a) & 1 ? s[a] : 1 - s[a]), 1);
      const v = C[8 * n + q];
      for (let a = 0; a < 3; a++) out.moved[3 * i + a] += w * u[3 * v + a];
      out.stress[i] += w * mises[v];
      out.layers[i] += w * pull[v];
    }
  }
  return out;
}
