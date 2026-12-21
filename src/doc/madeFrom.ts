// Split pieces and mirror or pattern copies look like the body they came from: its colour, see-through, material,
// and a name made from its own name. What a piece or a copy was given itself stays its own.

import { genOf, type Feature, type ProjectDoc } from "./types";

/**
 * The body a split piece (after the first) or a mirror or pattern copy was made from, and its number among them (the
 * body itself is 1). Null for any other body.
 */
export function madeFrom(features: readonly Feature[], id: string): { from: string; n: number } | null {
  const parts = id.split(":");
  const f = features.find((x) => x.id === parts[0]);
  if (!f) return null;
  // (The pieces and copies of a step made before this was so look as they did: their own, or plain.)
  if (genOf(f) < 1) return null;
  // A piece a step left standing apart from its body (`<step>:<body>:p<k>`): made from that body.
  const piece = parts.length >= 3 ? /^p(\d+)$/.exec(parts[parts.length - 1]) : null;
  if (piece) return { from: parts.slice(1, -1).join(":"), n: Number(piece[1]) };
  if (f.type === "split") {
    // (The second piece is the step's own id, the third `<step>:2`, and so on.)
    if (parts.length === 1) return { from: f.body, n: 2 };
    const k = Number(parts[1]);
    return parts.length === 2 && Number.isInteger(k) && k >= 2 ? { from: f.body, n: k + 1 } : null;
  }
  // A Subtract or Intersect that kept the body it changed: its result is a new body, made from that one. (It came out
  // grey, solid and "Body 4" beside a red "Lid" it was cut from.)
  if (f.type === "boolean" && f.keepTarget && f.op !== "union" && genOf(f) >= 2) return parts.length === 1 ? { from: f.target, n: 2 } : null;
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

/**
 * The names these bodies' pieces and copies take (see inheritedName), none the same as another body's. A split piece
 * and a pattern copy of one body were both "Lid 2". Where two would be the same, or one is the name of another body,
 * the first in this order keeps it and the others take the next number free ("Lid 4"). Names a person gave, and taken
 * names that clash with nothing, stay as they are. `others`: the names the other bodies show (the engine's "Body 3").
 */
export function inheritedNames(names: Record<string, string> | undefined, features: readonly Feature[], ids: readonly string[], others: readonly string[] = []): Record<string, string> {
  const out: Record<string, string> = {};
  if (!names) return out;
  const raw = new Map<string, { from: string; n: number; depth: number }>();
  for (const id of ids) {
    if (Object.prototype.hasOwnProperty.call(names, id)) continue;
    let depth = 0;
    for (let at = id; depth <= 50; depth++) {
      const up = madeFrom(features, at);
      if (!up) break;
      if (Object.prototype.hasOwnProperty.call(names, up.from)) {
        raw.set(id, { ...madeFrom(features, id)!, depth });
        break;
      }
      at = up.from;
    }
  }
  const taken = new Set<string>(others);
  for (const id of ids) if (Object.prototype.hasOwnProperty.call(names, id)) taken.add(names[id]);
  const nameOf = (id: string): string | undefined => names[id] ?? out[id] ?? inheritedName(names, features, id);
  // (Nearest first: a copy of a piece is named from that piece's final name.)
  const order = [...raw.keys()].sort((a, b) => raw.get(a)!.depth - raw.get(b)!.depth);
  for (let depth = 0, i = 0; i < order.length; depth++) {
    const level: string[] = [];
    while (i < order.length && raw.get(order[i])!.depth === depth) level.push(order[i++]);
    const want = new Map(level.map((id) => [id, `${nameOf(raw.get(id)!.from)} ${raw.get(id)!.n}`]));
    const all = new Set(want.values());
    for (const id of ids) {
      if (!want.has(id)) continue;
      const w = want.get(id)!;
      if (!taken.has(w)) {
        out[id] = w;
        taken.add(w);
        continue;
      }
      const base = nameOf(raw.get(id)!.from);
      let n = raw.get(id)!.n + 1;
      while (taken.has(`${base} ${n}`) || all.has(`${base} ${n}`)) n++;
      out[id] = `${base} ${n}`;
      taken.add(out[id]);
    }
  }
  return out;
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
 * that made them go: Merge history, a freeform copy made a body of its own). `others`: the names the other bodies
 * show, none of which a name written here may be.
 */
export function writeInherited(d: ProjectDoc, ids: readonly string[], others: readonly string[] = []): void {
  const f = d.features;
  if (d.colors) d.colors = inheritedAll(d.colors, f, ids);
  if (d.opacity) d.opacity = inheritedAll(d.opacity, f, ids);
  if (d.materials) d.materials = inheritedAll(d.materials, f, ids);
  d.names = { ...d.names, ...inheritedNames(d.names, f, ids, others) };
}
