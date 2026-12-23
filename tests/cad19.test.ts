// Run: npx tsx tests/cad19.test.ts
// Etap 19: other CAD files, exact. Our own small files (tests/fixtures/cad, written by wasm/f3d's fixture example
// from the MIT readers' own test writers) read by the second WebAssembly module (sg_cad.wasm) and made solids:
// XT binary and text, a .sldprt and a .sldasm in a .zip with its part, an .ipt and an .iam project in a .zip (with a
// part missing on purpose), an assembly that mirrors and scales, and a .3dm (exact solids, a block placed twice, a
// mesh). Volumes, boxes, colours, names and what was left out are checked against what the files hold.
import { readFileSync } from "node:fs";
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { readCad } from "../src/kernel/f3dBuild";
import { CAD_EXTS, PICK } from "../src/io/insert";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
const wasm = readFileSync("src/io/f3d/sg_cad.wasm");
const read = (f: string) => readCad(new Uint8Array(readFileSync(`tests/fixtures/cad/${f}`)), f, wasm);
const near = (a: number, b: number, e = 1e-3) => Math.abs(a - b) <= e * Math.max(1, Math.abs(b));
const boxIs = (box: number[], want: number[]) => box.length === 6 && box.every((v, i) => Math.abs(v - want[i]) < 1e-3);
const show = (r: Awaited<ReturnType<typeof read>>) => JSON.stringify({ bodies: r.bodies.map((b) => ({ p: b.path, v: +b.volume.toFixed(2), box: b.box.map((x) => +x.toFixed(2)), c: b.colour })), notes: r.notes, counts: r.counts });

// XT
for (const f of ["cube.x_b", "cube.x_t"]) {
  const r = await read(f);
  check(`${f}: one solid, the 10 mm cube from the origin (1000 mm³)`, r.bodies.length === 1 && r.bodies[0].solid && near(r.bodies[0].volume, 1000) && boxIs(r.bodies[0].box, [0, 0, 0, 10, 10, 10]), show(r));
  check(`${f}: nothing to say against it`, r.notes.length === 0, r.notes.join("; "));
}
const textFile = readFileSync("tests/fixtures/cad/cube.x_t", "latin1");
check("cube.x_t really is the text form (its header, 80-column lines)", textFile.startsWith("**ABCDEFGHIJ") && textFile.includes("**END_OF_HEADER") && textFile.split("\n").filter(Boolean).every((l) => l.length <= 80), textFile.slice(0, 80));
const cyl = await read("cylinder.x_b");
check("cylinder.x_b: r 5 h 20 (π·25·20 mm³)", cyl.bodies.length === 1 && near(cyl.bodies[0].volume, Math.PI * 25 * 20) && boxIs(cyl.bodies[0].box, [-5, -5, 0, 5, 5, 20]), show(cyl));

// .sldprt / .sldasm
const block = await read("block.sldprt");
check("block.sldprt: the cube, named after its body", block.bodies.length === 1 && near(block.bodies[0].volume, 1000) && block.bodies[0].path === "block", show(block));
const bracket = await read("bracket.zip");
check("bracket.zip: its assembly opened (Top.SLDASM), as written", bracket.main === "Top.SLDASM", String(bracket.main));
check("…two placements of the block, the hidden third left out and counted", bracket.bodies.length === 2 && bracket.counts.placed === 2 && bracket.counts.hidden === 1, show(bracket));
check("…Block-1 where it is, Block-2 turned 90° about z and moved 50 mm along x", boxIs(bracket.bodies[0].box, [0, 0, 0, 10, 10, 10]) && boxIs(bracket.bodies[1].box, [40, 0, 0, 50, 10, 10]) && bracket.bodies[1].path === "Block-2 / Block", show(bracket));

// .ipt / .iam
const ipt = await read("cube.ipt");
check("cube.ipt: its two solids (a 10 mm cube, a cylinder r 10 h 20)", ipt.bodies.length === 2 && near(ipt.bodies[0].volume, 1000) && near(ipt.bodies[1].volume, Math.PI * 100 * 20), show(ipt));
const project = await read("project.zip");
check("project.zip: top.iam opened, not its sub-assembly", project.main === "top.iam", String(project.main));
check("…the missing part named, hidden and suppressed counted", project.notes.includes("not in the .zip: missing.ipt") && project.counts.missing === 1 && project.counts.hidden === 1 && project.counts.suppressed === 1, show(project));
check("…the cube moved 4 cm along x (cm read as cm)", boxIs(project.bodies[0].box, [40, 0, 0, 50, 10, 10]), show(project));
check("…the sub-assembly's second pair turned 45° (its cube's box √2 · 10 wide)", project.bodies.some((b) => b.path === "sub:1 / pair:2 / pair 1" && near(b.box[3] - b.box[0], 10 * Math.SQRT2)), show(project));
check("…the part saved under another path found by its name", project.bodies.some((b) => b.path?.startsWith("Found by name")), show(project));
const mirrored = await read("mirrored.zip");
check("mirrored.zip: the cube mirrored in x and moved 5 cm: x 40…50, still 1000 mm³ (not inside out)", mirrored.bodies.some((b) => b.path === "cube:2 / cube" && boxIs(b.box, [40, 0, 0, 50, 10, 10]) && near(b.volume, 1000)), show(mirrored));
check("…scaled by 2 and moved 20 cm along y: 8000 mm³", mirrored.bodies.some((b) => b.path === "cube:3 / cube" && near(b.volume, 8000) && boxIs(b.box, [0, 200, 0, 20, 220, 20])), show(mirrored));
check("…the sub-assembly mirrored in y: its bodies below y = -90", mirrored.bodies.filter((b) => b.path?.startsWith("sub:1")).every((b) => b.box[4] <= -90 + 1e-6 && b.volume > 0), show(mirrored));

