// Strength of thin walls: a wall thinner than two blocks of the grid (a 0.5 mm shell half a metre across) falls through
// it - the blocks hardly touch, and the sum over them never ends. Worked out as walls instead (../analysis/feaShell.ts),
// with blocks for what is thick on it (../analysis/feaMixed.ts).

import { solveMixed, type MixedResult } from "../analysis/feaMixed";
import { shellOf, solveShell, type ShellResult } from "../analysis/feaShell";
import { StrengthError, type StrengthInput, type StrengthResult } from "./solve";

export interface ThinInput {
  /** The body's own mesh (the finer one it is coloured on is only where the answer is said), and each triangle's face. */
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
  faces: ArrayLike<number>;
  /** Triangles of it: held, pushed. */
  held: number[];
  pushed: number[];
}

/** Null: no thin walls (or too few of them): blocks do. */
export function solveThin(o: StrengthInput, m: ThinInput, tick?: (part: number) => void): StrengthResult | null {
  const { positions: P, indices: X } = m;
  let volume = 0;
  for (let t = 0; t < X.length; t += 3) {
    const [a, b, c] = [3 * X[t], 3 * X[t + 1], 3 * X[t + 2]];
    volume += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6;
  }
  volume = Math.abs(volume);
  if (!(volume > 1e-9)) return null;
  tick?.(0.01);
  const part = shellOf(m, m.faces, 2 * Math.cbrt(volume / (o.blocks ?? 24000)));
  tick?.(0.04);
  const tris = (list: number[]) => {
    const out = new Float64Array(9 * list.length);
    list.forEach((t, i) => {
      for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) out[9 * i + 3 * k + a] = P[3 * X[3 * t + k] + a];
    });
    return out;
  };
  if (!m.held.length) throw new StrengthError("Pick a face that is held still");
  if (!m.pushed.length && !o.loads?.length) throw new StrengthError("Pick a face that is pushed");
  let r: ShellResult | MixedResult | null;
  try {
    const input = {
      positions: P,
      indices: X,
      fixed: tris(m.held),
      loads: o.loads?.map((l) => ({ tris: Array.from(l.tris), force: l.force, at: l.at })) ?? [{ tris: tris(m.pushed), force: o.force }],
      material: { name: "", E: o.young, nu: o.poisson ?? 0.35, yield: 1, density: 1 },
      cells: part ? 12000 : (o.blocks ?? 24000),
      progress: tick,
    };
    const more = { points: o.positions, ...(o.shell ? { core: { wall: o.shell.wall, soft: Math.max(0.01, Math.min(1, o.shell.infill)) ** 1.5 } } : {}) };
    r = part ? solveShell(input, m.faces, part, more) : solveMixed(input, m.faces, more);
  } catch (err) {
    const said = err instanceof Error ? err.message : "";
    if (said.startsWith("A loaded face")) throw new StrengthError("The part that is pushed is not joined to the part that is held");
    if (said.startsWith("Hold at least")) throw new StrengthError("Pick a face that is held still");
    throw err;
  }
  if (!r) return null;
  const { away, bricks } = r as Partial<MixedResult>;
  const most = away ?? r.nodeMost;
  if (!(r.maxDisplacement > 0)) throw new StrengthError("The face that is pushed is held too: pick another");
  if (!r.converged || !Number.isFinite(r.maxDisplacement)) throw new StrengthError("This could not be worked out");
  return {
    moved: r.vertexU,
    stress: r.vertexVm,
    layers: r.vertexPull,
    most: { moved: r.maxDisplacement, stress: most.vm, at: most.at, layers: most.pull, layersAt: most.pullAt },
    blocks: r.triangles + (bricks ?? 0),
    rounds: r.iterations,
    work: r.work,
    wall: r.thickness,
  };
}
