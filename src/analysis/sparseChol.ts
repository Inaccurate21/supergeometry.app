// A direct solve of a surface's balance (thin walls, feaShell.ts): the surface cut in halves again and again along the
// thinnest seams (nested dissection), and the halves worked out before the seams that join them, front by front (a
// multifrontal Cholesky). A thin wall bends a hundred thousand times easier than it stretches, which conjugate gradients
// take thousands of rounds to find out; this takes the same short time whatever the wall.

/** Nodes `from`…`to` (in the order given back), worked out together after the fronts `kids`. */
export interface Front {
  from: number;
  to: number;
  kids: number[];
}

/** The nodes in the order to work them out, and the fronts (children before their parents). */
export function dissect(X: ArrayLike<number>, nbr: readonly Iterable<number>[], nodes: number[], leaf = 24): { order: number[]; fronts: Front[] } {
  const order: number[] = [];
  const fronts: Front[] = [];
  /** 1: the left half, 2: the right. */
  const side = new Uint8Array(nbr.length);
  const add = (own: number[], kids: number[]): number => {
    const from = order.length;
    for (const v of own) order.push(v);
    return fronts.push({ from, to: order.length, kids }) - 1;
  };
  const cut = (list: number[]): number => {
    if (list.length <= leaf) return add(list, []);
    let best: { l: number[]; s: number[]; r: number[] } | null = null;
    for (let a = 0; a < 3; a++) {
      const b = (a + 1) % 3, c = (a + 2) % 3;
      const at = (v: number, k: number) => X[3 * v + k];
      const by = [...list].sort((p, q) => at(p, a) - at(q, a) || at(p, b) - at(q, b) || at(p, c) - at(q, c) || p - q);
      const half = by.length >> 1;
      by.forEach((v, i) => (side[v] = i < half ? 1 : 2));
      const l: number[] = [], s: number[] = [];
      for (let i = 0; i < half; i++) {
        let seam = false;
        for (const w of nbr[by[i]]) if (side[w] === 2) { seam = true; break; }
        (seam ? s : l).push(by[i]);
      }
      if (!best || s.length < best.s.length) best = { l, s, r: by.slice(half) };
      for (const v of list) side[v] = 0;
    }
    const { l, s, r } = best!;
    const kids = [l, r].filter((x) => x.length).map(cut);
    return add(s, kids);
  };
  if (nodes.length) cut(nodes);
  return { order, fronts };
}

/**
 * The factor of a symmetric matrix (its lower half by rows, columns sorted, the diagonal last), over fronts of its
 * numbers. Null when it is not positive definite, or would take more than `most` numbers.
 */
