// The lattice (airflow.ts, solveLattice) on what the machine has: the graphics card (latticeGpu.ts), else several of the
// processor's cores (latticeParts.ts), else this one thread. The same input, the same flow.

import { calmer, solveLattice, wentWild, wildOut, type LatticeInput, type LatticeOut, type LatticeWork } from "./airflow";
import { joinParts, splitLattice, wholeFlow, type LatticePart } from "./latticeParts";
import type { FromPart, PartDone, PartJob } from "./latticeWorker";
import { solveOnGpu } from "./latticeGpu";

/** What it is to be worked out on. */
export interface Engine {
  /** The graphics card where the browser lets it be used for this. */
  gpu?: boolean;
  /** Also a card the processor only makes believe (tests). */
  softGpu?: boolean;
  /** How many cores at most (none: as many as pay off). */
  cores?: number;
  /** Told what it runs on, each time a lattice starts. */
  said?: (how: { gpu?: string; cores?: number }) => void;
}

/**
 * How many cores pay off: all of a few, else half and one more, eight at most. The parts wait for each other after each
 * step, so the slowest core sets the pace - and phones have some slow ones, computers count each core twice.
 */
export function coresFor(have: number): number {
  return have <= 4 ? Math.max(1, have) : Math.min(8, Math.floor(have / 2) + 1);
}

/** Cubes below which cutting it up costs more than it saves. */
const FEW = 12000;

const pool: Worker[] = [];

/** Its parts on a thread each. */
function onCores(inp: LatticeInput, parts: LatticePart[]): Promise<LatticeOut> {
  while (pool.length < parts.length) pool.push(new Worker(new URL("./latticeWorker.ts", import.meta.url), { type: "module" }));
  const workers = pool.slice(0, parts.length);
  const N = inp.kind.length, M = N + 1061;
  return new Promise((ok, no) => {
    const settled = calmer();
    let answers: { most?: number; flow?: { own: Int32Array; v: Float32Array } }[] = [];
    const done: PartDone[] = [];
    let count = 0, steps = 0;
    let flow: Float32Array | undefined;
    const fail = (why: string) => {
      // (Half way through a step: not to be used again.)
      pool.splice(0).forEach((w) => w.terminate());
      no(new Error(why));
    };
    workers.forEach((w, p) => {
      w.onerror = (e) => (e.preventDefault(), fail(e.message || "a part's thread stopped"));
      w.onmessage = (e: MessageEvent<FromPart>) => {
        const m = e.data;
        if ("error" in m) return fail(m.error);
        if ("progress" in m) return inp.progress?.(m.progress);
        if ("done" in m) {
          done[p] = m.done;
          steps = m.steps;
          if (++count < parts.length) return;
          const forces = done[0].forces.map((_, s) => [0, 1, 2].map((a) => done.reduce((t, d) => t + d.forces[s][a], 0)) as [number, number, number]);
          return ok(joinParts(N, done, { forces, steps, ...(done[0].fan ? { fan: done[0].fan } : {}) }));
        }
        answers.push(m);
        if (answers.length < parts.length) return;
        const all = answers;
        answers = [];
        if (all[0].most !== undefined) {
          const most = all.reduce((t, a) => (a.most! > t || Number.isNaN(a.most!) ? a.most! : t), 0);
          if (wentWild(inp, most)) {
            pool.splice(0).forEach((x) => x.terminate());
            return ok(wildOut(m.at, most));
          }
        }
        let go = true;
        if (all[0].flow) {
          flow = wholeFlow(M, all.map((a) => a.flow!), flow);
          go = !settled(inp.settle!(flow, M));
        }
        for (const x of workers) x.postMessage({ go });
      };
    });
    // A line between every two.
    const ports: (MessagePort | null)[][] = parts.map(() => parts.map(() => null));
    for (let a = 0; a < parts.length; a++)
      for (let b = a + 1; b < parts.length; b++) {
        const c = new MessageChannel();
        ports[a][b] = c.port1;
        ports[b][a] = c.port2;
      }
    workers.forEach((w, p) => w.postMessage({ part: parts[p], ports: ports[p], settles: !!inp.settle } satisfies PartJob, ports[p].filter((x): x is MessagePort => !!x)));
  });
}

/** The lattice worked out on `engine`. Whatever fails there is worked out again the plainer way. */
export async function solveLatticeOn(inp: LatticeInput, engine: Engine): Promise<LatticeOut> {
  if (engine.gpu) {
    try {
      const out = await solveOnGpu(inp, (name) => engine.said?.({ gpu: name }), engine.softGpu);
      if (out) return out;
    } catch (e) {
      console.warn("The graphics card gave up on the flow:", e);
    }
  }
  const want = Math.max(1, Math.round(engine.cores ?? coresFor(navigator.hardwareConcurrency || 1)));
  if (want > 1 && inp.kind.length >= FEW && typeof Worker !== "undefined")
    for (let n = want; n > 1; n--) {
      const parts = splitLattice(inp, n);
      if (!parts) continue;
      engine.said?.({ cores: n });
      try {
        return await onCores(inp, parts);
      } catch (e) {
        console.warn("The flow on several cores stopped:", e);
        break;
      }
    }
  engine.said?.({ cores: 1 });
  return solveLattice(inp);
}

/** All of it on `engine`. */
export async function workOn<T>(work: LatticeWork<T>, engine: Engine): Promise<T> {
  let r = work.next();
  while (!r.done) {
    r = work.next(await solveLatticeOn(r.value, engine));
  }
  return r.value;
}
