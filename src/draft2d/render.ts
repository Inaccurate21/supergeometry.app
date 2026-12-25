/**
 * 2D design drawn: SVG for the screen and for printing (colours by layer,
 * linetypes, lineweights, hatching), and DXF with its layers for other CAD
 * programs.
 */
import { add, boxOf, dimDrawn, dist, ellipseAt, insertMap, mapEnt, mul, perp, pieceEnd, piecesOf, pieceStart, polar, splineBeziers, sub, sweepOf, textLines, cloudPieces, TAU, unit, type Piece } from "./geom";
import { LINETYPES, type Draft2D, type Ent2D, type HatchPattern, type Layer2D, type V2 } from "./types";

const f = (v: number) => (Math.round(v * 1e4) / 1e4).toString();
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The line families of each hatch pattern: angle (°), spacing, an offset, dashes - all at scale 1. */
const PATTERNS: Record<Exclude<HatchPattern, "solid">, { a: number; s: number; o?: number; dash?: number[] }[]> = {
  ansi31: [{ a: 45, s: 3.175 }],
  ansi32: [{ a: 45, s: 9.525 }, { a: 45, s: 9.525, o: 3.175 }],
  ansi37: [{ a: 45, s: 3.175 }, { a: 135, s: 3.175 }],
  cross: [{ a: 0, s: 4 }, { a: 90, s: 4 }],
  dots: [{ a: 0, s: 3, dash: [0.05, 2.95] }],
  brick: [{ a: 0, s: 6 }, { a: 90, s: 12, dash: [6, 6] }, { a: 90, s: 12, o: 6, dash: [0, 6, 6, 0] }],
  honey: [{ a: 0, s: 5.2, dash: [3, 6] }, { a: 60, s: 5.2, dash: [3, 6] }, { a: 120, s: 5.2, dash: [3, 6] }],
  earth: [{ a: 0, s: 6, dash: [6, 6] }, { a: 90, s: 6, o: 3, dash: [6, 6] }],
  steel: [{ a: 45, s: 6 }, { a: 45, s: 6, o: 1.5 }],
};
export const HATCH_NAMES: [HatchPattern, string][] = [
  ["solid", "Solid"],
  ["ansi31", "Lines 45° (iron, general)"],
  ["ansi32", "Steel"],
  ["ansi37", "Crossed 45° (lead, plastic)"],
  ["cross", "Grid"],
  ["dots", "Dots (sand, concrete)"],
  ["brick", "Brick"],
  ["honey", "Honeycomb"],
  ["earth", "Earth"],
  ["steel", "Double lines"],
];

/** A hatch's pattern as line segments clipped to its outlines (holes left out). */
export function hatchSegments(loops: V2[][], pattern: HatchPattern, scale: number, angle: number): [V2, V2][] {
  if (pattern === "solid" || !loops.length) return [];
  const edges: [V2, V2][] = loops.flatMap((l) => l.map((p, i): [V2, V2] => [p, l[(i + 1) % l.length]]));
  const pts = loops.flat();
  const out: [V2, V2][] = [];
  for (const fam of PATTERNS[pattern]) {
    const a = (fam.a * Math.PI) / 180 + angle;
    const u: V2 = [Math.cos(a), Math.sin(a)];
    const n = perp(u);
    const s = fam.s * scale;
    if (s <= 1e-9) continue;
    const ds = pts.map((p) => p[0] * n[0] + p[1] * n[1]);
    const lo = Math.min(...ds);
    const hi = Math.max(...ds);
    const off = (fam.o ?? 0) * scale;
    // (At most 4000 lines a family: a pattern far too small for its area is drawn coarser.)
    const step = Math.max(s, (hi - lo) / 4000);
    for (let k = Math.ceil((lo - off) / step); k * step + off <= hi; k++) {
      const c = k * step + off;
      const base = mul(n, c);
      const ts: number[] = [];
      for (const [p, q] of edges) {
        const dp = p[0] * n[0] + p[1] * n[1] - c;
        const dq = q[0] * n[0] + q[1] * n[1] - c;
        if (dp > 0 === dq > 0) continue;
        const t = dp / (dp - dq);
        const x = add(p, mul(sub(q, p), t));
        ts.push(x[0] * u[0] + x[1] * u[1]);
      }
      ts.sort((x, y) => x - y);
      for (let i = 0; i + 1 < ts.length; i += 2) {
        const [t0, t1] = [ts[i], ts[i + 1]];
        if (!fam.dash) {
          out.push([add(base, mul(u, t0)), add(base, mul(u, t1))]);
          continue;
        }
        // Dashes measured from a fixed origin (the pattern lines up from one line to the next).
        const dash = fam.dash.map((d) => d * scale);
        const period = dash.reduce((x, y) => x + y, 0);
        if (period <= 1e-9) continue;
        let t = Math.floor(t0 / period) * period;
        let j = 0;
        while (t < t1) {
          const d = dash[j % dash.length];
          if (j % 2 === 0 && d >= 0) {
            const a0 = Math.max(t, t0);
            const a1 = Math.min(t + Math.max(d, 1e-3 * scale), t1);
            if (a1 > a0) out.push([add(base, mul(u, a0)), add(base, mul(u, a1))]);
          }
          t += d;
          j++;
          if (j > 100000) break;
        }
      }
    }
  }
  return out;
}

