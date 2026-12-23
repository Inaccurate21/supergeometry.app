// Cutting and printing helpers, all plain geometry (no kernel): outlines chained into loops, laser / plotter paths
// (kerf allowed for, holes before the outline they are in, short moves between), parts nested on sheets, and the
// places for alignment pins on a cut face.

export type V2 = [number, number];

const d2 = (a: V2, b: V2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Runs of points (edges, in any order and direction) joined end to end into closed loops. */
export function chainLoops(runs: V2[][], tol = 1e-3): V2[][] {
  const left = runs.filter((r) => r.length > 1).map((r) => [...r]);
  const out: V2[][] = [];
  while (left.length) {
    const loop = left.shift()!;
    for (let grew = true; grew && d2(loop[0], loop[loop.length - 1]) > tol; ) {
      grew = false;
      const end = loop[loop.length - 1];
      const i = left.findIndex((r) => d2(r[0], end) <= tol || d2(r[r.length - 1], end) <= tol);
      if (i < 0) break;
      const r = left.splice(i, 1)[0];
      loop.push(...(d2(r[0], end) <= tol ? r : [...r].reverse()).slice(1));
      grew = true;
    }
    if (d2(loop[0], loop[loop.length - 1]) <= tol) loop.pop();
    if (loop.length >= 3) out.push(loop);
  }
  return out;
}

export function signedArea(pts: V2[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function inside(p: V2, poly: V2[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

function segDist(p: V2, a: V2, b: V2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L = dx * dx + dy * dy;
  const t = L > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]);
}

/** How far a point is from the nearest side of any loop. */
export function edgeDistance(p: V2, loops: V2[][]): number {
  let best = Infinity;
  for (const l of loops) for (let i = 0; i < l.length; i++) best = Math.min(best, segDist(p, l[i], l[(i + 1) % l.length]));
  return best;
}

/** How deep each loop sits (0: outside all others, 1: a hole in one, 2: an island in a hole…). */
export function depths(loops: V2[][]): number[] {
  return loops.map((l, i) => loops.reduce((n, o, j) => (j !== i && inside(l[0], o) ? n + 1 : n), 0));
}

/** A loop moved out (d > 0) or in, each side by d, corners mitred (capped at 4×). */
export function offsetLoop(pts: V2[], d: number): V2[] {
  if (!d) return pts.map((p) => [...p] as V2);
  const ccw = signedArea(pts) > 0;
  const n = pts.length;
  const out: V2[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 1) % n];
    const p = pts[i];
    const b = pts[(i + 1) % n];
    const nrm = (u: V2, v: V2): V2 => {
      const L = d2(u, v) || 1;
      const t: V2 = [(v[0] - u[0]) / L, (v[1] - u[1]) / L];
      return ccw ? [t[1], -t[0]] : [-t[1], t[0]];
    };
    const n1 = nrm(a, p);
    const n2 = nrm(p, b);
    const m: V2 = [n1[0] + n2[0], n1[1] + n2[1]];
    const ml = Math.hypot(m[0], m[1]);
    if (ml < 1e-9) {
      out.push([p[0] + n1[0] * d, p[1] + n1[1] * d]);
      continue;
    }
    const k = Math.min(4, 1 / Math.max(0.25, (m[0] * n1[0] + m[1] * n1[1]) / ml));
    out.push([p[0] + (m[0] / ml) * d * k, p[1] + (m[1] / ml) * d * k]);
  }
  return out;
}

export interface CutPart {
  id: string;
  name: string;
  loops: V2[][];
}

export interface Placed {
  part: string;
  sheet: number;
  /** Turned a quarter (before moving). */
  turned: boolean;
  /** Where its box's low corner goes. */
  x: number;
  y: number;
  loops: V2[][];
}

function boxOf(loops: V2[][]): [V2, V2] {
  const lo: V2 = [Infinity, Infinity];
  const hi: V2 = [-Infinity, -Infinity];
  for (const l of loops)
    for (const p of l) {
      lo[0] = Math.min(lo[0], p[0]);
      lo[1] = Math.min(lo[1], p[1]);
      hi[0] = Math.max(hi[0], p[0]);
      hi[1] = Math.max(hi[1], p[1]);
    }
  return [lo, hi];
}

/**
 * Parts laid out on sheets (w × h), `gap` between them and from the edges: tallest first, along rows (shelves), each
 * turned a quarter where it fits better; a new sheet when one is full. Copies: `count` of each.
 */
export function nest(parts: CutPart[], sheet: { w: number; h: number }, gap: number, count: Record<string, number> = {}): { placed: Placed[]; sheets: number; used: number; tooBig: string[] } {
  type Item = { part: CutPart; w: number; h: number; lo: V2 };
  const items: Item[] = [];
  const tooBig: string[] = [];
  for (const p of parts) {
    const [lo, hi] = boxOf(p.loops);
    const w = hi[0] - lo[0];
    const h = hi[1] - lo[1];
    const fits = (w + 2 * gap <= sheet.w && h + 2 * gap <= sheet.h) || (h + 2 * gap <= sheet.w && w + 2 * gap <= sheet.h);
    if (!fits) {
      tooBig.push(p.name);
      continue;
    }
    for (let k = 0; k < Math.max(1, count[p.id] ?? 1); k++) items.push({ part: p, w, h, lo });
  }
  // (Lying flat first: the longer side across, so rows are low.)
  items.sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h);
  const placed: Placed[] = [];
  let sheetNo = 0;
  let x = gap;
  let y = gap;
  let row = 0;
  let area = 0;
  for (const it of items) {
    // Lower (turned if that is lower) - unless only the other way fits across.
    const ways = [
      { turned: false, w: it.w, h: it.h },
      { turned: true, w: it.h, h: it.w },
    ].filter((o) => o.w + 2 * gap <= sheet.w && o.h + 2 * gap <= sheet.h);
    ways.sort((a, b) => a.h - b.h);
    let pick = ways.find((o) => x + o.w + gap <= sheet.w && y + o.h + gap <= sheet.h);
    if (!pick) {
      // Next row; then a new sheet.
      x = gap;
      y += row + gap;
      row = 0;
      pick = ways.find((o) => x + o.w + gap <= sheet.w && y + o.h + gap <= sheet.h);
      if (!pick) {
        sheetNo++;
        x = gap;
        y = gap;
        pick = ways[0];
      }
    }
    const loops = it.part.loops.map((l) =>
      l.map((p): V2 => {
        const u = p[0] - it.lo[0];
        const v = p[1] - it.lo[1];
        return pick!.turned ? [x + (it.h - v), y + u] : [x + u, y + v];
      }),
    );
    placed.push({ part: it.part.id, sheet: sheetNo, turned: pick.turned, x, y, loops });
    area += it.part.loops.reduce((s, l, i, all) => s + (depths(all)[i] % 2 ? -1 : 1) * Math.abs(signedArea(l)), 0);
    x += pick.w + gap;
    row = Math.max(row, pick.h);
  }
  const sheets = items.length ? sheetNo + 1 : 0;
  return { placed, sheets, used: sheets ? area / (sheets * sheet.w * sheet.h) : 0, tooBig };
}

