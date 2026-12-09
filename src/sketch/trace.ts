// Trace: a picture's dark shapes (a logo, a scanned drawing, a silhouette photographed against white) followed round
// their edges and made sketch curves - lines, arcs, circles and splines - at the picture's size in the model.

import type { SketchEntity, Vec2 } from "../doc/types";
import { outlineCurves } from "./silhouette";

/** Grey (0 black … 255 white) of each pixel from RGBA; see-through counts as white. */
export function greyOf(rgba: ArrayLike<number>, w: number, h: number): Uint8Array {
  const g = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const a = rgba[4 * i + 3] / 255;
    const y = 0.299 * rgba[4 * i] + 0.587 * rgba[4 * i + 1] + 0.114 * rgba[4 * i + 2];
    g[i] = Math.round(y * a + 255 * (1 - a));
  }
  return g;
}

/** The grey that best parts dark from light (Otsu: the split with the two groups most apart). */
export function otsu(grey: Uint8Array): number {
  const hist = new Array(256).fill(0);
  for (const v of grey) hist[v]++;
  const total = grey.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let at = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) [best, at] = [between, t];
  }
  return at;
}

/**
 * The edges round the dark pixels (grey <= threshold) as closed runs of points in pixel units (x right, y down,
 * a pixel's corners on whole numbers): marching squares, walked so the dark is always on the same side. Specks
 * smaller than `minArea` pixels are left out.
 */
export function traceLoops(grey: Uint8Array, w: number, h: number, threshold: number, minArea = 4): Vec2[][] {
  const dark = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && grey[y * w + x] <= threshold;
  // Edges between a dark pixel and a light one, each one pixel long, going round the dark anticlockwise (y down).
  const out = new Map<number, number[]>();
  const key = (x: number, y: number) => y * (w + 1) + x;
  const addEdge = (x0: number, y0: number, x1: number, y1: number) => {
    const k = key(x0, y0);
    const list = out.get(k);
    if (list) list.push(key(x1, y1));
    else out.set(k, [key(x1, y1)]);
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!dark(x, y)) continue;
      if (!dark(x, y - 1)) addEdge(x + 1, y, x, y);
      if (!dark(x - 1, y)) addEdge(x, y, x, y + 1);
      if (!dark(x, y + 1)) addEdge(x, y + 1, x + 1, y + 1);
      if (!dark(x + 1, y)) addEdge(x + 1, y + 1, x + 1, y);
    }
  const loops: Vec2[][] = [];
  const at = (k: number): Vec2 => [k % (w + 1), Math.floor(k / (w + 1))];
  for (const [start, list] of out) {
    while (list.length) {
      const run: number[] = [start];
      let cur = start;
      let prevDir: Vec2 | null = null;
      for (let guard = 0; guard < 4 * w * h + 8; guard++) {
        const nexts = out.get(cur);
        if (!nexts?.length) break;
        // Where two shapes touch at a corner: turn the same way each time (keeps the two apart).
        let pick = 0;
        if (nexts.length > 1 && prevDir) {
          const p = at(cur);
          const score = (k: number) => {
            const q = at(k);
            const d: Vec2 = [q[0] - p[0], q[1] - p[1]];
            return prevDir![0] * d[1] - prevDir![1] * d[0];
          };
          pick = nexts.indexOf(nexts.reduce((m, k) => (score(k) > score(m) ? k : m)));
        }
        const nx = nexts.splice(pick, 1)[0];
        const [p, q] = [at(cur), at(nx)];
        prevDir = [q[0] - p[0], q[1] - p[1]];
        cur = nx;
        if (cur === start) break;
        run.push(cur);
      }
      const pts = run.map(at);
      // Area (pixels): specks and the outlines of tiny holes go.
      let a = 0;
      for (let i = 0; i < pts.length; i++) {
        const [p, q] = [pts[i], pts[(i + 1) % pts.length]];
        a += p[0] * q[1] - q[0] * p[1];
      }
      if (Math.abs(a) / 2 >= minArea && pts.length >= 4) loops.push(pts);
    }
  }
  return loops;
}

/** The staircase of pixel corners smoothed: each corner replaced by the middle of its two edges, then thinned. */
function smoothLoop(pts: Vec2[]): Vec2[] {
  const n = pts.length;
  const mids: Vec2[] = pts.map((p, i) => {
    const q = pts[(i + 1) % n];
    return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  });
  // Straight runs: only their ends kept.
  const keep = mids.filter((p, i) => {
    const [a, b] = [mids[(i - 1 + n) % n], mids[(i + 1) % n]];
    return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 1e-9;
  });
  return keep.length >= 3 ? keep : mids;
}

/**
 * A picture traced to sketch curves: its dark shapes' outlines, the picture `width` by `height` (model units) with its
 * middle at the origin and up the sketch's y. `detail` (0 coarse … 1 fine) sets how closely the curves follow.
 */
export function traceToCurves(grey: Uint8Array, w: number, h: number, width: number, height: number, opts: { threshold?: number; detail?: number; id: () => string }): SketchEntity[] {
  const th = opts.threshold ?? otsu(grey);
  const loops = traceLoops(grey, w, h, th, Math.max(4, (w * h) / 20000));
  const sx = width / w;
  const sy = height / h;
  const toModel = ([x, y]: Vec2): Vec2 => [(x - w / 2) * sx, (h / 2 - y) * sy];
  const px = Math.max(sx, sy);
  // Strays up to a pixel or two (fine) … four (coarse): the staircase of the pixels isn't the shape.
  const tol = px * (4 - 3 * Math.max(0, Math.min(1, opts.detail ?? 0.5)));
  return loops.flatMap((l) => {
    const sm = smoothLoop(l).map(toModel);
    return outlineCurves([...sm, sm[0]], tol, opts.id, px * 3);
  });
}
