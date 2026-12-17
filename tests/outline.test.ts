// Run: npx tsx tests/outline.test.ts
// A lid's lip drawn as offsets of the face outline (2 and 4 mm in from the
// edge of the lid's underside): when the lid is made bigger, the lip follows
// the edge - the offsets are made from the face as it is, on every rebuild.
import opencascade from "replicad-opencascadejs";
import { setOC, measureVolume } from "replicad";
import { debugBodies, regenerate } from "../src/kernel/engine";
import { resolveDoc } from "../src/doc/params";
import { arrangement, regionRef } from "../src/sketch/regions";
setOC(await (opencascade as unknown as () => Promise<any>)());

const XY = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] };
const DOWN = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, -1] };
let failed = 0;
const check = (name: string, ok: boolean, info = "") => {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, info);
};
const vol = (id: string) => Math.abs(measureVolume(debugBodies().get(id) as any));

const rect = [{ id: "r", kind: "rect", center: [0, 0], w: 80, h: 50, rotation: 0 }];
const lid = (W: string, cornerR = 6) => {
  const doc: any = {
    variables: [{ name: "W", expr: W }],
    features: [
      { id: "s1", name: "Sketch 01", type: "sketch", plane: XY, entities: rect, constraints: [], exprs: { "entities.0.w": "W" } },
      { id: "lid", name: "Extrude 01", type: "extrude", source: { kind: "profile", sketch: "s1", regions: arrangement(rect as any).regions.map(regionRef) }, distance: 3, mode: "new" },
      { id: "f1", name: "Fillet 01", type: "fillet", radius: cornerR, edges: [[40, 25], [-40, 25], [40, -25], [-40, -25]].map(([x, y]) => ({ body: "lid", mid: [x, y, 1.5], dir: [0, 0, 1], length: 3, steps: ["lid"] })) },
      // On the underside: the outline offset 2 and 4 mm in, the ring between them the lip.
      { id: "s2", name: "Sketch 02", type: "sketch", plane: DOWN, attachedTo: { body: "lid", center: [0, 0, 0], normal: [0, 0, -1], area: 4000, step: "lid" }, entities: [], constraints: [], outlineOffsets: [{ id: "a", distance: -2, at: [40, 0] }, { id: "b", distance: -4, at: [40, 0] }] },
    ],
  };
  return doc;
};

// The lip's ring as the app would pick it: from the sketch's curves after a rebuild.
let doc = lid("80");
resolveDoc(doc);
let r: any = await regenerate(doc.features);
const curves = r.sketchBoundaries.s2 as any[];
const links = curves.filter((e) => e.id.startsWith("lnk-"));
check("the two offsets of the outline are made (lines and corner arcs)", links.filter((e) => e.id.startsWith("lnk-a-")).length === 8 && links.filter((e) => e.id.startsWith("lnk-b-")).length === 8, links.map((e) => `${e.id}:${e.kind}`).join(" "));
const ring = arrangement(curves).regions.find((g) => g.curves.some((c) => c.startsWith("lnk-a")) && g.curves.some((c) => c.startsWith("lnk-b")));
check("…with a ring between them", !!ring, `${ring?.area.toFixed(1)}`);
{
  // Export sketch takes these curves too (the sketch's own list is empty here: the export said "That sketch is empty").
  const { sketchToDXF } = await import("../src/io/dxf");
  const { parseDXF } = await import("../src/io/insert");
  const { sketchToSVG, parseSVG } = await import("../src/io/svg");
  const own = doc.features.find((f: any) => f.id === "s2").entities;
  const out = [...own, ...curves];
  const ringOf = (es: any[]) => arrangement(es).regions.map((g) => g.area).filter((a) => Math.abs(a - ring!.area) < 0.05 * ring!.area);
  const [d, s] = [ringOf(parseDXF(sketchToDXF(out))), ringOf(parseSVG(sketchToSVG(out)).entities)];
  check("exported as DXF and SVG: the ring is in the file", !own.length && d.length === 1 && s.length === 1 && Math.abs(d[0] - ring!.area) < 1 && Math.abs(s[0] - ring!.area) < 1, `${d} ${s} / ${ring?.area}`);
}
doc.features.push({ id: "lip", name: "Extrude 02", type: "extrude", source: { kind: "profile", sketch: "s2", regions: [regionRef(ring!)] }, distance: 4, mode: "join", target: "lid" });

