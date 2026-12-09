// Run: npx tsx tests/silhouette.test.ts
// Silhouette: a body's outline on a sketch's plane - lines, arcs, circles, splines - from its triangles.
import { after, block, check, circle, done, extrude, near, rect, sketch, XY, XZ } from "./kit";
import { silhouetteCurves, silhouetteLoops } from "../src/sketch/silhouette";
import type { SketchEntity } from "../src/doc/types";

let n = 0;
const id = () => `s${n++}`;
const meshOf = (body: any) => {
  const m = body.mesh({ tolerance: 0.01, angularTolerance: 0.1 });
  return { positions: m.vertices as number[], indices: m.triangles as number[] };
};
const kinds = (es: SketchEntity[]) => es.map((e) => e.kind).sort().join(",");

// A 40 x 20 x 10 plate with a 10 mm hole right through, seen from above and from the front.
{
  const hole = sketch("h", XY(10), [circle("c", 20, 10, 5)]);
  const { body, err } = await after([...block("B", 40, 20, 10), hole, extrude("H", hole, -1, "cut", { extent: "through" })], "B");
  check("a plate with a hole is made", !!body && !err, err);
  const m = meshOf(body);
  const top = silhouetteCurves(m.positions, m.indices, XY(), id);
  check("from above: 4 lines round it and the hole a circle", kinds(top) === "circle,line,line,line,line", kinds(top));
  const c = top.find((e) => e.kind === "circle") as Extract<SketchEntity, { kind: "circle" }>;
  check("…the hole where it is, its size (within 0.05)", near(c.center[0], 20, 0.05) && near(c.center[1], 10, 0.05) && near(c.radius, 5, 0.05), c);
  const len = top.filter((e) => e.kind === "line").map((e: any) => Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1])).sort((a, b) => a - b);
  check("…its sides 20, 20, 40, 40 long", near(len[0], 20, 1e-4) && near(len[1], 20, 1e-4) && near(len[2], 40, 1e-4) && near(len[3], 40, 1e-4), len);
  const front = silhouetteCurves(m.positions, m.indices, XZ(), id);
  check("from the front: just its outline, a 40 x 10 rectangle (the hole doesn't show)", kinds(front) === "line,line,line,line", kinds(front));
}

// A cylinder lying on its side: from above, a rectangle; along its axis, a circle.
{
  const sk = sketch("s", XZ(), [circle("c", 0, 0, 8)]);
  const fs = [sk, extrude("E", sk, 30)];
  const { body } = await after(fs, "E");
  const m = meshOf(body);
  const above = silhouetteCurves(m.positions, m.indices, XY(), id);
  check("a round bar from above: four straight sides", kinds(above) === "line,line,line,line", kinds(above));
  const ys = above.flatMap((e: any) => [e.a[1], e.b[1]]);
  check("…16 wide (its diameter) and 30 long", near(Math.max(...ys) - Math.min(...ys), 30, 1e-3) || near(Math.max(...above.flatMap((e: any) => [e.a[0], e.b[0]])) - Math.min(...above.flatMap((e: any) => [e.a[0], e.b[0]])), 16, 0.05), ys);
  const end = silhouetteCurves(m.positions, m.indices, XZ(), id);
  check("along its axis: one circle of radius 8", kinds(end) === "circle" && near((end[0] as any).radius, 8, 0.05), end);
}

// An L made of two blocks joined: one outline round both, no line where they meet.
{
  const fs = [...block("A", 30, 10, 5), ...block("B", 10, 20, 5, [0, 10, 0])];
  fs[3] = { ...fs[3], mode: "join" } as never;
  const { body, err: e2 } = await after(fs, "A");
  check("an L of two blocks joined is made", !!body && !e2, e2);
  const m = meshOf(body);
  const loops = silhouetteLoops(m.positions, m.indices, XY());
  check("an L: one outline", loops.length === 1, loops.length);
  const top = silhouetteCurves(m.positions, m.indices, XY(), id);
  check("…of six straight sides", kinds(top) === "line,line,line,line,line,line", kinds(top));
}
done();
