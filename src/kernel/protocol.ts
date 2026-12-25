// Messages between the main thread and the kernel worker. This file is the
// whole contract: the UI never touches kernel objects directly.

import type { Feature, PieceMarks, PlaneDef, SketchEntity, Vec3 } from "../doc/types";

export interface FaceInfo {
  center: Vec3;
  normal: Vec3;
  area: number;
  /** OpenCascade surface type: PLANE, CYLINDRE (sic), CONE, SPHERE, BSPLINE_SURFACE… */
  type: string;
  /** Set for flat faces: the plane a sketch on this face would use. */
  plane?: PlaneDef;
  /** Set for round (cylindrical) faces: the radius, and whether it's a hole (material outside it). */
  round?: { r: number; hole: boolean };
  /**
   * Set for round (cylindrical) faces: a point on the axis. (The middle is off the axis on a part of a round: the first
   * turn of a thread in a hole, a hole cut through a side.)
   */
  axis?: Vec3;
  /** Set for a ball, a cone or a ring face: its radius (a cone: the smaller end's, `r2` the bigger's, and its half angle in radians; a ring: the round's own radius). */
  bend?: { kind: "sphere" | "cone" | "torus"; r: number; r2?: number; half?: number };
  /** The step that made it (see provenance.ts). */
  step?: string;
  /** Which of that step's faces it is (the sketch curve it came from; see FaceRef.curve). */
  curve?: string;
  /** The step it used to be put down to (a Move its body went through, say): picks saved then name it by that. */
  was?: string;
}

export interface EdgeInfo {
  mid: Vec3;
  dir: Vec3;
  length: number;
  start: Vec3;
  end: Vec3;
  /** LINE, CIRCLE, ELLIPSE, BSPLINE_CURVE… */
  type: string;
  /** The steps that made the faces either side (sorted). */
  steps?: string[];
  /** Which faces of those steps (see EdgeRef.curves). */
  curves?: string[];
  /** The steps its faces used to be put down to, where that differs (see FaceInfo.was). */
  was?: string[];
  /** Where a round face meets itself (one face on both sides): drawn, but nothing to round or chamfer. */
  seam?: boolean;
}

export interface BodyMesh {
  id: string;
  name: string;
  /**
   * Which mesh this is: the same key, the same geometry (a body the step
   * didn't change). The worker sends only the key for a mesh the page already
   * has, and the view keeps what it drew for it.
   */
  key: number;
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  /** Triangle ranges (in index units) per face. */
  faceGroups: { start: number; count: number; face: number }[];
  /** Line-segment vertex pairs for all edges. */
  edgePositions: Float32Array;
  /** Ranges (in vertex units of edgePositions) per edge. */
  edgeGroups: { start: number; count: number; edge: number }[];
  faces: FaceInfo[];
  edges: EdgeInfo[];
  /** Edges with fewer than two faces: the body isn't closed there (not watertight). */
  openEdges: number[];
  /**
   * Hidden, and not drawn yet: no triangles made for it (a large file's hidden parts took minutes). Asked for when it
   * is shown (query "meshes").
   */
  lazy?: true;
}

/** A construction plane or axis (for an axis, plane.normal is its direction). */
export interface ConstructionInfo {
  id: string;
  name: string;
  plane: PlaneDef;
  /** A construction plane: how it was made (offset, midplane, 3 points…). */
  kind?: string;
  /** A construction plane: where its square is drawn (a point; put onto the plane) and how big, from what it was made from. */
  at?: Vec3;
  size?: number;
}

export interface FeatureError {
  featureId: string;
  message: string;
  /** The edges it is about (a round's edges left out, or the ones it has no room beside): points along each, for the page to show. */
  edges?: Vec3[][];
}

