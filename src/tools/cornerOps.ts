// Corner (L40): a corner where three straight edges meet, rounded or cut off - with an arrow along each edge to
// drag how far. Bounding Body (L43): a box or a cylinder round bodies, as a body of its own. Boundary Fill (L42):
// the space bodies shut in, as a body. Rib Grid (L45): crossing ribs on a flat face.

import type { BoundaryFillFeature, BoundBodyFeature, CornerFeature, FaceRef, RibGridFeature, Vec3 } from "../doc/types";
import { add, dot, niceStep, norm, roundSig, scale, stepFrom, sub } from "../geom";
import type { PanelItem } from "../ui/ui";
import { fmtLen } from "../units";
import type { ToolPointer } from "../view/input";
import { DragTyping } from "./dragTyping";
import { FeatureOp, type Slot } from "./featureOp";
import { axisDrag, Handle } from "./handles";
import { facesSlot } from "./slots";
import type { AppContext, Sel } from "./tool";

type Corner = { body: string; at: Vec3 };

/**
 * The edges out of a body's corner, as the page has them: the way each goes out, and how long it is (from the
 * corner). Straight edges on a line through the corner, the nearest on each line: so a corner already rounded or cut
 * off (the step's own preview, or the step opened again) still has its three edges, shortened.
 */
export function cornerEdges(app: AppContext, c: Corner): { dir: Vec3; length: number }[] {
  const b = app.view.body(c.body);
  if (!b) return [];
  const span = Math.max(1, ...b.edges.map((e) => Math.hypot(...sub(e.end, e.start))));
  const tol = span * 1e-5;
  const found: { dir: Vec3; length: number; near: number }[] = [];
  for (const e of b.edges) {
    if (e.type !== "LINE") continue;
    const [da, db] = [Math.hypot(...sub(e.start, c.at)), Math.hypot(...sub(e.end, c.at))];
    const [near, far] = da <= db ? [e.start, e.end] : [e.end, e.start];
    const dir = norm(sub(far, near));
    // (On the line through the corner, going away from it.)
    const off = sub(near, c.at);
    const along = dot(off, dir);
    const side = Math.hypot(...sub(off, scale(dir, along)));
    if (side > tol || along < -tol) continue;
    const length = Math.hypot(...sub(far, c.at));
    const same = found.find((x) => dot(x.dir, dir) > 0.9999);
    if (same && same.near <= along) continue;
    if (same) Object.assign(same, { length, near: along });
    else found.push({ dir, length, near: along });
  }
  return found.map(({ dir, length }) => ({ dir, length }));
}

/** A slot for one corner of a body. */
function cornerSlot(app: AppContext, get: () => Corner | null, set: (c: Corner) => void): Slot {
  let shown: Sel | null = null;
  return {
    label: "Corner",
    describe: () => (get() ? "1 corner" : "Tap a corner"),
    filled: () => !!get(),
    pick: { profiles: false, edges: false, planes: false, axes: false, vertices: true },
    shows: () => (shown ? [shown] : []),
    rejectHint: "Tap a corner of a body (where three edges meet)",
    accept(hit) {
      if (hit.kind !== "vertex") return false;
      const at = app.view.vertexOf(hit.body, hit.vertex);
      if (!at) return false;
      shown = { kind: "vertex", body: hit.body, vertex: hit.vertex };
      set({ body: hit.body, at });
      return true;
    },
  };
}

export class CornerOp extends FeatureOp<CornerFeature> {
  readonly id = "corner";
  private handles: Handle[] = [];
  private dragging: { k: number; from: ToolPointer; d0: number; dir: Vec3; at: Vec3 } | null = null;
  private typing = new DragTyping(this.app);
  /** The corner's edges, found when it was picked (the preview then shows it rounded). */
  private edges: { dir: Vec3; length: number }[] = [];

  constructor(app: AppContext, vertex: Corner | null, existing?: CornerFeature, kind: CornerFeature["kind"] = "round") {
    // A start size: a fifth of the shortest edge out of the corner.
    const edges = vertex ? cornerEdges(app, vertex) : [];
    const start = existing ? existing.size : roundSig(Math.max(0.1, (edges.length ? Math.min(...edges.map((e) => e.length)) : 10) / 5));
    super(app, { ...app.store.newIdentity("corner"), type: "corner", vertex: vertex ?? { body: "", at: [0, 0, 0] }, kind, size: start }, existing);
    if (!existing && vertex) this.startValue = { path: "size", value: start, left: 6 };
    this.edges = edges;
    this.slots = [
      cornerSlot(app, () => (this.feature.vertex.body ? this.feature.vertex : null), (c) => {
        this.feature.vertex = c;
        this.edges = cornerEdges(app, c);
        this.feature.sizes = undefined;
        this.render();
      }),
    ];
  }

  protected hint(): string {
    if (!this.feature.vertex.body) return "Tap a corner where three straight edges meet.";
    return this.feature.kind === "round" ? "Drag an arrow, or type, for how far along the edges the round goes." : "Drag an arrow along its edge, or type, for how far the cut goes along it.";
  }

