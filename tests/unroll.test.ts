// Unroll to Sketch: flat, cylindrical and conical faces laid out flat, their area kept, their edges the right curves.
import { after, block, check, cylinder, done, extrude, near, sketch, XZ } from "./kit";
import { faceRef } from "./grid";
import { query } from "../src/kernel/engine";
import { flatCurves, curveThrough } from "../src/sketch/flatCurves";
import { arrangement } from "../src/sketch/regions";
import type { Feature, SketchEntity } from "../src/doc/types";
import type { Unrolled } from "../src/kernel/unroll";

const kinds = (es: SketchEntity[]) => es.map((e) => e.kind).sort().join(",");

// A cylinder's side: a rectangle 2πr by h.
{
  const rod = cylinder("C", 5, 20);
  await after(rod, "C");
  const side = faceRef("C", (n) => Math.abs(n[2]) < 0.1);
  const u = (await query(rod, "unroll", { face: side })) as Unrolled;
  const es = flatCurves(u.edges.map((e) => e.pts), (i) => `e${i}`);
  const xs = es.flatMap((e) => (e.kind === "line" ? [e.a[0], e.b[0]] : []));
  const ys = es.flatMap((e) => (e.kind === "line" ? [e.a[1], e.b[1]] : []));
  check("cylinder side: four straight edges (two of them the seam)", u.kind === "cylinder" && kinds(es) === "line,line,line,line", kinds(es));
  check("…2πr across, h high", near(Math.max(...xs) - Math.min(...xs), 10 * Math.PI, 1e-6) && near(Math.max(...ys) - Math.min(...ys), 20, 1e-6), { xs, ys });
  check("…its area is the face's", near(u.area, 10 * Math.PI * 20, 1e-4), u.area);
}

// A cone's side (a frustum, r 10 to 5 over 10 high): an arc band.
{
  const ks = sketch("K-s", XZ(), [
    { id: "l1", kind: "line", a: [0, 0], b: [10, 0] }, { id: "l2", kind: "line", a: [10, 0], b: [5, 10] }, { id: "l3", kind: "line", a: [5, 10], b: [0, 10] }, { id: "l4", kind: "line", a: [0, 10], b: [0, 0] },
  ] as SketchEntity[]);
  const cone = [ks];
  const rev = { id: "K", name: "K", type: "revolve", source: (extrude("x", ks, 1) as any).source, axis: { origin: [0, 0, 0], dir: [0, 0, 1] }, angle: 360, mode: "new" } as Feature;
  const built = await after([...cone, rev], "K");
  if (built.err) check("cone built", false, built.err);
  else {
    const side = faceRef("K", (n, c, f) => f.geomType === "CONE");
    const u = (await query([...cone, rev], "unroll", { face: side })) as Unrolled;
    const es = flatCurves(u.edges.map((e) => e.pts), (i) => `e${i}`);
    const slant = Math.hypot(5, 10);
    const area = Math.PI * (10 + 5) * slant;
    check("cone side: two arcs and two straight (seam) edges", u.kind === "cone" && kinds(es) === "arc,arc,line,line", kinds(es));
    check("…its area kept (π(R+r)·slant)", near(u.area, area, 1e-3), { a: u.area, want: area });
    // The flat band's own area, from the sketch's region.
    const arr = arrangement(es);
    const regionArea = arr.regions.length ? Math.abs(arr.regions[0].area ?? 0) : 0;
    check("…the sketch closes round one region", arr.regions.length === 1, arr.regions.length);
    if (arr.regions[0]?.area !== undefined) check("…the flat region has that area", near(regionArea, area, area * 1e-3), regionArea);
    // Split by the cone's face carried on (a block through the cone's side): the kernel's own cone was asked for
    // where its point is - and threw.
    const slab = block("P", 40, 4, 6, [-20, -2, 2]);
    const split = { id: "S", name: "S", type: "split", body: "P", plane: { origin: [0, 0, 0], normal: [0, 0, 1], xDir: [1, 0, 0] }, noPlane: true, faces: [side] } as unknown as Feature;
    const cut = await after([...cone, rev, ...slab, split], "P");
    check("split by a cone's face: done, in pieces", !cut.err && cut.errors.length === 0, { e: cut.err, es: cut.errors });
  }
}

// A flat face: as it is (a 30×20 top).
{
  const b = block("B", 30, 20, 5);
  await after(b, "B");
  const top = faceRef("B", (n) => n[2] > 0.9);
  const u = (await query(b, "unroll", { face: top })) as Unrolled;
  check("flat face: itself, four lines, 600 mm²", u.kind === "plane" && kinds(flatCurves(u.edges.map((e) => e.pts), (i) => `e${i}`)) === "line,line,line,line" && near(u.area, 600, 1e-6));
}

check("a circle's points make a circle", curveThrough(Array.from({ length: 33 }, (_, i) => [3 + 2 * Math.cos((i / 32) * 2 * Math.PI), 2 * Math.sin((i / 32) * 2 * Math.PI)] as [number, number]), "c")?.kind === "circle");
done();
