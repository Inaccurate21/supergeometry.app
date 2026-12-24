// Run: npx tsx tests/wrap.test.ts - Project as Edge (a sketch drawn onto the
// faces seen from it, or edges onto a face: the faces split along them) and
// Wrap & Emboss (a sketch wrapped round a round face, raised or sunk).
import { after, check, done, profile, rect, sketch, XY } from "./kit";
import { makePolygon, measureVolume } from "replicad";
import { debugBodies, regenerate } from "../src/kernel/engine";
import { healthOf, isHealthy } from "../src/kernel/repair";
import { wrapOnto } from "../src/kernel/wrap";
import { validNow } from "../src/kernel/health";
import { measureVolume as exactVolume } from "../src/kernel/ocFree";
import { arrangement, regionRef } from "../src/sketch/regions";
import { projectRegions } from "../src/sketch/edit";
import type { Feature, PlaneDef } from "../src/doc/types";

// A 100 x 60 x 20 box.
const boxEs = [rect("b", 0, 0, 100, 60)];
const box: Feature[] = [sketch("bs", XY(0), boxEs), { id: "B", name: "Box", type: "extrude", source: profile("bs", boxEs), distance: 20, mode: "new" } as Feature];
const circle = [{ id: "c", kind: "circle", center: [50, 30], radius: 10 }];

async function bodyAfter(fs: Feature[], id: string): Promise<{ s: any; err?: string }> {
  const { body, err } = await after(fs, id);
  return { s: body, err };
}
const v0 = 100 * 60 * 20;

// ---- Project as Edge from a sketch: onto the faces seen from it only.
for (const [z, where] of [
  [40, "above the box: onto its top face, not the bottom"],
  [20, "on the top face itself"],
  [-15, "below the box: onto its bottom face"],
] as [number, string][]) {
  const { s, err } = await bodyAfter([...box, sketch("cs", XY(z), circle), { id: "P", name: "P", type: "imprint", body: "B", source: profile("cs", circle) } as Feature], "B");
  check(`a circle ${where}: the box has one face more, its size unchanged`, !err && s?.faces.length === 7 && Math.abs(measureVolume(s) - v0) < 1e-3 && isHealthy(healthOf(s)), err ?? `${s?.faces.length} faces`);
  if (s) {
    const split = s.faces.filter((f: any) => Math.abs(f.center.z - (z < 0 ? 0 : 20)) < 1e-6 && f.geomType === "PLANE");
    check(`  ...it is the ${z < 0 ? "bottom" : "top"} face that is split, a disc of the circle's size`, split.length === 2 && split.some((f: any) => Math.abs(f.center.x - 50) < 1e-6 && Math.abs(f.center.y - 30) < 1e-6), String(split.length));
  }
}
const off = [{ id: "c", kind: "circle", center: [300, 30], radius: 10 }];
const miss = await bodyAfter([...box, sketch("cs", XY(40), off), { id: "P", name: "P", type: "imprint", body: "B", source: profile("cs", off) } as Feature], "B");
check("a circle beside the box lands on nothing: said so", !!miss.err && /Nothing lands/.test(miss.err), miss.err);
// A sketch from the front, across the box's side: onto that side face.
const sideEs = [rect("r", 20, 5, 40, 15)];
const side = await bodyAfter([...box, sketch("ss", { origin: [0, -30, 0], xDir: [1, 0, 0], normal: [0, -1, 0] }, sideEs), { id: "P", name: "P", type: "imprint", body: "B", source: profile("ss", sideEs) } as Feature], "B");
check("a rectangle from the front: the front face split (not the back)", !side.err && side.s?.faces.length === 7 && side.s.faces.filter((f: any) => Math.abs(f.center.y) < 1e-6).length === 2, side.err ?? String(side.s?.faces.length));

