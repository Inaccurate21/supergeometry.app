// Generated parts: a knurled grip, a toothed pulley pair with its belt, a print-in-place hinge, print supports.
import { beltLength, convexHull, knuckleSpans, knurlTeeth, pulleySizes, supportSpots } from "../src/kernel/generators";
import { after, bodies, block, check, done, volume, XY } from "./kit";
import type { Feature } from "../src/doc/types";

check("knurl: about one tooth per pitch round", knurlTeeth(20, 1) === Math.round((Math.PI * 20) / 1) || knurlTeeth(20, 1) > 50, knurlTeeth(20, 1));
const p20 = pulleySizes(20);
check("GT2 20 teeth: pitch Ø 12.73, outside 12.22", Math.abs(p20.pitchD - 12.732) < 0.01 && Math.abs(p20.outsideD - 12.224) < 0.01, p20);
check("open belt between equal pulleys = 2C + πd", Math.abs(beltLength(10, 10, 50) - (100 + Math.PI * 10)) < 1e-9, beltLength(10, 10, 50));
const hull = convexHull([[0, 0], [2, 0], [2, 2], [0, 2], [1, 1], [1, 0.5]]);
check("convex hull drops the inside points", hull.length === 4, hull);
const spans = knuckleSpans(30, 5, 0.4);
check("5 knuckles, gaps between them, end to end", spans.length === 5 && Math.abs(spans[0][0]) < 1e-9 && Math.abs(spans[4][1] - 30) < 1e-9 && spans[1][0] > spans[0][1], spans);

// A 10×10 plate 5 up (the part's lowest point at 0, elsewhere): its underside overhangs, so it needs supports under it down to z=0.
{
  const v = [0, 0, 5, 10, 0, 5, 10, 10, 5, 0, 10, 5, 50, 50, 0]; // (+ a point on the bed, away from it)
  const t = [0, 2, 1, 0, 3, 2]; // facing down
  const s = supportSpots(v, t, 45, 3);
  check("supports under a down-facing plate", s.length > 4 && s.every((p) => Math.abs(p.top[2] - 5) < 1e-6 && p.foot <= 5), s.length);
  const up = supportSpots(v, [0, 1, 2, 0, 2, 3], 45, 3);
  check("none under a face that looks up", up.length === 0, up.length);
}

