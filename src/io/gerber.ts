// Gerber (RS-274X) layers - copper, silkscreen, solder mask - as what they draw: strokes of round or square
// apertures, flashed pads (circle, rectangle, obround, polygon), and filled regions (G36/G37), dark or clear. Read
// to be painted as an image laid on a board's face (a decal), not to be made solid. Aperture macros are drawn as a
// round pad as big as their first circle or outline (said). Plain functions (tests/rest23.test.ts runs them).

export type Pt = [number, number];

export type Aperture = { shape: "C"; d: number } | { shape: "R" | "O"; w: number; h: number } | { shape: "P"; d: number; n: number; rot: number };

export type GerberItem =
  | { kind: "stroke"; pts: Pt[]; ap: Aperture; clear: boolean }
  | { kind: "flash"; at: Pt; ap: Aperture; clear: boolean }
  | { kind: "region"; pts: Pt[]; clear: boolean };

export interface GerberLayer {
  items: GerberItem[];
  /** What the layer is, from the file's own attribute (or its name, see layerKind). */
  kind?: "copper" | "silk" | "mask" | "paste" | "outline" | "other";
  side?: "top" | "bottom";
  /** The drawn extent (mm). */
  lo: Pt;
  hi: Pt;
  notes: string[];
}

/** What a layer is, from its file name: KiCad's (F_Cu, B_SilkS, …) or the classic extensions (.gtl, .gbo, …). */
export function layerKind(name: string): { kind?: GerberLayer["kind"]; side?: GerberLayer["side"] } {
  const n = name.toLowerCase();
  const side = /(^|[-_.])(f|front|top)[-_.]|\.gt[lops]$/.test(n) ? "top" : /(^|[-_.])(b|back|bottom)[-_.]|\.gb[lops]$/.test(n) ? "bottom" : undefined;
  const kind = /_cu\b|[-_.]cu\.|copper|\.g[tb]l$/.test(n) ? "copper" : /silk|legend|\.g[tb]o$/.test(n) ? "silk" : /mask|\.g[tb]s$/.test(n) ? "mask" : /paste|\.g[tb]p$/.test(n) ? "paste" : /edge|outline|\.gko$|\.gm1$/.test(n) ? "outline" : undefined;
  return { ...(kind ? { kind } : {}), ...(side ? { side } : {}) };
}

