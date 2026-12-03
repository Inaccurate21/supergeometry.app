// Run: npx tsx tests/measure.test.ts
// Measure on real meshes: the nearest distance between two faces or two edges was only from corner to corner of
// their meshes (a plate's top and a cube's bottom 5 apart, over it: 63.8); an edge with a face gave the angle to the
// face's normal (an upright edge on a top face: 0 degrees); two circle edges' "centers" were points on their rims.
import { check, done, block, cylinder } from "./kit";
import { regenerate } from "../src/kernel/engine";

// (measure.ts reaches for the page at import: a do-nothing one is enough here.)
const any: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : any), apply: () => any, construct: () => any, set: () => true });
for (const k of ["document", "window", "localStorage", "navigator", "matchMedia", "requestAnimationFrame", "HTMLElement", "getComputedStyle"]) if (!(k in globalThis)) (globalThis as any)[k] = any;
const { measureRows } = await import("../src/tools/measure");

const viewOf = async (fs: any[]) => {
  const r: any = await regenerate(fs);
  const by = new Map<string, any>(r.bodies.map((b: any) => [b.id, b]));
  return { by, view: { body: (id: string) => by.get(id), vertexOf: () => null } as any };
};
const value = (rows: { name: string; value: string }[], name: RegExp) => parseFloat(rows.find((x) => name.test(x.name))?.value ?? "NaN");
const near = (a: number, b: number, tol = 1e-3) => Math.abs(a - b) < tol;

{
  // A plate 100 x 100 x 2 and a cube 10 standing 5 above it, over its middle.
  const { by, view } = await viewOf([...block("plate", 100, 100, 2), ...block("cube", 10, 10, 10, [45, 45, 7])]);
  const plate = by.get("plate");
  const cube = by.get("cube");
  const face = (b: any, z: number) => b.faces.findIndex((f: any) => f.plane && Math.abs(Math.abs(f.normal[2]) - 1) < 1e-6 && Math.abs(f.center[2] - z) < 1e-6);
  const rows = measureRows(view, [{ kind: "face", body: "plate", face: face(plate, 2) } as any, { kind: "face", body: "cube", face: face(cube, 7) } as any], false);
  check("a plate's top and a cube's bottom 5 over it: 5 apart at their nearest", near(value(rows, /^Minimum distance/), 5), rows.map((r) => `${r.name} ${r.value}`));
  const plateEdge = plate.edges.findIndex((e: any) => e.type === "LINE" && Math.abs(Math.abs(e.dir[0]) - 1) < 1e-6 && Math.abs(e.mid[1]) < 1e-6 && Math.abs(e.mid[2] - 2) < 1e-6);
  const cubeEdge = cube.edges.findIndex((e: any) => e.type === "LINE" && Math.abs(Math.abs(e.dir[2]) - 1) < 1e-6 && Math.abs(e.mid[0] - 45) < 1e-6 && Math.abs(e.mid[1] - 45) < 1e-6);
  const rows2 = measureRows(view, [{ kind: "edge", body: "plate", edge: plateEdge } as any, { kind: "edge", body: "cube", edge: cubeEdge } as any], false);
  check("two edges crossing at a slant, apart: their nearest points' distance", near(value(rows2, /^Minimum distance/), Math.hypot(45, 5)), rows2.map((r) => `${r.name} ${r.value}`));
  const top = face(cube, 17);
  const upright = cube.edges.findIndex((e: any) => e.type === "LINE" && Math.abs(Math.abs(e.dir[2]) - 1) < 1e-6);
  const flat = cube.edges.findIndex((e: any) => e.type === "LINE" && Math.abs(e.dir[2]) < 1e-6 && Math.abs(e.mid[2] - 17) < 1e-6);
  const a1 = value(measureRows(view, [{ kind: "edge", body: "cube", edge: upright } as any, { kind: "face", body: "cube", face: top } as any], false), /^Angle/);
  const a2 = value(measureRows(view, [{ kind: "edge", body: "cube", edge: flat } as any, { kind: "face", body: "cube", face: top } as any], false), /^Angle/);
  check("an upright edge with the top face: 90 degrees; an edge lying in it: 0", near(a1, 90) && near(a2, 0), { a1, a2 });
}
{
  // Two pins, r 5 and r 3, their axes 30 apart.
  const { by, view } = await viewOf([...cylinder("p1", 5, 10, 0, 0), ...cylinder("p2", 3, 10, 30, 0)]);
  const ring = (id: string) => by.get(id).edges.findIndex((e: any) => e.type === "CIRCLE" && Math.abs(e.mid[2] - 10) < 1e-6);
  const side = (id: string) => by.get(id).faces.findIndex((f: any) => !f.plane);
  const rows = measureRows(view, [{ kind: "edge", body: "p1", edge: ring("p1") } as any, { kind: "edge", body: "p2", edge: ring("p2") } as any], false);
  check("two pins' top circles: their centres 30 apart", near(value(rows, /^Distance \(centers\)/), 30), rows.map((r) => `${r.name} ${r.value}`));
  const rows2 = measureRows(view, [{ kind: "face", body: "p1", face: side("p1") } as any, { kind: "face", body: "p2", face: side("p2") } as any], false);
  check("two pins' sides: 22 apart at their nearest (to the mesh's fineness)", near(value(rows2, /^Minimum distance/), 22, 0.1), rows2.map((r) => `${r.name} ${r.value}`));
}
done();
