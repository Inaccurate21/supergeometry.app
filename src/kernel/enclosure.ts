// The shapes of the enclosure tools: a screw boss, a rib, a lip and its groove, a snap hook and its slot.
// Each takes the body as it is and gives it back with the detail added (or cut): the engine says where.

import { plainArea as measureArea, plainVolume as measureVolume } from "./ocFree";
import { basicFaceExtrusion, cast, getOC, makeCylinder, makeFace, makePolygon, makeVertex, Vector, type Face, type Shape3D, type Wire } from "replicad";
import { since, type BossFeature, type LipFeature, type PocketFeature, type RibFeature, type SnapFeature, type Vec3 } from "../doc/types";
import { add, cross, dist, dot, norm, scale, sub, xDirFor } from "../geom";
import { subShapes } from "./health";
import { measureArea as trueArea } from "./ocFree";
import { healthOf, isHealthy } from "./repair";

/** How near a face the inside test calls a point outside: points less deep than this read as not inside. */
const ON = 1e-3;

/** Which of the points are inside the solid (or any of its solids). */
function inside(s: Shape3D, at: Vec3[]): boolean[] {
  const oc = getOC();
  const out = at.map(() => false);
  for (const solid of subShapes(s, "SOLID")) {
    const d = new oc.BRepExtrema_DistShapeShape();
    try {
      d.LoadS1(solid);
      at.forEach((q, k) => {
        if (out[k]) return;
        const point = makeVertex(q);
        d.LoadS2(point.wrapped);
        d.Perform();
        if (d.IsDone() && d.InnerSolution()) out[k] = true;
      });
    } finally {
      d.delete();
    }
  }
  return out;
}

const pieces = (s: Shape3D): Shape3D[] => subShapes(s, "SOLID").map((x) => cast(x) as Shape3D);
/** A flat outline pushed along a line. */
const prism = (pts: Vec3[], along: Vec3): Shape3D => basicFaceExtrusion(makePolygon(pts), new Vector(along)) as Shape3D;
/** `ref` turned round `out` by degrees. */
const turned = (ref: Vec3, out: Vec3, deg: number): Vec3 => {
  const a = (deg * Math.PI) / 180;
  return norm(add(scale(ref, Math.cos(a)), scale(cross(out, ref), Math.sin(a))));
};
const reachOf = (body: Shape3D): number => {
  const [lo, hi] = body.boundingBox.bounds as [Vec3, Vec3];
  return Math.max(1, dist(lo, hi));
};

// ------------------------------------------------------------------ boss

export function bossFault(f: BossFeature): string | null {
  if (!(f.diameter > 0)) return "The boss's diameter must be more than 0";
  if (!(f.height > 0)) return "The boss's height must be more than 0";
  if (f.hole > 0 && !(f.hole < f.diameter)) return "The hole must be narrower than the boss";
  if (f.hole > 0 && !(f.holeDepth > 0)) return "The hole's depth must be more than 0";
  if (f.ribs > 0 && !(f.ribThickness > 0 && f.ribReach > 0)) return "The ribs' thickness and length must be more than 0";
  return null;
}

/**
 * Whether a boss's foot hangs off the body all the way round: not one spot of its rim has the body under it. (A
 * diameter far bigger than the face was taken, the post standing out over every edge of it. Half on and half off is
 * how a corner post is placed, so that is let be.)
 */
export function bossOverhangs(body: Shape3D, f: BossFeature, at: Vec3, out: Vec3): boolean {
  const R = f.diameter / 2;
  const u = norm(xDirFor(out));
  const v = cross(out, u);
  const eps = Math.max(1e-3, R * 0.02);
  // (Its middle off the body: said by the boss itself.)
  if (!inside(body, [sub(at, scale(out, eps))])[0]) return false;
  const rim = Array.from({ length: 36 }, (_, k) => {
    const a = (2 * Math.PI * k) / 36;
    return sub(add(at, add(scale(u, R * 0.98 * Math.cos(a)), scale(v, R * 0.98 * Math.sin(a)))), scale(out, eps));
  });
  return !inside(body, rim).some((x) => x);
}

/**
 * A post for a screw standing on a flat face at `at` (`out`: the way out of the body there), a hole down its
 * middle, and ribs round its foot that stop at a wall they meet.
 */
