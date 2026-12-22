// Run: npx tsx tests/f3d.test.ts
// .f3d files: our own small file (tests/fixtures/f3d/shapes.f3d, written by wasm/f3d's fixture example from the
// reader's own test writer) read by the WebAssembly reader and made solids. Its current bodies come in exact - a
// cylinder r 10 h 20, a cone r 10 h 20, a 10 mm cube with a 2 mm bevel - and the earlier state it keeps (a plain
// cube in an .smb blob) does not; an .f3z package's designs all come in; a file that is not an .f3d is refused in
// words.
import { readFileSync } from "node:fs";
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { readF3d } from "../src/kernel/f3dBuild";
import { readF3dBodies } from "../src/io/f3dRead";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
const wasm = readFileSync("src/io/f3d/sg_f3d.wasm");
const file = readFileSync("tests/fixtures/f3d/shapes.f3d");

const raw = await readF3dBodies(file, wasm);
check("the reader finds the three current bodies (the .smb's cube left out)", raw.bodies.length === 3 && raw.bodies.every((b) => b.name.endsWith(".smbh")), raw.bodies.map((b) => b.name).join(", "));
check("…and has nothing to say against them", raw.notes.length === 0, raw.notes.join("; "));

const got = await readF3d(file, wasm);
check("three solids made, nothing filled in or left out", got.bodies.length === 3 && got.bodies.every((b) => b.solid) && got.notes.length === 0, JSON.stringify({ n: got.bodies.length, notes: got.notes }));

// The BRep text read back by the kernel as the import step does, and measured.
const { measureVolume, cast, getOC } = await import("replicad");
const oc = getOC() as any;
const vol = (brep: string) => {
  const name = `/f3d-${Math.random().toString(36).slice(2)}.brep`;
  oc.FS.writeFile(name, brep);
  const shape = new oc.TopoDS_Shape();
  const builder = new oc.BRep_Builder();
  oc.BRepTools.Read(shape, name, builder, new oc.Message_ProgressRange());
  oc.FS.unlink(name);
  return measureVolume(cast(shape) as any);
};
const v = got.bodies.map((b) => vol(b.brep)).sort((a, b) => a - b);
const want = [980, (Math.PI * 100 * 20) / 3, Math.PI * 100 * 20];
check("the bevelled cube: 1000 − 2·2/2·10 = 980 mm³", Math.abs(v[0] - want[0]) < 1e-6, v[0]);
check("the cone: π r² h / 3 = 2094.395 mm³", Math.abs(v[1] - want[1]) < 1e-6, v[1]);
check("the cylinder: π r² h = 6283.185 mm³", Math.abs(v[2] - want[2]) < 1e-6, v[2]);

// An .f3z package of two designs: the root one (shapes.f3d) first, then cube.f3d's 10 mm cube - each body told
// which design it is from.
const pkg = await readF3d(readFileSync("tests/fixtures/f3d/shapes.f3z"), wasm);
check("the package: four bodies, the root design's three first", pkg.bodies.map((b) => b.design).join(",") === "shapes,shapes,shapes,cube", pkg.bodies.map((b) => b.design).join(","));
check("…the cube design's body: 1000 mm³", Math.abs(vol(pkg.bodies[3].brep) - 1000) < 1e-6, vol(pkg.bodies[3].brep));

let said = "";
try {
  await readF3d(new TextEncoder().encode("not a zip at all"), wasm);
} catch (e) {
  said = (e as Error).message;
}
check("a file that isn't an .f3d: refused in words", /isn.t an \.f3d file/.test(said), said);
done();
