// Run: npx tsx tests/rest23rigid.test.ts
// Etap 23: parts falling with their own density. A seesaw - a plank lying across a narrow block standing still, a
// box of the same size on each end: with both the same stuff it stays level (nearly); with steel on the left and
// plastic on the right the plank's left end goes down, as a real one does.
// Then: a hinge holding a bar while it falls (a pendulum), a spring a box hangs on, a steady push, a motor.
import { check, done } from "./kit";
import { simulate, type RigidPart } from "../src/assembly/rigid";
import type { Vec3 } from "../src/doc/types";

const ok = (cond: boolean, what: string) => check(what, cond);

function box(lo: Vec3, hi: Vec3): { positions: number[]; indices: number[] } {
  const P: number[] = [];
  for (let i = 0; i < 8; i++) P.push(i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]);
  const F = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  const I: number[] = [];
  for (const [a, b, c, d] of F) I.push(a, b, c, a, c, d);
  return { positions: P, indices: I };
}
const z = (r: ReturnType<typeof simulate>, id: string, p: Vec3) => {
  const m = r.moves.get(id)?.matrix;
  return m ? m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14] : p[2];
};

function seesaw(left?: number, right?: number, plank?: number) {
  const parts: RigidPart[] = [
    { id: "pivot", ...box([-3, -20, 0], [3, 20, 10]), dynamic: false },
    { id: "plank", ...box([-50, -20, 10], [50, 20, 12]), dynamic: true, density: plank },
    { id: "L", ...box([-49, -5, 12], [-39, 5, 22]), dynamic: true, density: left },
    { id: "R", ...box([39, -5, 12], [49, 5, 22]), dynamic: true, density: right },
  ];
  const r = simulate(parts, { bounce: 0, friction: 0.8, floor: 0, maxTime: 4 });
  // (The plank's ends: the boxes may slide off once it tips; the end that went down stays down.)
  return { l: z(r, "plank", [-50, 0, 11]), r: z(r, "plank", [50, 0, 11]) };
}

{
  const same = seesaw();
  ok(Math.abs(same.l - same.r) < 3, `same stuff: left ${same.l.toFixed(2)}, right ${same.r.toFixed(2)} (level)`);
  const steel = seesaw(7850, 1240, 1240);
  ok(steel.l < steel.r - 10, `steel left, plastic right: left ${steel.l.toFixed(2)} below right ${steel.r.toFixed(2)}`);
  const other = seesaw(1240, 7850, 1240);
  // (The plank with no density of its own among parts that have one: theirs on average - it stays on the pivot.)
  const none = seesaw(7850, 1240);
  ok(none.l < none.r - 10 && none.l > -0.5 && none.r > 5, `plank with none: left ${none.l.toFixed(2)}, right ${none.r.toFixed(2)}`);
  ok(other.r < other.l - 10, `the other way round: right ${other.r.toFixed(2)} below left ${other.l.toFixed(2)}`);
}

const at = (r: ReturnType<typeof simulate>, id: string, p: Vec3): Vec3 => {
  const m = r.moves.get(id)?.matrix;
  return m ? [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]] : p;
};

{
  // A bar 100 long lying along X, hinged to the world at its left end round Y, well above the floor: it swings down
  // round the hinge, the hinge's point staying put, its far end below.
  const parts: RigidPart[] = [{ id: "bar", ...box([0, -5, 495], [100, 5, 505]), dynamic: true }];
  const r = simulate(parts, { floor: 0, maxTime: 0.4, joints: [{ a: "bar", at: [0, 0, 500], axis: [0, 1, 0] }] });
  const pin = at(r, "bar", [0, 0, 500]);
  const tip = at(r, "bar", [100, 0, 500]);
  const off = Math.hypot(pin[0], pin[1], pin[2] - 500);
  ok(off < 1, `hinge point kept: ${pin.map((v) => v.toFixed(2))} (off ${off.toFixed(3)} mm)`);
  ok(tip[2] < 450 && Math.abs(tip[1]) < 0.5 && Math.abs(Math.hypot(tip[0], tip[2] - 500) - 100) < 1.5, `tip swung down round the hinge: ${tip.map((v) => v.toFixed(2))}`);
  // A ball joint instead: it swings too, the point kept.
  const b = simulate(parts, { floor: 0, maxTime: 0.4, joints: [{ a: "bar", at: [0, 0, 500] }] });
  const pb = at(b, "bar", [0, 0, 500]);
  ok(Math.hypot(pb[0], pb[1], pb[2] - 500) < 1 && at(b, "bar", [100, 0, 500])[2] < 450, `ball joint: point ${pb.map((v) => v.toFixed(2))}, tip ${at(b, "bar", [100, 0, 500]).map((v) => v.toFixed(1))}`);
}

