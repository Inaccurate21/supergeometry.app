// Spur gears: the tooth outline worked out from the involute of the base circle (the curve a taut string traces as
// it unwinds from it), so two gears of one module roll on each other at an even speed. Module m: the pitch circle's
// diameter over the number of teeth. Pressure angle: how steeply the teeth push (20° as standard). Tip one module
// past the pitch circle, root 1.25 modules inside it; teeth as thick as the gaps on the pitch circle (less half the
// backlash each side).

import type { Vec2 } from "../doc/types";

export interface GearSpec {
  module: number;
  teeth: number;
  /** Degrees. */
  pressureAngle: number;
  /** Play between meshing teeth, along the pitch circle (mm, 0: none). */
  backlash?: number;
  /** How far the teeth reach past the pitch circle and in from it, in modules (1 and 1.25 as standard). */
  addendum?: number;
  dedendum?: number;
}

export const gearRadii = (g: GearSpec) => {
  const r = (g.module * g.teeth) / 2;
  const a = (g.pressureAngle * Math.PI) / 180;
  return { pitch: r, base: r * Math.cos(a), tip: r + (g.addendum ?? 1) * g.module, root: r - (g.dedendum ?? 1.25) * g.module };
};

/** What is wrong with the gear's sizes (null: nothing). */
export function gearFault(g: GearSpec): string | null {
  if (!(g.module > 0)) return "The module must be more than 0";
  if (!(Number.isInteger(g.teeth) && g.teeth >= 6 && g.teeth <= 400)) return "A gear has from 6 to 400 teeth";
  if (!(g.pressureAngle >= 10 && g.pressureAngle <= 35)) return "The pressure angle goes from 10° to 35°";
  if ((g.backlash ?? 0) < 0 || (g.backlash ?? 0) > g.module) return "The backlash must be from 0 to one module";
  return null;
}

/** The gear's outline, a tooth centred on +x, anticlockwise (`perFlank` points up each flank). */
export function gearOutline(g: GearSpec, perFlank = 10): Vec2[] {
  const { pitch: r, base: rb, tip: ra, root: rf } = gearRadii(g);
  const z = g.teeth;
  const a = (g.pressureAngle * Math.PI) / 180;
  const inv = (x: number) => Math.tan(x) - x;
  // Half the tooth's angle on the base circle: half its width on the pitch circle, plus the involute's turn there.
  const half = Math.PI / (2 * z) - (g.backlash ?? 0) / (2 * r) + inv(a);
  const tMax = Math.sqrt(Math.max(0, (ra / rb) ** 2 - 1));
  // From where the flank starts: the base circle, or the root circle where that is outside it.
  const tMin = rf > rb ? Math.sqrt((rf / rb) ** 2 - 1) : 0;
  const flank: { rho: number; ang: number }[] = [];
  for (let i = 0; i <= perFlank; i++) {
    // (Closer together near the tip, where the curve bends most.)
    const t = tMin + (tMax - tMin) * Math.sqrt(i / perFlank);
    flank.push({ rho: rb * Math.sqrt(1 + t * t), ang: half - (t - Math.atan(t)) });
  }
  // Where the two flanks meet, a tooth comes to a point (too few teeth, or too big an angle): the tip is cut there.
  const pts: Vec2[] = [];
  const P = (rho: number, ang: number): Vec2 => [rho * Math.cos(ang), rho * Math.sin(ang)];
  const pitchAng = (2 * Math.PI) / z;
  for (let k = 0; k < z; k++) {
    const c = k * pitchAng;
    // Root: from the gap's middle (half way back to the last tooth) to this tooth's lower flank.
    const lowStart = -flank[0].ang;
    pts.push(P(rf, c - pitchAng / 2));
    pts.push(P(rf, c + lowStart));
    if (rf < rb) pts.push(P(rb, c + lowStart));
    // Lower flank up (mirrored), tip, upper flank down.
    const up = flank.filter((f) => f.ang > 0);
    for (let i = rf < rb ? 1 : 0; i < up.length; i++) pts.push(P(up[i].rho, c - up[i].ang));
    for (let i = up.length - 1; i >= (rf < rb ? 1 : 0); i--) pts.push(P(up[i].rho, c + up[i].ang));
    if (rf < rb) pts.push(P(rb, c - lowStart));
    pts.push(P(rf, c - lowStart));
  }
  // (No point twice in a row.)
  return pts.filter((p, i) => {
    const q = pts[(i + 1) % pts.length];
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9;
  });
}