export interface CutPath {
  pts: V2[];
  /** A hole (cut before the outline round it). */
  hole: boolean;
}

/**
 * The order to cut loops in: holes before what they are in (deepest first, so a part never falls out before its
 * holes are cut), then the nearest next; each moved out by half the kerf (an outline) or in (a hole), so the parts
 * come out to size. Each loop starts at its point nearest where the head is.
 */
export function cutOrder(loops: V2[][], kerf = 0, from: V2 = [0, 0]): CutPath[] {
  const dep = depths(loops);
  const left = loops.map((l, i) => ({ pts: offsetLoop(l, (dep[i] % 2 ? -1 : 1) * (kerf / 2)), hole: dep[i] % 2 === 1, dep: dep[i], outer: dep[i] % 2 === 0 ? i : -1 }));
  const out: CutPath[] = [];
  let at = from;
  while (left.length) {
    const deepest = Math.max(...left.map((l) => l.dep));
    let bi = -1;
    let bd = Infinity;
    let bs = 0;
    left.forEach((l, i) => {
      if (l.dep !== deepest) return;
      l.pts.forEach((p, k) => {
        const d = d2(p, at);
        if (d < bd) {
          bd = d;
          bi = i;
          bs = k;
        }
      });
    });
    const l = left.splice(bi, 1)[0];
    const pts = [...l.pts.slice(bs), ...l.pts.slice(0, bs)];
    out.push({ pts, hole: l.hole });
    at = pts[0];
  }
  return out;
}

export interface LaserSettings {
  /** Spindle / laser power (S word, 0…1000 or as the machine takes it). */
  power: number;
  /** Cutting feed, mm/min. */
  feed: number;
  passes: number;
  /** Z down for a plotter or drag knife (0: none, a laser). */
  z?: number;
}

