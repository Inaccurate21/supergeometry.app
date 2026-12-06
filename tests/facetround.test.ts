// Run: npx tsx tests/facetround.test.ts
// A faceted body - a block with two of its corners moved, so its sides fold along their diagonals, some outwards
// and some inwards, and five or six edges meet in a corner - with every edge rounded at once. The kernel builds no
// corner where that many edges meet; the whole body is rounded as a ball rolling over it leaves it.
import type { Shape3D } from "replicad";
import type { Feature } from "../src/doc/types";
import { XY, after, block, bodies, check, done, extrude, health, poly, sketch, volume } from "./kit";

const base: Feature[] = [
  ...block("a", 80, 60, 50),
  { id: "m1", name: "m1", type: "moveFace", vertex: { body: "a", at: [80, 60, 50] }, translate: [-26, -18, 0] } as unknown as Feature,
  { id: "m2", name: "m2", type: "moveFace", vertex: { body: "a", at: [0, 0, 50] }, translate: [0, 0, 14] } as unknown as Feature,
];
/** The corner along an edge, in degrees, and whether it folds inwards. */
const corners = (s: Shape3D) =>
  s.edges.map((e) => {
    const two = s.faces.filter((f) => f.edges.some((x) => x.isSame(e)));
    if (two.length !== 2) return { deg: 180, inward: false };
    const m = e.pointAt(0.5);
    const [p, q] = two.map((f) => f.normalAt(m).toTuple());
    const c = two[1].center.toTuple();
    const a = two[0].center.toTuple();
    const deg = (Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))) * 180) / Math.PI;
    return { deg, inward: (c[0] - a[0]) * p[0] + (c[1] - a[1]) * p[1] + (c[2] - a[2]) * p[2] > 1e-6 };
  });
const made = await after(base, "a");
check("the faceted block: one sound body, flat faces only", !made.errors.length && !!made.body && health(made.body).healthy && made.body.faces.every((f) => f.geomType === "PLANE"), made.errors);
const body = made.body!;
const folds = corners(body);
const ends = new Map<string, number>();
for (const e of body.edges) for (const p of [e.startPoint, e.endPoint]) { const k = p.toTuple().map((x) => Math.round(x * 100)).join(","); ends.set(k, (ends.get(k) ?? 0) + 1); }
check("it has inward folds and a corner of five edges or more", folds.some((x) => x.inward && x.deg > 3) && Math.max(...ends.values()) >= 5, { inward: folds.filter((x) => x.inward).length, most: Math.max(...ends.values()) });
const edges = body.edges.map((e) => {
  const [p, q] = [e.startPoint.toTuple(), e.endPoint.toTuple()];
  const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  const l = Math.hypot(...d);
  return { body: "a", mid: e.pointAt(0.5).toTuple(), dir: d.map((x) => x / l), length: l };
});
for (const r of [2, 4, 7]) {
  const res = await after([...base, { id: "F", name: "F", type: "fillet", edges, radius: r } as unknown as Feature], "a");
  const s = bodies().get("a")!;
  const h = health(s);
  check(`every edge rounded ${r}: a sound body`, !res.errors.length && h.healthy && h.pinched === 0, res.errors.length ? res.errors : h);
  const sharp = corners(s).filter((x) => x.deg > 1 && x.deg < 179).length;
  check(`every edge rounded ${r}: no sharp edge left, with rounds and ball corners`, sharp === 0 && ["CYLINDRE", "SPHERE"].every((k) => s.faces.some((f) => f.geomType === k)), { sharp, kinds: [...new Set(s.faces.map((f) => f.geomType))] });
  // Rounds take from outside corners and add in the inward folds: close to the body, and inside its box.
  const [v0, v1] = [volume(body), volume(s)];
  const [b0, b1] = [body.boundingBox.bounds, s.boundingBox.bounds];
  const inBox = [0, 1, 2].every((i) => b1[0][i] > b0[0][i] - 1e-3 && b1[1][i] < b0[1][i] + 1e-3);
  check(`every edge rounded ${r}: nothing sticks out, and it took a little`, inBox && v1 < v0 && v1 > v0 * 0.9, { v0, v1, inBox });
}
// A plain block, every edge: still the kernel's own round.
const plain = await after([...block("b", 40, 30, 20), { id: "G", name: "G", type: "fillet", edges: [0, 1, 2].flatMap((ax) => [0, 1].flatMap((u) => [0, 1].map((v) => { const size = [40, 30, 20]; const mid = [0, 0, 0]; mid[ax] = size[ax] / 2; mid[(ax + 1) % 3] = u * size[(ax + 1) % 3]; mid[(ax + 2) % 3] = v * size[(ax + 2) % 3]; const dir = [0, 0, 0]; dir[ax] = 1; return { body: "b", mid, dir, length: size[ax] }; }))), radius: 3 } as unknown as Feature], "b");
check("a plain block, every edge rounded 3: sound, with no note", !plain.errors.length && health(bodies().get("b")!).healthy && !(plain.r.warnings ?? []).length, { errors: plain.errors, notes: plain.r.warnings });
// A part thinner than twice the radius: an L-shaped body 20 thick with a leg 4 thick, two corners of the leg's end
// moved so its faces are triangles. Rounded whole at 2.5, the leg came to nothing as its faces were moved in and
// was left out without a word - the body one sound piece, 18 mm shorter. The leg stays, or the round is refused.
{
  const s = sketch("ls", XY(0), [poly("lp", [[0, 0], [40, 0], [40, 4], [20, 4], [20, 40], [0, 40]])]);
  const leg: Feature[] = [
    s,
    extrude("l", s, 20),
    { id: "n1", name: "n1", type: "moveFace", vertex: { body: "l", at: [40, 4, 20] }, translate: [-4, 0, -3] } as unknown as Feature,
    { id: "n2", name: "n2", type: "moveFace", vertex: { body: "l", at: [40, 0, 0] }, translate: [-4, 0, 3] } as unknown as Feature,
  ];
  const was = (await after(leg, "l")).body!;
  check("the L with a thin leg: one sound body, flat faces only", health(was).healthy && was.faces.every((f) => f.geomType === "PLANE"), health(was));
  const v0 = volume(was);
  const all = was.edges.map((e) => {
    const [p, q] = [e.startPoint.toTuple(), e.endPoint.toTuple()];
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const l = Math.hypot(...d);
    return { body: "l", mid: e.pointAt(0.5).toTuple(), dir: d.map((x) => x / l), length: l };
  });
  for (const r of [1, 1.9, 2.5, 3.5]) {
    const res = await after([...leg, { id: "F", name: "F", type: "fillet", edges: all, radius: r } as unknown as Feature], "l");
    const b = bodies().get("l")!;
    const h = health(b);
    const x1 = b.boundingBox.bounds[1][0];
    const took = v0 - volume(b);
    // (The leg is 20 x 4 x 20: gone, 1600 mm3 and the box 18 shorter.)
    check(`a 4 mm leg, every edge rounded ${r}: the leg is still there, or the round is refused`, res.errors.length ? took === 0 : h.healthy && x1 > 36 && took > 0 && took < 1000, res.errors.length ? res.errors : { x1, took });
    if (r < 2) check(`a 4 mm leg, every edge rounded ${r}: built (it fits)`, !res.errors.length, res.errors);
  }
}
done();
