// Split pieces and mirror or pattern copies look like the body they came from: its colour, see-through, material,
// and a name made from its own name. What a piece or a copy was given itself stays its own.

import type { Feature, ProjectDoc } from "./types";

/**
 * The body a split piece (after the first) or a mirror or pattern copy was made from, and its number among them (the
 * body itself is 1). Null for any other body.
 */
export function madeFrom(features: readonly Feature[], id: string): { from: string; n: number } | null {
  const parts = id.split(":");
  const f = features.find((x) => x.id === parts[0]);
  if (!f) return null;
  if (f.type === "split") {
    // (The second piece is the step's own id, the third `<step>:2`, and so on.)
    if (parts.length === 1) return { from: f.body, n: 2 };
    const k = Number(parts[1]);
    return parts.length === 2 && Number.isInteger(k) && k >= 2 ? { from: f.body, n: k + 1 } : null;
  }
  if (f.type === "transform" && !f.hole && !f.steps?.length && (f.op.kind === "mirror" || f.op.kind === "linear" || f.op.kind === "circular")) {
    // (`<step>:<body>:<k>`: the body's id may have colons of its own.)
    if (parts.length < 3 || (f.op.kind === "mirror" && !f.copy)) return null;
    const k = Number(parts[parts.length - 1]);
    return Number.isInteger(k) && k >= 0 ? { from: parts.slice(1, -1).join(":"), n: k + 2 } : null;
  }
  return null;
}

/** A body's own value in a table of the project, else the one of the body it was made from (and so on back). */
export function inherited<T>(map: Record<string, T> | undefined, features: readonly Feature[], id: string): T | undefined {
  let at = id;
  for (let k = 0; k < 50; k++) {
    if (map && Object.prototype.hasOwnProperty.call(map, at)) return map[at];
    const up = madeFrom(features, at);
    if (!up) return undefined;
    at = up.from;
  }
  return undefined;
}

/**
 * A body's own value taken away (back to grey, solid, no material): where it would then show the value of the body it
 * was made from, the plain one is written as its own. (A copy of a red body stayed red, and one of a faded body stayed
 * faded, whatever was tapped.)
 */
export function takeOwn<T>(map: Record<string, T>, features: readonly Feature[], id: string, plain: T): void {
  delete map[id];
  const from = inherited(map, features, id);
  if (from !== undefined && from !== plain) map[id] = plain;
}

/** A table with each of these bodies' value filled in from the body it was made from, where it has none of its own. */
export function inheritedAll<T>(map: Record<string, T> | undefined, features: readonly Feature[], ids: readonly string[]): Record<string, T> {
  const out: Record<string, T> = { ...(map ?? {}) };
  for (const id of ids) {
    if (Object.prototype.hasOwnProperty.call(out, id)) continue;
    const v = inherited(map, features, id);
    if (v !== undefined) out[id] = v;
  }
  return out;
}

/**
 * The name a piece or copy takes from a body it was made from that was given a name: "Lid 2", "Lid 3"... Undefined
 * where it was given one of its own, or none of those it came from was.
 */
export function inheritedName(names: Record<string, string> | undefined, features: readonly Feature[], id: string, depth = 0): string | undefined {
  if (!names || Object.prototype.hasOwnProperty.call(names, id) || depth > 50) return undefined;
  const up = madeFrom(features, id);
  if (!up) return undefined;
  const base = names[up.from] ?? inheritedName(names, features, up.from, depth + 1);
  return base === undefined ? undefined : `${base} ${up.n}`;
}

/** A body's colour, see-through and material as shown: its own, else those of the body it was made from. */
export function colorOf(doc: ProjectDoc, id: string): string | undefined {
  return inherited(doc.colors, doc.features, id);
}
export function opacityOf(doc: ProjectDoc, id: string): number | undefined {
  return inherited(doc.opacity, doc.features, id);
}

/**
 * The project with what its pieces and copies take from their bodies written in as their own (for when the steps
 * that made them go: Merge history, a freeform copy made a body of its own).
 */
export function writeInherited(d: ProjectDoc, ids: readonly string[]): void {
  const f = d.features;
  if (d.colors) d.colors = inheritedAll(d.colors, f, ids);
  if (d.opacity) d.opacity = inheritedAll(d.opacity, f, ids);
  if (d.materials) d.materials = inheritedAll(d.materials, f, ids);
  const names = { ...d.names };
  for (const id of ids) {
    const n = inheritedName(d.names, f, id);
    if (n !== undefined) names[id] = n;
  }
  d.names = names;
}
