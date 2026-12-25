// Print Check from the layers (L106), the way a slicer sees a part: cut into layers, each layer's cross-section drawn
// on a fine grid, and in each one
//  - what is too thin: the parts of the section a line of the given width cannot go along (what is left out when a
//    disc that wide is rolled round inside the section - the section "opened" by it), and how wide they are;
//  - islands: a piece of a layer with nothing of the layer under it - it would be printed onto air.
// Each triangle of the mesh met by a thin part of a layer is marked. Our own.

export interface LayerCheckOptions {
  /** The thinnest wall the printer lays (mm): two lines of the nozzle, as a rule. */
  wall?: number;
  /** The layer height asked for (mm); more layers than `most` are spaced out evenly over the height. */
  layer?: number;
  most?: number;
  /** The most grid cells across one layer (both ways together: the cells are square). */
  cells?: number;
  /** Told how far it has got (0–1) every few layers. */
  progress?(f: number): void;
}

export interface Island {
  /** The height of the layer it starts in (mm, from the bed) and its area there (mm²). */
  z: number;
  area: number;
  /** Its middle in that layer (mm). */
  at: [number, number];
}

export interface LayerCheck {
  /** The narrowest thin part found (mm; null: none thinner than the wall) and the skin area marked thin (mm²). */
  thinnest: number | null;
  thinArea: number;
  /** Each triangle: 1 where a thin part of a layer meets it. */
  marks: Uint8Array;
  islands: Island[];
  /** How many layers were looked at, how far apart, and the grid's cell (mm) - a part too big for a grid a wall is 8
   * cells across has its thin pieces looked at again on such a grid round each, so their widths keep that eighth. */
  layers: number;
  step: number;
  cell: number;
}

type Mesh = { positions: ArrayLike<number>; indices: ArrayLike<number> };

const INF = 1e20;

/** Felzenszwalb–Huttenlocher squared distance along one line (in place, through scratch arrays). */
function edt1(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}

/** Squared distance (in cells) from every cell to the nearest cell where `seed` is set. */
export function distanceTo(seed: Uint8Array, w: number, h: number): Float64Array {
  const out = new Float64Array(w * h);
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = seed[y * w + x] ? 0 : INF;
    edt1(f, h, d, v, z);
    for (let y = 0; y < h; y++) out[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = out[y * w + x];
    edt1(f, w, d, v, z);
    for (let x = 0; x < w; x++) out[y * w + x] = d[x];
  }
  return out;
}

/** The cross-section at height z as grid cells (1 inside), by the even-odd rule along each row of cells. */
export function sectionCells(m: Mesh, tris: Int32Array, z: number, x0: number, y0: number, cell: number, w: number, h: number): Uint8Array {
  const P = m.positions;
  const F = m.indices;
  const rows: number[][] = Array.from({ length: h }, () => []);
  for (const t of tris) {
    const ia = 3 * F[3 * t];
    const ib = 3 * F[3 * t + 1];
    const ic = 3 * F[3 * t + 2];
    const pts: number[] = [];
    const edge = (i: number, j: number) => {
      const zi = P[i + 2] - z;
      const zj = P[j + 2] - z;
      // (A point exactly on the plane counts as just above it: each crossing is met once.)
      if (zi >= 0 === zj >= 0) return;
      const s = zi / (zi - zj);
      pts.push(P[i] + s * (P[j] - P[i]), P[i + 1] + s * (P[j + 1] - P[i + 1]));
    };
    edge(ia, ib);
    edge(ib, ic);
    edge(ic, ia);
    if (pts.length !== 4) continue;
    const [ax, ay, bx, by] = pts;
    if (ay === by) continue;
    const lo = Math.max(0, Math.ceil((Math.min(ay, by) - y0) / cell - 0.5));
    const hi = Math.min(h - 1, Math.floor((Math.max(ay, by) - y0) / cell - 0.5));
    for (let r = lo; r <= hi; r++) {
      const y = y0 + (r + 0.5) * cell;
      // (Half-open in y, so a row through an end of two segments meets one of them.)
      if (y < Math.min(ay, by) || y >= Math.max(ay, by)) continue;
      rows[r].push(ax + ((y - ay) / (by - ay)) * (bx - ax));
    }
  }
  const out = new Uint8Array(w * h);
  for (let r = 0; r < h; r++) {
    const xs = rows[r].sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const c0 = Math.max(0, Math.ceil((xs[i] - x0) / cell - 0.5));
      const c1 = Math.min(w - 1, Math.floor((xs[i + 1] - x0) / cell - 0.5));
      for (let c = c0; c <= c1; c++) out[r * w + c] = 1;
    }
  }
  return out;
}

