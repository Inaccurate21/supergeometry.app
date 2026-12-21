// Threads in a mesh: found, and taken out so that Mesh to Solid makes a plain round shank of them and the app's own
// Thread step cuts them again - a true, editable thread instead of tens of thousands of little flat faces.
//
// Own code (not from mesh2cad: its thread recovery is not under an open licence). The idea: a thread's flanks are
// a helicoid, a surface a screw motion slides along itself. Every normal line of such a surface belongs to one
// linear line complex - the same fit that finds an axis of revolution for the solid builder, with a pitch that is
// zero for a surface of revolution and lead / 2π for a helicoid (positive: right-handed). Small patches of the mesh
// are fitted so; the patches that agree on an axis and a pitch are a thread. Its pitch is refined by how well the
// mesh's radius repeats along the helix, its extent and diameters measured from its flanks.
//
// Taken out (outside threads on a solid shank only): the mesh is cut across the axis where the thread ends - a plain
// round section beyond it, a shoulder square to the axis, or the shank's free end - the threaded part dropped and
// each opening closed flat. What is left is made a solid as usual, and a plain cylinder put in the thread's place.

import { cross, dot, eighSym, norm, pinvSym3, sub, unit, type V3 } from "./linalg";
import type { Mesh } from "./mesh";
import { sizesFor } from "../kernel/threads";

export interface Thread {
  /** A point of the axis and its direction (unit). Lengths along the axis are measured from o. */
  o: V3;
  a: V3;
  /** Crest to crest, mm (one start). */
  pitch: number;
  left: boolean;
  /** In a hole (material outside) rather than on a shank. */
  inside: boolean;
  /** The radii of its roots and crests (inside: its crests are at rMin). */
  rMin: number;
  rMax: number;
  /** Where its flanks are along the axis. */
  z0: number;
  z1: number;
  /** How well the mesh repeats along the helix: 1 is perfectly. */
  score: number;
  /** A standard size it matches ("M10", "1/4-20 UNC"), if any; its pitch is then the standard's. */
  spec?: string;
}

/** A thread taken out of the mesh: the rest of the mesh, closed, and the cylinder to put in its place. */
export interface ThreadCut {
  thread: Thread;
  /** Where the cylinder starts (on the axis), its direction and length, its radius. */
  base: V3;
  dir: V3;
  length: number;
  r: number;
}

type Fit = { a: V3; o: V3; h: number; l0: number; l1: number };

/** The linear line complex best holding the normal lines of these triangles (area-weighted). */
function complexFit(m: Mesh, idx: ArrayLike<number>): Fit | null {
  const M = Array.from({ length: 6 }, () => new Array<number>(6).fill(0));
  let W = 0;
  for (let k = 0; k < idx.length; k++) {
    const i = idx[k];
    const n = m.normals[i];
    const mo = cross(m.centers[i], n);
    const L = [mo[0], mo[1], mo[2], n[0], n[1], n[2]];
    const w = m.areas[i];
    W += w;
    for (let p = 0; p < 6; p++) for (let q = p; q < 6; q++) M[p][q] += w * L[p] * L[q];
  }
  if (!(W > 0)) return null;
  for (let p = 0; p < 6; p++) for (let q = 0; q < p; q++) M[p][q] = M[q][p];
  const blk = (r0: number, c0: number) => [0, 1, 2].map((i) => [0, 1, 2].map((j) => M[r0 + i][c0 + j]));
  const A = blk(0, 0);
  const B = blk(0, 3);
  const CI = pinvSym3(blk(3, 3), 1e-12);
  const mul = (X: number[][], Y: number[][]) => X.map((row) => [0, 1, 2].map((j) => row[0] * Y[0][j] + row[1] * Y[1][j] + row[2] * Y[2][j]));
  const T = (X: number[][]) => [0, 1, 2].map((i) => [0, 1, 2].map((j) => X[j][i]));
  const BCB = mul(mul(B, CI), T(B));
  const S = A.map((row, i) => row.map((v, j) => v - BCB[i][j]));
  const e = eighSym(S.map((row, i) => row.map((v, j) => (v + S[j][i]) / 2)));
  const c: V3 = [e.vectors[0][0], e.vectors[0][1], e.vectors[0][2]];
  const nc = norm(c);
  if (!(nc > 1e-12)) return null;
  const a: V3 = [c[0] / nc, c[1] / nc, c[2] / nc];
  const Bta = [0, 1, 2].map((i) => B[0][i] * a[0] + B[1][i] * a[1] + B[2][i] * a[2]);
  const cbar: V3 = [0, 1, 2].map((i) => -(CI[i][0] * Bta[0] + CI[i][1] * Bta[1] + CI[i][2] * Bta[2])) as V3;
  const h = dot(a, cbar);
  const mo: V3 = [cbar[0] - h * a[0], cbar[1] - h * a[1], cbar[2] - h * a[2]];
  const o = cross(a, mo);
  if (!o.every(Number.isFinite) || !Number.isFinite(h)) return null;
  return { a, o, h, l0: e.values[0] / W, l1: e.values[1] / W };
}

