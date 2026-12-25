// Surface patterns for a printed part's skin: 150 reliefs, each a height from 0 (stays) to 1 (raised) at a point of a
// tile. A tile repeats across in u with a period of 1 (so a pattern wound round a cylinder meets itself where it
// closes); up the tile (v) most repeat too, a few run on. Our own shapes, made from plain functions: no pictures.

export type PatternGroup =
  | "Knurls & grips"
  | "Ribs & lines"
  | "Waves"
  | "Hexagons & cells"
  | "Squares & triangles"
  | "Dots & bumps"
  | "Bricks & tiles"
  | "Weaves"
  | "Stars & ornaments"
  | "Nature"
  | "Industrial"
  | "Noise";

export interface Pattern {
  id: string;
  name: string;
  group: PatternGroup;
  /** Height (0 to 1) at (u, v) in tiles. */
  f: (u: number, v: number) => number;
}

export const PATTERN_GROUPS: PatternGroup[] = ["Knurls & grips", "Ribs & lines", "Waves", "Hexagons & cells", "Squares & triangles", "Dots & bumps", "Bricks & tiles", "Weaves", "Stars & ornaments", "Nature", "Industrial", "Noise"];

// ---------------------------------------------------------------------------------------------------- the pieces

const TAU = Math.PI * 2;
const fr = (x: number) => x - Math.floor(x);
const clamp = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 below e0, 1 above e1, smooth between. */
const ss = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
/** 0 at a whole number, 1 half way: a triangle wave. */
const tri = (x: number) => 1 - Math.abs(2 * fr(x) - 1);
/** 0 at a whole number, 1 half way: a smooth wave. */
const wave = (x: number) => 0.5 - 0.5 * Math.cos(TAU * x);
/** A ridge `w` wide (of 1) with soft sides `s`, centred on each half. */
const band = (x: number, w: number, s = 0.04) => {
  const d = Math.abs(fr(x) - 0.5);
  return 1 - ss(w / 2 - s / 2, w / 2 + s / 2, d);
};
const rot = (u: number, v: number, deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [u * c - v * s, u * s + v * c];
};

/** A number from 0 to 1 for a whole-number cell, the same each time. */
function hash(i: number, j: number, k = 0): number {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}
const wrap = (i: number, n: number) => ((i % n) + n) % n;

/** Smooth noise, `n` cells across the tile (repeating in u). */
function noise(u: number, v: number, n: number, seed = 0): number {
  const x = u * n, y = v * n;
  const i = Math.floor(x), j = Math.floor(y);
  const fx = x - i, fy = y - j;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const h = (a: number, b: number) => hash(wrap(a, n), b, seed);
  return mix(mix(h(i, j), h(i + 1, j), sx), mix(h(i, j + 1), h(i + 1, j + 1), sx), sy);
}
/** Several noises, each twice as fine and half as strong. */
function fbm(u: number, v: number, n: number, octaves = 4, seed = 0): number {
  let s = 0, a = 0.5, t = 0;
  for (let o = 0; o < octaves; o++) {
    s += a * noise(u, v, n << o, seed + o * 17);
    t += a;
    a /= 2;
  }
  return s / t;
}
/** Cells round scattered points, `n` across the tile: the nearest two distances and the nearest cell. */
function cells(u: number, v: number, n: number, jitter = 0.85, seed = 0): { d1: number; d2: number; id: number } {
  const x = u * n, y = v * n;
  const i = Math.floor(x), j = Math.floor(y);
  let d1 = 9, d2 = 9, id = 0;
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++) {
      const ci = wrap(i + a, n), cj = j + b;
      const px = i + a + 0.5 + (hash(ci, cj, seed) - 0.5) * jitter;
      const py = j + b + 0.5 + (hash(ci, cj, seed + 7) - 0.5) * jitter;
      const d = Math.hypot(x - px, y - py);
      if (d < d1) (d2 = d1), (d1 = d), (id = hash(ci, cj, seed + 3));
      else if (d < d2) d2 = d;
    }
  return { d1, d2, id };
}
/**
 * A hexagon lattice with `n` across the tile: the distance from the nearest centre in the hexagon's own measure
 * (0 at the centre, 0.5 at its sides) and from the centre itself, with the cell's number.
 */
function hex(u: number, v: number, n = 1): { e: number; r: number; id: number } {
  const x = u * n, y = v * n;
  const h = Math.sqrt(3);
  // Two offset rectangular grids, the nearer centre wins.
  const ax = fr(x) - 0.5, ay = y / h - Math.floor(y / h) - 0.5;
  const bx = fr(x + 0.5) - 0.5, by = (y + h / 2) / h - Math.floor((y + h / 2) / h) - 0.5;
  const a = [ax, ay * h], b = [bx, by * h];
  const da = Math.hypot(a[0], a[1]), db = Math.hypot(b[0], b[1]);
  const [p, ida] = da < db ? [a, hash(wrap(Math.floor(x), n), Math.floor(y / h), 1)] : [b, hash(wrap(Math.floor(x + 0.5), n), Math.floor((y + h / 2) / h), 2)];
  const qx = Math.abs(p[0]), qy = Math.abs(p[1]);
  // (Flat-sided left and right: the measure that is 0.5 on each of the six sides.)
  const e = Math.max(qx, (qx + h * qy) / 2);
  return { e, r: Math.hypot(p[0], p[1]), id: ida };
}
/** Square cells, `n` across: the position inside one (-0.5 to 0.5) and its whole-number place. */
const sq = (u: number, v: number, n = 1) => ({ x: fr(u * n) - 0.5, y: fr(v * n) - 0.5, i: Math.floor(u * n), j: Math.floor(v * n) });
/** A dot of radius r (of the cell) with soft edges, raised as a dome, a cone or a flat top. */
const dot = (d: number, r: number, kind: "flat" | "dome" | "cone" = "flat") =>
  kind === "flat" ? 1 - ss(r - 0.03, r + 0.03, d) : kind === "dome" ? Math.sqrt(clamp(1 - (d / r) ** 2)) : clamp(1 - d / r);
