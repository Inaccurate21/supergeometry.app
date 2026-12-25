/**
 * The commands of 2D design, each a short conversation: it asks for points,
 * objects, distances or words (typed on the command line or picked on the
 * drawing) and changes the drawing. The same commands run from the tool
 * buttons, from their names and short aliases typed (L, C, TR...), and from
 * the tests (with the answers scripted).
 */
import { add, angleOf, apply, dist, distTo, mapEnt, mirrorIn, moveBy, mul, norm, perp, polar, rotateAbout, scaleAbout, sub, sweepOf, TAU, unit, type M2, snapsOf, boxOf, dimDrawn, linearDir } from "./geom";
import { arc3, areaOf, arrayPath, arrayPolar, arrayRect, chamfer, circle3, cutOut, cutOutMany, along, donut, explode, extend, extensionOf, fenceHits, fillet, filletPolyline, join, lengthen, offset, pathLength, pointsAlong, polygon, rectangle, replaceText, slot, spanPart, splitAt, stretch, totalLength, trimSpan } from "./ops";
import { regionAt } from "./region";
import { CONSTRUCTION_LAYER, DEFAULT_LAYER, emptyDraft, entId, type Draft2D, type Ent2D, type HatchPattern, type V2 } from "./types";
import { Cancel, change, editable, isPoint, number, objects, point } from "./askers";
import { MORE_COMMANDS } from "./more";
import { tr } from "../i18n";
import { fmtDeg } from "../units";

export { Cancel };

/** What a command asks for, as the screen (or a test) answers it. */
export interface Ask {
  /** A point (picked or typed), a keyword (one of `keywords`, typed or chosen), or null (Enter: done). */
  point(prompt: string, o?: { base?: V2; preview?: (p: V2) => Ent2D[]; keywords?: string[]; /** Words offered too while the point just clicked is still tentative (it is put down first, then the word answers the next question). */ tentKeywords?: string[]; none?: boolean; size?: "wh" | "wh2"; turn?: number; /** No length and angle asked: the point is where it is clicked. */ free?: boolean; /** A click puts the point down at once (where something is moved to): the length and the angle can still be typed before it, they are not asked after it. */ now?: boolean; /** A click on such an object (not on a snap point) gives "#id@x,y". */ objects?: (e: Ent2D) => boolean }): Promise<V2 | string | null>;
  /** Objects (picked one by one or in a window; Enter: done). Those picked before the command, if any. */
  select(prompt: string, o?: { one?: boolean; filter?: (e: Ent2D) => boolean; /** Each object picked on its own, one of a group too (what is taken out of a group: picked as a group, all of it went and the group with it). */ apart?: boolean }): Promise<Ent2D[]>;
  /**
   * One object, and where on it it was picked (null: Enter). With `fence`, a drag across the drawing gives the path
   * dragged instead (TRIM's scissors): what it would do is drawn while it is dragged.
   */
  pick(prompt: string, o: PickAsk & { fence: (path: V2[], shift: boolean) => Ent2D[] }): Promise<Picked | Fenced | string | null>;
  pick(prompt: string, o?: PickAsk): Promise<Picked | string | null>;
  /** A number (typed, or two points' distance when `base` is given), a keyword, or null (Enter: the default). */
  num(prompt: string, o?: { def?: number; base?: V2; keywords?: string[]; angle?: boolean; /** A click gives the number at once (see point's `now`). */ now?: boolean }): Promise<number | string | null>;
  /**
   * A point with a number kept beside it in a box by the pointer - the box in use from the start, its value (`def`)
   * selected: typed over, or left as it is. The side an offset goes to, and how far. A click gives the point clicked;
   * Enter the point the pointer is at. `value: false`: the box is not shown (the point alone says it).
   */
  side(prompt: string, o: { label: string; def: number; value?: boolean; preview?: (p: V2, value: number) => Ent2D[]; keywords?: string[] }): Promise<{ p: V2; value: number } | string | null>;
  /** Words typed (null: Enter with nothing). */
  text(prompt: string, o?: { def?: string; multiline?: boolean }): Promise<string | null>;
}

/** What a pick may ask for. */
export interface PickAsk {
  filter?: (e: Ent2D) => boolean;
  keywords?: string[];
  any?: boolean;
  /** Drawn over the object under the pointer (what picking it there would do; `shift`: with Shift held). */
  preview?: (e: Ent2D, at: V2, shift: boolean) => Ent2D[];
}
/** An object picked, and where on it (`shift`: with Shift held). */
export interface Picked {
  e: Ent2D;
  at: V2;
  shift?: boolean;
}
/** A path dragged across the drawing. */
export interface Fenced {
  fence: V2[];
  shift?: boolean;
}

export interface Ctx {
  ask: Ask;
  /** The drawing now. */
  d(): Draft2D;
  /** The drawing changed (one undo step). */
  commit(fn: (d: Draft2D) => void): void;
  /** A line on the command line. */
  say(msg: string): void;
  /** What a new object is drawn with (the current layer, colour, linetype, width). */
  like(): Pick<Ent2D, "layer" | "color" | "linetype" | "lineweight">;
  /** The objects picked before the command (taken, then forgotten). */
  preselected(): Ent2D[];
  /** Picked again afterwards (what a command made or changed). */
  setSelection(ids: string[]): void;
  /** How big one screen pixel is in the drawing (for "near the pointer"). */
  pxSize?: () => number;
  /** Settings a command keeps between runs (the fillet radius, the offset distance...). */
  mem: Record<string, unknown>;
  /**
   * A setting of the app read, and with a value changed and kept as its window in Settings keeps it (the zoom per
   * notch of the wheel, ZOOMFACTOR).
   */
  setting?: (key: "zoomFactor", value?: number) => number;
  /** Zoom / view requests and anything the screen does itself. */
  view?: (what: "extents" | "window" | "all" | "previous" | "in" | "out", box?: [V2, V2]) => void;
  /** Open the plot window, the layer manager, a file... (things the screen shows). */
  open?: (what: string, arg?: unknown) => void | Promise<void>;
  /** The block window: its name, what becomes of the objects (null: cancelled). */
  blockForm?: (o: { name: string; ents: Ent2D[]; base: V2; names: string[] }) => Promise<{ name: string; after: "block" | "keep" | "delete" } | null>;
  /** The blocks to pick one from, each drawn small (null: none picked). */
  pickBlock?: (names: string[], now?: string) => Promise<string | null>;
}

export interface CommandDef {
  name: string;
  aliases: string[];
  label: string;
  group: "Draw" | "Annotate" | "Modify" | "Inquiry" | "Layers" | "View" | "File";
  icon?: string;
  run: (c: Ctx) => Promise<void>;
  /** A short how-to, shown when it starts and in the tool's tip. */
  hint: string;
}

const R2D = 180 / Math.PI;
const fmt = (v: number) => (Math.round(v * 10000) / 10000).toString();
/** An angle as the settings show angles: 27.25° or 27° 15′. */
const deg = (v: number) => fmtDeg(v, 4);

// ------------------------------------------------------------------ Draw

const LINE: CommandDef = {
  name: "LINE",
  aliases: ["L"],
  label: "Line",
  group: "Draw",
  icon: "line",
  hint: "Click points one after another, or drag from one to the next; after the first point type the length in mm, Tab, the angle. Click the first point again to close; double click, right click or Done ends",
  run: async (c) => {
    const first = await point(c, "First point");
    const pts: V2[] = [first];
    const made: string[] = [];
    for (;;) {
      const at = pts[pts.length - 1];
      const kw = pts.length >= 3 ? ["Close", "Undo"] : ["Undo"];
      // (Right after the third click, its point still tentative: Close is offered already - it puts that point down and closes.)
      const p = await c.ask.point("Next point [Close/Undo]", { base: at, keywords: kw, tentKeywords: pts.length === 2 ? ["Close"] : undefined, none: true, preview: (q) => [{ id: "_", ...c.like(), t: "line", a: at, b: q }] });
      if (p === null) break;
      if (p === "Undo") {
        if (pts.length > 1) {
          pts.pop();
          const id = made.pop();
          if (id) change(c, [id], []);
        }
        continue;
      }
      if (p === "Close") {
        if (pts.length < 3) continue;
        const e: Ent2D = { id: entId(), ...c.like(), t: "line", a: at, b: pts[0] };
        change(c, [], [e]);
        break;
      }
      if (!isPoint(p)) continue;
      if (dist(p, at) < 1e-12) continue;
      // Back on the first point: the shape closed, and the line done (as a sketch's line).
      if (pts.length >= 3 && dist(p, pts[0]) < 1e-9) {
        change(c, [], [{ id: entId(), ...c.like(), t: "line", a: at, b: pts[0] }]);
        break;
      }
      const e: Ent2D = { id: entId(), ...c.like(), t: "line", a: at, b: p };
      change(c, [], [e]);
      made.push(e.id);
      pts.push(p);
    }
  },
};

const PLINE: CommandDef = {
  name: "PLINE",
  aliases: ["PL"],
  label: "Polyline",
  group: "Draw",
  icon: "polyline",
  hint: "Click points; Arc and Line switch what comes next, the first point again closes it; double click, right click or Done ends",
  run: async (c) => {
    const pts: V2[] = [await point(c, "Start point")];
    const bulge: number[] = [];
    let arcs = false;
    let width = (c.mem.plWidth as number) ?? 0;
    const tangentAt = (): V2 | null => {
      const n = pts.length;
      if (n < 2) return null;
      const a = pts[n - 2];
      const b = pts[n - 1];
      const g = bulge[n - 2] ?? 0;
      if (!g) return unit(sub(b, a));
      // The way an arc run ends: turned from its chord by half its angle.
      const th = 4 * Math.atan(g);
      return polar([0, 0], 1, angleOf(sub(b, a)) + th / 2);
    };
    const arcBulgeTo = (a: V2, q: V2): number => {
      // A tangent arc from a to q: its bulge from the way in.
      const t = tangentAt() ?? unit(sub(q, a));
      const ch = sub(q, a);
      const th = 2 * (angleOf(ch) - angleOf(t));
      const half = Math.atan2(Math.sin(th / 2), Math.cos(th / 2));
      return Math.tan(half / 2);
    };
    const ent = (closed: boolean, extra?: [V2, number]): Ent2D => {
      const P = extra ? [...pts, extra[0]] : pts.slice();
      const B = extra ? [...bulge, extra[1]] : bulge.slice();
      while (B.length < P.length) B.push(0);
      return { id: "_", ...c.like(), t: "pline", pts: P, ...(B.some((g) => g) ? { bulge: B } : {}), ...(closed ? { closed: true } : {}), ...(width ? { width } : {}) };
    };
    let closed = false;
    for (;;) {
      const at = pts[pts.length - 1];
      const kw = arcs ? ["Line", "Close", "Undo", "Width"] : ["Arc", "Close", "Undo", "Width"];
      const p = await c.ask.point(arcs ? "Arc end point [Line/Close/Undo/Width]" : "Next point [Arc/Close/Undo/Width]", {
        base: at,
        keywords: kw,
        none: true,
        preview: (q) => [ent(false, [q, arcs ? arcBulgeTo(at, q) : 0])].map((e) => ({ ...e, pts: (e as any).pts, bulge: arcs ? [...bulge, arcBulgeTo(at, q), 0] : (e as any).bulge }) as Ent2D),
      });
      if (p === null) break;
      if (p === "Arc") (arcs = true);
      else if (p === "Line") (arcs = false);
      else if (p === "Width") width = c.mem.plWidth = await number(c, "Width", width);
      else if (p === "Undo") {
        if (pts.length > 1) (pts.pop(), bulge.pop());
      } else if (p === "Close") {
        if (pts.length >= 2) {
          if (arcs) bulge.push(arcBulgeTo(at, pts[0]));
          closed = true;
        }
        break;
      } else if (isPoint(p) && pts.length >= 3 && dist(p, pts[0]) < 1e-9) {
        // Back on the start: closed, and done.
        if (arcs) bulge.push(arcBulgeTo(at, pts[0]));
        closed = true;
        break;
      } else if (isPoint(p) && dist(p, at) > 1e-12) {
        bulge.push(arcs ? arcBulgeTo(at, p) : 0);
        pts.push(p);
      }
    }
    if (pts.length < 2) return;
    while (bulge.length < pts.length) bulge.push(0);
    const e: Ent2D = { id: entId(), ...c.like(), t: "pline", pts, ...(bulge.some((g) => g) ? { bulge } : {}), ...(closed ? { closed: true } : {}), ...(width ? { width } : {}) };
    change(c, [], [e]);
  },
};

const CIRCLE: CommandDef = {
  name: "CIRCLE",
  aliases: ["C"],
  label: "Circle",
  group: "Draw",
  icon: "circle",
  hint: "Pick the centre, then the radius (D for a diameter); 2P / 3P: through points",
  run: async (c) => {
    const p = await c.ask.point("Centre point [3P/2P]", { keywords: ["3P", "2P"] });
    let e: Ent2D | null = null;
    if (p === "3P") {
      const a = await point(c, "First point on the circle");
      const b = await point(c, "Second point", { base: a });
      const q = await point(c, "Third point", { base: b, preview: (x) => (circle3(a, b, x) ? [{ id: "_", ...c.like(), t: "circle", ...circle3(a, b, x)! }] : []) });
      const ci = circle3(a, b, q);
      if (!ci) return c.say("The three points are in line: no circle through them");
      e = { id: entId(), ...c.like(), t: "circle", ...ci };
    } else if (p === "2P") {
      const a = await point(c, "First end of the diameter");
      const b = await point(c, "Second end", { base: a, preview: (x) => [{ id: "_", ...c.like(), t: "circle", c: mul(add(a, x), 0.5), r: dist(a, x) / 2 }] });
      e = { id: entId(), ...c.like(), t: "circle", c: mul(add(a, b), 0.5), r: dist(a, b) / 2 };
    } else if (isPoint(p)) {
      const ctr = p;
      const last = (c.mem.circleR as number) ?? undefined;
      let v = await c.ask.num(last ? `Radius [Diameter] <${fmt(last)}>` : "Radius [Diameter]", { base: ctr, keywords: ["Diameter"], def: last });
      let r: number;
      if (v === "Diameter") {
        const dv = await number(c, "Diameter", last ? last * 2 : undefined, ctr);
        r = dv / 2;
      } else if (v === null && last) r = last;
      else if (typeof v === "number") r = v;
      else throw new Cancel();
      if (!(r > 0)) return c.say("The radius must be more than 0");
      c.mem.circleR = r;
      v = null;
      e = { id: entId(), ...c.like(), t: "circle", c: ctr, r };
    } else throw new Cancel();
    change(c, [], [e]);
  },
};

const ARC: CommandDef = {
  name: "ARC",
  aliases: ["A"],
  label: "Arc",
  group: "Draw",
  icon: "arc",
  hint: "Three points on it; or C: the centre first, then its start and end (anticlockwise)",
  run: async (c) => {
    const p = await c.ask.point("Start point [Centre]", { keywords: ["Centre"] });
    let e: Ent2D | null = null;
    if (p === "Centre") {
      const ctr = await point(c, "Centre");
      const s = await point(c, "Start point", { base: ctr });
      const r = dist(ctr, s);
      const a0 = angleOf(sub(s, ctr));
      const q = await c.ask.point("End point (anticlockwise) [Angle]", { base: ctr, keywords: ["Angle"], preview: (x) => [{ id: "_", ...c.like(), t: "arc", c: ctr, r, a0, a1: angleOf(sub(x, ctr)) }] });
      let a1: number;
      if (q === "Angle") a1 = a0 + ((await number(c, "Included angle (degrees)")) * Math.PI) / 180;
      else if (isPoint(q)) a1 = angleOf(sub(q, ctr));
      else throw new Cancel();
      e = { id: entId(), ...c.like(), t: "arc", c: ctr, r, a0: norm(a0), a1: norm(a1) };
    } else if (isPoint(p)) {
      const m = await point(c, "Second point", { base: p });
      const b = await point(c, "End point", { base: m, preview: (x) => (arc3(p, m, x) ? [{ id: "_", ...c.like(), t: "arc", ...arc3(p, m, x)! }] : []) });
      const a = arc3(p, m, b);
      if (!a) return c.say("The points are in line: no arc through them");
      e = { id: entId(), ...c.like(), t: "arc", ...a };
    } else throw new Cancel();
    change(c, [], [e]);
  },
};

