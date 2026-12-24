// Run: npx tsx tests/rigidshake.test.ts
// The table shaken (src/assembly/rigid.ts, `shake`): a block lying on a table shaken to and fro stays put while the
// table's speeding up (A·ω² at most) is less than friction can hold (μ·g), and slides on it once it is more - the
// threshold real things have. Shaken up and down harder than gravity (A·ω² > g) a block hops off the table.
import { check, done } from "./kit";
import { simulate, stuffOf, type RigidPart } from "../src/assembly/rigid";
import { MATERIALS } from "../src/bim/materials";
import type { Vec3 } from "../src/doc/types";

function box(lo: Vec3, hi: Vec3): { positions: number[]; indices: number[] } {
  const P: number[] = [];
  for (let i = 0; i < 8; i++) P.push(i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]);
  const F = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  const I: number[] = [];
  for (const [a, b, c, d] of F) I.push(a, b, c, a, c, d);
  return { positions: P, indices: I };
}
const table: RigidPart = { id: "table", ...box([-100, -100, -10], [100, 100, 0]), dynamic: false };
const block = (): RigidPart => ({ id: "block", ...box([-10, -10, 0], [10, 10, 10]), dynamic: true });
const mu = 0.5, g = 9810, f = 5, w = 2 * Math.PI * f;
const run = (axis: Vec3, A: number) => simulate([table, block()], { friction: mu, bounce: 0, shake: { axis, amplitude: A, frequency: f, time: 1 }, maxTime: 1.5 });

// μ·g = 4905 mm/s². 2 mm at 5 Hz: 1974 - holds. 10 mm: 9870 - slides.
const held = run([1, 0, 0], 2);
const slid = run([1, 0, 0], 10);
const dx = (r: ReturnType<typeof run>) => Math.abs(r.moves.get("block")?.translate[0] ?? 0);
const swing = (r: ReturnType<typeof run>) => Math.max(...(r.frames.get("block") ?? []).map((m) => Math.abs(m[12])));
check(`shaken 2 mm at 5 Hz (A·ω² = ${Math.round(2 * w * w)} < μ·g = ${mu * g}): the block stays put on the table`, swing(held) < 0.2 && dx(held) < 0.2, { swing: swing(held), dx: dx(held) });
check(`shaken 10 mm at 5 Hz (A·ω² = ${Math.round(10 * w * w)} > μ·g): it slides on the table`, swing(slid) > 2, { swing: swing(slid), dx: dx(slid) });
// Just either side of the threshold: 0.9 and 1.1 of it.
const Ath = (mu * g) / (w * w);
const under = run([1, 0, 0], Ath * 0.9), over = run([1, 0, 0], Ath * 1.1);
check("…at 0.9 of the threshold it holds, at 1.1 it slips", swing(under) < 0.2 && swing(over) > swing(under) + 0.2, { under: swing(under), over: swing(over) });
// Up and down: 15 mm at 5 Hz (A·ω² = 14 800 > g) - the block leaves the table; 5 mm (4 935 < g) - it never does.
const lift = (r: ReturnType<typeof run>) => Math.max(...(r.frames.get("block") ?? []).map((m) => m[14]));
const hop = run([0, 0, 1], 15), sit = run([0, 0, 1], 5);
check("shaken up and down harder than gravity: the block hops off the table; gentler: it stays down", lift(hop) > 1 && lift(sit) < 0.2, { hop: lift(hop), sit: lift(sit) });
// A rubber block (its own grip 1.0, the table the run's 0.5: together √0.5 = 0.707, threshold 6 937 mm/s²): shaken
// at 6 000 it holds where a plain one slides.
const A6 = 6000 / (w * w);
const plain = run([1, 0, 0], A6);
const rubber = simulate([table, { ...block(), friction: 1 }], { friction: mu, bounce: 0, shake: { axis: [1, 0, 0], amplitude: A6, frequency: f, time: 1 }, maxTime: 1.5 });
check("a rubber block on the same shaken table holds where a plain one slides (grip of both: √(μa·μb))", swing(plain) > 0.5 && swing(rubber) < 0.2, { plain: swing(plain), rubber: swing(rubber) });
// Bouncy stuff: dropped from 50 mm (the run's bounce 0), one of its own bounce 0.8 rises again to about 0.8² · 50 = 32.
const drop = (more: Partial<RigidPart>) => simulate([table, { id: "block", ...box([-10, -10, 50], [10, 10, 60]), dynamic: true, ...more }], { friction: mu, bounce: 0, maxTime: 1.2, fps: 240, floor: 0 });
const after = (r: ReturnType<typeof drop>) => {
  const z = (r.frames.get("block") ?? []).map((m) => m[14] + 50);
  const first = z.findIndex((v) => v < 0.5);
  return first < 0 ? 0 : Math.max(...z.slice(first));
};
const dead = after(drop({})), bouncy = after(drop({ bounce: 0.8 }));
check("a part of its own bounce 0.8 dropped 50 mm rises again to about 32 mm; with none it stays down", Math.abs(bouncy - 32) < 4 && dead < 1, { dead, bouncy });
// Hits recorded for the sound of them: dropped 50 mm, the first hit at √(2h/g) = 0.101 s at √(2gh) = 990 mm/s.
const fall = drop({});
const h0 = fall.hits[0];
check("a hit recorded when the block lands: at 0.101 s, at 990 mm/s (falling 50 mm)", !!h0 && h0.part === "block" && Math.abs(h0.time - Math.sqrt(100 / g)) < 0.006 && Math.abs(h0.speed - Math.sqrt(2 * g * 50)) < 30, fall.hits.slice(0, 3));
check("…and a bouncy one hits again, softer each time", (() => { const hs = drop({ bounce: 0.8 }).hits; return hs.length >= 3 && hs[1].speed < hs[0].speed && hs[2].speed < hs[1].speed; })(), drop({ bounce: 0.8 }).hits.slice(0, 4));
// From the material library: TPU and EPDM rubber are rubbery (bounce and grip of their own), PLA and steel are not.
const by = (id: string) => MATERIALS.find((m) => m.id === id);
check("materials: TPU and rubber bounce and grip, PLA and steel take the run's own", stuffOf(by("tpu")).bounce === 0.75 && stuffOf(by("epdm")).friction === 1 && !stuffOf(by("pla")).bounce && !stuffOf(by("steel-s235")).friction && !stuffOf(undefined).bounce, ["tpu", "epdm", "pla", "steel-s235"].map((id) => [id, stuffOf(by(id))]));
// No shaking: it rests (and the run ends early).
const still = simulate([table, block()], { friction: mu, maxTime: 1.5 });
check("not shaken: it lies still, and comes to rest", still.rested && swing(still) < 0.05, { rested: still.rested, swing: swing(still) });
done();
