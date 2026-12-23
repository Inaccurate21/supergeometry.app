// A KiCad board (.kicad_pcb) as a 3D board: its outline (the Edge.Cuts layer: lines, arcs, circles, rectangles,
// polygons, from the board and from footprints) pushed up the board's thickness, the drilled holes (through-hole
// pads, mounting holes, vias) through it, and optionally each footprint as a block over its courtyard. The file's Y
// runs down the page; here it runs up, so the board seen from above is as it is drawn. Plain functions; the app
// turns the result into a sketch and pushes (tests/files14.test.ts runs these).

import type { SketchEntity, Vec2 } from "../doc/types";

export type SExpr = string | SExpr[];

/** The file's S-expression tree. */
export function parseSexpr(src: string): SExpr {
  const stack: SExpr[][] = [[]];
  const re = /\s*(?:(\()|(\))|"((?:[^"\\]|\\.)*)"|([^\s()"]+))/gy;
  for (let m; (m = re.exec(src)) && m[0]; ) {
    if (m[1]) stack.push([]);
    else if (m[2]) {
      const done = stack.pop()!;
      if (!stack.length) throw new Error("a bracket closes that never opened");
      stack[stack.length - 1].push(done);
    } else stack[stack.length - 1].push(m[3] !== undefined ? m[3].replace(/\\(.)/g, "$1") : m[4]);
  }
  if (stack.length !== 1) throw new Error("the file ends inside a bracket");
  return stack[0][0] ?? [];
}

const isList = (e: SExpr): e is SExpr[] => Array.isArray(e);
const head = (e: SExpr) => (isList(e) ? e[0] : undefined);
const kids = (e: SExpr, name: string) => (isList(e) ? (e.filter((k) => isList(k) && k[0] === name) as SExpr[][]) : []);
const kid = (e: SExpr, name: string) => kids(e, name)[0];
const nums = (e: SExpr[] | undefined, from = 1) => (e ? e.slice(from).map(Number).filter((n) => Number.isFinite(n)) : []);
const layerOf = (e: SExpr) => {
  const l = kid(e, "layer");
  return l ? String(l[1]) : "";
};

/** Where a footprint puts its own points: turned by its angle (degrees, counter-clockwise on screen) then moved. */
type Place = (x: number, y: number) => Vec2;
const place = (at: number[]): Place => {
  const [ox, oy, deg] = [at[0] ?? 0, at[1] ?? 0, at[2] ?? 0];
  const a = (-deg * Math.PI) / 180;
  const c = Math.cos(a), s = Math.sin(a);
  return (x, y) => [ox + x * c - y * s, oy + x * s + y * c];
};
const flip = (p: Vec2): Vec2 => [p[0], -p[1]];

/**
 * A footprint's 3D model as the board file names it (the file itself is in KiCad's library, not in the board): its
 * path, and how it is put on the footprint - moved (mm), turned (degrees about X, Y, Z) and scaled - and where the
 * footprint is: its place on the board (here, Y up), its angle and side.
 */
export interface KicadModel {
  path: string;
  offset: [number, number, number];
  rotate: [number, number, number];
  scale: [number, number, number];
  at: Vec2;
  angle: number;
  side: "top" | "bottom";
}

/** A model's file name without its folder or kind ("Package_DIP.3dshapes/DIP-8_W7.62mm.wrl" → "dip-8_w7.62mm"). */
export const modelKey = (path: string) => path.split(/[\\/]/).pop()!.replace(/\.(wrl|step|stp|wings)$/i, "").toLowerCase();

/**
 * Where a model's point goes on the board (mm, Y up, the board's underside at 0): as KiCad's 3D view puts it -
 * scaled, turned about X, Y then Z the other way (its angles taken off in that order), moved, turned over for the
 * underside, turned with the footprint and put at it, on the board's top or under it.
 */