export function bossOn(body: Shape3D, f: BossFeature, at: Vec3, out: Vec3): Shape3D {
  const R = f.diameter / 2;
  const r = Math.max(0, f.hole) / 2;
  const h = f.height;
  if (!inside(body, [sub(at, scale(out, Math.max(1e-3, R * 0.02)))])[0]) throw new Error("The boss is off the body there: drag it onto the face.");
  let post = makeCylinder(R, h, at, out) as Shape3D;
  const n = Math.max(0, Math.min(8, Math.round(f.ribs || 0)));
  if (n > 0) {
    const t = f.ribThickness;
    const top = h * 0.75;
    const land = Math.min(top, Math.max(0.4, top * 0.1));
    const from = (R + r) / 2;
    const u0 = norm(xDirFor(out));
    for (let k = 0; k < n; k++) {
      const d = turned(u0, out, (f.ribAngle ?? 0) + (360 * k) / n);
      const v = cross(out, d);
      // As far as its length, or to the wall in its way (a little into it, to be one piece with it).
      const z = land / 2;
      const p = (s: number): Vec3 => add(add(at, scale(d, s)), scale(out, z));
      const N = 32;
      const far = (i: number) => R + (f.ribReach * i) / N;
      const hit = inside(body, Array.from({ length: N }, (_, i) => p(far(i + 1))));
      let reach = f.ribReach;
      const j = hit.indexOf(true);
      if (j >= 0) {
        let [lo, hi] = [far(j), far(j + 1)];
        for (let i = 0; i < 12; i++) {
          const m = (lo + hi) / 2;
          if (inside(body, [p(m)])[0]) hi = m;
          else lo = m;
        }
        reach = hi - R + Math.min(0.2, t / 2);
      }
      // No further than the face goes under it. (By the edge of a plate a rib ran on past it, a fin standing out
      // into the air beside the part.)
      const eps = Math.max(1e-3, t * 0.02);
      const under = (s: number): Vec3 => sub(add(at, scale(d, s)), scale(out, eps));
      const gone = inside(body, Array.from({ length: N }, (_, i) => under(far(i + 1)))).indexOf(false);
      if (gone >= 0) {
        let [lo, hi] = [far(gone), far(gone + 1)];
        for (let i = 0; i < 12; i++) {
          const m = (lo + hi) / 2;
          if (inside(body, [under(m)])[0]) lo = m;
          else hi = m;
        }
        reach = Math.min(reach, lo - R);
      }
      if (!(reach > 1e-3)) continue;
      const q = (s: number, up: number): Vec3 => add(add(add(at, scale(d, s)), scale(out, up)), scale(v, -t / 2));
      post = post.fuse(prism([q(from, 0), q(R + reach, 0), q(R + reach, land), q(from, top)], scale(v, t))) as Shape3D;
    }
  }
  let made = body.fuse(post) as Shape3D;
  // A post whose side just touches a wall (6 across, 3 from it) came out of the join unsound: made a hair wider,
  // 0.0001 mm, it runs into the wall and is one piece with it.
  if (!isHealthy(healthOf(made))) {
    const wider = post.fuse(makeCylinder(R + Math.max(1e-4, R * 1e-5), h, at, out) as Shape3D) as Shape3D;
    const again = body.fuse(wider) as Shape3D;
    if (isHealthy(healthOf(again))) [post, made] = [wider, again];
  }
  // A post standing wholly in solid material (put on the middle of a floor a pillar stands on) added nothing: the body
  // stayed as it was, or got only the hole, with no word.
  if (!(measureVolume(made) - measureVolume(body) > Math.abs(measureVolume(post)) * 1e-6)) throw new Error("The boss would stand inside solid material there (something is in its way over that spot): move it onto open space on the face.");
  if (r > 0) {
    const over = Math.max(1e-3, r * 0.02);
    // A hole deeper than the post goes on into the face under it: it must end in material there. (A post made
    // shorter, its hole's depth left as it was, drilled out through the bottom of the box, with no word.)
    if (f.holeDepth > h) {
      const u = norm(xDirFor(out));
      const w = cross(out, u);
      const end = add(at, scale(out, h - f.holeDepth - over));
      const ring = [end, ...[u, w, scale(u, -1), scale(w, -1)].map((d) => add(end, scale(d, r)))];
      if (inside(body, ring).some((x) => !x)) throw new Error(`The hole goes out through the face under the post: make it less deep (the post is ${+h.toFixed(2)} tall).`);
    }
    made = made.cut(makeCylinder(r, f.holeDepth + over, add(at, scale(out, h - f.holeDepth)), out) as Shape3D) as Shape3D;
  }
  return made;
}

// ------------------------------------------------------------------ snap fit

export function snapFault(f: SnapFeature): string | null {
  if (!(f.width > 0)) return "The width must be more than 0";
  if (!(f.hookHeight > 0)) return "The hook's height must be more than 0";
  if (!(f.overhang > 0)) return "The hook's overhang must be more than 0";
  if (f.kind === "hook" && !((f.length ?? 0) > 0 && (f.thickness ?? 0) > 0)) return "The arm's length and thickness must be more than 0";
  if (!(f.clearance >= 0)) return "The clearance cannot be less than 0";
  return null;
}

