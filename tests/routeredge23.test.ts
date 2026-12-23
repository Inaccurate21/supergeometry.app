// Run: npx tsx tests/routeredge23.test.ts
//
// Router Edge (etap 23): the bit taken round the whole outline the first edge is on - outside corners turned round
// (the cut carried past them, into the air), inside corners mitred (the two cuts meet on the corner's bisector, not
// one running on into the body), and along curved edges other than a whole circle (an arc in the outline).
import { makeBox } from "replicad";
import { after, bodies, check, done, health, near, poly, sketch, volume, XY, extrude } from "./kit";
import { regenerate } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";

// (Inside: a tiny cube there shares volume with the body - the body may be a compound, whose distance to a point
// is to its faces even inside.)
const inside = (id: string, p: [number, number, number]) => {
  const c = makeBox([p[0] - 0.01, p[1] - 0.01, p[2] - 0.01], [p[0] + 0.01, p[1] + 0.01, p[2] + 0.01]);
  return volume((bodies().get(id) as any).intersect(c)) > 4e-6;
};
const plate = (pts: [number, number][], ents?: object[]) => {
  const es = ents ?? [poly("p", pts)];
  const s = sketch("s", XY(), es as never);
  return [s, extrude("B", s, 20)];
};
const edgesOf = async (fs: Feature[]) => (await regenerate(fs)).bodies[0].edges as { type: string; mid: number[]; dir: number[]; length: number }[];
const ref = (e: { mid: number[]; dir: number[]; length: number }) => ({ body: "B", mid: e.mid, dir: e.dir, length: e.length });
const router = (edges: object[], extra: object = {}): Feature => ({ id: "R", name: "R", type: "routerEdge", edges, kind: "roundover", size: 5, ...extra }) as unknown as Feature;

{
  // A 100 × 60 × 20 box: round the whole top outline from one edge = the four top edges picked one by one.
  const box = plate([[0, 0], [100, 0], [100, 60], [0, 60]]);
  const es = await edgesOf(box);
  const top = es.filter((e) => e.type === "LINE" && Math.abs(e.mid[2] - 20) < 1e-6);
  const front = top.find((e) => Math.abs(e.mid[1]) < 1e-6)!;
  const a = await after([...box, router([ref(front)], { around: true })], "B");
  const va = volume(bodies().get("B"));
  const b = await after([...box, router(top.map(ref))], "B");
  const vb = volume(bodies().get("B"));
  check("a box: round the whole outline from one edge, the same as its four top edges picked", !a.err && !b.err && top.length === 4 && near(va, vb, 0.5) && va < 120000 - 1500, [a.err, b.err, va, vb]);
  check("…its note: 4 edges", /Round the whole outline: 4 edges/.test(JSON.stringify(a.r.notes)), JSON.stringify(a.r.notes));
}
{
  // An L: the inside corner at (20, 20). Round the whole outline: 6 edges, the inside corner mitred.
  const L = plate([[0, 0], [40, 0], [40, 20], [20, 20], [20, 40], [0, 40]]);
  const es = await edgesOf(L);
  const first = es.find((e) => e.type === "LINE" && Math.abs(e.mid[2] - 20) < 1e-6 && Math.abs(e.mid[1]) < 1e-6)!;
  const r = await after([...L, router([ref(first)], { around: true, size: 3 })], "B");
  const h = health(bodies().get("B") as never);
  check("an L: built, one sound solid", !r.err && h.solids === 1 && h.valid, [r.err, h]);
  check("…its note: 6 edges, 1 inside corner mitred", /6 edges, 1 inside corner\(s\) mitred/.test(JSON.stringify(r.r.notes)), JSON.stringify(r.r.notes));
  // 1 from the wall y = 20, along it: rounded off. 1 from that wall's line but past the corner (x 15): left - running
  // on would have cut it.
  check("…along the wall: rounded off", !inside("B", [30, 19, 19.9]));
  check("…past the inside corner: left (mitred, not run on)", inside("B", [15, 19, 19.9]));
  check("…and the same on the other wall", !inside("B", [19, 30, 19.9]) && inside("B", [19, 15, 19.9]));
}
{
  // An outline with an arc: a 60 × 40 plate whose right end is a half circle (radius 20) - round it all.
  const ents = [
    { id: "l1", kind: "line", a: [0, 0], b: [60, 0] },
    { id: "a1", kind: "arc", a: [60, 0], m: [80, 20], b: [60, 40] },
    { id: "l2", kind: "line", a: [60, 40], b: [0, 40] },
    { id: "l3", kind: "line", a: [0, 40], b: [0, 0] },
  ];
  const D = plate([], ents);
  const r0 = await regenerate(D);
  const es = r0.bodies[0]?.edges ?? [];
  const arc = es.find((e: any) => e.type === "CIRCLE" && Math.abs(e.mid[2] - 20) < 1e-6);
  check("the plate with a round end built (an arc edge on top)", !r0.errors.length && !!arc, [r0.errors.map((e) => e.message), es.map((e: any) => e.type)]);
  if (arc) {
    const v0 = volume(bodies().get("B"));
    const one = await after([...D, router([ref(arc)], { size: 4 })], "B");
    const v1 = volume(bodies().get("B"));
    // The arc alone: the profile carried round half a circle - Pappus: area × the path of its centroid.
    const A = 16 * (1 - Math.PI / 4);
    const cx = (4 * (10 - 3 * Math.PI)) / (12 - 3 * Math.PI);
    check("the arc alone: the profile carried along it (area × its centroid's half-circle)", !one.err && near(v0 - v1, Math.PI * (20 - cx) * A, 1), [one.err, v0 - v1, Math.PI * (20 - cx) * A]);
    const all = await after([...D, router([ref(arc)], { size: 4, around: true })], "B");
    const h = health(bodies().get("B") as never);
    check("…round the whole outline with it: built, one sound solid, 4 edges", !all.err && h.solids === 1 && h.valid && /4 edges"/.test(JSON.stringify(all.r.notes)), [all.err, h, JSON.stringify(all.r.notes)]);
    check("…the straight sides rounded and the round end too", !inside("B", [30, 0.5, 19.9]) && !inside("B", [79.5, 20, 19.9]) && inside("B", [30, 20, 19.9]));
  }
}
done();
