// Airflow round bodies (a wind tunnel): the bodies put in a box of small equal cubes, air let in at one end at an even
// speed and out at the other, and the flow worked out cube by cube with the lattice Boltzmann method (D3Q19: each cube
// keeps how much air moves in each of 19 directions; each step it streams to the neighbours and relaxes towards
// equilibrium, with a sub-grid eddy viscosity so a coarse grid stays steady). Air that meets a body bounces back; what it
// gives the body on the way is the force (drag along the flow, the rest across it). Plain functions, nothing of the
// page: tests/airflow.test.ts runs them, analysis/airflowWorker.ts runs them off the page's thread.
//
// What it is: an estimate. The grid is coarse (tens of cubes across the body) and the air in it far more viscous than
// real air at that size and speed (a low Reynolds number), so coefficients come out near, not at, a real tunnel's -
// good to compare shapes and see where the air goes and presses.

export type Vec3 = [number, number, number];
/** Which way the air blows. */
export type FlowDir = "+x" | "-x" | "+y" | "-y" | "+z" | "-z";

// D3Q19: rest, the six faces, the twelve edges.
const CX = [0, 1, -1, 0, 0, 0, 0, 1, -1, 1, -1, 1, -1, 1, -1, 0, 0, 0, 0];
const CY = [0, 0, 0, 1, -1, 0, 0, 1, -1, -1, 1, 0, 0, 0, 0, 1, -1, 1, -1];
const CZ = [0, 0, 0, 0, 0, 1, -1, 0, 0, 0, 0, 1, -1, -1, 1, 1, -1, -1, 1];
const W = [1 / 3, ...Array(6).fill(1 / 18), ...Array(12).fill(1 / 36)] as number[];
const OPP = CX.map((_, q) => CX.findIndex((_, r) => CX[r] === -CX[q] && CY[r] === -CY[q] && CZ[r] === -CZ[q]));

/** World → grid: a signed axis swap putting the flow along +x of the grid (rows: grid x, y, z in world terms). */
export function flowFrame(dir: FlowDir): number[][] {
  const s = dir[0] === "-" ? -1 : 1;
  // Across the flow: the other two axes, in turn (right-handed).
  if (dir[1] === "x") return [[s, 0, 0], [0, s, 0], [0, 0, 1]];
  if (dir[1] === "y") return [[0, s, 0], [0, 0, s], [1, 0, 0]];
  return [[0, 0, s], [s, 0, 0], [0, 1, 0]];
}

export interface Grid {
  dims: [number, number, number];
  /** Size of a cube (mm). */
  h: number;
  /** World point at the grid's corner (0, 0, 0). */
  origin: Vec3;
  frame: number[][];
}

/** The world point of a grid position (continuous: a cube's centre is at i + 0.5). */
export function toWorld(g: Grid, l: Vec3): Vec3 {
  const d = [l[0] * g.h, l[1] * g.h, l[2] * g.h];
  const f = g.frame;
  // (The frame is a signed swap: its inverse is its transpose.)
  return [g.origin[0] + f[0][0] * d[0] + f[1][0] * d[1] + f[2][0] * d[2], g.origin[1] + f[0][1] * d[0] + f[1][1] * d[1] + f[2][1] * d[2], g.origin[2] + f[0][2] * d[0] + f[1][2] * d[1] + f[2][2] * d[2]];
}
export function toGrid(g: Grid, p: Vec3): Vec3 {
  const d = [p[0] - g.origin[0], p[1] - g.origin[1], p[2] - g.origin[2]];
  const f = g.frame;
  return [(f[0][0] * d[0] + f[0][1] * d[1] + f[0][2] * d[2]) / g.h, (f[1][0] * d[0] + f[1][1] * d[1] + f[1][2] * d[2]) / g.h, (f[2][0] * d[0] + f[2][1] * d[1] + f[2][2] * d[2]) / g.h];
}

/**
 * The tunnel round the bodies: `n` cubes across, twice that along the flow; a body length of room in front, two
 * behind and one at each side (so the air goes round, not squeezed).
 */
