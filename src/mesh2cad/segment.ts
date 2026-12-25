// Port of mesh2cad (MIT, © 2026 gregfranco) – see THIRD-PARTY-NOTICES.md
//
// A triangle mesh exported from CAD split into regions, one per original face (the original's segment.py).
//
// 1. Flat patches: maximal connected sets of coplanar triangles. On a CAD export a planar face is one patch; a
//    cylinder is a ring of strip patches; a sphere or torus is mostly single-triangle patches.
// 2. Curved regions: seeded from small patches with gently-bending neighbours, fitted (cylinder / cone / sphere /
//    torus) and grown across neighbouring patches whose vertices lie on the surface and whose facets look like
//    genuine facets of it (normal agrees, bulge and turn per facet plausible). Pass 1 is permissive and only used to
//    learn how finely this file was tessellated (from its cylinders); pass 2 uses those learned limits.
// 3. Everything left is planar. Same-surface neighbours are merged.
//
// Limits are expressed relative to the cylinders' facet bend and bulge, using ratios measured on CAD exports
// (spheres, cones and tori bend about 1.9 times and bulge about 3 times more per facet than cylinders on the same
// export).

import { cloudAxes, clamp, cross, dot, norm, perpBasis, sub, unit, type V3 } from "./linalg";
import { fitPlane, fitRevolution, fitSphere, refit, revolutionAxes, SIMPLICITY, Cone, Cylinder, Plane, Rev, Sphere, Torus, type AxisStarts, type Kind, type Prim } from "./fit";
import type { Mesh } from "./mesh";

const CURVED: ("cylinder" | "cone" | "sphere" | "torus")[] = ["cylinder", "cone", "sphere", "torus"];
const rad = (deg: number) => (deg * Math.PI) / 180;

/** One face-to-be: its surface, the patches of the mesh on it, and which side of the surface is outside. */
export class Region {
  kind: Kind;
  prim: Prim;
  patches: Set<number>;
  sign: number;
  /** Its triangles (set when the split is done). */
  tris: Int32Array | null = null;
  /** A flat leftover facet of a curved surface that could not be fitted (see flagUnresolved). */
  unresolved = false;
  constructor(kind: Kind, prim: Prim, patches: Iterable<number>, sign = 1) {
    this.kind = kind;
    this.prim = prim;
    this.patches = new Set(patches);
    this.sign = sign;
  }
}

/** Thrown when the work is called off (see SegmentOptions.cancelled). */
export class Cancelled extends Error {
  constructor() {
    super("cancelled");
  }
}

export interface SegmentOptions {
  /** Fit tolerance in the mesh's own units (unset: found from the mesh, 2e-6 to 1e-4 of its size). */
  tol?: number;
  /** Degrees: below this two triangles are flat to each other; above the other one no smooth surface bends so. */
  aFlat?: number;
  aSmooth?: number;
  aNorm?: number;
  /** Told what stage the work is at, in words. */
  progress?: (stage: string, message: string) => void;
  /** Asked now and then: true calls the work off (Cancelled is thrown). */
  cancelled?: () => boolean;
}

const percentile = (values: number[], q: number): number => {
  const v = [...values].sort((a, b) => a - b);
  if (!v.length) return NaN;
  const at = (q / 100) * (v.length - 1);
  const lo = Math.floor(at);
  const hi = Math.min(v.length - 1, lo + 1);
  return v[lo] + (v[hi] - v[lo]) * (at - lo);
};
const median = (values: number[]): number => percentile(values, 50);

type Scored = [Region, number, number];

export class Segmenter {
  readonly m: Mesh;
  readonly V: V3[];
  readonly F: [number, number, number][];
  readonly TC: V3[];
  readonly diag: number;
  readonly aFlat: number;
  readonly aSmooth: number;
  readonly cosNorm: number;
  readonly sagLoose: number;
  readonly userTol: number | undefined;
  tol = 0;
  noise: number | null = null;
  curvedNoise: number | null = null;
  private readonly o: SegmentOptions;

  // ---- patches
  patchOfTri: Int32Array = new Int32Array(0);
  ptris: Int32Array[] = [];
  parea: Float64Array = new Float64Array(0);
  pnormal: V3[] = [];
  pcent: V3[] = [];
  pverts: Int32Array[] = [];
  pneedle: boolean[] = [];
  np = 0;
  /** For each patch: its neighbours, with [the angle between the two patches' normals, the length they share]. */
  padj: Map<number, [number, number]>[] = [];

  // ---- limits
  aBend = 0;
  maxSpread = 0;
  maxSag = 0;
  stepLim: Record<"cylinder" | "cone" | "sphere" | "torus", number> = { cylinder: 0, cone: 0, sphere: Infinity, torus: Infinity };
  estStep: number | null = null;
  estSag: number | null = null;

  knownAxes: [V3, V3][] = [];
  mainDirs: V3[] = [];
  regions: Region[] = [];

  constructor(mesh: Mesh, o: SegmentOptions = {}) {
    this.o = o;
    this.m = mesh;
    this.V = mesh.V;
    this.F = mesh.F;
    this.TC = mesh.centers;
    this.diag = mesh.diag;
    this.aFlat = rad(o.aFlat ?? 0.5);
    this.aSmooth = rad(o.aSmooth ?? 50);
    this.cosNorm = Math.cos(rad(o.aNorm ?? 1.5));
    this.sagLoose = Math.max(0.25, 0.02 * this.diag);
    this.userTol = o.tol;
    if (o.tol) {
      this.tol = o.tol;
      this.buildPatches();
    } else {
      // Start tight (exact CAD exports) and loosen only while flat faces look noisier than the tolerance.
      let noise = 0;
      for (const f of [2e-6, 1e-5, 5e-5, 1e-4]) {
        this.tol = f * this.diag;
        this.buildPatches();
        noise = this.estimateNoise();
        if (noise < 0.3 * this.tol) break;
      }
      this.noise = noise;
      const next = clamp(10 * noise, 2e-6 * this.diag, 1e-4 * this.diag);
      if (Math.abs(next - this.tol) > 0.25 * this.tol) {
        this.tol = next;
        this.buildPatches();
      }
    }
    this.buildPatchGraph();
    this.looseLimits();
  }

