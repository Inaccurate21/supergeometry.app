/**
 * What 2D objects can be made into: offset, trimmed, extended, filleted,
 * chamfered, broken, joined, exploded, stretched, lengthened, arrayed - each
 * a function of the objects in and the objects out.
 */
import { add, angleOf, arcBulge, plineRunStarts, bulgeArc, cloudPieces, cross, crossings, dimDrawn, dist, dot, ellipseAt, entCrossings, insertMap, lerp, len, mapEnt, moveBy, mul, near, norm, onArc, perp, pieceAt, pieceEnd, pieceLen, pieceNearest, piecesOf, pieceStart, plinePieces, polar, polyArea, rotateAbout, splinePoints, sub, sweepOf, TAU, unit, type Piece } from "./geom";
import { entId, type Block2D, type DimStyle2D, type Ent2D, type V2 } from "./types";

type Props = Pick<Ent2D, "layer" | "color" | "linetype" | "lineweight">;
export const propsOf = (e: Ent2D): Props => {
  const out: Props = { layer: e.layer };
  if (e.color) out.color = e.color;
  if (e.linetype) out.linetype = e.linetype;
  if (e.lineweight !== undefined) out.lineweight = e.lineweight;
  return out;
};

/** A piece with the way the object goes along it (an arc of a polyline turning clockwise: reversed). */
export type WPiece = { p: Piece; rev: boolean };

/** An object's pieces the way it goes. */
export function walksOf(e: Ent2D): WPiece[] {
  if (e.t === "pline") return plineRunStarts(e).map((r) => ({ p: r.piece, rev: r.rev && r.piece.k === "a" }));
  return piecesOf(e).map((p) => ({ p, rev: false }));
}
const wFrom = (w: WPiece) => (w.rev ? pieceEnd(w.p) : pieceStart(w.p));
const wTo = (w: WPiece) => (w.rev ? pieceStart(w.p) : pieceEnd(w.p));

/** Pieces (walked in order) as one object of the same look: a line, an arc, or a polyline. */
export function fromPieces(ws: WPiece[], like: Props, closed = false): Ent2D | null {
  const keep = ws.filter((w) => pieceLen(w.p) > 1e-9);
  if (!keep.length) return null;
  if (keep.length === 1 && !closed) {
    const p = keep[0].p;
    if (p.k === "l") return { id: entId(), ...like, t: "line", a: wFrom(keep[0]), b: wTo(keep[0]) };
    return { id: entId(), ...like, t: "arc", c: p.c, r: p.r, a0: norm(p.a0), a1: norm(p.a1) };
  }
  const pts: V2[] = [wFrom(keep[0])];
  const bulge: number[] = [];
  for (const w of keep) {
    bulge.push(w.p.k === "a" ? arcBulge(w.p, w.rev) : 0);
    pts.push(wTo(w));
  }
  if (closed || (pts.length > 2 && near(pts[0], pts[pts.length - 1], 1e-7))) {
    pts.pop();
    return { id: entId(), ...like, t: "pline", pts, ...(bulge.some((g) => g) ? { bulge } : {}), closed: true };
  }
  bulge.push(0);
  return { id: entId(), ...like, t: "pline", pts, ...(bulge.some((g) => g) ? { bulge } : {}) };
}

/** The length of an object's path (lines, arcs, polylines, circles, splines, ellipses). */
export const pathLength = (e: Ent2D): number => piecesOf(e).reduce((s, p) => s + pieceLen(p), 0);

/** How far along an object's path (the way it goes) the point nearest q is. */
export function along(e: Ent2D, q: V2): number {
  let best = { d: Infinity, s: 0 };
  let s0 = 0;
  for (const w of walksOf(e)) {
    const n = pieceNearest(w.p, q);
    const L = pieceLen(w.p);
    const d = dist(n.p, q);
    if (d < best.d - 1e-12) best = { d, s: s0 + (w.rev ? L - n.s : n.s) };
    s0 += L;
  }
  return best.s;
}

/** The part of a piece from s0 to s1 along it (its own way: an arc anticlockwise). */
const subPiece = (p: Piece, s0: number, s1: number): Piece =>
  p.k === "l" ? { k: "l", a: pieceAt(p, s0), b: pieceAt(p, s1) } : { k: "a", c: p.c, r: p.r, a0: p.a0 + s0 / p.r, a1: p.a0 + s1 / p.r };

/** The pieces of a path from s0 to s1 along it. */
function pathRange(ws: WPiece[], s0: number, s1: number): WPiece[] {
  const out: WPiece[] = [];
  let at = 0;
  for (const w of ws) {
    const L = pieceLen(w.p);
    const a = Math.max(s0, at) - at;
    const b = Math.min(s1, at + L) - at;
    if (b - a > 1e-9) out.push({ p: w.rev ? subPiece(w.p, L - b, L - a) : subPiece(w.p, a, b), rev: w.rev });
    at += L;
  }
  return out;
}

const isClosed = (e: Ent2D) => e.t === "circle" || (e.t === "pline" && !!e.closed) || (e.t === "ellipse" && e.a0 === undefined) || (e.t === "spline" && !!e.closed);

/**
 * An object with the stretch from s0 to s1 along it taken out (BREAK, TRIM):
 * what is left of it (none, one or two objects). A closed one is opened there.
 */
export function cutOut(e: Ent2D, s0: number, s1: number): Ent2D[] {
  const like = propsOf(e);
  if (e.t === "ellipse" || e.t === "spline") {
    // (As short straight runs: a polyline.)
    const pts = e.t === "spline" ? splinePoints(e.pts, e.closed) : piecesOf(e).map((p) => pieceStart(p)).concat(e.a0 === undefined ? [] : [ellipseAt(e, e.a1 ?? 0)]);
    return cutOut({ ...e, t: "pline", pts, closed: isClosed(e) } as Ent2D, s0, s1);
  }
  const ps = walksOf(e);
  const L = ps.reduce((s, w) => s + pieceLen(w.p), 0);
  if (s1 < s0) [s0, s1] = [s1, s0];
  if (isClosed(e)) {
    // What is left runs from s1 round to s0.
    if (e.t === "circle") return s1 - s0 >= L - 1e-9 ? [] : [{ id: entId(), ...like, t: "arc", c: e.c, r: e.r, a0: norm(s1 / e.r), a1: norm(s0 / e.r) }];
    const rest = [...pathRange(ps, s1, L), ...pathRange(ps, 0, s0)];
    const out = fromPieces(rest, like);
    return out ? [out] : [];
  }
  const out: Ent2D[] = [];
  const a = fromPieces(pathRange(ps, 0, s0), like);
  const b = fromPieces(pathRange(ps, s1, L), like);
  if (a) out.push(a);
  if (b) out.push(b);
  if (e.t === "arc") for (const x of out) if (x.t === "arc") Object.assign(x, { c: e.c, r: e.r });
  return out;
}

/** An object split in two at a point (BREAK at point). */
export function splitAt(e: Ent2D, q: V2): Ent2D[] {
  const s = along(e, q);
  if (isClosed(e)) return cutOut(e, s, s + 1e-9);
  return cutOut(e, s, s);
}

