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

import { endLift } from "./blades";
import { addMoments, openStep, stepPlain, vectorStep, type OpenCells } from "./latticeStep";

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

/**
 * World → grid for wind at an angle: the direction `dir` tilted up by `pitch` degrees (the air rising into the body:
 * the angle of attack) and turned by `yaw` degrees about the up direction (world Z; world X when the wind blows along
 * Z). Rows: the wind (grid x), the side (grid y) and the lift (grid z, square to the wind, upwards). No angle: the
 * plain swap of flowFrame.
 */
export function windFrame(dir: FlowDir, pitch = 0, yaw = 0): number[][] {
  if (!pitch && !yaw) return flowFrame(dir);
  const d = flowFrame(dir)[0];
  const up: Vec3 = dir[1] === "z" ? [1, 0, 0] : [0, 0, 1];
  const a = (pitch * Math.PI) / 180, b = (yaw * Math.PI) / 180;
  let w: Vec3 = [Math.cos(a) * d[0] + Math.sin(a) * up[0], Math.cos(a) * d[1] + Math.sin(a) * up[1], Math.cos(a) * d[2] + Math.sin(a) * up[2]];
  // Turned about `up` (Rodrigues).
  const k = up;
  const kw = k[0] * w[0] + k[1] * w[1] + k[2] * w[2];
  const kx: Vec3 = [k[1] * w[2] - k[2] * w[1], k[2] * w[0] - k[0] * w[2], k[0] * w[1] - k[1] * w[0]];
  w = [0, 1, 2].map((i) => w[i] * Math.cos(b) + kx[i] * Math.sin(b) + k[i] * kw * (1 - Math.cos(b))) as Vec3;
  const wu = w[0] * up[0] + w[1] * up[1] + w[2] * up[2];
  let l: Vec3 = [up[0] - wu * w[0], up[1] - wu * w[1], up[2] - wu * w[2]];
  const ll = Math.hypot(...l);
  if (ll < 1e-9) throw new Error("the wind may not blow straight along the up direction");
  l = [l[0] / ll, l[1] / ll, l[2] / ll];
  const side: Vec3 = [l[1] * w[2] - l[2] * w[1], l[2] * w[0] - l[0] * w[2], l[0] * w[1] - l[1] * w[0]];
  return [w, side, l];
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
 *
 * `behind`: that many more body lengths of room behind the bodies (to see where the air goes on); the cubes and the
 * room in front stay as they are.
 */
export function tunnelFor(positions: ArrayLike<number>, dir: FlowDir, n: number, frameIn?: number[][], behind = 0): Grid {
  const frame = frameIn ?? flowFrame(dir);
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
  if (behind > 0) dims[0] += Math.ceil((behind * big) / h);
  // The corner back in world terms (the frame's transpose).
  const origin: Vec3 = [0, 1, 2].map((k) => frame[0][k] * start[0] + frame[1][k] * start[1] + frame[2][k] * start[2]) as Vec3;
  return { dims, h, origin, frame };
}

/**
 * Which cubes are inside the bodies: a ray along the grid's x through each row of cube centres, inside between
 * crossings of the surface (closed meshes).
 */
/**
 * The cubes a surface passes through (each triangle against each cube near it, the cube's closed box a hair bigger:
 * separating axes), but not triangles `skip` says (by their middle and normal).
 */
export function surfaceCells(g: Grid, meshes: { positions: ArrayLike<number>; indices: ArrayLike<number> }[], skip?: (c: Vec3, n: Vec3) => boolean): Uint8Array {
  const [nx, ny, nz] = g.dims;
  const out = new Uint8Array(nx * ny * nz);
  const e = 0.5 + 1e-4;
  for (const m of meshes) {
    const P = m.positions, I = m.indices;
    for (let t = 0; t + 2 < I.length; t += 3) {
      const w = [I[t], I[t + 1], I[t + 2]].map((k) => [P[3 * k], P[3 * k + 1], P[3 * k + 2]] as Vec3);
      const u: Vec3 = [w[1][0] - w[0][0], w[1][1] - w[0][1], w[1][2] - w[0][2]];
      const v: Vec3 = [w[2][0] - w[0][0], w[2][1] - w[0][1], w[2][2] - w[0][2]];
      const nn: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const L = Math.hypot(nn[0], nn[1], nn[2]);
      if (L < 1e-12) continue;
      if (skip) {
        const c: Vec3 = [(w[0][0] + w[1][0] + w[2][0]) / 3, (w[0][1] + w[1][1] + w[2][1]) / 3, (w[0][2] + w[1][2] + w[2][2]) / 3];
        if (skip(c, [nn[0] / L, nn[1] / L, nn[2] / L])) continue;
      }
      const q = w.map((p) => toGrid(g, p));
      const lo = [0, 1, 2].map((k) => Math.max(0, Math.floor(Math.min(q[0][k], q[1][k], q[2][k]) - 1e-4)));
      const hi = [0, 1, 2].map((k, j) => Math.min([nx, ny, nz][j] - 1, Math.floor(Math.max(q[0][k], q[1][k], q[2][k]) + 1e-4)));
      const f = [0, 1, 2].map((k) => [q[(k + 1) % 3][0] - q[k][0], q[(k + 1) % 3][1] - q[k][1], q[(k + 1) % 3][2] - q[k][2]]);
      const n = [(f[0][1] * f[1][2] - f[0][2] * f[1][1]), (f[0][2] * f[1][0] - f[0][0] * f[1][2]), (f[0][0] * f[1][1] - f[0][1] * f[1][0])];
      // The axes: the box's three, the triangle's normal, the nine edge × box-axis crosses.
      const axes: number[][] = [n];
      for (const d of f) axes.push([0, -d[2], d[1]], [d[2], 0, -d[0]], [-d[1], d[0], 0]);
      for (let z = lo[2]; z <= hi[2]; z++)
        for (let y = lo[1]; y <= hi[1]; y++)
          for (let x = lo[0]; x <= hi[0]; x++) {
            const c = [x + 0.5, y + 0.5, z + 0.5];
            let hit = true;
            for (const a of axes) {
              const r = e * (Math.abs(a[0]) + Math.abs(a[1]) + Math.abs(a[2]));
              if (r < 1e-12) continue;
              let mn = Infinity, mx = -Infinity;
              for (const p of q) {
                const s = a[0] * (p[0] - c[0]) + a[1] * (p[1] - c[1]) + a[2] * (p[2] - c[2]);
                ((mn = Math.min(mn, s)), (mx = Math.max(mx, s)));
              }
              if (mn > r || mx < -r) { hit = false; break; }
            }
            if (hit) out[x + nx * (y + ny * z)] = 1;
          }
    }
  }
  return out;
}

/**
 * The bodies' cubes, walls thinner than a cube kept (a shelled box, sheet metal: no cube's middle in them, so the
 * cubes by their middles leave them out, or let the air through them): with every cube a surface passes through
 * when those are many more (four times) than the cubes inside. `thin`: so taken.
 */
export function solidOf(g: Grid, meshes: { positions: ArrayLike<number>; indices: ArrayLike<number> }[]): { solid: Uint8Array; thin: boolean } {
  const solid = voxelize(g, meshes);
  const wall = surfaceCells(g, meshes);
  let s = 0, w = 0;
  for (let i = 0; i < solid.length; i++) ((s += solid[i]), (w += wall[i] && !solid[i] ? 1 : 0));
  if (w <= 4 * s) return { solid, thin: false };
  for (let i = 0; i < solid.length; i++) if (wall[i]) solid[i] = 1;
  return { solid, thin: true };
}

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
  /** How far the mean coefficients may be off because the air was not followed for ever (their standard error, from the
   *  means of eight stretches of the time they are counted over). */
  spread: Vec3;
  /** The lattice Reynolds number (speed × frontal width ÷ viscosity, before the eddy part). */
  re: number;
  steps: number;
}

/** The lattice speed let in, and the air's own relaxation time (the eddy part comes on top). */
export const U0 = 0.08;
export const TAU0 = 0.51;
const CS2 = 0.17 * 0.17;

/** What each cube is: air, solid, air let in at a set speed, or open to the room (the pressure held). */
export const AIRC = 0, SOLID = 1, INLET = 2, OPEN = 3;

