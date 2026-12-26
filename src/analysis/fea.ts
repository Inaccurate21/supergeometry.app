// Stress analysis (linear, static): a body filled with small equal cubes, each an 8-corner brick of elastic material
// (with three extra bending shapes per direction, condensed out, so a beam a few cubes thick bends as it should and
// not too stiffly). Faces held fixed, forces on others; the displacements found by conjugate gradients, the stress
// of each cube from them (von Mises). Units: mm, N, MPa.

import { solveMixed, type MixedResult } from "./feaMixed";
import { shellOf, solveShell } from "./feaShell";

export type Vec3 = [number, number, number];

export interface Material {
  name: string;
  /** Young's modulus (MPa). */
  E: number;
  /** Poisson's ratio. */
  nu: number;
  /** Yield strength (MPa). */
  yield: number;
  /** g/cm³. */
  density?: number;
}

export const MATERIALS: Material[] = [
  { name: "Steel S235", E: 210000, nu: 0.3, yield: 235, density: 7.85 },
  { name: "Stainless 304", E: 193000, nu: 0.29, yield: 215, density: 8.0 },
  { name: "Aluminium 6061-T6", E: 69000, nu: 0.33, yield: 276, density: 2.7 },
  { name: "Brass", E: 100000, nu: 0.34, yield: 200, density: 8.5 },
  { name: "PLA", E: 3500, nu: 0.36, yield: 50, density: 1.24 },
  { name: "PETG", E: 2100, nu: 0.38, yield: 50, density: 1.27 },
  { name: "ABS", E: 2200, nu: 0.35, yield: 40, density: 1.04 },
  { name: "Nylon PA12", E: 1700, nu: 0.4, yield: 48, density: 1.01 },
  { name: "Wood (pine, along grain)", E: 10000, nu: 0.3, yield: 40, density: 0.5 },
];

export interface FeaLoad {
  /** The faces it acts on: triangles, 9 numbers each. */
  tris: ArrayLike<number>;
  /** The whole force (N), shared over the face. */
  force: Vec3;
  /** A patch of a push spread unevenly (a body pressing): its middle. A patch smaller than the mesh goes there. */
  at?: Vec3;
}

export interface FeaInput {
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
  /** Faces held fixed: triangles, 9 numbers each. */
  fixed: ArrayLike<number>;
  loads: FeaLoad[];
  material: Material;
  /** About how many cubes (default 12 000). */
  cells?: number;
  maxIterations?: number;
  /** Told every so many iterations: how far (0…1). */
  progress?(f: number): void;
  /** The body's face of each triangle: with it, thin walls are solved as shells (feaShell.ts). */
  faces?: ArrayLike<number>;
  /** Where to say what the walls do (three numbers each) instead of on the body's own corners. */
  points?: ArrayLike<number>;
}

export interface FeaResult {
  /** The bricks' sides (x, y, z), the grid's corner and its size in bricks. */
  h: Vec3;
  origin: Vec3;
  dims: [number, number, number];
  /** Per cell: its number among the filled ones, -1 where empty. */
  cell: Int32Array;
  /** Per node (grid corner, (nx+1)(ny+1)(nz+1)): its displacement, 3 numbers. */
  u: Float64Array;
  /** Per filled cell: von Mises stress (MPa). */
  vm: Float32Array;
  maxStress: number;
  /** A high percentile of the stress: the peak without the single cubes at sharp inner corners. */
  stress99: number;
  maxDisplacement: number;
  /** What the loads do as it gives (each force times how far its place goes, N·mm): how stiff it is where it is pressed. */
  work: number;
  safety: number;
  cells: number;
  fixedNodes: number;
  loadNodes: number;
  iterations: number;
  converged: boolean;
  /** Cells not joined to anything held (left out). */
  loose: number;
  /** Thin walls solved as shells (no bricks; `bricks`: those of its thick places, joined to them): the result on the
   *  body's own corners. */
  shell?: { thickness: number; triangles: number; bricks?: number; vertexU: Float32Array; vertexVm: Float32Array };
}

