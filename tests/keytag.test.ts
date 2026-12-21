// Run: npx tsx tests/keytag.test.ts [out.json] - a key tag: a plate with its
// corners rounded, a hole for the ring cut through, raised letters on top,
// and its top outer edge rounded all round. Each step held to its size and
// soundness.
import { readFileSync, writeFileSync } from "node:fs";
import opentype from "opentype.js";
import type { Shape3D } from "replicad";
import { after as afterNow, bodies, check, circle, done, health, near, rect, sketch, XY } from "./kit";
import { measureVolume } from "../src/kernel/ocFree";
import { arrangement, materialRegions, regionRef } from "../src/sketch/regions";
import { textOutlines } from "../src/sketch/textLayout";
import type { EdgeRef, Feature, SketchEntity, Vec3 } from "../src/doc/types";
// Its steps are built as steps made before a body's separate pieces became bodies of their own: what is measured
// here is one body, pieces and all (tests/apartbodies.test.ts has the pieces as bodies).
const after = ((fs: any, ...rest: any[]) => (afterNow as any)(fs.map((f: any) => (typeof f.gen === "number" ? f : { ...f, gen: 8 })), ...rest)) as typeof afterNow;

const { parse } = opentype as any;
const vol = (s: Shape3D) => Math.abs(measureVolume(s));
const body = (id: string) => bodies().get(id) as Shape3D;
const profileOf = (sk: string, es: SketchEntity[]) => ({ kind: "profile" as const, sketch: sk, regions: arrangement(es).regions.map(regionRef) });
const unit = (v: number[]): Vec3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const edgesOf = (id: string, test: (m: Vec3, d: Vec3, len: number) => boolean): EdgeRef[] =>
  body(id).edges.filter((e) => test(e.pointAt(0.5).toTuple() as Vec3, unit(e.tangentAt(0.5).toTuple()), e.length)).map((e) => ({ body: id, mid: e.pointAt(0.5).toTuple() as Vec3, dir: e.tangentAt(0.5).toTuple() as Vec3, length: e.length }));

const L = 50, W = 24, T = 3, R = 6; // the plate: 50 x 24 x 3, corners rounded 6
const HX = -18, HR = 3; // the ring's hole
const TXT = "SG", TS = 10, TX = 5, TY = -5, TH = 1; // the letters: 10 tall, centred at x 5, raised 1
const EDGE = 1; // the top edge's round

// ---------------------------------------------------------------- the plate
const plateEs = [rect("p", -L / 2, -W / 2, L / 2, W / 2)];
const steps: Feature[] = [sketch("Plate", XY(), plateEs), { id: "Tag", name: "Extrude", type: "extrude", source: profileOf("Plate", plateEs), distance: T, mode: "new" } as Feature];
let { errors } = await after(steps);
const corners = edgesOf("Tag", (m, d) => Math.abs(d[2]) > 0.99 && near(Math.abs(m[0]), L / 2) && near(Math.abs(m[1]), W / 2));
steps.push({ id: "Corners", name: "Fillet", type: "fillet", edges: corners, radius: R } as Feature);
({ errors } = await after(steps));
const vPlate = vol(body("Tag"));
check("the plate: 50 x 24 x 3, its corners rounded 6", !errors.length && corners.length === 4 && near(vPlate, (L * W - 4 * (1 - Math.PI / 4) * R * R) * T, 1e-6), [errors, corners.length, vPlate]);

// ----------------------------------------------------------------- the hole
const holeEs = [circle("h", HX, 0, HR)];
steps.push(sketch("Ring", XY(T), holeEs), { id: "Hole", name: "Extrude", type: "extrude", source: profileOf("Ring", holeEs), distance: -1, extent: "through", mode: "cut", target: "Tag" } as Feature);
({ errors } = await after(steps));
const vHole = vol(body("Tag"));
check("the hole: 6 round, through", !errors.length && near(vPlate - vHole, Math.PI * HR * HR * T, 1e-3), [errors, vPlate - vHole]);

// -------------------------------------------------------------- the letters
// Sans (the app's own), 10 tall, centred; raised 1 off the top.
const fontFile = readFileSync("node_modules/@fontsource/roboto/files/roboto-latin-400-normal.woff");
const font = parse(fontFile.buffer.slice(fontFile.byteOffset, fontFile.byteOffset + fontFile.byteLength));
const textEs = textOutlines(font, TXT, [TX, TY], TS, 0, "center").map((e, i) => ({ ...e, id: `t${i}` })) as SketchEntity[];
const letterRegions = materialRegions(arrangement(textEs)).map(regionRef);
steps.push(sketch("Letters", XY(T), textEs), { id: "Raised", name: "Extrude", type: "extrude", source: { kind: "profile", sketch: "Letters", regions: letterRegions }, distance: TH, mode: "join", target: "Tag" } as Feature);
({ errors } = await after(steps));
const vText = vol(body("Tag"));
// The letters' area: the sketch's own, each closed outline's (with the holes in them taken off).
const arr = arrangement(textEs);
const area = materialRegions(arr).reduce((s, r) => s + Math.abs(r.area ?? 0), 0);
check("the letters: raised 1, one body", !errors.length && bodies().size === 1 && vText > vHole && (area ? near(vText - vHole, area * TH, 0.02 * area) : true), [errors, vText - vHole, area]);
const [, [, , zTop]] = body("Tag").boundingBox.bounds;
check("the letters: 1 above the top", near(zTop, T + TH, 1e-6), zTop);