/** Distance from p to the axis, and how far along it. */
const cyl = (p: V3, o: V3, a: V3): { z: number; rho: number; rad: V3 } => {
  const d = sub(p, o);
  const z = dot(d, a);
  const rad: V3 = [d[0] - z * a[0], d[1] - z * a[1], d[2] - z * a[2]];
  return { z, rho: norm(rad), rad };
};

/** A small fixed-seed random number source (the same mesh finds the same threads every time). */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How well the radius repeats along the helix of lead 2π·h round this axis: 1 - (spread in each phase / spread). */
function phaseScore(P: { z: number; rho: number; th: number }[], h: number, bins = 48): number {
  const L = 2 * Math.PI * Math.abs(h);
  if (!(L > 0)) return 0;
  const s = new Float64Array(bins);
  const s2 = new Float64Array(bins);
  const n = new Float64Array(bins);
  let t = 0;
  let t2 = 0;
  for (const p of P) {
    let ph = (p.z - h * p.th) / L;
    ph -= Math.floor(ph);
    const b = Math.min(bins - 1, Math.floor(ph * bins));
    s[b] += p.rho;
    s2[b] += p.rho * p.rho;
    n[b]++;
    t += p.rho;
    t2 += p.rho * p.rho;
  }
  const tot = t2 - (t * t) / P.length;
  if (!(tot > 0)) return 0;
  let within = 0;
  for (let b = 0; b < bins; b++) if (n[b]) within += s2[b] - (s[b] * s[b]) / n[b];
  return 1 - within / tot;
}

