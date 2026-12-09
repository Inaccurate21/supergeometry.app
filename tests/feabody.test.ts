// Stress analysis on a body the engine built: a plate with a hole, held at one end, pulled at the other.
import { solveFea, MATERIALS } from "../src/analysis/fea";
import { faceTris, loadsOf } from "../src/tools/feaTool";
import { after, block, check, done, sketch, XY, circle, extrude } from "./kit";

const hs = sketch("h-s", XY(5), [circle("h-c", 30, 10, 4)]);
const fs = [...block("p", 60, 20, 5), hs, extrude("h", hs, -5, "cut")];
const { r, err } = await after(fs, "p");
check("plate built", !err, err);
const b = r.bodies.find((x) => x.id === "p")!;
const face = (pred: (c: number[], n: number[]) => boolean) => b.faces.findIndex((f) => pred(f.center, f.normal));
const left = face((c, n) => n[0] < -0.99);
const right = face((c, n) => n[0] > 0.99);
check("end faces found", left >= 0 && right >= 0);
const parts = faceTris(b, [right]);
check("end face area 20×5", Math.abs(parts[0].area - 100) < 0.5, `${parts[0].area}`);
check("its normal +x", parts[0].normal[0] > 0.99);
const loads = loadsOf(b, [right], 2000, "out");
check("pull out of the face: +x 2000 N", Math.abs(loads[0].force[0] - 2000) < 1e-6);
const res = solveFea({ positions: b.positions, indices: b.indices, fixed: faceTris(b, [left])[0].tris, loads, material: MATERIALS[0], cells: 12000 });
check("solved", res.converged, `${res.iterations}`);
// Away from the hole: σ = F / A = 2000 / 100 = 20 MPa; by the hole: the net section (12 × 5) and a stress raiser.
const nominal = 20;
check("peak by the hole above the plain stress", res.stress99 > nominal * 1.5, `${res.stress99.toFixed(1)}`);
check("not absurd", res.maxStress < nominal * 6, `${res.maxStress.toFixed(1)}`);
const stretch = (2000 * 60) / (MATERIALS[0].E * 100);
check("stretch a bit more than a plain bar's", res.maxDisplacement > stretch && res.maxDisplacement < stretch * 1.6, `${res.maxDisplacement} vs ${stretch}`);
done();
