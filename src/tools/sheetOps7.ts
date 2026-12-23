// Etap 7 tools for sheets and plastics: Bead (a ridge pressed along a sketch's lines on a sheet), Press-in Hardware
// (nuts, studs, standoffs clinched into a sheet), Perforation (a grid of holes through a face), Flange Along Edges (one
// flange round a chain of a sheet's edges, mitred) and Rest (a body cut for a part sitting in it, with a clearance).
import type { BeadFeature, EdgeRef, FaceRef, PathFlangeFeature, PerforateFeature, PressInFeature, RestFeature, Vec3 } from "../doc/types";
import { holeArea, nearestPressLength, PRESS_SIZES, pressLengths, pressSize } from "../kernel/sheetPlus";
import type { PanelItem } from "../ui/ui";
import { FeatureOp, type Slot } from "./featureOp";
import { PlacedOp } from "./placedOp";
import { curvesSlot, facesSlot } from "./slots";
import { edgeRefOf, type AppContext, type Sel } from "./tool";

/** A slot for one flat face of a sheet. */
function oneFace(app: AppContext, label: string, get: () => FaceRef | null, set: (f: FaceRef) => void): Slot {
  const s = facesSlot(app, label, () => (get() ? [get()!] : []), (fs) => fs.length && set(fs[fs.length - 1]));
  return { ...s, multi: false, describe: () => (get() ? "1 face" : "Tap a flat face of the sheet") };
}

export class BeadOp extends FeatureOp<BeadFeature> {
  readonly id = "bead";

  constructor(app: AppContext, face: FaceRef | null, existing?: BeadFeature) {
    super(app, { ...app.store.newIdentity("bead"), type: "bead", face: face as FaceRef, paths: [], width: 8, height: 2 }, existing);
    const f = this.feature;
    const lines = curvesSlot(app, "Bead lines", () => f.paths, (p) => (f.paths = p));
    // (A lone point, or a circle's centre, tapped: its curve - where a dimple goes.)
    const accept = lines.accept.bind(lines);
    lines.accept = (hit) => accept(hit.kind === "point" ? ({ kind: "curve", sketch: hit.sketch, entity: hit.entity, point: hit.point } as unknown as Parameters<typeof accept>[0]) : hit);
    this.slots = [oneFace(app, "Sheet face", () => f.face ?? null, (x) => (f.face = x)), lines];
    this.active = f.face ? 1 : 0;
  }

  protected hint(): string {
    switch (this.feature.shape ?? "round") {
      case "trapezoid":
        return "Tap the sheet's face, then the bead's lines (drawn in a sketch on it): the sheet is pressed up along them in a ridge with a flat top and straight walls, hollow underneath.";
      case "dimple":
        return "Tap the sheet's face, then points or circles of a sketch on it: a round dome is pressed up at each (at a circle's centre), hollow underneath.";
      case "louver":
        return "Tap the sheet's face, then straight lines of a sketch on it: beside each line a strip as wide as the louver is cut along its far side and ends and lifted, hinged on the line - an opening along its far side.";
      default:
        return "Tap the sheet's face, then the bead's lines (drawn in a sketch on it): the sheet is pressed up along them in a rounded ridge, hollow underneath, its ends round.";
    }
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const shape = f.shape ?? "round";
    const items: PanelItem[] = [
      {
        type: "choice",
        label: "Shape",
        lead: true,
        options: [
          { id: "round", label: "Round ridge" },
          { id: "trapezoid", label: "Trapezoid" },
          { id: "dimple", label: "Dimple" },
          { id: "louver", label: "Louver" },
        ],
        value: shape,
        onChange: (id) => {
          f.shape = id === "round" ? undefined : (id as BeadFeature["shape"]);
          // (A louver stands higher than the sheet is thick: a height to start from that opens.)
          if (id === "louver" && f.height < 4) f.height = 5;
          if (id === "trapezoid") f.angle ??= 60;
          this.render();
          this.update();
          this.setHint();
        },
      },
      this.num(shape === "dimple" ? "Diameter" : "Width", "width", "length", { min: 0.1 }),
      this.num("Height", "height", "length", { min: 0.05 }),
    ];
    if (shape === "trapezoid") items.push(this.num("Wall angle", "angle", "angle", { min: 1 }));
    if (shape === "louver") items.push({ type: "toggle", label: "Strip on the other side of the line", value: !!f.otherSide, onChange: (v) => ((f.otherSide = v || undefined), this.update()) });
    items.push({ type: "toggle", label: "Pressed the other way", value: !!f.flip, onChange: (v) => ((f.flip = v || undefined), this.update()) });
    return items;
  }

  protected ready(): boolean {
    const f = this.feature;
    const shape = f.shape ?? "round";
    if (!f.face || !f.paths.length || !(f.width > 0) || !(f.height > 0)) return false;
    if (shape === "round" || shape === "dimple") return f.height <= f.width / 2;
    return true;
  }
}

