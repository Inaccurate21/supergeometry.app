// Roller chain sprockets and the chain round two of them. Chain sizes from the ISO 606 (B series) and the
// American (ANSI) tables: pitch, roller diameter, width between the inner plates. The tooth form: each gap a seat
// for the roller (a little bigger than it, round the pitch circle), its sides running out straight to the tip
// circle - after the standard's seating angle and tip diameter. Chain length in links, as it is bought. Our own.
import type { P2 } from "./generators";

export interface ChainSize {
  id: string;
  /** Pitch (mm). */
  p: number;
  /** Roller diameter. */
  d1: number;
  /** Width between the inner plates. */
  b1: number;
}

export const CHAINS: ChainSize[] = [
  { id: "04B", p: 6, d1: 4, b1: 2.8 },
  { id: "05B", p: 8, d1: 5, b1: 3 },
  { id: "06B", p: 9.525, d1: 6.35, b1: 5.72 },
  { id: "08B", p: 12.7, d1: 8.51, b1: 7.75 },
  { id: "10B", p: 15.875, d1: 10.16, b1: 9.65 },
  { id: "12B", p: 19.05, d1: 12.07, b1: 11.68 },
  { id: "16B", p: 25.4, d1: 15.88, b1: 17.02 },
  { id: "ANSI 25", p: 6.35, d1: 3.3, b1: 3.18 },
  { id: "ANSI 35", p: 9.525, d1: 5.08, b1: 4.77 },
  { id: "ANSI 40", p: 12.7, d1: 7.92, b1: 7.85 },
  { id: "ANSI 50", p: 15.875, d1: 10.16, b1: 9.4 },
  { id: "ANSI 60", p: 19.05, d1: 11.91, b1: 12.57 },
];

export function chainOf(id: string | undefined): ChainSize {
  return CHAINS.find((c) => c.id === id) ?? CHAINS[3];
}

export interface SprocketSizes {
  /** Pitch circle: through the rollers' middles. */
  pitchD: number;
  /** Tip circle. */
  outsideD: number;
  /** Root circle: the bottoms of the seats. */
  rootD: number;
  /** Seat radius. */
  seat: number;
  /** Tooth width (across the sprocket). */
  width: number;
}

export function sprocketSizes(z: number, c: ChainSize): SprocketSizes {
  const pitchD = c.p / Math.sin(Math.PI / z);
  const seat = 0.505 * c.d1 + 0.069 * Math.cbrt(c.d1);
  // (Halfway between the standard's least and greatest tip circle.)
  const most = pitchD + 1.25 * c.p - c.d1;
  const least = pitchD + c.p * (1 - 1.6 / z) - c.d1;
  return { pitchD, outsideD: (most + least) / 2, rootD: pitchD - 2 * seat, seat, width: 0.93 * c.b1 - 0.1 };
}

