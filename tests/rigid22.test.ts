// Run: npx tsx tests/rigid22.test.ts
// Etap 22: parts falling as solid bodies (src/assembly/rigid.ts) - meshes made here (boxes, a plank, a cup), each
// case checked against what real things do: a box lands flat and stays square; a box standing on one corner of
// another tips off it and lies flat on the floor; a tall plank stood on its end with its centre past its foot falls
// over; one box falls onto another and both stay stacked (they do not pass through); a box dropped into a cup stays
// in the cup (a hollow counts as hollow); with friction a box on a slope stays put, without it it slides; a bouncier
// fall bounces higher; mass and inertia of a box from its mesh.
import { check, done } from "./kit";
import { massOf, simulate, type RigidPart } from "../src/assembly/rigid";
import type { Vec3 } from "../src/doc/types";

/** A box's mesh: corners lo..hi, turned `deg` about z then about y through its centre (outward faces). */
function box(lo: Vec3, hi: Vec3, turn: { y?: number; x?: number } = {}): { positions: number[]; indices: number[] } {
  const c: Vec3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const P: number[] = [];
  for (let i = 0; i < 8; i++) {
    let p: Vec3 = [i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]];
    p = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
    if (turn.y) { const a = (turn.y * Math.PI) / 180; p = [p[0] * Math.cos(a) + p[2] * Math.sin(a), p[1], -p[0] * Math.sin(a) + p[2] * Math.cos(a)]; }
    if (turn.x) { const a = (turn.x * Math.PI) / 180; p = [p[0], p[1] * Math.cos(a) - p[2] * Math.sin(a), p[1] * Math.sin(a) + p[2] * Math.cos(a)]; }
    P.push(p[0] + c[0], p[1] + c[1], p[2] + c[2]);
  }
  const F = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  const I: number[] = [];
  for (const [a, b, cc, d] of F) I.push(a, b, cc, a, cc, d);
  return { positions: P, indices: I };
}
/** Several meshes as one. */
function merge(...ms: { positions: number[]; indices: number[] }[]) {
  const positions: number[] = [], indices: number[] = [];
  for (const m of ms) { const o = positions.length / 3; positions.push(...m.positions); indices.push(...m.indices.map((i) => i + o)); }
  return { positions, indices };
}
const part = (id: string, m: { positions: number[]; indices: number[] }, dynamic = true): RigidPart => ({ id, ...m, dynamic });
const at = (r: ReturnType<typeof simulate>, id: string, p: Vec3): Vec3 => {
  const m = r.moves.get(id)!.matrix;
  return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
};
/** How far a body's own z axis is turned from up (degrees). */
const tilt = (r: ReturnType<typeof simulate>, id: string) => (Math.acos(Math.min(1, Math.abs(r.moves.get(id)!.matrix[10]))) * 180) / Math.PI;
const near = (a: number, b: number, e: number) => Math.abs(a - b) <= e;

// Mass properties.
{
  const b = box([0, 0, 0], [20, 10, 4]);
  const T = new Float64Array(b.indices.flatMap((i) => [b.positions[i * 3], b.positions[i * 3 + 1], b.positions[i * 3 + 2]]));
  const m = massOf(T);
  check("mass: a 20×10×4 box - volume 800, centre in its middle", near(m.volume, 800, 1e-6) && near(m.centre[0], 10, 1e-9) && near(m.centre[1], 5, 1e-9) && near(m.centre[2], 2, 1e-9), JSON.stringify(m));
  check("…its inertia m(b²+c²)/12 about each axis", near(m.inertia[0], (800 * (100 + 16)) / 12, 1e-6) && near(m.inertia[4], (800 * (400 + 16)) / 12, 1e-6) && near(m.inertia[8], (800 * (400 + 100)) / 12, 1e-6), JSON.stringify(m.inertia));
}

// A box dropped flat: lands flat on the floor, square, where it was over.
{
  const floor = part("floor", box([-100, -100, -10], [100, 100, 0]), false);
  const r = simulate([floor, part("a", box([0, 0, 30], [20, 20, 40]))], { bounce: 0.3 });
  const p = at(r, "a", [10, 10, 30]);
  check("a box dropped flat: comes to rest", r.rested, r.time);
  check("…on the floor, its bottom at 0 (within 0.1 mm), where it was over", near(p[2], 0, 0.1) && near(p[0], 10, 0.2) && near(p[1], 10, 0.2), JSON.stringify(p));
  check("…not turned", tilt(r, "a") < 0.5, tilt(r, "a"));
}

