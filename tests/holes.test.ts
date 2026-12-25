// Run: npx tsx tests/holes.test.ts - an opening pointed into (src/analysis/holes.ts): the end ring of a thin tube taken
// by a look into its middle, from either end; a plate with two holes, each its own; the plate itself not; nothing past
// what stands in the way.
import { holeUnder } from "../src/analysis/holes";
import { after, check, circle, done, extrude, rect, sketch, XY } from "./kit";

{
  const s = sketch("s", XY(), [circle("a", 0, 0, 50), circle("b", 0, 0, 49.5)]);
  const { r, errors } = await after([s, { ...extrude("tube", s, 100), source: { kind: "profile", sketch: "s", regions: [{ c: [49.75, 0], a: Math.PI * (2500 - 2450.25), k: ["a", "b"], s: [0] }] } } as never]);
  check("(the tube builds)", !errors.length && r.bodies.length === 1, errors);
  const m = r.bodies;
  const up = holeUnder(m, [5, 5, 300], [0, 0, -1]), down = holeUnder(m, [5, 5, -300], [0, 0, 1]);
  const z = (h: typeof up) => h && m[0].faces[h.face].center[2];
  check("into a 0.5 mm tube from above: its top ring", Math.abs((z(up) ?? 1e9) - 100) < 1e-6 && up!.hole === undefined, up);
  check("...from below: its bottom ring", Math.abs(z(down) ?? 1e9) < 1e-6, down);
  check("past its side: nothing", holeUnder(m, [80, 0, 300], [0, 0, -1]) === null);
  check("something nearer in the way: nothing", holeUnder(m, [5, 5, 300], [0, 0, -1], 150) === null);
}
{
  const s = sketch("s", XY(), [rect("p", 0, 0, 100, 40)]);
  const [h1, h2] = [sketch("h1", XY(), [circle("c", 25, 20, 8)]), sketch("h2", XY(), [circle("d", 75, 20, 8)])];
  const cut = { id: "cut", name: "Subtract", type: "boolean", op: "subtract", target: "plate", tools: ["c1", "c2"] } as never;
  const { r, errors } = await after([s, extrude("plate", s, 5), h1, extrude("c1", h1, 5), h2, extrude("c2", h2, 5), cut]);
  check("(the plate builds)", !errors.length && r.bodies.length === 1, errors);
  const [a, b] = [25, 75].map((x) => holeUnder(r.bodies, [x, 21, 50], [0, 0, -1]));
  check("two holes of a plate: the same face, each its own hole", !!a && !!b && a.face === b.face && a.hole !== b.hole, [a?.hole, b?.hole]);
  const area = (t: number[]) => { let q = 0; for (let i = 0; i < t.length; i += 9) q += ((t[i + 3] - t[i]) * (t[i + 7] - t[i + 1]) - (t[i + 6] - t[i]) * (t[i + 4] - t[i + 1])) / 2; return q; };
  const s0 = a?.shape ? area(a.shape.tris) : 0;
  check("...the shape over it as big as the hole, looking up", Math.abs(s0 / (Math.PI * 64) - 1) < 0.05 && Math.abs(a!.shape!.normal[2] - 1) < 1e-6 && a!.shape!.tris.every((v, i) => i % 3 !== 2 || Math.abs(v - 5) < 1e-4), s0);
  check("the plate between them: no opening", holeUnder(r.bodies, [50, 20, 50], [0, 0, -1]) === null);
}
done();
