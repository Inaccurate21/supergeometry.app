// Run: npx tsx tests/sketch15.test.ts
// Etap 15 (sketch 2):
// - L23 a control-point spline of degree 5: from its first point to its last, smoother than the cubic, built by the kernel;
// - L24 direction handles on a spline through its points: the curve leaves each point the handle's way; turned, mirrored,
//   reversed, a point added or taken away - the handles go with it; built by the kernel;
// - L36 blocks: copies of a group of curves placed (moved and turned), each following the originals - edit one, all change;
// - L34 curves projected along the sketch's normal onto a curved surface (a cylinder): heights on the surface; pieces off it left out;
// - L28 the revolve profile of a body round a line: a cylinder's is its rectangle, a cone's its triangle;
// - L37 components from one sketch: a body and a component per closed shape, biggest first, all using the sketch.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyProperties, regenerate } from "../src/kernel/engine";
import type { Feature, SketchConstraint, SketchEntity, Vec2 } from "../src/doc/types";
import { deBoor, entityPrims, ownHandle, splinePoints, splineSpanAt, type SplineDef } from "../src/sketch/curves";
import { transformEntity, mirrorXf, rotateXf } from "../src/sketch/edit";
import { splineAddPoint, splineRemovePoint, splineReverse } from "../src/sketch/sketchExtras";
import { applyRepeats, makeBlock, placeBlock, placeMotion } from "../src/sketch/repeat";
import { solve } from "../src/sketch/constraints";
import { projectOnto, type Tris } from "../src/sketch/projectOnto";
import { revolveProfile } from "../src/sketch/revolveProfile";
import { componentsFromSketch } from "../src/doc/masterSketch";
import { arrangement, materialRegions, regionRef } from "../src/sketch/regions";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
const GROUND = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] } as const;
const d2 = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// ---- L23: degree 5 ----
{
  const pts: Vec2[] = [[0, 0], [10, 20], [30, 25], [50, 0], [70, 10], [90, 30], [100, 0]];
  const d5: SplineDef = { points: pts, closed: false, mode: "control", degree: 5 };
  const d3: SplineDef = { points: pts, closed: false, mode: "control" };
  const s5 = splinePoints(pts, false, "control", 16, undefined, { degree: 5 });
  const s3 = splinePoints(pts, false, "control", 16);
  check("degree 5: starts at its first point and ends at its last", d2(s5[0], pts[0]) < 1e-9 && d2(s5[s5.length - 1], pts[6]) < 1e-9, `${s5[0]} ${s5[s5.length - 1]}`);
  let diff = 0;
  for (let i = 0; i < s5.length; i++) diff = Math.max(diff, d2(s5[i], s3[i]));
  check("…and is another curve than the cubic (pulled less towards each point)", diff > 0.5, `${diff}`);
  // Smoother: the 4th derivative (jumps in the cubic's 3rd) - the curvature changes smoothly: compare the largest jump of
  // the second difference between neighbouring samples.
  // (The 4th difference of the samples: where the cubic's 3rd derivative jumps, at its joints, it spikes.)
  const jump = (s: Vec2[]) => {
    let m = 0;
    for (let i = 2; i + 2 < s.length; i++) {
      const c = [1, -4, 6, -4, 1];
      let x = 0;
      let y = 0;
      for (let k = 0; k < 5; k++) (x += c[k] * s[i - 2 + k][0]), (y += c[k] * s[i - 2 + k][1]);
      m = Math.max(m, Math.hypot(x, y));
    }
    return m;
  };
  check("…its bend changes more smoothly than the cubic's", jump(s5) < jump(s3), `${jump(s5)} vs ${jump(s3)}`);
  // A closed one: round with no seam (the end meets the start, heading the same way).
  const ring: Vec2[] = Array.from({ length: 8 }, (_, i) => [20 * Math.cos((i * Math.PI) / 4), 20 * Math.sin((i * Math.PI) / 4)]);
  const a = deBoor(ring, true, 5, 0);
  const b = deBoor(ring, true, 5, 1 - 1e-9);
  const a1 = deBoor(ring, true, 5, 1e-6);
  const b1 = deBoor(ring, true, 5, 1 - 1e-6);
  const u: Vec2 = [a1[0] - a[0], a1[1] - a[1]];
  const v: Vec2 = [a[0] - b1[0], a[1] - b1[1]];
  const sinT = (u[0] * v[1] - u[1] * v[0]) / (Math.hypot(...u) * Math.hypot(...v));
  check("degree 5 closed: no seam", d2(a, b) < 1e-6 && Math.abs(sinT) < 1e-3 && u[0] * v[0] + u[1] * v[1] > 0, `${a} ${b} ${sinT}`);
  check("…span by span the same as the whole", d2(splineSpanAt(d5, 2, 0.5), deBoor(pts, false, 5, 2.5 / 6)) < 1e-9);
  // Built: a closed degree-5 shape extruded.
  const ents: SketchEntity[] = [{ id: "s", kind: "spline", points: ring, closed: true, mode: "control", degree: 5 }];
  const regions = materialRegions(arrangement(ents)).map(regionRef);
  const fs = [{ id: "sk", name: "sk", type: "sketch", plane: GROUND, entities: ents } as unknown as Feature, { id: "ex", name: "ex", type: "extrude", source: { kind: "profile", sketch: "sk", regions }, distance: 5, mode: "new" } as unknown as Feature];
  const r = await regenerate(fs);
  const p = await bodyProperties(fs);
  // The area inside the closed degree-5 curve, from its samples.
  const ss = entityPrims(ents[0])[0];
  let A = 0;
  const poly = (ss as { pts: Vec2[] }).pts;
  for (let i = 0; i + 1 < poly.length; i++) A += poly[i][0] * poly[i + 1][1] - poly[i + 1][0] * poly[i][1];
  A /= 2;
  check("degree 5 closed, extruded 5: built, its volume the area × 5", !r.errors.length && p.length === 1 && Math.abs(p[0].volume - 5 * A) / (5 * A) < 2e-3, `${r.errors.map((e) => e.message)} ${p[0]?.volume} vs ${5 * A}`);
}