/** A star's outline: 0 at its centre, 1 at its tips' radius, with `k` points. */
function starDist(x: number, y: number, k: number, inner = 0.45): number {
  const a = Math.atan2(y, x), r = Math.hypot(x, y);
  const s = (Math.PI * 2) / k;
  const t = Math.abs(fr(a / s + 0.5) - 0.5) * 2; // 0 at a tip, 1 between two
  const edge = mix(1, inner, t);
  return r / edge;
}

// ---------------------------------------------------------------------------------------------------- the list

const P: Pattern[] = [];
const add = (id: string, name: string, group: PatternGroup, f: (u: number, v: number) => number) => P.push({ id, name, group, f });

// Knurls & grips (12)
for (const a of [30, 45, 60]) {
  add(`knurl-${a}`, `Diamond knurl ${a}°`, "Knurls & grips", (u, v) => {
    const k = Math.tan((a * Math.PI) / 180);
    return Math.min(tri(u * 2 + v * 2 * k), tri(u * 2 - v * 2 * k));
  });
  add(`knurl-soft-${a}`, `Soft diamond knurl ${a}°`, "Knurls & grips", (u, v) => {
    const k = Math.tan((a * Math.PI) / 180);
    return Math.min(wave(u * 2 + v * 2 * k), wave(u * 2 - v * 2 * k));
  });
}
add("knurl-straight", "Straight knurl", "Knurls & grips", (u) => tri(u * 4));
add("knurl-square", "Square knurl", "Knurls & grips", (u, v) => Math.min(tri(u * 3), tri(v * 3)));
add("grip-pyramids", "Grip pyramids", "Knurls & grips", (u, v) => Math.min(tri(u * 2), tri(v * 2)) ** 0.7);
add("grip-studs", "Grip studs", "Knurls & grips", (u, v) => {
  const c = sq(u, v, 3);
  return dot(Math.hypot(c.x, c.y), 0.32, "dome");
});
add("grip-cross", "Crossed grooves", "Knurls & grips", (u, v) => 1 - Math.max(band(u * 3 + 0.5, 0.25), band(v * 3 + 0.5, 0.25)));
add("grip-thumb", "Thumb grip ridges", "Knurls & grips", (u, v) => band(v * 4 + 0.3 * wave(u), 0.45, 0.2));

// Ribs & lines (14)
add("ribs-round", "Round ribs", "Ribs & lines", (u) => wave(u * 3));
add("ribs-square", "Square ribs", "Ribs & lines", (u) => band(u * 3, 0.5));
add("ribs-saw", "Sawtooth ribs", "Ribs & lines", (u) => fr(u * 3));
add("ribs-v", "V grooves", "Ribs & lines", (u) => tri(u * 3));
add("ribs-fine", "Fine lines", "Ribs & lines", (u) => band(u * 8, 0.45, 0.08));
add("ribs-wide", "Wide flutes", "Ribs & lines", (u) => Math.sqrt(clamp(1 - (2 * fr(u * 2) - 1) ** 2)));
add("ribs-pairs", "Paired lines", "Ribs & lines", (u) => Math.max(band(u * 2 + 0.15, 0.12), band(u * 2 - 0.15, 0.12)));
add("ribs-diag", "Diagonal lines", "Ribs & lines", (u, v) => band(u * 3 + v * 3, 0.45, 0.08));
add("ribs-dashed", "Dashed lines", "Ribs & lines", (u, v) => band(u * 3, 0.35) * band(v * 2, 0.7, 0.1));
add("ribs-dotted", "Dotted lines", "Ribs & lines", (u, v) => {
  const c = sq(u, v * 2, 4);
  return dot(Math.hypot(c.x, c.y * 0.5), 0.25, "dome");
});
add("ribs-stepped", "Stepped terraces", "Ribs & lines", (u) => Math.floor(fr(u) * 5) / 4);
add("ribs-cross", "Square grid lines", "Ribs & lines", (u, v) => Math.max(band(u * 4, 0.18), band(v * 4, 0.18)));
add("ribs-pinstripe", "Pinstripes", "Ribs & lines", (u) => band(u * 6, 0.12, 0.04));
add("ribs-offset", "Offset bars", "Ribs & lines", (u, v) => band(u * 3 + (Math.floor(v * 3) % 2) * 0.5, 0.5) * band(v * 3, 0.8, 0.1));

