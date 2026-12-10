// Mesh simplification for a print file: fewer triangles, the shape kept. Edges are collapsed one at a time, the
// cheapest first - the cost being how far the merged point lies from the planes of the triangles it stood on (their
// squared distances summed: a 4×4 form per point). A collapse that would turn a triangle over, leave a sliver, or
// tear the closed surface (two points sharing more than the edge's two neighbours) is passed by. Our own; plain
// arrays, no library.

export interface PlainMesh {
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
}

/** Points that are the same point to within `tol` merged into one (the kernel writes each face's points apart). */
export function weld(m: PlainMesh, tol = 1e-6): { positions: number[]; indices: number[] } {
  const key = (i: number) => `${Math.round(m.positions[3 * i] / tol)},${Math.round(m.positions[3 * i + 1] / tol)},${Math.round(m.positions[3 * i + 2] / tol)}`;
  const seen = new Map<string, number>();
  const positions: number[] = [];
  const map: number[] = [];
  for (let i = 0; i < m.positions.length / 3; i++) {
    const k = key(i);
    let j = seen.get(k);
    if (j === undefined) {
      j = positions.length / 3;
      seen.set(k, j);
      positions.push(m.positions[3 * i], m.positions[3 * i + 1], m.positions[3 * i + 2]);
    }
    map.push(j);
  }
  const indices: number[] = [];
  for (let t = 0; t + 2 < m.indices.length; t += 3) {
    const a = map[m.indices[t]], b = map[m.indices[t + 1]], c = map[m.indices[t + 2]];
    if (a !== b && b !== c && c !== a) indices.push(a, b, c);
  }
  return { positions, indices };
}

type Q = Float64Array; // the symmetric 4×4 as 10 numbers: aa ab ac ad bb bc bd cc cd dd

const qPlane = (a: number, b: number, c: number, d: number, w = 1): Q => Float64Array.of(a * a * w, a * b * w, a * c * w, a * d * w, b * b * w, b * c * w, b * d * w, c * c * w, c * d * w, d * d * w);
const qAdd = (p: Q, q: Q) => {
  for (let i = 0; i < 10; i++) p[i] += q[i];
};
const qErr = (q: Q, x: number, y: number, z: number) =>
  q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];

/** A min-heap of (cost, edge), stale entries told by a version number. */
class Heap {
  c: number[] = [];
  a: number[] = [];
  b: number[] = [];
  v: number[] = [];
  push(cost: number, a: number, b: number, ver: number) {
    this.c.push(cost), this.a.push(a), this.b.push(b), this.v.push(ver);
    let i = this.c.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.c[p] <= this.c[i]) break;
      this.swap(i, p);
      i = p;
    }
  }
  pop(): [number, number, number, number] | null {
    const n = this.c.length;
    if (!n) return null;
    const top: [number, number, number, number] = [this.c[0], this.a[0], this.b[0], this.v[0]];
    this.swap(0, n - 1);
    this.c.pop(), this.a.pop(), this.b.pop(), this.v.pop();
    let i = 0;
    for (;;) {
      const l = 2 * i + 1, r = l + 1;
      let m = i;
      if (l < this.c.length && this.c[l] < this.c[m]) m = l;
      if (r < this.c.length && this.c[r] < this.c[m]) m = r;
      if (m === i) break;
      this.swap(i, m);
      i = m;
    }
    return top;
  }
  private swap(i: number, j: number) {
    for (const k of [this.c, this.a, this.b, this.v]) [k[i], k[j]] = [k[j], k[i]];
  }
}

/**
 * The mesh with about `keep` (0 to 1) of its triangles - or fewer, never below what keeps it a closed shape. `most`:
 * the furthest (mm) a point may go from the surface it stood on; 0 for no such limit.
 */
