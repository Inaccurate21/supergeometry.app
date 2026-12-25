// The project file format. Everything the user builds is a list of features;
// geometry is always regenerated from these, which is what makes history editable.

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

/** A plane in world space. xDir and normal are unit vectors, perpendicular. */
export interface PlaneDef {
  origin: Vec3;
  xDir: Vec3;
  normal: Vec3;
}

interface EntityBase {
  id: string;
  /** Construction geometry is drawn dashed and never forms regions. */
  construction?: boolean;
  /**
   * A side of a rectangle, polygon or outline since taken apart into lines (a corner rounded, a corner dragged): which
   * side it was ("r:1": the shape's id and the side's number). The faces made from it keep that name, so the steps
   * built on them still find them.
   */
  was?: string;
}

export type SketchEntity = EntityBase &
  (
    | { kind: "line"; a: Vec2; b: Vec2 }
    /** Arc through a (start), m (any point on it) and b (end). */
    | { kind: "arc"; a: Vec2; m: Vec2; b: Vec2 }
    | { kind: "circle"; center: Vec2; radius: number }
    /**
     * `sweep` given: a part of the ellipse, from the angle `a0` on it (0 is the
     * end of its rx axis) round by `sweep` (radians, + anticlockwise) - what a
     * round edge seen at a slant is, with two ends like the edge. Neither: whole.
     */
    | { kind: "ellipse"; center: Vec2; rx: number; ry: number; rotation: number; a0?: number; sweep?: number }
    /**
     * `z`: how far each of its points is off the sketch's plane (mm along the plane's normal; missing, or not one
     * for each point: flat). The curve then runs through space - a path for a sweep, a guide for a loft. Everything
     * that works in the plane (shapes to extrude, constraints, snapping, DXF) goes by its shadow on the plane.
     * `on`: drawn between points on that body (3D Sketch): the body is left as it is; lying on the sketch's plane, it
     * makes shapes with the outline of the body's faces there.
     * `ends`: an open spline's lead points - where it heads past its first and last point (null, or missing: the
     * mirror of its neighbour). Set by Smooth (G2): moving one bends the end without moving the points.
     */
    | {
        kind: "spline";
        points: Vec2[];
        closed: boolean;
        mode: "fit" | "control";
        z?: number[];
        on?: string;
        ends?: [Vec2 | null, Vec2 | null];
        /** A curve by its control points: 5 for a smoother (quintic) one; missing, 3 (cubic). */
        degree?: 5;
        /**
         * Degree 5, open: its inner knots set by hand (rising, each between 0 and 1, as many as its points less 6);
         * missing (or the wrong count): evenly spaced. Nearer knots pull the curve closer to the points there.
         */
        knots?: number[];
        /**
         * Made by Project onto a body: from which curve of the sketch, onto which bodies, which way - so it is made
         * again when the bodies change (each time the sketch is opened, or by its own button).
         */
        proj?: { from: string; bodies: string[]; way: "normal" | "x" | "y" | "z" | "nearest"; far?: boolean };
        /**
         * A curve through its points: at each point either a direction handle - the way from the point to the handle's
         * tip (so it moves with the point): where the curve heads from it, and how firmly, as a Bézier handle; the
         * piece before the point leaves it the same way - or null/missing: the curve's own way there.
         */
        handles?: (Vec2 | null)[];
      }
    | { kind: "rect"; center: Vec2; w: number; h: number; rotation: number }
    | { kind: "polygon"; center: Vec2; radius: number; sides: number; angle: number }
    | { kind: "polyline"; points: Vec2[]; closed: boolean }
    /** A lone point (a hole's centre, a reference to dimension to): no curve, only its point "p". */
    | { kind: "point"; at: Vec2 }
  );

/** A sketch region, referenced by where it is rather than an index (see regions.ts). */
export interface RegionRef {
  c: Vec2;
  a: number;
  /**
   * The curves round it (their ids, sorted): a shape moved far by a variable
   * (an arm made 40 mm longer) is still found by what outlines it.
   */
  k?: string[];
  /**
   * Along each of those curves, where the outline runs (which side of the
   * curve, as a place along it): the two halves of a circle split by a strip
   * have the same curves and the same area, but not the same stretch of circle.
   */
  s?: number[];
  /**
   * For each of those curves, whether the region lies inside it (a closed curve's inside; false for an open one):
   * pieces outlined by the same circles - two overlapping circles' two crescents and their lens - are told apart by
   * this, wherever the sketch is moved or turned.
   */
  i?: boolean[];
}

/**
 * Geometric signature of a face. Features store this instead of a face index so
 * the reference survives edits to earlier features (see docs/ARCHITECTURE.md).
 */
export interface FaceRef {
  body: string;
  center: Vec3;
  normal: Vec3;
  area: number;
  /** The step that made the face (only faces made by it are matched; none left: it's gone). */
  step?: string;
  /**
   * Which of that step's faces it is: the sketch curve it was made from (a
   * side of an extrusion), or the end of it. Where the face is can change
   * (the sketch redrawn, the holes moved past each other); this doesn't.
   */
  curve?: string;
}

export interface EdgeRef {
  body: string;
  mid: Vec3;
  dir: Vec3;
  length: number;
  /** The steps that made the faces either side of it (sorted). */
  steps?: string[];
  /** Which faces of those steps it lies between (their curves, see FaceRef; sorted). */
  curves?: string[];
  /**
   * Gone for good: an edge of a letter whose text was changed to another letter there. (The new letter's faces have
   * the old one's names, and its edges were taken for the old ones: some rounded twice, some not at all, no word.)
   */
  gone?: boolean;
}


export type ExtrudeSource =
  | { kind: "profile"; sketch: string; regions: RegionRef[] }
  | { kind: "face"; face: FaceRef };

/**
 * The engine's generation: raised by one each time a fix makes some step build a different shape than it did.
 * A step keeps the generation it was made with, so a project saved earlier builds the shapes it always built,
 * and only steps made from then on get the new way.
 */
export const ENGINE_GEN = 12;

/** The generation a step builds with: its own, or today's for one not yet put in a project (a tool's preview). */
export const genOf = (f: { gen?: number } | null | undefined): number => (typeof f?.gen === "number" ? f.gen : ENGINE_GEN);

/** Whether a step is to be built the way the engine has built since generation `n`. */
export const since = (f: { gen?: number } | null | undefined, n: number): boolean => genOf(f) >= n;

/**
 * For a step that leaves a body in pieces, by that body's id: a place inside each piece - the body itself first, then
 * p2, p3... (null: none by that name now) - and the box round them all. Built again with another size, each piece
 * keeps its name by them.
 */
export type PieceMarks = Record<string, { box: [Vec3, Vec3]; at: (Vec3 | null)[] }>;

interface FeatureBase {
  id: string;
  name: string;
  /**
   * The engine generation this step was made with (see ENGINE_GEN). Steps of projects saved before generations
   * were kept have 0. Changing a step leaves it as it is.
   */
  gen?: number;
  /** Where the bodies it left standing apart are (see PieceMarks): worked out by the engine as it builds. */
  pieces?: PieceMarks;
  /** Suppressed features are skipped during regeneration. */
  suppressed?: boolean;
  /**
   * A step that came in with an inserted project (More, Insert, Project): that insert's mark, the same on all its
   * steps. Such a step works on the bodies its own project's steps made, and on a body it names - not on what else
   * is in this project: a hole drawn with no body named went through this project's bodies too, as the inserted
   * part lands where it was drawn. Steps added later have none, and work on everything.
   */
  inserted?: string;
  /**
   * After the History's breakpoint: off until the breakpoint is removed (the
   * model as it was there). These steps are kept last; new ones go before them.
   */
  rolledBack?: boolean;
  /**
   * Parametric values: field path → expression (e.g. "distance": "depth*2").
   * The number at that path is recomputed from the expression on every change.
   */
  exprs?: Record<string, string>;
}

/** A point of a sketch entity: "a"/"b" ends, "m" arc mid, "c" centre, "k<i>" i-th corner/point. */
export interface PointRef {
  e: string;
  p: string;
}

export type ConstraintType =
  | "coincident"
  | "horizontal"
  | "vertical"
  | "parallel"
  | "perpendicular"
  /** Two lines on one straight line (the second's two ends on the first's way): the two sides of a gap stay in line. */
  | "collinear"
  /** smooth (G2): a spline's end meets another curve's end in one smooth run - same way and the same bend there. */
  | "smooth"
  | "equal"
  | "tangent"
  | "concentric"
  | "midpoint"
  | "symmetric"
  | "fix"
  | "distance"
  | "dim"
  | "pattern"
  | "follow";

/**
 * Sketch constraint. Geometry refs: `pts` (points) and `curves` (entity ids).
 * Dimensions ("distance", "dim") carry a value, optionally driven by `expr`.
 */
export interface SketchConstraint {
  id: string;
  type: ConstraintType;
  pts?: PointRef[];
  curves?: string[];
  /** dim: which size - length, radius, diameter, w, h, rx, ry, angle. */
  prop?: string;
  value?: number;
  expr?: string;
  /**
   * dim, the angle between two lines: which of the two is measured from its b end to its a end (the angle is
   * between the two ways out from where the lines meet, and a line may have been drawn towards that place).
   */
  rev?: [boolean, boolean];
  /**
   * dim, the angle between two lines: which way round it was last measured (1: from the first line's way round to
   * the second's anticlockwise, -1: clockwise). Only read where the lines themselves can't say - they lie along
   * each other (0, 180 or 360 degrees) and the next size typed has to open to one side.
   */
  sense?: 1 | -1;
  /** fix: where the point is held. pattern: the copy's offset (move), or the centre it turns round (turn). */
  at?: Vec2;
  /** fix: X / Y of `at` typed with a variable ("Ws/2 - S/2"): the point follows it. */
  atExpr?: (string | null)[];
  /** pattern: "turn" - the copy is the original turned `value` degrees round `at`; else moved by `at`. */
  turn?: boolean;
  /** pattern: an ellipse's copy leans as its original does (patterns made since that was so). */
  lean?: boolean;
  /** dim: put on by Lock (a locked circle keeps its size) - Unlock takes it off with the lock. */
  held?: boolean;
  /**
   * tangent, two circles or arcs: they touch from inside (true) or from outside (false), as they lay when Tangent
   * was put on. Absent (saved before, or put on by the sketch itself): whichever of the two is nearer.
   */
  inner?: boolean;
  /**
   * follow: how the second curve is made from the first - its offset by so much, or its mirror image across a line.
   * The copy stays that as the original changes. `loose`: a piece of an offset outline, trimmed to meet its
   * neighbours - it stays on the original's offset, its ends where its neighbours put them.
   */
  how?: { offset?: number; mirror?: [Vec2, Vec2]; loose?: boolean; block?: BlockPlace & { base: Vec2 } };
  /** dim / distance: where its text was dragged to (sketch units) - the dimension line runs through it, as in Fusion. */
  place?: Vec2;
  /**
   * dim / distance: a reference size - shown (in brackets, as the drawing has it now) but holding nothing. A size the
   * other sizes already settle goes in as one instead of being refused; it can be made a driving size again.
   */
  ref?: boolean;
}

export interface SketchFeature extends FeatureBase {
  type: "sketch";
  plane: PlaneDef;
  /** When drawn on a body face, the sketch follows that face when it moves. */
  attachedTo?: FaceRef;
  /**
   * Drawn on a construction plane (its id): the sketch follows the plane when
   * it moves - its offset typed again, or driven by a variable.
   */
  onPlane?: string;
  entities: SketchEntity[];
  constraints?: SketchConstraint[];
  /**
   * Offsets of the outline of the face it's drawn on (a lid's lip 2 mm in
   * from the rim): made again from the face as it is on every rebuild, so
   * they follow it when it changes size. Their curves are "lnk-<id>-<n>".
   */
  outlineOffsets?: OutlineOffset[];
  /**
   * Curves of the sketch that follow an edge of a body (projected from it):
   * put where that edge is on every rebuild, the sketch's dimensions to them
   * kept - a hole 10 mm from the wall of another part stays 10 mm from it.
   * Their ids begin "ref-".
   */
  links?: EdgeLink[];

  /**
   * A flat pattern turned into this sketch (Flat Pattern › To Sketch): its sheet and bends, so Refold can bend it up
   * again with whatever was cut in it while flat. Bend lines as the flat gave them (the sketch's own coordinates).
   */
  flatOf?: { thickness: number; k: number; bends: { a: Vec2; b: Vec2; angle: number; up: boolean; allowance: number }[] };

  /** What was done in the sketch, in order (shown under it in History); repeats are counted. */
  log?: { op: string; n: number; ids?: string[]; redo?: SketchRedo }[];
  /**
   * Fill patterns: closed shapes of the sketch filled with lines or small shapes (see sketch/fill.ts). Each one's
   * curves are among `entities`, named "fp-<fill id>-<n>", and are made again when the sketch's curves change.
   */
  fills?: SketchFill[];
  /**
   * Patterns whose count is a variable or a formula (see sketch/repeat.ts): their copies - curves named
   * "rp-<pattern>-<copy>-<curve>" - are made again when the count comes to another number.
   */
  repeats?: SketchRepeat[];
  /**
   * Curves projected from another sketch: each is that sketch's curve, seen from this one's plane, and is put there
   * again whenever that sketch changes (the two planes parallel).
   */
  refs?: SketchRef[];
  /**
   * Texts that can be opened again: each one's curves are among `entities`, named "tx-<text id>-<letter>-<n>", and
   * are made again from its words when they are changed.
   */
  texts?: SketchText[];
}

/** A text placed in a sketch, as it was typed (see SketchFeature.texts). */
export interface SketchText {
  id: string;
  text: string;
  /** The font's id (see sketch/text.ts). */
  font: string;
  /** The height of its capitals (mm). */
  size: number;
  align: "left" | "center" | "right";
  /** Where its baseline starts (or its middle, or its end: see `align`). */
  at: Vec2;
  /** Turned by this much (degrees, anticlockwise). */
  angle: number;
}