/**
 * A hook: an arm standing on the face at `at`, a nose at its end facing `angle` round the face (flat underneath,
 * to hold; sloped on top, to slide in). A slot: the pocket in a wall that the nose springs into, the hook's size
 * and a clearance all round.
 */
/** What is wrong with a pocket's sizes, or null. */
export function pocketFault(f: PocketFeature): string | null {
  if (!(f.width > 0)) return "The pocket's width must be more than 0";
  if (!(f.depth > 0)) return "The pocket's depth must be more than 0";
  if (!(f.clearance >= 0)) return "The pocket's clearance can't be less than 0";
  if (f.slot !== undefined && !(f.slot >= 0)) return "The slot's length can't be less than 0";
  if (f.hole !== undefined && !(f.hole >= 0)) return "The hole can't be less than 0 across";
  if ((f.hole ?? 0) >= f.width + 2 * f.clearance) return "The screw's hole must be narrower than the pocket";
  return null;
}

/**
 * A pocket (PocketFeature) cut into the body at `at` on a flat face facing `out`: round, hex (its flats `width`
 * apart) or square, the clearance all round, `depth` in; a slot from it out sideways along the turned direction, as
 * deep and as wide; a hole for the screw from its floor on through the body.
 */
export function pocketOn(body: Shape3D, f: PocketFeature, at: Vec3, out: Vec3): Shape3D {
  const c = f.clearance;
  const W = f.width + 2 * c;
  const u = turned(norm(xDirFor(out)), out, f.angle ?? 0);
  const v = cross(out, u);
  if (!inside(body, [sub(at, scale(out, Math.min(f.depth, W) * 0.05))])[0]) throw new Error("The pocket is off the body there: drag it onto the face.");
  // (From a hair above the face, so the cut opens it cleanly.)
  const over = Math.max(1e-3, W * 0.01);
  const top = add(at, scale(out, over));
  const p = (x: number, y: number): Vec3 => add(add(top, scale(u, x)), scale(v, y));
  const down = scale(out, -(f.depth + over));
  let tool: Shape3D;
  if (f.kind === "round") tool = makeCylinder(W / 2, f.depth + over, top, scale(out, -1)) as Shape3D;
  else if (f.kind === "hex") {
    const R = W / Math.sqrt(3);
    tool = prism(Array.from({ length: 6 }, (_, k) => p(R * Math.cos((k * Math.PI) / 3), R * Math.sin((k * Math.PI) / 3))), down);
  } else tool = prism([p(-W / 2, -W / 2), p(W / 2, -W / 2), p(W / 2, W / 2), p(-W / 2, W / 2)], down);
  if ((f.slot ?? 0) > 0) tool = tool.fuse(prism([p(0, -W / 2), p(f.slot!, -W / 2), p(f.slot!, W / 2), p(0, W / 2)], down)) as Shape3D;
  if ((f.hole ?? 0) > 0) {
    const reach = reachOf(body) * 2 + f.depth;
    tool = tool.fuse(makeCylinder(f.hole! / 2, reach, add(at, scale(out, -f.depth + over)), scale(out, -1)) as Shape3D) as Shape3D;
  }
  const made = body.cut(tool) as Shape3D;
  return made;
}

