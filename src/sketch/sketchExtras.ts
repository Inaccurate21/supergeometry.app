// Sketch helpers, pure math: small gaps between ends closed, a flat spiral, points read from a list (CSV), copies
// along a curve, an outline offset by a distance of its own for each side, the polar grid's points, a picture
// straightened from four corners (a homography), and curves pasted into a sketch with new ids.

import type { PointRef, SketchConstraint, SketchEntity, Vec2, Vec3 } from "../doc/types";
import { entityPrims, evalPrim, primSegments } from "./curves";
import { definedCurves, pointsOf, solve } from "./constraints";
import { arcFrom3, splinePoints } from "./curves";
import { connectedChain, rotateXf, transformEntity, type Xf } from "./edit";

const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// ------------------------------------------------------------ small gaps

/** The ends of the open curves (a line's, an arc's, an open spline's or polyline's, an ellipse part's). */
function endsOf(e: SketchEntity): { p: string; at: Vec2 }[] {
  if (e.construction) return [];
  const all = pointsOf(e);
  if (e.kind === "line" || e.kind === "arc" || (e.kind === "ellipse" && e.sweep !== undefined)) return all.filter((q) => q.p === "a" || q.p === "b");
  if ((e.kind === "spline" || e.kind === "polyline") && !e.closed && e.points.length > 1) return [all[0], all[all.length - 1]];
  return [];
}

/** The ends joined to nothing: no other point of a curve on them, no Coincident holding them. */
function lonelyEnds(entities: SketchEntity[], constraints: SketchConstraint[]): { ref: PointRef; at: Vec2 }[] {
  const ends = entities.flatMap((e) => endsOf(e).map((q) => ({ ref: { e: e.id, p: q.p } as PointRef, at: q.at })));
  let size = 1;
  for (const q of ends) size = Math.max(size, Math.abs(q.at[0]), Math.abs(q.at[1]));
  const touch = size * 1e-7;
  const key = (r: PointRef) => `${r.e}:${r.p}`;
  const held = new Set<string>();
  for (const c of constraints) if (c.type === "coincident" && c.pts) for (const p of c.pts) held.add(key(p));
  // (Every point of every curve: an end lying on a rectangle's corner is joined too.)
  const others = entities.flatMap((e) => pointsOf(e).map((q) => ({ e: e.id, p: q.p, at: q.at })));
  return ends.filter((q) => !held.has(key(q.ref)) && !others.some((o) => !(o.e === q.ref.e && o.p === q.ref.p) && dist(o.at, q.at) <= touch));
}

/**
 * Check Sketch: what the sketch still lets change - how many free ways (sizes or constraints it still wants; null:
 * too big to work out), the curves not held completely, and the ends joined to nothing (with their curves).
 */
export function sketchReport(entities: SketchEntity[], constraints: SketchConstraint[]): { free: number | null; defined: boolean; loose: string[]; open: { ref: PointRef; at: Vec2 }[]; openCurves: string[] } {
  const d = definedCurves(entities, constraints);
  const drawn = entities.filter((e) => !e.construction);
  const loose = d ? drawn.filter((e) => !d.defined.has(e.id)).map((e) => e.id) : [];
  const open = lonelyEnds(entities, constraints);
  return { free: d ? (d.all ? 0 : d.free) : null, defined: !!d?.all && drawn.length > 0, loose, open, openCurves: [...new Set(open.map((o) => o.ref.e))] };
}

/** How many ends are joined to nothing (an outline that closes has none). */
export function openEndCount(entities: SketchEntity[], constraints: SketchConstraint[]): number {
  return lonelyEnds(entities, constraints).length;
}

/**
 * Ends joined to nothing that have another such end within `tol`: the pairs, nearest first, each end in one pair.
 * Those are the small gaps - a drawing brought in from elsewhere, a line that just missed - that keep an outline
 * from being closed.
 */
export function smallGaps(entities: SketchEntity[], constraints: SketchConstraint[], tol: number): { a: PointRef; b: PointRef; d: number }[] {
  const lonely = lonelyEnds(entities, constraints);
  const key = (r: PointRef) => `${r.e}:${r.p}`;
  const pairs: { a: PointRef; b: PointRef; d: number }[] = [];
  for (let i = 0; i < lonely.length; i++)
    for (let j = i + 1; j < lonely.length; j++) {
      const A = lonely[i];
      const B = lonely[j];
      // (A curve's own two ends: only an open spline or polyline, which closes so.)
      if (A.ref.e === B.ref.e) {
        const e = entities.find((x) => x.id === A.ref.e);
        if (!(e && (e.kind === "spline" || e.kind === "polyline") && e.points.length > 2)) continue;
      }
      const d = dist(A.at, B.at);
      if (d <= tol) pairs.push({ a: A.ref, b: B.ref, d });
    }
  pairs.sort((x, y) => x.d - y.d);
  const used = new Set<string>();
  return pairs.filter((p) => {
    if (used.has(key(p.a)) || used.has(key(p.b))) return false;
    used.add(key(p.a));
    used.add(key(p.b));
    return true;
  });
}

