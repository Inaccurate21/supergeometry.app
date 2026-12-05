// Run: npx tsx tests/smoothevery.test.ts
// A Smooth round on every edge of a body at once. On a plain block one or two of the twelve edges were left sharp
// from end to end (the kernel made nothing of their cuts after some of the others), different ones as the edges
// were picked in another order: the cuts are made over with those edges first. On an L-shaped block the one inside edge's fill was joined after the outside cuts, and its
// ends stood as lumps on pinched edges: an unsound body, with no word.
import { makeBox, type Shape3D } from "replicad";
import type { Feature } from "../src/doc/types";
import { XY, after, block, bodies, check, done, extrude, health, poly, rect, sketch, volume } from "./kit";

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
// A block with a square pocket, every edge Smooth: the pocket's floor corners are two inside edges meeting, with no
// outside edge there, so it is built. At 2 some outside cuts found nothing to cut after the fills, and the body was
// kept with five pinched edges and no word. Sound, or refused with a message.
{
  const pk = sketch("pk", XY(10), [rect("pr", 10, 10, 30, 30)]);
  const base: Feature[] = [...block("a", 40, 40, 20), pk, extrude("p", pk, 10, "cut", { target: "a" })];
  const was = (await after(base, "a")).body!.clone() as Shape3D;
  const edges = everyEdge(was);
  for (const r of [1, 1.5, 2, 2.5]) {
    const res = await after([...base, smooth(edges, r)], "a");
    const s = bodies().get("a")!;
    const h = health(s);
    const took = volume(was) - volume(s);
    check(`a pocketed block, all twenty-four edges Smooth ${r}: sound with no edge pinched, or refused`, res.errors.length ? took === 0 : h.healthy && h.pinched === 0 && took > 0, res.errors.length ? res.errors : { pinched: h.pinched, took });
    // (Refused at 1, once with only "the blend's cut did not come out".)
    check(`a pocketed block, all twenty-four edges Smooth ${r}: if refused, the message says what to try`, res.errors.every((m) => /try another size/.test(m)), res.errors);
    if (r !== 2 && r !== 1) check(`a pocketed block, all twenty-four edges Smooth ${r}: built`, !res.errors.length, res.errors);
  }
}
// A block with a slot open at one side, every edge Smooth: each edge is rounded, the slot's two upright edges at its
// mouth too. (At 2 those two stayed sharp from end to end, with no word.) Told at each edge's middle: a point just
// inside both its faces is taken away by its round.
{
  const sl = sketch("sl", XY(10), [rect("sr", 10, 20, 30, 40)]);
  const base: Feature[] = [...block("a", 40, 40, 20), sl, extrude("s", sl, 10, "cut", { target: "a" })];
  const was = (await after(base, "a")).body!.clone() as Shape3D;
  const edges = everyEdge(was);
  const solidAt = (b: Shape3D, p: number[]) => volume(b.clone().intersect(makeBox([p[0] - 0.005, p[1] - 0.005, p[2] - 0.005], [p[0] + 0.005, p[1] + 0.005, p[2] + 0.005])) as Shape3D) > 0.5e-6;
  for (const r of [1.5, 2, 3]) {
    const res = await after([...base, smooth(edges, r)], "a");
    const s = bodies().get("a")!;
    const sharp = edges.filter((e) => {
      const ax = e.dir.findIndex((x) => Math.abs(x) > 0.9);
      const [i, j] = [0, 1, 2].filter((k) => k !== ax);
      return [[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([a, b]) => {
        const p = [...e.mid];
        p[i] += a * 0.06 * r;
        p[j] += b * 0.06 * r;
        return solidAt(was, p) === solidAt(s, p);
      });
    });
    check(`a slotted block, all twenty-four edges Smooth ${r}: sound, every edge rounded`, !res.errors.length && health(s).healthy && !sharp.length, res.errors.length ? res.errors : sharp.map((e) => e.mid.map((x) => +x.toFixed(1)).join(",")));
  }
}
// A stepped block, every edge Smooth 3: one bottom edge and the step's inside edge came out sharp from end to end,
// with no word. Every edge rounded, or a note saying how many were left sharp.
{
  const st = sketch("st", XY(10), [rect("sr", 20, 0, 40, 40)]);
  const base: Feature[] = [...block("a", 40, 40, 20), st, extrude("s", st, 10, "cut", { target: "a" })];
  const was = (await after(base, "a")).body!.clone() as Shape3D;
  const edges = everyEdge(was);
  const solidAt = (b: Shape3D, p: number[]) => volume(b.clone().intersect(makeBox([p[0] - 0.005, p[1] - 0.005, p[2] - 0.005], [p[0] + 0.005, p[1] + 0.005, p[2] + 0.005])) as Shape3D) > 0.5e-6;
  for (const r of [1, 3]) {
    const res = await after([...base, smooth(edges, r)], "a");
    const s = bodies().get("a")!;
    const sharp = edges.filter((e) => {
      const ax = e.dir.findIndex((x) => Math.abs(x) > 0.9);
      const [i, j] = [0, 1, 2].filter((k) => k !== ax);
      return [[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([a, b]) => {
        const p = [...e.mid];
        p[i] += a * 0.06 * r;
        p[j] += b * 0.06 * r;
        return solidAt(was, p) === solidAt(s, p);
      });
    });
    const note = res.r.notes.find((n) => n.featureId === "F")?.message ?? "";
    const told = new RegExp(`^${sharp.length === 1 ? "One of the edges was" : `${sharp.length} of the edges were`} left sharp`).test(note);
    check(`a stepped block, all eighteen edges Smooth ${r}: sound, and every edge rounded or the ones left sharp told`, !res.errors.length && health(s).healthy && (sharp.length ? told : !note), { sharp: sharp.map((e) => e.mid.map((x) => +x.toFixed(1)).join(",")), note, errors: res.errors });
  }
}
done();