export interface Look {
  /** On the screen (white lines stay white on the dark background) or on paper (white drawn black). */
  paper: boolean;
  style: "color" | "mono" | "gray";
  /** Lineweights drawn (else every line hairline-thin). */
  lineweights: boolean;
  /** Lineweights: mm on the paper per mm drawn (for printing); null: screen pixels. */
  lwScale: number | null;
  /** Objects picked (drawn highlighted). */
  picked?: Set<string>;
  /** Layers not printed are left out. */
  plotOnly?: boolean;
  /** One drawing unit is this many px (screen): for hairlines and dashes. */
  px?: number;
}

const DEFAULT_LW = 0.25;

/** The colour an object is drawn in: its own, else its layer's - as the look asks. */
export function inkOf(e: Ent2D, layer: Layer2D | undefined, look: Look): string {
  let c = e.color ?? layer?.color ?? "#ffffff";
  if (look.paper) {
    // White (and very pale) on white paper: black, as drafting colour 7 is.
    const v = parseInt(c.slice(1), 16);
    const [r, g, b] = [(v >> 16) & 255, (v >> 8) & 255, v & 255];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (look.style === "mono") return "#000000";
    if (lum > 235) c = "#000000";
    if (look.style === "gray") {
      const l = Math.round(Math.min(lum > 235 ? 0 : lum, 200));
      return `rgb(${l},${l},${l})`;
    }
  }
  return c;
}
export const lwOf = (e: Ent2D, layer: Layer2D | undefined): number => {
  const w = e.lineweight ?? layer?.lineweight ?? -1;
  return w < 0 ? DEFAULT_LW : w;
};

/** A path's "d" from pieces (y up turned to SVG's y down by the caller's transform). */
export function piecesPath(ps: Piece[]): string {
  let d = "";
  let at: V2 | null = null;
  for (const p of ps) {
    const s = pieceStart(p);
    const e = pieceEnd(p);
    if (!at || dist(at, s) > 1e-9) d += `M${f(s[0])} ${f(s[1])}`;
    if (p.k === "l") d += `L${f(e[0])} ${f(e[1])}`;
    else {
      const sw = sweepOf(p.a0, p.a1);
      if (sw >= TAU - 1e-9) {
        // A whole circle: two halves.
        const m = polar(p.c, p.r, p.a0 + Math.PI);
        d += `A${f(p.r)} ${f(p.r)} 0 0 1 ${f(m[0])} ${f(m[1])}A${f(p.r)} ${f(p.r)} 0 0 1 ${f(e[0])} ${f(e[1])}`;
      } else d += `A${f(p.r)} ${f(p.r)} 0 ${sw > Math.PI ? 1 : 0} 1 ${f(e[0])} ${f(e[1])}`;
    }
    at = e;
  }
  return d;
}
/** A polyline's path in the order it goes (its clockwise arcs drawn clockwise). */
function plinePath(e: { pts: V2[]; bulge?: number[]; closed?: boolean }): string {
  const n = e.pts.length;
  if (!n) return "";
  let d = `M${f(e.pts[0][0])} ${f(e.pts[0][1])}`;
  const runs = e.closed ? n : n - 1;
  for (let i = 0; i < runs; i++) {
    const b = e.pts[(i + 1) % n];
    const g = e.bulge?.[i] ?? 0;
    if (Math.abs(g) < 1e-9) d += `L${f(b[0])} ${f(b[1])}`;
    else {
      const th = 4 * Math.atan(Math.abs(g));
      const r = dist(e.pts[i], b) / (2 * Math.sin(th / 2));
      d += `A${f(r)} ${f(r)} 0 ${th > Math.PI ? 1 : 0} ${g > 0 ? 1 : 0} ${f(b[0])} ${f(b[1])}`;
    }
  }
  return d + (e.closed ? "Z" : "");
}

