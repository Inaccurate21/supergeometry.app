// Run: npx tsx tests/files14.test.ts
// Etap 14 (files 2): SDF and MJCF robots, FBX meshes, signed project files.
import { mjcf, sdf } from "../src/io/robotFormats";
import { fbx, readFbx, type FbxNode } from "../src/io/fbx";
import { checkProject, fingerprint, newKeys, signProject } from "../src/io/signing";
import { parseXml, readE57, writeE57 } from "../src/io/e57";
import { parsePointCloud, thinPoints } from "../src/io/pointCloud";
import { boardEntities, parseSexpr, readKicad } from "../src/io/kicad";
import { arrangement, materialRegions } from "../src/sketch/regions";
import { loadRhino, readRhino } from "../src/io/rhino";
import { readFileSync } from "node:fs";
import type { Joint } from "../src/assembly/joints";
import { check, done, near } from "./kit";

type P3 = [number, number, number];
function boxMesh(lo: P3, hi: P3) {
  const [a, b, c] = lo, [d, e, f] = hi;
  const positions = [a, b, c, d, b, c, d, e, c, a, e, c, a, b, f, d, b, f, d, e, f, a, e, f];
  const q = (i: number, j: number, k: number, l: number) => [i, j, k, i, k, l];
  const indices = [...q(0, 3, 2, 1), ...q(4, 5, 6, 7), ...q(0, 1, 5, 4), ...q(1, 2, 6, 5), ...q(2, 3, 7, 6), ...q(3, 0, 4, 7)];
  return { positions, indices };
}
const base = { id: "a", name: "Base", ...boxMesh([0, 0, 0], [100, 100, 10]), color: "#ff0000", mass: 2 };
const arm = { id: "b", name: "Arm", ...boxMesh([40, 40, 10], [60, 60, 110]) };
const hand = { id: "c", name: "Hand", ...boxMesh([40, 40, 110], [60, 60, 130]) };
const loose = { id: "d", name: "Cap", ...boxMesh([0, 0, 200], [10, 10, 210]) };
const hinge: Joint = { id: "j1", name: "Shoulder", type: "hinge", a: "a", b: "b", origin: [50, 50, 10], axis: [0, 0, 2], min: -90, max: 90 };
const slide: Joint = { id: "j2", name: "Wrist", type: "slide", a: "b", b: "c", origin: [50, 50, 110], axis: [0, 0, 1], min: 0, max: 20 };
const pin: Joint = { id: "j3", name: "Pin", type: "pinSlot", a: "a", b: "d", origin: [0, 0, 0], axis: [0, 0, 1] };

// ---- SDF
{
  const r = sdf("Robot 1", [base, arm, hand, loose], [hinge, slide, pin], "a");
  const x = r.urdf;
  check("SDF: version 1.7, one model", x.includes(`<sdf version="1.7">`) && (x.match(/<model /g) ?? []).length === 1);
  check("SDF: a link for each body", (x.match(/<link /g) ?? []).length === 4);
  check("SDF: the arm's link posed at the shoulder in metres", /<link name="Arm">\s*<pose>0\.05 0\.05 0\.01 0 0 0<\/pose>/.test(x), x.match(/<link name="Arm">[^]*?<\/pose>/)?.[0]);
  check("SDF: shoulder revolute ±90° as radians, axis made unit", /<joint name="Shoulder" type="revolute"><parent>Base<\/parent><child>Arm<\/child><axis><xyz>0 0 1<\/xyz><limit><lower>-1\.5707963\d*<\/lower><upper>1\.5707963\d*<\/upper>/.test(x));
  check("SDF: wrist prismatic 0..0.02 m", /type="prismatic"><parent>Arm<\/parent><child>Hand<\/child>.*<lower>0<\/lower><upper>0\.02<\/upper>/.test(x));
  check("SDF: the base held to the world", x.includes(`<joint name="ground" type="fixed"><parent>world</parent><child>Base</child></joint>`));
  check("SDF: a pin-in-slot kept fixed and said so", r.heldFixed.join() === "Pin" && /name="Pin" type="fixed"/.test(x), r.heldFixed);
  check("SDF: base mass 2 kg, red", x.includes("<mass>2</mass>") && x.includes("<diffuse>1 0 0 1</diffuse>"));
  check("SDF: meshes in mm scaled to metres", (x.match(/<scale>0\.001 0\.001 0\.001<\/scale>/g) ?? []).length === 8);
}

