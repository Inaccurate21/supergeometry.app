import type { DocStore } from "../doc/store";
import type { EdgeRef, ExtrudeSource, FaceRef, Feature, PinDef, PlaneDef, SketchEntity, SketchFeature, Vec2, Vec3 } from "../doc/types";
import type { KernelClient } from "../kernel/client";
import type { BodyMesh, EdgeInfo, FaceInfo, RegenResult } from "../kernel/protocol";
import { arrangement, materialRegions, pointInRegion, onPlane, type Region, regionRef } from "../sketch/regions";
import { pointInPoly } from "../sketch/curves";
import type { MenuRow, ToolItem, UI } from "../ui/ui";
import { settings } from "../settings";
import { appKey } from "../ui/keymap";
import type { PointerHandler } from "../view/input";
import type { Highlight, PickHit, Viewport } from "../view/viewport";

/** Something selected in the viewport. Same shape as a highlight. */
export type Sel = Highlight;

export interface Tool extends PointerHandler {
  readonly id: string;
  /** Sketch being edited, so the viewport can draw it as active. */
  readonly activeSketch?: string;
  /** Ctrl+C in a sketch with curves picked: just those (null: copy as usual). */
  copyCurves?(): import("../doc/clip").ClipSketch | null;
  /** Ctrl+V in a sketch: the copied curves put into it (false: paste as usual). */
  pasteCurves?(c: import("../doc/clip").Clip): boolean;
  /** Feature being created/edited (highlighted in History). */
  readonly editingId?: string;
  enter?(): void;
  exit?(): void;
  /** Return true when the key was handled. */
  key?(e: KeyboardEvent): boolean;
  /** Ctrl + A: pick everything the tool picks from. False: it has nothing of the kind. */
  selectAll?(): boolean;
  /** Keys typed while a drag is held (type an exact value; Enter finishes). */
  dragKey?(e: KeyboardEvent): boolean;
  /** Called after every regeneration (committed or preview). */
  refresh?(): void;
  /** Quick buttons were switched on or off in Settings: the tool's own are made again, or taken away. */
  quickSwitched?(): void;
  /**
   * The tool's own steps, before anything is committed (a freeform cage being
   * shaped): Undo/Redo take these back first, and never the project's steps
   * underneath while the tool is open. Return true when a step was taken back.
   */
  undo?(): boolean;
  redo?(): boolean;
  readonly canUndo?: boolean;
  /** Work that is only in the tool until its tick: leaving the page would lose it, so the browser asks first. */
  readonly unkept?: boolean;
  readonly canRedo?: boolean;
}

