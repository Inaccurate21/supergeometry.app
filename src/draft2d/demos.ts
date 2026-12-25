// The video guide's pictures for 2D design's tools (shown with the pointer resting on a tool): what each asks for, in
// the order it asks, and what comes of it. Drawn by toolDemo.ts as the 3D tools' are; Trim, Extend and Offset, whose
// parts follow the pointer, have theirs there.
import { DEMOS, flatDemo, type Demo, type Drawn, type FlatStep } from "../ui/toolDemo";

type P = [number, number];
const R = Math.PI / 180;
const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const arc = (c: P, r: number, a0: number, a1: number, n = 24): P[] => Array.from({ length: n + 1 }, (_, i) => [c[0] + r * Math.cos((a0 + ((a1 - a0) * i) / n) * R), c[1] + r * Math.sin((a0 + ((a1 - a0) * i) / n) * R)] as P);
const ring = (c: P, r: number): P[] => arc(c, r, 0, 360, 28);
const mix = (a: P, b: P, k: number): P => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
const by = (pts: P[], d: P): P[] => pts.map((p) => [p[0] + d[0], p[1] + d[1]]);
const turned = (pts: P[], c: P, deg: number, f = 1): P[] =>
  pts.map((p) => [c[0] + f * ((p[0] - c[0]) * Math.cos(deg * R) - (p[1] - c[1]) * Math.sin(deg * R)), c[1] + f * ((p[0] - c[0]) * Math.sin(deg * R) + (p[1] - c[1]) * Math.cos(deg * R))] as P);
/** As much of the line as k of the way along its points. */
const upTo = (pts: P[], k: number): P[] => {
  const n = (pts.length - 1) * Math.max(0, Math.min(1, k));
  const i = Math.floor(n);
  return i >= pts.length - 1 ? pts : [...pts.slice(0, i + 1), mix(pts[i], pts[i + 1], n - i)];
};
const slot = (a: P, b: P, r: number): P[] => {
  const w = Math.atan2(b[1] - a[1], b[0] - a[0]) / R;
  return [...arc(a, r, w + 90, w + 270, 12), ...arc(b, r, w - 90, w + 90, 12), arc(a, r, w + 90, w + 90, 1)[0]];
};
const tap = (x: number, y: number, say: string): FlatStep => ({ at: [x, y], say });
const enter = (say: string): FlatStep => ({ key: "Enter", say });
const typed = (key: string, say: string): FlatStep => ({ key, say });
/** An arrow's head at `p`, coming from `from`. */
const head = (d: Drawn, from: P, p: P, color?: string) => {
  const w = Math.atan2(p[1] - from[1], p[0] - from[0]);
  for (const s of [2.75, -2.75]) d.ink([p, [p[0] + 2.4 * Math.cos(w + s), p[1] + 2.4 * Math.sin(w + s)]], color);
};
/** A dimension along x between two points, its line at y. */
const dimX = (d: Drawn, a: P, b: P, y: number, words: string, color = d.add) => {
  d.ink([a, [a[0], y + 1]], color);
  d.ink([b, [b[0], y + 1]], color);
  d.ink([[a[0], y], [b[0], y]], color);
  head(d, [b[0], y], [a[0], y], color);
  head(d, [a[0], y], [b[0], y], color);
  d.text([(a[0] + b[0]) / 2, y + 2.4], words);
};
/** What is picked shows picked until the tool has worked. */
const part = (d: Drawn, pts: P[], on: boolean, closed = true) => d.ink(pts, on ? d.pick : undefined, closed);

const PICK_ENTER = "Pick the objects, then Enter.";
const BASE = "Then a base point - what it is held by.";

