// Turning on a lathe: a part that is round about one axis, from its profile (the radius along the axis), turned from
// round stock - roughing passes along it, each a depth less, leaving a finishing allowance, then one pass along the
// profile itself; facing the end first if asked. G-code for a two-axis lathe: X a diameter, Z along the axis, Z 0 the
// part's free end and the chuck towards Z minus. Also a thread outside or in the bore (G32 passes), a groove (plunges),
// the bore turned from a pilot hole, and the finishing passes written for an insert with a nose radius. Our own.

export type P2 = [number, number];

export interface TurnSetup {
  /** Stock left on the radius past the part's biggest (mm). */
  stock: number;
  /** How deep each roughing pass goes (on the radius). */
  depth: number;
  /** Left on for the finishing pass (on the radius). */
  finish: number;
  feed: number;
  rpm: number;
  /** Face the end at Z 0 first. */
  face: boolean;
  /** A thread cut on the outside: from `from` mm in from the free end, `length` long, `pitch` mm a turn (its major
   *  diameter the part's there; ISO 60° depth, 0.6134 × pitch on the radius), in `passes` passes. */
  thread?: { from: number; length: number; pitch: number; passes: number; /** Cut in the bore (its minor diameter the bore's there; ISO internal depth 0.5413 × pitch). */ inside?: boolean };
  /** A groove plunged in: its middle `at` mm in from the free end, `width` wide, `depth` deep (radius), with a tool
   *  `tool` wide (several plunges side by side when the groove is wider). */
  groove?: { at: number; width: number; depth: number; tool: number };
  /** Boring the part's bore from a pilot hole of this diameter (0 or missing: bores are not turned). */
  pilot?: number;
  /**
   * The insert's nose radius (mm; 0 or missing: a sharp point). The finishing passes are then written for the insert's
   * imaginary tip (where the lines along X and Z touching its round meet - what the control is set to): its round
   * running along the profile, so tapers and rounds come out true rather than left fat by the round.
   */
  nose?: number;
}

export interface TurnMove {
  kind: "face" | "rough" | "finish" | "thread" | "groove" | "bore";
  /** [z, r] along the move (r a radius; G-code writes it as a diameter). */
  pts: P2[];
}

/** The profile's radius at z: the biggest of its runs there (the outside: a bore inside does not count). */
export function radiusAt(profile: P2[][], z: number): number {
  let r = -Infinity;
  for (const run of profile)
    for (let i = 0; i + 1 < run.length; i++) {
      const [z0, r0] = run[i];
      const [z1, r1] = run[i + 1];
      const lo = Math.min(z0, z1);
      const hi = Math.max(z0, z1);
      if (z < lo - 1e-9 || z > hi + 1e-9) continue;
      // (A step straight across: its bigger end.)
      const t = Math.abs(z1 - z0) < 1e-12 ? 1 : (z - z0) / (z1 - z0);
      r = Math.max(r, Math.abs(z1 - z0) < 1e-12 ? Math.max(r0, r1) : r0 + t * (r1 - r0));
    }
  return r;
}

/** The outside profile from the free end (z top) back, every `step` and at each corner of the profile (a shoulder
 *  straight across kept straight across: both its radii at its z). */
export function outside(profile: P2[][], step: number): P2[] {
  const zs = profile.flat().map((p) => p[0]);
  const top = Math.max(...zs);
  const bottom = Math.min(...zs);
  const n = Math.max(2, Math.ceil((top - bottom) / step));
  const at = new Set<number>(zs.map((z) => +z.toFixed(9)));
  for (let i = 0; i <= n; i++) at.add(+(top - ((top - bottom) * i) / n).toFixed(9));
  const out: P2[] = [];
  const h = 1e-7;
  for (const z of [...at].sort((a, b) => b - a)) {
    const above = z + h <= top ? radiusAt(profile, z + h) : -Infinity;
    const below = z - h >= bottom ? radiusAt(profile, z - h) : -Infinity;
    const here = radiusAt(profile, z);
    const first = Number.isFinite(above) ? above : Number.isFinite(below) ? below : here;
    const then = Number.isFinite(below) ? below : here;
    if (Number.isFinite(first)) out.push([z, Math.max(0, first)]);
    if (Number.isFinite(then) && Math.abs(then - first) > 1e-4) out.push([z, Math.max(0, then)]);
  }
  return out;
}

/** The bore's radius at z: where the section's inside starts (0: solid there, no bore). */
export function insideAt(profile: P2[][], z: number): number {
  const cross: number[] = [];
  for (const run of profile)
    for (let i = 0; i + 1 < run.length; i++) {
      const [z0, r0] = run[i];
      const [z1, r1] = run[i + 1];
      if (Math.abs(z1 - z0) < 1e-12) continue;
      if (z < Math.min(z0, z1) - 1e-9 || z > Math.max(z0, z1) + 1e-9) continue;
      cross.push(r0 + ((z - z0) / (z1 - z0)) * (r1 - r0));
    }
  if (cross.length < 2) return 0;
  const lo = Math.min(...cross);
  return lo > 1e-6 && lo < Math.max(...cross) - 1e-6 ? lo : 0;
}

