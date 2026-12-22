// Is what came out of a join or a cut what the two solids say it must be? Told by straight lines through all three: how
// far each line runs inside the body, inside the tool, and inside the result. Worked out on their triangles alone, so it
// does not lean on the engine that made the cut - asked itself, that engine is wrong the same way twice.

export interface Tri {
  vertices: ArrayLike<number>;
  triangles: ArrayLike<number>;
}
type P = [number, number, number];
type Run = [number, number];

/** The lines: side by side, all the one way (a slanting one, so none runs along an edge), a square of them over a box. */
export interface Lines {
  n: number;
  step: number;
  d: P;
  u: P;
  v: P;
  /** The middle of the square. */
  o: P;
}

const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function linesOver(lo: P, hi: P, n: number): Lines {
  const l = Math.hypot(0.3713, 0.2217, 0.9017);
  const d: P = [0.3713 / l, 0.2217 / l, 0.9017 / l];
  const k = Math.hypot(d[0], d[2]);
  const u: P = [d[2] / k, 0, -d[0] / k];
  const v: P = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  const o: P = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const half = [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2];
  const reach = Math.max(...[u, v].map((w) => half[0] * Math.abs(w[0]) + half[1] * Math.abs(w[1]) + half[2] * Math.abs(w[2])));
  return { n, step: (2 * reach) / n, d, u, v, o };
}

/** For each line, where it runs inside a solid. Null for a line that can't be told (it met an edge: an odd count). */
export function runsIn(m: Tri, L: Lines): (Run[] | null)[] {
  const { n, step } = L;
  const hits: number[][] = Array.from({ length: n * n }, () => []);
  const x = m.vertices;
  const count = Math.floor(x.length / 3);
  const [a, b, c] = [new Float64Array(count), new Float64Array(count), new Float64Array(count)];
  for (let i = 0; i < count; i++) {
    const p: P = [x[3 * i] - L.o[0], x[3 * i + 1] - L.o[1], x[3 * i + 2] - L.o[2]];
    // In steps of the square: line (i, k) is at i, k.
    ((a[i] = dot(p, L.u) / step + n / 2 - 0.4871), (b[i] = dot(p, L.v) / step + n / 2 - 0.5113), (c[i] = dot(p, L.d)));
  }
  const t = m.triangles;
  for (let q = 0; q + 2 < t.length; q += 3) {
    const [i, j, k] = [t[q], t[q + 1], t[q + 2]];
    const x0 = Math.max(0, Math.ceil(Math.min(a[i], a[j], a[k])));
    const x1 = Math.min(n - 1, Math.floor(Math.max(a[i], a[j], a[k])));
    const y0 = Math.max(0, Math.ceil(Math.min(b[i], b[j], b[k])));
    const y1 = Math.min(n - 1, Math.floor(Math.max(b[i], b[j], b[k])));
    if (x0 > x1 || y0 > y1) continue;
    const det = (a[j] - a[i]) * (b[k] - b[i]) - (a[k] - a[i]) * (b[j] - b[i]);
    if (Math.abs(det) < 1e-14) continue;
    for (let y = y0; y <= y1; y++)
      for (let z = x0; z <= x1; z++) {
        const s = ((z - a[i]) * (b[k] - b[i]) - (y - b[i]) * (a[k] - a[i])) / det;
        const r = ((y - b[i]) * (a[j] - a[i]) - (z - a[i]) * (b[j] - b[i])) / det;
        if (s < 0 || r < 0 || s + r > 1) continue;
        hits[y * n + z].push(c[i] + s * (c[j] - c[i]) + r * (c[k] - c[i]));
      }
  }
  return hits.map((h) => {
    if (h.length % 2) return null;
    h.sort((p, q) => p - q);
    const out: Run[] = [];
    for (let i = 0; i < h.length; i += 2) if (h[i + 1] - h[i] > 1e-9) out.push([h[i], h[i + 1]]);
    return out;
  });
}

const length = (r: Run[]) => r.reduce((s, [a, b]) => s + b - a, 0);
/** How long two sets of runs have in common. */
function shared(p: Run[], q: Run[]): number {
  let s = 0;
  for (const [a, b] of p) for (const [c, d] of q) s += Math.max(0, Math.min(b, d) - Math.max(a, c));
  return s;
}

/**
 * How far a result is off: as a volume (about), and on how many of the lines by more than `slack` - what coarse
 * triangles can be out by where a line grazes a round side. `tool`: about how much of the tool the lines saw.
 */
export function offBy(op: "fuse" | "cut", body: (Run[] | null)[], tool: (Run[] | null)[], made: (Run[] | null)[], L: Lines, slack: number): { volume: number; lines: number; tool: number } {
  let [sum, lines, all] = [0, 0, 0];
  for (let i = 0; i < made.length; i++) {
    const [b, t, m] = [body[i], tool[i], made[i]];
    if (!b || !t || !m) continue;
    const both = shared(b, t);
    const want = op === "fuse" ? length(b) + length(t) - both : length(b) - both;
    const off = length(m) - want;
    sum += off;
    all += length(t);
    if (Math.abs(off) > slack) lines++;
  }
  return { volume: sum * L.step ** 2, lines, tool: all * L.step ** 2 };
}
