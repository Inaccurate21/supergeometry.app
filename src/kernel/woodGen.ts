// A cabinet of boards (a carcass): two sides the full height, a bottom and a top between them, shelves evenly between,
// a back set in between the sides, a plinth board set back under the front, and doors laid over the front. Here only
// the boards' boxes in the cabinet's own coordinates (u across, its middle at 0; v from the front back; w up from the
// floor); the engine makes the solids. Our own.

export interface CabinetSpec {
  width: number;
  height: number;
  depth: number;
  /** The boards' thickness. */
  thick: number;
  /** The back's thickness (0: none). */
  back: number;
  /** The plinth's height (0: none: the bottom on the floor) and how far its board is set back. */
  plinth: number;
  toe: number;
  shelves: number;
  /** Doors over the front: 0, 1 or 2, with this gap round them. */
  doors: number;
  gap: number;
}

export interface Board {
  name: string;
  lo: [number, number, number];
  hi: [number, number, number];
}

export function cabinetFault(s: CabinetSpec): string | null {
  if (!(s.width > 0 && s.height > 0 && s.depth > 0)) return "The cabinet needs a width, a height and a depth";
  if (!(s.thick > 0) || 2 * s.thick >= s.width) return "The boards are too thick for the width";
  if (!(s.back >= 0) || s.back >= s.depth - 1) return "The back is too thick for the depth";
  if (!(s.plinth >= 0 && s.toe >= 0) || s.toe + s.thick > s.depth - s.back) return "The plinth is set back too far";
  if (s.plinth + 2 * s.thick >= s.height) return "The plinth leaves no room inside";
  if (!(s.shelves >= 0)) return "Shelves can't be less than 0";
  const room = s.height - s.plinth - 2 * s.thick - s.shelves * s.thick;
  if (room <= s.shelves + 1) return "The shelves don't fit: fewer of them, or a taller cabinet";
  if (![0, 1, 2].includes(s.doors)) return "0, 1 or 2 doors";
  if (!(s.gap >= 0) || (s.doors && 4 * s.gap >= s.width)) return "The gap round the doors is too wide";
  return null;
}

export function cabinetBoards(s: CabinetSpec): Board[] {
  const bad = cabinetFault(s);
  if (bad) throw new Error(bad);
  const { width: W, height: H, depth: D, thick: t, back: b, plinth: p } = s;
  const x0 = -W / 2;
  const x1 = W / 2;
  const inD = D - b;
  const out: Board[] = [
    { name: "Left side", lo: [x0, 0, 0], hi: [x0 + t, D, H] },
    { name: "Right side", lo: [x1 - t, 0, 0], hi: [x1, D, H] },
    { name: "Bottom panel", lo: [x0 + t, 0, p], hi: [x1 - t, inD, p + t] },
    { name: "Top panel", lo: [x0 + t, 0, H - t], hi: [x1 - t, inD, H] },
  ];
  // Shelves: the room between the bottom and the top shared out evenly.
  const z0 = p + t;
  const z1 = H - t;
  const step = (z1 - z0 - s.shelves * t) / (s.shelves + 1);
  for (let i = 0; i < s.shelves; i++) {
    const z = z0 + (i + 1) * step + i * t;
    out.push({ name: `Shelf ${i + 1}`, lo: [x0 + t, 0, z], hi: [x1 - t, inD, z + t] });
  }
  if (b > 0) out.push({ name: "Back panel", lo: [x0 + t, inD, p], hi: [x1 - t, D, H] });
  if (p > 0) out.push({ name: "Plinth", lo: [x0 + t, s.toe, 0], hi: [x1 - t, s.toe + t, p] });
  if (s.doors) {
    const g = s.gap;
    const each = (W - g * (s.doors + 1)) / s.doors;
    for (let i = 0; i < s.doors; i++) {
      const u = x0 + g + i * (each + g);
      out.push({ name: s.doors === 1 ? "Door" : i ? "Right door" : "Left door", lo: [u, -t, p + g], hi: [u + each, 0, H - g] });
    }
  }
  return out;
}

/** The boards as a cut list: alike sizes counted together, each longest side first (mm). */
export function cabinetCutList(boards: Board[]): { size: [number, number, number]; count: number; names: string[] }[] {
  const out: { size: [number, number, number]; count: number; names: string[] }[] = [];
  for (const bd of boards) {
    const d = [0, 1, 2].map((k) => Math.round((bd.hi[k] - bd.lo[k]) * 10) / 10).sort((a, b) => b - a) as [number, number, number];
    const same = out.find((x) => x.size.every((v, k) => v === d[k]));
    if (same) (same.count++, same.names.push(bd.name));
    else out.push({ size: d, count: 1, names: [bd.name] });
  }
  return out;
}

/** A cabinet step's values as its spec (missing ones: a kitchen base unit's). */
export function cabinetSpec(f: { width?: number; height?: number; deep?: number; thick?: number; back?: number; plinth?: number; toe?: number; shelves?: number; doors?: number; gap?: number }): CabinetSpec {
  return { width: Number(f.width ?? 600), height: Number(f.height ?? 720), depth: Number(f.deep ?? 560), thick: Number(f.thick ?? 18), back: Number(f.back ?? 3), plinth: Number(f.plinth ?? 100), toe: Number(f.toe ?? 50), shelves: Math.round(f.shelves ?? 1), doors: Math.round(f.doors ?? 2), gap: Number(f.gap ?? 2) };
}