const D2: Record<string, Demo> = {
  LINE: flatDemo([tap(-13, -7, "Click where the line starts..."), tap(0, 8, "...then the next point. Or type the length, Tab, the angle."), tap(13, -7, "Each click goes on from the last.")], "Click the first point again to close it; double click, right click or Enter ends.", (d, n, k) => {
    const p: P[] = [[-13, -7], [0, 8], [13, -7]];
    if (n) d.ink(p.slice(0, n), d.add);
    if (n && n < 3) d.ink([p[n - 1], d.at], undefined, false, true);
    if (k > 0) d.ink([p[2], mix(p[2], p[0], k)], d.add);
  }),
  PLINE: flatDemo([tap(-14, -6, "Click the points one after another..."), tap(0, -6, "...all of it is one object."), typed("A", "A: arcs from here on. L: lines again."), tap(0, 6, "The arc goes on smoothly from the line.")], "The first point again closes it; double click, right click or Enter ends.", (d, n, k) => {
    if (n > 1) d.ink([[-14, -6], [0, -6]], d.add);
    else if (n) d.ink([[-14, -6], d.at], undefined, false, true);
    if (n > 3) d.ink(upTo(arc([0, 0], 6, -90, 90), 0.4 + 0.6 * k), d.add);
  }),
  CIRCLE: flatDemo([tap(0, 0, "Click the centre..."), tap(9, 0, "...then a point on it, or type the radius. D: the diameter instead.")], "Under ▾: a circle by 2 or 3 points, or touching two objects.", (d, n) => {
    const r = n > 1 ? 9 : Math.hypot(...d.at);
    if (n) d.spot([0, 0]);
    if (n && r < 14) d.ink(ring([0, 0], r), n > 1 ? d.add : undefined, true, n < 2);
  }),
  CIRCLE2P: flatDemo([tap(-9, -3, "Click one end of the diameter..."), tap(9, 3, "...and the other.")], "The circle goes through both.", (d, n, k) => {
    if (n) d.spot([-9, -3]);
    if (n > 1) (d.spot([9, 3]), d.ink(upTo(ring([0, 0], Math.hypot(9, 3)), k), d.add));
    else if (n) d.ink([[-9, -3], d.at], undefined, false, true);
  }),
  CIRCLE3P: flatDemo([tap(-9, 0, "Click three points..."), tap(0, 9, "...the circle is to go through..."), tap(5.4, -7.2, "...in any order.")], "One circle goes through all three.", (d, n, k) => {
    ([[-9, 0], [0, 9], [5.4, -7.2]] as P[]).slice(0, n).forEach((p) => d.spot(p));
    if (n > 2) d.ink(upTo(ring([0, 0], 9), k), d.add);
  }),
  CIRCLETTR: flatDemo([tap(-4, -8, "Click one object near where the circle should touch it..."), tap(-12, 2, "...then the other."), typed("6", "Type the radius.")], "The circle touches both.", (d, n, k) => {
    part(d, [[-12, -8], [14, -8]], n === 1 || n === 2, false);
    part(d, [[-12, -8], [-12, 11]], n === 2, false);
    if (n > 2) d.ink(upTo(ring([-6, -2], 6), k), d.add);
  }),
  ARC: flatDemo([tap(-10, -4, "Click where the arc starts..."), tap(0, 6, "...a point it goes through..."), tap(10, -4, "...and where it ends.")], "C first: by its centre, start and end. More kinds under ▾.", (d, n, k) => {
    ([[-10, -4], [0, 6], [10, -4]] as P[]).slice(0, n).forEach((p) => d.spot(p));
    if (n > 2) d.ink(upTo(arc([0, -4], 10, 180, 0), k), d.add);
  }),
  ARCCEN: flatDemo([tap(0, -4, "Click the centre..."), tap(10, -4, "...where the arc starts..."), tap(-7, 3, "...and where it ends.")], "It runs anticlockwise from the start to the end.", (d, n, k) => {
    if (n) d.spot([0, -4]);
    if (n > 1) d.spot([10, -4]);
    if (n > 2) d.ink(upTo(arc([0, -4], 10, 0, 135), k), d.add);
  }),
  ARCTAN: flatDemo([tap(-1, -6, "Click near the end of a line or an arc..."), tap(4, 6, "...then where the arc goes.")], "It carries on smoothly from that end.", (d, n, k) => {
    part(d, [[-14, -6], [0, -6]], n === 1, false);
    if (n > 1) d.ink(upTo(arc([0, 0.67], 6.67, -90, 53), k), d.add);
  }),
  ARCSER: flatDemo([tap(9, -3, "Click where the arc starts..."), tap(-9, -3, "...and where it ends (anticlockwise from the start)."), typed("10", "Type the radius.")], "A minus radius goes the long way round.", (d, n, k) => {
    if (n) d.spot([9, -3]);
    if (n > 1) d.spot([-9, -3]);
    if (n > 2) d.ink(upTo(arc([0, -7.4], 10, 26, 154), k), d.add);
  }),
  ARCSEA: flatDemo([tap(9, -3, "Click where the arc starts..."), tap(-9, -3, "...and where it ends (anticlockwise from the start)."), typed("180°", "Type the angle it sweeps.")], "More degrees, a fuller arc.", (d, n, k) => {
    if (n) d.spot([9, -3]);
    if (n > 1) d.spot([-9, -3]);
    if (n > 2) d.ink(upTo(arc([0, -3], 9, 0, 180), k), d.add);
  }),
  RECTANG: flatDemo([tap(-11, -7, "Click one corner..."), tap(11, 7, "...then the opposite one - or type the width, Tab, the height.")], "Before the second corner: F rounds the corners, C cuts them, R turns it.", (d, n) => {
    if (n) d.ink(n > 1 ? box(-11, -7, 11, 7) : box(-11, -7, ...d.at), n > 1 ? d.add : undefined, true, n < 2);
  }),
  RECTCEN: flatDemo([tap(0, 0, "Click the centre..."), tap(11, 7, "...then a corner - or type the width, Tab, the height.")], "It grows the same way on every side.", (d, n) => {
    if (n) d.spot([0, 0]);
    if (n) d.ink(n > 1 ? box(-11, -7, 11, 7) : box(-d.at[0], -d.at[1], ...d.at), n > 1 ? d.add : undefined, true, n < 2);
  }),
  RECT3P: flatDemo([tap(-10, -8, "Click one end of a side..."), tap(8, -2, "...and the other: the side can lie at any angle."), tap(5, 7, "Then how high it is.")], "A rectangle turned as its first side.", (d, n) => {
    if (n === 1) d.ink([[-10, -8], d.at], undefined, false, true);
    if (n > 1) d.ink([[-10, -8], [8, -2], [5, 7], [-13, 1]].slice(0, n > 2 ? 4 : 2) as P[], d.add, n > 2);
  }),
  POLYGON: flatDemo([typed("6", "Type how many sides."), tap(0, 0, "Click the centre..."), tap(9, 0, "...then a corner.")], "C before it: the middle of a side instead of a corner.", (d, n, k) => {
    if (n > 1) d.spot([0, 0]);
    if (n > 2) (d.ink(ring([0, 0], 9), undefined, true, true), d.ink(upTo(arc([0, 0], 9, 0, 360, 6), k), d.add));
  }),
  ELLIPSE: flatDemo([tap(0, 0, "Click the centre..."), tap(12, 0, "...the end of one axis..."), tap(0, 6, "...then how far the other reaches.")], "Each length can be typed too.", (d, n, k) => {
    if (n) d.spot([0, 0]);
    if (n > 1) d.ink([[0, 0], [12, 0]], undefined, false, true);
    if (n > 2) d.ink(upTo(arc([0, 0], 1, 0, 360, 32).map((p) => [p[0] * 12, p[1] * 6] as P), k), d.add);
  }),
  SPLINE: flatDemo([tap(-13, -5, "Click the points the curve goes through..."), tap(-4, 6, "...one after another..."), tap(5, -5, "...it bends smoothly through each..."), tap(13, 5, "...to the last.")], "Enter ends it, C closes it.", (d, n) => {
    ([[-13, -5], [-4, 6], [5, -5], [13, 5]] as P[]).slice(0, n).forEach((p) => d.spot(p));
    const c = (x: number) => 0.55 + 5.6 * Math.cos(((x + 4) / 9) * Math.PI);
    if (n > 1) d.ink(Array.from({ length: 31 }, (_, i) => -13 + (([0, 9, 18, 26][n - 1] * i) / 30)).map((x) => [x, c(x)] as P), d.add);
  }),
  POINT: flatDemo([tap(-8, -4, "Click where a point goes..."), tap(2, 5, "...and the next..."), tap(10, -2, "...as many as you need.")], "Enter ends.", (d, n) => ([[-8, -4], [2, 5], [10, -2]] as P[]).slice(0, n).forEach((p) => d.ink([[p[0] - 1.2, p[1]], [p[0] + 1.2, p[1]], p, [p[0], p[1] + 1.2], [p[0], p[1] - 1.2]], d.add))),
  XLINE: flatDemo([tap(-4, -3, "Click a point..."), tap(6, 3, "...and one it goes through. H or V: level or upright ones.")], "A line without end, to lay things out by.", (d, n, k) => {
    if (n) d.spot([-4, -3]);
    if (n > 1) d.ink([mix([-4, -3], [-20, -12.6], k), mix([6, 3], [20, 11.4], k)], d.add, false, true);
  }),
  RAY: flatDemo([tap(-10, -5, "Click where it starts..."), tap(0, 0, "...then the way it goes.")], "It has no end on that side.", (d, n, k) => {
    if (n) d.spot([-10, -5]);
    if (n > 1) d.ink([[-10, -5], mix([0, 0], [20, 10], k)], d.add, false, true);
  }),
  DONUT: flatDemo([typed("10", "Type the inside diameter..."), typed("16", "...and the outside one."), tap(0, 0, "Then click where it goes.")], "The next click puts another; Enter ends.", (d, n) => {
    if (n > 2) for (let r = 5; r <= 8; r += 0.6) d.ink(ring([0, 0], r), d.add, true);
  }),
  SLOT: flatDemo([tap(-8, 0, "Click the centre of one end..."), tap(8, 0, "...the centre of the other..."), typed("8", "...then type the width.")], "Slots by their whole length, their middle, or along an arc are under ▾.", (d, n, k) => {
    if (n) d.spot([-8, 0]);
    if (n > 1) (d.spot([8, 0]), d.ink([[-8, 0], [8, 0]], undefined, false, true));
    if (n > 2) d.ink(upTo(slot([-8, 0], [8, 0], 4), k), d.add);
  }),
  SLOTOVERALL: flatDemo([tap(-12, 0, "Click one far end of the slot..."), tap(12, 0, "...then the other: its whole length."), typed("8", "...then type the width.")], "The length is measured over the round ends.", (d, n, k) => {
    if (n) d.spot([-12, 0]);
    if (n > 1) d.spot([12, 0]);
    if (n > 2) d.ink(upTo(slot([-8, 0], [8, 0], 4), k), d.add);
  }),
  SLOTCEN: flatDemo([tap(0, 0, "Click the slot's middle..."), tap(8, 0, "...the centre of one end..."), typed("8", "...then type the width.")], "It reaches the same way on both sides.", (d, n, k) => {
    if (n) d.spot([0, 0]);
    if (n > 1) d.spot([8, 0]);
    if (n > 2) d.ink(upTo(slot([-8, 0], [8, 0], 4), k), d.add);
  }),
  ARCSLOT: flatDemo([tap(0, -8, "Click the centre of the arc..."), tap(9.5, -2.5, "...the centre of the slot's first end..."), tap(-9.5, -2.5, "...and of the second, anticlockwise."), typed("5", "Then type the width.")], "A slot along an arc.", (d, n, k) => {
    ([[0, -8], [9.5, -2.5], [-9.5, -2.5]] as P[]).slice(0, n).forEach((p) => d.spot(p));
    const c: P = [0, -8];
    if (n > 3) d.ink(upTo([...arc(c, 13.5, 30, 150), ...arc(arc(c, 11, 150, 150, 1)[0], 2.5, 150, 330, 10), ...arc(c, 8.5, 150, 30), ...arc(arc(c, 11, 30, 30, 1)[0], 2.5, -150, 30, 10)], k), d.add);
  }),
  SPIRAL: flatDemo([tap(0, 0, "Click the centre..."), typed("2", "Type the radius it starts at..."), typed("3", "...the gap between turns..."), typed("3", "...and how many turns.")], "A flat spiral.", (d, n, k) => {
    if (n) d.spot([0, 0]);
    if (n > 3) d.ink(upTo(Array.from({ length: 91 }, (_, i) => [(2 + (9 * i) / 90) * Math.cos(i * 12 * R), (2 + (9 * i) / 90) * Math.sin(i * 12 * R)] as P), k), d.add);
  }),
  CONIC: flatDemo([tap(-11, -7, "Click where the curve starts..."), tap(11, -7, "...where it ends..."), tap(0, 9, "...and the corner both ends head to."), typed("0.5", "Then how full it is, 0 to 1 (0.5: a parabola).")], "Nearer 1, the curve comes nearer the corner.", (d, n, k) => {
    ([[-11, -7], [11, -7], [0, 9]] as P[]).slice(0, n).forEach((p) => d.spot(p));
    if (n > 2) d.ink([[-11, -7], [0, 9], [11, -7]], undefined, false, true);
    if (n > 3) d.ink(upTo(Array.from({ length: 25 }, (_, i) => i / 24).map((u) => [-11 * (1 - u) ** 2 + 11 * u * u, -7 * (1 - u) ** 2 + 18 * u * (1 - u) - 7 * u * u] as P), k), d.add);
  }),
  REVCLOUD: flatDemo([tap(-11, -7, "Click one corner of the area to mark..."), tap(11, 7, "...then the opposite one.")], "P: its corners one by one, F: drawn freehand, O: round an object, A: how long the arcs are.", (d, n, k) => {
    d.ink(box(-4, -3, 4, 3), undefined, true);
    if (n === 1) d.ink(box(-11, -7, ...d.at), undefined, true, true);
    if (n > 1) d.ink(upTo([...[-8.8, -4.4, 0, 4.4, 8.8].flatMap((x) => arc([x, -7], 2.2, 180, 360, 6)), ...[-4.7, 0, 4.7].flatMap((y) => arc([11, y], 2.35, -90, 90, 6)), ...[8.8, 4.4, 0, -4.4, -8.8].flatMap((x) => arc([x, 7], 2.2, 0, 180, 6)), ...[4.7, 0, -4.7].flatMap((y) => arc([-11, y], 2.35, 90, 270, 6))], k), d.add);
  }),
  TANLINE: flatDemo([tap(-9, 4, "Click a circle near where the line should touch it..."), tap(9, 6, "...then the other one.")], "A line touching both, on the sides you clicked.", (d, n, k) => {
    part(d, ring([-9, 0], 4), n === 1);
    part(d, ring([9, 0], 6), false);
    if (n > 1) d.ink([[-9.44, 3.98], mix([-9.44, 3.98], [8.33, 5.96], k)], d.add);
  }),
  BLEND: flatDemo([tap(-6, -5, "Click near the end of one line or curve..."), tap(6, 5, "...then near the end of the other.")], "A smooth curve joins them.", (d, n, k) => {
    part(d, [[-15, -5], [-5, -5]], n === 1, false);
    part(d, [[5, 5], [15, 5]], false, false);
    if (n > 1) d.ink(upTo(Array.from({ length: 21 }, (_, i) => i / 20).map((u) => [-5 + 10 * u, -5 + 10 * (3 * u * u - 2 * u ** 3)] as P), k), d.add);
  }),
  HATCH: flatDemo([tap(-5, -2, "Click inside a closed shape. P: the pattern, S: its scale, A: its angle.")], "The shape is filled; one inside it is left out. Enter ends.", (d, n, k) => {
    d.ink(box(-12, -8, 12, 8), undefined, true);
    d.ink(ring([4, 0], 4), undefined, true);
    if (n) for (let c = -18; c <= -18 + 38 * k; c += 2.5) {
      const pts = Array.from({ length: 41 }, (_, i) => -12 + i * 0.6).map((x) => [x, x - c] as P).filter((p) => Math.abs(p[1]) <= 8);
      let run: P[] = [];
      for (const p of [...pts, [4, 0] as P]) {
        if (Math.hypot(p[0] - 4, p[1]) > 4) run.push(p);
        else if (run.length) (run.length > 1 && d.ink([run[0], run[run.length - 1]], d.add), (run = []));
      }
    }
  }),
  TEXT: flatDemo([tap(-12, 0, "Click where the text starts."), typed("ABC", "Then type it. Enter: another line below.")], "Enter on an empty line ends. H at the start: how tall it is, R: turned.", (d, n) => {
    if (n) d.ink([[-12, -2], [-12, 3]], d.pick);
    if (n > 1) (d.ink([[-10, -2], [-8, 3], [-6, -2]], d.add), d.ink([[-9.2, 0], [-6.8, 0]], d.add), d.ink([[-4, -2], [-4, 3], [-1.5, 2], [-4, 0.6], [-1, -0.7]], d.add, true), d.ink(arc([3.5, 0.5], 2.5, 60, 300), d.add));
  }),
  MTEXT: flatDemo([tap(-12, 7, "Click one corner of the box the text fills..."), tap(12, -7, "...then the opposite one."), typed("ABC", "Then type it: it wraps at the box's width.")], "Several lines, one text.", (d, n, k) => {
    if (n) d.ink(n > 1 ? box(-12, -7, 12, 7) : box(-12, 7, ...d.at), undefined, true, true);
    if (n > 2) [4, 1, -2, -5].forEach((y, i) => k * 4 > i && d.ink([[-10, y], [i === 3 ? 0 : 10, y]], d.add));
  }),
  MLEADER: flatDemo([tap(-7, -4, "Click what the arrow points at..."), tap(4, 5, "...then where the text goes. More clicks bend it."), enter("Enter..."), typed("M8", "...then type the text.")], "The text and its arrow are one object.", (d, n) => {
    d.ink(ring([-9, -6], 3), undefined, true);
    const b: P = n > 1 ? [4, 5] : d.at;
    if (n) (d.ink([[-7, -4], b], n > 1 ? d.add : undefined, false, n < 2), head(d, b, [-7, -4], d.add));
    if (n > 1) d.ink([[4, 5], [8, 5]], d.add);
    if (n > 3) d.text([11, 5], "M8");
  }),
  DIMLINEAR: flatDemo([tap(-11, -6, "Click one end of what to measure..."), tap(11, -6, "...then the other (or Enter, and click the line itself)."), tap(0, 4, "Move away and click where the dimension goes.")], "Moved up or down it measures across; moved aside, up.", (d, n) => {
    d.ink([[-11, -6], [11, -6]]);
    if (n) d.spot([-11, -6]);
    if (n > 1) dimX(d, [-11, -6], [11, -6], n > 2 ? 4 : Math.max(-4, d.at[1]), "22");
  }),
  DIMALIGNED: flatDemo([tap(-10, -7, "Click one end of what to measure..."), tap(10, 3, "...then the other (or Enter, and click the line itself)."), tap(-3, 5, "Move away and click where the dimension goes.")], "It measures along the two points, whatever way they lie.", (d, n) => {
    d.ink([[-10, -7], [10, 3]]);
    if (n > 1) {
      const [a, b] = by([[-10, -7], [10, 3]], [-3, 6]);
      d.ink([[-10, -7], a], d.add);
      d.ink([[10, 3], b], d.add);
      d.ink([a, b], d.add);
      head(d, b, a, d.add);
      head(d, a, b, d.add);
      d.text([-4, 6.5], "22.4");
    }
  }),
  DIMANGULAR: flatDemo([tap(6, -7, "Click one line (or an arc)..."), tap(1, 2, "...then the other."), tap(3, -2, "Click where the dimension goes.")], "The angle between them.", (d, n) => {
    part(d, [[-10, -7], [13, -7]], n === 1 || n === 2, false);
    part(d, [[-10, -7], [7, 7.3]], n === 2, false);
    if (n > 2) (d.ink(arc([-10, -7], 14, 0, 40), d.add), head(d, [4, -5], [4, -7], d.add), d.text([6.5, -1.5], "40°"));
  }),
  DIMRADIUS: flatDemo([tap(6.4, 2.4, "Click a circle or an arc..."), tap(12, 7, "...then where the text goes.")], "Its radius, with R before it.", (d, n) => {
    part(d, ring([0, 0], 7), n === 1);
    if (n > 1) (d.ink([[0, 0], [12, 7]], d.add), head(d, [0, 0], [6, 3.5], d.add), d.text([13.5, 8.5], "R7"));
  }),
  DIMDIAMETER: flatDemo([tap(6.4, 2.4, "Click a circle or an arc..."), tap(12, 7, "...then where the text goes.")], "Its diameter, with ⌀ before it.", (d, n) => {
    part(d, ring([0, 0], 7), n === 1);
    if (n > 1) (d.ink([[-6, -3.5], [12, 7]], d.add), head(d, [0, 0], [6, 3.5], d.add), head(d, [0, 0], [-6, -3.5], d.add), d.text([13.5, 8.5], "⌀14"));
  }),
  DIMARC: flatDemo([tap(0, 3, "Click an arc..."), tap(0, 7, "...then where the dimension goes.")], "The length along the arc.", (d, n) => {
    part(d, arc([0, -7], 10, 30, 150), n === 1, false);
    if (n > 1) (d.ink(arc([0, -7], 13.5, 30, 150), d.add), d.ink([arc([0, -7], 10, 30, 30, 1)[0], arc([0, -7], 14.5, 30, 30, 1)[0]], d.add), d.ink([arc([0, -7], 10, 150, 150, 1)[0], arc([0, -7], 14.5, 150, 150, 1)[0]], d.add), d.text([0, 9.5], "20.9"));
  }),
  DIMORDINATE: flatDemo([tap(-13, -7, "Click the origin once: the 0,0 all are measured from."), tap(-4, -2, "Then a point..."), tap(-4, 8, "...and which way: up gives X, aside gives Y.")], "Go on with the next points; Enter ends.", (d, n) => {
    d.ink(box(-13, -7, 13, 3), undefined, true);
    d.ink(ring([-4, -2], 2), undefined, true);
    if (n) d.spot([-13, -7]);
    if (n > 2) (d.ink([[-4, -2], [-4, 7]], d.add), d.text([-4, 9], "9"));
  }),
  DIMCONTINUE: flatDemo([tap(3, -6, "One dimension is there: click the next point..."), tap(13, -6, "...and the next.")], "Each is measured from the one before, all in one line. Enter ends.", (d, n) => {
    d.ink([[-13, -6], [13, -6]]);
    dimX(d, [-13, -6], [-5, -6], 1, "8", "#ffffff");
    if (n) dimX(d, [-5, -6], [3, -6], 1, "8");
    if (n > 1) dimX(d, [3, -6], [13, -6], 1, "10");
  }),
  DIMBASELINE: flatDemo([tap(3, -6, "One dimension is there: click the next point..."), tap(13, -6, "...and the next.")], "Each is measured from the same start, one above another. Enter ends.", (d, n) => {
    d.ink([[-13, -6], [13, -6]]);
    dimX(d, [-13, -6], [-5, -6], -1, "8", "#ffffff");
    if (n) dimX(d, [-13, -6], [3, -6], 4, "16");
    if (n > 1) dimX(d, [-13, -6], [13, -6], 9, "26");
  }),
  CENTERMARK: flatDemo([tap(6, 0, "Click circles and arcs..."), enter("...then Enter.")], "A cross through each centre, in the centre linetype.", (d, n) => {
    part(d, ring([0, 0], 6), n === 1);
    if (n > 1) (d.ink([[-8.5, 0], [8.5, 0]], d.add, false, true), d.ink([[0, -8.5], [0, 8.5]], d.add, false, true));
  }),
  CENTERLINE: flatDemo([tap(-2, -5, "Click one line..."), tap(2, 5, "...then the other.")], "A centre line halfway between them.", (d, n, k) => {
    part(d, [[-12, -5], [12, -5]], n === 1, false);
    part(d, [[-12, 5], [12, 5]], false, false);
    if (n > 1) d.ink([[-14, 0], mix([-14, 0], [14, 0], k)], d.add, false, true);
  }),
  ERASE: flatDemo([tap(5, 0, "Click what to erase (or drag a window round it)..."), enter("...then Enter.")], "Picked before: the Delete key does it at once.", (d, n) => {
    d.ink(box(-13, -5, -3, 5), undefined, true);
    if (n < 2) part(d, ring([9, 0], 4), n === 1);
  }),
  MOVE: flatDemo([tap(-11, -2, PICK_ENTER), enter(PICK_ENTER), tap(-11, -6, BASE), tap(5, 0, "Then where that point goes - or type how far.")], "The objects go with it.", (d, n) => {
    const b = box(-11, -6, -3, 2);
    const to: P = n > 3 ? [16, 6] : n > 2 ? [d.at[0] + 11, d.at[1] + 6] : [0, 0];
    if (n < 4) part(d, b, n > 0);
    if (n === 3) d.ink(by(b, to), d.add, true, true);
    if (n > 3) d.ink(by(b, to), d.add, true);
    if (n > 2) d.spot([-11 + to[0], -6 + to[1]]);
  }),
  COPY: flatDemo([tap(-13, -2, PICK_ENTER), enter(PICK_ENTER), tap(-13, -5, BASE), tap(-2, -5, "Then where each copy goes..."), tap(9, -5, "...as many as you like.")], "Enter ends. A: a row of copies at once.", (d, n) => {
    const b = box(-13, -5, -6, 2);
    part(d, b, n > 0 && n < 5);
    if (n > 3) d.ink(by(b, [11, 0]), d.add, true);
    if (n > 4) d.ink(by(b, [22, 0]), d.add, true);
    if (n > 2 && n < 5) d.ink(by(b, [d.at[0] + 13, d.at[1] + 5]), d.add, true, true);
  }),
  ROTATE: flatDemo([tap(4, -3, PICK_ENTER), enter(PICK_ENTER), tap(-8, -3, "Click the point it turns round..."), typed("45°", "...then type the angle, or click it.")], "C: the original stays too. R: turned from one direction to another.", (d, n, k) => {
    const b = box(-8, -3, 6, 2);
    if (n < 4) part(d, b, n > 0);
    else (d.ink(b, undefined, true, true), d.ink(turned(b, [-8, -3], 45 * k), d.add, true));
    if (n > 2) d.spot([-8, -3]);
  }),
  SCALE: flatDemo([tap(-3, -6, PICK_ENTER), enter(PICK_ENTER), tap(-10, -6, "Click the base point: it stays where it is."), typed("2", "Then type how many times bigger (0.5: half).")], "R: so that a length you pick becomes one you type.", (d, n, k) => {
    const b = box(-10, -6, -3, -1);
    if (n < 4) part(d, b, n > 0);
    else (d.ink(b, undefined, true, true), d.ink(turned(b, [-10, -6], 0, 1 + k), d.add, true));
    if (n > 2) d.spot([-10, -6]);
  }),
  MIRROR: flatDemo([tap(-12, 0, PICK_ENTER), enter(PICK_ENTER), tap(0, -9, "Click one point of the mirror line..."), tap(0, 9, "...then another.")], "The originals stay; E before the last point: they go.", (d, n, k) => {
    const b: P[] = [[-12, -5], [-3, -5], [-3, 0], [-7, 5], [-12, 5]];
    part(d, b, n > 0 && n < 4);
    if (n > 2) d.ink([[0, -9], n > 3 ? [0, 9] : d.at], d.pick, false, true);
    if (n > 3) d.ink(b.map((p) => [p[0] * (1 - 2 * k), p[1]] as P), d.add, true);
  }),
  OFFSETBOTH: flatDemo([tap(-3, 0, "Click the lines (or have them picked before)..."), enter("...then Enter."), typed("5", "The distance is in the box by the pointer: type another, or leave it.")], "A click puts a copy on each side. The tool stays on for the next lines.", (d, n, k) => {
    part(d, [[-13, 0], [13, 0]], n > 0 && n < 3, false);
    if (n > 1) for (const y of [5, -5]) d.ink([[-13, n > 2 ? y * k : y], [13, n > 2 ? y * k : y]], d.add, false, n < 3);
  }),
  FILLET: flatDemo([typed("R 5", "R: the radius, typed (it is kept for the next ones)."), tap(-4, 7, "Click one line..."), tap(9, -2, "...then the other.")], "The corner is rounded and the lines are trimmed. Radius 0: a sharp corner. P: every corner of a polyline.", (d, n, k) => {
    const r = 5 * k;
    part(d, [[-13, 7], [9 - (n > 2 ? r : 0), 7]], n === 2, false);
    part(d, [[9, 7 - (n > 2 ? r : 0)], [9, -9]], false, false);
    if (n > 2 && r > 0.2) d.ink(arc([9 - r, 7 - r], r, 90, 0, 10), d.add);
  }),
  CHAMFER: flatDemo([typed("D 5", "D: the two distances, typed (they are kept for the next ones)."), tap(-4, 7, "Click one line..."), tap(9, -2, "...then the other.")], "The corner is cut straight and the lines are trimmed.", (d, n, k) => {
    const r = 5 * k;
    part(d, [[-13, 7], [9 - (n > 2 ? r : 0), 7]], n === 2, false);
    part(d, [[9, 7 - (n > 2 ? r : 0)], [9, -9]], false, false);
    if (n > 2 && r > 0.2) d.ink([[9 - r, 7], [9, 7 - r]], d.add);
  }),
  ARRAY: flatDemo([tap(-13, -4, PICK_ENTER), enter(PICK_ENTER), typed("R", "R: rows and columns, P: round a centre, A: along a path."), typed("3 × 2", "How many, and how far apart.")], "All the copies at once.", (d, n, k) => {
    const b = box(-13, -8, -8, -3);
    part(d, b, n > 0 && n < 4);
    if (n > 3) [[10, 0], [20, 0], [0, 9], [10, 9], [20, 9]].forEach((v, i) => k * 5 >= i && d.ink(by(b, v as P), d.add, true));
  }),
  EXPLODE: flatDemo([tap(0, -6, "Click a polyline, a block, a dimension or a hatch..."), enter("...then Enter.")], "It is taken into its parts: each line on its own.", (d, n, k) => {
    const g = n > 1 ? 1.6 * k : 0;
    part(d, [[-9, -6 - g], [9, -6 - g]], n === 1, false);
    part(d, [[-9, 6 + g], [9, 6 + g]], n === 1, false);
    part(d, [[-9 - g, -6], [-9 - g, 6]], n === 1, false);
    part(d, [[9 + g, -6], [9 + g, 6]], n === 1, false);
  }),
  JOIN: flatDemo([tap(-7, -5, "Click the lines and arcs whose ends meet..."), tap(4, 0, "...all of them..."), enter("...then Enter.")], "They become one polyline.", (d, n) => {
    d.ink([[-14, -5], [0, -5]], n > 2 ? d.add : n > 0 ? d.pick : undefined);
    d.ink([[0, -5], [8, 5]], n > 2 ? d.add : n > 1 ? d.pick : undefined);
    if (n < 3) d.spot([0, -5]);
  }),
  BREAK: flatDemo([tap(-4, 0, "Click the line where the gap starts..."), tap(5, 0, "...then where it ends: that part shows red.")], "The part between is gone. The same place twice: split in two there.", (d, n) => {
    d.ink([[-14, 0], [-4, 0]]);
    d.ink([[5, 0], [14, 0]]);
    if (n < 2) d.ink([[-4, 0], [5, 0]], n && d.at[0] > 0 ? d.cut : undefined);
  }),
  BREAKATPOINT: flatDemo([tap(-6, 0, "Click the line..."), tap(2, 0, "...then the place to split it at.")], "Two lines that meet there; nothing is taken away.", (d, n) => {
    d.ink([[-14, 0], [2, 0]], n === 1 ? d.pick : undefined);
    d.ink([[2, 0], [14, 0]], n > 1 ? d.add : n ? d.pick : undefined);
    if (n > 1) d.spot([2, 0]);
  }),
  STRETCH: flatDemo([tap(12, 9, "Click one corner of a window..."), tap(-1, -9, "...and the opposite one: the points inside it will move."), tap(4, 0, BASE), tap(11, 0, "Then where it goes.")], "What was inside moved; the lines reaching out of the window grew.", (d, n, k) => {
    const x = 4 + (n > 3 ? 7 * k : 0);
    d.ink(box(-12, -5, x, 5), n > 1 && n < 4 ? d.pick : undefined, true);
    if (n === 1) d.ink(box(12, 9, ...d.at), d.add, true, true);
    if (n > 1 && n < 4) d.ink(box(12, 9, -1, -9), d.add, true, true);
  }),
  LENGTHEN: flatDemo([typed("DE 6", "DE: by how much longer (a minus: shorter). T: to what length."), tap(3, 0, "Then click the ends to change.")], "That end goes on by as much. Enter ends.", (d, n, k) => {
    d.ink([[-12, 0], [4, 0]]);
    if (n > 1) d.ink([[4, 0], [4 + 6 * k, 0]], d.add);
  }),
  MATCHPROP: flatDemo([tap(-8, 5, "Click the object to copy the look from..."), tap(-8, -5, "...then those that are to look like it.")], "They take its layer, colour, linetype and width.", (d, n) => {
    d.ink([[-13, 5], [13, 5]], "#7fb2ff", false, true);
    if (n > 1) d.ink([[-13, -5], [13, -5]], "#7fb2ff", false, true);
    else d.ink([[-13, -5], [13, -5]]);
  }),
  ALIGN: flatDemo([tap(-9, -8, PICK_ENTER), enter(PICK_ENTER), tap(-13, -8, "Click a point on it..."), tap(2, -4, "...and where it goes."), tap(-5, -8, "Then a second point..."), tap(8, 2, "...and where that goes.")], "It is moved and turned to fit (and scaled, if you say so).", (d, n, k) => {
    d.ink([[2, -4], [14, 8]]);
    const b = box(-13, -8, -5, -4);
    if (n < 6) part(d, b, n > 0);
    else d.ink(by(turned(b, [-13, -8], 45 * k), mix([0, 0], [15, 4], k)), d.add, true);
    if (n > 3 && n < 6) d.ink([[-13, -8], [2, -4]], d.pick, false, true);
  }),
  DIVIDE: flatDemo([tap(4, 1.2, "Click an object..."), typed("4", "...then type into how many parts.")], "Points at even distances along it.", (d, n) => {
    part(d, arc([0, -9], 11, 160, 20), n === 1, false);
    if (n > 1) [125, 90, 55].forEach((a) => d.spot(arc([0, -9], 11, a, a, 1)[0]));
  }),
  MEASURE: flatDemo([tap(-8, 0, "Click an object, near the end to start from..."), typed("7", "...then type the distance.")], "A point every so far along it; what is left over is at the other end.", (d, n) => {
    part(d, [[-13, 0], [12, 0]], n === 1, false);
    if (n > 1) [-6, 1, 8].forEach((x) => d.spot([x, 0]));
  }),
  CLOSEGAPS: flatDemo([tap(-6, -5, "Click the objects whose ends nearly meet..."), tap(8, 0, "...all of them, then Enter."), typed("1", "Type how big a gap may be.")], "The ends are made to meet: a shape that can be hatched or extruded.", (d, n, k) => {
    const g = n > 2 ? 1 - k : 1;
    part(d, [[-12, -5], [8 - 2 * g, -5]], n > 0 && n < 3, false);
    part(d, [[8, -5 + 2 * g], [8, 7]], n > 1 && n < 3, false);
    if (g < 0.1) d.spot([8, -5]);
  }),
  BLOCK: flatDemo([tap(-5, -5, PICK_ENTER), enter(PICK_ENTER), tap(-5, -5, "Click its base point: what it will be put down by."), typed("A", "Then give it a name.")], "One object, to be put in as many times as you need.", (d, n) => {
    const c = n > 3 ? d.add : n > 0 ? d.pick : undefined;
    d.ink(box(-5, -5, 5, 5), c, true);
    d.ink(ring([0, 0], 2.5), c, true);
    if (n > 2) d.spot([-5, -5]);
  }),
  INSERT: flatDemo([typed("A", "Choose which block."), tap(-10, -4, "Then click where it goes. S: its scale, R: its turn."), tap(4, -4, "The next click puts another.")], "Enter ends.", (d, n) =>
    ([[-10, -4], [4, -4]] as P[]).slice(0, Math.max(0, n - 1)).forEach((p) => (d.ink(by(box(0, 0, 8, 8), p), d.add, true), d.ink(ring([p[0] + 4, p[1] + 4], 2), d.add, true))),
  ),
  DIST: flatDemo([tap(-9, -5, "Click one point..."), tap(9, 5, "...then the other.")], "The distance, the angle, and how far across and up.", (d, n) => {
    if (n) d.spot([-9, -5]);
    if (n) d.ink([[-9, -5], n > 1 ? [9, 5] : d.at], n > 1 ? d.add : undefined, false, true);
    if (n > 1) (d.spot([9, 5]), d.text([-1, 4], "20.6"));
  }),
  AREA: flatDemo([tap(-10, -6, "Click the corners round the area..."), tap(10, -6, "...one after another..."), tap(5, 7, "...then Enter. O: click a closed object instead, I: click inside.")], "Its area and the way round it.", (d, n) => {
    const p = ([[-10, -6], [10, -6], [5, 7]] as P[]).slice(0, n);
    if (n) d.ink(n > 2 ? p : [...p, d.at], n > 2 ? d.add : undefined, true, n < 3);
    if (n > 2) d.text([2, -1.5], "130 mm²");
  }),
  DRAWORDER: flatDemo([tap(-8, 4, PICK_ENTER), enter(PICK_ENTER), typed("F", "F: to the front, B: to the back. Or above or under another object.")], "It is drawn over the rest.", (d, n) => {
    d.fill(box(-10, -4, 3, 6), n > 0 && n < 3 ? d.pick : "#7fb2ff", n > 2 ? 3 : 1);
    d.fill(box(-3, -8, 11, 2), "#e5e7eb", 2);
  }),
};

/** The tools with a picture, and each one's: `d2-` and its name in small letters (d2-trim, d2-extend, d2-offset are in toolDemo.ts). */
export const GUIDE_2D: Record<string, string> = { TRIM: "d2-trim", EXTEND: "d2-extend", OFFSET: "d2-offset" };
for (const [name, demo] of Object.entries(D2)) DEMOS[(GUIDE_2D[name] = `d2-${name.toLowerCase()}`)] = demo;