export interface RegenResult {
  bodies: BodyMesh[];
  /** Current plane of every sketch (sketches on faces follow the face). */
  sketchPlanes: Record<string, PlaneDef>;
  /** Outline of the face each face-attached sketch sits on (takes part in its regions). */
  sketchBoundaries: Record<string, SketchEntity[]>;
  /** 3D Sketch loop planes (see sketch/loopPlanes): their lines, laid on them, by the plane's id (its plane in sketchPlanes). */
  loops?: Record<string, SketchEntity[]>;
  /** Sketches whose curves the engine moved (they follow a body's edge that changed): their curves as they are now. */
  sketchEntities?: Record<string, SketchEntity[]>;
  /** Subtract / Union / Delete steps that don't say yet which patterns they used whole: those, by step (the page keeps them with the step). */
  whole?: Record<string, string[]>;
  /** Steps that left bodies standing apart: where each piece is, where that is not what the step says yet (kept with it too). */
  pieces?: Record<string, PieceMarks>;
  planes: ConstructionInfo[];
  axes: ConstructionInfo[];
  errors: FeatureError[];
  /** Steps that worked but had to give something up (a fillet that no longer fits…). */
  notes?: FeatureError[];
  ms: number;
  /** How long each step took the last time it was built (ms), by its id. */
  stepMs?: Record<string, number>;
  /** Lines drawn on a body that are not its edges (a cosmetic thread's wound line): segment pairs, by the step that drew them. */
  marks?: { body: string; step: string; segs: Float32Array }[];
  /** Every step built from nothing (none kept from before): the engine's memory then is about what the project itself takes. */
  fromNothing?: boolean;
  /** The engine's memory after it (MB): it never shrinks, so the page starts a fresh engine when it's big. */
  memoryMB?: number;
  /** About how much of the kernel's stack the errors it caught have taken for good (KB): past a lot, the page starts a fresh engine (see kernelErrors.ts). */
  kernelStackKB?: number;
}

/** A body's physical properties, measured on the solid itself (mm, mm², mm³). */
/** Two bodies that overlap (Inspect - Interference): how much of them is in both, and where. */
export interface Interference {
  a: string;
  b: string;
  volume: number;
  center: Vec3;
  box: [Vec3, Vec3];
}

export interface BodyProps {
  id: string;
  name: string;
  volume: number;
  area: number;
  /** Centre of mass (of the shape, as if all of one material). */
  center: Vec3;
  /** Its box: lowest corner, highest corner. */
  box: [Vec3, Vec3];
  /** Its inertia tensor about its centre of mass, along X, Y, Z, at a density of 1 (mm^5), row by row; worked out on its mesh. */
  inertia?: number[];
}

/**
 * A body's health, measured on the solid (for checking a model from the
 * console or the command line): valid, closed, how many solids and faces.
 */
export interface BodyHealth {
  id: string;
  name: string;
  valid: boolean;
  solids: number;
  shells: number;
  openEdges: number;
  /** Edges more than two faces meet at: pieces that only touch along an edge. */
  pinched: number;
  /** Hair-thin faces. */
  thin: number;
  volume: number;
  faces: number;
  edges: number;
  /** Its box: lowest corner, highest corner. */
  box: [Vec3, Vec3];
  /** Valid, closed, no hair-thin faces, a real volume. */
  healthy: boolean;
}

/** Where one body goes into another: a peg in a hole, or a part held between two flat walls. */
export interface Fit {
  kind: "round" | "flat";
  /** The room there is (mm), both sides together: the hole's diameter less the peg's. Less than 0: too big to go in. */
  clearance: number;
  /** The inner part's diameter, or how wide it is. */
  size: number;
  at: Vec3;
  dir: Vec3;
  /** The same fit in several places (four pegs). */
  count?: number;
}

/** Two bodies near each other. */
export interface BodyPair {
  a: string;
  b: string;
  /** What they have in common (mm3). Null: it could not be worked out. */
  shared: number | null;
  /** How near they come (0: they touch or overlap). */
  gap: number | null;
  fits: Fit[];
}

export interface BodyFits {
  pairs: BodyPair[];
  /** Pairs not measured, the time being up. */
  left: number;
  boxes: { id: string; box: [Vec3, Vec3] }[];
}

/** A view to draw: the model seen from `dir` (towards the viewer), `xAxis` to the right on the paper. */
export interface ViewSpec {
  id: string;
  dir: Vec3;
  xAxis: Vec3;
  /** A section view: a point on the cut plane (square to `dir`); what lies between the eye and it is taken off. */
  cut?: Vec3;
  /** A section cut this far (mm) behind the model's nearest point to the eye (a broken-out section's), in place of `cut`. */
  depth?: number;
  /** Exploded: each body moved away from the middle of them all by this times its distance from it. */
  explode?: number;
}

