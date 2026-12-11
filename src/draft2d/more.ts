/**
 * More of 2D design's drawing tools - those the 3D sketch has that a flat drawing uses too: rectangles from the
 * centre and by three points, circles through points and touching two objects, centre and tangent arcs, slots of
 * every kind, a spiral, a curve from a formula, a conic, points typed as a list, and to tidy and annotate - close
 * gaps, offset to both sides, a line touching two circles, centre marks and centre lines.
 */
import { add, angleOf, crossings, dist, dot, mul, norm, perp, pieceDir, pieceEnd, pieceLen, pieceNearest, pieceStart, piecesOf, polar, sub, sweepOf, TAU, unit, type Piece } from "./geom";
import { circle3, offset, rectangle, slot } from "./ops";
import { Cancel, change, number, objects, point } from "./askers";
import type { CommandDef } from "./commands";
import { entId, type Ent2D, type V2 } from "./types";
import { conicPoint, formula } from "../sketch/equation";
import { parsePointList, spiralPoints } from "../sketch/sketchExtras";

const ghost = (e: Ent2D): Ent2D => ({ ...e, id: "_" });
const fmt = (v: number) => (Math.round(v * 10000) / 10000).toString();

/** A rectangle given by its centre and one corner. */
export function centreRect(ctr: V2, corner: V2, like: Pick<Ent2D, "layer" | "color" | "linetype" | "lineweight">): Ent2D {
  const d: V2 = [Math.abs(corner[0] - ctr[0]), Math.abs(corner[1] - ctr[1])];
  return rectangle(sub(ctr, d), add(ctr, d), like);
}

/** A rectangle on the side a-b, as high as q is from that side (on q's side). */
export function threePointRect(a: V2, b: V2, q: V2, like: Pick<Ent2D, "layer" | "color" | "linetype" | "lineweight">): Ent2D | null {
  const u = unit(sub(b, a));
  if (dist(a, b) < 1e-12) return null;
  const n = perp(u);
  const h = dot(sub(q, a), n);
  const up = mul(n, h);
  return { id: entId(), ...like, t: "pline", pts: [a, b, add(b, up), add(a, up)], closed: true };
}

/** An arc slot: round centre c, from angle a0 anticlockwise to a1 at radius r, w wide - one closed outline. */
export function arcSlot(c: V2, r: number, a0: number, a1: number, w: number, like: Pick<Ent2D, "layer" | "color" | "linetype" | "lineweight">): Ent2D | null {
  const h = w / 2;
  if (!(h > 0) || r - h <= 1e-9) return null;
  const sw = sweepOf(a0, a1);
  if (sw < 1e-9) return null;
  const g = Math.tan(sw / 4);
  return { id: entId(), ...like, t: "pline", pts: [polar(c, r + h, a0), polar(c, r + h, a1), polar(c, r - h, a1), polar(c, r - h, a0)], bulge: [g, 1, -g, 1], closed: true };
}

/** The end of an object nearest q, and the way it leaves the object there (outwards, as a line going on would). */
export function freeEnd(e: Ent2D, q: V2): { p: V2; dir: V2 } | null {
  if (e.t === "circle" || ((e.t === "pline" || e.t === "spline") && e.closed)) return null;
  const ps = piecesOf(e);
  if (!ps.length) return null;
  const first = ps[0];
  const last = ps[ps.length - 1];
  const s = pieceStart(first);
  const t = pieceEnd(last);
  if (dist(q, s) < dist(q, t)) return { p: s, dir: mul(pieceDir(first, 0), -1) };
  return { p: t, dir: pieceDir(last, pieceLen(last)) };
}

/** The arc from p, leaving it heading `dir`, to q (null: q straight ahead - a line, not an arc). */
export function tangentArc(p: V2, dir: V2, q: V2, like: Pick<Ent2D, "layer" | "color" | "linetype" | "lineweight">): Ent2D | null {
  const n = perp(unit(dir));
  const d = sub(q, p);
  const den = 2 * dot(d, n);
  if (Math.abs(den) < 1e-12 * (1 + dot(d, d))) return null;
  const k = dot(d, d) / den;
  const c = add(p, mul(n, k));
  const r = Math.abs(k);
  const ap = angleOf(sub(p, c));
  const aq = angleOf(sub(q, c));
  // Centre on the left: it turns anticlockwise from p to q; on the right, clockwise (drawn from q to p).
  return k > 0 ? { id: entId(), ...like, t: "arc", c, r, a0: norm(ap), a1: norm(aq) } : { id: entId(), ...like, t: "arc", c, r, a0: norm(aq), a1: norm(ap) };
}

/** A piece as round: its centre and radius (a whole circle's, an arc's), else null. */
const roundOf = (p: Piece): { c: V2; r: number } | null => (p.k === "a" ? { c: p.c, r: p.r } : null);
const nearestPiece = (e: Ent2D, q: V2): Piece | null => {
  let best: { p: Piece; d: number } | null = null;
  for (const p of piecesOf(e)) {
    const d = dist(pieceNearest(p, q).p, q);
    if (!best || d < best.d) best = { p, d };
  }
  return best?.p ?? null;
};

/**
 * A circle of radius r touching two objects (lines, arcs, circles), the one whose touching points are nearest where
 * each was picked. Null: there is none of that size.
 */
