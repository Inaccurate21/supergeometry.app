// A load that changes over time, on a linear (static) result: stress and movement go up and down with the force
// (twice the force, twice the stress), so one solve at the force typed gives them at every moment of a profile -
// the peak and when it comes, the least safety factor, how long it is over yield.

/** A profile: moments (s) and the force then (N), from text - "t, N" a line (or "t:N, t:N" on one line). */
export function parseProfile(text: string): [number, number][] {
  const out: [number, number][] = [];
  const pieces = /\n/.test(text.trim()) ? text.split(/\r?\n/) : text.split(/[,;]\s*(?=[-\d.]+\s*:)/);
  for (const raw of pieces) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.includes(":") ? line.split(":") : /[;\t]/.test(line) ? line.split(/[;\t]+/).map((x) => x.replace(",", ".")) : line.split(/[,\s]+/);
    const nums = parts.map((x) => Number(x.trim())).filter((x) => Number.isFinite(x));
    if (nums.length >= 2 && parts.length >= 2 && Number.isFinite(Number(parts[0].trim())) && Number.isFinite(Number(parts[1].trim()))) out.push([nums[0], nums[1]]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

export interface OverTime {
  /** Each moment of the profile: its time, force, the greatest stress (MPa) and the safety factor. */
  points: { t: number; force: number; stress: number; safety: number }[];
  peak: { t: number; stress: number; safety: number };
  /** Seconds the greatest stress is over yield (between the profile's points, as a straight line). */
  overYield: number;
}

/** The result solved at `solvedForce` N (its greatest stress `maxStress` MPa) carried over a profile. */
export function overTime(profile: [number, number][], solvedForce: number, maxStress: number, yieldMPa: number): OverTime | null {
  if (!profile.length || !(solvedForce > 0)) return null;
  const k = maxStress / solvedForce;
  const points = profile.map(([t, f]) => {
    const stress = Math.abs(f) * k;
    return { t, force: f, stress, safety: stress > 0 ? yieldMPa / stress : Infinity };
  });
  const peak = points.reduce((a, b) => (b.stress > a.stress ? b : a));
  let overYield = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dt = b.t - a.t;
    if (!(dt > 0)) continue;
    const ao = a.stress - yieldMPa;
    const bo = b.stress - yieldMPa;
    if (ao >= 0 && bo >= 0) overYield += dt;
    else if (ao > 0 || bo > 0) overYield += (dt * Math.max(ao, bo)) / (Math.abs(ao) + Math.abs(bo));
  }
  return { points, peak: { t: peak.t, stress: peak.stress, safety: peak.safety }, overYield };
}