// Waves (14)
add("wave-soft", "Soft waves", "Waves", (u, v) => wave(v * 3 + 0.25 * Math.sin(TAU * u)));
add("wave-zigzag", "Zigzag", "Waves", (u, v) => band(v * 3 + 0.5 * tri(u * 2), 0.4, 0.1));
add("wave-chevron", "Chevrons", "Waves", (u, v) => tri(v * 3 + tri(u * 2)));
add("wave-ripples", "Ripples", "Waves", (u, v) => {
  const c = sq(u, v, 1);
  return wave(Math.hypot(c.x, c.y) * 6);
});
add("wave-eggcrate", "Egg crate", "Waves", (u, v) => wave(u * 3) * wave(v * 3));
add("wave-crossed", "Crossed waves", "Waves", (u, v) => 0.5 * (wave(u * 3 + 0.3 * Math.sin(TAU * v * 2)) + wave(v * 3 + 0.3 * Math.sin(TAU * u * 2))));
add("wave-scallop", "Scallops", "Waves", (u, v) => {
  const x = fr(u * 3 + (Math.floor(v * 3) % 2) * 0.5) - 0.5, y = fr(v * 3);
  return clamp(1 - Math.hypot(x, y) * 1.4);
});
add("wave-ocean", "Overlapping waves", "Waves", (u, v) => {
  const x = fr(u * 3 + (Math.floor(v * 6) % 2) * 0.5) - 0.5, y = fr(v * 6) * 0.5;
  return wave(Math.hypot(x, y) * 4);
});
add("wave-sine-grid", "Wavy grid", "Waves", (u, v) => Math.max(band(u * 3 + 0.15 * Math.sin(TAU * v * 3), 0.2), band(v * 3 + 0.15 * Math.sin(TAU * u * 3), 0.2)));
add("wave-interference", "Interference", "Waves", (u, v) => wave(u * 4 + Math.sin(TAU * v)) * 0.5 + wave(v * 4 + Math.sin(TAU * u)) * 0.5);
add("wave-flow", "Flowing lines", "Waves", (u, v) => band(v * 5 + 0.6 * fbm(u, v, 2, 2, 5), 0.45, 0.12));
add("wave-herring", "Herringbone waves", "Waves", (u, v) => wave(v * 4 + (fr(u * 2) < 0.5 ? 1 : -1) * fr(u * 2) * 2));
add("wave-spiral", "Spiral", "Waves", (u, v) => {
  const c = sq(u, v, 1);
  return wave(Math.hypot(c.x, c.y) * 6 + Math.atan2(c.y, c.x) / TAU);
});
add("wave-rings", "Concentric rings", "Waves", (u, v) => {
  const c = sq(u, v, 2);
  return band(Math.hypot(c.x, c.y) * 5, 0.5, 0.15);
});

// Hexagons & cells (14)
add("hex-raised", "Raised hexagons", "Hexagons & cells", (u, v) => 1 - ss(0.38, 0.42, hex(u, v, 2).e));
add("hex-sunk", "Sunk hexagons", "Hexagons & cells", (u, v) => ss(0.38, 0.42, hex(u, v, 2).e));
add("hex-honeycomb", "Honeycomb", "Hexagons & cells", (u, v) => ss(0.4, 0.44, hex(u, v, 2).e));
add("hex-thick", "Thick honeycomb", "Hexagons & cells", (u, v) => ss(0.3, 0.34, hex(u, v, 2).e));
add("hex-domes", "Hexagon domes", "Hexagons & cells", (u, v) => Math.sqrt(clamp(1 - (hex(u, v, 2).e / 0.5) ** 2)));
add("hex-pyramids", "Hexagon pyramids", "Hexagons & cells", (u, v) => clamp(1 - hex(u, v, 2).e * 2));
add("hex-bevel", "Bevelled hexagons", "Hexagons & cells", (u, v) => clamp((0.46 - hex(u, v, 2).e) * 8));
add("hex-fine", "Fine honeycomb", "Hexagons & cells", (u, v) => ss(0.4, 0.45, hex(u, v, 5).e));
add("hex-mixed", "Hexagons of two heights", "Hexagons & cells", (u, v) => {
  const h = hex(u, v, 2);
  return (1 - ss(0.4, 0.44, h.e)) * (h.id < 0.5 ? 0.5 : 1);
});
add("hex-rings", "Hexagon rings", "Hexagons & cells", (u, v) => {
  const e = hex(u, v, 2).e;
  return band(e * 4, 0.4, 0.1) * (1 - ss(0.44, 0.48, e));
});
add("cells-organic", "Organic cells", "Hexagons & cells", (u, v) => {
  const c = cells(u, v, 4);
  return ss(0.02, 0.12, c.d2 - c.d1);
});
add("cells-walls", "Cell walls", "Hexagons & cells", (u, v) => {
  const c = cells(u, v, 4);
  return 1 - ss(0.03, 0.08, c.d2 - c.d1);
});
add("cells-domes", "Cell domes", "Hexagons & cells", (u, v) => clamp(1 - cells(u, v, 4).d1 * 1.6));
add("cells-foam", "Foam", "Hexagons & cells", (u, v) => {
  const c = cells(u, v, 7, 1);
  return ss(0.0, 0.25, c.d1) * 0.4 + ss(0.02, 0.08, c.d2 - c.d1) * 0.6;
});

