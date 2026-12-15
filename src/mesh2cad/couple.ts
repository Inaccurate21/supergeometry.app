// Port of mesh2cad (MIT, © 2026 gregfranco) – see THIRD-PARTY-NOTICES.md
//
// Surfaces that belong together made to agree exactly (the second half of the original's fit.py, and its
// shared_stock.py): cylinders and cones of one direction given the very same direction, planes square to or along
// it made exactly so, the corners where planes meet put on those planes, and the circles where a torus or a sphere
// meets a coaxial cylinder or a plane worked out from the surfaces instead of read off rounded coordinates.
//
// Everything is tried on private copies: a change is kept only if every vertex of the region still lies on the new
// surface within the fit tolerance, and the surface has not moved by more than that. The mesh and the regions given
// are never changed; what comes back are new regions and "construction" vertices to build the solid from.

import { addScaled, cross, dot, lstsq, norm, scale, solve, sub, unit, type V3 } from "./linalg";
import { Cone, Cylinder, Plane, Sphere, Torus, type Prim } from "./fit";
import type { Mesh } from "./mesh";
import { Region } from "./segment";

/** A circle two surfaces meet in, worked out from the surfaces. */
export interface SupportCircle {
  regions: [number, number];
  center: V3;
  axis: V3;
  radius: number;
}
export interface CoupleReport {
  fitBudget: number;
  /** Construction vertices were made (planes' corners put on their planes, and what follows). */
  applied: boolean;
  /** How many surfaces were given a shared direction or made square / parallel to one. */
  constrained: number;
  whollyPlanar: boolean;
  circles: SupportCircle[];
  maxVertexMove: number;
  declinedReason?: string;
  /** Rounded stock with two round directions at right angles: its frame, and the seam's basis where it applies. */
  stockFrame?: [V3, V3, V3];
  stockSeamBasis?: [V3, V3];
  stockTangentCylinders?: number[];
}
export interface Coupled {
  regions: Region[];
  /** The vertices to build from (the mesh's own, some moved by less than the tolerance onto exact intersections). */
  V: V3[];
  report: CoupleReport;
}

const copyRegions = (regions: Region[]): Region[] =>
  regions.map((r) => {
    const c = new Region(r.kind, r.prim, r.patches, r.sign);
    c.tris = r.tris;
    c.unresolved = r.unresolved;
    return c;
  });
const copyV = (V: V3[]): V3[] => V.map((p): V3 => [p[0], p[1], p[2]]);
const maxAbs = (prim: Prim, P: V3[]) => prim.maxDist(P);
const maxShift = (a: Prim, b: Prim, P: V3[]) => {
  let m = 0;
  for (const p of P) m = Math.max(m, Math.abs(a.dist1(p) - b.dist1(p)));
  return m;
};
const extentOf = (P: V3[]): number => {
  const lo: V3 = [Infinity, Infinity, Infinity];
  const hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of P) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], p[k])), (hi[k] = Math.max(hi[k], p[k]));
  return P.length ? norm(sub(hi, lo)) : 0;
};
/** The vertex numbers of each region, rising. */
function regionIds(mesh: Mesh, regions: Region[]): number[][] {
  return regions.map((r) => {
    const s = new Set<number>();
    for (const t of r.tris ?? []) for (const v of mesh.F[t]) s.add(v);
    return [...s].sort((a, b) => a - b);
  });
}
const shared = (a: number[], b: number[]): number[] => {
  const s = new Set(b);
  return a.filter((v) => s.has(v));
};
const SIN_HALF_DEG = Math.sin((0.5 * Math.PI) / 180);

