// Run: npx tsx tests/mesh2cad.test.ts
//
// The mesh-to-solid engine's first half (src/mesh2cad: fit.ts, mesh.ts, segment.ts): a triangle mesh split into
// regions, one per face of the shape it was made from, each with its surface - a plane, a cylinder, a cone, a
// sphere or a torus. The meshes are made here, the way a CAD export triangulates: flat faces in few triangles,
// round ones in strips of facets.
import { buildMesh, type Mesh } from "../src/mesh2cad/mesh";
import { Segmenter, flagUnresolved, Cancelled, type Region } from "../src/mesh2cad/segment";
import { Cone, Cylinder, Plane, Sphere, Torus, fitPlane, fitSphere, fitRevolution, lm } from "../src/mesh2cad/fit";
import { cross, dot, eighSym, norm, solve, sub, unit, type V3 } from "../src/mesh2cad/linalg";
import { boundaryChains, fitChain } from "../src/mesh2cad/boundary";
import { coupleRevolutionSupports } from "../src/mesh2cad/couple";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, info: unknown = "") => {
  ok ? passed++ : failed++;
  console.log(ok ? "ok  " : "FAIL", name, typeof info === "string" ? info : JSON.stringify(info));
};
const near = (a: number, b: number, t = 1e-6) => Math.abs(a - b) <= t;