// Squares & triangles (14)
add("sq-checker", "Checkerboard", "Squares & triangles", (u, v) => {
  const c = sq(u, v, 4);
  return (c.i + c.j) % 2 ? 1 : 0;
});
add("sq-tiles", "Raised squares", "Squares & triangles", (u, v) => {
  const c = sq(u, v, 3);
  return 1 - ss(0.38, 0.42, Math.max(Math.abs(c.x), Math.abs(c.y)));
});
add("sq-pyramids", "Square pyramids", "Squares & triangles", (u, v) => {
  const c = sq(u, v, 3);
  return clamp(1 - 2 * Math.max(Math.abs(c.x), Math.abs(c.y)));
});
add("sq-domes", "Square domes", "Squares & triangles", (u, v) => {
  const c = sq(u, v, 3);
  return wave(c.x + 0.5) * wave(c.y + 0.5);
});
add("sq-waffle", "Waffle", "Squares & triangles", (u, v) => Math.max(band(u * 3, 0.25), band(v * 3, 0.25)));
add("sq-bevel", "Bevelled squares", "Squares & triangles", (u, v) => {
  const c = sq(u, v, 3);
  return clamp((0.46 - Math.max(Math.abs(c.x), Math.abs(c.y))) * 8);
});
add("sq-steps", "Stepped squares", "Squares & triangles", (u, v) => {
  const c = sq(u, v, 2);
  return Math.floor((0.5 - Math.max(Math.abs(c.x), Math.abs(c.y))) * 8) / 4;
});
add("sq-diamonds", "Raised diamonds", "Squares & triangles", (u, v) => {
  const c = sq(u, v, 3);
  return 1 - ss(0.4, 0.45, Math.abs(c.x) + Math.abs(c.y));
});
add("sq-diamond-grid", "Diamond grid", "Squares & triangles", (u, v) => {
  const c = sq(u, v, 3);
  return ss(0.4, 0.45, Math.abs(c.x) + Math.abs(c.y));
});
add("tri-raised", "Raised triangles", "Squares & triangles", (u, v) => {
  const x = fr(u * 3), y = fr(v * 3 * 0.866);
  return (x + y < 1 ? 1 - ss(0.86, 0.9, x + y) : ss(1.1, 1.14, x + y)) * Math.min(ss(0.03, 0.07, x), ss(0.03, 0.07, y), ss(0.03, 0.07, 1 - x), ss(0.03, 0.07, 1 - y));
});
add("tri-grid", "Triangle grid", "Squares & triangles", (u, v) => Math.max(band(u * 3, 0.12), band(u * 3 + v * 3 * 1.732, 0.12), band(u * 3 - v * 3 * 1.732, 0.12)));
add("tri-pyramids", "Triangle pyramids", "Squares & triangles", (u, v) => Math.min(tri(u * 3), tri(u * 1.5 + v * 2.6), tri(u * 1.5 - v * 2.6)));
add("sq-octagons", "Octagons and squares", "Squares & triangles", (u, v) => {
  const c = sq(u, v, 2);
  const oct = Math.max(Math.abs(c.x), Math.abs(c.y), (Math.abs(c.x) + Math.abs(c.y)) * 0.75);
  return 1 - ss(0.44, 0.47, oct);
});
add("sq-crosshatch", "Cross hatch", "Squares & triangles", (u, v) => Math.max(band(u * 4 + v * 4, 0.2, 0.06), band(u * 4 - v * 4, 0.2, 0.06)));

// Dots & bumps (14)
for (const [n, r, name] of [
  [4, 0.2, "Small dots"],
  [3, 0.3, "Dots"],
  [2, 0.38, "Large dots"],
] as const)
  add(`dots-${n}`, name, "Dots & bumps", (u, v) => {
    const c = sq(u, v, n);
    return dot(Math.hypot(c.x, c.y), r);
  });
add("dots-hex", "Staggered dots", "Dots & bumps", (u, v) => dot(hex(u, v, 3).r, 0.3));
add("dots-domes", "Domes", "Dots & bumps", (u, v) => dot(hex(u, v, 3).r, 0.45, "dome"));
add("dots-cones", "Cones", "Dots & bumps", (u, v) => dot(hex(u, v, 3).r, 0.5, "cone"));
add("dots-dimples", "Dimples", "Dots & bumps", (u, v) => 1 - dot(hex(u, v, 3).r, 0.42, "dome"));
add("dots-golf", "Golf ball", "Dots & bumps", (u, v) => 1 - dot(hex(u, v, 5).r, 0.48, "dome"));
add("dots-studs", "Studs", "Dots & bumps", (u, v) => {
  const c = sq(u, v, 2);
  return dot(Math.hypot(c.x, c.y), 0.3);
});
add("dots-random", "Scattered bumps", "Dots & bumps", (u, v) => dot(cells(u, v, 5, 0.9).d1, 0.35, "dome"));
add("dots-sizes", "Dots of many sizes", "Dots & bumps", (u, v) => {
  const c = cells(u, v, 5, 0.8);
  return dot(c.d1, 0.15 + 0.3 * c.id, "dome");
});
add("dots-bubbles", "Bubbles", "Dots & bumps", (u, v) => {
  const c = cells(u, v, 6, 0.9);
  return dot(c.d1, 0.2 + 0.25 * c.id, "dome") * (c.id > 0.25 ? 1 : 0);
});
add("dots-pearls", "Pearl rows", "Dots & bumps", (u, v) => {
  const c = sq(u + (Math.floor(v * 4) % 2) * 0.125, v, 4);
  return dot(Math.hypot(c.x, c.y), 0.45, "dome");
});
add("dots-rings", "Ring dots", "Dots & bumps", (u, v) => {
  const d = hex(u, v, 3).r;
  return band(d * 3.5, 0.5, 0.12) * (1 - ss(0.4, 0.45, d));
});

