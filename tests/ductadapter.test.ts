// Run: npx tsx tests/ductadapter.test.ts [out.json] - a square-to-round duct
// adapter: a 40 square on the floor lofted up to a circle 30 across on a plane
// 40 up, shelled 2 thick, open at both ends. Each step held to its size (the
// loft between the shapes it joins, the shell to its skin times its wall) and
// soundness.
import { readFileSync, writeFileSync } from "node:fs";
import { measureArea, type Face, type Shape3D } from "replicad";
import { after, bodies, check, circle, done, health, near, poly, rect, sketch, XY } from "./kit";
import { measureVolume } from "../src/kernel/ocFree";
import { arrangement, regionRef } from "../src/sketch/regions";
import type { FaceRef, Feature, SketchEntity, Vec3 } from "../src/doc/types";

const vol = (s: Shape3D) => Math.abs(measureVolume(s));
const body = (id: string) => bodies().get(id) as Shape3D;
const profileOf = (sk: string, es: SketchEntity[]) => ({ kind: "profile" as const, sketch: sk, regions: arrangement(es).regions.map(regionRef) });
const ref = (id: string, f: Face): FaceRef => ({ body: id, center: f.center.toTuple() as Vec3, normal: f.normalAt().toTuple() as Vec3, area: measureArea(f) });
const faceOf = (id: string, pick: (f: Face) => boolean) => { const f = body(id).faces.find(pick); if (!f) throw new Error(`no such face on ${id}`); return ref(id, f); };
const PI = Math.PI;

const S = 40; // the square: 40 x 40
const R = 15; // the circle: 30 across
const H = 40; // 40 up
const T = 2; // the wall

// ---------------------------------------------------------------- the loft
const sqEs = [rect("sq", -S / 2, -S / 2, S / 2, S / 2)], ciEs = [circle("ci", 0, 0, R)];
const top = { origin: [0, 0, H] as Vec3, xDir: [1, 0, 0] as Vec3, normal: [0, 0, 1] as Vec3 };
const steps: Feature[] = [
  sketch("Square", XY(), sqEs),
  { id: "Top", name: "Plane", type: "plane", plane: top, offset: H } as Feature,
  sketch("Round", top, ciEs),
  { id: "Duct", name: "Loft", type: "loft", sections: [profileOf("Square", sqEs), profileOf("Round", ciEs)], ruled: false, mode: "new" } as Feature,
];
let { errors } = await after(steps);
const vLoft = vol(body("Duct"));
// Between a straight blend of the two (the prismoidal sum, its middle the
// average outline) and the circle's cylinder up to the square's prism.
const Am = (S * S + PI * R * R) / 2; // about the middle's area
const blend = (H / 6) * (S * S + 4 * Am + PI * R * R);
check("the loft: square to round, 40 tall", !errors.length && bodies().size === 1 && vLoft > PI * R * R * H && vLoft < S * S * H && Math.abs(vLoft - blend) < 0.05 * blend, [errors, vLoft, blend]);
const [[x0, y0, z0], [x1, y1, z1]] = body("Duct").boundingBox.bounds;
check("the loft: 40 square at the foot, 40 tall", near(x1 - x0, S, 1e-3) && near(y1 - y0, S, 1e-3) && near(z0, 0, 1e-6) && near(z1, H, 1e-6), body("Duct").boundingBox.bounds);

