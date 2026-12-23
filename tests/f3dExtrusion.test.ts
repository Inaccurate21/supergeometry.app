// Run: npx tsx tests/f3dExtrusion.test.ts
// A face on an extrusion surface whose curve is a spline (bounded): made exact, not filled across its edges. The
// spline was edged past its own ends, OCCT refused it, and every such face came in filled - slow and not exact
// (a larger assembly had 700 of them, each a note against the file). The body is laid out here by hand, as the
// reader hands bodies over: a parabola-like spline (0,0,0) (10,10,0) (20,0,0) swept 10 mm up z, bounded by the
// spline at z 0 and z 10 and the two upright lines.
import opencascade from "replicad-opencascadejs";
import { cast, measureArea, setOC } from "replicad";
import { buildF3dBody } from "../src/kernel/f3dBuild";
import type { FlatBody } from "../src/io/f3dRead";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());

const ints: number[] = [];
const reals: number[] = [];
const geom = (kind: number, i: number[], r: number[]) => {
  const g = { kind, intOffset: ints.length, intCount: i.length, realOffset: reals.length, realCount: r.length };
  ints.push(...i);
  reals.push(...r);
  return g;
};
const spline = (z: number) => ({ i: [2, 2, 3, 0, 0, 3, 3], r: [0, 1, 0, 0, z, 10, 10, z, 20, 0, z] });
const SPLINE = 2, LINE = 0, EXTRUSION = 5;
const bottom = spline(0), top = spline(10);
const curves = [geom(SPLINE, bottom.i, bottom.r), geom(LINE, [], [20, 0, 0, 0, 0, 1]), geom(SPLINE, top.i, top.r), geom(LINE, [], [0, 0, 0, 0, 0, 1])];
// (The extrusion: its direction, then its curve's kind and the curve.)
const surfaces = [geom(EXTRUSION, [SPLINE, ...bottom.i], [0, 0, 1, ...bottom.r])];
const body: FlatBody = {
  name: "extrusion",
  ints: Int32Array.from(ints),
  reals: Float64Array.from(reals),
  curves,
  surfaces,
  vertices: Float64Array.from([0, 0, 0, 1e-6, 20, 0, 0, 1e-6, 20, 0, 10, 1e-6, 0, 0, 10, 1e-6]),
  edges: [
    { curve: 0, v0: 0, v1: 1, t0: 0, t1: 1, tolerance: 1e-6 },
    { curve: 1, v0: 1, v1: 2, t0: 0, t1: 10, tolerance: 1e-6 },
    { curve: 2, v0: 3, v1: 2, t0: 0, t1: 1, tolerance: 1e-6 },
    { curve: 3, v0: 0, v1: 3, t0: 0, t1: 10, tolerance: 1e-6 },
  ],
  faces: [{ surface: 0, reversed: false, doubleSided: false, firstLoop: 0, loopCount: 1, firstPointLoop: 0, pointLoopCount: 0 }],
  loops: [{ firstCoedge: 0, coedgeCount: 4 }],
  coedges: [{ edge: 0, forward: true }, { edge: 1, forward: true }, { edge: 2, forward: false }, { edge: 3, forward: false }],
  shells: [{ lump: 0, firstFace: 0, faceCount: 1, closed: false }],
  shellFaces: Uint32Array.from([0]),
  pointLoops: new Uint32Array(0),
  lumpCount: 1,
  transform: new Float64Array(0),
};

const got = buildF3dBody(body);
check("a spline swept straight: no note against it (not filled across its edges)", got.notes.length === 0, got.notes.join("; "));
// The spline is (20t, 20t(1-t), 0): its length ∫ √(400 + (20 - 40t)²) dt, the face that times 10 mm.
let len = 0;
for (let i = 0, n = 20000; i < n; i++) {
  const t = (i + 0.5) / n;
  len += Math.sqrt(400 + (20 - 40 * t) ** 2) / n;
}
// (Its sign is which side the loop runs round; the size is what counts.)
const area = Math.abs(measureArea(cast(got.shape as never) as never));
check("…its face exact: the spline's length × 10 mm", Math.abs(area - len * 10) < 1e-4 * len * 10, `${area} vs ${len * 10}`);
done();
