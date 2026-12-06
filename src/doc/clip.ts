// Copy and paste between open projects (tabs): bodies, sketches and components. What is copied is taken out of its
// project whole - a body as its shape (STEP), a sketch as its curves on the plane where it lies now - so it needs
// nothing of the project it came from: pasted into another tab (or the same one) it is a body of its own and a
// sketch of its own. A component (a named group of bodies and sketches, an Items folder marked as one) comes as one
// and is a component again where it is pasted.

import { newId } from "./store";
import type { Feature, ImportFeature, PlaneDef, ProjectDoc, SketchConstraint, SketchEntity, SketchFeature } from "./types";

export interface ClipBody {
  name: string;
  /** The body's shape: a STEP file, in base64. */
  step: string;
  color?: string;
  opacity?: number;
  material?: string;
}

export interface ClipSketch {
  name: string;
  plane: PlaneDef;
  entities: SketchEntity[];
  constraints?: SketchConstraint[];
}

export interface ClipComponent {
  name: string;
  bodies: ClipBody[];
  sketches: ClipSketch[];
}

export interface Clip {
  /** The project it was copied from. */
  from: string;
  bodies: ClipBody[];
  sketches: ClipSketch[];
  components: ClipComponent[];
}

let clip: Clip | null = null;

/** What was copied last (kept while the app is open: every tab pastes it). */
export function clipboard(): Clip | null {
  return clip;
}

export function setClipboard(c: Clip): void {
  clip = c;
}

/** How much a clip holds, said in words ("2 bodies and a sketch"). */
export function clipSize(c: Clip): string {
  const part = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : "");
  return [part(c.components.length, "component", "components"), part(c.bodies.length, "body", "bodies"), part(c.sketches.length, "sketch", "sketches")].filter(Boolean).join(", ");
}

/**
 * A sketch on its own: its curves as they lie now (`entities`, solved), on the plane it is on now; what tied it to
 * its project - a face it is on, a plane it follows, edges and outlines it follows, variables in its dimensions - is
 * left behind (the dimensions keep their sizes as numbers).
 */
export function sketchApart(sk: SketchFeature, plane: PlaneDef, entities: SketchEntity[]): ClipSketch {
  const ids = new Set(entities.map((e) => e.id));
  const ok = (c: SketchConstraint) => (c.curves ?? []).every((id) => ids.has(id)) && (c.pts ?? []).every((p) => ids.has(p.e));
  const constraints = (sk.constraints ?? []).filter(ok).map((c) => {
    const { expr: _e, atExpr: _a, ...rest } = c;
    return rest as SketchConstraint;
  });
  return { name: sk.name, plane: structuredClone(plane), entities: structuredClone(entities), ...(constraints.length ? { constraints: structuredClone(constraints) } : {}) };
}

/** Pasted bodies and sketches: the steps that make them, and the ids they go by (for a component's folder). */
function stepsOf(doc: ProjectDoc, bodies: ClipBody[], sketches: ClipSketch[]): string[] {
  const ids: string[] = [];
  for (const b of bodies) {
    const f: ImportFeature = { id: newId("import"), name: b.name, type: "import", format: "step", fileName: `${b.name}.step`, data: b.step };
    doc.features.push(f as Feature);
    // (A step's first body has the step's id.)
    doc.names = { ...(doc.names ?? {}), [f.id]: b.name };
    if (b.color) doc.colors = { ...(doc.colors ?? {}), [f.id]: b.color };
    if (b.opacity !== undefined) doc.opacity = { ...(doc.opacity ?? {}), [f.id]: b.opacity };
    if (b.material) doc.materials = { ...(doc.materials ?? {}), [f.id]: b.material };
    ids.push(f.id);
  }
  for (const s of sketches) {
    const f: SketchFeature = { id: newId("sketch"), name: s.name, type: "sketch", plane: structuredClone(s.plane), entities: structuredClone(s.entities), ...(s.constraints ? { constraints: structuredClone(s.constraints) } : {}) };
    doc.features.push(f);
    ids.push(f.id);
  }
  return ids;
}

/** The clip put into `doc` (changed in place); a component comes as a component (an Items folder marked as one). */
export function pasteInto(doc: ProjectDoc, c: Clip): string[] {
  const all = stepsOf(doc, c.bodies, c.sketches);
  for (const comp of c.components) {
    const ids = stepsOf(doc, comp.bodies, comp.sketches);
    all.push(...ids);
    doc.folders = [...(doc.folders ?? []), { id: `folder-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, name: comp.name, items: ids, component: true }];
  }
  return all;
}
