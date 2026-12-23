// A master sketch for several components: one sketch, each closed shape of it made a body of its own (extruded), each
// in a component of its own - the parts of an assembly laid out together in one place. The steps all use that sketch:
// change it (a size, a variable), and every component follows; the sketch itself stays outside them, shared.

import type { Feature, ItemFolder, ProjectDoc, RegionRef, SketchFeature } from "./types";
import { arrangement, materialRegions, regionRef } from "../sketch/regions";

export interface FromSketch {
  /** The new steps (one extrude per shape) and the components holding their bodies. */
  features: Feature[];
  folders: ItemFolder[];
}

/**
 * Components from a sketch: one extrude of `distance` per closed shape (biggest first), named `name 1`, `name 2`...;
 * `distances`: a thickness for some of them (by place in that order). `newId` names the steps and folders.
 */
/** The sketch's closed shapes' areas, biggest first (the order its components are made in). */
export function shapeAreas(doc: Pick<ProjectDoc, "features">, sketchId: string): number[] {
  const sk = doc.features.find((f) => f.id === sketchId) as SketchFeature | undefined;
  if (!sk || sk.type !== "sketch") return [];
  return materialRegions(arrangement(sk.entities)).map((r) => Math.abs(r.area)).sort((a, b) => b - a);
}

export function componentsFromSketch(doc: Pick<ProjectDoc, "features">, sketchId: string, opts: { distance: number; name: string; distances?: number[]; newId: (kind: string) => string }): FromSketch {
  const sk = doc.features.find((f) => f.id === sketchId) as SketchFeature | undefined;
  if (!sk || sk.type !== "sketch") throw new Error("no such sketch");
  const regions = materialRegions(arrangement(sk.entities));
  if (!regions.length) throw new Error("the sketch has no closed shape");
  // Biggest first: the base plate is Component 1, the small parts after it.
  const sized = regions.map((r) => ({ ref: regionRef(r), area: Math.abs(r.area) })).sort((a, b) => b.area - a.area);
  const features: Feature[] = [];
  const folders: ItemFolder[] = [];
  sized.forEach((r, i) => {
    const id = opts.newId("extrude");
    const name = `${opts.name} ${i + 1}`;
    features.push({ id, name, type: "extrude", source: { kind: "profile", sketch: sketchId, regions: [r.ref as RegionRef] }, distance: opts.distances?.[i] ?? opts.distance, mode: "new" } as unknown as Feature);
    folders.push({ id: opts.newId("folder"), name, items: [id], component: true });
  });
  return { features, folders };
}