/** Exact circles where a torus meets cylinders on its own axis - only where the mesh bears them out. */
function coupleTorusCylinder(original: V3[], regions: Region[], ids: number[][], construction: V3[], tol: number, areas: number[]): { regions: Region[]; V: V3[]; circles: SupportCircle[] } {
  if (!regions.some((r) => r.kind === "torus")) return { regions, V: construction, circles: [] };
  const output = copyRegions(regions);
  let vertices = copyV(construction);
  const circles: SupportCircle[] = [];
  regions.forEach((region, ti) => {
    if (region.kind !== "torus") return;
    const torus = output[ti].prim as Torus;
    const neighbors = output.map((_, i) => i).filter((i) => output[i].kind === "cylinder" && shared(ids[ti], ids[i]).length >= 3);
    if (!neighbors.length) return;
    const anchor = neighbors.reduce((best, i) => (areas[i] > areas[best] || (areas[i] === areas[best] && i < best) ? i : best), neighbors[0]);
    const axis = (output[anchor].prim as Cylinder).a;
    const origin = (output[anchor].prim as Cylinder).o;
    const extent = extentOf(ids[ti].map((v) => original[v]));
    const offset = sub(torus.center, origin);
    const axisError = norm(cross(torus.a, axis));
    const centerError = norm(addScaled(offset, axis, -dot(offset, axis)));
    if (axisError > Math.min(SIN_HALF_DEG, tol / Math.max(extent, 1e-30)) || centerError > tol) return;
    const candidate = new Torus(origin, axis, dot(offset, axis), torus.R, torus.r);
    const replacements = new Map<number, Prim>([[ti, candidate]]);
    const trial = copyV(vertices);
    const derived: SupportCircle[] = [];
    let declined = false;
    for (const ci of neighbors) {
      const cylinder = output[ci].prim as Cylinder;
      const off = sub(cylinder.o, origin);
      const span = extentOf(ids[ci].map((v) => original[v]));
      if (norm(cross(cylinder.a, axis)) > Math.min(SIN_HALF_DEG, tol / Math.max(span, 1e-30)) || norm(addScaled(off, axis, -dot(off, axis))) > tol) {
        declined = true;
        break;
      }
      replacements.set(ci, new Cylinder(origin, axis, cylinder.R));
      const dz2 = candidate.r ** 2 - (cylinder.R - candidate.R) ** 2;
      // Profiles that touch or coincide need a different topology: not forced.
      if (dz2 <= tol * tol) {
        declined = true;
        break;
      }
      const both = shared(ids[ti], ids[ci]);
      for (const sign of [-1, 1]) {
        const selected = both.filter((v) => Math.sign(dot(sub(vertices[v], candidate.center), axis)) === sign);
        if (!selected.length) continue;
        const center = addScaled(candidate.center, axis, sign * Math.sqrt(dz2));
        let worst = 0;
        const put: [number, V3][] = [];
        for (const v of selected) {
          let radial = sub(vertices[v], center);
          radial = addScaled(radial, axis, -dot(radial, axis));
          const l = norm(radial);
          if (l <= tol) {
            declined = true;
            break;
          }
          const p = addScaled(center, radial, cylinder.R / l);
          worst = Math.max(worst, norm(sub(p, original[v])));
          put.push([v, p]);
        }
        if (declined) break;
        if (worst > tol) {
          declined = true;
          break;
        }
        for (const [v, p] of put) trial[v] = p;
        derived.push({ regions: [ti, ci], center, axis, radius: cylinder.R });
      }
      if (declined) break;
    }
    if (!declined)
      for (const [ri, prim] of replacements) {
        const pts = ids[ri].map((v) => original[v]);
        if (maxAbs(prim, pts) > tol || maxShift(prim, output[ri].prim, pts) > tol) {
          declined = true;
          break;
        }
      }
    if (!declined) {
      const changed = new Set<number>();
      trial.forEach((p, v) => norm(sub(p, vertices[v])) > 0 && changed.add(v));
      for (let ri = 0; ri < output.length && !declined; ri++) {
        if (replacements.has(ri)) continue;
        const touching = ids[ri].filter((v) => changed.has(v));
        if (!touching.length) continue;
        if (output[ri].kind !== "plane" || maxAbs(output[ri].prim, touching.map((v) => trial[v])) > 1e-9) declined = true;
      }
    }
    if (declined || !derived.length) return;
    for (const [ri, prim] of replacements) output[ri].prim = prim;
    vertices = trial;
    circles.push(...derived);
  });
  return { regions: output, V: vertices, circles };
}

