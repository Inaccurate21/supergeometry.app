// A variable as a slider: which ones can be dragged, how far, and in what steps.

import type { Variable } from "../doc/types";

export interface Slide {
  name: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** The variable's text for a value: its unit stays. */
  text(v: number): string;
}

/** A variable that is a plain number, with or without its unit ("6", "6 mm", "30 deg"): from half of it to twice. Null: a formula. */
export function slideOf(v: Variable): Slide | null {
  const m = /^\s*(-?\d*[.,]?\d+)\s*([a-zA-Z°"']*)\s*$/.exec(v.expr);
  if (!m) return null;
  const value = Number(m[1].replace(",", "."));
  if (!Number.isFinite(value)) return null;
  const unit = m[2];
  const a = Math.abs(value);
  // (A whole number stays one: six holes, not 6.3.)
  const whole = Number.isInteger(value) && !unit && a <= 60;
  const [min, max] = value === 0 ? [-10, 10] : whole && a < 8 ? [value > 0 ? 1 : value - 8, value > 0 ? value + 8 : -1] : value > 0 ? [value / 2, value * 2] : [value * 2, value / 2];
  const raw = (max - min) / 100;
  const ten = 10 ** Math.floor(Math.log10(raw));
  const step = whole ? 1 : raw / ten < 1.5 ? ten : raw / ten < 3.5 ? 2 * ten : raw / ten < 7.5 ? 5 * ten : 10 * ten;
  const digits = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  const round = (x: number) => Number((Math.round(x / step) * step).toFixed(digits));
  return { name: v.name, value, min: whole ? min : round(min), max: whole ? max : round(max), step, text: (x) => `${round(x)}${unit ? ` ${unit}` : ""}` };
}
