// The air's speed as the smoke asks for it (src/view/airShow.ts), against the plain way of airflow.ts; and the streaks'
// colours: the fastest air red, not blue (a speed of exactly the top once came out as none).
//   npx tsx tests/airshow.test.ts
import { flowFrame, speedAt, toGrid, windFrame, type Vec3 } from "../src/analysis/airflow";
import type { FlowField } from "../src/analysis/airflowWorker";
import { AirParts, AirSampler } from "../src/view/airShow";

let failed = 0;
const check = (name: string, ok: boolean, more: unknown = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  (${more})`}`);
  if (!ok) failed++;
};
const field = (frame: number[][], origin: Vec3, h: number, u: (i: number) => number): FlowField => {
  const dims: [number, number, number] = [9, 7, 8], N = 9 * 7 * 8;
  const solid = new Uint8Array(N);
  solid[4 + 9 * (3 + 7 * 4)] = 1;
  return { grid: { dims, h, origin, frame }, dims, solid, u: Float32Array.from({ length: 3 * N }, (_, i) => u(i)) };
};
let s = 7;
const rnd = () => ((s = (s * 16807) % 2147483647), s / 2147483647);
const near = field(windFrame("+y", 12, 30), [3, -2, 5], 1.5, () => rnd() - 0.5), far = field(flowFrame("+x"), [-20, -20, -20], 6, () => rnd() - 0.5);
const air = new AirSampler([near, far]);
let worst = 0, inside = 0, wrong = 0;
for (let k = 0; k < 4000; k++) {
  const p: Vec3 = [rnd() * 60 - 25, rnd() * 50 - 25, rnd() * 50 - 25];
  let want: Vec3 | null = null;
  for (const f of [near, far]) {
    const g = toGrid(f.grid, p), [x, y, z] = g.map(Math.floor);
    if (x < 0 || y < 0 || z < 0 || x >= 9 || y >= 7 || z >= 8 || f.solid[x + 9 * (y + 7 * z)]) continue;
    const v = speedAt(f, g), m = f.grid.frame;
    want = [0, 1, 2].map((q) => m[0][q] * v[0] + m[1][q] * v[1] + m[2][q] * v[2]) as Vec3;
    break;
  }
  if (air.at(...p) !== !!want) wrong++;
  else if (want) (inside++, (worst = Math.max(worst, ...want.map((x, q) => Math.abs(x - air.v[q])))));
}
check(`the same speeds as the plain way at ${inside} places, the same places without air`, inside > 1000 && !wrong && worst < 1e-6, `${worst} ${wrong}`);

// An even wind along X at twice the speed drawn red: each streak's head as red as can be, and moved on with the wind.
const wind = field(flowFrame("+x"), [0, 0, 0], 10, (i) => (i % 3 ? 0 : 2));
wind.solid.fill(0);
for (const style of ["streaks", "smoke", "specks"] as const) {
  const parts = new AirParts({ fields: [wind], style, much: 1, count: 100, start: (p) => (p.set([5, 35, 40]), 0), rate: 10, life: 100, top: 1, span: 90, past: 0 });
  const at = parts.object.geometry.getAttribute("position"), was = Array.from({ length: at.count }, (_, i) => at.getX(i));
  parts.move(0.1);
  const on = was.filter((x, i) => Math.abs(at.getX(i) - x - 2) < 1e-3).length;
  check(`${style}: 0.1 s on at 20 mm/s: 2 mm (${on} of ${at.count}; the rest let go again)`, on > 0.8 * at.count, on);
  if (style === "streaks") {
    const t = (parts.object.material as unknown as { uniforms: { tails: { value: { image: { data: Float32Array } } } } }).uniforms.tails.value.image.data;
    const speeds = Array.from({ length: at.count }, (_, i) => t[4 * 18 * i + 3] % 1);
    check("streaks: the fastest air's heads red", speeds.filter((x) => x > 0.99).length > 0.8 * at.count, speeds.slice(0, 6));
  } else {
    const c = parts.object.geometry.getAttribute("color");
    check(`${style}: the fastest air red`, c.getX(0) > 0.85 && c.getZ(0) < 0.15, [c.getX(0), c.getY(0), c.getZ(0)]);
  }
  parts.dispose();
}
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
