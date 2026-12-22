// Run: npx tsx tests/strengthwords.test.ts - the strength estimate in words, the load's way, and the mesh cut finer for
// its colours (no crack in it, the same surface, each piece knowing the triangle it came from).
import { after, block, check, done, near } from "./kit";
import { refined } from "../src/strength/refine";
import { strengthColors, strengthWords, wayOf } from "../src/strength/words";

const most = (stress: number, layers: number) => ({ most: { moved: 1.234, stress, layers, at: [0, 0, 0] as any, layersAt: [0, 0, 0] as any } });
const mm = (x: number) => `${x} mm`;
{
  const low = strengthWords(most(4, 0), "pla", false, mm);
  check("a tenth of what PLA takes: room left, said as an estimate", low.level === "low" && near(low.used, 0.1) && low.lines[0] === "Estimate: it bends 1.234 mm at the most." && low.lines[1].includes("10% of what PLA takes"), low);
  check("the same load left on for good: a third", near(strengthWords(most(4, 0), "pla", true, mm).used, 0.1 / 0.3));
  const split = strengthWords(most(10, 20), "pla", false, mm);
  check("pulled across the layers: that is what gives, and what to do", split.layers && split.level === "over" && split.lines.some((l) => l.includes("another way up")), split);
  check("never said to hold, always what is not in it", [low, split].every((s) => !/\b(holds|safe|strong enough)\b/.test(s.lines.join(" ")) && s.lines[s.lines.length - 1].includes("someone could get hurt")));
  const c = strengthColors({ stress: Float32Array.from([0, 20, 80]), layers: Float32Array.from([0, 0, 0]) }, "pla", false);
  check("colours: none, half, all", c[0] === 0 && near(c[1], 0.5, 1e-6) && c[2] === 1, [...c]);
}
check("the load's way: into a face, out of it, down", wayOf("in", [1, 0, 0]).join() === "-1,0,0".replace("0,0", "0,0") && wayOf("out", [0, 1, 0])[1] === 1 && wayOf("down", [1, 0, 0]).join() === "0,0,-1", [wayOf("in", [1, 0, 0]), wayOf("down", [1, 0, 0])]);
{
  const { r } = await after(block("b", 60, 20, 10));
  const b = r.bodies[0];
  const f = refined(b, 3);
  let area = 0, vol = 0, longest = 0;
  const sides = new Map<string, number>();
  const key = (i: number) => [0, 1, 2].map((k) => f.positions[3 * i + k].toFixed(4)).join();
  for (let t = 0; t < f.indices.length; t += 3) {
    const v = [0, 1, 2].map((k) => f.indices[t + k]);
    const p = v.map((i) => [0, 1, 2].map((k) => f.positions[3 * i + k]));
    const [u, w] = [1, 2].map((k) => p[k].map((x, a) => x - p[0][a]));
    const c = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    area += Math.hypot(...c) / 2;
    vol += (c[0] * p[0][0] + c[1] * p[0][1] + c[2] * p[0][2]) / 6;
    for (let k = 0; k < 3; k++) {
      longest = Math.max(longest, Math.hypot(...p[k].map((x, a) => x - p[(k + 1) % 3][a])));
      const s = [key(v[k]), key(v[(k + 1) % 3])].sort().join("|");
      sides.set(s, (sides.get(s) ?? 0) + 1);
    }
  }
  check("cut finer: the same surface and volume, no side over 3", near(area, 2 * (1200 + 600 + 200), 0.05) && near(Math.abs(vol), 12000, 0.1) && longest <= 3 + 1e-6, [area, vol, longest]);
  check("no crack: every side has two triangles", [...sides.values()].every((n) => n === 2), [...sides.values()].filter((n) => n !== 2).length);
  check("each piece knows its triangle", f.of.length === f.indices.length / 3 && new Set(f.of).size === b.indices.length / 3, f.of.length);
}
done();
