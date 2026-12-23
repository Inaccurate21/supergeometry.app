// Run: npx tsx tests/stretchPlace.test.ts
// A body placed stretched more one way than another (a block inserted so, in an assembly or a .3dm): no longer left
// out, but made - turned so the stretch lies along X, Y and Z, stretched there, turned and moved into place.
import opencascade from "replicad-opencascadejs";
import { cast, makeBox, makeCylinder, measureVolume, setOC } from "replicad";
import { placedCopy, turnsAndStretch } from "../src/kernel/f3dBuild";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());

/** Row-major 3 × 3 product. */
const mul = (a: number[], b: number[]) => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]));
const rotZ = (deg: number) => {
  const r = (deg * Math.PI) / 180;
  return [Math.cos(r), -Math.sin(r), 0, Math.sin(r), Math.cos(r), 0, 0, 0, 1];
};
const rotX = (deg: number) => {
  const r = (deg * Math.PI) / 180;
  return [1, 0, 0, 0, Math.cos(r), -Math.sin(r), 0, Math.sin(r), Math.cos(r)];
};
const diag = (a: number, b: number, c: number) => [a, 0, 0, 0, b, 0, 0, 0, c];
const m4 = (L: number[], t: number[]) => [L[0], L[1], L[2], t[0], L[3], L[4], L[5], t[1], L[6], L[7], L[8], t[2], 0, 0, 0, 1];

// The decomposition gives back the matrix it came from (a shear too, and a mirrored one).
for (const [name, L] of [
  ["turned, stretched, turned", mul(rotZ(30), mul(diag(2, 1, 0.5), rotX(40)))],
  ["sheared", [1, 0.7, 0, 0, 1, 0, 0, 0, 1]],
  ["mirrored and stretched", mul(diag(-1, 3, 1), rotZ(15))],
] as [string, number[]][]) {
  const d = turnsAndStretch(L)!;
  const back = mul(d.U, mul(diag(...d.k), [d.V[0], d.V[3], d.V[6], d.V[1], d.V[4], d.V[7], d.V[2], d.V[5], d.V[8]]));
  const err = Math.max(...back.map((v, i) => Math.abs(v - L[i])));
  check(`${name}: U·diag(k)·Vᵀ gives it back (off by ${err.toExponential(1)})`, err < 1e-9);
}
check("flat (a size of nothing one way): none", turnsAndStretch(diag(1, 0, 1)) === null);

// A box 10 × 20 × 30 stretched 2 along X, turned 90° about Z, moved (100, 0, 0): 20 × 20 × 30 → 20 across Y.
{
  const box = makeBox([0, 0, 0], [10, 20, 30]);
  const L = mul(rotZ(90), diag(2, 1, 1));
  const out = cast(placedCopy(box.wrapped, m4(L, [100, 0, 0])) as never) as any;
  const [lo, hi] = out.boundingBox.bounds;
  const v = measureVolume(out);
  check(`box: volume doubled (${v.toFixed(2)} of 12000)`, Math.abs(v - 12000) < 1e-3 * 12000);
  check(`box: where it should be ([${lo.map((x: number) => x.toFixed(2))}]–[${hi.map((x: number) => x.toFixed(2))}])`, [80, 0, 0].every((w, i) => Math.abs(lo[i] - w) < 0.02) && [100, 20, 30].every((w, i) => Math.abs(hi[i] - w) < 0.02));
}
// A cylinder r 5 h 20 along Z, stretched 3 along a way turned 45° in the XY plane: an elliptic cylinder, volume ×3.
{
  const cyl = makeCylinder(5, 20, [0, 0, 0], [0, 0, 1]);
  const L = mul(rotZ(45), mul(diag(3, 1, 1), rotZ(-45)));
  const out = cast(placedCopy(cyl.wrapped, m4(L, [0, 0, 5])) as never) as any;
  const v = measureVolume(out);
  const want = Math.PI * 25 * 20 * 3;
  check(`cylinder: elliptic, volume ×3 (${v.toFixed(2)} of ${want.toFixed(2)})`, Math.abs(v - want) < 2e-3 * want);
  const [lo, hi] = out.boundingBox.bounds;
  // Along X the ellipse (semi-axes 15 and 5, turned 45°) reaches √((225 + 25) / 2) ≈ 11.18.
  const reach = Math.sqrt((225 + 25) / 2);
  check(`cylinder: its reach across ${hi[0].toFixed(2)} (≈ ${reach.toFixed(2)}), from z 5 to 25`, Math.abs(hi[0] - reach) < 0.1 && Math.abs(lo[2] - 5) < 0.02 && Math.abs(hi[2] - 25) < 0.02);
}
done();
