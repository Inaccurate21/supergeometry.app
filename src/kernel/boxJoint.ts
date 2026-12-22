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
