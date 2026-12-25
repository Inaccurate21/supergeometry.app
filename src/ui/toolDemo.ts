// The video guide: what a tool does, shown. The pointer resting on a tool - on the line at the bottom, in its lists,
// on the round buttons beside a pick - brings up a small window with a few seconds of animation, a tiny part being
// worked on by that tool; and a tool just started shows the same at the top of the screen, where the guide text used
// to be, until the workspace is pressed (a finger has no hover: this is where a phone shows it). More > Video guide
// switches both off. Not the model, and nothing the geometry engine makes: a toy scene of a few flat-shaded faces drawn on a
// canvas, so it costs nothing and comes up at once. One scene a tool (`DEMOS`, by the tool's id), each a function of
// time from 0 to 1; a tool with none shows no window.
//
// A scene acts out the tool's guide text - the words the app shows while the tool is open: a pointer taps what the
// guide says to tap and drags what it says to drag, the words standing under the picture as it goes.
// Green is what the tool adds, red what it takes away, yellow what is picked - as on the model.

import { tr } from "../i18n";
import { settings } from "../settings";

type V = [number, number, number];
type V2 = [number, number];

const GREY = "#aeb4be";
const ADD = "#4ade80";
const CUT = "#ff5a5a";
const PICK = "#f2cc5c";
const BLUE = "#7fb2ff";
const DARK = "#2b2e35";
const LINE = "#16181c";

// ------------------------------------------------------------------ the little scene

interface Face {
  pts: V[];
  color: string;
  alpha: number;
  /** Its outline drawn (not the strips of a round side). */
  edge: boolean;
  /** Drawn whichever way it faces (a sheet, a disc lying on a face). */
  flat: boolean;
  layer: number;
  /** Seen through this outline only (a hollow, through its opening). */
  clip?: V[];
  /** A fine line round it: a face of a freeform shape's mesh. */
  thin?: boolean;
}
interface Seg {
  a: V;
  b: V;
  color: string;
  dash: boolean;
  w: number;
  layer: number;
}
interface Label {
  at: V;
  text: string;
  color: string;
  /** Its ground, if not the usual dark one. */
  bg?: string;
  /** Smaller words (a drawing sheet's sizes). */
  small?: boolean;
}

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const mid = (pts: V[]): V => mul(pts.reduce((s, p) => add(s, p), [0, 0, 0] as V), 1 / pts.length);
const normalOf = (pts: V[]): V => {
  let n: V = [0, 0, 0];
  for (let i = 0; i < pts.length; i++) n = add(n, cross(pts[i], pts[(i + 1) % pts.length]));
  return unit(n);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (t: number) => Math.max(0, Math.min(1, t));
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
/** 0 to 1 over the part of the time from `a` to `b`, eased. */
const span = (t: number, a: number, b: number) => ease(clamp((t - a) / (b - a)));
const circle = (c: V2, r: number, z: number, n = 28): V[] => Array.from({ length: n }, (_, i) => [c[0] + r * Math.cos((i / n) * 2 * Math.PI), c[1] + r * Math.sin((i / n) * 2 * Math.PI), z] as V);
const turn = (p: V, deg: number, c: V2 = [0, 0]): V => {
  const a = (deg * Math.PI) / 180;
  const [x, y] = [p[0] - c[0], p[1] - c[1]];
  return [c[0] + x * Math.cos(a) - y * Math.sin(a), c[1] + x * Math.sin(a) + y * Math.cos(a), p[2]];
};

interface Look {
  alpha?: number;
  layer?: number;
  edge?: boolean;
  flat?: boolean;
  clip?: V[];
  thin?: boolean;
}

class Scene {
  faces: Face[] = [];
  segs: Seg[] = [];
  labels: Label[] = [];
  /** The pointer acting in the scene: where, pressed or not, and how far a tap's ring has spread (-1: none). */
  hand: { at: V; ring: number; down: boolean } | null = null;
  /** The guide's words for what is happening now. */
  caption = "";
  /** Asked only for its words (when each line of them starts): nothing drawn is kept, or worked out. */
  dry = false;
  /** Everything put in while `fn` runs, changed point by point (moved, turned). */
  private map: ((p: V) => V) | null = null;
  moved(fn: (p: V) => V, build: () => void): void {
    const was = this.map;
    this.map = was ? (p) => was(fn(p)) : fn;
    build();
    this.map = was;
  }
  private at = (p: V): V => (this.map ? this.map(p) : p);

  face(pts: V[], color: string, look: Look = {}): void {
    if (this.dry) return;
    this.faces.push({ pts: pts.map(this.at), color, alpha: look.alpha ?? 1, edge: look.edge ?? true, flat: look.flat ?? false, layer: look.layer ?? 0, clip: look.clip?.map(this.at), thin: look.thin });
  }
  line(a: V, b: V, color = LINE, dash = false, w = 1.6, layer = 5): void {
    if (this.dry) return;
    this.segs.push({ a: this.at(a), b: this.at(b), color, dash, w, layer });
  }
  path(pts: V[], color = LINE, dash = false, closed = false, w = 1.6, layer = 5): void {
    for (let i = 0; i + 1 < pts.length; i++) this.line(pts[i], pts[i + 1], color, dash, w, layer);
    if (closed && pts.length > 2) this.line(pts[pts.length - 1], pts[0], color, dash, w, layer);
  }
  arrow(a: V, b: V, color = PICK): void {
    this.line(a, b, color, false, 2.2, 6);
    const d = unit(sub(b, a));
    const side = unit(cross(d, Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]));
    const h = 3.2;
    for (const s of [1, -1]) this.line(b, add(sub(b, mul(d, h)), mul(side, s * h * 0.6)), color, false, 2.2, 6);
  }
  text(at: V, text: string, color = "#fff", bg?: string, small = false): void {
    if (this.dry) return;
    this.labels.push({ at: this.at(at), text, color, bg, small });
  }

  /** A flat outline pulled along `dir`: its two ends and its sides, each facing out. `round`: the sides are strips of one round face. */
  prism(poly: V[], dir: V, color: string, look: Look & { round?: boolean | ((i: number) => boolean) } = {}): void {
    if (this.dry) return;
    const far = poly.map((p) => add(p, dir));
    const centre = mid([...poly, ...far]);
    const out = (pts: V[]) => (dot(normalOf(pts), sub(mid(pts), centre)) < 0 ? [...pts].reverse() : pts);
    this.face(out(poly), color, look);
    this.face(out(far), color, look);
    const n = poly.length;
    const roundAt = (i: number) => (typeof look.round === "function" ? look.round(i) : !!look.round);
    const facing: boolean[] = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const side = out([poly[i], poly[j], far[j], far[i]]);
      facing.push(dot(normalOf(side.map(this.at)), EYE) > 0);
      this.face(side, color, { ...look, edge: look.edge !== false && !roundAt(i) });
    }
    // A round side has no lines along it - but where it turns out of sight there is one: its outline against what
    // is behind. (Without it a cylinder was two discs and a smear between them.)
    if (look.edge !== false && (look.alpha ?? 1) > 0.25)
      for (let i = 0; i < n; i++) {
        const before = (i - 1 + n) % n;
        if (roundAt(i) && roundAt(before) && facing[i] !== facing[before]) this.line(poly[i], far[i], LINE, false, 1.3, look.layer ?? 0);
      }
  }
  box(a: V, b: V, color = GREY, look: Look = {}): void {
    this.prism([[a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], b[1], a[2]], [a[0], b[1], a[2]]], [0, 0, b[2] - a[2]], color, look);
  }
  cyl(c: V2, r: number, z0: number, z1: number, color = GREY, look: Look = {}): void {
    this.prism(circle(c, r, z0), [0, 0, z1 - z0], color, { ...look, round: true });
  }
  /** A flat round patch lying at height z (a hole's mouth, a boss's foot). */
  disc(c: V2, r: number, z: number, color: string, look: Look = {}): void {
    this.face(circle(c, r, z), color, { flat: true, layer: 1, ...look });
  }
  /** A side view turned round the upright axis from a0 to a1 degrees: [how far out, how high] along it. */
  lathe(prof: V2[], a0: number, a1: number, color = GREY, n = 26, look: Look = {}, ring?: V2): void {
    if (this.dry) return;
    const steps = Math.max(1, Math.round((n * Math.abs(a1 - a0)) / 360));
    const at = (k: number, i: number): V => turn([prof[i][0], 0, prof[i][1]], lerp(a0, a1, k / steps));
    const zMid = prof.reduce((s, p) => s + p[1], 0) / prof.length;
    for (let k = 0; k < steps; k++)
      for (let i = 0; i + 1 < prof.length; i++) {
        let pts = [at(k, i), at(k + 1, i), at(k + 1, i + 1), at(k, i + 1)];
        const [n3, c] = [normalOf(pts), mid(pts)];
        // (A ring - a closed side view away from the axis: out is away from the middle of its bar, there.)
        const outward = ring ? dot(n3, sub(c, turn([ring[0], 0, ring[1]], lerp(a0, a1, (k + 0.5) / steps)))) : Math.abs(n3[2]) > 0.95 ? n3[2] * (c[2] - zMid) : n3[0] * c[0] + n3[1] * c[1];
        if (outward < 0) pts = pts.reverse();
        this.face(pts, color, { ...look, edge: false });
      }
  }
}

// ------------------------------------------------------------------ drawing it

const EYE = unit([0.74, -0.62, 0.52]);
const RIGHT = unit(cross([0, 0, 1], EYE));
const UP = cross(EYE, RIGHT);
const LIGHT = unit([0.25, -0.45, 0.86]);

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * k));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function draw(g: CanvasRenderingContext2D, s: Scene, w: number, h: number, zoom: number): void {
  g.clearRect(0, 0, w, h);
  const P = (p: V): V2 => [w / 2 + dot(p, RIGHT) * zoom, h * 0.56 - dot(p, UP) * zoom];
  type Item = { depth: number; layer: number; run: () => void };
  const items: Item[] = [];
  for (const f of s.faces) {
    const n = normalOf(f.pts);
    const facing = dot(n, EYE);
    if (!f.flat && facing <= 0.001) continue;
    items.push({
      depth: dot(mid(f.pts), EYE),
      layer: f.layer,
      run: () => {
        if (f.clip) {
          g.save();
          g.beginPath();
          f.clip.forEach((p, i) => (i ? g.lineTo(...P(p)) : g.moveTo(...P(p))));
          g.closePath();
          g.clip();
        }
        g.beginPath();
        f.pts.forEach((p, i) => (i ? g.lineTo(...P(p)) : g.moveTo(...P(p))));
        g.closePath();
        g.globalAlpha = f.alpha;
        g.fillStyle = shade(f.color, 0.62 + 0.38 * Math.max(0, dot(facing < 0 ? mul(n, -1) : n, LIGHT)));
        g.fill();
        if (f.edge) {
          g.strokeStyle = LINE;
          g.lineWidth = 1.3;
          g.lineJoin = "round";
          g.stroke();
        } else {
          // (A round side's strips: closed up, so no hair of the ground shows between them.)
          if (f.alpha >= 0.99) {
            g.strokeStyle = g.fillStyle;
            g.lineWidth = 0.8;
            g.stroke();
          }
          if (f.thin) {
            g.strokeStyle = "rgba(10,12,16,0.42)";
            g.lineWidth = 0.7;
            g.stroke();
          }
        }
        g.globalAlpha = 1;
        if (f.clip) g.restore();
      },
    });
  }
  for (const l of s.segs)
    items.push({
      depth: dot(mid([l.a, l.b]), EYE) + 0.05,
      layer: l.layer,
      run: () => {
        g.beginPath();
        g.moveTo(...P(l.a));
        g.lineTo(...P(l.b));
        g.setLineDash(l.dash ? [4, 3] : []);
        g.strokeStyle = l.color;
        g.lineWidth = l.w;
        g.lineCap = "round";
        g.stroke();
        g.setLineDash([]);
      },
    });
  items.sort((a, b) => a.layer - b.layer || a.depth - b.depth);
  for (const it of items) it.run();
  g.font = "600 11px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (const t of s.labels) {
    const [x, y] = P(t.at);
    g.fillStyle = t.bg ?? "rgba(20,22,26,0.85)";
    // (Words in the app's language: "fillet", "Component 1"; sizes and symbols are left as they are.)
    const text = tr(t.text);
    g.font = t.small ? "600 9px system-ui, sans-serif" : "600 11px system-ui, sans-serif";
    const [pad, hh] = t.small ? [3, 5.5] : [8, 8];
    const wd = g.measureText(text).width + pad;
    g.beginPath();
    g.roundRect(x - wd / 2, y - hh, wd, 2 * hh, t.small ? 2 : 5);
    g.fill();
    g.fillStyle = t.color;
    g.fillText(text, x, y + 0.5);
  }
  // The pointer: a white dot with a dark rim (yellow while it presses), and a ring spreading from a tap.
  if (s.hand) {
    const [x, y] = P(s.hand.at);
    if (s.hand.ring >= 0) {
      g.beginPath();
      g.arc(x, y, 5 + 13 * s.hand.ring, 0, 2 * Math.PI);
      g.strokeStyle = `rgba(255,255,255,${0.9 * (1 - s.hand.ring)})`;
      g.lineWidth = 2;
      g.stroke();
    }
    g.beginPath();
    g.arc(x, y, s.hand.down ? 4.2 : 5, 0, 2 * Math.PI);
    g.fillStyle = s.hand.down ? PICK : "#ffffff";
    g.fill();
    g.strokeStyle = "#0e0f12";
    g.lineWidth = 1.6;
    g.stroke();
  }
}

// ------------------------------------------------------------------ the scenes, a tool each
//
// Each scene acts out the tool's own guide text - the words the app shows while the tool is open: a pointer taps what
// the guide says to tap, drags the arrow or the dot it says to drag, and the guide's words stand under the picture,
// step by step. What the tool then makes is what the scene shows - a whole body, every side of it - and the pointer
// steps aside at the end so the result is seen.

export type Demo = (t: number, s: Scene) => void;

/** The pointer, acting: it goes somewhere and taps, or presses and drags. Called in the order things happen. */
class Hand {
  pos: V = [24, -26, 0];
  constructor(
    private s: Scene,
    private t: number,
  ) {
    s.hand = { at: this.pos, ring: -1, down: false };
  }
  private set(down = false, ring = -1): void {
    this.s.hand = { at: this.pos, ring, down };
  }
  /** Goes to `to` between a and b and taps there. True once it has tapped. */
  tap(a: number, b: number, to: V): boolean {
    const t = this.t;
    if (t < a) return false;
    this.pos = [0, 1, 2].map((k) => lerp(this.pos[k], to[k], span(t, a, b))) as V;
    this.set(false, t >= b && t < b + 0.07 ? (t - b) / 0.07 : -1);
    return t >= b;
  }
  /** Pressed at `from`, dragged to `to` between a and b: how far along (0 to 1). Before a, it goes to `from`. */
  drag(a: number, b: number, from: V, to: V): number {
    const t = this.t;
    if (t < a - 0.1) return 0;
    if (t < a) {
      this.pos = [0, 1, 2].map((k) => lerp(this.pos[k], from[k], span(t, a - 0.1, a))) as V;
      this.set();
      return 0;
    }
    const k = span(t, a, b);
    this.pos = [0, 1, 2].map((i) => lerp(from[i], to[i], k)) as V;
    this.set(t < b + 0.03);
    return k;
  }
  /** Out of the way from time a on: what was made is not hidden behind it. */
  away(a = 0.86): void {
    if (this.t < a) return;
    const home: V = [24, -26, 0];
    this.pos = [0, 1, 2].map((k) => lerp(this.pos[k], home[k], span(this.t, a, a + 0.08))) as V;
    this.set();
  }
}

/** The floor's square, so a part stands on something. */
const ground = (s: Scene, r = 26) => s.face([[-r, -r, 0], [r, -r, 0], [r, r, 0], [-r, r, 0]], "#3a3e47", { flat: true, layer: -5, edge: false, alpha: 0.55 });
const rect = (x0: number, y0: number, x1: number, y1: number, z: number): V[] => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
/** A face lit as picked. */
const lit = (s: Scene, pts: V[]) => s.face(pts, PICK, { flat: true, alpha: 0.75, layer: 2, edge: false });
/** A helper plane: a see-through sheet with a rim (yellow once picked). */
const sheet = (s: Scene, pts: V[], on = false, alpha = 0.4) => {
  s.face(pts, on ? PICK : BLUE, { flat: true, alpha, layer: 3 });
  s.path(pts, on ? PICK : BLUE, false, true, 1.4, 4);
};
/** A point lit as picked. */
const spot = (s: Scene, p: V) => s.face(circle([0, 0], 1.7, 0, 12).map((q) => add(p, add(mul(RIGHT, q[0]), mul(UP, q[1])))), PICK, { flat: true, layer: 6 });
/** The words under the picture, from time a on. */
const say = (s: Scene, t: number, a: number, text: string) => {
  if (t >= a) s.caption = text;
};

/** A block's side view with one top corner rounded or cut by r: x from 0 to w, z from 0 to h. */
const corner = (w: number, h: number, r: number, round: boolean): V2[] => {
  const out: V2[] = [[0, 0], [w, 0]];
  if (r < 0.05) out.push([w, h]);
  else if (round) for (let i = 0; i <= 8; i++) out.push([w - r + r * Math.cos((i / 8) * (Math.PI / 2)), h - r + r * Math.sin((i / 8) * (Math.PI / 2))]);
  else out.push([w, h - r], [w - r, h]);
  out.push([0, h]);
  return out;
};
const blend = (round: boolean): Demo => (t, s) => {
  ground(s);
  const h = new Hand(s, t);
  // The dot on the edge: dragged out of the body it rounds the edge, into the body it bevels it - and dragged
  // across the edge from the one side to the other, the round becomes a bevel (or the bevel a round).
  const edge: V = [15, 0, 16];
  const [out, into]: V[] = [[19.5, 0, 20.5], [9.5, 0, 11.5]];
  const [mine, other] = round ? [out, into] : [into, out];
  say(s, t, 0, "Tap an edge.");
  const picked = h.tap(0.05, 0.2, edge);
  say(s, t, 0.26, round ? "Drag the dot or type a radius to round the edge." : "Drag the dot or type a size to bevel the edge.");
  const k1 = h.drag(0.34, 0.54, edge, mine);
  say(s, t, 0.6, round ? "Drag it across the edge, the other way: it becomes a chamfer." : "Drag it across the edge, the other way: it becomes a fillet.");
  const k2 = t > 0.56 ? h.drag(0.66, 0.88, mine, other) : 0;
  h.away(0.92);
  // (Its size with its side: + as it began, - once it is across.)
  const v = 9 * (k2 > 0 ? 1 - 2 * k2 : k1);
  const isRound = v >= 0 === round;
  const r = Math.abs(v);
  const prof = corner(30, 16, r, isRound);
  // (The arc's own strips are one round face: no lines across it. Points 2 to 10 of the outline are the arc.)
  s.prism(prof.map(([x, z]) => [x - 15, -14, z] as V), [0, 28, 0], GREY, { round: (i) => isRound && r > 0.05 && i >= 2 && i <= 9 });
  if (picked && r < 0.3) s.line([15, -14, 16], [15, 14, 16], PICK, false, 3);
  if (picked && r > 0.3) s.text([15, -14, 22], isRound ? "fillet" : "chamfer");
};
const copies = (ring: boolean): Demo => (t, s) => {
  ground(s);
  const h = new Hand(s, t);
  say(s, t, 0, "Tap the body.");
  const picked = h.tap(0.05, 0.2, ring ? [15, 0, 9] : [-21, 0, 9]);
  say(s, t, 0.26, ring ? "Tap an axis: the copies go round it. Count is how many." : "Drag the arrow, or type, to set how far apart the copies are; Count is how many.");
  const k = ring ? (h.tap(0.3, 0.44, [0, 0, 14]) ? span(t, 0.46, 0.84) : 0) : h.drag(0.36, 0.82, [-14, -9, 0], [22, -9, 0]);
  h.away();
  for (let i = 0; i < 4; i++) {
    const on = i === 0 ? 1 : clamp(k * 3 - (i - 1));
    if (on <= 0) continue;
    const place = (p: V): V => (ring ? turn(add(p, [15, 0, 0]), i * 90) : add(p, [-21 + i * 14, 0, 0]));
    s.moved(place, () => s.box([-4.5, -4.5, 0], [4.5, 4.5, 9 * (i ? ease(on) : 1)], i ? ADD : picked && k < 0.02 ? PICK : GREY));
  }
  if (ring) s.line([0, 0, 0], [0, 0, 20], BLUE, true, 2);
  else if (picked) s.arrow([-21, -9, 0], [-14 + 36 * k, -9, 0]);
};
const combine = (kind: "union" | "subtract" | "intersect"): Demo => (t, s) => {
  ground(s);
  const h = new Hand(s, t);
  say(s, t, 0, kind === "subtract" ? "Tap the body to cut..." : "Tap a body...");
  const a = h.tap(0.05, 0.22, kind === "union" ? [-8, -2, 12] : [-9, 0, 14]);
  say(s, t, 0.28, kind === "union" ? "...then the bodies it touches." : kind === "subtract" ? "...then the bodies to cut away from it." : "...then the bodies it overlaps. Only the part they share is kept.");
  const b = h.tap(0.34, 0.52, kind === "union" ? [9, 0, 12] : [9, 0, 16]);
  const p = b ? span(t, 0.56, 0.84) : 0;
  h.away();
  if (kind === "union") {
    // Two blocks side by side, each its own colour, a line where they meet - then one body: one colour, no line.
    if (p < 0.5) {
      s.box([-16, -9, 0], [0, 9, 12], a ? PICK : GREY);
      s.box([0, -6, 0], [16, 6, 12], b ? PICK : "#7f9ccc");
      s.text([-8, 0, 17], "1");
      s.text([8, 0, 17], "2");
    } else {
      say(s, t, 0.7, "They become one body.");
      s.prism([[-16, -9, 0], [0, -9, 0], [0, -6, 0], [16, -6, 0], [16, 6, 0], [0, 6, 0], [0, 9, 0], [-16, 9, 0]], [0, 0, 12], ADD);
      s.text([0, 0, 17], "1");
    }
  } else if (kind === "subtract") {
    s.box([-16, -10, 0], [14, 10, 12], a && !b ? PICK : GREY);
    if (p < 1) s.cyl([4, 0], 6.5, 0.2, 18, b ? CUT : "#8f96a3", { alpha: 1 - p * 0.95, layer: 1 });
    if (p > 0.3) s.disc([4, 0], 6.5, 12.02, DARK);
  } else {
    if (p < 1) {
      s.box([-16, -9, 0], [4, 9, 14], a && !b ? PICK : GREY, { alpha: 1 - p });
      s.cyl([6, 0], 10, 0, 14, b && p < 0.05 ? PICK : "#8f96a3", { alpha: 1 - p });
    }
    if (p > 0.05) {
      const lens = circle([6, 0], 10, 0, 36).filter((q) => q[0] <= 4.001 && Math.abs(q[1]) < 9.8);
      const poly: V[] = [[4, -9.8, 0], ...lens, [4, 9.8, 0]];
      // (Its round side is one face; the flat one where the block ended has its own outline.)
      s.prism(poly, [0, 0, 14], ADD, { round: (i) => i < poly.length - 1 });
    }
  }
};
const feature = (kind: "boss" | "rib" | "lip" | "snap" | "hole"): Demo => (t, s) => {
  ground(s);
  const h = new Hand(s, t);
  if (kind === "rib") {
    s.box([-16, -12, 0], [16, 12, 4], GREY);
    s.box([-16, 8, 4], [16, 12, 20], GREY);
    s.line([0, 8, 18], [0, -6, 4.1], "#fff", false, 2);
    say(s, t, 0, "Tap the lines of a sketch the rib follows.");
    const on = h.tap(0.08, 0.3, [0, 1, 11]);
    say(s, t, 0.36, "Drawn above the body, it goes down to it. Type how thick.");
    const p = on ? span(t, 0.4, 0.8) : 0;
    h.away();
    if (on) s.line([0, 8, 18], [0, -6, 4.1], PICK, false, 3);
    if (p > 0.02) s.prism([[-1.5 * p, 8, 4], [-1.5 * p, -6, 4], [-1.5 * p, 8, 18]], [3 * p, 0, 0], ADD);
    return;
  }
  if (kind === "lip") {
    // An open box: its walls, its floor inside, and the flat rim on top of the walls.
    const tray = () => {
      s.box([-15, -11, 0], [15, 11, 10], GREY);
      s.face(rect(-12, -8, 12, 8, 3), "#7d838e", { flat: true, layer: 1 });
      s.face([[-12, 8, 10], [12, 8, 10], [12, 8, 3], [-12, 8, 3]], "#8f95a0", { flat: true, layer: 1 });
      s.face([[-12, -8, 10], [-12, 8, 10], [-12, 8, 3], [-12, -8, 3]], "#6f7580", { flat: true, layer: 1 });
    };
    tray();
    say(s, t, 0, "Tap the rim: the flat face on top of the wall, round the opening.");
    const on = h.tap(0.08, 0.3, [0, -9.5, 10]);
    say(s, t, 0.36, "A lip rises along the rim's inner half, for a lid to sit on.");
    const p = on ? span(t, 0.42, 0.8) : 0;
    h.away(0.5);
    const strips: [V2, V2][] = [[[-13.5, -9.5], [13.5, -8]], [[-13.5, 8], [13.5, 9.5]], [[-13.5, -8], [-12, 8]], [[12, -8], [13.5, 8]]];
    if (on && p < 0.05) for (const r of [rect(-15, -11, 15, -8, 10.03), rect(-15, 8, 15, 11, 10.03), rect(-15, -8, -12, 8, 10.03), rect(12, -8, 15, 8, 10.03)]) lit(s, r);
    if (p > 0.02) for (const [a, b] of strips) s.box([a[0], a[1], 10], [b[0], b[1], 10 + 3 * p], ADD, { layer: 2 });
    return;
  }
  s.box([-16, -12, 0], [16, 12, 6], GREY);
  say(s, t, 0, kind === "hole" ? "Tap a flat face where the hole goes." : kind === "boss" ? "Tap a flat face where the boss stands." : "Tap a flat face where the hook stands.");
  const on = h.tap(0.08, 0.3, [0, 0, 6]);
  say(s, t, 0.36, kind === "hole" ? "Pick its size, its head and how deep - or right through." : kind === "boss" ? "Type how wide and how tall. A hole for the screw; Ribs puts ribs at its foot." : "Type its size: the arm springs, the barb catches.");
  const p = on ? span(t, 0.42, 0.8) : 0;
  h.away(0.5);
  if (on && p < 0.05) spot(s, [0, 0, 6.05]);
  if (kind === "hole") {
    if (p > 0.02 && p < 1) s.cyl([0, 0], 4, lerp(20, 7, p), lerp(32, 19, p), CUT, { alpha: 0.9 - p * 0.75 });
    if (p > 0.45) {
      // A counterbored hole: the wide seat for the screw's head, a step down, and the hole through its middle.
      s.disc([0, 0], 8.5, 6.02, "#5d626c", { layer: 0.5 });
      s.face(circle([0, 0], 8.5, 6.02, 28).slice(8, 21).concat(circle([0, 0], 8.5, 3.4, 28).slice(8, 21).reverse()), "#8a909b", { flat: true, layer: 0.6, edge: false });
      s.disc([0, 0.9], 7.6, 5.2, "#9aa0ab", { layer: 0.7 });
      s.disc([0, 0.9], 3.6, 5.25, DARK, { layer: 0.8 });
    }
  } else if (kind === "boss") {
    if (p > 0.02) {
      // (Its feet first: four small ribs from the plate up its side - what Ribs 4 makes; a new boss has none.)
      for (const a of [45, 135, 225, 315]) s.moved((q) => turn(q, a), () => s.prism([[5.5, -1, 6], [11, -1, 6], [5.5, -1, 6 + 7 * p]], [0, 2, 0], ADD));
      s.cyl([0, 0], 6, 6, 6 + 12 * p, ADD);
      s.disc([0, 0], 2.6, 6.03 + 12 * p, DARK, { layer: 2 });
    }
  } else {
    if (p > 0.02) s.box([-2, -4, 6], [2, 4, 6 + 13 * Math.min(1, p * 1.4)], ADD);
    if (p > 0.72) s.prism([[2, -4, 15], [2 + 3.5 * span(p, 0.72, 1), -4, 15], [2, -4, 19]], [0, 8, 0], ADD);
  }
};
/** A rounded lump: a ball (e 1), a soft box (e small), a drum (flat ends) - stretched upward by `lift` over its top half. */
const lump = (s: Scene, r: V, e1: number, e2: number, color: string, lift = 0, z0 = 0) => {
  if (s.dry) return;
  const pw = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
  const at = (i: number, j: number, n: number, m: number): V => {
    const [u, v] = [(i / n) * 2 * Math.PI, (j / m - 0.5) * Math.PI];
    const z = r[2] * pw(Math.sin(v), e1);
    return [r[0] * pw(Math.cos(v), e1) * pw(Math.cos(u), e2), r[1] * pw(Math.cos(v), e1) * pw(Math.sin(u), e2), z0 + r[2] + z * (z > 0 ? 1 + lift : 1) + (z > 0 ? 0 : 0)];
  };
  const [n, m] = [16, 8];
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) s.face([at(i, j, n, m), at(i + 1, j, n, m), at(i + 1, j + 1, n, m), at(i, j + 1, n, m)], color, { edge: false, thin: true });
};
const cageBox = (s: Scene, r: V, lift: number, z0 = 0) => {
  const top = z0 + 2 * r[2] * (1 + lift * 0.5);
  const [a, b] = [rect(-r[0], -r[1], r[0], r[1], z0), rect(-r[0], -r[1], r[0], r[1], top)];
  s.path(a, "#ffffff", false, true, 1, 6);
  s.path(b, "#ffffff", false, true, 1, 6);
  for (let i = 0; i < 4; i++) s.line(a[i], b[i], "#ffffff", false, 1, 6);
  return b;
};
const freeform = (kind: "box" | "sphere" | "cylinder" | "torus"): Demo => (t, s) => {
  ground(s);
  const h = new Hand(s, t);
  say(s, t, 0, "Tap a plane or a flat face to put the shape on.");
  const on = h.tap(0.05, 0.22, [8, -8, 0]);
  say(s, t, 0.28, "Then tap its points, edges or faces and drag: the smooth shape follows its cage.");
  const k = on ? h.drag(0.44, 0.8, [0, 0, 20], [0, 0, 28]) : 0;
  h.away();
  if (!on) return;
  if (kind === "torus") {
    const ring: V2[] = Array.from({ length: 13 }, (_, i) => [11 + 5 * Math.cos((i / 12) * 2 * Math.PI), 6 + 5 * (1 + 0.5 * k) * Math.sin((i / 12) * 2 * Math.PI)] as V2);
    s.lathe(ring, 0, 360, ADD, 28);
    for (const z of [1, 11 + 2.5 * k]) s.path(rect(-16, -16, 16, 16, z), "#ffffff", false, true, 1, 6);
    return;
  }
  const r: V = kind === "cylinder" ? [9, 9, 10] : [11, 9, 10];
  lump(s, r, kind === "sphere" ? 1 : kind === "cylinder" ? 0.25 : 0.4, kind === "box" ? 0.4 : 1, ADD, 0.5 * k);
  const top = cageBox(s, r, k);
  if (t > 0.42) spot(s, mid(top));
};