export interface AppContext {
  /** A drawing file (DWG) opened in 2D design: turned on, the file read into its drawing. */
  openDrawing?(file: File): Promise<void>;
  /** The radial menu at a point of the window (client px). */
  openRadialAt?(x: number, y: number): void;
  /** The last command run again (Enter, the right button over nothing): true if it was. */
  repeatCommand?(): boolean;
  /** The picked bodies (a face or edge: its body) as a print file, to the slicer (File › Send to slicer). */
  sendToSlicer?(): Promise<void>;
  /** Many bodies renamed at once. */
  renameBodies?(ids?: string[]): Promise<void>;
  /** What that would run now. */
  repeatable?(): string | null;
  /** Copy the picked bodies and sketches, for this tab or another (src/doc/clip.ts). */
  copyPicked?(): Promise<void>;
  /** The picked bodies and sketches made a component (one Items folder that is copied as one). */
  makeComponent?(ids?: string[]): Promise<void>;
  /** What is picked kept as a selection set (the Browser's), named. */
  saveSelectionSet?(): Promise<void>;
  /** The picked bodies exported: STEP or STL. */
  exportPicked?(format: "step" | "stl"): void;
  /** A print bed's bodies, where its layout put them, as a 3MF: saved, or sent to the slicer. */
  printBed?(bedId: string, how: "download" | "slicer"): void;
  /** Faces' own looks shown again, with a tool's colours on faces over them (none: as the project has them). */
  /** Corner (round or cut off) on the corner picked. */
  startCorner?(kind?: "round" | "chamfer"): void;
  showFaceLooks?(extra?: { body: string; face: number; color: string }[]): void;
  /** Each body's colour as it is shown ("#rrggbb", by body id; missing: the default grey). */
  bodyColours?(): Record<string, string> | undefined;
  /** Pinned measurements with their labels inside a box drawn on the view: picked. */
  pinsInBox?(a: { x: number; y: number }, b: { x: number; y: number }, add: boolean): number;
  /** The row of view tools at the bottom (Section View, Measure, Variables, Isolate). */
  bottomTools(): ToolItem[];
  /** The open project's key on this device (what its gallery of renders is kept under). */
  projectKey?(): string;
  readonly store: DocStore;
  readonly kernel: KernelClient;
  readonly view: Viewport;
  readonly ui: UI;
  readonly result: RegenResult | null;
  readonly selection: Sel[];
  /** Thread the selected round face. */
  startThread(): void;
  /** Hole on the flat face picked, where it was tapped. */
  startHole(): void;
  /** A boss or a snap fit on the flat face picked, where it was tapped; a lip along the flat faces picked. */
  startBoss(): void;
  startSnap(): void;
  startLip(): void;
  /** Open a step of the history to change it (as tapping it in History does). */
  editStep(id: string): void;
  setSelection(sel: Sel[]): void;
  setHover(h: Sel | null): void;
  /** Light these up as the pointer over them would (a word on the bottom line hovered), or none. */
  light(sels: Sel[] | null): void;
  /** null returns to the selection tool. */
  setTool(tool: Tool | null): void;
  /** The tool's own undo steps changed: refresh the Undo/Redo buttons. */
  refreshUndo(): void;
  /** Show the model as if `features` were the document (live preview). */
  preview(features: Feature[]): Promise<RegenResult | null>;
  /** Current plane of a sketch (sketches on faces follow the face). */
  sketchPlane(id: string): PlaneDef | undefined;
  /** A sketch's curves plus the outline of the face it sits on (what regions are made of). */
  sketchCurves(id: string): SketchEntity[];
  /** A sketch by its id, or a 3D Sketch's loop plane as a sketch of its own. */
  sketchFeature(id: string): SketchFeature | undefined;
  mainTools(): ToolItem[];
  /** Give a variable another name, everywhere it is used. What is wrong with the name, or null: done. */
  renameVar(from: string, to: string): string | null;
  /** Set a variable's formula; false when it isn't a valid value (nothing changes). */
  setVar(name: string, expr: string): boolean;
  /** The first model on its way: a shape drawn, nothing solid yet - Extrude is the next step (it pulses). */
  firstShape(): boolean;
  bottomTools(): ToolItem[];
  /** Pin a measurement in 3D (saved with the project). */
  addPin(pin: PinDef): void;
  /** Bodies shown alone, or null when nothing is isolated. */
  readonly isolated: string[] | null;
  isolate(bodies: string[] | null): void;
  /** Reveal in Items: the Items panel opens at these rows. */
  revealInItems(ids: string[]): void;
}

/** Index of the body face matching a stored reference (by centre and normal). */
export function faceIndexOf(app: AppContext, ref: FaceRef): number | null {
  const faces = app.view.body(ref.body)?.faces ?? [];
  let best: { i: number; d: number } | null = null;
  // The face by its name, when it still has one (the step that made it, and which of its faces): a tray's floor split
  // by a rib has its middle far from where it was, and the nearest face facing the same way was the bottom of a
  // boss's hole above it - a hole or boss on the floor, opened again, was moved about on the wrong level.
  const named = !!ref.step && !!ref.curve && faces.some((f) => f.step === ref.step && f.curve === ref.curve);
  faces.forEach((f, i) => {
    const align = f.normal[0] * ref.normal[0] + f.normal[1] * ref.normal[1] + f.normal[2] * ref.normal[2];
    if (align < 0.99) return;
    if (named && !(f.step === ref.step && f.curve === ref.curve)) return;
    const d = Math.hypot(f.center[0] - ref.center[0], f.center[1] - ref.center[1], f.center[2] - ref.center[2]);
    if (!best || d < best.d) best = { i, d };
  });
  return best ? (best as { i: number }).i : null;
}

