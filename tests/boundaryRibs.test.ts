// Run: npx tsx tests/boundaryRibs.test.ts
// Boundary Fill (L42) and Rib Grid (L45), built by the kernel and measured:
// - a floor, four walls and a lid, six separate plates: the space they shut in (36 × 36 × 16) a body of its own;
// - without the lid: refused, said why (the space is open);
// - a 40 × 40 × 20 box shelled 2 thick, open at the top: on its floor ribs 10 apart, 1.2 thick, 5 tall, both ways -
//   3 each way across the 36 mm floor, wall to wall, less the 9 crossings counted twice; one way only: 3.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyProperties, regenerate } from "../src/kernel/engine";
import { PLANES, primitiveSteps } from "../src/doc/primitives";
import type { Feature } from "../src/doc/types";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
let n = 0;
const app = { store: { newIdentity: (t: string, nm?: string) => ({ id: `${t}${++n}`, name: nm ?? t }), doc: { features: [] } } } as any;
const plate = (cx: number, cy: number, elev: number, w: number, d: number, h: number) => primitiveSteps(app, "box", PLANES.XY, [cx, cy], elev, { w, d, h }, "new");
const build = async (steps: Feature[]) => {
  const r = await regenerate(steps);
  const p = await bodyProperties(steps);
  return { p, errors: r.errors.map((e) => e.message).join(" | ") };
};
{
  const parts = [plate(0, 0, 0, 40, 40, 2), plate(19, 0, 2, 2, 40, 16), plate(-19, 0, 2, 2, 40, 16), plate(0, 19, 2, 36, 2, 16), plate(0, -19, 2, 36, 2, 16)];
  const lid = plate(0, 0, 18, 40, 40, 2);
  const ids = [...parts, lid].map((s) => s.at(-1)!.id);
  const f = { id: "BF", name: "Boundary Fill", type: "boundaryFill", bodies: ids } as Feature;
  const { p, errors } = await build([...parts.flat(), ...lid, f]);
  const made = p.find((x) => x.id === "BF");
  check("six plates: the space they shut in, 36 × 36 × 16, a body of its own", !errors && !!made && Math.abs(made.volume - 36 * 36 * 16) < 1e-3, `${errors} ${made?.volume}`);
  check("…the plates stay as they were", p.length === 7, p.length);
  const g = { id: "BG", name: "Boundary Fill", type: "boundaryFill", bodies: ids.slice(0, 5) } as Feature;
  const open = await build([...parts.flat(), g]);
  check("without the lid: refused, said", /closed in/.test(open.errors), open.errors);
}
const shelled = () => {
  const b = primitiveSteps(app, "box", PLANES.XY, [0, 0], 0, { w: 40, d: 40, h: 20 }, "new");
  const body = b.at(-1)!.id;
  const shell = { id: `S${++n}`, name: "Shell", type: "shell", body, faces: [{ body, center: [0, 0, 20], normal: [0, 0, 1], area: 1600 }], thickness: 2 } as Feature;
  return { steps: [...b, shell], body };
};
{
  const { steps, body } = shelled();
  const v0 = (await build(steps)).p[0].volume;
  const floor = { body, center: [0, 0, 2] as [number, number, number], normal: [0, 0, 1] as [number, number, number], area: 36 * 36 };
  const grid = { id: "RG", name: "Rib Grid", type: "ribGrid", face: floor, spacing: 10, thickness: 1.2, height: 5, angle: 0 } as Feature;
  const r = await build([...steps, grid]);
  const want = 2 * 3 * 36 * 1.2 * 5 - 9 * 1.2 * 1.2 * 5;
  check("rib grid 10 apart both ways on the floor: 3 + 3 ribs wall to wall, crossings once", !r.errors && Math.abs(r.p[0].volume - v0 - want) < 1e-3, `${r.errors} added ${(r.p[0].volume - v0).toFixed(4)} vs ${want}`);
  const one = await build([...steps, { ...grid, id: "RG2", oneWay: true } as Feature]);
  check("…one way only: 3 ribs", !one.errors && Math.abs(one.p[0].volume - v0 - 3 * 36 * 1.2 * 5) < 1e-3, `${one.errors} ${(one.p[0].volume - v0).toFixed(4)}`);
  const thick = await build([...steps, { ...grid, id: "RG3", thickness: 12 } as Feature]);
  check("ribs thicker than their spacing: refused, said", /thinner than the space/.test(thick.errors), thick.errors);
}
done();
