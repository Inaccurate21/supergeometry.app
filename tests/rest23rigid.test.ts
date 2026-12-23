// Run: npx tsx tests/rest23rigid.test.ts
// Etap 23: parts falling with their own density. A seesaw - a plank lying across a narrow block standing still, a
// box of the same size on each end: with both the same stuff it stays level (nearly); with steel on the left and
// plastic on the right the plank's left end goes down, as a real one does.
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

done();
