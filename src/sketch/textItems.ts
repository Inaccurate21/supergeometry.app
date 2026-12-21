// Texts that can be opened again. A text placed in a sketch is its curves (lines, arcs, splines: what is extruded),
// and one entry in the sketch's `texts` that says what was typed. The curves are named for the text and for the
// letter they belong to ("tx-<text>-<letter>-<n>"), so that a text whose words are changed keeps the names of the
// letters that stay, and the steps built on those letters still find them.
//
// Nothing here loads a font: the curves are made in sketch/text.ts, and this file only keeps the two in step.

import type { Feature, RegionRef, SketchEntity, SketchRepeat, SketchText, Vec2 } from "../doc/types";
import { REPEAT_PREFIX } from "./repeat";
import { pointInPoly } from "./curves";
import { arrangement, materialRegions, pointInRegion, regionRef, resolveRegion, type Arrangement, type Region } from "./regions";

export const TEXT_PREFIX = "tx-";

/** The name of a text's curve: `local` is "<letter>-<n>". */
export const textCurveId = (item: string, local: string): string => `${TEXT_PREFIX}${item}-${local}`;

/** The text a curve was made for (by its name alone: the sketch may no longer keep that text), or null. */
export function textIdOf(entityId: string): string | null {
  if (!entityId.startsWith(TEXT_PREFIX)) return null;
  const parts = entityId.split("-");
  return parts.length === 4 ? parts[1] : null;
}

/** Which letter of its text a curve belongs to (its place among the characters typed). */
const letterOf = (entityId: string): number => Number(entityId.split("-")[2]);

/** The text of the sketch that a curve belongs to, or undefined. */
export function textOfCurve(texts: SketchText[] | undefined, entityId: string): SketchText | undefined {
  const id = texts?.length ? textIdOf(entityId) : null;
  return id ? texts!.find((t) => t.id === id) : undefined;
}

/** The curves of one text among a sketch's. */
export const curvesOfText = (entities: SketchEntity[], textId: string): SketchEntity[] => entities.filter((e) => textIdOf(e.id) === textId);

/** The points a curve is given by, and its sizes (a circle's radius). */
function marks(e: SketchEntity): { pts: Vec2[]; sizes: number[] } {
  switch (e.kind) {
    case "line":
      return { pts: [e.a, e.b], sizes: [] };
    case "arc":
      return { pts: [e.a, e.m, e.b], sizes: [] };
    case "circle":
      return { pts: [e.center], sizes: [e.radius] };
    case "spline":
    case "polyline":
      return { pts: e.points, sizes: [] };
    case "ellipse":
      return { pts: [e.center], sizes: [e.rx, e.ry] };
    case "rect":
      return { pts: [e.center], sizes: [e.w, e.h] };
    case "polygon":
      return { pts: [e.center], sizes: [e.radius] };
    // (This fork's own kinds: a point; any other has nothing to compare by.)
    case "point":
      return { pts: [e.at], sizes: [] };
    default:
      return { pts: [], sizes: [] };
  }
}

/** A move, a turn and a change of size, all at once: z -> a*z + b, as complex numbers. */
export interface Similar {
  a: Vec2;
  b: Vec2;
}

const mul = (p: Vec2, q: Vec2): Vec2 => [p[0] * q[0] - p[1] * q[1], p[0] * q[1] + p[1] * q[0]];
export const applySimilar = (s: Similar, p: Vec2): Vec2 => {
  const m = mul(s.a, p);
  return [m[0] + s.b[0], m[1] + s.b[1]];
};

/**
 * How `now` is `was` moved, turned and made bigger or smaller as a whole - the same curves, each of the same kind,
 * every point of them carried the same way. Null: not that (a curve gone or added, one changed on its own, a mirror
 * image).
 */
