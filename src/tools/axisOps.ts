// More ways to make a construction axis, each from what it says:
//   Point to Point          – through two points of the model.
//   Intersection of 2 Planes – where two planes or flat faces cross.
// (Square to a face, along an edge and the middle of a cylinder or cone are
// one tap each: started from the wheel with the pick, see app.ts.)
// The axis is worked out from the picks and kept, like the planes.

import type { AxisFeature, AxisKind, ConstructPointFeature, PlaneDef, Vec3 } from "../doc/types";
import { add, cross, dot, len, norm, scale, sub } from "../geom";
import type { PanelItem } from "../ui/ui";
import { FeatureOp } from "./featureOp";
import { roundAxis } from "./select";
import { planeSlot, pointSlot } from "./slots";
import type { AppContext } from "./tool";

abstract class AxisFromPicks extends FeatureOp<AxisFeature> {
  readonly id = "axis";
  constructor(app: AppContext, label: string, kind: AxisKind) {
    super(app, { ...app.store.newIdentity("axis", label), type: "axis", origin: [0, 0, 0], dir: [0, 0, 1], kind });
  }
  /** The axis the picks make (null: not yet / they don't make one). */
  protected abstract make(): { origin: Vec3; dir: Vec3 } | null;
  protected sync(): void {
    const a = this.make();
    if (a) (this.feature.origin = a.origin), (this.feature.dir = a.dir);
  }
  protected ready(): boolean {
    return super.ready() && !!this.make();
  }
  protected items(): PanelItem[] {
    return [];
  }
}

export class TwoPointAxisOp extends AxisFromPicks {
  private pts: (Vec3 | null)[] = [null, null];
  constructor(app: AppContext) {
    super(app, "Axis Point to Point", "2pt");
    this.undoKeeps = ["pts"];
    this.slots = ["First point", "Second point"].map((l, i) => pointSlot(app, l, () => this.pts[i], (p) => ((this.pts[i] = p), this.sync())));
    this.finishWhenPicked = true;
  }
  protected make(): { origin: Vec3; dir: Vec3 } | null {
    const [a, b] = this.pts;
    if (!a || !b || len(sub(b, a)) < 1e-9) return null;
    return { origin: a, dir: norm(sub(b, a)) };
  }
  protected hint(): string {
    const [a, b] = this.pts;
    return a && b && !this.make() ? "⚠ The two points are the same - pick another" : "Tap two points (corners, points on edges or in sketches): the axis goes through both.";
  }
}

export class PlanesAxisOp extends AxisFromPicks {
  private a: PlaneDef | null = null;
  private b: PlaneDef | null = null;
  constructor(app: AppContext) {
    super(app, "Axis 2 Planes", "planes");
    this.undoKeeps = ["a", "b"];
    this.slots = [
      planeSlot(app, "First plane", () => this.a, (p) => ((this.a = p), this.sync())),
      planeSlot(app, "Second plane", () => this.b, (p) => ((this.b = p), this.sync())),
    ];
    this.finishWhenPicked = true;
  }
  protected make(): { origin: Vec3; dir: Vec3 } | null {
    return this.a && this.b ? planesMeet(this.a, this.b) : null;
  }
  protected hint(): string {
    return this.a && this.b && !this.make() ? "⚠ The two planes are parallel - they never cross. Pick another" : "Tap two planes or flat faces: the axis goes where they cross.";
  }
}

/** Where two planes cross: the line, through the point of it nearest the middle of their origins. */
export function planesMeet(a: PlaneDef, b: PlaneDef): { origin: Vec3; dir: Vec3 } | null {
  const n1 = norm(a.normal);
  const n2 = norm(b.normal);
  const d = cross(n1, n2);
  if (len(d) < 1e-6) return null;
  const dir = norm(d);
  // A point on both: x = q + s n1 + t n2, with n1·x = n1·a.origin and n2·x = n2·b.origin, q the middle.
  const q = scale(add(a.origin, b.origin), 0.5);
  const r1 = dot(n1, sub(a.origin, q));
  const r2 = dot(n2, sub(b.origin, q));
  const c = dot(n1, n2);
  const det = 1 - c * c;
  const s = (r1 - c * r2) / det;
  const t = (r2 - c * r1) / det;
  return { origin: add(q, add(scale(n1, s), scale(n2, t))), dir };
}

/**
 * The middle line of a round face - a cylinder (or a hole), a cone (a
 * countersink, a taper) - from its mesh: every normal on it is at the same
 * angle to the axis, and every normal line goes through the axis.
 */
