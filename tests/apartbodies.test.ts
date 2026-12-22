// Run: npx tsx tests/apartbodies.test.ts - a body is one piece: what a step leaves standing apart is a body each.
// A slot cut through a bar, two shapes pulled up at once, a block added beside a body, a body split and then cut
// again. The piece that was the body keeps its id. A step made before this still gives one body in pieces.
import { after, bodies, check, done, near, rect, sketch, XY, profile, health } from "./kit";
import type { Shape3D } from "replicad";
import type { Feature } from "../src/doc/types";
import { madeFrom } from "../src/doc/madeFrom";

const vols = () => [...bodies().values()].map((s) => Math.abs(health(s as Shape3D).volume)).sort((a, b) => a - b);
const sound = () => [...bodies().values()].every((s) => health(s as Shape3D).healthy);
const same = (got: number[], want: number[]) => got.length === want.length && [...want].sort((a, b) => a - b).every((v, i) => near(got[i], v, 1e-4));
const vol = (id: string) => Math.abs(health(bodies().get(id) as Shape3D).volume);
const ex = (id: string, sk: string, es: ReturnType<typeof rect>[], distance: number, mode: string, extra: Record<string, unknown> = {}): Feature =>
  ({ id, name: id, type: "extrude", source: profile(sk, es), distance, mode, ...extra }) as unknown as Feature;

const bar = [rect("p", 0, 0, 60, 10)];
const slot = [rect("q", 20, -5, 30, 15)];
const cutBar = (gen?: number): Feature[] => [
  sketch("s", XY(), bar),
  ex("b", "s", bar, 5, "new"),
  sketch("t", XY(5), slot),
  ex("c", "t", slot, -5, "cut", { target: "b", ...(gen === undefined ? {} : { gen }) }),
];
{
  // A slot 10 wide through a 60 bar at 20: a piece 20 long and one 30 long.
  const { errors, r } = await after(cutBar());
  const ids = [...bodies().keys()];
  check("a slot through a bar: two bodies", !errors.length && same(vols(), [20 * 10 * 5, 30 * 10 * 5]) && sound(), [errors, vols(), ids]);
  check("the bigger piece stays the bar, the other is named after the step and the bar", near(vol("b"), 1500, 1e-4) && ids.includes("c:b:p2"), ids);
  check("each is one piece", [...bodies().values()].every((s) => health(s as Shape3D).solids === 1), [...bodies().values()].map((s) => health(s as Shape3D).solids));
  check("the note says they are bodies now", JSON.stringify(r.notes ?? r).includes("each is a body of its own now"), JSON.stringify(r.notes ?? "").slice(0, 300));
  const from = madeFrom(cutBar(), "c:b:p2");
  check("the new body looks like the bar it came off", from?.from === "b" && from.n === 2, from);
  // The same step as it was made before: one body, two pieces.
  const old = await after(cutBar(8));
  check("a step made before: still one body in two pieces", !old.errors.length && bodies().size === 1 && near(vols()[0], 2500, 1e-4), [old.errors, vols()]);
}
{
  // Two shapes of one sketch pulled up as one new body: a body each.
  const two = [rect("a", 0, 0, 10, 10), rect("c", 30, 0, 50, 10)];
  const { errors } = await after([sketch("s", XY(), two), ex("b", "s", two, 4, "new")]);
  check("two shapes pulled up at once: two bodies", !errors.length && same(vols(), [400, 800]) && sound(), [errors, vols(), [...bodies().keys()]]);
}
{
  // A block added to a body it does not touch: the body stays itself, however small beside the new one.
  const small = [rect("a", 0, 0, 5, 5)];
  const big = [rect("c", 30, 0, 80, 40)];
  const { errors } = await after([sketch("s", XY(), small), ex("b", "s", small, 4, "new"), sketch("t", XY(), big), ex("j", "t", big, 4, "join", { target: "b" })]);
  check("a block joined beside a body: two bodies", !errors.length && same(vols(), [100, 8000]) && sound(), [errors, vols(), [...bodies().keys()]]);
  check("the body it was joined to is still that body", near(vol("b"), 100, 1e-4), [...bodies().keys()].map((k) => [k, vol(k)]));
}
{
  // Cut twice: every piece a body, and a later step on the bar goes on the piece that is the bar.
  const slot2 = [rect("q2", 40, -5, 45, 15)];
  const fs = [...cutBar(), sketch("u", XY(5), slot2), ex("d", "u", slot2, -5, "cut", { target: "b" })];
  const { errors } = await after(fs);
  check("a second slot through the bar's piece: three bodies", !errors.length && same(vols(), [1000, 500, 750]) && sound(), [errors, vols(), [...bodies().keys()]]);
}

