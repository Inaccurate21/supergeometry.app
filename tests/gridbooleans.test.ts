// Run: npx tsx tests/gridbooleans.test.ts
// Union, Subtract and Intersect between a block and a tool in 22 places: through
// it, inside it, flush with its walls, standing on it, the same height beside
// it, touching a wall from inside, a corner edge lying on a wall. Each result
// held to its exact volume - V(A u B) + V(A n B) = V(A) + V(B), V(A - B) =
// V(A) - V(A n B) - and to being a sound solid.
import { after as afterNow, block, cylinder, done, extrude, poly, profile, rect, sketch, XY } from "./kit";
import { PARTS } from "./blendparts";
import { build as buildNow, near, say } from "./grid";
import type { Feature } from "../src/doc/types";
// Its steps are built as steps made before a body's separate pieces became bodies of their own: what is measured
// here is one body, pieces and all (tests/apartbodies.test.ts has the pieces as bodies).
const after = ((fs: any, ...rest: any[]) => (afterNow as any)(fs.map((f: any) => (typeof f.gen === "number" ? f : { ...f, gen: 8 })), ...rest)) as typeof afterNow;
const build = ((fs: any, ...rest: any[]) => (buildNow as any)(fs.map((f: any) => (typeof f.gen === "number" ? f : { ...f, gen: 8 })), ...rest)) as typeof buildNow;

const A = block("A", 40, 30, 20); // 0..40, 0..30, 0..20
const VA = 40 * 30 * 20;
const prism = (id: string, pts: [number, number][], z: number, h: number): Feature[] => {
  const s = sketch(`${id}-s`, XY(z), [poly(`${id}-p`, pts)]);
  return [s, extrude(id, s, h)];
};
// name, the tool's steps, V(A n B) where it is known exactly (null: taken from the engine's own Intersect), pieces Subtract leaves
const tools: [string, Feature[], number | null, number?][] = [
  ["a box through a corner", block("B", 20, 20, 20, [30, 20, 10]), 10 * 10 * 10],
  ["a box inside", block("B", 10, 10, 10, [5, 5, 5]), 1000],
  ["a box through, top to bottom", block("B", 10, 10, 40, [15, 10, -10]), 10 * 10 * 20],
  ["a box flush with a side wall, out of the top", block("B", 10, 10, 30, [0, 10, 5]), 10 * 10 * 15],
  ["a box flush with two walls and the top", block("B", 10, 10, 10, [0, 0, 10]), 1000],
  ["a box of the same height beside it, overlapping", block("B", 40, 30, 20, [25, 10, 0]), 15 * 20 * 20],
  ["a box standing on its top", block("B", 20, 10, 10, [10, 10, 20]), 0],
  ["a box standing on its top, the same outline", block("B", 40, 30, 10, [0, 0, 20]), 0],
  ["a box against its side, flush with the top", block("B", 10, 30, 20, [40, 0, 0]), 0],
  ["a box half sunk into the top, overhanging a side", block("B", 20, 10, 10, [30, 10, 15]), 10 * 10 * 5],
  ["the same block again", block("B", 40, 30, 20, [0, 0, 0]), VA],
  ["a bigger box all round it", block("B", 60, 50, 40, [-10, -10, -10]), VA],
  ["a cylinder through the middle", cylinder("B", 5, 40, 20, 15, -10), Math.PI * 25 * 20],
  ["a cylinder touching a wall from inside", cylinder("B", 5, 40, 5, 15, -10), Math.PI * 25 * 20],
  ["a cylinder half out of a wall", cylinder("B", 5, 40, 0, 15, -10), (Math.PI * 25 * 20) / 2],
  ["a cylinder standing on the top", cylinder("B", 5, 10, 20, 15, 20), 0],
  ["a cylinder sunk 5 into the top", cylinder("B", 5, 10, 20, 15, 15), Math.PI * 25 * 5],
  ["a cylinder as tall as the block, inside", cylinder("B", 5, 20, 20, 15, 0), Math.PI * 25 * 20],
  // (Wider than the block is deep: taken away, the four corners are left.)
  ["a cylinder wider than the block is deep", cylinder("B", 20, 20, 20, 15, 0), null, 4],
  ["a triangle prism through", prism("B", [[10, 5], [30, 5], [20, 25]], -5, 30), 200 * 20],
  ["a triangle prism, one side flush with a wall", prism("B", [[0, 5], [0, 25], [15, 15]], 5, 30), 150 * 15],
  // Its corner edge lies in the block's wall: the join left that edge lying across
  // the wall, bounding nothing, and was refused as "would tear the body open".
  ["a triangle prism, a corner edge on a wall", prism("B", [[0, 15], [20, 5], [20, 25]], 5, 30), 200 * 15],
  // (A common part far smaller than the block: it was taken for dust and the block was gone, with no word.)
  ["a box 0.2 across inside", block("B", 0.2, 0.2, 0.2, [20, 15, 10]), 0.008],
  ["a box 0.05 across inside", block("B", 0.05, 0.05, 0.05, [20, 15, 10]), 0.05 ** 3],
  ["a box 0.1 across, half sunk into the top", block("B", 0.1, 0.1, 0.1, [20, 15, 19.95]), 0.0005],
];

