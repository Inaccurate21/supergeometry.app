// Run: npx tsx tests/shellwalls.test.ts - a shell's own wall checks on a shell whose edges are loose.
//
// The mouse of mouse.test.ts (outline, side shape, 6 mm top round, 1 mm foot round) hollowed from below in one
// step comes out with its corners allowed 1.7 mm off, and no wall behind the foot round. The checks a shell is held
// to must say so every time, whether or not the shell has been cut into triangles for them yet: cut face by face,
// they said the wall was there - the second time asked, once the triangles were made, or the first, on a machine
// where cutting them was judged the quicker way.
import { getOC } from "replicad";
import { check, done, sketch, profile, after, bodies, volume, health, rect, circle, extrude, XY, YZ } from "./kit";
import { edgeRefs, faceRef } from "./grid";
import type { Feature, SketchEntity, Vec3 } from "../src/doc/types";
import { deepCopy } from "../src/kernel/health";
import { shellChecks } from "../src/kernel/engine";

const fs: Feature[] = [];
const sk = (id: string, pl: ReturnType<typeof XY>, es: SketchEntity[]) => {
  fs.push(sketch(id, pl, es));
  return es;
};
const outline = sk("sTop", XY(), [
  { id: "ol", kind: "spline", closed: true, mode: "fit", points: [[0, -1], [21, 5], [28, 35], [31, 75], [26, 104], [0, 117], [-26, 104], [-31, 75], [-28, 35], [-21, 5]] } as SketchEntity,
]);
fs.push({ id: "mouse", name: "Shape", type: "extrude", source: profile("sTop", outline), distance: 45, mode: "new" } as Feature);
const side = sk("sSide", YZ(-40), [
  { id: "bot", kind: "line", a: [-5, 0], b: [122, 0] } as SketchEntity,
  { id: "back", kind: "line", a: [122, 0], b: [122, 11] } as SketchEntity,
  { id: "topc", kind: "spline", closed: false, mode: "fit", points: [[122, 11], [104, 28], [74, 37.5], [40, 31], [10, 20], [-5, 15]] } as SketchEntity,
  { id: "front", kind: "line", a: [-5, 15], b: [-5, 0] } as SketchEntity,
]);
fs.push({ id: "sideCut", name: "Side shape", type: "extrude", source: profile("sSide", side), distance: 80, mode: "intersect", target: "mouse" } as Feature);
await after(fs);
fs.push({ id: "rimRound", name: "Round the top", type: "fillet", edges: edgeRefs("mouse", (m) => m[2] > 2), radius: 6 } as Feature);
await after(fs);
fs.push({ id: "footRound", name: "Round the foot", type: "fillet", edges: edgeRefs("mouse", (m) => Math.abs(m[2]) < 1e-6), radius: 1 } as Feature);
const { errors } = await after(fs);
check("the mouse body builds", !errors.length, errors);
const body = bodies().get("mouse")!;

