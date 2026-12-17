// A circle seen edge on (a cylinder's end in its front view) is a straight edge of the view: the drawing's tools
// that ask for a straight edge (Length, Angle, Centreline...) take it. A circle seen face on stays a circle.
import { viewEdge } from "../src/kernel/viewLines";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${msg}`);
  if (!ok) failed++;
};

// Edge on: the run goes from one end to the other and folds back, all on y = 5.
const flat: [number, number][] = [];
for (let i = 0; i <= 32; i++) flat.push([10 * Math.cos((i / 32) * 2 * Math.PI), 5]);
const e = viewEdge("circle", flat);
check(!!e && !("c" in e!), `edge on: a straight edge (${JSON.stringify(e)})`);
check(!!e && Math.abs(Math.hypot(e!.a[0] - e!.b[0], e!.a[1] - e!.b[1]) - 20) < 1e-3, "edge on: as long as the circle is wide (20)");

// Face on: still a circle, its centre and radius.
const round: [number, number][] = [];
for (let i = 0; i <= 32; i++) round.push([3 + 10 * Math.cos((i / 32) * 2 * Math.PI), 4 + 10 * Math.sin((i / 32) * 2 * Math.PI)]);
const c = viewEdge("circle", round) as { c?: [number, number]; r?: number } | undefined;
check(!!c?.c && Math.abs(c.r! - 10) < 1e-3 && Math.abs(c.c![0] - 3) < 1e-3, `face on: a circle (${JSON.stringify(c)})`);

// The same run as a curve of another kind (how the mesh's lines name a circle not seen face on): straight too.
const o = viewEdge("other", flat);
check(!!o && !("c" in o!) && Math.abs(Math.hypot(o!.a[0] - o!.b[0], o!.a[1] - o!.b[1]) - 20) < 1e-3, `edge on, as "other": a straight edge (${JSON.stringify(o)})`);
// A curve seen slanting (an ellipse) is no straight edge.
const ell: [number, number][] = [];
for (let i = 0; i <= 32; i++) ell.push([10 * Math.cos((i / 32) * 2 * Math.PI), 3 * Math.sin((i / 32) * 2 * Math.PI)]);
check(viewEdge("other", ell) === undefined, "an ellipse: no edge");

// A line is a line.
const l = viewEdge("line", [[0, 0], [4, 0]]);
check(!!l && l.b[0] === 4, "a line");

if (failed) {
  console.log(`${failed} failed`);
  process.exit(1);
}
console.log("all passed");