export function similarOf(was: SketchEntity[], now: SketchEntity[]): Similar | null {
  if (was.length !== now.length || !was.length) return null;
  const byId = new Map(now.map((e) => [e.id, e]));
  const from: Vec2[] = [];
  const to: Vec2[] = [];
  const sizes: [number, number][] = [];
  for (const e of was) {
    const n = byId.get(e.id);
    if (!n || n.kind !== e.kind) return null;
    const p = marks(e);
    const q = marks(n);
    if (p.pts.length !== q.pts.length) return null;
    from.push(...p.pts);
    to.push(...q.pts);
    p.sizes.forEach((v, i) => sizes.push([v, q.sizes[i]]));
  }
  const n = from.length;
  if (!n) return null;
  const mean = (ps: Vec2[]): Vec2 => [ps.reduce((t, p) => t + p[0], 0) / n, ps.reduce((t, p) => t + p[1], 0) / n];
  const c0 = mean(from);
  const c1 = mean(to);
  let re = 0;
  let im = 0;
  let den = 0;
  let reach = 0;
  for (let i = 0; i < n; i++) {
    const u: Vec2 = [from[i][0] - c0[0], from[i][1] - c0[1]];
    const v: Vec2 = [to[i][0] - c1[0], to[i][1] - c1[1]];
    // conj(u) * v
    re += u[0] * v[0] + u[1] * v[1];
    im += u[0] * v[1] - u[1] * v[0];
    den += u[0] * u[0] + u[1] * u[1];
    reach = Math.max(reach, Math.hypot(v[0], v[1]), Math.hypot(u[0], u[1]));
  }
  // (One point only - a text that is a single dot: moved, at most.)
  const a: Vec2 = den > 1e-18 ? [re / den, im / den] : [1, 0];
  const k = Math.hypot(a[0], a[1]);
  if (!(k > 1e-9)) return null;
  const off = mul(a, c0);
  const s: Similar = { a, b: [c1[0] - off[0], c1[1] - off[1]] };
  const tol = Math.max(1e-9, reach * 1e-6);
  for (let i = 0; i < n; i++) {
    const q = applySimilar(s, from[i]);
    if (Math.hypot(q[0] - to[i][0], q[1] - to[i][1]) > tol) return null;
  }
  for (const [v, w] of sizes) if (Math.abs(v * k - w) > tol) return null;
  return s;
}

/** A text as it is after its curves were moved, turned and scaled as a whole. */
export function textMoved(t: SketchText, s: Similar): SketchText {
  const k = Math.hypot(s.a[0], s.a[1]);
  const turn = (Math.atan2(s.a[1], s.a[0]) * 180) / Math.PI;
  let angle = t.angle + turn;
  angle = ((((angle + 180) % 360) + 360) % 360) - 180;
  const round = (v: number) => (Math.abs(v - Math.round(v * 1e6) / 1e6) < 1e-9 ? Math.round(v * 1e6) / 1e6 : v);
  return { ...t, at: applySimilar(s, t.at), size: round(t.size * k), angle: round(angle === -180 ? 180 : angle) };
}

/**
 * The sketch's texts after a step that changed its curves: a text whose curves are all there and unchanged stays;
 * one moved, turned or scaled as a whole says so in its own numbers; one whose curves are gone is gone; any other
 * (a letter trimmed, one curve dragged, a corner rounded) is plain curves from now on - `plain` counts those.
 */
export function textsAfter(texts: SketchText[] | undefined, was: SketchEntity[], now: SketchEntity[]): { texts: SketchText[] | undefined; plain: number } {
  if (!texts?.length) return { texts, plain: 0 };
  let plain = 0;
  let changed = false;
  const out: SketchText[] = [];
  for (const t of texts) {
    const mineNow = curvesOfText(now, t.id);
    const mineWas = curvesOfText(was, t.id);
    if (!mineNow.length) {
      changed = true;
      continue;
    }
    // (Just placed: its curves are new.)
    const same = !mineWas.length || (mineNow.length === mineWas.length && mineWas.every((e) => now.some((x) => x === e)));
    if (same) {
      out.push(t);
      continue;
    }
    const s = similarOf(mineWas, mineNow);
    changed = true;
    if (!s) {
      plain++;
      continue;
    }
    const moved = Math.abs(s.a[0] - 1) > 1e-12 || Math.abs(s.a[1]) > 1e-12 || Math.hypot(s.b[0], s.b[1]) > 1e-12;
    out.push(moved ? textMoved(t, s) : t);
  }
  return { texts: changed ? (out.length ? out : undefined) : texts, plain };
}

// ------------------------------------------------------------------ the steps built on a text

const inRegion = (r: Region, q: Vec2): boolean => pointInPoly(q, r.outer.poly) && !r.holes.some((h) => pointInPoly(q, h.poly));

/**
 * Which letter of the text each curve draws: "<copy>:<letter>", the copy "" for the text itself and "<pattern>.<k>"
 * for the k-th copy of a sketch pattern of it whose count follows a variable (its copies are made again with the
 * text). Curves that are neither are not in it.
 */