// ---- Project as Edge from edges: a post's rim onto the box's top face.
const postEs = [{ id: "p", kind: "circle", center: [20, 20], radius: 5 }];
const post: Feature[] = [sketch("ps", XY(30), postEs), { id: "Q", name: "Post", type: "extrude", source: profile("ps", postEs), distance: 10, mode: "new" } as Feature];
const rim = { body: "Q", mid: [25, 20, 30], dir: [0, 1, 0], length: 2 * Math.PI * 5 } as any;
const top = { body: "B", center: [50, 30, 20], normal: [0, 0, 1], area: 6000 } as any;
const ed = await bodyAfter([...box, ...post, { id: "P", name: "P", type: "imprint", body: "B", edges: [rim], face: top } as Feature], "B");
check("a post's rim projected onto the top face: split there, a disc under the post", !ed.err && ed.s?.faces.length === 7 && ed.s.faces.some((f: any) => Math.abs(f.center.x - 20) < 1e-6 && Math.abs(f.center.y - 20) < 1e-6 && Math.abs(f.center.z - 20) < 1e-6), ed.err ?? String(ed.s?.faces.length));

// ---- Wrap & Emboss: a 20 x 10 rectangle on a plane touching a 20 mm radius cylinder.
const cylEs = [{ id: "c", kind: "circle", center: [0, 0], radius: 20 }];
const cyl: Feature[] = [sketch("cy", XY(0), cylEs), { id: "C", name: "Cylinder", type: "extrude", source: profile("cy", cylEs), distance: 60, mode: "new" } as Feature];
const vc = Math.PI * 400 * 60;
const tangent: PlaneDef = { origin: [20, 0, 0], xDir: [0, 1, 0], normal: [1, 0, 0] };
await regenerate(cyl);
const cylSide = [...debugBodies()].find(([k]) => k === "C")![1].faces.find((f: any) => f.geomType === "CYLINDRE");
const round = { body: "C", center: [0, 0, 30], normal: cylSide.normalAt().toTuple(), area: 2 * Math.PI * 20 * 60 } as any;
const wrapOf = (es: any[], h: number, plane = tangent) => [...cyl, sketch("ws", plane, es), { id: "W", name: "W", type: "wrap", source: profile("ws", es), face: round, height: h } as Feature];
const lbl = [rect("l", -10, 20, 10, 30)];
const up = await bodyAfter(wrapOf(lbl, 2), "C");
// Raised 2 mm: the rectangle's area times 2, a little more for being further out (mean radius 21 over 20).
const added = up.s ? measureVolume(up.s) - vc : 0;
check("raised 2 mm: 20 x 10 x 2, out at 21 mm on average: 420 mm³ more", !up.err && Math.abs(added - 420) < 1, up.err ?? added.toFixed(3));
const bb = up.s?.boundingBox;
check("  ...standing 2 mm off the face where the plane touches it, one body, sound", !!bb && Math.abs(bb.bounds[1][0] - 22) < 1e-3 && isHealthy(healthOf(up.s)), JSON.stringify(bb?.bounds));
// 20 mm round the face is 20/20 rad: its ends at ±0.5 rad from the touching line.
const reach = up.s ? Math.max(...up.s.faces.flatMap((f: any) => f.edges.map((e: any) => Math.abs(Math.atan2(e.startPoint.y, e.startPoint.x))))) : 0;
check("  ...wrapped, not projected: it goes 20 mm round (0.5 rad each way)", Math.abs(reach - 0.5) < 1e-3, reach.toFixed(5));
const thin = await bodyAfter(wrapOf(lbl, 1), "C");
const added1 = thin.s ? measureVolume(thin.s) - vc : 0;
check("raised 1 mm (a slab bent round so far its centre of mass is inside the face): 205 mm³ more", !thin.err && Math.abs(added1 - 205) < 1, thin.err ?? added1.toFixed(3));
const down = await bodyAfter(wrapOf(lbl, -1), "C");
const taken = down.s ? vc - measureVolume(down.s) : 0;
check("sunk 1 mm: 20 x 10 x 1 at 19.5 mm on average: 195 mm³ less", !down.err && Math.abs(taken - 195) < 1, down.err ?? taken.toFixed(3));
const withHole = [rect("l", -10, 20, 10, 30), { id: "h", kind: "circle", center: [0, 25], radius: 3 }];
const holed = await bodyAfter([...cyl, sketch("ws", tangent, withHole), { id: "W", name: "W", type: "wrap", source: { kind: "profile", sketch: "ws", regions: [arrangement(withHole as any).regions.map(regionRef).find((_, i, all) => all.length === 2 && i === 0)!] }, face: round, height: 2 } as Feature], "C");
const hv = holed.s ? measureVolume(holed.s) - vc : 0;
check("a shape with a hole wraps with its hole (the ring, or the disc in it)", !holed.err && [(200 - 9 * Math.PI) * 2.1, 9 * Math.PI * 2.1].some((v) => Math.abs(hv - v) < 1), holed.err ?? hv.toFixed(3));
const far = await bodyAfter(wrapOf(lbl, 2, { origin: [50, 0, 0], xDir: [0, 1, 0], normal: [1, 0, 0] }), "C");
check("a sketch on a plane further off wraps the same (from where it is nearest)", !far.err && Math.abs(measureVolume(far.s) - vc - 420) < 1, far.err);
const long = await bodyAfter(wrapOf([rect("l", -70, 20, 70, 30)], 2), "C");
check("longer than the way round: said so", /longer than the way round/.test(long.err ?? ""), long.err);
// Exactly the way round long (to a millionth of a mm): a band all round, raised 2 or sunk 1, one sound body. It was
// refused as longer than the way round. A step saved before is refused as it was.
for (const [h, want] of [[2, Math.PI * (22 * 22 - 400) * 10], [-1, -Math.PI * (400 - 19 * 19) * 10]]) {
  const c = Math.PI * 20;
  // (A hair short too, its ends 0.00001 or 0.0003 apart: it made an unsound body, or nothing at all.)
  for (const d of [0, 4e-7, -1e-5, -3e-4]) {
    const band = await bodyAfter(wrapOf([rect("l", -c, 20, c + d, 30)], h), "C");
    const bv = band.s ? measureVolume(band.s) - vc : 0;
    check(`a sketch exactly the way round long${d > 0 ? " (and a hair more)" : d < 0 ? ` (and ${-d} less)` : ""}, height ${h}: a band all round, sound`, !band.err && Math.abs(bv - want) < 1e-3 && isHealthy(healthOf(band.s)), band.err ?? `${bv} want ${want}`);
  }
}
const old = await bodyAfter(wrapOf([rect("l", -Math.PI * 20, 20, Math.PI * 20, 30)], 2).map((f: any) => (f.type === "wrap" ? { ...f, gen: 2 } : f)), "C");
check("... the step saved before: refused as it was", /longer than the way round/.test(old.err ?? ""), old.err);
const tilted = await bodyAfter(wrapOf(lbl, 2, { origin: [20, 0, 0], xDir: [0, 1, 0], normal: [Math.SQRT1_2, 0, Math.SQRT1_2] }), "C");
check("a plane across the axis: asked for one along it", /along the round face's axis/.test(tilted.err ?? ""), tilted.err);
// A plane through the axis: wrapped from where its normal points out, every shape on it, not only one across the
// axis. (A shape to one side of the axis came to nothing: "This object has been deleted".)
for (const [what, es] of [["to one side of the axis", [rect("l", 10, 20, 30, 30)]], ["across it", [rect("l", -10, 20, 10, 30)]], ["two, one each side", [rect("l", -15, 20, -5, 30), rect("m", 5, 20, 15, 30)]]] as const) {
  const mid = await bodyAfter(wrapOf([...es], 2, { origin: [0, 0, 0], xDir: [0, 1, 0], normal: [1, 0, 0] }), "C");
  check(`a sketch on a plane through the axis, ${what}: raised 2, 420 mm³ more`, !mid.err && Math.abs(measureVolume(mid.s) - vc - 420) < 1 && isHealthy(healthOf(mid.s)), mid.err ?? (measureVolume(mid.s) - vc).toFixed(3));
}
// A shape wholly past an end of the round face: refused, saying so. (Raised, it stood in the air off the end as a
// second piece; sunk, nothing happened, with no word.) Half over the end: made as before.
for (const [what, y0] of [["above the top", 70], ["below the bottom", -20]] as const)
  for (const h of [2, -1]) {
    const offEnd = await bodyAfter(wrapOf([rect("l", -10, y0, 10, y0 + 10)], h), "C");
    check(`a shape ${what}, ${h > 0 ? "raised" : "sunk"}: refused, it is off the face`, /off the round face/.test(offEnd.err ?? ""), offEnd.err ?? (measureVolume(offEnd.s) - vc).toFixed(3));
  }
const overEnd = await bodyAfter(wrapOf([rect("l", -10, 55, 10, 65)], -1), "C");
check("a shape half over the top, sunk 1: half of it cut, 97.5 mm³ less", !overEnd.err && Math.abs(vc - measureVolume(overEnd.s) - 97.5) < 1, overEnd.err ?? (vc - measureVolume(overEnd.s)).toFixed(3));

// An ellipse 8 x 3 and a circle r 1.5, raised 1 and sunk 0.5, on the 20 mm cylinder and on a 100 mm one, across the
// face's seam (where its round starts and ends) and away from it: the area times the height, out at the mean radius.
// (The ellipse was a 32-sided shape, 0.6% small; the circle 0.2% big, and across the seam of the big cylinder 15% big
// raised and 29% small sunk.)
for (const R of [20, 100]) {
  const es0 = [{ id: "c", kind: "circle", center: [0, 0], radius: R }];
  const base: Feature[] = [sketch("cy", XY(0), es0), { id: "C", name: "Cylinder", type: "extrude", source: profile("cy", es0), distance: 40, mode: "new" } as Feature];
  await regenerate(base);
  const sideR = [...debugBodies()].find(([k]) => k === "C")![1].faces.find((f: any) => f.geomType === "CYLINDRE");
  const face = { body: "C", center: [0, 0, 20], normal: sideR.normalAt().toTuple(), area: 2 * Math.PI * R * 40 } as any;
  for (const deg of [0, 70]) {
    const a = (deg * Math.PI) / 180;
    const pl: PlaneDef = { origin: [R * Math.cos(a), R * Math.sin(a), 0], xDir: [-Math.sin(a), Math.cos(a), 0], normal: [Math.cos(a), Math.sin(a), 0] };
    for (const [what, es, area] of [["an ellipse 8 x 3", [{ id: "e", kind: "ellipse", center: [0, 20], rx: 4, ry: 1.5, rotation: 0 }], 6 * Math.PI], ["a circle r 1.5", [{ id: "k", kind: "circle", center: [0, 20], radius: 1.5 }], 2.25 * Math.PI]] as const)
      for (const h of [1, -0.5]) {
        const got = await bodyAfter([...base, sketch("ws", pl, [...es] as any), { id: "W", name: "W", type: "wrap", source: profile("ws", [...es] as any), face, height: h } as Feature], "C");
        const dv = got.s ? measureVolume(got.s) - Math.PI * R * R * 40 : NaN;
        const want = area * h * (1 + h / (2 * R));
        check(`${what} ${h > 0 ? "raised 1" : "sunk 0.5"} on a ${R} mm cylinder, ${deg ? "away from" : "across"} its seam: ${want.toFixed(3)} mm�`, !got.err && Math.abs(dv - want) < Math.abs(want) * 1e-3, got.err ?? dv.toFixed(4));
      }
  }
}

// ---- Project as Sketch (a sketch's shapes onto another plane, square to it).
{
  const es: any[] = [rect("r", 0, 0, 40, 20), { id: "h", kind: "circle", center: [20, 10], radius: 5 }];
  const arr = arrangement(es);
  const ring = arr.regions.find((r) => r.holes.length === 1)!;
  const flat = projectRegions(arr, [ring], XY(0), XY(10));
  const kinds = flat.map((e) => e.kind).sort().join(",");
  check("a plate with a hole onto a parallel plane: its four sides and its circle", kinds === "circle,line,line,line,line", kinds);
  const c = flat.find((e) => e.kind === "circle") as any;
  check("  ...the circle where it was, its size", !!c && Math.abs(c.center[0] - 20) < 1e-6 && Math.abs(c.center[1] - 10) < 1e-6 && Math.abs(c.radius - 5) < 1e-3, JSON.stringify(c));
  // Onto a plane tilted 60° about X: lengths across the tilt halve, the circle is squashed to an ellipse-like spline.
  const tilt = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, -Math.sin(Math.PI / 3), Math.cos(Math.PI / 3)] } as PlaneDef;
  const t = projectRegions(arr, [ring], XY(0), tilt);
  const ys = t.filter((e: any) => e.kind === "line").flatMap((e: any) => [e.a[1], e.b[1]]);
  check("onto a plane tilted 60°: the 20 mm sides come out 10 mm, the circle a spline", Math.abs(Math.max(...ys) - Math.min(...ys) - 10) < 1e-6 && t.some((e) => e.kind === "spline") && !t.some((e) => e.kind === "circle"), JSON.stringify(ys));
  const two = arrangement([rect("a", 0, 0, 10, 10), rect("b", 10, 0, 20, 10)] as any);
  const both = projectRegions(two, two.regions, XY(0), XY(5));
  check("two shapes side by side: the side they share drawn once (7 lines)", both.length === 7 && both.every((e) => e.kind === "line"), String(both.length));
}