export function modelMatrix(m: KicadModel, thickness: number): number[] {
  const rad = Math.PI / 180;
  const Rx = (a: number) => [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)];
  const Ry = (a: number) => [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)];
  const Rz = (a: number) => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1];
  const mm = (a: number[], b: number[]) => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]));
  const S = [m.scale[0], 0, 0, 0, m.scale[1], 0, 0, 0, m.scale[2]];
  // In the model's own frame: T(offset) Rz(-z) Ry(-y) Rx(-x) S.
  let R = mm(Rz(-m.rotate[2] * rad), mm(Ry(-m.rotate[1] * rad), mm(Rx(-m.rotate[0] * rad), S)));
  let t = [...m.offset];
  // Underneath: half a turn about Y.
  if (m.side === "bottom") {
    const F = Ry(Math.PI);
    R = mm(F, R);
    t = [F[0] * t[0] + F[2] * t[2], t[1], F[6] * t[0] + F[8] * t[2]];
  }
  const Z = Rz(m.angle * rad);
  R = mm(Z, R);
  t = [Z[0] * t[0] + Z[1] * t[1], Z[3] * t[0] + Z[4] * t[1], t[2]];
  t = [t[0] + m.at[0], t[1] + m.at[1], t[2] + (m.side === "top" ? thickness : 0)];
  // As a 4×4, columns first.
  return [R[0], R[3], R[6], 0, R[1], R[4], R[7], 0, R[2], R[5], R[8], 0, t[0], t[1], t[2], 1];
}

/** The turn of a 4×4 (columns first) as an axis and an angle (degrees) - what a Move step's turn takes. */
export function axisAngle(M: number[]): { axis: [number, number, number]; angle: number } {
  const R = [M[0], M[4], M[8], M[1], M[5], M[9], M[2], M[6], M[10]];
  const angle = Math.acos(Math.max(-1, Math.min(1, (R[0] + R[4] + R[8] - 1) / 2)));
  let axis: [number, number, number] = [R[7] - R[5], R[2] - R[6], R[3] - R[1]];
  const al = Math.hypot(...axis);
  if (al > 1e-9) axis = axis.map((v) => v / al) as [number, number, number];
  else if (angle > 1) {
    // Half a turn: the axis from the matrix's diagonal, its signs from the parts off it.
    const d = [Math.sqrt(Math.max(0, (R[0] + 1) / 2)), Math.sqrt(Math.max(0, (R[4] + 1) / 2)), Math.sqrt(Math.max(0, (R[8] + 1) / 2))];
    const k = d.indexOf(Math.max(...d));
    const off = [R[1] + R[3], R[2] + R[6], R[5] + R[7]];
    axis = (k === 0 ? [d[0], Math.sign(off[0]) * d[1] || d[1], Math.sign(off[1]) * d[2] || d[2]] : k === 1 ? [Math.sign(off[0]) * d[0] || d[0], d[1], Math.sign(off[2]) * d[2] || d[2]] : [Math.sign(off[1]) * d[0] || d[0], Math.sign(off[2]) * d[1] || d[1], d[2]]) as [number, number, number];
  } else axis = [0, 0, 1];
  return { axis, angle: (angle * 180) / Math.PI };
}

export interface Board {
  thickness: number;
  outline: SketchEntity[];
  /** A round hole; an oval one (a slot) has `slot`: the middles of its two round ends, `dia` its width. */
  holes: { at: Vec2; dia: number; slot?: [Vec2, Vec2] }[];
  parts: { name: string; lo: Vec2; hi: Vec2; side: "top" | "bottom"; height: number; model?: KicadModel }[];
  /** What was not read, in words. */
  notes: string[];
}