const RECTANG: CommandDef = {
  name: "RECTANG",
  aliases: ["REC", "RECTANGLE"],
  label: "Rectangle",
  group: "Draw",
  icon: "rect",
  hint: "Pick a corner and the opposite one (or type @width,height); F rounds the corners, C chamfers them, R turns it",
  run: async (c) => {
    let fil = (c.mem.recF as number) ?? 0;
    let cha = (c.mem.recC as number) ?? 0;
    let rot = (c.mem.recR as number) ?? 0;
    let a: V2 | null = null;
    while (!a) {
      const p = await c.ask.point("First corner [Fillet/Chamfer/Rotation]", { keywords: ["Fillet", "Chamfer", "Rotation"] });
      if (p === "Fillet") (fil = c.mem.recF = await number(c, "Fillet radius", fil)), (cha = c.mem.recC = 0);
      else if (p === "Chamfer") (cha = c.mem.recC = await number(c, "Chamfer distance", cha)), (fil = c.mem.recF = 0);
      else if (p === "Rotation") rot = c.mem.recR = ((await number(c, "Rotation angle", rot * R2D)) * Math.PI) / 180;
      else if (isPoint(p)) a = p;
      else throw new Cancel();
    }
    const A = a;
    const corner = (q: V2): V2 => {
      if (!rot) return q;
      // Turned: the second corner taken in the rectangle's own axes.
      const u = polar([0, 0], 1, rot);
      const v = perp(u);
      const d = sub(q, A);
      return add(A, add(mul(u, d[0] * u[0] + d[1] * u[1]), mul(v, d[0] * v[0] + d[1] * v[1])));
    };
    const make = (q: V2): Ent2D => {
      if (!rot) return rectangle(A, q, c.like(), fil, cha);
      const u = polar([0, 0], 1, rot);
      const v = perp(u);
      const d = sub(q, A);
      const w = d[0] * u[0] + d[1] * u[1];
      const h = d[0] * v[0] + d[1] * v[1];
      const ctr = add(A, add(mul(u, w / 2), mul(v, h / 2)));
      return rectangle(sub(ctr, [Math.abs(w) / 2, Math.abs(h) / 2]), add(ctr, [Math.abs(w) / 2, Math.abs(h) / 2]), c.like(), fil, cha, rot);
    };
    // (Its size asked as a width and a height, along its own sides.)
    const b = await point(c, "Other corner", { base: A, size: "wh", turn: rot, preview: (q) => [make(corner(q))] });
    if (Math.abs(b[0] - A[0]) < 1e-12 && Math.abs(b[1] - A[1]) < 1e-12) return;
    change(c, [], [{ ...make(b), id: entId() }]);
  },
};

const POLYGON: CommandDef = {
  name: "POLYGON",
  aliases: ["POL"],
  label: "Polygon",
  group: "Draw",
  icon: "polygon",
  hint: "How many sides, the centre, then a corner (inscribed) or the middle of a side (C: circumscribed)",
  run: async (c) => {
    const n = Math.round(await number(c, "Number of sides", (c.mem.polN as number) ?? 6));
    if (n < 3 || n > 1024) return c.say("From 3 to 1024 sides");
    c.mem.polN = n;
    const ctr = await point(c, "Centre");
    let ins = (c.mem.polIns as boolean) ?? true;
    for (;;) {
      const p = await c.ask.point(ins ? "Corner (inscribed) [Circumscribed]" : "Middle of a side (circumscribed) [Inscribed]", { base: ctr, keywords: [ins ? "Circumscribed" : "Inscribed"], preview: (q) => [polygon(ctr, q, n, ins, c.like())] });
      if (p === "Circumscribed" || p === "Inscribed") {
        ins = c.mem.polIns = p === "Inscribed";
        continue;
      }
      if (!isPoint(p)) throw new Cancel();
      change(c, [], [polygon(ctr, p, n, ins, c.like())]);
      return;
    }
  },
};

const ELLIPSE: CommandDef = {
  name: "ELLIPSE",
  aliases: ["EL"],
  label: "Ellipse",
  group: "Draw",
  icon: "ellipse",
  hint: "Pick the centre, the end of one axis, then how far the other reaches",
  run: async (c) => {
    const ctr = await point(c, "Centre");
    const a = await point(c, "End of the first axis", { base: ctr });
    const rx = dist(ctr, a);
    const rot = angleOf(sub(a, ctr));
    const u = polar([0, 0], 1, rot + Math.PI / 2);
    const mk = (q: V2): Ent2D => ({ id: "_", ...c.like(), t: "ellipse", c: ctr, rx, ry: Math.max(1e-6, Math.abs((q[0] - ctr[0]) * u[0] + (q[1] - ctr[1]) * u[1])), rot });
    const v = await c.ask.num("Other axis's half length", { base: ctr });
    let ry: number;
    if (typeof v === "number") ry = v;
    else throw new Cancel();
    void mk;
    change(c, [], [{ id: entId(), ...c.like(), t: "ellipse", c: ctr, rx, ry, rot }]);
  },
};

const SPLINE: CommandDef = {
  name: "SPLINE",
  aliases: ["SPL"],
  label: "Spline",
  group: "Draw",
  icon: "spline",
  hint: "Pick the points the curve goes through; Enter ends, C closes it",
  run: async (c) => {
    const pts: V2[] = [await point(c, "First point")];
    let closed = false;
    for (;;) {
      const p = await c.ask.point("Next point [Close/Undo]", { base: pts[pts.length - 1], keywords: ["Close", "Undo"], none: true, preview: (q) => [{ id: "_", ...c.like(), t: "spline", pts: [...pts, q] }] });
      if (p === null) break;
      if (p === "Close") {
        closed = true;
        break;
      }
      if (p === "Undo") {
        if (pts.length > 1) pts.pop();
        continue;
      }
      if (isPoint(p)) pts.push(p);
    }
    if (pts.length < 2) return;
    change(c, [], [{ id: entId(), ...c.like(), t: "spline", pts, ...(closed ? { closed: true } : {}) }]);
  },
};

const POINT: CommandDef = {
  name: "POINT",
  aliases: ["PO"],
  label: "Point",
  group: "Draw",
  icon: "point",
  hint: "Pick where points go; Enter ends",
  run: async (c) => {
    for (;;) {
      const p = await c.ask.point("Point (Enter: done)", { none: true });
      if (!isPoint(p)) return;
      change(c, [], [{ id: entId(), ...c.like(), t: "point", p }]);
    }
  },
};

/** Construction lines (orange, dashed, not plotted - as the 3D sketch's): objects turned into them and back, or drawing them switched on. */
const CONSTRUCTION: CommandDef = {
  name: "CONSTRUCTION",
  aliases: ["CONS", "CONSTR"],
  label: "Construction line toggle",
  group: "Draw",
  icon: "construction",
  hint: "Select objects to turn them into construction lines (or back) - or Enter: what you draw next is construction (again: normal)",
  run: async (c) => {
    const pre = c.preselected();
    const s = pre.length ? pre : await c.ask.select("Objects to turn into construction lines or back (Enter: draw construction lines)");
    const ensure = (d: Draft2D) => {
      if (!d.layers.some((l) => l.name === CONSTRUCTION_LAYER)) d.layers.push({ ...emptyDraft().layers.find((l) => l.name === CONSTRUCTION_LAYER)! });
    };
    if (!s.length) {
      c.mem.consMode = !c.mem.consMode;
      if (c.mem.consMode && !c.d().layers.some((l) => l.name === CONSTRUCTION_LAYER)) c.commit(ensure);
      return c.say(c.mem.consMode ? "Drawing construction lines (CONSTRUCTION again: normal lines)" : "Drawing normal lines");
    }
    const back = s.every((e) => e.layer === CONSTRUCTION_LAYER);
    const ids = new Set(s.map((e) => e.id));
    const to = back ? (c.d().current === CONSTRUCTION_LAYER ? DEFAULT_LAYER : c.d().current) : CONSTRUCTION_LAYER;
    c.commit((d) => {
      ensure(d);
      d.ents = d.ents.map((e) => (ids.has(e.id) ? ({ ...e, layer: to, color: undefined, linetype: undefined } as Ent2D) : e));
    });
    c.say(back ? `${s.length} back to normal lines` : `${s.length} turned into construction lines`);
    c.setSelection([...ids]);
  },
};

const XLINE: CommandDef = {
  name: "XLINE",
  aliases: ["XL"],
  label: "Construction line",
  group: "Draw",
  icon: "xline",
  hint: "An endless line: pick a point and one it goes through - or H / V for level and upright ones",
  run: async (c) => {
    const p = await c.ask.point("Point [Horizontal/Vertical/Angle]", { keywords: ["Horizontal", "Vertical", "Angle"] });
    let dir: V2 | null = null;
    if (p === "Horizontal") dir = [1, 0];
    else if (p === "Vertical") dir = [0, 1];
    else if (p === "Angle") dir = polar([0, 0], 1, ((await number(c, "Angle (degrees)", 45)) * Math.PI) / 180);
    if (dir) {
      for (;;) {
        const q = await c.ask.point("Through point (Enter: done)", { none: true, preview: (x) => [{ id: "_", ...c.like(), t: "xline", p: x, d: dir! }] });
        if (!isPoint(q)) return;
        change(c, [], [{ id: entId(), ...c.like(), t: "xline", p: q, d: dir }]);
      }
    }
    if (!isPoint(p)) throw new Cancel();
    for (;;) {
      const q = await c.ask.point("Through point (Enter: done)", { base: p, none: true, preview: (x) => (dist(x, p) > 1e-9 ? [{ id: "_", ...c.like(), t: "xline", p, d: unit(sub(x, p)) }] : []) });
      if (!isPoint(q)) return;
      if (dist(q, p) > 1e-9) change(c, [], [{ id: entId(), ...c.like(), t: "xline", p, d: unit(sub(q, p)) }]);
    }
  },
};

const RAY: CommandDef = {
  name: "RAY",
  aliases: [],
  label: "Ray",
  group: "Draw",
  icon: "xline",
  hint: "A line from a point on without end: pick where it starts, then the way it goes",
  run: async (c) => {
    const p = await point(c, "Start point");
    for (;;) {
      const q = await c.ask.point("Through point (Enter: done)", { base: p, none: true, preview: (x) => (dist(x, p) > 1e-9 ? [{ id: "_", ...c.like(), t: "xline", p, d: unit(sub(x, p)), ray: true }] : []) });
      if (!isPoint(q)) return;
      if (dist(q, p) > 1e-9) change(c, [], [{ id: entId(), ...c.like(), t: "xline", p, d: unit(sub(q, p)), ray: true }]);
    }
  },
};

const DONUT: CommandDef = {
  name: "DONUT",
  aliases: ["DO"],
  label: "Donut",
  group: "Draw",
  icon: "circle",
  hint: "A filled ring: its inside and outside diameters, then where each goes",
  run: async (c) => {
    const i = await number(c, "Inside diameter", (c.mem.doI as number) ?? 5);
    const o = await number(c, "Outside diameter", (c.mem.doO as number) ?? 10);
    if (o <= i) return c.say("The outside must be bigger than the inside");
    c.mem.doI = i;
    c.mem.doO = o;
    for (;;) {
      const p = await c.ask.point("Centre (Enter: done)", { none: true, preview: (q) => [donut(q, i / 2, o / 2, c.like())] });
      if (!isPoint(p)) return;
      change(c, [], [donut(p, i / 2, o / 2, c.like())]);
    }
  },
};

const SLOT: CommandDef = {
  name: "SLOT",
  aliases: ["SL"],
  label: "Slot",
  group: "Draw",
  icon: "slot",
  hint: "A slot: the centres of its two ends, then its width",
  run: async (c) => {
    const a = await point(c, "First centre");
    const b = await point(c, "Second centre", { base: a });
    const w = await number(c, "Width", (c.mem.slotW as number) ?? 10, b);
    c.mem.slotW = w;
    change(c, [], [slot(a, b, w / 2, c.like())]);
  },
};

const REVCLOUD: CommandDef = {
  name: "REVCLOUD",
  aliases: ["RC"],
  label: "Revision cloud",
  group: "Annotate",
  icon: "cloud",
  hint: "Two opposite corners of the area to mark - or P its corners one by one, F drawn freehand, C round, O round an object; A the arcs' length, I arcs turned in",
  run: async (c) => {
    const arc = (c.mem.cloudArc as number) ?? Math.max(c.d().textHeight * 2, 2);
    const inv = !!c.mem.cloudInv;
    const cloud = (pts: V2[], id = "_"): Ent2D => ({ id, ...c.like(), t: "cloud", pts, arc, ...(inv ? { inv: true } : {}) });
    const p = await c.ask.point(`First corner [Polygonal/Freehand/Circle/Object/Arc length/Inverted${inv ? " (on)" : ""}]`, { keywords: ["Polygonal", "Freehand", "Circle", "Object", "Arc length", "Inverted"], free: true });
    if (p === "Arc length") {
      c.mem.cloudArc = await number(c, "Arc length", arc);
      return REVCLOUD.run(c);
    }
    if (p === "Inverted") {
      c.mem.cloudInv = !inv;
      c.say(!inv ? "Arcs turned in" : "Arcs bulging out");
      return REVCLOUD.run(c);
    }
    if (p === "Polygonal") {
      const pts: V2[] = [await point(c, "First point", { free: true })];
      for (;;) {
        const q = await c.ask.point("Next point (Enter: close)", { base: pts[pts.length - 1], none: true, free: true, preview: (x) => [cloud([...pts, x])] });
        if (!isPoint(q)) break;
        pts.push(q);
      }
      if (pts.length >= 3) change(c, [], [cloud(pts, entId())]);
      return;
    }
    if (p === "Freehand") {
      // Points as the pointer goes (an arc's length apart); a click near the start closes it.
      const pts: V2[] = [await point(c, "Start (then move round the area; click to close)", { free: true })];
      for (;;) {
        const q = await c.ask.point("Move round the area (click or Enter: close)", {
          none: true,
          free: true,
          preview: (x) => {
            if (dist(x, pts[pts.length - 1]) >= arc) pts.push(x);
            return [cloud([...pts, x])];
          },
        });
        if (isPoint(q) && dist(q, pts[pts.length - 1]) > arc * 0.3) pts.push(q);
        break;
      }
      if (pts.length >= 3) change(c, [], [cloud(pts, entId())]);
      return;
    }
    if (p === "Circle") {
      const C = await point(c, "Centre", { free: true });
      const ring = (r: number): V2[] => {
        const n = Math.max(8, Math.round((2 * Math.PI * r) / Math.max(arc, 1e-3)));
        return Array.from({ length: n }, (_, i) => polar(C, r, (i / n) * 2 * Math.PI));
      };
      const q = await point(c, "Radius", { base: C, preview: (x) => (dist(x, C) > 1e-9 ? [cloud(ring(dist(x, C)))] : []) });
      if (dist(q, C) > 1e-9) change(c, [], [cloud(ring(dist(q, C)), entId())]);
      return;
    }
    if (p === "Object") {
      const o = await c.ask.pick("Pick a closed polyline, a rectangle, a circle or a polygon", { filter: (e) => e.t === "circle" || (e.t === "pline" && !!e.closed) || e.t === "spline" });
      if (!o || typeof o === "string") throw new Cancel();
      const e = o.e;
      let pts: V2[] = [];
      if (e.t === "pline") pts = e.pts;
      else if (e.t === "circle") {
        const n = Math.max(8, Math.round((2 * Math.PI * e.r) / Math.max(arc, 1e-3)));
        pts = Array.from({ length: n }, (_, i) => polar(e.c, e.r, (i / n) * 2 * Math.PI));
      } else pts = pointsAlong(e, 64);
      const keep = await c.ask.point("Keep the object? [Yes/No]", { keywords: ["Yes", "No"], none: true, free: true });
      change(c, keep === "No" ? [e.id] : [], [cloud(pts, entId())]);
      return;
    }
    if (!isPoint(p)) throw new Cancel();
    const box = (q: V2): V2[] => [p, [q[0], p[1]], q, [p[0], q[1]]];
    const q = await point(c, "Opposite corner", { base: p, free: true, preview: (x) => [cloud(box(x))] });
    change(c, [], [cloud(box(q), entId())]);
  },
};

