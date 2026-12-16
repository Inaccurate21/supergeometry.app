// Run: npx tsx tests/meshthread.test.ts
//
// Threads in Mesh to Solid (src/mesh2cad/thread.ts): a screw's thread found in its mesh (its pitch, hand and size),
// taken out (the shank left a plain round face) and cut again by the app's own Thread step - the screw a solid of a
// few true faces in well under a second, where its thread's tens of thousands of triangles took minutes as facets.
import { getOC, measureVolume } from "replicad";
import { check, done } from "./kit";
import { debugBodies, exportBodies, regenerate } from "../src/kernel/engine";
import { stlTriangles } from "../src/kernel/meshRound";
import { arrangement, regionRef } from "../src/sketch/regions";
import { buildMesh } from "../src/mesh2cad/mesh";
import { cutThread, findThreads } from "../src/mesh2cad/thread";
import { meshToSolid } from "../src/mesh2cad/convert";
import { reportLines } from "../src/tools/meshSolidTool";
import { readFileSync } from "node:fs";

const oc = getOC() as any;
const XY = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] };
const regs = (es: any[]) => arrangement(es).regions.map(regionRef);
const R6 = 17 / Math.sqrt(3);
const head = [{ id: "h", kind: "polygon", center: [0, 0], radius: R6, sides: 6, angle: 0 }, { id: "c", kind: "circle", center: [0, 0], radius: 5 }];
const screw: any[] = [
  { id: "s1", name: "Sketch", type: "sketch", plane: XY, entities: head },
  { id: "b", name: "Head", type: "extrude", source: { kind: "profile", sketch: "s1", regions: regs(head) }, distance: 6.4, mode: "new" },
  { id: "shank", name: "Shank", type: "extrude", source: { kind: "profile", sketch: "s1", regions: regs(head).filter((r: any) => r.a < 100) }, distance: -30, mode: "join", target: "b" },
];
const r0: any = await regenerate(screw);
const sf = r0.bodies[0].faces.find((f: any) => f.type === "CYLINDRE");
const threaded = (more: Record<string, unknown> = {}) => [...screw, { id: "t", name: "Thread", type: "thread", face: { body: "b", center: sf.center, normal: sf.normal, area: sf.area }, pitch: 1.5, ...more }];
/** The project's bodies as an STL file's triangles, and the volume of the first body. */
const meshOf = async (fs: any[]) => {
  await regenerate(fs);
  const v = Math.abs(measureVolume(debugBodies().get("b")!));
  return { tris: stlTriangles(new Uint8Array(await (await exportBodies(fs, "stl")).arrayBuffer()))!, v };
};
/** The solid put back in the app: the import step holding it, and the Thread steps the report asks for. */
const putBack = async (brep: string, report: any) => {
  const steps: any[] = [{ id: "m", name: "Mesh", type: "import", format: "brep", fileName: "screw.stl", data: btoa(brep), apart: true }];
  (report.threads ?? []).forEach((t: any, i: number) => steps.push({ id: `t${i}`, name: `Thread ${i + 1}`, type: "thread", face: { body: "m", ...t.face }, pitch: t.pitch, ...(t.left ? { left: true } : {}), round: { r: t.diameter / 2, hole: false }, ...(t.spec ? { spec: t.spec } : {}) }));
  const r: any = await regenerate(steps);
  const s = debugBodies().get("m");
  return { errors: r.errors.map((e: any) => e.message), v: s ? Math.abs(measureVolume(s)) : 0 };
};