export const DEMOS: Record<string, Demo> = {
  sketch: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap a plane or a flat face to draw on.");
    const on = h.tap(0.05, 0.22, [10, -10, 0]);
    s.face(rect(-18, -14, 18, 14, 0.2), "#4d6ea8", { flat: true, alpha: on ? 0.45 : 0.2, layer: -1 });
    say(s, t, 0.28, "Draw: tap for each corner. A closed shape can be made solid.");
    const pts = rect(-12, -8, 8, 8, 0.4);
    const n = on ? clamp((t - 0.32) / 0.5) * 4 : 0;
    for (let i = 0; i < 4; i++) {
      const k = clamp(n - i);
      if (k > 0) s.line(pts[i], add(pts[i], mul(sub(pts[(i + 1) % 4], pts[i]), k)), "#fff", false, 2);
    }
    if (on && n > 0 && n < 4) h.tap(0, 0, add(pts[Math.floor(n)], mul(sub(pts[(Math.floor(n) + 1) % 4], pts[Math.floor(n)]), n % 1)));
    if (n >= 4) s.face(pts, "#4d8dff", { flat: true, alpha: 0.6, layer: -0.5, edge: false });
    h.away();
  },
  text: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    s.face(rect(-18, -14, 18, 14, 0.2), "#4d6ea8", { flat: true, alpha: 0.35, layer: -1 });
    say(s, t, 0, "Tap where the words start, and type them.");
    const on = h.tap(0.08, 0.28, [-14, -5, 0.3]);
    say(s, t, 0.36, "They are shapes like any other: extrude them, or cut with them.");
    // Two block letters, drawn stroke by stroke: A and B.
    const A: V[] = [[-14, -5, 0.4], [-10, 6, 0.4], [-6, -5, 0.4], [-7.4, -1, 0.4], [-12.6, -1, 0.4]];
    const B: V[] = [[-2, -5, 0.4], [-2, 6, 0.4], [3, 6, 0.4], [5, 4, 0.4], [5, 2, 0.4], [3, 0.5, 0.4], [-2, 0.5, 0.4], [4, 0.5, 0.4], [6, -1.5, 0.4], [6, -3.5, 0.4], [4, -5, 0.4], [-2, -5, 0.4]];
    const shown = on ? span(t, 0.3, 0.6) : 0;
    const up = on ? 5 * span(t, 0.64, 0.84) : 0;
    for (const [L, a] of [[A, 0], [B, 0.5]] as [V[], number][]) {
      const k = clamp((shown - a) * 2);
      if (k <= 0) continue;
      const n = Math.max(2, Math.round(L.length * k));
      for (const z of up > 0.2 ? [0, up] : [0]) s.path(L.slice(0, n).map((q) => add(q, [0, 0, z])), up > 0.2 && z ? ADD : "#fff", false, false, 2.4, 6);
      if (up > 0.2) for (const q of L.slice(0, n)) s.line(q, add(q, [0, 0, up]), ADD, false, 1.2, 6);
    }
    h.away(0.62);
  },
  extrude: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    s.path(rect(-11, -8, 11, 8, 0.3), "#fff", false, true, 2);
    say(s, t, 0, "Tap a sketch's shape.");
    const on = h.tap(0.06, 0.26, [2, -2, 0.3]);
    if (on) s.face(rect(-11, -8, 11, 8, 0.2), "#4d8dff", { flat: true, alpha: 0.75, layer: -1 });
    say(s, t, 0.32, "Drag the arrow or type a distance.");
    const k = h.drag(0.42, 0.8, [0, 0, 8], [0, 0, 26]);
    h.away();
    const d = 18 * k;
    if (d > 0.3) s.box([-11, -8, 0], [11, 8, d], ADD);
    if (on) s.arrow([0, 0, d + 1], [0, 0, d + 8]);
  },
  revolve: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    const prof: V2[] = [[0, 0], [11, 0], [11, 5], [5, 9], [5, 20], [0, 20]];
    say(s, t, 0, "Tap the shape, then the line it turns round.");
    const a1 = h.tap(0.05, 0.2, [7, 0, 4]);
    const a2 = h.tap(0.26, 0.4, [0, 0, 24]);
    s.line([0, 0, -3], [0, 0, 27], a2 ? PICK : BLUE, true, a2 ? 2.4 : 1.6);
    say(s, t, 0.44, "Set the angle (360° is a full turn).");
    const a = a2 ? 360 * span(t, 0.48, 0.84) : 0;
    h.away();
    if (a > 4) s.lathe(prof, 0, a, ADD);
    s.path(prof.map(([r, z]) => [r, 0, z] as V), a1 ? PICK : "#fff", false, true, 2, 6);
  },
  sweep: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    const path: V[] = [];
    for (let i = 0; i <= 6; i++) path.push([-14, 0, i * 2]);
    for (let i = 1; i <= 8; i++) path.push([-14 + 9 * (1 - Math.cos((i / 8) * (Math.PI / 2))), 0, 12 + 9 * Math.sin((i / 8) * (Math.PI / 2))]);
    for (let i = 1; i <= 7; i++) path.push([-5 + i * 3, 0, 21]);
    const ring = (k: number): V[] => {
      const d = unit(sub(path[Math.min(k + 1, path.length - 1)], path[Math.max(k - 1, 0)]));
      const side: V = [0, 1, 0];
      const up = cross(d, side);
      return Array.from({ length: 16 }, (_, i) => add(path[k], add(mul(side, 3.6 * Math.cos((i / 16) * 2 * Math.PI)), mul(up, 3.6 * Math.sin((i / 16) * 2 * Math.PI)))));
    };
    say(s, t, 0, "Tap the shape, then the path.");
    const a1 = h.tap(0.05, 0.2, [-14, -3.6, 0]);
    const a2 = h.tap(0.26, 0.42, [4, 0, 21]);
    s.path(path, a2 ? PICK : BLUE, !a2, false, a2 ? 2.2 : 1.6);
    say(s, t, 0.46, "The shape follows the path.");
    const upTo = a2 ? Math.round((path.length - 1) * span(t, 0.5, 0.84)) : 0;
    h.away();
    // The bar, whole: its skin ring to ring, and a flat end at each end.
    for (let k = 0; k < upTo; k++) {
      const [a, b] = [ring(k), ring(k + 1)];
      for (let i = 0; i < 16; i++) {
        const j = (i + 1) % 16;
        const pts = [a[i], a[j], b[j], b[i]];
        s.face(dot(normalOf(pts), sub(mid(pts), path[k])) < 0 ? pts.reverse() : pts, ADD, { edge: false });
      }
    }
    if (upTo > 0) {
      s.face(ring(upTo), ADD, { flat: true });
      s.face(ring(0), ADD, { flat: true });
    }
    s.path(ring(0), a1 ? PICK : "#fff", false, true, 2, 6);
  },
  loft: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    const n = 24;
    const square = (i: number): V2 => {
      const a = ((i + 0.5) / n) * 2 * Math.PI;
      const k = 11 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
      return [k * Math.cos(a), k * Math.sin(a)];
    };
    const round = (i: number): V2 => [6 * Math.cos(((i + 0.5) / n) * 2 * Math.PI), 6 * Math.sin(((i + 0.5) / n) * 2 * Math.PI)];
    const ring = (k: number): V[] => Array.from({ length: n }, (_, i) => [lerp(square(i)[0], round(i)[0], ease(k)), lerp(square(i)[1], round(i)[1], ease(k)), 22 * k] as V);
    say(s, t, 0, "Tap the shapes in order: the body passes through each one.");
    const a1 = h.tap(0.06, 0.24, [11, -4, 0]);
    const a2 = h.tap(0.32, 0.5, [6, 0, 22]);
    const top = a2 ? span(t, 0.54, 0.82) : 0;
    h.away();
    const steps = 10;
    for (let k = 0; k < steps && (k + 1) / steps <= top + 1e-6; k++) {
      const [a, b] = [ring(k / steps), ring((k + 1) / steps)];
      for (let i = 0; i < n; i++) s.face([a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]], ADD, { edge: false, thin: true });
    }
    s.path(ring(0), a1 ? PICK : "#fff", false, true, 2, 6);
    s.path(ring(1), a2 ? PICK : "#fff", false, true, 2, 6);
    if (top > 0.09) s.face(ring(Math.floor(top * steps) / steps), ADD, { flat: true });
  },
  hole: feature("hole"),
  boss: feature("boss"),
  rib: feature("rib"),
  lip: feature("lip"),
  snap: feature("snap"),
  fillet: blend(true),
  chamfer: blend(false),
  shell: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap the faces to leave open.");
    const on = h.tap(0.06, 0.26, [0, 0, 14]);
    say(s, t, 0.32, "Drag the arrow into the body, or type, for the wall's thickness.");
    const k = h.drag(0.42, 0.78, [12, -9, 20], [12, -9, 12]);
    h.away(0.8);
    const d = 11 * k;
    s.box([-14, -11, 0], [14, 11, 14], GREY);
    if (d > 0.2) {
      // The hollow: its floor, and the two inner walls seen from here; the rim on top is the other four sides' thickness.
      s.face(rect(-11, -8, 11, 8, 14 - d), "#7d838e", { flat: true, layer: 1 });
      s.face([[-11, 8, 14], [11, 8, 14], [11, 8, 14 - d], [-11, 8, 14 - d]], "#8f95a0", { flat: true, layer: 1 });
      s.face([[-11, -8, 14], [-11, 8, 14], [-11, 8, 14 - d], [-11, -8, 14 - d]], "#6f7580", { flat: true, layer: 1 });
    } else if (on) lit(s, rect(-14, -11, 14, 11, 14.02));
    if (on && k < 1) s.arrow([12, -9, 22 - 10 * k], [12, -9, 15 - 10 * k]);
  },
  offsetFace: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap a face.");
    const on = h.tap(0.06, 0.26, [0, 0, 9]);
    say(s, t, 0.32, "Drag the arrow or type a distance to push or pull the face. The faces around it follow.");
    const k = h.drag(0.42, 0.8, [0, 0, 16], [0, 0, 26]);
    h.away();
    const d = 9 * k;
    s.box([-13, -10, 0], [13, 10, 9], GREY);
    if (d > 0.2) s.box([-13, -10, 9], [13, 10, 9 + d], ADD);
    else if (on) lit(s, rect(-13, -10, 13, 10, 9.02));
    if (on) s.arrow([0, 0, 10 + d], [0, 0, 17 + d]);
  },
  thick: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    // A flat surface with no thickness, standing clear of the floor: then a plate, every side of it.
    say(s, t, 0, "Tap the faces to thicken.");
    const on = h.tap(0.06, 0.26, [0, 0, 8]);
    say(s, t, 0.32, "A slab that thick is added on the faces. Type the thickness.");
    const d = on ? 8 * span(t, 0.42, 0.8) : 0;
    h.away(0.5);
    if (d < 0.2) {
      s.face(rect(-15, -11, 15, 11, 8), on ? PICK : "#8f96a3", { flat: true });
    } else {
      s.box([-15, -11, 8], [15, 11, 8 + d], ADD);
      s.text([0, -11, 8 + d / 2], `${d.toFixed(0)} mm`);
    }
  },
  offsetEdge: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    s.box([-14, -11, 0], [14, 11, 8], GREY);
    say(s, t, 0, "Tap straight edges: a line runs alongside each.");
    const on = h.tap(0.06, 0.26, [0, -11, 8]);
    if (on) s.line([-14, -11, 8.05], [14, -11, 8.05], PICK, false, 3);
    say(s, t, 0.32, "Drag the double arrow, or type, to set how far from the edge.");
    const d = 12 * h.drag(0.42, 0.8, [0, -9, 8.1], [0, 1, 8.1]);
    h.away();
    if (on) s.line([-14, -11 + d, 8.05], [14, -11 + d, 8.05], "#fff", true, 2);
  },
  thread: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap a round face: a shank or a hole.");
    const on = h.tap(0.06, 0.28, turn([8, 0, 14], -40));
    s.cyl([0, 0], 8, 0, 24, on && t < 0.38 ? PICK : GREY);
    say(s, t, 0.34, "A smaller pitch makes a finer thread.");
    const turns = on ? 5 * span(t, 0.42, 0.84) : 0;
    h.away(0.5);
    const pts: V[] = [];
    for (let a = 0; a <= turns * 360; a += 12) pts.push(turn([8.25, 0, 3 + (a / 360) * 3.8], a));
    for (let i = 0; i + 1 < pts.length; i++) if (dot(unit([pts[i][0], pts[i][1], 0]), EYE) > -0.05) s.line(pts[i], pts[i + 1], ADD, false, 2.4);
  },
  union: combine("union"),
  subtract: combine("subtract"),
  intersect: combine("intersect"),
  split: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap the body, then the plane or face that cuts it.");
    const a1 = h.tap(0.05, 0.2, [-7, 0, 14]);
    const a2 = h.tap(0.28, 0.44, [0, -10, 18]);
    say(s, t, 0.5, "The body is cut where the plane crosses it.");
    const gap = a2 ? 6 * span(t, 0.54, 0.84) : 0;
    h.away();
    s.box([-14 - gap, -9, 0], [0 - gap, 9, 14], a1 && !a2 ? PICK : GREY);
    s.box([0 + gap, -9, 0], [14 + gap, 9, 14], gap > 0.2 ? ADD : a1 && !a2 ? PICK : GREY);
    if (gap < 5.5) sheet(s, [[0, -14, -2], [0, 14, -2], [0, 14, 20], [0, -14, 20]], a2);
  },
  move: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap the body.");
    const on = h.tap(0.05, 0.2, [-11, 0, 11]);
    say(s, t, 0.26, "Drag an arrow to move it or an arc to turn it, or type.");
    const p = h.drag(0.36, 0.6, [-2, 0, 13], [18, 0, 13]);
    const r = t > 0.62 ? h.drag(0.7, 0.86, [18, -8, 13], [14, 8, 13]) : 0;
    h.away(0.9);
    s.path(rect(-17, -6, -5, 6, 0.1), "#fff", true, true);
    s.moved((q) => add(turn(q, 40 * r), [-11 + 20 * p, 0, 0]), () => s.box([-6, -6, 0], [6, 6, 11], on && p < 0.02 ? PICK : GREY));
    if (on && r < 0.02) s.arrow([-11 + 20 * p, 0, 13], [-2 + 20 * p, 0, 13]);
  },
  moveFace: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap a face.");
    const on = h.tap(0.05, 0.22, [0, 0, 10]);
    say(s, t, 0.28, "Drag an arrow to move the face, or an arc to tilt it.");
    const up = 6 * h.drag(0.38, 0.58, [0, 0, 14], [0, 0, 22]);
    const tilt = t > 0.6 ? 7 * h.drag(0.68, 0.86, [12, 0, 18], [12, 0, 26]) : 0;
    h.away(0.9);
    // The top goes up, then leans: the sides follow it.
    s.prism([[-13, -9, 0], [13, -9, 0], [13, -9, 10 + up + tilt], [-13, -9, 10 + up - tilt]], [0, 18, 0], GREY);
    if (on) s.face([[-13, -9, 10.03 + up - tilt], [13, -9, 10.03 + up + tilt], [13, 9, 10.03 + up + tilt], [-13, 9, 10.03 + up - tilt]], up > 0.2 ? ADD : PICK, { flat: true, alpha: 0.8, layer: 2 });
  },
  moveEdge: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap a straight edge.");
    const on = h.tap(0.05, 0.22, [13, 0, 10]);
    say(s, t, 0.28, "Drag an arrow to move the edge: its two faces tilt to follow.");
    const k = h.drag(0.4, 0.8, [13, 0, 12], [6, 0, 19]);
    h.away();
    const e: V2 = [13 - 7 * k, 10 + 7 * k];
    s.prism([[-13, -9, 0], [13, -9, 0], [e[0], -9, e[1]], [-13, -9, 10]], [0, 18, 0], GREY);
    if (on) s.line([e[0], -9, e[1] + 0.05], [e[0], 9, e[1] + 0.05], k > 0.02 ? ADD : PICK, false, 3);
  },
  moveVertex: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap a corner.");
    const on = h.tap(0.05, 0.22, [13, -9, 10]);
    say(s, t, 0.28, "Drag an arrow to move the corner: the faces round it follow.");
    const k = h.drag(0.4, 0.8, [13, -9, 12], [13, -9, 20]);
    h.away();
    const z = 10 + 8 * k;
    // (The corner lifted: the top in two triangles, the two walls beside it taller there.)
    s.face([[-13, -9, 0], [13, -9, 0], [13, -9, z], [-13, -9, 10]], GREY);
    s.face([[13, -9, 0], [13, 9, 0], [13, 9, 10], [13, -9, z]], GREY);
    s.face([[-13, -9, 10], [13, -9, z], [13, 9, 10]], GREY);
    s.face([[-13, -9, 10], [13, 9, 10], [-13, 9, 10]], GREY);
    if (on) spot(s, [13, -9, z]);
  },
  translate: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    // The world's origin, with its three arrows.
    s.line([0, 0, 0.1], [9, 0, 0.1], "#ff6b6b", false, 2, 6);
    s.line([0, 0, 0.1], [0, 9, 0.1], "#6bd36b", false, 2, 6);
    s.line([0, 0, 0.1], [0, 0, 9], "#6ba8ff", false, 2, 6);
    say(s, t, 0, "Tap a point on the body...");
    const a1 = h.tap(0.06, 0.24, [-22, -14, 0]);
    say(s, t, 0.3, "...then the point it should move to.");
    const a2 = h.tap(0.38, 0.54, [0, 0, 0]);
    const k = a2 ? span(t, 0.58, 0.84) : 0;
    h.away();
    const at: V = [-22 + 22 * k, -14 + 14 * k, 0];
    if (k > 0.02) s.path(rect(-22, -14, -10, -4, 0.1), "#fff", true, true);
    s.box(at, [at[0] + 12, at[1] + 10, 9], k > 0.98 ? ADD : GREY);
    if (a1) spot(s, [at[0], at[1], 0.2]);
    if (a2 && k < 1) spot(s, [0, 0, 0.2]);
  },
  rotate: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap the body, then the axis to turn it round.");
    const a1 = h.tap(0.05, 0.2, [10, 0, 9]);
    const a2 = h.tap(0.26, 0.4, [0, 0, 18]);
    say(s, t, 0.44, "Set the angle to turn the body around the axis.");
    const a = a2 ? 270 * span(t, 0.48, 0.84) : 0;
    h.away();
    s.line([0, 0, -3], [0, 0, 24], a2 ? PICK : BLUE, true, a2 ? 2.4 : 1.6);
    s.moved((q) => turn(q, a), () => s.box([4, -5, 0], [16, 5, 9], a1 && a < 1 ? PICK : GREY));
  },
  mirror: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap the body...");
    const a1 = h.tap(0.05, 0.2, [10, 0, 14]);
    say(s, t, 0.26, "...then the plane to mirror across. A copy is made unless you turn Copy off.");
    const a2 = h.tap(0.32, 0.5, [0, -8, 16]);
    const p = a2 ? span(t, 0.54, 0.84) : 0;
    h.away();
    sheet(s, [[0, -14, 0], [0, 14, 0], [0, 14, 22], [0, -14, 22]], a2, 0.35);
    const part = (color: string, alpha = 1) => s.prism([[4, -8, 0], [16, -8, 0], [16, -8, 6], [9, -8, 14], [4, -8, 14]], [0, 16, 0], color, { alpha });
    part(a1 && !a2 ? PICK : GREY);
    if (p > 0.02) s.moved((q) => [-q[0], q[1], q[2]], () => part(ADD, p));
  },
  linear: copies(false),
  circular: copies(true),
  pattern: copies(false),
  copy: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Copy on: the original stays where it is.");
    h.tap(0.05, 0.2, [-11, 0, 11]);
    say(s, t, 0.3, "Drag the copy to its place.");
    const p = h.drag(0.4, 0.8, [-2, 0, 13], [16, 0, 13]);
    h.away();
    s.box([-17, -6, 0], [-5, 6, 11], GREY);
    if (p > 0.02) s.box([-17 + 22 * p, -6, 0], [-5 + 22 * p, 6, 11], ADD, { alpha: 0.95 });
  },
  copySketch: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    const shape = (z: number, color: string) => s.path(rect(-10, -7, 10, 7, z), color, false, true, 2.2, 6);
    shape(0.3, "#fff");
    say(s, t, 0, "Tap a sketch's shape, then Copy to Plane.");
    const on = h.tap(0.06, 0.26, [0, -7, 0.3]);
    say(s, t, 0.32, "Drag the blue arrow to a parallel plane, or type how far.");
    const z = on ? 16 * h.drag(0.42, 0.8, [0, 0, 4], [0, 0, 20]) : 0;
    h.away();
    if (z > 0.3) {
      sheet(s, rect(-15, -11, 15, 11, z), false, 0.25);
      shape(z + 0.1, ADD);
    }
  },
  scale: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap the body.");
    const on = h.tap(0.05, 0.22, [0, 0, 8]);
    say(s, t, 0.28, "Drag a handle to resize. Type a number while dragging (2 = twice as big).");
    const k = lerp(1, 1.7, h.drag(0.4, 0.8, [7, -6, 8], [12, -10.5, 13.6]));
    h.away();
    const b0: V[] = rect(-7, -6, 7, 6, 0);
    if (k > 1.02) {
      s.path(b0, "#fff", true, true);
      s.path(b0.map((q) => add(q, [0, 0, 8])), "#fff", true, true);
      for (const q of b0) s.line(q, add(q, [0, 0, 8]), "#fff", true);
    }
    s.box([-7 * k, -6 * k, 0], [7 * k, 6 * k, 8 * k], k > 1.02 ? ADD : on ? PICK : GREY, { alpha: k > 1.02 ? 0.85 : 1, layer: -1 });
  },
  // ---- Construct > Plane
  offset: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap a face or plane to start the new plane from.");
    const on = h.tap(0.06, 0.26, [0, 0, 10]);
    say(s, t, 0.32, "Drag the arrow or type how far away the new plane goes.");
    const z = lerp(10.1, 22, h.drag(0.42, 0.8, [0, 0, 16], [0, 0, 28]));
    h.away();
    s.box([-12, -9, 0], [12, 9, 10], GREY);
    if (on && z < 10.3) lit(s, rect(-12, -9, 12, 9, 10.02));
    if (on) sheet(s, rect(-17, -13, 17, 13, z), true, 0.4);
  },
  mid: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    s.box([-14, -9, 0], [14, 9, 12], GREY);
    say(s, t, 0, "Tap two facing faces or planes...");
    const a1 = h.tap(0.06, 0.24, [14, 0, 6]);
    const a2 = h.tap(0.34, 0.52, [-14, -9, 12]);
    if (a1 && !a2) lit(s, [[14.02, -9, 0], [14.02, 9, 0], [14.02, 9, 12], [14.02, -9, 12]]);
    say(s, t, 0.56, "...the new plane goes halfway between them.");
    h.away(0.6);
    if (a2) sheet(s, [[0, -13, -3], [0, 13, -3], [0, 13, 17 * span(t, 0.56, 0.78)], [0, -13, 17 * span(t, 0.56, 0.78)]], true);
  },
  "3pt": (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    s.box([-14, -9, 0], [14, 9, 12], GREY);
    const pts: V[] = [[14, -9, 12], [-14, -9, 12], [14, 9, 0]];
    say(s, t, 0, "Tap three points: the plane goes through all three.");
    const got = [h.tap(0.06, 0.2, pts[0]), h.tap(0.28, 0.42, pts[1]), h.tap(0.5, 0.64, pts[2])];
    h.away(0.7);
    pts.forEach((p, i) => got[i] && spot(s, p));
    if (got[2]) sheet(s, [[18, -12, 15], [-18, -12, 15], [-18, 12, -3], [18, 12, -3]], true, 0.4 * span(t, 0.66, 0.8));
  },
  curve: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    s.box([-14, -9, 0], [14, 9, 10], GREY);
    say(s, t, 0, "Tap a line or edge where the plane should cross it, square to it.");
    const on = h.tap(0.08, 0.34, [4, -9, 10]);
    h.away(0.5);
    if (on) {
      s.line([-14, -9, 10.05], [14, -9, 10.05], PICK, false, 3);
      spot(s, [4, -9, 10.1]);
      const k = span(t, 0.36, 0.62);
      sheet(s, [[4, -9 - 8 * k, 10 - 12 * k], [4, -9 + 16 * k, 10 - 12 * k], [4, -9 + 16 * k, 10 + 10 * k], [4, -9 - 8 * k, 10 + 10 * k]], true);
    }
  },
  angle: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    s.box([-14, -9, 0], [14, 9, 10], GREY);
    say(s, t, 0, "Tap a straight edge, then the face to measure the angle from...");
    const a1 = h.tap(0.06, 0.22, [0, -9, 10]);
    const a2 = h.tap(0.3, 0.46, [4, 2, 10]);
    if (a1) s.line([-14, -9, 10.05], [14, -9, 10.05], PICK, false, 3);
    say(s, t, 0.5, "...then type the angle.");
    h.away(0.52);
    if (a2) {
      const a = (50 * span(t, 0.54, 0.84) * Math.PI) / 180;
      sheet(s, [[-16, -9, 10], [16, -9, 10], [16, -9 + 20 * Math.cos(a), 10 + 20 * Math.sin(a)], [-16, -9 + 20 * Math.cos(a), 10 + 20 * Math.sin(a)]], true);
      s.text([0, -4, 16], `${Math.round((a * 180) / Math.PI)}°`);
    }
  },
  parallel: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    s.box([-14, -9, 0], [14, 9, 8], GREY);
    s.box([4, -4, 8], [12, 4, 18], GREY);
    say(s, t, 0, "Tap a face or plane to copy its direction...");
    const a1 = h.tap(0.06, 0.24, [-6, 0, 8]);
    if (a1 && t < 0.4) lit(s, rect(-14, -9, 4, 9, 8.02));
    say(s, t, 0.3, "...then the point the new plane goes through.");
    const a2 = h.tap(0.36, 0.54, [12, -4, 18]);
    h.away(0.6);
    if (a2) {
      spot(s, [12, -4, 18.1]);
      sheet(s, rect(-17, -12, 17, 12, 18), true, 0.4 * span(t, 0.56, 0.72));
    }
  },
  // ---- Construct > Axis
  axisFace: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    s.box([-13, -9, 0], [13, 9, 10], GREY);
    say(s, t, 0, "Tap a flat face: the axis stands square to it, through its middle.");
    const on = h.tap(0.08, 0.34, [0, 0, 10]);
    h.away(0.5);
    if (on) {
      lit(s, rect(-13, -9, 13, 9, 10.02));
      const k = span(t, 0.38, 0.66);
      s.line([0, 0, 10 - 13 * k], [0, 0, 10 + 16 * k], BLUE, true, 2.6, 6);
    }
  },
  axisEdge: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    s.box([-13, -9, 0], [13, 9, 10], GREY);
    say(s, t, 0, "Tap a straight edge: the axis runs along it.");
    const on = h.tap(0.08, 0.34, [0, -9, 10]);
    h.away(0.5);
    if (on) {
      const k = span(t, 0.38, 0.66);
      s.line([-13 - 9 * k, -9, 10.05], [13 + 9 * k, -9, 10.05], k > 0.05 ? BLUE : PICK, k > 0.05, 2.8, 6);
    }
  },
  axisRound: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap a round face - a cylinder or a cone: the axis is its centre line.");
    const on = h.tap(0.08, 0.34, turn([8, 0, 9], -40));
    h.away(0.5);
    s.cyl([0, 0], 8, 0, 16, on && t < 0.5 ? PICK : GREY);
    if (on) {
      const k = span(t, 0.38, 0.66);
      s.line([0, 0, 8 - 18 * k], [0, 0, 8 + 20 * k], BLUE, true, 2.6, 6);
    }
  },
  axis2pt: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    s.box([-14, -9, 0], [14, 9, 10], GREY);
    say(s, t, 0, "Tap two points: the axis goes through both.");
    const a1 = h.tap(0.08, 0.28, [-14, -9, 10]);
    const a2 = h.tap(0.38, 0.58, [14, 9, 10]);
    h.away(0.62);
    if (a1) spot(s, [-14, -9, 10.1]);
    if (a2) spot(s, [14, 9, 10.1]);
    const k = a2 ? span(t, 0.6, 0.82) : 0;
    if (k > 0) s.line([-14 - 8 * k, -9 - 5.1 * k, 10], [14 + 8 * k, 9 + 5.1 * k, 10], BLUE, true, 2.6, 6);
  },
  filletUneven: (t, s) => {
    // Asymmetric: the round leaves the top face one distance from the edge and the side another. Flip sides swaps them.
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Asymmetric: a distance of its own along each face...");
    say(s, t, 0.45, "...a flat round or a steep one. Flip sides swaps the two.");
    const picked = h.tap(0.04, 0.16, [15, 0, 16]);
    const k = picked ? span(t, 0.2, 0.5) : 0;
    const flip = t > 0.74;
    h.tap(0.68, 0.76, [-6, 14, 2]);
    h.away(0.84);
    const [a, b] = [lerp(5, 14, k), 5];
    const [top, side] = flip ? [b, a] : [a, b];
    const arc: [number, number][] = [];
    for (let i = 0; i <= 12; i++) {
      const w = ((i / 12) * Math.PI) / 2;
      arc.push([30 - top + top * Math.sin(w), 16 - side + side * Math.cos(w)]);
    }
    const prof: [number, number][] = picked ? [[0, 0], [30, 0], ...arc.reverse(), [0, 16]] : [[0, 0], [30, 0], [30, 16], [0, 16]];
    s.prism(prof.map(([x, z]) => [x - 15, -14, z] as V), [0, 28, 0], GREY);
    if (!picked) return;
    s.text([15 - top / 2, 0, 23], `${top.toFixed(1)}`, flip ? GREY : ADD);
    s.text([22, 6, 16 - side / 2], `${side.toFixed(1)}`, flip ? ADD : GREY);
  },
  chamferAngle: (t, s) => {
    // Distance and angle: one leg the distance along the first face, the bevel leaning at the angle from it -
    // the other leg follows (distance·tan angle on a square corner). Flip sides swaps the faces.
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Distance and angle: the distance runs along the first face...");
    say(s, t, 0.4, "...the bevel leans at the angle from it. Flip sides puts the distance on the other face.");
    const picked = h.tap(0.04, 0.16, [15, 0, 16]);
    const k = picked ? span(t, 0.2, 0.62) : 0;
    const ang = picked ? lerp(45, 30, k) : 45;
    const flip = t > 0.74;
    h.tap(0.68, 0.76, [-6, 14, 2]);
    h.away(0.84);
    const d = picked ? 7 : 0;
    const e = d * Math.tan((ang * Math.PI) / 180);
    // (The leg on the top face, the leg down the side: swapped once flipped.)
    const [top, side] = flip ? [e, d] : [d, e];
    const prof: [number, number][] = d ? [[0, 0], [30, 0], [30, 16 - side], [30 - top, 16], [0, 16]] : [[0, 0], [30, 0], [30, 16], [0, 16]];
    s.prism(prof.map(([x, z]) => [x - 15, -14, z] as V), [0, 28, 0], GREY);
    if (!d) return;
    s.line([15 - top, -14.2, 16], [15, -14.2, 16 - side], PICK, false, 3);
    s.text([15 - top / 2, 0, 23], `${(flip ? e : d).toFixed(1)}`, flip ? GREY : ADD);
    s.text([22, 6, 16 - side / 2], `${(flip ? d : e).toFixed(1)}`, flip ? ADD : GREY);
    s.text([-15, -14, 24], `${Math.round(ang)}°`, ADD);
  },
  infill: (t, s) => {
    // The part cut open: a skin all round, the hollow inside crossed by a honeycomb - then a gyroid's waves.
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Infill: tap the part - it is made hollow inside a skin...");
    say(s, t, 0.36, "...the hollow crossed by a honeycomb, a grid or a gyroid. Lighter, and it goes into the STL and 3MF.");
    const picked = h.tap(0.04, 0.16, [0, 0, 16]);
    h.tap(0.62, 0.7, [-30, 0, 4]);
    h.away(0.76);
    const open = picked ? span(t, 0.18, 0.34) : 0;
    const gyroid = t > 0.66;
    const [W, D, H, k] = [18, 12, 16, 1.6];
    // The lower half, cut at mid height; the top half lifting off and fading.
    const z = H / 2;
    s.box([-W, -D, 0], [W, D, z], GREY);
    if (open < 1) s.box([-W, -D, z + open * 10], [W, D, H + open * 10], picked ? PICK : GREY, { alpha: 1 - open });
    if (!open) return;
    // The cut face: the hollow dark, inside a skin k thick; the lattice's walls on it.
    s.face([[-W + k, -D + k, z + 0.02], [W - k, -D + k, z + 0.02], [W - k, D - k, z + 0.02], [-W + k, D - k, z + 0.02]], "#20242c", { flat: true, layer: 6 });
    const inner = (p: V2): boolean => Math.abs(p[0]) < W - k && Math.abs(p[1]) < D - k;
    const zz = z + 0.05;
    if (!gyroid) {
      const c = 6;
      const dy = (c * Math.sqrt(3)) / 2;
      for (let r = -3; r <= 3; r++)
        for (let q = -4; q <= 4; q++) {
          const cx = q * c + ((r & 1) * c) / 2;
          const cy = r * dy;
          const pts: V[] = [];
          for (let i = 0; i <= 6; i++) {
            const a = (Math.PI / 3) * i + Math.PI / 6;
            const p: V2 = [cx + (c / Math.sqrt(3)) * Math.cos(a), cy + (c / Math.sqrt(3)) * Math.sin(a)];
            if (inner(p)) pts.push([p[0], p[1], zz]);
            else if (pts.length > 1) (s.path(pts, ADD, false, false, 2.2, 7), pts.splice(0));
            else pts.splice(0);
          }
          if (pts.length > 1) s.path(pts, ADD, false, false, 2.2, 7);
        }
    } else {
      for (let r = -4; r <= 4; r++) {
        const pts: V[] = [];
        for (let x = -W + k; x <= W - k; x += 0.5) {
          const y = r * 3 + 1.1 * Math.sin(x * 0.7 + r);
          if (Math.abs(y) < D - k) pts.push([x, y, zz]);
        }
        if (pts.length > 1) s.path(pts, ADD, false, false, 2.2, 7);
      }
    }
    s.text([0, 0, H + 6], gyroid ? "gyroid  38 %" : "honeycomb  31 %", ADD);
  },
  boxJoint: (t, s) => {
    // Two plates overlapping at a corner; the overlap cut into fingers taken in turn by each; pulled apart to show them.
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap two plates that overlap at the corner...");
    say(s, t, 0.4, "...the overlap is cut into fingers, taken in turn by each. Dovetails lean, so it comes apart one way only.");
    const a = h.tap(0.04, 0.16, [12.5, 8, 12]);
    const b = h.tap(0.2, 0.32, [-8, -7.5, 12]);
    h.away(0.4);
    const cut = b ? span(t, 0.38, 0.5) : 0;
    const e = b ? 7 * ease(span(t, 0.56, 0.8)) : 0;
    const n = 5;
    const H = 15;
    const sl = H / n;
    const dove = t > 0.86;
    // Plate A runs off along +y (moved +y when pulled apart), plate B along +x.
    s.moved((p) => add(p, [0, e, 0]), () => s.box([10, -5, 0], [15, 15, H], a ? PICK : GREY));
    s.moved((p) => add(p, [-e, 0, 0]), () => s.box([-15, -10, 0], [10, -5, H], b ? "#7f9ccc" : "#8f96a3"));
    if (!cut) {
      s.box([10, -10, 0], [15, -5, H], CUT, { alpha: 0.55 });
      return;
    }
    for (let i = 0; i < n; i++) {
      const mine = i % 2 === 0;
      const z0 = i * sl;
      const go: V = mine ? [0, e, 0] : [-e, 0, 0];
      const lean = dove ? 0.9 : 0;
      s.moved(
        (p) => add(p, go),
        () => s.prism([[10, -10, z0 - (mine ? 0 : lean)], [10, -10, z0 + sl + (mine ? 0 : lean)], [10, -5, z0 + sl + (mine ? lean : 0)], [10, -5, z0 - (mine ? lean : 0)]].map((q) => q as V), [5, 0, 0], mine ? (a ? PICK : GREY) : "#7f9ccc", { alpha: cut }),
      );
    }
  },
  livingHinge: (t, s) => {
    // A flat plate: rows of staggered slots cut across its middle, then it bends there.
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Living Hinge: tap the plate's flat face...");
    say(s, t, 0.3, "...rows of slots, each row offset from the next, are cut across its middle...");
    say(s, t, 0.66, "...and the plate bends there. Band width, slot length, bridge, row spacing, cut width.");
    const picked = h.tap(0.04, 0.16, [0, 0, 2]);
    h.away(0.24);
    const rows = picked ? Math.floor(9 * span(t, 0.28, 0.6)) : 0;
    const th = ((picked ? ease(span(t, 0.66, 0.92)) : 0) * Math.PI) / 2.2;
    const [B, W, T] = [7, 15, 2];
    // Along the plate: flat to -B, then an arc of length 2B turning by th, then flat again.
    const R = th > 1e-3 ? (2 * B) / th : Infinity;
    const at = (d: number): { p: [number, number]; a: number } => {
      if (d <= -B) return { p: [d, 0], a: 0 };
      const sArc = Math.min(d + B, 2 * B);
      const a = R === Infinity ? 0 : sArc / R;
      const base: [number, number] = R === Infinity ? [-B + sArc, 0] : [-B + R * Math.sin(a), R * (1 - Math.cos(a))];
      const rest = d + B - sArc;
      return { p: [base[0] + rest * Math.cos(a), base[1] + rest * Math.sin(a)], a };
    };
    const P = (d: number, y: number, up = 0): V => {
      const { p, a } = at(d);
      return [p[0] - up * Math.sin(a), y, p[1] + up * Math.cos(a)];
    };
    const piece = (d0: number, d1: number, c: string) => {
      const m = (d0 + d1) / 2;
      const a = at(m).a;
      s.prism([P(d0, -W, 0), P(d1, -W, 0), P(d1, W, 0), P(d0, W, 0)], [-T * Math.sin(a), 0, T * Math.cos(a)], c);
    };
    const col = picked && !rows ? PICK : GREY;
    piece(-30, -B, col);
    for (let i = 0; i < 7; i++) piece(-B + (i * 2 * B) / 7, -B + ((i + 1) * 2 * B) / 7, col);
    piece(B, 24, col);
    // The slots: rows across the band (along y), every other row offset half a step.
    for (let r = 0; r < rows; r++) {
      const d = -B + 0.8 + r * 1.55;
      const off = r % 2 ? 4 : 0;
      for (let y = -W + 2 + off; y < W - 2; y += 8) s.line(P(d, Math.max(-W + 2, y), T + 0.05), P(d, Math.min(W - 2, y + 6), T + 0.05), DARK, false, 2.2);
    }
  },
  fitting: (t, s) => {
    // An elbow sweeps up and round its bend, a pipe slides into its socket; then a tee, then a reducer.
    ground(s);
    say(s, t, 0, "Pipe Fitting: the pipe's size and wall - an elbow at any angle round its bend...");
    say(s, t, 0.42, "...a tee, its branch the same size or smaller...");
    say(s, t, 0.7, "...or a reducer. Butt ends, or sockets the pipe slides into.");
    const ringAt = (c: V, d: V, r: number, col: string, w = 2) => {
      // A circle square to d round c.
      const a = Math.abs(d[2]) > 0.9 ? ([1, 0, 0] as V) : ([0, 0, 1] as V);
      const u = unit(cross(d, a));
      const v = cross(d, u);
      const pts: V[] = [];
      for (let i = 0; i < 28; i++) {
        const q = (i / 28) * 2 * Math.PI;
        pts.push(add(c, add(mul(u, r * Math.cos(q)), mul(v, r * Math.sin(q)))));
      }
      s.path(pts, col, false, true, w, 7);
    };
    const tube = (axis: (k: number) => [V, V], r: number, upTo: number, col: string, n = 18) => {
      const left: V[] = [];
      const right: V[] = [];
      for (let i = 0; i <= n; i++) {
        const k = (i / n) * upTo;
        const [c, d] = axis(k);
        if (i % 3 === 0 || i === n) ringAt(c, d, r, col, i === 0 || i === n ? 2.4 : 1.2);
        const side = unit(cross(d, [0, 1, 0]));
        left.push(add(c, mul(side, r)));
        right.push(add(c, mul(side, -r)));
      }
      s.path(left, col, false, false, 2, 7);
      s.path(right, col, false, false, 2, 7);
    };
    if (t < 0.42) {
      const grow = ease(span(t, 0.03, 0.25));
      const [L, B, r] = [6, 12, 5];
      // Up the first straight, round a quarter bend, along the second: k from 0 to 1 over the whole axis.
      const total = 2 * L + (B * Math.PI) / 2;
      const axis = (k: number): [V, V] => {
        const d = k * total;
        if (d <= L) return [[0, 0, d], [0, 0, 1]];
        if (d <= L + (B * Math.PI) / 2) {
          const a = (d - L) / B;
          return [[B - B * Math.cos(a), 0, L + B * Math.sin(a)], [Math.sin(a), 0, Math.cos(a)]];
        }
        const e = d - L - (B * Math.PI) / 2;
        return [[B + e, 0, L + B], [1, 0, 0]];
      };
      tube(axis, r, Math.max(grow, 0.02), grow < 1 ? ADD : GREY, 30);
      const slide = ease(span(t, 0.28, 0.38));
      if (slide > 0) {
        // The pipe slides into the far socket.
        const x0 = B + L + 22 - 18 * slide;
        tube((k) => [[x0 + k * 16, 0, L + B], [1, 0, 0]], r - 0.8, 1, BLUE, 6);
      }
    } else if (t < 0.7) {
      const grow = ease(span(t, 0.45, 0.6));
      tube((k) => [[0, 0, k * 26], [0, 0, 1]], 5, 1, grow < 1 ? ADD : GREY, 12);
      if (grow > 0) tube((k) => [[k * 13, 0, 13], [1, 0, 0]], 4, grow, ADD, 9);
    } else {
      const grow = ease(span(t, 0.73, 0.88));
      const r = (z: number) => (z < 8 ? 6 : z < 16 ? 6 - ((z - 8) / 8) * 2.5 : 3.5);
      const n = 16;
      const left: V[] = [];
      const right: V[] = [];
      for (let i = 0; i <= n; i++) {
        const z = (i / n) * 24 * Math.max(grow, 0.02);
        if (i % 2 === 0 || i === n) ringAt([0, 0, z], [0, 0, 1], r(z), grow < 1 ? ADD : GREY, 1.6);
        left.push([r(z), 0, z]);
        right.push([-r(z), 0, z]);
      }
      s.path(left, grow < 1 ? ADD : GREY, false, false, 2, 7);
      s.path(right, grow < 1 ? ADD : GREY, false, false, 2, 7);
    }
  },
  spring: (t, s) => {
    // A compression spring grows coil by coil and is pressed by a plate, then an extension spring with its loops
    // is pulled, then a torsion spring's leg swings round.
    ground(s);
    say(s, t, 0, "Spring: the coil, the wire and the turns - compression with ground ends...");
    say(s, t, 0.4, "...extension, a loop at each end...");
    say(s, t, 0.7, "...or torsion, a leg each end: its free length and its rate noted.");
    const coil = (cx: number, z0: number, R: number, turns: number, rise: (k: number) => number, col: string, from = 0) => {
      const pts: V[] = [];
      const n = Math.max(2, Math.round(turns * 28));
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        const a = from + k * turns * 2 * Math.PI;
        pts.push([cx + R * Math.cos(a), R * Math.sin(a), z0 + rise(k)]);
      }
      s.path(pts, col, false, false, 4.2, 7);
      return pts;
    };
    if (t < 0.4) {
      const grow = span(t, 0.03, 0.2);
      const press = ease(span(t, 0.24, 0.34)) * (1 - ease(span(t, 0.35, 0.4)));
      const H = 26 - 9 * press;
      coil(0, 0, 8, 6 * ease(grow) + 0.01, (k) => k * H * ease(grow), grow < 1 ? ADD : GREY);
      s.disc([0, 0], 10, 0, DARK, { alpha: 0.35 });
      if (grow >= 1) s.box([-11, -11, H + 0.6], [11, 11, H + 2.4], BLUE, { alpha: 0.85 });
    } else if (t < 0.7) {
      const pull = ease(span(t, 0.5, 0.62));
      const H = 16 + 12 * pull;
      const pts = coil(0, 0, 6, 7, (k) => k * H, ADD);
      // The loops: up from each end of the coil, a ring standing over it.
      const loop = (z: number, up: number) => {
        const r: V[] = [];
        for (let i = 0; i <= 32; i++) {
          const a = (i / 32) * 1.85 * Math.PI;
          r.push([6 * Math.cos(a), 0, z + up * (7 + 6 * Math.sin(a))]);
        }
        s.path([[6, 0, z], [6, 0, z + up * 7]], ADD, false, false, 4.2, 7);
        s.path(r, ADD, false, false, 4.2, 7);
      };
      loop(pts[0][2], -1);
      loop(pts[pts.length - 1][2], 1);
      if (pull > 0 && pull < 1) s.arrow([0, 0, H + 21], [0, 0, H + 26]);
    } else {
      const swing = ease(span(t, 0.8, 0.95));
      const turns = 4.25;
      const pts = coil(0, 0, 7, turns, (k) => k * 8, ADD);
      const a0 = pts[0];
      s.path([[a0[0], a0[1] - 18, a0[2]], a0], ADD, false, false, 4.2, 7);
      const e = pts[pts.length - 1];
      const ang = turns * 2 * Math.PI + swing * 0.9;
      const tip: V = [7 * Math.cos(ang) - 18 * Math.sin(ang), 7 * Math.sin(ang) + 18 * Math.cos(ang), e[2]];
      s.path([[7 * Math.cos(ang), 7 * Math.sin(ang), e[2]], tip], swing > 0 && swing < 1 ? PICK : ADD, false, false, 4.2, 7);
    }
  },
  sprocket: (t, s) => {
    // Two sprockets on the ground plane, the chain's rollers running round both, turning.
    ground(s);
    say(s, t, 0, "Sprocket & Chain: pick the chain size and the teeth...");
    say(s, t, 0.4, "...a second sprocket's teeth and how far apart: the chain round both, and its length in links.");
    const grow = span(t, 0.02, 0.3);
    const two = span(t, 0.38, 0.6);
    const run = t > 0.6 ? (t - 0.6) * 2.4 : 0;
    const [z1, z2, C] = [14, 9, 36];
    const p = 4.6;
    const [r1, r2] = [p / (2 * Math.sin(Math.PI / z1)), p / (2 * Math.sin(Math.PI / z2))];
    const gearAt = (cx: number, r: number, z: number, turn: number, k: number, col: string) => {
      const pts: V[] = [];
      for (let i = 0; i < z * 6; i++) {
        const a = (i / (z * 6)) * 2 * Math.PI + turn;
        const q = i % 6;
        const rr = (q === 0 ? r - 0.9 : q === 3 ? r + 1.1 : r + 0.6) * k;
        pts.push([cx + rr * Math.cos(a), rr * Math.sin(a), 0]);
      }
      s.prism(pts, [0, 0, 2.2], col);
    };
    gearAt(-C / 2, r1, z1, run, ease(grow), grow < 1 ? ADD : GREY);
    if (two > 0) gearAt(C / 2, r2, z2, (run * z1) / z2, ease(two), two < 1 ? ADD : GREY);
    if (two >= 1) {
      // The rollers round both pitch circles, moving along as it turns.
      const b = Math.asin((r1 - r2) / C);
      const up = Math.PI / 2 + b;
      const seg: [number, (u: number) => V][] = [
        [r1 * (2 * Math.PI - 2 * up), (u) => [-C / 2 + r1 * Math.cos(up + u / r1), r1 * Math.sin(up + u / r1), 1.1]],
        [Math.hypot(C, r1 - r2) * Math.cos(b), (u) => { const a: V = [-C / 2 + r1 * Math.cos(-up), r1 * Math.sin(-up), 1.1]; const e: V = [C / 2 + r2 * Math.cos(-up), r2 * Math.sin(-up), 1.1]; const k = u / (Math.hypot(C, r1 - r2) * Math.cos(b)); return [lerp(a[0], e[0], k), lerp(a[1], e[1], k), 1.1] as V; }],
        [r2 * 2 * up, (u) => [C / 2 + r2 * Math.cos(-up + u / r2), r2 * Math.sin(-up + u / r2), 1.1]],
        [Math.hypot(C, r1 - r2) * Math.cos(b), (u) => { const a: V = [C / 2 + r2 * Math.cos(up), r2 * Math.sin(up), 1.1]; const e: V = [-C / 2 + r1 * Math.cos(up), r1 * Math.sin(up), 1.1]; const k = u / (Math.hypot(C, r1 - r2) * Math.cos(b)); return [lerp(a[0], e[0], k), lerp(a[1], e[1], k), 1.1] as V; }],
      ];
      const total = seg.reduce((x, q) => x + q[0], 0);
      const n = 2 * Math.round(total / p / 2);
      const pts: V[] = [];
      for (let i = 0; i < n; i++) {
        let d = (((i * total) / n + run * r1) % total + total) % total;
        for (const [L, f] of seg) {
          if (d <= L) {
            pts.push(f(d));
            break;
          }
          d -= L;
        }
      }
      s.path(pts, "#5c6370", false, true, 7, 7);
      for (const q of pts) s.disc([q[0], q[1]], 0.9, 2.4, "#d0d4da");
      s.text([0, 0, 16], `${n} links`, ADD);
    }
  },
  gearKinds: (t, s) => {
    // Helical (teeth leaning, the mate the other hand), bevel (shafts at 90°, teeth to one apex), worm and wheel.
    ground(s);
    const phase = t < 0.34 ? 0 : t < 0.67 ? 1 : 2;
    say(s, t, 0, "Helical: the teeth lean at the helix angle - quieter; the mating gear leans the other way.");
    say(s, t, 0.34, "Bevel: two gears on shafts at 90°, their teeth running to one point.");
    say(s, t, 0.67, "Worm and wheel: a big reduction (teeth : threads) in one step, at right angles.");
    const spin = t * 6;
    const star = (cx: number, cy: number, r: number, z: number, turn: number, z0: number): V[] => {
      const pts: V[] = [];
      for (let i = 0; i < z * 4; i++) {
        const a = (i / (z * 4)) * 2 * Math.PI + turn;
        const rr = i % 4 === 0 || i % 4 === 1 ? r + 1 : r - 0.9;
        pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a), z0]);
      }
      return pts;
    };
    if (phase === 0) {
      const gear = (cx: number, r: number, z: number, turn: number, lean: number, col: string) => {
        s.prism(star(cx, 0, r, z, turn, 0), [0, 0, 6], col);
        // (The lean: each tooth's line up the face, turned as it rises.)
        for (let i = 0; i < z; i++) {
          const a = (i / z) * 2 * Math.PI + turn + (0.5 / (z * 4)) * 2 * Math.PI;
          s.line([cx + (r + 1.05) * Math.cos(a), (r + 1.05) * Math.sin(a), 0.1], [cx + (r + 1.05) * Math.cos(a + lean), (r + 1.05) * Math.sin(a + lean), 5.9], DARK, false, 1.2);
        }
      };
      gear(-9, 9, 18, spin / 9, 0.25, GREY);
      gear(9.5, 7, 14, -spin / 7 + 0.1, -0.32, ADD);
      s.text([0, 0, 13], "helical", ADD);
      return;
    }
    if (phase === 1) {
      // The first lying flat (a cone of three steps), the second standing, its axis along X.
      const cone = (turn: number, col: string) => {
        for (let k = 0; k < 3; k++) s.prism(star(0, 0, 10 - k * 1.6, 18, turn, k * 1.4), [0, 0, 1.4], col);
      };
      s.moved((p) => [p[0] - 4, p[1], p[2]], () => cone(spin / 10, GREY));
      s.moved((p) => [-4 + 11.5 + -p[2] * 1, p[1], 11 + p[0]], () => cone(-spin / 10 + 0.17, ADD));
      s.text([0, -14, 18], "bevel 90°", ADD);
      return;
    }
    // The wheel lying flat; the worm across it along Y, at its edge, a helix wound round it.
    s.prism(star(-4, 0, 11, 26, spin / 26, 0), [0, 0, 5], GREY);
    const wx = 10.5;
    s.moved((p) => [wx + p[0], p[2] - 12, 2.5 + p[1]], () => s.cyl([0, 0], 2.4, 0, 24, ADD));
    const hel: V[] = [];
    for (let i = 0; i <= 240; i++) {
      const a = (i / 240) * 2 * Math.PI * 8 + spin;
      hel.push([wx + 3.3 * Math.cos(a), -12 + (24 * i) / 240, 2.5 + 3.3 * Math.sin(a)]);
    }
    s.path(hel, ADD, false, false, 2.4, 7);
    s.text([4, 0, 15], "worm 26 : 1", ADD);
  },
  bolt: (t, s) => {
    // A plate with four holes: a bolt goes into one, then "every hole like this one" - a bolt drops into each.
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Bolt & Nut: the thread, the head, the nut and the holes - tap the face the head sits on...");
    say(s, t, 0.5, "...\"In every hole like this one\": the same bolt in each hole of the pattern.");
    s.box([-16, -16, 0], [16, 16, 4], GREY);
    const holes: V2[] = [[10, 10], [-10, 10], [-10, -10], [10, -10]];
    for (const [x, y] of holes) s.disc([x, y], 2, 4.02, DARK, { flat: true });
    const tapped = h.tap(0.06, 0.2, [10, 10, 4]);
    const all = h.tap(0.5, 0.6, [10, 10, 4]);
    h.away(0.66);
    const bolt = (x: number, y: number, drop: number, col: string) => {
      const z = 4 + 14 * (1 - drop);
      s.cyl([x, y], 1.7, z - 10, z, col);
      s.prism(circle([x, y], 3.2, z, 6), [0, 0, 2.4], col);
    };
    if (tapped) bolt(10, 10, ease(span(t, 0.2, 0.36)), all ? GREY : ADD);
    if (all)
      holes.slice(1).forEach(([x, y], i) => {
        const k = ease(span(t, 0.62 + i * 0.08, 0.76 + i * 0.08));
        if (k > 0) bolt(x, y, k, k < 1 ? ADD : GREY);
      });
  },
  cpoint: (t, s) => {
    // A point put on a corner, then one halfway between two corners; then a plane's corner snapping to it.
    ground(s);
    const h = new Hand(s, t);
    s.box([-14, -9, 0], [14, 9, 10], GREY);
    say(s, t, 0, "Construct Point: tap a corner, an edge, a centre - a point that stays there...");
    say(s, t, 0.45, "...or two places: it goes halfway between. Other tools snap to it.");
    const a1 = h.tap(0.08, 0.26, [-14, -9, 10]);
    const b1 = h.tap(0.5, 0.64, [14, -9, 10]);
    const b2 = h.tap(0.68, 0.8, [14, 9, 10]);
    h.away(0.86);
    const dot = (p: V, c = "#ffb454") => s.face(circle([0, 0], 1.3, 0, 12).map((q) => add(p, add(mul(RIGHT, q[0]), mul(UP, q[1])))), c, { flat: true, layer: 8 });
    if (a1) dot([-14, -9, 10.1]);
    if (b1 && !b2) spot(s, [14, -9, 10.1]);
    if (b2) dot([14, 0, 10.1]), s.text([14, 0, 16], "½", ADD);
  },
  axisPlanes: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap two planes or flat faces: the axis goes where they cross.");
    const a1 = h.tap(0.06, 0.26, [10, -6, 8]);
    const a2 = h.tap(0.36, 0.54, [0, -10, 14]);
    h.away(0.6);
    sheet(s, rect(-16, -12, 16, 12, 8), a1, 0.35);
    sheet(s, [[0, -12, 0], [0, 12, 0], [0, 12, 18], [0, -12, 18]], a2, 0.35);
    const k = a2 ? span(t, 0.56, 0.8) : 0;
    if (k > 0) s.line([0, -12 - 5 * k, 8], [0, 12 + 5 * k, 8], BLUE, true, 2.8, 6);
  },
  // ---- Project, two ways
  projs: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    // An L-shaped block: its top face's outline becomes a sketch's lines.
    const L: V[] = [[-14, -10, 0], [14, -10, 0], [14, 0, 0], [0, 0, 0], [0, 10, 0], [-14, 10, 0]];
    s.prism(L, [0, 0, 9], GREY);
    say(s, t, 0, "Tap a face, then Project as Sketch.");
    const on = h.tap(0.08, 0.3, [-6, -4, 9]);
    say(s, t, 0.38, "Its outline in a new sketch on it: lines to draw from, to extrude or to cut with.");
    h.away(0.5);
    const top = L.map((q) => add(q, [0, 0, 9.05]));
    if (on && t < 0.42) s.face(top, PICK, { flat: true, alpha: 0.7, layer: 2, edge: false });
    if (on && t >= 0.42) {
      const n = Math.max(1, Math.ceil(6 * span(t, 0.42, 0.78)));
      for (let i = 0; i < n; i++) s.line(top[i], top[(i + 1) % 6], "#ffffff", false, 2.6, 6);
      s.face(top, "#4d8dff", { flat: true, alpha: 0.35 * span(t, 0.7, 0.84), layer: 2, edge: false });
    }
  },
  proje: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    s.box([-14, -11, 0], [14, 11, 10], GREY);
    s.path(circle([0, 0], 6, 26, 24), "#fff", false, true, 2);
    say(s, t, 0, "Tap the body to draw the sketch onto.");
    const on = h.tap(0.08, 0.32, [9, -6, 10]);
    say(s, t, 0.4, "The sketch is drawn onto the faces seen from it: they are split along it.");
    const z = on ? lerp(26, 10.1, span(t, 0.44, 0.7)) : 26;
    h.away(0.5);
    if (z < 25.5 && z > 10.2) {
      s.path(circle([0, 0], 6, z, 24), "#fff", true, true, 1.6);
      for (const a of [0, 120, 240]) s.line(turn([6, 0, 26], a), turn([6, 0, z], a), "#fff", true, 1);
    }
    // (Split: the round part is a face of its own now - lit, with an edge round it.)
    if (z <= 10.2) s.disc([0, 0], 6, 10.03, ADD, { layer: 2, alpha: span(t, 0.7, 0.8) });
  },
  section: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    // A hollow block: its end face tapped - the cut starts there - then the arrow dragged in, and the inside shows.
    say(s, t, 0, "Tap a plane or a flat face to cut the view there, so you can see inside.");
    const on = h.tap(0.06, 0.26, [14, 0, 7]);
    say(s, t, 0.34, "Drag the arrow to move the cut through the model.");
    const k = on ? h.drag(0.46, 0.82, [20, 0, 7], [4, 0, 7]) : 0;
    h.away(0.88);
    const x = lerp(14, -2, k);
    s.box([-14, -10, 0], [x, 10, 14], GREY);
    if (!on) return;
    if (k < 0.03) lit(s, [[14.03, -10, 0], [14.03, 10, 0], [14.03, 10, 14], [14.03, -10, 14]]);
    else {
      // (The cut face: the wall's thickness all round, and the hollow inside it.)
      s.face([[x, -10, 0], [x, 10, 0], [x, 10, 14], [x, -10, 14]], "#bd8496", { flat: true, layer: 1 });
      s.face([[x, -7, 3], [x, 7, 3], [x, 7, 11], [x, -7, 11]], "#3d4048", { flat: true, layer: 1.2 });
    }
    sheet(s, [[x, -15, -2], [x, 15, -2], [x, 15, 20], [x, -15, 20]], false, 0.25);
    if (k < 1) s.arrow([x, 0, 7], [x + 7, 0, 7]);
  },
  measure: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    s.box([-15, -8, 0], [15, 8, 10], GREY);
    say(s, t, 0, "Tap two things: the distance between them is shown.");
    const a1 = h.tap(0.08, 0.3, [-15, -8, 10]);
    const a2 = h.tap(0.42, 0.64, [15, -8, 10]);
    h.away(0.7);
    if (a1) spot(s, [-15, -8, 10.1]);
    if (a2) {
      spot(s, [15, -8, 10.1]);
      s.line([-15, -11, 10], [15, -11, 10], PICK, false, 2.2, 6);
      s.line([-15, -8, 10], [-15, -12.5, 10], PICK, false, 1.4, 6);
      s.line([15, -8, 10], [15, -12.5, 10], PICK, false, 1.4, 6);
      s.text([0, -11, 10], "30 mm", PICK);
    }
  },
  isolate: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap a body, then Isolate: it is shown alone, the others hidden.");
    const on = h.tap(0.08, 0.32, [0, 0, 14]);
    const k = on ? span(t, 0.4, 0.66) : 0;
    h.away(0.5);
    // (The others: gone altogether, not faded.)
    if (k < 0.97) {
      s.box([-20, -6, 0], [-9, 6, 9], GREY, { alpha: 1 - k });
      s.cyl([15, 0], 6, 0, 12, GREY, { alpha: 1 - k });
    }
    s.box([-6, -7, 0], [6, 7, 14], on && k < 0.97 ? PICK : GREY);
  },
  delete: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap what to take away, then Delete.");
    const on = h.tap(0.08, 0.34, [8, -4, 14]);
    const p = on ? span(t, 0.46, 0.8) : 0;
    h.away(0.5);
    s.box([-15, -8, 0], [-2, 8, 12], GREY);
    if (p < 1) s.cyl([8, 0], 7, 0, 14, on ? CUT : GREY, { alpha: 1 - p });
  },
  color: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap a body, then a colour.");
    const on = h.tap(0.06, 0.26, [0, 0, 14]);
    h.away(0.4);
    const hues = ["#e0734f", "#5b9bd5", "#6cc070"];
    s.box([-12, -9, 0], [12, 9, 14], on && t > 0.36 ? hues[Math.min(2, Math.floor((t - 0.36) * 5.5))] : on ? PICK : GREY);
  },
  opacity: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap a body, then how see-through it is.");
    const on = h.tap(0.06, 0.26, [0, -4, 14]);
    h.away(0.4);
    s.cyl([0, 0], 5, 0, 12, "#e0734f");
    s.box([-12, -9, 0], [12, 9, 14], GREY, { alpha: on ? lerp(1, 0.25, span(t, 0.36, 0.8)) : 1, layer: 2 });
  },
  wrap: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap the round face to wrap the sketch round.");
    const on = h.tap(0.08, 0.32, turn([10, 0, 18], -50));
    s.cyl([0, 0], 10, 0, 22, on && t < 0.42 ? PICK : GREY);
    say(s, t, 0.4, "Wrapped round the face, lengths kept, and raised from it.");
    const k = on ? span(t, 0.44, 0.82) : 0;
    h.away(0.5);
    // A band drawn flat beside the bar, laid round it, then raised.
    const n = 14;
    const lift = 1.2 * span(t, 0.82, 0.92);
    const at = (x: number, z: number, out: number): V => {
      const b = turn([10.25 + out, 0, z], -38 + (x / 10.25) * (180 / Math.PI));
      const a = turn([10.25, x, z], -38);
      return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), z];
    };
    for (let i = 0; i < n; i++) {
      const [u, v] = [(i / n - 0.5) * 18, ((i + 1) / n - 0.5) * 18];
      s.face([at(u, 8, lift), at(v, 8, lift), at(v, 14, lift), at(u, 14, lift)], k > 0.97 ? ADD : "#ffffff", { flat: true, edge: false, layer: 2 });
    }
  },
  fillNetwork: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    // Four curves round a gap, one corner lifted: tapped one by one, then the surface between them.
    const c: V[] = [[-13, -10, 4], [13, -10, 4], [13, 10, 14], [-13, 10, 4]];
    say(s, t, 0, "Tap the curves or edges round the surface...");
    const got = [0, 1, 2, 3].map((i) => h.tap(0.05 + i * 0.13, 0.13 + i * 0.13, mid([c[i], c[(i + 1) % 4]])));
    say(s, t, 0.6, "...until they close a loop: a surface fills it.");
    h.away(0.62);
    for (let i = 0; i < 4; i++) s.line(c[i], c[(i + 1) % 4], got[i] ? PICK : "#ffffff", false, got[i] ? 3 : 2, 6);
    const k = got[3] ? span(t, 0.62, 0.82) : 0;
    if (k > 0.02) {
      const n = 6;
      const at = (u: number, v: number): V => [lerp(-13, 13, u), lerp(-10, 10, v), 4 + 10 * u * v];
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) s.face([at(i / n, j / n), at((i + 1) / n, j / n), at((i + 1) / n, (j + 1) / n), at(i / n, (j + 1) / n)], ADD, { flat: true, edge: false, alpha: k });
    }
  },
  fillToPlane: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    // A flat surface leaning over the floor: filled down to the floor, a wedge with every side.
    const top: V[] = [[-14, -10, 8], [14, -10, 16], [14, 10, 16], [-14, 10, 8]];
    say(s, t, 0, "Tap the plane or flat face to fill up to.");
    const on = h.tap(0.08, 0.32, [18, -18, 0]);
    say(s, t, 0.4, "The space between the face and the plane is filled in.");
    const d = on ? span(t, 0.44, 0.8) : 0;
    h.away(0.5);
    if (on && d < 0.05) s.face(rect(-24, -24, 24, 24, 0.1), PICK, { flat: true, alpha: 0.35, layer: -2, edge: false });
    if (d > 0.02) s.prism([[-14, -10, 8], [14, -10, 16], [14, -10, 16 - 16 * d], [-14, -10, 8 - 8 * d]], [0, 20, 0], ADD);
    else s.face(top, "#8f96a3", { flat: true });
  },
  repair: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    // A box with a face missing: open edges in red, the dark inside showing. Mended: the face is back, the body sound.
    say(s, t, 0, "Tap a body that is not closed, then Repair Body.");
    const on = h.tap(0.08, 0.32, [-4, -9, 6]);
    say(s, t, 0.4, "Its gaps are closed without changing its shape: a solid again.");
    const k = on ? span(t, 0.44, 0.74) : 0;
    h.away(0.5);
    s.box([-13, -9, 0], [13, 9, 12], GREY);
    const gap = rect(-13, -9, 13, 9, 12.02);
    if (k < 1) {
      s.face(gap, DARK, { flat: true, layer: 1, alpha: 1 - k });
      s.path(gap, CUT, false, true, 2.6, 6);
    }
    if (k > 0.02) s.face(gap.map((q) => add(q, [0, 0, 0.03])), ADD, { flat: true, layer: 2, alpha: k });
    if (k >= 1) s.text([0, 0, 19], "✓ solid", ADD);
  },
  meshSolid: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    // A plate with a boss, as a mesh file gives it: the boss a ring of flat strips, triangles across the flats.
    // Made a solid: the strips are one round face, the flats whole.
    say(s, t, 0, "Tap a body put in from a mesh file, then Mesh to Solid.");
    const on = h.tap(0.08, 0.3, [-9, -10, 3]);
    say(s, t, 0.38, "Its triangles become true faces: flat parts flat, holes and rounds truly round.");
    const made = on && t > 0.62;
    h.away(0.5);
    s.box([-16, -10, 0], [16, 10, 6], GREY);
    const ring = circle([5, 0], 7, 6, made ? 28 : 10);
    s.prism(ring, [0, 0, 9], made ? ADD : GREY, { round: made });
    if (!made) {
      // The mesh's own triangles: one line across each flat, a fan over the boss's top.
      s.line([-16, -10, 6.02], [-2, 10, 6.02], LINE, false, 1, 5);
      s.line([-16, -10, 0], [16, -10, 6], LINE, false, 1, 5);
      for (let i = 2; i < ring.length - 1; i++) s.line(add(ring[0], [0, 0, 9.02]), add(ring[i], [0, 0, 9.02]), LINE, false, 1, 5);
    } else s.text([5, 0, 21], "✓ solid", ADD);
  },
  replace: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap a face...");
    const a1 = h.tap(0.05, 0.22, [0, 0, 10]);
    say(s, t, 0.28, "...then the face or plane it should move onto.");
    const a2 = h.tap(0.34, 0.52, [10, -10, 17.8]);
    const k = a2 ? span(t, 0.56, 0.84) : 0;
    h.away();
    s.prism([[-14, -9, 0], [14, -9, 0], [14, -9, 10 + 8 * k], [-14, -9, 10]], [0, 18, 0], GREY);
    if (a1 && !a2) lit(s, rect(-14, -9, 14, 9, 10.02));
    sheet(s, [[-18, -12, 10], [18, -12, 20], [18, 12, 20], [-18, 12, 10]], a2, 0.3);
  },
  connect: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    // Two posts, a face of each picked: a smooth bridge grows from one to the other and bows upward.
    say(s, t, 0, "Tap a face on each of two bodies.");
    const a1 = h.tap(0.05, 0.22, [-9, 0, 9]);
    const a2 = h.tap(0.3, 0.46, [9, 0, 9]);
    say(s, t, 0.5, "A smooth bridge joins them. Bend: how far it bows out.");
    const k = a2 ? span(t, 0.54, 0.76) : 0;
    const bow = a2 ? 7 * span(t, 0.76, 0.9) : 0;
    h.away(0.56);
    s.box([-19, -6, 0], [-9, 6, 14], GREY);
    s.box([9, -6, 0], [19, 6, 14], GREY);
    if (a1 && k < 0.02) lit(s, [[-8.98, -5, 5], [-8.98, 5, 5], [-8.98, 5, 13], [-8.98, -5, 13]]);
    if (a2 && k < 0.02) lit(s, [[8.98, -5, 5], [8.98, 5, 5], [8.98, 5, 13], [8.98, -5, 13]]);
    if (k > 0.02) {
      const n = 12;
      const upTo = Math.max(1, Math.round(n * k));
      const zc = (u: number) => 9 + bow * Math.sin(u * Math.PI);
      for (let i = 0; i < upTo; i++) {
        const [u, v] = [i / n, (i + 1) / n];
        const [x0, x1] = [lerp(-9, 9, u), lerp(-9, 9, v)];
        // (Top, front and - under the bow - the bottom: a strip of the bridge.)
        s.face([[x0, -5, zc(u) + 4], [x1, -5, zc(v) + 4], [x1, 5, zc(v) + 4], [x0, 5, zc(u) + 4]], ADD, { edge: false });
        s.face([[x0, -5, zc(u) - 4], [x1, -5, zc(v) - 4], [x1, -5, zc(v) + 4], [x0, -5, zc(u) + 4]], ADD, { edge: false });
      }
    }
  },
  // ---- Freeform
  "ff-box": freeform("box"),
  "ff-sphere": freeform("sphere"),
  "ff-cylinder": freeform("cylinder"),
  "ff-torus": freeform("torus"),
  editFreeform: freeform("box"),
  "ff-plane": (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    // A flat sheet with a net of points: one of them dragged up, the sheet swelling smoothly round it.
    say(s, t, 0, "Tap a plane or a flat face to put the surface on.");
    const on = h.tap(0.05, 0.22, [8, -8, 0]);
    say(s, t, 0.28, "Drag its points to shape it. A Thickness makes it a solid.");
    const k = on ? h.drag(0.44, 0.8, [0, 0, 4], [0, 0, 16]) : 0;
    h.away();
    if (!on) return;
    const n = 10;
    const at = (i: number, j: number): V => {
      const [x, y] = [lerp(-16, 16, i / n), lerp(-12, 12, j / n)];
      return [x, y, 4 + 12 * k * Math.exp(-(x * x + y * y) / 90)];
    };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) s.face([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], ADD, { flat: true, edge: false });
    for (let i = 0; i <= n; i += 5) {
      s.path(Array.from({ length: n + 1 }, (_, j) => add(at(i, j), [0, 0, 0.1])), "#ffffff", false, false, 1, 6);
      s.path(Array.from({ length: n + 1 }, (_, j) => add(at(j, i), [0, 0, 0.1])), "#ffffff", false, false, 1, 6);
    }
    spot(s, add(at(5, 5), [0, 0, 0.2]));
  },
  faceFreeform: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap a flat face of a body.");
    const on = h.tap(0.06, 0.26, [0, 0, 10]);
    say(s, t, 0.32, "It becomes a smooth face to shape: drag its points. Its edges stay put.");
    const k = on ? h.drag(0.44, 0.8, [0, 0, 12], [0, 0, 20]) : 0;
    h.away();
    s.box([-14, -10, 0], [14, 10, 10], GREY);
    if (!on) return;
    const n = 8;
    const at = (i: number, j: number): V => {
      const [u, v] = [i / n, j / n];
      return [lerp(-14, 14, u), lerp(-10, 10, v), 10.03 + 8 * k * Math.sin(u * Math.PI) * Math.sin(v * Math.PI)];
    };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) s.face([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], k > 0.02 ? ADD : PICK, { flat: true, edge: false, layer: 2 });
  },
  // ---- More > Insert
  image: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Pick a picture, then tap the plane it lies on.");
    const on = h.tap(0.08, 0.3, [6, -6, 0]);
    say(s, t, 0.38, "Drag the arrows to place it. Draw over it to trace.");
    h.away(0.5);
    if (on) {
      const k = span(t, 0.32, 0.5);
      const p = rect(-14 * k, -10 * k, 14 * k, 10 * k, 0.3);
      s.face(p, "#dfe6f2", { flat: true, layer: -1 });
      // (A picture of a picture: a sun and a hill.)
      if (k > 0.9) {
        s.face([[-14, -10, 0.4], [-2, 2, 0.4], [6, -4, 0.4], [14, -10, 0.4]], "#6cc070", { flat: true, layer: 0, edge: false });
        s.disc([7, 5], 2.6, 0.4, "#f2cc5c", { layer: 0 });
        const tr = span(t, 0.6, 0.86);
        if (tr > 0) s.path([[-14, -10, 0.6] as V, [-2, 2, 0.6] as V, [6, -4, 0.6] as V, [14, -10, 0.6] as V].slice(0, Math.max(2, Math.round(1 + 3 * tr))), "#ffffff", false, false, 2.2, 6);
      }
    }
  },
  file: (t, s) => {
    ground(s);
    say(s, t, 0, "Pick a file: STEP, STL, 3MF, OBJ and more.");
    say(s, t, 0.4, "Its parts come in as bodies, ready to work on.");
    // A file's card comes down; the part it holds stands where it lands.
    const k = span(t, 0.1, 0.44);
    const z = lerp(34, 14, k);
    if (t < 0.5) {
      s.face([[-7, 0, z], [7, 0, z], [7, 0, z + 14], [-7, 0, z + 14]], "#dfe6f2", { flat: true, layer: 4, alpha: 1 - span(t, 0.42, 0.5) });
      s.text([0, 0, z + 7], ".step", "#2b2e35");
    }
    const up = span(t, 0.44, 0.74);
    if (up > 0.02) {
      s.box([-12, -8, 0], [12, 8, 6 * up], ADD);
      s.cyl([0, 0], 5, 6 * up, 15 * up, ADD);
    }
  },
  insertProject: (t, s) => {
    ground(s);
    say(s, t, 0, "Pick another project: a .super file.");
    say(s, t, 0.4, "Its parts come into this one, beside what is here.");
    s.box([-20, -7, 0], [-6, 7, 10], GREY);
    const k = span(t, 0.1, 0.44);
    const z = lerp(34, 14, k);
    if (t < 0.5) {
      s.face([[5, 0, z], [19, 0, z], [19, 0, z + 14], [5, 0, z + 14]], "#dfe6f2", { flat: true, layer: 4, alpha: 1 - span(t, 0.42, 0.5) });
      s.text([12, 0, z + 7], ".super", "#2b2e35");
    }
    const up = span(t, 0.44, 0.74);
    if (up > 0.02) s.cyl([12, 0], 7, 0, 14 * up, ADD);
  },
  refImage: (t, s) => {
    ground(s);
    say(s, t, 0, "Pick a picture: it stays on the screen, beside the model.");
    say(s, t, 0.45, "Something to look at while you model - it does not turn with the view.");
    // The model turns; the picture, pinned to the screen's corner, does not.
    const a = 70 * span(t, 0.45, 0.85);
    s.moved((q) => turn(q, a), () => s.box([-10, -7, 0], [10, 7, 10], GREY));
    const k = span(t, 0.1, 0.36);
    if (k > 0) {
      const o = add(mul(RIGHT, 13), mul(UP, 22));
      const q = (x: number, y: number): V => add(o, add(mul(RIGHT, x), mul(UP, y)));
      s.face([q(0, 0), q(14 * k, 0), q(14 * k, 10 * k), q(0, 10 * k)], "#dfe6f2", { flat: true, layer: 7 });
      if (k > 0.9) s.face([q(1, 1), q(6, 6), q(9, 3), q(13, 1)], "#6cc070", { flat: true, layer: 8, edge: false });
    }
  },
  browser: (t, s) => {
    ground(s);
    say(s, t, 0, "A web page in a window beside the model.");
    say(s, t, 0.45, "A how-to video or a part's data sheet, open while you work.");
    s.box([-20, -5, 0], [-11, 5, 7], GREY);
    const k = span(t, 0.1, 0.4);
    if (k > 0) {
      const o = add(mul(RIGHT, -6), mul(UP, 3));
      const q = (x: number, y: number): V => add(o, add(mul(RIGHT, x), mul(UP, y)));
      s.face([q(0, 0), q(30 * k, 0), q(30 * k, 23 * k), q(0, 23 * k)], "#f4f6fa", { flat: true, layer: 7 });
      if (k > 0.9) {
        // The window's bar, and in the page a video player: a dark screen, a play mark, the line of how far it has
        // played - and, inside the screen's corner, a red LIVE mark with a blinking dot. (A plain player: no site's
        // own mark.)
        s.face([q(0, 20), q(30, 20), q(30, 23), q(0, 23)], "#c9d0dc", { flat: true, layer: 8 });
        s.face([q(2, 4), q(28, 4), q(28, 18.5), q(2, 18.5)], "#22252b", { flat: true, layer: 8 });
        s.face([q(15, 5.8), q(20.5, 8.8), q(15, 11.8)], "#ffffff", { flat: true, layer: 9, edge: false });
        s.line(q(2, 2), q(28, 2), "#9aa3b2", false, 1.6, 9);
        s.line(q(2, 2), q(2 + 26 * span(t, 0.45, 0.95), 2), "#2f7bff", false, 2.4, 9.5);
        s.text(q(10.4, 14.9), `${Math.floor(t * 12) % 2 ? "●" : "○"} LIVE`, "#ffffff", "#e5383b");
      }
    }
  },
  // ---- BIM, Variables, Print / Share
  bimMaterials: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap a body, then its material.");
    const on = h.tap(0.08, 0.3, [0, 0, 12]);
    say(s, t, 0.38, "The material gives it its look and its mass.");
    h.away(0.42);
    const k = on ? span(t, 0.36, 0.56) : 0;
    s.box([-12, -9, 0], [12, 9, 12], k > 0.5 ? "#c9a24a" : on ? PICK : GREY);
    if (k >= 1) s.text([0, 0, 18], "Brass · 22 g", "#f2cc5c");
  },
  bimSheet: (t, s) => {
    ground(s);
    say(s, t, 0, "The parts list: every body, its material and its mass.");
    s.box([-19, -5, 0], [-9, 5, 8], GREY);
    s.cyl([-14, 0], 3, 8, 13, GREY);
    const k = span(t, 0.1, 0.4);
    if (k > 0) {
      const o = add(mul(RIGHT, 0), mul(UP, 3));
      const q = (x: number, y: number): V => add(o, add(mul(RIGHT, x), mul(UP, y)));
      s.face([q(0, 0), q(21 * k, 0), q(21 * k, 18 * k), q(0, 18 * k)], "#f4f6fa", { flat: true, layer: 7 });
      if (k > 0.9) for (let i = 0; i < 4; i++) if (span(t, 0.42 + i * 0.1, 0.5 + i * 0.1) > 0.5) s.line(q(2, 14.5 - i * 3.6), q(19, 14.5 - i * 3.6), i ? "#6b7280" : "#1f2937", false, i ? 1.4 : 2.4, 9);
    }
  },
  bimDrawings: (t, s) => {
    ground(s);
    say(s, t, 0, "A drawing sheet: the part's views laid out flat.");
    say(s, t, 0.5, "Add views, sizes and notes, then print it.");
    s.box([-19, -6, 0], [-7, 6, 9], GREY);
    const k = span(t, 0.1, 0.38);
    if (k > 0) {
      const o = add(mul(RIGHT, 1), mul(UP, 2));
      const q = (x: number, y: number): V => add(o, add(mul(RIGHT, x), mul(UP, y)));
      s.face([q(0, 0), q(22 * k, 0), q(22 * k, 17 * k), q(0, 17 * k)], "#f4f6fa", { flat: true, layer: 7 });
      if (k > 0.9) {
        const v = span(t, 0.4, 0.6);
        if (v > 0.3) s.path([q(3, 9), q(11, 9), q(11, 14), q(3, 14)], "#1f2937", false, true, 1.6, 9);
        if (v > 0.8) s.path([q(3, 2.5), q(11, 2.5), q(11, 6.5), q(3, 6.5)], "#1f2937", false, true, 1.6, 9);
        if (span(t, 0.6, 0.8) > 0.5) {
          s.line(q(3, 15.6), q(11, 15.6), "#2563eb", false, 1.2, 9);
          s.text(q(15.5, 15.6), "30", "#93c5fd");
        }
      }
    }
  },
  // 2D design: a dark drafting field under a ribbon of tools; Line picked, its sides drawn as a sketch's are - the
  // length and the angle typed in boxes by the pointer - and closed on the first point; a circle snapped to its
  // middle, the layers' colours; then a window picked and printed black on a white sheet.
  draft2d: (t, s) => {
    const o = add(mul(RIGHT, -39), mul(UP, -21));
    const q = (x: number, y: number): V => add(o, add(mul(RIGHT, 1.5 * x), mul(UP, 1.5 * y)));
    const box = (x0: number, y0: number, x1: number, y1: number, c: string, layer = 9) =>
      s.face([q(x0, y0), q(x1, y0), q(x1, y1), q(x0, y1)], c, { flat: true, layer });
    say(s, t, 0, "Switch to 2D: the tools are on a ribbon. Pick Rectangle and click two corners, as in a sketch.");
    say(s, t, 0.12, "Its width is asked at once - all selected, the number pad open: type, Enter, then the height.");
    say(s, t, 0.36, "Layers keep the colours, linetypes and widths; snaps catch ends and centres.");
    say(s, t, 0.5, "Home tab, Properties: colour, linetype and lineweight, each with a sample - ByLayer, or its own.");
    say(s, t, 0.6, "Properties and Layers are palettes: docked at the right, or dragged off by their title bar to float anywhere.");
    say(s, t, 0.7, "Print: pick a window, a paper and a scale - black, grey or in colour.");
    say(s, t, 0.9, "The pencil on the ribbon arranges the tools: drag one to another place or group. The 3D sketch's tools are here too: rectangles from the centre, tangent arcs and circles, slots, spirals.");
    s.face([q(0, 0), q(52, 0), q(52, 30), q(0, 30)], "#1e2126", { flat: true, layer: 1 });
    // The ribbon: tabs and a row of tools, Line lit while it's in use.
    box(0, 30, 52, 36, "#262a31", 1);
    const lineOn = t > 0.04 && t < 0.3;
    const circleOn = t >= 0.3 && t < 0.5;
    box(1, 31, 6, 35, lineOn ? "#3b82f6" : "#323844");
    box(7, 31, 12, 35, circleOn ? "#3b82f6" : "#323844");
    // Arranging (at the end): each tool outlined, the fourth dragged to the front - the others make room.
    const arr = t >= 0.9;
    const mv = span(t, 0.92, 0.98);
    for (let i = 0; i < 4; i++) {
      const slot = !arr ? i : i === 3 ? 3 - 3 * mv : i + mv;
      const x = 13 + slot * 5.2;
      box(x, 31, x + 4.4, 35, arr && i === 3 && mv < 1 ? "#3b82f6" : "#323844", i === 3 ? 11 : 9);
      if (arr) s.path([q(x, 31), q(x + 4.4, 31), q(x + 4.4, 35), q(x, 35), q(x, 31)], "#9aa4b2", true, false, 0.8, 12);
    }
    if (arr) box(50, 34.6, 51.6, 35.8, "#3b82f6", 12);
    // The Properties panel: colour, linetype, lineweight - each a row with its sample; lit while the centreline's
    // look is set (green, dashed, thin).
    const propsOn = t >= 0.5 && t < 0.62;
    box(34.4, 30.6, 51.4, 35.4, propsOn ? "#1d4ed8" : "#2a2f38");
    for (let i = 0; i < 3; i++) box(35, 31 + i * 1.45, 51, 32.2 + i * 1.45, "#323844", 10);
    box(46, 34.05, 47, 34.85, propsOn ? "#51cf66" : "#f4f6fa", 11);
    s.line(q(44, 33.17), q(49.5, 33.17), "#f4f6fa", propsOn, 1, 11);
    s.line(q(44, 31.6), q(49.5, 31.6), "#f4f6fa", false, propsOn ? 0.8 : 2, 11);
    s.path([q(2, 31.8), q(5, 31.8), q(5, 34.2), q(2, 34.2), q(2, 31.8)], "#f4f6fa", false, false, 1.2, 10);
    s.path(Array.from({ length: 17 }, (_, i) => q(9.5 + 1.4 * Math.cos((i / 16) * Math.PI * 2), 33 + 1.4 * Math.sin((i / 16) * Math.PI * 2))), "#f4f6fa", false, false, 1.1, 10);
    const printing = span(t, 0.72, 0.9);
    const ink = (c: string) => (printing > 0.5 ? "#111827" : c);
    if (printing > 0.5) s.face([q(4, 2), q(48, 2), q(48, 28), q(4, 28)], "#f4f6fa", { flat: true, layer: 2 });
    // The rectangle: two clicks, then its width asked (all selected, the number pad open), Enter, then its height.
    const r = span(t, 0.04, 0.28);
    if (r > 0) {
      const drag = Math.min(1, r / 0.3);
      const wTyped = r > 0.5;
      const hTyped = r > 0.85;
      const w = wTyped ? 36 : 6 + 22 * drag;
      const h = hTyped ? 18 : 4 + 9 * drag;
      // (Drawn at 0.7 so the number pad fits beside it.)
      const W = w * 0.7;
      const H = h * 0.7;
      const rc: [number, number][] = [[5, 7], [5 + W, 7], [5 + W, 7 + H], [5, 7 + H], [5, 7]];
      s.path(rc.map(([x, y]) => q(x, y)), hTyped && r > 0.95 ? ink("#f4f6fa") : "#8ec5ff", r <= 0.95, false, 1.6, 6);
      if (r > 0.3 && r <= 0.95) {
        // The boxes: width by the bottom side, height by the right one; the one asked lit, its value selected.
        const onW = !wTyped;
        const bx = (x: number, y: number, v: string, on: boolean, typed: boolean) => {
          box(x - 3.4, y - 1.3, x + 3.4, y + 1.3, on ? "#1d4ed8" : "#15181d", 11);
          if (on && !typed) box(x - 2.2, y - 0.8, x + 2.2, y + 0.8, "#2f6fd6", 12);
          s.text(q(x, y), v, on ? "#ffffff" : "#e9ecef");
        };
        bx(5 + W / 2, 4, wTyped ? "36" : String(Math.round(w)), onW, r > 0.42);
        bx(5 + W + 4.5, 7 + H / 2, hTyped ? "18" : String(Math.round(h)), !onW, r > 0.75);
        // The number pad, beside the drawing.
        box(38, 9, 51, 27, "#2a2f38", 13);
        for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) box(39 + col * 4, 23.5 - row * 4.3, 42 + col * 4, 26 - row * 4.3, "#3a414d", 14);
      }
    }
    // The circle snapped to the middle, on the red layer.
    const c = span(t, 0.3, 0.5);
    if (c > 0) {
      const n = Math.max(3, Math.round(40 * c));
      s.path(Array.from({ length: n + 1 }, (_, i) => q(17.6 + 4.5 * Math.cos((i / 40) * Math.PI * 2), 13.3 + 4.5 * Math.sin((i / 40) * Math.PI * 2))), ink("#ff6b6b"), false, false, 1.6, 6);
      if (c < 0.3) s.face([q(16.6, 12.3), q(18.6, 12.3), q(18.6, 14.3), q(16.6, 14.3)], "#ffd43b", { flat: true, layer: 8 });
    }
    // A centreline on its own layer (dashed, green).
    if (span(t, 0.5, 0.6) > 0) s.line(q(2, 13.3), q(33, 13.3), ink("#51cf66"), true, 1.1, 6);
    // A palette pulled off the side: a small window with a title bar, floating over the drawing.
    const pal = span(t, 0.6, 0.7);
    if (pal > 0 && pal < 1) {
      const px = 52 - 14 * Math.min(1, pal * 2.5);
      box(px - 12, 10, px, 26, "#262a31", 12);
      box(px - 12, 24, px, 26, "#3b82f6", 13);
      for (let i = 0; i < 4; i++) box(px - 11, 20.5 - i * 2.6, px - 1, 21.8 - i * 2.6, "#323844", 13);
    }
    // The window to print (dashed blue), while picking it.
    const w = span(t, 0.62, 0.72);
    if (w > 0 && printing < 0.5) s.path([q(6, 4), q(6 + 40 * w, 4), q(6 + 40 * w, 4 + 22 * w), q(6, 4 + 22 * w), q(6, 4)], "#4d8bff", true, false, 1.2, 8);
  },
  bimAssemblies: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap a face on each of two parts: a joint between them.");
    const a1 = h.tap(0.06, 0.22, [-6, 0, 12]);
    const a2 = h.tap(0.3, 0.46, [6, 0, 6]);
    say(s, t, 0.5, "The parts move as the joint lets them: here, a hinge.");
    h.away(0.52);
    const a = a2 ? 55 * Math.sin(span(t, 0.52, 0.9) * Math.PI) : 0;
    s.box([-18, -7, 0], [-4, 7, 12], a1 && !a2 ? PICK : GREY);
    // The arm swings about the pin at the block's top corner.
    s.moved((q) => {
      const [x, z] = [q[0] + 4, q[2] - 12];
      const r = (-a * Math.PI) / 180;
      return [-4 + x * Math.cos(r) - z * Math.sin(r), q[1], 12 + x * Math.sin(r) + z * Math.cos(r)];
    }, () => s.box([-4, -5, 8], [18, 5, 12], a2 ? ADD : "#8f96a3"));
    s.line([-4, -9, 12], [-4, 9, 12], BLUE, true, 2.2, 6);
  },
  variables: (t, s) => {
    ground(s);
    const h = new Hand(s, t);
    // A list with one named size in it, W, and a plate whose width is W: the value is tapped and typed anew, and
    // the plate - and the slot in it, made with W too - follow.
    const o = add(mul(RIGHT, -34), mul(UP, 17));
    const q = (x: number, y: number): V => add(o, add(mul(RIGHT, x), mul(UP, y)));
    say(s, t, 0, "A variable is a size with a name: here W = 20.");
    const on = h.tap(0.18, 0.4, q(14.5, 3));
    say(s, t, 0.44, "Change its value: every size made with W follows.");
    const typed = on && t > 0.5;
    const w = typed ? lerp(20, 34, span(t, 0.54, 0.82)) : 20;
    h.away(0.56);
    // The list's card: its name, and the value in a box of its own (lit while it is being changed).
    s.face([q(0, 0), q(20, 0), q(20, 6), q(0, 6)], "#f4f6fa", { flat: true, layer: 7 });
    s.face([q(10.5, 1), q(19, 1), q(19, 5), q(10.5, 5)], on && t < 0.86 ? PICK : "#dfe6f2", { flat: true, layer: 8 });
    s.text(q(5, 3), "W", "#f4f6fa");
    s.text(q(14.8, 3), typed ? "34" : "20", typed ? PICK : "#f4f6fa");
    // The plate, as wide as W; the slot along it, W less 8.
    s.box([-w / 2, -8, 0], [w / 2, 8, 8], GREY);
    if (w > 20.2) {
      s.box([-w / 2, -8, 0], [-10, 8, 8], ADD);
      s.box([10, -8, 0], [w / 2, 8, 8], ADD);
    }
    s.face(rect(-w / 2 + 4, -2.5, w / 2 - 4, 2.5, 8.03), DARK, { flat: true, layer: 2 });
    s.line([-w / 2, -11, 8], [w / 2, -11, 8], PICK, false, 2, 6);
    s.line([-w / 2, -8, 8], [-w / 2, -12.5, 8], PICK, false, 1.4, 6);
    s.line([w / 2, -8, 8], [w / 2, -12.5, 8], PICK, false, 1.4, 6);
    s.text([0, -11, 8], "W", PICK);
  },
  printShare: (t, s) => {
    ground(s);
    say(s, t, 0, "Checks the model is fit to print, and saves it for the slicer...");
    say(s, t, 0.5, "...or to share: a file for other CAD programs, a picture.");
    s.box([-18, -6, 0], [-4, 6, 9], GREY);
    s.cyl([-11, 0], 3.5, 9, 14, GREY);
    // The part going off to the right: first as layers (a print), then the share mark - three dots joined by two
    // lines - on a card.
    const k = span(t, 0.1, 0.45);
    if (t < 0.5) for (let i = 0; i < Math.round(6 * k); i++) s.box([8, -5, i * 1.6], [20, 5, i * 1.6 + 1.2], ADD);
    else {
      const o = add(mul(RIGHT, 6), mul(UP, 1));
      const q = (x: number, y: number): V => add(o, add(mul(RIGHT, x), mul(UP, y)));
      const g = span(t, 0.5, 0.68);
      s.face([q(0, 0), q(17 * g, 0), q(17 * g, 17 * g), q(0, 17 * g)], "#f4f6fa", { flat: true, layer: 7 });
      if (g > 0.9) {
        const dots: V2[] = [[4.5, 8.5], [12.5, 13], [12.5, 4]];
        const on = span(t, 0.68, 0.82);
        if (on > 0.3) s.line(q(...dots[0]), q(...dots[1]), "#2f7bff", false, 2.2, 8);
        if (on > 0.6) s.line(q(...dots[0]), q(...dots[2]), "#2f7bff", false, 2.2, 8);
        dots.forEach(([x, y], i) => {
          if (i === 0 || on > 0.3 * i) s.face(circle([0, 0], 2.1, 0, 16).map((c) => q(x + c[0], y + c[1])), "#2f7bff", { flat: true, layer: 9, edge: false });
        });
      }
    }
  },
};
// ------------------------------------------------------------------ more scenes: fixes, and the tools of a sketch and of Edit Freeform

