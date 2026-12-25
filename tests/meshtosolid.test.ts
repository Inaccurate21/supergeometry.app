// Run: npx tsx tests/meshtosolid.test.ts
//
// Mesh to Solid, start to finish (src/mesh2cad/convert.ts): a part made in the app, written as an STL file the way
// Export writes it, and that file's triangles made a solid again - flat faces flat, the hole a cylinder, the
// rounded corners true rounds; closed, valid, of the part's own volume.
import { getOC, makeBox, makeSphere, type Shape3D } from "replicad";
import { exportBodies, regenerate } from "../src/kernel/engine";
import { stlTriangles } from "../src/kernel/meshRound";
import { meshToSolid, widestTolerance } from "../src/mesh2cad/convert";
import { Cancelled } from "../src/mesh2cad/segment";
import type { Feature, Vec3 } from "../src/doc/types";
import { meshStepOf, reportLines, shortLength } from "../src/tools/meshSolidTool";
import { tr } from "../src/i18n";
import { bodies, block, check, circle, done, extrude, health, near, sketch, volume, XY } from "./kit";

const oc = getOC() as any;
const stlOf = async (fs: Feature[]): Promise<Float64Array> => stlTriangles(new Uint8Array(await (await exportBodies(fs, "stl")).arrayBuffer()))!;
/** The solid read back from its text, as the app's import step reads it, and measured. */
const read = (brep: string) => {
  const shape = oc.BRepToolsWrapper.Read(brep);
  const props = new oc.GProp_GProps();
  oc.BRepGProp.VolumeProperties(shape, props, false, false, false);
  return { shape, volume: props.Mass(), valid: new oc.BRepCheck_Analyzer(shape, true, false, false).IsValid() };
};

// A plate 60 × 40 × 12 with a hole of radius 6 through it and its four upright edges rounded with radius 5.
const plate: Feature[] = [...block("B", 60, 40, 12)];
await regenerate(plate);
const upright = (bodies().get("B") as any).edges
  .filter((e: any) => Math.abs(e.tangentAt(0.5).toTuple()[2]) > 0.999)
  .map((e: any) => ({ body: "B", mid: e.pointAt(0.5).toTuple() as Vec3, dir: e.tangentAt(0.5).toTuple() as Vec3, length: e.length as number }));
const hs = sketch("hs", XY(12), [circle("hc", 30, 20, 6)]);
const part: Feature[] = [...plate, { id: "R", name: "R", type: "fillet", edges: upright, radius: 5 } as Feature, hs, extrude("H", hs, -12, "cut")];
const built = await regenerate(part);
const solid = bodies().get("B") as Shape3D;
const V = (60 * 40 - (4 - Math.PI) * 25 - Math.PI * 36) * 12;
check("the part to start from: a rounded plate with a hole", !built.errors.length && upright.length === 4 && near(volume(solid), V, 1e-6) && health(solid).faces === 11, [built.errors, volume(solid), V, health(solid).faces]);