// ---------------------------------------------------------------- the edge
// The plate's top outer edge (its sides and the four corners) rounded 1.
const rim = edgesOf("Tag", (m) => near(m[2], T, 1e-6) && (near(Math.abs(m[0]), L / 2, 1e-4) || near(Math.abs(m[1]), W / 2, 1e-4) || near(Math.hypot(Math.abs(m[0]) - (L / 2 - R), Math.abs(m[1]) - (W / 2 - R)), R, 1e-4)));
steps.push({ id: "Edge", name: "Fillet", type: "fillet", edges: rim, radius: EDGE } as Feature);
({ errors } = await after(steps));
const vEdge = vol(body("Tag"));
const perim = 2 * (L - 2 * R) + 2 * (W - 2 * R) + 2 * Math.PI * R;
check("the edge: all eight pieces, rounded 1", !errors.length && rim.length === 8 && vEdge < vText && vText - vEdge < (1 - Math.PI / 4) * EDGE * EDGE * perim * 1.01, [errors, rim.length, vText - vEdge, (1 - Math.PI / 4) * EDGE * EDGE * perim]);

const h = health(body("Tag"), "Tag");
check("the tag: sound, one body", h.healthy && bodies().size === 1, h.healthy ? `${Math.round(h.volume)} mm³` : h);
const codeVol = vol(body("Tag"));
const codeFaces = body("Tag").faces.length;
const codeBox = body("Tag").boundingBox.bounds;
console.log("plate", vPlate.toFixed(1), "hole", vHole.toFixed(1), "letters", vText.toFixed(1), "final", codeVol.toFixed(1), "faces", codeFaces);

// ---------------------------------------------- the tag built by hand
// On a phone-sized screen (tests/fixtures/keytag-hand.json): the plate's box
// typed, its four corners rounded 6 in the sketch (the Radius on the card
// sized the corner just tapped only after the fix; before, it set the next
// one's), extruded 3; the hole's circle cut Through all; Text "SG" 10 tall,
// centred, raised 1; one top edge filleted 1, which rounds the whole smooth
// outline. It comes out the same.
{
  const hand = JSON.parse(readFileSync(new URL("./fixtures/keytag-hand.json", import.meta.url), "utf8")).features as Feature[];
  const { errors } = await after(hand);
  check("by hand: no errors", errors.length === 0, errors);
  const H = [...bodies().values()].map((s) => s as Shape3D);
  check("by hand: one body, sound", H.length === 1 && health(H[0], "hand").healthy, H.length);
  check("by hand: the same tag (to 0.1 %)", H.length === 1 && Math.abs(vol(H[0]) - codeVol) < codeVol * 1e-3, `${H[0] ? vol(H[0]).toFixed(1) : "-"} / ${codeVol.toFixed(1)}`);
  check("by hand: as many faces, the same box", H[0]?.faces.length === codeFaces && H[0].boundingBox.bounds.flat().every((x, i) => near(x, codeBox.flat()[i], 1e-3)), [H[0]?.faces.length, codeFaces, H[0]?.boundingBox.bounds]);
}

// Small letters engraved into a big plate: an "&" or a "g" has a straight piece of its outline far shorter than the
// letter, so its wall is narrow beside the plate's size. It is the letter's shape, not a leftover of the cut: built,
// not refused as leaving hair-thin faces.
{
  const es = textOutlines(font, "Hello 2026 &@%", [0, 0], 3, 0, "center").map((e, i) => ({ ...e, id: `g${i}` })) as SketchEntity[];
  const ink = materialRegions(arrangement(es));
  const area = ink.reduce((a, r) => a + r.area, 0);
  const plate = [rect("b", -200, -50, 200, 50)];
  const fs: Feature[] = [sketch("Big", XY(), plate), { id: "Big", name: "Extrude", type: "extrude", source: profileOf("Big", plate), distance: 10, mode: "new" } as Feature, sketch("Small", XY(10), es), { id: "Cut", name: "Extrude", type: "extrude", source: { kind: "profile", sketch: "Small", regions: ink.map(regionRef) }, distance: -0.4, mode: "cut", target: "Big" } as Feature];
  const { errors } = await after(fs);
  const v = body("Big") ? vol(body("Big")) : 0;
  check("3 mm letters engraved 0.4 mm into a 400 x 100 plate: built, their area x 0.4 taken", errors.length === 0 && Math.abs(400000 - v - area * 0.4) < area * 0.4 * 1e-3, [errors, (400000 - v).toFixed(4), (area * 0.4).toFixed(4)]);
  // (A step saved before is built as it was: refused.)
  const old = await after(fs.map((f) => (f.id === "Cut" ? ({ ...f, gen: 2 } as Feature) : f)));
  check("  ...the same step saved before is built as it was then", /hair-thin/.test(old.errors.join()), old.errors);
}