export interface LatticeInput {
  dims: [number, number, number];
  kind: Uint8Array;
  /** The speed let in at each INLET cube (lattice units, three per cube; ramped up over the first third). */
  inU?: Float32Array;
  /** For each INLET cube, the air cube whose density it takes (−1: density 1). A duct's inlet has to push against
   *  the part's resistance, so its pressure floats; a tunnel's stays at the free stream's. */
  inRho?: Int32Array;
  /** For OPEN cubes, the density held there (none: 1 everywhere): a finer grid's edges get the tunnel's pressure. */
  openRho?: Float32Array;
  /** Wrapped round across (the tunnel's sides): else the cubes at the box's edge must not be air. */
  wrap?: boolean;
  /** Wrapped round along x too (a pipe with no ends: for tests of a flow settled all along it). */
  wrapX?: boolean;
  /** The speed the air starts at (lattice units; none: still). */
  init?: Vec3;
  /** The law of the wall (real air on a coarse grid): per air cube next to a wall, how far its centre is from it
   *  (cubes; 0: not next to one). The wall's bounce then only pushes back across the wall: what it takes along the
   *  wall is handed back, and the cube is dragged instead by the law of the wall's stress over the wall's area in it
   *  (viscous layer, then the log law). On a grid a few cubes across a channel the bounce alone - with the eddy model
   *  seeing a steep slope at the wall - drags many times too hard. */
  wallDist?: Float32Array;
  /** The law of the wall only where the air by the wall runs on with the free stream (this way): where it runs back
   *  against it - in the bubble behind where the flow comes off a body - the plain bounce instead (the law, a flow
   *  along a wall that it stays on, does not hold there). */
  attachedAlong?: Vec3;
  /** The eddies' size squared (cubes²) per cube, in place of Smagorinsky's (0.17 cube)². */
  mix2?: Float32Array;
  /** Off: the plain JavaScript step even where the browser has vectors (tests). */
  vectors?: boolean;
  /** Steps over which the speed let in rises (none: a third of them all). */
  ramp?: number;
  /** Stop (and say so: `wild`) once the air runs faster than this anywhere (lattice units; the method holds well below
   *  its speed of sound, 0.58) or its numbers are lost. */
  tooFast?: number;
  /** Most steps. */
  steps: number;
  /** The air's own relaxation time (0.5 + 3 × its viscosity in lattice units). */
  tau0?: number;
  /** Regularised collision: steadier when the viscosity is thin (real air at real sizes). */
  regular?: boolean;
  /** Where a wall cuts each link: the fraction of the way from an air cube's centre to the solid one's (19 per cube,
   *  link q is the one pulled from i − c_q; below 0 not known - the wall half way). Walls where the surface is, not on
   *  the cubes' steps. */
  walls?: Float32Array;
  /** A fan: a layer of cubes pushing the air along `dir`; `force` gives the push (per cube, lattice) for the flux
   *  through it (cubes² × lattice speed). `thick`: how many cubes thick the layer is along `dir`. */
  fan?: {
    cells: Int32Array;
    /** How many cubes it has in all, where this lattice is only a part of one (latticeParts.ts). */
    all?: number;
    dir: Vec3;
    thick: number;
    force: (flux: number) => number;
    /** Spinning blades: per fan cube (3 each, in the order of `cells`) the way round the axis over ω r (lattice).
     *  The blades turn the air as they push it: by Euler's turbine rule c_θ = Δp / (ρ ω r), so a push across of
     *  the push along × the axial speed / (ω r). */
    swirl?: Float32Array;
    /** A fan worked out from its blades (in place of `force`'s curve): per fan cube the way round in the turning
     *  direction (3 each), its radius (cubes), the blades' angle there (rad, from the turning plane), and
     *  count × chord / (2π r × thick) - the blades' share of the ring the cube sits in; ω (rad per step). Each cube
     *  is pushed by the lift and drag of the blades' section going through the air at its speed (blade elements). */
    blades?: { round: Float32Array; r: Float32Array; beta: Float32Array; share: Float32Array; omega: number;
      /** Of a lone blade's lift, what the ones beside it leave (blades.ts); how far from the end each cube is, and how
       *  open it is past the ends. */
      row?: Float32Array; past?: Float32Array; open?: number };
  };
  /** Forces on the solid counted over this last share of the steps (0: not counted). */
  tail?: number;
  /** Stop early once this settles (checked every 250 steps after the ramp: two checks within 0.3%). */
  settle?: (f: Float32Array, N: number) => number;
  progress?: (f: number) => void;
}

export interface LatticeOut {
  rho: Float32Array;
  /** Speed in each cube (lattice units, x y z). */
  u: Float32Array;
  /** The force on the solid at each counted step (lattice units). */
  forces: Vec3[];
  steps: number;
  /** Stopped: the air ran faster than `tooFast` - this fast (or not a number). */
  wild?: number;
  /** The fan's last flux and push (lattice units). */
  fan?: { flux: number; force: number };
}

/** The law of the wall: κ and E of the log law (u⁺ = ln(E y⁺) / κ), and where it takes over from the viscous layer. */
const KAPPA = 0.41, E_WALL = 9.8, Y_LOG = 11.06;

/**
 * The law of the wall: the friction speed squared (u_τ², the wall's drag per area over the density) for air going
 * `u` past it at `yCell` from it: u⁺ = y⁺ in the viscous layer, the log law above y⁺ ≈ 11 (Newton's method for u_τ).
 */
export function wallFriction(u: number, yCell: number, nu: number): number {
  if (u < 1e-12) return 0;
  // The law read half a cube out at least: a cube whose centre is nearly on the wall still carries the speed of the
  // air round it, not that of the air a hair from the wall (read there, the drag would come out huge).
  const y = Math.max(yCell, 0.5);
  let ut = Math.sqrt((nu * u) / y);
  if ((y * ut) / nu > Y_LOG) {
    ut = (u * KAPPA) / Math.log(E_WALL * Y_LOG);
    for (let k = 0; k < 40; k++) {
      const lg = Math.log((E_WALL * y * ut) / nu);
      const next = Math.max(1e-12, ut - ((ut * lg) / KAPPA - u) / ((lg + 1) / KAPPA));
      const stop = Math.abs(next - ut) < 1e-9 * ut;
      ut = next;
      if (stop) break;
    }
  }
  return ut * ut;
}

/** The law of the wall's speed at `y` from the wall for the friction speed `ut`. */
export function wallSpeed(ut: number, y: number, nu: number): number {
  const yp = (y * ut) / nu;
  return yp < Y_LOG ? (ut * ut * y) / nu : (ut * Math.log(E_WALL * yp)) / KAPPA;
}

/** How far each air cube next to a wall is from it (cubes): along each link that hits the wall (the link's fraction
 *  where known, half way where not), the shortest. */
export function wallDistances(dims: [number, number, number], kind: Uint8Array, walls?: Float32Array): Float32Array {
  const [nx, ny, nz] = dims;
  const N = nx * ny * nz;
  const out = new Float32Array(N);
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const i = x + nx * (y + ny * z);
        if (kind[i] !== AIRC) continue;
        let d = Infinity;
        for (let q = 1; q < 19; q++) {
          const sx = x - CX[q], sy = y - CY[q], sz = z - CZ[q];
          if (sx < 0 || sy < 0 || sz < 0 || sx >= nx || sy >= ny || sz >= nz) continue;
          if (kind[sx + nx * (sy + ny * sz)] !== SOLID) continue;
          const qd = walls ? walls[q * N + i] : -1;
          d = Math.min(d, (qd >= 0 ? qd : 0.5) * (q <= 6 ? 1 : Math.SQRT2));
        }
        if (Number.isFinite(d)) out[i] = Math.max(0.05, d);
      }
  return out;
}

/**
 * The mixing length squared per air cube (cubes²): κ × its way to the nearest wall, at most `lmax` (in a pipe
 * Nikuradse's 0.14 of the radius at the middle: 0.07 of the width). The way by a chamfer distance over the 26
 * neighbours.
 */
export function mixingLengths(dims: [number, number, number], kind: Uint8Array, lmax: number, walls?: Float32Array): Float32Array {
  const [nx, ny, nz] = dims;
  const N = nx * ny * nz;
  const d = new Float32Array(N).fill(1e9);
  const near = wallDistances(dims, kind, walls);
  for (let i = 0; i < N; i++) if (kind[i] === SOLID) d[i] = 0;
  const offs: [number, number, number, number][] = [];
  for (let dz = -1; dz <= 1; dz++)
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) if (dx + nx * (dy + ny * dz) < 0) offs.push([dx, dy, dz, Math.hypot(dx, dy, dz)]);
  for (const pass of [1, -1])
    for (let k = 0; k < N; k++) {
      const i = pass === 1 ? k : N - 1 - k;
      if (d[i] === 0) continue;
      const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny));
      let best = d[i];
      for (const [dx, dy, dz, w] of offs) {
        const ax = x + pass * dx, ay = y + pass * dy, az = z + pass * dz;
        if (ax < 0 || ay < 0 || az < 0 || ax >= nx || ay >= ny || az >= nz) continue;
        const v = d[ax + nx * (ay + ny * az)] + w;
        if (v < best) best = v;
      }
      d[i] = best;
    }
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    if (kind[i] === SOLID) continue;
    const y = near[i] > 0 ? near[i] : d[i] - 0.5;
    const l = Math.min(KAPPA * Math.max(0, y), lmax);
    out[i] = l * l;
  }
  return out;
}