export function decimate(m: PlainMesh, keep: number, most = 0): { positions: number[]; indices: number[] } {
  const w = weld(m);
  const P = w.positions;
  const F = w.indices.slice();
  const nv = P.length / 3, nf = F.length / 3;
  const target = Math.max(4, Math.round(nf * Math.min(1, Math.max(0, keep))));
  if (target >= nf) return w;
  const alive = new Uint8Array(nf).fill(1);
  const vf: number[][] = Array.from({ length: nv }, () => []);
  for (let f = 0; f < nf; f++) for (let k = 0; k < 3; k++) vf[F[3 * f + k]].push(f);
  const Qs: Q[] = Array.from({ length: nv }, () => new Float64Array(10));
  // (The same, unweighted: squared distances themselves, for the limit on how far a point may go.)
  const Qd: Q[] = Array.from({ length: nv }, () => new Float64Array(10));
  const normal = (f: number, sub?: [number, number, number, number]): [number, number, number, number] => {
    // (With one corner moved to `sub`'s place, if given: what the triangle would be.)
    const idx = [F[3 * f], F[3 * f + 1], F[3 * f + 2]];
    const pt = (i: number) => (sub && i === sub[0] ? [sub[1], sub[2], sub[3]] : [P[3 * i], P[3 * i + 1], P[3 * i + 2]]);
    const [a, b, c] = idx.map(pt);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(n[0], n[1], n[2]);
    return [n[0], n[1], n[2], l];
  };
  for (let f = 0; f < nf; f++) {
    const [x, y, z, l] = normal(f);
    if (!(l > 0)) continue;
    const a = F[3 * f];
    const n = [x / l, y / l, z / l];
    const d = -(n[0] * P[3 * a] + n[1] * P[3 * a + 1] + n[2] * P[3 * a + 2]);
    // (Weighted by the triangle's area: a big flat face holds its points more firmly than a sliver.)
    const q = qPlane(n[0], n[1], n[2], d, l / 2);
    const qd = qPlane(n[0], n[1], n[2], d);
    for (let k = 0; k < 3; k++) qAdd(Qs[F[3 * f + k]], q), qAdd(Qd[F[3 * f + k]], qd);
  }
  // Open edges (a mesh with holes): held by a plane square to their face, so the hole's rim keeps its line.
  const edgeCount = new Map<string, number>();
  const ek = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
  for (let f = 0; f < nf; f++) for (let k = 0; k < 3; k++) {
    const e = ek(F[3 * f + k], F[3 * f + ((k + 1) % 3)]);
    edgeCount.set(e, (edgeCount.get(e) ?? 0) + 1);
  }
  for (let f = 0; f < nf; f++) for (let k = 0; k < 3; k++) {
    const a = F[3 * f + k], b = F[3 * f + ((k + 1) % 3)];
    if (edgeCount.get(ek(a, b)) !== 1) continue;
    const [nx, ny, nz, l] = normal(f);
    if (!(l > 0)) continue;
    const e = [P[3 * b] - P[3 * a], P[3 * b + 1] - P[3 * a + 1], P[3 * b + 2] - P[3 * a + 2]];
    const s = [e[1] * nz - e[2] * ny, e[2] * nx - e[0] * nz, e[0] * ny - e[1] * nx];
    const sl = Math.hypot(s[0], s[1], s[2]);
    if (!(sl > 0)) continue;
    const n = [s[0] / sl, s[1] / sl, s[2] / sl];
    const q = qPlane(n[0], n[1], n[2], -(n[0] * P[3 * a] + n[1] * P[3 * a + 1] + n[2] * P[3 * a + 2]), 1e3 * (e[0] ** 2 + e[1] ** 2 + e[2] ** 2));
    qAdd(Qs[a], q), qAdd(Qs[b], q);
  }
  const gone = new Uint8Array(nv);
  /** Where the merged point goes and what it costs: the best of the two ends and the middle. */
  const place = (a: number, b: number): [number, number, number, number] => {
    const q = Float64Array.from(Qs[a]);
    qAdd(q, Qs[b]);
    let best: [number, number, number, number] = [Infinity, 0, 0, 0];
    for (const t of [0, 0.5, 1]) {
      const x = P[3 * a] + (P[3 * b] - P[3 * a]) * t, y = P[3 * a + 1] + (P[3 * b + 1] - P[3 * a + 1]) * t, z = P[3 * a + 2] + (P[3 * b + 2] - P[3 * a + 2]) * t;
      const e = qErr(q, x, y, z);
      if (e < best[0]) best = [e, x, y, z];
    }
    return [Math.max(0, best[0]), best[1], best[2], best[3]];
  };
  const heap = new Heap();
  const pushed = new Set<string>();
  for (let f = 0; f < nf; f++) for (let k = 0; k < 3; k++) {
    const a = F[3 * f + k], b = F[3 * f + ((k + 1) % 3)];
    const e = ek(a, b);
    if (!pushed.has(e)) pushed.add(e), heap.push(place(a, b)[0], Math.min(a, b), Math.max(a, b), 0);
  }
  const neighbours = (v: number) => {
    const s = new Set<number>();
    for (const f of vf[v]) if (alive[f]) for (let k = 0; k < 3; k++) s.add(F[3 * f + k]);
    s.delete(v);
    return s;
  };
  let faces = nf;
  for (;;) {
    if (faces <= target) break;
    const top = heap.pop();
    if (!top) break;
    const [cost, a, b] = top;
    if (gone[a] || gone[b]) continue;
    // (Queued before an end moved: its cost now, queued again if that is more.)
    const [c2, x, y, z] = place(a, b);
    if (c2 > cost + 1e-12 * (1 + Math.abs(cost))) {
      heap.push(c2, a, b, 0);
      continue;
    }
    // (Each plane's squared distance is at most their sum: within the limit for all of them.)
    if (most > 0 && Math.max(qErr(Qd[a], x, y, z), qErr(Qd[b], x, y, z)) > most * most) continue;
    // Not tearing it: the two ends may share only the edge's own two neighbours (one, on an open rim).
    const na = neighbours(a), nb = neighbours(b);
    if (!na.has(b)) continue;
    let common = 0;
    for (const v of na) if (nb.has(v)) common++;
    const shared = vf[a].filter((f) => alive[f] && (F[3 * f] === b || F[3 * f + 1] === b || F[3 * f + 2] === b)).length;
    if (common !== shared) continue;
    // Not turning a triangle over, nor leaving a sliver.
    let ok = true;
    for (const v of [a, b])
      for (const f of vf[v]) {
        if (!alive[f]) continue;
        const has = [F[3 * f], F[3 * f + 1], F[3 * f + 2]];
        if (has.includes(a) && has.includes(b)) continue;
        const [n0x, n0y, n0z, l0] = normal(f);
        const [n1x, n1y, n1z, l1] = normal(f, [v, x, y, z]);
        if (!(l1 > 1e-12 * (l0 + 1e-30)) || (n0x * n1x + n0y * n1y + n0z * n1z) / (l0 * l1) < 0.3) ok = false;
        if (!ok) break;
      }
    if (!ok) continue;
    // Collapse b into a.
    P[3 * a] = x, P[3 * a + 1] = y, P[3 * a + 2] = z;
    qAdd(Qs[a], Qs[b]);
    qAdd(Qd[a], Qd[b]);
    gone[b] = 1;
    for (const f of vf[b]) {
      if (!alive[f]) continue;
      const has = [F[3 * f], F[3 * f + 1], F[3 * f + 2]];
      if (has.includes(a)) {
        alive[f] = 0;
        faces--;
        continue;
      }
      for (let k = 0; k < 3; k++) if (F[3 * f + k] === b) F[3 * f + k] = a;
      vf[a].push(f);
    }
    vf[b] = [];
    // (Its edges queued again with their new costs.)
    for (const v of neighbours(a)) {
      const [p, q] = a < v ? [a, v] : [v, a];
      heap.push(place(p, q)[0], p, q, 0);
    }
  }
  // The points still in use, numbered again.
  const map = new Int32Array(nv).fill(-1);
  const positions: number[] = [];
  const indices: number[] = [];
  for (let f = 0; f < nf; f++) {
    if (!alive[f]) continue;
    for (let k = 0; k < 3; k++) {
      const v = F[3 * f + k];
      if (map[v] < 0) (map[v] = positions.length / 3), positions.push(P[3 * v], P[3 * v + 1], P[3 * v + 2]);
      indices.push(map[v]);
    }
  }
  return { positions, indices };
}

/** Meshes as one binary STL (each triangle with its flat normal). */
export function stlOf(meshes: PlainMesh[]): Uint8Array {
  const count = meshes.reduce((n, m) => n + Math.floor(m.indices.length / 3), 0);
  const out = new Uint8Array(84 + count * 50);
  const view = new DataView(out.buffer);
  out.set(new TextEncoder().encode("binary stl"), 0);
  view.setUint32(80, count, true);
  let at = 84;
  for (const m of meshes) {
    const p = m.positions;
    for (let k = 0; k + 2 < m.indices.length; k += 3) {
      const [a, b, c] = [m.indices[k] * 3, m.indices[k + 1] * 3, m.indices[k + 2] * 3];
      const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
      const v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(n[0], n[1], n[2]);
      if (l > 0) n = n.map((x) => x / l);
      for (let x = 0; x < 3; x++) view.setFloat32(at + x * 4, n[x], true);
      for (const [j, i] of [a, b, c].entries()) for (let x = 0; x < 3; x++) view.setFloat32(at + 12 + j * 12 + x * 4, p[i + x], true);
      at += 50;
    }
  }
  return out;
}
