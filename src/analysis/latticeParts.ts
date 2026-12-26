// The lattice (airflow.ts) cut into parts, one for each of the processor's cores: slices across the grid's z, each with
// a few layers of its neighbours' cubes round it. After every step the parts hand each other the directions of the flow
// that cross from one to the next - nothing else has to be the same memory, so it works where the browser shares none
// (phones, a page with no special headers). The same sums in the same order per cube: the same flow to the last bit.

import { calmer, INLET, latticeRun, looksCalm, looksFast, OPEN, SOLID, tailOf, wentWild, wildOut, type LatticeInput, type LatticeOut, type LatticeRun, type StepSums } from "./airflow";

const CX = [0, 1, -1, 0, 0, 0, 0, 1, -1, 1, -1, 1, -1, 1, -1, 0, 0, 0, 0];
const CY = [0, 0, 0, 1, -1, 0, 0, 1, -1, -1, 1, 0, 0, 0, 0, 1, -1, 1, -1];
const CZ = [0, 0, 0, 0, 0, 1, -1, 0, 0, 0, 0, 1, -1, -1, 1, 1, -1, -1, 1];
/** Layers of the neighbours' cubes round a part (the law of the wall reads up to three cubes out). */
const ROUND = 3;

/** The parts of the input that go to another thread as they are (its functions stay). */
export type LatticeData = Omit<LatticeInput, "settle" | "progress" | "fan"> & {
  fan?: Omit<NonNullable<LatticeInput["fan"]>, "force"> & {
    /** The fan's push over the flux through it, `table[k]` at `from + k·by` (straight between them). */
    table: Float64Array;
    from: number;
    by: number;
  };
};

/** One part: the lattice's box round it, which of its cubes are its own, and whose the others are. */
export interface LatticePart {
  data: LatticeData;
  /** Per cube of its box the part it belongs to. */
  owner: Uint8Array;
  me: number;
  /** The layer its box starts at, and the whole lattice's layers (a box over the end goes on at the start). */
  z0: number;
  layers: number;
}

/** A fan's curve as a table: what another thread, or the graphics card, can take along. */
export function fanTable(force: (flux: number) => number, most: number): { table: Float64Array; from: number; by: number } {
  const n = 4096, from = -most, by = (2 * most) / (n - 1);
  return { table: Float64Array.from({ length: n }, (_, k) => force(from + k * by)), from, by };
}
export function fromTable(t: { table: ArrayLike<number>; from: number; by: number }, x: number): number {
  const at = Math.min(t.table.length - 1, Math.max(0, (x - t.from) / t.by));
  const k = Math.min(t.table.length - 2, Math.floor(at));
  return t.table[k] + (at - k) * (t.table[k + 1] - t.table[k]);
}
/** More than a fan's flux ever gets to: its cubes in a layer at the lattice's speed limit. */
export const mostFlux = (fan: NonNullable<LatticeInput["fan"]>) => 0.5 * (fan.cells.length / fan.thick);

/**
 * The lattice in `count` parts with about as much work each; null where it cannot be cut (too few layers, or a cube
 * open to the room between two parts).
 */