/**
 * The nearest parallel face of the same body facing the other way, behind a
 * flat face: "total" thickness for push/pull (like the distance to the bottom).
 */
export function oppositeFace(app: AppContext, body: string, face: number): { distance: number; point: Vec3 } | null {
  const b = app.view.body(body);
  const f = b?.faces[face];
  if (!b || !f?.plane) return null;
  let best: number | null = null;
  for (const g of b.faces) {
    if (!g.plane) continue;
    const d = f.normal[0] * g.normal[0] + f.normal[1] * g.normal[1] + f.normal[2] * g.normal[2];
    if (d > -0.999) continue;
    const t = f.normal[0] * (f.center[0] - g.center[0]) + f.normal[1] * (f.center[1] - g.center[1]) + f.normal[2] * (f.center[2] - g.center[2]);
    if (t > 1e-9 && (best === null || t < best)) best = t;
  }
  if (best === null) return null;
  return { distance: best, point: [f.center[0] - f.normal[0] * best, f.center[1] - f.normal[1] * best, f.center[2] - f.normal[2] * best] };
}

/**
 * A face, edge or corner picked on a body as it was, found on the body as it is now (a step undone or changed under
 * it): its number there, or -1 when it is not there any more. The same place first; else the face or edge the same
 * step made from the same curve, or the one flat face on the same plane, when only one is. (The pick kept its number only: after Undo took a round away, the
 * round's pick was the body's back face, and Delete Face then took that.)
 */
export function samePickIn(was: BodyMesh, now: BodyMesh, s: { kind: "face"; face: number } | { kind: "edge"; edge: number }): number {
  const near = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-4;
  const along = (a: Vec3, b: Vec3, either: boolean) => (either ? Math.abs : (x: number) => x)(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) > 1 - 1e-6;
  const pick = <T,>(list: T[], i: number, same: (x: T) => boolean, named: (x: T, j: number) => boolean): number => {
    if (list[i] && same(list[i])) return i;
    const at = list.findIndex(same);
    if (at >= 0) return at;
    const by = list.flatMap((x, j) => (named(x, j) ? [j] : []));
    return by.length === 1 ? by[0] : -1;
  };
  if (s.kind === "face") {
    const o = was.faces[s.face];
    if (!o) return -1;
    // (A flat face on the same plane only where the face picked was: the floor of a pocket undone went to the floor
    // of another pocket as deep, and Delete Face then took that one.)
    // (Where it was: points of its own triangles. Its middle alone let go of a face with a hole there, a washer's top.)
    const spots = o.plane ? spotsOf(was, s.face) : [];
    return pick<FaceInfo>(now.faces, s.face, (f) => f.type === o.type && near(f.center, o.center) && along(f.normal, o.normal, false) && Math.abs(f.area - o.area) <= 1e-6 * Math.max(1, o.area), (f, j) => (!!o.step && !!o.curve && f.step === o.step && f.curve === o.curve) || (!!o.plane && !!f.plane && along(f.normal, o.normal, false) && Math.abs((f.center[0] - o.center[0]) * o.normal[0] + (f.center[1] - o.center[1]) * o.normal[1] + (f.center[2] - o.center[2]) * o.normal[2]) < 1e-4 && spots.some((q) => meshHolds(now, j, q, o.normal))));
  }
  const o = was.edges[s.edge];
  if (!o) return -1;
  return pick<EdgeInfo>(now.edges, s.edge, (e) => e.type === o.type && near(e.mid, o.mid) && along(e.dir, o.dir, true) && Math.abs(e.length - o.length) < 1e-4, (e) => !!o.steps?.length && !!o.curves?.length && e.steps?.join() === o.steps.join() && e.curves?.join() === o.curves.join());
}

