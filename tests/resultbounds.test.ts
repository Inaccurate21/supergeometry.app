// Run: npx tsx tests/resultbounds.test.ts
//
// A join, a cut and an intersect are held to a volume they can have: a union is at least the bigger of the two and
// at most both together, a cut takes no more than its tool, what is in both is no more than the smaller. A result
// outside that is not kept. Here: the test itself on two boxes (10 x 10 x 10, and 5 x 5 x 5 standing 2 x 2 into
// its corner), and the tools that go through it on steps made now.
import "./clock";
import { after, bodies, check, done, extrude, near, rect, sketch, volume, XY } from "./kit";
import { debugVolumeFits } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";
import type { Shape3D } from "replicad";
import { readFileSync } from "node:fs";
import { primitiveCage } from "../src/freeform/cage";

const sa = sketch("sa", XY(0), [rect("ra", 0, 0, 10, 10)]);
const sb = sketch("sb", XY(0), [rect("rb", 8, 8, 13, 13)]);
const base: Feature[] = [sa, extrude("A", sa, 10), sb, extrude("B", sb, 5)];
await after(base);
const A = bodies().get("A") as Shape3D;
const B = bodies().get("B") as Shape3D;
check("the two boxes: 1000 and 125", near(volume(A), 1000, 1e-6) && near(volume(B), 125, 1e-6), [volume(A), volume(B)]);
const joined = A.fuse(B) as Shape3D;
const cut = A.cut(B) as Shape3D;
const both = A.intersect(B) as Shape3D;
check("their union, cut and common part: 1105, 980 and 20", near(volume(joined), 1105, 1e-6) && near(volume(cut), 980, 1e-6) && near(volume(both), 20, 1e-6), [volume(joined), volume(cut), volume(both)]);

check("a union: the real one fits", debugVolumeFits("fuse", A, B, joined));
check("a union: the small box alone does not (less than the bigger of the two)", !debugVolumeFits("fuse", A, B, B));
check("a union: the cut does fit by its volume alone (980: within the bigger one less a part of the smaller)", debugVolumeFits("fuse", A, B, cut));
check("a cut: the real one fits", debugVolumeFits("cut", A, B, cut));
check("a cut: the small box alone does not (more taken than the tool holds)", !debugVolumeFits("cut", A, B, B));
check("a cut: the union does not (more than there was)", !debugVolumeFits("cut", A, B, joined));
check("what is in both: the real one fits", debugVolumeFits("common", A, B, both));
check("what is in both: the big box does not (more than the smaller of the two)", !debugVolumeFits("common", A, B, A));
check("what is in both: the union does not", !debugVolumeFits("common", A, B, joined));
check("what is in both: the small box whole does fit (125: no more than the smaller)", debugVolumeFits("common", A, B, B));

// The tools that are held to it, on steps made now: they build as before.
const bool = (op: "union" | "intersect" | "subtract"): Feature => ({ id: "bo", name: "bo", type: "boolean", op, target: "A", tools: ["B"] }) as Feature;
for (const [op, want] of [["union", 1105], ["intersect", 20], ["subtract", 980]] as const) {
  const x = await after([...base, bool(op)], "A");
  check(`Combine, ${op}: no error, ${want}`, !x.errors.length && near(volume(x.body), want, 1e-6), [x.errors, volume(x.body)]);
}
{
  const sc = sketch("sc", XY(0), [rect("rc", 6, 6, 12, 12)]);
  const x = await after([sa, extrude("A", sa, 10), sc, extrude("C", sc, 4, "intersect", { target: "A" })], "A");
  check("an extrude set to Intersect: no error, what is in both (4 x 4 x 4)", !x.errors.length && near(volume(x.body), 64, 1e-6), [x.errors, volume(x.body)]);
}

// A Union or an Intersect that is refused for what the bodies are (one apart from the rest, nothing in all of them
// at once): said as soon as the steps made in the old way would say it. Each join was made a second time first, the
// same again, and a refused Intersect with a threaded body took 50 s, not 25.
{
  const ff = (id: string, kind: "sphere" | "box", at: [number, number, number]): Feature => ({ id, name: id, type: "freeform", cage: primitiveCage(kind, at) }) as Feature;
  const sc = sketch("sc", XY(0), [rect("rc", 200, 0, 205, 5)]);
  const curved = [ff("F", "sphere", [0, 0, 0]), ff("G", "box", [10, 0, 0]), ff("H", "sphere", [8, 8, 8]), sc, extrude("C", sc, 5)];
  await after(curved);
  let n = 0;
  const time = async (op: "union" | "intersect", gen: number) => {
    const t0 = performance.now();
    const x = await after([...curved, { id: `bo${n++}`, name: "bo", type: "boolean", op, target: "F", tools: ["G", "H", "C"], gen } as Feature]);
    return { ms: performance.now() - t0, err: x.err ?? "" };
  };
  for (const op of ["union", "intersect"] as const) {
    const old: number[] = [], now: number[] = [];
    let said = "", said3 = "";
    for (let k = 0; k < 3; k++) {
      const a = await time(op, 2);
      const b = await time(op, 3);
      old.push(a.ms);
      now.push(b.ms);
      [said, said3] = [a.err, b.err];
    }
    check(`a refused ${op} of curved bodies, one of them out of reach: refused as before, with the same words`, !!said && said === said3, [said, said3]);
    check(`  and in about the time it took before (not twice it)`, Math.min(...now) < 1.4 * Math.min(...old), [old.map(Math.round), now.map(Math.round)]);
  }
}

// A fan built by hand, its last extrude made 1 longer: the plain join of the hub and a pin comes back as the pin
// alone. It was kept, and the steps after it failed; now the join is made the tolerant way, and the fan builds.
{
  const fan = JSON.parse(readFileSync(new URL("./fixtures/fan-hand.json", import.meta.url), "utf8")).features as Feature[];
  const k = fan.map((f) => f.type).lastIndexOf("extrude");
  const longer = structuredClone(fan);
  (longer[k] as { distance: number }).distance += 1;
  const x = await after(longer);
  check("the fan with its last extrude 1 longer: every step builds", !x.errors.length, x.errors.slice(0, 3));
  check("  and its bodies are the five there were", bodies().size === 5, bodies().size);
}
done();