// ---- MJCF
{
  const r = mjcf("Robot 1", [base, arm, hand, loose], [hinge, slide], "a");
  const x = r.urdf;
  check("MJCF: radians, meshes folder, an asset per body", x.includes(`<compiler angle="radian" meshdir="meshes"/>`) && (x.match(/<mesh name=/g) ?? []).length === 4);
  // nesting: Base > Arm > Hand, and Cap held in Base.
  const order = [...x.matchAll(/<(\/?)body(?: name="(\w+)")?/g)].map((m) => (m[1] ? "/" : m[2])).join(" ");
  check("MJCF: bodies nested along the joints (base > arm > hand; the cap in the base)", order === "Base Arm Hand / / Cap / /", order);
  check("MJCF: arm at the shoulder, hand 0.1 m above it", x.includes(`<body name="Arm" pos="0.05 0.05 0.01">`) && x.includes(`<body name="Hand" pos="0 0 0.1">`));
  check("MJCF: hinge with its range, slide with its range", /<joint name="Shoulder" type="hinge" axis="0 0 1" limited="true" range="-1\.57\d* 1\.57\d*"\/>/.test(x) && x.includes(`<joint name="Wrist" type="slide" axis="0 0 1" limited="true" range="0 0.02"/>`));
  check("MJCF: the base is not free when it is the ground", !x.includes("<freejoint/>"));
  check("MJCF: no ground: the base floats free", mjcf("R", [base, arm], [hinge]).urdf.includes("<freejoint/>"));
  check("MJCF: each body's geom puts its mesh back where it was", x.includes(`<geom type="mesh" mesh="Arm" pos="-0.05 -0.05 -0.01"`));
  const im = x.match(/<body name="Base"[^]*?<inertial pos="([^"]+)" mass="([^"]+)" fullinertia="([^"]+)"/)!;
  check("MJCF: base inertia at its centre, 2 kg", im[1] === "0.05 0.05 0.005" && im[2] === "2", im.slice(1));
  check("MJCF: files named for the zip", r.files.get("b") === "Arm.stl");
}