/** The paths as G-code for a laser (M4 dynamic power) or a plotter / knife (Z down and up). */
export function gcode(paths: CutPath[], s: LaserSettings, title = "cut"): string {
  const f = (v: number) => (Math.round(v * 1000) / 1000).toString();
  const out = [`; ${title}`, "; made by superGeometry", "G21 ; mm", "G90 ; absolute", s.z ? "G0 Z5" : "M5"];
  for (const p of paths) {
    if (p.pts.length < 2) continue;
    out.push(`G0 X${f(p.pts[0][0])} Y${f(p.pts[0][1])}`);
    for (let pass = 0; pass < Math.max(1, s.passes); pass++) {
      out.push(s.z ? `G1 Z${f(-Math.abs(s.z))} F${f(s.feed / 2)}` : `M4 S${f(s.power)}`);
      for (const q of [...p.pts.slice(1), p.pts[0]]) out.push(`G1 X${f(q[0])} Y${f(q[1])} F${f(s.feed)}`);
      out.push(s.z ? "G0 Z5" : "M5");
    }
  }
  out.push(s.z ? "G0 Z5" : "M5", "G0 X0 Y0", "M2");
  return out.join("\n") + "\n";
}

/** The paths as an SVG (mm): hairlines, holes blue, outlines red, the sheet's edge grey. */
export function cutSVG(paths: CutPath[], sheet?: { w: number; h: number }): string {
  const f = (v: number) => (Math.round(v * 1000) / 1000).toString();
  const lo: V2 = [0, 0];
  let hi: V2 = sheet ? [sheet.w, sheet.h] : [0, 0];
  if (!sheet) for (const p of paths) for (const q of p.pts) hi = [Math.max(hi[0], q[0]), Math.max(hi[1], q[1])];
  const W = hi[0] - lo[0] || 1;
  const H = hi[1] - lo[1] || 1;
  // (y up on the sheet, y down in SVG.)
  const path = (p: CutPath) => `<path d="${p.pts.map((q, i) => `${i ? "L" : "M"}${f(q[0])} ${f(H - q[1])}`).join("")}Z" fill="none" stroke="${p.hole ? "#0000ff" : "#ff0000"}" stroke-width="0.1"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${f(W)}mm" height="${f(H)}mm" viewBox="0 0 ${f(W)} ${f(H)}">${sheet ? `<rect x="0" y="0" width="${f(W)}" height="${f(H)}" fill="none" stroke="#999" stroke-width="0.2"/>` : ""}${paths.map(path).join("")}</svg>`;
}

/**
 * Where alignment pins go on a cut face (its loops): `count` spots at least `clear` from every edge, as far apart as
 * they can be (the first nearest the middle of the room there is).
 */
export function pinSpots(loops: V2[][], count: number, clear: number): V2[] {
  return commonPinSpots([loops], count, clear);
}

/**
 * The same for a stack of outlines (each its loops): spots inside every one of them, at least `clear` from every
 * edge of each - holes for dowels through a stack of layers, each where all the layers are.
 */
export function commonPinSpots(sets: V2[][][], count: number, clear: number): V2[] {
  const all = sets.filter((l) => l.length);
  if (count <= 0 || !all.length || all.length < sets.length) return [];
  const boxes = all.map(boxOf);
  // (Only where every outline is: the boxes' overlap.)
  const lo: V2 = [Math.max(...boxes.map((b) => b[0][0])), Math.max(...boxes.map((b) => b[0][1]))];
  const hi: V2 = [Math.min(...boxes.map((b) => b[1][0])), Math.min(...boxes.map((b) => b[1][1]))];
  if (!(hi[0] > lo[0] && hi[1] > lo[1])) return [];
  const deps = all.map(depths);
  const solid = (p: V2) => all.every((loops, k) => loops.reduce((n, l, i) => (inside(p, l) ? n + (deps[k][i] % 2 ? -1 : 1) : n), 0) > 0);
  const cand: { p: V2; room: number }[] = [];
  const step = Math.max((hi[0] - lo[0]) / 60, (hi[1] - lo[1]) / 60, 1e-3);
  for (let x = lo[0] + step / 2; x < hi[0]; x += step)
    for (let y = lo[1] + step / 2; y < hi[1]; y += step) {
      const p: V2 = [x, y];
      if (!solid(p)) continue;
      const room = Math.min(...all.map((loops) => edgeDistance(p, loops)));
      if (room >= clear) cand.push({ p, room });
    }
  if (!cand.length) return [];
  const out: V2[] = [];
  // The first: the one with the most room; then each the farthest from those taken.
  out.push(cand.reduce((a, b) => (b.room > a.room ? b : a)).p);
  while (out.length < count) {
    let best: V2 | null = null;
    let bd = -1;
    for (const c of cand) {
      const d = Math.min(...out.map((o) => d2(o, c.p)));
      if (d > bd) {
        bd = d;
        best = c.p;
      }
    }
    if (!best || bd < clear * 2) break;
    out.push(best);
  }
  return out;
}