const ringArea = (W: number, R: number) => {
  // Rounded rectangle W x 50 with corner R, offset in by d: (W-2d) x (50-2d), corners R-d.
  const rr = (d: number) => (W - 2 * d) * (50 - 2 * d) - (4 - Math.PI) * (R - d) ** 2;
  return rr(2) - rr(4);
};
for (const W of [80, 120, 50]) {
  const d = JSON.parse(JSON.stringify(doc));
  d.variables[0].expr = String(W);
  resolveDoc(d);
  r = await regenerate(d.features);
  const want = W * 50 * 3 - (4 - Math.PI) * 36 * 3 + ringArea(W, 6) * 4;
  check(`lid ${W} wide: the lip follows the edge, 2 mm in all round`, !r.errors.length && Math.abs(vol("lid") - want) < 0.5, `${r.errors.map((e: any) => e.message).join()} ${vol("lid").toFixed(1)} want ${want.toFixed(1)}`);
}
// The corners made rounder: the lip's corners follow too.
const d = JSON.parse(JSON.stringify(doc));
d.features.find((f: any) => f.id === "f1").radius = 10;
r = await regenerate(d.features);
const want = 80 * 50 * 3 - (4 - Math.PI) * 100 * 3 + ringArea(80, 10) * 4;
check("corners made 10: the lip's corners follow", !r.errors.length && Math.abs(vol("lid") - want) < 0.5, `${r.errors.map((e: any) => e.message).join()} ${vol("lid").toFixed(1)} want ${want.toFixed(1)}`);

// The same lid made by hand on a phone (tests/fixtures/lid-hand.json): drawn
// 80 x 50, corners 6, the lip from two offsets of the top face's edge; then
// the rectangle deleted and drawn again 100 x 60 and the corners made 10. The
// fillet finds the new corners (edges of the same step), the lip follows. The extrude says the shape it was made from
// was deleted and it uses the new one.
{
  const { readFileSync } = await import("node:fs");
  const hand = JSON.parse(readFileSync(new URL("./fixtures/lid-hand.json", import.meta.url), "utf8"));
  resolveDoc(hand);
  r = await regenerate(hand.features);
  const rr = (d: number) => (100 - 2 * d) * (60 - 2 * d) - (4 - Math.PI) * (10 - d) ** 2;
  const want = (100 * 60 - (4 - Math.PI) * 100) * 3 + (rr(2) - rr(4)) * 4;
  const v = vol("extrude-mw9gghgi-u7ha");
  check("hand-built lid: 100 x 60, corners 10, lip 2-4 mm in", !r.errors.length && (r.notes ?? []).length === 1 && /deleted from its sketch/.test(r.notes![0].message) && Math.abs(v - want) < 0.5, `${[...r.errors, ...(r.notes ?? [])].map((e: any) => e.message).join()} ${v.toFixed(1)} want ${want.toFixed(1)}`);
}