export function splitLattice(inp: LatticeInput, count: number): LatticePart[] | null {
  const [nx, ny, nz] = inp.dims;
  const L = nx * ny, N = L * nz;
  if (count < 2 || nz < 2 * count) return null;
  // How much work a layer is: a cube by a wall takes several times one with air alone round it.
  const work = new Float64Array(nz);
  for (let i = 0; i < N; i++) {
    const t = inp.kind[i];
    if (t === SOLID) continue;
    const z = Math.floor(i / L);
    const by = t !== INLET && t !== OPEN && [1, -1, nx, -nx, L, -L].some((d) => inp.kind[i + d] === SOLID);
    work[z] += by ? 5 : 1;
  }
  const all = work.reduce((s, w) => s + w, 0);
  const cuts = [0];
  for (let z = 0, sum = 0; z < nz && cuts.length < count; z++) {
    sum += work[z];
    const room = nz - 2 * (count - cuts.length);
    if ((sum >= (all * cuts.length) / count && z + 1 - cuts[cuts.length - 1] >= 2) || z + 1 >= room) if (z + 1 - cuts[cuts.length - 1] >= 2) cuts.push(z + 1);
  }
  if (cuts.length < count) return null;
  cuts.push(nz);
  const owner = new Uint8Array(N);
  for (let p = 0; p < count; p++) owner.fill(p, cuts[p] * L, cuts[p + 1] * L);
  // A cube open to the room goes with the air next to it (it takes that air's speed right after the step).
  for (let i = 0; i < N; i++) {
    if (inp.kind[i] !== OPEN) continue;
    const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / L);
    let of = -1;
    for (const [dx, dy, dz] of [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]]) {
      const ax = x + dx;
      let ay = y + dy, az = z + dz;
      if (inp.wrap) ((ay = (ay + ny) % ny), (az = (az + nz) % nz));
      if (ax < 0 || ax >= nx || ay < 0 || ay >= ny || az < 0 || az >= nz) continue;
      const j = ax + nx * (ay + ny * az);
      if (inp.kind[j] !== 0) continue;
      const o = Math.min(count - 1, cuts.findIndex((c, k) => az >= c && az < cuts[k + 1]));
      if (of >= 0 && of !== o) return null;
      of = o;
    }
    if (of >= 0) owner[i] = of;
  }
  const parts: LatticePart[] = [];
  for (let p = 0; p < count; p++) {
    let lo = cuts[p] - ROUND, hi = cuts[p + 1] + ROUND;
    if (hi - lo > nz || !inp.wrap) ((lo = Math.max(0, lo)), (hi = Math.min(nz, hi)));
    if (inp.wrap && lo === 0 && hi === nz && count > 1) return null;
    // (Wrapped round, but cut at one end only: the box would have an end that is no end.)
    if (inp.wrap && hi - lo !== cuts[p + 1] - cuts[p] + 2 * ROUND) return null;
    parts.push(partOf(inp, owner, p, lo, hi - lo));
  }
  return parts;
}

function partOf(inp: LatticeInput, owner: Uint8Array, me: number, z0: number, deep: number): LatticePart {
  const [nx, ny, nz] = inp.dims;
  const L = nx * ny, n = L * deep;
  const at = (z: number) => ((((z0 + z) % nz) + nz) % nz) * L;
  // The layers of an array with `k` numbers per cube, or `k` arrays one after the other.
  const cut = <T extends Float32Array | Int32Array | Uint8Array>(a: T, k = 1): T => {
    const out = new (a.constructor as new (n: number) => T)(n * k);
    for (let z = 0; z < deep; z++) out.set(a.subarray(at(z) * k, (at(z) + L) * k) as never, z * L * k);
    return out;
  };
  const local = (i: number) => {
    const z = (((Math.floor(i / L) - z0) % nz) + nz) % nz;
    return z < deep ? z * L + (i % L) : -1;
  };
  const N = L * nz;
  let walls: Float32Array | undefined;
  if (inp.walls) {
    walls = new Float32Array(19 * n);
    for (let q = 0; q < 19; q++) for (let z = 0; z < deep; z++) walls.set(inp.walls.subarray(q * N + at(z), q * N + at(z) + L), q * n + z * L);
  }
  const fan = inp.fan && (() => {
    const { force, cells, swirl, blades, ...rest } = inp.fan;
    const keep: number[] = [], where: number[] = [];
    cells.forEach((c, k) => {
      const j = local(c);
      if (j >= 0) (keep.push(k), where.push(j));
    });
    const pick = (a: Float32Array | undefined, k: number) => a && Float32Array.from(keep.flatMap((c) => Array.from({ length: k }, (_, m) => a[k * c + m])));
    return {
      ...rest,
      ...fanTable(force, mostFlux(inp.fan)),
      cells: Int32Array.from(where),
      all: cells.length,
      ...(swirl ? { swirl: pick(swirl, 3) } : {}),
      ...(blades ? { blades: { ...blades, round: pick(blades.round, 3)!, r: pick(blades.r, 1)!, beta: pick(blades.beta, 1)!, share: pick(blades.share, 1)!, row: pick(blades.row, 1), past: pick(blades.past, 1) } } : {}),
    };
  })();
  const inRho = inp.inRho && cut(inp.inRho).map((j) => (j < 0 ? -1 : local(j)));
  const { settle: _s, progress: _p, fan: _f, ...plain } = inp;
  return {
    me, z0, layers: nz, owner: cut(owner),
    data: {
      ...plain,
      dims: [nx, ny, deep],
      kind: cut(inp.kind),
      ...(inp.inU ? { inU: cut(inp.inU, 3) } : {}),
      ...(inRho ? { inRho } : {}),
      ...(inp.openRho ? { openRho: cut(inp.openRho) } : {}),
      ...(inp.wallDist ? { wallDist: cut(inp.wallDist) } : {}),
      ...(inp.mix2 ? { mix2: cut(inp.mix2) } : {}),
      ...(walls ? { walls } : {}),
      ...(fan ? { fan } : {}),
    },
  };
}

