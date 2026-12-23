// More for assemblies (Etap 16): a point's motion drawn as a chart (L84), parts falling under gravity and bouncing
// until they rest (L86), components kept rigid in a motion or left flexible (L87), and what belongs to a component
// (for editing it in place and saving it as a project of its own - L88). Plain numbers here, testable without the view.

import type { ItemFolder } from "../doc/types";
import type { Trace } from "./assembly9";
import type { Joint } from "./joints";

// ------------------------------------------------------------------------------------------------ chart (L84)

export type ChartOf = "speed" | "x" | "y" | "z";

/**
 * A trace's value over time as an SVG chart `w` by `h`: the line, the axes with their ends written, and the
 * largest and smallest values. Text in the SVG stays plain (the caller translates the labels it passes).
 */
export function traceChart(t: Trace, of: ChartOf, w = 320, h = 180, labels = { time: "time (s)", value: of === "speed" ? "mm/s" : "mm" }): { svg: string; lo: number; hi: number } {
  const vals = t.points.map((p, i) => (of === "speed" ? t.speeds[i] : p[of === "x" ? 0 : of === "y" ? 1 : 2]));
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  if (!Number.isFinite(lo)) lo = hi = 0;
  if (hi - lo < 1e-9) ((lo -= 1), (hi += 1));
  const t0 = t.times[0] ?? 0;
  const t1 = t.times[t.times.length - 1] ?? 1;
  const L = 44;
  const R = 8;
  const T = 10;
  const B = 28;
  const X = (s: number) => L + ((s - t0) / Math.max(1e-9, t1 - t0)) * (w - L - R);
  const Y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (h - T - B);
  const pts = vals.map((v, i) => `${X(t.times[i]).toFixed(1)},${Y(v).toFixed(1)}`).join(" ");
  const n = (v: number) => String(Math.round(v * 100) / 100);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" class="motion-chart">` +
    `<line x1="${L}" y1="${h - B}" x2="${w - R}" y2="${h - B}" stroke="currentColor" stroke-opacity="0.4"/>` +
    `<line x1="${L}" y1="${T}" x2="${L}" y2="${h - B}" stroke="currentColor" stroke-opacity="0.4"/>` +
    `<polyline points="${pts}" fill="none" stroke="var(--accent, #3b82f6)" stroke-width="2" stroke-linejoin="round"/>` +
    `<text x="${L - 4}" y="${T + 4}" text-anchor="end" font-size="10" fill="currentColor">${n(hi)}</text>` +
    `<text x="${L - 4}" y="${h - B}" text-anchor="end" font-size="10" fill="currentColor">${n(lo)}</text>` +
    `<text x="${L}" y="${h - B + 14}" font-size="10" fill="currentColor">${n(t0)}</text>` +
    `<text x="${w - R}" y="${h - B + 14}" text-anchor="end" font-size="10" fill="currentColor">${n(t1)}</text>` +
    `<text x="${(L + w - R) / 2}" y="${h - 4}" text-anchor="middle" font-size="10" fill="currentColor">${esc(labels.time)}</text>` +
    `<text x="4" y="${(T + h - B) / 2}" font-size="10" fill="currentColor" transform="rotate(-90 8 ${(T + h - B) / 2})" text-anchor="middle">${esc(labels.value)}</text>` +
    `</svg>`;
  return { svg, lo, hi };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// ------------------------------------------------------------------------------------------------ falling (L86)

export interface FallOptions {
  /** mm/s² (9810: the Earth's). */
  gravity?: number;
  /** How much of its speed a part keeps when it bounces (0: none, it stops; 1: all of it). */
  bounce?: number;
  /** Seconds a step. */
  dt?: number;
  /** Seconds at most. */
  most?: number;
  /** Below this speed (mm/s) a bounce ends it: it rests. */
  rest?: number;
}

/**
 * A part falling straight down from rest under gravity, bouncing on what stops it (`hits(d)`: true where, dropped
 * d mm, it is in something) or on the floor `room` below it, until it rests. Frames: how far down it is at each step
 * (seconds 0, dt, 2dt...); the last frame is where it rests.
 */
export function fall(hits: (d: number) => boolean, room: number, o: FallOptions = {}): { frames: number[]; rest: number; bounces: number; time: number } {
  const g = o.gravity ?? 9810;
  const e = Math.max(0, Math.min(0.95, o.bounce ?? 0.4));
  const dt = o.dt ?? 1 / 120;
  const most = o.most ?? 6;
  const restSpeed = o.rest ?? 20;
  const stops = (d: number) => d > room + 1e-9 || hits(d);
  let d = 0;
  let v = 0;
  let bounces = 0;
  const frames = [0];
  if (stops(1e-6) && !(room > 1e-6)) return { frames, rest: 0, bounces, time: 0 };
  for (let t = dt; t <= most + 1e-9; t += dt) {
    v += g * dt;
    let next = d + v * dt;
    if (v > 0 && stops(next)) {
      // Where it touches: halved down between free and stopped.
      let lo = d;
      let hi = next;
      for (let k = 0; k < 30 && hi - lo > 1e-4; k++) {
        const mid = (lo + hi) / 2;
        if (stops(mid)) hi = mid;
        else lo = mid;
      }
      next = lo;
      if (v * e < restSpeed) {
        frames.push(next);
        return { frames, rest: next, bounces, time: t };
      }
      v = -v * e;
      bounces++;
    } else if (v < 0 && next < 0) {
      // (Bounced back up past where it started: it can't, it came from there.)
      next = 0;
      v = 0;
    }
    d = next;
    frames.push(d);
  }
  return { frames, rest: d, bounces, time: most };
}

// ------------------------------------------------------------------------------------------------ components (L87, L88)

/** Every body or step id a component holds, its subfolders' too. */
export function componentItems(folders: readonly ItemFolder[], id: string): string[] {
  const me = folders.find((f) => f.id === id);
  if (!me) return [];
  return [...me.items, ...folders.filter((f) => f.parent === id).flatMap((f) => componentItems(folders, f.id))];
}

/** The bodies of `bodies` a component holds (a step's id stands for its bodies, `step` and `step:n`). */
export function componentBodies(folders: readonly ItemFolder[], id: string, bodies: readonly string[]): string[] {
  const items = new Set(componentItems(folders, id));
  return bodies.filter((b) => items.has(b) || items.has(b.split(":")[0]));
}

/**
 * A rigid component in a motion: its joints inside it locked where they were when it was made rigid (`held`) and its other
 * bodies held to its first, so it moves as one piece. Flexible (the default): its own joints move as ever.
 */
export function rigidComponents(folders: readonly ItemFolder[] | undefined, joints: readonly Joint[], bodies: readonly string[]): { locked: Map<string, number>; extra: Joint[] } {
  const locked = new Map<string, number>();
  const extra: Joint[] = [];
  for (const f of folders ?? []) {
    if (!f.component || !f.rigid) continue;
    const mine = componentBodies(folders!, f.id, bodies);
    if (mine.length < 2) continue;
    const set = new Set(mine);
    const inner = joints.filter((j) => set.has(j.a) && set.has(j.b));
    for (const j of inner) locked.set(j.id, f.held?.[j.id] ?? 0);
    // Bodies joined to each other inside it: one piece each; those pieces held to the first body.
    const parent = new Map(mine.map((b) => [b, b]));
    const root = (b: string): string => (parent.get(b) === b ? b : root(parent.get(b)!));
    for (const j of inner) parent.set(root(j.b), root(j.a));
    const first = mine[0];
    const done = new Set([root(first)]);
    for (const b of mine) {
      const r = root(b);
      if (done.has(r)) continue;
      done.add(r);
      extra.push({ id: `${f.id}:rigid:${b}`, name: f.name, type: "fixed", a: first, b, origin: [0, 0, 0], axis: [0, 0, 1] });
    }
  }
  return { locked, extra };
}
