// Run: npx tsx tests/offsetstep.test.ts
// Offset Face on the end of a hinge knuckle: a flat face between a round wall that goes on past it (the hollow the
// other leaf's knuckle turns in) and the knuckle's own round side, with a cone standing on it. Pushed in, nothing
// moved and nothing was said; and once it does move, the hollow's wall has to stay one face, or pushing that wall
// next is refused.
import { measureArea } from "replicad";
import type { Feature } from "../src/doc/types";
import { after, check, circle, done, extrude, rect, sketch, volume, XZ } from "./kit";

const leaf = (): Feature[] => {
  const plate = sketch("s1", XZ(0), [rect("r", -40, -2.5, 0, 5.5)]);
  const round = sketch("s2", XZ(0), [circle("c", 0, 5.5, 8)]);
  const hollow = sketch("s3", XZ(-15), [circle("h", 0, 5.5, 8)]);
  const pin = sketch("s4", XZ(-15), [circle("p", 0, 5.5, 4)]);
  return [plate, extrude("B", plate, 30), round, extrude("K", round, 15, "join", { target: "B" }), hollow, extrude("H", hollow, 15, "cut", { target: "B" }), pin, extrude("P", pin, 4, "join", { target: "B", draft: 35 })];
};
const push = (id: string, face: { center: number[]; normal: number[]; area: number }, distance: number): Feature => ({ id, name: id, type: "extrude", source: { kind: "face", face: { body: "B", ...face } }, distance, mode: "auto", target: "B", byDirection: true, separate: true }) as unknown as Feature;

const was = await after(leaf(), "B");
check("the leaf builds", !!was.body && !was.errors.length, was.errors);
const b0 = was.body!;
const v0 = volume(b0);
const end = b0.faces.find((f) => f.geomType === "PLANE" && Math.abs(Math.abs(f.normalAt().toTuple()[1]) - 1) < 1e-9 && Math.abs(f.center.toTuple()[1] + 15) < 1e-6 && f.clone().innerWires().length === 1)!;
check("the knuckle's end is there, the cone standing on it", !!end);
const area = measureArea(end);
const ref = (f: typeof end) => ({ center: f.center.toTuple() as number[], normal: f.normalAt().toTuple() as number[], area: measureArea(f) });

const got = await after([...leaf(), push("O1", ref(end), -0.3)], "B");
const b1 = got.body!;
const took = v0 - volume(b1);
check("pushed in 0.3: it moves", !got.errors.length && took > area * 0.3 * 0.9 && took <= area * 0.3 * (1 + 1e-6), [got.errors, took, area * 0.3]);
check("…one solid, and the hollow's wall still one face", b1.faces.filter((f) => f.geomType === "CYLINDRE").length === b0.faces.filter((f) => f.geomType === "CYLINDRE").length && b1.faces.length <= b0.faces.length + 1, [b0.faces.length, b1.faces.length]);
check("…no ledge left round the cone's foot", !b1.faces.some((f) => f.geomType === "PLANE" && measureArea(f) < 1), b1.faces.map((f) => measureArea(f).toFixed(2)));

// The hollow's wall next, 0.3 wider: the clearance a printed hinge needs.
const wall = b1.faces.find((f) => f.geomType === "CYLINDRE" && f.center.toTuple()[1] < -15)!;
const both = await after([...leaf(), push("O1", ref(end), -0.3), push("O2", ref(wall), -0.3)], "B");
check("then the hollow's wall pushed 0.3: it moves too", !both.errors.length && !!both.body && volume(both.body) < volume(b1) - 1, [both.errors, both.body ? volume(b1) - volume(both.body) : null]);
done();