/** The board in a .kicad_pcb file (millimetres, Y up). */
export function readKicad(text: string): Board {
  const root = parseSexpr(text);
  if (head(root) !== "kicad_pcb") throw new Error("not a KiCad board file");
  const thickness = nums(kid(kid(root, "general") ?? [], "thickness"))[0] ?? 1.6;
  const outline: SketchEntity[] = [];
  const holes: Board["holes"] = [];
  const parts: Board["parts"] = [];
  const notes: string[] = [];
  let n = 0;
  const id = (k: string) => `pcb-${k}${n++}`;
  const pt = (e: SExpr[] | undefined, P: Place) => {
    const v = nums(e);
    return flip(P(v[0] ?? 0, v[1] ?? 0));
  };
  /** One drawing (gr_* or fp_*) on Edge.Cuts as sketch curves. */
  const edge = (g: SExpr[], P: Place) => {
    const kind = String(g[0]).slice(3);
    if (kind === "line") outline.push({ id: id("l"), kind: "line", a: pt(kid(g, "start"), P), b: pt(kid(g, "end"), P) });
    else if (kind === "rect") {
      const a = nums(kid(g, "start")), b = nums(kid(g, "end"));
      const pts = [P(a[0], a[1]), P(b[0], a[1]), P(b[0], b[1]), P(a[0], b[1])].map(flip);
      outline.push({ id: id("r"), kind: "polyline", points: pts, closed: true });
    } else if (kind === "circle") {
      const c = pt(kid(g, "center"), P), e = pt(kid(g, "end"), P);
      outline.push({ id: id("c"), kind: "circle", center: c, radius: Math.hypot(e[0] - c[0], e[1] - c[1]) });
    } else if (kind === "poly") {
      const pts = kids(kid(g, "pts") ?? [], "xy").map((x) => pt(x, P));
      if (pts.length >= 3) outline.push({ id: id("p"), kind: "polyline", points: pts, closed: true });
    } else if (kind === "arc") {
      const mid = kid(g, "mid");
      if (mid) outline.push({ id: id("a"), kind: "arc", a: pt(kid(g, "start"), P), m: pt(mid, P), b: pt(kid(g, "end"), P) });
      else {
        // Older files: (start) is the centre, (end) where it starts, (angle) how far it turns (clockwise on screen).
        const c = nums(kid(g, "start")), s = nums(kid(g, "end"));
        const sweep = ((nums(kid(g, "angle"))[0] ?? 90) * Math.PI) / 180;
        const r = Math.hypot(s[0] - c[0], s[1] - c[1]);
        const a0 = Math.atan2(s[1] - c[1], s[0] - c[0]);
        const at = (t: number) => P(c[0] + r * Math.cos(a0 + t), c[1] + r * Math.sin(a0 + t));
        outline.push({ id: id("a"), kind: "arc", a: flip(at(0)), m: flip(at(sweep / 2)), b: flip(at(sweep)) });
      }
    } else if (kind === "curve") notes.push("a curved (Bézier) edge was drawn as a straight line");
  };
  const unit: Place = (x, y) => [x, y];
  for (const g of isList(root) ? root : []) {
    if (!isList(g)) continue;
    const name = String(g[0]);
    if (name.startsWith("gr_") && layerOf(g) === "Edge.Cuts") edge(g, unit);
    if (name === "via") {
      const d = nums(kid(g, "drill"))[0];
      if (d) holes.push({ at: pt(kid(g, "at"), unit), dia: d });
    }
    if (name === "footprint" || name === "module") {
      const at = nums(kid(g, "at"));
      const P = place(at);
      const bottom = layerOf(g) === "B.Cu";
      let lo: Vec2 = [Infinity, Infinity], hi: Vec2 = [-Infinity, -Infinity];
      const grow = (p: Vec2) => ((lo = [Math.min(lo[0], p[0]), Math.min(lo[1], p[1])]), (hi = [Math.max(hi[0], p[0]), Math.max(hi[1], p[1])]));
      for (const f of g) {
        if (!isList(f)) continue;
        const fname = String(f[0]);
        if (fname.startsWith("fp_") && layerOf(f) === "Edge.Cuts") edge(["gr_" + fname.slice(3), ...f.slice(1)], P);
        if (fname.startsWith("fp_") && /CrtYd$/.test(layerOf(f))) {
          if (fname === "fp_circle") {
            // (A round courtyard: its square.)
            const c = nums(kid(f, "center")), e = nums(kid(f, "end"));
            const r = Math.hypot(e[0] - c[0], e[1] - c[1]);
            for (const [dx, dy] of [[-r, -r], [r, -r], [r, r], [-r, r]]) grow(flip(P(c[0] + dx, c[1] + dy)));
          } else for (const key of ["start", "end", "center", "mid"]) if (kid(f, key)) grow(pt(kid(f, key), P));
          for (const xy of kids(kid(f, "pts") ?? [], "xy")) grow(pt(xy, P));
        }
        if (fname === "pad") {
          const drill = kid(f, "drill");
          const pa = nums(kid(f, "at"));
          const c = pt(["at", String(pa[0] ?? 0), String(pa[1] ?? 0)], P);
          if (drill) {
            const dv = nums(drill.filter((x) => x !== "oval" && !(isList(x) && x[0] === "offset")));
            const d = drill.includes("oval") && dv.length >= 2 ? Math.min(dv[0], dv[1]) : dv[0];
            if (d && drill.includes("oval") && dv.length >= 2 && Math.abs(dv[1] - dv[0]) > 1e-6) {
              // An oval drill: a slot, its long way along the pad's own X (or Y, the longer one), the pad turned by its
              // angle (the file's is the board's - the footprint's own taken off, it is in the footprint's frame).
              const e = Math.abs(dv[0] - dv[1]) / 2;
              const a = (-((pa[2] ?? 0) - (at[2] ?? 0)) * Math.PI) / 180 + (dv[1] > dv[0] ? -Math.PI / 2 : 0);
              const [dx, dy] = [Math.cos(a) * e, Math.sin(a) * e];
              const end = (k: number) => pt(["at", String((pa[0] ?? 0) + k * dx), String((pa[1] ?? 0) + k * dy)], P);
              holes.push({ at: c, dia: d, slot: [end(-1), end(1)] });
            } else if (d) holes.push({ at: c, dia: d });
          }
        }
      }
      const ref = kids(g, "fp_text").find((t) => t[1] === "reference")?.[2] ?? kids(g, "property").find((t) => t[1] === "Reference")?.[2];
      // Its 3D model, if it names one (the first not hidden).
      const mdl = kids(g, "model").find((x) => !x.includes("hide"));
      let model: KicadModel | undefined;
      if (mdl && typeof mdl[1] === "string") {
        const xyz = (k: string, d: number[]) => {
          const v = nums(kid(kid(mdl, k) ?? [], "xyz"));
          return (v.length >= 3 ? v.slice(0, 3) : d) as [number, number, number];
        };
        // (Old files: `at`, in inches.)
        const old = kid(mdl, "at");
        const offset = kid(mdl, "offset") ? xyz("offset", [0, 0, 0]) : old ? (xyz("at", [0, 0, 0]).map((v) => v * 25.4) as [number, number, number]) : [0, 0, 0] as [number, number, number];
        model = { path: mdl[1], offset, rotate: xyz("rotate", [0, 0, 0]), scale: xyz("scale", [1, 1, 1]), at: flip([at[0] ?? 0, at[1] ?? 0]), angle: at[2] ?? 0, side: bottom ? "bottom" : "top" };
      }
      if (Number.isFinite(lo[0]) && hi[0] - lo[0] > 0.05 && hi[1] - lo[1] > 0.05) parts.push({ name: String(ref ?? g[1] ?? "part"), lo, hi, side: bottom ? "bottom" : "top", height: 2, ...(model ? { model } : {}) });
    }
  }
  if (!outline.length) throw new Error("the board has no outline (nothing on Edge.Cuts)");
  return { thickness, outline, holes, parts, notes: [...new Set(notes)] };
}

