// Run: npx tsx tests/pocket.test.ts
// Insert Pocket (L53) and Fill Recess (L55), built by the kernel and measured, on a 40 × 40 × 20 block:
// - an M3 hex nut's pocket (5.5 across the flats, 0.15 room all round, 2.4 deep): the hexagon's area × depth gone;
// - a 6 × 3 magnet's (0.1 room): π · 3.1² · 3 gone;
// - the nut's pocket with a slot out sideways 10 long and an M3 screw's hole on through: the slot adds its strip less
//   the half of the hexagon it overlaps, the hole runs from the floor out through the bottom;
// - Fill Recess on the pocket's floor: the block whole again (the hole under it too, it opens in the same outline);
// - on a magnet pocket's round wall (its centre on the axis, as the page gives it): the same;
// - on the block's top (no recess): refused, said why.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyProperties, regenerate } from "../src/kernel/engine";
import { PLANES, primitiveSteps } from "../src/doc/primitives";
import type { Feature } from "../src/doc/types";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
let n = 0;
const app = { store: { newIdentity: (t: string, nm?: string) => ({ id: `${t}${++n}`, name: nm ?? t }), doc: { features: [] } } } as any;
const block = () => primitiveSteps(app, "box", PLANES.XY, [0, 0], 0, { w: 40, d: 40, h: 20 }, "new");
const top = (body: string) => ({ body, center: [0, 0, 20] as [number, number, number], normal: [0, 0, 1] as [number, number, number], area: 1600 });
const pocket = (body: string, extra: Record<string, unknown>) => ({ id: `P${++n}`, name: "Pocket", type: "pocket", face: top(body), at: [0, 0, 20], kind: "hex", width: 5.5, depth: 2.4, clearance: 0.15, angle: 0, ...extra }) as Feature;
const build = async (steps: Feature[]) => {
  const r = await regenerate(steps);
  const p = await bodyProperties(steps);
  return { v: p[0]?.volume ?? NaN, box: p[0]?.box, errors: r.errors.map((e) => e.message).join(" | ") };
};
const V = 40 * 40 * 20;
const W = 5.5 + 0.3;
const hex = (Math.sqrt(3) / 2) * W * W;
{
  const b = block();
  const r = await build([...b, pocket(b.at(-1)!.id, {})]);
  check("M3 hex nut pocket: built", !r.errors, r.errors);
  check("…the hexagon × 2.4 gone", Math.abs(V - r.v - hex * 2.4) < 1e-3, `${V - r.v} vs ${hex * 2.4}`);
}
{
  const b = block();
  const r = await build([...b, pocket(b.at(-1)!.id, { kind: "round", width: 6, depth: 3, clearance: 0.1 })]);
  const want = Math.PI * 3.1 * 3.1 * 3;
  check("6 × 3 magnet pocket: π · 3.1² · 3 gone", !r.errors && Math.abs(V - r.v - want) < want * 1e-6, `${r.errors} ${V - r.v} vs ${want}`);
}
let withAll: Feature[] = [];
{
  const b = block();
  withAll = [...b, pocket(b.at(-1)!.id, { slot: 10, hole: 3.2 })];
  const r = await build(withAll);
  const want = hex * 2.4 + (10 * W - hex / 2) * 2.4 + Math.PI * 1.6 * 1.6 * (20 - 2.4);
  check("nut pocket + slot 10 + M3 hole through: what is gone adds up", !r.errors && Math.abs(V - r.v - want) < 1e-3, `${r.errors} ${(V - r.v).toFixed(4)} vs ${want.toFixed(4)}`);
}
{
  const body = withAll[withAll.length - 2].id;
  const floor = { body, center: [2.5, 0, 17.6] as [number, number, number], normal: [0, 0, 1] as [number, number, number], area: 0 };
  // (The floor's middle: the hexagon's and the slot's floor less the hole - a point on it, not its exact centre.)
  const r = await build([...withAll, { id: "F1", name: "Fill", type: "fillCavity", face: floor } as Feature]);
  check("Fill Recess on the pocket's floor: the block whole again", !r.errors && Math.abs(r.v - V) < 1e-3, `${r.errors} ${r.v}`);
}
{
  // (A round wall, told as the page tells it: its centre on the axis, off the face itself.)
  const b = block();
  const body = b.at(-1)!.id;
  const steps = [...b, pocket(body, { kind: "round", width: 6, depth: 3, clearance: 0.1, at: [-10, 6, 20] })];
  const wall = { body, center: [-10, 6, 18.5] as [number, number, number], normal: [-1, 0, 0] as [number, number, number], area: Math.PI * 6.2 * 3 };
  const r = await build([...steps, { id: "F3", name: "Fill", type: "fillCavity", face: wall } as Feature]);
  check("Fill Recess on a magnet pocket's round wall: the block whole again", !r.errors && Math.abs(r.v - V) < 1e-3, `${r.errors} ${r.v}`);
}
{
  const b = block();
  const r = await build([...b, { id: "F2", name: "Fill", type: "fillCavity", face: top(b.at(-1)!.id) } as Feature]);
  check("Fill Recess on the top (no recess): refused, said", /not in a recess/.test(r.errors), r.errors);
}
{
  const b = block();
  const r = await build([...b, pocket(b.at(-1)!.id, { hole: 7 })]);
  check("a screw hole wider than the pocket: refused, said", /narrower than the pocket/.test(r.errors), r.errors);
}
done();