/** ISO metric thread depth on the radius for a pitch (a 60° thread, external). */
export const threadDepth = (pitch: number): number => 0.6134 * pitch;
/** ISO metric internal thread depth on the radius (the nut's: 5/8 of the sharp-V height). */
export const threadDepthInside = (pitch: number): number => 0.5413 * pitch;

/**
 * A profile ([z, r] from the free end towards the chuck) as an external insert of nose radius `R` has to be driven
 * along it, by its imaginary tip: the round's centre kept `R` off the profile on the outside (round each outward
 * corner, where two stretches meet the other way their offsets crossed), then moved `R` towards the chuck and `R` in.
 * A cylinder or a face comes out the profile itself; a taper or a round lies in from it.
 */
export function noseCompensated(pts: P2[], R: number): P2[] {
  if (!(R > 0) || pts.length < 2) return pts.slice();
  // Each stretch's outward normal ((dr, −dz) of its way along: up in r on a cylinder run towards the chuck).
  const segs: { a: P2; b: P2; n: P2 }[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [z0, r0] = pts[i];
    const [z1, r1] = pts[i + 1];
    const L = Math.hypot(z1 - z0, r1 - r0);
    if (L < 1e-9) continue;
    const n: P2 = [(r1 - r0) / L, -(z1 - z0) / L];
    segs.push({ a: [z0 + n[0] * R, r0 + n[1] * R], b: [z1 + n[0] * R, r1 + n[1] * R], n });
  }
  if (!segs.length) return pts.slice();
  const centre: P2[] = [segs[0].a];
  for (let i = 0; i < segs.length; i++) {
    const s0 = segs[i];
    const s1 = segs[i + 1];
    if (!s1) {
      centre.push(s0.b);
      break;
    }
    const corner = pts.find((p) => Math.hypot(p[0] - (s0.b[0] - s0.n[0] * R), p[1] - (s0.b[1] - s0.n[1] * R)) < 1e-6) ?? [s0.b[0] - s0.n[0] * R, s0.b[1] - s0.n[1] * R];
    // (The turn from one stretch to the next: + outward corner (the offsets part - an arc round it), − inward.)
    const d0: P2 = [s0.b[0] - s0.a[0], s0.b[1] - s0.a[1]];
    const d1: P2 = [s1.b[0] - s1.a[0], s1.b[1] - s1.a[1]];
    const turn = d0[0] * d1[1] - d0[1] * d1[0];
    const outward = turn * (s0.n[0] * d0[1] - s0.n[1] * d0[0]) > 0;
    if (Math.abs(turn) < 1e-12 * Math.hypot(...d0) * Math.hypot(...d1)) {
      centre.push(s0.b);
      continue;
    }
    if (outward) {
      const a0 = Math.atan2(s0.n[1], s0.n[0]);
      let a1 = Math.atan2(s1.n[1], s1.n[0]);
      while (a1 - a0 > Math.PI) a1 -= 2 * Math.PI;
      while (a1 - a0 < -Math.PI) a1 += 2 * Math.PI;
      const k = Math.max(2, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 18)));
      for (let j = 0; j <= k; j++) {
        const a = a0 + ((a1 - a0) * j) / k;
        centre.push([corner[0] + Math.cos(a) * R, corner[1] + Math.sin(a) * R]);
      }
    } else {
      // The two offset lines meet: there.
      const den = d0[0] * d1[1] - d0[1] * d1[0];
      const t = ((s1.a[0] - s0.a[0]) * d1[1] - (s1.a[1] - s0.a[1]) * d1[0]) / den;
      centre.push([s0.a[0] + d0[0] * t, s0.a[1] + d0[1] * t]);
    }
  }
  return centre.map(([z, r]): P2 => [z - R, Math.max(0, r - R)]);
}

/**
 * Thread passes: each a straight cut along Z at a constant radius, the passes deeper each time by the same area of
 * chip (depth × √(k/n)), the last at the full depth. [z, r] runs from the start to the end of the thread.
 */
export function threadMoves(major: number, z0: number, z1: number, pitch: number, passes: number): TurnMove[] {
  if (!(pitch > 0)) throw new Error("The thread needs a pitch");
  const n = Math.max(1, Math.round(passes));
  const h = threadDepth(pitch);
  const out: TurnMove[] = [];
  for (let k = 1; k <= n; k++) {
    const r = major - h * Math.sqrt(k / n);
    out.push({ kind: "thread", pts: [[z0, r], [z1, r]] });
  }
  return out;
}

