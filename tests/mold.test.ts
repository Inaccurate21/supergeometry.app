// Mould: a block round the part split on the parting plane into cavity and core, shrinkage, sprue, pins.
import { after, block, check, cylinder, done, near, volume } from "./kit";
import { bodies } from "./kit";
import type { Feature } from "../src/doc/types";

const mold = (extra: Record<string, unknown> = {}): Feature => ({ id: "M", name: "M", type: "mold", body: "P", plane: { origin: [0, 0, 5], normal: [0, 0, 1] }, margin: 10, shrink: 0, sprue: 0, ...extra }) as Feature;
const part = () => block("P", 20, 20, 10);

{
  const r = await after([...part(), mold()], "M");
  const cav = r.body;
  const core = bodies().get("M:2");
  check("mould: built, two halves", !r.err && !!cav && !!core, r.err);
  // Block 40×40×30, split at z 5: the cavity 40×40×15 less the part's top half, the core the same below.
  check("…cavity: top half less the part's top", near(volume(cav), 40 * 40 * 15 - 20 * 20 * 5, 1e-3), volume(cav));
  check("…core: bottom half less the part's bottom", near(volume(core), 40 * 40 * 15 - 20 * 20 * 5, 1e-3), volume(core));
  check("…cavity above the plane", near(cav!.boundingBox.bounds[0][2], 5, 1e-6) && near(cav!.boundingBox.bounds[1][2], 20, 1e-6), cav!.boundingBox.bounds);
  check("…the part itself is kept", !!bodies().get("P"));
}

{
  const r = await after([...part(), mold({ shrink: 2 })], "M");
  const k = 1.02;
  check("2 % shrinkage: the hollow grown", !r.err && near(volume(r.body) + volume(bodies().get("M:2")), (40 + 0.4) * (40 + 0.4) * (30 + 0.2) * 0 + (20 + 2 * 10 * 1.02) ** 2 * (10 + 2 * 10 * 1.02) - 20 * 20 * 10 * k ** 3, 0.5), r.err ?? volume(r.body));
}

{
  const r = await after([...cylinder("P", 5, 10), mold({ sprue: 4 })], "M");
  const want = 30 * 30 * 15 - Math.PI * 25 * 5 - Math.PI * 4 * 10;
  check("sprue: a hole from the top down to the part", !r.err && near(volume(r.body), want, 0.5), r.err ?? { got: volume(r.body), want });
}

{
  const r = await after([...part(), mold({ pins: 4 })], "M");
  const pin = Math.PI * 4 * 4;
  const hole = Math.PI * 2.15 ** 2 * 4.3;
  const half = 40 * 40 * 15 - 20 * 20 * 5;
  check("pins: on the core, holes in the cavity", !r.err && near(volume(bodies().get("M:2")), half + 2 * pin, 0.5) && near(volume(r.body), half - 2 * hole, 0.5), r.err ?? [volume(bodies().get("M:2")), volume(r.body)]);
}

{
  const bad = await after([...part(), mold({ plane: { origin: [0, 0, 50], normal: [0, 0, 1] } })], "M");
  check("a plane missing the part is refused", /does not cut through/.test(bad.err ?? ""), bad.err);
  const thick = await after([...part(), mold({ pins: 9 })], "M");
  check("pins too thick for the wall are refused", /too thick/.test(thick.err ?? ""), thick.err);
}

done();
