// A body's moments of inertia, worked out on its mesh: each triangle with a point inside makes a tetrahedron, and a
// tetrahedron's volume integrals are known exactly - summed (signed), they are the closed body's. Then the tensor is
// moved to the centre of mass and turned to its principal axes (Jacobi's rotations). Our own, on a plain mesh.

export type Mat3 = [number, number, number, number, number, number, number, number, number];

export interface MeshInertia {
  volume: number;
  center: [number, number, number];
  /** The inertia tensor about the centre of mass, along X, Y, Z, at a density of 1 (length^5); row by row. */
  tensor: Mat3;
}

/** Volume, centre and inertia tensor (density 1) of a closed mesh: x, y, z of each vertex, three vertices a triangle. */
export function meshInertia(v: ArrayLike<number>, tri: ArrayLike<number>): MeshInertia {
  // (Measured from the box's middle, so a body far from the origin loses no digits.)
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < v.length; i += 3) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], v[i + k])), (hi[k] = Math.max(hi[k], v[i + k]));
  const o = [0, 1, 2].map((k) => (v.length ? (lo[k] + hi[k]) / 2 : 0));
  let vol = 0;
  const m1 = [0, 0, 0];
  const m2 = [0, 0, 0, 0, 0, 0]; // xx yy zz xy yz zx
  const P = (i: number) => [v[3 * i] - o[0], v[3 * i + 1] - o[1], v[3 * i + 2] - o[2]];
  for (let t = 0; t + 2 < tri.length; t += 3) {
    const a = P(tri[t]), b = P(tri[t + 1]), c = P(tri[t + 2]);
    const d = (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    vol += d;
    const s = [a[0] + b[0] + c[0], a[1] + b[1] + c[1], a[2] + b[2] + c[2]];
    for (let k = 0; k < 3; k++) m1[k] += (d * s[k]) / 4;
    const q = (i: number, j: number) => (d / 20) * (a[i] * a[j] + b[i] * b[j] + c[i] * c[j] + s[i] * s[j]);
    m2[0] += q(0, 0), m2[1] += q(1, 1), m2[2] += q(2, 2), m2[3] += q(0, 1), m2[4] += q(1, 2), m2[5] += q(2, 0);
  }
  // (A mesh wound inside out: the same body.)
  const sg = vol < 0 ? -1 : 1;
  vol *= sg;
  for (let k = 0; k < 3; k++) m1[k] *= sg;
  for (let k = 0; k < 6; k++) m2[k] *= sg;
  const c = vol > 0 ? m1.map((x) => x / vol) : [0, 0, 0];
  // Second moments about the centre (parallel axes), then the tensor.
  const xx = m2[0] - vol * c[0] * c[0], yy = m2[1] - vol * c[1] * c[1], zz = m2[2] - vol * c[2] * c[2];
  const xy = m2[3] - vol * c[0] * c[1], yz = m2[4] - vol * c[1] * c[2], zx = m2[5] - vol * c[2] * c[0];
  return {
    volume: vol,
    center: [c[0] + o[0], c[1] + o[1], c[2] + o[2]],
    tensor: [yy + zz, -xy, -zx, -xy, zz + xx, -yz, -zx, -yz, xx + yy],
  };
}

/** The tensor moved from the centre of mass to parallel axes through `p` (mass m, the centre at c). */
export function shifted(t: Mat3, m: number, c: number[], p: number[]): Mat3 {
  const d = [c[0] - p[0], c[1] - p[1], c[2] - p[2]];
  const dd = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
  return t.map((x, i) => {
    const r = Math.floor(i / 3), k = i % 3;
    return x + m * ((r === k ? dd : 0) - d[r] * d[k]);
  }) as Mat3;
}

/** Principal moments (smallest first) and their axes (unit, one per moment), by Jacobi's rotations. */
export function principal(t: Mat3): { moments: [number, number, number]; axes: [number, number, number][] } {
  const a = [[t[0], t[1], t[2]], [t[3], t[4], t[5]], [t[6], t[7], t[8]]];
  const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 50; sweep++) {
    const off = Math.abs(a[0][1]) + Math.abs(a[0][2]) + Math.abs(a[1][2]);
    const scale = Math.abs(a[0][0]) + Math.abs(a[1][1]) + Math.abs(a[2][2]);
    if (off <= 1e-14 * (scale || 1)) break;
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (Math.abs(a[p][q]) < 1e-300) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const tt = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const cs = 1 / Math.sqrt(tt * tt + 1), sn = tt * cs;
      for (let k = 0; k < 3; k++) {
        const akp = a[k][p], akq = a[k][q];
        a[k][p] = cs * akp - sn * akq;
        a[k][q] = sn * akp + cs * akq;
      }
      for (let k = 0; k < 3; k++) {
        const apk = a[p][k], aqk = a[q][k];
        a[p][k] = cs * apk - sn * aqk;
        a[q][k] = sn * apk + cs * aqk;
      }
      for (let k = 0; k < 3; k++) {
        const vkp = V[k][p], vkq = V[k][q];
        V[k][p] = cs * vkp - sn * vkq;
        V[k][q] = sn * vkp + cs * vkq;
      }
    }
  }
  const order = [0, 1, 2].sort((i, j) => a[i][i] - a[j][j]);
  return {
    moments: order.map((i) => a[i][i]) as [number, number, number],
    axes: order.map((i) => [V[0][i], V[1][i], V[2][i]] as [number, number, number]),
  };
}
