// Run: npx tsx tests/thinwall.test.ts - the thinnest wall of a part from its triangles: a tray with one thin side, a
// tube, a hollow that leaves a thin floor, a wedge (its sharp edge is no wall), a solid block.
import { after, block, check, circle, done, extrude, near, poly, rect, sketch, XY, XZ } from "./kit";
import { thinnestWall } from "../src/doc/thinWall";
import type { Feature } from "../src/doc/types";

const thin = async (fs: Feature[], id: string) => {
  const { r, errors } = await after(fs);
  check("(it builds)", !errors.length, errors);
  return thinnestWall(r.bodies.find((b) => b.id === id)!);
};
{
  // 60 x 40 x 20, hollowed from the top: sides 2, 2, 2 and one 0.6; floor 1.5.
  const o = sketch("o", XY(), [rect("a", 0, 0, 60, 40)]);
  const i = sketch("i", XY(20), [rect("b", 2, 2, 59.4, 38)]);
  const w = await thin([o, extrude("tray", o, 20), i, extrude("in", i, -18.5, "cut", { target: "tray" })], "tray");
  check("a tray with a side 0.6 thick", near(w!.thick, 0.6, 1e-3) && w!.at[0] > 59, w);
}
{
  const o = sketch("o", XY(), [circle("a", 0, 0, 20)]);
  const i = sketch("i", XY(30), [circle("b", 0, 0, 18.8)]);
  const w = await thin([o, extrude("tube", o, 30), i, extrude("in", i, -30, "cut", { target: "tube" })], "tube");
  check("a tube with walls of 1.2", near(w!.thick, 1.2, 0.03), w);
}
{
  const s = sketch("s", XZ(), [poly("w", [[0, 0], [40, 0], [0, 20]])]);
  const w = await thin([s, extrude("w", s, 15)], "w");
  check("a wedge: as thick as it is long, its sharp edge no wall", near(w!.thick, 15, 1e-3), w);
}
{
  const w = await thin(block("b", 30, 20, 10), "b");
  check("a block: its height", near(w!.thick, 10, 1e-3), w);
}
check("nothing: none", thinnestWall({ positions: [], indices: [] }) === null);
done();