// ---- L24: direction handles ----
{
  const pts: Vec2[] = [[0, 0], [20, 10], [40, 0], [60, 10]];
  const plain: SketchEntity = { id: "h", kind: "spline", points: pts, closed: false, mode: "fit" };
  const d: SplineDef = { points: pts, closed: false, mode: "fit" };
  const own = pts.map((_, i) => ownHandle(d, i));
  const same = { ...plain, handles: own } as SketchEntity;
  const s0 = (entityPrims(plain)[0] as { pts: Vec2[] }).pts;
  const s1 = (entityPrims(same)[0] as { pts: Vec2[] }).pts;
  let diff = 0;
  for (let i = 0; i < s0.length; i++) diff = Math.max(diff, d2(s0[i], s1[i]));
  check("handles put on where the curve already went: it hardly moves", diff < 0.6, `${diff}`);
  // A handle turned: the curve leaves point 1 straight up.
  const up = { ...plain, handles: [null, [0, 8], null, null] } as SketchEntity;
  const def: SplineDef = { points: pts, closed: false, mode: "fit", handles: [null, [0, 8], null, null] };
  const q0 = splineSpanAt(def, 1, 0);
  const q1 = splineSpanAt(def, 1, 1e-5);
  const p0 = splineSpanAt(def, 0, 1 - 1e-5);
  check("a handle straight up: the curve leaves its point straight up, through the point", d2(q0, pts[1]) < 1e-9 && Math.abs(q1[0] - q0[0]) < 1e-7 && q1[1] > q0[1], `${q0} ${q1}`);
  check("…and comes into it the same way (smooth through it)", Math.abs(p0[0] - q0[0]) < 1e-7 && p0[1] < q0[1], `${p0}`);
  check("…its first derivative 3 × the handle", Math.abs((q1[1] - q0[1]) / 1e-5 - 24) < 1e-2, `${(q1[1] - q0[1]) / 1e-5}`);
  // Mirrored over the X axis: the handle mirrored too.
  const m = transformEntity(up, mirrorXf([0, 0], [1, 0]), false) as Extract<SketchEntity, { kind: "spline" }>;
  check("mirrored: the handle mirrored with it", !!m.handles && Math.abs(m.handles[1]![0]) < 1e-9 && Math.abs(m.handles[1]![1] + 8) < 1e-9, JSON.stringify(m.handles));
  const t = transformEntity(up, rotateXf([0, 0], Math.PI / 2), false) as Extract<SketchEntity, { kind: "spline" }>;
  check("turned a quarter: the handle turned too", Math.abs(t.handles![1]![0] + 8) < 1e-9 && Math.abs(t.handles![1]![1]) < 1e-9, JSON.stringify(t.handles));
  const rev = splineReverse(up as Extract<SketchEntity, { kind: "spline" }>, []).spline;
  check("reversed: handles in the other order and the other way", JSON.stringify(rev.handles) === JSON.stringify([null, null, [-0, -8], null]) || (rev.handles![2]![1] === -8 && rev.handles![1] === null), JSON.stringify(rev.handles));
  const added = splineAddPoint(up as Extract<SketchEntity, { kind: "spline" }>, [30, 5], []).spline;
  check("a point added: one more handle place (none on it)", added.handles!.length === 5 && added.handles![2] === null && added.handles![1]![1] === 8, JSON.stringify(added.handles));
  const removed = splineRemovePoint(up as Extract<SketchEntity, { kind: "spline" }>, [20, 10], [])!.spline;
  check("the handled point taken away: its handle goes", removed.handles!.length === 3 && removed.handles!.every((h) => h === null), JSON.stringify(removed.handles));
  // Built: a closed spline with a handle, extruded.
  const loop: SketchEntity = { id: "c", kind: "spline", points: [[0, 0], [30, 0], [30, 20], [0, 20]], closed: true, mode: "fit", handles: [[5, -5], null, null, null] };
  const regions = materialRegions(arrangement([loop])).map(regionRef);
  const fs = [{ id: "sk2", name: "sk", type: "sketch", plane: GROUND, entities: [loop] } as unknown as Feature, { id: "ex2", name: "ex", type: "extrude", source: { kind: "profile", sketch: "sk2", regions }, distance: 3, mode: "new" } as unknown as Feature];
  const r = await regenerate(fs);
  const p = await bodyProperties(fs);
  check("a closed spline with a handle, extruded: built", !r.errors.length && p.length === 1 && p[0].volume > 3 * 400, `${r.errors.map((e) => e.message)} ${p[0]?.volume}`);
}

