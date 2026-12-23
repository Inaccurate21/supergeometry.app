// Run: npx tsx tests/rotarywrap23.test.ts
//
// Laser on a Round Face (etap 23): a sketch drawn to wrap round the face (not cut into it) goes to the laser too -
// laid where Wrap lays it. Checked against Wrap itself: the same square wrapped and sunk into the face, its outline
// as the face's edges, lands where the drawn one does.
import { after, check, cylinder, done, near, sketch } from "./kit";
import { faceRef } from "./grid";
import { query } from "../src/kernel/engine";
import { rotaryRuns } from "../src/tools/cncTools";
import { wrappedRuns } from "../src/production/rotaryWrap";
import { entityPolylines } from "../src/sketch/curves";
import type { Feature, SketchEntity } from "../src/doc/types";
import type { RotaryFace } from "../src/kernel/unroll";

const box = (runs: [number, number][][]) => {
  const all = runs.flat();
  return [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))];
};
const rod = cylinder("C", 20, 40);
await after(rod, "C");
const side = faceRef("C", (n) => Math.abs(n[2]) < 0.1);
const plane = { origin: [0, -25, 0] as [number, number, number], xDir: [1, 0, 0] as [number, number, number], normal: [0, -1, 0] as [number, number, number] };
const square: SketchEntity[] = [{ id: "q", kind: "rect", center: [0, 15], w: 6, h: 6, rotation: 0 } as SketchEntity];
const sk = sketch("w", plane, square);
const r = (await query(rod, "rotary", { face: side })) as RotaryFace;
check("the cylinder's axis comes with it (radius 20)", !!r.axis && near(r.axis.r, 20, 1e-9), r.axis);
const drawn = wrappedRuns(r, plane, square.flatMap((e) => entityPolylines(e)));
check("a sketch on a plane along the axis: wrapped", !!drawn && drawn.length > 0);
const [x0, x1, y0, y1] = box(drawn!);
// (6 × 6 at 15 up the side, 6 long along it - x counts from the end the face's surface starts at, here its top:
// 22 to 28; 6 mm round at radius 20 is 0.3 rad.)
check("…6 along the side (22 to 28 from the top), 0.3 rad round", near(x0, 22, 1e-6) && near(x1, 28, 1e-6) && near(y1 - y0, 0.3, 1e-6), [x0, x1, y0, y1]);
const mm = box(rotaryRuns({ ...r, edges: drawn! }, 40));
check("…at the rotary's Ø40: 6 mm round", near(mm[3] - mm[2], 6, 1e-6));
check("a sketch square to the axis: not wrapped", wrappedRuns(r, { origin: [0, 0, 10], xDir: [1, 0, 0], normal: [0, 0, 1] }, [[[0, 0], [1, 0]]]) === null);
{
  // Wrap itself: the same square sunk 0.5 into the face - its outline among the face's edges, where the drawn one is.
  const wrap = { id: "W", name: "W", type: "wrap", source: { kind: "profile", sketch: "w", regions: [{ c: [0, 15], a: 36 }] }, face: side, height: -0.5 } as unknown as Feature;
  const fs = [...rod, sk, wrap];
  const res = await after(fs, "C");
  const rw = (await query(fs, "rotary", { face: side })) as RotaryFace;
  // (The edges wholly there: not the seam running the whole length.)
  const inner = rw.edges.filter((l) => l.every(([x]) => x > 21 && x < 29)).flat();
  const [, , a0, a1] = box([inner]);
  check("Wrap's sunk square: on the face where the drawn one lands", !res.err && inner.length > 0 && near(a0, y0, 1e-3) && near(a1, y1, 1e-3), [res.err, a0, a1, y0, y1]);
}
done();