/** The biggest tolerance of a shape's corners. */
function loosest(s: typeof body): number {
  const oc = getOC();
  const ex = new oc.TopExp_Explorer(s.wrapped, oc.TopAbs_ShapeEnum.TopAbs_VERTEX, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  let most = 0;
  for (; ex.More(); ex.Next()) {
    const v = oc.TopoDS.Vertex(ex.Current());
    most = Math.max(most, oc.BRep_Tool.Tolerance(v));
    v.delete();
  }
  ex.delete();
  return most;
}
const unit = (v: number[]) => {
  const l = Math.hypot(v[0], v[1], v[2]);
  return v.map((x) => x / l) as Vec3;
};

for (const t of [1.6, 1.2]) {
  // As the step does it: on a copy of the body, hollowed from its flat bottom in one go.
  const c = deepCopy(body);
  const bottom = c.faces.find((f) => unit(f.normalAt().toTuple())[2] < -0.99 && Math.abs(f.center.z) < 1e-6)!;
  const kept = c.faces.filter((g) => !g.isSame(bottom));
  const one = c.shell(t, (finder) => finder.inList([bottom]));
  check(`${t} thick: the one-step shell's corners are loose (over a millimetre)`, loosest(one) > 1, loosest(one));
  const first = shellChecks(c, one, kept, t);
  // (Asked again: the body and the shell are cut into triangles by now.)
  const again = shellChecks(c, one, kept, t);
  check(`${t} thick: no wall behind the foot round, and the checks say so`, !first.walls, first);
  check(`${t} thick: the same answers asked again`, again.walls === first.walls && again.hollow === first.hollow, { first, again });
  check(`${t} thick: hollow inside`, first.hollow && again.hollow, { first, again });
}

// A block 50 x 40 x 20 with a ball pocket under a round channel, its top behind the channel opened, walls 2: refused,
// or open with every corner where it should be. (It came back with two corners a third of a mm off, the picture of
// the body poking out of its top.)
{
  const { PARTS } = await import("./blendparts");
  const { regenerate } = await import("../src/kernel/engine");
  const P = PARTS.ball();
  const r0: any = await regenerate(structuredClone(P));
  const top = r0.bodies[0].faces.find((f: any) => f.type === "PLANE" && f.normal[2] > 0.99 && f.center[1] > 5);
  const r: any = await regenerate(structuredClone([...P, { id: "S", name: "S", type: "shell", body: "E", thickness: 2, faces: [{ body: "E", center: top.center, normal: top.normal, area: top.area, step: top.step }] } as Feature]));
  const b = r.bodies[0];
  let hi = -Infinity;
  for (let i = 2; i < b.positions.length; i += 3) hi = Math.max(hi, b.positions[i]);
  check("a block with a ball pocket, its top opened, walls 2: refused or nothing past the top", r.errors.length > 0 || hi < 20.01, { errors: r.errors.map((e: any) => e.message), hi });
}

// A block with a round bar through it, slanted, hollowed from below 1.2 thick: built, as it was before the check
// above came in (its corners are loose, but its walls stand).
{
  const { PARTS } = await import("./blendparts");
  const { regenerate } = await import("../src/kernel/engine");
  const P = PARTS.xcyl();
  const r0: any = await regenerate(structuredClone(P));
  const bottom = r0.bodies[0].faces.find((f: any) => f.type === "PLANE" && f.normal[2] < -0.99);
  const r: any = await regenerate(structuredClone([...P, { id: "S", name: "S", type: "shell", body: r0.bodies[0].id, thickness: 1.2, faces: [{ body: r0.bodies[0].id, center: bottom.center, normal: bottom.normal, area: bottom.area, step: bottom.step }] } as Feature]));
  check("a block with a slanted round bar, hollowed from below 1.2 thick: built", !r.errors.length, r.errors.map((e: any) => e.message));
}

// A five-pointed star drawn as one closed spline and pulled up, opened at the top with walls thicker than its points
// bend: refused at once, saying so (it broke the engine down, or worked for minutes before saying the walls do not
// fit). Walls thinner than the bend are made.
{
  const star = Array.from({ length: 10 }, (_, k) => [(k % 2 ? 4 : 10) * Math.cos((k * Math.PI) / 5), (k % 2 ? 4 : 10) * Math.sin((k * Math.PI) / 5)]);
  const es = [{ id: "s0", kind: "spline", points: star, closed: true, mode: "fit" }] as never as SketchEntity[];
  for (const gen of [3, 4]) {
    const base: Feature[] = [sketch("s", XY(), es), { id: "E", name: "E", type: "extrude", source: profile("s", es), distance: 10, mode: "new", gen } as never];
    await after(base, "E");
    const top = faceRef("E", (n) => n[2] > 0.99);
    // (A step saved before is left to the kernel as it was: not asked here, it can break the engine down.)
    if (gen === 4) {
      const t0 = performance.now();
      let said = "";
      try {
        const r = await after([...base, { id: "F", name: "F", type: "shell", body: "E", faces: [top], thickness: 0.4, gen } as never], "E");
        said = r.errors.join();
      } catch (err) {
        said = String(err);
    }
    const ms = performance.now() - t0;
    check(`gen ${gen}: a spline star shelled 0.4 thick: refused at once, the bend named`, /bends tighter \(a radius of about 0\.16 mm\)/.test(said) && ms < 5000, { said, ms });
    }
    const thin = await after([...base, { id: "F", name: "F", type: "shell", body: "E", faces: [top], thickness: 0.15, gen } as never], "E");
    check(`gen ${gen}: ...0.15 thick: built`, !thin.errors.length && Math.abs(volume(thin.body)) < 0.5 * 1087.66, { errors: thin.errors, v: volume(thin.body) });
  }
}

// A flat ellipse 40 x 4 pulled up 20 and opened at both ends, walls 0.241 thick: its ends bend round 0.2 mm. A project
// saved with it built a sound tube of 81.21 x 0.241 - pi x 0.241^2 = 19.389 mm2 times 20 (387.8), and still does. A step
// made from now on is refused, the bend named.
{
  const es = [{ id: "e", kind: "ellipse", center: [0, 0], rx: 20, ry: 2, rotation: 0 }] as never as SketchEntity[];
  for (const gen of [3, 4]) {
    const base: Feature[] = [sketch("s", XY(), es), { id: "E", name: "E", type: "extrude", source: profile("s", es), distance: 20, mode: "new", gen } as never];
    await after(base, "E");
    const ends = [faceRef("E", (n) => n[2] > 0.99), faceRef("E", (n) => n[2] < -0.99)];
    const r = await after([...base, { id: "F", name: "F", type: "shell", body: "E", faces: ends, thickness: 0.241, gen } as never], "E");
    const h = r.body && health(r.body);
    if (gen === 3) check("gen 3: a flat ellipse's tube 0.241 thick: built as before, 387.8", !r.errors.length && !!h && h.healthy && Math.abs(h.volume - 387.8) < 387.8 * 3e-3, { errors: r.errors, v: h?.volume });
    else check("gen 4: ...refused, the bend named", /bends tighter \(a radius of about 0\.2 mm\)/.test(r.errors.join()), r.errors);
  }
}

// An open box 60 x 40 x 25 (floor 3 thick) with two ribs and a boss standing on its floor, hollowed from below 1.2
// thick: the plain hollow comes out unsound, and a hair thicker makes it. A step made from now on skipped that try and
// was refused; it builds as one saved before does.
{
  const s = sketch("s", XY(), [rect("r", 0, 0, 60, 40)]);
  const p = sketch("p", XY(25), [rect("p", 3, 3, 57, 37)]);
  const r = sketch("r", XY(3), [rect("a", 20, 3, 22, 37), rect("b", 38, 3, 40, 37), circle("c", 10, 20, 4)]);
  const base = [s, extrude("E", s, 25), p, extrude("P", p, -22, "cut", { target: "E" }), r, extrude("R", r, 12, "join", { target: "E" })];
  await after(base, "E");
  const bottom = faceRef("E", (n) => n[2] < -0.99);
  const got: Record<number, { errors: string[]; v: number }> = {};
  for (const gen of [3, 4]) {
    const g = await after([...base, { id: "F", name: "F", type: "shell", body: "E", faces: [bottom], thickness: 1.2, gen } as never], "E");
    got[gen] = { errors: g.errors, v: g.body ? health(g.body).volume : 0 };
  }
  check("a ribbed box hollowed from below 1.2 thick: built, as a step saved before builds it", !got[3].errors.length && !got[4].errors.length && Math.abs(got[4].v - got[3].v) < 1e-6 * got[3].v && got[3].v < 0.8 * 33856, got);
}

// A block with "Q@" cut 3 deep into its top, hollowed from below 0.8 thick: the letters' walls are too close for
// that, and it says so. The hollow was tried again a hair thicker three times, and once more grown out through the
// opening, each try over 10 s, though what failed was neither: the refusal took 80 s.
{
  const { readFileSync } = await import("node:fs");
  const opentype = (await import("opentype.js")).default as unknown as { parse(b: ArrayBuffer): unknown };
  const { textOutlines } = await import("../src/sketch/textLayout");
  const { arrangement, materialRegions, regionRef } = await import("../src/sketch/regions");
  const file = readFileSync("node_modules/@fontsource/roboto-slab/files/roboto-slab-latin-400-normal.woff");
  const font = opentype.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
  const es = (textOutlines(font as never, "Q@", [0, 0], 12, 0, "center") as SketchEntity[]).map((e, i) => ({ ...e, id: `t${i}` }));
  const regions = materialRegions(arrangement(es)).map(regionRef);
  const base: Feature[] = [
    sketch("bs", XY(), [{ id: "br", kind: "polyline", points: [[-30, -15], [30, -15], [30, 15], [-30, 15]], closed: true } as never]),
    { id: "B", name: "B", type: "extrude", source: profile("bs", [{ id: "br", kind: "polyline", points: [[-30, -15], [30, -15], [30, 15], [-30, 15]], closed: true } as never]), distance: 10, mode: "new", gen: 4 } as never,
    sketch("t", XY(10), es),
    { id: "C", name: "C", type: "extrude", source: { kind: "profile", sketch: "t", regions }, distance: -3, mode: "cut", target: "B", gen: 4 } as never,
  ];
  await after(base, "B");
  const bottom = faceRef("B", (n, c) => n[2] < -0.99 && Math.abs(c[2]) < 1e-6);
  const t0 = performance.now();
  const r = await after([...base, { id: "F", name: "F", type: "shell", body: "B", faces: [bottom], thickness: 0.8, gen: 4 } as never], "B");
  const ms = performance.now() - t0;
  check("letters cut in a block, hollowed from below: refused, in well under a minute", /don't fit everywhere/.test(r.errors.join()) && ms < 50000, { errors: r.errors, ms });
}

done();
