// Inspect › analysis on the solids (src/kernel/inspect.ts, engine query): the bodies made by the steps as a hand makes
// them (boxes, round cuts through, a rounded top), then asked:
// - radii: a 6 mm hole's wall bends hollow at radius 3, a 10 mm bar domed at 5, a 2 mm rounding domed at 2;
// - continuity: a box's edges are creases (G0), a rounding's edges tangent (G1), none G2;
// - hole stacks: one hole through three stacked plates found as one stack, the plate with the bigger hole marked;
//   a hole in one body only not listed (unless asked);
// - symmetry: a box with a hole off-centre: symmetric across Y's middle, not across X's, by the volume off;
// - check geometry: sound bodies pass, nothing open, no short edges;
// - iso curves: lines on the round faces (on their radius), none on flat ones unless asked.
//   npx tsx tests/inspect.test.ts

import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { query, regenerate } from "../src/kernel/engine";
import { PLANES, primitiveSteps } from "../src/doc/primitives";
import type { Feature, Vec3 } from "../src/doc/types";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
let n = 0;
const app = { store: { newIdentity: (t: string, nm?: string) => ({ id: `${t}${++n}`, name: nm ?? t }), doc: { features: [] } } } as any;
const prim = (kind: string, c: [number, number], elev: number, s: Record<string, number>, mode: "new" | "cut" | "join" = "new") => primitiveSteps(app, kind as never, PLANES.XY, c, elev, s, mode);
const last = (steps: Feature[]) => steps.at(-1)!.id;
const near = (a: number | null | undefined, b: number, tol = 1e-3) => a != null && Math.abs(a - b) < tol;

// Three plates stacked, a 6 mm hole through the lower two and an 8 mm one through the top one; a bar beside them.
const p1 = prim("box", [0, 0], 0, { w: 40, d: 40, h: 10 });
const p2 = prim("box", [0, 0], 10, { w: 40, d: 40, h: 10 });
const p3 = prim("box", [0, 0], 20, { w: 40, d: 40, h: 10 });
const h1 = prim("cylinder", [8, 0], -1, { dia: 6, h: 22 }, "cut");
const h3 = prim("cylinder", [8, 0], 20, { dia: 8, h: 11 }, "cut");
const bar = prim("cylinder", [60, 0], 0, { dia: 10, h: 20 });
const lone = prim("box", [0, 60], 0, { w: 20, d: 20, h: 10 });
const loneHole = prim("cylinder", [0, 60], -1, { dia: 4, h: 12 }, "cut");
let steps: Feature[] = [...p1, ...p2, ...p3, ...h1, ...h3, ...bar, ...lone, ...loneHole];
const ids = { p1: last(p1), p2: last(p2), p3: last(p3), bar: last(bar), lone: last(lone) };
{
  const r = await regenerate(steps);
  check("the parts are made", !r.errors.length && r.bodies.length === 5, r.errors.map((e) => e.message).join(" | ") + ` ${r.bodies.length}`);
}
// The lone box's top edges rounded, radius 2.
{
  const made = await regenerate(steps);
  const B = made.bodies.find((b) => b.id === ids.lone)!;
  const edges = B.edges.filter((e) => Math.abs(e.mid[2] - 10) < 1e-6 && e.type === "LINE");
  steps = [...steps, { id: "round", name: "Fillet", type: "fillet", edges: edges.map((e) => ({ body: ids.lone, mid: e.mid, dir: e.dir, length: e.length })), radius: 2 } as Feature];
  const r = await regenerate(steps);
  check("its top edges rounded", !r.errors.length, r.errors.map((e) => e.message).join(" | "));
}

type FR = { body: string; face: number; concave: number | null; convex: number | null; kind: string };
const radii = await query<FR[]>(steps, "radii", {});
{
  const hollow = (b: string) => radii.filter((r) => r.body === b && r.concave != null).map((r) => r.concave!);
  const domed = (b: string) => radii.filter((r) => r.body === b && r.convex != null).map((r) => r.convex!);
  check("the 6 mm hole: hollow, radius 3", hollow(ids.p1).length > 0 && hollow(ids.p1).every((r) => near(r, 3)), JSON.stringify(hollow(ids.p1)));
  check("the 8 mm hole: hollow, radius 4", hollow(ids.p3).some((r) => near(r, 4)), JSON.stringify(hollow(ids.p3)));
  check("the bar: domed, radius 5, nothing hollow", domed(ids.bar).every((r) => near(r, 5)) && domed(ids.bar).length > 0 && !hollow(ids.bar).length, JSON.stringify(radii.filter((r) => r.body === ids.bar)));
  check("the rounding: domed, radius 2 (the 4 mm hole hollow, 2 too)", domed(ids.lone).some((r) => near(r, 2)) && hollow(ids.lone).some((r) => near(r, 2)), JSON.stringify(radii.filter((r) => r.body === ids.lone)));
  check("flat faces left out", radii.every((r) => r.kind !== "Plane"));
}

type EC = { body: string; edge: number; kind: "G0" | "G1" | "G2"; angle: number; points: Vec3[] };
{
  const cont = await query<EC[]>(steps, "continuity", { bodies: [ids.p2, ids.lone] });
  const of = (b: string, k: string) => cont.filter((c) => c.body === b && c.kind === k).length;
  check("a plate's edges: creases, 90°", of(ids.p2, "G0") >= 12 && !of(ids.p2, "G1") && cont.filter((c) => c.body === ids.p2 && c.kind === "G0").every((c) => near(c.angle, 90, 0.5)), `${of(ids.p2, "G0")} ${of(ids.p2, "G1")}`);
  check("the rounding's edges: tangent (G1), 8 of them", of(ids.lone, "G1") === 8, `G0 ${of(ids.lone, "G0")} G1 ${of(ids.lone, "G1")} G2 ${of(ids.lone, "G2")}`);
  check("points to draw each by", cont.every((c) => c.points.length > 2));
}

