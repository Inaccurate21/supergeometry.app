// Run: npx tsx tests/mouldcheck.test.ts
//
// Moulding check (etap 23): on parts the engine makes and meshes, their walls measured as the view's wall analysis
// does - a 60 × 40 × 2 plate with a rib on it: its nominal wall 2 (most of its skin); a rib 1 thick (half the wall)
// fine, one 1.5 thick (75%) marked as a rib too thick, a 6 mm block on it marked thick; the upright faces marked as
// having no draft along +Z, none with the draft asked 0; a face leaning 3° passes a 1° draft.
import { after, block, check, done, extrude, near, rect, sketch, XY, XZ, poly } from "./kit";
import { bodies } from "./kit";
import { mouldCheck } from "../src/production/mouldCheck";
import type { Feature } from "../src/doc/types";

const meshOf = (id: string) => {
  const m = (bodies().get(id) as any).mesh({ tolerance: 0.05, angularTolerance: 0.2 });
  // (Split per triangle, as the view's flat-shaded mesh: each corner its face's normal.)
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  for (let t = 0; t < m.triangles.length; t += 3) {
    const p = [0, 1, 2].map((k) => m.vertices.slice(3 * m.triangles[t + k], 3 * m.triangles[t + k] + 3));
    const u = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]];
    const v = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const L = Math.hypot(n[0], n[1], n[2]) || 1;
    for (const q of p) {
      indices.push(positions.length / 3);
      positions.push(...q);
      normals.push(n[0] / L, n[1] / L, n[2] / L);
    }
  }
  return { positions, normals, indices };
};
const checkOf = (id: string, o = {}) => {
  const m = meshOf(id);
  return mouldCheck(m, o);
};
const ribbed = (t: number, extra: Feature[] = []) => {
  const s = sketch("R-s", XY(2), [rect("R-r", 10, 20 - t / 2, 50, 20 + t / 2)]);
  return [...block("P", 60, 40, 2), s, extrude("R", s, 10, "join", { target: "P" }), ...extra];
};

{
  const r = await after(ribbed(1), "P");
  const c = checkOf("P");
  check("plate with a 1 mm rib: built", !r.err, r.err);
  check("…its nominal wall 2 (most of its skin)", c.wall !== null && near(c.wall, 2, 0.05), c.wall);
  check("…a rib half the wall: nothing thick, thin or a rib too thick", c.thick < 1 && c.thin < 1 && c.rib < 1, [c.thick, c.thin, c.rib]);
  // Upright faces: the plate's rim (200 × 2) and the rib's sides and ends (2 × 40 × 10 + 2 × 1 × 10).
  check("…its upright faces have no draft along +Z", near(c.noDraft, 200 * 2 + 2 * 40 * 10 + 2 * 10, 2), c.noDraft);
  check("…none with no draft asked", checkOf("P", { draft: 0 }).noDraft === 0);
}
{
  await after(ribbed(1.5), "P");
  const c = checkOf("P");
  // (The rib's sides: 40 × 10 each, its top 40 × 1.5.)
  check("a 1.5 mm rib (75% of the wall): marked as a rib too thick (its sides and top)", c.rib > 2 * 40 * 10 * 0.8, c.rib);
}
{
  const s = sketch("B-s", XY(2), [rect("B-r", 5, 5, 25, 25)]);
  await after([...block("P", 60, 40, 2), s, extrude("B", s, 6, "join", { target: "P" })], "P");
  const c = checkOf("P");
  check("a 20 × 20 block 6 high on the plate (8 thick there): marked thick", c.thick > 300, [c.thick, c.wall]);
}
{
  // A wedge's side leaning 3° from upright: no draft fault at 1°, one at 5°.
  const k = Math.tan((3 * Math.PI) / 180) * 20;
  const s = sketch("W-s", XZ(0), [poly("W-p", [[0, 0], [30, 0], [30 + k, 20], [0, 20]])]);
  await after([s, { id: "W", name: "W", type: "extrude", source: { kind: "profile", sketch: "W-s", regions: [] }, distance: -20, mode: "new" } as unknown as Feature].map((f, i) => (i ? { ...f, source: (extrude("W", s, -20) as any).source } : f)), "W");
  const leaning = (o: object) => {
    const c = checkOf("W", o);
    return c.noDraft;
  };
  // (Its other upright faces - three of them, 20 high - fail either way; the 3° one only at 5°.)
  const at1 = leaning({ draft: 1 });
  const at5 = leaning({ draft: 5 });
  check("a face leaning 3°: passes a 1° draft, fails a 5° one", at5 - at1 > 20 * 20 * 0.9, [at1, at5]);
}
done();
