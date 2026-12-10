// A tolerance stack-up: a chain of sizes, each adding or taking away, each with its limits - what the gap at the end
// can come out as. Worst case (every part at its limit at once) and statistical (root of the sum of squares: the
// parts' errors are independent and rarely all at the end at once), and how much each link adds to it.
import { zone } from "./iso286";

export interface Link {
  name: string;
  /** +1 adds to the gap, -1 takes from it. */
  sign: 1 | -1;
  nominal: number;
  /** Deviations from the nominal, mm (upper ≥ lower). */
  upper: number;
  lower: number;
}

/**
 * A link written as on a drawing: "25 ±0.1", "-10 +0.05/-0.02", "20 H7", "-20 g6", "15.5 0/-0.1", "40 +0.2 -0.1".
 * A leading - takes it away. Null for what is not one.
 */
export function parseLink(text: string, name = ""): Link | null {
  const t = text.trim().replace(/,/g, ".").replace(/\s+/g, " ");
  const m = /^([+\-−])?\s*(\d+(?:\.\d+)?)\s*(.*)$/.exec(t);
  if (!m) return null;
  const sign: 1 | -1 = m[1] === "-" || m[1] === "−" ? -1 : 1;
  const nominal = Number(m[2]);
  const rest = m[3].trim();
  const num = (s: string) => Number(s.replace("−", "-"));
  let upper = 0, lower = 0;
  if (!rest) upper = lower = 0;
  else if (/^(±|\+\/-|\+-)\s*\d/.test(rest)) {
    upper = num(rest.replace(/^(±|\+\/-|\+-)\s*/, ""));
    lower = -upper;
  } else if (/^[A-Za-z]/.test(rest)) {
    const z = zone(nominal, rest);
    if (!z) return null;
    (upper = z.upper), (lower = z.lower);
  } else {
    const d = /^([+\-−]?\d*\.?\d+)\s*(?:\/|\s)\s*([+\-−]?\d*\.?\d+)$/.exec(rest);
    if (!d) return null;
    const a = num(d[1]), b = num(d[2]);
    (upper = Math.max(a, b)), (lower = Math.min(a, b));
  }
  if (![nominal, upper, lower].every(Number.isFinite)) return null;
  return { name, sign, nominal, upper, lower };
}

export interface StackResult {
  nominal: number;
  /** Worst case: the gap's smallest and largest. */
  min: number;
  max: number;
  /** Statistical: the mean and ± (root of the sum of squares of each link's half range). */
  mean: number;
  rss: number;
  /** Each link's share of the worst case's range, and of the statistical one (0 to 1). */
  share: { worst: number; rss: number }[];
}

export function stackUp(links: Link[]): StackResult {
  let nominal = 0, min = 0, max = 0, mean = 0, sq = 0, width = 0;
  for (const l of links) {
    nominal += l.sign * l.nominal;
    const hi = l.nominal + l.upper, lo = l.nominal + l.lower;
    // (A link that takes away makes the gap largest at its own smallest.)
    max += l.sign > 0 ? hi : -lo;
    min += l.sign > 0 ? lo : -hi;
    mean += l.sign * (l.nominal + (l.upper + l.lower) / 2);
    const half = (l.upper - l.lower) / 2;
    sq += half * half;
    width += half;
  }
  const share = links.map((l) => {
    const half = (l.upper - l.lower) / 2;
    return { worst: width > 0 ? half / width : 0, rss: sq > 0 ? (half * half) / sq : 0 };
  });
  return { nominal, min, max, mean, rss: Math.sqrt(sq), share };
}