/**
 * A hollow sunk into a body's top, seen through its opening only: its floor and the two inner walls that face us,
 * cut off where the opening's rim hides them. (Drawn whole they spilled over the body's own near sides, and the
 * hollow looked pushed to one side.)
 */
const hollow = (s: Scene, x0: number, y0: number, x1: number, y1: number, top: number, depth: number, floor = "#7d838e") => {
  if (depth < 0.15) return;
  const mouth = rect(x0, y0, x1, y1, top);
  const z = top - depth;
  s.face(rect(x0, y0, x1, y1, z), floor, { flat: true, layer: 1, clip: mouth });
  s.face([[x0, y1, top], [x1, y1, top], [x1, y1, z], [x0, y1, z]], "#8f95a0", { flat: true, layer: 1, clip: mouth });
  s.face([[x0, y0, top], [x0, y1, top], [x0, y1, z], [x0, y0, z]], "#6f7580", { flat: true, layer: 1, clip: mouth });
  s.path(mouth, LINE, false, true, 1.3, 1.5);
};
/** A round hole's mouth the same way: its far wall, and its floor if it has one. */
const bore = (s: Scene, c: V2, r: number, top: number, depth: number, through = false) => {
  const mouth = circle(c, r, top, 28);
  s.face(mouth, "#6f7580", { flat: true, layer: 1, edge: false });
  if (!through) s.face(circle(c, r, top - depth, 28), "#565b65", { flat: true, layer: 1.1, clip: mouth, edge: false });
  else s.face(circle([c[0] + r * 0.28, c[1] - r * 0.24], r * 0.82, top, 28), DARK, { flat: true, layer: 1.1, clip: mouth, edge: false });
  s.path(mouth, LINE, false, true, 1.3, 1.5);
};

