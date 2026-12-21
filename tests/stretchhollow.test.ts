// Run: npx tsx tests/stretchhollow.test.ts
// Scale X / Y / Z on hollowed curved parts: a bowl lofted through three ellipses and shelled open on top, with a
// handle joined on across its rim and rounded where it meets the bowl's outside (a scoop), and a shade revolved from a curve and shelled open at both ends. The
// rounded scoop was refused ("couldn't be stretched by different amounts"): the edges round its flat top, stretched
// one by one, no longer met. Now each comes out one sound body, its volume multiplied by the three factors.
import { after, bodies, check, done, health, poly, profile, sketch, XY, XZ, YZ } from "./kit";
import type { Feature, SketchEntity } from "../src/doc/types";
import { measureVolume } from "../src/kernel/ocFree";
import type { Shape3D } from "replicad";

const E = (id: string, rx: number, ry: number) => [{ id, kind: "ellipse", center: [0, 0], rx, ry, rotation: 0 }] as SketchEntity[];
const [e0, e1, e2] = [E("e0", 12, 8), E("e1", 22, 15), E("e2", 25, 17)];
const bowl: Feature[] = [
  sketch("s0", XY(0), e0),
  sketch("s1", XY(6), e1),
  sketch("s2", XY(14), e2),
  { id: "Bowl", name: "Loft", type: "loft", sections: [profile("s0", e0), profile("s1", e1), profile("s2", e2)], ruled: false, mode: "new" } as Feature,
];
const h0 = [poly("h0", [[-6, 10], [6, 10], [6, 14], [-6, 14]])];
const h1 = [poly("h1", [[-8, 14.5], [8, 14.5], [8, 17.5], [-8, 17.5]])];
const handle: Feature[] = [
  sketch("h0", YZ(18), h0),
  sketch("h1", YZ(110), h1),
  { id: "Handle", name: "Loft", type: "loft", sections: [profile("h0", h0), profile("h1", h1)], ruled: true, mode: "new" } as Feature,
  { id: "Join", name: "Union", type: "boolean", op: "union", target: "Bowl", tools: ["Handle"] } as Feature,
];
const sp = [[70, 0], [62, 40], [45, 80], [30, 110]];
const sec = [
  { id: "b", kind: "line", a: [0, 0], b: sp[0] },
  { id: "sp", kind: "spline", points: sp, closed: false, mode: "fit" },
  { id: "t", kind: "line", a: sp[3], b: [0, sp[3][1]] },
  { id: "ax", kind: "line", a: [0, sp[3][1]], b: [0, 0] },
] as SketchEntity[];
const shade: Feature[] = [
  sketch("Sec", XZ(), sec),
  { id: "Shade", name: "Revolve", type: "revolve", source: profile("Sec", sec), axis: { origin: [0, 0, 0], dir: [0, 0, 1] }, angle: 360, mode: "new" } as Feature,
];
const flatAt = (r: Awaited<ReturnType<typeof after>>["r"], body: string, z: number) =>
  r.bodies.find((b) => b.id === body)!.faces.filter((f) => f.type === "PLANE" && Math.abs(f.center[2] - z) < 1e-4).map((f) => ({ body, center: f.center, normal: f.normal, area: f.area }));

for (const [what, steps, body, open, t, more] of [
  ["bowl, open on top", bowl, "Bowl", [14], 1.6],
  ["scoop: the bowl with a handle across its rim", bowl, "Bowl", [14], 1.6, handle],
  ["shade, open both ends", shade, "Shade", [0, 110], 1.6],
] as [string, Feature[], string, number[], number, Feature[]?][]) {
  const first = await after(steps);
  const ends = open.flatMap((z) => flatAt(first.r, body, z));
  let hollow = [...steps, { id: "Hollow", name: "Shell", type: "shell", body, faces: ends, thickness: t } as Feature, ...(more ?? [])];
  if (more) {
    // The round where the handle's sides run into the bowl's outside (the four edges there, below the rim).
    const { r } = await after(hollow);
    const neck = r.bodies.find((b) => b.id === body)!.edges.filter((e) => e.type !== "LINE" && e.mid[0] > 22.5 && e.mid[0] < 24.5 && e.mid[2] > 9 && e.mid[2] < 13);
    check(`${what}: the four edges where the handle meets the bowl`, neck.length === 4, neck.map((e) => e.mid));
    hollow = [...hollow, { id: "Neck", name: "Fillet", type: "fillet", edges: neck.map((e) => ({ body, mid: e.mid, dir: e.dir, length: e.length, ...(e.steps ? { steps: e.steps } : {}), ...(e.curves ? { curves: e.curves } : {}) })), radius: 1 } as Feature];
  }
  const shelled = await after(hollow);
  const v0 = Math.abs(measureVolume(bodies().get(body) as Shape3D));
  check(`${what}: shelled`, !shelled.errors.length && health(bodies().get(body) as Shape3D, body).healthy, shelled.errors);
  for (const k of [[1.3, 1, 1], [1, 0.8, 1.25], [1.001, 1, 1]] as [number, number, number][]) {
    const { errors } = await after([...hollow, { id: "S", name: "Scale", type: "transform", bodies: [body], copy: false, op: { kind: "scaleXYZ", center: [0, 0, 0], factors: k } } as Feature]);
    const b = bodies().get(body) as Shape3D;
    const h = b ? health(b, body) : null;
    const want = v0 * k[0] * k[1] * k[2];
    check(`  scaled ${k.join(" x ")}: one sound body, volume x ${+(k[0] * k[1] * k[2]).toFixed(4)}`, !errors.length && !!h?.healthy && h.solids === 1 && Math.abs(Math.abs(h.volume) - want) < want * 1e-4, `${errors.join("; ")} ${h ? Math.abs(h.volume).toFixed(2) : ""} / ${want.toFixed(2)}`);
  }
}
done();