/** A curve of a sketch that is a curve of an earlier sketch, projected (see SketchFeature.refs). */
export interface SketchRef {
  /** The curve here. */
  id: string;
  /** The sketch it comes from, and its curve there. */
  sketch: string;
  entity: string;
}

/** A sketch pattern that follows its count (a pattern made with a plain number is only its copies). */
/** Where a copy of a sketch block goes: its base point at `at`, turned `rot` degrees, `scale` times as big, mirrored first. */
export interface BlockPlace {
  at: Vec2;
  rot: number;
  /** As big as the block times this (1 when left out). */
  scale?: number;
  /** Mirrored across the line through its base point along the sketch's X, before it is turned. */
  flip?: boolean;
}

export interface SketchRepeat {
  id: string;
  /** The curves repeated. */
  src: string[];
  /** "place": a block - its curves (`src`) copied to each of `places`, every copy following them (edit one, all change). */
  kind: "linear" | "circular" | "place";
  /** How many there are, the originals counted (worked out from `countExpr`). */
  count: number;
  countExpr: string;
  /** Linear: from one to the next. */
  step?: Vec2;
  /** Circular: the point they go round, and the angle they are spread over (degrees; 360: all the way). */
  at?: Vec2;
  angle?: number;
  /** Copies taken out by hand, each `<copy>-<its original's id>`: left out when the copies are made again. */
  out?: string[];
  /** A block: its name, the point it is placed by, and each copy's place (its base point goes there, turned by `rot` degrees). */
  name?: string;
  base?: Vec2;
  places?: BlockPlace[];
}

/** A closed shape of a sketch filled with a pattern (Fill Pattern). */
export interface SketchFill {
  id: string;
  /** A point inside the shape it fills. */
  at: Vec2;
  kind: "lines" | "cross" | "zigzag" | "waves" | "dots" | "hex" | "squares" | "diamonds";
  /** Lines: how far apart. Shapes: the gap between one and the next (mm). */
  spacing: number;
  /** The pattern turned by this much (degrees). */
  angle: number;
  /** Shapes: how big each is. Zigzag, waves: how big a tooth or a wave is (mm). */
  size: number;
  /**
   * `spacing` and `size` are shares of the shape, not mm: hundredths of the side of a square as big as the shape
   * (5: a twentieth of it). The pattern then has about as many rows whatever the shape's size, and grows with it -
   * 2 mm apart filled a big shape with thousands of lines. Missing: mm (fills made before).
   */
  rel?: boolean;
}

export interface ExtrudeFeature extends FeatureBase {
  type: "extrude";
  source: ExtrudeSource;
  distance: number;
  /** auto: join `target` when distance > 0, cut it when < 0; new body without a target. */
  mode: "auto" | "new" | "join" | "cut" | "intersect";
  target?: string;
  /**
   * Auto by the way it goes (extrudes made since this was added): with no body
   * of its own (drawn on a plane, not on a face) a new body going +, a cut of
   * what it runs into going - (a new body if it runs into nothing). Without
   * it, as before: a cut of whatever it runs into, either way - kept so that
   * projects made then come out as they were.
   */
  byDirection?: boolean;
  /**
   * Shapes that stand apart are a body each (extrudes made since this was added): two circles pulled up as a
   * new body are two bodies, the first shape picked keeping this step's id and the others `id:2`, `id:3`...
   * Without it, as before: one body in several pieces - kept so that projects made then come out as they were
   * (a later step may name that one body and mean all its pieces).
   */
  separate?: boolean;
  /**
   * How big the far end is, as a fraction of the shape (1 or missing: straight
   * sides; 0.5: half size; near 0: to a point - a spire, a pyramid, a cone).
   */
  taper?: number;
  /** Both ways from the shape: `distance` each side (a boss through its middle plane). */
  symmetric?: boolean;
  /**
   * Where it ends: `distance` (missing too), through everything there is
   * (`distance` only gives the way: its sign), or up to `to` - a face (flat or
   * round, followed as its body changes) or a plane.
   */
  extent?: "distance" | "through" | "to";
  to?: { face?: FaceRef; plane?: PlaneDef };
  /** It starts this far from the shape, along its normal (missing: at the shape). */
  start?: number;
  /** Degrees the sides lean in (negative: out) towards the far end - a draft, as for a mould. */
  draft?: number;
  /** Thin: only a wall this thick along the shape's outline (and round its holes) - a tube, a box's sides. */
  thin?: number;
  /** Thin: which side of the outline the wall stands (missing: inside). */
  thinSide?: ThinSide;
}

/** A thin wall's side of the line it follows: inside the shape, outside it, or half each side. */
export type ThinSide = "in" | "out" | "mid";

export interface EdgeFeature extends FeatureBase {
  type: "fillet" | "chamfer";
  edges: EdgeRef[];
  radius: number;
  /** Chamfer, Two-Distance: the second distance (along the other face); missing: equal distances. */
  distance2?: number;
  /**
   * Fillet, Asymmetric: the round leaves one face `radius` from the edge and the other this far from it (missing: alike).
   * (Not `distance2`: old projects have rounds that kept a bevel's second distance, which did nothing.)
   */
  uneven?: number;
  /** Chamfer, Distance and Angle: the bevel's angle (degrees) from the first face; the distance runs along that face. */
  angle?: number;
  /** Chamfer, Two-Distance: the first distance goes along the other face of each edge.
   *  Fillet, Variable: the start and end radii swap ends. Asymmetric: as the chamfer's two distances. */
  flip?: boolean;
  /** Fillet, Variable: the radius at each edge's other end (it runs evenly from radius to this); missing: one radius. */
  radius2?: number;
  /** Fillet, Variable: radii at places between the two ends (`at`: % of the way from the `radius` end); it eases from one to the next. */
  mids?: { at: number; radius: number }[];
  /** Fillet, Variable: the radii run along the whole run of edges that go on from each other, not along each edge alone. */
  alongRun?: boolean;
  /** Fillet: the sizes are chord widths (straight across the round, face to face), not radii. */
  chord?: boolean;
  /** Fillet: a smooth (G2) blend, its bend easing in from flat at both faces, not a circular round. */
  g2?: boolean;
  /** Fillet: where three or more rounded edges meet, they stop this far from the corner and a smooth patch joins them (0 or missing: the usual corner). */
  setback?: number;
  /**
   * Fillet, Full round: the face between the edges picked (a rib's top) is rounded away whole - one half round from
   * side to side, its radius half the width between the two side faces (worked out again as the body changes;
   * `radius` is not used).
   */
  full?: boolean;
}

export interface BooleanFeature extends FeatureBase {
  type: "boolean";
  op: "union" | "subtract" | "intersect";
  target: string;
  tools: string[];
  /** Subtract / Intersect: the body changed stays as it was too (the result is a new body). */
  keepTarget?: boolean;
  /** Subtract / Intersect: the bodies it was changed with stay. */
  keepTools?: boolean;
  /** Subtract: the gap (mm) the cut leaves between the bodies (missing: none, they meet). */
  clearance?: number;
  /**
   * Subtract: which bodies give way - the body (missing: the usual subtract),
   * the bodies it's subtracted with (each cut by the body, which stays), or
   * all of them (each cut by every other, half the gap each).
   */
  cutFrom?: "body" | "tools" | "all";
  /**
   * Patterns it used whole (`<pattern step>:<original body>`): the original and
   * every copy there was when it was made. They stay whole when the pattern's
   * count changes. Worked out by the engine the first time it runs (see bodyList).
   */
  whole?: string[];
}

export interface DeleteFeature extends FeatureBase {
  type: "delete";
  bodies: string[];
  /**
   * Patterns it used whole (`<pattern step>:<original body>`): the original and
   * every copy there was when it was made. They stay whole when the pattern's
   * count changes. Worked out by the engine the first time it runs (see bodyList).
   */
  whole?: string[];
}

/**
 * An axis in space. When `ref` is set the axis follows that sketch line or
 * construction axis; origin/dir are the fallback (and the value at creation).
 */
export interface AxisRef {
  origin: Vec3;
  dir: Vec3;
  ref?: { kind: "sketchLine"; sketch: string; entity: string } | { kind: "axis"; feature: string };
}

export type PathRef = { kind: "sketch"; sketch: string; entities: string[] } | { kind: "edges"; edges: EdgeRef[] };

type BodyMode = "auto" | "new" | "join" | "cut" | "intersect";

export interface RevolveFeature extends FeatureBase {
  type: "revolve";
  source: ExtrudeSource;
  axis: AxisRef;
  /** Degrees (more than 360 winds round again: with travel, a thread or spring). */
  angle: number;
  /** Distance moved along the axis over the whole angle (0: a plain revolve). */
  travel?: number;
  /** How much farther from the axis it is at the end than at the start (negative: nearer): with travel a coil on a
   *  cone, without it a flat spiral. */
  flare?: number;
  mode: BodyMode;
  target?: string;
  /** Thin: only a wall this thick along the shape's outline - a turned cup, a pipe bend (see ExtrudeFeature). */
  thin?: number;
  thinSide?: ThinSide;
}

export interface SweepFeature extends FeatureBase {
  type: "sweep";
  source: ExtrudeSource;
  path: PathRef;
  mode: BodyMode;
  target?: string;
  /** The profile's size at the path's end, as a multiple of its size at the start (1 = same size). */
  scale?: number;
  /** Degrees the profile turns round the path from start to end, evenly along it (0 or missing: none). */
  twist?: number;
  /** Only this part of the path (0 to 1 of its length), from the end the profile stands at (missing or 1: all of it). */
  reach?: number;
  /** Where the profile starts: where it is (auto), or moved onto the path's nearer end, square to it (start). */
  position?: "auto" | "start";
  /** The profile turns with the path (normal, the default) or keeps facing the same way (parallel). */
  orientation?: "normal" | "parallel";
  /** At a sharp corner of the path: rounded (the default) or mitred. */
  corner?: "round" | "mitre";
  /** Degrees the sides lean out along the path (in, negative): the profile's outline moved out by the run times the
   *  angle's tangent - any shape, sharp corners kept sharp, holes closing in as the outline grows. */
  taper?: number;
  /** A guide rail beside the path: the profile grows and shrinks (the same way all round) to keep reaching it - its
   *  size at each place along the path the rail's distance there (in the plane square to the path) over its distance
   *  where the profile stands. */
  rail?: PathRef;
}

export interface LoftFeature extends FeatureBase {
  type: "loft";
  sections: ExtrudeSource[];
  ruled: boolean;
  mode: BodyMode;
  target?: string;
  /** The profiles' holes filled: lofted by their outlines alone, rings too (as an .f3d file's loft is made). */
  filled?: boolean;
  /** Goes on from the last profile back round to the first (a ring, no ends). */
  closed?: boolean;
  /** A curve the body follows from profile to profile (its centre line). */
  guide?: PathRef;
  /** Guide curves along its sides: each runs through every profile, and the sides follow them. */
  rails?: PathRef[];
  /** Connection points: which point of each profile joins which (one point per profile, in `sections` order). */
  connections?: Vec3[][];
  /** How the body leaves the first profile and meets the last: straight out of it (G1, tangent) or smoother still (G2); missing: free. */
  startContinuity?: "g1" | "g2";
  endContinuity?: "g1" | "g2";
  /** How far that pull reaches (1: a quarter of the way to the next profile). */
  startWeight?: number;
  endWeight?: number;
}

export interface ShellFeature extends FeatureBase {
  type: "shell";
  body: string;
  /** Faces to open (removed); may be empty for a hollow closed body. */
  faces: FaceRef[];
  thickness: number;
  /** Flat walls of another thickness (a thicker floor to screw into, a thinner lid): their outside faces, and how thick. */
  other?: { faces: FaceRef[]; thickness: number };
  /** The wall stands outside the body: what the body was is the hollow (missing: inside it). */
  outside?: boolean;
  /** Walls on both sides of what the body was: `thickness` inside it and this much outside. */
  outer?: number;
}

/** Move/rotate/scale/mirror/pattern bodies. With `copy`, the originals stay. */
export interface TransformFeature extends FeatureBase {
  type: "transform";
  bodies: string[];
  copy: boolean;
  /**
   * A copy that stays connected to its original: a freeform copy keeps being
   * built from the original's cage, so shaping one shapes both. Unlinked
   * freeform copies become freeforms of their own.
   */
  link?: boolean;
  /**
   * A clone (with `copy`): built after the steps that come after it too, so the copy is of the body as it ends up -
   * a change made to the original later in History reaches the clone as well. (Before the first later step that is
   * built on the clone itself, if one is.)
   */
  clone?: boolean;
  /**
   * A pattern of a hole (its round wall picked): the hole is cut again at each place of the pattern, in the body it
   * is in - the body itself is not copied. `bodies` is that one body.
   */
  hole?: FaceRef;
  /**
   * A mirror or a pattern of features (faces of theirs picked): what each of these steps added to the body, or cut
   * from it, is added or cut again at each place - the body itself is not copied. `bodies` is that one body.
   */
  steps?: string[];
  /**
   * Of a mirror or a pattern of features: its sides no longer kept alike. (Linked, a later step on the feature
   * or on a copy is done on the others too; unlinked, each side is worked on by itself from here on.)
   */
  unlinked?: boolean;
  /**
   * Patterns it moved or copied whole (`<pattern step>:<original body>`): the original and every copy there was
   * when it was made. They stay whole when that pattern's count changes. Worked out by the engine the first time it
   * runs (see bodyList).
   */
  whole?: string[];
  op:
    | { kind: "move"; translate: Vec3; rotate?: { origin: Vec3; axis: Vec3; angle: number } }
    /** `ref`: scaled by reference - the two points picked (center is the first), the distance typed between them. */
    | { kind: "scale"; center: Vec3; factor: number; ref?: [Vec3, Vec3] }
    /** Different factors along X, Y and Z (freeforms rebuilt from their cage, other bodies face by face). */
    | { kind: "scaleXYZ"; center: Vec3; factors: Vec3 }
    | { kind: "mirror"; plane: PlaneDef }
    /**
     * `ref`: the row runs along that line of a sketch and follows it when it is turned (`rev`: from its second end to
     * its first). `dir` is then the way it ran when it was picked.
     */
    | { kind: "linear"; dir: Vec3; spacing: number; count: number; ref?: { kind: "sketchLine"; sketch: string; entity: string; rev?: boolean } }
    | { kind: "circular"; axis: AxisRef; count: number; angle: number }
    /** A pattern from a list (a CSV): a copy moved by each offset (X, Y, Z from where the body is). */
    /** `turns`: each copy turned too before it is moved, about a point (one along a path, facing as the path goes). */
    | { kind: "points"; offsets: Vec3[]; turns?: { about: Vec3; axis: Vec3; angle: number }[] };
}

