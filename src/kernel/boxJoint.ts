// Finger (box) and dovetail joints between two plates that overlap where they meet (each modelled reaching through
// the corner). The overlap is cut into `count` pieces along its longest side, taken in turn by the first plate and
// the second: each plate keeps its own pieces and loses the other's. Dovetails: the first plate's pieces (the tails)
// widen towards its end at the angle, so the joint only comes apart one way. A clearance leaves that gap between
// them. Here only the pieces' outlines; the engine makes the solids. Our own.
import type { Vec3 } from "../doc/types";

export interface JointPiece {
  /** A four-sided outline, flat... */
  pts: Vec3[];
  /** ...pushed this far to make the piece (through the whole overlap). */
  along: Vec3;
}

export interface JointPlan {
  /** The axes (0 x, 1 y, 2 z): along the joint, the tails' taper, through. */
  u: number;
  v: number;
  w: number;
  /** The first plate's pieces made bigger by half the clearance: cut from the second plate. */
  cutB: JointPiece[];
  /** The first plate's pieces made smaller by half the clearance: what it keeps of the overlap. */
  keepA: JointPiece[];
  /** Each piece's width along the joint. */
  pitch: number;
}

/**
 * `tabs`: tabs and slots instead (a shelf in a side, a plate standing on a base): the first plate keeps `count` tabs of
 * `tabs.width` spread evenly along the overlap, and nothing at its ends - the second plate gets a closed slot for each.
 */
export function jointPlan(ov: [Vec3, Vec3], aBox: [Vec3, Vec3], count: number, clearance: number, angle = 0, tabs?: { width: number }): JointPlan {
  const [lo, hi] = ov;
  const size = [0, 1, 2].map((k) => hi[k] - lo[k]);
  if (size.some((x) => !(x > 1e-6))) throw new Error("The two bodies must overlap where they meet: model each one reaching through the corner");
  const n = Math.round(count);
  if (tabs ? !(n >= 1) : !(n >= 2)) throw new Error(tabs ? "At least 1 tab" : "A joint needs at least 2 fingers");
  const u = [0, 1, 2].reduce((a, k) => (size[k] > size[a] ? k : a), 0);
  const rest = [0, 1, 2].filter((k) => k !== u);
  // The taper runs the way the first plate carries on past the overlap (across the second plate's thickness).
  const past = (k: number) => Math.max(aBox[1][k] - hi[k], lo[k] - aBox[0][k]);
  const v = past(rest[0]) >= past(rest[1]) ? rest[0] : rest[1];
  const w = rest[0] === v ? rest[1] : rest[0];
  // Its end: the side of the overlap it does not carry on past - where its tails are widest.
  const endHi = aBox[1][v] - hi[v] < lo[v] - aBox[0][v];
  const t = Math.tan((angle * Math.PI) / 180);
  const s = size[u] / n;
  const vm = (lo[v] + hi[v]) / 2;
  const at = (uu: number, vv: number, ww: number): Vec3 => {
    const p: Vec3 = [0, 0, 0];
    p[u] = uu;
    p[v] = vv;
    p[w] = ww;
    return p;
  };
  const along: Vec3 = [0, 0, 0];
  along[w] = size[w] + 2;
  const pieces = (g: number): JointPiece[] => {
    const out: JointPiece[] = [];
    const [v0, v1] = [lo[v] - 1, hi[v] + 1];
    if (tabs) {
      // Each tab in the middle of its share of the length.
      const ww = lo[w] - 1;
      for (let i = 0; i < n; i++) {
        const c = lo[u] + (i + 0.5) * s;
        const L = c - tabs.width / 2 - g;
        const R = c + tabs.width / 2 + g;
        out.push({ pts: [at(L, v0, ww), at(R, v0, ww), at(R, v1, ww), at(L, v1, ww)], along });
      }
      return out;
    }
    // (How much wider the tail is at v than at the middle, on each side.)
    const d = (vv: number) => t * (vv - vm) * (endHi ? 1 : -1);
    for (let i = 0; i < n; i += 2) {
      const L = (vv: number) => (i === 0 ? lo[u] - 1 : lo[u] + i * s - d(vv) - g);
      const R = (vv: number) => (i + 1 >= n ? hi[u] + 1 : lo[u] + (i + 1) * s + d(vv) + g);
      const ww = lo[w] - 1;
      out.push({ pts: [at(L(v0), v0, ww), at(R(v0), v0, ww), at(R(v1), v1, ww), at(L(v1), v1, ww)], along });
    }
    return out;
  };
  if (tabs && !(tabs.width > 0 && tabs.width + clearance < s)) throw new Error(`A tab is from 0 to ${(s - clearance).toFixed(2)} mm wide here (the length shared by the tabs, less the clearance)`);
  return { u, v, w, cutB: pieces(clearance / 2), keepA: pieces(-clearance / 2), pitch: s };
}

