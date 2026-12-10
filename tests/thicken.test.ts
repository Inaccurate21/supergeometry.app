// Run: npx tsx tests/thicken.test.ts - Thicken: a surface given a thickness.
// - An open surface (a Fill) becomes a solid: one way, the other, or half each way.
// - Faces of a solid: a slab on them, joined (out of the body) or cut (into it), or a body of its own. Its sides
//   stand square to the face - on a slanted neighbour that is not what Offset Face makes.
// - A curved face (a cylinder's side): thickened out and in.
// - Faces that meet at a corner: each its slab, the corner between filled. Faces apart: each its slab.
// - What can't be: 0, a solid with no faces picked.
import type { Feature, FaceRef } from "../src/doc/types";
import { after, block, bodies, check, cylinder, done, extrude, health, line, near, poly, sketch, XY, XZ } from "./kit";
import type { Shape3D } from "replicad";

const th = (extra: Record<string, unknown>): Feature => ({ id: "T", name: "Thicken", type: "thicken", ...extra }) as Feature;
const box = (s: Shape3D | undefined) => s?.boundingBox.bounds.map((p) => p.map((v) => +v.toFixed(4)));

// ---------------------------------------------------------------- an open surface
{
  const loop = sketch("b", XY(), [line("l1", [0, 0], [20, 0]), line("l2", [20, 0], [20, 20]), line("l3", [20, 20], [0, 20]), line("l4", [0, 20], [0, 0])]);
  const fill = { id: "F", name: "Fill", type: "fill", boundary: [{ kind: "sketch", sketch: "b", entities: ["l1", "l2", "l3", "l4"] }] } as Feature;
  const flat = await after([loop, fill], "F");
  check("a flat fill of 20 x 20: a surface, no solid", !flat.err && !!flat.body && !health(flat.body as Shape3D).solids, flat.err);
  const up = await after([loop, fill, th({ body: "F", thickness: 3 })], "F");
  const down = await after([loop, fill, th({ body: "F", thickness: -3 })], "F");
  const zs = [up, down].map((r) => box(r.body as Shape3D)?.map((p) => p[2]));
  check("thickened 3: a sound slab of 1200", !up.err && health(up.body as Shape3D).healthy && near(health(up.body as Shape3D).volume, 1200, 1e-3), up.err ?? health(up.body as Shape3D).volume);
  check("thickened -3: the same slab the other side of the surface", !down.err && health(down.body as Shape3D).healthy && near(health(down.body as Shape3D).volume, 1200, 1e-3) && !!zs[0] && !!zs[1] && near(Math.abs(zs[0][0] + zs[0][1] + zs[1][0] + zs[1][1]), 0, 1e-3) && near(Math.abs(zs[0][1] - zs[0][0]), 3, 1e-4), { err: down.err, zs });
  const both = await after([loop, fill, th({ body: "F", thickness: 4, both: true })], "F");
  const zb = box(both.body as Shape3D)?.map((p) => p[2]);
  check("thickened 4, both sides: 2 each way", !both.err && health(both.body as Shape3D).healthy && near(health(both.body as Shape3D).volume, 1600, 1e-3) && !!zb && near(zb[0], -2, 1e-4) && near(zb[1], 2, 1e-4), { err: both.err, zb });
  // A tented surface (a guide lifts its middle): still a sound solid, about its area times the thickness.
  const guide = sketch("g", XZ(10), [line("g1", [0, 0], [10, 6]), line("g2", [10, 6], [20, 0])]);
  const tent = { ...fill, guides: [{ kind: "sketch", sketch: "g", entities: ["g1", "g2"] }] } as Feature;
  const bent = await after([loop, guide, tent, th({ body: "F", thickness: 1 })], "F");
  const hb = bent.body && health(bent.body as Shape3D);
  check("a curved fill thickened 1: a sound solid, about its area thick", !bent.err && !!hb && hb.healthy && hb.volume > 400 && hb.volume < 520, bent.err ?? hb?.volume);
  const zero = await after([loop, fill, th({ body: "F", thickness: 0 })], "F");
  check("thickened 0: refused, in words", !!zero.err && /more or less than 0/.test(zero.err), zero.err);
}