/** What a lattice's cubes are to each other, worked out once before its steps (latticePlan). */
export interface LatticePlan {
  /** The 19 directions lie this far apart in the flow's arrays. */
  M: number;
  /** Per cube next to a wall with the law of the wall its place in `wallGeo` (10 numbers each), else −1. */
  wallK: Int32Array | null;
  wallGeo: number[];
  /** Cubes open to the room, with the air next to each. */
  room: OpenCells;
  /** Those with no air next to them: they stay as they are, at this density. */
  lone: { at: number[]; rho: number[] };
  /** Per cube its place in the fan (from 1), 0: none. */
  fanMask: Int32Array | null;
  /** The cubes with air alone on every side, in groups by where they lie. */
  quick: { way: { yb: number; yf: number; zb: number; zf: number }; list: Int32Array }[];
  /** The others that move: by a wall, let in, a fan's. */
  others: Int32Array;
  notSolid: Int32Array;
}

/** The lattice set up. `mine` (a part of a bigger one, latticeParts.ts): only these cubes are worked out here, the
 *  others round them come from the parts they belong to. */
export function latticePlan(inp: LatticeInput, mine?: Uint8Array): LatticePlan {
  const [nx, ny, nz] = inp.dims;
  const N = nx * ny * nz;
  const kind = inp.kind;
  const walls = inp.walls;
  const wrap = !!inp.wrap;
  const wrapX = !!inp.wrapX;
  // The cubes next to a wall: per cube its wall's normal (into the air) and the wall's area in it (6 Σ w c·n over the
  // links that hit the wall: 1 for a flat face).
  const wallDist = inp.wallDist;
  const wallK = wallDist ? new Int32Array(N).fill(-1) : null;
  const wallGeo: number[] = [];
  if (wallDist && wallK)
    for (let i = 0; i < N; i++) {
      if (!(wallDist[i] > 0) || kind[i] !== AIRC) continue;
      const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny));
      let gx = 0, gy = 0, gz = 0;
      const hit: number[] = [];
      for (let q = 1; q < 19; q++) {
        let ax = x - CX[q];
        if (wrapX) ax = (ax + nx) % nx;
        let ay = y - CY[q], az = z - CZ[q];
        if (wrap) ((ay = (ay + ny) % ny), (az = (az + nz) % nz));
        if (ax < 0 || ay < 0 || az < 0 || ax >= nx || ay >= ny || az >= nz) continue;
        if (kind[ax + nx * (ay + ny * az)] !== SOLID) continue;
        hit.push(q);
        gx += W[q] * CX[q];
        gy += W[q] * CY[q];
        gz += W[q] * CZ[q];
      }
      const gl = Math.hypot(gx, gy, gz);
      if (gl < 1e-12) continue;
      const n = [gx / gl, gy / gl, gz / gl];
      let A = 0;
      // Its way from the wall: straight across (along the normal) - along a slanted link it reads too far.
      let yPerp = Infinity;
      for (const q of hit) {
        const cn = CX[q] * n[0] + CY[q] * n[1] + CZ[q] * n[2];
        A += 6 * W[q] * Math.max(0, cn);
        if (cn > 0.5) {
          const qd = walls ? walls[q * N + i] : -1;
          yPerp = Math.min(yPerp, (qd >= 0 ? qd : 0.5) * cn);
        }
      }
      const yw = Number.isFinite(yPerp) ? Math.max(0.05, yPerp) : wallDist[i];
      // The cube further out along the normal that no wall touches (the law is read from its speed - the cube next
      // to the wall carries the bounce's disturbance), and its way from the wall.
      let far = -1, farY = 0;
      for (const m of [1, 2, 3]) {
        const o = n.map((c) => Math.round(c * m));
        let bx = x + o[0];
        if (wrapX) bx = (bx + nx) % nx;
        let by = y + o[1], bz = z + o[2];
        if (wrap) ((by = (by + ny) % ny), (bz = (bz + nz) % nz));
        if (bx < 0 || by < 0 || bz < 0 || bx >= nx || by >= ny || bz >= nz) break;
        const j = bx + nx * (by + ny * bz);
        if (kind[j] !== AIRC) break;
        if (!(wallDist[j] > 0)) {
          far = j;
          farY = yw + o[0] * n[0] + o[1] * n[1] + o[2] * n[2];
          break;
        }
      }
      // What the bounce takes for the pressure alone (per unit density): 2 w c into the wall on each link that hits
      // it. Off a corner or an edge its part along the wall is the pressure pushing on the other face, not drag:
      // it is not handed back.
      let qx = 0, qy = 0, qz = 0;
      for (const q of hit) {
        qx -= 2 * W[q] * CX[q];
        qy -= 2 * W[q] * CY[q];
        qz -= 2 * W[q] * CZ[q];
      }
      wallK[i] = wallGeo.length / 10;
      wallGeo.push(n[0], n[1], n[2], A, yw, far, farY, qx, qy, qz);
    }
  // (The 19 directions a little further apart than the cubes are many: lying a round number of KB apart, they push each
  // other out of the processor's cache.)
  const M = N + 1061;
  const open: number[] = [];
  for (let i = 0; i < N; i++) if (kind[i] === OPEN && (!mine || mine[i])) open.push(i);
  // Each cube open to the room with the air next to it (six ways). One with none (an edge, a corner) stays as it is: still
  // air at the room's pressure.
  const room: OpenCells = { at: [], first: [0], next: [], rho: [] };
  const lone: LatticePlan["lone"] = { at: [], rho: [] };
  for (const i of open) {
    const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny));
    const n0 = room.next.length;
    for (const [dx, dy, dz] of [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]]) {
      const ax = x + dx;
      let ay = y + dy, az = z + dz;
      if (ax < 0 || ax >= nx) continue;
      if (wrap) ((ay = (ay + ny) % ny), (az = (az + nz) % nz));
      else if (ay < 0 || ay >= ny || az < 0 || az >= nz) continue;
      const j = ax + nx * (ay + ny * az);
      if (kind[j] === AIRC) room.next.push(j);
    }
    const r1 = inp.openRho ? inp.openRho[i] : 1;
    if (room.next.length === n0) {
      lone.at.push(i);
      lone.rho.push(r1);
      continue;
    }
    room.at.push(i);
    room.first.push(room.next.length);
    room.rho.push(r1);
  }
  const fanMask = inp.fan ? new Int32Array(N) : null;
  if (inp.fan && fanMask) inp.fan.cells.forEach((c, k) => (fanMask[c] = k + 1));
  // The cubes with air alone on every side go by the quick step (latticeStep.ts); the others by the loop here. In
  // groups by where they lie: inside, or at a side of a box wrapped round (their neighbours then at its far side).
  const groups = new Map<number, number[]>();
  const rest: number[] = [];
  for (let i = 0; i < N; i++) {
    const t = kind[i];
    if (t === SOLID || t === OPEN || (mine && !mine[i])) continue;
    const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny));
    const side = (y === 0 ? 1 : y === ny - 1 ? 2 : 0) + 3 * (z === 0 ? 1 : z === nz - 1 ? 2 : 0);
    let easy = t === AIRC && !(fanMask && fanMask[i]) && !(wallK && wallK[i] >= 0) && x > 0 && x < nx - 1 && (!side || wrap);
    for (let q = 1; q < 19 && easy; q++) easy = kind[x - CX[q] + nx * (((y - CY[q] + ny) % ny) + ny * ((z - CZ[q] + nz) % nz))] !== SOLID;
    if (!easy) rest.push(i);
    else if (groups.has(side)) groups.get(side)!.push(i);
    else groups.set(side, [i]);
  }
  const others = Int32Array.from(rest);
  const quick = [...groups].map(([side, list]) => {
    const Y = nx, Z = nx * ny, sy = side % 3, sz = (side - sy) / 3;
    const way = { yb: sy === 1 ? Y * (ny - 1) : -Y, yf: sy === 2 ? -Y * (ny - 1) : Y, zb: sz === 1 ? Z * (nz - 1) : -Z, zf: sz === 2 ? -Z * (nz - 1) : Z };
    return { way, list: Int32Array.from(list) as Int32Array };
  });
  const notSolid = Int32Array.from({ length: N }, (_, i) => i).filter((i) => kind[i] !== SOLID && (!mine || mine[i] === 1));
  return { M, wallK, wallGeo, room, lone, fanMask, quick, others, notSolid };
}

