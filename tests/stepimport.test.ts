// Run: npx tsx tests/stepimport.test.ts
// STEP files of several solids put in, written the ways other programs write them: in metres, in inches, bodies
// that touch, many bodies, CRLF line ends, a file cut short. Each solid has to come in as a body of its own, the
// right size in millimetres, sound - and each has to be usable afterwards (moved, cut, deleted by itself).
import { after, block, bodies, check, cylinder, done, health, near, volume } from "./kit";
import { exportBodies } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";
import type { Shape3D } from "replicad";

const text = async (fs: Feature[]) => new TextDecoder().decode(new Uint8Array(await (await exportBodies(fs, "step")).arrayBuffer()));
const put = (t: string, id = "In"): Feature => ({ id, name: "Imported", type: "import", format: "step", fileName: "x.step", data: Buffer.from(t, "utf8").toString("base64"), apart: true }) as Feature;
const vols = () => [...bodies().values()].map((b) => volume(b as Shape3D)).sort((a, b) => a - b);
const sound = () => [...bodies().values()].every((b) => health(b as Shape3D).healthy);

// A block (1000), a cylinder (pi * 16 * 8) sunk 2 into it, a block apart, a block touching the first.
const parts = [...block("A", 20, 10, 5), ...cylinder("C", 4, 8, 10, 5, 3), ...block("B", 4, 4, 4, [100, 0, 0]), ...block("T", 6, 10, 5, [13, 0, 0])];
const V = [64, 300, Math.PI * 128, 1000].sort((a, b) => a - b);
const mm = await text(parts);
const MILLI = /SI_UNIT\(\s*\.MILLI\.\s*,\s*\.METRE\.\s*\)/g;
// (Each solid of the file has its own units: all of them changed.)
check("the file: four solids, in millimetres", (mm.match(MILLI) ?? []).length >= 1 && (mm.match(/MANIFOLD_SOLID_BREP/g) ?? []).length === 4, `${mm.length} characters`);

{
  const r = await after([put(mm)]);
  const got = vols();
  check("four solids (two touching, one standing on another): four bodies, each its own size, sound", !r.errors.length && got.length === 4 && got.every((v, i) => near(v, V[i], 1e-3)) && sound(), `${got.map((v) => v.toFixed(2))} ${r.errors.join("; ")}`);
  check("  named In, In:1, In:2, In:3", [...bodies().keys()].join() === "In,In:1,In:2,In:3", [...bodies().keys()].join());
}

// ---- in metres: every length a thousand times as long
{
  const m = mm.replace(MILLI, "SI_UNIT($,.METRE.)");
  const r = await after([put(m)]);
  const got = vols();
  check("the same file in metres: four bodies, a thousand times the size each way", !r.errors.length && got.length === 4 && got.every((v, i) => near(v / 1e9, V[i], 1e-3)), `${got.map((v) => (v / 1e9).toFixed(2))} ${r.errors.join("; ")}`);
}