export function tunnelFor(positions: ArrayLike<number>, dir: FlowDir, n: number): Grid {
  const frame = flowFrame(dir);
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    const p = [positions[i], positions[i + 1], positions[i + 2]];
    for (let r = 0; r < 3; r++) {
      const v = frame[r][0] * p[0] + frame[r][1] * p[1] + frame[r][2] * p[2];
      lo[r] = Math.min(lo[r], v);
      hi[r] = Math.max(hi[r], v);
    }
  }
  const size = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
  const big = Math.max(...size) || 1;
  const dims: [number, number, number] = [2 * n, n, n];
  const h = Math.max((size[0] + 3 * big) / dims[0], (size[1] + 2 * big) / dims[1], (size[2] + 2 * big) / dims[2]);
  // In front: a body length (or what the length leaves); centred across.
  const front = Math.min(big, (dims[0] * h - size[0]) / 3);
  const start: Vec3 = [lo[0] - front, (lo[1] + hi[1]) / 2 - (dims[1] * h) / 2, (lo[2] + hi[2]) / 2 - (dims[2] * h) / 2];
  // The corner back in world terms (the frame's transpose).
  const origin: Vec3 = [0, 1, 2].map((k) => frame[0][k] * start[0] + frame[1][k] * start[1] + frame[2][k] * start[2]) as Vec3;
  return { dims, h, origin, frame };
}

/**
 * Which cubes are inside the bodies: a ray along the grid's x through each row of cube centres, inside between
 * crossings of the surface (closed meshes).
 */
export function voxelize(g: Grid, meshes: { positions: ArrayLike<number>; indices: ArrayLike<number> }[]): Uint8Array {
  const [nx, ny, nz] = g.dims;
  const solid = new Uint8Array(nx * ny * nz);
  const hits: number[][] = Array.from({ length: ny * nz }, () => []);
  for (const m of meshes) {
    const n = m.positions.length / 3;
    const l = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) {
      const p = toGrid(g, [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]]);
      l[i * 3] = p[0];
      l[i * 3 + 1] = p[1];
      l[i * 3 + 2] = p[2];
    }
    for (let t = 0; t + 2 < m.indices.length; t += 3) {
      const a = m.indices[t] * 3, b = m.indices[t + 1] * 3, c = m.indices[t + 2] * 3;
      const y0 = Math.min(l[a + 1], l[b + 1], l[c + 1]), y1 = Math.max(l[a + 1], l[b + 1], l[c + 1]);
      const z0 = Math.min(l[a + 2], l[b + 2], l[c + 2]), z1 = Math.max(l[a + 2], l[b + 2], l[c + 2]);
      for (let y = Math.max(0, Math.ceil(y0 - 0.5)); y <= Math.min(ny - 1, Math.floor(y1 - 0.5)); y++)
        for (let z = Math.max(0, Math.ceil(z0 - 0.5)); z <= Math.min(nz - 1, Math.floor(z1 - 0.5)); z++) {
          // (Nudged off the cube centre, so a ray never runs exactly along an edge.)
          const py = y + 0.5 + 1.3e-5, pz = z + 0.5 + 0.7e-5;
          const ey1 = l[b + 1] - l[a + 1], ez1 = l[b + 2] - l[a + 2], ey2 = l[c + 1] - l[a + 1], ez2 = l[c + 2] - l[a + 2];
          const det = ey1 * ez2 - ey2 * ez1;
          if (Math.abs(det) < 1e-12) continue;
          const dy = py - l[a + 1], dz = pz - l[a + 2];
          const u = (dy * ez2 - ey2 * dz) / det, v = (ey1 * dz - dy * ez1) / det;
          if (u < 0 || v < 0 || u + v > 1) continue;
          hits[y + ny * z].push(l[a] + u * (l[b] - l[a]) + v * (l[c] - l[a]));
        }
    }
  }
  for (let y = 0; y < ny; y++)
    for (let z = 0; z < nz; z++) {
      const xs = hits[y + ny * z].sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x <= Math.min(nx - 1, Math.floor(xs[k + 1] - 0.5)); x++) solid[x + nx * (y + ny * z)] = 1;
    }
  return solid;
}

export interface FlowInput {
  dims: [number, number, number];
  solid: Uint8Array;
  /** Steps (none: enough for the air to pass the tunnel's length twice). */
  steps?: number;
  progress?: (f: number) => void;
}

