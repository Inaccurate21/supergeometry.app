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
  /** Drawers over the front instead of doors (0: none), each a box of boards on slides `slide` wide each side. */
  drawers?: number;
  slide?: number;
  /** Upright partitions between the bottom and the top, evenly across (0: none); the shelves go in every bay. */
  partitions?: number;
  /** Cup hinges for the doors: a Ø35 cup bored in each door and the mounting plate's two holes in the side. */
  hinges?: boolean;
}

/** A hinge cup's diameter and depth, its middle from the door's edge; the plate's holes (system 32). */
export const CUP_D = 35;
export const CUP_DEPTH = 12.5;
export const CUP_EDGE = 22.5;
export const PLATE_HOLE_D = 5;
export const PLATE_FROM_FRONT = 37;

/** How many hinges a door this tall takes. */
export const hingesFor = (h: number) => (h > 1600 ? 4 : h > 900 ? 3 : 2);

/** A drawer box's boards, the room left over it, and what is kept free behind it (mm). */
export const DRAWER_T = 12;
export const DRAWER_GAP = 20;
export const DRAWER_BACK = 20;

/** A hole bored in a board: from `at` along `dir`, `d` across and `depth` deep. */
export interface BoardHole {
  at: [number, number, number];
  dir: [number, number, number];
  d: number;
  depth: number;
}

