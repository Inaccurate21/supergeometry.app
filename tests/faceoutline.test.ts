// Run: npx tsx tests/faceoutline.test.ts
// The outline of the face a sketch sits on, where the face has curved edges: the sketch shows each curved edge as a
// spline through 25 of its points, and shapes made of it are made from the edge itself (from version 5 on). Made from
// the copy, a band along the rim was up to 0.7 mm off the wall it stood on between the points, and pulled up as Join
// it only just overlapped the body: the join was refused.
import { arrangement, regionRef } from "../src/sketch/regions";
import { entityPolylines } from "../src/sketch/curves";
import { after, bodies, check, done, health, sketch, XY } from "./kit";
import { measureArea, measureVolume } from "../src/kernel/ocFree";
import type { Shape3D } from "replicad";
import type { Feature, SketchEntity } from "../src/doc/types";

const B = (id: string) => bodies().get(id) as Shape3D;
const vol = (id: string) => (B(id) ? measureVolume(B(id)) : NaN);
const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

// A blob with tight and wide bends, 60 or so across, 6 thick.
const blob = { id: "sp", kind: "spline", closed: true, mode: "fit", points: [[0, 0], [22, -9], [40, 4], [31, 20], [42, 38], [18, 30], [4, 41], [-8, 18]] } as SketchEntity;
const s0 = sketch("s0", XY(0), [blob]);
const body = { id: "B", name: "B", type: "extrude", source: { kind: "profile", sketch: "s0", regions: arrangement([blob]).regions.map(regionRef) }, distance: 6, mode: "new" } as Feature;
const r0 = await after([s0, body]);
const v0 = vol("B");
const topFace = B("B").faces.find((f) => f.geomType === "PLANE" && f.center.z > 5)!;
const area = measureArea(topFace);
const top = r0.r.bodies.find((b) => b.id === "B")!.faces.find((f) => f.type === "PLANE" && f.normal[2] > 0.9)!;
const on = (id: string, entities: SketchEntity[], gen: number) => ({ ...sketch(id, XY(6), entities), attachedTo: { body: "B", center: top.center, normal: top.normal, area: top.area }, gen }) as Feature;
const hole = { id: "c", kind: "circle", center: [16, 14], radius: 6 } as SketchEntity;

const outlines: string[] = [];
const newVol: number[] = [];
for (const gen of [5, 4]) {
  // A sketch on the top face with a circle in it: the face's outline less the circle is a shape to pull up.
  const s1 = on("s1", [hole], gen);
  const r1 = await after([s0, body, s1]);
  const outline = r1.r.sketchBoundaries["s1"] ?? [];
  outlines.push(JSON.stringify(outline));
  const ring = arrangement([...outline, hole]).regions.map(regionRef).filter((x) => x.a > 200);
  const up = { id: "U", name: "U", type: "extrude", source: { kind: "profile", sketch: "s1", regions: ring }, distance: 3, mode: "join", target: "B", gen } as Feature;
  const r2 = await after([s0, body, s1, up]);
  const want = v0 + (area - Math.PI * 36) * 3;
  const h = health(B("B"));
  const joined = vol("B");
  const faces = B("B").faces;
  await after([s0, body, s1, { ...up, id: "N", mode: "new", target: undefined } as Feature]);
  newVol.push(vol("N"));
  if (gen >= 5) {
    check("the rim pulled up joins the body as one sound solid", !r2.errors.length && h.healthy && h.solids === 1, `${r2.errors.map((e) => e.message).join("; ")}`);
    check("and adds the face's own size (less the circle) times 3", rel(joined, want) < 1e-6, `${joined.toFixed(6)} want ${want.toFixed(6)}`);
    // The wall goes straight on up: no ledge where the new part starts (the only flat face at 6 is the circle's floor).
    const at6 = faces.filter((f) => f.geomType === "PLANE" && Math.abs(f.center.z - 6) < 1e-6);
    check("no ledge on the wall: 6 faces, the one at the old top the circle's floor", faces.length === 6 && at6.length === 1 && rel(measureArea(at6[0]), Math.PI * 36) < 1e-6, `${faces.length} faces, ${at6.map((f) => measureArea(f).toFixed(4))}`);
    check("as a new body: the face's own size less the circle, times 3", rel(vol("N"), (area - Math.PI * 36) * 3) < 1e-6, `${vol("N")}`);
  } else {
    // A sketch saved before builds from the copy as it did: the same as the copy's curves drawn in a sketch of their own.
    const drawn = outline.map((e) => ({ ...e, id: "d" + e.id }));
    const s9 = sketch("s9", XY(6), [...drawn, hole]);
    const ring9 = arrangement([...drawn, hole]).regions.map(regionRef).filter((x) => x.a > 200);
    await after([s0, body, s9, { id: "N", name: "N", type: "extrude", source: { kind: "profile", sketch: "s9", regions: ring9 }, distance: 3, mode: "new" } as Feature]);
    check("a version 4 sketch builds from the copy, as before", rel(newVol[1], vol("N")) < 1e-9 && rel(newVol[1], newVol[0]) > 1e-5, `${newVol[1]} copy ${vol("N")} edge ${newVol[0]}`);
  }
}
check("the outline the sketch shows is the same either way (ids and points)", outlines[0] === outlines[1]);

