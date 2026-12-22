// Run: npx tsx tests/corner.test.ts
// Corner (L40) and Bounding Body (L43), built by the kernel and measured:
// - a 20 mm cube's top corner cut off 5 along each edge: the tetrahedron d³/6 gone; 2/4/6 along its edges: 2·4·6/6;
// - rounded 5: what is taken is the tetrahedron less the ball touching the edges 5 from the corner (counted on a
//   fine grid here, apart from the kernel); the top face loses a rounded-off corner (d² - πd²/4), its outline an arc;
// - a corner where four edges meet (a pyramid's tip) and a corner too big for its edges are refused, said why;
// - a box round a shaft ⌀20 × 10 with 1 margin: 22 × 22 × 12; a cylinder round a 20 × 10 × 5 block: radius √125.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyProperties, regenerate, smallestCircle } from "../src/kernel/engine";
import { PLANES, primitiveSteps } from "../src/doc/primitives";
import type { Feature, Vec3 } from "../src/doc/types";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
let n = 0;
const app = { store: { newIdentity: (t: string, nm?: string) => ({ id: `${t}${++n}`, name: nm ?? t }), doc: { features: [] } } } as any;
const cube = () => primitiveSteps(app, "box", PLANES.XY, [0, 0], 0, { w: 20, d: 20, h: 20 }, "new");
const V: Vec3 = [10, 10, 20];
const build = async (steps: Feature[]) => {
  const r = await regenerate(steps);
  const p = await bodyProperties(steps);
  return { r, p, errors: r.errors.map((e) => e.message).join(" | ") };
};
const corner = (body: string, extra: Partial<Feature> & Record<string, unknown>) => ({ id: `C${++n}`, name: "Corner", type: "corner", vertex: { body, at: V }, kind: "chamfer", size: 5, ...extra }) as Feature;

{
  const base = cube();
  const { p, errors } = await build([...base, corner(base.at(-1)!.id, {})]);
  const gone = 8000 - p[0].volume;
  check("chamfer 5: built", !errors, errors);
  check("…the tetrahedron 5³/6 gone", Math.abs(gone - 125 / 6) < 1e-3, gone);
}
{
  const base = cube();
  // (Along -X 2, along -Y 4, down 6.)
  const sizes = [{ dir: [-1, 0, 0] as Vec3, d: 2 }, { dir: [0, -1, 0] as Vec3, d: 4 }, { dir: [0, 0, -1] as Vec3, d: 6 }];
  const { p, errors } = await build([...base, corner(base.at(-1)!.id, { sizes })]);
  const gone = 8000 - p[0].volume;
  check("chamfer 2 / 4 / 6 along its edges: 2·4·6/6 = 8 gone", !errors && Math.abs(gone - 8) < 1e-3, `${errors} ${gone}`);
  check("…its box: the corner's x reach 10, y 10 (the cut corner keeps the far ends)", Math.abs(p[0].box[1][0] - 10) < 1e-6, p[0].box);
}
{
  const base = cube();
  const d = 5;
  const { r, p, errors } = await build([...base, corner(base.at(-1)!.id, { kind: "round", size: d })]);
  const gone = 8000 - p[0].volume;
  // On a grid: in the corner's tetrahedron (x+y+z ≤ d from the corner, as distances in) and outside the ball round
  // (d, d, d) in with radius d√2.
  const N = 160;
  let k = 0;
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++)
      for (let l = 0; l < N; l++) {
        const [a, b, c] = [(i + 0.5) / N * d, (j + 0.5) / N * d, (l + 0.5) / N * d];
        if (a + b + c > d) continue;
        if ((a - d) ** 2 + (b - d) ** 2 + (c - d) ** 2 > 2 * d * d) k++;
      }
  const want = (k / N ** 3) * d ** 3;
  check("round 5: built", !errors, errors);
  check("…what is gone matches the tetrahedron less the ball (counted apart, within 1%)", Math.abs(gone - want) < want * 0.01, `${gone.toFixed(4)} vs ${want.toFixed(4)}`);
  const body = r.bodies[0];
  const top = body.faces.filter((f) => f.type === "PLANE" && f.normal[2] > 0.99);
  const area = top.reduce((s, f) => s + f.area, 0);
  check("…the top face loses a rounded-off corner: 400 - (25 - 25π/4)", Math.abs(area - (400 - (25 - (25 * Math.PI) / 4))) < 1e-3, area);
  check("…and a piece of a ball between", body.faces.some((f) => f.type === "SPHERE"), body.faces.map((f) => f.type).join());
}
{
  const base = primitiveSteps(app, "pyramid", PLANES.XY, [0, 0], 0, { sides: 4, dia: 28, top: 0, h: 20 }, "new");
  const { errors } = await build([...base, { id: "P", name: "C", type: "corner", vertex: { body: base.at(-1)!.id, at: [0, 0, 20] }, kind: "round", size: 3 } as Feature]);
  check("a pyramid's tip (four edges): refused, said", /three edges meet \(4/.test(errors), errors);
  const b2 = cube();
  const big = await build([...b2, corner(b2.at(-1)!.id, { size: 25 })]);
  check("a corner bigger than its edges: refused, said", /too big/.test(big.errors), big.errors);
}
{
  const base = primitiveSteps(app, "cylinder", PLANES.XY, [0, 0], 0, { dia: 20, h: 10 }, "new");
  const f = { id: "B1", name: "Bounding Body", type: "boundBody", bodies: [base.at(-1)!.id], shape: "box", axis: "z", margin: 1 } as Feature;
  const { p, errors } = await build([...base, f]);
  const box = p.find((x) => x.id === "B1");
  check("box round a shaft ⌀20 × 10, margin 1: 22 × 22 × 12, a new body", !errors && !!box && Math.abs(box.volume - 22 * 22 * 12) < 1e-3 && p.length === 2, `${errors} ${box?.volume}`);
  const blk = primitiveSteps(app, "box", PLANES.XY, [0, 0], 0, { w: 20, d: 10, h: 5 }, "new");
  const g = { id: "B2", name: "Bounding Body", type: "boundBody", bodies: [blk.at(-1)!.id], shape: "cylinder", axis: "z", margin: 0 } as Feature;
  const q = await build([...blk, g]);
  const cyl = q.p.find((x) => x.id === "B2");
  const want = Math.PI * 125 * 5;
  check("cylinder round a 20 × 10 × 5 block: radius √125, 5 high", !q.errors && !!cyl && Math.abs(cyl.volume - want) < want * 1e-3, `${q.errors} ${cyl?.volume} vs ${want}`);
}
{
  const c = smallestCircle([[0, 0], [4, 0], [2, 1], [2, -1], [1, 0.5]]);
  check("smallest circle round points: through the far pair", Math.abs(c.r - 2) < 1e-9 && Math.abs(c.c[0] - 2) < 1e-9, c);
}
done();