// ------------------------------------------------------------------ Annotate

const TEXT: CommandDef = {
  name: "TEXT",
  aliases: ["DT", "DTEXT"],
  label: "Text",
  group: "Annotate",
  icon: "text",
  hint: "Pick where it starts, then type it (each Enter: a new line below; Enter on an empty line ends). Its height is the drawing's text height; Height or Rotate at the first prompt change them",
  run: async (c) => {
    let align: "left" | "center" | "right" = (c.mem.textAlign as "left") ?? "left";
    // (No height and turn asked every time - a text is mostly level, at the drawing's height: asked only when wanted.)
    let h = c.d().textHeight;
    let rot = (((c.mem.textRot as number) ?? 0) * Math.PI) / 180;
    let p: V2 | null = null;
    while (!p) {
      const q = await c.ask.point(`Start point [Justify/Height/Rotate] (${align}, ${fmt(h)}${rot ? `, ${deg((rot * 180) / Math.PI)}` : ""})`, { keywords: ["Justify", "Height", "Rotate"] });
      if (q === "Justify") {
        const j = await c.ask.point("Justify [Left/Center/Right]", { keywords: ["Left", "Center", "Right"] });
        if (j === "Left" || j === "Center" || j === "Right") align = c.mem.textAlign = j.toLowerCase() as typeof align;
      } else if (q === "Height") {
        h = await number(c, "Height", h);
        c.commit((d) => void (d.textHeight = h));
      } else if (q === "Rotate") {
        rot = ((await number(c, "Rotation angle (degrees)", (rot * 180) / Math.PI)) * Math.PI) / 180;
        c.mem.textRot = (rot * 180) / Math.PI;
      } else if (isPoint(q)) p = q;
      else throw new Cancel();
    }
    let at = p;
    for (;;) {
      const s = await c.ask.text("Text (Enter on an empty line: done)");
      if (!s) return;
      change(c, [], [{ id: entId(), ...c.like(), t: "text", p: at, text: s, h, ...(rot ? { rot } : {}), ...(align !== "left" ? { align } : {}) }]);
      at = add(at, polar([0, 0], -h * 1.6, rot + Math.PI / 2));
    }
  },
};

const MTEXT: CommandDef = {
  name: "MTEXT",
  aliases: ["MT", "T"],
  label: "Paragraph text",
  group: "Annotate",
  icon: "text",
  hint: "Two corners of the box it fills, then type it (it wraps at the box's width)",
  run: async (c) => {
    const a = await point(c, "First corner");
    const b = await point(c, "Opposite corner (its width)", { base: a, preview: (q) => [{ id: "_", ...c.like(), t: "pline", pts: [a, [q[0], a[1]], q, [a[0], q[1]]], closed: true }] });
    const h = c.d().textHeight;
    const s = await c.ask.text("Text", { multiline: true });
    if (!s) return;
    const top: V2 = [Math.min(a[0], b[0]), Math.max(a[1], b[1]) - h];
    change(c, [], [{ id: entId(), ...c.like(), t: "text", p: top, text: s, h, width: Math.abs(b[0] - a[0]) }]);
  },
};

const LEADER: CommandDef = {
  name: "MLEADER",
  aliases: ["MLD", "LE", "LEADER", "QLEADER"],
  label: "Leader",
  group: "Annotate",
  icon: "leader",
  hint: "Pick what the arrow points at, then where the text goes (more points bend it), Enter, then type it",
  run: async (c) => {
    const pts: V2[] = [await point(c, "Arrow point")];
    for (;;) {
      const p = await c.ask.point(pts.length < 2 ? "Text point" : "Next point (Enter: write the text)", { base: pts[pts.length - 1], none: pts.length >= 2, preview: (q) => [{ id: "_", ...c.like(), t: "leader", pts: [...pts, q], text: "" }] });
      if (!isPoint(p)) break;
      pts.push(p);
      if (pts.length >= 3) break;
    }
    if (pts.length < 2) return;
    const s = (await c.ask.text("Text", { multiline: true })) ?? "";
    change(c, [], [{ id: entId(), ...c.like(), t: "leader", pts, text: s, h: c.d().textHeight }]);
  },
};

const TABLE: CommandDef = {
  name: "TABLE",
  aliases: ["TB"],
  label: "Table",
  group: "Annotate",
  icon: "table",
  hint: "How many columns and rows, then where its top left corner goes (double click a table to type in it)",
  run: async (c) => {
    const cols = Math.max(1, Math.round(await number(c, "Columns", (c.mem.tbC as number) ?? 3)));
    const rows = Math.max(1, Math.round(await number(c, "Rows", (c.mem.tbR as number) ?? 4)));
    c.mem.tbC = cols;
    c.mem.tbR = rows;
    const h = c.d().textHeight;
    const colW = Array.from({ length: cols }, () => h * 10);
    const mk = (p: V2): Ent2D => ({ id: "_", ...c.like(), t: "table", p, cells: Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, k) => (r === 0 ? `Column ${k + 1}` : ""))), colW, rowH: h * 2.2, h });
    const p = await point(c, "Top left corner", { preview: (q) => [mk(q)] });
    change(c, [], [{ ...mk(p), id: entId() }]);
  },
};

/** A dimension's own line put where the pointer is. */
const DIMS = (name: string, aliases: string[], label: string, kind: "linear" | "aligned", hint: string): CommandDef => ({
  name,
  aliases,
  label,
  group: "Annotate",
  icon: "ruler",
  hint,
  run: async (c) => {
    let a: V2;
    let b: V2;
    const dimmable = (e: Ent2D) => ["line", "pline", "arc", "circle"].includes(e.t);
    const p = await c.ask.point("First extension line origin, or click an object (Enter: pick an object)", { none: true, free: true, objects: dimmable });
    const clicked = typeof p === "string" ? /^#(.+)@(.+),(.+)$/.exec(p) : null;
    if (p === null || clicked) {
      let o: { e: Ent2D; at: V2 } | null = null;
      if (clicked) {
        const en = c.d().ents.find((x) => x.id === clicked[1]);
        if (en) o = { e: en, at: [Number(clicked[2]), Number(clicked[3])] };
      } else {
        const q = await c.ask.pick("Pick a line, an arc or a circle", { filter: dimmable });
        if (q && typeof q !== "string") o = q;
      }
      if (!o) throw new Cancel();
      const e = o.e;
      if (e.t === "line") [a, b] = [e.a, e.b];
      else if (e.t === "circle") [a, b] = [sub(e.c, [e.r, 0]), add(e.c, [e.r, 0])];
      else if (e.t === "arc") [a, b] = [polar(e.c, e.r, e.a0), polar(e.c, e.r, e.a1)];
      else if (e.t === "pline") {
        const s = along(e, o.at);
        void s;
        // The run picked.
        let best = 0;
        let bd = Infinity;
        for (let i = 0; i + 1 < e.pts.length + (e.closed ? 1 : 0); i++) {
          const P = e.pts[i];
          const Q = e.pts[(i + 1) % e.pts.length];
          const dd = dist(mul(add(P, Q), 0.5), o.at);
          if (dd < bd) (bd = dd), (best = i);
        }
        [a, b] = [e.pts[best], e.pts[(best + 1) % e.pts.length]];
      } else throw new Cancel();
    } else if (isPoint(p)) {
      a = p;
      b = await point(c, "Second extension line origin", { base: a, free: true });
    } else throw new Cancel();
    const mk = (at: V2): Ent2D => ({ id: "_", ...c.like(), t: "dim", kind, a, b, at });
    const at = await point(c, "Dimension line location", { preview: (q) => [mk(q)], free: true });
    const e = { ...mk(at), id: entId() } as Ent2D & { t: "dim" };
    if (kind === "linear") {
      const d = dimDrawn(e, c.d().dim);
      void d;
      // As placed: across or up and down, by where its line was put (as it was shown while placing it).
      e.dir = linearDir(a, b, at);
    }
    change(c, [], [e]);
    c.mem.lastDim = e.id;
  },
});
const DIMLINEAR = DIMS("DIMLINEAR", ["DLI", "DIM"], "Linear dimension", "linear", "Pick two points (or Enter and an object), then where the dimension line goes - across or up, as you move");
const DIMALIGNED = DIMS("DIMALIGNED", ["DAL"], "Aligned dimension", "aligned", "Pick two points (or Enter and an object), then where the dimension line goes - along the two points");

const DIMANGULAR: CommandDef = {
  name: "DIMANGULAR",
  aliases: ["DAN"],
  label: "Angular dimension",
  group: "Annotate",
  icon: "angle",
  hint: "Pick two lines (or an arc), then where the arc goes",
  run: async (c) => {
    const o1 = await c.ask.pick("Pick a line or an arc", { filter: (e) => e.t === "line" || e.t === "arc" });
    if (!o1 || typeof o1 === "string") throw new Cancel();
    let C: V2;
    let A: V2;
    let B: V2;
    if (o1.e.t === "arc") {
      C = o1.e.c;
      A = polar(o1.e.c, o1.e.r, o1.e.a0);
      B = polar(o1.e.c, o1.e.r, o1.e.a1);
    } else {
      const l1 = o1.e as Ent2D & { t: "line" };
      const o2 = await c.ask.pick("Pick the second line", { filter: (e) => e.t === "line" });
      if (!o2 || typeof o2 === "string") throw new Cancel();
      const l2 = o2.e as Ent2D & { t: "line" };
      const d1 = sub(l1.b, l1.a);
      const d2 = sub(l2.b, l2.a);
      const den = d1[0] * d2[1] - d1[1] * d2[0];
      if (Math.abs(den) < 1e-12) return c.say("The lines are parallel: no angle between them");
      const t = ((l2.a[0] - l1.a[0]) * d2[1] - (l2.a[1] - l1.a[1]) * d2[0]) / den;
      C = add(l1.a, mul(d1, t));
      // Each arm towards the end picked.
      A = dist(o1.at, l1.a) < dist(o1.at, l1.b) && dist(l1.a, C) > 1e-9 ? l1.a : dist(l1.b, C) > 1e-9 ? l1.b : l1.a;
      A = add(C, mul(unit(sub(o1.at, C)), dist(A, C)));
      B = add(C, mul(unit(sub(o2.at, C)), Math.max(dist(l2.a, C), dist(l2.b, C))));
    }
    const mk = (at: V2): Ent2D => ({ id: "_", ...c.like(), t: "dim", kind: "angular", a: A, b: B, c: C, at });
    const at = await point(c, "Arc location", { preview: (q) => [mk(q)], free: true });
    change(c, [], [{ ...mk(at), id: entId() }]);
  },
};

const DIMR = (name: string, aliases: string[], label: string, kind: "radius" | "diameter"): CommandDef => ({
  name,
  aliases,
  label,
  group: "Annotate",
  icon: "ruler",
  hint: "Pick a circle or an arc, then where the text goes",
  run: async (c) => {
    const o = await c.ask.pick("Pick an arc or a circle", { filter: (e) => e.t === "arc" || e.t === "circle" });
    if (!o || typeof o === "string") throw new Cancel();
    const e = o.e as Ent2D & { t: "arc" | "circle" };
    const mk = (at: V2): Ent2D => ({ id: "_", ...c.like(), t: "dim", kind, c: e.c, a: add(e.c, mul(unit(sub(at, e.c)), e.r)), b: e.c, at });
    const at = await point(c, "Dimension line location", { preview: (q) => [mk(q)], free: true });
    change(c, [], [{ ...mk(at), id: entId() }]);
  },
});
const DIMRADIUS = DIMR("DIMRADIUS", ["DRA"], "Radius dimension", "radius");
const DIMDIAMETER = DIMR("DIMDIAMETER", ["DDI"], "Diameter dimension", "diameter");

const DIMARC: CommandDef = {
  name: "DIMARC",
  aliases: ["DAR"],
  label: "Arc length dimension",
  group: "Annotate",
  icon: "arc",
  hint: "Pick an arc, then where the dimension goes",
  run: async (c) => {
    const o = await c.ask.pick("Pick an arc", { filter: (e) => e.t === "arc" });
    if (!o || typeof o === "string" || o.e.t !== "arc") throw new Cancel();
    const e = o.e;
    const mk = (at: V2): Ent2D => ({ id: "_", ...c.like(), t: "dim", kind: "arclen", c: e.c, a: polar(e.c, e.r, e.a0), b: polar(e.c, e.r, e.a1), at });
    const at = await point(c, "Arc location", { preview: (q) => [mk(q)], free: true });
    change(c, [], [{ ...mk(at), id: entId() }]);
  },
};

const DIMORDINATE: CommandDef = {
  name: "DIMORDINATE",
  aliases: ["DOR"],
  label: "Ordinate dimension",
  group: "Annotate",
  icon: "ruler",
  hint: "Pick the origin (0,0) once, then points: each one's distance from it, across or up as you move",
  run: async (c) => {
    const o = (c.mem.ordO as V2) ?? (await point(c, "Origin (0,0)"));
    c.mem.ordO = o;
    for (;;) {
      const p = await c.ask.point("Feature point [Origin] (Enter: done)", { keywords: ["Origin"], none: true });
      if (p === "Origin") {
        c.mem.ordO = await point(c, "Origin (0,0)");
        continue;
      }
      if (!isPoint(p)) return;
      const org = c.mem.ordO as V2;
      const mk = (at: V2): Ent2D => {
        const across = Math.abs(at[1] - p[1]) > Math.abs(at[0] - p[0]);
        return { id: "_", ...c.like(), t: "dim", kind: "ordinate", a: org, b: p, at: across ? [p[0], at[1]] : [at[0], p[1]], dir: across ? "h" : "v" };
      };
      const at = await point(c, "Leader end", { base: p, preview: (q) => [mk(q)] });
      change(c, [], [{ ...mk(at), id: entId() }]);
    }
  },
};

