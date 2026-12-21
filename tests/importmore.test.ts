// Run: npx tsx tests/importmore.test.ts
// Files of other programs brought in: BRep (the geometry kernel's own text), FreeCAD documents (a zip of such
// shapes), glTF / GLB meshes. Every file here is made by the test itself.
import { getOC } from "replicad";
import type { Feature } from "../src/doc/types";
import { glb } from "../src/io/formats";
import { gltfTriangles, readFcstd, stlOfTriangles } from "../src/io/moreFormats";
import { after, block, bodies, check, circle, done, extrude, sketch, volume, XY } from "./kit";

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");
const text = (s: string) => new TextEncoder().encode(s);

// ---------------------------------------------------------------- STL with a corner that is not a number
// (Already in a project, or come in some other way: the kernel's reader never came back from it.)
{
  const bin = new Uint8Array(84 + 50);
  const dv = new DataView(bin.buffer);
  dv.setUint32(80, 1, true);
  [NaN, 0, 0, 1, 0, 0, 0, 1, 0].forEach((x, k) => dv.setFloat32(96 + k * 4, x, true));
  const r = await after([{ id: "nan", name: "nan", type: "import", format: "stl", fileName: "nan.stl", data: b64(bin), apart: true, round: true } as Feature]);
  check("an STL with a corner that is not a number: refused with a message, no hang", r.errors.some((e) => /not numbers/.test(e)) && bodies().size === 0, r.errors);
}