// ---- in inches (a unit made from another, as most programs write it)
{
  let top = Math.max(...[...mm.matchAll(/#(\d+)\s*=/g)].map((x) => Number(x[1])));
  const unit = /\(\s*LENGTH_UNIT\(\)\s*NAMED_UNIT\(\*\)\s*SI_UNIT\(\s*\.MILLI\.\s*,\s*\.METRE\.\s*\)\s*\)\s*;/g;
  const inch = mm.replace(unit, () => {
    const [a, b, c] = [++top, ++top, ++top];
    return `( CONVERSION_BASED_UNIT('INCH',#${a}) LENGTH_UNIT() NAMED_UNIT(#${c}) );
#${a} = LENGTH_MEASURE_WITH_UNIT(LENGTH_MEASURE(25.4),#${b});
#${b} = ( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) );
#${c} = DIMENSIONAL_EXPONENTS(1.,0.,0.,0.,0.,0.,0.);`;
  });
  const r = await after([put(inch)]);
  const got = vols();
  const k = 25.4 ** 3;
  check("the same file in inches: four bodies, 25.4 times the size each way", inch !== mm && !r.errors.length && got.length === 4 && got.every((v, i) => near(v / k, V[i], 1e-3)), `${got.map((v) => (v / k).toFixed(2))} ${r.errors.join("; ")}`);
}

// ---- CRLF line ends, as a file saved on Windows
{
  const r = await after([put(mm.replace(/\r?\n/g, "\r\n"))]);
  check("with Windows line ends: the same four", !r.errors.length && vols().length === 4, r.errors.join("; "));
}

// ---- each body used by itself afterwards
{
  await after([put(mm)]);
  const id = (v: number) => [...bodies().entries()].find(([, b]) => near(volume(b as Shape3D), v, 1e-2))![0];
  const [A, C, B, T] = [id(1000), id(Math.PI * 128), id(64), id(300)];
  const move: Feature = { id: "mv", name: "Move", type: "transform", bodies: [B], copy: false, op: { kind: "move", translate: [0, 0, 50] } } as unknown as Feature;
  const cut: Feature = { id: "bo", name: "Subtract", type: "boolean", op: "subtract", target: A, tools: [C] } as unknown as Feature;
  const del: Feature = { id: "de", name: "Delete", type: "delete", bodies: [T] } as unknown as Feature;
  const r = await after([put(mm), move, cut, del]);
  const got = vols();
  check("then one moved, one cut by another (its 2 mm in it), one deleted: two bodies left, the cut one 1000 - 32 pi, sound", !r.errors.length && sound() && got.length === 2 && near(got[0], 64, 1e-3) && near(got[1], 1000 - Math.PI * 32, 1e-2), `${[...bodies().keys()].join()} ${got.map((v) => v.toFixed(2))} ${r.errors.join("; ")}`);
}

// ---- two files put in: their bodies kept apart by name
{
  const two = await text([...block("P", 2, 2, 2), ...block("Q", 3, 3, 3, [10, 0, 0])]);
  const r = await after([put(mm, "In"), put(two, "In2")]);
  check("two files: six bodies, none over another's name", !r.errors.length && bodies().size === 6 && new Set(bodies().keys()).size === 6, [...bodies().keys()].join());
}

// ---- many bodies
{
  const many: Feature[] = [];
  for (let i = 0; i < 40; i++) many.push(...block(`M${i}`, 2 + (i % 5), 3, 1 + (i % 3), [(i % 8) * 12, Math.floor(i / 8) * 12, 0]));
  const t = await text(many);
  const t0 = performance.now();
  const r = await after([put(t)]);
  const want = many.length ? Array.from({ length: 40 }, (_, i) => (2 + (i % 5)) * 3 * (1 + (i % 3))).reduce((s, v) => s + v, 0) : 0;
  check("forty solids: forty bodies, their sizes kept", !r.errors.length && bodies().size === 40 && near(vols().reduce((s, v) => s + v, 0), want, 1e-2), `${bodies().size} bodies, ${Math.round(performance.now() - t0)} ms`);
}

// ---- a surface lying loose beside the solids: a body of its own after them, the solids as they are
{
  const { getOC, makeBox, makeCompound, drawRectangle } = await import("replicad");
  const oc = getOC();
  const write = (shape: { wrapped: unknown }): string => {
    const w = new oc.STEPControl_Writer();
    w.Transfer(shape.wrapped, oc.STEPControl_StepModelType.STEPControl_AsIs, true, new oc.Message_ProgressRange());
    w.Write("/loose.step");
    const t = oc.FS.readFile("/loose.step", { encoding: "utf8" }) as string;
    oc.FS.unlink("/loose.step");
    w.delete();
    return t;
  };
  const sheet = () => drawRectangle(10, 10).sketchOnPlane("XY", [50, 0, 0]).face();
  const say = () => [...bodies().entries()].map(([id, b]) => `${id} ${volume(b as Shape3D).toFixed(1)}`).join(", ");
  let r = await after([put(write(makeCompound([makeBox([0, 0, 0], [10, 10, 10]), sheet()])))]);
  check("one solid and a loose surface: the solid whole (1000), the surface a second body", !r.errors.length && bodies().size === 2 && near(volume(bodies().get("In") as Shape3D), 1000, 1e-6) && health(bodies().get("In:1") as Shape3D).solids === 0, say());
  r = await after([put(write(makeCompound([makeBox([0, 0, 0], [10, 10, 10]), makeBox([20, 0, 0], [30, 10, 10]), sheet()])))]);
  check("two solids and a loose surface: three bodies, the surface last", !r.errors.length && bodies().size === 3 && near(volume(bodies().get("In:1") as Shape3D), 1000, 1e-6) && health(bodies().get("In:2") as Shape3D).solids === 0, say());
}

// ---- a file cut short, and one that is not STEP at all: said in plain words
for (const [name, t] of [["cut short", mm.slice(0, Math.floor(mm.length * 0.6))], ["not a STEP file", "hello, this is a text file\n"], ["empty", ""]] as const) {
  const r = await after([put(t)]);
  check(`a file ${name}: said in plain words, or what could be read is sound`, r.errors.length ? r.errors.every((e) => /STEP|solid|file/i.test(e) && !/null|undefined|memory|exception|\bat \w+\./i.test(e)) : sound(), `${bodies().size} bodies ${r.errors.join("; ")}`);
}
// ---- an old project's import of two overlapping solids as one body (from before files were taken apart): Combine
// with it counted one solid in Intersect and the overlap twice in Union. Now it says the body's pieces run into each
// other; a step made before builds as it did.
{
  const two = await text([...block("P", 10, 10, 10), ...block("Q", 10, 10, 10, [5, 5, 5])]);
  const one = { ...put(two, "I"), apart: false } as Feature;
  const op = (o: string, gen?: number) => ({ id: "bo", name: "bo", type: "boolean", op: o, target: "B", tools: ["I"], ...(gen === undefined ? {} : { gen }) }) as unknown as Feature;
  for (const o of ["intersect", "union", "subtract"]) {
    const r = await after([one, ...block("B", 5, 5, 5, [12, 12, 12]), op(o)]);
    check(`one body of two overlapping solids, ${o}: refused, saying its pieces run into each other`, r.errors.length === 1 && /pieces that run into each other/.test(r.errors[0]), r.errors.join("; "));
  }
  const r = await after([one, ...block("B", 5, 5, 5, [12, 12, 12]), op("intersect", 2)]);
  check("...a step made before builds as it did", !r.errors.length && bodies().has("B"), r.errors.join("; "));
}
// ---- a body of many pieces the app made itself (rings side by side in one sketch), subtracted: its pieces are not
// tried against each other for overlaps, which only a file's solids can have. (Each pair was intersected: 49 rings
// took four times as long as before that check, rubber over three grip shapes 5 s more.)
{
  const { arrangement, materialRegions, regionRef } = await import("../src/sketch/regions");
  const es = Array.from({ length: 98 }, (_, k) => ({ id: `c${k}`, kind: "circle", center: [0, 0], radius: 3 + k }));
  const rings = [{ id: "s", name: "s", type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: es }, { id: "E", name: "E", type: "extrude", source: { kind: "profile", sketch: "s", regions: materialRegions(arrangement(es as never)).map(regionRef) }, distance: 10, mode: "new" }, ...cylinder("C", 4, 30, 60, 0, -5)] as Feature[];
  const cut = (gen: number) => ({ id: "BO", name: "BO", type: "boolean", op: "subtract", target: "E", tools: ["C"], gen }) as unknown as Feature;
  const ms: number[] = [];
  const vols: number[] = [];
  for (const gen of [2, 4]) {
    await after(rings);
    const t0 = performance.now();
    const r = await after([...rings, cut(gen)], "E");
    ms.push(performance.now() - t0);
    vols.push(r.errors.length ? NaN : volume(r.body));
  }
  check("49 rings side by side, a pin cut through them: as quick as before and the same body", ms[1] < 2 * ms[0] + 200 && near(vols[0], vols[1], 1e-6), `${ms.map(Math.round).join(" / ")} ms, ${vols.join(" / ")}`);
}

// ---- a file of triangles only (a tessellated solid, as the newer STEP allows): read as a mesh is, a solid of the
// box's size. (It came in as one damaged face that could not be drawn.)
{
  const P = [0, 1].flatMap((z) => [0, 1].flatMap((y) => [0, 1].map((x) => [x * 10, y * 20, z * 30])));
  const T = [[0, 2, 3], [0, 3, 1], [4, 5, 7], [4, 7, 6], [0, 1, 5], [0, 5, 4], [1, 3, 7], [1, 7, 5], [3, 2, 6], [3, 6, 7], [2, 0, 4], [2, 4, 6]];
  const tess = (kind: string) => `ISO-10303-21;
HEADER;
FILE_DESCRIPTION((''),'2;1');
FILE_NAME('mesh.stp','',(''),(''),'','','');
FILE_SCHEMA(('AP242_MANAGED_MODEL_BASED_3D_ENGINEERING_MIM_LF { 1 0 10303 442 1 1 4 }'));
ENDSEC;
DATA;
#1=APPLICATION_CONTEXT('ap242_managed_model_based_3d_engineering');
#2=PRODUCT_CONTEXT('',#1,'mechanical');
#3=PRODUCT('Mesh','Mesh','',(#2));
#4=PRODUCT_DEFINITION_FORMATION('','',#3);
#5=PRODUCT_DEFINITION_CONTEXT('part definition',#1,'design');
#6=PRODUCT_DEFINITION('design','',#4,#5);
#7=PRODUCT_DEFINITION_SHAPE('','',#6);
#8=( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) );
#9=( NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.) );
#10=( NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT() );
#11=UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-07),#8,'distance_accuracy_value','');
#12=( GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#11)) GLOBAL_UNIT_ASSIGNED_CONTEXT((#8,#9,#10)) REPRESENTATION_CONTEXT('','') );
#13=COORDINATES_LIST('',8,(${P.map((p) => `(${p.map((x) => x.toFixed(1)).join(",")})`).join(",")}));
#14=TRIANGULATED_FACE('',#13,8,(),$,(),(${T.map((t) => `(${t.map((i) => i + 1).join(",")})`).join(",")}));
#15=${kind}('',(#14),$);
#16=TESSELLATED_SHAPE_REPRESENTATION('',(#15),#12);
#17=SHAPE_DEFINITION_REPRESENTATION(#7,#16);
ENDSEC;
END-ISO-10303-21;
`;
  for (const kind of ["TESSELLATED_SOLID", "TESSELLATED_SHELL"]) {
    const r = await after([put(tess(kind), "M")], "M");
    const h = r.body && health(r.body as Shape3D);
    check(`a STEP file of triangles only (${kind}): one sound solid of 10 x 20 x 30`, !r.errors.length && bodies().size === 1 && !!h?.healthy && near(volume(r.body), 6000, 1e-6), `${volume(r.body)} ${h?.healthy} ${r.errors.join("; ")}`);
  }
}
done();
