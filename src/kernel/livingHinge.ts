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
