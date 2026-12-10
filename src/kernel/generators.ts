// The shapes the generators make (Knurl, Pulley & Belt, Print-in-place Hinge, Print Supports): their outlines and
// points as plain numbers. The engine (kernel/engine.ts) makes solids of them.

export type P2 = [number, number];

/** A knurled round's outline: `n` teeth (a V each) `depth` deep round a circle of radius `r`. */
export function knurlOutline(r: number, n: number, depth: number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const b = ((i + 0.5) / n) * Math.PI * 2;
    out.push([r * Math.cos(a), r * Math.sin(a)], [(r - depth) * Math.cos(b), (r - depth) * Math.sin(b)]);
  }
  return out;
}

/** How many teeth a knurl of this pitch has round it (even, at least 6). */
export function knurlTeeth(diameter: number, pitch: number): number {
  return Math.max(6, 2 * Math.round((Math.PI * diameter) / pitch / 2));
}

/** A timing pulley for a 2 mm pitch belt (as GT2): its pitch and outside diameters. */
export function pulleySizes(teeth: number, pitch = 2): { pitchD: number; outsideD: number } {
  const pitchD = (teeth * pitch) / Math.PI;
  return { pitchD, outsideD: pitchD - 0.508 };
}

/** The pulley's outline: the outside circle with a round groove for each tooth of the belt. */
export function pulleyOutline(teeth: number, pitch = 2): P2[] {
  const { outsideD } = pulleySizes(teeth, pitch);
  const R = outsideD / 2;
  const grooveR = 0.555 * (pitch / 2);
  const depth = 0.75 * (pitch / 2);
  const half = grooveR / R;
  const per = 16;
  const out: P2[] = [];
  for (let i = 0; i < teeth * per; i++) {
    const t = (i / (teeth * per)) * Math.PI * 2;
    // (How far from the nearest groove's middle, as an angle.)
    const k = (t / (Math.PI * 2)) * teeth;
    const phi = ((k - Math.round(k)) / teeth) * Math.PI * 2;
    const g = Math.abs(phi) < half ? Math.sqrt(1 - (phi / half) ** 2) : 0;
    const r = R - depth * g;
    out.push([r * Math.cos(t), r * Math.sin(t)]);
  }
  return out;
}

/** The length of an open belt round two pulleys (pitch diameters) this far apart. */
export function beltLength(d1: number, d2: number, centres: number): number {
  return 2 * centres + (Math.PI * (d1 + d2)) / 2 + (d1 - d2) ** 2 / (4 * centres);
}

/** The outline of two discs together (a belt's loop round two pulleys): the convex hull of both circles. */
export function twoCircleHull(r1: number, c2: P2, r2: number, per = 96): P2[] {
  const pts: P2[] = [];
  for (let i = 0; i < per; i++) {
    const t = (i / per) * Math.PI * 2;
    pts.push([r1 * Math.cos(t), r1 * Math.sin(t)], [c2[0] + r2 * Math.cos(t), c2[1] + r2 * Math.sin(t)]);
  }
  return convexHull(pts);
}

/** The convex hull of points (anticlockwise, monotone chain). */
export function convexHull(pts: P2[]): P2[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: P2[] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 1e-12) lower.pop();
    lower.push(q);
  }
  const upper: P2[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 1e-12) upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** A hinge's knuckles along its length: [from, to] of each, the first (and every other) the fixed leaf's. */
export function knuckleSpans(length: number, count: number, gap: number): [number, number][] {
  const n = Math.max(3, Math.round(count) | 1);
  const s = length / n;
  return Array.from({ length: n }, (_, i): [number, number] => [i * s + (i > 0 ? gap / 2 : 0), (i + 1) * s - (i < n - 1 ? gap / 2 : 0)]);
}

type V3 = [number, number, number];

/**
 * Where supports go under a mesh: a point on each downward face (steeper than `angle` from the vertical, so more
 * overhanging) on a grid `spacing` apart, and how far down its column goes - to the part below it or the bed (the
 * lowest point of all). Up is +Z. At most `max` of them.
 */
export function supportSpots(vertices: ArrayLike<number>, triangles: ArrayLike<number>, angleDeg: number, spacing: number, max = 800): { top: V3; foot: number }[] {
  const nTri = triangles.length / 3;
  const v = (i: number): V3 => [vertices[3 * i], vertices[3 * i + 1], vertices[3 * i + 2]];
  let minZ = Infinity;
  for (let i = 0; i < vertices.length / 3; i++) minZ = Math.min(minZ, vertices[3 * i + 2]);
  const tris: [V3, V3, V3][] = [];
  for (let t = 0; t < nTri; t++) tris.push([v(triangles[3 * t]), v(triangles[3 * t + 1]), v(triangles[3 * t + 2])]);
  // (Faces that point down more steeply than the angle given: their normal's Z below -sin of it.)
  const limit = -Math.sin(((90 - angleDeg) * Math.PI) / 180);
  const zAt = (tri: [V3, V3, V3], x: number, y: number): number | null => {
    const [a, b, c] = tri;
    const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(d) < 1e-12) return null;
    const l1 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d;
    const l2 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d;
    const l3 = 1 - l1 - l2;
    if (l1 < -1e-9 || l2 < -1e-9 || l3 < -1e-9) return null;
    return l1 * a[2] + l2 * b[2] + l3 * c[2];
  };
  const out: { top: V3; foot: number }[] = [];
  const seen = new Set<string>();
  for (const tri of tris) {
    const [a, b, c] = tri;
    const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const w: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n: V3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const L = Math.hypot(...n);
    if (!(L > 0) || n[2] / L > limit) continue;
    // (Not the part's bottom, lying on the bed already.)
    if (Math.max(a[2], b[2], c[2]) < minZ + 0.3) continue;
    const x0 = Math.ceil(Math.min(a[0], b[0], c[0]) / spacing);
    const x1 = Math.floor(Math.max(a[0], b[0], c[0]) / spacing);
    const y0 = Math.ceil(Math.min(a[1], b[1], c[1]) / spacing);
    const y1 = Math.floor(Math.max(a[1], b[1], c[1]) / spacing);
    for (let i = x0; i <= x1; i++)
      for (let j = y0; j <= y1; j++) {
        const x = i * spacing;
        const y = j * spacing;
        const z = zAt(tri, x, y);
        if (z === null || z < minZ + 0.3) continue;
        const key = `${i},${j},${Math.round(z / spacing)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        // Down from it: the highest part of the mesh under it, else the bed.
        let foot = minZ;
        for (const other of tris) {
          if (other === tri) continue;
          const zz = zAt(other, x, y);
          if (zz !== null && zz < z - 0.2 && zz > foot) foot = zz;
        }
        if (z - foot < 0.6) continue;
        out.push({ top: [x, y, z], foot });
        if (out.length >= max) return out;
      }
  }
  return out;
}