type HS = { point: Vec3; dir: Vec3; holes: { body: string; faces: number[]; diameter: number; from: number; to: number }[]; mixed: boolean };
{
  const stacks = await query<HS[]>(steps, "holeStacks", {});
  check("one stack: the hole through the three plates", stacks.length === 1 && stacks[0].holes.length === 3, JSON.stringify(stacks.map((s) => s.holes.map((h) => [h.body, h.diameter]))));
  const s = stacks[0];
  check("in order along it, 6, 6, 8 mm, the 8 marked", !!s && s.mixed && s.holes.map((h) => +h.diameter.toFixed(3)).join() === "6,6,8" && near(Math.abs(s.dir[2]), 1), JSON.stringify(s?.holes));
  check("each 10 mm long, one after the other", !!s && s.holes.every((h) => near(h.to - h.from, 10, 1e-3)) && near(s.holes[1].from, s.holes[0].to, 1e-3));
  const all = await query<HS[]>(steps, "holeStacks", { all: true });
  check("asked for all: the lone box's hole too", all.length === 2 && all.some((x) => x.holes.length === 1 && x.holes[0].body === ids.lone && near(x.holes[0].diameter, 4)), JSON.stringify(all.map((x) => x.holes.length)));
}

type Sym = { volume: number; off: number; offMirror: number; symmetric: number; meshHere: unknown; meshThere: unknown; at: number };
{
  const acrossY = await query<Sym>(steps, "symmetry", { body: ids.p1, axis: 1 });
  check("a plate with a hole at x = 8: symmetric across Y's middle", acrossY.symmetric > 0.9999 && acrossY.off < 1e-3 && !acrossY.meshHere, `${acrossY.symmetric} ${acrossY.off}`);
  const acrossX = await query<Sym>(steps, "symmetry", { body: ids.p1, axis: 0 });
  const hole = Math.PI * 9 * 10;
  check("not across X's: the hole's volume off on each side", near(acrossX.off, hole, 0.05) && near(acrossX.offMirror, hole, 0.05) && acrossX.symmetric < 0.99 && !!acrossX.meshHere && !!acrossX.meshThere, `${acrossX.off} ${hole} ${acrossX.symmetric}`);
  const atHole = await query<Sym>(steps, "symmetry", { body: ids.p1, axis: 0, at: 8 });
  check("across x = 8: the part beyond 28 and before -12 off", atHole.off > 1000, String(atHole.off));
}

type GC = { body: string; valid: boolean; solids: number; badFaces: number[]; badEdges: number[]; open: number[]; pinched: number; short: number[]; tolerance: number; inverted: boolean };
{
  const g = await query<GC[]>(steps, "checkGeometry", {});
  check("every body sound: valid, closed, one solid, no short edges, not inside out", g.length === 5 && g.every((b) => b.valid && b.solids === 1 && !b.open.length && !b.pinched && !b.short.length && !b.inverted && !b.badFaces.length), JSON.stringify(g.map((b) => [b.valid, b.solids, b.open.length, b.short.length])));
  check("tolerances tight", g.every((b) => b.tolerance > 0 && b.tolerance < 0.01), JSON.stringify(g.map((b) => b.tolerance)));
}

{
  const lines = await query<Vec3[][]>(steps, "isoCurves", { bodies: [ids.bar], n: 3 });
  // The bar's round side: 3 lines along it and 3 round it (cut where the face's seam is not).
  const onSide = lines.filter((l) => l.every((p) => near(Math.hypot(p[0] - 60, p[1]), 5, 1e-3)));
  check("the bar's round side: iso lines on it, on radius 5", onSide.length >= 6 && onSide.length === lines.length, `${onSide.length} of ${lines.length}`);
  const flat = await query<Vec3[][]>(steps, "isoCurves", { bodies: [ids.p2], n: 3 });
  const flatToo = await query<Vec3[][]>(steps, "isoCurves", { bodies: [ids.p2], n: 3, flat: true });
  const onHole = flat.filter((l) => l.every((p) => near(Math.hypot(p[0] - 8, p[1]), 3, 1e-3)));
  check("a plate: only on its hole's wall, unless flat faces are asked for", flat.length > 0 && onHole.length === flat.length && flatToo.length > flat.length, `${onHole.length} of ${flat.length}; ${flatToo.length}`);
}
{
  // One face's two iso lines through a tapped point (Project › Face curves): on the bar's round side, at (65, 0, 10),
  // one runs up the bar (x = 65, y = 0), the other round it at that height.
  const radii = await query<{ body: string; face: number; kind: string }[]>(steps, "radii", { bodies: [ids.bar] });
  const side = radii.find((r) => r.body === ids.bar && /Cylinder/.test(r.kind));
  const iso = side ? await query<{ u: Vec3[][]; v: Vec3[][] } | null>(steps, "isoAt", { body: ids.bar, face: side.face, at: [65, 0, 10] }) : null;
  const all = iso ? [...iso.u, ...iso.v] : [];
  const up = all.find((l) => l.every((p) => near(p[0], 65, 1e-3) && near(p[1], 0, 1e-3)));
  const round = all.find((l) => l.every((p) => near(p[2], 10, 1e-3) && near(Math.hypot(p[0] - 60, p[1]), 5, 1e-3)));
  check("face curves through a point: one up the bar, one round it at that height", !!up && !!round && Math.abs(Math.max(...up.map((p) => p[2])) - Math.min(...up.map((p) => p[2])) - 20) < 1e-3, JSON.stringify(all.map((l) => [l[0], l[l.length - 1]])));
}
done();
