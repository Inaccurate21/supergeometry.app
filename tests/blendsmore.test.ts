// Run: npx tsx tests/blendsmore.test.ts - rounds and bevels on more of the parts people print: what was refused, or
// built wrong, or brought the engine down, where there is room for the round or a plain way to run it out.
//
// - A bevel on a face's outline with inside and outside corners: the corner where the two meet was closed with a
//   rounded patch, a blob on a flat bevel that stood out past the body's own faces. Rounds only get that patch.
// - A round on a bore's rim wider than the ring of wall round it (a hinge barrel's bore): the engine broke down.
//   The app's own round is made, cutting on through the ring's far edge.
// - A bevel wider than a face beside it, or on an inside corner the kernel will not bevel, or on a round rim that
//   runs off the plate's side: refused where the same round was made. Built from its own section, as the round is.
// - A boss whose side just reaches the plate's side: its foot (two arcs that meet there) took no round and no bevel
//   at any size. Made by the app, run out at the plate's side; one arc picked, the other is taken with it.
// - A round built by the app where nothing is too big was said to be "too big for a face beside it".
// - A result the kernel calls sound but that is wrong - an edge too short to see left behind, a face standing out past
//   the body, a pinched edge, far more taken than the edges account for - was handed over as built. The app's own
//   exact round or bevel is taken instead, or the same step a hair smaller, or the step is refused with what is wrong.
// - Both rims of a thin wall rounded more than half its thickness were refused: the wall's top is now rounded right
//   over, as big as the wall allows, with a note.
// - A pick of several edges that failed on a few of them was refused whole: the rest is now built, the edges left out
//   said in a note and handed on (their lines) for the page to show; so is the edge at fault of a step refused.
// - The straight edge between a flat face and a round bar lying along it took no round and no bevel near the size
//   that still fits (the kernel failed, or left a wrong body): built from its cross-section, the same all along.
// - "Too big for the faces around that edge" said nothing of what would fit: it now says how much room the flat face
//   beside the edge has, where that is less than what was asked.
import { regenerate as regenerateNow } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";
import { bodies, check, circle, done, extrude, health, poly, profile, rect, sketch, XY, XZ, YZ } from "./kit";
import type { SketchEntity } from "../src/doc/types";
import { PARTS } from "./blendparts";
import type { Shape3D } from "replicad";
// Its steps are built as steps made before a body's separate pieces became bodies of their own: what is measured
// here is one body, pieces and all (tests/apartbodies.test.ts has the pieces as bodies).
const regenerate = ((fs: any, ...rest: any[]) => (regenerateNow as any)(fs.map((f: any) => (typeof f.gen === "number" ? f : { ...f, gen: 8 })), ...rest)) as typeof regenerateNow;

type E = { mid: number[]; dir: number[]; length: number; start: number[]; end: number[]; type: string; seam?: boolean; steps?: string[]; curves?: string[] };
const d = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const cut = (id: string, s: Feature, by: number) => extrude(id, s, by, "cut", { target: "E" });
const join = (id: string, s: Feature, by: number) => extrude(id, s, by, "join", { target: "E" });