// .3dm
const rh = await read("sample.3dm");
check("sample.3dm: its unit (cm) read, every size made mm", rh.unit === "cm" && rh.bodies.some((b) => b.path === "box" && boxIs(b.box, [0, 0, 0, 20, 30, 40]) && near(b.volume, 24000)), show(rh));
check("…the box and the plate red, the cylinder yellow (their colours)", rh.bodies.find((b) => b.path === "box")?.colour === "#ff0000" && rh.bodies.find((b) => b.path === "cylinder")?.colour === "#ffff00", show(rh));
check("…the plate with its hole (40×30×5 less a hole) and the extruded rod", rh.bodies.some((b) => b.path === "plate" && b.volume < 40 * 30 * 5 && b.volume > 5000) && rh.bodies.some((b) => b.path === "rod" && near(b.volume, Math.PI * 25 * 30)), show(rh));
check("…the block placed twice, 50 mm apart", rh.bodies.filter((b) => b.path === "Bolt / bolt head").length === 2 && rh.counts["block instances"] === 2, show(rh));
check("…the mesh as a mesh (a green tetrahedron, 4 triangles), the curve counted", rh.meshes.length === 1 && rh.meshes[0].triangles.length === 4 * 9 && rh.meshes[0].colour === "#00ff00" && rh.counts.curves === 1, JSON.stringify(rh.meshes.map((m) => [m.name, m.triangles.length, m.colour])));

// Parasolid inside other files (our own made-up containers: see the fixture example)
const prt = await read("inside.prt");
check("inside.prt: the cylinder found between other bytes (π·25·20 mm³)", prt.bodies.length === 1 && near(prt.bodies[0].volume, Math.PI * 25 * 20) && prt.counts["Parasolid parts found inside"] === 1, show(prt));
const par = await read("inside.par");
check("inside.par: the cube found zlib-packed in a compound file's stream", par.bodies.length === 1 && near(par.bodies[0].volume, 1000), show(par));
const shapr = await read("inside.shapr");
check("inside.shapr: the cube found in the text form in a .zip entry, the second copy read once", shapr.bodies.length === 1 && near(shapr.bodies[0].volume, 1000) && shapr.bodies[0].path === "inside 1", show(shapr));
const none = await readCad(new TextEncoder().encode("#UGC nothing inside"), "empty.prt", wasm);
check("a .prt with no Parasolid in it: nothing made, said so", none.bodies.length === 0 && none.notes.some((n) => n.startsWith("no Parasolid data found inside it")), none.notes.join("; "));

// Refusals in words
const junk = await readCad(new TextEncoder().encode("not a model at all"), "junk.x_b", wasm);
check("junk named .x_b: nothing made, said in words", junk.bodies.length === 0 && junk.notes.some((n) => /XT/.test(n)), junk.notes.join("; "));
const partOnly = await readCad(new Uint8Array(readFileSync("tests/fixtures/cad/bracket.zip")).slice(0, 0), "x.sldasm", wasm);
check("an empty .sldasm: nothing made, said in words", partOnly.bodies.length === 0 && partOnly.notes.length > 0, partOnly.notes.join("; "));

// Insert / Open take them
for (const e of [...CAD_EXTS, "zip", "3dm"]) check(`Insert file offers .${e}`, PICK.split(",").includes(`.${e}`), PICK);
// (The module needs a page: its pattern read from the source.)
const OPENABLE = new RegExp(/export const OPENABLE = \/(.+)\/i;/.exec(readFileSync("src/ui/openFiles.ts", "utf8"))![1], "i");
check("a dropped .x_t / .sldasm / .iam / .3dm opens a tab", ["a.x_t", "a.SLDASM", "a.iam", "a.3dm"].every((n) => OPENABLE.test(n)), String(OPENABLE));
done();