// ---------------------------------------------------------------- BRep
// A block with a hole through it, written as BRep text and read back: the same solid, to the last digit.
const s2 = sketch("s2", XY(), [circle("c", 20, 15, 5)]);
await after([...block("b", 40, 30, 10), s2, extrude("hole", s2, 10, "cut", { target: "b" })], "b");
const solid = bodies().get("b")!;
const v0 = volume(solid);
const faces0 = solid.faces.length;
const brep = text((getOC() as any).BRepToolsWrapper.Write(solid.wrapped));
{
  const f = { id: "imp", name: "part.brep", type: "import", format: "brep", fileName: "part.brep", data: b64(brep), apart: true } as unknown as Feature;
  const { errors, body } = await after([f], "imp");
  check("a BRep file: the same solid, exactly (its volume and its faces, the hole a round face)", !errors.length && Math.abs(volume(body) - v0) < 1e-9 && body!.faces.length === faces0 && body!.faces.some((x) => x.geomType === "CYLINDRE"), `${volume(body)} / ${v0}, ${body?.faces.length} / ${faces0} faces ${errors.join("; ")}`);
  const bad = { ...f, id: "bad", data: b64(text("not a brep at all")) } as unknown as Feature;
  const r = await after([bad], "bad");
  check("a file that isn't BRep: said, not a crash", r.errors.length === 1 && /couldn't be read/.test(r.errors[0]), r.errors.join("; "));
}

// ------------------------------------------------------------- FreeCAD
/** A zip of files, stored as they are (what the reader needs: names, sizes, where each starts). */
function zip(files: [string, Uint8Array][]): Uint8Array {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let at = 0;
  for (const [name, data] of files) {
    const n = text(name);
    const local = new Uint8Array(30 + n.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, n.length, true);
    local.set(n, 30);
    const c = new Uint8Array(46 + n.length);
    const cv = new DataView(c.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, n.length, true);
    cv.setUint32(42, at, true);
    c.set(n, 46);
    parts.push(local, data);
    central.push(c);
    at += local.length + data.length;
  }
  const size = central.reduce((a, c) => a + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, size, true);
  ev.setUint32(16, at, true);
  const out = new Uint8Array(at + size + 22);
  let o = 0;
  for (const p of [...parts, ...central, end]) (out.set(p, o), (o += p.length));
  return out;
}
const obj = (name: string, label: string, file: string | null, extra = "") =>
  `<Object name="${name}"><Properties Count="3"><Property name="Label" type="App::PropertyString"><String value="${label}"/></Property>${file ? `<Property name="Shape" type="Part::PropertyPartShape"><Part file="${file}"/></Property>` : ""}${extra}</Properties></Object>`;
const view = (name: string, on: boolean) => `<ViewProvider name="${name}" expanded="0"><Properties Count="1"><Property name="Visibility" type="App::PropertyBool"><Bool value="${on}"/></Property></Properties></ViewProvider>`;
const docXml = `<?xml version='1.0' encoding='utf-8'?><Document SchemaVersion="4"><Objects Count="4"><Object type="PartDesign::Body" name="Body" id="1"/><Object type="PartDesign::Pad" name="Pad" id="2"/><Object type="PartDesign::Pocket" name="Pocket" id="3"/><Object type="Part::Box" name="Box" id="4"/></Objects><ObjectData Count="4">${obj("Body", "Bracket &amp; plate", "Body.Shape.brp", `<Property name="Group" type="App::PropertyLinkList"><LinkList count="2"><Link value="Pad"/><Link value="Pocket"/></LinkList></Property>`)}${obj("Pad", "Pad", "Pad.Shape.brp")}${obj("Pocket", "Pocket", "Pocket.Shape.brp", `<Property name="BaseFeature" type="App::PropertyLink"><Link value="Pad"/></Property>`)}${obj("Box", "Helper box", "Box.Shape.brp")}</ObjectData></Document>`;
const guiXml = `<?xml version='1.0' encoding='utf-8'?><Document SchemaVersion="1"><ViewProviderData Count="4">${view("Body", true)}${view("Pad", false)}${view("Pocket", true)}${view("Box", false)}</ViewProviderData></Document>`;
{
  const file = zip([["Document.xml", text(docXml)], ["GuiDocument.xml", text(guiXml)], ["Body.Shape.brp", brep], ["Pad.Shape.brp", brep], ["Pocket.Shape.brp", brep], ["Box.Shape.brp", brep]]);
  const shapes = await readFcstd(file);
  check("a FreeCAD document: the Body on show comes in, by its label - not its own Pad and Pocket, not the hidden box", shapes.length === 1 && shapes[0].name === "Bracket & plate" && shapes[0].brep.length === brep.length, shapes.map((s) => s.name).join(", "));
  const f = { id: "fc", name: shapes[0].name, type: "import", format: "brep", fileName: "x.FCStd", data: b64(shapes[0].brep), apart: true } as unknown as Feature;
  const { errors, body } = await after([f], "fc");
  check("…and it is the exact solid FreeCAD kept", !errors.length && Math.abs(volume(body) - v0) < 1e-9, `${volume(body)} ${errors.join("; ")}`);
  // Saved without the window (no view data): what nothing else is made from - the Body and the box, not the Pad.
  const bare = await readFcstd(zip([["Document.xml", text(docXml)], ["Body.Shape.brp", brep], ["Pad.Shape.brp", brep], ["Pocket.Shape.brp", brep], ["Box.Shape.brp", brep]]));
  check("with no view data in the file: every shape nothing else is made from", bare.map((s) => s.name).sort().join() === "Bracket & plate,Helper box", bare.map((s) => s.name).join(", "));
  let said = "";
  try {
    await readFcstd(zip([["Document.xml", text(docXml)], ["GuiDocument.xml", text(guiXml.replace(/value="true"/g, 'value="false"'))], ["Body.Shape.brp", brep]]));
  } catch (e) {
    said = (e as Error).message;
  }
  check("nothing on show: said so", /no shapes on show/.test(said), said);
  try {
    said = "";
    await readFcstd(zip([["hello.txt", text("hi")]]));
  } catch (e) {
    said = (e as Error).message;
  }
  check("a zip that is not a FreeCAD document: said so", /isn't a FreeCAD document/.test(said), said);
}

// ---------------------------------------------------------- glTF / GLB
{
  // A pyramid in millimetres, Z up, saved as this app saves a GLB (metres, Y up) and read back: where it was.
  const positions = new Float32Array([0, 0, 0, 40, 0, 0, 0, 30, 0, 0, 0, 20]);
  const indices = new Uint32Array([0, 2, 1, 0, 1, 3, 1, 2, 3, 0, 3, 2]);
  const file = glb([{ name: "Pyramid", positions, indices }], "test");
  const tris = gltfTriangles(file);
  const want = [...indices].map((i) => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]]);
  const worst = Math.max(...tris.flat().map((p, k) => Math.max(...p.map((x, j) => Math.abs(x - want[k][j])))));
  check("a GLB saved by this app and read back: the same four triangles, in millimetres with Z up", tris.length === 4 && worst < 1e-3, `${tris.length} triangles, off by ${worst}`);
  const stl = stlOfTriangles(tris);
  const f = { id: "g", name: "g.glb", type: "import", format: "stl", fileName: "g.glb", data: b64(stl), apart: true, round: true } as unknown as Feature;
  const { errors, body } = await after([f], "g");
  check("…and it comes in as a closed solid of the pyramid's volume (40 x 30 x 20 / 6)", !errors.length && Math.abs(volume(body) - 4000) < 0.5, `${volume(body)} ${errors.join("; ")}`);

  // A .gltf as text with its data inside it: one triangle, its node moved 1 m along X and turned upright.
  const buf = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const json = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ translation: [1, 0, 0], children: [1] }, { mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3" }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }],
    buffers: [{ byteLength: 36, uri: `data:application/octet-stream;base64,${b64(new Uint8Array(buf.buffer))}` }],
  };
  const t2 = gltfTriangles(text(JSON.stringify(json)));
  // Metres, Y up: (0,0,0) (1,0,0) (0,1,0) moved +1 in X  =>  mm, Z up: (1000,0,0) (2000,0,0) (1000,0,1000).
  const want2 = [[1000, 0, 0], [2000, 0, 0], [1000, 0, 1000]];
  check("a .gltf with its data inside and no index list: its triangle where its node puts it, Y up made Z up", t2.length === 1 && t2[0].every((p, k) => p.every((x, j) => Math.abs(x - want2[k][j]) < 1e-6)), JSON.stringify(t2));
  let said = "";
  try {
    gltfTriangles(text(JSON.stringify({ ...json, buffers: [{ byteLength: 36, uri: "mesh.bin" }] })));
  } catch (e) {
    said = (e as Error).message;
  }
  check("a .gltf that keeps its meshes in a file beside it: said what to do", /one \.glb file/.test(said), said);
  try {
    said = "";
    gltfTriangles(text(JSON.stringify({ ...json, extensionsRequired: ["KHR_draco_mesh_compression"] })));
  } catch (e) {
    said = (e as Error).message;
  }
  check("compressed meshes: said", /compressed/.test(said), said);

  // The same triangle with its second corner given in glTF's sparse form (its place and its value kept apart from
  // the rest): put where the sparse values say. With no data of its own, the rest are zeros.
  const pts = new Float32Array([0, 0, 0, 0.5, 0, 0, 0, 1, 0, 1, 0, 0]); // the base, then the sparse value
  const sparse = {
    ...json,
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3", sparse: { count: 1, indices: { bufferView: 1, componentType: 5121 }, values: { bufferView: 2 } } }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }, { buffer: 0, byteOffset: 48, byteLength: 1 }, { buffer: 0, byteOffset: 36, byteLength: 12 }],
    buffers: [{ byteLength: 52, uri: `data:application/octet-stream;base64,${b64(new Uint8Array([...new Uint8Array(pts.buffer), 1, 0, 0, 0]))}` }],
  };
  let t3: number[][][] = [];
  try {
    t3 = gltfTriangles(text(JSON.stringify(sparse)));
  } catch (e) {
    said = (e as Error).message;
  }
  check("a glTF corner given in sparse form: where the sparse value puts it (it stayed at the base place)", t3.length === 1 && t3[0].every((p, k) => p.every((x, j) => Math.abs(x - want2[k][j]) < 1e-6)), JSON.stringify(t3));
  const noBase = { ...sparse, accessors: [{ ...sparse.accessors[0], bufferView: undefined }] };
  // (Zeros, then two corners from the sparse values.)
  const two = { ...noBase, accessors: [{ ...noBase.accessors[0], sparse: { count: 2, indices: { bufferView: 1, componentType: 5121 }, values: { bufferView: 2 } } }], bufferViews: [sparse.bufferViews[0], { buffer: 0, byteOffset: 48, byteLength: 2 }, { buffer: 0, byteOffset: 24, byteLength: 24 }] };
  const pts2 = new Float32Array([0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0]);
  two.buffers = [{ byteLength: 52, uri: `data:application/octet-stream;base64,${b64(new Uint8Array([...new Uint8Array(pts2.buffer), 2, 1, 0, 0]))}` }];
  try {
    t3 = gltfTriangles(text(JSON.stringify(two)));
  } catch (e) {
    said = (e as Error).message;
    t3 = [];
  }
  check("…and with no data but the sparse values: those corners, the others at the origin", t3.length === 1 && t3[0].every((p, k) => p.every((x, j) => Math.abs(x - want2[k][j]) < 1e-6)), `${JSON.stringify(t3)} ${said}`);
}

