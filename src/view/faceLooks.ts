// A face's own look, drawn over its body: the face's triangles again, a little in front, in a colour of their own or
// with an image laid on them (a decal). Nothing about the body changes - it is how it is shown (and rendered).

import type { Decal, Vec3 } from "../doc/types";
import type { BodyMesh } from "../kernel/protocol";

/** The face's triangles as their own list of corners (three numbers a corner, three corners a triangle). */
export function faceTriangles(mesh: BodyMesh, face: number): Float32Array {
  const g = mesh.faceGroups.find((x) => x.face === face);
  if (!g) return new Float32Array();
  const out = new Float32Array(g.count * 3);
  for (let k = 0; k < g.count; k++) {
    const v = mesh.indices[g.start + k];
    out[k * 3] = mesh.positions[v * 3];
    out[k * 3 + 1] = mesh.positions[v * 3 + 1];
    out[k * 3 + 2] = mesh.positions[v * 3 + 2];
  }
  return out;
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/**
 * Where the decal's image is at each corner (0 to 1 across it; outside that, past its edge): laid flat along the
 * face's normal, its middle at the face's middle moved by the offset, its width along `xDir` turned by the angle.
 */
export function decalUVs(corners: Float32Array, center: Vec3, normal: Vec3, xDir: Vec3 | undefined, d: Decal): Float32Array {
  const n = unit(normal);
  // Across the face: the plane's own x (a flat face's), else whatever is square to the normal and level.
  let x = xDir ? unit(xDir) : unit(cross([0, 0, 1], n));
  if (!xDir && Math.hypot(...cross([0, 0, 1], n)) < 1e-6) x = [1, 0, 0];
  x = unit([x[0] - n[0] * dot(x, n), x[1] - n[1] * dot(x, n), x[2] - n[2] * dot(x, n)]);
  const y = cross(n, x);
  const a = ((d.angle ?? 0) * Math.PI) / 180;
  const u: Vec3 = [x[0] * Math.cos(a) + y[0] * Math.sin(a), x[1] * Math.cos(a) + y[1] * Math.sin(a), x[2] * Math.cos(a) + y[2] * Math.sin(a)];
  const v = cross(n, u);
  const [ox, oy] = d.offset ?? [0, 0];
  const out = new Float32Array((corners.length / 3) * 2);
  for (let i = 0; i < corners.length / 3; i++) {
    // (The shift along the face as it is - across and up - whichever way the image is turned.)
    const p: Vec3 = [corners[i * 3] - center[0] - x[0] * ox - y[0] * oy, corners[i * 3 + 1] - center[1] - x[1] * ox - y[1] * oy, corners[i * 3 + 2] - center[2] - x[2] * ox - y[2] * oy];
    out[i * 2] = dot(p, u) / d.width + 0.5;
    out[i * 2 + 1] = dot(p, v) / d.height + 0.5;
  }
  return out;
}
