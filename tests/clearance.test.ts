// Run: npx tsx tests/clearance.test.ts
// Subtract with a clearance: the cut leaves a gap between the bodies, taken
// from the body (a hole a little bigger than its peg), from the bodies it's
// subtracted with (the peg gives way), or from all of them (half each). Each
// held to its exact volume, to the gap between what's left, and to being sound.
import { after as afterNow, bodies, block, check, circle, cylinder, done, extrude, health, near, plane, poly, sketch, volume, XY } from "./kit";
import { getOC, type Shape3D } from "replicad";
import { measureVolume } from "../src/kernel/ocFree";
import type { BooleanFeature, Feature } from "../src/doc/types";
// Its steps are built as steps made before a body's separate pieces became bodies of their own: what is measured
// here is one body, pieces and all (tests/apartbodies.test.ts has the pieces as bodies).
const after = ((fs: any, ...rest: any[]) => (afterNow as any)(fs.map((f: any) => (typeof f.gen === "number" ? f : { ...f, gen: 8 })), ...rest)) as typeof afterNow;

const oc = getOC();
const gap = (a: Shape3D, b: Shape3D) => {
  const d = new oc.BRepExtrema_DistShapeShape(a.wrapped, b.wrapped);
  try {
    return d.IsDone() ? d.Value() : -1;
  } finally {
    d.delete();
  }
};
const B = (id: string) => bodies().get(id) as Shape3D;
const V = (id: string) => Math.abs(measureVolume(B(id)));
const pieces = (id: string) => countSolids(B(id));
function countSolids(s: Shape3D): number {
  const ex = new oc.TopExp_Explorer(s.wrapped, oc.TopAbs_ShapeEnum.TopAbs_SOLID, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  let n = 0;
  for (; ex.More(); ex.Next()) n++;
  ex.delete();
  return n;
}
const sound = (id: string) => health(B(id), id).healthy;

const PI = Math.PI;
// A plate 40 x 30 x 10, a peg r5 standing 20 tall right through it (z -5..15).
const plate = block("plate", 40, 30, 10);
const peg = cylinder("peg", 5, 20, 20, 15, -5);
const cut = (extra: Partial<BooleanFeature>): Feature => ({ id: "cut", name: "Subtract", type: "boolean", op: "subtract", target: "plate", tools: ["peg"], ...extra }) as Feature;

async function run(label: string, extra: Partial<BooleanFeature>) {
  const { errors } = await after([...plate, ...peg, cut(extra)]);
  check(`${label}: no errors`, errors.length === 0, errors);
  return errors.length === 0;
}

// No clearance: the usual subtract (the peg used up).
if (await run("no clearance", {})) {
  check("no clearance: the hole is the peg", near(V("plate"), 12000 - PI * 25 * 10, 1e-6), V("plate"));
  check("no clearance: the peg is used up", !bodies().has("peg"));
}

// From the body, 0.2: a hole r5.2, the peg kept as it was.
if (await run("from the plate", { clearance: 0.2, keepTools: true })) {
  check("from the plate: a hole r5.2", near(V("plate"), 12000 - PI * 5.2 ** 2 * 10, 1e-6), V("plate"));
  check("from the plate: the peg as it was", near(V("peg"), PI * 25 * 20, 1e-6), V("peg"));
  check("from the plate: 0.2 apart", near(gap(B("plate"), B("peg")), 0.2, 1e-6), gap(B("plate"), B("peg")));
  check("from the plate: sound", sound("plate"));
}

// From the body, the peg not kept: a hole r5.2 all the same.
if (await run("from the plate, peg not kept", { clearance: 0.2 })) {
  check("from the plate, peg not kept: a hole r5.2", near(V("plate"), 12000 - PI * 5.2 ** 2 * 10, 1e-6), V("plate"));
  check("from the plate, peg not kept: the peg is used up", !bodies().has("peg"));
}

// From the peg, 0.2: the plate stays, the peg loses its middle (10.4 of it,
// the plate grown 0.2 above and below) - two stubs, 4.8 tall each.
if (await run("from the peg", { clearance: 0.2, cutFrom: "tools" })) {
  check("from the peg: the plate as it was", near(V("plate"), 12000, 1e-6), V("plate"));
  check("from the peg: two stubs, 4.8 each", near(V("peg"), PI * 25 * 9.6, 1e-6) && pieces("peg") === 2, [V("peg"), pieces("peg")]);
  check("from the peg: 0.2 apart", near(gap(B("plate"), B("peg")), 0.2, 1e-6), gap(B("plate"), B("peg")));
  check("from the peg: sound", sound("peg"));
}

// From both, 0.2: half each - a hole r5.1 and a pin r4.9 through it (the
// peg's ends, outside the plate grown 0.2, as they were).
if (await run("from both", { clearance: 0.2, cutFrom: "all" })) {
  check("from both: a hole r5.1", near(V("plate"), 12000 - PI * 5.1 ** 2 * 10, 1e-6), V("plate"));
  check("from both: a pin r4.9 through it, in one piece", near(V("peg"), PI * (25 * 9.6 + 4.9 ** 2 * 10.4), 1e-6) && pieces("peg") === 1, [V("peg"), pieces("peg")]);
  check("from both: 0.2 apart", near(gap(B("plate"), B("peg")), 0.2, 1e-6), gap(B("plate"), B("peg")));
  check("from both: sound", sound("plate") && sound("peg"));
}

// Three bodies, all of them: a second peg r3 crossing the first one sideways.
// Each pair ends 0.3 apart.
{
  // A bar r3 along x at y 15, z 5, from x -5 to 45: through the plate's ends and the peg.
  const s2 = sketch("s2", plane([-5, 0, 5], [1, 0, 0], [0, 1, 0]), [circle("c", 15, 0, 3)]);
  const bar = [s2, extrude("bar", s2, 50)];
  const { errors } = await after([...plate, ...peg, ...bar, { ...cut({ clearance: 0.3, cutFrom: "all" }), tools: ["peg", "bar"] } as Feature]);
  check("three bodies: no errors", errors.length === 0, errors);
  if (!errors.length) {
    const ids = ["plate", "peg", "bar"];
    for (let i = 0; i < 3; i++)
      for (let j = i + 1; j < 3; j++) {
        const g = gap(B(ids[i]), B(ids[j]));
        check(`three bodies: ${ids[i]} and ${ids[j]} 0.3 apart`, g >= 0.3 - 1e-6 && g < 0.3 + 1e-3, g);
      }
    check("three bodies: all sound", ids.every(sound));
  }
}

// A hex shaft (8 across flats) through the plate, both giving way 0.25: a
// hex hole 8.25 across, a shaft 7.75 across in it, 0.25 apart.
{
  const hex = (id: string, across: number): [number, number][] =>
    [...Array(6)].map((_, i) => [20 + (across / Math.sqrt(3)) * Math.cos((i * Math.PI) / 3), 15 + (across / Math.sqrt(3)) * Math.sin((i * Math.PI) / 3)] as [number, number]);
  const area = (across: number) => (Math.sqrt(3) / 2) * across * across;
  const sh = sketch("hs", XY(-5), [poly("h", hex("h", 8))]);
  const { errors } = await after([...plate, sh, extrude("shaft", sh, 20), { ...cut({ clearance: 0.25, cutFrom: "all" }), tools: ["shaft"] } as Feature]);
  check("hex shaft: no errors", errors.length === 0, errors);
  if (!errors.length) {
    check("hex shaft: a hex hole 8.25 across", near(V("plate"), 12000 - area(8.25) * 10, 1e-6), V("plate"));
    check("hex shaft: a shaft 7.75 across through it", near(V("shaft"), area(8) * 9.5 + area(7.75) * 10.5, 1e-6), V("shaft"));
    const g = gap(B("plate"), B("shaft"));
    check("hex shaft: 0.25 apart", g >= 0.25 - 1e-6 && g < 0.25 + 1e-4, g);
    check("hex shaft: sound", sound("plate") && sound("shaft"));
  }
}

// Two in a row (the second one with no gap): no trouble.
{
  const { errors } = await after([...plate, ...peg, cut({ clearance: 0.2, cutFrom: "tools" }), { ...cut({ clearance: 0, cutFrom: "tools" }), id: "cut2" } as Feature]);
  check("twice in a row: no errors", errors.length === 0, errors);
}

// A body subtracted that only touches the plate: nothing cut, and said (it was used up without a word).
{
  const beside = block("peg", 5, 5, 5, [-5, 0, 0]);
  const away = await after([...block("plate", 10, 10, 2), ...beside, cut({})], "plate");
  check("a subtract that cuts nothing says so", !away.err && near(volume(away.body), 200, 1e-6) && (away.r.notes ?? []).some((n) => /Nothing was cut/.test(n.message)), away.r.notes);
  const into = await after([...block("plate", 10, 10, 2), ...block("peg", 2, 2, 5, [4, 4, -1]), cut({})], "plate");
  check("one that cuts says nothing", !into.err && near(volume(into.body), 192, 1e-6) && !(into.r.notes ?? []).length, into.r.notes);
}

// Raised letters joined on a plate, a block lying over them, cut from the block with a clearance: the kernel grows the
// plate without some of the letters' sides. The block was left touching the letters (cut from it) or half the
// clearance off them (cut from both), with no word; now it says it can't keep that clearance. A step saved before
// keeps what it built.
{
  const { readFileSync } = await import("node:fs");
  const opentype = (await import("opentype.js")).default as unknown as { parse(b: ArrayBuffer): unknown };
  const { textOutlines } = await import("../src/sketch/textLayout");
  const file = readFileSync("node_modules/@fontsource/roboto/files/roboto-latin-700-normal.woff");
  const font = opentype.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
  const letters = textOutlines(font as never, "SG 76", [30, 5], 10, 0, "center").map((e, i) => ({ ...e, id: `t${i}` }));
  const t = sketch("t", XY(4), letters as never);
  const textPlate: Feature[] = [...block("plate", 60, 20, 4), t, { ...extrude("T", t, 1.5), mode: "join", target: "plate" } as Feature];
  const lid = block("peg", 80, 50, 2, [20, -5, 4.5]);
  for (const cutFrom of ["tools", "all"] as const) {
    const s = await after([...textPlate, ...lid, cut({ clearance: 0.5, cutFrom })]);
    check(`raised letters, clearance 0.5 cut from ${cutFrom === "tools" ? "the block" : "both"}: said it can't be kept, not a smaller gap`, s.errors.length === 1 && /Couldn't keep 0.5 mm clear round one of the bodies: some of its shapes \(raised letters/.test(s.errors[0]), s.errors);
  }
  const old = await after([...textPlate, ...lid, { ...cut({ clearance: 0.5, cutFrom: "tools" }), gen: 1 } as Feature]);
  check("...a step saved before builds as it did", !old.errors.length && near(V("peg"), 7932.758, 1e-3), { e: old.errors, v: old.errors.length ? 0 : V("peg") });
  const body = await after([...textPlate, ...lid, cut({ clearance: 0.5, keepTools: true })]);
  check("...cut from the plate (the block grown): 0.5 apart", !body.errors.length && near(gap(B("plate"), B("peg")), 0.5, 1e-6), body.errors);
}

// A Subtract that takes all of the body away but a sliver a hundred-thousandth of a mm thin: said as empty, the same
// as one that takes it all exactly (the body was gone with no word, or kept as the sliver when it was kept).
{
  const wide = (x0: number) => block("peg", 11 - x0, 12, 12, [x0, -1, -1]);
  const whole = "The result is empty: the bodies cut away take in all of the body";
  for (const [label, x0, extra] of [["exactly", -1, {}], ["but a sliver", 1e-5, {}], ["but a sliver, the body kept", 1e-5, { keepTarget: true }], ["exactly, with a clearance", 0.3, { clearance: 0.5 }]] as [string, number, Partial<BooleanFeature>][]) {
    const s = await after([...block("plate", 10, 10, 10), ...wide(x0), cut(extra)]);
    check(`a subtract taking all of the body ${label}: said as empty`, s.errors.length === 1 && s.errors[0].includes(whole) && bodies().has("plate") && bodies().has("peg"), s.errors);
  }
  const tools = await after([...block("plate", 10, 10, 10), ...wide(1e-5), { ...cut({ cutFrom: "tools" }), target: "peg", tools: ["plate"] } as Feature]);
  check("...cut from the tools, one cut away but a sliver: said", tools.errors.length === 1 && tools.errors[0].includes(whole), tools.errors);
  const old = await after([...block("plate", 10, 10, 10), ...wide(1e-5), { ...cut({}), gen: 1 } as Feature]);
  check("...a step saved before builds as it did (the body gone)", !old.errors.length && !bodies().has("plate"), old.errors);
  const sliver = await after([...block("plate", 10, 10, 10), ...wide(5e-4), cut({})], "plate");
  check("...a sliver a twentieth of a thousandth of the body is kept", !sliver.err && near(volume(sliver.body), 0.05, 1e-3), sliver.err);
}

done();