/** Exact circles where a sphere meets a plane, or a cylinder through its centre - and those only. */
function coupleSphere(original: V3[], regions: Region[], ids: number[][], construction: V3[], tol: number): { regions: Region[]; V: V3[]; circles: SupportCircle[] } {
  if (!regions.some((r) => r.kind === "sphere")) return { regions, V: construction, circles: [] };
  const output = copyRegions(regions);
  let vertices = copyV(construction);
  const circles: SupportCircle[] = [];
  regions.forEach((region, si) => {
    if (region.kind !== "sphere") return;
    const sphere = output[si].prim as Sphere;
    const neighbors = regions.map((_, i) => i).filter((i) => i !== si && shared(ids[si], ids[i]).length >= 3);
    if (!neighbors.length) return;
    if (neighbors.some((i) => output[i].kind !== "plane" && output[i].kind !== "cylinder")) return;
    // The sphere's centre is to lie on every neighbouring cylinder's axis.
    const rows: number[][] = [];
    const rhs: number[] = [];
    for (const i of neighbors) {
      const prim = output[i].prim;
      if (!(prim instanceof Cylinder)) continue;
      const d = sub(prim.o, sphere.c);
      const off = addScaled(d, prim.a, -dot(d, prim.a));
      if (norm(off) > tol) return;
      for (let k = 0; k < 3; k++) {
        rows.push([0, 1, 2].map((j) => (j === k ? 1 : 0) - prim.a[k] * prim.a[j]));
        rhs.push(off[k]);
      }
    }
    let center: V3 = [sphere.c[0], sphere.c[1], sphere.c[2]];
    if (rows.length) {
      // (The projectors leave the axis's own direction free: the least step is taken.)
      const delta = minNormLstsq(rows, rhs);
      if (!delta) return;
      const fit = rows.map((r, i) => Math.abs(r[0] * delta[0] + r[1] * delta[1] + r[2] * delta[2] - rhs[i]));
      if (norm(delta) > tol || Math.max(...fit) > 1e-9) return;
      center = [center[0] + delta[0], center[1] + delta[1], center[2] + delta[2]];
    }
    const candidate = new Sphere(center, sphere.r);
    const pts = ids[si].map((v) => original[v]);
    if (maxAbs(candidate, pts) > tol || maxShift(candidate, sphere, pts) > tol) return;
    const trial = copyV(vertices);
    const derived: SupportCircle[] = [];
    for (const i of neighbors) {
      const prim = output[i].prim;
      const both = shared(ids[si], ids[i]);
      const options: [number[], V3, V3, number][] = [];
      if (prim instanceof Plane) {
        const height = dot(sub(prim.o, center), prim.n);
        const r2 = sphere.r ** 2 - height ** 2;
        if (r2 <= tol * tol) return;
        options.push([both, addScaled(center, prim.n, height), prim.n, Math.sqrt(r2)]);
      } else if (prim instanceof Cylinder) {
        const dz2 = sphere.r ** 2 - prim.R ** 2;
        if (dz2 <= tol * tol) return;
        for (const sign of [-1, 1])
          options.push([both.filter((v) => Math.sign(dot(sub(vertices[v], center), prim.a)) === sign), addScaled(center, prim.a, sign * Math.sqrt(dz2)), prim.a, prim.R]);
      }
      for (const [selected, cc, axis, radius] of options) {
        if (!selected.length) continue;
        let worst = 0;
        const put: [number, V3][] = [];
        for (const v of selected) {
          let radial = sub(vertices[v], cc);
          radial = addScaled(radial, axis, -dot(radial, axis));
          const l = norm(radial);
          if (l <= tol) return;
          const p = addScaled(cc, radial, radius / l);
          worst = Math.max(worst, norm(sub(p, original[v])));
          put.push([v, p]);
        }
        if (worst > tol) return;
        for (const [v, p] of put) trial[v] = p;
        derived.push({ regions: [si, i], center: cc, axis, radius });
      }
    }
    const changed = new Set<number>();
    trial.forEach((p, v) => norm(sub(p, vertices[v])) > 0 && changed.add(v));
    for (let i = 0; i < output.length; i++) {
      if (i === si) continue;
      const touching = ids[i].filter((v) => changed.has(v));
      if (!touching.length) continue;
      const off = maxAbs(output[i].prim, touching.map((v) => trial[v]));
      if (neighbors.includes(i) ? off > 1e-9 : output[i].kind !== "plane" || off > 1e-9) return;
    }
    if (!derived.length) return;
    output[si].prim = candidate;
    vertices = trial;
    circles.push(...derived);
  });
  return { regions: output, V: vertices, circles };
}

