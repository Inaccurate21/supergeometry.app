// A living hinge: rows of slots cut through a flat plate across a band, each row's slots offset half a step from
// the next, so the plate bends there (laser-cut plywood, a printed flexure). The slots stop a bridge short of the
// plate's ends along them, so the band stays in one piece. Here the slots' layout, in the face's own coordinates
// (u along the slots, v across the band, both from the band's middle); the engine cuts them. Our own.

export interface HingeSpec {
  /** How far the band runs along the slots (mm): the face's width there. */
  length: number;
  /** How wide the band is across the slots (mm): how much of the plate bends. */
  width: number;
  /** Each slot's length. */
  slot: number;
  /** The solid bit left between two slots in a row (and at the ends). */
  bridge: number;
  /** From one row to the next. */
  pitch: number;
  /** How wide a slot is (the cut). */
  kerf: number;
}

export interface HingeSlot {
  u0: number;
  u1: number;
  v: number;
}

export function hingeFault(s: HingeSpec): string | null {
  if (!(s.length > 0 && s.width > 0)) return "The band needs a length and a width";
  if (!(s.slot > 0 && s.bridge > 0 && s.kerf > 0)) return "The slots need a length, a bridge and a width";
  if (!(s.pitch > s.kerf)) return "Rows must be further apart than a slot is wide";
  if (s.slot + 2 * s.bridge > s.length + 1e-9) return "The slots are longer than the band (less slot length, or a wider band)";
  return null;
}

export function hingeSlots(s: HingeSpec): HingeSlot[] {
  const bad = hingeFault(s);
  if (bad) throw new Error(bad);
  const rows = Math.max(1, Math.floor((s.width - s.kerf) / s.pitch) + 1);
  const step = s.slot + s.bridge;
  const [lo, hi] = [-s.length / 2 + s.bridge, s.length / 2 - s.bridge];
  const out: HingeSlot[] = [];
  for (let r = 0; r < rows; r++) {
    const v = (r - (rows - 1) / 2) * s.pitch;
    // (Row 0's slots centred on the middle; the next row's half a step along.)
    const off = r % 2 ? step / 2 : 0;
    const k0 = Math.floor((lo - off) / step) - 1;
    const k1 = Math.ceil((hi - off) / step) + 1;
    for (let k = k0; k <= k1; k++) {
      const c = off + k * step;
      const u0 = Math.max(lo, c - s.slot / 2);
      const u1 = Math.min(hi, c + s.slot / 2);
      // (A sliver at an end, shorter than the bridge: left solid.)
      if (u1 - u0 >= Math.max(s.bridge, 2 * s.kerf)) out.push({ u0, u1, v });
    }
  }
  return out;
}

/**
 * Kerf bending: grooves sawn or routed across the inside of a plate, short of its far face (`skin` left), so it bends
 * round a radius - each groove closes up as it bends. For a bend of `angle` degrees round `radius` (inside), the band
 * is as long as the skin's arc and the grooves together take up what the inside loses: as many as that needs at
 * `kerf` wide each. Our own.
 */
export interface KerfSpec {
  thick: number;
  skin: number;
  kerf: number;
  angle: number;
  radius: number;
  /** At most this far apart (missing: no limit): more grooves, each closing less, for a smoother curve. */
  spacing?: number;
}

export function kerfFault(s: KerfSpec): string | null {
  if (!(s.thick > 0)) return "Tap the plate's face first";
  if (!(s.skin > 0 && s.skin < s.thick)) return `The wood left is from 0 to ${+s.thick.toFixed(2)} mm (the plate's thickness)`;
  if (!(s.kerf > 0)) return "The grooves need a width";
  if (!(s.angle > 0 && s.angle <= 360)) return "The bend is from 0 to 360 degrees";
  if (!(s.radius >= 0)) return "The radius can't be less than 0";
  return null;
}

export function kerfPlan(s: KerfSpec): { width: number; count: number; pitch: number; depth: number; gap: number } {
  const bad = kerfFault(s);
  if (bad) throw new Error(bad);
  const th = (s.angle * Math.PI) / 180;
  const width = th * (s.radius + s.thick - s.skin / 2);
  const closes = th * (s.thick - s.skin / 2);
  const count = Math.max(1, Math.ceil(closes / s.kerf - 1e-9), s.spacing && s.spacing > 0 ? Math.ceil(width / s.spacing - 1e-9) : 1);
  const pitch = width / count;
  if (pitch <= s.kerf + 1e-9) throw new Error("The grooves would touch: a bigger radius, or wider grooves");
  return { width, count, pitch, depth: s.thick - s.skin, gap: pitch - s.kerf };
}

/** The grooves' middles across the band (v, from its middle). */
export function kerfLines(s: KerfSpec): number[] {
  const { width, count, pitch } = kerfPlan(s);
  return Array.from({ length: count }, (_, i) => -width / 2 + (i + 0.5) * pitch);
}