/** The paths as a DXF (R12, mm): each a closed polyline, holes on layer HOLES, outlines on CUT, the sheet on SHEET. */
export function cutDXF(paths: CutPath[], sheet?: { w: number; h: number }): string {
  const f = (v: number) => (Math.abs(v) < 1e-12 ? "0" : String(Math.round(v * 1e6) / 1e6));
  const out = ["0", "SECTION", "2", "ENTITIES"];
  const poly = (pts: V2[], layer: string) => {
    out.push("0", "POLYLINE", "8", layer, "66", "1", "10", "0", "20", "0", "30", "0", "70", "1");
    for (const q of pts) out.push("0", "VERTEX", "8", layer, "10", f(q[0]), "20", f(q[1]), "30", "0");
    out.push("0", "SEQEND", "8", layer);
  };
  if (sheet) poly([[0, 0], [sheet.w, 0], [sheet.w, sheet.h], [0, sheet.h]], "SHEET");
  for (const p of paths) if (p.pts.length > 1) poly(p.pts, p.hole ? "HOLES" : "CUT");
  out.push("0", "ENDSEC", "0", "EOF");
  return out.join("\n") + "\n";
}

/** How long the head travels cutting (each loop once) and moving between loops. */
export function pathLength(paths: CutPath[], from: V2 = [0, 0]): { cut: number; travel: number } {
  let cut = 0;
  let travel = 0;
  let at = from;
  for (const p of paths) {
    if (!p.pts.length) continue;
    travel += Math.hypot(p.pts[0][0] - at[0], p.pts[0][1] - at[1]);
    for (let i = 0; i < p.pts.length; i++) {
      const a = p.pts[i];
      const b = p.pts[(i + 1) % p.pts.length];
      cut += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    at = p.pts[0];
  }
  return { cut, travel };
}

/** The parts laid out on sheets and the paths to cut, sheet by sheet. */
export function layout(parts: CutPart[], s: { w: number; h: number; gap: number; kerf: number }, copies: number): { sheets: CutPath[][]; count: number; used: number; tooBig: string[] } {
  const count: Record<string, number> = {};
  for (const p of parts) count[p.id] = Math.max(1, Math.round(copies));
  const n = nest(parts, { w: s.w, h: s.h }, s.gap, count);
  const sheets: CutPath[][] = [];
  for (let i = 0; i < n.sheets; i++) sheets.push(cutOrder(n.placed.filter((p) => p.sheet === i).flatMap((p) => p.loops), s.kerf));
  return { sheets, count: n.placed.length, used: n.used, tooBig: n.tooBig };
}

/**
 * A number drawn as seven-segment digits (our own shapes, no font): each segment a rectangle, `h` tall, its middle
 * at `at`, read along +X with +Y up. For engraving a layer's number.
 */
export function segmentDigits(text: string, at: V2, h: number): V2[][] {
  const SEG: Record<string, string> = { "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd", "6": "afgedc", "7": "abc", "8": "abcdefg", "9": "abcdfg" };
  const w = 0.55 * h;
  const s = 0.13 * h;
  const gap = 0.3 * h;
  const digits = [...text].filter((c) => SEG[c]);
  const total = digits.length * w + Math.max(0, digits.length - 1) * gap;
  const out: V2[][] = [];
  const rect = (x0: number, y0: number, x1: number, y1: number): V2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  digits.forEach((c, i) => {
    const x = at[0] - total / 2 + i * (w + gap);
    const y = at[1] - h / 2;
    const seg: Record<string, V2[]> = {
      a: rect(x, y + h - s, x + w, y + h),
      b: rect(x + w - s, y + h / 2, x + w, y + h),
      c: rect(x + w - s, y, x + w, y + h / 2),
      d: rect(x, y, x + w, y + s),
      e: rect(x, y, x + s, y + h / 2),
      f: rect(x, y + h / 2, x + s, y + h),
      g: rect(x, y + h / 2 - s / 2, x + w, y + h / 2 + s / 2),
    };
    for (const k of SEG[c]) out.push(seg[k]);
  });
  return out;
}

/** How wide segmentDigits draws a text `h` tall. */
export const segmentWidth = (text: string, h: number) => text.length * 0.55 * h + Math.max(0, text.length - 1) * 0.3 * h;
