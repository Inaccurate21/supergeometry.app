// A sketch printed at its true size (Sketch › Print 1:1): a template to cut round, drill through or check a part
// against. Its curves as SVG paths in sketch millimetres, y up, for the print window (ui/plot).

import type { SketchEntity, Vec2 } from "../doc/types";
import { entityPrims, samplePrim } from "./curves";

/** The sketch's curves as polylines (construction curves left out unless asked for), in sketch mm. */
export function printPaths(entities: SketchEntity[], withConstruction = false): { pts: Vec2[]; construction: boolean }[] {
  const out: { pts: Vec2[]; construction: boolean }[] = [];
  for (const e of entities) {
    if (e.kind === "point") continue;
    if (e.construction && !withConstruction) continue;
    for (const p of entityPrims(e)) {
      const segs = p.t === "line" ? 1 : p.t === "spline" ? undefined : Math.max(24, Math.ceil(Math.abs(p.sweep) / (Math.PI / 90)));
      const pts = samplePrim(p, 0, 1, segs);
      if (pts.length > 1) out.push({ pts, construction: !!e.construction });
    }
  }
  return out;
}

/** The bounds of what is printed: [min, max], or null for nothing. */
export function printExtents(entities: SketchEntity[], withConstruction = false): [Vec2, Vec2] | null {
  let lo: Vec2 = [Infinity, Infinity];
  let hi: Vec2 = [-Infinity, -Infinity];
  for (const { pts } of printPaths(entities, withConstruction))
    for (const [x, y] of pts) {
      lo = [Math.min(lo[0], x), Math.min(lo[1], y)];
      hi = [Math.max(hi[0], x), Math.max(hi[1], y)];
    }
  return Number.isFinite(lo[0]) ? [lo, hi] : null;
}

const n4 = (v: number) => String(Math.round(v * 1e4) / 1e4);

/**
 * The SVG of the curves, in sketch mm (y up: the print window turns it over). `lwScale`: paper mm per sketch mm,
 * so the lines print 0.25 mm wide (construction curves dashed, thinner) at any scale.
 */
export function printBody(entities: SketchEntity[], lwScale: number, withConstruction = false, color = "#000"): string {
  const w = 0.25 / (lwScale || 1);
  return printPaths(entities, withConstruction)
    .map(({ pts, construction }) => {
      const d = pts.map((p, i) => `${i ? "L" : "M"}${n4(p[0])} ${n4(p[1])}`).join("");
      return construction
        ? `<path d="${d}" fill="none" stroke="${color}" stroke-width="${n4(w * 0.6)}" stroke-dasharray="${n4(w * 8)} ${n4(w * 6)}"/>`
        : `<path d="${d}" fill="none" stroke="${color}" stroke-width="${n4(w)}" stroke-linejoin="round" stroke-linecap="round"/>`;
    })
    .join("");
}
