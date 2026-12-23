// Run: npx tsx tests/flangerelief.test.ts
//
// Flange round a rim with corner reliefs instead of mitres (etap 23): on a 100 × 60 × 2 plate's top rim, each edge
// flanged by itself, stopping the relief short of each corner with a notch there as deep as the bend reaches (R + t);
// the corner square left open - and it lays flat (the mitred one does not: its corners are joined at a slant). The
// flat's area: the plate less the four corner squares, plus each flange's bend allowance and leg along its length.
// Also the Flange step's own reliefs on two edges meeting at a corner: the corner they cut off is taken away (the
// corner piece was kept as the body and the sheet went).
import { after, block, check, done, near, volume } from "./kit";
import { edgeRefs } from "./grid";
import { bodies } from "./kit";
import { query } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";

const T = 2;
const R = 1;
const LEG = 15;
const plate = () => block("P", 100, 60, T);
await after(plate(), "P");
const rim = edgeRefs("P", (m) => Math.abs(m[2] - T) < 1e-6);
check("the plate's top rim: 4 edges", rim.length === 4, rim.length);
const flatOf = async (fs: Feature[]) => {
  try {
    return (await query(fs, "flat", { body: "P" })) as { area: number; bends: unknown[] };
  } catch (e) {
    return (e as Error).message;
  }
};

{
  const mit = [...plate(), { id: "PFL", name: "PFL", type: "pathFlange", edges: rim, angle: 90, length: LEG, radius: R } as unknown as Feature];
  await after(mit, "P");
  const flat = await flatOf(mit);
  check("mitred round the rim: it does not lay flat (said)", typeof flat === "string" && /not one sheet/.test(flat), flat);
}
{
  const w = 3;
  const fs = [...plate(), { id: "PFL", name: "PFL", type: "pathFlange", edges: rim, angle: 90, length: LEG, radius: R, corners: "relief", relief: w } as unknown as Feature];
  const r = await after(fs, "P");
  const b = bodies().get("P")!;
  const [lo, hi] = b.boundingBox.bounds as [[number, number, number], [number, number, number]];
  check("with corner reliefs: built, one body", !r.err && distinct(b) === 1, r.err);
  check("…its legs stand up round all four sides", near(hi[2], T + R + LEG, 0.05) && hi[0] > 100 + R && lo[0] < -R, { lo, hi });
  const flat = await flatOf(fs);
  check("…it lays flat: four bends", typeof flat !== "string" && flat.bends.length === 4, typeof flat === "string" ? flat : flat.bends.length);
  if (typeof flat !== "string") {
    // Each side: (its length − 2 w) × (the bend allowance + the leg); the plate less the corner squares w × (R + t)… the
    // notches go R + t in from the edge and w along it, so the plate loses 4 corner L's: w² + 2 w (R + t − w).
    const k = 0.44;
    const allowance = (Math.PI / 2) * (R + k * T);
    const sides = 2 * (100 - 2 * w) + 2 * (60 - 2 * w);
    const corners = 4 * (w * w + 2 * w * Math.max(0, R + T - w));
    const want = 100 * 60 - corners + sides * (allowance + LEG);
    check("…its area: the plate less the corners, plus each flange laid out", near(flat.area, want, want * 0.01), [flat.area, want]);
  }
  const v0 = 100 * 60 * T;
  check("…volume: more than the plate by the four flanges", volume(b) > v0 + 0.9 * (2 * (100 - 6) + 2 * (60 - 6)) * LEG * T, volume(b) - v0);
}
{
  const d = await after([...plate(), { id: "PFL", name: "PFL", type: "pathFlange", edges: rim, angle: 90, length: LEG, radius: R, corners: "relief" } as unknown as Feature], "P");
  check("relief not given: the sheet's thickness (built)", !d.err, d.err);
}
{
  // The Flange step on two edges meeting at the corner (100, 0), cut 3 short with 2 mm reliefs.
  const two = rim.filter((e) => (Math.abs(e.mid[1]) < 1e-6) || Math.abs(e.mid[0] - 100) < 1e-6);
  const r = await after([...plate(), { id: "FL", name: "FL", type: "flange", edges: two, angle: 90, length: LEG, radius: R, inset: 3, relief: 2 } as unknown as Feature], "P");
  const b = bodies().get("P")!;
  const [lo, hi] = b.boundingBox.bounds as [[number, number, number], [number, number, number]];
  check("Flange with reliefs at a shared corner: the sheet kept (100 × 60 and its legs), the corner piece gone", !r.err && hi[0] > 100 && hi[1] > 59 && lo[1] < 0 && near(hi[2], T + R + LEG, 0.05) && volume(b) > 100 * 60 * T, { err: r.err, lo, hi, v: volume(b) });
}
done();

function distinct(s: any): number {
  let n = 0;
  for (const _ of s.solids ?? [s]) n++;
  return n;
}