/** DIMCONTINUE / DIMBASELINE: more linear dimensions from the last one. */
const DIMCHAIN = (name: string, aliases: string[], label: string, base: boolean): CommandDef => ({
  name,
  aliases,
  label,
  group: "Annotate",
  icon: "ruler",
  hint: base ? "Points measured each from the first point of the last dimension, stacked" : "Points measured each from the one before, in a line",
  run: async (c) => {
    let last = c.d().ents.find((e) => e.id === c.mem.lastDim && e.t === "dim") as (Ent2D & { t: "dim" }) | undefined;
    if (!last) {
      const o = await c.ask.pick("Pick a linear dimension to go on from", { filter: (e) => e.t === "dim" && (e.kind === "linear" || e.kind === "aligned") });
      if (!o || typeof o === "string") throw new Cancel();
      last = o.e as Ent2D & { t: "dim" };
    }
    for (;;) {
      const prev: Ent2D & { t: "dim" } = last!;
      const from = base ? prev.a : prev.b;
      const step = c.d().dim.text * (c.d().dim.scale || 1) * 2.5;
      const mk = (p: V2): Ent2D & { t: "dim" } => {
        const u = prev.kind === "linear" ? (prev.dir === "v" ? ([0, 1] as V2) : ([1, 0] as V2)) : unit(sub(prev.b, prev.a));
        const n = perp(u);
        const off = (prev.at[0] - prev.a[0]) * n[0] + (prev.at[1] - prev.a[1]) * n[1];
        const k = base ? off + Math.sign(off || 1) * step : off;
        const at = add(add(from, mul(n, k)), mul(u, ((p[0] - from[0]) * u[0] + (p[1] - from[1]) * u[1]) / 2));
        return { id: "_", ...c.like(), t: "dim", kind: prev.kind, dir: prev.dir, a: from, b: p, at };
      };
      const p = await c.ask.point("Second extension line origin (Enter: done)", { base: from, none: true, preview: (q) => [mk(q)] });
      if (!isPoint(p)) return;
      const e = { ...mk(p), id: entId() };
      change(c, [], [e]);
      last = e;
      c.mem.lastDim = e.id;
    }
  },
});
const DIMCONTINUE = DIMCHAIN("DIMCONTINUE", ["DCO"], "Continue dimension", false);
const DIMBASELINE = DIMCHAIN("DIMBASELINE", ["DBA"], "Baseline dimension", true);

const HATCH: CommandDef = {
  name: "HATCH",
  aliases: ["H", "BH", "BHATCH"],
  label: "Hatch",
  group: "Draw",
  icon: "hatch",
  hint: "Pick inside closed areas (islands inside are left out); P chooses the pattern, S its scale, A its angle, O: pick closed objects instead",
  run: async (c) => {
    // (The pattern, scale and angle as kept - the side panel changes them while picking, and the preview follows.)
    c.mem.hPat ??= "ansi31";
    c.mem.hScale ??= 1;
    c.mem.hAng ??= 0;
    const now = () => ({ pattern: c.mem.hPat as HatchPattern, scale: c.mem.hScale as number, angle: c.mem.hAng as number });
    const loopsAll: V2[][][] = [];
    const visible = () => c.d().ents.filter((e) => {
      const l = c.d().layers.find((x) => x.name === e.layer);
      return !l || (l.on && !l.frozen);
    });
    for (;;) {
      const p = await c.ask.point(`Pick inside an area [Pattern/Scale/Angle/Objects] (Enter: done)`, {
        keywords: ["Pattern", "Scale", "Angle", "Objects"],
        none: true,
        free: true,
        preview: (q) => {
          const r = regionAt(visible(), q, c.d().blocks);
          return r ? [{ id: "_", ...c.like(), t: "hatch", loops: r, ...now() }] : [];
        },
      });
      if (p === null) break;
      if (p === "Pattern") {
        const s = await c.ask.point("Pattern [Solid/Ansi31/Ansi32/Ansi37/Cross/Dots/Brick/Honey/Earth/Steel]", { keywords: ["Solid", "Ansi31", "Ansi32", "Ansi37", "Cross", "Dots", "Brick", "Honey", "Earth", "Steel"] });
        if (typeof s === "string") c.mem.hPat = s.toLowerCase() as HatchPattern;
        continue;
      }
      if (p === "Scale") {
        c.mem.hScale = await number(c, "Pattern scale", now().scale);
        continue;
      }
      if (p === "Angle") {
        c.mem.hAng = ((await number(c, "Pattern angle (degrees)", now().angle * R2D)) * Math.PI) / 180;
        continue;
      }
      if (p === "Objects") {
        const os = await c.ask.select("Select closed objects", { filter: (e) => (e.t === "pline" && !!e.closed) || e.t === "circle" || (e.t === "ellipse" && e.a0 === undefined) || (e.t === "spline" && !!e.closed) });
        for (const o of os) {
          const ps = o.t === "circle" ? Array.from({ length: 72 }, (_, i) => polar(o.c, o.r, (TAU * i) / 72)) : regionOutline(o);
          if (ps.length >= 3) loopsAll.push([ps]);
        }
        continue;
      }
      if (!isPoint(p)) continue;
      const r = regionAt(visible(), p, c.d().blocks);
      if (!r) c.say("No closed area round that point (the lines must meet)");
      else loopsAll.push(r);
    }
    if (!loopsAll.length) return;
    const like = c.like();
    change(
      c,
      [],
      loopsAll.map((loops) => ({ id: entId(), ...like, t: "hatch", loops, ...now() })),
    );
  },
};
const regionOutline = (e: Ent2D): V2[] => {
  const r = regionAt([e], e.t === "pline" ? centroidish(e.pts) : [0, 0]);
  if (r) return r[0];
  return e.t === "pline" ? e.pts : [];
};
const centroidish = (pts: V2[]): V2 => {
  // A point surely inside: the middle of the first run moved in a hair.
  const a = pts[0];
  const b = pts[1];
  const m = mul(add(a, b), 0.5);
  const n = perp(unit(sub(b, a)));
  return add(m, mul(n, 1e-4 * Math.max(1, dist(a, b))));
};

const BLOCK: CommandDef = {
  name: "BLOCK",
  aliases: ["B"],
  label: "Make block",
  group: "Draw",
  icon: "block",
  hint: "Pick its objects, then its base point: a window asks its name and what becomes of the objects",
  run: async (c) => {
    const os = await objects(c, "Select objects for the block");
    if (!os.length) throw new Cancel();
    const base = await point(c, "Base point (where the block is held when put in)");
    const names = Object.keys(c.d().blocks);
    let n = names.length + 1;
    while (names.includes(`Block${n}`)) n++;
    const f = c.blockForm ? await c.blockForm({ name: `Block${n}`, ents: os, base, names }) : { name: ((await c.ask.text("Block name", { def: `Block${n}` })) ?? "").trim() || `Block${n}`, after: "block" as const };
    if (!f || !f.name.trim()) throw new Cancel();
    const name = f.name.trim();
    if (c.d().blocks[name]) c.say(`The block ${name} is made again`);
    const ids = new Set(os.map((e) => e.id));
    const ins: Ent2D = { id: entId(), ...c.like(), t: "insert", block: name, p: base, sx: 1, sy: 1, rot: 0 };
    c.commit((d) => {
      d.blocks[name] = { base, ents: os.map((e) => ({ ...e })) };
      if (f.after !== "keep") d.ents = d.ents.filter((e) => !ids.has(e.id));
      if (f.after === "block") d.ents.push(ins);
    });
    if (f.after === "block") c.setSelection([ins.id]);
    c.say(`Block ${name}: ${os.length} objects`);
  },
};

const INSERT: CommandDef = {
  name: "INSERT",
  aliases: ["I"],
  label: "Insert block",
  group: "Draw",
  icon: "block",
  hint: "Which block, then where it goes (S: its scale, R: its turn)",
  run: async (c) => {
    const names = Object.keys(c.d().blocks);
    if (!names.length) return c.say("No blocks in this drawing yet - make one with BLOCK");
    const name = c.pickBlock
      ? await c.pickBlock(names, (c.mem.insName as string) ?? undefined)
      : (await c.ask.text(`Block name (${names.join(", ")})`, { def: (c.mem.insName as string) ?? names[0] }))?.trim() || (c.mem.insName as string) || names[0];
    if (!name) throw new Cancel();
    if (!c.d().blocks[name]) return c.say(`No block named ${name}`);
    c.mem.insName = name;
    let s = (c.mem.insS as number) ?? 1;
    let rot = (c.mem.insR as number) ?? 0;
    for (;;) {
      const p = await c.ask.point("Insertion point [Scale/Rotate] (Enter: done)", { keywords: ["Scale", "Rotate"], none: true, preview: (q) => [{ id: "_", ...c.like(), t: "insert", block: name, p: q, sx: s, sy: s, rot }] });
      if (p === "Scale") s = c.mem.insS = await number(c, "Block scale", s);
      else if (p === "Rotate") rot = c.mem.insR = ((await number(c, "Rotation (degrees)", rot * R2D)) * Math.PI) / 180;
      else if (isPoint(p)) change(c, [], [{ id: entId(), ...c.like(), t: "insert", block: name, p, sx: s, sy: s, rot }]);
      else return;
    }
  },
};

// ------------------------------------------------------------------ Modify

const ERASE: CommandDef = {
  name: "ERASE",
  aliases: ["E", "DEL"],
  label: "Erase",
  group: "Modify",
  icon: "trash",
  hint: "Pick what to erase, Enter",
  run: async (c) => {
    const os = await objects(c);
    if (os.length) change(c, os.map((e) => e.id), []);
    c.say(`${os.length} erased`);
  },
};

/** MOVE / COPY: by a base point and a second point (or a typed distance). */
const MOVECOPY = (name: string, aliases: string[], label: string, copy: boolean): CommandDef => ({
  name,
  aliases,
  label,
  group: "Modify",
  icon: copy ? "copy" : "move",
  hint: copy ? "Pick what to copy, a base point, then where each copy goes (Enter ends); A: an array of copies in a row" : "Pick what to move, a base point, then where it goes",
  run: async (c) => {
    const os = await objects(c);
    if (!os.length) return;
    const p = await c.ask.point("Base point [Displacement]", { keywords: ["Displacement"] });
    let base: V2;
    if (p === "Displacement") {
      const d = await point(c, "Displacement (x,y)");
      if (copy) change(c, [], os.map((e) => ({ ...mapEnt(e, moveBy(d)), id: entId() })));
      else change(c, [], [], os.map((e) => mapEnt(e, moveBy(d))));
      return;
    }
    if (!isPoint(p)) throw new Cancel();
    base = p;
    const pv = (q: V2) => os.map((e) => ({ ...mapEnt(e, moveBy(sub(q, base))), id: "_" }));
    if (!copy) {
      const q = await point(c, "Second point", { base, now: true, preview: pv });
      change(c, [], [], os.map((e) => mapEnt(e, moveBy(sub(q, base)))));
      return;
    }
    const made: string[] = [];
    for (;;) {
      const q = await c.ask.point("Second point [Array] (Enter: done)", { base, now: true, keywords: ["Array"], none: true, preview: pv });
      if (q === "Array") {
        const n = Math.round(await number(c, "How many in the row (with the first)", 3));
        const to = await point(c, "Second point (the next one in the row)", { base, now: true, preview: pv });
        const d = sub(to, base);
        const out: Ent2D[] = [];
        for (let i = 1; i < n; i++) for (const e of os) out.push({ ...mapEnt(e, moveBy(mul(d, i))), id: entId() });
        change(c, [], out);
        continue;
      }
      if (!isPoint(q)) break;
      const out = os.map((e) => ({ ...mapEnt(e, moveBy(sub(q, base))), id: entId() }));
      change(c, [], out);
      made.push(...out.map((e) => e.id));
    }
  },
});
const MOVE = MOVECOPY("MOVE", ["M"], "Move", false);
const COPY = MOVECOPY("COPY", ["CO", "CP"], "Copy", true);

const ROTATE: CommandDef = {
  name: "ROTATE",
  aliases: ["RO"],
  label: "Rotate",
  group: "Modify",
  icon: "rotate",
  hint: "Pick what to turn, the point it turns round, then the angle (C: keep the original too; R: to a reference angle)",
  run: async (c) => {
    const os = await objects(c);
    if (!os.length) return;
    const base = await point(c, "Base point");
    let keep = false;
    for (;;) {
      const v = await c.ask.num(`Rotation angle [Copy/Reference]${keep ? " (copy)" : ""}`, { base, angle: true, now: true, keywords: ["Copy", "Reference"] });
      let a: number;
      if (v === "Copy") {
        keep = !keep;
        continue;
      }
      if (v === "Reference") {
        const r1 = await number(c, "Reference angle (degrees)", 0);
        const r2 = await number(c, "New angle (degrees)", 0);
        a = ((r2 - r1) * Math.PI) / 180;
      } else if (typeof v === "number") a = v;
      else throw new Cancel();
      const m = rotateAbout(base, a);
      if (keep) change(c, [], os.map((e) => ({ ...mapEnt(e, m), id: entId() })));
      else change(c, [], [], os.map((e) => mapEnt(e, m)));
      return;
    }
  },
};

const SCALE: CommandDef = {
  name: "SCALE",
  aliases: ["SC"],
  label: "Scale",
  group: "Modify",
  icon: "scale",
  hint: "Pick what to scale, the base point, then the factor (R: so a length you pick becomes one you type)",
  run: async (c) => {
    const os = await objects(c);
    if (!os.length) return;
    const base = await point(c, "Base point");
    let keep = false;
    for (;;) {
      const v = await c.ask.num(`Scale factor [Copy/Reference]${keep ? " (copy)" : ""}`, { keywords: ["Copy", "Reference"] });
      let k: number;
      if (v === "Copy") {
        keep = !keep;
        continue;
      }
      if (v === "Reference") {
        const a = await point(c, "Reference length: first point");
        const b = await point(c, "Second point", { base: a });
        const L = await number(c, "New length", dist(a, b));
        k = L / Math.max(dist(a, b), 1e-12);
      } else if (typeof v === "number") k = v;
      else throw new Cancel();
      if (!(k > 0)) return c.say("The factor must be more than 0");
      const m = scaleAbout(base, k);
      if (keep) change(c, [], os.map((e) => ({ ...mapEnt(e, m), id: entId() })));
      else change(c, [], [], os.map((e) => mapEnt(e, m)));
      return;
    }
  },
};

const MIRROR: CommandDef = {
  name: "MIRROR",
  aliases: ["MI"],
  label: "Mirror",
  group: "Modify",
  icon: "mirror",
  hint: "Pick what to mirror, then two points of the mirror line. The originals stay (E before the second point: they go); text stays readable",
  run: async (c) => {
    const os = await objects(c);
    if (!os.length) return;
    const a = await point(c, "First point of the mirror line");
    const m = (b: V2): M2 => mirrorIn(a, b);
    // (Nothing asked after the line: the originals are kept unless said otherwise before its second point.)
    let erase = false;
    for (;;) {
      const b = await c.ask.point(erase ? "Second point of the mirror line (the originals go) [Keep originals]" : "Second point of the mirror line [Erase originals]", {
        base: a,
        now: true,
        keywords: [erase ? "Keep originals" : "Erase originals"],
        preview: (q) => (dist(q, a) > 1e-9 ? os.map((e) => ({ ...mirrorEnt(e, m(q)), id: "_" })) : []),
      });
      if (b === "Erase originals" || b === "Keep originals") {
        erase = b === "Erase originals";
        continue;
      }
      if (!isPoint(b)) throw new Cancel();
      if (dist(b, a) < 1e-9) continue;
      const out = os.map((e) => ({ ...mirrorEnt(e, m(b)), id: entId() }));
      if (erase) change(c, os.map((e) => e.id), out);
      else change(c, [], out);
      return;
    }
  },
};
/** Mirrored, its text still reading the right way (as MIRRTEXT 0). */
function mirrorEnt(e: Ent2D, m: M2): Ent2D {
  const out = mapEnt(e, m);
  if (out.t === "text" && e.t === "text") {
    // The text where its mirror image would stand, reading left to right.
    const box = boxOf(e);
    if (box) {
      const mid = mul(add(box[0], box[1]), 0.5);
      const mm = apply(m, mid);
      return { ...e, id: out.id, p: add(e.p, sub(mm, mid)) };
    }
  }
  return out;
}

