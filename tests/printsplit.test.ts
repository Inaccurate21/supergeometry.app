// Split for printing with pins; flat outlines to cut.
import { query } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";
import { measureVolume } from "replicad";
import { after, block, bodies, check, done, near, sketch, XY, circle, extrude } from "./kit";

// A 100 × 30 × 20 block split at x = 50 with two Ø5 pins 8 deep (clearance 0.2).
const base = block("b", 100, 30, 20);
const split: Feature = { id: "s", name: "Split", type: "printSplit", body: "b", plane: { origin: [50, 0, 0], normal: [1, 0, 0], xDir: [0, 1, 0] }, pins: 2, pinDiameter: 5, pinDepth: 8, clearance: 0.2, pinBodies: true } as Feature;
const { err, r } = await after([...base, split]);
check("built", !err, err);
const all = bodies();
const vol = (id: string) => Math.abs(measureVolume(all.get(id)! as never));
check("two parts and two pins", all.has("b") && all.has("s") && all.has("s:2") && all.has("s:3"), [...all.keys()].join());
const hole = Math.PI * 2.6 ** 2 * 8;
check("each part half the block less two holes", near(vol("b"), 30000 - 2 * hole, 1) && near(vol("s"), 30000 - 2 * hole, 1), `${vol("b")} ${vol("s")}`);
check("a pin Ø5 × 15.4", near(vol("s:2"), Math.PI * 2.5 ** 2 * 15.4, 0.5), `${vol("s:2")}`);
check("no errors noted", !r.notes?.length, JSON.stringify(r.notes));
// No pins: just the two halves.
const { err: e2 } = await after([...base, { ...split, pins: 0 } as Feature]);
check("no pins: still split", !e2 && bodies().has("s") && !bodies().has("s:2"));
// A plane missing the body.
const { err: e3 } = await after([...base, { ...split, plane: { origin: [500, 0, 0], normal: [1, 0, 0], xDir: [0, 1, 0] } } as Feature]);
check("a plane off the body: an error", /does not cut/.test(e3 ?? ""), e3);

// Flat outlines: a plate 80 × 40 × 3 with a Ø10 hole.
const hs = sketch("h-s", XY(3), [circle("h-c", 20, 20, 5)]);
const fs = [...block("p", 80, 40, 3), hs, extrude("h", hs, -3, "cut")];
await after(fs);
const got = (await query(fs, "faceLoops", { bodies: ["p"] })) as { loops: [number, number][][]; thickness: number }[];
check("one part, two loops (outline and hole)", got.length === 1 && got[0].loops.length === 2, JSON.stringify(got.map((g) => g.loops.length)));
check("thickness 3", near(got[0].thickness, 3, 1e-6), `${got[0].thickness}`);
done();