// ---- L36: blocks ----
{
  const ents: SketchEntity[] = [
    { id: "c1", kind: "circle", center: [10, 0], radius: 3 },
    { id: "l1", kind: "line", a: [5, -5], b: [15, -5] },
  ];
  let blk = makeBlock("b1", "Block 1", ["c1", "l1"], [10, -2]);
  blk = placeBlock(blk, [50, 20], 0);
  blk = placeBlock(blk, [0, 60], 90);
  const m2 = placeMotion(blk, 2)!;
  // The base point turned by the motion lands where it was placed.
  const turn = (q: Vec2, c: [number, number], deg: number): Vec2 => {
    const a = (deg * Math.PI) / 180;
    return [c[0] + (q[0] - c[0]) * Math.cos(a) - (q[1] - c[1]) * Math.sin(a), c[1] + (q[0] - c[0]) * Math.sin(a) + (q[1] - c[1]) * Math.cos(a)];
  };
  check("a copy turned 90°: as one turn round a point, the base point lands where placed", Math.abs(m2.turn - 90) < 1e-9 && d2(turn([10, -2], m2.at, m2.turn), [0, 60]) < 1e-9, JSON.stringify(m2));
  const made = applyRepeats(ents, [], [blk], true)!;
  const copies = made.entities.filter((e) => e.id.startsWith("rp-b1-"));
  const c1 = made.entities.find((e) => e.id === "rp-b1-1-0") as Extract<SketchEntity, { kind: "circle" }>;
  const c2 = made.entities.find((e) => e.id === "rp-b1-2-0") as Extract<SketchEntity, { kind: "circle" }>;
  check("two copies of a circle and a line (4 curves)", copies.length === 4, `${copies.map((e) => e.id)}`);
  check("…the first moved: its circle's middle 40 right, 22 up", d2(c1.center, [50, 22]) < 1e-9, `${c1.center}`);
  check("…the second turned 90° about its base point placed at (0, 60)", d2(c2.center, turn([10, 0], m2.at, 90)) < 1e-9 && Math.abs(d2(c2.center, [0, 60]) - 2) < 1e-9, `${c2.center}`);
  // Edit once: the original's size changed - every copy follows (the pattern links, through the solver).
  const bigger = made.entities.map((e) => (e.id === "c1" ? { ...e, radius: 5 } : e));
  const fixed: SketchConstraint[] = [...made.constraints, { id: "f", type: "dim", curves: ["c1"], prop: "radius", value: 5 } as unknown as SketchConstraint];
  const sv = solve(bigger, fixed);
  const r1 = (sv.entities.find((e) => e.id === "rp-b1-1-0") as Extract<SketchEntity, { kind: "circle" }>).radius;
  const r2 = (sv.entities.find((e) => e.id === "rp-b1-2-0") as Extract<SketchEntity, { kind: "circle" }>).radius;
  check("edit once: the original made radius 5, both copies are radius 5", Math.abs(r1 - 5) < 1e-6 && Math.abs(r2 - 5) < 1e-6, `${r1} ${r2} ok=${sv.ok}`);
  const ln = sv.entities.find((e) => e.id === "l1") as Extract<SketchEntity, { kind: "line" }>;
  const moved = sv.entities.map((e) => (e.id === "l1" ? { ...ln, b: [20, -5] as Vec2 } : e));
  const sv2 = solve(moved, [...fixed, { id: "fx", type: "fix", pts: [{ e: "l1", p: "b" }], at: [20, -5] } as unknown as SketchConstraint]);
  const cl = sv2.entities.find((e) => e.id === "rp-b1-1-1") as Extract<SketchEntity, { kind: "line" }>;
  check("…the original's line made longer: the moved copy's too", Math.abs(d2(cl.a, cl.b) - d2((sv2.entities.find((e) => e.id === "l1") as Extract<SketchEntity, { kind: "line" }>).a, [20, -5])) < 1e-5, `${JSON.stringify(cl)}`);
}

