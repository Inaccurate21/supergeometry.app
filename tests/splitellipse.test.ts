// Run: npx tsx tests/splitellipse.test.ts - Split Body along a whole ellipse drawn above a 100 x 20 x 15 bar: the oval
// core comes out pi * rx * ry * 15, and the rest is the bar less that. Long thin ovals, turned ones, one wider than
// the bar (its sides cut off), and half an ellipse across the end. (A long thin oval cut pieces that overlapped: the
// core too small, the rest too big.)
import { after, bodies, check, done, near, rect, sketch, XY, profile, health } from "./kit";
import type { Shape3D } from "replicad";
import type { Feature, SketchEntity } from "../src/doc/types";

const bs = [rect("r", 0, 0, 100, 20)];
const bar: Feature[] = [sketch("s", XY(), bs), { id: "b", name: "Bar", type: "extrude", source: profile("s", bs), distance: 15, mode: "new" } as Feature];
const ellipse = (rx: number, ry: number, rotation = 0, cx = 50, more: Record<string, number> = {}) => ({ id: "e", kind: "ellipse", center: [cx, 10], rx, ry, rotation, ...more }) as unknown as SketchEntity;
const split = (e: SketchEntity): Feature[] => [
  ...bar,
  sketch("k", XY(40), [e]),
  { id: "x", name: "Split Body", type: "split", body: "b", plane: XY(), noPlane: true, lines: [{ kind: "sketch", sketch: "k", entities: ["e"] }] } as unknown as Feature,
];
const vols = () => [...bodies().values()].map((s) => Math.abs(health(s as Shape3D).volume)).sort((a, b) => a - b);
const sound = () => [...bodies().values()].every((s) => health(s as Shape3D).healthy);
const ALL = 100 * 20 * 15;
for (const [rx, ry, rot] of [[30, 6, 0], [40, 9, 0], [20, 6, 0], [6, 30 / 4, 0], [20, 5, Math.PI / 12], [8, 6, 0]]) {
  const { errors } = await after(split(ellipse(rx, ry, rot)));
  const core = Math.PI * rx * ry * 15;
  const v = vols();
  check(`an ellipse ${rx} x ${ry}${rot ? ", turned" : ""}: the core and the rest`, !errors.length && v.length === 2 && near(Math.min(...v), Math.min(core, ALL - core), 1e-3) && near(v[0] + v[1], ALL, 1e-3) && sound(), [errors, v, core]);
}
{
  // Wider than the bar (30 x 15 over a bar 20 wide): the oval's middle, and the two ends.
  const { errors } = await after(split(ellipse(30, 15)));
  const t = 2 / 3;
  const mid = 60 * 15 * (t * Math.sqrt(1 - t * t) + Math.asin(t)) * 15;
  const v = vols();
  check("an ellipse wider than the bar: its middle, and two ends", !errors.length && v.length === 3 && near(v[2], mid, 1e-3) && near(v[0], (ALL - mid) / 2, 1e-3) && near(v[1], v[0], 1e-3) && sound(), [errors, v, mid]);
}
{
  // Half an ellipse (20 x 15) centred on the end: the end piece.
  const { errors } = await after(split(ellipse(20, 15, 0, 100, { a0: Math.PI / 2, sweep: Math.PI })));
  const t = 2 / 3;
  const end = 20 * 15 * (t * Math.sqrt(1 - t * t) + Math.asin(t)) * 15;
  check("half an ellipse across the end: the end piece", !errors.length && near(vols()[0], end, 1e-3) && near(vols()[1], ALL - end, 1e-3) && sound(), [errors, vols(), end]);
}
done();
