// Run: npx tsx tests/printBeds.test.ts
// Print beds (src/production/printBeds.ts): bodies laid out on beds - none overlapping, all inside the bed with the
// gap kept, those that do not fit onto the next bed, a body too big left out; turned 90 or 45 degrees only when
// allowed and when it takes less room; a body's mesh moved where its spot says. Filament slots: each colour its
// number, as set by hand or the next free one; written into the 3MF's two settings files.
import { unzipSync, strFromU8 } from "fflate";
import { check, done } from "./kit";
import { cleanBeds, cleanSlots, cleanSupportMarks, downTurn, footprintOf, packBeds, placeMesh, placedOutline, slotsFor, turnedBox, turnsOf, type Footprint, type Spot } from "../src/production/printBeds";
import { exportThreeMF } from "../src/io/threemf";

const rect = (id: string, w: number, d: number, h = 10): Footprint => ({ id, points: [[0, 0], [w, 0], [w, d], [0, d]], height: h });
const boxOf = (f: Footprint, s: Spot) => {
  const p = placedOutline(f.points, s);
  const xs = p.map((q) => q[0]);
  const ys = p.map((q) => q[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
};
const overlaps = (a: ReturnType<typeof boxOf>, b: ReturnType<typeof boxOf>, g: number) => a.x0 < b.x1 + g - 1e-6 && b.x0 < a.x1 + g - 1e-6 && a.y0 < b.y1 + g - 1e-6 && b.y0 < a.y1 + g - 1e-6;

{
  // Nine 60 × 60 squares on a 200 × 200 bed with 5 mm gaps: 3 a row fit (5+60+5+60+5+60+5 = 200) - all nine on one.
  const items = Array.from({ length: 9 }, (_, i) => rect(`s${i}`, 60, 60));
  const r = packBeds(items, [200, 200, 100], [0], 5);
  check("nine 60 mm squares on a 200 mm bed, 5 mm gaps: one bed", r.beds.length === 1 && Object.keys(r.beds[0]).length === 9, JSON.stringify(r.beds.map((b) => Object.keys(b).length)));
  const boxes = items.map((f) => boxOf(f, r.beds[0][f.id]));
  check("…none overlapping, the gap kept", boxes.every((a, i) => boxes.every((b, j) => i === j || !overlaps(a, b, 5))));
  check("…all inside the bed, 5 mm from its edges", boxes.every((b) => b.x0 >= 5 - 1e-6 && b.y0 >= 5 - 1e-6 && b.x1 <= 195 + 1e-6 && b.y1 <= 195 + 1e-6), JSON.stringify(boxes));
}
{
  // Ten of them: the tenth onto a second bed.
  const items = Array.from({ length: 10 }, (_, i) => rect(`s${i}`, 60, 60));
  const r = packBeds(items, [200, 200, 100], [0], 5);
  check("ten: nine and one, on two beds", r.beds.length === 2 && Object.keys(r.beds[0]).length === 9 && Object.keys(r.beds[1]).length === 1);
}
{
  // Too wide, too tall: left out, said.
  const r = packBeds([rect("wide", 300, 10), rect("tall", 10, 10, 500), rect("ok", 10, 10)], [200, 200, 250], [0, 90], 5);
  check("too wide and too tall left out, the rest laid", r.tooBig.sort().join() === "tall,wide" && r.beds.length === 1 && "ok" in r.beds[0], JSON.stringify(r));
}
{
  // A 180 × 20 bar on a 100 × 200 bed: only turned 90 does it fit.
  const no = packBeds([rect("bar", 180, 20)], [100, 200, 100], turnsOf("0"), 5);
  const yes = packBeds([rect("bar", 180, 20)], [100, 200, 100], turnsOf("90"), 5);
  check("a bar longer than the bed is wide: left out with no turning…", no.tooBig[0] === "bar");
  check("…laid turned 90 when turning is allowed", yes.beds[0]?.bar && Math.abs(Math.abs(yes.beds[0].bar.turn) - 90) < 1e-9, JSON.stringify(yes));
}
{
  // A 150 × 10 bar on a 120 × 120 bed: only at 45 degrees (its diagonal 169 > 110, but turned 45 its box is ~113 × 113).
  const at90 = packBeds([rect("bar", 150, 10)], [120, 120, 100], turnsOf("90"), 2);
  const at45 = packBeds([rect("bar", 150, 10)], [120, 120, 100], turnsOf("45"), 2);
  const b = turnedBox(rect("bar", 150, 10).points, 45);
  check("a bar that fits only across the bed: not at 0 or 90…", at90.tooBig[0] === "bar");
  check("…laid at 45 degrees when that is allowed", at45.beds[0]?.bar && Math.abs(Math.abs(at45.beds[0].bar.turn) - 45) < 1e-9 && b.w < 116, JSON.stringify([at45, b]));
}
{
  // A mesh moved where its spot says: turned 90, its box's corner at (20, 30), standing on Z 0.
  const pos = new Float32Array([-5, -5, 7, 15, -5, 7, 15, 5, 7, -5, 5, 12]);
  const out = placeMesh(pos, { x: 20, y: 30, turn: 90 });
  const xs = [out[0], out[3], out[6], out[9]];
  const ys = [out[1], out[4], out[7], out[10]];
  const zs = [out[2], out[5], out[8], out[11]];
  check("a mesh moved to its spot: corner at 20, 30", Math.abs(Math.min(...xs) - 20) < 1e-5 && Math.abs(Math.min(...ys) - 30) < 1e-5, JSON.stringify([...out]));
  check("…turned (20 × 10 became 10 × 20)", Math.abs(Math.max(...xs) - 30) < 1e-5 && Math.abs(Math.max(...ys) - 50) < 1e-5);
  check("…standing on Z 0", Math.abs(Math.min(...zs)) < 1e-6 && Math.abs(Math.max(...zs) - 5) < 1e-6);
  const fp = footprintOf(pos);
  check("its outline from above: the four corners, 7 to 12 high", fp.points.length === 4 && fp.low === 7 && fp.high === 12);
}
{
  const m = slotsFor(["#ff0000", undefined, "#00ff00", "#ff0000"]);
  check("slots: in the order the colours come, the same colour the same slot", m.get("#ff0000") === 1 && m.get("none") === 2 && m.get("#00ff00") === 3, JSON.stringify([...m]));
  const n = slotsFor(["#ff0000", "#00ff00", "#0000ff"], { "#00ff00": 1 });
  check("one set by hand to 1: the others take the next free", n.get("#00ff00") === 1 && n.get("#ff0000") === 2 && n.get("#0000ff") === 3, JSON.stringify([...n]));
  check("slots from a file: not a colour or not a number dropped", JSON.stringify(cleanSlots({ "#ff0000": 2, red: 3, "#00ff00": 0, none: 4, "#0000ff": "5" })) === '{"#ff0000":2,"none":4}');
}
{
  const beds = cleanBeds([{ id: "b1", name: "Stół", size: [220, 220, 250], bodies: ["a", "a", "b", 3], spots: { a: { x: 5, y: 5, turn: 90 }, c: { x: 1, y: 1, turn: 0 }, b: { x: "1" } }, turns: "x", gap: -1 }, { size: [0, 1, 1] }, null]);
  check("a bed from a file: its bodies once, spots only of its bodies, sensible turns and gap; one with no size dropped", beds?.length === 1 && beds[0].bodies.join() === "a,b" && Object.keys(beds[0].spots).join() === "a" && beds[0].turns === "90" && beds[0].gap === 5, JSON.stringify(beds));
}
{
  // The 3MF: each body's slot in both settings files, with the run of its triangles.
  const tri = { positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]), indices: new Uint32Array([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]) };
  const blob = await exportThreeMF([{ name: "Red", ...tri, color: "#ff0000", slot: 2 }, { name: "Green", ...tri, color: "#00ff00", slot: 1 }], "T", new Blob(["x"]));
  const z = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const a = strFromU8(z["Metadata/Slic3r_PE_model.config"] ?? new Uint8Array());
  const b = strFromU8(z["Metadata/model_settings.config"] ?? new Uint8Array());
  check("3MF: the first settings file gives each object its extruder and its 4 triangles", /<object id="2"[^]*key="extruder" value="2"[^]*lastid="3"[^]*<object id="3"[^]*key="extruder" value="1"/.test(a), a);
  check("3MF: so does the second", /<object id="2">[^]*key="extruder" value="2"[^]*<object id="3">[^]*key="extruder" value="1"/.test(b), b);
  check("3MF: config files have their content type", /Extension="config"/.test(strFromU8(z["[Content_Types].xml"])));
  const plain = unzipSync(new Uint8Array(await (await exportThreeMF([{ name: "One", ...tri }], "T", new Blob(["x"]))).arrayBuffer()));
  check("3MF with no slots: no settings files", !plain["Metadata/Slic3r_PE_model.config"] && !plain["Metadata/model_settings.config"]);
}

