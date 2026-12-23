// Point clouds (a scan's points): read from .xyz / .txt / .csv / .pts (x y z on each line, more numbers after them
// left out), .ply (text or binary) and .e57 (laser scans, io/e57.ts: every scan in the file, in millimetres), then how far each point is from the bodies' surfaces, and the scan turned
// and moved to lie best on them (nearest points, again and again: the best turn and shift each round).
// Plain functions, nothing of the page: tests/pointcloud.test.ts runs them.

import { readE57 } from "./e57";

export type P3 = [number, number, number];

/** Up to `most` points (evenly thinned out past that), flat x, y, z. */
export function parsePointCloud(name: string, bytes: Uint8Array, most = 200000): Float64Array {
  const lower = name.toLowerCase();
  const all = lower.endsWith(".ply") ? readPly(bytes) : lower.endsWith(".e57") ? joinScans(bytes) : readXyz(new TextDecoder().decode(bytes));
  if (!all.length) throw new Error("no points in it");
  return thinPoints(all, most);
}

/** Up to `most` of these points (flat x, y, z), evenly spread through them; all of them when there are no more. */
export function thinPoints(all: Float64Array, most: number): Float64Array {
  const n = all.length / 3;
  if (n <= most) return all;
  const out = new Float64Array(most * 3);
  for (let i = 0; i < most; i++) {
    const k = Math.floor((i * n) / most) * 3;
    out[i * 3] = all[k];
    out[i * 3 + 1] = all[k + 1];
    out[i * 3 + 2] = all[k + 2];
  }
  return out;
}

function joinScans(bytes: Uint8Array): Float64Array {
  const scans = readE57(bytes);
  const out = new Float64Array(scans.reduce((n, s) => n + s.points.length, 0));
  let o = 0;
  for (const s of scans) (out.set(s.points, o), (o += s.points.length));
  return out;
}

function readXyz(text: string): Float64Array {
  const out: number[] = [];
  for (const line of text.split(/\r?\n/)) {
    const parts = line.trim().split(/[\s,;]+/);
    if (parts.length < 3) continue;
    const x = Number(parts[0]), y = Number(parts[1]), z = Number(parts[2]);
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) out.push(x, y, z);
  }
  return Float64Array.from(out);
}

const PLY_SIZE: Record<string, number> = { char: 1, uchar: 1, int8: 1, uint8: 1, short: 2, ushort: 2, int16: 2, uint16: 2, int: 4, uint: 4, int32: 4, uint32: 4, float: 4, float32: 4, double: 8, float64: 8 };

function readPly(bytes: Uint8Array): Float64Array {
  // The header is text up to "end_header".
  const head = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 65536)));
  const end = head.indexOf("end_header");
  if (!head.startsWith("ply") || end < 0) throw new Error("it isn't a PLY file");
  const lines = head.slice(0, end).split(/\r?\n/);
  const format = lines.find((l) => l.startsWith("format"))?.split(/\s+/)[1] ?? "ascii";
  type Prop = { name: string; type: string; list?: [string, string] };
  const elements: { name: string; count: number; props: Prop[] }[] = [];
  for (const l of lines) {
    const w = l.trim().split(/\s+/);
    if (w[0] === "element") elements.push({ name: w[1], count: Number(w[2]), props: [] });
    else if (w[0] === "property" && elements.length) {
      if (w[1] === "list") elements[elements.length - 1].props.push({ name: w[4], type: w[3], list: [w[2], w[3]] });
      else elements[elements.length - 1].props.push({ name: w[2], type: w[1] });
    }
  }
  const vert = elements.find((e) => e.name === "vertex");
  if (!vert) throw new Error("no vertices in it");
  const ix = ["x", "y", "z"].map((a) => vert.props.findIndex((p) => p.name === a));
  if (ix.some((i) => i < 0)) throw new Error("its points have no x, y, z");
  const out = new Float64Array(vert.count * 3);
  let body = new TextEncoder().encode(head.slice(0, end + "end_header".length)).length;
  while (body < bytes.length && (bytes[body] === 0x0d || bytes[body] === 0x0a)) {
    body++;
    if (bytes[body - 1] === 0x0a) break;
  }
  if (format === "ascii") {
    const rows = new TextDecoder().decode(bytes.subarray(body)).split(/\r?\n/);
    let r = 0;
    for (const e of elements) {
      for (let i = 0; i < e.count; i++, r++) {
        if (e !== vert) continue;
        const w = (rows[r] ?? "").trim().split(/\s+/).map(Number);
        for (let k = 0; k < 3; k++) out[i * 3 + k] = w[ix[k]];
      }
      if (e === vert) break;
    }
    return out;
  }
  const little = format === "binary_little_endian";
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const read = (t: string, o: number): number => {
    switch (t) {
      case "char": case "int8": return dv.getInt8(o);
      case "uchar": case "uint8": return dv.getUint8(o);
      case "short": case "int16": return dv.getInt16(o, little);
      case "ushort": case "uint16": return dv.getUint16(o, little);
      case "int": case "int32": return dv.getInt32(o, little);
      case "uint": case "uint32": return dv.getUint32(o, little);
      case "float": case "float32": return dv.getFloat32(o, little);
      default: return dv.getFloat64(o, little);
    }
  };
  let o = body;
  for (const e of elements) {
    for (let i = 0; i < e.count; i++) {
      e.props.forEach((p, k) => {
        if (p.list) {
          const n = read(p.list[0], o);
          o += PLY_SIZE[p.list[0]] + n * PLY_SIZE[p.list[1]];
          return;
        }
        if (e === vert) {
          const a = ix.indexOf(k);
          if (a >= 0) out[i * 3 + a] = read(p.type, o);
        }
        o += PLY_SIZE[p.type] ?? 4;
      });
    }
    if (e === vert) break;
  }
  return out;
}

