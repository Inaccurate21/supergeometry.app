// Router bit profiles for an outside edge: what a bit with a bearing takes off the corner between two faces at right
// angles. In the corner's own coordinates: x into the material along the first (reference) face, y into it along the
// second, the edge at 0, 0. Each profile is a path from a point on the first face (y 0) to a point on the second
// (x 0) through the material; what lies between it and the corner is taken. Our own.

export type RouterKind = "roundover" | "cove" | "chamfer" | "ogee" | "rabbet";

export type ProfileStep = { to: [number, number]; mid?: [number, number] };

export interface RouterProfile {
  start: [number, number];
  steps: ProfileStep[];
  /** How far it reaches along each face. */
  across: number;
  down: number;
}

const C = Math.SQRT1_2;

export function routerFault(kind: RouterKind, size: number, size2?: number): string | null {
  if (!(size > 0)) return "The bit needs a size";
  if (kind === "rabbet" && !((size2 ?? size) > 0)) return "The rabbet needs a depth";
  return null;
}

/** The path for a bit of `size` (a radius; a chamfer's leg; a rabbet's width, `size2` its depth). */
export function routerProfile(kind: RouterKind, size: number, size2?: number): RouterProfile {
  const bad = routerFault(kind, size, size2);
  if (bad) throw new Error(bad);
  const r = size;
  switch (kind) {
    case "roundover":
      // A quarter round, its middle at r, r: the corner rounded over.
      return { start: [r, 0], steps: [{ mid: [r - r * C, r - r * C], to: [0, r] }], across: r, down: r };
    case "cove":
      // A quarter round, its middle on the edge: a hollow.
      return { start: [r, 0], steps: [{ mid: [r * C, r * C], to: [0, r] }], across: r, down: r };
    case "chamfer":
      return { start: [r, 0], steps: [{ to: [0, r] }], across: r, down: r };
    case "ogee":
      // A hollow from the first face, turning into a round down to the second: an S, 2 r each way.
      return { start: [2 * r, 0], steps: [{ mid: [r + r * C, r * C], to: [r, r] }, { mid: [r - r * C, 2 * r - r * C], to: [0, 2 * r] }], across: 2 * r, down: 2 * r };
    case "rabbet": {
      const d = size2 ?? size;
      return { start: [r, 0], steps: [{ to: [r, d] }, { to: [0, d] }], across: r, down: d };
    }
  }
}

/** The area a profile takes off (mm²): the shoelace sum, arcs by their segments. */
export function profileArea(p: RouterProfile): number {
  const pts: [number, number][] = [[0, 0], p.start];
  let at = p.start;
  for (const s of p.steps) {
    if (s.mid) {
      // The circle through at, mid, to; the arc sampled finely.
      const [ax, ay] = at;
      const [bx, by] = s.mid;
      const [cx, cy] = s.to;
      const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
      const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d;
      const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d;
      const a0 = Math.atan2(ay - uy, ax - ux);
      const am = Math.atan2(by - uy, bx - ux);
      const a1 = Math.atan2(cy - uy, cx - ux);
      const R = Math.hypot(ax - ux, ay - uy);
      // (The way round that passes the middle point.)
      const norm = (x: number) => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      const ccw = norm(am - a0) < norm(a1 - a0);
      const sweep = ccw ? norm(a1 - a0) : -norm(a0 - a1);
      for (let i = 1; i <= 64; i++) pts.push([ux + R * Math.cos(a0 + (sweep * i) / 64), uy + R * Math.sin(a0 + (sweep * i) / 64)]);
    } else pts.push(s.to);
    at = s.to;
  }
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    a += x0 * y1 - x1 * y0;
  }
  return Math.abs(a / 2);
}