/** Points of a face: its middle, and the middles of up to 16 of its triangles as drawn, spread over them. */
function spotsOf(m: BodyMesh, face: number): Vec3[] {
  const g = m.faceGroups?.find((x) => x.face === face);
  const out: Vec3[] = [m.faces[face].center];
  if (g) {
    const P = m.positions;
    const I = m.indices;
    const every = 3 * Math.max(1, Math.floor(g.count / 3 / 16));
    for (let k = g.start; k + 2 < g.start + g.count && out.length < 17; k += every) {
      const [a, b, c] = [I[k], I[k + 1], I[k + 2]];
      out.push([0, 1, 2].map((i) => (P[3 * a + i] + P[3 * b + i] + P[3 * c + i]) / 3) as Vec3);
    }
  }
  return out;
}

/** Does a face of the body, as its triangles are drawn, cover this point (on its plane, `n` its normal)? */
function meshHolds(m: BodyMesh, face: number, p: Vec3, n: Vec3): boolean {
  const g = m.faceGroups?.find((x) => x.face === face);
  if (!g) return false;
  const P = m.positions;
  const I = m.indices;
  const at = (k: number): Vec3 => [P[3 * I[k]], P[3 * I[k] + 1], P[3 * I[k] + 2]];
  const turn = (u: Vec3, v: Vec3, w: Vec3) => ((v[1] - u[1]) * (w[2] - u[2]) - (v[2] - u[2]) * (w[1] - u[1])) * n[0] + ((v[2] - u[2]) * (w[0] - u[0]) - (v[0] - u[0]) * (w[2] - u[2])) * n[1] + ((v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0])) * n[2];
  for (let k = g.start; k + 2 < g.start + g.count; k += 3) {
    const a = at(k);
    const b = at(k + 1);
    const c = at(k + 2);
    const whole = turn(a, b, c);
    const eps = 1e-6 * Math.abs(whole) + 1e-12;
    const s1 = turn(a, b, p) * Math.sign(whole);
    const s2 = turn(b, c, p) * Math.sign(whole);
    const s3 = turn(c, a, p) * Math.sign(whole);
    if (whole !== 0 && s1 >= -eps && s2 >= -eps && s3 >= -eps) return true;
  }
  return false;
}

/**
 * The shapes of a sketch as it is now, and which of them holds a point (a shape's number, or -1): a shape picked
 * before Undo took a curve away kept its number, so it was another shape, or none - Extrude then opened with nothing.
 */
export function profileHolding(regions: Region[], p: Vec2, was: number): number {
  const holds = (r: Region | undefined) => !!r && pointInPoly(p, r.outer.poly) && !r.holes.some((h) => pointInPoly(p, h.poly));
  return holds(regions[was]) ? was : regions.findIndex(holds);
}

export function sameSel(a: Sel, b: Sel): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function hitToSel(h: PickHit | null): Sel | null {
  if (!h) return null;
  const { point: _p, ...rest } = h;
  return rest as Sel;
}

// -------------------------------------------------- selection → references

export function faceRefOf(app: AppContext, s: { body: string; face: number }): FaceRef | null {
  const info = app.view.body(s.body)?.faces[s.face];
  return info ? { body: s.body, center: info.center, normal: info.normal, area: info.area, ...(info.step ? { step: info.step } : {}), ...(info.curve ? { curve: info.curve } : {}) } : null;
}

/**
 * Picks whose face or edge is gone from the model as it is now (the step that
 * made it switched off or changed): what the step said with "pick it again".
 * Only picks that know their step can tell (older ones are kept).
 */