// ---- FBX
{
  const bytes = fbx([{ name: "Bryła 1", ...boxMesh([0, 0, 0], [10, 20, 30]), color: "#3366cc" }, { name: "Two", ...boxMesh([50, 0, 0], [60, 10, 10]) }]);
  const head = new TextDecoder().decode(bytes.subarray(0, 18));
  check("FBX: binary header, version 7400", head === "Kaydara FBX Binary" && new DataView(bytes.buffer).getUint32(23, true) === 7400);
  check("FBX: the file ends with the footer magic", bytes[bytes.length - 1] === 0x0b && bytes[bytes.length - 16] === 0xf8);
  check("FBX: footer block aligned to 16", (bytes.length - 16 - 120 - 4) % 16 === 0, bytes.length);
  const nodes = readFbx(bytes);
  const find = (ns: FbxNode[], n: string) => ns.find((k) => k.name === n)!;
  check("FBX: read back: header, settings, objects, connections", ["FBXHeaderExtension", "GlobalSettings", "Documents", "Definitions", "Objects", "Connections"].every((n) => !!find(nodes, n)), nodes.map((n) => n.name));
  const objs = find(nodes, "Objects").kids;
  const geos = objs.filter((o) => o.name === "Geometry");
  check("FBX: a geometry, model and material per body", geos.length === 2 && objs.filter((o) => o.name === "Model").length === 2 && objs.filter((o) => o.name === "Material").length === 2);
  const v = find(geos[0].kids, "Vertices").props[0].v as number[];
  const p = find(geos[0].kids, "PolygonVertexIndex").props[0].v as number[];
  check("FBX: 8 corners, 12 triangles; each triangle's last index written as -(i+1)", v.length === 24 && p.length === 36 && p.filter((x) => x < 0).length === 12 && p[2] === -3, [v.length, p.slice(0, 3)]);
  check("FBX: the name kept (Polish letters) with its class", (geos[0].props[1].v as string) === "Bryła 1\x00\x01Geometry");
  const mat = objs.find((o) => o.name === "Material")!;
  const diffuse = find(mat.kids, "Properties70").kids.find((k) => k.props[0].v === "DiffuseColor")!;
  check("FBX: the body's colour as its material", near(diffuse.props[4].v as number, 0.2) && near(diffuse.props[5].v as number, 0.4) && near(diffuse.props[6].v as number, 0.8));
  const links = find(nodes, "Connections").kids;
  check("FBX: each model in the scene, its geometry and material in it", links.length === 6 && links.filter((l) => l.props[2].v === 0n).length === 2);
  const up = find(find(nodes, "GlobalSettings").kids, "Properties70").kids.find((k) => k.props[0].v === "UpAxis")!;
  check("FBX: Z up, millimetres (unit 0.1 cm)", up.props[4].v === 2 && find(find(nodes, "GlobalSettings").kids, "Properties70").kids.some((k) => k.props[0].v === "UnitScaleFactor" && k.props[4].v === 0.1));
}

// ---- signed project files
{
  const keys = await newKeys();
  const doc = { version: 3, name: "Part", features: [{ id: "f1", type: "box", w: 10 }] };
  const text = await signProject(doc, keys, "Anna", "2026-12-22T10:00:00.000Z");
  const c = await checkProject(text);
  check("signed: checks good, who and when", c.state === "good" && c.by === "Anna" && c.at.startsWith("2026-12-22"), c);
  check("signed: the project itself unchanged in the file", JSON.stringify(JSON.parse(text).features) === JSON.stringify(doc.features));
  check("fingerprint: 16 hex digits in fours", /^[0-9A-F]{4}( [0-9A-F]{4}){3}$/.test((c as { fingerprint: string }).fingerprint));
  const changed = text.replace(`"w":10`, `"w":11`);
  const b = await checkProject(changed);
  check("one number changed after signing: bad, says the file was changed", b.state === "bad" && b.why.includes("changed"), b);
  const re = JSON.parse(text);
  re.signature.by = "Someone else";
  check("the signer's name changed afterwards: bad (name and time are signed too)", (await checkProject(JSON.stringify(re))).state === "bad");
  check("the fingerprint is the key's: the same for the same key", (await fingerprint(re.signature.key)) === (c as { fingerprint: string }).fingerprint);
  const other = await newKeys();
  const forged = JSON.parse(await signProject({ ...doc, name: "Forged" }, other, "Anna"));
  forged.signature.key = re.signature.key;
  check("signed with another key but claiming Anna's key: bad", (await checkProject(JSON.stringify(forged))).state === "bad");
  const damaged = JSON.parse(text);
  damaged.signature.sig = "!!";
  check("a damaged signature: bad, says so", (await checkProject(JSON.stringify(damaged))) .state === "bad");
  check("a file with no signature: none", (await checkProject(JSON.stringify(doc))).state === "none" && (await checkProject("not json")).state === "none");
  check("re-signing a signed file replaces the signature", (JSON.parse(await signProject(JSON.parse(text), keys, "Ben")).signature.by === "Ben") && (await checkProject(await signProject(JSON.parse(text), keys, "Ben"))).state === "good");
}

