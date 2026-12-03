// Run: npx tsx tests/projectcolours.test.ts
// A project file's colours written short ("#f80") or with a see-through part ("#ff880080") were kept as they were,
// and GLB and 3MF wrote them as they came: a GLB colour of null (not a valid file), a 3MF one of "#F80FF".
import { check, done } from "./kit";
import { parseProject } from "../src/doc/store";
import { glb, unzip } from "../src/io/formats";
import { exportThreeMF } from "../src/io/threemf";

const doc = parseProject(JSON.stringify({ format: "super", version: 2, name: "x", features: [], colors: { a: "#f80", b: "#ff880080", c: "#123456", d: "red" }, customMaterials: [{ id: "m", name: "m", density: 1, color: "#abc" }] }));
check("read in, a project's colours are #rrggbb (a bad one dropped)", JSON.stringify(doc.colors) === JSON.stringify({ a: "#ff8800", b: "#ff8800", c: "#123456" }) && doc.customMaterials?.[0].color === "#aabbcc", { colors: doc.colors, material: doc.customMaterials?.[0].color });
const tri = { positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), indices: new Uint32Array([0, 1, 2]) };
const out = glb([{ name: "a", ...tri, color: doc.colors!.a }, { name: "b", ...tri, color: doc.colors!.b }], "t");
const len = new DataView(out.buffer, out.byteOffset).getUint32(12, true);
const json = JSON.parse(new TextDecoder().decode(out.subarray(20, 20 + len)));
const factors = json.materials.map((m: { pbrMetallicRoughness: { baseColorFactor: unknown[] } }) => m.pbrMetallicRoughness.baseColorFactor);
check("...and a GLB of them has numbers for colours", factors.flat().every((v: unknown) => typeof v === "number" && Number.isFinite(v)), factors);
const z = await exportThreeMF([{ name: "a", ...tri, color: doc.colors!.a }, { name: "b", ...tri, color: doc.colors!.b }], "t", new Blob([]));
const model = new TextDecoder().decode((await unzip(new Uint8Array(await z.arrayBuffer()))).get("3D/3dmodel.model"));
const shown = [...model.matchAll(/displaycolor="([^"]*)"/g)].map((m) => m[1]);
check("...a 3MF of them #RRGGBBAA", shown.length > 0 && shown.every((c) => /^#[0-9A-F]{8}$/.test(c)), shown);
done();