// ------------------------------------------------------------------ the element

const G = 1 / Math.sqrt(3);
const SIGN = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [(i & 1) * 2 - 1, ((i >> 1) & 1) * 2 - 1, ((i >> 2) & 1) * 2 - 1]);

/** The elasticity matrix (Voigt order xx yy zz xy yz zx, engineering shear). */
function elasticity(E: number, nu: number): number[][] {
  const l = (E * nu) / ((1 + nu) * (1 - 2 * nu));
  const m = E / (2 * (1 + nu));
  return [
    [l + 2 * m, l, l, 0, 0, 0],
    [l, l + 2 * m, l, 0, 0, 0],
    [l, l, l + 2 * m, 0, 0, 0],
    [0, 0, 0, m, 0, 0],
    [0, 0, 0, 0, m, 0],
    [0, 0, 0, 0, 0, m],
  ];
}

/** Strain-displacement columns of one shape with gradient g, moving component c. */
function bCol(g: Vec3, c: number): number[] {
  const [x, y, z] = g;
  if (c === 0) return [x, 0, 0, y, 0, z];
  if (c === 1) return [0, y, 0, x, z, 0];
  return [0, 0, z, 0, y, x];
}

/** Gradients of the 8 corner shapes at (ξ, η, ζ), for a cube of side 1. */
function cornerGrads(xi: number, eta: number, zeta: number): Vec3[] {
  return SIGN.map(([a, b, c]) => [2 * (a * (1 + b * eta) * (1 + c * zeta)) / 8, 2 * (b * (1 + a * xi) * (1 + c * zeta)) / 8, 2 * (c * (1 + a * xi) * (1 + b * eta)) / 8]);
}

/**
 * The stiffness of a brick of unit modulus, sides (a, b, c) (24 × 24, row-major): corners in bit order (x fastest),
 * 3 components each. Any brick's is this × E.
 */
export function cubeStiffness(nu: number, a = 1, b = 1, c = 1): Float64Array {
  const D = elasticity(1, nu);
  const n = 33;
  const K = Array.from({ length: n }, () => new Float64Array(n));
  const detJ = (a * b * c) / 8;
  const sc = (g: Vec3): Vec3 => [g[0] / a, g[1] / b, g[2] / c];
  for (const xi of [-G, G])
    for (const eta of [-G, G])
      for (const zeta of [-G, G]) {
        const cols: number[][] = [];
        for (const g of cornerGrads(xi, eta, zeta)) for (let k = 0; k < 3; k++) cols.push(bCol(sc(g), k));
        // The bending shapes 1 - ξ², 1 - η², 1 - ζ² (each for u, v, w).
        const extra: Vec3[] = [
          [-4 * xi, 0, 0],
          [0, -4 * eta, 0],
          [0, 0, -4 * zeta],
        ];
        for (const g of extra) for (let k = 0; k < 3; k++) cols.push(bCol(sc(g), k));
        const DB = cols.map((b) => D.map((row) => row.reduce((s, d, k) => s + d * b[k], 0)));
        for (let i = 0; i < n; i++)
          for (let j = 0; j < n; j++) {
            let s = 0;
            for (let k = 0; k < 6; k++) s += cols[i][k] * DB[j][k];
            K[i][j] += s * detJ;
          }
      }
  // Condense the bending shapes out: Kuu - Kua Kaa⁻¹ Kau.
  const m = 9;
  const A = Array.from({ length: m }, (_, i) => Float64Array.from({ length: m + 24 }, (_, j) => (j < m ? K[24 + i][24 + j] : K[24 + i][j - m])));
  for (let p = 0; p < m; p++) {
    let best = p;
    for (let r = p + 1; r < m; r++) if (Math.abs(A[r][p]) > Math.abs(A[best][p])) best = r;
    [A[p], A[best]] = [A[best], A[p]];
    const piv = A[p][p];
    for (let j = p; j < m + 24; j++) A[p][j] /= piv;
    for (let r = 0; r < m; r++) {
      if (r === p) continue;
      const f = A[r][p];
      if (f) for (let j = p; j < m + 24; j++) A[r][j] -= f * A[p][j];
    }
  }
  // A[:, m..] = Kaa⁻¹ Kau.
  const out = new Float64Array(24 * 24);
  for (let i = 0; i < 24; i++)
    for (let j = 0; j < 24; j++) {
      let s = K[i][j];
      for (let k = 0; k < m; k++) s -= K[i][24 + k] * A[k][m + j];
      out[i * 24 + j] = s;
    }
  return out;
}