// ------------------------------------------------------------- nearest point on the surfaces

/** The bodies' triangles in a grid of cells, for the nearest point on them. */
export class TriangleGrid {
  private readonly tris: Float64Array;
  private readonly lo: P3;
  private readonly size: number;
  private readonly dims: P3;
  private readonly cells = new Map<number, number[]>();

  constructor(meshes: { positions: ArrayLike<number>; indices: ArrayLike<number> }[]) {
    const flat: number[] = [];
    for (const m of meshes)
      for (let t = 0; t + 2 < m.indices.length; t += 3)
        for (let k = 0; k < 3; k++) {
          const i = m.indices[t + k] * 3;
          flat.push(m.positions[i], m.positions[i + 1], m.positions[i + 2]);
        }
    this.tris = Float64Array.from(flat);
    const n = this.tris.length / 9;
    if (!n) throw new Error("no surfaces to measure against");
    const lo: P3 = [Infinity, Infinity, Infinity];
    const hi: P3 = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < this.tris.length; i += 3)
      for (let k = 0; k < 3; k++) ((lo[k] = Math.min(lo[k], this.tris[i + k])), (hi[k] = Math.max(hi[k], this.tris[i + k])));
    const span = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-6);
    // About a few triangles a cell.
    this.size = Math.max(span / Math.max(4, Math.cbrt(n) * 2), 1e-6);
    this.lo = lo;
    this.dims = [0, 1, 2].map((k) => Math.max(1, Math.ceil((hi[k] - lo[k]) / this.size) + 1)) as P3;
    for (let t = 0; t < n; t++) {
      const a = t * 9;
      const c0 = [0, 1, 2].map((k) => this.cell(Math.min(this.tris[a + k], this.tris[a + 3 + k], this.tris[a + 6 + k]), k));
      const c1 = [0, 1, 2].map((k) => this.cell(Math.max(this.tris[a + k], this.tris[a + 3 + k], this.tris[a + 6 + k]), k));
      for (let x = c0[0]; x <= c1[0]; x++)
        for (let y = c0[1]; y <= c1[1]; y++)
          for (let z = c0[2]; z <= c1[2]; z++) {
            const key = this.key(x, y, z);
            const list = this.cells.get(key);
            if (list) list.push(t);
            else this.cells.set(key, [t]);
          }
    }
  }

  private cell(v: number, k: number): number {
    return Math.min(this.dims[k] - 1, Math.max(0, Math.floor((v - this.lo[k]) / this.size)));
  }
  private key(x: number, y: number, z: number): number {
    return (x * this.dims[1] + y) * this.dims[2] + z;
  }

  /** The nearest point on the surfaces to `p`, and how far it is. */
  nearest(p: P3): { at: P3; d: number } {
    const c = [0, 1, 2].map((k) => Math.floor((p[k] - this.lo[k]) / this.size));
    let best = Infinity;
    let at: P3 = [0, 0, 0];
    const seen = new Set<number>();
    const most = Math.max(...this.dims) + Math.max(0, ...c.map((v, k) => Math.max(-v, v - this.dims[k] + 1)));
    for (let r = 0; r <= most; r++) {
      // Every cell of the shell r away.
      for (let x = c[0] - r; x <= c[0] + r; x++)
        for (let y = c[1] - r; y <= c[1] + r; y++)
          for (let z = c[2] - r; z <= c[2] + r; z++) {
            if (Math.max(Math.abs(x - c[0]), Math.abs(y - c[1]), Math.abs(z - c[2])) !== r) continue;
            if (x < 0 || y < 0 || z < 0 || x >= this.dims[0] || y >= this.dims[1] || z >= this.dims[2]) continue;
            for (const t of this.cells.get(this.key(x, y, z)) ?? []) {
              if (seen.has(t)) continue;
              seen.add(t);
              const q = closestOnTriangle(p, this.tris, t * 9);
              const d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
              if (d < best) ((best = d), (at = q));
            }
          }
      // Nothing nearer can be further out than this shell's inner edge.
      if (best <= r * this.size) break;
    }
    return { at, d: best };
  }
}