function letterKeys(curves: SketchEntity[], textId: string, repeats: SketchRepeat[] | undefined): Map<string, string> {
  const out = new Map<string, string>();
  for (const e of curves) {
    if (textIdOf(e.id) === textId) out.set(e.id, `:${letterOf(e.id)}`);
    else if (repeats?.length && e.id.startsWith(REPEAT_PREFIX)) {
      const [, rid, k, i] = e.id.split("-");
      const src = repeats.find((r) => r.id === rid)?.src[Number(i)];
      if (src && textIdOf(src) === textId) out.set(e.id, `${rid}.${k}:${letterOf(src)}`);
    }
  }
  return out;
}

/**
 * What a text's shapes are in a sketch: its letters (the ink) and the islands inside them, each with its letter and
 * the shape of the sketch's other curves it lies in ("<letter>|<those curves>"). A letter that runs across another
 * curve (off the edge of a plate) is its pieces, each still that letter's.
 */
function textShapes(arr: Arrangement, curves: SketchEntity[], keys: Map<string, string>): { ink: Map<Region, string>; island: Map<Region, string> } {
  const mine = (id: string) => keys.has(id);
  const own = arrangement(curves.filter((e) => mine(e.id)));
  const solid = new Set(materialRegions(own));
  const others = arrangement(curves.filter((e) => !mine(e.id))).regions;
  const ink = new Map<Region, string>();
  const island = new Map<Region, string>();
  for (const r of arr.regions) {
    if (!r.curves.some(mine)) continue;
    const q = pointInRegion(r);
    const o = own.regions.find((m) => inRegion(m, q));
    if (!o) continue;
    const around = others.filter((m) => inRegion(m, q)).sort((a, b) => a.area - b.area)[0];
    const key = `${o.curves.map((id) => keys.get(id)!).sort()[0]}|${around ? around.curves.join(",") : ""}`;
    (solid.has(o) ? ink : island).set(r, key);
  }
  return { ink, island };
}

/**
 * A step's picked shapes of a sketch, after one of its texts was made again with other words (or another font, size,
 * place): null where they need no change.
 *
 * Every letter of the text was picked: every letter of the new text is (letters added are in, letters removed are
 * out). Some letters: those same letters, by their place in the text. A shape outlined by the text and by other
 * curves (a plate round the letters): the shape those other curves still outline. The copies of a pattern of the text
 * that follows a variable count (`repeats`, the sketch's patterns before and after) go with it, each copy its own.
 */
export function picksAfterText(refs: RegionRef[], was: SketchEntity[], now: SketchEntity[], textId: string, repeats: { was?: SketchRepeat[]; now?: SketchRepeat[] } = {}): RegionRef[] | null {
  if (!refs.length) return null;
  const k0 = letterKeys(was, textId, repeats.was);
  const k1 = letterKeys(now, textId, repeats.now);
  const mine = (id: string) => k0.has(id);
  if (!was.some((e) => mine(e.id))) return null;
  const a0 = arrangement(was);
  const a1 = arrangement(now);
  const s0 = textShapes(a0, was, k0);
  const s1 = textShapes(a1, now, k1);
  const got = refs.map((ref) => resolveRegion(a0, ref));
  if (!got.some((r) => r && r.curves.some(mine))) return null;
  const all = s0.ink.size > 0 && [...s0.ink.keys()].every((r) => got.includes(r));
  // The islands inside the letters (the hole of an o, a B, an 8) go the same way: every one picked, every one of the
  // new words is. A text that had none: the new ones are picked when the letters and what lies round them are (the
  // whole plate picked), not for the letters alone or for a stencil. (A plate built from every shape got a hole
  // through it for each new o.)
  const outside = got.some((r) => r && r.curves.some(mine) && !s0.ink.has(r) && !s0.island.has(r));
  const allIslands = s0.island.size > 0 ? [...s0.island.keys()].every((r) => got.includes(r)) : all && outside;
  const out: RegionRef[] = [];
  const taken = new Set<Region>();
  const take = (r: Region) => {
    if (taken.has(r)) return;
    taken.add(r);
    out.push(regionRef(r));
  };
  const ofLetter = (m: Map<Region, string>, letter: string) => [...m].filter(([, l]) => l === letter).map(([r]) => r);
  refs.forEach((ref, i) => {
    const r = got[i];
    if (!r || !r.curves.some(mine)) return void out.push(ref);
    if (s0.ink.has(r)) {
      if (!all) for (const n of ofLetter(s1.ink, s0.ink.get(r)!)) take(n);
      return;
    }
    if (s0.island.has(r)) {
      if (allIslands) return;
      // (The same island of the same letter, by its place among that letter's.)
      const letter = s0.island.get(r)!;
      const at = ofLetter(s0.island, letter).indexOf(r);
      const n = ofLetter(s1.island, letter)[at];
      if (n) take(n);
      return;
    }
    // Outlined by other curves too: the shape those still outline, nearest in place and size.
    const others = r.curves.filter((id) => !mine(id)).sort().join(",");
    const scale = Math.sqrt(Math.max(r.area, 1e-9));
    let best: { r: Region; s: number } | null = null;
    for (const n of a1.regions) {
      if (s1.ink.has(n) || s1.island.has(n) || n.curves.filter((id) => !k1.has(id)).sort().join(",") !== others) continue;
      const s = Math.hypot(n.centroid[0] - r.centroid[0], n.centroid[1] - r.centroid[1]) / scale + Math.abs(Math.log((n.area + 1e-12) / (r.area + 1e-12)));
      if (!best || s < best.s) best = { r: n, s };
    }
    if (best) take(best.r);
    else out.push(ref);
  });
  if (all) for (const r of s1.ink.keys()) take(r);
  if (allIslands) for (const r of s1.island.keys()) take(r);
  // (Nothing left to build from - every letter it used is gone: left as it was, and the step says what it lacks.)
  if (!out.length) return null;
  return JSON.stringify(out) === JSON.stringify(refs) ? null : out;
}