/** The equilibrium in direction q. */
const feq = (q: number, rho: number, ux: number, uy: number, uz: number) => {
  const cu = 3 * (CX[q] * ux + CY[q] * uy + CZ[q] * uz);
  return W[q] * rho * (1 + cu + 0.5 * cu * cu - 1.5 * (ux * ux + uy * uy + uz * uz));
};

/** The speed let in as a share of its full one at step `s`: it rises smoothly (a sudden start sends pressure waves up and
 *  down the tunnel that take long to die away). */
export const rampAt = (s: number, ramp: number) => (s >= ramp ? 1 : Math.sin(((s / ramp) * Math.PI) / 2) ** 2);
/** The steps the speed let in rises over. */
export const rampOf = (inp: LatticeInput) => Math.max(1, Math.round(inp.ramp ?? inp.steps / 3));
/** The steps at the end the forces and the mean are counted over. */
export const tailOf = (inp: LatticeInput) => (inp.tail ? Math.max(1, Math.round(inp.steps * inp.tail)) : 0);

/** What a step adds up over its cubes: the force on the solid, and the fan's flux and blades' push. */
export type StepSums = [fx: number, fy: number, fz: number, flux: number, blades: number];

/** A lattice on its way: a step at a time. */
export interface LatticeRun {
  plan: LatticePlan;
  /** The flow now (19 directions, plan.M apart). */
  f(): Float32Array;
  /** One step on: what it added up over its cubes. */
  step(s: number): StepSums;
  /** What the whole lattice added up (its parts' sums together): the force kept, the fan's push for the next step. */
  after(s: number, sum: StepSums): void;
  /** The fastest air's speed squared (NaN: the numbers are lost). */
  fastest(): number;
  out(steps: number): LatticeOut;
}

/** The flow of some cubes as density and speed (lattice units), from the 19 directions of `f`. */
export function momentsOf(f: Float32Array, M: number, i: number): [rho: number, ux: number, uy: number, uz: number] {
  let r = 0, mx = 0, my = 0, mz = 0;
  for (let q = 0; q < 19; q++) {
    const v = f[q * M + i];
    r += v;
    mx += v * CX[q];
    my += v * CY[q];
    mz += v * CZ[q];
  }
  return [r, mx / r, my / r, mz / r];
}

/** The flow at the start: still, or at `init`. */
export function latticeStart(inp: LatticeInput, plan: LatticePlan, f: Float32Array, g: Float32Array): void {
  const { M, lone } = plan;
  const [a, b, c] = inp.init ?? [0, 0, 0];
  for (let q = 0; q < 19; q++) {
    const v = feq(q, 1, a, b, c);
    for (let i = 0; i < inp.kind.length; i++) if (inp.kind[i] !== SOLID) f[q * M + i] = v;
    lone.at.forEach((i, k) => (f[q * M + i] = g[q * M + i] = feq(q, lone.rho[k], 0, 0, 0)));
  }
}