/** Where the cutting objects cross this one, as distances along it. */
function crossAlong(e: Ent2D, cutters: Ent2D[], blocks: Record<string, Block2D>): number[] {
  const out: number[] = [];
  for (const c of cutters) {
    if (c.id === e.id) {
      // (Crossing itself: a polyline over its own other runs.)
      if (e.t !== "pline") continue;
      const ps = plinePieces(e);
      for (let i = 0; i < ps.length; i++) for (let j = i + 2; j < ps.length; j++) {
        if (e.closed && i === 0 && j === ps.length - 1) continue;
        for (const x of crossings(ps[i], ps[j])) out.push(along(e, x));
      }
      continue;
    }
    for (const x of entCrossings(e, c, blocks)) out.push(along(e, x));
  }
  return out.sort((a, b) => a - b);
}

/**
 * TRIM: the part of `e` picked at q, between the cutting objects either side
 * of it (or its end), taken away. Nothing crossing it: none (left as it is).
 */
export function trim(e: Ent2D, cutters: Ent2D[], q: V2, blocks: Record<string, Block2D> = {}): Ent2D[] | null {
  const L = pathLength(e);
  const s = along(e, q);
  const xs = crossAlong(e, cutters, blocks).filter((x) => x > 1e-7 && x < L - 1e-7 || isClosed(e));
  if (!xs.length) return null;
  if (isClosed(e)) {
    if (xs.length < 2 && e.t === "circle") return null;
    // Between the crossings either side of q (round past the start if need be).
    const below = xs.filter((x) => x <= s);
    const above = xs.filter((x) => x > s);
    const lo = below.length ? below[below.length - 1] : xs[xs.length - 1] - L;
    const hi = above.length ? above[0] : xs[0] + L;
    if (lo < 0) return reopen(e, hi, lo + L, L);
    if (hi > L) return reopen(e, hi - L, lo, L);
    return cutOut(e, lo, hi);
  }
  const below = xs.filter((x) => x < s);
  const above = xs.filter((x) => x > s);
  const lo = below.length ? below[below.length - 1] : 0;
  const hi = above.length ? above[0] : L;
  if (lo <= 1e-9 && hi >= L - 1e-9) return null;
  return cutOut(e, lo, hi);
}
/** TRIM's preview: the very part that a pick at q would cut away (none: nothing crosses it there). */
export function trimmedPart(e: Ent2D, cutters: Ent2D[], q: V2, blocks: Record<string, Block2D> = {}): Ent2D | null {
  const L = pathLength(e);
  if (!(L > 0)) return null;
  const s = along(e, q);
  const xs = crossAlong(e, cutters, blocks).filter((x) => x > 1e-7 && x < L - 1e-7 || isClosed(e));
  if (!xs.length) return null;
  const like = propsOf(e);
  let lo: number;
  let hi: number;
  if (isClosed(e)) {
    if (xs.length < 2 && e.t === "circle") return null;
    const below = xs.filter((x) => x <= s);
    const above = xs.filter((x) => x > s);
    lo = below.length ? below[below.length - 1] : xs[xs.length - 1] - L;
    hi = above.length ? above[0] : xs[0] + L;
    if (e.t === "circle") return { id: "_", ...like, t: "arc", c: e.c, r: e.r, a0: norm(lo / e.r), a1: norm(hi / e.r) };
    const ps = walksOf(e);
    const part = lo < 0 ? [...pathRange(ps, lo + L, L), ...pathRange(ps, 0, hi)] : hi > L ? [...pathRange(ps, lo, L), ...pathRange(ps, 0, hi - L)] : pathRange(ps, lo, hi);
    return fromPieces(part, like);
  }
  const below = xs.filter((x) => x < s);
  const above = xs.filter((x) => x > s);
  lo = below.length ? below[below.length - 1] : 0;
  hi = above.length ? above[0] : L;
  if (lo <= 1e-9 && hi >= L - 1e-9) return null;
  return fromPieces(pathRange(walksOf(e), lo, hi), like);
}
/**
 * TRIM worked out: the stretch of `e` that a pick at q takes away, as distances along it. On a closed object the
 * stretch may start below 0 or end past its length (it goes round the start). `whole`: nothing crosses it there, so
 * all of it is what would go. Null: not a thing with a path to cut.
 */
export function trimSpan(e: Ent2D, cutters: Ent2D[], q: V2, blocks: Record<string, Block2D> = {}): { lo: number; hi: number; whole: boolean } | null {
  const L = pathLength(e);
  if (!(L > 1e-9)) return null;
  const s = along(e, q);
  const closed = isClosed(e);
  const xs = crossAlong(e, cutters, blocks).filter((x) => closed || (x > 1e-7 && x < L - 1e-7));
  if (closed) {
    // (One crossing on a closed path parts nothing from nothing: the whole of it.)
    if (xs.length < 2 || xs[xs.length - 1] - xs[0] < 1e-7) return { lo: 0, hi: L, whole: true };
    const below = xs.filter((x) => x <= s);
    const above = xs.filter((x) => x > s);
    return { lo: below.length ? below[below.length - 1] : xs[xs.length - 1] - L, hi: above.length ? above[0] : xs[0] + L, whole: false };
  }
  const below = xs.filter((x) => x < s);
  const above = xs.filter((x) => x > s);
  const lo = below.length ? below[below.length - 1] : 0;
  const hi = above.length ? above[0] : L;
  return { lo, hi, whole: lo <= 1e-9 && hi >= L - 1e-9 };
}

/** The stretch of `e` from lo to hi along it as an object of its own (what TRIM shows before it cuts; see trimSpan for lo and hi). */
export function spanPart(e: Ent2D, lo: number, hi: number): Ent2D | null {
  const L = pathLength(e);
  if (!(L > 1e-9)) return null;
  if (hi - lo >= L - 1e-9) return { ...e, id: "_" };
  const like = propsOf(e);
  if (e.t === "circle") return { id: "_", ...like, t: "arc", c: e.c, r: e.r, a0: norm(lo / e.r), a1: norm(hi / e.r) };
  const ps = walksOf(e);
  const part = lo < 0 ? [...pathRange(ps, lo + L, L), ...pathRange(ps, 0, hi)] : hi > L ? [...pathRange(ps, lo, L), ...pathRange(ps, 0, hi - L)] : pathRange(ps, lo, hi);
  const out = fromPieces(part, like);
  return out ? { ...out, id: "_" } : null;
}

/**
 * An object with several stretches taken out of it at once - each as trimSpan gives it, all measured along the
 * object as it is now (cut one after another they would each be measured along what the last cut left). What is
 * left of it: none, one or several objects.
 */
