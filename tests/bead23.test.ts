// Run: npx tsx tests/bead23.test.ts
//
// Bead shapes (etap 23): a trapezoid bead (flat top, straight walls), dimples (a round dome at each point or circle
// picked) and louvers (a strip beside a line lanced and lifted, open along its far side, walls closing its ends) - each
// pressed into a 100 × 60 × 2 plate, measured on the solid the engine makes.
import { after, block, check, circle, done, line, near, sketch, volume, XY } from "./kit";
import { faceRef } from "./grid";
import { bodies } from "./kit";
import { trapezoidTop } from "../src/kernel/sheetPlus";
import type { Feature, SketchEntity } from "../src/doc/types";
import { shapeValid } from "../src/kernel/engine";
import { measureArea } from "replicad";

const T = 2;
const plate = () => block("P", 100, 60, T);
const bounds = () => bodies().get("P")!.boundingBox.bounds as [[number, number, number], [number, number, number]];
const bead = (extra: object, entities: SketchEntity[], ids: string[]) => {
  const top = faceRef("P", (n) => n[2] > 0.9);
  const sk = sketch("BS", XY(T), entities);
  return [...plate(), sk, { id: "BD", name: "BD", type: "bead", face: top, paths: [{ kind: "sketch", sketch: "BS", entities: ids }], width: 10, height: 2, ...extra } as unknown as Feature];
};
await after(plate(), "P");
const v0 = volume(bodies().get("P"));

{
  check("trapezoid top: 10 wide, 2 high, walls at 60° → 10 − 4/tan 60° = 7.69", near(trapezoidTop(10, 2, 60), 10 - 4 / Math.tan(Math.PI / 3), 1e-9));
  const r = await after(bead({ shape: "trapezoid", angle: 60 }, [line("l", [20, 30], [80, 30])], ["l"]), "P");
  const [lo, hi] = bounds();
  check("trapezoid bead: built, a valid solid", !r.err && shapeValid(bodies().get("P")!), r.err);
  check("…2 higher, its underside pressed up as much (the volume kept)", near(hi[2], T + 2, 1e-6) && near(lo[2], 0, 1e-6) && Math.abs(volume(bodies().get("P")) - v0) < 1e-2, [hi[2], volume(bodies().get("P")) - v0]);
  const w = trapezoidTop(10, 2, 60);
  const flat = bodies().get("P")!.faces.filter((f: any) => f.geomType === "PLANE" && near(f.center.toTuple()[2], T + 2, 1e-6));
  const area = flat.reduce((s: number, f: any) => s + measureArea(f), 0) as number;
  // (Its flat top: the strip along the line and a disc at each end.)
  check("…a flat top 7.69 wide along the line, round at the ends", flat.length === 1 && near(area, 60 * w + Math.PI * (w / 2) ** 2, 1e-3), [flat.length, area, 60 * w + Math.PI * (w / 2) ** 2]);
  const cones = bodies().get("P")!.faces.filter((f: any) => f.geomType === "CONE").length;
  check("…its ends' walls cones (inside and out)", cones >= 4, cones);
  const steep = await after(bead({ shape: "trapezoid", angle: 20 }, [line("l", [20, 30], [80, 30])], ["l"]), "P");
  check("…walls too shallow for the height: said", /walls meet below that height/.test(steep.err ?? ""), steep.err);
}

{
  const pt = { id: "p", kind: "point", at: [30, 30] } as SketchEntity;
  const r = await after(bead({ shape: "dimple" }, [pt, circle("c", 70, 30, 4)], ["p", "c"]), "P");
  const [, hi] = bounds();
  const spheres = bodies().get("P")!.faces.filter((f: any) => f.geomType === "SPHERE");
  check("dimples at a point and a circle's centre: built, valid, 2 high", !r.err && shapeValid(bodies().get("P")!) && near(hi[2], T + 2, 1e-6), r.err ?? hi);
  check("…two domes, each round inside and out (4 sphere faces), the volume kept", spheres.length === 4 && Math.abs(volume(bodies().get("P")) - v0) < 1e-2, [spheres.length, volume(bodies().get("P")) - v0]);
  const ups = spheres.filter((f: any) => f.center.toTuple()[2] > T).map((f: any) => Math.round(f.center.toTuple()[0]));
  check("…one at x 30, one at x 70", ups.includes(30) && ups.includes(70), ups);
}

{
  const r = await after(bead({ shape: "louver", width: 10, height: 5 }, [line("l", [30, 30], [70, 30])], ["l"]), "P");
  const [, hi] = bounds();
  check("louver: built, a valid solid, its open edge 5 up", !r.err && shapeValid(bodies().get("P")!) && near(hi[2], T + 5, 1e-6), r.err ?? hi);
  // The strip (40 × 10 × 2) lifted: the same volume; each end wall (10 wide, up to 5 at the open side, 2 thick) adds
  // what stands above the sheet: (10 × 5 / 2) × 2 = 50.
  const dv = volume(bodies().get("P")) - v0;
  check("…the volume: the strip's kept, each end wall adds 50", near(dv, 100, 1e-3), dv);
  const highY = bodies().get("P")!.faces.filter((f: any) => f.center.toTuple()[2] > T + 2).map((f: any) => f.center.toTuple()[1] as number);
  check("…the strip on one side of the line (y 20 to 30)", highY.length > 0 && highY.every((y) => y < 30 && y > 19), highY);
  const r2 = await after(bead({ shape: "louver", width: 10, height: 5, otherSide: true }, [line("l", [30, 30], [70, 30])], ["l"]), "P");
  const highY2 = bodies().get("P")!.faces.filter((f: any) => f.center.toTuple()[2] > T + 2).map((f: any) => f.center.toTuple()[1] as number);
  check("…the other side: y 30 to 40", !r2.err && highY2.length > 0 && highY2.every((y) => y > 30 && y < 41), r2.err ?? highY2);
  const low = await after(bead({ shape: "louver", width: 10, height: 1.5 }, [line("l", [30, 30], [70, 30])], ["l"]), "P");
  check("…no higher than the sheet is thick: said", /higher than the sheet is thick/.test(low.err ?? ""), low.err);
}

{
  // The round bead as before (no shape saved).
  const r = await after(bead({}, [line("l", [20, 30], [80, 30])], ["l"]), "P");
  check("a bead saved without a shape: the round one, as before", !r.err && bodies().get("P")!.faces.some((f: any) => f.geomType === "CYLINDER" || f.geomType === "CYLINDRE"), r.err);
}
done();
