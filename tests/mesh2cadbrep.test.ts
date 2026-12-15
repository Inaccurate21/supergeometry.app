// Run: npx tsx tests/mesh2cadbrep.test.ts
//
// The mesh-to-solid engine's second half (src/mesh2cad/brep.ts): the regions of a split mesh made into a solid of
// true surfaces - planes, cylinders, cones, spheres, tori - closed and valid, of the volume the shape has. The
// meshes are made here as a CAD export triangulates (tests/fixtures/meshShapes.ts); the solid is made by the app's
// own build of the geometry kernel.
import opencascade from "replicad-opencascadejs";
import { Segmenter, flagUnresolved } from "../src/mesh2cad/segment";
import { Builder, type BuildReport } from "../src/mesh2cad/brep";
import type { Mesh } from "../src/mesh2cad/mesh";
import { Soup, TAU, box, revolve, boxWithHole, roundedPlate, placed } from "./fixtures/meshShapes";
import type { V3 } from "../src/mesh2cad/linalg";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, info: unknown = "") => {
  ok ? passed++ : failed++;
  console.log(ok ? "ok  " : "FAIL", name, typeof info === "string" ? info : JSON.stringify(info));
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const oc: any = await (opencascade as unknown as () => Promise<unknown>)();
const E = oc.TopAbs_ShapeEnum;

/** A mesh made a solid: the shape, what the builder says of it, and what the kernel says. */
function solid(m: Mesh) {
  const seg = new Segmenter(m);
  const regions = flagUnresolved(seg, seg.run());
  const b = new Builder(oc, m, regions, seg.tol);
  const shape = b.build();
  const count = (kind: unknown) => {
    let n = 0;
    for (const ex = new oc.TopExp_Explorer(shape, kind, E.TopAbs_SHAPE); ex.More(); ex.Next()) n++;
    return n;
  };
  // The faces by the kind of surface each lies on.
  const kinds: Record<string, number> = {};
  for (const ex = new oc.TopExp_Explorer(shape, E.TopAbs_FACE, E.TopAbs_SHAPE); ex.More(); ex.Next()) {
    const t = String(new oc.BRepAdaptor_Surface(oc.TopoDS.Face(ex.Current()), true).GetType()).replace(/^.*GeomAbs_/, "").replace(/[^A-Za-z].*$/, "");
    kinds[t] = (kinds[t] ?? 0) + 1;
  }
  const vp = new oc.GProp_GProps();
  oc.BRepGProp.VolumeProperties(shape, vp, false, false, false);
  const sp = new oc.GProp_GProps();
  oc.BRepGProp.SurfaceProperties(shape, sp, false, false);
  const fb = new oc.ShapeAnalysis_FreeBounds(shape, 1e-3, false, false);
  let free = 0;
  for (const w of [fb.GetClosedWires(), fb.GetOpenWires()]) for (const ex = new oc.TopExp_Explorer(w, E.TopAbs_EDGE, E.TopAbs_SHAPE); ex.More(); ex.Next()) free++;
  const out = { report: b.report as BuildReport, faces: count(E.TopAbs_FACE), solids: count(E.TopAbs_SOLID), edges: count(E.TopAbs_EDGE), kinds, volume: vp.Mass(), area: sp.Mass(), valid: new oc.BRepCheck_Analyzer(shape, true, false, false).IsValid(), free, regions: regions.length };
  b.dispose();
  return out;
}
const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
/** What every solid made is held to: closed, valid, one solid, no face left as facets, the volume right. */
function sound(name: string, s: ReturnType<typeof solid>, volume: number, tol = 5e-3): void {
  check(`${name}: a valid, closed solid`, s.report.solid && s.valid && s.free === 0 && s.solids === 1, { solid: s.report.solid, valid: s.valid, free: s.free, solids: s.solids, fallback: s.report.fallback_regions });
  check(`${name}: every region became a face on its own surface (none left as facets)`, s.report.faces_fallback === 0 && s.report.faces_ok === s.regions, s.report.fallback_regions);
  check(`${name}: its volume is the shape's (within ${tol * 100} %)`, rel(s.volume, volume) < tol, [s.volume, volume]);
}

{
  const s = solid(box(10, 20, 30, [100, -50, 7]).mesh());
  sound("box", s, 6000, 1e-9);
  check("box: six flat faces, twelve straight edges", s.faces === 6 && s.kinds.Plane === 6 && s.report.edges.line === 12, [s.kinds, s.report.edges]);
  check("box: its surface is 2200", rel(s.area, 2200) < 1e-9, s.area);
}
{
  const s = solid(revolve([[5, 0], [5, 20]], 48).mesh());
  sound("cylinder", s, Math.PI * 25 * 20, 1e-6);
  check("cylinder: a cylinder's face and two flat ends, the rims true circles", s.faces === 3 && s.kinds.Cylinder === 1 && s.kinds.Plane === 2 && s.report.edges.circle === 2, [s.kinds, s.report.edges]);
  check("cylinder: its true surface (the facets' own would be less)", rel(s.area, 2 * Math.PI * 25 + 2 * Math.PI * 5 * 20) < 1e-6, s.area);
}

{
  // 40 × 40 × 15 with a hole of radius 6 through it, moved and turned in space.
  const s = solid(placed(boxWithHole(20, 15, 6, 32), [30, -12, 5], [1, 2, 3], 0.7).mesh());
  sound("box with a hole", s, 40 * 40 * 15 - Math.PI * 36 * 15, 1e-6);
  check("box with a hole: six flat faces and the hole's cylinder; its two rims circles", s.faces === 7 && s.kinds.Plane === 6 && s.kinds.Cylinder === 1 && s.report.edges.circle === 2 && s.report.edges.line === 12, [s.kinds, s.report.edges]);
}
{
  // A plate 60 × 40 × 8 with its four upright edges rounded with radius 5.
  const s = solid(placed(roundedPlate(30, 20, 8, 5, 8), [0, 0, 0], [1, 0, 0], 0.4).mesh());
  const area = 60 * 40 - (4 - Math.PI) * 25;
  sound("rounded plate", s, area * 8, 1e-6);
  check("rounded plate: six flat faces and four quarter cylinders (true rounds, not facets)", s.faces === 10 && s.kinds.Plane === 6 && s.kinds.Cylinder === 4, [s.kinds, s.report.edges]);
  check("rounded plate: the rounds' ends are arcs of circles", s.report.edges.circle === 8, s.report.edges);
}
{
  const s = solid(revolve([[10, 0], [4, 12]], 48).mesh());
  sound("cone", s, (Math.PI * 12 * (100 + 40 + 16)) / 3, 1e-6);
  check("cone: a cone's face and two flat ends", s.faces === 3 && s.kinds.Cone === 1 && s.kinds.Plane === 2, s.kinds);
}
{
  // A ball of radius 7: rings of facets and a fan at each pole.
  const n = 16;
  const prof: [number, number][] = [];
  for (let i = 1; i < n; i++) prof.push([7 * Math.sin((i * Math.PI) / n), -7 * Math.cos((i * Math.PI) / n)]);
  const b = revolve(prof, 32, false, false);
  for (let i = 0; i < 32; i++) {
    const a0 = (i * TAU) / 32;
    const a1 = (((i + 1) % 32) * TAU) / 32;
    const [r0, z0] = prof[0];
    const [r1, z1] = prof[prof.length - 1];
    b.tri([0, 0, -7], [r0 * Math.cos(a1), r0 * Math.sin(a1), z0], [r0 * Math.cos(a0), r0 * Math.sin(a0), z0]);
    b.tri([0, 0, 7], [r1 * Math.cos(a0), r1 * Math.sin(a0), z1], [r1 * Math.cos(a1), r1 * Math.sin(a1), z1]);
  }
  const s = solid(placed(b, [3, 4, 5], [0, 1, 0], 0.3).mesh());
  sound("sphere", s, (4 / 3) * Math.PI * 343, 1e-6);
  check("sphere: one face, a sphere", s.faces === 1 && s.kinds.Sphere === 1, s.kinds);
}
{
  const R = 20;
  const r = 5;
  const t = new Soup();
  const p = (i: number, j: number): V3 => {
    const u = (i * TAU) / 48;
    const v = (j * TAU) / 24;
    return [(R + r * Math.cos(v)) * Math.cos(u), (R + r * Math.cos(v)) * Math.sin(u), r * Math.sin(v)];
  };
  for (let i = 0; i < 48; i++) for (let j = 0; j < 24; j++) t.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1));
  const s = solid(t.mesh());
  sound("torus", s, 2 * Math.PI * Math.PI * R * r * r, 1e-6);
  check("torus: one face, a torus", s.faces === 1 && s.kinds.Torus === 1, s.kinds);
}
{
  // A turned part: cylinders, cones between them, flat ends.
  const s = solid(revolve([[50, 0], [50, 10], [30, 30], [30, 60], [45, 80], [45, 100]], 96).mesh());
  const frustum = (a: number, b: number, h: number) => (Math.PI * h * (a * a + a * b + b * b)) / 3;
  sound("turned part", s, Math.PI * 2500 * 10 + frustum(50, 30, 20) + Math.PI * 900 * 30 + frustum(30, 45, 20) + Math.PI * 2025 * 20, 1e-6);
  check("turned part: three cylinders, two cones, two flat ends; every edge a circle", s.faces === 7 && s.kinds.Cylinder === 3 && s.kinds.Cone === 2 && s.kinds.Plane === 2 && s.report.edges.circle === 6, [s.kinds, s.report.edges]);
}
{
  // A dome on a plate: a sphere of radius 10 cut 6 below its centre.
  const rings = 12;
  const n = 48;
  const prof: [number, number][] = [];
  const t0 = Math.acos(-0.6);
  for (let i = 0; i < rings; i++) prof.push([10 * Math.sin(t0 * (1 - i / rings)), 10 * Math.cos(t0 * (1 - i / rings))]);
  const d = revolve(prof, n, true, false);
  const top = prof[prof.length - 1];
  for (let i = 0; i < n; i++) {
    const a0 = (i * TAU) / n;
    const a1 = (((i + 1) % n) * TAU) / n;
    d.tri([0, 0, 10], [top[0] * Math.cos(a0), top[0] * Math.sin(a0), top[1]], [top[0] * Math.cos(a1), top[0] * Math.sin(a1), top[1]]);
  }
  const s = solid(d.mesh());
  // A sphere's cap of height 16 (from z = -6 to the top at 10).
  sound("dome", s, (Math.PI * 16 * 16 * (30 - 16)) / 3, 1e-6);
  check("dome: a sphere's face and a flat one, the rim a circle", s.faces === 2 && s.kinds.Sphere === 1 && s.kinds.Plane === 1 && s.report.edges.circle === 1, [s.kinds, s.report.edges]);
}