export function cutOutMany(e: Ent2D, cuts: [number, number][]): Ent2D[] {
  if (e.t === "ellipse" || e.t === "spline") {
    // (As short straight runs: a polyline - as cutOut has them.)
    const pts = e.t === "spline" ? splinePoints(e.pts, e.closed) : piecesOf(e).map((p) => pieceStart(p)).concat(e.a0 === undefined ? [] : [ellipseAt(e, e.a1 ?? 0)]);
    return cutOutMany({ ...e, t: "pline", pts, closed: isClosed(e) } as Ent2D, cuts);
  }
  const like = propsOf(e);
  const ps = walksOf(e);
  const L = ps.reduce((s, w) => s + pieceLen(w.p), 0);
  if (!(L > 1e-9)) return [e];
  const closed = isClosed(e);
  // Each cut inside 0…L (one round a closed object's start: as two), then those that touch as one.
  const flat: [number, number][] = [];
  for (const c of cuts) {
    let [a, b] = c[0] <= c[1] ? c : [c[1], c[0]];
    if (b - a >= L - 1e-9) return [];
    if (!closed) {
      flat.push([Math.max(0, a), Math.min(L, b)]);
      continue;
    }
    while (a < 0) (a += L), (b += L);
    while (a >= L) (a -= L), (b -= L);
    if (b > L) flat.push([a, L], [0, b - L]);
    else flat.push([a, b]);
  }
  flat.sort((x, y) => x[0] - y[0]);
  const gone: [number, number][] = [];
  for (const c of flat) {
    if (c[1] - c[0] <= 1e-9) continue;
    const last = gone[gone.length - 1];
    if (last && c[0] <= last[1] + 1e-9) last[1] = Math.max(last[1], c[1]);
    else gone.push([c[0], c[1]]);
  }
  if (!gone.length) return [e];
  const keeps: [number, number][] = [];
  let at = 0;
  for (const [a, b] of gone) {
    if (a - at > 1e-9) keeps.push([at, a]);
    at = b;
  }
  if (L - at > 1e-9) keeps.push([at, L]);
  const out: Ent2D[] = [];
  const put = (x: Ent2D | null) => {
    if (!x) return;
    // (An arc's pieces are of its own circle exactly.)
    if (e.t === "arc" && x.t === "arc") Object.assign(x, { c: e.c, r: e.r });
    out.push(x);
  };
  // A closed object kept across its start: its last stretch and its first are one piece.
  if (closed && keeps.length >= 2 && keeps[0][0] <= 1e-9 && keeps[keeps.length - 1][1] >= L - 1e-9) {
    const first = keeps.shift()!;
    const last = keeps.pop()!;
    if (e.t === "circle") put({ id: entId(), ...like, t: "arc", c: e.c, r: e.r, a0: norm(last[0] / e.r), a1: norm(first[1] / e.r) });
    else put(fromPieces([...pathRange(ps, last[0], L), ...pathRange(ps, 0, first[1])], like));
  }
  for (const [a, b] of keeps) put(fromPieces(pathRange(ps, a, b), like));
  return out;
}

/** EXTEND's preview: only the run that `longer` (what extend made of `e`) adds to it. */
export function extensionOf(e: Ent2D, longer: Ent2D): Ent2D | null {
  const like = propsOf(e);
  if (e.t === "line" && longer.t === "line") {
    if (!near(e.b, longer.b, 1e-9)) return { id: "_", ...like, t: "line", a: e.b, b: longer.b };
    if (!near(e.a, longer.a, 1e-9)) return { id: "_", ...like, t: "line", a: longer.a, b: e.a };
    return null;
  }
  if (e.t === "arc" && longer.t === "arc") {
    if (Math.abs(norm(longer.a1 - e.a1)) > 1e-9 && Math.abs(norm(longer.a1 - e.a1) - TAU) > 1e-9) return { id: "_", ...like, t: "arc", c: e.c, r: e.r, a0: e.a1, a1: longer.a1 };
    if (Math.abs(norm(e.a0 - longer.a0)) > 1e-9 && Math.abs(norm(e.a0 - longer.a0) - TAU) > 1e-9) return { id: "_", ...like, t: "arc", c: e.c, r: e.r, a0: longer.a0, a1: e.a0 };
    return null;
  }
  if (e.t === "pline" && longer.t === "pline" && e.pts.length === longer.pts.length) {
    const n = e.pts.length - 1;
    if (!near(e.pts[n], longer.pts[n], 1e-9)) return { id: "_", ...like, t: "line", a: e.pts[n], b: longer.pts[n] };
    if (!near(e.pts[0], longer.pts[0], 1e-9)) return { id: "_", ...like, t: "line", a: longer.pts[0], b: e.pts[0] };
  }
  return null;
}

/**
 * Where a path dragged across the drawing (TRIM's and EXTEND's "scissors") crosses the objects: each object with
 * each place it is crossed at, in the order the path meets them.
 */
export function fenceHits(ents: Ent2D[], path: V2[], blocks: Record<string, Block2D> = {}): { e: Ent2D; at: V2 }[] {
  const out: { e: Ent2D; at: V2 }[] = [];
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i];
    const b = path[i + 1];
    if (dist(a, b) < 1e-12) continue;
    const seg: Piece = { k: "l", a, b };
    const here: { e: Ent2D; at: V2; t: number }[] = [];
    for (const e of ents) for (const p of piecesOf(e, blocks)) for (const x of crossings(p, seg)) here.push({ e, at: x, t: dist(a, x) });
    here.sort((x, y) => x.t - y.t);
    for (const h of here) out.push({ e: h.e, at: h.at });
  }
  return out;
}

/** A closed object kept from `from` round to `to` (the rest cut away across its start). */
function reopen(e: Ent2D, from: number, to: number, L: number): Ent2D[] {
  const like = propsOf(e);
  if (e.t === "circle") return [{ id: entId(), ...like, t: "arc", c: e.c, r: e.r, a0: norm(from / e.r), a1: norm(to / e.r) }];
  const ps = walksOf(e);
  const keep = from <= to ? pathRange(ps, from, to) : [...pathRange(ps, from, L), ...pathRange(ps, 0, to)];
  const out = fromPieces(keep, like);
  return out ? [out] : [];
}

/**
 * EXTEND: the end of `e` nearer q run on to the nearest boundary it meets
 * (lines straight on, arcs round, a polyline's end run). None: can't reach one.
 */
export function extend(e: Ent2D, bounds: Ent2D[], q: V2, blocks: Record<string, Block2D> = {}): Ent2D | null {
  const bps = bounds.filter((b) => b.id !== e.id).flatMap((b) => piecesOf(b, blocks));
  if (e.t === "line" || (e.t === "pline" && !e.closed && (e.bulge?.[0] ?? 0) === 0 && (e.bulge?.[e.pts.length - 2] ?? 0) === 0)) {
    const pts = e.t === "line" ? [e.a, e.b] : e.pts;
    const atEnd = dist(q, pts[pts.length - 1]) < dist(q, pts[0]);
    const [P, Q] = atEnd ? [pts[pts.length - 2], pts[pts.length - 1]] : [pts[1], pts[0]];
    const d = unit(sub(Q, P));
    let best: V2 | null = null;
    let bt = Infinity;
    for (const b of bps)
      for (const x of crossings({ k: "l", a: Q, b: add(Q, mul(d, 1e6)) }, b)) {
        const t = dot(sub(x, Q), d);
        if (t > 1e-7 && t < bt) (bt = t), (best = x);
      }
    if (!best) return null;
    if (e.t === "line") return atEnd ? { ...e, b: best } : { ...e, a: best };
    const np = e.pts.slice();
    np[atEnd ? np.length - 1 : 0] = best;
    return { ...e, pts: np };
  }
  if (e.t === "arc") {
    const atEnd = dist(q, polar(e.c, e.r, e.a1)) < dist(q, polar(e.c, e.r, e.a0));
    const full = { k: "a" as const, c: e.c, r: e.r, a0: 0, a1: TAU };
    let best: number | null = null;
    for (const b of bps)
      for (const x of crossings(full, b)) {
        const a = angleOf(sub(x, e.c));
        if (onArc(a, e.a0, e.a1, -1e-7)) continue;
        // How far on past the end it goes (anticlockwise past a1, or clockwise back past a0).
        const k = atEnd ? norm(a - e.a1) : norm(e.a0 - a);
        if (k > 1e-7 && (best === null || k < best)) best = k;
      }
    if (best === null) return null;
    return atEnd ? { ...e, a1: norm(e.a1 + best) } : { ...e, a0: norm(e.a0 - best) };
  }
  return null;
}

