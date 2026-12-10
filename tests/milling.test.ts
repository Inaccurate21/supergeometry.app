// 2.5D milling: depths a step apart, a pocket cleared keeping off its walls and islands, the outline cut round,
// G-code from the stock's top down; and the part read from a body (a block with a pocket).
import { clearRegion, levels, millGcode, millMoves, type MillSetup } from "../src/production/milling";
import { after, block, check, done, extrude, rect, sketch, XY } from "./kit";
import { query } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";

check("depths a step apart, the floor last", JSON.stringify(levels(10, 7.5, 1)) === JSON.stringify([9, 8, 7.5]), levels(10, 7.5, 1));
const sq = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
{
  const plan = clearRegion([sq(0, 0, 40, 20)], 3, 2.7)!;
  const xs = plan.runs.flat().map((p) => p[0]);
  const ys = plan.runs.flat().map((p) => p[1]);
  check("pocket: the tool's middle stays 3 off the walls", Math.min(...xs) >= 3 - 1e-6 && Math.max(...xs) <= 37 + 1e-6 && Math.min(...ys) >= 3 - 1e-6 && Math.max(...ys) <= 17 + 1e-6);
  check("…and reaches across it", Math.min(...xs) < 3.01 && Math.max(...xs) > 36.99 && Math.max(...ys) > 16.99, [Math.min(...ys), Math.max(...ys)]);
  const island = clearRegion([sq(0, 0, 40, 20), sq(15, 5, 25, 15)], 3, 2.7)!;
  // (No run at a height beside the island - 2 to 18 - may reach into 12 to 28 across: 3 off its sides.)
  const hit = island.runs.some((r) => r[0][1] > 2 + 1e-6 && r[0][1] < 18 - 1e-6 && Math.max(r[0][0], r[1][0]) > 12 + 1e-6 && Math.min(r[0][0], r[1][0]) < 28 - 1e-6);
  check("an island is kept off (runs stop 3 short of it)", !hit, island.runs.length);
  check("a pocket narrower than the tool: none", clearRegion([sq(0, 0, 4, 40)], 3, 2) === null);
}
const s: MillSetup = { tool: 6, stepDown: 2, stepOver: 0.45, feed: 800, plunge: 200, rpm: 12000, safe: 5, outline: true };
{
  // A 60×40×10 block with a 30×20 pocket 5 deep: read it from the body.
  const sk = sketch("S", XY(10), [rect("r", 15, 10, 45, 30)]);
  const fs: Feature[] = [...block("B", 60, 40, 10), sk, extrude("P", sk, -5, "cut", { target: "B" })];
  const r = await after(fs, "B");
  check("block with a pocket builds", !r.err, r.err);
  const part = (await query(fs, "millPart", { body: "B" })) as { top: number; bottom: number; floors: { z: number; loops: [number, number][][] }[]; outline: [number, number][][]; other: number };
  check("read: top 10, bottom 0, one floor at 5, an outline, all 2.5D", part.top === 10 && part.bottom === 0 && part.floors.length === 1 && Math.abs(part.floors[0].z - 5) < 1e-6 && part.outline.length === 1 && part.other === 0, { ...part, floors: part.floors.map((f) => f.z) });
  const { moves, skipped } = millMoves(part, s);
  const depthsUsed = [...new Set(moves.filter((m) => m.kind !== "outline").map((m) => m.z))];
  check("pocket in 3 passes (8, 6, 5), outline down through", skipped === 0 && JSON.stringify(depthsUsed) === JSON.stringify([8, 6, 5]) && Math.min(...moves.filter((m) => m.kind === "outline").map((m) => m.z)) < 0, depthsUsed);
  const g = millGcode(moves, part, s);
  const zs = [...g.matchAll(/G1 Z(-?[\d.]+)/g)].map((m) => Number(m[1]));
  check("G-code: Z from the top (0) down, never below the bottom plus 0.3", Math.max(...zs) <= 0 && Math.min(...zs) >= -10.3 - 1e-9 && g.includes("M3 S12000") && g.trim().endsWith("M2"), [Math.min(...zs), Math.max(...zs)]);
}
done();
