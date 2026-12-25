// One step of the lattice Boltzmann method (airflow.ts, solveLattice) for the cubes with nothing but air round them -
// most of them: no wall, no fan, no edge of the box to ask about, so each direction written out by itself. The same sums
// in the same order as the general loop there, so the flow comes out the same to the last bit. And the same step with
// WebAssembly's vectors, four cubes at a time (wasm/lattice): several times faster again, the same to single precision's
// last places (tests/airspeed.test.ts holds them against each other). Without vectors in the browser, the plain one.

import { LATTICE_WASM } from "./latticeWasm";

const W0 = 1 / 3, W1 = 1 / 18, W2 = 1 / 36;
// What is off equilibrium by its stress: the weights × 4.5, and c² − 1/3 along an axis a direction goes (or not).
const R0 = W0 * 4.5, R1 = W1 * 4.5, R2 = W2 * 4.5, HI = 1 - 1 / 3, LO = -1 / 3;

/** The way (in the arrays) to the cube one back and one on along y and z - at the edge of a box wrapped round, to its far side. */
export interface Ways {
  yb: number;
  yf: number;
  zb: number;
  zf: number;
}

/** The cubes `list` moved on by a step, from `f` to `g` (19 directions each, `N` apart). `mix2`: the eddies' size squared per cube, else `cs2`. */
export function stepPlain(f: Float32Array, g: Float32Array, N: number, way: Ways, list: Int32Array, tau0: number, cs2: number, mix2: Float32Array | undefined, regular: boolean): void {
  const { yb, yf, zb, zf } = way;
  const t2 = tau0 * tau0;
  const N1 = 1 * N, N2 = 2 * N, N3 = 3 * N, N4 = 4 * N, N5 = 5 * N, N6 = 6 * N, N7 = 7 * N, N8 = 8 * N, N9 = 9 * N, N10 = 10 * N, N11 = 11 * N, N12 = 12 * N, N13 = 13 * N, N14 = 14 * N, N15 = 15 * N, N16 = 16 * N, N17 = 17 * N, N18 = 18 * N;
  for (let k = 0; k < list.length; k++) {
    const i = list[k];
    const p0 = f[i];
    const p1 = f[N1 + i - 1];
    const p2 = f[N2 + i + 1];
    const p3 = f[N3 + i + yb];
    const p4 = f[N4 + i + yf];
    const p5 = f[N5 + i + zb];
    const p6 = f[N6 + i + zf];
    const p7 = f[N7 + i - 1 + yb];
    const p8 = f[N8 + i + 1 + yf];
    const p9 = f[N9 + i - 1 + yf];
    const p10 = f[N10 + i + 1 + yb];
    const p11 = f[N11 + i - 1 + zb];
    const p12 = f[N12 + i + 1 + zf];
    const p13 = f[N13 + i - 1 + zf];
    const p14 = f[N14 + i + 1 + zb];
    const p15 = f[N15 + i + yb + zb];
    const p16 = f[N16 + i + yf + zf];
    const p17 = f[N17 + i + yb + zf];
    const p18 = f[N18 + i + yf + zb];
    const rho = p0 + p1 + p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9 + p10 + p11 + p12 + p13 + p14 + p15 + p16 + p17 + p18;
    const ux = (p1 - p2 + p7 - p8 + p9 - p10 + p11 - p12 + p13 - p14) / rho;
    const uy = (p3 - p4 + p7 - p8 - p9 + p10 + p15 - p16 + p17 - p18) / rho;
    const uz = (p5 - p6 + p11 - p12 - p13 + p14 + p15 - p16 - p17 + p18) / rho;
    const u2 = 1.5 * (ux * ux + uy * uy + uz * uz);
    const r0 = W0 * rho, r1 = W1 * rho, r2 = W2 * rho;
    const e0 = r0 * (1 - u2);
    const c1 = 3 * (ux), e1 = r1 * (1 + c1 + 0.5 * c1 * c1 - u2);
    const c2 = 3 * (-ux), e2 = r1 * (1 + c2 + 0.5 * c2 * c2 - u2);
    const c3 = 3 * (uy), e3 = r1 * (1 + c3 + 0.5 * c3 * c3 - u2);
    const c4 = 3 * (-uy), e4 = r1 * (1 + c4 + 0.5 * c4 * c4 - u2);
    const c5 = 3 * (uz), e5 = r1 * (1 + c5 + 0.5 * c5 * c5 - u2);
    const c6 = 3 * (-uz), e6 = r1 * (1 + c6 + 0.5 * c6 * c6 - u2);
    const c7 = 3 * (ux + uy), e7 = r2 * (1 + c7 + 0.5 * c7 * c7 - u2);
    const c8 = 3 * (-ux - uy), e8 = r2 * (1 + c8 + 0.5 * c8 * c8 - u2);
    const c9 = 3 * (ux - uy), e9 = r2 * (1 + c9 + 0.5 * c9 * c9 - u2);
    const c10 = 3 * (-ux + uy), e10 = r2 * (1 + c10 + 0.5 * c10 * c10 - u2);
    const c11 = 3 * (ux + uz), e11 = r2 * (1 + c11 + 0.5 * c11 * c11 - u2);
    const c12 = 3 * (-ux - uz), e12 = r2 * (1 + c12 + 0.5 * c12 * c12 - u2);
    const c13 = 3 * (ux - uz), e13 = r2 * (1 + c13 + 0.5 * c13 * c13 - u2);
    const c14 = 3 * (-ux + uz), e14 = r2 * (1 + c14 + 0.5 * c14 * c14 - u2);
    const c15 = 3 * (uy + uz), e15 = r2 * (1 + c15 + 0.5 * c15 * c15 - u2);
    const c16 = 3 * (-uy - uz), e16 = r2 * (1 + c16 + 0.5 * c16 * c16 - u2);
    const c17 = 3 * (uy - uz), e17 = r2 * (1 + c17 + 0.5 * c17 * c17 - u2);
    const c18 = 3 * (-uy + uz), e18 = r2 * (1 + c18 + 0.5 * c18 * c18 - u2);
    const n1 = p1 - e1, n2 = p2 - e2, n3 = p3 - e3, n4 = p4 - e4, n5 = p5 - e5, n6 = p6 - e6, n7 = p7 - e7, n8 = p8 - e8, n9 = p9 - e9, n10 = p10 - e10, n11 = p11 - e11, n12 = p12 - e12, n13 = p13 - e13, n14 = p14 - e14, n15 = p15 - e15, n16 = p16 - e16, n17 = p17 - e17, n18 = p18 - e18;
    const pxx = n1 + n2 + n7 + n8 + n9 + n10 + n11 + n12 + n13 + n14;
    const pyy = n3 + n4 + n7 + n8 + n9 + n10 + n15 + n16 + n17 + n18;
    const pzz = n5 + n6 + n11 + n12 + n13 + n14 + n15 + n16 + n17 + n18;
    const pxy = n7 + n8 - n9 - n10;
    const pxz = n11 + n12 - n13 - n14;
    const pyz = n15 + n16 - n17 - n18;
    const Q = Math.sqrt(pxx * pxx + pyy * pyy + pzz * pzz + 2 * (pxy * pxy + pxz * pxz + pyz * pyz));
    const tau = 0.5 * (tau0 + Math.sqrt(t2 + (18 * Math.SQRT2 * (mix2 ? mix2[i] : cs2) * Q) / rho));
    const om = 1 / tau;
    if (regular) {
      const a = 1 - om;
      g[i] = e0 + a * (R0 * (LO * pxx + LO * pyy + LO * pzz));
      g[N1 + i] = e1 + a * (R1 * (HI * pxx + LO * pyy + LO * pzz));
      g[N2 + i] = e2 + a * (R1 * (HI * pxx + LO * pyy + LO * pzz));
      g[N3 + i] = e3 + a * (R1 * (LO * pxx + HI * pyy + LO * pzz));
      g[N4 + i] = e4 + a * (R1 * (LO * pxx + HI * pyy + LO * pzz));
      g[N5 + i] = e5 + a * (R1 * (LO * pxx + LO * pyy + HI * pzz));
      g[N6 + i] = e6 + a * (R1 * (LO * pxx + LO * pyy + HI * pzz));
      g[N7 + i] = e7 + a * (R2 * (HI * pxx + HI * pyy + LO * pzz + 2 * pxy));
      g[N8 + i] = e8 + a * (R2 * (HI * pxx + HI * pyy + LO * pzz + 2 * pxy));
      g[N9 + i] = e9 + a * (R2 * (HI * pxx + HI * pyy + LO * pzz - 2 * pxy));
      g[N10 + i] = e10 + a * (R2 * (HI * pxx + HI * pyy + LO * pzz - 2 * pxy));
      g[N11 + i] = e11 + a * (R2 * (HI * pxx + LO * pyy + HI * pzz + 2 * pxz));
      g[N12 + i] = e12 + a * (R2 * (HI * pxx + LO * pyy + HI * pzz + 2 * pxz));
      g[N13 + i] = e13 + a * (R2 * (HI * pxx + LO * pyy + HI * pzz - 2 * pxz));
      g[N14 + i] = e14 + a * (R2 * (HI * pxx + LO * pyy + HI * pzz - 2 * pxz));
      g[N15 + i] = e15 + a * (R2 * (LO * pxx + HI * pyy + HI * pzz + 2 * pyz));
      g[N16 + i] = e16 + a * (R2 * (LO * pxx + HI * pyy + HI * pzz + 2 * pyz));
      g[N17 + i] = e17 + a * (R2 * (LO * pxx + HI * pyy + HI * pzz - 2 * pyz));
      g[N18 + i] = e18 + a * (R2 * (LO * pxx + HI * pyy + HI * pzz - 2 * pyz));
    } else {
      g[i] = p0 - om * (p0 - e0);
      g[N1 + i] = p1 - om * (p1 - e1);
      g[N2 + i] = p2 - om * (p2 - e2);
      g[N3 + i] = p3 - om * (p3 - e3);
      g[N4 + i] = p4 - om * (p4 - e4);
      g[N5 + i] = p5 - om * (p5 - e5);
      g[N6 + i] = p6 - om * (p6 - e6);
      g[N7 + i] = p7 - om * (p7 - e7);
      g[N8 + i] = p8 - om * (p8 - e8);
      g[N9 + i] = p9 - om * (p9 - e9);
      g[N10 + i] = p10 - om * (p10 - e10);
      g[N11 + i] = p11 - om * (p11 - e11);
      g[N12 + i] = p12 - om * (p12 - e12);
      g[N13 + i] = p13 - om * (p13 - e13);
      g[N14 + i] = p14 - om * (p14 - e14);
      g[N15 + i] = p15 - om * (p15 - e15);
      g[N16 + i] = p16 - om * (p16 - e16);
      g[N17 + i] = p17 - om * (p17 - e17);
      g[N18 + i] = p18 - om * (p18 - e18);
    }
  }
}

