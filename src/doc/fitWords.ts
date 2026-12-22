// What the room between two parts comes to once they are printed. A printer that melts plastic lays its lines a
// little wide: holes come out small and pegs big. How much is taken off the room is a rule of thumb for three
// printers, not a measurement of anyone's own - a small test piece says more, and that is said with it.

import type { BodyFits, BodyPair, Fit } from "../kernel/protocol";

/** What printing takes off the room between two parts (mm, both sides together). */
export const PRINTERS = [
  { id: "good", name: "a well set printer", takes: 0.1 },
  { id: "usual", name: "a usual one", takes: 0.2 },
  { id: "rough", name: "a rough one", takes: 0.35 },
] as const;

export type Verdict = "loose" | "snug" | "tight" | "no";

/** How it goes together with this much room left after printing. */
export function verdictOf(clearance: number, takes: number): Verdict {
  const room = clearance - takes;
  if (room >= 0.1 - 1e-9) return "loose";
  if (room >= -0.02 - 1e-9) return "snug";
  if (room >= -0.12 - 1e-9) return "tight";
  return "no";
}

const SAYS: Record<Verdict, string> = { loose: "slides", snug: "goes in snugly", tight: "needs force", no: "does not go in" };

export const verdicts = (f: Fit): Verdict[] => PRINTERS.map((p) => verdictOf(f.clearance, p.takes));

/** "slides on a well set printer and a usual one, goes in snugly on a rough one" */
export function verdictWords(f: Fit): string {
  const v = verdicts(f);
  if (v.every((x) => x === v[0])) return `${SAYS[v[0]]} on any printer`;
  const parts: string[] = [];
  for (let i = 0; i < v.length; ) {
    let k = i;
    while (k + 1 < v.length && v[k + 1] === v[i]) k++;
    parts.push(`${SAYS[v[i]]} on ${PRINTERS.slice(i, k + 1).map((p) => p.name).join(" and ")}`);
    i = k + 1;
  }
  return parts.join(", ");
}

/** Room to leave (mm, both sides together) for a part that slides, and one that holds, on a usual printer. */
export const ROOM = { slide: 0.3, snug: 0.2 };

/** The tightest fit of a pair: the one that decides whether the two go together. */
export const tightest = (p: BodyPair): Fit | null => p.fits[0] ?? null;

/** What two bodies have in common that is worth saying: more than a trace beside the smaller of them. */
export const overlaps = (p: BodyPair, least = 0.01): boolean => p.shared !== null && p.shared > least;

/** Bodies that touch nothing, come near nothing and start above the lowest one: how far above (mm). */
export function floating(f: BodyFits): { id: string; above: number }[] {
  if (f.boxes.length < 2) return [];
  const floor = Math.min(...f.boxes.map((b) => b.box[0][2]));
  const met = new Set(f.pairs.flatMap((p) => [p.a, p.b]));
  // (With pairs left unmeasured it can't be told.)
  if (f.left) return [];
  return f.boxes.filter((b) => !met.has(b.id) && b.box[0][2] > floor + 0.01).map((b) => ({ id: b.id, above: b.box[0][2] - floor }));
}
