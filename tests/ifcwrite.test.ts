// Run: npx tsx tests/ifcwrite.test.ts
// IFC out (io/ifcWrite.ts): a flat face written as one polygon with its holes, hollows and open surfaces told apart,
// texts and ids as the format has them - and the file read back by the web-ifc library, with the bodies' sizes.
import * as WebIFC from "web-ifc";
import { ifcFile, ifcId, ifcText, solidsOf, type IfcBody } from "../src/io/ifcWrite";
import { check, done } from "./kit";

type P = [number, number, number];
/** A box's mesh, each side with points of its own (as the app's meshes are); `inward`: looking in, a hollow. */
function box(a: P, b: P, inward = false): { positions: number[]; indices: number[] } {
  const positions: number[] = [];
  const indices: number[] = [];
  const at = (i: number): P => [i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]];
  for (const q of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) {
    const n = positions.length / 3;
    for (const i of q) positions.push(...at(i));
    indices.push(...(inward ? [n, n + 2, n + 1, n, n + 3, n + 2] : [n, n + 1, n + 2, n, n + 2, n + 3]));
  }
  return { positions, indices };
}
const join = (...m: { positions: number[]; indices: number[] }[]) => {
  const out = { positions: [] as number[], indices: [] as number[] };
  for (const x of m) {
    const n = out.positions.length / 3;
    out.positions.push(...x.positions);
    out.indices.push(...x.indices.map((i) => i + n));
  }
  return out;
};
/** A plate w x h x t with a round hole through it, its walls and flat faces made of triangles. */
function plate(w: number, h: number, t: number, r: number, n = 32) {
  const positions: number[] = [];
  const indices: number[] = [];
  const put = (p: P) => positions.push(...p) / 3 - 1;
  const ring = (z: number) => Array.from({ length: n }, (_, i): P => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n), z]);
  const edge = (z: number) => Array.from({ length: n }, (_, i): P => {
    const [c, s] = [Math.cos((2 * Math.PI * i) / n), Math.sin((2 * Math.PI * i) / n)];
    const k = Math.min(w / 2 / Math.abs(c), h / 2 / Math.abs(s));
    return [c * k, s * k, z];
  });
  const quad = (a: P, b: P, c: P, d: P) => {
    const i = [a, b, c, d].map(put);
    indices.push(i[0], i[1], i[2], i[0], i[2], i[3]);
  };
  const [i0, i1, o0, o1] = [ring(0), ring(t), edge(0), edge(t)];
  for (let k = 0; k < n; k++) {
    const l = (k + 1) % n;
    quad(i1[k], o1[k], o1[l], i1[l]);
    quad(i0[k], i0[l], o0[l], o0[k]);
    quad(o0[k], o0[l], o1[l], o1[k]);
    quad(i0[k], i1[k], i1[l], i0[l]);
  }
  return { positions, indices };
}

const cube = solidsOf(box([0, 0, 0], [10, 20, 30]));
check("a box is one solid of six four-cornered faces", cube.solids.length === 1 && !cube.open.length && cube.solids[0].outer.length === 6 && cube.solids[0].outer.every((f) => f.length === 1 && f[0].length === 4));
check("its volume", Math.abs(cube.volume - 6000) < 1e-6, String(cube.volume));

// (Corners cut off the square's rim: 45 degrees falls on the corners with 32 parts.)
const p = solidsOf(plate(60, 60, 5, 10));
const flat = p.solids[0].outer.filter((f) => f.length === 2);
check("a plate's top and bottom are polygons with the hole in them", p.solids.length === 1 && flat.length === 2 && flat.every((f) => f[1].length === 32), JSON.stringify(p.solids[0].outer.map((f) => f.map((r) => r.length))));
check("its four sides are one face each, the hole's wall its facets", p.solids[0].outer.length === 2 + 4 + 32, String(p.solids[0].outer.length));

const hollow = solidsOf(join(box([0, 0, 0], [30, 30, 30]), box([10, 10, 10], [20, 20, 20], true)));
check("a hollow inside is a void of the solid", hollow.solids.length === 1 && hollow.solids[0].voids.length === 1 && Math.abs(hollow.volume - 26000) < 1e-6);
const two = solidsOf(join(box([0, 0, 0], [10, 10, 10]), box([20, 0, 0], [30, 10, 10])));
check("two pieces are two solids", two.solids.length === 2 && Math.abs(two.volume - 2000) < 1e-6);
const lid = box([0, 0, 0], [10, 10, 10]);
const open = solidsOf({ positions: lid.positions, indices: lid.indices.slice(6) });
check("a box with a side missing is an open surface", !open.solids.length && open.open.length === 1);