/** A groove's plunges: straight in to the depth and back, side by side across its width (the tool's width each). */
export function grooveMoves(rAt: (z: number) => number, at: number, width: number, depth: number, tool: number): TurnMove[] {
  if (!(tool > 0) || !(width >= tool - 1e-9) || !(depth > 0)) throw new Error("The groove needs a width at least the tool's and a depth");
  const n = Math.max(1, Math.ceil((width - 1e-9) / tool));
  const first = at + width / 2 - tool / 2;
  const last = at - width / 2 + tool / 2;
  const out: TurnMove[] = [];
  for (let i = 0; i < n; i++) {
    const z = n === 1 ? at : first + ((last - first) * i) / (n - 1);
    const r = rAt(z);
    out.push({ kind: "groove", pts: [[z, r + 0.5], [z, r - depth]] });
  }
  return out;
}

export function turnMoves(profile: P2[][], s: TurnSetup): { moves: TurnMove[]; stockR: number; length: number } {
  if (!(s.depth > 0)) throw new Error("Each pass needs a depth");
  if (!(s.finish >= 0 && s.stock >= 0)) throw new Error("The allowances can't be less than 0");
  const zs = profile.flat().map((p) => p[0]);
  if (!zs.length) throw new Error("The part has no profile to turn");
  const top = Math.max(...zs);
  const bottom = Math.min(...zs);
  const length = top - bottom;
  const step = Math.max(0.05, Math.min(0.5, length / 800));
  const prof = outside(profile, step).map(([z, r]) => [z - top, r] as P2);
  const big = Math.max(...prof.map((p) => p[1]));
  const stockR = big + s.stock;
  const moves: TurnMove[] = [];
  if (s.face) moves.push({ kind: "face", pts: [[0, stockR + 1], [0, 0]] });
  // Roughing: each pass a depth further in, cutting where the profile (and the allowance) is below it.
  for (let rp = stockR - s.depth; rp > Math.min(...prof.map((p) => p[1])) + s.finish - 1e-9; rp -= s.depth) {
    let run: P2[] | null = null;
    for (const [z, r] of prof) {
      const cut = r + s.finish < rp - 1e-9;
      if (cut && !run) run = [[z, rp]];
      if (!cut && run) {
        run.push([z, rp]);
        moves.push({ kind: "rough", pts: run });
        run = null;
      }
    }
    if (run) {
      run.push([prof[prof.length - 1][0], rp]);
      moves.push({ kind: "rough", pts: run });
    }
  }
  // Finishing: along the profile, its straight stretches as one move each; first the same a finishing allowance out
  // (what the roughing steps left over it, taken down to the allowance).
  const fin: P2[] = [];
  const along = (pts: P2[]): P2[] => {
    const o: P2[] = [];
    for (const p of pts) {
      if (o.length >= 2) {
        const [a, b] = [o[o.length - 2], o[o.length - 1]];
        // (In line within a ten-thousandth of a mm: one move.)
        if (Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) < 1e-4 * Math.hypot(p[0] - a[0], p[1] - a[1])) o[o.length - 1] = p;
        else o.push(p);
      } else o.push(p);
    }
    return o;
  };
  const nose = s.nose && s.nose > 0 ? s.nose : 0;
  if (s.finish > 0) moves.push({ kind: "rough", pts: along(noseCompensated(along(prof.map(([z, r]) => [z, r + s.finish] as P2)), nose)) });
  fin.push(...along(noseCompensated(along(prof), nose)));
  moves.push({ kind: "finish", pts: fin });
  // (Z in the moves from here: 0 the free end, minus toward the chuck; the profile's own z is `top` at the free end.)
  const rOut = (z: number) => Math.max(0, radiusAt(profile, z + top));
  if (s.groove) {
    const g = s.groove;
    if (!(g.at - g.width / 2 >= -1e-9 && g.at + g.width / 2 <= length + 1e-9)) throw new Error("The groove is off the part");
    moves.push(...grooveMoves(rOut, -g.at, g.width, g.depth, g.tool));
  }
  if (s.thread) {
    const t = s.thread;
    if (!(t.length > 0) || !(t.from >= 0) || t.from + t.length > length + 1e-9) throw new Error("The thread is off the part");
    const za = -t.from;
    const zb = -(t.from + t.length);
    if (t.inside) {
      // In the bore: from its minor diameter (the bore's radius there) out, each pass deeper by the same chip.
      const minor = insideAt(profile, (za + zb) / 2 + top);
      if (!(minor > 0)) throw new Error("There is no bore there to cut the thread in");
      if (minor + threadDepthInside(t.pitch) >= rOut((za + zb) / 2)) throw new Error("The thread would cut through the wall");
      if (!(t.pitch > 0)) throw new Error("The thread needs a pitch");
      const n = Math.max(1, Math.round(t.passes));
      for (let k = 1; k <= n; k++) moves.push({ kind: "thread", pts: [[za, minor + threadDepthInside(t.pitch) * Math.sqrt(k / n)], [zb, minor + threadDepthInside(t.pitch) * Math.sqrt(k / n)]] });
    } else {
      const major = rOut((za + zb) / 2);
      if (threadDepth(t.pitch) >= major) throw new Error("The thread is deeper than the part");
      moves.push(...threadMoves(major, za, zb, t.pitch, t.passes));
    }
  }
  if (s.pilot && s.pilot > 0) {
    // Boring: from the pilot hole out to the bore (less the allowance), a depth at a time, then along the bore itself.
    const pilotR = s.pilot / 2;
    const bore = prof.map(([z]) => [z, insideAt(profile, z + top)] as P2);
    const deepest = Math.max(...bore.map((p) => p[1]));
    if (deepest > pilotR + 1e-6) {
      for (let rp = pilotR + s.depth; rp < deepest - s.finish + s.depth - 1e-9; rp += s.depth) {
        const r = Math.min(rp, deepest - s.finish);
        let run: P2[] | null = null;
        for (const [z, b] of bore) {
          const cut = b - s.finish > r - 1e-9 && b > pilotR;
          if (cut && !run) run = [[z, r]];
          if (!cut && run) {
            run.push([z, r]);
            moves.push({ kind: "bore", pts: run });
            run = null;
          }
        }
        if (run) (run.push([bore[bore.length - 1][0], r]), moves.push({ kind: "bore", pts: run }));
      }
      const inside = bore.filter((p) => p[1] > pilotR);
      if (inside.length >= 2) moves.push({ kind: "bore", pts: along(inside) });
    }
  }
  return { moves, stockR, length };
}

