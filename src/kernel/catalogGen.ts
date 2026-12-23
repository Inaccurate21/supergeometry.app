// Catalogue parts (L116): slotted aluminium profiles (the 20, 30 and 40 mm series, one or two cells wide) and
// pneumatic cylinders to ISO 15552 (bores 32-100, a square tube) and ISO 6432 (the round mini ones, bores 8-25: the
// rod, its thread and the nose's mounting thread as the standard has them; the tube and the lengths the usual ones). The sizes are the series' common ones (the profile's slot and
// centre bore; the cylinder's square tube, rod, thread, length without stroke, rod end and the tie-rod hole square);
// the shape is simplified: what a frame or a machine is laid out with. Here only the outlines and sizes; the engine
// makes the solids. Our own.

import type { Vec2 } from "../doc/types";

export interface SlotSeries {
  /** The cell's side (mm). */
  cell: number;
  /** The slot's opening, the lip's thickness (the opening's depth), the slot's width and depth inside. */
  open: number;
  lip: number;
  inner: number;
  depth: number;
  /** The centre bore (tapped for an end screw). */
  bore: number;
  /** Mass per metre of one cell (kg/m), for the parts list. */
  kgm: number;
}

export const SLOT_SERIES: Record<string, SlotSeries> = {
  "20": { cell: 20, open: 6.2, lip: 1.8, inner: 11, depth: 6.1, bore: 4.2, kgm: 0.5 },
  "30": { cell: 30, open: 8.2, lip: 2.2, inner: 16.5, depth: 9, bore: 6.8, kgm: 0.9 },
  "40": { cell: 40, open: 8.2, lip: 4.3, inner: 20, depth: 12.2, bore: 8.5, kgm: 1.5 },
};

/** The profiles offered: series and cells (2040: the 20 series, 1 × 2 cells). */
export const PROFILES = ["2020", "2040", "2060", "2080", "3030", "3060", "4040", "4080"];

export function profileSize(name: string): { series: SlotSeries; nx: number; ny: number } {
  const s = SLOT_SERIES[name.slice(0, 2)];
  if (!s || !PROFILES.includes(name)) throw new Error(`No profile ${name}`);
  const a = Number(name.slice(0, 2));
  const b = Number(name.slice(2));
  return { series: s, nx: 1, ny: Math.round(b / a) };
}

/**
 * The profile's outline: a rectangle of nx × ny cells, a T-slot in the middle of each cell's side round it (an
 * opening through the lip, widening inside), corners left square. Anticlockwise, about the profile's middle.
 */
export function slotOutline(name: string): { outer: Vec2[]; bores: Vec2[]; r: number } {
  const { series: s, nx, ny } = profileSize(name);
  const W = nx * s.cell;
  const H = ny * s.cell;
  const out: Vec2[] = [];
  // Walk round the sides; on each, a slot at each cell's middle. (A side from p to q, `inward` its inner normal.)
  const side = (p: Vec2, q: Vec2, cells: number) => {
    const dx = (q[0] - p[0]) / cells;
    const dy = (q[1] - p[1]) / cells;
    const L = Math.hypot(dx, dy);
    const ux = dx / L;
    const uy = dy / L;
    // Inwards: to the left of the way round (anticlockwise).
    const nx2 = -uy;
    const ny2 = ux;
    const at = (t: number, d: number): Vec2 => [p[0] + ux * t + nx2 * d, p[1] + uy * t + ny2 * d];
    out.push(p);
    for (let c = 0; c < cells; c++) {
      const m = (c + 0.5) * L;
      const o = s.open / 2;
      const i = s.inner / 2;
      out.push(at(m - o, 0), at(m - o, s.lip), at(m - i, s.lip), at(m - i * 0.55, s.depth), at(m + i * 0.55, s.depth), at(m + i, s.lip), at(m + o, s.lip), at(m + o, 0));
    }
  };
  const x = W / 2;
  const y = H / 2;
  side([-x, -y], [x, -y], nx);
  side([x, -y], [x, y], ny);
  side([x, y], [-x, y], nx);
  side([-x, y], [-x, -y], ny);
  const bores: Vec2[] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) bores.push([-x + (i + 0.5) * s.cell, -y + (j + 0.5) * s.cell]);
  return { outer: out, bores, r: s.bore / 2 };
}