  private check(): void {
    if (this.o.cancelled?.()) throw new Cancelled();
  }

  // ------------------------------------------------------------ patches
  private buildPatches(): void {
    const { m, V, F } = this;
    const nf = F.length;
    const n = m.normals;
    // Triangles flat to each other across an edge, each one's far corner in the other's plane: one patch.
    const parent = new Int32Array(nf);
    for (let i = 0; i < nf; i++) parent[i] = i;
    const find = (i: number): number => {
      while (parent[i] !== i) {
        parent[i] = parent[parent[i]];
        i = parent[i];
      }
      return i;
    };
    for (let k = 0; k < m.adj.length; k++) {
      if (!(m.adjAngles[k] < this.aFlat)) continue;
      const [f0, f1] = m.adj[k];
      const [u0, u1] = m.adjUnshared[k];
      const d1 = Math.abs(dot(sub(V[u1], V[F[f0][0]]), n[f0]));
      const d0 = Math.abs(dot(sub(V[u0], V[F[f1][0]]), n[f1]));
      if (d0 < this.tol && d1 < this.tol) {
        const a = find(f0);
        const b = find(f1);
        if (a !== b) parent[Math.max(a, b)] = Math.min(a, b);
      }
    }
    // Patches numbered in the order of their first triangle; each one's triangles in rising order.
    const label = new Int32Array(nf).fill(-1);
    const lists: number[][] = [];
    for (let t = 0; t < nf; t++) {
      const r = find(t);
      if (label[r] < 0) (label[r] = lists.length), lists.push([]);
      label[t] = label[r];
      lists[label[t]].push(t);
    }
    this.patchOfTri = label;
    this.ptris = lists.map((l) => Int32Array.from(l));
    this.np = lists.length;
    const area = m.areas;
    this.parea = new Float64Array(this.np);
    this.pnormal = new Array(this.np);
    this.pcent = new Array(this.np);
    this.pverts = new Array(this.np);
    for (let p = 0; p < this.np; p++) {
      let a = 0;
      const nn: V3 = [0, 0, 0];
      const cc: V3 = [0, 0, 0];
      const verts = new Set<number>();
      for (const t of this.ptris[p]) {
        const w = area[t];
        a += w;
        for (let k = 0; k < 3; k++) {
          nn[k] += n[t][k] * w;
          cc[k] += m.centers[t][k] * w;
          verts.add(F[t][k]);
        }
      }
      this.parea[p] = a;
      this.pnormal[p] = unit(nn);
      const den = Math.max(a, 1e-30);
      this.pcent[p] = [cc[0] / den, cc[1] / den, cc[2] / den];
      this.pverts[p] = Int32Array.from([...verts].sort((x, y) => x - y));
    }
    // Needle triangles: corners nearly in a line, so their facet normal says little.
    this.pneedle = this.ptris.map((ts) => {
      if (ts.length !== 1) return false;
      const [a, b, c] = F[ts[0]];
      const longest = Math.max(norm(sub(V[a], V[b])), norm(sub(V[b], V[c])), norm(sub(V[c], V[a])));
      const altMin = (2 * area[ts[0]]) / Math.max(longest, 1e-30);
      return altMin < 0.08 * longest;
    });
  }

  /** Coordinate noise of the file, from the residuals of its biggest flat patches. */
  private estimateNoise(): number {
    const big = Array.from({ length: this.np }, (_, i) => i)
      .sort((a, b) => this.parea[b] - this.parea[a])
      .slice(0, 30);
    const res: number[] = [];
    for (const p of big)
      if (this.pverts[p].length >= 4) {
        const P = this.points(this.pverts[p]);
        res.push(fitPlane(P).maxDist(P));
      }
    // A high percentile, not the maximum: one gently curved face swallowed into a "flat" patch must not make the
    // whole file look noisy.
    return res.length ? percentile(res, 75) : 1e-6 * this.diag;
  }

  private buildPatchGraph(): void {
    const { m } = this;
    this.padj = Array.from({ length: this.np }, () => new Map<number, [number, number]>());
    for (let k = 0; k < m.adj.length; k++) {
      const a = this.patchOfTri[m.adj[k][0]];
      const b = this.patchOfTri[m.adj[k][1]];
      if (a === b) continue;
      const L = norm(sub(this.V[m.adjEdges[k][0]], this.V[m.adjEdges[k][1]]));
      const have = this.padj[a].get(b);
      if (have) have[1] += L;
      else {
        const c = clamp(dot(this.pnormal[a], this.pnormal[b]), -1, 1);
        const link: [number, number] = [Math.acos(c), L];
        this.padj[a].set(b, link);
        this.padj[b].set(a, link);
      }
    }
  }

  // ------------------------------------------------------------ limits
  private looseLimits(): void {
    // CAD exports rarely bend more per facet.
    this.aBend = Math.min(this.aSmooth, rad(35));
    this.maxSpread = 1.5 * this.aSmooth;
    this.maxSag = this.sagLoose;
    this.stepLim = { cylinder: this.aSmooth, cone: this.aSmooth, sphere: Infinity, torus: Infinity };
    this.estStep = null;
    this.estSag = null;
  }

  private learnedLimits(estStep: number, estSag: number): void {
    this.estStep = estStep;
    this.estSag = estSag;
    // Sphere and torus pole fans bend more than cylinder strips: generous, but keeps chamfers out.
    this.aBend = Math.min(this.aSmooth, Math.max(3.5 * estStep, rad(20)));
    this.maxSpread = Math.max(2.5 * estStep, rad(3));
    // Bulge grows with radius, so it is not learned: the per-facet turn limit covers it.
    this.maxSag = this.sagLoose;
    this.stepLim = { cylinder: Math.max(2.0 * estStep, rad(2)), cone: Math.max(3.0 * estStep, rad(3)), sphere: Infinity, torus: Infinity };
  }

