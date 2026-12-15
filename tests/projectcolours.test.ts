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
{
  // A block named "Lid", red, half see-through, of PLA: split by two planes, its first piece mirrored and the block
  // patterned three in a row. Every piece after the first and every copy looks like it and is called "Lid 2", "Lid 3"...
  // A copy given a colour and a name of its own keeps them. (They came out grey, solid, of no material, "Body 4".)
  const { after, block } = await import("./kit");
  const { inheritedAll, inheritedName, inheritedNames, writeInherited } = await import("../src/doc/madeFrom");
  const { materialOf } = await import("../src/bim/materials");
  const { emptyDoc } = await import("../src/doc/types");
  const features: any[] = [
    ...block("L", 60, 20, 10),
    { id: "sp", name: "Split", type: "split", body: "L", plane: { origin: [20, 0, 0], normal: [1, 0, 0], xDir: [0, 1, 0] }, planes: [{ origin: [40, 0, 0], normal: [1, 0, 0], xDir: [0, 1, 0] }] },
    { id: "mi", name: "Mirror", type: "transform", bodies: ["sp"], copy: true, op: { kind: "mirror", plane: { origin: [0, 0, 0], normal: [0, 1, 0], xDir: [1, 0, 0] } } },
    { id: "row", name: "Pattern", type: "transform", bodies: ["L"], copy: false, op: { kind: "linear", dir: [0, 0, 1], spacing: 20, count: 3 } },
  ];
  const r = await after(features);
  const ids = r.r.bodies.map((b) => b.id);
  const d: any = { ...emptyDoc(), features, names: { L: "Lid", "row:L:1": "Spare" }, colors: { L: "#ff0000", "row:L:1": "#00ff00" }, opacity: { L: 0.5 }, materials: { L: "pla" } };
  const colors = inheritedAll(d.colors, features, ids);
  const taken = inheritedNames(d.names, features, ids);
  const names = Object.fromEntries(ids.map((id) => [id, d.names[id] ?? taken[id] ?? "?"]));
  const others = ids.filter((id) => id !== "L" && id !== "row:L:1");
  check("pieces and copies take the body's colour, see-through and material; a copy coloured itself keeps its own", !r.errors.length && others.length >= 4 && others.every((id) => colors[id] === "#ff0000" && inheritedAll(d.opacity, features, ids)[id] === 0.5 && materialOf(d, id)?.id === "pla") && colors["row:L:1"] === "#00ff00", { ids, colors, errors: r.errors });
  // (The split's second piece and the pattern's first copy were both "Lid 2": the copy, later, takes the next free.)
  check("...and a name made from its name: pieces Lid 2 and Lid 3, the mirror of Lid 2 Lid 2 2, the pattern's Lid 4 and Spare", JSON.stringify(names) === JSON.stringify(Object.fromEntries(ids.map((id) => [id, ({ L: "Lid", sp: "Lid 2", "sp:2": "Lid 3", "mi:sp:0": "Lid 2 2", "row:L:0": "Lid 4", "row:L:1": "Spare" } as Record<string, string>)[id] ?? "?"]))), names);
  check("no two bodies share a name", new Set(Object.values(names)).size === ids.length, names);
  // A body a person named "Lid 3": the piece that would be Lid 3 is Lid 5 and the copy Lid 4; names that clash with
  // nothing stay.
  const own = { L: "Lid", "row:L:1": "Lid 3" };
  const t2 = inheritedNames(own, features, ids);
  check("a name a person gave is kept and nothing else takes it", t2.sp === "Lid 2" && t2["sp:2"] === "Lid 4" && t2["row:L:0"] === "Lid 5" && t2["mi:sp:0"] === "Lid 2 2" && !("row:L:1" in t2), t2);
  // The engine's name of another body counts too.
  check("an engine name of another body is not taken", inheritedNames({ L: "Lid" }, features, ["L", "sp"], ["Lid 2"]).sp === "Lid 3");
  // Merge history: written in as their own, the steps that made them gone.
  const m = structuredClone(d);
  writeInherited(m, ids);
  m.features = [];
  check("merged: each keeps the colour, material and name it had", others.every((id) => m.colors[id] === "#ff0000" && m.materials[id] === "pla" && m.names[id] === names[id]) && m.names["row:L:1"] === "Spare", { colors: m.colors, names: m.names });
  // Two mirror copies of a freeform called Lid, each made a freeform of its own as it is made: Lid 2 and Lid 3. (Both
  // were written in as Lid 2.) A name another body shows is not taken either.
  {
    const { detachFreeformCopy } = await import("../src/doc/freeformCopies");
    const { planeCage } = await import("../src/freeform/cage");
    const mir = (id: string) => ({ id, name: "Mirror", type: "transform", bodies: ["ff"], copy: true, op: { kind: "mirror", plane: { origin: [0, 0, 0], normal: [1, 0, 0], xDir: [0, 1, 0] } } });
    let fd: any = { ...emptyDoc(), features: [{ id: "ff", name: "Freeform", type: "freeform", cage: planeCage([60, 60], 4), surface: true }], names: { ff: "Lid" } };
    fd = detachFreeformCopy({ ...fd, features: [...fd.features, mir("m1")] }, "m1:ff:0", "ff2")!.doc;
    fd = detachFreeformCopy({ ...fd, features: [...fd.features, mir("m2")] }, "m2:ff:0", "ff3", ["Lid", "Lid 2", "Lid 3"])!.doc;
    fd = detachFreeformCopy({ ...fd, features: [...fd.features, mir("m3")] }, "m3:ff:0", "ff4")!.doc;
    check("mirror copies of a freeform Lid made freeforms of their own: Lid 2, then the next names no body has", fd.names.ff2 === "Lid 2" && fd.names.ff3 === "Lid 4" && fd.names.ff4 === "Lid 3", fd.names);
  }
  // A body with no name or colour given: its pieces and copies have none from it either.
  check("a body given nothing: its pieces and copies are as before", ids.every((id) => inheritedName({}, features, id) === undefined && inheritedAll({}, features, ids)[id] === undefined));
  // A peg subtracted from the red Lid with "Keep modified body": the result, a new body, is red and "Lid 2" too; the
  // peg keeps its own look. Made before (generation 1): as it was, plain.
  {
    const { cylinder } = await import("./kit");
    const sub = (gen: number) => [...block("L", 60, 20, 10), ...cylinder("pg", 3, 20, 10, 10, -5), { id: "cut", name: "Subtract", type: "boolean", op: "subtract", target: "L", tools: ["pg"], keepTarget: true, keepTools: true, gen }];
    const fs2 = sub(2);
    const r2 = await after(fs2 as any);
    const ids2 = r2.r.bodies.map((b) => b.id);
    const dd = { L: "#ff0000" };
    const c2 = inheritedAll(dd, fs2 as any, ids2);
    const n2 = inheritedNames({ L: "Lid" }, fs2 as any, ids2);
    check("Subtract keeping the body: the result looks like it and is called Lid 2, the peg stays plain", !r2.errors.length && ids2.includes("cut") && c2.cut === "#ff0000" && n2.cut === "Lid 2" && c2.pg === undefined && n2.pg === undefined, { ids2, c2, n2 });
    const fs1 = sub(1);
    check("...made before: as it was", inheritedAll(dd, fs1 as any, ids2).cut === undefined && inheritedNames({ L: "Lid" }, fs1 as any, ids2).cut === undefined);
    const fs3 = sub(2).map((f: any) => (f.id === "cut" ? { ...f, keepTarget: undefined } : f));
    check("...without keeping the body: no new body takes its look", inheritedAll(dd, fs3 as any, ["L", "cut"]).cut === undefined);
  }
}
done();