/** The threads of a closed mesh (none: an empty list). */
export function findThreads(m: Mesh, cancelled?: () => boolean): Thread[] {
  const nT = m.F.length;
  if (nT < 400) return [];
  const nb: number[][] = Array.from({ length: nT }, () => []);
  for (const [x, y] of m.adj) {
    nb[x].push(y);
    nb[y].push(x);
  }
  const grow = (s: number, k: number): number[] => {
    const seen = new Set([s]);
    const q = [s];
    for (let h = 0; h < q.length && seen.size < k; h++)
      for (const u of nb[q[h]])
        if (!seen.has(u)) {
          seen.add(u);
          q.push(u);
        }
    return [...seen];
  };
  const rand = rng(12345);
  const patch = Math.min(300, Math.max(60, Math.floor(nT / 20)));
  // Patches of the mesh fitted: those that are pieces of a helicoid (one clear complex, a pitch, flanks).
  const found: (Fit & { r: number; tris: number[] })[] = [];
  const tries = Math.min(160, Math.max(40, Math.floor(nT / 300)));
  for (let k = 0; k < tries; k++) {
    if (cancelled?.()) return [];
    const tris = grow(Math.floor(rand() * nT), patch);
    if (tris.length < patch / 2) continue;
    const f = complexFit(m, tris);
    if (!f || !(f.l0 < 0.01 * f.l1)) continue;
    let r = 0;
    let flank = 0;
    let area = 0;
    for (const t of tris) {
      r += cyl(m.centers[t], f.o, f.a).rho * m.areas[t];
      flank += Math.abs(dot(m.normals[t], f.a)) * m.areas[t];
      area += m.areas[t];
    }
    r /= area;
    const lead = 2 * Math.PI * Math.abs(f.h);
    // A lead of a fifth of a millimetre at least, at most the shank's own diameter; flanks slanted to the axis.
    if (!(lead >= 0.18 && lead <= 2 * r && flank / area > 0.2)) continue;
    found.push({ ...f, r, tris });
  }
  // The patches that agree: one axis, one pitch.
  const groups: (typeof found)[] = [];
  for (const f of found) {
    const g = groups.find((g) => {
      const q = g[0];
      const al = Math.abs(dot(q.a, f.a));
      const off = norm(cross(sub(f.o, q.o), q.a));
      return al > Math.cos((3 * Math.PI) / 180) && off < 0.1 * q.r && Math.abs(Math.abs(f.h) - Math.abs(q.h)) < 0.1 * Math.abs(q.h) && Math.sign(f.h) === Math.sign(q.h);
    });
    if (g) g.push(f);
    else groups.push([f]);
  }
  const out: Thread[] = [];
  for (const g of groups.sort((x, y) => y.length - x.length)) {
    if (g.length < 3) continue;
    // One fit of all the agreeing patches.
    const all = new Set<number>();
    for (const f of g) for (const t of f.tris) all.add(t);
    const fit = complexFit(m, [...all]);
    if (!fit) continue;
    const { a, o } = fit;
    // The flanks: every triangle of the mesh whose normal line the screw motion holds, slanted to the axis.
    const resid = (t: number) => {
      const c = cyl(m.centers[t], o, a);
      const n = m.normals[t];
      return Math.abs(dot(n, cross(a, c.rad)) + fit.h * dot(n, a)) / Math.max(c.rho, 1e-9);
    };
    // (Not a face round the axis - a hole's countersink, a chamfer - that the screw's lead is too fine to tell apart
    // from a flank: those the plain turn round the axis holds better.)
    const round = (t: number) => Math.abs(dot(m.normals[t], cross(a, cyl(m.centers[t], o, a).rad))) / Math.max(cyl(m.centers[t], o, a).rho, 1e-9);
    const rs = [...all].map(resid).sort((x, y) => x - y);
    const tolE = Math.min(0.05, Math.max(0.004, 3 * rs[Math.floor(0.9 * (rs.length - 1))]));
    const flanks: number[] = [];
    for (let t = 0; t < nT; t++) {
      const na = Math.abs(dot(m.normals[t], a));
      if (na > 0.2 && na < 0.95 && resid(t) < tolE && resid(t) < round(t)) flanks.push(t);
    }
    if (flanks.length < 50) continue;
    // The flanks round this axis, in one run along it (gaps under a pitch and a half).
    const lead0 = 2 * Math.PI * Math.abs(fit.h);
    const zs = flanks.map((t) => cyl(m.centers[t], o, a).z).sort((x, y) => x - y);
    let best: [number, number] = [0, 0];
    let start = 0;
    for (let i = 1; i <= zs.length; i++)
      if (i === zs.length || zs[i] - zs[i - 1] > 1.5 * lead0) {
        if (i - start > best[1] - best[0]) best = [start, i];
        start = i;
      }
    const z0 = zs[best[0]];
    const z1 = zs[best[1] - 1];
    const run = flanks.filter((t) => {
      const z = cyl(m.centers[t], o, a).z;
      return z >= z0 - 1e-9 && z <= z1 + 1e-9;
    });
    // Its points: the flanks' corners (and their phase round the axis).
    const [ex, ey] = basisOf(a);
    const vset = new Set<number>();
    for (const t of run) for (const v of m.F[t]) vset.add(v);
    const P = [...vset].map((v) => {
      const c = cyl(m.V[v], o, a);
      return { z: c.z, rho: c.rho, th: Math.atan2(dot(c.rad, ey), dot(c.rad, ex)) };
    });
    const rhos = P.map((p) => p.rho).sort((x, y) => x - y);
    const rMin = rhos[Math.floor(0.01 * (rhos.length - 1))];
    const rMax = rhos[Math.floor(0.99 * (rhos.length - 1))];
    // The pitch refined: the one the radius repeats best along (a search, then a narrowing).
    const sub2 = P.length > 6000 ? P.filter((_, i) => i % Math.ceil(P.length / 6000) === 0) : P;
    const sg = Math.sign(fit.h);
    let hb = fit.h;
    let sb = -1;
    for (let i = -30; i <= 30; i++) {
      const h = fit.h * (1 + i / 200);
      const s = phaseScore(sub2, h);
      if (s > sb) [sb, hb] = [s, h];
    }
    let lo = hb * (1 - 1 / 200);
    let hi = hb * (1 + 1 / 200);
    for (let i = 0; i < 40; i++) {
      const m1 = lo + (hi - lo) * 0.382;
      const m2 = lo + (hi - lo) * 0.618;
      if (phaseScore(sub2, m1) > phaseScore(sub2, m2)) hi = m2;
      else lo = m1;
    }
    hb = (lo + hi) / 2;
    const score = phaseScore(P, hb);
    let pitch = 2 * Math.PI * Math.abs(hb);
    const depth = rMax - rMin;
    if (!(score > 0.85 && (z1 - z0) / pitch >= 1.5 && depth > 0.25 * pitch && depth < 1.0 * pitch && pitch >= 0.2)) continue;
    // Which side the material is on: an outside thread's flanks face away from the axis.
    let side = 0;
    for (const t of run) side += dot(m.normals[t], unit(cyl(m.centers[t], o, a).rad)) * m.areas[t];
    const inside = side < 0;
    // A standard size it matches: its pitch is then the standard's.
    const std = sizesFor(inside ? 2 * rMin : 2 * rMax, inside).find((s) => Math.abs(s.pitch - pitch) < 0.03 * pitch);
    if (std) pitch = std.pitch;
    // (An axis within a hair of one of the model's own: that one.)
    const k = [0, 1, 2].find((i) => Math.abs(a[i]) > Math.cos(2e-4));
    if (k !== undefined) {
      const s0 = Math.sign(a[k]);
      a[0] = a[1] = a[2] = 0;
      a[k] = s0;
    }
    const t: Thread = { o, a, pitch, left: sg < 0, inside, rMin, rMax, z0, z1, score, ...(std ? { spec: std.name } : {}) };
    // (The same thread found twice: once is enough.)
    if (out.some((u) => Math.abs(dot(u.a, a)) > 0.999 && norm(cross(sub(u.o, o), a)) < 0.1 * rMax && u.z0 < z1 && z0 < u.z1)) continue;
    out.push(t);
  }
  return out;
}