  // ------------------------------------------------------------ tests
  private points(ids: ArrayLike<number>): V3[] {
    const out: V3[] = new Array(ids.length);
    for (let i = 0; i < ids.length; i++) out[i] = this.V[ids[i]];
    return out;
  }

  /** Does patch p look like a facet of this surface (its corners on it, its normal with the surface's, no bulge)? */
  fits(prim: Prim, sign: number, p: number, tol0?: number, cosNorm0?: number): boolean {
    const tol = tol0 || this.tol;
    const cosNorm = cosNorm0 || this.cosNorm;
    const ids = this.pverts[p];
    const Nv: V3[] = new Array(ids.length);
    for (let i = 0; i < ids.length; i++) {
      const q = this.V[ids[i]];
      if (Math.abs(prim.dist1(q)) > tol) return false;
      Nv[i] = prim.normal1(q);
    }
    // How much the surface turns across this patch: a real facet can't span much more than the exporter's own
    // facet-to-facet step.
    let least = 1;
    for (let i = 0; i < Nv.length; i++) for (let j = i; j < Nv.length; j++) least = Math.min(least, dot(Nv[i], Nv[j]));
    const spread = Math.acos(clamp(least, -1, 1));
    // Doubly curved surfaces turn in two directions across a facet: its diagonal turns about √2 more.
    if (spread > this.maxSpread * (prim.kind === "sphere" || prim.kind === "torus" ? 1.5 : 1)) return false;
    const mean: V3 = [0, 0, 0];
    for (const n of Nv) (mean[0] += n[0]), (mean[1] += n[1]), (mean[2] += n[2]);
    const sn = unit([(mean[0] / Nv.length) * sign, (mean[1] / Nv.length) * sign, (mean[2] / Nv.length) * sign]);
    const c = dot(sn, this.pnormal[p]);
    if (c < cosNorm && !this.pneedle[p]) {
      // A flat facet can only follow the surface as closely as the surface turns across it.
      const allow = Math.acos(Math.min(1, cosNorm)) + 0.55 * spread;
      if (c < Math.cos(allow)) return false;
    }
    for (const t of this.ptris[p]) if (Math.abs(prim.dist1(this.TC[t])) > this.maxSag) return false;
    return true;
  }

  /** Reject degenerate fits (planes passed off as huge cylinders and the like). */
  private sane(prim: Prim, P: V3[]): boolean {
    const big = 5 * this.diag;
    if (prim instanceof Cylinder && prim.R > big) return false;
    if (prim instanceof Sphere && prim.r > big) return false;
    if (prim instanceof Torus && (prim.R > big || prim.r > big)) return false;
    if (prim instanceof Cone) {
      const c = cloudAxes(P).center;
      if (norm(sub(prim.apex, c)) > 20 * this.diag || prim.alpha < rad(0.5)) return false;
    }
    // It is flat: let it be a plane.
    if (fitPlane(P).maxDist(P) < this.tol) return false;
    return true;
  }