// ---------------------------------------------------------- a hollow mesh
{
  // A 20 mm cube with a 10 mm void inside (the void's triangles facing into it), and a 30 mm cube with two 5 mm
  // voids: one solid each, the voids left out. (They came in as loose triangles Repair could not close.)
  const box = (s: number, o: number[], inward = false) => {
    const P = (x: number, y: number, z: number) => [o[0] + x * s, o[1] + y * s, o[2] + z * s];
    const q = [[P(0, 0, 0), P(0, 1, 0), P(1, 1, 0), P(1, 0, 0)], [P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1)], [P(0, 0, 0), P(1, 0, 0), P(1, 0, 1), P(0, 0, 1)], [P(0, 1, 0), P(0, 1, 1), P(1, 1, 1), P(1, 1, 0)], [P(0, 0, 0), P(0, 0, 1), P(0, 1, 1), P(0, 1, 0)], [P(1, 0, 0), P(1, 1, 0), P(1, 1, 1), P(1, 0, 1)]];
    return q.flatMap(([a, b, c, d]) => (inward ? [[a, c, b], [a, d, c]] : [[a, b, c], [a, c, d]]));
  };
  for (const [name, tris, want] of [["one void", [...box(20, [0, 0, 0]), ...box(10, [5, 5, 5], true)], 7000], ["two voids", [...box(30, [0, 0, 0]), ...box(5, [5, 5, 5], true), ...box(5, [20, 20, 20], true)], 26750]] as const) {
    for (const round of [true, false]) {
      const f = { id: "h", name: "h.stl", type: "import", format: "stl", fileName: "h.stl", data: b64(stlOfTriangles(tris as number[][][])), apart: true, ...(round ? { round } : {}) } as unknown as Feature;
      const { errors, body } = await after([f], "h");
      check(`a hollow mesh (${name}${round ? "" : ", an older insert"}): one solid, ${want} mm3`, !errors.length && bodies().size === 1 && body?.constructor.name === "Solid" && Math.abs(volume(body) - want) < 1e-6, `${body?.constructor.name} ${volume(body)} ${errors.join("; ")}`);
    }
  }
  // Split through the void: the two pieces add up (20 x 20 x 3 below, the rest with the void above).
  const f = { id: "h", name: "h.stl", type: "import", format: "stl", fileName: "h.stl", data: b64(stlOfTriangles([...box(20, [0, 0, 0]), ...box(10, [5, 5, 5], true)])), apart: true, round: true } as unknown as Feature;
  const { errors } = await after([f, { id: "sp", name: "sp", type: "split", body: "h", plane: { origin: [0, 0, 3], normal: [0, 0, 1], xDir: [1, 0, 0] } } as unknown as Feature]);
  const vs = [...bodies().values()].map((b) => volume(b)).sort((a, b) => a - b);
  check("…split across it: 1200 and 5800 mm3", !errors.length && vs.length === 2 && Math.abs(vs[0] - 1200) < 1e-6 && Math.abs(vs[1] - 5800) < 1e-6, `${vs} ${errors.join("; ")}`);
  // Two separate cubes written inside out, or one of them so (not a void: neither is inside the other): two solids
  // of 1000 mm3 each. (They came in as loose faces, with no volume or a negative one.)
  for (const [name, tris] of [["both", [...box(10, [0, 0, 0], true), ...box(10, [20, 0, 0], true)]], ["one", [...box(10, [0, 0, 0]), ...box(10, [20, 0, 0], true)]]] as const) {
    const g = { id: "c", name: "c.stl", type: "import", format: "stl", fileName: "c.stl", data: b64(stlOfTriangles(tris as unknown as number[][][])), apart: true, round: true } as unknown as Feature;
    const r = await after([g]);
    const got = [...bodies().values()].map((b) => `${b.constructor.name} ${volume(b).toFixed(3)}`);
    check(`two separate cubes, ${name} inside out: two solids of 1000 mm3`, !r.errors.length && got.length === 2 && got.every((x) => x === "Solid 1000.000"), `${got} ${r.errors.join("; ")}`);
  }
}
done();