/** Two directions square to a and to each other. */
function basisOf(a: V3): [V3, V3] {
  const t: V3 = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const x = unit(cross(a, t));
  return [x, cross(a, x)];
}

/**
 * The mesh with an outside thread taken out (`tris`, nine numbers a triangle, closed), and the cylinder to put in its
 * place - or why it can't be: a thread in a hole, a hollow shank, nowhere clean to cut.
 */
export function cutThread(m: Mesh, t: Thread): { tris: Float64Array; cut: ThreadCut } | { why: string } {
  if (t.inside) return { why: "a thread in a hole" };
  const { o, a } = t;
  const L = t.pitch;
  const depth = t.rMax - t.rMin;
  const nV = m.V.length;
  const Z = new Float64Array(nV);
  const R = new Float64Array(nV);
  for (let v = 0; v < nV; v++) {
    const c = cyl(m.V[v], o, a);
    Z[v] = c.z;
    R[v] = c.rho;
  }
  const zSpan = (f: [number, number, number]) => [Math.min(Z[f[0]], Z[f[1]], Z[f[2]]), Math.max(Z[f[0]], Z[f[1]], Z[f[2]])];
  // (A mesh's points are single precision as STL keeps them: a plane's points lie on it to some 1e-5 of the size.)
  const eps = 1e-5 * m.diag;
  // Where to cut beyond each end of the thread: a plain round section, a shoulder square to the axis, or the end.
  type End = { z: number; kind: "round" | "shoulder" | "free"; r?: number };
  const endAt = (dir: 1 | -1): End | null => {
    const from = dir > 0 ? t.z1 : t.z0;
    // The free end: no mesh beyond (round the axis, within the thread's reach).
    let far = from;
    for (let v = 0; v < nV; v++) if ((Z[v] - from) * dir > 0 && R[v] <= t.rMax + depth) far = dir > 0 ? Math.max(far, Z[v]) : Math.min(far, Z[v]);
    // A shoulder: triangles square to the axis, out past the crests, beyond the thread and within a few pitches.
    let shoulder: number | null = null;
    for (let i = 0; i < m.F.length; i++) {
      const na = dot(m.normals[i], a);
      if (Math.abs(na) < 0.9995) continue;
      const f = m.F[i];
      const z = Z[f[0]];
      if ((z - from) * dir < -0.25 * L || (z - from) * dir > 4 * L) continue;
      // (Facing the thread: the face the shank stands on.)
      if (na * dir > 0) continue;
      if (Math.max(R[f[0]], R[f[1]], R[f[2]]) < t.rMax + 0.5 * depth) continue;
      if (shoulder === null || (z - shoulder) * dir < 0) shoulder = z;
    }
    // A plain round section: every triangle across the plane on one cylinder, square to the plane.
    const step = L / 8;
    for (let k = 1; k <= 40; k++) {
      const zc = from + dir * k * step;
      if (shoulder !== null && (zc - shoulder) * dir >= -eps) break;
      if ((zc - far) * dir >= -eps) break;
      const across: number[] = [];
      for (let i = 0; i < m.F.length; i++) {
        const [lo, hi] = zSpan(m.F[i]);
        if (lo < zc - eps && hi > zc + eps) across.push(i);
      }
      if (!across.length) break;
      const rs = across.flatMap((i) => m.F[i].map((v) => R[v]));
      const rc = rs.reduce((s, x) => s + x, 0) / rs.length;
      const round = across.every((i) => Math.abs(dot(m.normals[i], a)) < 0.02) && rs.every((x) => Math.abs(x - rc) < Math.max(0.02 * depth, 1e-3 * rc));
      if (round && rc > t.rMax - 0.3 * depth && rc < t.rMax + 0.3 * depth) return { z: zc, kind: "round", r: rc };
    }
    if (shoulder !== null) return { z: shoulder, kind: "shoulder" };
    if (Math.abs(far - from) < 2 * L) return { z: far, kind: "free" };
    return null;
  };
  const lo = endAt(-1);
  const hi = endAt(1);
  if (!lo || !hi) return { why: "nowhere clean to cut the thread off" };
  if (lo.kind === "free" && hi.kind === "free") return { why: "the whole part is the thread" };
  // What goes: every triangle between the cuts - all of it round the axis within the crests (a solid shank), none of
  // it facing in (a bore).
  // (A free end: everything out to it goes, the end face too.)
  const loZ = lo.kind === "free" ? lo.z - 3 * eps : lo.z;
  const hiZ = hi.kind === "free" ? hi.z + 3 * eps : hi.z;
  const inZone = (z: number) => z > loZ + eps && z < hiZ - eps;
  for (let i = 0; i < m.F.length; i++) {
    const f = m.F[i];
    const cz = (Z[f[0]] + Z[f[1]] + Z[f[2]]) / 3;
    if (!inZone(cz)) continue;
    const cr = cyl(m.centers[i], o, a);
    if (cr.rho > t.rMax + 0.3 * depth) return { why: "more than the thread round its shank" };
    if (cr.rho < t.rMin - 0.5 * depth && Math.abs(dot(m.normals[i], a)) < 0.9) return { why: "a hollow shank" };
  }
  // The cut: triangles across a round section's plane are split, the outer piece kept; at a shoulder or a free end
  // nothing crosses (or everything beyond goes).
  const P: V3[] = m.V.map((p) => [p[0], p[1], p[2]]);
  const out: number[][] = [];
  const onEdge = new Map<string, number>();
  const cutPoint = (u: number, v: number, zc: number): number => {
    const key = u < v ? `${u},${v},${zc}` : `${v},${u},${zc}`;
    let w = onEdge.get(key);
    if (w === undefined) {
      const s = (zc - Z[u]) / (Z[v] - Z[u]);
      const p = m.V[u];
      const q = m.V[v];
      w = P.length;
      P.push([p[0] + s * (q[0] - p[0]), p[1] + s * (q[1] - p[1]), p[2] + s * (q[2] - p[2])]);
      onEdge.set(key, w);
    }
    return w;
  };
  // Keeps the part of a triangle on the kept side of the plane z = zc (keep: z < zc when dir < 0... as `keep` says).
  const clip = (f: number[], zc: number, keep: (z: number) => boolean): number[][] => {
    const poly: number[] = [];
    const zOf = (v: number) => (v < nV ? Z[v] : dot(sub(P[v], o), a));
    for (let k = 0; k < f.length; k++) {
      const u = f[k];
      const v = f[(k + 1) % f.length];
      const ku = keep(zOf(u));
      const kv = keep(zOf(v));
      if (ku) poly.push(u);
      if (ku !== kv) poly.push(cutPoint(u, v, zc));
    }
    const tri: number[][] = [];
    for (let k = 1; k + 1 < poly.length; k++) tri.push([poly[0], poly[k], poly[k + 1]]);
    return tri;
  };
  for (let i = 0; i < m.F.length; i++) {
    const f = m.F[i];
    const [zl, zh] = zSpan(f);
    if (zh <= loZ + eps || zl >= hiZ - eps) {
      out.push(f);
      continue;
    }
    if (lo.kind === "round" && zl < lo.z - eps) {
      out.push(...clip(f, lo.z, (z) => z <= lo.z));
      continue;
    }
    if (hi.kind === "round" && zh > hi.z + eps) {
      out.push(...clip(f, hi.z, (z) => z >= hi.z));
      continue;
    }
    // In the zone (or across a shoulder or the free end): it goes. (Across a shoulder: nothing should be.)
    if ((lo.kind === "shoulder" && zl < lo.z - eps) || (hi.kind === "shoulder" && zh > hi.z + eps)) {
      return { why: "the shoulder is not square" };
    }
  }
  // The openings closed: each loop of open edges fanned to the axis in its plane.
  const half = new Map<string, number>();
  for (const f of out) for (let k = 0; k < 3; k++) half.set(`${f[k]},${f[(k + 1) % 3]}`, 1);
  const next = new Map<number, number>();
  for (const f of out)
    for (let k = 0; k < 3; k++) {
      const u = f[k];
      const v = f[(k + 1) % 3];
      if (!half.has(`${v},${u}`)) {
        if (next.has(u)) return { why: "the cut is not clean" };
        next.set(u, v);
      }
    }
  const seen = new Set<number>();
  for (const s of next.keys()) {
    if (seen.has(s)) continue;
    const loop: number[] = [];
    let u = s;
    while (!seen.has(u)) {
      seen.add(u);
      loop.push(u);
      const v = next.get(u);
      if (v === undefined) return { why: "the cut is not clean" };
      u = v;
    }
    if (u !== s) return { why: "the cut is not clean" };
    const zc = loop.reduce((acc, v) => acc + dot(sub(P[v], o), a), 0) / loop.length;
    const c = P.length;
    P.push([o[0] + zc * a[0], o[1] + zc * a[1], o[2] + zc * a[2]]);
    for (let k = 0; k < loop.length; k++) out.push([loop[(k + 1) % loop.length], loop[k], c]);
  }
  if (!next.size) return { why: "the cut is not clean" };
  const tris = new Float64Array(out.length * 9);
  out.forEach((f, i) => f.forEach((v, k) => tris.set(P[v], i * 9 + k * 3)));
  // The cylinder in its place: the round section's radius where there is one, else the crests'.
  // (Or a standard's own diameter, if it is that within a little.)
  const std = t.spec ? sizesFor(2 * t.rMax, false).find((s) => s.name === t.spec) : undefined;
  const r = lo.r ?? hi.r ?? (std && Math.abs(std.d / 2 - t.rMax) < 0.02 * t.rMax ? std.d / 2 : t.rMax);
  const z0 = lo.z;
  const z1 = hi.z;
  return { tris, cut: { thread: t, base: [o[0] + z0 * a[0], o[1] + z0 * a[1], o[2] + z0 * a[2]], dir: a, length: z1 - z0, r } };
}
