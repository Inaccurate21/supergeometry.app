// ISO 286 limits and fits against values from the standard's tables.
import { fitOf, parseZone, zone } from "../src/doc/iso286";
import { check, done } from "./kit";
import { dimLabel, dimValue } from "../src/bim/drawingSheet";

const z = (size: number, code: string) => {
  const r = zone(size, code);
  return r ? [Math.round(r.upper * 1000), Math.round(r.lower * 1000)] : null;
};
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const cases: [number, string, [number, number]][] = [
  [25, "H7", [21, 0]],
  [25, "g6", [-7, -20]],
  [25, "h6", [0, -13]],
  [25, "k6", [15, 2]],
  [25, "n6", [28, 15]],
  [25, "p6", [35, 22]],
  [25, "f7", [-20, -41]],
  [25, "H8", [33, 0]],
  [25, "e9", [-40, -92]],
  [25, "d10", [-65, -149]],
  [25, "H11", [130, 0]],
  [10, "H7", [15, 0]],
  [12, "K7", [6, -12]],
  [12, "N7", [-5, -23]],
  [12, "P7", [-11, -29]],
  [2, "K7", [0, -10]],
  [2, "N7", [-4, -14]],
  [50, "js6", [8, -8]],
  [100, "G7", [47, 12]],
  [100, "F8", [90, 36]],
  [8, "H7", [15, 0]],
  [400, "h6", [0, -36]],
];
for (const [size, code, want] of cases) check(`Ø${size} ${code}: ${want[0]} / ${want[1]} µm`, eq(z(size, code), want), z(size, code));
{
  const f = fitOf(25, "H7/g6")!;
  check("Ø25 H7/g6: clearance 7 to 41 µm", f.kind === "clearance" && Math.abs(f.minClearance - 0.007) < 1e-9 && Math.abs(f.maxClearance - 0.041) < 1e-9, f);
  const p = fitOf(25, "H7/p6")!;
  check("Ø25 H7/p6: interference", p.kind === "interference" && Math.abs(p.minClearance + 0.035) < 1e-9 && Math.abs(p.maxClearance + 0.001) < 1e-9, p);
  check("Ø25 H7/k6: transition", fitOf(25, "H7/k6")!.kind === "transition");
}
check("bad codes and sizes: none", zone(25, "Q7") === null && zone(600, "H7") === null && zone(25, "H4") === null && fitOf(25, "g6/H7") === null && parseZone("js6")?.letter === "js");
// On a drawing: a fit class's deviations, each with its own sign.
{
  const d = { id: "d", view: "front", kind: "diameter", a: [0, 0], c: [0, 0], r: 12.5, offset: 5, suffix: " g6", tol: { kind: "dev", up: -0.007, down: 0.02 } } as any;
  check("dimension value: the diameter", dimValue(d) === 25);
  const l = dimLabel(d, 25, { precision: 2, anglePrecision: 0, units: "mm" } as any);
  check("g6 written -0.007 / -0.02", /^-0\.007$/.test(l.up ?? "") && /^-0\.02$/.test(l.down ?? ""), l);
  const k = dimLabel({ ...d, tol: { kind: "dev", up: 0.015, down: -0.002 } }, 25, { precision: 2, anglePrecision: 0, units: "mm" } as any);
  check("k6 written +0.015 / +0.002", k.up === "+0.015" && k.down === "+0.002", k);
}
done();