/** The point of triangle (t[o..o+8]) nearest to p (the regions of the triangle, as in Ericson's book). */
export function closestOnTriangle(p: P3, t: ArrayLike<number>, o = 0): P3 {
  const a: P3 = [t[o], t[o + 1], t[o + 2]], b: P3 = [t[o + 3], t[o + 4], t[o + 5]], c: P3 = [t[o + 6], t[o + 7], t[o + 8]];
  const sub = (u: P3, v: P3): P3 => [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
  const dot = (u: P3, v: P3) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const along = (u: P3, v: P3, s: number): P3 => [u[0] + v[0] * s, u[1] + v[1] * s, u[2] + v[2] * s];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b);
  const d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return along(a, ab, d1 / (d1 - d3));
  const cp = sub(p, c);
  const d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return along(a, ac, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return along(b, sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6)));
  const den = 1 / (va + vb + vc);
  const v = vb * den, w = vc * den;
  return [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w];
}

export interface Deviation {
  /** Each point's distance from the surfaces (mm). */
  d: Float64Array;
  mean: number;
  rms: number;
  max: number;
  /** Share of the points within `tol` (0..1). */
  within: number;
}

export function deviations(points: ArrayLike<number>, grid: TriangleGrid, tol: number): Deviation {
  const n = points.length / 3;
  const d = new Float64Array(n);
  let sum = 0, sq = 0, max = 0, ok = 0;
  for (let i = 0; i < n; i++) {
    const v = grid.nearest([points[i * 3], points[i * 3 + 1], points[i * 3 + 2]]).d;
    d[i] = v;
    sum += v;
    sq += v * v;
    max = Math.max(max, v);
    if (v <= tol) ok++;
  }
  return { d, mean: n ? sum / n : 0, rms: n ? Math.sqrt(sq / n) : 0, max, within: n ? ok / n : 0 };
}

// ------------------------------------------------------------- lying the scan on the bodies

/** A turn (row by row, 3 x 3) and a shift: p' = R p + t. */
export interface Rigid {
  r: number[];
  t: P3;
}

export const applyRigid = (m: Rigid, p: ArrayLike<number>, i = 0): P3 => [
  m.r[0] * p[i] + m.r[1] * p[i + 1] + m.r[2] * p[i + 2] + m.t[0],
  m.r[3] * p[i] + m.r[4] * p[i + 1] + m.r[5] * p[i + 2] + m.t[1],
  m.r[6] * p[i] + m.r[7] * p[i + 1] + m.r[8] * p[i + 2] + m.t[2],
];