// ---- the sketch's own: lines on its plane
const INK = "#ffffff";
/** The lines between the faces of a flat freeform surface. */
const meshOn = (s: Scene, x0: number, y0: number, x1: number, y1: number, z: number, nx: number, ny: number) => {
  for (let i = 0; i <= nx; i++) s.line([lerp(x0, x1, i / nx), y0, z], [lerp(x0, x1, i / nx), y1, z], "rgba(10,12,16,0.55)", false, 0.8, 1);
  for (let j = 0; j <= ny; j++) s.line([x0, lerp(y0, y1, j / ny), z], [x1, lerp(y0, y1, j / ny), z], "rgba(10,12,16,0.55)", false, 0.8, 1);
};
/**
 * A sketch's constraints, a picture each: what is picked (yellow) moves to where the rule puts it, and is held there
 * (green). k: how far along (0 to 1).
 */
const tie = (words: string, draw: (s: Scene, k: number, color: string) => void): Demo => (t, s) => {
  pad(s);
  say(s, t, 0, words);
  const k = span(t, 0.3, 0.72);
  draw(s, k, k > 0.98 ? ADD : PICK);
};
/** Edit Freeform's mirror: one, or a second across it. */
const symScene = (two: boolean): Demo => (t, s) => {
  ground(s);
  const h = new Hand(s, t);
  say(s, t, 0, two ? "Add mirror: a second mirror. What is done in one quarter is done in all four." : "Symmetry: a mirror through the shape. What is done on one side is done on the other.");
  const k = h.drag(0.3, 0.74, [10, 0, 9], [16, 0, 9]);
  h.away(0.8);
  lump(s, [10 + 6 * k, 8 + (two ? 5 * k : 0), 9], 0.5, 0.5, ADD);
  sheet(s, [[0, -15, 0], [0, 15, 0], [0, 15, 22], [0, -15, 22]], false, 0.3);
  if (two) sheet(s, [[-19, 0, 0], [19, 0, 0], [19, 0, 22], [-19, 0, 22]], false, 0.3);
  s.arrow([10 + 6 * k, 0, 9], [16 + 6 * k, 0, 9]);
  s.arrow([-10 - 6 * k, 0, 9], [-16 - 6 * k, 0, 9], ADD);
  if (two) {
    s.arrow([0, -8 - 5 * k, 9], [0, -14 - 5 * k, 9], ADD);
    s.arrow([0, 8 + 5 * k, 9], [0, 14 + 5 * k, 9], ADD);
  }
};
const Z = 0.4;
const pad = (s: Scene) => {
  ground(s);
  s.face(rect(-20, -15, 20, 15, 0.2), "#4d6ea8", { flat: true, alpha: 0.35, layer: -1 });
};
const p2 = (x: number, y: number): V => [x, y, Z];
/** A flat drawing seen from straight above, as 2D design shows it: a place on its sheet (40 by 30, 0,0 in the middle). */
const FLAT = 1.5;
const flat = (x: number, y: number): V => add(mul(RIGHT, x * FLAT), mul(UP, y * FLAT));
const flatAt = (p: V): V2 => [0, 1].map((i) => [0, 1, 2].reduce((n, k) => n + p[k] * (i ? UP : RIGHT)[k], 0) / FLAT) as V2;
const flatPad = (s: Scene) => s.face([flat(-20, -13), flat(20, -13), flat(20, 13), flat(-20, 13)], "#4d6ea8", { flat: true, alpha: 0.35, layer: -1 });
const arcPts = (c: V2, r: number, a0: number, a1: number, n = 20): V[] => Array.from({ length: n + 1 }, (_, i) => p2(c[0] + r * Math.cos(((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180), c[1] + r * Math.sin(((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180)));
/** As much of a line of points as k (0 to 1) of the way along. */
const part = (pts: V[], k: number): V[] => {
  if (k >= 1) return pts;
  const n = (pts.length - 1) * clamp(k);
  const i = Math.floor(n);
  return [...pts.slice(0, i + 1), add(pts[i], mul(sub(pts[Math.min(i + 1, pts.length - 1)], pts[i]), n - i))];
};
const ink = (s: Scene, pts: V[], color = INK, closed = false, w = 2.2) => s.path(pts, color, false, closed, w, 6);

/** A surface given thickness: upward, downward, or both ways from where it is. */
const thickSide = (up: number, down: number): Demo => (t, s) => {
  ground(s);
  say(s, t, 0, up && down ? "Symmetric: the thickness goes both ways from the surface." : up ? "Up: the thickness goes above the surface." : "Down: the thickness goes below the surface.");
  const k = span(t, 0.2, 0.7);
  if (k > 0.03) s.box([-14, -10, 12 - 5 * k * down], [14, 10, 12 + 5 * k * up], ADD);
  s.path(rect(-14, -10, 14, 10, 12), PICK, false, true, 2.4, 7);
  if (k <= 0.03) s.face(rect(-14, -10, 14, 10, 12), "#8fb7a0", { flat: true });
  if (up) s.arrow([0, 0, 12 + 5 * k], [0, 0, 19 + 5 * k]);
  if (down) s.arrow([0, 0, 12 - 5 * k], [0, 0, 5 - 5 * k]);
};

Object.assign(DEMOS, {
  // ---------------------------------------------------------------- put right
  thick: (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    // A block, two of its faces picked - a side and the top: a slab that thick on both, joined at the corner.
    say(s, t, 0, "Tap the faces to thicken.");
    const a = h.tap(0.05, 0.2, [6, 0, 6]);
    const b = h.tap(0.28, 0.42, [-3, 0, 12]);
    say(s, t, 0.48, "A slab that thick is added on the faces. A negative thickness cuts it into the body.");
    const d = b ? 7 * span(t, 0.54, 0.84) : 0;
    h.away(0.56);
    s.box([-12, -8, 0], [6, 8, 12], GREY);
    if (d < 0.2) {
      if (a) lit(s, [[6.03, -8, 0], [6.03, 8, 0], [6.03, 8, 12], [6.03, -8, 12]]);
      if (b) lit(s, rect(-12, -8, 6, 8, 12.03));
    } else {
      s.box([-12, -8, 12], [6, 8, 12 + d], ADD);
      s.box([6, -8, 0], [6 + d, 8, 12 + d], ADD);
      s.text([6 + d / 2, -8, 17 + d], `${d.toFixed(0)} mm`);
    }
  },
  "ff-torus": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap a plane or a flat face to put the shape on.");
    const on = h.tap(0.05, 0.22, [8, -8, 0]);
    say(s, t, 0.28, "Then tap its points, edges or faces and drag: the smooth shape follows its cage.");
    const k = on ? h.drag(0.44, 0.8, [15, 0, 8], [21, 0, 8]) : 0;
    h.away();
    if (!on) return;
    // A ring: a round bar bent into a circle, the hole through its middle plain to see. Dragged, it grows wider.
    const [R, r] = [13 + 4 * k, 3.6];
    const ring: V2[] = Array.from({ length: 15 }, (_, i) => [R + r * Math.cos((i / 14) * 2 * Math.PI), 4 + r * Math.sin((i / 14) * 2 * Math.PI)] as V2);
    s.lathe(ring, 0, 360, ADD, 28, { thin: true }, [R, 4]);
    for (const q of [R + r + 1.5, R - r - 1.5]) s.path(circle([0, 0], q, 4, 8), "#ffffff", false, true, 1, 6);
    spot(s, [R + r + 1.5, 0, 4]);
  },
  mid: (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    s.box([-14, -9, 0], [14, 9, 12], GREY);
    // The near end, then - round the back - the far end: both stay lit, the far one seen through the body.
    const near: V[] = [[14.03, -9, 0], [14.03, 9, 0], [14.03, 9, 12], [14.03, -9, 12]];
    const far: V[] = [[-14.03, -9, 0], [-14.03, 9, 0], [-14.03, 9, 12], [-14.03, -9, 12]];
    say(s, t, 0, "Tap two facing faces or planes...");
    const a1 = h.tap(0.06, 0.22, [14, 0, 6]);
    const a2 = h.tap(0.32, 0.5, [-14, 0, 6]);
    if (a1) lit(s, near);
    if (a2) {
      s.face(far, PICK, { flat: true, alpha: 0.6, layer: 4, edge: false });
      s.path(far, PICK, true, true, 1.6, 6);
    }
    say(s, t, 0.56, "...the new plane goes halfway between them.");
    h.away(0.58);
    const k = a2 ? span(t, 0.6, 0.82) : 0;
    if (k > 0) sheet(s, [[0, -13, 6 - 9 * k], [0, 13, 6 - 9 * k], [0, 13, 6 + 11 * k], [0, -13, 6 + 11 * k]], true);
  },
  "3pt": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    s.box([-14, -9, 0], [14, 9, 14], GREY);
    // Three corners, joined as they are picked into a triangle: the plane is the triangle carried on to every side.
    const pts: V[] = [[14, -9, 0], [14, 9, 14], [-14, -9, 14]];
    say(s, t, 0, "Tap three points...");
    const got = [h.tap(0.05, 0.18, pts[0]), h.tap(0.26, 0.38, pts[1]), h.tap(0.46, 0.58, pts[2])];
    say(s, t, 0.62, "...the plane goes through all three.");
    h.away(0.64);
    if (got[1]) s.line(pts[0], pts[1], PICK, false, 2.4, 6);
    if (got[2]) {
      s.line(pts[1], pts[2], PICK, false, 2.4, 6);
      s.line(pts[2], pts[0], PICK, false, 2.4, 6);
      const k = span(t, 0.64, 0.84);
      const c = mid(pts);
      const grow = (p: V): V => add(c, mul(sub(p, c), 1 + 0.3 * k));
      const corners: V[] = pts;
      s.face(corners.map(grow), PICK, { flat: true, alpha: 0.4 * k, layer: 3 });
      s.path(corners.map(grow), PICK, false, true, 1.4, 4);
    }
    pts.forEach((p, i) => got[i] && spot(s, p));
  },
  curve: (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    // A curved line lying on the floor; a point of it tapped: the plane stands there, square to the line's own way.
    const line = arcPts([0, -6], 18, 20, 160, 28);
    const at = 9;
    const p = line[at];
    const d = unit(sub(line[at + 1], line[at - 1]));
    say(s, t, 0, "Tap a line or edge where the plane should cross it...");
    const on = h.tap(0.08, 0.34, p);
    ink(s, line, on ? PICK : INK, false, on ? 3 : 2.2);
    say(s, t, 0.4, "...the plane stands there, square to it.");
    h.away(0.44);
    if (on) {
      spot(s, add(p, [0, 0, 0.2]));
      const k = span(t, 0.42, 0.7);
      const side = unit(cross(d, [0, 0, 1]));
      const q = (u: number, v: number): V => add(p, add(mul(side, u * 11 * k), [0, 0, v * 18 * k]));
      sheet(s, [q(-1, 0), q(1, 0), q(1, 1), q(-1, 1)], true);
      s.arrow(add(p, [0, 0, 9 * k]), add(add(p, [0, 0, 9 * k]), mul(d, 8 * k)), BLUE);
    }
  },
  perp: (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    s.box([-14, -9, 0], [14, 9, 10], GREY);
    say(s, t, 0, "Tap an edge where the plane should cross it, square to it.");
    const on = h.tap(0.08, 0.34, [4, -9, 10]);
    h.away(0.5);
    if (on) {
      s.line([-14, -9, 10.05], [14, -9, 10.05], PICK, false, 3);
      spot(s, [4, -9, 10.1]);
      const k = span(t, 0.36, 0.62);
      sheet(s, [[4, -9 - 8 * k, 10 - 12 * k], [4, -9 + 16 * k, 10 - 12 * k], [4, -9 + 16 * k, 10 + 10 * k], [4, -9 - 8 * k, 10 + 10 * k]], true);
    }
  },
  shell: (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap the faces to leave open.");
    const on = h.tap(0.06, 0.26, [0, 0, 14]);
    say(s, t, 0.32, "Drag the arrow into the body, or type, for the wall's thickness.");
    const k = h.drag(0.42, 0.78, [0, 0, 22], [0, 0, 14]);
    h.away(0.8);
    s.box([-14, -11, 0], [14, 11, 14], GREY);
    // The hollow, in the middle of the top: a wall the same all round, seen through the open top only.
    if (k > 0.02) hollow(s, -11, -8, 11, 8, 14, 11 * k);
    else if (on) lit(s, rect(-14, -11, 14, 11, 14.02));
    if (on && k < 1) s.arrow([0, 0, 24 - 10 * k], [0, 0, 17 - 10 * k]);
  },
  lip: (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    s.box([-15, -11, 0], [15, 11, 10], GREY);
    hollow(s, -12, -8, 12, 8, 10, 7);
    say(s, t, 0, "Tap the rim: the flat face on top of the wall, round the opening.");
    const on = h.tap(0.08, 0.3, [0, -9.5, 10]);
    say(s, t, 0.36, "A lip rises all round the rim's inner half, for a lid to sit on.");
    const p = on ? span(t, 0.42, 0.8) : 0;
    h.away(0.44);
    if (on && p < 0.05) for (const r of [rect(-15, -11, 15, -8, 10.03), rect(-15, 8, 15, 11, 10.03), rect(-15, -8, -12, 8, 10.03), rect(12, -8, 15, 8, 10.03)]) lit(s, r);
    // The lip: one ring, four sides - the two far ones first, the two near ones over them.
    if (p > 0.02) {
      const z = 10 + 3.2 * p;
      for (const [a, b] of [[[-13.5, 8], [13.5, 9.5]], [[-13.5, -8], [-12, 8]], [[12, -8], [13.5, 8]], [[-13.5, -9.5], [13.5, -8]]] as V2[][]) s.box([a[0], a[1], 10], [b[0], b[1], z], ADD, { layer: 2 });
    }
  },
  subtract: (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    // A block with a round bar standing through it: only what sticks out above is seen. Subtracted, the bar goes
    // and its hole is left.
    say(s, t, 0, "Tap the body to cut...");
    const a = h.tap(0.05, 0.22, [-9, -4, 12]);
    say(s, t, 0.28, "...then the bodies to cut away from it.");
    const b = h.tap(0.34, 0.52, turn([6.5, 0, 18], -40, [4, 0]));
    const p = b ? span(t, 0.56, 0.84) : 0;
    h.away(0.58);
    s.box([-16, -10, 0], [14, 10, 12], a && !b ? PICK : GREY);
    if (p > 0.4) bore(s, [4, 0], 6.5, 12.02, 0, true);
    if (p < 1) s.cyl([4, 0], 6.5, 12.03, 24, b ? CUT : "#8f96a3", { alpha: 1 - p, layer: 2 });
  },
  intersect: (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    // A block and a round bar standing side by side, the bar partly inside the block - both the same height, so
    // neither is on top. What both hold is the slice of the bar inside the block: that stays, where it is.
    // (Drawn as its three pieces - block only, bar only, shared - so none is drawn through another.)
    const [cx, r, edge, top] = [5, 8.5, 7, 12];
    const n = 40;
    const ring: V2[] = Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * 2 * Math.PI), r * Math.sin((i / n) * 2 * Math.PI)] as V2);
    const y = Math.sqrt(r * r - (edge - cx) ** 2);
    const inside = ring.filter((q) => q[0] < edge);
    const outside = ring.filter((q) => q[0] >= edge);
    // (Round the ring from the top of the chord, through the bar's far side, to the bottom of the chord.)
    const shared: V2[] = [[edge, y], ...inside, [edge, -y]];
    const barOnly: V2[] = [[edge, -y], ...outside.slice(outside.findIndex((q) => q[1] < 0)), ...outside.slice(0, outside.findIndex((q) => q[1] < 0)), [edge, y]];
    const blockOnly: V2[] = [[-17, -10], [edge, -10], [edge, -y], ...[...inside].reverse(), [edge, y], [edge, 10], [-17, 10]];
    const up = (poly: V2[], color: string, look: Look & { round?: boolean | ((i: number) => boolean) } = {}) => s.prism(poly.map((q) => [q[0], q[1], 0] as V), [0, 0, top], color, look);
    say(s, t, 0, "Tap a body...");
    const a = h.tap(0.05, 0.22, [-9, 0, top]);
    say(s, t, 0.28, "...then the bodies it overlaps. Only the part they share is kept.");
    const b = h.tap(0.34, 0.52, [11, 0, top]);
    const k = b ? span(t, 0.58, 0.84) : 0;
    h.away(0.56);
    if (k < 0.97) {
      up(blockOnly, a && !b ? PICK : GREY, { alpha: 1 - k, round: (i) => i >= 3 && i < 3 + inside.length });
      up(barOnly, b && k < 0.05 ? PICK : "#8f96a3", { alpha: 1 - k, round: (i) => i >= 1 && i < barOnly.length - 1 });
    }
    up(shared, b ? ADD : a ? PICK : GREY, { round: (i) => i >= 1 && i < shared.length - 1 });
    // (The bar's outline on the block's top, so the two are read as two before anything is picked.)
    if (!b) s.path(inside.map((q) => [q[0], q[1], top + 0.05] as V), LINE, false, false, 1.3, 2);
  },
  // ---------------------------------------------------------------- Add, New (and Cut, Intersect): what the pushed shape becomes
  join: (t: number, s: Scene) => {
    ground(s);
    say(s, t, 0, "Add: what is made becomes part of the body it stands on.");
    const d = 9 * span(t, 0.15, 0.6);
    s.box([-13, -10, 0], [13, 10, 8], GREY);
    if (d > 0.2) s.box([-6, -5, 8], [6, 5, 8 + d], t > 0.7 ? GREY : ADD);
    if (t > 0.7) s.text([0, 0, 22], "1 body");
  },
  new: (t: number, s: Scene) => {
    ground(s);
    say(s, t, 0, "New: what is made is a body of its own.");
    const d = 9 * span(t, 0.15, 0.6);
    const apart = 5 * span(t, 0.66, 0.86);
    s.box([-13, -10, 0], [13, 10, 8], GREY);
    if (d > 0.2) s.box([-6, -5, 8 + apart], [6, 5, 8 + d + apart], "#7f9ccc");
    if (t > 0.7) s.text([0, 0, 26], "2 bodies");
  },
  cut: (t: number, s: Scene) => {
    ground(s);
    say(s, t, 0, "Cut: what is made is taken out of the body.");
    const d = 6 * span(t, 0.15, 0.6);
    s.box([-13, -10, 0], [13, 10, 10], GREY);
    if (t < 0.7 && d > 0.2) s.box([-6, -5, 10 - d], [6, 5, 10.05], CUT, { alpha: 0.85, layer: 2 });
    if (t >= 0.7) hollow(s, -6, -5, 6, 5, 10, 6);
  },
  link: (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    // An original and its linked copy: what is done to the one is done to the other.
    say(s, t, 0, "Link: the copy stays tied to its original.");
    s.box([-19, -6, 0], [-5, 6, 9], GREY);
    s.box([5, -6, 0], [19, 6, 9], "#7f9ccc");
    s.line([-5, 0, 4.5], [5, 0, 4.5], PICK, true, 2, 6);
    const on = h.tap(0.2, 0.42, [-12, 0, 9]);
    say(s, t, 0.48, "Change one - a hole cut here - and the other changes too.");
    h.away(0.5);
    if (on) bore(s, [-12, 0], 3.2, 9.02, 0, true);
    if (t > 0.6) bore(s, [12, 0], 3.2, 9.02, 0, true);
  },
  // ---------------------------------------------------------------- a sketch's tools
  "sk-select": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    const len = lerp(16, 28, span(t, 0.56, 0.8));
    say(s, t, 0, "Tap a line to set its size...");
    const on = h.tap(0.08, 0.3, p2(-6, 0));
    say(s, t, 0.36, "...type it in the box beside the line.");
    h.away(0.4);
    ink(s, [p2(-14, 0), p2(-14 + len, 0)], on ? PICK : INK, false, on ? 3 : 2.2);
    ink(s, [p2(-14, 0), p2(-14, 10), p2(-14 + len, 10), p2(-14 + len, 0)]);
    if (on) s.text([-14 + len / 2, -4, Z], t > 0.56 ? "28" : "16", PICK);
  },
  "sk-line": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    const pts = [p2(-13, -8), p2(11, -8), p2(4, 9), p2(-13, -8)];
    say(s, t, 0, "Tap to place points.");
    const n = [h.tap(0.05, 0.16, pts[0]), h.tap(0.2, 0.36, pts[1]), h.tap(0.4, 0.56, pts[2])].filter(Boolean).length;
    say(s, t, 0.6, "Closing a shape ends the line; a double tap ends it sooner.");
    const closed = h.tap(0.62, 0.78, pts[3]);
    h.away(0.84);
    if (n) ink(s, [...pts.slice(0, n), closed || !s.hand ? pts[Math.min(n, 3)] : s.hand.at].slice(0, closed ? 4 : n + 1));
    if (closed) s.face(pts.slice(0, 3), "#4d8dff", { flat: true, alpha: 0.5, layer: -0.5, edge: false });
  },
  "sk-arc": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap where the arc starts and ends...");
    const a = h.tap(0.06, 0.2, p2(-13, -4));
    const b = h.tap(0.28, 0.44, p2(13, -4));
    say(s, t, 0.5, "...then a third point to bend it.");
    const k = b ? h.drag(0.58, 0.84, p2(0, -4), p2(0, 9)) : 0;
    h.away(0.9);
    if (a) spot(s, p2(-13, -4));
    if (b) {
      // (An arc through its two ends and the point dragged: flat at first, a bow as it is pulled.)
      const sag = Math.max(0.01, 13 * k);
      const r = (169 + sag * sag) / (2 * sag);
      const half = (Math.asin(Math.min(1, 13 / r)) * 180) / Math.PI;
      ink(s, k < 0.02 ? [p2(-13, -4), p2(13, -4)] : arcPts([0, -4 + sag - r], r, 90 + half, 90 - half, 24));
    }
  },
  "sk-spline": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    const pts: V2[] = [[-15, -6], [-6, 7], [4, -5], [14, 6]];
    say(s, t, 0, "Tap points for the curve to pass through.");
    const n = pts.filter((q, i) => h.tap(0.05 + i * 0.18, 0.17 + i * 0.18, p2(q[0], q[1]))).length;
    say(s, t, 0.74, "Double-tap to stop, or tap the first point to close it.");
    h.away(0.8);
    pts.slice(0, n).forEach((q) => spot(s, p2(q[0], q[1])));
    if (n > 1) {
      // A smooth curve through the points tapped so far.
      const curve: V[] = [];
      for (let i = 0; i + 1 < n; i++)
        for (let j = 0; j <= 10; j++) {
          const u = j / 10;
          const [a, b, c, d] = [pts[Math.max(i - 1, 0)], pts[i], pts[i + 1], pts[Math.min(i + 2, n - 1)]];
          const f = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u);
          curve.push(p2(f(0), f(1)));
        }
      ink(s, curve);
    }
  },
  "sk-rect": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap one corner...");
    const a = h.tap(0.08, 0.26, p2(-13, -8));
    say(s, t, 0.32, "...then the opposite corner.");
    const k = a ? h.drag(0.42, 0.78, p2(-13, -8), p2(12, 8)) : 0;
    h.away(0.84);
    if (a) ink(s, rect(-13, -8, -13 + 25 * k, -8 + 16 * k, Z), INK, true);
  },
  "sk-circle": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap the centre...");
    const a = h.tap(0.08, 0.26, p2(0, 0));
    say(s, t, 0.32, "...then tap again to set the size.");
    const k = a ? h.drag(0.42, 0.78, p2(0, 0), p2(10, 0)) : 0;
    h.away(0.84);
    if (a) spot(s, p2(0, 0));
    if (k > 0.02) ink(s, circle([0, 0], 10 * k, Z, 32), INK, true);
  },
  "sk-ellipse": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap the centre, then the end of the long side...");
    const a = h.tap(0.05, 0.18, p2(0, 0));
    const k1 = a ? h.drag(0.26, 0.46, p2(0, 0), p2(15, 0)) : 0;
    say(s, t, 0.52, "...then tap to set the width.");
    const k2 = t > 0.5 ? h.drag(0.6, 0.82, p2(0, 0.5), p2(0, 8)) : 0;
    h.away(0.88);
    if (a) spot(s, p2(0, 0));
    if (k1 > 0.02) ink(s, k2 > 0.02 ? Array.from({ length: 33 }, (_, i) => p2(15 * Math.cos((i / 32) * 2 * Math.PI), 8 * k2 * Math.sin((i / 32) * 2 * Math.PI))) : [p2(-15 * k1, 0), p2(15 * k1, 0)]);
  },
  "sk-polygon": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap the centre...");
    const a = h.tap(0.08, 0.26, p2(0, 0));
    say(s, t, 0.32, "...then where a corner should be.");
    const k = a ? h.drag(0.42, 0.78, p2(0, 0), p2(11, 0)) : 0;
    h.away(0.84);
    if (a) spot(s, p2(0, 0));
    if (k > 0.02) ink(s, Array.from({ length: 6 }, (_, i) => p2(11 * k * Math.cos((i / 6) * 2 * Math.PI), 11 * k * Math.sin((i / 6) * 2 * Math.PI))), INK, true);
  },
  "sk-bodyDraw": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    // Two bodies with a gap between: points tapped on the one and on the other, a closed loop across the gap -
    // and Generate Geometry makes the surface it holds.
    s.box([-21, -7, 0], [-7, 7, 12], GREY);
    s.box([7, -7, 0], [21, 7, 7], GREY);
    const pts: V[] = [[-7, -7, 12], [7, -7, 7], [7, 7, 7], [-7, 7, 12], [-7, -7, 12]];
    say(s, t, 0, "Tap points on a body - or on to another - for straight lines between them.");
    const n = [h.tap(0.04, 0.14, pts[0]), h.tap(0.2, 0.3, pts[1]), h.tap(0.36, 0.46, pts[2]), h.tap(0.52, 0.62, pts[3])].filter(Boolean).length;
    const closed = h.tap(0.66, 0.74, pts[4]);
    say(s, t, 0.76, "Generate Geometry: the closed loop becomes a surface between the bodies.");
    h.away(0.78);
    if (n > 1) s.path(pts.slice(0, closed ? 5 : n), INK, false, false, 2.6, 6);
    pts.slice(0, n).forEach((q) => spot(s, q));
    const k = closed ? span(t, 0.78, 0.92) : 0;
    if (k > 0.02) s.face(pts.slice(0, 4), ADD, { flat: true, alpha: 0.9 * k, layer: 3 });
  },
  "sk-project": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    // A body under the sketch's plane: its edge tapped comes up into the sketch as a line.
    s.box([-12, -8, 0], [12, 8, 8], GREY);
    sheet(s, rect(-18, -13, 18, 13, 16), false, 0.25);
    say(s, t, 0, "Tap edges of a body, or lines of another sketch...");
    const a = h.tap(0.08, 0.28, [0, -8, 8]);
    const b = h.tap(0.36, 0.52, [12, 0, 8]);
    say(s, t, 0.56, "...they are copied into this sketch.");
    h.away(0.58);
    for (const [on, p, q, at] of [[a, [-12, -8], [12, -8], 0.28], [b, [12, -8], [12, 8], 0.52]] as [boolean, V2, V2, number][]) {
      if (!on) continue;
      s.line([p[0], p[1], 8.05], [q[0], q[1], 8.05], PICK, false, 3);
      const z = lerp(8, 16.1, span(t, at, at + 0.2));
      s.line([p[0], p[1], z], [q[0], q[1], z], ADD, false, 2.6, 6);
    }
  },
  "sk-offset": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    const shape = rect(-9, -6, 9, 6, Z);
    say(s, t, 0, "Tap a line or shape...");
    const on = h.tap(0.08, 0.3, p2(9, 0));
    say(s, t, 0.36, "...a copy of it is drawn a set distance away. Drag, or type how far.");
    const d = on ? 5 * h.drag(0.46, 0.8, p2(9, 0), p2(14, 0)) : 0;
    h.away(0.86);
    ink(s, shape, on ? PICK : INK, true);
    if (d > 0.2) ink(s, rect(-9 - d, -6 - d, 9 + d, 6 + d, Z), ADD, true);
  },
  "sk-fill": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    ink(s, rect(-12, -8, 12, 8, Z), INK, true);
    say(s, t, 0, "Tap inside a closed shape...");
    const on = h.tap(0.08, 0.32, p2(0, 0));
    say(s, t, 0.38, "...it is filled with the pattern: lines, a grid, honeycomb.");
    h.away(0.4);
    const k = on ? span(t, 0.4, 0.8) : 0;
    // Slanted lines over the whole shape, corner to corner, each cut off at its outline.
    const n = 14;
    for (let i = 0; i < Math.round(n * k); i++) {
      const c = -20 + ((i + 0.5) * 40) / n;
      const [y0, y1] = [Math.max(-8, -12 - c), Math.min(8, 12 - c)];
      if (y1 > y0) s.line(p2(c + y0, y0), p2(c + y1, y1), ADD, false, 1.6, 6);
    }
  },
  "sk-fillet": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap a corner to round it...");
    const on = h.tap(0.08, 0.3, p2(10, 8));
    say(s, t, 0.36, "...then drag or type the radius.");
    const r = on ? 7 * h.drag(0.46, 0.8, p2(10, 8), p2(5, 3)) : 0;
    h.away(0.86);
    ink(s, [p2(-13, -8), p2(-13, 8), p2(10 - r, 8)]);
    ink(s, [p2(10, 8 - r), p2(10, -8), p2(-13, -8)]);
    if (r > 0.1) ink(s, arcPts([10 - r, 8 - r], r, 90, 0, 12), ADD);
    else if (on) spot(s, p2(10, 8));
  },
  "sk-move": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap what to move...");
    const on = h.tap(0.08, 0.26, p2(-10, 0));
    say(s, t, 0.32, "...then drag the arrows to move it or the ring to turn it, or type.");
    const k = on ? h.drag(0.42, 0.62, p2(-4, 0), p2(12, 0)) : 0;
    const a = t > 0.64 ? 35 * h.drag(0.7, 0.86, p2(12, 7), p2(8, 9)) : 0;
    h.away(0.9);
    const c: V2 = [-10 + 16 * k, 0];
    ink(s, rect(-15, -4, -5, 4, Z).map((q) => turn(add(q, [16 * k, 0, 0]), a, c)), on ? PICK : INK, true);
    if (on && a < 1) s.arrow(p2(c[0], 0), p2(c[0] + 8, 0));
  },
  "sk-scale": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap what to resize...");
    const on = h.tap(0.08, 0.28, p2(4, 0));
    say(s, t, 0.34, "...then drag the middle square, or type a factor (2 = twice).");
    const f = lerp(1, 2, on ? h.drag(0.44, 0.8, p2(5, 4), p2(10, 8)) : 0);
    h.away(0.86);
    if (f > 1.02) s.path(rect(-5, -4, 5, 4, Z), INK, true, true, 1.4, 5);
    ink(s, rect(-5 * f, -4 * f, 5 * f, 4 * f, Z), f > 1.02 ? ADD : on ? PICK : INK, true);
  },
  "sk-patternLinear": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap what to repeat...");
    const on = h.tap(0.08, 0.26, p2(-14, 0));
    say(s, t, 0.32, "...then drag an arrow to space the copies, and set how many.");
    const k = on ? h.drag(0.42, 0.8, p2(-9, 0), p2(16, 0)) : 0;
    h.away(0.86);
    for (let i = 0; i < 4; i++) if (i === 0 || k > 0.05) ink(s, circle([-14 + i * 9.4 * k, 0], 3.4, Z, 20), i ? ADD : on ? PICK : INK, true);
  },
  "sk-patternCircular": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap what to repeat...");
    const on = h.tap(0.08, 0.26, p2(10, 0));
    say(s, t, 0.32, "...then tap the centre to repeat it around.");
    const c = on && h.tap(0.4, 0.56, p2(0, 0));
    h.away(0.6);
    if (c) spot(s, p2(0, 0));
    const k = c ? span(t, 0.58, 0.84) : 0;
    for (let i = 0; i < 6; i++) if (i === 0 || k * 5 >= i - 0.5) ink(s, circle([10, 0], 3, Z, 18).map((q) => turn(q, i * 60)), i ? ADD : on ? PICK : INK, true);
  },
  "sk-rotate": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap what to turn, then the point to turn it about...");
    const on = h.tap(0.06, 0.2, p2(8, 0));
    const c = on && h.tap(0.28, 0.42, p2(-6, -6));
    say(s, t, 0.46, "...and set the angle.");
    const a = c ? 70 * span(t, 0.5, 0.82) : 0;
    h.away(0.5);
    if (c) spot(s, p2(-6, -6));
    if (a > 1) s.path(rect(2, -4, 14, 4, Z), INK, true, true, 1.4, 5);
    ink(s, rect(2, -4, 14, 4, Z).map((q) => turn(q, a, [-6, -6])), a > 1 ? ADD : on ? PICK : INK, true);
  },
  "sk-mirror": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    const shape = [p2(4, -7), p2(14, -7), p2(14, 0), p2(8, 7), p2(4, 7)];
    say(s, t, 0, "Tap a shape...");
    const on = h.tap(0.06, 0.22, p2(14, -3));
    say(s, t, 0.28, "...then tap the line to flip it across. Any line works.");
    const l = on && h.tap(0.36, 0.52, p2(0, 6));
    h.away(0.56);
    ink(s, [p2(0, -12), p2(0, 12)], l ? PICK : "#f26b00", false, l ? 3 : 1.8);
    ink(s, shape, on && !l ? PICK : INK, true);
    const k = l ? span(t, 0.56, 0.8) : 0;
    if (k > 0.02) ink(s, shape.map((q) => [lerp(q[0], -q[0], k), q[1], q[2]] as V), ADD, true);
  },
  "sk-trim": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Point at the piece of a line to cut away: it shows red and dashed. Tap it...");
    const on = h.tap(0.1, 0.36, p2(11, 0));
    say(s, t, 0.42, "...it goes, back to where it crosses another. Or swipe across several.");
    h.away(0.46);
    ink(s, [p2(4, -11), p2(4, 11)]);
    const gone = on ? span(t, 0.38, 0.6) : 0;
    ink(s, [p2(-15, 0), p2(4, 0)]);
    // (The pointer over it, before the tap: the very piece that would go, lit.)
    const lit = t > 0.26;
    if (gone < 1) s.path([p2(4, 0), p2(15, 0)], on || lit ? CUT : INK, lit && !on, false, 2.6, 6);
    if (on && gone >= 1) spot(s, p2(4, 0));
  },
  // 2D design's Trim: nothing to choose first - the part under the pointer shows as it would go and a click cuts it;
  // a drag across several parts (the scissors) cuts them all.
  "d2-trim": (t: number, s: Scene) => {
    flatPad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Point at a part: what would be cut shows red - nothing to choose first. A click cuts it.");
    const cut = h.tap(0.08, 0.26, flat(4, -6));
    say(s, t, 0.34, "Or drag across several parts: all of them are cut at once.");
    const k = t > 0.36 ? h.drag(0.48, 0.7, flat(-12, 7), flat(12, 7)) : 0;
    say(s, t, 0.78, "Shift: the line is run on instead. Enter or Esc puts the tool away.");
    h.away(0.8);
    const done = t >= 0.73;
    ink(s, [flat(-15, 2), flat(15, 2)]);
    ink(s, [flat(-15, -6), flat(0, -6)]);
    ink(s, [flat(8, -6), flat(15, -6)]);
    if (!cut) s.path([flat(0, -6), flat(8, -6)], t > 0.16 ? CUT : INK, t > 0.16, false, 2.6, 6);
    for (const x of [-8, 0, 8]) {
      ink(s, [flat(x, -11), flat(x, 2)]);
      const crossed = k > 0 && -12 + 24 * k > x;
      if (!done) s.path([flat(x, 2), flat(x, 11)], crossed ? CUT : INK, crossed, false, crossed ? 2.6 : 2.2, 6);
    }
    if (k > 0 && !done) s.path([flat(-12, 7), flat(-12 + 24 * k, 7)], PICK, true, false, 1.4, 7);
  },
  // 2D design's Extend: the run a line would add shows green under the pointer, a click adds it; a drag across
  // several lines runs them all on.
  "d2-extend": (t: number, s: Scene) => {
    flatPad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Point at the end of a line: the run it would add shows green - nothing to choose first. A click adds it.");
    const on = h.tap(0.08, 0.28, flat(-3, -6));
    say(s, t, 0.36, "Or drag across several lines: each runs on to what it meets first.");
    const k = t > 0.38 ? h.drag(0.5, 0.7, flat(-4, -2), flat(-4, 10)) : 0;
    say(s, t, 0.78, "Shift: the part is cut instead. Enter or Esc puts the tool away.");
    h.away(0.8);
    const done = t >= 0.73;
    ink(s, [flat(10, -11), flat(10, 11)]);
    ink(s, [flat(-15, -6), flat(-2, -6)]);
    if (on) ink(s, [flat(-2, -6), flat(10, -6)]);
    else if (t > 0.16) s.path([flat(-2, -6), flat(10, -6)], ADD, true, false, 2.6, 6);
    for (const y of [2, 7]) {
      ink(s, [flat(-15, y), flat(-2, y)]);
      const crossed = k > 0 && -2 + 12 * k > y;
      if (done) ink(s, [flat(-2, y), flat(10, y)]);
      else if (crossed) s.path([flat(-2, y), flat(10, y)], ADD, true, false, 2.6, 6);
    }
    if (k > 0 && !done) s.path([flat(-4, -2), flat(-4, -2 + 12 * k)], PICK, true, false, 1.4, 7);
  },
  // 2D design's Offset: the lines picked, the distance in a box by the pointer (typed over or left), the copy on the
  // pointer's side as it moves - a click puts it down.
  "d2-offset": (t: number, s: Scene) => {
    flatPad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Pick the lines (or have them picked before), then Enter.");
    const on = h.tap(0.08, 0.24, flat(-4, -3));
    say(s, t, 0.3, "The distance is in the box by the pointer - type another, or leave it. The copy follows the pointer's side.");
    const put = on && h.tap(0.46, 0.66, flat(3, 7));
    say(s, t, 0.74, "A click puts it down. The tool stays on: the next lines, the same distance.");
    h.away(0.8);
    ink(s, [flat(-13, -3), flat(13, -3)], on && !put ? PICK : INK);
    // (Which side the pointer is on, once it has left the line.)
    const up = flatAt(h.pos)[1] > -2;
    if (put) ink(s, [flat(-13, 2), flat(13, 2)]);
    else if (on && t > 0.5 && up) s.path([flat(-13, 2), flat(13, 2)], ADD, true, false, 2.2, 6);
    if (on && !put && t > 0.3) s.text(flat(flatAt(h.pos)[0] + 7, flatAt(h.pos)[1] - 3.5), "5 mm", "#93c5fd");
  },
  "sk-extend": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap a line near the end to lengthen...");
    const a = h.tap(0.08, 0.26, p2(-1, 0));
    say(s, t, 0.32, "...then tap the line it should reach.");
    const b = a && h.tap(0.4, 0.56, p2(11, 6));
    h.away(0.6);
    ink(s, [p2(11, -11), p2(11, 11)], b ? PICK : INK);
    ink(s, [p2(-15, 0), p2(0, 0)], a ? PICK : INK);
    const k = b ? span(t, 0.58, 0.8) : 0;
    if (k > 0.02) ink(s, [p2(0, 0), p2(11 * k, 0)], ADD, false, 2.8);
  },
  "sk-align": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap the line to move...");
    const a = h.tap(0.08, 0.26, p2(8, 6));
    say(s, t, 0.32, "...then the line it should line up with.");
    const b = a && h.tap(0.4, 0.56, p2(-9, -4));
    h.away(0.6);
    const k = b ? span(t, 0.58, 0.82) : 0;
    ink(s, [p2(-15, -4), p2(-3, -4)], b ? PICK : INK);
    ink(s, [p2(2, lerp(6, -4, k)), p2(14, lerp(6, -4, k))], k > 0.98 ? ADD : a ? PICK : INK);
    if (b && k < 1) s.path([p2(-3, -4), p2(14, -4)], PICK, true, false, 1.2, 5);
  },
  "sk-delete": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap lines or shapes to delete them.");
    const on = h.tap(0.1, 0.4, p2(8, 4));
    const k = on ? span(t, 0.44, 0.72) : 0;
    h.away(0.46);
    ink(s, rect(-14, -7, -2, 7, Z), INK, true);
    if (k < 1) s.path(circle([8, 0], 5, Z, 24), on ? CUT : INK, k > 0.3, true, 2.4, 6);
  },
  "sk-split": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap a line or arc: it is cut in two at its middle.");
    const on = h.tap(0.1, 0.4, p2(-2, 0));
    h.away(0.5);
    const gap = on ? 1.6 * span(t, 0.42, 0.62) : 0;
    ink(s, [p2(-15, 0), p2(-gap, 0)], on ? PICK : INK);
    ink(s, [p2(gap, 0), p2(15, 0)], on ? ADD : INK);
    if (on) spot(s, p2(0, 0));
  },
  "sk-look": (t: number, s: Scene) => {
    // The view turns to face the sketch straight on: the drawing, leaning away, comes up square to the screen.
    say(s, t, 0, "Sketch view: the view turns to look straight at the sketch.");
    const k = span(t, 0.2, 0.75);
    const c: V = [0, 0, 8];
    const flat = (x: number, y: number): V => [x, y, 0];
    const facing = (x: number, y: number): V => add(c, add(mul(RIGHT, x), mul(UP, y)));
    const at = (x: number, y: number): V => {
      const [a, b] = [flat(x, y), facing(x, y)];
      return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
    };
    s.face([at(-18, -13), at(18, -13), at(18, 13), at(-18, 13)], "#4d6ea8", { flat: true, alpha: 0.4, layer: -1 });
    s.path([at(-11, -7), at(11, -7), at(11, 7), at(-11, 7)], INK, false, true, 2.2, 6);
    s.path(Array.from({ length: 21 }, (_, i) => at(4 * Math.cos((i / 20) * 2 * Math.PI), 4 * Math.sin((i / 20) * 2 * Math.PI))), INK, false, true, 2.2, 6);
  },
  // ---------------------------------------------------------------- Edit Freeform's buttons
  "fe-points": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Points: tap the cage's corners. Drag one, and the shape follows.");
    lump(s, [11, 9, 10], 0.4, 0.4, "#8fb7a0");
    const top = cageBox(s, [11, 9, 10], 0);
    const on = h.tap(0.12, 0.4, top[1]);
    h.away(0.7);
    top.forEach((q) => s.face(circle([0, 0], 1.1, 0, 10).map((c) => add(q, add(mul(RIGHT, c[0]), mul(UP, c[1])))), "#ffffff", { flat: true, layer: 6 }));
    if (on) spot(s, top[1]);
  },
  "fe-edges": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Edges: tap the cage's lines. Double-tap takes the whole loop round.");
    lump(s, [11, 9, 10], 0.4, 0.4, "#8fb7a0");
    const top = cageBox(s, [11, 9, 10], 0);
    const on = h.tap(0.12, 0.4, mid([top[0], top[1]]));
    h.away(0.7);
    if (on) s.line(top[0], top[1], PICK, false, 3.4, 7);
  },
  "fe-faces": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Faces: tap the cage's faces. Drag one to pull the shape out.");
    lump(s, [11, 9, 10], 0.4, 0.4, "#8fb7a0");
    const top = cageBox(s, [11, 9, 10], 0);
    const on = h.tap(0.12, 0.4, mid(top));
    h.away(0.7);
    if (on) s.face(top, PICK, { flat: true, alpha: 0.6, layer: 5 });
  },
  "fe-move": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Move: drag an arrow to move what is picked.");
    const k = h.drag(0.3, 0.74, [0, 0, 23], [0, 0, 27.8]);
    h.away(0.8);
    lump(s, [11, 9, 8], 0.4, 0.4, ADD, 0.3 * k);
    const top = cageBox(s, [11, 9, 8], 0.6 * k);
    s.face(top, PICK, { flat: true, alpha: 0.5, layer: 5 });
    s.arrow(mid(top), add(mid(top), [0, 0, 7]));
  },
  "fe-turn": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Turn: drag the ring to turn what is picked. The shape twists with it.");
    const a = 40 * h.drag(0.3, 0.74, [11, -9, 20], [13, 0, 20]);
    h.away(0.8);
    lump(s, [11, 9, 10], 0.4, 0.4, ADD);
    const base = rect(-11, -9, 11, 9, 0);
    const top = rect(-11, -9, 11, 9, 20).map((q) => turn(q, a));
    s.path(base, "#ffffff", false, true, 1, 6);
    s.path(top, "#ffffff", false, true, 1, 6);
    for (let i = 0; i < 4; i++) s.line(base[i], top[i], "#ffffff", false, 1, 6);
    s.face(top, PICK, { flat: true, alpha: 0.5, layer: 5 });
  },
  "fe-scale": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Scale: drag to make what is picked bigger or smaller. The shape tapers to it.");
    const f = lerp(1, 0.45, h.drag(0.3, 0.74, [11, -9, 20], [5, -4, 20]));
    h.away(0.8);
    // (Narrower at the top: a soft cone.)
    const n = 18;
    const ring = (z: number, k: number): V[] => Array.from({ length: n }, (_, i) => [11 * k * Math.cos((i / n) * 2 * Math.PI), 9 * k * Math.sin((i / n) * 2 * Math.PI), z] as V);
    for (let j = 0; j < 6; j++) {
      const [a, b] = [ring((j / 6) * 20, lerp(1, f, j / 6) * (j === 0 ? 0.9 : 1)), ring(((j + 1) / 6) * 20, lerp(1, f, (j + 1) / 6))];
      for (let i = 0; i < n; i++) s.face([a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]], ADD, { edge: false, thin: true });
    }
    s.face(ring(20, f), ADD, { flat: true });
    const base = rect(-11, -9, 11, 9, 0);
    const top = rect(-11 * f, -9 * f, 11 * f, 9 * f, 20);
    s.path(base, "#ffffff", false, true, 1, 6);
    s.path(top, "#ffffff", false, true, 1, 6);
    for (let i = 0; i < 4; i++) s.line(base[i], top[i], "#ffffff", false, 1, 6);
    s.face(top, PICK, { flat: true, alpha: 0.5, layer: 5 });
  },
  "fe-addloop": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Add edge loop: tap an edge...");
    lump(s, [11, 9, 10], 0.4, 0.4, "#8fb7a0");
    const top = cageBox(s, [11, 9, 10], 0);
    const on = h.tap(0.1, 0.34, [11, -9, 10]);
    say(s, t, 0.4, "...a new ring of lines runs round the cage through it: more to shape with.");
    h.away(0.44);
    void top;
    if (on) s.path(part([...rect(-11, -9, 11, 9, 10), [-11, -9, 10] as V].reverse(), span(t, 0.36, 0.7)), ADD, false, false, 2.6, 7);
  },
  "fe-refine": (t: number, s: Scene) => {
    ground(s);
    say(s, t, 0, "Add detail: every face of the cage becomes four.");
    lump(s, [11, 9, 10], 0.4, 0.4, "#8fb7a0");
    cageBox(s, [11, 9, 10], 0);
    const k = span(t, 0.3, 0.7);
    if (k > 0.02) {
      // (The new lines: round the middle each way, and across the top.)
      s.path(part([...rect(-11, -9, 11, 9, 10), [-11, -9, 10] as V], k), ADD, false, false, 2, 7);
      s.path(part([[0, -9, 0], [0, -9, 20], [0, 9, 20], [0, 9, 0]], k), ADD, false, false, 2, 7);
      s.path(part([[11, 0, 0], [11, 0, 20], [-11, 0, 20], [-11, 0, 0]], k), ADD, false, false, 2, 7);
    }
  },
  "fe-fill": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    // An open cup: its rim tapped, a face closes it.
    say(s, t, 0, "Fill hole: tap an edge of the opening...");
    const rim = circle([0, 0], 9, 18, 24);
    for (let i = 0; i < 24; i++) s.face([[rim[i][0], rim[i][1], 0], [rim[(i + 1) % 24][0], rim[(i + 1) % 24][1], 0], rim[(i + 1) % 24], rim[i]], "#8fb7a0", { flat: true, edge: false, thin: true });
    const on = h.tap(0.1, 0.36, rim[20]);
    say(s, t, 0.42, "...a face closes it.");
    h.away(0.46);
    s.path(rim, on ? PICK : CUT, false, true, 2.6, 6);
    const k = on ? span(t, 0.44, 0.72) : 0;
    if (k > 0.02) s.face(rim.map((q) => [q[0] * k, q[1] * k, 18.05] as V), ADD, { flat: true, layer: 3 });
  },
  "fe-bridge": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    // Two shapes apart, a hole in each where they face: a tube grows across the gap and joins them into one.
    say(s, t, 0, "Bridge: tap the edge of one opening, then of another...");
    for (const x of [-15, 15]) s.moved((q) => add(q, [x, 0, 0]), () => lump(s, [7, 8, 8], 0.5, 0.5, "#8fb7a0"));
    const ring = (x: number): V[] => circle([0, 0], 3.6, 0, 14).map((q) => [x, q[0], 8 + q[1]] as V);
    const a = h.tap(0.08, 0.26, [-8, 0, 11.6]);
    const b = a && h.tap(0.34, 0.5, [8, 0, 11.6]);
    say(s, t, 0.54, "...a tube joins them: one shape.");
    h.away(0.56);
    const k = b ? span(t, 0.56, 0.82) : 0;
    if (k > 0.02) s.prism(ring(-8), [16 * k, 0, 0], ADD, { round: true, layer: 2 });
    s.path(ring(-8), a ? PICK : CUT, false, true, 2.2, 7);
    if (k < 0.98) s.path(ring(8), b ? PICK : CUT, false, true, 2.2, 7);
  },
  "fe-connect": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    // Two sheets with a gap between them: an edge of each tapped, a face joins them.
    say(s, t, 0, "Connect: tap border edges, on one surface or on two...");
    s.face(rect(-18, -9, -4, 9, 8), "#8fb7a0", { flat: true });
    s.face(rect(4, -9, 18, 9, 8), "#8fb7a0", { flat: true });
    meshOn(s, -18, -9, -4, 9, 8, 2, 3);
    meshOn(s, 4, -9, 18, 9, 8, 2, 3);
    const a = h.tap(0.08, 0.26, [-4, 0, 8]);
    const b = h.tap(0.34, 0.5, [4, 0, 8]);
    say(s, t, 0.54, "...the gap between them is closed: one surface.");
    h.away(0.56);
    if (a) s.line([-4, -9, 8.05], [-4, 9, 8.05], PICK, false, 3, 6);
    if (b) s.line([4, -9, 8.05], [4, 9, 8.05], PICK, false, 3, 6);
    const k = b ? span(t, 0.56, 0.8) : 0;
    if (k > 0.02) s.face(rect(-4, -9, -4 + 8 * k, 9, 8.02), ADD, { flat: true, layer: 2 });
  },
  "fe-scaleXYZ": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Scale X Y Z: drag one handle, and what is picked stretches that way only.");
    const f = lerp(1, 1.7, h.drag(0.3, 0.74, [9, 0, 8], [15.3, 0, 8]));
    h.away(0.8);
    lump(s, [9 * f, 8, 8], 0.4, 0.4, ADD);
    cageBox(s, [9 * f, 8, 8], 0);
    s.arrow([9 * f, 0, 8], [9 * f + 7, 0, 8]);
    s.arrow([-9 * f, 0, 8], [-9 * f - 7, 0, 8], ADD);
  },
  "fe-sym": symScene(false),
  "fe-sym2": symScene(true),
  "fe-sharp": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Sharp edge: tap an edge of the cage...");
    const on = h.tap(0.1, 0.36, [12, 0, 16]);
    say(s, t, 0.42, "...the shape comes to a crease along it. Smooth edge takes it away again.");
    h.away(0.46);
    // (Its side view pulled along: the corner under the picked edge round, then sharp.)
    const r = lerp(7, 0.3, on ? span(t, 0.44, 0.74) : 0);
    const prof = corner(24, 16, r, true);
    s.prism(prof.map(([x, z]) => [x - 12, -9, z] as V), [0, 18, 0], on ? ADD : "#8fb7a0", { round: (i) => i >= 2 && i <= 9 });
    cageBox(s, [12, 9, 8], 0);
    if (on) s.line([12, -9, 16], [12, 9, 16], PICK, false, 3.4, 7);
  },
  "fe-loop": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Sharp loop: tap an edge...");
    const on = h.tap(0.1, 0.36, [8, -7.5, 16]);
    say(s, t, 0.42, "...the whole ring of edges through it is creased. Smooth loop takes it away again.");
    h.away(0.46);
    // (A drum: its top rim round, then sharp all the way round.)
    const r = lerp(6, 0.3, on ? span(t, 0.44, 0.74) : 0);
    const prof: V2[] = [[11, 0], [11, 16 - r]];
    for (let i = 1; i <= 6; i++) prof.push([11 - r + r * Math.cos((i / 6) * (Math.PI / 2)), 16 - r + r * Math.sin((i / 6) * (Math.PI / 2))]);
    prof.push([0, 16]);
    s.lathe(prof, 0, 360, on ? ADD : "#8fb7a0", 24, { thin: true });
    if (on) s.path(circle([0, 0], 11, 16.05, 28), PICK, false, true, 3, 7);
  },
  "fe-rmloop": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Remove edge loop: tap an edge...");
    const on = h.tap(0.1, 0.36, [11, -9, 10]);
    say(s, t, 0.42, "...its whole ring of lines goes, and the shape is rounder there.");
    h.away(0.46);
    const k = on ? span(t, 0.44, 0.74) : 0;
    lump(s, [11, 9, 10], lerp(0.3, 0.55, k), lerp(0.3, 0.55, k), "#8fb7a0");
    cageBox(s, [11, 9, 10], 0);
    if (k < 1) s.path(rect(-11, -9, 11, 9, 10), on ? CUT : "#ffffff", k > 0.4, true, on ? 2.6 : 1, 7);
  },
  "fe-extrude": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Extrude face: tap a face of the cage...");
    const on = h.tap(0.1, 0.34, [0, 0, 12]);
    say(s, t, 0.4, "...a new piece grows out of it, to drag as far as wanted.");
    const k = on ? h.drag(0.48, 0.8, [0, 0, 12], [0, 0, 22]) : 0;
    h.away(0.86);
    lump(s, [11, 9, 6], 0.4, 0.4, "#8fb7a0");
    const top = cageBox(s, [11, 9, 6], 0);
    if (k > 0.04) {
      lump(s, [11, 9, 5 * k], 0.4, 0.4, ADD, 0, 12);
      s.face(cageBox(s, [11, 9, 5 * k], 0, 12), PICK, { flat: true, alpha: 0.5, layer: 5 });
    } else if (on) s.face(top, PICK, { flat: true, alpha: 0.6, layer: 5 });
  },
  "fe-inset": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Inset: tap a face of the cage...");
    lump(s, [11, 9, 9], 0.4, 0.4, "#8fb7a0");
    const top = cageBox(s, [11, 9, 9], 0);
    const on = h.tap(0.1, 0.34, [0, 0, 18]);
    say(s, t, 0.4, "...a smaller face is made inside it, with a ring of faces round: more to shape with.");
    h.away(0.44);
    const f = lerp(1, 0.5, on ? span(t, 0.42, 0.74) : 0);
    const inner = top.map((q) => [q[0] * f, q[1] * f, q[2]] as V);
    if (on) s.face(inner, PICK, { flat: true, alpha: 0.55, layer: 5 });
    if (f < 0.98) {
      s.path(inner, ADD, false, true, 2.4, 7);
      for (let i = 0; i < 4; i++) s.line(top[i], inner[i], ADD, false, 2.4, 7);
    }
  },
  "fe-fillplane": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    // An open tube and a plane above it: the opening is carried straight up to the plane and closed there.
    say(s, t, 0, "Fill to a plane: tap an edge of the opening, then the plane...");
    const rim = circle([0, 0], 8, 9, 24);
    for (let i = 0; i < 24; i++) s.face([[rim[i][0], rim[i][1], 0], [rim[(i + 1) % 24][0], rim[(i + 1) % 24][1], 0], rim[(i + 1) % 24], rim[i]], "#8fb7a0", { flat: true, edge: false, thin: true });
    const a = h.tap(0.08, 0.26, rim[20]);
    const b = a && h.tap(0.34, 0.5, [12, -9, 20]);
    say(s, t, 0.54, "...the opening is carried flat to the plane and closed there.");
    h.away(0.56);
    const k = b ? span(t, 0.56, 0.82) : 0;
    if (k > 0.03) s.cyl([0, 0], 8, 9, 9 + 11 * k, ADD);
    s.path(rim, a ? PICK : CUT, false, true, 2.6, 6);
    sheet(s, rect(-14, -11, 14, 11, 20), !!b, 0.3);
  },
  "fe-delface": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Delete face: tap a face...");
    const on = h.tap(0.1, 0.36, [0, 0, 14]);
    say(s, t, 0.42, "...it goes, and the shape is open there: a surface, to give a thickness.");
    h.away(0.46);
    const k = on ? span(t, 0.44, 0.72) : 0;
    s.box([-11, -9, 0], [11, 9, 14], "#8fb7a0");
    if (k > 0.5) hollow(s, -10.4, -8.4, 10.4, 8.4, 14, 13.5, "#6f8f7d");
    else if (on) s.face(rect(-11, -9, 11, 9, 14.03), CUT, { flat: true, alpha: 0.8 * (1 - k), layer: 2 });
    if (k > 0.5) s.path(rect(-11, -9, 11, 9, 14.05), CUT, false, true, 2.2, 6);
  },
  "fe-round": (t: number, s: Scene) => {
    ground(s);
    // An open cup with a thickness: its rim square, then rounded over.
    say(s, t, 0, "An open shape with a thickness has a square rim.");
    say(s, t, 0.4, "Round edge rounds the rim over.");
    const r = 0.05 + 1.9 * span(t, 0.42, 0.74);
    const [R1, R2, top] = [7, 11, 14];
    const prof: V2[] = [[R2, 0], [R2, top - r]];
    for (let i = 1; i <= 5; i++) prof.push([R2 - r + r * Math.cos((i / 5) * (Math.PI / 2)), top - r + r * Math.sin((i / 5) * (Math.PI / 2))]);
    for (let i = 0; i <= 5; i++) prof.push([R1 + r - r * Math.sin((i / 5) * (Math.PI / 2)), top - r + r * Math.cos((i / 5) * (Math.PI / 2))]);
    prof.push([R1, 0]);
    s.lathe(prof, 0, 360, t > 0.42 ? ADD : "#8fb7a0", 28, { thin: true }, [(R1 + R2) / 2, top / 2]);
    if (t <= 0.42) for (const q of [R1, R2]) s.path(circle([0, 0], q, top + 0.05, 28), PICK, false, true, 2.2, 6);
  },
  "fe-extend": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Extend surface: tap edges on the border...");
    s.face(rect(-16, -9, 2, 9, 8), "#8fb7a0", { flat: true });
    meshOn(s, -16, -9, 2, 9, 8, 3, 3);
    const on = h.tap(0.1, 0.34, [2, 0, 8]);
    say(s, t, 0.4, "...a new row of faces grows from them, to drag where it should go.");
    const k = on ? h.drag(0.48, 0.8, [2, 0, 8], [14, 0, 8]) : 0;
    h.away(0.86);
    if (k > 0.03) {
      s.face(rect(2, -9, 2 + 12 * k, 9, 8.02), ADD, { flat: true, layer: 2 });
      meshOn(s, 2, -9, 2 + 12 * k, 9, 8.04, 1, 3);
    }
    if (on) s.line([2, -9, 8.06], [2, 9, 8.06], PICK, false, 3, 6);
  },
  "sk-construction": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    // A rectangle with a line corner to corner: made a helper, the line no longer cuts the shape in two.
    say(s, t, 0, "Construction: tap a line...");
    const on = h.tap(0.1, 0.36, p2(0, 0));
    say(s, t, 0.42, "...it becomes a helper: dashed, to place the others by, and left out of the shape.");
    h.away(0.46);
    if (on) s.face(rect(-12, -8, 12, 8, Z - 0.1), "#4d8dff", { flat: true, alpha: 0.45, layer: -0.5, edge: false });
    else s.face([p2(-12, -8), p2(12, -8), p2(12, 8)], "#4d8dff", { flat: true, alpha: 0.45, layer: -0.5, edge: false });
    ink(s, rect(-12, -8, 12, 8, Z), INK, true);
    s.path([p2(-12, -8), p2(12, 8)], on ? "#f2a14a" : INK, on, false, on ? 2 : 2.2, 6);
  },
  "sk-c-horizontal": tie("Horizontal: the picked line is held level.", (s, k, c) => ink(s, [p2(-12, -2), turn(p2(12, -2), 28 * (1 - k), [-12, -2])], c, false, 2.8)),
  "sk-c-vertical": tie("Vertical: the picked line is held upright.", (s, k, c) => ink(s, [p2(0, -9), turn(p2(0, 9), -30 * (1 - k), [0, -9])], c, false, 2.8)),
  "sk-c-lock": tie("Lock: what is picked stays where it is, whatever else moves.", (s, k, c) => {
    ink(s, [p2(-12, -6), p2(4, 3)], c, false, 2.8);
    // (The line joined to it swings; the locked one does not.)
    ink(s, [p2(4, 3), turn(p2(14, -6), 40 * Math.sin(k * Math.PI), [4, 3])]);
    spot(s, p2(4, 3));
    s.text([-4, -6, Z], "locked", c);
  }),
  "sk-c-parallel": tie("Parallel: the picked lines keep the same direction.", (s, k, c) => {
    ink(s, [p2(-13, -7), p2(9, -3)], PICK, false, 2.8);
    ink(s, [p2(-9, 2), turn(p2(13, 6), 26 * (1 - k), [-9, 2])], c, false, 2.8);
  }),
  "sk-c-perpendicular": tie("Perpendicular: the picked lines stay square to each other.", (s, k, c) => {
    ink(s, [p2(-13, -5), p2(11, -5)], PICK, false, 2.8);
    ink(s, [p2(0, -5), turn(p2(0, 9), -32 * (1 - k), [0, -5])], c, false, 2.8);
    if (k > 0.98) ink(s, [p2(0, -2.5), p2(2.5, -2.5), p2(2.5, -5)], ADD, false, 1.6);
  }),
  "sk-c-tangent": tie("Tangent: the line just touches the circle, and stays touching.", (s, k, c) => {
    ink(s, circle([3, 2], 6, Z, 28), PICK, true, 2.8);
    ink(s, [p2(-14, lerp(-10, -4, k)), p2(14, lerp(-10, -4, k))], c, false, 2.8);
    if (k > 0.98) spot(s, p2(3, -4));
  }),
  "sk-c-coincident": tie("Coincident: the two points become one, and stay together.", (s, k, c) => {
    ink(s, [p2(-13, -5), p2(-1, 2)], INK, false, 2.4);
    const q = p2(lerp(5, -1, k), lerp(7, 2, k));
    ink(s, [q, p2(13, -4)], c, false, 2.8);
    spot(s, p2(-1, 2));
    if (k < 0.98) spot(s, q);
  }),
  "sk-c-midpoint": tie("Midpoint: the picked point stays at the middle of the line.", (s, k, c) => {
    ink(s, [p2(-12, -5), p2(12, -5)], PICK, false, 2.8);
    const q = p2(lerp(8, 0, k), lerp(-1, -5, k));
    ink(s, [q, p2(5, 9)], c, false, 2.8);
    spot(s, q);
  }),
  "sk-c-concentric": tie("Concentric: the picked circles share one centre.", (s, k, c) => {
    ink(s, circle([-2, 0], 9, Z, 30), PICK, true, 2.8);
    ink(s, circle([lerp(9, -2, k), lerp(5, 0, k)], 3.6, Z, 20), c, true, 2.8);
    if (k > 0.98) spot(s, p2(-2, 0));
  }),
  "sk-c-equal": tie("Equal: the picked lines keep the same length.", (s, k, c) => {
    ink(s, [p2(-12, -5), p2(8, -5)], PICK, false, 2.8);
    ink(s, [p2(-12, 4), p2(lerp(-3, 8, k), 4)], c, false, 2.8);
  }),
  "sk-c-symmetry": tie("Symmetry: the two picked stay mirrored across the line.", (s, k, c) => {
    s.path([p2(0, -12), p2(0, 12)], "#f2a14a", true, false, 2, 6);
    ink(s, circle([-8, 2], 3.2, Z, 20), PICK, true, 2.8);
    ink(s, circle([lerp(5, 8, k), lerp(-6, 2, k)], 3.2, Z, 20), c, true, 2.8);
  }),
  "sk-c-distance": tie("Distance: the gap between the two picked is held at the size typed.", (s, k, c) => {
    const y = lerp(0, 6, k);
    ink(s, [p2(-13, -6), p2(13, -6)], PICK, false, 2.8);
    ink(s, [p2(-13, y), p2(13, y)], c, false, 2.8);
    s.path([p2(0, -6), p2(0, y)], INK, true, false, 1.2, 6);
    s.text([0, (y - 6) / 2, Z], k > 0.98 ? "12" : (6 + y).toFixed(0), c);
  }),
  "sk-variable": (t: number, s: Scene) => {
    pad(s);
    // The picked line's length gets a name; the name given another size, the line is that long.
    say(s, t, 0, "Variable: the picked line's length is given a name...");
    say(s, t, 0.42, "...change the variable, and every size that follows it changes too.");
    const len = lerp(14, 26, span(t, 0.5, 0.8));
    ink(s, [p2(-13, -3), p2(-13 + len, -3)], PICK, false, 2.8);
    ink(s, [p2(-13, -3), p2(-13, 6), p2(-13 + len, 6), p2(-13 + len, -3)]);
    s.text([-13 + len / 2, -7, Z], t < 0.18 ? "14" : "len", PICK);
    if (t >= 0.18) s.text([0, 12, Z], `len = ${len.toFixed(0)}`, "#1d2433", "#f2cc5c");
  },
  "sk-explode": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    // A rectangle - one shape - becomes four lines joined at the corners: one corner can then be pulled alone.
    say(s, t, 0, "Explode: the picked rectangle or polygon becomes its sides, each a line of its own...");
    const done = t > 0.3;
    say(s, t, 0.46, "...still joined at the corners, but free to change one by one.");
    const k = done ? h.drag(0.56, 0.84, p2(11, 7), p2(15, 11)) : 0;
    h.away(0.88);
    const pts = [p2(-11, -7), p2(11, -7), p2(11 + 4 * k, 7 + 4 * k), p2(-11, 7)];
    if (!done) ink(s, pts, PICK, true, 2.8);
    else {
      for (let i = 0; i < 4; i++) ink(s, [pts[i], pts[(i + 1) % 4]], k > 0.02 && (i === 1 || i === 2) ? ADD : INK);
      pts.forEach((q) => spot(s, q));
    }
  },
  // ---------------------------------------------------------------- the buttons at the sides of the screen
  "ui-fit": (t: number, s: Scene) => {
    // The model small and off to one side; Fit, and it is in the middle, as big as the window lets it be.
    say(s, t, 0, "Fit: the view moves and zooms until the whole model fills the screen.");
    const k = span(t, 0.3, 0.7);
    const f = lerp(0.32, 1, k);
    s.moved(
      (q) => add(mul(q, f), add(mul(RIGHT, -17 * (1 - k)), mul(UP, 11 * (1 - k)))),
      () => {
        ground(s, 22);
        s.box([-13, -9, 0], [13, 9, 9], GREY);
        s.cyl([0, 0], 5, 9, 17, GREY);
      },
    );
  },
  "ui-display": (t: number, s: Scene) => {
    ground(s);
    // One part, shown the three ways in turn.
    const mode = t < 0.34 ? 0 : t < 0.67 ? 1 : 2;
    say(s, t, 0, "Shaded: solid faces, as the part is.");
    say(s, t, 0.34, "Wireframe: the edges only.");
    say(s, t, 0.67, "X-Ray: see-through, with what is behind showing.");
    const look = mode === 0 ? {} : { alpha: mode === 1 ? 0 : 0.3, edge: false };
    if (mode !== 1) {
      s.box([-12, -8, 0], [12, 8, 10], GREY, look);
      s.cyl([0, 0], 5, 10, 18, GREY, look);
    }
    if (mode) {
      const c = "#dfe4ec";
      const [lo, hi] = [rect(-12, -8, 12, 8, 0), rect(-12, -8, 12, 8, 10)];
      s.path(lo, c, false, true, 1.5, 6);
      s.path(hi, c, false, true, 1.5, 6);
      for (let i = 0; i < 4; i++) s.line(lo[i], hi[i], c, false, 1.5, 6);
      s.path(circle([0, 0], 5, 10, 28), c, false, true, 1.5, 6);
      s.path(circle([0, 0], 5, 18, 28), c, false, true, 1.5, 6);
      const side = mul(unit(cross(EYE, [0, 0, 1])), 5);
      for (const k of [1, -1]) s.line([side[0] * k, side[1] * k, 10], [side[0] * k, side[1] * k, 18], c, false, 1.5, 6);
    }
    s.text([0, 0, 26], ["Shaded", "Wireframe", "X-Ray"][mode]);
  },
  "ui-settings": (t: number, s: Scene) => {
    // A card of switches facing us - each a rounded track with a round knob - flipped one after another.
    say(s, t, 0, "Settings: switches for the quick buttons, the number pad on screen and the variables.");
    const at = (x: number, y: number): V => add([0, 0, 8], add(mul(RIGHT, x), mul(UP, y)));
    /** A box with its corners rounded by r (r half its height: a pill). */
    const soft = (x0: number, y0: number, x1: number, y1: number, r: number): V[] => {
      const out: V[] = [];
      for (const [cx, cy, a0] of [[x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180], [x1 - r, y0 + r, 270]])
        for (let i = 0; i <= 6; i++) out.push(at(cx + r * Math.cos(((a0 + i * 15) * Math.PI) / 180), cy + r * Math.sin(((a0 + i * 15) * Math.PI) / 180)));
      return out;
    };
    s.face(soft(-23, -13, 23, 14, 3), "#2b2e35", { flat: true, layer: -1 });
    const h = new Hand(s, t);
    const rows = [7.5, 0.5, -6.5];
    // (Each knob slides across as its switch is tapped: the second goes off, the others on.)
    const k = [span(t, 0.24, 0.34), 1 - span(t, 0.5, 0.6), span(t, 0.76, 0.86)];
    h.tap(0.1, 0.24, at(13.5, rows[0]));
    h.tap(0.36, 0.5, at(13.5, rows[1]));
    h.tap(0.62, 0.76, at(13.5, rows[2]));
    h.away(0.88);
    rows.forEach((y, i) => {
      s.face(soft(-18, y - 1.1, -18 + [19, 23, 15][i], y + 1.1, 1.1), "#9aa2b0", { flat: true, layer: 1, edge: false });
      s.face(soft(8.5, y - 2.6, 18.5, y + 2.6, 2.6), k[i] > 0.5 ? ADD : "#5a606b", { flat: true, layer: 1 });
      s.face(circle([0, 0], 1.9, 0, 18).map((q) => at(lerp(11.1, 15.9, k[i]) + q[0], y + q[1])), "#ffffff", { flat: true, layer: 2 });
    });
  },
  scaleEdge: (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    // A block's top edge picked, its handle dragged along it: the edge shortens about its middle, and the block
    // tapers to it from both ends.
    say(s, t, 0, "Tap a straight edge.");
    const on = h.tap(0.06, 0.26, [14, 0, 12]);
    say(s, t, 0.32, "Drag the handle along the edge to make it longer or shorter. The faces at its ends turn to follow.");
    const f = lerp(1, 0.4, on ? h.drag(0.44, 0.8, [14, 9, 12], [14, 3.6, 12]) : 0);
    h.away(0.86);
    const [A, B, C, E, F, G, H]: V[] = [[-14, -9, 0], [14, -9, 0], [14, 9, 0], [-14, -9, 12], [14, -9 * f, 12], [14, 9 * f, 12], [-14, 9, 12]];
    s.face([E, F, G, H], GREY);
    s.face([B, C, G, F], GREY);
    s.face([A, B, F, E], GREY);
    if (on) {
      s.line(F, G, PICK, false, 3.4, 6);
      if (f < 0.99) for (const y of [-9, 9]) s.line([14, y, 12], [14, y * f, 12], CUT, true, 1.6, 6);
      s.arrow([14, 0, 12], [14, 9 * f + 4, 12]);
    }
  },
  "fe-up": thickSide(1, 0),
  "fe-down": thickSide(0, 1),
  "fe-both": thickSide(1, 1),
});