/**
 * OFFSET: a copy `d` away, on the side of `side`. Lines, arcs, circles, ellipses (as
 * polylines), splines, polylines (corners met again, arcs kept round).
 */
export function offset(e: Ent2D, d: number, side: V2): Ent2D | null {
  const like = propsOf(e);
  if (e.t === "line") {
    const n = perp(unit(sub(e.b, e.a)));
    const k = Math.sign(dot(sub(side, e.a), n)) || 1;
    return { ...e, id: entId(), a: add(e.a, mul(n, d * k)), b: add(e.b, mul(n, d * k)) };
  }
  if (e.t === "circle" || e.t === "arc") {
    const out = dist(side, e.c) > e.r;
    const r = e.r + (out ? d : -d);
    if (r <= 1e-9) return null;
    return { ...e, id: entId(), r };
  }
  if (e.t === "xline") {
    const n = perp(unit(e.d));
    const k = Math.sign(dot(sub(side, e.p), n)) || 1;
    return { ...e, id: entId(), p: add(e.p, mul(n, d * k)) };
  }
  if (e.t === "ellipse" || e.t === "spline" || e.t === "pline") {
    const pl: Ent2D & { t: "pline" } =
      e.t === "pline"
        ? e
        : e.t === "spline"
          ? { ...e, t: "pline", pts: splinePoints(e.pts, e.closed, 8), closed: e.closed }
          : { ...like, id: e.id, t: "pline", pts: piecesOf(e).map((p) => pieceStart(p)), closed: e.a0 === undefined };
    const ps = plinePieces(pl);
    if (!ps.length) return null;
    // Which side: left of the path where it is nearest `side`.
    let best = { d: Infinity, i: 0, s: 0 };
    ps.forEach((p, i) => {
      const n = pieceNearest(p, side);
      const dd = dist(n.p, side);
      if (dd < best.d) best = { d: dd, i, s: n.s };
    });
    const bp = ps[best.i];
    // A piece of a polyline runs from pts[i] to pts[i+1]; an arc piece is stored anticlockwise: its true way that of its bulge.
    const runs = runsOf(pl);
    const dirAt = runs[best.i];
    const along0 = dirAt.dir(best.s);
    const left = perp(along0);
    const k = Math.sign(dot(sub(side, pieceAt(bp, best.s)), left)) || 1;
    const off = d * k;
    // Each run moved off to the left (k > 0) or right.
    const moved = runs.map((r) => r.shift(off));
    if (moved.some((m) => m === null)) return null;
    const ms = moved as Run[];
    const pts: V2[] = [];
    const bulge: number[] = [];
    const n = ms.length;
    for (let i = 0; i < n; i++) {
      const cur = ms[i];
      const prev = i > 0 ? ms[i - 1] : pl.closed ? ms[n - 1] : null;
      const start = prev ? meet(prev, cur) : cur.from;
      pts.push(start);
      bulge.push(cur.bulge);
    }
    if (!pl.closed) {
      pts.push(ms[n - 1].to);
      bulge.push(0);
    }
    // The runs' ends moved to where they meet: each arc keeps its centre, its bulge worked out again.
    for (let i = 0; i < ms.length; i++) {
      const r = ms[i];
      if (!r.c) continue;
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const sw = norm(angleOf(sub(b, r.c)) - angleOf(sub(a, r.c)));
      const g = r.bulge > 0 ? Math.tan(sw / 4) : -Math.tan((TAU - sw) / 4);
      bulge[i] = Number.isFinite(g) ? g : r.bulge;
    }
    return { id: entId(), ...propsOf(e), t: "pline", pts, ...(bulge.some((g) => g) ? { bulge } : {}), ...(pl.closed ? { closed: true } : {}) };
  }
  return null;
}
/** A polyline's run, the way it goes. */
interface Run {
  from: V2;
  to: V2;
  bulge: number;
  c?: V2;
  r?: number;
  dir: (s: number) => V2;
  shift: (k: number) => Run | null;
}
function runsOf(pl: { pts: V2[]; bulge?: number[]; closed?: boolean }): Run[] {
  const out: Run[] = [];
  const n = pl.pts.length;
  const count = pl.closed ? n : n - 1;
  const make = (a: V2, b: V2, g: number): Run => {
    if (Math.abs(g) < 1e-9) {
      const u = unit(sub(b, a));
      return { from: a, to: b, bulge: 0, dir: () => u, shift: (k) => ({ ...make(add(a, mul(perp(u), k)), add(b, mul(perp(u), k)), 0) }) };
    }
    const arc = bulgeArc(a, b, g) as Piece & { k: "a" };
    const ccw = g > 0;
    return {
      from: a,
      to: b,
      bulge: g,
      c: arc.c,
      r: arc.r,
      // (s measured anticlockwise from the arc's own start.)
      dir: (s) => mul(perp(unit(sub(polar(arc.c, arc.r, arc.a0 + s / arc.r), arc.c))), ccw ? 1 : -1),
      shift: (k) => {
        // Left of an anticlockwise arc is towards its centre.
        const r = arc.r + (ccw ? -k : k);
        if (r <= 1e-9) return null;
        const pa = add(arc.c, mul(unit(sub(a, arc.c)), r));
        const pb = add(arc.c, mul(unit(sub(b, arc.c)), r));
        return { ...make(pa, pb, g), c: arc.c, r };
      },
    };
  };
  for (let i = 0; i < count; i++) {
    const a = pl.pts[i];
    const b = pl.pts[(i + 1) % n];
    if (near(a, b, 1e-12)) continue;
    out.push(make(a, b, pl.bulge?.[i] ?? 0));
  }
  return out;
}
/** Where two moved runs meet again: straight ones where their lines cross; else at the first one's end. */
function meet(a: Run, b: Run): V2 {
  if (!a.c && !b.c) {
    const x = crossings({ k: "l", a: a.from, b: a.to }, { k: "l", a: b.from, b: b.to }, true);
    if (x.length && dist(x[0], a.to) < 1e4) return x[0];
    return lerp(a.to, b.from, 0.5);
  }
  if (a.c && b.c) return lerp(a.to, b.from, 0.5);
  const lineRun = a.c ? b : a;
  const arcRun = a.c ? a : b;
  const xs = crossings({ k: "l", a: lineRun.from, b: lineRun.to }, { k: "a", c: arcRun.c!, r: arcRun.r!, a0: 0, a1: TAU }, true);
  const target = a.c ? a.to : a.to;
  if (xs.length) return xs.reduce((p, q) => (dist(q, target) < dist(p, target) ? q : p));
  return lerp(a.to, b.from, 0.5);
}

