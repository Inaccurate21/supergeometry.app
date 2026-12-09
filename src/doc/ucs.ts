// The coordinate system in use (a UCS step: ProjectDoc.activeUcs): its origin and its three directions, square to
// each other, X along its own X laid square to its Z.

import type { ProjectDoc, UcsFeature, Vec3 } from "./types";

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** A UCS's frame (null: no direction to it). */
export function ucsFrame(f: Pick<UcsFeature, "origin" | "xDir" | "normal">): { origin: Vec3; x: Vec3; y: Vec3; z: Vec3 } | null {
  if (!(Math.hypot(...f.normal) > 1e-9)) return null;
  const z = unit(f.normal);
  const k = dot(f.xDir, z);
  const x0: Vec3 = [f.xDir[0] - z[0] * k, f.xDir[1] - z[1] * k, f.xDir[2] - z[2] * k];
  if (!(Math.hypot(...x0) > 1e-9)) return null;
  const x = unit(x0);
  const y: Vec3 = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  return { origin: f.origin, x, y, z };
}

/** The coordinate system in use, if it is there and on. */
export function ucsInUse(doc: ProjectDoc): { name: string; origin: Vec3; x: Vec3; y: Vec3; z: Vec3 } | null {
  const f = doc.activeUcs ? doc.features.find((x) => x.id === doc.activeUcs) : undefined;
  if (f?.type !== "ucs" || f.suppressed || f.rolledBack) return null;
  const fr = ucsFrame(f);
  return fr ? { name: f.name, ...fr } : null;
}
