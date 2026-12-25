// Draft and Pipe (as Fusion's): faces tilted for a mould, a round tube along a path.
import type { DraftFeature, FaceRef, PathRef, PipeFeature, PlaneDef } from "../doc/types";
import { startSize, xDirFor } from "../geom";
import type { PanelItem } from "../ui/ui";
import { fmtLen } from "../units";
import { FeatureOp } from "./featureOp";
import { facesSlot, pathSlot, planeSlot } from "./slots";
import type { AppContext } from "./tool";

/** The angle a draft starts at, kept for the next (as a fillet keeps its size). */
let lastDraft = 3;

/**
 * Draft: the faces tapped first, then the fixed plane (a flat face or a plane) they turn about; an angle, the pull
 * the other way.
 */
export class DraftOp extends FeatureOp<DraftFeature> {
  readonly id = "draft";
  private planePicked: boolean;

  constructor(app: AppContext, body: string, faces: FaceRef[], existing?: DraftFeature) {
    const none: PlaneDef = { origin: [0, 0, 0], normal: [0, 0, 1], xDir: [1, 0, 0] };
    super(app, { ...app.store.newIdentity("draft"), type: "draft", body, faces, plane: none, angle: lastDraft }, existing);
    this.planePicked = !!existing;
    this.slots = [
      facesSlot(app, "Faces", () => this.feature.faces, (f) => {
        this.feature.faces = f;
        // (Faces of one body: the first tapped names it.)
        if (f[0]) this.feature.body = f[0].body;
      }),
      planeSlot(app, "Fixed plane", () => (this.planePicked ? this.feature.plane : null), (pl, face) => {
        this.planePicked = true;
        this.feature.plane = { ...pl, xDir: pl.xDir ?? xDirFor(pl.normal) };
        this.feature.neutral = face;
      }),
    ];
    this.active = faces.length ? 1 : 0;
  }

  protected hint(): string {
    if (!this.feature.faces.length) return "Tap the faces to tilt (the sides of a part that comes out of a mould).";
    if (!this.planePicked) return "Now tap the fixed plane: a flat face or a plane the faces turn about (they stay where they meet it).";
    if (this.feature.back !== undefined) return `The faces lean ${this.feature.angle}° in going one way from the plane, ${this.feature.back}° going the other.`;
    return `The faces lean ${this.feature.angle}° in going away from the fixed plane. Flip for the other way.`;
  }

  protected ready(): boolean {
    return this.feature.faces.length > 0 && this.planePicked && Math.abs(this.feature.angle) > 1e-9;
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    return [
      this.num("Angle", "angle", "angle", { onInput: (v) => ((lastDraft = v), this.update()) }),
      // (A parting line in the middle of the part: each side of the plane leans its own way.)
      { type: "toggle", label: "Both ways from the plane", value: f.back !== undefined, onChange: (v) => ((f.back = v ? f.angle : undefined), this.render(), this.update()) },
      ...(f.back !== undefined ? [this.num("Angle behind it", "back", "angle")] : []),
      { type: "toggle", label: "Flip", value: !!f.flip, onChange: (v) => ((f.flip = v || undefined), this.render(), this.update()) },
    ];
  }
}

const PIPE_SECTIONS = [
  { id: "round", label: "Round tube" },
  { id: "square", label: "Square" },
  { id: "triangle", label: "Triangle" },
];

const PIPE_MODES = [
  { id: "new", label: "New body" },
  { id: "join", label: "Add" },
  { id: "cut", label: "Cut" },
];

/** Pipe: tap the path (a sketch's lines and curves, or a body's edges); round, square or three-sided, how wide, solid or hollow. */
export class PipeOp extends FeatureOp<PipeFeature> {
  readonly id = "pipe";

  constructor(app: AppContext, path: PathRef | null, existing?: PipeFeature) {
    const d = startSize(10, 0.5, 1);
    super(app, { ...app.store.newIdentity("pipe"), type: "pipe", path: path ?? { kind: "sketch", sketch: "", entities: [] }, diameter: d, mode: "new" }, existing);
    this.slots = [pathSlot(app, () => (this.picked() ? this.feature.path : null), (p) => (this.feature.path = p))];
    this.active = 0;
  }

  private picked(): boolean {
    const p = this.feature.path;
    return p.kind === "edges" ? p.edges.length > 0 : p.entities.length > 0;
  }

  protected hint(): string {
    const f = this.feature;
    if (!this.picked()) return "Tap the path: lines and curves of a sketch, or edges of a body. Tap more to make it longer.";
    if (f.section) return `A tube ${fmtLen(f.diameter)} across${f.wall ? `, its wall ${fmtLen(f.wall)}` : ", solid"} along the path.`;
    return `A tube Ø${fmtLen(f.diameter)}${f.wall ? `, its wall ${fmtLen(f.wall)}` : ", solid"} along the path.`;
  }

  protected ready(): boolean {
    const f = this.feature;
    return this.picked() && f.diameter > 0 && (f.wall === undefined || f.wall < f.diameter / (f.section === "triangle" ? 2 * Math.sqrt(3) : 2));
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    return [
      { type: "choice", label: "Section", options: PIPE_SECTIONS, value: f.section ?? "round", onChange: (v) => ((f.section = v === "round" ? undefined : (v as PipeFeature["section"])), f.section || delete f.turn, this.render(), this.update()) },
      this.num(f.section ? "Side" : "Diameter", "diameter", "length", { min: 0.001 }),
      ...(f.section ? [this.num("Turned", "turn", "angle")] : []),
      { type: "toggle", label: "Hollow", value: f.wall !== undefined, onChange: (v) => ((f.wall = v ? Math.max(0.1, Math.round((f.diameter / 10) * 10) / 10) : undefined), this.render(), this.update()) },
      ...(f.wall !== undefined ? [this.num("Wall", "wall", "length", { min: 0.001 })] : []),
      { type: "choice", label: "Operation", options: PIPE_MODES, value: f.mode, onChange: (m) => ((f.mode = m as PipeFeature["mode"]), this.render(), this.update()) },
    ];
  }
}
