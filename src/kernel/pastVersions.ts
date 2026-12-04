// How many of the project's past versions the engine keeps, as built, for Undo and Redo.
//
// A kept version is undone to at once (its steps are there as they were built); one not kept is built again from
// the step that was changed - seconds on a crankshaft, half a minute on a guitar. Four were kept, whatever they
// cost, and one only once the engine's memory had passed 900 MB (which it never gives back: one big moment and it
// was one for the rest of the session). And Undo pressed again and again went back two versions at once at most:
// the version undone to was kept twice over, and each time took the place of one that was still to come.
//
// Now: as many as twenty, while what they hold of the engine's memory together stays well inside the room it has
// left before the page puts a fresh engine in its place (which knows nothing of them), and inside a cap - smaller
// on a phone. What a version holds is worked out from the bodies only it has: their faces and their triangles.
// Never fewer than the four (one past 900 MB) kept before, whatever they hold: on a big project near the fresh
// engine the room had space for one only, and the second Undo took twenty seconds where it had been instant.

import { getOC, type Shape3D } from "replicad";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** The most versions kept, however little they hold. */
export const MOST_VERSIONS = 20;

/**
 * The fewest versions kept, however much they hold, with the engine's memory at `mb`: four while it is at most
 * 900 MB, one past that (as ever).
 */
export function fewestVersions(mb = engineMB()): number {
  return mb <= 900 ? 4 : 1;
}

/**
 * Where the page puts a fresh engine in this one's place (MB of the engine's memory: what it took to build the
 * project from nothing, and 500 more), and the most kept versions may hold (a phone's tab has less to give). Told
 * by the page with each rebuild; not told (the tests): a computer's.
 */
const room = { swapMB: 1200, capMB: 200 };
export function keepVersionsWithin(swapMB: number, capMB: number): void {
  if (Number.isFinite(swapMB) && swapMB > 0) room.swapMB = swapMB;
  if (Number.isFinite(capMB) && capMB >= 0) room.capMB = capMB;
}

/** The engine's memory now (MB). It grows in steps and is never given back. */
export function engineMB(): number {
  return ((getOC() as any)?.wasmMemory?.buffer.byteLength ?? 0) / 2 ** 20;
}

/**
 * What the kept versions may hold together now (MB): half of the room left before the fresh engine (the other half
 * for what the steps themselves take up as they are built, and lose), and no more than the cap.
 */
export function keepBudgetMB(mb = engineMB()): number {
  return Math.max(0, Math.min(room.capMB, (room.swapMB - mb) / 2));
}

/** One explorer for each kernel, pointed at shape after shape (and then at nothing: it would hold on to the last). */
const explorers = new WeakMap<object, { ex: any; nothing: any }>();
/** A body's faces, counted once. */
const counted = new WeakMap<Shape3D, number>();
export function facesOf(shape: Shape3D): number {
  let n = counted.get(shape);
  if (n === undefined) {
    n = 0;
    const oc = getOC() as any;
    let e = explorers.get(oc);
    if (!e) explorers.set(oc, (e = { ex: new oc.TopExp_Explorer(), nothing: new oc.TopoDS_Shape() }));
    const ANY = oc.TopAbs_ShapeEnum.TopAbs_SHAPE;
    try {
      for (e.ex.Init(shape.wrapped, oc.TopAbs_ShapeEnum.TopAbs_FACE, ANY); e.ex.More(); e.ex.Next()) n++;
    } catch (err) {
      // (Not a shape the kernel can go through: counted as none. The engine itself breaking down is said.)
      if (typeof WebAssembly !== "undefined" && err instanceof WebAssembly.RuntimeError) throw err;
    } finally {
      e.ex.Init(e.nothing, ANY, ANY);
    }
    counted.set(shape, n);
  }
  return n;
}

/** A mesh as the engine keeps it (what is drawn of a body): its arrays. */
export interface MeshLike {
  positions: ArrayBufferView;
  normals: ArrayBufferView;
  indices: ArrayBufferView;
  edgePositions: ArrayBufferView;
}

/**
 * Bytes a face of a body holds in the kernel: its surface, its outlines, their edges and corners. (Measured on
 * copies of bodies: a mug's 322 rounded faces about 7.8 kB each, a shoe's freeform ones about 7 kB; flat ones less.)
 */
const FACE_BYTES = 8192;
/**
 * A body's mesh, as the engine keeps it to send again (it takes the triangles off the body itself): its bytes, and
 * as much again for the rest of it and for a surface fine enough to need that many (a spring's three swept faces
 * hold 150 kB in the kernel).
 */
const MESH_TIMES = 2;

/** A step's own model as kept (its maps of bodies, sketches, planes... and what it read): bytes, roughly. */
const STEP_BYTES = 16384;

/** What a body holds of the engine's memory, roughly (bytes). */
export function costOf(shape: Shape3D, mesh: MeshLike | undefined): number {
  const meshBytes = mesh ? mesh.positions.byteLength + mesh.normals.byteLength + mesh.indices.byteLength + mesh.edgePositions.byteLength : 0;
  return facesOf(shape) * FACE_BYTES + meshBytes * MESH_TIMES;
}

/** The steps of a version, as kept: what each put into the model. */
interface Entry {
  delta?: [string, string, unknown, boolean][];
}

/**
 * The versions to keep of `versions` (the last used first): the first ones whose bodies - those only they have,
 * not the project as it is now (`now`) nor a version kept before them - fit in `budgetMB` together, `most` at the
 * most; the first `fewest` are kept whatever they hold (as many Undos at once as ever: never fewer than before
 * there was a budget). Each kept one's cost (MB) with it.
 */
export function keepVersions<E extends Entry>(versions: E[][], now: E[], meshOf: (shape: Shape3D) => MeshLike | undefined, budgetMB = keepBudgetMB(), most = MOST_VERSIONS, fewest = fewestVersions()): { kept: E[][]; costs: number[] } {
  const floor = Math.max(1, fewest);
  const seen = new Set<E>(now);
  const held = new Set<Shape3D>();
  const hold = (e: E, add: (s: Shape3D) => void) => {
    for (const [kind, , v, there] of e.delta ?? []) if (there && kind === "bodies" && v && !held.has(v as Shape3D)) {
      held.add(v as Shape3D);
      add(v as Shape3D);
    }
  };
  for (const e of now) hold(e, () => {});
  const kept: E[][] = [];
  const costs: number[] = [];
  let total = 0;
  for (const v of versions) {
    if (kept.length >= most) break;
    let bytes = 0;
    for (const e of v) {
      if (seen.has(e)) continue;
      seen.add(e);
      bytes += STEP_BYTES;
      hold(e, (s) => (bytes += costOf(s, meshOf(s))));
    }
    const mb = bytes / 2 ** 20;
    if (kept.length >= floor && total + mb > budgetMB) break;
    total += mb;
    kept.push(v);
    costs.push(mb);
  }
  return { kept, costs };
}
