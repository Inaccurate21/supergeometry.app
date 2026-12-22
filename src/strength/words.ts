// The strength estimate in words: what it is made of, how near the most loaded spot is to what that takes, and what to
// do about it. Never "it holds": the sum knows nothing of screws, knocks, heat, or a print that came out badly.

import type { StrengthResult } from "./solve";

/**
 * What printed plastics take, rounded down from what their makers give: stiffness, along the layers, and across them
 * (MPa). `stays`: how much of it is left for a load that is never taken off.
 */
export const PLASTICS = [
  { id: "pla", name: "PLA", young: 2800, along: 40, across: 22, stays: 0.3 },
  { id: "petg", name: "PETG", young: 1800, along: 36, across: 20, stays: 0.35 },
  { id: "abs", name: "ABS / ASA", young: 1900, along: 32, across: 16, stays: 0.4 },
  { id: "nylon", name: "Nylon", young: 1200, along: 38, across: 24, stays: 0.3 },
  { id: "pc", name: "Polycarbonate", young: 2100, along: 50, across: 28, stays: 0.45 },
] as const;
export type PlasticId = (typeof PLASTICS)[number]["id"];
export const plasticOf = (id: string) => PLASTICS.find((p) => p.id === id) ?? PLASTICS[0];

export interface Said {
  /** The most loaded spot, as part of what the material takes there (1: all of it). */
  used: number;
  /** Between the layers is where it gives first. */
  layers: boolean;
  level: "low" | "near" | "over";
  lines: string[];
}

const percent = (x: number) => (x < 0.01 ? "under 1%" : `${Math.round(x * 100)}%`);

export function strengthWords(r: Pick<StrengthResult, "most">, plastic: string, stays: boolean, len: (mm: number) => string): Said {
  const m = plasticOf(plastic);
  const left = stays ? m.stays : 1;
  const along = r.most.stress / (m.along * left);
  const across = r.most.layers / (m.across * left);
  const used = Math.max(along, across);
  const layers = across > along;
  const level = used < 0.35 ? "low" : used < 0.8 ? "near" : "over";
  const lines = [
    `Estimate: it bends ${len(r.most.moved)} at the most.`,
    `The most loaded spot is at ${percent(used)} of what ${m.name} takes${stays ? " for a load that stays" : ""}.`,
  ];
  if (level === "over") lines.push("Expect it to give: make it thicker there, round the inside corner, or shorten the arm.");
  else if (level === "near") lines.push("That is near: print one and try it with more than the load it is for.");
  else lines.push("That leaves room, if it prints well.");
  if (layers && level !== "low") lines.push("It would come apart between its layers: print it another way up.");
  lines.push("Knocks, heat, screws and a bad print are not in it. Don't go by it where someone could get hurt.");
  return { used, layers, level, lines };
}

/** How red each point is: its load as part of what the material takes there (0 to 1). */
export function strengthColors(r: Pick<StrengthResult, "stress" | "layers">, plastic: string, stays: boolean): Float32Array {
  const m = plasticOf(plastic);
  const left = stays ? m.stays : 1;
  return Float32Array.from(r.stress, (s, i) => Math.min(1, Math.max(s / (m.along * left), r.layers[i] / (m.across * left))));
}

export type Way = "in" | "out" | "down" | "up" | "right" | "left" | "back" | "front";
export const WAYS: { id: Way; label: string }[] = [
  { id: "down", label: "Down" },
  { id: "in", label: "Into the face" },
  { id: "out", label: "Out of the face" },
  { id: "up", label: "Up" },
  { id: "right", label: "Right" },
  { id: "left", label: "Left" },
  { id: "front", label: "To the front" },
  { id: "back", label: "To the back" },
];
const AXIS: Partial<Record<Way, [number, number, number]>> = { down: [0, 0, -1], up: [0, 0, 1], right: [1, 0, 0], left: [-1, 0, 0], front: [0, -1, 0], back: [0, 1, 0] };
/** Which way the load goes, for a face that looks `n`. */
export function wayOf(way: Way, n: readonly number[]): [number, number, number] {
  const a = AXIS[way];
  if (a) return a;
  const s = way === "in" ? -1 : 1;
  return [s * n[0], s * n[1], s * n[2]];
}
/** Newtons in a kilogram's weight. */
export const NEWTONS = 9.81;