/** What OFFSET can copy to one side. */
const OFFSETS = ["line", "arc", "circle", "pline", "ellipse", "spline", "xline"];
const OFFSET: CommandDef = {
  name: "OFFSET",
  aliases: ["O"],
  label: "Offset",
  group: "Modify",
  icon: "offset",
  hint: "Pick the lines (or have them picked before), Enter; the distance is in the box - type another or leave it; move to the side it goes and click. T: through a point, B: both sides",
  run: (c) => runOffset(c, false),
};
/** Offset, and Offset both sides (the same, a copy on each side to start with). */
export async function runOffset(c: Ctx, both: boolean): Promise<void> {
  const can = (e: Ent2D) => OFFSETS.includes(e.t) && editable(c.d())(e);
  let through = false;
  // What is picked already is what is offset; else the lines are picked now (Enter ends the picking).
  let os = c.preselected().filter(can);
  for (;;) {
    if (!os.length) {
      os = await c.ask.select("Objects to offset (Enter: done)", { filter: can });
      if (!os.length) return;
    }
    const picked = os;
    // (The distance of the last time, or 5 the first time: there in the box to type over or leave.)
    const last = (c.mem.offD as number) > 0 ? (c.mem.offD as number) : 5;
    const made = (p: V2, v: number): Ent2D[] =>
      picked.flatMap((e) => {
        const dd = through ? distToEnt(e, p) : v;
        if (!(dd > 0)) return [];
        const one = offset(e, dd, p);
        if (!one) return [];
        if (!both) return [one];
        // The other side too: from a point just past the object, the way from the pointer to it.
        const foot = sidePoint(e, p);
        const twin = dist(p, foot) > 1e-12 ? offset(e, dd, add(foot, mul(unit(sub(foot, p)), Math.max(1e-6, dd * 1e-3)))) : null;
        return twin ? [one, twin] : [one];
      });
    const words = [through ? "Distance" : "Through", both ? "One side" : "Both sides"];
    const r = await c.ask.side(`${through ? "Point the copy goes through" : "Side to offset to"}${both ? " (both sides)" : ""} [${words.join("/")}]`, {
      label: "Distance",
      def: last,
      value: !through,
      keywords: words,
      preview: (p, v) => made(p, v).map((x) => ({ ...x, id: "_" })),
    });
    if (r === "Through" || r === "Distance") {
      through = r === "Through";
      continue;
    }
    if (r === "Both sides" || r === "One side") {
      both = r === "Both sides";
      continue;
    }
    if (!r || typeof r === "string") return;
    if (!through) {
      if (!(r.value > 0)) {
        c.say("The distance must be more than 0");
        continue;
      }
      c.mem.offD = r.value;
    }
    const out = made(r.p, r.value);
    if (!out.length) c.say("That can't be offset so far");
    else change(c, [], out);
    // The tool stays on: the next lines, the same distance.
    os = [];
  }
}
/** The point of an object's path nearest q (what "the other side of it" is measured through). */
const sidePoint = (e: Ent2D, q: V2): V2 => {
  if (e.t === "circle" || e.t === "arc") return add(e.c, mul(unit(dist(q, e.c) > 1e-12 ? sub(q, e.c) : [1, 0]), e.r));
  if (e.t === "line" || e.t === "xline") {
    const a = e.t === "line" ? e.a : e.p;
    const u = unit(e.t === "line" ? sub(e.b, e.a) : e.d);
    return add(a, mul(u, (q[0] - a[0]) * u[0] + (q[1] - a[1]) * u[1]));
  }
  const ps = pointsAlong(e, 400);
  return ps.reduce((b, p) => (dist(p, q) < dist(b, q) ? p : b), ps[0] ?? q);
};
const distToEnt = (e: Ent2D, q: V2) => {
  const s = along(e, q);
  void s;
  if (e.t === "circle" || e.t === "arc") return Math.abs(dist(q, e.c) - e.r);
  if (e.t === "line") {
    const u = unit(sub(e.b, e.a));
    return Math.abs((q[0] - e.a[0]) * -u[1] + (q[1] - e.a[1]) * u[0]);
  }
  if (e.t === "xline") {
    const u = unit(e.d);
    return Math.abs((q[0] - e.p[0]) * -u[1] + (q[1] - e.p[1]) * u[0]);
  }
  // Nearest point on its path.
  const ps = pointsAlong(e, 400);
  return Math.min(...ps.map((p) => dist(p, q)));
};

/** What can be cut or run on, and what cuts: lines of every linetype and layer (construction ones too), arcs, circles, polylines, curves - not texts, dimensions or hatches. */
const CUTTABLE = ["line", "arc", "circle", "pline", "ellipse", "spline"];
const CUTTERS = [...CUTTABLE, "xline", "insert"];
/** A preview as TRIM shows it: the part that goes - red and dashed over a mask that hides the line under it. */
const asCut = (x: Ent2D): Ent2D[] => [{ ...x, id: "_cutmask" } as Ent2D, { ...x, id: "_cut" } as Ent2D];
/** A preview as EXTEND shows it: the run added, green. */
const asAdd = (x: Ent2D): Ent2D[] => [{ ...x, id: "_add" } as Ent2D];

/**
 * TRIM / EXTEND, the quick way: nothing to choose first - every object of the drawing is a cutting edge (a
 * boundary). The part under the pointer shows as it would go (red, dashed) or grow (green); a click does it; a drag
 * across the drawing does it to every part the path crosses ("scissors"). Shift, or the option, turns Trim into
 * Extend and back. The tool stays on until Enter or Esc. Cutting edges of one's own choosing are an option (and are
 * taken from what was picked before the tool).
 */
const TRIMEXT = (name: string, aliases: string[], label: string, ext0: boolean): CommandDef => ({
  name,
  aliases,
  label,
  group: "Modify",
  icon: ext0 ? "extend" : "trim",
  hint: ext0
    ? "Point at the end of a line: the run it would add shows green, a click adds it. Drag across several to run them all on. Shift: trim instead. Enter or Esc ends"
    : "Point at a part: what would be cut shows red, a click cuts it. Drag across several to cut them all. Shift: extend instead. Enter or Esc ends",
  run: async (c) => {
    const pre = c.preselected();
    /** The edges chosen (null: every object - the quick way). */
    let edges: Ent2D[] | null = pre.length ? pre : null;
    let ext = ext0;
    const shownNow = () => {
      const d = c.d();
      return d.ents.filter((e) => {
        const l = d.layers.find((x) => x.name === e.layer);
        return !l || (l.on && !l.frozen);
      });
    };
    const bounds = () => {
      const d = c.d();
      return edges ? edges.map((e) => d.ents.find((x) => x.id === e.id) ?? e) : shownNow().filter((e) => CUTTERS.includes(e.t));
    };
    const blocks = () => c.d().blocks;
    const can = (e: Ent2D) => CUTTABLE.includes(e.t) && editable(c.d())(e);
    /** What a click at `at` on `e` would take away: the object's id and the stretches (or all of it). */
    const span = (e: Ent2D, at: V2) => {
      const sp = trimSpan(e, bounds(), at, blocks());
      // (Cutting edges of one's own, and none crosses it there: left alone. The quick way: nothing crosses it - all of it goes.)
      return !sp || (sp.whole && edges) ? null : sp;
    };
    /** Every part a path dragged across the drawing would take away, by object. */
    const fenced = (path: V2[]) => {
      const by = new Map<string, { e: Ent2D; whole: boolean; cuts: [number, number][] }>();
      for (const h of fenceHits(shownNow().filter(can), path, blocks())) {
        const sp = span(h.e, h.at);
        if (!sp) continue;
        const g = by.get(h.e.id) ?? { e: h.e, whole: false, cuts: [] };
        if (sp.whole) g.whole = true;
        else g.cuts.push([sp.lo, sp.hi]);
        by.set(h.e.id, g);
      }
      return [...by.values()];
    };
    /** Every line a path dragged across the drawing would run on, each as it would be after (its end nearest the path). */
    const fencedLonger = (path: V2[]) => {
      const now = new Map<string, { from: Ent2D; to: Ent2D }>();
      for (const h of fenceHits(shownNow().filter(can), path, blocks())) {
        const cur = now.get(h.e.id)?.to ?? h.e;
        const x = extend(cur, bounds(), h.at, blocks());
        if (x) now.set(h.e.id, { from: h.e, to: x });
      }
      return [...now.values()];
    };
    for (;;) {
      const prompt = ext
        ? `Extend: click the end of a line, or drag across several${edges ? " (to the boundaries picked)" : ""} [Trim/Boundaries/Undo]`
        : `Trim: click a part, or drag across several${edges ? " (at the cutting edges picked)" : ""} [Extend/Cutting edges/Undo]`;
      const o = await c.ask.pick(prompt, {
        filter: can,
        keywords: ext ? ["Trim", "Boundaries", "Undo"] : ["Extend", "Cutting edges", "Undo"],
        preview: (e, at, shift) => {
          if (ext !== shift) {
            const x = extend(e, bounds(), at, blocks());
            const run = x ? extensionOf(e, x) : null;
            return run ? asAdd(run) : [];
          }
          const sp = span(e, at);
          const part = sp ? spanPart(e, sp.lo, sp.hi) : null;
          return part ? asCut(part) : [];
        },
        fence: (path, shift) => {
          if (ext !== shift) return fencedLonger(path).flatMap(({ from, to }) => { const run = extensionOf(from, to); return run ? asAdd(run) : []; });
          return fenced(path).flatMap((g) => (g.whole ? asCut({ ...g.e }) : g.cuts.flatMap(([lo, hi]) => { const part = spanPart(g.e, lo, hi); return part ? asCut(part) : []; })));
        },
      });
      if (o === "Undo") {
        c.open?.("undo");
        continue;
      }
      if (o === "Extend" || o === "Trim") {
        ext = o === "Extend";
        continue;
      }
      if (o === "Cutting edges" || o === "Boundaries") {
        const s = await c.ask.select(ext ? "Select boundaries (Enter: every object)" : "Select cutting edges (Enter: every object)");
        edges = s.length ? s : null;
        continue;
      }
      if (!o || typeof o === "string") return;
      const extending = ext !== !!o.shift;
      /** (The edges themselves may have been cut: the new pieces take their place.) */
      const swap = (gone: string[], put: Ent2D[]) => {
        if (edges && edges.some((e) => gone.includes(e.id))) edges = [...edges.filter((e) => !gone.includes(e.id)), ...put];
      };
      if ("fence" in o) {
        if (extending) {
          const xs = fencedLonger(o.fence);
          if (xs.length) change(c, [], [], xs.map((x) => x.to));
          else c.say("Nothing there reaches a boundary that way");
          continue;
        }
        const gs = fenced(o.fence);
        if (!gs.length) continue;
        const put = gs.flatMap((g) => (g.whole ? [] : cutOutMany(g.e, g.cuts)));
        change(c, gs.map((g) => g.e.id), put);
        swap(gs.map((g) => g.e.id), put);
        continue;
      }
      if (extending) {
        const x = extend(o.e, bounds(), o.at, blocks());
        if (!x) c.say("It doesn't reach a boundary that way");
        else change(c, [], [], [x]);
        continue;
      }
      const sp = span(o.e, o.at);
      if (!sp) {
        c.say("Nothing crosses it there - erase it with ERASE");
        continue;
      }
      const put = sp.whole ? [] : cutOutMany(o.e, [[sp.lo, sp.hi]]);
      change(c, [o.e.id], put);
      swap([o.e.id], put);
    }
  },
});
const TRIM = TRIMEXT("TRIM", ["TR"], "Trim", false);
const EXTEND = TRIMEXT("EXTEND", ["EX"], "Extend", true);

const FILLET: CommandDef = {
  name: "FILLET",
  aliases: ["F"],
  label: "Fillet",
  group: "Modify",
  icon: "fillet",
  hint: "Pick two lines to round into each other (R: the radius; P: every corner of a polyline; radius 0: a sharp corner)",
  run: async (c) => {
    let r = (c.mem.filR as number) ?? 0;
    for (;;) {
      const o1 = await c.ask.pick(`First object [Radius/Polyline] (radius ${fmt(r)})`, { keywords: ["Radius", "Polyline"], filter: (e) => (e.t === "line" || e.t === "pline") && editable(c.d())(e) });
      if (o1 === "Radius") {
        r = c.mem.filR = await number(c, "Fillet radius", r);
        continue;
      }
      if (o1 === "Polyline") {
        const p = await c.ask.pick("Pick a polyline", { filter: (e) => e.t === "pline" });
        if (!p || typeof p === "string" || p.e.t !== "pline") throw new Cancel();
        change(c, [], [], [filletPolyline(p.e, r)]);
        return;
      }
      if (!o1 || typeof o1 === "string") throw new Cancel();
      if (o1.e.t === "pline") {
        change(c, [], [], [filletPolyline(o1.e, r)]);
        return;
      }
      const o2 = await c.ask.pick("Second object", { filter: (e) => e.t === "line" && e.id !== o1.e.id && editable(c.d())(e) });
      if (!o2 || typeof o2 === "string") throw new Cancel();
      const f = fillet(o1.e, o1.at, o2.e, o2.at, r);
      if (!f) return c.say("Those can't be rounded so (parallel, or the radius is too big)");
      change(c, [], f.arc ? [f.arc] : [], f.out);
      return;
    }
  },
};

const CHAMFER: CommandDef = {
  name: "CHAMFER",
  aliases: ["CHA"],
  label: "Chamfer",
  group: "Modify",
  icon: "chamfer",
  hint: "Pick two lines to cut the corner between them (D: the two distances)",
  run: async (c) => {
    let d1 = (c.mem.chD1 as number) ?? 1;
    let d2 = (c.mem.chD2 as number) ?? 1;
    for (;;) {
      const o1 = await c.ask.pick(`First line [Distance] (${fmt(d1)}, ${fmt(d2)})`, { keywords: ["Distance"], filter: (e) => e.t === "line" && editable(c.d())(e) });
      if (o1 === "Distance") {
        d1 = c.mem.chD1 = await number(c, "First distance", d1);
        d2 = c.mem.chD2 = await number(c, "Second distance", d1);
        continue;
      }
      if (!o1 || typeof o1 === "string") throw new Cancel();
      const o2 = await c.ask.pick("Second line", { filter: (e) => e.t === "line" && e.id !== o1.e.id && editable(c.d())(e) });
      if (!o2 || typeof o2 === "string") throw new Cancel();
      const f = chamfer(o1.e, o1.at, o2.e, o2.at, d1, d2);
      if (!f) return c.say("Those can't be chamfered so (parallel, or the distances are too big)");
      change(c, [], f.line ? [f.line] : [], f.out);
      return;
    }
  },
};

