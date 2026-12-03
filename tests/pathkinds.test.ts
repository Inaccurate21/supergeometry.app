// Run: npx tsx tests/pathkinds.test.ts
// A formula in an extrude's Draft (an angle) or a Scale (a multiple: Scale Edge, a sweep's end size) was worked out
// again as a length: in an inch project "a" (3) became a 76.2 degree draft, "k" (2) a 50.8 times scale, and a draft
// written "3 deg" could not be worked out.
import { check, done } from "./kit";
import { resolveDoc } from "../src/doc/params";
import { emptyDoc, type Feature, type ProjectDoc } from "../src/doc/types";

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
done();