export interface SplitFeature extends FeatureBase {
  type: "split";
  body: string;
  plane: PlaneDef;
  /** More planes to cut along at once. */
  planes?: PlaneDef[];
  /** Bodies it's cut with, along their surfaces (they stay as they are). */
  tools?: string[];
  /** Cut only with the tools: `plane` isn't one. */
  noPlane?: boolean;
  /** Faces it's cut along (of any body, this one's too): their surfaces, carried on past the face unless `extend` is false. */
  faces?: FaceRef[];
  /** Sketch curves it's cut along: each a wall through the body, square to its sketch (a straight line carried on past its ends). */
  curves?: PathRef[];
  /** Carry the faces and lines on past their ends, so that they cut right through (as Fusion's Extend splitting tool). Default on. */
  extend?: boolean;
  /** What the tool's taps were kept to (the window's choice; nothing for the kernel). */
  by?: "auto" | "planes" | "faces" | "bodies" | "sketch";
  /**
   * Sketch lines it is cut along (the sketch-curve kind of path only): each line carried straight through the body,
   * square to its sketch, as a wall the body is cut by. A straight line's loose end (one not on another line picked) is carried on past the body, so
   * a line drawn short of the body's edge still cuts across it; arcs and splines cut as far as they are drawn, and a
   * closed shape cuts its inside from its outside.
   */
  lines?: PathRef[];
  /**
   * Patterns it was cut with whole (`<pattern step>:<original body>`): the original and every copy there was when it
   * was made. They stay whole when that pattern's count changes. Worked out by the engine the first time it runs
   * (see bodyList).
   */
  whole?: string[];
}

/** Construction plane. Optionally follows a face (offset along its normal). */
/** How a construction plane was made (its mark on screen says so). */
export type PlaneKind = "offset" | "mid" | "3pt" | "curve" | "perp" | "angle" | "parallel" | "tangent" | "2lines" | "linePoint" | "pointNormal";

export interface PlaneFeature extends FeatureBase {
  type: "plane";
  plane: PlaneDef;
  face?: FaceRef;
  offset: number;
  kind?: PlaneKind;
  /**
   * The faces it was made from, beside `face` (a midplane's two, the face a parallel plane copies): its square is
   * drawn by them - half as big again as they are, in front of them.
   */
  near?: FaceRef[];
  /**
   * Where its square is drawn and how big, when no face says (three points: round them; across an edge: on it).
   * `at` alone: there, at the size its faces give. Missing altogether: by the model, as planes were drawn before.
   */
  shown?: { at?: Vec3; size?: number };
}

export interface AxisFeature extends FeatureBase {
  type: "axis";
  origin: Vec3;
  dir: Vec3;
  /** What it was made from (its icon): square to a face, along an edge, a round face's middle, two points, two planes. */
  kind?: AxisKind;
}

export type AxisKind = "face" | "edge" | "round" | "2pt" | "planes";

/** A construction point (Construct → Point): a place to snap to, measure from, build planes and axes through. */
export interface ConstructPointFeature extends FeatureBase {
  type: "cpoint";
  at: Vec3;
  /** What it was put on (its icon): anywhere, a corner, a centre, an edge's middle, between two points. */
  kind?: "free" | "corner" | "centre" | "mid" | "between" | "along" | "average" | "linePlane" | "planes3" | "lines2" | "circle";
}

/** A body imported from a file. The file content travels inside the project. */
export interface ImportFeature extends FeatureBase {
  type: "import";
  /** "brep": the geometry kernel's own text form of a shape (a .brep file, a FreeCAD document's shapes). */
  format: "step" | "stl" | "brep";
  fileName: string;
  /** Base64 of the file. */
  data: string;
  /**
   * Each solid in the file is a body of its own (the first has this step's id, the others "<id>:1", "<id>:2"...).
   * Missing (files put in before this): all of them one body, as they were - what was built on that body stays.
   */
  apart?: boolean;
  /**
   * A mesh's round parts made truly round: the runs of flat strips that are a hole, a boss, a pin or a rounded
   * upright corner become one round face each (see kernel/meshRound.ts). Set on files put in from now on; missing
   * (files put in before): as they were - what was built on their strips stays.
   */
  round?: boolean;
}

/**
 * What it takes to open a step of a sketch again with its options (its Move, Rotate, Scale, Mirror and patterns):
 * the tool and its values as they were, what was picked, and what the step did - so that it can be taken back
 * and done again with other values.
 */
export interface SketchRedo {
  kind: string;
  values: Record<string, unknown>;
  /** The curves that were picked. */
  src: string[];
  /** The curves it made, and those it changed or took away - as they were before it. */
  made: string[];
  was: SketchEntity[];
  /** The constraints it added, and those it took away - as they were. */
  consMade: string[];
  consWas: SketchConstraint[];
  /** A pattern that follows a count: which of the sketch's `repeats` it is. */
  repeat?: string;
}

/** A reference image placed on a plane (for tracing). */
export interface ImageFeature extends FeatureBase {
  type: "image";
  plane: PlaneDef;
  /** data: URL */
  src: string;
  width: number;
  height: number;
  opacity: number;
}

/**
 * Remove faces/edges/vertices from a body; the surrounding faces extend to
 * close the gap (fillets, chamfers, holes, imprinted edges).
 */
export interface DeleteGeomFeature extends FeatureBase {
  type: "deleteGeom";
  body: string;
  faces: FaceRef[];
  edges: EdgeRef[];
  vertices: Vec3[];
}

/**
 * Move/tilt one flat face - or one straight edge between two flat faces (both
 * faces turn to follow it). The neighbouring faces extend or trim.
 */
export interface MoveFaceFeature extends FeatureBase {
  type: "moveFace";
  face?: FaceRef;
  edge?: EdgeRef;
  /** One corner moves; the flat faces meeting there turn about their far edge to follow. */
  vertex?: { body: string; at: Vec3 };
  /**
   * A group of faces moved as one piece: a pocket's walls and floor, a hole's wall, a boss's sides and top. Taken out
   * of the body (as Delete would), and what they made - the material they took away or added - put back moved.
   */
  faces?: FaceRef[];
  /** The group's main direction (out of the face it stands in): its gimbal's third axis, the one it turns about. */
  axis?: Vec3;
  translate: Vec3;
  rotate?: { origin: Vec3; axis: Vec3; angle: number };
  /**
   * Scale Edge: the edge made longer or shorter about its middle - its length times this (1, or none: as it is).
   * Its two ends move apart or together along it; the flat faces at them turn to follow.
   */
  scale?: number;
}

/**
 * A freeform body: a quad control cage whose smooth subdivision surface
 * becomes the body (a solid when the cage is closed, a surface otherwise).
 */
export interface FreeformFeature extends FeatureBase {
  type: "freeform";
  cage: { verts: Vec3[]; faces: [number, number, number, number][]; creases?: [number, number][] };
  /** Made as an open surface on purpose (a sheet): no "not closed" warning. */
  surface?: boolean;
  /** An open freeform becomes a solid this thick (0 / missing: stays a surface). */
  thickness?: number;
  /** Which way the thickness goes from the surface (its normal side is "up"). */
  thickSide?: "up" | "down" | "both";
  /** The edge of a thickened open shape rounded over (as Edit Freeform draws it), not cut square. */
  thickRound?: boolean;
  /** Edited with symmetry across this plane (kept for the next edit, and shown). */
  symmetry?: { origin: Vec3; normal: Vec3 };
  /** More mirror planes with it (up to two more): moves mirrored across each, and across them together. */
  symmetryMore?: { origin: Vec3; normal: Vec3 }[];
  /** Cage points moved by a variable typed into Edit Freeform's value box: moved again when it changes. */
  follow?: FreeformFollow[];
  /** What was done to it when it was made (Move face, Add detail…): shown under it in History, as a sketch's steps. */
  log?: FreeformLog;
}

/**
 * What one Edit Freeform did, in order: each change, and how many times running. A move along one way keeps how far
 * (`d`, mm), the points it moved by how much for one unit of it (`moves`: [point, x, y, z], as `follow`'s), the cage it
 * was made on (`key`), and a variable or formula it follows (`expr`, with the `follow` entry `fid`): typed again from
 * History, its points move by the difference.
 */
export type FreeformLog = {
  op: string;
  n: number;
  d?: number;
  moves?: [number, number, number, number][];
  key?: string;
  expr?: string;
  fid?: string;
  /** A gimbal action: how it was done, to do it again with other values (opened again from History). */
  g?: FreeformAction;
  /** Where the points it moved were just before it ([point, x, y, z]): the shape is taken back past it from these. */
  pre?: [number, number, number, number][];
}[];

/**
 * A gimbal action as it was done in Edit Freeform (Move, Push, Turn, Scale): what to do it again with, in the
 * coordinates the cage is kept in - the points it acted on, the gimbal's ways and middle, how far or how much, the
 * mirrors it was mirrored across.
 */
export interface FreeformAction {
  kind: "move" | "push" | "turn" | "scale";
  /** Scale: every way alike (Uniform), or only the handle's way (X Y Z). */
  uniform?: boolean;
  /** The gimbal's part dragged: an arrow, a plane or a ring (its way 0, 1, 2), or the middle. */
  part: { kind: "axis" | "plane" | "ring"; i: 0 | 1 | 2 } | { kind: "center" };
  /** What was picked (its points are what it moved). */
  picks: ({ kind: "vert"; i: number } | { kind: "edge"; e: [number, number] } | { kind: "face"; f: number })[];
  axes: [Vec3, Vec3, Vec3];
  center: Vec3;
  /** The gimbal put somewhere (its middle dot dragged): its middle stays there when it is done again. */
  pivot?: boolean;
  d: Vec3;
  ang: number;
  k: Vec3;
  along?: Vec3;
  syms?: { origin: Vec3; normal: Vec3 }[];
}

/**
 * Cage points that follow a variable (`exprs` "follow.N.distance" on the freeform, "patch.follow.N.distance" on an
 * Edit Freeform step): each point moved by its own vector times `distance - at` (`at`: the distance the cage was kept
 * with). `key`: the cage it was made for (its points and faces counted) - one changed since (an edge loop added) is
 * left alone.
 */
export interface FreeformFollow {
  moves: [number, number, number, number][];
  distance: number;
  at: number;
  key: string;
  /** Which move in an edit's list it is (that move typed again from History changes it). */
  id?: string;
}

/**
 * Edit Freeform done on a freeform (or a Freeform Face step) made earlier: its
 * new cage, a step of its own in History. The shape is the earlier step's with
 * this put in (see applyFreeformEdits): delete or roll back this step and the
 * shape is as it was before the edit.
 */
export interface FreeformEditFeature extends FeatureBase {
  type: "freeformEdit";
  /** The freeform / Freeform Face step it edits. */
  target: string;
  patch: Partial<Pick<FreeformFeature, "cage" | "surface" | "thickness" | "thickSide" | "thickRound" | "symmetry" | "symmetryMore" | "follow">> & {
    grid?: number;
    more?: FaceRef[];
    /** What this edit turned off (Thickness back to none, Symmetry off): named, since a value left out is not saved
     * at all - and the one from before came back when the project was opened again. */
    unset?: string[];
  };
  /** What this edit did (Move face, Turn 2 faces, Add detail…): shown under it in History. */
  log?: FreeformLog;
}

/**
 * Scale one flat face within its own plane (factors along its u and v axes);
 * the flat faces around it tilt to follow its edges.
 */
export interface ScaleFaceFeature extends FeatureBase {
  type: "scaleFace";
  face: FaceRef;
  /** The face's in-plane u axis (v = normal × u). */
  u: Vec3;
  factors: [number, number];
}

/**
 * Dome: a flat face's outline raised into a dome `height` high (its sides round from upright at the edge to flat at the
 * top, as a quarter of an ellipse); joined to the body - or, negative, pressed into it as a dish.
 */
export interface DomeFeature extends FeatureBase {
  type: "dome";
  face: FaceRef;
  height: number;
}

/**
 * Corner: a corner where three straight edges meet, rounded or cut off.
 * - round: each of its three faces rounded off at the corner as an arc `size` along its edges (tangent to them), a
 *   piece of a ball between the arcs;
 * - chamfer: cut flat through the points `size` along each edge - or, for an edge in `sizes`, that edge's own distance.
 */
export interface CornerFeature extends FeatureBase {
  type: "corner";
  vertex: { body: string; at: Vec3 };
  kind: "round" | "chamfer";
  size: number;
  /** Chamfer: a distance of its own along an edge, the edge told by its way out of the corner. */
  sizes?: { dir: Vec3; d: number }[];
}