// ---- E57 scans
{
  const pts = [[0.001, 0.002, 0.003], [-0.1, 0.25, 1.5], [0.5, -0.5, 0], [1, 1, 1]];
  const d = readE57(writeE57(pts));
  check("E57 doubles: 4 points, in millimetres", d.length === 1 && d[0].points.length === 12 && near(d[0].points[3], -100, 1e-9) && near(d[0].points[5], 1500, 1e-9), [...d[0].points.slice(0, 6)]);
  check("E57: the scan's name", d[0].name === "Test scan");
  const i19 = readE57(writeE57(pts, { bits: 19, scale: 1e-5 }))[0].points;
  check("E57 19-bit scaled integers: the same points to 0.01 mm", [...i19].every((v, k) => near(v, d[0].points[k], 0.01)), [...i19.slice(0, 6)]);
  check("E57: points marked invalid left out", readE57(writeE57(pts, { invalid: [1, 3] }))[0].points.length === 6);
  // pose: a quarter turn about Z then 2 m along X: (1,0,0) -> (0,1,0) -> (2,1,0)
  const s = Math.SQRT1_2;
  const posed = readE57(writeE57([[1, 0, 0]], { pose: { q: [s, 0, 0, s], t: [2, 0, 0] } }))[0].points;
  check("E57: the scan put where its pose says (turn, then shift)", near(posed[0], 2000, 1e-6) && near(posed[1], 1000, 1e-6) && near(posed[2], 0, 1e-6), [...posed]);
  // past one page: 2000 points span several 1024-byte pages, each with its check sum skipped.
  const many = Array.from({ length: 2000 }, (_, i) => [i / 1000, Math.sin(i), -i / 2000]);
  const m = readE57(writeE57(many, { bits: 21, scale: 1e-5 }))[0].points;
  check("E57: 2000 points across pages read in order", m.length === 6000 && near(m[3 * 1999], 1999, 0.01) && near(m[3 * 1234 + 1], Math.sin(1234) * 1000, 0.01));
  const file = writeE57(pts);
  check("E57: through the point cloud reader by its name", parsePointCloud("scan.E57", file).length === 12);
  let err = "";
  try { readE57(new TextEncoder().encode("not a scan at all, just words")); } catch (e) { err = (e as Error).message; }
  check("not an E57: said in words", err === "not an E57 file", err);
  const x = parseXml(`<a k="1"><b><![CDATA[x<y]]></b><c/>t&amp;u</a>`);
  check("XML: attributes, CDATA, empty tags, entities", x.kids[0].attrs.k === "1" && x.kids[0].kids[0].text === "x<y" && x.kids[0].kids[1].tag === "c" && x.kids[0].text === "t&u");
}

