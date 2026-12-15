// Port of mesh2cad (MIT, © 2026 gregfranco) – see THIRD-PARTY-NOTICES.md
//
// The boundaries between the regions of a split mesh (the first part of the original's brep.py): every pair of
// neighbouring regions shares one boundary curve, whose mesh vertices lie exactly on both surfaces. Here the
// boundaries are traced and cut into chains between corner vertices, and a chain's points are told for a line, a
// circle or neither.

import { cloudAxes, lstsq, norm, sub, unit, type V3 } from "./linalg";

/** A run of boundary between two regions: its vertices in order, the regions on its left and right, closed or not. */
export interface Chain {
  verts: number[];
  /** [the region it was first traced for, the one across it (-1: nothing there - an open edge of the mesh)]. */
  regions: [number, number];
  /** A loop with no corner on it (a hole's rim, a cylinder's end). */
  closed: boolean;
}
/** One step of a region's boundary loop: a chain, taken forwards or backwards. */
export type ChainUse = [chain: number, forward: boolean];

/** A boundary that passes a vertex twice (a hole touching the outline) becomes separate loops. */
function splitPinches(loop: number[]): number[][] {
  const out: number[][] = [];
  let stack: number[] = [];
  const pos = new Map<number, number>();
  for (const v of loop) {
    const i = pos.get(v);
    if (i !== undefined) {
      const part = stack.slice(i);
      out.push(part);
      for (const x of part.slice(1)) pos.delete(x);
      stack = stack.slice(0, i + 1);
    } else {
      pos.set(v, stack.length);
      stack.push(v);
    }
  }
  out.push(stack);
  return out.filter((l) => l.length >= 2);
}

/**
 * The regions' boundary loops as chains between corner vertices.
 *
 * Boundaries are traced half-edge by half-edge; at a vertex where a region's boundary passes more than once (a
 * pinch: a hole touching the outline, say) the way out is found by turning round the vertex inside the same region,
 * so every loop is kept.
 *
 * `triRegion`: the region of each triangle. Gives the chains, each region's loops (lists of chains, forwards or
 * backwards), and the corner vertices (where three or more regions meet, or a boundary forks).
 */
export function boundaryChains(F: [number, number, number][], triRegion: ArrayLike<number>, nverts: number): { chains: Chain[]; loops: Map<number, ChainUse[][]>; corner: Set<number> } {
  // A half-edge u → v as one number.
  const key = (u: number, v: number) => u * nverts + v;
  const he = new Map<number, number>();
  const heTri = new Map<number, number>();
  F.forEach(([a, b, c], t) => {
    const r = triRegion[t];
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      he.set(key(u, v), r);
      heTri.set(key(u, v), t);
    }
  });
  // The boundary half-edges: [its region, the region across], and what leaves each (region, vertex).
  const label = new Map<number, [number, number]>();
  const outOf = new Map<string, number[]>();
  for (const [k, r] of he) {
    const u = Math.floor(k / nverts);
    const v = k - u * nverts;
    const o = he.get(key(v, u)) ?? -1;
    if (o !== r) {
      label.set(k, [r, o]);
      const ok = `${r}:${u}`;
      const l = outOf.get(ok);
      if (l) l.push(v);
      else outOf.set(ok, [v]);
    }
  }

  /** The boundary half-edge that leaves v in the same sector of the region as the one coming in (u, v). */
  const nextHe = (u0: number, v: number): number | null => {
    let u = u0;
    const r = he.get(key(u, v))!;
    let t: number | undefined = heTri.get(key(u, v));
    // (The original gives up after 64 triangles round a vertex. A flat end triangulated as a fan from one vertex of
    // its rim has more - 94 in a test of ours - and its face was lost; no vertex has more triangles than the mesh.)
    for (let i = 0; i <= F.length && t !== undefined; i++) {
      const [a, b, c] = F[t];
      // The third vertex: the triangle has (v, w) next.
      const w = a === u && b === v ? c : b === u && c === v ? a : b;
      const l = label.get(key(v, w));
      if (l && l[0] === r) return w;
      // (v, w) is inside r: across it, into the triangle that has (w, v).
      u = w;
      t = heTri.get(key(w, v));
    }
    return null;
  };

  const vreg = new Map<number, Set<number>>();
  for (const [k, [r, o]] of label) {
    const u = Math.floor(k / nverts);
    const v = k - u * nverts;
    for (const x of [u, v]) {
      let s = vreg.get(x);
      if (!s) vreg.set(x, (s = new Set()));
      s.add(r);
      s.add(o);
    }
  }
  const corner = new Set<number>();
  for (const [v, s] of vreg) if (s.size >= 3) corner.add(v);
  for (const [k, l] of outOf) if (l.length > 1) corner.add(Number(k.split(":")[1]));

  const chains: Chain[] = [];
  const chainOf = new Map<number, ChainUse>();
  const loops = new Map<number, ChainUse[][]>();
  const used = new Set<number>();

  const emit = (loop: number[], r: number): void => {
    const n = loop.length;
    const nb = loop.map((v, i) => label.get(key(v, loop[(i + 1) % n]))![1]);
    let cuts: number[] = [];
    for (let i = 0; i < n; i++) if (corner.has(loop[i]) || nb[i] !== nb[(i - 1 + n) % n]) cuts.push(i);
    const closedLoop = !cuts.length;
    if (closedLoop) cuts = [0];
    const segs: ChainUse[] = [];
    cuts.forEach((ci, k) => {
      const cj = cuts[(k + 1) % cuts.length];
      let idx: number[];
      if (closedLoop) idx = [...Array(n).keys(), 0];
      else if (cj > ci) idx = Array.from({ length: cj - ci + 1 }, (_, i) => ci + i);
      else idx = [...Array.from({ length: n - ci }, (_, i) => ci + i), ...Array.from({ length: cj + 1 }, (_, i) => i)];
      const verts = idx.map((i) => loop[i % n]);
      const fwd = chainOf.get(key(verts[0], verts[1]));
      if (fwd) return void segs.push(fwd);
      const back = chainOf.get(key(verts[1], verts[0]));
      if (back) return void segs.push([back[0], !back[1]]);
      const cid = chains.length;
      chains.push({ verts, regions: [r, nb[ci]], closed: closedLoop });
      for (let i = 0; i + 1 < verts.length; i++) chainOf.set(key(verts[i], verts[i + 1]), [cid, true]);
      segs.push([cid, true]);
    });
    const l = loops.get(r);
    if (l) l.push(segs);
    else loops.set(r, [segs]);
  };

  const byRegion = new Map<number, [number, number][]>();
  for (const [k, [r]] of label) {
    const u = Math.floor(k / nverts);
    const l = byRegion.get(r);
    if (l) l.push([u, k - u * nverts]);
    else byRegion.set(r, [[u, k - u * nverts]]);
  }
  for (const [r, hes0] of byRegion) {
    // Loops are started at corners where there are any (a stable sort: corners first, the rest as they came).
    const hes = [...hes0.filter((e) => corner.has(e[0])), ...hes0.filter((e) => !corner.has(e[0]))];
    for (const [s0, s1] of hes) {
      if (used.has(key(s0, s1))) continue;
      const loop: number[] = [];
      let ok = true;
      let u = s0;
      let v = s1;
      for (;;) {
        used.add(key(u, v));
        loop.push(u);
        const w = nextHe(u, v);
        if (w === null) {
          ok = false;
          break;
        }
        u = v;
        v = w;
        if (u === s0 && v === s1) break;
        if (loop.length > 3 * F.length) {
          ok = false;
          break;
        }
      }
      if (!ok || loop.length < 2) continue;
      for (const part of splitPinches(loop)) if (part.length >= 2) emit(part, r);
    }
  }
  return { chains, loops, corner };
}