// Bricks & tiles (14)
const brick = (u: number, v: number, cols: number, rows: number, shift: number, mortar = 0.08) => {
  const row = Math.floor(v * rows);
  const x = fr(u * cols + row * shift), y = fr(v * rows);
  return Math.min(ss(0, mortar, x), ss(0, mortar, 1 - x), ss(0, mortar * 2, y), ss(0, mortar * 2, 1 - y));
};
add("brick-running", "Running bond bricks", "Bricks & tiles", (u, v) => brick(u, v, 2, 6, 0.5));
add("brick-stack", "Stacked bricks", "Bricks & tiles", (u, v) => brick(u, v, 2, 6, 0));
add("brick-third", "Third bond bricks", "Bricks & tiles", (u, v) => brick(u, v, 3, 6, 1 / 3));
add("brick-rough", "Rough bricks", "Bricks & tiles", (u, v) => brick(u, v, 2, 6, 0.5) * (0.75 + 0.25 * fbm(u, v, 8, 3, 2)));
add("brick-herringbone", "Herringbone", "Bricks & tiles", (u, v) => {
  const x = u * 4, y = v * 4;
  const k = Math.floor(x + y), side = fr((x - y) / 2) < 0.5;
  const a = side ? fr(x + y) : fr(x - y);
  const b = side ? fr((x - y) / 2) * 2 : fr((x + y) / 2) * 2;
  return Math.min(ss(0, 0.1, a), ss(0, 0.1, 1 - a), ss(0, 0.05, fr(b)), ss(0, 0.05, 1 - fr(b))) * (k >= -1e9 ? 1 : 0);
});
add("brick-basket", "Basket weave tiles", "Bricks & tiles", (u, v) => {
  const c = sq(u, v, 2);
  const horiz = (c.i + c.j) % 2 === 0;
  const t = horiz ? fr((c.y + 0.5) * 3) : fr((c.x + 0.5) * 3);
  return Math.min(ss(0, 0.12, t), ss(0, 0.12, 1 - t), ss(0, 0.05, 0.5 - Math.abs(c.x)), ss(0, 0.05, 0.5 - Math.abs(c.y)));
});
add("tile-square", "Square tiles", "Bricks & tiles", (u, v) => brick(u, v, 3, 3, 0, 0.05));
add("tile-small", "Mosaic", "Bricks & tiles", (u, v) => brick(u, v, 6, 6, 0, 0.1) * (0.85 + 0.15 * hash(Math.floor(u * 6) % 6, Math.floor(v * 6))));
add("tile-penny", "Penny tiles", "Bricks & tiles", (u, v) => dot(hex(u, v, 4).r, 0.44, "flat"));
add("tile-hex", "Hexagon tiles", "Bricks & tiles", (u, v) => 1 - ss(0.44, 0.47, hex(u, v, 3).e));
add("tile-scale", "Fish scale tiles", "Bricks & tiles", (u, v) => {
  const x = fr(u * 4 + (Math.floor(v * 4) % 2) * 0.5) - 0.5, y = fr(v * 4);
  return ss(0.0, 0.12, 0.55 - Math.hypot(x, y - 0.0)) * 0.6 + 0.4 * clamp(y);
});
add("tile-cobble", "Cobblestones", "Bricks & tiles", (u, v) => {
  const c = cells(u, v, 4, 0.6);
  return ss(0.02, 0.14, c.d2 - c.d1) * (0.85 + 0.15 * c.id);
});
add("tile-flagstone", "Flagstones", "Bricks & tiles", (u, v) => {
  const c = cells(u, v, 3, 1);
  return ss(0.02, 0.06, c.d2 - c.d1) * (0.7 + 0.3 * fbm(u, v, 6, 3, c.id * 100));
});
add("tile-versailles", "Parquet", "Bricks & tiles", (u, v) => {
  const c = sq(u, v, 2);
  const horiz = (c.i + c.j) % 2 === 0;
  const t = horiz ? fr((c.y + 0.5) * 4) : fr((c.x + 0.5) * 4);
  return Math.min(ss(0, 0.08, t), ss(0, 0.08, 1 - t)) * (0.8 + 0.2 * wave((horiz ? c.x : c.y) * 6));
});