const ARRAY: CommandDef = {
  name: "ARRAY",
  aliases: ["AR", "ARRAYRECT", "ARRAYPOLAR", "ARRAYPATH"],
  label: "Array",
  group: "Modify",
  icon: "array",
  hint: "Pick what to repeat, then R: rows and columns, P: round a centre, A: along a path",
  run: async (c) => {
    const os = await objects(c);
    if (!os.length) return;
    const k = await c.ask.point("Array type [Rectangular/Polar/pAth]", { keywords: ["Rectangular", "Polar", "pAth"] });
    if (k === "Rectangular") {
      const rows = Math.max(1, Math.round(await number(c, "Rows", (c.mem.arR as number) ?? 3)));
      const cols = Math.max(1, Math.round(await number(c, "Columns", (c.mem.arC as number) ?? 4)));
      const box = os.map((e) => boxOf(e, c.d().blocks, c.d().dim)).filter((b): b is [V2, V2] => !!b);
      const w = box.length ? Math.max(...box.map((b) => b[1][0])) - Math.min(...box.map((b) => b[0][0])) : 10;
      const h = box.length ? Math.max(...box.map((b) => b[1][1])) - Math.min(...box.map((b) => b[0][1])) : 10;
      const dy = rows > 1 ? await number(c, "Distance between rows", (c.mem.arDy as number) ?? h * 1.5) : 0;
      const dx = cols > 1 ? await number(c, "Distance between columns", (c.mem.arDx as number) ?? w * 1.5) : 0;
      Object.assign(c.mem, { arR: rows, arC: cols, arDx: dx, arDy: dy });
      change(c, [], arrayRect(os, rows, cols, dx, dy));
    } else if (k === "Polar") {
      const ctr = await point(c, "Centre of the array");
      const n = Math.max(2, Math.round(await number(c, "Number of items", (c.mem.arN as number) ?? 6)));
      const fill = ((await number(c, "Angle to fill (+ anticlockwise)", 360)) * Math.PI) / 180;
      const rot = await c.ask.point("Rotate the items as they go round? [Yes/No] <Yes>", { keywords: ["Yes", "No"], none: true });
      c.mem.arN = n;
      change(c, [], arrayPolar(os, ctr, n, Math.abs(fill) >= TAU - 1e-9 ? TAU : fill, rot !== "No"));
    } else if (k === "pAth") {
      const p = await c.ask.pick("Path (a line, arc, polyline, spline, circle)", { filter: (e) => ["line", "arc", "pline", "spline", "circle", "ellipse"].includes(e.t) });
      if (!p || typeof p === "string") throw new Cancel();
      const base = await point(c, "Base point of the objects");
      const n = Math.max(2, Math.round(await number(c, "Number of items", (c.mem.arN as number) ?? 6)));
      const al = await c.ask.point("Turn the items with the path? [Yes/No] <Yes>", { keywords: ["Yes", "No"], none: true });
      change(c, os.map((e) => e.id), arrayPath(os, p.e, base, n, al !== "No"));
    } else throw new Cancel();
  },
};

const EXPLODE: CommandDef = {
  name: "EXPLODE",
  aliases: ["X"],
  label: "Explode",
  group: "Modify",
  icon: "explode",
  hint: "Pick polylines, blocks, dimensions, hatches, tables: each into its parts",
  run: async (c) => {
    const os = await objects(c);
    let n = 0;
    const rem: string[] = [];
    const out: Ent2D[] = [];
    for (const e of os) {
      const x = explode(e, c.d().blocks, c.d().dim);
      if (!x) continue;
      n++;
      rem.push(e.id);
      out.push(...x);
    }
    if (n) change(c, rem, out);
    c.say(n ? `${n} exploded into ${out.length}` : "Nothing there can be exploded");
    c.setSelection(out.map((e) => e.id));
  },
};

const JOIN: CommandDef = {
  name: "JOIN",
  aliases: ["J"],
  label: "Join",
  group: "Modify",
  icon: "join",
  hint: "Pick lines, arcs and polylines whose ends meet: one polyline (lines in line: one line)",
  run: async (c) => {
    const os = (await objects(c)).filter((e) => e.t === "line" || e.t === "arc" || (e.t === "pline" && !e.closed));
    if (os.length < 2) return c.say("Pick two or more lines, arcs or open polylines");
    const out = join(os, Math.max(1e-6, (c.mem.joinGap as number) ?? 1e-6));
    change(c, os.map((e) => e.id), out);
    c.say(`${os.length} objects joined into ${out.length}`);
  },
};

const BREAK: CommandDef = {
  name: "BREAK",
  aliases: ["BR"],
  label: "Break",
  group: "Modify",
  icon: "break",
  hint: "Click the object where the gap starts, then where it ends: the part between shows red (the same place twice: split in two there). F: the first place chosen again",
  run: async (c) => {
    const o = await c.ask.pick("Select the object (where the gap starts)", { filter: (e) => ["line", "arc", "circle", "pline", "ellipse", "spline"].includes(e.t) && editable(c.d())(e) });
    if (!o || typeof o === "string") throw new Cancel();
    // (Only places on the object are asked for: no length and no angle by the pointer.)
    const gap = (from: V2) => (q: V2): Ent2D[] => {
      const [s0, s1] = [along(o.e, from), along(o.e, q)];
      const part = Math.abs(s1 - s0) > 1e-9 ? spanPart(o.e, Math.min(s0, s1), Math.max(s0, s1)) : null;
      return part ? asCut(part) : [];
    };
    const q = await c.ask.point("Second break point [First point] (@: the same point)", { keywords: ["First point"], free: true, preview: gap(o.at) });
    let a = o.at;
    let b: V2;
    if (q === "First point") {
      a = await point(c, "First break point", { free: true });
      b = await point(c, "Second break point", { free: true, preview: gap(a) });
    } else if (isPoint(q)) b = q;
    else throw new Cancel();
    const s0 = along(o.e, a);
    const s1 = along(o.e, b);
    const out = Math.abs(s1 - s0) < 1e-9 ? splitAt(o.e, a) : cutOut(o.e, s0, s1);
    change(c, [o.e.id], out);
  },
};

const BREAKATPOINT: CommandDef = {
  name: "BREAKATPOINT",
  aliases: ["BRP"],
  label: "Break at point",
  group: "Modify",
  icon: "break",
  hint: "Click the object, then the place to split it at",
  run: async (c) => {
    const o = await c.ask.pick("Select the object", { filter: (e) => ["line", "arc", "pline", "spline"].includes(e.t) && editable(c.d())(e) });
    if (!o || typeof o === "string") throw new Cancel();
    const p = await point(c, "Break point", { free: true });
    change(c, [o.e.id], splitAt(o.e, p));
  },
};

const STRETCH: CommandDef = {
  name: "STRETCH",
  aliases: ["S"],
  label: "Stretch",
  group: "Modify",
  icon: "stretch",
  hint: "Two corners of a window round the points to move, a base point, then where to",
  run: async (c) => {
    const a = await point(c, "First corner of the window");
    const b = await point(c, "Opposite corner", { base: a, preview: (q) => [{ id: "_", layer: DEFAULT_LAYER, color: "#2f8cff", t: "pline", pts: [a, [q[0], a[1]], q, [a[0], q[1]]], closed: true, linetype: "dashed" }] });
    const lo: V2 = [Math.min(a[0], b[0]), Math.min(a[1], b[1])];
    const hi: V2 = [Math.max(a[0], b[0]), Math.max(a[1], b[1])];
    const d = c.d();
    const touched = d.ents.filter((e) => editable(d)(e) && snapsOf(e).some((s) => s.p[0] >= lo[0] && s.p[0] <= hi[0] && s.p[1] >= lo[1] && s.p[1] <= hi[1]));
    if (!touched.length) return c.say("No points inside that window");
    const base = await point(c, "Base point");
    const to = await point(c, "Second point", { base, preview: (q) => stretch(touched, lo, hi, sub(q, base)).map((e) => ({ ...e, id: "_" })) });
    change(c, [], [], stretch(touched, lo, hi, sub(to, base)));
  },
};

const LENGTHEN: CommandDef = {
  name: "LENGTHEN",
  aliases: ["LEN"],
  label: "Lengthen",
  group: "Modify",
  icon: "extend",
  hint: "DE: by how much, T: to what total; then pick the ends to change",
  run: async (c) => {
    const k = await c.ask.point("By how much, or to what length [DElta/Total]", { keywords: ["DElta", "Total"] });
    const total = k === "Total";
    if (k !== "Total" && k !== "DElta") throw new Cancel();
    const v = await number(c, total ? "Total length" : "Length to add (- to shorten)", (c.mem.lenV as number) ?? 10);
    c.mem.lenV = v;
    for (;;) {
      const o = await c.ask.pick("Pick near the end to change (Enter: done)", { filter: (e) => (e.t === "line" || e.t === "arc") && editable(c.d())(e) });
      if (!o || typeof o === "string") return;
      const x = total ? lengthen(o.e, o.at, 0, v) : lengthen(o.e, o.at, v);
      if (!x) c.say("Not so (it would be nothing, or a whole circle)");
      else change(c, [], [], [x]);
    }
  },
};

const MATCHPROP: CommandDef = {
  name: "MATCHPROP",
  aliases: ["MA"],
  label: "Match properties",
  group: "Modify",
  icon: "brush",
  hint: "Pick the object to copy from, then those to give its layer, colour, linetype and width",
  run: async (c) => {
    const src = await c.ask.pick("Source object");
    if (!src || typeof src === "string") throw new Cancel();
    const s = src.e;
    for (;;) {
      const o = await c.ask.pick("Destination object (Enter: done)", { filter: editable(c.d()) });
      if (!o || typeof o === "string") return;
      const e = { ...o.e, layer: s.layer } as Ent2D;
      for (const k of ["color", "linetype", "lineweight"] as const) {
        if (s[k] === undefined) delete (e as unknown as Record<string, unknown>)[k];
        else (e as unknown as Record<string, unknown>)[k] = s[k];
      }
      if (e.t === "text" && s.t === "text") Object.assign(e, { h: s.h, bold: s.bold, italic: s.italic });
      if (e.t === "hatch" && s.t === "hatch") Object.assign(e, { pattern: s.pattern, scale: s.scale, angle: s.angle });
      change(c, [], [], [e]);
    }
  },
};

const DIVIDE = (name: string, aliases: string[], label: string, measure: boolean): CommandDef => ({
  name,
  aliases,
  label,
  group: "Modify",
  icon: "point",
  hint: measure ? "Pick an object, then the distance: a point every so far along it" : "Pick an object, then into how many parts: points between them",
  run: async (c) => {
    const o = await c.ask.pick("Select the object", { filter: (e) => ["line", "arc", "circle", "pline", "spline", "ellipse"].includes(e.t) });
    if (!o || typeof o === "string") throw new Cancel();
    const v = await number(c, measure ? "Segment length" : "Number of segments", measure ? (c.mem.measV as number) ?? 10 : (c.mem.divN as number) ?? 4);
    if (measure) c.mem.measV = v;
    else c.mem.divN = v;
    const pts = measure ? pointsAlong(o.e, undefined, v) : pointsAlong(o.e, Math.round(v));
    change(c, [], pts.map((p) => ({ id: entId(), ...c.like(), t: "point", p })));
    c.say(`${pts.length} points`);
  },
});
const DIVIDEC = DIVIDE("DIVIDE", ["DIV"], "Divide", false);
const MEASUREC = DIVIDE("MEASURE", ["ME"], "Measure out", true);

const ALIGN: CommandDef = {
  name: "ALIGN",
  aliases: ["AL"],
  label: "Align",
  group: "Modify",
  icon: "move",
  hint: "Pick what to move, then a point on it and where it goes, then a second pair: moved and turned to fit (scaled if asked)",
  run: async (c) => {
    const os = await objects(c);
    if (!os.length) return;
    const s1 = await point(c, "First source point");
    const d1 = await point(c, "First destination point", { base: s1 });
    const s2 = await c.ask.point("Second source point (Enter: only move)", { none: true });
    if (!isPoint(s2)) return void change(c, [], [], os.map((e) => mapEnt(e, moveBy(sub(d1, s1)))));
    const d2 = await point(c, "Second destination point", { base: d1 });
    const sc = await c.ask.point("Scale to fit? [Yes/No] <No>", { keywords: ["Yes", "No"], none: true });
    const turn = angleOf(sub(d2, d1)) - angleOf(sub(s2, s1));
    const k = sc === "Yes" ? dist(d1, d2) / Math.max(dist(s1, s2), 1e-12) : 1;
    const m: M2 = [1, 0, 0, 1, 0, 0];
    const comp = (a: M2, b: M2): M2 => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
    const mm = comp(moveBy(d1), comp(rotateAbout([0, 0], turn), comp(scaleAbout([0, 0], k), comp(moveBy([-s1[0], -s1[1]]), m))));
    change(c, [], [], os.map((e) => mapEnt(e, mm)));
  },
};

const OVERKILL: CommandDef = {
  name: "OVERKILL",
  aliases: ["OK"],
  label: "Delete duplicates",
  group: "Modify",
  icon: "trash",
  hint: "Pick objects (Enter: all): those drawn twice in the same place, and zero-length lines, are deleted",
  run: async (c) => {
    let os = c.preselected();
    if (!os.length) os = await c.ask.select("Select objects (Enter: everything)");
    if (!os.length) os = c.d().ents.filter(editable(c.d()));
    const keyOf = (e: Ent2D) => {
      const r = (v: unknown): unknown => (typeof v === "number" ? Math.round(v * 1e6) / 1e6 : Array.isArray(v) ? v.map(r) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== "id").map(([k, x]) => [k, r(x)])) : v);
      if (e.t === "line") {
        const [a, b] = [e.a, e.b].sort((x, y) => x[0] - y[0] || x[1] - y[1]);
        return JSON.stringify(r({ ...e, a, b }));
      }
      return JSON.stringify(r(e));
    };
    const seen = new Set<string>();
    const gone: string[] = [];
    for (const e of os) {
      if (e.t === "line" && dist(e.a, e.b) < 1e-9) {
        gone.push(e.id);
        continue;
      }
      const k = keyOf(e);
      if (seen.has(k)) gone.push(e.id);
      else seen.add(k);
    }
    if (gone.length) change(c, gone, []);
    c.say(`${gone.length} duplicates deleted`);
  },
};

const FIND: CommandDef = {
  name: "FIND",
  aliases: ["FR"],
  label: "Find and replace",
  group: "Annotate",
  icon: "search",
  hint: "Type what to find and what to put in its place, in every text, leader, table and dimension",
  run: async (c) => {
    const f = await c.ask.text("Find");
    if (!f) throw new Cancel();
    const r = (await c.ask.text("Replace with")) ?? "";
    const res = replaceText(c.d().ents, f, r);
    if (res.count) c.commit((d) => void (d.ents = res.ents));
    c.say(`${res.count} replaced`);
  },
};

// ------------------------------------------------------------------ Groups and leader arrows

const GROUP: CommandDef = {
  name: "GROUP",
  aliases: ["G"],
  label: "Group",
  group: "Modify",
  icon: "component",
  hint: "Select objects, then a name: picking one of them picks them all (Ungroup, or Group edit for its options)",
  run: async (c) => {
    const pre = c.preselected();
    const s = pre.length ? pre : await objects(c, "Select objects to group");
    if (s.length < 2) return c.say("A group needs two objects or more");
    const n = Object.keys(c.d().groups ?? {}).length + 1;
    const name = ((await c.ask.text("Group name", { def: `Group ${n}` })) ?? "").trim() || `Group ${n}`;
    const id = `g${entId()}`;
    const ids = new Set(s.map((e) => e.id));
    c.commit((d) => {
      d.groups = { ...(d.groups ?? {}), [id]: { name, selectable: true } };
      d.ents = d.ents.map((e) => (ids.has(e.id) ? { ...e, group: id } : e));
    });
    c.setSelection([...ids]);
    c.say(`"${name}": ${s.length} objects`);
  },
};

/** What is left of the groups once objects leave them: a group of one or none is gone. */
const tidyGroups = (d: Draft2D) => {
  const count = new Map<string, number>();
  for (const e of d.ents) if (e.group) count.set(e.group, (count.get(e.group) ?? 0) + 1);
  for (const e of d.ents) if (e.group && (count.get(e.group) ?? 0) < 2) delete e.group;
  for (const g of Object.keys(d.groups ?? {})) if ((count.get(g) ?? 0) < 2) delete d.groups![g];
};