// ------------------------------------------------------------------ more scenes: Create's and Modify's newer tools,
// Inspect, the buttons at the sides, more of a sketch's, and the drawing sheet's

/** A solid between a flat bottom outline and a top one over it (same number of corners): every side facing out. */
const frustum = (s: Scene, bottom: V[], top: V[], color = GREY, faceColor?: (i: number) => string | undefined): void => {
  if (s.dry) return;
  const centre = mid([...bottom, ...top]);
  const out = (pts: V[]) => (dot(normalOf(pts), sub(mid(pts), centre)) < 0 ? [...pts].reverse() : pts);
  s.face(out(bottom), color);
  s.face(out(top), faceColor?.(-1) ?? color);
  for (let i = 0; i < bottom.length; i++) {
    const j = (i + 1) % bottom.length;
    s.face(out([bottom[i], bottom[j], top[j], top[i]]), faceColor?.(i) ?? color);
  }
};
/** A round bar from a to b (its sides one round face). */
const tube = (s: Scene, a: V, b: V, r: number, color = GREY, look: Look = {}): void => {
  const d = unit(sub(b, a));
  const u = unit(cross(d, Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]));
  const v = cross(d, u);
  const ring = Array.from({ length: 16 }, (_, i) => add(a, add(mul(u, r * Math.cos((i / 16) * 2 * Math.PI)), mul(v, r * Math.sin((i / 16) * 2 * Math.PI)))));
  s.prism(ring, sub(b, a), color, { ...look, round: true });
};
/** As much of a line of points as `len` long, measured along it. */
const along = (pts: V[], len: number): V[] => {
  const out: V[] = [pts[0]];
  let left = len;
  for (let i = 0; i + 1 < pts.length && left > 0; i++) {
    const d = Math.hypot(...sub(pts[i + 1], pts[i]));
    if (d <= left) out.push(pts[i + 1]);
    else out.push(add(pts[i], mul(sub(pts[i + 1], pts[i]), left / d)));
    left -= d;
  }
  return out;
};
const lengthOf = (pts: V[]) => pts.slice(1).reduce((n, p, i) => n + Math.hypot(...sub(p, pts[i])), 0);
/** A card facing us, its middle at `o`: a point on it x across and y up. */
const onCard = (o: V) => (x: number, y: number): V => add(o, add(mul(RIGHT, x), mul(UP, y)));
const card = (s: Scene, q: (x: number, y: number) => V, x0: number, y0: number, x1: number, y1: number, color = "#2b2e35", layer = 7) =>
  s.face([q(x0, y0), q(x1, y0), q(x1, y1), q(x0, y1)], color, { flat: true, layer });