  /** The largest facet-to-facet bend, and the largest and the mean chord bulge inside a region. */
  private regionStats(prim: Prim, region: Set<number>): [number, number, number] {
    let step = 0;
    for (const p of region) for (const [nb, [ang]] of this.padj[p]) if (region.has(nb)) step = Math.max(step, ang);
    let worst = 0;
    let sum = 0;
    let count = 0;
    const take = (q: V3) => {
      const d = Math.abs(prim.dist1(q));
      if (d > worst) worst = d;
      sum += d;
      count++;
    };
    for (const p of region)
      for (const t of this.ptris[p]) {
        const f = this.F[t];
        for (let k = 0; k < 3; k++) {
          const a = this.V[f[k]];
          const b = this.V[f[(k + 1) % 3]];
          take([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
        }
      }
    for (const p of region) for (const t of this.ptris[p]) take(this.TC[t]);
    return [step, worst, count ? sum / count : 0];
  }

  /** Enough points to actually pin each kind of surface down. */
  static readonly MIN_VERTS: Record<"cylinder" | "sphere" | "cone" | "torus", number> = { cylinder: 8, sphere: 7, cone: 9, torus: 11 };

  private plausible(prim: Prim, region: Set<number>, minPatches: number): [number, number, number] | null {
    if (region.size < minPatches) return null;
    if (this.regionVerts(region).length < Segmenter.MIN_VERTS[prim.kind as "cylinder"]) return null;
    const [step, sag, dev] = this.regionStats(prim, region);
    if (step > this.stepLim[prim.kind as "cylinder"] || sag > this.maxSag) return null;
    return [step, sag, dev];
  }

  // ------------------------------------------------------------ seeds & growth
  private smoothNbs(p: number, free: Uint8Array): [number, number, number][] {
    const out: [number, number, number][] = [];
    for (const [nb, [ang, L]] of this.padj[p]) if (free[nb] && this.aFlat * 0.5 < ang && ang <= this.aBend) out.push([nb, ang, L]);
    return out;
  }

  /** Candidate starting groups around the seed patch s: similar-sized smooth neighbours only. */
  private seedGroups(s: number, free: Uint8Array): number[][] {
    const hi = 8 * this.parea[s];
    const lo = this.parea[s] / 8;
    const sized = (p: number) => lo <= this.parea[p] && this.parea[p] <= hi;
    const byLength = (l: [number, number, number][]) => [...l].sort((a, b) => b[2] - a[2]);
    const groups: number[][] = [];
    // 1) A chain across the longest shared edges (rings of cylinder strips, rows of torus quads).
    const chain = [s];
    for (const start of byLength(this.smoothNbs(s, free)).slice(0, 2)) {
      let cur = start[0];
      for (let i = 0; i < 3; i++) {
        if (chain.includes(cur) || !sized(cur)) break;
        chain.push(cur);
        const next = byLength(this.smoothNbs(cur, free)).filter((t) => !chain.includes(t[0]));
        if (!next.length) break;
        cur = next[0][0];
      }
    }
    groups.push(chain);
    // 2) One ring and 3) two rings of smooth neighbours.
    for (const depth of [1, 2]) {
      const grp = [s];
      const queue: [number, number][] = [[s, 0]];
      const seen = new Set([s]);
      while (queue.length && grp.length < 30) {
        const [p, d] = queue.shift()!;
        if (d >= depth) continue;
        for (const [nb] of this.smoothNbs(p, free)) {
          if (seen.has(nb)) continue;
          seen.add(nb);
          if (!sized(nb)) continue;
          grp.push(nb);
          queue.push([nb, d + 1]);
        }
      }
      groups.push(grp);
    }
    const out: number[][] = [];
    const had = new Set<string>();
    for (const g of groups) {
      const key = [...new Set(g)].sort((a, b) => a - b).join(",");
      if (g.length >= 3 && !had.has(key)) (had.add(key), out.push(g));
    }
    return out;
  }

  private grow(init: number[], free: Uint8Array, matches: (p: number) => boolean): Set<number> {
    const region = new Set(init);
    const queue = [...init];
    while (queue.length) {
      const p = queue.shift()!;
      for (const [nb, [ang]] of this.padj[p]) {
        if (region.has(nb) || !free[nb] || ang > this.aBend) continue;
        if (matches(nb)) (region.add(nb), queue.push(nb));
      }
    }
    return region;
  }

  /** The vertex numbers of a set of patches, each once, rising. */
  regionVerts(patches: Iterable<number>): number[] {
    const vs = new Set<number>();
    for (const p of patches) for (const v of this.pverts[p]) vs.add(v);
    return [...vs].sort((a, b) => a - b);
  }
  regionPoints(patches: Iterable<number>): V3[] {
    return this.points(this.regionVerts(patches));
  }

  /** Which side of the surface its patches face: +1 with the surface's natural normal, -1 against it. */
  orientation(prim: Prim, patches: Iterable<number>): number {
    let s = 0;
    for (const p of patches) s += dot(prim.normal1(this.pcent[p]), this.pnormal[p]) * this.parea[p];
    return Math.sign(s) || 1;
  }

  private tryKind(kind: "cylinder" | "cone" | "sphere" | "torus", grp: number[], free: Uint8Array, context: { points: V3[]; geometry?: { C: V3[]; N: V3[]; W: Float64Array; ext: number }; axes?: AxisStarts }): [Prim, number, Set<number>] | null {
    // Refinement goes over the same unchanged surface and patch again and again: kept for this one candidate only,
    // so limits, patch geometry and what is free cannot change under a kept answer.
    const cache = new Map<Prim, Map<number, boolean>>();
    const fits = (prim: Prim, sign: number, patch: number): boolean => {
      let m = cache.get(prim);
      if (!m) cache.set(prim, (m = new Map()));
      const key = patch * 2 + (sign > 0 ? 1 : 0);
      let v = m.get(key);
      if (v === undefined) m.set(key, (v = this.fits(prim, sign, patch)));
      return v;
    };
    const P = context.points;
    if (!context.geometry) {
      const C = grp.map((p) => this.pcent[p]);
      const N = grp.map((p) => this.pnormal[p]);
      const W = Float64Array.from(grp, (p) => this.parea[p]);
      const min: V3 = [Infinity, Infinity, Infinity];
      const max: V3 = [-Infinity, -Infinity, -Infinity];
      for (const q of P) for (let k = 0; k < 3; k++) (min[k] = Math.min(min[k], q[k])), (max[k] = Math.max(max[k], q[k]));
      context.geometry = { C, N, W, ext: norm(sub(max, min)) };
    }
    const { C, N, W, ext } = context.geometry;
    let prim: Prim | null;
    if (kind === "sphere") prim = fitSphere(P);
    else {
      context.axes ??= revolutionAxes(C, N, W, null, this.knownAxes, this.mainDirs);
      prim = fitRevolution(kind, P, C, N, W, { screen: Math.max(50 * this.tol, 0.05 * ext), extraAxes: this.knownAxes, extraDirs: this.mainDirs, exact: 0.3 * this.tol, good: 0.5 * this.tol, preparedAxes: context.axes });
    }
    if (!prim || !this.sane(prim, P)) return null;
    let sign = this.orientation(prim, grp);
    for (const p of grp) if (!fits(prim, sign, p)) return null;
    let region = new Set(grp);
    for (let round = 0; round < 4; round++) {
      const now = prim;
      const nowSign = sign;
      const grown = this.grow([...region], free, (p) => fits(now, nowSign, p));
      const next = refit(prim, this.regionPoints(grown));
      if (!next) break;
      const nsign = this.orientation(next, grown);
      let keep = new Set<number>();
      for (const p of grown) if (fits(next, nsign, p)) keep.add(p);
      keep = keep.has(grp[0]) ? this.connected(keep, grp[0]) : new Set();
      if (keep.size < grp.length) break;
      prim = next;
      sign = nsign;
      if (keep.size === region.size && [...keep].every((p) => region.has(p))) break;
      region = keep;
    }
    if (!region.size) return null;
    for (const p of region) if (!fits(prim, sign, p)) return null;
    if (!this.sane(prim, this.regionPoints(region))) return null;
    return [prim, sign, region];
  }

  private connected(S: Set<number>, start: number): Set<number> {
    const out = new Set([start]);
    const queue = [start];
    while (queue.length) {
      const p = queue.shift()!;
      for (const nb of this.padj[p].keys()) if (S.has(nb) && !out.has(nb)) (out.add(nb), queue.push(nb));
    }
    return out;
  }

  // ------------------------------------------------------------ passes
  private curvedPass(minPatches: number, free: Uint8Array, out: Scored[], skip: Uint8Array | null, failed: Uint8Array | null, progress?: (done: number, of: number) => void): void {
    const nsmooth = new Int32Array(this.np);
    for (let p = 0; p < this.np; p++) for (const [, [a]] of this.padj[p]) if (this.aFlat * 0.5 < a && a <= this.aBend) nsmooth[p]++;
    // The patches with the most smooth neighbours first; of those alike, the smallest.
    const seeds = Array.from({ length: this.np }, (_, i) => i)
      .sort((a, b) => nsmooth[b] - nsmooth[a] || this.parea[a] - this.parea[b] || a - b)
      .filter((p) => nsmooth[p] > 0 && free[p] && !(skip && skip[p]));
    let told = 0;
    for (let index = 0; index < seeds.length; index++) {
      const s = seeds[index];
      if (progress && Date.now() >= told) {
        this.check();
        progress(index, seeds.length);
        told = Date.now() + 1000;
      }
      if (!free[s] || (skip && skip[s])) continue;
      let best: { prim: Prim; sign: number; reg: Set<number>; area: number; step: number; sag: number; dev: number } | null = null;
      // Found a fit, just smaller than this pass wants: not a dead seed.
      let small = false;
      for (const grp of this.seedGroups(s, free)) {
        // Already inside the best region found from this seed: the same answer.
        if (best && grp.every((p) => best!.reg.has(p))) continue;
        const Pg = this.regionPoints(grp);
        // A flat group: nothing curved to find here.
        if (fitPlane(Pg).maxDist(Pg) < this.tol) continue;
        let ruledOk = false;
        const context = { points: Pg };
        for (const kind of CURVED) {
          // A cylinder fitted exactly: a cone or a torus would only be its limit.
          if (ruledOk && (kind === "cone" || kind === "torus")) continue;
          const r = this.tryKind(kind, grp, free, context);
          if (!r) continue;
          const [prim, sign, reg] = r;
          const st = this.plausible(prim, reg, minPatches);
          if (!st) {
            if (reg.size < minPatches && this.plausible(prim, reg, 3)) small = true;
            continue;
          }
          if (kind === "cylinder") ruledOk = true;
          const [step, sag, dev] = st;
          let area = 0;
          for (const p of reg) area += this.parea[p];
          // The bigger wins; on a tie the surface that explains the flat facets best (smaller chord deviation),
          // then the simpler kind.
          let better: boolean;
          if (!best || area > best.area * 1.02) better = true;
          else if (area > best.area * 0.98) better = dev < best.dev * 0.9 || (dev < best.dev * 1.1 && SIMPLICITY[kind] < SIMPLICITY[best.prim.kind]);
          else better = false;
          if (better) best = { prim, sign, reg, area, step, sag, dev };
        }
      }
      if (!best) {
        if (failed && !small) failed[s] = 1;
        continue;
      }
      this.noteAxis(best.prim);
      for (const p of best.reg) free[p] = 0;
      out.push([new Region(best.prim.kind, best.prim, best.reg, best.sign), best.step, best.sag]);
    }
    progress?.(seeds.length, seeds.length);
  }

  /**
   * Exact CAD exports put vertices on the true surface to about 1e-6: learned from the cylinders found in pass 1,
   * so that loose local fits on freeform blends no longer pass in pass 2.
   */
  private tightenTol(first: Scored[]): void {
    const res: number[] = [];
    for (const [r] of first)
      if (r.kind === "cylinder" && r.patches.size >= 8) {
        const d = Array.from(r.prim.dist(this.regionPoints(r.patches)), Math.abs);
        res.push(percentile(d, 99));
      }
    if (res.length < 2) return;
    const noise = median(res);
    let most = 0;
    for (const p of this.V) most = Math.max(most, Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2]));
    const floor = Math.max(4 * 6e-8 * most, 1e-7 * this.diag);
    const next = Math.max(8 * noise, floor);
    if (next < 0.7 * this.tol) {
      this.curvedNoise = noise;
      this.tol = next;
    }
  }

