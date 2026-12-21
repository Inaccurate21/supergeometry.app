// Run: npx tsx tests/cookiecutter.test.ts [out.json] - a cookie cutter: a
// hexagon 60 across its corners, offset out 1.2 (the wall) and out 5 (the
// flange), all in one sketch; the wall and the flange extruded 2 (a new body),
// the wall on up to 15 (Add); the wall's top edges rounded 0.5 inside and out.
// Each step held to its size (hexagons by their areas, the rounds by the
// length of each loop at the spandrel's middle) and soundness.
import { readFileSync, writeFileSync } from "node:fs";
import type { Shape3D } from "replicad";
import { after, bodies, check, done, health, near, sketch, XY } from "./kit";
import { measureVolume } from "../src/kernel/ocFree";
import { arrangement, regionRef } from "../src/sketch/regions";
import { outlineOffsetCurves } from "../src/sketch/edit";
import { parseSVG } from "../src/io/svg";
import type { EdgeRef, Feature, SketchEntity, Vec3 } from "../src/doc/types";

const vol = (s: Shape3D) => Math.abs(measureVolume(s));
const body = (id: string) => bodies().get(id) as Shape3D;
const edgesOf = (id: string, test: (m: number[], d: number[]) => boolean): EdgeRef[] =>
  body(id).edges.filter((e) => test(e.pointAt(0.5).toTuple(), e.tangentAt(0.5).toTuple())).map((e) => ({ body: id, mid: e.pointAt(0.5).toTuple() as Vec3, dir: e.tangentAt(0.5).toTuple() as Vec3, length: e.length }));
const PI = Math.PI;
const SQ3 = Math.sqrt(3);

const R = 30; // the hexagon: 30 to its corners (a corner on +X)
const W = 1.2; // the wall: offset out 1.2
const FL = 5; // the flange: offset out 5
const FH = 2, H = 15; // the flange 2 high, the wall 15
const F = 0.5; // the wall's top edges rounded 0.5

// A hexagon's apothem a: area 2·√3·a², perimeter 4·√3·a.
const a0 = (R * SQ3) / 2;
const hexArea = (a: number) => 2 * SQ3 * a * a;
const hexLoop = (a: number) => 4 * SQ3 * a;
const hex = (id: string, a: number): SketchEntity => ({ id, kind: "polygon", center: [0, 0], radius: (2 * a) / SQ3, sides: 6, angle: 0 }) as SketchEntity;

// ---------------------------------------------------------------- the rings
const es = [hex("in", a0), hex("wall", a0 + W), hex("flange", a0 + FL)];
const regions = arrangement(es).regions.map(regionRef);
// Which ring a region is: by the two hexagons round it.
const ringOf = (inner: string, outer: string) => ({ kind: "profile" as const, sketch: "Outline", regions: regions.filter((r) => JSON.stringify([...r.k].sort()) === JSON.stringify([inner, outer].sort())) });
const steps: Feature[] = [sketch("Outline", XY(), es)];
const wallSrc = ringOf("in", "wall");
const flangeSrc = ringOf("wall", "flange");
check("the sketch: three hexagons, a ring for the wall and one for the flange", wallSrc.regions.length === 1 && flangeSrc.regions.length === 1, [regions.length, wallSrc.regions.length, flangeSrc.regions.length]);

steps.push({ id: "Base", name: "Extrude", type: "extrude", source: { ...wallSrc, regions: [...wallSrc.regions, ...flangeSrc.regions] }, distance: FH, mode: "new" } as Feature);
let { errors } = await after(steps);
const vBase = vol(body("Base"));
const baseArea = hexArea(a0 + FL) - hexArea(a0);
check("the wall and the flange: 2 high", !errors.length && near(vBase, baseArea * FH, 1e-6 * vBase), [errors, vBase, baseArea * FH]);

steps.push({ id: "Wall", name: "Extrude", type: "extrude", source: wallSrc, distance: H, mode: "join", target: "Base" } as Feature);
({ errors } = await after(steps));
const vWall = vol(body("Base"));
const wallArea = hexArea(a0 + W) - hexArea(a0);
check("the wall on up to 15", !errors.length && bodies().size === 1 && near(vWall - vBase, wallArea * (H - FH), 1e-6 * vWall), [errors, vWall - vBase, wallArea * (H - FH)]);

