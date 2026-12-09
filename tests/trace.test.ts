// Run: npx tsx tests/trace.test.ts
// Trace: a picture's dark shapes made sketch curves at the picture's size.
import { greyOf, otsu, traceLoops, traceToCurves } from "../src/sketch/trace";
import type { SketchEntity } from "../src/doc/types";

let failed = 0;
const check = (name: string, ok: boolean, info?: unknown) => {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, ok ? "" : JSON.stringify(info));
};
let n = 0;
const id = () => `t${n++}`;

// A 200 x 100 picture, white, with a black 80 x 40 box (pixels 20..99 across, 30..69 down) and a black disc of
// radius 25 round (150, 50).
const W = 200;
const H = 100;
const rgba = new Uint8ClampedArray(W * H * 4).fill(255);
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const box = x >= 20 && x < 100 && y >= 30 && y < 70;
    const disc = Math.hypot(x + 0.5 - 150, y + 0.5 - 50) <= 25;
    if (box || disc) for (let c = 0; c < 3; c++) rgba[4 * (y * W + x) + c] = 20;
  }
const grey = greyOf(rgba, W, H);
const th = otsu(grey);
check("the threshold falls between the black and the white", th >= 20 && th < 255, th);
const loops = traceLoops(grey, W, H, th);
check("two shapes: two outlines", loops.length === 2, loops.length);

// The picture 400 mm wide (2 mm a pixel), its middle at the origin.
const es = traceToCurves(grey, W, H, 400, 200, { id });
const lines = es.filter((e) => e.kind === "line") as Extract<SketchEntity, { kind: "line" }>[];
const rounds = es.filter((e) => e.kind === "circle" || e.kind === "arc" || e.kind === "spline");
const long = lines.filter((l) => Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) > 20);
check("the box: four long straight sides", long.length === 4, lines.map((l) => Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1])));
const xs = long.flatMap((l) => [l.a[0], l.b[0]]);
const ys = long.flatMap((l) => [l.a[1], l.b[1]]);
check("…about 160 x 80 mm (80 x 40 pixels at 2 mm), within 2 pixels", Math.abs(Math.max(...xs) - Math.min(...xs) - 160) <= 4 && Math.abs(Math.max(...ys) - Math.min(...ys) - 80) <= 4, [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]);
check("…where it is: its left side near x = -160 (pixel 20 of 200, 2 mm each)", Math.abs(Math.min(...xs) + 160) <= 3, Math.min(...xs));
const disc = es.find((e) => e.kind === "circle") as Extract<SketchEntity, { kind: "circle" }> | undefined;
check("the disc: a circle", !!disc, es.map((e) => e.kind));
if (disc) check("…radius about 50 mm, round (100, 0)", Math.abs(disc.radius - 50) < 3 && Math.abs(disc.center[0] - 100) < 3 && Math.abs(disc.center[1]) < 3, disc);
check("nothing else much (no specks)", es.length <= 12, es.length);
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