/** The step with vectors: the two arrays of the flow in its memory, and the step from one to the other. */
export interface VectorStep {
  f: Float32Array;
  g: Float32Array;
  /** Per group: its cubes left over (not in whole fours along x), for stepPlain. */
  left: Int32Array[];
  /** A step from f to g (`back`: from g to f). */
  step(back: boolean): void;
}

let module: WebAssembly.Module | null | undefined;

/**
 * Set up for `groups` (cubes in order, with their ways), the 19 directions `M` apart, `N` cubes in all; or null where
 * the browser has no vectors or not the memory.
 */
export function vectorStep(M: number, N: number, groups: { way: Ways; list: Int32Array }[], tau0: number, cs2: number, mix2: Float32Array | undefined, regular: boolean): VectorStep | null {
  try {
    if (module === undefined) {
      const bytes = Uint8Array.from(atob(LATTICE_WASM), (c) => c.charCodeAt(0));
      module = WebAssembly.validate(bytes) ? new WebAssembly.Module(bytes) : null;
    }
    if (!module) return null;
    const x = new WebAssembly.Instance(module, {}).exports as unknown as {
      memory: WebAssembly.Memory;
      step(f: number, g: number, n: number, yb: number, yf: number, zb: number, zf: number, runs: number, count: number, tau0: number, cs2: number, mix: number, regular: number): void;
    };
    const runs: number[] = [], left: Int32Array[] = [];
    const parts = groups.map(({ way, list }) => {
      const at = runs.length, over: number[] = [];
      for (let k = 0; k < list.length; ) {
        let e = k + 1;
        while (e < list.length && list[e] === list[e - 1] + 1) e++;
        const whole = (e - k) & ~3;
        if (whole) runs.push(list[k], whole);
        for (let j = k + whole; j < e; j++) over.push(list[j]);
        k = e;
      }
      left.push(Int32Array.from(over));
      return { way, at, count: (runs.length - at) / 2 };
    });
    const base = x.memory.buffer.byteLength;
    const each = 19 * M * 4;
    const mixAt = base + 2 * each, runsAt = mixAt + (mix2 ? N * 4 : 0);
    x.memory.grow(Math.ceil((runsAt + runs.length * 4 - base) / 65536));
    const mem = x.memory.buffer;
    if (mix2) new Float32Array(mem, mixAt, N).set(mix2);
    new Uint32Array(mem, runsAt, runs.length).set(runs);
    return {
      f: new Float32Array(mem, base, 19 * M),
      g: new Float32Array(mem, base + each, 19 * M),
      left,
      step: (back) => {
        for (const { way: w, at, count } of parts)
          if (count) x.step(back ? base + each : base, back ? base : base + each, M, w.yb, w.yf, w.zb, w.zf, runsAt + at * 4, count, tau0, cs2, mix2 ? mixAt : 0, regular ? 1 : 0);
      },
    };
  } catch {
    return null;
  }
}