// ---------------------------------------------------------------- the shell
const foot = faceOf("Duct", (f) => f.geomType === "PLANE" && near(f.center.z, 0, 1e-6));
const mouth = faceOf("Duct", (f) => f.geomType === "PLANE" && near(f.center.z, H, 1e-6));
const skin = measureArea(body("Duct")) - S * S - PI * R * R;
steps.push({ id: "Hollow", name: "Shell", type: "shell", body: "Duct", faces: [foot, mouth], thickness: T } as Feature);
({ errors } = await after(steps));
const vShell = vol(body("Duct"));
check("the shell: 2 thick, open at both ends", !errors.length && bodies().size === 1 && vShell > skin * T * 0.9 && vShell < skin * T * 1.05, [errors, vShell, skin * T]);
const [[sx0, sy0, sz0], [sx1, sy1, sz1]] = body("Duct").boundingBox.bounds;
check("the shell: the same outside", near(sx1 - sx0, S, 1e-3) && near(sy1 - sy0, S, 1e-3) && near(sz0, 0, 1e-6) && near(sz1, H, 1e-6), body("Duct").boundingBox.bounds);
// Open: only the two rims are flat, a thin ring each (wider than 2 across:
// the walls lean, and the rims cut them level).
const flats = body("Duct").faces.filter((f) => f.geomType === "PLANE");
check("the shell: open at both ends (two flat rims, thin)", flats.length === 2 && flats.every((f) => measureArea(f) < 6 * S * T), flats.map((f) => measureArea(f)));

const h = health(body("Duct"), "Duct");
check("the adapter: sound, one body", h.healthy && bodies().size === 1, h.healthy ? `${Math.round(h.volume)} mm³` : h);
const codeVol = vol(body("Duct"));
const codeFaces = body("Duct").faces.length;
const codeBox = body("Duct").boundingBox.bounds;
console.log("loft", vLoft.toFixed(1), "blend", blend.toFixed(1), "skin", skin.toFixed(1), "final", codeVol.toFixed(1), "faces", codeFaces);

// ---------------------------------------------- the adapter built by hand
// On a phone-sized screen (tests/fixtures/ductadapter-hand.json): Sketch from
// the top, a rectangle typed (X -20, Y -20, 40 x 40); Offset Plane, From XY
// on the options wheel (it was called "Kind" there: XY, XZ and YZ behind a
// name that said nothing), 40; Sketch, Plane 01 by name, a circle 30 across;
// Loft, the square then the circle; Shell, the top tapped, then the bottom
// from below (the thickness box stayed on the top, turned away and hidden:
// it goes on the face tapped last now), 2. It comes out the same.
{
  const hand = JSON.parse(readFileSync(new URL("./fixtures/ductadapter-hand.json", import.meta.url), "utf8")).features as Feature[];
  const { errors } = await after(hand);
  check("by hand: no errors", errors.length === 0, errors);
  const B = [...bodies().values()].map((s) => s as Shape3D);
  check("by hand: one body, sound", B.length === 1 && health(B[0], "hand").healthy, B.length);
  check("by hand: the same adapter (to 0.1 %)", B.length === 1 && Math.abs(vol(B[0]) - codeVol) < codeVol * 1e-3, `${B[0] ? vol(B[0]).toFixed(1) : "-"} / ${codeVol.toFixed(1)}`);
  check("by hand: as many faces, the same box", B[0]?.faces.length === codeFaces && B[0].boundingBox.bounds.flat().every((x, i) => near(x, codeBox.flat()[i], 1e-3)), [B[0]?.faces.length, codeFaces, B[0]?.boundingBox.bounds]);
}