export function snapOn(body: Shape3D, f: SnapFeature, at: Vec3, out: Vec3): Shape3D {
  const u = turned(norm(xDirFor(out)), out, f.angle ?? 0);
  const v = cross(out, u);
  if (f.kind === "slot") {
    const c = f.clearance;
    const W = f.width + 2 * c;
    const H = f.hookHeight + 2 * c;
    let depth = f.overhang + c;
    if (f.through) {
      const [lo, hi] = body.boundingBox.bounds as [Vec3, Vec3];
      depth = 0;
      for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) depth = Math.max(depth, -dot(sub([x, y, z], at), out));
      // Out through the wall it is in, where its middle comes out of the material, and no further. (Cut on as far
      // as the body goes, a slot on the outside of a box went through the wall across from it too.)
      // Where it comes out at its middle and at its corners: a wall whose other side leans (a tray hollowed with a
      // draft) is thicker at one edge of the slot, and cut to the middle's depth only, a skin was left across that
      // edge. The corners count when they come out through one flat side with the middle (a corner over a wall
      // that meets this one would run on along it).
      const N = 128;
      const reach = depth + Math.max(W, H);
      const exit = (from: Vec3): number => {
        const pt = (s: number): Vec3 => sub(from, scale(out, s));
        const j = inside(body, Array.from({ length: N }, (_, i) => pt((reach * (i + 1)) / N))).indexOf(false);
        if (j < 0) return reach + 1;
        let [a, b] = [(reach * j) / N, (reach * (j + 1)) / N];
        for (let i = 0; i < 16; i++) {
          const m = (a + b) / 2;
          if (inside(body, [pt(m)])[0]) a = m;
          else b = m;
        }
        return b;
      };
      const corner = (a: number, b: number): Vec3 => add(add(at, scale(u, a)), scale(v, b));
      const [mid, c1, c2, c3, c4] = [at, corner(-H / 2, -W / 2), corner(H / 2, -W / 2), corner(H / 2, W / 2), corner(-H / 2, W / 2)].map(exit);
      const tol = Math.max(1e-3, Math.min(W, H) * 0.02);
      // Its middle in a wall that meets this one (a slot at a corner of a box): straight on from there is along that
      // wall, and the slot was cut as a channel down its whole length. Its corners clear of that wall come out
      // through this one, at well under half the depth.
      const shallow = Math.min(c1, c2, c3, c4);
      if (shallow <= reach && mid > 2 * shallow + tol) throw new Error("The slot's middle is inside a wall that meets this one, so it would cut along that wall: move the slot clear of it.");
      const flatSide = mid <= reach && Math.abs(c1 + c3 - 2 * mid) <= tol && Math.abs(c2 + c4 - 2 * mid) <= tol;
      const deepest = flatSide ? Math.max(mid, c1, c2, c3, c4) : mid;
      // The inside test calls a point within 0.001 of a face outside, so where it comes out is found that much short:
      // that is added back, and then a hundredth of the slot's size past. (Counted from the point found, a slot under
      // a tenth of a mm across ended right at the far face of its wall, and a slot of any size cut into a floor beside
      // it by a different share of its size.)
      depth = deepest > reach ? deepest : deepest + (since(f, 4) ? ON + Math.min(W, H) * 0.01 : Math.max(1e-3, Math.min(W, H) * 0.01));
    }
    const over = Math.max(1e-3, Math.min(W, H) * 0.01);
    const p = (a: number, b: number): Vec3 => add(add(add(at, scale(u, a)), scale(v, b)), scale(out, over));
    const made = body.cut(prism([p(-H / 2, -W / 2), p(H / 2, -W / 2), p(H / 2, W / 2), p(-H / 2, W / 2)], scale(out, -(depth + over)))) as Shape3D;
    if (!(measureVolume(body) - measureVolume(made) > 1e-9)) throw new Error("The slot is off the body there: nothing to cut into. Drag it onto the face.");
    return made;
  }
  const t = f.thickness ?? 0;
  const L = f.length ?? 0;
  const o = f.overhang;
  const hh = f.hookHeight;
  if (!inside(body, [sub(at, scale(out, Math.max(1e-3, t * 0.02)))])[0]) throw new Error("The hook is off the body there: drag it onto the face.");
  const p = (a: number, z: number): Vec3 => add(add(add(at, scale(u, a)), scale(out, z)), scale(v, -f.width / 2));
  const arm = prism([p(-t / 2, 0), p(t / 2, 0), p(t / 2, L), p(t / 2 + o, L), p(t / 2 + o, L + hh * 0.25), p(0, L + hh), p(-t / 2, L + hh)], scale(v, f.width));
  const made = body.fuse(arm) as Shape3D;
  // (Standing wholly in solid material it added nothing, with no word.)
  if (!(measureVolume(made) - measureVolume(body) > Math.abs(measureVolume(arm)) * 1e-6)) throw new Error("The hook would stand inside solid material there (something is in its way over that spot): move it onto open space on the face.");
  return made;
}

// ------------------------------------------------------------------ lip

export function lipFault(f: LipFeature): string | null {
  if (!(f.width > 0)) return "The lip's width must be more than 0";
  if (!(f.height > 0)) return "The lip's height must be more than 0";
  if (!(f.clearance >= 0)) return "The clearance cannot be less than 0";
  return null;
}

/**
 * A flat wire moved sideways by `d` in its own plane (`n` its normal). The kernel puts a lone circle moved so back
 * at twice its height off the origin (a rim at 15 up comes back at 30): here it is put back on the wire's plane.
 */
export function offsetFlat(w: Wire, d: number, kind: "arc" | "intersection", n?: Vec3): Wire {
  const out = w.clone().offset2D(d, kind);
  const normal = norm(n ?? (makeFace(w.clone()).normalAt().toTuple() as Vec3));
  const shift = dot(sub(w.startPoint.toTuple() as Vec3, out.startPoint.toTuple() as Vec3), normal);
  return Math.abs(shift) > 1e-9 ? (out.translate(scale(normal, shift)) as Wire) : out;
}

/** Set while a step made before the engine's generation 1 is built: outlines are moved the way they were then. */
let asBefore = false;
export function outlinesAsBefore(on: boolean): void {
  asBefore = on;
}

