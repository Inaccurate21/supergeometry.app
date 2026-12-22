// Print beds: the project's bodies put on one or more beds of the printer, laid out on each (turned 0, 45 or 90
// degrees as allowed) so that as many fit as can; those that do not go onto the next bed. A bed's 3MF has its bodies
// where the layout put them, standing on Z 0. And the filament slot of each colour (the slicer's extruder number),
// written into the 3MF so that a body of each colour prints with the filament put in for it.

export type Vec2 = [number, number];

/** One bed of the printer: its size (mm, X Y and the height it prints to), its bodies, and where each lies on it. */
export interface PrintBed {
  id: string;
  name: string;
  size: [number, number, number];
  bodies: string[];
  /** Where each body lies (by its id): its box's corner at x, y on the bed, turned about Z by `turn` degrees. */
  spots: Record<string, Spot>;
  /** The turns the layout may give a body: 0 only; 0 and 90; or 0, 45 and 90 (each also the other way about). */
  turns: "0" | "90" | "45";
  /** Room between bodies, and from the bed's edges, mm. */
  gap: number;
}

export interface Spot {
  x: number;
  y: number;
  turn: number;
}

/** What the layout needs of a body: its outline seen from above (any points: their hull is taken) and how tall it is. */
export interface Footprint {
  id: string;
  points: Vec2[];
  height: number;
}

/** The outline seen from above (the convex hull of the points, anticlockwise) of a mesh, and how low and high it goes. */
export function footprintOf(positions: ArrayLike<number>): { points: Vec2[]; low: number; high: number } {
  const pts: Vec2[] = [];
  let low = Infinity;
  let high = -Infinity;
  for (let i = 0; i + 2 < positions.length; i += 3) {
    pts.push([positions[i], positions[i + 1]]);
    low = Math.min(low, positions[i + 2]);
    high = Math.max(high, positions[i + 2]);
  }
  return { points: hull(pts), low: Number.isFinite(low) ? low : 0, high: Number.isFinite(high) ? high : 0 };
}

/** Convex hull (monotone chain), anticlockwise. */
export function hull(points: Vec2[]): Vec2[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: Vec2[] = [];
  for (const q of p) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 1e-12) lo.pop();
    lo.push(q);
  }
  const up: Vec2[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 1e-12) up.pop();
    up.push(q);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

const rot = (p: Vec2, deg: number): Vec2 => {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c];
};

/** The box (min corner and size) of the outline turned by `deg`. */
export function turnedBox(points: Vec2[], deg: number): { min: Vec2; w: number; d: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of points) {
    const [x, y] = rot(p, deg);
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return Number.isFinite(x0) ? { min: [x0, y0], w: x1 - x0, d: y1 - y0 } : { min: [0, 0], w: 0, d: 0 };
}

/** The turns tried, as set. */
export function turnsOf(t: PrintBed["turns"]): number[] {
  return t === "0" ? [0] : t === "90" ? [0, 90] : [0, 90, 45, -45];
}

interface Rect {
  x: number;
  y: number;
  w: number;
  d: number;
}

/**
 * The bodies laid out on beds of the size given: biggest first, each where it lies lowest on the bed (then furthest
 * left), turned the way of those allowed that takes least room; a body that fits on no bed so far starts the next.
 * Gap: room kept between bodies and from the edges. A body bigger than the bed, or taller, is left out (`tooBig`).
 */