const UNGROUP: CommandDef = {
  name: "UNGROUP",
  aliases: ["UNG"],
  label: "Ungroup",
  group: "Modify",
  icon: "ungroup",
  hint: "Select a group's objects: the group goes, the objects stay",
  run: async (c) => {
    const pre = c.preselected();
    const s = pre.length ? pre : await objects(c, "Select the groups to break up");
    const gs = new Set(s.map((e) => e.group).filter((g): g is string => !!g));
    if (!gs.size) return c.say("None of those is in a group");
    c.commit((d) => {
      d.ents = d.ents.map((e) => (e.group && gs.has(e.group) ? { ...e, group: undefined } : e));
      tidyGroups(d);
    });
    c.say(`${gs.size} group(s) broken up`);
  },
};

const GROUPEDIT: CommandDef = {
  name: "GROUPEDIT",
  aliases: ["GE"],
  label: "Group edit",
  group: "Modify",
  icon: "component",
  hint: "Pick an object of a group, then: Add or Remove objects, Rename it, or switch Selectable (one picks all) on or off",
  run: async (c) => {
    const o = await c.ask.pick("Pick an object of the group", { filter: (e) => !!e.group });
    if (!o || typeof o === "string" || !o.e.group) throw new Cancel();
    const gid = o.e.group;
    for (;;) {
      const g = c.d().groups?.[gid];
      if (!g) return;
      const k = await c.ask.point(`"${g.name}" [Add/Remove/Rename/Selectable] (Enter: done)`, { keywords: ["Add", "Remove", "Rename", "Selectable"], none: true, free: true });
      if (k === "Add") {
        const s = await objects(c, "Objects to add");
        const ids = new Set(s.map((e) => e.id));
        c.commit((d) => {
          d.ents = d.ents.map((e) => (ids.has(e.id) ? { ...e, group: gid } : e));
          tidyGroups(d);
        });
      } else if (k === "Remove") {
        const s = await c.ask.select("Objects to take out of it", { filter: (e) => e.group === gid, apart: true });
        const ids = new Set(s.map((e) => e.id));
        c.commit((d) => {
          d.ents = d.ents.map((e) => (ids.has(e.id) ? { ...e, group: undefined } : e));
          tidyGroups(d);
        });
      } else if (k === "Rename") {
        const name = ((await c.ask.text("New name", { def: g.name })) ?? "").trim();
        if (name) c.commit((d) => void (d.groups![gid] = { ...d.groups![gid], name }));
      } else if (k === "Selectable") {
        c.commit((d) => void (d.groups![gid] = { ...d.groups![gid], selectable: !g.selectable }));
        c.say(!g.selectable ? "Picking one picks the whole group" : "Each object picked on its own");
      } else return;
    }
  },
};

const LEADERADD: CommandDef = {
  name: "LEADERADD",
  aliases: ["AIMLEADERADD", "LEA"],
  label: "Add leader arrow",
  group: "Annotate",
  icon: "leader",
  hint: "Pick a leader, then where more arrows point (each joins it where it bends to the text; Enter: done)",
  run: async (c) => {
    const o = await c.ask.pick("Pick a leader", { filter: (e) => e.t === "leader" });
    if (!o || typeof o === "string" || o.e.t !== "leader") throw new Cancel();
    const id = o.e.id;
    for (;;) {
      const L = c.d().ents.find((e) => e.id === id) as (Ent2D & { t: "leader" }) | undefined;
      if (!L) return;
      const join = L.pts[Math.max(0, L.pts.length - 2)];
      const p = await c.ask.point("Arrow point (Enter: done)", { none: true, free: true, preview: (q) => [{ ...L, id: "_", more: [...(L.more ?? []), [q]] }] });
      if (!isPoint(p)) return;
      if (dist(p, join) < 1e-9) continue;
      c.commit((d) => void (d.ents = d.ents.map((e) => (e.id === id && e.t === "leader" ? { ...e, more: [...(e.more ?? []), [p]] } : e))));
    }
  },
};

const LEADERREMOVE: CommandDef = {
  name: "LEADERREMOVE",
  aliases: ["AIMLEADERREMOVE", "LR"],
  label: "Remove leader arrow",
  group: "Annotate",
  icon: "leader",
  hint: "Pick a leader, then the arrows to take off (the nearest to each pick; the text keeps one)",
  run: async (c) => {
    const o = await c.ask.pick("Pick a leader", { filter: (e) => e.t === "leader" && !!e.more?.length });
    if (!o || typeof o === "string" || o.e.t !== "leader") throw new Cancel();
    const id = o.e.id;
    for (;;) {
      const L = c.d().ents.find((e) => e.id === id) as (Ent2D & { t: "leader" }) | undefined;
      if (!L || !L.more?.length) return;
      const p = await c.ask.point("Arrow to take off (Enter: done)", { none: true, free: true });
      if (!isPoint(p)) return;
      // The arrows' tips: the first one's, then the others'.
      const tips = [L.pts[0], ...L.more.map((a) => a[0])];
      let best = 0;
      tips.forEach((t, i) => dist(t, p) < dist(tips[best], p) && (best = i));
      c.commit((d) => void (d.ents = d.ents.map((e) => {
        if (e.id !== id || e.t !== "leader" || !e.more?.length) return e;
        if (best > 0) return { ...e, more: e.more.filter((_, i) => i !== best - 1) };
        // The first arrow off: the next one takes its place (its tip to where the leader bends).
        const [next, ...rest] = e.more;
        const join = e.pts[Math.max(0, e.pts.length - 2)];
        return { ...e, pts: [...next, join, ...e.pts.slice(Math.max(1, e.pts.length - 1))], more: rest.length ? rest : undefined };
      })));
    }
  },
};

// ------------------------------------------------------------------ Inquiry

const DIST: CommandDef = {
  name: "DIST",
  aliases: ["DI"],
  label: "Distance",
  group: "Inquiry",
  icon: "ruler",
  hint: "Pick two points: the distance between them, its angle and how far across and up",
  run: async (c) => {
    const a = await point(c, "First point");
    const b = await point(c, "Second point", { base: a, free: true, preview: (q) => [{ id: "_", layer: DEFAULT_LAYER, color: "#2f8cff", t: "line", a, b: q }] });
    const d = sub(b, a);
    c.say(`Distance = ${fmt(dist(a, b))},  Angle = ${deg(norm(angleOf(d)) * R2D)},  ΔX = ${fmt(d[0])},  ΔY = ${fmt(d[1])}`);
  },
};

const AREA: CommandDef = {
  name: "AREA",
  aliases: ["AA"],
  label: "Area",
  group: "Inquiry",
  icon: "area",
  hint: "Pick corners round the area (Enter: done) - or O: a closed object - or I: inside an area",
  run: async (c) => {
    const p = await c.ask.point("First corner [Object/Inside]", { keywords: ["Object", "Inside"], free: true });
    if (p === "Object") {
      const o = await c.ask.pick("Select a closed object");
      if (!o || typeof o === "string") throw new Cancel();
      const a = areaOf(o.e);
      return c.say(a ? `Area = ${fmt(a.area)},  Perimeter = ${fmt(a.perimeter)}` : "That object isn't closed");
    }
    if (p === "Inside") {
      const q = await point(c, "Pick inside the area", { free: true });
      const r = regionAt(c.d().ents, q, c.d().blocks);
      if (!r) return c.say("No closed area round that point");
      const a = areaOf({ id: "_", layer: "0", t: "hatch", loops: r, pattern: "solid", scale: 1, angle: 0 })!;
      return c.say(`Area = ${fmt(a.area)} (islands taken away),  Perimeter = ${fmt(a.perimeter)}`);
    }
    if (!isPoint(p)) throw new Cancel();
    const pts: V2[] = [p];
    for (;;) {
      const q = await c.ask.point("Next corner (Enter: done)", { base: pts[pts.length - 1], none: true, free: true, preview: (x) => [{ id: "_", layer: DEFAULT_LAYER, color: "#2f8cff", t: "pline", pts: [...pts, x], closed: true }] });
      if (!isPoint(q)) break;
      pts.push(q);
    }
    if (pts.length < 3) return;
    const a = areaOf({ id: "_", layer: "0", t: "pline", pts, closed: true })!;
    c.say(`Area = ${fmt(a.area)},  Perimeter = ${fmt(a.perimeter)}`);
  },
};

const ID: CommandDef = {
  name: "ID",
  aliases: [],
  label: "Point coordinates",
  group: "Inquiry",
  icon: "point",
  hint: "Pick a point: its X and Y",
  run: async (c) => {
    const p = await point(c, "Point", { free: true });
    c.say(`X = ${fmt(p[0])},  Y = ${fmt(p[1])}`);
  },
};

/** The object nearest the pointer (within a few pixels), for measuring as it moves. */
const nearEnt = (c: Ctx, q: V2, ok: (e: Ent2D) => boolean = () => true): Ent2D | null => {
  const tol = 8 * (c.pxSize?.() ?? 1);
  let best: Ent2D | null = null;
  let bd = tol;
  for (const e of c.d().ents) {
    if (!ok(e)) continue;
    const d = distTo(e, q, c.d().blocks);
    if (d < bd) (bd = d), (best = e);
  }
  return best;
};
/** What an object measures, as dimensions drawn for the moment (and in words). */
const measureMarks = (c: Ctx, e: Ent2D, q: V2): { ents: Ent2D[]; words: string } => {
  const look = { layer: DEFAULT_LAYER, color: "#2f8cff" };
  const off = 6 * (c.pxSize?.() ?? 1) * 4;
  if (e.t === "line") {
    const n = mul(perp(unit(sub(e.b, e.a))), off);
    const at = add(mul(add(e.a, e.b), 0.5), n);
    const d = sub(e.b, e.a);
    return { ents: [{ id: "_", ...look, t: "dim", kind: "aligned", a: e.a, b: e.b, at }], words: `Length = ${fmt(dist(e.a, e.b))},  Angle = ${deg(norm(angleOf(d)) * R2D)},  ΔX = ${fmt(d[0])},  ΔY = ${fmt(d[1])}` };
  }
  if (e.t === "circle") {
    return { ents: [{ id: "_", ...look, t: "dim", kind: "diameter", c: e.c, a: add(e.c, mul(unit(sub(q, e.c)), e.r)), b: e.c, at: add(e.c, mul(unit(sub(q, e.c)), e.r + off)) }], words: `Radius = ${fmt(e.r)},  Diameter = ${fmt(2 * e.r)},  Perimeter = ${fmt(2 * Math.PI * e.r)},  Area = ${fmt(Math.PI * e.r * e.r)}` };
  }
  if (e.t === "arc") {
    const sw = sweepOf(e.a0, e.a1);
    return { ents: [{ id: "_", ...look, t: "dim", kind: "radius", c: e.c, a: add(e.c, mul(unit(sub(q, e.c)), e.r)), b: e.c, at: add(e.c, mul(unit(sub(q, e.c)), e.r + off)) }], words: `Radius = ${fmt(e.r)},  Angle = ${deg(sw * R2D)},  Arc length = ${fmt(e.r * sw)}` };
  }
  const len = totalLength([e]);
  const a = areaOf(e);
  return { ents: [], words: [len ? `Length = ${fmt(len)}` : "", a ? `Area = ${fmt(a.area)},  Perimeter = ${fmt(a.perimeter)}` : ""].filter(Boolean).join(",  ") || "Nothing to measure on that" };
};

const QMEASURE: CommandDef = {
  name: "QMEASURE",
  aliases: ["QM", "QUICKMEASURE"],
  label: "Quick measure",
  group: "Inquiry",
  icon: "measure",
  hint: "Move over the drawing: what is under the pointer is measured as you go; a click writes it down (Esc: done)",
  run: async (c) => {
    for (;;) {
      const p = await c.ask.point("Move over objects (click: write it down, Enter or Esc: done)", {
        none: true,
        free: true,
        preview: (q) => {
          const e = nearEnt(c, q);
          return e ? measureMarks(c, e, q).ents : [];
        },
      });
      if (!isPoint(p)) return;
      const e = nearEnt(c, p);
      c.say(e ? measureMarks(c, e, p).words : `X = ${fmt(p[0])},  Y = ${fmt(p[1])}`);
    }
  },
};

const MEASURERADIUS: CommandDef = {
  name: "MEASURERADIUS",
  aliases: ["MRA"],
  label: "Measure radius",
  group: "Inquiry",
  icon: "measure",
  hint: "Pick an arc or a circle: its radius, diameter and length",
  run: async (c) => {
    const o = await c.ask.pick("Pick an arc or a circle", { filter: (e) => e.t === "arc" || e.t === "circle", any: true });
    if (!o || typeof o === "string") throw new Cancel();
    c.say(measureMarks(c, o.e, o.at).words);
  },
};

const MEASUREANGLE: CommandDef = {
  name: "MEASUREANGLE",
  aliases: ["MAN"],
  label: "Measure angle",
  group: "Inquiry",
  icon: "angle",
  hint: "Pick two lines - or Enter and three points (the corner in the middle): the angle between",
  run: async (c) => {
    const o1 = await c.ask.pick("Pick a line (Enter: three points)", { filter: (e) => e.t === "line", any: true });
    let A: V2, C: V2, B: V2;
    if (o1 === null) {
      A = await point(c, "First point", { free: true });
      C = await point(c, "Corner", { free: true });
      B = await point(c, "Last point", { free: true });
    } else {
      if (typeof o1 === "string") throw new Cancel();
      const o2 = await c.ask.pick("Pick the second line", { filter: (e) => e.t === "line", any: true });
      if (!o2 || typeof o2 === "string") throw new Cancel();
      const l1 = o1.e as Ent2D & { t: "line" };
      const l2 = o2.e as Ent2D & { t: "line" };
      const d1 = sub(l1.b, l1.a);
      const d2 = sub(l2.b, l2.a);
      const den = d1[0] * d2[1] - d1[1] * d2[0];
      if (Math.abs(den) < 1e-12) return c.say("The lines are parallel: 0°");
      const t = ((l2.a[0] - l1.a[0]) * d2[1] - (l2.a[1] - l1.a[1]) * d2[0]) / den;
      C = add(l1.a, mul(d1, t));
      A = o1.at;
      B = o2.at;
    }
    let ang = Math.abs(norm(angleOf(sub(B, C)) - angleOf(sub(A, C))));
    if (ang > Math.PI) ang = 2 * Math.PI - ang;
    c.say(`Angle = ${deg(ang * R2D)}  (the other way ${deg(360 - ang * R2D)})`);
  },
};

const MEASURELENGTH: CommandDef = {
  name: "MEASURELENGTH",
  aliases: ["LENGTHS"],
  label: "Total length",
  group: "Inquiry",
  icon: "measure",
  hint: "Select objects: their lengths added up (and how many)",
  run: async (c) => {
    const s = await objects(c, "Select the objects to add up");
    c.say(`Total length = ${fmt(totalLength(s))}  (${s.length})`);
  },
};