export function circleTangentTo(e1: Ent2D, at1: V2, e2: Ent2D, at2: V2, r: number): { c: V2; r: number } | null {
  const p1 = nearestPiece(e1, at1);
  const p2 = nearestPiece(e2, at2);
  if (!p1 || !p2 || !(r > 0)) return null;
  // Where the centre may be: as far as r from each object - two lines beside a line, two circles round a circle.
  const loci = (p: Piece): Piece[] => {
    if (p.k === "l") {
      const n = mul(perp(unit(sub(p.b, p.a))), r);
      return [{ k: "l", a: add(p.a, n), b: add(p.b, n) }, { k: "l", a: sub(p.a, n), b: sub(p.b, n) }];
    }
    const out: Piece[] = [{ k: "a", c: p.c, r: p.r + r, a0: 0, a1: TAU - 1e-12 }];
    if (Math.abs(p.r - r) > 1e-9) out.push({ k: "a", c: p.c, r: Math.abs(p.r - r), a0: 0, a1: TAU - 1e-12 });
    return out;
  };
  const touch = (p: Piece, c: V2): V2 => {
    if (p.k === "l") {
      const d = sub(p.b, p.a);
      const t = dot(sub(c, p.a), d) / (dot(d, d) || 1e-18);
      return add(p.a, mul(d, t));
    }
    return add(p.c, mul(unit(sub(c, p.c)), p.r));
  };
  let best: { c: V2; s: number } | null = null;
  for (const a of loci(p1))
    for (const b of loci(p2))
      for (const c of crossings(a, b, true)) {
        const s = dist(touch(p1, c), at1) + dist(touch(p2, c), at2);
        if (!best || s < best.s) best = { c, s };
      }
  return best ? { c: best.c, r } : null;
}

/** The four lines touching two circles: the one whose touching points are nearest where each circle was picked. */
export function lineTangentTo(c1: V2, r1: number, at1: V2, c2: V2, r2: number, at2: V2): [V2, V2] | null {
  const v = sub(c1, c2);
  const L = Math.hypot(v[0], v[1]);
  if (L < 1e-12) return null;
  let best: { a: V2; b: V2; s: number } | null = null;
  for (const s1 of [1, -1])
    for (const s2 of [1, -1]) {
      const D = (r1 * s1 - r2 * s2) / L;
      if (Math.abs(D) > 1) continue;
      const h = Math.sqrt(Math.max(0, 1 - D * D));
      for (const sg of [1, -1]) {
        const n = add(mul(v, D / L), mul(perp(v), (sg * h) / L));
        const a = sub(c1, mul(n, s1 * r1));
        const b = sub(c2, mul(n, s2 * r2));
        const s = dist(a, at1) + dist(b, at2);
        if (!best || s < best.s) best = { a, b, s };
      }
    }
  return best ? [best.a, best.b] : null;
}

/** Free ends of lines, open polylines and splines closer than `tol` (and not touching): each pair met halfway. */
export function closeGaps(ents: Ent2D[], tol: number): { ents: Ent2D[]; count: number } {
  type End = { i: number; k: "a" | "b" | "f" | "l"; p: V2; fixed: boolean };
  const ends: End[] = [];
  ents.forEach((e, i) => {
    if (e.t === "line") ends.push({ i, k: "a", p: e.a, fixed: false }, { i, k: "b", p: e.b, fixed: false });
    else if ((e.t === "pline" || e.t === "spline") && !e.closed && e.pts.length > 1) ends.push({ i, k: "f", p: e.pts[0], fixed: false }, { i, k: "l", p: e.pts[e.pts.length - 1], fixed: false });
    else if (e.t === "arc") ends.push({ i, k: "a", p: polar(e.c, e.r, e.a0), fixed: true }, { i, k: "b", p: polar(e.c, e.r, e.a1), fixed: true });
  });
  const out = ents.map((e) => structuredClone(e));
  const used = new Set<End>();
  const pairs: [End, End, number][] = [];
  for (let x = 0; x < ends.length; x++)
    for (let y = x + 1; y < ends.length; y++) {
      const A = ends[x];
      const B = ends[y];
      if (A.i === B.i) continue;
      const d = dist(A.p, B.p);
      if (d > 1e-9 && d <= tol) pairs.push([A, B, d]);
    }
  // A free end already touching another is not free: left as it is.
  const touching = new Set(ends.filter((A) => ends.some((B) => B !== A && B.i !== A.i && dist(A.p, B.p) <= 1e-9)));
  let count = 0;
  for (const [A, B] of pairs.sort((p, q) => p[2] - q[2])) {
    if (used.has(A) || used.has(B) || touching.has(A) || touching.has(B) || (A.fixed && B.fixed)) continue;
    const to = A.fixed ? A.p : B.fixed ? B.p : mul(add(A.p, B.p), 0.5);
    for (const E of [A, B]) {
      if (E.fixed) continue;
      const e = out[E.i];
      if (e.t === "line") e[E.k as "a" | "b"] = to;
      else if (e.t === "pline" || e.t === "spline") e.pts[E.k === "f" ? 0 : e.pts.length - 1] = to;
    }
    used.add(A).add(B);
    count++;
  }
  return { ents: out, count };
}

/** Lines across a circle or an arc through its centre, past its rim a little (centre linetype). */
export function centreMark(c: V2, r: number, like: Pick<Ent2D, "layer" | "color" | "linetype" | "lineweight">): Ent2D[] {
  const ext = r + Math.max(1, r * 0.15);
  const look = { ...like, linetype: "center" as const };
  return [
    { id: entId(), ...look, t: "line", a: [c[0] - ext, c[1]], b: [c[0] + ext, c[1]] },
    { id: entId(), ...look, t: "line", a: [c[0], c[1] - ext], b: [c[0], c[1] + ext] },
  ];
}

