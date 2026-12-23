// A sketch pattern whose count is a variable (or a formula): kept with the sketch, so its copies are made again
// when the count comes to another number - six holes round a circle become eight when "n" does. (A sketch pattern
// was its copies and nothing more: the count could be typed once, and never follow anything.)
//
// The copies are curves of the sketch, each tied to its original by the same "pattern" link a plain pattern's
// copies have - named for their pattern, "rp-<pattern>-<copy>-<curve>", their links "rpc-...".

import type { BlockPlace, SketchConstraint, SketchEntity, SketchRepeat } from "../doc/types";
import { rotateXf, transformEntity, translateXf, type Xf } from "./edit";

export const REPEAT_PREFIX = "rp-";
const LINK_PREFIX = "rpc-";
/** No more copies than this from one pattern (a count that came to thousands by a slip). */
export const REPEAT_MOST = 500;

const mine = (id: string, r: SketchRepeat) => id.startsWith(`${REPEAT_PREFIX}${r.id}-`) || id.startsWith(`${LINK_PREFIX}${r.id}-`);

/** How many times the pattern's curves are there now, the originals counted (1: no copies). */
export function repeatCountNow(entities: SketchEntity[], r: SketchRepeat): number {
  const copies = new Set(entities.filter((e) => mine(e.id, r)).map((e) => e.id.slice(`${REPEAT_PREFIX}${r.id}-`.length).split("-")[0]));
  // (A copy taken out by hand is still one of the count.)
  for (const o of r.out ?? []) {
    const k = o.slice(0, o.indexOf("-"));
    if (Number(k) < Math.round(r.count)) copies.add(k);
  }
  return copies.size + 1;
}

/**
 * The sketch's patterns after an edit by hand: a copy that was there and is not any more, its original still there, is
 * noted as taken out. (Deleted, it came back the next time a size or a variable was changed: a hole left out on
 * purpose was cut after all.)
 */
export function notedOut(repeats: SketchRepeat[], was: SketchEntity[], now: SketchEntity[]): SketchRepeat[] {
  const had = new Set(was.map((e) => e.id));
  const has = new Set(now.map((e) => e.id));
  return repeats.map((r) => {
    const gone: string[] = [];
    for (let k = 1; k < Math.min(REPEAT_MOST, Math.round(r.count)); k++)
      r.src.forEach((s, i) => {
        const id = `${REPEAT_PREFIX}${r.id}-${k}-${i}`;
        if (had.has(id) && !has.has(id) && has.has(s)) gone.push(`${k}-${s}`);
      });
    return gone.length ? { ...r, out: [...new Set([...(r.out ?? []), ...gone])] } : r;
  });
}

/** A pattern with an original swapped for others (its pieces, once cut): what was taken out of it stays out. */
export function withSwapped(r: SketchRepeat, swap: (id: string) => string[] | undefined): SketchRepeat {
  const out = r.out?.flatMap((o) => {
    const cut = o.indexOf("-");
    return (swap(o.slice(cut + 1)) ?? [o.slice(cut + 1)]).map((s) => `${o.slice(0, cut)}-${s}`);
  });
  // (Once each: a corner rounded between two of its sides gives both the same new piece.)
  return { ...r, src: [...new Set(r.src.flatMap((s) => swap(s) ?? [s]))], ...(out ? { out: [...new Set(out)] } : {}) };
}

/**
 * Copy k of a block (1: its first place) as one motion the pattern link knows: a shift (`at`: by how much), or a turn
 * of `turn` degrees round `at` - any move with a turn in the plane is a turn round some point.
 */
export function placeMotion(r: SketchRepeat, k: number): { at: [number, number]; turn: number } | null {
  const pl = r.places?.[k - 1];
  const b = r.base ?? [0, 0];
  if (!pl) return null;
  const t = ((((pl.rot % 360) + 540) % 360) - 180) * (Math.PI / 180);
  if (Math.abs(t) < 1e-9) return { at: [pl.at[0] - b[0], pl.at[1] - b[1]], turn: 0 };
  // The point c that turning b round by t brings to pl.at: (I - R)c = at - R b.
  const [cs, sn] = [Math.cos(t), Math.sin(t)];
  const rx = pl.at[0] - (cs * b[0] - sn * b[1]);
  const ry = pl.at[1] - (sn * b[0] + cs * b[1]);
  const [a11, a12, a21, a22] = [1 - cs, sn, -sn, 1 - cs];
  const det = a11 * a22 - a12 * a21;
  return { at: [(a22 * rx - a12 * ry) / det, (a11 * ry - a21 * rx) / det], turn: (t * 180) / Math.PI };
}

/** A new block of these curves, placed by `base` (no copies yet). */
export function makeBlock(id: string, name: string, src: string[], base: [number, number]): SketchRepeat {
  return { id, kind: "place", name, src, base, places: [], count: 1, countExpr: "1" };
}