// A slot `w` wide at each of `xs`, right through the bar.
const box = (id: string) => (bodies().get(id) as Shape3D | undefined)?.boundingBox.bounds.map((p) => p[0]);
const at = (id: string, lo: number, hi: number, dy = 0) => {
  const b = (bodies().get(id) as Shape3D | undefined)?.boundingBox.bounds;
  return !!b && near(b[0][0] + 1, lo + 1, 1e-3) && near(b[1][0], hi, 1e-3) && near(b[0][1] + 1, dy + 1, 1e-3);
};
const all = () => [...bodies().keys()].map((k) => [k, box(k)]);
const slotted = (xs: number[], w: number, extra: Record<string, unknown> = {}): Feature[] => {
  const es = xs.map((x, i) => rect(`q${i}`, x, -5, x + w, 15));
  return [sketch("s", XY(), bar), ex("b", "s", bar, 5, "new"), sketch("t", XY(5), es), ex("c", "t", es, -5, "cut", { target: "b", ...extra })];
};
const turn = (id: string, op: unknown, extra: Record<string, unknown> = {}): Feature => ({ id, name: id, type: "transform", bodies: ["b"], copy: true, op, ...extra }) as unknown as Feature;
{
  // A slot right through, mirrored, and repeated along the bar: every piece is there. (The far end went, and a row of
  // three left the last stretch only.)
  const mirror = turn("m", { kind: "mirror", plane: { origin: [30, 0, 0], xDir: [0, 1, 0], normal: [1, 0, 0] } }, { steps: ["c"] });
  const m = await after([...slotted([10], 5), mirror]);
  check("a slot right through a bar, mirrored: three pieces, nothing else gone", !m.errors.length && same(vols(), [500, 1500, 500]) && sound(), [m.errors, all()]);
  const row = turn("m", { kind: "linear", dir: [1, 0, 0], spacing: 15, count: 3 }, { steps: ["c"] });
  const r = await after([...slotted([10], 5), row]);
  const fourOk = !r.errors.length && same(vols(), [500, 500, 500, 750]) && sound();
  const near2 = turn("m", { kind: "linear", dir: [1, 0, 0], spacing: -10, count: 2 }, { steps: ["c"] });
  const o = await after([...slotted([15], 5), near2]);
  check("a copy that falls on the other piece cuts there", !o.errors.length && same(vols(), [2000, 250, 250]) && sound(), [o.errors, all()]);
  const old = await after([...slotted([10], 5, { gen: 8 }), { ...mirror, gen: 8 } as Feature]);
  check("steps of an earlier version: refused as it was", old.errors.length === 1 && /in pieces/.test(old.errors[0]), old.errors);
  check("the slot three times along it: four pieces", fourOk, r.errors);
}
{
  // A linked copy of the bar, then the slot in the bar: the copy is in two as well, and what is done to a piece is
  // done to its like. (The copy lost its smaller piece.)
  const link = turn("k", { kind: "move", translate: [0, 50, 0] }, { link: true });
  const fs = slotted([10], 5);
  const base = [...fs.slice(0, 2), link, ...fs.slice(2)];
  const l = await after(base);
  check("a bar with a linked copy, slot in the bar: both in two pieces", !l.errors.length && same(vols(), [500, 500, 2250, 2250]) && at("k:b:0", 15, 60, 50) && at("c:k:b:0:p2", 0, 10, 50) && sound(), [l.errors, all()]);
  const notch = [rect("n", 2, -5, 4, 5)];
  const n = await after([...base, sketch("u", XY(5), notch), ex("d", "u", notch, -5, "cut", { target: "c:b:p2" })]);
  check("a notch in the small piece: in the copy's small piece too", !n.errors.length && same(vols(), [450, 450, 2250, 2250]), [n.errors, all()]);
}
{
  // The slot moved along the bar, so that the other half is the bigger: the bar is the half it was. (It went over to
  // the other half, and the steps after it with it.)
  const first = await after(slotted([20], 8));
  const marks = first.r.pieces?.c;
  check("which piece is which is given back, to keep with the step", !!marks && at("b", 28, 60) && at("c:b:p2", 0, 20), [marks, all()]);
  const again = await after(slotted([20], 8, { pieces: marks }));
  check("...and not given again when it is the same", !again.r.pieces?.c, again.r.pieces);
  await after(slotted([32], 8, { pieces: marks }));
  check("the slot moved past the middle: the bar is still its right half", at("b", 40, 60) && at("c:b:p2", 0, 32), all());
  const cold = await after(slotted([32], 8));
  check("the same with nothing kept: by size, as it was", !cold.errors.length && at("b", 0, 32), all());
  await after(slotted([32], 8, { pieces: marks }));
  check("...and with what was kept again: as kept, not as last built", at("b", 40, 60), all());
}
{
  // Two slots, the first moved so that the middle piece is no longer the smaller: p2 and p3 stay what they were.
  const first = await after(slotted([10, 30], 5));
  const marks = first.r.pieces?.c;
  const names = ["b", "c:b:p2", "c:b:p3"].map((id) => box(id));
  await after(slotted([18, 30], 5, { pieces: marks }));
  const now = ["b", "c:b:p2", "c:b:p3"].map((id) => box(id));
  check("two slots, one moved: every piece keeps its name", at("b", 35, 60) && names[1]![0] === 15 && near(now[1]![0], 23, 1e-3) && near(now[2]![1], 18, 1e-3), [names, now]);
  // The whole drawing moved along: with it.
  await after(slotted([18, 30], 5, { pieces: marks }).map((f) => (f.type === "sketch" ? { ...f, plane: { ...(f.plane as object), origin: [100, 0, f.id === "t" ? 5 : 0] } } : f)) as Feature[]);
  check("the whole bar moved 100 along: the same names", at("b", 135, 160), all());
}
done();