/** A Gerber file's drawing, in mm, Y up (as Gerber has it: seen from the top). */
export function readGerber(text: string): GerberLayer {
  const items: GerberItem[] = [];
  const notes = new Set<string>();
  const aps = new Map<number, Aperture>();
  const macros = new Map<string, Aperture>();
  let intD = 2, decD = 6, trailing = false;
  let unit = 1;
  let ap: Aperture | null = null;
  let mode: 1 | 2 | 3 = 1;
  let x = 0, y = 0;
  let clear = false;
  let inRegion = false;
  let stroke: Pt[] | null = null;
  let contour: Pt[] = [];
  let kind: GerberLayer["kind"];
  let side: GerberLayer["side"];
  const endStroke = () => {
    if (stroke && stroke.length > 1 && ap) items.push({ kind: "stroke", pts: stroke, ap, clear });
    stroke = null;
  };
  const endContour = () => {
    if (contour.length > 2) items.push({ kind: "region", pts: contour, clear });
    contour = [];
  };
  const coord = (s: string | undefined): number | null => {
    if (s === undefined) return null;
    if (s.includes(".")) return Number(s) * unit;
    const neg = s.startsWith("-");
    let d = s.replace(/^[-+]/, "");
    if (trailing) d = d.padEnd(intD + decD, "0");
    const v = Number(d) / 10 ** decD;
    return (neg ? -v : v) * unit;
  };
  // Extended commands (%…%) and plain ones (…*), in order.
  const parts = text.replace(/\r/g, "").match(/%[^%]*%|[^%*]+\*/g) ?? [];
  for (const raw of parts) {
    if (raw.startsWith("%")) {
      for (const cmd of raw.slice(1, -1).split("*").map((c) => c.trim()).filter(Boolean)) {
        if (cmd.startsWith("FS")) {
          const m = /FS([LT])?[AI]?X(\d)(\d)Y(\d)(\d)/.exec(cmd);
          if (m) ((trailing = m[1] === "T"), (intD = +m[2]), (decD = +m[3]));
        } else if (cmd === "MOMM") unit = 1;
        else if (cmd === "MOIN") unit = 25.4;
        else if (cmd.startsWith("AD")) {
          const m = /^ADD(\d+)([A-Za-z_.$][\w.$]*),?(.*)$/.exec(cmd);
          if (!m) continue;
          const p = m[3].split("X").map(Number);
          const t = m[2];
          const a: Aperture | undefined = t === "C" ? { shape: "C", d: p[0] * unit } : t === "R" || t === "O" ? { shape: t, w: p[0] * unit, h: (p[1] ?? p[0]) * unit } : t === "P" ? { shape: "P", d: p[0] * unit, n: p[1] || 4, rot: p[2] || 0 } : macros.get(t);
          if (a) aps.set(+m[1], a);
          else (aps.set(+m[1], { shape: "C", d: 0.2 }), notes.add("an aperture of a kind not read was drawn as a small round pad"));
        } else if (cmd.startsWith("AM")) {
          // A macro: its first circle (code 1) or outline/polygon (4, 5, 21) gives its size - drawn round.
          const name = cmd.slice(2);
          macros.set(name, { shape: "C", d: 0.5 * unit });
          notes.add("aperture macros were drawn as round pads");
        } else if (/^[0-9]/.test(cmd) && macros.size) {
          // (A macro's primitive line, following its name.)
          const last = [...macros.keys()].pop()!;
          const f = cmd.split(",").map(Number);
          if (f[0] === 1 && f[2]) macros.set(last, { shape: "C", d: f[2] * unit });
          else if (f[0] === 21 && f[2] && f[3]) macros.set(last, { shape: "R", w: f[2] * unit, h: f[3] * unit });
        } else if (cmd === "LPD") (endStroke(), (clear = false));
        else if (cmd === "LPC") (endStroke(), (clear = true));
        else if (cmd.startsWith("TF.FileFunction")) {
          const f = cmd.split(",");
          kind = /Copper/i.test(f[1]) ? "copper" : /Legend/i.test(f[1]) ? "silk" : /Soldermask/i.test(f[1]) ? "mask" : /Paste/i.test(f[1]) ? "paste" : /Profile/i.test(f[1]) ? "outline" : "other";
          const s = f.slice(2).join(",");
          side = /Top/i.test(s) ? "top" : /Bot/i.test(s) ? "bottom" : undefined;
        }
      }
      continue;
    }
    let cmd = raw.slice(0, -1).trim();
    if (!cmd) continue;
    // G codes in front (G01X…D01, G54D10).
    let g: RegExpExecArray | null;
    while ((g = /^G0*(\d+)/.exec(cmd))) {
      const n = +g[1];
      if (n === 1 || n === 2 || n === 3) mode = n as 1 | 2 | 3;
      else if (n === 36) (endStroke(), (inRegion = true), (contour = []));
      else if (n === 37) (endContour(), (inRegion = false));
      else if (n === 4) cmd = "";
      cmd = cmd.slice(g[0].length);
    }
    if (!cmd || cmd === "M02" || cmd === "M00") continue;
    const sel = /^D(\d+)$/.exec(cmd);
    if (sel && +sel[1] >= 10) {
      endStroke();
      ap = aps.get(+sel[1]) ?? null;
      continue;
    }
    const m = /^(?:X([-+]?[\d.]+))?(?:Y([-+]?[\d.]+))?(?:I([-+]?[\d.]+))?(?:J([-+]?[\d.]+))?(?:D0*([123]))?$/.exec(cmd);
    if (!m) continue;
    const nx = coord(m[1]) ?? x, ny = coord(m[2]) ?? y;
    const d = m[5] ? +m[5] : 1;
    if (d === 2) {
      endStroke();
      if (inRegion) (endContour(), (contour = [[nx, ny]]));
    } else if (d === 3) {
      endStroke();
      if (ap) items.push({ kind: "flash", at: [nx, ny], ap, clear });
    } else {
      // A draw: straight, or an arc round the centre I, J from where it starts.
      const path: Pt[] = [];
      if (mode === 1) path.push([nx, ny]);
      else {
        const cx = x + (coord(m[3]) ?? 0), cy = y + (coord(m[4]) ?? 0);
        const r = Math.hypot(x - cx, y - cy);
        let a0 = Math.atan2(y - cy, x - cx), a1 = Math.atan2(ny - cy, nx - cx);
        if (mode === 3 && a1 <= a0 + 1e-9) a1 += 2 * Math.PI;
        if (mode === 2 && a1 >= a0 - 1e-9) a1 -= 2 * Math.PI;
        const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 24)));
        for (let k = 1; k <= n; k++) path.push([cx + r * Math.cos(a0 + ((a1 - a0) * k) / n), cy + r * Math.sin(a0 + ((a1 - a0) * k) / n)]);
      }
      if (inRegion) {
        if (!contour.length) contour.push([x, y]);
        contour.push(...path);
      } else {
        if (!stroke) stroke = [[x, y]];
        stroke.push(...path);
      }
    }
    x = nx;
    y = ny;
  }
  endStroke();
  endContour();
  // The drawn extent.
  const lo: Pt = [Infinity, Infinity], hi: Pt = [-Infinity, -Infinity];
  const grow = (p: Pt, r: number) => ((lo[0] = Math.min(lo[0], p[0] - r)), (lo[1] = Math.min(lo[1], p[1] - r)), (hi[0] = Math.max(hi[0], p[0] + r)), (hi[1] = Math.max(hi[1], p[1] + r)));
  const half = (a: Aperture) => (a.shape === "C" || a.shape === "P" ? a.d / 2 : Math.max(a.w, a.h) / 2);
  for (const it of items) {
    if (it.kind === "flash") grow(it.at, half(it.ap));
    else for (const p of it.pts) grow(p, it.kind === "stroke" ? half(it.ap) : 0);
  }
  return { items, ...(kind ? { kind } : {}), ...(side ? { side } : {}), lo, hi, notes: [...notes] };
}