// (Changed 24.12, on purpose: Wrap now goes on cones too - laid on as the cone unrolls, tests/wrapcone24.test.ts.
// Before, both of these were refused with a word that it is a cone.)
// The cylinder given a draft after the wrap was made: its side is a cone now, and the label goes onto it - the body
// grows by about the label raised (20 x 10 x 2 = 400 mm³, a little more further out) and stays sound.
{
  const plainDrafted = await after([{ ...cyl[0] }, { ...cyl[1], draft: 5 } as Feature], "C");
  const v1 = plainDrafted.body ? measureVolume(plainDrafted.body) : NaN;
  const drafted = await bodyAfter([{ ...cyl[0] }, { ...cyl[1], draft: 5 } as Feature, ...wrapOf(lbl, 2).slice(2)], "C");
  const grew = drafted.s ? measureVolume(drafted.s) - v1 : NaN;
  check("the cylinder drafted after the wrap: the label goes onto the cone it is now (about 420 mm³ more, sound)", !drafted.err && grew > 400 && grew < 440 && isHealthy(healthOf(drafted.s)), drafted.err ?? grew.toFixed(3));
}

// A face that was a cone from the start, picked for Wrap: the label goes on it.
{
  const cone: Feature[] = [{ ...cyl[0] }, { ...cyl[1], draft: 5 } as Feature];
  const made = await after(cone, "C");
  const v1 = made.body ? measureVolume(made.body) : NaN;
  const side = made.r.bodies.find((b) => b.id === "C")?.faces.find((g) => Math.abs(g.normal[2]) > 0.01 && Math.abs(g.normal[2]) < 0.99);
  const ref = side && ({ body: "C", center: side.center, normal: side.normal, area: side.area } as any);
  const got = ref ? await bodyAfter([...cone, sketch("ws", tangent, lbl), { id: "W", name: "W", type: "wrap", source: profile("ws", lbl), face: ref, height: 2 } as Feature], "C") : { err: "no cone face", s: null };
  const grew = got.s ? measureVolume(got.s) - v1 : NaN;
  check("Wrap on a face that was always a cone: the label raised on it (about 420 mm³ more, sound)", !got.err && grew > 400 && grew < 440 && isHealthy(healthOf(got.s)), got.err ?? grew.toFixed(3));
}