/** The strain-displacement matrix at a brick's centre (6 × 24), sides (a, b, c). */
function centreB(a: number, b: number, c: number): Float64Array {
  const B = new Float64Array(6 * 24);
  cornerGrads(0, 0, 0).forEach((g, i) => {
    for (let k = 0; k < 3; k++) {
      const col = bCol([g[0] / a, g[1] / b, g[2] / c], k);
      for (let m = 0; m < 6; m++) B[m * 24 + i * 3 + k] = col[m];
    }
  });
  return B;
}

// ------------------------------------------------------------------ filling the body

/** Which cells' centres are inside the closed mesh (a ray along x through each row of cells, counting crossings). */
function fill(pos: ArrayLike<number>, idx: ArrayLike<number>, origin: Vec3, hs: Vec3, dims: [number, number, number]): Uint8Array {
  const [nx, ny, nz] = dims;
  const inside = new Uint8Array(nx * ny * nz);
  const rows: number[][] = Array.from({ length: ny * nz }, () => []);
  // (Rays a hair off the cell centres, so none runs exactly along an edge of the mesh.)
  const dy = hs[1] * 1.234e-4;
  const dz = hs[2] * 2.345e-4;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3;
    const b = idx[t + 1] * 3;
    const c = idx[t + 2] * 3;
    const ys = [pos[a + 1], pos[b + 1], pos[c + 1]];
    const zs = [pos[a + 2], pos[b + 2], pos[c + 2]];
    const j0 = Math.max(0, Math.ceil((Math.min(...ys) - origin[1] - dy) / hs[1] - 0.5));
    const j1 = Math.min(ny - 1, Math.floor((Math.max(...ys) - origin[1] - dy) / hs[1] - 0.5));
    const k0 = Math.max(0, Math.ceil((Math.min(...zs) - origin[2] - dz) / hs[2] - 0.5));
    const k1 = Math.min(nz - 1, Math.floor((Math.max(...zs) - origin[2] - dz) / hs[2] - 0.5));
    for (let k = k0; k <= k1; k++)
      for (let j = j0; j <= j1; j++) {
        const y = origin[1] + (j + 0.5) * hs[1] + dy;
        const z = origin[2] + (k + 0.5) * hs[2] + dz;
        // Barycentric in y-z.
        const [y0, y1, y2] = ys;
        const [z0, z1, z2] = zs;
        const det = (y1 - y0) * (z2 - z0) - (y2 - y0) * (z1 - z0);
        if (Math.abs(det) < 1e-18) continue;
        const u = ((y - y0) * (z2 - z0) - (y2 - y0) * (z - z0)) / det;
        const v = ((y1 - y0) * (z - z0) - (y - y0) * (z1 - z0)) / det;
        if (u < 0 || v < 0 || u + v > 1) continue;
        rows[k * ny + j].push(pos[a] + u * (pos[b] - pos[a]) + v * (pos[c] - pos[a]));
      }
  }
  for (let r = 0; r < rows.length; r++) {
    const xs = rows[r].sort((p, q) => p - q);
    const j = r % ny;
    const k = Math.floor(r / ny);
    for (let s = 0; s + 1 < xs.length; s += 2) {
      const i0 = Math.max(0, Math.ceil((xs[s] - origin[0]) / hs[0] - 0.5));
      const i1 = Math.min(nx - 1, Math.floor((xs[s + 1] - origin[0]) / hs[0] - 0.5));
      for (let i = i0; i <= i1; i++) inside[(k * ny + j) * nx + i] = 1;
    }
  }
  return inside;
}

