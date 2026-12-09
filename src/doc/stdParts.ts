// Standard parts: metric screws, nuts, washers, ball bearings and dowel pins, sized by the usual tables (ISO 4017
// hex bolts, ISO 4762 socket head screws, ISO 4032 nuts, ISO 7089 washers, the 6xx ball bearing series, ISO 8734
// dowels). The sizes only: each part is drawn plainly (threads as their nominal round).

export type StdKind = "hexBolt" | "socketScrew" | "hexNut" | "washer" | "bearing" | "dowel";

export interface HexRow {
  size: string;
  d: number;
  pitch: number;
  /** Across flats; head height (bolt); nut height. */
  s: number;
  k: number;
  m: number;
}
export const HEX: HexRow[] = [
  { size: "M3", d: 3, pitch: 0.5, s: 5.5, k: 2, m: 2.4 },
  { size: "M4", d: 4, pitch: 0.7, s: 7, k: 2.8, m: 3.2 },
  { size: "M5", d: 5, pitch: 0.8, s: 8, k: 3.5, m: 4.7 },
  { size: "M6", d: 6, pitch: 1, s: 10, k: 4, m: 5.2 },
  { size: "M8", d: 8, pitch: 1.25, s: 13, k: 5.3, m: 6.8 },
  { size: "M10", d: 10, pitch: 1.5, s: 16, k: 6.4, m: 8.4 },
  { size: "M12", d: 12, pitch: 1.75, s: 18, k: 7.5, m: 10.8 },
  { size: "M16", d: 16, pitch: 2, s: 24, k: 10, m: 14.8 },
  { size: "M20", d: 20, pitch: 2.5, s: 30, k: 12.5, m: 18 },
  { size: "M24", d: 24, pitch: 3, s: 36, k: 15, m: 21.5 },
];

export interface SocketRow {
  size: string;
  d: number;
  /** Head diameter and height, the hex key's size and how deep its socket. */
  dk: number;
  k: number;
  s: number;
  t: number;
}
export const SOCKET: SocketRow[] = [
  { size: "M3", d: 3, dk: 5.5, k: 3, s: 2.5, t: 1.3 },
  { size: "M4", d: 4, dk: 7, k: 4, s: 3, t: 2 },
  { size: "M5", d: 5, dk: 8.5, k: 5, s: 4, t: 2.5 },
  { size: "M6", d: 6, dk: 10, k: 6, s: 5, t: 3 },
  { size: "M8", d: 8, dk: 13, k: 8, s: 6, t: 4 },
  { size: "M10", d: 10, dk: 16, k: 10, s: 8, t: 5 },
  { size: "M12", d: 12, dk: 18, k: 12, s: 10, t: 6 },
  { size: "M16", d: 16, dk: 24, k: 16, s: 14, t: 8 },
  { size: "M20", d: 20, dk: 30, k: 20, s: 17, t: 10 },
  { size: "M24", d: 24, dk: 36, k: 24, s: 19, t: 12 },
];

export interface WasherRow {
  size: string;
  d1: number;
  d2: number;
  h: number;
}
export const WASHER: WasherRow[] = [
  { size: "M3", d1: 3.2, d2: 7, h: 0.5 },
  { size: "M4", d1: 4.3, d2: 9, h: 0.8 },
  { size: "M5", d1: 5.3, d2: 10, h: 1 },
  { size: "M6", d1: 6.4, d2: 12, h: 1.6 },
  { size: "M8", d1: 8.4, d2: 16, h: 1.6 },
  { size: "M10", d1: 10.5, d2: 20, h: 2 },
  { size: "M12", d1: 13, d2: 24, h: 2.5 },
  { size: "M16", d1: 17, d2: 30, h: 3 },
  { size: "M20", d1: 21, d2: 37, h: 3 },
  { size: "M24", d1: 25, d2: 44, h: 4 },
];

export interface BearingRow {
  size: string;
  d: number;
  D: number;
  B: number;
}
export const BEARING: BearingRow[] = [
  { size: "625", d: 5, D: 16, B: 5 },
  { size: "626", d: 6, D: 19, B: 6 },
  { size: "688", d: 8, D: 16, B: 5 },
  { size: "608", d: 8, D: 22, B: 7 },
  { size: "6000", d: 10, D: 26, B: 8 },
  { size: "6001", d: 12, D: 28, B: 8 },
  { size: "6002", d: 15, D: 32, B: 9 },
  { size: "6003", d: 17, D: 35, B: 10 },
  { size: "6004", d: 20, D: 42, B: 12 },
  { size: "6005", d: 25, D: 47, B: 12 },
  { size: "6200", d: 10, D: 30, B: 9 },
  { size: "6201", d: 12, D: 32, B: 10 },
  { size: "6202", d: 15, D: 35, B: 11 },
  { size: "6203", d: 17, D: 40, B: 12 },
  { size: "6204", d: 20, D: 47, B: 14 },
  { size: "6205", d: 25, D: 52, B: 15 },
];

export const DOWELS = [2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20];

/** The sizes there are of a kind. */
export function sizesOf(kind: StdKind): string[] {
  switch (kind) {
    case "hexBolt":
    case "hexNut":
      return HEX.map((r) => r.size);
    case "socketScrew":
      return SOCKET.map((r) => r.size);
    case "washer":
      return WASHER.map((r) => r.size);
    case "bearing":
      return BEARING.map((r) => r.size);
    case "dowel":
      return DOWELS.map((d) => `Ø${d}`);
  }
}

/** Whether the kind has a length to choose (screws and dowels). */
export const hasLength = (kind: StdKind) => kind === "hexBolt" || kind === "socketScrew" || kind === "dowel";

export const STD_NAMES: Record<StdKind, string> = { hexBolt: "Hex bolt", socketScrew: "Socket head screw", hexNut: "Hex nut", washer: "Washer", bearing: "Ball bearing", dowel: "Dowel pin" };

/** The part's name as a parts list has it ("Hex bolt M8×30", "Ball bearing 608"). */
export function stdName(kind: StdKind, size: string, length?: number): string {
  return `${STD_NAMES[kind]} ${size}${hasLength(kind) && length ? `×${+length.toFixed(2)}` : ""}`;
}