/** The line halfway between two lines (their ends paired the way they run), a little past both ends. */
export function centreLine(l1: { a: V2; b: V2 }, l2: { a: V2; b: V2 }, like: Pick<Ent2D, "layer" | "color" | "linetype" | "lineweight">): Ent2D | null {
  const same = dot(sub(l1.b, l1.a), sub(l2.b, l2.a)) >= 0;
  const [p, q] = same ? [l2.a, l2.b] : [l2.b, l2.a];
  const a = mul(add(l1.a, p), 0.5);
  const b = mul(add(l1.b, q), 0.5);
  if (dist(a, b) < 1e-12) return null;
  const u = unit(sub(b, a));
  const ext = Math.max(1, dist(a, b) * 0.05);
  return { id: entId(), ...like, linetype: "center", t: "line", a: sub(a, mul(u, ext)), b: add(b, mul(u, ext)) };
}

// ------------------------------------------------------------------ the tools

const RECTCEN: CommandDef = {
  name: "RECTCEN",
  aliases: ["RECC"],
  label: "Centre rectangle",
  group: "Draw",
  icon: "rect",
  hint: "Pick the centre, then a corner",
  run: async (c) => {
    const ctr = await point(c, "Centre");
    const q = await point(c, "Corner", { base: ctr, size: "wh2", preview: (x) => [ghost(centreRect(ctr, x, c.like()))] });
    if (Math.abs(q[0] - ctr[0]) < 1e-12 || Math.abs(q[1] - ctr[1]) < 1e-12) return c.say("A rectangle needs a width and a height");
    change(c, [], [centreRect(ctr, q, c.like())]);
  },
};

const RECT3P: CommandDef = {
  name: "RECT3P",
  aliases: ["REC3"],
  label: "3-point rectangle",
  group: "Draw",
  icon: "rect",
  hint: "Pick the two ends of one side (it can lie at any angle), then how high it is",
  run: async (c) => {
    const a = await point(c, "First corner");
    const b = await point(c, "Second corner (one side)", { base: a });
    const q = await point(c, "Height (a point on the far side)", { base: b, preview: (x) => { const e = threePointRect(a, b, x, c.like()); return e ? [ghost(e)] : []; } });
    const e = threePointRect(a, b, q, c.like());
    if (!e || Math.abs(dot(sub(q, a), perp(unit(sub(b, a))))) < 1e-12) return c.say("A rectangle needs a width and a height");
    change(c, [], [e]);
  },
};

const CIRCLE2P: CommandDef = {
  name: "CIRCLE2P",
  aliases: ["C2P"],
  label: "2-point circle",
  group: "Draw",
  icon: "circle",
  hint: "Pick the two ends of a diameter",
  run: async (c) => {
    const a = await point(c, "First end of the diameter");
    const b = await point(c, "Second end", { base: a, preview: (x) => [{ id: "_", ...c.like(), t: "circle", c: mul(add(a, x), 0.5), r: dist(a, x) / 2 }] });
    if (dist(a, b) < 1e-12) return;
    change(c, [], [{ id: entId(), ...c.like(), t: "circle", c: mul(add(a, b), 0.5), r: dist(a, b) / 2 }]);
  },
};

const CIRCLE3P: CommandDef = {
  name: "CIRCLE3P",
  aliases: ["C3P"],
  label: "3-point circle",
  group: "Draw",
  icon: "circle",
  hint: "Pick three points the circle goes through",
  run: async (c) => {
    const a = await point(c, "First point on the circle");
    const b = await point(c, "Second point", { base: a });
    const q = await point(c, "Third point", { base: b, preview: (x) => (circle3(a, b, x) ? [{ id: "_", ...c.like(), t: "circle", ...circle3(a, b, x)! }] : []) });
    const ci = circle3(a, b, q);
    if (!ci) return c.say("The three points are in line: no circle through them");
    change(c, [], [{ id: entId(), ...c.like(), t: "circle", ...ci }]);
  },
};

const touchable = (e: Ent2D) => e.t === "line" || e.t === "circle" || e.t === "arc" || e.t === "pline" || e.t === "xline";

const CIRCLETTR: CommandDef = {
  name: "CIRCLETTR",
  aliases: ["TTR"],
  label: "Tangent circle",
  group: "Draw",
  icon: "circle",
  hint: "Pick two objects the circle touches (near where it should touch them), then its radius",
  run: async (c) => {
    const one = await c.ask.pick("First object to touch", { filter: touchable });
    if (!one || typeof one === "string") throw new Cancel();
    const two = await c.ask.pick("Second object to touch", { filter: touchable });
    if (!two || typeof two === "string") throw new Cancel();
    const r = await number(c, "Radius", (c.mem.ttrR as number) ?? 10);
    if (!(r > 0)) return c.say("The radius must be more than 0");
    c.mem.ttrR = r;
    const xl = (e: Ent2D): Ent2D => (e.t === "xline" ? { ...e, t: "line", a: sub(e.p, mul(e.d, 1e5)), b: add(e.p, mul(e.d, 1e5)) } as Ent2D : e);
    const ci = circleTangentTo(xl(one.e), one.at, xl(two.e), two.at, r);
    if (!ci) return c.say("No circle of that radius touches both");
    change(c, [], [{ id: entId(), ...c.like(), t: "circle", c: ci.c, r }]);
  },
};