// ---- L34: projected onto a cylinder ----
{
  // A half cylinder, radius 10, along Y (-20..20), its top at z = 10: strips round it.
  const R = 10;
  const pos: number[] = [];
  const idx: number[] = [];
  const N = 90;
  for (let i = 0; i <= N; i++) {
    const a = (Math.PI * i) / N;
    pos.push(R * Math.cos(a), -20, R * Math.sin(a), R * Math.cos(a), 20, R * Math.sin(a));
  }
  for (let i = 0; i < N; i++) idx.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3);
  const mesh: Tris = { positions: pos, indices: idx };
  let k = 0;
  const line: SketchEntity = { id: "l", kind: "line", a: [-8, 0], b: [8, 0] };
  const r = projectOnto([line], GROUND, [mesh], { newId: () => `p${++k}`, step: 0.25 });
  const s = r.curves[0] as Extract<SketchEntity, { kind: "spline" }>;
  let worst = 0;
  s.points.forEach((q, i) => (worst = Math.max(worst, Math.abs(s.z![i] - Math.sqrt(R * R - q[0] * q[0])))));
  check("a line across a cylinder: one spline on its surface, each point as high as the surface there", r.curves.length === 1 && !!s.z && s.points.length > 5 && worst < 0.01, `${r.curves.length} ${s?.points.length} ${worst}`);
  check("…from end to end of the line", d2(s.points[0], [-8, 0]) < 1e-9 && d2(s.points[s.points.length - 1], [8, 0]) < 1e-9);
  // Partly off: a line beyond the cylinder is broken where it leaves it.
  const long: SketchEntity = { id: "l2", kind: "line", a: [-15, 5], b: [15, 5] };
  const r2 = projectOnto([long], GROUND, [mesh], { newId: () => `p${++k}`, step: 0.25 });
  const s2 = r2.curves[0] as Extract<SketchEntity, { kind: "spline" }>;
  check("a longer line: only its part over the body (|x| ≤ 10)", r2.curves.length === 1 && Math.abs(s2.points[0][0]) <= 10 + 1e-9 && Math.abs(s2.points[0][0]) > 9.5, `${s2?.points[0]}`);
  // A circle over it: closed, all on.
  const ring: SketchEntity = { id: "o", kind: "circle", center: [0, 0], radius: 5 };
  const r3 = projectOnto([ring], GROUND, [mesh], { newId: () => `p${++k}`, step: 0.5 });
  const s3 = r3.curves[0] as Extract<SketchEntity, { kind: "spline" }>;
  check("a circle over it: a closed curve on the surface", r3.curves.length === 1 && s3.closed && s3.z!.every((z, i) => Math.abs(z - Math.sqrt(R * R - s3.points[i][0] ** 2)) < 0.02));
  const r4 = projectOnto([{ id: "far", kind: "circle", center: [100, 0], radius: 2 }], GROUND, [mesh], { newId: () => `p${++k}` });
  check("a curve nowhere over the body: nothing, counted as missed", r4.curves.length === 0 && r4.missed === 1);
  // Built: the projected curve as a sweep path is a 3D spline the kernel takes (a sketch with it builds).
  const fs = [{ id: "sk3", name: "sk", type: "sketch", plane: GROUND, entities: [s] } as unknown as Feature];
  const rr = await regenerate(fs);
  check("…a sketch with the projected curve: built without errors", !rr.errors.length, rr.errors.map((e) => e.message).join());
}