  /** The axes of the surfaces of revolution found are kept: later features are often on the same axis. */
  private noteAxis(prim: Prim): void {
    if (!(prim instanceof Cylinder || prim instanceof Cone || prim instanceof Torus)) return;
    for (const [o, a] of this.knownAxes) if (Math.abs(dot(a, prim.a)) > 1 - 1e-8 && norm(cross(sub(prim.o, o), a)) < this.tol) return;
    this.knownAxes.push([[...prim.o] as V3, [...prim.a] as V3]);
  }

  private findMainDirs(k = 8): V3[] {
    const dirs: V3[] = [];
    const order = Array.from({ length: this.np }, (_, i) => i).sort((a, b) => this.parea[b] - this.parea[a] || a - b);
    for (const p of order) {
      const n = this.pnormal[p];
      if (dirs.every((d) => Math.abs(dot(n, d)) < 1 - 1e-6)) dirs.push(n);
      if (dirs.length >= k) break;
    }
    return dirs;
  }

  /** The split: the regions, each with its surface, its patches and its triangles. */
  run(): Region[] {
    const emit = this.o.progress ?? (() => {});
    emit("segment_axes", "Finding dominant mesh directions");
    this.knownAxes = [];
    this.mainDirs = this.findMainDirs();
    // Pass 1 (permissive): learn this export's facet bend and bulge from its cylinders.
    let free = new Uint8Array(this.np).fill(1);
    const first: Scored[] = [];
    const failed1 = new Uint8Array(this.np);
    emit("segment_pass1", "Learning curved surfaces from source patches");
    this.curvedPass(6, free, first, null, failed1, (count, total) => emit("segment_pass1", `Learning curved surfaces: ${count} of ${total} search sites reviewed`));
    const conf: Record<string, [number, number][]> = { cylinder: [], cone: [], sphere: [], torus: [] };
    for (const [r, st, sg] of first) {
      let sum = 0;
      let most = 0;
      for (const p of r.patches) (sum += this.parea[p]), (most = Math.max(most, this.parea[p]));
      if (r.patches.size >= 6 && most <= 0.3 * sum) conf[r.kind].push([st, sg]);
    }
    // Ratios measured on CAD exports: a cone, sphere or torus bends about 1.9 times, and bulges about 3 times, a
    // cylinder's.
    const top = (l: [number, number][], i: 0 | 1) => Math.max(...l.map((x) => x[i]));
    let learned: [number, number] | null = null;
    if (conf.cylinder.length) learned = [top(conf.cylinder, 0), top(conf.cylinder, 1)];
    else if (conf.cone.length) learned = [top(conf.cone, 0) / 1.9, top(conf.cone, 1) / 3];
    else if (conf.torus.length) learned = [top(conf.torus, 0) / 1.9, top(conf.torus, 1) / 1.2];
    if (learned) this.learnedLimits(learned[0], learned[1]);
    if (this.userTol === undefined) this.tightenTol(first);
    // Pass 2: keep the pass-1 regions that satisfy the learned limits, then fill the rest.
    free = new Uint8Array(this.np).fill(1);
    let kept: Scored[] = [];
    if (learned) {
      for (const [r] of first) {
        let ok = true;
        for (const p of r.patches)
          if (!this.fits(r.prim, r.sign, p)) {
            ok = false;
            break;
          }
        if (ok && this.plausible(r.prim, r.patches, 3)) {
          kept.push([r, 0, 0]);
          for (const p of r.patches) free[p] = 0;
        }
      }
    } else {
      kept = [...first];
      for (const [r] of first) for (const p of r.patches) free[p] = 0;
    }
    // Seeds that found nothing in pass 1 and whose surroundings were untouched stay skipped.
    const touched = new Uint8Array(this.np);
    for (const [r] of first)
      for (const p of r.patches) {
        touched[p] = 1;
        for (const nb of this.padj[p].keys()) touched[nb] = 1;
      }
    const skip = new Uint8Array(this.np);
    for (let p = 0; p < this.np; p++) skip[p] = failed1[p] && !touched[p] ? 1 : 0;
    emit("segment_pass2", "Fitting remaining curved surface patches");
    this.curvedPass(3, free, kept, skip, null, (count, total) => emit("segment_pass2", `Fitting remaining patches: ${count} of ${total} search sites reviewed`));
    let regions = kept.map(([r]) => r);
    for (let p = 0; p < this.np; p++)
      if (free[p]) {
        const pr = fitPlane(this.points(this.pverts[p]));
        regions.push(new Region("plane", pr, [p], Math.sign(dot(pr.n, this.pnormal[p])) || 1));
      }
    emit("segment_cleanup", `Merging and checking ${regions.length} surface regions`);
    this.check();
    regions = this.mergeSame(regions);
    regions = this.absorbSmall(regions);
    regions = this.rejectUntangent(regions);
    regions = this.absorbSlivers(regions);
    regions = this.absorbWedges(regions);
    for (const r of regions) r.tris = this.trisOf(r.patches);
    this.regions = regions;
    return regions;
  }