/** A line or a straight polyline run picked at q: its two ends, and how to put new ends on it. */
interface Straight {
  a: V2;
  b: V2;
  /** The object with the end nearer `old` moved to p (the other end kept). */
  put: (keepNear: V2, p: V2) => Ent2D;
}
function straightAt(e: Ent2D): Straight | null {
  if (e.t === "line")
    return {
      a: e.a,
      b: e.b,
      put: (keep, p) => (dist(keep, e.a) <= dist(keep, e.b) ? { ...e, b: p } : { ...e, a: p }),
    };
  return null;
}

/**
 * FILLET: two lines rounded into each other at radius r (0: a sharp corner), each
 * cut or run on to the round; the sides kept are those picked (q1, q2).
 */
export function fillet(e1: Ent2D, q1: V2, e2: Ent2D, q2: V2, r: number): { out: Ent2D[]; arc: Ent2D | null } | null {
  if (e1.t === "line" && e2.t === "line") {
    const s1 = straightAt(e1)!;
    const s2 = straightAt(e2)!;
    const X = crossings({ k: "l", a: s1.a, b: s1.b }, { k: "l", a: s2.a, b: s2.b }, true)[0];
    if (!X) return null;
    // The way each line goes from the corner to the side kept.
    const u1 = unit(sub(pieceNearest({ k: "l", a: s1.a, b: s1.b }, q1).p, X));
    const u2 = unit(sub(pieceNearest({ k: "l", a: s2.a, b: s2.b }, q2).p, X));
    const far1 = dist(s1.a, X) > dist(s1.b, X) ? s1.a : s1.b;
    const far2 = dist(s2.a, X) > dist(s2.b, X) ? s2.a : s2.b;
    const keep1 = dot(sub(far1, X), u1) > 0 ? far1 : dist(s1.a, X) <= dist(s1.b, X) ? s1.b : s1.a;
    const keep2 = dot(sub(far2, X), u2) > 0 ? far2 : dist(s2.a, X) <= dist(s2.b, X) ? s2.b : s2.a;
    const v1 = unit(sub(keep1, X));
    const v2 = unit(sub(keep2, X));
    const th = Math.acos(Math.max(-1, Math.min(1, dot(v1, v2))));
    if (r <= 1e-9 || th < 1e-9 || Math.abs(th - Math.PI) < 1e-9) {
      return { out: [{ ...e1, a: keep1, b: X } as Ent2D, { ...e2, a: keep2, b: X } as Ent2D], arc: null };
    }
    const t = r / Math.tan(th / 2);
    if (t > dist(keep1, X) + 1e-9 || t > dist(keep2, X) + 1e-9) return null;
    const T1 = add(X, mul(v1, t));
    const T2 = add(X, mul(v2, t));
    const c = add(X, mul(unit(add(v1, v2)), r / Math.sin(th / 2)));
    const a1 = angleOf(sub(T1, c));
    const a2 = angleOf(sub(T2, c));
    // The short way round between the tangent points.
    const [a0, b0] = norm(a2 - a1) <= Math.PI ? [a1, a2] : [a2, a1];
    const arc: Ent2D = { id: entId(), ...propsOf(e1), t: "arc", c, r, a0: norm(a0), a1: norm(b0) };
    return { out: [{ ...e1, a: keep1, b: T1 } as Ent2D, { ...e2, a: keep2, b: T2 } as Ent2D], arc };
  }
  return null;
}

/** CHAMFER: two lines cut back d1 and d2 from where they meet, joined by a line. */
export function chamfer(e1: Ent2D, q1: V2, e2: Ent2D, q2: V2, d1: number, d2: number): { out: Ent2D[]; line: Ent2D | null } | null {
  const f = fillet(e1, q1, e2, q2, 0);
  if (!f || e1.t !== "line" || e2.t !== "line") return null;
  const [l1, l2] = f.out as (Ent2D & { t: "line" })[];
  // (After a sharp fillet, b is the corner and a the end kept.)
  const X = l1.b;
  if (d1 <= 1e-9 && d2 <= 1e-9) return { out: f.out, line: null };
  if (d1 > dist(l1.a, X) + 1e-9 || d2 > dist(l2.a, X) + 1e-9) return null;
  const P1 = add(X, mul(unit(sub(l1.a, X)), d1));
  const P2 = add(X, mul(unit(sub(l2.a, X)), d2));
  return { out: [{ ...l1, b: P1 }, { ...l2, b: P2 }], line: { id: entId(), ...propsOf(e1), t: "line", a: P1, b: P2 } };
}

/** Every corner of a straight polyline rounded (FILLET's Polyline) at r. */
export function filletPolyline(e: Ent2D & { t: "pline" }, r: number): Ent2D {
  const n = e.pts.length;
  if (r <= 1e-9 || n < 3 || e.bulge?.some((g) => Math.abs(g) > 1e-9)) return e;
  const pts: V2[] = [];
  const bulge: number[] = [];
  const corner = (i: number) => {
    const P = e.pts[(i - 1 + n) % n];
    const X = e.pts[i];
    const Q = e.pts[(i + 1) % n];
    const v1 = unit(sub(P, X));
    const v2 = unit(sub(Q, X));
    const th = Math.acos(Math.max(-1, Math.min(1, dot(v1, v2))));
    const t = r / Math.tan(th / 2);
    if (th < 1e-6 || Math.abs(th - Math.PI) < 1e-6 || t > dist(P, X) / 2 + 1e-9 || t > dist(Q, X) / 2 + 1e-9) return null;
    const T1 = add(X, mul(v1, t));
    const T2 = add(X, mul(v2, t));
    const sw = Math.PI - th;
    // Turning left (anticlockwise) at the corner: a positive bulge.
    const g = Math.tan(sw / 4) * (cross(sub(X, P), sub(Q, X)) > 0 ? 1 : -1);
    return { T1, T2, g };
  };
  for (let i = 0; i < n; i++) {
    const first = i === 0 && !e.closed;
    const last = i === n - 1 && !e.closed;
    const c = first || last ? null : corner(i);
    if (!c) {
      pts.push(e.pts[i]);
      bulge.push(0);
      continue;
    }
    pts.push(c.T1, c.T2);
    bulge.push(c.g, 0);
  }
  return { ...e, pts, bulge, ...(e.closed ? { closed: true } : {}) };
}

/**
 * JOIN: objects whose ends meet, as one polyline (in order, the ends turned
 * round where need be); lines in line merged into one line.
 */
