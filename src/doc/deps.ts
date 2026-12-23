import type { Feature } from "./types";

/** What a step uses (earlier steps) and what uses it (later steps). */
export interface StepDeps {
  uses: string[];
  usedBy: string[];
}

/** Fields that name the step itself or say how it was made, not what it works on. */
const OWN = new Set(["id", "name", "type", "log", "note", "notes", "suppressed", "rolledBack"]);

/** Every string in a step's fields (deep), but its own id, name and log. */
function strings(v: unknown, out: string[], top = true): void {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) for (const x of v) strings(x, out, false);
  else if (v && typeof v === "object")
    for (const [k, x] of Object.entries(v)) {
      if (top && OWN.has(k)) continue;
      strings(x, out, false);
    }
}

/**
 * Each step's parents and children in the timeline. A step uses an earlier one when it names it - its sketch, a
 * plane or axis, a body it made (`id`, `id:2`, `id#face`...) - and, for a body, the last earlier step that worked on
 * that same body too (the body as it was when this step came: a second fillet on a box uses the first fillet).
 */
export function featureDeps(features: readonly Feature[]): Map<string, StepDeps> {
  const index = new Map(features.map((f, i) => [f.id, i]));
  const out = new Map<string, StepDeps>(features.map((f) => [f.id, { uses: [], usedBy: [] }]));
  /** Last step so far that named each body (or made it). */
  const lastOn = new Map<string, string>();
  const owner = (s: string): string | null => {
    if (index.has(s)) return s;
    const m = /^([^:#|]+)[:#|]/.exec(s);
    return m && index.has(m[1]) ? m[1] : null;
  };
  features.forEach((f, i) => {
    const found: string[] = [];
    strings(f, found);
    const uses = new Set<string>();
    const bodies = new Set<string>();
    for (const s of found) {
      const o = owner(s);
      if (!o || o === f.id || index.get(o)! >= i) continue;
      uses.add(o);
      // (A body: the id as named, `id` or `id:2`, without a face or edge after #.)
      bodies.add(s.split("#")[0]);
    }
    for (const b of bodies) {
      const last = lastOn.get(b);
      if (last && last !== f.id) uses.add(last);
      lastOn.set(b, f.id);
    }
    lastOn.set(f.id, f.id);
    const sorted = [...uses].sort((a, b) => index.get(a)! - index.get(b)!);
    out.get(f.id)!.uses = sorted;
    for (const u of sorted) out.get(u)!.usedBy.push(f.id);
  });
  return out;
}

/** Everything after a step that rests on it, directly or through others (what a change to it can move). */
export function dependents(deps: Map<string, StepDeps>, id: string): string[] {
  const seen = new Set<string>();
  const walk = (x: string) => {
    for (const c of deps.get(x)?.usedBy ?? [])
      if (!seen.has(c)) {
        seen.add(c);
        walk(c);
      }
  };
  walk(id);
  return [...seen];
}
