// Meshes made the way a CAD export triangulates - flat faces in few triangles, round ones in strips of facets -
// for the tests of the mesh-to-solid engine (tests/mesh2cad*.test.ts).
import { buildMesh, type Mesh } from "../../src/mesh2cad/mesh";
import { cross, dot, unit, type V3 } from "../../src/mesh2cad/linalg";

export class Soup {
  pos: number[] = [];
  tri(a: V3, b: V3, c: V3): void {
    this.pos.push(...a, ...b, ...c);
  }
  quad(a: V3, b: V3, c: V3, d: V3): void {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }
  /** A flat polygon as a fan from its first corner (corners anticlockwise seen from outside). */
  fan(p: V3[]): void {
    for (let i = 1; i + 1 < p.length; i++) this.tri(p[0], p[i], p[i + 1]);
  }
  mesh(): Mesh {
    return buildMesh(this.pos);
  }
}
export const TAU = Math.PI * 2;

export function box(w: number, d: number, h: number, at: V3 = [0, 0, 0]): Soup {
  const s = new Soup();
  const p = (x: number, y: number, z: number): V3 => [at[0] + x * w, at[1] + y * d, at[2] + z * h];
  s.quad(p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0));
  s.quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1));
  s.quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1));
  s.quad(p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1));
  s.quad(p(1, 1, 0), p(0, 1, 0), p(0, 1, 1), p(1, 1, 1));
  s.quad(p(0, 1, 0), p(0, 0, 0), p(0, 0, 1), p(0, 1, 1));
  return s;
}

/** A surface of revolution about z: rings of (radius, height), each pair of rings joined by a band of facets. */
export function revolve(profile: [number, number][], n: number, capBottom = true, capTop = true): Soup {
  const s = new Soup();
  const ring = (r: number, z: number): V3[] => Array.from({ length: n }, (_, i): V3 => [r * Math.cos((i * TAU) / n), r * Math.sin((i * TAU) / n), z]);
  const rings = profile.map(([r, z]) => ring(r, z));
  for (let k = 0; k + 1 < rings.length; k++)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      s.quad(rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]);
    }
  if (capBottom) s.fan([...rings[0]].reverse());
  if (capTop) s.fan(rings[rings.length - 1]);
  return s;
}

/** A box 2a × 2a × h with a round hole of radius R through it along z. */
export function boxWithHole(a: number, h: number, R: number, n: number): Soup {
  const s = new Soup();
  // Where the ray at each angle leaves the square: the outline, with as many points as the circle (corners among them).
  const out = (t: number): [number, number] => {
    const c = Math.cos(t);
    const si = Math.sin(t);
    const k = a / Math.max(Math.abs(c), Math.abs(si));
    return [c * k, si * k];
  };
  const ang = (i: number) => (i * TAU) / n;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ox0, oy0] = out(ang(i));
    const [ox1, oy1] = out(ang(j));
    const c0: [number, number] = [R * Math.cos(ang(i)), R * Math.sin(ang(i))];
    const c1: [number, number] = [R * Math.cos(ang(j)), R * Math.sin(ang(j))];
    // The top (z = h), the bottom (z = 0), the hole's wall (facing the axis), the outer wall.
    s.quad([c0[0], c0[1], h], [ox0, oy0, h], [ox1, oy1, h], [c1[0], c1[1], h]);
    s.quad([c0[0], c0[1], 0], [c1[0], c1[1], 0], [ox1, oy1, 0], [ox0, oy0, 0]);
    s.quad([c0[0], c0[1], 0], [c0[0], c0[1], h], [c1[0], c1[1], h], [c1[0], c1[1], 0]);
    s.quad([ox0, oy0, 0], [ox1, oy1, 0], [ox1, oy1, h], [ox0, oy0, h]);
  }
  return s;
}

/** A plate 2a × 2b × h whose four upright edges are rounded with radius r (k facets to a quarter turn). */
export function roundedPlate(a: number, b: number, h: number, r: number, k: number): Soup {
  const s = new Soup();
  const outline: [number, number][] = [];
  const corners: [number, number, number][] = [
    [a - r, b - r, 0],
    [-(a - r), b - r, Math.PI / 2],
    [-(a - r), -(b - r), Math.PI],
    [a - r, -(b - r), (3 * Math.PI) / 2],
  ];
  for (const [cx, cy, t0] of corners) for (let i = 0; i <= k; i++) outline.push([cx + r * Math.cos(t0 + (i * Math.PI) / 2 / k), cy + r * Math.sin(t0 + (i * Math.PI) / 2 / k)]);
  const n = outline.length;
  for (let i = 0; i < n; i++) {
    const p = outline[i];
    const q = outline[(i + 1) % n];
    s.quad([p[0], p[1], 0], [q[0], q[1], 0], [q[0], q[1], h], [p[0], p[1], h]);
  }
  s.fan(outline.map(([x, y]): V3 => [x, y, h]));
  s.fan(outline.map(([x, y]): V3 => [x, y, 0]).reverse());
  return s;
}

/** Moved and turned: nothing in the engine may lean on the axes of the file. */
export function placed(s: Soup, shift: V3, axis: V3, angle: number): Soup {
  const u = unit(axis);
  const c = Math.cos(angle);
  const si = Math.sin(angle);
  const out = new Soup();
  for (let i = 0; i < s.pos.length; i += 3) {
    const p: V3 = [s.pos[i], s.pos[i + 1], s.pos[i + 2]];
    const cr = cross(u, p);
    const d = dot(u, p);
    out.pos.push(p[0] * c + cr[0] * si + u[0] * d * (1 - c) + shift[0], p[1] * c + cr[1] * si + u[1] * d * (1 - c) + shift[1], p[2] * c + cr[2] * si + u[2] * d * (1 - c) + shift[2]);
  }
  return out;
}