const MORE: Record<string, () => Feature[]> = {
  ...PARTS,
  // A plate with a barrel along its edge, bored: 2.4 of wall round the bore.
  hinge: () => {
    const s = sketch("s", XY(), [rect("r", 0, 0, 40, 30)]);
    const c = sketch("c", XZ(), [circle("c", 0, 0, 4)]);
    const h = sketch("h", XZ(), [circle("h", 0, 0, 1.6)]);
    return [s, extrude("E", s, 4), c, join("C", c, -30), h, cut("H", h, -30)];
  },
  // A boss whose side just reaches the plate's side.
  bosstan: () => {
    const s = sketch("s", XY(), [rect("r", 0, 0, 60, 40)]);
    const c = sketch("c", XY(8), [circle("c", 30, 10, 10)]);
    return [s, extrude("E", s, 8), c, join("B", c, 12)];
  },
  // A plate with a blind hole 2 from one side and 3 from another.
  nearhole: () => {
    const s = sketch("s", XY(), [rect("r", 0, 0, 60, 40)]);
    const h = sketch("h", XY(8), [circle("c", 54, 7, 4)]);
    return [s, extrude("E", s, 8), h, cut("H", h, -4)];
  },
  // A U channel, its walls 1.2 thick.
  channel: () => {
    const s = sketch("s", XZ(), [poly("u", [[0, 0], [30, 0], [30, 20], [28.8, 20], [28.8, 1.2], [1.2, 1.2], [1.2, 20], [0, 20]])]);
    return [s, extrude("E", s, 40)];
  },
  // A screw boss on a plate, four ribs 2.5 wide running into it.
  ribboss: () => {
    const s = sketch("s", XY(), [rect("r", 0, 0, 60, 60)]);
    const c = sketch("c", XY(4), [circle("c", 30, 30, 7)]);
    const r = sketch("r", XY(4), [rect("r1", 8, 28.75, 52, 31.25), rect("r2", 28.75, 8, 31.25, 52)]);
    const h = sketch("h", XY(24), [circle("h", 30, 30, 2.5)]);
    return [s, extrude("E", s, 4), c, join("B", c, 20), r, join("R", r, 12), h, cut("H", h, -16)];
  },
  // A hollow box, a screw post run into its corner: 0.43 of the post's top left between the wall and the post's hole.
  casebox: () => {
    const s = sketch("s", XY(), [rect("r", 0, 0, 60, 40)]);
    const p = sketch("p", XY(2), [circle("b", 5, 5, 4)]);
    const h = sketch("h", XY(16), [circle("b", 5, 5, 1.5)]);
    return [s, extrude("E", s, 22), { id: "Sh", name: "Sh", type: "shell", body: "E", faces: [{ body: "E", center: [30, 20, 22], normal: [0, 0, 1], area: 2400 }], thickness: 2 } as Feature, p, join("P", p, 14), h, cut("H", h, -10)];
  },
  // A block, a round bar lying across it and a ball, run into each other and joined.
  prims: () => {
    const s = sketch("s", XY(), [rect("r", -20, -15, 20, 15)]);
    const c = sketch("c", YZ(-28), [circle("c", 0, 16, 9)]);
    const bs = [{ id: "a", kind: "arc", a: [0, 8], m: [12, 20], b: [0, 32] } as unknown as SketchEntity, poly("l", [[0, 32], [0, 8]], false)];
    const ball = { id: "S", name: "S", type: "revolve", source: profile("b", bs), axis: { origin: [0, 0, 0], dir: [0, 0, 1] }, angle: 360, mode: "new" } as unknown as Feature;
    return [s, extrude("E", s, 16), c, extrude("C", c, 56), sketch("b", XZ(), bs), ball, { id: "U", name: "U", type: "boolean", op: "union", target: "E", tools: ["C", "S"] } as unknown as Feature];
  },
  // A pipe 1.5 thick standing on a flange, bored through.
  tube: () => {
    const s = sketch("s", XY(), [circle("f", 0, 0, 16)]);
    const t = sketch("t", XY(4), [circle("t", 0, 0, 8)]);
    const h = sketch("h", XY(24), [circle("h", 0, 0, 6.5)]);
    return [s, extrude("E", s, 4), t, join("T", t, 20), h, cut("H", h, -24)];
  },
};

/** A part built, and a way to try one more step on it. */
async function part(name: string) {
  const base = MORE[name]();
  const r0: any = await regenerate(base);
  const b0 = r0.bodies[0];
  const id: string = b0.id;
  const shape = bodies().get(id) as Shape3D;
  const h0 = health(shape);
  const edges: E[] = b0.edges.filter((e: E) => !e.seam);
  const at = (p: number[]) => edges.slice().sort((a, b) => d(a.mid, p) - d(b.mid, p))[0];
  /** The edges round the face whose middle is nearest `p`. */
  const outline = (p: number[]): E[] => {
    const fi = (b0.faces as { center: number[] }[]).map((f, i) => [d(f.center, p), i]).sort((a, b) => a[0] - b[0])[0][1];
    const es: E[] = [];
    for (const fe of shape.faces[fi].edges) {
      const m = fe.pointAt(0.5).toTuple();
      const best = edges.slice().sort((a, b) => d(a.mid, m) - d(b.mid, m))[0];
      if (best && d(best.mid, m) < 1e-4 && !es.includes(best)) es.push(best);
    }
    return es;
  };
  const blend = async (type: "fillet" | "chamfer", es: E[], radius: number, gen?: number) => {
    let r: any;
    try {
      r = await regenerate([...base, { id: "X", name: "X", type, edges: es.map((e) => ({ body: id, mid: e.mid, dir: e.dir, length: e.length, steps: e.steps, curves: e.curves })), radius, ...(gen !== undefined ? { gen } : {}) } as Feature]);
    } catch (err) {
      return { err: String(err), ok: false, dv: NaN, faces: 0, note: "", box: h0.box, short: NaN, shown: 0 };
    }
    const err: string | undefined = r.errors.find((e: any) => e.featureId === "X")?.message;
    const s = bodies().get(id) as Shape3D | undefined;
    const h = !err && s ? health(s) : null;
    const note: string = (r.notes ?? []).filter((e: any) => e.featureId === "X").map((e: any) => e.message).join(" | ");
    // (The shortest edge of the result: one far under a thousandth is what is left of a face taken all but a hair.)
    const short = !err && s ? Math.min(...s.edges.map((e) => e.length).filter((l) => l > 1e-9)) : NaN;
    // (The edges the step's error or note is about, handed on for the page to show: how many.)
    const shown: number = [...(r.errors ?? []), ...(r.notes ?? [])].filter((e: any) => e.featureId === "X").reduce((n: number, e: any) => n + (e.edges?.length ?? 0), 0);
    return { err, ok: !err && !!h?.healthy, dv: h ? h.volume - h0.volume : NaN, faces: h?.faces ?? 0, note, box: h?.box ?? h0.box, short, shown };
  };
  /** How far the body reaches past the box it had. */
  const grew = (box: number[][]) => Math.max(...[0, 1, 2].map((k) => Math.max(h0.box[0][k] - box[0][k], box[1][k] - h0.box[1][k])));
  return { edges, at, outline, blend, grew, h0 };
}