/** Text in a y-up drawing: put upright again where it stands. */
function textSVG(p: V2, s: string, h: number, rot: number, anchor: "start" | "middle" | "end", fill: string, extra = "", font?: string, wide = 1, lean = 0): string {
  const fam = `${font ? `'${esc(font.replace(/'/g, ""))}',` : ""}'osifont','ISOCPEUR','Arial Narrow',Arial,sans-serif`;
  return `<text transform="translate(${f(p[0])} ${f(p[1])}) scale(1 -1) rotate(${f((-rot * 180) / Math.PI)})${lean ? ` skewX(${f((-lean * 180) / Math.PI)})` : ""}${wide !== 1 ? ` scale(${f(wide)} 1)` : ""}" font-size="${f(h)}" font-family="${fam}" text-anchor="${anchor}" fill="${fill}" stroke="none"${extra}>${esc(s)}</text>`;
}

/** An arrowhead at p pointing along d. */
function arrowSVG(p: V2, d: V2, size: number, kind: Draft2D["dim"]["arrowKind"], ink: string, sw: string): string {
  const back = sub(p, mul(d, size));
  const w = mul(perp(d), size / 6);
  if (kind === "none") return "";
  if (kind === "dot") return `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="${f(size / 4)}" fill="${ink}" stroke="none"/>`;
  if (kind === "tick") {
    const t = mul(unit(add(d, perp(d))), size / 2);
    return `<path d="M${f(p[0] - t[0])} ${f(p[1] - t[1])}L${f(p[0] + t[0])} ${f(p[1] + t[1])}" stroke="${ink}" ${sw} fill="none"/>`;
  }
  const a = add(back, w);
  const b = sub(back, w);
  return `<path d="M${f(p[0])} ${f(p[1])}L${f(a[0])} ${f(a[1])}${kind === "open" ? "M" : "L"}${f(b[0])} ${f(b[1])}${kind === "open" ? `L${f(p[0])} ${f(p[1])}` : "Z"}" fill="${kind === "open" ? "none" : ink}" stroke="${ink}" ${sw}/>`;
}