export function surfaceAxis(app: AppContext, body: string, face: number): { origin: Vec3; dir: Vec3 } | null {
  const round = roundAxis(app, body, face);
  if (round) return round;
  const b = app.view.body(body);
  const info = b?.faces[face];
  const g = b?.faceGroups.find((x) => x.face === face);
  if (!b || !info || !g || g.count < 3 || !["CONE", "CYLINDRE", "REVOLUTION_SURFACE", "TORUS", "SPHERE"].includes(info.type)) return null;
  const at = (A: ArrayLike<number>, i: number): Vec3 => [A[3 * i], A[3 * i + 1], A[3 * i + 2]];
  const idx = [...new Set(Array.from(b.indices.subarray(g.start, g.start + g.count)))];
  const ns = idx.map((i) => norm(at(b.normals, i)));
  const ps = idx.map((i) => at(b.positions, i));
  // The axis: the way the normals don't spread (their spread's least direction).
  const m = scale(ns.reduce(add, [0, 0, 0] as Vec3), 1 / ns.length);
  const C = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const n of ns) {
    const v = sub(n, m);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) C[r * 3 + c] += v[r] * v[c];
  }
  const tr = C[0] + C[4] + C[8];
  if (tr < 1e-6 * ns.length) return null; // all the normals one way: a sliver, nothing to go by
  // Power steps on (tr·I − C): its biggest is C's least.
  let spread: Vec3 | null = norm(cross(ns[0], ns[ns.length >> 1]));
  if (len(spread) < 0.5) spread = [0.577, 0.577, 0.577];
  for (let k = 0; k < 60 && spread; k++) {
    const nd: Vec3 = [0, 1, 2].map((r) => tr * spread![r] - (C[r * 3] * spread![0] + C[r * 3 + 1] * spread![1] + C[r * 3 + 2] * spread![2])) as Vec3;
    spread = len(nd) < 1e-12 ? null : norm(nd);
  }
  // A whole ball's normals go every way alike: no one way is its axis.
  if (spread && info.type === "SPHERE") {
    const d = spread;
    const least = [0, 1, 2].reduce((t, r) => t + d[r] * (C[r * 3] * d[0] + C[r * 3 + 1] * d[1] + C[r * 3 + 2] * d[2]), 0);
    if (least > 0.5 * ((tr - least) / 2)) spread = null;
  }
  // The other way to it: the face's mesh summed as a flat area (each triangle's area along its normal) points along
  // the axis of a face that goes round it with flat round rims - a dome, a vase, a ring's round - whatever the mesh.
  // (The normals' spread is thrown off where the mesh is uneven: a dome's axis came out 0.6 degrees off, a vase's
  // 1.3, and a ring's (torus) normals go every way, so a line across it was given as its axis.)
  let sum: Vec3 = [0, 0, 0];
  let area = 0;
  for (let k = g.start; k + 2 < g.start + g.count; k += 3) {
    const [p0, p1, p2] = [0, 1, 2].map((j) => at(b.positions, b.indices[k + j]));
    const c = cross(sub(p1, p0), sub(p2, p0));
    sum = add(sum, c);
    area += len(c);
  }
  const flat: Vec3 | null = len(sum) > 1e-3 * area ? norm(sum) : null;
  // The point on the axis: nearest every normal line, across the axis.
  const through = (d: Vec3): Vec3 | null => {
    const A = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    const rhs: Vec3 = [0, 0, 0];
    for (let i = 0; i < ns.length; i++) {
      const u0 = sub(ns[i], scale(d, dot(ns[i], d)));
      if (len(u0) < 1e-6) continue;
      const u = norm(u0);
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++) {
          const M = (r === c ? 1 : 0) - u[r] * u[c] - d[r] * d[c];
          A[r * 3 + c] += M;
          rhs[r] += M * ps[i][c];
        }
    }
    // (Along the axis it is free: held at the face's middle.)
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) A[r * 3 + c] += d[r] * d[c] * ns.length;
    for (let r = 0; r < 3; r++) rhs[r] += d[r] * dot(d, info.center) * ns.length;
    return solve3(A, rhs);
  };
  // Every normal line of a round face crosses its axis: how far the worst one misses the line found, by the face's
  // size. Of the two ways, the one they miss least - and none at all if they miss both.
  let best: { origin: Vec3; dir: Vec3; miss: number } | null = null;
  const tryWay = (d: Vec3 | null) => {
    const o = d && through(d);
    if (!d || !o) return;
    const size = Math.max(...ps.map((p) => len(sub(p, o))), 1e-9);
    let miss = 0;
    for (let i = 0; i < ns.length; i++) {
      const w = cross(ns[i], d);
      if (len(w) >= 1e-3) miss = Math.max(miss, Math.abs(dot(sub(ps[i], o), w)) / len(w) / size);
    }
    // (A ball's normal lines all cross at its middle, whichever way: the flat area says which way a dome faces.)
    if (info.type === "SPHERE" && d === spread && flat) miss = Infinity;
    if (miss <= 1e-3 && (!best || miss < best.miss)) best = { origin: o, dir: d, miss };
  };
  for (const d of [spread, flat]) tryWay(d);
  // Neither way: the one line every normal line crosses. (A bent pipe's elbow - part of a ring - was refused: its
  // normals go every way round the tube, and its open ends tip the flat area off the axis. Not for a ball: every line
  // through its middle would do.)
  if (!best && info.type !== "SPHERE") tryWay(meetsAll(ns, ps, info.center));
  return best && { origin: (best as { origin: Vec3 }).origin, dir: (best as { dir: Vec3 }).dir };
}