const n3 = (v: number) => (+v.toFixed(3)).toString();

export function turnGcode(moves: TurnMove[], stockR: number, s: TurnSetup, title = "turning"): string {
  const clear = stockR + 2;
  const out = [`(${title.replace(/[()]/g, "")})`, `(Stock Ø${n3(2 * stockR)}; X is a diameter; Z 0 the free end, the chuck toward Z-)`, "G21 G18 G90", "G7 (diameter mode, where the control has it)", `G97 S${Math.round(s.rpm)} M3`, `G0 X${n3(2 * clear)} Z2`];
  for (const m of moves) {
    const [z0, r0] = m.pts[0];
    out.push(`(${m.kind})`);
    if (m.kind === "thread") {
      // A thread pass: in at the start, G32 along with the pitch as the feed per turn (the spindle synced), out.
      const [z1] = m.pts[1];
      // (In a bore: in along the axis inside it, out to the pass, back in to clear it - never across the wall.)
      const free = s.thread!.inside ? Math.max(0, m.pts[0][1] - threadDepthInside(s.thread!.pitch) - 0.5) : clear;
      out.push(`G0 X${n3(2 * free)} Z${n3(z0 + 2 * s.thread!.pitch)}`, `G0 X${n3(2 * r0)}`, `G32 Z${n3(z1)} F${n3(s.thread!.pitch)}`, `G0 X${n3(2 * free)}`, `G0 Z2`);
      continue;
    }
    if (m.kind === "bore") {
      // Inside: in along the axis at the pass's radius, out the same way (no rapid across the bore).
      out.push(`G0 X${n3(2 * Math.max(0, r0 - 0.5))} Z2`, `G1 X${n3(2 * r0)} Z${n3(z0)} F${Math.round(s.feed)}`);
      for (const [z, r] of m.pts.slice(1)) out.push(`G1 X${n3(2 * r)} Z${n3(z)}`);
      out.push(`G1 X${n3(2 * Math.max(0, m.pts[m.pts.length - 1][1] - 0.5))}`, `G0 Z2`);
      continue;
    }
    out.push(`G0 X${n3(2 * Math.max(r0, 0) + (m.kind === "face" ? 0 : 1))} Z${n3(z0 + 1)}`);
    out.push(`G1 X${n3(2 * r0)} Z${n3(z0)} F${Math.round(s.feed)}`);
    for (const [z, r] of m.pts.slice(1)) out.push(`G1 X${n3(2 * r)} Z${n3(z)}`);
    out.push(`G0 X${n3(2 * clear)}`);
    out.push(`G0 Z2`);
  }
  out.push("M5", "M30");
  return out.join("\n") + "\n";
}

export function turnTime(moves: TurnMove[], s: TurnSetup): { cut: number; minutes: number } {
  let cut = 0;
  for (const m of moves) for (let i = 1; i < m.pts.length; i++) cut += Math.hypot(m.pts[i][0] - m.pts[i - 1][0], m.pts[i][1] - m.pts[i - 1][1]);
  return { cut, minutes: cut / Math.max(1, s.feed) };
}