let lastPress: Pick<PressInFeature, "kind" | "size" | "length" | "fromSeries"> = { kind: "nut", size: "M3", length: 8, fromSeries: true };

export class PressInOp extends PlacedOp<PressInFeature> {
  readonly id = "pressIn";

  constructor(app: AppContext, face: FaceRef, at: Vec3, tolPx = 12, existing?: PressInFeature) {
    super(app, { ...app.store.newIdentity("pressIn"), type: "pressIn", face, at, ...lastPress }, tolPx, existing);
  }

  protected hint(): string {
    const f = this.feature;
    const s = pressSize(f.size);
    const what = f.kind === "nut" ? "A press-in nut" : f.kind === "stud" ? "A press-in stud" : "A press-in standoff";
    return `${what} ${f.size}: a ${s ? s.hole : "?"} mm hole in the sheet (at least ${s ? s.minSheet : "?"} mm thick). ${this.where()}`;
  }

  protected ready(): boolean {
    return !!pressSize(this.feature.size) && (this.feature.kind === "nut" || this.feature.length > 0);
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const keep = () => (lastPress = { kind: f.kind, size: f.size, length: f.length, fromSeries: f.fromSeries });
    // (From the series: a size or a part changed takes the series' length nearest the one there was.)
    const set = () => (f.fromSeries && (f.length = nearestPressLength(f.kind, f.size, f.length)), keep(), this.render(), this.update(), this.setHint());
    const items: PanelItem[] = [
      {
        type: "choice",
        label: "Part",
        lead: true,
        options: [
          { id: "nut", label: "Nut" },
          { id: "stud", label: "Stud" },
          { id: "standoff", label: "Standoff" },
        ],
        value: f.kind,
        onChange: (id) => ((f.kind = id as PressInFeature["kind"]), set()),
      },
      { type: "choice", label: "Size", list: true, options: PRESS_SIZES.map((s) => ({ id: s.name, label: s.name })), value: f.size, onChange: (id) => ((f.size = id), set()) },
    ];
    if (f.kind !== "nut") {
      const series = pressLengths(f.kind, f.size);
      items.push({
        type: "choice",
        label: "Length (the series)",
        list: true,
        options: [...series.map((l) => ({ id: String(l), label: `${l} mm` })), { id: "own", label: "Own length" }],
        value: f.fromSeries ? String(f.length) : "own",
        onChange: (id) => {
          if (id === "own") f.fromSeries = undefined;
          else ((f.fromSeries = true), (f.length = Number(id)));
          keep();
          this.render();
          this.update();
        },
      });
      if (!f.fromSeries) items.push(this.num("Length", "length", "length", { min: 0.5, onInput: () => (keep(), this.update()) }));
    }
    return items;
  }
}

let lastPerf: Pick<PerforateFeature, "shape" | "size" | "pitch" | "stagger" | "margin" | "length"> = { shape: "round", size: 5, pitch: 8, stagger: true, margin: 5 };

export class PerforateOp extends FeatureOp<PerforateFeature> {
  readonly id = "perforate";

  constructor(app: AppContext, face: FaceRef | null, existing?: PerforateFeature) {
    super(app, { ...app.store.newIdentity("perforate"), type: "perforate", face: face as FaceRef, ...lastPerf }, existing);
    const f = this.feature;
    this.slots = [oneFace(app, "Face", () => f.face ?? null, (x) => (f.face = x))];
    this.active = f.face ? -1 : 0;
  }

  protected hint(): string {
    const f = this.feature;
    const across = f.stagger ? (f.pitch * f.pitch * Math.sqrt(3)) / 2 : f.pitch * f.pitch;
    const open = Math.round((holeArea(f) / across) * 100);
    return `Tap a flat face of the sheet: holes in a grid through it, none nearer its edges than the margin. Open area about ${open}%.`;
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const keep = () => (lastPerf = { shape: f.shape, size: f.size, pitch: f.pitch, stagger: f.stagger, margin: f.margin, length: f.length });
    const on = () => (keep(), this.update(), this.setHint());
    return [
      {
        type: "choice",
        label: "Holes",
        options: [
          { id: "round", label: "Round ridge" },
          { id: "square", label: "Square" },
          { id: "hex", label: "Hexagonal" },
          { id: "slot", label: "Slots" },
        ],
        value: f.shape,
        onChange: (id) => {
          f.shape = id as PerforateFeature["shape"];
          if (f.shape === "slot") f.length = f.length ?? f.size * 3;
          keep();
          this.render();
          this.update();
        },
      },
      this.num(f.shape === "hex" ? "Across flats" : f.shape === "slot" ? "Slot width" : "Size", "size", "length", { min: 0.1, onInput: on }),
      ...(f.shape === "slot" ? [this.num("Slot length", "length", "length", { min: 0.1, onInput: on })] : []),
      this.num("Pitch", "pitch", "length", { min: 0.1, onInput: on }),
      this.num("Margin from the edges", "margin", "length", { min: 0, onInput: on }),
      this.num("Turn", "angle", "angle", { onInput: on }),
      { type: "toggle", label: "Staggered rows", value: f.stagger, onChange: (v) => ((f.stagger = v), on()) },
    ];
  }