  /** The edges out of the corner, each with how far along it the corner goes now. */
  private along(): { dir: Vec3; d: number }[] {
    const f = this.feature;
    if (!f.vertex.body) return [];
    if (!this.edges.length) this.edges = cornerEdges(this.app, f.vertex);
    return this.edges.map((e) => ({ dir: e.dir, d: (f.kind === "chamfer" ? f.sizes?.find((x) => dot(norm(x.dir), e.dir) > 0.999)?.d : undefined) ?? f.size }));
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const items: PanelItem[] = [
      {
        type: "choice",
        label: "Corner",
        options: [
          { id: "round", label: "Fillet" },
          { id: "chamfer", label: "Chamfer" },
        ],
        value: f.kind,
        onChange: (id: string) => {
          f.kind = id === "chamfer" ? "chamfer" : "round";
          if (f.kind === "round") f.sizes = undefined;
          this.setHint();
          this.render();
          this.update();
        },
      },
      this.num(f.kind === "round" ? "Along the edges" : "Distance", "size", "length", { min: 0.0001, onInput: (v) => this.setSize(-1, v), inBox: true }),
    ];
    if (f.kind === "chamfer")
      this.along().forEach((e, k) =>
        items.push({
          type: "number",
          label: `Along edge ${k + 1}`,
          value: e.d,
          kind: "length",
          min: 0.0001,
          onInput: (v: number) => this.setSize(k, v),
        } as PanelItem),
      );
    return items;
  }

  /** How far along edge k (-1: all of them) the corner goes. */
  private setSize(k: number, v: number): void {
    if (!(v > 0)) return;
    const f = this.feature;
    if (k < 0 || f.kind === "round") {
      f.size = v;
      f.sizes = undefined;
    } else {
      const along = this.along();
      f.sizes = along.map((e, i) => ({ dir: e.dir, d: i === k ? v : e.d })).filter((x) => Math.abs(x.d - f.size) > 1e-12);
      if (!f.sizes.length) f.sizes = undefined;
    }
    this.app.ui.updatePanelValues(this.items().flatMap((x) => (x.type === "number" ? [Number((x as { value: number }).value)] : [])));
    this.update();
  }

  protected onDraftChanged(): void {
    const f = this.feature;
    const along = this.along();
    if (!f.vertex.body || !along.length) {
      for (const h of this.handles) h.dispose();
      this.handles = [];
      return;
    }
    while (this.handles.length < along.length) this.handles.push(new Handle(this.app.view, "arrow", 40));
    while (this.handles.length > along.length) this.handles.pop()!.dispose();
    along.forEach((e, k) => this.handles[k].set(add(f.vertex.at, scale(e.dir, e.d)), e.dir));
  }

  hover(p: ToolPointer | null): void {
    let on = false;
    for (const [k, h] of this.handles.entries()) {
      const hot: boolean = !!p && (this.dragging ? this.dragging.k === k : !on && h.hit(p));
      h.setHot(hot);
      on ||= hot;
    }
    if (!on) super.hover(p);
  }

  down(p: ToolPointer): boolean {
    const k = this.handles.findIndex((h) => h.hit(p));
    const e = this.along()[k];
    if (k < 0 || !e) return false;
    this.dragging = { k, from: p, d0: e.d, dir: e.dir, at: this.feature.vertex.at };
    return true;
  }

  drag(p: ToolPointer): void {
    const dr = this.dragging;
    if (!dr) return;
    this.typing.track(p);
    if (this.typing.active) return;
    const raw = dr.d0 + axisDrag(this.app.view, add(dr.at, scale(dr.dir, dr.d0)), dr.dir, dr.from, p);
    const step = niceStep(this.app.view.cam.worldPerPixel(this.app.view.height) * 4);
    this.typedInto("size", "");
    const v = Math.max(step, stepFrom(raw, dr.d0, step));
    this.setSize(this.feature.kind === "chamfer" ? dr.k : -1, v);
    this.app.ui.setLabel(p.x, p.y, `${fmtLen(v)}  · type a value`);
  }

  up(): void {
    this.dragging = null;
    this.typing.reset();
    this.app.ui.setLabel(0, 0, null);
    for (const h of this.handles) h.setHot(false);
  }

  dragKey(e: KeyboardEvent): boolean {
    const dr = this.dragging;
    if (!dr) return false;
    const k = this.feature.kind === "chamfer" ? dr.k : -1;
    return this.typing.key(e, {
      kind: "length",
      apply: (v) => this.setSize(k, v),
      commit: () => ((this.dragging = null), this.done()),
      cancel: () => this.setSize(k, dr.d0),
    });
  }

  exit(): void {
    for (const h of this.handles) h.dispose();
    this.handles = [];
    super.exit();
  }
}