/** Pieces of a grid (4-neighbours): each cell's piece number (0 outside) and how many pieces. */
function pieces(cells: Uint8Array, w: number, h: number): { label: Int32Array; count: number } {
  const label = new Int32Array(w * h);
  // (A stack of its own, grown when needed: the flood fill is run on every layer.)
  let stack = new Int32Array(1024);
  let count = 0;
  for (let i = 0; i < w * h; i++) {
    if (!cells[i] || label[i]) continue;
    count++;
    label[i] = count;
    let top = 0;
    stack[top++] = i;
    while (top) {
      const j = stack[--top];
      const x = j % w;
      if (top + 4 > stack.length) {
        const more = new Int32Array(stack.length * 2);
        more.set(stack);
        stack = more;
      }
      if (x > 0 && cells[j - 1] && !label[j - 1]) ((label[j - 1] = count), (stack[top++] = j - 1));
      if (x < w - 1 && cells[j + 1] && !label[j + 1]) ((label[j + 1] = count), (stack[top++] = j + 1));
      if (j >= w && cells[j - w] && !label[j - w]) ((label[j - w] = count), (stack[top++] = j - w));
      if (j + w < w * h && cells[j + w] && !label[j + w]) ((label[j + w] = count), (stack[top++] = j + w));
    }
  }
  return { label, count };
}