export function cholesky(n: number, rowStart: Int32Array, col: Int32Array, val: Float64Array, fronts: readonly Front[], tick?: (part: number) => void, most = 4e7): ((src: Float64Array, dst: Float64Array) => void) | null {
  // The lower half by columns.
  const colStart = new Int32Array(n + 1);
  for (let q = 0; q < col.length; q++) colStart[col[q] + 1]++;
  for (let c = 0; c < n; c++) colStart[c + 1] += colStart[c];
  const row = new Int32Array(col.length);
  const cv = new Float64Array(col.length);
  {
    const put = colStart.slice();
    for (let r = 0; r < n; r++) for (let q = rowStart[r]; q < rowStart[r + 1]; q++) ((row[put[col[q]]] = r), (cv[put[col[q]]++] = val[q]));
  }
  // What each front touches past itself; how many numbers and how much work that makes.
  const mark = new Int32Array(n).fill(-1);
  const past: Int32Array[] = [];
  let size = 0, work = 0;
  const cost: number[] = [];
  fronts.forEach((f, k) => {
    const list: number[] = [];
    const see = (r: number) => {
      if (r >= f.to && mark[r] !== k) ((mark[r] = k), list.push(r));
    };
    for (let c = f.from; c < f.to; c++) for (let q = colStart[c]; q < colStart[c + 1]; q++) see(row[q]);
    for (const j of f.kids) for (const r of past[j]) see(r);
    past.push(Int32Array.from(list).sort());
    const s = f.to - f.from, m = s + list.length;
    size += s * m;
    cost.push((work += s * m * m));
  });
  if (size > most) return null;
  /** Each front's columns: m rows (its own numbers, then those past it) by s columns, row by row. */
  const L: Float64Array[] = [];
  const left: (Float64Array | null)[] = [];
  const at = new Int32Array(n);
  let told = 0;
  for (let k = 0; k < fronts.length; k++) {
    const f = fronts[k];
    const s = f.to - f.from, p = past[k].length, m = s + p;
    for (let i = 0; i < s; i++) at[f.from + i] = i;
    for (let i = 0; i < p; i++) at[past[k][i]] = s + i;
    const F = new Float64Array(m * m);
    for (let c = 0; c < s; c++) for (let q = colStart[f.from + c]; q < colStart[f.from + c + 1]; q++) F[at[row[q]] * m + c] += cv[q];
    for (const j of f.kids) {
      const S = left[j]!, ps = past[j], w = ps.length;
      for (let a = 0; a < w; a++) {
        const ra = at[ps[a]];
        for (let b = 0; b <= a; b++) F[ra * m + at[ps[b]]] += S[a * w + b];
      }
      left[j] = null;
    }
    // Row by row: each number is its own less the products of the rows already done.
    for (let i = 0; i < m; i++) {
      const ri = i * m, end = Math.min(i, s);
      for (let j = 0; j < end; j++) {
        const rj = j * m;
        let v = F[ri + j];
        for (let q = 0; q < j; q++) v -= F[ri + q] * F[rj + q];
        F[ri + j] = v / F[rj + j];
      }
      if (i < s) {
        let d = F[ri + i];
        for (let q = 0; q < i; q++) d -= F[ri + q] * F[ri + q];
        if (!(d > 1e-15)) return null;
        F[ri + i] = Math.sqrt(d);
      }
    }
    const S = new Float64Array(p * p);
    for (let a = 0; a < p; a++) {
      const ra = (s + a) * m;
      for (let b = 0; b <= a; b++) {
        const rb = (s + b) * m;
        let v = F[ra + s + b];
        for (let q = 0; q < s; q++) v -= F[ra + q] * F[rb + q];
        S[a * p + b] = v;
      }
    }
    left.push(S);
    const own = new Float64Array(m * s);
    for (let i = 0; i < m; i++) for (let j = 0; j < s; j++) own[i * s + j] = F[i * m + j];
    L.push(own);
    if (tick && cost[k] - told > work / 50) tick((told = cost[k]) / work);
  }
  return (src, dst) => {
    dst.set(src);
    for (let k = 0; k < fronts.length; k++) {
      const { from, to } = fronts[k];
      const s = to - from, l = L[k], ps = past[k];
      for (let i = 0; i < s; i++) {
        let v = dst[from + i];
        for (let q = 0; q < i; q++) v -= l[i * s + q] * dst[from + q];
        dst[from + i] = v / l[i * s + i];
      }
      for (let a = 0; a < ps.length; a++) {
        let v = 0;
        for (let q = 0, o = (s + a) * s; q < s; q++) v += l[o + q] * dst[from + q];
        dst[ps[a]] -= v;
      }
    }
    for (let k = fronts.length - 1; k >= 0; k--) {
      const { from, to } = fronts[k];
      const s = to - from, l = L[k], ps = past[k];
      for (let a = 0; a < ps.length; a++) {
        const v = dst[ps[a]];
        for (let q = 0, o = (s + a) * s; q < s; q++) dst[from + q] -= l[o + q] * v;
      }
      for (let i = s - 1; i >= 0; i--) {
        const v = (dst[from + i] /= l[i * s + i]);
        for (let q = 0; q < i; q++) dst[from + q] -= l[i * s + q] * v;
      }
    }
  };
}