// ------------------------------------------------------------ spiral

/**
 * A flat spiral round `c`: from radius r0 out (or in) by `pitch` each turn, `turns` times round, starting at
 * `startDeg`, anticlockwise unless `cw`. Archimedean (the gap between turns the same: a clock spring, a groove) or
 * logarithmic (each turn `pitch` times the one before: a shell). The points for a fitted spline, 16 a turn at least.
 */
export function spiralPoints(c: Vec2, r0: number, pitch: number, turns: number, startDeg = 0, kind: "even" | "log" = "even", cw = false): Vec2[] {
  const n = Math.max(8, Math.ceil(turns * 16));
  const s = cw ? -1 : 1;
  const out: Vec2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = (turns * i) / n;
    const r = kind === "log" ? r0 * Math.pow(Math.max(pitch, 1e-6), t) : r0 + pitch * t;
    const a = (startDeg * Math.PI) / 180 + s * t * 2 * Math.PI;
    out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
  }
  return out;
}

// ------------------------------------------------------------ points from a list

/**
 * Points from text: one a line, X and Y split by a comma, a semicolon, a tab or spaces (a decimal comma when the
 * values are split by semicolons or tabs). Lines that aren't two numbers (a heading) are skipped. A third number
 * (Z) is ignored.
 */
export function parsePointList(text: string): Vec2[] {
  const out: Vec2[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const parts = /[;\t]/.test(line) ? line.split(/[;\t]+/).map((x) => x.trim().replace(",", ".")) : line.split(/[,\s]+/);
    const nums = parts.filter((x) => x !== "").map(Number);
    if (nums.length < 2 || !Number.isFinite(nums[0]) || !Number.isFinite(nums[1])) continue;
    out.push([nums[0], nums[1]]);
  }
  return out;
}

/** X, Y, Z a line (Z left out: 0), split by commas, semicolons, tabs or spaces; lines that aren't numbers skipped. */
export function parseOffsets(text: string): Vec3[] {
  const out: Vec3[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const parts = /[;\t]/.test(line) ? line.split(/[;\t]+/).map((x) => x.trim().replace(",", ".")) : line.split(/[,\s]+/);
    const nums = parts.filter((x) => x !== "").map(Number);
    if (nums.length < 2 || !nums.slice(0, Math.min(3, nums.length)).every(Number.isFinite)) continue;
    out.push([nums[0], nums[1], nums.length > 2 ? nums[2] : 0]);
  }
  return out;
}

// ------------------------------------------------------------ along a curve

/** The curve as a run of points with the length walked to each. */
function walkOf(path: SketchEntity): { pts: Vec2[]; at: number[]; closed: boolean } {
  const pts: Vec2[] = [];
  for (const p of entityPrims(path)) {
    const n = Math.max(primSegments(p), 1) * 4;
    for (let i = pts.length ? 1 : 0; i <= n; i++) pts.push(evalPrim(p, i / n));
  }
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + dist(pts[i - 1], pts[i]));
  const closed = pts.length > 2 && dist(pts[0], pts[pts.length - 1]) < 1e-6 * Math.max(1, at[at.length - 1]);
  return { pts, at, closed };
}

function pointAt(w: { pts: Vec2[]; at: number[] }, s: number): { p: Vec2; ang: number } {
  const L = w.at[w.at.length - 1];
  s = Math.max(0, Math.min(L, s));
  let i = 1;
  while (i < w.at.length - 1 && w.at[i] < s) i++;
  const a = w.pts[i - 1];
  const b = w.pts[i];
  const span = w.at[i] - w.at[i - 1] || 1;
  const u = (s - w.at[i - 1]) / span;
  return { p: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], ang: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}

/**
 * Copies of `picked` along `path`: `count` in all (the picked ones the first), from where the path is nearest to
 * them on along it, evenly over its whole length (a closed path: all round it), or `spacing` apart when given.
 * `turn`: each copy turned with the path, as a bead on a wire; else only moved. The copies, with new ids.
 */
