// Port of mesh2cad (MIT, © 2026 gregfranco) – see THIRD-PARTY-NOTICES.md
//
// The little linear algebra the port needs in place of numpy: vectors of three numbers, small dense systems, and
// the eigenvectors of small symmetric matrices (which also stand in for the SVDs the original takes of point
// clouds - the directions of a cloud are the eigenvectors of its covariance).

export type V3 = [number, number, number];

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): number => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
/** The vector at length one (a zero vector stays zero). */
export const unit = (a: V3): V3 => {
  const n = norm(a);
  return n > 0 ? [a[0] / n, a[1] / n, a[2] / n] : [a[0], a[1], a[2]];
};
/** a + b * k. */
export const addScaled = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const mean = (P: V3[]): V3 => {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const p of P) (x += p[0]), (y += p[1]), (z += p[2]);
  const n = Math.max(1, P.length);
  return [x / n, y / n, z / n];
};
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Two unit vectors square to `a` and to each other. */
export function perpBasis(a0: V3): [V3, V3] {
  const a = unit(a0);
  const t: V3 = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const e1 = unit(cross(a, t));
  return [e1, cross(a, e1)];
}

/**
 * A x = b for a small dense A (Gaussian elimination, the largest pivot of each column first). Null where A is
 * singular to working precision.
 */
export function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (!(Math.abs(M[p][c]) > 1e-300) || !Number.isFinite(M[p][c])) return null;
    if (p !== c) [M[p], M[c]] = [M[c], M[p]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      if (f === 0) continue;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x.every(Number.isFinite) ? x : null;
}

/**
 * The eigenvalues (rising) and eigenvectors (vectors[i] belongs to values[i]) of a small symmetric matrix, by
 * Jacobi rotations.
 */
export function eighSym(S: number[][]): { values: number[]; vectors: number[][] } {
  const n = S.length;
  const A = S.map((r) => [...r]);
  const V: number[][] = A.map((_, i) => A.map((__, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] * A[i][j];
    let diag = 0;
    for (let i = 0; i < n; i++) diag += A[i][i] * A[i][i];
    if (off <= 1e-32 * (diag + off) || off === 0) break;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (A[p][q] === 0) continue;
        const theta = (A[q][q] - A[p][p]) / (2 * A[p][q]);
        const t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = A[k][p];
          const akq = A[k][q];
          A[k][p] = c * akp - s * akq;
          A[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = A[p][k];
          const aqk = A[q][k];
          A[p][k] = c * apk - s * aqk;
          A[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = V[k][p];
          const vkq = V[k][q];
          V[k][p] = c * vkp - s * vkq;
          V[k][q] = s * vkp + c * vkq;
        }
      }
  }
  const order = A.map((_, i) => i).sort((i, j) => A[i][i] - A[j][j]);
  return { values: order.map((i) => A[i][i]), vectors: order.map((i) => V.map((row) => row[i])) };
}

/** The directions of a cloud of vectors about its mean: [widest, middle, narrowest], and how wide it is along each. */
export function cloudAxes(P: V3[]): { center: V3; axes: [V3, V3, V3]; spread: [number, number, number] } {
  const c = mean(P);
  const S = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (const p of P) {
    const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
    for (let i = 0; i < 3; i++) for (let j = i; j < 3; j++) S[i][j] += d[i] * d[j];
  }
  S[1][0] = S[0][1];
  S[2][0] = S[0][2];
  S[2][1] = S[1][2];
  const e = eighSym(S);
  const v = (i: number): V3 => [e.vectors[i][0], e.vectors[i][1], e.vectors[i][2]];
  const s = (i: number) => Math.sqrt(Math.max(0, e.values[i]));
  return { center: c, axes: [v(2), v(1), v(0)], spread: [s(2), s(1), s(0)] };
}

/** The least-squares x of A x = b (more rows than columns), by the normal equations. Null where they are singular. */
export function lstsq(A: number[][], b: number[]): number[] | null {
  const k = A[0]?.length ?? 0;
  const N = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const r = new Array<number>(k).fill(0);
  for (let i = 0; i < A.length; i++) {
    const row = A[i];
    for (let p = 0; p < k; p++) {
      r[p] += row[p] * b[i];
      for (let q = p; q < k; q++) N[p][q] += row[p] * row[q];
    }
  }
  for (let p = 0; p < k; p++) for (let q = 0; q < p; q++) N[p][q] = N[q][p];
  return solve(N, r);
}

/** The inverse of a symmetric 3 × 3 matrix where it has one, the nearest thing to it where it has not (as numpy's pinv). */
export function pinvSym3(S: number[][], rcond = 1e-12): number[][] {
  const e = eighSym(S);
  const top = Math.max(...e.values.map(Math.abs));
  const out = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let k = 0; k < 3; k++) {
    if (!(Math.abs(e.values[k]) > rcond * top)) continue;
    const v = e.vectors[k];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) out[i][j] += (v[i] * v[j]) / e.values[k];
  }
  return out;
}