{
  // A 10 mm cube of water (1 g) on a spring of 0.001 N/mm from a point above it: it settles 9.81 mm lower
  // (m g / k), well above the floor.
  const parts: RigidPart[] = [{ id: "cube", ...box([-5, -5, 495], [5, 5, 505]), dynamic: true, density: 1000 }];
  const r = simulate(parts, { floor: 0, maxTime: 8, springs: [{ a: "cube", at: [0, 0, 505], to: [0, 0, 600], stiffness: 0.001, damping: 0.0002 }] });
  const dz = at(r, "cube", [0, 0, 500])[2] - 500;
  ok(Math.abs(dz + 9.81) < 0.6, `hangs ${(-dz).toFixed(2)} mm lower on the spring (m g / k = 9.81)`);
}

{
  // A steady push of 0.01 N on 1 g, sideways, on ice: 10 m/s², 1.25 m in half a second.
  const parts: RigidPart[] = [{ id: "cube", ...box([-5, -5, 0], [5, 5, 10]), dynamic: true, density: 1000, force: [0.01, 0, 0] }];
  const r = simulate(parts, { floor: 0, friction: 0, maxTime: 0.5 });
  const dx = at(r, "cube", [0, 0, 5])[0];
  ok(Math.abs(dx - 1250) < 60, `pushed ${dx.toFixed(1)} mm in 0.5 s (1250)`);
}

{
  // A paddle driven round Z at 90°/s for 1 s: a quarter turn - and the box standing in its way is pushed along.
  const parts: RigidPart[] = [
    { id: "paddle", ...box([0, -2, 0], [60, 2, 10]), dynamic: false, motor: { origin: [0, 0, 0], axis: [0, 0, 1], speed: 90 } },
    { id: "box", ...box([30, 10, 0], [40, 20, 10]), dynamic: true },
  ];
  const r = simulate(parts, { floor: 0, friction: 0.3, maxTime: 1 });
  const m = r.moves.get("paddle");
  ok(!!m && Math.abs(m.angle - 90) < 2 && Math.abs(Math.abs(m.axis[2]) - 1) < 1e-6, `paddle turned ${m?.angle.toFixed(2)}° round Z`);
  const bx = at(r, "box", [35, 15, 5]);
  ok(Math.hypot(bx[0] - 35, bx[1] - 15) > 5, `the box in its way pushed to ${bx.map((v) => v.toFixed(1))}`);
}