export interface FlowResult {
  dims: [number, number, number];
  solid: Uint8Array;
  /** Air speed in each cube, in units of the speed let in (x, y, z of the grid). */
  u: Float32Array;
  /** Pressure in each cube as a pressure coefficient: (p − p∞) / (½ ρ v²). */
  cp: Float32Array;
  /** Force coefficients along the grid's x (drag), y and z: F / (½ ρ v² A), A the frontal area. */
  coeff: Vec3;
  /** Frontal area (cubes: the bodies seen from upstream). */
  area: number;
  /** The force coefficients over the last steps: how steady the flow got (largest less smallest drag coefficient). */
  wobble: number;
  /** The lattice Reynolds number (speed × frontal width ÷ viscosity, before the eddy part). */
  re: number;
  steps: number;
}

/** The lattice speed let in, and the air's own relaxation time (the eddy part comes on top). */
export const U0 = 0.08;
const TAU0 = 0.51;
const CS2 = 0.17 * 0.17;

/** Air through the tunnel round the solid cubes (lattice Boltzmann, D3Q19, BGK with Smagorinsky eddies). */
export function solveFlow(inp: FlowInput): FlowResult {
  const [nx, ny, nz] = inp.dims;
  const N = nx * ny * nz;
  const solid = inp.solid;
  const steps = inp.steps ?? Math.round((2 * nx) / U0);
  let f = new Float32Array(19 * N);
  let g = new Float32Array(19 * N);
  const feq = (q: number, rho: number, ux: number, uy: number, uz: number) => {
    const cu = 3 * (CX[q] * ux + CY[q] * uy + CZ[q] * uz);
    return W[q] * rho * (1 + cu + 0.5 * cu * cu - 1.5 * (ux * ux + uy * uy + uz * uz));
  };
  // The air starts still and the speed let in rises smoothly over the first third (a sudden start sends pressure
  // waves up and down the tunnel that take long to die away).
  for (let i = 0; i < N; i++) if (!solid[i]) for (let q = 0; q < 19; q++) f[q * N + i] = W[q];
  const ramp = Math.max(1, Math.round(steps / 3));
  let inflow = CX.map(() => 0);
  // Frontal area: the rows (y, z) that hold any solid cube.
  let area = 0;
  let width = 0;
  for (let z = 0; z < nz; z++) {
    let rowAny = 0;
    for (let y = 0; y < ny; y++) {
      let any = 0;
      for (let x = 0; x < nx && !any; x++) any = solid[x + nx * (y + ny * z)];
      area += any;
      rowAny += any;
    }
    width = Math.max(width, rowAny);
  }
  const forces: Vec3[] = [];
  const pop = new Float64Array(19);
  const tail = Math.max(1, Math.round(steps * 0.25));
  for (let s = 0; s < steps; s++) {
    const counting = s >= steps - tail;
    const k = s >= ramp ? 1 : Math.sin(((s / ramp) * Math.PI) / 2) ** 2;
    inflow = CX.map((_, q) => feq(q, 1, U0 * k, 0, 0));
    let fx = 0, fy = 0, fz = 0;
    for (let z = 0; z < nz; z++)
      for (let y = 0; y < ny; y++) {
        const row = nx * (y + ny * z);
        for (let x = 0; x < nx; x++) {
          const i = row + x;
          if (solid[i]) continue;
          if (x === 0) {
            for (let q = 0; q < 19; q++) g[q * N + i] = inflow[q];
            continue;
          }
          if (x === nx - 1) {
            // Out: the pressure held at the free stream's (density 1), the air leaving as it came to the end.
            let r0 = 0, ox = 0, oy = 0, oz = 0;
            for (let q = 0; q < 19; q++) {
              const v = g[q * N + i - 1];
              r0 += v;
              ox += v * CX[q];
              oy += v * CY[q];
              oz += v * CZ[q];
            }
            for (let q = 0; q < 19; q++) g[q * N + i] = feq(q, 1, ox / r0, oy / r0, oz / r0);
            continue;
          }
          // Pulled from the neighbours (across: wrapped round), bounced back off solid cubes.
          let rho = 0, mx = 0, my = 0, mz = 0;
          for (let q = 0; q < 19; q++) {
            const sx = x - CX[q];
            let sy = y - CY[q];
            let sz = z - CZ[q];
            if (sy < 0) sy += ny;
            else if (sy >= ny) sy -= ny;
            if (sz < 0) sz += nz;
            else if (sz >= nz) sz -= nz;
            const j = sx + nx * (sy + ny * sz);
            let v: number;
            if (solid[j]) {
              v = f[OPP[q] * N + i];
              if (counting) {
                fx -= 2 * v * CX[q];
                fy -= 2 * v * CY[q];
                fz -= 2 * v * CZ[q];
              }
            } else v = f[q * N + j];
            pop[q] = v;
            rho += v;
            mx += v * CX[q];
            my += v * CY[q];
            mz += v * CZ[q];
          }
          const ux = mx / rho, uy = my / rho, uz = mz / rho;
          // The eddy viscosity from the non-equilibrium stress (Smagorinsky).
          let pxx = 0, pyy = 0, pzz = 0, pxy = 0, pxz = 0, pyz = 0;
          for (let q = 0; q < 19; q++) {
            const ne = pop[q] - feq(q, rho, ux, uy, uz);
            pxx += CX[q] * CX[q] * ne;
            pyy += CY[q] * CY[q] * ne;
            pzz += CZ[q] * CZ[q] * ne;
            pxy += CX[q] * CY[q] * ne;
            pxz += CX[q] * CZ[q] * ne;
            pyz += CY[q] * CZ[q] * ne;
          }
          const Q = Math.sqrt(pxx * pxx + pyy * pyy + pzz * pzz + 2 * (pxy * pxy + pxz * pxz + pyz * pyz));
          const tau = 0.5 * (TAU0 + Math.sqrt(TAU0 * TAU0 + (18 * Math.SQRT2 * CS2 * Q) / rho));
          const om = 1 / tau;
          for (let q = 0; q < 19; q++) g[q * N + i] = pop[q] - om * (pop[q] - feq(q, rho, ux, uy, uz));
        }
      }
    if (counting) forces.push([fx, fy, fz]);
    const t = f;
    f = g;
    g = t;
    if (inp.progress && s % 20 === 0) inp.progress(s / steps);
  }
  // The flow at the end: speed and pressure in each cube.
  const u = new Float32Array(3 * N);
  const cp = new Float32Array(N);
  const dyn = 0.5 * U0 * U0;
  // The free stream's pressure: as a tunnel measures it, upstream (the cross-section two cubes in from the inlet).
  let ref = 0, refN = 0;
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++) {
      const i = 2 + nx * (y + ny * z);
      if (solid[i]) continue;
      for (let q = 0; q < 19; q++) ref += f[q * N + i];
      refN++;
    }
  ref = refN ? ref / refN : 1;
  for (let i = 0; i < N; i++) {
    if (solid[i]) continue;
    let rho = 0, mx = 0, my = 0, mz = 0;
    for (let q = 0; q < 19; q++) {
      const v = f[q * N + i];
      rho += v;
      mx += v * CX[q];
      my += v * CY[q];
      mz += v * CZ[q];
    }
    u[3 * i] = mx / rho / U0;
    u[3 * i + 1] = my / rho / U0;
    u[3 * i + 2] = mz / rho / U0;
    cp[i] = (rho - ref) / 3 / dyn;
  }
  const mean: Vec3 = [0, 0, 0];
  for (const F of forces) for (let k = 0; k < 3; k++) mean[k] += F[k] / forces.length;
  const per = area ? dyn * area : 1;
  const cds = forces.map((F) => F[0] / per);
  const nu0 = (TAU0 - 0.5) / 3;
  return {
    dims: inp.dims,
    solid,
    u,
    cp,
    coeff: [mean[0] / per, mean[1] / per, mean[2] / per],
    area,
    wobble: cds.length ? Math.max(...cds) - Math.min(...cds) : 0,
    re: (U0 * width) / nu0,
    steps,
  };
}

