// One of the lattice's parts (latticeParts.ts) on a thread of its own: a step, what crosses to its neighbours sent
// straight to them, theirs awaited, the next step.
import { looksCalm, looksFast, rampOf, type LatticeInput, type StepSums } from "./airflow";
import { addSums, runPart, type LatticePart } from "./latticeParts";

export interface PartJob {
  part: LatticePart;
  /** A line to each of the other parts. */
  ports: (MessagePort | null)[];
  /** Whether the whole lattice stops once it settles. */
  settles: boolean;
}
export interface PartDone {
  own: Int32Array;
  rho: Float32Array;
  u: Float32Array;
  forces: [number, number, number][];
  fan?: { flux: number; force: number };
}
export type FromPart = { progress: number } | { at: number; most?: number; flow?: { own: Int32Array; v: Float32Array } } | { done: PartDone; steps: number } | { error: string };

type Line = { v?: Float32Array; back?: Float32Array; sum?: StepSums; needs?: Float64Array | null };

/** A line's messages in order, awaited one at a time. */
function reader(port: MessagePort): () => Promise<Line> {
  const waiting: Line[] = [];
  let want: ((l: Line) => void) | null = null;
  port.onmessage = (e: MessageEvent<Line>) => {
    if (want) {
      const w = want;
      want = null;
      w(e.data);
    } else waiting.push(e.data);
  };
  return () => (waiting.length ? Promise.resolve(waiting.shift()!) : new Promise((ok) => (want = ok)));
}

const say = (m: FromPart, move: Transferable[] = []) => (self as unknown as Worker).postMessage(m, move);
let verdict: ((go: boolean) => void) | null = null;

async function work({ part, ports, settles }: PartJob): Promise<void> {
  const inp = { ...part.data, settle: settles ? () => 0 : undefined } as unknown as LatticeInput;
  const r = runPart(part);
  const others = ports.flatMap((p, k) => (p ? [k] : []));
  const read = new Map(others.map((k) => [k, reader(ports[k]!)]));
  for (const k of others) ports[k]!.postMessage({ needs: r.needs.get(k) ?? null } satisfies Line);
  for (const k of others) {
    const { needs } = await read.get(k)!();
    if (needs) r.give(k, needs);
  }
  const fan = !!inp.fan;
  const to = new Set(r.to());
  const from = others.filter((k) => fan || r.needs.has(k)), send = others.filter((k) => fan || to.has(k));
  // (The buffers go back and forth: none made anew at each step.)
  const mine = new Map<number, Float32Array>(), theirs = new Map<number, Float32Array>();
  const trade = async (sum?: StepSums): Promise<StepSums | null> => {
    for (const k of send) {
      const v = to.has(k) ? r.pack(k, mine.get(k)) : undefined, back = theirs.get(k);
      mine.delete(k);
      theirs.delete(k);
      ports[k]!.postMessage({ v, back, sum } satisfies Line, [...(v ? [v.buffer] : []), ...(back ? [back.buffer] : [])]);
    }
    const sums: StepSums[] = [];
    if (sum) sums[part.me] = sum;
    for (const k of from) {
      const m = await read.get(k)!();
      if (m.v) (r.unpack(k, m.v), theirs.set(k, m.v));
      if (m.back) mine.set(k, m.back);
      if (m.sum) sums[k] = m.sum;
    }
    return sum ? addSums(sums) : null;
  };
  await trade();
  const ramp = rampOf(inp), tail = inp.tail ? Math.max(1, Math.round(inp.steps * inp.tail)) : 0;
  const forces: [number, number, number][] = [];
  let s = 0;
  for (; s < inp.steps; s++) {
    const sum = r.run.step(s);
    r.run.after(s, (await trade(fan ? sum : undefined)) ?? sum);
    if (tail && s >= inp.steps - tail) forces.push([sum[0], sum[1], sum[2]]);
    if (part.me === 0 && s % 20 === 0) say({ progress: s / inp.steps });
    const fast = looksFast(inp, s), calm = looksCalm(inp, s, ramp);
    if (!fast && !calm) continue;
    const flow = calm ? { own: r.own, v: r.flow() } : undefined;
    const answer = new Promise<boolean>((ok) => (verdict = ok));
    say({ at: s, most: fast ? r.run.fastest() : undefined, flow }, flow ? [flow.v.buffer] : []);
    if (!(await answer)) {
      s++;
      break;
    }
  }
  const { rho, u } = r.out(s);
  say({ done: { own: r.own, rho, u, forces, fan: r.run.out(s).fan }, steps: s });
}

self.onmessage = (e: MessageEvent<PartJob | { go: boolean }>) => {
  if ("go" in e.data) {
    const v = verdict;
    verdict = null;
    v?.(e.data.go);
    return;
  }
  work(e.data).catch((err) => say({ error: err instanceof Error ? err.message : String(err) }));
};