/** A primitive stood on a plane: tapped where it goes, then grown to its size. */
const primitive = (kind: "box" | "cylinder" | "cone" | "sphere" | "torus" | "coil" | "tube" | "prism" | "pyramid" | "wedge" | "capsule" | "ellipsoid"): Demo => (t, s) => {
  ground(s);
  const h = new Hand(s, t);
  say(s, t, 0, "Tap a plane or a flat face to stand it on.");
  const on = h.tap(0.06, 0.24, [0, 0, 0]);
  say(s, t, 0.3, kind === "coil" ? "Drag or type its size, its pitch and how many turns." : "Drag the arrows or type its sizes.");
  const k = on ? h.drag(0.4, 0.78, [12, -12, 2], [12, -12, 14]) : 0;
  h.away(0.84);
  if (on && k < 0.02) spot(s, [0, 0, 0.1]);
  if (k < 0.02) return;
  if (kind === "box") s.box([-10, -8, 0], [10, 8, 16 * k], ADD);
  else if (kind === "cylinder") s.cyl([0, 0], 9, 0, 18 * k, ADD);
  else if (kind === "cone") s.lathe([[0, 0], [10, 0], [0, 20 * k]], 0, 360, ADD, 30);
  else if (kind === "sphere") s.moved((q) => mul(q, k), () => lump(s, [10, 10, 10], 1, 1, ADD));
  else if (kind === "tube") s.lathe([[6, 0], [9, 0], [9, 18 * k], [6, 18 * k], [6, 0]], 0, 360, ADD, 28);
  else if (kind === "prism") s.lathe([[0, 0], [10, 0], [10, 18 * k], [0, 18 * k]], 0, 360, ADD, 6);
  else if (kind === "pyramid") s.lathe([[0, 0], [12, 0], [0, 18 * k]], 0, 360, ADD, 4);
  else if (kind === "wedge") s.lathe([[0, 0], [11, 0], [0, 16 * k]], 0, 360, ADD, 3);
  else if (kind === "capsule") s.lathe(Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * Math.PI; return [6 * Math.sin(a), 6 + 18 * k * (a > Math.PI / 2 ? 0 : 1) - 6 * Math.cos(a)] as V2; }), 0, 360, ADD, 24);
  else if (kind === "ellipsoid") s.lathe(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return [12 * Math.sin(a), 7 * k * (1 - Math.cos(a))] as V2; }), 0, 360, ADD, 28);
  else if (kind === "torus") s.lathe(Array.from({ length: 13 }, (_, i) => [11 + 4.5 * Math.cos((i / 12) * 2 * Math.PI), 4.5 + 4.5 * k * Math.sin((i / 12) * 2 * Math.PI)] as V2), 0, 360, ADD, 28, {}, [11, 4.5]);
  else {
    const pts: V[] = [];
    for (let a = 0; a <= 4 * 360 * k; a += 15) pts.push(turn([9, 0, 2.2 + (a / 360) * 4.6], a));
    for (let i = 0; i + 1 < pts.length; i++) tube(s, pts[i], pts[i + 1], 1.9, ADD, { edge: false });
  }
  if (on && k > 0.02 && kind !== "coil") s.arrow([12, -12, 0.5], [12, -12, 2 + 14 * k]);
};

