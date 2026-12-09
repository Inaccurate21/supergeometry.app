// Drawing views edited: broken (sizes across still whole), cropped, a section broken out; exploded and auxiliary views.
import { editViews, parsePath, inPoly } from "../src/bim/viewEdits";
import { dimValue, extraSpec, drawingOptions, sheetViewSpecs } from "../src/bim/drawingSheet";
import { projectViews } from "../src/kernel/engine";
import type { ProjectedView } from "../src/kernel/protocol";
import type { DrawingDim, ProjectDoc } from "../src/doc/types";
import { after, block, check, done } from "./kit";

// A 200 × 20 rectangle drawn as a view.
const bar: ProjectedView = {
  id: "front",
  box: [[0, 0], [200, 20]],
  bodies: [{ id: "b", visible: "M0 0L200 0L200 20L0 20Z", tangent: "", hidden: "M50 10L150 10", edges: [{ a: [0, 0], b: [200, 0] }, { a: [0, 20], b: [200, 20] }, { a: [0, 0], b: [0, 20] }, { a: [200, 0], b: [200, 20] }], anchor: [100, 0] }],
};
const views = new Map([["front", bar]]);
{
  const out = editViews(views, { front: { breaks: [{ dir: "v", from: 50, to: 150 }] } }).get("front")!;
  check("broken: marked done", !!out.edited);
  const w = out.box![1][0] - out.box![0][0];
  check("broken: the view much shorter", w < 120 && w > 100, `${w}`);
  check("broken: one gap recorded", out.gaps?.length === 1, JSON.stringify(out.gaps));
  const d: DrawingDim = { id: "d", view: "front", kind: "length", dir: "h", a: [0, 0], b: [out.box![1][0], 0], offset: 5 };
  check("a size across the break is still 200", Math.abs(dimValue(d, out.gaps)! - 200) < 1e-6, `${dimValue(d, out.gaps)}`);
  const d2: DrawingDim = { ...d, b: [40, 0] };
  check("a size short of the break is as drawn", Math.abs(dimValue(d2, out.gaps)! - 40) < 1e-6);
  const xs = parsePath(out.bodies[0].visible).flatMap((r) => r.pts.map((p) => p[0]));
  check("no lines left in the stretch taken out", xs.every((x) => x <= 50 + 1e-6 || x >= 50 + 3 - 1e-6), JSON.stringify(xs));
  check("break lines drawn", !!out.thin && out.thin.length > 10);
  check("edges split and moved", out.bodies[0].edges.length === 6, `${out.bodies[0].edges.length}`);
  check("the balloon's spot (in the stretch) dropped", out.bodies[0].anchor === undefined);
  check("editing again leaves it as it is", editViews(new Map([["front", out]]), { front: { breaks: [{ dir: "v", from: 10, to: 20 }] } }).get("front") === out);
}
{
  const out = editViews(views, { front: { crop: [[20, -5], [80, 25]] } }).get("front")!;
  check("cropped: box", out.box![0][0] === 20 && out.box![1][0] === 80, JSON.stringify(out.box));
  const xs = parsePath(out.bodies[0].visible).flatMap((r) => r.pts.map((p) => p[0]));
  check("cropped: lines inside", xs.every((x) => x >= 20 - 1e-6 && x <= 80 + 1e-6));
  check("cropped: hidden line cut", /M50 10L80 10/.test(out.bodies[0].hidden), out.bodies[0].hidden);
}
{
  const cut: ProjectedView = { id: "front#bo0", box: [[0, 0], [200, 20]], bodies: [{ id: "b", visible: "M0 5L200 5", tangent: "", hidden: "", edges: [], section: "M0 5L200 5L200 15L0 15Z" }] };
  const poly: [number, number][] = [[80, -2], [120, -2], [120, 22], [80, 22]];
  const out = editViews(new Map([["front", bar], ["front#bo0", cut]]), { front: { brokenOut: [{ pts: poly, depth: 5 }] } }).get("front")!;
  const b = out.bodies[0];
  check("broken out: the hidden line gone inside", parsePath(b.hidden).every((r) => r.pts.every((p) => !inPoly([p[0] - 1e-3 * Math.sign(p[0] - 100), p[1]], poly) || Math.abs(p[0] - 80) < 1e-6 || Math.abs(p[0] - 120) < 1e-6)), b.hidden);
  check("broken out: the cut's line inside", /M80 5L120 5/.test(b.visible), b.visible);
  check("broken out: hatched inside its outline", !!b.section && !!b.sectionClip);
}
// Specs: auxiliary view square to a 45° line on the front view; exploded base view; broken-out companions.
{
  const doc = { name: "t", features: [], drawing: { extra: [{ id: "x1", view: "front", aux: { a: [0, 0], b: [10, -10], look: [1, 1] } }, { id: "x2", orient: "iso-fr", explode: 1.5 }], viewEdits: { front: { brokenOut: [{ pts: [[0, 0], [1, 0], [1, 1]], depth: 3 }] } } } } as unknown as ProjectDoc;
  const o = drawingOptions(doc);
  const aux = extraSpec(o.extra[0], o)!;
  const dd = aux.dir as number[];
  check("auxiliary: looks square to the line, in the front view's plane", Math.abs(dd[1]) < 1e-9 && Math.abs(Math.abs(dd[0]) - Math.SQRT1_2) < 1e-6 && Math.abs(Math.abs(dd[2]) - Math.SQRT1_2) < 1e-6, JSON.stringify(dd));
  check("exploded: spec carries it", extraSpec(o.extra[1], o)!.explode === 1.5);
  const specs = sheetViewSpecs(o);
  check("broken-out companion asked for", specs.some((s) => s.id === "front#bo0" && s.depth === 3));
}
// The engine: exploded parts drawn apart, a cut to a depth.
{
  const fs = [...block("a", 10, 10, 10, [0, 0, 0]), ...block("c", 10, 10, 10, [10, 0, 0])];
  await after(fs);
  const [plain, exploded, deep] = await projectViews(fs, [
    { id: "p", dir: [0, -1, 0], xAxis: [1, 0, 0] },
    { id: "e", dir: [0, -1, 0], xAxis: [1, 0, 0], explode: 1 },
    { id: "d", dir: [0, 0, 1], xAxis: [1, 0, 0], depth: 4 },
  ]);
  const wide = (v: ProjectedView) => v.box![1][0] - v.box![0][0];
  check("exploded view wider than the plain one", wide(exploded) > wide(plain) + 5, `${wide(exploded)} vs ${wide(plain)}`);
  check("exploded keeps its id", exploded.id === "e");
  check("cut to a depth: section faces", deep.bodies.some((b) => !!b.section), JSON.stringify(deep.bodies.map((b) => !!b.section)));
}
done();
