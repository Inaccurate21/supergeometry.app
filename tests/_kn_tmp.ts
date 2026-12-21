import opencascade from "replicad-opencascadejs";
import { setOC, makePolygon, loft, measureVolume } from "replicad";
import { knurlOutline, knurlTeeth } from "../src/kernel/generators";
setOC(await (opencascade as any)());
const [D, pitch, mode] = process.argv.slice(2).map(Number);
const L = 15, depth = 0.5;
const teeth = knurlTeeth(D, pitch);
const outline = knurlOutline(D / 2, teeth, depth);
const twist = (sign: number, phase: number) => {
  const total = Math.min(Math.PI * 0.9, (L * Math.tan(Math.PI / 6)) / (D / 2)) * sign;
  const steps = Math.max(2, Math.ceil(Math.abs(total) / 0.12));
  const wires = Array.from({ length: steps + 1 }, (_, i) => {
    const a = (total * i) / steps + phase;
    const z = (L * i) / steps;
    return makePolygon(outline.map(([u, v]) => [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a), z] as any)).outerWire();
  });
  return loft(wires, { ruled: true }) as any;
};
try {
  const t0 = Date.now();
  const r = twist(1, 0).intersect(twist(-1, mode ? Math.PI / teeth : 0));
  console.log(D, pitch, mode, "common", r.faces.length, measureVolume(r).toFixed(1), Date.now() - t0, "ms");
} catch (e) { console.log(D, pitch, mode, "THROW", String(e).slice(0, 100)); }
process.exit(0);