const ARCCEN: CommandDef = {
  name: "ARCCEN",
  aliases: ["AC"],
  label: "Centre arc",
  group: "Draw",
  icon: "arc",
  hint: "Pick the centre, the start, then the end (anticlockwise)",
  run: async (c) => {
    const ctr = await point(c, "Centre");
    const s = await point(c, "Start point", { base: ctr });
    const r = dist(ctr, s);
    if (r < 1e-12) return;
    const a0 = angleOf(sub(s, ctr));
    const q = await point(c, "End point (anticlockwise)", { base: ctr, preview: (x) => [{ id: "_", ...c.like(), t: "arc", c: ctr, r, a0, a1: angleOf(sub(x, ctr)) }] });
    change(c, [], [{ id: entId(), ...c.like(), t: "arc", c: ctr, r, a0: norm(a0), a1: norm(angleOf(sub(q, ctr))) }]);
  },
};

const ARCTAN: CommandDef = {
  name: "ARCTAN",
  aliases: ["AT"],
  label: "Tangent arc",
  group: "Draw",
  icon: "arc",
  hint: "Pick near the end of a line or an arc, then where the arc goes: it carries on smoothly from that end",
  run: async (c) => {
    const got = await c.ask.pick("End of a line, arc or polyline to go on from", { filter: (e) => !!freeEnd(e, [0, 0]) });
    if (!got || typeof got === "string") throw new Cancel();
    const end = freeEnd(got.e, got.at);
    if (!end) return c.say("That has no free end");
    const q = await point(c, "End of the arc", { base: end.p, preview: (x) => { const a = tangentArc(end.p, end.dir, x, c.like()); return a ? [ghost(a)] : []; } });
    const a = tangentArc(end.p, end.dir, q, c.like());
    if (!a) return c.say("Straight ahead: that is a line, not an arc");
    change(c, [], [a]);
  },
};

const SLOTOVERALL: CommandDef = {
  name: "SLOTOVERALL",
  aliases: ["SLO"],
  label: "Overall slot",
  group: "Draw",
  icon: "slot",
  hint: "Pick the slot's two far ends (its whole length), then its width",
  run: async (c) => {
    const a = await point(c, "First end");
    const b = await point(c, "Other end", { base: a });
    const w = await number(c, "Width", (c.mem.slotW as number) ?? 10, b);
    c.mem.slotW = w;
    const L = dist(a, b);
    if (!(w > 0) || L <= w) return c.say("The slot must be longer than it is wide");
    const u = unit(sub(b, a));
    change(c, [], [slot(add(a, mul(u, w / 2)), sub(b, mul(u, w / 2)), w / 2, c.like())]);
  },
};

const SLOTCEN: CommandDef = {
  name: "SLOTCEN",
  aliases: ["SLC"],
  label: "Centre slot",
  group: "Draw",
  icon: "slot",
  hint: "Pick the slot's middle, the centre of one end, then its width",
  run: async (c) => {
    const m = await point(c, "Middle of the slot");
    const b = await point(c, "Centre of one end", { base: m });
    const w = await number(c, "Width", (c.mem.slotW as number) ?? 10, b);
    c.mem.slotW = w;
    if (!(w > 0) || dist(m, b) < 1e-12) return;
    change(c, [], [slot(sub(mul(m, 2), b), b, w / 2, c.like())]);
  },
};

const ARCSLOT: CommandDef = {
  name: "ARCSLOT",
  aliases: ["ASL"],
  label: "Arc slot",
  group: "Draw",
  icon: "slot",
  hint: "Pick the centre of the arc, the centre of the slot's first end, the second end (anticlockwise), then its width",
  run: async (c) => {
    const ctr = await point(c, "Centre of the arc");
    const s = await point(c, "Centre of the first end", { base: ctr });
    const r = dist(ctr, s);
    if (r < 1e-12) return;
    const a0 = angleOf(sub(s, ctr));
    const w0 = (c.mem.slotW as number) ?? Math.min(10, r);
    const q = await point(c, "Centre of the second end (anticlockwise)", { base: ctr, preview: (x) => { const e = arcSlot(ctr, r, a0, angleOf(sub(x, ctr)), w0, c.like()); return e ? [ghost(e)] : []; } });
    const w = await number(c, "Width", w0);
    c.mem.slotW = w;
    const e = arcSlot(ctr, r, a0, angleOf(sub(q, ctr)), w, c.like());
    if (!e) return c.say("The width must be more than 0 and less than twice the radius");
    change(c, [], [e]);
  },
};

const SPIRAL: CommandDef = {
  name: "SPIRAL",
  aliases: ["SPI"],
  label: "Spiral",
  group: "Draw",
  icon: "spline",
  hint: "Pick the centre, then the start radius, the gap between turns and how many turns",
  run: async (c) => {
    const ctr = await point(c, "Centre");
    const r0 = await number(c, "Start radius", (c.mem.spR0 as number) ?? 0, ctr);
    const gap = await number(c, "Gap between turns", (c.mem.spGap as number) ?? 5);
    const turns = await number(c, "Turns", (c.mem.spTurns as number) ?? 3);
    if (!(gap > 0) || !(turns > 0) || r0 < 0) return c.say("The gap and the turns must be more than 0");
    Object.assign(c.mem, { spR0: r0, spGap: gap, spTurns: turns });
    const pts = spiralPoints(ctr, r0, gap, turns) as V2[];
    change(c, [], [{ id: entId(), ...c.like(), t: "spline", pts }]);
  },
};