export function join(ents: Ent2D[], tol = 1e-6): Ent2D[] {
  const chains: Piece[][] = [];
  const pool = ents.filter((e) => e.t === "line" || e.t === "arc" || (e.t === "pline" && !e.closed)).map((e) => ({ e, ps: walksOf(e) }));
  const rest = ents.filter((e) => !pool.some((p) => p.e === e));
  const out: Ent2D[] = [...rest];
  // Two lines in line, end to end: one line.
  while (pool.length) {
    const first = pool.shift()!;
    let chain: Walk[] = first.ps;
    let grew = true;
    while (grew) {
      grew = false;
      for (let i = 0; i < pool.length; i++) {
        const c: Walk[] = pool[i].ps;
        const s = chainStart(chain);
        const e = chainEnd(chain);
        const cs = chainStart(c);
        const ce = chainEnd(c);
        if (near(e, cs, tol)) chain = [...chain, ...c];
        else if (near(e, ce, tol)) chain = [...chain, ...reverseChain(c)];
        else if (near(s, ce, tol)) chain = [...c, ...chain];
        else if (near(s, cs, tol)) chain = [...reverseChain(c), ...chain];
        else continue;
        pool.splice(i, 1);
        grew = true;
        break;
      }
    }
    chains.push(chain.map((x) => x.p));
    const like = propsOf(first.e);
    const merged = mergeCollinear(chain);
    const closed = merged.length > 1 && near(chainStart(merged), chainEnd(merged), tol);
    const ent = chainEnt(merged, like, closed);
    if (ent) out.push(ent);
  }
  return out;
}
/** A piece with the way it is walked. */
type Walk = WPiece;
const wStart = (w: Walk) => (w.rev ? pieceEnd(w.p) : pieceStart(w.p));
const wEnd = (w: Walk) => (w.rev ? pieceStart(w.p) : pieceEnd(w.p));
const chainStart = (c: Walk[]) => wStart(c[0]);
const chainEnd = (c: Walk[]) => wEnd(c[c.length - 1]);
const reverseChain = (c: Walk[]): Walk[] => c.slice().reverse().map((w) => ({ p: w.p, rev: !w.rev }));
function mergeCollinear(c: Walk[]): Walk[] {
  const out: Walk[] = [];
  for (const w of c) {
    const last = out[out.length - 1];
    if (last && last.p.k === "l" && w.p.k === "l") {
      const a = wStart(last);
      const b = wEnd(last);
      const d = wEnd(w);
      if (Math.abs(cross(unit(sub(b, a)), unit(sub(d, b)))) < 1e-9 && dot(sub(b, a), sub(d, b)) > 0) {
        out[out.length - 1] = { p: { k: "l", a, b: d }, rev: false };
        continue;
      }
    }
    if (last && last.p.k === "a" && w.p.k === "a" && near(last.p.c, w.p.c, 1e-9) && Math.abs(last.p.r - w.p.r) < 1e-9 && last.rev === w.rev) {
      out[out.length - 1] = { p: last.rev ? { ...last.p, a0: w.p.a0 } : { ...last.p, a1: w.p.a1 }, rev: last.rev };
      continue;
    }
    out.push(w);
  }
  return out;
}
function chainEnt(c: Walk[], like: Props, closed: boolean): Ent2D | null {
  if (!c.length) return null;
  if (c.length === 1 && !closed) {
    const p = c[0].p;
    if (p.k === "l") return { id: entId(), ...like, t: "line", a: wStart(c[0]), b: wEnd(c[0]) };
    return { id: entId(), ...like, t: "arc", c: p.c, r: p.r, a0: norm(p.a0), a1: norm(p.a1) };
  }
  if (c.length === 1 && closed && c[0].p.k === "a") return { id: entId(), ...like, t: "circle", c: c[0].p.c, r: c[0].p.r };
  const pts: V2[] = [wStart(c[0])];
  const bulge: number[] = [];
  for (const w of c) {
    pts.push(wEnd(w));
    bulge.push(w.p.k === "a" ? arcBulge(w.p, w.rev) : 0);
  }
  if (closed) pts.pop();
  else bulge.push(0);
  return { id: entId(), ...like, t: "pline", pts, ...(bulge.some((g) => g) ? { bulge } : {}), ...(closed ? { closed: true } : {}) };
}

/**
 * EXPLODE: a polyline into its lines and arcs, a block into its objects, a
 * dimension or a leader into lines and text, a hatch into its outlines, a
 * table into lines and texts, a cloud into arcs.
 */
export function explode(e: Ent2D, blocks: Record<string, Block2D> = {}, st?: DimStyle2D): Ent2D[] | null {
  const like = propsOf(e);
  const P = (p: Piece): Ent2D => (p.k === "l" ? { id: entId(), ...like, t: "line", a: p.a, b: p.b } : { id: entId(), ...like, t: "arc", c: p.c, r: p.r, a0: norm(p.a0), a1: norm(p.a1) });
  switch (e.t) {
    case "pline":
      return plinePieces(e).map(P);
    case "cloud":
      return cloudPieces(e.pts, e.arc, e.inv).map(P);
    case "insert": {
      const b = blocks[e.block];
      if (!b) return null;
      const m = insertMap(b, e);
      // (Objects on layer 0 take the insert's layer, as is usual for blocks.)
      return b.ents.map((x) => ({ ...mapEnt(x, m), id: entId(), ...(x.layer === "0" ? { layer: e.layer } : {}) }));
    }
    case "dim": {
      if (!st) return null;
      const d = dimDrawn(e, st);
      const out: Ent2D[] = d.lines.map(([a, b]) => ({ id: entId(), ...like, t: "line", a, b }));
      for (const a of d.arcs) out.push(P(a));
      for (const a of d.arrows) {
        const k = (e.arrow ?? st.arrow) * (st.scale || 1);
        const back = sub(a.p, mul(a.d, k));
        const w = mul(perp(a.d), k / 6);
        out.push({ id: entId(), ...like, t: "hatch", loops: [[a.p, add(back, w), sub(back, w)]], pattern: "solid", scale: 1, angle: 0 });
      }
      out.push({ id: entId(), ...like, t: "text", p: d.text.p, text: d.text.s, h: d.text.h, rot: d.text.rot, align: e.kind === "radius" || e.kind === "diameter" || e.kind === "ordinate" ? "left" : "center" });
      return out;
    }
    case "leader": {
      const out: Ent2D[] = e.pts.slice(1).map((b, i) => ({ id: entId(), ...like, t: "line", a: e.pts[i], b }));
      const E = e.pts[e.pts.length - 1];
      const h = e.h ?? 2.5;
      const right = e.pts.length < 2 || E[0] >= e.pts[e.pts.length - 2][0];
      if (e.text) out.push({ id: entId(), ...like, t: "text", p: add(E, [right ? h * 0.5 : -h * 0.5, -h * 0.35]), text: e.text, h, align: right ? "left" : "right" });
      return out;
    }
    case "hatch":
      return e.loops.map((l) => ({ id: entId(), ...like, t: "pline", pts: l, closed: true }));
    case "table": {
      const out: Ent2D[] = piecesOf(e).map(P);
      let y = e.p[1];
      for (const row of e.cells) {
        let x = e.p[0];
        row.forEach((s, c) => {
          if (s) out.push({ id: entId(), ...like, t: "text", p: [x + e.h * 0.5, y - e.rowH / 2 - e.h / 2], text: s, h: e.h });
          x += e.colW[c] ?? 0;
        });
        y -= e.rowH;
      }
      return out;
    }
    case "text": {
      // A paragraph into its lines, one text each.
      if (!e.width && !e.text.includes("\n")) return null;
      const lines = e.text.split("\n");
      return lines.map((s, i) => ({ ...e, id: entId(), width: undefined, text: s, p: add(e.p, polar([0, 0], -i * e.h * 1.6, (e.rot ?? 0) + Math.PI / 2)) }));
    }
    default:
      return null;
  }
}