export function packBeds(items: Footprint[], size: [number, number, number], turns: number[], gap: number): { beds: Record<string, Spot>[]; tooBig: string[] } {
  const [W, D, H] = size;
  const g = Math.max(0, gap);
  const beds: { spots: Record<string, Spot>; rects: Rect[] }[] = [];
  const tooBig: string[] = [];
  const shapes = items.map((it) => ({ it, boxes: turns.map((t) => ({ t, ...turnedBox(it.points, t) })) }));
  // Biggest first (by the least box it can have).
  shapes.sort((a, b) => Math.min(...b.boxes.map((x) => x.w * x.d)) - Math.min(...a.boxes.map((x) => x.w * x.d)) || a.it.id.localeCompare(b.it.id));
  const fitsAlone = (w: number, d: number) => w + 2 * g <= W + 1e-6 && d + 2 * g <= D + 1e-6;
  /** Where a box w × d goes on a bed: the lowest place (then leftmost) where it overlaps nothing, or null. */
  const place = (rects: Rect[], w: number, d: number): Vec2 | null => {
    const xs = [g, ...rects.map((r) => r.x + r.w + g)];
    const ys = [g, ...rects.map((r) => r.y + r.d + g)];
    let best: Vec2 | null = null;
    for (const y of ys)
      for (const x of xs) {
        if (x + w > W - g + 1e-6 || y + d > D - g + 1e-6) continue;
        if (rects.some((r) => x < r.x + r.w + g - 1e-6 && r.x < x + w + g - 1e-6 && y < r.y + r.d + g - 1e-6 && r.y < y + d + g - 1e-6)) continue;
        if (!best || y < best[1] - 1e-9 || (Math.abs(y - best[1]) <= 1e-9 && x < best[0])) best = [x, y];
      }
    return best;
  };
  for (const { it, boxes } of shapes) {
    const usable = boxes.filter((b) => fitsAlone(b.w, b.d));
    if (!usable.length || it.height > H + 1e-6) {
      tooBig.push(it.id);
      continue;
    }
    let done = false;
    for (let k = 0; k <= beds.length && !done; k++) {
      if (k === beds.length) beds.push({ spots: {}, rects: [] });
      const bed = beds[k];
      // Of the turns, the one that ends lowest on the bed (then leftmost, then the least turned).
      let pick: { b: (typeof usable)[number]; at: Vec2 } | null = null;
      for (const b of usable) {
        const at = place(bed.rects, b.w, b.d);
        if (!at) continue;
        if (!pick || at[1] + b.d < pick.at[1] + pick.b.d - 1e-6 || (Math.abs(at[1] + b.d - (pick.at[1] + pick.b.d)) <= 1e-6 && at[0] + b.w < pick.at[0] + pick.b.w - 1e-6)) pick = { b, at };
      }
      if (!pick) {
        // (A fresh bed that takes nothing would loop: it cannot happen, the body fits a bed alone.)
        if (!bed.rects.length) beds.pop();
        continue;
      }
      bed.rects.push({ x: pick.at[0], y: pick.at[1], w: pick.b.w, d: pick.b.d });
      bed.spots[it.id] = { x: round(pick.at[0]), y: round(pick.at[1]), turn: pick.b.t };
      done = true;
    }
  }
  return { beds: beds.map((b) => b.spots), tooBig };
}

const round = (v: number) => Math.round(v * 1000) / 1000;

/**
 * A body's mesh where its spot puts it: turned about Z by the spot's turn, its box's corner at the spot's x, y, its
 * lowest point on Z 0.
 */
export function placeMesh(positions: ArrayLike<number>, spot: Spot): Float32Array {
  const pts: Vec2[] = [];
  let low = Infinity;
  for (let i = 0; i + 2 < positions.length; i += 3) (pts.push([positions[i], positions[i + 1]]), (low = Math.min(low, positions[i + 2])));
  const box = turnedBox(pts, spot.turn);
  const out = new Float32Array(positions.length);
  for (let i = 0; i + 2 < positions.length; i += 3) {
    const [x, y] = rot([positions[i], positions[i + 1]], spot.turn);
    out[i] = x - box.min[0] + spot.x;
    out[i + 1] = y - box.min[1] + spot.y;
    out[i + 2] = positions[i + 2] - low;
  }
  return out;
}

/** The outline of a body where its spot puts it, for the picture of the bed. */
export function placedOutline(points: Vec2[], spot: Spot): Vec2[] {
  const box = turnedBox(points, spot.turn);
  return points.map((p) => {
    const [x, y] = rot(p, spot.turn);
    return [x - box.min[0] + spot.x, y - box.min[1] + spot.y];
  });
}

/** A body's colour as the slots know it (no colour of its own: the default grey). */
export const NO_COLOUR = "none";

/**
 * The filament slot (1, 2, …) of each colour: as set for it, else the next free number in the order the colours
 * first come. The same colour always the same slot; two colours share one only if set so.
 */