/**
 * Bounding body: a new body round bodies - a box (along the axes) or a cylinder (round the axis picked, the smallest
 * circle round them), `margin` bigger all round. For a blank to cut from, a case, a mould's block.
 */
export interface BoundBodyFeature extends FeatureBase {
  type: "boundBody";
  bodies: string[];
  shape: "box" | "cylinder";
  axis: "x" | "y" | "z";
  margin: number;
}

/** Move a flat face onto another plane / flat face (the neighbours follow). */
export interface ReplaceFaceFeature extends FeatureBase {
  type: "replaceFace";
  face: FaceRef;
  plane: PlaneDef;
  /** Follow this face when it moves (else `plane` is used as is). */
  target?: FaceRef;
  /** `target` is a curved face: the face takes its shape, the body carried up to it or cut back to it. */
  curved?: boolean;
}

/**
 * Draft (as Fusion's and Inventor's): faces tilted by an angle, turned about the line where each meets a fixed plane
 * (the neutral plane), the way out of a mould along its normal. Flat, round or cone faces.
 */
export interface DraftFeature extends FeatureBase {
  type: "draft";
  body: string;
  faces: FaceRef[];
  /** The fixed plane: where the faces stay where they are. Its normal is the way the part comes out of the mould. */
  plane: PlaneDef;
  /** The flat face the plane was taken from, followed when it moves. */
  neutral?: FaceRef;
  /** Degrees; the faces lean in going away from the plane along its normal (outward if negative). */
  angle: number;
  /** The pull the other way. */
  flip?: boolean;
  /** Both ways from the plane (a parting line in the middle of the part): the lean of what is behind it, in degrees,
   *  going away from it too. Missing: one lean all through. */
  back?: number;
}

/** Pipe: a tube along a path - round, square or three-sided; solid, or hollow with walls that thick. */
export interface PipeFeature extends FeatureBase {
  type: "pipe";
  path: PathRef;
  /** Across: a round one's diameter, a square or three-sided one's side. */
  diameter: number;
  section?: "square" | "triangle";
  /** A square or three-sided one turned about its path (degrees). */
  turn?: number;
  /** Hollow: its wall's thickness (missing: solid). */
  wall?: number;
  mode: BodyMode;
  target?: string;
}

/**
 * Thicken: a surface given a thickness. With no faces, the body is an open surface (a Fill, a 3D Sketch's
 * Generate Geometry surface, a body with faces deleted) and becomes a solid: `thickness` along its faces' own
 * way, negative the other way, or half each way (`both`). With faces of a solid body, a slab that thick stands on
 * them (its sides square to them, unlike Offset Face, which carries the neighbours along): out of the body and
 * joined to it, or - negative - into it and cut from it; or a body of its own (`newBody`, named by this step's id).
 */
export interface ThickenFeature extends FeatureBase {
  type: "thicken";
  body: string;
  faces?: FaceRef[];
  thickness: number;
  both?: boolean;
  newBody?: boolean;
}

/**
 * Fill to Plane: an open surface (a freeform sheet) becomes a solid by filling
 * the gap down to a plane - sides straight down to it (along its normal), the
 * bottom the surface's outline projected flat onto it.
 */
export interface FillToPlaneFeature extends FeatureBase {
  type: "fillToPlane";
  body: string;
  plane: PlaneDef;
}

/**
 * A screw thread (ISO 60° V) cut into a round face: into a shank drawn at the
 * nominal diameter (outside thread) or a hole drawn at the tap-drill size
 * (inside thread), over the face's whole length.
 */
export interface ThreadFeature extends FeatureBase {
  type: "thread";
  face: FaceRef;
  /** mm per turn. */
  pitch: number;
  /** Left-handed (turns the other way). */
  left?: boolean;
  /**
   * How many threads run side by side (missing: 1). `pitch` stays the distance from one crest to the next; one turn
   * then moves a nut `starts` pitches along - a jar's lid, on in a quarter turn.
   */
  starts?: number;
  /**
   * Room for a printed fit (missing: 0): the round face is first turned down by this much (a hole: bored out), and
   * the thread cut on that. The thread is that much smaller all round, a hole's that much bigger.
   */
  clearance?: number;
  /** The face as it was picked (for the panel when editing: the face itself is threaded by then). */
  round?: { r: number; hole: boolean };
  /** Only drawn (a line wound round the face) and kept for drawings: the face is left plain - quick, and light to print. */
  cosmetic?: boolean;
  /** The size from a table it was made as ("M10×1", "1/4-20 UNC", "G1/2"): its name on the drawing. */
  spec?: string;
  /** Only part of the face threaded (missing: all of it): this long (mm), `offset` (mm, missing: 0) in from the end
   *  `from` names - "low" the end its axis starts from, "high" the other (the axis pointing the way of its first
   *  coordinate that is not 0, so +X, else +Y, else +Z). */
  length?: number;
  offset?: number;
  from?: "low" | "high";
}

/**
 * A hole for a screw, drilled square into a flat face: the shaft, and at the mouth a recess for the screw's head
 * (straight-sided for a cap screw, a 90° cone for a countersunk one). The sizes come from the screw size chosen
 * (holeSizes.ts) and can each be typed over.
 */
export interface HoleFrom {
  edge: EdgeRef;
  d: number;
}

export interface HoleFeature extends FeatureBase {
  type: "hole";
  /** The flat face it goes into. */
  face: FaceRef;
  /** Where on the face (world; put onto the face's plane when the face has moved along its normal). */
  at: Vec3;
  /** Put down on the centre of this round edge (a boss's rim, another hole's): it stays on that centre. */
  around?: EdgeRef;
  /** Put down on the middle of the face: it stays in the middle. */
  centered?: boolean;
  /**
   * Held this far from two straight edges of the face (the sizes typed by them): it stays that far from each.
   * `d` is measured square to the edge, towards the face's middle (negative: the other side).
   */
  from?: [HoleFrom, HoleFrom];
  /** The screw the sizes are for ("M3"); missing: none chosen (Other). */
  size?: string;
  diameter: number;
  /** Right through the body (`depth` is not used). */
  through: boolean;
  /** Drilled on into every other body in its way too (through: right through them all). */
  all?: boolean;
  depth: number;
  head: "none" | "counterbore" | "countersink";
  /** The recess for the head: how wide at the mouth, and (a counterbore) how deep. */
  headDiameter: number;
  headDepth: number;
  /** A countersink's cone: this many degrees across (missing: 90, a metric screw's head). */
  sinkAngle?: number;
  /** A 45° chamfer round the mouth this big (a plain hole's or a counterbore's rim; missing or 0: none). */
  chamfer?: number;
  /** A blind hole's bottom: the cone a drill leaves, this many degrees across (118 as a twist drill's; missing or 0: flat). */
  tipAngle?: number;
  /**
   * What the hole is for (missing: a screw passing through): a thread tapped into it (drilled at the tap drill, the
   * thread drawn on its wall and named on the drawing), or a dowel pin (the pin's own size, reamed H7).
   */
  fit?: "clearance" | "tap" | "dowel";
  /** A tapped hole's thread, from the table (threads.ts). */
  thread?: { name: string; pitch: number };
}

/** Where a step stands on a flat face: put down and held the way a hole is. */
export interface OnFace {
  face: FaceRef;
  at: Vec3;
  around?: EdgeRef;
  centered?: boolean;
  from?: [HoleFrom, HoleFrom];
}

/**
 * A boss: a post standing on a flat face for a screw to go into, a hole down its middle and ribs round its foot.
 * The sizes come from the screw chosen (bossSizes.ts) and can each be typed over.
 */
export interface BossFeature extends FeatureBase, OnFace {
  type: "boss";
  /** The screw the sizes are for ("M3"); missing: none chosen (Other). */
  size?: string;
  /** What goes into the hole: a screw that cuts its own thread, or a brass insert pressed in hot. */
  fit: "screw" | "insert";
  /** Across the post. */
  diameter: number;
  height: number;
  /** Across the hole (0: none), and how deep from the top. */
  hole: number;
  holeDepth: number;
  /** Ribs round its foot: how many (0: none), how thick, how far out from the post. */
  ribs: number;
  ribThickness: number;
  ribReach: number;
  /** Which way the first rib points, in degrees round the post. */
  ribAngle?: number;
}

/**
 * A pocket for something pressed or slid into a part: a round magnet, a hex nut, a square nut - its size with a
 * clearance all round, `depth` deep into the flat face. Optionally a slot from it out sideways (a nut slid in from
 * the side) and a hole for the screw on through.
 */
export interface PocketFeature extends FeatureBase, OnFace {
  type: "pocket";
  kind: "round" | "hex" | "square";
  /** The part the sizes are for ("M3", "6×3"); missing: typed (Other). */
  size?: string;
  /** Round: across; hex: across the flats; square: its side. */
  width: number;
  depth: number;
  /** Room all round (each side). */
  clearance: number;
  /** Which way a hex or a square, and the slot, turns (degrees). */
  angle: number;
  /** A slot from the pocket out sideways this long (0: none), as deep and as wide as the pocket. */
  slot?: number;
  /** A hole for the screw from the pocket's floor on through the body (0: none). */
  hole?: number;
}

/**
 * Fill a recess: a pocket or a hole in a body - told by a face of it - filled up to the flat face it opens in.
 */
export interface FillCavityFeature extends FeatureBase {
  type: "fillCavity";
  face: FaceRef;
}

/**
 * Boundary fill: the space the bodies picked close in all round (their faces cut space into cells; a cell no body
 * fills and the outside does not reach) made a body of its own.
 */
export interface BoundaryFillFeature extends FeatureBase {
  type: "boundaryFill";
  bodies: string[];
}

/**
 * Rib grid: thin walls in a grid on a flat face (the floor of a box, a lid's inside) - two sets of ribs `spacing`
 * apart, crossing, turned by `angle`; as wide as the face goes and `height` tall from it.
 */
export interface RibGridFeature extends FeatureBase {
  type: "ribGrid";
  face: FaceRef;
  spacing: number;
  thickness: number;
  height: number;
  angle: number;
  /** One set only (ribs one way, not crossing). */
  oneWay?: boolean;
}

/**
 * A snap fit: a springy arm standing on a flat face with a hook at its end - or the slot in a wall that the hook
 * springs into (the hook's size, a clearance all round).
 */
export interface SnapFeature extends FeatureBase, OnFace {
  type: "snap";
  kind: "hook" | "slot";
  /** The arm: how long to the hook's underside, how wide, how thick. */
  length?: number;
  width: number;
  thickness?: number;
  /** The hook: how far it sticks out past the arm, how tall. */
  overhang: number;
  hookHeight: number;
  /** Which way the hook faces (a slot: which way its long side runs), in degrees round the face. */
  angle: number;
  /** A slot: the gap left round the hook. */
  clearance: number;
  /** A slot: right through the wall. */
  through?: boolean;
}

/**
 * A lip along a rim (the flat face on top of a wall) - or the groove the other half's lip sits in: a band of the
 * rim's shape on the side of the opening or the outside, raised (a lip) or cut in a clearance bigger (a groove).
 */
/**
 * Sheet metal: a flange bent up off each edge of a sheet (a hem: bent right back, 180°). The bend's inside radius;
 * the straight length past it; cut short by `inset` at each end with a `relief` notch beside it. `kFactor`: where the
 * line through the sheet that keeps its length lies (0 inside to 0.5 the middle), for laying it flat.
 */
export interface FlangeFeature extends FeatureBase {
  type: "flange";
  edges: EdgeRef[];
  angle: number;
  length: number;
  radius: number;
  inset?: number;
  relief?: number;
  flip?: boolean;
  kFactor?: number;
  /** Where two 90° flanges meet at a corner: left open, or closed - the first's leg run on over the second's end,
   *  the second's stopping `cornerGap` short of it. */
  corner?: "open" | "closed";
  cornerGap?: number;
}

/**
 * A bead pressed into a sheet along curves (a sketch's lines on it): the sheet raised in a rounded ridge `width`
 * wide and `height` high on the face picked, hollow underneath (the sheet keeps its thickness), its ends round.
 */
export interface BeadFeature extends FeatureBase {
  type: "bead";
  face: FaceRef;
  paths: PathRef[];
  width: number;
  height: number;
  /** Pressed the other way (down out of the far face). */
  flip?: boolean;
  /**
   * The bead's shape (missing: round): a round ridge; a trapezoid (flat top, walls `angle`° up); a dimple (a round dome
   * at each point picked); a louver (a strip beside each straight line lanced and lifted, open along its far side).
   */
  shape?: "round" | "trapezoid" | "dimple" | "louver";
  /** Trapezoid: the walls' angle up from the sheet (degrees; missing: 60). */
  angle?: number;
  /** Louver: the strip on the other side of the line. */
  otherSide?: boolean;
}

/**
 * Press-in hardware in a sheet (self-clinching): a nut, a stud or a standoff of a size, at each point on the face;
 * the sheet gets the mounting hole, the hardware a body each (`${id}`, `${id}:2`…).
 */
export interface PressInFeature extends FeatureBase, OnFace {
  type: "pressIn";
  kind: "nut" | "stud" | "standoff";
  size: string;
  /** Stud and standoff: how long (mm, past the sheet). */
  length: number;
  /** The length is one of the series the size comes in (else said); missing: any length. */
  fromSeries?: boolean;
  /** More points on the face, past `at`. */
  more?: Vec3[];
}

/**
 * Perforation: a face of a sheet cut through with holes in a grid - round, square, hexagonal or slots - `pitch` apart
 * (in rows offset by half a pitch when staggered), none nearer the face's edges than `margin`.
 */
export interface PerforateFeature extends FeatureBase {
  type: "perforate";
  face: FaceRef;
  shape: "round" | "square" | "hex" | "slot";
  size: number;
  /** A slot's length (its width is `size`). */
  length?: number;
  pitch: number;
  stagger: boolean;
  margin: number;
  /** The grid turned (degrees). */
  angle?: number;
}