/** The part cut into layers and each looked at (Z up; the bed under its lowest point). */
export function layerCheck(m: Mesh, o: LayerCheckOptions = {}): LayerCheck {
  const wall = o.wall ?? 0.8;
  const P = m.positions;
  const F = m.indices;
  const n = F.length / 3;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) ((lo[k] = Math.min(lo[k], P[i + k])), (hi[k] = Math.max(hi[k], P[i + k])));
  const marks = new Uint8Array(n);
  const empty: LayerCheck = { thinnest: null, thinArea: 0, marks, islands: [], layers: 0, step: 0, cell: 0 };
  if (!n || !(hi[2] > lo[2])) return empty;
  const height = hi[2] - lo[2];
  const count = Math.max(1, Math.min(o.most ?? 160, Math.round(height / (o.layer ?? 0.2))));
  const step = height / count;
  // The grid: fine enough that a wall is several cells across, no more than `cells` across the part.
  const span = Math.max(hi[0] - lo[0], hi[1] - lo[1]);
  const most = o.cells ?? 600;
  const cell = Math.max(wall / 8, span / (most - 4));
  const x0 = lo[0] - 2 * cell;
  const y0 = lo[1] - 2 * cell;
  const w = Math.ceil((hi[0] - lo[0]) / cell) + 4;
  const h = Math.ceil((hi[1] - lo[1]) / cell) + 4;
  // (A cell's distance is to the middle of the nearest cell outside: half a cell past the edge.)
  const r = wall / 2 / cell;
  const r2 = (r + 0.5) ** 2;
  // Triangles by height, to find those a layer passes through.
  const zlo = new Float64Array(n);
  const zhi = new Float64Array(n);
  for (let t = 0; t < n; t++) {
    const a = P[3 * F[3 * t] + 2];
    const b = P[3 * F[3 * t + 1] + 2];
    const c = P[3 * F[3 * t + 2] + 2];
    zlo[t] = Math.min(a, b, c);
    zhi[t] = Math.max(a, b, c);
  }
  const order = Int32Array.from({ length: n }, (_, i) => i).sort((a, b) => zlo[a] - zlo[b]);
  let next = 0;
  let live: number[] = [];
  let thinnest: number | null = null;
  const islands: Island[] = [];
  let below: Uint8Array | null = null;
  /** A layer's section: its thin pieces (each cell's piece, and which pieces count) - worked out on the part of the
   * grid round the section only (most of a layer's grid is air). */
  type Thin = { label: Int32Array; keep: Uint8Array; any: boolean; bx: number; by: number; bw: number; bh: number };
  // (A part too big for a grid a wall is 8 cells across: each thin piece the coarse grid finds is looked at again on
  // such a grid round it alone - its width to an eighth of the wall, and dropped when it is not thin there after all.)
  const fcell = wall / 8;
  const coarse = cell > fcell * 1.01;
  const fine = (tris: Int32Array, z: number, xa: number, ya: number, xb: number, yb: number): { width: number | null } | undefined => {
    const fw = Math.ceil((xb - xa) / fcell) + 4;
    const fh = Math.ceil((yb - ya) / fcell) + 4;
    if (fw * fh > 4e6) return undefined;
    const sec = sectionCells(m, tris, z, xa - 2 * fcell, ya - 2 * fcell, fcell, fw, fh);
    const N = fw * fh;
    const out = new Uint8Array(N);
    for (let i = 0; i < N; i++) out[i] = sec[i] ? 0 : 1;
    const din = distanceTo(out, fw, fh);
    const fr = wall / 2 / fcell;
    const core = new Uint8Array(N);
    let cores = 0;
    for (let i = 0; i < N; i++) if (sec[i] && din[i] >= (fr + 0.5) ** 2) ((core[i] = 1), cores++);
    const dcore = cores ? distanceTo(core, fw, fh) : null;
    const thin = new Uint8Array(N);
    for (let i = 0; i < N; i++) thin[i] = sec[i] && (!dcore || dcore[i] > (fr + 1.5) ** 2) ? 1 : 0;
    const tp = pieces(thin, fw, fh);
    const area = new Float64Array(tp.count + 1);
    const deep = new Float64Array(tp.count + 1);
    for (let i = 0; i < N; i++) {
      const k = tp.label[i];
      if (k) ((area[k] += fcell * fcell), (deep[k] = Math.max(deep[k], din[i])));
    }
    let width: number | null = null;
    for (let k = 1; k <= tp.count; k++) {
      if (area[k] < 0.5 * wall * wall) continue;
      const wk = (2 * Math.sqrt(deep[k]) - 0.5) * fcell;
      width = width === null ? wk : Math.min(width, wk);
    }
    return { width };
  };
  const thinPieces = (full: Uint8Array, tris: Int32Array, z: number): Thin => {
    let x0c = w, y0c = h, x1c = -1, y1c = -1;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (full[y * w + x]) ((x0c = Math.min(x0c, x)), (x1c = Math.max(x1c, x)), (y0c = Math.min(y0c, y)), (y1c = Math.max(y1c, y)));
    if (x1c < 0) return { label: new Int32Array(0), keep: new Uint8Array(1), any: false, bx: 0, by: 0, bw: 0, bh: 0 };
    // (A margin of air round it: the distances outside it are measured from there.)
    const pad = 2;
    const bx = Math.max(0, x0c - pad);
    const by = Math.max(0, y0c - pad);
    const bw = Math.min(w, x1c + pad + 1) - bx;
    const bh = Math.min(h, y1c + pad + 1) - by;
    const N = bw * bh;
    const sec = new Uint8Array(N);
    for (let y = 0; y < bh; y++) sec.set(full.subarray((y + by) * w + bx, (y + by) * w + bx + bw), y * bw);
    // How far each cell inside is from the outside; the section rolled round by a disc as wide as the wall (cells
    // with room for the disc's middle, then all a disc there covers); what it leaves out is too thin.
    const out = new Uint8Array(N);
    for (let i = 0; i < N; i++) out[i] = sec[i] ? 0 : 1;
    const din = distanceTo(out, bw, bh);
    const core = new Uint8Array(N);
    let cores = 0;
    for (let i = 0; i < N; i++) if (sec[i] && din[i] >= r2) ((core[i] = 1), cores++);
    // (No core at all: the whole section is thin - no second distance to work out.)
    const dcore = cores ? distanceTo(core, bw, bh) : null;
    const thin = new Uint8Array(N);
    // (A cell's slack: the edge of a thick part is a disc's reach from the core give or take a cell.)
    const reach = (r + 1.5) ** 2;
    for (let i = 0; i < N; i++) thin[i] = sec[i] && (!dcore || dcore[i] > reach) ? 1 : 0;
    // Each thin piece: its width is twice the farthest any cell of it is from the outside. (A square corner is left
    // out too - a round disc does not reach into it: a corner's piece is tiny and wider at its root than it is
    // long; only pieces with the room of a wall-wide square are counted.)
    const tp = pieces(thin, bw, bh);
    const keep = new Uint8Array(tp.count + 1);
    let any = false;
    if (tp.count) {
      const area = new Float64Array(tp.count + 1);
      const deep = new Float64Array(tp.count + 1);
      for (let i = 0; i < N; i++) {
        const k = tp.label[i];
        if (!k) continue;
        area[k] += cell * cell;
        deep[k] = Math.max(deep[k], din[i]);
      }
      // (Each piece's box in cells, for the second look.)
      const box = coarse ? new Float64Array((tp.count + 1) * 4).fill(NaN) : null;
      if (box)
        for (let i = 0; i < N; i++) {
          const k = tp.label[i];
          if (!k) continue;
          const x = i % bw, y = (i - x) / bw;
          const j = 4 * k;
          if (Number.isNaN(box[j])) ((box[j] = x), (box[j + 1] = y), (box[j + 2] = x), (box[j + 3] = y));
          else ((box[j] = Math.min(box[j], x)), (box[j + 1] = Math.min(box[j + 1], y)), (box[j + 2] = Math.max(box[j + 2], x)), (box[j + 3] = Math.max(box[j + 3], y)));
        }
      for (let k = 1; k <= tp.count; k++) {
        let width = (2 * Math.sqrt(deep[k]) - 0.5) * cell;
        if (area[k] < 0.5 * wall * wall) continue;
        if (box) {
          const j = 4 * k;
          const margin = wall + 2 * cell;
          const f = fine(tris, z, x0 + (bx + box[j]) * cell - margin, y0 + (by + box[j + 1]) * cell - margin, x0 + (bx + box[j + 2] + 1) * cell + margin, y0 + (by + box[j + 3] + 1) * cell + margin);
          if (f && f.width === null) continue;
          if (f && f.width !== null) width = f.width;
        }
        keep[k] = 1;
        any = true;
        thinnest = thinnest === null ? width : Math.min(thinnest, width);
      }
    }
    return { label: tp.label, keep, any, bx, by, bw, bh };
  };
  let prev: Thin | null = null;
  for (let l = 0; l < count; l++) {
    // (The middle of each layer: the section a slicer would print it from.)
    const z = lo[2] + (l + 0.5) * step;
    if (o.progress && l % 8 === 0) o.progress(l / count);
    while (next < n && zlo[order[next]] <= z) live.push(order[next++]);
    live = live.filter((t) => zhi[t] >= z);
    const tris = Int32Array.from(live);
    const sec = sectionCells(m, tris, z, x0, y0, cell, w, h);
    // (A layer the same as the one under it - most of a part is straight up - is what that one was: its thin pieces
    // are the same, nothing new starts in the air. Only its triangles are marked again.)
    let same = !!below && !!prev;
    if (same) for (let i = 0; i < w * h; i++) if (sec[i] !== below![i]) ((same = false), (i = w * h));
    if (!same) prev = thinPieces(sec, tris, z);
    const { label, keep, any, bx, by, bw, bh } = prev!;
    if (any) {
      // The triangles this layer passes through by a kept thin piece: marked.
      for (const t of tris) {
        if (marks[t]) continue;
        const ia = 3 * F[3 * t];
        const ib = 3 * F[3 * t + 1];
        const ic = 3 * F[3 * t + 2];
        const pts: number[] = [];
        for (const [i, j] of [[ia, ib], [ib, ic], [ic, ia]]) {
          const zi = P[i + 2] - z;
          const zj = P[j + 2] - z;
          if (zi >= 0 === zj >= 0) continue;
          const s = zi / (zi - zj);
          pts.push(P[i] + s * (P[j] - P[i]), P[i + 1] + s * (P[j + 1] - P[i + 1]));
        }
        if (pts.length !== 4) continue;
        for (const s of [0, 0.25, 0.5, 0.75, 1]) {
          const cx = Math.floor((pts[0] + s * (pts[2] - pts[0]) - x0) / cell);
          const cy = Math.floor((pts[1] + s * (pts[3] - pts[1]) - y0) / cell);
          let hit = false;
          for (let dy = -1; dy <= 1 && !hit; dy++)
            for (let dx = -1; dx <= 1 && !hit; dx++) {
              const x = cx + dx;
              const y = cy + dy;
              if (x >= bx && y >= by && x < bx + bw && y < by + bh && keep[label[(y - by) * bw + (x - bx)]]) hit = true;
            }
          if (hit) {
            marks[t] = 1;
            break;
          }
        }
      }
    }
    // Islands: a piece of this layer that touches nothing of the layer under it (the first layer is on the bed).
    if (below && !same) {
      const sp = pieces(sec, w, h);
      const held = new Uint8Array(sp.count + 1);
      const area = new Float64Array(sp.count + 1);
      const sx = new Float64Array(sp.count + 1);
      const sy = new Float64Array(sp.count + 1);
      for (let i = 0; i < w * h; i++) {
        const k = sp.label[i];
        if (!k) continue;
        if (below[i]) held[k] = 1;
        area[k] += cell * cell;
        sx[k] += i % w;
        sy[k] += Math.floor(i / w);
      }
      for (let k = 1; k <= sp.count; k++) {
        if (held[k]) continue;
        const cells = area[k] / (cell * cell);
        islands.push({ z: z - lo[2], area: area[k], at: [x0 + (sx[k] / cells + 0.5) * cell, y0 + (sy[k] / cells + 0.5) * cell] });
      }
    }
    below = sec;
  }
  let thinArea = 0;
  for (let t = 0; t < n; t++) {
    if (!marks[t]) continue;
    const a = 3 * F[3 * t];
    const b = 3 * F[3 * t + 1];
    const c = 3 * F[3 * t + 2];
    const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]];
    const v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    thinArea += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
  }
  return { thinnest, thinArea, marks, islands, layers: count, step, cell };
}
