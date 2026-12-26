// The airflow off the page's thread (airflow.ts, duct.ts): seconds to a minute or two on a fine grid.
import { airAt, frontalWidth, streamlines, windFrame, type FlowDir, type FlowResult, type Grid, type Vec3 } from "./airflow";
import { tunnelWork } from "./airTunnel";
import { roomWork, type RoomResult } from "./ductRoom";
import { workOn, type Engine } from "./latticeFast";
import { boxGrid, ductMargin, ductWork, type DuctResult, type Fan, type Opening } from "./duct";

type MeshIn = { positions: Float32Array; indices: Uint32Array };

/** Round the bodies, in a tunnel. */
export interface AirflowJob {
  mode?: "tunnel";
  meshes: MeshIn[];
  dir: FlowDir;
  /** About how many cubes the tunnel is worked out in. */
  cells: number;
  /** The wind's angle of attack and its turn sideways (degrees). */
  pitch?: number;
  yaw?: number;
  /** Real air: the real Reynolds number at this speed (m/s), with the eddy model. */
  real?: boolean;
  speed?: number;
  /** That many more body lengths of room behind the bodies. */
  behind?: number;
  /** The time it is worked out for, × the usual. */
  longer?: number;
  /** The air's temperature (°C). */
  temp?: number;
  /** Lines: this many by this many over the inlet (default 9). */
  lines?: number;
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
  /** How far past the outlets the air is followed into the room (mm; 0: not), and in about how many cubes at most. */
  room?: number;
  roomCells?: number;
  temp?: number;
  /** Lines from the inlets or the fan (default 60). */
  lines?: number;
}

/** What the air goes through, for the lines and the smoke: the tunnel's whole flow. */
export interface FlowField {
  grid: Grid;
  dims: [number, number, number];
  u: Float32Array;
  solid: Uint8Array;
}
export interface AirflowDone {
  /** The grid the pressure and the forces come from. */
  grid: Grid;
  result: FlowResult;
  /** The bodies' outline from upstream (mm²): the coefficients are counted over it. */
  outline: number;
  /** Lines the air follows, in `field`'s grid. */
  lines: { pts: Vec3[]; speed: number[] }[];
  field: FlowField;
  /** ± on the three coefficients: how far off they may still be (real air). */
  margin?: Vec3;
  /** The Reynolds number of real air at this speed and size. */
  reReal?: number;
}
export interface DuctDone {
  duct: DuctResult;
  /** The air past the outlets. */
  room?: RoomResult;
  /** How far off the pressure drop (Pa) and a fan's flow (m³/h) may still be (real air). */
  margin?: { drop: number; flow: number };
}

/** Its result, or null where it cannot be worked out (the part too thin for so coarse a grid, an opening lost in it). */
const maybe = async <T>(work: () => Promise<T>): Promise<T | null> => {
  try {
    return await work();
  } catch {
    return null;
  }
};

self.onmessage = async (e: MessageEvent<(AirflowJob | DuctJob) & { engine?: Omit<Engine, "said"> }>) => {
  try {
    const job = e.data;
    const engine: Engine = { ...job.engine, said: (on) => self.postMessage({ on }) };
    const all = new Float32Array(job.meshes.reduce((s, m) => s + m.positions.length, 0));
    let at = 0;
    for (const m of job.meshes) (all.set(m.positions, at), (at += m.positions.length));
    const progress = (f: number) => self.postMessage({ progress: f });
    if (job.mode === "duct") {
      const grid = boxGrid(all, job.n);
      const on = (job.room ?? 0) > 0;
      const air = job.temp === undefined ? undefined : airAt(job.temp);
      const flow = { speed: job.speed, flow: job.flow, fan: job.fan, real: job.real, air };
      // The part first in cubes half as big again (a fifth of the work): by how much the pressure changes from there on
      // says how much may still be missing.
      const real = !!job.real, share = on ? 0.5 : 1, first = real ? 0.18 * share : 0;
      const rough = real ? await maybe(() => workOn(ductWork(boxGrid(all, Math.round(job.n / 1.5)), job.meshes, job.openings, { ...flow, lines: 1, progress: (f) => progress(f * first) }), engine)) : null;
      const duct = await workOn(ductWork(grid, job.meshes, job.openings, { ...flow, lines: job.lines, progress: (f) => progress(first + f * (share - first)) }), engine);
      const margin = real ? ductMargin(duct, rough) : undefined;
      const room = on ? await workOn(roomWork(duct, job.meshes, job.openings, { length: job.room!, cells: job.roomCells ?? 130000, lines: job.lines, progress: (f) => progress(0.5 + f * 0.5) }), engine) : null;
      (self as unknown as Worker).postMessage({ done: { duct, ...(room ? { room } : {}), margin } satisfies DuctDone }, [duct.u.buffer, duct.p.buffer, duct.solid.buffer, ...[room, room?.far].flatMap((r) => (r ? [r.u.buffer, r.solid.buffer] : []))]);
      return;
    }
    const { nu } = airAt(job.temp ?? 15);
    const real = job.real && job.speed ? { speed: job.speed, nu } : undefined;
    const { grid, result, outline, margin } = await workOn(tunnelWork(job.meshes, windFrame(job.dir, job.pitch ?? 0, job.yaw ?? 0), { cells: job.cells, behind: job.behind, longer: job.longer, real, check: !!real, progress }), engine);
    const reReal = job.speed ? (job.speed * frontalWidth(grid.dims, result.solid) * grid.h * 1e-3) / nu : undefined;
    const done: AirflowDone = { grid, result, outline, margin, lines: streamlines(result, job.lines ?? 9), field: { grid, dims: grid.dims, u: result.u, solid: result.solid }, reReal };
    (self as unknown as Worker).postMessage({ done }, [result.u.buffer, result.cp.buffer]);
  } catch (err) {
    self.postMessage({ error: err instanceof Error ? err.message : String(err) });
  }
};