// ---- "G8" in Oswald at 1 mm cut right through a 10 mm block: the 8's holes (closed curves) are kept open curves whose
// ends meet, and the cut goes through. (Kept periodic, the kernel's cut broke the engine down.)
{
  const osw = readFileSync("node_modules/@fontsource/oswald/files/oswald-latin-400-normal.woff");
  const f = parse(osw.buffer.slice(osw.byteOffset, osw.byteOffset + osw.byteLength));
  const es = textOutlines(f, "G8", [0, 0], 1, 0, "center").map((e, i) => ({ ...e, id: `o${i}` })) as SketchEntity[];
  const regs = materialRegions(arrangement(es));
  const ink = regs.reduce((a, r) => a + r.area, 0);
  const steps = [sketch("bs", XY(), [rect("br", -10, -5, 10, 5)]), { id: "B", name: "B", type: "extrude", source: { kind: "profile", sketch: "bs", regions: [{ c: [0, 0], a: 200 }] }, distance: 10, mode: "new" }, sketch("os", XY(10), es), { id: "C", name: "C", type: "extrude", source: { kind: "profile", sketch: "os", regions: regs.map(regionRef) }, distance: -15, mode: "cut", target: "B" }] as Feature[];
  let r: Awaited<ReturnType<typeof after>> | undefined;
  let err = "";
  try {
    r = await after(steps, "B");
  } catch (e) {
    err = String(e);
  }
  check('"G8" in Oswald 1 mm cut through a 10 mm block: the block less the letters, its two holes left as islands', !!r && !r.errors.length && near(measureVolume(r.body!), 2000 - ink * 10, 1e-4) && health(r.body!).solids === 3, err || r?.errors.join("; ") || `${measureVolume(r!.body!)} want ${2000 - ink * 10}`);
}

// ---- Only a plain extrude's holes are made open curves: a closed spline outline tapered, drafted or swept, and letters
// with holes swept, build at version 4 as they did at 3. (Made open curves, a taper and a draft were refused, a sweep
// round a bend was refused or lost the inside of a letter.)
{
  const blob: [number, number][] = [[10, 0], [7, 8], [-2, 9], [-9, 4], [-8, -5], [0, -9], [8, -6]];
  const spl = (pts: [number, number][]) => [{ id: "s0", kind: "spline", points: pts, closed: true, mode: "fit" }] as SketchEntity[];
  const rob = readFileSync("node_modules/@fontsource/roboto/files/roboto-latin-400-normal.woff");
  const rf = parse(rob.buffer.slice(rob.byteOffset, rob.byteOffset + rob.byteLength));
  const ag8 = textOutlines(rf, "Ag8", [0, 0], 10, 0, "center").map((e, i) => ({ ...e, id: `a${i}` })) as SketchEntity[];
  const arc = sketch("q", { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, -1, 0] }, [{ id: "pa", kind: "arc", a: [0, 0], m: [-30 * (1 - Math.SQRT1_2), 30 * Math.SQRT1_2], b: [-30, 30] } as SketchEntity]);
  const src = (es: SketchEntity[]) => ({ kind: "profile", sketch: "s", regions: materialRegions(arrangement(es)).map(regionRef) });
  const cases: [string, SketchEntity[], (es: SketchEntity[]) => Feature[]][] = [
    ["a closed spline tapered to 60%", spl(blob), (es) => [{ id: "E", name: "E", type: "extrude", source: src(es), distance: 10, mode: "new", taper: 0.6 } as unknown as Feature]],
    ["a closed spline through its first point again, drafted 3 degrees", spl([...blob, blob[0]]), (es) => [{ id: "E", name: "E", type: "extrude", source: src(es), distance: 10, mode: "new", draft: 3 } as unknown as Feature]],
    ["a closed spline through three points, swept round a bend", spl([[-5, 0], [5, 0], [0, 6]]), (es) => [arc, { id: "E", name: "E", type: "sweep", source: src(es), path: { kind: "sketch", sketch: "q", entities: ["pa"] }, mode: "new" } as unknown as Feature]],
    ['"Ag8" swept round a bend', ag8, (es) => [arc, { id: "E", name: "E", type: "sweep", source: src(es), path: { kind: "sketch", sketch: "q", entities: ["pa"] }, mode: "new" } as unknown as Feature]],
  ];
  for (const [what, es, more] of cases) {
    const got = [];
    for (const gen of [3, 4]) {
      const r = await after([sketch("s", XY(), es), ...more(es).map((f) => ({ ...f, gen }))], "E");
      got.push(r.errors.length || !r.body ? r.errors.join("; ") || "no body" : { v: measureVolume(r.body), solids: health(r.body).solids });
    }
    const [a, b] = got as { v: number; solids: number }[];
    check(`${what}: built at version 4 as at version 3`, typeof a === "object" && typeof b === "object" && near(a.v, b.v, 1e-9 * a.v) && a.solids === b.solids, got);
  }
}

if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ format: "super", version: 2, name: "Key tag", features: steps }));
done();