// Tipping: a box standing on the corner of another, its centre past the edge, falls off and lies flat on the floor.
{
  const base = part("base", box([0, 0, 0], [20, 20, 20]), false);
  // 20 mm cube resting on base's top, 15 mm of it hanging past base's right edge (its centre 5 mm out).
  const r = simulate([base, part("top", box([15, 0, 20.01], [35, 20, 40.01]))], { bounce: 0.1, friction: 0.6, floor: 0 });
  const lowest = Math.min(...[[15, 0, 20.01], [35, 0, 20.01], [15, 20, 40.01], [35, 20, 40.01], [15, 0, 40.01], [35, 20, 20.01]].map((q) => at(r, "top", q as Vec3)[2]));
  const c = at(r, "top", [25, 10, 30.01]);
  check("tipping: a cube hanging over an edge (centre past it) tips off", c[2] < 15 && c[0] > 20, JSON.stringify(c));
  check("…and lies on the floor: lowest corner at 0, centre 10 up, turned a quarter (within a few degrees)", near(lowest, 0, 0.3) && near(c[2], 10, 0.5) && (near(tilt(r, "top"), 90, 4) || tilt(r, "top") < 4), JSON.stringify({ lowest, c, tilt: tilt(r, "top"), rested: r.rested }));
}

// A box over the edge only a little (centre still over the base): stays on it.
{
  const base = part("base", box([0, 0, 0], [20, 20, 20]), false);
  const r = simulate([base, part("top", box([5, 0, 20.01], [25, 20, 40.01]))], { bounce: 0.1, friction: 0.6, floor: 0 });
  const c = at(r, "top", [15, 10, 30.01]);
  check("…a cube over the edge by a quarter (centre over the base): stays on it, level", near(c[2], 30, 0.3) && tilt(r, "top") < 1, JSON.stringify({ c, tilt: tilt(r, "top") }));
}

// A tall plank (10 thick, 40 wide, 100 high) stood on end, leaning 12° across its thickness (it tips past
// atan(5/50) = 5.7°): falls over flat. Leaning the same across its width (tips only past atan(20/50) = 21.8°): its
// centre is over its foot, so it falls back onto its end and stands upright, at rest.
{
  const r = simulate([part("plank", box([0, 0, 0.6], [10, 40, 100.6], { y: 12 }))], { bounce: 0.1, friction: 0.8, floor: 0 });
  // (Turned from where it started: the 78° more it takes to lie flat.)
  check("a plank leaning past its foot: falls over (lying, within a few degrees of flat)", near(tilt(r, "plank"), 78, 5), JSON.stringify({ tilt: tilt(r, "plank"), rested: r.rested, t: r.time }));
  const s = simulate([part("plank", box([0, 0, 3.2], [10, 40, 103.2], { x: 12 }))], { bounce: 0.1, friction: 0.8, floor: 0 });
  check("…leaning as much across its width (centre over its foot): falls back upright (turned the 12° back) and rests", near(tilt(s, "plank"), 12, 1) && Math.abs(s.moves.get("plank")!.matrix[9]) > 0.15 && s.rested, JSON.stringify({ tilt: tilt(s, "plank"), rested: s.rested, t: s.time }));
}

// Two boxes: one dropped onto the other, both moving - they stack, the upper on the lower, not through it.
{
  const r = simulate([part("low", box([0, 0, 0], [30, 30, 10])), part("high", box([5, 5, 25], [25, 25, 35]))], { bounce: 0.2, floor: 0 });
  const hb = at(r, "high", [15, 15, 25]);
  check("a box dropped on another: stacked on it (its bottom at 10)", near(hb[2], 10, 0.2), JSON.stringify(hb));
  check("…the lower one stays on the floor, not pushed through it", near(at(r, "low", [15, 15, 0])[2], 0, 0.15), JSON.stringify(at(r, "low", [15, 15, 0])));
}