/** The outline moved out (`grow`) or in by `d` in its plane: of the two ways the kernel can move it, the bigger or the smaller. */
function moved(w: Wire, d: number, grow: boolean, n?: Vec3): Face | null {
  if (asBefore) {
    let best: { face: Face; area: number } | null = null;
    for (const s of [d, -d]) {
      try {
        const face = makeFace(offsetFlat(w, s, "intersection", n));
        const area = measureArea(face);
        if (!(area > 0)) continue;
        if (!best || (grow ? area > best.area : area < best.area)) best = { face, area };
      } catch {
        // (Moved in past its middle: nothing left that way.)
      }
    }
    return best?.face ?? null;
  }
  // (Only a way that really grew or shrank it counts, and the corners met round where they cannot be met sharp: the
  // opening of a hollowed loft, a ring of fitted curves, moved out with sharp corners came back as nothing, the way in
  // was taken as the bigger, and a lip inside it "came out with nothing in it".)
  let a0 = 0;
  try {
    a0 = Math.abs(measureArea(makeFace(w.clone())));
  } catch {
    // (No face to measure: either way counts.)
  }
  for (const kind of ["intersection", "arc"] as const) {
    let best: { face: Face; area: number } | null = null;
    for (const s of [d, -d]) {
      try {
        const face = makeFace(offsetFlat(w, s, kind, n));
        const area = measureArea(face);
        if (!(area > 0) || (a0 > 0 && (grow ? !(area > a0) : !(area < a0)))) continue;
        if (!best || (grow ? area > best.area : area < best.area)) best = { face, area };
      } catch {
        // (Moved in past its middle: nothing left that way.)
      }
    }
    if (best) return best.face;
  }
  return null;
}

/**
 * A flat face grown (d > 0) or shrunk (d < 0) by |d| all round: its outline moved out or in, its holes the other
 * way (a hole that closes up goes). Null when it shrinks away to nothing.
 */
export function faceOffset(face: Face, d: number, n?: Vec3): Face | null {
  const outer = moved(face.clone().outerWire(), Math.abs(d), d > 0, n);
  // (Shrunk past its middle, the kernel's only answer is the outline moved out: none.)
  const was = outer && measureArea(makeFace(face.clone().outerWire()));
  if (!outer || !was || (d < 0 ? measureArea(outer) >= was : measureArea(outer) <= was)) return null;
  const holes: Wire[] = [];
  for (const h of face.clone().innerWires()) {
    const m = moved(h, Math.abs(d), d < 0, n);
    if (m) holes.push(m.outerWire());
  }
  return holes.length ? makeFace(outer.outerWire(), holes) : outer;
}

/**
 * How much the walls along a rim's edge (`w`) lean off square to the rim (normal `n`): the most, as the run over one
 * mm of depth (0 for upright walls; at most 1, 45 degrees).
 */
function leanOver(body: Shape3D, w: Wire, n: Vec3): number {
  const edges = w.edges;
  let most = 0;
  for (const g of body.faces) {
    if (!g.edges.some((x) => edges.some((e) => e.isSame(x)))) continue;
    try {
      const c = Math.abs(dot(norm(g.normalAt().toTuple() as Vec3), n));
      // (The rim itself, or a flat face beside it.)
      if (c > 0.999) continue;
      most = Math.max(most, c / Math.sqrt(1 - c * c));
    } catch {
      // (No normal there: as upright.)
    }
  }
  return Math.min(most, 1);
}

/**
 * A lip along a rim (the flat face on top of a wall): a band of the rim's own shape, `width` wide, on the side of
 * the opening or the outside, raised by `height`. A groove: the same band cut into the rim, a clearance wider and
 * deeper - what the other half's lip sits in.
 */
/** The start of what a lip says on a face with no opening, and a rib whose lines are inside the body. */
export const NO_OPENING = "That face does not go round an opening";
export const LINES_INSIDE = "The lines are inside the body";