/** STRETCH: the points of objects inside the window moved by d (objects wholly inside moved whole). */
export function stretch(ents: Ent2D[], lo: V2, hi: V2, d: V2): Ent2D[] {
  const inside = (p: V2) => p[0] >= Math.min(lo[0], hi[0]) - 1e-9 && p[0] <= Math.max(lo[0], hi[0]) + 1e-9 && p[1] >= Math.min(lo[1], hi[1]) - 1e-9 && p[1] <= Math.max(lo[1], hi[1]) + 1e-9;
  const mv = (p: V2) => (inside(p) ? add(p, d) : p);
  return ents.map((e) => {
    switch (e.t) {
      case "line":
        return { ...e, a: mv(e.a), b: mv(e.b) };
      case "pline":
        return { ...e, pts: e.pts.map(mv) };
      case "spline":
        return { ...e, pts: e.pts.map(mv) };
      case "dim":
        return { ...e, a: mv(e.a), b: mv(e.b), at: inside(e.a) && inside(e.b) ? add(e.at, d) : mv(e.at), ...(e.c ? { c: mv(e.c) } : {}) };
      case "leader":
        return { ...e, pts: e.pts.map(mv) };
      case "hatch":
        return { ...e, loops: e.loops.map((l) => l.map(mv)) };
      case "cloud":
        return { ...e, pts: e.pts.map(mv) };
      case "arc": {
        const s = polar(e.c, e.r, e.a0);
        const t = polar(e.c, e.r, e.a1);
        if (inside(e.c) && inside(s) && inside(t)) return mapEnt(e, moveBy(d));
        // One end moved: the arc through its middle kept as near as it goes.
        if (inside(s) !== inside(t)) {
          const m = polar(e.c, e.r, e.a0 + sweepOf(e.a0, e.a1) / 2);
          const arc = arc3(mv(s), m, mv(t));
          return arc ? { ...e, ...arc } : e;
        }
        return e;
      }
      default: {
        const anchor = e.t === "circle" || e.t === "ellipse" ? e.c : e.t === "point" || e.t === "text" || e.t === "insert" || e.t === "table" || e.t === "image" || e.t === "xline" ? e.p : null;
        return anchor && inside(anchor) ? mapEnt(e, moveBy(d)) : e;
      }
    }
  });
}

/** The arc through three points (anticlockwise from the first to the last, through the middle one). */
export function arc3(a: V2, m: V2, b: V2): { c: V2; r: number; a0: number; a1: number } | null {
  const d = 2 * (a[0] * (m[1] - b[1]) + m[0] * (b[1] - a[1]) + b[0] * (a[1] - m[1]));
  if (Math.abs(d) < 1e-12) return null;
  const sq = (p: V2) => p[0] * p[0] + p[1] * p[1];
  const c: V2 = [(sq(a) * (m[1] - b[1]) + sq(m) * (b[1] - a[1]) + sq(b) * (a[1] - m[1])) / d, (sq(a) * (b[0] - m[0]) + sq(m) * (a[0] - b[0]) + sq(b) * (m[0] - a[0])) / d];
  const r = dist(c, a);
  const [aa, am, ab] = [a, m, b].map((p) => angleOf(sub(p, c)));
  return onArc(am, aa, ab) ? { c, r, a0: norm(aa), a1: norm(ab) } : { c, r, a0: norm(ab), a1: norm(aa) };
}

/** The circle through three points. */
export function circle3(a: V2, b: V2, c: V2): { c: V2; r: number } | null {
  const x = arc3(a, b, c);
  return x ? { c: x.c, r: x.r } : null;
}

/** LENGTHEN: a line or an arc made longer (or shorter) at the end nearer q, by `by` (or to `total`). */
export function lengthen(e: Ent2D, q: V2, by: number, total?: number): Ent2D | null {
  if (e.t === "line") {
    const L = dist(e.a, e.b);
    const dL = total !== undefined ? total - L : by;
    if (L + dL <= 1e-9) return null;
    const atB = dist(q, e.b) <= dist(q, e.a);
    const u = unit(sub(e.b, e.a));
    return atB ? { ...e, b: add(e.b, mul(u, dL)) } : { ...e, a: sub(e.a, mul(u, dL)) };
  }
  if (e.t === "arc") {
    const sw = sweepOf(e.a0, e.a1);
    const L = sw * e.r;
    const dA = (total !== undefined ? total - L : by) / e.r;
    if (sw + dA <= 1e-9 || sw + dA >= TAU) return null;
    const at1 = dist(q, polar(e.c, e.r, e.a1)) <= dist(q, polar(e.c, e.r, e.a0));
    return at1 ? { ...e, a1: norm(e.a1 + dA) } : { ...e, a0: norm(e.a0 - dA) };
  }
  return null;
}

/** ARRAY, rectangular: copies in rows and columns (the first one being the objects themselves). */
export function arrayRect(ents: Ent2D[], rows: number, cols: number, dx: number, dy: number, angle = 0): Ent2D[] {
  const out: Ent2D[] = [];
  const u = polar([0, 0], 1, angle);
  const v = perp(u);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (!r && !c) continue;
      const d = add(mul(u, c * dx), mul(v, r * dy));
      for (const e of ents) out.push({ ...mapEnt(e, moveBy(d)), id: entId() });
    }
  return out;
}

/** ARRAY, polar: `count` copies round a centre over `fill` radians (the copies turned too, or only moved). */
export function arrayPolar(ents: Ent2D[], c: V2, count: number, fill = TAU, rotate = true): Ent2D[] {
  const out: Ent2D[] = [];
  const step = Math.abs(fill - TAU) < 1e-9 ? fill / count : fill / Math.max(1, count - 1);
  for (let i = 1; i < count; i++) {
    const m = rotateAbout(c, step * i);
    for (const e of ents) {
      if (rotate) out.push({ ...mapEnt(e, m), id: entId() });
      else {
        // Only moved: their own middle goes round.
        const k = anchorOf(e);
        out.push({ ...mapEnt(e, moveBy(sub(apply2(m, k), k))), id: entId() });
      }
    }
  }
  return out;
}
const apply2 = (m: [number, number, number, number, number, number], p: V2): V2 => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
const anchorOf = (e: Ent2D): V2 => {
  const ps = piecesOf(e);
  if (!ps.length) return [0, 0];
  const pts = ps.flatMap((p) => [pieceStart(p), pieceEnd(p)]);
  return mul(pts.reduce((s, p) => add(s, p), [0, 0] as V2), 1 / pts.length);
};