// Weaves (10)
add("weave-plain", "Plain weave", "Weaves", (u, v) => {
  const x = u * 4, y = v * 4;
  const over = (Math.floor(x) + Math.floor(y)) % 2 === 0;
  const a = wave(fr(x) / 2 + 0.25) * band(y, 0.8, 0.2), b = wave(fr(y) / 2 + 0.25) * band(x, 0.8, 0.2);
  return over ? Math.max(a, b * 0.5) : Math.max(b, a * 0.5);
});
add("weave-twill", "Twill", "Weaves", (u, v) => {
  const x = u * 4, y = v * 4;
  const over = wrap(Math.floor(x) - Math.floor(y), 4) < 2;
  return (over ? band(y, 0.85, 0.2) : band(x, 0.85, 0.2)) * (0.6 + 0.4 * wave(over ? fr(x) / 2 + 0.25 : fr(y) / 2 + 0.25));
});
add("weave-carbon", "Carbon fibre", "Weaves", (u, v) => {
  const x = u * 8, y = v * 8;
  const over = wrap(Math.floor(x) - Math.floor(y), 4) < 2;
  return over ? 0.6 + 0.4 * band(y * 3, 0.6, 0.3) : 0.4 + 0.4 * band(x * 3, 0.6, 0.3);
});
add("weave-basket", "Basket weave", "Weaves", (u, v) => {
  const x = u * 2, y = v * 2;
  const over = (Math.floor(x) + Math.floor(y)) % 2 === 0;
  return over ? band(fr(y) * 3, 0.8, 0.2) : band(fr(x) * 3, 0.8, 0.2);
});
add("weave-knit", "Knit", "Weaves", (u, v) => {
  const x = fr(u * 4) - 0.5, y = fr(v * 4);
  const leg = Math.abs(Math.abs(x) - 0.25 - (y - 0.5) * 0.3);
  return 1 - ss(0.1, 0.2, leg);
});
add("weave-rope", "Rope", "Weaves", (u, v) => wave(u * 4 + v * 4) * band(u * 2, 0.95, 0.2));
add("weave-chain", "Chain mail", "Weaves", (u, v) => {
  const d = hex(u, v, 3).r;
  return band(d * 2.4, 0.3, 0.1) * 0.8 + band(cells(u + 0.17, v + 0.1, 3, 0).d1 * 2.4, 0.3, 0.1) * 0.2;
});
add("weave-mesh", "Wire mesh", "Weaves", (u, v) => Math.max(band(u * 6, 0.2, 0.08) * (0.7 + 0.3 * wave(v * 3)), band(v * 6, 0.2, 0.08) * (0.7 + 0.3 * wave(u * 3 + 0.5))));
add("weave-burlap", "Burlap", "Weaves", (u, v) => {
  const x = u * 8, y = v * 8;
  const over = (Math.floor(x) + Math.floor(y)) % 2 === 0;
  return (over ? band(y, 0.7, 0.3) : band(x, 0.7, 0.3)) * (0.75 + 0.25 * fbm(u, v, 16, 2, 9));
});
add("weave-braid", "Braid", "Weaves", (u, v) => Math.max(band(v * 3 + 0.3 * Math.sin(TAU * u * 2), 0.3, 0.15), band(v * 3 + 0.3 * Math.sin(TAU * u * 2 + Math.PI), 0.3, 0.15) * 0.8));

// Stars & ornaments (14)
add("star-5", "Five-pointed stars", "Stars & ornaments", (u, v) => {
  const c = sq(u, v, 2);
  return 1 - ss(0.95, 1.05, starDist(c.x, -c.y, 5) / 0.42);
});
add("star-6", "Six-pointed stars", "Stars & ornaments", (u, v) => {
  const c = sq(u, v, 2);
  return 1 - ss(0.95, 1.05, starDist(c.x, c.y, 6, 0.55) / 0.42);
});
add("star-8", "Eight-pointed stars", "Stars & ornaments", (u, v) => {
  const c = sq(u, v, 2);
  return 1 - ss(0.95, 1.05, starDist(c.x, c.y, 8, 0.6) / 0.44);
});
add("star-domed", "Star bumps", "Stars & ornaments", (u, v) => {
  const c = sq(u, v, 2);
  return clamp(1 - starDist(c.x, -c.y, 5) / 0.44);
});
add("orn-cross", "Crosses", "Stars & ornaments", (u, v) => {
  const c = sq(u, v, 3);
  const ax = Math.abs(c.x), ay = Math.abs(c.y);
  return (ax < 0.1 && ay < 0.35) || (ay < 0.1 && ax < 0.35) ? 1 : 0;
});
add("orn-x", "X marks", "Stars & ornaments", (u, v) => {
  const c = sq(u, v, 3);
  const [x, y] = rot(c.x, c.y, 45);
  const ax = Math.abs(x), ay = Math.abs(y);
  return (ax < 0.09 && ay < 0.33) || (ay < 0.09 && ax < 0.33) ? 1 : 0;
});
add("orn-quatrefoil", "Quatrefoil", "Stars & ornaments", (u, v) => {
  const c = sq(u, v, 2);
  const r = Math.hypot(c.x, c.y), a = Math.atan2(c.y, c.x);
  return 1 - ss(0.0, 0.04, r - (0.25 + 0.12 * Math.abs(Math.cos(2 * a))));
});
add("orn-trefoil", "Trefoil", "Stars & ornaments", (u, v) => {
  const c = sq(u, v, 2);
  const r = Math.hypot(c.x, c.y), a = Math.atan2(c.y, c.x);
  return 1 - ss(0.0, 0.04, r - (0.22 + 0.14 * Math.abs(Math.cos(1.5 * a))));
});
add("orn-flower", "Flowers", "Stars & ornaments", (u, v) => {
  const c = sq(u, v, 2);
  const r = Math.hypot(c.x, c.y), a = Math.atan2(c.y, c.x);
  return clamp(1 - r / (0.2 + 0.2 * Math.abs(Math.cos(3 * a)))) ** 0.6;
});
add("orn-meander", "Key meander", "Stars & ornaments", (u, v) => {
  const x = Math.floor(fr(u * 2) * 8), y = Math.floor(fr(v * 2) * 8);
  const on = y === 0 || (x === 0 && y < 7) || (y === 6 && x < 6) || (x === 5 && y > 1 && y < 7) || (y === 2 && x > 1 && x < 6) || (x === 2 && y > 1 && y < 5);
  return on ? 1 : 0;
});
add("orn-truchet", "Truchet arcs", "Stars & ornaments", (u, v) => {
  const c = sq(u, v, 4);
  const flip = hash(wrap(c.i, 4), c.j, 11) < 0.5;
  const x = flip ? c.x : -c.x;
  const d = Math.min(Math.abs(Math.hypot(x - 0.5, c.y - 0.5) - 0.5), Math.abs(Math.hypot(x + 0.5, c.y + 0.5) - 0.5));
  return 1 - ss(0.08, 0.13, d);
});
add("orn-maze", "Maze", "Stars & ornaments", (u, v) => {
  const c = sq(u, v, 6);
  const flip = hash(wrap(c.i, 6), c.j, 21) < 0.5;
  const d = flip ? Math.abs(c.x - c.y) : Math.abs(c.x + c.y);
  return 1 - ss(0.08, 0.14, Math.min(d, Math.abs(d - 1)));
});
add("orn-hearts", "Hearts", "Stars & ornaments", (u, v) => {
  const c = sq(u, v, 2);
  const x = Math.abs(c.x) * 2.6, y = -c.y * 2.6 + 0.25;
  return (x * x + y * y - 0.3) ** 3 - x * x * y * y * y < 0 ? 1 : 0;
});
add("orn-moons", "Moons", "Stars & ornaments", (u, v) => {
  const c = sq(u, v, 2);
  return (Math.hypot(c.x, c.y) < 0.35 ? 1 : 0) * (Math.hypot(c.x - 0.14, c.y - 0.08) > 0.28 ? 1 : 0);
});