/**
 * The least-squares x of A x = b with the smallest length (A may not pin every direction down - as numpy's lstsq
 * answers): through the eigenvectors of AᵀA, directions it says nothing of left at zero.
 */
function minNormLstsq(A: number[][], b: number[]): V3 | null {
  // AᵀA x = Aᵀb, with a touch added along directions A leaves free.
  const N = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const r = [0, 0, 0];
  A.forEach((row, i) => {
    for (let p = 0; p < 3; p++) {
      r[p] += row[p] * b[i];
      for (let q = 0; q < 3; q++) N[p][q] += row[p] * row[q];
    }
  });
  const tr = N[0][0] + N[1][1] + N[2][2];
  if (!(tr > 0)) return [0, 0, 0];
  for (let p = 0; p < 3; p++) N[p][p] += 1e-12 * tr;
  const x = solve(N, r);
  return x ? [x[0], x[1], x[2]] : null;
}

/**
 * Surfaces that agree within the fit tolerance made to agree exactly, on private copies (see the head of this
 * file). The mesh and the regions given stay as they are.
 */
function coupleBase(mesh: Mesh, regions: Region[], tol: number): Coupled {
  const original = mesh.V;
  const proposed = copyRegions(regions);
  const report: CoupleReport = { fitBudget: tol, applied: false, constrained: 0, whollyPlanar: false, circles: [], maxVertexMove: 0 };
  const revolving = regions.map((_, i) => i).filter((i) => regions[i].kind === "cylinder" || regions[i].kind === "cone");
  const whollyPlanar = regions.length > 0 && regions.every((r) => r.kind === "plane");
  report.whollyPlanar = whollyPlanar;
  const spherical = regions.some((r) => r.kind === "sphere") && regions.some((r) => r.kind === "plane" || r.kind === "cylinder");
  if (!revolving.length && !whollyPlanar && !spherical) return { regions: proposed, V: copyV(original), report };
  const ids = regionIds(mesh, regions);
  const points = ids.map((l) => l.map((v) => original[v]));
  const extent = points.map(extentOf);
  const area = regions.map((r) => {
    let s = 0;
    for (const t of r.tris ?? []) s += mesh.areas[t];
    return s;
  });
  // Never more than the flat angle the split itself allows.
  const angular = SIN_HALF_DEG;
  const remaining = new Set(revolving);
  const groups: { axis: V3; members: number[] }[] = [];
  while (remaining.size) {
    let seed = -1;
    for (const i of remaining) if (seed < 0 || area[i] > area[seed] || (area[i] === area[seed] && i < seed)) seed = i;
    const axis = (regions[seed].prim as Cylinder | Cone).a;
    const members = [...remaining].sort((a, b) => a - b).filter((i) => norm(cross((regions[i].prim as Cylinder | Cone).a, axis)) <= Math.min(angular, tol / Math.max(extent[i], 1e-30)));
    groups.push({ axis, members });
    for (const i of members) remaining.delete(i);
  }
  const assigned = new Map<number, V3>();
  for (const g of groups) for (const i of g.members) assigned.set(i, g.axis);
  regions.forEach((region, i) => {
    if (region.kind !== "plane" && region.kind !== "cylinder" && region.kind !== "cone") return;
    const old = region.prim;
    const q = points[i];
    if (maxAbs(old, q) > tol) return;
    let next: Prim | null = null;
    const a0 = assigned.get(i);
    if (a0 && (old instanceof Cylinder || old instanceof Cone)) {
      const axis = scale(a0, dot(a0, old.a) >= 0 ? 1 : -1);
      const z: number[] = [];
      const rho: number[] = [];
      for (const p of q) {
        const rel = sub(p, old.o);
        const h = dot(rel, axis);
        z.push(h);
        rho.push(norm(addScaled(rel, axis, -h)));
      }
      if (old instanceof Cylinder) next = new Cylinder(old.o, axis, rho.reduce((s, v) => s + v, 0) / rho.length);
      else {
        const sol = lstsq(z.map((h) => [h, 1]), rho);
        if (sol && sol[0] > 1e-9) next = new Cone(old.o, axis, -sol[1] / sol[0], Math.atan(sol[0]));
      }
    } else if (old instanceof Plane) {
      for (const g of groups) {
        const d = dot(old.n, g.axis);
        const lim = Math.min(angular, tol / Math.max(extent[i], 1e-30));
        if (norm(cross(old.n, g.axis)) <= lim) {
          next = new Plane(old.o, scale(g.axis, d >= 0 ? 1 : -1));
          break;
        }
        if (Math.abs(d) <= lim) {
          next = new Plane(old.o, unit(addScaled(old.n, g.axis, -d)));
          break;
        }
      }
    }
    if (!next) return;
    const after = maxAbs(next, q);
    if (Number.isFinite(after) && after <= tol && maxShift(next, old, q) <= tol) {
      proposed[i].prim = next;
      report.constrained++;
    }
  });
  if (!whollyPlanar && !spherical && !report.constrained) return { regions: proposed, V: copyV(original), report };
  // The corners and rings planes share are put on those very planes: no more reading the ends of a round face off
  // the largest and smallest of rounded coordinates.
  const incident: Plane[][] = original.map(() => []);
  proposed.forEach((region, i) => {
    if (region.prim instanceof Plane) for (const v of ids[i]) incident[v].push(region.prim);
  });
  let construction = copyV(original);
  for (let v = 0; v < original.length; v++) {
    const planes = incident[v];
    if (!planes.length) continue;
    const rows = planes.map((p) => [p.n[0], p.n[1], p.n[2]]);
    const rhs = planes.map((p) => dot(p.n, sub(p.o, original[v])));
    const delta = minNormLstsq(rows, rhs);
    const resid = delta ? Math.max(...rows.map((r, k) => Math.abs(r[0] * delta[0] + r[1] * delta[1] + r[2] * delta[2] - rhs[k]))) : Infinity;
    if (!delta || norm(delta) > tol || resid > 1e-9) {
      report.declinedReason = "Shared planar vertex constraints exceed the unchanged construction budget";
      return { regions: copyRegions(regions), V: copyV(original), report };
    }
    construction[v] = [original[v][0] + delta[0], original[v][1] + delta[1], original[v][2] + delta[2]];
  }
  const tc = coupleTorusCylinder(original, proposed, ids, construction, tol, area);
  construction = tc.V;
  const sp = coupleSphere(original, tc.regions, ids, construction, tol);
  construction = sp.V;
  report.circles = [...tc.circles, ...sp.circles];
  report.applied = true;
  report.maxVertexMove = construction.reduce((m, p, v) => Math.max(m, norm(sub(p, original[v]))), 0);
  return { regions: sp.regions, V: construction, report };
}