export function goneRefs<R extends FaceRef | EdgeRef>(app: AppContext, refs: R[], step: string): R[] {
  // Only for a step that says so: one that worked shows the model after it,
  // where what it worked on (an edge it rounded, a face it opened) is gone by design.
  if (!app.result?.errors.some((e) => e.featureId === step && / is gone /.test(e.message))) return [];
  return refs.filter((r) => {

    const b = app.view.body(r.body);
    if (!b) return true;
    // (Or the step it was put down to when the pick was saved: a Move the body went through.)
    if ("step" in r && r.step) return !b.faces.some((f) => f.step === r.step || f.was === r.step);
    if ("steps" in r && r.steps) return !b.edges.some((e) => e.steps?.join() === r.steps!.join() || e.was?.join() === r.steps!.join());
    return false;
  });
}

export function edgeRefOf(
app: AppContext, s: { body: string; edge: number }): EdgeRef | null {
  const info = app.view.body(s.body)?.edges[s.edge];
  return info ? { body: s.body, mid: info.mid, dir: info.dir, length: info.length, ...(info.steps ? { steps: info.steps } : {}), ...(info.curves ? { curves: info.curves } : {}) } : null;

}

/**
 * The edges round a face (its outline and its holes'), by index: those whose
 * drawn points are all corners of its triangles (the face's mesh and the
 * edges' lines are cut from one tessellation, so they share their points).
 */
export function edgesOfFace(app: AppContext, body: string, face: number): number[] {
  const m = app.view.body(body);
  const g = m?.faceGroups.find((x) => x.face === face);
  if (!m || !g) return [];
  const key = (a: ArrayLike<number>, i: number) => `${Math.round(a[3 * i] * 1e4)},${Math.round(a[3 * i + 1] * 1e4)},${Math.round(a[3 * i + 2] * 1e4)}`;
  const corners = new Set<string>();
  for (let k = g.start; k < g.start + g.count; k++) corners.add(key(m.positions, m.indices[k]));
  return m.edgeGroups
    .filter((eg) => {
      if (!eg.count) return false;
      for (let j = eg.start; j < eg.start + eg.count; j++) if (!corners.has(key(m.edgePositions, j))) return false;
      return true;
    })
    .map((eg) => eg.edge);
}

/** A selected profile or flat face as something extrude/revolve/… can use. */
export function sourcesOf(app: AppContext, sel: Sel[]): ExtrudeSource[] {
  const out: ExtrudeSource[] = [];
  const bySketch = new Map<string, number[]>();
  for (const s of sel) {
    if (s.kind === "profile") bySketch.set(s.sketch, [...(bySketch.get(s.sketch) ?? []), s.region]);
    if (s.kind === "face") {
      const f = faceRefOf(app, s);
      if (f) out.push({ kind: "face", face: f });
    }
  }
  for (const [sketch, idx] of bySketch) {
    const sk = app.sketchFeature(sketch);
    if (!sk) continue;
    const curves = app.sketchCurves(sketch);
    const regions = arrangement(curves).regions;
    out.unshift({ kind: "profile", sketch, regions: wholeShapes(regions, idx.map((i) => regions[i]).filter(Boolean), sk.entities, curves).map(regionRef) });
  }
  return out;
}

/**
 * In a sketch on a face, the face's outline cuts what was drawn into pieces. A
 * piece tapped off the face is the whole shape drawn (a flange drawn round a
 * pylon's top came out as a ring - the pylon's top left 6 deep in it); a piece
 * on the face stays just that piece (a window drawn on a wall).
 */
function wholeShapes(all: Region[], tapped: Region[], drawnEntities: SketchEntity[], curves: SketchEntity[]): Region[] {
  const outline = curves.filter((e) => e.id.startsWith("bnd-"));
  if (!outline.length || !tapped.length) return tapped;
  const inside = (m: Region, q: [number, number]) => pointInPoly(q, m.outer.poly) && !m.holes.some((h) => pointInPoly(q, h.poly));
  let onFace: Region[];
  let drawn: Region[];
  try {
    onFace = materialRegions(arrangement(outline));
    drawn = materialRegions(arrangement(drawnEntities));
  } catch {
    return tapped;
  }
  const out = new Set<Region>();
  for (const r of tapped) {
    const q = pointInRegion(r);
    const shape = onFace.some((m) => inside(m, q)) ? null : drawn.find((m) => inside(m, q));
    if (!shape) {
      out.add(r);
      continue;
    }
    for (const a of all) if (inside(shape, pointInRegion(a))) out.add(a);
  }
  return [...out];
}