/** What a part needs from another: directions of cubes, each `direction · 2²⁶ + cube` in the whole lattice. */
const PACK = 2 ** 26;

/** A part at work. */
export interface PartRun {
  run: LatticeRun;
  /** What it needs from each other part (nothing: not there). */
  needs: Map<number, Float64Array>;
  /** Asked by another part: what it needs from here. */
  give(to: number, what: Float64Array): void;
  /** The parts this one gives to. */
  to(): number[];
  /** What `to` needs, as it is now. */
  pack(to: number, into?: Float32Array): Float32Array;
  /** What came from `from`. */
  unpack(from: number, v: Float32Array): void;
  /** Its own cubes' flow (19 directions, one after another), and where they are in the whole lattice. */
  own: Int32Array;
  flow(): Float32Array;
  out(steps: number): { rho: Float32Array; u: Float32Array };
}

export function runPart(part: LatticePart): PartRun {
  const { data, owner, me, z0, layers } = part;
  const [nx, ny, deep] = data.dims;
  const L = nx * ny, n = L * deep;
  const mine = Uint8Array.from(owner, (o) => (o === me ? 1 : 0));
  // (A cube of its own twice in its box - wrapped round: only the one inside.)
  const { fan, ...plain } = data;
  const inp: LatticeInput = { ...plain, ...(fan ? { fan: { ...fan, force: (x: number) => fromTable(fan, x) } } : {}) };
  const run = latticeRun(inp, mine);
  const M = run.plan.M;
  const whole = (j: number) => ((((Math.floor(j / L) + z0) % layers) + layers) % layers) * L + (j % L);
  const local = (i: number) => ((((Math.floor(i / L) - z0) % layers) + layers) % layers) * L + (i % L);
  // What it reads from the others' cubes.
  const need = new Map<number, Set<number>>();
  const ask = (q: number, j: number) => {
    if (j < 0 || j >= n) throw new Error("the lattice's part reads past its box");
    if (mine[j]) return;
    let s = need.get(owner[j]);
    if (!s) need.set(owner[j], (s = new Set()));
    s.add(q * PACK + j);
  };
  const { room, wallK, wallGeo, others, quick } = run.plan;
  for (const k of room.next) if (!mine[k]) throw new Error("the lattice's part has room between two parts");
  const kind = data.kind;
  const own: number[] = [];
  for (let i = 0; i < n; i++) if (mine[i]) own.push(i);
  for (const list of [others, ...quick.map((g) => g.list)])
    for (const i of list) {
      if (kind[i] === INLET) {
        const src = data.inRho ? data.inRho[i] : -1;
        if (src >= 0) for (let q = 0; q < 19; q++) ask(q, src);
        continue;
      }
      const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / L);
      for (let q = 1; q < 19; q++) {
        let ax = x - CX[q], ay = y - CY[q];
        const az = z - CZ[q];
        if (data.wrapX) ax = (ax + nx) % nx;
        if (data.wrap) ay = (ay + ny) % ny;
        const j = ax + nx * (ay + ny * az);
        if (kind[j] !== SOLID) ask(q, j);
      }
      const far = wallK && wallK[i] >= 0 ? wallGeo[10 * wallK[i] + 5] : -1;
      if (far >= 0) for (let q = 0; q < 19; q++) ask(q, far);
    }
  // Each other part's directions: where they go here (in the order asked for).
  const into = new Map<number, Int32Array>(), needs = new Map<number, Float64Array>();
  for (const [from, s] of need) {
    const list = [...s].sort((a, b) => a - b);
    into.set(from, Int32Array.from(list, (v) => Math.floor(v / PACK) * M + (v % PACK)));
    needs.set(from, Float64Array.from(list, (v) => Math.floor(v / PACK) * PACK + whole(v % PACK)));
  }
  const gives = new Map<number, Int32Array>();
  const ownAt = Int32Array.from(own);
  return {
    run,
    needs,
    give: (to, what) => void gives.set(to, Int32Array.from(what, (v) => Math.floor(v / PACK) * M + local(v % PACK))),
    to: () => [...gives.keys()],
    pack: (to, buf) => {
      const at = gives.get(to)!, f = run.f(), v = buf && buf.length === at.length ? buf : new Float32Array(at.length);
      for (let k = 0; k < at.length; k++) v[k] = f[at[k]];
      return v;
    },
    unpack: (from, v) => {
      const at = into.get(from)!, f = run.f();
      for (let k = 0; k < at.length; k++) f[at[k]] = v[k];
    },
    own: Int32Array.from(own, whole),
    flow: () => {
      const f = run.f(), v = new Float32Array(19 * ownAt.length);
      for (let q = 0; q < 19; q++) for (let k = 0; k < ownAt.length; k++) v[q * ownAt.length + k] = f[q * M + ownAt[k]];
      return v;
    },
    out: (steps) => {
      const o = run.out(steps), rho = new Float32Array(ownAt.length), u = new Float32Array(3 * ownAt.length);
      ownAt.forEach((i, k) => {
        rho[k] = o.rho[i];
        for (let a = 0; a < 3; a++) u[3 * k + a] = o.u[3 * i + a];
      });
      return { rho, u };
    },
  };
}