/** How far apart two gears' middles are when they mesh. */
export const centreDistance = (m: number, z1: number, z2: number) => (m * (z1 + z2)) / 2;

/** The second gear's turn (degrees) that puts a gap of it on the first's tooth on the line between them. */
export function meshTurn(z2: number): number {
  // Gear 1's tooth points at +x (towards gear 2). Gear 2 is on +x: its own +x tooth points away; facing gear 1 at 180°
  // it needs a gap there - half a tooth's pitch turned, when it has an even number of teeth.
  return z2 % 2 === 0 ? 180 / z2 : 0;
}

/**
 * An internal (ring) gear's teeth: the gaps of an outside gear of its size - so its outline is that gear's, as the
 * cutter that makes it: teeth reaching 1.25 modules out (the ring's root), gaps 1 module in (its tips), the backlash
 * widening the gaps. Cut from a ring, it leaves teeth pointing in.
 */
export function internalCutter(g: GearSpec, perFlank = 10): Vec2[] {
  return gearOutline({ ...g, backlash: -(g.backlash ?? 0), addendum: 1.25, dedendum: 1 }, perFlank);
}

/** The ring's own diameter at the root of its teeth. */
export const ringRoot = (g: GearSpec) => g.module * g.teeth + 2.5 * g.module;

/** How far apart a ring's middle and a gear's inside it are when they mesh. */
export const internalDistance = (m: number, ring: number, pinion: number) => (m * (ring - pinion)) / 2;

/**
 * A rack: a gear of endless size, straight - `count` teeth along +x (a pitch πm apart, a gap's middle at 0), pointing
 * +y; the pitch line on y = 0, tips 1 module over it, roots 1.25 under, and `back` (mm) of bar under the roots.
 */
export function rackOutline(g: Omit<GearSpec, "teeth">, count: number, back: number): Vec2[] {
  const m = g.module;
  const p = Math.PI * m;
  const ta = Math.tan((g.pressureAngle * Math.PI) / 180);
  const half = p / 4 - (g.backlash ?? 0) / 4;
  const yr = -1.25 * m;
  const yb = yr - Math.max(back, 0.1 * m);
  const wr = half + 1.25 * m * ta;
  const wt = Math.max(0, half - m * ta);
  const pts: Vec2[] = [[0, yb], [0, yr]];
  for (let k = 0; k < count; k++) {
    const c = p / 2 + k * p;
    pts.push([c - wr, yr], [c - wt, m], [c + wt, m], [c + wr, yr]);
  }
  pts.push([count * p, yr], [count * p, yb]);
  return pts.filter((q, i) => {
    const n = pts[(i + 1) % pts.length];
    return Math.hypot(q[0] - n[0], q[1] - n[1]) > 1e-9;
  });
}

/** A helical gear's twist across its width (radians): the teeth lean `helix` degrees on the pitch circle. */
export function helicalTwist(m: number, z: number, width: number, helix: number): number {
  return (width * Math.tan((helix * Math.PI) / 180)) / ((m * z) / 2);
}

/**
 * A pair of bevel gears, shafts square to each other: each one's pitch cone angle (radians), the cone distance (from
 * the apex to the pitch circles), the pitch radii, and the face width that suits (a third of the cone distance).
 */
export function bevelSizes(m: number, z1: number, z2: number): { delta1: number; delta2: number; cone: number; r1: number; r2: number; face: number } {
  const delta1 = Math.atan2(z1, z2);
  const [r1, r2] = [(m * z1) / 2, (m * z2) / 2];
  const cone = Math.hypot(r1, r2);
  return { delta1, delta2: Math.PI / 2 - delta1, cone, r1, r2, face: cone / 3 };
}

/**
 * A worm and its wheel: the worm's pitch diameter (`q` modules: its diameter quotient), its lead (one turn's advance:
 * `starts` threads a module's circular pitch apart), lead angle (radians), the centre distance, and a worm long
 * enough to mesh with the wheel all through.
 */
export function wormSizes(m: number, starts: number, q: number, z2: number): { d1: number; lead: number; gamma: number; centres: number; length: number } {
  const d1 = q * m;
  const lead = starts * Math.PI * m;
  return { d1, lead, gamma: Math.atan2(starts * m, d1), centres: (d1 + m * z2) / 2, length: (11 + 0.06 * z2) * m };
}