// A box resting off-centre on another, both free: they stay as they are (no creeping), and rest.
{
  const r = simulate([part("low", box([-10, -10, 0], [10, 10, 20])), part("high", box([-5, -10, 20.3], [15, 10, 40.3]))], { bounce: 0.4, friction: 0.5, floor: 0 });
  const lo = at(r, "low", [0, 0, 0]), hi = at(r, "high", [5, 0, 20.3]);
  check("a box set off-centre on another: lands on it and both stay put (under 0.1 mm sideways), at rest", r.rested && Math.hypot(lo[0], lo[1]) < 0.1 && Math.hypot(hi[0] - 5, hi[1]) < 0.1 && near(hi[2], 20, 0.15), JSON.stringify({ lo, hi, rested: r.rested, t: r.time }));
}

// A cup (hollow) and a box dropped into it: the box ends inside, on the cup's floor - not on its rim.
{
  const cup = merge(box([0, 0, 0], [40, 40, 4]), box([0, 0, 4], [4, 40, 30]), box([36, 0, 4], [40, 40, 30]), box([4, 0, 4], [36, 4, 30]), box([4, 36, 4], [36, 40, 30]));
  const r = simulate([part("cup", cup, false), part("box", box([12, 12, 45], [28, 28, 55]))], { bounce: 0.2, floor: 0 });
  const b = at(r, "box", [20, 20, 45]);
  check("a box dropped into a cup: inside it, on its floor (4 mm up)", near(b[2], 4, 0.3) && b[0] > 4 && b[0] < 36, JSON.stringify(b));
}

// Friction on a slope: a box on a 20° ramp stays with friction 0.6 (tan 20° = 0.36), slides with 0.1.
{
  const ramp = part("ramp", box([-80, 0, -60], [80, 40, 0], { y: 20 }), false);
  // A 10 mm cube resting on the ramp's top face, turned with it.
  const a = (20 * Math.PI) / 180;
  const up: Vec3 = [Math.sin(a), 0, Math.cos(a)];
  const lift = (p: Vec3): Vec3 => [p[0] + up[0] * 5.02, p[1] + up[1] * 5.02, p[2] + up[2] * 5.02];
  const centreTop: Vec3 = [-30 * Math.sin(a) * 0 + 0, 20, 0];
  void centreTop;
  // The ramp's top face passes through the ramp's centre + 30 along its own up.
  const rc: Vec3 = [0, 20, -30];
  const topC: Vec3 = [rc[0] + up[0] * 30, 20, rc[2] + up[2] * 30];
  const c = lift(topC);
  const cube = () => part("cube", box([c[0] - 5, c[1] - 5, c[2] - 5], [c[0] + 5, c[1] + 5, c[2] + 5], { y: 20 }));
  const stay = simulate([ramp, cube()], { friction: 0.6, bounce: 0, maxTime: 2, floor: -200 });
  const slide = simulate([ramp, cube()], { friction: 0.05, bounce: 0, maxTime: 0.6, floor: -200 });
  const moved = (r: ReturnType<typeof simulate>) => { const p = at(r, "cube", c); return Math.hypot(p[0] - c[0], p[2] - c[2]); };
  check("on a 20° slope, friction 0.6: stays (moves under 1 mm)", moved(stay) < 1, moved(stay));
  check("…friction 0.05: slides down it (more than 10 mm in 0.6 s)", moved(slide) > 10, moved(slide));
}

// Bounce: bouncier, higher first bounce (the highest point after first landing).
{
  const peak = (e: number) => {
    const r = simulate([part("b", box([0, 0, 100], [10, 10, 110]))], { bounce: e, floor: 0, maxTime: 2 });
    const zs = r.frames.get("b")!.map((m) => m[14]);
    let landed = false, best = -Infinity;
    for (let i = 1; i < zs.length; i++) {
      if (!landed && zs[i] > zs[i - 1]) landed = true;
      if (landed) best = Math.max(best, zs[i]);
    }
    return best;
  };
  const low = peak(0.2), high = peak(0.7);
  check("bouncier, higher first bounce", high > low + 5, [low, high]);
}

// Parts in each other where they start (a press fit): left to each other, said.
{
  const r = simulate([part("a", box([0, 0, 0], [20, 20, 20])), part("b", box([10, 10, 5], [30, 30, 25]))], { floor: 0, maxTime: 1 });
  check("parts in each other at the start: left to each other, said", r.inEachOther.length === 1, JSON.stringify(r.inEachOther));
}
done();