export function lipOn(body: Shape3D, faces: Face[], f: LipFeature, notes?: string[]): Shape3D {
  const groove = f.kind === "groove";
  const w = f.width + (groove ? f.clearance : 0);
  const h = f.height + (groove ? f.clearance : 0);
  let made = body;
  // Where the band is wider than the wall: past the wall's other side (kept, and said once the band is made).
  const wide: Vec3[] = [];
  for (const face of faces) {
    const n = norm(face.normalAt().toTuple() as Vec3);
    const over = Math.max(1e-3, h * 0.01);
    // The rim's own shape, as tall as the lip (a groove: from a hair over the rim down into it).
    const slab = groove ? (basicFaceExtrusion(face.clone().translate(scale(n, over)), new Vector(scale(n, -(h + over)))) as Shape3D) : (basicFaceExtrusion(face.clone(), new Vector(scale(n, h))) as Shape3D);
    const whole = measureVolume(slab);
    const tall = (g: Face): Shape3D => basicFaceExtrusion(g.translate(scale(n, -(h + 1))), new Vector(scale(n, 2 * (h + 1)))) as Shape3D;
    let band: Shape3D | null = null;
    const past: Shape3D[] = [];
    // A groove beside a leaning wall (a drafted box or tray): cut straight down, it left a thin wedge of the wall
    // standing beside it, a ring round the outside or a fin round the opening. It reaches past the rim's edge as far
    // as the wall leans over the groove's depth, so the wall goes with it.
    const sunk = (g: Face): Shape3D => basicFaceExtrusion(g.translate(scale(n, over)), new Vector(scale(n, -(h + over)))) as Shape3D;
    const beyond: Shape3D[] = [];
    if (f.side === "inside") {
      const holes = face.clone().innerWires();
      if (!holes.length) throw new Error(`${NO_OPENING}: tap the rim of a hollow body (or set the side to Outside).`);
      for (const hole of holes) {
        const grown = moved(hole, w, true);
        if (!grown) throw new Error("The lip could not follow the rim's shape");
        past.push(tall(grown.clone() as Face).cut(tall(makeFace(face.clone().outerWire()))) as Shape3D);
        const part = slab.intersect(tall(grown)) as Shape3D;
        band = band ? (band.fuse(part) as Shape3D) : part;
        const lean = groove ? leanOver(body, hole, n) * h : 0;
        const less = lean > 1e-6 ? moved(hole, lean + 1e-3, false) : null;
        if (less) beyond.push(sunk(makeFace(hole.clone())).cut(sunk(less)) as Shape3D);
      }
    } else {
      // A rim at two heights (a wall lower along one side) is faces that each stop at the step, not rings: moved in
      // from its outline, the band ran along both sides of the wall and across the step's ends, with no word. Such
      // a face has the body just past its outline (the floor under the opening, the wall at the step); the top of a
      // plain plate does not.
      if (!face.clone().innerWires().length) {
        const e = Math.min(w, 0.5);
        const wider = moved(face.clone().outerWire(), e, true);
        if (wider) {
          // (Down only as far as the face's own walls go: what lies deeper is what they stand on. A plug standing on
          // a wider plate - a lid's - has the plate past its outline, and was refused.)
          const at = face.center.toTuple() as Vec3;
          const outline = face.clone().outerWire().edges;
          const walls = body.faces.filter((g) => !g.isSame(face) && g.edges.some((x) => outline.some((o) => o.isSame(x))));
          const below = (g: Face): number => {
            const [lo, hi] = g.boundingBox.bounds as [Vec3, Vec3];
            let d = 0;
            for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) d = Math.max(d, -dot(sub([x, y, z], at), n));
            return d;
          };
          const deep = walls.length ? Math.max(...walls.map(below)) : 0;
          const reach = Math.min(body.boundingBox.width + body.boundingBox.height + body.boundingBox.depth, deep > 1e-6 ? deep : Infinity);
          const column = (g: Face): Shape3D => basicFaceExtrusion(g.translate(scale(n, -reach)), new Vector(scale(n, reach + h))) as Shape3D;
          // (From a little way out from the outline: the ring's inside on the walls themselves, the kernel found
          // nothing past a rim stopped by a boss at both ends, and a lip was run along the inside of the wall too.)
          const near = asBefore ? null : moved(face.clone().outerWire(), e / 4, true);
          const past = column(wider).cut(column(near ?? face.clone())) as Shape3D;
          if (measureVolume(past.intersect(body) as Shape3D) > e * e * 1e-2)
            throw new Error(`The rim must go all the way round at one height for an outside ${groove ? "groove" : "lip"}: this face stops at a step or a wall. Tap a rim that closes on itself.`);
        }
      }
      const less = moved(face.clone().outerWire(), w, false);
      if (less) for (const hole of face.clone().innerWires()) past.push(tall(makeFace(hole)).cut(tall(less.clone() as Face)) as Shape3D);
      band = less ? (slab.cut(tall(less)) as Shape3D) : slab;
      const lean = groove ? leanOver(body, face.clone().outerWire(), n) * h : 0;
      const more = lean > 1e-6 ? moved(face.clone().outerWire(), lean + 1e-3, true) : null;
      if (more) beyond.push(sunk(more).cut(sunk(makeFace(face.clone().outerWire()))) as Shape3D);
    }
    if (!band || !(measureVolume(band) > 1e-9)) throw new Error("The lip came out with nothing in it");
    if (measureVolume(band) > whole * 0.999) throw new Error(`The ${groove ? "groove" : "lip"} is as wide as the wall: make it narrower.`);
    // A wall thinner than the band in places (one side of a box made thinner): built, as wide as the wall there.
    const at = face.center.toTuple() as Vec3;
    for (const p of past)
      for (const s of pieces(p))
        if (Math.abs(measureVolume(s)) > 2 * (h + 1) * w * w * 1e-3) {
          const c = s.boundingBox.center as Vec3;
          wide.push(sub(c, scale(n, dot(sub(c, at), n))));
        }
    for (const b of beyond) band = band.fuse(b) as Shape3D;
    const before = pieces(made).length;
    made = (groove ? made.cut(band) : made.fuse(band)) as Shape3D;
    if (groove && pieces(made).length > before) throw new Error("The groove is so deep it cuts the body in two: make it shallower.");
  }
  if (wide.length && notes) {
    const r = (x: number) => +x.toFixed(1);
    const where = wide.slice(0, 3).map((p) => `(${p.map(r).join(", ")})`).join(", ");
    notes.push(`The ${groove ? "groove" : "lip"} is wider than the wall in places, so there it takes the rim's whole width: near ${where}${wide.length > 3 ? " and more" : ""}. Make it narrower than the thinnest wall to keep a step there.`);
  }
  return made;
}