// Edges that cross in a face's (u, v) (Meshmelt 2026-12-15): made again from the mesh as straight lines in (u, v) of
// the face's own surface - so they lie on it - with its corners moved onto it no farther than a fitted curve's ends
// may be. The pieces are checked on a cylinder: a sound build asks for no repair at all.
{
  const m = revolve([[5, 0], [5, 20]], 48).mesh();
  const seg = new Segmenter(m);
  const regions = flagUnresolved(seg, seg.run());
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const b: any = new Builder(oc, m, regions, seg.tol);
  b.build();
  check("trim repair: a sound cylinder asks for none", !b.report.trim_boundary_repairs && !b.report.trim_vertex_projections, b.report.trim_boundary_repairs ?? "");
  const ri = regions.findIndex((r) => r.kind === "cylinder");
  const cid = b.chains.findIndex((c: { regions: number[] }) => c.regions.includes(ri));
  check("trim repair: the cylinder and one of its rims found", ri >= 0 && cid >= 0, [ri, cid]);
  const [lo, hi] = b.chains[cid].verts as number[];
  b.trimSupportOf.set(cid, ri);
  b.prepareTrimSupport(new Set([cid]));
  const moved = (b.report.trim_vertex_projections ?? []) as { displacement_mm: number; allowed_mm: number }[];
  check("trim repair: the rim's corners moved onto the cylinder within the allowance", moved.length > 0 && moved.every((x) => x.displacement_mm <= x.allowed_mm + 1e-9), moved.slice(0, 3));
  const e = b.segEdge(Math.min(lo, hi), Math.max(lo, hi));
  let onSurface = false;
  if (e) {
    const c = new oc.BRepAdaptor_Curve(e);
    const p = c.Value((c.FirstParameter() + c.LastParameter()) / 2);
    onSurface = Math.abs(Math.hypot(p.X(), p.Y()) - 5) < 1e-3;
  }
  check("trim repair: a segment of it is an edge lying on the cylinder (its middle 5 from the axis)", onSurface);
  b.dispose();
}

console.log(failed ? `${failed} failed, ${passed} passed` : `all ${passed} passed`);
process.exit(failed ? 1 : 0);