// ---- the drawing sheet: a sheet of paper facing us, a part's views drawn on it
const PAPER_INK = "#23272e";
const PAPER_ADD = "#15803d";
const PAPER_PICK = "#c98a00";
const PAPER_BLUE = "#1d5fd0";
/** A point on the sheet, x across and y up (the sheet is 48 by 30). */
const pq = (x: number, y: number): V => add([0, 0, 9], add(mul(RIGHT, 1.35 * x), mul(UP, 1.35 * y)));
const paper = (s: Scene) => {
  s.face([pq(-25, -15.5), pq(25, -15.5), pq(25, 15.5), pq(-25, 15.5)], "#ffffff", { flat: true, layer: -2 });
  s.path([pq(-23.5, -14), pq(23.5, -14), pq(23.5, 14), pq(-23.5, 14)], "#9aa1ad", false, true, 0.8, 4);
};
const pl = (s: Scene, pts: V2[], color = PAPER_INK, closed = false, w = 1.5, dash = false) => s.path(pts.map(([x, y]) => pq(x, y)), color, dash, closed, w, 6);
const ptext = (s: Scene, x: number, y: number, text: string, color = PAPER_ADD) => s.text(pq(x, y), text, color, "rgba(255,255,255,0.94)", true);
const arc2 = (c: V2, r: number, a0: number, a1: number, n = 18): V2[] => Array.from({ length: n + 1 }, (_, i) => [c[0] + r * Math.cos(((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180), c[1] + r * Math.sin(((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180)] as V2);
/** An arrowhead at `tip`, pointing along from `from`. */
const head = (s: Scene, from: V2, tip: V2, color = PAPER_ADD) => {
  const d = Math.hypot(tip[0] - from[0], tip[1] - from[1]) || 1;
  const [ux, uy] = [(tip[0] - from[0]) / d, (tip[1] - from[1]) / d];
  for (const k of [1, -1]) pl(s, [tip, [tip[0] - ux * 1.6 - uy * 0.7 * k, tip[1] - uy * 1.6 + ux * 0.7 * k]], color, false, 1.3);
};
/** A size between a and b, its line `off` to the left of a→b (k: how much of it is drawn, 0 to 1). */
const pdim = (s: Scene, a: V2, b: V2, off: number, text: string, k = 1, color = PAPER_ADD) => {
  if (k <= 0.02) return;
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [nx, ny] = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d];
  const g = Math.sign(off) || 1;
  const P = (p: V2, o: number): V2 => [p[0] + nx * o, p[1] + ny * o];
  // (Its extension lines: from just off the part to just past the size's line.)
  pl(s, [P(a, 0.8 * g), P(a, off + 0.8 * g)], color, false, 0.9);
  pl(s, [P(b, 0.8 * g), P(b, off + 0.8 * g)], color, false, 0.9);
  const [A, B] = [P(a, off), P(b, off)];
  const M: V2 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
  pl(s, [[lerp(M[0], A[0], k), lerp(M[1], A[1], k)], [lerp(M[0], B[0], k), lerp(M[1], B[1], k)]], color, false, 1.2);
  if (k > 0.95) {
    head(s, M, A, color);
    head(s, M, B, color);
    ptext(s, M[0], M[1], text, color);
  }
};
/** An angle's size: an arc round c from a0 to a1 degrees. */
const pangle = (s: Scene, c: V2, r: number, a0: number, a1: number, text: string, k = 1, color = PAPER_ADD) => {
  if (k <= 0.02) return;
  const pts = arc2(c, r, a0, lerp(a0, a1, k), 16);
  pl(s, pts, color, false, 1.2);
  if (k > 0.95) {
    head(s, pts[2], pts[0], color);
    head(s, pts[pts.length - 3], pts[pts.length - 1], color);
    const m = arc2(c, r + 2.2, (a0 + a1) / 2, (a0 + a1) / 2, 1)[0];
    ptext(s, m[0], m[1], text, color);
  }
};
/** The part's front view: a plate with a round end, two holes. At o, scaled by f. */
const PLATE: V2[] = [[-16, -7], [10, -7], ...arc2([10, 0], 7, -90, 90, 14).slice(1, -1), [10, 7], [-16, 7]];
const plateView = (s: Scene, o: V2 = [0, 0], f = 1, color = PAPER_INK) => {
  const at = ([x, y]: V2): V2 => [o[0] + x * f, o[1] + y * f];
  pl(s, PLATE.map(at), color, true, 1.6);
  pl(s, arc2([-8, 0], 3, 0, 360, 20).map(at), color, true, 1.4);
  pl(s, arc2([10, 0], 3, 0, 360, 20).map(at), color, true, 1.4);
};
/** The part seen from above: a thin strip, its holes as hidden lines. */
const stripView = (s: Scene, o: V2, f = 1, color = PAPER_INK, hidden = true) => {
  const at = ([x, y]: V2): V2 => [o[0] + x * f, o[1] + y * f];
  pl(s, [at([-16, -2]), at([17, -2]), at([17, 2]), at([-16, 2])], color, true, 1.6);
  if (hidden) for (const x of [-11, -5, 7, 13]) pl(s, [at([x, -2]), at([x, 2])], color, false, 0.9, true);
};
/** A sheet scene: the plate's front view where the tool works on it. */
/** Where the plate's view sits on the sheet, and its scale. */
const V0: V2 = [-2, 3];
const VF = 0.8;
const sheetScene = (fn: (t: number, s: Scene, h: Hand) => void): Demo => (t, s) => {
  paper(s);
  plateView(s, V0, VF);
  fn(t, s, new Hand(s, t));
};
/** Where a point of the plate (as drawn at its full size) is on the sheet. */
const pv2 = (x: number, y: number): V2 => [V0[0] + x * VF, V0[1] + y * VF];
const pv = (x: number, y: number): V => pq(...pv2(x, y));

Object.assign(DEMOS, {
  // ---------------------------------------------------------------- Create and Modify: the newer ones
  draft: (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap the faces to tilt.");
    const a = h.tap(0.05, 0.18, [14, 0, 7]);
    const b = h.tap(0.22, 0.34, [0, -9, 7]);
    say(s, t, 0.38, "Then the fixed plane: the faces keep their size where they meet it.");
    const c = h.tap(0.42, 0.54, [21, -15, 0]);
    say(s, t, 0.6, "Type the angle: the faces lean in, so the part comes out of its mould.");
    const k = c ? span(t, 0.64, 0.86) : 0;
    h.away(0.6);
    const d = 4.5 * k;
    frustum(s, rect(-14, -9, 14, 9, 0), [[-14, -9 + d, 12], [14 - d, -9 + d, 12], [14 - d, 9, 12], [-14, 9, 12]], GREY, (i) => (i === 1 && a) || (i === 0 && b) ? (k > 0.02 ? ADD : PICK) : undefined);
    if (c && k < 0.98) sheet(s, rect(-22, -16, 22, 16, 0.05), true, 0.18);
    if (k > 0.3) s.text([20, -3, 6], `${Math.round(16 * k)}°`, PICK);
  },
  pipe: (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    const path: V[] = [[-20, 4, 5], [-2, 4, 5]];
    for (let i = 1; i <= 8; i++) path.push([-2 + 8 * Math.sin((i / 8) * (Math.PI / 2)), 4, 13 - 8 * Math.cos((i / 8) * (Math.PI / 2))]);
    path.push([6, 4, 24]);
    say(s, t, 0, "Tap the line or the edges the pipe follows.");
    const on = h.tap(0.06, 0.24, [-12, 4, 5]);
    say(s, t, 0.3, "Type how wide it is - and how thick its wall, for a hollow one.");
    const k = on ? span(t, 0.34, 0.8) : 0;
    h.away(0.4);
    s.path(path, on ? PICK : INK, false, false, on ? 2.6 : 2, 6);
    const shown = along(path, lengthOf(path) * k);
    for (let i = 0; i + 1 < shown.length; i++) tube(s, shown[i], shown[i + 1], 3, ADD, { edge: false });
    if (k > 0.98) {
      const end = path[path.length - 1];
      s.disc([end[0], end[1]], 3, end[2] + 0.02, ADD, { layer: 2 });
      s.disc([end[0], end[1]], 2, end[2] + 0.05, DARK, { layer: 2.1 });
    }
  },
  pressPull: (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Press Pull: tap a face...");
    const on = h.tap(0.05, 0.2, [2, 0, 12]);
    say(s, t, 0.26, "...and drag: pulled out it grows, pushed in it cuts away.");
    const up = on ? h.drag(0.32, 0.56, [2, 0, 16], [2, 0, 24]) : 0;
    const down = t > 0.58 ? h.drag(0.64, 0.86, [2, 0, 24], [2, 0, 10]) : 0;
    h.away(0.9);
    const d = 8 * up - 12 * down;
    s.box([-13, -9, 0], [13, 9, 12 + Math.min(0, d)], on && Math.abs(d) < 0.2 ? PICK : GREY);
    if (d > 0.2) s.box([-13, -9, 12], [13, 9, 12 + d], ADD);
    if (d < -0.2) s.box([-13, -9, 12 + d], [13, 9, 12], CUT, { alpha: 0.35, layer: 1 });
    if (on) s.arrow([2, 0, 12 + d + 1], [2, 0, 12 + d + 7]);
  },
  splitFace: (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap the face to divide...");
    const a = h.tap(0.05, 0.2, [-6, 0, 12]);
    say(s, t, 0.26, "...then the line or plane that divides it.");
    const b = h.tap(0.3, 0.44, [3, 0, 12]);
    say(s, t, 0.5, "Two faces now: each can be pulled, tilted or coloured on its own.");
    const k = b ? span(t, 0.62, 0.86) : 0;
    h.away(0.54);
    s.box([-14, -9, 0], [14, 9, 12], GREY);
    if (a && !b) lit(s, rect(-14, -9, 14, 9, 12.02));
    if (b) {
      s.box([3, -9, 12], [14, 9, 12 + 5 * k], ADD);
      s.face(rect(-14, -9, 3, 9, 12.02), "#9aa6bf", { flat: true, layer: 1 });
    }
    s.line([3, -9, 12.05], [3, 9, 12.05], b ? LINE : INK, false, b ? 1.6 : 2.2, 6);
  },
  "prim-box": primitive("box"),
  "prim-cylinder": primitive("cylinder"),
  "prim-cone": primitive("cone"),
  "prim-sphere": primitive("sphere"),
  "prim-torus": primitive("torus"),
  "prim-coil": primitive("coil"),
  "prim-tube": primitive("tube"),
  "prim-prism": primitive("prism"),
  "prim-pyramid": primitive("pyramid"),
  "prim-wedge": primitive("wedge"),
  "prim-capsule": primitive("capsule"),
  "prim-ellipsoid": primitive("ellipsoid"),
  // ---------------------------------------------------------------- Inspect
  massProps: (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Physical Properties: tap a body...");
    const on = h.tap(0.06, 0.24, add([-8, 0, 12], mul(RIGHT, -8)));
    say(s, t, 0.3, "...its mass, volume, surface area and centre of mass, by its material.");
    say(s, t, 0.8, "...and its moments of inertia: about the centre, the principal ones and their axes.");
    h.away(0.34);
    s.moved((p) => add(p, mul(RIGHT, -8)), () => {
      s.box([-18, -8, 0], [2, 8, 12], on && t < 0.34 ? PICK : GREY);
      s.cyl([-8, 0], 3, 12, 18, on && t < 0.34 ? PICK : GREY);
    });
    if (!on || t < 0.34) return;
    const k = span(t, 0.36, 0.5);
    const c: V = add([-8, 0, 6.6], mul(RIGHT, -8));
    s.line(add(c, [-4, 0, 0]), add(c, [4, 0, 0]), PICK, false, 1.6, 9);
    s.line(add(c, [0, 0, -4]), add(c, [0, 0, 4]), PICK, false, 1.6, 9);
    spot(s, c);
    const q = onCard(add(mul(RIGHT, 21), [0, 0, 10]));
    card(s, q, -12 * k, -12 * k, 12 * k, 12 * k);
    if (k > 0.95) {
      const rows = ["PLA", "41 g", "33 cm³", "62 cm²", "I 5.1 kg·mm²"];
      rows.forEach((r, i) => {
        if (t > 0.52 + i * 0.07) s.text(q(0, 8.2 - i * 4.4), r, i === 4 ? ADD : i ? "#fff" : PICK, "rgba(0,0,0,0)");
      });
      // (The principal axes, through the centre of mass.)
      const a = span(t, 0.8, 0.95);
      if (a > 0) s.arrow(c, add(c, [0, 0, 10 * a]), ADD);
      if (a > 0) s.arrow(c, add(c, mul(RIGHT, 8 * a)), ADD);
    }
  },
  stackup: (t: number, s: Scene) => {
    // A housing with a part and a spacer in it: their sizes wobble within their limits, and the gap left with them.
    ground(s);
    say(s, t, 0, "Tolerance stack-up: type the chain of sizes - the housing adds, what sits in it takes away...");
    say(s, t, 0.5, "...the gap at the end: its worst case, its statistical range, and which size spreads it most.");
    const w = Math.sin(t * Math.PI * 6) * (t > 0.2 ? 1 : 0);
    s.box([-20, -6, 0], [-18, 6, 8], GREY);
    s.box([18, -6, 0], [20, 6, 8], GREY);
    s.box([-20, -6, -2], [20, 6, 0], GREY);
    const a = 15 + 1.2 * w, b = 17 - 1.2 * Math.cos(t * Math.PI * 5);
    s.box([-18, -5, 0], [-18 + a, 5, 7], PICK);
    s.box([-18 + a, -5, 0], [-18 + a + b, 5, 6], "#6b8fd6");
    const g0 = -18 + a + b;
    if (t > 0.3) {
      s.arrow([g0, 0, 9], [18, 0, 9], ADD);
      s.arrow([18, 0, 9], [g0, 0, 9], ADD);
      s.text([(g0 + 18) / 2, 0, 13], `${(18 - g0).toFixed(1)}`, ADD);
    }
  },
  dualDims: (t: number, s: Scene) => {
    // A drawing's dimension: millimetres over the line, then the same in inches under it.
    say(s, t, 0, "Dual dimensions: every length in millimetres...");
    say(s, t, 0.45, "...and in inches too - in brackets after it, or under the line.");
    const q = onCard([0, 0, 8]);
    card(s, q, -18, -12, 18, 12, "#f4f1e8", -1);
    s.path([q(-12, -9), q(12, -9), q(12, -1), q(-12, -1)], "#1d2433", false, true, 1.6, 2);
    s.path([q(-12, 5), q(12, 5)], "#1d2433", false, false, 0.8, 2);
    for (const x of [-12, 12]) s.path([q(x, -0.4), q(x, 6.4)], "#1d2433", false, false, 0.8, 2);
    s.text(q(0, 7.6), "50.8", "#1d2433", "rgba(0,0,0,0)");
    if (t > 0.5) s.text(q(0, 2.4), "[2″]", "#178a4a", "rgba(0,0,0,0)");
  },
  stlDecimate: (t: number, s: Scene) => {
    // A plate's top, meshed finely, its triangles thinned out where it is flat - its rounded end keeps its own.
    ground(s);
    say(s, t, 0, "STL triangles kept: a part meshed finely has many triangles where it is flat...");
    say(s, t, 0.45, "...thinned out there, the rounded end kept as it was: a smaller file, the same shape.");
    s.box([-16, -8, 0], [8, 8, 4], GREY);
    s.cyl([8, 0], 8, 0, 4, GREY);
    const k = span(t, 0.45, 0.8);
    const n = Math.max(1, Math.round(lerp(12, 1, k)));
    const W = "#1d2433";
    // (The flat top: a grid of triangles, fewer as it goes.)
    for (let i = 0; i <= n; i++) {
      const x = -16 + (24 * i) / n;
      s.line([x, -8, 4.02], [x, 8, 4.02], W, false, 0.6, 5);
    }
    for (let j = 0; j <= Math.max(1, Math.round(n / 2)); j++) {
      const y = -8 + (16 * j) / Math.max(1, Math.round(n / 2));
      s.line([-16, y, 4.02], [8, y, 4.02], W, false, 0.6, 5);
    }
    for (let i = 0; i < n; i++) s.line([-16 + (24 * i) / n, -8, 4.02], [-16 + (24 * (i + 1)) / n, 8, 4.02], W, false, 0.6, 5);
    // (The round end: its fan of triangles stays.)
    for (let a = -90; a <= 90; a += 15) s.line([8, 0, 4.02], [8 + 8 * Math.cos((a * Math.PI) / 180), 8 * Math.sin((a * Math.PI) / 180), 4.02], PICK, false, 0.6, 5);
    s.text([0, 0, 12], k > 0.98 ? "1 214 ▲" : `${Math.round(lerp(4860, 1214, k))} ▲`, k > 0.98 ? ADD : "#ffffff");
  },
  texture: (t: number, s: Scene) => {
    // A smooth block, then its sides roughened point by point: a fuzzy skin, the bottom left flat on the bed.
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Surface Structure: tap the part or its faces - a pattern from the list, fuzzy skin, or bumps from a picture...");
    say(s, t, 0.5, "...shown on it as you set it, and put into the STL and 3MF files; the bottom stays flat.");
    const on = h.tap(0.06, 0.2, [0, -8, 8]);
    h.away(0.3);
    s.box([-12, -8, 0], [12, 8, 12], on && t < 0.3 ? PICK : GREY);
    const k = span(t, 0.32, 0.7);
    if (k <= 0) return;
    // (Specks over the sides and the top: more of them as it goes.)
    const n = Math.round(160 * k);
    for (let i = 0; i < n; i++) {
      const r1 = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1, r2 = Math.abs(Math.sin(i * 78.233) * 12543.21) % 1, side = i % 3;
      const p: V = side === 0 ? [-12 + 24 * r1, -8.05, 12 * r2] : side === 1 ? [12.05, -8 + 16 * r1, 12 * r2] : [-12 + 24 * r1, -8 + 16 * r2, 12.05];
      const d = 0.6;
      s.line(p, side === 0 ? add(p, [d, 0, d]) : side === 1 ? add(p, [0, d, d]) : add(p, [d, d, 0]), i % 2 ? "#ffffff" : "#5b6270", false, 1.3, 6);
    }
  },
  interference: (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Interference: finds where bodies overlap.");
    const go = h.tap(0.1, 0.3, [24, -22, 0]);
    say(s, t, 0.36, "Each pair that overlaps is listed - tap one to see it and its size.");
    const k = go ? span(t, 0.38, 0.6) : 0;
    h.away(0.4);
    s.box([-16, -9, 0], [4, 9, 14], GREY, { alpha: 1 - 0.65 * k });
    s.cyl([6, 0], 10, 0, 14, "#7f9ccc", { alpha: 1 - 0.65 * k });
    if (k > 0.05) {
      const lens = circle([6, 0], 10, 0, 36).filter((p) => p[0] <= 4.001 && Math.abs(p[1]) < 9.8);
      const poly: V[] = [[4, -9.8, 0], ...lens, [4, 9.8, 0]];
      s.prism(poly, [0, 0, 14], CUT, { round: (i) => i < poly.length - 1, layer: 2 });
      if (k > 0.95) s.text([0, 0, 21], "1.1 cm³", CUT);
    }
  },
  // ---------------------------------------------------------------- what a pick offers
  editSketch: (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Edit Sketch: tap a face made from a sketch...");
    const on = h.tap(0.06, 0.24, [0, 0, 10]);
    say(s, t, 0.3, "...its sketch opens. Change it: the body follows.");
    const k = on ? h.drag(0.44, 0.78, [12, 8, 0.4], [17, 12, 0.4]) : 0;
    h.away(0.84);
    const [x1, y1] = [12 + 5 * k, 8 + 4 * k];
    s.box([-12, -8, 0], [12, 8, 10], on && t < 0.3 ? PICK : GREY, { alpha: on && t > 0.3 ? 0.35 : 1 });
    if (k > 0.02) s.box([-12, -8, 0], [x1, y1, 10], ADD, { alpha: 0.3, layer: -0.5 });
    if (on && t > 0.3) {
      s.face(rect(-18, -14, 20, 16, 0.2), "#4d6ea8", { flat: true, alpha: 0.35, layer: -1 });
      ink(s, rect(-12, -8, x1, y1, Z), INK, true);
      spot(s, p2(x1, y1));
    }
  },
  sketch3d: (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    s.box([-16, -8, 0], [2, 8, 10], GREY);
    s.box([8, -6, 0], [20, 6, 16], GREY);
    const pts: V[] = [[2, -8, 10], [8, -6, 16], [20, 6, 16], [14, 0, 24]];
    say(s, t, 0, "3D Sketch: tap corners and points on the model, or in space...");
    const n = pts.filter((p, i) => h.tap(0.06 + i * 0.16, 0.16 + i * 0.16, p)).length;
    say(s, t, 0.68, "...lines join them with no plane needed: a path for a pipe or a sweep.");
    h.away(0.72);
    if (n > 1) s.path(pts.slice(0, n), INK, false, false, 2.6, 7);
    pts.slice(0, n).forEach((p) => spot(s, p));
  },
  component: (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap the bodies that belong together...");
    const a = h.tap(0.05, 0.18, [-10, 0, 8]);
    const b = h.tap(0.24, 0.36, [8, 0, 14]);
    say(s, t, 0.42, "Create Component: they become one part - listed, moved and copied together.");
    const k = b ? span(t, 0.46, 0.6) : 0;
    const m = b ? span(t, 0.66, 0.9) : 0;
    h.away(0.44);
    s.moved((q) => add(q, [0, 6 * m, 0]), () => {
      s.box([-16, -6, 0], [-4, 6, 8], a && k < 0.5 ? PICK : k > 0.5 ? "#7f9ccc" : GREY);
      s.cyl([8, 0], 5, 0, 14, b && k < 0.5 ? PICK : k > 0.5 ? "#7f9ccc" : GREY);
      if (k > 0.05) {
        const [lo, hi] = [rect(-18, -8, 15, 8, 0), rect(-18, -8, 15, 8, 17 * k)];
        s.path(lo, BLUE, true, true, 1.4, 7);
        s.path(hi, BLUE, true, true, 1.4, 7);
        for (let i = 0; i < 4; i++) s.line(lo[i], hi[i], BLUE, true, 1.4, 7);
        if (k > 0.95) s.text([-1, 0, 21], "Component 1", BLUE);
      }
    });
  },
  // ---------------------------------------------------------------- buttons at the sides
  "ui-autoSizes": (t: number, s: Scene) => {
    ground(s);
    say(s, t, 0, "Sizes on the model: what is picked shows its length, width and height.");
    s.box([-14, -9, 0], [14, 9, 11], GREY);
    const k = [span(t, 0.2, 0.36), span(t, 0.4, 0.56), span(t, 0.6, 0.76)];
    if (k[0] > 0.02) {
      s.line([-14, -13, 0], [lerp(-14, 14, k[0]), -13, 0], PICK, false, 1.8, 7);
      if (k[0] > 0.95) s.text([0, -13, 0], "28", PICK);
    }
    if (k[1] > 0.02) {
      s.line([18, -9, 0], [18, lerp(-9, 9, k[1]), 0], PICK, false, 1.8, 7);
      if (k[1] > 0.95) s.text([18, 0, 0], "18", PICK);
    }
    if (k[2] > 0.02) {
      s.line([14, -13, 0], [14, -13, 11 * k[2]], PICK, false, 1.8, 7);
      if (k[2] > 0.95) s.text([14, -13, 5.5], "11", PICK);
    }
  },
  "ui-selFilter": (t: number, s: Scene) => {
    ground(s);
    const h = new Hand(s, t);
    const faces = t < 0.5;
    say(s, t, 0, "Selection filter: Faces only - a tap picks the face, never its edges.");
    say(s, t, 0.5, "Edges only: the same tap picks the edge nearest it.");
    h.tap(0.12, 0.3, [9, -2, 12]);
    if (t > 0.5) h.tap(0.58, 0.74, [10, -4, 12]);
    h.away(0.9);
    s.box([-13, -9, 0], [13, 9, 12], GREY);
    if (faces && t > 0.3) lit(s, rect(-13, -9, 13, 9, 12.02));
    if (!faces && t > 0.74) s.line([13, -9, 12], [13, 9, 12], PICK, false, 3.4, 7);
    s.text([0, 0, 23], faces ? "Faces" : "Edges", PICK);
  },
  "ui-calculator": (t: number, s: Scene) => {
    // A small calculator facing us: keys tapped one by one, the sum worked out, copied.
    say(s, t, 0, "Calculator: work a size out...");
    say(s, t, 0.62, "...then copy it, and paste it in any size box.");
    const q = onCard([0, 0, 8]);
    card(s, q, -13, -15, 13, 15, "#2b2e35", -1);
    card(s, q, -11, 7, 11, 13, "#11151b", 0);
    const keys = ["7", "8", "9", "÷", "4", "5", "6", "×", "1", "2", "3", "−", "0", ".", "=", "+"];
    keys.forEach((_, i) => card(s, q, -11 + (i % 4) * 5.6, 1 - Math.floor(i / 4) * 4.4 - 3.4, -11 + (i % 4) * 5.6 + 4.8, 1 - Math.floor(i / 4) * 4.4, i % 4 === 3 || i === 14 ? "#3f5f99" : "#454a54", 1));
    const h = new Hand(s, t);
    const press = [9, 3, 7, 14];
    const at = (i: number): V => q(-11 + (i % 4) * 5.6 + 2.4, 1 - Math.floor(i / 4) * 4.4 - 1.7);
    const done = press.filter((k, i) => h.tap(0.08 + i * 0.12, 0.16 + i * 0.12, at(k))).length;
    const copied = h.tap(0.66, 0.78, q(8, 10));
    h.away(0.88);
    const shown = ["", "12", "12×", "12×3", "36"][done];
    if (shown) s.text(q(2, 10), shown, "#ffffff", "rgba(0,0,0,0)");
    if (copied) s.text(q(0, 18), "36 - copied", ADD);
  },
  "ui-repeat": (t: number, s: Scene) => {
    // A post extruded; then Enter (or the right button over nothing) - Extrude again, on the next circle.
    ground(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Extrude done...");
    say(s, t, 0.34, "...Enter, or the right button over nothing: Repeat - the same tool again, for the next one.");
    s.box([-14, -9, 0], [14, 9, 4], GREY);
    s.cyl([-7, 0], 3, 4, 13, GREY);
    const again = h.tap(0.36, 0.5, [8, 12, 4]);
    if (again && t < 0.62) s.text([8, 12, 10], "Repeat: Extrude", ADD);
    const k = again ? span(t, 0.62, 0.86) : 0;
    h.away(0.9);
    if (k < 0.02) s.path(circle([7, 0], 3, 4.02, 24), PICK, false, true, 2, 7);
    else s.cyl([7, 0], 3, 4, 4 + 9 * k, k > 0.98 ? GREY : ADD);
  },
  renameBodies: (t: number, s: Scene) => {
    // Three legs picked, one pattern typed: each gets its new name and number at once.
    ground(s);
    say(s, t, 0, "Rename bodies: pick them, type a pattern - {n} counts up...");
    say(s, t, 0.5, "...and every one is renamed at once: Leg 1, Leg 2, Leg 3.");
    const done = t > 0.5;
    [-12, 0, 12].forEach((x, i) => {
      s.box([x - 3, -3, 0], [x + 3, 3, 12], t > 0.12 ? PICK : GREY);
      s.text([x, 0, 17], done ? `Leg ${i + 1}` : `Body ${i + 4}`, done ? ADD : "#1d2433");
    });
    if (t > 0.22 && !done) s.text([0, -14, 0], "Leg {n}", "#ffffff", "#2b2e35");
  },
  "ui-ribbon": (t: number, s: Scene) => {
    // The ribbon across the top edge: the top bar with More's things on it, then the tabs - one kind of work each -
    // and the groups of the one picked. A tab tapped: its groups come up.
    say(s, t, 0, "The ribbon runs across the top: one tab for each kind of work - Sketch, Solid, Sheet Metal, Assembly...");
    say(s, t, 0.55, "...and More's own things (settings, bars, fullscreen) stand on the bar above it.");
    const q = onCard([0, 0, 8]);
    const h = new Hand(s, t);
    card(s, q, -24, -15, 24, 15, "#1d2027", -2);
    // (The band: flush with the top and both sides.)
    card(s, q, -24, 6, 24, 15, "#262a31", -1);
    card(s, q, -24, 11.6, 24, 15, "#2f343c", 0);
    const tabs = ["Sketch", "Solid", "Sheet Metal"];
    const tapped = h.tap(0.3, 0.42, q(11, 9.6));
    const on = tapped ? 2 : 1;
    tabs.forEach((n, i) => {
      const x = -15 + i * 13;
      if (i === on) card(s, q, x - 5, 8.9, x + 5, 9.3, ADD, 2);
      s.text(q(x, 10.2), tr(n), i === on ? "#ffffff" : "#9aa2b0", undefined, true);
    });
    // The groups of the open tab: a few buttons each.
    const n = on === 2 ? 3 : 5;
    for (let i = 0; i < n; i++) card(s, q, -22 + i * 5, 6.6, -18.5 + i * 5, 8.6, on === 2 ? "#6b7280" : PICK, 2);
    // More's things on the top bar.
    if (t > 0.55) ["⚙", "▭", "⛶"].forEach((g, i) => s.text(q(8 + i * 5, 13.3), g, ADD, undefined, true));
    h.away(0.5);
  },
  "ui-ribbon-arrange": (t: number, s: Scene) => {
    // The ribbon's ✎ tapped: its buttons come loose (× on each) - one dragged along its group to a new place, another
    // taken off with ×; ✓ (or Esc, or a tap off the ribbon) when done.
    say(s, t, 0, "Tap ✎ on the ribbon (or right-click it: Arrange the tools...): drag a button to its new place...");
    say(s, t, 0.55, "...× takes one off; ✓, Esc or a tap off the ribbon when done.");
    const q = onCard([0, 0, 8]);
    const h = new Hand(s, t);
    card(s, q, -24, -15, 24, 15, "#1d2027", -2);
    card(s, q, -24, 4, 24, 15, "#262a31", -1);
    const loose = h.tap(0.04, 0.12, q(20, 12.6)) && t < 0.92;
    s.text(q(20, 12.6), loose ? "✓" : "✎", loose ? ADD : "#9aa2b0", undefined, true);
    const k = loose ? h.drag(0.18, 0.45, q(-20, 8), q(-7, 8)) : t >= 0.92 ? 1 : 0;
    const gone = loose && h.tap(0.6, 0.7, q(1.6, 10.2));
    const xs = [-20, -15, -10, -5, 0];
    // (The first goes to the third place; the two after it move up one each.)
    const xOf = (i: number) => (i === 0 ? lerp(xs[0], xs[2], k) : i === 1 || i === 2 ? lerp(xs[i], xs[i - 1], k) : xs[i]);
    xs.forEach((_, i) => {
      if (i === 4 && (gone || t >= 0.92)) return;
      const x = xOf(i);
      card(s, q, x - 2, 6.3, x + 2, 9.7, i === 0 ? PICK : "#6b7280", 2);
      if (loose) {
        s.path([q(x - 2.3, 6), q(x + 2.3, 6), q(x + 2.3, 10), q(x - 2.3, 10)], ADD, true, true, 0.8, 8);
        s.text(q(x + 1.6, 10.2), "×", CUT, undefined, true);
      }
    });
    h.away(0.94);
  },
  "ui-bars": (t: number, s: Scene) => {
    // A side bar of four buttons: one held and dragged lower, then the whole bar by its grip to the other edge.
    say(s, t, 0, "Hold a button: the bar comes loose - drag the button to its new place, + adds any tool or setting.");
    say(s, t, 0.5, "Unlocked: drag the bar by its grip - to an edge, or anywhere.");
    const q0 = onCard([0, 0, 8]);
    const h = new Hand(s, t);
    const move = t > 0.5 ? h.drag(0.58, 0.84, q0(-14, 13), q0(12, 13)) : 0;
    const q = (x: number, y: number) => q0(x + 26 * move, y);
    // (The screen behind it.)
    card(s, q0, -22, -15, 22, 15, "#1d2027", -2);
    card(s, q, -18, -12, -10, 14, "#2b2e35", -1);
    const loose = t > 0.12 && t < 0.5;
    if (loose) s.path([q(-18.5, -12.5), q(-9.5, -12.5), q(-9.5, 14.5), q(-18.5, 14.5)], ADD, true, true, 1.2, 8);
    // Grip dots at the top.
    for (const dx of [-15.5, -14, -12.5]) card(s, q, dx, 12, dx + 0.8, 12.8, "#9aa2b0", 1);
    const held = h.tap(0.04, 0.12, q0(-14, 6.5));
    const k = held && t < 0.5 ? h.drag(0.18, 0.4, q0(-14, 6.5), q0(-14, -3.5)) : t >= 0.5 ? 1 : 0;
    const slots = [6.5, 1.5, -3.5, -8.5];
    const colors = [PICK, "#6b7280", "#6b7280", "#6b7280"];
    // (The first goes to the third place; the two under it come up one each.)
    const yOf = (i: number) => (i === 0 ? lerp(slots[0], slots[2], k) : i === 1 || i === 2 ? lerp(slots[i], slots[i - 1], k) : slots[i]);
    colors.forEach((c, i) => card(s, q, -16.5, yOf(i) - 1.8, -11.5, yOf(i) + 1.8, c, 2));
    if (loose) s.text(q(-14, -12), "+", ADD);
    if (t > 0.86) s.text(q0(12, -14), "docked", ADD);
  },
  // ---------------------------------------------------------------- a sketch's
  "sk-slot": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Tap the centre of one end, then of the other...");
    const a = h.tap(0.05, 0.2, p2(-9, 0));
    const k = a ? h.drag(0.26, 0.48, p2(-9, 0), p2(9, 0)) : 0;
    say(s, t, 0.54, "...then how wide: a slot, its ends round.");
    const w = t > 0.52 ? h.drag(0.6, 0.82, p2(0, 0.5), p2(0, 5)) : 0;
    h.away(0.88);
    if (a) spot(s, p2(-9, 0));
    if (k > 0.02) s.path([p2(-9, 0), p2(-9 + 18 * k, 0)], BLUE, true, false, 1.4, 5);
    if (w > 0.02) {
      const r = 5 * w;
      ink(s, [...arcPts([9, 0], r, -90, 90, 12), ...arcPts([-9, 0], r, 90, 270, 12)], INK, true);
    }
  },
  "sk-isoGrid": (t: number, s: Scene) => {
    // The isometric grid: lines upright and at 30° and 150°; a box's outline drawn corner to corner on it.
    pad(s);
    say(s, t, 0, "Isometric grid: lines upright and at 30° and 150° - the pointer jumps to their crossings...");
    say(s, t, 0.55, "...so a box's three faces are drawn corner to corner, true to scale.");
    const c = Math.cos(Math.PI / 6), st = 4;
    const at = (i: number, j: number): V => p2(i * st * c, i * st * 0.5 + j * st - 4);
    for (let i = -4; i <= 4; i++) ink(s, [p2(i * st * c, -14), p2(i * st * c, 14)], "#9fb6dd", false, 0.8);
    for (let j = -6; j <= 6; j++) {
      const y = j * st - 4;
      for (const m of [Math.tan(Math.PI / 6), -Math.tan(Math.PI / 6)]) {
        // (Kept on the pad: from where it comes in to where it goes out.)
        const xs = [(-14.5 - y) / m, (14.5 - y) / m].sort((a, b) => a - b);
        const x0 = Math.max(-16, xs[0]), x1 = Math.min(16, xs[1]);
        if (x1 > x0) ink(s, [p2(x0, y + m * x0), p2(x1, y + m * x1)], "#9fb6dd", false, 0.8);
      }
    }
    const h = new Hand(s, t);
    const box = [at(0, 0), at(2, -1), at(2, 1), at(0, 2), at(-2, 1), at(-2, -1), at(0, 0)];
    const k = h.tap(0.08, 0.16, box[0]) ? h.drag(0.2, 0.8, box[0], box[6]) : 0;
    h.away(0.88);
    if (k > 0.01) ink(s, part(box, k), PICK);
    if (k > 0.98) {
      ink(s, [at(0, 0), at(0, 2)], PICK);
      box.slice(0, 6).forEach((q) => spot(s, q));
    }
  },
  "sk-point": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    ink(s, [p2(-14, -8), p2(14, -8)]);
    ink(s, circle([6, 4], 5, Z, 28), INK, true);
    say(s, t, 0, "Tap to place points: for holes, for lines to snap to, anywhere on the sketch.");
    const pts = [p2(-8, 5), p2(-14, -8), p2(6, 4)];
    const n = pts.filter((p, i) => h.tap(0.08 + i * 0.24, 0.24 + i * 0.24, p)).length;
    h.away(0.84);
    pts.slice(0, n).forEach((p) => spot(s, p));
  },
  "sk-dimension": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Dimension: tap a line, two points, or a circle...");
    const a = h.tap(0.06, 0.24, p2(0, -7));
    say(s, t, 0.3, "...put the size beside it and type a value: the sketch changes to it.");
    const off = a ? h.drag(0.34, 0.5, p2(0, -7), p2(0, -12)) : 0;
    h.away(0.56);
    const len = lerp(20, 28, span(t, 0.62, 0.84));
    const x0 = -12;
    ink(s, [p2(x0, -7), p2(x0 + len, -7), p2(x0 + len, 7), p2(x0, 7)], INK, true);
    if (a) ink(s, [p2(x0, -7), p2(x0 + len, -7)], PICK, false, 2.8);
    if (off > 0.05) {
      const y = -7 - 5 * off;
      s.line(p2(x0, y), p2(x0 + len, y), PICK, false, 1.4, 6);
      s.text(p2(x0 + len / 2, y), t > 0.62 ? `${Math.round(len)}` : "20", PICK);
    }
  },
  "sk-skview": (t: number, s: Scene) => {
    ground(s);
    const mode = t < 0.34 ? 0 : t < 0.67 ? 1 : 2;
    say(s, t, 0, "View: while sketching on a body, show it as it is...");
    say(s, t, 0.34, "...see-through, to draw over what is behind...");
    say(s, t, 0.67, "...or hidden, the sketch alone.");
    if (mode < 2) s.box([-15, -10, 0], [15, 10, 10], GREY, { alpha: mode ? 0.3 : 1 });
    if (mode < 2) s.cyl([6, 0], 4, -0.01, 10, "#7d838e", { alpha: mode ? 0.25 : 0 });
    s.face(rect(-15, -10, 15, 10, 10.1), "#4d6ea8", { flat: true, alpha: 0.35, layer: 3 });
    s.path(circle([-5, 0], 5, 10.3, 28), INK, false, true, 2.2, 7);
    s.text([0, 0, 22], ["As they are", "See-through", "Hidden"][mode]);
  },
  "sk-osnap": (t: number, s: Scene) => {
    pad(s);
    const h = new Hand(s, t);
    ink(s, [p2(-14, -6), p2(2, -6)]);
    ink(s, circle([9, 5], 5, Z, 28), INK, true);
    say(s, t, 0, "OSNAP: near an end, a centre or a crossing, the pointer jumps to it...");
    const a = h.tap(0.1, 0.32, p2(2.6, -5.4));
    say(s, t, 0.4, "...so a line starts and ends exactly there.");
    const b = a ? h.drag(0.44, 0.74, p2(2, -6), p2(9.4, 5.4)) : 0;
    h.away(0.84);
    // (The marks: a square on an end, a small circle on a centre.)
    if (t > 0.2) s.path([p2(0.8, -7.2), p2(3.2, -7.2), p2(3.2, -4.8), p2(0.8, -4.8)], PICK, false, true, 1.6, 7);
    if (b > 0.7) s.path(circle([9, 5], 1.4, Z, 12), PICK, false, true, 1.6, 7);
    if (b > 0.02) ink(s, [p2(2, -6), p2(2 + 7 * (b > 0.95 ? 1 : b), -6 + 11 * (b > 0.95 ? 1 : b))], b > 0.95 ? ADD : INK);
  },
  "sk-autoDims": (t: number, s: Scene) => {
    pad(s);
    say(s, t, 0, "Auto Dimension: every line and circle given its size at once.");
    ink(s, rect(-14, -8, 6, 6, Z), INK, true);
    ink(s, circle([12, -1], 4, Z, 28), INK, true);
    const k = [span(t, 0.2, 0.34), span(t, 0.38, 0.52), span(t, 0.56, 0.7)];
    if (k[0] > 0.02) s.line(p2(-14, -11), p2(lerp(-14, 6, k[0]), -11), PICK, false, 1.4, 6);
    if (k[0] > 0.95) s.text(p2(-4, -11), "20", PICK);
    if (k[1] > 0.02) s.line(p2(-17, -8), p2(-17, lerp(-8, 6, k[1])), PICK, false, 1.4, 6);
    if (k[1] > 0.95) s.text(p2(-17, -1), "14", PICK);
    if (k[2] > 0.02) s.line(p2(12, -1), p2(12 + 4 * k[2] * 0.7, -1 + 4 * k[2] * 0.7), PICK, false, 1.4, 6);
    if (k[2] > 0.95) s.text(p2(16, 4), "Ø8", PICK);
  },
  // ---------------------------------------------------------------- the drawing sheet
  "dw-base": (t: number, s: Scene) => {
    paper(s);
    const h = new Hand(s, t);
    say(s, t, 0, "Base View: pick the part and how it is seen...");
    say(s, t, 0.34, "...then tap the sheet where its view goes.");
    const k = h.drag(0.3, 0.7, pq(14, -8), pq(-2, 1));
    const on = t > 0.74;
    h.away(0.8);
    if (t > 0.26) plateView(s, [lerp(14, -2, k), lerp(-8, 1, k)], 1, on ? PAPER_INK : PAPER_BLUE);
  },
  "dw-projection": (t: number, s: Scene) => {
    paper(s);
    plateView(s, [-2, 5]);
    const h = new Hand(s, t);
    say(s, t, 0, "Projected View: tap a view...");
    const on = h.tap(0.06, 0.22, pq(-12, 5));
    say(s, t, 0.28, "...then drag above, below or beside it: the part seen from there.");
    const k = on ? h.drag(0.34, 0.7, pq(-2, 2), pq(-2, -9)) : 0;
    h.away(0.78);
    if (on && t < 0.3) pl(s, PLATE.map(([x, y]) => [x - 2, y + 5] as V2), PAPER_PICK, true, 2.2);
    if (k > 0.05) stripView(s, [-2, lerp(2, -9, k)], 1, k > 0.98 ? PAPER_ADD : PAPER_BLUE);
    if (k > 0.05) pl(s, [[-18, -2], [-18, -9 - 2 * k]], "#9aa1ad", false, 0.7, true);
  },
  "dw-section": (t: number, s: Scene) => {
    paper(s);
    plateView(s, [-9, 2], 0.8);
    const h = new Hand(s, t);
    say(s, t, 0, "Section View: tap two points for the cutting line...");
    const a = h.tap(0.05, 0.18, pq(-9 - 8 * 0.8, 10));
    const b = a ? h.drag(0.22, 0.42, pq(-9 - 8 * 0.8, 10), pq(-9 - 8 * 0.8, -6)) : 0;
    say(s, t, 0.48, "...then place the view: the part as cut there, the cut hatched.");
    const k = b > 0.98 ? h.drag(0.52, 0.8, pq(-12, -2), pq(15, 2)) : 0;
    h.away(0.86);
    const x = -9 - 8 * 0.8;
    if (b > 0.02) pl(s, [[x, 10], [x, lerp(10, -6, b)]], PAPER_BLUE, false, 1.5, true);
    if (b > 0.98) {
      ptext(s, x, 12, "A", PAPER_BLUE);
      ptext(s, x, -8, "A", PAPER_BLUE);
    }
    if (k > 0.05) {
      const cx = lerp(-12, 15, k);
      const c = k > 0.98 ? PAPER_ADD : PAPER_BLUE;
      // The section through the hole: two solid bars with the hole's gap between.
      // (Each bar 4 wide - the plate's thickness - hatched at 45°.)
      for (const [y0, y1] of [[-3.6, -0.4], [4.4, 7.6]] as V2[]) {
        pl(s, [[cx - 2, y0], [cx + 2, y0], [cx + 2, y1], [cx - 2, y1]], c, true, 1.5);
        for (let i = -4; i < 4; i++) {
          const a: V2 = [cx - 2, y0 + i * 0.9];
          const lo = Math.max(0, y0 - a[1]);
          const hi = Math.min(4, y1 - a[1]);
          if (hi > lo) pl(s, [[a[0] + lo, a[1] + lo], [a[0] + hi, a[1] + hi]], c, false, 0.7);
        }
      }
      if (k > 0.98) ptext(s, cx, -6.5, "A-A", PAPER_ADD);
    }
  },
  "dw-detail": (t: number, s: Scene) => {
    paper(s);
    plateView(s, [-10, 2], 0.75);
    const h = new Hand(s, t);
    say(s, t, 0, "Detail View: tap the middle of what to enlarge, drag its size...");
    // (Round the plate's round end: its middle at (13, 4) of the part, 5 across on the sheet.)
    const DC: V2 = [13, 4];
    const R = 5 / 0.75;
    const c: V2 = [-10 + DC[0] * 0.75, 2 + DC[1] * 0.75];
    const a = h.tap(0.05, 0.2, pq(...c));
    const r = a ? h.drag(0.24, 0.44, pq(...c), pq(c[0] + 5, c[1])) : 0;
    say(s, t, 0.5, "...then place it: that part drawn bigger, with its own scale.");
    const k = r > 0.98 ? span(t, 0.54, 0.8) : 0;
    h.away(0.5);
    if (r > 0.02) pl(s, arc2(c, 5 * r, 0, 360, 24), PAPER_BLUE, true, 1.2, true);
    if (r > 0.98) ptext(s, c[0] - 4, c[1] + 6, "B", PAPER_BLUE);
    if (k > 0.05) {
      const o: V2 = [lerp(c[0], 13, k), lerp(c[1], -1, k)];
      const f = lerp(0.75, 1.5, k);
      const inside = (p: V2) => Math.hypot(p[0] - DC[0], p[1] - DC[1]) <= R;
      const at = ([x, y]: V2): V2 => [o[0] + (x - DC[0]) * f, o[1] + (y - DC[1]) * f];
      const col = k > 0.98 ? PAPER_ADD : PAPER_BLUE;
      pl(s, PLATE.filter(inside).map(at), col, false, 1.6);
      pl(s, arc2([10, 0], 3, 225, 585, 28).filter(inside).map(at), col, false, 1.4);
      pl(s, arc2(DC, R, 0, 360, 28).map(at), col, true, 1, true);
      if (k > 0.98) ptext(s, o[0], o[1] + R * f + 2, "B (2:1)", PAPER_ADD);
    }
  },
  "dw-hidden": (t: number, s: Scene) => {
    paper(s);
    const on = t > 0.4;
    say(s, t, 0, "Hidden lines: switched on, what is behind is drawn dashed.");
    plateView(s, [-2, 6], 0.9);
    stripView(s, [-2, -8], 0.9, PAPER_INK, on);
    if (t > 0.3) ptext(s, 18, -8, on ? "On" : "Off", on ? PAPER_ADD : "#8a909b");
  },
  "dw-length": sheetScene((t, s, h) => {
    say(s, t, 0, "Line Length: tap a line...");
    const on = h.tap(0.06, 0.24, pv(-4, 7));
    say(s, t, 0.3, "...then where its size goes.");
    const k = on ? h.drag(0.36, 0.66, pv(-4, 7), pv(-4, 11)) : 0;
    h.away(0.74);
    if (on) pl(s, [pv2(-16, 7), pv2(10, 7)], PAPER_PICK, false, 2.4);
    pdim(s, pv2(-16, 7), pv2(10, 7), 1 + 3 * k, "26", k > 0.02 ? 1 : 0);
  }),
  "dw-distance": sheetScene((t, s, h) => {
    say(s, t, 0, "Point-to-Point: tap two points...");
    const a = h.tap(0.05, 0.2, pv(-8, 0));
    const b = h.tap(0.26, 0.4, pv(10, 0));
    say(s, t, 0.46, "...then where the size goes: along them, across or up.");
    const k = b ? h.drag(0.5, 0.76, pv(1, 0), pv(1, -11)) : 0;
    h.away(0.82);
    if (a) spot(s, pv(-8, 0));
    if (b) spot(s, pv(10, 0));
    pdim(s, pv2(10, 0), pv2(-8, 0), 1 + 10 * k, "18", k > 0.02 ? 1 : 0);
  }),
  "dw-pointLine": sheetScene((t, s, h) => {
    say(s, t, 0, "Point-to-Line: tap a point, then a line - the distance square to it.");
    const a = h.tap(0.05, 0.2, pv(-8, 0));
    const b = h.tap(0.26, 0.42, pv(-16, -3));
    const k = b ? h.drag(0.5, 0.76, pv(-12, 0), pv(-12, -11)) : 0;
    h.away(0.82);
    if (a) spot(s, pv(-8, 0));
    if (b) pl(s, [pv2(-16, -7), pv2(-16, 7)], PAPER_PICK, false, 2.4);
    pdim(s, pv2(-8, 0), pv2(-16, 0), 1 + 10 * k, "8", k > 0.02 ? 1 : 0);
  }),
  "dw-lineLine": sheetScene((t, s, h) => {
    say(s, t, 0, "Line-to-Line: tap two lines side by side - the distance between them.");
    const a = h.tap(0.05, 0.2, pv(-4, 7));
    const b = h.tap(0.26, 0.42, pv(-4, -7));
    const k = b ? h.drag(0.5, 0.76, pv(-16, 0), pv(-21, 0)) : 0;
    h.away(0.82);
    if (a) pl(s, [pv2(-16, 7), pv2(10, 7)], PAPER_PICK, false, 2.4);
    if (b) pl(s, [pv2(-16, -7), pv2(10, -7)], PAPER_PICK, false, 2.4);
    pdim(s, pv2(-16, 7), pv2(-16, -7), -(1 + 4 * k), "14", k > 0.02 ? 1 : 0);
  }),
  "dw-minmax": sheetScene((t, s, h) => {
    say(s, t, 0, "Min-Max Distance: tap two circles - the nearest or the farthest between them.");
    const a = h.tap(0.05, 0.2, pv(-8, 3));
    const b = h.tap(0.26, 0.42, pv(10, 3));
    const far = t > 0.7;
    h.away(0.5);
    if (a) pl(s, arc2(pv2(-8, 0), 3 * VF, 0, 360, 20), PAPER_PICK, true, 2);
    if (b) pl(s, arc2(pv2(10, 0), 3 * VF, 0, 360, 20), PAPER_PICK, true, 2);
    if (b && t > 0.46) pdim(s, pv2(far ? 13 : 7, 0), pv2(far ? -11 : -5, 0), 11, far ? "24" : "12");
    if (b && t > 0.46) ptext(s, -14, -12, far ? "Max" : "Min", PAPER_BLUE);
  }),
  "dw-angle": (t: number, s: Scene) => {
    paper(s);
    const h = new Hand(s, t);
    // A wedge: its base and its slope.
    const A: V2 = [-14, -8], B: V2 = [12, -8], C: V2 = [-14, 7];
    pl(s, [A, B, C], PAPER_INK, true, 1.6);
    say(s, t, 0, "Line-to-Line Angle: tap two lines...");
    const a = h.tap(0.05, 0.2, pq(0, -8));
    const b = h.tap(0.26, 0.42, pq(-1, -0.5));
    say(s, t, 0.48, "...the angle between them, drawn as an arc.");
    h.away(0.52);
    if (a) pl(s, [A, B], PAPER_PICK, false, 2.4);
    if (b) pl(s, [B, C], PAPER_PICK, false, 2.4);
    pangle(s, B, 10, 180, 180 - 30, "30°", b ? span(t, 0.52, 0.76) : 0);
  },
  "dw-angle3": (t: number, s: Scene) => {
    paper(s);
    const h = new Hand(s, t);
    pl(s, [[-14, -8], [12, -8], [-14, 7]], PAPER_INK, true, 1.6);
    say(s, t, 0, "3-Point Angle: tap the corner, then a point on each side.");
    const pts: V2[] = [[12, -8], [-6, -8], [-6, 2.4]];
    const n = pts.filter((p, i) => h.tap(0.05 + i * 0.16, 0.16 + i * 0.16, pq(...p))).length;
    h.away(0.56);
    pts.slice(0, n).forEach((p) => spot(s, pq(...p)));
    pangle(s, [12, -8], 12, 180, 150, "30°", n === 3 ? span(t, 0.58, 0.8) : 0);
  },
  "dw-arcAngle": sheetScene((t, s, h) => {
    say(s, t, 0, "Arc Angle: tap an arc - how far round it goes.");
    const on = h.tap(0.06, 0.26, pv(17, 0));
    h.away(0.4);
    if (on) pl(s, arc2(pv2(10, 0), 7 * VF, -90, 90, 14), PAPER_PICK, false, 2.4);
    pangle(s, pv2(10, 0), 8.5, -90, 90, "180°", on ? span(t, 0.38, 0.7) : 0);
  }),
  "dw-radius": sheetScene((t, s, h) => {
    say(s, t, 0, "Radius: tap an arc, then where the size goes.");
    const on = h.tap(0.06, 0.24, pv(15, 5));
    const k = on ? span(t, 0.36, 0.66) : 0;
    h.away(0.4);
    if (on) pl(s, arc2(pv2(10, 0), 7 * VF, -90, 90, 14), PAPER_PICK, false, 2.4);
    if (k > 0.02) {
      const c = pv2(10, 0);
      const e: V2 = [c[0] + 7 * VF * Math.cos(Math.PI / 4), c[1] + 7 * VF * Math.sin(Math.PI / 4)];
      pl(s, [c, [lerp(c[0], e[0] + 4, k), lerp(c[1], e[1] + 4, k)]], PAPER_ADD, false, 1.2);
      if (k > 0.95) {
        head(s, c, e);
        ptext(s, e[0] + 5, e[1] + 5, "R7");
      }
    }
  }),
  "dw-diameter": sheetScene((t, s, h) => {
    say(s, t, 0, "Diameter: tap a circle, then where the size goes.");
    const on = h.tap(0.06, 0.24, pv(-5, 0));
    const k = on ? span(t, 0.36, 0.66) : 0;
    h.away(0.4);
    if (on) pl(s, arc2(pv2(-8, 0), 3 * VF, 0, 360, 20), PAPER_PICK, true, 2.2);
    if (k > 0.02) {
      const c = pv2(-8, 0);
      const d = 3 * VF * Math.SQRT1_2;
      pl(s, [[c[0] - d, c[1] - d], [lerp(c[0] - d, c[0] + d + 6, k), lerp(c[1] - d, c[1] + d + 6, k)]], PAPER_ADD, false, 1.2);
      if (k > 0.95) {
        head(s, c, [c[0] + d, c[1] + d]);
        head(s, c, [c[0] - d, c[1] - d]);
        ptext(s, c[0] + d + 7, c[1] + d + 7, "Ø6");
      }
    }
  }),
  "dw-arcLength": sheetScene((t, s, h) => {
    say(s, t, 0, "Arc Length: tap an arc - how long it is, measured round it.");
    const on = h.tap(0.06, 0.26, pv(17, 0));
    h.away(0.4);
    if (on) pl(s, arc2(pv2(10, 0), 7 * VF, -90, 90, 14), PAPER_PICK, false, 2.4);
    const k = on ? span(t, 0.38, 0.7) : 0;
    if (k > 0.02) {
      pl(s, arc2(pv2(10, 0), 8.5, -90, lerp(-90, 90, k), 16), PAPER_ADD, false, 1.2);
      if (k > 0.95) ptext(s, pv2(10, 0)[0] + 11, pv2(10, 0)[1] + 2.5, "⌒22");
    }
  }),
  "dw-baseline": sheetScene((t, s, h) => {
    say(s, t, 0, "Baseline: tap a size to start from, then the points - each measured from the same edge.");
    const xs = [-8, 10, 17];
    const n = xs.filter((x, i) => h.tap(0.1 + i * 0.18, 0.22 + i * 0.18, pv(x, 0))).length;
    h.away(0.74);
    pl(s, [pv2(-16, -7), pv2(-16, -9)], PAPER_ADD, false, 0.9);
    xs.slice(0, n).forEach((x, i) => pdim(s, pv2(-16, -7), pv2(x, -7), -(2.5 + i * 3.6), String(x + 16)));
  }),
  "dw-chain": sheetScene((t, s, h) => {
    say(s, t, 0, "Chain: tap a size, then the next points - each size goes on from the last.");
    const xs = [-16, -8, 10, 17];
    const n = xs.slice(1).filter((x, i) => h.tap(0.1 + i * 0.18, 0.22 + i * 0.18, pv(x, 0))).length;
    h.away(0.74);
    for (let i = 0; i < n; i++) pdim(s, pv2(xs[i], 0), pv2(xs[i + 1], 0), -9, String(xs[i + 1] - xs[i]));
  }),
  "dw-ordinate": sheetScene((t, s, h) => {
    say(s, t, 0, "Ordinate: tap the zero point, then each point - its X and Y from zero.");
    const o = h.tap(0.06, 0.2, pv(-16, -7));
    const pts: V2[] = [[-8, 0], [10, 0]];
    const n = pts.filter((p, i) => h.tap(0.28 + i * 0.2, 0.4 + i * 0.2, pv(...p))).length;
    h.away(0.76);
    const low = pv2(0, -7)[1] - 6;
    const right = pv2(17, 0)[0] + 5;
    if (o) {
      spot(s, pv(-16, -7));
      pl(s, [pv2(-16, -8), [pv2(-16, 0)[0], low]], PAPER_ADD, false, 1);
      ptext(s, pv2(-16, 0)[0], low - 1.6, "0");
      pl(s, [pv2(18, -7), [right, pv2(0, -7)[1]]], PAPER_ADD, false, 1);
      ptext(s, right + 2, pv2(0, -7)[1], "0");
    }
    pts.slice(0, n).forEach(([x, y], i) => {
      pl(s, [pv2(x, y - 3.5), [pv2(x, 0)[0], low]], PAPER_ADD, false, 1);
      ptext(s, pv2(x, 0)[0], low - 1.6, String(x + 16));
      if (i === 1) {
        pl(s, [pv2(x + 3.5, y), [right, pv2(0, y)[1]]], PAPER_ADD, false, 1);
        ptext(s, right + 2, pv2(0, y)[1], "7");
      }
    });
  }),
  "dw-holeNote": sheetScene((t, s, h) => {
    say(s, t, 0, "Hole and Thread Note: tap a hole - a leader with its size, its depth, its thread.");
    const on = h.tap(0.06, 0.24, pv(-5.9, 2.1));
    const k = on ? h.drag(0.34, 0.64, pv(-5.9, 2.1), pv(-1, 12)) : 0;
    h.away(0.72);
    if (on) pl(s, arc2(pv2(-8, 0), 3 * VF, 0, 360, 20), PAPER_PICK, true, 2.2);
    if (k > 0.02) {
      const tip = pv2(-5.9, 2.1);
      const end: V2 = [lerp(tip[0], pv2(-1, 12)[0], k), lerp(tip[1], pv2(-1, 12)[1], k)];
      pl(s, [tip, end, [end[0] + 3, end[1]]], PAPER_ADD, false, 1.2);
      head(s, end, tip);
      if (k > 0.95) ptext(s, end[0] + 9, end[1], "2× Ø6 THRU");
    }
  }),
  "dw-holeTable": (t: number, s: Scene) => {
    paper(s);
    const [o, f]: [V2, number] = [[-10, 5], 0.62];
    plateView(s, o, f);
    const at = (x: number, y: number): V2 => [o[0] + x * f, o[1] + y * f];
    const h = new Hand(s, t);
    say(s, t, 0, "Hole Table: tap the zero point, then where the table goes...");
    const zero = h.tap(0.06, 0.2, pq(...at(-16, -7)));
    const k = zero ? h.drag(0.28, 0.5, pq(8, -2), pq(14, -4)) : 0;
    say(s, t, 0.56, "...every hole tagged, its X, its Y and its size listed.");
    h.away(0.6);
    if (zero) spot(s, pq(...at(-16, -7)));
    if (k > 0.98) {
      const rows = span(t, 0.6, 0.84);
      ptext(s, ...at(-8, -4.4), "A1", PAPER_BLUE);
      ptext(s, ...at(10, -4.4), "A2", PAPER_BLUE);
      const cols = [3, 8, 13.5, 18.5, 23];
      const ys = [2, -1.8, -5.6, -9.4];
      pl(s, [[cols[0], ys[0]], [cols[4], ys[0]], [cols[4], ys[3]], [cols[0], ys[3]]], PAPER_ADD, true, 1);
      for (const y of ys.slice(1, -1)) pl(s, [[cols[0], y], [cols[4], y]], PAPER_ADD, false, 0.7);
      for (const x of cols.slice(1, -1)) pl(s, [[x, ys[0]], [x, ys[3]]], PAPER_ADD, false, 0.7);
      const cells = [["", "X", "Y", "Ø"], ["A1", "8", "7", "6"], ["A2", "26", "7", "6"]];
      cells.forEach((r, i) => {
        if (i <= Math.round(rows * 2)) r.forEach((c, j) => c && ptext(s, (cols[j] + cols[j + 1]) / 2, (ys[i] + ys[i + 1]) / 2, c));
      });
    }
  },
  "dw-overall": sheetScene((t, s) => {
    say(s, t, 0, "Overall sizes: the view's full length and height, put on by themselves.");
    const k = span(t, 0.2, 0.5);
    pdim(s, pv2(-16, -7), pv2(17, -7), -4, "33", k);
    pdim(s, pv2(-16, 7), pv2(-16, -7), -4, "14", span(t, 0.5, 0.8));
  }),
  "dw-arrange": sheetScene((t, s) => {
    say(s, t, 0, "Arrange: sizes that crowd each other are spread out evenly.");
    const k = span(t, 0.3, 0.7);
    pdim(s, pv2(-16, -7), pv2(-8, -7), -lerp(3, 3, k), "8");
    pdim(s, pv2(-16, -7), pv2(10, -7), -lerp(3.6, 6, k), "26");
    pdim(s, pv2(-16, -7), pv2(17, -7), -lerp(4.2, 9, k), "33");
  }),
  "dw-auto": sheetScene((t, s) => {
    say(s, t, 0, "Auto Dimension: the views given their sizes in one go - its options say which.");
    pdim(s, pv2(-16, -7), pv2(17, -7), -4, "33", span(t, 0.15, 0.3));
    pdim(s, pv2(-16, 7), pv2(-16, -7), -4, "14", span(t, 0.3, 0.45));
    pdim(s, pv2(-8, 0), pv2(10, 0), 10, "18", span(t, 0.45, 0.6));
    if (t > 0.65) ptext(s, pv2(-8, 0)[0] - 5, pv2(0, -3)[1] - 1.5, "Ø6");
    if (t > 0.75) ptext(s, pv2(17, 0)[0] + 4, pv2(0, 5)[1] + 4, "R7");
  }),
  "dw-center": sheetScene((t, s, h) => {
    say(s, t, 0, "Centre Mark: tap circles and arcs - a cross at each centre.");
    const a = h.tap(0.06, 0.22, pv(-5, 0));
    const b = h.tap(0.36, 0.52, pv(13, 0));
    h.away(0.7);
    for (const [on, c, r] of [[a, pv2(-8, 0), 3 * VF], [b, pv2(10, 0), 7 * VF]] as [boolean, V2, number][]) {
      if (!on) continue;
      pl(s, [[c[0] - r - 1.5, c[1]], [c[0] + r + 1.5, c[1]]], PAPER_ADD, false, 0.9, true);
      pl(s, [[c[0], c[1] - r - 1.5], [c[0], c[1] + r + 1.5]], PAPER_ADD, false, 0.9, true);
    }
  }),
  "dw-cline": sheetScene((t, s, h) => {
    say(s, t, 0, "2-Point Centreline: tap two centres - a centreline through them.");
    const a = h.tap(0.06, 0.22, pv(-8, 0));
    const b = h.tap(0.34, 0.5, pv(10, 0));
    const k = b ? span(t, 0.54, 0.7) : 0;
    h.away(0.6);
    if (a) spot(s, pv(-8, 0));
    if (b) spot(s, pv(10, 0));
    if (k > 0.02) pl(s, [pv2(-13, 0), pv2(lerp(-13, 21, k), 0)], PAPER_ADD, false, 1, true);
  }),
  "dw-clineLines": (t: number, s: Scene) => {
    paper(s);
    stripView(s, [-2, 0], 1, PAPER_INK, false);
    pl(s, [[-13, -2], [-13, 2]], PAPER_INK, false, 0.9, true);
    pl(s, [[-7, -2], [-7, 2]], PAPER_INK, false, 0.9, true);
    const h = new Hand(s, t);
    say(s, t, 0, "2-Line Centreline: tap the two sides of a hole or a shaft - the centreline between them.");
    const a = h.tap(0.06, 0.22, pq(-13, 1));
    const b = h.tap(0.32, 0.48, pq(-7, 1));
    h.away(0.56);
    if (a) pl(s, [[-13, -2], [-13, 2]], PAPER_PICK, false, 2.2);
    if (b) pl(s, [[-7, -2], [-7, 2]], PAPER_PICK, false, 2.2);
    const k = b ? span(t, 0.54, 0.72) : 0;
    if (k > 0.02) pl(s, [[-10, -2 - 4 * k], [-10, 2 + 4 * k]], PAPER_ADD, false, 1, true);
  },
  "dw-cross": (t: number, s: Scene) => {
    paper(s);
    // A corner rounded off: the two lines' meeting point is not on the part.
    pl(s, [[-14, -8], [12, -8], [12, -1], [11.6, 0.4], [10.6, 1.3], [9.5, 1.67], [-14, 8]], PAPER_INK, true, 1.6);
    const h = new Hand(s, t);
    say(s, t, 0, "Intersection Mark: tap two lines - where they would meet is marked, past a rounded corner.");
    const a = h.tap(0.06, 0.22, pq(12, -4));
    const b = h.tap(0.3, 0.46, pq(0, 4.4));
    h.away(0.56);
    if (a) pl(s, [[12, -8], [12, -1]], PAPER_PICK, false, 2.2);
    if (b) pl(s, [[9.5, 1.67], [-14, 8]], PAPER_PICK, false, 2.2);
    if (b && t > 0.56) {
      pl(s, [[12, -1], [12, 1]], PAPER_ADD, false, 0.9);
      pl(s, [[9.5, 1.67], [12, 1]], PAPER_ADD, false, 0.9);
      pl(s, [[10.9, -0.1], [13.1, 2.1]], PAPER_ADD, false, 1.4);
      pl(s, [[10.9, 2.1], [13.1, -0.1]], PAPER_ADD, false, 1.4);
    }
  },
  "dw-note": sheetScene((t, s, h) => {
    say(s, t, 0, "Note: tap where it goes and type - bold, sizes, symbols and stacked fractions.");
    const on = h.tap(0.06, 0.24, pq(-18, -10));
    h.away(0.32);
    const text = "BREAK SHARP EDGES";
    if (on) ptext(s, -6, -11, text.slice(0, Math.round(text.length * span(t, 0.3, 0.8))) || " ", PAPER_ADD);
  }),
  "dw-leader": sheetScene((t, s, h) => {
    say(s, t, 0, "Leader: tap what it points at, tap a bend if you like, then type the words.");
    const a = h.tap(0.05, 0.2, pv(4, -7));
    const b = a ? h.drag(0.26, 0.56, pv(4, -7), pv(10, -12)) : 0;
    h.away(0.64);
    if (b > 0.02) {
      const tip = pv2(4, -7);
      const end: V2 = [lerp(tip[0], pv2(10, -12)[0], b), lerp(tip[1], pv2(10, -12)[1], b)];
      pl(s, [tip, end, [end[0] + 3, end[1]]], PAPER_ADD, false, 1.2);
      head(s, end, tip);
      if (b > 0.98 && t > 0.66) ptext(s, end[0] + 8, end[1], "ANODISE");
    }
  }),
  "dw-polyline": sheetScene((t, s, h) => {
    say(s, t, 0, "Line: tap point after point; Enter or a tap on the last point ends it.");
    const pts: V2[] = [[-20, -10], [-12, -12], [-4, -10], [4, -12]];
    const n = pts.filter((p, i) => h.tap(0.06 + i * 0.16, 0.16 + i * 0.16, pq(...p))).length;
    h.away(0.76);
    if (n > 1) pl(s, pts.slice(0, n), PAPER_ADD, false, 1.4);
  }),
  "dw-spline": sheetScene((t, s, h) => {
    say(s, t, 0, "Spline: tap points - a smooth curve passes through them all.");
    const pts: V2[] = [[-20, -11], [-12, -8], [-4, -13], [4, -9]];
    const n = pts.filter((p, i) => h.tap(0.06 + i * 0.16, 0.16 + i * 0.16, pq(...p))).length;
    h.away(0.76);
    pts.slice(0, n).forEach((p) => pl(s, arc2(p, 0.5, 0, 360, 8), PAPER_BLUE, true, 1));
    if (n > 1) {
      const c: V2[] = [];
      for (let i = 0; i + 1 < n; i++)
        for (let j = 0; j <= 8; j++) {
          const u = j / 8;
          const [p0, p1, p2_, p3] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(n - 1, i + 2)]];
          const cr = (a: number, b: number, c_: number, d: number) => 0.5 * (2 * b + (-a + c_) * u + (2 * a - 5 * b + 4 * c_ - d) * u * u + (-a + 3 * b - 3 * c_ + d) * u * u * u);
          c.push([cr(p0[0], p1[0], p2_[0], p3[0]), cr(p0[1], p1[1], p2_[1], p3[1])]);
        }
      pl(s, c, PAPER_ADD, false, 1.4);
    }
  }),
  "dw-cloud": sheetScene((t, s, h) => {
    say(s, t, 0, "Revision Cloud: drag round what changed - a rectangle, a polygon, or by hand.");
    const k = h.drag(0.1, 0.6, pv(5, 10), pv(20, -10));
    h.away(0.7);
    if (k < 0.02) return;
    const [x0, y0] = pv2(5, 10);
    const [x1, y1] = [lerp(x0, pv2(20, -10)[0], k), lerp(y0, pv2(20, -10)[1], k)];
    const bumps: V2[] = [];
    const edge = (a: V2, b: V2) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.round(len / 2.6));
      for (let i = 0; i < n; i++) {
        const [p, q] = [[lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)], [lerp(a[0], b[0], (i + 1) / n), lerp(a[1], b[1], (i + 1) / n)]];
        const c: V2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        const r = Math.hypot(q[0] - p[0], q[1] - p[1]) / 2;
        const a0 = (Math.atan2(p[1] - c[1], p[0] - c[0]) * 180) / Math.PI;
        bumps.push(...arc2(c, r, a0, a0 - 180 * Math.sign((x1 - x0) * (y1 - y0) || 1), 6));
      }
    };
    edge([x0, y0], [x1, y0]);
    edge([x1, y0], [x1, y1]);
    edge([x1, y1], [x0, y1]);
    edge([x0, y1], [x0, y0]);
    pl(s, bumps, PAPER_ADD, false, 1.2);
    if (k > 0.98) ptext(s, x1 + 2, y1 - 1.5, "△1", PAPER_ADD);
  }),
  "dw-surface": sheetScene((t, s, h) => {
    say(s, t, 0, "Surface Texture: tap the edge of the surface - the finish it needs, as a mark on it.");
    const on = h.tap(0.06, 0.24, pv(0, 7));
    h.away(0.34);
    const k = on ? span(t, 0.3, 0.5) : 0;
    if (on) pl(s, [pv2(-16, 7), pv2(10, 7)], PAPER_PICK, false, 2.2);
    if (k > 0.05) {
      const [x, y] = pv2(0, 7);
      pl(s, [[x - 1.6 * k, y + 2.4 * k], [x, y], [x + 3.6 * k, y + 6 * k], [x + 9 * k, y + 6 * k]], PAPER_ADD, false, 1.3);
      pl(s, [[x - 1.6 * k, y + 2.4 * k], [x + 1.6 * k, y + 2.4 * k]], PAPER_ADD, false, 1.3);
      if (k > 0.95) ptext(s, x + 6.5, y + 8.2, "Ra 1.6");
    }
  }),
  "dw-datum": sheetScene((t, s, h) => {
    say(s, t, 0, "Datum Identifier: tap the edge measured from - a letter in a box, on a triangle.");
    const on = h.tap(0.06, 0.24, pv(-6, -7));
    h.away(0.34);
    const k = on ? span(t, 0.3, 0.5) : 0;
    if (on) pl(s, [pv2(-16, -7), pv2(10, -7)], PAPER_PICK, false, 2.2);
    if (k > 0.05) {
      const [x, y] = pv2(-6, -7);
      s.face([pq(x - 1.5, y), pq(x + 1.5, y), pq(x, y - 2.2)], PAPER_ADD, { flat: true, layer: 6 });
      pl(s, [[x, y - 2.2], [x, y - 2.2 - 2 * k]], PAPER_ADD, false, 1.2);
      if (k > 0.95) ptext(s, x, y - 6, "A", PAPER_ADD);
    }
  }),
  "dw-fcf": sheetScene((t, s, h) => {
    say(s, t, 0, "Feature Control Frame: tap what it is about, then fill its boxes - the tolerance and the datums.");
    const on = h.tap(0.06, 0.24, pv(10, 3));
    const k = on ? h.drag(0.3, 0.56, pv(10, 3), pq(6, 11)) : 0;
    h.away(0.62);
    if (on) pl(s, arc2(pv2(10, 0), 3 * VF, 0, 360, 20), PAPER_PICK, true, 2.2);
    if (k > 0.98) {
      const y = 11;
      const tip = pv2(10, 3);
      pl(s, [tip, [tip[0], y - 1.6]], PAPER_ADD, false, 1.1);
      head(s, [tip[0], y - 1.6], tip);
      const cells = ["⌖", "Ø0.1", "A", "B"];
      const xs = [-4, 0.5, 8.5, 13, 17.5];
      pl(s, [[xs[0], y - 1.6], [xs[4], y - 1.6], [xs[4], y + 1.6], [xs[0], y + 1.6]], PAPER_ADD, true, 1.1);
      for (const c of xs.slice(1, -1)) pl(s, [[c, y - 1.6], [c, y + 1.6]], PAPER_ADD, false, 1);
      cells.forEach((c, i) => {
        if (t > 0.64 + i * 0.06) ptext(s, (xs[i] + xs[i + 1]) / 2, y, c);
      });
    }
  }),
  "dw-weld": (t: number, s: Scene) => {
    paper(s);
    // Two plates meeting at a corner, seen end on.
    pl(s, [[-18, -8], [2, -8], [2, -4], [-18, -4]], PAPER_INK, true, 1.6);
    pl(s, [[-2, -4], [2, -4], [2, 10], [-2, 10]], PAPER_INK, true, 1.6);
    const h = new Hand(s, t);
    say(s, t, 0, "Weld Symbol: tap the joint, then where the symbol goes - its kind, size and side.");
    const on = h.tap(0.06, 0.24, pq(-2, -4));
    const k = on ? h.drag(0.3, 0.6, pq(-2, -4), pq(-12, 6)) : 0;
    h.away(0.66);
    if (on) s.face([pq(-2, -4), pq(-5, -4), pq(-2, -1)], PAPER_ADD, { flat: true, layer: 6, alpha: 0.6 });
    if (k > 0.05) {
      const end: V2 = [lerp(-2, -12, k), lerp(-4, 6, k)];
      pl(s, [[-2, -4], end], PAPER_ADD, false, 1.2);
      head(s, end, [-2, -4]);
      if (k > 0.98) {
        pl(s, [end, [end[0] - 12, end[1]]], PAPER_ADD, false, 1.2);
        pl(s, [[end[0] - 4, end[1]], [end[0] - 4, end[1] - 2.4], [end[0] - 6.4, end[1]]], PAPER_ADD, false, 1.2);
        ptext(s, end[0] - 9, end[1] - 1.6, "4");
      }
    }
  },
  "dw-image": (t: number, s: Scene) => {
    paper(s);
    plateView(s, [-8, 2], 0.8);
    const h = new Hand(s, t);
    say(s, t, 0, "Image: put a picture on the sheet - a logo, a photo of the part - and drag it into place.");
    const k = h.drag(0.16, 0.6, pq(-20, -12), pq(12, 6));
    h.away(0.7);
    const [x, y] = [lerp(-20, 12, k), lerp(-12, 6, k)];
    s.face([pq(x, y), pq(x + 9, y), pq(x + 9, y + 6), pq(x, y + 6)], "#7fb2ff", { flat: true, layer: 6 });
    s.face([pq(x + 1, y + 1), pq(x + 4, y + 4), pq(x + 6, y + 2), pq(x + 8, y + 1)], "#3a8a55", { flat: true, layer: 6.5 });
    s.face(arc2([x + 6.5, y + 4.4], 0.9, 0, 360, 10).map(([a, b]) => pq(a, b)), "#ffd34d", { flat: true, layer: 6.5 });
  },
  "dw-delete": sheetScene((t, s, h) => {
    say(s, t, 0, "Tap a size, a note or a mark - then Delete takes it off the sheet.");
    const on = h.tap(0.08, 0.3, pv(1, -11));
    const k = on ? span(t, 0.46, 0.7) : 0;
    h.away(0.4);
    if (k < 0.98) pdim(s, pv2(-16, -7), pv2(17, -7), -4, "33", 1, on ? "#d33" : PAPER_ADD);
  }),
});