// ------------------------------------------------------------------ rib

export function ribFault(f: RibFeature): string | null {
  if (!(f.thickness > 0)) return "The rib's thickness must be more than 0";
  if (!(f.height > 0)) return "The rib's height must be more than 0";
  return null;
}

/** The loose ends of a path, each with the way the path runs out of it (null: it ends on a curve). */
function looseEnds(wire: Wire): { p: Vec3; dir: Vec3 | null; out: Vec3 }[] {
  const ends: { p: Vec3; other: Vec3; line: boolean; out: Vec3 }[] = [];
  for (const e of wire.edges) {
    const a = e.pointAt(0).toTuple() as Vec3;
    const b = e.pointAt(1).toTuple() as Vec3;
    const line = e.geomType === "LINE";
    // (Which way the curve runs out of each end: along it, for a curve its tangent there.)
    const ta = scale(norm(e.tangentAt(0).toTuple() as Vec3), -1);
    const tb = norm(e.tangentAt(1).toTuple() as Vec3);
    ends.push({ p: a, other: b, line, out: ta }, { p: b, other: a, line, out: tb });
  }
  // (Measured by the whole path: a circle is one edge whose two ends are the same point, and measured by its ends
  // the rounding where it closes counted as two loose ends - its rib came out a filled disc.)
  const [lo, hi] = wire.boundingBox.bounds as [Vec3, Vec3];
  const size = Math.max(1e-9, dist(lo, hi), ...ends.map((x) => dist(x.p, x.other)));
  return ends.filter((x, i) => !ends.some((y, k) => k !== i && dist(x.p, y.p) < size * 1e-6)).map((x) => ({ p: x.p, dir: x.line ? norm(sub(x.p, x.other)) : null, out: x.out }));
}

/**
 * A rib from lines drawn in a sketch: the lines made `thickness` thick. Drawn on a face of the body it rises
 * `height` from it; drawn above the body it goes down to whatever is under it. Its ends that are straight run on
 * to the wall they point at, if there is one.
 * Throws when this body is not the one the lines belong to.
 */