/** The profile's cross-section area (mm²): the outline less its bores. */
export function slotArea(name: string): number {
  const { outer, bores, r } = slotOutline(name);
  let a = 0;
  for (let i = 0; i < outer.length; i++) {
    const p = outer[i];
    const q = outer[(i + 1) % outer.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2 - bores.length * Math.PI * r * r;
}

// ------------------------------------------------------------------------------------------------ cylinders

export interface CylinderSize {
  bore: number;
  /** The square tube's side. */
  tube: number;
  rod: number;
  thread: string;
  /** Length without stroke (cap to cap). */
  body: number;
  /** The rod's end past the front cap, retracted. */
  rodOut: number;
  /** The four tie-rod / mounting holes' square (centre to centre) and their thread. */
  holes: number;
  holeThread: string;
  /** Tap drill of that thread (for the holes made). */
  tap: number;
}

export const CYLINDERS: CylinderSize[] = [
  { bore: 32, tube: 45, rod: 12, thread: "M10×1.25", body: 94, rodOut: 26, holes: 32.5, holeThread: "M6", tap: 5 },
  { bore: 40, tube: 52, rod: 16, thread: "M12×1.25", body: 105, rodOut: 30, holes: 38, holeThread: "M6", tap: 5 },
  { bore: 50, tube: 65, rod: 20, thread: "M16×1.5", body: 106, rodOut: 37, holes: 46.5, holeThread: "M8", tap: 6.8 },
  { bore: 63, tube: 75, rod: 20, thread: "M16×1.5", body: 121, rodOut: 37, holes: 56.5, holeThread: "M8", tap: 6.8 },
  { bore: 80, tube: 95, rod: 25, thread: "M20×1.5", body: 128, rodOut: 46, holes: 72, holeThread: "M10", tap: 8.5 },
  { bore: 100, tube: 115, rod: 25, thread: "M20×1.5", body: 138, rodOut: 51, holes: 89, holeThread: "M10", tap: 8.5 },
];

/** The round mini cylinders (ISO 6432): `tube` the round tube's diameter, `holes` 0 (no tie rods), and the nose. */
export interface MiniCylinderSize extends CylinderSize {
  /** The nose at the front: its mounting thread's diameter and name, and how far it stands out of the front cap. */
  nose: number;
  noseThread: string;
  noseLength: number;
}

export const MINI_CYLINDERS: MiniCylinderSize[] = [
  { bore: 8, tube: 10, rod: 4, thread: "M4", body: 46, rodOut: 16, holes: 0, holeThread: "", tap: 0, nose: 12, noseThread: "M12×1.25", noseLength: 12 },
  { bore: 10, tube: 12, rod: 4, thread: "M4", body: 46, rodOut: 16, holes: 0, holeThread: "", tap: 0, nose: 12, noseThread: "M12×1.25", noseLength: 12 },
  { bore: 12, tube: 14, rod: 6, thread: "M6", body: 50, rodOut: 22, holes: 0, holeThread: "", tap: 0, nose: 16, noseThread: "M16×1.5", noseLength: 17 },
  { bore: 16, tube: 18, rod: 6, thread: "M6", body: 56, rodOut: 22, holes: 0, holeThread: "", tap: 0, nose: 16, noseThread: "M16×1.5", noseLength: 17 },
  { bore: 20, tube: 22, rod: 8, thread: "M8", body: 68, rodOut: 24, holes: 0, holeThread: "", tap: 0, nose: 22, noseThread: "M22×1.5", noseLength: 20 },
  { bore: 25, tube: 27, rod: 10, thread: "M10×1.25", body: 69, rodOut: 28, holes: 0, holeThread: "", tap: 0, nose: 22, noseThread: "M22×1.5", noseLength: 22 },
];

export type CylinderSeries = "15552" | "6432";

export function cylinderOf(bore: number, series: CylinderSeries = "15552"): CylinderSize {
  const list = series === "6432" ? MINI_CYLINDERS : CYLINDERS;
  const c = list.find((x) => x.bore === bore);
  if (!c) throw new Error(`No ISO ${series} cylinder of bore ${bore} (${list.map((x) => x.bore).join(", ")})`);
  return c;
}

export const isMini = (c: CylinderSize): c is MiniCylinderSize => "nose" in c;

/**
 * A cylinder laid out along Z from its back cap at 0: the tube (body + stroke long), the rod `out` of the stroke
 * pushed out (0 in, 1 all the way), and the force it gives at `bar` (pushing and pulling, N).
 */
export function cylinderPlan(bore: number, stroke: number, out: number, bar = 6, series: CylinderSeries = "15552"): { size: CylinderSize; tube: number; rodFrom: number; rodTo: number; push: number; pull: number } {
  const c = cylinderOf(bore, series);
  if (series === "6432" ? !(stroke > 0 && stroke <= 500) : !(stroke > 0 && stroke <= 2000)) throw new Error(series === "6432" ? "The stroke goes from 1 to 500 mm" : "The stroke goes from 1 to 2000 mm");
  if (!(out >= 0 && out <= 1)) throw new Error("How far out goes from 0 to 1");
  const tube = c.body + stroke;
  const p = bar * 0.1; // N/mm²
  const A = (Math.PI * c.bore * c.bore) / 4;
  const a = (Math.PI * c.rod * c.rod) / 4;
  // (A mini one's rod end is measured from its nose's face.)
  const front = isMini(c) ? tube + c.noseLength : tube;
  return { size: c, tube, rodFrom: tube - Math.min(15, c.body / 4), rodTo: front + c.rodOut + out * stroke, push: Math.round(A * p), pull: Math.round((A - a) * p) };
}
