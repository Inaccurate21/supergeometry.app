// Run: npx tsx tests/links.test.ts
// A sketch curve projected from a body's edge follows that edge: when the
// body changes, the curve is where the edge is now, and what the sketch
// dimensions to it moves with it - a pin 8 mm in from a plate's side stays
// 8 mm in when the plate is made wider.
import opencascade from "replicad-opencascadejs";
import { setOC, type Shape3D } from "replicad";
import { debugBodies, rebuildStats, regenerate } from "../src/kernel/engine";
import { arrangement, regionRef } from "../src/sketch/regions";
import { solve } from "../src/sketch/constraints";
import type { Feature, PlaneDef, SketchEntity, SketchFeature } from "../src/doc/types";

setOC(await (opencascade as unknown as () => Promise<any>)());
let failed = 0;
const check = (name: string, ok: boolean, info = "") => {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, info);
};
const XY: PlaneDef = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] };
const ABOVE: PlaneDef = { origin: [0, 0, 20], xDir: [1, 0, 0], normal: [0, 0, 1] };
const said = (r: any) => [...r.errors, ...(r.notes ?? [])].map((e: any) => e.message).join(" / ");

/** A plate w wide, 30 deep, 10 thick. */
const plate = (w: number): Feature[] => {
  const es = [{ id: "p", kind: "polyline", points: [[0, 0], [w, 0], [w, 30], [0, 30]], closed: true }];
  return [
    { id: "sA", name: "sA", type: "sketch", plane: XY, entities: es } as Feature,
    { id: "A", name: "A", type: "extrude", source: { kind: "profile", sketch: "sA", regions: arrangement(es as any).regions.map(regionRef) }, distance: 10, mode: "new" } as Feature,
  ];
};
const pickEdge = (r: any, body: string, at: [number, number, number]) => {
  const e = r.bodies.find((b: any) => b.id === body).edges.find((x: any) => Math.hypot(x.mid[0] - at[0], x.mid[1] - at[1], x.mid[2] - at[2]) < 0.01);
  return e && { body, mid: e.mid, dir: e.dir, length: e.length, steps: e.steps, curves: e.curves };
};
const pinAt = () => {
  const b = (debugBodies().get("pin") as Shape3D).boundingBox.bounds;
  return [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2];
};

{
  let r: any = await regenerate(plate(40));
  const side = pickEdge(r, "A", [40, 15, 10]);
  const front = pickEdge(r, "A", [20, 0, 10]);
  check("the plate's edges are there to follow", !!side?.steps && !!front?.steps);
  // A sketch above the plate: its side and front edges projected, a circle 8 from the side and 12 from the front.
  const es: SketchEntity[] = [
    { id: "ref-side", kind: "line", a: [40, 0], b: [40, 30] },
    { id: "ref-front", kind: "line", a: [0, 0], b: [40, 0] },
    { id: "c", kind: "circle", center: [32, 12], radius: 3 },
  ];
  const sketch = (entities: SketchEntity[]): SketchFeature => ({
    id: "s", name: "s", type: "sketch", plane: ABOVE, entities,
    constraints: [
      { id: "d1", type: "distance", pts: [{ e: "c", p: "c" }], curves: ["ref-side"], value: 8 },
      { id: "d2", type: "distance", pts: [{ e: "c", p: "c" }], curves: ["ref-front"], value: 12 },
    ],
    links: [{ id: "ref-side", edge: side }, { id: "ref-front", edge: front }],
  });
  const pin: Feature = { id: "pin", name: "pin", type: "extrude", source: { kind: "profile", sketch: "s", regions: arrangement([es[2]]).regions.map(regionRef) }, distance: 5, mode: "new" } as Feature;
  r = await regenerate([...plate(40), sketch(es), pin]);
  let at = pinAt();
  check("the pin is 8 in from the side, 12 from the front", !r.errors.length && Math.abs(at[0] - 32) < 1e-6 && Math.abs(at[1] - 12) < 1e-6, `${said(r)} at ${at}`);
  check("nothing to tell the page: the curves are where the edges are", !r.sketchEntities);

  // The plate made 60 wide: the side edge is at x = 60 now.
  r = await regenerate([...plate(60), sketch(es), pin]);
  at = pinAt();
  check("plate widened: the pin is still 8 in from its side", !r.errors.length && Math.abs(at[0] - 52) < 1e-6 && Math.abs(at[1] - 12) < 1e-6, `${said(r)} at ${at}`);
  const now: SketchEntity[] | undefined = r.sketchEntities?.s;
  const line = now?.find((e) => e.id === "ref-side") as any;
  const front2 = now?.find((e) => e.id === "ref-front") as any;
  check("the page is told the curves as they are now", !!line && Math.abs(line.a[0] - 60) < 1e-9 && Math.abs(line.b[0] - 60) < 1e-9 && Math.abs(Math.max(front2.a[0], front2.b[0]) - 60) < 1e-9, JSON.stringify(now));

  // The page takes them as the sketch's own: only the sketch is gone over again, what's made from it stays.
  const taken = JSON.parse(JSON.stringify(now)) as SketchEntity[];
  r = await regenerate([...plate(60), sketch(taken), pin]);
  at = pinAt();
  check("taken into the project: nothing more to tell, the pin where it was", !r.errors.length && !r.sketchEntities && Math.abs(at[0] - 52) < 1e-6, `${said(r)} ${JSON.stringify(r.sketchEntities)}`);
  check("and only the sketch was gone over again", rebuildStats.ran === 1 && rebuildStats.reused === 1, JSON.stringify(rebuildStats));

  // Narrower than the pin's distance allows nothing odd: 20 wide, the pin at 12.
  r = await regenerate([...plate(20), sketch(taken), pin]);
  at = pinAt();
  check("plate narrowed: the pin follows back", !r.errors.length && Math.abs(at[0] - 12) < 1e-6, `${said(r)} at ${at}`);

  // The body it follows deleted from before it: the curve stays, and the step says so.
  const lone = sketch(es);
  lone.links = [{ id: "ref-side", edge: { ...side, body: "none" } }];
  r = await regenerate([...plate(40), lone, pin]);
  check("the body gone: the curve stays where it was, with a note", !r.errors.length && /gone/.test(said(r)) && !r.sketchEntities && Math.abs(pinAt()[0] - 32) < 1e-6, said(r));
}