// ---------------------------------------------------------------- the rounds
// The wall's top: two loops of six. Each round's spandrel ((1 - π/4)·r²) has its
// middle d = r·(10 - 3π)/(3·(4 - π)) in from its edge, into the wall.
const top = edgesOf("Base", (m) => near(m[2], H, 1e-6));
steps.push({ id: "Round", name: "Fillet", type: "fillet", edges: top, radius: F } as Feature);
({ errors } = await after(steps));
const vRound = vol(body("Base"));
const d = (F * (10 - 3 * PI)) / (3 * (4 - PI));
const lost = (1 - PI / 4) * F * F * (hexLoop(a0 + W - d) + hexLoop(a0 + d));
check("the wall's top edges: rounded 0.5 inside and out", !errors.length && top.length === 12 && near(vWall - vRound, lost, 1e-4 * lost), [errors, top.length, vWall - vRound, lost]);
const [[x0, y0, z0], [x1, y1, z1]] = body("Base").boundingBox.bounds;
const rF = (2 * (a0 + FL)) / SQ3;
check("the cutter: the flange's corners across X, its flats across Y, 15 high", near(x0, -rF, 1e-3) && near(x1, rF, 1e-3) && near(y0, -(a0 + FL), 1e-3) && near(y1, a0 + FL, 1e-3) && near(z0, 0, 1e-4) && near(z1, H, 1e-4), body("Base").boundingBox.bounds);

// Rounds more than half the wall run into each other: the wall's top is rounded right over, half the wall, and a note
// says so.
{
  const big = steps.map((f) => (f.id === "Round" ? { ...f, radius: 1 } : f)) as Feature[];
  const { errors, r } = await after(big);
  const note = (r.notes ?? []).filter((n) => n.featureId === "Round").map((n) => n.message).join(" ");
  check("rounds 1 on a 1.2 wall: too big for it - made as large as the wall allows (0.6), and said so", errors.length === 0 && /as large as the wall allows \(0\.6\)/.test(note) && health(body("Base"), "Base").healthy, `${errors} ${note}`);
  await after(steps);
}

const h = health(body("Base"), "Base");
check("the cutter: sound, one body", h.healthy && bodies().size === 1, h.healthy ? `${Math.round(h.volume)} mm³` : h);
const codeVol = vol(body("Base"));
const codeFaces = body("Base").faces.length;
const codeBox = body("Base").boundingBox.bounds;
console.log("base", vBase.toFixed(1), "wall", vWall.toFixed(1), "final", codeVol.toFixed(1), "faces", codeFaces);

// ---------------------------------------------- the cutter built by hand
// On a phone-sized screen (tests/fixtures/cookiecutter-hand.json): from the
// top, a Sketch and a polygon typed (6 sides, 30 to its corners), Offset Edge
// out 1.2 and out 5; both rings tapped, Extrude 2; from below the sketch shown
// again (Items), the inner ring tapped, Extrude 15 on Auto - which cut the ring
// out of the flange and added nothing past it, without a word (the sketch
// isn't on a face, so Auto saw a body in the way); Auto now adds to the body
// made from that same ring. From the top, Fillet, the wall's top face tapped
// (all twelve edges), Radius 0.5: on the way the rounds stood at 1, more than
// half the 1.2 wall, and came out "Repaired automatically" with a flat patch
// over where they met - now it says the size is too big. It comes out the same.
{
  const hand = JSON.parse(readFileSync(new URL("./fixtures/cookiecutter-hand.json", import.meta.url), "utf8")).features as Feature[];
  const { errors } = await after(hand);
  check("by hand: no errors", errors.length === 0, errors);
  const Bs = [...bodies().values()].map((s) => s as Shape3D);
  check("by hand: one body, sound", Bs.length === 1 && health(Bs[0], "hand").healthy, Bs.length);
  check("by hand: the same cutter (to 0.1 %)", Bs.length === 1 && Math.abs(vol(Bs[0]) - codeVol) < codeVol * 1e-3, `${Bs[0] ? vol(Bs[0]).toFixed(1) : "-"} / ${codeVol.toFixed(1)}`);
  check("by hand: as many faces, the same box", Bs[0]?.faces.length === codeFaces && Bs[0].boundingBox.bounds.flat().every((x, i) => near(x, codeBox.flat()[i], 1e-3)), [Bs[0]?.faces.length, codeFaces, Bs[0]?.boundingBox.bounds]);
}

