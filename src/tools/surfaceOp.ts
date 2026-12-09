// Surface tools (doc SurfaceFeature): one panel for each - stitch surfaces, unstitch a body, extract faces, offset
// faces, a ruled surface between two edges, trim a surface with a body.

import type { SimplifyFeature, SurfaceFeature } from "../doc/types";
import type { PanelItem } from "../ui/ui";
import { FeatureOp, type Slot } from "./featureOp";
import { facesSlot } from "./slots";
import { edgeRefOf, type AppContext, type Sel } from "./tool";

type Op = SurfaceFeature["op"];

const HINTS: Record<Op, string> = {
  stitch: "Tap the surfaces to sew together along the edges they share: where they close all round, a solid.",
  unstitch: "The body becomes loose faces: a surface body (each face can then be deleted, moved, stitched again).",
  extract: "Tap the faces to copy out as a surface of their own (the body stays as it is).",
  offset: "Tap the faces, then type how far out (in, for less than 0) the surface copied from them goes.",
  ruled: "Tap two edges: the surface of straight lines from one to the other.",
  trim: "Tap the surface, then the body to cut it with: what is outside that body is kept (or inside).",
};

/** A slot for bodies, tapped by any of their faces or edges. */
function bodiesSlot(label: string, get: () => string[], set: (b: string[]) => void, multi: boolean): Slot {
  return {
    label,
    multi,
    describe: () => (get().length ? `${get().length} bod${get().length > 1 ? "ies" : "y"}` : "Tap a body"),
    filled: () => get().length > 0,
    pick: { profiles: false, planes: false, axes: false },
    shows: () => get().map((body): Sel => ({ kind: "body", body })),
    accept(hit) {
      if (hit.kind !== "face" && hit.kind !== "edge") return false;
      const now = get();
      if (!multi) return set([hit.body]), true;
      set(now.includes(hit.body) ? now.filter((b) => b !== hit.body) : [...now, hit.body]);
      return true;
    },
  };
}

export class SurfaceOp extends FeatureOp<SurfaceFeature> {
  readonly id = "surface";

  constructor(app: AppContext, op: Op, start: Partial<SurfaceFeature> = {}, existing?: SurfaceFeature) {
    super(app, { ...app.store.newIdentity("surface"), type: "surface", op, ...(op === "offset" ? { distance: 5 } : {}), ...start } as SurfaceFeature, existing);
    const f = this.feature;
    if (op === "stitch") this.slots = [bodiesSlot("Surfaces", () => f.bodies ?? [], (b) => (f.bodies = b), true)];
    else if (op === "unstitch") this.slots = [bodiesSlot("Body", () => (f.body ? [f.body] : []), (b) => (f.body = b[0]), false)];
    else if (op === "extract" || op === "offset") this.slots = [facesSlot(app, "Faces", () => f.faces ?? [], (r) => (f.faces = r))];
    else if (op === "trim")
      this.slots = [
        bodiesSlot("Surface", () => (f.body ? [f.body] : []), (b) => ((f.body = b[0]), (this.active = 1)), false),
        bodiesSlot("Cut with", () => (f.tool ? [f.tool] : []), (b) => (f.tool = b[0]), false),
      ];
    else if (op === "ruled")
      this.slots = [
        {
          label: "Edges",
          multi: true,
          describe: () => `${f.edges?.length ?? 0} of 2 edges`,
          filled: () => f.edges?.length === 2,
          pick: { profiles: false, planes: false, axes: false },
          accept: (hit) => {
            if (hit.kind !== "edge") return false;
            const ref = edgeRefOf(app, hit);
            if (!ref) return false;
            f.edges = [...(f.edges ?? []), ref].slice(-2);
            return true;
          },
        },
      ];
    this.active = this.slots.findIndex((s) => !s.filled());
  }

  protected hint(): string {
    return HINTS[this.feature.op];
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    if (f.op === "offset") return [this.num("Distance", "distance", "length")];
    if (f.op === "trim")
      return [{ type: "choice", label: "Keep", options: [{ id: "outside", label: "Outside" }, { id: "inside", label: "Inside" }], value: f.keep ?? "outside", onChange: (id) => ((f.keep = id === "inside" ? "inside" : undefined), this.render(), this.update()) }];
    return [];
  }

  protected ready(): boolean {
    const f = this.feature;
    switch (f.op) {
      case "stitch":
        return !!f.bodies?.length;
      case "unstitch":
        return !!f.body;
      case "extract":
        return !!f.faces?.length;
      case "offset":
        return !!f.faces?.length && Math.abs(f.distance ?? 0) > 1e-9;
      case "ruled":
        return f.edges?.length === 2;
      case "trim":
        return !!f.body && !!f.tool && f.body !== f.tool;
    }
  }
}

/** Simplify (doc SimplifyFeature): small rounds taken off and small holes filled, sizes typed. */
export class SimplifyOp extends FeatureOp<SimplifyFeature> {
  readonly id = "simplify";

  constructor(app: AppContext, body: string, existing?: SimplifyFeature) {
    super(app, { ...app.store.newIdentity("simplify"), type: "simplify", body, fillets: 2, holes: 3 }, existing);
  }

  protected hint(): string {
    return "Rounds up to this radius flattened back to their sharp edges, round holes up to this size filled (0: left as they are).";
  }

  protected items(): PanelItem[] {
    return [this.num("Rounds up to (radius)", "fillets", "length", { min: 0 }), this.num("Holes up to (diameter)", "holes", "length", { min: 0 })];
  }

  protected ready(): boolean {
    return (this.feature.fillets ?? 0) > 0 || (this.feature.holes ?? 0) > 0;
  }
}
