// Simplify: rounds up to a size flattened back to sharp edges, holes up to a size filled; bigger ones left.
import { after, block, check, done, near, volume } from "./kit";
import { edgeRefs, faceRef } from "./grid";
import type { Feature } from "../src/doc/types";

const box = block("B", 40, 30, 10);
await after(box, "B");
// The four upright edges rounded 2.
const round = { id: "F", name: "F", type: "fillet", edges: edgeRefs("B", (m, d) => Math.abs(d[2]) > 0.9), radius: 2 } as Feature;
await after([...box, round], "B");
const top = faceRef("B", (n) => n[2] > 0.9);
const hole = (id: string, x: number, d: number) => ({ id, name: id, type: "hole", face: top, at: [x, 15, 10], diameter: d, through: true, depth: 10, head: "none", headDiameter: 0, headDepth: 0 }) as Feature;
const steps = [...box, round, hole("H1", 10, 4), hole("H2", 28, 12)];
const before = await after(steps, "B");
const full = 12000 - 4 * (4 - Math.PI) * 10 - Math.PI * 4 * 10 - Math.PI * 36 * 10;
check("the part: rounds and two holes", !before.err && near(volume(before.body), full, 0.01), { e: before.err, v: volume(before.body) });

const s = (fillets?: number, holes?: number) => ({ id: "S", name: "S", type: "simplify", body: "B", ...(fillets ? { fillets } : {}), ...(holes ? { holes } : {}) }) as Feature;
const a = await after([...steps, s(3, 5)], "B");
check("simplified (rounds to 3, holes to 5): the corners sharp, the 4 hole filled, the 12 left", !a.err && near(volume(a.body), 12000 - Math.PI * 36 * 10, 0.01), { e: a.err, v: volume(a.body), note: a.r.notes });
check("…it says what it did", !!a.r.notes?.some((n) => n.featureId === "S" && /1 hole filled, 4 rounds/.test(n.message)), a.r.notes);
const b = await after([...steps, s(undefined, 20)], "B");
check("holes only (to 20): both filled, the rounds kept", !b.err && near(volume(b.body), 12000 - 4 * (4 - Math.PI) * 10, 0.01), { e: b.err, v: volume(b.body) });
const c = await after([...steps, s(1)], "B");
check("rounds to 1 only: nothing that small, the part as it was", !c.err && near(volume(c.body), full, 0.01), { e: c.err, v: volume(c.body) });

// Small faces: a box with its four top edges chamfered 1 - each chamfer face 1.41 wide - taken off by area.
const cbox = block("C", 40, 30, 10);
await after(cbox, "C");
const cham = { id: "K", name: "K", type: "chamfer", edges: edgeRefs("C", (m, d) => Math.abs(d[2]) < 0.1 && m[2] > 9), radius: 1 } as Feature;
const chamfered = await after([...cbox, cham], "C");
check("chamfered", !chamfered.err && volume(chamfered.body) < 12000 - 1, { e: chamfered.err, v: volume(chamfered.body) });
const sf = (faces: number) => ({ id: "S2", name: "S2", type: "simplify", body: "C", smallFaces: faces }) as Feature;
const d = await after([...cbox, cham, sf(60)], "C");
check("chamfer faces (up to 60 mm²) taken off: the box whole again", !d.err && near(volume(d.body), 12000, 0.01), { e: d.err, v: volume(d.body), note: d.r.notes });
check("…it says so", !!d.r.notes?.some((n) => n.featureId === "S2" && /4 small faces/.test(n.message)), d.r.notes);
const e = await after([...cbox, cham, sf(10)], "C");
check("too small a limit: the chamfers stay", !e.err && near(volume(e.body), volume(chamfered.body), 0.001), { e: e.err, v: volume(e.body) });
done();
