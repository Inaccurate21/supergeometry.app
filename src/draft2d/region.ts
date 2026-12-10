/**
 * The area round a point: the smallest outline the drawn lines close round it,
 * with the outlines inside it left out as holes (islands) - for hatching by
 * picking a point inside, and for the area of what is drawn.
 */
import { crossings, dist, inPoly, piecesOf, polar, polyArea, sweepOf, type Piece } from "./geom";
import type { Block2D, Ent2D, V2 } from "./types";

/** Pieces as short straight runs (arcs every few degrees). */
function flatten(ps: Piece[]): [V2, V2][] {
  const out: [V2, V2][] = [];
  for (const p of ps) {
    if (p.k === "l") {
      if (dist(p.a, p.b) > 1e-9) out.push([p.a, p.b]);
      continue;
    }
    const sw = sweepOf(p.a0, p.a1);
    const n = Math.max(4, Math.ceil(sw / (Math.PI / 36)));
    let prev = polar(p.c, p.r, p.a0);
    for (let i = 1; i <= n; i++) {
      const q = polar(p.c, p.r, p.a0 + (sw * i) / n);
      out.push([prev, q]);
      prev = q;
    }
  }
  return out;
}

const BOUNDS = new Set(["line", "pline", "circle", "arc", "ellipse", "spline", "cloud", "insert", "xline"]);

/** The closed outlines (faces) the objects make, each a polygon anticlockwise. */
export function faces(ents: Ent2D[], blocks: Record<string, Block2D> = {}): V2[][] {
  const segs = ents.filter((e) => BOUNDS.has(e.t)).flatMap((e) => flatten(piecesOf(e, blocks)));
  // Each run cut where the others cross it.
  const cuts: number[][] = segs.map(() => [0, 1]);
  const box = segs.map(([a, b]) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]);
  const eps = 1e-7;
  for (let i = 0; i < segs.length; i++)
    for (let j = i + 1; j < segs.length; j++) {
      const [bi, bj] = [box[i], box[j]];
      if (bi[0] > bj[2] + eps || bj[0] > bi[2] + eps || bi[1] > bj[3] + eps || bj[1] > bi[3] + eps) continue;
      const [a, b] = segs[i];
      const [c, d] = segs[j];
      for (const x of crossings({ k: "l", a, b }, { k: "l", a: c, b: d })) {
        const ti = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? (x[0] - a[0]) / (b[0] - a[0]) : (x[1] - a[1]) / (b[1] - a[1]);
        const tj = Math.abs(d[0] - c[0]) > Math.abs(d[1] - c[1]) ? (x[0] - c[0]) / (d[0] - c[0]) : (x[1] - c[1]) / (d[1] - c[1]);
        cuts[i].push(Math.max(0, Math.min(1, ti)));
        cuts[j].push(Math.max(0, Math.min(1, tj)));
      }
    }
  // Points that are the same (within a hair) are one point.
  const span = Math.max(1, ...box.map((b) => Math.max(Math.abs(b[0]), Math.abs(b[1]), Math.abs(b[2]), Math.abs(b[3]))));
  const q = span * 1e-9 + 1e-9;
  const key = (p: V2) => `${Math.round(p[0] / (q * 1000))},${Math.round(p[1] / (q * 1000))}`;
  const ids = new Map<string, number>();
  const pts: V2[] = [];
  const idOf = (p: V2) => {
    const k = key(p);
    let i = ids.get(k);
    if (i === undefined) ids.set(k, (i = pts.push(p) - 1));
    return i;
  };
  const adj = new Map<number, Set<number>>();
  const link = (a: number, b: number) => {
    if (a === b) return;
    (adj.get(a) ?? adj.set(a, new Set()).get(a)!).add(b);
    (adj.get(b) ?? adj.set(b, new Set()).get(b)!).add(a);
  };
  segs.forEach(([a, b], i) => {
    const ts = [...new Set(cuts[i].map((t) => Math.round(t * 1e9) / 1e9))].sort((x, y) => x - y);
    for (let k = 0; k + 1 < ts.length; k++) {
      const p = [a[0] + (b[0] - a[0]) * ts[k], a[1] + (b[1] - a[1]) * ts[k]] as V2;
      const r = [a[0] + (b[0] - a[0]) * ts[k + 1], a[1] + (b[1] - a[1]) * ts[k + 1]] as V2;
      link(idOf(p), idOf(r));
    }
  });
  // Loose ends can't close anything: taken away (again and again).
  let pruned = true;
  while (pruned) {
    pruned = false;
    for (const [v, ns] of adj)
      if (ns.size < 2) {
        for (const n of ns) adj.get(n)?.delete(v);
        adj.delete(v);
        pruned = true;
      }
  }
  // Round each point, its neighbours in order of angle.
  const order = new Map<number, number[]>();
  for (const [v, ns] of adj) order.set(v, [...ns].sort((a, b) => Math.atan2(pts[a][1] - pts[v][1], pts[a][0] - pts[v][0]) - Math.atan2(pts[b][1] - pts[v][1], pts[b][0] - pts[v][0])));
  const used = new Set<string>();
  const out: V2[][] = [];
  for (const [u, ns] of order)
    for (const v0 of ns) {
      if (used.has(`${u}>${v0}`)) continue;
      // Walk keeping the face on the left: at each point, the next turn clockwise from where it came.
      const loop: number[] = [u];
      let [a, b] = [u, v0];
      let guard = 0;
      while (guard++ < 100000) {
        used.add(`${a}>${b}`);
        if (b === u) break;
        loop.push(b);
        const around = order.get(b)!;
        const i = around.indexOf(a);
        const next = around[(i - 1 + around.length) % around.length];
        [a, b] = [b, next];
        if (used.has(`${a}>${b}`)) break;
      }
      const poly = loop.map((i) => pts[i]);
      if (poly.length >= 3 && polyArea(poly) > 1e-12) out.push(poly);
    }
  return out;
}

/**
 * The area round q: its outline (anticlockwise) and the outlines of what is
 * inside it (islands), or null when nothing closes round it.
 */
export function regionAt(ents: Ent2D[], q: V2, blocks: Record<string, Block2D> = {}, islands = true): V2[][] | null {
  const fs = faces(ents, blocks);
  const round = fs.filter((p) => inPoly(q, p)).sort((a, b) => polyArea(a) - polyArea(b));
  const outer = round[0];
  if (!outer) return null;
  const A = polyArea(outer);
  if (!islands) return [outer];
  // Islands: outlines inside it (not round q), the outermost of them.
  const inside = fs.filter((p) => p !== outer && polyArea(p) < A && !inPoly(q, p) && p.every((v) => inPoly(v, outer) || onEdge(v, outer)) && !sameLoop(p, outer));
  const holes = inside.filter((p) => !inside.some((o) => o !== p && polyArea(o) > polyArea(p) && p.every((v) => inPoly(v, o) || onEdge(v, o))));
  // (A hole sharing the outline's edges is a part of it cut off, not an island.)
  const free = holes.filter((h) => !h.some((v) => onEdge(v, outer)));
  return [outer, ...free];
}
const onEdge = (p: V2, poly: V2[]) =>
  poly.some((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const L = dist(a, b);
    return Math.abs(dist(a, p) + dist(p, b) - L) < 1e-6 * Math.max(1, L);
  });
const sameLoop = (a: V2[], b: V2[]) => a.length === b.length && Math.abs(polyArea(a) - polyArea(b)) < 1e-9;
