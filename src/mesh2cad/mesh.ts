// Port of mesh2cad (MIT, © 2026 gregfranco) – see THIRD-PARTY-NOTICES.md
//
// The triangle mesh the engine works on, with what the original asks of the trimesh library: vertices welded,
// degenerate and doubled triangles dropped, and for every pair of triangles that share an edge - the angle between
// them, the edge, and the corner of each that is not on it.

import { cross, norm, sub, type V3 } from "./linalg";

export interface Mesh {
  /** The vertices (welded). */
  V: V3[];
  /** The triangles: three vertex numbers each. */
  F: [number, number, number][];
  /** Each triangle's unit normal, area and middle. */
  normals: V3[];
  areas: Float64Array;
  centers: V3[];
  /** The two corners of the box round the mesh, and its diagonal. */
  bounds: [V3, V3];
  diag: number;
  /** Pairs of triangles that share an edge (an edge with exactly two triangles on it). */
  adj: [number, number][];
  /** For each pair: the angle between the two normals (0: flat across the edge). */
  adjAngles: Float64Array;
  /** For each pair: the shared edge's two vertices. */
  adjEdges: [number, number][];
  /** For each pair: the corner of the first triangle and of the second that is not on the shared edge. */
  adjUnshared: [number, number][];
  /** The length of every edge of the mesh, each counted once. */
  edgeLengths: Float64Array;
  /** Closed: every edge has exactly two triangles on it. */
  watertight: boolean;
}

/**
 * A mesh from triangle soup (`positions`: x, y, z of every corner in turn) or from indexed triangles. Vertices that
 * coincide are welded; triangles with no height (corners in a line) and repeats of a triangle are dropped; vertices
 * no triangle uses go too - as the original's load_mesh does.
 */
export function buildMesh(positions: ArrayLike<number>, indices?: ArrayLike<number>): Mesh {
  const nIn = Math.floor(positions.length / 3);
  // Weld: vertices that are the same to eight decimal places (of the mesh's own size) are one.
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < nIn * 3; i++) {
    const v = positions[i];
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const size = Math.max(hi - lo, 1e-30);
  const q = 1e-8 * Math.max(1, size);
  const key = new Map<string, number>();
  const V: V3[] = [];
  const remap = new Int32Array(nIn);
  for (let i = 0; i < nIn; i++) {
    const x = positions[3 * i];
    const y = positions[3 * i + 1];
    const z = positions[3 * i + 2];
    const k = `${Math.round(x / q)},${Math.round(y / q)},${Math.round(z / q)}`;
    let id = key.get(k);
    if (id === undefined) {
      id = V.length;
      V.push([x, y, z]);
      key.set(k, id);
    }
    remap[i] = id;
  }
  const nTri = indices ? Math.floor(indices.length / 3) : Math.floor(nIn / 3);
  const corner = (t: number, c: number) => remap[indices ? indices[3 * t + c] : 3 * t + c];
  const seen = new Set<string>();
  let F: [number, number, number][] = [];
  for (let t = 0; t < nTri; t++) {
    const a = corner(t, 0);
    const b = corner(t, 1);
    const c = corner(t, 2);
    if (a === b || b === c || a === c) continue;
    // No height: twice the area over the longest side.
    const e0 = norm(sub(V[b], V[a]));
    const e1 = norm(sub(V[c], V[b]));
    const e2 = norm(sub(V[a], V[c]));
    const area2 = norm(cross(sub(V[b], V[a]), sub(V[c], V[a])));
    if (!(area2 / Math.max(e0, e1, e2, 1e-300) >= 1e-9)) continue;
    const s = [a, b, c].sort((x, y) => x - y).join(",");
    if (seen.has(s)) continue;
    seen.add(s);
    F.push([a, b, c]);
  }
  // Vertices nothing uses are dropped.
  const used = new Int32Array(V.length).fill(-1);
  const V2: V3[] = [];
  for (const f of F) for (const v of f) if (used[v] < 0) (used[v] = V2.length), V2.push(V[v]);
  F = F.map((f) => [used[f[0]], used[f[1]], used[f[2]]]);
  return meshOf(V2, F);
}

/** The mesh's derived parts, from its vertices and triangles as they are. */
export function meshOf(V: V3[], F: [number, number, number][]): Mesh {
  const nf = F.length;
  const normals: V3[] = new Array(nf);
  const areas = new Float64Array(nf);
  const centers: V3[] = new Array(nf);
  const min: V3 = [Infinity, Infinity, Infinity];
  const max: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of V) for (let k = 0; k < 3; k++) (min[k] = Math.min(min[k], p[k])), (max[k] = Math.max(max[k], p[k]));
  for (let t = 0; t < nf; t++) {
    const [a, b, c] = F[t];
    const n = cross(sub(V[b], V[a]), sub(V[c], V[a]));
    const l = norm(n);
    areas[t] = l / 2;
    normals[t] = l > 0 ? [n[0] / l, n[1] / l, n[2] / l] : [0, 0, 0];
    centers[t] = [(V[a][0] + V[b][0] + V[c][0]) / 3, (V[a][1] + V[b][1] + V[c][1]) / 3, (V[a][2] + V[b][2] + V[c][2]) / 3];
  }
  // Edges: each with the triangles on it.
  const nv = V.length;
  const edges = new Map<number, number[]>();
  for (let t = 0; t < nf; t++)
    for (let k = 0; k < 3; k++) {
      const a = F[t][k];
      const b = F[t][(k + 1) % 3];
      const e = a < b ? a * nv + b : b * nv + a;
      const l = edges.get(e);
      if (l) l.push(t);
      else edges.set(e, [t]);
    }
  const adj: [number, number][] = [];
  const adjEdges: [number, number][] = [];
  const adjUnshared: [number, number][] = [];
  const ang: number[] = [];
  const lengths = new Float64Array(edges.size);
  let watertight = edges.size > 0;
  let i = 0;
  for (const [e, ts] of edges) {
    const a = Math.floor(e / nv);
    const b = e - a * nv;
    lengths[i++] = norm(sub(V[a], V[b]));
    if (ts.length !== 2) {
      watertight = false;
      continue;
    }
    const [t0, t1] = ts[0] < ts[1] ? [ts[0], ts[1]] : [ts[1], ts[0]];
    adj.push([t0, t1]);
    adjEdges.push([a, b]);
    const other = (t: number) => F[t].find((v) => v !== a && v !== b) ?? F[t][0];
    adjUnshared.push([other(t0), other(t1)]);
    const d = normals[t0][0] * normals[t1][0] + normals[t0][1] * normals[t1][1] + normals[t0][2] * normals[t1][2];
    ang.push(Math.acos(Math.min(1, Math.max(-1, d))));
  }
  return {
    V,
    F,
    normals,
    areas,
    centers,
    bounds: [min, max],
    diag: nf ? norm(sub(max, min)) : 0,
    adj,
    adjAngles: Float64Array.from(ang),
    adjEdges,
    adjUnshared,
    edgeLengths: lengths,
    watertight,
  };
}
