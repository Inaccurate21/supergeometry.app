import { acceptFor, createVariable } from "../io/insert";
import { QuickActions } from "./quickActions";
import { isTouchDevice } from "../device";
import { simplifyStroke } from "../sketch/freehand";
import { Box3, BufferGeometry, DoubleSide, Line, LineBasicMaterial, LineDashedMaterial, Mesh, MeshBasicMaterial, Points, PointsMaterial, ShapeUtils, Vector2, Vector3 } from "three";
import type { EdgeLink, EdgeRef, ExtrudeSource, FaceRef, Feature, OutlineOffset, PlaneDef, PointRef, SketchConstraint, SketchEntity, SketchFeature, SketchFill, SketchRedo, SketchRef, SketchRepeat, SketchText, Vec2, Vec3 } from "../doc/types";
import { genOf } from "../doc/types";
import { add as add3, dot, GROUND, niceStep as niceStepOf, originOnPlane, patternSpacing, planeY, roundSig, scale as scale3, startSize, sub as sub3, toPlane, toWorld } from "../geom";
import { addForUser, addStrict, constraintError, constraintName, copiedConstraints, cornersRenamed, definedCurves, LINKED, lockedCentres, measureConstraint, pointOf, pointsOf, refsOf, lengthFromHeldEnd, setValueStrict, sizeStrict, sizeOf as sizeOfFn, solve, swapLineEnds, touchingEnds, withLeads, collapsedByBend, collapsedCopies, sizeFromHeldCorner, solveFine } from "../sketch/constraints";
import { el, isExpression } from "../ui/ui";
import { caretToEnd, selectAll, textField, type TextField } from "../ui/textField";
import { nearestSnap } from "../sketch/snapPick";
import { arrangement, closestOnEntity, type Region } from "../sketch/regions";
import { loopParent } from "../sketch/loopPlanes";
import { overlaps, type Overlap } from "../sketch/overlaps";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import type { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { Gimbal, IN_PLANE, type GimbalPart } from "./gimbal";
import { choiceMenu, curvesNear } from "./selectOther";
import { combNote, combsOf, sketchCurvePoints } from "./combTool";
import { tr } from "../i18n";
import { SCENE } from "../theme";
import { buildConstraints, CONSTRAINT_BUTTONS, constraintGlyph, ConstraintGlyphs, dimOf, distanceOf, equalKept, existingConstraints, letGoOfMoved, setDim, takenOff } from "./sketchConstraints";
import { OSNAP_LIST, settings, type Osnap } from "../settings";
import type { AutoTag } from "../ui/autoSizes";
import { isCoarse, screenClass } from "../device";
import { arcFrom3, closestOnPrim, entityCorners, entityPolylines, entityPrims, evalPrim, splineHeights, boundsOf, distanceTo, ownHandle, validKnots } from "../sketch/curves";
import { conicSpline, equationSpline } from "../sketch/equation";
import { outlineCurves, silhouetteCurves } from "../sketch/silhouette";
import { closeSketchCheck, showSketchCheck } from "../ui/sketchCheckWindow";
import { sectionCurves } from "../sketch/meshSection";
import {
  offsetChain,
  outlineOffsetCurves,
  defaultOffset,
  connectedChain,
  angleLines,
  explode,
  explodeJoined,
  alignOne,
  alignShape,
  endNear,
  joinCurves,
  extend,
  joinEnds,
  splitAny,
  breakAt,
  followSplit,
  carryConstraints,
  joinCutEnds,
  centreArc,
  chamferConstraints,
  chamferCorner,
  dogboneCorner,
  dogboneEnds,
  dogboneConstraints,
  chamferEnds,
  lineMeet,
  filletConstraints,
  filletEnds,
  filletCorner,
  guidePoints,
  mirrorXf,
  offsetEntity,
  offsetSeveral,
  splineEnds,
  leanSpline, projectPolyline,
  rotateXf,
  scaleXf,
  transformEntity,
  translateXf,
  trim,
  uid,
} from "../sketch/edit";
import { FONTS, hasFont, importFont, textEntities, textItemEntities } from "../sketch/text";
import { curvesOfText, followText, similarOf, textCurveId, textMoved, textOfCurve, textsAfter } from "../sketch/textItems";
import type { TextAlign, TextOpts } from "../sketch/textLayout";
import { DragTyping } from "./dragTyping";
import { DimWidget } from "./annotate";
import { closedShape, edgeGaps, enclosing, gapCentre, gapThatWay } from "../sketch/edgeGaps";
import { PatternBox } from "./patternBox";
import { axisDrag, Handle, ringTurn } from "./handles";
import { ExtrudeOp, LoftOp, RevolveOp, SweepOp } from "./ops";
import { splitRegions } from "./select";
import { CopyToggle, copyMode } from "./copyToggle";
import type { PanelItem, ToolItem } from "../ui/ui";
import { fmtDeg, bareExpr, evaluate, fmtLen, toDisplay, trim as trimNum, UNIT_LABEL, units, withUnitOf } from "../units";
import { showConstraintList, type ConstraintRow } from "./constraintList";
import type { ToolPointer } from "../view/input";
import { dotMaterial, sketchToWorld, snapGlyphMaterial, type SnapGlyph } from "../view/viewport";
import { FILL_KINDS, FILL_PREFIX, fillCurves, fillUnit, refill, regionAt, withoutFills } from "../sketch/fill";
import { applyRepeats, REPEAT_MOST, REPEAT_PREFIX, makeBlock, notedOut, placeBlock, withSwapped } from "../sketch/repeat";
import { gridOutlines, qrModules, type QrLevel } from "../sketch/qrOutline";
import { nacaPoints } from "../sketch/airfoil";
import { isoSnap, offsetSides, openEndCount, parsePointList, pastedCurves, patternAlong, polarSnap, arcSlotCurves, bisectorLine, lineThrough, sketchReport, smallGaps, spiralPoints, splineAddPoint, splineRemovePoint, splineReverse, splineSimplify, tangentCircle, tangentLine } from "../sketch/sketchExtras";
import { pickFile } from "../io/insert";
import { sketchApart, type Clip, type ClipSketch } from "../doc/clip";
import { edgeRefOf, edgesOfFace, hitToSel, sourceFrame, sourcesOf, type AppContext, type Sel, type Tool } from "./tool";
import { showGuide } from "../ui/toolDemo";
import { projectOnto } from "../sketch/projectOnto";
import { revolveProfile } from "../sketch/revolveProfile";
import { remembering } from "../ui/repeat";
import { openPlot } from "../ui/plot";
import { printBody, printExtents } from "../sketch/sketchPrint";

export type SketchKind = Kind;
type Kind =
  | "split"
  | "select"
  | "line"
  | "arc"
  | "spline"
  | "bodyDraw"
  | "rect"
  | "circle"
  | "ellipse"
  | "point"
  | "dimension"
  | "slot"
  | "break"
  | "join"
  | "polygon"
  | "text"
  | "project"
  | "offset"
  | "fill"
  | "fillet"
  | "move"
  | "scale"
  | "patternLinear"
  | "patternCircular"
  | "rotate"
  | "mirror"
  | "trim"
  | "extend"
  | "align"
  | "delete";

/** Polygon variants by side count. */
/** The constraints without the links that hold offset copies to what they were made from. */
const withoutCopies = (cs: SketchConstraint[]) => cs.filter((c) => !(c.type === "follow" && c.how?.offset !== undefined && !c.how.mirror));
const POLYGON_NAMES: Record<number, string> = { 3: "Triangle", 4: "Square", 5: "Pentagon", 6: "Hexagon", 8: "Octagon" };

/** Asked once curves are picked and the turn still needs its centre. */
const CENTRE_HINT = {
  patternCircular: "Now tap the centre to repeat them around. It snaps to line ends, middles and centres.",
  rotate: "Now tap the point to turn them around. It snaps to line ends, middles and centres.",
};

const HINTS: Record<Kind, string> = {
  select: "Tap a line to set its size: type it in the box beside the line. Tap a second to tie them together. Double-tap picks a whole shape.",
  line: "Tap to place points. Closing a shape ends the line; a double tap ends it sooner.",
  arc: isCoarse ? "Drag from one end of the arc to the other, then drag to bend it." : "Click where the arc starts and ends, then a third point to bend it.",
  spline: "Tap points for the curve to pass through. Tap the first point to close it, or double-tap to stop.",
  bodyDraw: "Tap points on a body - or on to another - for straight lines. Tap the first point to close; right-click or double-tap ends the line.",
  rect: "Tap one corner, then the opposite corner.",
  circle: "Tap the centre, then tap again to set the size.",
  ellipse: "Tap the centre, then the end of the long side, then tap to set the width.",
  dimension: "Tap a line (its length), a circle or arc (its size), or two things: two points or a point and a line (the distance), two lines (the distance, or the angle). Then type the size.",
  point: "Tap where a point goes (it snaps to ends, middles and centres). Each tap is a point.",
  slot: "Tap the centre of one rounded end, then of the other, then tap to set the width.",
  break: "Tap a curve where another crosses it: it is cut there, and every piece stays (Trim would take one away).",
  polygon: "Tap the centre, then where a corner should be.",
  text: "Tap where the text should start, then type it in the card.",
  project: "Tap edges of a body, or lines of another sketch, to copy them here. Double-tap copies a whole sketch.",
  offset: "Tap a line or shape - or an edge of a body - to draw a copy of it a set distance away.",
  fill: "Tap inside a closed shape: it is filled with the pattern. Tap a shape that has one to change it.",
  fillet: "Tap a corner to round it, or two lines that meet. Then drag or type the radius.",
  move: "Tap what to move, then drag the arrows to move it or the ring to turn it, or type.",
  scale: "Tap what to resize, then drag the middle square (an arrow's end: one way only), or type a factor.",
  patternLinear: "Tap what to repeat, then drag an arrow to space the copies, and set how many.",
  patternCircular: "Tap what to repeat (double-tap for a whole shape), then tap the centre to repeat it around.",
  rotate: "Tap what to turn (double-tap: a whole shape), then the point to turn it about, and set the angle.",
  mirror: "Tap a shape, then tap the line to flip it across. Any line works, even one of its own.",
  trim: "Tap the piece of a line to cut away, or swipe across several.",
  align: "Tap the line to move, then the line it should line up with.",
  extend: "Tap a line near the end to lengthen, then tap the line it should reach.",
  delete: "Tap lines or shapes to delete them.",
  split: "Tap a line or arc to cut it in two at its middle.",
  join: "Tap a line or an arc: it is joined with the one it continues (a line on the same axis, an arc on the same circle) - one curve from then on.",
};

/**
 * Does segment from→to run alongside line a–b - nearly the same direction
 * (within 10°), off its line, and beside it for a good part (not just carrying
 * on past its end, which is how a line is extended)?
 */
function runsAlongside(a: Vec2, b: Vec2, from: Vec2, to: Vec2, minOff: number): boolean {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 1e-12) return false;
  const d: Vec2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const u: Vec2 = [to[0] - from[0], to[1] - from[1]];
  const lu = Math.hypot(u[0], u[1]);
  if (lu < 1e-12) return false;
  if (Math.abs(d[0] * u[1] - d[1] * u[0]) / lu > Math.sin((10 * Math.PI) / 180)) return false;
  const off = Math.abs((from[0] - a[0]) * d[1] - (from[1] - a[1]) * d[0]);
  if (off <= minOff) return false;
  const t0 = (from[0] - a[0]) * d[0] + (from[1] - a[1]) * d[1];
  const t1 = (to[0] - a[0]) * d[0] + (to[1] - a[1]) * d[1];
  const overlap = Math.min(Math.max(t0, t1), len) - Math.max(Math.min(t0, t1), 0);
  return overlap > 0.2 * Math.abs(t1 - t0);
}

/** The hint for a tool, as its chosen variant works. */
/** A tool's name over its video guide, where it is not its id. */
const GUIDE_NAMES: Partial<Record<Kind, string>> = { bodyDraw: "3D Sketch", patternLinear: "Linear pattern", patternCircular: "Circular pattern" };

/** A line drawn from its middle: the first tap is the middle, the second one end, the other end opposite it. */
const midLine = (kind: Kind): boolean => kind === "line" && memory.line === "mid";
/** Line's ways that are made from curves tapped (construction lines): bisector, through a point, touching circles. */
type ConLine = "bisector" | "parallel" | "perp" | "angle" | "tanPoint" | "tan2";
const CON_LINES = new Set<string>(["bisector", "parallel", "perp", "angle", "tanPoint", "tan2"]);
const conLine = (kind: Kind): boolean => kind === "line" && CON_LINES.has(memory.line);

function hintOf(kind: Kind): string {
  if (midLine(kind)) return "Tap the middle of the line, then one of its ends.";
  if (kind === "arc" && memory.arc === "center") return "Tap the centre, then where the arc starts, then where it ends.";
  if (kind === "arc" && memory.arc === "conic") return "Tap where the conic starts and ends, then the corner both ends head to. Rho sets how full it is (0.5: a parabola).";
  if (kind === "rect" && memory.rect === "center") return "Tap the centre, then a corner.";
  if (kind === "rect" && memory.rect === "3pt") return "Tap two corners along one side, then tap to set the width.";
  if (kind === "rect" && memory.rect === "mid") return "Tap the middle of one side, then a corner of the side across.";
  if (kind === "circle" && memory.circle === "2pt") return "Tap two points on opposite sides of the circle.";
  if (kind === "circle" && memory.circle === "3pt") return "Tap three points on the circle's edge.";
  if (kind === "line" && memory.line === "bisector") return "Tap two lines, each on the side the halving line should run between: it goes out from where they meet.";
  if (kind === "line" && (memory.line === "parallel" || memory.line === "perp" || memory.line === "angle")) return `Tap a line, then the point the new line goes through: ${memory.line === "parallel" ? "parallel to it" : memory.line === "perp" ? "square to it" : "at the angle on the card"}, as long as it.`;
  if (kind === "line" && memory.line === "tanPoint") return "Tap the point it starts from, then a circle or arc near where it should touch it.";
  if (kind === "line" && memory.line === "tan2") return "Tap two circles or arcs, each near where the line should touch it (both on one side: along the outside; on opposite sides: crossing between them).";
  if (kind === "circle" && memory.circle === "tan2") return "Tap two lines, arcs or circles, each near where the circle should touch it: a circle of the radius on the card touching both.";
  if (kind === "circle" && memory.circle === "tan3") return "Tap three lines, arcs or circles, each near where the circle should touch it: the circle touching all three.";
  if (kind === "slot" && memory.slot === "arc3") return "Tap the centre of one rounded end, a point the slot's middle line runs through, the centre of the other end, then tap to set the width.";
  if (kind === "fillet" && memory.corner === "chamfer") return "Tap a corner where two lines meet to cut it off straight.";
  if (kind === "fillet" && memory.corner === "dogbone") return "Tap an inside corner: a round relief of the cutter's radius, so a square part fits in a milled or cut pocket.";
  if (kind === "spline" && memory.spline === "control") return "Tap points that pull the curve towards them. Tap the first to close it, or double-tap to stop.";
  if (kind === "project" && memory.project === "silhouette") return "Tap a body: its outline, seen square to the sketch, is drawn on it (lines, arcs, circles and curves).";
  if (kind === "project" && memory.project === "section") return "Tap a body - a mesh from a file too: where the sketch's plane cuts it is drawn on it (lines, arcs, circles and curves).";
  if (kind === "project" && memory.project === "faceCurves") return "Tap a curved face where its lines should run: its two lines through that point (along and across the face) are drawn on the sketch.";
  if (kind === "split" && memory.split === "point") return "Tap a curve right where it should be broken: it is cut in two there (Break at Point).";
  if (kind === "polygon" && memory.polygon === "circumscribed") return "Tap the centre, then the middle of a side.";
  if (kind === "polygon" && memory.polygon === "edge") return "Tap one end of a side, then the other: the polygon is drawn on its left.";
  if (kind === "trim" && memory.trim === "join") return "Tap a line to merge it with the one it continues.";
  if (kind === "spline" && memory.spline === "draw") return isTouchDevice ? "Draw with one finger, like a pencil (two move the view). End where you began to close it." : "Press and drag to draw, like a pencil. End where you began to close it.";
  return HINTS[kind];
}

/** How a spline's points are taken (Draw makes fit splines). */
const splineMode = (): "fit" | "control" => (memory.spline === "control" ? "control" : "fit");

/** "2 lines, 1 curve" - what a freehand stroke was made into. */
function describePieces(es: SketchEntity[]): string {
  const n = (k: string) => es.filter((e) => e.kind === k).length;
  const part = (c: number, one: string, many: string) => (c ? `${c} ${c === 1 ? one : many}` : "");
  return [part(n("line"), "line", "lines"), part(n("arc"), "arc", "arcs"), part(n("circle"), "circle", "circles"), part(n("spline"), "curve", "curves")].filter(Boolean).join(", ");
}

const memory = { line: "2pt" as "2pt" | "mid" | ConLine, conAngle: 45, fitTol: 0.05, arc: "3pt" as "3pt" | "center" | "conic", rho: 0.5, circle: "center" as "center" | "2pt" | "3pt" | "tan2" | "tan3", tanR: 5, corner: "round" as "round" | "chamfer" | "dogbone", textFont: "roboto", trim: "cut" as "cut" | "join", offsetMode: "chain" as "edge" | "chain", pattern: "patternLinear" as "patternLinear" | "patternCircular", rect: "center" as "diagonal" | "center" | "3pt" | "mid", ellipse: "center" as "center" | "axis" | "box", slot: "cc" as "cc" | "overall" | "center" | "arc3", spline: "fit" as "fit" | "control" | "draw", sides: 6, fillet: 2, offset: 2, textSize: storedTextSize(), textAlign: "left" as TextAlign, textSpacing: 0, textUnder: false, textGap: 0, textShift: 0, split: "middle" as "middle" | "point", project: "edges" as "edges" | "silhouette" | "section" | "faceCurves", polygon: "inscribed" as "inscribed" | "circumscribed" | "edge", polygonRegular: false };

/** The last equation curve typed: the next starts from it. */
let equationMemory = { x: "20*cos(t)", y: "10*sin(t)", t0: "0", t1: "2*pi", n: "48" };

/** Fill Pattern as it was last used: the next shape filled starts the same. */
// (Its sizes are shares of the shape filled, in hundredths: 5 is about twenty rows across a shape of any size.)
const fillMemory: Omit<SketchFill, "id" | "at"> = { kind: "lines", spacing: 5, angle: 45, size: 8, rel: true };

/**
 * The way each tool draws (Rectangle: Center, Diagonal...) survives a reload:
 * a window drawn all by centre rectangles came back to Diagonal halfway through.
 */
const VARIANTS: Record<string, readonly string[]> = { line: ["2pt", "mid", "bisector", "parallel", "perp", "angle", "tanPoint", "tan2"], ellipse: ["center", "axis", "box"], slot: ["cc", "overall", "center", "arc3"], rect: ["diagonal", "center", "3pt", "mid"], circle: ["center", "2pt", "3pt", "tan2", "tan3"], arc: ["3pt", "center", "conic"], spline: ["fit", "control", "draw"], corner: ["round", "chamfer", "dogbone"], trim: ["cut", "join"], split: ["middle", "point"], project: ["edges", "silhouette", "section", "faceCurves"], polygon: ["inscribed", "circumscribed", "edge"] };
try {
  const saved = JSON.parse(localStorage.getItem("sg.sketchVariants") ?? "{}") as Record<string, string>;
  for (const [k, v] of Object.entries(saved)) if (VARIANTS[k]?.includes(v)) (memory as unknown as Record<string, string>)[k] = v;
  // Rectangle draws from its centre by default (asked for): a Diagonal kept from before that is set back once.
  if (!localStorage.getItem("sg.rectCentre")) {
    memory.rect = "center";
    localStorage.setItem("sg.rectCentre", "1");
    storeVariants();
  }
} catch {
  /* nothing saved, or no storage */
}
// Keep regular (Polygon's card) survives a reload too.
try {
  memory.polygonRegular = localStorage.getItem("sg.polygonRegular") === "1";
} catch {
  /* no storage */
}
function keepRegularStore(v: boolean): void {
  try {
    localStorage.setItem("sg.polygonRegular", v ? "1" : "0");
  } catch {
    /* no storage */
  }
}
/** A tool's way of drawing set from outside (the tutorial's circle is drawn from its centre). Gives the way it had. */
export function sketchVariant(tool: string, way: string): string | undefined {
  const was = (memory as unknown as Record<string, string>)[tool];
  if (!VARIANTS[tool]?.includes(way)) return was;
  (memory as unknown as Record<string, string>)[tool] = way;
  storeVariants();
  return was;
}

/** How many sides Polygon draws, set from outside (the tutorial's bolt head is a hexagon). Gives the number it had. */
export function sketchSides(n: number): number {
  const was = memory.sides;
  memory.sides = n;
  return was;
}

function storeVariants(): void {
  try {
    localStorage.setItem("sg.sketchVariants", JSON.stringify(Object.fromEntries(Object.keys(VARIANTS).map((k) => [k, (memory as unknown as Record<string, string>)[k]]))));
  } catch {
    /* private window: just this session */
  }
}

/** A text size has been typed (now or before a reload): until then Text starts at a size that shows in the view. */
// (Declared with no value here on purpose: the size is read from storage above this line, as the file loads.)
var textSizeChosen: boolean | undefined;

/** The text size survives a reload (a ruler's 3.5 mm numbers came back at 10 mm after one). */
function storedTextSize(): number {
  try {
    const v = Number(localStorage.getItem("sg.textSize"));
    if (v > 0) textSizeChosen = true;
    return v > 0 ? v : 10;
  } catch {
    return 10;
  }
}
function storeTextSize(v: number): void {
  textSizeChosen = true;
  try {
    localStorage.setItem("sg.textSize", String(v));
  } catch {
    /* private window: just this session */
  }
}

interface Snap {
  uv: Vec2;
  /** Where the pointer really was (before snapping). */
  raw?: Vec2;
  label?: string;
  guides?: [Vec2, Vec2][];
  /** Snapped onto an existing sketch point (drawing then adds a Coincident constraint). */
  ref?: PointRef;
  /** On these curves (a point on a line/circle/arc: kept on it). */
  on?: string[];
  /** The middle of this line (kept there). */
  mid?: string;
  /** The line being drawn runs parallel / at right angles to this line. */
  dir?: { type: "parallel" | "perpendicular"; curve: string };
  /** A point of the model (a corner, a round end's centre): drawing there stays there. */
  model?: boolean;
  /** The arc being bent runs smoothly on from these lines (kept tangent to them). */
  tan?: string[];
}

/** Something the cursor can slide along: a line (through p, along d) or a circle. */
type Locus =
  | { kind: "line"; p: Vec2; d: Vec2; label: string; guide?: Vec2; seg?: [Vec2, Vec2]; on?: string; dir?: Snap["dir"]; show?: [Vec2, Vec2]; axis?: 0 | 1 }
  | { kind: "circle"; c: Vec2; r: number; label: string; on?: string; tan?: { curve: string; ok(q: Vec2): boolean }; show?: [Vec2, Vec2] };

function nearestOnLocus(L: Locus, q: Vec2): Vec2 {
  if (L.kind === "circle") {
    const dx = q[0] - L.c[0];
    const dy = q[1] - L.c[1];
    const l = Math.hypot(dx, dy) || 1;
    return [L.c[0] + (dx / l) * L.r, L.c[1] + (dy / l) * L.r];
  }
  const t = (q[0] - L.p[0]) * L.d[0] + (q[1] - L.p[1]) * L.d[1];
  return [L.p[0] + L.d[0] * t, L.p[1] + L.d[1] * t];
}

/** Where two loci cross, nearest to q (null: they don't). */
function crossLoci(A: Locus, B: Locus, q: Vec2): Vec2 | null {
  if (A.kind === "circle" && B.kind === "circle") return null;
  if (A.kind === "line" && B.kind === "line") {
    const den = A.d[0] * B.d[1] - A.d[1] * B.d[0];
    if (Math.abs(den) < 1e-6) return null;
    const t = ((B.p[0] - A.p[0]) * B.d[1] - (B.p[1] - A.p[1]) * B.d[0]) / den;
    return [A.p[0] + A.d[0] * t, A.p[1] + A.d[1] * t];
  }
  const Ln = (A.kind === "line" ? A : B) as Extract<Locus, { kind: "line" }>;
  const C = (A.kind === "circle" ? A : B) as Extract<Locus, { kind: "circle" }>;
  const f: Vec2 = [Ln.p[0] - C.c[0], Ln.p[1] - C.c[1]];
  const b = f[0] * Ln.d[0] + f[1] * Ln.d[1];
  const disc = b * b - (f[0] * f[0] + f[1] * f[1] - C.r * C.r);
  if (disc < 0) return null;
  const pts = [-b - Math.sqrt(disc), -b + Math.sqrt(disc)].map((t) => [Ln.p[0] + Ln.d[0] * t, Ln.p[1] + Ln.d[1] * t] as Vec2);
  return pts.sort((x, y) => Math.hypot(x[0] - q[0], x[1] - q[1]) - Math.hypot(y[0] - q[0], y[1] - q[1]))[0];
}

const unit2 = (v: Vec2): Vec2 => {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
};

/** A point being dragged and where it started. */
interface DragRef {
  ref: PointRef;
  at: Vec2;
}

/** A name as a title: "distance dimension" is "Distance dimension". */
const titled = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const refKey = (r: PointRef) => `${r.e}:${r.p}`;

/**
 * Sketching. First pick a plane (origin planes, a flat face, a construction
 * plane or an existing sketch); the camera then looks straight at it in
 * orthographic and Line is active. Every finished shape commits right away.
 */
/**
 * `len` from `o` at `deg` degrees: square angles exactly (a line typed 80
 * long at 90° ended at x -29.999999999999996, not -30 - and the arc drawn from
 * its end was off by as much).
 */
function along(o: Vec2, deg: number, len: number): Vec2 {
  const turn = ((deg % 360) + 360) % 360;
  const [c, s] = turn === 0 ? [1, 0] : turn === 90 ? [0, 1] : turn === 180 ? [-1, 0] : turn === 270 ? [0, -1] : [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  return [o[0] + c * len, o[1] + s * len];
}

/** 3D Sketch: a point a tap snaps to, and the body it is on. */
type Spot = { p: Vec3; body: string };

export class SketchTool implements Tool {
  readonly id = "sketch";
  private phase: "plane" | "draw";
  /** Being drawn in (its tools are on the line) - not still waiting for where to draw. */
  get drawing(): boolean {
    return this.phase === "draw";
  }
  private kind: Kind = "line";
  private sketchId: string | null;
  private plane: PlaneDef | null;
  private attachedTo?: FaceRef;
  /** The construction plane it's drawn on (the sketch follows it). */
  private onPlane?: string;
  /** A construction plane of the project (not an origin plane): the sketch is linked to it. */
  private linkPlane(id: string): void {
    this.onPlane = this.app.store.find(id)?.type === "plane" ? id : undefined;
  }
  private pts: Vec2[] = [];
  private cursor: Snap | null = null;
  private dragging = false;
  private locks: Record<string, number> = {};
  /** The length typed while drawing as a formula (with variables), for the value it gave. */
  private lenExpr: { v: number; text: string } | null = null;
  /** A size typed into the card as a variable ("bore", "wall*2"): kept on its dimension, so it follows the variable. */
  private lockExprs: Record<string, { v: number; text: string }> = {};
  /** The first point's X / Y typed with a variable (a centre held there, following it). */
  private firstExprs: ({ v: number; text: string } | undefined)[] = [];
  private selected = new Set<string>();
  private construction = false;
  private edit: {
    pivot?: Vec2;
    mirrorLine?: [Vec2, Vec2];
    picking?: "pivot" | "mirror" | "mirrorDraw" | "refA" | "refB" | "moveFrom" | "moveTo";
    /** Mirror, its line being drawn: the first of its two points. */
    mirrorFrom?: Vec2;
    /**
     * Move/Rotate point to point (as Fusion's): the point of the curves that is taken - any snap point of them, a
     * circle's edge as well as its centre - and the point it goes to. The gimbal sits on the first, and a drag of it
     * catches that point on the snaps.
     */
    moveFrom?: Vec2;
    moveTo?: Vec2;
    /** Scale by reference: the point that stays put and the second point (their distance becomes what's typed). */
    refA?: Vec2;
    refB?: Vec2;
    offsetOf?: string;
    /** Offset of a curve that is itself an offset of the face's edge: that first offset. */
    offsetLink?: OutlineOffset;
    /** Where the face's outline was tapped (an offset of it is linked to it). */
    offsetAt?: Vec2;
    /** Where a curve of the sketch was tapped for an offset (its drag handle sits there). */
    offsetGrip?: Vec2;
    /** Offset Edge on a body's edge: the edge tapped (its curve was brought into the sketch as a dashed guide, and that is what is offset). */
    offsetEdge?: { body: string; edge: number };
    /** ... and the guides brought in for it (the edge's own, and with Chain the rest of its face's outline). */
    offsetGuides?: string[];
    /** Offset Edge, Edge: more edges tapped after the first, offset with it (each: the curve, where it was tapped, and - of a face's outline - the body's edge there). */
    offsetMore?: { id: string; at: Vec2; edge?: { body: string; edge: number } | null }[];
    /** Extend: the first curve half picked (its nearer end will meet the second pick). */
    extendFrom?: { id: string; at: Vec2 };
    /** Align: the line that will move. */
    alignFrom?: string;
    /** Fillet: first line half picked (two-tap fillet, like Extend). */
    filletFrom?: { id: string; at: Vec2 };
    dx: number;
    dy: number;
    /** Move/Rotate's rotation, Rotate Around Axis's angle, Pattern's total angle (degrees). */
    moveRot: number;
    angle: number;
    patAngle: number;
    /** A pattern's count typed with a variable or a formula: the pattern follows it. */
    countExpr?: string;
    factor: number;
    count: number;
    copy: boolean;
    /** Mirror keeps the original by default (its own switch, not Move's Copy). */
    mirrorCopy: boolean;
  } = { dx: 10, dy: 0, moveRot: 0, angle: 90, patAngle: 360, factor: 2, count: 3, copy: false, mirrorCopy: true };
  private text = "Text";
  /** Text along a curve: the curve it runs on (this sketch's), and whether the next tap picks it. */
  private textPath: string | null = null;
  private textPickPath = false;
  /** The text's extras: letter spacing; on a curve, its side, gap and shift along it. */
  private textOpts(): TextOpts {
    return { spacing: memory.textSpacing, ...(this.textPath ? { under: memory.textUnder, gap: memory.textGap, shift: memory.textShift } : {}) };
  }
  /** The text's path: its curve's points, as drawn now. */
  private textPathPoints(): Vec2[] | undefined {
    const e = this.textPath ? this.entities.find((x) => x.id === this.textPath) : undefined;
    if (!e) return undefined;
    const runs = entityPolylines(e);
    return runs.length ? runs.flat() : undefined;
  }
  /** The text being placed: turned by this much (degrees). */
  private textAngle = 0;
  /**
   * A text of the sketch open again in its window: the text as it was, the sketch's curves then (with the outline
   * of the face it is on), and the steps built on the sketch as they were (what is shown meanwhile is a live edit).
   */
  private textEdit: { item: SketchText; curves: SketchEntity[]; steps: Map<string, string>; seq: number } | null = null;
  /** The sketch's texts as the step about to be kept leaves them (a text just placed). */
  private pendingTexts: SketchText[] | null = null;
  private overlays: (Line | Points | Mesh)[] = [];
  private prevOrtho = false;
  /** Selected sketch points (curves are in `selected`). */
  private selPts: PointRef[] = [];
  private gimbal: Gimbal | null = null;
  /** The gimbal has its arrow off the plane (points of a spline are picked). */
  private gimbalLifts = false;
  private copyToggle: CopyToggle | null = null;
  private glyphs: ConstraintGlyphs | null = null;
  private bar: HTMLElement | null = null;
  private selConstraint: string | null = null;
  /** Live edit of geometry: dragging points/curves, or the sketch gimbal. */
  private sdrag:
    | { kind: "points"; from: Vec2; refs: DragRef[] }
    | { kind: "gimbal"; part: GimbalPart; from: ToolPointer; refs: DragRef[]; center: Vec2; last: { d: Vec2; ang: number }; /** Move: how far the curves had come before this drag (see moveDone). */ before: { d: Vec2; ang: number } }
    | { kind: "pivot"; line: string }
    /** Points of a spline pulled off the sketch's plane (the gimbal's third arrow): each one's height as it began. */
    | { kind: "lift"; from: ToolPointer; origin: Vec3; pts: { e: string; i: number; z0: number }[]; dz: number }
    /** The gimbal's centre dragged: where the curves are held and turned about (Fusion's Set pivot), they stay put. */
    | { kind: "setPivot"; axis?: 0 | 1; start?: Vec2; from?: Vec2 }
    | null = null;
  /**
   * One line selected: where its rotation pivot sits along it (0 = start,
   * 0.5 = middle, 1 = end). Drag the gimbal's centre to move it.
   */
  private pivotT: { line: string; t: number } | null = null;
  /** Where the current line chain started (for Coincident constraints). */
  private startRef: PointRef | null = null;
  /** Where the shape's first point snapped (kept on that curve / middle). */
  private startSnap: Snap | null = null;
  /** The point of a curve put down last: how many there were with it, and what it was put on. */
  private lastTap: { n: number; ref?: PointRef; snap: Snap | null } | null = null;
  /** How the first point of what's being drawn snapped (tap or press). */
  private firstSnap: Snap | null = null;

  private get constraints(): SketchConstraint[] {
    return this.sketch?.constraints ?? [];
  }

  constructor(
    private app: AppContext,
    opts: { sketchId?: string; plane?: PlaneDef; attachedTo?: FaceRef; onPlane?: string; kind?: Kind; through?: { p: Vec3; body: string }[] } = {},
  ) {
    // (Line starts from its two ends in every sketch: Midpoint is folded away in its button, and was easily left on.)
    memory.line = "2pt";
    this.through = opts.through ?? null;
    this.sketchId = opts.sketchId ?? null;
    this.plane = opts.sketchId ? (app.sketchPlane(opts.sketchId) ?? null) : (opts.plane ?? null);
    this.attachedTo = opts.attachedTo;
    this.onPlane = opts.onPlane;
    this.phase = this.plane ? "draw" : "plane";
    if (opts.sketchId) this.kind = "select";
    // Started by its key (L, C, R…): that drawing tool, once the plane is picked.
    if (opts.kind) this.kind = opts.kind;
  }

  get activeSketch(): string | undefined {
    return this.sketchId ?? undefined;
  }
  get editingId(): string | undefined {
    return this.sketchId ?? undefined;
  }

  private get sketch(): SketchFeature | undefined {
    return this.sketchId ? this.app.store.find<SketchFeature>(this.sketchId) : undefined;
  }
  private get entities(): SketchEntity[] {
    return this.sketch?.entities ?? [];
  }
  /** Outline of the face this sketch sits on, and its linked offsets (snaps, trims against; not editable as curves). */
  private get boundary(): SketchEntity[] {
    const id = this.sketchId ?? this.pending?.id;
    return id ? this.app.sketchCurves(id).filter((e) => e.id.startsWith("bnd-") || e.id.startsWith("lnk-")) : [];
  }
  /** Just the face's own outline. */
  private get outline(): SketchEntity[] {
    return this.boundary.filter((e) => e.id.startsWith("bnd-"));
  }
  private withoutBoundary(es: SketchEntity[]): SketchEntity[] {
    return es.filter((e) => !e.id.startsWith("bnd-") && !e.id.startsWith("lnk-"));
  }

  /** Swipe trim: cut the piece under this spot (live; committed when the swipe ends). */
  private swipeAt(p: ToolPointer): void {
    const uv = this.uvAt(p);
    if (!uv || !this.sketchId || !this.swipe) return;
    // Hit-tested against the curves as they are now (the view's picking still
    // sees them as they were a moment ago, before the last cut).
    const cur = this.swipe.now ?? this.entities;
    const tol = this.app.view.cam.worldPerPixel(this.app.view.height) * Math.max(6, p.tol * 0.6);
    let best: { id: string; d: number } | null = null;
    for (const e of [...cur, ...this.boundary]) {
      if (e.construction && !cur.includes(e)) continue;
      const d = distanceTo(e, uv);
      if (d < tol && (!best || d < best.d)) best = { id: e.id, d };
    }
    if (!best) return;
    const next = this.trimHere(cur, best.id, uv);
    if (next.length === cur.length && next.every((x, i) => x === cur[i])) return;
    this.swipe.cut++;
    this.swipe.now = next;
    const id = this.sketchId;
    this.app.store.transient((doc) => {
      const f = doc.features.find((x) => x.id === id);
      if (f?.type === "sketch") f.entities = next;
    });
  }

  /** Trim with the face's own edges in play: what's left of a trimmed face edge becomes a sketch curve. */
  private trimHere(entities: SketchEntity[], id: string, uv: Vec2): SketchEntity[] {
    const bnd = new Map(this.boundary.map((e) => [e.id, e]));
    const out = trim([...entities, ...this.boundary], id, uv).map((e) => (e.id.startsWith("bnd-") && bnd.get(e.id) !== e ? { ...e, id: uid() } : e));
    return this.withoutBoundary(out);
  }

  // ------------------------------------------------------------ lifecycle

  /** Started as a 3D Sketch from corners picked on the model (see throughCorners): those corners, each with its body. */
  private through: { p: Vec3; body: string }[] | null = null;

  /**
   * 3D Sketch begun from corners picked: one, and the line starts there; two, the line between them, going on; three
   * or more that lie on one plane, the closed outline through them all (round their middle in turn, whatever order
   * they were picked in) - a wireframe at once. Three or more not on one plane: 3D Sketch with nothing drawn, and
   * said so.
   */
  private throughCorners(): void {
    const all = this.through ?? [];
    this.through = null;
    this.startBodyDraw();
    if (this.kind !== "bodyDraw" || !all.length) return;
    const first = all[0];
    this.planeFromFirst(first.p, -1, this.app.view.body(first.body));
    if (all.length >= 3) {
      const pts = all.map((c) => c.p);
      const size = Math.max(1e-9, ...pts.map((q) => Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1], q[2] - pts[0][2])));
      // The plane of the first three not in line, and every one of them on it.
      let n: Vec3 | null = null;
      const ab = sub3(pts[1], pts[0]);
      for (let k = 2; k < pts.length && !n; k++) {
        const ac = sub3(pts[k], pts[0]);
        const c: Vec3 = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
        const m = Math.hypot(...c);
        if (m > Math.hypot(...ab) * Math.hypot(...ac) * 0.01) n = scale3(c, 1 / m);
      }
      const flat = !!n && pts.every((q) => Math.abs(dot(sub3(q, pts[0]), n!)) < size * 1e-4);
      if (!n || !flat) {
        this.app.ui.toast(n ? "These corners are not on one plane: tap them in turn to draw the lines." : "These corners are in one line: tap points to draw from them.");
        return this.updatePanel();
      }
      // Round their middle in turn: the outline, not a line crossing itself from the order they were picked in.
      const mid: Vec3 = [0, 1, 2].map((i) => pts.reduce((s, q) => s + q[i], 0) / pts.length) as Vec3;
      const u = scale3(sub3(pts[0], mid), 1 / Math.max(1e-12, Math.hypot(...sub3(pts[0], mid))));
      const v: Vec3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
      const turn = (c: { p: Vec3 }) => Math.atan2(dot(sub3(c.p, mid), v), dot(sub3(c.p, mid), u));
      const round = [...all].sort((a, b) => turn(a) - turn(b));
      this.bd = { pts: round.map((c) => c.p), bodies: round.map((c) => c.body), ids: [], near: false };
      this.planeThrough(this.bd.pts);
      this.closeBodyLine();
      return;
    }
    this.bd = { pts: all.map((c) => c.p), bodies: all.map((c) => c.body), ids: [], near: false };
    this.endLit = null;
    this.snapLit = null;
    if (all.length === 2) {
      for (const b of new Set(this.bd.bodies)) if (this.planeOfPiece(this.bd.pts[0], this.bd.pts[1], b)) break;
      this.commitBodyLine();
    }
    this.drawBodyLine();
    this.updatePanel();
  }

  enter(): void {
    document.body.classList.remove("sketch-compact");
    // (Only flat for a view of the cube's: perspective is what to go back to. A sketch stays flat when turned.)
    this.prevOrtho = this.app.view.cam.ortho && !this.app.view.cam.flatForNow;
    this.app.view.cam.flatForNow = false;
    // Already looking straight at the model along an axis (Top, Front, Right, …):
    // sketch on that origin plane, facing the camera, without asking.
    if (this.phase === "plane" && !this.through) {
      const cam = this.app.view.cam;
      const d = cam.viewDir().toArray() as Vec3;
      const k = d.findIndex((x) => Math.abs(x) > 0.9999);
      if (k >= 0) {
        const normal: Vec3 = [0, 0, 0];
        normal[k] = -Math.sign(d[k]);
        const right = new Vector3().setFromMatrixColumn(cam.camera.matrixWorld, 0).toArray() as Vec3;
        const r = right.findIndex((x, i) => i !== k && Math.abs(x) > 0.9);
        const xDir: Vec3 = [0, 0, 0];
        if (r >= 0) xDir[r] = Math.sign(right[r]);
        else xDir[(k + 1) % 3] = 1;
        this.plane = { origin: [0, 0, 0], normal, xDir };
        this.phase = "draw";
        // A flat face of the model right in front, facing the camera: sketch on
        // that (looking at the back wall from Back, the sketch went on the
        // origin plane through the middle of the building instead).
        // The one seen most over the screen (the middle can be a roof slope or
        // empty sky: from Right, the sketch went through the middle of the nave).
        const view = this.app.view;
        const ins = view.coveredInsets();
        const count = new Map<string, { n: number; body: string; face: number }>();
        for (let i = 0; i < 9; i++)
          for (let j = 0; j < 9; j++) {
            const x = view.width * (ins.left + ((1 - ins.left - ins.right) * (i + 0.5)) / 9);
            const y = view.height * (ins.top + ((1 - ins.top - ins.bottom) * (j + 0.5)) / 9);
            const hit = view.pick(x, y, { edges: false, vertices: false, planes: false, profiles: false, axes: false, images: false, edgeTolPx: 0 });
            if (hit?.kind !== "face") continue;
            const k = `${hit.body}#${hit.face}`;
            const c = count.get(k) ?? { n: 0, body: hit.body, face: hit.face };
            c.n++;
            count.set(k, c);
          }
        let best = [...count.values()]
          .filter((c) => {
            const f = view.body(c.body)?.faces[c.face];
            return !!f?.plane && dot(f.normal, normal) > 0.9999;
          })
          .sort((a, b) => b.n - a.n)[0];
        // A thin one the grid's points all missed (a 3 mm slab's front, seen
        // from Front: the sketch went through the origin behind it): a face
        // square to the view whose middle shows, the biggest.
        if (!best) {
          let most = 0;
          // (A hidden body's faces don't show: the tap check below leaves them out.)
          for (const id of (this.app.result?.bodies ?? []).map((b) => b.id)) {
            view.body(id)?.faces.forEach((f, i) => {
              if (!f.plane || dot(f.normal, normal) <= 0.9999 || f.area <= most) return;
              const q = view.toScreen(f.center);
              if (!q) return;
              const hit = view.pick(q[0], q[1], { edges: false, vertices: false, planes: false, profiles: false, axes: false, images: false, edgeTolPx: 0 });
              if (hit?.kind === "face" && hit.body === id && hit.face === i) {
                most = f.area;
                best = { n: 1, body: id, face: i };
              }
            });
          }
        }
        const info = best && view.body(best.body)?.faces[best.face];

        if (best && info?.plane) {
          this.plane = originOnPlane({ origin: info.plane.origin, normal: info.plane.normal, xDir });
          this.attachedTo = { body: best.body, center: info.center, normal: info.normal, area: info.area, ...(info.step ? { step: info.step } : {}), ...(info.curve ? { curve: info.curve } : {}) };
          this.app.ui.toast("Sketching on the face in front of you. For another: the tick, Exit, then tap that face and Sketch.");
        } else if (view.construction.planes.some((c) => Math.abs(dot(c.plane.normal, normal)) > 0.9999)) {
          // Planes of the project's own face this way (a blade's tip plane,
          // seen from the top): pick one in the card, not the origin plane.
          this.phase = "plane";
          this.plane = null;
        } else {
          // Which one, in the names the plane buttons use: "the origin plane" left people guessing.
          const name = ["YZ (side)", "XZ (front)", "XY (floor)"][k];
          this.app.ui.toast(this.app.store.features.some((f) => f.type === "extrude" || f.type === "revolve" || f.type === "import") ? `Sketching on ${name}, through the origin. For a face of the model: the tick, Exit, then tap the face first.` : `Sketching on ${name}`);
        }
      }
    }
    if (this.through) return this.throughCorners();
    if (this.phase === "plane") this.showPlaneChoice();
    else this.beginDrawing();
  }

  private showPlaneChoice(): void {
    this.app.view.setOriginPlanesVisible(true);
    // Where to draw is on the line (see updateMenu): XY, XZ and YZ as buttons too - in a 3D view the planes overlap
    // near the origin, and a tap meant for the floor can land on the front plane - the project's own planes in a
    // list (on a phone a plane 211 up is a thin sheet among the bodies, easy to miss with a finger), and 3D Sketch.
    this.app.ui.showPanel(null);
    this.setHint();
    this.updateMenu();
  }

  exit(): void {
    closeSketchCheck();
    // (A shape taken apart only by a pick: whole again.)
    this.selected.clear();
    this.selPts = [];
    this.settleSides();
    this.moveDlg?.remove();
    this.moveDlg = null;
    // The bodies as they were outside the sketch.
    this.app.view.setSketchView("normal", false);
    this.gone = true;
    this.app.view.setCombs(null);
    // (A text open again and not applied: as it was.)
    this.dropTextEdit();
    this.endBodyLine();
    if (this.bdMat) this.app.view.releaseLineMaterial(this.bdMat);
    this.bdMat = null;
    if (this.overlapMat) this.app.view.releaseLineMaterial(this.overlapMat);
    this.overlapMat = null;
    this.clearPreviewJoin();
    for (const m of [this.trimMaskMat, this.trimCutMat]) if (m) this.app.view.releaseLineMaterial(m);
    this.trimMaskMat = this.trimCutMat = null;
    this.clearQuick();
    this.closePickBox();
    this.dropOffsetGrip();
    this.dropTanGrips();
    this.regionArrow?.handle.dispose();
    this.regionArrow = null;
    this.regionQuick?.dispose();
    this.regionQuick = null;
    // A fillet being sized is kept (before the constraint UI goes away).
    this.finishFillet();
    this.clearOverlays();
    this.gimbal?.dispose();
    this.gimbal = null;
    this.scaleGimbal?.dispose();
    this.scaleGimbal = null;
    this.patGimbal?.dispose();
    this.patGimbal = null;
    this.patGimbalBack?.dispose();
    this.patGimbalBack = null;
    this.patBox?.dispose();
    this.patBox = null;
    this.sizeDim?.dispose();
    this.sizeDim = null;
    this.angleDim?.dispose();
    this.angleDim = null;
    this.closeGapDims();
    this.cList?.close();
    this.closeLineBox();
    this.copyToggle?.dispose();
    this.copyToggle = null;
    this.glyphs?.dispose();
    this.glyphs = null;
    this.bar?.remove();
    this.bar = null;
    window.removeEventListener("resize", this.placeBar);
    this.hideLineDim();
    this.hideSizeTags();
    this.clearPreviewJoin();
    this.distDim?.dispose();
    this.distDim = null;
    this.refDim?.dispose();
    this.refDim = null;
    settings.offChange(this.onSettings);
    this.listening = false;
    document.body.classList.remove("sketching", "sketch-compact");
    this.app.view.setOriginPlanesVisible(false);
    this.app.view.grid.setPlane(GROUND);
    this.app.view.grid.iso = false;
    this.app.view.cam.setOrtho(this.prevOrtho);
    this.app.ui.showPanel(null);
    this.app.ui.setLabel(0, 0, null);
    this.app.ui.setHint(null);
    this.app.setSelection([]);
    // Left without drawing: the outline asked for (fetchOutline) goes with it.
    if (this.pending && !this.sketchId) void this.app.preview([...this.app.store.features]);
  }

  private combOn = false;

  /** The curvature combs drawn (or taken away), and the tightest bend in the hint. */
  private drawCombs(): void {
    if (!this.combOn || this.gone || !this.plane) return this.app.view.setCombs(null);
    const sel = this.entities.filter((e) => this.selected.has(e.id));
    const { segs, max } = combsOf(sketchCurvePoints(sel.length ? sel : this.entities, this.plane), 1);
    this.app.view.setCombs(segs);
    this.app.ui.setHint(combNote(max));
  }

  refresh(): void {
    this.drawCombs();

    if (this.sketchId) this.plane = this.app.sketchPlane(this.sketchId) ?? this.plane;
    const picked = this.selected.size + this.selPts.length;
    this.checkEdgePicks();
    for (const id of [...this.selected]) if (!this.pool.some((e) => e.id === id)) this.selected.delete(id);
    this.selPts = this.selPts.filter((r) => this.entities.some((e) => e.id === r.e));
    // (What was picked went, with an Undo: the hint no longer speaks of it. It still said to type the point's X and Y.)
    if (picked !== this.selected.size + this.selPts.length && this.kind === "select" && this.phase === "draw") this.setHint();
    if (this.selConstraint && !this.constraints.some((c) => c.id === this.selConstraint)) this.selConstraint = null;
    this.showSelection();
    this.refreshConstraintUI();
    this.refreshGapDims();
    // (Move's numbers are counted from where the curves were picked: undone or done again, they are what they were there.)
    if (this.kind === "move" && this.phase === "draw" && !this.sdrag) this.showMoved();
  }

  private listening = false;
  private onSettings = () => this.refreshConstraintUI();

  /**
   * The constraint column sits next to the right-hand bar with the same gap the
   * tool column keeps from Items, its top level with the Constraints button.
   */
  private placeBar = () => {
    const bar = this.bar;
    if (!bar) return;
    const col = document.getElementById("right-col")!.getBoundingClientRect();
    const btn = document.querySelector(".right-btn.sketch-only")?.getBoundingClientRect();
    const GAP = 8;
    // An open popover (snapping, units…) sits by the column too: go left of it.
    const pop = document.getElementById("popover")!;
    const left = pop.hidden ? col.left : Math.min(col.left, pop.getBoundingClientRect().left);
    bar.style.right = `${window.innerWidth - left + GAP}px`;
    // Beside the column like the other windows, growing upwards from its button
    // (its bottom lines up with the button's) - so it stays clear of the panel below.
    const bottom = btn ? btn.bottom : col.bottom;
    const top = bottom - bar.offsetHeight;
    // Keep it on screen when the window is short.
    bar.style.top = `${Math.max(8, Math.min(top, window.innerHeight - bar.offsetHeight - 8))}px`;
  };

  /** Constraint column (enabled per selection) and badges on the geometry. */
  private refreshConstraintUI(): void {
    if (this.phase !== "draw" || !this.plane) return;
    this.glyphs ??= new ConstraintGlyphs(
      this.app.view,
      (id) => this.selectConstraint(id),
      // A dimension's text dragged elsewhere: kept with the sketch (its line runs through it, as in Fusion).
      (id, place) => this.commit(this.entities, this.constraints.map((c) => (c.id === id ? { ...c, place } : c))),
      // A dimension clicked and typed into in place (as in Fusion): a size or a formula.
      (id, text) => {
        const c = this.constraints.find((x) => x.id === id);
        if (!c) return false;
        const v = evaluate(text, c.prop === "angle" ? "angle" : "length");
        if (v === null || (c.prop !== "angle" && !(v > 0))) return (this.app.ui.toast(`"${text}" isn't a valid value`, "error"), false);
        return this.typeConstraintValue(id, text);
      },
      {
        variable: (id) => {
          const name = this.constraints.find((x) => x.id === id)?.expr?.trim();
          const v = name ? this.app.store.doc.variables.find((x) => x.name === name) : undefined;
          return v ? { name: v.name, value: bareExpr(v.expr) } : null;
        },
        isVariable: (name) => this.app.store.doc.variables.some((x) => x.name === name),
        renameVar: (from, to) => {
          const problem = this.app.renameVar(from, to);
          this.app.ui.toast(problem ? `${from} → ${to}: ${problem}` : `${from} is ${to} now, everywhere it is used`, problem ? "error" : undefined);
          return problem;
        },
        setVar: (name, text) => this.app.setVar(name, withUnitOf(text, this.app.store.doc.variables.find((x) => x.name === name)?.expr ?? "")),
      },
    );
    this.glyphs.selected = this.selConstraint;
    this.glyphs.set(this.plane, this.entities, this.constraints);
    this.glyphs.setVisible(settings.value.showConstraintGlyphs, settings.value.showConstraintMarks);
    this.glyphs.setTappable(this.kind === "select");
    document.body.classList.add("sketching");
    this.app.view.setSketchView(settings.value.sketchBodies, !settings.value.sketchModelPick);
    if (!this.listening) {
      this.listening = true;
      settings.onChange(this.onSettings);
    }
    // The column is toggled from the right-hand bar (Constraints button).
    if (!settings.value.showConstraints) {
      this.bar?.remove();
      this.bar = null;
      return;
    }
    if (!this.bar) {
      this.bar = document.createElement("div");
      this.bar.id = "constraint-bar";
      this.bar.addEventListener("pointerdown", (e) => e.stopPropagation());
      document.body.append(this.bar);
      window.addEventListener("resize", this.placeBar);
    }
    this.bar.innerHTML = "";
    const auto = document.createElement("button");
    auto.className = `cbar-toggle${settings.value.autoConstrain ? " on" : ""}`;
    auto.innerHTML = `<span class="cl">Auto constrain</span><span class="switch"></span>`;
    auto.title = "Add horizontal/vertical/coincident constraints automatically while drawing";
    auto.addEventListener("click", () => settings.set("autoConstrain", !settings.value.autoConstrain));
    const glyphs = document.createElement("button");
    glyphs.className = `cbar-toggle${settings.value.showConstraintMarks ? " on" : ""}`;
    glyphs.innerHTML = `<span class="cl">Show constraints</span><span class="switch"></span>`;
    glyphs.title = "Show or hide the constraint badges on the sketch";
    glyphs.addEventListener("click", () => settings.set("showConstraintMarks", !settings.value.showConstraintMarks));
    const dims = document.createElement("button");
    dims.className = `cbar-toggle${settings.value.showConstraintGlyphs ? " on" : ""}`;
    dims.innerHTML = `<span class="cl">Show dimensions</span><span class="switch"></span>`;
    dims.title = "Show or hide the dimensions on the sketch";
    dims.addEventListener("click", () => settings.set("showConstraintGlyphs", !settings.value.showConstraintGlyphs));
    // Which of two things a constraint leaves where it is.
    const anchor = document.createElement("button");
    anchor.className = "cbar-toggle";
    const last = settings.value.sketchAnchor === "last";
    anchor.innerHTML = `<span class="cl">Stays put: ${last ? "last picked" : "first picked"}</span>`;
    anchor.title = "When a constraint joins two things, which one stays where it is (the other moves to it)";
    anchor.addEventListener("click", () => settings.set("sketchAnchor", last ? "first" : "last"));
    // The constraints themselves are in the card of what's selected - just the
    // ones that fit it, one tap each (a column of mostly greyed-out buttons sat
    // on top of that card).
    const note = document.createElement("div");
    note.className = "cbar-note";
    note.textContent = "Tap lines or points: the constraints that fit show in their card. Tap a badge on the sketch to change or delete it.";
    this.bar.append(auto, glyphs, dims, anchor, note);
    this.placeBar();
  }

  // ----------------------------------------------- body edges, to tie the sketch to

  /**
   * Edges of bodies picked beside what is picked of the sketch (a line, then the edge it should be 5 from): each as
   * the curve it is on this plane. Not in the sketch yet: one comes in, dashed and following its edge, with the first
   * constraint that names it (see commit) - picked and let go, it leaves nothing behind.
   */
  private edgePicks = new Map<string, { e: SketchEntity; link: EdgeLink; body: string; edge: number }>();

  /** The sketch's curves, with the body edges picked. */
  private get pool(): SketchEntity[] {
    const own = this.entities;
    if (!this.edgePicks.size) return own;
    return [...own, ...[...this.edgePicks].flatMap(([id, k]) => (this.selected.has(id) && !own.some((e) => e.id === id) ? [k.e] : []))];
  }

  /** Nothing of the sketch is picked, only edges of bodies. */
  private get onlyEdges(): boolean {
    return !this.selPts.length && this.selected.size > 0 && !this.entities.some((e) => this.selected.has(e.id));
  }

  /** Picks whose edge is not where it was (its body rebuilt another way, hidden, gone) are let go. */
  private checkEdgePicks(): void {
    for (const [id, k] of this.edgePicks) {
      if (this.selected.has(id)) {
        const ref = this.app.view.body(k.body)?.edges[k.edge] ? edgeRefOf(this.app, k) : null;
        if (ref && ref.mid.every((v, i) => Math.abs(v - k.link.edge.mid[i]) < 1e-6)) continue;
        if (!this.entities.some((e) => e.id === id)) this.selected.delete(id);
      }
      this.edgePicks.delete(id);
    }
  }

  /**
   * A tap on an edge of a body (Select): picked, to size or tie the sketch to - tapped again, let go. The edge of the
   * face the sketch is on is one like any other. True: the tap was that.
   */
  private tapEdge(p: ToolPointer, count = 1): boolean {
    if (!this.sketchId || !this.plane) return false;
    const hit = this.app.view.pick(p.x, p.y, { curves: false, profiles: false, planes: false, axes: false, images: false, vertices: false, edgeTolPx: p.tol });
    if (hit?.kind !== "edge") return false;
    const had = [...this.edgePicks].find(([id, k]) => this.selected.has(id) && k.body === hit.body && k.edge === hit.edge);
    // (The second tap of a double tap: it stays picked.)
    if (had && count > 1) return true;
    if (had) {
      this.selected.delete(had[0]);
      this.edgePicks.delete(had[0]);
      this.selectionChanged();
      return true;
    }
    const b = this.app.view.body(hit.body);
    const g = b?.edgeGroups.find((x) => x.edge === hit.edge);
    const ref = edgeRefOf(this.app, hit);
    if (!b || !g || !ref) return false;
    // (Following it takes an edge that is there before this sketch, where it is now.)
    const order = this.app.store.features.map((f) => f.id);
    const here = order.indexOf(this.sketchId);
    const before = (step: string) => order.indexOf(step) >= 0 && order.indexOf(step) < here;
    if (!ref.steps?.length || !ref.steps.every(before) || !(b.edges[hit.edge].was ?? []).every(before)) {
      if (!this.selected.size && !this.selPts.length) return false;
      this.app.ui.toast("That edge is made after this sketch, so the sketch can't be tied to it");
      return true;
    }
    const pts: Vec3[] = [];
    for (let i = g.start; i < g.start + g.count; i++) if ((i - g.start) % 2 === 0 || i === g.start + g.count - 1) pts.push([b.edgePositions[i * 3], b.edgePositions[i * 3 + 1], b.edgePositions[i * 3 + 2]]);
    const e = projectPolyline(pts, this.plane, b.edges[hit.edge].type, false);
    // (Seen end on: a point of this plane, no line to tie to.)
    if (!e) return false;
    // In the sketch already (projected, or tied to before): that curve.
    const at = (x: SketchEntity) => pointsOf(x).filter((q) => q.p !== "m").map((q) => q.at);
    const near = (q: Vec2, r: Vec2) => Math.hypot(q[0] - r[0], q[1] - r[1]) < 1e-6;
    const mine = at(e);
    const same = this.entities.find((x) => x.id.startsWith(LINKED) && x.kind === e.kind && at(x).length === mine.length && mine.every((q) => at(x).some((r) => near(q, r))));
    const id = same?.id ?? `${LINKED}${uid()}`;
    // (A click with a mouse, no Shift: this edge in place of the one picked before - what is picked of the sketch stays.)
    if (p.type !== "touch" && settings.value.clickReplaces && !p.shift && !p.add)
      for (const [k] of [...this.edgePicks]) if (this.selected.delete(k)) this.edgePicks.delete(k);
    if (!same) this.edgePicks.set(id, { e: { ...e, id, construction: true }, link: { id, edge: ref }, body: hit.body, edge: hit.edge });
    this.selected.add(id);
    this.pickSeq.set(id, ++this.seq);
    this.selectionChanged();
    return true;
  }

  /** Edges of bodies can be picked in this sketch: the selection filter lets them in, and so does the model's switch. */
  private get edgesPickable(): boolean {
    return settings.value.selFilter.edges && settings.value.sketchModelPick;
  }

  /** How near an edge a tap has to be for it: a finger's whole reach with something picked already, half of it with nothing. */
  private edgeReach(p: ToolPointer): number {
    return p.tol * (this.selected.size || this.selPts.length ? 1 : 0.5);
  }

  /** Two lines picked, one of them on a body's edge: that one first - it stays, the other is measured and turned against it. */
  private edgeFirst(id1: string, id2: string): [string, string] {
    return id2.startsWith(LINKED) && !id1.startsWith(LINKED) ? [id2, id1] : [id1, id2];
  }

  /** Angle (degrees, 0–180) of line 2 against line 1, measured as setLinesAngle sets it. */
  private angleBetween(id1: string, id2: string): number {
    [id1, id2] = this.edgeFirst(id1, id2);
    const r = angleLines(this.pool, id1, id2, 0);
    const l1 = this.pool.find((e) => e.id === id1);
    const l2 = this.pool.find((e) => e.id === id2);
    if (!r || l1?.kind !== "line" || l2?.kind !== "line") return 0;
    // Orientation as angleLines would set it: away from the meeting point.
    const o1 = r.swapped.includes(id1) ? [l1.a[0] - l1.b[0], l1.a[1] - l1.b[1]] : [l1.b[0] - l1.a[0], l1.b[1] - l1.a[1]];
    const o2 = r.swapped.includes(id2) ? [l2.a[0] - l2.b[0], l2.a[1] - l2.b[1]] : [l2.b[0] - l2.a[0], l2.b[1] - l2.a[1]];
    const a = Math.abs(Math.atan2(o1[0] * o2[1] - o1[1] * o2[0], o1[0] * o2[0] + o1[1] * o2[1]));
    return Math.round(((a * 180) / Math.PI) * 1e4) / 1e4;
  }

  /**
   * Turn the second picked line to `deg` against the first, about its end
   * nearest the first line, and keep it there with an angle dimension.
   */
  private setLinesAngle(id1: string, id2: string, deg: number, expr?: string): void {
    [id1, id2] = this.edgeFirst(id1, id2);
    const r = angleLines(this.pool, id1, id2, deg);
    if (!r) return;
    // (A line on a body's edge is not turned end for end - changed, it would no longer follow the edge: the angle says
    // which way along it is meant.)
    const edge = id1.startsWith(LINKED) && r.swapped.includes(id1) ? this.pool.find((e) => e.id === id1) : undefined;
    if (edge) {
      r.entities = r.entities.map((e) => (e.id === id1 ? edge : e));
      r.swapped = r.swapped.filter((id) => id !== id1);
    }
    const same = (c: SketchConstraint) => c.type === "dim" && c.prop === "angle" && c.curves?.length === 2 && c.curves.includes(id1) && c.curves.includes(id2);
    // (A line turned end for end to measure this angle: the other angles on it are said the other way round too.)
    const res = addStrict(r.entities, swapLineEnds(this.constraints.filter((c) => !same(c)), r.swapped), [{ id: uid(), type: "dim" as const, curves: [id1, id2], prop: "angle", value: deg, ...(edge ? { rev: [true, false] as [boolean, boolean] } : {}), ...(expr ? { expr } : {}) }], { fixed: new Set([id1]) });
    if (!res.ok) return this.refused();
    this.commit(res.result.entities, res.constraints);
  }

  private refusedAt = -Infinity;

  /** A new constraint (or size) that the ones already there don't allow: nothing changes. */
  private refused(): void {
    // Typing a value digit by digit: say it once, not on every key.
    if (performance.now() - this.refusedAt < 2000) return;
    this.refusedAt = performance.now();
    // (With none on the sketch there is none to blame, nor to remove.)
    this.app.ui.toast(this.constraints.length ? "That contradicts constraints already on the sketch - remove one first (Constraints → tap the one in use)" : "The sketch can't take that size: try another", "error");
  }

  /** Constraints on the selected curves (any that names one of them): sizes, angles, joins, locks. */
  private selectionConstraints(): SketchConstraint[] {
    const ids = this.selected;
    return this.constraints.filter((c) => refsOf(c).some((r) => ids.has(r)));
  }

  /**
   * The constraints that fit what's selected, as one-tap chips in its card:
   * only those that apply (no greyed-out list). One already on it is lit -
   * tap it again to take it off. The selection stays, so several can be
   * added in a row.
   */
  private constraintChips(): PanelItem[] {
    if (this.kind !== "select" || (!this.selected.size && !this.selPts.length) || this.onlyEdges) return [];
    const curves = this.pickedCurves();
    const chips: Extract<PanelItem, { type: "chips" }>["chips"] = [];
    const shown = new Set<string>();
    const lit = new Set<string>();
    for (const b of CONSTRAINT_BUTTONS) {
      // Curves whose ends touch but aren't joined (their constraints deleted):
      // Coincident joins them all again, in one tap.
      const gaps = b.type === "coincident" && !this.selPts.length ? this.endGaps() : [];
      if (gaps.length) {
        chips.push({ label: gaps.length > 1 ? `Coincident (${gaps.length})` : "Coincident", glyph: b.glyph, title: `Join the ends that touch (Shift+${b.key})`, onClick: () => this.addConstraint(b.type) });
        continue;
      }
      const have = existingConstraints(b.type, this.constraints, this.selPts, curves);
      for (const c of have) shown.add(c.id), lit.add(c.type);
      const built = have.length ? [] : buildConstraints(b.type, this.selPts, b.type === "fix" ? this.lockable(curves) : curves, this.pool);
      if (!have.length && !built.length) continue;
      // H/V says which one it is (the line's nearer to one or the other).
      const t = b.type === "hv" ? (have[0] ?? built[0]).type : b.type;
      const label = b.type === "hv" ? (t === "horizontal" ? "Horizontal" : "Vertical") : have.length && b.type === "fix" ? "Unlock" : b.label;
      const glyph = b.type === "hv" ? (t === "horizontal" ? "H" : "V") : have.length && b.type === "fix" ? "🔓" : b.glyph;
      chips.push({
        label,
        glyph,
        on: have.length > 0,
        title: have.length ? `Remove ${label.toLowerCase()} (Shift+${b.key})` : `${label} (Shift+${b.key})`,
        onClick: () => (have.length ? this.removeConstraints(have, true) : this.addConstraint(b.type)),
      });
    }
    // In use on the pick, with something not picked: a line's Tangent to an arc, with the line alone picked. (Only
    // those between what is picked were lit: the list of those in use had none of them.) Sizes are in List all.
    const other = new Map<string, SketchConstraint[]>();
    // (Not a second Tangent beside the one lit for the picked pair: the arc's Tangent to a line not picked is in List all.)
    // (Nor what ties a copy to its original - a pattern's, a mirror's, an offset's: no constraint to take off with a
    // tap. They stood here as "follow" and "pattern (6)", and one tap unlinked every copy. Nor a distance to
    // something not picked: a size. All of them are in List all, by name, each with its own bin.)
    const listed = (c: SketchConstraint) => c.type === "dim" || c.type === "distance" || c.type === "pattern" || c.type === "follow";
    for (const c of this.selectionConstraints()) if (!listed(c) && !shown.has(c.id) && !lit.has(c.type)) other.set(c.type, [...(other.get(c.type) ?? []), c]);
    for (const [type, list] of other) {
      const b = CONSTRAINT_BUTTONS.find((x) => x.type === type || (x.type === "hv" && (type === "horizontal" || type === "vertical")));
      const name = type === "horizontal" ? "Horizontal" : type === "vertical" ? "Vertical" : type === "fix" ? "Lock" : (b?.label ?? type);
      const glyph = type === "horizontal" ? "H" : type === "vertical" ? "V" : b?.glyph;
      chips.push({ label: list.length > 1 ? `${name} (${list.length})` : name, glyph, on: true, title: `Remove ${name.toLowerCase()}`, onClick: () => this.removeConstraints(list, true) });
    }
    // The whole list of those on the pick (each with its bin, sizes to type over), with the ones in use.
    const n = this.selectionConstraints().length;
    if (n) chips.push({ label: `List all (${n})`, used: true, title: "Every constraint on the pick, each to delete", onClick: () => this.openConstraintList() });
    return chips.length ? [{ type: "chips", label: "Constraints", chips, split: ["In use (tap to take off)", "Add"] }] : [];
  }

  /**
   * Explode: the rectangle / polygon becomes its sides as lines, still joined
   * at the corners (a rectangle's stay square, its width and height become
   * two sides' lengths) - the same lines a corner drag makes. The lines are
   * selected, so their card (and Constraints, to free them) is right there.
   */
  /** A spline being edited: the next tap on it adds a point there, or takes away the point nearest. */
  private splineEdit: { id: string; how: "add" | "remove" } | null = null;

  /** Project onto a body: onto the far side (seen from behind the sketch) rather than the near one. */
  private projFar = false;
  /** Which way the curves go onto the body: the sketch's normal, along a world axis, or to the nearest point. */
  private projWay: "normal" | "x" | "y" | "z" | "nearest" = "normal";

  /** Select's panel, curves picked and a body shown: carry them onto its surface. */
  private projectItems(): PanelItem[] {
    if (!this.plane || !this.selected.size || !this.app.view.shownBodies.length) return [];
    const picked = this.entities.filter((e) => this.selected.has(e.id));
    if (!picked.length || picked.some((e) => e.kind === "spline" && (!!e.z || !!e.on))) return [];
    return [
      // One line: the outline the bodies sweep spinning round it (a lathe's profile).
      ...(picked.length === 1 && picked[0].kind === "line" ? [{ type: "button", label: "Revolve profile round this line", icon: "revolve", onClick: () => this.revolveProfileOf(picked[0].id) } as PanelItem] : []),
      { type: "button", label: "Project onto the body", icon: "project", onClick: () => this.projectOntoBody() } as PanelItem,
      {
        type: "choice",
        label: "Projected",
        list: true,
        options: [
          { id: "normal", label: "Square to the sketch" },
          { id: "x", label: "Along X" },
          { id: "y", label: "Along Y" },
          { id: "z", label: "Along Z" },
          { id: "nearest", label: "To the nearest point" },
        ],
        value: this.projWay,
        onChange: (id) => ((this.projWay = id as typeof this.projWay), this.updatePanel()),
      } as PanelItem,
      ...(this.projWay !== "nearest" ? [{ type: "toggle", label: "Onto its far side", value: this.projFar, onChange: () => void (this.projFar = !this.projFar) } as PanelItem] : []),
    ];
  }

  /**
   * The curves picked, carried along the sketch's normal onto the bodies shown (curved faces too): new splines through
   * space on their surface; the curves themselves become construction (they stay, to change and project again).
   */
  /** Curves projected onto bodies as they are now (null: a way along the plane). Each result remembers where from. */
  private projectNow(src: SketchEntity[], bodies: string[], way: typeof this.projWay, far: boolean): { curves: SketchEntity[]; missed: number } | null {
    const plane = this.plane;
    const view = this.app.view;
    if (!plane) return null;
    const meshes = bodies.flatMap((id) => {
      const b = view.body(id);
      return b ? [{ positions: b.positions, indices: b.indices }] : [];
    });
    const along: Vec3 | undefined = way === "x" ? [1, 0, 0] : way === "y" ? [0, 1, 0] : way === "z" ? [0, 0, 1] : undefined;
    const out: SketchEntity[] = [];
    let missed = 0;
    try {
      for (const e of src) {
        const r = projectOnto([e], plane, meshes, { top: !far, step: 0.5, newId: uid, along, nearest: way === "nearest" });
        missed += r.missed;
        for (const c of r.curves) out.push(c.kind === "spline" ? { ...c, proj: { from: e.id, bodies, way, ...(far ? { far } : {}) } } : c);
      }
    } catch {
      return null;
    }
    return { curves: out, missed };
  }

  /**
   * Curves projected onto bodies made again from their curves and the bodies as they are now - a body changed, they
   * follow it. Only where every body they were projected onto is there, and something lands on it (a body rolled
   * back out of sight leaves them as they were). `only`: these curves' own (from its button); else all. Returns how
   * many sets were made again.
   */
  private followProjections(only?: string[]): number {
    const sets = new Map<string, Extract<SketchEntity, { kind: "spline" }>[]>();
    for (const e of this.entities) if (e.kind === "spline" && e.proj && (!only || only.includes(e.id))) sets.set(e.proj.from, [...(sets.get(e.proj.from) ?? []), e]);
    if (only) for (const e of this.entities) if (e.kind === "spline" && e.proj && sets.has(e.proj.from) && !sets.get(e.proj.from)!.includes(e)) sets.get(e.proj.from)!.push(e);
    let next = this.entities;
    let n = 0;
    for (const [from, olds] of sets) {
      const src = this.entities.find((e) => e.id === from);
      const p = olds[0].proj!;
      if (!src || !p.bodies.every((b) => this.app.view.body(b))) continue;
      const r = this.projectNow([src], p.bodies, p.way, !!p.far);
      if (!r || !r.curves.length) continue;
      // The same where nothing changed: left as it is (no step made).
      const same = r.curves.length === olds.length && r.curves.every((c, i) => c.kind === "spline" && c.points.length === olds[i].points.length && c.points.every((q, k) => Math.abs(q[0] - olds[i].points[k][0]) < 1e-6 && Math.abs(q[1] - olds[i].points[k][1]) < 1e-6 && Math.abs((c.z?.[k] ?? 0) - (olds[i].z?.[k] ?? 0)) < 1e-6));
      if (same) continue;
      // (Under the ids they had, as far as they go: what is built on them keeps them.)
      const made = r.curves.map((c, i) => (olds[i] ? { ...c, id: olds[i].id, ...(olds[i].construction ? { construction: true } : {}) } : c));
      const gone = new Set(olds.map((o) => o.id));
      const at = next.findIndex((e) => gone.has(e.id));
      const rest = next.filter((e) => !gone.has(e.id));
      next = [...rest.slice(0, at), ...made, ...rest.slice(at)];
      n++;
    }
    if (n) this.commit(next);
    return n;
  }

  private projectOntoBody(): void {
    const plane = this.plane;
    if (!plane) return;
    const picked = this.entities.filter((e) => this.selected.has(e.id));
    const r = this.projectNow(picked, [...this.app.view.shownBodies], this.projWay, this.projFar);
    if (!r) return this.app.ui.toast("That way runs along the sketch's plane: pick another");
    if (!r.curves.length) return this.app.ui.toast("Nothing under them: the curves miss every body shown");
    const ids = new Set(picked.map((e) => e.id));
    this.commit([...this.entities.map((e) => (ids.has(e.id) ? { ...e, construction: true } : e)), ...r.curves]);
    this.selected = new Set(r.curves.map((e) => e.id));
    this.selectionChanged();
    this.app.ui.toast(`${r.curves.length} ${r.curves.length === 1 ? "curve" : "curves"} on the body${r.missed ? `; ${r.missed} missed it` : ""}: a path for a sweep or a guide for a loft`);
  }

  /** The outline the shown bodies sweep spinning round the line picked: drawn on the side they are on, closed along it. */
  private revolveProfileOf(id: string): void {
    const plane = this.plane;
    const ln = this.entities.find((e) => e.id === id);
    if (!plane || ln?.kind !== "line") return;
    const view = this.app.view;
    const meshes = view.shownBodies.flatMap((b) => {
      const m = view.body(b);
      return m ? [{ positions: m.positions, indices: m.indices }] : [];
    });
    const r = revolveProfile(meshes, plane, ln.a, ln.b);
    if (!r || r.points.length < 3) return this.app.ui.toast("No body to take a profile of");
    const prof: SketchEntity = { id: uid(), kind: "polyline", points: r.points, closed: true };
    this.commit([...this.entities.map((e) => (e.id === id ? { ...e, construction: true } : e)), prof]);
    this.selected = new Set([prof.id]);
    this.selectionChanged();
    this.app.ui.toast(`Revolve profile: reaches ${trimNum(toDisplay(r.reach))} from the line over ${trimNum(toDisplay(r.to - r.from))}. Revolve it round the same line`);
  }

  /** A block waiting for the tap that places its next copy (its id). */
  private blockPlace: string | null = null;
  /** How far each new copy of a block is turned (degrees). */
  private blockRot = 0;
  /** How big each new copy of a block is (1: as the block), and whether it is mirrored. */
  private blockScale = 1;
  private blockFlip = false;

  /** The block a curve is of (an original or a copy), if any. */
  private blockOf(id: string): SketchRepeat | undefined {
    return this.sketch?.repeats?.find((r) => r.kind === "place" && (r.src.includes(id) || id.startsWith(`${REPEAT_PREFIX}${r.id}-`)));
  }

  /** The sketch's blocks, each by its name and how many copies it has: a tap picks that block (its own curves). */
  private blockList(current?: string): PanelItem[] {
    const blocks = (this.sketch?.repeats ?? []).filter((r) => r.kind === "place");
    if (!blocks.length) return [];
    return [
      {
        type: "chips",
        label: "Blocks in this sketch",
        chips: blocks.map((r) => ({
          label: `${tr(r.name ?? "Block")} · ${r.places?.length ?? 0}`,
          title: tr("copies: {0}").replace("{0}", String(r.places?.length ?? 0)),
          active: r.id === current,
          onClick: () => {
            this.selected = new Set(r.src.filter((id) => this.entities.some((e) => e.id === id)));
            this.selectionChanged();
          },
        })),
      } as PanelItem,
    ];
  }

  /** Select's panel: make the curves picked a block, or place / take apart the block they are of. */
  private blockItems(): PanelItem[] {
    const ids = [...this.selected];
    if (!ids.length || ids.some((id) => id.startsWith("bnd-") || id.startsWith("lnk-"))) return [];
    const b = this.blockOf(ids[0]);
    if (b && ids.every((id) => this.blockOf(id)?.id === b.id)) {
      const waiting = this.blockPlace === b.id;
      return [
        ...this.blockList(b.id),
        { type: "button", label: waiting ? "Place a copy: tap where it goes" : "Place a copy", icon: "copy", onClick: () => this.startBlockPlace(b.id) } as PanelItem,
        { type: "number", label: "Copy turned by", value: this.blockRot, kind: "angle", onInput: (v: number) => void (this.blockRot = v) } as PanelItem,
        { type: "number", label: "Copy scale", value: this.blockScale, kind: "number", min: 0.001, onInput: (v: number) => void (v > 0 && (this.blockScale = v)) } as PanelItem,
        { type: "toggle", label: "Copy mirrored", value: this.blockFlip, onChange: (v: boolean) => void (this.blockFlip = v) } as PanelItem,
        { type: "button", label: "Take the block apart", icon: "trash", onClick: () => this.explodeBlock(b.id) } as PanelItem,
      ];
    }
    if (ids.some((id) => id.startsWith(REPEAT_PREFIX) || this.sketch?.repeats?.some((r) => r.src.includes(id)))) return [];
    return [{ type: "button", label: "Make a block", icon: "copy", onClick: () => this.makeBlockOfPicked() } as PanelItem, ...this.blockList()];
  }

  /** The curves picked as a block: placed by the middle of their box; Place a copy then puts copies that follow them. */
  private makeBlockOfPicked(): void {
    const src = this.entities.filter((e) => this.selected.has(e.id));
    if (!src.length) return;
    const [lo, hi] = boundsOf(src.flatMap((e) => entityPolylines(e).flat()));
    const base: Vec2 = Number.isFinite(lo[0]) ? [Math.round(((lo[0] + hi[0]) / 2) * 1e6) / 1e6, Math.round(((lo[1] + hi[1]) / 2) * 1e6) / 1e6] : [0, 0];
    const n = (this.sketch?.repeats ?? []).filter((r) => r.kind === "place").length + 1;
    const rep = makeBlock(uid(), `Block ${n}`, src.map((e) => e.id), base);
    this.commit(this.entities, this.constraints, [], undefined, [...(this.sketch?.repeats ?? []), rep]);
    this.blockPlace = rep.id;
    this.app.ui.toast(`${rep.name}: tap where a copy goes. Change one, and every copy changes`);
    this.selectionChanged();
  }

  private startBlockPlace(id: string): void {
    this.blockPlace = this.blockPlace === id ? null : id;
    if (this.blockPlace) this.app.ui.toast("Tap where the copy goes (its middle)");
    this.selectionChanged();
  }

  /** The tap that places a block's copy (its middle there, turned by Copy turned by): done here (true) or not for it. */
  private tapBlockPlace(p: ToolPointer): boolean {
    const id = this.blockPlace;
    if (!id) return false;
    const r = this.sketch?.repeats?.find((x) => x.id === id);
    if (!r) return void (this.blockPlace = null), false;
    const at = this.snap(p)?.uv ?? this.uvAt(p);
    if (!at) return true;
    const next = placeBlock(r, [at[0], at[1]], this.blockRot, this.blockScale, this.blockFlip);
    const repeats = (this.sketch?.repeats ?? []).map((x) => (x.id === id ? next : x));
    const made = applyRepeats(this.entities, this.constraints, repeats, true);
    this.commit(made?.entities ?? this.entities, made?.constraints ?? this.constraints, [], undefined, repeats);
    this.app.ui.toast(`${next.name ?? "Block"}: ${next.places!.length} ${next.places!.length === 1 ? "copy" : "copies"}. Tap again for another, Esc to stop`);
    this.selectionChanged();
    return true;
  }

  /** A block no more: its copies stay where they are, as curves of their own. */
  private explodeBlock(id: string): void {
    const repeats = (this.sketch?.repeats ?? []).filter((r) => r.id !== id);
    const cs = this.constraints.filter((c) => !c.id.startsWith(`rpc-${id}-`));
    this.blockPlace = null;
    this.commit(this.entities, cs, [], undefined, repeats);
    this.app.ui.toast("Taken apart: each copy is curves of its own now");
    this.selectionChanged();
  }

  /** The direction handles of the one spline picked (through its points, with handles on): a dot at each tip. */
  private tanGrips: { id: string; dots: { i: number; h: Handle }[]; lines: Line[]; drag: number | null } | null = null;

  private dropTanGrips(): void {
    const g = this.tanGrips;
    if (!g) return;
    g.dots.forEach((d) => d.h.dispose());
    for (const l of g.lines) {
      l.removeFromParent();
      l.geometry.dispose();
      (l.material as LineBasicMaterial).dispose();
    }
    this.tanGrips = null;
  }

  /** Dots at the tips of the picked spline's handles, a thin line to each from its point (none: nothing picked). */
  private placeTanGrips(): void {
    const one = this.kind === "select" && this.phase === "draw" && this.plane && this.selected.size === 1 ? this.entities.find((x) => this.selected.has(x.id)) : undefined;
    const e = one?.kind === "spline" && one.mode === "fit" && one.handles?.some((h) => h) ? one : undefined;
    const keep = this.tanGrips?.drag ?? null;
    if (!e || !this.plane) return this.dropTanGrips();
    const plane = this.plane;
    const w = (uv: Vec2) => sketchToWorld(plane, uv, 0.02).toArray() as Vec3;
    const want = e.handles!.flatMap((h, i) => (h ? [i] : []));
    if (!this.tanGrips || this.tanGrips.id !== e.id || this.tanGrips.dots.map((d) => d.i).join() !== want.join()) {
      this.dropTanGrips();
      this.tanGrips = { id: e.id, dots: want.map((i) => ({ i, h: new Handle(this.app.view, "dot", 22) })), lines: [], drag: keep };
    }
    const g = this.tanGrips;
    for (const l of g.lines) {
      l.removeFromParent();
      l.geometry.dispose();
      (l.material as LineBasicMaterial).dispose();
    }
    g.lines = [];
    for (const d of g.dots) {
      const at = e.points[d.i];
      const h = e.handles![d.i]!;
      const tip: Vec2 = [at[0] + h[0], at[1] + h[1]];
      d.h.set(w(tip), [0, 0, 1]);
      // (Both ways from the point: the curve comes in along the same line it leaves by.)
      const back: Vec2 = [at[0] - h[0], at[1] - h[1]];
      const line = new Line(new BufferGeometry().setFromPoints([back, at, tip].map((q) => sketchToWorld(plane, q, 0.02))), new LineBasicMaterial({ color: 0x7fb2ff, depthTest: false, transparent: true, opacity: 0.8 }));
      line.renderOrder = 12;
      this.app.view.overlay.add(line);
      g.lines.push(line);
    }
    this.app.view.requestRender();
  }

  /** A handle's tip dragged: the curve leaves that point towards it (the farther, the more firmly). */
  private dragTanGrip(p: ToolPointer): void {
    const g = this.tanGrips;
    const uv = this.uvAt(p);
    if (!g || g.drag === null || !uv || !this.sketchId) return;
    const e = this.entities.find((x) => x.id === g.id);
    if (e?.kind !== "spline" || !e.handles) return;
    const at = e.points[g.drag];
    const h: Vec2 = [uv[0] - at[0], uv[1] - at[1]];
    if (Math.hypot(h[0], h[1]) < 1e-6) return;
    const i = g.drag;
    const next = this.entities.map((x) => (x.id === e.id && x.kind === "spline" ? { ...x, handles: x.handles!.map((q, j) => (j === i ? h : q)) } : x));
    const id = this.sketchId;
    this.app.store.transient((doc) => {
      const f = doc.features.find((x) => x.id === id);
      if (f?.type === "sketch") f.entities = next;
    });
    const deg = (Math.atan2(h[1], h[0]) * 180) / Math.PI;
    this.app.ui.setLabel(p.x, p.y, `${trimNum(toDisplay(Math.hypot(h[0], h[1]) * 3))} · ${trimNum(Math.round(deg * 10) / 10)}°`);
    this.placeTanGrips();
  }

  /** Direction handles on (each at the way the curve already goes there) or off (the curve's own way everywhere). */
  private toggleHandles(id: string): void {
    const e = this.entities.find((x) => x.id === id);
    if (e?.kind !== "spline" || e.mode !== "fit") return;
    if (e.handles?.some((h) => h)) {
      const { handles: _h, ...plain } = e;
      void _h;
      this.commit(this.entities.map((x) => (x.id === id ? (plain as SketchEntity) : x)));
      this.app.ui.toast("Direction handles off: the curve goes its own way at each point");
    } else {
      const d = { points: e.points, closed: e.closed, mode: e.mode, ...(e.ends ? { ends: e.ends } : {}) };
      const handles = e.points.map((_, i): Vec2 => ownHandle(d, i));
      this.commit(this.entities.map((x) => (x.id === id ? { ...e, handles } : x)));
      this.app.ui.toast("Direction handles on: drag a dot to turn the curve at its point");
    }
    this.selectionChanged();
  }

  /** A spline point's direction handle given its angle (degrees, from the sketch's x) and/or its length (mm). */
  private setHandle(id: string, i: number, angle: number | null, length: number | null): void {
    const e = this.entities.find((x) => x.id === id);
    const h = e?.kind === "spline" ? e.handles?.[i] : null;
    if (e?.kind !== "spline" || !h) return;
    const a = angle !== null ? (angle * Math.PI) / 180 : Math.atan2(h[1], h[0]);
    const l = length !== null ? Math.max(0.001, length) : Math.hypot(h[0], h[1]);
    const handles = e.handles!.map((q, k): Vec2 | null => (k === i ? [l * Math.cos(a), l * Math.sin(a)] : q));
    this.commit(this.entities.map((x) => (x.id === id ? { ...e, handles } : x)));
    this.refreshPreview();
  }

  /** A control-point spline made of degree 5 (smoother: curvature changes smoothly too) or back to 3. */
  private toggleDegree(id: string): void {
    const e = this.entities.find((x) => x.id === id);
    if (e?.kind !== "spline" || e.mode !== "control") return;
    const { degree: _d, ...cubic } = e;
    void _d;
    const next = (e.degree === 5 ? cubic : { ...e, degree: 5 }) as SketchEntity;
    this.commit(this.entities.map((x) => (x.id === id ? next : x)));
    this.app.ui.toast(e.degree === 5 ? "Degree 3 (cubic)" : "Degree 5: smoother, its curvature changes smoothly too");
    this.selectionChanged();
  }

  /**
   * A degree-5 open spline's inner knots typed, one field each (0 to 1, rising); all left as they come: evenly spaced.
   * Knots nearer together pull the curve closer to its control points there.
   */
  private async editKnots(id: string): Promise<void> {
    const e = this.entities.find((x) => x.id === id);
    if (e?.kind !== "spline" || e.mode !== "control" || e.degree !== 5 || e.closed) return;
    const count = e.points.length - 6;
    if (count <= 0) return;
    const even = Array.from({ length: count }, (_, i) => (i + 1) / (count + 1));
    const now = validKnots(e.knots, count) ?? even;
    const r = (x: number) => String(Math.round(x * 10000) / 10000);
    const v = await this.app.ui.dialog(
      "Knots",
      now.map((k, i) => ({ key: `k${i}`, label: `${tr("Knot")} ${i + 1}`, value: r(k) })),
      tr("Inner knots of the curve, from 0 to 1, each not less than the one before. Evenly spaced: {0}").replace("{0}", even.map(r).join(", ")),
    );
    if (!v) return;
    const typed = now.map((_, i) => Number(String(v[`k${i}`]).replace(",", ".")));
    const ok = validKnots(typed, count);
    if (!ok) return void this.app.ui.toast("Knots have to lie between 0 and 1, each not less than the one before", "error");
    const isEven = ok.every((k, i) => Math.abs(k - even[i]) < 1e-9);
    const { knots: _k, ...rest } = e;
    void _k;
    const next = (isEven ? rest : { ...e, knots: ok }) as SketchEntity;
    this.commit(this.entities.map((x) => (x.id === id ? next : x)));
    this.app.ui.toast(isEven ? "Knots evenly spaced" : "Knots set by hand");
    this.selectionChanged();
  }

  private startSplineEdit(id: string, how: "add" | "remove"): void {
    this.splineEdit = this.splineEdit?.id === id && this.splineEdit.how === how ? null : { id, how };
    if (this.splineEdit) this.app.ui.toast(how === "add" ? "Tap the spline where the new point goes" : "Tap the point to take away");
    this.selectionChanged();
  }

  /** Select › a spline › Add point / Remove point, then a tap: done here (true), or not for it (false). */
  private tapSplineEdit(p: ToolPointer): boolean {
    const ed = this.splineEdit;
    if (!ed) return false;
    const e = this.entities.find((x) => x.id === ed.id);
    if (!e || e.kind !== "spline") return void (this.splineEdit = null), false;
    const c = this.curveAt(p);
    const at = c?.id === ed.id ? c.uv : this.uvAt(p);
    if (!at || (c?.id !== ed.id && ed.how === "add")) {
      this.app.ui.toast(ed.how === "add" ? "Tap on the spline itself" : "Tap the point to take away");
      return true;
    }
    if (ed.how === "add") {
      const out = splineAddPoint(e, at, this.constraints);
      this.commit(this.entities.map((x) => (x.id === e.id ? out.spline : x)), out.constraints);
      this.app.ui.toast(`Point added: ${out.spline.points.length} points`);
    } else {
      const out = splineRemovePoint(e, at, this.constraints);
      if (!out) {
        this.app.ui.toast(e.closed ? "A closed spline keeps at least 3 points" : "A spline keeps at least 2 points");
        return true;
      }
      this.commit(this.entities.map((x) => (x.id === e.id ? out.spline : x)), out.constraints);
      this.app.ui.toast(`Point taken away: ${out.spline.points.length} points`);
    }
    this.splineEdit = null;
    this.selected = new Set([e.id]);
    this.selectionChanged();
    return true;
  }

  private simplifySpline(id: string): void {
    const e = this.entities.find((x) => x.id === id);
    if (!e || e.kind !== "spline") return;
    const n0 = e.points.length;
    const out = splineSimplify(e, memory.fitTol, this.constraints);
    if (!out) return this.app.ui.toast("It can't do with fewer points within that tolerance");
    this.commit(this.entities.map((x) => (x.id === id ? out.spline : x)), out.constraints);
    this.selectionChanged();
    this.app.ui.toast(`${n0} points → ${out.spline.points.length}, within ${memory.fitTol} mm`);
  }

  private reverseSpline(id: string): void {
    const e = this.entities.find((x) => x.id === id);
    if (!e || e.kind !== "spline") return;
    const out = splineReverse(e, this.constraints);
    this.commit(this.entities.map((x) => (x.id === id ? out.spline : x)), out.constraints);
    this.selectionChanged();
    this.app.ui.toast("Direction reversed: it now starts at the other end");
  }

  /**
   * Sketch › Print 1:1: the sketch's curves in the print window, at their true size (a template to cut round or
   * drill through); paper, scale and the rest can be changed there. Construction curves are left out.
   */
  private printTemplate(): void {
    const es = this.entities;
    if (!printExtents(es)) return this.app.ui.toast("Nothing to print: draw something first");
    void openPlot(this.app, {
      title: this.sketch?.name ?? "Sketch",
      yUp: true,
      units: "mm",
      extents: () => printExtents(es),
      display: () => printExtents(es),
      limits: () => null,
      body: (lk) => printBody(es, lk.lwScale),
      settings: { area: "extents", fit: false, scale: 1, center: true, scaleLw: false, style: "mono", stamp: false },
      save: () => {},
    });
  }

  private explodeShape(id: string, regular = false): void {
    const e = this.entities.find((x) => x.id === id);
    const out = e && explodeJoined(e, this.constraints, uid, regular);
    if (!out) return;
    this.commit(this.entities.flatMap((x) => (x.id === id ? [...out.lines, ...out.extra] : [x])), out.constraints);
    this.selected = new Set(out.lines.map((l) => l.id));
    for (const l of out.lines) this.pickSeq.set(l.id, ++this.seq);
    this.selPts = [];
    this.selectionChanged();
    this.app.ui.toast(regular ? `${out.lines.length} lines, joined at the corners - kept a regular polygon` : `${out.lines.length} lines, joined at the corners`);
  }

  /** Ends of the selected curves sitting on another end without being joined. */
  private endGaps(): [PointRef, PointRef][] {
    return this.selected.size ? touchingEnds(this.entities, this.constraints, this.selected) : [];
  }

  /** A length typed in a dialog (an expression too), or null with a word said why. */
  private lenOf(text: string | undefined, what: string, positive = true): number | null {
    const v = text === undefined ? null : evaluate(text);
    if (v === null || !Number.isFinite(v) || (positive && v <= 0)) {
      this.app.ui.toast(`${what}: that can't be read`, "error");
      return null;
    }
    return v;
  }

  /** Check Sketch: a window with what the sketch still lets change, and buttons to pick those curves or close gaps. */
  private checkSketch(): void {
    showSketchCheck({
      report: () => sketchReport(this.entities, this.constraints),
      pick: (ids) => {
        this.selected = new Set(ids);
        this.selPts = [];
        this.selectionChanged();
      },
      closeGaps: () => this.closeGaps(),
      onClose: () => {
        this.markOpenEnds = false;
        this.refreshPreview();
      },
      refresh: () => this.refreshPreview(),
    });
    this.markOpenEnds = true;
    this.refreshPreview();
  }

  /** Check Sketch open: the ends joined to nothing, red dots in the sketch. */
  private markOpenEnds = false;

  /** Close Gaps: ends joined to nothing, closer than a distance asked for, pulled together and joined. */
  private async closeGaps(): Promise<void> {
    const open = openEndCount(this.entities, this.constraints);
    if (!open) return this.app.ui.toast("No open ends: every end is joined to another");
    const got = await this.app.ui.dialog("Close Gaps", [{ key: "tol", label: "Gaps up to", value: fmtLen(0.5) }], `${open} ${open === 1 ? "end is" : "ends are"} joined to nothing. Those closer than this to another are pulled together (halfway each) and joined with Coincident.`);
    if (!got) return;
    const tol = this.lenOf(got.tol, "Gaps up to");
    if (tol === null) return;
    const gaps = smallGaps(this.entities, this.constraints, tol);
    if (!gaps.length) return this.app.ui.toast(`No gaps up to ${fmtLen(tol)}: ${open} open ${open === 1 ? "end" : "ends"}, further apart`);
    const cs = gaps.map(({ a, b }): SketchConstraint => ({ id: uid(), type: "coincident", pts: [a, b] }));
    const r = addForUser(this.entities, this.constraints, cs, undefined);
    if (!r.ok) return this.app.ui.toast("The gaps can't be closed: the sketch's constraints hold the ends apart", "error");
    this.commit(r.result.entities, r.constraints);
    const left = openEndCount(r.result.entities, r.constraints);
    const widest = Math.max(...gaps.map((g) => g.d));
    this.app.ui.toast(`Closed ${gaps.length} ${gaps.length === 1 ? "gap" : "gaps"} (the widest ${fmtLen(widest)})${left ? `; ${left} open ${left === 1 ? "end" : "ends"} left` : "; nothing left open"}`);
  }

  /** Offset Sides: the outline of the picked line, each side by its own distance. */
  private async offsetSidesAsk(): Promise<void> {
    const pick = this.pickedCurves().find((e) => e.kind === "line");
    if (!pick) return this.app.ui.toast("Pick a line of the outline first");
    const chain = connectedChain(this.entities, pick.id);
    if (!chain) return;
    const n = chain.links.length;
    if (chain.links.some((l) => this.entities.find((e) => e.id === l.id)?.kind !== "line")) return this.app.ui.toast("Offset Sides is for outlines of straight lines (Offset Edge does curves)", "error");
    const shown = Math.min(n, 12);
    const fields = Array.from({ length: shown }, (_, i) => ({ key: `d${i}`, label: `${tr("Side")} ${i + 1}${i === shown - 1 && n > shown ? ` – ${n}` : ""}`, value: fmtLen(2) }));
    const got = await this.app.ui.dialog("Offset Sides", fields, chain.closed ? "From the picked line round the outline: how far each side moves out (minus: in). The sides are lit in turn as they are listed." : "From one end of the chain to the other: how far each line moves to its left (minus: right).");
    if (!got) return;
    const d: number[] = [];
    for (let i = 0; i < shown; i++) {
      const v = this.lenOf(got[`d${i}`], `${tr("Side")} ${i + 1}`, false);
      if (v === null) return;
      d.push(v);
    }
    // (The chain is walked from its own start: the distances follow it, the picked line's first when it is closed.)
    const at = chain.closed ? chain.links.findIndex((l) => l.id === pick.id) : 0;
    const per = chain.links.map((_, i) => d[Math.min((i - at + n) % n, d.length - 1)]);
    const made = offsetSides(this.entities, pick.id, per, uid);
    if (!made) return;
    const all = [...this.entities, ...made];
    const joins = touchingEnds(all, this.constraints, new Set(made.map((e) => e.id))).filter(([a, b]) => made.some((e) => e.id === a.e) && made.some((e) => e.id === b.e));
    this.commit(all, [...this.constraints, ...joins.map(([a, b]): SketchConstraint => ({ id: uid(), type: "coincident", pts: [a, b] }))]);
    this.app.ui.toast(`Offset ${made.length} sides`);
  }

  /** Pattern on Path: the picked curves copied along the one picked last. */
  private async patternPathAsk(): Promise<void> {
    const picked = this.pickedCurves();
    if (picked.length < 2) return this.app.ui.toast("Pick the curves to copy, then the path last (a line, an arc, a curve)");
    const path = picked[picked.length - 1];
    const what = picked.slice(0, -1);
    const got = await this.app.ui.dialog(
      "Pattern on Path",
      [
        { key: "n", label: "Count (with the first)", value: "5" },
        { key: "gap", label: "Apart (empty: spread over the path)", value: "" },
        { key: "turn", label: "Turn with the path", value: "1", check: true },
      ],
      "Copies from where the path is nearest to the picked curves, on along it.",
    );
    if (!got) return;
    const count = Math.round(Number(got.n));
    if (!(count >= 2 && count <= 500)) return this.app.ui.toast("From 2 to 500 copies", "error");
    const gap = got.gap?.trim() ? this.lenOf(got.gap, "Apart") : undefined;
    if (gap === null) return;
    const made = patternAlong(path, what, count, { spacing: gap, turn: got.turn === "1", newId: uid });
    if (!made.length) return this.app.ui.toast("No copies fit on the path", "error");
    this.commit([...this.entities, ...made]);
    this.app.ui.toast(`${made.length / what.length + 1} along the path (${made.length} curves made)`);
  }

  /** Spiral: a flat spiral round a point, as a curve through its points. */
  private async spiralAsk(): Promise<void> {
    const c = this.selPts.length ? pointOf(this.entities.find((e) => e.id === this.selPts[0].e)!, this.selPts[0].p) : null;
    const got = await this.app.ui.dialog(
      "Spiral",
      [
        { key: "x", label: "Centre X", value: fmtLen(c?.[0] ?? 0) },
        { key: "y", label: "Centre Y", value: fmtLen(c?.[1] ?? 0) },
        { key: "r", label: "Start radius", value: fmtLen(5) },
        { key: "p", label: "Gap between turns", value: fmtLen(3) },
        { key: "t", label: "Turns", value: "4" },
        { key: "a", label: "Start angle °", value: "0" },
        { key: "log", label: "Widening (each turn so many times the last: the gap is the factor)", value: "", check: true },
        { key: "cw", label: "Clockwise", value: "", check: true },
      ],
      "A clock spring, a groove, a coil to cut: the gap between its turns the same, or growing.",
    );
    if (!got) return;
    const x = this.lenOf(got.x, "Centre X", false);
    const y = this.lenOf(got.y, "Centre Y", false);
    const r = this.lenOf(got.r, "Start radius", false);
    const log = got.log === "1";
    const p = log ? Number(got.p.replace(",", ".")) : this.lenOf(got.p, "Gap between turns");
    const turns = Number(got.t.replace(",", "."));
    if (x === null || y === null || r === null || p === null) return;
    if (!(turns > 0 && turns <= 200)) return this.app.ui.toast("Turns: more than 0, up to 200", "error");
    if (log && !(p > 0 && r > 0)) return this.app.ui.toast("A widening spiral needs a start radius and a factor above 0", "error");
    const pts = spiralPoints([x, y], r, p, turns, Number(got.a) || 0, log ? "log" : "even", got.cw === "1");
    this.commit([...this.entities, { id: uid(), kind: "spline", points: pts, closed: false, mode: "fit", ...(this.construction ? { construction: true } : {}) } as SketchEntity]);
    this.app.ui.toast(`Spiral: ${turns} turns`);
  }

  /** Airfoil: a wing (or a propeller's, a fan's blade) section by its four-digit code, as one closed curve. */
  private async airfoilAsk(): Promise<void> {
    const c = this.selPts.length ? pointOf(this.entities.find((e) => e.id === this.selPts[0].e)!, this.selPts[0].p) : null;
    const got = await this.app.ui.dialog(
      "Airfoil",
      [
        { key: "code", label: "Code (4 digits)", value: "2412" },
        { key: "chord", label: "Chord length", value: fmtLen(100) },
        { key: "a", label: "Angle °", value: "0" },
        { key: "x", label: "Leading edge X", value: fmtLen(c?.[0] ?? 0) },
        { key: "y", label: "Leading edge Y", value: fmtLen(c?.[1] ?? 0) },
      ],
      "The four digits: camber (% of the chord), where it is highest (tenths of the chord), thickness (% of the chord) - 0012 is flat underneath and on top alike, 2412 a usual wing, 4415 a slow one with more lift.",
    );
    if (!got) return;
    const chord = this.lenOf(got.chord, "Chord length");
    const x = this.lenOf(got.x, "Leading edge X", false);
    const y = this.lenOf(got.y, "Leading edge Y", false);
    const a = Number((got.a ?? "0").replace(",", "."));
    if (chord === null || x === null || y === null) return;
    if (!Number.isFinite(a)) return this.app.ui.toast("Angle °: not a number", "error");
    const pts = nacaPoints(got.code ?? "", chord, 40, a, [x, y]);
    if (!pts) return this.app.ui.toast("The code is four digits, e.g. 0012 or 2412 (a camber needs where it is highest, and the other way round)", "error");
    this.commit([...this.entities, { id: uid(), kind: "spline", points: pts, closed: false, mode: "fit", ...(this.construction ? { construction: true } : {}) } as SketchEntity]);
    this.app.ui.toast(`Airfoil ${got.code.trim()}: chord ${fmtLen(chord)}`);
  }

  /** QR Code: a link or a text as a QR code - the dark squares joined into closed outlines, to extrude or cut. */
  private async qrAsk(): Promise<void> {
    const c = this.selPts.length ? pointOf(this.entities.find((e) => e.id === this.selPts[0].e)!, this.selPts[0].p) : null;
    const got = await this.app.ui.dialog(
      "QR Code",
      [
        { key: "text", label: "Text or link", value: "" },
        { key: "size", label: "Size (width)", value: fmtLen(30) },
        { key: "x", label: "Centre X", value: fmtLen(c?.[0] ?? 0) },
        { key: "y", label: "Centre Y", value: fmtLen(c?.[1] ?? 0) },
        { key: "level", label: "Error correction", value: "M", options: [{ id: "L", label: "Low (7%)" }, { id: "M", label: "Medium (15%)" }, { id: "Q", label: "Quartile (25%)" }, { id: "H", label: "High (30%)" }] },
      ],
      "The dark squares become closed outlines: extrude them up from a plate, or cut them into a face. Leave a margin of 4 squares round it free for a camera to read it.",
    );
    if (!got) return;
    const text = got.text ?? "";
    if (!text.trim()) return this.app.ui.toast("Type the text or link to put in the code", "error");
    const size = this.lenOf(got.size, "Size (width)");
    const x = this.lenOf(got.x, "Centre X", false);
    const y = this.lenOf(got.y, "Centre Y", false);
    if (size === null || x === null || y === null) return;
    const grid = qrModules(text, (["L", "M", "Q", "H"].includes(got.level) ? got.level : "M") as QrLevel);
    if (!grid) return this.app.ui.toast("Too long for a QR code: shorten it, or lower the error correction", "error");
    const n = grid.length;
    const cell = size / n;
    const cons = this.construction ? { construction: true } : {};
    const made = gridOutlines(grid).map((loop) => ({ id: uid(), kind: "polyline", points: loop.map(([gx, gy]) => [x - size / 2 + gx * cell, y - size / 2 + gy * cell] as Vec2), closed: true, ...cons }) as SketchEntity);
    this.commit([...this.entities, ...made]);
    this.app.ui.toast(`QR Code: ${n} × ${n} squares of ${fmtLen(cell)}, ${made.length} outlines`);
  }

  /** Points from a List: X, Y read from a CSV (a file, or the clipboard) - a curve, a line or points through them. */
  private async pointsListAsk(): Promise<void> {
    const got = await this.app.ui.dialog(
      "Points from a List",
      [
        { key: "as", label: "As", value: "curve", options: [{ id: "curve", label: "Curve" }, { id: "lines", label: "Lines" }, { id: "points", label: "Points" }] },
        { key: "close", label: "Closed", value: "", check: true },
        { key: "clip", label: "From the clipboard (else a file)", value: "", check: true },
      ],
      "One point a line, X and Y split by a comma, a semicolon or a tab (a heading line is skipped). Values in the sketch's units.",
    );
    if (!got) return;
    let text = "";
    try {
      if (got.clip === "1") text = await navigator.clipboard.readText();
      else {
        const f = await pickFile(".csv,.txt,.tsv,text/csv,text/plain");
        if (!f) return;
        text = await f.text();
      }
    } catch {
      return this.app.ui.toast("The clipboard can't be read here: save the points as a file and pick it", "error");
    }
    // (Read in the units shown: a list in inches, with the units set to inches, comes in at its size.)
    const k = 1 / toDisplay(1);
    const pts = parsePointList(text).map(([px, py]) => [px * k, py * k] as Vec2);
    if (pts.length < (got.as === "points" ? 1 : 2)) return this.app.ui.toast("No points in that (X, Y a line)", "error");
    const closed = got.close === "1";
    const kind = (got.as ?? "").trim().toLowerCase();
    const cons = this.construction ? { construction: true } : {};
    const made: SketchEntity[] = kind.startsWith("point") || kind.startsWith("punkt")
      ? pts.map((at) => ({ id: uid(), kind: "point", at, ...cons }) as SketchEntity)
      : kind.startsWith("line") || kind.startsWith("lini")
        ? [{ id: uid(), kind: "polyline", points: pts, closed, ...cons } as SketchEntity]
        : [{ id: uid(), kind: "spline", points: pts, closed, mode: "fit", ...cons } as SketchEntity];
    this.commit([...this.entities, ...made]);
    this.app.ui.toast(`${pts.length} points read`);
  }

  /** The polar grid: on with its sizes asked, or off. */
  private async polarAsk(): Promise<void> {
    if (settings.value.sketchPolar) {
      settings.set("sketchPolar", false);
      this.clearOverlays();
      return this.updateMenu();
    }
    const got = await this.app.ui.dialog(
      "Polar grid snap",
      [
        { key: "r", label: "Rings apart", value: fmtLen(settings.value.polarRing) },
        { key: "a", label: "Spokes every °", value: String(settings.value.polarSpokes) },
      ],
      "Points snap to where the rings round the sketch's origin cross the spokes out from it: holes on a bolt circle, a dial.",
    );
    if (!got) return;
    const r = this.lenOf(got.r, "Rings apart");
    const a = Number(got.a.replace(",", "."));
    if (r === null) return;
    if (!(a > 0 && a <= 180)) return this.app.ui.toast("Spokes: every 0 to 180°", "error");
    settings.set("polarRing", r);
    settings.set("polarSpokes", a);
    settings.set("sketchPolar", true);
    this.clearOverlays();
    this.updateMenu();
  }

  /** The polar grid drawn faintly (when it is on): rings and spokes round the origin, as far as the view reaches. */
  private polarRails(): void {
    // (The grid as a sketch has it: squares, or isometric.)
    this.app.view.grid.iso = settings.value.sketchGrid === "iso";
    if (!settings.value.sketchPolar || !this.plane) return;
    const view = this.app.view;
    const reach = view.cam.worldPerPixel(view.height) * Math.max(view.height, 800);
    const step = settings.value.polarRing;
    const rings = Math.min(60, Math.ceil(reach / step));
    const R = rings * step;
    const mat = new LineBasicMaterial({ color: 0x6f8fb0, transparent: true, opacity: 0.35, depthTest: false });
    for (let i = 1; i <= rings; i++) {
      const pts: ReturnType<typeof sketchToWorld>[] = [];
      for (let k = 0; k <= 96; k++) pts.push(sketchToWorld(this.plane, [i * step * Math.cos((k / 96) * Math.PI * 2), i * step * Math.sin((k / 96) * Math.PI * 2)], 0.01));
      const l = new Line(new BufferGeometry().setFromPoints(pts), mat);
      l.renderOrder = 1;
      this.overlays.push(l);
      view.overlay.add(l);
    }
    const n = Math.min(360, Math.round(360 / settings.value.polarSpokes));
    for (let k = 0; k < n; k++) {
      const a = (k * settings.value.polarSpokes * Math.PI) / 180;
      const l = new Line(new BufferGeometry().setFromPoints([sketchToWorld(this.plane, [0, 0], 0.01), sketchToWorld(this.plane, [R * Math.cos(a), R * Math.sin(a)], 0.01)]), mat);
      l.renderOrder = 1;
      this.overlays.push(l);
      view.overlay.add(l);
    }
  }

  /** Ctrl+C in a sketch with curves picked: just those, with the constraints among them. */
  copyCurves(): ClipSketch | null {
    if (!this.selected.size || !this.plane || !this.sketch) return null;
    const es = this.entities.filter((e) => this.selected.has(e.id));
    return sketchApart({ ...this.sketch, constraints: this.constraints }, this.plane, es);
  }

  /** Ctrl+V in a sketch: the copied sketches' curves put into this one, with their constraints, picked to move. */
  pasteCurves(c: Clip): boolean {
    if (this.phase !== "draw" || !this.plane || !c.sketches.length) return false;
    const made: SketchEntity[] = [];
    const cs: SketchConstraint[] = [];
    for (const s of c.sketches) {
      // (On a plane facing the same way: where they lay in space; else where they lay on their own sketch.)
      const same = Math.abs(dot(s.plane.normal, this.plane.normal)) > 0.999999;
      const here = this.plane;
      const xf = same ? (q: Vec2): Vec2 => toPlane(here, toWorld(s.plane, q)) : undefined;
      const p = pastedCurves(s.entities, s.constraints ?? [], uid, xf);
      made.push(...p.entities);
      cs.push(...p.constraints);
    }
    this.commit([...this.entities, ...made], [...this.constraints, ...cs]);
    this.selected = new Set(made.map((e) => e.id));
    this.selectionChanged();
    this.app.ui.toast(`Pasted ${made.length} ${made.length === 1 ? "curve" : "curves"} into the sketch (picked: Move takes them)`);
    return true;
  }


  /** The list of constraints, while its window is open. */
  private cList: { refresh(): void; close(): void } | null = null;

  private openConstraintList(): void {
    this.cList?.close();
    this.cList = showConstraintList({
      closed: () => (this.cList = null),
      title: "Constraints",
      rows: () => this.selectionConstraints().map((c) => this.constraintRow(c)),
      setValue: (id, text) => this.typeConstraintValue(id, text),
      setRef: (id, on) => this.setReference(id, on),
      remove: (id) => this.removeConstraints(this.constraints.filter((c) => c.id === id)),
      removeAll: () => {
        const list = this.selectionConstraints();
        this.removeConstraints(list);
        this.app.ui.toast(`${list.length} constraint${list.length === 1 ? "" : "s"} removed - the shape stays as it is, free to change`);
      },
      point: (id) => {
        if (!this.glyphs || !this.plane) return;
        this.glyphs.selected = id ?? this.selConstraint;
        this.glyphs.set(this.plane, this.entities, this.constraints);
      },
    });
  }

  /** A size typed for a dimension (in the list, or at the dimension itself): true if the sketch took it. */
  private typeConstraintValue(id: string, text: string): boolean {
    const c = this.constraints.find((x) => x.id === id);
    if (!c) return false;
    // (An ellipse's turn is an angle too: shown once its lock is gone.)
    const angle = c.prop === "angle" || c.prop === "turn";
    const v = evaluate(text, angle ? "angle" : "length");
    if (v === null || (!angle && !(v > 0))) return false;
    // (A whole turn is the most an angle can be: 430 was taken, and stood there as 430 over an angle of 70.)
    if (angle && Math.abs(v) > 360 + 1e-9) return this.app.ui.toast("An angle can be 360° at most"), false;
    const before = this.constraints;
    this.pendingExpr = isExpression(text) ? text.trim() : null;
    this.setConstraintValue(id, v);
    // (Refused - it contradicts another: said by a toast, the old size stays.)
    if (this.constraints === before) return false;
    // The card on screen says the new size too (it kept the old one: entered again from there, the old size came back).
    if (this.selConstraint === id) this.selectConstraint(id, false);
    else if (!this.selConstraint) this.updatePanel();
    return true;
  }

  /**
   * A size made a reference size (shown, holding nothing), or a driving one again - at what the drawing measures, if
   * the other sizes let it be one.
   */
  private setReference(id: string, on: boolean): boolean {
    const c = this.constraints.find((x) => x.id === id);
    if (!c || (c.type !== "dim" && c.type !== "distance")) return false;
    if (on) {
      this.commit(this.entities, this.constraints.map((x) => (x.id === id ? { ...x, ref: true, expr: undefined } : x)));
      this.refreshConstraintUI();
      return true;
    }
    const v = measureConstraint(c, this.entities);
    if (v === null) return false;
    const before = this.constraints;
    this.setConstraintValue(id, v);
    if (this.constraints === before) return false;
    this.refreshConstraintUI();
    return true;
  }

  /** One constraint as a row of the list: its name, what else it involves, its size if it has one. */
  private constraintRow(c: SketchConstraint): ConstraintRow {
    const SIZES: Record<string, string> = { length: "Length", radius: "Radius", diameter: "Diameter", w: "Width", h: "Height", rx: "Radius across", ry: "Radius up", dx: "Width", dy: "Height", angle: "Angle", turn: "Turn" };
    const NAMES: Partial<Record<SketchConstraint["type"], string>> = { fix: "Lock", symmetric: "Symmetry", distance: "Distance", pattern: "Pattern link" };
    const name =
      c.type === "dim" ? (SIZES[c.prop ?? ""] ?? "Size") : c.type === "follow" ? (c.how?.mirror ? "Mirror link" : "Offset link") : (NAMES[c.type] ?? c.type[0].toUpperCase() + c.type.slice(1));
    // What it ties the pick to: the other curves it names, by kind.
    const KINDS: Record<string, string> = { line: "a line", circle: "a circle", arc: "an arc", rect: "a rectangle", polygon: "a polygon", ellipse: "an ellipse", spline: "a curve", polyline: "a shape", point: "a point", text: "text" };
    const others = [...new Set(refsOf(c))].filter((id) => !this.selected.has(id)).map((id) => this.entities.find((e) => e.id === id));
    const kinds = [...new Set(others.map((e) => (e ? (KINDS[e.kind] ?? "a curve") : "something deleted")))];
    // (Kept by Lock while the lock on its curve's centre is there: with that gone, a size like any other.)
    const byLock = c.type === "dim" && !!c.held && lockedCentres(this.constraints).has(c.curves?.[0] ?? "");
    const note = byLock ? "kept by Lock" : kinds.length ? `with ${kinds.join(" and ")}` : c.type === "fix" ? "held where it is" : "";
    const sized = (c.type === "dim" || c.type === "distance") && c.value !== undefined && !byLock;
    const angle = c.prop === "angle" || c.prop === "turn";
    // (A reference size: what the drawing measures now.)
    const v = c.ref ? (measureConstraint(c, this.entities) ?? c.value!) : c.value!;
    return {
      id: c.id,
      glyph: constraintGlyph(c),
      name: c.ref ? `${name} (reference)` : name,
      note,
      ...(sized ? { value: { text: c.ref ? (angle ? trimNum(v, 2) : trimNum(toDisplay(v), 3)) : (c.expr ?? (angle ? trimNum(v, 2) : trimNum(toDisplay(v), 3))), unit: angle ? "°" : UNIT_LABEL[units()] }, ref: !!c.ref } : {}),
    };
  }

  private removeConstraints(list: SketchConstraint[], say = false): void {
    // (A lock on a centre takes the sizes it held with it: see takenOff.)
    this.commit(this.entities, takenOff(this.constraints, new Set(list.map((c) => c.id))));
    // A chip or its key tapped again: said which went. (It went with no word, and a second tap meant to put it on
    // took it off.)
    if (say && list.length) {
      const names = [...new Set(list.map(constraintName))].join(", ");
      this.app.ui.toast(`${names[0].toUpperCase()}${names.slice(1)}${list.length > 1 ? ` (${list.length})` : ""} removed - tap it again to put it back`);
    }
    this.refreshConstraintUI();
    this.updatePanel();
  }

  /** When each curve id / point key was picked (the earliest is the reference). */
  private pickSeq = new Map<string, number>();
  private seq = 0;

  /** What Lock can hold of the curves picked: not a body's edge, which is where its body puts it. */
  private lockable(curves: SketchEntity[]): SketchEntity[] {
    return curves.filter((e) => !this.edgePicks.has(e.id));
  }

  /** The body's edge among what is picked: it can't move, so what is tied to it does, whichever was picked first. */
  private edgePicked(): string | undefined {
    return [...this.selected].find((id) => id.startsWith(LINKED));
  }

  private firstPicked(): string | undefined {
    const edge = this.edgePicked();
    if (edge) return edge;
    const cands = [...[...this.selected].map((id) => ({ e: id, k: id })), ...this.selPts.map((r) => ({ e: r.e, k: refKey(r) }))];
    cands.sort((a, b) => (this.pickSeq.get(a.k) ?? 0) - (this.pickSeq.get(b.k) ?? 0));
    return cands[0]?.e;
  }

  /** The anchored one (the setting): the first picked, or the last. */
  private anchorPicked(): string | undefined {
    if (settings.value.sketchAnchor !== "last" || this.edgePicked()) return this.firstPicked();
    const cands = [...[...this.selected].map((id) => ({ e: id, k: id })), ...this.selPts.map((r) => ({ e: r.e, k: refKey(r) }))];
    cands.sort((a, b) => (this.pickSeq.get(a.k) ?? 0) - (this.pickSeq.get(b.k) ?? 0));
    return cands[cands.length - 1]?.e;
  }

  private distDim: DimWidget | null = null;

  /**
   * Two points, or a point and a line, selected: show their distance in a box.
   * Type a value + Enter (or just Enter) to make it a Distance constraint.
   */
  private refreshDistanceDim(): void {
    this.distDim?.dispose();
    this.distDim = null;
    if (this.kind !== "select" || !this.plane) return;
    const curves = this.pickedCurves();
    const pts = this.selPts;
    const v = distanceOf(pts, curves, this.pool);
    if (v === null) return;
    const P = (r: PointRef) => pointOf(this.pool.find((x) => x.id === r.e)!, r.p)!;
    // (Two lines: from the second's middle, square across to the first.)
    const second = curves[1] as Extract<SketchEntity, { kind: "line" }> | undefined;
    const a: Vec2 = pts.length ? P(pts[0]) : [(second!.a[0] + second!.b[0]) / 2, (second!.a[1] + second!.b[1]) / 2];
    let b: Vec2;
    if (pts.length === 2) b = P(pts[1]);
    else {
      const l = curves[0] as Extract<SketchEntity, { kind: "line" }>;
      const d: Vec2 = [l.b[0] - l.a[0], l.b[1] - l.a[1]];
      const t = ((a[0] - l.a[0]) * d[0] + (a[1] - l.a[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1] || 1);
      b = [l.a[0] + d[0] * t, l.a[1] + d[1] * t];
    }
    const existing = existingConstraints("distance", this.constraints, pts, curves)[0];
    const w = (q: Vec2) => sketchToWorld(this.plane!, q, 0.02).toArray() as Vec3;
    let typed: number | null = null;
    let text: string | undefined = existing?.expr;
    this.distDim = new DimWidget(this.app.view, {
      value: existing?.value ?? v,
      typed: existing?.expr,
      boxAt: "side",
      onInput: (x, t) => {
        typed = x > 0 ? x : null;
        text = t;
      },
      onCommit: () => this.setDistance(typed ?? existing?.value ?? v, text && isExpression(text) ? text : undefined),
    });
    this.distDim.set(w(a), w(b));
  }

  /** The lock holding this one point where it is, if any. */
  private heldAt(pr: PointRef): SketchConstraint | undefined {
    return this.constraints.find((c) => c.type === "fix" && c.pts?.length === 1 && !c.curves?.length && c.pts[0].e === pr.e && c.pts[0].p === pr.p);
  }

  /** A point's X or Y typed (with a variable it follows it): it's locked there. */
  private placePoint(pr: PointRef, i: 0 | 1, v: number, expr: string | null): void {
    const owner = this.entities.find((x) => x.id === pr.e);
    const p = owner && pointOf(owner, pr.p);
    if (!p) return;
    const old = this.heldAt(pr);
    const at: Vec2 = old?.at ? [old.at[0], old.at[1]] : [p[0], p[1]];
    at[i] = v;
    const atExpr = [...(old?.atExpr ?? [null, null])];
    atExpr[i] = expr;
    const c: SketchConstraint = { id: old?.id ?? uid(), type: "fix", pts: [pr], at, ...(atExpr.some((x) => x) ? { atExpr } : {}) };
    const res = addStrict(this.entities, this.constraints.filter((x) => x !== old), [c]);
    if (!res.ok) return this.refused();
    this.commit(res.result.entities, res.constraints);
    if (this.app.store.problems.length) this.app.ui.toast(this.app.store.problems[0], "error");
    this.updatePanel();
  }

  /** Upsert the Distance constraint of the selection; the first-picked side stays put. */
  private setDistance(value: number, expr?: string): void {
    const curves = this.pickedCurves();
    const pts = [...this.selPts];
    const old = new Set(existingConstraints("distance", this.constraints, pts, curves).map((c) => c.id));
    const c: SketchConstraint = { id: uid(), type: "distance", pts, ...(curves.length ? { curves: curves.map((e) => e.id) } : {}), value, ...(expr ? { expr } : {}) };
    const first = this.firstPicked();
    const res = addStrict(this.pool, this.constraints.filter((x) => !old.has(x.id)), [c], first ? { fixed: new Set([first]) } : {});
    if (!res.ok) return this.refused();
    this.commit(res.result.entities, res.constraints);
    if (this.app.store.problems.length) this.app.ui.toast(this.app.store.problems[0], "error");
    this.refreshDistanceDim();
  }

  /**
   * Selected curves in the order they were picked (the first one is the
   * reference: it stays put; the others adapt to it) - by the pick order kept
   * for each tap, not by how the selection happens to be stored.
   */
  private pickedCurves(): SketchEntity[] {
    const ids = [...this.selected];
    const at = new Map(ids.map((id, i) => [id, this.pickSeq.get(id) ?? -1e9 + i]));
    ids.sort((a, b) => at.get(a)! - at.get(b)!);
    const all = this.pool;
    return ids.flatMap((id) => all.filter((e) => e.id === id));
  }

  private addConstraint(type: (typeof CONSTRAINT_BUTTONS)[number]["type"]): void {
    // Coincident on curves: join every end that touches another (they're already
    // on the same spot, so nothing moves).
    const gaps = type === "coincident" && !this.selPts.length ? this.endGaps() : [];
    if (gaps.length) {
      this.commit(this.entities, [...this.constraints, ...gaps.map(([a, b]): SketchConstraint => ({ id: uid(), type: "coincident", pts: [a, b] }))]);
      this.app.ui.toast(gaps.length === 1 ? "Joined (coincident)" : `Joined ${gaps.length} ends (coincident)`);
      return this.selectionChanged();
    }
    const curves = this.pickedCurves();
    let cs = buildConstraints(type, this.selPts, type === "fix" ? this.lockable(curves) : curves, this.pool);
    // Tangent where the two meet end to end but aren't joined: joined too. Tangent alone keeps a line's endless
    // run touching the arc's circle, and the arc's end slid off the line's end as soon as anything moved.
    // (Only between the curves picked.)
    if (type === "tangent" && cs.length && !this.selPts.length) cs = [...this.endGaps().filter(([a, b]) => this.selected.has(a.e) && this.selected.has(b.e)).map(([a, b]): SketchConstraint => ({ id: uid(), type: "coincident", pts: [a, b] })), ...cs];
    // Lock holds points where they are now.
    if (type === "fix") cs = cs.map((c) => (c.type === "fix" ? { ...c, at: pointOf(this.entities.find((e) => e.id === c.pts![0].e)!, c.pts![0].p) ?? [0, 0] } : c));
    if (!cs.length) return this.app.ui.toast("That constraint doesn't fit the selection");
    // The anchored thing (first picked, or last - the setting) is the reference: it stays, the others adapt to it.
    const first = this.anchorPicked();
    // Equal: a size dimension on the curves picked other than the one that stays would fight it - drop those.
    const kept = type === "equal" ? equalKept(this.constraints, curves, first) : this.constraints;
    // It goes in: the existing constraints in its way (an angle, a parallel...) give way and are named.
    // Smooth: the splines it joins get a lead point at that end to bend it with.
    const res = addForUser(withLeads(this.pool, cs), kept, cs, first);
    // (Said as it is: locks in the way, or - with none - the shape itself.)
    if (!res.ok) return this.app.ui.toast(this.constraints.some((c) => c.type === "fix") ? "Locked points stop that - unlock them first (select, then Unlock)" : "That can't be done with the shape as it is constrained - take a constraint off it first", "error");
    this.commit(res.result.entities, res.constraints);
    if (this.app.store.problems.length) this.app.ui.toast(this.app.store.problems[0], "error");
    else if (res.removed.length) this.app.ui.toast(`Replaced ${[...new Set(res.removed.map(constraintName))].join(", ")}`);
    // The selection stays: its card shows the new one lit (tap again to take it
    // off), and another can be added straight away.
    this.selectionChanged();
  }

  private selectConstraint(id: string, type = true): void {
    this.selConstraint = id;
    this.selected.clear();
    this.selPts = [];
    this.showSelection();
    this.refreshConstraintUI();
    const c = this.constraints.find((x) => x.id === id);
    if (!c) return;
    const del = { id: "delete", label: "Delete", icon: "trash" as const, run: () => this.deleteConstraint(id) };
    if (c.type === "dim" || c.type === "distance") {
      const kind = c.prop === "angle" || c.prop === "turn" ? "angle" : "length";
      this.app.ui.showPanel({
        title: titled(c.type === "distance" && (c.prop === "x" || c.prop === "y") ? `${c.prop.toUpperCase()} distance` : `${c.prop ?? "distance"} dimension`),
        items: [
          {
            type: "number",
            label: "Value",
            value: c.value ?? 0,
            kind,
            expr: c.expr,
            onExpr: (expr) => (this.pendingExpr = expr),
            onInput: (v) => this.setConstraintValue(id, v),
          },
        ],
        actions: [del],
        onDone: () => this.deselectConstraint(),
      });
      if (type) this.app.ui.focusPanel();
    } else {
      this.app.ui.showPanel({ title: titled(c.type === "fix" ? "lock" : c.type === "symmetric" ? "symmetry" : `${c.type} constraint`), items: [], actions: [del], onDone: () => this.deselectConstraint() });
    }
  }

  private pendingExpr: string | null = null;

  private lengthFromHeldEnd(id: string, v: number): SketchEntity[] {
    return lengthFromHeldEnd(this.entities, this.constraints, id, v);
  }

  private setConstraintValue(id: string, v: number): void {
    const expr = this.pendingExpr;
    this.pendingExpr = null;
    const c = this.constraints.find((x) => x.id === id);
    const from =
      c?.type === "dim" && c.prop === "length" && c.curves?.length === 1
        ? this.lengthFromHeldEnd(c.curves[0], v)
        : c?.type === "dim" && c.curves?.length === 1 && c.prop
          ? sizeFromHeldCorner(this.entities, this.constraints, c.curves[0], c.prop, v)
          : this.entities;
    // A reference size given a number: it is to drive the drawing from now on - if the other sizes let it.
    const list = c?.ref ? this.constraints.map((x) => (x.id === id ? { ...x, ref: undefined } : x)) : this.constraints;
    // Strict, like a new constraint: a value the sketch can't take isn't taken.
    const res = setValueStrict(from, list, id, v, expr ?? undefined);
    if (!res && c?.ref) return void this.app.ui.toast("The other sizes settle that one: it stays a reference size", "error");
    if (this.copyCollapses(res?.result.entities ?? null, () => setValueStrict(from, withoutCopies(list), id, v, expr ?? undefined)?.result.entities ?? null)) return;
    if (!res) return this.refused();
    this.commit(res.result.entities, res.constraints);
  }

  /**
   * A size that leaves an offset copy nothing to follow (a circle made 10 across, its copy 6 in): refused, and said.
   * (The copy stayed as it was without a word, and at exactly 12 the size was refused as contradicting a constraint.)
   * `without`: the sketch as the size makes it with the copies' links left out, when it was not taken with them.
   */
  private copyCollapses(made: SketchEntity[] | null, without: () => SketchEntity[] | null): boolean {
    const was = collapsedCopies(this.entities, this.constraints).length;
    const after = made ?? without();
    if (!after || collapsedCopies(after, this.constraints).length <= was) return false;
    // (An ellipse or a spline bent tighter than the copy's distance: said as that, not as a size too small.)
    if (collapsedByBend(after, this.constraints)) this.app.ui.toast("That size bends the shape tighter than the offset copy's distance from it, so the copy can't follow - type another size, or delete the copy first", "error");
    else this.app.ui.toast("That size is too small for the offset copy made from it: there would be nothing left of the copy - type a bigger size, or delete the copy first", "error");
    return true;
  }

  private deleteConstraint(id: string): void {
    // (A lock mark deleted on a locked circle's or ellipse's centre: the sizes and the turn its Lock held go too.)
    this.commit(this.entities, takenOff(this.constraints, new Set([id])));
    this.deselectConstraint();
  }

  private deselectConstraint(): void {
    this.selConstraint = null;
    this.app.ui.showPanel(null);
    this.updatePanel();
    this.refreshConstraintUI();
  }

  /**
   * The way to look at the sketch's plane from: square to it, from the side the model is not on - the model behind
   * the plane, not between it and the eye. (A plane's own way could have the model in front: a sketch on the floor
   * plane under a body was looked at from above, through the body.) A sketch on a face: from outside the face, as
   * ever - its way points out of the body. No model, or as much of it either side: the plane's own way.
   *
   * The origin planes from their own side, wherever the model is - the floor from above, the front plane from the
   * front, the right plane from the right, as the Top, Front and Right views (the floor under a body was looked at from
   * underneath, the front plane from behind: the model stood mostly in front of it). Started looking straight along an
   * axis, the plane taken faces the view, so that is where it is seen from. A plane of the project's own lying flat is
   * looked down on, from above.
   */
  private lookFrom(): Vec3 {
    const p = this.plane!;
    if (this.attachedTo) return p.normal;
    const n = p.normal;
    const onAxis = [0, 1, 2].some((k) => Math.abs(n[k]) > 0.999);
    if (!this.onPlane && onAxis && Math.hypot(...p.origin) < 1e-9) return n;
    if (Math.abs(n[2]) > 0.999) return [0, 0, 1];
    const b = this.app.view.modelBounds();
    if (!b) return p.normal;
    // How far the model's box reaches past the plane, each side.
    let ahead = 0;
    let behind = 0;
    for (const x of [b.min[0], b.max[0]])
      for (const y of [b.min[1], b.max[1]])
        for (const z of [b.min[2], b.max[2]]) {
          const s = (x - p.origin[0]) * p.normal[0] + (y - p.origin[1]) * p.normal[1] + (z - p.origin[2]) * p.normal[2];
          ahead = Math.max(ahead, s);
          behind = Math.max(behind, -s);
        }
    return ahead > behind + 1e-9 ? [-p.normal[0], -p.normal[1], -p.normal[2]] : p.normal;
  }

  /**
   * Looking at the sketch's plane from `from` (see lookFrom), the way that goes across the screen: the sketch's X, or
   * the other way along it if that keeps the view the right way up. (Seen from behind, its X pointed left, and the
   * view was turned over to point it right: the front plane, looked at from behind, came out upside down.)
   */
  private lookAcross(from: Vec3): Vec3 {
    const x = this.plane!.xDir;
    // Upright: the screen's right is world up × the way the eye looks from (as the camera puts it).
    if (Math.abs(from[2]) > 0.999) return x;
    const right: Vec3 = [-from[1], from[0], 0];
    return right[0] * x[0] + right[1] * x[1] < 0 ? [-x[0], -x[1], -x[2]] : x;
  }

  private beginDrawing(): void {
    this.phase = "draw";
    this.app.light(null);
    this.app.view.setOriginPlanesVisible(false);
    const p = this.plane!;
    this.app.view.grid.setPlane(p);
    this.app.view.cam.setOrtho(true);
    // Look straight at the plane - from the side the model isn't on - centred on where the camera already looked.
    const uv = toPlane(p, this.app.view.cam.target.toArray() as [number, number, number]);
    const from = this.lookFrom();
    this.app.view.cam.lookAlong(from, this.lookAcross(from), sketchToWorld(p, uv).toArray() as [number, number, number]);
    this.updateMenu();
    this.updatePanel();
    this.setHint();
    this.refreshConstraintUI();
    // On a face, or a sketch opened again: what's drawn on comes to the free part of the screen
    // (centred on the old view, an end face ended up under the tool column on a phone).
    const focus = this.focusBox(p);
    if (focus) this.app.view.cam.fit(focus, true, this.app.view.coveredInsets(), true);
    this.fetchOutline();
    // An open sketch's curves projected onto bodies: made again from the bodies as they are now (one changed since).
    if (this.sketchId && this.entities.some((e) => e.kind === "spline" && e.proj)) {
      const n = this.followProjections();
      if (n) this.app.ui.toast(tr("Projected curves made again: the body under them changed ({0})").replace("{0}", String(n)));
    }
  }

  /**
   * The id and name the sketch gets once something's drawn: a new sketch on a
   * face asks for the face's outline under it straight away, so Offset (and
   * Trim, snaps) can use the face's edge before the first line is drawn.
   */
  private pending: { id: string; name: string } | null = null;

  private fetchOutline(): void {
    if (this.sketchId || !this.attachedTo || !this.plane) return;
    this.pending ??= this.app.store.newIdentity("sketch");
    const f: SketchFeature = { ...this.pending, type: "sketch", plane: this.plane, attachedTo: this.attachedTo, onPlane: this.onPlane, entities: [], constraints: [] };
    void this.app.preview([...this.app.store.features, f]);
  }

  /** The sketch's drawing (or the face it's on), a little roomy, for the camera to bring into view. */
  private focusBox(p: PlaneDef): Box3 | null {
    const pts: Vec2[] = [];
    for (const e of this.entities) for (const poly of entityPolylines(e)) for (const q of poly) pts.push(q);
    let lo: Vec2, hi: Vec2;
    if (pts.length) {
      [lo, hi] = boundsOf(pts);
    } else if (this.attachedTo) {
      const c = toPlane(p, this.attachedTo.center);
      const r = Math.sqrt(this.attachedTo.area) / 2;
      lo = [c[0] - r, c[1] - r];
      hi = [c[0] + r, c[1] + r];
    } else return null;
    const pad = Math.max(hi[0] - lo[0], hi[1] - lo[1]) * 0.25 + 1;
    const box = new Box3();
    for (const u of [lo[0] - pad, hi[0] + pad]) for (const v of [lo[1] - pad, hi[1] + pad]) box.expandByPoint(sketchToWorld(p, [u, v]));
    return box;
  }

  /** How many curves and points are picked now (the sentence bar offers what can be done with them). */
  get pickedCount(): number {
    return this.selected.size + this.selPts.length;
  }

  // ---------------------------------------------------------------- menu

  private updateMenu(): void {
    const app = this.app;
    // (The comb follows what is picked.)
    if (this.combOn) this.drawCombs();
    const exit: ToolItem = { id: "exit", label: "Exit Sketch", icon: "exit", shortcut: "Esc", pulse: this.exitPulse, run: () => app.setTool(null) };
    if (this.phase === "plane") {
      // Where to draw: the origin planes, the project's own planes (all of them, in a list), or on a body's faces
      // (3D Sketch needs no plane). A plane or a flat face can be tapped in the view as well.
      const planes = app.store.features.filter((f) => f.type === "plane" && !f.suppressed && !f.rolledBack && app.view.planeOf(f.id));
      // The pointer over one: what it is lit in the view - the plane in its colour with a yellow frame (the project's
      // planes, all of them, over Plane), the bodies over 3D Sketch.
      const light = (sels: () => Sel[]) => (on: boolean) => app.light(on && this.phase === "plane" ? sels() : null);
      const plane = (id: string) => light(() => [{ kind: "plane", id }]);
      app.ui.setTools([
        exit,
        { id: "where-XY", label: "XY", sub: "Floor", icon: "plane", hover: plane("XY"), run: () => this.usePlane("XY") },
        { id: "where-XZ", label: "XZ", sub: "Front", icon: "plane", hover: plane("XZ"), run: () => this.usePlane("XZ") },
        { id: "where-YZ", label: "YZ", sub: "Side", icon: "plane", hover: plane("YZ"), run: () => this.usePlane("YZ") },
        ...(planes.length ? [{ id: "where-plane", label: "Plane", icon: "planeOffset", hover: light(() => planes.map((f) => ({ kind: "plane", id: f.id }) as Sel)), children: planes.map((f) => ({ id: `where-${f.id}`, label: f.name, icon: "plane", hover: plane(f.id), run: () => this.usePlane(f.id) }) as ToolItem) } as ToolItem] : []),
        { id: "where-body", label: "3D Sketch", sub: "on a body, through space", icon: "bodyDraw", beta: true, hover: light(() => app.view.shownBodies.map((body) => ({ kind: "body", body }) as Sel)), run: () => this.startBodyDraw() },
      ]);
      app.ui.setBottom([]);
      return;
    }
    const t = (kind: Kind, label: string, icon: ToolItem["icon"], shortcut?: string, extra: Partial<ToolItem> = {}): ToolItem => ({
      id: kind,
      label,
      icon,
      shortcut,
      active: this.kind === kind,
      run: () => this.pickTool(kind),
      // Variants: the first tap draws with the one used last; tap again for the list.
      variantsWhenActive: true,
      ...extra,
    });
    const icons: Partial<Record<Kind, string>> = { ellipse: "ellipse", slot: "slot", rect: "rect", trim: "trim", arc: "arc", circle: "circle", fillet: "sketchFillet", bodyDraw: "bodyDraw", split: "splitLine" };
    const variant = <T extends string>(kind: Kind, key: "line" | "rect" | "spline" | "trim" | "arc" | "circle" | "corner" | "ellipse" | "slot" | "split" | "polygon" | "project", options: [T, string, string?][]): ToolItem[] =>
      options.map(([v, l, s]) => ({ id: `${kind}-${v}`, label: l, ...(s ? { brief: s } : {}), icon: icons[kind] ?? "spline", active: memory[key] === v, run: () => (((memory as unknown as Record<string, string>)[key] = v), storeVariants(), this.setKind(kind)) }) as ToolItem);
    app.ui.setTools(remembering([
      exit,
      // (No Other plane for a new empty sketch: Exit leaves nothing behind, and Sketch again goes where it is wanted.)
      { id: "---1", label: "", icon: "line" },
      t("select", "Select", "pointer", "V"),
      // An empty sketch with no drawing tool on: Line is the next step (it, and Draw round it, pulse).
      t("line", "Line", "line", "L", { pulse: !this.entities.length && this.kind === "select", sub: ({ "2pt": "2 Points", mid: "Midpoint", bisector: "Bisector", parallel: "Parallel through", perp: "Perpendicular through", angle: "At an angle", tanPoint: "Tangent from a point", tan2: "Tangent to two" } as Record<string, string>)[memory.line], children: variant("line", "line", [["2pt", "2 Points"], ["mid", "Midpoint"], ["bisector", "Bisector of two lines"], ["parallel", "Parallel through a point"], ["perp", "Perpendicular through a point"], ["angle", "At an angle through a point"], ["tanPoint", "Tangent from a point"], ["tan2", "Tangent to two circles"]]) }),
      t("arc", "Arc", "arc", "A", { sub: memory.arc === "center" ? "Center" : memory.arc === "conic" ? "Conic" : "3 Points", children: variant("arc", "arc", [["3pt", "3 Points"], ["center", "Center"], ["conic", "Conic"]]) }),
      t("spline", "Spline", "spline", "I", {
        sub: memory.spline === "fit" ? "Fit" : memory.spline === "draw" ? "Draw" : "Control",
        children: [
          ...variant("spline", "spline", [["fit", "Fit points", "Fit"], ["control", "Control points", "Control"], ["draw", "Draw (freehand)", "Freehand"]]),
          { id: "spline-equation", label: "Equation curve", brief: "x(t) and y(t) typed as formulas", icon: "spline", run: () => void this.equationCurve() } as ToolItem,
        ],
      }),
      t("rect", "Rectangle", "rect", "R", { sub: { diagonal: "Diagonal", center: "Center", "3pt": "3 Points", mid: "From a side's middle" }[memory.rect], children: variant("rect", "rect", [["center", "Center"], ["diagonal", "Diagonal"], ["3pt", "3 Points"], ["mid", "From a side's middle"]]) }),
      t("circle", "Circle", "circle", "C", { sub: { center: "Center", "2pt": "2 Points", "3pt": "3 Points", tan2: "Touching 2", tan3: "Touching 3" }[memory.circle], children: variant("circle", "circle", [["center", "Center"], ["2pt", "2 Points"], ["3pt", "3 Points"], ["tan2", "Touching 2 (radius)"], ["tan3", "Touching 3"]]) }),
      t("ellipse", "Ellipse", "ellipse", undefined, { sub: { center: "Center", axis: "Axis ends", box: "In a box" }[memory.ellipse], children: variant("ellipse", "ellipse", [["center", "Center"], ["axis", "Axis ends"], ["box", "In a box (2 corners)"]]) }),
      t("slot", "Slot", "slot", undefined, { sub: { cc: "Centre to centre", overall: "Overall", center: "Center", arc3: "Arc, 3 points" }[memory.slot], children: variant("slot", "slot", [["cc", "Centre to centre"], ["overall", "Overall (end to end)"], ["center", "Center"], ["arc3", "Arc slot (3 points)"]]) }),
      t("point", "Point", "sketchPoint"),
      t("dimension", "Dimension", "dimension", undefined, { sub: "a size held on what you tap" }),
      {
        id: "autoDims",
        label: "Auto Dimension",
        icon: "dimension",
        sub: "sizes shown by themselves",
        children: [
          { id: "autoDims-show", label: "Show sizes", brief: "every size no dimension holds, in grey - tap one to make it a dimension", icon: "dimension", active: settings.value.autoSizesSketch, run: () => (settings.set("autoSizesSketch", !settings.value.autoSizesSketch), this.updateMenu()) },
          { id: "autoDims-all", label: "Dimension all", brief: "every size without a dimension gets one, as it is", icon: "dimension", run: () => this.dimensionAll() },
        ],
      } as ToolItem,
      t("polygon", "Polygon", "polygon", "G", {
        sub: POLYGON_NAMES[memory.sides] ?? `${memory.sides} sides`,
        // The usual ones a tap away (any other count: type it on the drawing); and as Fusion's three: to a corner
        // (inscribed), to the middle of a side (circumscribed), or from a side's two ends (edge).
        children: [
          ...[3, 4, 5, 6, 8].map((n) => ({ id: `polygon-${n}`, label: POLYGON_NAMES[n], icon: (n === 6 ? "polygon" : `polygon${n}`) as "polygon" | "polygon3" | "polygon4" | "polygon5" | "polygon8", active: memory.sides === n, run: () => ((memory.sides = n), this.setKind("polygon")) })),
          ...variant("polygon", "polygon", [["inscribed", "Inscribed", "centre, then a corner"], ["circumscribed", "Circumscribed", "centre, then the middle of a side"], ["edge", "Edge", "the two ends of a side"]]),
        ],
      }),
      t("text", "Text", "text"),
      { id: "spiral", label: "Spiral", icon: "spline", sub: "flat, even or widening", run: () => void this.spiralAsk() } as ToolItem,
      { id: "airfoil", label: "Airfoil", icon: "spline", sub: "a wing or blade section, by its four-digit code", run: () => void this.airfoilAsk() } as ToolItem,
      { id: "qrCode", label: "QR Code", icon: "grid", sub: "a link or a text, as outlines to extrude", run: () => void this.qrAsk() } as ToolItem,
      { id: "pointsList", label: "Points from a List", icon: "sketchPoint", sub: "a CSV of X, Y: a curve or a line through them", run: () => void this.pointsListAsk() } as ToolItem,
      t("project", { silhouette: "Silhouette", section: "Section", faceCurves: "Face Curves", edges: "Project" }[memory.project], "project", "P", { sub: { silhouette: "a body's outline", section: "where the plane cuts a body", faceCurves: "a face's own lines", edges: "Edges" }[memory.project], children: variant("project", "project", [["edges", "Project edges"], ["silhouette", "Silhouette"], ["section", "Section"], ["faceCurves", "Face Curves"]]) }),
      t("offset", "Offset Edge", "offset", "O"),
      t("fill", "Fill Pattern", "hatch", undefined, { sub: "lines or shapes in a closed shape" }),
      // Lines between points on a body, not on the sketch's plane: straight from each to the next, through space - a
      // wireframe; the body is left as it is. (Points, the shortest way over the faces, and freehand were tried, cutting
      // the faces along the line: put away.) Last of the drawing tools.
      // (Only in a 3D Sketch - begun with it, or with its lines: back to it after Select. A sketch on a plane is drawn
      // on the plane, and 3D Sketch is offered when a sketch starts, beside XY, XZ and YZ.)
      ...(this.kind === "bodyDraw" || this.entities.some((e) => e.kind === "spline" && !!e.on) ? [t("bodyDraw", "3D Sketch", "bodyDraw", undefined, { beta: true })] : []),
      // Modify tools.
      t("fillet", memory.corner === "chamfer" ? "Chamfer" : memory.corner === "dogbone" ? "Dog-bone" : "Fillet", "sketchFillet", undefined, { sub: memory.corner === "chamfer" ? "Straight" : memory.corner === "dogbone" ? "For a cutter" : "Round", children: variant("fillet", "corner", [["round", "Fillet (round)"], ["chamfer", "Chamfer (straight)"], ["dogbone", "Dog-bone (for a cutter)"]]) }),
      t("mirror", "Mirror", "mirror"),
      t("trim", "Trim", "trim", "T", { sub: memory.trim === "cut" ? "Cut" : "Join", children: variant("trim", "trim", [["cut", "Cut"], ["join", "Join lines"]]) }),
      t("align", "Align", "alignLine"),
      t("extend", "Extend", "extend", "E"),
      t("split", memory.split === "point" ? "Break at Point" : "Split", "splitLine", undefined, { sub: memory.split === "point" ? "where you tap" : "at the middle", children: variant("split", "split", [["middle", "Split (at the middle)"], ["point", "Break at Point"]]) }),
      t("break", "Break", "breakLine"),
      t("join", "Join", "joinCurves"),
      // Ends that just miss each other pulled together and joined: a drawing brought in from elsewhere, closed.
      { id: "closeGaps", label: "Close Gaps", icon: "connect", sub: "ends that just miss", run: () => void this.closeGaps() } as ToolItem,
      // What the sketch still lets change: free ways, curves not held, ends joined to nothing (a window to fix them from).
      { id: "checkSketch", label: "Check Sketch", icon: "check", sub: "what is still free or open", run: () => this.checkSketch() } as ToolItem,
      { id: "print11", label: "Print 1:1", icon: "sheet", sub: "a template at true size", run: () => this.printTemplate() } as ToolItem,
      // An outline offset with a distance of its own for each side (a frame wider at the bottom).
      { id: "offsetSides", label: "Offset Sides", icon: "offset", sub: "each side its own distance", run: () => void this.offsetSidesAsk() } as ToolItem,
      t("move", "Move/Rotate", "move", "M"),
      // Turned about a point tapped (a tie rod a quarter way round the axis
      // centre): the code had it, the menu didn't.
      t("rotate", "Rotate About", "rotateAxis", undefined, { sub: "a point you tap" }),
      t("scale", "Scale", "scale", "S"),
      {
        ...t(memory.pattern, "Pattern", memory.pattern),
        id: "pattern",
        run: () => this.setKind(memory.pattern),
        active: this.kind === "patternLinear" || this.kind === "patternCircular",
        sub: memory.pattern === "patternLinear" ? "Linear" : "Circular",
        children: (["patternLinear", "patternCircular"] as const).map((k) => ({ id: k, label: k === "patternLinear" ? "Linear" : "Circular", icon: k, active: memory.pattern === k, run: () => ((memory.pattern = k), this.setKind(k)) })),
      },
      // Copies along a curve (the curve picked last): evenly, or so far apart, turned with it or not.
      { id: "patternPath", label: "Pattern on Path", icon: "spline", sub: "copies along a curve", run: () => void this.patternPathAsk() } as ToolItem,
      // A 3D Sketch: its closed shapes made geometry - a solid where they close all round (beside Draw on the line).
      ...(this.kind === "bodyDraw" || this.entities.some((e) => e.kind === "spline" && !!e.on) ? [{ id: "generate", label: "Generate Geometry", icon: "generate", beta: true, run: () => this.generateGeometry() } as ToolItem] : []),
      // With curves selected, Delete removes them right away; else it's the tap-to-delete tool.
      t("delete", "Delete", "trash", "Del", { run: () => (this.selected.size || this.selPts.length ? this.deleteSelected() : this.setKind("delete")) }),
      // OSNAP (as AutoCAD's): each object snap on or off, right on the line - while drawing and while moving.
      ...OSNAP_LIST.map(([k, label, mark]) => ({ id: `osnap-${k}`, label: `${mark}  ${label}`, icon: "magnet" as const, active: settings.value.osnap[k], run: () => (settings.set("osnap", { ...settings.value.osnap, [k]: !settings.value.osnap[k] }), this.updateMenu()) }) as ToolItem),
      // The sketch's View (as Fusion's sketch palette): the bodies as they are, see-through or hidden; whether the
      // model can be picked and caught on; the sizes and the grid shown.
      ...(([["normal", "Bodies: as they are"], ["ghost", "Bodies: see-through"], ["hidden", "Bodies: hidden"]] as const).map(([v, label]) => ({ id: `skv-${v}`, label, icon: "body" as const, active: settings.value.sketchBodies === v, run: () => (settings.set("sketchBodies", v), this.app.view.setSketchView(v, !settings.value.sketchModelPick), this.updateMenu()) }) as ToolItem)),
      { id: "skv-pick", label: "Pick and snap to the model", icon: "pointer", active: settings.value.sketchModelPick, run: () => (settings.set("sketchModelPick", !settings.value.sketchModelPick), this.app.view.setSketchView(settings.value.sketchBodies, !settings.value.sketchModelPick), this.updateMenu()) } as ToolItem,
      { id: "skv-region", label: "Pick closed shapes (to extrude)", icon: "extrude", active: settings.value.sketchRegionPick, run: () => (settings.set("sketchRegionPick", !settings.value.sketchRegionPick), this.updateMenu()) } as ToolItem,
      { id: "skv-dims", label: "Show dimensions", icon: "measure", active: settings.value.showConstraintGlyphs, run: () => (settings.set("showConstraintGlyphs", !settings.value.showConstraintGlyphs), this.updateMenu()) } as ToolItem,
      { id: "skv-marks", label: "Show constraints", icon: "constraints", active: settings.value.showConstraintMarks, run: () => (settings.set("showConstraintMarks", !settings.value.showConstraintMarks), this.updateMenu()) } as ToolItem,
      // The curves' curvature combs (the picked ones; none picked: all of them).
      { id: "skv-comb", label: "Curvature comb", icon: "spline", active: this.combOn, run: () => ((this.combOn = !this.combOn), this.drawCombs(), this.updateMenu()) } as ToolItem,
      { id: "skv-polar", label: "Polar grid snap", icon: "grid", active: settings.value.sketchPolar, run: () => void this.polarAsk() } as ToolItem,
      { id: "skv-grid", label: "Show grid", icon: "grid", active: settings.value.showGrid, run: () => (settings.set("showGrid", !settings.value.showGrid), this.updateMenu()) } as ToolItem,
      { id: "osnap-all", label: "All on", icon: "magnet", run: () => (settings.set("osnap", Object.fromEntries(OSNAP_LIST.map(([k]) => [k, true])) as unknown as Osnap), this.updateMenu()) } as ToolItem,
      { id: "osnap-none", label: "All off", icon: "magnet", run: () => (settings.set("osnap", Object.fromEntries(OSNAP_LIST.map(([k]) => [k, false])) as unknown as Osnap), this.updateMenu()) } as ToolItem,
    ], "sketch"));
    // With curves selected the button shows (and flips) their type; otherwise the type of new curves.
    const sel = this.entities.filter((e) => this.selected.has(e.id));
    const isCons = sel.length ? sel.every((e) => e.construction) : this.construction;
    const mixed = sel.length > 0 && !isCons && sel.some((e) => e.construction);
    app.ui.setBottom([
      // (Curves picked: their own Construction switch is with them - not a second one here.)
      ...(sel.length ? [] : [{
        id: "construction",
        // (Named for what it switches, lit while on: "Regular" alone said nothing on the wheel.)
        label: "Construction",
        // The icon is the line type it is now; ⟲ + the type a tap switches to follow the text.
        icon: isCons ? "lineDashed" : "line",
        trailing: ["swap", isCons ? "line" : "lineDashed"],
        sub: sel.length ? (mixed ? "Mixed · tap to switch" : "Tap to switch") : "New lines · tap to switch",
        active: isCons,
        run: () => this.toggleConstruction(),
      } as ToolItem]),
      { id: "look", label: "Sketch view", icon: "normal", run: () => this.plane && app.view.cam.lookAlong(this.lookFrom(), this.lookAcross(this.lookFrom())) },
    ]);
  }

  /** Preselect curves (e.g. a profile's boundary when opening Move from a profile). */
  preselect(ids: Iterable<string>, pts: PointRef[] = [], at?: Vec3): void {
    // (A text's line in History: its window, filled in as it was typed.)
    const list = [...ids];
    const tx = list.length ? textOfCurve(this.sketch?.texts, list[0]) : undefined;
    if (tx && !pts.length && list.every((id) => textOfCurve(this.sketch?.texts, id) === tx)) return void this.openText(tx);
    // (Tapped on the model at a side of a rectangle or polygon: that side alone.)
    if (at && list.length === 1 && settings.value.shapesAsLines && this.plane) {
      const side = this.pickSide(list[0], toPlane(this.plane, at));
      if (side) list[0] = side;
    }
    this.selected = new Set(list);
    this.selPts = [...pts];
    this.showSelection();
    this.updatePanel();
    this.refreshPreview();
  }

  /**
   * A tool tapped in the column. The one already in use: (phones) its names
   * come back, or go again - what you're drawing carries on. Another: switch.
   */
  private pickTool(kind: Kind): void {
    if (kind === this.kind && this.phase === "draw") {
      // Something under way: tapping its tool again ends it (the next tap
      // starts a new line - "double-tap to stop" is hard to hit on a phone).
      if (this.pts.length) {
        this.resetDrawing();
        this.refreshPreview();
        this.updatePanel();
        return;
      }
      document.body.classList.toggle("sketch-compact");
      return;
    }
    this.setKind(kind);
  }

  setKind(kind: Kind): void {
    this.dimFirst = null;
    // (A text open again and not applied: as it was.)
    this.dropTextEdit();
    if (kind === "text") this.textAngle = 0;
    // (3D Sketch put down: its line under way is done - kept as it is.)
    if (this.kind === "bodyDraw" && kind !== "bodyDraw") this.endBodyLine();
    this.bdClosed = false;
    // The video guide for the tool picked up (none for Select, which every tool goes back to).
    if (kind !== this.kind) showGuide(kind === "select" ? null : kind, GUIDE_NAMES[kind] ?? kind[0].toUpperCase() + kind.slice(1));
    if (kind !== this.kind) this.filletTyped = false;
    // Phones: once a tool is picked the column shows just icons (names are back on the next sketch).
    document.body.classList.add("sketch-compact");
    // A shape tapped (its extrude arrow up) and then Project: its outline is what gets projected.
    if (kind === "project" && this.regionArrow && this.sketchId) {
      const arr = arrangement(this.app.sketchCurves(this.sketchId));
      for (const s of this.regionArrow.sel) if (s.kind === "profile") for (const id of arr.regions[s.region]?.curves ?? []) if (!id.startsWith("bnd-")) this.selected.add(id);
    }
    this.hideRegionArrow();
    // Another tool picked: still sketching, Exit Sketch calms down.
    if (kind !== "select") this.exitPulse = false;
    // The last line's length box (touch, numpad on) belongs to Line: it goes
    // (keeping what was typed) - it stayed up in Select, holding the numpad.
    if (kind !== "line") this.closeLineBox();
    // Project with curves of this sketch already picked: those are what gets
    // projected - next it only asks where to.
    this.projectOut = kind === "project" ? this.entities.filter((e) => this.selected.has(e.id)).map((e) => e.id) : [];
    this.kind = kind;
    this.textPickPath = false;
    this.glyphs?.setTappable(kind === "select");
    this.pts = [];
    this.locks = {};
    // A new tool starts a new chain: a line drawn after an arc was tied to the
    // end of the line before the arc (and the solver dragged both across).
    this.lastLineId = this.chainFirstId = null;
    this.startRef = this.startSnap = this.firstSnap = null;
    this.arcM = this.arcBend = null;
    this.typedThisShape = false;
    this.edit.picking = kind === "mirror" ? undefined : this.edit.picking;
    this.edit.offsetOf = this.edit.offsetEdge = this.edit.offsetGrip = this.edit.offsetMore = undefined;
    this.lightEdges(null);
    this.dropOffsetGrip();
    this.fillAt = this.fillId = this.fillHot = null;
    this.edit.extendFrom = this.edit.alignFrom = undefined;
    this.edit.filletFrom = undefined;
    // A circular pattern always asks for its centre.
    if (kind === "patternCircular" || kind === "rotate") this.edit.pivot = undefined;
    // Move starts from nothing (it shared ΔX with the linear pattern's spacing:
    // an ellipse only meant to be turned 20° also moved 10 across).
    if (kind === "move") ((this.edit.dx = 0), (this.edit.dy = 0), (this.edit.moveRot = 0), (this.moveDone = []));
    // A linear pattern starts with its first copy just clear of the selection.
    if (kind === "patternLinear") this.autoPatternSpacing();
    // Text, no size typed yet: a twentieth of the height of what the view shows (10 mm letters on a sketch two
    // metres across were a speck, and on one 5 mm across they filled the screen).
    if (kind === "text" && !textSizeChosen) memory.textSize = startSize(this.app.view.cam.worldPerPixel(this.app.view.height) * this.app.view.height, 0.05, 10);
    this.finishFillet();
    this.clearPreviewJoin();
    this.edit.mirrorLine = undefined;
    this.edit.mirrorFrom = undefined;
    if (this.edit.picking === "mirrorDraw") this.edit.picking = undefined;
    this.edit.refA = this.edit.refB = undefined;
    if (this.edit.picking === "refA" || this.edit.picking === "refB") this.edit.picking = undefined;
    this.refreshRefDim();
    // Editing tools keep the selection; drawing tools start clean.
    // (Body edges are picked to tie to, in Select: no other tool changes them.)
    if (kind !== "select" && this.edgePicks.size) for (const id of [...this.selected]) if (!this.entities.some((e) => e.id === id)) this.selected.delete(id);
    if (!["move", "scale", "patternLinear", "patternCircular", "rotate", "mirror", "select", "delete", "align", "project"].includes(kind)) this.selected.clear();
    // Align with a line already selected: that's the one that moves - next, what to align it with.
    // (A whole shape selected: tap its edge to align, then the line.)
    let alignHint: string | undefined;
    if (kind === "align" && this.selected.size === 1 && this.entities.find((e) => e.id === [...this.selected][0])?.kind === "line") {
      this.edit.alignFrom = [...this.selected][0];
      this.selected.clear();
      alignHint = "Now tap the line it should line up with.";
    } else if (kind === "align" && this.selected.size > 1) alignHint = "Tap the side of the shape to line up, then the line it should line up with. The whole shape moves.";
    this.clearOverlays();
    this.hideLineDim();
    this.refreshDistanceDim();
    this.showSelection();
    this.updateMenu();
    this.updatePanel();
    // A linear pattern of what is picked already: its arrows, its copies and its value box are there at once (they
    // came with the next move of the pointer - on a touch screen, with a second tap on the line).
    if (kind === "patternLinear" && this.selected.size && this.phase === "draw" && this.plane) {
      this.refreshPreview();
      this.showPatternBox();
    }
    this.setHint(kind === "project" && this.projectOut.length ? "Now tap a flat face or plane, parallel to this sketch, to copy them onto (or tap more lines)" : this.wantsCentre ? CENTRE_HINT[kind as "rotate" | "patternCircular"] : alignHint);
    if (kind === "align" && this.edit.alignFrom) this.app.setSelection([{ kind: "curve", sketch: this.sketchId ?? "", entity: this.edit.alignFrom }]);
  }

  private setHint(extra?: string): void {
    const hint = this.phase === "plane" ? "Where to draw: tap a plane or a flat face, pick XY, XZ, YZ or one of your planes below - or 3D Sketch, to draw lines between points on bodies." : extra ?? this.stepHint() ?? this.pickHint() ?? this.journeyHint() ?? hintOf(this.kind);
    this.app.ui.setHint(hint);
  }

  /**
   * The first shape on its way, step by step, saying what pulses: Line on
   * an empty sketch, then Exit once a shape is closed.
   */
  private journeyHint(): string | undefined {
    // (The sentence bar: Exit is at the end of the line, the drawing tools are under Draw.)
    if (document.body.classList.contains("sentence-ui")) {
      if (this.exitPulse && this.kind === "select") return "Shape closed. Tap Exit (pulsing): its arrow is ready to pull it into 3D.";
      if (!this.entities.length && this.kind === "select") return "Tap Draw, then Line: tap points, and end on the first one to close the shape.";
    }
    if (this.exitPulse && this.kind === "select") return "Shape closed. Tap Exit Sketch (pulsing) - then pull the shape into 3D.";
    if (this.entities.length) return undefined;
    if (this.kind === "select") return "Tap Line (pulsing), then tap points - end on the first one to close the shape.";
    if (this.kind === "line" && !this.pts.length && !midLine(this.kind)) return "Line is on: tap points on the grid, and end on the first one to close the shape.";
    return undefined;
  }

  /**
   * Select with something picked: what can be done with that. (A circle or an arc picked was told to tap a line to set
   * its size; a point, or two curves to tie, the same.)
   */
  private pickHint(): string | undefined {
    if (this.kind !== "select" || this.phase !== "draw") return undefined;
    const n = this.selected.size + this.selPts.length;
    if (!n) return undefined;
    if (this.onlyEdges) return "An edge of the body is picked. Tap a line or a point of the sketch to set how far it is from this edge, or to tie it to it.";
    if (n > 1) return this.edgePicked() ? "Type how far apart they are in the box between them, or pick how to tie them together in Constraints." : "Pick how to tie them together in Constraints, or tap more to add them. Double-tap picks a whole shape.";
    const tie = this.app.view.bodyList.length ? "Tap a second, or an edge of the body, to tie them together." : "Tap a second to tie them together.";
    if (this.selPts.length) return `Type where the point goes (X and Y), or drag it. ${tie}`;
    const e = this.entities.find((x) => this.selected.has(x.id));
    switch (e?.kind) {
      case "line":
        return `Type its length in the box beside it. ${tie} Double-tap picks a whole shape.`;
      // (A whole rectangle or polygon has its own sizes, not a length; it is the whole shape already.)
      case "rect":
        return `Type its width and height. ${tie}`;
      case "polygon":
        return `Type its radius or number of sides. ${tie}`;
      case "circle":
        return `Type its diameter in the box beside it. ${tie}`;
      case "arc":
        return `Type its radius. ${tie}`;
      case "ellipse":
        return `Type its length and width. ${tie}`;
      case "spline":
        return `Tap one of its points to move it or type where it goes. ${tie}`;
      default:
        return tie;
    }
  }

  /**
   * What's next once a shape's first point is down ("Tap the centre, then a
   * corner" stayed up after the centre was tapped: had it taken?).
   */
  private stepHint(): string | undefined {
    const typed = isTouchDevice ? "or type it in Values" : "or type it";
    const k = this.kind;
    // (The second point down: what the third is. The whole way was said again, from the first tap.)
    if (k === "circle" && (memory.circle === "tan2" || memory.circle === "tan3")) {
      const left = (memory.circle === "tan2" ? 2 : 3) - this.tanPicks.length;
      return this.tanPicks.length ? `${left === 1 ? "One more line, arc or circle" : `${left} more lines, arcs or circles`} for it to touch: tap near where it should touch.` : undefined;
    }
    if (k === "slot" && memory.slot === "arc3" && this.pts.length === 2) return "Now tap the centre of the other rounded end.";
    if (k === "slot" && memory.slot === "arc3" && this.pts.length === 3) return `Now tap to set the width, ${typed}.`;
    if (this.pts.length === 2) {
      if (k === "arc" && memory.arc === "center") return `Start placed. Now tap where the arc ends, ${typed}.`;
      if (k === "arc") return "Both ends placed. Now tap or drag to bend it.";
      if (k === "ellipse" || (k === "rect" && memory.rect === "3pt")) return `Now tap to set the width, ${typed}.`;
      if (k === "circle" && memory.circle === "3pt") return "Now tap a third point on the edge.";
      return undefined;
    }
    if (this.pts.length !== 1) return undefined;
    if (k === "arc" && memory.arc === "center") return `Centre placed. Now tap where the arc starts, ${typed}.`;
    if (k === "arc") return "First end placed. Now tap the other end.";
    if (k === "rect" && memory.rect === "3pt") return `First corner placed. Now tap the next corner along the side, ${typed}.`;
    if (k === "circle" && memory.circle === "2pt") return "First point placed. Now tap the opposite side of the circle.";
    if (k === "circle" && memory.circle === "3pt") return "First point placed. Now tap a second point on the edge.";
    if (midLine(k)) return `Middle placed. Now tap one end, ${typed}.`;
    if (k === "rect" && memory.rect === "center") return `Centre placed. Now tap a corner, ${typed}.`;
    if (k === "rect" && memory.rect === "diagonal") return `First corner placed. Now tap the opposite corner, ${typed}.`;
    if (k === "rect" && memory.rect === "mid") return `Middle of a side placed. Now tap a corner of the side across, ${typed}.`;
    if (k === "circle" && memory.circle === "center") return `Centre placed. Now tap a point on the edge, ${typed}.`;
    if (k === "polygon" && memory.polygon === "edge") return `One end placed. Now tap the other end of the side, ${typed}.`;
    if (k === "polygon" && memory.polygon === "circumscribed") return `Centre placed. Now tap the middle of a side, ${typed}.`;
    if (k === "polygon") return `Centre placed. Now tap a corner, ${typed}.`;
    if (k === "ellipse" && memory.ellipse === "box") return "First corner placed. Now tap the opposite corner of the box round it.";
    if (k === "ellipse" && memory.ellipse === "axis") return "One end placed. Now tap the other end of its long axis.";
    if (k === "ellipse") return `Centre placed. Now tap the end of one axis, ${typed}.`;
    if (k === "slot" && memory.slot === "arc3") return "One end's centre placed. Now tap a point the slot's middle line runs through.";
    if (k === "slot") return memory.slot === "overall" ? "One end placed. Now tap the other end of the slot." : memory.slot === "center" ? "Middle placed. Now tap the centre of one rounded end." : "One centre placed. Now tap the centre of the other rounded end.";
    return undefined;
  }

  private toggleConstruction(): void {
    if (this.selected.size) {
      const ids = this.selected;
      const anyOff = this.entities.some((e) => ids.has(e.id) && !e.construction);
      this.commit(this.entities.map((e) => (ids.has(e.id) ? { ...e, construction: anyOff } : e)));
    } else {
      this.construction = !this.construction;
    }
    this.updateMenu();
  }

  // ---------------------------------------------------------------- panel

  /**
   * One closed shape picked in a sketch on a face (a rectangle, a circle, a polygon, an ellipse, a closed outline): how
   * far it is from the face's edges, along the sketch's X and along its Y, to the nearest edge each way - the sizes a
   * hole has from the edges. Typed over, the shape moves to that distance from that edge (the sketch's constraints
   * permitting) and is held there: a distance from the edge, which is followed (a curve of the sketch on it) - the
   * face made bigger, the shape stays that far from that edge. Held, that box goes: the distance is on the sketch,
   * typed into there like any other. They follow it as it is dragged.
   *
   * In a sketch with no face under it, the same from the smallest closed shape of the sketch drawn round it (see
   * gapOutline): held from that shape's side, it stays that far from that side when the shape round it changes.
   */
  private gapDims: { id: string; boxes: (DimWidget | null)[]; ways: (Way | null)[]; typed: ({ v: number; text: string } | null)[] } | null = null;
  private closeGapDims(): void {
    this.gapDims?.boxes.forEach((b) => b?.dispose());
    this.gapDims = null;
  }
  /**
   * The one shape picked, however it was picked: its outline, a point of it (a tap near the middle of a small shape
   * lands on its centre), or the shape's inside (its extrude arrow up). Null: nothing, or more than one thing.
   */
  private gapShape(): string | null {
    if (this.kind !== "select" || this.phase !== "draw" || !this.plane) return null;
    const own = new Set([...this.selected, ...this.selPts.map((r) => r.e)]);
    let id: string | undefined;
    if (own.size === 1) id = [...own][0];
    else if (!own.size && this.sketchId && this.regionArrow?.sel.length === 1 && this.regionArrow.sel[0].kind === "profile") {
      // The inside of one shape (not the face around it, which the face's edges bound too).
      const curves = arrangement(this.app.sketchCurves(this.sketchId)).regions[this.regionArrow.sel[0].region]?.curves ?? [];
      if (new Set(curves).size === 1) id = curves[0];
    }
    return id && !id.startsWith(LINKED) ? id : null;
  }

  /**
   * What a shape's gaps are measured to: the face's edges, on a face; else the closed shape (or loop of curves) of the
   * sketch drawn round it. Empty: nothing.
   */
  private gapOutline(e: SketchEntity, entities = this.entities): SketchEntity[] {
    if (!closedShape(e)) return [];
    if (this.outline.length) return this.outline;
    return enclosing(e, entities) ?? [];
  }

  private refreshGapDims(): void {
    const id = this.gapShape();
    const e = id ? this.entities.find((x) => x.id === id) : undefined;
    const outline = e ? this.gapOutline(e) : [];
    const gaps = e && outline.length ? edgeGaps(e, outline) : null;
    if (!id || !gaps || (!gaps[0] && !gaps[1])) return this.closeGapDims();
    if (this.gapDims?.id !== id) {
      this.closeGapDims();
      this.gapDims = { id, boxes: [null, null], ways: [null, null], typed: [null, null] };
    }
    const g = this.gapDims!;
    const plane = this.plane!;
    const w = (q: Vec2) => sketchToWorld(plane, q, 0.02).toArray() as Vec3;
    const held = new Set(this.heldGaps(id).map((h) => h.axis));
    gaps.forEach((gap, i) => {
      if (!gap || held.has(i as 0 | 1)) {
        g.boxes[i]?.dispose();
        g.boxes[i] = null;
        g.ways[i] = null;
        return;
      }
      g.ways[i] = { axis: gap.axis, sign: gap.sign, ...(gap.line ? { line: gap.line } : {}), ...(gap.edge ? { edge: gap.edge } : {}) };
      const step: Vec2 = [gap.from[0], gap.from[1]];
      step[gap.axis] += gap.sign;
      const a = w(gap.from);
      const out = w(step);
      g.boxes[i] ??= new DimWidget(this.app.view, {
        value: gap.d,
        // (Past the edge, off the face, as a hole's are: on the line it sat over the shape.)
        boxAt: "beyond",
        boxGap: 6,
        dir: [out[0] - a[0], out[1] - a[1], out[2] - a[2]],
        facing: plane.normal,
        onInput: (v, text) => {
          g.typed[i] = v >= 0 ? { v, text } : null;
        },
        onCommit: () => {
          const t = g.typed[i];
          const way = g.ways[i];
          g.typed[i] = null;
          if (t && way) this.moveToGap(id, way, t.v, isExpression(t.text) ? t.text.trim() : undefined);
        },
      });
      g.boxes[i]!.set(a, w(gap.to));
      if (g.typed[i] === null) g.boxes[i]!.setValue(gap.d);
    });
  }

  /**
   * The shape's distances from edges it is held from, and the axis each is along: from a line square to an axis (a
   * followed edge of the face, or a side of the shape round it) to its centre, or to the shape for one without a
   * centre; or its centre along X or Y from a corner of the shape round it.
   */
  private heldGaps(id: string): { c: SketchConstraint; axis: 0 | 1 }[] {
    return this.constraints.flatMap((c) => {
      if (c.type !== "distance") return [];
      if (c.pts?.length === 3 && (c.prop === "x" || c.prop === "y") && c.pts[2].e === id && c.pts[2].p === "c") return [{ c, axis: c.prop === "x" ? 0 : 1 }];
      if (!c.curves?.length) return [];
      const fromCentre = c.pts?.length === 1 && c.pts[0].e === id && c.pts[0].p === "c" && c.curves.length === 1;
      const fromShape = !c.pts?.length && c.curves.length === 2 && c.curves[1] === id;
      if (!fromCentre && !fromShape) return [];
      const l = this.entities.find((x) => x.id === c.curves![0]);
      if (l?.kind !== "line") return [];
      const axis = squareTo(l.a, l.b);
      return axis === null ? [] : [{ c, axis }];
    });
  }

  /**
   * The body's edge under a straight piece of the face's outline (the engine gives each its reference), as a curve of
   * this sketch that follows it: one there already, or one to add with its link. Null: none to be had.
   */
  private followEdge(bnd: string): { id: string; add?: SketchEntity; link?: EdgeLink } | null {
    const piece = this.outline.find((e) => e.id === bnd) as (SketchEntity & { edge?: EdgeRef }) | undefined;
    if (piece?.kind !== "line" || !piece.edge) return null;
    const { a, b } = piece;
    const tol = 1e-6 * Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1]));
    const near = (x: Vec2, y: Vec2) => Math.hypot(x[0] - y[0], x[1] - y[1]) < tol;
    const had = this.entities.find((x) => x.kind === "line" && x.id.startsWith(LINKED) && this.sketch?.links?.some((l) => l.id === x.id) && ((near(x.a, a) && near(x.b, b)) || (near(x.a, b) && near(x.b, a))));
    if (had) return { id: had.id };
    const id = `${LINKED}${uid()}`;
    return { id, add: { id, kind: "line", a: [a[0], a[1]], b: [b[0], b[1]], construction: true }, link: { id, edge: piece.edge } };
  }

  /**
   * The shape moved along the axis till it is `v` from the nearest edge that way - and held there, by a distance from
   * that edge, when the edge is straight and square to the axis (and was there before this sketch).
   */
  private moveToGap(id: string, way: Way, v: number, expr?: string): void {
    const { axis, sign } = way;
    const e = this.entities.find((x) => x.id === id);
    const outline = e ? this.gapOutline(e) : [];
    const now = e && outline.length ? gapThatWay(e, outline, axis, sign) : null;
    if (!e || now === null || now === undefined) return;
    const shift = (now - v) * sign;
    if (Math.abs(shift) < 1e-12) return;
    const r = solve(this.entities, this.constraints, {
      drag: this.dragRefs([id], []).map((d) => ({ ref: d.ref, to: (axis === 0 ? [d.at[0] + shift, d.at[1]] : [d.at[0], d.at[1] + shift]) as Vec2 })),
    });
    let moved = r.ok ? r.entities.find((x) => x.id === id) : undefined;
    // Moved as asked (to within the solver's last digits): exactly there - 6 from the edge, not 5.9999999999996.
    const d: Vec2 = axis === 0 ? [shift, 0] : [0, shift];
    const exact = moved && shifted(e, d);
    if (moved && exact && sameShape(moved, exact, 1e-6 * Math.max(1, Math.abs(shift)))) moved = exact;
    // (What it is measured to, as the solve left it: the shape round it may have moved with it.)
    const ids = new Set(outline.map((x) => x.id));
    const after = this.outline.length ? this.outline : (r.ok ? r.entities : []).filter((x) => ids.has(x.id));
    const got = moved && gapThatWay(moved, after, axis, sign);
    // (Not moved: the boxes made again, with what it is from the edges still - not the number typed.)
    const no = (why: string) => {
      this.closeGapDims();
      this.refreshGapDims();
      this.app.ui.toast(why, "error");
    };
    if (moved && !edgeGaps(moved, after)) return no(this.outline.length ? "That would take it over the edge of the face" : "That would take it over the edge of the shape round it");
    if (!moved || got === null || got === undefined || Math.abs(got - v) > 1e-6 * Math.max(1, v)) return no("Its constraints hold it where it is: it can't move that way");
    const at = r.entities.map((x) => (x.id === id ? moved! : x));
    this.opLabel = "Distance from edge";
    // Held from the edge: the distance replaces one it had from an edge along the same axis (two would squeeze it).
    const tie = this.gapTie(e, way, v, expr);
    if (tie) {
      const was = new Set(this.heldGaps(id).filter((h) => h.axis === axis).map((h) => h.c.id));
      const res = addStrict(tie.add ? [...at, tie.add] : at, this.constraints.filter((x) => !was.has(x.id)), [tie.c]);
      if (res.ok) {
        this.commit(res.result.entities, res.constraints, tie.link ? [tie.link] : []);
        return this.keepPicked(id);
      }
    }
    this.commit(at);
    this.keepPicked(id);
  }

  /**
   * What holds a shape `v` from the edge a gap box measured to: a distance from that edge's line (a followed edge of
   * the face, or a line of the shape round it) to the shape's centre - or to the shape, for one without a centre; from a
   * side of a rectangle, polygon or closed outline round it, its centre's distance along the axis from that side (its
   * two ends, kept square to the axis). Null: nothing holds it there (a round edge, one not square to the axis): it is only moved.
   */
  private gapTie(e: SketchEntity, way: Way, v: number, expr?: string): { c: SketchConstraint; add?: SketchEntity; link?: EdgeLink } | null {
    const { axis } = way;
    if (!way.line || !way.edge || squareTo(way.line[0], way.line[1]) !== axis) return null;
    const more = expr ? { expr } : {};
    const fromLine = (line: string): SketchConstraint =>
      gapCentre(e) ? { id: uid(), type: "distance", pts: [{ e: e.id, p: "c" }], curves: [line], value: v, ...more } : { id: uid(), type: "distance", curves: [line, e.id], value: v, ...more };
    if (this.outline.length) {
      const f = this.followEdge(way.edge);
      return f ? { c: fromLine(f.id), add: f.add, link: f.link } : null;
    }
    const side = this.entities.find((x) => x.id === way.edge);
    if (!side) return null;
    if (side.kind === "line") return { c: fromLine(side.id) };
    if (!gapCentre(e)) return null;
    const [a, b] = way.line;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const corner = (at: Vec2) => pointsOf(side).find((q) => q.p !== "c" && Math.hypot(q.at[0] - at[0], q.at[1] - at[1]) < 1e-6 * Math.max(1, L));
    const [ca, cb] = [corner(a), corner(b)];
    // (The side's two ends: it is held square to the axis too.)
    return ca && cb ? { c: { id: uid(), type: "distance", pts: [{ e: side.id, p: ca.p }, { e: side.id, p: cb.p }, { e: e.id, p: "c" }], prop: axis === 0 ? "x" : "y", value: v, ...more } } : null;
  }

  /** After a typed move: the shape still picked (picked by its inside, the commit put its arrow away) - its boxes stay. */
  private keepPicked(id: string): void {
    if (this.gapShape() !== id) {
      this.selected = new Set([id]);
      this.selPts = [];
      this.selectionChanged();
    }
    // (The panel too: a centre point picked shows where it is, and it has moved.)
    this.updatePanel();
  }

  /**
   * A line picked that has no length set: its length in a box beside it, to type right there (the Length field is
   * down on the tool's line, a long way from the line on a big screen). Typed and entered, it becomes the line's
   * length - a driving dimension, shown on the sketch from then on (and typed into there). A line that has its
   * length already shows that dimension, which takes typing the same way.
   */
  private pickBox: { id: string; widget: DimWidget; typed: { v: number; text: string } | null } | null = null;
  /**
   * The circle just drawn, by its centre or through two or three points, with no size typed: its diameter is in a
   * box beside it straight away, to type - until something else is pressed. (A line's length box needs the line
   * picked; a circle drawn by eye is nearly always given its size next.)
   */
  private freshCircle: string | null = null;
  /**
   * A rectangle or polygon just drawn with no size typed: its sizes asked one after another in a box by the side
   * each is (the number pad open, the value selected to type over): Enter takes it and moves to the next.
   */
  private freshSteps: { id: string; steps: { prop: string; label: string; side?: number }[]; i: number } | null = null;
  private closePickBox(): void {
    this.pickBox?.widget.dispose();
    this.pickBox = null;
  }
  /** The picked line's or circle's value box is the top of its quick buttons' card (QuickActions.hold). */
  private joinQuick(): void {
    this.quick?.hold(this.pickBox?.widget ?? this.sizeDim ?? this.angleDim ?? null);
  }
  private refreshPickBox(): void {
    this.pickBoxNow();
    this.joinQuick();
  }
  private pickBoxNow(): void {
    const can = this.kind === "select" && this.phase === "draw" && !!this.plane && !this.selPts.length;
    if (this.selected.size || !can) (this.freshCircle = null), (this.freshSteps = null);
    if (this.freshSteps && this.freshStepBox()) return;
    const id = can ? (this.selected.size === 1 ? [...this.selected][0] : !this.selected.size ? this.freshCircle : null) : null;
    const l = id && !id.startsWith(LINKED) ? this.entities.find((e) => e.id === id) : null;
    // (The circle just drawn: its diameter the same way. A circle picked later has its own diameter box already.)
    if (id && id === this.freshCircle && l?.kind === "circle" && !dimOf(this.constraints, id, "diameter") && !dimOf(this.constraints, id, "radius") && l.radius > 1e-9) {
      if (this.pickBox?.id !== id) {
        this.closePickBox();
        const box: NonNullable<SketchTool["pickBox"]> = {
          id,
          typed: null,
          widget: new DimWidget(this.app.view, {
            value: 2 * l.radius,
            boxAt: "beyond",
            noLine: true,
            // (Ready to type: the number pad open on it, the value selected.)
            focus: true,
            selectAll: true,
            onInput: (v, text) => {
              if (v > 0) box.typed = { v, text };
            },
            onCommit: () => this.applyPickBox(),
          }),
        };
        this.pickBox = box;
      }
      const at = (q: Vec2) => sketchToWorld(this.plane!, q, 0.02).toArray() as Vec3;
      // Past its rim, to the right of it: its middle is where the arrows to move it are.
      this.pickBox.widget.set(at(l.center), at([l.center[0] + l.radius, l.center[1]]));
      if (!this.pickBox.typed) this.pickBox.widget.setValue(2 * l.radius);
      return;
    }
    if (!id || l?.kind !== "line" || dimOf(this.constraints, id, "length")) return this.closePickBox();
    const len = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
    if (len < 1e-9) return this.closePickBox();
    if (this.pickBox?.id !== id) {
      this.closePickBox();
      const box: NonNullable<SketchTool["pickBox"]> = {
        id,
        typed: null,
        widget: new DimWidget(this.app.view, {
          value: len,
          boxAt: "side",
          noLine: true,
          onInput: (v, text) => {
            if (v > 0) box.typed = { v, text };
          },
          onCommit: () => this.applyPickBox(),
        }),
      };
      this.pickBox = box;
    }
    const w = (q: Vec2) => sketchToWorld(this.plane!, q, 0.02).toArray() as Vec3;
    // Beside the line a quarter of the way along it: its middle is where the arrows to move it are.
    this.pickBox.widget.set(w(l.a), w([(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2]));
    if (!this.pickBox.typed) this.pickBox.widget.setValue(len);
  }
  /**
   * Where the size being asked runs, what it is now, and the curve and size it is kept as. (A rectangle drawn as
   * lines - Settings - is its sides: its width the first side's length, its height the second's.)
   */
  private freshStepAt(id: string, st: { prop: string; side?: number }): { id: string; prop: string; a: Vec2; b: Vec2; v: number } | null {
    const e = this.entities.find((x) => x.id === id);
    if (e?.kind === "rect") {
      const c = entityCorners(e);
      return st.prop === "w" ? { id, prop: "w", a: c[0], b: c[1], v: e.w } : { id, prop: "h", a: c[1], b: c[2], v: e.h };
    }
    if (e?.kind === "polygon" && st.prop === "radius") return { id, prop: "radius", a: e.center, b: entityCorners(e)[0], v: e.radius };
    if (!e && st.side !== undefined) {
      const l = this.entities.find((x) => (x as { was?: string }).was === `${id}:${st.side}`);
      if (l?.kind === "line") return { id: l.id, prop: "length", a: l.a, b: l.b, v: Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) };
    }
    return null;
  }
  /** The box of the size asked now (false: there's none to ask). */
  private freshStepBox(): boolean {
    const fs = this.freshSteps!;
    const st = fs.steps[fs.i];
    const at = st && this.freshStepAt(fs.id, st);
    if (!at) {
      this.freshSteps = null;
      return false;
    }
    const key = `${fs.id}#${fs.i}`;
    if (this.pickBox?.id !== key) {
      this.closePickBox();
      const box: NonNullable<SketchTool["pickBox"]> = {
        id: key,
        typed: null,
        widget: new DimWidget(this.app.view, {
          value: at.v,
          boxAt: "side",
          focus: true,
          selectAll: true,
          onInput: (v, text) => {
            if (v > 0) box.typed = { v, text };
          },
          onCommit: () => this.applyFreshStep(),
        }),
      };
      this.pickBox = box;
    }
    const w = (q: Vec2) => sketchToWorld(this.plane!, q, 0.02).toArray() as Vec3;
    this.pickBox.widget.set(w(at.a), w(at.b));
    if (!this.pickBox.typed) this.pickBox.widget.setValue(at.v);
    return true;
  }
  /** Enter in a fresh shape's size box: that size kept (a driving dimension), then the next one asked. */
  private applyFreshStep(): void {
    const fs = this.freshSteps;
    const b = this.pickBox;
    if (!fs || !b) return;
    const st = fs.steps[fs.i];
    const at = this.freshStepAt(fs.id, st);
    if (b.typed && at) {
      const { v, text } = b.typed;
      b.typed = null;
      const next = setDim(this.constraints, at.id, at.prop, v, isExpression(text) ? text.trim() : null);
      const res = sizeStrict(this.entities, next.filter((c) => this.constraints.includes(c)), next.filter((c) => !this.constraints.includes(c)), [at.id]);
      if (!res.ok) {
        this.refreshPickBox();
        return this.refused();
      }
      this.opLabel = st.label;
      this.commit(res.result.entities, res.constraints);
    }
    fs.i++;
    if (fs.i >= fs.steps.length) this.freshSteps = null;
    this.closePickBox();
    this.refreshPickBox();
  }
  private applyPickBox(): void {
    const b = this.pickBox;
    if (!b?.typed) return;
    const { v, text } = b.typed;
    b.typed = null;
    if (this.entities.find((e) => e.id === b.id)?.kind === "circle") {
      const next = setDim(this.constraints, b.id, "diameter", v, isExpression(text) ? text.trim() : null);
      const res = sizeStrict(this.entities, next.filter((c) => this.constraints.includes(c)), next.filter((c) => !this.constraints.includes(c)), [b.id]);
      if (!res.ok) {
        this.refreshPickBox();
        return this.refused();
      }
      this.opLabel = "Circle diameter";
      this.commit(res.result.entities, res.constraints);
      // (It has its size now: the box goes, the dimension on the sketch is there in its place.)
      this.freshCircle = null;
      this.refreshPickBox();
      return;
    }
    const base = this.constraints;
    const next = setDim(base, b.id, "length", v, isExpression(text) ? text.trim() : null);
    const added = next.filter((c) => !base.includes(c));
    // (As the Length field does it: the end joined to another line stays, and what the line has nothing to do with.)
    const from = this.lengthFromHeldEnd(b.id, v);
    const res = sizeStrict(from, next.filter((c) => base.includes(c)), added, [b.id]);
    if (!res.ok) {
      this.refreshPickBox();
      return this.refused();
    }
    this.opLabel = "Line length";
    this.commit(res.result.entities, res.constraints);
    // (It has its length now: the box goes, the dimension on the sketch is there in its place.)
    this.refreshPickBox();
  }

  private updatePanel(): void {
    this.renderMoveDialog();
    this.panelNow();
    this.joinQuick();
  }
  private panelNow(): void {
    this.refreshPickBox();
    this.refreshGapDims();
    const ui = this.app.ui;
    this.sizeDim?.dispose();
    this.sizeDim = null;
    this.angleDim?.dispose();
    this.angleDim = null;
    const items: PanelItem[] = [];
    const k = this.kind;
    this.liveKeys = [];
    const lockOf = new Map<PanelItem, string>();
    const lock = (key: string, label: string, kind: "length" | "angle" | "int" = "length", value?: number): PanelItem => {
      const it: PanelItem = {
      type: "number",
      label,
      // What it is with the pointer where it is now (it follows the pointer until typed).
      value: this.locks[key] ?? value ?? this.liveValue(key, this.lockedCursor()) ?? 0,
      kind,
      ...(this.locks[key] === undefined && value === undefined ? { follows: true } : {}),
        onInput: (v) => {
          this.locks[key] = v;
          // A polygon's size is one or the other: to a corner, or across the flats.
          if (key === "r") delete this.locks.af;
          if (key === "af") delete this.locks.r;
          this.refreshPreview();
        },
        onExpr: (text) => {
          if (text && isExpression(text)) this.lockExprs[key] ={ v: evaluate(text, kind === "angle" ? "angle" : "length") ?? NaN, text };
          else delete this.lockExprs[key];
        },
      };
      lockOf.set(it, key);
      return it;
    };
    const selCount = this.selected.size;
    const apply = (label: string, fn: () => void): PanelItem => ({ type: "button", label, icon: "check", onClick: fn, primary: true });
    // (Not where the first point is, typed X and Y: on a phone they crowded the line before the sizes that matter.)
    switch (k) {
      case "line":
        if (memory.line === "angle") items.push({ type: "number", label: "Angle", value: memory.conAngle, kind: "angle", onInput: (v) => ((memory.conAngle = v), this.updatePanel()) } as PanelItem);
        // With the numpad, the length is typed in the box by the line itself.
        // (Already in the box on the line: not repeated in the list beside it.)
        if (this.pts.length && !settings.value.numpad && !isTouchDevice) items.push({ ...lock("len", "Length"), inBox: true } as PanelItem);
        // A finger can't hover: after the first tap there's no line to type a
        // length on (and the next point is often off the screen) - so the card
        // takes the length and the direction (0° right, 90° up), Done places it.
        // (Only those two: the first point's X and Y, and how far across and up, made six values on a phone's line.)
        else if (this.pts.length && isTouchDevice) items.push(lock("len", "Length"), lock("ang", "Angle", "angle"));
        break;
      case "arc":
        // By its centre, on a phone: where the centre is, the radius and where
        // it starts, then where it ends (degrees, 0° right, round anticlockwise)
        // - a nacelle's lip round a centre at 257 snapped to 260.
        // (Every device: values can be typed while it's drawn, not only once it's made.)
        if (memory.arc === "center") {
          if (this.pts.length === 1) items.push(lock("r", "Radius"), lock("a0", "Start angle", "angle"));
          else if (this.pts.length === 2) items.push(lock("a1", "End angle", "angle"));
        } else if (this.pts.length === 1) items.push(lock("len", "Length"), lock("ang", "Angle", "angle"));
        else if (this.pts.length === 2 && memory.arc !== "conic") items.push(lock("r", "Radius"));
        // A conic: how full it is, any time while it is drawn.
        if (memory.arc === "conic") items.push({ type: "number", label: "Rho", value: memory.rho, kind: "number", min: 0.01, onInput: (v) => ((memory.rho = Math.max(0.01, Math.min(0.99, v))), this.refreshPreview()) });
        break;
      case "rect":
        if (this.pts.length === 1 && memory.rect !== "3pt") items.push(lock("w", "Width"), lock("h", "Height"));
        else if (this.pts.length === 1) items.push(lock("len", "Width"), lock("ang", "Angle", "angle"));
        else if (this.pts.length === 2 && memory.rect === "3pt") items.push(lock("h", "Height"));
        break;
      case "circle":
        if (memory.circle === "tan2") items.push({ type: "number", label: "Radius", value: memory.tanR, kind: "length", min: 0, onInput: (v) => ((memory.tanR = Math.max(1e-6, v)), this.updatePanel()) } as PanelItem);
        if (this.pts.length === 1 && memory.circle !== "3pt") items.push(lock("r", "Diameter"));
        else if (this.pts.length === 1) items.push(lock("len", "Length"), lock("ang", "Angle", "angle"));
        break;
      case "polygon":
        items.push({ type: "number", label: "Sides", value: memory.sides, kind: "int", min: 3, onInput: (v) => ((memory.sides = Math.max(3, Math.min(64, v))), this.refreshPreview(), this.updateMenu()) });
        // (Its Radius only: Across flats beside it was a second size for the same thing.)
        if (this.pts.length === 1) items.push(lock("r", memory.polygon === "edge" ? "Side" : memory.polygon === "circumscribed" ? "To a side" : "Radius"));
        // Drawn as lines (Settings: Rectangles and polygons as lines): kept regular - its sides Equal, its corners on a
        // construction circle - or free, each corner dragged alone (off: as before).
        if (settings.value.shapesAsLines) items.push({ type: "toggle", label: "Keep regular", icon: "polygon", value: memory.polygonRegular, onChange: (v) => ((memory.polygonRegular = v), keepRegularStore(v), this.updatePanel()) });
        break;
      case "spline":
        // The point just placed, typed exactly (no grid gets every point).
        if (isTouchDevice && this.pts.length)
          items.push(
            ...([0, 1] as const).map((i) => ({
              type: "number" as const,
              label: i ? "Y" : "X",
              value: Math.round(this.pts[this.pts.length - 1][i] * 100) / 100,
              kind: "length" as const,
              onInput: (v: number) => {
                const q = this.pts[this.pts.length - 1];
                this.pts[this.pts.length - 1] = i ? [q[0], v] : [v, q[1]];
                this.refreshPreview();
              },
            })),
          );
        break;
      case "ellipse":
        if (this.pts.length === 1) items.push(lock("rx", "Length"));
        if (this.pts.length === 2) items.push(lock("ry", "Width"));
        break;
      case "text":
        if (this.pts.length === 1) {
          const open = this.textEdit;
          ui.showPanel({
            title: open ? "Edit text" : "Text",
            items: [
              // Where the tapped point is (typed, it moves the text exactly) and
              // how the text sits on it: numbers along a ruler are centred on their tick.
              // (X and Y in its window only: on the bottom line they stood before the things that are set more often.)
              { type: "number", label: "X", value: Math.round(this.pts[0][0] * 100) / 100, kind: "length", aside: true, onInput: (v) => ((this.pts[0] = [v, this.pts[0][1]]), this.refreshPreview()) },
              { type: "number", label: "Y", value: Math.round(this.pts[0][1] * 100) / 100, kind: "length", aside: true, onInput: (v) => ((this.pts[0] = [this.pts[0][0], v]), this.refreshPreview()) },
              { type: "choice", label: "Align", options: [{ id: "left", label: "Left" }, { id: "center", label: "Centre" }, { id: "right", label: "Right" }], value: memory.textAlign, onChange: (id) => ((memory.textAlign = id as TextAlign), this.refreshPreview()) },
              { type: "number", label: "Size", value: memory.textSize, kind: "length", min: 0.001, onInput: (v) => ((memory.textSize = v), open || storeTextSize(v), this.refreshPreview()) },
              // Turned about the tapped point (anticlockwise).
              { type: "number", label: "Angle", value: this.textAngle, kind: "angle", onInput: (v) => ((this.textAngle = v), this.refreshPreview()) },
              // The font: the bundled ones and any imported.
              { type: "choice", label: "Font", list: true, options: FONTS.map((f) => ({ id: f.id, label: f.name })), value: memory.textFont, onChange: (id) => ((memory.textFont = id), this.refreshPreview()) },
              { type: "button", label: "Import font…", icon: "insert", onClick: () => void this.importFontFile() },
              { type: "number", label: "Letter spacing", value: memory.textSpacing, kind: "length", onInput: (v) => ((memory.textSpacing = v), this.refreshPreview()) },
              ...(this.textPath
                ? ([
                    { type: "choice", label: "Side of the curve", options: [{ id: "on", label: "On the curve" }, { id: "under", label: "Under the curve" }], value: memory.textUnder ? "under" : "on", onChange: (id: string) => ((memory.textUnder = id === "under"), this.refreshPreview()) },
                    { type: "number", label: "Gap from the curve", value: memory.textGap, kind: "length", onInput: (v: number) => ((memory.textGap = v), this.refreshPreview()) },
                    { type: "number", label: "Moved along it", value: memory.textShift, kind: "length", onInput: (v: number) => ((memory.textShift = v), this.refreshPreview()) },
                  ] as PanelItem[])
                : []),
              // Along a curve: the next tap picks the curve it runs on (again: back to a straight line).
              this.textPath
                ? { type: "button", label: "Straight again", icon: "text", onClick: () => ((this.textPath = null), this.refreshPreview(), this.updatePanel()) }
                : { type: "button", label: "Along a curve…", icon: "spline", onClick: () => ((this.textPickPath = true), this.setHint("Tap the curve the text should run along.")) },
              ...(open ? [{ type: "button" as const, label: "Delete", icon: "trash" as const, onClick: () => this.deleteOpenText() }] : []),
            ],
            onDone: () => this.doneTool(),
            onCancel: () => this.setKind(open ? "select" : "text"),
          });
          this.addTextInput();
          this.setHint(open ? "Change the text, its size, font or angle, then tap Done. X and Y place it; closed, it can be dragged." : "Type the text on the line at the bottom, then tap Done.");
          return;
        }
        break;
      case "fillet":
        // (Typed here while a corner is being sized: that corner takes it - it
        // only set the next one's, and the corner kept its tenth of a side.)
        items.push({
          type: "number",
          label: memory.corner === "chamfer" ? "Distance" : memory.corner === "dogbone" ? "Cutter radius" : "Radius",
          value: memory.fillet,
          kind: "length",
          min: 0.0001,
          onInput: (v) => {
            memory.fillet = v;
            this.filletTyped = true;
            if (!this.filletEdit) return;
            this.filletEdit.widget.setValue(v);
            this.applyFillet(v);
          },
        });
        break;
      case "fill": {
        // The pattern, then its sizes: shares of the shape filled, in hundredths (see SketchFill.rel). Each change is
        // put in at once on the shape tapped - nothing to apply.
        const kind = FILL_KINDS.find((k) => k.id === fillMemory.kind) ?? FILL_KINDS[0];
        // (Its own name: "Pattern" is the copies' pattern - Szyk - in Polish, not the fill's - Wzór.)
        items.push({ type: "choice", label: "Fill pattern", options: FILL_KINDS.map((k) => ({ id: k.id, label: k.label })), value: fillMemory.kind, onChange: (k) => ((fillMemory.kind = k as SketchFill["kind"]), this.fillChanged()) });
        items.push({ type: "number", label: kind.lines ? "Spacing %" : "Gap %", value: fillMemory.spacing, kind: "number", min: 0.01, onInput: (v) => ((fillMemory.spacing = v), this.fillChanged()) });
        if (kind.sized) items.push({ type: "number", label: kind.lines ? (kind.id === "zigzag" ? "Tooth %" : "Wave %") : "Size %", value: fillMemory.size, kind: "number", min: 0.01, onInput: (v) => ((fillMemory.size = v), this.fillChanged()) });
        items.push({ type: "number", label: "Angle", value: fillMemory.angle, kind: "angle", onInput: (v) => ((fillMemory.angle = v), this.fillChanged()) });
        if (this.fillAt && this.sketch?.fills?.some((f) => f.id === this.fillId)) items.push({ type: "button", label: "Remove pattern", icon: "trash", onClick: () => this.applyFill(true) });
        break;
      }
      case "bodyDraw": {
        // A line waiting for the next tap: closed back to its start, or left as it is (the next tap starts another).
        // (Three points at least - from the second straight back to the first is the same way back, round nothing.)
        const bd = this.bd;
        if (bd && bd.pts.length >= 3) {
          items.push({ type: "button", label: "Close", icon: "circle", onClick: () => this.closeBodyLine() });
          items.push({ type: "button", label: "New line", icon: "line", onClick: () => (this.endBodyLine(), this.updatePanel()) });
        }
        break;
      }
      case "offset":
        // Edge: just the tapped curve. Chain: the whole connected outline, kept closed.
        items.push({ type: "choice", options: [{ id: "edge", label: "Edge" }, { id: "chain", label: "Chain" }], value: memory.offsetMode, onChange: (m) => {
          memory.offsetMode = m as "edge" | "chain";
          this.edit.offsetMore = undefined;
          // (A body's edge was tapped: Chain is the whole outline of its face, brought in now.)
          if (this.edit.offsetEdge && m === "chain") return this.offsetFromEdge(this.edit.offsetEdge, this.edit.offsetAt);
          if (this.edit.offsetEdge) this.lightEdges(this.edit.offsetEdge);
          // (Of the face's own outline: still inside it - one edge and the whole loop count their sides differently.)
          if (this.edit.offsetOf?.startsWith("bnd-")) (memory.offset = this.inward(Math.abs(memory.offset))), this.lightEdges(this.outlineEdge);
          this.updatePanel();
          this.refreshPreview();
        } });
        if (this.edit.offsetOf) {
          items.push({ type: "number", label: "Distance", value: memory.offset, kind: "length", onInput: (v) => ((memory.offset = v), this.refreshPreview()) });
          items.push({ type: "button", label: "Flip", icon: "flip", onClick: () => ((memory.offset = -memory.offset), this.updatePanel(), this.refreshPreview()) });
          items.push(apply("Apply", () => this.applyOffset()));
        }
        break;
      case "move": {
        const { moveFrom: mf, moveTo: mt } = this.edit;
        const at = (q: Vec2) => `${trimNum(q[0])}, ${trimNum(q[1])}`;
        items.push(
          // Point to point (as Fusion's Move): which point of the curves is taken, and where it goes.
          { type: "slot", label: "From point", value: mf ? at(mf) : "Tap a point", active: this.edit.picking === "moveFrom", filled: !!mf, onClick: () => this.pickMovePoint("moveFrom") },
          { type: "slot", label: "To point", value: mt ? at(mt) : "Tap a point", active: this.edit.picking === "moveTo", filled: !!mt, onClick: () => this.pickMovePoint(mf ? "moveTo" : "moveFrom") },
        );
        items.push(
          // Exact moves (dragging is all a finger can do otherwise).
          // (Counted, as the window's, from where the curves were picked: see moveDone.)
          { type: "number", label: "ΔX", value: this.moveTotals().dx, kind: "length", onInput: (v) => ((this.edit.dx = v - this.movedSoFar().d[0]), this.refreshPreview()) },
          { type: "number", label: "ΔY", value: this.moveTotals().dy, kind: "length", onInput: (v) => ((this.edit.dy = v - this.movedSoFar().d[1]), this.refreshPreview()) },
          { type: "number", label: "Rotate", value: this.moveTotals().rot, kind: "angle", onInput: (v) => ((this.edit.moveRot = v - this.movedSoFar().ang), this.refreshPreview()) },
          { type: "toggle", label: "Copy", value: this.edit.copy, onChange: (v) => ((this.edit.copy = v), this.updatePanel()) },
          apply(`Apply (${selCount})`, () => this.applyTransform()),
        );
        break;
      }
      case "scale": {
        // By reference: two points, then the distance they should be apart.
        const { refA: ra, refB: rb } = this.edit;
        const d0 = this.refDistance();
        const at = items.length;
        this.refIndex = { factor: at, distance: d0 ? at + 3 : -1 };
        items.push(
          { type: "number", label: "Factor", value: this.edit.factor, kind: "number", min: 0.0001, onInput: (v) => ((this.edit.factor = v), this.refreshPreview(), this.refreshRefDim()) },
          { type: "slot", label: "Reference: stays put", value: ra ? `${trimNum(ra[0])}, ${trimNum(ra[1])}` : "Tap a point", active: this.edit.picking === "refA", filled: !!ra, onClick: () => ((this.edit.picking = "refA"), this.updatePanel()) },
          { type: "slot", label: "Second point", value: rb ? `${trimNum(rb[0])}, ${trimNum(rb[1])}` : "Tap a point", active: this.edit.picking === "refB", filled: !!rb, onClick: () => ((this.edit.picking = ra ? "refB" : "refA"), this.updatePanel()) },
          ...(d0 ? [{ type: "number", label: "Distance", value: d0 * this.edit.factor, kind: "length", min: 0.0001, onInput: (v: number) => this.setRefDistance(v) } as PanelItem] : []),
          { type: "toggle", label: "Copy", value: this.edit.copy, onChange: (v) => ((this.edit.copy = v), this.updatePanel()) },
          apply(`Apply (${selCount})`, () => this.applyTransform()),
        );
        this.refreshRefDim();
        break;
      }
      case "patternLinear": {
        // Count, spacing and the direction it runs (the arrows show it; drag one to set both).
        const spacing = Math.hypot(this.edit.dx, this.edit.dy);
        const dirDeg = spacing > 1e-12 ? (Math.atan2(this.edit.dy, this.edit.dx) * 180) / Math.PI : 0;
        const setPolar = (sp: number, deg: number) => {
          const a = (deg * Math.PI) / 180;
          this.edit.dx = Math.cos(a) * sp;
          this.edit.dy = Math.sin(a) * sp;
          this.refreshPreview();
        };
        // (Where Count is among the panel's numbers: Spacing and Total after it are told each other's new value.)
        const at = items.filter((it) => it.type === "number").length;
        const nowDeg = () => (Math.hypot(this.edit.dx, this.edit.dy) > 1e-12 ? (Math.atan2(this.edit.dy, this.edit.dx) * 180) / Math.PI : (this.patDirDeg ?? dirDeg));
        const tell = () => {
          const sp = Math.hypot(this.edit.dx, this.edit.dy);
          const vals: number[] = [];
          vals[at + 1] = sp;
          vals[at + 2] = sp * (this.edit.count - 1);
          this.app.ui.updatePanelValues(vals);
        };
        // From the first copy to the last: the spacing shares it out (kept while the count changes).
        const total = (v: number) => {
          if (!(Math.abs(v) > 1e-9)) return;
          this.patTotal = v;
          setPolar(v / Math.max(1, this.edit.count - 1), nowDeg());
          tell();
        };
        items.push(
          { type: "number", label: "Count", value: this.edit.count, kind: "int", min: 2, expr: this.edit.countExpr, onExpr: (e) => (this.edit.countExpr = e ?? undefined), onInput: (v) => ((this.edit.count = this.patCount(v)), this.patTotal ? total(this.patTotal) : (this.refreshPreview(), tell())) },
          // Each from the values as they are now (not as when the panel opened:
          // a spacing typed after the direction used to put the old direction back).
          { type: "number", label: "Spacing", value: spacing, kind: "length", onInput: (v) => ((this.patTotal = 0), setPolar(v, nowDeg()), tell()) },
          { type: "number", label: "Total", value: spacing * (this.edit.count - 1), kind: "length", onInput: total },
          { type: "number", label: "Direction", value: dirDeg, kind: "angle", onInput: (v) => ((this.patDirDeg = v), setPolar(Math.hypot(this.edit.dx, this.edit.dy), v)) },
          apply(`Apply (${selCount})`, () => this.applyTransform()),
        );
        break;
      }
      case "patternCircular":
      case "rotate":
        items.push(
          { type: "slot", label: k === "rotate" ? "Turn around" : "Center", value: this.edit.pivot ? `${trimNum(this.edit.pivot[0])}, ${trimNum(this.edit.pivot[1])}` : k === "patternCircular" ? "Tap the centre" : "Tap a point", active: this.edit.picking === "pivot" || this.wantsCentre, filled: !!this.edit.pivot, onClick: () => ((this.edit.picking = "pivot"), this.updatePanel()) },
          ...(k === "patternCircular" ? [{ type: "number", label: "Count", value: this.edit.count, kind: "int", min: 2, expr: this.edit.countExpr, onExpr: (e: string | null) => (this.edit.countExpr = e ?? undefined), onInput: (v: number) => ((this.edit.count = this.patCount(v)), this.refreshPreview()) } as PanelItem] : []),
          k === "patternCircular"
            ? { type: "number", label: "Angle", value: this.edit.patAngle, kind: "angle", onInput: (v) => ((this.edit.patAngle = v), this.refreshPreview()) }
            : { type: "number", label: "Angle", value: this.edit.angle, kind: "angle", onInput: (v) => ((this.edit.angle = v), this.refreshPreview()) },
          ...(k === "rotate" ? [{ type: "toggle", label: "Copy", value: this.edit.copy, onChange: (v: boolean) => ((this.edit.copy = v), this.updatePanel()) } as PanelItem] : []),
          apply(`Apply (${selCount})`, () => this.applyTransform()),
        );
        break;
      case "mirror":
        items.push(
          { type: "slot", label: "Mirror line", value: this.edit.mirrorLine ? "Line" : "Tap a line or axis", active: this.edit.picking === "mirror", filled: !!this.edit.mirrorLine, onClick: () => ((this.edit.picking = "mirror"), (this.edit.mirrorFrom = undefined), this.updatePanel()) },
          // No line to mirror over yet: drawn here, with two taps (each snaps as a drawn point does). It is the
          // mirror's own line, not a curve of the sketch.
          {
            type: "slot",
            label: "Draw mirror line",
            value: this.edit.picking === "mirrorDraw" ? (this.edit.mirrorFrom ? "Tap its end" : "Tap its start") : "Two taps",
            active: this.edit.picking === "mirrorDraw",
            filled: false,
            onClick: () => {
              this.edit.picking = "mirrorDraw";
              this.edit.mirrorFrom = undefined;
              this.edit.mirrorLine = undefined;
              this.updatePanel();
              this.refreshPreview();
              this.setHint("Tap where the mirror line starts, then where it ends. Each tap snaps to the grid and to points.");
            },
          },
          { type: "toggle", label: "Copy", value: this.edit.mirrorCopy, onChange: (v) => ((this.edit.mirrorCopy = v), this.updatePanel()) },
          apply(`Apply (${selCount})`, () => this.applyTransform()),
        );
        break;
      case "select":
        if (selCount === 1) return this.showSizePanel();
        // Points only: what can be done with them - join, lock, a distance...
        if (selCount === 0 && this.selPts.length) {
          // One point: where it is, typed (with a variable it follows it - a
          // handle's centre at "Ws/2 - S/2"). Typed, it's locked there.
          const pr = this.selPts[0];
          const owner = this.entities.find((x) => x.id === pr.e);
          const at = this.selPts.length === 1 && owner ? pointOf(owner, pr.p) : null;
          const held = this.heldAt(pr);
          let typed: string | null = null;
          const xy: PanelItem[] = at
            ? ([0, 1] as const).map((i) => ({
                type: "number" as const,
                label: i ? "Y" : "X",
                value: Math.round((held?.at ?? at)[i] * 1e6) / 1e6,
                kind: "length" as const,
                expr: held?.atExpr?.[i] ?? undefined,
                onExpr: (x: string) => (typed = x),
                onInput: (v: number) => {
                  const t = typed && isExpression(typed) ? typed : null;
                  typed = null;
                  this.placePoint(pr, i, v, t);
                },
              }))
            : [];
          // A spline's point: how far off the plane it is, typed (the gimbal's third arrow drags it).
          const lift = this.liftable();
          const height: PanelItem[] =
            lift?.length === 1
              ? [{ type: "number", label: "Height", value: lift[0].z0, kind: "length", onInput: (v: number) => (this.liftPoints([{ ...lift[0], z0: 0 }], v, true), this.refreshGimbal(), this.updatePanel()) }]
              : lift
                ? [{ type: "button", label: "Flat on the plane", icon: "plane", onClick: () => (this.liftPoints(lift.map((q) => ({ ...q, z0: 0 })), 0, true), this.refreshGimbal(), this.updatePanel()) }]
                : [];
          // A spline's point with a direction handle: the handle's angle and length typed (it keeps them as the point
          // moves - the handle is held from its point).
          const hi = this.selPts.length === 1 && owner?.kind === "spline" && owner.mode === "fit" && /^k\d+$/.test(pr.p) ? Number(pr.p.slice(1)) : -1;
          const hv = hi >= 0 && owner?.kind === "spline" ? owner.handles?.[hi] : null;
          const handle: PanelItem[] = hv
            ? [
                { type: "number", label: "Handle angle", value: Math.round(((Math.atan2(hv[1], hv[0]) * 180) / Math.PI) * 100) / 100 + 0, kind: "angle", onInput: (v: number) => this.setHandle(owner!.id, hi, v, null) },
                { type: "number", label: "Handle length", value: Math.round(Math.hypot(hv[0], hv[1]) * 1e4) / 1e4, kind: "length", min: 0.001, onInput: (v: number) => this.setHandle(owner!.id, hi, null, v) },
              ]
            : [];
          return ui.showPanel({
            title: this.selPts.length === 1 ? (lift ? "Spline point" : "Point") : `${this.selPts.length} points`,
            items: [...xy, ...height, ...handle, ...this.constraintChips()],
            onDone: () => this.clearSelection(),
          });
        }
        if (selCount > 1) {
          // Two lines: the angle of the second picked against the first.
          const [l1, l2] = this.pickedCurves().sort((a, b) => Number(b.id.startsWith(LINKED)) - Number(a.id.startsWith(LINKED)));
          const edges = [...this.selected].filter((id) => this.edgePicks.has(id)).length;
          let typed: string | null = null;
          const had = l1 && l2 ? this.constraints.find((c) => c.type === "dim" && c.prop === "angle" && c.curves?.length === 2 && c.curves.includes(l1.id) && c.curves.includes(l2.id))?.expr : undefined;
          const angle: PanelItem[] =
            selCount === 2 && l1?.kind === "line" && l2?.kind === "line"
              ? [{ type: "number", label: "Angle", value: this.angleBetween(l1.id, l2.id), kind: "angle", expr: had, onExpr: (x) => (typed = x), onInput: (v) => this.setLinesAngle(l1.id, l2.id, v, typed && isExpression(typed) ? typed : undefined) }]
              : [];
          if (selCount === 2 && l1?.kind === "line" && l2?.kind === "line") this.showAngleBox(l1, l2);
          return ui.showPanel({
            title: edges ? `${selCount} picked` : `${selCount} curves`,
            items: [
              ...angle,
              ...this.constraintChips(),
              { type: "button", label: "Construction", icon: "construction", onClick: () => this.toggleConstruction() },
              ...this.blockItems(),
              ...this.projectItems(),
              { type: "button", label: "Delete", icon: "trash", onClick: () => this.deleteSelected() },
            ],
          });
        }
        break;
    }
    // A shape being drawn with a size typed in the card: Enter (or Done) puts it
    // there - typing Width 100, Height 150 and pressing Enter did nothing; it
    // still waited for a second tap, which on a phone lands wherever the finger is.
    const typed = this.pts.length > 0 && ["rect", "circle", "polygon", "ellipse", "line", "arc"].includes(k);
    // Phones: no card over the drawing while a shape is drawn - its values
    // (Length, Angle, Radius…) wait behind a small
    // Values chip, and the finished curve's card shows when it's tapped in
    // Select. A spline keeps its Done beside the chip.
    if (!this.pts.length) this.valuesOpen = false;
    else if (!this.valuesOpen && (typed || k === "spline") && items.length && screenClass() === "phone") {
      this.liveKeys = [];
      ui.showPanel({
        title: titleOf(k),
        items: [{ type: "button", label: "Values", icon: "numpad", onClick: () => ((this.valuesOpen = true), this.updatePanel(), this.refreshPreview()) }],
        onDone: () => this.doneTool(),
      });
      return;
    }
    // The size fields follow the pointer (refreshPreview) until one is typed.
    this.liveKeys = items.filter((it) => it.type === "number").map((it) => lockOf.get(it) ?? null);
    this.liveLabels = new Map();
    for (const it of items) {
      const key = it.type === "number" ? lockOf.get(it) : undefined;
      if (key && it.type === "number") this.liveLabels.set(key, { label: it.label, angle: it.kind === "angle" });
    }
    // A tool that is on (not Select): the tick does what it has set up and puts it down, Cancel drops what is under
    // way. (There with nothing to set too, while something is under way: a spline's points drawn with a mouse had no
    // tick of their own, and the line's tick threw them away.)
    const pending = k !== "select" && this.pendingWork();
    ui.showPanel(items.length || pending ? { title: k === "fillet" && memory.corner === "chamfer" ? "Chamfer" : k === "fillet" && memory.corner === "dogbone" ? "Dog-bone" : titleOf(k), items, onCancel: pending ? () => this.dropWork() : undefined, onDone: k !== "select" ? () => this.doneTool() : undefined } : null);
  }

  /** Has the tool that is on something under way: a point placed, a curve picked for it, values set and not applied? */
  private pendingWork(): boolean {
    const e = this.edit;
    if (this.pts.length || this.filletEdit) return true;
    if (e.offsetOf || e.extendFrom || e.alignFrom || e.filletFrom) return true;
    // Curves picked for a move, a turn, a mirror or a pattern, with something set for it.
    return this.isSelectionTool() && this.selected.size > 0 && (this.transformPending() || !!e.pivot);
  }

  /** Cancel while a tool is on: what it has under way is dropped. (Curves picked for a pattern or a move: the tool is put down, they stay picked.) */
  private dropWork(): void {
    if (this.isSelectionTool()) return this.setKind("select");
    this.resetDrawing();
    this.refreshPreview();
  }

  /**
   * The tick while a tool is on. What the tool has set up is done - a typed size put in, a spline made of its
   * points, the text set down, an offset or a pattern applied - and the tool is put down, so Draw, Modify,
   * Transform and Delete are on the line again. (Enter does the first half and leaves the tool on, for the next.)
   */
  private doneTool(): void {
    const k = this.kind;
    if (k === "bodyDraw") return this.setKind("select");
    if (k === "text") {
      if (!this.pts.length || !this.text.trim()) return this.setKind("select");
      return void this.commitText().then(() => this.kind === "text" && this.setKind("select"));
    }
    if (k === "spline") {
      if (this.pts.length >= 2) this.finishSpline(false);
      return this.setKind("select");
    }
    if (k === "line" || k === "rect" || k === "circle" || k === "arc" || k === "polygon" || k === "ellipse") {
      // A size typed for the shape (or being typed, its values open on a phone): put in. The shape is made; a
      // line carries on from there.
      if (this.pts.length && (Object.keys(this.locks).length || this.valuesOpen || document.querySelector("input.invalid"))) return this.finishTyped();
      return this.setKind("select");
    }
    if (k === "offset" && this.edit.offsetOf) {
      this.applyOffset();
      // (It could not be made: said, and still there to change.)
      if (this.edit.offsetOf) return;
    } else if (this.isSelectionTool() && this.selected.size && this.transformPending()) this.applyTransform();
    this.setKind("select");
  }

  /** Pick a .ttf / .otf / .woff file and use it for the text. */
  private async importFontFile(): Promise<void> {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = acceptFor(".ttf,.otf,.woff,font/ttf,font/otf,font/woff");
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        memory.textFont = await importFont(file);
        this.app.ui.toast(`Font “${FONTS.find((f) => f.id === memory.textFont)?.name}” added`);
        this.updatePanel();
        this.refreshPreview();
      } catch {
        this.app.ui.toast("That font file can't be read (use .ttf, .otf or .woff)", "error");
      }
    };
    input.click();
  }

  private addTextInput(): void {
    const panel = document.getElementById("panel")!;
    const input = textField("text-input");
    // A finger: the last text shows as the placeholder (Enter keeps it) and
    // typing starts afresh - selected to type over, it brought up the phone's
    // Cut / Copy bar.
    // (A text open again: its words, to change.)
    if (this.textEdit || matchMedia("(pointer: fine)").matches) input.value = this.text;
    else input.placeholder = this.text;
    input.addEventListener("input", () => ((this.text = input.value), this.refreshPreview()));
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") this.commitText();
      if (e.key === "Escape") this.setKind(this.textEdit ? "select" : "text");
      e.stopPropagation();
    });
    panel.querySelector(".panel-fields")?.prepend(input);
    // Focus now, inside the tap: a phone only opens its keyboard for a focus
    // made during the tap, and keys typed straight away must land here.
    this.textTyped = !!this.textEdit;
    input.focus();
    if (this.textEdit) caretToEnd(input);
    else selectAll(input);
    input.addEventListener("input", () => (this.textTyped = true), { once: true });
  }
  /** Something was typed into the text box since it opened (else the last text is still there, selected). */
  private textTyped = false;

  // -------------------------------------------------------------- pointer

  /** Where the pointer was lately, a shape under way (see hover: the way it keeps, off to the card). */
  private wayTrail: { t: number; c: NonNullable<SketchTool["cursor"]> }[] = [];

  hover(p: ToolPointer | null): void {
    if (p) (this.pen = p.type === "pen"), (this.lastPointer = p.type);
    // (3D Sketch: on the body's faces, not the plane - no snap dot on the plane.)
    if (this.kind === "bodyDraw" && this.phase === "draw") {
      if (this.cursor) ((this.cursor = null), this.refreshPreview());
      // The way the next tap would add, shown from the last point to the pointer - and an end of a line drawn before,
      // lit, with the pointer on it (a tap starts there, or joins it).
      this.previewBodyWay(p);
      return;
    }
    // Where the pointer is: what is typed, and the sizes of the shape being drawn, show by it. (Only a drag said
    // where: a size typed with the mouse just moved showed in the top left corner of the page.)
    if (p) this.typing.track(p);
    this.tagAt = p && p.type !== "touch" ? { x: p.x, y: p.y } : this.tagAt;
    if (this.offsetGrip) {
      const over = !!p && this.offsetGrip.arrows.some((h) => h.hit(p));
      this.offsetGrip.arrows.forEach((h) => h.setHot(over));
      if (over) return this.app.setHover(null);
    }
    if (p && this.phase === "plane") {
      // Show which plane / face / sketch a tap would pick.
      const hit = this.app.view.pick(p.x, p.y, { edges: false, vertices: false, planes: true, planesFirst: true, profiles: true, edgeTolPx: 0 });
      const ok = hit && (hit.kind === "plane" || hit.kind === "profile" || (hit.kind === "face" && !!this.app.view.body(hit.body)?.faces[hit.face]?.plane));
      this.app.setHover(ok ? hitToSel(hit) : null);
      return;
    }
    // The pointer left the view: its snap hint ("Aligned", "Midpoint"...) goes
    // with it - it stayed up, stuck where the pointer last was.
    if (!p && this.phase === "draw") this.app.ui.clearPointerLabel();
    if (!p && this.fillHot) ((this.fillHot = null), this.refreshPreview());
    // Off to the bottom bar's card, a shape under way: it keeps the way it pointed where the pointer rested - not
    // the way of the last move on the view, which went down past the first point on the way to the card.
    if (!p && this.phase === "draw" && !this.dragging && this.pts.length && this.wayTrail.length && ["rect", "circle", "ellipse", "polygon", "line", "slot", "arc"].includes(this.kind)) {
      const t = this.wayTrail;
      let k = t.length - 1;
      // (Stood still at the last place till it left: that place.)
      if (performance.now() - t[k].t <= 150) for (let i = t.length - 2; i >= 0; i--) {
        k = i;
        // (Where it stood still a moment, or as it was a third of a second before it left.)
        if (t[i + 1].t - t[i].t > 150 || t[t.length - 1].t - t[i].t > 350) break;
      }
      this.cursor = t[k].c;
      this.wayTrail = [];
      this.refreshPreview();
    }
    if (p && !this.pts.length) this.wayTrail = [];
    if (!p || this.phase !== "draw" || this.dragging || this.sdrag) return;
    // Drawing: the plain arrow, whatever Select's arrows left (a hand).
    if (this.kind !== "select" && this.app.view.canvas.style.cursor) this.app.view.canvas.style.cursor = "";
    if (this.kind === "patternLinear" && this.patGimbal) {
      const k = this.patArrowAt(p);
      this.lightPatArrow(k ?? (this.patDrag ? this.patDrag.axis : null));
      if (k !== null) return this.app.setHover(null);
    }
    if (this.kind === "select") {
      const onArrow = !!this.regionArrow?.handle.hit(p);
      this.regionArrow?.handle.setHot(onArrow);
      this.app.view.canvas.style.cursor = onArrow ? "grab" : "";
      if (onArrow) return this.app.setHover(null);
      const g = this.gimbal?.hit(p) ?? null;
      this.gimbal?.setHot(g);
      if (g) return this.app.setHover(null);
      const hit = this.app.view.pick(p.x, p.y, { curves: this.sketchId ?? true, profiles: false, bodies: false, planes: false, axes: false, images: false, edgeTolPx: p.tol });
      if (hit?.kind === "point" && hit.sketch === this.sketchId) this.app.setHover({ kind: "point", sketch: hit.sketch, entity: hit.entity, p: hit.p });
      else if (hit?.kind === "curve" && hit.sketch === this.sketchId) this.app.setHover({ kind: "curve", sketch: hit.sketch, entity: hit.entity });
      else {
        // Right on an edge of a body: it lights up - a tap picks it, to size or tie the sketch to (tapEdge).
        const edge = this.sketchId && this.edgesPickable ? this.app.view.pick(p.x, p.y, { curves: false, profiles: false, planes: false, axes: false, images: false, vertices: false, edgeTolPx: this.edgeReach(p) }) : null;
        if (edge?.kind === "edge") return this.app.setHover({ kind: "edge", body: edge.body, edge: edge.edge });
        // Inside a closed shape: the shape lights up - a tap picks it (tapRegion), with its arrow.
        const shape = this.sketchId ? this.app.view.pick(p.x, p.y, { curves: false, profiles: true, bodies: false, planes: false, axes: false, images: false, edges: false, vertices: false, edgeTolPx: 0 }) : null;
        this.app.setHover(shape?.kind === "profile" && shape.sketch === this.sketchId ? hitToSel(shape) : null);
      }
      return;
    }
    if (["trim", "delete", "extend", "offset", "split", "break", "join", "dimension", "fillet", "align"].includes(this.kind) || this.isSelectionTool()) {
      const hit = this.app.view.pick(p.x, p.y, { curves: this.sketchId ?? true, profiles: false, bodies: false, planes: false, axes: false, edgeTolPx: p.tol });
      const onCurve = hit?.kind === "curve" && hit.sketch === this.sketchId;
      this.app.setHover(onCurve ? { kind: "curve", sketch: hit.sketch, entity: hit.entity } : null);
      // Offset Edge takes an edge of a body too: it lights up under the pointer, as a curve of the sketch does.
      if (this.kind === "offset" && !onCurve) {
        const edge = this.app.view.pick(p.x, p.y, { profiles: false, planes: false, axes: false, curves: false, edgeTolPx: p.tol });
        if (edge?.kind === "edge") this.app.setHover({ kind: "edge", body: edge.body, edge: edge.edge });
      }
      // Second pick of Extend/Fillet: show the result as dashed lines before tapping.
      this.previewJoin(onCurve ? this.curveAt(p) : null);
      if (!this.edit.picking && !this.wantsCentre) return;
      // Waiting for the centre: where the tap would land (snapped), not a curve to pick.
      if (this.wantsCentre) this.app.setHover(null);
    }
    if (this.kind === "project") {
      const hit = this.app.view.pick(p.x, p.y, { profiles: false, planes: false, axes: false, edgeTolPx: p.tol });
      this.app.setHover(
        hit?.kind === "edge" ? { kind: "edge", body: hit.body, edge: hit.edge } : hit?.kind === "curve" ? { kind: "curve", sketch: hit.sketch, entity: hit.entity } : null,
      );
      return;
    }
    if (this.kind === "fill") {
      // Fill Pattern: the closed shape under the pointer lights up - that is what a tap fills. (No snap dot: no
      // point is placed, and the dot said one would be.)
      this.cursor = null;
      const uv = this.uvAt(p);
      const hot = uv ? this.fillRegionAt(uv) : null;
      if (hot !== this.fillHot) ((this.fillHot = hot), this.refreshPreview());
      return;
    }
    this.cursor = this.snap(p);
    if (this.cursor && this.pts.length) {
      this.wayTrail.push({ t: performance.now(), c: this.cursor });
      if (this.wayTrail.length > 40) this.wayTrail.shift();
    }
    // Move point to point, the first point taken: the curves follow the pointer to where that point would go.
    if (this.kind === "move" && this.edit.picking === "moveTo" && this.edit.moveFrom && this.cursor) {
      this.edit.dx = this.cursor.uv[0] - this.edit.moveFrom[0];
      this.edit.dy = this.cursor.uv[1] - this.edit.moveFrom[1];
    }
    this.refreshPreview(p);
  }

  down(p: ToolPointer): boolean {
    this.pen = p.type === "pen";
    this.lastPointer = p.type;
    // (The diameter box of a circle just drawn: something else pressed, and it goes.)
    if (this.freshCircle || this.freshSteps) {
      this.freshCircle = null;
      this.freshSteps = null;
      this.refreshPickBox();
    }
    if (this.phase !== "draw") return false;
    // 3D Sketch: a tap places a point (see tap); a drag turns the view, on the body too.
    if (this.kind === "bodyDraw") return false;
    // The extrude arrow of a tapped shape, grabbed: only now does Extrude start
    // (the sketch closes), and this same drag sizes it.
    if (this.regionArrow?.handle.hit(p)) return this.extrudeFromArrow(p);
    // The offset's double arrow, grabbed: this drag sets how far it goes (and to which side).
    if (this.offsetGrip?.arrows.some((h) => h.hit(p))) return (this.offsetGrip.dragging = true);
    if (this.kind === "patternLinear" && this.startPatternDrag(p)) return true;
    // A spline's direction handle grabbed: this drag turns and stretches it.
    if (this.kind === "select" && this.tanGrips) {
      const g = this.tanGrips.dots.find((d) => d.h.hit(p));
      if (g) return (this.tanGrips.drag = g.i), true;
    }
    // Drags (the gimbal's too) start once the pointer moves (dragStart): a
    // gimbal grabbed on the press took every tap near it - with a point picked
    // by mistake, Move/Rotate could select nothing (Apply (0)).
    if (this.kind === "select") return false;
    // (Not while a reference point is wanted: the gimbal sits on the middle of what is picked, and took that tap.)
    if (this.kind === "scale" && !this.edit.picking && this.startScaleDrag(p)) return true;
    // Spline > Draw: the press starts a pencil stroke (a mouse's right / middle drag still turns / moves the view).
    if (this.kind === "spline" && memory.spline === "draw") return this.startStroke(p);
    // Arc with both ends placed: a drag anywhere bends it (no need to hit a spot).
    if (this.kind === "arc" && this.pts.length === 2 && this.arcM) {
      const uv = this.uvAt(p);
      if (!uv) return false;
      this.arcBend = { from: uv, m0: this.arcM, x: p.x, y: p.y, moved: false };
      return true;
    }
    // Phones/tablets/pens, a line under way: the next point follows the finger
    // while it's down (with its length showing) and is placed where it's lifted.
    if (this.kind === "line" && this.pts.length && p.type !== "mouse") {
      const s = this.snap(p);
      if (!s) return false;
      this.cursor = s;
      this.pressPlace = true;
      this.refreshPreview(p);
      return true;
    }
    // (Circle › Touching 2 / 3 takes curves tapped, not points: no press-and-drag circle.)
    if (this.kind === "circle" && (memory.circle === "tan2" || memory.circle === "tan3")) return false;
    if (conLine(this.kind)) return false;
    if (!["line", "rect", "circle", "polygon", "ellipse", "arc"].includes(this.kind) || this.pts.length) return false;
    const s = this.snap(p);
    if (!s) return false;
    this.stopExitPulse();
    this.pts = [s.uv];
    this.downAt = { x: p.x, y: p.y };
    this.firstSnap = s;
    // Joined to what it snapped to, like a tapped first point.
    this.startRef = s.ref ?? null;
    this.startSnap = s;
    this.cursor = s;
    this.dragging = true;
    this.updatePanel();
    this.setHint();
    // (Drawn now, its dot with it: a finger that only tapped left nothing on the grid where the centre went. No size
    // label by the finger: there is no size yet.)
    this.refreshPreview();
    return true;
  }

  drag(p: ToolPointer): void {
    if (this.offsetGrip?.dragging) return this.dragOffset(p);
    if (this.tanGrips?.drag !== undefined && this.tanGrips.drag !== null) return this.dragTanGrip(p);
    if (this.swipe) {
      // Along the way from the last spot (a quick swipe skips over thin curves otherwise).
      const { x, y } = this.swipe.last;
      const n = Math.max(1, Math.ceil(Math.hypot(p.x - x, p.y - y) / 6));
      for (let i = 1; i <= n; i++) this.swipeAt({ ...p, x: x + ((p.x - x) * i) / n, y: y + ((p.y - y) * i) / n });
      this.swipe.last = { x: p.x, y: p.y };
      return;
    }
    if (this.stroke) return this.strokeTo(p);
    if (this.patDrag) return this.dragPattern(p);
    if (this.scaleDrag) return this.dragScale(p);
    if (this.arcBend) {
      if (Math.hypot(p.x - this.arcBend.x, p.y - this.arcBend.y) > 8) this.arcBend.moved = true;
      if (!this.arcBend.moved) return;
      const uv = this.uvAt(p);
      if (uv) this.arcM = [this.arcBend.m0[0] + uv[0] - this.arcBend.from[0], this.arcBend.m0[1] + uv[1] - this.arcBend.from[1]];
      return this.refreshPreview();
    }
    this.typing.track(p);
    this.tagAt = p.type === "touch" ? null : { x: p.x, y: p.y };
    if (this.sdrag) return this.dragGeometry(p);
    this.cursor = this.snap(p);
    // Typed sizes stay locked; the pointer still sets the direction.
    this.refreshPreview(this.typing.active ? undefined : p);
  }

  private get typing(): DragTyping {
    return (this._typing ??= new DragTyping(this.app));
  }
  private _typing: DragTyping | null = null;
  private lockIndex = 0;
  private ignoreUp = false;
  /** A finger is down placing a line's next point (placed when it lifts). */
  private pressPlace = false;

  /** A second finger came down to pinch: whatever was being placed isn't. */
  breakOff(): void {
    // A second finger: the stroke was the start of a pinch, not a drawing.
    if (this.stroke) {
      this.stroke = null;
      this.clearOverlays();
    }
    // Picked points, curves or the gimbal being dragged, or a Trim swipe: the sketch as it was before it, no step. (It
    // stayed half moved in the project, kept when the sketch was closed, and the tool went on as if still dragging.)
    if (this.sdrag || this.swipe) {
      this.sdrag = null;
      this.swipe = null;
      this.dragBase = null;
      this.dropOn = null;
      this.app.store.cancelLive();
      this.app.setHover(null);
      this.gimbal?.setHot(null);
      this.refreshGimbal();
    }
    // The pattern's or the scale's arrows, the offset's, an arc's bend: let go, nothing placed. (They went on
    // following the next finger to touch.)
    if (this.patDrag) {
      this.patDrag.moved = true;
      this.endPatternDrag();
    }
    if (this.scaleDrag) {
      this.edit.factor = this.scaleDrag.f0;
      this.app.ui.updatePanelValues([this.edit.factor]);
      this.scaleDrag = null;
      this.refreshGimbal();
    }
    if (this.offsetGrip) this.offsetGrip.dragging = false;
    if (this.tanGrips && this.tanGrips.drag !== null) {
      this.tanGrips.drag = null;
      this.app.store.cancelLive();
      this.placeTanGrips();
    }
    this.arcBend = null;
    // The first point was being dragged out: it isn't placed either. (The line and the hint say so: they kept saying
    // the centre was placed, with a Values button for a circle that had no centre.)
    const unplaced = this.dragging && !this.pressPlace && this.pts.length === 1;
    if (unplaced) this.pts = [];
    this.pressPlace = false;
    this.dragging = false;
    this.typing.reset();
    this.app.ui.setLabel(0, 0, null);
    this.refreshPreview();
    if (unplaced) {
      this.updatePanel();
      this.setHint();
    }
  }
  /** A value was typed for the shape being drawn (Enter then advances/places it). */
  private typedThisShape = false;

  /** Dimensions that can be typed while dragging the current shape. */
  private lockKeys(): string[] {
    switch (this.kind) {
      case "line":
        return ["len"];
      case "rect":
        // By three points: the first side (length, angle), then the height.
        return memory.rect === "3pt" ? (this.pts.length === 1 ? ["len", "ang"] : ["h"]) : ["w", "h"];
      case "circle":
        return memory.circle === "3pt" ? (this.pts.length === 1 ? ["len", "ang"] : []) : ["r"];
      case "arc":
        // By its centre: radius and start angle, then the end angle; by three
        // points: the chord (length, angle), then the radius.
        if (memory.arc === "center") return this.pts.length === 1 ? ["r", "a0"] : ["a1"];
        return this.pts.length === 1 ? ["len", "ang"] : ["r"];
      case "polygon":
        // Tab: radius → number of sides.
        return ["r", "sides"];
      case "ellipse":
        return this.pts.length === 1 ? ["rx"] : ["ry"];
      default:
        return [];
    }
  }

  dragKey(e: KeyboardEvent): boolean {
    if (this.sdrag?.kind === "gimbal") {
      const dr = this.sdrag;
      const ring = dr.part.kind === "ring";
      return this.typing.key(e, {
        kind: ring ? "angle" : "length",
        apply: (v) => {
          // Arrow: along its axis; square/centre: along the direction dragged so far; arc: degrees.
          let d: Vec2 = [0, 0];
          if (dr.part.kind === "axis") d = dr.part.i === 0 ? [v, 0] : [0, v];
          else if (!ring) {
            const l = Math.hypot(...dr.last.d) || 1;
            d = [(dr.last.d[0] / l) * v, (dr.last.d[1] / l) * v];
          }
          this.applyGimbal(d, ring ? (v * Math.PI) / 180 : 0);
        },
        commit: () => this.endGeometryDrag(),
        cancel: () => this.applyGimbal([0, 0], 0),
      });
    }
    const keys = this.lockKeys();
    if (!this.dragging || !this.pts.length || !keys.length) return false;
    const key = keys[this.lockIndex];
    return this.typing.key(e, {
      kind: key === "ang" || key === "a0" || key === "a1" ? "angle" : key === "sides" ? "number" : "length",
      show: this.kind === "line" ? (text, bad) => this.lineDim?.setText(text, bad) : undefined,
      apply: (v) => this.applyLock(key, v),
      commit: () => {
        // Finish the shape at the typed size; the coming mouse-up must not add a point.
        this.dragging = false;
        this.ignoreUp = true;
        this.lockIndex = 0;
        if (this.cursor) this.addPoint(this.cursor.uv, 1);
      },
      cancel: () => (delete this.locks[key], this.refreshPreview()),
      next: () => (this.lockIndex < keys.length - 1 ? (this.lockIndex++, true) : false),
    });
  }

  up(p: ToolPointer): void {
    if (this.tanGrips && this.tanGrips.drag !== null) {
      this.tanGrips.drag = null;
      // Kept: one step for the whole drag.
      const e = this.entities.find((x) => x.id === this.tanGrips?.id);
      if (e) this.commit(this.entities);
      return this.placeTanGrips();
    }
    if (this.offsetGrip?.dragging) {
      this.offsetGrip.dragging = false;
      // (The line at the bottom shows the distance it was left at.)
      return this.updatePanel();
    }
    if (this.swipe) {
      const sw = this.swipe;
      this.swipe = null;
      this.app.setHover(null);
      // One step for the whole swipe; constraints follow what's left.
      if (sw.cut && sw.now) {
        // (The ends the cuts made, joined to the ends that meet them.)
        const j = joinCutEnds(sw.base, sw.now, carryConstraints(sw.base, sw.now, this.constraints));
        this.commit(j.entities, j.constraints);
      }
      return;
    }
    if (this.stroke) return this.endStroke(p);
    if (this.patDrag) return this.endPatternDrag();
    if (this.scaleDrag) {
      // The factor stays in the panel: Apply (or an empty tap) scales.
      this.scaleDrag = null;
      this.app.ui.setLabel(0, 0, null);
      this.refreshGimbal();
      return;
    }
    if (this.arcBend) {
      // Let go after a drag: the arc is placed with that bend. A tap (no drag):
      // it passes through the point tapped.
      const moved = this.arcBend.moved;
      this.arcBend = null;
      const s = moved ? null : this.snap(p);
      // A radius typed: the tap only says which side it bends (it used to drop the radius).
      if (s && this.kind === "arc" && this.locks.r !== undefined) {
        this.cursor = s;
        this.addPoint(s.uv, 1);
        return;
      }
      const m = moved ? this.arcM : (s?.uv ?? null);
      if (m) {
        this.locks = {};
        this.cursor = { uv: m };
        this.addPoint(m, 1);
      }
      return;
    }
    if (this.sdrag) return this.endGeometryDrag();
    this.dragging = false;
    this.typing.reset();
    this.lockIndex = 0;
    if (this.ignoreUp) {
      this.ignoreUp = false;
      return;
    }
    // The finger lifted: the line's next point goes where it was let go
    // (the same spot twice in a row ends the chain, like a double-tap).
    if (this.pressPlace) {
      this.pressPlace = false;
      if (this.cursor) this.addPoint(this.cursor.uv, 1);
      return;
    }
    if (!this.pts.length || !this.cursor) return;
    // A drag places the second point; a tap waits for it. (Measured from where
    // the finger went down, not from the point it snapped to: a tap a fingertip
    // from a corner snapped there and counted as a drag back to the finger -
    // a line of no length, and nothing could be drawn near that corner.)
    const a = this.downAt ?? this.app.view.toScreen(sketchToWorld(this.plane!, this.pts[0]));
    this.downAt = null;
    const ax = Array.isArray(a) ? a[0] : a?.x;
    const ay = Array.isArray(a) ? a[1] : a?.y;
    if (ax !== undefined && ay !== undefined && Math.hypot(ax - p.x, ay - p.y) > 12) this.addPoint(this.cursor.uv, 1);
  }

  // ------------------------------------------- 3D Sketch

  /**
   * 3D Sketch: the line under way - straight from each point tapped to the next, through space: a wireframe between
   * points on a body (on its faces, its corners, the points of lines drawn before); the body is left as it is. Its
   * curves in the sketch are made again at each tap.
   */
  private bd: {
    /** The points tapped, in order, and the body each is on (a line goes on from one body to another: a wireframe
     * between them). */
    pts: Vec3[];
    bodies: string[];
    /** Its curves in the sketch so far (replaced at the next tap). */
    ids: string[];
    /** The pointer is on the first point (the line closes there): it is lit, and the way to it shown. */
    near: boolean;
  } | null = null;
  private bdLine: LineSegments2 | null = null;
  private bdDots: Points | null = null;
  private bdStart: Points | null = null;
  private bdMat: LineMaterial | null = null;

  /**
   * 3D Sketch: a tap on a body places a point, and the line goes to it straight from the last one - on the same body
   * or another. The first point tapped again closes it; a double tap ends it there.
   */
  private tapBodyPoint(p: ToolPointer, count: number): void {
    if (count >= 2) {
      this.endBodyLine();
      return this.updatePanel();
    }
    const hit = this.app.view.surfaceAt(p.x, p.y);
    if (this.bd && this.bd.ids.some((id) => !this.entities.some((e) => e.id === id))) this.endBodyLine();
    // On an end of a line drawn before (one nothing goes on from): exactly there - started from it, or joined to it.
    // Else on a point of a 3D Sketch line already drawn (any sketch's, on any body), or a corner of any body seen -
    // with the pointer off the body too (half a finger's reach round a corner is beside it, or over the body behind).
    // Else where the pointer is on a body.
    const end = this.endNear(p.x, p.y, p.tol);
    const spot = end ?? this.snapNear(p.x, p.y, p.tol, p.shift) ?? (hit ? { p: hit.point, body: hit.body } : null);
    if (!spot) return;
    const here = spot.p;
    const bd = this.bd;
    if (!bd) {
      this.planeFromFirst(here, hit && hit.body === spot.body ? hit.tri : -1, this.app.view.body(spot.body));
      this.bd = { pts: [here], bodies: [spot.body], ids: [], near: false };
      this.bdClosed = false;
      this.endLit = null;
      this.snapLit = null;
      this.drawBodyLine();
      return this.updatePanel();
    }
    // The first point again (a finger's width from it on the screen): closed, the last point on the first.
    if (this.nearStart(p.x, p.y, p.tol)) return this.closeBodyLine();
    // (On the last point again: no piece.)
    const last = bd.pts[bd.pts.length - 1];
    if (Math.hypot(here[0] - last[0], here[1] - last[1], here[2] - last[2]) < this.app.view.cam.worldPerPixel(this.app.view.height) * 0.5) return;
    bd.pts.push(here);
    bd.bodies.push(spot.body);
    if (this.planeLoose) {
      // (A flat face holding both ends: of the first body, else of the second.)
      if (bd.pts.length === 2) {
        for (const b of new Set(bd.bodies)) if (this.planeOfPiece(bd.pts[0], bd.pts[1], b)) break;
      } else if (bd.pts.length >= 3 && this.planeThrough(bd.pts)) this.planeLoose = false;
    }
    this.bdPreview = null;
    this.commitBodyLine();
    // Joined to a line drawn before: this one ends there. (Snapped to a point or a corner, it goes on.)
    if (end) {
      this.planeLoose = false;
      this.bd = null;
      this.endLit = null;
      this.clearBodyLine();
      return this.updatePanel();
    }
    this.drawBodyLine();
    this.updatePanel();
  }

  /**
   * The ends of the sketch's 3D lines drawn before (on any body) that nothing goes on from (the line under way's own
   * not counted): where a tap starts a line, or joins the one under way to them - to close a shape left open.
   */
  private bodyEnds(): Spot[] {
    const plane = this.plane;
    if (!plane) return [];
    const own = new Set(this.bd?.ids ?? []);
    const ends: { p: Vec3; body: string; own: boolean }[] = [];
    for (const e of this.entities) {
      if (e.kind !== "spline" || !e.on || e.closed || e.points.length < 2) continue;
      for (const k of [0, e.points.length - 1]) {
        const w = toWorld(plane, e.points[k]);
        const z = e.z?.[k] ?? 0;
        ends.push({ p: [w[0] + plane.normal[0] * z, w[1] + plane.normal[1] * z, w[2] + plane.normal[2] * z], body: e.on, own: own.has(e.id) });
      }
    }
    const tiny = this.app.view.cam.worldPerPixel(this.app.view.height) * 0.5;
    // (An end another piece begins at is where two meet: not open.)
    const near = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < tiny;
    return ends.filter((a, i) => !a.own && !ends.some((b, j) => j !== i && near(a.p, b.p))).map(({ p, body }) => ({ p, body }));
  }

  /** The open end the pointer is on (a finger's width from it on the screen), one seen - not round the back of a body. */
  private endNear(x: number, y: number, tol: number): Spot | null {
    return this.nearestOf(x, y, tol, this.bodyEnds());
  }

  /**
   * Line: the point the pointer is on, of those a point of it snaps to - where each piece of the 3D Sketch lines
   * already drawn on the body begins and ends (the points tapped, in this sketch or any other), and the body's vertices.
   */
  private snapNear(x: number, y: number, tol: number, shift = false): Spot | null {
    // (Shift held: no snapping, as in any sketch.)
    if (shift) return null;
    const last = this.bd?.pts[this.bd.pts.length - 1];
    const tiny = this.app.view.cam.worldPerPixel(this.app.view.height) * 0.5;
    const pts = this.snapTargets().filter(({ p: q }) => !last || Math.hypot(q[0] - last[0], q[1] - last[1], q[2] - last[2]) > tiny);
    return this.nearestOf(x, y, tol, pts);
  }

  /**
   * What a point snaps to: the ends of every 3D Sketch line's pieces (any sketch's, on any body - a wireframe goes on
   * from one body to the next) and the corners of every body shown - as Snapping says: the corners with 3D guide points
   * on, the lines' points with Sketch guide points. (Kept while nothing they come from changes: worked out once, not
   * each frame.)
   */
  private snapTargets(): Spot[] {
    const shown = this.app.view.shownBodies;
    const { points3d, guidePoints } = settings.value.snap;
    const key = [this.entities, this.app.store.features, this.plane, points3d, guidePoints, ...shown.map((b) => this.app.view.body(b))];
    if (this.snapCache && this.snapCache.key.length === key.length && this.snapCache.key.every((k, i) => k === key[i])) return this.snapCache.pts;
    const out: Spot[] = [];
    const tiny = this.app.view.cam.worldPerPixel(this.app.view.height) * 0.5;
    const put = (q: Vec3, body: string) => {
      if (!out.some(({ p: o }) => Math.hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2]) < tiny)) out.push({ p: q, body });
    };
    const ends = (entities: SketchEntity[], plane: PlaneDef | null | undefined) => {
      if (!plane) return;
      for (const e of entities) {
        if (e.kind !== "spline" || !e.on || e.points.length < 2) continue;
        for (const k of e.closed ? [0] : [0, e.points.length - 1]) {
          const w = toWorld(plane, e.points[k]);
          const z = e.z?.[k] ?? 0;
          put([w[0] + plane.normal[0] * z, w[1] + plane.normal[1] * z, w[2] + plane.normal[2] * z], e.on);
        }
      }
    };
    if (guidePoints) {
      ends(this.entities, this.plane);
      for (const f of this.app.store.features)
        if (f.type === "sketch" && f.id !== this.sketchId && !f.suppressed && !f.rolledBack) ends(f.entities, this.app.sketchPlane(f.id));
    }
    if (points3d) for (const b of shown) for (const v of this.app.view.verticesOf(b)) put(v, b);
    this.snapCache = { key, pts: out };
    return out;
  }
  private snapCache: { key: unknown[]; pts: Spot[] } | null = null;

  /**
   * The nearest of the points to the pointer on the screen (a finger's width at most) that is seen - not one round
   * the back of a body that only lines up with it on the screen: from the eye, nothing of a body nearer before it.
   * (Whatever is under the pointer itself: a corner is as often beside the body there, or over the body behind.)
   */
  private nearestOf(x: number, y: number, tol: number, pts: Spot[]): Spot | null {
    const view = this.app.view;
    const r = Math.max(14, tol);
    const near: { q: Spot; d: number; s: [number, number] }[] = [];
    for (const q of pts) {
      const s = view.toScreen(q.p);
      if (!s) continue;
      const d = Math.hypot(s[0] - x, s[1] - y);
      if (d < r) near.push({ q, d, s: [s[0], s[1]] });
    }
    if (!near.length) return null;
    near.sort((a, b) => a.d - b.d);
    const eye = view.camera.position;
    const fwd = new Vector3();
    view.camera.getWorldDirection(fwd);
    const depth = (v: Vec3) => (v[0] - eye.x) * fwd.x + (v[1] - eye.y) * fwd.y + (v[2] - eye.z) * fwd.z;
    for (const { q, s } of near) {
      const front = view.surfaceAt(s[0], s[1]);
      // (A few pixels' play at its own depth: the face the corner is a corner of.)
      const dq = depth(q.p);
      if (!front || depth(front.point) >= dq - Math.max(view.cam.worldPerPixel(view.height) * 4, Math.abs(dq) * 1e-4)) return q;
    }
    return null;
  }

  /** The open end lit under the pointer (a tap goes onto it, and joins it): green. */
  private endLit: Vec3 | null = null;
  private bdEnd: Points | null = null;
  /** Line: the point or vertex lit under the pointer (a tap snaps onto it): yellow. */
  private snapLit: Vec3 | null = null;
  private bdSnap: Points | null = null;

  /** The pointer on the line's first point (a finger's width from it on the screen), three points down at least. */
  private nearStart(x: number, y: number, tol: number): boolean {
    const bd = this.bd;
    if (!bd || bd.pts.length < 3) return false;
    const r = Math.max(14, tol);
    const s0 = this.app.view.toScreen(bd.pts[0]);
    return !!s0 && Math.hypot(s0[0] - x, s0[1] - y) < r;
  }

  /** The way back to the first point (the line closed there), from where the line is now. */
  private wayToStart(): Vec3[] | null {
    const bd = this.bd;
    return bd && bd.pts.length >= 2 ? [bd.pts[bd.pts.length - 1], bd.pts[0]] : null;
  }

  /** The way the next tap would add, from the last point to where the pointer is over the body. */
  private bdPreview: Vec3[] | null = null;
  private bdPreviewFrame = 0;
  private previewBodyWay(p: ToolPointer | null): void {
    const at = p ? { x: p.x, y: p.y } : null;
    const tol = p?.tol ?? 0;
    const shift = !!p?.shift;
    if (this.bdPreviewFrame) cancelAnimationFrame(this.bdPreviewFrame);
    this.bdPreviewFrame = requestAnimationFrame(() => {
      this.bdPreviewFrame = 0;
      const bd = this.bd;
      if (this.gone) return;
      const same = (a: Vec3 | null, b: Vec3 | null) => (!a && !b) || (!!a && !!b && a.every((v, k) => v === b[k]));
      if (!bd) {
        // Nothing under way: an open end under the pointer lit - a tap starts there (or a point or corner).
        const end = at ? (this.endNear(at.x, at.y, tol)?.p ?? null) : null;
        const snap = at && !end ? (this.snapNear(at.x, at.y, tol, shift)?.p ?? null) : null;
        if (same(end, this.endLit) && same(snap, this.snapLit)) return;
        this.endLit = end;
        this.snapLit = snap;
        return this.drawEndLit();
      }
      // On the first point: the way snaps to it, and it lights up - a tap closes the line there.
      bd.near = !!at && this.nearStart(at.x, at.y, tol);
      if (bd.near) {
        this.bdPreview = this.wayToStart();
        this.endLit = null;
        this.snapLit = null;
        return this.drawBodyLine();
      }
      // On an open end of another line: the way goes onto it, and it lights up - a tap joins the line to it. (On a
      // point or corner it snaps to, the same - lit yellow.) Else to where the pointer is on a body.
      const end = at ? (this.endNear(at.x, at.y, tol)?.p ?? null) : null;
      const snap = at && !end ? (this.snapNear(at.x, at.y, tol, shift)?.p ?? null) : null;
      const to = end ?? snap ?? (at ? this.app.view.surfaceAt(at.x, at.y)?.point : undefined);
      this.endLit = end;
      this.snapLit = snap;
      this.bdPreview = to ? [bd.pts[bd.pts.length - 1], to] : null;
      this.drawBodyLine();
    });
  }

  /**
   * The line closed: straight back to its start, and done - 3D Sketch stays on, the next tap starts another. (A
   * right-click or Esc just after is taken as ending the line, as the hint says they do: it put 3D Sketch down, the
   * line being ended already.)
   */
  private closeBodyLine(): void {
    const bd = this.bd;
    if (!bd) return;
    this.planeLoose = false;
    bd.pts.push(bd.pts[0]);
    this.commitBodyLine();
    this.bd = null;
    this.bdClosed = true;
    this.clearBodyLine();
    this.updatePanel();
    this.setHint("Closed. Tap a point for the next shape - the tick puts 3D Sketch down.");
  }
  /** A line closed, and no other begun since (see closeBodyLine). */
  private bdClosed = false;

  /** The line as the sketch's curves: a straight spline through space from each point to the next, on the body. */
  private commitBodyLine(): void {
    const bd = this.bd;
    if (!bd || !this.plane || bd.pts.length < 2) return;
    const plane = this.plane;
    const flat = (q: Vec3) => q[0] * plane.normal[0] + q[1] * plane.normal[1] + q[2] * plane.normal[2] - (plane.origin[0] * plane.normal[0] + plane.origin[1] * plane.normal[1] + plane.origin[2] * plane.normal[2]);
    // (A spline through two points is straight. One point and the next made the same way: exactly end to end.)
    const es: SketchEntity[] = bd.pts.slice(1).map((b, k) => ({ id: uid(), kind: "spline", points: [toPlane(plane, bd.pts[k]), toPlane(plane, b)], z: [flat(bd.pts[k]), flat(b)], closed: false, mode: "fit", on: bd.bodies[k] }));
    const cs: SketchConstraint[] = [];
    const end = (e: SketchEntity): PointRef => ({ e: e.id, p: `k${e.kind === "spline" ? e.points.length - 1 : 0}` });
    const start = (e: SketchEntity): PointRef => ({ e: e.id, p: "k0" });
    // The pieces stay joined where one ends and the next begins (and round a loop).
    for (let i = 1; i < es.length; i++) cs.push({ id: uid(), type: "coincident", pts: [end(es[i - 1]), start(es[i])] });
    const closed = bd.pts.length > 3 && bd.pts[bd.pts.length - 1] === bd.pts[0];
    if (closed) cs.push({ id: uid(), type: "coincident", pts: [end(es[es.length - 1]), start(es[0])] });
    const old = new Set(bd.ids);
    this.opLabel = "3D Sketch";
    this.commit([...this.entities.filter((e) => !old.has(e.id)), ...es], [...this.constraints.filter((c) => !refsOf(c).some((id) => old.has(id))), ...cs]);
    bd.ids = es.map((e) => e.id);
  }

  /**
   * Generate Geometry: a step after the sketch makes its closed shapes faces, sewn where they meet - a solid where they
   * close all round, the rest a surface - and follows the sketch when it changes. The sketch is left, the geometry in
   * view (the sketch put away, as a sketch extruded is).
   */
  private generateGeometry(): void {
    this.endBodyLine();
    const sid = this.sketchId;
    const store = this.app.store;
    const loops = Object.keys(this.app.result?.loops ?? {}).filter((id) => sid && id.startsWith(sid + "~"));
    if (!sid || (!this.app.kernel.busy && !arrangement(this.entities).regions.length && !loops.length)) return this.app.ui.toast("The wireframe has no closed shape yet: tap a line's first point again to close it");
    const had = store.doc.features.find((f) => f.type === "generate" && f.sketch === sid);
    if (had) return this.app.ui.toast(`${had.name} makes this sketch's geometry already - it follows the sketch`);
    const step = { ...store.newIdentity("generate"), type: "generate", sketch: sid } as Feature;
    store.commit((d) => {
      d.features.push(step);
      d.hidden = [...new Set([...d.hidden, sid])];
    });
    this.app.setTool(null);
  }

  /** The line under way left as it is: the next tap starts another. */
  private endBodyLine(): void {
    // (A line begun and left with nothing drawn: the next first point takes the sketch's plane again - it kept the one
    // from where this began, and the next line's loop was off it.)
    if (this.planeLoose && !this.sketchId && !this.entities.length) this.planeFromBody = true;
    this.planeLoose = false;
    this.bdPreview = null;
    this.bd = null;
    this.clearBodyLine();
  }

  /**
   * The line under way as it is drawn, a hair off the faces towards the eye (the faces don't hide it, the body does
   * where it goes round the back) - and where it waits for the next press, and where it began.
   */
  private drawBodyLine(): void {
    // (Drawn again, what is lit stays lit: cleared with the rest, the light on an end or a point the next tap goes onto
    // never showed while a line was under way.)
    const lit = [this.endLit, this.snapLit] as const;
    this.clearBodyLine();
    [this.endLit, this.snapLit] = lit;
    const bd = this.bd;
    if (!bd || this.gone) return;
    const view = this.app.view;
    const fwd = new Vector3();
    view.camera.getWorldDirection(fwd);
    const lift = view.cam.worldPerPixel(view.height) * 1.5;
    const up = (q: Vec3): [number, number, number] => [q[0] - fwd.x * lift, q[1] - fwd.y * lift, q[2] - fwd.z * lift];
    const way = this.bdPreview ?? [];
    if (bd.pts.length >= 2 || way.length >= 2) {
      const at: number[] = [];
      for (let i = 1; i < bd.pts.length; i++) at.push(...up(bd.pts[i - 1]), ...up(bd.pts[i]));
      for (let i = 1; i < way.length; i++) at.push(...up(way[i - 1]), ...up(way[i]));
      this.bdMat ??= view.lineMaterial(0xffc23d, 3, true);
      this.bdLine = new LineSegments2(new LineSegmentsGeometry().setPositions(at), this.bdMat);
      this.bdLine.renderOrder = 9;
      view.overlay.add(this.bdLine);
    }
    // The points tapped.
    const dots = bd.pts.map((q) => new Vector3(...up(q)));
    this.bdDots = new Points(new BufferGeometry().setFromPoints(dots), dotMaterial({ color: 0xffc23d, size: 10 }));
    this.bdDots.renderOrder = 10;
    view.overlay.add(this.bdDots);
    // The first point lit, bigger and green as a snap is, while the line would close on it.
    if (bd.near) {
      this.bdStart = new Points(new BufferGeometry().setFromPoints([new Vector3(...up(bd.pts[0]))]), dotMaterial({ color: 0x4fd18b, size: 18 }));
      this.bdStart.renderOrder = 11;
      view.overlay.add(this.bdStart);
    }
    this.drawEndLit();
    view.requestRender();
  }

  /** An open end of a line drawn before, lit as the first point is: the next tap goes onto it. */
  private drawEndLit(): void {
    const view = this.app.view;
    if (this.bdEnd) {
      view.overlay.remove(this.bdEnd);
      this.bdEnd.geometry.dispose();
      this.bdEnd = null;
    }
    if (this.bdSnap) {
      view.overlay.remove(this.bdSnap);
      this.bdSnap.geometry.dispose();
      this.bdSnap = null;
    }
    const fwd = new Vector3();
    view.camera.getWorldDirection(fwd);
    const lift = view.cam.worldPerPixel(view.height) * 1.5;
    const dot = (q: Vec3, color: number) => {
      const d = new Points(new BufferGeometry().setFromPoints([new Vector3(q[0] - fwd.x * lift, q[1] - fwd.y * lift, q[2] - fwd.z * lift)]), dotMaterial({ color, size: 18 }));
      d.renderOrder = 11;
      view.overlay.add(d);
      return d;
    };
    if (this.endLit && !this.gone) this.bdEnd = dot(this.endLit, 0x4fd18b);
    // (Yellow: a point it snaps to, the line going on from it - not green, where it joins and ends.)
    if (this.snapLit && !this.gone) this.bdSnap = dot(this.snapLit, 0xffd21a);
    view.requestRender();
  }

  private clearBodyLine(): void {
    this.endLit = null;
    this.snapLit = null;
    for (const o of [this.bdLine, this.bdDots, this.bdStart, this.bdEnd, this.bdSnap]) {
      if (!o) continue;
      this.app.view.overlay.remove(o);
      o.geometry.dispose();
    }
    this.bdLine = null;
    this.bdDots = null;
    this.bdStart = null;
    this.bdEnd = null;
    this.bdSnap = null;
    this.app.view.requestRender();
  }

  // ------------------------------------------- Spline > Draw (freehand)

  /** The pencil stroke under way: its points (sketch units) and what its start snapped to. */
  private stroke: { pts: Vec2[]; startRef: PointRef | null; last: { x: number; y: number }; frame: number } | null = null;

  private startStroke(p: ToolPointer): boolean {
    // Onto an existing point only (the grid would kink the stroke's start).
    const s = this.snap(p);
    const uv = s?.ref ? s.uv : this.uvAt(p);
    if (!uv) return false;
    this.resetDrawing();
    this.stroke = { pts: [uv], startRef: s?.ref ?? null, last: { x: p.x, y: p.y }, frame: 0 };
    return true;
  }

  private strokeTo(p: ToolPointer): void {
    const st = this.stroke!;
    // Every pixel or so is plenty (the simplifier thins it anyway).
    if (Math.hypot(p.x - st.last.x, p.y - st.last.y) < 1.5) return;
    const uv = this.uvAt(p);
    if (!uv) return;
    st.pts.push(uv);
    st.last = { x: p.x, y: p.y };
    // One redraw per frame, however often the pointer reports.
    st.frame ||= requestAnimationFrame(() => {
      if (this.stroke !== st) return;
      st.frame = 0;
      this.clearOverlays();
      this.drawGhosts([{ id: "stroke", kind: "polyline", points: st.pts, closed: false }]);
      this.app.view.requestRender();
    });
  }

  private endStroke(p: ToolPointer): void {
    const st = this.stroke!;
    this.stroke = null;
    if (st.frame) cancelAnimationFrame(st.frame);
    this.clearOverlays();
    // The end snaps onto an existing point (not the grid).
    const s = this.snap(p);
    let endRef: PointRef | null = null;
    if (s?.ref && st.pts.length > 1) {
      st.pts.push(s.uv);
      endRef = s.ref;
    }
    const wpp = this.app.view.cam.worldPerPixel(this.app.view.height);
    const { pieces, closed } = simplifyStroke(st.pts, wpp * 2.5, wpp * 18);
    if (!pieces.length) return this.refreshPreview();
    const es: SketchEntity[] = pieces.map((x) => (x.kind === "spline" ? { id: uid(), kind: "spline", points: x.points, closed: x.closed, mode: "fit" } : { id: uid(), ...x }) as SketchEntity);
    const startP = (e: SketchEntity): PointRef | null => (e.kind === "line" || e.kind === "arc" ? { e: e.id, p: "a" } : e.kind === "spline" && !e.closed ? { e: e.id, p: "k0" } : null);
    const endP = (e: SketchEntity): PointRef | null => (e.kind === "line" || e.kind === "arc" ? { e: e.id, p: "b" } : e.kind === "spline" && !e.closed ? { e: e.id, p: `k${e.points.length - 1}` } : null);
    const cs: SketchConstraint[] = [];
    const co = (a: PointRef | null, b: PointRef | null) => a && b && cs.push({ id: uid(), type: "coincident", pts: [a, b] });
    // The pieces stay joined where one ends and the next begins (and round the loop).
    for (let i = 1; i < es.length; i++) co(endP(es[i - 1]), startP(es[i]));
    if (closed && es.length) co(endP(es[es.length - 1]), startP(es[0]));
    // Started / ended on an existing point: tied to it.
    if (settings.value.autoConstrain && !closed) {
      co(startP(es[0]), st.startRef);
      co(endP(es[es.length - 1]), endRef);
    }
    this.commitAdd(es, cs);
    this.app.ui.toast(`Drawn: ${describePieces(es)}`);
  }

  /** What an arc's second tap (its other end) snapped to. */
  private secondRef: PointRef | null = null;
  /** What a shape's second tap snapped to (the origin, the model, a curve), when no size was typed for it. */
  private secondSnap: Snap | null = null;

  /** Where the finger / pointer went down for the shape being started. */
  private downAt: { x: number; y: number } | null = null;

  // ------------------------------------------- drag points / curves / gimbal

  private uvAt(p: { x: number; y: number }): Vec2 | null {
    const w = this.plane && this.app.view.rayToPlane(p.x, p.y, this.plane);
    return w ? toPlane(this.plane!, w) : null;
  }

  /** Points that move when these curves/points move (round shapes move by their centre). */
  private dragRefs(curveIds: Iterable<string>, pts: PointRef[]): DragRef[] {
    const out = new Map<string, DragRef>();
    for (const id of curveIds) {
      const e = this.entities.find((x) => x.id === id);
      if (!e) continue;
      const own = e.kind === "ellipse" && e.sweep !== undefined ? pointsOf(e) : e.kind === "circle" || e.kind === "ellipse" || e.kind === "rect" || e.kind === "polygon" ? pointsOf(e).filter((q) => q.p === "c") : pointsOf(e).filter((q) => q.p !== "c");
      for (const q of own) out.set(`${id}:${q.p}`, { ref: { e: id, p: q.p }, at: q.at });
    }
    for (const r of pts) {
      const e = this.entities.find((x) => x.id === r.e);
      const at = e && pointOf(e, r.p);
      if (at) out.set(refKey(r), { ref: r, at });
    }
    return [...out.values()];
  }

  private startGimbalDrag(p: ToolPointer): boolean {
    let part = this.gimbal?.hit(p);
    if (!part || !this.gimbal) return false;
    // Picked curves' arrows or ring taken in Select: Move with its window, as Fusion's (it was M only). The drag
    // goes on there - OK (or the line's Apply) puts it in, Cancel leaves the curves where they were.
    if (this.kind === "select" && this.phase === "draw") {
      this.setKind("move");
      this.refreshGimbal();
      part = this.gimbal?.hit(p) ?? part;
      if (!this.gimbal) return false;
    }
    // Setting the pivot: an arrow slides it along its own direction (the curves stay put); the rings do nothing.
    if (this.pivotEdit && part.kind === "axis" && (part.i === 0 || part.i === 1)) {
      const from = this.uvAt(p);
      if (!from) return false;
      this.sdrag = { kind: "setPivot", axis: part.i, start: toPlane(this.plane!, this.gimbal.origin), from };
      this.snapEnts = null;
      this.gimbal.setHot(part);
      return true;
    }
    if (this.pivotEdit && part.kind !== "center") return false;
    // The centre dot: moved anywhere (caught on the snaps - the curves' own too: a circle's edge, a corner), the
    // point the curves are held by and turned about. (A single line's slid along it, as before, unless taken off it.)
    if (part.kind === "center") {
      this.sdrag = { kind: "setPivot" };
      this.snapEnts = null;
      this.gimbal.setHot(part);
      return true;
    }
    // The arrow off the plane: the picked points of a spline go up or down with it (the curve then runs through
    // space - a sweep's path, a loft's guide).
    if (part.kind === "axis" && part.i === 2) {
      const pts = this.liftable();
      if (!pts) return false;
      this.sdrag = { kind: "lift", from: p, origin: [...this.gimbal.origin] as Vec3, pts, dz: 0 };
      this.gimbal.setHot(part);
      return true;
    }
    const refs = this.joinCorners(this.dragRefs(this.selected, this.selPts));
    if (!refs.length) return false;
    const c = toPlane(this.plane!, this.gimbal.origin);
    this.sdrag = { kind: "gimbal", part, from: p, refs, center: c, last: { d: [0, 0], ang: 0 }, before: this.movedSoFar() };
    this.startDragSnap(refs);
    this.gimbal.setHot(part);
    return true;
  }

  /** Press on a curve/point and move: drag it (a tap without moving selects it instead). */
  /** Trim by swiping: the curves as the swipe began, and the last pointer spot. */
  private swipe: { base: SketchEntity[]; last: { x: number; y: number }; cut: number; now?: SketchEntity[] } | null = null;

  dragStart(p: ToolPointer): boolean {
    if (this.phase === "draw" && (this.kind === "select" || this.kind === "move") && (!this.edit.picking || this.pivotEdit) && this.startGimbalDrag(p)) return true;
    // Trim (Cut): a swipe that starts on a curve trims every piece it crosses
    // (one undo step). A swipe from empty space still moves the view.
    if (this.phase === "draw" && this.kind === "trim" && memory.trim === "cut" && this.sketchId) {
      if (!this.curveAt(p)) return false;
      this.swipe = { base: this.entities, last: { x: p.x, y: p.y }, cut: 0 };
      this.swipeAt(p);
      return true;
    }
    if (this.phase !== "draw" || this.kind !== "select") return false;
    const hit = this.app.view.pick(p.x, p.y, { curves: this.sketchId ?? true, profiles: false, bodies: false, planes: false, axes: false, images: false, edgeTolPx: p.tol });
    const from = this.uvAt(p);
    if (!from || !hit || (hit.kind !== "point" && hit.kind !== "curve") || hit.sketch !== this.sketchId) return false;
    // Dragging something unselected drags just that; a selected thing drags the whole selection.
    const isSel = hit.kind === "curve" ? this.selected.has(hit.entity) : this.selPts.some((r) => r.e === hit.entity && r.p === hit.p);
    // (A text that can be opened again is dragged whole, by any of its curves.)
    const tx = isSel ? undefined : textOfCurve(this.sketch?.texts, hit.entity);
    const refs = this.joinCorners(isSel ? this.dragRefs(this.selected, this.selPts) : tx ? this.dragRefs(curvesOfText(this.entities, tx.id).map((e) => e.id), []) : hit.kind === "curve" ? this.dragRefs([hit.entity], []) : this.dragRefs([], [{ e: hit.entity, p: hit.p }]));
    if (!refs.length) return false;
    this.sdrag = { kind: "points", from, refs };
    this.startDragSnap(refs);
    return true;
  }

  /**
   * A corner of a rectangle or polygon about to be dragged: the shape becomes
   * lines joined at its corners first (same undo step as the drag), so only
   * that corner and its two sides move - a rectangle stretches, staying square.
   */
  private joinCorners(refs: DragRef[]): DragRef[] {
    const ids = new Set(refs.filter((d) => /^k\d+$/.test(d.ref.p)).map((d) => d.ref.e));
    let es = this.entities;
    let cs = this.constraints;
    const maps: ((r: PointRef) => PointRef | null)[] = [];
    for (const id of ids) {
      const e = es.find((x) => x.id === id);
      const out = e && explodeJoined(e, cs, uid);
      if (!out) continue;
      es = es.flatMap((x) => (x.id === id ? [...out.lines, ...out.extra] : [x]));
      cs = out.constraints;
      maps.push(out.ref);
      if (this.selected.delete(id)) for (const l of out.lines) this.selected.add(l.id);
    }
    if (!maps.length || !this.sketchId) return refs;
    const map = (r: PointRef): PointRef | null => maps.reduce<PointRef | null>((q, f) => (q ? f(q) : null), r);
    this.selPts = this.selPts.map(map).filter((r): r is PointRef => !!r);
    const sid = this.sketchId;
    this.app.store.transient((doc) => {
      const f = doc.features.find((x) => x.id === sid);
      if (f?.type === "sketch") {
        f.entities = es;
        f.constraints = cs.length ? cs : undefined;
      }
    });
    const out = new Map<string, DragRef>();
    for (const d of refs) {
      const r = map(d.ref);
      if (r) out.set(refKey(r), { ref: r, at: d.at });
    }
    return [...out.values()];
  }

  /** The one selected line (no points selected), if that's the selection. */
  private singleLine(): Extract<SketchEntity, { kind: "line" }> | null {
    if (this.selected.size !== 1 || this.selPts.length) return null;
    const e = this.entities.find((x) => this.selected.has(x.id));
    return e?.kind === "line" ? e : null;
  }

  private dragGeometry(p: ToolPointer): void {
    const dr = this.sdrag!;
    if (dr.kind === "setPivot" && dr.axis !== undefined && dr.start && dr.from) {
      const uv = this.uvAt(p);
      if (!uv) return;
      const d = uv[dr.axis] - dr.from[dr.axis];
      const at: Vec2 = [...dr.start] as Vec2;
      at[dr.axis] += d;
      this.edit.moveFrom = at;
      this.edit.moveTo = undefined;
      this.gimbal?.setCenter(sketchToWorld(this.plane!, at).toArray() as Vec3);
      this.refreshPreview(p);
      this.app.ui.setLabel(p.x, p.y, `Pivot ${dr.axis ? "Y" : "X"} ${d >= 0 ? "+" : ""}${trimNum(toDisplay(d))}`);
      return;
    }
    if (dr.kind === "setPivot") {
      const s = this.snapAt(p);
      const at = s?.uv ?? this.uvAt(p);
      if (!at) return;
      this.edit.moveFrom = [...at] as Vec2;
      this.edit.moveTo = undefined;
      this.gimbal?.setCenter(sketchToWorld(this.plane!, at).toArray() as Vec3);
      this.cursor = s?.label ? s : null;
      this.refreshPreview(p);
      this.app.ui.setLabel(p.x, p.y, s?.label ? `Pivot · ${s.label}` : "Pivot");
      return;
    }
    if (dr.kind === "lift") {
      const view = this.app.view;
      const step = this.moveStep();
      const raw = axisDrag(view, dr.origin, this.plane!.normal, dr.from, p);
      const dz = p.shift ? raw : Math.round(raw / step) * step;
      this.liftPoints(dr.pts, dz);
      dr.dz = dz;
      const n = this.plane!.normal;
      this.gimbal?.setCenter([dr.origin[0] + n[0] * dz, dr.origin[1] + n[1] * dz, dr.origin[2] + n[2] * dz]);
      const now = dr.pts.length === 1 ? dr.pts[0].z0 + dz : dz;
      this.app.ui.setLabel(p.x, p.y, dr.pts.length === 1 ? `${fmtLen(now)} off the plane` : `${dz >= 0 ? "+" : ""}${fmtLen(dz)}`);
      return;
    }
    if (dr.kind === "pivot") {
      // Slide along the line; snaps to its ends and middle.
      const e = this.entities.find((x) => x.id === dr.line);
      const uv = this.uvAt(p);
      if (e?.kind !== "line" || !uv) return;
      const d: Vec2 = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
      const L2 = d[0] * d[0] + d[1] * d[1] || 1;
      let t = Math.max(0, Math.min(1, ((uv[0] - e.a[0]) * d[0] + (uv[1] - e.a[1]) * d[1]) / L2));
      const px = Math.sqrt(L2) / (this.app.view.cam.worldPerPixel(this.app.view.height) || 1);
      for (const s of [0, 0.5, 1]) if (Math.abs(t - s) * px < 12) t = s;
      this.pivotT = { line: dr.line, t };
      this.gimbal?.setCenter(sketchToWorld(this.plane!, [e.a[0] + d[0] * t, e.a[1] + d[1] * t]).toArray() as Vec3);
      this.app.ui.setLabel(p.x, p.y, t === 0 ? "Pivot: start" : t === 1 ? "Pivot: end" : t === 0.5 ? "Pivot: midpoint" : "Pivot");
      return;
    }
    if (dr.kind === "points") {
      const uv = this.uvAt(p);
      if (!uv) return;
      const d = this.moveSnap(dr.refs, dr.from, p) ?? this.snapDrop(dr.refs, [uv[0] - dr.from[0], uv[1] - dr.from[1]], p);
      this.moveRefs(dr.refs, (q) => [q[0] + d[0], q[1] + d[1]], true);
      this.app.ui.setLabel(p.x, p.y, this.dropOn ? "Joins here" : this.cursor?.label ? `${this.cursor.label} · ${fmtLen(Math.hypot(...d))}` : `${fmtLen(Math.hypot(...d))}`);
      return;
    }
    if (this.typing.active) return;
    const view = this.app.view;
    const plane = this.plane!;
    const step = this.moveStep();
    const snap = (v: number) => (p.shift ? v : Math.round(v / step) * step);
    if (dr.part.kind === "ring") {
      const c = sketchToWorld(plane, dr.center).toArray() as Vec3;
      if (!view.toScreen(c)) return;
      const deg = ringTurn(view, c, plane.normal, dr.from, p);
      const snapped = p.shift ? deg : Math.round(deg / 5) * 5;
      this.applyGimbal([0, 0], (snapped * Math.PI) / 180);
      this.app.ui.setLabel(p.x, p.y, `${fmtDeg(snapped)}  · type a value`);
      return;
    }
    const a = this.uvAt(dr.from);
    const b = this.uvAt(p);
    if (!a || !b) return;
    let d: Vec2 = [b[0] - a[0], b[1] - a[1]];
    if (dr.part.kind === "axis") d = dr.part.i === 0 ? [snap(d[0]), 0] : [0, snap(d[1])];
    else d = this.moveSnap(dr.refs, a, p, this.edit.moveFrom) ?? this.snapDrop(dr.refs, [snap(d[0]), snap(d[1])], p);
    this.applyGimbal(d, 0);
    this.app.ui.setLabel(p.x, p.y, this.dropOn ? "Joins here" : this.cursor?.label ? `${this.cursor.label} · ${fmtLen(Math.hypot(...d))}` : `${fmtLen(Math.hypot(...d))}  · type a value`);
  }

  /**
   * How far a drag of the gimbal's arrows or of the arrow off the plane goes at a time: the grid's size where it is
   * locked (Settings), else a round step for the zoom. (It went by the zoom with the grid locked too: what was moved
   * left the grid's lines.)
   */
  private moveStep(): number {
    const view = this.app.view;
    return settings.value.gridLocked && settings.value.gridStep > 0 ? settings.value.gridStep : niceStepOf(view.cam.worldPerPixel(view.height) * 4);
  }

  /** Move the gimbal's selection by d (sketch units) and/or rotate it about its centre. */
  private applyGimbal(d: Vec2, ang: number): void {
    const dr = this.sdrag;
    if (dr?.kind !== "gimbal") return;
    dr.last = { d, ang };
    const c = dr.center;
    const cs = Math.cos(ang);
    const sn = Math.sin(ang);
    this.moveRefs(dr.refs, (q) => {
      const x = q[0] - c[0];
      const y = q[1] - c[1];
      return [c[0] + x * cs - y * sn + d[0], c[1] + x * sn + y * cs + d[1]];
    });
    // (Points of a spline up off the plane: the gimbal stays up there with them as they slide.)
    const lift = this.liftable();
    const up = lift ? lift.reduce((s, q) => s + q.z0, 0) / lift.length : 0;
    const nrm = this.plane!.normal;
    const flat = sketchToWorld(this.plane!, [c[0] + d[0], c[1] + d[1]]).toArray() as Vec3;
    this.gimbal?.setCenter([flat[0] + nrm[0] * up, flat[1] + nrm[1] * up, flat[2] + nrm[2] * up]);
    // Copying: the originals stay where they were (drawn there while the copy moves).
    if (copyMode.on && this.dragBase) {
      this.clearOverlays();
      this.drawGhosts(this.dragBase.filter((e) => this.selected.has(e.id)), 0xc9d3e6);
    }
    // Move / Rotate: its window and the line at the bottom say how far, as it goes.
    if (this.kind === "move") this.showMoved();
  }

  /**
   * Move / Rotate: how far the picked curves have come by the handle since they were picked - across, up, and turned
   * (degrees). The numbers of its window and of the line at the bottom are counted from there: a handle dragged, they
   * follow it as it goes and stay at where it was let go; a number typed is where the curves are to be, in all. Kept
   * with what the curves were each time it was noted: undone and done again, they are where they were then and so are
   * the numbers; changed any other way since (other curves picked), it is nothing again.
   */
  private moveDone: { sig: string; d: Vec2; ang: number }[] = [];
  private moveSig(): string {
    return `${JSON.stringify(this.entities.filter((e) => this.selected.has(e.id)))}|${JSON.stringify(this.selPts)}`;
  }
  private movedSoFar(): { d: Vec2; ang: number } {
    const sig = this.kind === "move" && this.moveDone.length ? this.moveSig() : "";
    const m = sig ? [...this.moveDone].reverse().find((x) => x.sig === sig) : undefined;
    return m ? { d: m.d, ang: m.ang } : { d: [0, 0], ang: 0 };
  }
  /** A handle let go in Move: what it did is added to how far the curves have come. */
  private noteMoved(before: { d: Vec2; ang: number }, last: { d: Vec2; ang: number }): void {
    if (this.kind !== "move") return void (this.moveDone = []);
    this.moveDone = [...this.moveDone.slice(-99), { sig: this.moveSig(), d: [before.d[0] + last.d[0], before.d[1] + last.d[1]], ang: before.ang + (last.ang * 180) / Math.PI }];
  }
  /** The numbers Move shows: how far the curves have come, the drag under way, and what is typed to go further. */
  private moveTotals(): { dx: number; dy: number; rot: number } {
    const dr = this.sdrag?.kind === "gimbal" ? this.sdrag : null;
    const done = dr ? dr.before : this.movedSoFar();
    const tidy = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);
    return { dx: tidy(done.d[0] + (dr?.last.d[0] ?? 0) + this.edit.dx), dy: tidy(done.d[1] + (dr?.last.d[1] ?? 0) + this.edit.dy), rot: tidy(done.ang + (dr ? (dr.last.ang * 180) / Math.PI : 0) + this.edit.moveRot) };
  }
  /** Those numbers put into the window's boxes and the line's as they are (a box being typed in is left alone). */
  private showMoved(): void {
    const t = this.moveTotals();
    this.moveDlg?.querySelectorAll<HTMLInputElement>("input[data-k]").forEach((i) => {
      if (document.activeElement === i) return;
      const k = i.dataset.k as "dx" | "dy" | "rot";
      i.value = trimNum(k === "rot" ? t.rot : toDisplay(t[k]), 4);
    });
    this.app.ui.updatePanelValues([t.dx, t.dy, t.rot]);
  }

  /** Live: pull the given points to new places; constraints keep the rest consistent. */
  private moveRefs(refs: DragRef[], to: (q: Vec2) => Vec2, whole = false): void {
    if (!this.sketchId) return;
    const base = this.dragBase ?? this.entities;
    this.dragBase ??= base;
    // (A rectangle or polygon dragged whole: its corners pulled along with its centre, so what is joined to a corner
    // follows it.)
    const pulled = whole ? refs.flatMap((d) => [d, ...cornersOf(base, d)]) : refs;
    const r = solve(base, this.constraints, { drag: pulled.map((d) => ({ ref: d.ref, to: to(d.at) })) });
    // Somewhere the constraints can't follow: stay at the last good place
    // (unless the sketch was already off before the drag - then just follow).
    if (!r.ok && constraintError(base, this.constraints) < r.error) return;
    // A rectangle or polygon dragged by its side or centre moves whole: held by a corner (one drawn from the origin),
    // it stays where it is. (It turned and grew to keep that corner while its centre followed the pointer.)
    if (whole && refs.some((d) => d.ref.p === "c" && reshaped(base, r.entities, d.ref.e))) return;
    const id = this.sketchId;
    this.app.store.transient((doc) => {
      const f = doc.features.find((x) => x.id === id);
      if (f?.type === "sketch") f.entities = r.entities;
    });
    this.refreshGapDims();
  }

  private dragBase: SketchEntity[] | null = null;

  /** Only points of splines picked (no curve, no other point): those can go off the plane. Each with its height now. */
  private liftable(): { e: string; i: number; z0: number }[] | null {
    if (this.selected.size || !this.selPts.length) return null;
    const out: { e: string; i: number; z0: number }[] = [];
    for (const r of this.selPts) {
      const e = this.entities.find((x) => x.id === r.e);
      const m = /^k(\d+)$/.exec(r.p);
      // (Not a curve that follows a body's edge: that one is where the edge is.)
      if (e?.kind !== "spline" || !m || e.id.startsWith(LINKED)) return null;
      const i = Number(m[1]);
      if (i >= e.points.length) return null;
      out.push({ e: e.id, i, z0: splineHeights(e)?.[i] ?? 0 });
    }
    return out;
  }

  /** Those points `dz` higher than they began (shown as it goes; kept when the drag ends, or at once with `keep`). */
  private liftPoints(pts: { e: string; i: number; z0: number }[], dz: number, keep = false): void {
    if (!this.sketchId) return;
    const base = this.dragBase ?? this.entities;
    if (!keep) this.dragBase ??= base;
    const next = base.map((e) => {
      const mine = pts.filter((q) => q.e === e.id);
      if (e.kind !== "spline" || !mine.length) return e;
      const z = e.z && e.z.length === e.points.length ? [...e.z] : e.points.map(() => 0);
      for (const q of mine) z[q.i] = Math.round((q.z0 + dz) * 1e9) / 1e9;
      // (All of it back on the plane: a flat spline again, as it was drawn.)
      const { z: _was, ...flat } = e;
      return z.some((v) => Math.abs(v) > 1e-12) ? { ...e, z } : (flat as SketchEntity);
    });
    if (keep) return this.commit(next);
    const id = this.sketchId;
    this.app.store.transient((doc) => {
      const f = doc.features.find((x) => x.id === id);
      if (f?.type === "sketch") f.entities = next;
    });
  }

  /** A single point being dragged onto another point: where it would join (Coincident on release). */
  private dropOn: PointRef | null = null;

  /**
   * One point dragged near another curve's point: it snaps exactly onto it
   * (and joins it when let go). Returns the drag offset to use.
   */
  /** Which pick the pivot (edit.moveFrom) was set for. */
  private pivotFor = "";
  /** Move's Set pivot is on: taps and the gimbal (its dot and its arrows) move the pivot only, till Done. */
  private pivotEdit = false;

  /** While curves or points are moved: the sketch without them, for snapping (they can't catch on themselves). */
  private snapEnts: SketchEntity[] | null = null;

  private startDragSnap(refs: DragRef[]): void {
    const moving = new Set(refs.map((r) => r.ref.e));
    this.snapEnts = this.entities.filter((e) => !moving.has(e.id));
  }

  /**
   * Moving curves or points: the point of them nearest where they were grabbed is caught by the object snaps
   * (AutoCAD's OSNAP, with its tracking lines), the snap mark and guide lines shown as when drawing. The move that
   * puts it there, or null when nothing catches it (the plain move goes on, on the grid).
   */
  private moveSnap(refs: DragRef[], from: Vec2, p: ToolPointer, held?: Vec2): Vec2 | null {
    let base = held ?? refs[0]?.at;
    if (!held) for (const r of refs) if (base && Math.hypot(r.at[0] - from[0], r.at[1] - from[1]) < Math.hypot(base[0] - from[0], base[1] - from[1])) base = r.at;
    const s = base ? this.snapAt(p) : null;
    if (!s || !s.label || !base) {
      if (this.cursor) {
        this.cursor = null;
        this.refreshPreview(p);
      }
      return null;
    }
    this.dropOn = refs.length === 1 ? (s.ref ?? null) : null;
    this.cursor = s;
    this.refreshPreview(p);
    return [s.uv[0] - base[0], s.uv[1] - base[1]];
  }

  private snapDrop(refs: DragRef[], d: Vec2, p: ToolPointer): Vec2 {
    this.dropOn = null;
    if (refs.length !== 1 || !this.plane) return d;
    const r0 = refs[0];
    const base = this.dragBase ?? this.entities;
    const tol = Math.max(12, p.tol);
    let best: { q: Vec2; ref: PointRef; dist: number } | null = null;
    for (const e of base) {
      if (e.id === r0.ref.e) continue;
      for (const q of pointsOf(e)) {
        // Already on it (joined before the drag): not a new place to drop.
        if (Math.hypot(q.at[0] - r0.at[0], q.at[1] - r0.at[1]) < 1e-9) continue;
        const sc = this.app.view.toScreen(sketchToWorld(this.plane, q.at));
        if (!sc) continue;
        const dist = Math.hypot(sc[0] - p.x, sc[1] - p.y);
        if (dist < tol && (!best || dist < best.dist)) best = { q: q.at, ref: { e: e.id, p: q.p }, dist };
      }
    }
    if (!best) return d;
    this.dropOn = best.ref;
    return [best.q[0] - r0.at[0], best.q[1] - r0.at[1]];
  }

  private endGeometryDrag(): void {
    this.snapEnts = null;
    if (this.sdrag?.kind === "setPivot") {
      this.sdrag = null;
      this.cursor = null;
      this.app.ui.setLabel(0, 0, null);
      this.gimbal?.setHot(null);
      this.refreshPreview();
      this.updatePanel();
      return this.refreshGimbal();
    }
    const gdrag = this.sdrag?.kind === "gimbal" ? this.sdrag : null;
    // The point moved from goes along with the curves (the gimbal stays on it); a target set before is done with.
    if (this.sdrag?.kind === "gimbal" && this.edit.moveFrom && !copyMode.on) {
      const [dx, dy] = this.sdrag.last.d;
      this.edit.moveFrom = [this.edit.moveFrom[0] + dx, this.edit.moveFrom[1] + dy];
      this.edit.moveTo = undefined;
    }
    if (this.cursor) {
      this.cursor = null;
      this.refreshPreview();
    }
    // Copy on: the moved curves become copies; the originals go back where they were.
    if (this.sdrag?.kind === "gimbal" && copyMode.on && this.dragBase) {
      const base = this.dragBase;
      const moved = this.entities.filter((e) => this.selected.has(e.id));
      const copies = moved.map((e) => ({ ...e, id: uid() }));
      this.sdrag = null;
      this.dragBase = null;
      this.typing.reset();
      this.app.ui.setLabel(0, 0, null);
      // (The copy keeps what held its curves together: joined corners, level and upright lines, sizes.)
      const all = [...base, ...copies];
      this.commit(all, [...this.constraints, ...copiedConstraints(this.constraints, new Map(moved.map((e, i) => [e.id, copies[i].id])), all, uid)]);
      // The copies are selected: the next drag copies them again.
      this.selected = new Set(copies.map((e) => e.id));
      this.selPts = [];
      this.gimbal?.setHot(null);
      this.selectionChanged();
      // (Move's numbers: how far the copy is from what it was copied from.)
      if (gdrag) (this.noteMoved(gdrag.before, gdrag.last), this.updatePanel());
      return;
    }
    if (this.sdrag?.kind === "pivot") {
      this.sdrag = null;
      this.app.ui.setLabel(0, 0, null);
      this.gimbal?.setHot(null);
      return this.refreshGimbal();
    }
    const moved = this.sdrag && (this.sdrag.kind === "points" || this.sdrag.kind === "gimbal") ? this.sdrag.refs : [];
    const drop = this.dropOn;
    this.dropOn = null;
    this.sdrag = null;
    this.dragBase = null;
    this.typing.reset();
    this.app.ui.setLabel(0, 0, null);
    // Dropped onto another point: they're joined (Coincident) - if the constraints allow it.
    if (drop && moved.length === 1) {
      const c: SketchConstraint = { id: uid(), type: "coincident", pts: [moved[0].ref, drop] };
      const res = addStrict(this.entities, this.constraints, [c]);
      if (res.ok) {
        this.commit(res.result.entities, res.constraints);
        this.app.ui.toast("Joined (coincident)");
      } else this.commit(this.entities);
    } else this.commit(this.entities);
    // One undo step for the whole drag.
    this.gimbal?.setHot(null);
    this.refreshGimbal();
    // Move's numbers stay at where the handle was let go.
    if (gdrag && this.kind === "move") (this.noteMoved(gdrag.before, gdrag.last), this.updatePanel());
  }

  /** The sketch gimbal sits at the centre of the selection (Select tool only). */
  private scaleGimbal: Gimbal | null = null;
  private scaleDrag: { from: ToolPointer; part: GimbalPart; f0: number; center: Vec2; size: number } | null = null;

  /** Scale tool: cube handles on the selection - drag one out or in to scale (or type the factor). */
  private refreshScaleGimbal(): void {
    const sel = this.entities.filter((e) => this.selected.has(e.id));
    const show = this.kind === "scale" && this.phase === "draw" && sel.length > 0 && !this.scaleDrag;
    if (!show) {
      if (!this.scaleDrag) {
        this.scaleGimbal?.dispose();
        this.scaleGimbal = null;
      }
      return;
    }
    const plane = this.plane!;
    this.scaleGimbal ??= new Gimbal(this.app.view, { axes: [plane.xDir, planeY(plane), plane.normal], parts: (q) => q.kind === "center" || (q.kind === "axis" && q.i < 2), cubes: true });
    this.scaleGimbal.setCenter(sketchToWorld(plane, centroidOf(sel)).toArray() as Vec3);
  }

  private startScaleDrag(p: ToolPointer): boolean {
    const part = this.scaleGimbal?.hit(p);
    if (!part || !this.scaleGimbal || !this.plane) return false;
    const sel = this.entities.filter((e) => this.selected.has(e.id));
    const c = centroidOf(sel);
    // How big the selection is (from its centre): the drag is measured against it.
    const size = Math.max(1e-6, ...sel.flatMap((e) => entityPolylines(e).flat()).map((q) => Math.hypot(q[0] - c[0], q[1] - c[1])));
    this.scaleDrag = { from: p, part, f0: this.edit.factor, center: c, size };
    this.scaleGimbal.setHot(part);
    return true;
  }

  private dragScale(p: ToolPointer): void {
    const dr = this.scaleDrag!;
    const view = this.app.view;
    const plane = this.plane!;
    let d: number;
    if (dr.part.kind === "axis") {
      const dir = dr.part.i === 0 ? plane.xDir : planeY(plane);
      d = axisDrag(view, sketchToWorld(plane, dr.center).toArray() as Vec3, dir, dr.from, p);
    } else d = (dr.from.y - p.y) * view.cam.worldPerPixel(view.height); // centre: up grows, down shrinks
    let f = Math.max(0.01, dr.f0 * (1 + d / dr.size));
    if (!p.shift) f = Math.max(0.01, Math.round(f * 100) / 100);
    this.edit.factor = f;
    this.app.ui.updatePanelValues([f]);
    this.app.ui.setLabel(p.x, p.y, `×${f}`);
    this.refreshPreview();
  }

  private refreshGimbal(): void {
    this.refreshScaleGimbal();
    // Select and Move/Rotate: a gimbal on the selection (drag to move or turn it).
    const show = (this.kind === "select" || this.kind === "move") && this.phase === "draw" && (this.selected.size > 0 || this.selPts.length > 0) && !this.onlyEdges && !this.sdrag;
    if (!show) {
      this.gimbal?.dispose();
      this.gimbal = null;
      // Hidden while dragging too, so it doesn't jump around.
      this.copyToggle?.dispose();
      this.copyToggle = null;
      this.clearQuick();
      return;
    }
    const refs = this.dragRefs(this.selected, this.selPts);
    if (!refs.length) return;
    let c: Vec2 = [refs.reduce((s, r) => s + r.at[0], 0) / refs.length, refs.reduce((s, r) => s + r.at[1], 0) / refs.length];
    // A single line rotates about its chosen pivot (middle by default).
    const line = this.singleLine();
    if (line) {
      const t = this.pivotT?.line === line.id ? this.pivotT.t : 0.5;
      c = [line.a[0] + (line.b[0] - line.a[0]) * t, line.a[1] + (line.b[1] - line.a[1]) * t];
    }
    // A pivot set (the centre dot moved, or Move's From point): the gimbal is on it - the curves are held by that
    // point (a drag catches it on the snaps) and turned about it. Picked again (other curves): back to their middle.
    const key = [...this.selected].sort().join() + "|" + this.selPts.map(refKey).sort().join();
    if (this.pivotFor !== key) {
      this.pivotFor = key;
      if (!this.sdrag) this.edit.moveFrom = this.edit.moveTo = undefined;
    }
    if (this.edit.moveFrom) c = [...this.edit.moveFrom] as Vec2;
    const plane = this.plane!;
    // Points of a spline: the arrow off the plane too, and the gimbal where they are (up off the plane with them).
    const lift = this.liftable();
    if (this.gimbal && this.gimbalLifts !== !!lift) {
      this.gimbal.dispose();
      this.gimbal = null;
      this.copyToggle?.dispose();
      this.copyToggle = null;
    }
    // (Said once as the arrow comes: seen straight on, it points at the eye and can't be dragged.)
    if (lift && !this.gimbalLifts) this.setHint("A spline's point can leave the plane: turn the view and drag the third arrow, or type its Height.");
    else if (!lift && this.gimbalLifts) this.setHint();
    this.gimbalLifts = !!lift;
    this.gimbal ??= new Gimbal(this.app.view, { axes: [plane.xDir, planeY(plane), plane.normal], parts: lift ? (p) => IN_PLANE(p) || (p.kind === "axis" && p.i === 2) : IN_PLANE });
    const g = this.gimbal;
    this.copyToggle ??= new CopyToggle(this.app.view, () => g.origin);
    const up = lift ? lift.reduce((s, q) => s + q.z0, 0) / lift.length : 0;
    const centre = sketchToWorld(plane, c).toArray() as Vec3;
    const at: Vec3 = [centre[0] + plane.normal[0] * up, centre[1] + plane.normal[1] * up, centre[2] + plane.normal[2] * up];
    this.gimbal.setCenter(at);
    this.showQuick(at);
  }

  /** Quick actions beside the picked curves and points (the gimbal moves them): Construction / Regular, Delete. */
  private quick: QuickActions | null = null;
  private quickSig = "";

  private showQuick(at: Vec3): void {
    // (Switched off in Settings: none - nor are the constraints that fit worked out each time the gimbal is placed.)
    if (!settings.value.quickButtons) return this.clearQuick();
    const sel = this.entities.filter((e) => this.selected.has(e.id));
    const cons = sel.length > 0 && sel.every((e) => e.construction);
    // (Made again only when the pick, its type or its place changed: this runs while it is dragged.)
    // (And when a constraint is put on or taken off: its button's list says which are on.)
    const sig = `${this.kind}|${[...this.selected].join()}|${this.selPts.map((r) => r.e + r.p).join()}|${cons}|${at.map((v) => v.toFixed(4)).join()}|${this.constraints.map((c) => c.id).join()}`;
    if (sig === this.quickSig && this.quick) return;
    this.clearQuick();
    this.quickSig = sig;
    // The constraints that fit what is picked (the same as on the line), a tap away beside it.
    const chips = this.constraintChips().flatMap((p) => (p.type === "chips" ? p.chips : []));
    const constraints: ToolItem[] = chips.length
      ? [{ id: "constraints", label: "Constraints", icon: "constraints", children: chips.map((c, i): ToolItem => ({ id: `constraint-${i}`, label: c.label, icon: "constraints", glyph: c.glyph, active: !!c.on, run: () => c.onClick() })) }]
      : [];
    const items: ToolItem[] = [
      ...(sel.length ? [{ id: "construction", label: cons ? "Regular" : "Construction", icon: cons ? "line" : "lineDashed", run: () => this.toggleConstruction() } as ToolItem] : []),
      ...(sel.length && this.kind !== "move" ? [{ id: "move", label: "Move", icon: "move", run: () => this.setKind("move") } as ToolItem] : []),
      ...constraints,
      // One line picked: a variable made of its length (as the fx in its length box does), a tap away.
      ...(this.kind === "select" && this.selected.size === 1 && sel.length === 1 && sel[0].kind === "line" && !this.selPts.length ? [{ id: "variable", label: "Variable", icon: "variable", run: () => void this.lengthToVariable() } as ToolItem] : []),
      { id: "delete", label: "Delete", icon: "trash", run: () => this.deleteSelected() },
    ];
    this.quick = QuickActions.show(this.app.view, sel.length ? "curve" : "point", items, at, { gap: 110 });
    this.joinQuick();
  }

  /** The picked line's length made a variable: the window asks its name, and the length follows it from then on. */
  private async lengthToVariable(): Promise<void> {
    const id = this.selected.size === 1 ? [...this.selected][0] : undefined;
    const e = this.entities.find((x) => x.id === id);
    if (!id || e?.kind !== "line") return;
    const name = await createVariable(this.app, trimNum(toDisplay(sizeOfEntity(e, "length")), 3));
    const v = name ? evaluate(name, "length") : null;
    if (!name || v === null || !(v > 0)) return;
    // (A line that has its length set already: that dimension takes the variable.)
    const has = this.constraints.find((c) => c.type === "dim" && c.prop === "length" && c.curves?.length === 1 && c.curves[0] === id);
    if (has) return void this.typeConstraintValue(has.id, name);
    this.refreshPickBox();
    if (this.pickBox?.id !== id) return;
    this.pickBox.typed = { v, text: name };
    this.applyPickBox();
  }

  private clearQuick(): void {
    this.quick?.dispose();
    this.quick = null;
    this.quickSig = "";
  }

  /** Quick buttons switched on or off in Settings: the ones beside what is picked are made again, or go. */
  quickSwitched(): void {
    this.clearQuick();
    this.refreshGimbal();
    const sel = this.regionArrow?.sel;
    const src = sel && sourcesOf(this.app, sel)[0];
    if (sel && src) this.showRegionQuick(sel, src, sourceFrame(this.app, src));
  }

  /**
   * Left-drag on empty space: window selection of the curves entirely inside
   * the box (a drag never orbits in a sketch - that's the right button).
   */
  box(a: { x: number; y: number }, b: { x: number; y: number }, final: boolean, add: boolean): void {
    if (!final || this.phase !== "draw" || !this.plane || this.pts.length) return;
    if (this.kind !== "select" && !this.isSelectionTool()) return;
    const [x0, x1] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
    const [y0, y1] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
    const inside = (q: Vec2) => {
      const s = this.app.view.toScreen(sketchToWorld(this.plane!, q));
      return !!s && s[0] >= x0 && s[0] <= x1 && s[1] >= y0 && s[1] <= y1;
    };
    // Whatever the box touches is picked - a curve does not have to be all inside it.
    const cuts = (p: [number, number], q: [number, number]): boolean => {
      // (A piece of a curve crosses the box when it crosses one of its four sides.)
      const side = (ax: number, ay: number, bx: number, by: number) => {
        const d = (q[0] - p[0]) * (by - ay) - (q[1] - p[1]) * (bx - ax);
        if (Math.abs(d) < 1e-12) return false;
        const s = ((ax - p[0]) * (by - ay) - (ay - p[1]) * (bx - ax)) / d;
        const u = ((ax - p[0]) * (q[1] - p[1]) - (ay - p[1]) * (q[0] - p[0])) / d;
        return s >= 0 && s <= 1 && u >= 0 && u <= 1;
      };
      return side(x0, y0, x1, y0) || side(x1, y0, x1, y1) || side(x1, y1, x0, y1) || side(x0, y1, x0, y0);
    };
    const touched = (poly: Vec2[]): boolean => {
      const s = poly.map((q) => this.app.view.toScreen(sketchToWorld(this.plane!, q)));
      if (poly.some(inside)) return true;
      for (let i = 0; i + 1 < s.length; i++) if (s[i] && s[i + 1] && cuts(s[i] as [number, number], s[i + 1] as [number, number])) return true;
      return false;
    };
    const picked = this.entities.filter((e) => entityPolylines(e).some(touched)).map((e) => e.id);
    if (!add) {
      this.selected.clear();
      this.selPts = [];
    }
    for (const id of picked) if (!this.selected.has(id)) (this.selected.add(id), this.pickSeq.set(id, ++this.seq));
    this.selectionChanged();
  }

  /** Ctrl + A: every curve of the sketch (the drawing tool put down for Select, nothing half drawn). */
  selectAll(): boolean {
    if (this.phase !== "draw" || !this.plane || !this.entities.length) return false;
    if (this.pts.length) this.resetDrawing();
    if (this.kind !== "select" && !this.isSelectionTool()) this.setKind("select");
    this.selPts = [];
    for (const e of this.entities) if (!this.selected.has(e.id)) (this.selected.add(e.id), this.pickSeq.set(e.id, ++this.seq));
    this.selectionChanged();
    return true;
  }

  /** Right-click: end the current chain/shape (and keep what's drawn). */
  /** Nothing at work: no drawing tool on, nothing half done or picked (Repeat may start the last tool). */
  idle(): boolean {
    return this.kind === "select" && !this.pts.length && !this.filletEdit && !(this.edit.offsetOf || this.edit.extendFrom || this.edit.alignFrom || this.edit.filletFrom || this.edit.pivot || this.edit.picking || this.edit.refA) && !this.selConstraint && this.selected.size === 0 && this.selPts.length === 0;
  }

  context(p?: ToolPointer): void {
    // 3D Sketch: the line under way ends there - the tool stays on, the next tap starts another.
    if (this.kind === "bodyDraw" && (this.bd || this.bdClosed)) {
      this.bdClosed = false;
      this.endBodyLine();
      this.updatePanel();
      return this.setHint();
    }
    if (this.kind === "spline" && this.pts.length >= 2) return this.finishSpline(false);
    if (this.pts.length) return this.resetDrawing();
    // Right-click on empty space, in any tool: let go of everything picked
    // (selection, a half-done Offset / Extend / Fillet / Align, a Pattern centre).
    if (!p || !this.curveAt(p)) {
      // Each right-click goes one step back: what's picked or half done, then
      // the drawing tool (back to Select), then out of the sketch.
      const pending = !!this.filletEdit || !!(this.edit.offsetOf || this.edit.extendFrom || this.edit.alignFrom || this.edit.filletFrom || this.edit.pivot || this.edit.picking || this.edit.refA) || !!this.selConstraint || this.selected.size > 0 || this.selPts.length > 0;
      if (!pending) {
        if (this.kind !== "select") return this.setKind("select");
        // (Set so in Settings › Controls: over nothing, the last drawing tool again - as a drawing program's right button.)
        if (settings.value.repeatOnRight && this.app.repeatCommand?.()) return;
        return this.app.setTool(null);
      }
      if (this.filletEdit) this.cancelFillet();
      this.edit.offsetOf = this.edit.offsetEdge = this.edit.extendFrom = this.edit.alignFrom = this.edit.filletFrom = undefined;
      this.edit.pivot = undefined;
      this.edit.picking = undefined;
      // Scale by reference: its points go too (and a factor only they had set).
      if (this.edit.refA) ((this.edit.refA = this.edit.refB = undefined), (this.edit.factor = 1), this.refreshRefDim(), this.refreshPreview());
      if (this.selConstraint) this.deselectConstraint();
      this.clearSelection();
      this.setHint();
      return;
    }
    if (this.selected.size || this.selPts.length) this.clearSelection();
  }

  /**
   * Pen only (Settings > Touch): a finger's tap while the pen draws. A drawing tool stays on and the finger picks
   * the curve it lands on (as Select would); a chain being drawn is left alone. Tools that work on what is picked
   * (Move, Mirror...) and Select take it as any tap.
   */
  fingerTap(p: ToolPointer, count: number): void {
    if (this.phase !== "draw" || this.kind === "select" || this.kind === "bodyDraw" || this.isSelectionTool() || this.edit.picking) return this.tap(p, count);
    if (this.pts.length) return;
    // Empty space: only what is picked is let go - the drawing tool stays (tapSelect put it away for Select).
    if (!this.curveAt(p)) return void ((this.selected.size || this.selPts.length) && this.clearSelection());
    this.tapSelect(p, count);
  }

  tap(p: ToolPointer, count: number): void {
    if (this.phase === "plane") return this.pickPlane(p);
    if (this.kind === "bodyDraw") return this.tapBodyPoint(p, count);
    // A double tap on something drawn, with the sketch seen at a slant: the view turns to face the sketch.
    if (count === 2 && this.plane && !this.pts.length && this.curveAt(p)) {
      const d = this.app.view.cam.viewDir();
      const n = this.plane.normal;
      if (Math.abs(d.x * n[0] + d.y * n[1] + d.z * n[2]) < 0.999) this.app.view.cam.lookAlong(this.lookFrom(), this.lookAcross(this.lookFrom()));
    }
    if (this.edit.picking) return this.pickForEdit(p);
    // Text: the curve it should run along.
    if (this.kind === "text" && this.textPickPath) {
      const c = this.curveAt(p);
      if (!c) return this.app.ui.toast("Tap a curve of this sketch for the text to run along");
      this.textPickPath = false;
      this.textPath = c.id;
      this.setHint("Type the text on the line at the bottom, then tap Done. Align sets where along the curve it stands.");
      this.updatePanel();
      return this.refreshPreview();
    }
    // A tap on the gimbal (an arrow, the ring, its dot) of the curves picked: Move with its window, as Fusion's - not
    // a tap through it on the drawing (it picked the shape under it, its outline lit blue).
    // (A spline's Add point / Remove point waiting for its tap: that tap, not the gimbal over the spline.)
    if (this.kind === "select" && this.splineEdit && this.tapSplineEdit(p)) return;
    if (this.kind === "select" && this.blockPlace && this.tapBlockPlace(p)) return;
    if (this.phase === "draw" && this.gimbal?.hit(p) && (this.selected.size || this.selPts.length)) {
      if (this.kind === "select") this.setKind("move");
      return;
    }
    // A linear pattern's arrow, tapped: the copies run that way. (No drag needed - and tapped again on another
    // arrow, they run that way instead: the tap used to apply the pattern as it stood.)
    if (this.kind === "patternLinear" && this.selected.size) {
      const k = this.patArrowAt(p);
      if (k !== null) return this.pointPattern(k);
    }
    // A tap on empty space finishes what's waiting for Apply (like elsewhere).
    // (Not while a turn still needs its centre: that tap is the centre.)
    const needsCentre = (this.kind === "rotate" || this.kind === "patternCircular") && !this.edit.pivot;
    if (this.isSelectionTool() && this.selected.size && this.transformPending() && !needsCentre && !this.curveAt(p) && !p.shift) {
      this.applyTransform();
      // Done with it: nothing left selected, so the next empty tap doesn't do it again.
      return this.clearSelection();
    }
    // A constraint mark, with nothing of the drawing under the tap: select that constraint.
    if (this.kind === "select" && !this.curveAt(p)) {
      const c = this.glyphs?.hitAt(p.x, p.y);
      if (c) return this.selectConstraint(c);
    }
    switch (this.kind) {
      case "select":
      case "move":
      case "scale":
      case "patternLinear":
        return this.tapSelect(p, count);
      case "patternCircular":
      case "rotate":
        // With curves selected and no centre yet, the tap places the centre (snapping to points).
        if (this.selected.size && !this.edit.pivot && !p.shift) {
          const s = this.snap(p);
          if (s) this.edit.pivot = s.uv;
          this.updatePanel();
          this.refreshPreview();
          return this.setHint(this.kind === "rotate" ? "Set the angle, then Apply. Tap the Center field to move the centre." : "Set the count and angle, then Apply. Tap the Center field to move the centre.");
        }
        return this.tapSelect(p, count);
      case "mirror":
        return this.tapSelect(p, count);
      case "delete":
        return this.tapCurve(p, (id) => this.commit(this.entities.filter((e) => e.id !== id)));
      case "trim":
        if (memory.trim === "join") return this.tapCurve(p, (id, uv) => this.tapJoin(id, uv));
        return this.tapCurve(p, (id, uv) => this.tapTrim(id, uv));
      case "align":
        return this.tapCurve(p, (id, uv) => this.tapAlign(id, uv));
      case "extend":
        return this.tapCurve(p, (id, uv) => this.tapExtend(id, uv));
      case "split":
        return this.tapCurve(p, (id, uv) => this.tapSplit(id, uv, p.shift || memory.split === "point"));
      case "join":
        return this.tapCurve(p, (id, uv) => this.tapJoin(id, uv));
      case "break":
        return this.tapCurve(p, (id, uv) => this.tapBreak(id, uv));
      case "dimension":
        return this.tapDimension(p);
      case "fill": {
        // Inside a closed shape: it is filled at once, as the pattern is set now - one tap, and its sizes can be
        // changed after. (It took a second tap, on Apply, for the pattern to stay.) One with a pattern already:
        // that pattern, to change.
        const uv = this.uvAt(p);
        const region = uv && this.fillRegionAt(uv);
        if (!uv || !region) return void this.app.ui.toast("Tap inside a closed shape");
        const had = (this.sketch?.fills ?? []).find((f) => this.fillRegionAt(f.at)?.index === region.index);
        if (had) {
          // (Its sizes as shares of the shape: one made in mm is shown as what that comes to.)
          const k = had.rel ? 1 : 1 / fillUnit(region);
          Object.assign(fillMemory, { kind: had.kind, spacing: had.spacing * k, angle: had.angle, size: had.size * k, rel: true });
          this.fillAt = had.at;
          this.fillId = had.id;
          this.updatePanel();
          this.refreshPreview();
          return this.setHint("Change its pattern or its sizes: it follows at once. Or Remove pattern.");
        }
        this.fillAt = uv;
        this.fillId = uid();
        // (Not put in - too fine, or nothing fits: said, and it is this shape's still, once a size is changed.)
        if (!this.applyFill()) (this.updatePanel(), this.refreshPreview());
        return;
      }
      case "offset":
        // The face's own edge too (it isn't a curve of the sketch the view picks) -
        // also when an offset of it made before runs close by and the tap is
        // nearer the edge (a second lip line 2 mm further in).
        {
          // (Edge, with an offset set up: another edge tapped goes with it.)
          if (this.addOffsetEdge(p)) return;
          const c = this.curveAt(p);
          const o = this.outlineAt(p);
          const link = c?.id.startsWith("lnk-") ? this.boundary.find((x) => x.id === c.id) : undefined;
          const nearer = o && link && o.d <= distanceTo(link, o.uv);
          if (o && (!c || nearer)) {
            this.edit.offsetMore = undefined;
            this.edit.offsetAt = o.uv;
            this.edit.offsetOf = o.e.id;
            memory.offset = this.inward(Math.abs(defaultOffset(o.e)));
            const under = this.app.view.pick(p.x, p.y, { profiles: false, planes: false, axes: false, curves: false, edgeTolPx: p.tol });
            this.outlineEdge = under?.kind === "edge" ? { body: under.body, edge: under.edge } : null;
            this.lightEdges(this.outlineEdge);
            this.edit.offsetEdge = undefined;
            this.updatePanel();
            this.refreshPreview();
            return;
          }
          // An edge of a body that is no curve of this sketch (the sketch is on a plane, or the edge is another
          // face's): tapped, it is offset all the same - its curve comes in as a dashed guide that follows it.
          // (Its dashed guide from an offset made before counts as the edge, not as a curve of the sketch.)
          if (!c || this.entities.some((e) => e.id === c.id && e.construction)) {
            const hit = this.app.view.pick(p.x, p.y, { profiles: false, planes: false, axes: false, curves: false, edgeTolPx: p.tol });
            if (hit?.kind === "edge") return this.offsetFromEdge({ body: hit.body, edge: hit.edge }, this.uvAt(p) ?? undefined);
          }
        }
        return this.tapCurve(p, (id, uv) => {
          this.edit.offsetMore = undefined;
          // An offset of the face's edge, offset again: another offset of that same edge, this much further from it
          // - it follows the face too. (It was
          // refused: "an offset of the face's edge already".)
          if (id.startsWith("lnk-")) {
            const link = this.sketch?.outlineOffsets?.find((l) => id.startsWith(`lnk-${l.id}-`));
            const e = this.boundary.find((x) => x.id === id);
            if (!link || !e) return this.app.ui.toast("That line can't be offset here");
            this.edit.offsetLink = link;
            this.edit.offsetOf = id;
            this.edit.offsetAt = uv;
            this.edit.offsetEdge = this.edit.offsetGrip = undefined;
            // (Further from the edge, the way the first offset went.)
            memory.offset = (link.distance < 0 ? -1 : 1) * Math.abs(defaultOffset(e));
            this.lightEdges(null);
            this.updatePanel();
            this.refreshPreview();
            return this.setHint("Another offset of the same edge: set how much further, then Apply. Flip: the other side.");
          }
          // The face's own edge: its whole outline, offset inward to start, and
          // linked - it's made again from the face when the face changes.
          if (id.startsWith("bnd-")) {
            const e = this.outline.find((x) => x.id === id);
            this.edit.offsetAt = uv;
            this.edit.offsetOf = id;
            if (e) memory.offset = this.inward(Math.abs(defaultOffset(e)));
          } else {
            // A tenth of the curve tapped (keeping the side it went last time).
            const e = this.entities.find((x) => x.id === id);
            if (e) memory.offset = (memory.offset < 0 ? -1 : 1) * defaultOffset(e);
            this.edit.offsetGrip = uv;
          }
          this.edit.offsetOf = id;
          this.edit.offsetEdge = undefined;
          this.lightEdges(null);
          this.updatePanel();
          this.refreshPreview();
          if (memory.offsetMode === "edge") this.setHint("Set the distance (Flip for the other side). Tap more edges to offset them with it; then the tick.");
        });
      case "fillet":
        return this.tapFillet(p);
      case "project":
        return this.tapProject(p);
    }
    if (this.kind === "circle" && (memory.circle === "tan2" || memory.circle === "tan3")) return this.tapTangentCircle(p);
    if (conLine(this.kind)) return this.tapConLine(p);
    const s = this.snap(p);
    if (!s) return;
    this.cursor = s;
    this.addPoint(s.uv, count);
  }

  /** Line › Bisector, through a point, tangent: what was tapped so far (a curve, or a point - with what it snapped to). */
  private conPicks: { id?: string; uv: Vec2; ref?: PointRef }[] = [];

  /**
   * Line › Bisector / Parallel, Perpendicular or At an angle through a point / Tangent from a point / Tangent to
   * two: each tap a curve or a point, as the way asks; the last one makes the line, held to what it came from.
   */
  private tapConLine(p: ToolPointer): void {
    const way = memory.line as ConLine;
    const step = this.conPicks.length;
    // What this tap must be: a line, a circle or arc, or a point.
    const wants: "line" | "round" | "point" = way === "bisector" ? "line" : way === "tan2" ? "round" : way === "tanPoint" ? (step === 0 ? "point" : "round") : step === 0 ? "line" : "point";
    if (wants === "point") {
      const s = this.snap(p);
      if (!s) return;
      this.conPicks.push({ uv: s.uv, ref: s.ref });
    } else {
      const c = this.curveAt(p);
      const e = c && this.entities.find((x) => x.id === c.id);
      const ok = e && (wants === "line" ? e.kind === "line" : e.kind === "circle" || e.kind === "arc");
      if (!c || !ok) return this.app.ui.toast(wants === "line" ? "Tap a line" : "Tap a circle or arc");
      if (this.conPicks.some((q) => q.id === c.id)) return this.app.ui.toast("That one is picked already: tap another");
      this.conPicks.push({ id: c.id, uv: c.uv });
    }
    if (this.conPicks.length < 2) {
      this.updatePanel();
      this.refreshPreview();
      return;
    }
    const [q0, q1] = this.conPicks;
    this.conPicks = [];
    const out =
      way === "bisector"
        ? bisectorLine(this.entities, q0.id!, q0.uv, q1.id!, q1.uv, uid)
        : way === "tan2"
          ? tangentLine(this.entities, null, [q0.id!, q1.id!], [q0.uv, q1.uv], uid)
          : way === "tanPoint"
            ? tangentLine(this.entities, q0.uv, [q1.id!], [q1.uv], uid)
            : lineThrough(this.entities, q0.id!, q1.uv, way === "parallel" ? "parallel" : way === "perp" ? "perpendicular" : "angle", memory.conAngle, uid);
    if (!out) {
      this.updatePanel();
      return this.app.ui.toast(way === "bisector" ? "Those lines run side by side: no angle to halve" : way === "tanPoint" ? "That point is inside the circle: no line from it touches it" : way === "tan2" ? "No line touches both there" : "No line could be made there");
    }
    // The point it starts from, held where it was caught (an end, a centre).
    const through = way === "tanPoint" ? q0 : way === "parallel" || way === "perp" || way === "angle" ? q1 : null;
    const cs = [...out.constraints];
    if (through?.ref) cs.push({ id: uid(), type: "coincident", pts: [{ e: out.line.id, p: "a" }, through.ref] });
    this.commitAdd([out.line], cs);
    this.updatePanel();
    this.refreshPreview();
  }

  /** Circle › Touching 2 / Touching 3: the curves tapped so far (each where it was tapped). */
  private tanPicks: { id: string; uv: Vec2 }[] = [];

  /**
   * Circle › Touching 2 (its radius on the card) or Touching 3: each tap a line, arc or circle for it to touch, near
   * where it should touch; the last one makes it, Tangent to each.
   */
  private tapTangentCircle(p: ToolPointer): void {
    const c = this.curveAt(p);
    const e = c && this.entities.find((x) => x.id === c.id);
    if (!c || !e || !["line", "arc", "circle"].includes(e.kind)) return this.app.ui.toast("Tap a line, arc or circle for the circle to touch");
    if (this.tanPicks.some((q) => q.id === c.id)) return this.app.ui.toast("That one is picked already: tap another");
    this.tanPicks.push(c);
    const need = memory.circle === "tan2" ? 2 : 3;
    if (this.tanPicks.length < need) {
      this.updatePanel();
      this.refreshPreview();
      return;
    }
    const picks = this.tanPicks;
    this.tanPicks = [];
    this.conPicks = [];
    const n = picks.length;
    const g: Vec2 = [picks.reduce((s, q) => s + q.uv[0], 0) / n, picks.reduce((s, q) => s + q.uv[1], 0) / n];
    const gr = picks.reduce((s, q) => s + Math.hypot(q.uv[0] - g[0], q.uv[1] - g[1]), 0) / n / 2;
    const out = tangentCircle(this.entities, picks.map((q) => q.id), { c: g, r: gr || memory.tanR }, need === 2 ? memory.tanR : undefined, uid);
    if (!out) {
      this.updatePanel();
      return this.app.ui.toast(need === 2 ? "No circle of that radius touches both: change the radius, or tap them nearer where it should touch" : "No circle touches all three there: tap them nearer where it should touch");
    }
    this.commitAdd([out.circle], out.constraints);
    this.updatePanel();
    this.refreshPreview();
  }

  /**
   * Text placed, its box not focused yet, or a size being typed while drawing (25 in, 2*wall): a letter typed now is
   * the text's (see key), not a shortcut.
   */
  get takesText(): boolean {
    return (this.kind === "text" && this.pts.length === 1) || (!!this._typing?.active && this.phase === "draw" && this.pts.length > 0 && !this.dragging);
  }

  key(e: KeyboardEvent): boolean {
    if (e.ctrlKey || e.metaKey) return false;
    // Text placed, its box not focused yet (typed straight after the tap): the
    // keys are the text, not shortcuts - "1" then Enter used to be lost.
    if (this.kind === "text" && this.pts.length === 1) {
      const box = document.querySelector<TextField>("#panel .text-input");
      if (box && document.activeElement !== box) {
        if (e.key.length === 1) {
          if (!this.textTyped) box.value = "";
          box.value += e.key;
          this.textTyped = true;
          this.text = box.value;
          this.refreshPreview();
          box.focus();
          caretToEnd(box);
          return true;
        }
        if (e.key === "Enter") {
          void this.commitText();
          return true;
        }
      }
    }
    const k = e.key.toLowerCase();
    // Shift+letter: constraints.
    if (e.shiftKey && k.length === 1) {
      const b = CONSTRAINT_BUTTONS.find((x) => x.key.toLowerCase() === k);
      if (b) {
        const have = existingConstraints(b.type, this.constraints, this.selPts, this.pickedCurves());
        if (have.length) this.removeConstraints(have, true);
        else this.addConstraint(b.type);
        return true;
      }
    }
    // A corner being rounded (or cut): typing sets its radius. (With the numpad up the box has no focus of its own:
    // the keys went nowhere, and Enter began the tool again, the fillet lost - tool tests, batch 4.)
    if (this.filletEdit && /^[0-9.,(]$/.test(e.key)) {
      this.filletEdit.widget.focusWith(e.key === "," ? "." : e.key);
      return true;
    }
    // Two things selected with a distance shown: typing sets it.
    if (this.distDim && /^[0-9.,(]$/.test(e.key)) {
      this.distDim.focusWith(e.key === "," ? "." : e.key);
      return true;
    }
    // Typing while drawing: e.g. line length, Enter, angle, Enter.
    const keys = this.lockKeys();
    if (this.phase === "draw" && this.pts.length && keys.length && !this.dragging) {
      const starts = /^[0-9.,(-]$/.test(e.key);
      // (Tab alone moves on to the next size, as it does once something is typed: the tags by the pointer show which.)
      const routed = this.typing.active || starts || (k === "enter" && this.typedThisShape) || (k === "tab" && keys.length > 1);
      if (routed) {
        const key = keys[this.lockIndex];
        this.typedThisShape = true;
        const used = this.typing.key(e, {
          kind: key === "ang" || key === "a0" || key === "a1" ? "angle" : key === "sides" ? "number" : "length",
          show: key === "len" && this.lineDim ? (text, bad) => this.lineDim?.setText(text, bad) : this.tagsShown ? () => (this.app.ui.setLabel(0, 0, null), this.updateSizeTags(this.lockedCursor())) : undefined,
          apply: (v) => this.applyLock(key, v),
          commit: () => {
            // Enter moves on to the next size - except the polygon's side count (Tab only).
            if (this.lockIndex < keys.length - 1 && keys[this.lockIndex + 1] !== "sides") {
              this.lockIndex++;
              this.setHint(`Now type the ${{ ang: "angle", h: "height", sides: "number of sides", a0: "start angle", a1: "end angle", r: "radius" }[keys[this.lockIndex]] ?? "next value"} (or Enter to keep it), then Enter.`);
              return;
            }
            this.lockIndex = 0;
            this.typedThisShape = false;
            if (this.cursor) this.addPoint(this.cursor.uv, 1);
            this.setHint();
          },
          cancel: () => (delete this.locks[key], this.refreshPreview()),
          // (Round and round: Tab on the last size goes back to the first.)
          next: () => (keys.length > 1 ? ((this.lockIndex = (this.lockIndex + 1) % keys.length), true) : false),
        });
        if (used) return true;
      }
    }
    if (k === "escape") {
      // Step out one level: the shape being drawn → the selection → the drawing tool (to Select) → the sketch.
      // (3D Sketch: a line under way, or one just closed, is the shape - ended, the tool stays on. See context.)
      if (this.kind === "bodyDraw" && (this.bd || this.bdClosed)) this.context();
      else if (this.pts.length || this.edit.picking || this.edit.offsetOf || this.edit.extendFrom || this.edit.alignFrom || this.edit.filletFrom || this.filletEdit) this.resetDrawing();
      else if (this.selected.size || this.selPts.length) this.clearSelection();
      else if (this.kind !== "select" && this.phase === "draw" && this.sketchId) this.setKind("select");
      else this.app.setTool(null);
      return true;
    }
    if (k === "enter") {
      this.finishByKey();
      return true;
    }
    if ((k === "delete" || k === "backspace") && this.selected.size) {
      this.deleteSelected();
      return true;
    }
    const shortcuts: Record<string, Kind> = { l: "line", a: "arc", i: "spline", r: "rect", c: "circle", g: "polygon", p: "project", o: "offset", m: "move", s: "scale", t: "trim", e: "extend", v: "select" };
    if (shortcuts[k] && this.phase === "draw") {
      this.setKind(shortcuts[k]);
      return true;
    }
    return false;
  }

  // ------------------------------------------------------- plane picking

  private pickPlane(p: ToolPointer): void {
    const hit = this.app.view.pick(p.x, p.y, { edges: false, planes: true, planesFirst: true, profiles: true, edgeTolPx: 0 });
    if (!hit) return;
    if (hit.kind === "plane") return this.usePlane(hit.id);
    if (hit.kind === "face") {
      const info = this.app.view.body(hit.body)?.faces[hit.face];
      if (!info?.plane) return this.app.ui.toast("Pick a flat face");
      this.plane = originOnPlane(info.plane);
      this.attachedTo = { body: hit.body, center: info.center, normal: info.normal, area: info.area, ...(info.step ? { step: info.step } : {}), ...(info.curve ? { curve: info.curve } : {}) };

    } else if (hit.kind === "profile") {
      // Tapping an existing sketch continues it.
      // (A shape on a 3D Sketch's loop plane: its sketch is the 3D Sketch.)
      this.sketchId = loopParent(hit.sketch);
      this.plane = this.app.sketchPlane(this.sketchId) ?? null;
    } else return;
    this.app.ui.showPanel(null);
    this.beginDrawing();
  }

  /** Sketch on an origin plane or one of the project's planes (by its id). */
  private usePlane(id: string): void {
    const plane = this.app.view.planeOf(id);
    if (!plane || this.phase !== "plane") return;
    this.plane = plane;
    this.linkPlane(id);
    this.app.ui.showPanel(null);
    // Say which plane it is (an origin plane tapped in 3D is easy to mistake).
    this.app.ui.toast(`Sketching on ${id === "XY" ? "XY (floor)" : id === "XZ" ? "XZ (front)" : id === "YZ" ? "YZ (side)" : (this.app.store.features.find((f) => f.id === id)?.name ?? "the plane")}`);
    this.beginDrawing();
  }

  /**
   * 3D Sketch, straight from the start: no plane to pick and the view left as it is. The sketch's plane is the face
   * where the first point goes, facing the view (Sketch view, later, looks at the drawing straight on); until then,
   * the floor.
   */
  private startBodyDraw(): void {
    if (this.phase !== "plane") return;
    this.plane = GROUND;
    this.planeFromBody = true;
    this.phase = "draw";
    this.app.light(null);
    this.app.view.setOriginPlanesVisible(false);
    this.app.ui.showPanel(null);
    this.setKind("bodyDraw");
    this.refreshConstraintUI();
  }
  /** Started with 3D Sketch: the plane is taken from where the first point goes (see startBodyDraw). */
  private planeFromBody = false;

  /** The sketch's plane, from where a line starts on a body: through it, square to the face there, facing the view. */
  private planeFromFirst(at: Vec3, tri: number, mesh: { positions: ArrayLike<number>; indices: ArrayLike<number> } | undefined): void {
    if (!this.planeFromBody || this.sketchId || this.entities.length) return;
    this.planeFromBody = false;
    // (Taken again from the flat face the first piece of the line lies in, once it has one - see planeOfPiece.)
    this.planeLoose = true;
    const cam = this.app.view.cam.camera;
    const fwd = new Vector3();
    cam.getWorldDirection(fwd);
    let n: Vec3 = [-fwd.x, -fwd.y, -fwd.z];
    if (mesh && tri >= 0) {
      const P = mesh.positions;
      const I = mesh.indices;
      const v = (k: number): Vec3 => [P[I[tri * 3 + k] * 3], P[I[tri * 3 + k] * 3 + 1], P[I[tri * 3 + k] * 3 + 2]];
      const [a, b, c] = [v(0), v(1), v(2)];
      const e1 = sub3(b, a);
      const e2 = sub3(c, a);
      n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    }
    const ln = Math.hypot(...n);
    if (!(ln > 1e-12)) return;
    n = scale3(n, 1 / ln);
    if (n[0] * fwd.x + n[1] * fwd.y + n[2] * fwd.z > 0) n = scale3(n, -1);
    // Its X: the screen's right, laid on the plane (or any way along it, the plane facing straight at the eye).
    const r = new Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    let x: Vec3 = sub3([r.x, r.y, r.z], scale3(n, dot([r.x, r.y, r.z], n)));
    if (Math.hypot(...x) < 1e-6) x = Math.abs(n[0]) < 0.9 ? sub3([1, 0, 0], scale3(n, n[0])) : sub3([0, 1, 0], scale3(n, n[1]));
    x = scale3(x, 1 / Math.hypot(...x));
    this.plane = { origin: at, normal: n, xDir: x };
    this.app.view.grid.setPlane(this.plane);
  }

  /**
   * The sketch's plane, from the first tap, may yet be taken from the line: from the face its first piece lies in, and
   * from the first three of its points not in line, while the first line is drawn.
   */
  private planeLoose = false;

  /**
   * The plane through the first three of the points not in one line - the sketch's plane from then on (through the first,
   * facing the eye, x the screen's right). A triangle from a corner down an edge two faces share and along one of them
   * kept the other face's plane, the first piece being in both; one through the open between three corners (a slanted
   * plane no face has) kept the plane of the face under its first tap - its lines off the plane, they made no shape.
   * False if they are all in one line.
   */
  private planeThrough(pts: Vec3[]): boolean {
    const a = pts[0];
    const ab = sub3(pts[1], a);
    const L = Math.hypot(...ab);
    if (!(L > 1e-9)) return false;
    let n: Vec3 | null = null;
    for (let k = 2; k < pts.length && !n; k++) {
      const ac = sub3(pts[k], a);
      const c: Vec3 = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
      const m = Math.hypot(...c);
      // (Out of line by more than half a degree: nearer in line than that, the plane round it would be anyone's.)
      if (m > L * Math.hypot(...ac) * 0.01) n = scale3(c, 1 / m);
    }
    if (!n) return false;
    const cam = this.app.view.cam.camera;
    const fwd = new Vector3();
    cam.getWorldDirection(fwd);
    if (n[0] * fwd.x + n[1] * fwd.y + n[2] * fwd.z > 0) n = scale3(n, -1);
    const r = new Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    let x: Vec3 = sub3([r.x, r.y, r.z], scale3(n, dot([r.x, r.y, r.z], n)));
    if (Math.hypot(...x) < 1e-6) x = Math.abs(n[0]) < 0.9 ? sub3([1, 0, 0], scale3(n, n[0])) : sub3([0, 1, 0], scale3(n, n[1]));
    x = scale3(x, 1 / Math.hypot(...x));
    this.plane = { origin: a, normal: n, xDir: x };
    this.replaned = true;
    this.app.view.grid.setPlane(this.plane);
    return true;
  }

  /** The plane was taken again while the first line was drawn: the next save of the sketch carries it. */
  private replaned = false;

  /**
   * The first piece of a new sketch's first line: the flat face of the body whose plane both its ends lie in - the
   * sketch's plane from then on (through its first point, facing the eye, x the screen's right as before). Its first
   * point on a corner, three faces have it, and the one the tap fell on could be the wrong one: a line from a block's
   * top corner down to another corner along its back face took the side face's plane, and with its far end 71 off it,
   * made no shape with the back face's edges. Several faces' planes have both ends (the piece along an edge): the one
   * it is on now stays, else the one facing the eye most.
   */
  private planeOfPiece(a: Vec3, b: Vec3, body: string): boolean {
    const plane = this.plane;
    const mesh = this.app.view.body(body);
    if (!plane || !mesh) return false;
    const size = Math.max(1e-9, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
    const tol = Math.max(1e-6, size * 1e-6);
    const off = (n: Vec3, o: Vec3, p: Vec3) => Math.abs(dot(sub3(p, o), n));
    if (off(plane.normal, plane.origin, b) < tol) return true;
    const fwd = new Vector3();
    this.app.view.cam.camera.getWorldDirection(fwd);
    let best: Vec3 | null = null;
    let facing = -Infinity;
    for (const f of mesh.faces) {
      if (!f.plane) continue;
      const n = f.normal;
      if (off(n, f.plane.origin, a) > tol || off(n, f.plane.origin, b) > tol) continue;
      const toEye = -(n[0] * fwd.x + n[1] * fwd.y + n[2] * fwd.z);
      if (Math.abs(toEye) > facing) (facing = Math.abs(toEye)), (best = n);
    }
    if (!best) return false;
    let n: Vec3 = best[0] * fwd.x + best[1] * fwd.y + best[2] * fwd.z > 0 ? scale3(best, -1) : best;
    const ln = Math.hypot(...n);
    n = scale3(n, 1 / ln);
    const r = new Vector3().setFromMatrixColumn(this.app.view.cam.camera.matrixWorld, 0);
    let x: Vec3 = sub3([r.x, r.y, r.z], scale3(n, dot([r.x, r.y, r.z], n)));
    if (Math.hypot(...x) < 1e-6) x = Math.abs(n[0]) < 0.9 ? sub3([1, 0, 0], scale3(n, n[0])) : sub3([0, 1, 0], scale3(n, n[1]));
    x = scale3(x, 1 / Math.hypot(...x));
    this.plane = { origin: a, normal: n, xDir: x };
    this.replaned = true;
    this.app.view.grid.setPlane(this.plane);
    return true;
  }

  // -------------------------------------------------------------- snapping

  private snap(p: ToolPointer): Snap | null {
    const s = this.snapAt(p);
    if (s && !s.raw) {
      const w = this.plane && this.app.view.rayToPlane(p.x, p.y, this.plane);
      if (w) s.raw = toPlane(this.plane!, w);
    }
    return s;
  }

  private snapAt(p: ToolPointer): Snap | null {
    const plane = this.plane;
    if (!plane) return null;
    const w = this.app.view.rayToPlane(p.x, p.y, plane);
    if (!w) return null;
    const raw = toPlane(plane, w);
    if (p.shift) return { uv: raw };
    const s = settings.value.snap;
    // Which object snaps are on (Settings → Snapping, as AutoCAD's OSNAP); while curves are moved, those curves
    // themselves are left out (a point can't catch on the line it drags).
    const o = settings.value.osnap;
    const ents = this.snapEnts ?? this.entities;
    const view = this.app.view;
    const screen = (uv: Vec2) => view.toScreen(sketchToWorld(plane, uv));
    // A finger covers what it lands on and can't nudge: on touch screens snap
    // reach stays near a fingertip's own error (~14 px), not 25 - placing text
    // beside a ruler's ticks, every tap jumped onto a tick end.
    const touch = p.type === "touch";
    const tol = touch ? p.tol * 0.8 : p.tol * 1.4;

    // The origin is a guide point like the others: with them switched off it
    // must not pull taps either (numbers placed along a ruler near the origin
    // all jumped onto it - a fingertip's reach is ~20 px on a phone).
    // Drawn on it: held there (a line from the origin, sized later, slid its start off it).
    const cands: { p: Vec2; label: string; ref?: PointRef; mid?: string; model?: boolean }[] = s.guidePoints && o.endpoint ? [{ p: [0, 0], label: "Origin", model: true }] : [];
    if (s.guidePoints) {
      for (const e of ents) {
        // Named points first (they can be constrained), then midpoints etc.
        for (const q of pointsOf(e)) if (q.p === "c" ? o.center : o.endpoint) cands.push({ p: q.at, label: q.p === "c" ? "Center" : "Endpoint", ref: { e: e.id, p: q.p } });
        if (o.midpoint) for (const g of guidePoints(e)) if (g.kind === "mid") cands.push({ p: g.p, label: "Midpoint", mid: e.kind === "line" ? e.id : undefined });
        // A circle's four quadrant points (right, top, left, bottom).
        if (o.quadrant && e.kind === "circle") for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) cands.push({ p: [e.center[0] + x * e.radius, e.center[1] + y * e.radius], label: "Quadrant", ref: undefined });
      }
      for (const e of this.boundary) for (const g of guidePoints(e)) if (g.kind === "mid" ? o.midpoint : o.endpoint) cands.push({ p: g.p, label: g.kind === "mid" ? "Midpoint" : "Edge point" });
      if (o.endpoint) for (const q of this.pts) cands.push({ p: q, label: "Point" });
    }
    // The polar grid (its setting): the crossing of a ring and a spoke nearest the pointer.
    if (settings.value.sketchPolar) cands.push({ p: polarSnap(raw, [0, 0], settings.value.polarRing, settings.value.polarSpokes), label: "Polar grid" });
    if (s.points3d && settings.value.sketchModelPick && settings.value.sketchBodies !== "hidden") {
      for (const b of view.bodyList) {
        for (const e of b.edges) {
          for (const v of [e.start, e.end]) {
            const off = Math.abs((v[0] - plane.origin[0]) * plane.normal[0] + (v[1] - plane.origin[1]) * plane.normal[1] + (v[2] - plane.origin[2]) * plane.normal[2]);
            if (off < 1e-4 || s.distantEdges) cands.push({ p: toPlane(plane, v), label: "3D point", model: off < 1e-4 });
          }
          // A full circle's centre (the end of a round rod, a hole): only its
          // rim used to snap, so a line started "at the end of the stem" began
          // on its side.
          if (e.type === "CIRCLE" && Math.hypot(e.start[0] - e.end[0], e.start[1] - e.end[1], e.start[2] - e.end[2]) < 1e-6) {
            const c: Vec3 = [(e.start[0] + e.mid[0]) / 2, (e.start[1] + e.mid[1]) / 2, (e.start[2] + e.mid[2]) / 2];
            const off = Math.abs((c[0] - plane.origin[0]) * plane.normal[0] + (c[1] - plane.origin[1]) * plane.normal[1] + (c[2] - plane.origin[2]) * plane.normal[2]);
            if (o.center && (off < 1e-4 || s.distantEdges)) cands.push({ p: toPlane(plane, c), label: "Center", model: off < 1e-4 });
          }
        }
      }
    }
    // Drawing a line: it mustn't be pulled onto a line it runs alongside (a
    // parallel line drawn close to another collapsed onto it on phones, where
    // the snap reach is a fingertip wide) - unless it carries on along that line.
    const drawFrom = this.kind === "line" && this.pts.length ? this.pts[this.pts.length - 1] : null;
    const wppPx = view.cam.worldPerPixel(view.height);
    const alongside = (a: Vec2, b: Vec2, to: Vec2): boolean => !!drawFrom && runsAlongside(a, b, drawFrom, to, wppPx * 2);
    const lineOf = new Map<string, Extract<SketchEntity, { kind: "line" }>>();
    for (const e of ents) if (e.kind === "line") lineOf.set(e.id, e);
    const reach: { p: Vec2; label: string; d: number; ref?: PointRef; mid?: string; model?: boolean }[] = [];
    for (const c of cands) {
      // An end of a line the new one would run alongside: joining it would make a sliver.
      const owner = c.ref && lineOf.get(c.ref.e);
      if (owner && alongside(owner.a, owner.b, c.p)) continue;
      const sc = screen(c.p);
      if (!sc) continue;
      reach.push({ ...c, d: Math.hypot(sc[0] - p.x, sc[1] - p.y) });
    }
    // Points made by two curves or by the line being drawn: where curves cross (Intersection), the foot of a square
    // from the line's start (Perpendicular), where it would touch a circle (Tangent).
    const wpx = view.cam.worldPerPixel(view.height);
    const add = (q: Vec2, label: string) => {
      const sc = screen(q);
      if (sc) reach.push({ p: q, label, d: Math.hypot(sc[0] - p.x, sc[1] - p.y) });
    };
    const onSeg = (L: Locus, q: Vec2) => L.kind !== "line" || !L.seg || ((q[0] - L.seg[0][0]) * L.d[0] + (q[1] - L.seg[0][1]) * L.d[1] > -1e-6 && (q[0] - L.seg[0][0]) * L.d[0] + (q[1] - L.seg[0][1]) * L.d[1] < Math.hypot(L.seg[1][0] - L.seg[0][0], L.seg[1][1] - L.seg[0][1]) + 1e-6);
    if (s.guidePoints && o.intersection) {
      const nearLoci = this.curveLoci(ents).filter((L) => {
        const q = nearestOnLocus(L, raw);
        return Math.hypot(q[0] - raw[0], q[1] - raw[1]) / wpx < tol * 2 && onSeg(L, q);
      });
      for (let i = 0; i < nearLoci.length && i < 24; i++)
        for (let j = i + 1; j < nearLoci.length && j < 24; j++) {
          const x = crossLoci(nearLoci[i], nearLoci[j], raw);
          if (x && onSeg(nearLoci[i], x) && onSeg(nearLoci[j], x)) add(x, "Intersection");
        }
    }
    if (drawFrom && s.guidePoints && (o.perpendicular || o.tangent)) {
      for (const L of this.curveLoci(ents)) {
        if (L.kind === "line" && o.perpendicular) {
          const t = (drawFrom[0] - L.p[0]) * L.d[0] + (drawFrom[1] - L.p[1]) * L.d[1];
          const f: Vec2 = [L.p[0] + L.d[0] * t, L.p[1] + L.d[1] * t];
          if (Math.hypot(f[0] - drawFrom[0], f[1] - drawFrom[1]) > 1e-6 && onSeg(L, f)) add(f, "Perpendicular to line");
        }
        if (L.kind === "circle" && o.tangent) {
          const dx = drawFrom[0] - L.c[0];
          const dy = drawFrom[1] - L.c[1];
          const dd = Math.hypot(dx, dy);
          if (dd <= L.r + 1e-9) continue;
          const base = Math.atan2(dy, dx);
          const a = Math.acos(L.r / dd);
          for (const ang of [base + a, base - a]) add([L.c[0] + L.r * Math.cos(ang), L.c[1] + L.r * Math.sin(ang)], "Tangent");
        }
      }
    }
    // (Two on one spot: the one a drawing there can be kept on.)
    const best = nearestSnap(reach, tol);
    if (best) return { uv: [...best.p] as Vec2, label: best.label, ref: best.ref, mid: best.mid, model: best.model };

    // Nothing to land on: lines and curves to slide along - straight across from
    // a point, on a curve, a line's extension, parallel or square to a line. Near
    // two of them: where they cross.
    const wpp = view.cam.worldPerPixel(view.height);
    const loci: Locus[] = [];
    if (s.guideLines && o.tracking) {
      for (const c of s.guidePoints ? cands : [{ p: [0, 0] as Vec2 }]) {
        loci.push({ kind: "line", p: c.p, d: [0, 1], label: "Vertical", guide: c.p, axis: 0 });
        loci.push({ kind: "line", p: c.p, d: [1, 0], label: "Horizontal", guide: c.p, axis: 1 });
      }
    }
    if (s.guidePoints && (o.nearest || o.extension)) loci.push(...this.curveLoci(ents));
    // An arc's bend being placed, an end of it on a line's end: the bend that runs smoothly on from that line.
    for (const t of this.arcTangents()) loci.push({ kind: "circle", c: t.c, r: t.r, label: "Tangent", tan: { curve: t.curve, ok: t.ok }, show: t.show });
    // A line being drawn: parallel or square to another line.
    const from = this.kind === "line" && this.pts.length ? this.pts[this.pts.length - 1] : null;
    if (from && s.guideLines) {
      const own = new Set(this.entities.map((e) => e.id));
      for (const e of [...ents, ...this.boundary]) {
        if (e.kind !== "line") continue;
        const d = unit2([e.b[0] - e.a[0], e.b[1] - e.a[1]]);
        // Level and upright are already there (straight across from the last point).
        if (Math.abs(d[0]) < 1e-6 || Math.abs(d[1]) < 1e-6) continue;
        const curve = own.has(e.id) ? e.id : "";
        // (Started from that line's own end: carrying straight on from it.)
        const joined = Math.hypot(e.a[0] - from[0], e.a[1] - from[1]) < 1e-9 || Math.hypot(e.b[0] - from[0], e.b[1] - from[1]) < 1e-9;
        if (o.parallel || (joined && o.extension)) loci.push({ kind: "line", p: from, d, label: joined ? "In line" : "Parallel", guide: from, show: [e.a, e.b], dir: curve ? { type: "parallel", curve } : undefined });
        if (o.perpendicular) loci.push({ kind: "line", p: from, d: [-d[1], d[0]], label: "Perpendicular", guide: from, show: [e.a, e.b], dir: curve ? { type: "perpendicular", curve } : undefined });
      }
    }
    // How far (in pixels) the cursor is from each; a line's own length counts as
    // "on line", past its ends as "extension" (not too far out).
    const lt = touch ? p.tol * 0.6 : p.tol;
    const near: { L: Locus; q: Vec2; d: number; label: string; ext?: Vec2 }[] = [];
    // A line begun on the end of another line and drawn along it - straight on, or back over it: plainly meant to
    // lie on it, so that way catches from twice as far. (A little off, it missed, and the point fell on the grid
    // beside the line: a second line half a millimetre from the first.)
    const along: Vec2[] = [];
    if (from) {
      for (const e of [...this.entities, ...this.boundary]) {
        if (e.kind !== "line") continue;
        const joined = Math.hypot(e.a[0] - from[0], e.a[1] - from[1]) < 1e-9 || Math.hypot(e.b[0] - from[0], e.b[1] - from[1]) < 1e-9;
        if (joined) along.push(unit2([e.b[0] - e.a[0], e.b[1] - e.a[1]]));
      }
    }
    const meant = (L: Locus): boolean =>
      !!from && L.kind === "line" && Math.abs((from[0] - L.p[0]) * -L.d[1] + (from[1] - L.p[1]) * L.d[0]) < 1e-9 && along.some((d) => Math.abs(d[0] * L.d[1] - d[1] * L.d[0]) < 1e-9);
    for (const L of loci) {
      const q = nearestOnLocus(L, raw);
      const d = Math.hypot(q[0] - raw[0], q[1] - raw[1]) / wpp;
      if (d >= (meant(L) ? lt * 2 : lt)) continue;
      // On (or past the end of) a line the new line runs alongside: not a place to land.
      if (L.kind === "line" && L.seg && alongside(L.seg[0], L.seg[1], q)) continue;
      // (The other half of a tangent circle is the arc doubling back along its line.)
      if (L.kind === "circle" && L.tan && !L.tan.ok(q)) continue;
      let label = L.label;
      let ext: Vec2 | undefined;
      if (L.kind === "line" && L.seg) {
        const [a, b] = L.seg;
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const t = (q[0] - a[0]) * L.d[0] + (q[1] - a[1]) * L.d[1];
        if (t < 0 || t > len) {
          // Off the end: only real lines extend (and not halfway across the screen).
          if (L.label !== "On line") continue;
          const end = t < 0 ? a : b;
          if (Math.hypot(q[0] - end[0], q[1] - end[1]) / wpp > 400) continue;
          // (The line being drawn starts on that very end: it is "In line" with it - the guide from the point,
          // which also keeps the two lines running the same way afterwards.)
          if (from && s.guideLines && Math.hypot(end[0] - from[0], end[1] - from[1]) < 1e-9 && Math.abs(L.d[0]) > 1e-6 && Math.abs(L.d[1]) > 1e-6) continue;
          label = "Extension";
          ext = end;
        }
      }
      // Each kind only while its object snap is on (on a curve: Nearest; past a line's end: Extension).
      if (label === "Extension" ? !o.extension : /^On /.test(L.label) && !o.nearest) continue;
      // A direction from the last point: only ahead of it, and not right on top of it.
      if (L.kind === "line" && L.dir !== undefined && Math.hypot(q[0] - L.p[0], q[1] - L.p[1]) / wpp < 20) continue;
      near.push({ L, q, d, label, ext });
    }
    // Curves and extensions win a tie over the straight-across guides (they're what you aimed at).
    const rank = (n: (typeof near)[number]) => n.d - (n.L.kind === "circle" && n.L.tan ? 4 : n.L.kind === "circle" || (n.L.kind === "line" && n.L.seg) ? 2 : 0);
    near.sort((a, b) => rank(a) - rank(b));

    const out: Snap = { uv: raw, guides: [] };
    const used: typeof near = [];
    if (near.length) {
      const A = near[0];
      used.push(A);
      out.uv = A.q;
      // A second one close by: where the two cross.
      let bestX: { n: (typeof near)[number]; x: Vec2; d: number } | null = null;
      for (const n of near.slice(1)) {
        if (n.L === A.L) continue;
        const x = crossLoci(A.L, n.L, raw);
        if (!x) continue;
        const d = Math.hypot(x[0] - raw[0], x[1] - raw[1]) / wpp;
        if (d < lt * (meant(n.L) || meant(A.L) ? 2.6 : 1.3) && (!bestX || d < bestX.d)) bestX = { n, x, d };
      }
      if (bestX) {
        used.push(bestX.n);
        out.uv = bestX.x;
      }
    }
    // Landed on a tangent bend that is the other line's tangent bend too (both ends as far from the corner: a
    // true round): tangent to both.
    if (used.some((n) => n.L.kind === "circle" && n.L.tan))
      for (const n of near) {
        const L = n.L;
        if (used.includes(n) || L.kind !== "circle" || !L.tan) continue;
        if (Math.abs(Math.hypot(out.uv[0] - L.c[0], out.uv[1] - L.c[1]) - L.r) < L.r * 1e-6 && L.tan.ok(out.uv)) used.push(n);
      }
    // Grid along a straight-across guide (and everywhere when there's none).
    if (s.grid && used.length < 2) {
      // The grid's own squares, as they are drawn (the smallest at least a fingertip's 8 px wide): what is seen is
      // what is snapped to. (It went to a finer lattice than the lines shown.)
      const step = view.grid.step;
      const g = (v: number) => Math.round(v / step) * step;
      const only = used[0]?.L;
      // (The isometric grid, as set: its triangles' corners.)
      if (!only && settings.value.sketchGrid === "iso") out.uv = isoSnap(out.uv, step);
      else if (!only) out.uv = [g(out.uv[0]), g(out.uv[1])];
      else if (settings.value.sketchGrid === "iso") {
        // (Along a guide the isometric grid has no steps that line up: the point stays where it is on it.)
      }
      // (Along a level or upright line - a guide straight across from a point, a line itself, its extension - the
      // grid's steps along it. The extension of a level line had none: it wins over the guide from the line's end for
      // 400 px, and the point slid freely along that first stretch.)
      else if (only.kind === "line" && (only.axis === 0 || Math.abs(only.d[0]) < 1e-9)) out.uv = [out.uv[0], g(out.uv[1])];
      else if (only.kind === "line" && (only.axis === 1 || Math.abs(only.d[1]) < 1e-9)) out.uv = [g(out.uv[0]), out.uv[1]];
    }
    if (!used.length) return out;
    const labels = used.map((n) => n.label);
    out.label = labels.includes("Vertical") && labels.includes("Horizontal") ? "Aligned" : [...new Set(labels)].join(" · ");
    out.on = used.map((n) => n.L.on).filter((x): x is string => !!x);
    for (const n of used) {
      const L = n.L;
      if (L.kind === "line" && L.guide) out.guides!.push([L.guide, out.uv]);
      if (n.ext) out.guides!.push([n.ext, out.uv]);
      if (L.kind === "line" && L.show) out.guides!.push(L.show);
      if (L.kind === "line" && L.dir) out.dir = L.dir;
      if (L.kind === "circle" && L.show) out.guides!.push(L.show);
      if (L.kind === "circle" && L.tan) out.tan = [...(out.tan ?? []), L.tan.curve];
    }
    return out;
  }

  /**
   * A three-point arc with both ends placed, an end of it on the end of a line: the one bend that runs smoothly on
   * from that line (the circle through both ends that touches the line there). Its centre and radius, the middle
   * of the arc, a stretch of the line carried on (to show what it is tangent to), and whether a point of the
   * circle is on the arc's side of it (the other side would double back along the line).
   */
  private arcTangents(): { curve: string; c: Vec2; r: number; m: Vec2; show: [Vec2, Vec2]; ok(q: Vec2): boolean }[] {
    if (this.kind !== "arc" || memory.arc !== "3pt" || this.pts.length !== 2) return [];
    const out: ReturnType<SketchTool["arcTangents"]> = [];
    const ends: [PointRef | null, Vec2, Vec2][] = [
      [this.startRef, this.pts[0], this.pts[1]],
      [this.secondRef, this.pts[1], this.pts[0]],
    ];
    for (const [ref, P, Q] of ends) {
      if (!ref || (ref.p !== "a" && ref.p !== "b")) continue;
      const line = this.entities.find((e) => e.id === ref.e);
      if (line?.kind !== "line") continue;
      const far = ref.p === "a" ? line.b : line.a;
      const len = Math.hypot(P[0] - far[0], P[1] - far[1]);
      if (len < 1e-9) continue;
      // The line's direction, on through its end.
      const d: Vec2 = [(P[0] - far[0]) / len, (P[1] - far[1]) / len];
      const n: Vec2 = [-d[1], d[0]];
      const w: Vec2 = [Q[0] - P[0], Q[1] - P[1]];
      const chord = Math.hypot(w[0], w[1]);
      const across = w[0] * n[0] + w[1] * n[1];
      // (The other end straight ahead on the line: no arc, a straight line.)
      if (chord < 1e-9 || Math.abs(across) < chord * 1e-6) continue;
      const t = (chord * chord) / (2 * across);
      const c: Vec2 = [P[0] + n[0] * t, P[1] + n[1] * t];
      const r = Math.abs(t);
      // Which way round the arc goes: leaving P along the line's direction.
      const turn = Math.sign((P[0] - c[0]) * d[1] - (P[1] - c[1]) * d[0]) || 1;
      const aP = Math.atan2(P[1] - c[1], P[0] - c[0]);
      const swept = (q: Vec2) => {
        const a = (Math.atan2(q[1] - c[1], q[0] - c[0]) - aP) * turn;
        return ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      };
      const whole = swept(Q);
      const am = aP + (turn * whole) / 2;
      out.push({
        curve: line.id,
        c,
        r,
        m: [c[0] + r * Math.cos(am), c[1] + r * Math.sin(am)],
        show: [P, [P[0] + d[0] * chord * 0.6, P[1] + d[1] * chord * 0.6]],
        ok: (q) => {
          const a = swept(q);
          return a > whole * 0.02 && a < whole * 0.98;
        },
      });
    }
    return out;
  }

  /** The sketch's curves as things to slide along - built once per change of the sketch, not on every move. */
  private lociCache: { ents: SketchEntity[]; bnd: unknown; loci: Locus[] } | null = null;
  private curveLoci(ents: SketchEntity[] = this.entities): Locus[] {
    const c = this.lociCache;
    // (The face outline is rebuilt as a new list each time: compare what's in it - it's short.)
    const bndSrc = JSON.stringify(this.boundary);
    if (c && c.ents === ents && c.bnd === bndSrc) return c.loci;
    const loci: Locus[] = [];
    const own = new Set(ents.map((e) => e.id));
    for (const e of [...ents, ...this.boundary]) {
      const mine = own.has(e.id) ? e.id : undefined;
      if (e.kind === "line") {
        const d = unit2([e.b[0] - e.a[0], e.b[1] - e.a[1]]);
        loci.push({ kind: "line", p: e.a, d, label: "On line", seg: [e.a, e.b], on: mine });
      } else if (e.kind === "circle") loci.push({ kind: "circle", c: e.center, r: e.radius, label: "On circle", on: mine });
      else if (e.kind === "arc") {
        const a = arcFrom3(e.a, e.m, e.b);
        if (a) loci.push({ kind: "circle", c: a.c, r: a.r, label: "On arc", on: mine });
      } else {
        // Sides of rectangles and polygons, and splines/ellipses piece by piece.
        for (const poly of entityPolylines(e))
          for (let i = 0; i + 1 < poly.length; i++) {
            const a = poly[i];
            const b = poly[i + 1];
            if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-9) continue;
            loci.push({ kind: "line", p: a, d: unit2([b[0] - a[0], b[1] - a[1]]), label: "On curve", seg: [a, b] });
          }
      }
    }
    this.lociCache = { ents, bnd: bndSrc, loci };
    return loci;
  }

  /** Constraints that keep a drawn point where it snapped (on a curve, a line's middle). */
  /** An existing end or centre exactly at p (a typed point landing on it), not the line being drawn. */
  private typedEndOn(p: Vec2, not: string): PointRef | null {
    for (const e of this.entities) {
      if (e.id === not || e.id === this.lastLineId) continue;
      for (const q of pointsOf(e)) if (Math.hypot(q.at[0] - p[0], q.at[1] - p[1]) < 1e-6) return { e: e.id, p: q.p };
    }
    // The last line's start (the chain coming back on itself): its end is this line's start.
    const last = this.lastLineId ? this.entities.find((e) => e.id === this.lastLineId) : undefined;
    if (last?.kind === "line" && Math.hypot(last.a[0] - p[0], last.a[1] - p[1]) < 1e-6) return { e: last.id, p: "a" };
    return null;
  }

  private snapKeeps(s: Snap | null | undefined, at: PointRef): SketchConstraint[] {
    if (!s || !settings.value.autoConstrain) return [];
    const cs: SketchConstraint[] = [];
    if (s.mid) cs.push({ id: uid(), type: "midpoint", pts: [at], curves: [s.mid] });
    // Started on the model (the centre of a socket, a corner): held there - a
    // radius typed later slid the whole drawing a millimetre off it.
    if (s.model) cs.push({ id: uid(), type: "fix", pts: [at], at: [...s.uv] as Vec2 });
    for (const c of s.on ?? []) cs.push({ id: uid(), type: "coincident", pts: [at], curves: [c] });
    return cs;
  }

  // -------------------------------------------------------------- drawing

  /** Cursor after applying typed (locked) dimensions. */
  private lockedCursor(): Vec2 | null {
    const c = this.cursor?.uv;
    if (!c) return null;
    const a = this.pts[0];
    const L = this.locks;
    if (!a) return c;
    const last = this.pts[this.pts.length - 1];
    // The first side of a 3-point rectangle / circle / arc: a length and angle, like a line.
    const firstSide = this.pts.length === 1 && ((this.kind === "arc" && memory.arc !== "center") || (this.kind === "rect" && memory.rect === "3pt") || (this.kind === "circle" && memory.circle === "3pt"));
    if (firstSide) {
      if (L.len === undefined && L.ang === undefined) return c;
      const len = L.len ?? Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (L.ang !== undefined) return along(a, L.ang, len);
      const ang = Math.atan2(c[1] - a[1], c[0] - a[0]);
      return [a[0] + Math.cos(ang) * len, a[1] + Math.sin(ang) * len];
    }
    if (this.pts.length === 2 && ((this.kind === "arc" && memory.arc !== "center" && L.r !== undefined) || (this.kind === "rect" && memory.rect === "3pt" && L.h !== undefined))) {
      const [p0, p1] = this.pts;
      const d = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
      const n: Vec2 = [-(p1[1] - p0[1]) / d, (p1[0] - p0[0]) / d];
      // The pointer's side of the chord. On a phone there's no pointer: it's
      // still on the end just tapped, on the chord itself - then the side the
      // bend preview shows (a counterweight's R72 typed came out bulging up,
      // the preview had it down).
      const towards = (q: Vec2) => (q[0] - p0[0]) * n[0] + (q[1] - p0[1]) * n[1];
      const side = (Math.abs(towards(c)) > d * 1e-9 ? Math.sign(towards(c)) : 0) || (this.arcM ? Math.sign(towards(this.arcM)) : 0) || 1;
      if (this.kind === "rect") return [p1[0] + n[0] * side * L.h, p1[1] + n[1] * side * L.h];
      // Arc through both ends with that radius, bulging the pointer's way (the
      // short way round, unless the pointer is further out than the radius).
      const h = d / 2;
      const r = Math.max(Math.abs(L.r), h);
      const mid: Vec2 = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
      const far = Math.abs((c[0] - mid[0]) * n[0] + (c[1] - mid[1]) * n[1]) > r;
      const s = far ? r + Math.sqrt(r * r - h * h) : r - Math.sqrt(r * r - h * h);
      return [mid[0] + n[0] * side * s, mid[1] + n[1] * side * s];
    }
    switch (this.kind) {
      case "line": {
        // Typed across / up: exactly there (what isn't typed stays put).
        if (L.dx !== undefined || L.dy !== undefined) return [last[0] + (L.dx ?? 0), last[1] + (L.dy ?? 0)];
        let ang = Math.atan2(c[1] - last[1], c[0] - last[0]);
        let len = Math.hypot(c[0] - last[0], c[1] - last[1]);
        // (From its middle: the typed length is the whole line's, half of it each way.)
        if (L.len !== undefined) len = midLine("line") ? L.len / 2 : L.len;
        if (L.ang !== undefined) return along(last, L.ang, len);
        return [last[0] + Math.cos(ang) * len, last[1] + Math.sin(ang) * len];
      }
      case "rect": {
        if (this.pts.length !== 1) return c;
        // (From a side's middle: half the width to either side of it, the whole height across.)
        const kx = memory.rect === "center" || memory.rect === "mid" ? 0.5 : 1;
        const ky = memory.rect === "center" ? 0.5 : 1;
        const sx = Math.sign(c[0] - a[0]) || 1;
        const sy = Math.sign(c[1] - a[1]) || 1;
        return [L.w !== undefined ? a[0] + sx * L.w * kx : c[0], L.h !== undefined ? a[1] + sy * L.h * ky : c[1]];
      }
      case "circle":
      case "polygon": {
        // (To the middle of a side: what is typed is how far that is - half across the flats. From a side's end: the
        // side's length.)
        if (this.kind === "polygon" && memory.polygon !== "inscribed") {
          const d = memory.polygon === "circumscribed" && L.af !== undefined ? L.af / 2 : L.r;
          if (d === undefined) return c;
          const ang = Math.atan2(c[1] - a[1], c[0] - a[0]);
          return [a[0] + Math.cos(ang) * d, a[1] + Math.sin(ang) * d];
        }
        const af = this.kind === "polygon" && L.af !== undefined ? L.af / (2 * Math.cos(Math.PI / memory.sides)) : undefined;
        if (L.r === undefined && af === undefined) return c;
        // A circle's typed size is its diameter; a polygon's, its radius (or across its flats).
        // (Circle by two points: the second point is the diameter away.)
        const r = af ?? (this.kind === "circle" ? (memory.circle === "2pt" ? L.r! : L.r! / 2) : L.r!);
        const ang = Math.atan2(c[1] - a[1], c[0] - a[0]);
        return [a[0] + Math.cos(ang) * r, a[1] + Math.sin(ang) * r];
      }
      case "arc": {
        if (memory.arc !== "center") return c;
        const deg = (x: number) => (x * Math.PI) / 180;
        // (A length typed in the box on the radius line is the radius.)
        if (this.pts.length === 1 && (L.r !== undefined || L.a0 !== undefined || L.len !== undefined)) {
          const r = L.r ?? L.len ?? Math.hypot(c[0] - a[0], c[1] - a[1]);
          const ang = L.a0 !== undefined ? deg(L.a0) : Math.atan2(c[1] - a[1], c[0] - a[0]);
          return [a[0] + Math.cos(ang) * r, a[1] + Math.sin(ang) * r];
        }
        if (this.pts.length === 2 && L.a1 !== undefined) {
          const r = Math.hypot(this.pts[1][0] - a[0], this.pts[1][1] - a[1]);
          return [a[0] + Math.cos(deg(L.a1)) * r, a[1] + Math.sin(deg(L.a1)) * r];
        }
        return c;
      }
      case "ellipse": {
        if (this.pts.length === 1 && L.rx !== undefined) {
          const ang = Math.atan2(c[1] - a[1], c[0] - a[0]);
          return [a[0] + (Math.cos(ang) * L.rx) / 2, a[1] + (Math.sin(ang) * L.rx) / 2];
        }
        return c;
      }
    }
    return c;
  }

  private lastLineId: string | null = null;
  private chainFirstId: string | null = null;

  /**
   * Touch screens (numpad on): after a line's second tap, its length in a box
   * by it - type it on the numpad; the line keeps its direction.
   */
  private lineBox: { id: string; widget: DimWidget; value: number; edited: boolean; expr?: string; mode: "len" | "ang" } | null = null;

  /** The line's length box (`len`), or - Enter in it - its angle's (`ang`, degrees from the sketch's X axis). */
  private showLineBox(id: string, mode: "len" | "ang" = "len"): void {
    this.closeLineBox();
    const l = this.entities.find((e) => e.id === id);
    if (l?.kind !== "line" || !this.plane) return;
    const len = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
    const ang = ((((Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0]) * 180) / Math.PI) % 360) + 360) % 360;
    const widget = new DimWidget(this.app.view, {
      value: mode === "len" ? len : ang,
      angle: mode === "ang",
      // Beside it; a short line's box goes behind its start (it covered the
      // corner where the next line starts: the tap there went into the box).
      boxAt: "clear",
      focus: true,
      selectAll: true,
      onInput: (v, text) => {
        if (mode === "len" && v <= 0) return;
        if (mode === "len") this.resizeLine(id, v);
        else this.turnLine(id, v);
        // A formula (with variables) stays linked to them.
        this.lineBox!.expr = isExpression(text) ? text.trim() : undefined;
      },
      // Enter on the length: the angle next (as a rectangle's second side follows its first).
      onCommit: () => (mode === "len" ? this.showLineBox(id, "ang") : this.closeLineBox()),
    });
    this.lineBox = { id, widget, value: mode === "len" ? len : ang, edited: false, mode };
    this.placeLineBox();
  }

  /** Live: the line turned to the typed angle about its start; the chain carries on from its new end. */
  private turnLine(id: string, deg: number): void {
    const l = this.entities.find((e) => e.id === id);
    if (l?.kind !== "line" || !this.sketchId) return;
    const L = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
    const t = (deg * Math.PI) / 180;
    const nb: Vec2 = [l.a[0] + Math.cos(t) * L, l.a[1] + Math.sin(t) * L];
    const last = this.pts[this.pts.length - 1];
    if (last && samePt(last, l.b)) this.pts[this.pts.length - 1] = nb;
    const sid = this.sketchId;
    this.app.store.transient((doc) => {
      const f = doc.features.find((x) => x.id === sid);
      if (f?.type === "sketch") f.entities = f.entities.map((e) => (e.id === id ? { ...l, b: nb } : e));
    });
    this.lineBox!.value = deg;
    this.lineBox!.edited = true;
    this.placeLineBox();
    this.refreshPreview();
  }

  private placeLineBox(): void {
    const b = this.lineBox;
    const l = b && this.entities.find((e) => e.id === b.id);
    if (!b || l?.kind !== "line") return;
    const w = (q: Vec2) => sketchToWorld(this.plane!, q, 0.02).toArray() as Vec3;
    b.widget.set(w(l.a), w(l.b));
  }

  /** Live: the line gets the typed length (along its direction); the chain carries on from its new end. */
  private resizeLine(id: string, v: number): void {
    const l = this.entities.find((e) => e.id === id);
    if (l?.kind !== "line" || !this.sketchId) return;
    const d: Vec2 = [l.b[0] - l.a[0], l.b[1] - l.a[1]];
    const L = Math.hypot(...d) || 1;
    const nb: Vec2 = [l.a[0] + (d[0] / L) * v, l.a[1] + (d[1] / L) * v];
    const last = this.pts[this.pts.length - 1];
    if (last && samePt(last, l.b)) this.pts[this.pts.length - 1] = nb;
    const sid = this.sketchId;
    this.app.store.transient((doc) => {
      const f = doc.features.find((x) => x.id === sid);
      if (f?.type === "sketch") f.entities = f.entities.map((e) => (e.id === id ? { ...l, b: nb } : e));
    });
    this.lineBox!.value = v;
    this.lineBox!.edited = true;
    this.placeLineBox();
    this.refreshPreview();
  }

  /** Done typing: the length becomes a driving dimension (one undo step). */
  private closeLineBox(): void {
    const b = this.lineBox;
    if (!b) return;
    this.lineBox = null;
    b.widget.dispose();
    const l = this.entities.find((e) => e.id === b.id);
    if (l?.kind !== "line") return;
    // Nothing typed: nothing to record.
    if (!b.edited) return;
    const prop = b.mode === "len" ? "length" : "angle";
    const value = b.mode === "len" ? Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) : b.value;
    // (An angle typed: the line isn't held level or upright any more.)
    const cs = this.constraints.filter((c) => !(c.type === "dim" && c.prop === prop && c.curves?.length === 1 && c.curves[0] === b.id) && !(b.mode === "ang" && (c.type === "horizontal" || c.type === "vertical") && c.curves?.length === 1 && c.curves[0] === b.id));
    this.opLabel = b.mode === "len" ? "Line length" : "Line angle";
    this.commit(this.entities, [...cs, { id: uid(), type: "dim", curves: [b.id], prop, value, ...(b.expr ? { expr: b.expr } : {}) }]);
  }

  /** The snapped first point sits on a line the new line (to `end`) runs alongside. */
  private startedAlongside(s: Snap, end: Vec2, reversed = false): boolean {
    const raw = s.raw!;
    if (Math.hypot(raw[0] - s.uv[0], raw[1] - s.uv[1]) < 1e-12) return false;
    const ids = new Set([...(s.on ?? []), ...(s.ref ? [s.ref.e] : [])]);
    const wpp = this.app.view.cam.worldPerPixel(this.app.view.height);
    // (reversed: s is the end, `end` the start - the run is the same either way.)
    for (const e of this.entities) if (e.kind === "line" && ids.has(e.id) && (reversed ? runsAlongside(e.a, e.b, end, raw, -1) : runsAlongside(e.a, e.b, raw, end, wpp * 2))) return true;
    return false;
  }

  private addPoint(uv: Vec2, count: number): void {
    this.stopExitPulse();
    // Drawing started: (phones) the tool column shrinks to its icons.
    document.body.classList.add("sketch-compact");
    // The next tap finishes the length being typed for the line before.
    if (this.lineBox) this.closeLineBox();
    const c = this.lockedCursor() ?? uv;
    let pt = this.pts.length ? c : uv;
    const k = this.kind;
    const locked = Object.keys(this.locks).length > 0;
    // A typed size moves the point off whatever it snapped to.
    let snapRef = locked ? undefined : this.cursor?.ref;
    if (!this.pts.length) this.startRef = snapRef ?? null;
    if (!this.pts.length) this.startSnap = locked ? null : this.cursor;
    if (!this.pts.length) this.firstSnap = this.cursor;
    // Point: each tap one (held on what it snapped to).
    if (k === "point") {
      const id = uid();
      const cs = snapRef ? [{ id: uid(), type: "coincident" as const, pts: [{ e: id, p: "c" }, snapRef] }] : [];
      this.commitAdd([{ id, kind: "point", at: [...pt] as Vec2 }], cs);
      this.refreshPreview();
      return;
    }
    // Slot: its two points, then its width.
    if (k === "slot") {
      this.pts.push(pt);
      if (this.pts.length >= (memory.slot === "arc3" ? 4 : 3)) {
        const out = this.buildSlot(this.pts);
        this.pts = [];
        this.locks = {};
        this.app.ui.setLabel(0, 0, null);
        if (out) {
          this.commitAdd(out.es, out.cs);
          return this.shapeClosed();
        }
      }
      this.updatePanel();
      this.refreshPreview();
      return;
    }
    if (k === "line" && !midLine(k)) {
      // (The first line's end tapped on its start: no line of no length - the tool still waits for the end. It let go
      // of the start with no word.)
      if (count < 2 && this.pts.length === 1 && samePt(pt, this.pts[0])) return;
      if (count >= 2 || (this.pts.length && samePt(pt, this.pts[this.pts.length - 1]))) return this.resetDrawing();
      if (this.pts.length) {
        // The first line of a chain: if its start was pulled onto a line it runs
        // alongside (a parallel line drawn close to another, on a phone), the
        // start goes back where the finger was - not onto that line.
        if (this.pts.length === 1 && this.firstSnap?.raw && this.startedAlongside(this.firstSnap, pt)) {
          this.pts[0] = this.firstSnap.raw;
          this.startRef = null;
          this.startSnap = null;
          // The end too, if it was caught by that line (it looked like carrying on from it).
          const end = this.cursor;
          if (!locked && end?.raw && this.startedAlongside({ ...end, raw: end.raw }, this.pts[0], true)) {
            pt = end.raw;
            snapRef = undefined;
            this.cursor = { uv: end.raw };
          }
        }
        const start = this.pts[0];
        const a = this.pts[this.pts.length - 1];
        const id = uid();
        const cs: SketchConstraint[] = [];
        const co = (p: PointRef, q: PointRef): SketchConstraint => ({ id: uid(), type: "coincident", pts: [p, q] });
        // A chain stays joined; the rest (snaps, H/V) only with Auto constrain on.
        const auto = settings.value.autoConstrain;
        if (this.lastLineId) cs.push(co({ e: this.lastLineId, p: "b" }, { e: id, p: "a" }));
        else if (this.startRef && auto) cs.push(co(this.startRef, { e: id, p: "a" }));
        else if (this.pts.length === 1) cs.push(...this.snapKeeps(this.startSnap, { e: id, p: "a" }));
        const closes = this.pts.length > 1 && samePt(pt, start) && this.chainFirstId;
        // Closed: it ends on the first point itself (not 3e-15 off it, as a typed 180° left it).
        if (closes) pt = [...start] as Vec2;
        if (closes) cs.push(co({ e: id, p: "b" }, { e: this.chainFirstId!, p: "a" }));
        else if (snapRef && auto) cs.push(co({ e: id, p: "b" }, snapRef));
        else if (!locked) cs.push(...this.snapKeeps(this.cursor, { e: id, p: "b" }));
        else {
          // Typed to end exactly where another line already ends (a nose's
          // outline typed round back to the first line's start): joined there,
          // as a tap on that end would be. It was left loose, and the next
          // size changed slid the typed run off it, opening the outline.
          const on = this.typedEndOn(pt, id);
          if (on) cs.push(co({ e: id, p: "b" }, on));
        }
        if (auto && Math.abs(pt[1] - a[1]) < 1e-9) cs.push({ id: uid(), type: "horizontal", curves: [id] });
        else if (auto && Math.abs(pt[0] - a[0]) < 1e-9) cs.push({ id: uid(), type: "vertical", curves: [id] });
        else if (auto && !locked && this.cursor?.dir) cs.push({ id: uid(), type: this.cursor.dir.type, curves: [id, this.cursor.dir.curve] });
        // Typed values become driving dimensions (across / up: as its length and angle).
        if (this.locks.dx !== undefined || this.locks.dy !== undefined) {
          this.locks.len = Math.hypot(pt[0] - a[0], pt[1] - a[1]);
          this.locks.ang = (Math.atan2(pt[1] - a[1], pt[0] - a[0]) * 180) / Math.PI;
        }
        if (this.locks.len !== undefined) {
          // (Typed below 0: drawn back the other way, its length above 0 and its angle the way it points - see the
          // shapes' sizes below.)
          if (this.locks.len < 0 && this.locks.ang !== undefined) this.locks.ang = (Math.atan2(pt[1] - a[1], pt[0] - a[0]) * 180) / Math.PI;
          const expr = this.lenExpr?.v === this.locks.len && this.locks.len > 0 ? this.lenExpr.text : undefined;
          cs.push({ id: uid(), type: "dim", curves: [id], prop: "length", value: Math.abs(this.locks.len), ...(expr ? { expr } : {}) });
        }
        this.lenExpr = null;
        if (this.locks.ang !== undefined && !cs.some((x) => x.type === "horizontal" || x.type === "vertical")) cs.push({ id: uid(), type: "dim", curves: [id], prop: "angle", value: this.locks.ang });
        // Ending on a point already drawn (another curve's end): if that closes a
        // shape - one drawn in pieces, after an arc, or carried on from an end
        // after a stop - the line tool lets go too, as closing on its own first
        // point does. (It kept drawing: the next tap meant to turn the view
        // started another line.)
        const regionsBefore = !closes && this.sketchId && (snapRef ?? this.typedEndOn(pt, id)) ? arrangement(this.app.sketchCurves(this.sketchId)).regions.length : -1;
        this.commitAdd([{ id, kind: "line", a, b: pt }], cs);
        this.lastLineId = id;
        this.chainFirstId ??= id;
        // Closing the chain on its first point ends it.
        // The outline closed: the drawing tool lets go (Select), so the next drag turns the view.
        if (closes || (this.pts.length > 1 && samePt(pt, start))) return this.shapeClosed();
        if (regionsBefore >= 0 && this.sketchId && arrangement(this.app.sketchCurves(this.sketchId)).regions.length > regionsBefore) return this.shapeClosed();
        // Touch: its length in a box right away, for the numpad.
        // (A pen too, numpad or not: tap the line's end, then type its length.)
        if ((settings.value.numpad || this.pen) && this.locks.len === undefined) queueMicrotask(() => this.showLineBox(id));
      }
      this.pts.push(pt);
      this.locks = {};
      this.typedThisShape = false;
    } else if (k === "spline") {
      if (count >= 2) return this.finishSpline(false);
      if (this.pts.length >= 3 && this.screenDist(pt, this.pts[0]) < 14) return this.finishSpline(true);
      this.pts.push(pt);
      this.lastTap = { n: this.pts.length, ref: snapRef, snap: locked ? null : this.cursor };
    } else if (k === "text") {
      // (A text open again stays where it is: a tap beside its window, meant to put it down, moved it there.)
      if (!this.textEdit) this.pts = [pt];
    } else {
      // Arc, third point: through where it was tapped (or the bend dragged to).
      // (An arc's second tap is its other end: what it snapped to is kept.)
      // A tap that would give the shape no size - on its centre or its first point again (a snap can pull a tap 1 mm
      // away back onto it), a rectangle with no width: left out, and the tool still waits for that point. (The shape
      // was dropped with no word.) (A centre arc's end on its start is the whole way round.)
      const fullTurn = k === "arc" && memory.arc === "center" && this.pts.length === 2;
      if (this.pts.some((q, i) => samePt(q, pt) && !(fullTurn && i === 1))) return;
      if (this.pts.length === 1) this.secondRef = snapRef ?? null;
      if (this.pts.length === 1) this.secondSnap = locked ? null : this.cursor;
      this.pts.push(pt);
      // (Centre arcs have no bend: their third tap is where they end.)
      if (k === "arc" && memory.arc === "3pt" && this.pts.length === 2) this.arcM = this.defaultArcMid(this.pts[0], this.pts[1]);
      if (k === "arc" && (memory.arc !== "3pt" || this.pts.length !== 2)) this.arcM = null;
      const need = k === "arc" || (k === "ellipse" && memory.ellipse !== "box") || (k === "rect" && memory.rect === "3pt") || (k === "circle" && memory.circle === "3pt") ? 3 : 2;
      if (this.pts.length >= need && !this.buildShape(this.pts)) {
        this.pts.pop();
        return;
      }
      if (this.pts.length >= need) {
        const e = this.buildShape(this.pts);
        const cs: SketchConstraint[] = [];
        if (e) {
          const L = this.locks;
          // Typed with a variable ("bore"): the dimension keeps it, so it follows the variable.
          const dim = (prop: string, key: string) => {
            const typed = L[key];
            if (typed === undefined) return;
            // A size typed below 0 draws the shape the other way: its size is the same, above 0. (Kept as typed, no
            // shape could have it, and the solver shrank the shape to nothing.)
            const value = Math.abs(typed);
            const x = this.lockExprs[key];
            cs.push({ id: uid(), type: "dim", curves: [e.id], prop, value, ...(x && Math.abs(x.v - value) < 1e-9 ? { expr: x.text } : {}) });
          };
          // A line from its middle: its typed length is the whole line's; its middle stays on the point it was
          // tapped on, its end on what that snapped to, and it stays level or upright if it was drawn so.
          if (e.kind === "line" && k === "line") {
            // (A variable typed in the box by the line: kept, so the line follows it. It kept only the number.)
            if (this.lenExpr && L.len !== undefined && this.lenExpr.v === L.len && L.len > 0) this.lockExprs.len ??= this.lenExpr;
            this.lenExpr = null;
            dim("length", "len");
            if (settings.value.autoConstrain) {
              if (this.startRef) cs.push({ id: uid(), type: "midpoint", pts: [this.startRef], curves: [e.id] });
              // (A middle on another line's middle, a curve's edge or the model stays there too. It came loose.)
              else cs.push(...this.snapKeeps(this.startSnap, { e: e.id, p: "mid" }));
              if (snapRef) cs.push({ id: uid(), type: "coincident", pts: [{ e: e.id, p: "b" }, snapRef] });
              // (An end on a curve's edge or a line's middle stays there, as a line drawn end to end does.)
              else if (!locked) cs.push(...this.snapKeeps(this.cursor, { e: e.id, p: "b" }));
              if (Math.abs(e.a[1] - e.b[1]) < 1e-9) cs.push({ id: uid(), type: "horizontal", curves: [e.id] });
              else if (Math.abs(e.a[0] - e.b[0]) < 1e-9) cs.push({ id: uid(), type: "vertical", curves: [e.id] });
              else if (!locked && this.cursor?.dir) cs.push({ id: uid(), type: this.cursor.dir.type, curves: [e.id, this.cursor.dir.curve] });
            }
            // A typed angle is kept as a size too (a phone's card takes it with the length). It was dropped, and the
            // line turned when an end was dragged.
            if (L.ang !== undefined && !cs.some((x) => x.type === "horizontal" || x.type === "vertical")) {
              const value = L.len !== undefined && L.len < 0 ? (Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]) * 180) / Math.PI : L.ang;
              cs.push({ id: uid(), type: "dim", curves: [e.id], prop: "angle", value });
            }
          }
          if (e.kind === "rect") {
            // The typed Width and Height are the whole rectangle's, in every mode
            // (a centre rectangle typed 100 × 150 used to come out 200 × 300).
            dim("w", memory.rect === "3pt" ? "len" : "w");
            dim("h", "h");
          }
          // An arc's typed radius (a centre arc's in the box on its radius line too) is kept as a dimension.
          // (A centre arc typed all the way round is the whole circle: its typed radius kept the same way.)
          if (e.kind === "arc" || k === "arc") {
            const key = memory.arc === "center" && L.r === undefined ? "len" : "r";
            // A radius too small to reach between the arc's ends: the arc is the half circle the preview showed, and
            // that is the size kept. (The typed one went on as a dimension no arc there can meet, and the sketch
            // could not be solved.)
            const made = e.kind === "arc" ? arcFrom3(e.a, e.m, e.b)?.r : e.kind === "circle" ? e.radius : undefined;
            const typed = L[key];
            if (made !== undefined && typed !== undefined && Math.abs(typed) < made * (1 - 1e-9)) {
              this.app.ui.toast(`An arc between those ends can't be smaller than R${fmtLen(made)}: it is drawn at that`);
              L[key] = made;
            }
            dim("radius", key);
          }
          if (e.kind === "circle" && k !== "arc") dim("diameter", "r");
          if (e.kind === "polygon" && memory.polygon === "inscribed") dim("radius", "r");
          // (Typed across its flats, to a side's middle, or as a side: kept as the radius that makes it.)
          if (e.kind === "polygon" && (memory.polygon === "inscribed" ? L.r === undefined && L.af !== undefined : L.r !== undefined || L.af !== undefined)) cs.push({ id: uid(), type: "dim", curves: [e.id], prop: "radius", value: e.radius });
          if (e.kind === "ellipse") (dim("dx", "rx"), dim("dy", "ry"));
          this.lockExprs = {};
          // A centre placed on an existing point stays on it.
          // (An ellipse only when drawn from its centre: by its axis' ends or in a box the first tap is an end or a corner -
          // held as its centre, one started on the origin jumped there.)
          const centred = (e.kind === "circle" && memory.circle === "center") || (e.kind === "polygon" && memory.polygon !== "edge") || (e.kind === "ellipse" && memory.ellipse === "center") || (e.kind === "rect" && memory.rect === "center") || (k === "arc" && memory.arc === "center");
          if (settings.value.autoConstrain && centred && this.startRef) {
            cs.push({ id: uid(), type: "coincident", pts: [{ e: e.id, p: "c" }, this.startRef] });
          } else if (centred && e.kind !== "rect") cs.push(...this.snapKeeps(this.startSnap, { e: e.id, p: "c" }));
          // The centre's X / Y typed with a variable (a handle at "Ws/2 - S/2"):
          // held there, and it follows the variable (it was worked out once and forgotten).
          const c0 = this.pts[0];
          const atExpr = [0, 1].map((i) => {
            const x = this.firstExprs[i];
            return x && Math.abs(x.v - c0[i]) < 1e-9 ? x.text : null;
          });
          if (centred && atExpr.some((x) => x)) cs.push({ id: uid(), type: "fix", pts: [{ e: e.id, p: "c" }], at: [c0[0], c0[1]], atExpr });
          this.firstExprs = [];
          // An arc between two points it was tapped on stays joined to them (it
          // came loose when its radius was typed: nothing tied its ends).
          if (e.kind === "arc" && memory.arc === "3pt" && settings.value.autoConstrain) {
            if (this.startRef) cs.push({ id: uid(), type: "coincident", pts: [{ e: e.id, p: "a" }, this.startRef] });
            if (this.secondRef) cs.push({ id: uid(), type: "coincident", pts: [{ e: e.id, p: "b" }, this.secondRef] });
            // (An end on the origin, the model or a curve stays there too, as a line's end does. Nothing held it: the
            // radius changed later moved the end off the origin.)
            if (!this.startRef) cs.push(...this.snapKeeps(this.startSnap, { e: e.id, p: "a" }));
            if (!this.secondRef) cs.push(...this.snapKeeps(this.secondSnap, { e: e.id, p: "b" }));
            // Bent to run smoothly on from a line (the Tangent snap): it stays that way. (Not with a radius typed: the
            // bend is then the radius's, wherever the pointer was - kept tangent as well, the sketch could not be solved.)
            for (const curve of new Set(L.r === undefined ? (this.cursor?.tan ?? []) : [])) cs.push({ id: uid(), type: "tangent", curves: [curve, e.id] });
          }
          // A conic's ends stay on what they were tapped on too.
          if (e.kind === "spline" && k === "arc" && settings.value.autoConstrain) {
            if (this.startRef) cs.push({ id: uid(), type: "coincident", pts: [{ e: e.id, p: "k0" }, this.startRef] });
            if (this.secondRef) cs.push({ id: uid(), type: "coincident", pts: [{ e: e.id, p: `k${e.points.length - 1}` }, this.secondRef] });
          }
          // A rectangle's corners where they were tapped (on another shape's point, the origin, the model, a curve):
          // held there, as a line's end is. (Nothing held them: a side's length changed later grew the rectangle
          // both ways and the corner tapped on the origin left it.) A centre rectangle's centre the same.
          if (e.kind === "rect") {
            const last = locked ? null : this.cursor;
            const taps: [Snap | null | undefined, Vec2][] =
              memory.rect === "3pt" ? [[this.startSnap, this.pts[0]], [this.secondSnap, this.pts[1]]] : memory.rect === "center" ? [[last, this.pts[1]]] : [[this.startSnap, this.pts[0]], [last, this.pts[1]]];
            if (memory.rect === "center" && !(settings.value.autoConstrain && this.startRef)) cs.push(...this.snapKeeps(this.startSnap, { e: e.id, p: "c" }));
            for (const [s, at] of taps) {
              const k = s && pointsOf(e).find((q) => q.p !== "c" && Math.hypot(q.at[0] - at[0], q.at[1] - at[1]) < 1e-6);
              if (!s || !k) continue;
              // (Not onto another shape's point: a rectangle is free to turn, and joined there it turned a few
              // degrees and went off its round sizes when that shape changed.)
              if (s.ref) continue;
              cs.push(...this.snapKeeps(s, { e: e.id, p: k.p }));
            }
          }
          this.secondRef = null;
          this.secondSnap = null;
        }
        this.pts = [];
        this.locks = {};
        this.typedThisShape = false;
        this.app.ui.setLabel(0, 0, null);
        if (e) this.commitAdd([e], cs);
        // A closed shape: back to Select (an arc is open - keep drawing them; a conic too; so is a line from its middle).
        if (e && e.kind !== "arc" && !(k === "arc" && memory.arc === "conic") && k !== "line") {
          this.shapeClosed();
          // (A circle with no size typed: its diameter box beside it, to type now.)
          if (e.kind === "circle" && !cs.some((c) => c.type === "dim")) {
            this.freshCircle = e.id;
            this.refreshPickBox();
          }
          // (A rectangle: its width, Enter, its height; a polygon: its radius.)
          if ((e.kind === "rect" || e.kind === "polygon") && !cs.some((c) => c.type === "dim")) {
            this.freshSteps = { id: e.id, i: 0, steps: e.kind === "rect" ? [{ prop: "w", label: "Rectangle width", side: 0 }, { prop: "h", label: "Rectangle height", side: 1 }] : [{ prop: "radius", label: "Polygon radius" }] };
            this.refreshPickBox();
          }
          return;
        }
      }
    }
    if (k === "rect" || k === "circle" || k === "polygon" || k === "ellipse" || k === "arc") this.setHint();
    this.updatePanel();
    this.refreshPreview();
  }

  /** Done / Enter in the card: the shape at its typed size (the first point is where it was tapped). */
  private finishTyped(): void {
    if (!this.pts.length) return;
    if (!Object.keys(this.locks).length) return this.app.ui.toast(document.querySelector("input.invalid") ? "That size can't be read - try a number like 20.8, or 36/sqrt(3)" : "Type a size first (or tap where it should end)");
    // No pointer to go by (a phone): the typed size from the first point, up and to the right.
    if (!this.cursor) this.cursor = { uv: [...this.pts[0]] as Vec2 };
    // A line's angle typed and no length, with no pointer away from its start to measure one: said. (Done did nothing.)
    const to = this.kind === "line" && this.locks.len === undefined ? this.lockedCursor() : null;
    if (to && samePt(to, this.pts[this.pts.length - 1])) return this.app.ui.toast("Type a length too (or tap where the line should end)");
    this.addPoint(this.cursor!.uv, 1);
  }

  private finishByKey(): void {
    if (this.kind === "spline") return this.finishSpline(false);
    if (this.kind === "text" && this.pts.length) return void this.commitText();
    if (this.kind === "offset" && this.edit.offsetOf) return this.applyOffset();
    if (this.kind === "fill" && this.fillAt) return void this.applyFill();
    if (this.isSelectionTool() && this.selected.size) return this.applyTransform();
    // A size typed: placed as Done would (the first point typed on a phone
    // leaves no pointer to go by - the shape went, before).
    if (this.pts.length && Object.keys(this.locks).length) return this.finishTyped();
    this.resetDrawing();
  }

  /** Equation curve: x(t) and y(t) typed as formulas, made a spline through its points (asked again till it reads). */
  private async equationCurve(): Promise<void> {
    let v = equationMemory;
    for (;;) {
      const got = await this.app.ui.dialog(
        "Equation curve",
        [
          { key: "x", label: "x(t)", value: v.x, placeholder: "20*cos(t)" },
          { key: "y", label: "y(t)", value: v.y, placeholder: "10*sin(t)" },
          { key: "t0", label: "t from", value: v.t0 },
          { key: "t1", label: "t to", value: v.t1, placeholder: "2*pi" },
          { key: "n", label: "Points", value: v.n },
        ],
        `In ${UNIT_LABEL[units()]}, from the sketch's origin. Angles in radians (t from 0 to 2*pi goes round once). sin cos tan sqrt abs exp ln log pow min max, pi and e can be used.`,
        { label: "Add", icon: "spline" },
      );
      if (!got) return;
      v = equationMemory = { x: got.x, y: got.y, t0: got.t0, t1: got.t1, n: got.n };
      try {
        const num = (text: string, what: string) => {
          const r = evaluate(text, "number");
          if (r === null) throw new Error(`${what}: that can't be read`);
          return r;
        };
        const mm = 1 / toDisplay(1);
        const e = equationSpline(uid(), `(${got.x})*${mm}`, `(${got.y})*${mm}`, num(got.t0, "t from"), num(got.t1, "t to"), num(got.n, "Points"));
        this.commitAdd([e]);
        this.app.ui.toast(`Equation curve added (${e.kind === "spline" ? e.points.length : 0} points)`);
        return;
      } catch (err) {
        this.app.ui.toast(`Equation curve: ${(err as Error).message}`, "error");
      }
    }
  }

  private finishSpline(closed: boolean): void {
    const shut = closed && this.pts.length >= 3;
    // Its first point tapped on another shape's point, the origin, the model or a curve: held there, as a line's end
    // is. (Nothing held it: a curve joined to it and changed later pulled it off the origin.)
    const id = uid();
    const s = this.startSnap;
    const cs: SketchConstraint[] = s?.ref && settings.value.autoConstrain ? [{ id: uid(), type: "coincident", pts: [{ e: id, p: "k0" }, s.ref] }] : this.snapKeeps(s, { e: id, p: "k0" });
    // Its last point the same. (Only its first was held: a curve drawn from one line to another came off the second.)
    const end = this.lastTap;
    if (!shut && this.pts.length >= 2 && end?.n === this.pts.length) {
      const p = { e: id, p: `k${this.pts.length - 1}` };
      if (end.ref && settings.value.autoConstrain) cs.push({ id: uid(), type: "coincident", pts: [p, end.ref] });
      else cs.push(...this.snapKeeps(end.snap, p));
    }
    if (this.pts.length >= 2) this.commitAdd([{ id, kind: "spline", points: this.pts, closed: shut, mode: splineMode() }], cs);
    if (shut) return this.shapeClosed();
    this.resetDrawing();
  }

  /** A shape was closed: the drawing tool is put down (Select), ready to turn the view and extrude it. */
  private shapeClosed(): void {
    this.resetDrawing();
    this.setKind("select");
    // Done drawing, most likely: Exit Sketch pulses (until the next thing is drawn).
    this.exitPulse = true;
    this.updateMenu();
    // (And the guide says so: Exit, pulsing, is next.)
    this.setHint();
  }

  /** Exit Sketch pulsing: a shape was just closed, nothing drawn since. */
  private exitPulse = false;

  /** The sketch whose shape was just closed (nothing drawn since): left now, that shape is the one to pull into 3D. */
  get justClosed(): string | null {
    return this.exitPulse && this.sketchId ? this.sketchId : null;
  }

  private stopExitPulse(): void {
    if (!this.exitPulse) return;
    this.exitPulse = false;
    this.updateMenu();
  }

  /** Arc being drawn: its middle point so far (both ends placed). */
  private arcM: Vec2 | null = null;
  /** Arc being bent by a drag: where the drag began, and the middle then. */
  private arcBend: { from: Vec2; m0: Vec2; x: number; y: number; moved: boolean } | null = null;

  /**
   * A first guess at the arc's bend from a to b: carrying on smoothly from
   * the line or arc it starts on (tangent), else a gentle bow to the left.
   */
  private defaultArcMid(a: Vec2, b: Vec2): Vec2 {
    const c: Vec2 = [b[0] - a[0], b[1] - a[1]];
    const L = Math.hypot(...c);
    const bow: Vec2 = [(a[0] + b[0]) / 2 - c[1] * 0.3, (a[1] + b[1]) / 2 + c[0] * 0.3];
    if (L < 1e-12) return bow;
    // The direction a curve ending at a arrives in.
    let t: Vec2 | null = null;
    for (const e of this.entities) {
      if (e.kind === "line") {
        if (samePt(e.b, a)) t = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
        else if (samePt(e.a, a)) t = [e.a[0] - e.b[0], e.a[1] - e.b[1]];
      } else if (e.kind === "arc") {
        const k = arcFrom3(e.a, e.m, e.b);
        if (!k) continue;
        const end = samePt(e.b, a) ? e.b : samePt(e.a, a) ? e.a : null;
        if (!end) continue;
        // Tangent at that end, pointing out of the arc.
        const r: Vec2 = [end[0] - k.c[0], end[1] - k.c[1]];
        // (Pointing away from the arc's own middle.)
        let tt: Vec2 = [-r[1], r[0]];
        if ((e.m[0] - end[0]) * tt[0] + (e.m[1] - end[1]) * tt[1] > 0) tt = [-tt[0], -tt[1]];
        t = tt;
      }
      if (t) break;
    }
    if (!t) return bow;
    const tl = Math.hypot(...t);
    if (tl < 1e-12) return bow;
    const u: Vec2 = [t[0] / tl, t[1] / tl];
    // Circle through a and b, tangent to u at a: its centre is on the normal at a.
    const n: Vec2 = [-u[1], u[0]];
    const nc = n[0] * c[0] + n[1] * c[1];
    if (Math.abs(nc) < 1e-9 * L) return bow; // straight on: no arc does that
    const rad = (L * L) / (2 * nc);
    const ctr: Vec2 = [a[0] + n[0] * rad, a[1] + n[1] * rad];
    const R = Math.abs(rad);
    const mid: Vec2 = [(a[0] + b[0]) / 2 - ctr[0], (a[1] + b[1]) / 2 - ctr[1]];
    const ml = Math.hypot(...mid);
    // Going on along u first: the short way round if u leans towards b, else the long way.
    const sign = u[0] * c[0] + u[1] * c[1] >= 0 ? 1 : -1;
    if (ml < 1e-9 * L) return [ctr[0] + u[0] * R, ctr[1] + u[1] * R];
    return [ctr[0] + (sign * mid[0] * R) / ml, ctr[1] + (sign * mid[1] * R) / ml];
  }

  /** The entity the current points describe (also used for the preview). */
  private buildShape(pts: Vec2[]): SketchEntity | null {
    const [a, b, c] = pts;
    const id = uid();
    switch (this.kind) {
      case "line":
        if (!b) return null;
        // (From its middle: the other end is as far the other way.)
        return midLine("line") ? { id, kind: "line", a: [2 * a[0] - b[0], 2 * a[1] - b[1]], b } : { id, kind: "line", a, b };
      case "arc":
        if (!b) return null;
        if (!c) return { id, kind: "line", a, b };
        if (memory.arc === "center") return centreArc(id, a, b, c, this.locks.a1 !== undefined);
        if (memory.arc === "conic") return conicSpline(id, a, c, b, memory.rho);
        return arcFrom3(a, c, b) ? { id, kind: "arc", a, m: c, b } : null;
      case "rect": {
        if (!b) return null;
        if (memory.rect === "3pt") {
          const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
          const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (!c) return w > 0 ? { id, kind: "line", a, b } : null;
          // Height = signed distance of c from the a–b edge.
          const h = (c[1] - a[1]) * Math.cos(ang) - (c[0] - a[0]) * Math.sin(ang);
          const center: Vec2 = [(a[0] + b[0]) / 2 - (Math.sin(ang) * h) / 2, (a[1] + b[1]) / 2 + (Math.cos(ang) * h) / 2];
          return Math.abs(h) > 1e-9 ? { id, kind: "rect", center, w, h: Math.abs(h), rotation: ang } : null;
        }
        if (memory.rect === "mid") {
          // The first tap the middle of one side (along X), the second a corner of the side across.
          const w = Math.abs(b[0] - a[0]) * 2;
          const h = Math.abs(b[1] - a[1]);
          return w > 1e-9 && h > 1e-9 ? { id, kind: "rect", center: [a[0], (a[1] + b[1]) / 2], w, h, rotation: 0 } : null;
        }
        const center: Vec2 = memory.rect === "center" ? a : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const w = Math.abs(b[0] - a[0]) * (memory.rect === "center" ? 2 : 1);
        const h = Math.abs(b[1] - a[1]) * (memory.rect === "center" ? 2 : 1);
        return w > 1e-9 && h > 1e-9 ? { id, kind: "rect", center, w, h, rotation: 0 } : null;
      }
      case "circle": {
        if (!b) return null;
        if (memory.circle === "3pt") {
          // Two points so far: the chord; the third puts the circle through all three.
          if (!c) return Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-9 ? { id, kind: "line", a, b } : null;
          const k = arcFrom3(a, b, c);
          return k ? { id, kind: "circle", center: k.c, radius: k.r } : null;
        }
        if (memory.circle === "2pt") {
          const r = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2;
          return r > 1e-9 ? { id, kind: "circle", center: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], radius: r } : null;
        }
        const r = Math.hypot(b[0] - a[0], b[1] - a[1]);
        return r > 1e-9 ? { id, kind: "circle", center: a, radius: r } : null;
      }
      case "polygon": {
        const d = b ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0;
        if (d <= 1e-9) return null;
        const n = memory.sides;
        const t = Math.atan2(b[1] - a[1], b[0] - a[0]);
        if (memory.polygon === "circumscribed") return { id, kind: "polygon", center: a, radius: d / Math.cos(Math.PI / n), sides: n, angle: t + Math.PI / n };
        if (memory.polygon === "edge") {
          // A side from a to b; the middle to its left, square to it.
          const R = d / (2 * Math.sin(Math.PI / n));
          const h = d / 2 / Math.tan(Math.PI / n);
          const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          const c: [number, number] = [m[0] - ((b[1] - a[1]) / d) * h, m[1] + ((b[0] - a[0]) / d) * h];
          return { id, kind: "polygon", center: c, radius: R, sides: n, angle: Math.atan2(a[1] - c[1], a[0] - c[0]) };
        }
        return { id, kind: "polygon", center: a, radius: d, sides: n, angle: t };
      }
      case "ellipse": {
        if (!b) return null;
        // In a box: the two corners of the box round it (square to the sketch).
        if (memory.ellipse === "box") {
          const rx = Math.abs(b[0] - a[0]) / 2;
          const ry = Math.abs(b[1] - a[1]) / 2;
          return rx > 1e-9 && ry > 1e-9 ? { id, kind: "ellipse", center: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], rx, ry, rotation: 0 } : null;
        }
        // By the two ends of its long axis: the centre between them.
        if (memory.ellipse === "axis") {
          const m: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          const rx = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2;
          const rot = Math.atan2(b[1] - a[1], b[0] - a[0]);
          let ry = rx / 2;
          if (c) ry = Math.abs((c[1] - m[1]) * Math.cos(rot) - (c[0] - m[0]) * Math.sin(rot));
          if (this.locks.ry !== undefined) ry = this.locks.ry / 2;
          return rx > 1e-9 && ry > 1e-9 ? { id, kind: "ellipse", center: m, rx, ry, rotation: rot } : null;
        }
        const rx = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const rot = Math.atan2(b[1] - a[1], b[0] - a[0]);
        let ry = rx / 2;
        if (c) ry = Math.abs((c[1] - a[1]) * Math.cos(rot) - (c[0] - a[0]) * Math.sin(rot));
        if (this.locks.ry !== undefined) ry = Math.abs(this.locks.ry) / 2;
        return rx > 1e-9 && ry > 1e-9 ? { id, kind: "ellipse", center: a, rx, ry, rotation: rot } : null;
      }
      case "spline":
        return pts.length >= 2 ? { id, kind: "spline", points: pts, closed: false, mode: splineMode() } : null;
    }
    return null;
  }

  /**
   * Undo / Redo while drawing: the shape under way stops - a line chain went
   * on from the point of the line just undone (and was tied to that line).
   */
  stopDrawing(): void {
    if (this.pts.length) this.resetDrawing();
  }

  /**
   * Undo while points are being placed that aren't in the drawing yet (a
   * spline, an arc's ends): the last point goes. True when that was the undo.
   */
  undoPoint(): boolean {
    // (3D Sketch: the line waiting for the next press is let go - the undo takes back its last part in the sketch,
    // and the next press starts a new line.)
    if (this.kind === "bodyDraw" && this.bd) {
      this.bd = null;
      this.clearBodyLine();
      this.updatePanel();
      return false;
    }
    // (A corner just rounded, its radius still showing: that round is what the undo takes back. The one before it went
    // too, and Redo brought back only that one.)
    if (this.filletEdit) return this.cancelFillet(), true;
    if (!this.pts.length || (this.kind === "line" && !midLine("line"))) return false;
    // (A text open again: the undo closes its window, everything as it was.)
    if (this.textEdit) return this.setKind("select"), true;
    this.pts.pop();
    if (!this.pts.length) this.resetDrawing();
    this.setHint();
    this.updatePanel();
    this.refreshPreview();
    return true;
  }

  private resetDrawing(): void {
    this.pts = [];
    this.tanPicks = [];
    this.arcM = null;
    this.arcBend = null;
    this.locks = {};
    // (Formulas typed for a shape given up go with it: kept, the next shape given the same number plainly followed
    // the variable.)
    this.lenExpr = null;
    this.lockExprs = {};
    this.lastLineId = null;
    this.chainFirstId = null;
    this.startRef = null;
    this.startSnap = null;
    this.firstSnap = null;
    this.typedThisShape = false;
    this.lockIndex = 0;
    this.typing.reset();
    this.edit.picking = undefined;
    this.edit.offsetOf = this.edit.offsetEdge = this.edit.offsetGrip = this.edit.offsetMore = undefined;
    this.lightEdges(null);
    this.dropOffsetGrip();
    this.edit.extendFrom = this.edit.alignFrom = undefined;
    this.edit.filletFrom = undefined;
    this.cancelFillet();
    this.clearPreviewJoin();
    this.clearOverlays();
    this.hideLineDim();
    this.hideSizeTags();
    this.app.ui.setLabel(0, 0, null);
    this.updatePanel();
    this.setHint();
  }

  // -------------------------------------------------------------- preview

  // ----------------------------------------------- linear pattern gimbal

  /** Arrows showing which way a linear pattern runs: drag one to set direction and spacing. */
  private patGimbal: Gimbal | null = null;
  private patDrag: { axis: number; from: ToolPointer; center: Vec2; moved?: boolean } | null = null;
  private patBox: PatternBox | null = null;
  private patMeasure: "between" | "total" = "between";

  private selectionCentre(): Vec2 | null {
    const sel = this.entities.filter((e) => this.selected.has(e.id));
    return sel.length ? centroidOf(sel) : null;
  }

  private refreshPatternGimbal(): void {
    const c = this.kind === "patternLinear" && this.phase === "draw" && this.plane ? this.selectionCentre() : null;
    if (!c) {
      this.patGimbal?.dispose();
      this.patGimbal = null;
      this.patGimbalBack?.dispose();
      this.patGimbalBack = null;
      this.patBox?.dispose();
      this.patBox = null;
      return;
    }
    const plane = this.plane!;
    // Four arrows - right, up, left, down - and the pattern runs the way of the one tapped (or dragged, for the
    // spacing too). They stand still while the pattern runs along one of them: only a way typed at an angle
    // turns them, so that one of them points along it.
    const way = Math.hypot(this.edit.dx, this.edit.dy) > 1e-12 ? Math.atan2(this.edit.dy, this.edit.dx) : this.patAng;
    const quarter = (way - this.patAng) / (Math.PI / 2);
    const ang = Math.abs(quarter - Math.round(quarter)) < 1e-9 ? this.patAng : way;
    const u = sketchToWorld({ ...plane, origin: [0, 0, 0] }, [Math.cos(ang), Math.sin(ang)]).toArray() as Vec3;
    const v = sketchToWorld({ ...plane, origin: [0, 0, 0] }, [-Math.sin(ang), Math.cos(ang)]).toArray() as Vec3;
    if (!this.patGimbal || !this.patGimbalBack || this.patAng !== ang) {
      this.patGimbal?.dispose();
      this.patGimbalBack?.dispose();
      const parts = (q: GimbalPart) => q.kind === "axis" && q.i < 2;
      this.patGimbal = new Gimbal(this.app.view, { axes: [u, v, plane.normal], parts });
      this.patGimbalBack = new Gimbal(this.app.view, { axes: [scale3(u, -1), scale3(v, -1), plane.normal], parts });
      this.patAng = ang;
    }
    const at = sketchToWorld(plane, c).toArray() as Vec3;
    this.patGimbal.setCenter(at);
    this.patGimbalBack.setCenter(at);
  }
  private patGimbalBack: Gimbal | null = null;

  /** Which of the pattern's four arrows is under the pointer: 0 right, 1 up, 2 left, 3 down (as they stand); null: none. */
  private patArrowAt(p: ToolPointer): number | null {
    const a = this.patGimbal?.hit(p);
    if (a?.kind === "axis" && a.i < 2) return a.i;
    const b = this.patGimbalBack?.hit(p);
    return b?.kind === "axis" && b.i < 2 ? b.i + 2 : null;
  }

  private lightPatArrow(k: number | null): void {
    this.patGimbal?.setHot(k !== null && k < 2 ? { kind: "axis", i: k as 0 | 1 } : null);
    this.patGimbalBack?.setHot(k !== null && k >= 2 ? { kind: "axis", i: (k - 2) as 0 | 1 } : null);
  }

  /** An arrow tapped: the pattern runs that way, as far apart as it was (or just clear of what is picked, while that was never set). */
  private pointPattern(k: number): void {
    const a = this.patAng + (k * Math.PI) / 2;
    const L = Math.hypot(this.edit.dx, this.edit.dy);
    const auto = this.patAuto !== null && Math.abs(L - this.patAuto) < 1e-9;
    const keep = L > 1e-12 ? L : 10;
    this.edit.dx = Math.cos(a) * keep;
    this.edit.dy = Math.sin(a) * keep;
    if (auto || !(L > 1e-12)) this.autoPatternSpacing();
    this.patDirDeg = null;
    this.refreshPreview();
    this.updatePanel();
    this.showPatternBox();
    this.setHint("The copies run that way. Tap another arrow to change it, drag one to space them, or type the count and the spacing.");
  }
  private patAng = 0;
  /** The pattern direction typed (kept while the spacing is 0). */
  private patDirDeg: number | null = null;

  private startPatternDrag(p: ToolPointer): boolean {
    const k = this.patArrowAt(p);
    const c = this.selectionCentre();
    if (k === null || !c) return false;
    this.patDrag = { axis: k, from: p, center: c };
    this.patTotal = 0;
    this.patBox?.dispose();
    this.patBox = null;
    return true;
  }

  private dragPattern(p: ToolPointer): void {
    const dr = this.patDrag!;
    const plane = this.plane!;
    // (A press that has not moved is a tap on the arrow: which way, not how far.)
    if (!dr.moved && Math.hypot(p.x - dr.from.x, p.y - dr.from.y) < 5) return;
    dr.moved = true;
    // The arrow's direction in the sketch.
    const a = this.patAng + (dr.axis * Math.PI) / 2;
    const dir2: Vec2 = [Math.cos(a), Math.sin(a)];
    const dirW = sketchToWorld({ ...plane, origin: [0, 0, 0] }, dir2).toArray() as Vec3;
    const view = this.app.view;
    let d = axisDrag(view, sketchToWorld(plane, dr.center).toArray() as Vec3, dirW, dr.from, p);
    const step = niceStepOf(view.cam.worldPerPixel(view.height) * 4);
    if (!p.shift) d = Math.round(d / step) * step;
    if (Math.abs(d) < 1e-12) return;
    // The drag sets the spacing between neighbours (or the whole run, in Total mode).
    const n = Math.max(2, this.edit.count);
    const spacing = this.patMeasure === "total" ? d / (n - 1) : d;
    this.edit.dx = dir2[0] * spacing;
    this.edit.dy = dir2[1] * spacing;
    this.app.ui.setLabel(p.x, p.y, `${fmtLen(Math.abs(d))} · ${n} copies`);
    this.refreshPreview();
  }

  private endPatternDrag(): void {
    // An arrow pressed and let go where it was: the copies run that way (a press on an arrow starts as a drag).
    const tapped = this.patDrag && !this.patDrag.moved ? this.patDrag.axis : null;
    this.patDrag = null;
    if (tapped !== null) {
      this.app.ui.setLabel(0, 0, null);
      this.lightPatArrow(null);
      return this.pointPattern(tapped);
    }
    this.app.ui.setLabel(0, 0, null);
    this.lightPatArrow(null);
    this.refreshPatternGimbal();
    this.updatePanel();
    this.showPatternBox();
  }

  /**
   * A pattern's count as typed: no more copies than a count from a variable makes (said when more is typed). 200000
   * typed (a key held a moment too long) made the tool throw on each redraw, and a few thousand made the page crawl.
   */
  private patCount(v: number): number {
    if (v <= REPEAT_MOST) return v;
    this.app.ui.toast(`Up to ${REPEAT_MOST} copies in a sketch pattern: ${REPEAT_MOST} it is`);
    return REPEAT_MOST;
  }

  /** Count and spacing, typed right where the pattern is. */
  private showPatternBox(): void {
    const c = this.selectionCentre();
    if (!c || !this.plane) return;
    const spacing = Math.hypot(this.edit.dx, this.edit.dy);
    const n = Math.max(2, this.edit.count);
    this.patBox?.dispose();
    this.patBox = new PatternBox(this.app.view, {
      count: n,
      spacing: this.patMeasure === "total" ? spacing * (n - 1) : spacing,
      measure: this.patMeasure,
      onChange: (v) => {
        this.patMeasure = v.measure;
        // (A plain number typed over a count from a variable: the number it is. It went on following the variable.)
        if (v.count !== this.edit.count) this.edit.countExpr = undefined;
        this.edit.count = this.patCount(v.count);
        const each = v.measure === "total" ? v.spacing / Math.max(1, v.count - 1) : v.spacing;
        const L = Math.hypot(this.edit.dx, this.edit.dy) || 1;
        const dir: Vec2 = L > 1e-12 && spacing > 1e-12 ? [this.edit.dx / L, this.edit.dy / L] : [Math.cos(this.patAng), Math.sin(this.patAng)];
        this.edit.dx = dir[0] * each;
        this.edit.dy = dir[1] * each;
        this.refreshPreview();
        this.updatePanel();
      },
      onCommit: () => {
        this.patBox?.dispose();
        this.patBox = null;
        this.applyTransform();
      },
    });
    const end: Vec2 = [c[0] + this.edit.dx * (n - 1), c[1] + this.edit.dy * (n - 1)];
    this.patBox.place(sketchToWorld(this.plane, end).toArray() as Vec3);
  }

  private refreshPreview(p?: ToolPointer): void {
    this.placeOffsetGrip();
    if (this.phase !== "draw" || !this.plane) return;
    this.refreshPatternGimbal();
    this.clearOverlays();
    if (this.markOpenEnds) {
      const open = sketchReport(this.entities, this.constraints).open;
      if (open.length) {
        const m = new Points(new BufferGeometry().setFromPoints(open.map((q) => sketchToWorld(this.plane!, q.at, 0.02))), dotMaterial({ color: 0xff4040, size: 12 }));
        m.renderOrder = 11;
        m.userData.openEnds = open.length;
        this.addOverlay(m);
      }
    }
    const ghosts: SketchEntity[] = [];
    let label: string | null = null;
    const c = this.lockedCursor();
    this.updateLiveValues(c);
    // A line begun on the end of another line: where that line would carry on, dashed - the way to aim to run
    // straight on from it (the pointer snaps onto it, as onto the other guide lines).
    if (this.kind === "line" && this.pts.length && settings.value.snap.guideLines) this.drawGhosts(this.carriedOn(this.pts[this.pts.length - 1]), 0xffc23d, true);
    // A length box on the first side of a 3-point shape (or an arc's radius) stays up.
    let keepLineDim = false;
    if (["line", "arc", "rect", "circle", "polygon", "ellipse", "spline"].includes(this.kind) && this.pts.length && c) {
      const pts = this.kind === "line" ? [this.pts[this.pts.length - 1], c] : [...this.pts, c];
      const e = this.buildShape(pts);
      const yellow = 0xffc23d;
      // Arc, both ends placed: the bends that run smoothly on from the lines it ends on, dashed - where to aim.
      if (this.kind === "arc" && this.pts.length === 2) {
        const [a, b] = this.pts;
        const tangents = this.arcTangents().map((t, i): SketchEntity => ({ id: `arc-tangent-${i}`, kind: "arc", a, m: t.m, b }));
        if (tangents.length) this.drawGhosts(tangents, yellow, true);
      }
      // Arc by its centre: the centre shows from the first tap on.
      if ((this.kind === "arc" && memory.arc === "center") || midLine(this.kind)) this.drawCentreMark(this.pts[0]);
      // Arc, both ends placed and nothing to aim with (touch, or being bent): the bend so far.
      if (this.kind === "arc" && this.pts.length === 2 && this.arcM && (isCoarse || this.arcBend)) {
        const [a, b] = this.pts;
        if (arcFrom3(a, this.arcM, b)) ghosts.push({ id: "arc-preview", kind: "arc", a, m: this.arcM, b });
      } else if (this.kind === "arc" && memory.arc === "3pt" && this.pts.length === 1 && e?.kind === "line") {
        // Arc, first end placed: a dashed arc to the pointer shows what's coming (the bend comes with the third tap).
        const [a, b] = [e.a, e.b];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (L > 1e-9) {
          const m: Vec2 = [(a[0] + b[0]) / 2 - ((b[1] - a[1]) / L) * L * 0.3, (a[1] + b[1]) / 2 + ((b[0] - a[0]) / L) * L * 0.3];
          this.drawGhosts([{ id: "arc-preview", kind: "arc", a, m, b }], yellow, true);
        }
        // Its chord's length can be typed in the box (or in the card), like a line's.
        this.showLineDim(a, b);
        keepLineDim = true;
      } else if (this.kind === "arc" && memory.arc === "center" && this.pts.length === 1 && e?.kind === "line") {
        // Centre placed: the circle the arc will lie on, dashed, and its radius (typed in the box).
        const r = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
        if (r > 1e-9) this.drawGhosts([{ id: "arc-circle", kind: "circle", center: e.a, radius: r }], yellow, true);
        this.showLineDim(e.a, e.b);
        keepLineDim = true;
      } else if (e?.kind === "line" && this.pts.length === 1 && ((this.kind === "rect" && memory.rect === "3pt") || (this.kind === "circle" && memory.circle === "3pt"))) {
        // 3-point rectangle / circle, first point placed: a dashed guide to the
        // second (the side, or the chord - with the circle on it as a diameter).
        const ghosts: SketchEntity[] = [{ ...e, id: "first-side" }];
        const r = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) / 2;
        if (this.kind === "circle" && r > 1e-9) ghosts.push({ id: "chord-circle", kind: "circle", center: [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2], radius: r });
        this.drawGhosts(ghosts, yellow, true);
        this.showLineDim(e.a, e.b);
        keepLineDim = true;
      } else if (e?.kind === "line" && this.kind === "line" && phoneScreen() && !this.dragging && this.pts.length >= 1) {
        // Touch, a line just placed and its length being typed: no next segment
        // trailing to where the finger was (it only gets in the way) - the next tap places it.
        this.hideLineDim();
      } else if (e?.kind === "line") this.showLineDim(e.a, e.b);
      else {
        if (e) ghosts.push(e);
        label = dimLabel(e, pts);
      }
    }
    if (this.kind === "slot" && this.pts.length && c) {
      const out = this.buildSlot([...this.pts, c]);
      if (out) ghosts.push(...out.es);
      else if (this.pts.length === 1) this.drawGhosts([{ id: "slot-axis", kind: "line", a: this.pts[0], b: c }], 0xffc23d, true);
      else if (memory.slot === "arc3" && this.pts.length === 2) this.drawGhosts([{ id: "slot-axis", kind: "arc", a: this.pts[0], m: this.pts[1], b: c }], 0xffc23d, true);
    }
    if (!keepLineDim && !(this.kind === "line" && this.pts.length && c)) this.hideLineDim();
    // The points a shape has so far, each a yellow dot: on a phone a rectangle's centre was not shown once the finger
    // came up (the dot went with the finger, and nothing else was drawn till the next tap).
    if (["arc", "rect", "circle", "polygon", "ellipse", "spline"].includes(this.kind) && this.pts.length) {
      const m = new Points(new BufferGeometry().setFromPoints(this.pts.map((q) => sketchToWorld(this.plane!, q, 0.015))), dotMaterial({ color: 0xffc23d, size: 10 }));
      m.renderOrder = 10;
      this.addOverlay(m);
    }
    if (this.kind === "text" && this.pts.length && this.textEdit) void this.liveText();
    else if (this.kind === "text" && this.pts.length) {
      void textEntities(this.text || " ", this.pts[0], memory.textSize, (this.textAngle * Math.PI) / 180, memory.textFont, memory.textAlign, this.textPathPoints(), this.textOpts()).then((es) => {
        if (this.kind !== "text" || !this.pts.length || this.textEdit) return;
        this.drawGhosts(es);
      });
    }
    if (this.kind === "offset" && this.edit.offsetOf) ghosts.push(...this.offsetResult());
    if (this.kind === "fill" && this.fillHot) this.drawRegion(this.fillHot);
    if (this.isSelectionTool() && this.selected.size) ghosts.push(...this.transformed(true));
    // Rotate About: the point it turns around, and the path the selection's centre takes round it.
    if ((this.kind === "rotate" || this.kind === "patternCircular") && this.edit.pivot && this.selected.size) {
      const pv = this.edit.pivot;
      this.drawCentreMark(pv);
      const c = centroidOf(this.entities.filter((e) => this.selected.has(e.id)));
      const r = Math.hypot(c[0] - pv[0], c[1] - pv[1]);
      const sweep = ((this.kind === "rotate" ? this.edit.angle : this.edit.patAngle) * Math.PI) / 180;
      if (r > 1e-9 && Math.abs(sweep) > 1e-9) {
        const a0 = Math.atan2(c[1] - pv[1], c[0] - pv[0]);
        const at = (t: number): Vec2 => [pv[0] + r * Math.cos(a0 + sweep * t), pv[1] + r * Math.sin(a0 + sweep * t)];
        const n = Math.max(8, Math.ceil(Math.abs(sweep) / 0.1));
        this.drawGhosts([
          { id: "rot-radius", kind: "line", a: pv, b: c },
          { id: "rot-path", kind: "polyline", points: Array.from({ length: n + 1 }, (_, i) => at(i / n)), closed: false },
        ], 0x9fb4d6, true);
      }
    }
    // A circular pattern (or a turn) still waiting for its centre: an arrow from the nearest point of what is picked
    // to where the centre would go, and how far that is - how far out the copies will stand.
    let note: string | null = null;
    if (this.wantsCentre && this.cursor && p) {
      const at = this.cursor.uv;
      let best: { d: number; pt: Vec2 } | null = null;
      for (const e of this.entities) {
        if (!this.selected.has(e.id)) continue;
        const near = closestOnEntity(e, at);
        if (!best || near.d < best.d) best = { d: near.d, pt: near.pt };
      }
      const wpp = this.app.view.cam.worldPerPixel(this.app.view.height);
      if (best && best.d > wpp * 6) {
        const from = best.pt;
        const L = best.d;
        const u: Vec2 = [(at[0] - from[0]) / L, (at[1] - from[1]) / L];
        const h = Math.min(L * 0.4, wpp * 12);
        const wing = (s: number): Vec2 => [at[0] - u[0] * h - s * u[1] * h * 0.45, at[1] - u[1] * h + s * u[0] * h * 0.45];
        this.drawGhosts(
          [
            { id: "centre-arrow", kind: "line", a: from, b: at },
            { id: "centre-arrow-l", kind: "line", a: at, b: wing(1) },
            { id: "centre-arrow-r", kind: "line", a: at, b: wing(-1) },
          ],
          0x4fd18b,
        );
        this.drawCentreMark(from);
        note = `${fmtLen(L)} from the centre`;
      }
    }
    this.drawGhosts(ghosts);
    // Mirror: the axis (picked, or the line under the pointer) with a mirror mark on it.
    if (this.kind === "mirror" && this.selected.size) {
      let axis = this.edit.mirrorLine ?? null;
      // Its line being drawn: from the first tap to the pointer, with what that would make.
      const from = this.edit.picking === "mirrorDraw" ? this.edit.mirrorFrom : undefined;
      if (!axis && from) {
        this.drawCentreMark(from);
        const to = this.cursor?.uv;
        if (to && Math.hypot(to[0] - from[0], to[1] - from[1]) > 1e-9) {
          axis = [from, to];
          this.drawGhosts(this.entities.filter((y) => this.selected.has(y.id)).map((x: SketchEntity) => transformEntity(x, mirrorXf(from, to), false)));
        }
      }
      if (!axis && p && this.edit.picking !== "mirrorDraw") {
        const c = this.curveAt(p);
        const e = c && [...this.entities, ...this.boundary].find((x) => x.id === c.id);
        if (e?.kind === "line") {
          axis = [e.a, e.b];
          // What it would make, mirrored over that line.
          this.drawGhosts(this.entities.filter((y) => this.selected.has(y.id)).map((x: SketchEntity) => transformEntity(x, mirrorXf(e.a, e.b), false)));
        }
      }
      if (axis) this.drawMirrorAxis(axis);
    }
    // Midpoints of lines and sides: snap targets, shown so you can aim for them.
    if (settings.value.showGuidePoints && this.kind !== "fill") {
      const mids = [...this.entities, ...this.boundary].flatMap((e) => guidePoints(e).filter((g) => g.kind === "mid").map((g) => sketchToWorld(this.plane!, g.p, 0.01)));
      if (mids.length) {
        const m = new Points(new BufferGeometry().setFromPoints(mids), new PointsMaterial({ color: 0x9fb4d6, size: 6, sizeAttenuation: false, depthTest: false, transparent: true, opacity: 0.85 }));
        m.renderOrder = 9;
        this.addOverlay(m);
      }
    }
    // Snap marker + guide lines.
    if (this.cursor && settings.value.showGuidePoints) {
      const marker = new Points(new BufferGeometry().setFromPoints([sketchToWorld(this.plane, c ?? this.cursor.uv, 0.01)]), dotMaterial({ color: this.cursor.label ? 0x4fd18b : 0xffc23d, size: 11 }));
      marker.renderOrder = 10;
      this.addOverlay(marker);
      // What it snapped to, marked round the dot (bigger for a pen or a finger, whose tip hides a small one).
      const glyph = snapGlyphOf(this.cursor.label);
      if (glyph) {
        const big = this.pen || this.lastPointer === "touch";
        const mark = new Points(new BufferGeometry().setFromPoints([sketchToWorld(this.plane, c ?? this.cursor.uv, 0.01)]), snapGlyphMaterial(glyph, { color: 0x4fd18b, size: big ? 40 : 26 }));
        mark.renderOrder = 11;
        this.addOverlay(mark);
      }
      for (const [g0, g1] of this.cursor.guides ?? []) {
        const line = new Line(new BufferGeometry().setFromPoints([sketchToWorld(this.plane, g0), sketchToWorld(this.plane, g1)]), new LineDashedMaterial({ color: 0x4fd18b, dashSize: this.app.view.cam.worldPerPixel(this.app.view.height) * 5, gapSize: this.app.view.cam.worldPerPixel(this.app.view.height) * 4, depthTest: false }));
        line.computeLineDistances();
        this.addOverlay(line);
      }
    }
    if (p) {
      const hint = settings.value.showSnapHints && this.cursor?.label ? this.cursor.label : null;
      // While a shape is being drawn its size can be typed.
      const text = [label, note, hint].filter(Boolean).join("  ·  ");
      this.app.ui.setLabel(p.x, p.y, text ? (label ? `${text}  · type a value` : text) : null);
    }
    this.app.view.requestRender();
  }

  /** Size fields of the card (by number-field index): which lock each one shows, or null. */
  private liveKeys: (string | null)[] = [];
  /** Phones: the drawing tool's values card opened from its small Values chip (closed again when the shape is done). */
  private valuesOpen = false;

  /** The size a lock key stands for, with the next point at `c` (what the card shows before it's typed). */
  private liveValue(key: string, c: Vec2 | null): number | undefined {
    const a = this.pts[0];
    if (!a || !c) return undefined;
    const last = this.pts[this.pts.length - 1];
    const deg = (x: number) => Math.round(((x * 180) / Math.PI) * 1e4) / 1e4;
    // Not moved off the point just placed (a finger lifted there): the shape as it starts (an ellipse half as wide as long).
    const still = this.pts.length > 1 && Math.hypot(c[0] - last[0], c[1] - last[1]) < 1e-12;
    const e = this.buildShape(still ? this.pts : [...this.pts, c]);
    switch (key) {
      case "len":
        // (From its middle: the whole line, as the length typed is. It showed half.)
        return (midLine(this.kind) ? 2 : 1) * Math.hypot(c[0] - last[0], c[1] - last[1]);
      case "ang":
        return deg(Math.atan2(c[1] - last[1], c[0] - last[0]));
      case "dx":
        return c[0] - last[0];
      case "dy":
        return c[1] - last[1];
      case "w":
        return e?.kind === "rect" ? e.w : undefined;
      case "h":
        return e?.kind === "rect" ? e.h : undefined;
      case "r":
        if (this.kind === "circle") return memory.circle === "2pt" ? Math.hypot(c[0] - a[0], c[1] - a[1]) : 2 * Math.hypot(c[0] - a[0], c[1] - a[1]);
        if (this.kind === "arc" && memory.arc !== "center") return e?.kind === "arc" ? arcFrom3(e.a, e.m, e.b)?.r : undefined;
        return Math.hypot(c[0] - a[0], c[1] - a[1]);
      case "a0":
      case "a1": {
        const t = deg(Math.atan2(c[1] - a[1], c[0] - a[0]));
        return t < 0 ? t + 360 : t;
      }
      case "af":
        return 2 * Math.hypot(c[0] - a[0], c[1] - a[1]) * Math.cos(Math.PI / memory.sides);
      case "rx":
        return 2 * Math.hypot(c[0] - a[0], c[1] - a[1]);
      case "ry":
        return e?.kind === "ellipse" ? 2 * e.ry : undefined;
    }
    return undefined;
  }

  /** The card's size fields, as the pointer moves: what each would be (a typed one stays). */
  private updateLiveValues(c: Vec2 | null): void {
    this.updateSizeTags(c);
    if (!this.liveKeys.some((k) => k)) return;
    this.app.ui.updatePanelValues(this.liveKeys.map((k) => (k ? (this.locks[k] ?? this.liveValue(k, c)) : undefined)) as number[]);
  }

  // ------------------------------------------------------------ size tags
  // The sizes of the shape being drawn, in small tags by the pointer (a mouse, or a pen hovering): what each is
  // now, the one a typed number goes to lit, a typed one held. They take no taps (the click under them
  // places the point). A line has its own length box along it instead (see showLineDim).
  private liveLabels = new Map<string, { label: string; angle: boolean }>();
  private tagAt: { x: number; y: number } | null = null;
  private sizeTags: HTMLDivElement | null = null;
  private sizeTagsKey = "";

  private hideSizeTags(): void {
    this.sizeTags?.remove();
    this.sizeTags = null;
    this.sizeTagsKey = "";
  }

  /** The sizes that can be typed for the shape as it is now: shown by the pointer? (Not a line's: its box is on it.) */
  private get tagsShown(): boolean {
    const keys = this.lockKeys();
    // (Not in the tutorial: its sizes are set for the learner, and a tag would sit over the lit spot.)
    return this.phase === "draw" && this.pts.length > 0 && !!this.tagAt && !this.dragging && keys.length > 0 && keys[0] !== "len" && !document.body.classList.contains("tut-on");
  }

  private updateSizeTags(c: Vec2 | null): void {
    if (!this.tagsShown || !c) return this.hideSizeTags();
    const keys = this.lockKeys();
    const active = keys[Math.min(this.lockIndex, keys.length - 1)];
    const parts = keys.map((key) => {
      const info = this.liveLabels.get(key) ?? { label: key === "sides" ? "Sides" : key, angle: false };
      const v = key === "sides" ? memory.sides : (this.locks[key] ?? this.liveValue(key, c));
      const typing = key === active && this.typing.active;
      const text = typing ? `${this.typing.text}▌` : v === undefined ? "" : key === "sides" ? String(v) : info.angle ? fmtDeg(v) : fmtLen(v);
      return { key, label: info.label, text, on: key === active, held: key in this.locks };
    });
    // Drawn again only when what it says changed (it is asked for on every move of the pointer).
    const sig = JSON.stringify(parts);
    if (!this.sizeTags) {
      this.sizeTags = document.createElement("div");
      this.sizeTags.className = "size-tags";
      document.body.append(this.sizeTags);
      this.sizeTagsKey = "";
    }
    if (sig !== this.sizeTagsKey) {
      this.sizeTagsKey = sig;
      this.sizeTags.replaceChildren(
        ...parts.map((part) => {
          const tag = document.createElement("span");
          tag.className = `size-tag${part.on ? " on" : ""}${part.held ? " held" : ""}`;
          const name = document.createElement("i");
          name.textContent = part.label;
          const value = document.createElement("b");
          value.textContent = part.text;
          tag.append(name, value);
          return tag;
        }),
      );
      if (keys.length > 1) {
        const tab = document.createElement("span");
        tab.className = "size-tab";
        tab.textContent = "Tab";
        this.sizeTags.append(tab);
      }
    }
    // Below right of the pointer; the other side of it where that runs off the screen.
    const r = this.app.view.canvas.getBoundingClientRect();
    const w = this.sizeTags.offsetWidth;
    const h = this.sizeTags.offsetHeight;
    let x = r.left + this.tagAt!.x + 20;
    let y = r.top + this.tagAt!.y + 18;
    if (x + w > innerWidth - 8) x = r.left + this.tagAt!.x - 20 - w;
    if (y + h > innerHeight - 8) y = r.top + this.tagAt!.y - 18 - h;
    this.sizeTags.style.transform = `translate(${Math.round(Math.max(8, x))}px, ${Math.round(Math.max(8, y))}px)`;
  }

  /** A typed size; "sides" (polygon) is a count, not a lock. */
  private applyLock(key: string, v: number): void {
    if (key === "sides") {
      memory.sides = Math.max(3, Math.min(64, Math.round(v)));
      this.updateMenu();
      this.app.ui.updatePanelValues([memory.sides]);
    } else this.locks[key] = v;
    this.refreshPreview();
  }

  private lineDim: DimWidget | null = null;
  /** The last pointer was a pen (it hovers: see showLineDim). */
  private pen = false;
  /** What the last pointer was (a finger's or a pen's snap mark is drawn bigger). */
  private lastPointer: ToolPointer["type"] = "mouse";

  /** Length of the line being drawn: dimension line with arrows + a box you can type into. */
  private showLineDim(a: Vec2, b: Vec2): void {
    const plane = this.plane!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-9) return this.hideLineDim();
    // A pen hovering on to the next point: the box of the line just placed
    // stays to type in (it went the moment the pen moved) - the next line's
    // length is typed once it's placed, the same way.
    if (this.pen && this.kind === "line" && this.lineBox && !this.dragging) return this.hideLineDim();
    // The next line is under way: only its length shows - the box of the line
    // before goes (unless something was typed into it).
    if (this.lineBox && !this.lineBox.edited) this.closeLineBox();
    const w = (q: Vec2) => sketchToWorld(plane, q, 0.02).toArray() as Vec3;
    this.lineDim ??= new DimWidget(this.app.view, {
      solidColor: 0xffc23d,
      boxAt: "side",
      value: len,
      onInput: (v, text) => {
        if (v <= 0) return;
        this.locks.len = v;
        this.lenExpr = isExpression(text) ? { v, text: text.trim() } : null;
        this.typedThisShape = true;
        this.refreshPreview();
      },
      onCommit: () => this.placeTyped(),
    });
    this.lineDim.set(w(a), w(b));
    if (this.typing.active) this.lineDim.setText(`${this.typing.text}`);
    else this.lineDim.setValue(len);
  }

  private hideLineDim(): void {
    this.lineDim?.dispose();
    this.lineDim = null;
  }

  /** Enter after typing a size: place the point at that size. */
  private placeTyped(): void {
    this.lockIndex = 0;
    this.typedThisShape = false;
    this.typing.reset();
    if (this.cursor) this.addPoint(this.cursor.uv, 1);
    this.setHint();
  }

  /** The mirror axis: a long dash-dot line, and a pair of arrowheads facing it at the middle. */
  private drawMirrorAxis([a, b]: [Vec2, Vec2]): void {
    const d: Vec2 = [b[0] - a[0], b[1] - a[1]];
    const L = Math.hypot(...d);
    if (L < 1e-12) return;
    const u: Vec2 = [d[0] / L, d[1] / L];
    const n: Vec2 = [-u[1], u[0]];
    const wpp = this.app.view.cam.worldPerPixel(this.app.view.height);
    const ext = Math.max(L * 0.25, wpp * 40);
    const m: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const s = wpp * 14;
    const P = (x: number, y: number): Vec2 => [m[0] + u[0] * x + n[0] * y, m[1] + u[1] * x + n[1] * y];
    const COLOR = 0xc77dff;
    this.drawGhosts([{ id: "mirror-axis", kind: "line", a: [a[0] - u[0] * ext, a[1] - u[1] * ext], b: [b[0] + u[0] * ext, b[1] + u[1] * ext] }], COLOR, true);
    // ▶|◀ : two triangles pointing at the axis from either side.
    this.drawGhosts(
      [
        { id: "mirror-l", kind: "polyline", closed: true, points: [P(-s * 0.6, s * 1.6), P(s * 0.6, s * 1.6), P(0, s * 0.35)] },
        { id: "mirror-r", kind: "polyline", closed: true, points: [P(-s * 0.6, -s * 1.6), P(s * 0.6, -s * 1.6), P(0, -s * 0.35)] },
      ],
      COLOR,
    );
  }

  private drawGhosts(es: SketchEntity[], color = 0xffc23d, dashed = false): void {
    const wpp = this.app.view.cam.worldPerPixel(this.app.view.height);
    for (const e of es) {
      for (const poly of entityPolylines(e)) {
        const mat = dashed ? new LineDashedMaterial({ color, depthTest: false, dashSize: wpp * 7, gapSize: wpp * 5 }) : new LineBasicMaterial({ color, depthTest: false });
        const line = new Line(new BufferGeometry().setFromPoints(poly.map((q) => sketchToWorld(this.plane!, q, 0.02))), mat);
        if (dashed) line.computeLineDistances();
        line.renderOrder = 9;
        this.addOverlay(line);
      }
    }
    this.app.view.requestRender();
  }

  /** A point marker (an arc's centre while it's drawn). */
  /** The lines that end at `from`, each carried on past that end (a stretch of it, to show the way). */
  private carriedOn(from: Vec2): SketchEntity[] {
    const wpp = this.app.view.cam.worldPerPixel(this.app.view.height);
    const out: SketchEntity[] = [];
    for (const e of [...this.entities, ...this.boundary]) {
      if (e.kind !== "line") continue;
      const atA = Math.hypot(e.a[0] - from[0], e.a[1] - from[1]) < 1e-9;
      const atB = Math.hypot(e.b[0] - from[0], e.b[1] - from[1]) < 1e-9;
      if (atA === atB) continue;
      const other = atA ? e.b : e.a;
      const L = Math.hypot(from[0] - other[0], from[1] - other[1]);
      if (L < 1e-9) continue;
      const far = Math.max(L, wpp * 260);
      out.push({ id: `carried-${e.id}`, kind: "line", a: from, b: [from[0] + ((from[0] - other[0]) / L) * far, from[1] + ((from[1] - other[1]) / L) * far] });
    }
    return out;
  }

  /** Where the sketch's curves lie on one another, found again only when the curves change (it is asked for at every move of the pointer). */
  private overlapsFor: { of: SketchEntity[]; id: string | null; list: Overlap[] } | null = null;
  private overlapsNow(): Overlap[] {
    const es = this.entities;
    if (!es.length) return [];
    const was = this.overlapsFor;
    if (was && was.of === es) return was.list;
    const list = overlaps(es);
    // (One more than there was, in the sketch being worked on: said once, as it happens.)
    if (was && was.id === this.sketchId && list.length > was.list.length) this.app.ui.toast("That lies on another line: where they overlap is dashed in orange");
    this.overlapsFor = { of: es, id: this.sketchId ?? null, list };
    return list;
  }

  private drawCentreMark(q: Vec2): void {
    const m = new Points(new BufferGeometry().setFromPoints([sketchToWorld(this.plane!, q, 0.02)]), dotMaterial({ color: 0xffc23d, size: 9 }));
    m.renderOrder = 10;
    this.addOverlay(m);
  }

  private addOverlay(o: Line | Points | Mesh): void {
    this.overlays.push(o);
    this.app.view.overlay.add(o);
  }

  /**
   * Curves lying on one another - two lines one over the other look like one: that stretch is dashed in orange,
   * right on the line (orange and the line's own colour by turns), so that the second one can be seen to be
   * there. (Not beside it: thin lines either side read as a second line placed a little way off.) Drawn again
   * whenever the sketch's own helper lines are, whatever tool is on.
   */
  private overlapRails(): void {
    const marks: SketchEntity[] = this.overlapsNow().map((o, i) =>
      o.kind === "circle" ? { id: `over-${i}`, kind: "circle", center: o.center, radius: o.radius } : { id: `over-${i}`, kind: "line", a: o.a, b: o.b },
    );
    if (!marks.length || !this.plane) return;
    // Thick dashes over the line (the sketch's own lines are thick: a thin dashed one on top of them does not show).
    const wpp = this.app.view.cam.worldPerPixel(this.app.view.height);
    const [dash, gap] = [wpp * 9, wpp * 8];
    const at: number[] = [];
    for (const e of marks) {
      for (const poly of entityPolylines(e)) {
        // Along the curve: a dash, a gap, a dash...
        let left = dash;
        let drawing = true;
        for (let i = 0; i + 1 < poly.length; i++) {
          let a = poly[i];
          const b = poly[i + 1];
          let L = Math.hypot(b[0] - a[0], b[1] - a[1]);
          while (L > 1e-12) {
            const step = Math.min(left, L);
            const q: Vec2 = [a[0] + ((b[0] - a[0]) / L) * step, a[1] + ((b[1] - a[1]) / L) * step];
            if (drawing) at.push(...sketchToWorld(this.plane, a, 0.03).toArray(), ...sketchToWorld(this.plane, q, 0.03).toArray());
            a = q;
            L -= step;
            left -= step;
            if (left <= 1e-12) {
              drawing = !drawing;
              left = drawing ? dash : gap;
            }
          }
        }
      }
    }
    if (!at.length) return;
    this.overlapMat ??= this.app.view.lineMaterial(0xff8a3d, 3.4);
    const line = new LineSegments2(new LineSegmentsGeometry().setPositions(at), this.overlapMat);
    line.renderOrder = 9;
    this.addOverlay(line);
    this.app.view.requestRender();
  }
  private overlapMat: LineMaterial | null = null;

  private clearOverlays(): void {
    for (const o of this.overlays) {
      this.app.view.overlay.remove(o);
      o.geometry.dispose();
    }
    this.overlays = [];
    this.app.view.requestRender();
    if (!this.gone && this.phase === "draw" && this.plane && this.sketchId) this.overlapRails();
    if (!this.gone && this.phase === "draw") this.polarRails();
  }
  /** The tool has been put down: nothing more is drawn for it. */
  private gone = false;

  private screenDist(a: Vec2, b: Vec2): number {
    const sa = this.app.view.toScreen(sketchToWorld(this.plane!, a));
    const sb = this.app.view.toScreen(sketchToWorld(this.plane!, b));
    return sa && sb ? Math.hypot(sa[0] - sb[0], sa[1] - sb[1]) : Infinity;
  }

  // ------------------------------------------------------------- commits

  /** Save curves (and constraints); constraints on deleted curves are dropped. */
  /** Curves the last step made (Select last picks them). */
  private lastMade: string[] = [];

  /** Name of the step being committed (else it's named after the tool). */
  private opLabel: string | null = null;

  /** The step a commit records in the sketch's log. */
  private stepName(entities: SketchEntity[], constraints: SketchConstraint[], was = this.entities, wasCons = this.constraints): string {
    if (this.opLabel) return this.opLabel;
    // (Against the sketch before a live change - a corner rounded, then its radius typed: it was named Constraint.)
    if (JSON.stringify(entities) === JSON.stringify(was)) return JSON.stringify(constraints) === JSON.stringify(wasCons) ? "Edit" : "Constraint";
    const k = this.kind;
    if (k === "trim") return memory.trim === "join" ? "Join lines" : "Trim";
    if (k === "select") return entities.length < was.length ? "Delete" : "Edit";
    if (k === "text") return "Text";
    if (k === "fill") return "Fill Pattern";
    if (k === "fillet" && memory.corner === "chamfer") return "Chamfer";
    if (k === "fillet" && memory.corner === "dogbone") return "Dog-bone";
    return titleOf(k);
  }

  /**
   * The tutorial's: the circle or polygon drawn last put exactly where it was meant - its middle at `centre`, its
   * rim (a corner, of a polygon) at `edge`, both in the model's space. What the taps tied it to is let go: it is
   * where it is by its numbers.
   */
  exact(kind: "circle" | "polygon", centre: Vec3, edge: Vec3): void {
    if (!this.plane) return;
    const e = [...this.entities].reverse().find((x) => x.kind === kind);
    if (!e || (e.kind !== "circle" && e.kind !== "polygon")) return;
    const c = toPlane(this.plane, centre);
    const b = toPlane(this.plane, edge);
    const radius = Math.hypot(b[0] - c[0], b[1] - c[1]);
    const angle = Math.atan2(b[1] - c[1], b[0] - c[0]);
    const turn = e.kind === "polygon" ? Math.abs(Math.sin((e.angle - angle) * e.sides * 0.5)) : 0;
    if (Math.hypot(e.center[0] - c[0], e.center[1] - c[1]) < 1e-9 && Math.abs(e.radius - radius) < 1e-9 && turn < 1e-9) return;
    const next: SketchEntity = e.kind === "polygon" ? { ...e, center: c, radius, angle } : { ...e, center: c, radius };
    this.commit(
      this.entities.map((x) => (x.id === e.id ? next : x)),
      this.constraints.filter((k) => !JSON.stringify(k).includes(e.id)),
    );
  }

  /** An edit that changed curves: their constraints follow (or go, where they no longer hold). */
  private commitEdit(entities: SketchEntity[]): void {
    this.commit(entities, carryConstraints(this.entities, entities, this.constraints));
  }

  /**
   * A pattern that follows a count, after an edit of the curves it is made of: each original swapped for what `swap`
   * gives (its pieces, or itself when only its shape changed), and the copies made again from them. Null: no pattern
   * is made of a curve `swap` names. (A trimmed curve's second piece was left out, and a rectangle trimmed or rounded
   * took its pattern with it: the copies stayed as they were and no longer followed the count.)
   */
  private followRepeats(entities: SketchEntity[], cs: SketchConstraint[], swap: (id: string) => string[] | undefined): { entities: SketchEntity[]; constraints: SketchConstraint[]; repeats: SketchRepeat[] } | null {
    const reps = this.sketch?.repeats;
    if (!reps?.some((r) => r.src.some((s) => swap(s)))) return null;
    const repeats = reps.map((r) => (r.src.some((s) => swap(s)) ? withSwapped(r, swap) : r)).filter((r) => r.src.length);
    const again = applyRepeats(entities, cs, repeats, true);
    return { entities: again?.entities ?? entities, constraints: again?.constraints ?? cs, repeats };
  }

  /** Trim: the piece tapped goes; a pattern made of the curve is made of what is left of it. */
  private tapTrim(id: string, uv: Vec2): void {
    // (The ends the cut made, joined to the ends that meet them: a size typed afterwards keeps the outline closed.)
    const cut = this.trimHere(this.entities, id, uv);
    const { entities: next, constraints: cs } = joinCutEnds(this.entities, cut, carryConstraints(this.entities, cut, this.constraints));
    const had = new Set(this.entities.map((e) => e.id));
    const made = next.filter((e) => !had.has(e.id)).map((e) => e.id);
    const kept = next.some((e) => e.id === id) ? [id] : [];
    const out = this.followRepeats(next, cs, (s) => (s === id ? [...kept, ...made] : undefined));
    if (out) return this.commit(out.entities, out.constraints, [], this.sketch?.fills, out.repeats);
    this.commit(next, cs);
  }

  private commit(entities: SketchEntity[], constraints: SketchConstraint[] = this.constraints, follow: EdgeLink[] = [], fills: SketchFill[] | undefined = this.sketch?.fills, repeats: SketchRepeat[] | undefined = this.sketch?.repeats): void {
    // (A pattern that follows a count, all its originals deleted: it is no more - its copies stay as plain curves.)
    if (repeats?.length) repeats = notedOut(repeats.filter((r) => r.src.some((id) => entities.some((e) => e.id === id))), this.entities, entities);
    // Body edges picked: one that a constraint names now comes into the sketch, following its edge; the others stay out.
    if (this.edgePicks.size) {
      const named = new Set(constraints.flatMap(refsOf));
      const own = new Set(this.entities.map((e) => e.id));
      for (const [id, k] of this.edgePicks) {
        if (own.has(id)) continue;
        const there = entities.some((e) => e.id === id);
        if (!named.has(id)) {
          if (there) entities = entities.filter((e) => e.id !== id);
          continue;
        }
        if (!there) entities = [...entities, k.e];
        follow = [...follow, k.link];
      }
    }
    const also = this.alsoFeatures;
    this.alsoFeatures = null;
    // The shapes change: a picked region's arrow would point at the old one.
    this.hideRegionArrow();
    // Fill patterns follow their shapes: made again when the sketch's own curves change (or the fills do).
    if (fills?.length || entities.some((e) => e.id.startsWith(FILL_PREFIX))) {
      const same = fills === this.sketch?.fills && JSON.stringify(withoutFills(entities)) === JSON.stringify(withoutFills(this.entities));
      if (!same) entities = refill(entities, fills);
    }
    const store = this.app.store;
    // Texts that can be opened again: one moved, turned or scaled as a whole says so in its own numbers; one whose
    // curves were changed any other way is plain curves from now on. (Against the sketch as it was before a drag.)
    const texts = textsAfter(this.pendingTexts ?? this.sketch?.texts, store.beforeLive?.features.find((x): x is SketchFeature => x.id === this.sketchId && x.type === "sketch")?.entities ?? this.entities, entities);
    this.pendingTexts = null;
    if (texts.plain) this.app.ui.toast("Changed here, the text is plain curves now: its window no longer opens");
    // Curves that follow a body's edge: one moved, cut or copied here is a
    // curve of the sketch like any other from now on (it would jump back to the edge).
    const follows = new Map([...(this.sketch?.links ?? []), ...follow].map((l) => [l.id, l]));
    if (follows.size || entities.some((e) => e.id.startsWith(LINKED))) {
      const was = new Map(this.entities.map((e) => [e.id, e]));
      const plain = (e: SketchEntity) => JSON.stringify({ ...e, construction: undefined });
      const seen = new Set<string>();
      const renamed = new Map<string, string>();
      let freed = 0;
      entities = entities.map((e) => {
        if (!e.id.startsWith(LINKED)) return e;
        const old = was.get(e.id);
        if (follows.has(e.id) && !seen.has(e.id) && (!old || old === e || plain(old) === plain(e))) {
          seen.add(e.id);
          return e;
        }
        const id = uid();
        if (!seen.has(e.id) && !renamed.has(e.id)) renamed.set(e.id, id);
        if (old && follows.has(e.id)) freed++;
        return { ...e, id };
      });
      if (renamed.size) {
        const re = (id: string) => (seen.has(id) ? id : (renamed.get(id) ?? id));
        constraints = constraints.map((c) => ({ ...c, ...(c.pts ? { pts: c.pts.map((p) => ({ ...p, e: re(p.e) })) } : {}), ...(c.curves ? { curves: c.curves.map(re) } : {}) }));
        this.selected = new Set([...this.selected].map(re));
      }
      if (freed) this.app.ui.toast("Changed here, it no longer follows the body's edge");
    }
    const links = [...follows.values()].filter((l) => entities.some((e) => e.id === l.id));
    const ids = new Set(entities.map((e) => e.id));
    const cs = constraints.filter((c) => refsOf(c).every((id) => ids.has(id)));
    // The sketch as it was before a drag or a live change: during one, the sketch on screen is already the changed one.
    const base = store.beforeLive?.features.find((x): x is SketchFeature => x.id === this.sketchId && x.type === "sketch");
    // One line per step in History (repeats of the same step are counted).
    const op = this.stepName(entities, constraints, base?.entities ?? this.entities, base ? (base.constraints ?? []) : this.constraints);
    this.opLabel = null;
    const log = [...(this.sketch?.log ?? [])];
    const last = log[log.length - 1];
    // What this step made (kept across repeats of the same step, for "Select last").
    const before = new Set(this.entities.map((e) => e.id));
    const made = entities.filter((e) => !before.has(e.id)).map((e) => e.id);
    // What the step made or changed, kept with its line in History: picked there, the sketch opens with those
    // curves picked, to change them.
    const was = new Map(this.entities.map((e) => [e.id, e]));
    const touched = entities.filter((e) => !was.has(e.id) || JSON.stringify(was.get(e.id)) !== JSON.stringify(e)).map((e) => e.id);
    // (A constraint or a size put on: the curves it is on.)
    const had = new Set(this.constraints.map((c) => c.id));
    for (const c of cs) if (!had.has(c.id)) touched.push(...refsOf(c));
    const keep = (ids: string[]) => [...new Set(ids)].filter((id) => entities.some((e) => e.id === id)).slice(-80);
    // (A step that can be opened again is a line of its own, with what it takes to take it back: see SketchRedo.)
    const redoing = this.pendingRedo;
    this.pendingRedo = null;
    // Nothing changed (a curve dragged away and let go where it began): no line in History, and no step to undo. (It
    // added an "Edit" that did nothing, and Undo took that back first.)
    const unchanged = !redoing && !also && JSON.stringify(entities) === JSON.stringify(base?.entities ?? this.entities) && JSON.stringify(cs) === JSON.stringify(base ? (base.constraints ?? []) : this.constraints);
    if (unchanged) {
      // (The log as it is; Select last still picks what the last real step made.)
    } else if (redoing) {
      const now = new Map(entities.map((e) => [e.id, e]));
      const nowCons = new Set(cs.map((c) => c.id));
      const hadRepeats = new Set((this.sketch?.repeats ?? []).map((r) => r.id));
      const repeat = (repeats ?? []).find((r) => !hadRepeats.has(r.id))?.id;
      const redo: SketchRedo = {
        ...redoing,
        made,
        was: this.entities.filter((e) => !now.has(e.id) || JSON.stringify(now.get(e.id)) !== JSON.stringify(e)),
        consMade: cs.filter((c) => !had.has(c.id)).map((c) => c.id),
        consWas: this.constraints.filter((c) => !nowCons.has(c.id)),
        ...(repeat ? { repeat } : {}),
      };
      const entry = { op, n: 1, ids: keep(touched), redo };
      // A pattern stands for what it was made from: the lines that only drew or changed those curves (Circle,
      // Line length...) go from the list, and the pattern's line is the one for them - opened again, it has them
      // picked. (A line that is also about other curves stays.)
      if (redoing.kind === "patternLinear" || redoing.kind === "patternCircular") {
        const src = new Set(redoing.src);
        for (let k = log.length - 1; k >= 0; k--) {
          const ids = log[k].ids;
          if (!ids?.length || !ids.every((id) => src.has(id))) continue;
          log.splice(k, 1);
          if (this.reopenedAt !== null && k < this.reopenedAt) this.reopenedAt--;
        }
      }
      // (Opened again from History and applied: back in its place in the list.)
      if (this.reopenedAt !== null && this.reopenedAt <= log.length) log.splice(this.reopenedAt, 0, entry);
      else log.push(entry);
      this.reopenedAt = null;
      this.lastMade = made;
    } else if (last?.op === op && !last.redo) {
      log[log.length - 1] = { op, n: last.n + 1, ids: keep([...(last.ids ?? []), ...touched]) };
      this.lastMade = [...this.lastMade, ...made];
    } else {
      log.push({ op, n: 1, ids: keep(touched) });
      this.lastMade = made;
    }
    // Curves that follow another sketch's: kept while they are as they were put (one reshaped here is its own curve).
    const wasNow = new Map(this.entities.map((e) => [e.id, e]));
    const refs = [...(this.sketch?.refs ?? []).filter((r) => wasNow.get(r.id) === entities.find((e) => e.id === r.id) || JSON.stringify(wasNow.get(r.id)) === JSON.stringify(entities.find((e) => e.id === r.id))), ...this.newRefs].filter((r) => entities.some((e) => e.id === r.id));
    this.newRefs = [];
    // (Its plane taken again from the line under way - see planeThrough: saved with the curves now on it, in one step.)
    const replaned = this.replaned && this.plane ? { plane: this.plane } : {};
    this.replaned = false;
    const patch = { ...replaned, entities, constraints: cs.length ? cs : undefined, log, links: links.length ? links : undefined, fills: fills?.length ? fills : undefined, repeats: repeats?.length ? repeats : undefined, refs: refs.length ? refs : undefined, texts: texts.texts?.length ? texts.texts : undefined };
    if (this.sketchId && this.sketch) {
      const sid = this.sketchId;
      if (also) store.commit((d) => (d.features = also(d.features).map((f) => (f.id === sid ? ({ ...f, ...patch } as typeof f) : f))));
      else store.update(sid, patch);
    } else {
      // (No plane yet: nothing stored - a sketch without one broke every project switch after it.)
      if (!this.plane) return;
      const f: SketchFeature = { ...(this.pending ?? store.newIdentity("sketch")), type: "sketch", plane: this.plane, attachedTo: this.attachedTo, onPlane: this.onPlane, ...patch };
      store.add(f);
      this.sketchId = f.id;
    }
    this.refreshConstraintUI();
    // Curves went away: no hover mark, snap point or middle point of theirs stays drawn.
    if (entities.length < before.size) {
      this.app.setHover(null);
      if (this.phase === "draw" && !this.sdrag) this.refreshPreview();
    }
    // Tools with nothing to set show the step just done.
    if (["trim", "extend", "split", "break", "join", "align", "delete", "project"].includes(this.kind)) this.updatePanel();
  }

  private commitAdd(es: SketchEntity[], cs: SketchConstraint[] = []): void {
    let all = [...this.constraints, ...cs];
    // A rectangle or polygon just drawn: its sides, lines joined at the corners (as Fusion's) - one side can then be
    // picked, sized or deleted alone. (Settings: Rectangles and polygons as lines.)
    if (settings.value.shapesAsLines && (this.kind === "rect" || this.kind === "polygon")) {
      es = es.flatMap((e) => {
        const out = (e.kind === "rect" || e.kind === "polygon") && explodeJoined(e, all, uid, e.kind === "polygon" && memory.polygonRegular);
        if (!out) return [e];
        all = out.constraints;
        return [...out.lines, ...out.extra];
      });
    }
    this.commit([...this.entities, ...es.map((e) => (this.construction ? { ...e, construction: true } : e))], all);
  }

  /** The text as the window has it now (a new one: with a new id). */
  private textNow(id: string = uid()): SketchText {
    return { id, text: this.text, font: memory.textFont, size: memory.textSize, align: memory.textAlign, at: [...this.pts[0]] as Vec2, angle: this.textAngle };
  }

  private async commitText(): Promise<void> {
    if (!this.pts.length || !this.text.trim()) return;
    if (this.textEdit) return this.applyOpenText();
    let es: SketchEntity[];
    // Along a curve, or with its letters spaced out: only its curves (it is not opened again as a text).
    if (this.textPath || memory.textSpacing) es = await textEntities(this.text, this.pts[0], memory.textSize, (this.textAngle * Math.PI) / 180, memory.textFont, memory.textAlign, this.textPathPoints(), this.textOpts());
    else {
      const item = this.textNow();
      es = await textItemEntities(item);
      if (this.kind !== "text" || !this.pts.length || !es.length) return;
      this.pendingTexts = [...(this.sketch?.texts ?? []), item];
    }
    this.commitAdd(es);
    this.textPath = null;
    this.resetDrawing();
  }

  /**
   * A text of the sketch opened again: its window with its words, size, font, angle and place as they are. What is
   * changed there shows at once, in the sketch and in what was built from it; Done keeps it (one step), Cancel puts
   * everything back.
   */
  private async openText(t: SketchText): Promise<void> {
    if (!this.sketchId || !this.plane) return;
    if (!hasFont(t.font)) this.app.ui.toast("This text's font is not on this device: it is shown in another until you pick or import one");
    // (Its numbers as its curves are now: moved by a size or a variable since, they say where.)
    const made = hasFont(t.font) ? await textItemEntities(t).catch(() => null) : null;
    const now = this.sketch?.texts?.find((x) => x.id === t.id);
    if (!now || !this.sketchId) return;
    const s = made && similarOf(made, curvesOfText(this.entities, t.id));
    const item = s ? textMoved(now, s) : now;
    this.stopDrawing();
    this.clearSelection();
    this.setKind("text");
    const steps = new Map<string, string>();
    // (With the rounds and bevels on its letters' edges: each change of the words marks those of letters no longer
    // there from them as they were, not from the last change.)
    const letters = textCurveId(item.id, "");
    for (const f of this.app.store.features) if (f.id !== this.sketchId && (JSON.stringify(f).includes(this.sketchId) || ((f.type === "fillet" || f.type === "chamfer") && JSON.stringify(f).includes(letters)))) steps.set(f.id, JSON.stringify(f));
    this.textEdit = { item, curves: this.app.sketchCurves(this.sketchId), steps, seq: 0 };
    this.text = item.text;
    this.textAngle = item.angle;
    memory.textFont = hasFont(item.font) ? item.font : FONTS[0].id;
    memory.textSize = item.size;
    memory.textAlign = item.align;
    this.pts = [[...item.at] as Vec2];
    this.updatePanel();
  }

  /** The open text as its window has it, shown in the sketch and in what is built from it (a live edit: no step yet). */
  private async liveText(): Promise<boolean> {
    const open = this.textEdit;
    const sid = this.sketchId;
    if (!open || !sid || !this.pts.length) return false;
    const seq = ++open.seq;
    const item = this.textNow(open.item.id);
    if (!item.text.trim()) return false;
    const es = await textItemEntities(item).catch(() => [] as SketchEntity[]);
    // (Typed on since, or the window closed: this one is out of date.)
    if (this.textEdit !== open || open.seq !== seq || !es.length) return false;
    const mine = new Set(curvesOfText(open.curves, item.id).map((e) => e.id));
    const made = new Set(es.map((e) => e.id));
    const asBuilt = open.curves.some((e) => mine.has(e.id) && e.construction) ? es.map((e) => ({ ...e, construction: true })) : es;
    const swap = (list: SketchEntity[]): SketchEntity[] => {
      const at = list.findIndex((e) => mine.has(e.id));
      const rest = list.filter((e) => !mine.has(e.id));
      const k = at < 0 ? rest.length : list.slice(0, at).filter((e) => !mine.has(e.id)).length;
      return [...rest.slice(0, k), ...asBuilt, ...rest.slice(k)];
    };
    this.app.store.transient((doc) => {
      const f = doc.features.find((x): x is SketchFeature => x.id === sid && x.type === "sketch");
      if (!f) return;
      const base = this.app.store.beforeLive?.features.find((x): x is SketchFeature => x.id === sid && x.type === "sketch") ?? f;
      let entities = swap(base.entities);
      // (Sizes and ties put on its curves went with the curves as they were.)
      let cs = (base.constraints ?? []).filter((c) => !refsOf(c).some((id) => mine.has(id) || made.has(id)));
      // A pattern of the text whose count follows a variable: its copies are of the new words. (They kept the old
      // words, and the next change of the count made them of the old curves that were still named: half letters.)
      const reps = base.repeats?.map((r) => (r.src.some((id) => mine.has(id)) ? { ...r, src: [...r.src.filter((id) => !mine.has(id)), ...es.map((e) => e.id)] } : r));
      if (reps && base.repeats && reps.some((r, i) => r !== base.repeats![i])) {
        const again = applyRepeats(entities, cs, reps, true);
        if (again) ((entities = again.entities), (cs = again.constraints));
        f.repeats = reps;
      }
      f.entities = refill(entities, f.fills);
      // (All the curves its shapes are made of now: its own, and the outline of the face it is on.)
      const own = new Set(base.entities.map((e) => e.id));
      const now = [...f.entities, ...open.curves.filter((e) => !own.has(e.id))];
      f.texts = (base.texts ?? []).map((x) => (x.id === item.id ? item : x));
      f.constraints = cs.length ? cs : undefined;
      // The steps built on the sketch, from as they were: each picks the letters the text has now.
      doc.features = doc.features.map((x) => (open.steps.has(x.id) ? (JSON.parse(open.steps.get(x.id)!) as Feature) : x));
      followText(doc.features, sid, open.curves, now, item.id, { was: base.repeats, now: f.repeats });
    });
    return true;
  }

  /** Done on the open text: what its window shows is kept, as one step. */
  private async applyOpenText(): Promise<void> {
    const open = this.textEdit;
    const sid = this.sketchId;
    if (!open || !sid) return;
    const same = JSON.stringify(this.textNow(open.item.id)) === JSON.stringify(open.item);
    if (same || !(await this.liveText())) {
      // (Nothing changed, or it could not be made: as it was.)
      if (this.textEdit === open) this.setKind("select");
      return;
    }
    if (this.textEdit !== open) return;
    this.textEdit = null;
    const ids = curvesOfText(this.entities, open.item.id).map((e) => e.id);
    this.app.store.commit((doc) => {
      const f = doc.features.find((x): x is SketchFeature => x.id === sid && x.type === "sketch");
      if (f) f.log = [...(f.log ?? []), { op: "Edit text", n: 1, ids: ids.slice(-80) }];
    });
    this.setKind("select");
  }

  /** A text open again and left without Done: the sketch and what is built from it are as they were. */
  private dropTextEdit(): void {
    if (!this.textEdit) return;
    this.textEdit = null;
    this.app.store.cancelLive();
  }

  /** Delete in the open text's window: the text goes, curves and all (one step). */
  private deleteOpenText(): void {
    const open = this.textEdit;
    if (!open) return;
    this.dropTextEdit();
    this.opLabel = "Delete";
    this.commit(this.entities.filter((e) => !curvesOfText(this.entities, open.item.id).includes(e)));
    this.setKind("select");
  }

  // --------------------------------------------------------- edit tools

  private isSelectionTool(): boolean {
    return ["move", "scale", "patternLinear", "patternCircular", "rotate", "mirror"].includes(this.kind);
  }

  /** The edge of the face this sketch is on, under the pointer (it's drawn by the body, not the sketch). */
  private outlineAt(p: ToolPointer): { e: SketchEntity; uv: Vec2; d: number } | null {
    const uv = this.uvAt(p);
    if (!uv) return null;
    const tol = this.app.view.cam.worldPerPixel(this.app.view.height) * Math.max(8, p.tol);
    let best: { e: SketchEntity; d: number } | null = null;
    for (const e of this.outline) {
      const d = distanceTo(e, uv);
      if (d < tol && (!best || d < best.d)) best = { e, d };
    }
    return best ? { e: best.e, uv, d: best.d } : null;

  }

  private curveAt(p: ToolPointer): { id: string; uv: Vec2 } | null {

    const hit = this.app.view.pick(p.x, p.y, { curves: this.sketchId ?? true, profiles: false, bodies: false, planes: false, axes: false, edgeTolPx: p.tol });
    // A point (end, centre…) stands for its curve here - small shapes are mostly points when zoomed out.
    if ((hit?.kind !== "curve" && hit?.kind !== "point") || hit.sketch !== this.sketchId) return null;
    const w = this.app.view.rayToPlane(p.x, p.y, this.plane!);
    const uv: Vec2 = w ? toPlane(this.plane!, w) : [0, 0];
    // A rectangle or polygon taken apart a moment ago, still drawn whole (the second tap of a double tap): the side
    // under the pointer, of the lines it became.
    const was = this.sidesOf;
    if (was && was.from === hit.entity && !this.entities.some((e) => e.id === hit.entity)) {
      const near = nearestLine(this.entities.filter((e) => was.lines.includes(e.id)), uv);
      if (near) return { id: near, uv };
    }
    return { id: hit.entity, uv };
  }

  /** The rectangle or polygon last taken apart by a tap on its side, and the lines it became. */
  private sidesOf: { from: string; lines: string[] } | null = null;
  /** The sides of shapes taken apart on screen only (see pickSide), and those shapes' ids. */
  private liveSides = new Set<string>();
  private liveSidesFrom = new Set<string>();

  /**
   * Shapes taken apart by a pick and since let go of with nothing done to them: whole again (no step). Taken apart
   * for good (a step was made with them), or put back by an undo or a drag broken off: nothing more to watch - the
   * pick, if its side is gone, is the whole shape.
   */
  private settleSides(): void {
    if (!this.liveSides.size) return;
    const store = this.app.store;
    const have = new Set(this.entities.map((e) => e.id));
    const back = [...this.liveSidesFrom].filter((id) => have.has(id));
    if (!store.beforeLive || [...this.liveSides].every((id) => !have.has(id))) {
      // (Put back: the sides picked are the shape again.)
      if (back.length && [...this.selected].some((id) => this.liveSides.has(id))) {
        for (const id of [...this.selected]) if (this.liveSides.has(id)) this.selected.delete(id);
        for (const id of back) this.selected.add(id);
      }
      this.liveSides.clear();
      this.liveSidesFrom.clear();
      return;
    }
    if ([...this.selected].some((id) => this.liveSides.has(id)) || this.selPts.some((r) => this.liveSides.has(r.e))) return;
    this.liveSides.clear();
    this.liveSidesFrom.clear();
    this.sidesOf = null;
    store.cancelLive();
  }

  /**
   * A tap on one side of a rectangle or polygon (Select): the shape becomes its sides, joined at the corners (a
   * rectangle's kept square - as a corner dragged makes it), and the side tapped is picked alone. (A double tap picks
   * them all again: the whole outline.) Null: not a side of one.
   */
  private pickSide(id: string, uv: Vec2): string | null {
    const e = this.entities.find((x) => x.id === id);
    if (!e || (e.kind !== "rect" && e.kind !== "polygon")) return null;
    const out = explodeJoined(e, this.constraints, uid);
    if (!out) return null;
    const side = nearestLine(out.lines, uv);
    if (!side) return null;
    // Picking changes nothing in the sketch: the shape is taken apart only on screen (a live change, no step), and
    // it is a step only with what is then done to its sides (dragged, deleted, sized: one step from the shape as it
    // was). Let go of with nothing done, it is the rectangle or polygon again.
    const next = this.entities.flatMap((x) => (x.id === id ? [...out.lines, ...out.extra] : [x]));
    const sid = this.sketchId;
    this.app.store.transient((doc) => {
      const f = doc.features.find((x) => x.id === sid);
      if (f?.type === "sketch") (f.entities = next), (f.constraints = out.constraints);
    });
    this.sidesOf = { from: id, lines: out.lines.map((l) => l.id) };
    for (const l of out.lines) this.liveSides.add(l.id);
    this.liveSidesFrom.add(id);
    return side;
  }

  /**
   * Extend in two taps: the half of the first curve, then the half of the
   * second - both picked ends run along their own line/circle until they meet.
   */
  /** Align's first pick, as a line: the line, or the side of a shape that was tapped. */
  private alignEdge: Extract<SketchEntity, { kind: "line" }> | null = null;

  private tapAlign(id: string, uv: Vec2): void {
    const all = [...this.entities, ...this.boundary];
    const e = all.find((x) => x.id === id);
    // A line, or the side of a rectangle / polygon / outline that was tapped.
    const side = sideNear(e, uv);
    if (!side) return this.app.ui.toast("Align works on lines and the sides of shapes");
    const first = this.edit.alignFrom;
    if (!first) {
      if (id.startsWith("bnd-")) return this.app.ui.toast("Pick a line of this sketch to move (face edges stay)");
      this.edit.alignFrom = id;
      this.alignEdge = side;
      // A shape (not a lone line): it moves as a whole - with the rest of the selection it's part of.
      if (e?.kind !== "line") this.selected.add(id);
      else if (!this.selected.has(id)) this.selected.clear();
      this.showSelection();
      this.app.setSelection([{ kind: "curve", sketch: this.sketchId ?? "", entity: id }]);
      return this.setHint("Now tap the line to align it with (the first one moves).");
    }
    const edge = this.alignEdge ?? (all.find((x) => x.id === first) as Extract<SketchEntity, { kind: "line" }> | undefined);
    this.edit.alignFrom = undefined;
    this.alignEdge = null;
    this.app.setSelection([]);
    this.setHint();
    if (first === id || !edge || edge.kind !== "line") return;
    // A whole shape (several curves selected, or a rectangle / polygon): it moves as one.
    const shape = (this.selected.size > 1 && this.selected.has(first)) || all.find((x) => x.id === first)?.kind !== "line" ? new Set([...this.selected, first]) : null;
    this.selected.clear();
    this.showSelection();
    const res = shape ? alignShape(this.entities, this.constraints, shape, edge, side) : alignOne(this.entities, this.constraints, first, side);
    if (!res) return this.app.ui.toast("Those lines can't be aligned");
    this.commit(res.entities, res.constraints);
  }

  /** Trim's Join mode: a line and the line on its axis it touches become one. */
  private tapJoin(id: string, uv: Vec2): void {
    if (id.startsWith("bnd-")) return this.app.ui.toast("Face edges can't be joined");
    const out = joinCurves(this.entities, id, uv);
    if (!out) return this.app.ui.toast("Nothing to join it with: a line on the same axis, or an arc on the same circle, meeting it end to end");
    const joined = out.entities.find((x) => x.id === id)!;
    // (Two arcs that made the whole circle: it has no ends - what was held at them goes.)
    if (joined.kind === "circle") return this.commit(out.entities, this.constraints.filter((c) => !c.curves?.some((x) => x === out.removed || x === id) && !c.pts?.some((r) => r.e === out.removed || r.e === id)));
    const old = new Map(this.entities.map((x) => [x.id, x]));
    const ends = [["a", (joined as { a: Vec2 }).a], ["b", (joined as { b: Vec2 }).b]] as const;
    const tol = 1e-6 * (1 + Math.hypot(...((joined as { a: Vec2 }).a)));
    // Point constraints follow the outer ends; ones at the old joint go.
    const cons: SketchConstraint[] = [];
    for (const c of this.constraints) {
      if (c.curves?.some((x) => x === out.removed) || (c.type === "dim" && c.curves?.includes(id))) continue;
      let ok = true;
      const pts = (c.pts ?? []).map((r) => {
        if (r.e !== id && r.e !== out.removed) return r;
        const at = pointOf(old.get(r.e)!, r.p);
        const end = at && ends.find(([, q]) => Math.hypot(q[0] - at[0], q[1] - at[1]) < tol);
        if (!end) ok = false;
        return end ? { e: id, p: end[0] } : r;
      });
      if (!ok) continue;
      // Both points now on the same line end: nothing left to hold together.
      if (pts.length === 2 && pts[0].e === pts[1].e && pts[0].p === pts[1].p) continue;
      // Nor an end held on the line it is now the end of (the second line's end was held on the first one's run).
      if (c.type === "coincident" && pts.length === 1 && c.curves?.length === 1 && c.curves[0] === pts[0].e) continue;
      const next = c.pts ? { ...c, pts } : c;
      // A tie the longer line no longer meets goes: an Equal to another line, a pattern or mirror copy of it. (They
      // were kept, and the next rebuild stretched the other line or the copy to the joined length.)
      if (refsOf(next).includes(id) && constraintError(out.entities, [next]) > constraintError(this.entities, [c]) + tol) continue;
      cons.push(next);
    }
    this.commit(out.entities, cons);
  }

  private tapExtend(id: string, uv: Vec2): void {
    const first = this.edit.extendFrom;
    const all = [...this.entities, ...this.boundary];
    if (!first) {
      const e = all.find((x) => x.id === id);
      if (!e || !endNear(e, uv)) return this.app.ui.toast("Pick a line, an arc or an open spline");
      this.edit.extendFrom = { id, at: uv };
      this.app.setSelection([{ kind: "curve", sketch: this.sketchId ?? "", entity: id }]);
      this.setHint("Now tap the line it should reach (or the same line again to reach the next one).");
      return;
    }
    this.edit.extendFrom = undefined;
    this.app.setSelection([]);
    this.setHint();
    const a = all.find((x) => x.id === first.id);
    const b = all.find((x) => x.id === id);
    const endA = a && endNear(a, first.at);
    const endB = b && endNear(b, uv);
    // Same half twice: the old one-tap extend, to the next curve in the way.
    if (first.id === id && endA === endB) {
      const next = extend(all, id, uv);
      if (next) this.commitEdit(this.withoutBoundary(next));
      else this.app.ui.toast("Nothing to extend to");
      return;
    }
    const next = joinEnds(all, first, { id, at: uv });
    if (!next) return this.app.ui.toast("These can't meet (parallel, or the circles don't cross)");
    const closed = next.find((x) => x.id === first.id)?.kind === "circle";
    // The ends now touch: keep them together. (Of a line, the end that went there: the other one, when the picked
    // end would have run past it.)
    const na = next.find((x) => x.id === first.id);
    const nb = next.find((x) => x.id === id);
    const met = (x: SketchEntity | undefined, y: SketchEntity | undefined, end: "a" | "b" | null | undefined) => (x?.kind === "line" && y?.kind === "line" && end && !pointsOf(y).some((q) => samePt(q.at, x[end])) ? (end === "a" ? "b" : "a") : end);
    const ea = met(na, nb, endA);
    const eb = met(nb, na, endB);
    // (Put on after the others are carried over: carried with them, it was dropped as a tie on points that moved.)
    const join: SketchConstraint[] = !closed && ea && eb && !first.id.startsWith("bnd-") && !id.startsWith("bnd-") ? [{ id: uid(), type: "coincident", pts: [{ e: first.id, p: ea }, { e: id, p: eb }] }] : [];
    const ents = this.withoutBoundary(next);
    this.commit(ents, [...carryConstraints(this.entities, ents, this.constraints), ...join]);
  }

  /** Modify tools: a tap on a curve uses it; on empty space it cancels, then goes back to Select. */
  private tapCurve(p: ToolPointer, fn: (id: string, uv: Vec2) => void): void {
    const c = this.curveAt(p);
    if (c) return fn(c.id, c.uv);
    this.tapEmpty();
  }

  /** Has a selection tool something to apply (its values moved off "nothing")? */
  private transformPending(): boolean {
    const e = this.edit;
    switch (this.kind) {
      case "move":
        return Math.abs(e.dx) + Math.abs(e.dy) > 1e-12 || Math.abs(e.moveRot) > 1e-9;
      case "scale":
        return Math.abs(e.factor - 1) > 1e-9;
      case "patternLinear":
        return Math.hypot(e.dx, e.dy) > 1e-12 && e.count > 1;
      case "patternCircular":
        return !!e.pivot && e.count > 1;
      case "rotate":
        return Math.abs(e.angle) > 1e-9;
      case "mirror":
        return !!e.mirrorLine;
      default:
        return false;
    }
  }

  private tapEmpty(): void {
    // Offset waiting for Apply: an empty tap applies it.
    if (this.kind === "offset" && this.edit.offsetOf && this.offsetResult().length) return this.applyOffset();
    if (this.edit.extendFrom || this.edit.alignFrom || this.edit.filletFrom || this.edit.offsetOf) {
      this.edit.extendFrom = this.edit.alignFrom = this.edit.filletFrom = this.edit.offsetOf = this.edit.offsetEdge = undefined;
      this.clearPreviewJoin();
      this.app.setSelection([]);
      this.setHint();
      this.updatePanel();
      this.refreshPreview();
      return;
    }
    this.setKind("select");
  }

  /** Dashed preview of what the second Extend/Fillet pick would make. */
  private previewJoin(c: { id: string; uv: Vec2 } | null): void {
    this.clearPreviewJoin();
    if (this.kind === "trim" && memory.trim === "cut" && c && this.plane && !this.swipe) return this.previewTrim(c);
    const first = this.kind === "extend" ? this.edit.extendFrom : this.kind === "fillet" ? this.edit.filletFrom : undefined;
    if (!first || !c || !this.plane) return;
    const all = [...this.entities, ...this.boundary];
    const next = this.kind === "extend" ? joinEnds(all, first, { id: c.id, at: c.uv }) : filletEnds(all, first, { id: c.id, at: c.uv }, memory.fillet);
    if (!next) return;
    const old = new Map(all.map((e) => [e.id, JSON.stringify(e)]));
    const changed = next.filter((e) => old.get(e.id) !== JSON.stringify(e));
    const wpp = this.app.view.cam.worldPerPixel(this.app.view.height);
    for (const e of changed)
      for (const poly of entityPolylines(e)) {
        const line = new Line(new BufferGeometry().setFromPoints(poly.map((q) => sketchToWorld(this.plane!, q, 0.03))), new LineDashedMaterial({ color: 0x4fd18b, dashSize: wpp * 6, gapSize: wpp * 4, depthTest: false }));
        line.computeLineDistances();
        line.renderOrder = 10;
        this.joinPreview.push(line);
        this.app.view.overlay.add(line);
      }
    this.app.view.requestRender();
  }

  /** Trim: the very piece a tap there would cut away, red and dashed under the pointer. */
  private previewTrim(c: { id: string; uv: Vec2 }): void {
    const before = this.entities.find((e) => e.id === c.id);
    if (!before) return;
    let after: SketchEntity[];
    try {
      after = this.trimHere(this.entities, c.id, c.uv);
    } catch {
      return;
    }
    const old = new Map(this.entities.map((e) => [e.id, JSON.stringify(e)]));
    const kept = after.filter((e) => old.get(e.id) !== JSON.stringify(e)).flatMap((e) => entityPolylines(e));
    const near = (q: Vec2): number => {
      let m = Infinity;
      for (const poly of kept)
        for (let i = 0; i + 1 < poly.length; i++) {
          const a = poly[i];
          const b = poly[i + 1];
          const dx = b[0] - a[0];
          const dy = b[1] - a[1];
          const L = dx * dx + dy * dy;
          const t = L > 0 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L)) : 0;
          m = Math.min(m, Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy));
        }
      return m;
    };
    const wpp = this.app.view.cam.worldPerPixel(this.app.view.height);
    const tol = Math.max(wpp * 1.5, 1e-6);
    const runs: Vec2[][] = [];
    for (const poly of entityPolylines(before)) {
      // (Finer steps along long straight runs, so the cut ends land close to where they are.)
      const fine: Vec2[] = [];
      for (let i = 0; i + 1 < poly.length; i++) {
        const n = Math.max(1, Math.ceil(Math.hypot(poly[i + 1][0] - poly[i][0], poly[i + 1][1] - poly[i][1]) / (wpp * 3)));
        for (let k = 0; k < n; k++) fine.push([poly[i][0] + ((poly[i + 1][0] - poly[i][0]) * k) / n, poly[i][1] + ((poly[i + 1][1] - poly[i][1]) * k) / n]);
      }
      if (poly.length) fine.push(poly[poly.length - 1]);
      let run: Vec2[] = [];
      for (const q of fine) {
        if (near(q) > tol) run.push(q);
        else if (run.length) (run.length > 1 && runs.push(run), (run = []));
      }
      if (run.length > 1) runs.push(run);
    }
    // Drawn wide and over the line's own highlight: a hair-thin line under the wide lit one was not seen at all.
    // First a band in the view's own colour that hides the line there, then the red dashes on it - the piece reads
    // as going, the rest of the line as staying.
    const at: number[] = [];
    for (const poly of runs) for (let i = 0; i + 1 < poly.length; i++) at.push(...sketchToWorld(this.plane!, poly[i], 0.04).toArray(), ...sketchToWorld(this.plane!, poly[i + 1], 0.04).toArray());
    if (!at.length) return;
    // (Drawn with the see-through things, as the sketch's own lines are: those come after everything else, whatever
    // its order - and the sketch's line lay over its own preview.)
    if (!this.trimMaskMat) {
      this.trimMaskMat = this.app.view.lineMaterial(SCENE.background, 8);
      this.trimMaskMat.transparent = true;
    }
    if (!this.trimCutMat) {
      this.trimCutMat = this.app.view.lineMaterial(0xff4d4f, 3.5);
      this.trimCutMat.transparent = true;
      this.trimCutMat.dashed = true;
    }
    this.trimCutMat.dashSize = wpp * 8;
    this.trimCutMat.gapSize = wpp * 5;
    for (const [mat, order] of [[this.trimMaskMat, 11], [this.trimCutMat, 12]] as const) {
      const line = new LineSegments2(new LineSegmentsGeometry().setPositions(at), mat);
      line.computeLineDistances();
      line.renderOrder = order;
      this.joinPreview.push(line);
      this.app.view.overlay.add(line);
    }
    this.app.view.requestRender();
  }
  /** Trim's preview: the band that hides the line where it would be cut, and the red dashes on it. */
  private trimMaskMat: LineMaterial | null = null;
  private trimCutMat: LineMaterial | null = null;

  private joinPreview: (Line | LineSegments2)[] = [];
  /** With the next commit, in the same step: what the other steps become (see followSplit). */
  private alsoFeatures: (<T extends { id: string }>(fs: T[]) => T[]) | null = null;

  private clearPreviewJoin(): void {
    for (const l of this.joinPreview) {
      this.app.view.overlay.remove(l);
      l.geometry.dispose();
    }
    if (this.joinPreview.length) this.app.view.requestRender();
    this.joinPreview = [];
  }

  /** Split: cut a line/arc at its midpoint (Shift: where tapped). The pieces stay joined. */
  /** Dimension tool: what was tapped first (a curve, or a point), waiting for a second (or for a tap on nothing). */
  private dimFirst: { curve?: string; pt?: PointRef; uv: Vec2 } | null = null;

  /**
   * Dimension (as Fusion's Sketch Dimension): a line its length, a circle its diameter, an arc its radius, a
   * rectangle the side tapped; two points, a point and a line, or two lines that run the same way the distance; two
   * lines that cross the angle between them. The size's box opens at once, to type the size wanted.
   */
  private tapDimension(p: ToolPointer): void {
    const hit = this.app.view.pick(p.x, p.y, { curves: this.sketchId ?? true, profiles: false, bodies: false, planes: false, axes: false, edgeTolPx: p.tol });
    const uv = this.uvAt(p) ?? [0, 0];
    const mine = hit && (hit.kind === "curve" || hit.kind === "point") && (!this.sketchId || hit.sketch === this.sketchId) && this.entities.some((e) => e.id === hit.entity);
    const pick = mine ? (hit!.kind === "point" ? { pt: { e: hit!.entity, p: (hit as { p: string }).p }, uv } : { curve: hit!.entity, uv }) : null;
    const first = this.dimFirst;
    if (!first) {
      if (!pick) return void this.app.ui.toast("Tap a line, a circle or a point of the sketch");
      // A point needs a second thing; a curve may be dimensioned by itself (a tap on nothing next).
      this.dimFirst = pick;
      if (pick.curve) this.selected = new Set([pick.curve]);
      else this.selPts = [pick.pt!];
      this.showSelection();
      return this.setHint(pick.pt ? "Now tap the second point, or a line (the distance)." : "Now tap a second line or point (a distance or an angle) - or empty space: this one's own size.");
    }
    this.dimFirst = null;
    const cs = this.dimensionFor(first, pick);
    this.selected.clear();
    this.selPts = [];
    this.showSelection();
    this.setHint();
    if (!cs.length) return void this.app.ui.toast("No size to give those - try a line, a circle, or two points");
    // A size the others already settle (or one that would fight them): a reference size - shown, holding nothing -
    // as the drawing is now. (It was refused: "take a constraint off it first".)
    const asRef = () => {
      const refs = cs.map((c) => ({ ...c, ref: true as const, value: measureConstraint({ ...c }, this.entities) ?? c.value }));
      this.commit(this.entities, [...this.constraints, ...refs]);
      this.app.ui.toast("The other sizes settle that already: added as a reference size (in brackets) - in the constraint list it can be made a driving size");
    };
    const before = definedCurves(this.entities, this.constraints);
    const res = addForUser(this.entities, this.constraints, cs, undefined);
    if (!res.ok) return asRef();
    const after = definedCurves(res.result.entities, res.constraints);
    if (before && after && !before.all && after.free === before.free && cs.every((c) => c.type === "dim" || c.type === "distance")) return asRef();
    if (before?.all && cs.every((c) => c.type === "dim" || c.type === "distance")) return asRef();
    this.commit(res.result.entities, res.constraints);
    // Its box, to type the size wanted.
    const id = cs[0].id;
    requestAnimationFrame(() => requestAnimationFrame(() => this.glyphs?.beginEdit(id)));
  }

  /** The dimension for one thing tapped (`b` null) or two. */
  private dimensionFor(a: { curve?: string; pt?: PointRef; uv: Vec2 }, b: { curve?: string; pt?: PointRef; uv: Vec2 } | null): SketchConstraint[] {
    const E = (id?: string) => (id ? this.entities.find((e) => e.id === id) : undefined);
    if (!b || (a.curve && b.curve === a.curve)) {
      const e = E(a.curve);
      if (!e) return [];
      const dim = (prop: string, value: number): SketchConstraint[] => [{ id: uid(), type: "dim", curves: [e.id], prop, value }];
      if (e.kind === "line") return dim("length", Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]));
      if (e.kind === "circle") return dim("diameter", 2 * e.radius);
      if (e.kind === "arc") {
        const c = arcFrom3(e.a, e.m, e.b);
        return c ? dim("radius", c.r) : [];
      }
      if (e.kind === "ellipse") return dim("dx", 2 * e.rx);
      if (e.kind === "polygon") return dim("radius", e.radius);
      if (e.kind === "rect") {
        // The side tapped: across it the width, up it the height.
        const q = [a.uv[0] - e.center[0], a.uv[1] - e.center[1]];
        const c = Math.cos(-e.rotation);
        const s = Math.sin(-e.rotation);
        const lx = Math.abs(q[0] * c - q[1] * s) / (e.w / 2 || 1);
        const ly = Math.abs(q[0] * s + q[1] * c) / (e.h / 2 || 1);
        return ly >= lx ? dim("w", e.w) : dim("h", e.h);
      }
      return [];
    }
    const pts = [a.pt, b.pt].filter((x): x is PointRef => !!x);
    const curves = [E(a.curve), E(b.curve)].filter((x): x is SketchEntity => !!x);
    // Two lines: running the same way, how far apart; crossing, the angle between them.
    if (!pts.length && curves.length === 2 && curves.every((x) => x.kind === "line")) {
      const [l1, l2] = curves as Extract<SketchEntity, { kind: "line" }>[];
      const d1 = [l1.b[0] - l1.a[0], l1.b[1] - l1.a[1]];
      const d2 = [l2.b[0] - l2.a[0], l2.b[1] - l2.a[1]];
      const ang = Math.abs(Math.atan2(d1[0] * d2[1] - d1[1] * d2[0], d1[0] * d2[0] + d1[1] * d2[1]));
      const deg = (ang * 180) / Math.PI;
      if (Math.min(deg, 180 - deg) > 1) return [{ id: uid(), type: "dim", curves: [l1.id, l2.id], prop: "angle", value: deg }];
    }
    return buildConstraints("distance", pts, curves, this.entities);
  }

  /** Break: the curve cut where the curves nearest the tap cross it; all its pieces stay, joined end to end. */
  private tapBreak(id: string, uv: Vec2): void {
    const out = breakAt(this.entities, id, uv);
    if (!out) return this.app.ui.toast("Nothing crosses that curve there to break it at");
    const cs = this.constraints.flatMap((c): SketchConstraint[] => {
      if (out.exploded && (c.curves?.includes(id) || c.pts?.some((r) => r.e === id))) return [];
      if (c.type === "dim" && c.curves?.[0] === id && c.prop === "length") return [];
      const last = out.parts[out.parts.length - 1];
      const pts = c.pts?.map((r) => (r.e === id && r.p === "b" && last !== id ? { e: last, p: "b" } : r));
      return [{ ...c, ...(pts ? { pts } : {}) }];
    });
    const made = out.entities.filter((e) => out.parts.includes(e.id));
    for (const x of made)
      for (const y of made) {
        if (x === y || !(x.kind === "line" || x.kind === "arc") || !(y.kind === "line" || y.kind === "arc")) continue;
        if (samePt(x.b, y.a)) cs.push({ id: uid(), type: "coincident", pts: [{ e: x.id, p: "b" }, { e: y.id, p: "a" }] });
      }
    this.commit(out.entities, cs);
  }

  /**
   * A slot from its points (the two centres of its round ends - or its two tips, or its middle and one centre - and
   * a point its side runs through): two lines and two half circles, joined and tangent, and its centre line.
   */
  private buildSlot(pts: Vec2[]): { es: SketchEntity[]; cs: SketchConstraint[] } | null {
    if (memory.slot === "arc3") return this.buildArcSlot(pts);
    const [p0, p1, p2] = pts;
    if (!p0 || !p1) return null;
    const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    if (L < 1e-9) return null;
    const u: Vec2 = [(p1[0] - p0[0]) / L, (p1[1] - p0[1]) / L];
    const n: Vec2 = [-u[1], u[0]];
    // Half its width: from the third point (before it, a quarter of its length), or typed.
    let r = p2 ? Math.abs((p2[0] - p0[0]) * n[0] + (p2[1] - p0[1]) * n[1]) : L / 4;
    if (this.locks.w !== undefined) r = this.locks.w / 2;
    if (r < 1e-9) return null;
    let c0 = p0;
    let c1 = p1;
    if (memory.slot === "overall") {
      if (L <= 2 * r) return null;
      c0 = [p0[0] + u[0] * r, p0[1] + u[1] * r];
      c1 = [p1[0] - u[0] * r, p1[1] - u[1] * r];
    } else if (memory.slot === "center") c0 = [2 * p0[0] - p1[0], 2 * p0[1] - p1[1]];
    const add = (q: Vec2, d: Vec2, k: number): Vec2 => [q[0] + d[0] * k, q[1] + d[1] * k];
    const top: SketchEntity = { id: uid(), kind: "line", a: add(c0, n, r), b: add(c1, n, r) };
    const bot: SketchEntity = { id: uid(), kind: "line", a: add(c1, n, -r), b: add(c0, n, -r) };
    const end1: SketchEntity = { id: uid(), kind: "arc", a: add(c1, n, r), m: add(c1, u, r), b: add(c1, n, -r) };
    const end0: SketchEntity = { id: uid(), kind: "arc", a: add(c0, n, -r), m: add(c0, u, -r), b: add(c0, n, r) };
    const axis: SketchEntity = { id: uid(), kind: "line", a: c0, b: c1, construction: true };
    const co = (e1: string, q1: string, e2: string, q2: string): SketchConstraint => ({ id: uid(), type: "coincident", pts: [{ e: e1, p: q1 }, { e: e2, p: q2 }] });
    const cs: SketchConstraint[] = [
      co(top.id, "b", end1.id, "a"),
      co(end1.id, "b", bot.id, "a"),
      co(bot.id, "b", end0.id, "a"),
      co(end0.id, "b", top.id, "a"),
      co(axis.id, "a", end0.id, "c"),
      co(axis.id, "b", end1.id, "c"),
      { id: uid(), type: "tangent", curves: [top.id, end1.id] },
      { id: uid(), type: "tangent", curves: [bot.id, end1.id] },
      { id: uid(), type: "tangent", curves: [bot.id, end0.id] },
      { id: uid(), type: "tangent", curves: [top.id, end0.id] },
      { id: uid(), type: "equal", curves: [end0.id, end1.id] },
    ];
    if (this.locks.w !== undefined) cs.push({ id: uid(), type: "dim", curves: [end1.id], prop: "radius", value: r });
    return { es: [top, end1, bot, end0, axis], cs };
  }

  /**
   * An arc slot through three points: the centre of one rounded end, a point its middle line runs through, the centre
   * of the other end - then a point its side runs through (its width). Two arcs round one centre, two half circles at
   * the ends, joined and tangent, and its middle line (construction).
   */
  private buildArcSlot(pts: Vec2[]): { es: SketchEntity[]; cs: SketchConstraint[] } | null {
    const [p0, pm, p1, pw] = pts;
    if (!p0 || !pm || !p1) return null;
    const k = arcFrom3(p0, pm, p1);
    if (!k) return null;
    // Half its width: how far the fourth point is off the middle line (before it, an eighth of the end-to-end span).
    let r = pw ? Math.abs(Math.hypot(pw[0] - k.c[0], pw[1] - k.c[1]) - k.r) : Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / 8;
    if (this.locks.w !== undefined) r = this.locks.w / 2;
    const out = arcSlotCurves(p0, pm, p1, r, uid);
    if (out && this.locks.w !== undefined) out.cs.push({ id: uid(), type: "dim", curves: [out.es[1].id], prop: "radius", value: r });
    return out;
  }

  private tapSplit(id: string, uv: Vec2, atTap: boolean): void {
    // Curves split where the grid crosses them (nearest the tap); lines and the
    // sides of shapes in half (Shift: right where tapped).
    const view = this.app.view;
    const step = settings.value.gridLocked ? settings.value.gridStep : niceStepOf(view.cam.worldPerPixel(view.height) * 4);
    const out = splitAny(this.entities, id, uv, step, atTap, uid);
    if (!out) return this.app.ui.toast("Tap a curve to split it");
    const second = out.parts[out.parts.length - 1];
    const tol = 1e-7 * Math.max(1, ...out.entities.flatMap((e) => pointsOf(e).map((p) => Math.max(Math.abs(p.at[0]), Math.abs(p.at[1])))));
    // A line's middle held (drawn from its middle), split right there: held at the pieces' meeting point. (The tie
    // went with the whole line, and the pieces came off the point.)
    const was = this.entities.find((e) => e.id === id);
    const m0 = was?.kind === "line" ? ([(was.a[0] + was.b[0]) / 2, (was.a[1] + was.b[1]) / 2] as Vec2) : null;
    const atMid = m0 ? out.entities.find((e) => e.kind === "line" && out.parts.includes(e.id) && samePt(e.b, m0)) : undefined;
    const cs = this.constraints.flatMap((c): SketchConstraint[] => {
      // A shape taken apart (or a curve turned into another kind): its old sizes and point refs no longer fit.
      if (out.exploded && (c.curves?.includes(id) || c.pts?.some((r) => r.e === id))) return [];
      // A length dimension no longer fits half a line.
      if (c.type === "dim" && c.curves?.[0] === id && c.prop === "length") return [];
      // The far end now belongs to the second piece.
      const pts = c.pts?.map((r) => (r.e === id && r.p === "b" && second !== id ? { e: second, p: "b" } : r.e === id && r.p === "mid" && atMid ? { e: atMid.id, p: "b" } : r));
      // (Another point held at its middle - the line drawn from its middle on another line's end: held at the pieces'
      // meeting point too.)
      if (atMid && c.type === "midpoint" && c.curves?.[0] === id && c.pts?.length === 1) return [{ id: c.id, type: "coincident", pts: [c.pts[0], { e: atMid.id, p: "b" }] }];
      const next = { ...c, ...(pts ? { pts } : {}) };
      // A tie that held the whole curve and no longer holds its piece goes: an Equal to another line, a pattern or
      // mirror copy of it, a point at its middle. (They were kept, and the next drag pulled the copy or the other
      // line to half its length.)
      if (refsOf(next).some((r) => out.parts.includes(r)) && constraintError(out.entities, [next]) > constraintError(this.entities, [c]) + tol) return [];
      return [next];
    });
    // The pieces stay joined end to end.
    const made = out.entities.filter((e) => out.parts.includes(e.id));
    for (const x of made)
      for (const y of made) {
        if (x === y || !(x.kind === "line" || x.kind === "arc") || !(y.kind === "line" || y.kind === "arc")) continue;
        if (samePt(x.b, y.a)) cs.push({ id: uid(), type: "coincident", pts: [{ e: x.id, p: "b" }, { e: y.id, p: "a" }] });
      }
    // (The steps that use the curve in a path: every piece of it from now on, in the same step.)
    const sid = this.sketchId;
    if (sid) this.alsoFeatures = (fs) => followSplit(fs, sid, id, out.parts);
    // A pattern that follows a count, made of the curve split: made of its pieces now, and its copies made again from
    // them. (It kept only the first piece: the copies lost their ties, and the next count made copies of half the curve.)
    const reps = this.sketch?.repeats;
    if (reps?.some((r) => r.src.includes(id))) {
      const repeats = reps.map((r) => (r.src.includes(id) ? withSwapped(r, (s) => (s === id ? out.parts : undefined)) : r));
      const again = applyRepeats(out.entities, cs, repeats, true);
      return this.commit(again?.entities ?? out.entities, again?.constraints ?? cs, [], this.sketch?.fills, repeats);
    }
    this.commit(out.entities, cs);
  }

  private tapSelect(p: ToolPointer, count = 1): void {
    if (this.selConstraint) this.deselectConstraint();
    if (this.kind === "select" && this.tapSplineEdit(p)) return;
    if (this.kind === "select" && this.tapBlockPlace(p)) return;
    // The selection filter holds in a sketch too (Select): its curves, its points (centres), its shapes.
    const flt = this.kind === "select" ? settings.value.selFilter : null;
    // Points can be picked in the Select tool (for constraints and dragging) - but a
    // double tap is always "the whole shape", even when it lands near a corner.
    if (this.kind === "select" && count < 2) {
      const hit = this.app.view.pick(p.x, p.y, { curves: this.sketchId ?? true, profiles: false, bodies: false, planes: false, axes: false, images: false, edgeTolPx: p.tol });
      // A finger lands roughly: a point near the end of a line only counts when
      // the tap is right on it (else it's the line - picking two lines to set
      // their angle shouldn't turn into picking their shared corner).
      const onPoint = (() => {
        if (hit?.kind !== "point") return false;
        const e = this.entities.find((x) => x.id === hit.entity);
        const q = e && pointOf(e, hit.p);
        // (Where it is drawn: a spline's point may be up off the plane.)
        const up = (e && /^k\d+$/.test(hit.p) ? splineHeights(e)?.[Number(hit.p.slice(1))] : 0) ?? 0;
        const nrm = this.plane!.normal;
        const at = q && (sketchToWorld(this.plane!, q).toArray() as Vec3);
        const sc = at && this.app.view.toScreen([at[0] + nrm[0] * up, at[1] + nrm[1] * up, at[2] + nrm[2] * up]);
        return !sc || Math.hypot(sc[0] - p.x, sc[1] - p.y) < Math.max(10, p.tol * 0.7) || !this.curveAt(p);
      })();
      const ptOk = !flt || (hit?.kind === "point" && (hit.p === "c" ? flt.centres || flt.sketchPoints : flt.sketchPoints));
      // (Not a point of a text that can be opened again: a tap on it is the text.)
      if (hit?.kind === "point" && hit.sketch === this.sketchId && onPoint && ptOk && !(!p.shift && textOfCurve(this.sketch?.texts, hit.entity))) {
        const r = { e: hit.entity, p: hit.p };
        // (A click with a mouse, no Shift: this point alone, as Fusion's.)
        if (p.type !== "touch" && settings.value.clickReplaces && !p.shift && !p.add && !this.onlyEdges && !(this.selPts.length === 1 && refKey(this.selPts[0]) === refKey(r) && !this.selected.size)) ((this.selPts = []), this.selected.clear());
        const i = this.selPts.findIndex((x) => refKey(x) === refKey(r));
        if (i >= 0) this.selPts.splice(i, 1);
        else (this.selPts.push(r), this.pickSeq.set(refKey(r), ++this.seq));
        // A point of a curve that is itself picked (a line's end, a circle's or a rectangle's centre, a spline's point
        // shown when it was picked): the pick is now that point, not the whole curve with it - Lock holds that end
        // alone (with the line still picked it locked the whole line), Coincident ties that point, the gimbal moves
        // it (a spline's off the plane too). (Shift adds the point to the pick, the curve kept.)
        if (i < 0 && !p.shift && this.selected.has(r.e)) this.selected.delete(r.e);
        return this.selectionChanged();
      }
    }
    // Inside a closed shape and not right on its outline (a finger's reach is
    // wide - half of it): the shape itself, with its extrude arrow.
    // Right on an edge of a body, with no curve of the sketch there: that edge, to size or tie the sketch to. (Something
    // picked already, it is the second of the two: a finger's whole reach.)
    const reach = { ...p, tol: this.edgeReach(p) };
    if (this.kind === "select" && this.edgesPickable && !this.curveAt(reach) && this.tapEdge(reach, count)) return;
    if (this.kind === "select" && count < 2 && !p.shift && settings.value.sketchRegionPick && (!flt || flt.profiles) && !this.curveAt({ ...p, tol: p.tol * 0.5 }) && this.tapRegion(p)) return;
    const c = flt && !flt.sketchCurves ? null : this.curveAt(p);
    // A text that can be opened again, tapped on its outline: its window. (Inside a letter: that letter's shape, as
    // for any closed shape. In Move, Rotate, Mirror and the patterns, and with Shift: the whole text is picked.)
    const tx = c ? textOfCurve(this.sketch?.texts, c.id) : undefined;
    if (tx && this.kind === "select" && count < 2 && !p.shift && !this.selected.size && !this.selPts.length) return void this.openText(tx);
    // Mirror: with something selected, the next line tapped (even one of the
    // selection) is the mirror axis - Shift+tap adds to the selection instead.
    // (Anything else tapped joins the selection: on a phone, with no Shift, a
    // second circle to mirror was refused as "not a straight line".) A line of the selection is the axis too (a shape
    // across its own side: the tap let that side go); only the one line picked, tapped again, is let go.
    const tappedLine = c && [...this.entities, ...this.boundary].find((x) => x.id === c.id && x.kind === "line");
    if (c && this.kind === "mirror" && this.selected.size && !p.shift && count < 2 && tappedLine?.kind === "line" && !(this.selected.has(c.id) && this.selected.size === 1)) {
      this.edit.mirrorLine = [tappedLine.a, tappedLine.b];
      return this.applyTransform();
    }
    // …or an axis (the upright one through the origin, for a shape drawn on one
    // side): it used to clear the selection. A shape near the axis only wins
    // when the tap is right on it (a slot 5 from the axis, zoomed out, was let
    // go instead of mirrored).
    if (this.kind === "mirror" && this.selected.size && !p.shift && (!c || (count < 2 && !this.curveAt({ ...p, tol: p.tol * 0.4 })))) {
      const line = this.axisLineAt(p);
      if (line) {
        this.edit.mirrorLine = line;
        return this.applyTransform();
      }
    }
    // Double tap (or Mirror's first tap): the whole shape the curve belongs to (joined end to end).
    if (c && (count >= 2 || (this.kind === "mirror" && !this.selected.size && !p.shift))) {
      const chain = connectedChain(this.entities, c.id);
      for (const l of chain?.links ?? [{ id: c.id }]) if (!this.selected.has(l.id)) (this.selected.add(l.id), this.pickSeq.set(l.id, ++this.seq));
      return this.selectionChanged();
    }
    if (!c) {
      // Inside a closed shape (Select tool): the shape is picked and its extrude
      // arrow shows - the sketch stays open; only dragging the arrow extrudes.
      if (this.kind === "select" && count < 2 && settings.value.sketchRegionPick && (!flt || flt.profiles) && this.tapRegion(p)) return;
      // Empty space: deselect; with nothing selected, an editing tool goes back to Select.
      if (this.regionArrow) this.hideRegionArrow();
      if (this.selected.size || this.selPts.length) this.clearSelection();
      else if (this.kind !== "select") this.setKind("select");
      return;
    }
    // A side of a rectangle or polygon: that side alone (the shape taken apart into its joined sides - see pickSide;
    // a double tap picks them all again). Settings → "Rectangles and polygons as lines".
    const id = (this.kind === "select" && settings.value.shapesAsLines && !this.selected.has(c.id) && this.pickSide(c.id, c.uv)) || c.id;
    // As Fusion's, with a mouse or a pen: a click picks this alone; Shift or Ctrl adds it (or lets it go).
    // (An edge of a body is picked to tie something to: the line clicked next joins it.)
    const alone = p.type !== "touch" && settings.value.clickReplaces && !p.shift && !p.add && this.kind === "select" && !this.onlyEdges;
    if (tx) {
      // (A text is picked whole: a letter moved on its own would no longer be the text.)
      const on = this.selected.has(id);
      for (const e of curvesOfText(this.entities, tx.id)) {
        if (on) this.selected.delete(e.id);
        else if (!this.selected.has(e.id)) (this.selected.add(e.id), this.pickSeq.set(e.id, ++this.seq));
      }
    } else if (alone) {
      const only = this.selected.size === 1 && this.selected.has(id) && !this.selPts.length;
      this.selected.clear();
      this.selPts = [];
      if (!only) (this.selected.add(id), this.pickSeq.set(id, ++this.seq));
    } else if (this.selected.has(id)) this.selected.delete(id);
    else (this.selected.add(id), this.pickSeq.set(id, ++this.seq));
    this.selectionChanged();
  }

  /** A tapped closed shape of this sketch: its profile, and the arrow that extrudes it. */
  private regionArrow: { sel: Sel[]; handle: Handle } | null = null;

  /** Tap inside a closed shape: pick it (again: let it go) and show its extrude arrow. */
  private tapRegion(p: ToolPointer): boolean {
    if (!this.sketchId) return false;
    const hit = this.app.view.pick(p.x, p.y, { curves: false, profiles: true, bodies: false, planes: false, axes: false, images: false, edges: false, vertices: false, edgeTolPx: 0 });
    if (hit?.kind !== "profile" || hit.sketch !== this.sketchId) return false;
    const s = hitToSel(hit);
    if (!s || s.kind !== "profile") return false;
    // Each shape tapped joins the ones picked (one arrow pulls them all); tapped again, it leaves.
    const had = this.regionArrow?.sel ?? [];
    const same = had.some((x) => x.kind === "profile" && x.region === s.region);
    if (this.selected.size || this.selPts.length) this.clearSelection();
    // (A click with a mouse, no Shift: this shape alone, as Fusion's; Shift adds.)
    const alone = p.type !== "touch" && settings.value.clickReplaces && !p.shift && !p.add;
    const next = alone ? (same && had.length === 1 ? [] : [s]) : same ? had.filter((x) => !(x.kind === "profile" && x.region === s.region)) : [...had, s];
    if (!next.length) {
      this.hideRegionArrow();
      return true;
    }
    this.showRegionArrow(next);
    return true;
  }

  private showRegionArrow(sel: Sel[]): void {
    const src = sourcesOf(this.app, sel)[0];
    if (!src) return this.hideRegionArrow();
    const fr = sourceFrame(this.app, src);
    const handle = this.regionArrow?.handle ?? new Handle(this.app.view, "arrow");
    handle.set(fr.base, fr.normal);
    this.regionArrow = { sel, handle };
    this.app.setSelection(sel);
    this.showRegionQuick(sel, src, fr);
    this.refreshGapDims();
  }

  /**
   * What the shape tapped can be made into, beside it: each leaves the sketch and starts on the shapes picked. With
   * Quick buttons switched off (Settings) there are none: the arrow pulls the shape up, the other three are under
   * Create once the sketch is left, and the guide text says so.
   */
  private showRegionQuick(sel: Sel[], src: ExtrudeSource, fr: { base: Vec3; normal: Vec3 }): void {
    const app = this.app;
    const start = (make: () => Tool) => () => {
      this.hideRegionArrow();
      app.setTool(make());
      app.setSelection(sel);
    };
    this.regionQuick?.dispose();
    this.regionQuick = QuickActions.of(
      app.view,
      [
        { id: "extrude", label: "Extrude", icon: "extrude", run: start(() => new ExtrudeOp(app, src, undefined, "auto", { distance: 0 })) },
        { id: "revolve", label: "Revolve", icon: "revolve", run: start(() => new RevolveOp(app, src)) },
        { id: "sweep", label: "Sweep", icon: "sweep", run: start(() => new SweepOp(app, src)) },
        { id: "loft", label: "Loft", icon: "loft", run: start(() => new LoftOp(app, sourcesOf(app, sel).flatMap(splitRegions), sel)) },
      ],
      fr.base,
      { facing: fr.normal, gap: 70 },
    );
    this.setHint(this.regionQuick ? "Drag the arrow to pull the shape into 3D, or pick what to make of it." : "Drag the arrow to pull the shape into 3D. Revolve, Sweep and Loft: tap Exit, then Create.");
  }

  /** The tools for the shape tapped in the sketch (Extrude, Revolve, Sweep, Loft), beside it. */
  private regionQuick: QuickActions | null = null;

  private hideRegionArrow(): void {
    this.regionQuick?.dispose();
    this.regionQuick = null;
    if (!this.regionArrow) return;
    this.regionArrow.handle.dispose();
    this.regionArrow = null;
    this.app.setSelection([]);
    this.setHint();
    this.refreshGapDims();
  }

  /** The arrow dragged: Extrude takes over (at 0, following this drag). */
  private extrudeFromArrow(p: ToolPointer): boolean {
    const sel = this.regionArrow!.sel;
    const src = sourcesOf(this.app, sel)[0];
    this.hideRegionArrow();
    if (!src) return false;
    const op = new ExtrudeOp(this.app, src, undefined, "auto", { distance: 0 });
    this.app.setTool(op);
    this.app.setSelection(sel);
    return op.down(p);
  }

  /** The spacing a linear pattern was given on its own (null once typed / dragged). */
  private patAuto: number | null = null;

  /** Spacing = the selection's size along the pattern's direction, plus a fifth (copies don't overlap it). */
  private autoPatternSpacing(): void {
    const L = Math.hypot(this.edit.dx, this.edit.dy);
    const dir: Vec2 = L > 1e-12 ? [this.edit.dx / L, this.edit.dy / L] : [Math.cos(this.patAng), Math.sin(this.patAng)];
    let lo = Infinity;
    let hi = -Infinity;
    for (const e of this.entities)
      if (this.selected.has(e.id))
        for (const poly of entityPolylines(e))
          for (const q of poly) {
            const t = q[0] * dir[0] + q[1] * dir[1];
            lo = Math.min(lo, t);
            hi = Math.max(hi, t);
          }
    const s = patternSpacing(hi > lo ? hi - lo : 0, L > 1e-12 ? L : 10);
    this.edit.dx = dir[0] * s;
    this.edit.dy = dir[1] * s;
    this.patAuto = s;
  }

  /** Rotate About / Circular Pattern with curves picked and no centre yet: the next tap is the centre. */
  private get wantsCentre(): boolean {
    return (this.kind === "rotate" || this.kind === "patternCircular") && this.selected.size > 0 && !this.edit.pivot;
  }

  // ---------------------------------------------------------------- automatic sizes

  /**
   * The sizes no dimension holds yet, each where it shows (Automatic sizes, src/ui/autoSizes.ts): a line's length,
   * a circle's diameter, an arc's radius, a rectangle's sides. Tapped, one becomes a dimension. Null: not drawing.
   */
  autoSizeTags(): AutoTag[] | null {
    if (this.phase !== "draw" || !this.plane) return null;
    const plane = this.plane;
    const w = (q: Vec2) => sketchToWorld(plane, q).toArray() as Vec3;
    const out: AutoTag[] = [];
    for (const { id, prop, at, text } of this.undimensioned()) out.push({ at: w(at), text, kind: "sketch", tap: () => void this.autoDim(id, prop, true) });
    return out;
  }

  /** The curves' sizes with no dimension on them: what Auto Dimension would put on. */
  private undimensioned(): { id: string; prop: string; at: Vec2; text: string }[] {
    const out: { id: string; prop: string; at: Vec2; text: string }[] = [];
    const has = (id: string, ...props: string[]) => props.some((p) => !!dimOf(this.constraints, id, p));
    for (const e of this.entities) {
      if (e.construction || e.id.startsWith("bnd-") || e.id.startsWith(LINKED)) continue;
      if (e.kind === "line") {
        const len = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
        if (len > 1e-9 && !has(e.id, "length")) out.push({ id: e.id, prop: "length", at: [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2], text: fmtLen(len, 2) });
      } else if (e.kind === "circle") {
        if (!has(e.id, "diameter", "radius")) out.push({ id: e.id, prop: "diameter", at: [e.center[0] + e.radius * Math.SQRT1_2, e.center[1] + e.radius * Math.SQRT1_2], text: `Ø${fmtLen(2 * e.radius, 2)}` });
      } else if (e.kind === "arc") {
        const g = arcFrom3(e.a, e.m, e.b);
        if (g && !has(e.id, "radius", "diameter")) out.push({ id: e.id, prop: "radius", at: e.m, text: `R${fmtLen(g.r, 2)}` });
      } else if (e.kind === "rect") {
        const c = Math.cos(e.rotation);
        const sn = Math.sin(e.rotation);
        const turn = (x: number, y: number): Vec2 => [e.center[0] + x * c - y * sn, e.center[1] + x * sn + y * c];
        if (!has(e.id, "w")) out.push({ id: e.id, prop: "w", at: turn(0, -e.h / 2), text: fmtLen(e.w, 2) });
        if (!has(e.id, "h")) out.push({ id: e.id, prop: "h", at: turn(e.w / 2, 0), text: fmtLen(e.h, 2) });
      }
    }
    return out;
  }

  /** A size put on as a dimension, at the size it has now (false: the sketch's other constraints settle it already). */
  private autoDim(id: string, prop: string, say: boolean): boolean {
    const e = this.entities.find((x) => x.id === id);
    if (!e) return false;
    const v = sizeOfEntity(e, prop);
    if (!(v > 0)) return false;
    const replaced: Record<string, string> = { diameter: "radius" };
    const base = this.constraints.filter((c) => !(c.type === "dim" && c.curves?.[0] === id && c.curves.length === 1 && c.prop === replaced[prop]));
    const next = setDim(base, id, prop, v, null);
    const added = next.filter((c) => !base.includes(c));
    const res = sizeStrict(this.entities, next.filter((c) => base.includes(c)), added, [id]);
    if (!res.ok) {
      if (say) this.app.ui.toast("That size is already set by the sketch's other constraints", "error");
      return false;
    }
    this.commit(res.result.entities, res.constraints);
    return true;
  }

  /** Sketch → Auto Dimension → Dimension all: every size no dimension holds, put on as it is (as SolidWorks'). */
  dimensionAll(): void {
    let done = 0;
    let left = 0;
    for (const { id, prop } of this.undimensioned()) (this.autoDim(id, prop, false) ? done++ : left++);
    if (!done && !left) return this.app.ui.toast("Every size of the sketch has a dimension already");
    this.app.ui.toast(tr(left ? "Dimensions added: {0} ({1} already set by other constraints)" : "Dimensions added: {0}").replace("{0}", String(done)).replace("{1}", String(left)));
  }

  /**
   * Held still on curves lying one on another (a line drawn over a line): which one, from a list by the pointer
   * (Select Other). The one chosen is picked, as a tap on it alone would.
   */
  selectOther(p: ToolPointer): boolean {
    if (this.phase !== "draw" || !this.plane || this.pts.length || this.sdrag) return false;
    // (A finger in "pen only": it picks, whatever the pen draws with.)
    if (this.kind !== "select" && !this.isSelectionTool() && !p.finger) return false;
    if (this.kind === "bodyDraw" || this.edit.picking) return false;
    if (this.gimbal?.hit(p)) return false;
    const near = curvesNear(this.app.view, this.entities, this.plane, p.x, p.y, Math.max(10, p.tol * 1.3));
    if (near.length < 2) return false;
    const names: Record<string, string> = { line: "Line", arc: "Arc", circle: "Circle", ellipse: "Ellipse", spline: "Spline", rect: "Rectangle", polygon: "Polygon", polyline: "Polyline", point: "Point" };
    choiceMenu(
      this.app,
      p,
      near.map(({ e }, i) => ({
        // (With its size: two lines on one another are told apart by their lengths.)
        label: `${i + 1}. ${tr(names[e.kind] ?? e.kind)}${e.kind === "line" ? ` · ${fmtLen(Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]))}` : e.kind === "circle" ? ` · Ø ${fmtLen(2 * e.radius)}` : ""}${e.construction ? ` (${tr("construction")})` : ""}${this.selected.has(e.id) ? " ✓" : ""}`,
        run: () => {
          if (!p.add) this.selected.clear();
          this.selected.add(e.id);
          this.selectionChanged();
        },
        // (Which one it is: lit in the drawing while its row is pointed at.)
        peek: (on: boolean) => this.peekCurve(on ? e.id : null),
      })),
    );
    return true;
  }

  private selectionChanged(): void {
    // A pattern's spacing that wasn't set by hand follows what's selected.
    if (this.kind === "patternLinear" && this.patAuto !== null && Math.abs(Math.hypot(this.edit.dx, this.edit.dy) - this.patAuto) < 1e-9) this.autoPatternSpacing();
    if (this.regionArrow && (this.selected.size || this.selPts.length)) this.hideRegionArrow();
    this.updateMenu();
    this.refreshDistanceDim();
    this.showSelection();
    this.updatePanel();
    this.refreshPreview();
    this.refreshConstraintUI();
    this.placeTanGrips();
    if (this.wantsCentre) this.setHint(CENTRE_HINT[this.kind as "rotate" | "patternCircular"]);
    // (What is picked says what to do with it.)
    else if (this.kind === "select" && this.phase === "draw") this.setHint();
  }

  private clearSelection(): void {
    this.splineEdit = null;
    this.blockPlace = null;
    this.selected.clear();
    this.selPts = [];
    this.selectionChanged();
  }

  /** A curve of Select Other's list pointed at: lit (hover's yellow) in the drawing; null: put out. */
  private peekCurve(id: string | null): void {
    this.app.setHover(id && this.sketchId ? { kind: "curve", sketch: this.sketchId, entity: id } : null);
  }

  private showSelection(): void {
    this.settleSides();
    // (The body edges an offset is being made from stay lit with whatever is picked: the sketch draws its picks again
    // whenever it is rebuilt, and they went out the moment the edge's guide came in.)
    if (!this.sketchId) return void (this.offsetLit.length && this.app.setSelection(this.offsetLit));
    this.app.setSelection([
      ...[...this.selected].map((entity) => {
        const k = this.edgePicks.get(entity);
        return k && !this.entities.some((e) => e.id === entity) ? { kind: "edge" as const, body: k.body, edge: k.edge } : { kind: "curve" as const, sketch: this.sketchId!, entity };
      }),
      ...this.selPts.map((r) => ({ kind: "point" as const, sketch: this.sketchId!, entity: r.e, p: r.p })),
      ...this.offsetPicked().map((entity) => ({ kind: "curve" as const, sketch: this.sketchId!, entity })),
      ...this.offsetLit,
    ]);
    // (The list of constraints, if its window is open: those of what is picked now.)
    this.cList?.refresh();
    this.refreshGimbal();
  }

  private deleteSelected(): void {
    const ids = new Set(this.selected);
    // Points picked on their own take their curves along.
    for (const r of this.selPts) ids.add(r.e);
    if (!ids.size) return;
    this.opLabel = "Delete";
    this.commit(this.entities.filter((e) => !ids.has(e.id)));
    this.clearSelection();
    // Nothing of them stays on screen (end and middle points, hover marks).
    this.app.setHover(null);
    this.refreshPreview();
  }

  /** A world / construction axis under the pointer, lying along the sketch plane, as a line in it. */
  private axisLineAt(p: ToolPointer): [Vec2, Vec2] | null {
    // X/Y on the ground, Z on an upright sketch, …
    // Axes only: a model edge along the same line (a revolved casing's seam,
    // under a flange's centre line) was caught instead.
    const hit = this.app.view.pick(p.x, p.y, { curves: false, profiles: false, bodies: false, edges: false, vertices: false, images: false, planes: false, axes: true, worldAxes: true, edgeTolPx: p.tol });
    const ax = hit?.kind === "axis" ? this.app.view.axisOf(hit.id) : undefined;
    const plane = this.plane!;
    if (!ax || Math.abs(dot(ax.plane.normal, plane.normal)) > 1e-6) return null;
    const o = ax.plane.origin;
    const d = ax.plane.normal;
    return [toPlane(plane, o), toPlane(plane, [o[0] + d[0], o[1] + d[1], o[2] + d[2]])];
  }

  /** Scale by reference: the distance between the two points as they are now (0: not both picked). */
  private refDistance(): number {
    const { refA: a, refB: b } = this.edit;
    return a && b ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0;
  }

  /** Scale by reference: the distance typed - the factor that makes it so. */
  private setRefDistance(v: number): void {
    const d0 = this.refDistance();
    if (!d0 || !(v > 0)) return;
    this.edit.factor = v / d0;
    this.refreshPreview();
    this.refreshRefDim();
    if (this.refIndex) {
      const vals: number[] = [];
      vals[this.refIndex.factor] = this.edit.factor;
      if (this.refIndex.distance >= 0) vals[this.refIndex.distance] = v;
      this.app.ui.updatePanelValues(vals);
    }
  }

  private refIndex: { factor: number; distance: number } | null = null;
  private refDim: DimWidget | null = null;

  /** Scale by reference: the dimension between the two points (where the second ends up), its value box ready to type into. */
  private refreshRefDim(): void {
    const { refA: a, refB: b } = this.edit;
    const d0 = this.refDistance();
    if (this.kind !== "scale" || this.phase !== "draw" || !a || !b || d0 < 1e-12) {
      this.refDim?.dispose();
      this.refDim = null;
      return;
    }
    const k = this.edit.factor;
    this.refDim ??= new DimWidget(this.app.view, {
      numberOnly: true,
      value: d0 * k,
      focus: true,
      onInput: (v) => this.setRefDistance(v),
      onCommit: () => this.applyTransform(),
    });
    const w = (q: Vec2) => sketchToWorld(this.plane!, q, 0.02).toArray() as Vec3;
    this.refDim.set(w(a), w([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]));
  }

  /** Move's way (its window, as Fusion's Move/Copy): free (the gimbal, a pivot to set) or point to point. */
  private moveMode: "free" | "p2p" = "free";
  private moveDlg: HTMLElement | null = null;
  private moveDlgAt: { x: number; y: number } | null = null;

  /**
   * Move/Rotate's own window, as Fusion's Move/Copy: the way to move (free with the gimbal, or point to point), the
   * pivot (where the curves are held and turned about - a tap sets it), ΔX, ΔY, the angle, Copy, OK and Cancel.
   * Beside the view, dragged by its title; the line at the bottom has the same.
   */
  private renderMoveDialog(): void {
    if (this.kind !== "move" || this.phase !== "draw" || this.moveMode !== "free") this.pivotEdit = false;
    if (this.kind !== "move" || this.phase !== "draw") {
      this.moveDlg?.remove();
      this.moveDlg = null;
      return;
    }
    // (Not rebuilt under a number being typed: only its values follow.)
    if (this.moveDlg?.contains(document.activeElement) && document.activeElement instanceof HTMLInputElement) return;
    const d = this.moveDlg ?? el("div", "sk-move-dlg");
    d.replaceChildren();
    const head = el("div", "sk-move-head");
    head.append(el("span", "", "Move / Copy"));
    const x = el("button", "sk-move-x", "×");
    x.title = "Close";
    x.addEventListener("click", () => this.setKind("select"));
    head.append(x);
    // Dragged by its title anywhere on the screen (kept there while the sketch is open).
    head.addEventListener("pointerdown", (e) => {
      if (e.target === x) return;
      const r = d.getBoundingClientRect();
      const ox = e.clientX - r.left;
      const oy = e.clientY - r.top;
      const move = (ev: PointerEvent) => {
        this.moveDlgAt = { x: ev.clientX - ox, y: ev.clientY - oy };
        d.style.left = `${this.moveDlgAt.x}px`;
        d.style.top = `${this.moveDlgAt.y}px`;
        d.style.right = "auto";
      };
      const up = () => (window.removeEventListener("pointermove", move), window.removeEventListener("pointerup", up));
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    });
    d.append(head);
    const row = (label: string, ...kids: HTMLElement[]) => {
      const r = el("div", "sk-move-row");
      r.append(el("span", "sk-move-label", label), ...kids);
      d.append(r);
      return r;
    };
    const btn = (label: string, on: boolean, run: () => void) => {
      const b = el("button", `sk-move-btn${on ? " on" : ""}`, label);
      b.addEventListener("click", run);
      return b;
    };
    const num = (value: number, kind: "length" | "angle", set: (v: number) => void) => {
      const i = document.createElement("input");
      i.className = "sk-move-num";
      i.inputMode = "decimal";
      i.value = trimNum(kind === "length" ? toDisplay(value) : value, 4);
      i.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Enter") i.blur();
      });
      i.addEventListener("change", () => {
        const v = evaluate(i.value, kind);
        if (v === null) return this.app.ui.toast(`"${i.value}" isn't a valid value`, "error");
        set(v);
        this.refreshPreview();
      });
      return i;
    };
    const sel = this.selected.size + this.selPts.length;
    row("Objects", el("span", "sk-move-val", sel ? `${sel} picked` : "Tap what to move"));
    row(
      "Type",
      btn("Free move", this.moveMode === "free", () => ((this.moveMode = "free"), (this.pivotEdit = false), (this.edit.picking = undefined), this.updatePanel())),
      btn("Point to point", this.moveMode === "p2p", () => ((this.moveMode = "p2p"), this.pickMovePoint(this.edit.moveFrom ? "moveTo" : "moveFrom"))),
    );
    const at = (q?: Vec2) => (q ? `${trimNum(toDisplay(q[0]))}, ${trimNum(toDisplay(q[1]))}` : "");
    if (this.moveMode === "free") {
      // Fusion's Set Pivot: a tap puts the gimbal there (its centre dot can be dragged there too).
      // Set pivot stays on till Done: a tap puts the pivot there, the gimbal's arrows slide it, or it is typed.
      row(
        "Pivot",
        btn(this.pivotEdit ? "Done" : this.edit.moveFrom ? at(this.edit.moveFrom) : "Set pivot", this.pivotEdit, () => this.setPivotEdit(!this.pivotEdit)),
        btn("Centre", false, () => ((this.edit.moveFrom = this.edit.moveTo = undefined), this.updatePanel(), this.refreshGimbal())),
      );
      if (this.pivotEdit && this.plane && this.gimbal) {
        const c = this.edit.moveFrom ?? toPlane(this.plane, this.gimbal.origin);
        const setC = (i: 0 | 1) => (v: number) => {
          const q: Vec2 = [...(this.edit.moveFrom ?? c)] as Vec2;
          q[i] = v;
          this.edit.moveFrom = q;
          this.edit.moveTo = undefined;
          this.refreshGimbal();
          this.updatePanel();
        };
        row("Pivot X", num(c[0], "length", setC(0)));
        row("Pivot Y", num(c[1], "length", setC(1)));
      }
    } else {
      row("From", btn(this.edit.picking === "moveFrom" ? "Tap a point…" : at(this.edit.moveFrom) || "Tap a point", this.edit.picking === "moveFrom", () => this.pickMovePoint("moveFrom")));
      row("To", btn(this.edit.picking === "moveTo" ? "Tap a point…" : at(this.edit.moveTo) || "Tap a point", this.edit.picking === "moveTo", () => this.pickMovePoint(this.edit.moveFrom ? "moveTo" : "moveFrom")));
    }
    // (How far in all: what the handle has done and what is typed to go further - a number typed is where to, in all.)
    const tot = this.moveTotals();
    const keyed = (i: HTMLInputElement, k: "dx" | "dy" | "rot") => ((i.dataset.k = k), i);
    row("X distance", keyed(num(tot.dx, "length", (v) => (this.edit.dx = v - this.movedSoFar().d[0])), "dx"));
    row("Y distance", keyed(num(tot.dy, "length", (v) => (this.edit.dy = v - this.movedSoFar().d[1])), "dy"));
    row("Angle", keyed(num(tot.rot, "angle", (v) => (this.edit.moveRot = v - this.movedSoFar().ang)), "rot"));
    const copy = document.createElement("input");
    copy.type = "checkbox";
    copy.checked = this.edit.copy;
    copy.addEventListener("change", () => ((this.edit.copy = copy.checked), this.updatePanel()));
    row("Create copy", copy);
    const foot = el("div", "sk-move-foot");
    const ok = el("button", "sk-move-ok", "OK");
    ok.disabled = !sel;
    ok.addEventListener("click", () => this.applyTransform());
    const cancel = el("button", "sk-move-cancel", "Cancel");
    cancel.addEventListener("click", () => ((this.edit.dx = this.edit.dy = this.edit.moveRot = 0), (this.edit.moveFrom = this.edit.moveTo = undefined), (this.edit.picking = undefined), this.setKind("select")));
    foot.append(cancel, ok);
    d.append(foot);
    if (!this.moveDlg) {
      document.body.append(d);
      this.moveDlg = d;
      if (this.moveDlgAt) Object.assign(d.style, { left: `${this.moveDlgAt.x}px`, top: `${this.moveDlgAt.y}px`, right: "auto" });
    }
  }

  /** Move's Set pivot on (taps, the arrows and the boxes move the pivot) or off (Done: they move the curves again). */
  private setPivotEdit(on: boolean): void {
    this.pivotEdit = on;
    if (on) {
      this.pickMovePoint("moveFrom");
      this.setHint("Setting the pivot: tap a point (snaps in OSNAP), slide it by the gimbal's arrows, or type it. Then Done.");
    } else {
      this.edit.picking = undefined;
      this.snapEnts = null;
      this.setHint("The gimbal holds the curves by that point: drag it, or type the distances.");
      this.updatePanel();
    }
    this.refreshGimbal();
  }

  /** Move point to point: the next tap takes the point to move from (on the curves) or to (anywhere it snaps). */
  private pickMovePoint(which: "moveFrom" | "moveTo"): void {
    this.edit.picking = which;
    // Where it goes: the curves that move are no place to catch on.
    this.snapEnts = which === "moveTo" ? this.entities.filter((e) => !this.selected.has(e.id)) : null;
    this.setHint(which === "moveFrom" ? "Tap the point of the curves to move by - an end, a middle, a centre, a point of its edge (snaps in OSNAP)." : "Now tap where that point goes.");
    this.updatePanel();
  }

  private pickForEdit(p: ToolPointer): void {
    if (this.edit.picking === "moveFrom" || this.edit.picking === "moveTo") {
      const s = this.snap(p);
      if (!s) return;
      if (this.edit.picking === "moveFrom") {
        this.edit.moveFrom = s.uv;
        this.edit.moveTo = undefined;
        this.edit.dx = this.edit.dy = 0;
        // Setting the pivot (the gimbal goes there): it stays on till Done - tap again, or slide it by the arrows,
        // or type it. Otherwise (From point picked, in either mode): now where it goes.
        if (this.moveMode === "free" && this.moveDlg && this.pivotEdit) {
          this.setHint("Pivot set. Tap another point, slide it by the arrows, or type it; then Done.");
          this.updatePanel();
        } else this.pickMovePoint("moveTo");
      } else {
        const from = this.edit.moveFrom!;
        this.edit.moveTo = s.uv;
        this.edit.dx = s.uv[0] - from[0];
        this.edit.dy = s.uv[1] - from[1];
        this.edit.picking = undefined;
        this.snapEnts = null;
        this.setHint("Apply moves it there (Copy on: a copy). Or drag the gimbal: it holds that point.");
        this.updatePanel();
      }
      this.cursor = null;
      this.refreshPreview();
      this.refreshGimbal();
      return;
    }
    if (this.edit.picking === "refA" || this.edit.picking === "refB") {
      const s = this.snap(p);
      if (!s) return;
      if (this.edit.picking === "refA") {
        this.edit.refA = s.uv;
        this.edit.refB = undefined;
        // Nothing selected: the whole sketch scales.
        if (!this.selected.size) {
          this.selected = new Set(this.entities.map((e) => e.id));
          this.showSelection();
        }
        this.edit.picking = "refB";
        this.setHint("Tap the second point, then type how far apart they should be.");
      } else {
        if (this.edit.refA && Math.hypot(s.uv[0] - this.edit.refA[0], s.uv[1] - this.edit.refA[1]) < 1e-9) return this.app.ui.toast("Tap a point away from the first one");
        this.edit.refB = s.uv;
        this.edit.factor = 1;
        this.edit.picking = undefined;
        this.setHint("Type how far apart the two points should be, then Enter.");
      }
      this.updatePanel();
      this.refreshPreview();
      return;
    }
    if (this.edit.picking === "mirrorDraw") {
      const s = this.snap(p);
      if (!s) return;
      const from = this.edit.mirrorFrom;
      if (!from) {
        this.edit.mirrorFrom = s.uv;
        this.setHint("Now tap where the mirror line ends.");
        this.updatePanel();
        this.refreshPreview(p);
        return;
      }
      if (Math.hypot(s.uv[0] - from[0], s.uv[1] - from[1]) < 1e-9) return this.app.ui.toast("Tap a point away from the first one");
      this.edit.mirrorLine = [from, s.uv];
      this.edit.mirrorFrom = undefined;
      this.setHint("Apply mirrors what is picked over that line.");
    } else if (this.edit.picking === "pivot") {
      const s = this.snap(p);
      if (s) this.edit.pivot = s.uv;
    } else if (this.edit.picking === "mirror") {
      const c = this.curveAt(p);
      const e = c && this.entities.find((x) => x.id === c.id);
      if (e?.kind === "line") this.edit.mirrorLine = [e.a, e.b];
      else {
        const line = this.axisLineAt(p);
        if (!line) return this.app.ui.toast("Pick a straight line or an axis in the sketch plane");
        this.edit.mirrorLine = line;
      }
    }
    this.edit.picking = undefined;
    this.updatePanel();
    this.refreshPreview();
  }

  /** Copies/moved versions of the selection for the current transform tool. */
  private transformed(preview: boolean): SketchEntity[] {
    const sel = this.entities.filter((e) => this.selected.has(e.id));
    const pivot = this.edit.pivot ?? [0, 0];
    const deg = (this.edit.angle * Math.PI) / 180;
    const out: SketchEntity[] = [];
    switch (this.kind) {
      case "move": {
        const c = centroidOf(sel);
        const rot = (this.edit.moveRot * Math.PI) / 180;
        for (const e of sel) out.push(transformEntity(transformEntity(e, rotateXf(c, rot), !preview && this.edit.copy), translateXf(this.edit.dx, this.edit.dy)));
        break;
      }
      case "scale": {
        // By reference: about the point that stays put.
        const c = this.edit.refA && this.edit.refB ? this.edit.refA : centroidOf(sel);
        for (const e of sel) out.push(transformEntity(e, scaleXf(c, this.edit.factor), !preview && this.edit.copy));
        break;
      }
      case "patternLinear":
        for (let k = 1; k < this.edit.count; k++) for (const e of sel) out.push(transformEntity(e, translateXf(this.edit.dx * k, this.edit.dy * k), true));
        break;
      case "patternCircular": {
        const full = Math.abs(Math.abs(this.edit.patAngle) - 360) < 1e-6;
        const step = ((this.edit.patAngle * Math.PI) / 180) / (full ? this.edit.count : Math.max(1, this.edit.count - 1));
        for (let k = 1; k < this.edit.count; k++) for (const e of sel) out.push(transformEntity(e, rotateXf(pivot, step * k), true));
        break;
      }
      case "rotate":
        for (const e of sel) out.push(transformEntity(e, rotateXf(pivot, deg), !preview && this.edit.copy));
        break;
      case "mirror":
        if (this.edit.mirrorLine) for (const e of sel) out.push(transformEntity(e, mirrorXf(...this.edit.mirrorLine), !preview && this.edit.mirrorCopy));
        break;
    }
    return out;
  }

  /**
   * A pattern's copies, each tied to its original (in the order transformed()
   * makes them: every selected curve, once per step).
   */
  private patternLinks(results: SketchEntity[]): SketchConstraint[] {
    if (this.kind !== "patternLinear" && this.kind !== "patternCircular") return [];
    const sel = this.entities.filter((e) => this.selected.has(e.id));
    if (!sel.length) return [];
    const full = Math.abs(Math.abs(this.edit.patAngle) - 360) < 1e-6;
    const step = this.edit.patAngle / (full ? this.edit.count : Math.max(1, this.edit.count - 1));
    return results.map((e, i) => {
      const k = Math.floor(i / sel.length) + 1;
      const base = { id: uid(), type: "pattern" as const, curves: [sel[i % sel.length].id, e.id], ...(e.kind === "ellipse" ? { lean: true } : {}) };
      return this.kind === "patternLinear" ? { ...base, at: [this.edit.dx * k, this.edit.dy * k] as Vec2 } : { ...base, turn: true, at: this.edit.pivot ?? ([0, 0] as Vec2), value: step * k };
    });
  }

  /** The step being applied, as History will open it again: its tool, its values, what was picked (see SketchRedo). */
  private pendingRedo: { kind: string; values: Record<string, unknown>; src: string[] } | null = null;
  /** A step opened again from History: where its line was in the sketch's list (its new one goes there). */
  private reopenedAt: number | null = null;

  /**
   * A step of the sketch opened again from History - a move, a turn, a scale, a mirror, a pattern: what it did is
   * taken back, and its tool is on with the same curves picked and its values as they were, to change and apply.
   * False: not such a step, or something done since rests on it (then the sketch opens with its curves picked).
   */
  reopenStep(i: number): boolean {
    const sk = this.sketch;
    const s = sk?.log?.[i];
    const r = s?.redo;
    if (!sk || !r || !this.sketchId || !this.plane) return false;
    const mine = new Set([...r.made, ...r.was.map((e) => e.id)]);
    const have = new Set(this.entities.map((e) => e.id));
    const since = sk.log!.slice(i + 1).some((x) => (x.ids ?? []).some((id) => mine.has(id)) || (x.redo?.src ?? []).some((id) => mine.has(id)));
    if (since || !r.made.every((id) => have.has(id))) {
      this.app.ui.toast("Something done since rests on that step: its curves are picked instead");
      return false;
    }
    // As it was before the step.
    const made = new Set(r.made);
    const was = new Map(r.was.map((e) => [e.id, e]));
    const entities = this.entities.filter((e) => !made.has(e.id)).map((e) => was.get(e.id) ?? e);
    for (const e of r.was) if (!entities.some((x) => x.id === e.id)) entities.push(e);
    const added = new Set(r.consMade);
    const constraints = [...this.constraints.filter((c) => !added.has(c.id)), ...r.consWas.filter((c) => !this.constraints.some((x) => x.id === c.id))];
    const repeats = (sk.repeats ?? []).filter((x) => x.id !== r.repeat);
    const log = sk.log!.filter((_, k) => k !== i);
    const src = r.src.filter((id) => entities.some((e) => e.id === id));
    if (!src.length) return false;
    this.app.store.update(this.sketchId, { entities: refill(entities, sk.fills), constraints: constraints.length ? constraints : undefined, log, repeats: repeats.length ? repeats : undefined });
    this.stopDrawing();
    this.selected = new Set(src);
    this.selPts = [];
    this.setKind(r.kind as Kind);
    // (After the tool is on: starting it sets some of them afresh - a pattern's spacing, a turn's centre.)
    Object.assign(this.edit, r.values);
    this.reopenedAt = i;
    this.showSelection();
    this.updatePanel();
    this.refreshPreview();
    if (this.kind === "patternLinear") this.showPatternBox();
    this.app.ui.toast(`${s!.op} is open again: change it, then Apply. Undo puts it back as it was.`);
    return true;
  }

  private applyTransform(): void {
    if (!this.selected.size) return this.app.ui.toast("Select curves first");
    if (this.kind === "patternCircular" && !this.edit.pivot) return this.app.ui.toast("Tap the centre of the pattern first");
    if (this.kind === "mirror" && !this.edit.mirrorLine) return this.app.ui.toast("Pick the mirror line");
    const e0 = this.edit;
    this.pendingRedo = {
      kind: this.kind,
      values: structuredClone({ dx: e0.dx, dy: e0.dy, moveRot: e0.moveRot, angle: e0.angle, patAngle: e0.patAngle, count: e0.count, countExpr: e0.countExpr, factor: e0.factor, copy: e0.copy, mirrorCopy: e0.mirrorCopy, pivot: e0.pivot, mirrorLine: e0.mirrorLine, refA: e0.refA, refB: e0.refB }),
      src: [...this.selected],
    };
    try {
      this.applyTransformNow();
    } finally {
      this.pendingRedo = null;
    }
  }

  private applyTransformNow(): void {
    let results = this.transformed(false);
    // (Each curve picked and what was made of it, in that order: a copy takes its original's constraints.)
    const from = this.entities.filter((e) => this.selected.has(e.id));
    const made = results;
    // Mirroring across one of the shape's own edges: that edge maps onto itself - don't double it.
    const ml = this.edit.mirrorLine;
    if (this.kind === "mirror" && ml) {
      const d: Vec2 = [ml[1][0] - ml[0][0], ml[1][1] - ml[0][1]];
      const L = Math.hypot(...d) || 1;
      const onAxis = (q: Vec2) => Math.abs((q[0] - ml[0][0]) * d[1] - (q[1] - ml[0][1]) * d[0]) / L < 1e-7 * Math.max(1, L);
      results = results.filter((e) => !(e.kind === "line" && onAxis(e.a) && onAxis(e.b)));
    }
    const keepOriginals = this.kind === "patternLinear" || this.kind === "patternCircular" || ((this.kind === "mirror" ? this.edit.mirrorCopy : this.edit.copy));
    // A copy exactly on a curve already there (the same mirror tapped twice) is not added again.
    if (keepOriginals) {
      const sig = (e: SketchEntity) => JSON.stringify({ ...e, id: undefined, construction: undefined }, (_k, v) => (typeof v === "number" ? Math.round(v * 1e6) / 1e6 + 0 : v));
      const there = new Set(this.entities.map(sig));
      results = results.filter((e) => !there.has(sig(e)));
      if (!results.length) return this.app.ui.toast("Those copies are there already");
    }
    // A pattern whose count was typed with a variable: kept with the sketch, its copies made again whenever the
    // count comes to another number (asked for: a sketch pattern's count from a variable).
    if ((this.kind === "patternLinear" || this.kind === "patternCircular") && this.edit.countExpr) {
      const rep: SketchRepeat = {
        id: uid(),
        src: this.entities.filter((e) => this.selected.has(e.id)).map((e) => e.id),
        kind: this.kind === "patternLinear" ? "linear" : "circular",
        count: this.edit.count,
        countExpr: this.edit.countExpr,
        ...(this.kind === "patternLinear" ? { step: [this.edit.dx, this.edit.dy] as Vec2 } : { at: this.edit.pivot ?? ([0, 0] as Vec2), angle: this.edit.patAngle }),
      };
      const repeats = [...(this.sketch?.repeats ?? []), rep];
      const made = applyRepeats(this.entities, this.constraints, repeats, true);
      if (made) this.commit(made.entities, made.constraints, [], undefined, repeats);
      this.app.ui.toast(`This pattern follows ${rep.countExpr}: change it, and the copies change`);
      this.refreshPreview();
      return;
    }
    // A pattern's copies stay linked to their originals: change one, and the copies follow.
    // (Made for every copy, then those not added left out: a copy already there took its place in the order, and the
    // copies after it were tied to the wrong originals - the next drag pulled them onto each other.)
    const copyIds = new Set(results.map((e) => e.id));
    const links = this.patternLinks(made).filter((c) => copyIds.has(c.curves![1]));
    // So do mirrored copies: each stays its original's mirror image across the line it was flipped over.
    if (this.kind === "mirror" && keepOriginals && ml) {
      const sel = this.entities.filter((e) => this.selected.has(e.id));
      const all = this.transformed(false);
      const sig = (e: SketchEntity) => JSON.stringify({ ...e, id: undefined });
      const kept = new Map(results.map((e) => [sig(e), e.id]));
      all.forEach((e, i) => {
        const id = kept.get(sig(e));
        const src = sel[i];
        if (id && src && e.kind === src.kind && e.kind !== "spline" && e.kind !== "polyline") links.push({ id: uid(), type: "follow", curves: [src.id, id], how: { mirror: [[ml[0][0], ml[0][1]], [ml[1][0], ml[1][1]]] } });
      });
    }
    const base = keepOriginals ? this.entities : this.entities.filter((e) => !this.selected.has(e.id));
    // A copy that stands by itself - moved, turned or scaled with Copy on - keeps what held its curves together:
    // joined corners, level and upright lines, sizes. (A pattern's copies and a mirror's follow their originals.)
    if (keepOriginals && (this.kind === "move" || this.kind === "rotate" || this.kind === "scale") && made.length === from.length) {
      const kept = new Set(results);
      const ids = new Map<string, string>();
      from.forEach((e, i) => kept.has(made[i]) && ids.set(e.id, made[i].id));
      links.push(...copiedConstraints(this.constraints, ids, [...base, ...results], uid));
    }
    // Moved (not copied): ties between what moves and what stays let go, and
    // so do pins holding the moved curves in place (see letGoOfMoved).
    let cons = this.constraints;
    if (!keepOriginals) {
      cons = letGoOfMoved(cons, new Set(results.map((e) => e.id)));
      // Mirrored: a rectangle's or polygon's corners are named round the other way - what is tied to one stays on it.
      if (this.kind === "mirror" && ml) cons = cornersRenamed(cons, from, results, mirrorXf(...ml));
    }
    // Scaled: the sizes held by dimensions scale with it (angles stay, and an
    // ellipse's turn) - or the dimensions would pull the curves back to their old size.
    if (this.kind === "scale") {
      const k = this.edit.factor;
      const out = new Set(results.map((e) => e.id));
      const sel = this.entities.filter((e) => this.selected.has(e.id));
      const xf = scaleXf(this.edit.refA && this.edit.refB ? this.edit.refA : centroidOf(sel), k);
      const ids = (x: SketchConstraint) => [...(x.curves ?? []), ...(x.pts ?? []).map((q) => q.e)];
      // (Copies have new ids: the constraints stay with the originals.)
      if (!keepOriginals)
        cons = cons.map((x) => {
          const on = ids(x);
          if (!on.length || !on.every((i) => out.has(i))) return x;
          if ((x.type === "dim" && x.prop !== "angle" && x.prop !== "turn") || x.type === "distance") return { ...x, value: (x.value ?? 0) * k, expr: undefined };
          if (x.type === "fix" && x.at) return { ...x, at: xf(x.at) };
          return x;
        });
      // By reference: done with the points, and the factor they gave isn't kept for the next scale.
      if (this.edit.refA) this.edit.factor = 1;
      this.edit.refA = this.edit.refB = undefined;
      if (this.edit.picking === "refA" || this.edit.picking === "refB") this.edit.picking = undefined;
    }
    // Turned or mirrored where they are: a tie on the moved curves alone that held before and no longer does - a line
    // held level or upright, a line's or an ellipse's angle - is let go (an angle kept, at what it is now). (They were
    // kept, and the next solve turned the curves back: an outline turned 30 degrees came back square to the axes, and
    // another size.)
    if (!keepOriginals && this.kind !== "scale") {
      const moved = new Set(results.map((e) => e.id));
      const now = [...base, ...results];
      const tol = 1e-7 * Math.max(1, ...now.flatMap((e) => pointsOf(e).map((q) => Math.max(Math.abs(q.at[0]), Math.abs(q.at[1])))));
      const level: Record<"horizontal" | "vertical", string[]> = { horizontal: [], vertical: [] };
      cons = cons.flatMap((c): SketchConstraint[] => {
        const on = refsOf(c);
        if (!on.length || !on.every((id) => moved.has(id)) || constraintError(now, [c]) <= constraintError(this.entities, [c]) + tol) return [c];
        if ((c.type === "horizontal" || c.type === "vertical") && c.curves?.length === 1 && !c.pts?.length) level[c.type].push(c.curves[0]);
        const e = c.type === "dim" && c.prop && c.curves?.length === 1 ? now.find((x) => x.id === c.curves![0]) : undefined;
        const v = e ? sizeOfFn(e, c.prop!) : null;
        return v !== null ? [{ ...c, value: v, expr: undefined }] : [];
      });
      // Lines that were level and upright stay square to each other, turned (a rounded rectangle turned, then a size
      // of it changed, came out skewed: nothing kept its sides square any more).
      const [h, v] = [level.horizontal, level.vertical];
      for (const xs of [h, v]) for (const x of xs.slice(1)) cons = [...cons, { id: uid(), type: "parallel", curves: [xs[0], x] }];
      if (h.length && v.length) cons = [...cons, { id: uid(), type: "perpendicular", curves: [h[0], v[0]] }];
    }
    this.commit([...base, ...results], [...cons, ...links]);
    // Moved point to point: done with those two points (the next move takes new ones).
    if (this.kind === "move") {
      this.edit.moveFrom = this.edit.moveTo = undefined;
      this.edit.dx = this.edit.dy = 0;
      if (this.edit.picking === "moveFrom" || this.edit.picking === "moveTo") this.edit.picking = undefined;
      this.snapEnts = null;
      this.updatePanel();
    }
    if (this.kind === "scale") {
      this.refreshRefDim();
      this.updatePanel();
    }
    if (!keepOriginals) {
      this.selected = new Set(results.map((e) => e.id));
      this.showSelection();
    }
    // Mirrored as a copy: done with that shape - the next line tapped doesn't mirror it again, and the card says so.
    if (this.kind === "mirror" && keepOriginals) {
      this.clearSelection();
      this.edit.mirrorLine = undefined;
      this.updatePanel();
    }
    this.refreshPreview();
  }

  /** New curves the offset would add (one curve, or the whole chain in Chain mode). */
  /** Fill Pattern: a point in the shape tapped, and the fill being set there (a new one, or the shape's own). */
  private fillAt: Vec2 | null = null;
  /** Linear Pattern: the Total typed (first copy to last), kept while the count changes; 0, the spacing is. */
  private patTotal = 0;
  private fillId: string | null = null;

  /** The fill as its values are now, and the curves that makes (null: no closed shape there any more). */
  private fillNow(): { fill: SketchFill; curves: SketchEntity[]; tooMany?: boolean } | null {
    if (!this.fillAt || !this.fillId) return null;
    const fill: SketchFill = { id: this.fillId, at: this.fillAt, ...fillMemory };
    const got = fillCurves(this.entities, fill);
    return got ? { fill, ...got } : null;
  }

  /**
   * The pattern put in the sketch (or taken out of it). It stays the one being set - a size changed next is its -
   * and the tool stays on for the next shape. False: it could not be put in (said why).
   */
  private applyFill(remove = false): boolean {
    const now = this.fillNow();
    const others = (this.sketch?.fills ?? []).filter((f) => f.id !== this.fillId);
    if (!remove) {
      if (!now) return this.app.ui.toast("That shape is no longer closed"), false;
      if (now.tooMany) return this.app.ui.toast("That is too fine: thousands of curves. Make the spacing bigger."), false;
      if (!now.curves.length) return this.app.ui.toast("Nothing fits in the shape at these sizes. Make them smaller."), false;
    }
    this.opLabel = remove ? "Remove pattern" : "Fill Pattern";
    this.commit(this.entities, this.constraints, [], remove ? others : [...others, now!.fill]);
    if (remove) this.fillAt = this.fillId = null;
    this.updatePanel();
    this.refreshPreview();
    this.setHint(remove ? "Pattern removed. Tap inside a closed shape to fill it." : "Filled. Change its pattern or sizes here, or tap another shape. Exit the sketch to extrude the strips.");
    return true;
  }

  /** Its pattern or one of its sizes changed: the shape being set is filled again at once (nothing to apply). */
  private fillChanged(): void {
    if (this.fillAt && this.applyFill()) return;
    this.updatePanel();
    this.refreshPreview();
  }

  /** Fill Pattern: the closed shape under the pointer (lit: a tap fills it). */
  private fillHot: Region | null = null;
  /** The sketch's closed shapes - its own curves, fills' left out - for the curves as they are (asked on every move of the pointer). */
  private fillShapes: { of: SketchEntity[]; regions: Region[] } | null = null;
  private fillRegionAt(uv: Vec2): Region | null {
    if (this.fillShapes?.of !== this.entities) this.fillShapes = { of: this.entities, regions: arrangement(withoutFills(this.entities)).regions };
    return regionAt(this.fillShapes.regions, uv);
  }

  /** A closed shape lit: tinted, its outline drawn over. */
  private drawRegion(r: Region): void {
    const plane = this.plane!;
    const loops = [r.outer.poly, ...r.holes.map((h) => h.poly)];
    const flat = (lift: number) => loops.flat().map((q) => sketchToWorld(plane, q, lift));
    const faces = ShapeUtils.triangulateShape(r.outer.poly.map((q) => new Vector2(q[0], q[1])), r.holes.map((h) => h.poly.map((q) => new Vector2(q[0], q[1]))));
    const geo = new BufferGeometry().setFromPoints(flat(0.012));
    geo.setIndex(faces.flat());
    const tint = new Mesh(geo, new MeshBasicMaterial({ color: 0x7fb2ff, transparent: true, opacity: 0.3, depthTest: false, side: DoubleSide }));
    tint.renderOrder = 8;
    this.addOverlay(tint);
    for (const loop of loops) {
      const line = new Line(new BufferGeometry().setFromPoints([...loop, loop[0]].map((q) => sketchToWorld(plane, q, 0.02))), new LineBasicMaterial({ color: 0x7fb2ff, depthTest: false }));
      line.renderOrder = 9;
      this.addOverlay(line);
    }
  }

  private offsetResult(): SketchEntity[] {
    const id = this.edit.offsetOf;
    // (Offsets of the face's edges are joined as this sketch's version builds them: two curved edges' offsets cut where
    // they cross from version 4 on, joined halfway before. The picture showed the new way on an older sketch.)
    const cross = genOf(this.sketch) >= 4;
    // (Of the face's own outline: Edge is just the edge tapped, Chain the whole loop it is part of.)
    if (id?.startsWith("bnd-") && this.edit.offsetAt) {
      const also = this.offsetExtras().map((m) => m.at);
      return outlineOffsetCurves(this.outline, [{ id: "new", distance: memory.offset, at: this.edit.offsetAt, ...(memory.offsetMode === "edge" ? { single: true, ...(also.length ? { also, ownWay: true } : {}) } : {}) }], cross);
    }
    // (Of an offset of the face's edge: that edge offset again, this much further than the first.)
    if (id?.startsWith("lnk-") && this.edit.offsetLink) {
      const first = this.edit.offsetLink;
      return outlineOffsetCurves(this.outline, [{ ...first, id: "new", distance: first.distance + memory.offset }], cross);
    }
    const src = this.entities.find((e) => e.id === id);
    if (!id || !src) return [];
    // (From a body's edge: the guide it is made from is dashed, the offset is a curve like any other.)
    const real = (es: SketchEntity[]) => (this.edit.offsetEdge ? es.map((e) => ({ ...e, construction: this.construction || undefined })) : es);
    if (memory.offsetMode === "chain" && (src.kind === "line" || src.kind === "arc" || (src.kind === "spline" && !src.closed) || (src.kind === "ellipse" && src.sweep !== undefined))) {
      // (A chain is walked along the sketch's own curves, not its dashed ones: the guides of this edge count as its own here.)
      const guides = new Set(this.edit.offsetEdge ? (this.edit.offsetGuides ?? []) : []);
      const pool = guides.size ? this.entities.map((e) => (guides.has(e.id) ? { ...e, construction: undefined } : e)) : this.entities;
      const all = offsetChain(pool, id, memory.offset);
      if (all) return real(all.slice(pool.length));
    }
    // Edge, with more edges tapped: all of them at this distance - those that join end to end as one run, their
    // corners kept (not the whole outline, as Chain takes).
    const more = this.offsetExtras().map((m) => this.entities.find((e) => e.id === m.id)).filter((e): e is SketchEntity => !!e);
    if (more.length) {
      const made = offsetSeveral([src, ...more], memory.offset);
      // (Dashed ones only: what is made of them is dashed too.)
      return [src, ...more].every((e) => e.construction) ? made.map((e) => ({ ...e, construction: true })) : made;
    }
    const o = offsetEntity(src, memory.offset);
    return o ? real([o]) : [];
  }

  /** Offset Edge, Edge: the edges tapped after the first, while an offset of a curve of the sketch or of the face's outline is set up. */
  private offsetExtras(): { id: string; at: Vec2; edge?: { body: string; edge: number } | null }[] {
    const of = this.edit.offsetOf;
    return this.kind === "offset" && memory.offsetMode === "edge" && of && !of.startsWith("lnk-") && !this.edit.offsetEdge ? (this.edit.offsetMore ?? []) : [];
  }

  /** ... and all of them that are curves of the sketch, the first too, once there is more than one (shown picked). */
  private offsetPicked(): string[] {
    const more = this.offsetExtras();
    const of = this.edit.offsetOf;
    return more.length && of && !of.startsWith("bnd-") ? [of, ...more.map((m) => m.id)] : [];
  }

  /**
   * Offset Edge, Edge, with an offset set up and another edge tapped: that edge goes with it (tapped again, it is
   * let go) - several edges at one distance, where Chain takes the whole outline. True: the tap was that.
   */
  private addOffsetEdge(p: ToolPointer): boolean {
    const seed = this.edit.offsetOf;
    if (this.kind !== "offset" || memory.offsetMode !== "edge" || !seed || seed.startsWith("lnk-") || this.edit.offsetEdge) return false;
    const outline = seed.startsWith("bnd-");
    const c = this.curveAt(p);
    const own = !!c && !c.id.startsWith("bnd-") && !c.id.startsWith("lnk-");
    let hit: { id: string; at: Vec2; edge?: { body: string; edge: number } | null };
    if (outline) {
      // (Of the face's own outline: another of its edges - not a curve drawn on the face.)
      const o = own ? null : this.outlineAt(p);
      if (!o) return false;
      const under = this.app.view.pick(p.x, p.y, { profiles: false, planes: false, axes: false, curves: false, edgeTolPx: p.tol });
      hit = { id: o.e.id, at: o.uv, edge: under?.kind === "edge" ? { body: under.body, edge: under.edge } : null };
    } else {
      if (!c || !own) return false;
      hit = { id: c.id, at: c.uv };
    }
    const more = this.offsetExtras();
    if (hit.id === seed) {
      // The first one tapped again: let go, and the next of them is the first. (Alone: as ever - it starts over.)
      if (!more.length) return false;
      const [next, ...rest] = more;
      this.edit.offsetOf = next.id;
      if (outline) ((this.edit.offsetAt = next.at), (this.outlineEdge = next.edge ?? null));
      else this.edit.offsetGrip = next.at;
      this.edit.offsetMore = rest;
      this.dropOffsetGrip();
    } else this.edit.offsetMore = more.some((m) => m.id === hit.id) ? more.filter((m) => m.id !== hit.id) : [...more, hit];
    this.lightEdges(outline ? this.outlineEdge : null);
    this.showSelection();
    this.updatePanel();
    this.refreshPreview();
    const n = this.offsetExtras().length + 1;
    this.setHint(n > 1 ? `${n} edges, offset together. Tap another to add it, one of them again to let it go; then the tick.` : "Set the distance (Flip for the other side). Tap more edges to offset them with it; then the tick.");
    return true;
  }

  /**
   * The offset's handle: a double arrow on the new curve, across from where
   * the curve it is made from was tapped, and the distance in a box beside it.
   * Dragged, it sets how far the offset goes - through the curve to the other
   * side too; the box takes a typed distance (Enter applies the offset).
   */
  private offsetGrip: { arrows: [Handle, Handle]; box: DimWidget; from: Vec2; n: Vec2; dragging: boolean } | null = null;

  private dropOffsetGrip(): void {
    const g = this.offsetGrip;
    if (!g) return;
    g.arrows.forEach((h) => h.dispose());
    g.box.dispose();
    this.offsetGrip = null;
  }

  /** The curve an offset is being made from (of the sketch, or the face's outline). */
  private offsetSource(): SketchEntity | undefined {
    const id = this.edit.offsetOf;
    return id ? (id.startsWith("bnd-") ? this.outline.find((e) => e.id === id) : id.startsWith("lnk-") ? this.boundary.find((e) => e.id === id) : this.entities.find((e) => e.id === id)) : undefined;
  }

  /** Put the handle where the offset is now (made when an offset starts, gone when it ends). */
  private placeOffsetGrip(): void {
    const src = this.kind === "offset" && this.phase === "draw" && this.plane ? this.offsetSource() : undefined;
    const made = src ? this.offsetResult() : [];
    if (!src || !this.plane || !made.length) return this.dropOffsetGrip();
    const plane = this.plane;
    let g = this.offsetGrip;
    if (!g || !g.dragging) {
      // Across from where it was tapped: the nearest point of the curve, and the way square to it there.
      const tapped = this.edit.offsetGrip ?? this.edit.offsetAt;
      let best: { pt: Vec2; n: Vec2; d: number } | null = null;
      for (const pr of entityPrims(src)) {
        const c = closestOnPrim(pr, tapped ?? evalPrim(pr, 0.5));
        if (best && c.d >= best.d) continue;
        const a = evalPrim(pr, Math.max(0, c.t - 1e-3));
        const b = evalPrim(pr, Math.min(1, c.t + 1e-3));
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        best = { pt: c.pt, n: [-(b[1] - a[1]) / L, (b[0] - a[0]) / L], d: c.d };
      }
      if (!best) return this.dropOffsetGrip();
      if (!g) {
        const box = new DimWidget(this.app.view, {
          numberOnly: true,
          value: Math.abs(memory.offset),
          boxAt: "beyond",
          boxGap: 34,
          onInput: (v) => v > 0 && ((memory.offset = (memory.offset < 0 ? -1 : 1) * v), this.refreshPreview(), this.updatePanel()),
          onCommit: () => this.applyOffset(),
        });
        g = this.offsetGrip = { arrows: [new Handle(this.app.view, "arrow", 34), new Handle(this.app.view, "arrow", 34)], box, from: best.pt, n: best.n, dragging: false };
      }
      g.from = best.pt;
      g.n = best.n;
    }
    // Where the new curve is, square across from there (which side, and how far).
    let far = 0;
    let gap = Infinity;
    for (const e of made)
      for (const pr of entityPrims(e)) {
        const c = closestOnPrim(pr, g.from);
        if (c.d < gap) (gap = c.d), (far = (c.pt[0] - g.from[0]) * g.n[0] + (c.pt[1] - g.from[1]) * g.n[1]);
      }
    const side = far < 0 ? -1 : 1;
    const at: Vec2 = [g.from[0] + g.n[0] * far, g.from[1] + g.n[1] * far];
    const w = (uv: Vec2) => sketchToWorld(plane, uv).toArray() as Vec3;
    const o = w([0, 0]);
    const tip = w([g.n[0] * side, g.n[1] * side]);
    const dir: Vec3 = [tip[0] - o[0], tip[1] - o[1], tip[2] - o[2]];
    g.arrows[0].set(w(at), dir);
    g.arrows[1].set(w(at), [-dir[0], -dir[1], -dir[2]]);
    g.box.set(w(g.from), w(at));
    // (Not while it is being typed into: the box is the one saying the distance then.)
    if (!document.activeElement?.closest?.(".dim-widget")) g.box.setValue(Math.abs(memory.offset));
  }

  /** The handle dragged: the offset goes to where the pointer is, square across from the curve - either side of it. */
  private dragOffset(p: ToolPointer): void {
    const g = this.offsetGrip;
    const uv = this.uvAt(p);
    if (!g || !uv) return;
    const want = (uv[0] - g.from[0]) * g.n[0] + (uv[1] - g.from[1]) * g.n[1];
    const d = Math.abs(want);
    if (d < 1e-6) return;
    const target: Vec2 = [g.from[0] + g.n[0] * want, g.from[1] + g.n[1] * want];
    // (Which sign of the distance is that side depends on the curve and on Edge or Chain: the one that lands nearer is it.)
    let best: { v: number; miss: number } | null = null;
    for (const v of [d, -d]) {
      memory.offset = v;
      let miss = Infinity;
      for (const e of this.offsetResult()) for (const pr of entityPrims(e)) miss = Math.min(miss, closestOnPrim(pr, target).d);
      if (!best || miss < best.miss) best = { v, miss };
    }
    memory.offset = roundSig(best!.v);
    g.box.setValue(Math.abs(memory.offset));
    this.refreshPreview();
  }

  /**
   * An offset of the face's own outline that starts inside the face (a lip, a
   * pocket's edge), as a distance with its sign: the whole loop goes inward
   * with a minus; one edge alone goes to its left, so the side the middle of
   * the face is on is found.
   */
  private inward(d: number): number {
    const e = this.outline.find((x) => x.id === this.edit.offsetOf);
    if (memory.offsetMode === "chain" || !e) return -d;
    const ends = this.outline.flatMap((x) => (x.kind === "line" || x.kind === "arc" ? [x.a, x.b] : x.kind === "spline" ? [x.points[0], x.points[x.points.length - 1]] : x.kind === "ellipse" && x.sweep !== undefined ? pointsOf(x).filter((q) => q.p !== "c").map((q) => q.at) : x.kind === "circle" || x.kind === "ellipse" ? [x.center] : []));
    if (!ends.length) return -d;
    const mid: Vec2 = [ends.reduce((s, p) => s + p[0], 0) / ends.length, ends.reduce((s, p) => s + p[1], 0) / ends.length];
    const far = (sign: number) => {
      const o = offsetEntity(e, sign * d);
      if (!o) return Infinity;
      return distanceTo(o, mid);
    };
    return far(1) <= far(-1) ? d : -d;
  }

  /**
   * Offset Edge on an edge of a body: the edge's curve is brought into the
   * sketch as a dashed guide (it follows the edge when the body changes, where
   * the edge is there before the sketch) and that guide is what is offset.
   * Chain: every edge of the flat face the edge is on that faces the sketch,
   * so the whole outline goes together.
   */
  /** The edges an offset from this body edge takes: the edge itself, or with Chain every edge of the flat face it is on that faces the sketch. */
  private edgesFor(hit: { body: string; edge: number }): number[] {
    const b = this.app.view.body(hit.body);
    if (!b || !this.plane || memory.offsetMode !== "chain") return [hit.edge];
    const n = this.plane.normal;
    const facing = (i: number) => Math.abs(b.faces[i].normal[0] * n[0] + b.faces[i].normal[1] * n[1] + b.faces[i].normal[2] * n[2]);
    const on = b.faces.map((_, i) => i).filter((i) => b.faces[i].plane && edgesOfFace(this.app, hit.body, i).includes(hit.edge));
    const best = on.sort((x, y) => facing(y) - facing(x))[0];
    return best !== undefined && facing(best) > 0.5 ? edgesOfFace(this.app, hit.body, best) : [hit.edge];
  }

  /** The face's own edge tapped for an offset (to light it, and its whole outline with Chain). */
  private outlineEdge: { body: string; edge: number } | null = null;
  /** The body edges an offset is being made from, lit while it is set up (what was tapped - a finger has no pointer to hover with). */
  private offsetLit: Sel[] = [];
  private lightEdges(hit: { body: string; edge: number } | null): void {
    const more = hit || this.offsetExtras().length ? this.offsetExtras().flatMap((m) => (m.edge ? [{ kind: "edge" as const, body: m.edge.body, edge: m.edge.edge }] : [])) : [];
    if (!hit && !more.length && !this.offsetLit.length) return;
    this.offsetLit = [...(hit ? this.edgesFor(hit).map((edge) => ({ kind: "edge" as const, body: hit.body, edge })) : []), ...more];
    this.showSelection();
  }

  private offsetFromEdge(hit: { body: string; edge: number }, at?: Vec2): void {
    const b = this.app.view.body(hit.body);
    if (!b || !this.plane) return;
    const edges = this.edgesFor(hit);
    const order = this.app.store.features.map((f) => f.id);
    const here = this.sketchId ? order.indexOf(this.sketchId) : order.length;
    const before = (step: string) => order.indexOf(step) >= 0 && order.indexOf(step) < here;
    const ends = (e: SketchEntity): Vec2[] => (e.kind === "line" || e.kind === "arc" ? [e.a, e.b] : e.kind === "spline" ? [e.points[0], e.points[e.points.length - 1]] : e.kind === "ellipse" && e.sweep !== undefined ? pointsOf(e).filter((q) => q.p !== "c").map((q) => q.at) : e.kind === "circle" || e.kind === "ellipse" ? [e.center] : []);
    const near = (p: Vec2, q: Vec2) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6;
    const added: SketchEntity[] = [];
    const links: EdgeLink[] = [];
    const guides: string[] = [];
    let seed: string | undefined;
    for (const edge of edges) {
      const g = b.edgeGroups.find((x) => x.edge === edge);
      if (!g) continue;
      const pts: Vec3[] = [];
      for (let i = g.start; i < g.start + g.count; i++) if ((i - g.start) % 2 === 0 || i === g.start + g.count - 1) pts.push([b.edgePositions[i * 3], b.edgePositions[i * 3 + 1], b.edgePositions[i * 3 + 2]]);
      const ref = edgeRefOf(this.app, { body: hit.body, edge });
      const free = !ref?.steps?.length || !ref.steps.every(before) || !(b.edges[edge].was ?? []).every(before);
      const e = projectPolyline(pts, this.plane, b.edges[edge].type, free);
      // (Seen end on from here - a point: nothing to offset.)
      if (!e) continue;
      // Already in the sketch (projected before, or tapped a moment ago): that curve is the guide.
      const mine = ends(e);
      const had = [...this.entities, ...added].find((x) => x.kind === e.kind && ends(x).length === mine.length && (mine.every((p, k) => near(p, ends(x)[k])) || mine.every((p, k) => near(p, ends(x)[mine.length - 1 - k]))));
      const id = had?.id ?? (free ? uid() : `${LINKED}${uid()}`);
      if (!had) {
        added.push({ ...e, id, construction: true });
        if (!free && ref) links.push({ id, edge: ref });
      }
      guides.push(id);
      if (edge === hit.edge) seed = id;
    }
    if (!seed) return this.app.ui.toast("That edge is seen end on from this sketch: nothing to offset");
    if (added.length) this.commit([...this.entities, ...added], this.constraints, links);
    const src = this.entities.find((e) => e.id === seed);
    if (!src) return;
    this.edit.offsetEdge = hit;
    this.edit.offsetGuides = guides;
    this.edit.offsetMore = undefined;
    this.edit.offsetAt = at;
    this.edit.offsetOf = seed;
    // (A whole outline starts inside it - a lip, a pocket's edge - as the face's own outline does; one edge keeps the side it went last.)
    memory.offset = (memory.offsetMode === "chain" && guides.length > 1 ? -1 : memory.offset < 0 ? -1 : 1) * Math.abs(defaultOffset(src));
    this.updatePanel();
    this.refreshPreview();
    this.lightEdges(hit);
    this.setHint("Set the distance (Flip: the other side), then Apply. The dashed line is the body's edge.");
  }

  private applyOffset(): void {
    const made = this.offsetResult();
    if (!made.length) return this.app.ui.toast("That offset would collapse the curve");
    // Of an offset of the face's edge: one more offset of that edge, kept as a link to it like the first.
    if (this.edit.offsetOf?.startsWith("lnk-") && this.edit.offsetLink && this.sketchId) {
      const first = this.edit.offsetLink;
      const link: OutlineOffset = { id: uid(), distance: first.distance + memory.offset, at: first.at, ...(first.single ? { single: true } : {}) };
      const sid = this.sketchId;
      this.app.store.commit((d) => {
        const f = d.features.find((x) => x.id === sid);
        if (f?.type === "sketch") f.outlineOffsets = [...(f.outlineOffsets ?? []), link];
      });
      this.app.ui.toast("Offset again: it follows the face too");
      this.edit.offsetOf = this.edit.offsetAt = this.edit.offsetEdge = this.edit.offsetLink = undefined;
      return this.resetDrawing();
    }
    // Of the face's outline: kept as a link to it, not as curves of their own.
    if (this.edit.offsetOf?.startsWith("bnd-") && this.edit.offsetAt) {
      const also = this.offsetExtras().map((m) => m.at);
      const link = { id: uid(), distance: memory.offset, at: this.edit.offsetAt, ...(memory.offsetMode === "edge" ? { single: true, ...(also.length ? { also, ownWay: true } : {}) } : {}) };
      // (Nothing drawn on it yet: the sketch is made with the offset in it - one step.)
      if (!this.sketchId) {
        const f: SketchFeature = { ...(this.pending ?? this.app.store.newIdentity("sketch")), type: "sketch", plane: this.plane!, attachedTo: this.attachedTo, onPlane: this.onPlane, entities: [], constraints: [], outlineOffsets: [link] };
        this.app.store.add(f);
        this.sketchId = f.id;
      } else {
        const sid = this.sketchId;
        this.app.store.commit((d) => {
          const f = d.features.find((x) => x.id === sid);
          if (f?.type === "sketch") f.outlineOffsets = [...(f.outlineOffsets ?? []), link];
        });
      }

      this.app.ui.toast("Offset of the face's edge: it follows the face when the face changes size");
      this.edit.offsetOf = this.edit.offsetAt = this.edit.offsetEdge = undefined;
      return this.resetDrawing();
    }

    // Chain pieces stay joined to each other.
    const cs: SketchConstraint[] = [];
    // An offset follows what it was made from: the original given another size or place (a dimension typed, a
    // variable, a step changed in History), the offset is its offset still. One curve: wholly its offset. An
    // outline's pieces: each on its original's offset, trimmed to its neighbours as they were made.
    {
      const d = memory.offset;
      const srcId = this.edit.offsetOf;
      const src = this.entities.find((e) => e.id === srcId);
      const linkable = (e: SketchEntity) => e.kind === "line" || e.kind === "arc" || e.kind === "circle" || e.kind === "rect" || e.kind === "polygon" || e.kind === "ellipse";
      // (An ellipse's offset is a spline: no ellipse is the same distance from another all round. It follows it too.)
      if (made.length === 1 && src && linkable(src) && (made[0].kind === src.kind || src.kind === "ellipse") && JSON.stringify({ ...offsetEntity(src, d), id: "" }) === JSON.stringify({ ...made[0], id: "", construction: src.construction })) {
        cs.push({ id: uid(), type: "follow", curves: [src.id, made[0].id], how: { offset: d } });
      } else {
        const tol = 1e-6 * Math.max(1, Math.abs(d));
        const mid = (e: SketchEntity): Vec2 | null => (e.kind === "line" ? [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2] : e.kind === "arc" ? e.m : null);
        const pool = this.entities.filter((e) => e.kind === "line" || e.kind === "arc");
        for (const piece of made) {
          const m = mid(piece);
          if (!m) continue;
          let found: { id: string; d: number } | null = null;
          for (const s of pool) {
            if (s.kind !== piece.kind) continue;
            for (const sign of [1, -1]) {
              const want = offsetEntity(s, sign * Math.abs(d));
              if (!want) continue;
              const on =
                want.kind === "line" && piece.kind === "line"
                  ? Math.abs(closestOnPrim(entityPrims({ ...want, a: [2 * want.a[0] - want.b[0], 2 * want.a[1] - want.b[1]], b: [2 * want.b[0] - want.a[0], 2 * want.b[1] - want.a[1]] })[0], m).d) < tol && Math.abs((piece.b[0] - piece.a[0]) * (want.b[1] - want.a[1]) - (piece.b[1] - piece.a[1]) * (want.b[0] - want.a[0])) < tol * Math.max(1, Math.hypot(want.b[0] - want.a[0], want.b[1] - want.a[1]) * Math.hypot(piece.b[0] - piece.a[0], piece.b[1] - piece.a[1]))
                  : want.kind === "arc" && piece.kind === "arc"
                    ? (() => {
                        const [w, q] = [arcFrom3(want.a, want.m, want.b), arcFrom3(piece.a, piece.m, piece.b)];
                        return !!w && !!q && Math.hypot(w.c[0] - q.c[0], w.c[1] - q.c[1]) < tol && Math.abs(w.r - q.r) < tol;
                      })()
                    : false;
              if (on) found = { id: s.id, d: sign * Math.abs(d) };
              if (found) break;
            }
            if (found) break;
          }
          if (found) cs.push({ id: uid(), type: "follow", curves: [found.id, piece.id], how: { offset: found.d, loose: true } });
        }
      }
    }
    // (A spline among them - a spline's offset, or that of part of an ellipse - is joined by its end points too: it
    // was left loose, and the outline came apart there at the first drag.)
    const tip = (e: SketchEntity, last: boolean): { p: string; at: Vec2 } | null => {
      if (e.kind === "line" || e.kind === "arc") return { p: last ? "b" : "a", at: last ? e.b : e.a };
      const ends = splineEnds(e);
      if (!ends || e.kind !== "spline") return null;
      const k = last ? e.points.length - 1 : 0;
      // (Only where the curve does end on its end point.)
      return Math.hypot(e.points[k][0] - ends[last ? 1 : 0][0], e.points[k][1] - ends[last ? 1 : 0][1]) < 1e-9 ? { p: `k${k}`, at: e.points[k] } : null;
    };
    for (let i = 0; i < made.length; i++) {
      const [a, b] = [made[i], made[(i + 1) % made.length]];
      const [ta, tb] = [tip(a, true), tip(b, false)];
      if (made.length > 1 && a !== b && ta && tb && Math.hypot(ta.at[0] - tb.at[0], ta.at[1] - tb.at[1]) < 1e-9) cs.push({ id: uid(), type: "coincident", pts: [{ e: a.id, p: ta.p }, { e: b.id, p: tb.p }] });
    }
    this.commitAdd(made, cs);
    this.edit.offsetOf = this.edit.offsetEdge = undefined;
    this.resetDrawing();
  }

  /**
   * Fillet / Chamfer: tap the two lines (they needn't touch; the halves tapped
   * are kept) or two sides of a rectangle / polygon. The rounded corner
   * appears at a tenth of the first line's length; type its size, Enter.
   */
  private tapFillet(p: ToolPointer): void {
    // A tap while the last one's radius is showing keeps it - and, on another
    // corner, rounds that one too (four corners took eight taps).
    const kept = !!this.filletEdit;
    if (kept) this.finishFillet();
    const base = this.entities;
    // Two lines are asked for (not the point they share): a finger on a corner
    // can't tell which corner, a line it can. The first one's length sets the
    // starting size: a tenth of it.
    const firstLen = (id: string, at: Vec2) => {
      const e = base.find((x) => x.id === id);
      const side = e && sideNear(e, at);
      return side ? Math.hypot(side.b[0] - side.a[0], side.b[1] - side.a[1]) : 0;
    };
    if (!this.edit.filletFrom) {
      // A corner tapped (where two lines meet, a rectangle's or polygon's
      // corner): rounded at once, a tenth of its shorter side.
      const corner = this.cornerAt(p);
      if (corner) {
        const tol = this.app.view.cam.worldPerPixel(this.app.view.height) * 0.5 + 1e-6;
        const make = (r: number) => (memory.corner === "chamfer" ? chamferCorner(base, corner.at, r, tol) : memory.corner === "dogbone" ? dogboneCorner(base, corner.at, r, tol) : filletCorner(base, corner.at, r, tol));
        // (A radius typed in the box: every corner tapped after takes it. Each took a tenth of its own side, the radius
        // typed before the first corner was dropped without a word.)
        // (A dog-bone: the cutter's radius kept from the last one, it is the bit in the machine - not a tenth of a side.)
        const r0 = this.filletTyped || memory.corner === "dogbone" ? memory.fillet : corner.side > 0 ? roundSig(corner.side * 0.1) : memory.fillet;
        if ((this.filletTyped || memory.corner === "dogbone") && !make(r0)) return this.app.ui.toast(memory.corner === "chamfer" ? "That corner's sides are too short for this distance" : "That corner's sides are too short for this radius");
        if (make(r0)) {
          memory.fillet = r0;
          this.updatePanel();
          return this.startFillet(make);
        }
      }
      const c = this.curveAt(p);
      // (Empty space after a fillet: it's kept, that's all.)
      if (!c) return kept ? undefined : this.tapEmpty();
      if (!sideNear(base.find((x) => x.id === c.id), c.uv)) return this.app.ui.toast("Pick a line (or a side of a rectangle / polygon)");
      this.edit.filletFrom = { id: c.id, at: c.uv };
      const L = firstLen(c.id, c.uv);
      if (L > 0 && !this.filletTyped) memory.fillet = roundSig(L * 0.1);
      this.updatePanel();
      this.app.setSelection([{ kind: "curve", sketch: this.sketchId ?? "", entity: c.id }]);
      return this.setHint("Now tap the other line.");
    }
    const first = this.edit.filletFrom;
    const c = this.curveAt(p);
    if (!c) return this.tapEmpty();
    this.edit.filletFrom = undefined;
    this.clearPreviewJoin();
    this.app.setSelection([]);
    // Two sides of one rectangle / polygon: the corner between them.
    if (c.id === first.id) {
      const e = base.find((x) => x.id === c.id);
      const s1 = e && sideNear(e, first.at);
      const s2 = e && sideNear(e, c.uv);
      const corner = s1 && s2 && [s1.a, s1.b].find((q) => samePt(q, s2.a) || samePt(q, s2.b));
      if (!corner || (s1 && s2 && samePt(s1.a, s2.a) && samePt(s1.b, s2.b))) return this.app.ui.toast("Tap two sides that meet at a corner");
      const tol = this.app.view.cam.worldPerPixel(this.app.view.height) * 0.5 + 1e-6;
      return this.startFillet((r) => (memory.corner === "chamfer" ? chamferCorner(base, corner, r, tol) : memory.corner === "dogbone" ? dogboneCorner(base, corner, r, tol) : filletCorner(base, corner, r, tol)));
    }
    // Two lines: the ends that meet are the ones nearest where they cross
    // (not the halves tapped - any spot on a line picks it).
    const l1 = base.find((x) => x.id === first.id);
    const l2 = base.find((x) => x.id === c.id);
    let at1 = first.at;
    let at2 = c.uv;
    if (l1?.kind === "line" && l2?.kind === "line") {
      const x = lineMeet(l1, l2);
      if (x) {
        const near = (l: typeof l1): Vec2 => (Math.hypot(l.a[0] - x[0], l.a[1] - x[1]) <= Math.hypot(l.b[0] - x[0], l.b[1] - x[1]) ? l.a : l.b);
        // Just inside the line from that end, so it reads as "that end".
        const inside = (l: typeof l1): Vec2 => {
          const e = near(l);
          const o = e === l.a ? l.b : l.a;
          return [e[0] + (o[0] - e[0]) * 0.01, e[1] + (o[1] - e[1]) * 0.01];
        };
        at1 = inside(l1);
        at2 = inside(l2);
      }
    }
    this.startFillet((r) => (memory.corner === "chamfer" ? chamferEnds(base, { id: first.id, at: at1 }, { id: c.id, at: at2 }, r) : memory.corner === "dogbone" ? dogboneEnds(base, { id: first.id, at: at1 }, { id: c.id, at: at2 }, r) : filletEnds(base, { id: first.id, at: at1 }, { id: c.id, at: at2 }, r)));
  }

  /**
   * The corner under the pointer (within a finger's reach): an end two lines
   * share, or a corner of a rectangle / polygon / outline - and the length of
   * its shorter side there.
   */
  private cornerAt(p: ToolPointer): { at: Vec2; side: number } | null {
    if (!this.plane) return null;
    const w = this.app.view.rayToPlane(p.x, p.y, this.plane);
    if (!w) return null;
    const uv = toPlane(this.plane, w);
    let reach = this.app.view.cam.worldPerPixel(this.app.view.height) * Math.max(8, p.tol);
    let best: Vec2 | null = null;
    const polys = this.entities.filter((e) => e.kind === "line" || e.kind === "rect" || e.kind === "polygon" || e.kind === "polyline").flatMap((e) => entityPolylines(e));
    for (const poly of polys)
      for (const q of poly) {
        const d = Math.hypot(q[0] - uv[0], q[1] - uv[1]);
        if (d < reach) ((reach = d), (best = q));
      }
    if (!best) return null;
    const at: Vec2 = best;
    const near = (q: Vec2) => Math.hypot(q[0] - at[0], q[1] - at[1]) < 1e-7;
    let side = Infinity;
    let sides = 0;
    for (const poly of polys)
      for (let i = 0; i + 1 < poly.length; i++)
        if (near(poly[i]) || near(poly[i + 1])) {
          side = Math.min(side, Math.hypot(poly[i + 1][0] - poly[i][0], poly[i + 1][1] - poly[i][1]));
          sides++;
        }
    // A free end of one line is no corner.
    return sides >= 2 ? { at, side: Number.isFinite(side) ? side : 0 } : null;
  }

  /** A radius (or bevel distance) typed in the box since the tool was picked: the corners tapped take it. */
  private filletTyped = false;
  private filletEdit: { make: (r: number) => SketchEntity[] | null; widget: DimWidget; base: SketchEntity[]; baseIds: Set<string> } | null = null;

  /** Show the fillet with the last radius and a focused radius box to type into. */
  private startFillet(make: (r: number) => SketchEntity[] | null): void {
    if (!make(memory.fillet)) return this.app.ui.toast(memory.corner === "chamfer" ? "Can't chamfer these (distance too big, parallel, or not two lines)" : memory.corner === "dogbone" ? "Can't dog-bone these (the cutter too big for the lines, parallel, or not two lines)" : "Can't fillet these (radius too big, parallel, or not curves meeting at a corner)");
    const widget = new DimWidget(this.app.view, {
      numberOnly: true,
      value: memory.fillet,
      boxAt: "beyond",
      focus: true,
      onInput: (v) => v > 0 && this.applyFillet(v),
      onCommit: () => this.finishFillet(),
    });
    this.filletEdit = { make, widget, base: this.entities, baseIds: new Set(this.entities.map((e) => e.id)) };
    this.applyFillet(memory.fillet);
    this.setHint(memory.corner === "chamfer" ? "Type how far back to cut each line, then Enter (or tap anywhere)." : memory.corner === "dogbone" ? "Type the cutter's radius (half the bit's diameter), then Enter (or tap anywhere)." : "Type the radius, then Enter (or tap anywhere).");
  }

  private applyFillet(r: number): void {
    const fe = this.filletEdit;
    const next = fe?.make(r);
    // Too big for these lines: keep the last good fillet, show the value in red.
    fe?.widget.markInvalid(!next);
    if (!fe || !next || !this.sketchId) return;
    memory.fillet = r;
    const id = this.sketchId;
    this.app.store.transient((doc) => {
      const f = doc.features.find((x) => x.id === id);
      if (f?.type === "sketch") f.entities = next;
    });
    // A chamfer: the distance runs from one cut back to the old corner.
    const cutLine = next.find((e) => e.kind === "line" && !fe.baseIds.has(e.id) && memory.corner === "chamfer");
    if (cutLine?.kind === "line") {
      const side = next.find((e): e is Extract<SketchEntity, { kind: "line" }> => e.kind === "line" && e.id !== cutLine.id && (samePt(e.a, cutLine.a) || samePt(e.b, cutLine.a)));
      const other = next.find((e): e is Extract<SketchEntity, { kind: "line" }> => e.kind === "line" && e.id !== cutLine.id && (samePt(e.a, cutLine.b) || samePt(e.b, cutLine.b)));
      const corner = side && other && lineMeet(side, other);
      if (corner) fe.widget.set(sketchToWorld(this.plane!, cutLine.a).toArray() as Vec3, sketchToWorld(this.plane!, corner).toArray() as Vec3);
    }
    // The radius dimension runs from the new arc's centre to its middle.
    const arc = next.find((e) => e.kind === "arc" && !fe.baseIds.has(e.id));
    if (arc?.kind === "arc") {
      const c = arcFrom3(arc.a, arc.m, arc.b);
      if (c) fe.widget.set(sketchToWorld(this.plane!, c.c).toArray() as Vec3, sketchToWorld(this.plane!, arc.m).toArray() as Vec3);
    }
  }

  /** Esc: drop the fillet being sized. */
  private cancelFillet(): void {
    const fe = this.filletEdit;
    if (!fe) return;
    this.filletEdit = null;
    fe.widget.dispose();
    this.commit(fe.base);
    this.setHint();
  }

  private finishFillet(): void {
    const fe = this.filletEdit;
    if (!fe) return;
    this.filletEdit = null;
    fe.widget.dispose();
    // A rectangle / polygon rounded at a corner came apart into lines: its own
    // constraints go, and its sides stay joined where they meet.
    const now = new Set(this.entities.map((e) => e.id));
    const gone = new Set([...fe.baseIds].filter((id) => !now.has(id)));
    let cs = this.constraints.filter((c) => !(c.curves?.some((id) => gone.has(id)) || c.pts?.some((r) => gone.has(r.e))));
    // A rectangle stays one: its sides square to each other (as when a corner of it is dragged), and its width and
    // height typed are kept as how far its opposite sides are apart (they still run to the corners it had). (Its
    // sizes went with it, and a variable behind them no longer sized it.)
    for (const r of fe.base) {
      if (r.kind !== "rect" || !gone.has(r.id)) continue;
      const side = (i: number) => this.entities.find((e) => e.kind === "line" && e.was === `${r.id}:${i}`)?.id;
      const s = [0, 1, 2, 3].map(side);
      if (s.some((id) => !id)) continue;
      const [s0, s1, s2, s3] = s as string[];
      const turn = ((r.rotation % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
      if (Math.min(turn, Math.PI / 2 - turn) < 1e-9) {
        const flat = Math.abs(Math.cos(r.rotation)) > 0.5;
        const [along, across] = flat ? (["horizontal", "vertical"] as const) : (["vertical", "horizontal"] as const);
        cs = [...cs, { id: uid(), type: along, curves: [s0] }, { id: uid(), type: along, curves: [s2] }, { id: uid(), type: across, curves: [s1] }, { id: uid(), type: across, curves: [s3] }];
      } else cs = [...cs, { id: uid(), type: "perpendicular", curves: [s0, s1] }, { id: uid(), type: "parallel", curves: [s0, s2] }, { id: uid(), type: "parallel", curves: [s1, s3] }];
      for (const c of this.constraints) {
        if (c.type !== "dim" || (c.prop !== "w" && c.prop !== "h") || c.curves?.length !== 1 || c.curves[0] !== r.id) continue;
        const [p, q] = c.prop === "w" ? [s1, s3] : [s0, s2];
        cs = [...cs, { ...c, type: "distance", curves: [p], pts: [{ e: q, p: "a" }], prop: undefined }];
      }
    }
    // A side already a line (Rectangles and polygons as lines) shortened by the round: its length typed is kept as how
    // far the two sides square to it at its ends are apart, as a rectangle's width is above. (It went: a variable
    // behind it no longer sized the shape.)
    cs = cs.map((c) => {
      if (c.type !== "dim" || c.prop !== "length" || c.curves?.length !== 1) return c;
      const old = fe.base.find((e) => e.id === c.curves![0]);
      const cur = this.entities.find((e) => e.id === c.curves![0]);
      if (old?.kind !== "line" || cur?.kind !== "line" || (samePt(old.a, cur.a) && samePt(old.b, cur.b))) return c;
      const at = (p: Vec2) => fe.base.find((e): e is Extract<SketchEntity, { kind: "line" }> => e.kind === "line" && e.id !== old.id && (samePt(e.a, p) || samePt(e.b, p)));
      const [p, q] = [at(old.a), at(old.b)];
      const dir = (l: { a: Vec2; b: Vec2 }) => {
        const d = [l.b[0] - l.a[0], l.b[1] - l.a[1]];
        const n = Math.hypot(d[0], d[1]) || 1;
        return [d[0] / n, d[1] / n];
      };
      if (!p || !q || !this.entities.some((e) => e.id === p.id) || !this.entities.some((e) => e.id === q.id)) return c;
      const [u, v, w] = [dir(old), dir(p), dir(q)];
      const square = Math.abs(u[0] * v[0] + u[1] * v[1]) < 1e-6 && Math.abs(v[0] * w[1] - v[1] * w[0]) < 1e-6;
      return square ? { ...c, type: "distance", curves: [p.id], pts: [{ e: q.id, p: samePt(q.a, old.b) ? "b" : "a" }], prop: undefined } : c;
    });
    if (gone.size) {
      const sides = this.entities.filter((e): e is Extract<SketchEntity, { kind: "line" }> => e.kind === "line" && !fe.baseIds.has(e.id));
      for (const x of sides)
        for (const y of sides)
          if (x !== y && samePt(x.b, y.a)) cs = [...cs, { id: uid(), type: "coincident", pts: [{ e: x.id, p: "b" }, { e: y.id, p: "a" }] }];
    }
    // One undo step for the whole fillet; the arc stays tangent and joined to its lines.
    const tied = memory.corner === "chamfer" ? chamferConstraints(this.entities, cs, fe.baseIds) : memory.corner === "dogbone" ? dogboneConstraints(this.entities, cs, fe.baseIds) : filletConstraints(this.entities, cs, fe.baseIds);
    // A pattern made of a curve rounded here: of its new shape (a rectangle's: its sides and the round), copies again.
    const was = new Map(fe.base.map((e) => [e.id, JSON.stringify(e)]));
    const made = this.entities.filter((e) => !fe.baseIds.has(e.id)).map((e) => e.id);
    const changed = new Set(this.entities.filter((e) => was.has(e.id) && was.get(e.id) !== JSON.stringify(e)).map((e) => e.id));
    // Sides that were already lines are only shortened: the round joins the pattern with them.
    const out = this.followRepeats(this.entities, tied, (s) => (gone.has(s) ? made : changed.has(s) ? [s, ...made] : undefined));
    if (out) this.commit(out.entities, out.constraints, [], this.sketch?.fills, out.repeats);
    else this.commit(this.entities, tied);
    this.setHint();
    // The card shows the size just used (it may have been typed in the box on the corner).
    this.updatePanel();
  }

  /** Last curve of another sketch projected (a second tap on it brings the whole sketch). */
  private projectedFrom: { sketch: string; entity: string; at: number } | null = null;

  /** Curves of another sketch → this sketch's plane (straight across, or squashed if tilted). */
  /** Curves projected from another sketch, to be kept as following it (taken with the next commit). */
  private newRefs: SketchRef[] = [];

  private projectCurves(sketch: string, entities: SketchEntity[], follow = false): SketchEntity[] {
    const from = this.app.sketchPlane(sketch);
    const to = this.plane!;
    if (!from) return [];
    if (Math.abs(dot(from.normal, to.normal)) > 1 - 1e-9) {
      // Parallel planes: the same shapes, moved (and turned) into this plane. They follow the sketch they come
      // from: that one changed (from History, by a variable), these are put where its curves are now.
      const made = entities.map((e) => transformEntity(e, (uv) => toPlane(to, sketchToWorld(from, uv).toArray() as Vec3), true));
      if (follow && sketch !== this.sketchId) made.forEach((e, i) => this.newRefs.push({ id: e.id, sketch, entity: entities[i].id }));
      return made;
    }
    return entities.flatMap((e) =>
      entityPolylines(e).flatMap((pl) => {
        const out = projectPolyline(pl.map((uv) => sketchToWorld(from, uv).toArray() as Vec3), to, e.kind === "line" ? "LINE" : "", true);
        return out ? [out] : [];
      }),
    );
  }

  /** Curves of this sketch picked to project out: next, the plane or face they go to. */
  private projectOut: string[] = [];

  /** Where the picked curves of this sketch go: a plane or face parallel to it. */
  private projectOutTo(target: PlaneDef, attachedTo?: SketchFeature["attachedTo"]): void {
    const from = this.plane!;
    if (Math.abs(dot(from.normal, target.normal)) < 1 - 1e-6) return this.app.ui.toast("That isn't parallel to this sketch - tap a plane or flat face facing the same way", "error");
    // This sketch's own axes, moved straight across onto the target: the curves keep their coordinates.
    const d = dot(sub3(target.origin, from.origin), from.normal);
    if (Math.abs(d) < 1e-9) return this.app.ui.toast("That's this sketch's own plane - tap a parallel plane or face away from it", "error");
    const plane: PlaneDef = { origin: add3(from.origin, scale3(from.normal, d)), xDir: from.xDir, normal: from.normal };
    const ids = new Set(this.projectOut);
    const entities = this.entities.filter((e) => ids.has(e.id)).map((e) => ({ ...structuredClone(e), id: uid() }) as SketchEntity);
    if (!entities.length) return;
    const ident = this.app.store.newIdentity("sketch");
    // Onto a face: the new sketch is on that face, as one started there is. Its outline takes part in the shapes (a
    // line across the face splits it in two, where it made no shape at all) and the sketch follows the face.
    this.app.store.add({ ...ident, type: "sketch", plane, ...(attachedTo ? { attachedTo } : {}), entities, constraints: [] });
    this.projectOut = [];
    this.selected.clear();
    this.showSelection();
    this.setHint();
    this.app.ui.toast(`Projected ${entities.length === 1 ? "1 curve" : `${entities.length} curves`} to ${ident.name}`);
  }

  private tapProject(p: ToolPointer): void {
    // Silhouette: the body tapped, its outline seen square to the sketch - made this sketch's own curves.
    if (memory.project === "silhouette") {
      const hit = this.app.view.pick(p.x, p.y, { profiles: false, planes: false, axes: false, curves: false, images: false, edgeTolPx: p.tol });
      const body = hit && (hit.kind === "face" || hit.kind === "edge") ? hit.body : null;
      const mesh = body ? this.app.view.body(body) : null;
      if (!mesh || !this.plane) return this.app.ui.toast("Tap a body to draw its outline on the sketch");
      const es = silhouetteCurves(mesh.positions, mesh.indices, this.plane, uid);
      if (!es.length) return this.app.ui.toast("That body has no outline seen from this sketch");
      this.commitAdd(es);
      return this.app.ui.toast(`Silhouette: ${describePieces(es) || `${es.length} curves`}`);
    }
    // Section: where this sketch's plane cuts the body tapped (its triangles: a mesh from a file as well as a solid).
    if (memory.project === "section") {
      const hit = this.app.view.pick(p.x, p.y, { profiles: false, planes: false, axes: false, curves: false, images: false, edgeTolPx: p.tol });
      const body = hit && (hit.kind === "face" || hit.kind === "edge") ? hit.body : null;
      const mesh = body ? this.app.view.body(body) : null;
      if (!mesh || !this.plane) return this.app.ui.toast("Tap a body to draw where the sketch's plane cuts it");
      const es = sectionCurves(mesh.positions, mesh.indices, this.plane, uid);
      if (!es.length) return this.app.ui.toast("The sketch's plane doesn't cut that body");
      this.commitAdd(es);
      return this.app.ui.toast(`Section: ${describePieces(es) || `${es.length} curves`}`);
    }
    // Face curves: the tapped face's two iso lines through the point tapped, laid on this sketch.
    if (memory.project === "faceCurves") {
      const hit = this.app.view.pick(p.x, p.y, { profiles: false, planes: false, axes: false, curves: false, images: false, edges: false, vertices: false, edgeTolPx: p.tol });
      if (hit?.kind !== "face" || !this.plane) return this.app.ui.toast("Tap a face of a body where its lines should run");
      const plane = this.plane;
      void this.app.kernel.query<{ u: Vec3[][]; v: Vec3[][] } | null>(this.app.store.doc.features as Feature[], "isoAt", { body: hit.body, face: hit.face, at: hit.point }).then((iso) => {
        const runs = iso ? [...iso.u, ...iso.v] : [];
        const es = runs.flatMap((r) => {
          const flat = r.map((q) => toPlane(plane, q));
          const size = Math.max(...flat.map((q) => Math.hypot(q[0] - flat[0][0], q[1] - flat[0][1])), 1);
          // (A line seen end on - square to the sketch - is a point here: left out.)
          return size < 1e-6 ? [] : outlineCurves(flat, size * 2e-3, uid);
        }).filter((e) => e.kind !== "line" || Math.hypot(e.a[0] - e.b[0], e.a[1] - e.b[1]) > 1e-6);
        if (!es.length) return this.app.ui.toast("That face has no lines to draw from this sketch");
        this.commitAdd(es);
        this.app.ui.toast(`Face curves: ${describePieces(es) || `${es.length} curves`}`);
      }, (e) => this.app.ui.toast(String((e as Error).message ?? e)));
      return;
    }
    // A curve of this sketch: picked to project out (to a parallel plane or face, tapped next).
    const own = this.sketchId ? this.app.view.pick(p.x, p.y, { curves: this.sketchId, profiles: false, bodies: false, planes: false, axes: false, images: false, edgeTolPx: p.tol }) : null;
    const hit = own?.kind === "curve" && own.sketch === this.sketchId ? own : this.app.view.pick(p.x, p.y, { profiles: false, planes: true, axes: false, edgeTolPx: p.tol });
    if (hit?.kind === "curve" && hit.sketch === this.sketchId) {
      const i = this.projectOut.indexOf(hit.entity);
      if (i >= 0) this.projectOut.splice(i, 1);
      else this.projectOut.push(hit.entity);
      this.selected = new Set(this.projectOut);
      this.showSelection();
      return this.setHint(this.projectOut.length ? "Now tap a flat face or plane, parallel to this sketch, to copy them onto (or tap more lines)" : undefined);
    }
    if (this.projectOut.length) {
      if (hit?.kind === "plane") {
        const pl = this.app.view.planeOf(hit.id);
        if (pl) return this.projectOutTo(pl);
      }
      if (hit?.kind === "face" || hit?.kind === "edge") {
        const b = this.app.view.body(hit.body);
        const face = hit.kind === "face" ? b?.faces[hit.face] : undefined;
        if (face?.plane) return this.projectOutTo(face.plane, { body: hit.body, center: face.center, normal: face.normal, area: face.area, ...(face.step ? { step: face.step } : {}), ...(face.curve ? { curve: face.curve } : {}) });
      }
      return this.app.ui.toast("Tap a plane or a flat face parallel to this sketch");
    }
    if (hit?.kind === "curve" && hit.sketch !== this.sketchId) {
      const all = this.app.sketchCurves(hit.sketch).filter((e) => !e.id.startsWith("bnd-") && !e.construction);
      const last = this.projectedFrom;
      if (last && last.sketch === hit.sketch && Date.now() - last.at < 450) {
        // Double tap: the rest of that sketch too (e.g. a whole text).
        this.projectedFrom = null;
        this.commitAdd(this.projectCurves(hit.sketch, all.filter((e) => e.id !== last.entity), true));
        return this.app.ui.toast("Projected the whole sketch");
      }
      const one = all.filter((e) => e.id === hit.entity);
      if (!one.length) return;
      this.projectedFrom = { sketch: hit.sketch, entity: hit.entity, at: Date.now() };
      this.commitAdd(this.projectCurves(hit.sketch, one, true));
      return this.app.ui.toast("Double-tap a curve to project its whole sketch");
    }
    if (hit?.kind !== "edge") return this.app.ui.toast("Tap a body edge or a curve of another sketch");
    const b = this.app.view.body(hit.body);
    const g = b?.edgeGroups.find((x) => x.edge === hit.edge);
    if (!b || !g) return;
    const pts: [number, number, number][] = [];
    for (let i = g.start; i < g.start + g.count; i++) {
      // Segment pairs: take the first point of each pair plus the very last point.
      if ((i - g.start) % 2 === 0 || i === g.start + g.count - 1) pts.push([b.edgePositions[i * 3], b.edgePositions[i * 3 + 1], b.edgePositions[i * 3 + 2]]);
    }
    // It follows that edge from now on, if the edge is there when this sketch
    // is made (the steps that made it come before the sketch).
    const ref = edgeRefOf(this.app, hit);
    const order = this.app.store.features.map((f) => f.id);
    const at = this.sketchId ? order.indexOf(this.sketchId) : order.length;
    const before = (step: string) => order.indexOf(step) >= 0 && order.indexOf(step) < at;
    // (And the Move its body went through since, if any: the edge is only there, where it is, after that.)
    const free = !ref?.steps?.length || !ref.steps.every(before) || !(b.edges[hit.edge].was ?? []).every(before);
    // (A free copy: with as few points as hold it. One that follows the edge: the edge's own shape, its two ends showing.)
    const e = projectPolyline(pts, this.plane!, b.edges[hit.edge].type, free);
    if (!e) return;
    if (free) return this.commitAdd([e]);
    const id = `${LINKED}${uid()}`;
    this.commit([...this.entities, { ...e, id, ...(this.construction ? { construction: true } : {}) }], this.constraints, [{ id, edge: ref }]);
    this.app.ui.toast("It follows that edge when the body changes");
  }

  // ------------------------------------------------- single-entity sizes

  /** An offset of the face's edge (linked to it): its distance, which side, or delete it. */
  private showLinkPanel(curve: string): void {
    const linkId = curve.slice(4, curve.lastIndexOf("-"));
    const sid = this.sketchId;
    const link = this.sketch?.outlineOffsets?.find((o) => o.id === linkId);
    if (!sid || !link) return;
    const change = (fn: (list: NonNullable<SketchFeature["outlineOffsets"]>) => NonNullable<SketchFeature["outlineOffsets"]>) =>
      this.app.store.commit((d) => {
        const f = d.features.find((x) => x.id === sid);
        if (f?.type !== "sketch") return;
        const next = fn(f.outlineOffsets ?? []);
        f.outlineOffsets = next.length ? next : undefined;
      });
    const setDistance = (v: number) => change((list) => list.map((o) => (o.id === linkId ? { ...o, distance: v } : o)));
    this.app.ui.showPanel({
      title: "Offset of the face's edge",
      items: [
        { type: "number", label: "Distance", value: link.distance, kind: "length", onInput: (v) => v !== 0 && setDistance(v) },
        { type: "button", label: "Flip", icon: "flip", onClick: () => (setDistance(-link.distance), this.clearSelection()) },
        {
          type: "button",
          label: "Delete",
          icon: "trash",
          onClick: () => {
            change((list) => list.filter((o) => o.id !== linkId));
            this.clearSelection();
          },
        },
      ],
      onDone: () => this.clearSelection(),
    });
    this.setHint("It follows the face's edge when the face changes size. Negative: inside the edge.");
  }

  /** A curve that follows a body's edge: letting it go (it becomes a curve of the sketch), or deleting it. */
  private showFollowPanel(id: string): void {
    const gone = (keep: boolean) => {
      // (Unlinked, it is the user's own curve: with only the points it needs, not the 24 the edge's shape was kept in.)
      this.commit(this.entities.flatMap((x) => (x.id !== id ? [x] : keep ? [leanSpline({ ...x, id: uid() })] : [])));
      this.clearSelection();
    };
    this.app.ui.showPanel({
      title: "Follows a body's edge",
      items: [
        { type: "button", label: "Unlink", icon: "line", onClick: () => gone(true) },
        { type: "button", label: "Delete", icon: "trash", onClick: () => gone(false) },
      ],
      onDone: () => this.clearSelection(),
    });
    this.setHint("It stays on that edge when the body changes. Dimension the sketch to it and the sketch follows too.");
  }

  private showSizePanel(): void {
    const id = [...this.selected][0];
    if (id?.startsWith("lnk-")) return this.showLinkPanel(id);
    // (A body's edge alone: nothing of it to change here - what to do with it is in the guide's line.)
    if (id && this.onlyEdges) return this.app.ui.showPanel({ title: "Edge of a body", items: [], onDone: () => this.clearSelection() });
    if (id?.startsWith(LINKED) && this.sketch?.links?.some((l) => l.id === id)) return this.showFollowPanel(id);

    let e = this.entities.find((x) => x.id === id);
    if (!e) return;
    // A shape turned, or given another number of sides: a line joined to a corner stays on that corner. (Put in as
    // it was, the joint was let go of until the next change, which then pulled the shape somewhere else.)
    const reshape = (patch: { sides?: number; rotation?: number }) => {
      const next = this.entities.map((x) => (x.id === id ? ({ ...x, ...patch } as SketchEntity) : x));
      const now = next.find((x) => x.id === id)!;
      const there = (c: SketchConstraint) => (c.pts ?? []).every((q) => q.e !== id || !!pointOf(now, q.p));
      const cs = this.constraints.filter(there);
      const gone = this.constraints.length - cs.length;
      const turned = (x: SketchEntity | undefined) => patch.rotation === undefined || (!!x && "rotation" in x && Math.abs(Math.sin((x.rotation ?? 0) - patch.rotation!)) < 1e-6);
      if (cs.some((c) => refsOf(c).includes(id))) {
        const held = solveFine(next, cs, { fixed: new Set([id]) });
        const res = held.ok ? held : solveFine(next, cs);
        if (!res.ok || !turned(res.entities.find((x) => x.id === id))) return this.refused();
        this.commit(res.entities, cs);
      } else this.commit(next, cs);
      if (gone) this.app.ui.toast("A corner something was joined to is gone with that number of sides: it is no longer joined there");
      e = this.entities.find((x) => x.id === id) ?? e;
    };
    const items: PanelItem[] = [];
    // Sizes are driving dimensions: they show on the sketch and can use variables (ƒx).
    let pending: string | null = null;
    const dimField = (label: string, prop: string, kind: "length" | "angle" = "length"): PanelItem => {
      const d = dimOf(this.constraints, id, prop);
      return {
        type: "number",
        label,
        value: d?.value ?? sizeOfEntity(e!, prop),
        kind,
        min: kind === "length" ? 0.0001 : undefined,
        expr: d?.expr,
        onExpr: (x) => (pending = x),
        onInput: (v) => {
          const expr = pending && isExpression(pending) ? pending : null;
          pending = null;
          // A diameter replaces a radius dimension (and axis lengths the half-axes), never both. (A radius replaces a
          // diameter too: a circle sized by its diameter and then trimmed to an arc kept that size, and a radius typed
          // into the arc's box was refused as a contradiction.)
          const replaced: Record<string, string> = { diameter: "radius", radius: "diameter", dx: "rx", dy: "ry" };
          const base = this.constraints.filter((c) => !(c.type === "dim" && c.curves?.[0] === id && c.curves.length === 1 && c.prop === replaced[prop]));
          // Strict: a size the other constraints don't allow isn't taken.
          const next = setDim(base, id, prop, v, expr);
          const added = next.filter((c) => !base.includes(c));
          // An angle typed in (0 to make it level) goes in like the H/V button: what's in its way gives way.
          if (kind === "angle") {
            const ra = addForUser(this.entities, next.filter((c) => base.includes(c)), added);
            if (!ra.ok) return this.refused();
            this.commit(ra.result.entities, ra.constraints);
            if (ra.removed.length) this.app.ui.toast(`Replaced ${[...new Set(ra.removed.map(constraintName))].join(", ")}`);
            return;
          }
          const from = prop === "length" ? this.lengthFromHeldEnd(id, v) : sizeFromHeldCorner(this.entities, this.constraints, id, prop, v);
          // (What the size has nothing to do with stays where it is, if the sketch can take it that way.)
          const res = sizeStrict(from, next.filter((c) => base.includes(c)), added, [id]);
          if (this.copyCollapses(res.ok ? res.result.entities : null, () => {
            const r = sizeStrict(from, withoutCopies(next.filter((c) => base.includes(c))), added, [id]);
            return r.ok ? r.result.entities : null;
          }))
            return;
          if (!res.ok) return this.refused();
          this.commit(res.result.entities, res.constraints);
          if (this.app.store.problems.length) this.app.ui.toast(this.app.store.problems[0], "error");
        },
      };
    };
    switch (e.kind) {
      case "line":
        items.push(dimField("Length", "length"), dimField("Angle", "angle", "angle"));
        break;
      case "rect":
        items.push(
          dimField("Width", "w"),
          dimField("Height", "h"),
          { type: "number", label: "Angle", value: (e.rotation * 180) / Math.PI, kind: "angle", onInput: (v) => reshape({ rotation: (v * Math.PI) / 180 }) },
        );
        break;
      case "circle":
        items.push(dimField("Diameter", "diameter"));
        break;
      case "ellipse":
        // Turned by an angle typed (a blade section 30° to the flow): the
        // rectangle had one, the ellipse didn't - and Move/Rotate is a long way round.
        items.push(dimField("Length", "dx"), dimField("Width", "dy"), {
          type: "number",
          label: "Angle",
          value: Math.round(((((e.rotation * 180) / Math.PI) % 180) + 180) % 180 * 1e6) / 1e6,
          kind: "angle",
          onInput: (v) => reshape({ rotation: (v * Math.PI) / 180 }),
        });
        break;
      case "polygon":
        items.push(dimField("Radius", "radius"), { type: "number", label: "Sides", value: e.sides, kind: "int", min: 3, onInput: (v) => reshape({ sides: Math.max(3, Math.min(64, Math.round(v))) }) });
        break;
      case "arc":
        items.push(dimField("Radius", "radius"));
        break;
    }
    items.push(
      ...this.constraintChips(),
      { type: "toggle", label: "Construction", icon: "construction", value: !!e.construction, onChange: () => this.toggleConstruction() },
      ...(e.kind === "rect" || e.kind === "polygon" ? [{ type: "button", label: "Explode", icon: "line", onClick: () => this.explodeShape(id) } as PanelItem] : []),
      // (Its sides as lines that stay a regular polygon: corners on a construction circle, sides equal.)
      ...(e.kind === "polygon" ? [{ type: "button", label: "Explode, keep regular", icon: "polygon", onClick: () => this.explodeShape(id, true) } as PanelItem] : []),
      // A spline's points: one more where tapped, one fewer, or the whole run the other way.
      ...(e.kind === "spline" && !e.id.startsWith(LINKED)
        ? [
            { type: "button", label: this.splineEdit?.id === id && this.splineEdit.how === "add" ? "Add point: tap the spline" : "Add point", icon: "point", onClick: () => this.startSplineEdit(id, "add") } as PanelItem,
            { type: "button", label: this.splineEdit?.id === id && this.splineEdit.how === "remove" ? "Remove point: tap the point" : "Remove point", icon: "trash", onClick: () => this.startSplineEdit(id, "remove") } as PanelItem,
            { type: "button", label: "Reverse direction", icon: "mirror", onClick: () => this.reverseSpline(id) } as PanelItem,
            ...(e.mode === "fit" ? [{ type: "toggle", label: "Direction handles", icon: "spline", value: !!e.handles?.some((h) => h), onChange: () => this.toggleHandles(id) } as PanelItem] : []),
            ...(e.mode === "control" ? [{ type: "toggle", label: "Degree 5 (smoother)", icon: "spline", value: e.degree === 5, onChange: () => this.toggleDegree(id) } as PanelItem] : []),
            ...(e.proj ? [{ type: "button", label: "Project again onto the body", icon: "spline", onClick: () => {
              const n = this.followProjections([id]);
              this.app.ui.toast(n ? "Projected again: it follows the body as it is now" : "It is as the body is now");
            } } as PanelItem] : []),
            ...(e.mode === "control" && e.degree === 5 && !e.closed && e.points.length > 6 ? [{ type: "button", label: e.knots ? "Knots (set by hand)…" : "Knots…", icon: "spline", onClick: () => void this.editKnots(id) } as PanelItem] : []),
            ...(e.mode === "fit" && e.points.length > 3
              ? [
                  { type: "number", label: "Tolerance", value: memory.fitTol, kind: "length", min: 0.001, onInput: (v: number) => void (memory.fitTol = Math.max(0.001, v)) } as PanelItem,
                  { type: "button", label: "Fewer points (within tolerance)", icon: "spline", onClick: () => this.simplifySpline(id) } as PanelItem,
                ]
              : []),
          ]
        : []),
      ...this.blockItems(),
      ...this.projectItems(),
      { type: "button", label: "Delete", icon: "trash", onClick: () => this.deleteSelected() },
    );
    this.app.ui.showPanel({ title: titleOf(e.kind as Kind), items, onDone: () => this.clearSelection() });
    // An arc or circle: its radius (diameter for a circle) in a box right by it - type to change it.
    if ((e.kind === "arc" || e.kind === "circle") && this.plane) {
      const c = e.kind === "circle" ? { c: e.center, r: e.radius } : arcFrom3(e.a, e.m, e.b);
      if (!c) return;
      const prop = e.kind === "circle" ? "diameter" : "radius";
      const field = dimField(prop === "diameter" ? "Diameter" : "Radius", prop) as Extract<PanelItem, { type: "number" }>;
      // From the centre out through the arc's middle (or the circle's top right).
      const through = e.kind === "arc" ? e.m : ([c.c[0] + c.r * Math.SQRT1_2, c.c[1] + c.r * Math.SQRT1_2] as Vec2);
      const w = (q: Vec2) => sketchToWorld(this.plane!, q, 0.02).toArray() as Vec3;
      this.sizeDim = new DimWidget(this.app.view, {
        value: field.value,
        // A size set by a formula shows it (and keeps it: typed with variables, it stays linked to them).
        typed: field.expr,
        boxAt: "beyond",
        onInput: (v, text) => {
          field.onExpr?.(text);
          field.onInput(v);
        },
        onCommit: () => this.clearSelection(),
      });
      const start = e.kind === "circle" ? ([2 * c.c[0] - through[0], 2 * c.c[1] - through[1]] as Vec2) : c.c;
      this.sizeDim.set(w(start), w(through));
    }
  }

  /** The radius box beside a selected arc/circle. */
  private sizeDim: DimWidget | null = null;

  /**
   * Two lines selected (not on one axis): their angle in a box where they meet
   * - type a new angle (the second line turns), or pin it as a measurement.
   */
  private showAngleBox(l1: Extract<SketchEntity, { kind: "line" }>, l2: Extract<SketchEntity, { kind: "line" }>): void {
    if (!this.plane) return;
    const d1: Vec2 = [l1.b[0] - l1.a[0], l1.b[1] - l1.a[1]];
    const d2: Vec2 = [l2.b[0] - l2.a[0], l2.b[1] - l2.a[1]];
    const cr = d1[0] * d2[1] - d1[1] * d2[0];
    const L1 = Math.hypot(...d1);
    const L2 = Math.hypot(...d2);
    if (L1 < 1e-12 || L2 < 1e-12) return;
    // On one axis: no angle to show.
    const off = Math.abs((l2.a[0] - l1.a[0]) * d1[1] - (l2.a[1] - l1.a[1]) * d1[0]) / L1;
    if (Math.abs(cr) < 1e-9 * L1 * L2 && off < 1e-6 * (L1 + L2)) return;
    // Where their lines cross (or between them, if parallel).
    let at: Vec2;
    if (Math.abs(cr) > 1e-9 * L1 * L2) {
      const t = ((l2.a[0] - l1.a[0]) * d2[1] - (l2.a[1] - l1.a[1]) * d2[0]) / cr;
      at = [l1.a[0] + d1[0] * t, l1.a[1] + d1[1] * t];
    } else at = [(l1.a[0] + l1.b[0] + l2.a[0] + l2.b[0]) / 4, (l1.a[1] + l1.b[1] + l2.a[1] + l2.b[1]) / 4];
    const deg = this.angleBetween(l1.id, l2.id);
    const w = sketchToWorld(this.plane, at, 0.02).toArray() as Vec3;
    // Where the lines meet is a point of its own - the two ends joined there, to pick and to drag: the box stands
    // off it, on the outside of the corner (away from the two lines: between them is where the arrows that move
    // them stand), not on top of it.
    let away: Vec3 | undefined;
    if (Math.abs(cr) > 1e-9 * L1 * L2) {
      const far = (l: typeof l1): Vec2 => (Math.hypot(l.a[0] - at[0], l.a[1] - at[1]) > Math.hypot(l.b[0] - at[0], l.b[1] - at[1]) ? l.a : l.b);
      const to = (q: Vec2): Vec2 => {
        const d = Math.hypot(q[0] - at[0], q[1] - at[1]) || 1;
        return [(q[0] - at[0]) / d, (q[1] - at[1]) / d];
      };
      const [u1, u2] = [to(far(l1)), to(far(l2))];
      let b: Vec2 = [u1[0] + u2[0], u1[1] + u2[1]];
      // (One line straight on from the other: to one side of them.)
      if (Math.hypot(...b) < 1e-6) b = [-u1[1], u1[0]];
      const n = Math.hypot(...b);
      const tip = sketchToWorld(this.plane, [at[0] - b[0] / n, at[1] - b[1] / n], 0.02).toArray() as Vec3;
      away = [tip[0] - w[0], tip[1] - w[1], tip[2] - w[2]];
    }
    this.angleDim = new DimWidget(this.app.view, {
      value: deg,
      angle: true,
      noLine: true,
      ...(away ? { boxAt: "beyond" as const, dir: away, boxGap: 16 } : {}),
      // A variable or a sum typed ("tilt", "90-a") stays: the angle follows it.
      onInput: (v, text) => this.setLinesAngle(l1.id, l2.id, v, text && isExpression(text) ? text : undefined),
      // Enter on the angle as it stands keeps it too: the box tapped and Enter pressed with nothing typed over it
      // left no angle on the sketch at all.
      onCommit: () => {
        const held = this.constraints.some((c) => c.type === "dim" && c.prop === "angle" && c.curves?.length === 2 && c.curves.includes(l1.id) && c.curves.includes(l2.id));
        if (!held) this.setLinesAngle(l1.id, l2.id, this.angleBetween(l1.id, l2.id));
        this.clearSelection();
      },
      onPin: () => this.app.addPin({ text: fmtDeg(this.angleBetween(l1.id, l2.id)), at: w }),
    });
    this.angleDim.set(w, w);
  }

  private angleDim: DimWidget | null = null;
}

/** Which way a gap box measures, and the straight edge it ends on. */
interface Way {
  axis: 0 | 1;
  sign: 1 | -1;
  line?: [Vec2, Vec2];
  /** The face's outline curve it ends on. */
  edge?: string;
}

/** The axis a line is square to (0: it runs along Y, so X measures from it); null: neither. */
function squareTo(a: Vec2, b: Vec2): 0 | 1 | null {
  const [dx, dy] = [Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])];
  const L = Math.hypot(dx, dy);
  if (!(L > 1e-12)) return null;
  return dx < 1e-9 * L ? 0 : dy < 1e-9 * L ? 1 : null;
}

/** A closed shape moved by d, as it is (see SketchTool.moveToGap). */
function shifted(e: SketchEntity, d: Vec2): SketchEntity | null {
  const m = (p: Vec2): Vec2 => [p[0] + d[0], p[1] + d[1]];
  switch (e.kind) {
    case "rect":
    case "polygon":
    case "circle":
    case "ellipse":
      return { ...e, center: m(e.center) };
    case "polyline":
      return { ...e, points: e.points.map(m) };
    case "spline":
      return { ...e, points: e.points.map(m), ...(e.ends ? { ends: [e.ends[0] && m(e.ends[0]), e.ends[1] && m(e.ends[1])] } : {}) };
    default:
      return null;
  }
}

/** The same shape to within tol: its numbers one for one. */
function sameShape(a: SketchEntity, b: SketchEntity, tol: number): boolean {
  const na: number[] = [];
  const nb: number[] = [];
  const walk = (x: unknown, out: number[]) => {
    if (typeof x === "number") out.push(x);
    else if (Array.isArray(x)) x.forEach((y) => walk(y, out));
    else if (x && typeof x === "object") for (const k of Object.keys(x).sort()) walk((x as Record<string, unknown>)[k], out);
  };
  walk(a, na);
  walk(b, nb);
  return na.length === nb.length && na.every((v, i) => Math.abs(v - nb[i]) <= tol);
}

/** A phone-sized screen (where a trailing preview line only gets in the way). */
function phoneScreen(): boolean {
  return screenClass() === "phone";
}

function titleOf(k: string): string {
  const t: Record<string, string> = { bodyDraw: "3D Sketch", patternLinear: "Pattern – Linear", patternCircular: "Pattern – Circular", rotate: "Rotate About", rect: "Rectangle", offset: "Offset Edge", fill: "Fill Pattern", polyline: "Outline" };
  return t[k] ?? k[0].toUpperCase() + k.slice(1);
}

function sizeOfEntity(e: SketchEntity, prop: string): number {
  return sizeOfFn(e, prop) ?? 0;
}

/** The straight piece of a curve nearest a point: a line itself, or the side of a rectangle / polygon / outline. */
function sideNear(e: SketchEntity | undefined, at: Vec2): Extract<SketchEntity, { kind: "line" }> | null {
  if (!e) return null;
  if (e.kind === "line") return e;
  if (e.kind !== "rect" && e.kind !== "polygon" && e.kind !== "polyline") return null;
  const sides = explode(e).filter((x): x is Extract<SketchEntity, { kind: "line" }> => x.kind === "line");
  if (!sides.length) return null;
  return sides.reduce((m, x) => (closestOnPrim(entityPrims(x)[0], at).d < closestOnPrim(entityPrims(m)[0], at).d ? x : m));
}

function samePt(a: Vec2, b: Vec2): boolean {
  return Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9;
}

function centroidOf(es: SketchEntity[]): Vec2 {
  const pts = es.flatMap((e) => guidePoints(e).map((g) => g.p));
  if (!pts.length) return [0, 0];
  return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
}

function dimLabel(e: SketchEntity | null, pts: Vec2[]): string | null {
  if (!e) return null;
  switch (e.kind) {
    case "line": {
      const [a, b] = [e.a, e.b];
      return fmtLen(Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    case "rect":
      return `${fmtLen(e.w)} × ${fmtLen(e.h)}`;
    case "circle":
      return `⌀ ${fmtLen(2 * e.radius)}`;
    case "polygon":
      return `R ${fmtLen(e.radius)} · ${e.sides} sides (Tab)`;
    case "ellipse":
      return `${fmtLen(2 * e.rx)} × ${fmtLen(2 * e.ry)}`;
    case "arc": {
      const c = arcFrom3(e.a, e.m, e.b);
      return c ? `R ${fmtLen(c.r)}` : null;
    }
    default:
      return pts.length ? `${pts.length} points` : null;
  }
}

/** The mark for what a sketch point snapped to (by its label), or none. */
function snapGlyphOf(label: string | undefined): SnapGlyph | null {
  if (!label) return null;
  if (/^(Endpoint|Point|Edge point|3D point|Origin)$/.test(label)) return "end";
  if (label === "Midpoint") return "mid";
  if (label === "Center") return "center";
  if (label === "Quadrant") return "quad";
  if (label === "Perpendicular to line") return "perp";
  if (label === "Tangent") return "tan";
  // A direction held (its dashed guide shows it), not a point snapped to.
  if (/^(Horizontal|Vertical|Parallel|Perpendicular|Aligned)$/.test(label)) return null;
  return "on";
}

/** The line of these nearest the point (its distance to the segment). */
function nearestLine(es: SketchEntity[], q: Vec2): string | null {
  let best: string | null = null;
  let bd = Infinity;
  for (const e of es) {
    if (e.kind !== "line") continue;
    const dx = e.b[0] - e.a[0];
    const dy = e.b[1] - e.a[1];
    const t = Math.max(0, Math.min(1, ((q[0] - e.a[0]) * dx + (q[1] - e.a[1]) * dy) / (dx * dx + dy * dy || 1)));
    const d = Math.hypot(e.a[0] + dx * t - q[0], e.a[1] + dy * t - q[1]);
    if (d < bd) (bd = d), (best = e.id);
  }
  return best;
}
/** A rectangle's or polygon's corners, when it is dragged by its centre. */
function cornersOf(es: SketchEntity[], d: DragRef): DragRef[] {
  const e = d.ref.p === "c" ? es.find((x) => x.id === d.ref.e) : undefined;
  return e?.kind === "rect" || e?.kind === "polygon" ? pointsOf(e).filter((q) => q.p !== "c").map((q) => ({ ref: { e: e.id, p: q.p }, at: q.at })) : [];
}

/** A rectangle's or polygon's size or turn changed between two versions of the sketch's curves. */
function reshaped(was: SketchEntity[], now: SketchEntity[], id: string): boolean {
  const a = was.find((e) => e.id === id);
  const b = now.find((e) => e.id === id);
  const off = (x: number, y: number) => Math.abs(x - y) > 1e-6 * Math.max(1, Math.abs(x));
  if (a?.kind === "rect" && b?.kind === "rect") return off(a.w, b.w) || off(a.h, b.h) || Math.abs(a.rotation - b.rotation) > 1e-6;
  if (a?.kind === "polygon" && b?.kind === "polygon") return off(a.radius, b.radius) || Math.abs(a.angle - b.angle) > 1e-6;
  return false;
}