export function slotsFor(colours: (string | undefined)[], set: Record<string, number> = {}): Map<string, number> {
  const out = new Map<string, number>();
  const used = new Set<number>();
  const keys = [...new Set(colours.map((c) => c ?? NO_COLOUR))];
  for (const k of keys) {
    const v = set[k];
    if (Number.isInteger(v) && v >= 1 && v <= 64) (out.set(k, v), used.add(v));
  }
  let next = 1;
  for (const k of keys) {
    if (out.has(k)) continue;
    while (used.has(next)) next++;
    out.set(k, next);
    used.add(next);
  }
  return out;
}

/** A bed from a file: what is not a bed's (numbers, names, lists of ids) dropped. */
export function cleanBeds(v: unknown): PrintBed[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const num = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
  const beds = v.flatMap((b, k): PrintBed[] => {
    if (!b || typeof b !== "object") return [];
    const x = b as Record<string, unknown>;
    const size = Array.isArray(x.size) && x.size.length === 3 && x.size.every((s) => num(s) && s > 0) ? (x.size as [number, number, number]) : null;
    if (!size) return [];
    const bodies = Array.isArray(x.bodies) ? [...new Set(x.bodies.filter((s): s is string => typeof s === "string"))] : [];
    const spots: Record<string, Spot> = {};
    if (x.spots && typeof x.spots === "object" && !Array.isArray(x.spots))
      for (const [id, s] of Object.entries(x.spots as Record<string, unknown>)) {
        const o = s as Record<string, unknown> | null;
        if (o && num(o.x) && num(o.y) && num(o.turn) && bodies.includes(id)) spots[id] = { x: o.x, y: o.y, turn: o.turn };
      }
    return [{
      id: typeof x.id === "string" && x.id ? x.id : `bed-${k + 1}`,
      name: typeof x.name === "string" && x.name ? x.name.slice(0, 80) : `Bed ${k + 1}`,
      size,
      bodies,
      spots,
      turns: x.turns === "0" || x.turns === "90" || x.turns === "45" ? x.turns : "90",
      gap: num(x.gap) && x.gap >= 0 ? Math.min(x.gap, 100) : 5,
    }];
  });
  return beds.length ? beds : undefined;
}

/** Slots set by hand from a file: colour → a whole number 1–64. */
export function cleanSlots(v: unknown): Record<string, number> | undefined {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const out = Object.fromEntries(Object.entries(v as Record<string, unknown>).filter((e): e is [string, number] => (e[0] === NO_COLOUR || /^#[0-9a-f]{6}$/i.test(e[0])) && Number.isInteger(e[1]) && (e[1] as number) >= 1 && (e[1] as number) <= 64));
  return Object.keys(out).length ? out : undefined;
}

/**
 * The turn that lays a face on the bed: its outward normal pointing straight down (-Z). Axis (one long) and angle in
 * degrees; a face already down needs none (angle 0), one facing up is turned over about X.
 */
export function downTurn(n: readonly [number, number, number]): { axis: [number, number, number]; angle: number } {
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  const [x, y, z] = [n[0] / l, n[1] / l, n[2] / l];
  // n × (0, 0, -1) = (-y, x, 0); the angle between n and -Z.
  const angle = (Math.acos(Math.max(-1, Math.min(1, -z))) * 180) / Math.PI;
  const s = Math.hypot(x, y);
  if (s < 1e-9) return z < 0 ? { axis: [1, 0, 0], angle: 0 } : { axis: [1, 0, 0], angle: 180 };
  return { axis: [-y / s, x / s, 0], angle };
}

/** Where supports are wanted on a face, or kept off it (the slicer's own painting, written into the 3MF). */
export type SupportMark = "enforce" | "block";

/** Faces marked from a file: a face reference and its mark; anything else dropped. */
export function cleanSupportMarks(v: unknown): { face: import("../doc/types").FaceRef; mark: SupportMark }[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const vec = (a: unknown) => Array.isArray(a) && a.length === 3 && a.every((x) => typeof x === "number" && Number.isFinite(x));
  const out = v.flatMap((e) => {
    const f = (e as { face?: Record<string, unknown> } | null)?.face;
    const mark = (e as { mark?: unknown } | null)?.mark;
    if (!f || typeof f.body !== "string" || !vec(f.center) || !vec(f.normal) || (mark !== "enforce" && mark !== "block")) return [];
    return [{ face: f as unknown as import("../doc/types").FaceRef, mark: mark as SupportMark }];
  });
  return out.length ? out : undefined;
}