const EQUATION: CommandDef = {
  name: "EQUATION",
  aliases: ["EQ"],
  label: "Equation curve",
  group: "Draw",
  icon: "spline",
  hint: "Type x(t) and y(t) as formulas (sin, cos, sqrt, pi…), t's range, then where its 0,0 goes",
  run: async (c) => {
    const xs = (await c.ask.text("x(t) =", { def: (c.mem.eqX as string) ?? "t" })) ?? (c.mem.eqX as string) ?? "t";
    const ys = (await c.ask.text("y(t) =", { def: (c.mem.eqY as string) ?? "10*sin(t)" })) ?? (c.mem.eqY as string) ?? "10*sin(t)";
    let fx: (t: number) => number;
    let fy: (t: number) => number;
    try {
      fx = formula(xs);
      fy = formula(ys);
    } catch (err) {
      return c.say(`Not understood: ${(err as Error).message}`);
    }
    const t0 = await number(c, "t from", (c.mem.eqT0 as number) ?? 0);
    const t1 = await number(c, "t to", (c.mem.eqT1 as number) ?? 2 * Math.PI);
    if (t0 === t1) return c.say("t from and t to must differ");
    Object.assign(c.mem, { eqX: xs, eqY: ys, eqT0: t0, eqT1: t1 });
    const n = 120;
    const curve: V2[] = [];
    for (let k = 0; k < n; k++) {
      const t = t0 + ((t1 - t0) * k) / (n - 1);
      const p: V2 = [fx(t), fy(t)];
      if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) return c.say(`No value at t = ${fmt(t)}`);
      curve.push(p);
    }
    const at = await point(c, "Where its 0,0 goes", { preview: (o) => [{ id: "_", ...c.like(), t: "spline", pts: curve.map((p) => add(p, o)) }] });
    const pts = curve.map((p) => add(p, at)).filter((p, k, all) => k === 0 || dist(p, all[k - 1]) > 1e-9);
    const closed = pts.length > 3 && dist(pts[0], pts[pts.length - 1]) < 1e-6;
    if (closed) pts.pop();
    change(c, [], [{ id: entId(), ...c.like(), t: "spline", pts, ...(closed ? { closed: true } : {}) }]);
  },
};

const CONIC: CommandDef = {
  name: "CONIC",
  aliases: ["CON"],
  label: "Conic curve",
  group: "Draw",
  icon: "arc",
  hint: "Pick the start, the end, then the corner both ends head to; then how full it is (rho 0-1: 0.5 a parabola)",
  run: async (c) => {
    const a = await point(c, "Start");
    const b = await point(c, "End", { base: a });
    const rho0 = (c.mem.rho as number) ?? 0.5;
    const curve = (apex: V2, rho: number): V2[] => Array.from({ length: 17 }, (_, i) => conicPoint(a, apex, b, rho, i / 16) as V2);
    const apex = await point(c, "Corner the ends head to", { base: b, preview: (q) => [{ id: "_", ...c.like(), t: "spline", pts: curve(q, rho0) }] });
    const rho = await number(c, "Rho (0 to 1)", rho0);
    if (!(rho > 0 && rho < 1)) return c.say("Rho is more than 0 and less than 1");
    c.mem.rho = rho;
    if (Math.abs((apex[0] - a[0]) * (b[1] - a[1]) - (apex[1] - a[1]) * (b[0] - a[0])) < 1e-9) return c.say("The corner is in line with the ends: no curve");
    change(c, [], [{ id: entId(), ...c.like(), t: "spline", pts: curve(apex, rho) }]);
  },
};

const PTLIST: CommandDef = {
  name: "PTLIST",
  aliases: ["PTS"],
  label: "Points from a list",
  group: "Draw",
  icon: "sketchPoint",
  hint: "Paste or type x,y one a line (a spreadsheet's columns too); then as points, a polyline or a spline",
  run: async (c) => {
    const text = await c.ask.text("Points, one x,y a line", { multiline: true });
    if (!text) throw new Cancel();
    const pts = parsePointList(text) as V2[];
    if (!pts.length) return c.say("No x,y found in that");
    const as = pts.length < 2 ? "Points" : await c.ask.point("As [Points/Polyline/Spline]", { keywords: ["Points", "Polyline", "Spline"] });
    if (as === "Polyline") change(c, [], [{ id: entId(), ...c.like(), t: "pline", pts }]);
    else if (as === "Spline") change(c, [], [{ id: entId(), ...c.like(), t: "spline", pts }]);
    else if (as === "Points" || as === null) change(c, [], pts.map((p): Ent2D => ({ id: entId(), ...c.like(), t: "point", p })));
    else throw new Cancel();
    c.say(`${pts.length} points`);
  },
};

const CLOSEGAPS: CommandDef = {
  name: "CLOSEGAPS",
  aliases: ["GAPS"],
  label: "Close gaps",
  group: "Modify",
  icon: "joinCurves",
  hint: "Pick the objects, then how big a gap may be: ends that nearly meet are made to meet",
  run: async (c) => {
    const os = await objects(c);
    if (!os.length) return;
    const tol = await number(c, "Gaps up to", (c.mem.gapTol as number) ?? 0.5);
    c.mem.gapTol = tol;
    const r = closeGaps(os, tol);
    if (!r.count) return c.say("No gaps that small");
    change(c, [], [], r.ents);
    c.say(`${r.count} gaps closed`);
  },
};