export interface Board {
  name: string;
  lo: [number, number, number];
  hi: [number, number, number];
  holes?: BoardHole[];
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
  const pa = s.partitions ?? 0;
  if (pa) {
    if (!(Number.isInteger(pa) && pa >= 0 && pa <= 10)) return "From 0 to 10 partitions";
    if ((s.width - 2 * s.thick - pa * s.thick) / (pa + 1) < 50) return "The partitions leave bays narrower than 50 mm";
  }
  if (s.hinges && s.doors && (s.width - s.gap * (s.doors + 1)) / s.doors < CUP_EDGE + CUP_D / 2 + 10) return "The doors are too narrow for hinge cups";
  const dr = s.drawers ?? 0;
  if (dr) {
    if (!(Number.isInteger(dr) && dr >= 1 && dr <= 10)) return "From 1 to 10 drawers";
    if (s.doors) return "Doors or drawers, not both";
    if (s.shelves) return "Shelves or drawers, not both";
    if (pa) return "Partitions or drawers, not both";
    const sl = s.slide ?? 12.5;
    if (!(sl >= 0) || s.width - 2 * s.thick - 2 * sl < 4 * DRAWER_T) return "The drawers don't fit between the sides with these slides";
    if ((s.height - s.plinth - (dr + 1) * s.gap) / dr < DRAWER_GAP + 3 * DRAWER_T) return "Too many drawers for the height";
    if (s.depth - s.back < 2 * DRAWER_BACK) return "The cabinet is too shallow for drawers";
  }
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
  // Partitions: upright boards between the bottom and the top, the room across shared out evenly into bays.
  const pa = s.partitions ?? 0;
  const bay = (W - 2 * t - pa * t) / (pa + 1);
  const bays: [number, number][] = [];
  for (let k = 0; k <= pa; k++) {
    const u = x0 + t + k * (bay + t);
    bays.push([u, u + bay]);
    if (k < pa) out.push({ name: `Partition ${k + 1}`, lo: [u + bay, 0, p + t], hi: [u + bay + t, inD, H - t] });
  }
  // Shelves: the room between the bottom and the top shared out evenly - in every bay.
  const z0 = p + t;
  const z1 = H - t;
  const step = (z1 - z0 - s.shelves * t) / (s.shelves + 1);
  bays.forEach(([u0, u1], k) => {
    for (let i = 0; i < s.shelves; i++) {
      const z = z0 + (i + 1) * step + i * t;
      out.push({ name: pa ? `Shelf ${i + 1}, bay ${k + 1}` : `Shelf ${i + 1}`, lo: [u0, 0, z], hi: [u1, inD, z + t] });
    }
  });
  if (b > 0) out.push({ name: "Back panel", lo: [x0 + t, inD, p], hi: [x1 - t, D, H] });
  if (p > 0) out.push({ name: "Plinth", lo: [x0 + t, s.toe, 0], hi: [x1 - t, s.toe + t, p] });
  const dr = s.drawers ?? 0;
  if (dr) {
    // The fronts laid over the front like doors, one above another; behind each a box: two sides, a front and a back
    // between them, a bottom under (all DRAWER_T thick), its top DRAWER_GAP under the front's, on slides each side.
    const g = s.gap;
    const fh = (H - p - g * (dr + 1)) / dr;
    const sl = s.slide ?? 12.5;
    const bx0 = x0 + t + sl;
    const bx1 = x1 - t - sl;
    const deep = Math.floor((inD - DRAWER_BACK) / 50) * 50 || inD - DRAWER_BACK;
    const T = DRAWER_T;
    for (let i = 0; i < dr; i++) {
      const z0 = p + g + i * (fh + g);
      const name = `Drawer ${dr - i}`;
      out.push({ name: `${name} front`, lo: [x0 + g, -t, z0], hi: [x1 - g, 0, z0 + fh] });
      const zb = z0 + T;
      const zt = z0 + fh - DRAWER_GAP;
      out.push(
        { name: `${name} left side`, lo: [bx0, 0, zb], hi: [bx0 + T, deep, zt] },
        { name: `${name} right side`, lo: [bx1 - T, 0, zb], hi: [bx1, deep, zt] },
        { name: `${name} box front`, lo: [bx0 + T, 0, zb], hi: [bx1 - T, T, zt] },
        { name: `${name} box back`, lo: [bx0 + T, deep - T, zb], hi: [bx1 - T, deep, zt] },
        { name: `${name} bottom`, lo: [bx0, 0, z0], hi: [bx1, deep, zb] },
      );
    }
  }
  if (s.doors) {
    const g = s.gap;
    const each = (W - g * (s.doors + 1)) / s.doors;
    for (let i = 0; i < s.doors; i++) {
      const u = x0 + g + i * (each + g);
      const door: Board = { name: s.doors === 1 ? "Door" : i ? "Right door" : "Left door", lo: [u, -t, p + g], hi: [u + each, 0, H - g] };
      if (s.hinges) {
        // Hung on the cabinet's side: a single door and the left one on the left, the right one on the right. Its
        // cups bored from its inside face, 100 from its top and bottom (and evenly between, a tall door); the plate's
        // two holes in the side's inside face at the same heights.
        const right = s.doors === 2 && i === 1;
        const dh = H - g - (p + g);
        const n = hingesFor(dh);
        const ws = Array.from({ length: n }, (_, k) => p + g + 100 + (k * (dh - 200)) / (n - 1));
        const cu = right ? u + each - CUP_EDGE : u + CUP_EDGE;
        door.holes = ws.map((w) => ({ at: [cu, 0, w], dir: [0, -1, 0], d: CUP_D, depth: CUP_DEPTH }));
        const side = out[right ? 1 : 0];
        const face = right ? x1 - t : x0 + t;
        side.holes = [...(side.holes ?? []), ...ws.flatMap((w) => [PLATE_FROM_FRONT, PLATE_FROM_FRONT + 32].map((v) => ({ at: [face, v, w] as [number, number, number], dir: [right ? 1 : -1, 0, 0] as [number, number, number], d: PLATE_HOLE_D, depth: 12 })))];
      }
      out.push(door);
    }
  }
  return out;
}

