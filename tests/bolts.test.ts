// Bolt & Nut: sizes and fits measured out (doc/bolts.ts), and the bodies made - bolt, nut, washers, the holes in the
// parts it holds (clearance, counterbore, countersink, tapped), threads modelled or plain.
import { after, block, bodies, check, circle, done, extrude, sketch, volume, XY as XYat } from "./kit";
import { boltSizes, clearanceHole, planBolt, type BoltSpec } from "../src/doc/bolts";
import type { Feature } from "../src/doc/types";

const spec = (o: Partial<BoltSpec> = {}): BoltSpec => ({ size: "M8", head: "hex", length: 30, threadLength: 0, nut: "hex", washers: false, grip: 20, hole: "none", play: 0, ...o });

// ---- the sizes
check("M8 normal clearance 9 (ISO 273)", clearanceHole(8, "normal") === 9);
check("M8 close 8.4, loose 10", clearanceHole(8, "close") === 8.4 && clearanceHole(8, "loose") === 10);
check("an inch size: in proportion", Math.abs(clearanceHole(6.35, "normal") - 7.2) < 0.15, clearanceHole(6.35, "normal"));
check("series: UNC sizes", boltSizes("UNC").some((s) => s.name === "1/4-20 UNC"));
check("series: fine metric M8×1", boltSizes("MF").some((s) => s.name === "M8×1"));
{
  const p = planBolt(spec());
  check("M8×30 hex: shank from 0 to -30", p.headBase === 0 && p.bottom === -30 && p.threadTop === 0, p);
  check("nut under the grip", p.nutTop === -20 && p.nut!.height === 6.8);
  check("fits: no notes", p.notes.length === 0, p.notes);
}
check("too short for the nut: said", planBolt(spec({ length: 22 })).notes.some((n) => n.startsWith("Too short")));
check("nut past the thread: said", planBolt(spec({ threadLength: 8 })).notes.some((n) => n.includes("past the thread")));
check("play split: bolt thinner, nut wider", planBolt(spec({ play: 0.4 })).boltD === 7.8 && planBolt(spec({ play: 0.4 })).nutD === 8.2);
check("play too big: refused", !!planBolt(spec({ play: 3 })).fault);
check("countersunk: measured with its head", planBolt(spec({ head: "countersunk" })).shankTop < 0 && planBolt(spec({ head: "countersunk" })).bottom === -30);
check("tapped needs a grip", !!planBolt(spec({ hole: "tapped", grip: 0 })).fault);
{
  const p = planBolt(spec({ head: "socket", hole: "normal", sunk: true, washers: false }));
  check("sunk socket head: counterbore, the bolt down by its head", p.recess?.kind === "bore" && p.headBase === -8 && p.bottom === -38, p);
}

// ---- the bodies
const XY = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] } as const;
const bolt = (o: Partial<Feature & BoltSpec & { modelled: boolean; series: string }>, plane: unknown = { origin: [0, 0, 20], xDir: [1, 0, 0], normal: [0, 0, 1] }): Feature =>
  ({ id: "B", name: "B", type: "bolt", series: "M", modelled: false, ...spec(), ...o, plane }) as unknown as Feature;