for (const [name, B, known, left = 1] of tools) {
  const base = [...A, ...B];
  const VB = (await build(base)).vol.B;
  const run = (op: string, pieces = 1) => build([...base, { id: "op", name: "op", type: "boolean", op, target: "A", tools: ["B"] } as Feature], { A: pieces });
  const inter = await run("intersect");
  const vi = known ?? (inter.errors.length ? 0 : (inter.vol.A ?? 0));
  if (known === 0) say(/empty/i.test(inter.errors.join()) || (inter.vol.A ?? 0) < 1e-6, `intersect: ${name} - nothing in both`, `${inter.errors.join(" | ")} ${JSON.stringify(inter.vol)}`);
  else if (known !== null) say(!inter.errors.length && !inter.unsound.length && near(inter.vol.A, known), `intersect: ${name}`, `${inter.errors.join(" | ")} ${inter.unsound} got ${inter.vol.A?.toFixed(2)} want ${known.toFixed(2)}`);
  const uni = await run("union");
  say(!uni.errors.length && !uni.unsound.length && uni.ids.length === 1 && near(uni.vol.A, VA + VB - vi), `union: ${name}`, `${uni.errors.join(" | ")} ${uni.unsound} ${uni.ids} got ${uni.vol.A?.toFixed(2)} want ${(VA + VB - vi).toFixed(2)}`);
  const subt = await run("subtract", left);
  if (near(vi, VA, 1e-9)) say(/empty/i.test(subt.errors.join()), `subtract: ${name} - nothing left, said so`, `${subt.errors.join(" | ")} ${JSON.stringify(subt.vol)}`);
  else say(!subt.errors.length && !subt.unsound.length && near(subt.vol.A, VA - vi), `subtract: ${name}`, `${subt.errors.join(" | ")} ${subt.unsound} got ${subt.vol.A?.toFixed(2)} want ${(VA - vi).toFixed(2)}`);
}

// Intersect with a row of pegs: the first two overlap, the third and fourth are apart from both. Nothing is inside all of them:
// said as the empty result (it said one of them was an open surface).
{
  const pegs = [...cylinder("p1", 3, 30, 10, 15, -5), ...cylinder("p2", 3, 30, 14, 15, -5), ...cylinder("p3", 3, 30, 30, 15, -5), ...cylinder("p4", 3, 30, 35, 15, -5)];
  const g = await build([...A, ...pegs, { id: "op", name: "op", type: "boolean", op: "intersect", target: "A", tools: ["p1", "p2", "p3", "p4"] } as Feature]);
  say(/result is empty: no space is inside all of these/.test(g.errors.join()) && !/open surface/.test(g.errors.join()), "intersect with four pegs, nothing inside all of them: said as empty", g.errors.join(" | "));
  const two = await build([...A, ...pegs.slice(0, 4), { id: "op", name: "op", type: "boolean", op: "intersect", target: "A", tools: ["p1", "p2"] } as Feature]);
  say(!two.errors.length && two.vol.A > 0 && two.vol.A < Math.PI * 9 * 20, "...the two that overlap: their common part", `${two.errors.join(" | ")} ${two.vol.A}`);
}