/**
 * A flange run along a chain of a sheet's edges (round its rim): one bend all along, the corners mitred where the
 * edges meet - or each edge flanged by itself with corner reliefs, so the sheet unfolds.
 */
export interface PathFlangeFeature extends FeatureBase {
  type: "pathFlange";
  edges: EdgeRef[];
  angle: number;
  length: number;
  radius: number;
  flip?: boolean;
  /** How the corners are made: mitred (one sweep all round, the default) or with corner reliefs (a flange on each
   *  edge stopping `relief` short of each corner, notched there - it lays flat). */
  corners?: "mitre" | "relief";
  /** The relief's size (mm; missing: the sheet's thickness). */
  relief?: number;
}

/**
 * Rest: a body cut where another (kept) body sits in it, with a clearance all round - the recess for a part.
 */
export interface RestFeature extends FeatureBase {
  type: "rest";
  body: string;
  tool: string;
  clearance: number;
}

/**
 * A frame: a profile run along straight lines of a sketch, a body each (a member). Where two lines meet end to end
 * the members are mitred, butted (the first runs on past the corner) or left. Tubes, bars, angles, channels, I-beams:
 * `w` across (in the sketch's plane), `h` up out of it, `t` the wall (0 for solid bars and tubes).
 */
export interface FrameFeature extends FeatureBase {
  type: "frame";
  sketch: string;
  lines: string[];
  profile: { shape: "square" | "rect" | "round" | "flat" | "angle" | "channel" | "ibeam"; w: number; h: number; t: number };
  corner: "mitre" | "butt" | "none";
  /** Open ends (meeting no other member) closed with a cap or a mounting plate (`endThick` thick; a plate `plateMargin`
   *  bigger than the profile all round, four holes `plateHole` across). */
  ends?: "open" | "cap" | "plate";
  endThick?: number;
  plateMargin?: number;
  plateHole?: number;
}

/**
 * A mould for a part: a block `margin` bigger than the part all round, the part (grown by `shrink` %, for what the
 * material shrinks as it sets) taken out of it, split on the parting plane into the cavity (the half the plane's
 * normal points into) and the core. `sprue`: a pouring hole that wide from the cavity's top down to the part (0:
 * none). `pins`: two pins on the core that fit holes in the cavity (their diameter; 0: none).
 */
export interface MoldFeature extends FeatureBase {
  type: "mold";
  body: string;
  plane: { origin: Vec3; normal: Vec3 };
  margin: number;
  shrink: number;
  sprue: number;
  pins?: number;
}

/**
 * A body split on a plane into two parts to print separately (too big for the bed, or to print each the best way up),
 * with round holes for alignment pins on the cut faces of both: the first part stays the body, the second is
 * `${id}`, and `pinBodies` adds the pins themselves (`${id}:2`…) to print with them.
 */
/**
 * Finger or dovetail joint between two plates that overlap where they meet: the overlap cut into `count` pieces
 * along its length, taken in turn by each; dovetails lean at `angle` (the first plate's tails widen to its end).
 */
export interface BoxJointFeature extends FeatureBase {
  type: "boxJoint";
  a: string;
  b: string;
  /** "tabs": tabs and slots - the first plate's tabs (count of them, `tabWidth` wide) through closed slots in the second. */
  kind: "finger" | "dovetail" | "tabs" | "tenon";
  count: number;
  /** The gap left between the two (mm), split between both sides of each finger. */
  clearance: number;
  /** Dovetail: degrees from square (missing: 10). */
  angle?: number;
  /** Tabs and slots: each tab's width (mm; missing: half the length each tab has). */
  tabWidth?: number;
  /** Mortise and tenon (kernel/boxJoint.ts tenonPlan): the tenon's thickness (missing: a third of the rail's), the
   *  shoulder each side (missing: an eighth of the rail's width), how deep (0 or missing: through), round ends. */
  tenonThick?: number;
  shoulder?: number;
  depth?: number;
  rounded?: boolean;
}

/**
 * A living hinge: rows of staggered slots cut through a plate across a band (see kernel/livingHinge.ts). The plane
 * lies on the face, its origin the band's middle, its X along the slots, its normal out of the plate.
 */
export interface LivingHingeFeature extends FeatureBase {
  type: "livingHinge";
  body: string;
  plane: PlaneDef;
  length: number;
  width: number;
  slot: number;
  bridge: number;
  pitch: number;
  kerf: number;
  /** "kerfs": grooves across the inside, short of the far face, for a bend (kernel/livingHinge.ts kerfPlan): the
   *  plate's `thick`ness, the wood left (`skin`), the bend's `angle` (degrees) and inside `radius`; the band's width and
   *  the grooves follow from them. Missing: slots through. */
  mode?: "slots" | "kerfs";
  thick?: number;
  skin?: number;
  angle?: number;
  radius?: number;
  /** Kerfs: at most this far apart (missing: as few as close up). */
  spacing?: number;
}

/**
 * Router edge profile (kernel/routerProfile.ts): a bit's profile taken off outside edges between two faces at right
 * angles - straight edges and round ones (a round table's rim). The first face of each edge is the bigger of the two
 * (a top over its edge face); `flip`: the other one. `size`: the radius (a chamfer's leg, a rabbet's width), `size2`:
 * a rabbet's depth.
 */
export interface RouterEdgeFeature extends FeatureBase {
  type: "routerEdge";
  edges: EdgeRef[];
  kind: "roundover" | "cove" | "chamfer" | "ogee" | "rabbet";
  size: number;
  size2?: number;
  flip?: boolean;
  /** The bit taken round the whole outline (the loop of the face it rides on) the first edge is on - outside
   *  corners turned round, inside ones mitred. */
  around?: boolean;
}

/**
 * A body cut into many (kernel: engine "bodyCut"): `panels` - into a grid of pieces each no bigger than a sheet
 * (`sheetW` × `sheetH`, across its two biggest sides; `equal`: all alike, else full sheets and what is left); `slices` -
 * into layers `thick` along the plane's normal, from the plane on (`flat`: each layer straight-sided, its outline the
 * body's at its middle, to cut from sheet; else as the body is there). The first piece keeps the body's id, the rest
 * are `${id}:2`, `${id}:3`...
 */
export interface BodyCutFeature extends FeatureBase {
  type: "bodyCut";
  body: string;
  mode: "panels" | "slices";
  sheetW?: number;
  sheetH?: number;
  equal?: boolean;
  /** Panels: how the pieces join across each cut - a plain cut (missing), dovetail tabs (a puzzle joint, the first
   *  piece's tabs into the next) or holes for dowels into both; `jointSize` the tab's neck / the dowel's diameter. */
  joint?: "cut" | "dovetail" | "dowels";
  jointSize?: number;
  plane?: PlaneDef;
  thick?: number;
  flat?: boolean;
  /** Layers: this many holes for alignment dowels through every layer, where all of them are (0/missing: none). */
  dowels?: number;
  /** The dowels' diameter (missing: 6). */
  dowelDiameter?: number;
  /** Layers: each one's number (1 from the plane on) engraved on its top face. */
  numbers?: boolean;
}

export interface PrintSplitFeature extends FeatureBase {
  type: "printSplit";
  body: string;
  plane: PlaneDef;
  pins: number;
  pinDiameter: number;
  /** How deep each hole goes into each part. */
  pinDepth: number;
  /** Added to the holes' diameter (a pin pushed in by hand). */
  clearance: number;
  pinBodies?: boolean;
}

/**
 * A spur gear (involute teeth): module, number of teeth, pressure angle, face width, bore. Its middle at the plane's
 * origin, its axis the plane's normal, a tooth along its X turned by `turn` degrees. `mate`: a second gear of that
 * many teeth made beside it (along X, meshing), a body of its own.
 */
export interface GearFeature extends FeatureBase {
  type: "gear";
  /** An outside (spur) gear, a ring with teeth inside (`rim`: its outside diameter), or a straight rack (`teeth`
   *  along it, `back` mm of bar under the roots). The mate: a gear meshing with it, beside it, inside the ring, or
   *  over the rack. Missing: spur. */
  kind?: "spur" | "internal" | "rack" | "bevel" | "worm";
  /** Spur: the teeth's helix angle (degrees, a helical gear; its mate the other hand). Missing or 0: straight. */
  helix?: number;
  /** Worm: its threads (starts) and its diameter in modules (q). */
  starts?: number;
  q?: number;
  rim?: number;
  back?: number;
  module: number;
  teeth: number;
  pressureAngle: number;
  backlash?: number;
  width: number;
  bore: number;
  plane: PlaneDef;
  turn?: number;
  mate?: number;
}

/**
 * Parts made from a few numbers (Create › Mechanical / Production), each on a plane - its middle at the plane's
 * origin, up its normal:
 * - knurl: a round grip, straight or diamond knurled, `diameter` across and `length` long, teeth `pitch` apart and
 *   `depth` deep, a `bore` through it;
 * - pulley: a timing pulley for a 2 mm pitch belt, `teeth` round it, `width` for the belt, flanges each side, a hub
 *   (`hubD` across, `hubL` long) and a `bore`; with `teeth2`, a second pulley `centres` apart along X and the belt
 *   round both (`belt`);
 * - hinge: a hinge printed in one piece, already together: two leaves `leaf` wide and `thick` thick, `knuckles`
 *   along its `length` (X), the pin `pin` across, everything that moves `clearance` apart.
 */
export interface GeneratorFeature extends FeatureBase {
  type: "generator";
  kind: "knurl" | "pulley" | "hinge" | "sprocket" | "spring" | "fitting" | "bin" | "baseplate" | "fitTest" | "bearing" | "spline" | "cycloDrive" | "lantern" | "crown" | "cabinet" | "logFrame" | "slotProfile" | "airCylinder";
  /** Log frame (kernel/woodGen.ts): `width` × `deep` between the walls, logs `diameter` across, `count` courses, each
   *  running `length` past the corner, notched `depth` (a part of the diameter). Slotted profile (kernel/catalogGen.ts):
   *  `profile` ("2020", "4080"…) `length` long. Air cylinder (ISO 15552 or 6432, `series`): `bore`, `stroke`, the rod `extend` out (0-1),
   *  the `pressure` (bar) for its forces. Cabinet: `drawers` instead of doors, on slides `slide` wide each side. */
  profile?: string;
  /** Air cylinder: its standard - "15552" (a square tube, the default) or "6432" (a round mini one, bores 8-25). */
  series?: "15552" | "6432";
  stroke?: number;
  extend?: number;
  pressure?: number;
  drawers?: number;
  slide?: number;
  /** Cabinet: upright partitions (the shelves in every bay) and cup hinges for the doors. */
  partitions?: number;
  hinges?: boolean;
  /** Cycloidal drive (kernel/printGen.ts): `count` ring pins on a circle `diameter` across, each `pin` across, the
   *  eccentricity `ecc`; the disc `thick`, its `bore`, `outCount` output holes for pins `outPin` across on a circle
   *  `outR` from the middle; the housing's `wall`. Lantern pinion (`count` pins `pin` across) and its gear (`teeth`)
   *  at a circular `pitch`, `width` wide, `clearance`; crown wheel: `teeth` pegs `depth` tall on a disc `thick`, and
   *  the lantern pinion across it. */
  ecc?: number;
  outCount?: number;
  outPin?: number;
  outR?: number;
  wall?: number;
  /** Printed ball bearing: `bore`, outside `diameter`, `width`, the `clearance` round the balls, balls `count` (0: as
   *  many as fit). Spline shaft and hub (ISO 14 light series `splineSize`, or own: `teeth`, `minorD`, `majorD`,
   *  `keyW`): the shaft `length` long, a hub `hubD` across and `hubL` long (0: none) beside it, `clearance` in it. */
  splineSize?: string;
  minorD?: number;
  majorD?: number;
  keyW?: number;
  /** Bin / baseplate on the 42 mm grid (kernel/printGen.ts): cells each way; a bin's height in 7 mm units, its floor
   *  (above the feet), stacking lip, magnets under the feet, compartments each way (a plate: its floor under the
   *  pockets, 0: open, and magnets in it). Wall: `thick`. */
  cellsX?: number;
  cellsY?: number;
  units?: number;
  floor?: number;
  lip?: boolean;
  magnets?: boolean;
  divX?: number;
  divY?: number;
  /** Cabinet (kernel/woodGen.ts): `width`, `height`, `deep` (front to back), boards `thick`, the `back`'s thickness (0:
   *  none), `plinth` height and `toe` (its board set back), `shelves`, `doors` (0-2) and the `gap` round them. */
  height?: number;
  deep?: number;
  back?: number;
  plinth?: number;
  toe?: number;
  shelves?: number;
  doors?: number;
  gap?: number;
  /** Fit test: the peg's size (`diameter`), how many holes (`count`), the first clearance to each side
   *  (`clearance`) and the `step` to the next; the bar `thick`, the peg `length` tall; square peg and holes. */
  count?: number;
  step?: number;
  square?: boolean;
  /** Pipe fitting (kernel/fitting.ts; diameter: the pipe's outside Ø, thick: the wall, length: its straights, depth: a
   *  socket's, clearance: the play round the pipe in one). */
  fitting?: "elbow" | "tee" | "reducer";
  diameter2?: number;
  angle?: number;
  bend?: number;
  sockets?: boolean;
  /** Spring: its kind, wire, active turns, ends, a torsion spring's legs (kernel/spring.ts; diameter: the mean coil). */
  spring?: "compression" | "extension" | "torsion";
  wire?: number;
  turns?: number;
  ends?: "open" | "closed" | "ground";
  leg?: number;
  /** Sprocket: the roller chain's size (kernel/sprocket.ts CHAINS: "08B", "ANSI 40"...). */
  chain?: string;
  plane: PlaneDef;
  diameter?: number;
  length?: number;
  pitch?: number;
  depth?: number;
  pattern?: "straight" | "diamond";
  bore?: number;
  teeth?: number;
  width?: number;
  flanges?: boolean;
  hubD?: number;
  hubL?: number;
  teeth2?: number;
  centres?: number;
  belt?: boolean;
  leaf?: number;
  thick?: number;
  knuckles?: number;
  pin?: number;
  clearance?: number;
}

