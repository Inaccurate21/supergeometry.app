// A sketch as a laser cuts it: the beam burns away a strip as wide as itself, half of it on each side of the line, so
// parts come out small and holes big. Here every outline is drawn half that strip outwards and every hole half of it
// inwards, and what is cut comes out the size it was drawn.

import type { SketchEntity, Vec2 } from "../doc/types";
import { offsetChain, offsetEntity } from "../sketch/edit";
import { arrangement, materialRegions, type Arrangement, type Loop } from "../sketch/regions";

const areaOf = (p: readonly Vec2[]) => Math.abs(p.reduce((s, a, i) => s + a[0] * p[(i + 1) % p.length][1] - a[1] * p[(i + 1) % p.length][0], 0)) / 2;
const roundOf = (p: readonly Vec2[]) => p.reduce((s, a, i) => s + Math.hypot(p[(i + 1) % p.length][0] - a[0], p[(i + 1) % p.length][1] - a[1]), 0);
/** The area the outermost line of some curves goes round. */
const outerArea = (es: SketchEntity[]) => Math.max(0, ...arrangement(es).regions.map((r) => areaOf(r.outer.poly)));

/** One closed line moved `d` outwards (less than 0: inwards). Null: nothing is left of it; undefined: it could not be. */
function moved(loop: Loop, arr: Arrangement, entities: SketchEntity[], d: number): SketchEntity[] | null | undefined {
  const was = areaOf(loop.poly);
  const want = was + roundOf(loop.poly) * d;
  if (d < 0 && want <= 0) return null;
  const right = (es: SketchEntity[] | null) => {
    if (!es?.length) return false;
    // (Corners give or take a little: a square's four, or a star's many.)
    return Math.abs(outerArea(es) - want) <= Math.abs(roundOf(loop.poly) * d) * 0.35 + 1e-6;
  };
  const ids = [...new Set(loop.pieces.map((p) => arr.prims[arr.pieces[p.piece].prim].src))];
  const own = entities.filter((e) => ids.includes(e.id));
  const tries: (() => SketchEntity[] | null)[] = [];
  // The curves themselves, moved: a circle stays a circle, an arc an arc.
  if (own.length === ids.length && Math.abs(outerArea(own) - was) < was * 1e-3)
    for (const s of [d, -d]) {
      if (own.length === 1) tries.push(() => { const e = offsetEntity(own[0], s); return e && [e]; });
      tries.push(() => offsetChain(own, own[0].id, s));
    }
  // Crossing curves cut into the shape: its outline as close points.
  const line = [{ id: "loop", kind: "polyline", points: loop.poly, closed: true } as SketchEntity];
  for (const s of [d, -d]) tries.push(() => offsetChain(line, "loop", s));
  for (const t of tries) {
    try {
      // (Moved, a chain of curves comes back with the ones it was made from.)
      const es = t()?.filter((e) => !own.includes(e)) ?? null;
      if (right(es)) return es;
    } catch {
      // (The next way.)
    }
  }
  return undefined;
}

/** The sketch's shapes for a beam `kerf` wide (mm). `kept`: outlines that could not be moved, left as drawn. `lost`: holes smaller than the beam. */
export function forLaser(entities: SketchEntity[], kerf: number): { curves: SketchEntity[]; kept: number; lost: number } {
  const real = entities.filter((e) => !e.construction);
  const out: SketchEntity[] = [];
  const arr = arrangement(real);
  let [kept, lost] = [0, 0];
  const put = (loop: Loop, d: number) => {
    const es = kerf > 0 ? moved(loop, arr, real, d) : null;
    if (es === null && kerf > 0) return void lost++;
    if (es) out.push(...es);
    else {
      if (kerf > 0) kept++;
      out.push({ id: `kept-${out.length}`, kind: "polyline", points: loop.poly, closed: true } as SketchEntity);
    }
  };
  for (const r of materialRegions(arr)) {
    put(r.outer, kerf / 2);
    for (const h of r.holes) put(h, -kerf / 2);
  }
  // (Each its own id: the file's writer keeps them apart.)
  return { curves: out.map((e, i) => ({ ...e, id: `cut-${i}` })), kept, lost };
}