// ---------------------------------------------------------------- a bevel where inside and outside corners meet
{
  const p = await part("bracket");
  const top = p.outline([29, -15, 8]);
  for (const size of [0.4, 1]) {
    const a = await p.blend("chamfer", top, size);
    check(`a bracket's foot plate, its top's whole outline bevelled ${size}: flat bevels, nothing standing out past the body`, top.length === 5 && a.ok && p.grew(a.box) < 1e-6 && a.faces === 15, { got: a.err ?? a.dv, faces: a.faces, grew: p.grew(a.box) });
  }
  const b = await p.blend("fillet", top, 0.4);
  check("... rounded 0.4: made, and not said to be too big for a face", b.ok && b.dv < 0 && !/too big/.test(b.note), b.err ?? b.note);
}

// ---------------------------------------------------------------- a round wider than the ring round a bore
{
  const p = await part("hinge");
  const rim = p.at([0, 30, 1.6]);
  const small = await p.blend("fillet", [rim], 2.3);
  check("a hinge barrel's bore (2.4 of wall round it), its rim rounded 2.3: made as ever", small.ok && small.dv < 0 && small.note === "", small.err ?? small.note);
  let last = small.dv;
  for (const size of [2.45, 2.5, 3]) {
    const a = await p.blend("fillet", [rim], size);
    check(`... rounded ${size}: made, cutting on through the barrel's side (the engine broke down)`, a.ok && a.dv < last && p.grew(a.box) < 1e-6 && /too big for a face beside it/.test(a.note), a.err ?? [a.dv, a.note]);
    last = a.dv;
  }
}

// ---------------------------------------------------------------- bevels built from their own section
{
  const p = await part("nearhole");
  const rim = p.at([50, 7, 8]);
  const fits = await p.blend("chamfer", [rim], 1.9);
  check("a hole 2 from a plate's side, its rim bevelled 1.9: made as ever", fits.ok && fits.dv < 0 && fits.note === "", fits.err ?? fits.note);
  let last = fits.dv;
  for (const size of [2, 2.5, 3.5]) {
    const a = await p.blend("chamfer", [rim], size);
    check(`... bevelled ${size}: made, cut off at the plate's side`, a.ok && a.dv < last && p.grew(a.box) < 1e-6, a.err ?? [a.dv, a.note]);
    last = a.dv;
  }
  const c = await part("channel");
  // The inside corner along the channel's floor, 40 long: a bevel of 1 there adds a wedge of 0.5 x 1 x 1 x 40.
  const floor = await c.blend("chamfer", [c.at([1.2, -20, 1.2])], 1);
  check("a channel's inside floor corner bevelled 1: a wedge of 20 added", floor.ok && Math.abs(floor.dv - 20) < 1e-6, floor.err ?? floor.dv);
  // The wall's outer top edge, the wall 1.2 thick: a bevel of 2.5 cuts on through the wall's inner face.
  const wall = await c.blend("chamfer", [c.at([0, -20, 20])], 2.5);
  check("... its wall's outer top edge (1.2 thick) bevelled 2.5: made, cutting on through the wall, and said", wall.ok && wall.dv < 0 && c.grew(wall.box) < 1e-6 && /too big for a face beside it/.test(wall.note), wall.err ?? [wall.dv, wall.note]);
}

// ---------------------------------------------------------------- a boss that just reaches the plate's side
{
  const p = await part("bosstan");
  const foot = [p.at([37.071, 2.929, 8]), p.at([22.929, 17.071, 8])];
  // A fill all round the boss, less what the plate's side cuts off: a little under (1 - pi/4) r^2 x 2 pi (10 + r/4.5).
  for (const size of [0.4, 1, 2.5]) {
    const full = (1 - Math.PI / 4) * size * size * 2 * Math.PI * (10 + size / 4.5);
    const a = await p.blend("fillet", foot, size);
    check(`a boss that just reaches the plate's side, its foot rounded ${size}: a fill of a little under ${full.toFixed(2)}, run out at the side`, a.ok && a.dv > full * 0.85 && a.dv < full && p.grew(a.box) < 1e-6, a.err ?? a.dv);
    const one = await p.blend("fillet", [foot[1]], size);
    check(`... one of its two arcs picked: the same, the other arc taken with it, and said`, one.ok && Math.abs(one.dv - a.dv) < 1e-6 && /carried on along 1 more edge/.test(one.note), one.err ?? [one.dv, one.note]);
  }
  for (const size of [0.4, 1, 2.5]) {
    const full = 0.5 * size * size * 2 * Math.PI * (10 + size / 3);
    const a = await p.blend("chamfer", foot, size);
    check(`... bevelled ${size}: a fill of a little under ${full.toFixed(2)}`, a.ok && a.dv > full * 0.85 && a.dv < full && p.grew(a.box) < 1e-6, a.err ?? a.dv);
  }
  // The plate's top, its whole outline (the foot with the plate's four top edges - the front one in two pieces).
  const top = p.outline([30, 21.5, 8]);
  const a = await p.blend("fillet", top, 1);
  check("... the plate's top, its whole outline rounded 1: made, sound", top.length === 7 && a.ok && p.grew(a.box) < 1e-6, a.err ?? a.note);
}

