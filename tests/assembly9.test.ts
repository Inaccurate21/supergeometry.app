// Run: npx tsx tests/assembly9.test.ts
// Etap 9: rigid groups, limits found by running a joint into what is in its way, rack and pinion, a point's path,
// parts dropped until they rest, a body's mass given by hand.
import { dropDistance, findLimits, momentsOf, rackRatio, rigidJoints, traceCsv, tracePath } from "../src/assembly/assembly9";
import { apply, solve, type Joint } from "../src/assembly/joints";
import { penetrates, Solid } from "../src/assembly/contact";
import { bodyMass } from "../src/bim/materials";
import type { ProjectDoc, Vec3 } from "../src/doc/types";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, info: unknown = "") => {
  if (ok) passed++;
  else failed++;
  console.log(ok ? "ok  " : "FAIL", name, typeof info === "string" ? info : JSON.stringify(info));
};
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol;

// ---- rigid groups
{
  const g = rigidJoints([{ id: "g1", name: "Group 1", bodies: ["a", "b", "c", "gone"] }], ["a", "b", "c", "d"]);
  check("rigid group of 3 present bodies: 2 fixed joints to the first", g.length === 2 && g.every((j) => j.type === "fixed" && j.a === "a"), g.map((j) => j.b));
  // A hinge between d and a: turning it carries b and c with a (d stands still).
  const hinge: Joint = { id: "h", name: "Hinge", type: "hinge", a: "d", b: "a", origin: [0, 0, 0], axis: [0, 0, 1] };
  const poses = solve([hinge, ...g], ["d", "a", "b", "c"], { h: 90 }, "d");
  const pb = apply(poses.get("b")!, [10, 0, 0]);
  const pc = apply(poses.get("c")!, [10, 0, 0]);
  check("…a hinge turning the first part turns the whole group", near(pb[0], 0, 1e-9) && near(pb[1], 10, 1e-9) && near(pc[1], 10, 1e-9), { pb, pc });
  check("…none for a group of one body left", rigidJoints([{ id: "g", name: "G", bodies: ["a", "x"] }], ["a"]).length === 0);
}

// ---- limits found
{
  // Blocked past -30 and past +45 (a door between two stops).
  const [lo, hi] = findLimits((v) => v < -30 || v > 45, 0, 2, 360, 0.1);
  check("limits: a door between stops at -30° and 45°", near(lo, -30, 0.1) && near(hi, 45, 0.1), [lo, hi]);
  const [l2, h2] = findLimits(() => false, 5, 2, 100, 0.1);
  check("…nothing in its way: as far as it was tried each way", l2 === -95 && h2 === 105, [l2, h2]);
  const [l3, h3] = findLimits((v) => v > 12.34, 0, 1, 50, 0.01);
  check("…one side only (a slide hitting a wall at 12.34 mm)", l3 === -50 && near(h3, 12.34, 0.01), [l3, h3]);
}

// ---- rack and pinion
check("rack and pinion: a 20 mm pinion moves the rack π·20/360 mm a degree", near(rackRatio(20), (Math.PI * 20) / 360));
check("…a full turn: its pitch circle's length", near(rackRatio(20) * 360, Math.PI * 20));

// ---- a point's path
{
  const times = momentsOf(2, 10);
  check("moments: 2 s at 10 a second, both ends in", times.length === 21 && times[0] === 0 && times[20] === 2);
  // A point on a 10 mm arm turning a full turn in 2 s: a circle, 2π·10 long, at π·10 mm/s.
  const t = tracePath(times, (s) => [10 * Math.cos(Math.PI * s), 10 * Math.sin(Math.PI * s), 0] as Vec3);
  check("trace: a full circle of radius 10 is about 62.8 mm long", near(t.length, 2 * Math.PI * 10, 0.3), t.length);
  check("…its speed about 31.4 mm/s", near(t.topSpeed, Math.PI * 10, 0.3), t.topSpeed);
  const csv = traceCsv(t).trim().split("\n");
  check("…as CSV: a header and a row a moment", csv.length === 22 && csv[0].startsWith("time (s),x (mm)"), csv[1]);
}

// ---- drop until it rests (the real meshes and the contact check)
{
  const boxMesh = (lo: Vec3, hi: Vec3) => {
    const P: number[] = [];
    for (let i = 0; i < 8; i++) P.push(i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]);
    const I = [0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5];
    return new Solid(new Float32Array(P), new Uint32Array(I));
  };
  const table = boxMesh([0, 0, 0], [40, 40, 10]);
  const cube = boxMesh([10, 10, 30], [20, 20, 40]);
  const hits = (d: number) => penetrates(cube, table, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, d, 1], 0.25);
  const d = dropDistance(hits, 30, 0, 1, 0.01);
  check("drop: a cube 20 mm over a table falls about 20 mm onto it", near(d, 20, 0.3), d);
  const free = dropDistance(() => false, 30, 0, 1, 0.01);
  check("…nothing under it: down to the floor", near(free, 30, 1e-9), free);
  check("…resting already: 0", dropDistance(() => false, 0, 0, 1, 0.01) === 0);
}

// ---- mass given by hand
{
  const doc = { features: [], materials: {}, massOverride: { a: 2.5 } } as unknown as ProjectDoc;
  check("mass given: used in place of the material's", bodyMass(doc, "a", 1000) === 2.5);
  check("…none given and no material: no mass", bodyMass(doc, "b", 1000) === null);
}

console.log(failed ? `${failed} failed, ${passed} passed` : `all ${passed} passed`);
process.exit(failed ? 1 : 0);
