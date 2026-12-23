// Run: npx tsx tests/refoldexact.test.ts
//
// Refold made an exact solid (etap 23): the refolded mesh turned into true faces - the flat parts flat, each bend
// two true cylinders (inside and outside), closed and valid, its volume what the mesh holds; a hole cut while flat
// stays a hole through the solid.
import { getOC } from "replicad";
import { flatSlab, refold, sliceForBends } from "../src/production/refold";
import { meshToSolid } from "../src/mesh2cad/convert";
import type { Vec2 } from "../src/doc/types";
import { check, done } from "./kit";

const oc = getOC() as any;
const toTris = (m: { positions: number[]; indices: number[] }) => {
  const t = new Float64Array(m.indices.length * 3);
  m.indices.forEach((v, i) => t.set(m.positions.slice(v * 3, v * 3 + 3), i * 3));
  return t;
};
const meshVolume = (m: { positions: number[]; indices: number[] }) => {
  let v = 0;
  const p = m.positions;
  for (let i = 0; i < m.indices.length; i += 3) {
    const [a, b, c] = [m.indices[i] * 3, m.indices[i + 1] * 3, m.indices[i + 2] * 3];
    v += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
  }
  return Math.abs(v);
};
const solid = (m: { positions: number[]; indices: number[] }) => {
  const { brep, report } = meshToSolid(oc, toTris(m));
  const shape = oc.BRepToolsWrapper.Read(brep);
  const valid = new oc.BRepCheck_Analyzer(shape, true, false, false).IsValid();
  return { report, valid };
};
const T = 2;
const k = 0.44;
const allowance = (Math.PI / 2) * (2 + k * T);
{
  const bends = [{ a: [60, 0] as Vec2, b: [60, 20] as Vec2, angle: 90, up: true, allowance }];
  const bent = refold(sliceForBends(flatSlab([[0, 0], [100, 0], [100, 20], [0, 20]], [], T), bends, Math.max(0.2, allowance / 10)), bends, T, k);
  const { report: r, valid } = solid(bent);
  console.log(JSON.stringify({ ...r, threads: undefined }));
  check("one bend: closed, valid, flat faces and 2 cylinders, nothing left as facets", r.closed && valid && r.faces.cylinder === 2 && r.faces.plane >= 6 && Object.keys(r.faces).every((x) => x === "plane" || x === "cylinder") && r.facetRegions === 0, JSON.stringify({ ...r, threads: undefined }));
  check("…its volume the mesh's (within 0.1%)", Math.abs(r.volume - meshVolume(bent)) / meshVolume(bent) < 1e-3, [r.volume, meshVolume(bent)]);
}
{
  const bends = [
    { a: [30, 0] as Vec2, b: [30, 20] as Vec2, angle: 90, up: true, allowance },
    { a: [90, 0] as Vec2, b: [90, 20] as Vec2, angle: 90, up: true, allowance },
  ];
  const hole: Vec2[] = [[55, 5], [65, 5], [65, 15], [55, 15]];
  const bent = refold(sliceForBends(flatSlab([[0, 0], [120, 0], [120, 20], [0, 20]], [hole], T), bends, Math.max(0.2, allowance / 10)), bends, T, k);
  const { report: r, valid } = solid(bent);
  console.log(JSON.stringify({ ...r, threads: undefined }));
  check("a U with a hole: closed, valid, 4 cylinders, the rest flat", r.closed && valid && r.faces.cylinder === 4 && Object.keys(r.faces).every((x) => x === "plane" || x === "cylinder") && r.facetRegions === 0, JSON.stringify({ ...r, threads: undefined }));
  check("…its volume the mesh's (within 0.1%)", Math.abs(r.volume - meshVolume(bent)) / meshVolume(bent) < 1e-3, [r.volume, meshVolume(bent)]);
}
done();