// A big drum, 2 m across: a sketch the way round long but for a hundredth of a mm (as near as a thousandth of a mm is
// round a face 20 mm across) closes into a band all round, as it does on the small one. It left a slit down the band.
// A step saved before keeps the way it had.
{
  const R = 1000;
  const es = [{ id: "d", kind: "circle", center: [0, 0], radius: R }];
  const drum: Feature[] = [sketch("dy", XY(0), es), { id: "D", name: "Drum", type: "extrude", source: profile("dy", es), distance: 60, mode: "new" } as Feature];
  await regenerate(drum);
  const side = debugBodies().get("D")!.faces.find((f: any) => f.geomType === "CYLINDRE")!;
  const face = { body: "D", center: [0, 0, 30], normal: side.normalAt().toTuple(), area: 2 * Math.PI * R * 60 } as any;
  const c = Math.PI * R;
  const strip = [rect("l", -c * (1 - 1e-5), 20, c, 30)];
  const step = (gen?: number) => [...drum, sketch("ws", { origin: [R, 0, 0], xDir: [0, 1, 0], normal: [1, 0, 0] }, strip), { id: "W", name: "W", type: "wrap", source: profile("ws", strip), face, height: 2, ...(gen === undefined ? {} : { gen }) } as Feature];
  const band = await bodyAfter(step(), "D");
  const faces = band.s?.faces.length;
  check("a big drum, a sketch the way round but for a hundredth of a mm: a band all round, sound", !band.err && faces === 7 && isHealthy(healthOf(band.s)), band.err ?? `${faces} faces`);
  const old = await bodyAfter(step(3), "D");
  check("... the step saved before: a slit left, as it was", !old.err && (old.s?.faces.length ?? 0) > 7, old.err ?? `${old.s?.faces.length} faces`);
}