// Nature (16)
add("nat-stone", "Stone", "Nature", (u, v) => {
  const c = cells(u, v, 4);
  return ss(0.0, 0.15, c.d2 - c.d1) * (0.6 + 0.4 * fbm(u, v, 8, 4, 1));
});
add("nat-cracked", "Cracked earth", "Nature", (u, v) => {
  const c = cells(u, v, 5, 1, 4);
  return ss(0.01, 0.05, c.d2 - c.d1) * (0.85 + 0.15 * fbm(u, v, 10, 3, 2));
});
add("nat-leather", "Leather", "Nature", (u, v) => {
  const c = cells(u, v, 12, 1, 3);
  return 0.5 + 0.5 * ss(0.0, 0.12, c.d2 - c.d1) - 0.15 * fbm(u, v, 24, 2, 3);
});
add("nat-pebbles", "Pebbles", "Nature", (u, v) => {
  const c = cells(u, v, 5, 0.7, 6);
  return Math.sqrt(clamp(1 - (c.d1 / Math.max(0.2, (c.d1 + c.d2) / 2)) ** 2));
});
add("nat-sand", "Sand", "Nature", (u, v) => fbm(u, v, 16, 3, 7));
add("nat-stucco", "Stucco", "Nature", (u, v) => ss(0.45, 0.7, fbm(u, v, 6, 5, 8)));
add("nat-bark", "Bark", "Nature", (u, v) => {
  const n = fbm(u, v * 0.25, 6, 4, 9);
  return ss(0.25, 0.75, wave(u * 6 + n * 2)) * (0.7 + 0.3 * n);
});
add("nat-wood", "Wood grain", "Nature", (u, v) => wave(u * 5 + 1.5 * fbm(u, v * 0.3, 3, 3, 10)));
add("nat-marble", "Marble veins", "Nature", (u, v) => 1 - ss(0.0, 0.12, Math.abs(Math.sin(TAU * (u * 2 + 2 * fbm(u, v, 3, 5, 11))))));
add("nat-terrain", "Terrain", "Nature", (u, v) => fbm(u, v, 3, 6, 12));
add("nat-dunes", "Dunes", "Nature", (u, v) => wave(v * 4 + 1.2 * fbm(u, v, 2, 3, 13)) ** 1.5);
add("nat-coral", "Coral", "Nature", (u, v) => 1 - Math.abs(2 * fbm(u, v, 4, 4, 14) - 1) ** 0.5);
add("nat-sponge", "Sponge", "Nature", (u, v) => ss(0.48, 0.52, fbm(u, v, 6, 4, 15)));
add("nat-snake", "Snake skin", "Nature", (u, v) => {
  const c = cells(u, v * 1.6, 6, 0.3, 16);
  return clamp(1 - c.d1 * 1.8) * ss(0.02, 0.08, c.d2 - c.d1);
});
add("nat-croc", "Crocodile skin", "Nature", (u, v) => {
  const c = cells(u, v * 0.8, 4, 0.5, 17);
  return ss(0.02, 0.1, c.d2 - c.d1) * (0.8 + 0.2 * fbm(u, v, 12, 2, 17));
});
add("nat-lava", "Lava", "Nature", (u, v) => {
  const n = fbm(u, v, 4, 5, 18);
  return ss(0.35, 0.6, n) * (1 - 0.6 * ss(0.62, 0.7, n));
});

