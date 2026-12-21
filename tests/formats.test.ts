// File formats: 3MF in (the packed STEP, else the meshes), GLB out.
// Run: npx tsx tests/formats.test.ts
import { glb, read3mf } from "../src/io/formats";
import { exportThreeMF, zip } from "../src/io/threemf";
import { check, done } from "./kit";

const cube = { name: "Cube", positions: new Float32Array([0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]), color: "#ff0000" };
const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

// One of ours: the exact model inside wins.
{
  const step = new Blob(["ISO-10303-21;\nDATA;\nENDSEC;"]);
  const r = await read3mf(await bytes(await exportThreeMF([cube], "T", step)));
  check("our 3MF: the STEP packed in it", r.format === "step" && new TextDecoder().decode(r.bytes).startsWith("ISO-10303-21"), r.format);
}

// A slicer's: meshes, in inches, one placed twice through components.
{
  const xml = `<?xml version="1.0"?><model unit="inch" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources>
<object id="1" type="model"><mesh><vertices><vertex x="0" y="0" z="0"/><vertex x="1" y="0" z="0"/><vertex x="0" y="1" z="0"/></vertices><triangles><triangle v1="0" v2="1" v3="2"/></triangles></mesh></object>
<object id="2" type="model"><components><component objectid="1"/><component objectid="1" transform="1 0 0 0 1 0 0 0 1 0 0 2"/></components></object>
</resources><build><item objectid="2" transform="1 0 0 0 1 0 0 0 1 3 0 0"/></build></model>`;
  const file = await bytes(await zip([{ name: "3D/3dmodel.model", data: new TextEncoder().encode(xml) }]));
  const r = await read3mf(file);
  const dv = new DataView(r.bytes.buffer, r.bytes.byteOffset);
  const n = dv.getUint32(80, true);
  // Second triangle, first corner: (0,0,0) moved up 2 in, then 3 in along x: (76.2, 0, 50.8) mm.
  const at = 84 + 50 + 12;
  const p = [dv.getFloat32(at, true), dv.getFloat32(at + 4, true), dv.getFloat32(at + 8, true)];
  check("a slicer's 3MF: its meshes as STL, components placed, inches to mm", r.format === "stl" && n === 2 && Math.abs(p[0] - 76.2) < 1e-3 && Math.abs(p[2] - 50.8) < 1e-3, { n, p });
  // The same written with single quotes round its values (as XML allows): read the same (it had no triangles).
  const single = await read3mf(await bytes(await zip([{ name: "3D/3dmodel.model", data: new TextEncoder().encode(xml.replace(/"/g, "'")) }])));
  check("...the same file with its values in single quotes reads the same", single.format === "stl" && Buffer.from(single.bytes).equals(Buffer.from(r.bytes)), single.bytes.length);
}

// Bambu Studio / Orca / PrusaSlicer: the main model only places an object whose mesh is in another
// model file (3D/Objects/*.model, named by the component's p:path), whichever comes first in the zip.
{
  const tet = `<mesh><vertices><vertex x="0" y="0" z="0"/><vertex x="10" y="0" z="0"/><vertex x="0" y="10" z="0"/><vertex x="0" y="0" z="10"/></vertices>
<triangles><triangle v1="0" v2="2" v3="1"/><triangle v1="0" v2="1" v3="3"/><triangle v1="0" v2="3" v3="2"/><triangle v1="1" v2="2" v3="3"/></triangles></mesh>`;
  const main = `<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p">
<resources><object id="2" type="model"><components><component p:path="/3D/Objects/object_1.model" objectid="1" transform="1 0 0 0 1 0 0 0 1 0 0 0"/></components></object></resources>
<build><item objectid="2" transform="1 0 0 0 1 0 0 0 1 100 100 5" printable="1"/></build></model>`;
  const part = `<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model">${tet}</object></resources><build/></model>`;
  for (const order of [["3D/3dmodel.model", "3D/Objects/object_1.model"], ["3D/Objects/object_1.model", "3D/3dmodel.model"]]) {
    const enc = new TextEncoder();
    const file = await bytes(await zip(order.map((name) => ({ name, data: enc.encode(name.includes("Objects") ? part : main) }))));
    let n = 0;
    let x = 0;
    try {
      const r = await read3mf(file);
      const dv = new DataView(r.bytes.buffer, r.bytes.byteOffset);
      n = dv.getUint32(80, true);
      x = dv.getFloat32(84 + 12, true);
    } catch {}
    check(`a slicer's 3MF, mesh in its own model file (${order[0]} first): 4 triangles, placed at x 100`, n === 4 && x === 100, { n, x });
  }
}

// A part and its mirrored copy (a slicer keeps the copy as the same mesh under a mirroring transform): both come out
// facing out, each holding its volume (the copy was inside out).
{
  const C = [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0], [0, 0, 10], [10, 0, 10], [10, 10, 10], [0, 10, 10]];
  const T = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  const mesh = `<mesh><vertices>${C.map((p) => `<vertex x="${p[0]}" y="${p[1]}" z="${p[2]}"/>`).join("")}</vertices><triangles>${T.map((t) => `<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}"/>`).join("")}</triangles></mesh>`;
  const xml = `<?xml version="1.0"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model">${mesh}</object></resources>
<build><item objectid="1" transform="1 0 0 0 1 0 0 0 1 20 0 0"/><item objectid="1" transform="-1 0 0 0 1 0 0 0 1 -20 0 0"/></build></model>`;
  const r = await read3mf(await bytes(await zip([{ name: "3D/3dmodel.model", data: new TextEncoder().encode(xml) }])));
  const dv = new DataView(r.bytes.buffer, r.bytes.byteOffset);
  const vols = [0, 0];
  for (let i = 0; i < dv.getUint32(80, true); i++) {
    const q = [...Array(9)].map((_, k) => dv.getFloat32(84 + i * 50 + 12 + k * 4, true));
    vols[q[0] < 0 ? 1 : 0] += (q[0] * (q[4] * q[8] - q[5] * q[7]) - q[1] * (q[3] * q[8] - q[5] * q[6]) + q[2] * (q[3] * q[7] - q[4] * q[6])) / 6;
  }
  check("a 3MF part and its mirrored copy: both facing out, 1,000 mm³ each", Math.abs(vols[0] - 1000) < 1e-3 && Math.abs(vols[1] - 1000) < 1e-3, vols);
  // The model kept outside 3D/, where the package's relationships say it is: read (it was refused as no model).
  const rels = `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/Models/part.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`;
  const one = xml.replace(/<item objectid="1" transform="-1[^>]*>/, "");
  const files = [{ name: "_rels/.rels", data: new TextEncoder().encode(rels) }, { name: "Models/part.model", data: new TextEncoder().encode(one) }];
  let n = -1;
  try {
    const away = await read3mf(await bytes(await zip(files)));
    n = new DataView(away.bytes.buffer, away.bytes.byteOffset).getUint32(80, true);
  } catch (e) {
    console.log((e as Error).message);
  }
  check("a 3MF whose model is outside 3D/, named by its relationships: its 12 triangles", n === 12, n);
  // A slicer's project with another STEP file among its extra files (a part's source): the 3MF's own model comes in,
  // not that file.
  const extra = await read3mf(await bytes(await zip([{ name: "3D/3dmodel.model", data: new TextEncoder().encode(one) }, { name: "Auxiliaries/Other Files/bracket.step", data: new TextEncoder().encode("ISO-10303-21;\nHEADER;\nENDSEC;\nDATA;\nENDSEC;\nEND-ISO-10303-21;\n") }])));
  check("a 3MF carrying another program's STEP file among its extras: its own mesh is read", extra.format === "stl" && new DataView(extra.bytes.buffer, extra.bytes.byteOffset).getUint32(80, true) === 12, extra.format);
}

// GLB: a valid header, the JSON chunk, a mesh per body with its colour.
{
  const out = glb([cube, { ...cube, name: "Glass", color: "#ffffff", opacity: 0.4 }], "Project");
  const dv = new DataView(out.buffer);
  const jl = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(out.subarray(20, 20 + jl)));
  check("GLB: magic, version, length", dv.getUint32(0, true) === 0x46546c67 && dv.getUint32(4, true) === 2 && dv.getUint32(8, true) === out.length);
  check("a mesh and a node per body, named", json.meshes.length === 2 && json.nodes[2].name === "Glass" && json.nodes[0].children.length === 2);
  check("colour (linear) and see-through", Math.abs(json.materials[0].pbrMetallicRoughness.baseColorFactor[0] - 1) < 1e-9 && json.materials[1].alphaMode === "BLEND");
  check("the binary chunk holds every buffer view", dv.getUint32(20 + jl, true) === json.buffers[0].byteLength && out.length === 20 + jl + 8 + json.buffers[0].byteLength);
}

done();