/** The sketch curves of the board with its holes: outline and a circle for each hole. */
export function boardEntities(b: Board): SketchEntity[] {
  return [
    ...b.outline,
    ...b.holes.flatMap((h, i): SketchEntity[] => {
      if (!h.slot) return [{ id: `pcb-h${i}`, kind: "circle", center: h.at, radius: h.dia / 2 }];
      // A slot: two sides and two half-round ends.
      const [p, q] = h.slot;
      const r = h.dia / 2;
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const n: Vec2 = [(-(q[1] - p[1]) / l) * r, ((q[0] - p[0]) / l) * r];
      const u: Vec2 = [((q[0] - p[0]) / l) * r, ((q[1] - p[1]) / l) * r];
      const add = (a: Vec2, b: Vec2, k = 1): Vec2 => [a[0] + k * b[0], a[1] + k * b[1]];
      return [
        { id: `pcb-h${i}a`, kind: "line", a: add(p, n), b: add(q, n) },
        { id: `pcb-h${i}b`, kind: "arc", a: add(q, n), m: add(q, u), b: add(q, n, -1) },
        { id: `pcb-h${i}c`, kind: "line", a: add(q, n, -1), b: add(p, n, -1) },
        { id: `pcb-h${i}d`, kind: "arc", a: add(p, n, -1), m: add(p, u, -1), b: add(p, n) },
      ];
    }),
  ];
}