// A sketch on the top of a 40 x 20 block: the outline offset 3 in, a circle in the middle. A rim (the ring between
// the outline and the offset, 324) and a pad (inside the offset, round the circle) made from it. The sketch then
// moved 10 up off the face, or copied there: the outline and the offset go with it as its own curves (Move and Copy
// to Plane dropped them - the rim's profile no longer existed, a copy had no rim to extrude).
{
  const { bakeOutline, renameRegionCurves } = await import("../src/sketch/edit");
  const top = { origin: [0, 0, 30], xDir: [1, 0, 0], normal: [0, 0, 1] };
  const base = [
    { id: "s0", name: "s0", type: "sketch", plane: XY, entities: [{ id: "r", kind: "rect", center: [0, 0], w: 40, h: 20, rotation: 0 }] },
    { id: "b", name: "b", type: "extrude", source: { kind: "profile", sketch: "s0", regions: [{ c: [0, 0], a: 800 }] }, distance: 30, mode: "new" },
    { id: "k", name: "k", type: "sketch", plane: top, attachedTo: { body: "b", center: [0, 0, 30], normal: [0, 0, 1], area: 800, step: "b" }, entities: [{ id: "c", kind: "circle", center: [0, 0], radius: 2 }], constraints: [], outlineOffsets: [{ id: "a", distance: -3, at: [20, 0] }] },
  ];
  let r: any = await regenerate(base as any);
  const curves = (id: string, fs: any[]) => [...fs.find((f) => f.id === id).entities, ...(r.sketchBoundaries[id] ?? [])];
  const pick = (id: string, fs: any[], a: number) => arrangement(curves(id, fs)).regions.filter((g) => Math.abs(g.area - a) < 0.1).map(regionRef);
  const pad = 476 - Math.PI * 4;
  const near = (v: number, w: number) => Math.abs(v - w) < 0.01 * w;
  const feats = [
    ...base,
    { id: "rim", name: "rim", type: "extrude", source: { kind: "profile", sketch: "k", regions: pick("k", base, 324) }, distance: 5, mode: "new" },
    { id: "pad", name: "pad", type: "extrude", source: { kind: "profile", sketch: "k", regions: pick("k", base, pad) }, distance: 2, mode: "new" },
  ];
  r = await regenerate(feats as any);
  check("on the face: rim and pad", !r.errors.length && Math.abs(vol("rim") - 324 * 5) < 1e-6 && near(vol("pad"), pad * 2), `${r.errors.map((e: any) => e.message)}`);
  const up = { ...top, origin: [0, 0, 40] };
  const z0 = (id: string) => (debugBodies().get(id) as any).boundingBox.bounds[0][2];
  // Moved: the sketch taken off the face, its outline baked in; the steps' shapes named by the new curves.
  const moved = structuredClone(feats);
  const baked = bakeOutline(moved[2] as any, r.sketchBoundaries.k);
  moved[2] = { ...baked.sketch, plane: up } as any;
  renameRegionCurves(moved as any, "k", baked.rename);
  const bnd = baked.sketch.entities.filter((e) => e.id.startsWith("fo-"));
  const rm: any = await regenerate(moved as any);
  check("moved 10 up: rim and pad still there, 10 higher", !rm.errors.length && bnd.length === 8 && !baked.sketch.attachedTo && !baked.sketch.outlineOffsets && Math.abs(vol("rim") - 324 * 5) < 1e-6 && near(vol("pad"), pad * 2) && Math.abs(z0("rim") - 40) < 1e-6, `${rm.errors.map((e: any) => e.message)} ${bnd.length}`);
  // Copied: a new sketch with the outline and offset as its own curves; a rim from it.
  const copy = { ...bakeOutline(structuredClone(feats[2]) as any, r.sketchBoundaries.k).sketch, id: "k2", name: "k2", plane: up };
  const withCopy: any[] = [...feats, copy];
  withCopy.push({ id: "rim2", name: "rim2", type: "extrude", source: { kind: "profile", sketch: "k2", regions: arrangement(copy.entities).regions.filter((g) => Math.abs(g.area - 324) < 1e-6).map(regionRef) }, distance: 5, mode: "new" });
  const rc: any = await regenerate(withCopy as any);
  check("copied 10 up: a rim from the copy, the original's steps as they were", !rc.errors.length && Math.abs(vol("rim2") - 324 * 5) < 1e-6 && Math.abs(z0("rim2") - 40) < 1e-6 && Math.abs(vol("rim") - 324 * 5) < 1e-6 && Math.abs(z0("rim") - 30) < 1e-6, `${rc.errors.map((e: any) => e.message)}`);
}

process.exit(failed ? 1 : 0);