const tris = await stlOf(part);
check("written as an STL: some hundreds of triangles, no round face among them", tris.length / 9 > 100, tris.length / 9);
{
  const stages: string[] = [];
  let last = 0;
  let rising = true;
  const { brep, report } = meshToSolid(oc, tris, {
    progress: (stage, _m, at) => {
      if (stages[stages.length - 1] !== stage) stages.push(stage);
      rising &&= at >= last - 1e-12 && at <= 1;
      last = at;
    },
  });
  check("flat faces flat (six), the hole and the four rounds true cylinders; nothing left as flat triangles", report.faces.plane === 6 && report.faces.cylinder === 5 && Object.keys(report.faces).length === 2 && report.facetRegions === 0 && report.facetTriangles === 0, report);
  check("a closed, valid solid, one body", report.closed && report.bodies === 1, report);
  check("its volume is the part's own within 0.5 % (as is the mesh's own, near enough)", Math.abs(report.volume - V) / V < 5e-3 && Math.abs(report.meshVolume - V) / V < 0.01, [report.volume, report.meshVolume, V]);
  check("... in fact to a few millionths: the surfaces found are the part's own", Math.abs(report.volume - V) / V < 1e-5, Math.abs(report.volume - V) / V);
  check("the tolerance unset is found from the mesh, 1e-4 of its size at most; no point of the mesh is farther than that from its surface", report.tol > 0 && report.tol <= widestTolerance(report.size) + 1e-12 && near(report.size, Math.hypot(60, 40, 12), 1e-3) && report.maxDeviation <= report.tol, [report.tol, report.size, report.maxDeviation]);
  check("it said where it was, stage by stage, and never went back", rising && stages.join(" ") === "mesh threads segment_axes segment_pass1 segment_pass2 segment_cleanup freeform build_boundaries build_edges build_faces build_sew check", stages.join(" "));
  const back = read(brep);
  check("the solid as text reads back whole: valid, the same volume", back.valid && near(back.volume, report.volume, 1e-6), [back.valid, back.volume]);
  // ... and as a step of the project: an import of the kernel's own form.
  const r = await regenerate([{ id: "M", name: "M", type: "import", format: "brep", fileName: "part.stl", data: btoa(brep), apart: true } as Feature]);
  const body = bodies().get("M") as Shape3D;
  const h = body ? health(body) : null;
  check("put into a project as an import step it is a sound body of 11 faces, its hole a round face of radius 6", !r.errors.length && !!h && h.healthy && h.faces === 11 && r.bodies[0].faces.some((f) => f.round?.hole && near(f.round.r, 6, 1e-4)), [r.errors, h]);
}
{
  // Called off part of the way.
  let asked = 0;
  let threw: unknown = null;
  try {
    meshToSolid(oc, tris, { cancelled: () => ++asked > 3 });
  } catch (e) {
    threw = e;
  }
  check("called off part of the way: it stops, saying so", threw instanceof Cancelled && asked > 3, [String(threw), asked]);
}
{
  // A mesh with a triangle missing is not made a solid of.
  let said = "";
  try {
    meshToSolid(oc, tris.slice(9));
  } catch (e) {
    said = (e as Error).message;
  }
  check("a mesh that is not closed: refused, in words", /not closed/.test(said), said);
}
{
  // A tolerance asked for is the one used.
  const fine = meshToSolid(oc, tris, { tol: 0.001 }).report;
  check("a tolerance given is the one used; a finer one finds the same solid", near(fine.tol, 0.001, 1e-12) && fine.closed && fine.faces.cylinder === 5 && fine.faces.plane === 6, fine);
  // One wider than the strips' own bulge: within it the rounds are flat strips, and that is what is made of them.
  const wide = meshToSolid(oc, tris, { tol: 0.02 }).report;
  // (Some strips may be taken by a smooth face fitted within that loose tolerance: the volume stays the mesh's
  // within a hair.)
  check("one wider than the strips' bulge reads the rounds as flat strips: still a closed solid, of the mesh's own volume", near(wide.tol, 0.02, 1e-12) && wide.closed && !wide.faces.cylinder && wide.faces.plane > 100 && Math.abs(wide.volume - wide.meshVolume) / wide.meshVolume < 1e-4, wide);
}
// ---------------------------------------------------------------- more parts made here and written as STL
{
  const made = async (fs: Feature[]) => {
    const r = await regenerate(fs);
    const V = volume(bodies().get("B") as Shape3D);
    return { errors: r.errors, V, report: meshToSolid(oc, await stlOf(fs)).report };
  };
  const edgeRefs = (pick: (e: any) => boolean) =>
    (bodies().get("B") as any).edges.filter(pick).map((e: any) => ({ body: "B", mid: e.pointAt(0.5).toTuple() as Vec3, dir: e.tangentAt(0.5).toTuple() as Vec3, length: e.length as number }));
  // A boss on the plate.
  const bs = sketch("bs", XY(12), [circle("bc", 30, 20, 8)]);
  const boss = await made([...plate, bs, extrude("K", bs, 10, "join")]);
  check("a plate with a boss: seven flat faces and the boss's cylinder", !boss.errors.length && boss.report.closed && boss.report.faces.plane === 7 && boss.report.faces.cylinder === 1 && !boss.report.facetRegions && Math.abs(boss.report.volume - boss.V) / boss.V < 1e-6, boss.report);
  // A hole whose rim is rounded: the rounding is a piece of a torus.
  const holed = [...plate, hs, extrude("H", hs, -12, "cut")];
  await regenerate(holed);
  const rim = edgeRefs((e) => {
    const m = e.pointAt(0.25).toTuple();
    return Math.abs(m[2] - 12) < 1e-6 && Math.abs(Math.hypot(m[0] - 30, m[1] - 20) - 6) < 1e-6;
  });
  const torus = await made([...holed, { id: "RR", name: "RR", type: "fillet", edges: rim, radius: 2 } as Feature]);
  check("a hole with a rounded rim: the rounding is a torus's face, the hole a cylinder", !torus.errors.length && rim.length >= 1 && torus.report.closed && torus.report.faces.torus === 1 && torus.report.faces.cylinder === 1 && torus.report.faces.plane === 6 && !torus.report.facetRegions && Math.abs(torus.report.volume - torus.V) / torus.V < 1e-6, torus.report);
  // Every edge of the plate rounded: twelve cylinders and eight corners of a ball, whole. (By each corner's pole the
  // mesh is a fan of needles: the narrow wedges there were smooth faces of their own - 16 of them wanted here - until
  // they went to the ball they lie on.)
  await regenerate(plate);
  const every = edgeRefs(() => true);
  const ball = await made([...plate, { id: "RA", name: "RA", type: "fillet", edges: every, radius: 3 } as Feature]);
  check("every edge rounded: a closed solid of the part's volume, twelve cylinders, the corners spheres", !ball.errors.length && every.length === 12 && ball.report.closed && ball.report.faces.cylinder === 12 && ball.report.faces.sphere >= 8 && Math.abs(ball.report.volume - ball.V) / ball.V < 1e-5, ball.report);
  check("... twenty-six faces, as the part has: no smooth face and no flat triangle by the corners' poles", ball.report.facetTriangles === 0 && !ball.report.faces.freeform && ball.report.faces.sphere === 8 && ball.report.faces.plane === 6, [ball.report.facetRegions, ball.report.facetTriangles, ball.report.faces]);
  // The same on a cube with big round corners (40 s before, its corners' poles smooth faces), and a ball cut flat: the
  // flat's corners lie on the ball too, and it stays a flat.
  const cube = [...block("B", 30, 30, 30)];
  await regenerate(cube);
  const big = await made([...cube, { id: "RA", name: "RA", type: "fillet", edges: edgeRefs(() => true), radius: 8 } as Feature]);
  check("a cube with every edge rounded by 8: twelve cylinders, eight balls, six flats", big.report.closed && big.report.faces.cylinder === 12 && big.report.faces.sphere === 8 && big.report.faces.plane === 6 && Object.keys(big.report.faces).length === 3, big.report);
  const lens = makeSphere(10).cut(makeBox([-20, -20, 8], [20, 20, 30]) as Shape3D) as Shape3D;
  const cut = await made([{ id: "B", name: "B", type: "import", format: "brep", fileName: "b.brep", data: Buffer.from(lens.serialize()).toString("base64") } as Feature]);
  check("a ball cut flat: one ball and one flat", cut.report.closed && cut.report.faces.sphere === 1 && cut.report.faces.plane === 1 && Object.keys(cut.report.faces).length === 2, [cut.errors, cut.report]);
}