// ---- KiCad board
{
  const b = readKicad(readFileSync(new URL("./fixtures/plytka14.kicad_pcb", import.meta.url), "utf8"));
  check("KiCad: thickness from the file", b.thickness === 1.2);
  check("KiCad: outline of 4 lines, a rounded corner and a round cut-out", b.outline.filter((e) => e.kind === "line").length === 4 && b.outline.some((e) => e.kind === "arc") && b.outline.some((e) => e.kind === "circle"), b.outline.map((e) => e.kind));
  check("KiCad: Y turned up (the board from 100..130 down the page lies at -130..-100)", b.outline.every((e) => e.kind !== "line" || (e.a[1] <= -100 + 1e-9 && e.a[1] >= -130 - 1e-9)));
  const hole = b.holes.find((h) => near(h.dia, 3.2));
  check("KiCad: the mounting hole 3.2 at (104, -104)", !!hole && near(hole.at[0], 104) && near(hole.at[1], -104), b.holes);
  const pins = b.holes.filter((h) => near(h.dia, 1));
  // The header turned 90°: its second pin, 2.54 along its own Y, lands 2.54 along the board's X.
  check("KiCad: header pins turned with their footprint (90°)", pins.length === 2 && pins.some((h) => near(h.at[0], 122.54, 1e-6) && near(h.at[1], -110, 1e-6)), pins);
  check("KiCad: the via's drill", b.holes.some((h) => near(h.dia, 0.4) && near(h.at[0], 135) && near(h.at[1], -105)));
  check("KiCad: 4 holes in all (the SMD pad drills none)", b.holes.length === 4, b.holes.length);
  const j1 = b.parts.find((p) => p.name === "J1")!;
  check("KiCad: parts from their courtyards, top and underneath", b.parts.length === 3 && j1?.side === "top" && b.parts.find((p) => p.name === "R1")?.side === "bottom", b.parts.map((p) => `${p.name}:${p.side}`));
  check("KiCad: the turned courtyard 6.15 along X, 3.6 along Y", near(j1.hi[0] - j1.lo[0], 6.15, 1e-6) && near(j1.hi[1] - j1.lo[1], 3.6, 1e-6), [j1.lo, j1.hi]);
  const regions = materialRegions(arrangement(boardEntities(b)));
  check("KiCad: one board shape with 5 holes (4 drills and the round cut-out)", regions.length === 1 && regions[0].holes.length === 5, regions.map((r) => r.holes.length));
  const area = 45 * 30 - (25 - Math.PI * 25 / 4) - Math.PI * 9 - Math.PI * (1.6 ** 2 + 0.5 ** 2 * 2 + 0.2 ** 2);
  check("KiCad: its area as worked out by hand", near(regions[0].area, area, 0.5), [regions[0].area, area]);
  // the older form: (module ...) and an arc by centre and angle.
  const old = readKicad(`(kicad_pcb (version 20171130) (general (thickness 1.6))
    (gr_line (start 0 0) (end 10 0) (layer Edge.Cuts) (width 0.1)) (gr_line (start 10 0) (end 10 10) (layer Edge.Cuts) (width 0.1))
    (gr_arc (start 5 10) (end 10 10) (angle 180) (layer Edge.Cuts) (width 0.1)) (gr_line (start 0 10) (end 0 0) (layer Edge.Cuts) (width 0.1))
    (module Hole (layer F.Cu) (at 5 5) (pad 1 thru_hole oval (at 0 0) (size 2 3) (drill oval 1 2) (layers *.Cu))))`);
  const arc = old.outline.find((e) => e.kind === "arc") as { m: [number, number] } | undefined;
  check("KiCad older files: arc by centre and angle, through (5, 15) down the page", !!arc && near(arc.m[0], 5, 1e-9) && near(arc.m[1], -15, 1e-9), arc);
  // (Etap 23: an oval drill is a slot now, no longer made round with a note.)
  check("KiCad older files: an oval drill read as a slot 1 wide, nothing left to say", old.holes.length === 1 && old.holes[0].dia === 1 && !!old.holes[0].slot && old.notes.length === 0, old);
  let err = "";
  try { readKicad("(kicad_pcb (general (thickness 1.6)))"); } catch (e) { err = (e as Error).message; }
  check("KiCad: no outline said in words", err.includes("no outline"), err);
  try { readKicad("(something_else)"); } catch (e) { err = (e as Error).message; }
  check("KiCad: not a board said in words", err === "not a KiCad board file");
  check("S-expressions: quoted text with brackets and escapes", JSON.stringify(parseSexpr(`(a "b (c)" "d\\"e" 1.5)`)) === JSON.stringify(["a", "b (c)", 'd\\"e'.replace(/\\(.)/g, "$1"), "1.5"]), parseSexpr(`(a "b (c)" "d\\"e" 1.5)`));
}