check("texts: Polish letters by their numbers, quotes doubled", ifcText("Płyta 'A'\\B") === "'P\\X2\\0142\\X0\\yta ''A''\\\\B'", ifcText("Płyta 'A'\\B"));
const ids = Array.from({ length: 3000 }, (_, i) => ifcId(`x/${i}`));
check("ids: 22 letters of the format's, all different, the same again", new Set(ids).size === 3000 && ids.every((v) => /^[0-3][0-9A-Za-z_$]{21}$/.test(v)) && ifcId("x/7") === ids[7]);

const bodies: IfcBody[] = [
  { id: "a", name: "Płyta z otworem", ...plate(600, 600, 50, 100), color: "#ff0000", material: "Stal" },
  { id: "b", name: "Pudełko", ...join(box([1000, 0, 0], [1300, 300, 300]), box([1100, 100, 100], [1200, 200, 200], true)), color: "#0000ff", opacity: 0.5, material: "Stal" },
  { id: "c", name: "Powłoka", positions: lid.positions.map((v) => v * 100 + 5000), indices: lid.indices.slice(6) },
];
const text = ifcFile("Próba", bodies, new Date(0));
check("plain ASCII", /^[\x0a\x20-\x7e]*$/.test(text));
check("every number named is there", (() => {
  const have = new Set([...text.matchAll(/^#(\d+)=/gm)].map((m) => m[1]));
  return [...text.matchAll(/[(,]#(\d+)/g)].every((m) => have.has(m[1]));
})());
check("the same bodies again: the same file", ifcFile("Próba", bodies, new Date(0)) === text);

const api = new WebIFC.IfcAPI();
await api.Init();
const model = api.OpenModel(new TextEncoder().encode(text));
check("web-ifc opens it, as IFC4", model >= 0 && api.GetModelSchema(model) === "IFC4", api.GetModelSchema(model));
const proxies = api.GetLineIDsWithType(model, WebIFC.IFCBUILDINGELEMENTPROXY);
const names = Array.from({ length: proxies.size() }, (_, i) => api.GetLine(model, proxies.get(i)).Name.value);
check("each body an element with its name", names.join() === "Płyta z otworem,Pudełko,Powłoka", names.join());
const got: { colour: number[]; volume: number; box: number[] }[] = [];
api.StreamAllMeshes(model, (mesh: any) => {
  const r = { colour: [] as number[], volume: 0, box: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9] };
  for (let i = 0; i < mesh.geometries.size(); i++) {
    const g = mesh.geometries.get(i);
    const geom = api.GetGeometry(model, g.geometryExpressID);
    const v = api.GetVertexArray(geom.GetVertexData(), geom.GetVertexDataSize());
    const ix = api.GetIndexArray(geom.GetIndexData(), geom.GetIndexDataSize());
    const m = g.flatTransformation;
    const at = (k: number) => {
      const [x, y, z] = [v[k * 6], v[k * 6 + 1], v[k * 6 + 2]];
      const w = [0, 1, 2].map((c) => (m[c] * x + m[4 + c] * y + m[8 + c] * z + m[12 + c]) * 1000);
      return [w[0], -w[2], w[1]];
    };
    for (let t = 0; t < ix.length; t += 3) {
      const [a, b, c] = [at(ix[t]), at(ix[t + 1]), at(ix[t + 2])];
      r.volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
      for (const q of [a, b, c]) for (let k = 0; k < 3; k++) (r.box[k] = Math.min(r.box[k], q[k])), (r.box[k + 3] = Math.max(r.box[k + 3], q[k]));
    }
    r.colour = [g.color.x, g.color.y, g.color.z, g.color.w];
  }
  got.push(r);
});
const near = (a: number[], b: number[], e: number) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= e);
const hole = 0.5 * 32 * Math.sin((2 * Math.PI) / 32) * 100 * 100;
check("the plate: its size, volume and colour", near(got[0]?.box ?? [], [-300, -300, 0, 300, 300, 50], 0.01) && Math.abs(got[0].volume - (360000 - hole) * 50) < 2000 && near(got[0].colour, [1, 0, 0, 1], 0.01), JSON.stringify(got[0]));
check("the box: hollow, half see-through", Math.abs((got[1]?.volume ?? 0) - 26e6) < 1000 && near(got[1].colour, [0, 0, 1, 0.5], 0.01), JSON.stringify(got[1]));
check("the open surface is there", near(got[2]?.box ?? [], [5000, 5000, 5000, 6000, 6000, 6000], 0.05), JSON.stringify(got[2]));
api.CloseModel(model);
done();
