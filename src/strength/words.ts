// The strength estimate in words: what it is made of, how near the most loaded spot is to what that takes, and what to
// do about it. Never "it holds": the sum knows nothing of screws, knocks, heat, or a print that came out badly.

import type { StrengthResult } from "./solve";
import { PLASTICS, PRINTED, type Stuff } from "./stuff";
import { tr } from "../i18n";

export { PLASTICS };
/** What it is made of: a printed plastic by its id, or a material as it is. */
const madeOf = (x: string | Stuff): Stuff => (typeof x !== "string" ? x : { ...(PLASTICS.find((p) => p.id === x) ?? PLASTICS[0]), group: PRINTED, nu: 0.35, printed: true });

export interface Said {
  /** The most loaded spot, as part of what the material takes there (1: all of it). */
  used: number;
  /** Between the layers is where it gives first. */
  layers: boolean;
  level: "low" | "near" | "over";
  lines: string[];
}

const percent = (x: number) => (x < 0.01 ? "under 1%" : `${Math.round(x * 100)}%`);

export function strengthWords(r: Pick<StrengthResult, "most">, of: string | Stuff, stays: boolean, len: (mm: number) => string, blow = false): Said {
  const m = madeOf(of);
  const left = stays ? m.stays : 1;
  const along = r.most.stress / (m.along * left);
  const across = r.most.layers / (m.across * left);
  const used = Math.max(along, across);
  const layers = !!m.printed && across > along;
  const level = used < 0.35 ? "low" : used < 0.8 ? "near" : "over";
  const lines = [
    `Estimate: it bends ${len(r.most.moved)} at the most.`,
    `The most loaded spot is at ${percent(used)} of what ${tr(m.name)} takes${stays ? " for a load that stays" : ""}.`,
  ];
  if (level === "over") lines.push("Expect it to give: make it thicker there, round the inside corner, or shorten the arm.");
  else if (level === "near") lines.push(m.printed ? "That is near: print one and try it with more than the load it is for." : "That is near, with little to spare: make it thicker, or of something stronger.");
  else lines.push(m.printed ? "That leaves room, if it prints well." : "That leaves room.");
  if (m.brittle) lines.push("This breaks without bending first, with no warning: keep under a third.");
  if (m.wood) lines.push("Wood is taken along its grain. Across the grain it takes about a twentieth: run the grain along the part.");
  if (layers && level !== "low") lines.push("It would come apart between its layers: print it another way up.");
  if (blow) lines.push("Only this blow is in it: not blows again and again, heat, screws, welds or a bad print. Don't go by it where someone could get hurt.");
  else lines.push(m.printed ? "Knocks, heat, screws and a bad print are not in it. Don't go by it where someone could get hurt." : "Knocks, heat, screws, welds and wear are not in it. Don't go by it where someone could get hurt.");
  return { used, layers, level, lines };
}

/** How red each point is: its load as part of what the material takes there (0 to 1). */
export function strengthColors(r: Pick<StrengthResult, "stress" | "layers">, of: string | Stuff, stays: boolean): Float32Array {
  const m = madeOf(of);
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
