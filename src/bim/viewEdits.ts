// What is done to a drawn view (types ViewEdit): a broken-out section (inside an outline, the view cut to a depth),
// cropped to a box, broken (a stretch of a long part taken out, the two ends brought together, sizes across the break
// still the whole length). Worked on the view's lines themselves (M/L/Z polylines), so the sheet's layout, picking
// and sizes all see the view as drawn.

import type { ViewEdit } from "../doc/types";
import type { ProjectedView, ViewBody, ViewEdge } from "../kernel/protocol";

type P = [number, number];
type Run = { pts: P[]; closed: boolean };

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function parsePath(d: string): Run[] {
  const out: Run[] = [];
  let cur: Run | null = null;
  const re = /([MLZ])\s*(?:(-?[\d.eE+-]+)[ ,](-?[\d.eE+-]+))?/g;
  for (let m = re.exec(d); m; m = re.exec(d)) {
    if (m[1] === "Z") {
      if (cur) cur.closed = true;
      continue;
    }
    const p: P = [Number(m[2]), Number(m[3])];
    if (m[1] === "M" || !cur) {
      cur = { pts: [p], closed: false };
      out.push(cur);
    } else cur.pts.push(p);
  }
  return out;
}

export function pathOf(runs: Run[]): string {
  return runs
    .filter((r) => r.pts.length > 1)
    .map((r) => r.pts.map((p, i) => `${i ? "L" : "M"}${r3(p[0])} ${r3(p[1])}`).join("") + (r.closed ? "Z" : ""))
    .join("");
}

/** Is p inside the polygon (even-odd)? */
export function inPoly(p: P, poly: P[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The pieces of a polyline (open runs) kept by `keep`, cut where it crosses the polygon's sides. */
function clipRunPoly(pts: P[], poly: P[], keepInside: boolean): P[][] {
  const out: P[][] = [];
  let cur: P[] = [];
  const flush = () => {
    if (cur.length > 1) out.push(cur);
    cur = [];
  };
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    // Where the segment crosses the polygon's sides (as fractions along it).
    const ts = [0, 1];
    for (let k = 0, j = poly.length - 1; k < poly.length; j = k++) {
      const c = poly[j];
      const d = poly[k];
      const den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]);
      if (Math.abs(den) < 1e-12) continue;
      const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den;
      const u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
      if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
    }
    ts.sort((x, y) => x - y);
    const at = (t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    for (let s = 0; s + 1 < ts.length; s++) {
      if (ts[s + 1] - ts[s] < 1e-12) continue;
      const keep = inPoly(at((ts[s] + ts[s + 1]) / 2), poly) === keepInside;
      if (!keep) {
        flush();
        continue;
      }
      const p0 = at(ts[s]);
      const p1 = at(ts[s + 1]);
      if (!cur.length) cur.push(p0);
      cur.push(p1);
    }
  }
  flush();
  return out;
}

const closeRun = (r: Run): P[] => (r.closed && r.pts.length > 1 ? [...r.pts, r.pts[0]] : r.pts);

function clipPathPoly(d: string, poly: P[], keepInside: boolean): string {
  if (!d) return d;
  return pathOf(parsePath(d).flatMap((r) => clipRunPoly(closeRun(r), poly, keepInside).map((pts) => ({ pts, closed: false }))));
}