/** The flow's speed at a grid position (trilinear between cube centres; 0 in solid cubes). */
export function speedAt(r: Pick<FlowResult, "dims" | "u" | "solid">, p: Vec3): Vec3 {
  const [nx, ny, nz] = r.dims;
  const x = Math.min(nx - 1.001, Math.max(0, p[0] - 0.5)), y = Math.min(ny - 1.001, Math.max(0, p[1] - 0.5)), z = Math.min(nz - 1.001, Math.max(0, p[2] - 0.5));
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  const tx = x - x0, ty = y - y0, tz = z - z0;
  const out: Vec3 = [0, 0, 0];
  for (let c = 0; c < 8; c++) {
    const dx = c & 1, dy = (c >> 1) & 1, dz = (c >> 2) & 1;
    const w = (dx ? tx : 1 - tx) * (dy ? ty : 1 - ty) * (dz ? tz : 1 - tz);
    const i = x0 + dx + nx * (y0 + dy + ny * (z0 + dz));
    for (let k = 0; k < 3; k++) out[k] += w * r.u[3 * i + k];
  }
  return out;
}

/**
 * Lines the air follows: from points spread over the inlet in front of the bodies (`n` × `n` across their frontal
 * box, a little wider), traced through the flow. Grid positions, with the speed (× the speed let in) at each.
 */
