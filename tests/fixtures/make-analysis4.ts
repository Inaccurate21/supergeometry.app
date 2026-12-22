// Writes tests/fixtures/analysis4.super: the parts tests/browser/analysis4.real.mjs inspects (made as primitives are
// made by hand): three plates stacked with a hole through them (6 mm, the top plate 8 mm), a round bar beside them,
// and a block with a 4 mm hole; the top plate's thickness is the variable "t".
//   npx tsx tests/fixtures/make-analysis4.ts
import { writeFileSync } from "node:fs";
import { PLANES, primitiveSteps } from "../../src/doc/primitives";
import type { Feature } from "../../src/doc/types";

let n = 0;
const app = { store: { newIdentity: (t: string, nm?: string) => ({ id: `${t}${++n}`, name: nm ?? t }), doc: { features: [] } } } as never;
const prim = (kind: string, c: [number, number], elev: number, s: Record<string, number>, mode: "new" | "cut" = "new") => primitiveSteps(app, kind as never, PLANES.XY, c, elev, s, mode);
const p3 = prim("box", [0, 0], 20, { w: 40, d: 40, h: 10 });
const ex = p3.at(-1) as Feature & { exprs?: Record<string, string> };
const key = Object.keys(ex).find((k) => (ex as unknown as Record<string, unknown>)[k] === 10);
if (!key) throw new Error("no distance on the plate's extrusion");
ex.exprs = { [key]: "t" };
const features: Feature[] = [
  ...prim("box", [0, 0], 0, { w: 40, d: 40, h: 10 }),
  ...prim("box", [0, 0], 10, { w: 40, d: 40, h: 10 }),
  ...p3,
  ...prim("cylinder", [8, 0], -1, { dia: 6, h: 22 }, "cut"),
  ...prim("cylinder", [8, 0], 20, { dia: 8, h: 30 }, "cut"),
  ...prim("cylinder", [60, 0], 0, { dia: 10, h: 20 }),
  ...prim("box", [0, 60], 0, { w: 20, d: 20, h: 10 }),
  ...prim("cylinder", [0, 60], -1, { dia: 4, h: 12 }, "cut"),
];
const doc = { format: "super", version: 2, name: "Analysis parts", features, variables: [{ name: "t", expr: "10" }], views: [], units: "mm", hidden: [], pins: [], names: {} };
writeFileSync(new URL("./analysis4.super", import.meta.url), JSON.stringify(doc));
console.log(`analysis4.super: ${features.length} steps, the top plate's ${key} = t`);
