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
import { regenerate } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";
import { bodies, check, circle, done, extrude, health, poly, rect, sketch, XY, XZ } from "./kit";
import { PARTS } from "./blendparts";
import type { Shape3D } from "replicad";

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
  const blend = async (type: "fillet" | "chamfer", es: E[], radius: number) => {
    let r: any;
    try {
      r = await regenerate([...base, { id: "X", name: "X", type, edges: es.map((e) => ({ body: id, mid: e.mid, dir: e.dir, length: e.length, steps: e.steps, curves: e.curves })), radius } as Feature]);
    } catch (err) {
      return { err: String(err), ok: false, dv: NaN, faces: 0, note: "", box: h0.box };
    }
    const err: string | undefined = r.errors.find((e: any) => e.featureId === "X")?.message;
    const s = bodies().get(id) as Shape3D | undefined;
    const h = !err && s ? health(s) : null;
    const note: string = (r.notes ?? []).filter((e: any) => e.featureId === "X").map((e: any) => e.message).join(" | ");
    return { err, ok: !err && !!h?.healthy, dv: h ? h.volume - h0.volume : NaN, faces: h?.faces ?? 0, note, box: h?.box ?? h0.box };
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

done();
