// Run: npx tsx tests/patterns.test.ts
//
// Surface patterns (asked for 26.12: "150 structures to choose from, on surfaces and walls, more 3D, with a preview"):
// 160 of them, each named once, each a height from 0 to 1 that meets itself across a tile (no seam where it closes
// round a cylinder); laid on a box they raise it by up to their depth; kept to one face, the rest of the box stays
// where it was and the mesh stays closed; round an axis, a cylinder's skin meets itself.
import { check, done } from "./kit";
import { PATTERNS, PATTERN_GROUPS, patternPreview } from "../src/io/patterns";
import { faceMask, textured } from "../src/io/texture";

check("at least 150 patterns", PATTERNS.length >= 150, PATTERNS.length);
check("each with its own id and name", new Set(PATTERNS.map((p) => p.id)).size === PATTERNS.length && new Set(PATTERNS.map((p) => p.name)).size === PATTERNS.length);
check("every kind has some", PATTERN_GROUPS.every((g) => PATTERNS.filter((p) => p.group === g).length >= 8), PATTERN_GROUPS.map((g) => `${g}: ${PATTERNS.filter((p) => p.group === g).length}`));
const bad: string[] = [], seams: string[] = [], flat: string[] = [];
for (const p of PATTERNS) {
  let lo = 9, hi = -9, s = 0, s2 = 0, n = 0, seam = 0;
  for (let j = 0; j < 50; j++)
    for (let i = 0; i < 50; i++) {
      const h = p.f(i / 37, j / 41);
      if (!Number.isFinite(h)) bad.push(`${p.id} at ${i},${j}`);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
      s += h;
      s2 += h * h;
      n++;
    }
  for (let j = 0; j < 60; j++) seam = Math.max(seam, Math.abs(p.f(0.0003, j / 17) - p.f(1.0003, j / 17)), Math.abs(p.f(0.37, j / 17) - p.f(2.37, j / 17)));
  if (lo < -1e-9 || hi > 1 + 1e-9) bad.push(`${p.id}: ${lo}..${hi}`);
  if (seam > 0.02) seams.push(`${p.id}: ${seam.toFixed(2)}`);
  if (Math.sqrt(s2 / n - (s / n) ** 2) < 0.08) flat.push(p.id);
}
check("every height between 0 and 1, a number", bad.length === 0, bad.slice(0, 5));
check("every pattern meets itself across a tile (no seam round a cylinder)", seams.length === 0, seams);
check("none of them flat", flat.length === 0, flat);
const pic = patternPreview(PATTERNS[0], 32);
check("a pattern's small picture: 32 × 32, not all one grey", pic.length === 32 * 32 * 4 && new Set(Array.from(pic.filter((_, i) => i % 4 === 0))).size > 10);

// A 20 mm box, its 12 triangles; face runs in index units, two triangles each (as the export's mesh gives them).
function box(a: number) {
  const v: number[] = [];
  for (const z of [0, a]) for (const y of [0, a]) for (const x of [0, a]) v.push(x, y, z);
  const f = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  const t: number[] = [];
  for (const [p, q, r, s] of f) t.push(p, q, r, p, r, s);
  return { positions: v, indices: t, faces: f.map((_, i) => [i * 6, 6] as [number, number]) };
}
const closed = (m: { indices: number[] }) => {
  const e = new Map<string, number>();
  for (let t = 0; t < m.indices.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = m.indices[t + k], b = m.indices[t + ((k + 1) % 3)];
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      e.set(key, (e.get(key) ?? 0) + 1);
    }
  return [...e.values()].every((n) => n === 2);
};
const cube = box(20);
const spec = { kind: "pattern" as const, pattern: "knurl-45", depth: 0.8, size: 4, detail: 16, skipBottom: true };
const k = textured(cube, spec);
let most = 0;
for (let i = 0; i < k.positions.length / 3; i++) {
  const [x, y, z] = [k.positions[3 * i], k.positions[3 * i + 1], k.positions[3 * i + 2]];
  most = Math.max(most, -x, x - 20, -y, y - 20, z - 20);
}
check("knurled box: fine (thousands of triangles), still closed", k.indices.length / 3 > 5000 && closed(k), k.indices.length / 3);
check("...raised by up to its depth (0.8 mm), not more", most > 0.6 && most <= 0.8 + 1e-9, most);
let under = 0;
for (let i = 0; i < k.positions.length / 3; i++) if (Math.abs(k.positions[3 * i + 2]) < 1e-9) under++;
check("...its bottom left flat on the bed", under > 50, under);

// Only the top face (face 1, z = 20).
const top = textured(cube, spec, faceMask(12, [cube.faces[1]]));
let off = 0, up = 0;
for (let i = 0; i < top.positions.length / 3; i++) {
  const [x, y, z] = [top.positions[3 * i], top.positions[3 * i + 1], top.positions[3 * i + 2]];
  if (z > 20 + 1e-6) up++;
  if (x < -1e-9 || x > 20 + 1e-9 || y < -1e-9 || y > 20 + 1e-9) off++;
}
check("on the top face only: the top raised, the sides not moved out", up > 100 && off === 0, { up, off });
check("...and the mesh still closed where the top meets the sides", closed(top));

// Inverted: sunk into the surface instead (everything stays within the box's top... raised by depth minus height).
const inv = textured(cube, { ...spec, invert: true }, faceMask(12, [cube.faces[1]]));
check("inverted: other heights than the pattern's own", inv.positions.some((v, i) => Math.abs(v - top.positions[i]) > 0.1));

// A cylinder (r 10, 20 high, 48 sides) wound round with ribs: the same depth on either side of where it closes.
function cylinder(r: number, h: number, n: number) {
  const v: number[] = [];
  const t: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    v.push(r * Math.cos(a), r * Math.sin(a), 0, r * Math.cos(a), r * Math.sin(a), h);
  }
  v.push(0, 0, 0, 0, 0, h);
  const c0 = 2 * n, c1 = 2 * n + 1;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    t.push(2 * i, 2 * j, 2 * j + 1, 2 * i, 2 * j + 1, 2 * i + 1, c0, 2 * j, 2 * i, c1, 2 * i + 1, 2 * j + 1);
  }
  return { positions: v, indices: t };
}
const cyl = cylinder(10, 20, 48);
const wound = textured(cyl, { kind: "pattern", pattern: "ribs-round", depth: 1, size: 3, detail: 16, skipBottom: true, mapping: "cylinder" });
const at = (ang: number) => {
  let best = 9, d = 0;
  for (let i = 0; i < wound.positions.length / 3; i++) {
    const [x, y, z] = [wound.positions[3 * i], wound.positions[3 * i + 1], wound.positions[3 * i + 2]];
    if (Math.abs(z - 10) > 0.5) continue;
    const a = Math.atan2(y, x);
    const da = Math.abs(Math.atan2(Math.sin(a - ang), Math.cos(a - ang)));
    if (da < best) (best = da), (d = Math.hypot(x, y) - 10);
  }
  return d;
};
check("round an axis: just either side of where it closes, the same depth", Math.abs(at(Math.PI - 0.01) - at(-Math.PI + 0.01)) < 0.15, [at(Math.PI - 0.01), at(-Math.PI + 0.01)]);
check("...and a closed mesh", closed(wound));
done();