/** The sprocket's outline, round its middle (a gap's seat on +X). */
export function sprocketOutline(z: number, c: ChainSize): P2[] {
  const s = sprocketSizes(z, c);
  const R = s.pitchD / 2;
  const Ra = s.outsideD / 2;
  const ri = s.seat;
  // Seating angle (degrees, ISO 606: 140 - 90/z at most; a middle value).
  const alpha = ((135 - 90 / z) * Math.PI) / 180;
  const out: P2[] = [];
  const rot = (p: P2, a: number): P2 => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
  // One gap, in its own frame (its seat's middle at (R, 0)): the lower flank's tip, the seat, the upper flank's tip.
  const gap: P2[] = [];
  const end = (phi: number): P2 => [R + ri * Math.cos(phi), ri * Math.sin(phi)];
  const tip = (e: P2, t: P2): P2 => {
    // (Out along t from e to the tip circle.)
    const b = e[0] * t[0] + e[1] * t[1];
    const cc = e[0] * e[0] + e[1] * e[1] - Ra * Ra;
    const k = -b + Math.sqrt(Math.max(0, b * b - cc));
    return [e[0] + k * t[0], e[1] + k * t[1]];
  };
  const lo = Math.PI + alpha / 2;
  const hi = Math.PI - alpha / 2;
  const eLo = end(lo);
  const eHi = end(hi);
  // (The flanks run on as the seat's tangent there, outwards.)
  const tLo: P2 = [Math.sin(lo), -Math.cos(lo)];
  const tHi: P2 = [-Math.sin(hi), Math.cos(hi)];
  const half = Math.PI / z;
  let pLo = tip(eLo, tLo[0] > 0 ? tLo : [-tLo[0], -tLo[1]]);
  let pHi = tip(eHi, tHi[0] > 0 ? tHi : [-tHi[0], -tHi[1]]);
  // (A flank that would run past the tooth's middle: stopped there - a pointed tooth.)
  const cap = (p: P2, sign: number): P2 => (Math.atan2(p[1], p[0]) * sign > half ? [Ra * Math.cos(half * sign), Ra * Math.sin(half * sign)] : p);
  pLo = cap(pLo, -1);
  pHi = cap(pHi, 1);
  gap.push(pLo);
  const steps = 10;
  for (let i = 0; i <= steps; i++) gap.push(end(lo + ((hi - lo) * i) / steps));
  gap.push(pHi);
  for (let k = 0; k < z; k++) {
    const a = (2 * Math.PI * k) / z;
    for (const p of gap) out.push(rot(p, a));
    // The tip: an arc from this gap's upper flank to the next one's lower.
    const a0 = Math.atan2(pHi[1], pHi[0]) + a;
    const a1 = Math.atan2(pLo[1], pLo[0]) + a + 2 * half;
    const n = 3;
    for (let i = 1; i < n; i++) {
      const t = a0 + ((a1 - a0) * i) / n;
      out.push([Ra * Math.cos(t), Ra * Math.sin(t)]);
    }
  }
  return out;
}

/** Links (pitches) of chain round two sprockets `C` apart, as bought: the next even number. */
export function chainLinks(z1: number, z2: number, C: number, p: number): { exact: number; links: number } {
  const exact = (2 * C) / p + (z1 + z2) / 2 + ((z2 - z1) / (2 * Math.PI)) ** 2 * (p / C);
  return { exact, links: 2 * Math.ceil(exact / 2 - 1e-9) };
}

/**
 * `n` points evenly round the path the rollers' middles follow: round the first pitch circle (radius r1, at the
 * origin), along the upper tangent, round the second (r2, at (C, 0)), back along the lower one.
 */
export function chainPath(r1: number, r2: number, C: number, n: number): P2[] {
  const b = Math.asin((r1 - r2) / C);
  // (Tangent points: the first circle's at angle ±(90° + b), the second's the same.)
  const up = Math.PI / 2 + b;
  const seg: { len: number; at: (s: number) => P2 }[] = [];
  const arc = (cx: number, r: number, a0: number, a1: number) => seg.push({ len: r * Math.abs(a1 - a0), at: (s) => [cx + r * Math.cos(a0 + ((a1 - a0) * s)), r * Math.sin(a0 + (a1 - a0) * s)] });
  const line = (p: P2, q: P2) => seg.push({ len: Math.hypot(q[0] - p[0], q[1] - p[1]), at: (s) => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s] });
  const P1 = (a: number): P2 => [r1 * Math.cos(a), r1 * Math.sin(a)];
  const P2_ = (a: number): P2 => [C + r2 * Math.cos(a), r2 * Math.sin(a)];
  arc(0, r1, up, 2 * Math.PI - up);
  line(P1(-up), P2_(-up));
  arc(C, r2, -up, up);
  line(P2_(up), P1(up));
  const total = seg.reduce((s, q) => s + q.len, 0);
  const out: P2[] = [];
  for (let i = 0; i < n; i++) {
    let d = (total * i) / n;
    for (const q of seg) {
      if (d <= q.len + 1e-12) {
        out.push(q.at(q.len > 0 ? d / q.len : 0));
        break;
      }
      d -= q.len;
    }
  }
  return out;
}