export function ribOn(body: Shape3D, wire: Wire, normal: Vec3, f: RibFeature): Shape3D {
  const n = norm(normal);
  const t = f.thickness;
  const ends = looseEnds(wire);
  // The lines, made thick (a closed shape: a band along it).
  let regions: Face[];
  if (ends.length) {
    try {
      regions = [makeFace(offsetFlat(wire, t / 2, "arc", n))];
      if (!(measureArea(regions[0]) > 0)) throw new Error("empty");
    } catch {
      // (Straight all the way - one line, or lines end to end: the kernel has no plane to move it in. Each line its own strip.)
      regions = wire.edges.map((e) => {
        if (e.geomType !== "LINE") throw new Error("The rib could not follow the lines");
        const a = e.pointAt(0).toTuple() as Vec3;
        const b = e.pointAt(1).toTuple() as Vec3;
        const w = scale(norm(cross(n, sub(b, a))), t / 2);
        return makePolygon([sub(a, w), sub(b, w), add(b, w), add(a, w)]);
      });
    }
  } else {
    const [a, b] = [moved(wire, t / 2, true, n), moved(wire, t / 2, false, n)];
    if (!a) throw new Error("The rib could not follow the lines");
    // (The inner outline goes round the other way to be a hole in the band: as it comes, the face is broken.)
    const ring = (inner: Wire) => makeFace(a.clone().outerWire(), [inner]);
    // (From version 5 the areas are measured exactly: the kernel's plain measure of a face with a spline in its
    // outline is a few tenths of a percent off, so a band along a closed spline never matched, the broken face was
    // taken, and every such rib was refused as damaging the body.)
    const area = since(f, 5) ? trueArea : measureArea;
    const want = b ? area(a) - area(b) : 0;
    let band: Face = a;
    if (b) {
      band = ring(cast(b.clone().outerWire().wrapped.Reversed()) as Wire);
      if (!(Math.abs(area(band) - want) <= 1e-6 * Math.max(1, want))) band = ring(b.clone().outerWire());
    }
    regions = [band];
  }
  const eps = Math.max(2e-3, t * 0.02);
  // Where the lines stand: on the body, over it, or in it - told at a place along them that is not in the body
  // (a line crossing a rib already made has its middle in that rib).
  const along = wire.edges.flatMap((e) => [0.5, 0.3, 0.7, 0.1, 0.9].map((k) => e.pointAt(k).toTuple() as Vec3));
  let mid = along[0];
  let [above, below] = inside(body, [add(mid, scale(n, eps)), sub(mid, scale(n, eps))]);
  for (const q of along) {
    if (!(above && below)) break;
    mid = q;
    [above, below] = inside(body, [add(q, scale(n, eps)), sub(q, scale(n, eps))]);
  }
  // The band round a curve or a corner comes with round ends: cut square, as a straight line's are.
  const square = (part: Shape3D): Shape3D => {
    let out = part;
    for (const end of ends) {
      const w = norm(cross(n, end.out));
      const span = reachOf(part) * 2 + 1;
      const q = (along: number, side: number): Vec3 => add(add(add(end.p, scale(end.out, along)), scale(w, side)), scale(n, -span));
      out = out.cut(prism([q(0, -t), q(t, -t), q(t, t), q(0, t)], scale(n, 2 * span))) as Shape3D;
    }
    return out;
  };
  if (above && below) throw new Error(`${LINES_INSIDE}: draw them on a face of it, or above it.`);
  const E = reachOf(body) * 1.5;
  const parts: Shape3D[] = [];
  let dir: Vec3;
  let deep = 0;
  if (above !== below) {
    // On the body: up from it.
    dir = above ? scale(n, -1) : n;
    for (const region of regions) parts.push(square(basicFaceExtrusion(region, new Vector(scale(dir, f.height))) as Shape3D));
  } else {
    // Above it: down to what is under the lines.
    const [lo, hi] = body.boundingBox.bounds as [Vec3, Vec3];
    const centre = scale(add(lo, hi), 0.5);
    dir = dot(sub(centre, mid), n) < 0 ? scale(n, -1) : n;
    deep = E;
    const samples = wire.edges.flatMap((e) => [0.1, 0.5, 0.9].map((k) => e.pointAt(k).toTuple() as Vec3));
    const kept = regions.flatMap((region) =>
      pieces(square(basicFaceExtrusion(region, new Vector(scale(dir, deep))) as Shape3D).cut(body) as Shape3D).filter((piece) => {
        const near = inside(piece, samples.map((q) => add(q, scale(dir, eps))));
        const far = inside(piece, samples.map((q) => add(q, scale(dir, deep - eps))));
        return near.some(Boolean) && !far.some(Boolean);
      }),
    );
    if (!kept.length) throw new Error("There is nothing under the lines for the rib to stand on.");
    parts.push(...kept);
  }
  if (f.extend !== false) {
    for (const end of ends) {
      if (!end.dir) continue;
      const e = end.dir;
      const w = cross(n, e);
      const q = (along: number, side: number): Vec3 => add(add(end.p, scale(e, along)), scale(w, side));
      const long = prism([q(0, -t / 2), q(E, -t / 2), q(E, t / 2), q(0, t / 2)], scale(dir, deep || f.height));
      const level = deep ? eps : f.height / 2;
      const at = (along: number, down = level): Vec3 => add(add(end.p, scale(e, along)), scale(dir, down));
      const piece = pieces(long.cut(body) as Shape3D).find((x) => inside(x, [at(eps)])[0]);
      if (!piece) continue;
      // (No wall that way, or no floor under it: the rib ends where it was drawn.)
      const runsOff = inside(piece, [at(E - eps), ...(deep ? [0.25, 0.5, 0.75, 1].map((k) => at(Math.max(eps, k * E - eps), deep - eps)) : [])]);
      if (runsOff.some(Boolean)) continue;
      parts.push(piece);
    }
  }
  let made = body;
  for (const part of parts) made = made.fuse(part) as Shape3D;
  if (!(measureVolume(made) - measureVolume(body) > 1e-9)) throw new Error("The rib added nothing: it is inside the body already.");
  return made;
}