export function streamlines(r: Pick<FlowResult, "dims" | "u" | "solid">, n = 7): { pts: Vec3[]; speed: number[] }[] {
  const [nx, ny, nz] = r.dims;
  let y0 = ny, y1 = 0, z0 = nz, z1 = 0;
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++)
        if (r.solid[x + nx * (y + ny * z)]) {
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y + 1);
          z0 = Math.min(z0, z);
          z1 = Math.max(z1, z + 1);
        }
  if (y0 >= y1) ((y0 = ny / 4), (y1 = (3 * ny) / 4), (z0 = nz / 4), (z1 = (3 * nz) / 4));
  const pad = 0.25;
  const ya = y0 - (y1 - y0) * pad, yb = y1 + (y1 - y0) * pad, za = z0 - (z1 - z0) * pad, zb = z1 + (z1 - z0) * pad;
  const lines: { pts: Vec3[]; speed: number[] }[] = [];
  for (let a = 0; a < n; a++)
    for (let b = 0; b < n; b++) {
      let p: Vec3 = [1.5, ya + ((yb - ya) * (a + 0.5)) / n, za + ((zb - za) * (b + 0.5)) / n];
      const pts: Vec3[] = [p];
      const speed: number[] = [Math.hypot(...speedAt(r, p))];
      for (let s = 0; s < nx * 6; s++) {
        const v1 = speedAt(r, p);
        const m1 = Math.hypot(...v1);
        if (m1 < 1e-3) break;
        const h = 0.5 / Math.max(m1, 0.2);
        const mid: Vec3 = [p[0] + v1[0] * h * 0.5, p[1] + v1[1] * h * 0.5, p[2] + v1[2] * h * 0.5];
        const v2 = speedAt(r, mid);
        p = [p[0] + v2[0] * h, p[1] + v2[1] * h, p[2] + v2[2] * h];
        if (p[0] < 0 || p[0] > nx - 1 || p[1] < 0 || p[1] > ny || p[2] < 0 || p[2] > nz) break;
        const cell = Math.floor(p[0]) + nx * (Math.floor(p[1]) + ny * Math.floor(p[2]));
        if (r.solid[cell]) break;
        if (s % 2 === 1) {
          pts.push(p);
          speed.push(Math.hypot(...v2));
        }
      }
      if (pts.length > 2) lines.push({ pts, speed });
    }
  return lines;
}

/** The pressure coefficient next to a surface point (its outward normal given): the nearest cube of air along it. */
export function cpNear(r: Pick<FlowResult, "dims" | "cp" | "solid">, p: Vec3, normal: Vec3): number {
  const [nx, ny, nz] = r.dims;
  for (const d of [0.9, 1.6, 2.4, 3.2]) {
    const x = Math.floor(p[0] + normal[0] * d), y = Math.floor(p[1] + normal[1] * d), z = Math.floor(p[2] + normal[2] * d);
    if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue;
    const i = x + nx * (y + ny * z);
    if (!r.solid[i]) return r.cp[i];
  }
  return 0;
}

/** Air at sea level (kg/m³). */
export const AIR = 1.225;

/** A force coefficient as newtons at a real speed (m/s) on a frontal area in mm². */
export const newtons = (coeff: number, speed: number, areaMm2: number) => coeff * 0.5 * AIR * speed * speed * (areaMm2 / 1e6);
