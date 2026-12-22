// Run: npx tsx tests/deletekeepslines.test.ts - a line on a face deleted, or a corner moved: the other lines drawn on
// the body stay. (Every one of them went.)
import { after, block, bodies, check, done, health, near, profile, rect, sketch, XY } from "./kit";
import type { Feature } from "../src/doc/types";

const one = [rect("r1", 5, 5, 15, 15)];
const two = [rect("r2", 30, 5, 40, 15)];
const print = (id: string, k: string, e: typeof one) => ({ id, name: id, type: "imprint", body: "b", source: profile(k, e) });
const base = [...block("b", 60, 30, 10), sketch("k1", XY(10), one), print("i1", "k1", one), sketch("k2", XY(10), two), print("i2", "k2", two)] as unknown as Feature[];
const del = (o: object) => ({ id: "d", name: "d", type: "deleteGeom", body: "b", faces: [], edges: [], vertices: [], ...o }) as unknown as Feature;
const top = async (fs: Feature[]) => {
  const { r, errors } = await after(fs);
  const faces = r.bodies.find((b) => b.id === "b")!.faces;
  return { errors, sound: health(bodies().get("b")!), n: faces.length, tops: faces.filter((f) => f.normal[2] > 0.99 && near(f.center[2], 10, 1e-6)).map((f) => `${Math.round(f.area)}@${Math.round(f.center[0])}`).sort().join(" ") };
};
const edge = { body: "b", mid: [5, 10, 10], dir: [0, 1, 0], length: 10 };
const was = await top(base);
check("two squares drawn on a block's top", was.n === 8 && was.tops.split(" ").length === 3, was);
const e = await top([...base, del({ edges: [edge] })]);
check("an edge of the first deleted: that square goes, the other stays", !e.errors.length && e.sound.healthy && e.tops === "100@35 1700@30", e);
const v = await top([...base, del({ vertices: [[5, 5, 10]] })]);
check("a corner of the first deleted: the same", !v.errors.length && v.sound.healthy && v.tops === "100@35 1700@30", v);
// (Lines right across the top: a band.)
const band = [rect("r3", 20, 0, 40, 30)];
const across = [...block("b", 60, 30, 10), sketch("k3", XY(10), band), print("i3", "k3", band)] as unknown as Feature[];
const move = { id: "m", name: "m", type: "moveFace", vertex: { body: "b", at: [60, 30, 0] }, translate: [5, 0, 0] } as unknown as Feature;
const m = await top([...across, move]);
check("a corner at the bottom moved: the band across the top stays", !m.errors.length && m.sound.healthy && m.tops === "600@10 600@30 600@50", m);
const old = await top([...base, { ...del({ edges: [edge] }), gen: 9 } as Feature]);
check("a step of an earlier version: as it was", !old.errors.length && old.tops === "1800@30", old);
done();