// ---- the contacts' limits (etap 23) ----
/** A closed box with walls `w` thick, hollow inside (the inner box wound inward). */
function hollow(lo: Vec3, hi: Vec3, w: number) {
  const o = box(lo, hi);
  const i = box([lo[0] + w, lo[1] + w, lo[2] + w], [hi[0] - w, hi[1] - w, hi[2] - w]);
  const I: number[] = [];
  for (let k = 0; k < i.indices.length; k += 3) I.push(i.indices[k] + 8, i.indices[k + 2] + 8, i.indices[k + 1] + 8);
  return { positions: [...o.positions, ...i.positions], indices: [...o.indices, ...I] };
}
{
  // A 6 mm cube dropped 100 mm onto a big hollow box standing still, its walls 0.4 mm: it lands on the lid, not
  // through it (sampled finely enough, stepped finely enough for the thin wall).
  const parts: RigidPart[] = [
    { id: "case", ...hollow([-60, -60, 0], [60, 60, 30], 0.4), dynamic: false },
    { id: "cube", ...box([7, 11, 130], [13, 17, 136]), dynamic: true },
  ];
  const r = simulate(parts, { floor: 0, bounce: 0, maxTime: 2 });
  const bottom = z(r, "cube", [10, 14, 130]);
  ok(Math.abs(bottom - 30) < 0.3, `cube on a 0.4 mm lid: its bottom at ${bottom.toFixed(3)} (the lid's top at 30)`);
}
{
  // Two boxes in each other where they start (5 mm deep). Left to each other as before; with "push apart" they are
  // moved apart first - the least way (up/down, 5 mm), then fall and lie one on the other.
  const parts = (): RigidPart[] => [
    { id: "low", ...box([-20, -20, 0], [20, 20, 10]), dynamic: true },
    { id: "high", ...box([-10, -10, 5], [10, 10, 15]), dynamic: true },
  ];
  const left = simulate(parts(), { floor: 0, bounce: 0, maxTime: 1 });
  ok(left.inEachOther.length === 1 && left.pushedApart.length === 0, `left to each other: ${JSON.stringify([left.inEachOther, left.pushedApart])}`);
  const r = simulate(parts(), { floor: 0, bounce: 0, maxTime: 3, separate: true });
  const hb = z(r, "high", [0, 0, 5]), lt = z(r, "low", [0, 0, 10]), lb = z(r, "low", [0, 0, 0]);
  ok(r.inEachOther.length === 0 && r.pushedApart.length === 1 && Math.abs(lb) < 0.1 && Math.abs(hb - lt) < 0.2 && Math.abs(lt - 10) < 0.2, `pushed apart: low ${lb.toFixed(3)}–${lt.toFixed(3)}, high's bottom ${hb.toFixed(3)}; ${JSON.stringify([r.inEachOther, r.pushedApart])}`);
}
{
  // The longest time given: a cube spinning on ice, never still, is played 20 s (more than the 8 s there were).
  const parts: RigidPart[] = [{ id: "c", ...box([-5, -5, 0], [5, 5, 10]), dynamic: true, motor: undefined, force: [0.0005, 0, 0] }];
  const r = simulate(parts, { floor: 0, friction: 0, maxTime: 20 });
  ok(Math.abs(r.time - 20) < 0.05 && !r.rested, `played ${r.time.toFixed(2)} s`);
}

// Two copies of one box in one place, face on face (26.12): no surface point of either is deeper in the other than a
// hair, yet they are in each other. Left as they are, they are said to be in each other; with "push apart" one is
// moved out the shortest way (up: they overlap 10 in z, 20 across) and they fall and rest one on the other.
{
  const twin = (): RigidPart[] => [
    { id: "a", ...box([0, 0, 0], [20, 20, 10]), dynamic: true },
    { id: "b", ...box([0, 0, 0], [20, 20, 10]), dynamic: true },
  ];
  const left = simulate(twin(), { bounce: 0, friction: 0.8, floor: 0, maxTime: 2 });
  ok(left.inEachOther.length === 1 && left.pushedApart.length === 0, `same place, left: said to be in each other (${JSON.stringify(left.inEachOther)})`);
  const apart = simulate(twin(), { bounce: 0, friction: 0.8, floor: 0, maxTime: 3, separate: true });
  const tops = ["a", "b"].map((id) => z(apart, id, [10, 10, 10])).sort((x, y) => x - y);
  ok(apart.pushedApart.length === 1 && apart.inEachOther.length === 0, `same place, push apart: pushed apart (${JSON.stringify(apart.pushedApart)})`);
  ok(Math.abs(tops[0] - 10) < 0.5 && Math.abs(tops[1] - 20) < 0.5, `… and resting one on the other: tops at ${tops.map((t) => t.toFixed(2)).join(" and ")} (10 and 20)`);
}

done();