const gen = (extra: Record<string, unknown>) => ({ id: "G", name: "G", type: "generator", plane: XY(), ...extra }) as unknown as Feature;
{
  const r = await after([gen({ kind: "knurl", diameter: 20, length: 15, pitch: 1.5, depth: 0.5, pattern: "straight" })], "G");
  const v = volume(r.body);
  check("straight knurl builds, a bit under the plain round", !r.err && v > Math.PI * 9.5 ** 2 * 15 * 0.9 && v < Math.PI * 100 * 15, [r.err, v]);
}
{
  const r = await after([gen({ kind: "knurl", diameter: 20, length: 15, pitch: 1.5, depth: 0.5, pattern: "diamond", bore: 6 })], "G");
  check("diamond knurl with a bore builds", !r.err && volume(r.body) > 1000, [r.err, volume(r.body)]);
}
{
  // At pitches where the two twisted knurls meet only along a seam, the knurl is made straight and the step says so -
  // not a body of next to no volume.
  for (const pitch of [2.25, 2.5]) {
    const r = await after([gen({ kind: "knurl", diameter: 20, length: 15, pitch, depth: 0.5, pattern: "diamond" })], "G");
    const notes = (r.r.notes ?? []).map((n) => n.message).join(" ");
    check(`diamond knurl at pitch ${pitch}: a real part (straight, and said - or diamond)`, !r.err && volume(r.body) > Math.PI * 9.5 ** 2 * 15 * 0.9 && (/could not be made/.test(notes) || r.body.faces.length > 100), [r.err, volume(r.body), notes]);
  }
}
{
  // Ø 30 at a pitch of 1.2: the diamond knurl is made, a little less than the plain round and more than its roots.
  // (It broke the geometry engine: the two twisted knurls had their ends on the same planes.)
  const r = await after([gen({ kind: "knurl", diameter: 30, length: 15, pitch: 1.2, depth: 0.5, pattern: "diamond" })], "G");
  const notes = (r.r.notes ?? []).map((n) => n.message).join(" ");
  const v = volume(r.body);
  check("diamond knurl Ø 30, pitch 1.2: made as a diamond", !r.err && !/could not be made/.test(notes) && v > Math.PI * 14.5 ** 2 * 15 && v < Math.PI * 15 ** 2 * 15 && r.body.faces.length > 100, [r.err, v, notes, r.body?.faces.length]);
}
{
  const r = await after([gen({ kind: "pulley", teeth: 20, width: 6, flanges: true, bore: 5, teeth2: 40, centres: 60, belt: true })], "G");
  const all = bodies();
  check("pulley, second pulley and belt", !r.err && volume(all.get("G")) > 0 && volume(all.get("G:2")) > volume(all.get("G")) && volume(all.get("G:3")) > 0, [r.err, [...all.keys()]]);
}
{
  const r = await after([gen({ kind: "hinge", length: 30, leaf: 20, thick: 2, knuckles: 5, pin: 3, clearance: 0.3 })], "G");
  const all = bodies();
  const a = all.get("G");
  const b = all.get("G:2");
  let apart = false;
  try {
    apart = !!a && !!b && volume(a.intersect(b)) < 1e-6;
  } catch (e) {
    apart = false;
  }
  check("hinge: two leaves that don't touch", !r.err && volume(a) > 0 && volume(b) > 0 && apart, [r.err, volume(a), volume(b)]);
}
{
  // A T: a 30×30 slab on a 10×10 post, the slab's underside hangs over.
  const fs = [...block("P", 10, 10, 10, [10, 10, 0]), ...block("T", 30, 30, 3, [0, 0, 10])].map((f) => ({ ...f }));
  const join = fs.map((f) => (f.id === "T" ? ({ ...f, mode: "join" } as Feature) : f));
  const sup = { id: "S", name: "S", type: "supports", body: "P", angle: 45, spacing: 4, column: 1.5, tip: 0.6 } as unknown as Feature;
  const r = await after([...join, sup], "S");
  check("supports under the overhang", !r.err && volume(r.body) > 0, [r.err, r.errors]);
}
{
  // Pattern from a list: a 10 mm cube, copies at three offsets.
  const { parseOffsets } = await import("../src/sketch/sketchExtras");
  const offs = parseOffsets("x;y;z\n20;0\n0\t30\t0\n40,40,5");
  check("offsets read (Z optional)", JSON.stringify(offs) === JSON.stringify([[20, 0, 0], [0, 30, 0], [40, 40, 5]]), offs);
  const pat = { id: "P", name: "P", type: "transform", bodies: ["B"], copy: true, op: { kind: "points", offsets: offs } } as unknown as Feature;
  const r = await after([...block("B", 10, 10, 10), pat]);
  const all = [...bodies().keys()];
  check("three copies from the list", !r.err && all.filter((k) => k.startsWith("P:B:")).length === 3, [r.err, all]);
  const c = bodies().get("P:B:2")!.boundingBox.bounds;
  check("…the last 40, 40, 5 off", Math.abs(c[0][0] - 40) < 1e-6 && Math.abs(c[0][2] - 5) < 1e-6, c);
}
{
  // A cam: an off-centre disc (radius 10, its middle 3 off the axis) turning about Z; a follower above it along +X.
  const { camTable, camAt, effective } = await import("../src/assembly/joints");
  const pts: number[] = [];
  for (let k = 0; k < 360; k++) pts.push(3 + 10 * Math.cos((k * Math.PI) / 180), 10 * Math.sin((k * Math.PI) / 180), 0);
  const hinge = { id: "h", name: "h", type: "hinge" as const, a: "G", b: "C", origin: [0, 0, 0] as [number, number, number], axis: [0, 0, 1] as [number, number, number] };
  const t = camTable(pts, hinge, [1, 0, 0], 1);
  check("cam: no lift at 0°, down 6 at 180° (the eccentric's whole throw)", Math.abs(t[0]) < 1e-9 && Math.abs(t[180] + 6) < 0.02, [t[0], t[90], t[180]]);
  check("between degrees, and past a turn", Math.abs(camAt(t, 540) - t[180]) < 1e-9 && Math.abs(camAt(t, 90.5) - (t[90] + t[91]) / 2) < 1e-9);
  const slide = { id: "s", name: "s", type: "slide" as const, a: "G", b: "F", origin: [13, 0, 0] as [number, number, number], axis: [1, 0, 0] as [number, number, number], drive: { joint: "h", ratio: 1, cam: t } };
  const v = effective([hinge, slide], { h: 180 });
  check("the follower follows the cam's turn", Math.abs(v.s - t[180]) < 1e-9, v);
}
done();
