// Run: npx tsx tests/offsetstep.test.ts
// Offset Face on the end of a hinge knuckle: a flat face between a round wall that goes on past it (the hollow the
// other leaf's knuckle turns in) and the knuckle's own round side, with a cone standing on it. Pushed in, nothing
// moved and nothing was said; and once it does move, the hollow's wall has to stay one face, or pushing that wall
// next is refused.
import { measureArea } from "replicad";
import type { Feature } from "../src/doc/types";
import { after, block, check, circle, done, extrude, rect, sketch, volume, XY, XZ } from "./kit";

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
// Pulled past where its sides meet: a block's top whose sides lean in (drafted 10 degrees, they meet in a ridge 65.06
// up from the top), a drafted post's end (a point 36.7 up). Refused in words, Offset Face and Move Face alike - the
// body stopped short in a ridge or a point, and nothing was said. Short of it, the volume of the taller frustum.
{
  const k = Math.tan((10 * Math.PI) / 180);
  const fr = (h: number) => 40 * 30 * h - k * 70 * h * h + (4 / 3) * k * k * h ** 3;
  const s = sketch("d", XY(), [rect("dr", 0, 0, 40, 30)]);
  const c = sketch("d", XY(), [circle("dc", 0, 0, 10)]);
  for (const [name, base, ends] of [["drafted block", [s, extrude("D", s, 20, "new", { draft: 10 })], [[60, fr(80)], [66, NaN], [100, NaN]]], ["drafted post", [c, extrude("D", c, 20, "new", { draft: 10 })], [[30, (Math.PI * 50 * (100 + 10 * (10 - 50 * k) + (10 - 50 * k) ** 2)) / 3], [40, NaN]]]] as const) {
    const top = (await after(base as Feature[], "D")).r.bodies[0].faces.find((f: any) => f.normal[2] > 0.999)!;
    const face = { body: "D", center: top.center, normal: top.normal, area: top.area };
    for (const [d, want] of ends as unknown as [number, number][]) {
      for (const step of [{ id: "O", name: "O", type: "extrude", source: { kind: "face", face }, distance: d, mode: "auto", target: "D" }, { id: "O", name: "O", type: "moveFace", face, translate: [0, 0, d] }]) {
        const a = await after([...(base as Feature[]), step as Feature], "D");
        const ok = Number.isNaN(want) ? /meet in a point/.test(a.errors.join()) : !a.errors.length && Math.abs(volume(a.body) - want) < want * 1e-6;
        check(`${name}'s top, ${step.type === "moveFace" ? "Move Face" : "Offset Face"} ${d}: ${Number.isNaN(want) ? "refused, its sides meet first" : "the taller frustum"}`, ok, [a.errors, volume(a.body), want]);
      }
    }
  }
}

// A short pin's end moved several times its own size (a 5 x 5 x 10 pin made 70 long): it was refused as if the faces
// round it did not enclose it.
{
  const s = sketch("p", XY(), [rect("pr", 0, 0, 5, 5)]);
  const base = [s, extrude("Pin", s, 10)];
  const fs = (await after(base, "Pin")).r.bodies[0].faces;
  for (const [n, t] of [[[0, 0, 1], [0, 0, 60]], [[1, 0, 0], [60, 0, 0]]] as [number[], [number, number, number]][]) {
    const f = fs.find((x: any) => Math.abs(x.normal[0] - n[0]) + Math.abs(x.normal[2] - n[2]) < 1e-9)!;
    const a = await after([...base, { id: "M", name: "M", type: "moveFace", face: { body: "Pin", center: f.center, normal: f.normal, area: f.area }, translate: t } as Feature], "Pin");
    check(`a 5 x 5 x 10 pin's face moved ${t.join(" ")}: the pin that much longer`, !a.errors.length && Math.abs(volume(a.body) - 250 - 60 * f.area) < 1e-6, [a.errors, volume(a.body)]);
  }
}
{
  // Offset Face cutting in as deep as the body is thick, or deeper: refused in words (the body was taken away, no
  // word said). Just short of it: built.
  const top = { center: [5, 5, 10], normal: [0, 0, 1], area: 100 };
  const cut = (d: number, mode = "auto"): Feature => ({ id: "O", name: "O", type: "extrude", source: { kind: "face", face: { body: "T", ...top } }, distance: d, mode, target: "T", byDirection: true, separate: true }) as unknown as Feature;
  for (const [d, mode] of [[-10, "auto"], [-14, "auto"], [10, "cut"]] as const) {
    const r = await after([...block("T", 10, 10, 10), cut(d, mode)], "T");
    check(`a 10 mm block's top offset ${mode === "cut" ? "(Cut) " : ""}${d}: refused in words, the block kept`, r.errors.length === 1 && /as deep as the body is thick/.test(r.errors[0]) && !!r.body && Math.abs(volume(r.body) - 1000) < 1e-6, r.errors);
  }
  const ok = await after([...block("T", 10, 10, 10), cut(-9.5)], "T");
  check("...offset -9.5: a 0.5 mm slab left", !ok.errors.length && !!ok.body && Math.abs(volume(ok.body) - 50) < 1e-6, [ok.errors, ok.body && volume(ok.body)]);
}
done();
