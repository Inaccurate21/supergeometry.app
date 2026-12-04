// Run: npx tsx tests/joinedround.test.ts
// Two bevelled cubes joined face to face, every edge rounded at once: the groove where they meet is an inside
// corner, the edges running into its corners outside ones. All together, the corner where the two kinds meet came
// out as small flat steps. The outside ones are rounded first, then the groove on the body they left.
import type { Feature, Vec3 } from "../src/doc/types";
import { after, block, bodies, check, done, health, volume } from "./kit";

const S = 1200;
const cubeEdges = (body: string, x0: number) => {
  const out: object[] = [];
  for (let ax = 0; ax < 3; ax++)
    for (const u of [0, S])
      for (const v of [0, S]) {
        const mid: Vec3 = [0, 0, 0];
        mid[ax] = S / 2;
        mid[(ax + 1) % 3] = u;
        mid[(ax + 2) % 3] = v;
        mid[0] += x0;
        const dir: Vec3 = [0, 0, 0];
        dir[ax] = 1;
        out.push({ body, mid, dir, length: S });
      }
  return out;
};
const base: Feature[] = [
  ...block("a", S, S, S),
  ...block("b", S, S, S, [-S, 0, 0]),
  { id: "ca", name: "ca", type: "chamfer", edges: cubeEdges("a", 0), radius: 360 } as unknown as Feature,
  { id: "cb", name: "cb", type: "chamfer", edges: cubeEdges("b", -S), radius: 360 } as unknown as Feature,
  { id: "u", name: "u", type: "boolean", op: "union", target: "a", tools: ["b"], whole: [] } as unknown as Feature,
];
const joined = await after(base, "a");
check("two bevelled cubes joined: one sound body", !joined.errors.length && !!joined.body && health(joined.body).healthy, joined.errors);
const edges = joined.body!.edges.map((e) => {
  const [p, q] = [e.startPoint.toTuple(), e.endPoint.toTuple()];
  const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  const l = Math.hypot(...d);
  return { body: "a", mid: e.pointAt(0.5).toTuple(), dir: d.map((x) => x / l), length: l };
});
const seam = edges.filter((e) => Math.abs(e.mid[0]) < 1e-6).length;
check("the groove between them: four edges", seam === 4, `${seam} of ${edges.length}`);
for (const r of [48, 120]) {
  const res = await after([...base, { id: "F", name: "F", type: "fillet", edges, radius: r } as unknown as Feature], "a");
  const s = bodies().get("a")!;
  const notes = (res.r.warnings ?? []).map((w) => w.message);
  const small = s.faces.filter((f) => { const b = f.boundingBox.bounds; return Math.max(b[1][0] - b[0][0], b[1][1] - b[0][1], b[1][2] - b[0][2]) < r * 0.2; }).length;
  check(`every edge rounded ${r}: a sound body, less than before`, !res.errors.length && health(s).healthy && volume(s) < volume(joined.body), res.errors);
  // One smooth patch at each of the groove's four corners, where its round runs into the outer ones.
  const patches = s.faces.filter((f) => !["PLANE", "CYLINDRE", "SPHERE", "TORUS", "CONE"].includes(f.geomType) && Math.abs(f.center.toTuple()[0]) < r * 2).length;
  check(`every edge rounded ${r}: a smooth patch at each corner of the groove`, patches === 4, { patches, faces: s.faces.length });
  check(`every edge rounded ${r}: no flat steps at the groove's corners`, small === 0 && !notes.some((n) => /exactly by the app/.test(n)), { small, faces: s.faces.length, notes });
}
// The same edges with a Smooth round: the groove's fills are joined to each other where the groove turns a corner,
// then to the body; the outside edges are cut after. It came back as "the shapes only just overlap".
{
  const res = await after([...base, { id: "F", name: "F", type: "fillet", edges, radius: 24, g2: true } as unknown as Feature], "a");
  const s = bodies().get("a")!;
  check("every edge rounded 24, Smooth: a sound body in one piece", !res.errors.length && health(s).healthy && health(s).solids === 1, res.errors.length ? res.errors : health(s));
  const v = [volume(joined.body!), volume(s)];
  check("every edge rounded 24, Smooth: it takes a little, and no more", v[1] < v[0] && v[1] > v[0] * 0.995, v);
}
done();