/**
 * The way of the line that crosses every one of the lines through `ps` along `ns`: two lines cross when
 * d1 . (p2 x d2) + d2 . (p1 x d1) = 0, which is linear in the line sought, so it is the least way of a 6 x 6 sum
 * (found by turning it to diagonal). Null when no one line does it.
 */
function meetsAll(ns: Vec3[], ps: Vec3[], mid: Vec3): Vec3 | null {
  const M = Array.from({ length: 6 }, () => [0, 0, 0, 0, 0, 0]);
  for (let i = 0; i < ns.length; i++) {
    const a = [...cross(sub(ps[i], mid), ns[i]), ...ns[i]];
    for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) M[r][c] += a[r] * a[c];
  }
  const V = Array.from({ length: 6 }, (_, r): number[] => [0, 1, 2, 3, 4, 5].map((c) => (r === c ? 1 : 0)));
  for (let sweep = 0; sweep < 50; sweep++) {
    let offd = 0;
    for (let p = 0; p < 6; p++) for (let q = p + 1; q < 6; q++) offd += M[p][q] ** 2;
    if (offd < 1e-30) break;
    for (let p = 0; p < 6; p++)
      for (let q = p + 1; q < 6; q++) {
        if (Math.abs(M[p][q]) < 1e-300) continue;
        const th = (M[q][q] - M[p][p]) / (2 * M[p][q]);
        const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < 6; k++) {
          const [mkp, mkq] = [M[k][p], M[k][q]];
          M[k][p] = c * mkp - s * mkq;
          M[k][q] = s * mkp + c * mkq;
        }
        for (let k = 0; k < 6; k++) {
          const [mpk, mqk] = [M[p][k], M[q][k]];
          M[p][k] = c * mpk - s * mqk;
          M[q][k] = s * mpk + c * mqk;
        }
        for (let k = 0; k < 6; k++) {
          const [vkp, vkq] = [V[k][p], V[k][q]];
          V[k][p] = c * vkp - s * vkq;
          V[k][q] = s * vkp + c * vkq;
        }
      }
  }
  const order = [0, 1, 2, 3, 4, 5].sort((x, y) => M[x][x] - M[y][y]);
  // (Two ways nearly as good: no one line - a ball, a flat sheet.)
  if (M[order[1]][order[1]] <= 1e-6 * Math.max(M[order[5]][order[5]], 1e-300)) return null;
  const d: Vec3 = [V[0][order[0]], V[1][order[0]], V[2][order[0]]];
  return len(d) > 1e-6 ? norm(d) : null;
}

function solve3(A: number[], b: Vec3): Vec3 | null {
  const det = (m: number[]) => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
  const D = det(A);
  if (Math.abs(D) < 1e-12) return null;
  const col = (k: number) => A.map((v, i) => (i % 3 === k ? b[Math.floor(i / 3)] : v));
  return [det(col(0)) / D, det(col(1)) / D, det(col(2)) / D];
}

/**
 * Construct → Point: a construction point, where a tap puts it - on a corner, an edge's end or middle, a round edge's
 * centre, a face's middle (as the model's snaps offer them), or typed; a second tap puts it halfway between the two.
 */
export class ConstructPointOp extends FeatureOp<ConstructPointFeature> {
  readonly id = "cpoint";
  private pts: (Vec3 | null)[] = [null, null];
  constructor(app: AppContext, existing?: ConstructPointFeature) {
    super(app, existing ?? { ...app.store.newIdentity("cpoint", "Point"), type: "cpoint", at: [0, 0, 0], kind: "free" }, existing);
    if (existing) this.pts[0] = existing.at;
    this.slots = [
      pointSlot(app, "Where", () => this.pts[0], (p) => ((this.pts[0] = p), this.sync())),
      { ...pointSlot(app, "Halfway to (optional)", () => this.pts[1], (p) => ((this.pts[1] = p), this.sync())), filled: () => true },
    ];
  }
  private sync(): void {
    const [a, b] = this.pts;
    if (!a) return;
    this.feature.at = b ? scale(add(a, b), 0.5) : a;
    this.feature.kind = b ? "between" : "free";
  }
  protected hint(): string {
    return "Tap where the point goes - a corner, an edge, a centre - or type X / Y / Z. Tap a second point to put it halfway between.";
  }
  protected items(): PanelItem[] {
    return [this.num("X", "at.0", "length"), this.num("Y", "at.1", "length"), this.num("Z", "at.2", "length")];
  }
}