// ---- L28: revolve profile ----
{
  // A cylinder r 5 along X from 0 to 20, as triangles (side and caps).
  const cyl = (r0: number, r1: number): Tris => {
    const pos: number[] = [];
    const idx: number[] = [];
    const N = 48;
    for (let i = 0; i < N; i++) {
      const a = (2 * Math.PI * i) / N;
      pos.push(0, r0 * Math.cos(a), r0 * Math.sin(a), 20, r1 * Math.cos(a), r1 * Math.sin(a));
    }
    pos.push(0, 0, 0, 20, 0, 0);
    const c0 = 2 * N;
    const c1 = 2 * N + 1;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      idx.push(2 * i, 2 * j, 2 * i + 1, 2 * i + 1, 2 * j, 2 * j + 1, c0, 2 * j, 2 * i, c1, 2 * i + 1, 2 * j + 1);
    }
    return { positions: pos, indices: idx };
  };
  const p = revolveProfile([cyl(5, 5)], GROUND, [0, 0], [30, 0])!;
  const want: Vec2[] = [[0, 0], [0, 5], [20, 5], [20, 0]];
  check("a cylinder r 5 × 20 round its axis: the rectangle 20 × 5", p.points.length === 4 && p.points.every((q, i) => d2(q, want[i]) < 1e-6 || d2(q, [want[i][0], -want[i][1]]) < 1e-6) && Math.abs(p.reach - 5) < 1e-9 && Math.abs(p.to - p.from - 20) < 1e-9, JSON.stringify(p.points));
  const cone = revolveProfile([cyl(0, 6)], GROUND, [0, 0], [30, 0], { side: 1 })!;
  check("a cone: a triangle (three corners on the line and the rim)", cone.points.length === 3 && d2(cone.points[1], [20, 6]) < 1e-6 && cone.points[0][0] < 1e-6, JSON.stringify(cone.points));
  // Round an axis 10 away (a ring's worth): the outline reaches 15.
  const off = revolveProfile([cyl(5, 5)], GROUND, [0, -10], [30, -10], { side: 1 })!;
  check("round a line 10 off its axis: reaches 15 (the far side)", Math.abs(off.reach - 15) < 0.05, `${off.reach}`);
}

// ---- L37: components from one sketch ----
{
  const ents: SketchEntity[] = [
    { id: "big", kind: "rect", center: [0, 0], w: 60, h: 40, rotation: 0 },
    { id: "small", kind: "circle", center: [100, 0], radius: 5 },
    { id: "mid", kind: "rect", center: [0, 80], w: 20, h: 20, rotation: 0 },
  ];
  const sk = { id: "master", name: "Master", type: "sketch", plane: GROUND, entities: ents } as unknown as Feature;
  let n = 0;
  const made = componentsFromSketch({ features: [sk] }, "master", { distance: 4, name: "Part", newId: (k) => `${k}${++n}` });
  check("three closed shapes: three steps, three components", made.features.length === 3 && made.folders.length === 3 && made.folders.every((f) => f.component && f.items.length === 1));
  check("…named Part 1..3, biggest first", made.folders.map((f) => f.name).join() === "Part 1,Part 2,Part 3");
  const r = await regenerate([sk, ...made.features]);
  const p = await bodyProperties([sk, ...made.features]);
  const v = p.map((x) => x.volume);
  check("…built: 60×40×4, 20×20×4, π5²×4", !r.errors.length && p.length === 3 && Math.abs(v[0] - 9600) < 1e-6 && Math.abs(v[1] - 1600) < 1e-6 && Math.abs(v[2] - Math.PI * 100) < 0.5, `${r.errors.map((e) => e.message)} ${v}`);
  // The sketch changed: every part follows it.
  const sk2 = { ...sk, entities: ents.map((e) => (e.id === "big" ? { ...e, w: 80 } : e)) } as unknown as Feature;
  const p2 = await bodyProperties([sk2, ...made.features]);
  check("…the master sketch's plate made 80 wide: its part 80×40×4, the others as they were", Math.abs(p2[0].volume - 12800) < 1e-6 && Math.abs(p2[1].volume - 1600) < 1e-6, `${p2.map((x) => x.volume)}`);
  let threw = "";
  try {
    componentsFromSketch({ features: [{ ...sk, entities: [{ id: "l", kind: "line", a: [0, 0], b: [1, 1] }] } as unknown as Feature] }, "master", { distance: 1, name: "P", newId: () => "x" });
  } catch (e) {
    threw = String((e as Error).message);
  }
  check("a sketch with no closed shape: refused, said", threw === "the sketch has no closed shape", threw);
}

done();