// ---------------------------------------------------------------- meshes
class Soup {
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
const TAU = Math.PI * 2;

function box(w: number, d: number, h: number, at: V3 = [0, 0, 0]): Soup {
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
function revolve(profile: [number, number][], n: number, capBottom = true, capTop = true): Soup {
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
function boxWithHole(a: number, h: number, R: number, n: number): Soup {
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
function roundedPlate(a: number, b: number, h: number, r: number, k: number): Soup {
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
function placed(s: Soup, shift: V3, axis: V3, angle: number): Soup {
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

// ---------------------------------------------------------------- what a split is checked for
const kinds = (rs: Region[]) => {
  const k: Record<string, number> = {};
  for (const r of rs) k[r.kind] = (k[r.kind] ?? 0) + 1;
  return k;
};
const split = (m: Mesh) => {
  const seg = new Segmenter(m);
  const regions = flagUnresolved(seg, seg.run());
  return { seg, regions };
};
/** Every triangle in one region and one only; every vertex of a region on its surface. */
function sound(name: string, m: Mesh, seg: Segmenter, regions: Region[]): void {
  const owner = new Int32Array(m.F.length).fill(-1);
  let twice = 0;
  regions.forEach((r, i) => {
    for (const t of r.tris ?? []) {
      if (owner[t] >= 0) twice++;
      owner[t] = i;
    }
  });
  check(`${name}: every triangle is in one region, and one only`, twice === 0 && !owner.includes(-1), { twice, none: [...owner].filter((x) => x < 0).length });
  let worst = 0;
  for (const r of regions) worst = Math.max(worst, r.prim.maxDist(seg.regionPoints(r.patches)));
  check(`${name}: every corner lies on its region's surface (to the tolerance found: ${seg.tol.toExponential(1)})`, worst <= 2 * seg.tol, worst);
  check(`${name}: nothing left as an unresolved facet`, !regions.some((r) => r.unresolved), regions.filter((r) => r.unresolved).length);
}

// ---------------------------------------------------------------- the small pieces
{
  const x = solve(
    [
      [2, 1, 0],
      [1, 3, 1],
      [0, 1, 4],
    ],
    [3, 5, 5],
  )!;
  check("a small system solved", near(x[0], 1) && near(x[1], 1) && near(x[2], 1), x);
  check("a singular one refused", solve([[1, 2], [2, 4]], [1, 2]) === null);
  const e = eighSym([
    [2, 0, 0],
    [0, 5, 0],
    [0, 0, 3],
  ]);
  check("eigenvalues rise; each vector with its value", near(e.values[0], 2) && near(e.values[2], 5) && near(Math.abs(e.vectors[2][1]), 1), e.values);
  // Levenberg-Marquardt: a line through noisy-free points.
  const xs = [0, 1, 2, 3, 4];
  const fit = lm((p) => Float64Array.from(xs, (v) => p[0] * v + p[1] - (3 * v - 2)), [0, 0]);
  check("least squares finds the line", near(fit[0], 3, 1e-7) && near(fit[1], -2, 1e-7), fit);
  const pl = fitPlane([[0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]]);
  check("a plane through four points", near(Math.abs(pl.n[2]), 1) && near(pl.maxDist([[5, 5, 1]]), 0), pl.n);
  const sp = fitSphere([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0.6, 0.8, 0]])!;
  check("a sphere through six points", near(sp.r, 1, 1e-9) && norm(sp.c) < 1e-9, sp.r);
  check("too few points for a torus: none", fitRevolution("torus", [[1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, 1, 0]]) === null);
}

// ---------------------------------------------------------------- the mesh
{
  const m = box(10, 20, 30).mesh();
  check("a box: 8 corners welded from 36, 12 triangles, closed", m.V.length === 8 && m.F.length === 12 && m.watertight, [m.V.length, m.F.length]);
  check("18 edges, each between two triangles", m.adj.length === 18 && m.edgeLengths.length === 18);
  check("its size", near(m.diag, Math.hypot(10, 20, 30), 1e-9));
  const flat = m.adjAngles.filter((a) => a < 1e-9).length;
  check("6 edges are flat (the diagonals of its faces), 12 turn a right angle", flat === 6 && m.adjAngles.filter((a) => near(a, Math.PI / 2, 1e-9)).length === 12, flat);
  const s = new Soup();
  s.tri([0, 0, 0], [1, 0, 0], [0, 1, 0]);
  s.tri([0, 0, 0], [1, 0, 0], [0, 1, 0]);
  s.tri([0, 0, 0], [1, 0, 0], [2, 0, 0]);
  s.tri([5, 5, 5], [5, 5, 5], [6, 5, 5]);
  const d = s.mesh();
  check("a triangle given twice, one with no height and one with two corners the same are dropped", d.F.length === 1 && d.V.length === 3 && !d.watertight, [d.F.length, d.V.length]);
}

// ---------------------------------------------------------------- shapes
{
  const m = box(10, 20, 30, [100, -50, 7]).mesh();
  const { seg, regions } = split(m);
  check("a box: six planes", regions.length === 6 && kinds(regions).plane === 6, kinds(regions));
  check("each plane faces out", regions.every((r) => dot(scaleN(r), sub(seg.pcent[[...r.patches][0]], [105, -40, 22])) > 0));
  sound("box", m, seg, regions);
}
function scaleN(r: Region): V3 {
  const n = (r.prim as Plane).n;
  return [n[0] * r.sign, n[1] * r.sign, n[2] * r.sign];
}
{
  const m = revolve([[5, 0], [5, 20]], 48).mesh();
  const { seg, regions } = split(m);
  const c = regions.find((r) => r.kind === "cylinder");
  check("a cylinder: one cylinder and two planes", regions.length === 3 && kinds(regions).cylinder === 1 && kinds(regions).plane === 2, kinds(regions));
  const cy = c?.prim as Cylinder;
  check("its radius, its axis, which side is out", !!c && near(cy.R, 5, 1e-9) && near(Math.abs(cy.a[2]), 1, 1e-9) && Math.hypot(cy.o[0], cy.o[1]) < 1e-9 && c.sign === 1, cy && [cy.R, cy.a, c?.sign]);
  check("all 96 facets of its side are in it", c?.tris?.length === 96, c?.tris?.length);
  sound("cylinder", m, seg, regions);
}
{
  const m = placed(boxWithHole(20, 15, 6, 32), [30, -12, 5], [1, 2, 3], 0.7).mesh();
  const { seg, regions } = split(m);
  check("a box with a round hole, moved and turned: six planes and one cylinder", regions.length === 7 && kinds(regions).plane === 6 && kinds(regions).cylinder === 1, kinds(regions));
  const c = regions.find((r) => r.kind === "cylinder")!;
  const cy = c.prim as Cylinder;
  const axis = (() => {
    const u = unit([1, 2, 3]);
    const p: V3 = [0, 0, 1];
    const cr = cross(u, p);
    const d = dot(u, p);
    const co = Math.cos(0.7);
    const si = Math.sin(0.7);
    return [p[0] * co + cr[0] * si + u[0] * d * (1 - co), p[1] * co + cr[1] * si + u[1] * d * (1 - co), p[2] * co + cr[2] * si + u[2] * d * (1 - co)] as V3;
  })();
  check("the hole: radius 6, along the box's own axis, through the point it was moved to", near(cy.R, 6, 1e-8) && near(Math.abs(dot(cy.a, axis)), 1, 1e-9) && norm(cross(sub([30, -12, 5], cy.o), cy.a)) < 1e-7, [cy.R, cy.a]);
  check("a hole's wall faces its axis: the surface's own normal points the other way", c.sign === -1, c.sign);
  check("the top and the bottom are one region each, hole and all", regions.filter((r) => r.kind === "plane" && (r.tris?.length ?? 0) === 64).length === 2, regions.map((r) => r.tris?.length));
  sound("box with hole", m, seg, regions);
}
{
  const n = 16;
  const prof: [number, number][] = [];
  for (let i = 1; i < n; i++) prof.push([7 * Math.sin((i * Math.PI) / n), -7 * Math.cos((i * Math.PI) / n)]);
  const s = revolve(prof, 32, false, false);
  // The poles: fans to a point.
  for (let i = 0; i < 32; i++) {
    const a = (i * TAU) / 32;
    const b = (((i + 1) % 32) * TAU) / 32;
    const [r0, z0] = prof[0];
    const [r1, z1] = prof[prof.length - 1];
    s.tri([0, 0, -7], [r0 * Math.cos(b), r0 * Math.sin(b), z0], [r0 * Math.cos(a), r0 * Math.sin(a), z0]);
    s.tri([0, 0, 7], [r1 * Math.cos(a), r1 * Math.sin(a), z1], [r1 * Math.cos(b), r1 * Math.sin(b), z1]);
  }
  const m = placed(s, [3, 4, 5], [0, 1, 0], 0.3).mesh();
  const { seg, regions } = split(m);
  const sp = regions[0]?.prim as Sphere;
  check("a sphere: one region, a sphere of radius 7 about its centre, facing out", regions.length === 1 && regions[0].kind === "sphere" && near(sp.r, 7, 1e-8) && norm(sub(sp.c, [3, 4, 5])) < 1e-7 && regions[0].sign === 1, [kinds(regions), sp?.r]);
  check("closed", m.watertight);
  sound("sphere", m, seg, regions);
}
{
  const m = revolve([[10, 0], [4, 12]], 48).mesh();
  const { seg, regions } = split(m);
  const c = regions.find((r) => r.kind === "cone");
  const co = c?.prim as Cone;
  check("a cone cut short: one cone and two planes", regions.length === 3 && kinds(regions).cone === 1 && kinds(regions).plane === 2, kinds(regions));
  check("its half angle (atan of 6 in 12) and its apex on the axis at 20", !!c && near(co.alpha, Math.atan(0.5), 1e-8) && near(Math.abs(co.a[2]), 1, 1e-9) && near(co.apex[2], 20, 1e-6) && Math.hypot(co.apex[0], co.apex[1]) < 1e-6, co && [co.alpha, co.apex]);
  sound("cone", m, seg, regions);
}
{
  const R = 20;
  const r = 5;
  const nu = 48;
  const nv = 24;
  const s = new Soup();
  const p = (i: number, j: number): V3 => {
    const u = (i * TAU) / nu;
    const v = (j * TAU) / nv;
    return [(R + r * Math.cos(v)) * Math.cos(u), (R + r * Math.cos(v)) * Math.sin(u), r * Math.sin(v)];
  };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) s.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1));
  const m = s.mesh();
  const { seg, regions } = split(m);
  const t = regions[0]?.prim as Torus;
  check("a torus: one region, its two radii and its axis", regions.length === 1 && regions[0].kind === "torus" && near(t.R, 20, 1e-7) && near(t.r, 5, 1e-7) && near(Math.abs(t.a[2]), 1, 1e-9), [kinds(regions), t?.R, t?.r]);
  check("closed, 2304 triangles", m.watertight && m.F.length === 2304);
  sound("torus", m, seg, regions);
}
{
  const m = placed(roundedPlate(30, 20, 8, 5, 8), [0, 0, 0], [1, 0, 0], 0.4).mesh();
  const { seg, regions } = split(m);
  const cyl = regions.filter((r) => r.kind === "cylinder");
  check("a plate with its four upright edges rounded: six planes and four cylinders", regions.length === 10 && kinds(regions).plane === 6 && cyl.length === 4, kinds(regions));
  check("each rounding: radius 5, eight facets, facing out", cyl.every((r) => near((r.prim as Cylinder).R, 5, 1e-8) && r.tris?.length === 16 && r.sign === 1), cyl.map((r) => [(r.prim as Cylinder).R, r.tris?.length, r.sign]));
  sound("rounded plate", m, seg, regions);
}

// ---------------------------------------------------------------- the same shape finer and coarser, and bigger
{
  for (const n of [16, 96]) {
    const m = revolve([[5, 0], [5, 20]], n).mesh();
    const { regions } = split(m);
    check(`a cylinder of ${n} facets round: still one cylinder of radius 5`, kinds(regions).cylinder === 1 && near((regions.find((r) => r.kind === "cylinder")!.prim as Cylinder).R, 5, 1e-9), kinds(regions));
  }
  const big = revolve([[5000, 0], [5000, 20000]], 48).mesh();
  const r = split(big).regions;
  check("the same a thousand times bigger: the tolerance follows the size", kinds(r).cylinder === 1 && near((r.find((x) => x.kind === "cylinder")!.prim as Cylinder).R, 5000, 1e-5), kinds(r));
}

// ---------------------------------------------------------------- a tolerance given, progress told, the work called off
{
  const m = boxWithHole(20, 15, 6, 32).mesh();
  const seg = new Segmenter(m, { tol: 1e-3 });
  check("a tolerance given is the one used", seg.tol === 1e-3 && kinds(seg.run()).cylinder === 1);
  const said: string[] = [];
  new Segmenter(m, { progress: (stage) => said.push(stage) }).run();
  check("the stages are told in turn", ["segment_axes", "segment_pass1", "segment_pass2", "segment_cleanup"].every((s) => said.includes(s)) && said.indexOf("segment_pass1") < said.indexOf("segment_cleanup"), [...new Set(said)]);
  let threw = false;
  try {
    new Segmenter(m, { cancelled: () => true, progress: () => {} }).run();
  } catch (e) {
    threw = e instanceof Cancelled;
  }
  check("called off: the work stops", threw);
}

// ---------------------------------------------------------------- the boundaries between the regions
{
  const triRegion = (m: Mesh, regions: Region[]) => {
    const t = new Int32Array(m.F.length).fill(-1);
    regions.forEach((r, i) => r.tris!.forEach((x) => (t[x] = i)));
    return t;
  };
  {
    const m = box(10, 20, 30).mesh();
    const { regions } = split(m);
    const b = boundaryChains(m.F, triRegion(m, regions), m.V.length);
    check("a box: twelve edges between its faces, eight corners", b.chains.length === 12 && b.corner.size === 8 && b.chains.every((c) => !c.closed && c.verts.length === 2), [b.chains.length, b.corner.size]);
    check("each face: one loop of four edges", regions.every((_, i) => b.loops.get(i)?.length === 1 && b.loops.get(i)![0].length === 4));
    const uses = new Map<number, number>();
    for (const ls of b.loops.values()) for (const l of ls) for (const [c] of l) uses.set(c, (uses.get(c) ?? 0) + 1);
    check("each edge is used by exactly two faces, once forwards and once backwards", [...uses.values()].every((n) => n === 2) && b.chains.every((_, c) => [...b.loops.values()].flat(2).filter((u) => (u as unknown as [number, boolean])[0] === c).length === 2));
    check("each loop goes round: where one edge ends the next begins", [...b.loops.values()].flat().every((l) => l.every(([c, f], i) => {
      const end = (u: [number, boolean], last: boolean) => { const v = b.chains[u[0]].verts; return (u[1] ? last : !last) ? v[v.length - 1] : v[0]; };
      return end([c, f], true) === end(l[(i + 1) % l.length], false);
    })));
  }
  {
    const m = revolve([[5, 0], [5, 20]], 48).mesh();
    const { regions } = split(m);
    const b = boundaryChains(m.F, triRegion(m, regions), m.V.length);
    const cyl = regions.findIndex((r) => r.kind === "cylinder");
    check("a cylinder: two rims, each a closed chain of 48 vertices, no corners", b.chains.length === 2 && b.chains.every((c) => c.closed && c.verts.length === 49) && b.corner.size === 0, b.chains.map((c) => c.verts.length));
    check("its side has two loops, each end one", b.loops.get(cyl)?.length === 2 && regions.every((_, i) => i === cyl || b.loops.get(i)?.length === 1));
    const pts = b.chains[0].verts.slice(0, -1).map((v) => m.V[v]);
    const shape = fitChain(pts, true, 1e-6);
    check("a rim's points are a circle of radius 5 about the axis", shape.kind === "circle" && near(shape.R, 5, 1e-9) && Math.hypot(shape.c[0], shape.c[1]) < 1e-9 && near(Math.abs(shape.n[2]), 1, 1e-9), shape);
  }
  {
    const m = boxWithHole(20, 15, 6, 32).mesh();
    const { regions } = split(m);
    const b = boundaryChains(m.F, triRegion(m, regions), m.V.length);
    check("a box with a hole: its twelve edges and the hole's two rims", b.chains.length === 14 && b.chains.filter((c) => c.closed).length === 2 && b.corner.size === 8, [b.chains.length, b.corner.size]);
    const two = regions.map((_, i) => b.loops.get(i)?.length ?? 0).filter((n) => n === 2).length;
    check("the top, the bottom and the hole's wall have two loops each", two === 3, regions.map((_, i) => b.loops.get(i)?.length));
    const side = b.chains.find((c) => !c.closed && c.verts.length === 9)!;
    check("an edge of the top: nine vertices in a line", !!side && fitChain(side.verts.map((v) => m.V[v]), false, 1e-6).kind === "line");
  }
  check("two points are a line; points on no line or circle are neither", fitChain([[0, 0, 0], [1, 2, 3]], false, 1e-6).kind === "line" && fitChain([[0, 0, 0], [1, 0, 0], [2, 1, 0], [3, 0, 2], [4, 5, 1]], false, 1e-6).kind === "spline");
  const arc: V3[] = [0, 0.3, 0.7, 1.1, 1.6].map((t): V3 => [10 + 4 * Math.cos(t), 4 * Math.sin(t), 7]);
  const sh = fitChain(arc, false, 1e-6);
  check("points of an arc: its circle", sh.kind === "circle" && near(sh.R, 4, 1e-9) && near(sh.c[0], 10, 1e-9) && near(sh.c[2], 7, 1e-9), sh);
}

// ---------------------------------------------------------------- surfaces that belong together made to agree
{
  /** Every coordinate rounded as a file with few decimals has it. */
  const rounded = (s: Soup, places: number): Soup => {
    const out = new Soup();
    const k = 10 ** places;
    out.pos = s.pos.map((v) => Math.round(v * k) / k);
    return out;
  };
  {
    const m = box(10, 20, 30).mesh();
    const { seg, regions } = split(m);
    const c = coupleRevolutionSupports(m, regions, seg.tol);
    check("a box: its corners are put where its planes meet - and they are there already", c.report.applied && c.report.whollyPlanar && c.report.maxVertexMove < 1e-12 && c.regions.length === 6, c.report);
    check("the regions given are not changed", regions.every((r, i) => r !== c.regions[i]) && c.V !== m.V);
  }
  {
    // A box with a hole, turned, and written with five decimals: every surface a little off the others.
    const m = rounded(placed(boxWithHole(20, 15, 6, 32), [30, -12, 5], [1, 2, 3], 0.7), 5).mesh();
    const { seg, regions } = split(m);
    check("coordinates rounded to five places: still six planes and a cylinder", kinds(regions).plane === 6 && kinds(regions).cylinder === 1, [kinds(regions), seg.tol]);
    const before = regions.find((r) => r.kind === "cylinder")!.prim as Cylinder;
    const offBefore = regions.filter((r) => r.kind === "plane").map((r) => Math.min(norm(cross((r.prim as Plane).n, before.a)), Math.abs(dot((r.prim as Plane).n, before.a))));
    const c = coupleRevolutionSupports(m, regions, seg.tol);
    const cyl = c.regions.find((r) => r.kind === "cylinder")!.prim as Cylinder;
    const planes = c.regions.filter((r) => r.kind === "plane").map((r) => r.prim as Plane);
    const along = planes.filter((p) => norm(cross(p.n, cyl.a)) < 1e-12).length;
    const square = planes.filter((p) => Math.abs(dot(p.n, cyl.a)) < 1e-12).length;
    check("after: the top and the bottom exactly square to the hole's axis, the four sides exactly along it", c.report.applied && along === 2 && square === 4, { along, square, offBefore: offBefore.map((v) => v.toExponential(1)) });
    check("they were a little off before", Math.max(...offBefore) > 1e-9, offBefore);
    check("no vertex moved by more than the tolerance, and every one lies on its planes", c.report.maxVertexMove <= seg.tol && c.regions.every((r) => !(r.prim instanceof Plane) || r.prim.maxDist([...new Set([...r.tris!].flatMap((t) => m.F[t]))].map((v) => c.V[v])) < 1e-9), c.report.maxVertexMove);
    check("the hole keeps its radius", near(cyl.R, 6, 1e-5), cyl.R);
  }
  {
    // A dome: a sphere of radius 10 cut by a plane 6 below its centre - its rim is a circle of radius 8.
    const n = 48;
    const rings = 12;
    const prof: [number, number][] = [];
    const t0 = Math.acos(-0.6);
    for (let i = 0; i < rings; i++) prof.push([10 * Math.sin(t0 * (1 - i / rings)), 10 * Math.cos(t0 * (1 - i / rings))]);
    const s = revolve(prof, n, true, false);
    const top = prof[prof.length - 1];
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n;
      const b = (((i + 1) % n) * TAU) / n;
      s.tri([0, 0, 10], [top[0] * Math.cos(a), top[0] * Math.sin(a), top[1]], [top[0] * Math.cos(b), top[0] * Math.sin(b), top[1]]);
    }
    const m = rounded(s, 5).mesh();
    const { seg, regions } = split(m);
    check("a dome: a sphere and a plane", regions.length === 2 && kinds(regions).sphere === 1 && kinds(regions).plane === 1, kinds(regions));
    const c = coupleRevolutionSupports(m, regions, seg.tol);
    const circle = c.report.circles[0];
    check("its rim worked out from the two surfaces: a circle of radius 8, 6 below the centre", c.report.circles.length === 1 && near(circle.radius, 8, 1e-4) && near(Math.abs(circle.center[2]), 6, 1e-4) && near(Math.abs(circle.axis[2]), 1, 1e-9), c.report.circles);
    const rim = [...new Set([...c.regions[0].tris!].flatMap((t) => m.F[t]))].filter((v) => Math.abs(m.V[v][2] + 6) < 1e-3);
    const sp = c.regions.find((r) => r.kind === "sphere")!.prim as Sphere;
    const pl = c.regions.find((r) => r.kind === "plane")!.prim as Plane;
    check("the rim's vertices now lie on the sphere and on the plane at once", rim.length === n && rim.every((v) => Math.abs(sp.dist1(c.V[v])) < 1e-9 && Math.abs(pl.dist1(c.V[v])) < 1e-9), rim.length);
  }
  {
    const m = revolve([[5, 0], [5, 20]], 48).mesh();
    const { seg, regions } = split(m);
    const c = coupleRevolutionSupports(m, regions, seg.tol);
    const cyl = c.regions.find((r) => r.kind === "cylinder")!.prim as Cylinder;
    check("a cylinder: its ends exactly square to it", c.report.applied && c.regions.filter((r) => r.kind === "plane").every((r) => norm(cross((r.prim as Plane).n, cyl.a)) < 1e-15), c.report.constrained);
  }
}

// ---------------------------------------------------------------- how long a big mesh takes
{
  const t0 = Date.now();
  const m = revolve([[50, 0], [50, 10], [30, 30], [30, 60], [45, 80], [45, 100]], 720).mesh();
  const t1 = Date.now();
  const { regions } = split(m);
  const t2 = Date.now();
  check(`a turned part of ${m.F.length} triangles: two cylinders... and its cones and ends found (mesh ${t1 - t0} ms, split ${t2 - t1} ms)`, kinds(regions).cylinder === 3 && kinds(regions).cone === 2 && kinds(regions).plane === 2 && t2 - t1 < 60000, kinds(regions));
}

console.log(failed ? `${failed} failed, ${passed} passed` : `all ${passed} passed`);
process.exit(failed ? 1 : 0);