// ---------------------------------------------------------------- faces of a solid
{
  const base = block("E", 40, 30, 10);
  const top: FaceRef = { body: "E", center: [20, 15, 10], normal: [0, 0, 1], area: 1200 } as FaceRef;
  const side: FaceRef = { body: "E", center: [40, 15, 5], normal: [1, 0, 0], area: 300 } as FaceRef;
  const add = await after([...base, th({ body: "E", faces: [top], thickness: 2 })], "E");
  check("a block's top thickened 2: joined, 2 taller", !add.err && health(add.body as Shape3D).healthy && near(health(add.body as Shape3D).volume, 40 * 30 * 12, 1e-3) && health(add.body as Shape3D).faces === 6, add.err ?? health(add.body as Shape3D));
  const cut = await after([...base, th({ body: "E", faces: [top], thickness: -2 })], "E");
  check("thickened -2: cut, 2 lower", !cut.err && health(cut.body as Shape3D).healthy && near(health(cut.body as Shape3D).volume, 40 * 30 * 8, 1e-3), cut.err ?? health(cut.body as Shape3D).volume);
  const own = await after([...base, th({ body: "E", faces: [top], thickness: 2, newBody: true })], "E");
  const plate = bodies().get("T") as Shape3D | undefined;
  check("as a body of its own: the block as it was, and a plate of 2400 on it", !own.err && near(health(own.body as Shape3D).volume, 12000, 1e-3) && !!plate && health(plate).healthy && near(health(plate).volume, 2400, 1e-3) && near(box(plate)![0][2], 10, 1e-4), own.err ?? box(plate));
  const two = await after([...base, th({ body: "E", faces: [top, side], thickness: 2 })], "E");
  const h2 = two.body && health(two.body as Shape3D);
  // (The two slabs, and the corner between them filled to where their outsides meet: 2 x 2 x 30.)
  check("the top and a side that touches it, 2: one sound body, bigger by both slabs and the corner between", !two.err && !!h2 && h2.healthy && near(h2.volume, 12000 + 2400 + 600 + 120, 1e-3) && h2.faces === 6, two.err ?? h2);
  const far: FaceRef = { body: "E", center: [20, 15, 0], normal: [0, 0, -1], area: 1200 } as FaceRef;
  const apart = await after([...base, th({ body: "E", faces: [top, far], thickness: 2 })], "E");
  check("the top and the bottom (they do not touch), 2: both, 4 taller", !apart.err && near(health(apart.body as Shape3D).volume, 40 * 30 * 14, 1e-3), apart.err);
  const none = await after([...base, th({ body: "E", thickness: 2 })], "E");
  check("a solid with no face picked: refused, and what to do", !!none.err && /solid already/.test(none.err), none.err);
}
{
  // A wedge: its slanted face thickened 2 stands square to the slant - its sides do not carry on along the walls.
  const s = sketch("s", XZ(), [poly("w", [[0, 0], [40, 0], [0, 30]])]);
  const base = [s, extrude("E", s, 20)];
  const a0 = await after(base, "E");
  const slant = a0.r.bodies[0].faces.find((f) => Math.abs(f.normal[0] - 0.6) < 1e-6)!;
  const ref = { body: "E", center: slant.center, normal: slant.normal, area: slant.area } as FaceRef;
  const a = await after([...base, th({ body: "E", faces: [ref], thickness: 2 })], "E");
  const h = a.body && health(a.body as Shape3D);
  // (The slant is 50 x 20: a slab of 2000 on it, all of it outside the wedge.)
  check("a wedge's slant thickened 2: a slab of 50 x 20 x 2 square to it, joined", !!slant && !a.err && !!h && h.healthy && near(h.volume, 12000 + 2000, 1e-2), a.err ?? h?.volume);
  // A sloping top running down to an upright end (40 long, 10 high there, 30 at the other end), thickened -2: cut 2
  // in all along. Its slab ends square to the slope, and a thin wedge of the upright end was left standing above the
  // cut (30 too much).
  const s2 = sketch("s2", XZ(), [poly("w2", [[0, 0], [40, 0], [40, 10], [0, 30]])]);
  const b2 = [s2, extrude("E", s2, 30)];
  const top = (await after(b2, "E")).r.bodies[0].faces.find((f) => f.normal[2] > 0.1 && f.normal[2] < 0.99)!;
  const c = await after([...b2, th({ body: "E", faces: [{ body: "E", center: top.center, normal: top.normal, area: top.area } as FaceRef], thickness: -2 })], "E");
  const hc = c.body && health(c.body as Shape3D);
  check("a sloping top thickened -2: cut 2 in right to the upright end, no wedge left", !c.err && !!hc && hc.healthy && hc.faces === 6 && near(hc.volume, 30 * 800 - Math.hypot(40, 20) * 30 * 2, 1e-3), c.err ?? { v: hc?.volume, faces: hc?.faces });
}
{
  // A cylinder's side: out 1 (radius 11) and in 1 (radius 9).
  const base = cylinder("E", 10, 20);
  const a0 = await after(base, "E");
  const wall = a0.r.bodies[0].faces.find((f) => f.type === "CYLINDRE")!;
  const ref = { body: "E", center: wall.center, normal: wall.normal, area: wall.area } as FaceRef;
  const out = await after([...base, th({ body: "E", faces: [ref], thickness: 1 })], "E");
  const inn = await after([...base, th({ body: "E", faces: [ref], thickness: -1 })], "E");
  const [ho, hi] = [out.body && health(out.body as Shape3D), inn.body && health(inn.body as Shape3D)];
  check("a cylinder's side thickened 1: radius 11", !out.err && !!ho && ho.healthy && near(ho.volume, Math.PI * 121 * 20, 0.5), out.err ?? ho?.volume);
  check("thickened -1: radius 9", !inn.err && !!hi && hi.healthy && near(hi.volume, Math.PI * 81 * 20, 0.5), inn.err ?? hi?.volume);
  // Its side and its top together: each thickened. (The side's slab was lost without a word: out 2, only the top
  // grew; in 2, only the top went down.)
  const top = a0.r.bodies[0].faces.find((f) => f.normal[2] > 0.99)!;
  const both = [ref, { body: "E", center: top.center, normal: top.normal, area: top.area } as FaceRef];
  const up = await after([...base, th({ body: "E", faces: both, thickness: 2 })], "E");
  const down = await after([...base, th({ body: "E", faces: both, thickness: -2 })], "E");
  const apart = await after([...base, th({ body: "E", faces: both, thickness: 2, newBody: true })], "E");
  const [hu, hd] = [up.body && health(up.body as Shape3D), down.body && health(down.body as Shape3D)];
  check("a cylinder's side and top thickened 2: radius 12, and 2 on top of the old top", !up.err && !!hu && hu.healthy && near(hu.volume, Math.PI * (144 * 20 + 100 * 2), 1e-3), up.err ?? hu?.volume);
  check("...thickened -2: radius 8 and 2 lower", !down.err && !!hd && hd.healthy && near(hd.volume, Math.PI * 64 * 18, 1e-3), down.err ?? hd?.volume);
  check("...as a new body: refused (the slabs touch only along the rim), not one slab alone", /do not join up/.test(apart.err ?? ""), apart.err);
}
{
  // A ball's one face thickened 2: refused, as it was, but it said the surface folds into itself or bends too tightly
  // (a ball 20 across). It says the face is the body's whole skin, and what to use instead.
  const { circle, profile } = await import("./kit");
  const bes = [circle("c", 0, 0, 10), line("l", [-25, 0], [25, 0])];
  const ball = [sketch("bs", XZ(0), bes), { id: "BL", name: "BL", type: "revolve", source: profile("bs", bes, (rs) => rs.filter((r: any) => r.c[1] > 0)), axis: { origin: [0, 0, 0], dir: [1, 0, 0] }, angle: 360, mode: "new" } as unknown as Feature];
  const b0 = (await after(ball, "BL")).body as Shape3D;
  const g = b0.faces[0];
  const face = { body: "BL", center: g.center.toTuple(), normal: g.normalAt().toTuple(), area: 400 * Math.PI } as unknown as FaceRef;
  for (const t of [2, -2]) {
    const r = await after([...ball, th({ body: "BL", faces: [face], thickness: t })], "BL");
    check(`a ball's face thickened ${t}: refused saying it is the whole skin, Shell or Scale instead`, /whole skin/.test(r.err ?? "") && /Shell/.test(r.err ?? "") && !/folds into itself/.test(r.err ?? ""), r.err);
  }
}
{
  // A block's top edge rounded 3, the round thickened in: by 2, a quarter ring of 3 to 1 cut away; by exactly 3 the
  // step went through and left the body as it was; it says the thickness does not fit now.
  const base = block("E", 40, 30, 20);
  const fil = { id: "fi", name: "Fillet", type: "fillet", edges: [{ body: "E", mid: [20, 0, 20], dir: [1, 0, 0], length: 40 }], radius: 3 } as Feature;
  const r0 = await after([...base, fil], "E");
  const rnd = r0.r.bodies[0].faces.find((f) => f.type === "CYLINDRE")!;
  const ref = { body: "E", center: rnd.center, normal: rnd.normal, area: rnd.area } as FaceRef;
  const v0 = health(r0.body as Shape3D).volume;
  const two = await after([...base, fil, th({ body: "E", faces: [ref], thickness: -2 })], "E");
  check("a round of 3 thickened -2: a quarter ring of 3 to 1 cut away", !two.err && near(health(two.body as Shape3D).volume, v0 - (Math.PI / 4) * 8 * 40, 1e-3), two.err ?? health(two.body as Shape3D).volume);
  const three = await after([...base, fil, th({ body: "E", faces: [ref], thickness: -3 })], "E");
  check("thickened -3, its whole radius: refused, not the body left as it was", /doesn't fit/.test(three.err ?? ""), three.err ?? health(three.body as Shape3D).volume);
}
done();