/** Each cube's density and speed added to their sums (for the mean over many steps). */
export function addMoments(g: Float32Array, N: number, air: Int32Array, R: Float64Array, U: Float64Array): void {
  for (let k = 0; k < air.length; k++) {
    const i = air[k];
    const p0 = g[i], p1 = g[1 * N + i], p2 = g[2 * N + i], p3 = g[3 * N + i], p4 = g[4 * N + i], p5 = g[5 * N + i], p6 = g[6 * N + i], p7 = g[7 * N + i], p8 = g[8 * N + i], p9 = g[9 * N + i], p10 = g[10 * N + i], p11 = g[11 * N + i], p12 = g[12 * N + i], p13 = g[13 * N + i], p14 = g[14 * N + i], p15 = g[15 * N + i], p16 = g[16 * N + i], p17 = g[17 * N + i], p18 = g[18 * N + i];
    const r = p0 + p1 + p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9 + p10 + p11 + p12 + p13 + p14 + p15 + p16 + p17 + p18;
    R[i] += r;
    U[3 * i] += (p1 - p2 + p7 - p8 + p9 - p10 + p11 - p12 + p13 - p14) / r;
    U[3 * i + 1] += (p3 - p4 + p7 - p8 - p9 + p10 + p15 - p16 + p17 - p18) / r;
    U[3 * i + 2] += (p5 - p6 + p11 - p12 - p13 + p14 + p15 - p16 - p17 + p18) / r;
  }
}