/**
 * Supports for printing a part (a body of their own, made to print with it and broken off after): a column under
 * each face that overhangs more than `angle` from the vertical, `spacing` apart, `column` across with a `tip` where
 * it touches the part - down to the bed (the part's lowest point) or to the part below.
 */
export interface SupportsFeature extends FeatureBase {
  type: "supports";
  body: string;
  angle: number;
  spacing: number;
  column: number;
  tip: number;
}

/**
 * A standard part (doc/stdParts.ts): a screw, nut, washer, ball bearing or dowel of a size from the tables. It sits
 * on the plane: a screw's head on it, its shank down the other side of it (into the hole); a nut, washer or bearing
 * on it, its middle at the plane's origin.
 */
export interface StdPartFeature extends FeatureBase {
  type: "stdPart";
  kind: import("./stdParts").StdKind;
  size: string;
  length?: number;
  plane: PlaneDef;
}

/**
 * Bolt & Nut (doc/bolts.ts): a screw of a thread size from the tables (metric coarse or fine, UNC, UNF), its head,
 * its thread modelled or plain, a nut and washers, and the fit - the play a printed pair needs, and the holes it
 * goes through in the parts (close, normal, loose, or tapped in the last one; the head sunk in a counterbore). The
 * head sits on the plane, the shank goes down the other side of it, through the parts `grip` thick, the nut under
 * them. Bodies: the bolt (its id), the nut (id:2), the washers (id:3 under the head, id:4 over the nut).
 */
export interface BoltFeature extends FeatureBase {
  type: "bolt";
  series: import("./bolts").BoltSeries;
  size: string;
  head: import("./bolts").BoltHead;
  length: number;
  /** How much of it is threaded, from its end; 0: all of it. */
  threadLength: number;
  modelled: boolean;
  left?: boolean;
  nut: import("./bolts").BoltNut;
  washers: boolean;
  /** How thick the parts it holds are: the nut goes under them. */
  grip: number;
  hole: import("./bolts").BoltHole;
  sunk?: boolean;
  /** Print play, on the diameter: the bolt that much thinner and the nut's thread that much wider, half each. */
  play: number;
  /** The same bolt in every hole like the one it stands in, on that face (a pattern's holes each get one). */
  allHoles?: boolean;
  plane: PlaneDef;
}

export interface LipFeature extends FeatureBase {
  type: "lip";
  faces: FaceRef[];
  kind: "lip" | "groove";
  side: "inside" | "outside";
  width: number;
  height: number;
  clearance: number;
}

/**
 * A rib: lines of a sketch made a thin wall. Drawn on a face of the body it rises by `height`; drawn above the
 * body it goes down to it. Straight ends run on to the wall they point at.
 */
export interface RibFeature extends FeatureBase {
  type: "rib";
  path: PathRef;
  thickness: number;
  height: number;
  extend: boolean;
  /** The body it is joined to (missing: the one the lines are on or over). */
  target?: string;
}

/**
 * Repair bodies: gaps sewn, missing flat faces filled, hair-thin faces
 * removed, faces fixed and merged, inside-out solids turned - the shape
 * itself stays. Turns loose faces (an imported mesh or STEP surface) into a solid.
 */
/**
 * Connect: a smooth freeform bridge from one face to another (of two bodies,
 * or of one), made again from the faces on every rebuild. Like an extrude it
 * joins the bodies (Add / Auto), cuts its way through them (Cut), or is a
 * body of its own (New body).
 */
/**
 * A face of a body made freeform: its edges stay where they are, and the face
 * becomes a smooth surface through a grid of points over it - some of them
 * pulled out of it or pushed in.
 */
export interface FaceFreeformFeature extends FeatureBase {
  type: "faceFreeform";
  face: FaceRef;
  /**
   * More faces of the body, side by side with `face`, made one smooth
   * surface with it (no edge left where they met).
   */
  more?: FaceRef[];
  /**
   * The cage shaping it, laid over the face: points relative to the face's
   * middle (so it follows the face when an earlier step moves it). Its border
   * runs round the face's edge and stays there; the inside points are moved.
   */
  cage: { verts: Vec3[]; faces: [number, number, number, number][] };
  /** How many cells across the cage was laid (3, 5, 7, 9). */
  grid?: number;
}

export interface ConnectFeature extends FeatureBase {
  type: "connect";
  faces: [FaceRef, FaceRef];
  mode: "auto" | "new" | "join" | "cut";
  /** How far the bridge bows out of each face (1: plain; 0: straight across). */
  bulge?: number;
  /** Its outline, as a fraction of the faces' (1: their own edges). */
  size?: number;
  /** A curve the bridge follows from one face to the other (a sketch spline, say). */
  guide?: PathRef;
}

export interface RepairFeature extends FeatureBase {
  type: "repair";
  bodies: string[];
}

/**
 * Project as Edge: curves drawn onto a body's faces, the faces split along
 * them - a sketch's shapes along its normal (onto the faces seen from it), or
 * edges along a face's normal (onto that face).
 */
export interface ImprintFeature extends FeatureBase {
  type: "imprint";
  body: string;
  source?: ExtrudeSource;
  edges?: EdgeRef[];
  /** With edges: the face they are projected onto. */
  face?: FaceRef;
}

/**
 * Generate Geometry: a 3D Sketch's closed shapes (on its plane and its loop planes) made faces, sewn where they meet -
 * what they close all round a solid, the rest a surface; each a body of its own, following the sketch.
 */
export interface GenerateFeature extends FeatureBase {
  type: "generate";
  sketch: string;
}

/**
 * Wrap & Emboss: a sketch's shapes wrapped round a round face (lengths kept),
 * raised from it (height > 0) or sunk into it (height < 0).
 */
export interface WrapFeature extends FeatureBase {
  type: "wrap";
  source: ExtrudeSource;
  face: FaceRef;
  height: number;
}

/**
 * Fill: a surface stretched over a network of curves - the boundary (sketch
 * curves and body edges that close a loop) and guide curves inside it that
 * it passes through.
 */
export interface FillFeature extends FeatureBase {
  type: "fill";
  boundary: PathRef[];
  guides?: PathRef[];
  /** Along body edges: just touching (G0), tangent to the face there (G1) or curving on with it (G2). Sketch curves are always G0. */
  continuity?: "g0" | "g1" | "g2";
  /** One edge's own continuity, by fillEdgeKey (missing: `continuity`). */
  edgeContinuity?: Record<string, "g0" | "g1" | "g2">;
}

/** Which boundary edge of a Fill an edge continuity is for. */
export const fillEdgeKey = (r: EdgeRef): string => `${r.body}@${r.mid.map((x) => x.toFixed(3)).join(",")}`;

/**
 * Surface tools, by `op`:
 * - stitch: surface bodies sewn along the edges they share into the first of them (a solid where they close all round);
 * - unstitch: a body made loose faces (a surface body, each face on its own);
 * - extract: copies of faces, a surface body of their own;
 * - offset: copies of faces moved out along their normals `distance` (in for less than 0), a surface body of their own;
 * - ruled: the surface of straight lines from one edge to another, a body of its own;
 * - trim: a surface body cut by another body - what is outside it kept (or inside, `keep`);
 * - boundary: a surface spanning three or four curves or edges that close a loop (`paths`), a body of its own;
 * - blend: a smooth surface bridging two edges (`edges`), carrying on from the faces beside them (G1 or G2), a body of its own;
 * - match: a surface face (`faces[0]`) bent so its nearest side lies on an edge (`edges[0]`), G0 or G1 to the face beyond;
 * - fair: a surface face (`faces[0]`) smoothed `passes` times, its edges kept;
 * - untrim: faces (`faces`) given back their whole surface (holes and cut-away corners filled);
 * - flip: a body (`body`) with its faces turned the other way;
 * - midsurface: the surface halfway through a thin wall: from the faces of one side (`faces`), `distance` the wall's thickness (0: measured);
 * - round: a round of `distance` radius where surface bodies (`bodies`) meet, sewn into the first.
 */
export interface SurfaceFeature extends FeatureBase {
  type: "surface";
  op: "stitch" | "unstitch" | "extract" | "offset" | "ruled" | "trim" | "boundary" | "blend" | "match" | "fair" | "untrim" | "flip" | "midsurface" | "round";
  /** boundary: the curves round it. */
  paths?: PathRef[];
  /** blend, match: how smoothly it carries on from the faces beside (match: g0 or g1). */
  continuity?: "g0" | "g1" | "g2";
  /** blend: how far the faces' slopes reach into it (1: as far as the gap is wide). */
  tension?: number;
  /** fair: how many smoothing passes. */
  passes?: number;
  /** fair, match: a trimmed face (holes, a cut outline) cut back to its old outline on the new surface. (Steps made
   *  before this have it off: the whole (u, v) box, as they were.) */
  keepTrim?: boolean;
  /** stitch: the bodies sewn together (into the first). */
  bodies?: string[];
  /** unstitch, trim: the body changed. */
  body?: string;
  /** extract, offset: the faces. */
  faces?: FaceRef[];
  /** ruled: the two edges. */
  edges?: EdgeRef[];
  /** trim: the body it is cut with (it stays). */
  tool?: string;
  keep?: "outside" | "inside";
  /** offset: how far. */
  distance?: number;
}

/**
 * Simplify: small details taken off a body (for a lighter model to send, to mesh for analysis or to print fast):
 * rounds no bigger than `fillets` (radius) flattened back to their sharp edge, round holes no wider than `holes`
 * (diameter) filled. 0 or missing: those left.
 */
export interface SimplifyFeature extends FeatureBase {
  type: "simplify";
  body: string;
  fillets?: number;
  holes?: number;
  /** Faces no bigger than this (area, mm²) taken off - chamfers, little steps, lettering - the faces round them grown over. */
  smallFaces?: number;
}

/**
 * A local coordinate system (UCS): an origin and its own X, Y, Z - set on a corner of the part, along its edges. Its
 * three planes and three axes are there to sketch on and pick, and Measure gives places in it too while it is the
 * one in use (ProjectDoc.activeUcs).
 */
export interface UcsFeature extends FeatureBase {
  type: "ucs";
  origin: Vec3;
  xDir: Vec3;
  /** Its Z. */
  normal: Vec3;
}

export type Feature =
  | DomeFeature
  | CornerFeature
  | BoundaryFillFeature
  | RibGridFeature
  | PocketFeature
  | FillCavityFeature
  | BoundBodyFeature
  | StdPartFeature
  | BoltFeature
  | GearFeature
  | GeneratorFeature
  | SupportsFeature
  | MoldFeature
  | PrintSplitFeature
  | BodyCutFeature
  | RouterEdgeFeature
  | BoxJointFeature
  | LivingHingeFeature
  | FrameFeature
  | FlangeFeature
  | BeadFeature
  | PressInFeature
  | PerforateFeature
  | PathFlangeFeature
  | RestFeature
  | UcsFeature
  | SimplifyFeature
  | SurfaceFeature
  | DraftFeature
  | PipeFeature
  | FillFeature
  | ImprintFeature
  | GenerateFeature
  | WrapFeature
  | ConnectFeature
  | FaceFreeformFeature
  | FillToPlaneFeature
  | ThickenFeature
  | ThreadFeature
  | HoleFeature
  | BossFeature
  | SnapFeature
  | LipFeature
  | RibFeature
  | RepairFeature
  | ScaleFaceFeature
  | ReplaceFaceFeature
  | FreeformFeature
  | FreeformEditFeature
  | DeleteGeomFeature
  | MoveFaceFeature
  | SketchFeature
  | ExtrudeFeature
  | EdgeFeature
  | BooleanFeature
  | DeleteFeature
  | RevolveFeature
  | SweepFeature
  | LoftFeature
  | ShellFeature
  | TransformFeature
  | SplitFeature
  | PlaneFeature
  | AxisFeature
  | ConstructPointFeature
  | ImportFeature
  | ImageFeature;
export type FeatureType = Feature["type"];

export interface Variable {
  name: string;
  /** Expression; may reference other variables. */
  expr: string;
}

export interface SavedView {
  name: string;
  target: Vec3;
  distance: number;
  azimuth: number;
  elevation: number;
  ortho: boolean;
  /** Turned about the view direction (Rotate view 90 degrees), radians; none: level. */
  roll?: number;
}

/**
 * The name a newly saved view gets: "View n", the first n no saved view has. (Counted from how many there were, a
 * view saved after an earlier one was deleted took the name of one still there, and deleting either deleted both.)
 */
export function newViewName(views: readonly { name: string }[]): string {
  const taken = new Set(views.map((v) => v.name));
  let n = views.length + 1;
  while (taken.has(`View ${n}`)) n++;
  return `View ${n}`;
}

export type Units = "mm" | "cm" | "m" | "in" | "ft";

/** A measurement pinned in 3D: a label, optionally with a dimension line a→b. */
/** A thing a pinned measurement is of: a body, or a face, an edge or a corner of one (by its number on the body). */
/**
 * A selection set, as Fusion's: what was picked, kept under a name in the project and picked again in one tap from
 * the Browser. A face or an edge is kept with what it looks like (as a pin's are), so that it is found again after
 * the model changes and its number with it; a sketch's curves, planes and the rest by their ids.
 */
export interface SelectionSet {
  id: string;
  name: string;
  /** Faces, edges, bodies and corners (found again by look), or anything else picked as it was. */
  items: ({ of: PinOf } | { sel: Record<string, unknown> & { kind: string } })[];
}