export function patternAlong(path: SketchEntity, picked: SketchEntity[], count: number, opts: { spacing?: number; turn?: boolean; newId: () => string }): SketchEntity[] {
  if (count < 2 || !picked.length) return [];
  const w = walkOf(path);
  const L = w.at[w.at.length - 1];
  if (!(L > 0)) return [];
  // The picked curves' middle, and the path's nearest point to it.
  const pts = picked.flatMap((e) => pointsOf(e).map((q) => q.at));
  const mid: Vec2 = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
  let s0 = 0;
  let best = Infinity;
  for (let i = 0; i < w.pts.length; i++) {
    const d = dist(w.pts[i], mid);
    if (d < best) (best = d), (s0 = w.at[i]);
  }
  const start = pointAt(w, s0);
  const left = w.closed ? L : L - s0;
  const step = opts.spacing && opts.spacing > 0 ? opts.spacing : w.closed ? L / count : left / (count - 1);
  const out: SketchEntity[] = [];
  for (let i = 1; i < count; i++) {
    let s = s0 + step * i;
    if (w.closed) s = ((s % L) + L) % L;
    else if (s > L + 1e-9) break;
    const here = pointAt(w, s);
    const dx = here.p[0] - start.p[0];
    const dy = here.p[1] - start.p[1];
    const turn = opts.turn ? here.ang - start.ang : 0;
    const rot = rotateXf(here.p, turn);
    const xf: Xf = (p) => rot([p[0] + dx, p[1] + dy]);
    for (const e of picked) out.push({ ...transformEntity(e, xf), id: opts.newId() });
  }
  return out;
}

// ------------------------------------------------------------ offset, side by side

/**
 * An outline of straight lines (a chain: joined end to end) offset with a distance for each line, in the chain's
 * order: each line moved out by its own, the corners where the moved lines meet again. Outward for a closed
 * outline (a positive distance; negative: inward); for an open one, to the left of the way the chain runs. The
 * new lines (new ids), or null when the chain has something that isn't a line.
 */
export function offsetSides(entities: SketchEntity[], id: string, dists: number[], newId: () => string): SketchEntity[] | null {
  const chain = connectedChain(entities, id);
  if (!chain) return null;
  const byId = new Map(entities.map((e) => [e.id, e]));
  const lines: [Vec2, Vec2][] = [];
  for (const l of chain.links) {
    const e = byId.get(l.id);
    if (e?.kind !== "line") return null;
    lines.push(l.reversed ? [e.b, e.a] : [e.a, e.b]);
  }
  let side = 1;
  if (chain.closed) {
    let area = 0;
    for (const [a, b] of lines) area += a[0] * b[1] - b[0] * a[1];
    // (Anticlockwise: left is inward, so outward is right.)
    side = area > 0 ? -1 : 1;
  }
  const moved = lines.map(([a, b], i) => {
    const d = (dists[i] ?? dists[dists.length - 1] ?? 0) * side;
    const len = dist(a, b) || 1;
    const n: Vec2 = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
    return [
      [a[0] + n[0] * d, a[1] + n[1] * d],
      [b[0] + n[0] * d, b[1] + n[1] * d],
    ] as [Vec2, Vec2];
  });
  const meet = (p: [Vec2, Vec2], q: [Vec2, Vec2]): Vec2 | null => {
    const r: Vec2 = [p[1][0] - p[0][0], p[1][1] - p[0][1]];
    const s: Vec2 = [q[1][0] - q[0][0], q[1][1] - q[0][1]];
    const den = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(den) < 1e-12) return null;
    const t = ((q[0][0] - p[0][0]) * s[1] - (q[0][1] - p[0][1]) * s[0]) / den;
    return [p[0][0] + r[0] * t, p[0][1] + r[1] * t];
  };
  const n = moved.length;
  const ends = moved.map((m) => [m[0], m[1]] as [Vec2, Vec2]);
  for (let i = 0; i < n; i++) {
    const j = i + 1;
    if (j >= n && !chain.closed) break;
    const k = j % n;
    const c = meet(moved[i], moved[k]);
    if (c) (ends[i][1] = c), (ends[k][0] = c);
  }
  return ends.map(([a, b]) => ({ id: newId(), kind: "line", a, b }) as SketchEntity);
}

// ------------------------------------------------------------ polar grid

/** The nearest point of a polar grid round `c`: rings `rStep` apart, spokes every `aDeg`. */
export function polarSnap(p: Vec2, c: Vec2, rStep: number, aDeg: number): Vec2 {
  const dx = p[0] - c[0];
  const dy = p[1] - c[1];
  const r = Math.round(Math.hypot(dx, dy) / rStep) * rStep;
  const step = (aDeg * Math.PI) / 180;
  const a = Math.round(Math.atan2(dy, dx) / step) * step;
  return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
}

/**
 * The isometric grid's point nearest p: the corners of triangles of side `step`, upright lines a triangle's height
 * apart and lines at 30° and 150° through the origin's corner.
 */
export function isoSnap(p: Vec2, step: number): Vec2 {
  const c = Math.cos(Math.PI / 6);
  const at = (i: number, j: number): Vec2 => [i * step * c, i * step * 0.5 + j * step];
  const i0 = p[0] / (step * c);
  let best: Vec2 = at(Math.round(i0), 0);
  let d = Infinity;
  for (const i of [Math.floor(i0), Math.ceil(i0)]) {
    const j0 = (p[1] - i * step * 0.5) / step;
    for (const j of [Math.floor(j0), Math.ceil(j0)]) {
      const q = at(i, j);
      const dq = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (dq < d) (d = dq), (best = q);
    }
  }
  return best;
}