// A vase lofted round, wavy, round, hollowed with its top open, a band round its foot joined on, and a diamond wrapped
// onto the band, raised and sunk. The joined body came out unsound (two edges of the band's inner wall made one
// across its seam) and drawing it never finished.
{
  const foot = [{ id: "c", kind: "circle", center: [0, 0], radius: 30 }] as any[];
  const wavy = [{ id: "w", kind: "spline", closed: true, mode: "fit", points: Array.from({ length: 24 }, (_, i) => { const t = (i * Math.PI) / 12; const r = 34 + 4 * Math.cos(6 * t); return [r * Math.cos(t), r * Math.sin(t)]; }) }] as any[];
  const lip = [{ id: "c", kind: "circle", center: [0, 0], radius: 24 }] as any[];
  const ring = [{ id: "o", kind: "circle", center: [0, 0], radius: 31.5 }, { id: "i", kind: "circle", center: [0, 0], radius: 29.5 }] as any[];
  const vase: Feature[] = [
    sketch("v1", XY(0), foot), sketch("v2", XY(60), wavy), sketch("v3", XY(120), lip),
    { id: "V", name: "Vase", type: "loft", sections: [profile("v1", foot), profile("v2", wavy), profile("v3", lip)], ruled: false, mode: "new" } as Feature,
    { id: "S", name: "S", type: "shell", body: "V", faces: [{ body: "V", center: [0, 0, 120], normal: [0, 0, 1], area: Math.PI * 576 }], thickness: 1.6 } as Feature,
    sketch("b", XY(0), ring),
    { id: "E", name: "E", type: "extrude", source: profile("b", ring, (rs) => rs.filter((r) => r.a > 300 && r.a < 400)), distance: 10, mode: "join" } as Feature,
  ];
  const r0 = await regenerate(vase);
  const body = debugBodies().get("V");
  const band = body?.faces.find((f: any) => f.geomType === "CYLINDRE" && Math.abs(f.center.z - 5) < 1 && f.boundingBox.bounds[1][0] > 31.4);
  const diamond = makePolygon([[-45.5, 0, 5], [-42, 0, 8.5], [-38.5, 0, 5], [-42, 0, 1.5]]);
  check("the vase with its band builds", !r0.errors.length && !!body && !!band, JSON.stringify(r0.errors));
  if (body && band) {
    for (const h of [0.6, -0.6]) {
      const t0 = performance.now();
      const out = wrapOnto(body, band as any, [{ face: diamond, normal: [0, -1, 0] }], h);
      const dv = exactVolume(out) - exactVolume(body);
      const want = 24.5 * Math.abs(h) * (1 + h / 2 / 31.5);
      check(`a diamond wrapped onto the band ${h > 0 ? "raised" : "sunk"}: a sound body, its volume ${h > 0 ? "up" : "down"} by the diamond's`, validNow(out.wrapped) && Math.abs(Math.abs(dv) - want) < 0.02 * want && Math.sign(dv) === Math.sign(h) && performance.now() - t0 < 20000, { dv, want });
    }
  }
}

