// Small rules the windows and boxes share: what the variables' list offers, what Enter presses, how a value typed
// past its limits is taken, and how the grid's locked size is read.
import { evaluate, fmtLen } from "../units";

/** The variables' window (ƒx): every variable of the project, then a new one. (It showed the first eight only.) */
export const variableChoices = (names: string[]): { id: string; label: string; primary?: boolean }[] => [...names.map((n) => ({ id: `v:${n}`, label: n })), { id: "new", label: "New variable", primary: true }];

/** What Enter presses in a window: the button the keyboard is on (Tab to Cancel, Enter), else the main one. */
export function enterPresses<T extends { contains(n: Node | null): boolean }, B extends { click(): void }>(row: T, main: B, at: Element | null): B {
  return at && at !== (main as unknown) && at.tagName === "BUTTON" && row.contains(at) ? (at as unknown as B) : main;
}

/** A value kept within its limits, and the words for it when it had to be changed. */
export function withinLimits(n: number, v: { min?: number; max?: number; kind?: string }, label: string): { n: number; said?: string } {
  const to = Math.min(v.max ?? Infinity, Math.max(v.min ?? -Infinity, n));
  if (Math.abs(to - n) <= 1e-9 * Math.max(1, Math.abs(to))) return { n: to };
  const size = v.kind === "length" ? fmtLen(to) : `${+to.toFixed(4)}${v.kind === "angle" ? "°" : ""}`;
  return { n: to, said: `${label}: ${size} is the ${to < n ? "most" : "least"} it takes` };
}

/** The grid's locked size, in mm: a plain number is mm (2,5 as well as 2.5), else a size with its unit (1 cm). Null: not a size. */
export function lockedStep(text: string): number | null {
  const t = text.trim();
  const v = /^[\d.,]+$/.test(t) ? Number(t.replace(",", ".")) : evaluate(t, "length");
  return v !== null && v > 0 && Number.isFinite(v) ? v : null;
}
