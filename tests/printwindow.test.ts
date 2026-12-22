// Run: npx tsx tests/printwindow.test.ts [folder] - what Print / Share says of how the parts fit, and what the 3MF
// carries for the slicer: each part turned the best way up and laid out beside the others, and the print settings
// for every object. Read back from the file and held to figures worked out by hand. (With a folder: the file is kept.)
import { writeFileSync } from "node:fs";
const kept: Record<string, string> = {};
(globalThis as any).localStorage ??= { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => (kept[k] = v), removeItem: (k: string) => delete kept[k] };
const { after, check, circle, cylinder, done, extrude, near, rect, sketch, XY } = await import("./kit");
const { bodyFits, exportBodies } = await import("../src/kernel/engine");
const { exportThreeMF } = await import("../src/io/threemf");
const { unzip, read3mf } = await import("../src/io/formats");
const { bestPose, laidOut } = await import("../src/doc/printPose");
const { fitLines, poseLines, printOptions, typedSetting } = await import("../src/ui/printWords");
const { settings } = await import("../src/settings");
import type { Feature } from "../src/doc/types";

// A table on its foot, and a peg in a hole of its top.
const s = sketch("s", XY(), [rect("a", -5, -5, 5, 5)]);
const t = sketch("t", XY(20), [rect("b", -20, -20, 20, 20)]);
const h = sketch("h", XY(24), [circle("c", 12, 12, 3.05)]);
const fs: Feature[] = [s, extrude("table", s, 20), t, extrude("top", t, 4, "join", { target: "table" }), h, extrude("hole", h, -4, "cut", { target: "table" }), ...cylinder("peg", 3, 10, 12, 12, 20)];
const { r, errors } = await after(fs);
check("(it builds)", !errors.length, errors);
const name = (id: string) => ({ table: "Table", peg: "Peg" })[id] ?? id;
{
  const lines = fitLines(await bodyFits(fs), name);
  check("0.1 of room: too tight on a usual printer, said with what to leave", lines[0].text === "Table and Peg (⌀6 mm, 0.1 mm of room): goes in snugly on a well set printer, needs force on a usual one, does not go in on a rough one. To slide, leave about 0.3 mm; to hold, 0.2 mm." && !lines[0].ok, lines);
  check("and that it is a rule of thumb", lines[lines.length - 1].text.includes("test piece"), lines);
  const two = fitLines({ left: 0, boxes: [], pairs: [{ a: "table", b: "peg", shared: 12.5, gap: 0, fits: [] }] }, name);
  check("run into each other: said, with how much", /^Table and Peg run into each other \(12\.5/.test(two[0].text), two);
  check("parts that only touch: nothing said", !fitLines({ left: 0, boxes: [], pairs: [{ a: "a", b: "b", shared: 0, gap: 0, fits: [] }] }, name).length);
}
{
  const l = poseLines(r.bodies, 45, name);
  check("the table: upside down, no support", l[0] === "Table prints better upside down: it needs no support (Lay the parts out, below, turns it in the 3MF).", l);
}
{
  settings.set("printWallLoops", 4);
  settings.set("printInfillPct", 0);
  const o = printOptions();
  check("walls 4, infill 0 kept, the rest the slicer's own", JSON.stringify(o.print) === '{"walls":4,"infill":0}', o);
  check("typed: 40 %, 0,2, nothing, a word", [typedSetting("40 %", 0, 100, -1), typedSetting("0,2", 0.04, 1, 0), typedSetting("", 1, 20, 0), typedSetting("x", 1, 20, 0)].join() === "40,0.2,0,");
}
const fine = JSON.parse(await (await exportBodies(fs, "mesh")).text()) as { id: string; positions: number[]; indices: number[] }[];
const parts = fine.map((m) => ({ name: name(m.id), positions: new Float32Array(m.positions), indices: new Uint32Array(m.indices), color: "#3d8bff" }));
const place = laidOut(parts.map((m) => ({ mesh: m, turn: bestPose(m, 45)!.best.turn })));
const file = new Uint8Array(await (await exportThreeMF(parts, "Test", new Blob(["x"]), { place, print: { walls: 4, infill: 15, layer: 0.2, support: false } })).arrayBuffer());
if (process.argv[2]) writeFileSync(`${process.argv[2]}/laid.3mf`, file);
{
  const files = await unzip(file);
  const cfg = new TextDecoder().decode(files.get("Metadata/model_settings.config"));
  check("each object with its settings", ["layer_height", "wall_loops", "sparse_infill_density", "enable_support"].every((k) => cfg.split(`key="${k}"`).length === 3) && cfg.includes('value="15%"') && cfg.includes('<object id="3">'), cfg.slice(0, 400));
  // Read back without the exact model in it: the triangles as they lie on the bed.
  const { zip } = await import("../src/io/threemf");
  files.delete("Attachments/model.step");
  const back = await read3mf(new Uint8Array(await (await zip([...files].map(([n, data]) => ({ name: n, data })))).arrayBuffer()));
  const d = new DataView(back.bytes.buffer, back.bytes.byteOffset);
  const n = d.getUint32(80, true);
  let down = 0, low = Infinity, high = -Infinity, vol = 0;
  for (let i = 0; i < n; i++) {
    const p = [0, 1, 2].map((v) => [0, 1, 2].map((a) => d.getFloat32(84 + 50 * i + 12 + 12 * v + 4 * a, true)));
    const [u, w] = [1, 2].map((k) => p[k].map((x, a) => x - p[0][a]));
    const c = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    vol += (c[0] * p[0][0] + c[1] * p[0][1] + c[2] * p[0][2]) / 6;
    for (const q of p) ((low = Math.min(low, q[2])), (high = Math.max(high, q[2])));
    if (p.every((q) => Math.abs(q[2]) < 1e-3)) down += Math.hypot(...c) / 2;
  }
  const want = 1600 - Math.PI * 3.05 ** 2 + Math.PI * 9;
  check("in the file: the table on its top, the peg beside it, all on the bed and the right way out", near(low, 0, 1e-3) && near(high, 24, 1e-3) && near(down, want, 1) && near(vol, 100 * 20 + (1600 - Math.PI * 3.05 ** 2) * 4 + Math.PI * 90, 3), [low, high, down, want, vol]);
  const plain = await unzip(new Uint8Array(await (await exportThreeMF(parts, "Test", new Blob(["x"]))).arrayBuffer()));
  check("asked for nothing: the file as it always was", !plain.has("Metadata/model_settings.config") && !new TextDecoder().decode(plain.get("3D/3dmodel.model")).includes("transform="));
}
done();
