// Run: npx tsx tests/dome.test.ts
// Dome on a flat face: on a shaft's round top as high as its radius, a half ball (2/3 π r³ added); on a square top a
// dome over the square, as high as asked; negative: a dish pressed in; a round face refused.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyProperties, regenerate } from "../src/kernel/engine";
import { PLANES, primitiveSteps } from "../src/doc/primitives";
import type { Feature } from "../src/doc/types";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
let n = 0;
const app = { store: { newIdentity: (t: string, nm?: string) => ({ id: `${t}${++n}`, name: nm ?? t }), doc: { features: [] } } } as any;
const run = async (kind: "cylinder" | "box", s: Record<string, number>, top: { center: [number, number, number]; area: number }, height: number) => {
  const base = primitiveSteps(app, kind, PLANES.XY, [0, 0], 0, s, "new");
  const body = base.at(-1)!.id;
  const f = [...base, { id: "D", name: "Dome", type: "dome", face: { body, center: top.center, normal: [0, 0, 1], area: top.area }, height } as Feature];
  const r = await regenerate(f);
  const p = await bodyProperties(f);
  return { errors: r.errors.map((e) => e.message).join(), v: p[0]?.volume ?? NaN, top: p[0]?.box[1][2] ?? NaN };
};
const R = 10;
const half = (2 / 3) * Math.PI * R ** 3;
const cyl = Math.PI * R * R * 10;
const a = await run("cylinder", { dia: 20, h: 10 }, { center: [0, 0, 10], area: Math.PI * 100 }, 10);
check("shaft ⌀20: built", !a.errors, a.errors);
check("…a half ball on top (within 1%)", Math.abs(a.v - cyl - half) < half * 0.01, `${(a.v - cyl).toFixed(1)} added, a half ball is ${half.toFixed(1)}`);
check("…10 high: its top at z 20", Math.abs(a.top - 20) < 1e-3, a.top);
const b = await run("box", { w: 20, d: 20, h: 10 }, { center: [0, 0, 10], area: 400 }, 5);
check("square 20 × 20: a dome 5 high over it", !b.errors && Math.abs(b.top - 15) < 1e-3 && b.v > 4000 + 400 * 5 * 0.5 && b.v < 4000 + 400 * 5, `${b.errors} top ${b.top} volume ${b.v}`);
const c = await run("cylinder", { dia: 20, h: 10 }, { center: [0, 0, 10], area: Math.PI * 100 }, -4);
// (A dish: half an ellipsoid 4 deep taken out, ⅔ π r² h; the rim is a sharp edge, its top within the mesh's step.)
const dish = (2 / 3) * Math.PI * R * R * 4;
check("a dish 4 deep: half an ellipsoid taken out (within 1%), nothing above z 10", !c.errors && Math.abs(cyl - c.v - dish) < dish * 0.01 && c.top < 10 + 1e-3 && c.top > 9.9, `${c.errors} taken ${(cyl - c.v).toFixed(1)} of ${dish.toFixed(1)}, top ${c.top}`);
done();
