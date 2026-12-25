// The airflow off the page's thread (airflow.ts, duct.ts): seconds to a minute or two on a fine grid.
import { realTau, solidOf, solveFlow, solveNested, streamlines, tunnelFor, wallLinks, windFrame, frontalWidth, type FlowDir, type FlowResult, type Grid, type Vec3 } from "./airflow";
import { boxGrid, solveDuct, type DuctResult, type Fan, type Opening } from "./duct";

type MeshIn = { positions: Float32Array; indices: Uint32Array };

/** Round the bodies, in a tunnel. */
export interface AirflowJob {
  mode?: "tunnel";
  meshes: MeshIn[];
  dir: FlowDir;
  /** Cubes across the tunnel. */
  n: number;
  /** The wind's angle of attack and its turn sideways (degrees). */
  pitch?: number;
  yaw?: number;
  /** A grid twice as fine round the bodies, fed from the tunnel. */
  finer?: boolean;
  /** Real air: the real Reynolds number at this speed (m/s), with the eddy model. */
  real?: boolean;
  speed?: number;
}
/** Through a part: its openings, the air let in or a fan. */
export interface DuctJob {
  mode: "duct";
  meshes: MeshIn[];
  /** Cubes along the part's longest side. */
  n: number;
  openings: Opening[];
  speed?: number;
  flow?: number;
  fan?: Fan;
  real?: boolean;
}

/** What the air goes through, for the lines and the smoke: the tunnel's whole flow. */
export interface FlowField {
  grid: Grid;
  dims: [number, number, number];
  u: Float32Array;
  solid: Uint8Array;
}
export interface AirflowDone {
  /** The grid the pressure and the forces come from (the finer one when asked). */
  grid: Grid;
  result: FlowResult;
  /** Lines the air follows, in `field`'s grid. */
  lines: { pts: Vec3[]; speed: number[] }[];
  field: FlowField;
  finer?: boolean;
  /** The Reynolds number of real air at this speed and size. */
  reReal?: number;
}
export interface DuctDone {
  duct: DuctResult;
}

self.onmessage = (e: MessageEvent<AirflowJob | DuctJob>) => {
  try {
    const job = e.data;
    const all = new Float32Array(job.meshes.reduce((s, m) => s + m.positions.length, 0));
    let at = 0;
    for (const m of job.meshes) (all.set(m.positions, at), (at += m.positions.length));
    const progress = (f: number) => self.postMessage({ progress: f });
    if (job.mode === "duct") {
      const grid = boxGrid(all, job.n);
      const duct = solveDuct(grid, job.meshes, job.openings, { speed: job.speed, flow: job.flow, fan: job.fan, real: job.real, progress });
      (self as unknown as Worker).postMessage({ done: { duct } satisfies DuctDone }, [duct.u.buffer, duct.p.buffer, duct.solid.buffer]);
      return;
    }
    const grid = tunnelFor(all, job.dir, job.n, windFrame(job.dir, job.pitch ?? 0, job.yaw ?? 0));
    const { solid, thin } = solidOf(grid, job.meshes);
    if (!solid.some((v) => v)) throw new Error("the bodies are too thin for this grid: no cube is inside them");
    const width = frontalWidth(grid.dims, solid);
    const reReal = job.speed ? (job.speed * width * grid.h * 1e-3) / 1.5e-5 : undefined;
    const tau0 = job.real && job.speed ? realTau(job.speed, width * grid.h, width) : undefined;
    // The walls where the surface is (not on the cubes' steps).
    const walls = thin ? undefined : wallLinks(grid, job.meshes, (i) => solid[i] === 1, (i) => solid[i] === 0);
    // (Real air: the law of the wall where the air stays on the surface - friction as a coarse grid cannot give it; the
    // plain bounce drags several times too hard - and the plain bounce in the bubbles where it comes off.)
    const coarse = solveFlow({ dims: grid.dims, solid, walls, tau0, regular: job.real, wallStress: !!job.real, attachedOnly: !!job.real, progress: job.finer ? (f) => progress(f * 0.4) : progress });
    const lines = streamlines(coarse, 9);
    const field: FlowField = { grid, dims: grid.dims, u: coarse.u, solid };
    if (job.finer) {
      const fine = solveNested({ grid, result: coarse, tau0 }, job.meshes, { regular: job.real, wallStress: !!job.real, progress: (f) => progress(0.4 + f * 0.6) });
      const done: AirflowDone = { grid: fine.grid, result: fine.result, lines, field, finer: true, reReal };
      (self as unknown as Worker).postMessage({ done }, [fine.result.u.buffer, fine.result.cp.buffer, coarse.u.buffer]);
      return;
    }
    const done: AirflowDone = { grid, result: coarse, lines, field, reReal };
    (self as unknown as Worker).postMessage({ done }, [coarse.u.buffer, coarse.cp.buffer]);
  } catch (err) {
    self.postMessage({ error: err instanceof Error ? err.message : String(err) });
  }
};