/** The air through the box of cubes (lattice Boltzmann, D3Q19, BGK or regularised, with Smagorinsky eddies), step by step. */
export function latticeRun(inp: LatticeInput, mine?: Uint8Array): LatticeRun {
  const [nx, ny, nz] = inp.dims;
  const N = nx * ny * nz;
  const kind = inp.kind;
  const steps = inp.steps;
  const tau0 = inp.tau0 ?? TAU0;
  const walls = inp.walls;
  const wrap = !!inp.wrap;
  const wrapX = !!inp.wrapX;
  const mix2 = inp.mix2;
  const nuLam = (tau0 - 0.5) / 3;
  const plan = latticePlan(inp, mine);
  const { M, wallK, wallGeo, room, fanMask, others, notSolid } = plan;
  const quick = plan.quick.map((g) => ({ ...g }));
  let f: Float32Array = new Float32Array(19 * M);
  let g: Float32Array = new Float32Array(19 * M);
  latticeStart(inp, plan, f, g);
  const ramp = rampOf(inp);
  const swirl = inp.fan?.swirl;
  const blades = inp.fan?.blades;
  const perLayer = inp.fan ? (inp.fan.all ?? inp.fan.cells.length) / inp.fan.thick : 1;
  let fanF = 0;
  let fanFlux = 0;
  const forces: Vec3[] = [];
  // With the browser's vectors where it has them: the flow's arrays then live in their memory.
  const vec = inp.vectors === false ? null : vectorStep(M, N, quick, tau0, CS2, mix2, !!inp.regular);
  if (vec) {
    vec.f.set(f);
    vec.g.set(g);
    f = vec.f;
    g = vec.g;
    vec.left.forEach((l, k) => (quick[k].list = l));
  }
  const pop = new Float64Array(19);
  const eq = new Float64Array(19);
  const tail = tailOf(inp);
  const avgR = new Float64Array(tail ? N : 0);
  const avgU = new Float64Array(tail ? 3 * N : 0);
  let avgN = 0;
  const step = (s: number): StepSums => {
    const counting = tail > 0 && s >= steps - tail;
    const k = rampAt(s, ramp);
    let fx = 0, fy = 0, fz = 0;
    let fanAcc = 0;
    let bladeAx = 0;
    const fd = inp.fan?.dir;
    const Fx = fd ? fanF * fd[0] : 0, Fy = fd ? fanF * fd[1] : 0, Fz = fd ? fanF * fd[2] : 0;
    // (The axial speed through the fan: its last flux over its cubes in a layer.)
    const uAx = Math.max(0, fanFlux / perLayer);
    vec?.step(f !== vec.f);
    for (const { way, list } of quick) stepPlain(f, g, M, way, list, tau0, CS2, mix2, !!inp.regular);
    for (const i of others) {
      const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny));
      const t = kind[i];
      if (t === INLET) {
        const iu = inp.inU!;
        const ux = iu[3 * i] * k, uy = iu[3 * i + 1] * k, uz = iu[3 * i + 2] * k;
        let r0 = inp.openRho ? inp.openRho[i] : 1;
        const src = inp.inRho ? inp.inRho[i] : -1;
        if (src >= 0) {
          r0 = 0;
          for (let q = 0; q < 19; q++) r0 += f[q * M + src];
        }
        for (let q = 0; q < 19; q++) g[q * M + i] = feq(q, r0, ux, uy, uz);
        continue;
      }
      // Pulled from the neighbours (across: wrapped round in a tunnel), bounced back off solid cubes - at the
      // wall's own place along the link where it is known.
      let rho = 0, mx = 0, my = 0, mz = 0;
      let ex = 0, ey = 0, ez = 0;
      for (let q = 0; q < 19; q++) {
        let sx = x - CX[q];
        if (wrapX) sx = (sx + nx) % nx;
        let sy = y - CY[q];
        let sz = z - CZ[q];
        if (wrap) {
          if (sy < 0) sy += ny;
          else if (sy >= ny) sy -= ny;
          if (sz < 0) sz += nz;
          else if (sz >= nz) sz -= nz;
        }
        const j = sx + nx * (sy + ny * sz);
        let v: number;
        if (kind[j] === SOLID) {
          const p = OPP[q];
          const fp = f[p * M + i];
          v = fp;
          const qd = walls ? walls[q * N + i] : -1;
          if (qd >= 0) {
            if (qd < 0.5) {
              let ay = y + CY[q], az = z + CZ[q];
              if (wrap) {
                if (ay < 0) ay += ny;
                else if (ay >= ny) ay -= ny;
                if (az < 0) az += nz;
                else if (az >= nz) az -= nz;
              }
              const a = (wrapX ? (x + CX[q] + nx) % nx : x + CX[q]) + nx * (ay + ny * az);
              if (kind[a] === AIRC) v = 2 * qd * fp + (1 - 2 * qd) * f[p * M + a];
            } else v = fp / (2 * qd) + ((2 * qd - 1) / (2 * qd)) * f[q * M + i];
          }
          ex += CX[p] * (fp + v);
          ey += CY[p] * (fp + v);
          ez += CZ[p] * (fp + v);
        } else v = f[q * M + j];
        pop[q] = v;
        rho += v;
        mx += v * CX[q];
        my += v * CY[q];
        mz += v * CZ[q];
      }
      let ux = mx / rho, uy = my / rho, uz = mz / rho;
      const fk = fanMask !== null ? fanMask[i] - 1 : -1;
      const pushed = fk >= 0;
      let Fxi = Fx, Fyi = Fy, Fzi = Fz;
      if (pushed && blades) {
        // The blade's section meets the air at its own speed round less the air's: the angle of attack is the
        // blade's angle less the way the air comes at it. Lift across that way (thin wing: 2π α up to the stall
        // at 12°, a flat plate's past it), drag along it; the air gets the opposite of what the blade feels.
        const fd0 = inp.fan!.dir;
        const tx = blades.round[3 * fk], ty = blades.round[3 * fk + 1], tz = blades.round[3 * fk + 2];
        const ua = ux * fd0[0] + uy * fd0[1] + uz * fd0[2];
        const wt = blades.omega * blades.r[fk] - (ux * tx + uy * ty + uz * tz);
        const phi = Math.atan2(ua, wt);
        const al = blades.beta[fk] - phi;
        const aa = Math.abs(al);
        const keeps = (blades.row ? blades.row[fk] : 1) * (blades.open ? endLift(blades.past![fk], Math.sin(phi), blades.open) : 1);
        const cl = keeps * (aa < 0.21 ? 2 * Math.PI * al : Math.sign(al) * 1.1 * Math.abs(Math.sin(2 * al)) * (aa < Math.PI / 2 ? 1 : -1));
        const cd = 0.02 + 1.8 * Math.sin(al) ** 2;
        const q = 0.5 * rho * (ua * ua + wt * wt) * blades.share[fk] * k;
        const fa = q * (cl * Math.cos(phi) - cd * Math.sin(phi));
        const ft = q * (cl * Math.sin(phi) + cd * Math.cos(phi));
        Fxi = fa * fd0[0] + ft * tx;
        Fyi = fa * fd0[1] + ft * ty;
        Fzi = fa * fd0[2] + ft * tz;
        bladeAx += fa;
        ux += Fxi / (2 * rho);
        uy += Fyi / (2 * rho);
        uz += Fzi / (2 * rho);
      } else if (pushed) {
        if (swirl) {
          // Spinning blades: the push round the axis (at most as big as the push along it).
          const t = Math.min(1, uAx * Math.hypot(swirl[3 * fk], swirl[3 * fk + 1], swirl[3 * fk + 2])) * fanF;
          const sl = Math.hypot(swirl[3 * fk], swirl[3 * fk + 1], swirl[3 * fk + 2]) || 1;
          Fxi += (t * swirl[3 * fk]) / sl;
          Fyi += (t * swirl[3 * fk + 1]) / sl;
          Fzi += (t * swirl[3 * fk + 2]) / sl;
        }
        // A fan's cube: the speed half way through the push (so what is measured is what moves).
        ux += Fxi / (2 * rho);
        uy += Fyi / (2 * rho);
        uz += Fzi / (2 * rho);
      }
      // The eddy viscosity from the non-equilibrium stress (Smagorinsky).
      let pxx = 0, pyy = 0, pzz = 0, pxy = 0, pxz = 0, pyz = 0;
      for (let q = 0; q < 19; q++) {
        const e = feq(q, rho, ux, uy, uz);
        eq[q] = e;
        const ne = pop[q] - e;
        pxx += CX[q] * CX[q] * ne;
        pyy += CY[q] * CY[q] * ne;
        pzz += CZ[q] * CZ[q] * ne;
        pxy += CX[q] * CY[q] * ne;
        pxz += CX[q] * CZ[q] * ne;
        pyz += CY[q] * CZ[q] * ne;
      }
      const Q = Math.sqrt(pxx * pxx + pyy * pyy + pzz * pzz + 2 * (pxy * pxy + pxz * pxz + pyz * pyz));
      let tau = 0.5 * (tau0 + Math.sqrt(tau0 * tau0 + (18 * Math.SQRT2 * (mix2 ? mix2[i] : CS2) * Q) / rho));
      const wk = wallK ? wallK[i] : -1;
      // Next to a wall (the law of the wall): the friction speed² from the law, read at the cube further out.
      let lawT2 = 0, ltx = 0, lty = 0, ltz = 0;
      let lawOff = false;
      if (wk >= 0) {
        const o = 10 * wk;
        const n0 = wallGeo[o], n1 = wallGeo[o + 1], n2 = wallGeo[o + 2];
        const un = ux * n0 + uy * n1 + uz * n2;
        ltx = ux - un * n0;
        lty = uy - un * n1;
        ltz = uz - un * n2;
        let ur = Math.hypot(ltx, lty, ltz), yr = wallGeo[o + 4];
        const far = wallGeo[o + 5];
        if (far >= 0) {
          let r = 0, ax = 0, ay = 0, az = 0;
          for (let q = 0; q < 19; q++) {
            const v = f[q * M + far];
            r += v;
            ax += v * CX[q];
            ay += v * CY[q];
            az += v * CZ[q];
          }
          const an = (ax * n0 + ay * n1 + az * n2) / r;
          ur = Math.sqrt(Math.max(0, (ax * ax + ay * ay + az * az) / (r * r) - an * an));
          yr = wallGeo[o + 6];
        }
        // (Off where the air by the wall runs back against the free stream: separated, no law - the plain bounce.)
        if (inp.attachedAlong && far >= 0) {
          const [sx, sy, sz] = inp.attachedAlong;
          const sn = sx * n0 + sy * n1 + sz * n2;
          const tx = sx - sn * n0, ty = sy - sn * n1, tz = sz - sn * n2;
          let r = 0, ax = 0, ay = 0, az = 0;
          for (let q = 0; q < 19; q++) {
            const v = f[q * M + far];
            r += v;
            ax += v * CX[q];
            ay += v * CY[q];
            az += v * CZ[q];
          }
          if (Math.hypot(tx, ty, tz) > 0.3 && (ax * tx + ay * ty + az * tz) / r <= 0) lawOff = true;
        }
        lawT2 = lawOff ? 0 : wallFriction(ur, yr, nuLam);
        // The eddies as big as the log law has them half a cube further out (κ u_τ y).
        tau = Math.max(tau, 0.5 + 3 * KAPPA * Math.sqrt(lawT2) * (Math.max(wallGeo[o + 4], 0.5) + 0.5));
        const tl = Math.hypot(ltx, lty, ltz);
        if (tl > 1e-12 && inp.regular && !lawOff) {
          // Its stress the law's (the layer by the wall carries the same stress throughout), not what the bounce
          // off the grid's steps left in it.
          const ex0 = ltx / tl, ey0 = lty / tl, ez0 = ltz / tl;
          // Only the shear across the wall swapped (n·Π·t); the push straight onto it and the rest kept.
          const k = (-tau / (tau - 0.5)) * rho * lawT2;
          const pnt =
            n0 * (pxx * ex0 + pxy * ey0 + pxz * ez0) + n1 * (pxy * ex0 + pyy * ey0 + pyz * ez0) + n2 * (pxz * ex0 + pyz * ey0 + pzz * ez0);
          const dk = k - pnt;
          pxx += 2 * dk * n0 * ex0;
          pyy += 2 * dk * n1 * ey0;
          pzz += 2 * dk * n2 * ez0;
          pxy += dk * (n0 * ey0 + n1 * ex0);
          pxz += dk * (n0 * ez0 + n2 * ex0);
          pyz += dk * (n1 * ez0 + n2 * ey0);
        }
      }
      const om = 1 / tau;
      if (inp.regular) {
        // Only the stress part of what is off equilibrium kept (the rest, which only makes noise, dropped).
        for (let q = 0; q < 19; q++) {
          const cx = CX[q], cy = CY[q], cz = CZ[q];
          const ne = W[q] * 4.5 * ((cx * cx - 1 / 3) * pxx + (cy * cy - 1 / 3) * pyy + (cz * cz - 1 / 3) * pzz + 2 * (cx * cy * pxy + cx * cz * pxz + cy * cz * pyz));
          g[q * M + i] = eq[q] + (1 - om) * ne;
        }
        if (pushed) {
          // (In a fan's cube the equilibrium is at the speed half way through the push, so what it has off
          // equilibrium carries minus half the push as momentum: kept, as the plain collision keeps it -
          // dropped with the rest, the fan pushed with only about half its force.)
          for (let q = 0; q < 19; q++) g[q * M + i] -= (1 - om) * 1.5 * W[q] * (CX[q] * Fxi + CY[q] * Fyi + CZ[q] * Fzi);
        }
      } else for (let q = 0; q < 19; q++) g[q * M + i] = pop[q] - om * (pop[q] - eq[q]);
      if (pushed) {
        fanAcc += rho * (ux * fd![0] + uy * fd![1] + uz * fd![2]);
        // The push as a source in each direction (the second-order forcing of a lattice Boltzmann body force).
        for (let q = 0; q < 19; q++) {
          const cu = CX[q] * ux + CY[q] * uy + CZ[q] * uz;
          const sx = 3 * (CX[q] - ux) + 9 * cu * CX[q], sy = 3 * (CY[q] - uy) + 9 * cu * CY[q], sz = 3 * (CZ[q] - uz) + 9 * cu * CZ[q];
          g[q * M + i] += (1 - om / 2) * W[q] * (sx * Fxi + sy * Fyi + sz * Fzi);
        }
      }
      if (wk >= 0 && !lawOff) {
        // The law of the wall: what the bounce took along the wall handed back, the law's drag taken instead.
        const o = 10 * wk;
        const n0 = wallGeo[o], n1 = wallGeo[o + 1], n2 = wallGeo[o + 2];
        const dx = ex - rho * wallGeo[o + 7], dy = ey - rho * wallGeo[o + 8], dz = ez - rho * wallGeo[o + 9];
        const en = dx * n0 + dy * n1 + dz * n2;
        const tx = ltx, ty = lty, tz = ltz;
        const ut = Math.hypot(tx, ty, tz);
        const drag = ut > 1e-12 ? (rho * lawT2 * wallGeo[o + 3]) / ut : 0;
        const px = dx - en * n0 - drag * tx, py = dy - en * n1 - drag * ty, pz = dz - en * n2 - drag * tz;
        for (let q = 1; q < 19; q++) g[q * M + i] += 3 * W[q] * (CX[q] * px + CY[q] * py + CZ[q] * pz);
        ex -= px;
        ey -= py;
        ez -= pz;
      }
      if (counting) {
        fx += ex;
        fy += ey;
        fz += ez;
      }
    }
    // Open to the room: the pressure held (density 1), the air leaving or coming as it does next to it.
    openStep(g, M, room);
    if (counting && (steps - 1 - s) % 4 === 0) {
      // The fields averaged over the same steps (the pressure waves of the start still running up and down average
      // out), every fourth: the flow hardly changes from one step to the next.
      avgN++;
      addMoments(g, M, notSolid, avgR, avgU);
    }
    const tmp = f;
    f = g;
    g = tmp;
    return [fx, fy, fz, fanAcc, bladeAx];
  };
  const after = (s: number, [fx, fy, fz, fanAcc, bladeAx]: StepSums): void => {
    if (tail > 0 && s >= steps - tail) forces.push([fx, fy, fz]);
    if (!inp.fan) return;
    fanFlux = fanAcc / inp.fan.thick;
    // (Eased towards the push its flux asks for: the fan's curve and the flow settle together, without swinging.)
    // (From blades: the mean push along the axis per fan cube, for what it lifts.)
    if (blades) fanF = bladeAx / (inp.fan.all ?? inp.fan.cells.length);
    else fanF += 0.05 * (inp.fan.force(fanFlux) * rampAt(s, ramp) - fanF);
  };
  const fastest = (): number => {
    let most = 0;
    for (const i of notSolid) {
      const [, ux, uy, uz] = momentsOf(f, M, i);
      const v2 = ux * ux + uy * uy + uz * uz;
      if (!(v2 <= most)) most = v2;
      if (most !== most) break;
    }
    return most;
  };
  const out = (done: number): LatticeOut => {
    const rho = new Float32Array(N);
    const u = new Float32Array(3 * N);
    const fan = inp.fan ? { fan: { flux: fanFlux, force: fanF } } : {};
    if (avgN)
      for (const i of notSolid) {
        rho[i] = avgR[i] / avgN;
        for (let k = 0; k < 3; k++) u[3 * i + k] = avgU[3 * i + k] / avgN;
      }
    else
      for (const i of notSolid) {
        const [r, ux, uy, uz] = momentsOf(f, M, i);
        rho[i] = r;
        u[3 * i] = ux;
        u[3 * i + 1] = uy;
        u[3 * i + 2] = uz;
      }
    return { rho, u, forces, steps: done, ...fan };
  };
  return { plan, f: () => f, step, after, fastest, out };
}