export interface PinOf {
  kind: "body" | "face" | "edge" | "vertex";
  body: string;
  face?: number;
  edge?: number;
  vertex?: number;
  /**
   * A face or an edge as it was when last found: where its middle is, which way it faces or runs, and how big it
   * is. A change to the model can number a body's faces and edges anew: it is found again by these, not by its
   * number.
   */
  at?: Vec3;
  dir?: Vec3;
  size?: number;
  /** The step that made the face and which of its faces it is (an edge: of the faces either side), see FaceRef. */
  step?: string;
  curve?: string;
  steps?: string[];
  curves?: string[];
  /** The steps that made the body's faces then: a face made since can be this one made anew, one of theirs is not. */
  known?: string[];
}

export interface PinDef {
  /** What it measures ("Minimum distance"): said with it in the list of pinned measurements. */
  name?: string;
  /**
   * What was picked when it was pinned, and which of the measurements of that name it is (0: the first). With these
   * it is measured again whenever the model changes: `text`, `at`, `a` and `b` are then what it was when pinned,
   * shown only while what it measured cannot be found.
   */
  of?: PinOf[];
  nth?: number;
  /** A line through these points drawn with it, where a straight one from `a` to `b` will not do: an angle's arc. */
  path?: Vec3[];
  text: string;
  at: Vec3;
  a?: Vec3;
  b?: Vec3;
  /** Where its label was dragged to, from `at` (world units): the dimension line moves out with it, as in Fusion. */
  off?: Vec3;
  /** A 3D annotation (pmi.ts), not a measurement: drawn as one, with a leader from `at`. */
  pmi?: "note" | "datum" | "fcf" | "surface";
  /** A 3D annotation's label size (1: as a measurement's). */
  scale?: number;
}

/** Render: a place for the camera kept for pictures (a shot). */
export interface RenderShot extends SavedView {
  id: string;
  /** Picked for "Render the shots". */
  on: boolean;
  /** The model fitted in the picture (standard views), or the picture exactly as the view was (a view kept by hand). */
  fit?: boolean;
  /** Its own lens, mm (as on 35 mm film); missing: as the render's settings say. */
  lens?: number;
}

/** Render: how a body looks in pictures - a look from the list (render/looks.ts), and a colour of its own. */
export interface RenderLook {
  look: string;
  color?: string;
}

/** Render's part of a project: its shots and its bodies' looks. */
export interface RenderSetup {
  shots: RenderShot[];
  looks: Record<string, RenderLook>;
}

export interface ProjectDoc {
  format: "super";
  version: 2;
  name: string;
  features: Feature[];
  variables: Variable[];
  views: SavedView[];
  units: Units;
  /** Ids of bodies / sketches / planes hidden from the Items panel. */
  hidden: string[];
  pins: PinDef[];
  /** Selection sets (the Browser's): picks kept under a name, picked again in one tap. */
  selectionSets?: SelectionSet[];
  /** Notes drawn by hand on the model (tools/inkTool.ts), and whether they are hidden. */
  ink?: import("../tools/inkTool").InkStroke[];
  inkHidden?: boolean;
  /** Section views kept under a name (the Browser's Sections): a tap puts the cut back as it was. */
  sections?: { id: string; name: string; state: { plane: PlaneDef; offset: number; flipped: boolean; inset?: number; only?: boolean; flat?: boolean; tilt?: [number, number] } }[];
  /** Custom names for bodies (by body id), set from Items. */
  names: Record<string, string>;
  /** Items folders: any bodies / sketches / planes / images, grouped. */
  folders?: ItemFolder[];
  /** The Browser's own order of its rows (dragged there): ids, those not named after them as they come. */
  browserOrder?: string[];
  /** History groups: runs of steps next to each other, shown folded under one name. */
  historyGroups?: HistoryGroup[];
  /** Body colours (by body id), "#rrggbb"; missing = the default grey. */
  colors?: Record<string, string>;
  /** Surface textures for printing (by body id): put on its mesh in STL and 3MF files, the solid untouched. */
  textures?: Record<string, import("../io/texture").TextureSpec>;
  /** Infill for printing (by body id): a hollow inside a shell, crossed by a lattice, in its STL and 3MF; the solid untouched. */
  infills?: Record<string, import("../io/infill").InfillSpec>;
  /** See-through bodies: opacity 0–1 by body id (missing: solid). */
  opacity?: Record<string, number>;
  /** The coordinate system (a UCS step's id) Measure gives places in, beside the world's. */
  activeUcs?: string;
  /** Configurations: versions of the part, each its variables' values and its steps on or off (configurations.ts). */
  configurations?: Configuration[];
  /** The configuration put on last. */
  activeConfig?: string;
  /** How single faces look: a colour of their own, an image laid on them (a decal: a label, a logo). Shown, not made. */
  faceLooks?: FaceLook[];
  /** Render: shots and looks (render/setup.ts). */
  render?: RenderSetup;
  /** 3D printing: the printer's beds, each its bodies and where they lie on it (production/printBeds.ts). */
  printBeds?: import("../production/printBeds").PrintBed[];
  /** 3D printing: the filament slot set by hand for a colour ("#rrggbb", or "none" for no colour of its own). */
  filamentSlots?: Record<string, number>;
  /** 3D printing: faces where the slicer is to put supports, or keep them off (painted on its triangles in the 3MF). */
  supportMarks?: { face: FaceRef; mark: import("../production/printBeds").SupportMark }[];
  /** BIM: the material of each body (a material id, by body id). */
  materials?: Record<string, string>;
  /** BIM: the project's own materials (beside the library's). */
  customMaterials?: MaterialDef[];
  /** BIM: what the title block of the technical sheet and the drawings says. */
  info?: ProjectInfo;
  /** BIM: the project's one drawing, as projects saved before there could be several had it (read as the first of `drawings`). */
  drawing?: DrawingOptions;
  /** BIM: the project's drawings, each its own sheet. */
  drawings?: DrawingOptions[];
  /** 2D design: the project's 2D drawing (layers, objects, blocks, print settings). */
  draft2d?: import("../draft2d/types").Draft2D;
  /** Assemblies: how the bodies are held together (see assembly/joints.ts). */
  joints?: import("../assembly/joints").Joint[];
  /** Assemblies: the body that stands still (missing: the first of each group of joined bodies). */
  ground?: string;
  /** Assemblies: where the parts were left - each joint's value by its id (0, or missing: as modelled), and how far they are pulled apart (0 to 1). */
  pose?: { values: Record<string, number>; exploded?: number };
  /** Assemblies: key poses over time, played as a motion (see assembly/motion.ts). */
  motion?: import("../assembly/motion").MotionKey[];
  /** Assemblies: bodies that move as one (see assembly/assembly9.ts). */
  rigidGroups?: import("../assembly/assembly9").RigidGroup[];
  /** Assemblies: poses kept by name, to go back to. */
  poses?: import("../assembly/assembly9").NamedPose[];
  /** Assemblies: only these bodies are checked for running into each other (missing or fewer than 2: all). */
  contactSet?: string[];
  /** A body's mass given (kg), in place of its material's density times its volume. */
  massOverride?: Record<string, number>;
}

/** A version of the part: its variables' values, and the steps (of those there were) switched off in it. */
export interface Configuration {
  name: string;
  values: Record<string, string>;
  steps: string[];
  off: string[];
}

/** A face's own look (see ProjectDoc.faceLooks). */
export interface FaceLook {
  face: FaceRef;
  /** "#rrggbb". */
  color?: string;
  decal?: Decal;
}

/**
 * An image laid on a face, as a sticker: so wide and high (mm), turned (degrees), its middle moved this far from the
 * face's middle along the face (mm). Laid straight along the face's normal, so on a round face it follows the face
 * while the face turns away little.
 */
export interface Decal {
  /** data: URL */
  src: string;
  width: number;
  height: number;
  angle?: number;
  offset?: [number, number];
}

/** The drawing sheet: paper size, projection method, scale (missing: the largest that fits), what it shows. */
export interface DrawingOptions {
  /** Which drawing of the project it is. */
  id?: string;
  /** The print window's settings for this sheet (paper, area, scale, style). */
  plot?: Partial<import("../ui/plotLayout").PlotSettings>;
  /** The sheet's title (missing: the project's name). */
  title?: string;
  size?: "A4" | "A3" | "A2" | "A1" | "A0" | "ANSI A" | "ANSI B" | "ANSI C" | "ANSI D" | "ANSI E";
  portrait?: boolean;
  angle?: "first" | "third";
  scale?: number;
  hidden?: boolean;
  /** Old projects: the isometric view on or off (now in `views`). */
  iso?: boolean;
  /** Which views are drawn (missing: all four). */
  views?: { front?: boolean; top?: boolean; side?: boolean; iso?: boolean };
  /** The bodies drawn (missing: every body shown). */
  bodies?: string[];
  /** simple / table (with the parts list) / block (with a revision table): a block in the corner; horizontal: a strip along the bottom; vertical: a column down the right, with a revision table. */
  titleBlock?: "none" | "border" | "simple" | "table" | "block" | "horizontal" | "vertical";
  /** The revision table (Block and Vertical title blocks). */
  revisions?: DrawingRevision[];
  dateFormat?: "iso" | "dmy" | "mdy";
  units?: "mm" | "cm" | "m" | "in";
  /** Decimals shown in dimensions. */
  precision?: number;
  /** Decimals shown in angles. */
  anglePrecision?: number;
  comma?: boolean;
  /** Dual dimensions: each length also in a second unit - after it in brackets, or under it. */
  dual?: "after" | "below";
  /** The second unit (missing: inches on a metric drawing, millimetres on one in inches). */
  dualUnits?: "mm" | "cm" | "m" | "in";
  /** Decimals of the second unit (missing: 3 in inches, 2 otherwise). */
  dualPrecision?: number;
  /** Line widths, mm. */
  lines?: { visible?: number; hidden?: number; dims?: number; center?: number; section?: number };
  balloons?: boolean;
  /** Item numbers moved by hand: where each one's circle is (mm on the paper), by the part it numbers. */
  balloonAt?: Record<string, [number, number]>;
  /** The overall sizes dimensioned by themselves. */
  overall?: boolean;
  /** What was changed on an overall size, by its id (overall-width, overall-height, overall-depth): where it sits, its text, taken off. */
  overallDims?: Record<string, OverallEdit>;
  /** Views moved by hand: mm on the paper, by view. */
  moved?: Record<string, [number, number]>;
  dims?: DrawingDim[];
  notes?: DrawingNote[];
  /** Views added by hand: base views and projections. */
  extra?: DrawingView[];
  /** The isometric view's own scale (missing: picked to fit). */
  isoScale?: number;
  /** Pictures put on the sheet (a logo, a photo). */
  images?: DrawingImage[];
  /** Lines drawn on the sheet by hand: leaders, lines, splines, revision clouds. */
  shapes?: DrawingShape[];
  /** How long an arrowhead is, mm on the paper (missing: 3). */
  arrowSize?: number;
  /** How tall the dimensions' text is, mm on the paper (missing: 3.5); a dimension's own size wins. */
  dimText?: number;
  /** How tall new notes' and leaders' text is, mm on the paper (missing: 3.5), as AutoCAD's current text height. */
  textHeight?: number;
  /** The arrowheads' kind (missing: filled). */
  arrowStyle?: ArrowStyle;
  sections?: DrawingSection[];
  details?: DrawingDetail[];
  /** Centre marks and centrelines. */
  marks?: DrawingMark[];
  /** Hole tables (as Inventor's): each view's holes tagged, their places from an origin listed. */
  holeTables?: DrawingHoleTable[];
  /** Views cropped, broken, with sections broken out, by view id. */
  viewEdits?: Record<string, ViewEdit>;
}

/** A hole table: the whole circles of a view, tagged (A1, A2… by size), listed with where they are from `origin` (the view's coordinates) and their size; the table's top left corner at `at` (paper mm). */
export interface DrawingHoleTable {
  id: string;
  view: string;
  origin: [number, number];
  at: [number, number];
}

/**
 * A section view (A-A): the model cut along a line drawn on another view,
 * seen square to the cut, lined up with that view.
 */
export interface DrawingSection {
  id: string;
  letter: string;
  /** The view the cut line is on, and the line (that view's coordinates: model mm, y down). */
  view: string;
  a: [number, number];
  b: [number, number];
  /** The way the eye looks, on that view (a unit vector square to the line): where its arrows point. */
  look: [number, number];
  /** How far its middle is from its view's edge (mm on the paper). */
  gap: number;
}

/** Which way a base view looks at the model: a side, or an isometric corner (front/back, right/left). */
export type ViewOrient = "front" | "back" | "top" | "bottom" | "left" | "right" | "iso-fr" | "iso-fl" | "iso-br" | "iso-bl";

/**
 * A view added by hand: a base view (seen from any side or corner, put
 * anywhere), or one projected from another view - square on, lined up with
 * it, or from a corner (an isometric one).
 */
export interface DrawingView {
  id: string;
  /** A base view: the way it looks. */
  orient?: ViewOrient;
  /** A projection: the view it is projected from, and the way it goes from it on the paper (one of eight). */
  view?: string;
  dir?: [number, number];
  /** Projected square on: how far its middle is from its view's edge (mm on the paper). */
  gap?: number;
  /** A base view or an isometric projection: where its middle is on the paper. */
  at?: [number, number];
  /** Its own scale (missing: the sheet's; a lined-up projection always has its view's). */
  scale?: number;
  /**
   * An auxiliary view: square onto a slanted face, seen along a line on `view` (that view's coordinates: an edge of
   * the face seen edge on) - the face true to size. Put anywhere (`at`).
   */
  aux?: { a: [number, number]; b: [number, number]; /** Square to the line, on that view: the side the eye is on. */ look: [number, number] };
  /** An exploded base view: each part moved away from the middle of them all, by this times how far it is from it. */
  explode?: number;
}

