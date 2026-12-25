// Run: npx tsx tests/filletvar.test.ts
// Fillets that are not one radius: Variable with radii in between (each where it was put, easing from one to the
// next, never past them), one law along a whole run of edges, and Asymmetric - a different distance along each face,
// an ellipse's quarter in a square corner - on straight edges, inside corners, slanted corners and round rims.
import { after, block, check, cylinder, done, extrude, health, near, poly, sketch, volume, XY } from "./kit";
import type { EdgeRef, Feature, Vec3 } from "../src/doc/types";

const K = 1 - Math.PI / 4; // what a round takes off a square corner, per radius squared and unit of length
const e = (mid: Vec3, dir: Vec3, length: number, body = "A"): EdgeRef => ({ body, mid, dir, length }) as EdgeRef;
const fillet = (edges: EdgeRef[], radius: number, more = {}): Feature => ({ id: "f", name: "f", type: "fillet", edges, radius, ...more }) as Feature;
const base = block("A", 40, 30, 20); // from the origin
const V = 40 * 30 * 20;
const edge = e([20, 30, 20], [1, 0, 0], 40);

/** The integral of the squared radius along a law made of cubics (as the engine has them), by Simpson. */
function squares(law: [number, number][]): number {
  const n = law.length;
  const h = (i: number) => law[i + 1][0] - law[i][0];
  const s = (i: number) => (law[i + 1][1] - law[i][1]) / h(i);
  const m = law.map((_, i) => (i === 0 ? s(0) : i === n - 1 ? s(n - 2) : s(i - 1) * s(i) <= 0 ? 0 : (3 * (h(i - 1) + h(i))) / ((2 * h(i) + h(i - 1)) / s(i - 1) + (h(i) + 2 * h(i - 1)) / s(i))));
  let sum = 0;
  for (let i = 0; i < n - 1; i++) {
    const r = (t: number) => (1 + 2 * t) * (1 - t) ** 2 * law[i][1] + t * (1 - t) ** 2 * h(i) * m[i] + t * t * (3 - 2 * t) * law[i + 1][1] + t * t * (t - 1) * h(i) * m[i + 1];
    const N = 200;
    for (let k = 0; k <= N; k++) sum += ((k === 0 || k === N ? 1 : k % 2 ? 4 : 2) * r(k / N) ** 2 * h(i)) / (3 * N);
  }
  return sum;
}
const sound = (r: Awaited<ReturnType<typeof after>>) => !r.errors.length && !!r.body && health(r.body).healthy;

{
  const r = await after([...base, fillet([edge], 2, { radius2: 4, mids: [{ at: 50, radius: 6 }] })]);
  const want = V - K * 40 * squares([[0, 2], [0.5, 6], [1, 4]]);
  check("2 at the start, 6 in the middle, 4 at the end: what a round of those sizes takes off", sound(r) && near(volume(r.body), want, 0.5), [volume(r.body), want, r.errors]);
  // The round's width on the top face, at the middle and near the ends: how far its edge is from the old corner.
  const lines = (r.body?.edges ?? []).map((x) => [0, 0.25, 0.5, 0.75, 1].map((u) => x.pointAt(u).toTuple() as Vec3)).filter((p) => p.every((q) => near(q[2], 20, 1e-6)) && p.every((q) => q[1] > 20 && q[1] < 29.9) && Math.abs(p[0][0] - p[4][0]) > 39);
  const mid = lines[0]?.find((q) => near(q[0], 20, 1e-3));
  check("...6 wide just at the middle", !!mid && near(30 - mid[1], 6, 1e-3), lines);
}
{
  // The same turned end for end, and a radius in the middle with the two ends alike.
  const a = await after([...base, fillet([edge], 2, { radius2: 5, mids: [{ at: 25, radius: 3 }] })]);
  const b = await after([...base, fillet([edge], 5, { radius2: 2, mids: [{ at: 75, radius: 3 }], flip: true })]);
  check("Flip ends: the radii in between turn with them", sound(a) && sound(b) && near(volume(a.body), volume(b.body), 1e-3), [volume(a.body), volume(b.body), b.errors]);
  const c = await after([...base, fillet([edge], 3, { mids: [{ at: 50, radius: 5 }] })]);
  const want = V - K * 40 * squares([[0, 3], [0.5, 5], [1, 3]]);
  check("ends of 3 with no end radius given, 5 in the middle", sound(c) && near(volume(c.body), want, 0.5), [volume(c.body), want, c.errors]);
}
{
  const bad = await after([...base, fillet([edge], 2, { radius2: 4, mids: [{ at: 120, radius: 3 }] })]);
  check("a place past the end: refused, saying so", bad.errors.some((x) => /between 0 and 100%/.test(JSON.stringify(x))), bad.errors);
}
{
  // Three straight sides of an outline with round corners between them, one law along all of the run.
  const outline = { id: "o", kind: "polyline", closed: true, points: [[0, 0], [40, 0], [40, 30], [0, 30]] };
  const sk = sketch("sk", XY(), [outline as never]);
  const plate = [sk, extrude("P", sk, 10)];
  const up = fillet([e([40, 30, 5], [0, 0, 1], 10, "P")], 8);
  const L = [32, (Math.PI / 2) * 8, 22];
  const total = L[0] + L[1] + L[2];
  const c = 8 / Math.SQRT2;
  const run = [e([16, 30, 10], [1, 0, 0], L[0], "P"), e([32 + c, 22 + c, 10], [1, -1, 0].map((x) => x / Math.SQRT2) as Vec3, L[1], "P"), e([40, 11, 10], [0, -1, 0], L[2], "P")];
  const r = await after([...plate, { ...up, id: "up" }, { ...fillet(run, 1, { radius2: 3, alongRun: true }), id: "rim" } as Feature]);
  const pts = (r.body?.edges ?? []).flatMap((x) => [x.startPoint, x.endPoint, x.pointAt(0.5)].map((p) => p.toTuple() as Vec3)).filter((p) => near(p[2], 10, 1e-6));
  const at = (x: number, y: number) => Math.min(...pts.map((p) => Math.hypot(p[0] - x, p[1] - y)));
  // (Where the first side ends, 32 of the run's length is behind: its radius there on that slope.)
  const r1 = 1 + (2 * L[0]) / total;
  const starts = at(0, 29) < 1e-3 && at(37, 0) < 1e-3;
  const other = at(0, 27) < 1e-3 && at(39, 0) < 1e-3;
  check("one law along three edges that go on from each other: 1 at one end of the run, 3 at the other, on the way at the joints", sound(r) && (starts || other) && pts.some((p) => near(p[0], 32, 0.3) && near(p[1], 30 - (starts ? r1 : 4 - r1), 0.02)), [starts, other, r1, pts.filter((p) => Math.abs(p[0] - 32) < 3 && p[1] > 20), r.errors]);
}