/** Distance from p to a triangle (squared). */
function triDist2(p: Vec3, t: ArrayLike<number>, o: number): number {
  const ax = t[o], ay = t[o + 1], az = t[o + 2];
  const abx = t[o + 3] - ax, aby = t[o + 4] - ay, abz = t[o + 5] - az;
  const acx = t[o + 6] - ax, acy = t[o + 7] - ay, acz = t[o + 8] - az;
  const apx = p[0] - ax, apy = p[1] - ay, apz = p[2] - az;
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  const ab2 = abx * abx + aby * aby + abz * abz;
  const ac2 = acx * acx + acy * acy + acz * acz;
  const abac = abx * acx + aby * acy + abz * acz;
  const den = ab2 * ac2 - abac * abac;
  let s = 0;
  let r = 0;
  if (den > 1e-20) {
    s = (d1 * ac2 - d2 * abac) / den;
    r = (d2 * ab2 - d1 * abac) / den;
  }
  if (s < 0 || r < 0 || s + r > 1) {
    // Nearest on one of the sides.
    const seg = (qx: number, qy: number, qz: number, vx: number, vy: number, vz: number) => {
      const l = vx * vx + vy * vy + vz * vz;
      const f = l > 0 ? Math.max(0, Math.min(1, ((p[0] - qx) * vx + (p[1] - qy) * vy + (p[2] - qz) * vz) / l)) : 0;
      const x = qx + vx * f - p[0], y = qy + vy * f - p[1], z = qz + vz * f - p[2];
      return x * x + y * y + z * z;
    };
    return Math.min(seg(ax, ay, az, abx, aby, abz), seg(ax, ay, az, acx, acy, acz), seg(t[o + 3], t[o + 4], t[o + 5], acx - abx, acy - aby, acz - abz));
  }
  const x = ax + s * abx + r * acx - p[0];
  const y = ay + s * aby + r * acy - p[1];
  const z = az + s * abz + r * acz - p[2];
  return x * x + y * y + z * z;
}

// ------------------------------------------------------------------ solving