/** ARRAY along a path: `count` copies spaced evenly along it (turned with it when asked). */
export function arrayPath(ents: Ent2D[], path: Ent2D, base: V2, count: number, align = true): Ent2D[] {
  const ps = piecesOf(path);
  const L = ps.reduce((s, p) => s + pieceLen(p), 0);
  if (count < 2 || L < 1e-9) return [];
  const closed = isClosed(path);
  const step = closed ? L / count : L / (count - 1);
  const at = (s: number): { p: V2; d: V2 } => {
    let acc = 0;
    for (const p of ps) {
      const l = pieceLen(p);
      if (s <= acc + l + 1e-9) {
        const k = Math.max(0, Math.min(l, s - acc));
        const dir = p.k === "l" ? unit(sub(p.b, p.a)) : perp(unit(sub(pieceAt(p, k), p.c)));
        return { p: pieceAt(p, k), d: dir };
      }
      acc += l;
    }
    const last = ps[ps.length - 1];
    return { p: pieceEnd(last), d: last.k === "l" ? unit(sub(last.b, last.a)) : perp(unit(sub(pieceEnd(last), last.c))) };
  };
  const first = at(0);
  const out: Ent2D[] = [];
  for (let i = 0; i < count; i++) {
    const { p, d } = at(i * step);
    const turn = align ? angleOf(d) - angleOf(first.d) : 0;
    const m = [Math.cos(turn), Math.sin(turn), -Math.sin(turn), Math.cos(turn), 0, 0] as [number, number, number, number, number, number];
    for (const e of ents) {
      const moved = mapEnt(mapEnt(e, moveBy([-base[0], -base[1]])), m);
      out.push({ ...mapEnt(moved, moveBy(p)), id: entId() });
    }
  }
  return out;
}

/** The area and the length round of a closed object (a polyline's arcs counted in). */
export function areaOf(e: Ent2D): { area: number; perimeter: number } | null {
  if (e.t === "circle") return { area: Math.PI * e.r * e.r, perimeter: TAU * e.r };
  if (e.t === "ellipse" && e.a0 === undefined) {
    const [a, b] = [e.rx, e.ry];
    const h = ((a - b) * (a - b)) / ((a + b) * (a + b));
    return { area: Math.PI * a * b, perimeter: Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h))) };
  }
  if (e.t === "pline" && e.closed) {
    let A = polyArea(e.pts);
    // Each arc's segment (between its chord and the arc) added or taken away.
    plinePieces(e).forEach((p, i) => {
      if (p.k !== "a") return;
      const sw = sweepOf(p.a0, p.a1);
      const seg = (p.r * p.r * (sw - Math.sin(sw))) / 2;
      A += (e.bulge?.[i] ?? 0) > 0 ? seg : -seg;
    });
    return { area: Math.abs(A), perimeter: pathLength(e) };
  }
  if (e.t === "hatch") return { area: Math.abs(polyArea(e.loops[0] ?? [])) - e.loops.slice(1).reduce((s, l) => s + Math.abs(polyArea(l)), 0), perimeter: e.loops.reduce((s, l) => s + l.reduce((t, p, i) => t + dist(p, l[(i + 1) % l.length]), 0), 0) };
  return null;
}

/** DIVIDE / MEASURE: points along an object - `count` parts, or every `step`. */
export function pointsAlong(e: Ent2D, count?: number, step?: number): V2[] {
  const ps = piecesOf(e);
  const L = ps.reduce((s, p) => s + pieceLen(p), 0);
  const ss: number[] = [];
  if (count && count > 1) for (let i = 1; i < count; i++) ss.push((L * i) / count);
  else if (step && step > 0) for (let s = step; s < L - 1e-9; s += step) ss.push(s);
  return ss.map((s) => {
    let acc = 0;
    for (const p of ps) {
      const l = pieceLen(p);
      if (s <= acc + l) return pieceAt(p, s - acc);
      acc += l;
    }
    return pieceEnd(ps[ps.length - 1]);
  });
}

/** A rectangle from two corners (rounded or chamfered corners when asked). */
export function rectangle(a: V2, b: V2, like: Props, fillet = 0, chamfer = 0, angle = 0): Ent2D {
  const c = lerp(a, b, 0.5);
  const m = rotateAbout(c, angle);
  const pts: V2[] = [a, [b[0], a[1]], b, [a[0], b[1]]].map((p) => apply2(m, p as V2));
  const pl: Ent2D & { t: "pline" } = { id: entId(), ...like, t: "pline", pts, closed: true };
  if (fillet > 0) return filletPolyline(pl, fillet);
  if (chamfer > 0) {
    const out: V2[] = [];
    for (let i = 0; i < 4; i++) {
      const P = pts[(i + 3) % 4];
      const X = pts[i];
      const Q = pts[(i + 1) % 4];
      const k = Math.min(chamfer, dist(P, X) / 2, dist(Q, X) / 2);
      out.push(add(X, mul(unit(sub(P, X)), k)), add(X, mul(unit(sub(Q, X)), k)));
    }
    return { ...pl, pts: out };
  }
  return pl;
}

/** A regular polygon: n sides round c, a corner at p (inscribed) or the middle of a side at p (circumscribed). */
export function polygon(c: V2, p: V2, n: number, inscribed: boolean, like: Props): Ent2D {
  const r0 = dist(c, p);
  const a0 = angleOf(sub(p, c));
  const r = inscribed ? r0 : r0 / Math.cos(Math.PI / n);
  const start = inscribed ? a0 : a0 + Math.PI / n;
  return { id: entId(), ...like, t: "pline", pts: Array.from({ length: n }, (_, i) => polar(c, r, start + (TAU * i) / n)), closed: true };
}

/** A slot: two half circles of radius r round a and b, joined. */
export function slot(a: V2, b: V2, r: number, like: Props): Ent2D {
  const n = mul(perp(unit(sub(b, a))), r);
  return { id: entId(), ...like, t: "pline", pts: [add(a, n), sub(a, n), sub(b, n), add(b, n)], bulge: [1, 0, 1, 0], closed: true };
}

/** A donut: a ring between two circles, as a wide closed polyline of two half arcs. */
export function donut(c: V2, inner: number, outer: number, like: Props): Ent2D {
  const r = (inner + outer) / 2;
  return { id: entId(), ...like, t: "pline", pts: [[c[0] - r, c[1]], [c[0] + r, c[1]]], bulge: [1, 1], closed: true, width: Math.max(0, outer - inner) };
}

/** Text found and replaced (in texts, leaders, tables, dimension texts). */
export function replaceText(ents: Ent2D[], find: string, put: string, matchCase = false): { ents: Ent2D[]; count: number } {
  if (!find) return { ents, count: 0 };
  const re = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), matchCase ? "g" : "gi");
  let count = 0;
  const r = (s: string) => s.replace(re, () => (count++, put));
  const out = ents.map((e) => {
    if (e.t === "text" || e.t === "leader") return { ...e, text: r(e.text) };
    if (e.t === "dim" && e.text) return { ...e, text: r(e.text) };
    if (e.t === "table") return { ...e, cells: e.cells.map((row) => row.map(r)) };
    return e;
  });
  return { ents: out, count };
}

/** A copy of an object a distance off along a vector (COPY, MOVE). */
export const moved = (e: Ent2D, d: V2, keepId = false): Ent2D => ({ ...mapEnt(e, moveBy(d)), ...(keepId ? {} : { id: entId() }) });

/** The total length of lines, arcs and polylines (as a quick take-off). */
export const totalLength = (ents: Ent2D[]): number => ents.reduce((s, e) => s + (["line", "arc", "pline", "circle", "spline", "ellipse"].includes(e.t) ? pathLength(e) : 0), 0);

export { len };
