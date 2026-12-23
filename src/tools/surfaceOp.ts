// Surface tools (doc SurfaceFeature): one panel for each - stitch surfaces, unstitch a body, extract faces, offset
// faces, a ruled surface between two edges, trim a surface with a body.

import type { SimplifyFeature, SurfaceFeature, UcsFeature, Vec3 } from "../doc/types";
import { ucsFrame } from "../doc/ucs";
import type { PanelItem } from "../ui/ui";
import { FeatureOp, type Slot } from "./featureOp";
import { curvesSlot, facesSlot } from "./slots";
import { edgeRefOf, type AppContext, type Sel } from "./tool";

type Op = SurfaceFeature["op"];

const HINTS: Record<Op, string> = {
  stitch: "Tap the surfaces to sew together along the edges they share: where they close all round, a solid.",
  unstitch: "The body becomes loose faces: a surface body (each face can then be deleted, moved, stitched again).",
  extract: "Tap the faces to copy out as a surface of their own (the body stays as it is).",
  offset: "Tap the faces, then type how far out (in, for less than 0) the surface copied from them goes.",
  ruled: "Tap two edges: the surface of straight lines from one to the other.",
  trim: "Tap the surface, then the body to cut it with: what is outside that body is kept (or inside).",
  boundary: "Tap three or four curves or edges that close a loop: a smooth surface spans them, each exactly along its edge.",
  blend: "Tap two edges (of surfaces or bodies): a smooth surface bridges them, carrying on from the faces beside them.",
  match: "Tap the surface to bend, then the edge it should meet: its nearest side is moved onto the edge, the rest following smoothly.",
  fair: "Tap a surface: its bumps and ripples smoothed out, its edges kept where they are.",
  untrim: "Tap faces: each is given back its whole surface - holes filled, cut-away corners back.",
  flip: "Tap a surface body: its faces turned the other way (its normals flipped).",
  midsurface: "Tap the faces of one side of a thin wall: the surface halfway through it (thickness 0: measured from the face opposite).",
  round: "Tap the surfaces that meet: a round of that radius along where they meet, sewn into one.",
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
    const starts: Partial<SurfaceFeature> = op === "offset" ? { distance: 5 } : op === "blend" ? { continuity: "g1", tension: 1 } : op === "match" ? { continuity: "g0", keepTrim: true } : op === "fair" ? { passes: 10, keepTrim: true } : op === "midsurface" ? { distance: 0 } : op === "round" ? { distance: 2 } : {};
    super(app, { ...app.store.newIdentity("surface"), type: "surface", op, ...starts, ...start } as SurfaceFeature, existing);
    const f = this.feature;
    const edgesSlot = (label: string, most: number): Slot => ({
      label,
      multi: most > 1,
      describe: () => (most > 1 ? `${f.edges?.length ?? 0} of ${most} edges` : f.edges?.length ? "Edge" : "Tap an edge"),
      filled: () => (f.edges?.length ?? 0) === most,
      pick: { profiles: false, planes: false, axes: false },
      shows: () => [],
      accept: (hit) => {
        if (hit.kind !== "edge") return false;
        const ref = edgeRefOf(app, hit);
        if (!ref) return false;
        f.edges = [...(most > 1 ? (f.edges ?? []) : []), ref].slice(-most);
        return true;
      },
    });
    const oneFace = (label: string): Slot => {
      const base = facesSlot(app, label, () => f.faces ?? [], (r) => (f.faces = r.slice(-1)));
      return { ...base, multi: false };
    };
    if (op === "stitch" || op === "round") this.slots = [bodiesSlot("Surfaces", () => f.bodies ?? [], (b) => (f.bodies = b), true)];
    else if (op === "flip") this.slots = [bodiesSlot("Body", () => (f.body ? [f.body] : []), (b) => (f.body = b[0]), false)];
    else if (op === "boundary") this.slots = [curvesSlot(app, "Curves round it", () => f.paths ?? [], (p) => (f.paths = p))];
    else if (op === "blend") this.slots = [edgesSlot("Edges", 2)];
    else if (op === "match") {
      const face = oneFace("Surface to bend");
      this.slots = [{ ...face, accept: (hit) => !!face.accept(hit) && ((this.active = 1), true) }, edgesSlot("Edge to meet", 1)];
    }
    else if (op === "fair") this.slots = [oneFace("Surface")];
    else if (op === "untrim" || op === "midsurface") this.slots = [facesSlot(app, "Faces", () => f.faces ?? [], (r) => (f.faces = r))];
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
    const pick = (label: string, opts: { id: string; label: string }[], value: string, set: (id: string) => void): PanelItem => ({ type: "choice", label, options: opts, value, onChange: (id) => (set(id), this.render(), this.update()) });
    if (f.op === "blend")
      return [
        pick("Carries on", [{ id: "g1", label: "Tangent (G1)" }, { id: "g2", label: "Curvature (G2)" }], f.continuity ?? "g1", (id) => (f.continuity = id === "g2" ? "g2" : "g1")),
        this.num("Tension", "tension", "number", { min: 0.1 }),
      ];
    const trim: PanelItem = { type: "toggle", label: "Keep the trimmed outline and holes", value: !!f.keepTrim, onChange: (v: boolean) => ((f.keepTrim = v || undefined), this.render(), this.update()) };
    if (f.op === "match") return [pick("Meets", [{ id: "g0", label: "Touching (G0)" }, { id: "g1", label: "Tangent (G1)" }], f.continuity ?? "g0", (id) => (f.continuity = id === "g1" ? "g1" : "g0")), trim];
    if (f.op === "fair") return [this.num("Smoothing passes", "passes", "number", { min: 1 }), trim];
    if (f.op === "midsurface") return [this.num("Wall thickness (0: measured)", "distance", "length", { min: 0 })];
    if (f.op === "round") return [this.num("Radius", "distance", "length", { min: 0 })];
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
      case "boundary":
        return (f.paths?.length ?? 0) > 0;
      case "blend":
        return f.edges?.length === 2;
      case "match":
        return !!f.faces?.length && f.edges?.length === 1;
      case "fair":
      case "untrim":
      case "midsurface":
        return !!f.faces?.length;
      case "flip":
        return !!f.body;
      case "round":
        return !!f.bodies?.length && (f.distance ?? 0) > 0;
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
    return "Rounds up to this radius flattened back to their sharp edges, round holes up to this size filled, faces up to this area taken off - chamfers, little steps, lettering (0: left as they are).";
  }

  protected items(): PanelItem[] {
    return [
      this.num("Rounds up to (radius)", "fillets", "length", { min: 0 }),
      this.num("Holes up to (diameter)", "holes", "length", { min: 0 }),
      this.num("Small faces up to (area, mm²)", "smallFaces", "number", { min: 0 }),
    ];
  }

  protected ready(): boolean {
    return (this.feature.fillets ?? 0) > 0 || (this.feature.holes ?? 0) > 0 || (this.feature.smallFaces ?? 0) > 0;
  }
}

