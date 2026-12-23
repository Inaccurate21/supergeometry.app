// The airflow off the page's thread (airflow.ts): seconds to a minute on a fine grid.
import { solveFlow, streamlines, tunnelFor, voxelize, type FlowDir, type FlowResult, type Grid, type Vec3 } from "./airflow";

export interface AirflowJob {
  meshes: { positions: Float32Array; indices: Uint32Array }[];
  dir: FlowDir;
  /** Cubes across the tunnel. */
  n: number;
}
export interface AirflowDone {
  grid: Grid;
  result: FlowResult;
  lines: { pts: Vec3[]; speed: number[] }[];
}

self.onmessage = (e: MessageEvent<AirflowJob>) => {
  try {
    const { meshes, dir, n } = e.data;
    const all = new Float32Array(meshes.reduce((s, m) => s + m.positions.length, 0));
    let at = 0;
    for (const m of meshes) (all.set(m.positions, at), (at += m.positions.length));
    const grid = tunnelFor(all, dir, n);
    const solid = voxelize(grid, meshes);
    if (!solid.some((v) => v)) throw new Error("the bodies are too thin for this grid: no cube is inside them");
    const result = solveFlow({ dims: grid.dims, solid, progress: (f) => self.postMessage({ progress: f }) });
    const lines = streamlines(result, 9);
    const done: AirflowDone = { grid, result, lines };
    (self as unknown as Worker).postMessage({ done }, [result.u.buffer, result.cp.buffer]);
  } catch (err) {
    self.postMessage({ error: err instanceof Error ? err.message : String(err) });
  }
};
