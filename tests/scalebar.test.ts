// Scale bar: always a round length (1, 2 or 5 × a power of ten, in the project's unit), its bar that many pixels long.
import { roundBar } from "../src/view/scaleBar";
import { setUnits } from "../src/units";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, info: unknown = "") => {
  ok ? passed++ : failed++;
  console.log(ok ? "ok  " : "FAIL", name, typeof info === "string" ? info : JSON.stringify(info));
};
const round = (v: number) => {
  const p = Math.pow(10, Math.floor(Math.log10(v) + 1e-9));
  return [1, 2, 5, 10].some((k) => Math.abs(v / p - k) < 1e-9);
};
setUnits("mm");
for (const mpp of [0.0013, 0.01, 0.37, 1, 4.4, 92, 1234]) {
  const r = roundBar(mpp);
  check(`${mpp} mm a pixel: ${r.value} mm, ${r.px.toFixed(1)} px`, round(r.value) && r.px >= 110 / 2.3 && r.px <= 110 * 2.3 && Math.abs(r.px * mpp - r.mm) < 1e-9, r);
}
setUnits("in");
const r = roundBar(1);
check("in inches: a round number of inches", round(r.value) && Math.abs(r.mm - r.value * 25.4) < 1e-9, r);
setUnits("mm");
console.log(failed ? `${failed} FAILED, ${passed} passed` : `all ${passed} passed`);
process.exit(failed ? 1 : 0);
