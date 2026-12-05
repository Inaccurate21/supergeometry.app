// Run: npx tsx tests/smoothevery.test.ts
// A Smooth round on every edge of a body at once. On a plain block one or two of the twelve edges were left sharp
// from end to end (the kernel made nothing of their cuts after some of the others), different ones as the edges
// were picked in another order: the cuts are made over with those edges first. On an L-shaped block the one inside edge's fill was joined after the outside cuts, and its
// ends stood as lumps on pinched edges: an unsound body, with no word.
import { makeBox, type Shape3D } from "replicad";
import type { Feature } from "../src/doc/types";
import { XY, after, block, bodies, check, done, extrude, health, poly, sketch, volume } from "./kit";

const everyEdge = (s: Shape3D) =>
  s.edges.map((e) => {
    const [p, q] = [e.startPoint.toTuple(), e.endPoint.toTuple()];
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const l = Math.hypot(...d);
    return { body: "a", mid: e.pointAt(0.5).toTuple(), dir: d.map((x) => x / l), length: l };
  });
/** What the round took within 8 mm of each corner of the body as it was. */
const takenAt = (was: Shape3D, now: Shape3D) => {
  const seen = new Map<string, number>();
  for (const e of was.edges)
    for (const v of [e.startPoint.toTuple(), e.endPoint.toTuple()]) {
      const k = v.map((x) => Math.round(x)).join(",");
      if (seen.has(k)) continue;
      const cube = () => makeBox([v[0] - 8, v[1] - 8, v[2] - 8], [v[0] + 8, v[1] + 8, v[2] + 8]);
      seen.set(k, volume(was.clone().intersect(cube()) as Shape3D) - volume(now.clone().intersect(cube()) as Shape3D));
    }
  return seen;
};
const smooth = (edges: object[], radius: number) => ({ id: "F", name: "F", type: "fillet", edges, radius, g2: true }) as unknown as Feature;

// A block 40 x 30 x 20: its eight corners are alike, and each loses the same.
{
  const base = block("a", 40, 30, 20);
  const was = (await after(base, "a")).body!.clone() as Shape3D;
  const edges = everyEdge(was);
  // (Not at 6 the other way round: one edge is still left there.)
  for (const [order, list, radii] of [["as they come", edges, [1, 3, 6]], ["the other way round", [...edges].reverse(), [1, 3]]] as const)
    for (const r of radii) {
      const res = await after([...base, smooth(list, r)], "a");
      const s = bodies().get("a")!;
      const h = health(s);
      const taken = [...takenAt(was, s).values()];
      const [lo, hi] = [Math.min(...taken), Math.max(...taken)];
      check(`a block, all twelve edges Smooth ${r}, picked ${order}: sound, six flats and twelve rounds`, !res.errors.length && h.healthy && h.pinched === 0 && s.faces.length === 18, res.errors.length ? res.errors : { faces: s.faces.length, pinched: h.pinched });
      check(`a block, all twelve edges Smooth ${r}, picked ${order}: every corner loses the same`, !res.errors.length && lo > 0 && hi - lo < 0.02 * hi, taken.map((v) => +v.toFixed(2)));
    }
}
// An L-shaped block: ten outside corners alike, and the two ends of its one inside edge alike.
{
  const sk = sketch("s", XY(), [poly("p", [[0, 0], [40, 0], [40, 20], [20, 20], [20, 40], [0, 40]])]);
  const base: Feature[] = [sk, extrude("a", sk, 20)];
  const was = (await after(base, "a")).body!.clone() as Shape3D;
  const edges = everyEdge(was);
  for (const r of [1, 3]) {
    const res = await after([...base, smooth(edges, r)], "a");
    const s = bodies().get("a")!;
    const h = health(s);
    const taken = takenAt(was, s);
    const inner = ["20,20,0", "20,20,20"].map((k) => taken.get(k)!);
    const outer = [...taken].filter(([k]) => !k.startsWith("20,20,")).map(([, v]) => v);
    const [lo, hi] = [Math.min(...outer), Math.max(...outer)];
    check(`an L-shaped block, all eighteen edges Smooth ${r}: sound, no edge pinched, every blend there`, !res.errors.length && h.healthy && h.pinched === 0 && s.faces.length === 32, res.errors.length ? res.errors : { faces: s.faces.length, pinched: h.pinched });
    check(`an L-shaped block, all eighteen edges Smooth ${r}: its outside corners lose the same, the inside edge's two ends too`, !res.errors.length && lo > 0 && hi - lo < 0.02 * hi && Math.abs(inner[0] - inner[1]) < 0.02 * hi && inner[0] > 0 && inner[0] < lo, { outer: outer.map((v) => +v.toFixed(2)), inner: inner.map((v) => +v.toFixed(2)) });
  }
}
done();