/** What a canvas does that painting a layer needs (a CanvasRenderingContext2D has it all). */
export interface Painter {
  fillStyle: string | unknown;
  strokeStyle: string | unknown;
  lineWidth: number;
  lineCap: string;
  lineJoin: string;
  globalCompositeOperation: string;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arc(x: number, y: number, r: number, a0: number, a1: number): void;
  closePath(): void;
  fill(): void;
  stroke(): void;
  fillRect(x: number, y: number, w: number, h: number): void;
}

/**
 * A layer painted in `color` (its clear parts taken out of what it painted before them), `px(p)` where a point of
 * the board falls on the canvas and `k` canvas pixels per mm.
 */
export function paintGerber(c: Painter, layer: GerberLayer, color: string, px: (p: Pt) => Pt, k: number): void {
  const shape = (at: Pt, a: Aperture) => {
    const [x, y] = px(at);
    c.beginPath();
    if (a.shape === "C") c.arc(x, y, (a.d / 2) * k, 0, 2 * Math.PI);
    else if (a.shape === "P") {
      for (let i = 0; i <= a.n; i++) {
        const t = (a.rot * Math.PI) / 180 + (2 * Math.PI * i) / a.n;
        const q: Pt = [x + (a.d / 2) * k * Math.cos(t), y - (a.d / 2) * k * Math.sin(t)];
        i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]);
      }
    } else if (a.shape === "R") {
      const w = a.w * k, h = a.h * k;
      c.moveTo(x - w / 2, y - h / 2), c.lineTo(x + w / 2, y - h / 2), c.lineTo(x + w / 2, y + h / 2), c.lineTo(x - w / 2, y + h / 2);
    } else {
      // An obround: a rectangle with round ends on its short sides.
      const w = a.w * k, h = a.h * k, r = Math.min(w, h) / 2;
      if (w >= h) (c.arc(x - w / 2 + r, y, r, Math.PI / 2, (3 * Math.PI) / 2), c.arc(x + w / 2 - r, y, r, -Math.PI / 2, Math.PI / 2));
      else (c.arc(x, y - h / 2 + r, r, Math.PI, 2 * Math.PI), c.arc(x, y + h / 2 - r, r, 0, Math.PI));
    }
    c.closePath();
    c.fill();
  };
  for (const it of layer.items) {
    c.globalCompositeOperation = it.clear ? "destination-out" : "source-over";
    c.fillStyle = color;
    c.strokeStyle = color;
    if (it.kind === "flash") shape(it.at, it.ap);
    else if (it.kind === "region") {
      c.beginPath();
      it.pts.forEach((p, i) => {
        const [x, y] = px(p);
        i ? c.lineTo(x, y) : c.moveTo(x, y);
      });
      c.closePath();
      c.fill();
    } else {
      const a = it.ap;
      const w = a.shape === "C" || a.shape === "P" ? a.d : Math.min(a.w, a.h);
      c.lineWidth = Math.max(1, w * k);
      c.lineCap = a.shape === "R" ? "square" : "round";
      c.lineJoin = "round";
      c.beginPath();
      it.pts.forEach((p, i) => {
        const [x, y] = px(p);
        i ? c.lineTo(x, y) : c.moveTo(x, y);
      });
      c.stroke();
    }
  }
  c.globalCompositeOperation = "source-over";
}