// Three blocks in a row joined to the first, the far one picked before the middle one: it touches only the
// middle one, and is joined once that one is in. (Was refused as not touching.)
{
  const row = [...A, ...block("M", 40, 30, 20, [40, 0, 0]), ...block("F", 40, 30, 20, [80, 0, 0])];
  const g = await build([...row, { id: "op", name: "op", type: "boolean", op: "union", target: "A", tools: ["F", "M"] } as Feature]);
  say(!g.errors.length && !g.unsound.length && g.ids.join() === "A" && near(g.vol.A, 3 * VA), "union: a row of three, the far one picked first", `${g.errors.join(" | ")} ${g.unsound} ${g.ids} ${g.vol.A}`);
  const far = await build([...A, ...block("M", 40, 30, 20, [40, 0, 0]), ...block("F", 40, 30, 20, [200, 0, 0]), { id: "op", name: "op", type: "boolean", op: "union", target: "A", tools: ["F", "M"] } as Feature]);
  say(/don't touch/.test(far.errors.join()), "union: one of three apart from the others is still refused", `${far.errors.join(" | ")} ${far.ids}`);
  // Intersect of bodies apart from each other says why nothing came out.
  const apart = await build([...A, ...block("F", 40, 30, 20, [200, 0, 0]), { id: "op", name: "op", type: "boolean", op: "intersect", target: "A", tools: ["F"] } as Feature]);
  say(/overlap/.test(apart.errors.join()), "intersect: bodies apart, told to make them overlap", apart.errors.join(" | "));
}
{
  // A row of three blocks side by side (a pattern 40 apart), the original joined with both copies: the row made
  // longer or shorter, every block of it is still joined (the new ones were left loose).
  const row = (count: number): Feature => ({ id: "P", name: "P", type: "transform", bodies: ["A"], copy: true, op: { kind: "linear", dir: [1, 0, 0], spacing: 40, count } }) as Feature;
  const join = { id: "op", name: "op", type: "boolean", op: "union", target: "A", tools: ["P:A:0", "P:A:1"] } as Feature;
  const made = await after([...A, row(3), join]);
  say(JSON.stringify(made.r.whole?.op) === JSON.stringify(["P:A"]), "union of a row's original with all its copies: told it used the row whole", JSON.stringify(made.r.whole));
  const kept = { ...join, whole: made.r.whole?.op } as Feature;
  for (const n of [4, 2]) {
    const g = await build([...A, row(n), kept]);
    say(!g.errors.length && !g.unsound.length && g.ids.join() === "A" && near(g.vol.A, n * VA), `...the row made ${n} long: one body, ${n} blocks`, `${g.errors.join(" | ")} ${g.ids} ${g.vol.A}`);
  }
}
{
  // A grid of pegs (r 3, through the block): a row of 3 along x, 10 apart, the whole row patterned again 10 along y.
  // Every peg subtracted. The row made longer or shorter: a hole for every peg of both rows (the second row's new
  // peg was left standing).
  const peg = cylinder("pg", 3, 30, 5, 5, -5);
  const row = (count: number): Feature => ({ id: "P", name: "P", type: "transform", bodies: ["pg"], copy: true, op: { kind: "linear", dir: [1, 0, 0], spacing: 10, count } }) as Feature;
  const grid = { id: "Q", name: "Q", type: "transform", bodies: ["pg", "P:pg:0", "P:pg:1"], copy: true, op: { kind: "linear", dir: [0, 1, 0], spacing: 10, count: 2 } } as Feature;
  const cut = { id: "op", name: "op", type: "boolean", op: "subtract", target: "A", tools: ["pg", "P:pg:0", "P:pg:1", "Q:pg:0", "Q:P:pg:0:0", "Q:P:pg:1:0"] } as Feature;
  const made = await after([...A, ...peg, row(3), grid, cut]);
  const kept = [grid, cut].map((f) => ({ ...f, whole: made.r.whole?.[f.id] }) as Feature);
  const hole = Math.PI * 9 * 20;
  for (const n of [4, 2]) {
    const g = await build([...A, ...peg, row(n), ...kept]);
    say(!g.errors.length && !g.unsound.length && g.ids.join() === "A" && near(g.vol.A, VA - 2 * n * hole, 1e-6 * VA), `a grid of pegs cut from a block, its row made ${n} long: ${2 * n} holes, no peg left`, `${g.errors.join(" | ")} ${g.ids} ${((VA - g.vol.A) / hole).toFixed(3)}`);
  }
}
{
  // Two pegs subtracted, the step that made one switched off: the note says it is switched off, not that it is gone.
  const fs = [...A, ...cylinder("p1", 2, 30, 10, 10, -5), ...cylinder("p2", 2, 30, 30, 10, -5), { id: "op", name: "op", type: "boolean", op: "subtract", target: "A", tools: ["p1", "p2"] } as Feature];
  const off = await after(fs.map((f) => (f.id === "p2" ? ({ ...f, suppressed: true } as Feature) : f)));
  const said = off.r.notes.map((n) => n.message).join(" | ");
  say(!off.errors.length && /switched off/.test(said) && !/no longer exist/.test(said), "a peg's step switched off: the subtract says it is switched off", said);
  const gone = await after(fs.filter((f) => f.id !== "p2"));
  // (One of them: "1 of the bodies it used no longer exists", not "exist".)
  say(/1 of the bodies it used no longer exists - /.test(gone.r.notes.map((n) => n.message).join()), "...deleted: it says it no longer exists", gone.r.notes.map((n) => n.message).join());
}
// A ring standing in a hollowed box, its round side against two inner walls: Union is refused (they only touch along
// lines), and said as that - not as the body turning inside out. A step saved before says what it said.
{
  const box = PARTS.roundedbox();
  const es = [rect("rr", 12.5, 12.5, 17.5, 26)];
  const ring = sketch("rg-s", { origin: [25, 20, 0], xDir: [1, 0, 0], normal: [0, -1, 0] }, es);
  const rings = [ring, { id: "R", name: "R", type: "revolve", source: profile("rg-s", es), axis: { origin: [25, 20, 0], dir: [0, 0, 1] }, angle: 360, mode: "new" } as Feature];
  const join = { id: "op", name: "op", type: "boolean", op: "union", target: "E", tools: ["R"] } as Feature;
  const g = await build([...box, ...rings, join]);
  say(g.errors.length === 1 && /only touch \(along a line or at a point\)/.test(g.errors[0]) && !/inside out/.test(g.errors[0]), "a ring touching a hollow box's inner walls, joined: said they only touch", g.errors.join(" | "));
  const old = await build([...box, ...rings, { ...join, gen: 1 } as Feature]);
  say(old.errors.length === 1 && /inside out/.test(old.errors[0]), "...a step saved before says what it said", old.errors.join(" | "));
}

{
  // A 0.01 mm cube joined at a corner of a 1000 mm cube: its faces are taken for hair-thin ones and the repair that
  // drops them took 1875 mm3 of the big cube with it, said only as "Repaired automatically". The repair is not used
  // when it moves real material: the join is refused in words.
  const g = await build([...block("A", 1000, 1000, 1000), ...block("B", 0.01, 0.01, 0.01, [999.995, 999.995, 999.995]), { id: "op", name: "op", type: "boolean", op: "union", target: "A", tools: ["B"] } as Feature]);
  say(g.errors.length === 1 && /hair-thin/.test(g.errors[0]) && near(g.vol.A, 1e9, 1e-12), "a 0.01 mm cube joined at a 1000 mm cube's corner: refused, nothing taken from the big cube", `${g.errors.join(" | ")} ${g.vol.A}`);
}

{
  // A half rod (radius 5, 12 long) mirrored to a copy across its flat side, then the half joined with the copy:
  // one whole rod, whichever is picked first. (The first way was refused as damaging the body.)
  const arc = { id: "ha", kind: "arc", a: [5, 0], m: [0, 5], b: [-5, 0] } as never;
  const half = sketch("hs", XY(), [arc, poly("hl", [[-5, 0], [5, 0]], false)]);
  const mirrored = [half, extrude("H", half, 12), { id: "M", name: "M", type: "transform", bodies: ["H"], copy: true, op: { kind: "mirror", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 1, 0] } } } as Feature];
  for (const [target, tool] of [["H", "M:H:0"], ["M:H:0", "H"]]) {
    const g = await build([...mirrored, { id: "op", name: "op", type: "boolean", op: "union", target, tools: [tool] } as Feature]);
    say(!g.errors.length && !g.unsound.length && near(g.vol[target], Math.PI * 25 * 12, 1e-9), `a half rod joined with its mirror image, ${target} first: one whole rod`, `${g.errors.join(" | ")} ${g.unsound} ${g.vol[target]}`);
  }
}

done();
