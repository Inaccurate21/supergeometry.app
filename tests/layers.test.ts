// Print Check from the layers (L106): thin parts of each layer's section, islands printed onto air.
import { layerCheck, distanceTo } from "../src/production/layers";
import { check, done } from "./kit";

/** A box mesh (12 triangles, outward). */
function box(lo: number[], hi: number[]) {
  const p: number[] = [];
  for (let i = 0; i < 8; i++) p.push(i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]);
  const f = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  const idx: number[] = [];
  for (const [a, b, c, d] of f) idx.push(a, b, c, a, c, d);
  return { positions: p, indices: idx };
}
/** Meshes put together (each its own closed skin). */
function join(...ms: { positions: number[]; indices: number[] }[]) {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const m of ms) {
    const base = positions.length / 3;
    positions.push(...m.positions);
    indices.push(...m.indices.map((i) => i + base));
  }
  return { positions, indices };
}

// The distance itself: a single seed, distances squared in cells.
{
  const seed = new Uint8Array(25);
  seed[12] = 1;
  const d = distanceTo(seed, 5, 5);
  check(`distance: corner ${d[0]} (8), edge middle ${d[2]} (4), next to it ${d[13]} (1)`, d[0] === 8 && d[2] === 4 && d[13] === 1);
}

// A 20 mm cube: nothing thin (its square corners are not walls), no islands.
{
  const r = layerCheck(box([0, 0, 0], [20, 20, 20]), { wall: 0.8 });
  check(`cube: thinnest ${r.thinnest}, thin area ${r.thinArea}, islands ${r.islands.length}, ${r.layers} layers, cell ${r.cell.toFixed(3)}`, r.thinnest === null && r.thinArea === 0 && r.islands.length === 0 && r.layers > 50);
}

// A wall 0.5 mm thick standing up, 0.8 asked: thin, about 0.5 wide, both big faces marked.
{
  const r = layerCheck(box([0, 0, 0], [20, 0.5, 20]), { wall: 0.8 });
  check(`0.5 mm wall: thinnest ${r.thinnest?.toFixed(2)}, marked ${Math.round(r.thinArea)} mm² of 820`, r.thinnest !== null && Math.abs(r.thinnest - 0.5) < 0.2 && r.thinArea > 790);
}

// 1.2 mm wall: fine. Just under (0.75) and just over (0.9) the 0.8 asked.
{
  const ok = layerCheck(box([0, 0, 0], [20, 1.2, 20]), { wall: 0.8 });
  const under = layerCheck(box([0, 0, 0], [20, 0.75, 20]), { wall: 0.8 });
  const over = layerCheck(box([0, 0, 0], [20, 0.9, 20]), { wall: 0.8 });
  check(`1.2 mm wall fine (${ok.thinnest}); 0.75 thin (${under.thinnest?.toFixed(2)}); 0.9 fine (${over.thinnest})`, ok.thinnest === null && under.thinnest !== null && over.thinnest === null);
}

// A block with a 0.4 mm fin standing on it: only the fin's triangles marked.
{
  const block = box([0, 0, 0], [20, 20, 10]);
  const fin = box([5, 9.8, 10], [15, 10.2, 18]);
  const r = layerCheck(join(block, fin), { wall: 0.8 });
  const blockMarked = [...r.marks.slice(0, 12)].some(Boolean);
  const finMarked = [...r.marks.slice(12)].filter(Boolean).length;
  check(`fin on a block: thinnest ${r.thinnest?.toFixed(2)}, fin triangles marked ${finMarked}/12, block marked ${blockMarked}`, r.thinnest !== null && r.thinnest < 0.6 && finMarked >= 4 && !blockMarked && r.islands.length === 0);
}

// A block, and another floating 5 mm over it: one island, where the floating one starts.
{
  const r = layerCheck(join(box([0, 0, 0], [20, 20, 5]), box([5, 5, 10], [15, 15, 15])), { wall: 0.8 });
  const i = r.islands[0];
  check(`floating block: ${r.islands.length} island at Z ${i?.z.toFixed(2)}, ${Math.round(i?.area ?? 0)} mm² round (${i?.at.map((v) => v.toFixed(1))})`, r.islands.length === 1 && Math.abs(i.z - 10) < 0.3 && Math.abs(i.area - 100) < 10 && Math.abs(i.at[0] - 10) < 0.5 && Math.abs(i.at[1] - 10) < 0.5);
}

// A cube hanging off a column (a Γ: the arm reaches out from the column's top) is held: no island.
{
  const col = box([0, 0, 0], [5, 5, 20]);
  const arm = box([5, 0, 15], [20, 5, 20]);
  const r = layerCheck(join(col, arm), { wall: 0.8 });
  check(`Γ: the arm grows out of the column - islands ${r.islands.length}`, r.islands.length === 0);
}

// Many layers asked of a tall part: spaced out to the most allowed.
{
  const r = layerCheck(box([0, 0, 0], [10, 10, 200]), { wall: 0.8, layer: 0.2, most: 50 });
  check(`tall part: ${r.layers} layers ${r.step} mm apart`, r.layers === 50 && Math.abs(r.step - 4) < 1e-9);
}

// One body: a column, an arm out from its top, a tab hanging under the arm's end - the tab's foot starts in mid-air.
{
  const col = box([0, 0, 0], [10, 10, 20]);
  const arm = box([10, 0, 16], [20, 10, 20]);
  const tab = box([16, 0, 10], [20, 10, 16]);
  const r = layerCheck(join(col, arm, tab), { wall: 0.8 });
  const i = r.islands[0];
  check(`hanging tab: ${r.islands.length} island at Z ${i?.z.toFixed(2)} round x ${i?.at[0].toFixed(1)}`, r.islands.length === 1 && Math.abs(i.z - 10) < 0.3 && Math.abs(i.at[0] - 18) < 0.5);
}

// A part too big for a grid a wall is 8 cells across (26.12): a 300 mm block (its grid 600 cells: half a millimetre a
// cell) with a 0.4 mm fin and a 0.9 mm one on it, 0.8 asked. The thin piece is looked at again on a 0.1 mm grid round
// it: its width to a tenth of a millimetre; the 0.9 fin, which the coarse grid cannot tell from thin, is not.
{
  const block = box([0, 0, 0], [300, 300, 4]);
  const thinFin = box([50, 99.8, 4], [150, 100.2, 8]);
  const okFin = box([50, 199.55, 4], [150, 200.45, 8]);
  const t0 = Date.now();
  const r = layerCheck(join(block, thinFin, okFin), { wall: 0.8, layer: 0.5 });
  const thinMarked = [...r.marks.slice(12, 24)].filter(Boolean).length;
  const okMarked = [...r.marks.slice(24)].filter(Boolean).length;
  check(`300 mm block, coarse grid ${r.cell.toFixed(2)} mm: the 0.4 fin ${r.thinnest?.toFixed(2)} wide (within 0.1), its faces marked (${thinMarked}); the 0.9 fin not (${okMarked}) - ${Date.now() - t0} ms`, r.cell > 0.4 && r.thinnest !== null && Math.abs(r.thinnest - 0.4) < 0.1 && thinMarked >= 4 && okMarked === 0);
}

done();