/** The parts' sums over a step together. */
export const addSums = (sums: ArrayLike<number>[]): StepSums => {
  const t: StepSums = [0, 0, 0, 0, 0];
  for (const s of sums) for (let k = 0; k < 5; k++) t[k] += s[k];
  return t;
};

/** The parts' results put together. */
export function joinParts(cells: number, parts: { own: Int32Array; rho: Float32Array; u: Float32Array }[], rest: Pick<LatticeOut, "forces" | "steps" | "fan">): LatticeOut {
  const rho = new Float32Array(cells), u = new Float32Array(3 * cells);
  for (const p of parts)
    p.own.forEach((i, k) => {
      rho[i] = p.rho[k];
      for (let a = 0; a < 3; a++) u[3 * i + a] = p.u[3 * k + a];
    });
  return { rho, u, ...rest };
}

/** Does a step's sum go into anything (the parts have to wait for each other's then)? */
export const sumsCount = (inp: { fan?: unknown; tail?: number; steps: number }, s: number) => !!inp.fan || s >= inp.steps - tailOf(inp as LatticeInput);

/** The parts one after another on this thread: as the threads do it (tests hold it against the lattice in one piece). */
export function solveParts(inp: LatticeInput, parts: LatticePart[]): LatticeOut {
  const N = inp.kind.length, M = N + 1061;
  const runs = parts.map(runPart);
  runs.forEach((r, p) => r.needs.forEach((what, from) => runs[from].give(p, what)));
  const swap = () => runs.forEach((r, p) => r.to().forEach((to) => runs[to].unpack(p, r.pack(to))));
  swap();
  const settled = calmer();
  const forces: LatticeOut["forces"] = [];
  let s = 0;
  for (; s < inp.steps; s++) {
    const sum = addSums(runs.map((r) => r.run.step(s)));
    runs.forEach((r) => r.run.after(s, sum));
    if (tailOf(inp) && s >= inp.steps - tailOf(inp)) forces.push([sum[0], sum[1], sum[2]]);
    swap();
    if (looksFast(inp, s)) {
      const most = Math.max(...runs.map((r) => r.run.fastest()));
      if (wentWild(inp, most)) return wildOut(s, most);
    }
    if (looksCalm(inp, s) && settled(inp.settle!(wholeFlow(M, runs.map((r) => ({ own: r.own, v: r.flow() }))), M))) {
      s++;
      break;
    }
  }
  return joinParts(N, runs.map((r) => ({ own: r.own, ...r.out(s) })), { forces, steps: s, fan: runs[0].run.out(s).fan });
}

/** The parts' flow as the whole lattice's, its directions `M` apart. */
export function wholeFlow(M: number, parts: { own: Int32Array; v: Float32Array }[], into?: Float32Array): Float32Array {
  const f = into ?? new Float32Array(19 * M);
  for (const { own, v } of parts) for (let q = 0; q < 19; q++) for (let k = 0; k < own.length; k++) f[q * M + own[k]] = v[q * own.length + k];
  return f;
}
