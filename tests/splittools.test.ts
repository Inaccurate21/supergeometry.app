// Split Body along a face (carried on past its edges, or not), and along a sketch line - as Fusion's splitting tool.
// Run: npx tsx tests/splittools.test.ts
import type { Feature, FaceRef } from "../src/doc/types";
import { after, block, bodies, check, cylinder, done, line, near, sketch, volume, XY, YZ } from "./kit";

const bar = block("bar", 100, 20, 20);
const split = (extra: Record<string, unknown>): Feature => ({ id: "S", name: "Split", type: "split", body: "bar", plane: YZ(0), noPlane: true, ...extra }) as Feature;
const pieces = () => [...bodies().keys()].filter((id) => id === "bar" || id === "S" || id.startsWith("S:"));
const total = () => pieces().reduce((s, id) => s + volume(bodies().get(id) as never), 0);

// A short rod well below the bar: its round side, carried on up, cuts a plug out of the bar.
{
  const rod = cylinder("rod", 5, 10, 50, 10, -40);
  const side = (await after([...bar, ...rod], "rod")).body!.faces.find((f) => f.geomType !== "PLANE")!;
  const ref: FaceRef = { body: "rod", center: side.center.toTuple() as never, normal: side.normalAt().toTuple() as never, area: side.area };
  let r = await after([...bar, ...rod, split({ faces: [ref] })], "bar");
  const vs = pieces().map((id) => volume(bodies().get(id) as never)).sort((a, b) => a - b);
  check("a rod's side, carried on: the bar in two, a plug of r 5", !r.err && vs.length === 2 && near(vs[0], Math.PI * 25 * 20, 0.5) && near(total(), 40000, 0.5), { err: r.err, vs });
  r = await after([...bar, ...rod, split({ faces: [ref], extend: false })], "bar");
  check("not carried on, it doesn't reach: says so", !!r.err, r.err);
}

// A small block off to the side: its flat face at x = 25, carried on, is a plane through the bar.
{
  const k = block("k", 5, 5, 5, [25, -50, 0]);
  const face = (await after([...bar, ...k], "k")).body!.faces.find((f) => f.geomType === "PLANE" && near(f.center.x, 25, 1e-6))!;
  const ref: FaceRef = { body: "k", center: face.center.toTuple() as never, normal: face.normalAt().toTuple() as never, area: face.area };
  const r = await after([...bar, ...k, split({ faces: [ref] })], "bar");
  const vs = pieces().map((id) => volume(bodies().get(id) as never)).sort((a, b) => a - b);
  check("another body's flat face: the bar cut where its plane goes", !r.err && vs.length === 2 && near(vs[0], 25 * 400, 1e-2), { err: r.err, vs });
}

// A sketch line that only reaches into the bar: carried on, it cuts it at x = 10; not, nothing is cut through.
{
  const es = [line("l", [10, -5], [10, 5])];
  const sk = sketch("Sk", XY(30), es);
  const path = { kind: "sketch", sketch: "Sk", entities: ["l"] };
  let r = await after([...bar, sk, split({ curves: [path] })], "bar");
  const vs = pieces().map((id) => volume(bodies().get(id) as never)).sort((a, b) => a - b);
  check("a sketch line, carried on: the bar cut at x = 10", !r.err && vs.length === 2 && near(vs[0], 10 * 400, 1e-2), { err: r.err, vs });
  r = await after([...bar, sk, split({ curves: [path], extend: false })], "bar");
  check("not carried on: it doesn't cut through", !!r.err || pieces().length < 2, r.err);
  // A bent line (two lines, an L): the corner piece comes off - only its loose ends are carried on.
  const L = [line("a", [70, -10], [70, 10]), line("b", [70, 10], [110, 10])];
  r = await after([...bar, sketch("Sk", XY(30), L), split({ curves: [{ kind: "sketch", sketch: "Sk", entities: ["a", "b"] }] })], "bar");
  const ws = pieces().map((id) => volume(bodies().get(id) as never)).sort((a, b) => a - b);
  check("an L of lines: the corner piece comes off", !r.err && ws.length === 2 && near(ws[0], 30 * 10 * 20, 1) && near(total(), 40000, 0.5), { err: r.err, ws });
}

done();