/** One object as SVG (drawing units, y up). */
export function entSVG(e: Ent2D, d: Draft2D, look: Look, depth = 0, forceInk?: string, forceLw?: number): string {
  const layer = d.layers.find((l) => l.name === e.layer);
  const ink = forceInk ?? inkOf(e, layer, look);
  const lwmm = forceLw ?? lwOf(e, layer);
  // On paper: the width in mm on the paper over the scale; on the screen: px (thick ones a little thicker).
  const width = look.lwScale !== null ? (look.lineweights ? Math.max(lwmm, 0.05) : 0.13) / look.lwScale : look.lineweights && lwmm > 0.3 ? 2 : 1;
  const sw = look.lwScale !== null ? `stroke-width="${f(width)}"` : `stroke-width="${width}" vector-effect="non-scaling-stroke"`;
  const lt = e.linetype ?? layer?.linetype ?? "continuous";
  const pat = LINETYPES.find((x) => x[0] === lt)?.[2] ?? [];
  // (Dashes are drawing units times the linetype scale; on the screen, in pixels at the zoom.)
  const k = d.ltscale * (look.lwScale !== null ? 1 : look.px ?? 1);
  const dash = pat.length ? ` stroke-dasharray="${pat.map((v) => f(Math.max(v * k, look.lwScale !== null ? 0.05 / look.lwScale : 0.01))).join(" ")}"` : "";
  const stroke = `stroke="${ink}" ${sw}${dash} fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  const pick = look.picked?.has(e.id) && depth === 0;
  const op = layer?.transparency ? ` opacity="${f(1 - layer.transparency / 100)}"` : "";
  const wrap = (body: string) => `<g data-id="${esc(e.id)}"${op}${pick ? ' class="d2-picked"' : ""}>${body}</g>`;
  switch (e.t) {
    case "line":
      return wrap(`<path d="M${f(e.a[0])} ${f(e.a[1])}L${f(e.b[0])} ${f(e.b[1])}" ${stroke}/>`);
    case "pline": {
      const wpx = e.width ? `stroke="${ink}" stroke-width="${f(e.width)}" fill="none"${dash}` : stroke;
      return wrap(`<path d="${plinePath(e)}" ${wpx}/>`);
    }
    case "circle":
      return wrap(`<circle cx="${f(e.c[0])}" cy="${f(e.c[1])}" r="${f(e.r)}" ${stroke}/>`);
    case "arc":
    case "cloud":
      return wrap(`<path d="${piecesPath(e.t === "arc" ? piecesOf(e) : cloudPieces(e.pts, e.arc, e.inv))}" ${stroke}/>`);
    case "ellipse": {
      if (e.a0 === undefined) return wrap(`<ellipse cx="${f(e.c[0])}" cy="${f(e.c[1])}" rx="${f(e.rx)}" ry="${f(e.ry)}" transform="rotate(${f((e.rot * 180) / Math.PI)} ${f(e.c[0])} ${f(e.c[1])})" ${stroke}/>`);
      const s = ellipseAt(e, e.a0);
      const t = ellipseAt(e, e.a1 ?? e.a0);
      const sw2 = sweepOf(e.a0, e.a1 ?? e.a0);
      return wrap(`<path d="M${f(s[0])} ${f(s[1])}A${f(e.rx)} ${f(e.ry)} ${f((e.rot * 180) / Math.PI)} ${sw2 > Math.PI ? 1 : 0} 1 ${f(t[0])} ${f(t[1])}" ${stroke}/>`);
    }
    case "spline": {
      const bs = splineBeziers(e.pts, e.closed);
      if (!bs.length) return "";
      const dd = `M${f(bs[0][0][0])} ${f(bs[0][0][1])}` + bs.map((b) => `C${f(b[1][0])} ${f(b[1][1])} ${f(b[2][0])} ${f(b[2][1])} ${f(b[3][0])} ${f(b[3][1])}`).join("");
      return wrap(`<path d="${dd}" ${stroke}/>`);
    }
    case "point": {
      const r = look.px ? 3 / look.px : 0.5;
      return wrap(`<path d="M${f(e.p[0] - r)} ${f(e.p[1])}L${f(e.p[0] + r)} ${f(e.p[1])}M${f(e.p[0])} ${f(e.p[1] - r)}L${f(e.p[0])} ${f(e.p[1] + r)}" ${stroke}/>`);
    }
    case "xline": {
      const ps = piecesOf(e);
      return wrap(`<path d="${piecesPath(ps)}" ${stroke}/>`);
    }
    case "text": {
      const lines = textLines(e);
      const anchor = e.align === "center" ? "middle" : e.align === "right" ? "end" : "start";
      const extra = `${e.bold ? ' font-weight="bold"' : ""}${e.italic ? ' font-style="italic"' : ""}`;
      return wrap(lines.map((s, i) => textSVG(add(e.p, polar([0, 0], -i * e.h * 1.6, (e.rot ?? 0) + Math.PI / 2)), s, e.h, e.rot ?? 0, anchor, ink, extra, e.font, e.wide, e.lean)).join(""));
    }
    case "dim": {
      const st = d.dim;
      const dd = dimDrawn(e, st);
      const a = (e.arrow ?? st.arrow) * (st.scale || 1);
      let out = dd.lines.map(([p, q]) => `<path d="M${f(p[0])} ${f(p[1])}L${f(q[0])} ${f(q[1])}" ${stroke}/>`).join("");
      if (dd.arcs.length) out += `<path d="${piecesPath(dd.arcs)}" ${stroke}/>`;
      out += dd.arrows.map((x) => arrowSVG(x.p, x.d, a, e.arrowKind ?? st.arrowKind, ink, sw)).join("");
      out += textSVG(dd.text.p, dd.text.s, dd.text.h, dd.text.rot, e.kind === "radius" || e.kind === "diameter" || e.kind === "ordinate" ? "start" : "middle", ink, "", e.font);
      return wrap(out);
    }
    case "leader": {
      const h = e.h ?? d.textHeight;
      const a = (e.arrow ?? d.dim.arrow) * (d.dim.scale || 1);
      let out = `<path d="${e.pts.map((p, i) => `${i ? "L" : "M"}${f(p[0])} ${f(p[1])}`).join("")}" ${stroke}/>`;
      if (e.pts.length >= 2) out += arrowSVG(e.pts[0], unit(sub(e.pts[0], e.pts[1])), a, e.arrowKind ?? (d.dim.arrowKind === "none" ? "closed" : d.dim.arrowKind), ink, sw);
      // (More arrows: from their tips to where the first one bends to the text.)
      const join = e.pts[Math.max(0, e.pts.length - 2)];
      for (const arm of e.more ?? []) {
        if (!arm.length) continue;
        const path = [...arm, join];
        out += `<path d="${path.map((p, i) => `${i ? "L" : "M"}${f(p[0])} ${f(p[1])}`).join("")}" ${stroke}/>`;
        out += arrowSVG(path[0], unit(sub(path[0], path[1])), a, e.arrowKind ?? (d.dim.arrowKind === "none" ? "closed" : d.dim.arrowKind), ink, sw);
      }
      const E = e.pts[e.pts.length - 1];
      const right = e.pts.length < 2 || E[0] >= e.pts[e.pts.length - 2][0];
      const lines = e.text.split("\n");
      out += lines.map((s, i) => textSVG(add(E, [right ? h * 0.5 : -h * 0.5, -h * 0.35 - i * h * 1.6]), s, h, 0, right ? "start" : "end", ink, "", e.font)).join("");
      return wrap(out);
    }
    case "hatch": {
      if (e.pattern === "solid") {
        const dd = e.loops.map((l) => l.map((p, i) => `${i ? "L" : "M"}${f(p[0])} ${f(p[1])}`).join("") + "Z").join("");
        return wrap(`<path d="${dd}" fill="${e.fill ?? ink}" fill-rule="evenodd" stroke="none"/>`);
      }
      const segs = hatchSegments(e.loops, e.pattern, e.scale, e.angle);
      const hsw = look.lwScale !== null ? `stroke-width="${f(Math.max(lwmm, 0.05) / look.lwScale)}"` : `stroke-width="1" vector-effect="non-scaling-stroke"`;
      return wrap(`<path d="${segs.map(([p, q]) => `M${f(p[0])} ${f(p[1])}L${f(q[0])} ${f(q[1])}`).join("")}" stroke="${ink}" ${hsw} fill="none"/>`);
    }
    case "insert": {
      const b = d.blocks[e.block];
      if (!b || depth > 8) return "";
      const m = insertMap(b, e);
      // Objects on layer 0 inside a block: drawn as the insert is (its layer's colour), as is usual.
      return wrap(b.ents.map((x) => entSVG(mapEnt(x, m), d, look, depth + 1, x.layer === "0" && !x.color ? ink : undefined)).join(""));
    }
    case "table": {
      let out = `<path d="${piecesPath(piecesOf(e))}" ${stroke}/>`;
      let y = e.p[1];
      for (const row of e.cells) {
        let x = e.p[0];
        row.forEach((s, c) => {
          if (s) out += textSVG([x + e.h * 0.5, y - e.rowH / 2 - e.h / 2], s, e.h, 0, "start", ink);
          x += e.colW[c] ?? 0;
        });
        y -= e.rowH;
      }
      return wrap(out);
    }
    case "image":
      return wrap(`<image href="${esc(e.src)}" x="${f(e.p[0])}" y="${f(-e.p[1] - e.hgt)}" width="${f(e.w)}" height="${f(e.hgt)}" transform="scale(1 -1)" opacity="${f(1 - (e.fade ?? 0))}" preserveAspectRatio="none"/>`);
  }
}

/** Can an object be seen (its layer on and not frozen; for print, plotted)? */
export function shown(e: Ent2D, d: Draft2D, plotOnly = false): boolean {
  const l = d.layers.find((x) => x.name === e.layer);
  if (!l) return true;
  return l.on && !l.frozen && (!plotOnly || l.plot);
}

/** The box round everything shown (null: nothing). */
export function extents(d: Draft2D, plotOnly = false): [V2, V2] | null {
  let lo: V2 = [Infinity, Infinity];
  let hi: V2 = [-Infinity, -Infinity];
  for (const e of d.ents) {
    if (!shown(e, d, plotOnly) || e.t === "xline") continue;
    const b = boxOf(e, d.blocks, d.dim);
    if (!b) continue;
    lo = [Math.min(lo[0], b[0][0]), Math.min(lo[1], b[0][1])];
    hi = [Math.max(hi[0], b[1][0]), Math.max(hi[1], b[1][1])];
  }
  return Number.isFinite(lo[0]) ? [lo, hi] : null;
}

/** Everything shown, as the inside of an SVG group in drawing units (y up: the caller flips it). */
export function drawingBody(d: Draft2D, look: Look, only?: (e: Ent2D) => boolean): string {
  // Hatches and pictures first (under the lines), then the rest in order.
  const list = d.ents.filter((e) => shown(e, d, look.plotOnly) && (!only || only(e)));
  // (Its order set by hand - Draw order: drawn just as listed, the last on top.)
  if (d.ordered) return list.map((e) => entSVG(e, d, look)).join("");
  const under = list.filter((e) => e.t === "image" || e.t === "hatch");
  const over = list.filter((e) => e.t !== "image" && e.t !== "hatch");
  return [...under, ...over].map((e) => entSVG(e, d, look)).join("");
}

// ---------------------------------------------------------------- DXF

/** A colour as one number (0xRRGGBB): what a DXF file keeps beside the index when the index is not that very colour. */
const rgbOf = (hex: string): number => parseInt(hex.replace("#", ""), 16) & 0xffffff;
/** Is this colour not one of the indexed ones we write (so its true colour is written too)? */
const offIndex = (hex: string): boolean => !ACI_EXACT.has(rgbOf(hex));
const ACI_EXACT = new Set([0xff0000, 0xffff00, 0x00ff00, 0x00ffff, 0x0000ff, 0xff00ff, 0xffffff, 0x808080, 0xc0c0c0]);

/** The nearest of the standard 9 drafting colours (an index), for a DXF file. */
function aci(hex: string): number {
  const v = parseInt(hex.replace("#", ""), 16);
  const rgb = [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  const table: [number, number[]][] = [
    [1, [255, 0, 0]],
    [2, [255, 255, 0]],
    [3, [0, 255, 0]],
    [4, [0, 255, 255]],
    [5, [0, 0, 255]],
    [6, [255, 0, 255]],
    [7, [255, 255, 255]],
    [8, [128, 128, 128]],
    [9, [192, 192, 192]],
    [30, [255, 127, 0]],
    [250, [51, 51, 51]],
  ];
  let best = 7;
  let bd = Infinity;
  for (const [i, c] of table) {
    const dd = (c[0] - rgb[0]) ** 2 + (c[1] - rgb[1]) ** 2 + (c[2] - rgb[2]) ** 2;
    if (dd < bd) (bd = dd), (best = i);
  }
  return best;
}
const LT_DXF: Record<string, string> = { continuous: "CONTINUOUS", dashed: "DASHED", hidden: "HIDDEN", center: "CENTER", phantom: "PHANTOM", dot: "DOT", dashdot: "DASHDOT", border: "BORDER", divide: "DIVIDE" };
const LW_DXF = (mm: number) => (mm < 0 ? -3 : Math.round(mm * 100));

/** The drawing as an ASCII DXF (its layers with colours, linetypes and widths; blocks and dimensions as their lines). */
export function draftToDXF(d: Draft2D): string {
  const out: (string | number)[] = [];
  // (Words are kept in this version of the format in plain letters; any other - ś, °, ⌀ - as \U+ and its number:
  // written as they are, another program showed them garbled, and so did this one opening its own file.)
  const plain = (s: string) => s.replace(/[^\x20-\x7e]/g, (ch) => (ch === "\n" || ch === "\r" ? " " : `\\U+${ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}`));
  const g = (code: number, v: string | number) => out.push(code, typeof v === "number" ? f(v) : plain(v));
  /** A ratio, a bulge or an angle in radians: to ten places (four are a tenth of a mm lost on a shape a metre across). */
  const fine = (code: number, v: number) => out.push(code, (Math.round(v * 1e10) / 1e10).toString());
  g(0, "SECTION"), g(2, "HEADER"), g(9, "$ACADVER"), g(1, "AC1015"), g(9, "$INSUNITS"), g(70, ({ mm: 4, cm: 5, m: 6, in: 1 } as const)[d.units] ?? 4), g(9, "$LTSCALE"), g(40, d.ltscale), g(0, "ENDSEC");
  g(0, "SECTION"), g(2, "TABLES");
  g(0, "TABLE"), g(2, "LTYPE"), g(70, LINETYPES.length);
  for (const [k, name, pat] of LINETYPES) {
    g(0, "LTYPE"), g(2, LT_DXF[k]), g(70, 0), g(3, name), g(72, 65), g(73, pat.length), g(40, pat.reduce((s, v) => s + v, 0));
    pat.forEach((v, i) => g(49, i % 2 ? -v : v));
  }
  g(0, "ENDTAB");
  g(0, "TABLE"), g(2, "LAYER"), g(70, d.layers.length);
  for (const l of d.layers) {
    const flags = (l.frozen ? 1 : 0) | (l.locked ? 4 : 0);
    g(0, "LAYER"), g(2, l.name), g(70, flags), g(62, l.on ? aci(l.color) : -aci(l.color)), g(6, LT_DXF[l.linetype] ?? "CONTINUOUS"), g(290, l.plot ? 1 : 0), g(370, LW_DXF(l.lineweight));
    // (Its very colour, where the index is only the nearest: a file opened again has the colour it was saved with.)
    if (offIndex(l.color)) g(420, rgbOf(l.color));
  }
  g(0, "ENDTAB");
  g(0, "ENDSEC");
  g(0, "SECTION"), g(2, "ENTITIES");
  const common = (e: Ent2D) => {
    g(8, e.layer);
    if (e.color) g(62, aci(e.color));
    if (e.color && offIndex(e.color)) g(420, rgbOf(e.color));
    if (e.linetype) g(6, LT_DXF[e.linetype] ?? "CONTINUOUS");
    if (e.lineweight !== undefined) g(370, LW_DXF(e.lineweight));
  };
  const line = (e: Ent2D, a: V2, b: V2): void => void (g(0, "LINE"), common(e), g(10, a[0]), g(20, a[1]), g(30, 0), g(11, b[0]), g(21, b[1]), g(31, 0));
  const piece = (e: Ent2D, p: Piece) => {
    if (p.k === "l") return line(e, p.a, p.b);
    if (sweepOf(p.a0, p.a1) >= TAU - 1e-9) return void (g(0, "CIRCLE"), common(e), g(10, p.c[0]), g(20, p.c[1]), g(30, 0), g(40, p.r));
    g(0, "ARC"), common(e), g(10, p.c[0]), g(20, p.c[1]), g(30, 0), g(40, p.r), g(50, (p.a0 * 180) / Math.PI), g(51, (p.a1 * 180) / Math.PI);
  };
  const text = (e: Ent2D, p: V2, s: string, h: number, rot: number, align: number, wide = 1, lean = 0) => {
    g(0, "TEXT"), common(e), g(10, p[0]), g(20, p[1]), g(30, 0), g(40, h), g(1, s), g(50, (rot * 180) / Math.PI);
    if (wide !== 1) g(41, Math.abs(wide));
    if (lean) g(51, (lean * 180) / Math.PI);
    if (wide < 0) g(71, 2);
    if (align) g(72, align), g(11, p[0]), g(21, p[1]), g(31, 0);
  };
  const lw = (e: Ent2D, pts: V2[], bulge: number[] | undefined, closed: boolean, width?: number) => {
    g(0, "LWPOLYLINE"), common(e), g(90, pts.length), g(70, closed ? 1 : 0);
    if (width) g(43, width);
    pts.forEach((p, i) => (g(10, p[0]), g(20, p[1]), bulge?.[i] ? fine(42, bulge[i]) : 0));
  };
  const put = (e: Ent2D, depth = 0): void => {
    switch (e.t) {
      case "line":
        return line(e, e.a, e.b);
      case "pline":
        return lw(e, e.pts, e.bulge, !!e.closed, e.width);
      case "circle":
      case "arc":
        return piecesOf(e).forEach((p) => piece(e, p));
      case "ellipse": {
        const major = polar([0, 0], e.rx, e.rot);
        g(0, "ELLIPSE"), common(e), g(10, e.c[0]), g(20, e.c[1]), g(30, 0), g(11, major[0]), g(21, major[1]), g(31, 0), fine(40, e.ry / e.rx), fine(41, e.a0 ?? 0), fine(42, e.a1 ?? TAU);
        return;
      }
      case "spline":
      case "cloud":
        return piecesOf(e).forEach((p) => piece(e, p));
      case "point":
        g(0, "POINT"), common(e), g(10, e.p[0]), g(20, e.p[1]), g(30, 0);
        return;
      case "xline":
        g(0, e.ray ? "RAY" : "XLINE"), common(e), g(10, e.p[0]), g(20, e.p[1]), g(30, 0), g(11, unit(e.d)[0]), g(21, unit(e.d)[1]), g(31, 0);
        return;
      case "text":
        textLines(e).forEach((s, i) => text(e, add(e.p, polar([0, 0], -i * e.h * 1.6, (e.rot ?? 0) + Math.PI / 2)), s, e.h, e.rot ?? 0, e.align === "center" ? 1 : e.align === "right" ? 2 : 0, e.wide, e.lean));
        return;
      case "dim": {
        const dd = dimDrawn(e, d.dim);
        dd.lines.forEach(([a, b]) => line(e, a, b));
        dd.arcs.forEach((a) => piece(e, a));
        const a = d.dim.arrow * (d.dim.scale || 1);
        for (const x of dd.arrows) {
          const back = sub(x.p, mul(x.d, a));
          const w = mul(perp(x.d), a / 6);
          g(0, "SOLID"), common(e), g(10, x.p[0]), g(20, x.p[1]), g(30, 0), g(11, back[0] + w[0]), g(21, back[1] + w[1]), g(31, 0), g(12, back[0] - w[0]), g(22, back[1] - w[1]), g(32, 0), g(13, back[0] - w[0]), g(23, back[1] - w[1]), g(33, 0);
        }
        text(e, dd.text.p, dd.text.s, dd.text.h, dd.text.rot, 1);
        return;
      }
      case "leader": {
        e.pts.slice(1).forEach((b, i) => line(e, e.pts[i], b));
        const h = e.h ?? d.textHeight;
        const E = e.pts[e.pts.length - 1];
        const right = e.pts.length < 2 || E[0] >= e.pts[e.pts.length - 2][0];
        e.text.split("\n").forEach((s, i) => text(e, add(E, [right ? h * 0.5 : -h * 0.5, -h * 0.35 - i * h * 1.6]), s, h, 0, right ? 0 : 2));
        return;
      }
      case "hatch": {
        e.loops.forEach((l) => lw(e, l, undefined, true));
        if (e.pattern !== "solid") hatchSegments(e.loops, e.pattern, e.scale, e.angle).forEach(([a, b]) => line(e, a, b));
        return;
      }
      case "insert": {
        const b = d.blocks[e.block];
        if (!b || depth > 8) return;
        const m = insertMap(b, e);
        b.ents.forEach((x) => put({ ...mapEnt(x, m), layer: x.layer === "0" ? e.layer : x.layer }, depth + 1));
        return;
      }
      case "table": {
        piecesOf(e).forEach((p) => piece(e, p));
        let y = e.p[1];
        for (const row of e.cells) {
          let x = e.p[0];
          row.forEach((s, c) => {
            if (s) text(e, [x + e.h * 0.5, y - e.rowH / 2 - e.h / 2], s, e.h, 0, 0);
            x += e.colW[c] ?? 0;
          });
          y -= e.rowH;
        }
        return;
      }
      case "image":
        piecesOf(e).forEach((p) => piece(e, p));
        return;
    }
  };
  for (const e of d.ents) put(e);
  g(0, "ENDSEC"), g(0, "EOF");
  const lines: string[] = [];
  for (let i = 0; i < out.length; i += 2) lines.push(String(out[i]).padStart(3, " "), String(out[i + 1]));
  return lines.join("\n") + "\n";
}