  /** The triangles of a set of patches. */
  trisOf(patches: Iterable<number>): Int32Array {
    const out: number[] = [];
    for (const p of patches) for (const t of this.ptris[p]) out.push(t);
    return Int32Array.from(out);
  }

  // ------------------------------------------------------------ cleanup
  regionOfPatch(regions: Region[]): Int32Array {
    const rop = new Int32Array(this.np).fill(-1);
    regions.forEach((r, i) => {
      for (const p of r.patches) rop[p] = i;
    });
    return rop;
  }

  /** Neighbouring regions that sit on the same surface become one. */
  private mergeSame(regions0: Region[]): Region[] {
    let regions = regions0;
    for (;;) {
      this.check();
      const rop = this.regionOfPatch(regions);
      const parent = regions.map((_, i) => i);
      const planar = new Map<number, Set<number>>();
      regions.forEach((r, i) => r.kind === "plane" && planar.set(i, r.patches));
      const find = (i: number): number => {
        while (parent[i] !== i) {
          parent[i] = parent[parent[i]];
          i = parent[i];
        }
        return i;
      };
      for (let i = 0; i < regions.length; i++) {
        const r = regions[i];
        for (const p of r.patches)
          for (const nb of this.padj[p].keys()) {
            const j = rop[nb];
            if (j <= i || find(i) === find(j)) continue;
            const rj = regions[j];
            if (rj.kind !== r.kind) continue;
            if (r.prim instanceof Plane && rj.prim instanceof Plane) {
              // A fitted plane's normal points either way: the outward normals are compared, and the whole group
              // proposed is fitted (a skinny triangle's own plane, carried further, is not to be trusted). Both the
              // angle and the distance are kept within their limits.
              if (r.sign * rj.sign * dot(r.prim.n, rj.prim.n) < Math.cos(this.aFlat)) continue;
              const left = find(i);
              const right = find(j);
              const patches = new Set([...planar.get(left)!, ...planar.get(right)!]);
              const pts = this.regionPoints(patches);
              if (fitPlane(pts).maxDist(pts) < this.tol) {
                parent[right] = left;
                planar.set(left, patches);
                planar.delete(right);
              }
              continue;
            }
            if (rj.sign * r.sign < 0) continue;
            if (r.prim.maxDist(this.regionPoints(rj.patches)) < this.tol && rj.prim.maxDist(this.regionPoints(r.patches)) < this.tol) parent[find(j)] = find(i);
          }
      }
      const groups = new Map<number, number[]>();
      for (let i = 0; i < regions.length; i++) {
        const root = find(i);
        const g = groups.get(root);
        if (g) g.push(i);
        else groups.set(root, [i]);
      }
      if (groups.size === regions.length) return regions;
      const next: Region[] = [];
      for (const [root, idx] of groups) {
        if (idx.length === 1) {
          next.push(regions[idx[0]]);
          continue;
        }
        const pats = new Set<number>();
        for (const i of idx) for (const p of regions[i].patches) pats.add(p);
        const prim = refit(regions[root].prim, this.regionPoints(pats)) ?? regions[root].prim;
        next.push(new Region(regions[root].kind, prim, pats, this.orientation(prim, pats)));
      }
      regions = next;
    }
  }

