// Run: npx tsx tests/pathkinds.test.ts
// A formula in an extrude's Draft (an angle) or a Scale (a multiple: Scale Edge, a sweep's end size) was worked out
// again as a length: in an inch project "a" (3) became a 76.2 degree draft, "k" (2) a 50.8 times scale, and a draft
// written "3 deg" could not be worked out.
import { check, done, near } from "./kit";
import { kindOfPath, resolveDoc } from "../src/doc/params";
import { keepSizes } from "../src/doc/unitChange";
import { emptyDoc, type Feature, type ProjectDoc, type Units } from "../src/doc/types";

for (const units of ["mm", "in"] as const) {
  const doc: ProjectDoc = {
    ...emptyDoc(),
    units,
    variables: [
      { name: "a", expr: "3" },
      { name: "ad", expr: "3 deg" },
      { name: "k", expr: "2" },
    ],
    features: [
      { id: "e1", name: "Extrude 01", type: "extrude", source: { kind: "profile", sketch: "s", regions: [] }, distance: 10, mode: "new", draft: 0, exprs: { draft: "a" } },
      { id: "e2", name: "Extrude 02", type: "extrude", source: { kind: "profile", sketch: "s", regions: [] }, distance: 10, mode: "new", draft: 0, exprs: { draft: "ad" } },
      { id: "m1", name: "Scale Edge 01", type: "moveFace", translate: [0, 0, 0], scale: 1, exprs: { scale: "k" } },
    ] as unknown as Feature[],
  };
  const problems = resolveDoc(doc);
  const f = doc.features as unknown as { draft?: number; scale?: number }[];
  check(`${units}: a draft of "a" is 3 degrees, of "3 deg" 3 degrees; a scale of "k" is 2`, !problems.length && f[0].draft === 3 && f[1].draft === 3 && f[2].scale === 2, { problems, d1: f[0].draft, d2: f[1].draft, k: f[2].scale });
}

// A formula in a Boss's Ribs is how many: "n" (4) was 101.6 ribs in an inch project (40 in cm, 4000 in m), and the
// kernel made 8. Its rib thickness and length stay lengths.
check("ribs is a count, rib thickness and length are lengths", kindOfPath("ribs") === "number" && kindOfPath("features.3.ribs") === "number" && kindOfPath("ribThickness") === "length" && kindOfPath("ribReach") === "length" && kindOfPath("ribAngle") === "angle");
const boss = (units: Units, n: string): ProjectDoc => ({
  ...emptyDoc(),
  units,
  variables: [
    { name: "n", expr: n },
    { name: "t", expr: "1.2 mm" },
    { name: "w", expr: "n * 2 mm" },
  ],
  features: [{ id: "b1", name: "Boss 01", type: "boss", ribs: 0, ribThickness: 1, ribReach: 1, exprs: { ribs: "n", ribThickness: "t", ribReach: "w" } }] as unknown as Feature[],
});
type Ribs = { ribs: number; ribThickness: number; ribReach: number };
for (const units of ["mm", "cm", "m", "in", "ft"] as const) {
  const doc = boss(units, "4");
  const problems = resolveDoc(doc);
  const b = doc.features[0] as unknown as Ribs;
  check(`${units}: ribs of "n" (4) are 4, 1.2 mm thick, 8 mm long`, !problems.length && b.ribs === 4 && near(b.ribThickness, 1.2) && near(b.ribReach, 8), { problems, ...b });
}
// The project's unit changed: the count stays as it is, and still comes to 4.
for (const to of ["cm", "in", "ft"] as const) {
  const doc = boss("mm", "4");
  resolveDoc(doc);
  keepSizes(doc, "mm", to);
  doc.units = to;
  const problems = resolveDoc(doc);
  const b = doc.features[0] as unknown as Ribs;
  check(`mm to ${to}: n is still "4", ribs 4`, !problems.length && doc.variables[0].expr === "4" && b.ribs === 4 && near(b.ribThickness, 1.2) && near(b.ribReach, 8), { problems, n: doc.variables[0].expr, ...b });
}
// One saved after an earlier change of unit, where n was written "4 mm" to keep it 4: still 4.
{
  const doc = boss("in", "4 mm");
  const problems = resolveDoc(doc);
  check(`in: ribs of "4 mm" are still 4`, !problems.length && (doc.features[0] as unknown as Ribs).ribs === 4, { problems, ribs: (doc.features[0] as unknown as Ribs).ribs });
}
done();