  protected ready(): boolean {
    const f = this.feature;
    return !!f.face && f.size > 0 && f.pitch > f.size;
  }
}

export class PathFlangeOp extends FeatureOp<PathFlangeFeature> {
  readonly id = "pathFlange";
  private picked: Sel[] = [];

  constructor(app: AppContext, edges: EdgeRef[], existing?: PathFlangeFeature) {
    super(app, { ...app.store.newIdentity("pathFlange"), type: "pathFlange", edges, angle: 90, length: 15, radius: 1 }, existing);
    const f = this.feature;
    this.slots = [
      {
        label: "Edges",
        multi: true,
        describe: () => (f.edges.length ? `${f.edges.length} edge${f.edges.length > 1 ? "s" : ""}` : "Tap the sheet's edges, one after the next"),
        filled: () => f.edges.length > 0,
        pick: { profiles: false, planes: false, axes: false },
        shows: () => this.picked,
        accept: (hit) => {
          if (hit.kind !== "edge") return false;
          const ref = edgeRefOf(app, hit);
          if (!ref) return false;
          const at = f.edges.findIndex((e) => Math.hypot(e.mid[0] - ref.mid[0], e.mid[1] - ref.mid[1], e.mid[2] - ref.mid[2]) < 1e-6);
          if (at >= 0) {
            f.edges = f.edges.filter((_, i) => i !== at);
            this.picked = this.picked.filter((s) => !(s.kind === "edge" && s.body === hit.body && s.edge === hit.edge));
          } else {
            f.edges = [...f.edges, ref];
            this.picked.push({ kind: "edge", body: hit.body, edge: hit.edge });
          }
          return true;
        },
      },
    ];
    this.active = f.edges.length ? -1 : 0;
  }

  protected hint(): string {
    return this.feature.corners === "relief"
      ? "Tap a sheet's straight edges round a face's rim: a flange on each, stopping short of the corners with a relief notched there - it lays flat."
      : "Tap a sheet's edges that run on one from the next (round a face's rim): one flange all along them, its corners mitred.";
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    return [
      {
        type: "choice",
        label: "Corners",
        value: f.corners ?? "mitre",
        options: [
          { id: "mitre", label: "Mitred" },
          { id: "relief", label: "Corner reliefs (lays flat)" },
        ],
        onChange: (v) => ((f.corners = v === "relief" ? "relief" : undefined), this.render(), this.update()),
      },
      ...(f.corners === "relief" ? [this.num("Relief (0: the sheet's thickness)", "relief", "length", { min: 0 })] : []),
      this.num("Length (past the bend)", "length", "length", { min: 0 }),
      this.num("Angle", "angle", "angle"),
      this.num("Bend radius (inside)", "radius", "length", { min: 0.01 }),
      { type: "toggle", label: "Bent down", value: !!f.flip, onChange: (v) => ((f.flip = v || undefined), this.update()) },
    ];
  }

  protected ready(): boolean {
    const f = this.feature;
    return f.edges.length > 0 && f.radius > 0 && f.angle > 0 && f.angle <= 180;
  }
}

export class RestOp extends FeatureOp<RestFeature> {
  readonly id = "rest";

  constructor(app: AppContext, body = "", tool = "", existing?: RestFeature) {
    super(app, { ...app.store.newIdentity("rest"), type: "rest", body, tool: tool !== body ? tool : "", clearance: 0.2 }, existing);
    const f = this.feature;
    const slot = (key: "body" | "tool", label: string): Slot => ({
      label,
      describe: () => (f[key] ? (app.view.body(f[key])?.name ?? "Body") : "Tap a body"),
      filled: () => !!f[key],
      pick: { profiles: false, planes: false, axes: false },
      shows: () => (f[key] ? [{ kind: "body", body: f[key] }] : []),
      accept: (hit) => {
        const id = hit.kind === "face" || hit.kind === "edge" || hit.kind === "vertex" ? hit.body : null;
        if (!id || id === f[key === "body" ? "tool" : "body"]) return false;
        f[key] = id;
        return true;
      },
    });
    this.slots = [slot("body", "Body to cut"), slot("tool", "Part (kept)")];
    this.active = !f.body ? 0 : !f.tool ? 1 : -1;
  }

  protected hint(): string {
    return "Tap the body to cut, then the part that sits in it: the body is cut where the part is, a clearance bigger all round; the part stays as it is.";
  }

  protected items(): PanelItem[] {
    return [this.num("Clearance", "clearance", "length", { min: 0 })];
  }

  protected ready(): boolean {
    const f = this.feature;
    return !!f.body && !!f.tool && f.clearance >= 0;
  }
}