export function solveFea(input: FeaInput): FeaResult {
  const { positions: pos, indices: idx, material } = input;
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3)
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], pos[i + k]);
      hi[k] = Math.max(hi[k], pos[i + k]);
    }
  if (!Number.isFinite(lo[0])) throw new Error("The body has no mesh");
  // The cube size: about the number of cells asked for, over the body's own volume.
  let vol = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    vol += (pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c])) / 6;
  }
  vol = Math.abs(vol);
  if (!(vol > 0)) throw new Error("The body is not a closed solid");
  const want = Math.max(200, input.cells ?? 12000);
  const h0 = Math.cbrt(vol / want);
  // Walls under two bricks thick (a shelled box, sheet metal): as shells, what is thick on the part as bricks.
  if (input.faces) {
    const part = shellOf(input, input.faces, 2 * h0);
    const more = { points: input.points };
    const r = part ? solveShell(input, input.faces, part, more) : solveMixed(input, input.faces, more);
    if (r) {
      const bricks = (r as Partial<MixedResult>).bricks ?? 0;
      return {
        h: [1, 1, 1], origin: [0, 0, 0], dims: [0, 0, 0], cell: new Int32Array(0), u: new Float64Array(0), vm: new Float32Array(0),
        maxStress: r.maxStress, stress99: r.stress99, maxDisplacement: r.maxDisplacement, work: r.work, safety: r.safety,
        cells: r.triangles + bricks, fixedNodes: r.fixedNodes, loadNodes: r.loadNodes, iterations: r.iterations, converged: r.converged, loose: r.loose,
        shell: { thickness: r.thickness, triangles: r.triangles, ...(bricks ? { bricks } : {}), vertexU: r.vertexU, vertexVm: r.vertexVm },
      };
    }
  }
  // (Bricks a little longer or shorter each way, so the grid spans the body exactly: a block's sides fall on the
  // grid, and a 10 mm bar is 10 mm across in bricks, not a brick more.)
  const dims: [number, number, number] = [0, 1, 2].map((k) => Math.max(1, Math.round((hi[k] - lo[k]) / h0))) as [number, number, number];
  const hs: Vec3 = [0, 1, 2].map((k) => Math.max(hi[k] - lo[k], 1e-6) / dims[k]) as Vec3;
  const origin: Vec3 = [lo[0], lo[1], lo[2]];
  const [nx, ny, nz] = dims;
  const inside = fill(pos, idx, origin, hs, dims);
  const NX = nx + 1, NY = ny + 1, NZ = nz + 1;
  const node = (i: number, j: number, k: number) => (k * NY + j) * NX + i;
  const nodeCount = NX * NY * NZ;
  // Each cell's 8 corners.
  const corners = (c: number, out: Int32Array) => {
    const i = c % nx, j = Math.floor(c / nx) % ny, k = Math.floor(c / (nx * ny));
    for (let q = 0; q < 8; q++) out[q] = node(i + (q & 1), j + ((q >> 1) & 1), k + ((q >> 2) & 1));
  };
  // Nodes on the outside of the cubes (fewer than 8 filled cells round them): where faces are held and loaded.
  const around = new Uint8Array(nodeCount);
  const cn = new Int32Array(8);
  let filled = 0;
  for (let c = 0; c < inside.length; c++)
    if (inside[c]) {
      filled++;
      corners(c, cn);
      for (const n of cn) around[n]++;
    }
  if (filled < 8) throw new Error("The body is too thin for the cubes: make the mesh finer");
  const nodePos = (n: number): Vec3 => [origin[0] + (n % NX) * hs[0], origin[1] + (Math.floor(n / NX) % NY) * hs[1], origin[2] + Math.floor(n / (NX * NY)) * hs[2]];
  /** The surface nodes within reach of the given triangles. */
  const nodesOn = (tris: ArrayLike<number>): number[] => {
    const tol = 0.6 * Math.max(...hs);
    const hit = new Set<number>();
    for (let o = 0; o + 8 < tris.length; o += 9) {
      const i0 = Math.max(0, Math.floor((Math.min(tris[o], tris[o + 3], tris[o + 6]) - tol - origin[0]) / hs[0]));
      const i1 = Math.min(nx, Math.ceil((Math.max(tris[o], tris[o + 3], tris[o + 6]) + tol - origin[0]) / hs[0]));
      const j0 = Math.max(0, Math.floor((Math.min(tris[o + 1], tris[o + 4], tris[o + 7]) - tol - origin[1]) / hs[1]));
      const j1 = Math.min(ny, Math.ceil((Math.max(tris[o + 1], tris[o + 4], tris[o + 7]) + tol - origin[1]) / hs[1]));
      const k0 = Math.max(0, Math.floor((Math.min(tris[o + 2], tris[o + 5], tris[o + 8]) - tol - origin[2]) / hs[2]));
      const k1 = Math.min(nz, Math.ceil((Math.max(tris[o + 2], tris[o + 5], tris[o + 8]) + tol - origin[2]) / hs[2]));
      for (let k = k0; k <= k1; k++)
        for (let j = j0; j <= j1; j++)
          for (let i = i0; i <= i1; i++) {
            const n = node(i, j, k);
            if (!around[n] || around[n] === 8 || hit.has(n)) continue;
            if (triDist2(nodePos(n), tris, o) <= tol * tol) hit.add(n);
          }
    }
    return [...hit];
  };
  const fixedNodes = nodesOn(input.fixed);
  if (!fixedNodes.length) throw new Error("Hold at least one face fixed");
  const fixed = new Uint8Array(nodeCount);
  for (const n of fixedNodes) fixed[n] = 1;
  // Only the cells joined (through shared corners) to something held: a loose piece would float away.
  const cellOf = new Int32Array(inside.length).fill(-1);
  const reached = new Uint8Array(inside.length);
  const queue: number[] = [];
  for (let c = 0; c < inside.length; c++) {
    if (!inside[c]) continue;
    corners(c, cn);
    if ([...cn].some((n) => fixed[n])) {
      reached[c] = 1;
      queue.push(c);
    }
  }
  while (queue.length) {
    const c = queue.pop()!;
    const i = c % nx, j = Math.floor(c / nx) % ny, k = Math.floor(c / (nx * ny));
    for (let dk = -1; dk <= 1; dk++)
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          const a = i + di, b = j + dj, d = k + dk;
          if (a < 0 || b < 0 || d < 0 || a >= nx || b >= ny || d >= nz) continue;
          const q = (d * ny + b) * nx + a;
          if (inside[q] && !reached[q]) {
            reached[q] = 1;
            queue.push(q);
          }
        }
  }
  const cellList: number[] = [];
  for (let c = 0; c < inside.length; c++) if (reached[c]) cellOf[c] = cellList.push(c) - 1;
  const loose = filled - cellList.length;
  const conn = new Int32Array(cellList.length * 8);
  cellList.forEach((c, e) => {
    corners(c, cn);
    conn.set(cn, e * 8);
  });
  const used = new Uint8Array(nodeCount);
  for (const n of conn) used[n] = 1;

  // Loads: each shared equally over the nodes of its faces (of the part held).
  const f = new Float64Array(nodeCount * 3);
  let loadNodes = 0;
  for (const load of input.loads) {
    const ns = nodesOn(load.tris).filter((n) => used[n]);
    if (load.at && ns.length < 4) {
      // (A patch smaller than the cubes: on the corners of the one it is in or next to, by how near it is to each.)
      let best = -1, d0 = Infinity;
      const p = load.at.map((v, a) => (v - origin[a]) / hs[a]);
      cellList.forEach((c, e) => {
        const q = [c % nx, Math.floor(c / nx) % ny, Math.floor(c / (nx * ny))];
        const d = q.reduce((s, v, a) => s + Math.max(0, v - p[a], p[a] - v - 1) ** 2, 0);
        if (d < d0) ((d0 = d), (best = e));
      });
      if (best >= 0 && d0 < 4) {
        corners(cellList[best], cn);
        const base = nodePos(cn[0]);
        for (const n of cn) {
          const w = nodePos(n).reduce((m, v, a) => { const s = Math.min(1, Math.max(0, (load.at![a] - base[a]) / hs[a])); return m * (v > base[a] + 0.5 * hs[a] ? s : 1 - s); }, 1);
          for (let c = 0; c < 3; c++) f[n * 3 + c] += load.force[c] * w;
        }
        loadNodes += 8;
        continue;
      }
    }
    if (!ns.length) throw new Error("A loaded face is not part of the body held");
    loadNodes += ns.length;
    for (const n of ns) for (let c = 0; c < 3; c++) f[n * 3 + c] += load.force[c] / ns.length;
  }

  // K u = f, by conjugate gradients (one cube's stiffness for all: K × u cube by cube).
  const Ke = cubeStiffness(material.nu, hs[0], hs[1], hs[2]);
  const scale = material.E;
  const free = (d: number) => used[Math.floor(d / 3)] && !fixed[Math.floor(d / 3)];
  const N = nodeCount * 3;
  const diag = new Float64Array(N);
  for (let e = 0; e < cellList.length; e++)
    for (let a = 0; a < 8; a++) {
      const n = conn[e * 8 + a];
      for (let c = 0; c < 3; c++) diag[n * 3 + c] += Ke[(a * 3 + c) * 25] * scale;
    }
  const mask = new Uint8Array(N);
  for (let d = 0; d < N; d++) mask[d] = free(d) ? 1 : 0;
  const ue = new Float64Array(24);
  const apply = (x: Float64Array, out: Float64Array) => {
    out.fill(0);
    for (let e = 0; e < cellList.length; e++) {
      const base = e * 8;
      for (let a = 0; a < 8; a++) {
        const n = conn[base + a] * 3;
        ue[a * 3] = x[n];
        ue[a * 3 + 1] = x[n + 1];
        ue[a * 3 + 2] = x[n + 2];
      }
      for (let a = 0; a < 8; a++) {
        const n = conn[base + a] * 3;
        for (let c = 0; c < 3; c++) {
          const row = (a * 3 + c) * 24;
          let s = 0;
          for (let j = 0; j < 24; j++) s += Ke[row + j] * ue[j];
          out[n + c] += s * scale;
        }
      }
    }
    for (let d = 0; d < N; d++) if (!mask[d]) out[d] = 0;
  };
  const u = new Float64Array(N);
  const r = new Float64Array(N);
  for (let d = 0; d < N; d++) r[d] = mask[d] ? f[d] : 0;
  const z = new Float64Array(N);
  const p = new Float64Array(N);
  const Ap = new Float64Array(N);
  const precond = (src: Float64Array, dst: Float64Array) => {
    for (let d = 0; d < N; d++) dst[d] = mask[d] && diag[d] > 0 ? src[d] / diag[d] : 0;
  };
  precond(r, z);
  p.set(z);
  let rz = 0;
  let r0 = 0;
  for (let d = 0; d < N; d++) {
    rz += r[d] * z[d];
    r0 += r[d] * r[d];
  }
  r0 = Math.sqrt(r0);
  const maxIt = input.maxIterations ?? 4000;
  let it = 0;
  let converged = r0 === 0;
  for (; it < maxIt && !converged; it++) {
    apply(p, Ap);
    let pAp = 0;
    for (let d = 0; d < N; d++) pAp += p[d] * Ap[d];
    if (!(pAp > 0)) break;
    const alpha = rz / pAp;
    let rr = 0;
    for (let d = 0; d < N; d++) {
      u[d] += alpha * p[d];
      r[d] -= alpha * Ap[d];
      rr += r[d] * r[d];
    }
    if (Math.sqrt(rr) <= 1e-7 * r0) {
      converged = true;
      it++;
      break;
    }
    precond(r, z);
    let rz2 = 0;
    for (let d = 0; d < N; d++) rz2 += r[d] * z[d];
    const beta = rz2 / rz;
    rz = rz2;
    for (let d = 0; d < N; d++) p[d] = z[d] + beta * p[d];
    if (input.progress && it % 25 === 0) input.progress(Math.min(0.99, Math.log(r0 / Math.sqrt(rr)) / Math.log(1e7)));
  }

  // The stress at each cube's centre.
  const D = elasticity(material.E, material.nu);
  const B = centreB(hs[0], hs[1], hs[2]);
  const vm = new Float32Array(cellList.length);
  const eps = new Float64Array(6);
  let maxStress = 0;
  for (let e = 0; e < cellList.length; e++) {
    for (let a = 0; a < 8; a++) {
      const n = conn[e * 8 + a] * 3;
      ue[a * 3] = u[n];
      ue[a * 3 + 1] = u[n + 1];
      ue[a * 3 + 2] = u[n + 2];
    }
    for (let k = 0; k < 6; k++) {
      let s = 0;
      for (let j = 0; j < 24; j++) s += B[k * 24 + j] * ue[j];
      eps[k] = s;
    }
    const sg = D.map((row) => row.reduce((s, d, k) => s + d * eps[k], 0));
    const v = Math.sqrt(0.5 * ((sg[0] - sg[1]) ** 2 + (sg[1] - sg[2]) ** 2 + (sg[2] - sg[0]) ** 2) + 3 * (sg[3] ** 2 + sg[4] ** 2 + sg[5] ** 2));
    vm[e] = v;
    if (v > maxStress) maxStress = v;
  }
  let maxDisplacement = 0;
  for (let n = 0; n < nodeCount; n++) if (used[n]) maxDisplacement = Math.max(maxDisplacement, Math.hypot(u[n * 3], u[n * 3 + 1], u[n * 3 + 2]));
  const sorted = Float32Array.from(vm).sort();
  const stress99 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))] : 0;
  return {
    h: hs,
    origin,
    dims,
    cell: cellOf,
    u,
    vm,
    maxStress,
    stress99,
    maxDisplacement,
    work: f.reduce((s, x, d) => s + x * u[d], 0),
    safety: maxStress > 0 ? material.yield / maxStress : Infinity,
    cells: cellList.length,
    fixedNodes: fixedNodes.length,
    loadNodes,
    iterations: it,
    converged,
    loose,
  };
}