/** Tools that go by another's picture. */
const SAME: Record<string, string> = {
  meshSolidB: "meshSolid",
  gear: "gearKinds",
  offsetFromEdge: "offsetEdge",
  plane: "offset",
  planePerp: "perp",
  planeEdge: "angle",
  axis: "axis2pt",
  patl: "linear",
  patc: "circular",
  moveBody: "move",
  deleteBody: "delete",
  thicken: "thick",
  project: "projs",
  fillHole: "fe-fill",
  freeform: "ff-box",
  "sk-text": "text",
  // (A body's own Create Drawing and Material, and Joint beside two faces: the pictures of the tools they open.)
  drawing: "bimDrawings",
  material: "bimMaterials",
  joint: "bimAssemblies",
  "fe-turnU": "fe-turn",
  "fe-scaleU": "fe-scale",
  "fe-xyz": "fe-scaleXYZ",
  "fe-sharp2": "fe-sharp",
  "fe-rmloop2": "fe-rmloop",
  "sk-pattern": "sk-patternLinear",
  // The groups on the line at the bottom, each by a tool of its own that says what the group is for.
  transform: "move",
  construct: "offset",
  modify: "fillet",
  combine: "union",
  create: "extrude",
  more: "bimMaterials",
  fix: "repair",
  "sk-draw": "sk-line",
  "sk-modify": "sk-fillet",
  "sk-transform": "sk-move",
  "ui-isolate": "isolate",
  "ui-section": "section",
  "ui-measure": "measure",
  "ui-gear": "ui-settings",
  "sk-constraints": "sk-c-horizontal",
  "fe-u": "fe-scale",
  // Create's own copies of Modify's tools (Fusion keeps them in both), and the lists that open
  threadC: "thread",
  splitBodyC: "split",
  shellC: "shell",
  filletC: "fillet",
  chamferC: "chamfer",
  primitives: "prim-box",
  inspect: "massProps",
  insert: "file",
  bim: "bimMaterials",
  draft2dP: "draft2d",
  "sk-skv": "sk-skview",
  "ui-constraints": "sk-c-horizontal",
  "ui-sketch3d": "sketch3d",
  // The drawing sheet's groups, each by a tool of its own
  "dw-views": "dw-base",
  "dw-dims": "dw-distance",
  "dw-marks": "dw-center",
  "dw-draw": "dw-leader",
  "dw-symbols": "dw-fcf",
};
/** How long a scene's loop is where it is not the usual (ms), before its words are given their time: a scene with little to say is over sooner. */
const LOOP_OF: Record<string, number> = { fillet: 6400, chamfer: 6400, loft: 3800, color: 3600, opacity: 3600, delete: 3600, isolate: 3600, file: 4200 };

/** Buttons that have a name and no id - Edit Freeform's, a sketch's Construction: their pictures by how the name starts. */
const BY_NAME: [string, string][] = [
  ["extrude face", "fe-extrude"],
  ["inset", "fe-inset"],
  ["fill to a plane", "fe-fillplane"],
  ["delete face", "fe-delface"],
  ["bridge faces", "fe-bridge"],
  ["bridge holes", "fe-bridge"],
  ["sharp edge", "fe-sharp"],
  ["smooth edge", "fe-sharp"],
  ["sharp loop", "fe-loop"],
  ["smooth loop", "fe-loop"],
  ["add edge loop", "fe-addloop"],
  ["remove edge loop", "fe-rmloop"],
  ["fill hole", "fe-fill"],
  ["connect edges", "fe-connect"],
  ["round edge", "fe-round"],
  ["symmetry", "fe-sym"],
  ["add mirror", "fe-sym2"],
  ["mirror across", "fe-sym"],
  ["direction", "fe-both"],
  ["thickness", "fe-up"],
  ["extend surface", "fe-extend"],
  ["add detail", "fe-refine"],
  ["construction", "sk-construction"],
  ["constraints", "sk-c-horizontal"],
  ["list all", "sk-c-horizontal"],
  ["horizontal", "sk-c-horizontal"],
  ["vertical", "sk-c-vertical"],
  ["lock", "sk-c-lock"],
  ["unlock", "sk-c-lock"],
  ["parallel", "sk-c-parallel"],
  ["perpendicular", "sk-c-perpendicular"],
  ["tangent", "sk-c-tangent"],
  ["coincident", "sk-c-coincident"],
  ["midpoint", "sk-c-midpoint"],
  ["concentric", "sk-c-concentric"],
  ["equal", "sk-c-equal"],
  ["symmetry", "sk-c-symmetry"],
  ["distance", "sk-c-distance"],
  ["variable", "sk-variable"],
  ["explode", "sk-explode"],
  ["delete", "sk-delete"],
  ["regular", "sk-construction"],
  // (Edit Freeform's lists: how a tap picks, and how it moves.)
  ["select", "fe-points"],
  ["move", "fe-move"],
];

/** Where the app is - modelling, in a sketch, in Edit Freeform: a sketch's Fillet or Move is not a body's (set by the app). */
// (Kept on the page, not here: the mode is set by the app and read by whichever copy of this file draws the picture,
// and a page that has taken a newer copy of it would otherwise ask one that was never told.)
const modeNow = (): string => (typeof document === "undefined" ? "model" : (document.body.dataset.demoMode ?? "model"));
export function setDemoMode(mode: "model" | "sketch" | "freeform"): void {
  if (typeof document !== "undefined") document.body.dataset.demoMode = mode;
}

/**
 * The picture for a tool's button: by its id - what its key ends with ("v-modify-fillet": fillet; "v-freeform-ff-plane":
 * ff-plane, before plane) - by where the app is (in a sketch, "sk-fillet" before "fillet") and, where one id is
 * several tools, by its name (Move/Rotate Edge, Face, Vertex; the Project that brings in a file).
 */
export function demoFor(key: string, label = ""): { demo: Demo; ms: number } | null {
  const parts = key.split("-");
  const demoMode = modeNow();
  const pre = demoMode === "sketch" ? "sk-" : demoMode === "freeform" ? "fe-" : "";
  const has = (id: string) => !!DEMOS[SAME[id] ?? id];
  const tails: string[] = [];
  for (let n = Math.min(3, parts.length); n >= 1; n--) tails.push(parts.slice(-n).join("-"));
  // (A kind of a tool - a spline's "fit" - has no picture of its own: its tool's, the part before it.)
  if (pre) for (let i = parts.length - 2; i >= 1; i--) tails.push(parts[i]);
  const named = (text: string) => BY_NAME.find(([n, to]) => to.startsWith(pre) && text.trim().toLowerCase().startsWith(n))?.[1] ?? "";
  let id = (pre && (tails.map((x) => pre + x).find(has) || named(label) || named(parts[parts.length - 1]))) || tails.find(has) || "";
  // (One of a list's choices - a colour of Color, a way of Fade - by the list's own picture: "v-color-color-0" by color.)
  if (!id) id = parts.slice(1, -1).reverse().find(has) ?? "";
  if (id === "move" && /edge/i.test(label)) id = "moveEdge";
  else if (id === "move" && /face/i.test(label)) id = "moveFace";
  if (id === "project" && parts.includes("insert")) id = "insertProject";
  if (!id && /^copy$/i.test(label.trim())) id = "copy";
  if (!id && /^link$/i.test(label.trim())) id = "link";
  id = SAME[id] ?? id;
  return DEMOS[id] ? { demo: DEMOS[id], ms: LOOP_OF[id] ?? 0 } : null;
}


/**
 * Every scene run through, as the window runs it - built whole, and asked only for its words - at many moments:
 * what went wrong, scene by scene (none: an empty list). For the test that holds them.
 */
export function tryDemos(): string[] {
  const bad: string[] = [];
  for (const id of Object.keys(DEMOS)) {
    for (const dry of [false, true]) {
      try {
        for (let i = 0; i <= 120; i++) {
          const s = new Scene();
          s.dry = dry;
          DEMOS[id](i / 120, s);
        }
      } catch (e) {
        bad.push(`${id}${dry ? " (words only)" : ""}: ${(e as Error).message}`);
      }
    }
  }
  return bad;
}

/** One tool's picture at time t (0 to 1), drawn into a canvas of its own size (for looking at them all). Its words. */
export function drawDemo(id: string, t: number, canvas: HTMLCanvasElement, zoom = 2.6, label = ""): string | null {
  const d = demoFor(id, label);
  if (!d) return null;
  const s = new Scene();
  d.demo(t, s);
  draw(canvas.getContext("2d")!, s, canvas.width, canvas.height, zoom);
  return s.caption;
}

/** What a scene on a flat sheet is drawn with (2D design's own scenes: draft2d/demos.ts). */
export type Drawn = { ink: (pts: V2[], color?: string, closed?: boolean, dash?: boolean) => void; fill: (pts: V2[], color: string, over?: number) => void; spot: (p: V2) => void; text: (at: V2, words: string) => void; add: string; cut: string; pick: string; at: V2 };
/** A step of such a scene: a tap at a place, or (no place) Enter or something typed; the words under the picture. */
export type FlatStep = { at?: V2; key?: string; say: string };
/**
 * A scene on a flat sheet: its steps one after another, then what they make (`k` from 0 to 1) with the last words.
 * `show` draws the sheet once `n` steps are done; `d.at` is where the pointer is, for what follows it.
 */
export function flatDemo(steps: FlatStep[], end: string, show: (d: Drawn, n: number, k: number) => void): Demo {
  return (t, s) => {
    flatPad(s);
    const h = new Hand(s, t);
    const each = 0.68 / steps.length;
    let n = 0;
    let key = "";
    steps.forEach((st, i) => {
      const a = 0.03 + i * each;
      say(s, t, a, st.say);
      if (st.at ? h.tap(a + each * 0.15, a + each * 0.75, flat(...st.at)) : t >= a + each * 0.6) n = i + 1;
      if (st.key && t >= a && t < a + each) key = st.key;
    });
    say(s, t, 0.74, end);
    h.away(0.78);
    const at = flatAt(h.pos);
    // (By the pointer; nothing pointed at yet: over the bottom of the sheet.)
    if (key) s.text(at[1] < -13 ? flat(0, -10.5) : flat(at[0] + 3 + key.length * 0.8, at[1] - 3.8), key, "#93c5fd");
    show(
      {
        ink: (pts, color = INK, closed = false, dash = false) => (dash ? s.path(pts.map((q) => flat(...q)), color, true, closed, 1.8, 6) : ink(s, pts.map((q) => flat(...q)), color, closed)),
        fill: (pts, color, over = 0) => s.face(pts.map((q) => flat(...q)), color, { flat: true, layer: over, edge: false }),
        spot: (p) => spot(s, flat(...p)),
        text: (q, words) => s.text(flat(...q), words, "#93c5fd"),
        add: ADD,
        cut: CUT,
        pick: PICK,
        at,
      },
      n,
      span(t, 0.03 + (steps.length - 0.25) * each, 0.86),
    );
  };
}

// ------------------------------------------------------------------ the window

const W = 208;
const H = 150;
const LOOP_MS = 5200;
// (A second of resting on a button: sooner, it came up over every button the pointer passed on its way.)
const WAIT_MS = 1000;

let box: HTMLDivElement | null = null;
let canvas: HTMLCanvasElement | null = null;
/** What the window is up for: a button under the pointer, or the tool just started (the guide). */
let over: HTMLElement | null = null;
let guide = false;
let timer = 0;
let frame = 0;

/** What the app does when the guide is switched off from its own window (its switch in More, a word about it). */
let saidOff: (() => void) | null = null;
export function onGuideOff(fn: () => void): void {
  saidOff = fn;
}

/** A thing on the screen, where it is - none if it is not shown. */
const where = (sel: string): DOMRect | null => {
  const r = document.querySelector<HTMLElement>(sel)?.getBoundingClientRect();
  return r && r.width > 0 && r.height > 0 ? r : null;
};
/**
 * A phone's guide, put in its place: at the top, under the top bar, from the left edge to the view cube and the
 * small buttons round it - and it stays there, whatever opens at the bottom. Where that is little room, the words go
 * under the picture.
 */
/**
 * A phone on its side: the room in the top left corner, beside the bar (which is in the middle there) - how wide a
 * strip it takes, or 0 where there is none worth having (a phone upright: the bar is the screen's width).
 */
function cornerRoom(): number {
  const bar = where("#topbar");
  const w = bar && bar.left > 60 ? Math.min(250, Math.round(bar.left - 16)) : 0;
  return w >= 180 ? w : 0;
}

function placeSide(): void {
  if (!box) return;
  const bar = where("#topbar");
  // (On its side: in the top left corner, level with the bar - out of the model's way altogether, and over the
  // buttons at the left edge, which start further down.)
  const corner = cornerRoom();
  if (corner) {
    box.classList.remove("tight");
    box.style.width = `${corner}px`;
    box.style.left = "8px";
    box.style.bottom = "auto";
    box.style.top = `${Math.round(bar ? bar.top : 8)}px`;
    return;
  }
  const top = Math.round(bar ? bar.bottom + 6 : 50);
  let x1 = window.innerWidth - 8;
  for (const e of Array.from(document.querySelectorAll<HTMLElement>("#viewcube, #viewcube-host .vc-roll, #viewcube-host button"))) {
    const r = e.getBoundingClientRect();
    if (r.width > 0 && r.left > 60 && r.top < top + 130) x1 = Math.min(x1, r.left - 8);
  }
  // (On its side with no room in the corner: under the bar, from where the bar starts - clear of the buttons at
  // the left edge. Upright, the bar is the screen's width: at the left edge.)
  const x0 = bar && bar.left > 60 ? Math.round(bar.left) : 8;
  const w = Math.round(Math.max(150, Math.min(250, x1 - x0)));
  box.classList.toggle("tight", w < 215);
  box.style.width = `${w}px`;
  box.style.left = `${x0}px`;
  box.style.bottom = "auto";
  box.style.top = `${top}px`;
}

function hide(): void {
  clearTimeout(timer);
  cancelAnimationFrame(frame);
  over = null;
  guide = false;
  if (box) box.hidden = true;
}

/**
 * A scene's clock: its words each stay long enough to be read - the longer the words, the longer - and the picture
 * waits with them. (Every scene ran in the same few seconds: a long line was gone before it was read.) Gives the
 * loop's length, and the scene's time (0 to 1) for the clock's.
 */
const SAID = new Map<Demo, { a: number; b: number; text: string }[]>();
function paced(demo: Demo, base: number, pages: (text: string) => number = () => 1): { total: number; at: (ms: number) => number; within: (ms: number) => number } {
  // (Where each line of words starts: looked for once for a scene, and with nothing drawn - it was two hundred whole
  // pictures built each time a tool was started, a pause on a phone.)
  let said = SAID.get(demo);
  if (!said) {
    said = [];
    const N = 200;
    let was: string | null = null;
    for (let i = 0; i < N; i++) {
      const s = new Scene();
      s.dry = true;
      demo(i / N, s);
      if (s.caption === was) continue;
      was = s.caption;
      if (said.length) said[said.length - 1].b = i / N;
      said.push({ a: i / N, b: 1, text: was });
    }
    SAID.set(demo, said);
  }
  // (Words shown a page at a time - a phone's strip: a little more for each turn of the page.)
  const parts = said.map((x) => ({ a: x.a, b: x.b, ms: x.text ? 1100 + 62 * x.text.length + 700 * (pages(x.text) - 1) : 0, from: 0 }));
  let total = 0;
  for (const p of parts) {
    p.ms = Math.max(p.ms, (p.b - p.a) * base);
    p.from = total;
    total += p.ms;
  }
  const partAt = (ms: number) => {
    let p = parts[0];
    for (const q of parts) if (ms >= q.from) p = q;
    return p;
  };
  return {
    total,
    at: (ms) => {
      const p = partAt(ms);
      return p.a + (p.b - p.a) * Math.min(1, (ms - p.from) / p.ms);
    },
    // How far through its own words' time the clock is (0 to 1).
    within: (ms) => {
      const p = partAt(ms);
      return p.ms > 0 ? Math.min(0.999, (ms - p.from) / p.ms) : 0;
    },
  };
}

/**
 * Words too long for the room they have - a phone's strip, a few short lines - as pages that each fit, shown one
 * after the other: two, or three, as the length asks. Tried in the strip's own place for the words, so what fits is
 * what is seen to fit; the words are shared evenly, so the last page is not a word or two. A page that is not the
 * last ends in "...".
 */
function pagesOf(text: string, el: HTMLElement): string[] {
  const fits = (t: string) => ((el.textContent = t), el.scrollHeight <= el.clientHeight + 1);
  const was = el.textContent;
  try {
    if (!text || el.clientHeight < 8 || fits(text)) return [text];
    const words = text.split(" ");
    /** Pages filled word by word, each to `most` letters at the most (or until it is full). */
    const fill = (most: number): string[] => {
      const out: string[] = [];
      let cur = "";
      for (const w of words) {
        const t = cur ? `${cur} ${w}` : w;
        if (cur && (t.length > most || !fits(`${t} \u2026`))) {
          out.push(cur);
          cur = w;
        } else cur = t;
      }
      if (cur) out.push(cur);
      return out;
    };
    const full = fill(Infinity);
    // (As many pages as it takes full; then the same number, evenly filled - unless that needs one more.)
    const even = fill(Math.ceil(text.length / full.length) + 6);
    const pages = even.length === full.length ? even : full;
    return pages.map((t, i) => (i < pages.length - 1 ? `${t} \u2026` : t));
  } finally {
    el.textContent = was;
  }
}

function show(d: { demo: Demo; ms: number }, name: string, place: (w: number, h: number) => [number, number, number?], alive: () => boolean, once = false): void {
  if (!box) {
    box = document.createElement("div");
    box.className = "tool-demo";
    canvas = document.createElement("canvas");
    box.append(canvas, document.createElement("span"), Object.assign(document.createElement("p"), { className: "tool-demo-step" }));
    // The guide of a tool in use can be switched off from here (as the guide text could): More > Video guide brings
    // it back.
    const x = Object.assign(document.createElement("button"), { className: "tool-demo-x", textContent: "\u00d7", title: "Switch the video guide off (More > Video guide shows it again)" });
    x.setAttribute("aria-label", "Switch the video guide off");
    x.addEventListener("pointerdown", (e) => e.stopPropagation());
    x.addEventListener("click", (e) => {
      e.stopPropagation();
      settings.set("showHints", false);
      hide();
      saidOff?.();
    });
    box.append(x);
    document.body.append(box);
  }
  box.classList.toggle("guided", guide);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  // A phone: a smaller picture with its words beside it, a low strip under the top bar - the full window took a
  // quarter of the screen, over the model being worked on.
  // (A phone on its side too: short, if not narrow - the full window stood over more than half of it.)
  const side = guide && (window.innerWidth <= 720 || window.innerHeight <= 500);
  box.classList.toggle("side", side);
  // (In a narrow corner - a phone on its side - the picture a little smaller still, so its words have room.)
  const corner = side ? cornerRoom() : 0;
  const small = corner && corner < 215 ? 0.42 : 0.5;
  const [cw, ch] = side ? [Math.round(W * small), Math.round(H * small)] : [W, H];
  canvas!.width = cw * dpr;
  canvas!.height = ch * dpr;
  canvas!.style.width = `${cw}px`;
  canvas!.style.height = `${ch}px`;
  (box.children[1] as HTMLElement).textContent = name;
  const step = box.children[2] as HTMLElement;
  step.textContent = "";
  box.hidden = false;
  if (side) placeSide();
  else {
    box.classList.remove("tight");
    box.style.width = "";
    box.style.bottom = "auto";
    // (A third number: how far its foot stands from the screen's - it is then held by its foot, and words that take
    // more lines grow it upward, not down over what it stands above.)
    const [x, y, foot] = place(box.offsetWidth, box.offsetHeight);
    box.style.left = `${Math.round(x)}px`;
    if (foot === undefined) box.style.top = `${Math.round(y)}px`;
    else {
      box.style.top = "auto";
      box.style.bottom = `${Math.round(foot)}px`;
    }
  }
  box.style.visibility = "";
  let away = false;
  let looked = 0;
  const g = canvas!.getContext("2d")!;
  const t0 = performance.now();
  // A phone's strip has room for a few lines: longer words are paged (worked out once for each line of words).
  const paged = new Map<string, string[]>();
  const pagesFor = (text: string): string[] => {
    let p = paged.get(text);
    if (!p) paged.set(text, (p = side ? pagesOf(text, step) : [text]));
    return p;
  };
  const clock = paced(d.demo, d.ms || LOOP_MS, (text) => pagesFor(text).length);
  // (The first frame is drawn at once: the words are there as the window comes up.)
  let odd = true;
  const tick = () => {
    try {
      step1();
    } catch (e) {
      console.warn("video guide", e);
      hide();
    }
  };
  const step1 = () => {
    // (The video guide switched off meanwhile - in More: what is up goes. It stayed, and came back over the model as
    // soon as the More list was closed.)
    if (!alive() || !settings.value.showHints) return hide();
    // (A button's picture brought up by a tap, with no tool in use: played through once, then gone - there is no
    // work on the model to press and send it away, and it stood there for good.)
    if (once && !toolOn && performance.now() - t0 > clock.total) return hide();
    // (A phone: every other frame - the picture moves as well at half the rate, and the model's own drawing, behind
    // it, has the time.)
    if (side && (odd = !odd)) return void (frame = requestAnimationFrame(tick));
    const s = new Scene();
    const now = (performance.now() - t0) % clock.total;
    d.demo(clock.at(now), s);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(g, s, cw, ch, (2.75 * cw) / W);
    const pages = pagesFor(s.caption);
    const words = pages.length > 1 ? pages[Math.floor(clock.within(now) * pages.length)] : s.caption;
    if (step.textContent !== words) step.textContent = words;
    // A phone: File, Items, History or More opened come down over where the guide is - it steps aside while one is
    // open, and is back when none is. (Looked at a few times a second, not each frame.)
    // (A tablet's guide, in the middle under the bar: File's and More's lists come down there; Items and History
    // stand at the sides.)
    if ((side || guide) && performance.now() - looked > 200) {
      looked = performance.now();
      const covered = !!document.querySelector(side ? "#file-menu:not([hidden]), #more-menu:not([hidden]), #items.open, #history.open" : "#file-menu:not([hidden]), #more-menu:not([hidden])");
      if (covered !== away) box!.style.visibility = (away = covered) ? "hidden" : "";
    }
    frame = requestAnimationFrame(tick);
  };
  cancelAnimationFrame(frame);
  tick();
}

/**
 * A tool has just been started: its picture at the top of the screen, in the guide text's place, until the
 * workspace is pressed. `key`: the tool, as its button names it; none known: nothing shown (and what was up goes).
 */
/**
 * Where a tablet's guide goes (a phone's has its own place): in the middle, under the bar at the top - under it,
 * whatever its height: the project's name and File, Items, History, More are not to be covered.
 */
const underBar = (w: number, h: number): [number, number] => {
  const x = Math.max(8, (window.innerWidth - w) / 2);
  let y = Math.round((where("#topbar")?.bottom ?? 50) + 10);
  // (Items and History both open on a narrow tablet: the view cube stands in the middle, under the bar - the guide
  // goes under the cube and the small buttons round it, not over them.)
  const cube = where("#viewcube-host") ?? where("#viewcube");
  if (cube && cube.left - 26 < x + w && cube.right + 26 > x && cube.top - 26 < y + h && cube.bottom + 26 > y) y = Math.round(cube.bottom + 34);
  return [x, y];
};
/** A tool is in use (its guide stays until the workspace is pressed; a tapped button's picture, as long). */
let toolOn = false;
/**
 * What the app is worked with now: a finger - or a mouse, or a pen that hovers. By the last press; before any, by
 * whether the device has a pointer that can rest on things at all.
 */
let lastPointer = "";
const byFinger = (): boolean => (lastPointer ? lastPointer === "touch" : typeof matchMedia === "function" && matchMedia("(hover: none)").matches);
export function showGuide(key: string | null, name = ""): void {
  toolOn = !!key;
  if (typeof document === "undefined") return;
  hide();
  // (Only where the app is worked by finger: a mouse, or a pen that hovers, has the picture on the tool's button -
  // there the guide came up as the tool started and went at the next press: a glimpse of it, no more.)
  if (!byFinger()) return;
  if (!key || !settings.value.showHints) return;
  // (Called as a tool starts, from the middle of the app changing tools: whatever goes wrong in a picture stays
  // here - a guide that fails must not leave the tool half started.)
  try {
    const d = demoFor(key, name);
    if (!d) return;
    guide = true;
    show(d, name, underBar, () => guide);
  } catch (e) {
    console.warn("video guide", e);
    hide();
  }
}

/** Has this button a moving picture of its own? (The app's other hint card - a still picture and words - is shown only where it has none.) */
export function hasDemo(el: Element): boolean {
  const b = buttonAt(el);
  try {
    return !!b && !!pictureOf(b);
  } catch {
    return false;
  }
}

/** The button under a press or a pointer that may have a picture. */
const buttonAt = (target: EventTarget | null): HTMLElement | null =>
  (target as Element | null)?.closest?.<HTMLElement>(".sn-word[data-key], .quick-action[data-tool], .tool[data-tool], [data-demo], #left-col [data-left], #right-col [data-right]") ?? null;
/** A button's picture and its name - none for a button that has no picture. */
function pictureOf(el: HTMLElement): { d: { demo: Demo; ms: number }; name: string } | null {
  const said = el.getAttribute("aria-label") ?? (el as HTMLElement & { word?: { label?: string } }).word?.label ?? ((el.dataset.left ?? el.dataset.right) ? el.title.replace(/ ?[(:].*$/, "") : "");
  // (A button at the side of the screen - Isolate, Fit, Display - by its own id, whatever tool is in use.)
  // (One you put on a bar - by its tool's own picture - has data-demo.)
  const side = el.dataset.demo ? undefined : (el.dataset.left ?? el.dataset.right);
  const d = side ? (DEMOS[SAME[`ui-${side}`] ?? `ui-${side}`] ? { demo: DEMOS[SAME[`ui-${side}`] ?? `ui-${side}`], ms: 0 } : null) : demoFor(el.dataset.tool ?? el.dataset.demo ?? el.dataset.key ?? "", said);
  return d ? { d, name: said || (el.textContent ?? "").replace(/[\u25be\u203a]/g, "").trim() } : null;
}

if (typeof document !== "undefined") {
  // A finger has no pointer to rest on a button: a button tapped shows its picture in the guide's window, where a
  // tool just started shows its own - and it stays until the workspace is pressed. (Worked out at the press: the
  // button may be gone by the time the tap has done its work. Shown after it: a tool the tap starts has shown its
  // own guide by then, or put the last one away.)
  // (Shown when the finger lifts, not at the click that follows: many buttons do their work as it lifts and are
  // drawn again - the line at the bottom, a list's tools - and the browser sends no click to a button that is no
  // longer there. Those buttons showed no picture on a phone.)
  let tapped: { d: { demo: Demo; ms: number }; name: string; id: number; x: number; y: number; at: number } | null = null;
  document.addEventListener(
    "pointerdown",
    (e) => {
      lastPointer = e.pointerType;
      const el = e.pointerType === "touch" && settings.value.showHints ? buttonAt(e.target) : null;
      const pic = el ? pictureOf(el) : null;
      tapped = pic ? { ...pic, id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now() } : null;
    },
    true,
  );
  document.addEventListener(
    "pointerup",
    (e) => {
      const t = tapped;
      if (!t || e.pointerId !== t.id) return;
      tapped = null;
      // (A tap: lifted where it was pressed, and soon. A press held, or slid along a list, is not one.)
      if (Math.hypot(e.clientX - t.x, e.clientY - t.y) > 14 || performance.now() - t.at > 700) return;
      window.setTimeout(() => {
        if (!settings.value.showHints) return;
        try {
          hide();
          guide = true;
          show(t.d, t.name, underBar, () => guide, true);
        } catch (err) {
          console.warn("video guide", err);
          hide();
        }
      }, 70);
    },
    true,
  );
  document.addEventListener("pointercancel", () => (tapped = null), true);
  document.addEventListener(
    "pointerover",
    (e) => {
      if (e.pointerType === "touch" || !settings.value.showHints) return;
      const el = buttonAt(e.target);
      if (el === over) return;
      // (Off a button: its picture goes; the guide of a tool in use stays until the workspace is pressed.)
      if (!el) return void (over && hide());
      const pic = pictureOf(el);
      if (!pic) return void (over && hide());
      const { d, name } = pic;
      hide();
      over = el;
      timer = window.setTimeout(() => {
        if (over !== el) return;
        show(d, name, (w, h) => {
          const r = el.getBoundingClientRect();
          // (Never over the bar at the top - the project's name, File, Items, History, More: a tablet's bar is
          // under a button's picture held 8 px from the top.)
          const top = Math.max(8, Math.round((where("#topbar")?.bottom ?? 0) + 8));
          const x = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
          // A button in a list opened from the line, or among the tools under More: outside the list - over it, or
          // beside it where there is no room over - so the tools around the button are not covered while one is
          // looked at.
          const list = el.closest<HTMLElement>(".sn-sheet, .quick-rest")?.getBoundingClientRect();
          if (list && list.width > 0) {
            if (list.top - h - 10 >= top) return [x, 0, window.innerHeight - list.top + 10];
            const y = Math.max(top, Math.min(window.innerHeight - h - 8, r.top + r.height / 2 - h / 2));
            if (list.right + 10 + w <= window.innerWidth - 8) return [list.right + 10, y];
            if (list.left - 10 - w >= 8) return [list.left - 10 - w, y];
            return [x, Math.min(window.innerHeight - h - 8, list.bottom + 10)];
          }
          // A button at the side of the screen - Isolate, Section, Measure; Fit, Display, Settings: beside its
          // column, level with the button - not over the buttons above it.
          const col = el.closest<HTMLElement>("#left-col, #right-col, .bim-dtools")?.getBoundingClientRect();
          if (col && col.width > 0) {
            const y = Math.max(top, Math.min(window.innerHeight - h - 8, r.top + r.height / 2 - h / 2));
            return [col.left + col.width / 2 < window.innerWidth / 2 ? col.right + 10 : col.left - 10 - w, y];
          }
          // Over the button, or under it where there is no room; never off the screen.
          const above = r.top - h - 10;
          return [x, above >= top ? above : Math.min(window.innerHeight - h - 8, r.bottom + 10)];
        }, () => over === el && el.isConnected);
      }, WAIT_MS);
    },
    true,
  );
  // A press: on a tool's button, it is being used - its picture goes; on the workspace, the work has begun - the
  // guide goes. (A press on the tool's own line - a value, a choice - leaves the guide up.)
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (over) return hide();
      if (guide && e.target instanceof HTMLCanvasElement && e.target !== canvas) hide();
    },
    true,
  );
  window.addEventListener("blur", () => over && hide());
}