// ------------------------------------- a taller fan duct: 80 square to 76 round
// Shelled 2 thick, open at both ends, at heights where the hollow with sharp inside corners worked at the loft's
// fading corners for minutes (150) or every way failed (320). Held to the side's area times the wall, less what the
// corners take: each level's outline brought in by the wall loses its length times the wall less 4 t² at the square
// and pi t² at the circle, so (pi + 4) / 2 t² per mm of height to within half a percent.
const duct = (h: number) => {
  const [s, d] = [80, 76];
  const sq = [rect("dq", -s / 2, -s / 2, s / 2, s / 2)], ci = [circle("dc", 0, 0, d / 2)];
  const up = { origin: [0, 0, h] as Vec3, xDir: [1, 0, 0] as Vec3, normal: [0, 0, 1] as Vec3 };
  return [sketch("DS", XY(), sq), { id: "DP", name: "Plane", type: "plane", plane: up, offset: h } as Feature, sketch("DR", up, ci), { id: "D", name: "Loft", type: "loft", sections: [profileOf("DS", sq), profileOf("DR", ci)], ruled: false, mode: "new" } as Feature];
};
const shelled = async (h: number, gen?: number) => {
  const steps = duct(h);
  await after(steps);
  const ends = body("D").faces.filter((f) => f.geomType === "PLANE").map((f) => ref("D", f));
  const t0 = Date.now();
  const { errors } = await after([...steps, { id: "DH", name: "Shell", type: "shell", body: "D", faces: ends, thickness: 2, ...(gen === undefined ? {} : { gen }) } as Feature]);
  return { errors, ms: Date.now() - t0, v: errors.length ? 0 : vol(body("D")) };
};
const handFigure = async (h: number) => {
  await after(duct(h));
  const side = body("D").faces.filter((f) => f.geomType !== "PLANE").reduce((n, f) => n + measureArea(f), 0);
  return side * 2 - ((PI + 4) / 2) * 4 * h;
};
for (const h of [150, 320]) {
  const r = await shelled(h);
  const want = await handFigure(h);
  check(`a fan duct ${h} tall shelled 2: built in seconds, its walls as the hand figure`, !r.errors.length && r.ms < 20000 && Math.abs(r.v / want - 1) < 0.005 && health(body("D"), "D").healthy, { ms: r.ms, v: r.v, want, errors: r.errors });
}
{
  const [a, b] = [await shelled(120, 5), await shelled(120, 11)];
  check("... 120 tall, steps of version 5 and 11: the same walls", !a.errors.length && !b.errors.length && Math.abs(a.v - b.v) < 1e-6 * a.v, [a.v, b.v]);
  // (From version 12 on the walls lean right up to the openings: a hair more at one end, a hair less at the other.)
  const t = await shelled(120);
  check("... and one of today: all but the same", !t.errors.length && Math.abs(t.v - b.v) < 1e-4 * b.v && health(body("D"), "D").healthy, [t.v, b.v]);
  const c = await shelled(320, 5);
  check("... 320 tall, a step of version 5: refused as it was", c.errors.length === 1, c.errors);
}

// A triangle lofted up to a circle, one side opened, 2 thick: only the sharp-cornered way makes that hollow, and with
// it skipped where the corners fade out the body was refused. Today's step: built, the walls those of version 5.
{
  const tri = [poly("tt", [0, 1, 2].map((i) => [22 * Math.cos((2 * PI * i) / 3), 22 * Math.sin((2 * PI * i) / 3)] as [number, number]))], tc = [circle("tc", 0, 0, 12)];
  const up = { origin: [0, 0, 40] as Vec3, xDir: [1, 0, 0] as Vec3, normal: [0, 0, 1] as Vec3 };
  const lofted = [sketch("TS", XY(), tri), { id: "TP", name: "Plane", type: "plane", plane: up, offset: 40 } as Feature, sketch("TR", up, tc), { id: "T", name: "Loft", type: "loft", sections: [profileOf("TS", tri), profileOf("TR", tc)], ruled: false, mode: "new" } as Feature];
  await after(lofted);
  const sideOf = ref("T", body("T").faces.find((f) => f.geomType !== "PLANE")!);
  const open = async (gen?: number) => {
    const { errors } = await after([...lofted, { id: "TH", name: "Shell", type: "shell", body: "T", faces: [sideOf], thickness: 2, ...(gen === undefined ? {} : { gen }) } as Feature]);
    return { errors, v: errors.length ? 0 : vol(body("T")) };
  };
  const [a, b] = [await open(5), await open()];
  check("a triangle lofted to a circle, a side opened, shelled 2: built, the walls as version 5's", !a.errors.length && !b.errors.length && Math.abs(b.v / a.v - 1) < 0.005 && health(body("T"), "T").healthy, [a, b]);
}

if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ format: "super", version: 2, name: "Duct adapter", features: steps }));
done();
