// Springs made of round wire: compression (open, closed or ground ends), extension (close wound, a loop at each
// end) and torsion (close wound, a straight leg at each end). Here the wire's centre line as pieces - helices, lines
// and arcs - in the coil's own frame (the axis up z from 0, x where the helix starts), and the spring's numbers: its
// free length and its rate. The engine sweeps the wire along them. Our own.

export type SpringKind = "compression" | "extension" | "torsion";
export type SpringEnds = "open" | "closed" | "ground";

export interface SpringSpec {
  kind: SpringKind;
  /** Mean coil diameter (to the wire's middle). */
  D: number;
  /** Wire diameter. */
  d: number;
  /** Active turns (torsion: a part turn sets the angle between the legs). */
  turns: number;
  /** Compression: one turn's rise. */
  pitch: number;
  ends: SpringEnds;
  /** Torsion: each leg's length. */
  leg: number;
}

export type V3 = [number, number, number];
export type SpringPiece =
  | { kind: "helix"; z0: number; pitch: number; turns: number; angle0: number }
  | { kind: "line"; a: V3; b: V3 }
  | { kind: "arc"; a: V3; m: V3; b: V3 };

export interface SpringPlan {
  pieces: SpringPiece[];
  /** Where pieces meet (rounded over with a ball the wire's size). */
  joints: V3[];
  /** Compression, ground: cut flat at these heights. */
  ground?: [number, number];
  /** Free length (outside to outside, loops and all). */
  free: number;
  /** Rate: N/mm (compression, extension), N·mm per degree (torsion) - for spring steel. */
  rate: number;
  /** Fully pressed (compression): the coils' stack height. */
  solid?: number;
}

/** The same path walked the other way. */
function reversed(pieces: SpringPiece[]): SpringPiece[] {
  return pieces
    .slice()
    .reverse()
    .map((q) => (q.kind === "line" ? { kind: "line", a: q.b, b: q.a } : q.kind === "arc" ? { kind: "arc", a: q.b, m: q.m, b: q.a } : q));
}

const G = 79300;
const E = 206000;

export function springFault(s: SpringSpec): string | null {
  if (!(s.D > 0 && s.d > 0)) return "The spring needs a diameter and a wire";
  if (!(s.d < s.D * 0.6)) return "The wire is too thick for the coil (the coil at least 1.7 wires across)";
  if (!(s.turns >= 0.5 && s.turns <= 200)) return "From half a turn to 200 turns";
  if (s.kind === "compression" && !(s.pitch > s.d * 1.05)) return "The pitch must be more than the wire (or the coils touch)";
  if (s.kind === "torsion" && !(s.leg > 0)) return "The legs need a length";
  return null;
}

export function springPlan(s: SpringSpec): SpringPlan {
  const bad = springFault(s);
  if (bad) throw new Error(bad);
  const R = s.D / 2;
  const r = s.d / 2;
  const at = (theta: number, z: number): V3 => [R * Math.cos(theta), R * Math.sin(theta), z];
  if (s.kind === "compression") {
    const rate = (G * s.d ** 4) / (8 * s.D ** 3 * s.turns);
    if (s.ends === "open") {
      const H = s.turns * s.pitch;
      return { pieces: [{ kind: "helix", z0: 0, pitch: s.pitch, turns: s.turns, angle0: 0 }], joints: [], free: H + s.d, rate, solid: (s.turns + 1) * s.d };
    }
    // Closed: a turn at each end wound close (a hair apart, so the solid stays sound), the active turns between.
    const c = s.d * 1.04;
    const H = 2 * c + s.turns * s.pitch;
    const end2 = 2 * Math.PI * s.turns;
    const pieces: SpringPiece[] = [
      { kind: "helix", z0: 0, pitch: c, turns: 1, angle0: 0 },
      { kind: "helix", z0: c, pitch: s.pitch, turns: s.turns, angle0: 0 },
      { kind: "helix", z0: c + s.turns * s.pitch, pitch: c, turns: 1, angle0: end2 },
    ];
    const joints = [at(0, c), at(end2, c + s.turns * s.pitch)];
    const solid = (s.turns + 3) * s.d;
    if (s.ends === "ground") return { pieces, joints, ground: [0, H], free: H, rate, solid: solid - s.d };
    return { pieces, joints, free: H + s.d, rate, solid };
  }
  // Close wound (a hair apart, so the solid stays sound).
  const p = s.d * 1.04;
  const H = s.turns * p;
  const end = 2 * Math.PI * s.turns;
  if (s.kind === "torsion") {
    const S = at(0, 0);
    const Eo = at(end, H);
    // Each leg straight on from the coil, along its tangent (flat: square to the axis).
    const legA: V3 = [S[0], S[1] - s.leg, S[2]];
    const tE: V3 = [-Math.sin(end), Math.cos(end), 0];
    const legB: V3 = [Eo[0] + tE[0] * s.leg, Eo[1] + tE[1] * s.leg, Eo[2]];
    const rate = ((E * s.d ** 4) / (64 * s.D * s.turns)) * (Math.PI / 180);
    return {
      pieces: [{ kind: "line", a: legA, b: S }, { kind: "helix", z0: 0, pitch: p, turns: s.turns, angle0: 0 }, { kind: "line", a: Eo, b: legB }],
      joints: [S, Eo],
      free: H + s.d,
      rate,
    };
  }
  // Extension: a loop at each end standing in the plane through the axis and the coil's end, a full coil across,
  // reached by a short straight from the coil, open a little where it comes back round.
  const loop = (theta: number, z: number, up: number): { pieces: SpringPiece[]; joints: V3[] } => {
    const e: V3 = [Math.cos(theta), Math.sin(theta), 0];
    const gap = r;
    const c: V3 = [0, 0, z + up * (gap + R)];
    const P = (phi: number): V3 => [c[0] + R * Math.cos(phi) * e[0], c[1] + R * Math.cos(phi) * e[1], c[2] + up * R * Math.sin(phi)];
    const start = at(theta, z);
    const right = P(0);
    const deg = Math.PI / 180;
    return {
      pieces: [
        { kind: "line", a: start, b: right },
        { kind: "arc", a: right, m: P(90 * deg), b: P(180 * deg) },
        { kind: "arc", a: P(180 * deg), m: P(250 * deg), b: P(320 * deg) },
      ],
      joints: [start, right, P(180 * deg)],
    };
  };
  const lo = loop(0, 0, -1);
  const hi = loop(end, H, 1);
  const rate = (G * s.d ** 4) / (8 * s.D ** 3 * s.turns);
  return {
    pieces: [...reversed(lo.pieces), { kind: "helix", z0: 0, pitch: p, turns: s.turns, angle0: 0 }, ...hi.pieces],
    joints: [...lo.joints, ...hi.joints],
    free: H + 2 * (r + s.D) + s.d,
    rate,
  };
}
