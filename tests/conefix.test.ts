// A cone's frame without the kernel's Cone() (unbound in this build): from points on it. And a body with a cone
// (a chamfered rod) has its seams moved away without failing.
import { getOC, measureVolume } from "replicad";
import type { Feature } from "../src/doc/types";
import { coneFrame, seamsAway } from "../src/kernel/seam";
import { after, check, cylinder, done, near } from "./kit";
import { edgeRefs } from "./grid";

const fs = cylinder("c", 10, 20);
await after(fs);
const ch = { id: "ch", name: "ch", type: "chamfer", edges: edgeRefs("c", (p: number[]) => Math.abs(p[2] - 20) < 1e-6), radius: 2 } as unknown as Feature;
const { body, err } = await after([...fs, ch], "c");
check("chamfered rod", !err && !!body, err);
const oc = getOC() as never as { BRepAdaptor_Surface: new (f: unknown, b: boolean) => { delete(): void } };
const face = body!.faces.find((f) => f.geomType === "CONE")!;
const ad = new oc.BRepAdaptor_Surface(face.wrapped, true);
const k = coneFrame(ad);
check("axis along Z", near(Math.abs(k.z[2]), 1, 1e-9), k.z);
check("axis through the middle", near(Math.hypot(k.origin[0], k.origin[1]), 0, 1e-9), k.origin);
check("half angle 45°", near(Math.abs(k.semi), Math.PI / 4, 1e-9), k.semi);
check("reference radius 8 to 10", k.r >= 8 - 1e-9 && k.r <= 10 + 1e-9, k.r);
ad.delete();
// The cone rebuilt as a surface (as seam.ts does): the constructor this build has.
const o = getOC() as never as Record<string, new (...a: unknown[]) => { delete(): void }>;
let made = false;
try {
  const ax = new o.gp_Ax3(new o.gp_Pnt(...k.origin), new o.gp_Dir(...k.z), new o.gp_Dir(...k.x));
  const s = new o.Geom_ConicalSurface(ax, k.semi, k.r);
  made = !!s;
} catch (e) {
  check("Geom_ConicalSurface(ax3, angle, r)", false, String(e));
}
check("Geom_ConicalSurface(ax3, angle, r)", made);
// Seams moved away on a body with a cone: no failure, the same volume.
const picked = body!.edges.filter((e) => e.geomType === "LINE");
const r = seamsAway(body!, picked.slice(0, 1));
const v0 = measureVolume(body!);
check("seamsAway on a coned body: same volume (or nothing to do)", r === null || near(measureVolume(r.body), v0, v0 * 1e-6), r ? measureVolume(r.body) : "null");
done();
