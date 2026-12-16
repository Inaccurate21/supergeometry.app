// Run: npx tsx tests/pushfollows.test.ts - a face pushed out (or tilted about
// a line in it) after an earlier step tilted it, then that earlier tilt
// changed: the push stays a push, square to the face as it is now (it was
// taken for a slide: a sheared move, or "Sliding or turning a face within its
// plane..." on a body with a round face); the tilt stays a tilt. The earlier
// tilt turned to 0 or switched off: the push still finds its face.
import { after, bodies, check, done, near, rect, circle, sketch, XY, profile, health } from "./kit";
import { measureVolume, type Shape3D } from "replicad";
import type { Feature, Vec3 } from "../src/doc/types";

const D = (a: number) => (a * Math.PI) / 180;
const P = 3; // the push
for (const hole of [false, true]) {
  const es = [rect("r", 0, 0, 40, 30), ...(hole ? [circle("h", 15, 15, 4)] : [])];
  const v0 = (hole ? 1200 - Math.PI * 16 : 1200) * 20;
  const base: Feature[] = [sketch("s", XY(), es), { id: "b", name: "Block", type: "extrude", source: profile("s", es, (rs) => rs.filter((r) => r.a > 500)), distance: 20, mode: "new" } as Feature];
  const tilt = (a: number): Feature => ({ id: "t", name: "Tilt", type: "moveFace", face: { body: "b", center: [40, 15, 10], normal: [1, 0, 0], area: 600 }, translate: [0, 0, 0], rotate: { origin: [40, 15, 10], axis: [0, 0, 1], angle: a } }) as Feature;
  // Made after a 5° tilt, from the face as it was then.
  const n5: Vec3 = [Math.cos(D(5)), Math.sin(D(5)), 0];
  const ref = { body: "b", center: [40, 15, 10] as Vec3, normal: n5, area: 600 / Math.cos(D(5)), step: "t" };
  const push: Feature = { id: "p", name: "Push", type: "moveFace", face: ref, translate: [P * n5[0], P * n5[1], 0] } as Feature;
  const lean: Feature = { id: "l", name: "Lean", type: "moveFace", face: ref, translate: [0, 0, 0], rotate: { origin: [40, 15, 10], axis: [-n5[1], n5[0], 0], angle: 4 } } as Feature;
  const w = hole ? "with a hole" : "plain";
  for (const a of [5, 8, -3, 0, "off"] as const) {
    const t = a === "off" ? { ...tilt(5), suppressed: true } : tilt(a);
    const ang = a === "off" ? 0 : a;
    let { errors } = await after([...base, t, push]);
    let b = bodies().get("b") as Shape3D;
    let v = b ? Math.abs(measureVolume(b)) : NaN;
    check(`${w}, first tilt ${a}: the push adds its face times ${P}`, !errors.length && near(v - v0, (P * 600) / Math.cos(D(ang)), 1e-6), [errors, v - v0]);
    await after([...base, t]);
    const x0 = (bodies().get("b") as Shape3D).boundingBox.bounds[1][0];
    ({ errors } = await after([...base, t, lean]));
    b = bodies().get("b") as Shape3D;
    v = b ? Math.abs(measureVolume(b)) : NaN;
    const out = b ? b.boundingBox.bounds[1][0] - x0 : NaN;
    check(`${w}, first tilt ${a}: the lean about its middle line keeps the volume, its top edge out`, !errors.length && near(v, v0, 1e-6) && near(out, 10 * Math.tan(D(4)) * Math.cos(D(ang)), 0.05) && health(b).healthy, [errors, v - v0, out]);
  }
}
// A ball standing in a block's top (its middle 7 above the top, 15 round, its foot 8 down in the block): the top pushed
// down 1 was refused as breaking the body in two (the cut went through the ball). Now the ball carries on whole: the
// slab taken is the block's 40 x 40 less the ball's round between 9 and 10 up.
{
  const sq = sketch("sq", XY(), [rect("sr", -20, -20, 20, 20)]);
  const arc = { id: "a", kind: "arc", a: [0, 2], m: [15, 17], b: [0, 32] } as any;
  const es = [arc, { id: "l", kind: "polyline", points: [[0, 32], [0, 2]], closed: false } as any];
  const ballXZ = { origin: [0, 0, 0] as Vec3, xDir: [1, 0, 0] as Vec3, normal: [0, -1, 0] as Vec3 };
  const steps: Feature[] = [sq, { id: "E", name: "E", type: "extrude", source: profile("sq", (sq as any).entities), distance: 10, mode: "new" } as Feature, sketch("bd", ballXZ, es), { id: "D", name: "D", type: "revolve", source: profile("bd", es), axis: { origin: [0, 0, 0], dir: [0, 0, 1] }, angle: 360, mode: "join", target: "E" } as Feature];
  const a = await after(steps, "E");
  const top = a.r.bodies[0].faces.find((f: any) => f.type === "PLANE" && f.normal[2] > 0.99 && near(f.center[2], 10, 1e-6))!;
  const v0 = measureVolume(a.body!);
  const push = () => ({ id: "M", name: "M", type: "moveFace", face: { body: "E", center: top.center, normal: top.normal, area: top.area, step: top.step, curve: top.curve }, translate: [0, 0, -1] }) as Feature;
  const want = 1600 - Math.PI * (225 - (Math.pow(10 - 17, 3) - Math.pow(9 - 17, 3)) / 3);
  const r = await after([...steps, push()], "E");
  check("a block's top pushed down beside a ball standing in it: the ball stays whole", !r.err && near(v0 - measureVolume(r.body!), want, 1e-3) && health(r.body!).healthy, `${r.err} ${v0 - measureVolume(r.body!)} want ${want}`);
}
// A cup turned from a profile with a rounded foot: its bottom pushed in 1, then that face pushed back out 1. The round
// foot was carried on straight, and the cup came out 57 mm3 bigger than it began. Now it is back as it was, or refused.
{
  const arc = { id: "a", kind: "arc", a: [30, 0], m: [33.5355, 1.4645], b: [35, 5] } as any;
  const es = [{ id: "p", kind: "polyline", points: [[0, 0], [30, 0]], closed: false } as any, arc, { id: "q", kind: "polyline", points: [[35, 5], [40, 70], [0, 70], [0, 0]], closed: false } as any];
  const cupXZ = { origin: [0, 0, 0] as Vec3, xDir: [1, 0, 0] as Vec3, normal: [0, -1, 0] as Vec3 };
  const steps: Feature[] = [sketch("cs", cupXZ, es), { id: "C", name: "C", type: "revolve", source: profile("cs", es), axis: { origin: [0, 0, 0], dir: [0, 0, 1] }, angle: 360, mode: "new" } as Feature];
  const a = await after(steps, "C");
  const v0 = measureVolume(a.body!);
  const bot = a.r.bodies[0].faces.find((f: any) => f.type === "PLANE" && f.normal[2] < -0.99)!;
  const m1 = { id: "M1", name: "M1", type: "moveFace", face: { body: "C", center: bot.center, normal: bot.normal, area: bot.area, step: bot.step, curve: bot.curve }, translate: [0, 0, 1] } as Feature;
  const b = await after([...steps, m1], "C");
  const bot2 = b.r.bodies[0].faces.find((f: any) => f.type === "PLANE" && f.normal[2] < -0.99)!;
  const m2 = { id: "M2", name: "M2", type: "moveFace", face: { body: "C", center: bot2.center, normal: bot2.normal, area: bot2.area, step: bot2.step, curve: bot2.curve }, translate: [0, 0, -1] } as Feature;
  const r = await after([...steps, m1, m2], "C");
  check("a cup's bottom pushed in and back out: as it was, or refused", !b.err && (!!r.err || near(measureVolume(r.body!), v0, v0 * 1e-6)), `${b.err} ${r.err} ${r.body ? measureVolume(r.body) - v0 : ""}`);
}

done();
