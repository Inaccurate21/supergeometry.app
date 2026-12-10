// 2.5D milling, plain geometry: a part made of flat steps (pockets cut down into it, its outline cut round) milled
// from the top with an end mill. Each pocket is cleared at depths a step apart - back and forth across it, keeping
// the tool's radius from its walls and from the islands standing in it - and its walls finished with a pass round
// them; then the outline is cut round, outside it, down through the stock. Saved as G-code (mm, absolute, Z up,
// the stock's top at Z 0).

import { inside, offsetLoop, signedArea, type V2 } from "./cutting";

/** What the part offers to mill: its top and bottom, the floors of its pockets (flat faces looking up), its outline. */
export interface MillPart {
  top: number;
  bottom: number;
  /** Faces looking up below the top: where each one's floor is and its outline (the first or biggest: outside). */
  floors: { z: number; loops: V2[][] }[];
  /** The part's outline from above (its bottom face's loops). */
  outline: V2[][];
}

export interface MillSetup {
  /** The tool's diameter. */
  tool: number;
  /** How deep each pass goes. */
  stepDown: number;
  /** How far apart the passes across a pocket are, as a share of the tool (0.4: 40 %). */
  stepOver: number;
  feed: number;
  plunge: number;
  rpm: number;
  /** Clear height over the stock for moves. */
  safe: number;
  /** Cut the outline too (through the stock, 0.3 mm past the bottom). */
  outline: boolean;
}

export interface MillMove {
  /** At this depth (Z from the stock's top), one run of the tool, down at its first point. */
  z: number;
  pts: V2[];
  kind: "clear" | "finish" | "outline";
}

const areaOf = (l: V2[]) => Math.abs(signedArea(l));

/** The depths from the top down to `floor`, a step apart, the last one the floor itself. */
export function levels(top: number, floor: number, step: number): number[] {
  const depth = top - floor;
  if (!(depth > 1e-9) || !(step > 0)) return [];
  const n = Math.ceil(depth / step - 1e-9);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? floor : top - step * (i + 1)));
}

/** Where a horizontal line crosses the loops (x values, sorted): inside between each pair. */
function crossings(y: number, loops: V2[][]): number[] {
  const xs: number[] = [];
  for (const l of loops)
    for (let i = 0; i < l.length; i++) {
      const a = l[i];
      const b = l[(i + 1) % l.length];
      if (a[1] > y !== b[1] > y) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
    }
  return xs.sort((p, q) => p - q);
}

/**
 * Clearing a floor's region: back and forth across it, `step` apart, the tool's middle kept `r` inside its outline
 * and `r` off its islands. The runs, each a straight cut; the region the middle may go (for the finishing pass);
 * null when the tool doesn't fit in it at all.
 */
export function clearRegion(loops: V2[][], r: number, step: number): { runs: V2[][]; walls: V2[][] } | null {
  if (!loops.length) return null;
  const sorted = [...loops].sort((a, b) => areaOf(b) - areaOf(a));
  const outer = sorted[0];
  const holes = sorted.slice(1).filter((l) => inside(l[0], outer));
  // (The outline in by r, the islands out by r: an outline that turns inside out has no room for the tool.)
  const inner = offsetLoop(outer, -r);
  if (Math.sign(signedArea(inner)) !== Math.sign(signedArea(outer)) || areaOf(inner) < 1e-6) return null;
  const walls = [inner, ...holes.map((h) => offsetLoop(h, r))];
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const p of inner) (y0 = Math.min(y0, p[1])), (y1 = Math.max(y1, p[1]));
  const runs: V2[][] = [];
  const n = Math.max(1, Math.ceil((y1 - y0) / step));
  for (let i = 0; i <= n; i++) {
    // (Just inside the top and bottom: a line along a flat side crosses it everywhere at once.)
    const y = Math.min(y1 - 1e-6, Math.max(y0 + 1e-6, y0 + (i * (y1 - y0)) / n));
    const xs = crossings(y, walls);
    const row: V2[][] = [];
    for (let k = 0; k + 1 < xs.length; k += 2) if (xs[k + 1] - xs[k] > 1e-6) row.push([[xs[k], y], [xs[k + 1], y]]);
    // Back and forth: every other row the other way.
    if (i % 2) row.reverse().forEach((s) => s.reverse());
    runs.push(...row);
  }
  return { runs, walls };
}