const OFFSETBOTH: CommandDef = {
  name: "OFFSETBOTH",
  aliases: ["OB"],
  label: "Offset both sides",
  group: "Modify",
  icon: "offset",
  hint: "Type the distance, then pick objects: a copy on each side",
  run: async (c) => {
    const d = await number(c, "Offset distance", (c.mem.offD as number) ?? 5);
    if (!(d > 0)) return c.say("The distance must be more than 0");
    c.mem.offD = d;
    const os = await objects(c);
    const made: Ent2D[] = [];
    for (const e of os) {
      const p = piecesOf(e)[0];
      if (!p) continue;
      const mid = pieceNearest(p, mul(add(pieceStart(p), pieceEnd(p)), 0.5));
      const n = perp(pieceDir(p, mid.s));
      for (const s of [1, -1]) {
        const o = offset(e, d, add(mid.p, mul(n, s * d)));
        if (o) made.push(o);
      }
    }
    if (!made.length) return c.say("Nothing to offset");
    change(c, [], made);
  },
};

const TANLINE: CommandDef = {
  name: "TANLINE",
  aliases: ["TL"],
  label: "Tangent line",
  group: "Draw",
  icon: "line",
  hint: "Pick two circles or arcs near where the line should touch them",
  run: async (c) => {
    const round = (e: Ent2D) => e.t === "circle" || e.t === "arc";
    const one = await c.ask.pick("First circle or arc", { filter: round });
    if (!one || typeof one === "string") throw new Cancel();
    const two = await c.ask.pick("Second circle or arc", { filter: round });
    if (!two || typeof two === "string") throw new Cancel();
    const r1 = roundOf(piecesOf(one.e)[0]);
    const r2 = roundOf(piecesOf(two.e)[0]);
    if (!r1 || !r2) throw new Cancel();
    const l = lineTangentTo(r1.c, r1.r, one.at, r2.c, r2.r, two.at);
    if (!l) return c.say("No line touches both");
    change(c, [], [{ id: entId(), ...c.like(), t: "line", a: l[0], b: l[1] }]);
  },
};

const CENTERMARK: CommandDef = {
  name: "CENTERMARK",
  aliases: ["CM"],
  label: "Centre mark",
  group: "Annotate",
  icon: "plus",
  hint: "Pick circles and arcs: a cross through each centre, in the centre linetype",
  run: async (c) => {
    const os = await c.ask.select("Circles and arcs", { filter: (e) => e.t === "circle" || e.t === "arc" });
    const made = os.flatMap((e) => (e.t === "circle" || e.t === "arc" ? centreMark(e.c, e.r, c.like()) : []));
    if (made.length) change(c, [], made);
  },
};

const CENTERLINE: CommandDef = {
  name: "CENTERLINE",
  aliases: ["CL"],
  label: "Centre line",
  group: "Annotate",
  icon: "construction",
  hint: "Pick two lines: a centre line halfway between them",
  run: async (c) => {
    const one = await c.ask.pick("First line", { filter: (e) => e.t === "line" });
    if (!one || typeof one === "string" || one.e.t !== "line") throw new Cancel();
    const two = await c.ask.pick("Second line", { filter: (e) => e.t === "line" });
    if (!two || typeof two === "string" || two.e.t !== "line") throw new Cancel();
    const e = centreLine(one.e, two.e, c.like());
    if (!e) return c.say("The lines meet in the middle: no centre line");
    change(c, [], [e]);
  },
};

/** The arc from a to b, turning anticlockwise, of radius r (r < 0: the long way round), or null if r is too short. */
export function arcEndsRadius(a: V2, b: V2, r: number, like: Pick<Ent2D, "layer" | "color" | "linetype" | "lineweight">): Ent2D | null {
  const half = dist(a, b) / 2;
  const R = Math.abs(r);
  if (half < 1e-12 || R < half - 1e-9) return null;
  const h = Math.sqrt(Math.max(0, R * R - half * half)) * (r < 0 ? -1 : 1);
  const c = add(mul(add(a, b), 0.5), mul(perp(unit(sub(b, a))), h));
  return { id: entId(), ...like, t: "arc", c, r: R, a0: norm(angleOf(sub(a, c))), a1: norm(angleOf(sub(b, c))) };
}

/** The arc from a to b sweeping `sweep` radians anticlockwise (0 to 2π), or null. */
export function arcEndsAngle(a: V2, b: V2, sweep: number, like: Pick<Ent2D, "layer" | "color" | "linetype" | "lineweight">): Ent2D | null {
  const half = dist(a, b) / 2;
  if (half < 1e-12 || !(sweep > 1e-9 && sweep < TAU - 1e-9)) return null;
  const R = half / Math.sin(sweep / 2);
  const h = half / Math.tan(sweep / 2);
  const c = add(mul(add(a, b), 0.5), mul(perp(unit(sub(b, a))), h));
  return { id: entId(), ...like, t: "arc", c, r: Math.abs(R), a0: norm(angleOf(sub(a, c))), a1: norm(angleOf(sub(b, c))) };
}

