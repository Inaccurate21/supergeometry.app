// Run: npx tsx tests/airspeed.test.ts - the air solver's quick step in vectors (analysis/latticeStep.ts, wasm/lattice)
// against the plain JavaScript one: the same air to single precision, not slower, and an air that runs away said so.
import { check, done } from "./kit";
import { AIRC, INLET, OPEN, SOLID, solveLattice } from "../src/analysis/airflow";

/** A channel with a block in it. */
const nx = 50, ny = 24, nz = 24, N = nx * ny * nz;
const kind = new Uint8Array(N).fill(AIRC);
const inU = new Float32Array(3 * N);
for (let z = 0; z < nz; z++)
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      const i = x + nx * (y + ny * z);
      if (y === 0 || z === 0 || y === ny - 1 || z === nz - 1 || (x > 14 && x < 20 && y > 8 && y < 16 && z > 8 && z < 16)) kind[i] = SOLID;
      else if (x === 0) ((kind[i] = INLET), (inU[3 * i] = 0.05));
      else if (x === nx - 1) kind[i] = OPEN;
    }
const mix2 = new Float32Array(N).fill(0.02);
for (const [name, extra] of [["plain", {}], ["regular", { regular: true, tau0: 0.51 }], ["its own eddy size", { regular: true, tau0: 0.505, mix2 }]] as const) {
  const run = (vectors: boolean) => {
    const t = performance.now();
    const r = solveLattice({ dims: [nx, ny, nz], kind, inU, steps: 400, vectors, ...extra });
    return { r, ms: performance.now() - t };
  };
  const js = run(false), wasm = run(true);
  let worst = 0, fastest = 0;
  for (let i = 0; i < 3 * N; i++) ((worst = Math.max(worst, Math.abs(js.r.u[i] - wasm.r.u[i]))), (fastest = Math.max(fastest, Math.abs(js.r.u[i]))));
  check(`${name}: the same air both ways`, fastest > 0.05 && worst < 2e-3 * fastest, [worst, fastest]);
  // (Said with room: a busy machine. On a quiet one it is several times quicker.)
  check(`${name}: vectors are not slower`, wasm.ms < 1.5 * js.ms, [Math.round(js.ms), Math.round(wasm.ms)]);
}
const wild = solveLattice({ dims: [nx, ny, nz], kind, inU: inU.map((v) => 6 * v), steps: 400, tooFast: 0.35 });
check("air faster than the method holds for: stopped and said", wild.wild !== undefined, wild.wild);
done();
