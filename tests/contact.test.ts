// Run: npx tsx tests/contact.test.ts
// Assemblies: do two bodies run into each other where they are shown? A corner of one more than a little inside
// the other. Bodies that touch, or overlap by less than the tolerance, do not.
import "./clock";
import type { Vec3 } from "../src/doc/types";
import { inverse, penetrates, Solid } from "../src/assembly/contact";
import { about, apply, mul, translation } from "../src/assembly/joints";

let failed = 0;
const check = (name: string, ok: boolean, info: unknown = "") => {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, info);
};

/** A box as a mesh, each side cut `n` by `n` (so it has corners all over it, as a real mesh does). */
function box(lo: Vec3, hi: Vec3, n = 4): Solid {
  const P: number[] = [];
  const I: number[] = [];
  const face = (o: Vec3, u: Vec3, v: Vec3) => {
    const base = P.length / 3;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) P.push(o[0] + (u[0] * i + v[0] * j) / n, o[1] + (u[1] * i + v[1] * j) / n, o[2] + (u[2] * i + v[2] * j) / n);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const a = base + j * (n + 1) + i;
        I.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1);
      }
  };
  const d: Vec3 = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
  face(lo, [d[0], 0, 0], [0, d[1], 0]);
  face([lo[0], lo[1], hi[2]], [d[0], 0, 0], [0, d[1], 0]);
  face(lo, [d[0], 0, 0], [0, 0, d[2]]);
  face([lo[0], hi[1], lo[2]], [d[0], 0, 0], [0, 0, d[2]]);
  face(lo, [0, d[1], 0], [0, 0, d[2]]);
  face([hi[0], lo[1], lo[2]], [0, d[1], 0], [0, 0, d[2]]);
  return new Solid(new Float32Array(P), new Uint32Array(I));
}

const A = box([0, 0, 0], [10, 10, 10]);
check("a point in the box is inside, one beside it is not", A.inside([5, 5, 5]) && A.inside([0.5, 9.5, 0.2]) && !A.inside([11, 5, 5]) && !A.inside([5, -0.1, 5]) && !A.inside([5, 5, 10.01]));
check("deep inside: not a point just under the skin", A.deepInside([5, 5, 5], 0.25) && !A.deepInside([5, 5, 9.9], 0.25));

const B = box([0, 0, 0], [4, 4, 4]);
const at = (x: number, y: number, z: number) => translation([x, y, z]);
check("apart: no", !penetrates(A, B, at(12, 3, 3), 0.25));
check("face to face, touching: no", !penetrates(A, B, at(10, 3, 3), 0.25));
check("a tenth of a millimetre in (less than the tolerance): no", !penetrates(A, B, at(9.9, 3, 3), 0.25));
check("two millimetres in: yes", penetrates(A, B, at(8, 3, 3), 0.25));
check("the small one wholly inside the big one: yes", penetrates(A, B, at(3, 3, 3), 0.25));
check("the big one over the small one (asked the other way round): yes", penetrates(B, A, at(-3, -3, -3), 0.25));
check("corner to corner, past each other: no", !penetrates(A, B, at(10.5, 10.5, 10.5), 0.25));

// Turned: the small box swung on a hinge at the big one's edge, into it and clear of it.
{
  const hinge = (deg: number) => mul(about([10, 0, 0], [0, 0, 1], deg), at(10, 0, 3));
  check("swung clear on a hinge: no", !penetrates(A, B, hinge(0), 0.25) && !penetrates(A, B, hinge(-45), 0.25));
  check("swung into the body: yes", penetrates(A, B, hinge(120), 0.25));
}
// A pin in a hole with play: a square pin 3.6 wide in a 4 wide square hole through a plate (four bars round it).
{
  const pin = box([0.2, 0.2, -5], [3.8, 3.8, 15], 6);
  const bars = [box([-3, -3, 0], [7, 0, 4]), box([-3, 4, 0], [7, 7, 4]), box([-3, 0, 0], [0, 4, 4]), box([4, 0, 0], [7, 4, 4])];
  check("a pin in its hole with 0.2 of play each side: no, at any height", [0, 3, -4].every((z) => bars.every((bar) => !penetrates(bar, pin, at(0, 0, z), 0.25))));
  check("the pin pushed sideways 1.5 into the wall: yes", bars.some((bar) => penetrates(bar, pin, at(1.5, 0, 0), 0.25)));
}
// Blocks as the app draws them: two triangles a side, so corners only at the eight corners. Slid half into each
// other, or crossed as two bars, no corner of one is inside the other.
{
  const block = (lo: Vec3, hi: Vec3) => {
    const P: number[] = [];
    for (const z of [lo[2], hi[2]]) for (const y of [lo[1], hi[1]]) for (const x of [lo[0], hi[0]]) P.push(x, y, z);
    const f = [0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5];
    return new Solid(new Float32Array(P), new Uint32Array(f));
  };
  const C = block([0, 0, 0], [10, 10, 10]);
  check("two like blocks: touching or 0.01 apart, no; 0.01 in, no; 1 in or half in, yes", !penetrates(C, C, at(10, 0, 0), 0.25) && !penetrates(C, C, at(10.01, 0, 0), 0.25) && !penetrates(C, C, at(9.99, 0, 0), 0.25) && penetrates(C, C, at(9, 0, 0), 0.25) && penetrates(C, C, at(5, 0, 0), 0.25));
  const X = block([-50, -5, -5], [50, 5, 5]);
  const Y = block([-5, -50, -3], [5, 50, 3]);
  check("two bars crossed through each other: yes; laid on each other or 0.01 apart: no", penetrates(X, Y, at(0, 0, 0), 0.25) && penetrates(X, Y, at(20, 0, 7), 0.25) && !penetrates(X, Y, at(0, 0, 8), 0.25) && !penetrates(X, Y, at(0, 0, 8.01), 0.25));
  check("a bar turned on a hinge through a like bar: yes", penetrates(X, X, about([0, 0, 0], [0, 0, 1], 90), 0.25) && penetrates(X, X, about([0, 0, 0], [0, 0, 1], 30), 0.25));
  const plate = block([-50, -50, 0], [50, 50, 2]);
  check("a square pin through a plate: yes", penetrates(plate, block([-2, -2, -10], [2, 2, 10]), at(0, 0, 0), 0.25));
}
// A move undone.
{
  const m = mul(about([3, 1, 2], [0.3, 0.5, 0.8], 70), at(4, -2, 9));
  const p = apply(inverse(m), apply(m, [1, 2, 3]));
  check("a move and its undoing: back where it was", Math.hypot(p[0] - 1, p[1] - 2, p[2] - 3) < 1e-9);
}
// Speed: a fine mesh against another.
{
  const big = box([0, 0, 0], [50, 50, 50], 40);
  const other = box([0, 0, 0], [20, 20, 20], 40);
  const t0 = performance.now();
  let hits = 0;
  for (let i = 0; i < 20; i++) if (penetrates(big, other, at(49.5 - i * 0.01, 10, 10), 0.25)) hits++;
  const each = (performance.now() - t0) / 20;
  check("two meshes of 19 200 triangles each, asked 20 times: under 20 ms a time", each < 20, `${each.toFixed(2)} ms, ${hits} hits`);
}

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