/** A smooth curve joining two ends, p1 and p2, each d the way its object leaves that end outwards (points along it). */
export function blendPoints(p1: V2, d1: V2, p2: V2, d2: V2, n = 9): V2[] {
  const k = dist(p1, p2) / 3;
  const c1 = add(p1, mul(unit(d1), k));
  const c2 = add(p2, mul(unit(d2), k));
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const u = 1 - t;
    return add(add(mul(p1, u * u * u), mul(c1, 3 * u * u * t)), add(mul(c2, 3 * u * t * t), mul(p2, t * t * t)));
  });
}

const ARCSER: CommandDef = {
  name: "ARCSER",
  aliases: ["ASER"],
  label: "Arc: start, end, radius",
  group: "Draw",
  icon: "arc",
  hint: "Pick its two ends, then its radius (anticlockwise from the start; a minus radius goes the long way round)",
  run: async (c) => {
    const a = await point(c, "Start point");
    const b = await point(c, "End point", { base: a });
    const r = await number(c, "Radius (minus: the long way round)", Math.round(dist(a, b) * 0.75 * 1000) / 1000, b);
    const e = arcEndsRadius(a, b, r, c.like());
    if (!e) return c.say("The radius is less than half the distance between the ends: no arc");
    change(c, [], [e]);
  },
};

const ARCSEA: CommandDef = {
  name: "ARCSEA",
  aliases: ["ASEA"],
  label: "Arc: start, end, angle",
  group: "Draw",
  icon: "arc",
  hint: "Pick its two ends, then the angle it sweeps (anticlockwise from the start)",
  run: async (c) => {
    const a = await point(c, "Start point");
    const b = await point(c, "End point", { base: a });
    const deg = await number(c, "Included angle (degrees)", (c.mem.arcSweep as number) ?? 90);
    c.mem.arcSweep = deg;
    const e = arcEndsAngle(a, b, (deg * Math.PI) / 180, c.like());
    if (!e) return c.say("The angle is more than 0 and less than 360");
    change(c, [], [e]);
  },
};

const BLEND: CommandDef = {
  name: "BLEND",
  aliases: ["BLE"],
  label: "Blend curve",
  group: "Draw",
  icon: "spline",
  hint: "Pick near the end of one line, arc or curve, then near the end of another: a smooth curve joins them",
  run: async (c) => {
    const one = await c.ask.pick("End of the first line, arc or curve", { filter: (e) => !!freeEnd(e, [0, 0]) });
    if (!one || typeof one === "string") throw new Cancel();
    const e1 = freeEnd(one.e, one.at);
    if (!e1) return c.say("That has no free end");
    const two = await c.ask.pick("End of the second", { filter: (e) => !!freeEnd(e, [0, 0]) });
    if (!two || typeof two === "string") throw new Cancel();
    const e2 = freeEnd(two.e, two.at);
    if (!e2) return c.say("That has no free end");
    if (dist(e1.p, e2.p) < 1e-9) return c.say("The ends already meet");
    // (Each control point out along the way its object leaves its end, so the curve carries on from both smoothly.)
    change(c, [], [{ id: entId(), ...c.like(), t: "spline", pts: blendPoints(e1.p, e1.dir, e2.p, e2.dir) }]);
  },
};

/** The objects in their new drawing order: `ids` brought to the front or sent to the back, or put just above or under `ref`. */
export function reorder(ents: Ent2D[], ids: Set<string>, how: "front" | "back" | "above" | "under", ref?: Set<string>): Ent2D[] {
  const moved = ents.filter((e) => ids.has(e.id));
  const rest = ents.filter((e) => !ids.has(e.id));
  if (how === "front") return [...rest, ...moved];
  if (how === "back") return [...moved, ...rest];
  const at = (ix: number[]) => (how === "above" ? Math.max(...ix) + 1 : Math.min(...ix));
  const refIx = rest.map((e, i) => (ref?.has(e.id) ? i : -1)).filter((i) => i >= 0);
  if (!refIx.length) return ents;
  const k = at(refIx);
  return [...rest.slice(0, k), ...moved, ...rest.slice(k)];
}

/** The order as it is drawn now (hatches and pictures under the rest), so that a change by hand starts from what is seen. */
export function shownOrder(ents: Ent2D[]): Ent2D[] {
  const under = (e: Ent2D) => e.t === "image" || e.t === "hatch";
  return [...ents.filter(under), ...ents.filter((e) => !under(e))];
}

const DRAWORDER: CommandDef = {
  name: "DRAWORDER",
  aliases: ["DR"],
  label: "Draw order",
  group: "Modify",
  icon: "layers",
  hint: "Pick objects, then Front, Back, Above or Under (another object): which is drawn over which",
  run: async (c) => {
    const os = await objects(c);
    if (!os.length) return;
    const k = await c.ask.point("Which way [Front/Back/Above objects/Under objects] <Front>", { keywords: ["Front", "Back", "Above", "Under"], none: true });
    const how = k === "Back" ? "back" : k === "Above" ? "above" : k === "Under" ? "under" : "front";
    let ref: Set<string> | undefined;
    if (how === "above" || how === "under") {
      const r = await c.ask.select(how === "above" ? "Objects to go above" : "Objects to go under");
      if (!r.length) return;
      ref = new Set(r.map((e) => e.id));
    }
    const ids = new Set(os.map((e) => e.id));
    c.commit((d) => {
      d.ents = reorder(d.ordered ? d.ents : shownOrder(d.ents), ids, how, ref);
      d.ordered = true;
    });
    c.setSelection([...ids]);
  },
};