/**
 * Rounded stock: cylinders along two directions at right angles with flat ends (bores and rounds of a block). The
 * directions are made exactly square to each other first, then everything else follows as coupleBase has it.
 */
function coupleOrthogonal(mesh: Mesh, regions: Region[], tol: number): Coupled {
  const kindsHere = new Set(regions.map((r) => r.kind));
  if (!(kindsHere.size === 2 && kindsHere.has("plane") && kindsHere.has("cylinder"))) return coupleBase(mesh, regions, tol);
  const points = mesh.V;
  const ids = regionIds(mesh, regions);
  const areas = regions.map((r) => {
    let s = 0;
    for (const t of r.tris ?? []) s += mesh.areas[t];
    return s;
  });
  const span = ids.map((l) => extentOf(l.map((v) => points[v])));
  const cyl = regions
    .map((_, i) => i)
    .filter((i) => regions[i].kind === "cylinder")
    .sort((a, b) => areas[b] - areas[a] || a - b);
  const frames: V3[] = [];
  for (const i of cyl) {
    let axis = (regions[i].prim as Cylinder).a;
    if (frames.some((a) => norm(cross(axis, a)) * span[i] <= tol)) continue;
    if (frames.length !== 0 && (frames.length > 1 || Math.abs(dot(axis, frames[0])) * span[i] > tol)) return coupleBase(mesh, regions, tol);
    if (frames.length) axis = unit(addScaled(axis, frames[0], -dot(axis, frames[0])));
    frames.push(axis);
  }
  if (frames.length !== 2) return coupleBase(mesh, regions, tol);
  frames.push(unit(cross(frames[0], frames[1])));
  const proposed = copyRegions(regions);
  for (let i = 0; i < regions.length; i++) {
    const old = regions[i].prim;
    const axis = old instanceof Cylinder ? old.a : (old as Plane).n;
    let next = frames.reduce((best, a) => (Math.abs(dot(a, axis)) > Math.abs(dot(best, axis)) ? a : best), frames[0]);
    if (norm(cross(next, axis)) * span[i] > tol) return coupleBase(mesh, regions, tol);
    if (dot(next, axis) < 0) next = scale(next, -1);
    const q = ids[i].map((v) => points[v]);
    let prim: Prim;
    if (old instanceof Plane) prim = new Plane(old.o, next);
    else {
      const o = (old as Cylinder).o;
      let sum = 0;
      for (const p of q) {
        const off = sub(p, o);
        sum += norm(addScaled(off, next, -dot(off, next)));
      }
      prim = new Cylinder(o, next, sum / q.length);
    }
    if (Math.max(maxAbs(old, q), maxAbs(prim, q), maxShift(prim, old, q)) > tol) return coupleBase(mesh, regions, tol);
    proposed[i].prim = prim;
  }
  const out = coupleBase(mesh, proposed, tol);
  const effective = regions.map((o, i) => maxShift(out.regions[i].prim, o.prim, ids[i].map((v) => points[v])));
  if (Math.max(...effective) > tol) return coupleBase(mesh, regions, tol);
  out.report.stockFrame = [frames[0], frames[1], frames[2]];
  return out;
}

