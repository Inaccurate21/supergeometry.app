// Faces' own looks (ProjectDoc.faceLooks): found and changed by the face they were given to.

import type { FaceLook, FaceRef } from "./types";

export const sameFace = (a: FaceRef, b: FaceRef) => a.body === b.body && Math.hypot(a.center[0] - b.center[0], a.center[1] - b.center[1], a.center[2] - b.center[2]) < 1e-6 && a.normal[0] * b.normal[0] + a.normal[1] * b.normal[1] + a.normal[2] * b.normal[2] > 0.999;

/** The look given to a face (by where it is and which way it faces). */
export function lookOf(looks: readonly FaceLook[] | undefined, ref: FaceRef): FaceLook | undefined {
  return looks?.find((l) => sameFace(l.face, ref));
}

/** The looks with these faces' changed (`change` returns the new look, or null to take it off). */
export function withLooks(looks: readonly FaceLook[] | undefined, refs: readonly FaceRef[], change: (was: FaceLook | undefined, ref: FaceRef) => FaceLook | null): FaceLook[] | undefined {
  const out = (looks ?? []).filter((l) => !refs.some((r) => sameFace(l.face, r)));
  for (const r of refs) {
    const made = change(lookOf(looks, r), r);
    if (made && (made.color || made.decal)) out.push(made);
  }
  return out.length ? out : undefined;
}