// ------------------------------------------------------------ four corners straightened

/** The 3×3 projective map (row by row, the last 1) taking each of `from`'s four points to `to`'s. */
export function homography(from: Vec2[], to: Vec2[]): number[] | null {
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i];
    const [u, v] = to[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  // Gauss-Jordan, with the largest pivot.
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) return null;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const k = A[r][c] / A[c][c];
      for (let j = c; j < 9; j++) A[r][j] -= k * A[c][j];
    }
  }
  return [...A.map((r, i) => r[8] / r[i]), 1];
}

export function applyH(h: number[], p: Vec2): Vec2 {
  const w = h[6] * p[0] + h[7] * p[1] + h[8];
  return [(h[0] * p[0] + h[1] * p[1] + h[2]) / w, (h[3] * p[0] + h[4] * p[1] + h[5]) / w];
}

// ------------------------------------------------------------ paste into a sketch

/** Copied curves and their constraints, with new ids (theirs kept apart from the sketch's own), moved by `xf`. */
export function pastedCurves(entities: SketchEntity[], constraints: SketchConstraint[], newId: () => string, xf?: Xf): { entities: SketchEntity[]; constraints: SketchConstraint[] } {
  const ids = new Map(entities.map((e) => [e.id, newId()]));
  const es = entities.map((e) => ({ ...(xf ? transformEntity(e, xf) : structuredClone(e)), id: ids.get(e.id)! }));
  const ok = (c: SketchConstraint) => (c.curves ?? []).every((id) => ids.has(id)) && (c.pts ?? []).every((p) => ids.has(p.e));
  const cs = constraints.filter(ok).map((c) => {
    const { expr: _e, atExpr: _a, ...rest } = c as SketchConstraint & { atExpr?: unknown };
    const out: SketchConstraint = { ...structuredClone(rest), id: newId() };
    if (c.curves) out.curves = c.curves.map((id) => ids.get(id)!);
    if (c.pts) out.pts = c.pts.map((p) => ({ ...p, e: ids.get(p.e)! }));
    // (A lock holds a point where it was: moved with it.)
    if (xf && c.type === "fix" && c.at) out.at = xf(c.at);
    return out;
  });
  return { entities: es, constraints: cs };
}

// ------------------------------------------------------------ arc slot

/**
 * An arc slot through three points - the centre of one rounded end, a point its middle line runs through, the centre
 * of the other end - and half its width `r`: two arcs round one centre, a half circle at each end, joined and tangent,
 * and its middle line (construction). Null when the points are in a line or the slot would be wider than its bend.
 */
export function arcSlotCurves(p0: Vec2, pm: Vec2, p1: Vec2, r: number, newId: () => string): { es: SketchEntity[]; cs: SketchConstraint[] } | null {
  const k = arcFrom3(p0, pm, p1);
  if (!k || !(r > 1e-9) || r >= k.r) return null;
  const out = (q: Vec2, d: number): Vec2 => {
    const L = Math.hypot(q[0] - k.c[0], q[1] - k.c[1]);
    return [k.c[0] + ((q[0] - k.c[0]) / L) * (k.r + d), k.c[1] + ((q[1] - k.c[1]) / L) * (k.r + d)];
  };
  // Each end's half circle bulges away from the slot: along the middle line's way out at that end.
  const cap = (q: Vec2, toward: Vec2): Vec2 => {
    const t: Vec2 = [-(q[1] - k.c[1]), q[0] - k.c[0]];
    const L = Math.hypot(t[0], t[1]);
    const s = (toward[0] - q[0]) * t[0] + (toward[1] - q[1]) * t[1] > 0 ? -1 : 1;
    return [q[0] + (t[0] / L) * r * s, q[1] + (t[1] / L) * r * s];
  };
  const outer: SketchEntity = { id: newId(), kind: "arc", a: out(p0, r), m: out(pm, r), b: out(p1, r) };
  const end1: SketchEntity = { id: newId(), kind: "arc", a: out(p1, r), m: cap(p1, pm), b: out(p1, -r) };
  const inner: SketchEntity = { id: newId(), kind: "arc", a: out(p1, -r), m: out(pm, -r), b: out(p0, -r) };
  const end0: SketchEntity = { id: newId(), kind: "arc", a: out(p0, -r), m: cap(p0, pm), b: out(p0, r) };
  const axis: SketchEntity = { id: newId(), kind: "arc", a: p0, m: pm, b: p1, construction: true };
  const co = (e1: string, q1: string, e2: string, q2: string): SketchConstraint => ({ id: newId(), type: "coincident", pts: [{ e: e1, p: q1 }, { e: e2, p: q2 }] });
  const cs: SketchConstraint[] = [
    co(outer.id, "b", end1.id, "a"),
    co(end1.id, "b", inner.id, "a"),
    co(inner.id, "b", end0.id, "a"),
    co(end0.id, "b", outer.id, "a"),
    co(axis.id, "a", end0.id, "c"),
    co(axis.id, "b", end1.id, "c"),
    { id: newId(), type: "concentric", curves: [outer.id, axis.id] },
    { id: newId(), type: "concentric", curves: [inner.id, axis.id] },
    { id: newId(), type: "tangent", curves: [outer.id, end1.id] },
    { id: newId(), type: "tangent", curves: [inner.id, end1.id] },
    { id: newId(), type: "tangent", curves: [inner.id, end0.id] },
    { id: newId(), type: "tangent", curves: [outer.id, end0.id] },
    { id: newId(), type: "equal", curves: [end0.id, end1.id] },
  ];
  return { es: [outer, end1, inner, end0, axis], cs };
}