/** Text and dimensions, or hatches, brought over or sent under everything else at once. */
const orderAll = (name: string, label: string, hint: string, pick: (e: Ent2D) => boolean, how: "front" | "back"): CommandDef => ({
  name,
  aliases: [],
  label,
  group: "Modify",
  icon: "layers",
  hint,
  run: async (c) => {
    const ids = new Set(c.d().ents.filter(pick).map((e) => e.id));
    if (!ids.size) return c.say("There are none in the drawing");
    c.commit((d) => {
      d.ents = reorder(d.ordered ? d.ents : shownOrder(d.ents), ids, how);
      d.ordered = true;
    });
  },
});
const TEXTTOFRONT = orderAll("TEXTTOFRONT", "Text and dimensions to the front", "Every text, dimension and leader drawn over the rest", (e) => e.t === "text" || e.t === "dim" || e.t === "leader" || e.t === "table", "front");
const HATCHTOBACK = orderAll("HATCHTOBACK", "Hatches to the back", "Every hatch drawn under the rest", (e) => e.t === "hatch", "back");

export const MORE_COMMANDS: CommandDef[] = [DRAWORDER, TEXTTOFRONT, HATCHTOBACK, ARCSER, ARCSEA, BLEND, RECTCEN, RECT3P, CIRCLE2P, CIRCLE3P, CIRCLETTR, ARCCEN, ARCTAN, SLOTOVERALL, SLOTCEN, ARCSLOT, SPIRAL, EQUATION, CONIC, PTLIST, TANLINE, CLOSEGAPS, OFFSETBOTH, CENTERMARK, CENTERLINE];

/** The new tools' own pictures (24×24, drawn in the line colour). */
export const MORE_ICONS: Record<string, string> = (() => {
  const svg = (inner: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
  const dot = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="1.6" fill="currentColor" stroke="none"/>`;
  return {
    RECTCEN: svg(`<rect x="4" y="6" width="16" height="12" rx="1"/>${dot(12, 12)}<path d="M12 12L20 18" opacity="0.5"/>`),
    RECT3P: svg(`<path d="M4 15L14 5L20 11L10 21Z"/>${dot(4, 15)}${dot(14, 5)}${dot(20, 11)}`),
    CIRCLE2P: svg(`<circle cx="12" cy="12" r="8"/><path d="M4 12H20" opacity="0.5"/>${dot(4, 12)}${dot(20, 12)}`),
    CIRCLE3P: svg(`<circle cx="12" cy="12" r="8"/>${dot(4, 12)}${dot(12, 4)}${dot(18, 17.5)}`),
    CIRCLETTR: svg(`<circle cx="12" cy="11" r="5"/><path d="M3 20H21M3 6L9 20" opacity="0.6"/>`),
    ARCCEN: svg(`<path d="M18 12A6 6 0 0 0 6 12"/>${dot(12, 12)}<path d="M12 12L18 12" opacity="0.5"/>`),
    ARCTAN: svg(`<path d="M3 18H11"/><path d="M11 18A6 6 0 0 0 17 12V7"/>${dot(11, 18)}`),
    SLOTOVERALL: svg(`<rect x="3" y="8" width="18" height="8" rx="4"/><path d="M3 20H21" opacity="0.5"/>`),
    SLOTCEN: svg(`<rect x="3" y="8" width="18" height="8" rx="4"/>${dot(12, 12)}`),
    ARCSLOT: svg(`<path d="M5 17A9 9 0 0 1 19 17"/><path d="M8.5 17A5.5 5.5 0 0 1 15.5 17" opacity="0.5"/><path d="M5 17A1.75 1.75 0 0 0 8.5 17M15.5 17A1.75 1.75 0 0 0 19 17"/>`),
    SPIRAL: svg(`<path d="M12 12C13 11 14 12 13.5 13.5C13 15 10.5 15 10 13C9 10.5 11.5 8.5 14 9C17 9.5 18 13 16.5 15.5C14.5 19 9 19 7 15.5C4.5 11 7.5 5 13 5"/>`),
    EQUATION: svg(`<path d="M3 12C5 5 7 5 9 12S13 19 15 12S19 5 21 12"/>`),
    CONIC: svg(`<path d="M4 19C6 10 10 6 19 5" /><path d="M4 19L4 5L19 5" opacity="0.4"/>`),
    PTLIST: svg(`${dot(5, 17)}${dot(9, 11)}${dot(14, 13)}${dot(19, 6)}<path d="M4 4H10M4 7H8" opacity="0.5"/>`),
    TANLINE: svg(`<circle cx="7" cy="14" r="4"/><circle cx="17" cy="12" r="2.5"/><path d="M5 10.2L16 9.6" />`),
    CLOSEGAPS: svg(`<path d="M3 16L10 9M14 9L21 16"/><path d="M10 9H14" stroke-dasharray="1.5 1.5"/>`),
    OFFSETBOTH: svg(`<path d="M3 12H21"/><path d="M3 7H21M3 17H21" opacity="0.55"/>`),
    CENTERMARK: svg(`<circle cx="12" cy="12" r="6"/><path d="M12 3V9M12 15V21M3 12H9M15 12H21" stroke-dasharray="3 2"/>`),
    CENTERLINE: svg(`<path d="M5 4V20M19 4V20"/><path d="M12 2V22" stroke-dasharray="4 2 1 2"/>`),
  };
})();
