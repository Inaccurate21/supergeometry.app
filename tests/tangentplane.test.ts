// Tangent plane: where a tap on a round face is on its surface, and the surface's direction there - exact for a
// shaft, a hole and a ball, though the face is drawn as flat triangles. Meshes made by the engine.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { regenerate } from "../src/kernel/engine";
import { surfaceAt } from "../src/view/surfaceNormal";
import { PLANES, primitiveSteps } from "../src/doc/primitives";
import type { Feature, Vec3 } from "../src/doc/types";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
const app = { store: { newIdentity: (t: string, n?: string) => ({ id: String(t) + Math.random().toString(36).slice(2, 8), name: n ?? String(t) }), doc: { features: [] } } } as any;
const mesh = async (kind: "cylinder" | "sphere", s: Record<string, number>, mode: "new" | "cut" = "new", extra: Feature[] = []) => {
  const steps = [...extra, ...primitiveSteps(app, kind, PLANES.XY, [0, 0], 0, s, mode)];
  const r = await regenerate(steps);
  return r.meshes ?? (r as any).bodies;
};
const near = (a: number, b: number, t = 1e-6) => Math.abs(a - b) <= t;
const dist = (p: Vec3, q: Vec3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
/** A tap inside one of the face's triangles (on the drawn mesh, a hair inside the true surface). */
const tapOn = (m: any, face: number, k = 3): Vec3 => {
  const g = m.faceGroups.find((x: any) => x.face === face);
  const t = g.start + 3 * k;
  const v = (i: number): Vec3 => [m.positions[m.indices[i] * 3], m.positions[m.indices[i] * 3 + 1], m.positions[m.indices[i] * 3 + 2]];
  const [a, b, c] = [v(t), v(t + 1), v(t + 2)];
  return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
};
{
  const [m] = await mesh("cylinder", { dia: 20, h: 30 });
  const f = m.faces.findIndex((x: any) => x.round);
  const p = tapOn(m, f);
  const s = surfaceAt(m, f, p)!;
  const r = Math.hypot(s.at[0], s.at[1]);
  check("shaft ⌀20: the point on its surface, 10 from the axis", near(r, 10, 1e-6), `${r} (the tap was ${Math.hypot(p[0], p[1]).toFixed(4)})`);
  check("…the plane square to the radius there, outwards", near(s.normal[2], 0, 1e-6) && near(s.normal[0] * s.at[0] / r + s.normal[1] * s.at[1] / r, 1, 1e-6), s.normal);
}
{
  const [m] = await mesh("sphere", { dia: 20 });
  const f = m.faces.findIndex((x: any) => x.bend?.kind === "sphere");
  const all = m.faces.map((x: any) => x.type);
  check("a ball's face", f >= 0, all);
  if (f >= 0) {
    // (Its centre from where the engine put it: the middle of its box.)
    const ps = Array.from({ length: m.positions.length / 3 }, (_, i) => [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]] as Vec3);
    const c: Vec3 = [0, 1, 2].map((k) => (Math.min(...ps.map((q) => q[k])) + Math.max(...ps.map((q) => q[k]))) / 2) as Vec3;
    const s = surfaceAt(m, f, tapOn(m, f, 7))!;
    const out = [(s.at[0] - c[0]) / 10, (s.at[1] - c[1]) / 10, (s.at[2] - c[2]) / 10];
    check("ball ⌀20: the point 10 from its centre", near(dist(s.at, c), 10, 1e-3), dist(s.at, c));
    check("…the plane square to the radius, outwards", near(out[0] * s.normal[0] + out[1] * s.normal[1] + out[2] * s.normal[2], 1, 1e-3), s.normal);
  }
}
{
  // A hole ⌀8 through a block: the plane faces into the hole (away from the material).
  const block = primitiveSteps(app, "box", PLANES.XY, [0, 0], 0, { w: 30, d: 30, h: 10 }, "new");
  const ms = await mesh("cylinder", { dia: 8, h: 10 }, "cut", block);
  const m = ms[0];
  const f = m.faces.findIndex((x: any) => x.round);
  const s = surfaceAt(m, f, tapOn(m, f, 1))!;
  const r = Math.hypot(s.at[0], s.at[1]);
  check("hole ⌀8: 4 from the axis", near(r, 4, 1e-6), r);
  check("…facing in, towards the axis", near(s.normal[0] * s.at[0] / r + s.normal[1] * s.at[1] / r, -1, 1e-6), s.normal);
}
done();