/** Every place in a step that picks shapes of a sketch. */
function profilesIn(v: unknown, sketch: string, hit: (p: { regions: RegionRef[] }) => void, depth = 0): void {
  if (!v || typeof v !== "object" || depth > 6) return;
  if (Array.isArray(v)) return v.forEach((x) => profilesIn(x, sketch, hit, depth + 1));
  const o = v as Record<string, unknown>;
  if (o.kind === "profile" && o.sketch === sketch && Array.isArray(o.regions)) return hit(o as unknown as { regions: RegionRef[] });
  for (const k in o) profilesIn(o[k], sketch, hit, depth + 1);
}

/**
 * The project's steps after a sketch's text was made again: each step built on shapes of that sketch picks the
 * shapes the text now has (see picksAfterText). `was` / `now`: all the curves its shapes are made of, before and
 * after (with the outline of the face it is on). The steps are changed in place; true when any was.
 */
export function followText(features: Feature[], sketch: string, was: SketchEntity[], now: SketchEntity[], textId: string, repeats: { was?: SketchRepeat[]; now?: SketchRepeat[] } = {}): boolean {
  let any = false;
  for (const f of features) {
    if (f.id === sketch) continue;
    profilesIn(f, sketch, (p) => {
      const next = picksAfterText(p.regions, was, now, textId, repeats);
      if (next) ((p.regions = next), (any = true));
    });
  }
  // Rounds and bevels on edges of a letter that is now another letter (AB made XB: the X where the A was), or no
  // longer there: those edges are gone, and the step says how many. The new letter's faces are named as the old
  // one's were, and its edges were taken for the old ones without a word: some rounded, some twice, some not at all.
  // (A letter that is still the same shape, moved or made bigger with the rest, keeps its edges.)
  const mine = (es: SketchEntity[], l: number) => es.filter((e) => textIdOf(e.id) === textId && letterOf(e.id) === l);
  const changed = new Map<number, boolean>();
  const isChanged = (l: number): boolean => {
    if (!changed.has(l)) {
      const a = mine(was, l);
      const b = mine(now, l);
      changed.set(l, !!a.length && (!b.length || similarOf(a, b) === null));
    }
    return changed.get(l)!;
  };
  const prefix = textCurveId(textId, "");
  for (const f of features) {
    if ((f.type !== "fillet" && f.type !== "chamfer") || !Array.isArray(f.edges)) continue;
    for (const r of f.edges) {
      if (r.gone || !r.curves?.length) continue;
      // (A face's own curve, "<step>|tx-<text>-<letter>-<n>:<k>"; an extrusion's end, named by a curve near its
      // middle, is not the letter's.)
      const hit = r.curves.some((c) => {
        const name = c.slice(c.indexOf("|") + 1);
        if (!name.startsWith(prefix)) return false;
        const l = letterOf(name.split(":")[0]);
        return Number.isInteger(l) && isChanged(l);
      });
      if (hit) ((r.gone = true), (any = true));
    }
  }
  return any;
}