// A heart drawn as curves, its outline offset in by a 0.8 wall: where two curves' offsets cross they are cut there
// by their own points. (Made again through samples of each part, four to a span, they were curves of hundreds of
// points, and the shape made from them could not be rounded at any size.) The inside's bottom edges round by 0.3.
{
  const heart = parseSVG('<svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="54mm" viewBox="0 0 60 54"><path d="M30 52 C 12 38 2 28 2 16 C 2 7 9 2 16 2 C 22 2 27 5 30 10 C 33 5 38 2 44 2 C 51 2 58 7 58 16 C 58 28 48 38 30 52 Z"/></svg>').entities;
  const wall = outlineOffsetCurves(heart, [{ id: "w", distance: -0.8, at: [26.5, 13.5] }]).map((e, i) => ({ ...e, id: `w${i}` }));
  const most = Math.max(...wall.map((e) => (e.kind === "spline" ? e.points.length : 0)));
  check("a heart's wall offset in: one curve to each of the heart's, none of hundreds of points", wall.length === heart.length && most < 60, `${wall.length} curves, up to ${most} points`);
  const inside: Feature[] = [sketch("Hw", XY(), wall), { id: "P", name: "P", type: "extrude", source: { kind: "profile", sketch: "Hw", regions: arrangement(wall).regions.map(regionRef) }, distance: 15, mode: "new" } as Feature];
  const plain = await after(inside, "P");
  const v0 = plain.body ? vol(plain.body) : NaN;
  const bottom = edgesOf("P", (m) => Math.abs(m[2]) < 1e-6);
  const loop = bottom.reduce((s, e) => s + e.length, 0);
  const rounded = await after([...inside, { id: "F", name: "F", type: "fillet", edges: bottom, radius: 0.3 } as Feature], "P");
  const taken = v0 - (rounded.body ? vol(rounded.body) : NaN);
  check("... the inside's bottom edges rounded 0.3: built, taking what a 0.3 round along them takes", !plain.err && !rounded.err && near(taken, (1 - PI / 4) * 0.09 * loop, 0.05 * (1 - PI / 4) * 0.09 * loop), rounded.err ?? `${taken.toFixed(3)} for ${loop.toFixed(1)} mm of edge`);
}

// The same heart as a cutter's wall 0.8 thick: both rims of its top (or of its bottom) rounded 0.5 in one step. The
// two rims are cut in pieces at different places, so no piece of one runs beside one piece of the other all along:
// each alone was rounded, both at once refused. Now made as large as the wall allows, with a note: each rim's round
// takes (1 - pi/4) r^2 along its length.
{
  const heart = parseSVG('<svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="54mm" viewBox="0 0 60 54"><path d="M30 52 C 12 38 2 28 2 16 C 2 7 9 2 16 2 C 22 2 27 5 30 10 C 33 5 38 2 44 2 C 51 2 58 7 58 16 C 58 28 48 38 30 52 Z"/></svg>').entities;
  const wall = outlineOffsetCurves(heart, [{ id: "w", distance: -0.8, at: [26.5, 13.5] }]).map((e, i) => ({ ...e, id: `w${i}` }));
  const es = [...heart, ...wall];
  const arr = arrangement(es);
  // (The wall: the region whose outline is the heart's and that has the offset as its hole.)
  const ring = arr.regions.filter((r) => r.holes.length > 0).map(regionRef);
  const cutter: Feature[] = [sketch("Hc", XY(), es), { id: "C", name: "C", type: "extrude", source: { kind: "profile", sketch: "Hc", regions: ring }, distance: 15, mode: "new" } as Feature];
  const plain = await after(cutter, "C");
  const v0 = plain.body ? vol(plain.body) : NaN;
  const all = plain.r.bodies[0]?.edges ?? [];
  const at = (z: number, inner: boolean) => all.filter((e) => Math.abs(e.mid[2] - z) < 1e-6 && e.curves!.some((c) => /\|w\d/.test(c)) === inner);
  const refOf = (e: (typeof all)[number]): EdgeRef => ({ body: "C", mid: e.mid, dir: e.dir, length: e.length, curves: e.curves, steps: e.steps });
  const len = (list: typeof all) => list.reduce((s, e) => s + e.length, 0);
  check("a heart cutter's wall: rims top and bottom, outside and in", ring.length === 1 && [15, 0].every((z) => at(z, true).length > 0 && at(z, false).length > 0), [ring.length, at(15, true).length, at(15, false).length]);
  for (const z of [15, 0]) {
    const rims = [...at(z, false), ...at(z, true)];
    const F = (gen: number) => ({ id: "F", name: "F", type: "fillet", edges: rims.map(refOf), radius: 0.5, gen }) as Feature;
    const got = await after([...cutter, F(5)], "C");
    const said = (got.r.notes ?? []).map((n) => n.message).join(" ");
    const size = Number(/as large as the wall allows \(([\d.]+)\)/.exec(said)?.[1]);
    const want = (1 - PI / 4) * size * size * len(rims);
    const taken = v0 - (got.body ? vol(got.body) : NaN);
    check(`both rims of the wall's ${z ? "top" : "bottom"} rounded 0.5 at once: as large as the wall allows, with a note`, !got.err && size > 0.39 && size < 0.4 && near(taken, want, want * 2e-3) && health(got.body!).healthy, [got.err, said, taken, want]);
    // (Made before: refused, as it was.)
    const old = await after([...cutter, F(4)], "C");
    check(`... the step made before: refused as it was`, !!old.err && /too narrow for both/.test(old.err), old.err);
  }
}