// A line drawn across the face, from outside it to outside it: two shapes, each made from its part of the edge.
{
  const cut = { id: "l", kind: "line", a: [-20, 10], b: [60, 25] } as SketchEntity;
  const s2 = on("s2", [cut], 5);
  const r = await after([s0, body, s2]);
  const outline = r.r.sketchBoundaries["s2"] ?? [];
  const parts = arrangement([...outline, cut]).regions.map(regionRef);
  const vs: number[] = [];
  for (const p of parts) {
    const rr = await after([s0, body, s2, { id: "N", name: "N", type: "extrude", source: { kind: "profile", sketch: "s2", regions: [p] }, distance: 3, mode: "new", gen: 5 } as Feature]);
    vs.push(rr.errors.length ? NaN : vol("N"));
  }
  check("a line across the face: two pieces that add up to the whole face", parts.length === 2 && rel(vs[0] + vs[1], area * 3) < 1e-9, `${parts.length} ${vs.map((v) => v.toFixed(6))} want ${(area * 3).toFixed(6)}`);
  // Each pulled up as Join: one sound solid, its wall straight on.
  const up = await after([s0, body, s2, { id: "U", name: "U", type: "extrude", source: { kind: "profile", sketch: "s2", regions: [parts[0]] }, distance: 3, mode: "join", target: "B", gen: 5 } as Feature]);
  const h = health(B("B"));
  check("one piece pulled up joins, sound, its size added", !up.errors.length && h.healthy && h.solids === 1 && rel(vol("B"), v0 + vs[0]) < 1e-6, `${up.errors.map((e) => e.message)} ${vol("B")} want ${v0 + vs[0]}`);
}

// A band along the rim between the outline and its offset 0.3 mm in: the blob's edge itself is up to 0.7 mm from the
// copy, so it crosses the offset. Cut down from that, nothing was taken away and nothing said: now made from the copy,
// as before (and refused as before). Offset 1 mm in, the band is made from the edge and cut to its size.
for (const d of [0.3, 1]) {
  const s3 = { ...on("s3", [], 5), outlineOffsets: [{ id: "o", distance: -d, at: [0, 0] }] } as Feature;
  const r = await after([s0, body, s3]);
  const band = arrangement(r.r.sketchBoundaries["s3"] ?? []).regions.filter((x) => x.holes.length).map(regionRef);
  const rc = await after([s0, body, s3, { id: "C", name: "C", type: "extrude", source: { kind: "profile", sketch: "s3", regions: band }, distance: -1, mode: "cut", target: "B", gen: 5 } as Feature]);
  const taken = v0 - vol("B");
  const h = health(B("B"));
  if (d < 0.5) check("a band 0.3 wide cut down: refused, not a cut that takes nothing", rc.errors.length > 0 || taken > 1, `${rc.errors.map((e) => e.message)} ${taken}`);
  else check("a band 1 wide cut down 1: sound, its area taken away", !rc.errors.length && h.healthy && h.solids === 1 && taken > 100 && taken < band[0].a * 1.01, `${rc.errors.map((e) => e.message)} ${taken} band ${band[0]?.a}`);
  // The band as a body of its own, 2 high: it was refused as inside out (the quick measure of so thin a band is far out).
  for (const gen of [5, 4]) {
    const rn = await after([s0, body, s3, { id: "N", name: "N", type: "extrude", source: { kind: "profile", sketch: "s3", regions: band }, distance: 2, mode: "new", gen } as Feature]);
    const hn = B("N") && health(B("N"));
    if (gen >= 5) check(`a band ${d} wide as a new body: built, sound, twice its area`, !rn.errors.length && !!hn?.healthy && rel(vol("N"), 2 * (d < 0.5 ? band[0].a : taken)) < 2e-3, `${rn.errors.map((e) => e.message)} ${vol("N")} ${band[0].a}`);
    else check(`a version 4 band ${d} wide as a new body: refused as before`, rn.errors.length > 0, `${vol("N")}`);
  }
}