// In the sketch itself a curve that follows an edge doesn't move: the rest moves to it.
{
  const es: SketchEntity[] = [
    { id: "ref-a", kind: "line", a: [0, 0], b: [0, 10] },
    { id: "c", kind: "circle", center: [5, 5], radius: 1 },
  ];
  const r = solve(es, [{ id: "d", type: "distance", pts: [{ e: "c", p: "c" }], curves: ["ref-a"], value: 9 }]);
  const line = r.entities.find((e) => e.id === "ref-a") as any;
  const c = r.entities.find((e) => e.id === "c") as any;
  check("a dimension to it moves the other curve, not it", r.ok && line.a[0] === 0 && line.b[0] === 0 && Math.abs(c.center[0] - 9) < 1e-6, JSON.stringify(r.entities));
  const pulled = solve(es, [], { drag: [{ ref: { e: "ref-a", p: "a" }, to: [4, 4] }] });
  check("dragged, it stays", (pulled.entities.find((e) => e.id === "ref-a") as any).a[0] === 0);
}

// A square that was a rectangle taken apart (its lines know which side each was), 8 from the plate's side, pulled up,
// a round on its corner at (32, 5). The plate made 60 wide: the square moves 20 with the side, and the round is on the
// corner at (52, 5). (Moved along, its lines lost which sides they were, and the round went to the corner at (42, 5).)
{
  let r: any = await regenerate(plate(40));
  const side = pickEdge(r, "A", [40, 15, 10]);
  const P: [number, number][] = [[22, 5], [32, 5], [32, 15], [22, 15]];
  const sq = P.map((p, i) => ({ id: `l${i}`, kind: "line", a: p, b: P[(i + 1) % 4], was: `sq:${i}` })) as SketchEntity[];
  const joins = [0, 1, 2, 3].map((i) => ({ id: `j${i}`, type: "coincident", pts: [{ e: `l${i}`, p: "b" }, { e: `l${(i + 1) % 4}`, p: "a" }] }));
  const sk = { id: "s", name: "s", type: "sketch", plane: ABOVE, entities: [{ id: "ref-side", kind: "line", a: [40, 0], b: [40, 30] }, ...sq], constraints: [...joins, { id: "d1", type: "distance", pts: [{ e: "l1", p: "a" }], curves: ["ref-side"], value: 8 }], links: [{ id: "ref-side", edge: side }] } as Feature;
  const pin = { id: "pin", name: "pin", type: "extrude", source: { kind: "profile", sketch: "s", regions: arrangement(sq).regions.map(regionRef) }, distance: 5, mode: "new" } as Feature;
  r = await regenerate([...plate(40), sk, pin]);
  const corner = r.bodies.find((b: any) => b.id === "pin").edges.find((x: any) => Math.hypot(x.mid[0] - 32, x.mid[1] - 5, x.mid[2] - 22.5) < 0.01);
  const round = { id: "F", name: "F", type: "fillet", radius: 2, edges: [{ body: "pin", mid: corner.mid, dir: corner.dir, length: corner.length, steps: corner.steps, curves: corner.curves }] } as Feature;
  r = await regenerate([...plate(60), sk, pin, round]);
  const at = r.bodies.find((b: any) => b.id === "pin")?.faces.filter((f: any) => f.step === "F").map((f: any) => f.center) ?? [];
  check("a taken-apart square following the plate's side: its corner's round goes with it", !r.errors.length && at.length === 1 && Math.abs(at[0][0] - 51.27) < 0.1 && Math.abs(at[0][1] - 5.73) < 0.1, `${said(r)} ${JSON.stringify(at)}`);
}
process.exit(failed ? 1 : 0);
