// Run: npx tsx tests/paneljoints23.test.ts
//
// Panels (etap 23): joints across the cuts instead of a plain cut - dovetail tabs (a puzzle joint: the first piece's
// tabs go into the next, its material moved across) or holes for dowels drilled into both pieces; spaced one per
// ~300 mm along the cut, clear of its ends. A 3000 × 1000 × 18 panel on 2440 × 1220 sheets: two 1500 pieces.
import { after, block, bodies, check, done, health, near, volume } from "./kit";
import type { Feature } from "../src/doc/types";

const panels = (extra: object): Feature => ({ id: "P", name: "P", type: "bodyCut", body: "B", mode: "panels", sheetW: 2440, sheetH: 1220, equal: true, ...extra }) as unknown as Feature;
const board = block("B", 3000, 1000, 18);
const half = 1500 * 1000 * 18;
{
  const r = await after([...board, panels({})], "B");
  const v = ["B", "P:2"].map((id) => volume(bodies().get(id)));
  check("plain cut: two 1500 × 1000 × 18 pieces", !r.err && v.every((x) => near(x, half, 1e-6)), v);
}
{
  const r = await after([...board, panels({ joint: "dovetail", jointSize: 40 })], "B");
  const v = ["B", "P:2"].map((id) => volume(bodies().get(id)));
  // Three tabs (1000 / 300), each a trapezoid 40 at the neck, 60 at the head, 32 deep: 1600 mm² × 18 (and a hair:
  // the tab starts 0.01 before the cut, so it is a little wider at it).
  const tab = ((40 + 60) / 2) * 32 * 18;
  check("dovetail: built, three tabs moved from the second piece to the first", !r.err && near(v[0], half + 3 * tab, 10) && near(v[1], half - 3 * tab, 10), [r.err, v.map((x) => x - half)]);
  check("…nothing lost: the two together the whole board", near(v[0] + v[1], 2 * half, 1));
  check("…the first piece reaches 32 past the cut, the second still from it on", near(bodies().get("B")!.boundingBox.bounds[1][0], 1532, 0.05) && near(bodies().get("P:2")!.boundingBox.bounds[0][0], 1500, 0.05));
  check("…each piece one solid (the tabs joined, not loose)", ["B", "P:2"].every((id) => health(bodies().get(id) as never).solids === 1), ["B", "P:2"].map((id) => health(bodies().get(id) as never).solids));
  check("…its note says so", /3 dovetail tab\(s\)/.test(JSON.stringify(r.r.notes ?? r.r)), JSON.stringify(r.r.notes ?? "").slice(0, 300));
}
{
  const r = await after([...board, panels({ joint: "dowels", jointSize: 8 })], "B");
  const v = ["B", "P:2"].map((id) => volume(bodies().get(id)));
  // Three Ø8 dowels, 24 into each piece.
  const hole = Math.PI * 16 * 24;
  check("dowels: three Ø8 holes 24 deep into each piece", !r.err && v.every((x) => near(x, half - 3 * hole, 0.5)), [r.err, v.map((x) => half - x)]);
  check("…its note", /3 dowel\(s\) Ø8 across the cuts, 24 mm/.test(JSON.stringify(r.r.notes ?? r.r)), JSON.stringify(r.r.notes ?? "").slice(0, 300));
}
{
  // A 3000 × 2000 panel: the sheet turned, three 1000 × 2000 pieces - tabs across both cuts, seven each (2000 / 300).
  const r = await after([...block("B", 3000, 2000, 18), panels({ joint: "dovetail", jointSize: 40 })], "B");
  const ids = ["B", "P:2", "P:3"];
  const v = ids.map((id) => volume(bodies().get(id)));
  check("a 3000 × 2000 panel: three pieces, the whole board kept", !r.err && v.every((x) => x > 0) && near(v.reduce((a, b) => a + b, 0), 3000 * 2000 * 18, 2), [r.err, v]);
  check("…14 tabs across its two cuts", /14 dovetail tab/.test(JSON.stringify(r.r.notes ?? r.r)), JSON.stringify(r.r.notes ?? "").slice(0, 300));
}
done();
