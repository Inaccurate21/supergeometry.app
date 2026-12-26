// The wind tunnel as the airflow tool works it out (src/analysis/airTunnel.ts): room enough round the bodies, the drag
// counted over their real outline, and the margin given with it - it has to hold what real wind tunnels measured.
//   npx tsx tests/airtunnel.test.ts
import { flowFrame, windFrame, workHere } from "../src/analysis/airflow";
import { boxGrid, ductMargin, solveDuct } from "../src/analysis/duct";
import { roomyTunnel, silhouette, tunnelWork } from "../src/analysis/airTunnel";

let failed = 0;
const check = (name: string, ok: boolean, more: unknown = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  (${more})`}`);
  if (!ok) failed++;
};
type M = { positions: number[]; indices: number[] };
const box = (lo: number[], hi: number[]): M => ({
  positions: [0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) => [k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]]),
  indices: [0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5],
});
const ball = (R: number): M => {
  const p: number[] = [], ix: number[] = [], n = 48, m = 24;
  for (let i = 0; i <= m; i++)
    for (let j = 0; j <= n; j++) {
      const a = (Math.PI * i) / m, b = (2 * Math.PI * j) / n;
      p.push(R * Math.sin(a) * Math.cos(b), R * Math.sin(a) * Math.sin(b), R * Math.cos(a));
    }
  for (let i = 0; i < m; i++)
    for (let j = 0; j < n; j++) {
      const a = i * (n + 1) + j, b = a + n + 1;
      ix.push(a, b, a + 1, a + 1, b, b + 1);
    }
  return { positions: p, indices: ix };
};
const near = (a: number, b: number, by: number) => Math.abs(a - b) <= by * Math.abs(b);
const X = flowFrame("+x");
const cube = box([0, 0, 0], [50, 50, 50]), plate = box([20, 0, 0], [26, 50, 50]), sphere = ball(25);

check("the outline of a cube: its face", near(silhouette([cube], X), 2500, 0.01), silhouette([cube], X));
check("… turned 45° into the wind: √2 of it", near(silhouette([cube], windFrame("+x", 0, 45)), 2500 * Math.SQRT2, 0.01), silhouette([cube], windFrame("+x", 0, 45)));
check("… of a ball: πr²", near(silhouette([sphere], X), Math.PI * 625, 0.01), silhouette([sphere], X));
check("… of two boxes one behind the other: counted once", near(silhouette([cube, box([100, 0, 0], [150, 50, 50])], X), 2500, 0.01), silhouette([cube, box([100, 0, 0], [150, 50, 50])], X));

for (const [name, m] of [["cube", cube], ["ball", sphere], ["long rod across", box([0, -200, 0], [20, 200, 20])]] as const) {
  const g = roomyTunnel([m], X, 60000), n = g.dims[0] * g.dims[1] * g.dims[2];
  const shut = silhouette([m], X) / (g.dims[1] * g.dims[2] * g.h * g.h);
  check(`${name}: about as many cubes as asked, the tunnel shut by less than 12%`, near(n, 60000, 0.1) && shut < 0.12, `${g.dims} ${shut}`);
}

// Measured in real tunnels (Hoerner, Fluid-Dynamic Drag; air at 10 m/s, 50 mm: Re about 33 000).
for (const [name, m, cd] of [["a cube", cube, 1.05], ["a square plate", plate, 1.17], ["a ball", sphere, 0.47]] as const) {
  let last = -1, back = 0;
  const d = workHere(tunnelWork([m], X, { cells: 60000, real: { speed: 10, nu: 1.5e-5 }, check: true, progress: (f) => ((back += f < last - 1e-9 ? 1 : 0), (last = f)) }));
  const c = d.result.coeff, pm = d.margin!;
  check(`${name}: drag ${c[0].toFixed(2)} ± ${pm[0].toFixed(2)} holds the measured ${cd}`, Math.abs(c[0] - cd) <= pm[0], c);
  check("… the margin worth saying (less than the drag itself)", pm[0] < c[0], pm);
  check("… nothing to speak of across it", Math.abs(c[1]) <= Math.max(pm[1], 0.1) && Math.abs(c[2]) <= Math.max(pm[2], 0.1), c);
  check("… the progress never back", !back && last > 0.95, last);
}
// A sheet too thin for the coarser go: worked out all the same, its margin wide.
{
  const thin = box([0, 0, 0], [1.2, 50, 50]);
  const d = workHere(tunnelWork([thin], X, { cells: 40000, real: { speed: 10, nu: 1.5e-5 }, check: true }));
  check(`a 1.2 mm sheet: ${d.result.coeff[0].toFixed(2)} ± ${d.margin![0].toFixed(2)}`, d.result.coeff[0] > 0.8 && d.result.coeff[0] < 3 && d.margin![0] > 0, d.margin);
}

// The drop over a sharp square hole in a plate across a 20 mm duct, 5 m/s: K = (1 / (Cc s) − 1)², Cc = 0.62 + 0.38 s³
// (s: the hole's share of the duct). The holes are 5 and 8 cubes wide only.
{
  const L = 100, a = 10, t = 3;
  const frame = (x0: number, x1: number, i: number, o: number) => [box([x0, -o, -o], [x1, -i, o]), box([x0, i, -o], [x1, o, o]), box([x0, -i, -o], [x1, i, -i]), box([x0, -i, i], [x1, i, o])];
  const over = (x: number, s: number) => ({ tris: [x, -a, -a, x, a, -a, x, a, a, x, -a, -a, x, a, a, x, -a, a], normal: [s, 0, 0] as [number, number, number] });
  for (const [w, n] of [[10, 48], [14, 56]]) {
    const parts = [...frame(0, L, a, a + t), ...frame(38, 41, w / 2, a)];
    const at = (k: number) => solveDuct(boxGrid(parts.flatMap((m) => m.positions), k), parts, [{ ...over(0, -1), role: "in" }, { ...over(L, 1), role: "out" }], { speed: 5, real: true });
    const r = at(n), pm = ductMargin(r, at(Math.round(n / 1.5))).drop;
    const s = (w / 20) ** 2, cc = 0.62 + 0.38 * s ** 3, want = 0.5 * 1.2 * 25 * (1 / (cc * s) - 1) ** 2;
    check(`a ${w} mm hole: ${r.drop.toFixed(0)} ± ${pm.toFixed(0)} Pa holds the textbook's ${want.toFixed(0)}`, Math.abs(r.drop - want) <= pm);
    check("… the margin no more than twice the drop", pm < 2 * r.drop, pm);
  }
}
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
