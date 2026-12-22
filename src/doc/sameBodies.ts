// Find Identical Bodies: bodies that are the same part however they are placed or turned - the same volume, the same
// surface area and the same inertia about their own centre (its three principal moments, which no move or turn
// changes). A part drawn twice, a copy forgotten, the bolts of a model counted.

import type { BodyProps } from "../kernel/protocol";

/** The three principal moments of a symmetric 3×3 tensor (row by row), smallest first. */
export function principalMoments(t: number[]): [number, number, number] {
  // (Symmetric: the upper half read, the lower is the same.)
  const [a, d, g, , e, h, , , i] = t;
  const p1 = d * d + g * g + h * h;
  if (p1 < 1e-30 * (a * a + e * e + i * i + 1e-300)) return [a, e, i].sort((x, y) => x - y) as [number, number, number];
  const q = (a + e + i) / 3;
  const p2 = (a - q) ** 2 + (e - q) ** 2 + (i - q) ** 2 + 2 * p1;
  const p = Math.sqrt(p2 / 6);
  const B = [a - q, d, g, d, e - q, h, g, h, i - q].map((x) => x / p);
  const det = B[0] * (B[4] * B[8] - B[5] * B[7]) - B[1] * (B[3] * B[8] - B[5] * B[6]) + B[2] * (B[3] * B[7] - B[4] * B[6]);
  const r = Math.max(-1, Math.min(1, det / 2));
  const phi = Math.acos(r) / 3;
  const l1 = q + 2 * p * Math.cos(phi);
  const l3 = q + 2 * p * Math.cos(phi + (2 * Math.PI) / 3);
  const l2 = 3 * q - l1 - l3;
  return [l1, l2, l3].sort((x, y) => x - y) as [number, number, number];
}

/** Groups of two or more bodies that match (within `tol`, a share of the size: 1e-4 is a ten-thousandth). */
export function identicalGroups(props: BodyProps[], tol = 1e-4): string[][] {
  const key = props.map((p) => ({ id: p.id, v: Math.abs(p.volume), a: p.area, m: p.inertia ? principalMoments(p.inertia) : null }));
  const same = (x: number, y: number) => Math.abs(x - y) <= tol * Math.max(Math.abs(x), Math.abs(y), 1e-12);
  const groups: string[][] = [];
  const used = new Set<string>();
  for (const p of key) {
    if (used.has(p.id) || !(p.v > 0)) continue;
    const g = [p.id];
    for (const q of key) {
      if (q === p || used.has(q.id)) continue;
      if (!same(p.v, q.v) || !same(p.a, q.a)) continue;
      if (p.m && q.m && !p.m.every((x, k) => Math.abs(x - q.m![k]) <= tol * 10 * Math.max(...p.m!.map(Math.abs), 1e-12))) continue;
      g.push(q.id);
    }
    if (g.length > 1) {
      for (const id of g) used.add(id);
      groups.push(g);
    }
  }
  return groups;
}