export type ChainShape = { kind: "line" } | { kind: "circle"; c: V3; n: V3; R: number } | { kind: "spline" };

/** A chain of exact points told for what it is: a line, a circle (its centre, its plane's normal, its radius), or neither. */
export function fitChain(Pts: V3[], closed: boolean, tol: number): ChainShape {
  if (!closed && Pts.length === 2) return { kind: "line" };
  const a = Pts[0];
  const b = Pts[Pts.length - 1];
  if (!closed && norm(sub(b, a)) > 0) {
    const d = unit(sub(b, a));
    let off = 0;
    for (const p of Pts) {
      const rel = sub(p, a);
      const along = rel[0] * d[0] + rel[1] * d[1] + rel[2] * d[2];
      off = Math.max(off, Math.hypot(rel[0] - along * d[0], rel[1] - along * d[1], rel[2] - along * d[2]));
    }
    if (off < tol) return { kind: "line" };
  }
  if (Pts.length >= 3) {
    const cl = cloudAxes(Pts);
    const c0 = cl.center;
    const [e1, e2, n] = cl.axes;
    let flat = 0;
    for (const p of Pts) flat = Math.max(flat, Math.abs((p[0] - c0[0]) * n[0] + (p[1] - c0[1]) * n[1] + (p[2] - c0[2]) * n[2]));
    if (flat < tol) {
      const xy = Pts.map((p): [number, number] => {
        const r = sub(p, c0);
        return [r[0] * e1[0] + r[1] * e1[1] + r[2] * e1[2], r[0] * e2[0] + r[1] * e2[1] + r[2] * e2[2]];
      });
      const sol = lstsq(
        xy.map(([x, y]) => [2 * x, 2 * y, 1]),
        xy.map(([x, y]) => x * x + y * y),
      );
      if (sol) {
        const [cx, cy] = sol;
        const R = Math.sqrt(Math.max(sol[2] + cx * cx + cy * cy, 0));
        let res = 0;
        for (const [x, y] of xy) res = Math.max(res, Math.abs(Math.hypot(x - cx, y - cy) - R));
        if (res < tol && R < 1e5) return { kind: "circle", c: [c0[0] + cx * e1[0] + cy * e2[0], c0[1] + cx * e1[1] + cy * e2[1], c0[2] + cx * e1[2] + cy * e2[2]], n, R };
      }
    }
  }
  return { kind: "spline" };
}
