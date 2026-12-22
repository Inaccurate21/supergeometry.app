// Where a tap on a face really is on its surface, and the surface's direction there - for a plane touching a round
// face (Tangent Plane). The face is drawn as small flat triangles, so the tap lands a little inside a round face and the
// triangle's own slant is a little off; a cylinder's and a ball's are worked out exactly instead (the normals the mesh
// carries at its corners are the surface's own, so the axis and the centre come out of them exactly).

import type { BodyMesh } from "../kernel/protocol";
import type { Vec3 } from "../doc/types";
import { add, cross, dot, len, norm, scale, sub } from "../geom";

export function surfaceAt(mesh: BodyMesh, face: number, point: Vec3): { at: Vec3; normal: Vec3 } | null {
  const info = mesh.faces[face];
  if (!info) return null;
  const groups = mesh.faceGroups.filter((g) => g.face === face);
  const verts: { p: Vec3; n: Vec3 }[] = [];
  const seen = new Set<number>();
  for (const g of groups)
    for (let i = g.start; i < g.start + g.count; i++) {
      const k = mesh.indices[i];
      if (seen.has(k)) continue;
      seen.add(k);
      verts.push({ p: [mesh.positions[k * 3], mesh.positions[k * 3 + 1], mesh.positions[k * 3 + 2]], n: norm([mesh.normals[k * 3], mesh.normals[k * 3 + 1], mesh.normals[k * 3 + 2]]) });
    }
  if (!verts.length) return null;
  // (A hole's surface faces in towards its axis: the side the material is not on, as every face's normal.)
  const nearest = verts.reduce((a, b) => (len(sub(b.p, point)) < len(sub(a.p, point)) ? b : a));
  if (info.plane) return { at: add(point, scale(info.plane.normal, dot(sub(info.plane.origin, point), info.plane.normal))), normal: norm(info.plane.normal) };
  if (info.round && info.axis) {
    // The axis' direction: square to the surface's direction at any two corners that face different ways.
    let d: Vec3 | null = null;
    for (const v of verts) {
      const c = cross(nearest.n, v.n);
      if (len(c) > 0.05) {
        d = norm(c);
        break;
      }
    }
    if (d) {
      const rel = sub(point, info.axis);
      const radial = sub(rel, scale(d, dot(rel, d)));
      if (len(radial) > 1e-9) {
        const out = norm(radial);
        const at = add(add(info.axis, scale(d, dot(rel, d))), scale(out, info.round.r));
        return { at, normal: dot(out, nearest.n) >= 0 ? out : scale(out, -1) };
      }
    }
  }
  if (info.bend?.kind === "sphere") {
    // Its centre: a radius in from any corner, against the surface's direction there.
    const sign = dot(sub(nearest.p, info.center), nearest.n) >= 0 ? 1 : -1;
    const c = sub(nearest.p, scale(nearest.n, info.bend.r * sign));
    const rel = sub(point, c);
    if (len(rel) > 1e-9) {
      const out = norm(rel);
      return { at: add(c, scale(out, info.bend.r)), normal: scale(out, sign) };
    }
  }
  // Any other surface: the direction at the corner nearest the tap, through the tap.
  return { at: point, normal: nearest.n };
}