// ------------------------------------------------------------ circle touching two or three curves

/**
 * A circle touching two curves (with its radius `r`) or three (its radius found): lines, arcs and circles of the
 * sketch, each where it was tapped. Begun at `guess` (where the taps point to) and settled by the solver with the
 * picked curves held still, so of the circles that touch them the one nearest the taps comes out. Null when it can't
 * be made (the curves picked can't all be touched, a radius too small for two).
 */
export function tangentCircle(entities: SketchEntity[], picks: string[], guess: { c: Vec2; r: number }, r: number | undefined, newId: () => string): { circle: SketchEntity; constraints: SketchConstraint[] } | null {
  const curves = picks.map((id) => entities.find((e) => e.id === id)).filter((e): e is SketchEntity => !!e && (e.kind === "line" || e.kind === "arc" || e.kind === "circle"));
  if (curves.length !== picks.length || curves.length < 2 || curves.length > 3 || new Set(picks).size !== picks.length) return null;
  if (curves.length === 2 && !(r && r > 1e-9)) return null;
  const circle: SketchEntity = { id: newId(), kind: "circle", center: [...guess.c] as Vec2, radius: r ?? Math.max(1e-6, guess.r) };
  const constraints: SketchConstraint[] = curves.map((e) => ({ id: newId(), type: "tangent", curves: [circle.id, e.id] }));
  if (curves.length === 2) constraints.push({ id: newId(), type: "dim", curves: [circle.id], prop: "radius", value: r! });
  const res = solve([...curves, circle], constraints, { fixed: new Set(picks) });
  const out = res.entities.find((e) => e.id === circle.id);
  if (!out || out.kind !== "circle" || !(out.radius > 1e-9) || !Number.isFinite(out.center[0]) || !Number.isFinite(out.center[1])) return null;
  // (Held to how far it is off: the solver may stop short when the curves can't all be touched.)
  let size = 1;
  for (const e of curves) for (const q of pointsOf(e)) size = Math.max(size, Math.abs(q.at[0]), Math.abs(q.at[1]));
  if (res.error > size * 1e-6) return null;
  return { circle: out, constraints: constraints.filter((c) => c.type === "tangent") };
}

// ------------------------------------------------------------ construction lines

type Line = Extract<SketchEntity, { kind: "line" }>;
type Made = { line: SketchEntity; constraints: SketchConstraint[] };
const lineOf = (entities: SketchEntity[], id: string): Line | null => {
  const e = entities.find((x) => x.id === id);
  return e && e.kind === "line" ? e : null;
};
const roundOf = (entities: SketchEntity[], id: string): SketchEntity | null => {
  const e = entities.find((x) => x.id === id);
  return e && (e.kind === "circle" || e.kind === "arc") ? e : null;
};
const unit2 = (v: Vec2): Vec2 => {
  const l = Math.hypot(v[0], v[1]);
  return l > 1e-12 ? [v[0] / l, v[1] / l] : [0, 0];
};
/** The way of a line from the end farther from `from` (the way out of a corner at `from`). */
const wayOut = (l: Line, from: Vec2): Vec2 => {
  const far = dist(l.a, from) > dist(l.b, from) ? l.a : l.b;
  return unit2([far[0] - from[0], far[1] - from[1]]);
};

/**
 * The line halving the angle between two lines, from where they meet (or would) out between the sides tapped -
 * each line's side nearest its tap. Its start held on both lines. Null for lines that run side by side.
 */