{
  const t = Date.now();
  const r = await after([bolt({ modelled: false }, XY)], "B");
  const b = bodies();
  check("plain M8×30 with a nut: two bodies, no errors", !r.err && b.has("B") && b.has("B:2"), r.errors);
  const want = ((3 * Math.sqrt(3)) / 2) * (13 / Math.sqrt(3)) ** 2 * 5.3 + Math.PI * 16 * 30;
  check("…the bolt's volume (less the tip's chamfer)", Math.abs(volume(r.body) - want) / want < 0.01, [volume(r.body), want]);
  check(`…made quickly (${Date.now() - t} ms)`, Date.now() - t < 20000);
}
{
  const r = await after([bolt({ modelled: false, washers: true }, XY)], "B");
  check("washers: under the head and over the nut", bodies().has("B:3") && bodies().has("B:4"), r.errors);
}
{
  // Two plates 10 thick each (z 0..20), the bolt from the top: a normal clearance hole through both.
  const fs = [...block("P1", 40, 40, 10, [-20, -20, 0]), ...block("P2", 40, 40, 10, [-20, -20, 10]), bolt({ hole: "normal", grip: 20, modelled: false })];
  const before = 40 * 40 * 10;
  const r = await after(fs, "P2");
  check("holes: through both plates", !r.err && Math.abs(volume(bodies().get("P1")) - (before - Math.PI * 4.5 * 4.5 * 10)) < 0.5 && Math.abs(volume(r.body) - (before - Math.PI * 4.5 * 4.5 * 10)) < 0.5, [r.errors, volume(bodies().get("P1")), volume(r.body)]);
}
{
  const fs = [...block("P1", 40, 40, 10, [-20, -20, 0]), ...block("P2", 40, 40, 10, [-20, -20, 10]), bolt({ head: "socket", hole: "close", sunk: true, nut: "none", grip: 20, modelled: false })];
  const r = await after(fs, "P2");
  const lost = 40 * 40 * 10 - volume(r.body);
  check("sunk socket head: the counterbore in the top plate", !r.err && lost > Math.PI * 4.2 * 4.2 * 10 + 50, [r.errors, lost]);
  const bb = bodies().get("B")!.boundingBox.bounds;
  check("…the head flush with the top", Math.abs(bb[1][2] - 20) < 1e-6, bb);
}
{
  const fs = [...block("P1", 40, 40, 10, [-20, -20, 0]), ...block("P2", 40, 40, 10, [-20, -20, 10]), bolt({ head: "countersunk", hole: "normal", nut: "none", grip: 10, length: 18, modelled: false })];
  const r = await after(fs, "P2");
  check("countersunk: the cone in the top plate, its top flush", !r.err && Math.abs(bodies().get("B")!.boundingBox.bounds[1][2] - 20) < 1e-6, r.errors);
}
{
  const t = Date.now();
  const fs = [...block("P1", 30, 30, 10, [-15, -15, 0]), ...block("P2", 30, 30, 10, [-15, -15, 10]), bolt({ size: "M6", hole: "tapped", grip: 10, length: 16, nut: "none", modelled: true })];
  const r = await after(fs, "P1");
  check(`tapped, modelled: the bottom plate threaded, the bolt threaded (${Date.now() - t} ms)`, !r.err && r.body!.faces.length > 8 && !r.r.errors.length, r.errors);
}
{
  const t = Date.now();
  const r = await after([bolt({ size: "M5", length: 16, grip: 6, modelled: true, play: 0.3 }, XY)], "B");
  const nut = bodies().get("B:2");
  check(`modelled M5×16, nut with play: both threaded (${Date.now() - t} ms)`, !r.err && (r.body?.faces.length ?? 0) > 6 && (nut?.faces.length ?? 0) > 10, r.errors);
}
for (const head of ["button", "flange", "grub", "rod"] as const) {
  const r = await after([bolt({ head, modelled: false, nut: head === "grub" ? "none" : "lock", length: 30 }, XY)], "B");
  check(`${head} head (and a lock nut): made`, !r.err && volume(r.body) > 0, r.errors);
}
{
  const r = await after([bolt({ series: "UNC", size: "1/4-20 UNC", nut: "square", modelled: true, length: 20, grip: 8 }, XY)], "B");
  check("1/4-20 UNC with a square nut, modelled", !r.err && volume(r.body) > 0 && bodies().has("B:2"), r.errors);
}
{
  // A plate with four M8 clearance holes on a 50 square (a pattern's) and one smaller hole: a bolt in one of the four,
  // "in every hole like this one" - four bolts, four nuts, none in the small hole; the plate's holes not touched.
  const holes = sketch("H-s", XYat(10), [circle("h1", 25, 25, 4.5), circle("h2", -25, 25, 4.5), circle("h3", -25, -25, 4.5), circle("h4", 25, -25, 4.5), circle("h5", 0, 0, 2)]);
  const fs = [...block("P", 80, 80, 10, [-40, -40, 0]), holes, extrude("Hc", holes, -10, "cut", { target: "P" })];
  const plate = volume((await after(fs, "P")).body);
  const r = await after([...fs, bolt({ allHoles: true, grip: 10, length: 20 } as never, { origin: [25, 25, 10], xDir: [1, 0, 0], normal: [0, 0, 1] })], "P");
  const b = bodies();
  const bolts = [...b.keys()].filter((k) => /^B(:p\d)?$/.test(k));
  const nuts = [...b.keys()].filter((k) => /^B(:p\d)?:2$/.test(k));
  check("every hole: four bolts and four nuts", !r.err && bolts.length === 4 && nuts.length === 4, [r.errors, [...b.keys()]]);
  const centres = bolts.map((k) => b.get(k)!.boundingBox.center.map((v: number) => Math.round(v)).slice(0, 2).join(",")).sort();
  check("…standing in the four holes", JSON.stringify(centres) === JSON.stringify(["-25,-25", "-25,25", "25,-25", "25,25"]), centres);
  check("…the plate as it was (no holes of their own)", Math.abs(volume(r.body) - plate) < 1e-6, [volume(r.body), plate]);
  check("…noted", (r.r.notes ?? []).some((n) => n.message.startsWith("4 bolts")), r.r.notes);
  const one = await after([...fs, bolt({ grip: 10, length: 20 } as never, { origin: [25, 25, 10], xDir: [1, 0, 0], normal: [0, 0, 1] })], "P");
  check("without it: one bolt", !one.err && ![...bodies().keys()].some((k) => k.includes(":p")));
}

done();
