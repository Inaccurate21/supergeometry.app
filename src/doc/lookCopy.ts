// Copy Look / Paste Look: how one body looks (its colour, how see-through, its material, its look in renders) taken
// up and laid on others in one step - as a painter's pipette and brush.

import type { ProjectDoc, RenderLook } from "./types";
import { inherited } from "./madeFrom";

export interface BodyLook {
  color?: string;
  opacity?: number;
  material?: string;
  render?: RenderLook;
}

/** How `id` looks now (what it has from the body it was made from too). */
export function lookOf(doc: ProjectDoc, id: string): BodyLook {
  const out: BodyLook = {};
  const c = inherited(doc.colors, doc.features, id);
  const o = inherited(doc.opacity, doc.features, id);
  const m = inherited(doc.materials, doc.features, id);
  const r = doc.render?.looks?.[id];
  if (c !== undefined) out.color = c;
  if (o !== undefined) out.opacity = o;
  if (m !== undefined) out.material = m;
  if (r) out.render = { ...r };
  return out;
}

/**
 * `look` laid on each of `ids` in `doc` (changed in place): what the look has is set, what it has not is taken off
 * the body, so it looks as the one copied did - not half its own.
 */
export function pasteLook(doc: ProjectDoc, ids: readonly string[], look: BodyLook): void {
  const colors = { ...(doc.colors ?? {}) };
  const opacity = { ...(doc.opacity ?? {}) };
  const materials = { ...(doc.materials ?? {}) };
  const looks = { ...(doc.render?.looks ?? {}) };
  for (const id of ids) {
    if (look.color !== undefined) colors[id] = look.color;
    else delete colors[id];
    if (look.opacity !== undefined) opacity[id] = look.opacity;
    else delete opacity[id];
    if (look.material !== undefined) materials[id] = look.material;
    else delete materials[id];
    if (look.render) looks[id] = { ...look.render };
    else delete looks[id];
  }
  doc.colors = colors;
  doc.opacity = opacity;
  doc.materials = materials;
  if (doc.render || Object.keys(looks).length) doc.render = { shots: doc.render?.shots ?? [], looks };
}