  /**
   * A few strips that happen to lie on a cylinder may just be flat faces (a chamfer, a flat, a chamfer: any
   * symmetric trapezoid profile is concyclic). A real fillet meets the faces beside it tangentially, so the turn
   * onto them is about half its own facet step - not a full step.
   */
  private rejectUntangent(regions: Region[]): Region[] {
    const rop = this.regionOfPatch(regions);
    const { m } = this;
    const out: Region[] = [];
    for (const r of regions) {
      if (!(r.prim instanceof Cylinder) || r.patches.size > 4) {
        out.push(r);
        continue;
      }
      const pts = r.patches;
      let inner = 0;
      for (const p of pts) for (const [q, [ang]] of this.padj[p]) if (pts.has(q)) inner = Math.max(inner, ang);
      const turns: number[] = [];
      for (let k = 0; k < m.adj.length; k++) {
        const pa = this.patchOfTri[m.adj[k][0]];
        const pb = this.patchOfTri[m.adj[k][1]];
        if (pts.has(pa) === pts.has(pb)) continue;
        const ev = unit(sub(this.V[m.adjEdges[k][1]], this.V[m.adjEdges[k][0]]));
        // Not along the axis: an end, not a side.
        if (Math.abs(dot(ev, r.prim.a)) < 0.95) continue;
        const [p, q] = pts.has(pa) ? [pa, pb] : [pb, pa];
        if (regions[rop[q]].kind !== "plane") continue;
        turns.push(this.padj[p].get(q)![0]);
      }
      if (inner > 0 && turns.length && Math.min(...turns) > 0.75 * inner) {
        // Flat faces after all.
        for (const p of pts) {
          const pr = fitPlane(this.points(this.pverts[p]));
          out.push(new Region("plane", pr, [p], Math.sign(dot(pr.n, this.pnormal[p])) || 1));
        }
      } else out.push(r);
    }
    return out;
  }

  /**
   * A small curved region that lies entirely on a much bigger neighbour's surface belongs to it (one ring of a
   * coarse torus is exactly a cone, but it is still part of the torus).
   */
  private absorbSmall(regions0: Region[]): Region[] {
    let regions = regions0;
    const loose = Math.cos(2 * Math.acos(Math.min(1, this.cosNorm)));
    for (let round = 0; round < 3; round++) {
      const rop = this.regionOfPatch(regions);
      let moved = false;
      for (let i = 0; i < regions.length; i++) {
        const r = regions[i];
        if (r.kind === "plane" || !r.patches.size || r.patches.size > 8) continue;
        const cands = new Set<number>();
        for (const p of r.patches) for (const q of this.padj[p].keys()) if (rop[q] !== i) cands.add(rop[q]);
        for (const j of [...cands].sort((a, b) => regions[b].patches.size - regions[a].patches.size || a - b)) {
          const rj = regions[j];
          if (rj.kind === "plane" || rj.patches.size < 2 * r.patches.size || rj.kind === r.kind) continue;
          let all = true;
          for (const p of r.patches)
            if (!this.fits(rj.prim, rj.sign, p, 2 * this.tol, loose)) {
              all = false;
              break;
            }
          if (!all) continue;
          for (const p of r.patches) rj.patches.add(p);
          r.patches = new Set();
          const pts = this.regionPoints(rj.patches);
          const next = refit(rj.prim, pts);
          if (next && next.maxDist(pts) <= 2 * this.tol) rj.prim = next;
          moved = true;
          break;
        }
      }
      regions = regions.filter((r) => r.patches.size);
      if (!moved) break;
    }
    return regions;
  }

  /** A small skewed triangle lying exactly on the surface: its tilt may reach the surface's turn across it. */
  private sliverFits(prim: Prim, sign: number, p: number): boolean {
    const P = this.points(this.pverts[p]);
    if (prim.maxDist(P) > 2 * this.tol) return false;
    const Nv = prim.normal(P);
    let least = 1;
    for (let i = 0; i < Nv.length; i++) for (let j = i; j < Nv.length; j++) least = Math.min(least, dot(Nv[i], Nv[j]));
    const spread = Math.acos(clamp(least, -1, 1));
    if (spread > this.maxSpread) return false;
    const mean: V3 = [0, 0, 0];
    for (const n of Nv) (mean[0] += n[0] * sign), (mean[1] += n[1] * sign), (mean[2] += n[2] * sign);
    const c = dot(unit(mean), this.pnormal[p]);
    return this.pneedle[p] || c >= Math.cos(spread + rad(2));
  }