export function bisectorLine(entities: SketchEntity[], id1: string, at1: Vec2, id2: string, at2: Vec2, newId: () => string): Made | null {
  const l1 = lineOf(entities, id1);
  const l2 = lineOf(entities, id2);
  if (!l1 || !l2 || id1 === id2) return null;
  const d1 = unit2([l1.b[0] - l1.a[0], l1.b[1] - l1.a[1]]);
  const d2 = unit2([l2.b[0] - l2.a[0], l2.b[1] - l2.a[1]]);
  const den = d1[0] * d2[1] - d1[1] * d2[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((l2.a[0] - l1.a[0]) * d2[1] - (l2.a[1] - l1.a[1]) * d2[0]) / den;
  const x: Vec2 = [l1.a[0] + d1[0] * t, l1.a[1] + d1[1] * t];
  // Each side's way: towards where it was tapped (a tap right on the meeting point: the far end).
  const side = (d: Vec2, at: Vec2, l: Line): Vec2 => {
    const s = (at[0] - x[0]) * d[0] + (at[1] - x[1]) * d[1];
    return Math.abs(s) > 1e-9 ? (s > 0 ? d : [-d[0], -d[1]]) : wayOut(l, x);
  };
  const u = unit2([side(d1, at1, l1)[0] + side(d2, at2, l2)[0], side(d1, at1, l1)[1] + side(d2, at2, l2)[1]]);
  if (!u[0] && !u[1]) return null;
  const len = Math.max(dist(x, at1), dist(x, at2), (dist(l1.a, l1.b) + dist(l2.a, l2.b)) / 4);
  const line: SketchEntity = { id: newId(), kind: "line", a: x, b: [x[0] + u[0] * len, x[1] + u[1] * len] };
  return {
    line,
    constraints: [
      { id: newId(), type: "coincident", pts: [{ e: line.id, p: "a" }], curves: [id1] },
      { id: newId(), type: "coincident", pts: [{ e: line.id, p: "a" }], curves: [id2] },
    ],
  };
}

/**
 * A line through a point, parallel or square to a line, or at an angle (degrees, anticlockwise from it) - as long
 * as that line, from the point. Held Parallel / Perpendicular, or by the angle as a size.
 */
export function lineThrough(entities: SketchEntity[], ref: string, p: Vec2, how: "parallel" | "perpendicular" | "angle", angleDeg: number, newId: () => string): Made | null {
  const l = lineOf(entities, ref);
  if (!l) return null;
  const d = unit2([l.b[0] - l.a[0], l.b[1] - l.a[1]]);
  const len = dist(l.a, l.b);
  if (len < 1e-9) return null;
  const turn = how === "parallel" ? 0 : how === "perpendicular" ? Math.PI / 2 : (angleDeg * Math.PI) / 180;
  const u: Vec2 = [d[0] * Math.cos(turn) - d[1] * Math.sin(turn), d[0] * Math.sin(turn) + d[1] * Math.cos(turn)];
  const line: SketchEntity = { id: newId(), kind: "line", a: [...p] as Vec2, b: [p[0] + u[0] * len, p[1] + u[1] * len] };
  const constraints: SketchConstraint[] =
    how === "angle"
      ? [{ id: newId(), type: "dim", curves: [ref, line.id], prop: "angle", value: ((angleDeg % 360) + 360) % 360 }]
      : [{ id: newId(), type: how, curves: [ref, line.id] }];
  return { line, constraints };
}

/** A circle's or arc's centre and radius. */
const circleOf = (e: SketchEntity): { c: Vec2; r: number } | null => (e.kind === "circle" ? { c: e.center, r: e.radius } : e.kind === "arc" ? arcFrom3(e.a, e.m, e.b) : null);

/**
 * A line touching a circle or arc from a point (`from`), or touching two of them (outside or crossing between them):
 * its ends where it touches - of the two (or four) such lines, the one nearest the taps (`near`: where each circle
 * was tapped). Held on the circles and Tangent to them.
 */
export function tangentLine(entities: SketchEntity[], from: Vec2 | null, rounds: string[], near: Vec2[], newId: () => string): Made | null {
  const rs = rounds.map((id) => roundOf(entities, id));
  if (rs.some((r) => !r) || rs.length !== (from ? 1 : 2) || near.length !== rs.length || new Set(rounds).size !== rounds.length) return null;
  const ks = (rs as SketchEntity[]).map(circleOf);
  if (ks.some((k) => !k || !(k.r > 1e-12))) return null;
  const k1 = ks[0]!;
  let best: { a: Vec2; b: Vec2; score: number } | null = null;
  const consider = (a: Vec2, b: Vec2, score: number) => {
    if (dist(a, b) > 1e-9 && (!best || score < best.score)) best = { a, b, score };
  };
  if (from) {
    const d = dist(from, k1.c);
    if (d <= k1.r * (1 + 1e-9)) return null;
    const th = Math.atan2(from[1] - k1.c[1], from[0] - k1.c[0]);
    const al = Math.acos(k1.r / d);
    for (const s of [1, -1]) {
      const t: Vec2 = [k1.c[0] + k1.r * Math.cos(th + s * al), k1.c[1] + k1.r * Math.sin(th + s * al)];
      consider([...from] as Vec2, t, dist(t, near[0]));
    }
  } else {
    const k2 = ks[1]!;
    const D = dist(k1.c, k2.c);
    if (D < 1e-12) return null;
    const u: Vec2 = [(k2.c[0] - k1.c[0]) / D, (k2.c[1] - k1.c[1]) / D];
    const v: Vec2 = [-u[1], u[0]];
    for (const r2 of [k2.r, -k2.r]) {
      const k = (r2 - k1.r) / D;
      if (Math.abs(k) > 1) continue;
      const h = Math.sqrt(Math.max(0, 1 - k * k));
      for (const sg of [1, -1]) {
        const nrm: Vec2 = [k * u[0] + sg * h * v[0], k * u[1] + sg * h * v[1]];
        const a: Vec2 = [k1.c[0] - k1.r * nrm[0], k1.c[1] - k1.r * nrm[1]];
        const b: Vec2 = [k2.c[0] - r2 * nrm[0], k2.c[1] - r2 * nrm[1]];
        consider(a, b, dist(a, near[0]) + dist(b, near[1]));
      }
    }
  }
  if (!best) return null;
  const { a, b } = best as { a: Vec2; b: Vec2 };
  const line: SketchEntity = { id: newId(), kind: "line", a, b };
  const onEnd = (p: "a" | "b", id: string): SketchConstraint => ({ id: newId(), type: "coincident", pts: [{ e: line.id, p }], curves: [id] });
  const constraints: SketchConstraint[] = from
    ? [onEnd("b", rounds[0]), { id: newId(), type: "tangent", curves: [line.id, rounds[0]] }]
    : [onEnd("a", rounds[0]), onEnd("b", rounds[1]), { id: newId(), type: "tangent", curves: [line.id, rounds[0]] }, { id: newId(), type: "tangent", curves: [line.id, rounds[1]] }];
  return { line, constraints };
}

// ------------------------------------------------------------ spline editing

type Spline = Extract<SketchEntity, { kind: "spline" }>;

/** The span of a spline's points (between point i and i+1) nearest `at`, and where along it (0..1). */
function nearestSpan(s: Spline, at: Vec2): { i: number; t: number } {
  const n = s.points.length;
  const spans = s.closed ? n : n - 1;
  let best = { i: 0, t: 0.5, d: Infinity };
  for (let i = 0; i < spans; i++) {
    const p = s.points[i];
    const q = s.points[(i + 1) % n];
    const v: Vec2 = [q[0] - p[0], q[1] - p[1]];
    const L2 = v[0] * v[0] + v[1] * v[1];
    const t = L2 > 0 ? Math.max(0, Math.min(1, ((at[0] - p[0]) * v[0] + (at[1] - p[1]) * v[1]) / L2)) : 0;
    const d = Math.hypot(p[0] + v[0] * t - at[0], p[1] + v[1] * t - at[1]);
    if (d < best.d) best = { i, t, d };
  }
  return best;
}

/**
 * A point added to a spline where `at` is (between the two points it falls between): the curve keeps its course
 * as near as it can, now with one more point to pull. Points held by constraints after it are renumbered in `cs`.
 */
export function splineAddPoint(s: Spline, at: Vec2, cs: SketchConstraint[]): { spline: Spline; constraints: SketchConstraint[] } {
  const { i } = nearestSpan(s, at);
  const points = [...s.points.slice(0, i + 1), [...at] as Vec2, ...s.points.slice(i + 1)];
  const renum = (r: PointRef): PointRef => {
    if (r.e !== s.id || !/^k\d+$/.test(r.p)) return r;
    const k = Number(r.p.slice(1));
    return k > i ? { e: r.e, p: `k${k + 1}` } : r;
  };
  // (A handle-less new point: the curve's own way there.)
  const handles = s.handles ? [...s.handles.slice(0, i + 1), null, ...s.handles.slice(i + 1)] : undefined;
  return { spline: { ...s, points, ...(handles ? { handles } : {}) }, constraints: cs.map((c) => (c.pts ? { ...c, pts: c.pts.map(renum) } : c)) };
}

/**
 * The spline point nearest `at` taken away (a spline keeps 2 points, a closed one 3). Constraints on that point go;
 * the points after it are renumbered. Null when it has no point to spare.
 */
export function splineRemovePoint(s: Spline, at: Vec2, cs: SketchConstraint[]): { spline: Spline; constraints: SketchConstraint[]; removed: number } | null {
  if (s.points.length <= (s.closed ? 3 : 2)) return null;
  let k = 0;
  s.points.forEach((p, j) => {
    if (dist(p, at) < dist(s.points[k], at)) k = j;
  });
  const points = s.points.filter((_, j) => j !== k);
  const on = (r: PointRef) => r.e === s.id && r.p === `k${k}`;
  const renum = (r: PointRef): PointRef => (r.e === s.id && /^k\d+$/.test(r.p) && Number(r.p.slice(1)) > k ? { e: r.e, p: `k${Number(r.p.slice(1)) - 1}` } : r);
  const constraints = cs.filter((c) => !c.pts?.some(on)).map((c) => (c.pts ? { ...c, pts: c.pts.map(renum) } : c));
  // (Its lead points past the ends stay with the ends: the first or last point gone, the lead goes too.)
  const ends = s.ends ? ([k === 0 ? null : s.ends[0], k === s.points.length - 1 ? null : s.ends[1]] as [Vec2 | null, Vec2 | null]) : undefined;
  const handles = s.handles ? s.handles.filter((_, j) => j !== k) : undefined;
  return { spline: { ...s, points, ...(ends ? { ends } : {}), ...(handles ? { handles } : {}) }, constraints, removed: k };
}

/** A spline run the other way: its points in reverse (and its end leads swapped); references to its points follow. */
export function splineReverse(s: Spline, cs: SketchConstraint[]): { spline: Spline; constraints: SketchConstraint[] } {
  const n = s.points.length;
  const points = [...s.points].reverse();
  const renum = (r: PointRef): PointRef => (r.e === s.id && /^k\d+$/.test(r.p) ? { e: r.e, p: `k${n - 1 - Number(r.p.slice(1))}` } : r);
  const ends = s.ends ? ([s.ends[1], s.ends[0]] as [Vec2 | null, Vec2 | null]) : undefined;
  // (Its handles the other way round too: the curve leaves each point backwards now.)
  const handles = s.handles ? [...s.handles].reverse().map((h): Vec2 | null => h && [-h[0], -h[1]]) : undefined;
  return { spline: { ...s, points, ...(ends ? { ends } : {}), ...(s.z ? { z: [...s.z].reverse() } : {}), ...(handles ? { handles } : {}) }, constraints: cs.map((c) => (c.pts ? { ...c, pts: c.pts.map(renum) } : c)) };
}

/**
 * A curve through as few of `samples` as will do: a spline through its points ("fit") that stays within `tol` of
 * every sample. Points are added where it strays most until none strays farther. (Traced, imported or many-pointed
 * splines made light: easier to drag, smoother.) Its ends stay the samples' ends.
 */
export function fitWithin(samples: Vec2[], tol: number, closed = false): Vec2[] {
  const n = samples.length;
  if (n <= 2 || !(tol > 0)) return samples.map((p) => [...p] as Vec2);
  const keep = new Set<number>(closed ? [0, Math.floor(n / 3), Math.floor((2 * n) / 3)] : [0, n - 1]);
  const segDist = (p: Vec2, a: Vec2, b: Vec2) => {
    const v: Vec2 = [b[0] - a[0], b[1] - a[1]];
    const L2 = v[0] * v[0] + v[1] * v[1];
    const t = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * v[0] + (p[1] - a[1]) * v[1]) / L2)) : 0;
    return Math.hypot(a[0] + v[0] * t - p[0], a[1] + v[1] * t - p[1]);
  };
  for (let guard = 0; guard < n; guard++) {
    const idx = [...keep].sort((a, b) => a - b);
    const pts = idx.map((i) => samples[i]);
    const curve = splinePoints(pts, closed, "fit", 24);
    let worst = -1;
    let worstD = tol;
    for (let i = 0; i < n; i++) {
      if (keep.has(i)) continue;
      let d = Infinity;
      for (let k = 0; k + 1 < curve.length; k++) d = Math.min(d, segDist(samples[i], curve[k], curve[k + 1]));
      if (d > worstD) {
        worstD = d;
        worst = i;
      }
    }
    if (worst < 0) return pts.map((p) => [...p] as Vec2);
    keep.add(worst);
  }
  return samples.map((p) => [...p] as Vec2);
}