// ---- .3dm (files written with rhino3dm itself: a mesh on a coloured layer, a block put in twice, a curve)
{
  const rhino = await loadRhino();
  const doc = new rhino.File3dm();
  doc.settings.modelUnitSystem = rhino.UnitSystem.Centimeters;
  const first = new rhino.Layer();
  first.name = "Domyślna";
  doc.layers.add(first);
  const layer = new rhino.Layer();
  layer.name = "Obudowa";
  layer.color = { r: 255, g: 128, b: 0, a: 255 };
  doc.layers.add(layer);
  const li = doc.layers.count - 1;
  const box = (x: number) => {
    const m = new rhino.Mesh();
    for (const p of [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]) m.vertices.add(p[0] + x, p[1], p[2]);
    for (const f of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) m.faces.addFace(f[0], f[1], f[2], f[3]);
    return m;
  };
  const attrs = new rhino.ObjectAttributes();
  attrs.layerIndex = li;
  doc.objects.addMesh(box(0), attrs);
  const idef = doc.instanceDefinitions.add("Śruba", "", { X: 0, Y: 0, Z: 0 } as never, [box(0)], [new rhino.ObjectAttributes()]);
  doc.objects.addInstanceObject(idef, rhino.Transform.translation(10, 0, 0));
  doc.objects.addInstanceObject(idef, rhino.Transform.translation(0, 20, 0));
  doc.objects.addLine({ X: 0, Y: 0, Z: 0 } as never, { X: 5, Y: 5, Z: 5 } as never);
  const bytes = doc.toByteArray(null);
  const r = readRhino(rhino, bytes);
  check("3DM: centimetres made millimetres", r.unitsToMm === 10);
  const ob = r.layers.find((l) => l.name === "Obudowa");
  check("3DM: the layer's name and colour", !!ob && ob.color === "#ff8000" && ob.triangles.length === 12, r.layers.map((l) => [l.name, l.color, l.triangles.length]));
  check("3DM: the box 10 mm big (1 cm)", ob!.triangles.flat().every((p) => p.every((v) => v >= -1e-9 && v <= 10 + 1e-9)));
  check("3DM: the block put in both places (and not where it was drawn)", r.blocks === 2, r.blocks);
  const rest = r.layers.filter((l) => l !== ob).flatMap((l) => l.triangles).flat();
  const xs = rest.map((p) => p[0]), ys = rest.map((p) => p[1]);
  check("3DM: block copies at 100 mm along X and 200 mm along Y", rest.length === 72 && near(Math.max(...xs), 110) && near(Math.max(...ys), 210), [Math.max(...xs), Math.max(...ys)]);
  check("3DM: the line left out and counted", r.skipped === 1);
  const brepOnly = new rhino.File3dm();
  brepOnly.objects.addBrep(rhino.Brep.createFromBox([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]].map(([X, Y, Z]) => ({ X, Y, Z })) as never));
  const nb = readRhino(rhino, brepOnly.toByteArray(null));
  check("3DM: a solid saved without render meshes: counted, nothing made up", nb.noMesh === 1 && nb.layers.length === 0, nb);
  let err = "";
  try { readRhino(rhino, new TextEncoder().encode("not a model")); } catch (e) { err = (e as Error).message; }
  check("3DM: not a model said in words", err.includes("not a .3dm"), err);
}

// Thinning (Etap 23: how many points are shown is chosen): evenly through them, all when there are no more.
{
  const all = new Float64Array(30).map((_, i) => i);
  const t3 = thinPoints(all, 3);
  check("thinned: 3 of 10, evenly", t3.length === 9 && t3[0] === 0 && t3[3] === 9 && t3[6] === 18);
  check("thinned: no more than there are - the same points", thinPoints(all, 10) === all && thinPoints(all, Infinity) === all);
  check("read with no limit: all of them", parsePointCloud("a.xyz", new TextEncoder().encode(Array.from({ length: 250001 }, (_, i) => `${i} 0 0`).join("\n")), Infinity).length === 250001 * 3);
  check("read as before: 200 000 at most", parsePointCloud("a.xyz", new TextEncoder().encode(Array.from({ length: 250001 }, (_, i) => `${i} 0 0`).join("\n"))).length === 200000 * 3);
}
done();