/** The whole of it: shared supports within the source's own tolerance, and rounded stock where it is that. */
export function coupleRevolutionSupports(mesh: Mesh, regions: Region[], tol: number): Coupled {
  const first = coupleOrthogonal(mesh, regions, tol);
  if (!first.report.stockFrame) return first;
  const { regions: out, V: vertices, report } = first;
  const original = mesh.V;
  const indices = regionIds(mesh, regions);
  const candidate = copyRegions(out);
  const construction = copyV(vertices);
  const rows: number[] = [];
  out.forEach((r, i) => {
    if (!(r.prim instanceof Cylinder)) return;
    const cylinder = r.prim;
    const ii = indices[i];
    const planes: { plane: Plane; both: number[]; sign: number; h: number }[] = [];
    const caps: { plane: Plane; both: number[] }[] = [];
    out.forEach((other, j) => {
      if (!(other.prim instanceof Plane)) return;
      const plane = other.prim;
      const both = shared(ii, indices[j]);
      if (both.length < 2) return;
      if (norm(cross(cylinder.a, plane.n)) <= 1e-12) return void caps.push({ plane, both });
      const h = dot(plane.n, sub(cylinder.o, plane.o));
      if (Math.abs(dot(cylinder.a, plane.n)) > 1e-12 || Math.abs(Math.abs(h) - cylinder.R) > tol) return;
      const gen = addScaled(cylinder.o, plane.n, -h);
      let worst = 0;
      for (const v of both) {
        const rel = sub(original[v], gen);
        worst = Math.max(worst, norm(addScaled(rel, cylinder.a, -dot(rel, cylinder.a))));
      }
      if (worst > tol) return;
      planes.push({ plane, both, sign: Math.sign(h), h });
    });
    if (planes.length !== 2) return;
    const a = planes.map((p) => [p.plane.n[0], p.plane.n[1], p.plane.n[2]]);
    const rhs = planes.map((p) => p.sign * cylinder.R - p.h);
    // (The two planes' normals must not be the same direction.)
    if (norm(cross(planes[0].plane.n, planes[1].plane.n)) < 1e-8) return;
    const delta = minNormLstsq(a, rhs);
    if (!delta) return;
    const next = new Cylinder([cylinder.o[0] + delta[0], cylinder.o[1] + delta[1], cylinder.o[2] + delta[2]], cylinder.a, cylinder.R);
    const source = ii.map((v) => original[v]);
    if (Math.max(norm(delta), maxAbs(regions[i].prim, source), maxAbs(next, source), maxShift(next, regions[i].prim, source)) > tol) return;
    const fixed = new Map<number, V3>();
    for (const { plane, both } of caps) {
      const z = dot(plane.n, sub(plane.o, next.o)) / dot(plane.n, next.a);
      const center = addScaled(next.o, next.a, z);
      for (const k of both) {
        let rel = sub(original[k], center);
        rel = addScaled(rel, next.a, -dot(rel, next.a));
        fixed.set(k, addScaled(center, unit(rel), next.R));
      }
    }
    for (const { plane, both, sign } of planes) {
      const gen = addScaled(next.o, plane.n, -sign * next.R);
      for (const k of both) {
        let z = dot(sub(original[k], gen), next.a);
        for (const cap of caps) if (cap.both.includes(k)) z = dot(cap.plane.n, sub(cap.plane.o, gen)) / dot(cap.plane.n, next.a);
        fixed.set(k, addScaled(gen, next.a, z));
      }
    }
    let move = 0;
    for (const [k, value] of fixed) move = Math.max(move, norm(sub(value, original[k])));
    if (move > tol) return;
    candidate[i].prim = next;
    for (const [k, value] of fixed) construction[k] = value;
    rows.push(i);
  });
  if (!rows.length) return coupleBase(mesh, regions, tol);
  // All the changes together are held against the original surfaces and vertices - over the triangles' middles and
  // edges too, where a change of direction could hide from a look at the corners alone.
  let effective = 0;
  regions.forEach((old, i) => {
    for (const t of old.tris ?? []) {
      const [a, b, c] = mesh.F[t].map((v) => original[v]);
      const samples: V3[] = [a, b, c, mesh.centers[t], [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2], [(b[0] + a[0]) / 2, (b[1] + a[1]) / 2, (b[2] + a[2]) / 2], [(c[0] + b[0]) / 2, (c[1] + b[1]) / 2, (c[2] + b[2]) / 2]];
      effective = Math.max(effective, maxShift(candidate[i].prim, old.prim, samples));
    }
  });
  let residual = 0;
  candidate.forEach((region, i) => (residual = Math.max(residual, maxAbs(region.prim, indices[i].map((v) => construction[v])))));
  const movement = construction.reduce((m, p, v) => Math.max(m, norm(sub(p, original[v]))), 0);
  if (!Number.isFinite(residual) || residual > tol || !Number.isFinite(effective) || effective > tol || movement > tol) return coupleBase(mesh, regions, tol);
  report.stockTangentCylinders = rows;
  report.maxVertexMove = movement;
  // A family of rounds across the stock gives the seam a direction that turns with the part.
  report.stockSeamBasis = [report.stockFrame![0], report.stockFrame![1]];
  return { regions: candidate, V: construction, report };
}