// ------------------------------------------------------------------ Asymmetric
{
  const r = await after([...base, fillet([edge], 4, { distance2: 2 })]);
  check("an old round that kept a bevel's second distance: a plain round of 4, as it was", sound(r) && near(volume(r.body), V - K * 16 * 40, 1e-2), [volume(r.body), r.errors]);
}
{
  const r = await after([...base, fillet([edge], 6, { uneven: 3 })]);
  const want = V - K * 40 * 18;
  check("6 along one face and 3 along the other: a quarter of an ellipse, exact", sound(r) && near(volume(r.body), want, 1e-2), [volume(r.body), want, r.errors]);
  const spots = (q: typeof r) => (q.body?.edges ?? []).map((x) => x.pointAt(0.5).toTuple() as Vec3).filter((p) => near(p[0], 20, 1e-6));
  const on = (q: typeof r, y: number, z: number) => spots(q).some((p) => near(p[1], y, 1e-6) && near(p[2], z, 1e-6));
  const f = await after([...base, fillet([edge], 6, { uneven: 3, flip: true })]);
  const one = on(r, 24, 20) && on(r, 30, 17) && on(f, 27, 20) && on(f, 30, 14);
  const two = on(f, 24, 20) && on(f, 30, 17) && on(r, 27, 20) && on(r, 30, 14);
  check("Flip sides: the two distances change faces", sound(f) && near(volume(f.body), want, 1e-2) && (one || two), [spots(r), spots(f)]);
}
{
  // The bottom edge of a step (an inside corner): filled.
  const sk = sketch("L", XY(), [poly("p", [[0, 0], [40, 0], [40, 10], [12, 10], [12, 30], [0, 30]])]);
  const r = await after([sk, extrude("A", sk, 25), fillet([e([12, 10, 12.5], [0, 0, 1], 25)], 4, { uneven: 7 })]);
  const want = (40 * 10 + 12 * 20) * 25 + K * 25 * 28;
  check("an inside corner: filled the same way", sound(r) && near(volume(r.body), want, 1e-3), [volume(r.body), want, r.errors]);
}
{
  // A corner of 60 degrees. The curve is the round of that corner stretched along the two faces, and so is what it takes.
  const h = 40 * Math.sin(Math.PI / 3);
  const sk = sketch("T", XY(), [poly("p", [[0, 0], [40, 0], [20, h]])]);
  const r = await after([sk, extrude("A", sk, 10), fillet([e([0, 0, 5], [0, 0, 1], 10)], 8, { uneven: 5 })]);
  // (The round of radius ρ leaves the faces ρ√3 from the corner and takes ρ²(√3 − π/3) there.)
  const want = (20 * h - ((8 * 5) / 3) * (Math.sqrt(3) - Math.PI / 3)) * 10;
  check("a corner of 60 degrees", sound(r) && near(volume(r.body), want, 1e-3), [volume(r.body), want, r.errors]);
}
{
  // A cylinder's rim: the section spun round the axis (Pappus).
  const r = await after([...cylinder("A", 10, 20), fillet([e([10, 0, 20], [0, 1, 0], 20 * Math.PI)], 4, { uneven: 2 })]);
  // (The corner's piece outside the ellipse's quarter, a along the radius and b along the axis: its area and its middle.)
  const piece = (a: number, b: number) => {
    const area = a * b * K;
    const fromCentre = (a * b * (a / 2) - ((Math.PI * a * b) / 4) * ((4 * a) / (3 * Math.PI))) / area; // from the quarter's centre
    return 2 * Math.PI * (10 - a + fromCentre) * area;
  };
  const wants = [Math.PI * 2000 - piece(4, 2), Math.PI * 2000 - piece(2, 4)];
  check("a cylinder's rim: the same section all round", sound(r) && wants.some((w) => near(volume(r.body), w, 1e-2)), [volume(r.body), wants, r.errors]);
}
{
  const r = await after([...base, fillet([edge, e([20, 30, 0], [1, 0, 0], 40), e([40, 15, 20], [0, 1, 0], 30)], 3, { uneven: 5 })]);
  check("three edges, two of them meeting at a corner: one sound body", sound(r) && volume(r.body) < V - K * 15 * 100, [volume(r.body), r.errors]);
  const s = await after([...base, fillet([edge], 6, { uneven: 3, g2: true })]);
  check("Smooth and asymmetric together: taken off more than the ellipse's quarter's half, sound", sound(s) && volume(s.body) < V && volume(s.body) > V - 40 * 18 * 0.5, [volume(s.body), s.errors]);
}
done();