/** Has the flow settled: `settle`'s number the same to 0.3% twice running (asked every SETTLE steps past the ramp). */
export function calmer(): (v: number) => boolean {
  let last = NaN, calm = 0;
  return (v) => {
    if (Number.isFinite(last) && Math.abs(v - last) <= 0.003 * Math.max(Math.abs(v), Math.abs(last), 1e-9)) calm++;
    else calm = 0;
    last = v;
    return calm >= 2;
  };
}
/** After which steps the fastest air is looked at, and whether the flow has settled. */
export const looksFast = (inp: LatticeInput, s: number) => !!inp.tooFast && s % 200 === 199;
export const looksCalm = (inp: LatticeInput, s: number, ramp = rampOf(inp)) => !!inp.settle && s > ramp && (s - ramp) % 250 === 0;
/** Stopped: the air ran too fast (`most2`: its speed squared). */
export const wentWild = (inp: LatticeInput, most2: number) => !(most2 <= inp.tooFast! ** 2);
export const wildOut = (s: number, most2: number): LatticeOut => ({ rho: new Float32Array(0), u: new Float32Array(0), forces: [], steps: s, wild: Math.sqrt(most2) });

/** The whole of it at once, on this thread. (On several cores or the graphics card: latticeFast.ts.) */
export function solveLattice(inp: LatticeInput): LatticeOut {
  const run = latticeRun(inp);
  const settled = calmer();
  let s = 0;
  for (; s < inp.steps; s++) {
    run.after(s, run.step(s));
    if (inp.progress && s % 20 === 0) inp.progress(s / inp.steps);
    if (looksFast(inp, s)) {
      const most = run.fastest();
      if (wentWild(inp, most)) return wildOut(s, most);
    }
    if (looksCalm(inp, s) && settled(inp.settle!(run.f(), run.plan.M))) {
      s++;
      break;
    }
  }
  return run.out(s);
}

/**
 * A piece of work that asks for lattices to be solved, one after another, and goes on with what comes out: the same work
 * on this thread (workHere), or on several cores or the graphics card (latticeFast.ts, workOn).
 */
export type LatticeWork<T> = Generator<LatticeInput, T, LatticeOut>;

/** All of it here and now. */
export function workHere<T>(work: LatticeWork<T>): T {
  let r = work.next();
  while (!r.done) r = work.next(solveLattice(r.value));
  return r.value;
}

export interface FlowOptions {
  /** The inlet's pressure left to float (taken from the cube behind it) instead of held at the free stream's - held,
   *  the inlet takes up the pressure waves of the start, and the forces settle sooner. */
  floatInlet?: boolean;
  /** Real air's law of the wall, with eddies at most this big (cubes; set: plain bounce off the cubes, the wall's
   *  place read by the law instead). */
  wallLaw?: number;
  /** The law of the wall at the walls only (the eddies as without it - the room's own, not a pipe's mixing length). */
  wallStress?: boolean;
  /** With wallStress: the law only where the air by the wall runs on with the wind (see attachedAlong). */
  attachedOnly?: boolean;
  /** Walls where the surface is, not on the cubes' steps (the link fractions; see wallLinks). */
  walls?: Float32Array;
  /** The air's own relaxation time (real air at a real size: much nearer 0.5). */
  tau0?: number;
  regular?: boolean;
  /** With `wallStress`: the walls where the surface is as well, not on the cubes' steps. */
  wallsToo?: boolean;
  /** The share of the steps at the end the forces and the flow are the mean of (none: a quarter). */
  tail?: number;
  /** See LatticeInput.vectors. */
  vectors?: boolean;
}

/** The largest less the smallest. (Not Math.max(...): the steps are too many for its arguments.) */
const wobbleOf = (v: number[]) => (v.length ? v.reduce((m, x) => Math.max(m, x), -Infinity) - v.reduce((m, x) => Math.min(m, x), Infinity) : 0);

/** The standard error of the forces' mean, over `per`: from the means of eight stretches, one after another. */
export function spreadOf(forces: Vec3[], per: number): Vec3 {
  const n = Math.floor(forces.length / 8);
  if (n < 1) return [0, 0, 0];
  return [0, 1, 2].map((k) => {
    const m = Array.from({ length: 8 }, (_, b) => forces.slice(b * n, (b + 1) * n).reduce((s, F) => s + F[k], 0) / n / per);
    const mean = m.reduce((s, x) => s + x, 0) / 8;
    return Math.sqrt(m.reduce((s, x) => s + (x - mean) ** 2, 0) / 7 / 8);
  }) as Vec3;
}

