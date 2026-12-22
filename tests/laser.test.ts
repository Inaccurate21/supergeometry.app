// Run: npx tsx tests/laser.test.ts - a sketch as a laser cuts it, the beam's width allowed for: outlines out by half of
// it, holes in by half, circles and arcs still circles and arcs. And which variables can be dragged with a slider.
import { arrangement } from "../src/sketch/regions";
import { forLaser } from "../src/io/laser";
import { sketchToDXF } from "../src/io/dxf";
import { slideOf } from "../src/tools/varSlide";
import { check, circle, done, line, near, poly, rect } from "./kit";
import type { SketchEntity } from "../src/doc/types";

const areas = (es: SketchEntity[]) => arrangement(es).regions.map((r) => r.area).sort((a, b) => a - b);
{
  const r = forLaser([rect("p", 0, 0, 40, 20), circle("h", 20, 10, 5)], 0.2);
  const hole = r.curves.find((e) => e.kind === "circle") as any;
  const all = areas(r.curves);
  check("a plate with a hole: 40.2 x 20.2, the hole 9.8 across and still a circle", r.curves.length === 2 && !!hole && near(hole.radius, 4.9, 1e-9) && near(all[all.length - 1], 40.2 * 20.2 - Math.PI * 4.9 ** 2, 0.1), [all, r]);
  check("in the DXF: a CIRCLE", sketchToDXF(r.curves).includes("CIRCLE"));
}
{
  // A slot: two lines, two arcs.
  const arc = (id: string, x: number, s: number) => ({ id, kind: "arc", a: [x, -4 * s], m: [x + 4 * s, 0], b: [x, 4 * s] }) as unknown as SketchEntity;
  const slot = [line("a", [0, -4], [30, -4]), arc("b", 30, 1), line("c", [30, 4], [0, 4]), arc("d", 0, -1)];
  const r = forLaser(slot, 0.3);
  const w = 8.3;
  check("a slot grown all round, its ends still arcs", r.curves.some((e) => e.kind === "arc") && near(areas(r.curves).at(-1)!, 30 * w + (Math.PI * w * w) / 4, 0.1) && !r.kept, [areas(r.curves), r.curves.map((e) => e.kind)]);
}
{
  // An L (one corner the other way), a ring in a ring: hole in, island out.
  const l = forLaser([poly("l", [[0, 0], [30, 0], [30, 10], [10, 10], [10, 30], [0, 30]])], 0.2);
  check("an L: 0.1 out on every side", near(areas(l.curves)[0], 500 + 120 * 0.1 + 4 * 0.01, 0.02), areas(l.curves));
  const o = forLaser([circle("a", 0, 0, 20), circle("b", 0, 0, 10), circle("c", 0, 0, 4)], 0.2);
  check("a ring with an island: 20.1, 9.9 and 4.1", o.curves.map((e: any) => e.radius).sort((a, b) => a - b).map((x) => x.toFixed(3)).join() === "4.100,9.900,20.100", o.curves);
  const tiny = forLaser([rect("p", 0, 0, 20, 20), circle("h", 10, 10, 0.05)], 0.3);
  check("a hole smaller than the beam: left out, and counted", tiny.lost === 1 && tiny.curves.length === 1, tiny);
  const plain = forLaser([rect("p", 0, 0, 20, 20), { ...circle("k", 5, 5, 2), construction: true } as SketchEntity], 0);
  check("no width: as drawn, guide lines left out", plain.curves.length === 1 && !plain.kept, plain);
}
{
  const s = slideOf({ name: "w", expr: "40 mm" })!;
  check("40 mm: from 20 to 80, its unit kept", s.min === 20 && s.max === 80 && s.text(33.337) === "33.5 mm", [s, s.text(33.337)]);
  const n = slideOf({ name: "n", expr: "6" })!;
  check("a count: whole numbers from 1", n.min === 1 && n.step === 1 && n.text(7.4) === "7", n);
  check("a formula: no slider; 30 deg and 2,5: one", slideOf({ name: "f", expr: "w / 2" }) === null && slideOf({ name: "a", expr: "30 deg" })!.text(45) === "45 deg" && slideOf({ name: "t", expr: "2,5" })!.value === 2.5);
}
done();