// ------------------------------------------------------------------ reading the result

/** The filled cell nearest a point (its number among the filled ones), -1: none near. */
export function cellNear(r: FeaResult, p: Vec3): number {
  const [nx, ny, nz] = r.dims;
  const ci = [0, 1, 2].map((k) => Math.floor((p[k] - r.origin[k]) / r.h[k]));
  let best = -1;
  let bd = Infinity;
  for (let dk = -1; dk <= 1; dk++)
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        const i = ci[0] + di, j = ci[1] + dj, k = ci[2] + dk;
        if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) continue;
        const c = r.cell[(k * ny + j) * nx + i];
        if (c < 0) continue;
        const d = (r.origin[0] + (i + 0.5) * r.h[0] - p[0]) ** 2 + (r.origin[1] + (j + 0.5) * r.h[1] - p[1]) ** 2 + (r.origin[2] + (k + 0.5) * r.h[2] - p[2]) ** 2;
        if (d < bd) {
          bd = d;
          best = c;
        }
      }
  return best;
}

/** The displacement at a point (blended from the corners of the cell it is in). */
export function displacementAt(r: FeaResult, p: Vec3): Vec3 {
  const [nx, ny, nz] = r.dims;
  const NX = nx + 1, NY = ny + 1;
  const t = [0, 1, 2].map((k) => Math.max(0, Math.min(r.dims[k] - 1e-9, (p[k] - r.origin[k]) / r.h[k])));
  const i = Math.floor(t[0]), j = Math.floor(t[1]), k = Math.min(nz - 1, Math.floor(t[2]));
  const fx = t[0] - i, fy = t[1] - j, fz = t[2] - k;
  const out: Vec3 = [0, 0, 0];
  for (let q = 0; q < 8; q++) {
    const a = q & 1, b = (q >> 1) & 1, c = (q >> 2) & 1;
    const w = (a ? fx : 1 - fx) * (b ? fy : 1 - fy) * (c ? fz : 1 - fz);
    const n = ((k + c) * NY + (j + b)) * NX + (i + a);
    out[0] += w * r.u[n * 3];
    out[1] += w * r.u[n * 3 + 1];
    out[2] += w * r.u[n * 3 + 2];
  }
  return out;
}

/** Blue → green → yellow → red for 0…1. */
export function heat(t: number): Vec3 {
  const x = Math.max(0, Math.min(1, t));
  const stops: Vec3[] = [
    [0.15, 0.3, 0.95],
    [0.1, 0.8, 0.9],
    [0.2, 0.85, 0.3],
    [0.98, 0.85, 0.15],
    [0.9, 0.15, 0.1],
  ];
  const f = x * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(f));
  const s = f - i;
  return [0, 1, 2].map((k) => stops[i][k] + (stops[i + 1][k] - stops[i][k]) * s) as Vec3;
}