/** The cubes open to the room: each one's place, the air next to it (`next`, from `first[k]` to `first[k + 1]`) and the density held there. */
export interface OpenCells {
  at: number[];
  first: number[];
  next: number[];
  rho: number[];
}

/** Open to the room: the density held, the air leaving or coming as it does in the cubes next to it. */
export function openStep(g: Float32Array, N: number, room: OpenCells): void {
  const { at, first, next, rho } = room;
  for (let k = 0; k < at.length; k++) {
    let ux = 0, uy = 0, uz = 0;
    for (let m = first[k]; m < first[k + 1]; m++) {
      const i = next[m];
      const p0 = g[i], p1 = g[1 * N + i], p2 = g[2 * N + i], p3 = g[3 * N + i], p4 = g[4 * N + i], p5 = g[5 * N + i], p6 = g[6 * N + i], p7 = g[7 * N + i], p8 = g[8 * N + i], p9 = g[9 * N + i], p10 = g[10 * N + i], p11 = g[11 * N + i], p12 = g[12 * N + i], p13 = g[13 * N + i], p14 = g[14 * N + i], p15 = g[15 * N + i], p16 = g[16 * N + i], p17 = g[17 * N + i], p18 = g[18 * N + i];
      const r = p0 + p1 + p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9 + p10 + p11 + p12 + p13 + p14 + p15 + p16 + p17 + p18;
      ux += (p1 - p2 + p7 - p8 + p9 - p10 + p11 - p12 + p13 - p14) / r;
      uy += (p3 - p4 + p7 - p8 - p9 + p10 + p15 - p16 + p17 - p18) / r;
      uz += (p5 - p6 + p11 - p12 - p13 + p14 + p15 - p16 - p17 + p18) / r;
    }
    const c = first[k + 1] - first[k];
    ux /= c;
    uy /= c;
    uz /= c;
    const o = at[k], r0 = W0 * rho[k], r1 = W1 * rho[k], r2 = W2 * rho[k];
    const u2 = 1.5 * (ux * ux + uy * uy + uz * uz);
    g[o] = r0 * (1 - u2);
    const c1 = 3 * (ux);
    g[1 * N + o] = r1 * (1 + c1 + 0.5 * c1 * c1 - u2);
    const c2 = 3 * (-ux);
    g[2 * N + o] = r1 * (1 + c2 + 0.5 * c2 * c2 - u2);
    const c3 = 3 * (uy);
    g[3 * N + o] = r1 * (1 + c3 + 0.5 * c3 * c3 - u2);
    const c4 = 3 * (-uy);
    g[4 * N + o] = r1 * (1 + c4 + 0.5 * c4 * c4 - u2);
    const c5 = 3 * (uz);
    g[5 * N + o] = r1 * (1 + c5 + 0.5 * c5 * c5 - u2);
    const c6 = 3 * (-uz);
    g[6 * N + o] = r1 * (1 + c6 + 0.5 * c6 * c6 - u2);
    const c7 = 3 * (ux + uy);
    g[7 * N + o] = r2 * (1 + c7 + 0.5 * c7 * c7 - u2);
    const c8 = 3 * (-ux - uy);
    g[8 * N + o] = r2 * (1 + c8 + 0.5 * c8 * c8 - u2);
    const c9 = 3 * (ux - uy);
    g[9 * N + o] = r2 * (1 + c9 + 0.5 * c9 * c9 - u2);
    const c10 = 3 * (-ux + uy);
    g[10 * N + o] = r2 * (1 + c10 + 0.5 * c10 * c10 - u2);
    const c11 = 3 * (ux + uz);
    g[11 * N + o] = r2 * (1 + c11 + 0.5 * c11 * c11 - u2);
    const c12 = 3 * (-ux - uz);
    g[12 * N + o] = r2 * (1 + c12 + 0.5 * c12 * c12 - u2);
    const c13 = 3 * (ux - uz);
    g[13 * N + o] = r2 * (1 + c13 + 0.5 * c13 * c13 - u2);
    const c14 = 3 * (-ux + uz);
    g[14 * N + o] = r2 * (1 + c14 + 0.5 * c14 * c14 - u2);
    const c15 = 3 * (uy + uz);
    g[15 * N + o] = r2 * (1 + c15 + 0.5 * c15 * c15 - u2);
    const c16 = 3 * (-uy - uz);
    g[16 * N + o] = r2 * (1 + c16 + 0.5 * c16 * c16 - u2);
    const c17 = 3 * (uy - uz);
    g[17 * N + o] = r2 * (1 + c17 + 0.5 * c17 * c17 - u2);
    const c18 = 3 * (-uy + uz);
    g[18 * N + o] = r2 * (1 + c18 + 0.5 * c18 * c18 - u2);
  }
}