// Where a point lies on a face (its u and v), asked of a round face and a flat one: the numbers of the kernel's own
// projection, and nothing of the kernel's left waiting for JS to collect it. (replicad's left the surface, the point and
// the projection for later: asked thousands of times in a row - a cookie cutter's two curved rims rounded in one step -
// the engine later broke down reading the body's faces.)
{
  const ring = await after([sketch("u", XY(), [{ id: "c", kind: "circle", center: [0, 0], radius: 5 } as SketchEntity]), { id: "U", name: "U", type: "extrude", source: { kind: "profile", sketch: "u", regions: arrangement([{ id: "c", kind: "circle", center: [0, 0], radius: 5 } as SketchEntity]).regions.map(regionRef) }, distance: 4, mode: "new" } as Feature], "U");
  const side = ring.body!.faces.find((fc) => fc.geomType === "CYLINDRE")!;
  const flat = ring.body!.faces.find((fc) => fc.geomType === "PLANE")!;
  const fz = flat.center.z;
  const proto = FinalizationRegistry.prototype as unknown as { register: (...a: unknown[]) => void; unregister: (...a: unknown[]) => boolean };
  const [reg, unreg] = [proto.register, proto.unregister];
  let waiting = 0;
  proto.register = function (this: unknown, ...a: unknown[]) {
    waiting++;
    return reg.apply(this, a);
  };
  proto.unregister = function (this: unknown, ...a: unknown[]) {
    const gone = unreg.apply(this, a);
    if (gone) waiting--;
    return gone;
  };
  let uv: number[][] = [];
  try {
    uv = [side.uvCoordinates([0, 5, 3]), side.uvCoordinates([-5, 0, 1]), flat.uvCoordinates([1, 2, fz])];
  } finally {
    proto.register = reg;
    proto.unregister = unreg;
  }
  // (Round the cylinder: u the angle from +X, v the height. On a flat face: where the point is, in the face's plane.)
  const angles = [uv[0][0], uv[1][0]].map((u) => ((u % (2 * PI)) + 2 * PI) % (2 * PI));
  check("a point's place on a face: as the kernel's projection has it", near(angles[0], PI / 2, 1e-9) && near(angles[1], PI, 1e-9) && near(Math.abs(uv[0][1] - uv[1][1]), 2, 1e-9) && near(Math.hypot(uv[2][0], uv[2][1]), Math.hypot(1, 2), 1e-9), uv);
  check("... and nothing of the kernel's left waiting for JS to collect it", waiting === 0, waiting);
}

if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ format: "super", version: 2, name: "Cookie cutter", features: steps }));
done();
