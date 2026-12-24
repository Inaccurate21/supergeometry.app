// Run: npx tsx tests/f3d.test.ts
// .f3d files: our own small file (tests/fixtures/f3d/shapes.f3d, written by wasm/f3d's fixture example from the
// reader's own test writer) read by the WebAssembly reader and made solids. Its current bodies come in exact - a
// cylinder r 10 h 20, a cone r 10 h 20, a 10 mm cube with a 2 mm bevel - and the earlier state it keeps (a plain
// cube in an .smb blob) does not; an .f3z package's designs all come in; components stand where their occurrences
// put them; a file that is not an .f3d is refused in words.
import { readFileSync } from "node:fs";
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { f3dBodyLabel, readF3d } from "../src/kernel/f3dBuild";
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

// Components: tests/fixtures/f3d/assembly.f3d - the root component's 10 mm cube where it is, and the component
// "Pin" (a cylinder r 10 h 20) where each of its two occurrences puts it: moved 30 mm along x, and turned 90° about z
// then moved 40 mm along y. Each copy keeps its volume; its box tells where it stands.
const asm = await readF3d(readFileSync("tests/fixtures/f3d/assembly.f3d"), wasm);
const boxOf = (brep: string) => {
  const name = `/f3d-${Math.random().toString(36).slice(2)}.brep`;
  oc.FS.writeFile(name, brep);
  const shape = new oc.TopoDS_Shape();
  oc.BRepTools.Read(shape, name, new oc.BRep_Builder(), new oc.Message_ProgressRange());
  oc.FS.unlink(name);
  const [lo, hi] = (cast(shape) as any).boundingBox.bounds as number[][];
  return [...lo, ...hi].map((x) => Math.round(x * 1000) / 1000);
};
check("the assembly: its component moved and seen twice - not where it was made (no steps built for it)", asm.atHome === false && got.atHome === true, JSON.stringify([asm.atHome, got.atHome]));
check("the assembly: three bodies - the cube, and Pin twice, named after it", asm.bodies.length === 3 && asm.bodies.filter((b) => b.path === "Pin").length === 2 && !asm.bodies[0].path, JSON.stringify(asm.bodies.map((b) => b.path ?? "")));
check("…the cube where the design's own bodies are: 0..10", JSON.stringify(boxOf(asm.bodies[0].brep)) === JSON.stringify([0, 0, 0, 10, 10, 10]), boxOf(asm.bodies[0].brep));
const pins = asm.bodies.filter((b) => b.path === "Pin").map((b) => boxOf(b.brep));
const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < 0.01);
check("…Pin moved 30 mm along x: x 20..40", pins.some((p) => near(p, [20, -10, 0, 40, 10, 20])), JSON.stringify(pins));
check("…Pin turned and moved 40 mm along y: y 30..50", pins.some((p) => near(p, [-10, 30, 0, 10, 50, 20])), JSON.stringify(pins));
check("…each copy keeps its volume (π r² h)", asm.bodies.filter((b) => b.path === "Pin").every((b) => Math.abs(vol(b.brep) - Math.PI * 2000) < 1e-6));

// A file whose bodies are in plain blobs (.smb), with no history blobs (some larger assemblies are kept so): its
// components still stand where their occurrences put them (they all came in where they were made, copies on top of
// one another), and an occurrence the file hides comes in hidden - where it stands - not left out, nor shown.
const plain = await readF3d(readFileSync("tests/fixtures/f3d/assembly-smb.f3d"), wasm);
const pinsP = plain.bodies.filter((b) => b.path === "Pin");
check("plain blobs: the cube, and Pin twice - by name", plain.bodies.length === 3 && pinsP.length === 2 && !plain.bodies[0].path, JSON.stringify(plain.bodies.map((b) => [b.path ?? "", !!b.hidden])));
const shownPin = pinsP.find((b) => !b.hidden);
const hiddenPin = pinsP.find((b) => b.hidden);
check("…the shown Pin moved 30 mm along x", !!shownPin && near(boxOf(shownPin.brep), [20, -10, 0, 40, 10, 20]), shownPin && boxOf(shownPin.brep));
check("…the hidden one comes in hidden, turned and moved 40 mm along y", !!hiddenPin && near(boxOf(hiddenPin.brep), [-10, 30, 0, 10, 50, 20]) && plain.hiddenIn === 1, JSON.stringify([hiddenPin && boxOf(hiddenPin.brep), plain.hiddenIn]));
check("…the cube shown, where it is", !plain.bodies[0].hidden && JSON.stringify(boxOf(plain.bodies[0].brep)) === JSON.stringify([0, 0, 0, 10, 10, 10]));

// A body's name: the design's own body keeps the name the file gave it ("Filament"), a plain "Body1" is named after
// the file (no name of its own); a component's body - its components' names, then its own.
check("a body's name: its own (Filament), none for a plain Body1, the path for a component's", f3dBodyLabel("Filament") === "Filament" && f3dBodyLabel("Body1") === "" && f3dBodyLabel("Body 12") === "" && f3dBodyLabel("") === "" && f3dBodyLabel("4020 czujnik/Body6") === "4020 czujnik / Body6", JSON.stringify(["Filament", "Body1", "4020 czujnik/Body6"].map(f3dBodyLabel)));

let said = "";
try {
  await readF3d(new TextEncoder().encode("not a zip at all"), wasm);
} catch (e) {
  said = (e as Error).message;
}
check("a file that isn't an .f3d: refused in words", /isn.t an \.f3d file/.test(said), said);
done();