// ---------------------------------------------------------------- wrong bodies the kernel calls sound
{
  const p = await part("ribboss");
  // A rib's top edge, the rib 2.5 wide and 44 long less the boss: a round of 2.5 takes its top's whole width.
  const top = p.at([15.56, 28.75, 16]);
  for (const type of ["fillet", "chamfer"] as const) {
    const a = await p.blend(type, [top], 2.5);
    check(`a rib 2.5 wide, its top edge ${type === "fillet" ? "rounded" : "bevelled"} 2.5: made, with no edge too short to see left behind (one of 0.0000025 was)`, a.ok && a.dv < 0 && a.short > 1e-3, a.err ?? [a.dv, a.short]);
  }
  const c = await part("casebox");
  // The inside edge between the wall and the post's top, 5.29 long: a round of 0.4 fills 5.29 x 0.4 x 0.4 x (1 - pi/4).
  const inside = c.at([5, 2, 16]);
  const r = await c.blend("fillet", [inside], 0.4);
  check("a post run into a box's corner, the edge between its top and the wall rounded 0.4: a round's fill, about 0.18 (a square step of 1.04 was built)", r.ok && r.dv > 0.1 && r.dv < 0.25, r.err ?? r.dv);
  const b = await c.blend("chamfer", [inside], 0.4);
  check("... bevelled 0.4: a wedge of about 0.42 (1.3 was added)", b.ok && b.dv > 0.3 && b.dv < 0.5, b.err ?? b.dv);
  const q = await part("prims");
  // The block's end edge beside the bar, 6 long: a bevel of 11.17 is a wedge of 0.5 x 11.17 x 11.17 x 6 = 374.3.
  const end = q.at([20, -12, 16]);
  const e = await q.blend("chamfer", [end], 11.17);
  check("a block with a bar lying on it, the 6 of its end edge beside the bar bevelled 11.17: a wedge of 374 (the whole end was cut off, bar and all: 2238)", e.err !== undefined || (e.ok && e.dv < -300 && e.dv > -450), e.err ?? e.dv);
  // (The last look does not take a round that runs on along a smooth outline for one that took too much.)
  const rb = await part("roundedbox");
  const low = await rb.blend("fillet", [rb.at([25, 0, 0])], 1);
  check("a box with rounded corners, one straight bottom edge rounded 1: the round runs on all the way round the bottom, 35.4 (not that one edge alone)", low.ok && low.dv < -33 && low.dv > -37, low.err ?? low.dv);
  const floor = await rb.blend("fillet", [rb.at([25, 2.5, 2.5])], 1);
  check("... one straight edge inside along the floor rounded 1: all the way round the floor, 32", floor.ok && floor.dv > 30 && floor.dv < 34, floor.err ?? floor.dv);
  const l = await part("loft");
  // The loft's bottom face, its whole outline: the kernel's round of 2.5 stood 0.26 out past the body.
  const foot = l.outline([15, 7.5, 0]);
  const g = await l.blend("fillet", foot, 2.5);
  check("a loft's bottom outline rounded 2.5: nothing standing out past the body - built within its box, or refused with those words", g.ok ? l.grew(g.box) < 0.03 : /standing past|too short to build on|doesn't fit/.test(g.err ?? ""), g.err ?? l.grew(g.box));
}

// ---------------------------------------------------------------- a refusal that says what would fit
{
  const p = await part("tube");
  // The pipe's top outer rim: its flat top is a ring 1.5 wide.
  const rim = p.at([-8, 0, 24]);
  for (const type of ["fillet", "chamfer"] as const) {
    const a = await p.blend(type, [rim], 20);
    check(`a pipe 1.5 thick, its top's outer rim ${type === "fillet" ? "rounded" : "bevelled"} 20: refused, and told the face beside it has room for about 1.5`, !a.ok && /doesn't fit here/.test(a.err ?? "") && /room for about 1\.5\./.test(a.err ?? ""), a.err ?? a.dv);
  }
}

// ---------------------------------------------------------------- both rims of a thin wall: rounded right over
{
  const p = await part("tube");
  // The pipe's top, a ring 1.5 wide: its outer and inner rim rounded 2 is the top rounded right over, 0.75 - a
  // half circle on the wall. What that takes: (1.5 x 0.75 - half a circle of 0.75) round the wall's middle, 7.25.
  const rims = [p.at([-8, 0, 24]), p.at([-6.5, 0, 24])];
  const want = (1.5 * 0.75 - (Math.PI * 0.75 * 0.75) / 2) * 2 * Math.PI * 7.25;
  const a = await p.blend("fillet", rims, 2);
  check("a pipe 1.5 thick, both rims of its top rounded 2: the top rounded right over (0.75), with a note saying so", a.ok && Math.abs(a.dv + want) < 0.05 && /as large as the wall allows \(0\.75\)/.test(a.note), a.err ?? `${a.dv} want ${-want} ${a.note}`);
  check("... and nothing of the flat top left as a sliver", a.ok && a.short > 1e-2, a.short);
  // (One rim alone, and a bevel on both: as before.)
  const one = await p.blend("fillet", [rims[0]], 0.5);
  check("... one rim rounded 0.5: as asked, no such note", one.ok && !/wall allows/.test(one.note), one.err ?? one.note);
  const b = await p.blend("chamfer", rims, 2);
  check("... both rims bevelled 2: refused as too narrow for both", !b.ok && /too narrow for both/.test(b.err ?? ""), b.err ?? b.dv);
}

// ---------------------------------------------------------------- a pick that fails on a few edges: the rest built
{
  const c = await part("channel");
  // A U channel 40 long, walls 1.2: both rims of one wall's top and the outer bottom edge, rounded 2. The rims have
  // no room; the bottom edge takes (1 - pi / 4) x 2 x 2 along its 40.
  const rims = [c.at([0, -20, 20]), c.at([1.2, -20, 20])];
  const low = c.at([30, -20, 0]);
  const want = (1 - Math.PI / 4) * 4 * 40;
  const a = await c.blend("fillet", [...rims, low], 2, 1);
  check("a channel's two wall rims and a bottom edge rounded 2, made before (generation 1): the bottom edge rounded, the rims left out and said so", a.ok && Math.abs(a.dv + want) < 0.05 && /2 edges were left out: there is no room beside them/.test(a.note), a.err ?? `${a.dv} want ${-want} ${a.note}`);
  check("... the two edges left out are handed on to be shown", a.shown === 2, a.shown);
  // Made now: the rims rounded right over as well, 0.6 (half the wall), which takes (1.2 x 0.6 - half a circle of
  // 0.6) along the 40.
  const over = (1.2 * 0.6 - (Math.PI * 0.6 * 0.6) / 2) * 40;
  const n = await c.blend("fillet", [...rims, low], 2);
  check("... the same made now: the bottom edge rounded 2 and the wall's top rounded right over (0.6), one note saying both", n.ok && Math.abs(n.dv + want + over) < 0.05 && /rounded right over, as large as the wall allows \(0\.6\).*The other was rounded at 2\./.test(n.note) && !/left out/.test(n.note) && n.shown === 0, n.err ?? `${n.dv} want ${-want - over} ${n.note} ${n.shown}`);
  // (Rounded 0.5: room for both, built whole as asked.)
  const small = await c.blend("fillet", [...rims, low], 0.5);
  check("... rounded 0.5: all three as asked, no note", small.ok && Math.abs(small.dv + (1 - Math.PI / 4) * 0.25 * 40 * 3) < 0.05 && !small.note, small.err ?? `${small.dv} ${small.note}`);
  const b = await c.blend("chamfer", [...rims, low], 2);
  check("... bevelled 2: the same, a wedge of 80 off the bottom edge", b.ok && Math.abs(b.dv + 80) < 0.05 && /2 edges were left out/.test(b.note) && b.shown === 2, b.err ?? `${b.dv} ${b.note}`);
  // (A pick that builds whole: nothing left out, nothing shown.)
  const whole = await c.blend("fillet", [low, c.at([0, -20, 0])], 2);
  check("... both bottom edges rounded 2: built whole, no word of edges left out", whole.ok && Math.abs(whole.dv + 2 * want) < 0.05 && !/left out/.test(whole.note) && whole.shown === 0, whole.err ?? `${whole.dv} ${whole.note}`);
  // (Refused outright: the edge at fault is handed on.)
  const t = await part("tube");
  const r = await t.blend("chamfer", [t.at([-8, 0, 24])], 20);
  check("a pipe's rim bevelled 20: refused, and the edge handed on to be shown", !r.ok && r.shown === 1, r.err ?? r.shown);
}

// ---------------------------------------------------------------- the straight edge between a flat face and a bar lying on it
{
  const p = await part("prims");
  // The bar (9 round, its middle line on the block's top) meets the top along straight edges that end at the ball.
  // A round of 5.1 there, seen end on: an arc touching the top and the bar, its middle 5.1 over the top and 14.1
  // from the bar's middle line. What it fills: the triangle bar's middle - arc's foot - arc's middle, less the
  // bar's slice of it and the arc's own. It runs a little way into the ball, so a little less than that is added.
  const R = 9;
  const fill = (r: number) => {
    const y = Math.sqrt((R + r) * (R + r) - r * r);
    const th = Math.atan2(r, y);
    return (y * r) / 2 - (R * R * th) / 2 - (r * r * (Math.PI / 2 - th)) / 2;
  };
  // A bevel of 5.1: 5.1 along the top, and to the point of the bar 5.1 from the edge; the triangle less the bar's bulge.
  const wedge = (r: number) => {
    const a = 2 * Math.asin(r / (2 * R));
    return (r * R * Math.sin(a)) / 2 - (R * R * (a - Math.sin(a))) / 2;
  };
  for (const y of [9, -9]) {
    const e = p.at([13.43, y, 16]);
    const a = await p.blend("fillet", [e], 5.1);
    const want = fill(5.1) * e.length;
    check(`a bar lying on a block, the straight edge between them (y ${y}) rounded 5.1: built, as much added as its section along the edge`, a.ok && a.dv <= want + 1e-3 && a.dv > want - 0.6 && p.grew(a.box) < 1e-6 && !(a.short < 1e-3), a.err ?? `${a.dv} of ${want}, ${a.note}`);
    const b = await p.blend("chamfer", [e], 5.1);
    const wantB = wedge(5.1) * e.length;
    check(`... bevelled 5.1: built the same way`, b.ok && b.dv <= wantB + 1e-3 && b.dv > wantB - 3.5 && p.grew(b.box) < 1e-6 && !(b.short < 1e-3), b.err ?? `${b.dv} of ${wantB}, ${b.note}`);
  }
  // (Small, where the kernel builds it: the same section, run on a little way round the ball at the edge's end.)
  const s = await p.blend("fillet", [p.at([13.43, 9, 16])], 2);
  check("... rounded 2: as before, the same measure", s.ok && Math.abs(s.dv - fill(2) * p.at([13.43, 9, 16]).length) < 0.3 && !s.note, s.err ?? s.dv);
}

// (A screw post run into a hollow box's corner: 0.35 of the wall is left between the post and the corner. Rounded 1
// along the post's foot on the wall, the gap would be filled up whole with no round to see: refused, with the room.)
{
  const c = await part("casebox");
  const r = await c.blend("fillet", [c.at([2.35, 2, 9])], 1);
  check("a post run into a box's corner, the sliver of wall beside it rounded 1: refused (the gap was filled up whole and called a round)", !r.ok && /room for about/.test(r.err ?? ""), r.err ?? r.dv);
}

// (A wall leaning 3 degrees, the four edges of its slanted side bevelled 1: where the bevels meet at its corners they
// leave edges 0.002 long, whatever the size - not a face taken all but a hair. Refused with "try a slightly bigger or
// smaller distance", which never helped; built from generation 2 on. What it takes: half of 1 x 1 times the sine of
// the angle between the faces along each edge, less a third at each of the four corners where two bevels overlap.)
{
  const a = (3 * Math.PI) / 180;
  const lean = 15 * Math.tan(a);
  const s = sketch("s", XZ(), [poly("w", [[0, 0], [3 + 2 * lean, 0], [3 + lean, 15], [lean, 15]])]);
  const base = [s, extrude("E", s, -30)];
  const r0: any = await regenerate(base);
  const v0 = health(bodies().get("E") as Shape3D).volume;
  const side = r0.bodies[0].edges.filter((e: E) => Math.abs(e.mid[0] - (3 + 1.5 * lean)) < 1e-6 || (Math.abs(e.mid[1] - 15) < 1e-6 && ((Math.abs(e.mid[0] - (3 + 2 * lean)) < 1e-6 && Math.abs(e.mid[2]) < 1e-6) || (Math.abs(e.mid[0] - (3 + lean)) < 1e-6 && Math.abs(e.mid[2] - 15) < 1e-6))));
  const want = 30 * Math.cos(a) + 15 / Math.cos(a) - 4 / 3;
  const step = (gen: number) => ({ id: "X", name: "X", type: "chamfer", radius: 1, gen, edges: side.map((e: E) => ({ body: "E", mid: e.mid, dir: e.dir, length: e.length })) }) as unknown as Feature;
  const r: any = await regenerate([...base, step(2)]);
  const dv = v0 - health(bodies().get("E") as Shape3D).volume;
  check("a wall leaning 3 degrees, the four edges of its side bevelled 1: built, what the bevels take", side.length === 4 && !r.errors.length && Math.abs(dv - want) < 0.02, `${side.length} ${r.errors.map((e: any) => e.message)} ${dv} want ${want}`);
  const old: any = await regenerate([...base, step(1)]);
  check("... the same step made before: refused as it was", /all but a hair/.test(old.errors.map((e: any) => e.message).join()), old.errors.map((e: any) => e.message));
}

// (A box 20 x 20 x 10 hollowed to a 1.2 wall, a groove cut 1 into its two long walls from inside at 6 to 8 high -
// 0.2 of wall left there - and its four upright corners rounded 3: each round breaks into the groove. The kernel's
// round ran on through the groove's faces, a body every check called sound, and every boolean on it then failed,
// saying the bodies did not overlap. Now the round is made exactly: what four rounds take, less the bit of each
// that was groove already; and a block across a corner at the groove's height takes what is there.)
{
  const s = sketch("s", XY(), [rect("r", 0, 0, 20, 20)]);
  const p = sketch("p", XY(2), [rect("q", 1.2, 1.2, 18.8, 18.8)]);
  const g = sketch("g", XY(6), [rect("q", 1.2, 0.2, 18.8, 19.8)]);
  const base = [s, extrude("E", s, 10), p, cut("P", p, 8), g, cut("G", g, 2)];
  const corners = [[0, 0], [20, 0], [20, 20], [0, 20]].map(([x, y]) => ({ body: "E", mid: [x, y, 5], dir: [0, 0, 1], length: 10 }));
  const r: any = await regenerate([...base, { id: "X", name: "X", type: "fillet", radius: 3, gen: 5, edges: corners } as unknown as Feature]);
  const b = bodies().get("E") as Shape3D;
  // In the groove, where a corner's round takes what is groove already: x 1.2 to 3, y 0.2 to 1.2, outside the round.
  let inGroove = 0;
  for (let i = 0; i < 600; i++) for (let j = 0; j < 300; j++) if (Math.hypot(1.2 + (1.8 * (i + 0.5)) / 600 - 3, 0.2 + (j + 0.5) / 300 - 3) > 3) inGroove += (1.8 / 600) * (1 / 300);
  const want = 4000 - 17.6 * 17.6 * 8 - 2 * 17.6 * 2 - 4 * (1 - Math.PI / 4) * 9 * 10 + 4 * 2 * inGroove;
  const v = health(b).volume;
  check("a hollow box's corners rounded 3 into a groove 0.2 inside the wall: built, what the rounds take", !r.errors.length && Math.abs(v - want) < 0.01, `${r.errors.map((e: any) => e.message)} ${v} want ${want}`);
  // The corner at the groove's height, x and y up to 10: the 0.2 strip and the 1.2 wall, less the round's bit.
  const slab = sketch("k", XY(6), [rect("k", -1, -1, 10, 10)]);
  const r2: any = await regenerate([...base, { id: "X", name: "X", type: "fillet", radius: 3, gen: 5, edges: corners } as unknown as Feature, slab, extrude("K", slab, 2), { id: "I", name: "I", type: "boolean", op: "intersect", target: "E", tools: ["K"] } as unknown as Feature]);
  const vi = r2.errors.length ? 0 : health(bodies().get("E") as Shape3D).volume;
  const wantI = 2 * (2 + 11.76 - ((1 - Math.PI / 4) * 9 - inGroove));
  check("... a block across that corner at the groove's height, kept where both are: what is there", Math.abs(vi - wantI) < 0.01, `${r2.errors.map((e: any) => e.message)} ${vi} want ${wantI}`);
}

// (A box 50 x 30 x 20 hollowed with a floor and walls of 1.2, its four bottom edges bevelled 3: the bevels cut right
// through into the hollow, and all four together would leave the walls loose from the floor. The kernel's own ran
// through the hollow's faces; one edge after another left two corners standing square. Now two of the edges are
// bevelled, exactly, and a note says the other two were left out: what a bevel of one long and one short edge
// takes there, less the part that was hollow already.)
{
  const s = sketch("s", XY(), [rect("r", 0, 0, 50, 30)]);
  const p = sketch("p", XY(1.2), [rect("q", 1.2, 1.2, 48.8, 28.8)]);
  const base = [s, extrude("E", s, 20), p, cut("P", p, 18.8)];
  const r0: any = await regenerate(base);
  const bottom = r0.bodies[0].edges.filter((e: E) => Math.abs(e.mid[2]) < 1e-6).map((e: E) => ({ body: "E", mid: e.mid, dir: e.dir, length: e.length, curves: e.curves, steps: e.steps }));
  const r: any = await regenerate([...base, { id: "X", name: "X", type: "chamfer", radius: 3, gen: 5, edges: bottom } as unknown as Feature]);
  let taken = 0;
  for (let i = 0; i < 3000; i++) {
    const z = (3 * (i + 0.5)) / 3000;
    const w = 3 - z;
    taken += ((80 * w - w * w - (z >= 1.2 && w > 1.2 ? (w - 1.2) * 75.2 - (w - 1.2) ** 2 : 0)) * 3) / 3000;
  }
  const want = 50 * 30 * 20 - 47.6 * 27.6 * 18.8 - taken;
  const h = health(bodies().get("E") as Shape3D);
  const said = (r.notes ?? []).map((n: any) => n.message).join(" ");
  check("a hollow box with a 1.2 floor, its bottom edges bevelled 3: two bevelled exactly, the others left out with a note", bottom.length === 4 && !r.errors.length && h.valid && h.solids === 1 && Math.abs(h.volume - want) < 0.01 && /left out/.test(said), `${r.errors.map((e: any) => e.message)} ${h.volume} want ${want} ${said}`);
}

// A plate 60 x 40 with corner rounds of 8, two holes of 3.4 near its ends: at x 28 they break 0.02 through the corner
// rounds (at 27.9 they leave a wall of 0.08). Its bottom outline bevelled 0.6 all round: the kernel's own bevel will not
// make it, and the app's own did straight edges and whole circles only, so it was refused. A bevel along part of a
// circle is a band of a cone: made, taking what the bevel takes - every point of the plate nearer its outline (or a
// hole's) than the bevel, height by height. Built before: refused as it was.
{
  const T = 6;
  const bev = 0.6;
  type V2 = [number, number];
  const L = (id: string, a: V2, b: V2) => ({ id, kind: "line", a, b }) as SketchEntity;
  const A = (id: string, a: V2, m: V2, b: V2) => ({ id, kind: "arc", a, m, b }) as SketchEntity;
  const [x, y, R] = [30, 20, 8];
  const k = R * (1 - Math.SQRT1_2);
  const outline = [
    L("l1", [-x + R, -y], [x - R, -y]), A("a1", [x - R, -y], [x - k, -y + k], [x, -y + R]),
    L("l2", [x, -y + R], [x, y - R]), A("a2", [x, y - R], [x - k, y - k], [x - R, y]),
    L("l3", [x - R, y], [-x + R, y]), A("a3", [-x + R, y], [-x + k, y - k], [-x, y - R]),
    L("l4", [-x, y - R], [-x, -y + R]), A("a4", [-x, -y + R], [-x + k, -y + k], [-x + R, -y]),
  ];
  // (Away from the holes, by the formula: a wedge of half the bevel squared along each straight edge, a cone's band
  // round each round one by Pappus. Near each hole, counted on a fine grid, height by height.)
  const hand = (hx: number) => {
    const sd = (px: number, py: number) => {
      const qx = Math.abs(px) - (x - R);
      const qy = Math.abs(py) - (y - R);
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - R;
    };
    const formula = 0.5 * bev * bev * (2 * (2 * x - 2 * R) + 2 * (2 * y - 2 * R)) + 0.5 * bev * bev * 2 * Math.PI * (R - bev / 3) + 2 * 0.5 * bev * bev * 2 * Math.PI * (1.7 + bev / 3);
    const step = 0.005;
    const nz = 24;
    let over = 0;
    for (let i = 0; i < nz; i++) {
      const s = bev - (bev * (i + 0.5)) / nz;
      let n = 0;
      for (let px = hx - 2.5; px < hx + 2.5; px += step)
        for (let py = 10 - 2.5; py < 10 + 2.5; py += step) {
          const so = sd(px, py);
          const dh = Math.hypot(px - hx, py - 10) - 1.7;
          const counted = (so < 0 && so > -s ? 1 : 0) + (dh > 0 && dh < s ? 1 : 0);
          const real = so < 0 && dh > 0 && (-so < s || dh < s) ? 1 : 0;
          n += counted - real;
        }
      over += n * step * step * (bev / nz);
    }
    return formula - 2 * over;
  };
  for (const hx of [28, 27.9]) {
    const es = [...outline, circle("h1", -hx, 10, 1.7), circle("h2", hx, 10, 1.7)];
    const base = [sketch("s", XY(), es), { ...extrude("E", "s", T), source: profile("s", es, (rs) => rs.filter((g) => g.a > 100)) } as Feature];
    const r0: any = await regenerate(base);
    const v0 = health(bodies().get("E") as Shape3D).volume;
    const bottom = r0.bodies[0].edges.filter((e: E) => Math.abs(e.mid[2]) < 1e-6).map((e: E) => ({ body: "E", mid: e.mid, dir: e.dir, length: e.length, curves: e.curves, steps: e.steps }));
    const B = (gen: number) => ({ id: "B", name: "B", type: "chamfer", radius: bev, gen, edges: bottom }) as unknown as Feature;
    const r: any = await regenerate([...base, B(5)]);
    const h = health(bodies().get("E") as Shape3D);
    const want = hand(hx);
    check(`a plate's outline with corner rounds and two holes ${hx === 28 ? "breaking through them" : "0.08 from them"}, bevelled 0.6: made, what the bevel takes`, bottom.length === 10 && !r.errors.length && h.valid && h.solids === 1 && Math.abs(v0 - h.volume - want) < want * 1e-3, `${r.errors.map((e: any) => e.message)} took ${(v0 - h.volume).toFixed(4)} want ${want.toFixed(4)}`);
    const old: any = await regenerate([...base, B(4)]);
    check("... the step made before: refused as it was", old.errors.length === 1, old.errors.map((e: any) => e.message));
  }
}


done();