// ---------------------------------------------------------------- an M10 screw, right-handed
{
  const { tris, v } = await meshOf(threaded());
  const m = buildMesh(tris)!;
  const t0 = Date.now();
  const found = findThreads(m);
  const tf = Date.now() - t0;
  const t = found[0];
  check("the thread is found: one, M10 × 1.5, right-handed, outside", found.length === 1 && t.spec === "M10" && Math.abs(t.pitch - 1.5) < 1e-9 && !t.left && !t.inside, { n: found.length, spec: t?.spec, pitch: t?.pitch, left: t?.left, inside: t?.inside, ms: tf });
  check("...its axis the shank's (Z through the middle), its run the shank's 30 mm", !!t && Math.abs(Math.abs(t.a[2]) - 1) < 1e-9 && Math.hypot(t.o[0] - t.a[0] * t.o[2], t.o[1] - t.a[1] * t.o[2]) < 0.05 && t.z1 - t.z0 > 28 && t.z1 - t.z0 < 30.5, t && { a: t.a, o: t.o, z0: t.z0, z1: t.z1 });
  check("...its depth an ISO thread's (crests at 5, roots near 4.1)", !!t && Math.abs(t.rMax - 5) < 0.05 && t.rMin > 3.9 && t.rMin < 4.3, t && { rMin: t.rMin, rMax: t.rMax });
  const cut = cutThread(m, t);
  check("the thread is cut out cleanly: a closed mesh of a few hundred triangles, the shank 10 across, 30 long", !("why" in cut) && buildMesh(cut.tris)!.watertight && cut.tris.length / 9 < 2000 && Math.abs(cut.cut.r - 5) < 1e-9 && Math.abs(cut.cut.length - 30) < 0.3, "why" in cut ? cut.why : { tris: cut.tris.length / 9, r: cut.cut.r, len: cut.cut.length });
  const t1 = Date.now();
  const { brep, report } = meshToSolid(oc, tris);
  const ms = Date.now() - t1;
  const th = report.threads?.[0];
  check("Mesh to Solid: a closed solid of true faces only, in seconds", report.closed && report.bodies === 1 && report.facetTriangles === 0 && (report.faces.cylinder ?? 0) >= 1 && ms < 20000, { faces: report.faces, facets: report.facetTriangles, ms });
  check("...says the thread: M10, pitch 1.5, 10 across, 30 long, on the face round the shank", report.threads?.length === 1 && th!.spec === "M10" && th!.pitch === 1.5 && !th!.left && Math.abs(th!.diameter - 10) < 1e-9 && Math.abs(th!.length - 30) < 0.3 && Math.abs(th!.face.area - Math.PI * 10 * th!.length) < 1, report.threads);
  const plain = Math.abs(measureVolume(debugBodies().get("b")!));
  check("...the volume with the shank plain: the thread's groove more than the mesh's", report.volume > report.meshVolume && report.volume - report.meshVolume > 300 && report.volume - report.meshVolume < 500, { volume: report.volume, mesh: report.meshVolume, plainApp: plain });
  const back = await putBack(brep, report);
  check("put back in the app with its Thread step: the thread cut again, the volume the screw's own (within 0.5 %)", !back.errors.length && Math.abs(back.v - v) / v < 0.005, { errors: back.errors, v: back.v, screw: v });
  const lines = reportLines(report);
  check("the report says the thread found and that the volume is before it is cut", lines.some((l) => l.startsWith("1 thread found") && l.includes("M10 × 1.5")) && lines.some((l) => l.includes("before the threads are cut")), lines);
}

// ---------------------------------------------------------------- left-handed, fine pitch
{
  const { tris, v } = await meshOf(threaded({ left: true, pitch: 1 }));
  const { brep, report } = meshToSolid(oc, tris);
  const th = report.threads?.[0];
  check("a left-handed M10 × 1 is found as one: left, pitch 1, the fine size", report.closed && report.threads?.length === 1 && th!.left && th!.pitch === 1 && th!.spec === "M10×1", report.threads);
  const back = await putBack(brep, report);
  check("...cut again left-handed: the volume the screw's own", !back.errors.length && Math.abs(back.v - v) / v < 0.005, { errors: back.errors, v: back.v, screw: v });
  check("...the report marks it LH", reportLines(report).some((l) => l.endsWith(": M10×1 LH")), reportLines(report));
}

// ---------------------------------------------------------------- what is not a thread stays as it was
{
  const { tris } = await meshOf(screw);
  check("a plain screw blank: no thread found", findThreads(buildMesh(tris)!).length === 0);
  const { report } = meshToSolid(oc, tris);
  check("...and none in its report", report.closed && !report.threads && !report.threadsLeft, report);
  const bump = stlTriangles(new Uint8Array(readFileSync(new URL("./fixtures/mesh/bump-box.stl", import.meta.url))))!;
  check("a box with a smooth bump: no thread found", findThreads(buildMesh(bump)!).length === 0);
}

// ---------------------------------------------------------------- a thread in a hole: found, left as it was
{
  const nutS = [{ id: "n", kind: "polygon", center: [0, 0], radius: R6, sides: 6, angle: 0 }, { id: "h", kind: "circle", center: [0, 0], radius: 4.25 }];
  const nut: any[] = [
    { id: "s2", name: "Nut sketch", type: "sketch", plane: XY, entities: nutS },
    { id: "b", name: "Nut", type: "extrude", source: { kind: "profile", sketch: "s2", regions: regs(nutS).filter((r: any) => r.a > 100) }, distance: 8, mode: "new" },
  ];
  const rn: any = await regenerate(nut);
  const hole = rn.bodies[0].faces.find((f: any) => f.type === "CYLINDRE");
  const { tris } = await meshOf([...nut, { id: "nt", name: "Thread", type: "thread", face: { body: "b", center: hole.center, normal: hole.normal, area: hole.area }, pitch: 1.5 }]);
  const m = buildMesh(tris)!;
  const found = findThreads(m);
  check("a nut's thread is found as an inside one, pitch 1.5", found.length === 1 && found[0].inside && Math.abs(found[0].pitch - 1.5) < 1e-9, found.map((t) => ({ inside: t.inside, pitch: t.pitch, spec: t.spec })));
  const cut = found[0] && cutThread(m, found[0]);
  check("...and left as it was, saying why", !!cut && "why" in cut && cut.why === "a thread in a hole", cut && ("why" in cut ? cut.why : "cut"));
}

done();