/**
 * A coordinate system (doc UcsFeature): its origin typed (or a face's middle to start), its Z square to a face
 * tapped, its X along an edge tapped. "In use": Measure gives places in it too.
 */
export class UcsOp extends FeatureOp<UcsFeature> {
  readonly id = "ucs";

  constructor(app: AppContext, start: Pick<UcsFeature, "origin" | "xDir" | "normal">, existing?: UcsFeature) {
    super(app, { ...app.store.newIdentity("ucs"), type: "ucs", ...start }, existing);
    const f = this.feature;
    this.slots = [
      {
        label: "Z square to",
        describe: () => `${f.normal.map((v) => +v.toFixed(3)).join(", ")}`,
        filled: () => true,
        pick: { profiles: false, edges: false, planes: true, axes: false },
        accept: (hit) => {
          const info = hit.kind === "face" ? app.view.body(hit.body)?.faces[hit.face] : undefined;
          const pl = hit.kind === "plane" ? app.view.planeOf(hit.id) : info?.plane;
          if (!pl) return false;
          f.normal = [...pl.normal] as Vec3;
          f.xDir = [...pl.xDir] as Vec3;
          return true;
        },
      },
      {
        label: "X along",
        describe: () => `${f.xDir.map((v) => +v.toFixed(3)).join(", ")}`,
        filled: () => true,
        pick: { profiles: false, planes: false, axes: true },
        accept: (hit) => {
          const e = hit.kind === "edge" ? app.view.body(hit.body)?.edges[hit.edge] : undefined;
          const dir = e?.dir ?? (hit.kind === "axis" ? app.view.axisOf(hit.id)?.plane.normal : undefined);
          if (!dir) return false;
          f.xDir = [...dir] as Vec3;
          return true;
        },
      },
    ];
    this.active = -1;
  }

  protected hint(): string {
    return "Type where its origin is; tap a face or plane for its Z, an edge or axis for its X. In use: Measure gives places in it too.";
  }

  protected items(): PanelItem[] {
    const inUse = this.app.store.doc.activeUcs === this.feature.id;
    return [
      this.num("Origin X", "origin.0", "length"),
      this.num("Origin Y", "origin.1", "length"),
      this.num("Origin Z", "origin.2", "length"),
      { type: "toggle", label: "In use (Measure)", value: inUse, onChange: (v) => (this.app.store.commit((d) => (v ? (d.activeUcs = this.feature.id) : delete d.activeUcs)), this.render()) },
    ];
  }

  protected ready(): boolean {
    return !!ucsFrame(this.feature);
  }
}