/**
 * A point on a curved face (its centre is off the face - on a cylinder's axis)
 * and the normal there: the mesh vertex nearest the centre on the side facing the viewer.
 */
export function faceAnchor(app: AppContext, body: string, face: number): { base: Vec3; normal: Vec3 } | null {
  const b = app.view.body(body);
  const g = b?.faceGroups.find((x) => x.face === face);
  const info = b?.faces[face];
  if (!b || !g || !info) return null;
  const view = app.view.cam.viewDir().toArray() as Vec3;
  let best: { base: Vec3; normal: Vec3; score: number } | null = null;
  // The way out of the material, from each triangle's winding (the stored
  // vertex normals point the wrong way on faces OpenCascade keeps reversed,
  // e.g. a hole's wall - the arrow then pointed into the material).
  const P = (i: number): Vec3 => {
    const v = b.indices[i] * 3;
    return [b.positions[v], b.positions[v + 1], b.positions[v + 2]];
  };
  for (let i = g.start; i + 2 < g.start + g.count; i += 3) {
    const [a, c, e] = [P(i), P(i + 1), P(i + 2)];
    const u: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const w: Vec3 = [e[0] - a[0], e[1] - a[1], e[2] - a[2]];
    const cr: Vec3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const L = Math.hypot(...cr);
    if (L < 1e-12) continue;
    const n: Vec3 = [cr[0] / L, cr[1] / L, cr[2] / L];
    const p: Vec3 = [(a[0] + c[0] + e[0]) / 3, (a[1] + c[1] + e[1]) / 3, (a[2] + c[2] + e[2]) / 3];
    const facing = n[0] * view[0] + n[1] * view[1] + n[2] * view[2];
    const d = Math.hypot(p[0] - info.center[0], p[1] - info.center[1], p[2] - info.center[2]);
    const score = d + (facing > 0 ? 1e6 : 0);
    if (!best || score < best.score) best = { base: p, normal: n, score };
  }
  return best && { base: best.base, normal: best.normal };
}

/** Point + normal of a source, for placing handles. */
export function sourceFrame(app: AppContext, src: ExtrudeSource): { base: Vec3; normal: Vec3 } {
  if (src.kind === "face") {
    const k = faceIndexOf(app, src.face);
    const info = k !== null ? app.view.body(src.face.body)?.faces[k] : undefined;
    if (k !== null && info && !info.plane) return faceAnchor(app, src.face.body, k) ?? { base: src.face.center, normal: src.face.normal };
    return { base: src.face.center, normal: src.face.normal };
  }
  const plane = app.sketchPlane(src.sketch);
  if (!plane) return { base: [0, 0, 0], normal: [0, 0, 1] };
  const c = src.regions[0]?.c ?? [0, 0];
  const y: Vec3 = [
    plane.normal[1] * plane.xDir[2] - plane.normal[2] * plane.xDir[1],
    plane.normal[2] * plane.xDir[0] - plane.normal[0] * plane.xDir[2],
    plane.normal[0] * plane.xDir[1] - plane.normal[1] * plane.xDir[0],
  ];
  return {
    base: [plane.origin[0] + plane.xDir[0] * c[0] + y[0] * c[1], plane.origin[1] + plane.xDir[1] * c[0] + y[1] * c[1], plane.origin[2] + plane.xDir[2] * c[0] + y[2] * c[1]],
    normal: plane.normal,
  };
}