// ---------------------------------------------------------------- the tool's own words
{
  const fs = [
    { id: "a", name: "a", type: "import", format: "stl", fileName: "a.stl", data: "" },
    { id: "b", name: "b", type: "import", format: "step", fileName: "b.step", data: "" },
    ...block("B", 1, 1, 1),
  ] as Feature[];
  check("the tool is for a body put in from a mesh: that step is found, by the body or by a part of it", meshStepOf(fs, "a")?.id === "a" && meshStepOf(fs, "a:2")?.id === "a" && !meshStepOf(fs, "b") && !meshStepOf(fs, "B") && !meshStepOf(fs, undefined));
  check("lengths said shortly", shortLength(0) === "0" && shortLength(0.00731) === "0.0073" && shortLength(0.0000021612) === "0.0000022" && shortLength(12.5) === "13" && shortLength(123.456) === "123.5", [shortLength(0.00731), shortLength(0.0000021612), shortLength(12.5), shortLength(123.456)]);
  const r = { triangles: 2032, tol: 0.0000144, size: 73.1, faces: { plane: 6, cylinder: 5 }, facetRegions: 0, facetTriangles: 0, closed: true, bodies: 1, maxDeviation: 0.0000021612, volume: 27185.31, meshVolume: 27185.35, ms: 200 };
  const lines = reportLines(r);
  check("what was made, in words: the faces by kind, closed, the deviation, the volumes", lines.join("|") === "Faces: 6 flat faces, 5 cylinders|Closed solid: yes|Largest deviation from the mesh: 0.0000022 mm (tolerance 0.000014 mm)|Volume: 27185 mm³ (the mesh's: 27185 mm³, the same)", lines);
  const rough = reportLines({ ...r, faces: { plane: 41, cone: 1, other: 2 }, facetRegions: 2, facetTriangles: 40, closed: false, volume: 900, meshVolume: 1000 });
  check("... and when it went less well: triangles left flat said apart from the flat faces found, not closed, the volumes apart", rough.join("|") === "Faces: 1 flat face, 1 cone, 2 other faces|2 areas left as flat triangles (40): no true surface fitted|Closed solid: no - it is a surface with gaps|Largest deviation from the mesh: 0.0000022 mm (tolerance 0.000014 mm)|Volume: 900 mm³ (the mesh's: 1000 mm³, 10.00 % apart)", rough);
  // In Polish (the app's language here, where there is no setting kept): every line has its words.
  const pl = reportLines({ ...r, faces: { plane: 1, cylinder: 2, cone: 5, sphere: 1, torus: 22, other: 1 }, facetRegions: 1, facetTriangles: 0, bodies: 2 }, tr);
  check("in Polish, the words going with their numbers", pl.join("|") === "Ściany: 1 ściana płaska, 2 walce, 5 stożków, 1 kula, 22 torusy, 1 inna ściana|1 obszar pozostał jako płaskie trójkąty (0): nie dopasowano prawdziwej powierzchni|Bryła zamknięta: tak (2 bryły)|Największe odchylenie od siatki: 0.0000022 mm (tolerancja 0.000014 mm)|Objętość: 27185 mm³ (siatki: 27185 mm³, taka sama)", pl);
  const said = ["Learning curved surfaces: 12 of 40 search sites reviewed", "Constructing 27 shared boundary curves", "Assembling and sewing BRep, pass 2", "Making a solid of the mesh… 45 %", "Checking the solid"].map(tr);
  check("... and what it is doing while it works", said.join("|") === "Rozpoznawanie powierzchni krzywych: sprawdzono 12 z 40 miejsc|Budowanie wspólnych krzywych granicznych: 27|Składanie i zszywanie bryły, przebieg 2|Tworzenie bryły z siatki… 45 %|Sprawdzanie bryły", said);
}
done();
