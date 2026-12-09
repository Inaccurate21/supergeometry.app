// Limits and fits (ISO 286): a size's tolerance zone from its letter (where the zone starts from the size: holes in
// capitals, shafts in small letters) and grade (how wide it is: IT5 to IT11), and what a hole and a shaft of one
// size do together - always play (clearance), always tight (interference), or either (transition). Sizes to 500 mm.

/** The upper end of each size range (mm): a size belongs to the first range it is not above. */
const RANGES = [3, 6, 10, 18, 30, 50, 80, 120, 180, 250, 315, 400, 500];

/** Standard tolerance grades, µm, by range. */
const IT: Record<number, number[]> = {
  5: [4, 5, 6, 8, 9, 11, 13, 15, 18, 20, 23, 25, 27],
  6: [6, 8, 9, 11, 13, 16, 19, 22, 25, 29, 32, 36, 40],
  7: [10, 12, 15, 18, 21, 25, 30, 35, 40, 46, 52, 57, 63],
  8: [14, 18, 22, 27, 33, 39, 46, 54, 63, 72, 81, 89, 97],
  9: [25, 30, 36, 43, 52, 62, 74, 87, 100, 115, 130, 140, 155],
  10: [40, 48, 58, 70, 84, 100, 120, 140, 160, 185, 210, 230, 250],
  11: [60, 75, 90, 110, 130, 160, 190, 220, 250, 290, 320, 360, 400],
};

/** Shafts' fundamental deviations, µm: the upper one for d to h, the lower one for k, n, p. */
const SHAFT: Record<string, number[]> = {
  d: [-20, -30, -40, -50, -65, -80, -100, -120, -145, -170, -190, -210, -230],
  e: [-14, -20, -25, -32, -40, -50, -60, -72, -85, -100, -110, -125, -135],
  f: [-6, -10, -13, -16, -20, -25, -30, -36, -43, -50, -56, -62, -68],
  g: [-2, -4, -5, -6, -7, -9, -10, -12, -14, -15, -17, -18, -20],
  h: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  // (k: for grades 4 to 7; finer or coarser it starts at the size.)
  k: [0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 4, 5],
  n: [4, 8, 10, 12, 15, 17, 20, 23, 27, 31, 34, 37, 40],
  p: [6, 12, 15, 18, 22, 26, 32, 37, 43, 50, 56, 62, 68],
};

export const HOLE_LETTERS = ["D", "E", "F", "G", "H", "JS", "K", "N", "P"];
export const SHAFT_LETTERS = ["d", "e", "f", "g", "h", "js", "k", "n", "p"];
export const GRADES = [5, 6, 7, 8, 9, 10, 11];

/** Common fits, the hole's first, and what each is for. */
export const FITS: { fit: string; use: string }[] = [
  { fit: "H11/d10", use: "Loose running" },
  { fit: "H9/e9", use: "Free running" },
  { fit: "H8/f7", use: "Close running" },
  { fit: "H7/g6", use: "Sliding" },
  { fit: "H7/h6", use: "Locational clearance" },
  { fit: "H7/k6", use: "Locational transition" },
  { fit: "H7/n6", use: "Locational transition, tighter" },
  { fit: "H7/p6", use: "Locational interference (pressed)" },
];

export interface Zone {
  /** Upper and lower deviations from the size, mm (+ larger). */
  upper: number;
  lower: number;
}

/** The range a size is in (-1: outside 0 to 500 mm). */
const rangeOf = (size: number) => (size > 0 && size <= 500 ? RANGES.findIndex((r) => size <= r) : -1);

/** Parse "H7", "g6", "JS8"; null for anything else. */
export function parseZone(code: string): { letter: string; grade: number; hole: boolean } | null {
  const m = /^\s*(JS|js|[A-Za-z])\s*(\d{1,2})\s*$/.exec(code);
  if (!m) return null;
  const letter = m[1];
  const grade = Number(m[2]);
  const hole = letter === letter.toUpperCase();
  const known = hole ? HOLE_LETTERS.includes(letter) : SHAFT_LETTERS.includes(letter);
  return known && GRADES.includes(grade) ? { letter, grade, hole } : null;
}

/** A tolerance zone ("H7", "g6"…) at a size, in mm. Null: a code or size the tables do not have. */
export function zone(size: number, code: string): Zone | null {
  const z = parseZone(code);
  const r = rangeOf(size);
  if (!z || r < 0) return null;
  const it = IT[z.grade][r];
  const um = (x: number) => Math.round(x) / 1000;
  const lower = z.letter.toLowerCase();
  if (lower === "js") return { upper: um(it / 2), lower: um(-it / 2) };
  if (!z.hole) {
    if (["d", "e", "f", "g", "h"].includes(lower)) {
      const es = SHAFT[lower][r];
      return { upper: um(es), lower: um(es - it) };
    }
    const ei = lower === "k" && (z.grade < 4 || z.grade > 7) ? 0 : SHAFT[lower][r];
    return { upper: um(ei + it), lower: um(ei) };
  }
  // Holes: D to H mirror the shafts' (their lower deviation the shaft's upper, the other way); K, N, P too, with
  // a step Δ (this grade's width less the one finer) for the finer grades - the same play with a hole one grade
  // coarser than its shaft.
  if (["d", "e", "f", "g", "h"].includes(lower)) {
    const EI = -SHAFT[lower][r];
    return { upper: um(EI + it), lower: um(EI) };
  }
  const fine = z.grade <= (lower === "p" ? 7 : 8);
  const delta = fine && r > 0 && z.grade > 5 ? it - IT[z.grade - 1][r] : 0;
  let ES: number;
  if (lower === "k") ES = fine ? -SHAFT.k[r] + delta : 0;
  else if (lower === "n") ES = fine ? -SHAFT.n[r] + delta : r === 0 ? -4 : 0;
  else ES = fine ? -SHAFT.p[r] + delta : -SHAFT.p[r];
  return { upper: um(ES), lower: um(ES - it) };
}

export interface Fit {
  hole: Zone;
  shaft: Zone;
  /** Hole less shaft, at the most and least (less than 0: they press together). */
  maxClearance: number;
  minClearance: number;
  kind: "clearance" | "transition" | "interference";
}

/** A hole and a shaft of one size together ("H7/g6"). Null: a fit the tables do not have. */
export function fitOf(size: number, fit: string): Fit | null {
  const [h, s] = fit.split("/");
  if (!h || !s) return null;
  const hp = parseZone(h);
  const sp = parseZone(s);
  if (!hp?.hole || !sp || sp.hole) return null;
  const hole = zone(size, h);
  const shaft = zone(size, s);
  if (!hole || !shaft) return null;
  const r = (v: number) => Math.round(v * 1e6) / 1e6;
  const maxClearance = r(hole.upper - shaft.lower);
  const minClearance = r(hole.lower - shaft.upper);
  return { hole, shaft, maxClearance, minClearance, kind: minClearance >= 0 ? "clearance" : maxClearance <= 0 ? "interference" : "transition" };
}
