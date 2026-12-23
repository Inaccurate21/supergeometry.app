// Run: npx tsx tests/bendexact.test.ts
//
// Bend with "Result: Exact solid" (etap 23): the bent mesh made a solid of true faces - a plate bent its whole
// length: 4 flat faces and 2 true cylinders (inner and outer), closed, its volume kept; only a stretch of it bent:
// the straight parts flat, the bend round.
import { getOC } from "replicad";
import { bendMesh, subdivide } from "../src/tools/bodies16";
import { meshToSolid } from "../src/mesh2cad/convert";
import { check, done } from "./kit";

const oc = getOC() as any;
function boxMesh(lo: number[], hi: number[]) {
  const positions: number[] = [];
  for (const z of [lo[2], hi[2]]) for (const y of [lo[1], hi[1]]) for (const x of [lo[0], hi[0]]) positions.push(x, y, z);
  const q = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  const indices = q.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]);
  return { positions, indices };
}
const toTris = (m: { positions: number[]; indices: number[] }) => {
  const t = new Float64Array(m.indices.length * 3);
  m.indices.forEach((v, i) => t.set(m.positions.slice(v * 3, v * 3 + 3), i * 3));
  return t;
};
const solid = (m: { positions: number[]; indices: number[] }) => {
  const { brep, report } = meshToSolid(oc, toTris(m));
  const shape = oc.BRepToolsWrapper.Read(brep);
  const valid = new oc.BRepCheck_Analyzer(shape, true, false, false).IsValid();
  return { report, valid };
};
{
  // 100 × 20 × 5 bent 90° towards +Z: the middle layer keeps its length, so the volume stays 10 000 mm³.
  const bent = bendMesh(subdivide(boxMesh([0, 0, 0], [100, 20, 5]), 100 / 48), { along: [1, 0, 0], toward: [0, 0, 1], angle: 90 });
  const { report: r, valid } = solid(bent);
  check("whole length: 4 flat faces and 2 cylinders, closed, valid, volume kept", r.closed && valid && r.faces.plane === 4 && r.faces.cylinder === 2 && Object.keys(r.faces).length === 2 && Math.abs(r.volume - 10000) < 1e-3 && r.facetRegions === 0, JSON.stringify({ ...r, threads: undefined }));
  check("the mesh's points on its true faces (within 1e-9 mm)", r.maxDeviation < 1e-9, r.maxDeviation);
}
{
  // Only 40 to 60 bent (45°): the ends stay flat, the bend in between round.
  const bent = bendMesh(subdivide(boxMesh([0, 0, 0], [100, 20, 5]), 20 / 48), { along: [1, 0, 0], toward: [0, 0, 1], angle: 45, from: 40, to: 60 });
  const { report: r, valid } = solid(bent);
  check("a stretch: flat ends, the bend 2 cylinders, closed, valid, volume kept (to 0.05 mm³: the flat sides meet the round in mesh steps)", r.closed && valid && r.faces.cylinder === 2 && r.faces.plane >= 8 && Object.keys(r.faces).every((k) => k === "plane" || k === "cylinder") && Math.abs(r.volume - 10000) < 0.05, JSON.stringify({ ...r, threads: undefined }));
}
done();