const LIST: CommandDef = {
  name: "LIST",
  aliases: ["LI"],
  label: "List",
  group: "Inquiry",
  icon: "menu",
  hint: "Pick objects: what each one is, its layer and sizes",
  run: async (c) => {
    const os = await objects(c);
    for (const e of os) c.say(describe(e));
    if (os.length > 1) c.say(`Total length of lines, arcs and polylines: ${fmt(totalLength(os))}`);
  },
};
/** One object in words: what, which layer, its sizes. */
export function describe(e: Ent2D): string {
  const head = `${e.t.toUpperCase()}  layer "${e.layer}"`;
  switch (e.t) {
    case "line":
      return `${head}  from ${fmt(e.a[0])},${fmt(e.a[1])} to ${fmt(e.b[0])},${fmt(e.b[1])}  length ${fmt(dist(e.a, e.b))}  angle ${deg(norm(angleOf(sub(e.b, e.a))) * R2D)}`;
    case "circle":
      return `${head}  centre ${fmt(e.c[0])},${fmt(e.c[1])}  radius ${fmt(e.r)}  diameter ${fmt(2 * e.r)}  area ${fmt(Math.PI * e.r * e.r)}`;
    case "arc":
      return `${head}  centre ${fmt(e.c[0])},${fmt(e.c[1])}  radius ${fmt(e.r)}  angle ${deg(sweepOf(e.a0, e.a1) * R2D)}  length ${fmt(e.r * sweepOf(e.a0, e.a1))}`;
    case "pline": {
      const a = areaOf(e);
      return `${head}  ${e.pts.length} points  length ${fmt(pathLength(e))}${a ? `  area ${fmt(a.area)}` : ""}${e.closed ? "  closed" : ""}`;
    }
    case "text":
      return `${head}  "${e.text}"  height ${fmt(e.h)}`;
    case "dim":
      return `${head}  ${e.kind}`;
    case "insert":
      return `${head}  block "${e.block}" at ${fmt(e.p[0])},${fmt(e.p[1])}  scale ${fmt(e.sx)}`;
    case "hatch": {
      const a = areaOf(e);
      return `${head}  ${e.pattern}  area ${fmt(a?.area ?? 0)}`;
    }
    default:
      return head;
  }
}

// ------------------------------------------------------------------ Layers

const LAYMCUR: CommandDef = {
  name: "LAYMCUR",
  aliases: [],
  label: "Make object's layer current",
  group: "Layers",
  icon: "layers",
  hint: "Pick an object: its layer becomes the current one",
  run: async (c) => {
    const o = await c.ask.pick("Select an object whose layer will become current");
    if (!o || typeof o === "string") throw new Cancel();
    c.commit((d) => void (d.current = o.e.layer));
    c.say(`Current layer: ${o.e.layer}`);
  },
};
const LAYMCH: CommandDef = {
  name: "LAYMCH",
  aliases: [],
  label: "Move to layer",
  group: "Layers",
  icon: "layers",
  hint: "Pick objects, then an object on the layer to move them to (or N: type its name)",
  run: async (c) => {
    const os = await objects(c);
    if (!os.length) return;
    const o = await c.ask.pick("Object on the destination layer [Name]", { keywords: ["Name"] });
    let name: string;
    if (o === "Name") name = (await c.ask.text("Layer name"))?.trim() ?? "";
    else if (o && typeof o !== "string") name = o.e.layer;
    else throw new Cancel();
    // (By the name the layer is shown by, too: Środek is Centre.)
    const lay = c.d().layers.find((l) => l.name === name) ?? c.d().layers.find((l) => [l.name, tr(l.name)].some((n) => n.toLowerCase() === name.toLowerCase()));
    if (!lay) return c.say(`No layer named ${name}`);
    name = lay.name;
    change(c, [], [], os.map((e) => ({ ...e, layer: name })));
    c.say(`${os.length} moved to layer ${tr(name)}`);
  },
};
const layerAct = (name: string, label: string, hint: string, act: (d: Draft2D, layer: string) => void): CommandDef => ({
  name,
  aliases: [],
  label,
  group: "Layers",
  icon: "layers",
  hint,
  run: async (c) => {
    const os = c.preselected();
    const layers = new Set(os.map((e) => e.layer));
    if (!layers.size) {
      for (;;) {
        const o = await c.ask.pick("Select an object on the layer (Enter: done)", { any: true });
        if (!o || typeof o === "string") break;
        layers.add(o.e.layer);
        c.commit((d) => act(d, o.e.layer));
      }
      return;
    }
    c.commit((d) => layers.forEach((l) => act(d, l)));
  },
});
const LAYOFF = layerAct("LAYOFF", "Layer off", "Pick objects: their layers are turned off", (d, l) => {
  const x = d.layers.find((y) => y.name === l);
  if (x && l !== d.current) x.on = false;
});
const LAYFRZ = layerAct("LAYFRZ", "Freeze layer", "Pick objects: their layers are frozen", (d, l) => {
  const x = d.layers.find((y) => y.name === l);
  if (x && l !== d.current) x.frozen = true;
});
const LAYLCK = layerAct("LAYLCK", "Lock layer", "Pick objects: their layers are locked", (d, l) => {
  const x = d.layers.find((y) => y.name === l);
  if (x) x.locked = true;
});
const LAYULK = layerAct("LAYULK", "Unlock layer", "Pick objects: their layers are unlocked", (d, l) => {
  const x = d.layers.find((y) => y.name === l);
  if (x) x.locked = false;
});
const LAYISO: CommandDef = {
  name: "LAYISO",
  aliases: [],
  label: "Isolate layers",
  group: "Layers",
  icon: "layers",
  hint: "Pick objects: only their layers stay on (LAYUNISO brings the others back)",
  run: async (c) => {
    const os = await objects(c);
    if (!os.length) return;
    const keep = new Set(os.map((e) => e.layer));
    c.mem.layIso = c.d().layers.filter((l) => l.on).map((l) => l.name);
    c.commit((d) => {
      for (const l of d.layers) l.on = keep.has(l.name);
      if (!keep.has(d.current)) d.current = os[0].layer;
    });
    c.say(`Isolated: ${[...keep].join(", ")}`);
  },
};
const LAYUNISO: CommandDef = {
  name: "LAYUNISO",
  aliases: [],
  label: "Unisolate layers",
  group: "Layers",
  icon: "layers",
  hint: "The layers LAYISO turned off are turned on again",
  run: async (c) => {
    const was = c.mem.layIso as string[] | undefined;
    c.commit((d) => {
      for (const l of d.layers) l.on = was ? was.includes(l.name) || l.on : true;
    });
  },
};
const LAYON: CommandDef = {
  name: "LAYON",
  aliases: ["LAYTHW"],
  label: "All layers on",
  group: "Layers",
  icon: "layers",
  hint: "Every layer turned on and thawed",
  run: async (c) => c.commit((d) => d.layers.forEach((l) => ((l.on = true), (l.frozen = false)))),
};
const LAYER: CommandDef = {
  name: "LAYER",
  aliases: ["LA"],
  label: "Layers",
  group: "Layers",
  icon: "layers",
  hint: "The layer manager: new layers, on/off, freeze, lock, colour, linetype, lineweight, print",
  run: async (c) => void (await c.open?.("layers")),
};

// ------------------------------------------------------------------ View / file

const ZOOM: CommandDef = {
  name: "ZOOM",
  aliases: ["Z"],
  label: "Zoom",
  group: "View",
  icon: "fit",
  hint: "E: everything, W: a window, P: the view before, or a factor (2: twice as close)",
  run: async (c) => {
    const v = await c.ask.point("Window's first corner [All/Extents/Window/Previous]", { keywords: ["All", "Extents", "Window", "Previous"] });
    if (v === "All" || v === "Extents") return c.view?.("extents");
    if (v === "Previous") return c.view?.("previous");
    const a = v === "Window" ? await point(c, "First corner") : isPoint(v) ? v : null;
    if (!a) throw new Cancel();
    const b = await point(c, "Opposite corner", { base: a, preview: (q) => [{ id: "_", layer: DEFAULT_LAYER, color: "#2f8cff", t: "pline", pts: [a, [q[0], a[1]], q, [a[0], q[1]]], closed: true }] });
    c.view?.("window", [a, b]);
  },
};

/**
 * How far one notch of the wheel zooms, from the command line: the very setting the slider in Settings moves (3 to
 * 100; 50 is how it always was), in 2D and in 3D alike. Enter keeps the value shown.
 */
const ZOOMFACTOR: CommandDef = {
  name: "ZOOMFACTOR",
  aliases: ["ZF"],
  label: "Zoom per notch",
  group: "View",
  icon: "fit",
  hint: "How far one notch of the mouse wheel zooms: 3 to 100 (50: as it always was). The same as the slider in Settings, in 2D and in 3D",
  run: async (c) => {
    const now = c.setting?.("zoomFactor") ?? 50;
    for (;;) {
      const v = await c.ask.num(`Zoom per notch of the wheel (3 to 100) <${fmt(now)}>`, { def: now });
      if (v === null) return;
      if (typeof v !== "number") throw new Cancel();
      if (!(v >= 3 && v <= 100)) {
        c.say("The zoom per notch must be from 3 to 100");
        continue;
      }
      const set = Math.round(v);
      c.setting?.("zoomFactor", set);
      return c.say(`Zoom per notch: ${set}`);
    }
  },
};

const simple = (name: string, aliases: string[], label: string, group: CommandDef["group"], icon: string, hint: string, what: string): CommandDef => ({ name, aliases, label, group, icon, hint, run: async (c) => void (await c.open?.(what)) });

export const COMMANDS: CommandDef[] = [
  LINE,
  CONSTRUCTION,
  PLINE,
  CIRCLE,
  ARC,
  RECTANG,
  POLYGON,
  ELLIPSE,
  SPLINE,
  POINT,
  XLINE,
  RAY,
  DONUT,
  SLOT,
  HATCH,
  BLOCK,
  INSERT,
  TEXT,
  MTEXT,
  LEADER,
  TABLE,
  DIMLINEAR,
  DIMALIGNED,
  DIMANGULAR,
  DIMRADIUS,
  DIMDIAMETER,
  DIMARC,
  DIMORDINATE,
  DIMCONTINUE,
  DIMBASELINE,
  REVCLOUD,
  FIND,
  ERASE,
  MOVE,
  COPY,
  ROTATE,
  SCALE,
  MIRROR,
  OFFSET,
  TRIM,
  EXTEND,
  FILLET,
  CHAMFER,
  ARRAY,
  EXPLODE,
  JOIN,
  BREAK,
  BREAKATPOINT,
  STRETCH,
  LENGTHEN,
  MATCHPROP,
  ALIGN,
  DIVIDEC,
  MEASUREC,
  OVERKILL,
  DIST,
  GROUP,
  UNGROUP,
  GROUPEDIT,
  LEADERADD,
  LEADERREMOVE,
  QMEASURE,
  MEASURERADIUS,
  MEASUREANGLE,
  MEASURELENGTH,
  AREA,
  ID,
  LIST,
  LAYER,
  LAYMCUR,
  LAYMCH,
  LAYOFF,
  LAYFRZ,
  LAYLCK,
  LAYULK,
  LAYISO,
  LAYUNISO,
  LAYON,
  ZOOM,
  ZOOMFACTOR,
  simple("PLOT", ["PRINT"], "Print", "File", "print", "Print or save as PDF: the area, paper, scale and style", "plot"),
  simple("DXFOUT", [], "Save DXF", "File", "file", "The drawing as a DXF file, with its layers", "dxfout"),
  simple("DXFIN", ["DWGIN"], "Open DXF / DWG", "File", "file", "A DXF or DWG file read into this drawing: its layers, blocks, lines, texts, dimensions and hatches, sized in mm. DWG is read only - save as DXF", "dxfin"),
  simple("IMAGEATTACH", ["IAT", "IMAGE"], "Picture", "Draw", "image", "A picture from a file put into the drawing: its corner, then how wide", "image"),
  simple("PROPERTIES", ["PR", "CH", "MO"], "Properties", "View", "menu", "The picked objects' properties: layer, colour, sizes", "props"),
  simple("UNDO", ["U"], "Undo", "View", "undo", "The last change taken back", "undo"),
  simple("REDO", [], "Redo", "View", "redo", "The change taken back put back", "redo"),
  simple("SELECTALL", ["ALL"], "Select all", "View", "select", "Every object you can change, picked", "selectall"),
  simple("SELECTSIMILAR", ["SS"], "Select similar", "View", "select", "Objects like the picked ones (same kind and layer), picked", "selectsimilar"),
  simple("UNITS", ["UN"], "Units and styles", "View", "ruler", "Units, text height, dimension style, linetype scale", "units"),
  ...MORE_COMMANDS,
];

/** A command by its name or an alias (any case). */
export function findCommand(word: string): CommandDef | undefined {
  const w = word.trim().toUpperCase().replace(/^[_.']+/, "");
  return COMMANDS.find((c) => c.name === w) ?? COMMANDS.find((c) => c.aliases.includes(w));
}

/**
 * The commands that fit what has been typed, the best first (the command line's list, and the finder's): the one
 * the word is the very name or short name of - what Enter runs - then those whose name or short name begins with
 * it, then those called so in the app's language (`label`: a command's name there), then those that only hold it
 * somewhere. Of two that fit alike, the one used more lately comes first (`recent`: names, the latest first).
 */
export function suggest(word: string, n = 8, o: { recent?: string[]; label?: (c: CommandDef) => string } = {}): CommandDef[] {
  const w = word.trim().toUpperCase().replace(/^[_.']+/, "");
  if (!w) return [];
  const first = findCommand(w);
  const own = (c: CommandDef) => (o.label ? o.label(c).toUpperCase() : "");
  const rank = (c: CommandDef): number => {
    if (c === first) return 0;
    if (c.name === w || c.aliases.includes(w)) return 1;
    if (c.name.startsWith(w) || c.aliases.some((a) => a.startsWith(w))) return 2;
    const names = [own(c), c.label.toUpperCase()];
    if (names.some((x) => x.startsWith(w))) return 3;
    if (c.name.includes(w) || c.aliases.some((a) => a.includes(w)) || names.some((x) => x.includes(w))) return 4;
    return -1;
  };
  const lately = (c: CommandDef) => {
    const i = o.recent ? o.recent.indexOf(c.name) : -1;
    return i < 0 ? Infinity : i;
  };
  return COMMANDS.map((c, i) => ({ c, i, r: rank(c), l: lately(c) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || a.l - b.l || a.i - b.i)
    .slice(0, n)
    .map((x) => x.c);
}

/**
 * A point typed on the command line: x,y (absolute), @dx,dy (from the last
 * point), @d<a (that far at that angle from it), d<a (from 0,0), #x,y
 * (absolute), or a lone number: that far along the way the pointer is.
 */
export function parsePoint(s: string, last: V2 | null, toward: V2 | null): V2 | null {
  const t = s.trim().replace(/\s+/g, "");
  if (!t) return null;
  const num = (x: string) => {
    const v = Number(x.replace(",", "."));
    return Number.isFinite(v) ? v : NaN;
  };
  const rel = t.startsWith("@");
  const body = t.replace(/^[@#]/, "");
  const base: V2 = rel ? last ?? [0, 0] : [0, 0];
  const pol = /^([-+]?[\d.]+)<([-+]?[\d.]+)$/.exec(body);
  if (pol) {
    const d = num(pol[1]);
    const a = (num(pol[2]) * Math.PI) / 180;
    if (Number.isNaN(d) || Number.isNaN(a)) return null;
    return add(base, polar([0, 0], d, a));
  }
  // x,y (a semicolon too, for a decimal comma).
  const xy = /^([-+]?[\d.]+)[,;]([-+]?[\d.]+)$/.exec(body) ?? /^([-+]?[\d,]+);([-+]?[\d,]+)$/.exec(body);
  if (xy) {
    const x = num(xy[1]);
    const y = num(xy[2]);
    if (Number.isNaN(x) || Number.isNaN(y)) return null;
    return add(base, [x, y]);
  }
  // A lone distance: along the way from the last point to the pointer.
  if (/^[-+]?[\d.,]+$/.test(body) && last && toward && !rel) {
    const d = num(body);
    if (Number.isNaN(d)) return null;
    const u = unit(sub(toward, last));
    if (dist(toward, last) < 1e-12) return null;
    return add(last, mul(u, d));
  }
  return null;
}

export { change, apply };