/** A box between two corners, and round ends (cylinders) along `v`, which together make a tenon or its mortise. */
export interface TenonSolid {
  box: [Vec3, Vec3];
  /** Round ends: a cylinder's axis start, its direction (length included) and radius. */
  ends: { at: Vec3; along: Vec3; r: number }[];
}

export interface TenonPlan {
  /** Axes: along the tenon's width (u), the way the rail goes in (v), across its thickness (w). */
  u: number;
  v: number;
  w: number;
  /** What the rail keeps of the overlap, and what is cut from the stile (bigger by the clearance). */
  keepA: TenonSolid;
  cutB: TenonSolid;
  /** Its sizes: width along u, thickness along w, how deep. */
  width: number;
  thick: number;
  depth: number;
  through: boolean;
}

/**
 * A mortise and tenon between a rail (the first body) and a stile (the second), the rail's end modelled reaching into
 * or through the stile. The tenon is in the middle of the rail's thickness (`thick`, missing: a third of it), with
 * `shoulder` left each side along the rail's width (missing: an eighth of it); `depth` how far it goes in (missing or
 * past the stile: through). `rounded`: its ends round, as a router bit leaves a mortise. The clearance is split
 * between both sides. Our own.
 */
export function tenonPlan(ov: [Vec3, Vec3], aBox: [Vec3, Vec3], bBox: [Vec3, Vec3], o: { thick?: number; shoulder?: number; depth?: number; rounded?: boolean }, clearance: number): TenonPlan {
  const [lo, hi] = ov;
  const size = [0, 1, 2].map((k) => hi[k] - lo[k]);
  if (size.some((x) => !(x > 1e-6))) throw new Error("The rail must reach into the stile where they meet: model it going into it");
  // The way in: the axis the rail carries on past the overlap the most.
  const past = (k: number) => Math.max(aBox[1][k] - hi[k], lo[k] - aBox[0][k]);
  const v = [0, 1, 2].reduce((a, k) => (past(k) > past(a) ? k : a), 0);
  const rest = [0, 1, 2].filter((k) => k !== v);
  // Across the rail's thickness: the thinner of the two left.
  const w = size[rest[0]] <= size[rest[1]] ? rest[0] : rest[1];
  const u = w === rest[0] ? rest[1] : rest[0];
  const T = o.thick ?? size[w] / 3;
  const sh = o.shoulder ?? size[u] / 8;
  const W = size[u] - 2 * sh;
  if (!(T > 0 && T < size[w] - 1e-6)) throw new Error(`The tenon is from 0 to ${size[w].toFixed(2)} mm thick here (the rail's thickness)`);
  if (!(sh >= 0 && W > 0)) throw new Error(`The shoulders leave no tenon: less than ${(size[u] / 2).toFixed(2)} mm each`);
  if (o.rounded && W < T) throw new Error("A tenon with round ends must be wider than it is thick");
  const full = size[v];
  const depth = o.depth && o.depth > 0 ? Math.min(o.depth, full) : full;
  // The rail comes from the high side when it carries on past hi.
  const fromHi = aBox[1][v] - hi[v] >= lo[v] - aBox[0][v];
  // Through: all the way to the stile's far face (the rail modelled reaching that far, and no depth short of it).
  const far = fromHi ? Math.abs(lo[v] - bBox[0][v]) : Math.abs(hi[v] - bBox[1][v]);
  const through = depth >= full - 1e-6 && far < 1e-6;
  const entry = fromHi ? hi[v] : lo[v];
  const dir = fromHi ? -1 : 1;
  const uc = (lo[u] + hi[u]) / 2;
  const wc = (lo[w] + hi[w]) / 2;
  const solid = (g: number, bottom: number): TenonSolid => {
    const hw = W / 2 + g;
    const ht = T / 2 + g;
    // (Past the entry by 1, and through the far side when it goes through: the cut cleanly opens both faces.)
    const v0 = entry - dir;
    const v1 = through ? entry + dir * (full + 1) : entry + dir * (depth + bottom);
    const a: Vec3 = [0, 0, 0];
    const b: Vec3 = [0, 0, 0];
    const r = o.rounded ? ht : 0;
    a[u] = uc - hw + r;
    b[u] = uc + hw - r;
    a[w] = wc - ht;
    b[w] = wc + ht;
    a[v] = Math.min(v0, v1);
    b[v] = Math.max(v0, v1);
    const ends: TenonSolid["ends"] = [];
    if (r > 0)
      for (const c of [a[u], b[u]]) {
        const at: Vec3 = [0, 0, 0];
        at[u] = c;
        at[w] = wc;
        at[v] = a[v];
        const along: Vec3 = [0, 0, 0];
        along[v] = b[v] - a[v];
        ends.push({ at, along, r });
      }
    return { box: [a, b], ends };
  };
  return { u, v, w, keepA: solid(-clearance / 2, -clearance / 2), cutB: solid(clearance / 2, clearance / 2), width: W, thick: T, depth, through };
}