{
  // Face to bed: the turn that points a face's normal straight down.
  const turned = (n: [number, number, number]) => {
    const t = downTurn(n);
    const a = (t.angle * Math.PI) / 180;
    const [x, y, z] = t.axis;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const d = x * n[0] + y * n[1] + z * n[2];
    // (Rodrigues: v cos a + (k × v) sin a + k (k·v)(1 − cos a).)
    return [n[0] * c + (y * n[2] - z * n[1]) * s + x * d * (1 - c), n[1] * c + (z * n[0] - x * n[2]) * s + y * d * (1 - c), n[2] * c + (x * n[1] - y * n[0]) * s + z * d * (1 - c)];
  };
  const down = (v: number[]) => Math.abs(v[0]) < 1e-9 && Math.abs(v[1]) < 1e-9 && Math.abs(v[2] + 1) < 1e-9;
  const cases: [number, number, number][] = [[1, 0, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 1, 1], [0.3, -0.2, -0.9]];
  check("face to bed: each face's normal turned straight down", cases.every((n) => down(turned([n[0] / Math.hypot(...n), n[1] / Math.hypot(...n), n[2] / Math.hypot(...n)]))), JSON.stringify(cases.map(turned)));
  check("…a face down already: no turn; one facing up: turned over", downTurn([0, 0, -1]).angle === 0 && Math.abs(downTurn([0, 0, 1]).angle - 180) < 1e-9);
  check("…a side face: a quarter turn", Math.abs(downTurn([1, 0, 0]).angle - 90) < 1e-9);
}
{
  const m = cleanSupportMarks([{ face: { body: "b", center: [0, 0, 0], normal: [0, 0, -1], area: 1 }, mark: "enforce" }, { face: { body: "b", center: [0, 0] }, mark: "block" }, { face: { body: "c", center: [1, 1, 1], normal: [1, 0, 0] }, mark: "paint" }]);
  check("support marks from a file: only whole faces with a known mark", m?.length === 1 && m[0].mark === "enforce", JSON.stringify(m));
}
{
  // The 3MF: painted triangles under both names, "4" supports here, "8" none; the namespace declared.
  const tri = { positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]), indices: new Uint32Array([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]) };
  const blob = await exportThreeMF([{ name: "P", ...tri, supports: new Uint8Array([1, 2, 0, 0]) }], "T", new Blob(["x"]));
  const z = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const model = strFromU8(z["3D/3dmodel.model"]);
  const tris = model.match(/<triangle [^>]*>/g) ?? [];
  check("3MF: the first triangle painted for supports, the second against, the rest not", /slic3rpe:custom_supports="4" paint_supports="4"/.test(tris[0]) && /slic3rpe:custom_supports="8" paint_supports="8"/.test(tris[1]) && !/supports/.test(tris[2] + tris[3]), tris.join("\n"));
  check("3MF: the painting's namespace declared on the model", /xmlns:slic3rpe="http:\/\/schemas.slic3r.org\/3mf\/2017\/06"/.test(model));
}

done();
