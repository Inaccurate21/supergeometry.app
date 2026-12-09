// Frames: profiles along sketch lines, mitred / butted corners, every profile shape, the cut list.
import { after, check, done, line, near, poly, rect, sketch, volume, XY } from "./kit";
import { query } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";
import type { CutRow } from "../src/kernel/frame";

const frame = (id: string, sk: string, lines: string[], profile: Record<string, unknown>, corner = "mitre"): Feature => ({ id, name: id, type: "frame", sketch: sk, lines, profile: { shape: "square", w: 20, h: 20, t: 2, ...profile }, corner }) as Feature;
const tube = 20 * 20 - 16 * 16;

// A 200 × 100 rectangle of 20×20×2 tube, mitred.
{
  const sk = sketch("S", XY(), [rect("r", 0, 0, 200, 100)]);
  const fs = [sk, frame("F", "S", ["r"], {})];
  const r = await after(fs, "F");
  check("rectangle frame: four members", !r.err && ["F", "F:2", "F:3", "F:4"].every((id) => r.r.bodies?.some((b: any) => b.id === id) ?? true), r.err);
  // Mitred: each member's volume is its centre-line length × area (a mitre cut takes off what it adds).
  check("…the long member's volume: 200 × tube area", near(volume(r.body), 200 * tube, 0.5), volume(r.body));
  const cl = (await query(fs, "cutList", {})) as CutRow[];
  check("…cut list: 2 × 220 and 2 × 120, mitred 45° both ends", cl.length === 2 && cl[0].qty === 2 && near(cl[0].length, 220, 0.05) && near(cl[1].length, 120, 0.05) && cl.every((c) => near(c.ends[0], 45, 1e-6) && near(c.ends[1], 45, 1e-6)), cl);
  check("…named by profile", cl[0].profile === "Tube 20×20×2", cl[0].profile);
}

// Butted corners: the first runs on past the corner, the second stops at its side.
{
  const sk = sketch("S", XY(), [poly("p", [[0, 0], [100, 0], [100, 60]], false)]);
  const fs = [sk, frame("F", "S", ["p"], { t: 0 }, "butt")];
  const r = await after(fs, "F");
  const cl = (await query(fs, "cutList", {})) as CutRow[];
  check("butt: 110 runs on, 50 stops short, square ends", !r.err && cl.length === 2 && cl.some((c) => near(c.length, 110, 0.05)) && cl.some((c) => near(c.length, 50, 0.05)) && cl.every((c) => c.ends[0] === 0 && c.ends[1] === 0), r.err ?? cl);
  check("…solid bar named so", cl[0].profile === "Square bar 20", cl[0].profile);
}

// A 120° corner mitres at 30° off square.
{
  const sk = sketch("S", XY(), [line("a", [0, 0], [100, 0]), line("b", [100, 0], [100 + 50, 50 * Math.sqrt(3)])]);
  const fs = [sk, frame("F", "S", ["a", "b"], { shape: "round", w: 20, t: 2 })];
  const r = await after(fs, "F");
  const cl = (await query(fs, "cutList", {})) as CutRow[];
  check("120° corner, round tube: mitred 30° off square", !r.err && cl.length === 1 && cl[0].qty === 2 && near(cl[0].length, 100 + 10 * Math.tan(Math.PI / 6), 0.05) && cl.every((c) => near(c.ends[1], 30, 1e-6) && near(c.ends[0], 0, 1e-6)), r.err ?? cl);
  check("…round tube volume by centre line", near(volume(r.body), 100 * Math.PI * (100 - 64), 0.5), volume(r.body));
}

// Each profile shape builds, its area right.
{
  const shapes: [string, Record<string, unknown>, number][] = [
    ["flat", { shape: "flat", w: 30, h: 5 }, 150],
    ["rect", { shape: "rect", w: 40, h: 20, t: 2 }, 40 * 20 - 36 * 16],
    ["angle", { shape: "angle", w: 30, h: 30, t: 3 }, 30 * 3 + 27 * 3],
    ["channel", { shape: "channel", w: 25, h: 50, t: 4 }, 25 * 4 * 2 + (50 - 8) * 4],
    ["ibeam", { shape: "ibeam", w: 40, h: 60, t: 5 }, 40 * 5 * 2 + (60 - 10) * 5],
  ];
  for (const [name, p, area] of shapes) {
    const sk = sketch("S", XY(), [line("a", [0, 0], [100, 0])]);
    const r = await after([sk, frame("F", "S", ["a"], p)], "F");
    check(`${name}: area × length`, !r.err && near(volume(r.body), area * 100, 0.5), r.err ?? volume(r.body));
  }
  const sk = sketch("S", XY(), [line("a", [0, 0], [100, 0])]);
  const bad = await after([sk, frame("F", "S", ["a"], { shape: "angle", w: 10, h: 10, t: 12 })], "F");
  check("a wall too thick is refused", /wall/.test(bad.err ?? ""), bad.err);
  const none = await after([sk, frame("F", "S", ["zz"], {})], "F");
  check("no lines: refused", /straight lines/.test(none.err ?? ""), none.err);
}

done();