/** A spline made lighter: as few of its own points as keep it within `tol` of where it ran. */
export function splineSimplify(s: Spline, tol: number, cs: SketchConstraint[]): { spline: Spline; constraints: SketchConstraint[] } | null {
  if (s.mode !== "fit" || s.points.length <= (s.closed ? 3 : 2)) return null;
  const run = splinePoints(s.points, s.closed, "fit", 8, s.ends);
  const samples = s.closed ? run.slice(0, -1) : run;
  const pts = fitWithin(samples, tol, s.closed);
  if (pts.length >= s.points.length) return null;
  // Constraints on its points between the ends go (those points are no more); its ends keep theirs.
  const last = s.points.length - 1;
  const endRef = (r: PointRef) => r.e !== s.id || !/^k\d+$/.test(r.p) || (!s.closed && (r.p === "k0" || r.p === `k${last}`));
  const constraints = cs.filter((c) => !c.pts || c.pts.every(endRef)).map((c) => (c.pts ? { ...c, pts: c.pts.map((r) => (r.e === s.id && r.p === `k${last}` ? { e: r.e, p: `k${pts.length - 1}` } : r)) } : c));
  // (Heights off the plane went with the points they were for.)
  const { z: _z, handles: _h, ...flat } = s;
  void _z;
  void _h;
  return { spline: { ...flat, points: pts }, constraints };
}
