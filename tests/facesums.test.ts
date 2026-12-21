// Run: npx tsx tests/facesums.test.ts [fixtures, comma separated]
// A body's exact volume and area are summed face by face, and a face left as it was by a step is not measured
// again (kernel/ocFree.ts faceSumsKept): it is known by its geometry. So a body measured at the end of a project,
// most of its faces found from earlier steps, must measure the same as when every face is measured afresh.
import { readFileSync } from "node:fs";
import type { Feature } from "../src/doc/types";
import { forgetFaceSums, measureArea, measureVolume } from "../src/kernel/ocFree";
import { deepCopy } from "../src/kernel/health";
import { after, bodies, check, done } from "./kit";

const names = (process.argv[2] ?? "lamp-hand,arcreactor,crankshaft-hand,desklamp-hand").split(",");
for (const name of names) {
  const j = JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
  const features = (Array.isArray(j) ? j : j.features) as Feature[];
  const { errors } = await after(features);
  const all = [...bodies().entries()];
  // As the build left them: faces found again from the steps before.
  const kept = all.map(([id, s]) => ({ id, vol: measureVolume(s), area: measureArea(s) }));
  // Afresh: a copy of each body (nothing known of it), nothing kept of any face.
  let worst = 0;
  let at = "";
  for (const [i, [id, s]] of all.entries()) {
    forgetFaceSums();
    const copy = deepCopy(s);
    const [vol, area] = [measureVolume(copy), measureArea(copy)];
    const off = Math.max(Math.abs(vol - kept[i].vol) / Math.max(1e-9, Math.abs(vol)), Math.abs(area - kept[i].area) / Math.max(1e-9, Math.abs(area)));
    if (off > worst) [worst, at] = [off, `${id}: volume ${kept[i].vol} / ${vol}, area ${kept[i].area} / ${area}`];
  }
  check(`${name}: ${all.length} bodies measure the same with faces found again as measured afresh (to a ten-millionth)`, !errors.length && all.length > 0 && worst < 1e-7, worst ? `worst ${worst.toExponential(2)} - ${at}` : "identical");
}

// A flat face with a spline edge: its area as Measure shows it and as checks take it. A 60 x 40 plate with a closed
// spline hole measured 2033.46 (asked to a millionth) and 2031.96 (plainly) for 2032.67, the spline blob 367.90 for
// 367.33; both are worked out here from the kernel's own curve, by a 200 000-sided polygon.
{
  const { arrangement, regionRef } = await import("../src/sketch/regions");
  const { getOC } = await import("replicad");
  const { areaProperties } = await import("../src/kernel/ocFree");
  const { sketch, XY } = await import("./kit");
  const es = [{ id: "r", kind: "rect", center: [0, 0], w: 60, h: 40, rotation: 0 }, { id: "sp", kind: "spline", closed: true, mode: "fit", points: [[5, -10], [20, -12], [24, 2], [14, 12], [8, 4]] }];
  const rs = arrangement(es as never).regions;
  for (const which of ["plate", "blob"]) {
    const r = rs.reduce((a, b) => ((which === "plate" ? a.area > b.area : a.area < b.area) ? a : b));
    await after([sketch("s0", XY(0), es as never), { id: "B", name: "B", type: "extrude", source: { kind: "profile", sketch: "s0", regions: [regionRef(r)] }, distance: 5, mode: "new" } as never]);
    const top = bodies().get("B")!.faces.find((f) => f.geomType === "PLANE" && f.center.z > 4.9)!;
    const oc = getOC();
    const hole = top.edges.find((e) => e.geomType === "BSPLINE_CURVE")!;
    const c = oc.BRep_Tool.Curve(hole.wrapped, 0, 0);
    const curve = c.returnValue as unknown as { D0(u: number, p: unknown): void; delete(): void };
    const p = new oc.gp_Pnt();
    let twice = 0;
    let [px, py] = [0, 0];
    const N = 200000;
    for (let k = 0; k <= N; k++) {
      curve.D0(c.First + ((c.Last - c.First) * k) / N, p);
      if (k) twice += px * p.Y() - p.X() * py;
      [px, py] = [p.X(), p.Y()];
    }
    p.delete();
    curve.delete();
    const want = which === "plate" ? 2400 - Math.abs(twice / 2) : Math.abs(twice / 2);
    const [a1, a2] = [measureArea(top), areaProperties(top).area];
    check(`a spline ${which}'s flat face measures its true area (${want.toFixed(4)} mm2) both ways`, Math.abs(a1 - want) < want * 1e-7 && Math.abs(a2 - want) < want * 1e-7, `${a1.toFixed(5)}, ${a2.toFixed(5)}`);
  }
}

// The quick volume (for checks: not empty, which way out, about the size it should be) of a prism on a closed spline:
// the kernel's was 9 % under on a small blob, 24 % under on a wider one, 1.2 % over on a plate with a spline hole.
// Steps of version 5 on sum it as the exact one is summed, at the first fineness; older steps keep the kernel's.
{
  const { quickVolume, quickVolumeSummed } = await import("../src/kernel/ocFree");
  const { sketch, XY } = await import("./kit");
  const { arrangement, regionRef } = await import("../src/sketch/regions");
  const blobs = [
    [[5, -10], [20, -12], [24, 2], [14, 12], [8, 4]],
    [[0, 0], [22, -9], [40, 4], [31, 20], [42, 38], [18, 30], [4, 41], [-8, 18]],
  ];
  for (const [i, pts] of blobs.entries()) {
    const es = [{ id: "sp", kind: "spline", closed: true, mode: "fit", points: pts }];
    for (const h of [0.5, 20]) {
      await after([sketch("s0", XY(0), es as never), { id: "B", name: "B", type: "extrude", source: { kind: "profile", sketch: "s0", regions: arrangement(es as never).regions.map(regionRef) }, distance: h, mode: "new" } as never]);
      const exact = measureVolume(deepCopy(bodies().get("B")!));
      quickVolumeSummed(true);
      const q5 = quickVolume(deepCopy(bodies().get("B")!));
      quickVolumeSummed(false);
      const q4 = quickVolume(deepCopy(bodies().get("B")!));
      check(`blob ${i + 1} ${h} high: the quick volume of version 5 is its true volume to a hundred-thousandth (${exact.toFixed(3)})`, Math.abs(q5 - exact) < exact * 1e-5, `${q5} (version 4: ${q4})`);
    }
  }
}
done();
