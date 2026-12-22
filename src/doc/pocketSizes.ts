// Sizes for Insert Pocket (PocketFeature): hex nuts (ISO 4032), square nuts (DIN 562), round magnets (discs as sold).
// Width: across the flats (nuts) or across (magnets); height: how thick - the pocket's depth.

export interface PocketSize {
  name: string;
  width: number;
  height: number;
  /** The screw's size across (nuts): the hole on through. */
  screw?: number;
}

export const HEX_NUTS: PocketSize[] = [
  { name: "M2", width: 4, height: 1.6, screw: 2 },
  { name: "M2.5", width: 5, height: 2, screw: 2.5 },
  { name: "M3", width: 5.5, height: 2.4, screw: 3 },
  { name: "M4", width: 7, height: 3.2, screw: 4 },
  { name: "M5", width: 8, height: 4.7, screw: 5 },
  { name: "M6", width: 10, height: 5.2, screw: 6 },
  { name: "M8", width: 13, height: 6.8, screw: 8 },
  { name: "M10", width: 16, height: 8.4, screw: 10 },
];

export const SQUARE_NUTS: PocketSize[] = [
  { name: "M3", width: 5.5, height: 1.8, screw: 3 },
  { name: "M4", width: 7, height: 2.2, screw: 4 },
  { name: "M5", width: 8, height: 2.7, screw: 5 },
  { name: "M6", width: 10, height: 3.2, screw: 6 },
  { name: "M8", width: 13, height: 4, screw: 8 },
];

export const MAGNETS: PocketSize[] = [
  { name: "5×2", width: 5, height: 2 },
  { name: "6×2", width: 6, height: 2 },
  { name: "6×3", width: 6, height: 3 },
  { name: "8×3", width: 8, height: 3 },
  { name: "10×2", width: 10, height: 2 },
  { name: "10×3", width: 10, height: 3 },
  { name: "12×3", width: 12, height: 3 },
  { name: "15×3", width: 15, height: 3 },
  { name: "20×3", width: 20, height: 3 },
];

export const POCKET_SIZES = { round: MAGNETS, hex: HEX_NUTS, square: SQUARE_NUTS } as const;

export function pocketSize(kind: keyof typeof POCKET_SIZES, name: string | undefined): PocketSize | undefined {
  return name ? POCKET_SIZES[kind].find((s) => s.name === name) : undefined;
}