/** One body in a drawn view: SVG path data (mm on the paper at 1:1, y down). */
export interface ViewBody {
  id: string;
  /** Edges seen. */
  visible: string;
  /** Where two faces meet smoothly (drawn thin). */
  tangent: string;
  /** Edges behind (drawn dashed). */
  hidden: string;
  /** A point on one of its seen edges, near its middle: where a balloon's leader ends. */
  anchor?: [number, number];
  /** For a body hidden whole in this view (inside a housing): a spot on its hidden edges. */
  under?: [number, number];
  /** Its seen straight edges and circles (arcs), to dimension by tapping them. */
  edges: ViewEdge[];
  /** A section view: the faces the cut made, as closed outlines (to hatch). */
  section?: string;
  /** Its hatching only inside this outline (a broken-out section's). */
  sectionClip?: string;
}

/** A seen edge in a view (mm, y down): a line from a to b, or a circle (an arc from a through m to b; whole when a = b). */
export type ViewEdge = { a: [number, number]; b: [number, number] } | { a: [number, number]; m: [number, number]; b: [number, number]; c: [number, number]; r: number };

/** A drawn view: each body, and the box around them all (2D, y down). */
export interface ProjectedView {
  id: string;
  bodies: ViewBody[];
  box: [[number, number], [number, number]] | null;
  /** Cropped, broken or broken out already (drawingSheet's editViews): not done again. */
  edited?: boolean;
  /** Stretches a break took out: along x (axis 0) or y, where (after it) and how long - sizes across it add them back. */
  gaps?: { axis: 0 | 1; at: number; len: number }[];
  /** Thin lines of its own: break lines, a broken-out section's edge. */
  thin?: string;
  /** A section: the bodies that could not be cut, so are not in it. */
  uncut?: string[];
}

/** "mesh": each body as triangles, as finely as an STL (for a 3MF), JSON: { id, positions, indices }[]. */
/** "x_t" / "x_b": XT, text or binary - exact solids, as a STEP file has them, for programs that read XT. */
/** "facets": as "mesh", but in few facets (24 a turn): for a building model (IFC). */
export type ExportFormat = "stl" | "step" | "mesh" | "facets" | "x_t" | "x_b";

export type Request =
  | { type: "init"; threads?: number }
  // (`refuse`: steps that broke an engine down before, as they are now - refused with words, not tried again.)
  // (`stuck`: those of them refused for never coming back - see the engine's STUCK_TEXT.)
  // (`keep`: the room the engine's kept versions have - see the engine's pastVersions.ts: where the page puts a
  // fresh engine in its place (MB), and the most they may hold, a phone's less.)
  | { type: "regenerate"; features: Feature[]; saved?: boolean; refuse?: string[]; stuck?: string[]; keep?: { swapMB: number; capMB: number }; hidden?: string[] }
  | { type: "export"; features: Feature[]; format: ExportFormat; bodies?: string[]; colors?: Record<string, string>; names?: Record<string, string> }
  | { type: "properties"; features: Feature[] }
  | { type: "interference"; features: Feature[]; bodies?: string[] }
  | { type: "sizes"; features: Feature[]; body: string }
  /** A question asked of the bodies as the steps make them (see engine.ts query): its kind, and what it needs. */
  | { type: "query"; features: Feature[]; kind: string; args: unknown }
  | { type: "common"; features: Feature[]; a: string; b: string }
  | { type: "health"; features: Feature[] }
  | { type: "fits"; features: Feature[]; bodies?: string[] }
  | { type: "drawing"; features: Feature[]; views: ViewSpec[]; bodies?: string[] }
  // Taken at once, not in turn: the rebuild `of` (its request's id) ends before its next step. That one only: not
  // an export or a drawing working through the same steps, nor the rebuild after it.
  | { type: "stop"; of: number };

export type Response =
  | { type: "ready" }
  | { type: "regenerated"; result: RegenResult }
  | { type: "exported"; blob: Blob }
  | { type: "properties"; bodies: BodyProps[] }
  | { type: "interference"; pairs: Interference[] }
  // (Null: no such body. `volume` null: an open surface.)
  | { type: "sizes"; sizes: { volume: number | null; box: [Vec3, Vec3] } | null }
  | { type: "query"; result: unknown }
  // (Null: a body not there, or it could not be worked out.)
  | { type: "common"; volume: number | null }
  | { type: "health"; bodies: BodyHealth[] }
  | { type: "fits"; fits: BodyFits }
  | { type: "drawing"; views: ProjectedView[] }
  // (`fault`: the step the engine broke down on, when that is what ended it.)
  | { type: "error"; message: string; fault?: string }
  // Not an answer (id 0): the step a long rebuild is at.
  | { type: "step"; featureId: string };

export interface Envelope<T> {
  id: number;
  msg: T;
}