/** What is done to a view once drawn: cut down to a box, broken (a stretch taken out of it), sections broken out. */
export interface ViewEdit {
  /** Only what is inside this box is kept (the view's coordinates). */
  crop?: [[number, number], [number, number]];
  /** A stretch taken out: "v" - between two upright lines at x = from and x = to; "h" - between two level ones. */
  breaks?: { dir: "h" | "v"; from: number; to: number }[];
  /** Inside a closed outline drawn on the view, the model cut away to `depth` mm below its nearest point. */
  brokenOut?: { pts: [number, number][]; depth: number }[];
}

/** A picture on the sheet (mm on the paper), kept as a data URL. */
export interface DrawingImage {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  src: string;
}

/** An arrowhead, as in a CAD program's dimension style: filled, open, a dot, an architectural tick, none. */
export type ArrowStyle = "filled" | "open" | "dot" | "tick" | "none";

/** How written words look (as AutoCAD's multiline text): bold, italic, underlined, lined up, framed, on a mask, turned. */
export interface TextLook {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  /** How its lines line up with each other (missing: on the side its leader comes from, else left). */
  align?: "left" | "center" | "right";
  /** A frame round the words. */
  frame?: "box" | "round" | "circle";
  /** A background mask: the paper's white under the words, hiding the lines they are on. */
  mask?: boolean;
  /** Turned, degrees (a note). */
  rotate?: number;
}

/** A line's type (as AutoCAD's linetypes). */
export type LineType = "dashed" | "dotted" | "dashdot" | "center";

/** A geometric tolerance's characteristic (ISO 1101). */
export type GdtKind =
  | "straightness"
  | "flatness"
  | "circularity"
  | "cylindricity"
  | "profileLine"
  | "profileSurface"
  | "parallelism"
  | "perpendicularity"
  | "angularity"
  | "position"
  | "concentricity"
  | "symmetry"
  | "runout"
  | "totalRunout";

/**
 * A line drawn on the sheet by hand (paper millimetres): a leader (an arrow from its first point, bent at the
 * others, with words at its last), a line through its points, a spline smoothly through them, a revision cloud
 * round the box its two points span.
 */
export interface DrawingShape extends TextLook {
  id: string;
  /** surface: a surface texture symbol (ISO 1302), datum: a datum feature (its letter in a box, a triangle on the feature), fcf: a geometric tolerance's frame (ISO 1101) - each at its last point, a leader from its first. */
  kind: "leader" | "line" | "spline" | "cloud" | "surface" | "datum" | "fcf" | "weld";
  pts: [number, number][];
  /** A leader's words. */
  text?: string;
  /** How tall the words are, mm (missing: 3.5). */
  size?: number;
  /** Its own arrowhead (missing: the drawing's). A line or a spline has none unless given one. */
  arrow?: ArrowStyle;
  /** Closed: a line or a spline back to its first point. */
  closed?: boolean;
  /** Dashed. */
  dashed?: boolean;
  /** Its own colour ("#d32f2f"; missing: black). */
  color?: string;
  /** Its own line weight, mm (missing: the drawing's thin lines). */
  weight?: number;
  /** Its line type (missing: continuous, or dashed when `dashed`). */
  linetype?: LineType;
  /** A leader: the landing (the shelf the words sit on), mm (missing: 2.5; 0: none). */
  landing?: number;
  /** A leader: where the landing meets the words - the middle of them, the middle of the top or the bottom line, or under them all. */
  attach?: "middle" | "top" | "bottom" | "underline";
  /** A leader: more arrows to the same words (as AutoCAD's Add Leader) - each from its tip, through its bends, to the landing. */
  more?: [number, number][][];
  /** A revision cloud: about how long each arc is, mm (missing: 5). */
  arc?: number;
  /** A revision cloud: its arcs turned in. */
  inward?: boolean;
  /** A revision cloud: its revision tag (the triangle with the revision in it). */
  tag?: string;
  /** A surface texture: any process, material removed, or none removed. */
  surf?: "any" | "removal" | "none";
  /** A surface texture: the process written over it ("ground"). */
  note?: string;
  /** A surface texture or a weld: all round (a circle where it bends). */
  around?: boolean;
  /** A weld symbol (ISO 2553): the weld's kind, the side it is on (the arrow's, the other, both), a field weld. Its size is `text`, its length `note`; `around`: all round. */
  weld?: "fillet" | "square" | "v" | "bevel" | "u" | "plug" | "spot";
  side?: "arrow" | "other" | "both";
  field?: boolean;
  /** A geometric tolerance: what it controls; its zone a diameter; its datums ("A B C"). */
  gdt?: GdtKind;
  dia?: boolean;
  datums?: string;
}

/** A detail view (B): a circle of another view drawn bigger. */
export interface DrawingDetail {
  id: string;
  letter: string;
  view: string;
  /** The circle (the view's coordinates). */
  c: [number, number];
  r: number;
  /** Its scale (missing: twice its view's). */
  scale?: number;
  /** Where its middle is on the paper. */
  at: [number, number];
}

/** A centre mark on a circle, or a centreline from a to b (a view's coordinates). */
export interface DrawingMark {
  id: string;
  view: string;
  /** cross: an intersection mark - where two edges would meet (a corner rounded off), `c`, from the near ends `a` and `b`. */
  kind: "center" | "line" | "cross";
  c?: [number, number];
  r?: number;
  a?: [number, number];
  b?: [number, number];
}

/** An overall size moved or given text by hand (the rest follows the model). */
export interface OverallEdit extends DimText {
  offset?: number;
  slide?: number;
  /** Its text's height (mm on the paper; missing: the drawing's own). */
  size?: number;
  /** Taken off (Overall sizes, switched off and on, brings it back). */
  hidden?: boolean;
}

/** What a dimension adds to its value: text before and after, a tolerance. */
export interface DimText {
  prefix?: string;
  suffix?: string;
  /** Symmetrical (± up), deviation (+up / -down), limits (the largest and smallest sizes), basic (boxed). */
  tol?: { kind: "sym" | "dev" | "limits" | "basic"; up?: number; down?: number };
}

/**
 * A dimension put on a drawing: its points in its view's own coordinates
 * (model mm, y down), so it stays on its edge at any scale or place of the view.
 */
export interface DrawingDim extends DimText {
  id: string;
  view: string;
  /**
   * Angle: from ray c→a to ray c→b, its arc `offset` mm (on the paper) from c. Arc length (arclen): the same arc, its
   * length written. Ordinate: the distance of b from the origin a along one direction (`dir`), written at the end of
   * a line from b `offset` mm across it.
   */
  kind: "length" | "distance" | "radius" | "diameter" | "angle" | "arclen" | "ordinate";
  /** A distance measured only across (h) or only up and down (v), as AutoCAD's DIMLINEAR; an ordinate's direction. */
  dir?: "h" | "v";
  a: [number, number];
  b?: [number, number];
  /** Circle (radius, diameter): its centre and radius. */
  c?: [number, number];
  r?: number;
  /** How far out from what it measures (mm on the paper); for a circle, past it. */
  offset: number;
  /** Circle: the leader's direction (radians). */
  angle?: number;
  /** A length or distance: its value moved along its line from the middle (mm on the paper, towards b); past an end, the line runs out to it. */
  slide?: number;
  /** An arc's angle: a point on the arc, so the angle goes round the way the arc does (past 180° too). */
  through?: [number, number];
  /** A min-max distance: the nearest and the farthest points of the two things it was measured between (a and b are one pair). */
  minmax?: { min: [[number, number], [number, number]]; max: [[number, number], [number, number]] };
  /** A min-max distance showing the farthest. */
  max?: boolean;
  /** How tall its text is, mm on the paper (missing: the sheet's dimension text height). */
  size?: number;
}

/** A note on the sheet (mm on the paper). */
export interface DrawingNote extends TextLook {
  id: string;
  x: number;
  y: number;
  text: string;
  /** How tall its letters are, mm on the paper (missing: 3.5). */
  size?: number;
  /** What it points at: a point on a view (that view's coordinates), its leader drawn to it. */
  to?: { view: string; p: [number, number] };
  /** Its own colour (missing: black). */
  color?: string;
}

/** A row of a drawing's revision table. */
export interface DrawingRevision {
  rev: string;
  note?: string;
  date?: string;
  by?: string;
}

/** The title block: who made it, for whom, which revision. */
export interface ProjectInfo {
  author?: string;
  company?: string;
  number?: string;
  revision?: string;
}

/**
 * A real material (see src/bim/materials.ts). Strengths in MPa, stiffness in
 * GPa, density in kg/m³, conductivity in W/(m·K), specific heat in J/(kg·K),
 * expansion in µm/(m·K). What isn't known is left out.
 */
export interface MaterialDef {
  id: string;
  name: string;
  category: string;
  /** The standard the grade is defined in (or the data comes from). */
  standard?: string;
  note?: string;
  /** How a body of it shows: "#rrggbb", and how see-through (glass). */
  color: string;
  opacity?: number;
  density: number;
  youngs?: number;
  poisson?: number;
  yield?: number;
  tensile?: number;
  compressive?: number;
  bending?: number;
  expansion?: number;
  conductivity?: number;
  specificHeat?: number;
  /** Elongation at break, %. */
  elongation?: number;
  /** Melting point (a metal's: where it starts to melt), °C. */
  melting?: number;
  /** The warmest it is used at for long (a plastic's: about where it starts to soften under load), °C. */
  maxTemp?: number;
}

/** The body colours offered by the Color tool: six, Custom the seventh (with Back, two rows of the card beside a body) (no Grey - a body is grey until given one; a tap on its lit colour makes it grey again). Bodies given another before keep it (shown as Custom). */
export const DEFAULT_BODY_COLOR = "#b9bec7";
export const BODY_COLORS: { name: string; hex: string }[] = [
  // Soft, muted tones (easy on the eyes, still easy to tell apart).
  { name: "Red", hex: "#b9726b" },
  { name: "Orange", hex: "#c29069" },
  { name: "Yellow", hex: "#c4b277" },
  { name: "Green", hex: "#83a67f" },
  { name: "Blue", hex: "#7c98c2" },
  { name: "Violet", hex: "#9a8bc0" },
];

/** The first, brighter palette → its softer version (projects saved before keep their choice). */
const OLD_COLORS: Record<string, string> = {
  "#e05a4f": "#b9726b",
  "#f08c3a": "#c29069",
  "#e8c547": "#c4b277",
  "#5fbf5a": "#83a67f",
  "#3fb6a8": "#71a39c",
  "#4f8ce0": "#7c98c2",
  "#8a6be0": "#9a8bc0",
  "#e06bb5": "#bb8aa9",
  "#9a7454": "#93806e",
};

/** A saved body colour as it is shown now. */
export function bodyColor(hex: string | undefined): string | undefined {
  return hex && (OLD_COLORS[hex.toLowerCase()] ?? hex);
}

/** The Fade levels offered next to Color (stored as an opacity: 1 = solid). */
export const BODY_OPACITY: { name: string; value: number }[] = [
  // (Named by how faded, as the Fade list says: 25% lets a little through.)
  { name: "None", value: 1 },
  { name: "25%", value: 0.75 },
  { name: "50%", value: 0.5 },
  { name: "75%", value: 0.25 },
];

export interface HistoryGroup {
  id: string;
  name: string;
  /** Feature ids (steps next to each other in History). */
  steps: string[];
}

export interface ItemFolder {
  id: string;
  name: string;
  /** Body ids and feature ids. */
  items: string[];
  /** A subfolder: the folder it sits in (missing: at the top). */
  parent?: string;
  /**
   * Steps (of a project just inserted) whose bodies belong here: those not built yet when the folder was made -
   * a step's second body, a pattern's copies - are put in when they first appear, and this goes.
   */
  fresh?: string[];
  /** A component: its bodies and sketches belong together - copied, pasted (into any tab) and kept as one. */
  component?: boolean;
  /** A rigid component: in Assemblies it moves as one piece, its own joints held where they are (missing: flexible). */
  rigid?: boolean;
  /** A rigid component's joints, where they were held when it was made rigid (by joint id; missing: as modelled, 0). */
  held?: Record<string, number>;
  /**
   * A linked component: what another project of the list made, inserted - and brought up to date when that project
   * is changed (linkedComponent.ts). `project`: its id in the list; `modified`: when it was saved as inserted; `ids`:
   * each of its steps' id there, to the id it has here (kept the same when updated, so what is built on it holds).
   */
  link?: { project: string; modified: number; ids: Record<string, string> };
}

export function emptyDoc(): ProjectDoc {
  return { format: "super", version: 2, name: "Untitled", features: [], variables: [], views: [], units: "mm", hidden: [], pins: [], names: {} };
}

/** A sketch curve that follows a body's edge (see SketchFeature.links). */
export interface EdgeLink {
  /** The curve. */
  id: string;
  edge: EdgeRef;
}

/** An offset of a face outline in a sketch on that face (see SketchFeature.outlineOffsets). */
export interface OutlineOffset {
  id: string;
  /** Positive grows a closed outline outward, negative goes inside it. */
  distance: number;
  /** Where the outline was tapped (sketch coordinates): the loop nearest it is offset. */
  at: Vec2;
  /** Just the edge nearest `at`, not the whole loop it is part of (Offset Edge's "Edge"). */
  single?: boolean;
  /**
   * With `single`: more edges of the outline, each the one nearest its point, offset together with the first -
   * those that join end to end as one run, their corners kept (several edges, not the whole loop).
   */
  also?: Vec2[];
  /** With `also`: a closed one (a hole's rim) grows or shrinks as the first does. Missing (made before this was so):
   *  the side is told by the middle of them all, and two holes side by side went different ways. */
  ownWay?: boolean;
}