/** A closed polygon kept on one side of a line (Sutherland–Hodgman): k = axis, keep where sign·(p[k] - at) ≥ 0. */
function clipLoopHalf(pts: P[], k: 0 | 1, at: number, sign: 1 | -1): P[] {
  const out: P[] = [];
  const inside = (p: P) => sign * (p[k] - at) >= -1e-12;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const ia = inside(a);
    const ib = inside(b);
    if (ia) out.push(a);
    if (ia !== ib) {
      const t = (at - a[k]) / (b[k] - a[k]);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

/** Open polylines kept on one side of a line. */
function clipRunHalf(pts: P[], k: 0 | 1, at: number, sign: 1 | -1): P[][] {
  const box: P[] = k === 0 ? (sign > 0 ? [[at, -1e9], [1e9, -1e9], [1e9, 1e9], [at, 1e9]] : [[-1e9, -1e9], [at, -1e9], [at, 1e9], [-1e9, 1e9]]) : sign > 0 ? [[-1e9, at], [1e9, at], [1e9, 1e9], [-1e9, 1e9]] : [[-1e9, -1e9], [1e9, -1e9], [1e9, at], [-1e9, at]];
  return clipRunPoly(pts, box, true);
}

const shiftP = (p: P, k: 0 | 1, by: number): P => (k === 0 ? [p[0] + by, p[1]] : [p[0], p[1] + by]);

function edgePts(e: ViewEdge): P[] {
  return "m" in e ? [e.a, e.m, e.b] : [e.a, e.b];
}

/** A view's lines and edges with a stretch [from, to] along axis k taken out, the far side moved back by `shift`. */
function breakBody(b: ViewBody, k: 0 | 1, from: number, to: number, shift: number): ViewBody {
  const lines = (d: string) =>
    d &&
    pathOf(
      parsePath(d).flatMap((r) => {
        const pts = closeRun(r);
        return [...clipRunHalf(pts, k, from, -1).map((q) => ({ pts: q, closed: false })), ...clipRunHalf(pts, k, to, 1).map((q) => ({ pts: q.map((p) => shiftP(p, k, -shift)), closed: false }))];
      }),
    );
  const loops = (d: string | undefined) =>
    d &&
    pathOf(
      parsePath(d).flatMap((r) => [
        { pts: clipLoopHalf(r.pts, k, from, -1), closed: true },
        { pts: clipLoopHalf(r.pts, k, to, 1).map((p) => shiftP(p, k, -shift)), closed: true },
      ]),
    );
  const edges: ViewEdge[] = [];
  for (const e of b.edges) {
    const ps = edgePts(e);
    if (ps.every((p) => p[k] <= from + 1e-9)) edges.push(e);
    else if (ps.every((p) => p[k] >= to - 1e-9)) {
      const mv = (p: P) => shiftP(p, k, -shift);
      edges.push("m" in e ? { ...e, a: mv(e.a), m: mv(e.m), b: mv(e.b), c: mv(e.c) } : { a: mv(e.a), b: mv(e.b) });
    } else if (!("m" in e)) {
      for (const q of clipRunHalf([e.a, e.b], k, from, -1)) edges.push({ a: q[0], b: q[q.length - 1] });
      for (const q of clipRunHalf([e.a, e.b], k, to, 1)) edges.push({ a: shiftP(q[0], k, -shift), b: shiftP(q[q.length - 1], k, -shift) });
    }
  }
  const spot = (p: P | undefined) => (!p ? undefined : p[k] <= from ? p : p[k] >= to ? shiftP(p, k, -shift) : undefined);
  const out: ViewBody = { ...b, visible: lines(b.visible), tangent: lines(b.tangent), hidden: lines(b.hidden), edges, anchor: spot(b.anchor), under: spot(b.under) };
  if (b.section) out.section = loops(b.section);
  return out;
}

/** A break symbol: a line across the view with a zigzag in its middle (thin), along the other axis. */
function breakLine(k: 0 | 1, at: number, lo: number, hi: number): string {
  const mid = (lo + hi) / 2;
  const z = Math.max(1, (hi - lo) * 0.04);
  const pt = (along: number, off: number): P => (k === 0 ? [at + off, along] : [along, at + off]);
  return pathOf([{ pts: [pt(lo, 0), pt(mid - z, 0), pt(mid - z / 2, z), pt(mid + z / 2, -z), pt(mid + z, 0), pt(hi, 0)], closed: false }]);
}

function cropBody(b: ViewBody, c: [P, P]): ViewBody {
  const poly: P[] = [c[0], [c[1][0], c[0][1]], c[1], [c[0][0], c[1][1]]];
  const inBox = (p: P) => p[0] >= c[0][0] - 1e-9 && p[0] <= c[1][0] + 1e-9 && p[1] >= c[0][1] - 1e-9 && p[1] <= c[1][1] + 1e-9;
  const loops = (d: string | undefined) => {
    if (!d) return d;
    return pathOf(
      parsePath(d).map((r) => {
        let pts = r.pts;
        pts = clipLoopHalf(pts, 0, c[0][0], 1);
        pts = clipLoopHalf(pts, 0, c[1][0], -1);
        pts = clipLoopHalf(pts, 1, c[0][1], 1);
        pts = clipLoopHalf(pts, 1, c[1][1], -1);
        return { pts, closed: true };
      }),
    );
  };
  const edges: ViewEdge[] = [];
  for (const e of b.edges) {
    if (edgePts(e).every(inBox)) edges.push(e);
    else if (!("m" in e)) for (const q of clipRunPoly([e.a, e.b], poly, true)) edges.push({ a: q[0], b: q[q.length - 1] });
  }
  const out: ViewBody = {
    ...b,
    visible: clipPathPoly(b.visible, poly, true),
    tangent: clipPathPoly(b.tangent, poly, true),
    hidden: clipPathPoly(b.hidden, poly, true),
    edges,
    anchor: b.anchor && inBox(b.anchor) ? b.anchor : undefined,
    under: b.under && inBox(b.under) ? b.under : undefined,
  };
  if (b.section) out.section = loops(b.section);
  return out;
}

/** The view with a section broken out inside `poly`, from `cut` (the same view cut to the depth). */
function breakOut(v: ProjectedView, cut: ProjectedView | undefined, poly: P[]): ProjectedView {
  const outside = v.bodies.map(
    (b): ViewBody => ({
      ...b,
      visible: clipPathPoly(b.visible, poly, false),
      tangent: clipPathPoly(b.tangent, poly, false),
      hidden: clipPathPoly(b.hidden, poly, false),
      edges: b.edges.filter((e) => !edgePts(e).every((p) => inPoly(p, poly))),
    }),
  );
  const outline = pathOf([{ pts: poly, closed: true }]);
  for (const c of cut?.bodies ?? []) {
    const inner: ViewBody = {
      ...c,
      visible: clipPathPoly(c.visible, poly, true),
      tangent: clipPathPoly(c.tangent, poly, true),
      hidden: "",
      edges: c.edges.filter((e) => edgePts(e).every((p) => inPoly(p, poly))),
      sectionClip: outline,
    };
    const had = outside.findIndex((b) => b.id === c.id);
    if (had < 0) outside.push({ ...inner, anchor: undefined, under: undefined });
    else {
      const b = outside[had];
      outside[had] = { ...b, visible: b.visible + inner.visible, tangent: b.tangent + inner.tangent, edges: [...b.edges, ...inner.edges], section: inner.section, sectionClip: inner.section ? outline : undefined };
    }
  }
  return { ...v, bodies: outside, thin: (v.thin ?? "") + outline };
}

/** The views with their edits done (each once: a view done already is left as it is). */
export function editViews(views: Map<string, ProjectedView>, edits: Record<string, ViewEdit>): Map<string, ProjectedView> {
  const ids = Object.keys(edits).filter((id) => views.has(id) && !views.get(id)!.edited);
  if (!ids.length) return views;
  const out = new Map(views);
  for (const id of ids) {
    const e = edits[id];
    let v: ProjectedView = { ...views.get(id)! };
    if (!v.box) continue;
    (e.brokenOut ?? []).forEach((b, i) => {
      if (b.pts.length >= 3) v = breakOut(v, views.get(`${id}#bo${i}`), b.pts);
    });
    if (e.crop) {
      const c: [P, P] = [
        [Math.min(e.crop[0][0], e.crop[1][0]), Math.min(e.crop[0][1], e.crop[1][1])],
        [Math.max(e.crop[0][0], e.crop[1][0]), Math.max(e.crop[0][1], e.crop[1][1])],
      ];
      const lo: P = [Math.max(c[0][0], v.box![0][0]), Math.max(c[0][1], v.box![0][1])];
      const hi: P = [Math.min(c[1][0], v.box![1][0]), Math.min(c[1][1], v.box![1][1])];
      if (hi[0] > lo[0] && hi[1] > lo[1]) {
        v = { ...v, bodies: v.bodies.map((b) => cropBody(b, c)), box: [lo, hi], thin: v.thin ? clipPathPoly(v.thin, [c[0], [c[1][0], c[0][1]], c[1], [c[0][0], c[1][1]]], true) : v.thin };
      }
    }
    // Breaks, the farthest first (the nearer ones' places stay as given).
    const breaks = [...(e.breaks ?? [])].map((b) => ({ k: (b.dir === "v" ? 0 : 1) as 0 | 1, from: Math.min(b.from, b.to), to: Math.max(b.from, b.to) })).sort((a, b) => b.from - a.from);
    for (const b of breaks) {
      const box = v.box!;
      const from = Math.max(b.from, box[0][b.k]);
      const to = Math.min(b.to, box[1][b.k]);
      if (to - from < 1e-6) continue;
      // (The two ends a little apart, the break lines between them.)
      const room = Math.min((to - from) * 0.5, (box[1][b.k] - box[0][b.k]) * 0.03);
      const shift = to - from - room;
      const other = (1 - b.k) as 0 | 1;
      const lo = box[0][other] - 2;
      const hi = box[1][other] + 2;
      const nb: [P, P] = [[...box[0]] as P, [...box[1]] as P];
      nb[1][b.k] -= shift;
      const moveThin = (d: string | undefined) =>
        d
          ? pathOf(
              parsePath(d).flatMap((r) => [
                ...clipRunHalf(closeRun(r), b.k, from, -1).map((q) => ({ pts: q, closed: false })),
                ...clipRunHalf(closeRun(r), b.k, to, 1).map((q) => ({ pts: q.map((p) => shiftP(p, b.k, -shift)), closed: false })),
              ]),
            )
          : "";
      v = {
        ...v,
        bodies: v.bodies.map((x) => breakBody(x, b.k, from, to, shift)),
        box: nb,
        gaps: [...(v.gaps ?? []).map((g) => (g.axis === b.k && g.at > to ? { ...g, at: g.at - shift } : g)), { axis: b.k, at: from + room / 2, len: shift }],
        thin: moveThin(v.thin) + breakLine(b.k, from, lo, hi) + breakLine(b.k, from + room, lo, hi),
      };
    }
    out.set(id, { ...v, edited: true });
  }
  return out;
}