/** Every move, in order: each pocket level by level (cleared, then its walls), the outline last. Plus what wouldn't fit. */
export function millMoves(part: MillPart, s: MillSetup): { moves: MillMove[]; skipped: number } {
  const r = s.tool / 2;
  const step = Math.max(0.05, s.stepOver) * s.tool;
  const moves: MillMove[] = [];
  let skipped = 0;
  const floors = part.floors.filter((f) => f.z < part.top - 1e-6).sort((a, b) => b.z - a.z);
  for (const f of floors) {
    const plan = clearRegion(f.loops, r, step);
    if (!plan) {
      skipped++;
      continue;
    }
    for (const z of levels(part.top, f.z, s.stepDown)) {
      for (const run of plan.runs) moves.push({ z, pts: run, kind: "clear" });
      for (const w of plan.walls) moves.push({ z, pts: [...w, w[0]], kind: "finish" });
    }
  }
  if (s.outline)
    for (const l of part.outline.filter((l, _, all) => !all.some((o) => o !== l && inside(l[0], o)))) {
      const out = offsetLoop(l, r);
      for (const z of levels(part.top, part.bottom - 0.3, s.stepDown)) moves.push({ z, pts: [...out, out[0]], kind: "outline" });
    }
  return { moves, skipped };
}

const f3 = (v: number) => (Math.abs(v) < 5e-4 ? "0" : String(+v.toFixed(3)));

/** The moves as G-code: Z from the stock's top (0) down, up to the clear height between runs that don't follow on. */
export function millGcode(moves: MillMove[], part: MillPart, s: MillSetup, title = "milling"): string {
  const z = (v: number) => f3(v - part.top);
  const out = [`; ${title}`, `; tool Ø${s.tool} mm, ${s.stepDown} mm a pass, ${Math.round(s.stepOver * 100)}% step over`, "; made by superGeometry", "G21 ; mm", "G90 ; absolute", "G17", `G0 Z${f3(s.safe)}`, `M3 S${Math.round(s.rpm)}`];
  let at: { p: V2; z: number } | null = null;
  for (const m of moves) {
    const p0 = m.pts[0];
    // (Following straight on at the same depth - the next row of a clearing: across, without lifting.)
    const near = at && at.z === m.z && Math.hypot(at.p[0] - p0[0], at.p[1] - p0[1]) <= s.tool * Math.max(0.05, s.stepOver) * 1.6 + 1e-6 && m.kind === "clear";
    if (!near) {
      out.push(`G0 Z${f3(s.safe)}`, `G0 X${f3(p0[0])} Y${f3(p0[1])}`, `G1 Z${z(m.z)} F${f3(s.plunge)}`);
    } else out.push(`G1 X${f3(p0[0])} Y${f3(p0[1])} F${f3(s.feed)}`);
    for (const q of m.pts.slice(1)) out.push(`G1 X${f3(q[0])} Y${f3(q[1])} F${f3(s.feed)}`);
    at = { p: m.pts[m.pts.length - 1], z: m.z };
  }
  out.push(`G0 Z${f3(s.safe)}`, "M5", "G0 X0 Y0", "M2");
  return out.join("\n") + "\n";
}

/** How long the cutting is (mm) and about how many minutes it takes (rapid moves at 5× the feed). */
export function millTime(moves: MillMove[], s: MillSetup): { cut: number; minutes: number } {
  let cut = 0;
  let travel = 0;
  let last: V2 | null = null;
  for (const m of moves) {
    if (last) travel += Math.hypot(m.pts[0][0] - last[0], m.pts[0][1] - last[1]);
    for (let i = 1; i < m.pts.length; i++) cut += Math.hypot(m.pts[i][0] - m.pts[i - 1][0], m.pts[i][1] - m.pts[i - 1][1]);
    last = m.pts[m.pts.length - 1];
  }
  return { cut, minutes: s.feed > 0 ? (cut + travel / 5) / s.feed : 0 };
}