// Industrial (12)
add("ind-tread", "Tread plate", "Industrial", (u, v) => {
  const c = sq(u, v, 3);
  const [x, y] = rot(c.x, c.y, (c.i + c.j) % 2 ? 45 : -45);
  return 1 - ss(0.0, 0.05, Math.hypot(Math.max(0, Math.abs(x) - 0.25), y) - 0.07);
});
add("ind-antislip", "Anti-slip bars", "Industrial", (u, v) => {
  const c = sq(u, v, 3);
  const vert = (c.i + c.j) % 2 === 0;
  const x = vert ? c.x : c.y, y = vert ? c.y : c.x;
  return Math.abs(x) < 0.08 && Math.abs(y) < 0.3 ? 1 : 0;
});
add("ind-perforated", "Perforated", "Industrial", (u, v) => ss(0.28, 0.32, hex(u, v, 4).r));
add("ind-slots", "Slots", "Industrial", (u, v) => {
  const c = sq(u + (Math.floor(v * 4) % 2) * 0.25, v, 2);
  return ss(0.0, 0.04, Math.hypot(Math.max(0, Math.abs(c.x) - 0.25), c.y * 2) - 0.1);
});
add("ind-louvres", "Louvres", "Industrial", (u, v) => fr(v * 4) * band(u * 2, 0.75, 0.05));
add("ind-rivets", "Rivets", "Industrial", (u, v) => {
  const c = sq(u, v, 3);
  return dot(Math.hypot(c.x, c.y), 0.18, "dome");
});
add("ind-grating", "Grating", "Industrial", (u, v) => Math.max(band(u * 6, 0.25, 0.04), band(v * 2, 0.15, 0.04)));
add("ind-panels", "Riveted panels", "Industrial", (u, v) => {
  const c = sq(u, v, 2);
  const edge = 0.5 - Math.max(Math.abs(c.x), Math.abs(c.y));
  const r = Math.min(...[-0.38, 0.38].flatMap((a) => [-0.38, 0.38].map((b) => Math.hypot(c.x - a, c.y - b))));
  return 0.6 * ss(0.0, 0.03, edge) + 0.4 * dot(r, 0.05, "dome");
});
add("ind-heatsink", "Heat sink fins", "Industrial", (u) => band(u * 5, 0.3, 0.02));
add("ind-gear", "Gear teeth", "Industrial", (u, v) => clamp(band(u * 6, 0.5, 0.15) * 1.2) * ss(0.0, 0.15, Math.min(fr(v), 1 - fr(v))));
add("ind-cast", "Cast metal", "Industrial", (u, v) => 0.5 + 0.5 * (fbm(u, v, 20, 2, 19) - 0.5) + 0.3 * (fbm(u, v, 4, 2, 20) - 0.5));
add("ind-hammered", "Hammered metal", "Industrial", (u, v) => {
  const c = cells(u, v, 6, 0.9, 21);
  return clamp(c.d1 * 1.6);
});

// Noise (12)
add("noise-fuzzy", "Fuzzy", "Noise", (u, v) => hash(wrap(Math.floor(u * 40), 40), Math.floor(v * 40), 31));
add("noise-fuzzy-coarse", "Coarse fuzzy", "Noise", (u, v) => hash(wrap(Math.floor(u * 16), 16), Math.floor(v * 16), 32));
add("noise-soft", "Soft noise", "Noise", (u, v) => noise(u, v, 6, 33));
add("noise-clouds", "Clouds", "Noise", (u, v) => fbm(u, v, 3, 5, 34));
add("noise-ridged", "Ridges", "Noise", (u, v) => 1 - Math.abs(2 * fbm(u, v, 3, 4, 35) - 1));
add("noise-billow", "Billows", "Noise", (u, v) => Math.abs(2 * fbm(u, v, 3, 4, 36) - 1));
add("noise-turbulence", "Turbulence", "Noise", (u, v) => fbm(u + 0.3 * fbm(u, v, 2, 2, 37), v + 0.3 * fbm(u, v, 2, 2, 38), 4, 4, 39));
add("noise-worms", "Worms", "Noise", (u, v) => 1 - ss(0.0, 0.08, Math.abs(fbm(u, v, 4, 3, 40) - 0.5)));
add("noise-speckle", "Speckle", "Noise", (u, v) => (hash(wrap(Math.floor(u * 30), 30), Math.floor(v * 30), 41) > 0.85 ? 1 : 0));
add("noise-grain", "Fine grain", "Noise", (u, v) => fbm(u, v, 32, 2, 42));
add("noise-cells", "Cell noise", "Noise", (u, v) => clamp(cells(u, v, 8, 1, 43).d1 * 1.5));
add("noise-steps", "Stepped noise", "Noise", (u, v) => Math.floor(fbm(u, v, 3, 3, 44) * 5) / 4);

export const PATTERNS: readonly Pattern[] = P;

export function patternById(id: string | undefined): Pattern | undefined {
  return id ? P.find((p) => p.id === id) : undefined;
}

/** A pattern's small picture: grey levels w × w, a tile and a half across (to show how it repeats). */
export function patternPreview(p: Pattern, w = 56, tiles = 1.5): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * w * 4);
  for (let j = 0; j < w; j++)
    for (let i = 0; i < w; i++) {
      // (Lit from the upper left: a slope facing it lighter, so the relief reads, not only its height.)
      const u = (i / w) * tiles, v = ((w - 1 - j) / w) * tiles, e = tiles / w;
      const h = clamp(p.f(u, v));
      const dx = clamp(p.f(u + e, v)) - clamp(p.f(u - e, v)), dy = clamp(p.f(u, v + e)) - clamp(p.f(u, v - e));
      const g = clamp(0.25 + 0.55 * h - 1.2 * dx + 1.2 * dy) * 255;
      const o = 4 * (j * w + i);
      out[o] = out[o + 1] = out[o + 2] = g;
      out[o + 3] = 255;
    }
  return out;
}
