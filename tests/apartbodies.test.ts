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
done();