/** What the cabinet takes besides its boards: hinges, and drawer slides as pairs with their length (mm). */
export function cabinetHardware(s: CabinetSpec, boards: Board[]): { hinges: number; slides: number; slideLength: number } {
  const hinges = s.hinges ? boards.filter((b) => / door$|^Door$/.test(b.name)).reduce((n, b) => n + (b.holes?.length ?? 0), 0) : 0;
  const sides = boards.filter((b) => /^Drawer \d+ left side$/.test(b.name));
  return { hinges, slides: sides.length, slideLength: sides.length ? Math.round(sides[0].hi[1] - sides[0].lo[1]) : 0 };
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
export function cabinetSpec(f: { width?: number; height?: number; deep?: number; thick?: number; back?: number; plinth?: number; toe?: number; shelves?: number; doors?: number; gap?: number; drawers?: number; slide?: number; partitions?: number; hinges?: boolean }): CabinetSpec {
  return { width: Number(f.width ?? 600), height: Number(f.height ?? 720), depth: Number(f.deep ?? 560), thick: Number(f.thick ?? 18), back: Number(f.back ?? 3), plinth: Number(f.plinth ?? 100), toe: Number(f.toe ?? 50), shelves: Math.round(f.shelves ?? 1), doors: Math.round(f.doors ?? 2), gap: Number(f.gap ?? 2), drawers: Math.round(f.drawers ?? 0), slide: Number(f.slide ?? 12.5), partitions: Math.round(f.partitions ?? 0), hinges: !!f.hinges };
}

// ------------------------------------------------------------------------------------------------ log frame

/**
 * A log frame (a cabin's walls of round logs): `width` × `deep` between the walls' middles, `courses` rows of logs
 * `diameter` across, the walls along X and along Y taking turns half a log apart in height, each log running
 * `overhang` past the corner. Saddle notches: each log is cut where the logs across it below sit (`notch`: how
 * deep, a part of the diameter). Here the logs; the engine makes and notches them.
 */
export interface LogSpec {
  width: number;
  deep: number;
  diameter: number;
  courses: number;
  overhang: number;
  notch: number;
}

export interface Log {
  name: string;
  /** Along X or along Y. */
  axis: "x" | "y";
  /** Its middle (the axis's own coordinate 0). */
  at: [number, number, number];
  length: number;
  r: number;
}

export function logFault(s: LogSpec): string | null {
  if (!(s.width > 0 && s.deep > 0)) return "The frame needs a width and a depth";
  if (!(s.diameter > 0) || s.diameter * 1.5 >= Math.min(s.width, s.deep)) return "The logs are too thick for the frame";
  if (!(Number.isInteger(s.courses) && s.courses >= 1 && s.courses <= 60)) return "From 1 to 60 courses";
  if (!(s.overhang >= s.diameter / 2)) return "The logs must run past the corner at least half their diameter";
  if (!(s.notch > 0 && s.notch < 0.75)) return "The notch is a part of the diameter: more than 0, less than 0.75";
  return null;
}

/** Each log, from the bottom up: course k's logs along X (k even) or Y (k odd), the next half a log higher. */
export function logFrame(s: LogSpec): Log[] {
  const bad = logFault(s);
  if (bad) throw new Error(bad);
  const r = s.diameter / 2;
  // (Each course sits into the one under it by the notch: a log's middle is that much under the top of those below.)
  const rise = s.diameter * (1 - s.notch);
  const out: Log[] = [];
  for (let k = 0; k < s.courses; k++) {
    const z = r + k * rise;
    if (k % 2 === 0) {
      const L = s.width + 2 * s.overhang;
      out.push({ name: `Course ${k + 1} front`, axis: "x", at: [0, 0, z], length: L, r }, { name: `Course ${k + 1} back`, axis: "x", at: [0, s.deep, z], length: L, r });
    } else {
      const L = s.deep + 2 * s.overhang;
      out.push({ name: `Course ${k + 1} left`, axis: "y", at: [-s.width / 2, s.deep / 2, z], length: L, r }, { name: `Course ${k + 1} right`, axis: "y", at: [s.width / 2, s.deep / 2, z], length: L, r });
    }
  }
  return out;
}

/** The logs as a cut list: alike lengths counted together. */
export function logCutList(logs: Log[]): { length: number; diameter: number; count: number }[] {
  const out: { length: number; diameter: number; count: number }[] = [];
  for (const l of logs) {
    const L = Math.round(l.length);
    const d = Math.round(2 * l.r);
    const same = out.find((x) => x.length === L && x.diameter === d);
    if (same) same.count++;
    else out.push({ length: L, diameter: d, count: 1 });
  }
  return out;
}

export function logSpec(f: { width?: number; deep?: number; diameter?: number; count?: number; length?: number; depth?: number }): LogSpec {
  return { width: Number(f.width ?? 3000), deep: Number(f.deep ?? 2400), diameter: Number(f.diameter ?? 200), courses: Math.round(f.count ?? 8), overhang: Number(f.length ?? 250), notch: Number(f.depth ?? 0.5) };
}
