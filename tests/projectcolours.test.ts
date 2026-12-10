// Run: npx tsx tests/projectcolours.test.ts
// A project file's colours written short ("#f80") or with a see-through part ("#ff880080") were kept as they were,
// and GLB and 3MF wrote them as they came: a GLB colour of null (not a valid file), a 3MF one of "#F80FF".
import { check, done } from "./kit";
import { parseProject, renameBodies } from "../src/doc/store";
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
// Merge history gives a pattern's copies new ids: what is said of each goes with it, its joints and drawings too.
const merged = parseProject(JSON.stringify({
  format: "super", version: 2, name: "gears", features: [], hidden: ["p:g:1"], names: { "p:g:0": "Planet 2" }, colors: { "p:g:0": "#ff8800" }, folders: [{ id: "f", name: "Planets", items: ["g", "p:g:0"] }],
  joints: [{ id: "j", name: "Hinge 01", type: "hinge", a: "sun", b: "p:g:0", origin: [0, 0, 0], axis: [0, 0, 1], refB: { body: "p:g:0", center: [0, 0, 0], normal: [0, 0, 1], area: 1 } }],
  ground: "p:g:1", drawings: [{ id: "d", bodies: ["sun", "p:g:0"] }], pins: [{ text: "5 mm", at: [0, 0, 0], of: [{ kind: "body", body: "p:g:0" }] }],
}));
renameBodies(merged, new Map([["p:g:0", "import-a"], ["p:g:1", "import-b"]]));
check(
  "bodies given new ids keep their name, colour, folder, hidden, joint, place standing still, drawing and pinned measurement",
  merged.names["import-a"] === "Planet 2" && merged.colors?.["import-a"] === "#ff8800" && merged.folders?.[0].items.join() === "g,import-a" && merged.hidden.join() === "import-b" &&
    merged.joints?.[0].b === "import-a" && merged.joints?.[0].a === "sun" && merged.joints?.[0].refB?.body === "import-a" && merged.ground === "import-b" && merged.drawings?.[0].bodies?.join() === "sun,import-a" && merged.pins[0].of?.[0].body === "import-a",
  { joints: merged.joints, ground: merged.ground, drawings: merged.drawings, pins: merged.pins },
);
done();