/** A slot for bodies, tapped by any of their faces or edges. */
function bodiesSlot(label: string, get: () => string[], set: (b: string[]) => void): Slot {
  return {
    label,
    multi: true,
    describe: () => (get().length ? `${get().length} bod${get().length > 1 ? "ies" : "y"}` : "Tap bodies"),
    filled: () => get().length > 0,
    pick: { profiles: false, planes: false, axes: false },
    shows: () => get().map((body): Sel => ({ kind: "body", body })),
    accept(hit) {
      if (hit.kind !== "face" && hit.kind !== "edge") return false;
      const now = get();
      set(now.includes(hit.body) ? now.filter((b) => b !== hit.body) : [...now, hit.body]);
      return true;
    },
  };
}

export class BoundBodyOp extends FeatureOp<BoundBodyFeature> {
  readonly id = "boundBody";

  constructor(app: AppContext, bodies: string[], existing?: BoundBodyFeature) {
    super(app, { ...app.store.newIdentity("boundBody"), type: "boundBody", bodies, shape: "box", axis: "z", margin: 0 }, existing);
    this.slots = [bodiesSlot("Round", () => this.feature.bodies, (b) => ((this.feature.bodies = b), this.render()))];
  }

  protected hint(): string {
    return this.feature.bodies.length ? "A new body round them: a box, or a cylinder round an axis - bigger by the margin all round." : "Tap the bodies to go round.";
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const items: PanelItem[] = [
      {
        type: "choice",
        label: "Shape",
        options: [
          { id: "box", label: "Box" },
          { id: "cylinder", label: "Cylinder" },
        ],
        value: f.shape,
        onChange: (id: string) => {
          f.shape = id === "cylinder" ? "cylinder" : "box";
          this.render();
          this.update();
        },
      },
    ];
    if (f.shape === "cylinder")
      items.push({
        type: "choice",
        label: "Axis",
        options: [
          { id: "x", label: "X" },
          { id: "y", label: "Y" },
          { id: "z", label: "Z" },
        ],
        value: f.axis,
        onChange: (id: string) => {
          f.axis = id === "x" || id === "y" ? id : "z";
          this.update();
        },
      });
    items.push(this.num("Margin", "margin", "length", { inBox: true }));
    return items;
  }
}

/** Boundary Fill: the space the bodies picked shut in all round, as a body of its own. */
export class BoundaryFillOp extends FeatureOp<BoundaryFillFeature> {
  readonly id = "boundaryFill";

  constructor(app: AppContext, bodies: string[], existing?: BoundaryFillFeature) {
    super(app, { ...app.store.newIdentity("boundaryFill"), type: "boundaryFill", bodies }, existing);
    this.slots = [bodiesSlot("Bodies", () => this.feature.bodies, (b) => ((this.feature.bodies = b), this.render()))];
  }

  protected hint(): string {
    return this.feature.bodies.length ? "The space they shut in on every side becomes a body. Tap more bodies (walls, a lid) to close it." : "Tap the bodies that shut a space in (walls, floor, lid, surfaces).";
  }

  protected items(): PanelItem[] {
    return [];
  }
}

/** Rib Grid: ribs crossing in a grid on a flat face (a box's floor, a lid's inside). */
export class RibGridOp extends FeatureOp<RibGridFeature> {
  readonly id = "ribGrid";

  constructor(app: AppContext, face: FaceRef | null, existing?: RibGridFeature) {
    // A start: a sixth of the face across between ribs.
    const across = face?.area ? Math.sqrt(face.area) : 60;
    const spacing = existing ? existing.spacing : roundSig(Math.max(1, across / 6));
    super(app, { ...app.store.newIdentity("ribGrid"), type: "ribGrid", face: face ?? { body: "", center: [0, 0, 0], normal: [0, 0, 1], area: 0 }, spacing, thickness: roundSig(Math.max(0.4, spacing / 10)), height: roundSig(Math.max(1, spacing / 2)), angle: 0 }, existing);
    const one = facesSlot(app, "Face", () => (this.feature.face.body ? [this.feature.face] : []), (f) => {
      const last = f.at(-1);
      if (last) this.feature.face = last;
    });
    this.slots = [{ ...one, multi: false, presets: [], describe: () => (this.feature.face.body ? "1 face" : "Tap a flat face") }];
  }

  protected hint(): string {
    return this.feature.face.body ? "Ribs in a grid on the face: set how far apart, how thick and how tall." : "Tap the flat face the ribs stand on (a box's floor, a lid's inside).";
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    return [
      this.num("Spacing", "spacing", "length", { min: 0.01, inBox: true }),
      this.num("Thickness", "thickness", "length", { min: 0.01 }),
      this.num("Height", "height", "length", { min: 0.01 }),
      this.num("Turn", "angle", "angle"),
      {
        type: "choice",
        label: "Ribs",
        options: [
          { id: "grid", label: "Both ways" },
          { id: "one", label: "One way" },
        ],
        value: f.oneWay ? "one" : "grid",
        onChange: (id: string) => {
          f.oneWay = id === "one" || undefined;
          this.update();
        },
      },
    ];
  }
}