/** A 3D Sketch sketch with lines lying on its plane: the body they are drawn on (its shapes are of that body's face). */
export function drawnOnBody(app: AppContext, sketch: string): string | undefined {
  const sk = app.sketchFeature(sketch);
  const drawn = sk?.entities.find((e) => e.kind === "spline" && !!e.on && onPlane(e));
  return drawn?.kind === "spline" && drawn.on && app.view.body(drawn.on) ? drawn.on : undefined;
}

/** Body that a source "sits on" (joins/cuts default to it). */
export function targetOf(app: AppContext, src: ExtrudeSource): string | undefined {
  if (src.kind === "face") return src.face.body;
  // (Drawn on a face of a body a later step used up - a Subtract: not that one, it is gone; as if drawn on its own.)
  const sk = app.sketchFeature(src.sketch);
  const on = sk?.attachedTo?.body;
  if (on && app.view.body(on)) return on;
  // A 3D Sketch sketch with lines on a flat face (its plane): its shapes are of that face - that body, as a sketch
  // drawn on the face. (Taken as drawn on its own, a triangle of the face from one corner to another came off it as a
  // body of its own.)
  const drawn = drawnOnBody(app, src.sketch);
  if (drawn) return drawn;
  // Drawn on its own, but a body was made from the same region of it (a cookie
  // cutter's wall, 2 high with its flange, then taken on up to 15): that body.
  // Auto otherwise cut the region out of it, and what went past wasn't added.
  const key = (r: { c: number[]; k?: string[] }) => (r.k?.length ? [...r.k].sort().join("|") : r.c.map((v) => v.toFixed(3)).join(","));
  const mine = new Set(src.regions.map(key));
  for (const f of app.store.features) {
    if ((f.type !== "extrude" && f.type !== "revolve" && f.type !== "sweep") || f.source.kind !== "profile" || f.source.sketch !== src.sketch || f.mode === "cut" || f.mode === "intersect") continue;
    if (!f.source.regions.some((r) => mine.has(key(r)))) continue;
    const body = f.target ?? f.id;
    if (app.view.body(body)) return body;
  }
  return undefined;
}

/** Bodies referenced by the selection (faces/edges/vertices count for their body). */
export function bodiesOf(sel: Sel[]): string[] {
  const ids = sel.flatMap((s) => (s.kind === "body" || s.kind === "face" || s.kind === "edge" || s.kind === "vertex" ? [s.body] : []));
  return [...new Set(ids)];
}

/**
 * The right-click menu on the model: the caller's rows first (a tool's Done /
 * Cancel, a selection's tools), then the view's: Zoom to Fit and the
 * on/off view switches. (x, y): the pointer, in the canvas's pixels.
 */
export function viewMenu(app: AppContext, x: number, y: number, head: (MenuRow | "-")[], search = false): void {
  const r = app.view.canvas.getBoundingClientRect();
  const s = settings.value;
  const flip = (k: "showGrid" | "showAxes" | "showEdges" | "showHiddenEdges", label: string): MenuRow => ({ label, checked: s[k], run: () => settings.set(k, !settings.value[k]) });
  const view: MenuRow[] = [
    // (F fits the view only with nothing picked and no tool open: with a pick it is Fillet's, in a tool nothing.)
    { label: "Zoom to Fit", shortcut: appKey("app:fit", head.length ? undefined : "F"), run: () => app.view.fitAll() },
    { label: "Select Through", shortcut: appKey("app:through", "Ctrl+Shift+S"), checked: app.view.selectThrough, run: () => app.view.setSelectThrough(!app.view.selectThrough) },
    flip("showGrid", "Show Grid"),
    flip("showAxes", "Show World Axes"),
    flip("showEdges", "Show Edges"),
    flip("showHiddenEdges", "Show Hidden Edges"),
  ];
  // (Under a pick's tools the view's switches are one more group, folded away: the list was long enough.)
  app.ui.menu(r.left + x, r.top + y, [...head, ...(head.length ? (["-", { label: "View", kids: view, run: () => {} }] as const) : view)], search);
}