/** Air through the tunnel round the solid cubes (lattice Boltzmann, D3Q19, BGK with Smagorinsky eddies). */
export const solveFlow = (inp: FlowInput & FlowOptions): FlowResult => workHere(flowWork(inp));
export function* flowWork(inp: FlowInput & FlowOptions): LatticeWork<FlowResult> {
  const [nx, ny, nz] = inp.dims;
  const N = nx * ny * nz;
  const solid = inp.solid;
  const steps = inp.steps ?? Math.round((2 * nx) / U0);
  // In at x = 0 at the free stream's speed, out at the far end open to the room, the sides wrapped round.
  const kind = new Uint8Array(N);
  const inU = new Float32Array(3 * N);
  // (With floatInlet the inlet's pressure is taken from the cube behind it.)
  const inRho = new Int32Array(N).fill(-1);
  for (let i = 0; i < N; i++) {
    const x = i % nx;
    if (solid[i]) kind[i] = SOLID;
    else if (x === 0) ((kind[i] = INLET), (inU[3 * i] = U0), (inRho[i] = solid[i + 1] ? -1 : i + 1));
    else if (x === nx - 1) kind[i] = OPEN;
  }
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
  const out = yield ({ dims: inp.dims, kind, inU, inRho: inp.floatInlet ? inRho : undefined, wrap: true, steps, vectors: inp.vectors, tail: inp.tail ?? 0.25, progress: inp.progress, walls: inp.wallLaw || (inp.wallStress && !inp.wallsToo) ? undefined : inp.walls, tau0: inp.tau0, regular: inp.regular, ...(inp.wallLaw ? { wallDist: wallDistances(inp.dims, kind), mix2: mixingLengths(inp.dims, kind, inp.wallLaw) } : {}), ...(inp.wallStress && !inp.wallLaw ? { wallDist: wallDistances(inp.dims, kind), attachedAlong: inp.attachedOnly ? ([1, 0, 0] as Vec3) : undefined } : {}) });
  const forces = out.forces;
  // The flow at the end: speed and pressure in each cube.
  const u = new Float32Array(3 * N);
  const cp = new Float32Array(N);
  const dyn = 0.5 * U0 * U0;
  // The free stream's pressure: from the cross-section two cubes in from the inlet, where the air has lost nothing
  // yet - its pressure and its speed there add up to the free stream's (Bernoulli: cp + v² = 1).
  let ref = 0, refN = 0;
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++) {
      const i = 2 + nx * (y + ny * z);
      if (solid[i]) continue;
      const v2 = (out.u[3 * i] ** 2 + out.u[3 * i + 1] ** 2 + out.u[3 * i + 2] ** 2) / (U0 * U0);
      ref += out.rho[i] - 3 * dyn * (1 - v2);
      refN++;
    }
  ref = refN ? ref / refN : 1;
  for (let i = 0; i < N; i++) {
    if (solid[i]) continue;
    u[3 * i] = out.u[3 * i] / U0;
    u[3 * i + 1] = out.u[3 * i + 1] / U0;
    u[3 * i + 2] = out.u[3 * i + 2] / U0;
    cp[i] = (out.rho[i] - ref) / 3 / dyn;
  }
  const mean: Vec3 = [0, 0, 0];
  for (const F of forces) for (let k = 0; k < 3; k++) mean[k] += F[k] / forces.length;
  const per = area ? dyn * area : 1;
  const cds = forces.map((F) => F[0] / per);
  const nu0 = ((inp.tau0 ?? TAU0) - 0.5) / 3;
  return {
    dims: inp.dims,
    solid,
    u,
    cp,
    coeff: [mean[0] / per, mean[1] / per, mean[2] / per],
    area,
    wobble: wobbleOf(cds),
    spread: spreadOf(forces, per),
    re: (U0 * width) / nu0,
    steps,
  };
}

/** The widest the bodies are across the flow (cubes): the length a tunnel's Reynolds number goes by. */
export function frontalWidth(dims: [number, number, number], solid: Uint8Array): number {
  const [nx, ny, nz] = dims;
  let width = 0;
  for (let z = 0; z < nz; z++) {
    let rowAny = 0;
    for (let y = 0; y < ny; y++) {
      let any = 0;
      for (let x = 0; x < nx && !any; x++) any = solid[x + nx * (y + ny * z)];
      rowAny += any;
    }
    width = Math.max(width, rowAny);
  }
  return width;
}

/** Air's own viscosity at room temperature (m²/s). */
export const NU_AIR = 1.5e-5;

/**
 * The relaxation time for real air at a real size and speed: the lattice viscosity that gives the same Reynolds number
 * over `cells` cubes (no thinner than the lattice stays steady at, with the eddies and the regularised collision).
 */
export function realTau(speed: number, sizeMm: number, cells: number, nuAir = NU_AIR, ulat = U0): number {
  const re = (speed * sizeMm * 1e-3) / nuAir;
  const nu = (ulat * cells) / Math.max(re, 1);
  return Math.max(0.5 + 3 * nu, 0.5002);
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
  const seeds: Vec3[] = [];
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) seeds.push([1.5, ya + ((yb - ya) * (a + 0.5)) / n, za + ((zb - za) * (b + 0.5)) / n]);
  return traceLines(r, seeds);
}

/** Lines the air follows from the given grid points (RK2, half a cube a step; ends in a solid cube or out of the box). */
export function traceLines(r: Pick<FlowResult, "dims" | "u" | "solid">, seeds: Vec3[], maxSteps?: number): { pts: Vec3[]; speed: number[] }[] {
  const [nx, ny, nz] = r.dims;
  const most = maxSteps ?? (nx + ny + nz) * 4;
  const lines: { pts: Vec3[]; speed: number[] }[] = [];
  for (const seed of seeds) {
    let p: Vec3 = seed;
    const pts: Vec3[] = [p];
    const speed: number[] = [Math.hypot(...speedAt(r, p))];
    for (let s = 0; s < most; s++) {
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
export const newtons = (coeff: number, speed: number, areaMm2: number, rho = AIR) => coeff * 0.5 * rho * speed * speed * (areaMm2 / 1e6);

/** The air at a temperature (°C, at sea level): its density (kg/m³, as an ideal gas) and its viscosity (m²/s, Sutherland's law). At 15 °C the same as AIR. */
export function airAt(celsius: number): { rho: number; nu: number } {
  const T = Math.max(-100, Math.min(600, celsius)) + 273.15;
  const rho = 101325 / (287.05 * T);
  return { rho, nu: (1.458e-6 * T ** 1.5) / (T + 110.4) / rho };
}

type Meshes = { positions: ArrayLike<number>; indices: ArrayLike<number> }[];

/**
 * Where the surface cuts each link from an air cube to a solid one, as the fraction of the way from the air cube's
 * centre (19 per cube, link q the one the air cube pulls from i − c_q; −1 where no triangle is met). With these the
 * solver puts the wall where the surface is, not half way along the cubes' steps.
 */
export function wallLinks(g: Grid, meshes: Meshes, solid: (i: number) => boolean, air: (i: number) => boolean): Float32Array {
  const [nx, ny, nz] = g.dims;
  const N = nx * ny * nz;
  const out = new Float32Array(19 * N).fill(-1);
  // The triangles in grid terms, binned by the cubes their boxes cover.
  const tri: number[] = [];
  const bins = new Map<number, number[]>();
  for (const m of meshes) {
    const n = m.positions.length / 3;
    const l = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) l.set(toGrid(g, [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]]), i * 3);
    for (let t = 0; t + 2 < m.indices.length; t += 3) {
      const id = tri.length / 9;
      const v = [m.indices[t], m.indices[t + 1], m.indices[t + 2]];
      for (const k of v) tri.push(l[k * 3], l[k * 3 + 1], l[k * 3 + 2]);
      const lo = [0, 1, 2].map((a) => Math.max(0, Math.floor(Math.min(l[v[0] * 3 + a], l[v[1] * 3 + a], l[v[2] * 3 + a]))));
      const hi = [0, 1, 2].map((a) => Math.min(g.dims[a] - 1, Math.floor(Math.max(l[v[0] * 3 + a], l[v[1] * 3 + a], l[v[2] * 3 + a]))));
      for (let z = lo[2]; z <= hi[2]; z++)
        for (let y = lo[1]; y <= hi[1]; y++)
          for (let x = lo[0]; x <= hi[0]; x++) {
            const c = x + nx * (y + ny * z);
            let b = bins.get(c);
            if (!b) bins.set(c, (b = []));
            b.push(id);
          }
    }
  }
  const hit = (o: Vec3, d: Vec3, id: number): number => {
    const a = id * 9;
    const e1 = [tri[a + 3] - tri[a], tri[a + 4] - tri[a + 1], tri[a + 5] - tri[a + 2]];
    const e2 = [tri[a + 6] - tri[a], tri[a + 7] - tri[a + 1], tri[a + 8] - tri[a + 2]];
    const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
    const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
    if (Math.abs(det) < 1e-12) return -1;
    const s = [o[0] - tri[a], o[1] - tri[a + 1], o[2] - tri[a + 2]];
    const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det;
    if (u < -1e-9 || u > 1 + 1e-9) return -1;
    const qv = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
    const v = (d[0] * qv[0] + d[1] * qv[1] + d[2] * qv[2]) / det;
    if (v < -1e-9 || u + v > 1 + 1e-9) return -1;
    return (e2[0] * qv[0] + e2[1] * qv[1] + e2[2] * qv[2]) / det;
  };
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const i = x + nx * (y + ny * z);
        if (!air(i)) continue;
        for (let q = 1; q < 19; q++) {
          const sx = x - CX[q], sy = y - CY[q], sz = z - CZ[q];
          if (sx < 0 || sy < 0 || sz < 0 || sx >= nx || sy >= ny || sz >= nz) continue;
          const j = sx + nx * (sy + ny * sz);
          if (!solid(j)) continue;
          const o: Vec3 = [x + 0.5, y + 0.5, z + 0.5];
          const d: Vec3 = [-CX[q], -CY[q], -CZ[q]];
          const seen = new Set<number>();
          let best = Infinity;
          for (const c of [i, j, sx + nx * (y + ny * z), x + nx * (sy + ny * z), x + nx * (y + ny * sz)]) {
            for (const id of bins.get(c) ?? []) {
              if (seen.has(id)) continue;
              seen.add(id);
              const t = hit(o, d, id);
              if (t >= 0 && t <= 1 + 1e-9 && t < best) best = t;
            }
          }
          if (best <= 1) out[q * N + i] = Math.min(1, Math.max(0.02, best));
        }
      }
  return out;
}

