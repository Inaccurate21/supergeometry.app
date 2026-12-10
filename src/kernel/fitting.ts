// Pipe fittings: an elbow (any angle, its bend's radius), a tee (the branch the same size or smaller) and a reducer
// (concentric, a cone between the two sizes). Butt ends - the fitting's own wall the pipe's, to join end to end - or
// sockets, a bore the pipe slides into with a little play. Here the numbers: the radii, where each end is, how far
// from the centre; the engine makes the solid. Our own.

export type FittingKind = "elbow" | "tee" | "reducer";

export interface FittingSpec {
  kind: FittingKind;
  /** The pipe's outside Ø (a reducer's big end, a tee's run). */
  D: number;
  /** The second size: a reducer's small end, a tee's branch (outside Ø). */
  D2: number;
  /** Wall thickness. */
  wall: number;
  /** Elbow: the angle it turns through (degrees) and the bend's radius to the pipe's axis. */
  angle: number;
  bend: number;
  /** The straight past the bend (elbow), each half of the run and the branch (tee), the cone (reducer). */
  length: number;
  /** Sockets the pipe slides into instead of butt ends: their depth and the play round the pipe. */
  sockets: boolean;
  depth: number;
  play: number;
}

/** A run of the fitting: its axis from a to b, outside radius ro, bore ri; socketed ends get a bore rs, depth ds. */
export interface FittingEnd {
  /** The end's point on the axis and the way out along it. */
  at: [number, number, number];
  out: [number, number, number];
  /** The pipe's outside radius there. */
  r: number;
}

export function fittingFault(s: FittingSpec): string | null {
  if (!(s.D > 0 && s.wall > 0)) return "The fitting needs the pipe's size and a wall";
  if (!(s.wall < s.D / 2)) return "The wall is thicker than half the pipe";
  if (s.kind !== "elbow" && !(s.D2 > 2 * s.wall)) return "The second size must be more than two walls";
  if (s.kind === "tee" && s.D2 > s.D + 1e-9) return "A tee's branch can't be bigger than its run";
  if (s.kind === "reducer" && !(s.D2 < s.D)) return "A reducer's small end must be smaller than its big end";
  if (s.kind === "elbow" && !(s.angle > 0 && s.angle <= 180)) return "An elbow turns between 0° and 180°";
  if (s.kind === "elbow" && !(s.bend >= s.D / 2 + (s.sockets ? s.play + s.wall : 0))) return "The bend's radius must be at least the fitting's radius";
  if (!(s.length >= 0)) return "The length can't be below 0";
  if (s.sockets && !(s.depth > 0 && s.play >= 0)) return "Sockets need a depth";
  if (s.sockets && s.kind === "elbow" && s.length < s.depth) return "The straights must be at least the sockets' depth";
  const runR = s.D / 2 + (s.sockets ? s.play + s.wall : 0);
  if (s.kind === "tee" && !(s.length > runR + (s.sockets ? s.depth : 0))) return "The tee's arms are too short for the run" + (s.sockets ? " and its sockets" : "");
  return null;
}

/** The ends (in the fitting's frame: the first end at the origin looking down -z, the fitting rising up z) and how far
 *  each is from the fitting's centre - the number to lay out pipework by. */
export function fittingEnds(s: FittingSpec): { ends: FittingEnd[]; centreToEnd: number[] } {
  const bad = fittingFault(s);
  if (bad) throw new Error(bad);
  if (s.kind === "elbow") {
    const a = (s.angle * Math.PI) / 180;
    const L = s.length;
    // Up z for L, round the bend (centre at x = bend) through the angle, on for L.
    const c: [number, number, number] = [s.bend, 0, L];
    const turned: [number, number, number] = [c[0] - s.bend * Math.cos(a), 0, c[2] + s.bend * Math.sin(a)];
    const out: [number, number, number] = [Math.sin(a), 0, Math.cos(a)];
    const end: [number, number, number] = [turned[0] + out[0] * L, 0, turned[2] + out[2] * L];
    const ce = L + s.bend * Math.tan(a / 2);
    return { ends: [{ at: [0, 0, 0], out: [0, 0, -1], r: s.D / 2 }, { at: end, out, r: s.D / 2 }], centreToEnd: s.angle < 180 ? [ce, ce] : [L, L] };
  }
  if (s.kind === "tee") {
    const L = s.length;
    return {
      ends: [
        { at: [0, 0, 0], out: [0, 0, -1], r: s.D / 2 },
        { at: [0, 0, 2 * L], out: [0, 0, 1], r: s.D / 2 },
        { at: [L, 0, L], out: [1, 0, 0], r: s.D2 / 2 },
      ],
      centreToEnd: [L, L, L],
    };
  }
  // Reducer: the big end's straight (a socket's depth, or a pipe's size), the cone, the small end's.
  const s1 = s.sockets ? s.depth : s.D / 2;
  const s2 = s.sockets ? s.depth : s.D2 / 2;
  const H = s1 + s.length + s2;
  return { ends: [{ at: [0, 0, 0], out: [0, 0, -1], r: s.D / 2 }, { at: [0, 0, H], out: [0, 0, 1], r: s.D2 / 2 }], centreToEnd: [H, H] };
}
