// Scripts: the steps a script makes, built by the engine.
import { measureVolume } from "replicad";
import { EXAMPLES, runScript } from "../src/scripting/script";
import { after, bodies, check, done, near } from "./kit";

const ctx = () => ({ bodies: [] as { id: string; name: string }[], variables: [], values: {} as Record<string, number> });
const vol = (id: string) => Math.abs(measureVolume(bodies().get(id)! as never));

// Each example builds without an error.
for (const ex of EXAMPLES) {
  const r = runScript(ex.code, ctx(), "t");
  const { err, errors } = await after(r.features);
  check(`example: ${ex.name}`, !err && r.features.length > 0, errors.join("; "));
}

// The plate: 120 × 80 × 5 less 12 holes Ø6.
{
  const r = runScript(EXAMPLES[0].code, ctx(), "p");
  await after(r.features);
  const plate = r.features.find((f) => f.type === "extrude")!.id;
  check("plate volume", near(vol(plate), 120 * 80 * 5 - 12 * Math.PI * 9 * 5, 1), vol(plate));
  check("print", r.log[0] === `made ${plate}`, r.log);
}
// The staircase: one body of 8 × 250 × 900 × 175 (each step full height from its level) → union of 8 blocks.
{
  const r = runScript(EXAMPLES[1].code, ctx(), "s");
  await after(r.features);
  const first = r.features.find((f) => f.type === "extrude")!.id;
  check("staircase one body", bodies().size === 1 && near(vol(first), 36 * 250 * 900 * 175, 10), `${bodies().size} ${vol(first)}`);
}
// Copies, patterns, cut, move.
{
  const code = `
const s = sketch("XY"); s.rect(0, 0, 10, 10);
const a = extrude(s, 10);
const c = copy(a, 20, 0, 0);
const row = pattern(a, 3, 40, [0, 1, 0]);
const h = sketch("XY", 10); h.circle(5, 5, 2);
extrude(h, -10, "cut", a);
move(c, 0, 0, 5);
print(row.length);
variable("w", 12);
print(value("w"));`;
  const r = runScript(code, ctx(), "c");
  const { err, errors } = await after(r.features);
  check("copies and patterns build", !err, errors.join("; "));
  const all = bodies();
  check("bodies: original, copy, two pattern copies", all.size === 4, [...all.keys()].join());
  const extr = r.features.filter((f) => f.type === "extrude")[0].id;
  check("the hole cut in the first", near(vol(extr), 1000 - Math.PI * 4 * 10, 0.5), vol(extr));
  const copyId = [...all.keys()].find((k) => k.startsWith("transform-sc-3:"))!;
  const bb = (all.get(copyId) as { boundingBox: { bounds: [number[], number[]] } }).boundingBox.bounds;
  check("the copy moved 20 across and 5 up", near(bb[0][0], 20, 1e-6) && near(bb[0][2], 5, 1e-6), bb);
  check("log and variable", r.log.join() === "2,12" && r.variables[0]?.name === "w" && r.variables[0].expr === "12", r.log);
}
// Errors say what is wrong.
const bad = (code: string, re: RegExp, what: string) => {
  try {
    runScript(code, ctx(), "e");
    check(what, false, "no error");
  } catch (e) {
    check(what, re.test(String(e)), String(e));
  }
};
bad(`extrude(sketch("XY"), 5)`, /no closed shape/, "an empty sketch");
bad(`const s = sketch("XY"); s.rect(0,0,1,1); extrude(s, 0)`, /by 0/, "extrude by 0");
bad(`move("nothing", 1)`, /No body "nothing"/, "an unknown body");
bad(`sketch("AB")`, /No plane/, "an unknown plane");
bad(`const s = sketch("XY"); s.circle(0, 0, -1)`, /radius/, "a negative radius");
bad(`this.x = 1`, /Cannot set|undefined/, "strict: no global this");
// A body known by its name.
{
  const c2 = { bodies: [{ id: "b1", name: "Plate" }], variables: [], values: {} };
  const r = runScript(`move("Plate", 1, 0, 0)`, c2, "n");
  check("a body by its name", (r.features[0] as { bodies: string[] }).bodies[0] === "b1");
}
done();