/**
 * A finer grid round the bodies inside the tunnel's own (`factor` times finer), its edges fed from the tunnel's flow:
 * the air let in at the tunnel's speeds on the upstream face and the sides, out at the far face. The same Reynolds
 * number (the viscosity in cubes scaled with them); the walls where the surface is.
 */
export const solveNested = (coarse: Parameters<typeof nestedWork>[0], meshes: Meshes, opt: NestedOptions = {}): { grid: Grid; result: FlowResult } => workHere(nestedWork(coarse, meshes, opt));
type NestedOptions = { factor?: number; regular?: boolean; wallLaw?: number; wallStress?: boolean; progress?: (f: number) => void };
export function* nestedWork(coarse: { grid: Grid; result: FlowResult; tau0?: number }, meshes: Meshes, opt: NestedOptions = {}): LatticeWork<{ grid: Grid; result: FlowResult }> {
  const factor = opt.factor ?? 2;
  const cg = coarse.grid;
  const cr = coarse.result;
  const [cnx, cny, cnz] = cg.dims;
  // The bodies' box in coarse cubes.
  let x0 = cnx, x1 = 0, y0 = cny, y1 = 0, z0 = cnz, z1 = 0;
  for (let z = 0; z < cnz; z++)
    for (let y = 0; y < cny; y++)
      for (let x = 0; x < cnx; x++)
        if (cr.solid[x + cnx * (y + cny * z)]) ((x0 = Math.min(x0, x)), (x1 = Math.max(x1, x + 1)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y + 1)), (z0 = Math.min(z0, z)), (z1 = Math.max(z1, z + 1)));
  if (x0 >= x1) throw new Error("the bodies are too thin for this grid: no cube is inside them");
  const big = Math.max(x1 - x0, y1 - y0, z1 - z0);
  const lo = [0, Math.max(0, Math.floor(y0 - 0.5 * big - 1)), Math.max(0, Math.floor(z0 - 0.5 * big - 1))];
  const hi = [Math.min(cnx - 1, Math.ceil(x1 + 1.5 * big + 1)), Math.min(cny, Math.ceil(y1 + 0.5 * big + 1)), Math.min(cnz, Math.ceil(z1 + 0.5 * big + 1))];
  const dims: [number, number, number] = [(hi[0] - lo[0]) * factor, (hi[1] - lo[1]) * factor, (hi[2] - lo[2]) * factor];
  const h = cg.h / factor;
  const origin = toWorld(cg, [lo[0], lo[1], lo[2]]);
  const grid: Grid = { dims, h, origin, frame: cg.frame };
  const [nx, ny, nz] = dims;
  const N = nx * ny * nz;
  const { solid, thin } = solidOf(grid, meshes);
  const kind = new Uint8Array(N);
  const inU = new Float32Array(3 * N);
  // (The inlet's pressure floats - taken from the cube behind it - so the pressure waves of the start leave by it.)
  const inRho = new Int32Array(N).fill(-1);
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const i = x + nx * (y + ny * z);
        if (solid[i]) {
          kind[i] = SOLID;
          continue;
        }
        // In at the upstream face and the sides at the tunnel's speeds (their pressure floating: taken from the cube
        // next inward), out at the far face.
        if (x === nx - 1) kind[i] = OPEN;
        else if (x === 0 || y === 0 || z === 0 || y === ny - 1 || z === nz - 1) {
          kind[i] = INLET;
          const c = speedAt(cr, [lo[0] + (x + 0.5) / factor, lo[1] + (y + 0.5) / factor, lo[2] + (z + 0.5) / factor]);
          inU[3 * i] = c[0] * U0;
          inU[3 * i + 1] = c[1] * U0;
          inU[3 * i + 2] = c[2] * U0;
          const ix = x === 0 ? 1 : x, iy = y === 0 ? 1 : y === ny - 1 ? ny - 2 : y, iz = z === 0 ? 1 : z === nz - 1 ? nz - 2 : z;
          const j = ix + nx * (iy + ny * iz);
          if (!solid[j]) inRho[i] = j;
        }
      }
  const t0 = coarse.tau0 ?? TAU0;
  const tau0 = 0.5 + factor * (t0 - 0.5);
  const law = opt.wallLaw ? opt.wallLaw * factor : 0;
  // (The law of the wall at the walls alone - see FlowOptions.wallStress - where the air stays on them, as in the tunnel.)
  const stress = !law && !!opt.wallStress;
  const walls = law || stress || thin ? undefined : wallLinks(grid, meshes, (i) => kind[i] === SOLID, (i) => kind[i] === AIRC);
  const steps = Math.round((2 * nx) / U0);
  const out = yield ({ dims, kind, inU, inRho, steps, tail: 0.25, tau0, walls, regular: opt.regular, progress: opt.progress, ...(law ? { wallDist: wallDistances(dims, kind), mix2: mixingLengths(dims, kind, law) } : {}), ...(stress ? { wallDist: wallDistances(dims, kind), attachedAlong: [1, 0, 0] as Vec3 } : {}) });
  // Frontal area and coefficients as the tunnel gives them (fine cubes).
  let area = 0;
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++) {
      let any = 0;
      for (let x = 0; x < nx && !any; x++) any = solid[x + nx * (y + ny * z)];
      area += any;
    }
  const dyn = 0.5 * U0 * U0;
  // The pressure's level: upstream of the body the air has lost nothing yet, so there its pressure and its speed add up
  // to the free stream's (cp + v² = 1, Bernoulli) - the fine upstream face's mean put to that.
  let tot = 0, cnt = 0;
  for (let z = 1; z < nz - 1; z++)
    for (let y = 1; y < ny - 1; y++) {
      const i = 1 + nx * (y + ny * z);
      if (kind[i] !== AIRC) continue;
      const v2 = (out.u[3 * i] ** 2 + out.u[3 * i + 1] ** 2 + out.u[3 * i + 2] ** 2) / (U0 * U0);
      tot += (out.rho[i] - 1) / 3 / (0.5 * U0 * U0) + v2;
      cnt++;
    }
  const shift = cnt ? (1 - tot / cnt) * 3 * 0.5 * U0 * U0 : 0;
  const u = new Float32Array(3 * N);
  const cp = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    if (solid[i]) continue;
    for (let k = 0; k < 3; k++) u[3 * i + k] = out.u[3 * i + k] / U0;
    cp[i] = (out.rho[i] + shift - 1) / 3 / dyn;
  }
  // The two outer layers are the edges fed from the tunnel, not air round the body: their pressure (a corner where the
  // sides fed with the tunnel's speeds meet the open far face reads high) taken from the nearest cube inside.
  const rim = 2;
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        if (x >= rim && y >= rim && z >= rim && x < nx - rim && y < ny - rim && z < nz - rim) continue;
        const i = x + nx * (y + ny * z);
        if (solid[i]) continue;
        const cx = Math.min(nx - rim - 1, Math.max(rim, x)), cy = Math.min(ny - rim - 1, Math.max(rim, y)), cz = Math.min(nz - rim - 1, Math.max(rim, z));
        const j = cx + nx * (cy + ny * cz);
        if (!solid[j]) cp[i] = cp[j];
      }
  const mean: Vec3 = [0, 0, 0];
  for (const F of out.forces) for (let k = 0; k < 3; k++) mean[k] += F[k] / out.forces.length;
  const per = area ? dyn * area : 1;
  const cds = out.forces.map((F) => F[0] / per);
  return {
    grid,
    result: { dims, solid, u, cp, coeff: [mean[0] / per, mean[1] / per, mean[2] / per], area, wobble: wobbleOf(cds), spread: spreadOf(out.forces, per), re: (cr.re * 1), steps },
  };
}