  /**
   * At a sphere's pole an export's triangles run in long narrow fans, each flat to within the tolerance along a whole
   * arc: a flat face by itself, or a sphere of its own badly fitted. One whose corners all lie on the big sphere (or
   * torus) beside it and that stands off it no further than that one's own facets do is part of it. (Not in the
   * original, which hands such places to its smooth surfaces: a rounded corner was a true sphere with a patch in it.
   * A flat cut on a ball has its corners on the ball too - and its middle far below.)
   */
  private absorbWedges(regions0: Region[]): Region[] {
    let regions = regions0;
    const size = (r: Region) => [...r.patches].reduce((n, p) => n + this.ptris[p].length, 0);
    const sags = new Map<Region, number>();
    for (let round = 0; round < 50; round++) {
      this.check();
      const rop = this.regionOfPatch(regions);
      const sizes = regions.map(size);
      let moved = false;
      for (let i = 0; i < regions.length; i++) {
        const r = regions[i];
        if (!r.patches.size || !(r.kind === "sphere" || (r.kind === "plane" && r.patches.size === 1))) continue;
        const near = new Set<number>();
        for (const p of r.patches) for (const q of this.padj[p].keys()) near.add(rop[q]);
        for (const j of [...near].sort((a, b) => sizes[b] - sizes[a] || a - b)) {
          const to = regions[j];
          if (j === i || !to.patches.size || !(to.kind === "sphere" || to.kind === "torus") || sizes[j] < 2 * sizes[i]) continue;
          if (r.kind === "sphere" && r.sign !== to.sign) continue;
          let sag = sags.get(to);
          if (sag === undefined) sags.set(to, (sag = this.regionStats(to.prim, to.patches)[1]));
          if (to.prim.maxDist(this.regionPoints(r.patches)) > this.tol || this.regionStats(to.prim, r.patches)[1] > sag * 1.05) continue;
          // (A sphere's own facets were held to its normals as it was found, the needles among them let off: only which
          // way it faces, above.)
          let along = true;
          for (const p of r.patches) if (r.kind === "plane" && dot(to.prim.normal1(this.pcent[p]), this.pnormal[p]) * to.sign < this.cosNorm) along = false;
          if (!along) continue;
          for (const p of r.patches) to.patches.add(p);
          r.patches = new Set();
          moved = true;
          break;
        }
      }
      regions = regions.filter((r) => r.patches.size);
      if (!moved) return regions;
    }
    return regions;
  }

  /** Small planar leftovers that actually lie on a neighbouring curved surface. */
  private absorbSlivers(regions0: Region[]): Region[] {
    let regions = regions0;
    const loose = Math.cos(2 * Math.acos(Math.min(1, this.cosNorm)));
    for (let round = 0; round < 3; round++) {
      const rop = this.regionOfPatch(regions);
      let moved = false;
      for (const r of regions) {
        if (r.kind !== "plane" || r.patches.size !== 1) continue;
        const p = r.patches.values().next().value as number;
        for (const nb of this.padj[p].keys()) {
          const rj = regions[rop[nb]];
          if (rj.kind === "plane" || !rj.patches.size) continue;
          const ra = [...rj.patches].map((q) => this.parea[q]);
          const sum = ra.reduce((a, b) => a + b, 0);
          if (this.parea[p] > 0.25 * sum || this.parea[p] > 8 * median(ra)) continue;
          if (this.fits(rj.prim, rj.sign, p, 2 * this.tol, loose) || (this.parea[p] < 0.02 * sum && this.sliverFits(rj.prim, rj.sign, p))) {
            rj.patches.add(p);
            r.patches = new Set();
            moved = true;
            break;
          }
        }
      }
      regions = regions.filter((r) => r.patches.size);
      if (!moved) return regions;
    }
    return regions;
  }
}

/** The narrowest in-plane extent of a flat set of points (rotating calipers on its hull). */
function minWidth(P: V3[], n: V3): number {
  const [e1, e2] = perpBasis(n);
  const uv = P.map((p): [number, number] => [dot(p, e1), dot(p, e2)]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (uv.length < 3) return 0;
  const turn = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (pts: [number, number][]) => {
    const h: [number, number][] = [];
    for (const p of pts) {
      while (h.length >= 2 && turn(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop();
      h.push(p);
    }
    h.pop();
    return h;
  };
  const hull = [...half(uv), ...half([...uv].reverse())];
  if (hull.length < 3) return 0;
  let best = Infinity;
  for (let k = 0; k < hull.length; k++) {
    const a = hull[k];
    const b = hull[(k + 1) % hull.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-12) continue;
    const nx = -(b[1] - a[1]) / L;
    const ny = (b[0] - a[0]) / L;
    let lo = Infinity;
    let hi = -Infinity;
    for (const h of hull) {
      const pr = (h[0] - a[0]) * nx + (h[1] - a[1]) * ny;
      lo = Math.min(lo, pr);
      hi = Math.max(hi, pr);
    }
    best = Math.min(best, hi - lo);
  }
  return Number.isFinite(best) ? best : 0;
}

/** Marks the flat regions that are really leftover facets of a curved surface that could not be fitted. */
export function flagUnresolved(seg: Segmenter, regions: Region[]): Region[] {
  const rop = seg.regionOfPatch(regions);
  const thr = 1.5 * median(Array.from(seg.m.edgeLengths));
  const width = new Map<number, number>();
  const w = (i: number): number => {
    let v = width.get(i);
    if (v === undefined) {
      const r = regions[i];
      v = minWidth(seg.regionPoints(r.patches), (r.prim as Plane).n);
      width.set(i, v);
    }
    return v;
  };
  // A leftover facet of a curved face turns onto its neighbours by about one facet step of this file; a strip that
  // turns much more sharply is a chamfer or some such flat face in its own right.
  const bend = seg.estStep ? Math.min(seg.aBend, 2.0 * seg.estStep) : seg.aBend;
  regions.forEach((r, i) => {
    r.unresolved = false;
    if (r.kind !== "plane" || r.patches.size !== 1) return;
    const p = r.patches.values().next().value as number;
    const nbs = new Set<number>();
    for (const [q, [ang]] of seg.padj[p]) if (seg.aFlat < ang && ang <= bend && regions[rop[q]].kind === "plane") nbs.add(rop[q]);
    if (!nbs.size) return;
    const nw = median([...nbs].map(w));
    r.unresolved = w(i) < thr || w(i) < 3 * nw;
  });
  return regions;
}

/** Kept for what builds on the split: is this surface one of revolution? */
export const isRevolution = (p: Prim): p is Rev => p instanceof Rev;
