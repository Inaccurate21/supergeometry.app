// Motion: the parts of an assembly moved through key poses over time. Each key is the joints' values at a moment
// (seconds); between two keys every value goes evenly from the one to the other. Played back, recorded as a video,
// or stepped through to find where parts first run into each other.

export interface MotionKey {
  /** Seconds from the start. */
  at: number;
  /** Each joint's values (as the assembly keeps them: id, id:2, id:3). Missing: 0, as modelled. */
  values: Record<string, number>;
  /** How the move to this key goes: evenly (missing), easing out of the last and into this one, or the last pose
   *  held and then this one at once. */
  ease?: "smooth" | "hold";
}

/** How far along a move is at `k` (0-1) for that way of moving. */
export function eased(k: number, ease: MotionKey["ease"]): number {
  const x = Math.max(0, Math.min(1, k));
  if (ease === "hold") return x < 1 ? 0 : 1;
  if (ease === "smooth") return x * x * (3 - 2 * x);
  return x;
}

/** The moment shown after `elapsed` seconds of play, `speed` times as fast: once, round and round, or there and back. */
export function playTime(elapsed: number, end: number, speed: number, mode: "once" | "loop" | "bounce"): { t: number; over: boolean } {
  if (!(end > 0)) return { t: 0, over: true };
  const e = Math.max(0, elapsed * speed);
  if (mode === "once") return { t: Math.min(end, e), over: e >= end };
  if (mode === "loop") return { t: e % end, over: false };
  const c = e % (2 * end);
  return { t: c <= end ? c : 2 * end - c, over: false };
}

/** Every joint's value at each moment, `fps` a second, as CSV (seconds, then a column per joint value). */
export function motionCsv(keys: MotionKey[], fps: number, names: (id: string) => string = (id) => id): string {
  const s = sorted(keys);
  const ids = [...new Set(s.flatMap((k) => Object.keys(k.values)))].sort();
  const end = duration(s);
  const n = Math.max(1, Math.round(end * fps));
  const rows = [["time (s)", ...ids.map(names)].join(",")];
  for (let i = 0; i <= n; i++) {
    const t = (end * i) / n;
    const v = valuesAt(s, t);
    rows.push([+t.toFixed(4), ...ids.map((id) => +(v[id] ?? 0).toFixed(6))].join(","));
  }
  return rows.join("\n") + "\n";
}

/** The keys in time order (two at one moment: the later one added wins). */
export function sorted(keys: MotionKey[]): MotionKey[] {
  const out: MotionKey[] = [];
  for (const k of keys) {
    if (!Number.isFinite(k.at)) continue;
    const i = out.findIndex((x) => Math.abs(x.at - k.at) < 1e-9);
    if (i >= 0) out[i] = k;
    else out.push(k);
  }
  return out.sort((a, b) => a.at - b.at);
}

/** How long the motion runs (the last key's moment). */
export function duration(keys: MotionKey[]): number {
  const s = sorted(keys);
  return s.length ? Math.max(0, s[s.length - 1].at) : 0;
}

/** The values at a moment: before the first key its values, after the last its values, between two evenly. */
export function valuesAt(keys: MotionKey[], t: number): Record<string, number> {
  const s = sorted(keys);
  if (!s.length) return {};
  if (t <= s[0].at) return { ...s[0].values };
  if (t >= s[s.length - 1].at) return { ...s[s.length - 1].values };
  let i = 0;
  while (i + 1 < s.length && s[i + 1].at < t) i++;
  const a = s[i];
  const b = s[i + 1];
  const k = eased(b.at > a.at ? (t - a.at) / (b.at - a.at) : 1, b.ease);
  const out: Record<string, number> = {};
  for (const id of new Set([...Object.keys(a.values), ...Object.keys(b.values)])) {
    const v = (a.values[id] ?? 0) + ((b.values[id] ?? 0) - (a.values[id] ?? 0)) * k;
    if (Math.abs(v) > 1e-12) out[id] = v;
  }
  return out;
}

/** The moment for a new key: 2 s after the last (the first at 0). */
export function nextAt(keys: MotionKey[]): number {
  return keys.length ? duration(keys) + 2 : 0;
}

/**
 * The first moment, stepping `fps` times a second, at which `hits` says parts run into each other - and which -
 * (null: none all the way). Parts already in each other at the start are left out (`hits` is told the first pose).
 */
export function firstContact<T>(keys: MotionKey[], fps: number, hits: (values: Record<string, number>, first: boolean) => T | null): { at: number; what: T } | null {
  const end = duration(keys);
  const n = Math.max(1, Math.ceil(end * fps));
  hits(valuesAt(keys, 0), true);
  for (let i = 1; i <= n; i++) {
    const t = (end * i) / n;
    const what = hits(valuesAt(keys, t), false);
    if (what !== null) return { at: t, what };
  }
  return null;
}