/** The turn and shift taking points `a` best onto their partners `b` (least squares: Horn's quaternion way). */
export function bestFit(a: P3[], b: P3[]): Rigid {
  const n = a.length;
  const ca: P3 = [0, 0, 0], cb: P3 = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) ((ca[k] += a[i][k] / n), (cb[k] += b[i][k] / n));
  const S = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) S[r * 3 + c] += (a[i][r] - ca[r]) * (b[i][c] - cb[c]);
  const [xx, xy, xz, yx, yy, yz, zx, zy, zz] = S;
  const N = [
    [xx + yy + zz, yz - zy, zx - xz, xy - yx],
    [yz - zy, xx - yy - zz, xy + yx, zx + xz],
    [zx - xz, xy + yx, -xx + yy - zz, yz + zy],
    [xy - yx, zx + xz, yz + zy, -xx - yy + zz],
  ];
  const [w, x, y, z] = topEigenvector(N);
  const r = [
    w * w + x * x - y * y - z * z, 2 * (x * y - w * z), 2 * (x * z + w * y),
    2 * (x * y + w * z), w * w - x * x + y * y - z * z, 2 * (y * z - w * x),
    2 * (x * z - w * y), 2 * (y * z + w * x), w * w - x * x - y * y + z * z,
  ];
  const rc = applyRigid({ r, t: [0, 0, 0] }, ca);
  return { r, t: [cb[0] - rc[0], cb[1] - rc[1], cb[2] - rc[2]] };
}

/** The eigenvector of the largest eigenvalue of a symmetric 4 x 4 (Jacobi turns). */
function topEigenvector(m: number[][]): number[] {
  const a = m.map((r) => [...r]);
  const v: number[][] = [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 50; sweep++) {
    let off = 0;
    for (let p = 0; p < 4; p++) for (let q = p + 1; q < 4; q++) off += a[p][q] ** 2;
    if (off < 1e-22) break;
    for (let p = 0; p < 4; p++)
      for (let q = p + 1; q < 4; q++) {
        if (Math.abs(a[p][q]) < 1e-30) continue;
        const th = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        const c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < 4; k++) {
          const akp = a[k][p], akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < 4; k++) {
          const apk = a[p][k], aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < 4; k++) {
          const vkp = v[k][p], vkq = v[k][q];
          v[k][p] = c * vkp - s * vkq;
          v[k][q] = s * vkp + c * vkq;
        }
      }
  }
  let best = 0;
  for (let i = 1; i < 4; i++) if (a[i][i] > a[best][best]) best = i;
  return [0, 1, 2, 3].map((k) => v[k][best]);
}

const compose = (m2: Rigid, m1: Rigid): Rigid => {
  const r = new Array<number>(9).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) r[i * 3 + j] += m2.r[i * 3 + k] * m1.r[k * 3 + j];
  return { r, t: applyRigid(m2, m1.t) };
};

/**
 * The scan laid on the surfaces: first its middle on theirs, then rounds of nearest points and the best turn and
 * shift for them, until it stops moving (or `rounds` are done). Up to `sample` points are used each round.
 */
export function alignToSurfaces(points: ArrayLike<number>, grid: TriangleGrid, surfaceMiddle: P3, rounds = 40, sample = 3000): Rigid {
  const n = points.length / 3;
  const step = Math.max(1, Math.floor(n / sample));
  const mid: P3 = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) mid[k] += points[i * 3 + k] / n;
  let m: Rigid = { r: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [surfaceMiddle[0] - mid[0], surfaceMiddle[1] - mid[1], surfaceMiddle[2] - mid[2]] };
  for (let round = 0; round < rounds; round++) {
    const a: P3[] = [], b: P3[] = [];
    for (let i = 0; i < n; i += step) {
      const p = applyRigid(m, points, i * 3);
      a.push(p);
      b.push(grid.nearest(p).at);
    }
    const fit = bestFit(a, b);
    m = compose(fit, m);
    const moved = Math.hypot(...fit.t) + Math.abs(3 - (fit.r[0] + fit.r[4] + fit.r[8])) * 100;
    if (moved < 1e-6) break;
  }
  return m;
}

/** The scan's points with their distances, as CSV. */
export function deviationCsv(points: ArrayLike<number>, d: ArrayLike<number>): string {
  const rows = ["x (mm),y (mm),z (mm),distance (mm)"];
  for (let i = 0; i < d.length; i++) rows.push([points[i * 3], points[i * 3 + 1], points[i * 3 + 2], d[i]].map((v) => +v.toFixed(4)).join(","));
  return rows.join("\n") + "\n";
}
