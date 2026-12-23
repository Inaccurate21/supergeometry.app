// Run: npx tsx tests/layers23.test.ts
//
// Layers (etap 23): holes for alignment dowels through every layer at the same spots - only where all the layers
// are (a stepped body: within its smallest layer), clear of the edges - and each layer's number engraved on its top
// face as seven-segment digits (our own shapes), where it has room, clear of the dowel holes.
import { after, block, check, done, extrude, near, rect, sketch, volume, XY } from "./kit";
import { bodies } from "./kit";
import { commonPinSpots, segmentDigits, segmentWidth } from "../src/production/cutting";
import type { Feature } from "../src/doc/types";

// The digits: "1" two segments, "8" seven; "10" two digits wide.
check("seven segments: 1 has 2, 8 has 7, 10 has 2 + 6", segmentDigits("1", [0, 0], 10).length === 2 && segmentDigits("8", [0, 0], 10).length === 7 && segmentDigits("10", [0, 0], 10).length === 8);
check("…10 is two digits and a gap wide (0.55 + 0.3 + 0.55 of its height)", near(segmentWidth("10", 10), 14));
// Spots common to two outlines: a 60 × 40 rectangle and a 20 × 20 one in its corner.
const big = [[[0, 0], [60, 0], [60, 40], [0, 40]]] as [number, number][][];
const small = [[[0, 0], [20, 0], [20, 20], [0, 20]]] as [number, number][][];
// (Two spots at least twice the clearance apart: in the 14 × 14 room clear of the small one's edges by 3.)
const sp = commonPinSpots([big, small], 2, 3);
check("common spots: inside both, clear of their edges by 3", sp.length === 2 && sp.every(([x, y]) => x >= 3 - 1e-9 && x <= 17 + 1e-9 && y >= 3 - 1e-9 && y <= 17 + 1e-9), sp);

const slices = (id: string, extra: object): Feature => ({ id, name: id, type: "bodyCut", body: "B", mode: "slices", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, thick: 3, flat: true, ...extra }) as unknown as Feature;
const box = block("B", 60, 40, 9);
{
  await after([...box, slices("L", {})], "B");
  const plain = ["B", "L:2", "L:3"].map((id) => volume(bodies().get(id)));
  check("a 60 × 40 × 9 block in three 3 mm layers", plain.every((v) => near(v, 7200, 1e-3)), plain);
  await after([...box, slices("L", { dowels: 2, dowelDiameter: 6 })], "B");
  const dw = ["B", "L:2", "L:3"].map((id) => volume(bodies().get(id)));
  check("…two Ø6 dowel holes through each layer", dw.every((v) => near(v, 7200 - 2 * Math.PI * 9 * 3, 0.5)), dw);
  // The same spots in every layer: each layer's round faces (the holes) at the same x, y.
  const holesOf = (id: string) => bodies().get(id)!.faces.filter((f: any) => f.geomType === "CYLINDRE").map((f: any) => f.center.toTuple().slice(0, 2).map((v: number) => Math.round(v * 10) / 10).join(",")).sort().join(" ");
  check("…at the same spots in every layer", holesOf("B") !== "" && holesOf("B") === holesOf("L:2") && holesOf("L:2") === holesOf("L:3"), [holesOf("B"), holesOf("L:3")]);
  await after([...box, slices("L", { dowels: 2, dowelDiameter: 6, numbers: true })], "B");
  const nb = ["B", "L:2", "L:3"].map((id) => volume(bodies().get(id)));
  check("…numbers engraved: each layer a little less again", nb.every((v, i) => v < dw[i] - 1 && v > dw[i] - 60), nb.map((v, i) => dw[i] - v));
  // "1": two segments, 0.13 h × h/2 each, 0.5 deep: 0.065 h² mm³ - so its height from what was taken.
  const h1 = Math.sqrt((dw[0] - nb[0]) / 0.065);
  check("…layer 1's number as tall as fits (at most 12 mm)", h1 > 5 && h1 <= 12 + 1e-6, h1);
  // Its top face: the engraving is on it - the digit's floor at z 2.5 (the 1's two segments one floor).
  const floors = bodies().get("B")!.faces.filter((f: any) => f.geomType === "PLANE" && Math.abs(f.center.toTuple()[2] - 2.5) < 1e-6);
  check("…on its top face, 0.5 deep", floors.length >= 1, floors.length);
}
{
  // A stepped body: a 60 × 40 × 3 plate with a 20 × 20 × 6 block on its corner - the dowels where both layers are.
  const s2 = sketch("K-s", XY(3), [rect("K-r", 0, 0, 20, 20)]);
  const stepped = [...block("B", 60, 40, 3), s2, extrude("K", s2, 6, "join", { target: "B" })];
  const r = await after([...stepped, slices("L", { dowels: 1, dowelDiameter: 4 })], "B");
  const holes = ["B", "L:2", "L:3"].map((id) => bodies().get(id)!.faces.filter((f: any) => f.geomType === "CYLINDRE").map((f: any) => f.center.toTuple()));
  check("stepped: built, a hole in each of its 3 layers", !r.err && holes.every((h) => h.length === 1), [r.err, holes.map((h) => h.length)]);
  check("…within the small block (where all the layers are)", holes.every((h) => h[0][0] > 3 && h[0][0] < 17 && h[0][1] > 3 && h[0][1] < 17), holes.map((h) => h[0]));
}
done();