// A face with only straight and round edges builds as it did.
{
  const slot = [{ id: "r", kind: "rect", center: [0, 0], w: 40, h: 16, rotation: 0 }, { id: "a", kind: "circle", center: [20, 0], radius: 8 }, { id: "b", kind: "circle", center: [-20, 0], radius: 8 }] as SketchEntity[];
  const t0 = sketch("t0", XY(0), slot);
  const tb = { id: "T", name: "T", type: "extrude", source: { kind: "profile", sketch: "t0", regions: arrangement(slot).regions.map(regionRef) }, distance: 4, mode: "new" } as Feature;
  const rt = await after([t0, tb]);
  const tt = rt.r.bodies.find((b) => b.id === "T")!.faces.find((f) => f.type === "PLANE" && f.normal[2] > 0.9)!;
  const vs: number[] = [];
  for (const gen of [5, 4]) {
    const c = { id: "c", kind: "circle", center: [3, 1], radius: 4 } as SketchEntity;
    const t1 = { ...sketch("t1", XY(4), [c]), attachedTo: { body: "T", center: tt.center, normal: tt.normal, area: tt.area }, gen } as Feature;
    const r1 = await after([t0, tb, t1]);
    const ring = arrangement([...(r1.r.sketchBoundaries["t1"] ?? []), c]).regions.map(regionRef).filter((x) => x.a > 100);
    const r2 = await after([t0, tb, t1, { id: "U", name: "U", type: "extrude", source: { kind: "profile", sketch: "t1", regions: ring }, distance: 2, mode: "join", target: "T", gen } as Feature]);
    vs.push(r2.errors.length ? NaN : vol("T"));
  }
  check("a face of lines and arcs: the same body at version 5 as at 4", Math.abs(vs[0] - vs[1]) < 1e-9 * vs[1], `${vs}`);
}

// A line across the face, and one piece turned about that line: the piece's side along the line stays on it (where
// the line crosses the edge is found on the edge itself). Its ends were moved to the edge's nearest points, off the
// line, and the turn was refused as crossing its axis.
{
  const cut = { id: "l", kind: "line", a: [-20, 10], b: [60, 25] } as SketchEntity;
  const s2 = on("s2", [cut], 5);
  const r = await after([s0, body, s2]);
  const parts = arrangement([...(r.r.sketchBoundaries["s2"] ?? []), cut]).regions;
  for (const p of parts) {
    const rv = await after([s0, body, s2, { id: "V", name: "V", type: "revolve", source: { kind: "profile", sketch: "s2", regions: [regionRef(p)] }, axis: { origin: [-20, 10, 6], dir: [80, 15, 0] }, angle: 120, mode: "new", gen: 5 } as Feature]);
    // Pappus: the piece's area times the way its middle goes round.
    const [dx, dy] = [80 / Math.hypot(80, 15), 15 / Math.hypot(80, 15)];
    const d = Math.abs(dx * (p.centroid[1] - 10) - dy * (p.centroid[0] + 20));
    const want = p.area * d * ((2 * Math.PI) / 3);
    const h = B("V") && health(B("V"));
    check(`a piece of ${p.area.toFixed(0)} mm2 cut off by a line, turned 120 degrees about it: built, sound, its size`, !rv.errors.length && !!h?.healthy && rel(vol("V"), want) < 2e-3, `${rv.errors.map((e) => e.message)} ${vol("V")} want ${want}`);
  }
}

// The whole face swept round a bend tighter than it reaches from its middle: said, as for a shape drawn whole. (Made
// from the face's one curved edge, nine points along it missed its far end, and nothing was said.)
{
  const s4 = on("s4", [], 5);
  const r = await after([s0, body, s4]);
  const whole = arrangement(r.r.sketchBoundaries["s4"] ?? []).regions.map(regionRef);
  const [cx, cy] = [top.center[0], top.center[1]];
  const path = sketch("pp", { origin: [0, cy, 0], xDir: [1, 0, 0], normal: [0, -1, 0] }, [{ id: "pl", kind: "arc", a: [cx, 6], m: [cx + 30 - 30 * Math.SQRT1_2, 6 + 30 * Math.SQRT1_2], b: [cx + 30, 36] } as SketchEntity]);
  const said: boolean[] = [];
  for (const gen of [5, 4]) {
    const rw = await after([s0, body, s4, path, { id: "W", name: "W", type: "sweep", source: { kind: "profile", sketch: "s4", regions: whole }, path: { kind: "sketch", sketch: "pp", entities: ["pl"] }, mode: "new", gen } as Feature]);
    said.push((rw.r.notes ?? []).some((n) => /folds over itself inside that bend/.test(n.message)));
  }
  // (How far the face reaches from its middle, from the sketch's copy of its outline: past the bend's 30.)
  const pts = (r.r.sketchBoundaries["s4"] ?? []).flatMap((e) => entityPolylines(e).flat());
  const reach = Math.max(...pts.map((q) => Math.hypot(q[0] - cx, q[1] - cy)));
  check("the face swept round a bend tighter than it reaches: the fold is said", reach > 30.6 && said[0], `reach ${reach}, said at 5 and 4: ${said}`);
}

done();