// The post's circle drawn again as a hexagon: Wrap says its face is flat now (it said "tapered or curved").
{
  const hex = [{ id: "h6", kind: "polygon", center: [0, 0], radius: 20, sides: 6, angle: 0 }];
  const steps = wrapOf(lbl, 2).map((f) => (f.id === "cy" ? sketch("cy", XY(0), hex as any) : f));
  const r: any = await regenerate(steps);
  const said = r.errors.find((e: any) => e.featureId === "W")?.message ?? "";
  check("the round post drawn again as a hexagon: Wrap says the face is flat now", /is not one any more - it is flat now/.test(said), said);
}
// Big letters wrapped round a small post, longer together than the way round, so they run round onto each other: the
// post and the letters as one body. (Joined one by one, the body came out as the last letter alone, with no word.)
{
  const { readFileSync } = await import("node:fs");
  const opentype = (await import("opentype.js")).default as unknown as { parse(b: ArrayBuffer): unknown };
  const { textOutlines } = await import("../src/sketch/textLayout");
  const file = readFileSync("node_modules/@fontsource/roboto/files/roboto-latin-400-normal.woff");
  const font = opentype.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
  const plate = [rect("p", -30, -20, 38, 20)];
  const postEs = [{ id: "pc", kind: "circle", center: [-15.85, 0], radius: 8 }];
  const steps: Feature[] = [
    sketch("ps", XY(0), plate), { id: "P", name: "Plate", type: "extrude", source: profile("ps", plate), distance: 12, mode: "new" } as Feature,
    sketch("cs", XY(12), postEs as any), { id: "Q", name: "Post", type: "extrude", source: profile("cs", postEs as any), distance: 10, mode: "join", target: "P" } as Feature,
  ];
  await regenerate(steps);
  const v0 = measureVolume([...debugBodies()].find(([k]) => k === "P")![1]);
  const side = [...debugBodies()].find(([k]) => k === "P")![1].faces.find((f: any) => f.geomType === "CYLINDRE");
  const face = { body: "P", center: [-15.85, 0, 17], normal: side.normalAt().toTuple(), area: 2 * Math.PI * 8 * 10 } as any;
  const words = (size: number, text = "GO") => textOutlines(font as never, text, [-21, 15], size, 0, "left").map((e, i) => ({ ...e, id: `g${i}` }));
  const at = (size: number, text = "GO") => after([...steps, sketch("ts", { origin: [0, -30, 0], xDir: [1, 0, 0], normal: [0, -1, 0] }, words(size, text) as any), { id: "W", name: "W", type: "wrap", source: profile("ts", words(size, text) as any), face, height: 0.6 } as Feature], "P");
  const grew = (a: Awaited<ReturnType<typeof at>>) => (a.body ? measureVolume(a.body) - v0 : NaN);
  const small = await at(5);
  check("letters 5 tall raised round the post: the body grows a little", !small.err && grew(small) > 0 && grew(small) < 50, `${small.err} ${grew(small)}`);
  const big = await at(50);
  check("letters 50 tall, running round onto each other: the post and plate stay, the letters on them", !big.err && grew(big) > 300 && grew(big) < 2000 && isHealthy(healthOf(big.body!)), `${big.err} ${grew(big)}`);
  // Sizes where the letters run a little past the top of the post: a sound body, or a word saying why not (some
  // made a body of two shells pinched together, with no word).
  for (const [text, size] of [["STOP", 8], ["STOP", 9], ["GO GO GO", 12]] as [string, number][]) {
    const w = await at(size, text);
    check(`"${text}" ${size} tall round the post: sound, or refused in words`, (!w.err && isHealthy(healthOf(w.body!))) || /could not be raised from the round face cleanly/.test(w.err ?? ""), `${w.err} ${w.body ? JSON.stringify(healthOf(w.body)) : ""}`);
  }
}

done();