/** A block copy's motion of the plane: p ↦ at + R(rot) · scale · (flip) · (p − base). */
export function blockXf(base: [number, number], pl: BlockPlace): Xf {
  const t = (pl.rot * Math.PI) / 180;
  const [c, s] = [Math.cos(t), Math.sin(t)];
  const k = pl.scale ?? 1;
  return (p) => {
    const x = (p[0] - base[0]) * k;
    const y = (p[1] - base[1]) * k * (pl.flip ? -1 : 1);
    return [pl.at[0] + c * x - s * y, pl.at[1] + s * x + c * y];
  };
}

/** The block with one more copy, its base point at `at`, turned `rot` degrees (scaled and mirrored, if asked). */
export function placeBlock(r: SketchRepeat, at: [number, number], rot = 0, scale = 1, flip = false): SketchRepeat {
  const pl: BlockPlace = { at, rot, ...(Math.abs(scale - 1) > 1e-9 ? { scale } : {}), ...(flip ? { flip: true } : {}) };
  const places = [...(r.places ?? []), pl];
  return { ...r, places, count: places.length + 1, countExpr: String(places.length + 1) };
}

/** The pattern's copies and their links, for its originals as they are now. */
export function repeatCurves(entities: SketchEntity[], r: SketchRepeat): { curves: SketchEntity[]; links: SketchConstraint[] } {
  // (Each copy named by its original's place in the pattern's list, also when one before it was deleted: the copies
  // of the others were renamed one down, and what was tied to a copy went to another curve's copy.)
  const src = r.src.map((id) => entities.find((e) => e.id === id));
  const n = Math.max(1, Math.min(REPEAT_MOST, Math.round(r.count)));
  const curves: SketchEntity[] = [];
  const links: SketchConstraint[] = [];
  const full = Math.abs(Math.abs(r.angle ?? 0) - 360) < 1e-6;
  const turn = (r.angle ?? 0) / (full ? n : Math.max(1, n - 1));
  for (let k = 1; k < n; k++) {
    src.forEach((e, i) => {
      if (!e || r.out?.includes(`${k}-${e.id}`)) return;
      const id = `${REPEAT_PREFIX}${r.id}-${k}-${i}`;
      const base = { id: `${LINK_PREFIX}${r.id}-${k}-${i}`, type: "pattern" as const, curves: [e.id, id], ...(e.kind === "ellipse" ? { lean: true } : {}) };
      if (r.kind === "place") {
        const pl = r.places?.[k - 1];
        if (pl && (pl.flip || (pl.scale !== undefined && Math.abs(pl.scale - 1) > 1e-9))) {
          // Scaled or mirrored: not a shift or a turn, so tied by the same link a mirrored copy has - it is the
          // original moved that way, as the original is now.
          const b = r.base ?? [0, 0];
          curves.push({ ...transformEntity(e, blockXf(b, pl), true), id });
          links.push({ id: base.id, type: "follow", curves: [e.id, id], how: { block: { ...pl, base: b } } });
          return;
        }
        const m = placeMotion(r, k);
        if (!m) return;
        const xf = m.turn ? rotateXf(m.at, (m.turn * Math.PI) / 180) : translateXf(m.at[0], m.at[1]);
        curves.push({ ...transformEntity(e, xf, true), id });
        links.push(m.turn ? { ...base, turn: true, at: m.at, value: m.turn } : { ...base, at: m.at });
        return;
      }
      const xf = r.kind === "linear" ? translateXf(r.step![0] * k, r.step![1] * k) : rotateXf(r.at!, (turn * k * Math.PI) / 180);
      curves.push({ ...transformEntity(e, xf, true), id });
      links.push(r.kind === "linear" ? { ...base, at: [r.step![0] * k, r.step![1] * k] } : { ...base, turn: true, at: r.at!, value: turn * k });
    });
  }
  return { curves, links };
}

/**
 * The sketch's curves and constraints with each pattern's copies as many as its count says. A pattern whose copies
 * are that many already is left as it is (its copies follow their originals by their links); one whose originals
 * are all gone goes, its copies staying as plain curves. Null: nothing to change.
 */
export function applyRepeats(entities: SketchEntity[], constraints: SketchConstraint[], repeats: SketchRepeat[] | undefined, force = false): { entities: SketchEntity[]; constraints: SketchConstraint[] } | null {
  if (!repeats?.length) return null;
  let changed = false;
  for (const r of repeats) {
    const want = Math.max(1, Math.min(REPEAT_MOST, Math.round(r.count)));
    if (!force && repeatCountNow(entities, r) === want) continue;
    if (!r.src.some((id) => entities.some((e) => e.id === id))) continue;
    const base = entities.filter((e) => !mine(e.id, r));
    const made = repeatCurves(base, r);
    entities = [...base, ...made.curves];
    const gone = (c: SketchConstraint) => mine(c.id, r) || [...(c.curves ?? []), ...(c.pts ?? []).map((q) => q.e)].some((id) => mine(id, r) && !made.curves.some((e) => e.id === id));
    constraints = [...constraints.filter((c) => !gone(c)), ...made.links];
    changed = true;
  }
  return changed ? { entities, constraints } : null;
}
